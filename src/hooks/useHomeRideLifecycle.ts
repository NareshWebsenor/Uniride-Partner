import { useEffect } from 'react';
import { useHomeRideStore } from '@/store/homeRideStore';
import { useTripsStore } from '@/store/tripsStore';

export function useHomeRideLifecycle() {
  const online = useHomeRideStore(state => state.ride.status === 'online');
  const upcoming = useTripsStore(state => state.upcoming);
  useEffect(() => {
    if (!online) return;
    const now = Date.now();
    const next = Math.min(...upcoming.flatMap(trip =>
      trip.role === 'driver' && trip.trip_state === 'assigned'
        ? (trip.next_actions ?? []).flatMap(option =>
          option.action === 'en_route' && option.available_at ? [Date.parse(option.available_at)] : [])
        : [],
    ).filter(time => time > now));
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => {
      void useTripsStore.getState().refreshAll({ silent: true });
    }, Math.min(next - now, 2147483647));
    return () => clearTimeout(timer);
  }, [online, upcoming]);

  const offer = useHomeRideStore(({ ride }) => ride.status === 'request' ? ride.offer : null);
  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => {
      if (useHomeRideStore.getState().tick()) {
        void useTripsStore.getState().refreshAll({ silent: true });
      }
    }, Math.max(0, offer.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [offer]);
}
