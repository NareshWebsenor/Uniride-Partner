import { driverRequest } from '@/service/rest/driverClient';
import { locationPayload, submitDriverLocation } from '@/service/rest/driverLocation';

jest.mock('@/service/rest/driverClient', () => ({ driverRequest: jest.fn() }));

const now = Date.now();
const fix = { timestamp: now, latitude: 26, longitude: 75, accuracy: 10 };

it.each([-120001, 30001, NaN])('drops stale or invalid fix at offset %s', offset => {
  expect(locationPayload({ ...fix, timestamp: now + offset }, now)).toBeNull();
});

it.each([-120000, 30000])('accepts limits and omits bad accuracy at offset %s', offset => {
  expect(locationPayload({ ...fix, timestamp: now + offset, accuracy: 10001 }, now)).toEqual({
    latitude: 26, longitude: 75, recorded_at: new Date(now + offset).toISOString(),
  });
});

it('posts the reading with session, respects cancellation and never replays stale readings', async () => {
  jest.mocked(driverRequest).mockResolvedValue({ updated: true });
  const controller = new AbortController();
  await submitDriverLocation(fix, controller.signal);
  await submitDriverLocation({ ...fix, timestamp: now - 130000 }, controller.signal);
  controller.abort();
  await submitDriverLocation(fix, controller.signal);
  expect(driverRequest).toHaveBeenCalledTimes(1);
  expect(driverRequest).toHaveBeenCalledWith('/driver-trips/location', {
    method: 'POST', authenticated: true, signal: controller.signal,
    body: { latitude: 26, longitude: 75, accuracy_m: 10, recorded_at: new Date(now).toISOString() },
  });
});
