import { useEffect, useState } from 'react';
import type { DriverTrip, DriverTripAction } from '@/interface/trip.type';
import { useTripsStore } from '@/store/tripsStore';
import { driverErrorMessage } from '@/utils/driverApiError';

export function useTripActions(trip: DriverTrip) {
  const busy = useTripsStore(state => state.actionBusyId !== null);
  const perform = useTripsStore(state => state.performAction);
  const refresh = useTripsStore(state => state.refreshAll);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const options = trip.next_actions ?? [];
  const next = Math.min(...options.map(option =>
    option.available_at ? Date.parse(option.available_at) : 0
  ).filter(time => time > now));

  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => {
      const time = Date.now();
      setNow(time);
      if (time >= next) void refresh({ silent: true });
    }, Math.min(2147483647, Math.max(0, next - Date.now())));
    return () => clearTimeout(timer);
  }, [next, now, refresh]);

  const submit = async (action: DriverTripAction) => {
    setError('');
    try {
      await perform(trip.booking_id, action, action === 'no_show' ? reason.trim() : undefined);
      setReason('');
    } catch (failure) {
      setError(driverErrorMessage(failure));
    }
  };

  return { options, now, busy, reason, setReason, error, submit };
}
