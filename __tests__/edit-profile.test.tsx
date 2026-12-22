import { resolveDriverAssetSource } from '@/utils/menuDocuments';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ImagePicker from 'react-native-image-crop-picker';
import i18n from '@/localizations';
import { Dropdown, ToastProvider } from '@/components/ui';
import EditProfileScreen from '@/screens/main/menu/EditProfileScreen';
import MenuProfileCard from '@/screens/main/menu/MenuProfileCard';
import type { DriverProfile } from '@/interface/driverRegistration.type';
import { driverClient } from '@/service/rest/driverClient';
import {
  updateDriverProfile,
  uploadDriverProfilePhoto,
} from '@/service/rest/driverProfile';
import { useAuthStore } from '@/store/authStore';
import {
  buildProfilePatch,
  initialEditProfileForm,
  validateProfilePatch,
} from '@/utils/editProfile';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));
jest.mock('react-native-image-crop-picker', () => ({
  openCamera: jest.fn(),
  openPicker: jest.fn(),
}));
jest.mock('@/service/config', () => ({
  ...jest.requireActual('@/service/config'),
  DRIVER_API_URL: 'https://driver.example/v1',
  DRIVER_BASE_URL: 'https://driver.example',
  DRIVER_WORKSPACE: 'uniride',
}));
jest.mock('@/service/driverSession', () => ({
  clearDriverSession: jest.fn().mockResolvedValue(undefined),
  getDriverSessionToken: jest.fn().mockResolvedValue('driver-jwt'),
  syncDriverProfileCache: jest.fn(async (profile) => {
    require('@/store/authStore').useAuthStore.getState().setDriverProfile(profile);
    return true;
  }),
}));

const baseProfile: DriverProfile = {
  id: 'drv-1',
  driver_id: 'drv-1',
  code: 'DRV00009',
  email: 'naresh@gmail.com',
  name: 'Naresh Di Gaddi',
  phone: '+919988776655',
  date_of_birth: '2001-08-27',
  gender: 'Male',
  emergency_contact: 'Priya Gaddi – +1 242 555 0199',
  photo: { name: 'old.jpg', url: '/v1/driver/files/old.jpg' },
  status: 'active',
  address: {
    line1: '12 Bay Street',
    line2: 'Apt 4',
    city: 'Nassau',
    region: 'New Providence',
    postcode: 'N-1234',
    country: 'BS',
  },
};

let fetchMock: jest.SpyInstance<ReturnType<typeof fetch>, Parameters<typeof fetch>>;
const originalAdapter = driverClient.defaults.adapter;
const respond = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('en');
  useAuthStore.setState({
    token: 'driver-jwt',
    sessionExpiresAt: Date.now() + 60_000,
    driverProfile: baseProfile,
  });
  fetchMock = jest.spyOn(global, 'fetch');
  driverClient.defaults.adapter = async (config) => {
    const response = await fetch(driverClient.getUri(config), {
      method: config.method?.toUpperCase(),
      headers: Object.fromEntries(
        Object.entries(config.headers.toJSON()).map(([k, v]) => [k, String(v)]),
      ),
      body: config.data,
    });
    return {
      data: await response.text(),
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      config,
    };
  };
});

