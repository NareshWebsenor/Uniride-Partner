import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { AppState, DeviceEventEmitter, NativeModules } from 'react-native';
import { useDriverLocation } from '@/hooks/useDriverLocation';
import { useAuthStore } from '@/store/authStore';
import { submitDriverLocation } from '@/service/rest/driverLocation';

jest.mock('@/service/driverPermissions', () => ({ requestDriverPermission: async () => true }));
jest.mock('@/service/rest/driverLocation', () => ({ submitDriverLocation: jest.fn(async () => true) }));

function Tracker() {
  useDriverLocation();
  return null;
}

test('offline stops GPS, aborts REST and drops queued fixes after a trip', async () => {
  const original = NativeModules.DriverLocation;
  const state = AppState.currentState;
  const native = { start: jest.fn(async () => true), stop: jest.fn(), addListener: jest.fn(), removeListeners: jest.fn() };
  NativeModules.DriverLocation = native;
  AppState.currentState = 'active';
  const profile = { id: 'driver', name: 'Test', email: 'test@example.invalid', status: 'active' };
  const emit = () => DeviceEventEmitter.emit('DriverLocationFix', { timestamp: Date.now(), latitude: 26, longitude: 75 });
  let tree: Renderer.ReactTestRenderer | undefined;
  try {
    useAuthStore.setState({ token: 'test', driverProfile: { ...profile, availability: 'available' } });
    await act(async () => { tree = Renderer.create(<Tracker />); });
    expect(native.start).toHaveBeenCalledTimes(1);
    await act(async () => {
      useAuthStore.getState().setDriverProfile({ ...profile, availability: 'on_trip' });
      emit();
    });
    expect(submitDriverLocation).toHaveBeenCalledTimes(1);
    const signal = jest.mocked(submitDriverLocation).mock.calls[0][1];
    expect(signal.aborted).toBe(false);
    await act(async () => {
      useAuthStore.getState().setDriverProfile({ ...profile, availability: 'offline' });
    });
    expect(signal.aborted).toBe(true);
    expect(native.stop).toHaveBeenCalledTimes(1);
    emit();
    expect(submitDriverLocation).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => { tree?.unmount(); });
    NativeModules.DriverLocation = original;
    AppState.currentState = state;
    useAuthStore.getState().resetUser();
  }
});
