import { driverClient } from '@/service/rest/driverClient';
import {
  getDriverOffers,
  respondToOffer,
  getDriverTrips,
  sendDriverTripAction,
} from '@/service/rest/driverTrips';
import {
  buildDriverSocketUrl,
  driverSocket,
} from '@/service/socket/driverSocket';
import { useAuthStore } from '@/store/authStore';
import { useHomeRideStore } from '@/store/homeRideStore';
import { useTripsStore } from '@/store/tripsStore';

jest.mock('@/service/config', () => ({
  ...jest.requireActual('@/service/config'),
  DRIVER_API_URL: 'https://driver.example/v1',
  DRIVER_WORKSPACE: 'uniride',
}));
jest.mock('@/service/driverSession', () => ({
  clearDriverSession: jest.fn().mockResolvedValue(undefined),
  getDriverSessionToken: jest.fn().mockResolvedValue('driver-jwt'),
}));

let fetchMock: jest.SpyInstance<ReturnType<typeof fetch>, Parameters<typeof fetch>>;
const originalAdapter = driverClient.defaults.adapter;
const respond = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });

const sampleBooking = {
  booking_id: 'bkg-uuid-18',
  booking_reference: 'BKG-2026-000018',
  service_name: 'Chauffeur Bookings',
  pickup_at: '2026-12-18T19:00:00Z',
  expected_end_at: '2026-12-18T21:00:00Z',
  pickup_label: 'Airport Terminal 1',
  dropoff_label: 'Downtown Hotel',
  pickup_location: null,
  dropoff_location: null,
  trip_state: 'assigned',
  passenger_name: 'Priya',
  passenger_phone: '+919900112233',
  passengers: 1,
  luggage: 1,
  arrived_at: null,
  started_at: null,
  role: 'driver',
  vehicle_label: 'Chevrolet Silverado Coach · 123456789',
  assignment_id: 'assign-1',
};

type MockSocketInstance = {
  url: string;
  options: unknown;
  readyState: number;
  sent: string[];
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onerror: ((err: unknown) => void) | null;
  onclose: ((event: { code?: number }) => void) | null;
  send: jest.Mock;
  close: jest.Mock;
};

let sockets: MockSocketInstance[] = [];
const originalWebSocket = (globalThis as { WebSocket?: unknown }).WebSocket;

beforeEach(() => {
  jest.clearAllMocks();
  sockets = [];
  useAuthStore.setState({
    token: 'driver-jwt',
    sessionExpiresAt: Date.now() + 60_000,
    driverProfile: { id: 'drv-1', email: 'n@test.invalid', name: 'Naresh', status: 'active' },
  });
  useTripsStore.getState().reset();
  useHomeRideStore.getState().reset();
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

  class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    readyState = 0;
    sent: string[] = [];
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;
    onclose: ((event: { code?: number }) => void) | null = null;
    send = jest.fn((data: string) => {
      this.sent.push(data);
    });
    close = jest.fn(() => {
      this.readyState = 3;
    });
    constructor(public url: string, _protocols?: string | string[], public options?: unknown) {
      sockets.push(this as unknown as MockSocketInstance);
    }
  }
  (globalThis as { WebSocket?: unknown }).WebSocket = MockWebSocket;
});

afterEach(() => {
  driverSocket.disconnect();
  driverClient.defaults.adapter = originalAdapter;
  (globalThis as { WebSocket?: unknown }).WebSocket = originalWebSocket;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('getDriverTrips fetches upcoming and history trips with driver token', async () => {
  fetchMock
    .mockResolvedValueOnce(respond([sampleBooking]))
    .mockResolvedValueOnce(respond({ trips: [{ ...sampleBooking, trip_state: 'completed' }] }));

  const upcoming = await getDriverTrips(false);
  expect(upcoming).toEqual([{ ...sampleBooking, next_actions: [], stops: [] }]);
  expect(fetchMock).toHaveBeenCalledWith(
    'https://driver.example/v1/driver-trips?page=1&page_size=20',
    expect.objectContaining({
      method: 'GET',
      headers: expect.objectContaining({ Authorization: 'Bearer driver-jwt' }),
    }),
  );

  const history = await getDriverTrips(true);
  expect(history[0].trip_state).toBe('completed');
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://driver.example/v1/driver-trips?page=1&page_size=20&history=true',
    expect.anything(),
  );
});

test('sendDriverTripAction sends Idempotency-Key and complete metrics rule', async () => {
  fetchMock
    .mockResolvedValueOnce(respond({ ok: true }))
    .mockResolvedValueOnce(respond({ ok: true }));

  await sendDriverTripAction('bkg-uuid-18', 'en_route', undefined, 'idem-1');
  expect(fetchMock).toHaveBeenNthCalledWith(
    1,
    'https://driver.example/v1/driver-trips/bkg-uuid-18/actions',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ action: 'en_route' }),
      headers: expect.objectContaining({
        'Idempotency-Key': 'idem-1',
        Authorization: 'Bearer driver-jwt',
      }),
    }),
  );

  await sendDriverTripAction(
    'bkg-uuid-18',
    'complete',
    { distance_km: 12.5, duration_minutes: 30, waiting_minutes: 5 },
    'idem-2',
  );
  expect(fetchMock).toHaveBeenNthCalledWith(
    2,
    'https://driver.example/v1/driver-trips/bkg-uuid-18/actions',
    expect.objectContaining({
      body: JSON.stringify({
        action: 'complete',
        distance_km: 12.5,
        duration_minutes: 30,
        waiting_minutes: 5,
      }),
      headers: expect.objectContaining({ 'Idempotency-Key': 'idem-2' }),
    }),
  );
});