afterEach(() => {
  driverClient.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

test('buildProfilePatch sends only changed fields and sends full address when any address field changes', () => {
  const initial = initialEditProfileForm(baseProfile);
  expect(buildProfilePatch(baseProfile, initial)).toEqual({});
  expect(validateProfilePatch({})).toBe('menuProfile.emptyPatch');

  const phonePatch = buildProfilePatch(baseProfile, {
    ...initial,
    phone: '+1 242 555 0134',
  });
  expect(phonePatch).toEqual({ phone: '+1 242 555 0134' });
  expect(validateProfilePatch(phonePatch)).toBeNull();

  const cityPatch = buildProfilePatch(baseProfile, {
    ...initial,
    address: { ...initial.address, city: 'Freeport' },
  });
  expect(cityPatch).toEqual({
    address: {
      line1: '12 Bay Street',
      line2: 'Apt 4',
      city: 'Freeport',
      region: 'New Providence',
      postcode: 'N-1234',
      country: 'BS',
    },
  });
  expect(validateProfilePatch(cityPatch)).toBeNull();

  expect(
    validateProfilePatch({
      address: { line1: '12 Bay Street', city: '', country: 'BS' },
    }),
  ).toBe('menuProfile.invalidAddress');
  expect(validateProfilePatch({ date_of_birth: '2020-01-01' }, new Date(2026, 11, 9))).toBe(
    'menuProfile.invalidDob',
  );
  expect(validateProfilePatch({ phone: '123' })).toBe('menuProfile.invalidPhone');
});

test('updateDriverProfile sends PATCH /v1/driver/me and uploadDriverProfilePhoto validates and sends PUT /v1/driver/me/photo', async () => {
  const updated = { ...baseProfile, phone: '+1 242 555 0134' };
  fetchMock.mockResolvedValueOnce(respond(updated));

  const res = await updateDriverProfile({ phone: '+1 242 555 0134' });
  expect(res.phone).toBe('+1 242 555 0134');
  expect(useAuthStore.getState().driverProfile?.phone).toBe('+1 242 555 0134');
  expect(fetchMock).toHaveBeenCalledWith(
    'https://driver.example/v1/driver/me',
    expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ phone: '+1 242 555 0134' }),
      headers: expect.objectContaining({ Authorization: 'Bearer driver-jwt' }),
    }),
  );

  await expect(
    uploadDriverProfilePhoto({
      uri: 'file:///doc.pdf',
      mime: 'application/pdf',
      name: 'doc.pdf',
      size: 1024,
    }),
  ).rejects.toMatchObject({
    status: 400,
    message: 'Only JPEG, PNG and WebP photos are accepted.',
  });

  await expect(
    uploadDriverProfilePhoto({
      uri: 'file:///big.jpg',
      mime: 'image/jpeg',
      name: 'big.jpg',
      size: 2 * 1024 * 1024 + 1,
    }),
  ).rejects.toMatchObject({
    status: 413,
    message: 'The image is larger than 2 MB.',
  });

  const updatedWithPhoto = {
    ...updated,
    photo: { name: 'new.jpg', url: '/v1/driver/files/new.jpg' },
  };
  fetchMock
    .mockResolvedValueOnce(new Response(new Blob(['abc'])))
    .mockResolvedValueOnce(respond(updatedWithPhoto));

  const photoRes = await uploadDriverProfilePhoto({
    uri: 'file:///photo.jpg',
    mime: 'image/jpeg',
    name: 'photo.jpg',
    size: 512,
  });
  expect(photoRes.photo?.url).toBe('/v1/driver/files/new.jpg');
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://driver.example/v1/driver/me/photo',
    expect.objectContaining({
      method: 'PUT',
      headers: expect.objectContaining({
        Authorization: 'Bearer driver-jwt',
        'Content-Type': 'image/jpeg',
      }),
    }),
  );
});

