import { clearRegistrationDraft, saveRegistrationStatus, useRegistrationStore } from '@/store/registrationStore';
import { ToastProvider } from '@/components/ui';
import React from 'react';
import '@/localizations';
import Renderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Application from '@/navigations/Application';
import { restoreDriverSession, syncDriverProfileCache } from '@/service/driverSession';
import { getDriverProfile } from '@/service/rest/auth';
import { isSameDriverProfile, useAuthStore } from '@/store/authStore';
import { resolveTheme, useThemeStore } from '@/store/themeStore';
import { navigationRef } from '@/utils/navigation.utils';

jest.mock('@react-native-firebase/messaging', () => jest.fn());
jest.mock('@/utils/notification.utils', () => ({
  stopNotificationSound: jest.fn(),
}));
jest.mock('react-native-image-crop-picker', () => ({
  openCamera: jest.fn(),
  openPicker: jest.fn(),
}));
jest.mock('@/service/driverSession', () => ({
  clearDriverSession: jest.fn().mockResolvedValue(undefined),
  getRegistrationCredential: jest.fn().mockResolvedValue(null),
  restoreDriverSession: jest.fn().mockResolvedValue(false),
  syncDriverProfileCache: jest.fn(),
}));
jest.mock('@/service/rest/auth', () => ({
  getDriverProfile: jest.fn().mockRejectedValue(new Error('offline')),
}));
jest.mock('@/service/config', () => ({
  ...jest.requireActual('@/service/config'),
  DRIVER_API_URL: 'https://driver.example.test/v1',
  DRIVER_WORKSPACE: 'uniride',
  GOOGLE_API_KEY: '',
  GOOGLE_ROUTES_KEY: '',
}));
jest.mock('@/service/rest/driverTrips', () => ({
  getDriverTrips: jest.fn().mockResolvedValue([]),
  getDriverOffers: jest.fn().mockResolvedValue([]),
  sendDriverTripAction: jest.fn().mockResolvedValue({}),
}));

const flushPromises = async () => {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve();
  }
};

beforeEach(async () => {
  await clearRegistrationDraft();
  jest.clearAllMocks();
  jest.useFakeTimers();
  useThemeStore.setState(resolveTheme('light', 'light'));
  useAuthStore.getState().resetUser();
  jest.mocked(restoreDriverSession).mockResolvedValue(false);
  jest.mocked(getDriverProfile).mockRejectedValue(new Error('offline'));
  jest.mocked(syncDriverProfileCache).mockImplementation(async (profile) => {
    const prev = useAuthStore.getState().driverProfile;
    if (isSameDriverProfile(prev, profile)) return false;
    useAuthStore.getState().setDriverProfile(profile);
    return true;
  });
});

afterEach(() => {
  jest.useRealTimers();
});

test('Application starts at SplashScreen and transitions to LoginScreen when logged out', async () => {
  const onRouteChange = jest.fn();
  let tree!: Renderer.ReactTestRenderer;

  await act(async () => {
    tree = Renderer.create(
      <SafeAreaProvider><ToastProvider>
        <Application onRouteChange={onRouteChange} />
      </ToastProvider></SafeAreaProvider>,
    );
    await flushPromises();
  });

  expect(onRouteChange).toHaveBeenLastCalledWith('SplashScreen');
  expect(
    tree.root.findAllByProps({ testID: 'splash-screen' }).length,
  ).toBeGreaterThan(0);

  await act(async () => {
    jest.advanceTimersByTime(700);
    await flushPromises();
  });

  expect(onRouteChange).toHaveBeenLastCalledWith('LoginScreen');
  expect(
    tree.root.findAllByProps({ testID: 'auth-entry' }).length,
  ).toBeGreaterThan(0);
  expect(
    tree.root.findAllByProps({ testID: 'login-tab' }).length,
  ).toBeGreaterThan(0);
  expect(
    tree.root.findAllByProps({ testID: 'register-tab' }).length,
  ).toBeGreaterThan(0);

  await act(async () => {
    navigationRef.resetRoot({
      index: 0,
      routes: [{ name: 'MainStack' }],
    });
    await flushPromises();
  });

  expect(navigationRef.getCurrentRoute()?.name).toBe('LoginScreen');

  await act(async () => {
    tree.unmount();
  });
});

test('Application transitions from SplashScreen to MainStack when a valid session restores', async () => {
  jest.mocked(restoreDriverSession).mockImplementationOnce(async () => {
    useAuthStore.setState({
      token: 'driver-session-token',
      sessionExpiresAt: Date.now() + 60_000,
    });
    return true;
  });
  const onRouteChange = jest.fn();
  let tree!: Renderer.ReactTestRenderer;

  await act(async () => {
    tree = Renderer.create(
      <SafeAreaProvider><ToastProvider>
        <Application onRouteChange={onRouteChange} />
      </ToastProvider></SafeAreaProvider>,
    );
    await flushPromises();
  });

  expect(onRouteChange).toHaveBeenLastCalledWith('SplashScreen');

  await act(async () => {
    jest.advanceTimersByTime(700);
    await flushPromises();
  });

  expect(onRouteChange).toHaveBeenLastCalledWith('MainStack');
  expect(
    tree.root.findAllByProps({ testID: 'home-screen' }).length,
  ).toBeGreaterThan(0);

  await act(async () => {
    tree.unmount();
  });
});

