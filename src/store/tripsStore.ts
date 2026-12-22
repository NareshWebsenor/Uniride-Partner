import { DriverApiError } from '@/service/rest/driverClient';
import { create } from 'zustand';
import type { DriverTrip, DriverTripAction } from '@/interface/trip.type';
import {
  getDriverOffers,
  getDriverTripPage,
  createIdempotencyKey,
  sendDriverTripAction,
  type CompleteMetrics,
} from '@/service/rest/driverTrips';
import { hasDriverSession } from '@/utils/driverAccess';
import { driverErrorMessage } from '@/utils/driverApiError';
import { useHomeRideStore } from '@/store/homeRideStore';

type ListKey = 'upcoming' | 'history';
const initialPages = { upcoming: null, history: null };

type TripsStore = {
  nextPage: Record<ListKey, number | null>;
  loadingMore: boolean;
  loadMore: (key: ListKey) => Promise<void>;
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
    metrics?: CompleteMetrics | string,
  ) => Promise<void>;
  reset: () => void;
};

let activeRefresh: Promise<void> | null = null;
let queuedRefresh = false;
let revision = 0;
let retry: { request: string; key: string } | undefined;

// Refresh loaded pages together so socket updates keep the selected detail available.
async function refreshPages(history: boolean, count: number) {
  const byId = new Map<string, DriverTrip>();
  for (let page = 1; ; page++) {
    const { items, hasMore } = await getDriverTripPage(history, page);
    items.forEach(item => byId.set(item.booking_id, item));
    if (!hasMore || page * 20 >= count) {
      return { items: Array.from(byId.values()), next: hasMore ? page + 1 : null };
    }
  }
}

export const useTripsStore = create<TripsStore>((set, get) => ({
  nextPage: initialPages,
  loadingMore: false,
  loadMore: async key => {
    const page = get().nextPage[key];
    if (!page || get().loadingMore || activeRefresh || !hasDriverSession()) return;
    const current = revision;
    set({ loadingMore: true, error: null });
    try {
      const result = await getDriverTripPage(key === 'history', page);
      if (current !== revision || !hasDriverSession()) return;
      const byId = new Map(get()[key].map(item => [item.booking_id, item]));
      result.items.forEach(item => byId.set(item.booking_id, item));
      set({
        [key]: Array.from(byId.values()),
        nextPage: { ...get().nextPage, [key]: result.hasMore ? page + 1 : null },
      });
    } catch (failure) {
      if (current === revision) set({ error: driverErrorMessage(failure) });
    } finally {
      if (current === revision) set({ loadingMore: false });
    }
  },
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
    const current = ++revision;
    set({ loadingMore: false });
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
          if (current !== revision || !hasDriverSession()) break;
          const [upcomingRes, historyRes, offersRes] = await Promise.allSettled([
            refreshPages(false, get().upcoming.length),
            refreshPages(true, get().history.length),
            getDriverOffers(),
          ]);
          if (current !== revision || !hasDriverSession()) break;
          const nextPage = { ...get().nextPage };
          const patch: Partial<TripsStore> = {
            nextPage,
            lastSyncedAt: Date.now(),
          };
          if (upcomingRes.status === 'fulfilled') {
            patch.upcoming = upcomingRes.value.items;
            nextPage.upcoming = upcomingRes.value.next;
            patch.error = null;
          } else if (!silent) {
            patch.error = driverErrorMessage(upcomingRes.reason);
          }
          if (historyRes.status === 'fulfilled') {
            patch.history = historyRes.value.items;
            nextPage.history = historyRes.value.next;
          } else if (!silent) {
            patch.error = driverErrorMessage(historyRes.reason);
          }
          if (offersRes.status === 'fulfilled' && offersRes.value.length > 0) {
            useHomeRideStore.getState().receiveOffer(offersRes.value[0]);
          } else if (offersRes.status === 'fulfilled') {
            useHomeRideStore.getState().clearOffer();
          }
          set(patch);
        } while (queuedRefresh);
      } finally {
        if (revision === current) {
          activeRefresh = null;
          queuedRefresh = false;
          set({ loading: false, refreshing: false });
        }
      }
    };

    activeRefresh = execute();
    return activeRefresh;
  },
  performAction: async (bookingId, action, metrics) => {
    if (get().actionBusyId) return;
    const trip = get().upcoming.find(item => item.booking_id === bookingId);
    const option = trip?.next_actions?.find(item => item.action === action);
    if (!trip || trip.role !== 'driver' || !option ||
        (option.available_at !== null && !(Date.parse(option.available_at) <= Date.now()))) {
      throw new DriverApiError(0, 'unavailable_action');
    }
    const request = JSON.stringify([trip.assignment_id, bookingId, action, metrics]);
    const key = retry?.request === request ? retry.key : createIdempotencyKey();
    retry = { request, key };
    set({ actionBusyId: bookingId, error: null });
    try {
      await sendDriverTripAction(bookingId, action, metrics, key);
      retry = undefined;
      set(state => ({ upcoming: state.upcoming.map(item => item === trip ? { ...item, next_actions: [] } : item) }));
      await get().refreshAll({ silent: true });
    } catch (failure) {
      if (failure instanceof DriverApiError && failure.status === 409) {
        retry = undefined;
        await get().refreshAll({ silent: true });
      }
      throw failure;
    } finally {
      set({ actionBusyId: null });
    }
  },
  reset: () => {
    revision++;
    activeRefresh = null;
    retry = undefined;
    queuedRefresh = false;
    set({
      nextPage: initialPages,
      loadingMore: false,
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
