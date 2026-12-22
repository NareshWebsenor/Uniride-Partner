import { ENDPOINTS } from '@/service/config';
import { driverRequest, DriverApiError } from './driverClient';

export type LocationFix = {
  timestamp: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
};

export function locationPayload(fix: LocationFix, now = Date.now()) {
  const { timestamp, latitude, longitude, accuracy } = fix;
  if (!Number.isFinite(timestamp) || now - timestamp > 120000 || timestamp - now > 30000 ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return {
    latitude,
    longitude,
    recorded_at: new Date(timestamp).toISOString(),
    ...(accuracy !== undefined && accuracy >= 0 && accuracy <= 10000 ? { accuracy_m: accuracy } : {}),
  };
}

export async function submitDriverLocation(fix: LocationFix, signal: AbortSignal) {
  const body = locationPayload(fix);
  if (!body || signal.aborted) return false;
  const result = await driverRequest<{ updated: boolean }>(ENDPOINTS.DRIVER_TRIPS.LOCATION, {
    method: 'POST', authenticated: true, body, signal,
  });
  if (result?.updated !== true) throw new DriverApiError(200, 'invalid_response');
  return true;
}
