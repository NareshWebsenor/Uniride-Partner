import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Card, Text } from "@/components/ui";
import { SVG } from "@/assets";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { DriverTrip } from "@/interface/trip.type";
import { hp, wp } from "@/utils/responsive.utils";
import { tripStyles as s } from "./trip.styles";

export function formatTripTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTripFullDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function formatTripShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
  });
}

export function estimateTripMinutes(trip: DriverTrip): number | null {
  if (!trip.pickup_at || !trip.expected_end_at) return null;
  const start = Date.parse(trip.pickup_at);
  const end = Date.parse(trip.expected_end_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.max(1, Math.round((end - start) / 60_000));
}

export function driverTripStatusLabel(
  state: string,
  t: (key: string) => string,
): string {
  if (state === "in_progress") return t("trips.started");
  const known = [
    "assigned",
    "en_route",
    "arrived",
    "started",
    "completed",
    "cancelled",
    "no_show",
  ];
  return known.includes(state) ? t(`trips.${state}`) : state;
}

export function DriverTripBadge({ state }: { state: string }) {
  const colors = useThemeColor();
  const { t } = useAppTranslation();
  const completed = state === "completed";
  const incomplete = state === "cancelled" || state === "no_show";
  const color = completed
    ? colors.success
    : incomplete
      ? colors.error
      : colors.primary;
  const backgroundColor = completed
    ? colors.successSurface
    : incomplete
      ? colors.errorSurface
      : colors.tabActiveBackground;
  return (
    <View style={[styles.badge, { backgroundColor }]}>
      {completed && (
        <SVG.TripIcon
          name="check"
          color={color}
          width={wp("3.5%")}
          height={wp("3.5%")}
        />
      )}
      <Text style={[s.caption, s.strong, { color }]}>
        {driverTripStatusLabel(state, t as (key: string) => string)}
      </Text>
    </View>
  );
}

export function DriverTripRoute({
  trip,
  map = false,
  detail = false,
}: {
  trip: DriverTrip;
  map?: boolean;
  detail?: boolean;
}) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const pickup = trip.pickup_label || (trip.pickup_location
    ? `${trip.pickup_location.lat}, ${trip.pickup_location.lng}` : t("menuDocuments.notProvided"));
  const dropoff = trip.dropoff_label || (trip.dropoff_location
    ? `${trip.dropoff_location.lat}, ${trip.dropoff_location.lng}` : "");
  const stops = [
    {
      key: "pickup" as const,
      title: pickup,
      color: colors.success,
    },
    ...(dropoff
      ? [
          {
            key: "dropoff" as const,
            title: dropoff,
            color: colors.error,
          },
        ]
      : []),
  ];

  return (
    <View style={styles.route}>
      {map && (
        <View style={styles.map}>
          <SVG.TripRouteMap />
        </View>
      )}
      <View
        style={[styles.addresses, !map && !detail && styles.compactAddresses]}
      >
        {stops.length > 1 ? (
          <View
            pointerEvents="none"
            style={[styles.connector, { borderColor: colors.border }]}
          />
        ) : null}
        {stops.map((item, index) => (
          <View key={item.key} style={styles.address}>
            <View style={[styles.marker, { backgroundColor: colors.surface }]}>
              <SVG.TripIcon
                name="location"
                color={item.color}
                width={wp("4%")}
                height={wp("4%")}
              />
            </View>
            <View
              style={[
                s.flex,
                s.gap,
                index === 0 && stops.length > 1 && (map || detail) && styles.addressBorder,
                { borderColor: colors.border },
              ]}
            >
              <Text tone="secondary" style={s.label}>
                {t(`trips.${item.key}`)}
              </Text>
              <Text style={[s.body, detail && s.strong]}>{item.title}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function DriverTripCard({
  trip,
  onView,
}: {
  trip: DriverTrip;
  onView: () => void;
}) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const completed = trip.trip_state === "completed";
  const incomplete =
    trip.trip_state === "cancelled" || trip.trip_state === "no_show";
  const pickupTime = formatTripTime(trip.pickup_at);
  const minutes = estimateTripMinutes(trip);

  const content = (
    <Card style={[s.card, !completed && styles.compactCard]}>
      <View style={s.between}>
        <View style={[s.flex, s.gap]}>
          <Text tone="secondary" style={s.label}>
            {t(
              completed
                ? "trips.tripId"
                : incomplete
                  ? "trips.request"
                  : "trips.scheduledPickup",
              { id: trip.booking_reference },
            )}
          </Text>
          <Text style={completed ? s.amount : s.time}>
            {completed ? trip.booking_reference : pickupTime || trip.booking_reference}
          </Text>
        </View>
        <DriverTripBadge state={trip.trip_state} />
      </View>

      <View style={s.between}>
        <View style={[s.row, s.flex]}>
          <SVG.TripIcon name="car" width={wp("4%")} height={wp("4%")} />
          <Text tone="secondary" style={[s.caption, s.flex]}>
            {trip.vehicle_label || trip.service_name}
          </Text>
        </View>
        {completed && pickupTime ? (
          <Text style={[s.body, s.strong]}>{pickupTime}</Text>
        ) : null}
        {!completed && trip.role === "standby" ? (
          <View
            style={[
              styles.standbyBadge,
              { backgroundColor: colors.surfaceRaised },
            ]}
          >
            <Text style={[s.caption, { color: colors.warning }]}>
              {t("trips.standby")}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[s.divider, { borderColor: colors.border }]} />

      {completed && (
        <View style={styles.metrics}>
          {(
            [
              [
                "duration",
                minutes != null ? `${minutes} min` : t("menuDocuments.notProvided"),
              ],
              ["passenger", t("trips.passengersCount", { count: trip.passengers })],
              ["luggage", t("trips.luggageCount", { count: trip.luggage })],
            ] as const
          ).map(([labelKey, value], index) => (
            <View
              key={labelKey}
              style={[
                styles.metric,
                index > 0 && styles.metricBorder,
                { borderColor: colors.border },
              ]}
            >
              <Text tone="secondary" style={s.label}>
                {labelKey === "duration"
                  ? t("trips.duration")
                  : labelKey === "passenger"
                    ? t("trips.passenger")
                    : t("trips.vehicle")}
              </Text>
              <Text style={[s.caption, s.strong]}>
                {labelKey === "luggage" ? trip.service_name || value : value}
              </Text>
            </View>
          ))}
        </View>
      )}

      <DriverTripRoute trip={trip} map={completed} />

      {!completed && (
        <>
          <View style={[s.divider, { borderColor: colors.border }]} />
          <View style={s.between}>
            <View style={[s.flex, s.gap]}>
              <Text tone="secondary" style={s.label}>
                {incomplete ? t("trips.reason") : trip.booking_reference}
              </Text>
              <Text style={incomplete ? s.caption : [s.body, s.strong]}>
                {incomplete
                  ? t(
                      trip.trip_state === "no_show"
                        ? "trips.riderDidNotArrive"
                        : "trips.cancelledNote",
                    )
                  : trip.service_name}
              </Text>
            </View>
            <Button
              title={t("trips.viewTrip")}
              onPress={onView}
              testID={`view-${trip.booking_id}`}
              style={s.button}
              textStyle={s.buttonText}
            />
          </View>
        </>
      )}
    </Card>
  );

  return completed ? (
    <Pressable
      testID={`view-${trip.booking_id}`}
      onPress={onView}
      accessibilityRole="button"
      accessibilityLabel={t("trips.viewTrip")}
      accessibilityHint={t("trips.tripId", { id: trip.booking_reference })}
    >
      {content}
    </Pressable>
  ) : (
    content
  );
}

const styles = StyleSheet.create({
  compactCard: { gap: hp("1.2%") },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp("1.2%"),
    borderRadius: 999,
    paddingHorizontal: wp("3%"),
    paddingVertical: hp("0.55%"),
  },
  standbyBadge: {
    borderRadius: 999,
    paddingHorizontal: wp("2.4%"),
    paddingVertical: hp("0.35%"),
  },
  metrics: { flexDirection: "row", alignItems: "stretch" },
  metric: { flex: 1, gap: hp("0.5%"), paddingHorizontal: wp("1.5%") },
  metricBorder: { borderLeftWidth: StyleSheet.hairlineWidth },
  route: { gap: hp("1.5%") },
  map: { height: hp("16%"), borderRadius: wp("3%"), overflow: "hidden" },
  addresses: { position: "relative", gap: hp("1.5%") },
  compactAddresses: { gap: hp("1.1%") },
  connector: {
    position: "absolute",
    left: wp("2.5%") - StyleSheet.hairlineWidth / 2,
    top: hp("2%"),
    bottom: hp("2%"),
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  address: { flexDirection: "row", alignItems: "flex-start", gap: wp("3%") },
  marker: {
    width: wp("5%"),
    alignItems: "center",
    paddingTop: hp("0.3%"),
    zIndex: 1,
  },
  addressBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: hp("1.5%"),
  },
});
