import SelectDropdown from 'react-native-select-dropdown';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Renderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import i18n from '@/localizations';
import DriverRegistrationScreen from '@/screens/driverOnboarding/DriverRegistrationScreen';
import OnboardingChoiceCard from '@/components/driverOnboarding/OnboardingChoiceCard';
import { Checkbox, RadioButton } from '@/components/ui/SelectionControls';
import OnboardingLayout from '@/components/driverOnboarding/OnboardingLayout';
import { Dropdown, TextInput } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { getRegistrationCredential, saveRegistrationCredential } from '@/service/driverSession';
import { loadRegistrationForm, loadVehicleOptions, saveRegistrationPreferences, setRegistrationDriveMode, submitRegistration } from '@/service/rest/auth';
import { clearRegistrationDraft, useRegistrationStore } from '@/store/registrationStore';
import type { RegistrationForm } from '@/interface/driverRegistration.type';

const mockNavigation = { replace: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));
jest.mock('react-native-image-crop-picker', () => ({
  openCamera: jest.fn(),
  openPicker: jest.fn(),
}));
jest.mock('@/service/config', () => ({
  DRIVER_BASE_URL: 'https://test.invalid',
  DRIVER_API_URL: 'https://test.invalid/v1',
  DRIVER_WORKSPACE: 'test',
}));
jest.mock('@/service/driverSession', () => ({
  getRegistrationCredential: jest.fn(),
  clearRegistrationCredential: jest.fn(),
  savePendingDriverSession: jest.fn(),
  saveRegistrationCredential: jest.fn(),
}));
jest.mock('@/service/rest/auth', () => ({
  loadRegistrationForm: jest.fn(),
  loadVehicleOptions: jest.fn(),
  saveRegistrationVehicle: jest.fn(),
  setRegistrationDriveMode: jest.fn(),
  saveRegistrationPreferences: jest.fn(),
  submitRegistration: jest.fn(),
}));

const credential = {
  passwordSet: true,
  token: 'reg-token',
  applicationId: 'app-1',
  email: 'driver@example.com',
};
const form: RegistrationForm = {
  application_id: 'app-1',
  state: 'invited',
  source: 'self',
  email: 'driver@example.com',
  driver_type: null,
  drive_mode: null,
  vehicle: null,
  form_version: 1,
  expires_at: '2099-01-01T00:00:00Z',
  reason: null,
  answers: {},
  fields: [
    {
      key: 'first_name',
      label: 'First name',
      type: 'text',
      required: true,
      enabled: true,
      options: [],
      expiry: false,
    },
  ],
};

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('en');
  await clearRegistrationDraft();
  useRegistrationStore.setState({ draft: null, storageError: false });
  jest.mocked(getRegistrationCredential).mockResolvedValue(credential);
  jest.mocked(saveRegistrationCredential).mockResolvedValue(undefined);
  jest.mocked(loadRegistrationForm).mockResolvedValue(form);
  jest.mocked(loadVehicleOptions).mockResolvedValue({
    types: [
      { type_id: 'car', name: 'Car', image_url: '/v1/driver-registration/catalog-images/car.jpg' },
      { type_id: 'bike', name: 'Motorcycle', image_url: null },
    ],
    brands: [{ brand_id: 'b1', type_id: 'car', name: 'Toyota', image_url: null }],
    models: [
      {
        model_id: 'm1',
        brand_id: 'b1',
        type_id: 'car',
        name: 'Camry',
        passenger_capacity: 0,
        luggage_capacity: 0,
        fuel_types: [{ fuel_type_id: 'f1', name: 'Hybrid', image_url: null }],
      },
    ],
    form: [],
    amenities: [],
    categories: [{ category_id: 'c1', name: 'Sedan', image_url: null }],
  });
  jest.mocked(setRegistrationDriveMode).mockImplementation(async (_token, drive_mode) => ({ drive_mode }));
  jest.mocked(saveRegistrationPreferences).mockImplementation(async (_token, preferred_services, preferred_driver_type) => ({ preferred_services, preferred_driver_type }));
});

let tree: Renderer.ReactTestRenderer;
const mount = async () => {
  await act(async () => {
    tree = Renderer.create(<SafeAreaProvider><DriverRegistrationScreen /></SafeAreaProvider>);
  });
};
const continueBtn = () => tree.root.findAllByType(Button).find(node => node.props.testID === 'onboarding-continue')!;
const next = async () => { await act(async () => continueBtn().props.onPress()); };
const checkbox = (label: string) => tree.root.findAllByType(Checkbox).find(node => node.props.label === label)!;
const radio = (label: string) => tree.root.findAllByType(RadioButton).find(node => node.props.label === label)!;
const select = async (testID: string) => { await act(async () => tree.root.findAllByProps({ testID })[0].props.onPress()); };
afterEach(async () => { await act(async () => tree?.unmount()); });

