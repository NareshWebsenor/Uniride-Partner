import { create } from 'zustand';
import { ERoles } from '@/interface/general.type';
import { OnboardingState, User } from '@/interface/user.type';
import type { DriverLoginResponse, DriverProfile } from '@/interface/driverRegistration.type';

type AuthStore = {
  token?: string | null;
  refreshToken?: string | null;
  sessionExpiresAt: number | null;
  driverUser: DriverLoginResponse['user'] | null;
  driverProfile: DriverProfile | null;
  onBoardingStatus?: OnboardingState;
  user?: Partial<User>;
  role: ERoles | string;
  onBoarding?: boolean;
  setUserData: (payload: { accessToken?: string; refreshToken?: string; user?: Partial<User> }) => void;
  setDriverProfile: (profile: DriverProfile | null) => void;
  updateUserProfile: (payload: Partial<User>) => void;
  setUserRole: (role: ERoles | string) => void;
  setOnBoardingStatus: (status: OnboardingState) => void;
  resetUser: () => void;
};

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA).filter(key => objA[key] !== undefined);
  const keysB = Object.keys(objB).filter(key => objB[key] !== undefined);
  return keysA.length === keysB.length && keysA.every(key => sameValue(objA[key], objB[key]));
}

export function isSameDriverProfile(
  a: DriverProfile | null | undefined,
  b: DriverProfile | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return sameValue(a, b);
}

// Secrets live in Keychain; this store is only the active in-memory session.
export const useAuthStore = create<AuthStore>(set => ({
  token: null, refreshToken: null, sessionExpiresAt: null, driverUser: null, driverProfile: null,
  user: {}, role: '', onBoarding: true,
  setUserData: payload => set({
    token: payload.accessToken, refreshToken: payload.refreshToken, user: payload.user,
  }),
  setDriverProfile: driverProfile => set(state => (
    isSameDriverProfile(state.driverProfile, driverProfile) ? state : { driverProfile }
  )),
  updateUserProfile: payload => set(state => ({ user: { ...state.user, ...payload } })),
  setUserRole: role => set({ role }),
  setOnBoardingStatus: onBoardingStatus => set({ onBoardingStatus }),
  resetUser: () => set({
    token: null, refreshToken: null, sessionExpiresAt: null,
    driverUser: null, driverProfile: null, role: '', user: {},
  }),
}));
