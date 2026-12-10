import React, { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Skeleton from "react-native-reanimated-skeleton";
import type { ICustomViewStyle } from "react-native-reanimated-skeleton/lib/typescript/constants";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import { hp, wp } from "@/utils/responsive.utils";
import { buildStopBone, TripSkeletonCard } from "./TripsSkeleton";

function buildSummaryCardLayout(): ICustomViewStyle[] {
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
              width: wp("30%"),
              height: hp("1.4%"),
              borderRadius: wp("1.5%"),
            },
            {
              width: wp("22%"),
              height: hp("3.2%"),
              borderRadius: 999,
            },
          ],
        },
        {
          gap: hp("0.7%"),
          children: [
            {
              width: wp("44%"),
              height: hp("1.8%"),
              borderRadius: wp("1.5%"),
            },
            {
              width: wp("32%"),
              height: hp("3.2%"),
              borderRadius: wp("2%"),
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
      ],
    },
  ];
}

function buildRouteCardLayout(): ICustomViewStyle[] {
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
              width: wp("32%"),
              height: hp("2%"),
              borderRadius: wp("1.5%"),
            },
            {
              width: wp("16%"),
              height: hp("1.6%"),
              borderRadius: wp("1.5%"),
            },
          ],
        },
        {
          width: "100%",
          height: hp("16%"),
          borderRadius: wp("3%"),
        },
        buildStopBone(wp("16%"), wp("56%")),
        {
          width: "100%",
          height: StyleSheet.hairlineWidth,
          borderRadius: 0,
        },
        buildStopBone(wp("18%"), wp("50%")),
      ],
    },
  ];
}

function buildPassengerCardLayout(): ICustomViewStyle[] {
  const actionSize = Math.max(48, wp("11%"));
  return [
    {
      gap: hp("1.5%"),
      children: [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              gap: hp("0.6%"),
              children: [
                {
                  width: wp("20%"),
                  height: hp("1.3%"),
                  borderRadius: wp("1.5%"),
                },
                {
                  width: wp("36%"),
                  height: hp("1.9%"),
                  borderRadius: wp("1.5%"),
                },
              ],
            },
            {
              flexDirection: "row",
              alignItems: "center",
              gap: wp("2%"),
              children: [
                {
                  width: actionSize,
                  height: actionSize,
                  borderRadius: 999,
                },
                {
                  width: actionSize,
                  height: actionSize,
                  borderRadius: 999,
                },
              ],
            },
          ],
        },
        {
          width: wp("64%"),
          height: hp("1.5%"),
          borderRadius: wp("1.5%"),
        },
      ],
    },
  ];
}

function buildDetailsCardLayout(): ICustomViewStyle[] {
  return [
    {
      gap: hp("1.6%"),
      children: [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              width: wp("38%"),
              height: hp("2%"),
              borderRadius: wp("1.5%"),
            },
            {
              width: wp("22%"),
              height: hp("1.6%"),
              borderRadius: wp("1.5%"),
            },
          ],
        },
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              width: wp("22%"),
              height: hp("1.7%"),
              borderRadius: wp("1.5%"),
            },
            {
              width: wp("34%"),
              height: hp("1.7%"),
              borderRadius: wp("1.5%"),
            },
          ],
        },
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          children: [
            {
              width: wp("24%"),
              height: hp("1.7%"),
              borderRadius: wp("1.5%"),
            },
            {
              width: wp("18%"),
              height: hp("1.7%"),
              borderRadius: wp("1.5%"),
            },
          ],
        },
      ],
    },
  ];
}

function buildButtonBoneLayout(): ICustomViewStyle[] {
  return [
    {
      width: "100%",
      height: Math.max(48, hp("6%")),
      borderRadius: 999,
    },
  ];
}

function buildFooterLayout(): ICustomViewStyle[] {
  return [
    {
      gap: hp("1%"),
      alignItems: "center",
      children: [
        {
          width: "100%",
          height: Math.max(48, hp("6%")),
          borderRadius: 999,
        },
        {
          width: wp("56%"),
          height: hp("1.5%"),
          borderRadius: wp("1.5%"),
        },
      ],
    },
  ];
}

export default function TripDetailsSkeleton() {
  const { t } = useAppTranslation();
  const colors = useThemeColor();

  const summaryLayout = useMemo(() => buildSummaryCardLayout(), []);
  const routeLayout = useMemo(() => buildRouteCardLayout(), []);
  const passengerLayout = useMemo(() => buildPassengerCardLayout(), []);
  const detailsLayout = useMemo(() => buildDetailsCardLayout(), []);
  const cancelLayout = useMemo(() => buildButtonBoneLayout(), []);
  const footerLayout = useMemo(() => buildFooterLayout(), []);

  return (
    <>
      <ScrollView
        style={{ backgroundColor: colors.surfaceRaised }}
        contentContainerStyle={styles.content}
        testID="trip-details-skeleton"
        accessibilityLabel={t("trips.loadingTrips")}
        showsVerticalScrollIndicator={false}
      >
        <TripSkeletonCard layout={summaryLayout} />
        <TripSkeletonCard layout={routeLayout} />
        <TripSkeletonCard layout={passengerLayout} />
        <TripSkeletonCard layout={detailsLayout} />
        <Skeleton
          isLoading
          boneColor={colors.border}
          highlightColor={colors.surface}
          animationType="shiver"
          animationDirection="horizontalRight"
          layout={cancelLayout}
        />
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: colors.surface }]}>
        <Skeleton
          isLoading
          boneColor={colors.surfaceRaised}
          highlightColor={colors.tabActiveBackground}
          animationType="shiver"
          animationDirection="horizontalRight"
          layout={footerLayout}
        />
      </View>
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
  footer: {
    paddingHorizontal: wp("4.5%"),
    paddingVertical: hp("1.5%"),
  },
});
