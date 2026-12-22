import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from '@/components/ui';
import SwipeAction from '@/components/ui/SwipeAction';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAppTranslation, type TranslationKey } from '@/hooks/useAppTranslation';
import type { DriverTrip } from '@/interface/trip.type';
import { useTripActions } from '@/hooks/useTripActions';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { TRootStack } from '@/interface/navigation.type';
import { Ionicons } from '@/utils/fontIcon.utils';
import { fSize, hp, wp } from '@/utils/responsive.utils';
import { logger } from '@/utils/logger';

export default function ActiveRidePanel({ trip, showMessage }: {
  trip: DriverTrip;
  showMessage: (title: TranslationKey, message: TranslationKey) => void;
}) {
  const colors = useThemeColor();
  const { t } = useAppTranslation();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const { options, now, busy, error, submit } = useTripActions(trip);
  const option = options.find(item => item.action !== 'no_show');
  const opens = option?.available_at ? Date.parse(option.available_at) : 0;
  const status = ['in_progress', 'started'].includes(trip.trip_state) ? 'started'
    : trip.trip_state === 'arrived' ? 'arrived' : 'arriving';
  const rider = trip.passenger_name || t('trips.passengersCount', { count: trip.passengers });
  const coords = status === 'started' ? trip.dropoff_location : trip.pickup_location;
  const address = status === 'started' ? trip.dropoff_label : trip.pickup_label;
  const destination = coords ? `${coords.lat},${coords.lng}` : encodeURIComponent(address ?? '');
  const [opening, setOpening] = useState(false);
  const navigate = async () => {
    if (opening) return;
    setOpening(true);
    try {
      await Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving&dir_action=navigate`);
    } catch {
      logger.warn('home.navigation.unavailable', { scope: 'home' });
      showMessage('homeRide.navigate', 'homeRide.navigationError');
    } finally { setOpening(false); }
  };
  return (
    <View style={styles.content} testID={`home-${status}`}>
      <View style={[styles.handle, { backgroundColor: colors.border }]} />
      <View style={styles.rider}>
        <View style={[styles.avatar, { backgroundColor: colors.surfaceRaised }]}>
          <Text variant="caption">{rider.split(' ').map(part => part[0]).slice(0, 2).join('')}</Text>
        </View>
        <View style={styles.copy}>
          <Text style={styles.name}>{rider}</Text>
          <Text variant="caption">{trip.booking_reference}</Text>
        </View>
        <IconButton accessibilityLabel={t('homeRide.messageRider')}
          onPress={() => showMessage('homeRide.messageRider', 'menu.comingSoon')}
          style={styles.icon} icon={<Ionicons name="chatbubble" size={wp('5%')} color={colors.primary} />} />
        {trip.passenger_phone ? <IconButton accessibilityLabel={t('homeRide.callRider')}
          onPress={() => void Linking.openURL(`tel:${trip.passenger_phone}`)}
          style={styles.icon} icon={<Ionicons name="call" size={wp('5%')} color={colors.primary} />} /> : null}
      </View>
      <View style={[styles.pickup, { backgroundColor: colors.surfaceRaised }]}>
        <Text variant="caption" tone="secondary">{t(status === 'started' ? 'trips.navigateDropoff' : 'homeRide.pickupAt')}</Text>
        <Text style={styles.address}>{address || destination}</Text>
        <View style={[styles.progress, { backgroundColor: colors.border }]}>
          <View style={[styles.progressFill, { backgroundColor: colors.primary, width: status === 'arriving' ? '25%' : '100%' }]} />
        </View>
      </View>
      {status === 'started' ? (
        <View style={styles.started} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={wp('8%')} color={colors.confirmation} />
          <Text accessibilityRole="header" style={styles.name}>{t('homeRide.started')}</Text>
          <Text variant="caption" tone="secondary" style={styles.center}>{t('homeRide.startedDescription')}</Text>
        </View>
      ) : destination ? (
        <Button title={t('homeRide.navigate')} variant="secondary" loading={opening}
          onPress={() => { void navigate(); }}
          icon={<Ionicons name="navigate" size={wp('4%')} color={colors.textPrimary} />} />
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
      {opens > now ? <Text tone="secondary">{t('trips.opensAt', { time: new Date(opens).toLocaleString() })}</Text> : null}
      {option ? (
        <SwipeAction label={option.label} resetKey={trip.trip_state}
          accessibilityHint={t('homeRide.swipeHint')} disabled={busy || opens > now}
          onComplete={() => void submit(option.action)} />
      ) : null}
      {options.some(item => item.action === 'no_show') ? (
        <Button title={t('trips.details')} variant="outline" onPress={() =>
          navigation.navigate('TripDetailsScreen', { tripId: trip.booking_id })} />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: hp('1.5%') },
  handle: { height: hp('0.4%'), width: wp('10%'), borderRadius: 999, alignSelf: 'center', marginTop: -hp('0.5%') },
  rider: { flexDirection: 'row', alignItems: 'center', gap: wp('2%') },
  avatar: { width: wp('11%'), height: wp('11%'), borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1 },
  name: { fontSize: fSize(1.9), fontWeight: '600' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: wp('0.5%') },
  icon: { borderRadius: 999 },
  pickup: { padding: wp('3%'), borderRadius: wp('2%'), gap: hp('0.7%') },
  address: { fontSize: fSize(1.7), fontWeight: '600' },
  progress: { height: hp('0.5%'), borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  started: { alignItems: 'center', gap: hp('0.5%'), paddingVertical: hp('1%') },
  center: { textAlign: 'center' },
});
