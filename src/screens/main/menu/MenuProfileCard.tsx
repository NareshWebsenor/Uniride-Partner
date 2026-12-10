import { canDriverGoOnline, hasDriverSession } from '@/utils/driverAccess';
import { useRegistrationStore } from '@/store/registrationStore';
import React, { useEffect, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { Card, IconButton, Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { TRootStack } from "@/interface/navigation.type";
import { useAuthStore } from "@/store/authStore";
import { resolveDriverAssetSource } from "@/utils/menuDocuments";
import { Ionicons } from "@/utils/fontIcon.utils";
import { fSize, hp, wp } from "@/utils/responsive.utils";

export default function MenuProfileCard() {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const driverProfile = useAuthStore((state) => state.driverProfile);
  const driverUser = useAuthStore((state) => state.driverUser);
  const token = useAuthStore((state) => state.token);
  const draft = useRegistrationStore(state => state.draft);
  const verified = canDriverGoOnline();
  const canEdit = hasDriverSession() && Boolean(driverProfile);
  const photoSource = resolveDriverAssetSource(driverProfile?.photo?.url, token);
  const [photoFailed, setPhotoFailed] = useState(false);
  useEffect(() => {
    setPhotoFailed(false);
  }, [photoSource?.uri]);
  const displayName =
    driverProfile?.name?.trim() || driverUser?.name?.trim() || draft?.summary?.name || t("menu.demoName");
  const displayEmail = driverProfile?.email || driverUser?.email || draft?.email;
  const subMeta = [driverProfile?.code, driverProfile?.phone].filter(Boolean).join(" · ");
  return (
    <Card style={[styles.card, { shadowColor: colors.shadow }]}>
      <View
        style={[styles.avatar, { backgroundColor: colors.tabActiveBackground }]}
      >
        {photoSource && !photoFailed ? (
          <Image
            source={photoSource}
            resizeMode="cover"
            accessibilityLabel={displayName}
            style={styles.avatarImage}
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <Ionicons name="person" size={wp("10%")} color={colors.primary} />
        )}
      </View>
      <View style={styles.details}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{displayName}</Text>
          {verified ? <Ionicons
            name="checkmark-circle"
            size={wp("4%")}
            color={colors.primary}
            accessibilityLabel={t("profile.verified")}
          /> : <Text style={{ color: colors.warning }}>{t("menuDocuments.pending")}</Text>}
        </View>
        {displayEmail ? (
          <Text tone="secondary" style={styles.ratingText}>
            {displayEmail}
          </Text>
        ) : (
          <View
            style={styles.rating}
            accessibilityLabel={t("menu.rating", { rating: "4.92" })}
            accessible
          >
            <Ionicons name="star" size={wp("3.5%")} color={colors.warning} />
            <Text style={styles.ratingText}>{t("menu.demoRating")}</Text>
          </View>
        )}
        {subMeta ? (
          <Text tone="secondary" style={styles.metaText}>
            {subMeta}
          </Text>
        ) : null}
      </View>
      {canEdit ? (
        <IconButton
          testID="edit-profile-button"
          accessibilityLabel={t("menuProfile.editProfile")}
          onPress={() => navigation.navigate("EditProfileScreen")}
          style={{ backgroundColor: colors.surfaceRaised }}
          icon={
            <Ionicons
              name="create-outline"
              size={wp("5%")}
              color={colors.primary}
            />
          }
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp("4%"),
    padding: wp("3%"),
    borderWidth: 0,
    borderRadius: wp("4%"),
    shadowOffset: { width: 0, height: hp("0.2%") },
    shadowOpacity: 0.08,
    shadowRadius: wp("1%"),
    elevation: 2,
  },
  avatar: {
    width: wp("16.5%"),
    height: wp("16.5%"),
    borderRadius: 999,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  details: { flex: 1, gap: hp("0.5%") },
  nameRow: { flexDirection: "row", alignItems: "center", gap: wp("1.2%") },
  name: { fontSize: fSize(2.2), fontWeight: "600", flexShrink: 1 },
  rating: { flexDirection: "row", alignItems: "center", gap: wp("1%") },
  ratingText: { fontSize: fSize(1.8) },
  metaText: { fontSize: fSize(1.5) },
});
