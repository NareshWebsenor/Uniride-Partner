import { useEffect } from 'react';
import { AppState, NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { requestDriverPermission } from '@/service/driverPermissions';
import { useHomeRideStore } from '@/store/homeRideStore';
import { useAuthStore } from '@/store/authStore';
import { submitDriverLocation, type LocationFix } from '@/service/rest/driverLocation';
import { DriverApiError } from '@/service/rest/driverClient';
import { logger } from '@/utils/logger';

interface DriverLocationModule {
  addListener(name: string): void;
  removeListeners(count: number): void;
  start(): Promise<boolean>;
  stop(): void;
}

async function requestLocation() {
  // Core Location prompts when the native manager starts.
  if (Platform.OS !== 'android') return true;
  const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
  const statuses = await PermissionsAndroid.requestMultiple([coarse, fine]);
  return [fine, coarse].some(key => statuses[key] === PermissionsAndroid.RESULTS.GRANTED);
}

export function useDriverLocation() {
  const token = useAuthStore(state => state.token);
  const availability = useAuthStore(state => state.driverProfile?.availability);
  const enabled = availability === 'available' || availability === 'on_trip';
  useEffect(() => {
    const native: DriverLocationModule | undefined = NativeModules.DriverLocation;
    if (!native || !token || !enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;
    let starting = false;
    let running = false;
    let nextSend = 0;
    let previous = 0;
    const canSend = () => {
      const session = useAuthStore.getState();
      const status = session.driverProfile?.availability;
      return !signal.aborted && session.token === token && (status === 'available' || status === 'on_trip');
    };
    const onFix = async (fix: LocationFix) => {
      const now = Date.now();
      if (!canSend() || busy || now < nextSend || fix.timestamp <= previous) return;
      busy = true;
      try {
        if (!await submitDriverLocation(fix, signal) || !canSend()) return;
        useHomeRideStore.setState({ position: { latitude: fix.latitude, longitude: fix.longitude } });
        previous = fix.timestamp;
        nextSend = now + 10000;
      } catch (error) {
        if (!signal.aborted) {
          nextSend = now + 1000 * (error instanceof DriverApiError ? error.retryAfterSeconds ?? 10 : 10);
          logger.warn('driver_location.update_failed', { scope: 'location' });
        }
      } finally {
        busy = false;
      }
    };
    const fixes = new NativeEventEmitter(native).addListener('DriverLocationFix', onFix);
    // Start only while visible. A running service continues across background transitions.
    const start = async () => {
      if (running || starting || signal.aborted || AppState.currentState !== 'active') return;
      starting = true;
      try {
        const allowed = await requestDriverPermission(async () => !signal.aborted && requestLocation());
        if (!allowed) {
          logger.warn('driver_location.denied', { scope: 'location' });
          return;
        }
        if (!signal.aborted && AppState.currentState === 'active') running = await native.start();
      } catch {
        logger.warn('driver_location.unavailable', { scope: 'location' });
      } finally {
        starting = false;
      }
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void start();
    });
    void start();
    return () => {
      controller.abort();
      useHomeRideStore.setState({ position: undefined });
      subscription.remove();
      fixes.remove();
      native.stop();
    };
  }, [token, enabled]);
}
