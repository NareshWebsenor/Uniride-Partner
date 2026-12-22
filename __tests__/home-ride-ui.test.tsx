import { useAuthStore } from '@/store/authStore';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, AppState, Vibration } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HomeScreen from '@/screens/main/tab/HomeScreen';
import { Button, ToastProvider } from '@/components/ui';
import { respondToOffer } from '@/service/rest/driverTrips';
jest.mock('@/service/rest/driverTrips', () => ({
  respondToOffer: jest.fn(async () => 'booking'), createIdempotencyKey: () => 'key',
  getDriverTripPage: async () => ({items: [], hasMore: false}), getDriverOffers: async () => [],
}));

import SwipeAction from '@/components/ui/SwipeAction';
import { useTripsStore } from '@/store/tripsStore';
import { useHomeRideStore } from '@/store/homeRideStore';
import { useNotificationPreferencesStore } from '@/store/notificationPreferencesStore';
import { updateDriverAvailability } from '@/service/rest/driverAvailability';
import i18n from '@/localizations';

jest.mock('react-native-video', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return function Player(props: object) {
    return ReactModule.createElement(View, props);
  };
});

jest.mock('@/service/config', () => ({ GOOGLE_API_KEY: '', GOOGLE_ROUTES_KEY: '' }));
jest.mock('@/service/rest/driverAvailability', () => ({
  updateDriverAvailability: jest.fn(async (availability) => ({ driver_id: 'driver', availability })),
}));
jest.mock('@/service/driverSession', () => ({
  syncDriverProfileCache: jest.fn(async (profile) => {
    require('@/store/authStore').useAuthStore.getState().setDriverProfile(profile);
    return true;
  }),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));
let tree: Renderer.ReactTestRenderer;
const originalState = AppState.currentState;
beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(updateDriverAvailability).mockImplementation(async (availability) => ({
    driver_id: 'driver',
    availability,
  }));
  useAuthStore.setState({ token: 'test-session', sessionExpiresAt: 9999999999999,
    driverProfile: { id: 'driver', name: 'Test', email: 'test@example.invalid', status: 'active' } });
  jest.useFakeTimers();
  jest.setSystemTime(100000);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  AppState.currentState = 'active';
  useNotificationPreferencesStore.setState({
    sound: 'classic',
    vibrate: true,
    notificationsEnabled: true,
  });
  useHomeRideStore.getState().reset();
  useTripsStore.getState().reset();
  await i18n.changeLanguage('en');
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  AppState.currentState = originalState;
  jest.useRealTimers(); jest.restoreAllMocks();
});
const mount = async () => {
  await act(async () => {
    tree = Renderer.create(<SafeAreaProvider><ToastProvider><HomeScreen /></ToastProvider></SafeAreaProvider>);
  });
};
const press = async (title: string) => {
  await act(async () => {
    await tree.root.findAllByType(Button).find(node => node.props.title === title)!.props.onPress();
  });
};

const receive = async () => act(async () => {
  useHomeRideStore.getState().receiveOffer({
    id: 'offer', pickup: 'A', dropoff: 'B', rider: '', durationMs: 15000, expiresAt: Date.now() + 15000,
  });
});

test('accept uses server response without a local OTP', async () => {
  await mount();
  expect(tree.root.findAllByProps({ testID: 'home-offline' }).length).toBeGreaterThan(0);
  await press('Go Online');
  expect(tree.root.findAllByProps({ testID: 'home-online' }).length).toBeGreaterThan(0);
  await receive();
  expect(tree.root.findAllByProps({ testID: 'home-request' }).length).toBeGreaterThan(0);
  await press('Accept ride');
  expect(respondToOffer).toHaveBeenCalledWith('offer', 'accept', 'key');
  expect(useHomeRideStore.getState().ride.status).toBe('online');
});

test('request expiry returns to online panel and language changes keep working', async () => {
  await mount();
  await press('Go Online');
  await receive();
  await act(async () => jest.advanceTimersByTime(15000));
  expect(tree.root.findAllByProps({ testID: 'home-online' }).length).toBeGreaterThan(0);
  await act(async () => { await i18n.changeLanguage('es'); });
  expect(tree.root.findAllByType(Button).some(node => node.props.title === 'Desconectarse')).toBe(true);
  await press('Desconectarse');
  expect(useHomeRideStore.getState().ride.status).toBe('offline');
});