test('MenuProfileCard opens EditProfileScreen and EditProfileScreen saves partial diff and surfaces server error verbatim', async () => {
  let card!: Renderer.ReactTestRenderer;
  await act(async () => {
    card = Renderer.create(
      <SafeAreaProvider>
        <MenuProfileCard />
      </SafeAreaProvider>,
    );
  });
  await act(async () => {
    card.root.findByProps({ testID: 'edit-profile-button' }).props.onPress();
  });
  expect(mockNavigate).toHaveBeenCalledWith('EditProfileScreen');
  await act(async () => card.unmount());

  useAuthStore.setState({ driverProfile: { ...baseProfile, zones: [{ name: 'North' }],
    compensation: { commission_percent: 8 }, tax_id: 'ABC123456', bank_account: { account_number: '1234567890' } } });
  let screen!: Renderer.ReactTestRenderer;
  await act(async () => {
    screen = Renderer.create(
      <SafeAreaProvider>
        <ToastProvider>
          <EditProfileScreen />
        </ToastProvider>
      </SafeAreaProvider>,
    );
  });

  const rendered = JSON.stringify(screen.toJSON());
  expect(rendered).toContain('North');
  expect(rendered).toContain('8%');
  expect(rendered).toContain('••••7890');
  expect(rendered).toContain('••••3456');
  expect(rendered).not.toContain('ABC123456');
  expect(rendered).not.toContain('1234567890');
  // Save is disabled initially when no fields changed
  expect(screen.root.findByProps({ testID: 'edit-profile-save' }).props.disabled).toBe(true);

  await act(async () => {
    screen.root.findByProps({ testID: 'edit-profile-phone' }).props.onChangeText('+1 242 555 0134');
    screen.root.findByType(Dropdown).props.onValueChange('Female');
  });
  expect(screen.root.findByProps({ testID: 'edit-profile-save' }).props.disabled).toBe(false);

  // Server error message is shown verbatim
  fetchMock.mockResolvedValueOnce(
    respond({ error: { code: 'bad_request', message: 'Enter a valid phone number.' } }, 400),
  );
  await act(async () => {
    await screen.root.findByProps({ testID: 'edit-profile-save' }).props.onPress();
  });
  expect(JSON.stringify(screen.toJSON())).toContain('Enter a valid phone number.');
  expect(mockGoBack).not.toHaveBeenCalled();

  // Successful save updates profile and goes back
  fetchMock.mockResolvedValueOnce(respond({ ...baseProfile, phone: '+1 242 555 0134', gender: 'Female' }));
  await act(async () => {
    await screen.root.findByProps({ testID: 'edit-profile-save' }).props.onPress();
  });
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://driver.example/v1/driver/me',
    expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ phone: '+1 242 555 0134', gender: 'Female' }),
    }),
  );
  expect(useAuthStore.getState().driverProfile?.phone).toBe('+1 242 555 0134');
  expect(useAuthStore.getState().driverProfile?.gender).toBe('Female');
  expect(mockGoBack).toHaveBeenCalledTimes(1);

  // Photo picker upload via gallery
  jest.mocked(ImagePicker.openPicker).mockResolvedValueOnce({
    path: '/tmp/avatar.jpg',
    mime: 'image/jpeg',
    filename: 'avatar.jpg',
    size: 1024,
  } as never);
  fetchMock
    .mockResolvedValueOnce(new Response(new Blob(['img'])))
    .mockResolvedValueOnce(respond({ ...baseProfile, photo: { name: 'a.jpg', url: '/v1/driver/files/a.jpg' } }));

  await act(async () => {
    screen.root.findByProps({ testID: 'edit-profile-change-photo' }).props.onPress();
  });
  await act(async () => {
    await screen.root.findByProps({ testID: 'upload-option-gallery' }).props.onPress();
  });
  expect(useAuthStore.getState().driverProfile?.photo?.url).toBe('/v1/driver/files/a.jpg');

  await act(async () => screen.unmount());
});

test('profile assets keep bearer credentials on the gateway', () => {
  expect(resolveDriverAssetSource('https://driver.example.other/file', 'session')).toBeNull();
  expect(resolveDriverAssetSource('/v1/driver/files/photo', 'session')?.headers?.Authorization).toBe('Bearer session');
});

test('profile date of birth permits age 100 but rejects age 101', () => {
  const today = new Date(2026, 11, 22);
  expect(validateProfilePatch({ date_of_birth: '2010-12-22' }, today)).toBeNull();
  expect(validateProfilePatch({ date_of_birth: '1925-12-23' }, today)).toBeNull();
  expect(validateProfilePatch({ date_of_birth: '1925-12-22' }, today)).toBe('menuProfile.invalidDob');
});
