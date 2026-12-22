import { PermissionsAndroid, Platform } from 'react-native';
import { logger } from '@/utils/logger';
import { requestDriverPermission } from './driverPermissions';
import { ENDPOINTS } from './config';
import { driverRequest, DriverApiError } from './rest/driverClient';

type FirebaseMessaging = typeof import('@react-native-firebase/messaging');

let unregisterCurrent: (() => Promise<() => void>) | undefined;

async function removeDevice(token: string, signal: AbortSignal) {
  const result = await driverRequest<{ registered: boolean }>(ENDPOINTS.DRIVER_TRIPS.DEVICES, {
    method: 'DELETE', authenticated: true, body: { token }, signal,
  });
  if (result?.registered !== false) throw new DriverApiError(200, 'invalid_response');
}

export async function unregisterDriverPush() {
  return unregisterCurrent?.();
}

async function notificationsAllowed(api: FirebaseMessaging, messaging: ReturnType<FirebaseMessaging['getMessaging']>) {
  if (Platform.OS === 'ios') {
    const status = await api.requestPermission(messaging);
    if (status !== api.AuthorizationStatus.AUTHORIZED &&
        status !== api.AuthorizationStatus.PROVISIONAL) return false;
    if (!api.isDeviceRegisteredForRemoteMessages(messaging)) {
      await api.registerDeviceForRemoteMessages(messaging);
    }
  } else if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  return true;
}

// A session owns its listeners, pending requests and device token. Never persist it in AsyncStorage.
export function startDriverPush(refresh: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const listeners: Array<() => void> = [];
  let currentToken: string | undefined;
  let queue = Promise.resolve();
  let leaving = false;
  const register = (token: string) => {
    queue = queue.then(async () => {
      if (signal.aborted || leaving || !token || token === currentToken) return;
      const previous = currentToken;
      const result = await driverRequest<{ registered: boolean; push_enabled: boolean }>(
        ENDPOINTS.DRIVER_TRIPS.DEVICES, {
          method: 'POST', authenticated: true, signal, body: { token, platform: Platform.OS },
        },
      );
      if (result?.registered !== true) throw new DriverApiError(200, 'invalid_response');
      currentToken = token;
      if (result.push_enabled !== true) logger.warn('driver_push.disabled', { scope: 'push' });
      if (previous) await removeDevice(previous, signal);
    }).catch(() => {
      if (!signal.aborted) logger.warn('driver_push.registration_failed', { scope: 'push' });
    });
  };
  const unregister = async () => {
    leaving = true;
    await queue;
    try {
      if (currentToken && !signal.aborted) await removeDevice(currentToken, signal);
      const removed = currentToken;
      currentToken = undefined;
      return () => {
        leaving = false;
        if (removed && !signal.aborted) register(removed);
      };
    } catch (error) {
      leaving = false;
      throw error;
    }
  };
  unregisterCurrent = unregister;
  const init = async () => {
    const api: FirebaseMessaging = require('@react-native-firebase/messaging');
    if (signal.aborted || leaving) return;
    const messaging = api.getMessaging();
    listeners.push(api.onMessage(messaging, refresh));
    listeners.push(api.onNotificationOpenedApp(messaging, refresh));
    if (await api.getInitialNotification(messaging) && !signal.aborted) refresh();
    const allowed = await requestDriverPermission(async () =>
      !signal.aborted && !leaving && notificationsAllowed(api, messaging),
    );
    if (!allowed) return;
    if (signal.aborted || leaving) return;
    let rotated = false;
    listeners.push(api.onTokenRefresh(messaging, token => {
      rotated = true;
      register(token);
    }));
    const initial = await api.getToken(messaging);
    if (!rotated) register(initial);
  };
  void init().catch(() => {
    if (!signal.aborted) logger.warn('driver_push.unavailable', { scope: 'push' });
  });
  return () => {
    controller.abort();
    listeners.forEach(remove => remove());
    if (unregisterCurrent === unregister) unregisterCurrent = undefined;
  };
}
