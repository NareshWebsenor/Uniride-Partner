import { startDriverPush, unregisterDriverPush } from '@/service/driverPush';
import { driverRequest } from '@/service/rest/driverClient';
import { logoutDriverSession } from '@/service/rest/account';
import * as messaging from '@react-native-firebase/messaging';

jest.mock('@/service/rest', () => ({ client: {} }));
jest.mock('@/service/rest/driverClient', () => ({ driverRequest: jest.fn() }));
jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(() => ({})),
  requestPermission: jest.fn(async () => 1),
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
  isDeviceRegisteredForRemoteMessages: jest.fn(() => true),
  onMessage: jest.fn(() => jest.fn()),
  onNotificationOpenedApp: jest.fn(() => jest.fn()),
  onTokenRefresh: jest.fn(() => jest.fn()),
  getInitialNotification: jest.fn(async () => null),
  getToken: jest.fn(async () => 'one'),
}));

const flush = () => new Promise<void>(resolve => setImmediate(resolve));
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(driverRequest).mockImplementation(async (path, options) => {
    if (path.endsWith('/logout')) return { logged_out: true };
    return { registered: options?.method === 'POST', push_enabled: true };
  });
});

it('registers, rotates and removes the current device before logout', async () => {
  const refresh = jest.fn();
  const stop = startDriverPush(refresh);
  try {
    await flush();
    jest.mocked(messaging.onTokenRefresh).mock.calls[0][1]('two');
    await flush();
    jest.mocked(messaging.onNotificationOpenedApp).mock.calls[0][1]({ fcmOptions: {} });
    expect(refresh).toHaveBeenCalledTimes(1);
    await logoutDriverSession();
    expect(jest.mocked(driverRequest).mock.calls.map(([path, options]) => [
      path, options?.method, options?.body,
    ])).toEqual([
      ['/driver-trips/devices', 'POST', { token: 'one', platform: 'ios' }],
      ['/driver-trips/devices', 'POST', { token: 'two', platform: 'ios' }],
      ['/driver-trips/devices', 'DELETE', { token: 'one' }],
      ['/driver-trips/devices', 'DELETE', { token: 'two' }],
      ['/driver-auth/logout', 'POST', undefined],
    ]);
  } finally {
    stop();
  }
});

it('cancels initialization on session expiry', async () => {
  const stop = startDriverPush(jest.fn());
  stop();
  await flush();
  await unregisterDriverPush();
  expect(driverRequest).not.toHaveBeenCalled();
});

it('restores push registration if server logout fails and session remains', async () => {
  const stop = startDriverPush(jest.fn());
  try {
    await flush();
    jest.mocked(driverRequest)
      .mockResolvedValueOnce({ registered: false })
      .mockRejectedValueOnce(new Error('offline'));
    await expect(logoutDriverSession()).rejects.toThrow('offline');
    await flush();
    expect(driverRequest).toHaveBeenLastCalledWith('/driver-trips/devices', expect.objectContaining({
      method: 'POST', body: { token: 'one', platform: 'ios' },
    }));
  } finally {
    stop();
  }
});

it('does not register a device after notification permission denial', async () => {
  jest.mocked(messaging.requestPermission).mockResolvedValueOnce(0);
  const stop = startDriverPush(jest.fn());
  try {
    await flush();
    expect(driverRequest).not.toHaveBeenCalled();
    expect(messaging.getToken).not.toHaveBeenCalled();
  } finally {
    stop();
  }
});
