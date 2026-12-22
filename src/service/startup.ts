import { restoreRegistrationDraft, useRegistrationStore } from '@/store/registrationStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ASYNC_KEYS } from '@/constants/storage';
import { useAuthStore } from '@/store/authStore';
import { restoreDriverSession } from './driverSession';

export type StartupDestination = { name: 'LoginScreen' | 'MainStack' }
  | { name: 'RegistrationStatusScreen'; params: { state: 'activation_pending' | 'pending_review'; email: string } };

function hasStoredToken(raw: string | null): boolean {
  if (!raw?.trim()) {
    return false;
  }
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'string' && value.trim().length > 0;
  } catch {
    // The existing REST client stores refresh results as raw opaque strings.
    return !/[\s{}[\]"]/.test(raw);
  }
}

function isSessionActive(expiresAtRaw: string | null): boolean {
  if (!expiresAtRaw) {
    return true;
  }
  const expiresAt = Number(expiresAtRaw);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

/** Reads the locally cached customer session; this does not validate it with the API. */
export async function hasActiveCustomerSession(): Promise<boolean> {
  const values = await AsyncStorage.multiGet([
    ASYNC_KEYS.ACCESS_TOKEN,
    ASYNC_KEYS.ACCESS_TOKEN_EXPIRES_AT,
  ]);
  const preferences = new Map(values);
  const token = preferences.get(ASYNC_KEYS.ACCESS_TOKEN) ?? null;
  const expiresAt = preferences.get(ASYNC_KEYS.ACCESS_TOKEN_EXPIRES_AT) ?? null;
  if (hasStoredToken(token) && isSessionActive(expiresAt)) {
    return true;
  }
  if (hasStoredToken(token) && expiresAt) {
    await AsyncStorage.multiRemove([
      ASYNC_KEYS.ACCESS_TOKEN,
      ASYNC_KEYS.ACCESS_TOKEN_EXPIRES_AT,
      ASYNC_KEYS.REFRESH_TOKEN,
    ]);
    useAuthStore.setState({ token: null, refreshToken: null });
  }
  return false;
}

// Customer helper remains for the deferred biometric gate; driver startup uses Keychain.
export async function readStartupDestination(): Promise<StartupDestination> {
  await restoreRegistrationDraft();
  const draft = useRegistrationStore.getState().draft;
  const pendingId = draft && draft.status !== 'editing' ? draft.applicationId || draft.email : undefined;
  if (await restoreDriverSession(pendingId)) return { name: 'MainStack' };
  if (draft?.status === 'pending_review' || draft?.status === 'activation_pending') {
    return { name: 'RegistrationStatusScreen', params: { state: draft.status, email: draft.email } };
  }
  return { name: 'LoginScreen' };
}
