import { useAuthStore } from '@/store/authStore';
import { respondToOffer } from '@/service/rest/driverTrips';
jest.mock('@/service/rest/driverTrips', () => ({
  respondToOffer: jest.fn(), createIdempotencyKey: jest.fn(() => 'retry-key'),
}));
import { useHomeRideStore } from '@/store/homeRideStore';
import { updateDriverAvailability } from '@/service/rest/driverAvailability';

jest.mock('@/service/rest/driverAvailability', () => ({
  updateDriverAvailability: jest.fn(),
}));
jest.mock('@/service/driverSession', () => ({
  syncDriverProfileCache: jest.fn(async (profile) => {
    require('@/store/authStore').useAuthStore.getState().setDriverProfile(profile);
    return true;
  }),
}));

const store = () => useHomeRideStore.getState();
const advanceTo = (time: number) => {
  jest.setSystemTime(time);
  store().tick();
};
const offer = { id: 'offer', pickup: 'A', dropoff: 'B', rider: '', durationMs: 15000, expiresAt: 120000 };
const request = () => {
  store().syncAvailability('available');
  store().receiveOffer(offer);
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ token: 'test-session', sessionExpiresAt: 9999999999999,
    driverProfile: { id: 'driver', name: 'Test', email: 'test@example.invalid', status: 'active' } });
  jest.useFakeTimers();
  jest.setSystemTime(100_000);
  store().reset();
});
afterEach(() => {
  store().reset();
  jest.useRealTimers();
});

test('online stays idle until a real offer arrives', () => {
  store().syncAvailability('available');
  advanceTo(105000);
  expect(store().ride).toEqual({ status: 'online' });
  store().receiveOffer(offer);
  expect(store().ride).toEqual({ status: 'request', offer });
  advanceTo(120000);
  expect(store().ride.status).toBe('online');
  store().receiveOffer(offer);
  expect(store().ride.status).toBe('online');
});

test('accept at the deadline is rejected before the next tick', async () => {
  request();
  jest.setSystemTime(120000);
  await store().respond(offer.id, 'accept');
  expect(respondToOffer).not.toHaveBeenCalled();
  expect(store().ride.status).toBe('online');
});

test.each(['accept', 'decline'] as const)('only sends %s once and waits for server', async action => {
  request();
  jest.mocked(respondToOffer).mockResolvedValueOnce('booking');
  const pending = store().respond(offer.id, action);
  expect(store().responding).toBe(action);
  await store().respond(offer.id, 'decline');
  await expect(pending).resolves.toBe('booking');
  expect(respondToOffer).toHaveBeenCalledTimes(1);
  expect(store().ride.status).toBe('online');
});

test('network error preserves offer and key for retry', async () => {
  request();
  jest.mocked(respondToOffer).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce('booking');
  await expect(store().respond(offer.id, 'accept')).rejects.toThrow('network');
  expect(store().ride.status).toBe('request');
  await store().respond(offer.id, 'accept');
  expect(jest.mocked(respondToOffer).mock.calls[0]).toEqual(jest.mocked(respondToOffer).mock.calls[1]);
});

test('late result cannot revive a logged out driver', async () => {
  request();
  jest.mocked(respondToOffer).mockResolvedValueOnce('booking');
  const result = store().respond(offer.id, 'accept');
  store().reset();
  await expect(result).resolves.toBeUndefined();
  expect(store().ride.status).toBe('offline');
});

test.each(['pending_review', 'activation_pending', 'suspended', undefined])('backend status %s cannot go online or receive orders', status => {
  useAuthStore.setState({ driverProfile: { id: 'driver', name: 'Test', email: 'test@example.invalid', status } });
  store().syncAvailability('available');
  store().receiveOffer(offer);
  advanceTo(105_000);
  expect(store().ride.status).toBe('offline');
});

test('missing/expired session blocks even an active profile; loss of approval resets online state', () => {
  useAuthStore.setState({ token: null });
  store().syncAvailability('available');
  expect(store().ride.status).toBe('offline');
  useAuthStore.setState({ token: 'test-session', sessionExpiresAt: 99_000 });
  store().syncAvailability('available');
  expect(store().ride.status).toBe('offline');
  useAuthStore.setState({ sessionExpiresAt: 200_000 });
  store().syncAvailability('available');
  expect(store().ride.status).toBe('online');
  useAuthStore.setState({ driverProfile: null });
  expect(store().ride.status).toBe('offline');
});

test('setAvailability calls /driver/availability, prevents duplicate calls, and syncs profile + ride state', async () => {
  let resolveOnline!: (v: { driver_id: string; availability: 'available' }) => void;
  jest.mocked(updateDriverAvailability)
    .mockImplementationOnce(() => new Promise(resolve => { resolveOnline = resolve; }))
    .mockResolvedValueOnce({ driver_id: 'driver', availability: 'offline' });

  const first = store().setAvailability('available');
  expect(store().availabilityPending).toBe(true);
  await store().setAvailability('available');
  expect(updateDriverAvailability).toHaveBeenCalledTimes(1);

  resolveOnline({ driver_id: 'driver', availability: 'available' });
  await first;
  expect(store().availabilityPending).toBe(false);
  expect(store().ride.status).toBe('online');
  expect(useAuthStore.getState().driverProfile?.availability).toBe('available');

  await store().setAvailability('offline');
  expect(store().ride.status).toBe('offline');
  expect(useAuthStore.getState().driverProfile?.availability).toBe('offline');
});

test('setAvailability failure keeps offline state and syncAvailability mirrors /driver/me', async () => {
  jest.mocked(updateDriverAvailability).mockRejectedValueOnce(new Error('network'));
  await expect(store().setAvailability('available')).rejects.toThrow('network');
  expect(store().availabilityPending).toBe(false);
  expect(store().ride.status).toBe('offline');

  store().syncAvailability('available');
  expect(store().ride).toEqual({ status: 'online' });
  store().syncAvailability('offline');
  expect(store().ride).toEqual({ status: 'offline' });
  store().syncAvailability('on_trip');
  expect(store().ride).toEqual({ status: 'online' });
  expect(updateDriverAvailability).toHaveBeenCalledTimes(1);
  store().syncAvailability('offline');
  expect(store().ride).toEqual({ status: 'offline' });
});
