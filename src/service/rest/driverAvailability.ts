import { ENDPOINTS } from '@/service/config';
import { driverRequest, DriverApiError } from './driverClient';

export type DriverAvailability = 'available' | 'offline' | 'on_break';

export type DriverAvailabilityResponse = {
  driver_id: string;
  availability: DriverAvailability;
};

function isAvailability(value: unknown): value is DriverAvailability {
  return value === 'available' || value === 'offline' || value === 'on_break';
}

/** Updates driver online/offline/on_break availability on /v1/driver/availability. */
export async function updateDriverAvailability(
  availability: DriverAvailability,
  signal?: AbortSignal,
): Promise<DriverAvailabilityResponse> {
  const result = await driverRequest<unknown>(ENDPOINTS.DRIVER.AVAILABILITY, {
    method: 'POST',
    body: { availability },
    authenticated: true,
    signal,
  });
  if (result === null || typeof result !== 'object' || Array.isArray(result)) {
    throw new DriverApiError(200, 'invalid_response');
  }
  const data = result as Record<string, unknown>;
  if (
    typeof data.driver_id !== 'string' ||
    !data.driver_id.trim() ||
    !isAvailability(data.availability)
  ) {
    throw new DriverApiError(200, 'invalid_response');
  }
  return {
    driver_id: data.driver_id,
    availability: data.availability,
  };
}
