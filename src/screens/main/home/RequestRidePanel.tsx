import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Vibration, View } from 'react-native';
import { useTripsStore } from '@/store/tripsStore';
import { driverErrorMessage } from '@/utils/driverApiError';
import { Button, Text, useToast } from '@/components/ui';
import RideRequestCountdown from '@/components/ui/RideRequestCountdown';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import AlertTonePreview from '@/screens/main/menu/AlertTonePreview';
import { useHomeRideStore, type RideOffer } from '@/store/homeRideStore';
import { useNotificationPreferencesStore } from '@/store/notificationPreferencesStore';
import { Ionicons } from '@/utils/fontIcon.utils';
import { fSize, hp, wp } from '@/utils/responsive.utils';

export default function RequestRidePanel({ offer }: { offer: RideOffer }) {
  const colors = useThemeColor();
  const { t, i18n } = useAppTranslation();
  const toast = useToast();
  const responding = useHomeRideStore(s => s.responding);
  const respond = useHomeRideStore(s => s.respond);
  const refresh = useTripsStore(s => s.refreshAll);
  const tick = useCallback(() => {
    if (useHomeRideStore.getState().tick()) void refresh({ silent: true });
  }, [refresh]);
  const decide = async (action: 'accept' | 'decline') => {
    if (responding) return;
    try {
      await respond(offer.id, action);
      await refresh({ silent: true });
    } catch (error) {
      toast.show(driverErrorMessage(error), 'error');
      void refresh({ silent: true });
    }
  };
  const sound = useNotificationPreferencesStore(s => s.sound);
  const vibrate = useNotificationPreferencesStore(s => s.vibrate);
  const notificationsEnabled = useNotificationPreferencesStore(
    s => s.notificationsEnabled,
  );
  const [playing, setPlaying] = useState(true);
  const stopAlert = useCallback(() => setPlaying(false), []);

  useEffect(() => {
    setPlaying(notificationsEnabled);
  }, [offer.id, notificationsEnabled]);

  useEffect(() => {
    if (!notificationsEnabled || !vibrate) return;
    Vibration.vibrate([0, 400, 300, 400], false);
    return () => {
      Vibration.cancel();
    };
  }, [offer.id, notificationsEnabled, vibrate]);

  return (
    <View style={styles.content} testID="home-request">
      <AlertTonePreview
        tone={notificationsEnabled && playing ? sound : null}
        repeat
        onStop={stopAlert}
        onError={stopAlert}
      />
      <View style={styles.heading}>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.primary }]}>{t('homeRide.newRequest')}</Text>
          {offer.bookingReference ? <Text>{offer.bookingReference}</Text> : null}
          {offer.pickupAt && Number.isFinite(Date.parse(offer.pickupAt)) ?
            <Text>{new Date(offer.pickupAt).toLocaleString(i18n.language)}</Text> : null}
          {offer.passengers != null ? <Text>{t('trips.passengersCount', { count: offer.passengers })}</Text> : null}
          {offer.distanceM != null ? <Text>{t('homeRide.distance', { count: offer.distanceM })}</Text> : null}
          {offer.fare != null && offer.currency && /^[a-z]{3}$/i.test(offer.currency) ? <Text style={styles.fare}>{new Intl.NumberFormat(i18n.language, {
            style: 'currency', currency: offer.currency, maximumFractionDigits: 0,
          }).format(offer.fare)}</Text> : null}
        </View>
        <RideRequestCountdown key={offer.id} expiresAt={offer.expiresAt} durationMs={offer.durationMs}
          onExpire={tick} accessibilityLabel={t('homeRide.timeRemaining')} />
      </View>
      <View style={[styles.locations, { backgroundColor: colors.surfaceRaised }]}>
        <View style={styles.location}>
          <Ionicons name="locate-outline" size={wp('5%')} color={colors.error} />
          <Text style={styles.address}>{offer.pickup}</Text>
        </View>
        <View style={styles.location}>
          <Ionicons name="location" size={wp('5%')} color={colors.driverAvailable} />
          <Text style={styles.address}>{offer.dropoff}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button title={t('homeRide.decline')} variant="outline" disabled={!!responding} loading={responding === 'decline'} onPress={() => decide('decline')} style={styles.decline} />
        <Button title={t('homeRide.accept')} disabled={!!responding} loading={responding === 'accept'} onPress={() => decide('accept')}
          style={[styles.accept, { backgroundColor: colors.driverAvailable }]}
          textStyle={{ color: colors.onDriverAvailable }} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: hp('2%') },
  heading: { flexDirection: 'row', alignItems: 'center', gap: wp('3%') },
  copy: { flex: 1 },
  title: { fontSize: fSize(2), fontWeight: '700' },
  fare: { fontSize: fSize(4.5), fontWeight: '800' },
  locations: { borderRadius: wp('4%'), padding: wp('3%'), gap: hp('1.5%') },
  location: { flexDirection: 'row', alignItems: 'center', gap: wp('2%') },
  address: { flex: 1, fontSize: fSize(1.8) },
  actions: { flexDirection: 'row', gap: wp('3%') },
  decline: { flex: 1 },
  accept: { flex: 2 },
});
