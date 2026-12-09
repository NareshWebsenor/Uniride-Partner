import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACCESSIBLE, getGenericPassword, resetGenericPassword, setGenericPassword } from 'react-native-keychain';
import { DRIVER_API_URL, DRIVER_WORKSPACE } from '@/service/config';
import { ASYNC_KEYS } from '@/constants/storage';
import { isSameDriverProfile, useAuthStore } from '@/store/authStore';
import type { DriverLoginResponse, DriverProfile, RegistrationCredential } from '@/interface/driverRegistration.type';
import { logger } from '@/utils/logger';

const SCOPE = `${DRIVER_WORKSPACE}.${encodeURIComponent(DRIVER_API_URL)}`;
const SESSION_SERVICE = `com.uniride.partner.driver-session.${SCOPE}`;
const REGISTRATION_SERVICE = `com.uniride.partner.registration.${SCOPE}`;
// Non-secret revocation marker survives a failed native credential deletion.
const LOGOUT_MARKER = `driver-session-logged-out:${SCOPE}`;
const USERNAME = 'uniride-driver';
let sessionGeneration = 0;
let sessionQueue: Promise<unknown> = Promise.resolve();
let registrationQueue: Promise<unknown> = Promise.resolve();

function serialSession<T>(operation: () => Promise<T>): Promise<T> {
  const next = sessionQueue.then(operation, operation);
  sessionQueue = next.catch(() => undefined);
  return next;
}
function serialRegistration<T>(operation: () => Promise<T>): Promise<T> {
  const next = registrationQueue.then(operation, operation);
  registrationQueue = next.catch(() => undefined);
  return next;
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
export function isDriverUser(value: unknown): value is DriverLoginResponse['user'] {
  return record(value) && nonempty(value.id) && nonempty(value.driver_id) &&
    nonempty(value.email) && typeof value.name === 'string' && value.actor_type === 'driver' &&
    Array.isArray(value.permissions) && value.permissions.every(item => typeof item === 'string') &&
    typeof value.mfa_required === 'boolean';
}
function toDriverProfile(value: unknown): DriverProfile | null {
  if (!record(value) || !nonempty(value.id) || !nonempty(value.email) || typeof value.name !== 'string') {
    return null;
  }
  if ((value.driver_id !== undefined && !nonempty(value.driver_id)) ||
    (value.first_name !== undefined && typeof value.first_name !== 'string') ||
    (value.last_name !== undefined && typeof value.last_name !== 'string') ||
    (value.phone !== undefined && value.phone !== null && typeof value.phone !== 'string') ||
    (value.status !== undefined && typeof value.status !== 'string') ||
    (value.availability !== undefined && typeof value.availability !== 'string') ||
    (value.driver_type !== undefined && typeof value.driver_type !== 'string')) {
    return null;
  }
  return {
    ...(value as DriverProfile),
    id: value.id,
    email: value.email,
    name: value.name,
  };
}
async function removeLegacySecrets() {
  await AsyncStorage.multiRemove([
    'auth-storage', ASYNC_KEYS.ACCESS_TOKEN, ASYNC_KEYS.ACCESS_TOKEN_EXPIRES_AT,
    ASYNC_KEYS.REFRESH_TOKEN, ASYNC_KEYS.IS_LOGGEDIN,
  ]);
}
async function save(service: string, value: unknown) {
  const saved = await setGenericPassword(USERNAME, JSON.stringify(value), {
    service, accessible: ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  if (!saved) throw new Error('secure_storage_unavailable');
}
async function read(service: string): Promise<unknown> {
  const saved = await getGenericPassword({ service });
  if (!saved) return null;
  if (saved.username !== USERNAME) return null;
  try { return JSON.parse(saved.password); } catch { return null; }
}

export function saveRegistrationCredential(value: RegistrationCredential): Promise<void> {
  return serialRegistration(() => save(REGISTRATION_SERVICE, value));
}
export function clearRegistrationCredential(): Promise<void> {
  return serialRegistration(async () => { await resetGenericPassword({ service: REGISTRATION_SERVICE }); });
}
export function getRegistrationCredential(): Promise<RegistrationCredential | null> {
  return serialRegistration(async () => {
    const value = await read(REGISTRATION_SERVICE);
    if (!record(value) || !nonempty(value.token) || typeof value.applicationId !== 'string' || !nonempty(value.email) ||
      (value.expiresAt !== undefined && (typeof value.expiresAt !== 'string' ||
        !Number.isFinite(Date.parse(value.expiresAt)) || Date.parse(value.expiresAt) <= Date.now()))) {
      await resetGenericPassword({ service: REGISTRATION_SERVICE });
      return null;
    }
    const driveMode = value.driveMode === 'fleet_partner' || value.driveMode === 'own_vehicle' ? value.driveMode : undefined;
    return {
      token: value.token,
      applicationId: value.applicationId,
      email: value.email,
      ...(typeof value.phoneRequired === 'boolean' ? { phoneRequired: value.phoneRequired } : {}),
      ...(typeof value.phoneVerified === 'boolean' ? { phoneVerified: value.phoneVerified } : {}),
      ...(nonempty(value.phone) ? { phone: value.phone } : {}),
      ...(value.passwordSet === true ? { passwordSet: true } : {}),
      ...(driveMode ? { driveMode } : {}),
      ...(value.driveModeSet === true ? { driveModeSet: true } : {}),
      ...(typeof value.expiresAt === 'string' ? { expiresAt: value.expiresAt } : {}),
    };
  });
}

async function commitDriverSession(
  generation: number,
  session: string,
  expiresAt: number,
  user: DriverLoginResponse['user'],
): Promise<void> {
  await removeLegacySecrets();
  await save(SESSION_SERVICE, { session, expiresAt, user });
  if (generation !== sessionGeneration) return;
  await AsyncStorage.removeItem(LOGOUT_MARKER);
  if (generation !== sessionGeneration) return;
  useAuthStore.setState({
    token: session,
    sessionExpiresAt: expiresAt,
    driverUser: user,
    driverProfile: null,
    refreshToken: null,
    user: { id: user.id, email: user.email, displayName: user.name },
  });
}

export function saveDriverSession(response: DriverLoginResponse): Promise<void> {
  const generation = sessionGeneration;
  return serialSession(async () => {
    const expiresAt = Date.now() + response.expires_in * 1000;
    if (!nonempty(response.session) || !isDriverUser(response.user) || response.user.mfa_required ||
      !Number.isFinite(expiresAt) || response.expires_in <= 0) throw new Error('invalid_session');
    await commitDriverSession(generation, response.session, expiresAt, response.user);
  });
}
/** Promotes the registration/verify token into the driver session so /driver/me works after restart. */
export function savePendingDriverSession(params: {
  token: string;
  applicationId: string;
  email: string;
  name?: string;
  expiresAt?: string;
}): Promise<void> {
  const generation = sessionGeneration;
  return serialSession(async () => {
    if (!nonempty(params.token) || !nonempty(params.email)) return;
    const parsedExpiry = params.expiresAt ? Date.parse(params.expiresAt) : NaN;
    const expiresAt = Number.isFinite(parsedExpiry) && parsedExpiry > Date.now()
      ? parsedExpiry
      : Date.now() + 12 * 60 * 60 * 1000;
    const identity = nonempty(params.applicationId) ? params.applicationId : params.email;
    const user: DriverLoginResponse['user'] = {
      id: identity,
      driver_id: identity,
      email: params.email,
      name: params.name ?? '',
      actor_type: 'driver',
      permissions: [],
      mfa_required: false,
    };
    await commitDriverSession(generation, params.token, expiresAt, user);
  });
}
export function clearDriverSession(): Promise<void> {
  sessionGeneration += 1;
  // Lock UI immediately, even if native deletion fails. The caller reports storage failure.
  useAuthStore.getState().resetUser();
  return serialSession(async () => {
    try {
      await AsyncStorage.setItem(LOGOUT_MARKER, 'true');
    } catch {
      // Still attempt Keychain deletion if the non-secret metadata store fails.
      logger.warn('driver_session.logout_marker_failed', { scope: 'auth' });
    }
    await resetGenericPassword({ service: SESSION_SERVICE });
    await removeLegacySecrets();
    useAuthStore.getState().resetUser();
  });
}
export function restoreDriverSession(): Promise<boolean> {
  const generation = sessionGeneration;
  return serialSession(async () => {
    await removeLegacySecrets();
    if (await AsyncStorage.getItem(LOGOUT_MARKER) === 'true') {
      useAuthStore.getState().resetUser();
      try { await resetGenericPassword({ service: SESSION_SERVICE }); }
      catch { logger.warn('driver_session.revoked_credential_cleanup_failed', { scope: 'auth' }); }
      return false;
    }
    const value = await read(SESSION_SERVICE);
    if (generation !== sessionGeneration) return false;
    if (!record(value) || !nonempty(value.session) || typeof value.expiresAt !== 'number' ||
      !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now() ||
      !isDriverUser(value.user) || value.user.mfa_required) {
      useAuthStore.getState().resetUser();
      await resetGenericPassword({ service: SESSION_SERVICE });
      return false;
    }
    const cachedProfile = toDriverProfile(value.profile);
    useAuthStore.setState({ token: value.session, sessionExpiresAt: value.expiresAt,
      driverUser: value.user, driverProfile: cachedProfile, refreshToken: null,
      user: {
        id: cachedProfile?.id ?? value.user.id,
        email: cachedProfile?.email ?? value.user.email,
        displayName: cachedProfile?.name.trim() ? cachedProfile.name : value.user.name,
      } });
    return true;
  });
}
/** Updates memory and Keychain profile cache only when /driver/me returns changed fields. */
export function syncDriverProfileCache(profile: DriverProfile): Promise<boolean> {
  const generation = sessionGeneration;
  return serialSession(async () => {
    const normalized = toDriverProfile(profile);
    if (!normalized) return false;
    const state = useAuthStore.getState();
    const memoryChanged = !isSameDriverProfile(state.driverProfile, normalized);
    const value = await read(SESSION_SERVICE);
    if (generation !== sessionGeneration || !record(value) || !nonempty(value.session) ||
      typeof value.expiresAt !== 'number' || value.expiresAt <= Date.now() || !isDriverUser(value.user) ||
      useAuthStore.getState().token !== value.session) {
      return false;
    }
    const storedProfile = toDriverProfile(value.profile);
    const storageChanged = !isSameDriverProfile(storedProfile, normalized);
    if (!memoryChanged && !storageChanged) return false;
    if (storageChanged) {
      await save(SESSION_SERVICE, { session: value.session, expiresAt: value.expiresAt, user: value.user, profile: normalized });
      if (generation !== sessionGeneration || useAuthStore.getState().token !== value.session) return false;
    }
    if (memoryChanged) {
      useAuthStore.setState({
        driverProfile: normalized,
        user: {
          id: normalized.id,
          email: normalized.email,
          displayName: normalized.name.trim() ? normalized.name : value.user.name,
        },
      });
    }
    return true;
  });
}
export async function getDriverSessionToken(): Promise<string | null> {
  const { token, sessionExpiresAt } = useAuthStore.getState();
  if (token && sessionExpiresAt && sessionExpiresAt > Date.now()) return token;
  if (token) await clearDriverSession();
  return null;
}
