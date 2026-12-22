import {
  DRIVER_API_URL,
  DRIVER_WORKSPACE,
  ENDPOINTS,
} from '@/service/config';
import {
  clearDriverSession,
  getDriverSessionToken,
  syncDriverProfileCache,
} from '@/service/driverSession';
import type { LocalUpload } from '@/interface/driverOnboarding.type';
import type {
  DriverAddress,
  DriverProfile,
} from '@/interface/driverRegistration.type';
import { logger } from '@/utils/logger';
import { driverRequest, DriverApiError } from './driverClient';
import { invalid, normalizeDriverProfile, record } from './registrationResponse';

export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type UpdateDriverProfilePayload = {
  phone?: string;
  address?: DriverAddress;
  emergency_contact?: string;
  date_of_birth?: string;
  gender?: string;
};

function isReactNativeRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Reflect.get(navigator, 'product') === 'ReactNative'
  );
}

async function readLocalBlob(uri: string): Promise<Blob> {
  try {
    const local = await fetch(uri);
    return await local.blob();
  } catch {
    if (typeof XMLHttpRequest === 'undefined') {
      throw new DriverApiError(0, 'file_unavailable');
    }
    return new Promise<Blob>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.onload = () => {
        if (xhr.response) resolve(xhr.response as Blob);
        else reject(new DriverApiError(0, 'file_unavailable'));
      };
      xhr.onerror = () => reject(new DriverApiError(0, 'file_unavailable'));
      xhr.responseType = 'blob';
      xhr.open('GET', uri, true);
      xhr.send(null);
    });
  }
}

async function uploadPhotoViaNativeFetch(
  selected: LocalUpload,
): Promise<unknown> {
  const token = await getDriverSessionToken();
  if (!token) throw new DriverApiError(401, 'session_expired');
  const res = await fetch(`${DRIVER_API_URL}${ENDPOINTS.DRIVER.ME_PHOTO}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Uniride-Workspace': DRIVER_WORKSPACE,
      'Content-Type': selected.mime,
    },
    body: { uri: selected.uri } as unknown as RequestInit['body'],
  });
  const rawText = await res.text();
  let parsed: unknown = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = rawText;
  }
  if (res.status < 200 || res.status >= 300) {
    if (res.status === 401 && token === await getDriverSessionToken()) await clearDriverSession();
    const errObj = record(parsed) && record(parsed.error) ? parsed.error : {};
    const message =
      typeof errObj.message === 'string'
        ? errObj.message
        : record(parsed) && typeof parsed.message === 'string'
          ? parsed.message
          : '';
    throw new DriverApiError(
      res.status,
      typeof errObj.code === 'string' ? errObj.code : 'request_failed',
      message, undefined, typeof errObj.request_id === 'string' ? errObj.request_id : undefined,
    );
  }
  return parsed;
}

async function applyUpdatedProfile(result: unknown): Promise<DriverProfile> {
  const profile = normalizeDriverProfile(result);
  if (!profile) return invalid();
  if (typeof syncDriverProfileCache === 'function') {
    await syncDriverProfileCache(profile);
  }
  return profile;
}

/** Sends only edited driver profile fields via PATCH /v1/driver/me. */
export async function updateDriverProfile(
  payload: UpdateDriverProfilePayload,
  signal?: AbortSignal,
): Promise<DriverProfile> {
  const result = await driverRequest<unknown>(ENDPOINTS.DRIVER.ME, {
    method: 'PATCH',
    body: payload,
    authenticated: true,
    signal,
  });
  return applyUpdatedProfile(result);
}

/** Uploads a new profile photo (JPEG/PNG/WebP, max 2 MB) via PUT /v1/driver/me/photo. */
export async function uploadDriverProfilePhoto(
  selected: LocalUpload,
  signal?: AbortSignal,
): Promise<DriverProfile> {
  if (!PHOTO_MIME_TYPES.includes(selected.mime as (typeof PHOTO_MIME_TYPES)[number])) {
    throw new DriverApiError(
      400,
      'unsupported_file',
      'Only JPEG, PNG and WebP photos are accepted.',
    );
  }
  if (!Number.isFinite(selected.size) || selected.size < 0) {
    throw new DriverApiError(400, 'invalid_file');
  }
  if (selected.size > MAX_PHOTO_BYTES) {
    throw new DriverApiError(413, 'file_too_large', 'The image is larger than 2 MB.');
  }
  if (!/^(file|content):\/\//.test(selected.uri)) {
    throw new DriverApiError(400, 'invalid_file');
  }

  let blob: Blob | undefined;
  try {
    blob = await readLocalBlob(selected.uri);
  } catch (failure) {
    const err =
      failure instanceof DriverApiError
        ? failure
        : new DriverApiError(0, 'file_unavailable');
    logger.warn('driver_photo.read_failed', {
      scope: 'profile',
      status: err.status,
      code: err.code,
    });
    if (!isReactNativeRuntime() || err.code !== 'file_unavailable') {
      throw err;
    }
  }

  if (blob) {
    if (!Number.isFinite(blob.size) || blob.size <= 0) {
      throw new DriverApiError(400, 'invalid_file');
    }
    if (blob.size > MAX_PHOTO_BYTES) {
      throw new DriverApiError(413, 'file_too_large', 'The image is larger than 2 MB.');
    }
  }

  const rawBody: Blob | { uri: string } = blob ?? { uri: selected.uri };
  let result: unknown;
  try {
    result = await driverRequest<unknown>(ENDPOINTS.DRIVER.ME_PHOTO, {
      method: 'PUT',
      rawBody,
      authenticated: true,
      headers: { 'Content-Type': selected.mime },
      signal,
    });
  } catch (uploadError) {
    if (
      uploadError instanceof DriverApiError &&
      uploadError.status === 0 &&
      uploadError.code === 'network' &&
      isReactNativeRuntime() &&
      DRIVER_API_URL
    ) {
      result = await uploadPhotoViaNativeFetch(selected);
    } else {
      throw uploadError;
    }
  }
  return applyUpdatedProfile(result);
}