test('pending submission restores Home without a session and keeps all five tabs', async () => {
  await saveRegistrationStatus('application', 'test@example.invalid', 'pending_review');
  useRegistrationStore.setState({ draft: null });
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(<SafeAreaProvider><ToastProvider><Application /></ToastProvider></SafeAreaProvider>);
    await flushPromises();
  });
  await act(async () => {
    jest.advanceTimersByTime(700);
    await flushPromises();
  });
  expect(navigationRef.getCurrentRoute()?.name).toBe('Home');
  expect(useAuthStore.getState().token).toBeFalsy();
  expect(tree.root.findAllByProps({ testID: 'home-screen' }).length).toBeGreaterThan(0);
  const main = navigationRef.getRootState().routes.find(route => route.name === 'MainStack');
  expect(main?.state?.routes.map(route => route.name)).toEqual(['Home', 'Trips', 'Earnings', 'Inbox', 'Menu']);
  await act(async () => tree.unmount());
});

test('always calls /driver/me on restart even with cached profile and updates only when changed', async () => {
  const cachedProfile = {
    id: 'user-1',
    driver_id: 'drv-1',
    email: 'driver@example.com',
    name: 'Naresh Di Gaddi',
    status: 'pending',
  };
  jest.mocked(restoreDriverSession).mockImplementationOnce(async () => {
    useAuthStore.setState({
      token: 'driver-session-token',
      sessionExpiresAt: Date.now() + 60_000,
      driverProfile: cachedProfile,
    });
    return true;
  });
  jest.mocked(getDriverProfile).mockResolvedValueOnce({ ...cachedProfile });

  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <SafeAreaProvider><ToastProvider><Application /></ToastProvider></SafeAreaProvider>,
    );
    await flushPromises();
  });
  await act(async () => {
    jest.advanceTimersByTime(700);
    await flushPromises();
  });

  expect(getDriverProfile).toHaveBeenCalledTimes(1);
  expect(syncDriverProfileCache).toHaveBeenCalledWith(cachedProfile);
  expect(useAuthStore.getState().driverProfile).toBe(cachedProfile);
  await act(async () => tree.unmount());

  // Next restart: backend returns approved profile; store updates to the new profile.
  const approvedProfile = { ...cachedProfile, status: 'active' };
  await saveRegistrationStatus('application', 'driver@example.com', 'pending_review');
  useAuthStore.getState().resetUser();
  jest.mocked(restoreDriverSession).mockImplementationOnce(async () => {
    useAuthStore.setState({
      token: 'driver-session-token',
      sessionExpiresAt: Date.now() + 60_000,
      driverProfile: cachedProfile,
    });
    return true;
  });
  jest.mocked(getDriverProfile).mockResolvedValueOnce(approvedProfile);

  await act(async () => {
    tree = Renderer.create(
      <SafeAreaProvider><ToastProvider><Application /></ToastProvider></SafeAreaProvider>,
    );
    await flushPromises();
  });
  await act(async () => {
    jest.advanceTimersByTime(700);
    await flushPromises();
  });

  expect(getDriverProfile).toHaveBeenCalledTimes(2);
  expect(useAuthStore.getState().driverProfile).toEqual(approvedProfile);
  expect(useRegistrationStore.getState().draft).toBeNull();
  await act(async () => tree.unmount());
});

test('keeps cached driverProfile unchanged when /driver/me fails on restart', async () => {
  const cachedProfile = {
    id: 'user-1',
    driver_id: 'drv-1',
    email: 'driver@example.com',
    name: 'Naresh Di Gaddi',
    status: 'pending',
  };
  jest.mocked(restoreDriverSession).mockImplementationOnce(async () => {
    useAuthStore.setState({
      token: 'driver-session-token',
      sessionExpiresAt: Date.now() + 60_000,
      driverProfile: cachedProfile,
    });
    return true;
  });

  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <SafeAreaProvider><ToastProvider><Application /></ToastProvider></SafeAreaProvider>,
    );
    await flushPromises();
  });
  await act(async () => {
    jest.advanceTimersByTime(700);
    await flushPromises();
  });

  expect(getDriverProfile).toHaveBeenCalledTimes(1);
  expect(useAuthStore.getState().driverProfile).toBe(cachedProfile);
  await act(async () => tree.unmount());
});
