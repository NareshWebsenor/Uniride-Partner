import { ENDPOINTS } from "@/service/config";
import type {
  DriverCoordinates,
  DriverTrip,
  DriverTripAction,
  TripActionOption,
  TripStop,
} from "@/interface/trip.type";
import type { RideOffer } from "@/store/homeRideStore";
import { driverRequest, DriverApiError } from "./driverClient";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function str(value: unknown): value is string {
  return typeof value === "string";
}

function nonempty(value: unknown): value is string {
  return str(value) && value.trim().length > 0;
}

function num(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function coords(value: unknown): DriverCoordinates | null {
  if (!record(value) || !num(value.lat) || !num(value.lng)) return null;
  return { lat: value.lat, lng: value.lng };
}

function actionOption(value: unknown): value is TripActionOption {
  return record(value) && nonempty(value.label) &&
    (value.action === "en_route" || value.action === "arrived" ||
      value.action === "start" || value.action === "complete" || value.action === "no_show") &&
    (value.available_at === null || (str(value.available_at) && Number.isFinite(Date.parse(value.available_at))));
}

function normalizeStop(value: Record<string, unknown>): TripStop {
  return {
    label: str(value.label) ? value.label : str(value.address) ? value.address : "",
    location: coords(value.location),
    wait_minutes: num(value.wait_minutes) ? value.wait_minutes : undefined,
    airport: str(value.airport) ? value.airport : undefined,
    notes: str(value.notes) ? value.notes : undefined,
  };
}

function normalizeTrip(value: unknown, history: boolean): DriverTrip | null {
  if (
    !record(value) ||
    !nonempty(value.booking_id) ||
    !nonempty(value.trip_state)
  ) {
    return null;
  }
  const active = !history && value.role === "driver";
  return {
    next_actions: active && Array.isArray(value.next_actions) ? value.next_actions.filter(actionOption) : [],
    stops: Array.isArray(value.stops) ? value.stops.filter(record).map(normalizeStop) : [],
    trip_notes: str(value.trip_notes) ? value.trip_notes : undefined,
    pax_notes: str(value.pax_notes) ? value.pax_notes : undefined,
    meet_and_greet: str(value.meet_and_greet) || typeof value.meet_and_greet === "boolean" ? value.meet_and_greet : undefined,
    alternate_phone: active && nonempty(value.alternate_phone) ? value.alternate_phone : undefined,
    booking_id: value.booking_id,
    booking_reference: nonempty(value.booking_reference)
      ? value.booking_reference
      : value.booking_id,
    service_name: str(value.service_name) ? value.service_name : "",
    pickup_at: str(value.pickup_at) ? value.pickup_at : "",
    expected_end_at: str(value.expected_end_at) ? value.expected_end_at : null,
    pickup_label: str(value.pickup_label) ? value.pickup_label : "",
    dropoff_label: str(value.dropoff_label) ? value.dropoff_label : null,
    pickup_location: coords(value.pickup_location),
    dropoff_location: coords(value.dropoff_location),
    trip_state: value.trip_state,
    passenger_name: str(value.passenger_name) ? value.passenger_name : null,
    passenger_phone: active && nonempty(value.passenger_phone) ? value.passenger_phone : null,
    passengers: num(value.passengers) ? value.passengers : 0,
    luggage: num(value.luggage) ? value.luggage : 0,
    arrived_at: str(value.arrived_at) ? value.arrived_at : null,
    started_at: str(value.started_at) ? value.started_at : null,
    role: value.role === "standby" ? "standby" : "driver",
    vehicle_label: str(value.vehicle_label) ? value.vehicle_label : null,
    assignment_id: str(value.assignment_id) ? value.assignment_id : null,
  };
}

function extractList(result: unknown, keys: string[]): unknown[] | null {
  if (Array.isArray(result)) return result;
  if (!record(result)) return null;
  for (const key of keys) {
    if (Array.isArray(result[key])) return result[key];
  }
  return null;
}

function normalizeOffer(value: unknown): RideOffer | null {
  if (!record(value)) return null;
  const id = nonempty(value.offer_id) ? value.offer_id : "";
  const expiresAtRaw = value.expires_at;
  const expiresAt = num(expiresAtRaw)
    ? expiresAtRaw
    : str(expiresAtRaw)
    ? Date.parse(expiresAtRaw)
    : NaN;
  if (!id || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return null;
  }
  const durationMs =
    num(value.duration_ms) && value.duration_ms > 0
      ? value.duration_ms
      : Math.max(1000, expiresAt - Date.now());
  return {
    id,
    bookingReference: str(value.booking_reference) ? value.booking_reference : undefined,
    pickupAt: str(value.pickup_at) ? value.pickup_at : undefined,
    passengers: num(value.passengers) ? value.passengers : undefined,
    distanceM: num(value.distance_m) ? value.distance_m : undefined,
    fare: num(value.fare) ? value.fare : undefined,
    currency: nonempty(value.currency) ? value.currency : undefined,
    pickup: str(value.pickup_label)
      ? value.pickup_label
      : str(value.pickup)
      ? value.pickup
      : "",
    dropoff: str(value.dropoff_label)
      ? value.dropoff_label
      : str(value.dropoff)
      ? value.dropoff
      : "",
    rider: str(value.passenger_name)
      ? value.passenger_name
      : str(value.rider)
      ? value.rider
      : "",
    rating: str(value.rating) ? value.rating : undefined,
    durationMs,
    expiresAt,
  };
}

/** Generates a UUID v4 string for Idempotency-Key headers. */
export function createIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj =
    typeof globalThis !== "undefined"
      ? (
          globalThis as {
            crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array };
          }
        ).crypto
      : undefined;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
    12,
    16,
  )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Loads upcoming (`history=false`) or past (`history=true`) trips from /v1/driver-trips. */
