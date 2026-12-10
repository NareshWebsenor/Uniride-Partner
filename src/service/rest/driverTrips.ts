import { ENDPOINTS } from "@/service/config";
import type {
  DriverCoordinates,
  DriverTrip,
  DriverTripAction,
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

function normalizeTrip(value: unknown): DriverTrip | null {
  if (
    !record(value) ||
    !nonempty(value.booking_id) ||
    !nonempty(value.trip_state)
  ) {
    return null;
  }
  return {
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
    passenger_phone: str(value.passenger_phone) ? value.passenger_phone : null,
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
  const id = nonempty(value.offer_id)
    ? value.offer_id
    : nonempty(value.booking_id)
    ? value.booking_id
    : nonempty(value.id)
    ? value.id
    : "";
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
    fare: num(value.fare) ? value.fare : 0,
    currency: nonempty(value.currency) ? value.currency : "USD",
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
    rating: str(value.rating) ? value.rating : "5.0",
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
  const result = await driverRequest<unknown>(ENDPOINTS.DRIVER_TRIPS.LIST, {
    method: "GET",
    params: history ? { history: true } : undefined,
    authenticated: true,
    signal,
  });
  console.log("driverTrips", result);

  const list = extractList(result, ["trips", "items", "data"]);
  if (!list) throw new DriverApiError(200, "invalid_response");
  return list
    .map(normalizeTrip)
    .filter((item): item is DriverTrip => item !== null);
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
  if (!list) return [];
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
  metrics?: CompleteMetrics,
  idempotencyKey = createIdempotencyKey(),
  signal?: AbortSignal,
): Promise<unknown> {
  if (!bookingId.trim()) throw new DriverApiError(0, "invalid_path");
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
    : { action };
  return driverRequest<unknown>(ENDPOINTS.DRIVER_TRIPS.ACTION(bookingId), {
    method: "POST",
    body,
    authenticated: true,
    headers: { "Idempotency-Key": idempotencyKey },
    signal,
  });
}
