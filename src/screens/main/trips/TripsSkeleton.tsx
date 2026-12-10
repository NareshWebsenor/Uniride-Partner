import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Skeleton from "react-native-reanimated-skeleton";
import type { ICustomViewStyle } from "react-native-reanimated-skeleton/lib/typescript/constants";
import { Card } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import type { TripTab } from "@/interface/trip.type";
import { hp, wp } from "@/utils/responsive.utils";
import { useThemeColor } from "@/hooks/useThemeColor";
import { tripStyles as s } from "./trip.styles";

const SKELETON_CARD_COUNT = 2;

export function buildStopBone(
  labelWidth: number,
  titleWidth: number,
): ICustomViewStyle {
  return {
    flexDirection: "row",
    alignItems: "center",
    gap: wp("3%"),
    children: [
      {
        width: wp("4.5%"),
        height: wp("4.5%"),
        borderRadius: 999,
      },
      {
        gap: hp("0.6%"),
        children: [
          {
            width: labelWidth,
            height: hp("1.3%"),
            borderRadius: wp("1.5%"),
          },
          {
            width: titleWidth,
            height: hp("1.8%"),
            borderRadius: wp("1.5%"),
          },
        ],
      },
    ],
  };
}

function buildMetricBone(): ICustomViewStyle {
  return {
    flex: 1,
    gap: hp("0.6%"),
    paddingHorizontal: wp("1.5%"),
    children: [
      {
        width: wp("15%"),
        height: hp("1.3%"),
        borderRadius: wp("1.5%"),
      },
      {
        width: wp("20%"),
        height: hp("1.7%"),
        borderRadius: wp("1.5%"),
      },
    ],
  };
}

function buildCompactCardLayout(): ICustomViewStyle[] {
  return [
    {
      gap: hp("1.2%"),
      children: [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              gap: hp("0.7%"),
              children: [
                {
                  width: wp("28%"),
                  height: hp("1.4%"),
                  borderRadius: wp("1.5%"),
                },
                {
                  width: wp("34%"),
                  height: hp("2.6%"),
                  borderRadius: wp("2%"),
                },
              ],
            },
            {
              width: wp("22%"),
              height: hp("3.2%"),
              borderRadius: 999,
            },
          ],
        },
        {
          flexDirection: "row",
          alignItems: "center",
          gap: wp("2%"),
          children: [
            {
              width: wp("4%"),
              height: wp("4%"),
              borderRadius: 999,
            },
            {
              width: wp("48%"),
              height: hp("1.6%"),
              borderRadius: wp("1.5%"),
            },
          ],
        },
        {
          width: "100%",
          height: StyleSheet.hairlineWidth,
          borderRadius: 0,
        },
        buildStopBone(wp("16%"), wp("56%")),
        buildStopBone(wp("18%"), wp("50%")),
        {
          width: "100%",
          height: StyleSheet.hairlineWidth,
          borderRadius: 0,
        },
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              gap: hp("0.6%"),
              children: [
                {
                  width: wp("22%"),
                  height: hp("1.3%"),
                  borderRadius: wp("1.5%"),
                },
                {
                  width: wp("36%"),
                  height: hp("1.8%"),
                  borderRadius: wp("1.5%"),
                },
              ],
            },
            {
              width: wp("28%"),
              height: Math.max(48, hp("5%")),
              borderRadius: 999,
            },
          ],
        },
      ],
    },
  ];
}

function buildCompletedCardLayout(): ICustomViewStyle[] {
  return [
    {
      gap: hp("1.8%"),
      children: [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              gap: hp("0.7%"),
              children: [
                {
                  width: wp("24%"),
                  height: hp("1.4%"),
                  borderRadius: wp("1.5%"),
                },
                {
                  width: wp("38%"),
                  height: hp("2.9%"),
                  borderRadius: wp("2%"),
                },
              ],
            },
            {
              width: wp("24%"),
              height: hp("3.2%"),
              borderRadius: 999,
            },
          ],
        },
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              flexDirection: "row",
              alignItems: "center",
              gap: wp("2%"),
              children: [
                {
                  width: wp("4%"),
                  height: wp("4%"),
                  borderRadius: 999,
                },
                {
                  width: wp("42%"),
                  height: hp("1.6%"),
                  borderRadius: wp("1.5%"),
                },
              ],
            },
            {
              width: wp("18%"),
              height: hp("1.8%"),
              borderRadius: wp("1.5%"),
            },
          ],
        },
        {
          width: "100%",
          height: StyleSheet.hairlineWidth,
          borderRadius: 0,
        },
        {
          flexDirection: "row",
          alignItems: "stretch",
          children: [buildMetricBone(), buildMetricBone(), buildMetricBone()],
        },
        {
          width: "100%",
          height: hp("16%"),
          borderRadius: wp("3%"),
        },
        buildStopBone(wp("16%"), wp("56%")),
        buildStopBone(wp("18%"), wp("50%")),
      ],
    },
  ];
}

function buildSectionHeaderLayout(): ICustomViewStyle[] {
  return [
    {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingBottom: hp("1.8%"),
      children: [
        {
          width: wp("40%"),
          height: hp("2%"),
          borderRadius: wp("1.5%"),
        },
        {
          width: wp("20%"),
          height: hp("1.7%"),
          borderRadius: wp("1.5%"),
        },
      ],
    },
  ];
}

export function TripSkeletonCard({
  layout,
  compact = false,
}: {
  layout: ICustomViewStyle[];
  compact?: boolean;
}) {
  const colors = useThemeColor();
  return (
    <Card style={[s.card, compact && styles.compactCard]}>
      <Skeleton
        isLoading
        boneColor={colors.surfaceRaised}
        highlightColor={colors.tabActiveBackground}
        animationType="shiver"
        animationDirection="horizontalRight"
        layout={layout}
      />
    </Card>
  );
}

export default function TripsSkeleton({ tab }: { tab: TripTab }) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const completed = tab === "completed";

  const cardLayout = useMemo(
    () => (completed ? buildCompletedCardLayout() : buildCompactCardLayout()),
    [completed],
  );
  const headerLayout = useMemo(() => buildSectionHeaderLayout(), []);

  return (
    <View
      testID="trips-skeleton"
      accessibilityLabel={t("trips.loadingTrips")}
      style={styles.container}
    >
      {!completed ? (
        <Skeleton
          isLoading
          boneColor={colors.border}
          highlightColor={colors.surface}
          animationType="shiver"
          animationDirection="horizontalRight"
          layout={headerLayout}
        />
      ) : null}
      <View style={styles.cards}>
        {Array.from({ length: SKELETON_CARD_COUNT }).map((_, index) => (
          <TripSkeletonCard
            key={`trip-skeleton-${tab}-${index}`}
            layout={cardLayout}
            compact={!completed}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  cards: {
    gap: hp("1.8%"),
  },
  compactCard: {
    gap: hp("1.2%"),
  },
});
