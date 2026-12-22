import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import AppBackground from "@/components/background/AppBackground";
import {
  Button,
  EmptyState,
  IconButton,
  Text,
} from "@/components/ui";
import { SVG } from "@/assets";
import {
  useAppTranslation,
} from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { TRootStack } from "@/interface/navigation.type";
import { useAuthStore } from "@/store/authStore";
import { useTripsStore } from "@/store/tripsStore";
import { hp, wp } from "@/utils/responsive.utils";
import DriverTripDetails from "./DriverTripDetails";
import TripDetailsSkeleton from "./TripDetailsSkeleton";
import { tripStyles as s } from "./trip.styles";

type Props = NativeStackScreenProps<TRootStack, "TripDetailsScreen">;
export default function TripDetailsScreen({ route, navigation }: Props) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const token = useAuthStore((state) => state.token);
  const expiresAt = useAuthStore((state) => state.sessionExpiresAt);
  const authenticated = Boolean(token && expiresAt && expiresAt > Date.now());
  const upcoming = useTripsStore((state) => state.upcoming);
  const history = useTripsStore((state) => state.history);
  const loading = useTripsStore((state) => state.loading);
  const refreshing = useTripsStore((state) => state.refreshing);
  const lastSyncedAt = useTripsStore((state) => state.lastSyncedAt);
  const refreshAll = useTripsStore((state) => state.refreshAll);
  const serverTrip = authenticated
    ? upcoming.find((item) => item.booking_id === route.params.tripId) ??
      history.find((item) => item.booking_id === route.params.tripId)
    : undefined;
  useEffect(() => {
    if (authenticated && !serverTrip && lastSyncedAt === null) {
      void refreshAll();
    }
  }, [authenticated, lastSyncedAt, refreshAll, serverTrip]);
  return (
    <AppBackground backgroundColor={colors.surface}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t("ui.back")}
          onPress={() => navigation.goBack()}
          style={{ backgroundColor: colors.transparent }}
          icon={<SVG.TripIcon name="back" />}
        />
        <Text accessibilityRole="header" style={[s.title, s.flex]}>
          {t("trips.details")}
        </Text>
        <Button
          title={t("trips.help")}
          variant="outline"
          onPress={() =>
            navigation.navigate("HelpSupportScreen")
          }
          style={{ borderColor: colors.transparent }}
          textStyle={s.buttonText}
        />
      </View>
      {serverTrip ? (
        <DriverTripDetails trip={serverTrip} />
      ) : authenticated && (loading || refreshing) ? (
        <TripDetailsSkeleton />
      ) : (
        <EmptyState
          title={t("trips.unavailableTitle")}
          message={t("trips.unavailableBody")}
        />
      )}
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp("1%"),
    paddingHorizontal: wp("2%"),
    paddingVertical: hp("0.5%"),
  },
});
