import { useAuthStore } from '@/store/authStore';
import { useRegistrationStore } from '@/store/registrationStore';
import React from "react";
import Renderer, { act } from "react-test-renderer";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/localizations";
import { Button, Modal } from "@/components/ui";
import DocumentViewerScreen from "@/screens/main/menu/DocumentViewerScreen";
import MyDocumentsScreen from "@/screens/main/menu/MyDocumentsScreen";
import VehicleDetailsScreen from "@/screens/main/menu/VehicleDetailsScreen";
import { useDriverOnboardingStore as store } from "@/store/driverOnboardingStore";
import {
  documentStatus,
  documentUploaded,
  hasMenuVehicle,
} from "@/utils/menuDocuments";
import type {
  DocumentKind,
  LocalUpload,
} from "@/interface/driverOnboarding.type";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));

const file: LocalUpload = {
  uri: "file:///test.jpg",
  name: "test.jpg",
  mime: "image/jpeg",
  size: 1024,
};
function upload(kind: DocumentKind) {
  store.getState().updateDocument(kind, {
    front: file,
    back: file,
    number: "TEST",
    provider: "Test insurer",
    validUntil: "2099-01-01",
  });
  expect(store.getState().commitDocument(kind)).toBe(true);
}
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(async () => {
  jest.clearAllMocks();
  useAuthStore.getState().resetUser();
  useRegistrationStore.setState({ draft: null });
  store.getState().start("Test");
  await i18n.changeLanguage("en");
});
afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
});
async function mount(content: React.ReactNode) {
  await act(async () => {
    tree = Renderer.create(<SafeAreaProvider>{content}</SafeAreaProvider>);
  });
  return tree!;
}

test("completion retains selected documents and vehicle only for this session, clearing bank fields", () => {
  expect(store.getState().completePreview()).toBe(false);
  store.getState().setPreference("own");
  store.getState().setCity("Test city");
  store.getState().setVehicleType("car");
  (
    ["license", "photo", "government", "rc", "pollution", "insurance"] as const
  ).forEach(upload);
  store.getState().updateVehicle({
    make: "Toyota",
    model: "Corolla",
    variant: "LE",
    year: "2021",
  });
  expect(store.getState().commitVehicle()).toBe(true);
  store.getState().updateBank({
    bankName: "Test bank",
    holderName: "Test",
    accountNumber: "123",
    confirmAccountNumber: "123",
    iban: "Test IBAN",
  });
  expect(store.getState().completePreview()).toBe(true);
  expect(store.getState().documents.license.front).toEqual(file);
  expect(store.getState().vehicle.make).toBe("Toyota");
  expect(
    Object.values(store.getState().bank).every((value) => value === "")
  ).toBe(true);
  store.getState().clear();
  expect(store.getState().documents.license.front).toBeUndefined();
  expect(hasMenuVehicle(store.getState().vehicle)).toBe(false);
});

test("uploaded count excludes incomplete edits; expiry uses the actual selected date", () => {
  upload("license");
  expect(documentUploaded("license", store.getState().documents.license)).toBe(
    true
  );
  store.getState().updateDocument("license", { back: undefined });
  expect(documentUploaded("license", store.getState().documents.license)).toBe(
    false
  );
  upload("insurance");
  const draft = store.getState().documents.insurance;
  const today = new Date(2026, 10, 18, 23, 59);
  expect(
    documentStatus("insurance", { ...draft, validUntil: "2026-11-17" }, today)
  ).toBe("expired");
  expect(
    documentStatus("insurance", { ...draft, validUntil: "2026-11-18" }, today)
  ).toBe("expiring");
  expect(
    documentStatus("insurance", { ...draft, validUntil: "2026-12-19" }, today)
  ).toBe("uploaded");
});

test("My documents counts local submissions, opens selected document and routes missing upload", async () => {
  upload("license");
  const rendered = await mount(<MyDocumentsScreen />);
  const progress = rendered.root.find(
    (node) => node.props.accessibilityRole === "progressbar"
  );
  expect(progress.props.accessibilityValue).toEqual({ min: 0, max: 2, now: 1 });
  await act(async () =>
    rendered.root
      .findAllByType(Button)
      .find((node) => node.props.testID === "view-license")!
      .props.onPress()
  );
  expect(mockNavigate).toHaveBeenCalledWith("DocumentViewerScreen", {
    kind: "license",
  });
  await act(async () =>
    rendered.root
      .findAllByType(Button)
      .find((node) => node.props.testID === "upload-government")!
      .props.onPress()
  );
  expect(mockNavigate).toHaveBeenCalledWith("GovernmentIdScreen");
  expect(JSON.stringify(rendered.toJSON())).not.toContain("Verified");
});

test("fleet without vehicle shows add vehicle alert and no demo identity", async () => {
  store.getState().setPreference("fleet");
  const rendered = await mount(<VehicleDetailsScreen />);
  expect(rendered.root.findByType(Modal).props.visible).toBe(true);
  expect(JSON.stringify(rendered.toJSON())).toContain(
    i18n.t("menuDocuments.addVehicleFirst")
  );
  expect(JSON.stringify(rendered.toJSON())).not.toContain("Maruti");
  await act(async () => rendered.root.findByType(Modal).props.onClose());
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});

test("vehicle screen reflects selected identity and live document edits", async () => {
  store.getState().setVehicleType("bike");
  store.getState().updateVehicle({
    make: "Honda",
    model: "CBR",
    variant: "500R",
    year: "2020",
  });
  store.getState().commitVehicle();
  upload("rc");
  const rendered = await mount(<VehicleDetailsScreen />);
  expect(JSON.stringify(rendered.toJSON())).toContain("Honda CBR");
  expect(
    rendered.root
      .findAllByType(Button)
      .some((node) => node.props.testID === "upload-insurance")
  ).toBe(true);
  await act(async () => upload("insurance"));
  expect(
    rendered.root
      .findAllByType(Button)
      .some((node) => node.props.testID === "view-insurance")
  ).toBe(true);
});