test('getDriverOffers ignores expired offers and keeps active offers', async () => {
  const future = new Date(Date.now() + 20_000).toISOString();
  const past = new Date(Date.now() - 5_000).toISOString();
  fetchMock.mockResolvedValueOnce(
    respond({
      offers: [
        { booking_id: 'expired', expires_at: past },
        {
          offer_id: 'offer-1',
          expires_at: future,
          pickup_label: 'Airport',
          dropoff_label: 'Hotel',
          fare: 45,
          currency: 'USD',
        },
      ],
    }),
  );
  const offers = await getDriverOffers();
  expect(offers).toHaveLength(1);
  expect(offers[0]).toMatchObject({ id: 'offer-1', pickup: 'Airport', dropoff: 'Hotel', fare: 45 });
});

test('driverSocket connects to wss /v1/driver-socket, pings every 25s, reconnects on drop, and exits on 4001', () => {
  jest.useFakeTimers();
  expect(buildDriverSocketUrl()).toBe('wss://driver.example/v1/driver-socket');

  const onSignal = jest.fn();
  const onSessionEnded = jest.fn();
  driverSocket.connect({ token: 'driver-jwt', onSignal, onSessionEnded });

  expect(sockets).toHaveLength(1);
  expect(sockets[0].url).toBe('wss://driver.example/v1/driver-socket');
  expect(sockets[0].options).toEqual({
    headers: {
      Authorization: 'Bearer driver-jwt',
      'X-Uniride-Workspace': 'uniride',
    },
  });

  sockets[0].readyState = 1;
  sockets[0].onopen?.();
  expect(onSignal).toHaveBeenCalledWith({ type: 'connected' });

  jest.advanceTimersByTime(25_000);
  expect(sockets[0].sent).toEqual([JSON.stringify({ type: 'ping' })]);

  sockets[0].onmessage?.({ data: JSON.stringify({ type: 'pong' }) });
  expect(onSignal).toHaveBeenCalledTimes(1);

  sockets[0].onmessage?.({
    data: JSON.stringify({ type: 'trip.assigned', booking_reference: 'BKG-2026-000018' }),
  });
  expect(onSignal).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'trip.assigned', booking_reference: 'BKG-2026-000018' }),
  );

  // Unexpected drop schedules reconnect with backoff (1s -> 2s)
  sockets[0].readyState = 3;
  sockets[0].onclose?.({ code: 1006 });
  jest.advanceTimersByTime(999);
  expect(sockets).toHaveLength(1);
  jest.advanceTimersByTime(1);
  expect(sockets).toHaveLength(2);

  // Close code 4001 ends session without reconnecting
  sockets[1].onclose?.({ code: 4001 });
  expect(onSessionEnded).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(30_000);
  expect(sockets).toHaveLength(2);
});

test('actions preserve server labels and times and never expose standby or past contacts', async () => {
  const option = { action: 'arrived', label: 'At pickup', available_at: null };
  const row = {
    ...sampleBooking,
    next_actions: [option, { ...option, available_at: 'bad date' }],
    stops: [{ label: 'Park', wait_minutes: 5 }],
    trip_notes: 'Gate 1',
  };
  fetchMock.mockResolvedValueOnce(respond({ data: [row, { ...row, role: 'standby' }] }))
    .mockResolvedValueOnce(respond({ data: [row] }));
  const [active, standby] = await getDriverTrips();
  expect(active).toMatchObject({ next_actions: [option], stops: row.stops, trip_notes: row.trip_notes });
  expect(standby).toMatchObject({ next_actions: [], passenger_phone: null });
  expect((await getDriverTrips(true))[0]).toMatchObject({ next_actions: [], passenger_phone: null });
});

test('no show requires a bounded reason and sends the trimmed value', async () => {
  for (const reason of ['', ' ', 'x'.repeat(1001)]) {
    await expect(sendDriverTripAction('bkg', 'no_show', reason)).rejects.toMatchObject({ code: 'invalid_reason' });
  }
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(respond({ trip_status: 'no_show' }));
  await sendDriverTripAction('bkg', 'no_show', ' Absent ');
  expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    body: JSON.stringify({ action: 'no_show', reason: 'Absent' }),
  }));
});

test('load more requests the next history page and preserves the first page', async () => {
  fetchMock.mockResolvedValueOnce(respond({ data: [{ ...sampleBooking, booking_id: 'more' }], total: 21, page_size: 20 }));
  useTripsStore.setState({ history: [{ ...sampleBooking, role: 'driver' }], nextPage: { history: 2, upcoming: null } });
  await useTripsStore.getState().loadMore('history');
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('page=2&page_size=20&history=true'), expect.anything());
  expect(useTripsStore.getState().history.map(item => item.booking_id)).toEqual([sampleBooking.booking_id, 'more']);
  expect(useTripsStore.getState().nextPage.history).toBeNull();
});

test.each(['accept', 'decline'] as const)('offer %s uses offer ID, bearer and retry key', async action => {
  fetchMock.mockResolvedValueOnce(respond({ booking_id: 'booking', state: 'assigned' }));
  await expect(respondToOffer('offer-1', action, 'uuid-1')).resolves.toBe('booking');
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-trips/offers/offer-1/respond',
    expect.objectContaining({
      method: 'POST', body: JSON.stringify({ action }),
      headers: expect.objectContaining({ 'Idempotency-Key': 'uuid-1', Authorization: 'Bearer driver-jwt' }),
    }));
});

test('rate limiting retains support ID and prevents an early retry', async () => {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { request_id: 'support' } }),
    { status: 429, headers: { 'Retry-After': '30' } }));
  await expect(respondToOffer('limited', 'accept', 'key')).rejects.toMatchObject({
    status: 429, requestId: 'support', retryAfterSeconds: 30,
  });
  await expect(respondToOffer('limited', 'accept', 'key')).rejects.toMatchObject({ status: 429 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