test('pending account keeps Home layout but Online shows verification toast and receives no order', async () => {
  useAuthStore.setState({ token: null, driverProfile: null });
  await mount();
  await press('Go Online');
  expect(useHomeRideStore.getState().ride.status).toBe('offline');
  expect(JSON.stringify(tree.toJSON())).toContain('Your account is not verified.');
  await act(async () => jest.advanceTimersByTime(6000));
  expect(useHomeRideStore.getState().ride.status).toBe('offline');
});

test('Go Online / Go Offline call availability API and show error toast on failure', async () => {
  await mount();
  jest.mocked(updateDriverAvailability).mockRejectedValueOnce(new Error('network'));
  await press('Go Online');
  expect(updateDriverAvailability).toHaveBeenCalledWith('available');
  expect(useHomeRideStore.getState().ride.status).toBe('offline');
  expect(JSON.stringify(tree.toJSON())).toContain(i18n.t('driverRegistration.requestFailed'));

  await press('Go Online');
  expect(useHomeRideStore.getState().ride.status).toBe('online');
  expect(useAuthStore.getState().driverProfile?.availability).toBe('available');
  expect(tree.root.findAllByType(Button).map(node => node.props.title).filter(Boolean)).toEqual(['Go Offline']);

  await press('Go Offline');
  expect(updateDriverAvailability).toHaveBeenLastCalledWith('offline');
  expect(useHomeRideStore.getState().ride.status).toBe('offline');
  expect(useAuthStore.getState().driverProfile?.availability).toBe('offline');
});

test('incoming ride request plays saved alert sound and vibrates per preferences', async () => {
  const vibrateSpy = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  const cancelSpy = jest.spyOn(Vibration, 'cancel').mockImplementation(() => {});
  useNotificationPreferencesStore.setState({
    sound: 'bell',
    vibrate: true,
    notificationsEnabled: true,
  });
  await mount();
  await press('Go Online');
  await receive();
  const players = tree.root.findAll(
    node => node.props.testID === 'alert-tone-player' && typeof node.type === 'string',
  );
  expect(players.length).toBe(1);
  expect(players[0].props.repeat).toBe(true);
  expect(vibrateSpy).toHaveBeenCalledTimes(1);

  await press('Decline');
  expect(cancelSpy).toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'alert-tone-player' })).toHaveLength(0);

  vibrateSpy.mockClear();
  useNotificationPreferencesStore.setState({
    sound: 'pulse',
    vibrate: false,
    notificationsEnabled: false,
  });
  await act(async () => {
    useHomeRideStore.getState().receiveOffer({
      id: 'offer-2',
      fare: 200,
      currency: 'USD',
      pickup: 'A',
      dropoff: 'B',
      rider: 'Rider',
      rating: '5.0',
      durationMs: 15000,
      expiresAt: Date.now() + 15000,
    });
  });
  expect(tree.root.findAllByProps({ testID: 'alert-tone-player' })).toHaveLength(0);
  expect(vibrateSpy).not.toHaveBeenCalled();
});

test('reuses the active ride panel and swipe with the server start action', async () => {
  const perform = jest.spyOn(useTripsStore.getState(), 'performAction').mockResolvedValue(undefined);
  useTripsStore.setState({ upcoming: [{
    role: 'driver', booking_id: 'booking', booking_reference: 'REF', trip_state: 'arrived',
    service_name: '', pickup_at: '', expected_end_at: null, pickup_label: 'A', dropoff_label: 'B',
    pickup_location: null, dropoff_location: null, passenger_name: null, passenger_phone: null,
    passengers: 2, luggage: 0, arrived_at: null, started_at: null, vehicle_label: null, assignment_id: 'a',
    next_actions: [{ action: 'start', label: 'Start now', available_at: null }],
  }] });
  await mount();
  const swipe = tree.root.findByType(SwipeAction);
  expect(swipe.props.label).toBe('Start now');
  expect(tree.root.findAllByProps({ testID: 'ride-otp-input' })).toHaveLength(0);
  await act(async () => swipe.props.onComplete());
  expect(perform).toHaveBeenCalledWith('booking', 'start', undefined);
});

test('server on_trip hides availability actions while trip details load', async () => {
  useAuthStore.setState({ driverProfile: {
    id: 'driver', name: 'Test', email: 'test@example.invalid', status: 'active', availability: 'on_trip',
  } });
  useHomeRideStore.getState().syncAvailability('on_trip');
  await mount();
  expect(JSON.stringify(tree.toJSON())).toContain(i18n.t('homeRide.onTrip'));
  expect(tree.root.findAllByType(Button).filter(node => node.props.title)).toHaveLength(0);
  expect(updateDriverAvailability).not.toHaveBeenCalled();
});