test('submitted registration documents display Pending using actual field labels', async () => {
  useRegistrationStore.setState({ draft: {
    applicationId: 'app', email: 'test@example.invalid', status: 'pending_review',
    revision: '', answers: {}, driveMode: null, vehicle: null, services: [], driverType: null,
    summary: { name: 'Test', documents: [{ key: 'government_id_file', label: 'Government ID upload', uploaded: true }] },
  } });
  await mount(<MyDocumentsScreen />);
  const rendered = JSON.stringify(tree?.toJSON());
  expect(rendered).toContain('Government ID upload');
  expect(rendered).toContain('Pending');
  expect(rendered).not.toContain('Verified');
});

test('server /driver/me documents and vehicle populate MyDocuments, VehicleDetails, and DocumentViewer', async () => {
  useAuthStore.setState({
    token: 'driver-token',
    sessionExpiresAt: Date.now() + 60_000,
    driverProfile: {
      id: '01a25944-0d75-7790-a451-be68908ab90d',
      driver_id: '01a25944-0d75-7790-a451-be68908ab90d',
      code: 'DRV00009',
      email: 'naresh@gmail.com',
      name: 'Naresh Di Gaddi',
      status: 'active',
      licence: {
        number: '123456',
        expires_on: '2027-01-31',
        expiry_status: 'valid',
        issue_date: '2026-04-13',
        authority: 'test',
        file: { name: 'lic.jpg', url: '/v1/driver/files/lic.jpg' },
      },
      documents: [{
        key: 'government_id',
        label: 'Government ID',
        number: '9988776655',
        issue_date: '2026-08-17',
        valid_until: '2027-03-31',
        authority: '123456789',
        file: { name: 'gov.jpg', url: '/v1/driver/files/gov.jpg' },
        expiry_status: 'valid',
      }],
      other_vehicles: [{ vehicle_id: 'other', name: 'Reserve vehicle', registration_number: 'ALT-12' }],
      vehicle: {
        vehicle_id: 'veh-1',
        code: 'VEH00040',
        name: 'Chevrolet Silverado Coach',
        brand: 'Chevrolet',
        model: 'Silverado Coach',
        category: 'Bike',
        registration_number: '123456789',
        color: 'white',
        year: 2020,
        passenger_capacity: 35,
        luggage_capacity: 35,
        operational_status: 'available',
        image_url: '/v1/driver/vehicle/image',
        insurance: { provider: null, expires_on: null, expiry_status: null },
      },
    },
  });

  const docsScreen = await mount(<MyDocumentsScreen />);
  const docsJson = JSON.stringify(docsScreen.toJSON());
  expect(docsJson).toContain('31 Jan 2027');
  expect(docsJson).toContain('Government ID');
  expect(docsJson).toContain('31 Mar 2027');
  expect(docsJson).toContain(i18n.t('profile.verified'));
  await act(async () =>
    docsScreen.root
      .findAllByType(Button)
      .find((node) => node.props.testID === 'view-server-government_id')!
      .props.onPress(),
  );
  expect(mockNavigate).toHaveBeenCalledWith('DocumentViewerScreen', {
    kind: 'government',
    documentKey: 'government_id',
  });
  await act(async () => tree?.unmount());
  tree = undefined;

  const vehicleScreen = await mount(<VehicleDetailsScreen />);
  const vehicleJson = JSON.stringify(vehicleScreen.toJSON());
  expect(vehicleJson).toContain('Chevrolet Silverado Coach');
  expect(vehicleJson).toContain('123456789');
  expect(vehicleJson).toContain('VEH00040');
  expect(vehicleJson).toContain('ALT-12');
  expect(vehicleJson).toContain(i18n.t('menuDocuments.yourRegisteredVehicle'));
  expect(vehicleJson).not.toContain(i18n.t('menuDocuments.vehicleDocuments'));
  await act(async () => tree?.unmount());
  tree = undefined;

  // When vehicle documents exist, VehicleDetails renders the Vehicle documents section.
  useAuthStore.setState({
    driverProfile: {
      ...useAuthStore.getState().driverProfile!,
      documents: [
        ...useAuthStore.getState().driverProfile!.documents!,
        {
          key: 'rc',
          label: 'Registration certificate',
          number: 'KA 01 4821',
          valid_until: '2028-08-18',
          expiry_status: 'valid',
          file: { name: 'rc.jpg', url: '/v1/driver/files/rc.jpg' },
        },
      ],
    },
  });
  const vehicleWithDocs = await mount(<VehicleDetailsScreen />);
  const vehicleWithDocsJson = JSON.stringify(vehicleWithDocs.toJSON());
  expect(vehicleWithDocsJson).toContain(i18n.t('menuDocuments.vehicleDocuments'));
  expect(vehicleWithDocsJson).toContain('18 Aug 2028');
  expect(vehicleWithDocsJson).toContain(i18n.t('profile.verified'));
  await act(async () => tree?.unmount());
  tree = undefined;

  const viewerScreen = await mount(
    <DocumentViewerScreen
      route={{ key: 'doc', name: 'DocumentViewerScreen', params: { kind: 'government', documentKey: 'government_id' } } as never}
      navigation={{ navigate: mockNavigate, goBack: mockGoBack } as never}
    />,
  );
  const viewerJson = JSON.stringify(viewerScreen.toJSON());
  expect(viewerJson).toContain('Government ID');
  expect(viewerJson).toContain('9988776655');
  expect(viewerJson).toContain('/v1/driver/files/gov.jpg');
});
