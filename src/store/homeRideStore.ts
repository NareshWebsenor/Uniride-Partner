import { useRegistrationStore } from '@/store/registrationStore';
import type { DriverAvailabilityStatus } from '@/interface/driverRegistration.type';
import { canDriverGoOnline } from '@/utils/driverAccess';
import { useAuthStore } from '@/store/authStore';
import { syncDriverProfileCache } from '@/service/driverSession';
import {
  updateDriverAvailability,
  type DriverAvailability,
} from '@/service/rest/driverAvailability';
import { create } from 'zustand';
import { logger } from '@/utils/logger';
import { createIdempotencyKey, respondToOffer } from '@/service/rest/driverTrips';
import { DriverApiError } from '@/service/rest/driverClient';

export interface RideOffer {
  id: string;
  bookingReference?: string;
  pickupAt?: string;
  passengers?: number;
  distanceM?: number;
  fare?: number;
  currency?: string;
  pickup: string;
  dropoff: string;
  rider: string;
  rating?: string;
  durationMs: number;
  expiresAt: number;
}

export type HomeRideState =
  | { status: 'offline' }
  | { status: 'online' }
  | { status: 'request'; offer: RideOffer };

type Decision = 'accept' | 'decline';
interface HomeRideStore {
  position?: { latitude: number; longitude: number };
  ride: HomeRideState;
  availabilityPending: boolean;
  responding: Decision | null;
  setAvailability: (target: DriverAvailability) => Promise<void>;
  syncAvailability: (availability: DriverAvailabilityStatus | undefined) => void;
  receiveOffer: (offer: RideOffer) => void;
  clearOffer: () => void;
  tick: () => boolean;
  respond: (id: string, action: Decision) => Promise<string | undefined>;
  reset: () => void;
}

let attempt: { id: string; action: Decision; key: string } | undefined;
export const useHomeRideStore = create<HomeRideStore>((set, get) => ({
  ride: { status: 'offline' },
  availabilityPending: false,
  responding: null,
  setAvailability: async (target) => {
    if (get().availabilityPending) return;
    if (target === 'available' && !canDriverGoOnline()) return;
    const session = useAuthStore.getState().token;
    set({ availabilityPending: true });
    try {
      const response = await updateDriverAvailability(target);
      if (!session || session !== useAuthStore.getState().token) return;
      const currentProfile = useAuthStore.getState().driverProfile;
      if (currentProfile) {
        const updated = { ...currentProfile, availability: response.availability };
        // Stop GPS on server confirmation even if Keychain is slow or unavailable.
        useAuthStore.getState().setDriverProfile(updated);
        try {
          await syncDriverProfileCache(updated);
        } catch {
          logger.warn('driver.availability_cache_failed', { scope: 'availability' });
        }
      }
      if (session === useAuthStore.getState().token) get().syncAvailability(response.availability);
    } finally {
      if (session === useAuthStore.getState().token) set({ availabilityPending: false });
    }
  },
  syncAvailability: availability => {
    if (availability === 'on_trip') {
      set({ ride: { status: 'online' } });
    } else if (availability === 'available' && canDriverGoOnline() && get().ride.status === 'offline') {
      set({ ride: { status: 'online' } });
    } else if (availability === 'offline') {
      get().reset();
    }
  },
  receiveOffer: offer => {
    const { ride, responding } = get();
    if (useAuthStore.getState().driverProfile?.availability === 'on_trip' ||
        !canDriverGoOnline() || ride.status === 'offline' || responding ||
        !offer.id.trim() || offer.expiresAt <= Date.now() || !Number.isFinite(offer.expiresAt) ||
        !Number.isFinite(offer.durationMs) || offer.durationMs <= 0) return;
    if (ride.status === 'request' && ride.offer.id === offer.id && ride.offer.expiresAt === offer.expiresAt) return;
    attempt = undefined;
    set({ ride: { status: 'request', offer } });
  },
  clearOffer: () => {
    if (get().ride.status !== 'request' || get().responding) return;
    attempt = undefined;
    set({ ride: { status: 'online' } });
  },
  tick: () => {
    const { ride, responding } = get();
    if (!canDriverGoOnline()) { get().reset(); return false; }
    if (responding || ride.status !== 'request' || Date.now() < ride.offer.expiresAt) return false;
    get().clearOffer();
    return true;
  },
  respond: async (id, action) => {
    const { ride, responding } = get();
    if (responding || ride.status !== 'request' || ride.offer.id !== id || !canDriverGoOnline()) return;
    if (get().tick()) return;
    if (attempt?.id !== id || attempt.action !== action) {
      attempt = { id, action, key: createIdempotencyKey() };
    }
    const current = attempt;
    set({ responding: action });
    try {
      const booking = await respondToOffer(id, action, current.key);
      if (current !== attempt) return;
      attempt = undefined;
      set({ ride: { status: 'online' }, responding: null });
      return booking;
    } catch (error) {
      if (current !== attempt) return;
      set({ responding: null });
      if (error instanceof DriverApiError && [404, 409].includes(error.status)) get().clearOffer();
      get().tick();
      throw error;
    }
  },
  reset: () => {
    attempt = undefined;
    set({ position: undefined, ride: { status: 'offline' }, availabilityPending: false, responding: null });
  },
}));


useAuthStore.subscribe(() => {
  if (!canDriverGoOnline()) useHomeRideStore.getState().reset();
});

useRegistrationStore.subscribe(() => {
  if (!canDriverGoOnline() && useHomeRideStore.getState().ride.status !== 'offline') useHomeRideStore.getState().reset();
});