export async function getDriverTrips(
  history = false,
  signal?: AbortSignal,
): Promise<DriverTrip[]> {
  return (await getDriverTripPage(history, 1, signal)).items;
}

export async function getDriverTripPage(history: boolean, page: number, signal?: AbortSignal) {
  const result = await driverRequest<unknown>(ENDPOINTS.DRIVER_TRIPS.LIST, {
    method: "GET",
    params: { page, page_size: 20, ...(history ? { history: true } : {}) },
    authenticated: true,
    signal,
  });


  const list = extractList(result, ["trips", "items", "data"]);
  if (!list) throw new DriverApiError(200, "invalid_response");
  const items = list
    .map(item => normalizeTrip(item, history))
    .filter((item): item is DriverTrip => item !== null);
  const size = record(result) && num(result.page_size) ? result.page_size : 20;
  const hasMore = list.length > 0 && record(result) && num(result.total) && size * page < result.total;
  return { items, hasMore };
}

/** Loads active ride offers from /v1/driver-trips/offers. */
export async function getDriverOffers(
  signal?: AbortSignal,
): Promise<RideOffer[]> {
  const result = await driverRequest<unknown>(ENDPOINTS.DRIVER_TRIPS.OFFERS, {
    method: "GET",
    authenticated: true,
    signal,
  });
  const list = extractList(result, ["offers", "items", "data"]);
  if (!list) throw new DriverApiError(200, "invalid_response");
  return list
    .map(normalizeOffer)
    .filter((item): item is RideOffer => item !== null);
}

export type CompleteMetrics = {
  distance_km: number;
  duration_minutes: number;
  waiting_minutes: number;
};

/** Sends a trip status action with an idempotency key to /v1/driver-trips/:booking_id/actions. */
export async function sendDriverTripAction(
  bookingId: string,
  action: DriverTripAction,
  payload?: CompleteMetrics | string,
  idempotencyKey = createIdempotencyKey(),
  signal?: AbortSignal,
): Promise<unknown> {
  if (!bookingId.trim()) throw new DriverApiError(0, "invalid_path");
  const reason = typeof payload === "string" ? payload.trim() : "";
  if (action === "no_show" && (!reason || reason.length > 1000)) {
    throw new DriverApiError(0, "invalid_reason");
  }
  const metrics = typeof payload === "object" ? payload : undefined;
  const includeMetrics =
    action === "complete" &&
    metrics !== undefined &&
    num(metrics.distance_km) &&
    num(metrics.duration_minutes) &&
    num(metrics.waiting_minutes);
  const body = includeMetrics
    ? {
        action,
        distance_km: metrics.distance_km,
        duration_minutes: metrics.duration_minutes,
        waiting_minutes: metrics.waiting_minutes,
      }
    : action === "no_show" ? { action, reason } : { action };
  return driverRequest<unknown>(ENDPOINTS.DRIVER_TRIPS.ACTION(bookingId), {
    method: "POST",
    body,
    authenticated: true,
    headers: { "Idempotency-Key": idempotencyKey },
    signal,
  });
}

export async function respondToOffer(id: string, action: 'accept' | 'decline', key: string) {
  if (!id.trim()) throw new DriverApiError(0, 'invalid_path');
  const result = await driverRequest(ENDPOINTS.DRIVER_TRIPS.RESPOND(id), {
    method: 'POST', authenticated: true, body: { action },
    headers: { 'Idempotency-Key': key },
  });
  if (!record(result) || !nonempty(result.booking_id) || !nonempty(result.state)) {
    throw new DriverApiError(200, 'invalid_response');
  }
  return result.booking_id;
}
