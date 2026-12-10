import React, { useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import {
  Alert,
  Button,
  Card,
  ConfirmationDialog,
  IconButton,
  Text,
} from "@/components/ui";
import { SVG } from "@/assets";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { TRootStack } from "@/interface/navigation.type";
import type { DriverTrip } from "@/interface/trip.type";
import { useInboxStore } from "@/store/inboxStore";
import { useTripsStore } from "@/store/tripsStore";
import { driverErrorMessage } from "@/utils/driverApiError";
import { hp, wp } from "@/utils/responsive.utils";
import {
  DriverTripBadge,
  DriverTripRoute,
  estimateTripMinutes,
  formatTripFullDate,
  formatTripTime,
} from "./DriverTripCard";
import { tripStyles as s } from "./trip.styles";

export default function DriverTripDetails({ trip }: { trip: DriverTrip }) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const actionBusyId = useTripsStore((state) => state.actionBusyId);
  const performAction = useTripsStore((state) => state.performAction);
  const [actionError, setActionError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  const busy = actionBusyId === trip.booking_id;
  const isStandby = trip.role === "standby";
  const completed = trip.trip_state === "completed";
  const incomplete =
    trip.trip_state === "cancelled" || trip.trip_state === "no_show";
  const scheduled = !completed && !incomplete;
  const fullDate = formatTripFullDate(trip.pickup_at);
  const pickupTime = formatTripTime(trip.pickup_at);
  const expectedEndTime = formatTripTime(trip.expected_end_at);
  const minutes = estimateTripMinutes(trip);

  const handleCancelTrip = async () => {
    if (busy) return;
    setConfirmCancel(false);
    setActionError("");
    try {
      await performAction(trip.booking_id, "no_show");
    } catch (error) {
      setActionError(driverErrorMessage(error));
    }
  };

  const openNavigation = () => {
    const useDropoff =
      trip.trip_state === "started" &&
      (trip.dropoff_location || trip.dropoff_label);
    const coords = useDropoff ? trip.dropoff_location : trip.pickup_location;
    const label = useDropoff ? trip.dropoff_label : trip.pickup_label;
    const destination = coords
      ? `${coords.lat},${coords.lng}`
      : label
        ? encodeURIComponent(label)
        : "";
    if (!destination) return;
    void Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`,
    );
  };

  const openPassengerChat = () => {
    const conversationId = useInboxStore.getState().openTripConversation(trip);
    navigation.navigate("ChatScreen", { conversationId });
  };

  const callPassenger = () => {
    if (!trip.passenger_phone) return;
    void Linking.openURL(`tel:${trip.passenger_phone}`);
  };

  const canNavigate = Boolean(
    trip.pickup_location ||
      trip.pickup_label ||
      (trip.trip_state === "started" &&
        (trip.dropoff_location || trip.dropoff_label)),
  );

  return (
    <>
      <ScrollView
        style={{ backgroundColor: colors.surfaceRaised }}
        contentContainerStyle={styles.content}
        testID={`driver-trip-details-${trip.trip_state}`}
        showsVerticalScrollIndicator={false}
      >
        {actionError ? <Alert tone="error" message={actionError} /> : null}
        {scheduled && isStandby ? (
          <Alert tone="warning" message={t("trips.standbyNote")} />
        ) : null}

        <Card style={s.card}>
          <View style={s.between}>
            <Text tone="secondary" style={[s.label, s.flex]}>
              {t("trips.tripId", { id: trip.booking_reference })}
            </Text>
            <DriverTripBadge state={trip.trip_state} />
          </View>
          <View style={s.gap}>
            {fullDate ? (
              <Text tone="secondary" style={s.body}>
                {fullDate}
              </Text>
            ) : null}
            {pickupTime ? <Text style={s.amount}>{pickupTime}</Text> : null}
          </View>
          <View style={s.row}>
            <SVG.TripIcon name="car" width={wp("4%")} height={wp("4%")} />
            <Text tone="secondary" style={[s.caption, s.flex]}>
              {trip.vehicle_label || trip.service_name}
            </Text>
          </View>
        </Card>

        {incomplete ? (
          <Card style={s.card}>
            <Text style={s.title}>
              {t(
                trip.trip_state === "no_show"
                  ? "trips.missedDetails"
                  : "trips.cancellationDetails",
              )}
            </Text>
            <View
              style={[styles.reason, { backgroundColor: colors.errorSurface }]}
            >
              <Text style={[s.label, { color: colors.error }]}>
                {t("trips.reason")}
              </Text>
              <Text style={[s.body, s.strong]}>
                {t(
                  trip.trip_state === "no_show"
                    ? "trips.riderDidNotArrive"
                    : "trips.cancelledNote",
                )}
              </Text>
            </View>
            <Text style={s.body}>
              {t(
                trip.trip_state === "no_show"
                  ? "trips.missedNote"
                  : "trips.cancelledNote",
              )}
            </Text>
          </Card>
        ) : null}

        <Card style={s.card}>
          <View style={s.between}>
            <Text style={[s.title, s.flex]}>
              {t(incomplete ? "trips.plannedRoute" : "trips.route")}
            </Text>
            <Text tone="secondary" style={s.caption}>
              {incomplete
                ? t("trips.notTravelled")
                : minutes != null
                  ? `~${minutes} min`
                  : ""}
            </Text>
          </View>
          <DriverTripRoute trip={trip} map detail />
        </Card>

        {scheduled ? (
          <Card style={s.card}>
            <View style={s.between}>
              <View style={[s.flex, s.gap]}>
                <Text tone="secondary" style={s.label}>
                  {t("trips.passenger")}
                </Text>
                <Text style={[s.body, s.strong]}>
                  {trip.passenger_name ||
                    t("trips.passengersCount", { count: trip.passengers })}
                </Text>
              </View>
              {!isStandby ? (
                <View style={s.row}>
                  <IconButton
                    testID="driver-trip-message"
                    accessibilityLabel={t("trips.messagePassenger")}
                    onPress={openPassengerChat}
                    style={[
                      styles.contact,
                      { backgroundColor: colors.tabActiveBackground },
                    ]}
                    icon={<SVG.TripIcon name="message" color={colors.primary} />}
                  />
                  {trip.passenger_phone ? (
                    <IconButton
                      testID="driver-trip-call"
                      accessibilityLabel={t("trips.callPassenger")}
                      onPress={callPassenger}
                      style={[
                        styles.contact,
                        { backgroundColor: colors.tabActiveBackground },
                      ]}
                      icon={<SVG.TripIcon name="phone" color={colors.primary} />}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
            <Text tone="secondary" style={s.caption}>
              {t("trips.passengerHint")}
            </Text>
          </Card>
        ) : null}

        <Card style={s.card}>
          <View style={s.between}>
            <Text style={[s.title, s.flex]}>{trip.service_name || t("trips.details")}</Text>
            <Text style={[s.caption, { color: colors.primary }]}>
              {trip.role === "standby" ? t("trips.standby") : trip.booking_reference}
            </Text>
          </View>
          <View style={s.between}>
            <Text tone="secondary" style={s.body}>
              {t("trips.passenger")}
            </Text>
            <Text style={s.body}>
              {`${t("trips.passengersCount", { count: trip.passengers })} · ${t("trips.luggageCount", { count: trip.luggage })}`}
            </Text>
          </View>
          {expectedEndTime ? (
            <View style={s.between}>
              <Text tone="secondary" style={s.body}>
                {t("trips.expectedEnd")}
              </Text>
              <Text style={s.body}>{expectedEndTime}</Text>
            </View>
          ) : null}
        </Card>

        {scheduled && !isStandby ? (
          <Button
            title={t("trips.cancelTrip")}
            testID="trip-cancel"
            loading={busy}
            disabled={busy}
            onPress={() => setConfirmCancel(true)}
            style={{ backgroundColor: colors.error }}
            textStyle={[s.buttonText, { color: colors.onPrimary }]}
          />
        ) : null}
      </ScrollView>

      {scheduled && canNavigate ? (
        <View style={[styles.footer, { backgroundColor: colors.surface }]}>
          <Button
            testID="driver-trip-navigate"
            title={t("trips.navigatePickup")}
            onPress={openNavigation}
            textStyle={s.buttonText}
            icon={<SVG.TripIcon name="navigate" color={colors.onPrimary} />}
          />
          <Text tone="secondary" style={[s.caption, styles.center]}>
            {t("trips.navigateHint")}
          </Text>
        </View>
      ) : incomplete ? (
        <View style={[styles.footer, { backgroundColor: colors.surface }]}>
          <Button
            testID="driver-trip-support"
            title={t("trips.contactSupport")}
            onPress={() => navigation.navigate("HelpSupportScreen")}
            textStyle={s.buttonText}
          />
          <Text tone="secondary" style={[s.caption, styles.center]}>
            {t("trips.supportHint")}
          </Text>
        </View>
      ) : null}

      <ConfirmationDialog
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={t("trips.cancelTrip")}
        message={t("trips.cancelledNote")}
        confirmLabel={t("trips.cancelTrip")}
        cancelLabel={t("ui.cancel")}
        loading={busy}
        onConfirm={() => void handleCancelTrip()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: wp("4.5%"),
    gap: hp("1.8%"),
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  reason: { padding: wp("3%"), gap: hp("0.6%"), borderRadius: wp("2.5%") },
  contact: { borderRadius: 999 },
  footer: {
    paddingHorizontal: wp("4.5%"),
    paddingVertical: hp("1.5%"),
    gap: hp("1%"),
  },
  center: { textAlign: "center" },
});