test('Own Vehicle uses separate services/work screens, hides Staff, then opens category details and saves them locally', async () => {
  await mount();
  const cards = tree.root.findAllByType(OnboardingChoiceCard);
  expect(cards).toHaveLength(2);
  expect(cards[0].props.title).toBe('Company Vehicle');
  expect(cards[1].props.title).toBe('Own Vehicle');
  expect(continueBtn().props.disabled).toBe(true);
  await act(async () => cards[1].props.onPress());
  expect(continueBtn().props.disabled).toBe(false);
  await next();
  expect(setRegistrationDriveMode).toHaveBeenCalledWith('reg-token', 'own_vehicle');
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'registration-services' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByType(RadioButton)).toHaveLength(0);
  expect(continueBtn().props.disabled).toBe(true);
  await act(async () => checkbox('Ride Booking').props.onValueChange(true));
  await act(async () => checkbox('Chauffeur Service').props.onValueChange(true));
  expect(continueBtn().props.disabled).toBe(false);
  await next();
  expect(tree.root.findAllByProps({ testID: 'registration-workPreference' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByType(Checkbox)).toHaveLength(0);
  expect(tree.root.findAllByType(RadioButton).map(node => node.props.label)).toEqual(['Hybrid', 'Freelancer']);
  expect(continueBtn().props.disabled).toBe(true);
  await act(async () => radio('Freelancer').props.onValueChange(true));
  await next();
  expect(saveRegistrationPreferences).toHaveBeenCalledWith('reg-token', ['ride', 'chauffeur'], 'freelance');
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Personal details');
  await select('registration-category-personal');
  expect(JSON.stringify(tree.toJSON())).toContain('First name');
  await act(async () => useRegistrationStore.getState().updateAnswer('first_name', 'Test'));
  await next();
  expect(submitRegistration).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Completed');
  await next();
  await act(async () => checkbox(i18n.t('partnerAuth.agree')).props.onValueChange(true));
  jest.mocked(submitRegistration).mockResolvedValueOnce({ id: 'app-1', state: 'invited', fleet_required: true });
  await next();
  expect(loadVehicleOptions).toHaveBeenCalledWith('reg-token');
  expect(tree.root.findAllByProps({ testID: 'registration-checklist-vehicle' }).length).toBeGreaterThan(0);
  await select('registration-category-model');
  expect(tree.root.findAllByType(Dropdown)).toHaveLength(0);
  expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  expect(continueBtn().props.disabled).toBe(true);
  await select('vehicle-step-type-car');
  await next();
  expect(JSON.stringify(tree.toJSON())).toContain('Toyota');
  await select('vehicle-step-brand-b1');
  await next();
  await select('vehicle-step-model-m1');
  await next();
  await select('vehicle-step-category-c1');
  await next();
  expect(tree.root.findByType(SelectDropdown).props.data[0].fuel_type_id).toBe('f1');
  await act(async () => tree.root.findByType(OnboardingLayout).props.onBack());
  expect(tree.root.findAllByProps({ testID: 'vehicle-step-category-c1' }).length).toBeGreaterThan(0);
  expect(continueBtn().props.disabled).toBe(false);
  await next();
  await act(async () => {
    const picker = tree.root.findByType(SelectDropdown);
    picker.props.onSelect(picker.props.data[0], 0);
  });
  await act(async () => tree.root.findAllByType(TextInput).find(node => node.props.testID === 'registration-vehicle-number')!.props.onChangeText('RJ14AB1234'));
  await next();
  expect(tree.root.findAllByProps({ testID: 'registration-checklist-vehicle' }).length).toBeGreaterThan(0);
  expect(JSON.stringify(tree.toJSON())).toContain('Completed');
  expect(JSON.stringify(tree.toJSON())).not.toContain('invitation-code');
});

test('Company Vehicle offers Staff and preserves service/work choices through Back', async () => {
  await mount();
  await select('mode-fleet');
  await next();
  await act(async () => checkbox('Chauffeur Service').props.onValueChange(true));
  await next();
  expect(tree.root.findAllByType(RadioButton).map(node => node.props.label)).toEqual(['Staff', 'Hybrid', 'Freelancer']);
  await act(async () => radio('Staff').props.onValueChange(true));
  await act(async () => tree.root.findByType(OnboardingLayout).props.onBack());
  expect(checkbox('Chauffeur Service').props.value).toBe(true);
  expect(checkbox('Ride Booking').props.value).toBe(false);
  await next();
  expect(radio('Staff').props.value).toBe(true);
  await next();
  expect(saveRegistrationPreferences).toHaveBeenCalledWith('reg-token', ['chauffeur'], 'salary');
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Personal details');
});

test('bank is a separate detail with only returned fields; local Submit validates before returning to checklist', async () => {
  jest.mocked(loadRegistrationForm).mockResolvedValue({ ...form, fields: [
    ...form.fields,
    { key: 'bank_account', type: 'text', label: 'Bank account from workspace', enabled: true, required: true, options: [], expiry: false },
    { key: 'government_id_file', type: 'file', label: 'Hidden ID', enabled: false, required: true, options: [], expiry: false },
  ] });
  await mount();
  await select('mode-fleet');
  await next();
  await act(async () => checkbox('Ride Booking').props.onValueChange(true));
  await next();
  await act(async () => radio('Staff').props.onValueChange(true));
  await next();
  expect(tree.root.findAllByProps({ testID: 'registration-category-bank' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'registration-category-government_id' })).toHaveLength(0);
  await select('registration-category-bank');
  expect(tree.root.findAllByType(TextInput).map(node => node.props.testID)).toEqual(['registration-bank_account']);
  await next();
  expect(tree.root.findAllByType(TextInput)[0].props.error).toBeTruthy();
  expect(submitRegistration).not.toHaveBeenCalled();
  await act(async () => tree.root.findAllByType(TextInput)[0].props.onChangeText('Returned bank details'));
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('storage unavailable'));
  await next();
  expect(tree.root.findAllByProps({ testID: 'registration-detail-bank' }).length).toBeGreaterThan(0);
  expect(submitRegistration).not.toHaveBeenCalled();
  await next();
  expect(tree.root.findAllByProps({ testID: 'registration-checklist-driver' }).length).toBeGreaterThan(0);
  expect(submitRegistration).not.toHaveBeenCalled();
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  await select('registration-category-bank');
  expect(tree.root.findAllByType(TextInput)[0].props.value).toBe('Returned bank details');
  await act(async () => tree.root.findByType(OnboardingLayout).props.onBack());
  expect(tree.root.findAllByProps({ testID: 'registration-checklist-driver' }).length).toBeGreaterThan(0);
});
