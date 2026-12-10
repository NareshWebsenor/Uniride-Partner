import { create } from 'zustand';
import type { DriverTrip, DriverTripAction } from '@/interface/trip.type';
import {
  getDriverOffers,
  getDriverTrips,
  sendDriverTripAction,
  type CompleteMetrics,
} from '@/service/rest/driverTrips';
import { hasDriverSession } from '@/utils/driverAccess';
import { driverErrorMessage } from '@/utils/driverApiError';
import { useHomeRideStore } from '@/store/homeRideStore';

type TripsStore = {
  upcoming: DriverTrip[];
  history: DriverTrip[];
  loading: boolean;
  refreshing: boolean;
  actionBusyId: string | null;
  error: string | null;
  lastSyncedAt: number | null;
  refreshAll: (options?: { silent?: boolean }) => Promise<void>;
  performAction: (
    bookingId: string,
    action: DriverTripAction,
    metrics?: CompleteMetrics,
  ) => Promise<void>;
  reset: () => void;
};

let activeRefresh: Promise<void> | null = null;
let queuedRefresh = false;

export const useTripsStore = create<TripsStore>((set, get) => ({
  upcoming: [],
  history: [],
  loading: false,
  refreshing: false,
  actionBusyId: null,
  error: null,
  lastSyncedAt: null,
  refreshAll: async (options) => {
    if (!hasDriverSession()) return;
    if (activeRefresh) {
      queuedRefresh = true;
      return activeRefresh;
    }
    const silent = options?.silent ?? false;
    if (!silent) {
      set((state) => ({
        loading: state.lastSyncedAt === null,
        refreshing: state.lastSyncedAt !== null,
        error: null,
      }));
    }

    const execute = async (): Promise<void> => {
      try {
        do {
          queuedRefresh = false;
          if (!hasDriverSession()) break;
          const [upcomingRes, historyRes, offersRes] = await Promise.allSettled([
            getDriverTrips(false),
            getDriverTrips(true),
            getDriverOffers(),
          ]);
          if (!hasDriverSession()) break;
          const patch: Partial<TripsStore> = {
            lastSyncedAt: Date.now(),
          };
          if (upcomingRes.status === 'fulfilled') {
            patch.upcoming = upcomingRes.value;
            patch.error = null;
          } else if (!silent) {
            patch.error = driverErrorMessage(upcomingRes.reason);
          }
          if (historyRes.status === 'fulfilled') {
            patch.history = historyRes.value;
          }
          if (offersRes.status === 'fulfilled' && offersRes.value.length > 0) {
            useHomeRideStore.getState().receiveOffer(offersRes.value[0]);
          }
          set(patch);
        } while (queuedRefresh);
      } finally {
        activeRefresh = null;
        queuedRefresh = false;
        set({ loading: false, refreshing: false });
      }
    };

    activeRefresh = execute();
    return activeRefresh;
  },
  performAction: async (bookingId, action, metrics) => {
    if (get().actionBusyId) return;
    set({ actionBusyId: bookingId, error: null });
    try {
      await sendDriverTripAction(bookingId, action, metrics);
      await get().refreshAll({ silent: true });
    } finally {
      set({ actionBusyId: null });
    }
  },
  reset: () => {
    queuedRefresh = false;
    set({
      upcoming: [],
      history: [],
      loading: false,
      refreshing: false,
      actionBusyId: null,
      error: null,
      lastSyncedAt: null,
    });
  },
}));
