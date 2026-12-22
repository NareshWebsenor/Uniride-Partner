import React, { useEffect, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Modal, Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import { useAuthStore } from "@/store/authStore";
import { useDriverOnboardingStore } from "@/store/driverOnboardingStore";
import {
  driverVehicleDocuments,
  formatServerVehicleTitle,
  hasMenuVehicle,
  resolveDriverAssetSource,
} from "@/utils/menuDocuments";
import { Ionicons } from "@/utils/fontIcon.utils";
import { fSize, hp, wp } from "@/utils/responsive.utils";
import MenuDetailLayout, { DetailCard } from "./MenuDetailLayout";
import DocumentCard, { ServerDocumentCard } from "./DocumentCard";

export default function VehicleDetailsScreen() {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation();
  const driverProfile = useAuthStore((state) => state.driverProfile);
  const serverVehicle = driverProfile?.vehicle;
  const others = driverProfile?.other_vehicles?.filter(item =>
    !item.vehicle_id || item.vehicle_id !== serverVehicle?.vehicle_id,
  ) ?? [];
  const token = useAuthStore((state) => state.token);
  const vehicle = useDriverOnboardingStore((state) => state.vehicle);
  const vehicleType = useDriverOnboardingStore((state) => state.vehicleType);
  const documents = useDriverOnboardingStore((state) => state.documents);
  const available = hasMenuVehicle(vehicle);
  const vehicleDocs = driverVehicleDocuments(driverProfile);
  const vehicleImageSource = resolveDriverAssetSource(serverVehicle?.image_url, token);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    setImageFailed(false);
  }, [vehicleImageSource?.uri]);

  const serverFieldRows = serverVehicle
    ? ([
        [
          ["brand", serverVehicle.brand],
          ["model", serverVehicle.model],
        ],
        [
          ["category", serverVehicle.category],
          ["year", serverVehicle.year != null ? String(serverVehicle.year) : null],
        ],
        [
          ["color", serverVehicle.color],
          ["registrationNumber", serverVehicle.registration_number],
        ],
        [
          [
            "passengerCapacity",
            serverVehicle.passenger_capacity != null
              ? String(serverVehicle.passenger_capacity)
              : null,
          ],
          [
            "luggageCapacity",
            serverVehicle.luggage_capacity != null
              ? String(serverVehicle.luggage_capacity)
              : null,
          ],
        ],
      ] as const)
    : [];

  return (
    <MenuDetailLayout title={t("menu.vehicle")} testID="vehicle-details-screen">
      {serverVehicle ? (
        <>
          <DetailCard>
            <View style={styles.identity}>
              <View
                style={[styles.icon, { backgroundColor: colors.surfaceRaised }]}
              >
                {vehicleImageSource && !imageFailed ? (
                  <Image
                    source={vehicleImageSource}
                    resizeMode="cover"
                    accessibilityLabel={formatServerVehicleTitle(serverVehicle)}
                    style={styles.vehicleImage}
                    onError={() => setImageFailed(true)}
                  />
                ) : (
                  <Ionicons
                    name={
                      serverVehicle.category?.toLowerCase().includes("bike")
                        ? "bicycle-outline"
                        : "car-outline"
                    }
                    size={wp("6%")}
                    color={colors.textPrimary}
                  />
                )}
              </View>
              <View style={styles.copy}>
                <Text style={styles.vehicleName}>
                  {formatServerVehicleTitle(serverVehicle) || t("menuDocuments.notProvided")}
                </Text>
                {serverVehicle.registration_number ? (
                  <Text style={styles.value}>{serverVehicle.registration_number}</Text>
                ) : null}
                <Text style={[styles.caption, { color: colors.primary }]}>
                  {[serverVehicle.code, t("menuDocuments.yourRegisteredVehicle")]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
            </View>
          </DetailCard>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t("menuDocuments.vehicleInformation")}
            </Text>
            <DetailCard>
              <View style={styles.rowsContainer}>
                {serverFieldRows.map((pair, index) => (
                  <View
                    key={pair[0][0]}
                    style={[
                      styles.pairRow,
                      index < serverFieldRows.length - 1 && [
                        styles.rowBorder,
                        { borderColor: colors.border },
                      ],
                    ]}
                  >
                    {pair.map(([key, value]) => (
                      <View key={key} style={styles.pairCell}>
                        <Text tone="secondary" style={styles.caption}>
                          {t(`menuDocuments.${key}`)}
                        </Text>
                        <Text style={styles.fieldValue}>
                          {value || t("menuDocuments.notProvided")}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </DetailCard>
          </View>
          {vehicleDocs.length > 0 ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {t("menuDocuments.vehicleDocuments")}
              </Text>
              {vehicleDocs.map((document) => (
                <ServerDocumentCard key={document.key} document={document} />
              ))}
            </View>
          ) : null}
          <View style={styles.notes}>
            <Text tone="secondary" style={styles.note}>
              {t("driverOnboarding.upload.limit")}
            </Text>
            <Text tone="secondary" style={styles.note}>
              {t("menuDocuments.verificationNote")}
            </Text>
          </View>
        </>
      ) : others.length ? null : available ? (
        <>
          <DetailCard>
            <View style={styles.identity}>
              <View
                style={[styles.icon, { backgroundColor: colors.surfaceRaised }]}
              >
                <Ionicons
                  name={
                    vehicleType === "bike" ? "bicycle-outline" : "car-outline"
                  }
                  size={wp("5.5%")}
                  color={colors.textPrimary}
                />
              </View>
              <View style={styles.copy}>
                <Text
                  style={styles.vehicleName}
                >{`${vehicle.make} ${vehicle.model}`}</Text>
                {documents.rc.number ? (
                  <Text style={styles.value}>{documents.rc.number}</Text>
                ) : null}
                <Text style={[styles.caption, { color: colors.primary }]}>
                  {t("menuDocuments.yourVehicle")}
                </Text>
              </View>
            </View>
          </DetailCard>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t("menuDocuments.vehicleInformation")}
            </Text>
            <DetailCard>
              <View style={styles.grid}>
                {(["make", "model", "variant", "year"] as const).map((key) => (
                  <View key={key} style={styles.field}>
                    <Text tone="secondary" style={styles.caption}>
                      {t(`menuDocuments.${key}`)}
                    </Text>
                    <Text style={styles.value}>
                      {vehicle[key] || t("menuDocuments.notProvided")}
                    </Text>
                  </View>
                ))}
                <View style={styles.field}>
                  <Text tone="secondary" style={styles.caption}>
                    {t("menuDocuments.vehicleType")}
                  </Text>
                  <Text style={styles.value}>
                    {vehicleType
                      ? t(`menuDocuments.${vehicleType}`)
                      : t("menuDocuments.notProvided")}
                  </Text>
                </View>
              </View>
            </DetailCard>
          </View>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t("menuDocuments.vehicleDocuments")}
            </Text>
            {(["rc", "insurance", "pollution"] as const).map((kind) => (
              <DocumentCard key={kind} kind={kind} document={documents[kind]} />
            ))}
          </View>
          <Text tone="secondary" style={styles.note}>
            {t("driverOnboarding.upload.limit")}
          </Text>
        </>
      ) : (
        <Modal
          visible
          onClose={() => navigation.goBack()}
          title={t("menu.vehicle")}
        >
          <Text>{t("menuDocuments.addVehicleFirst")}</Text>
        </Modal>
      )}
      {others.map((item, index) => (
        <DetailCard key={item.vehicle_id ?? item.registration_number ?? index}>
          <View style={styles.copy}>
            <Text tone="secondary" style={styles.caption}>{t('menuProfile.otherVehicle')}</Text>
            <Text style={styles.vehicleName}>{formatServerVehicleTitle(item)}</Text>
            {item.registration_number && item.registration_number !== formatServerVehicleTitle(item)
              ? <Text style={styles.value}>{item.registration_number}</Text> : null}
            {item.insurance?.expires_on ? (
              <Text style={styles.caption}>{t('menuProfile.insuranceExpiry', { value: item.insurance.expires_on })}</Text>
            ) : null}
          </View>
        </DetailCard>
      ))}
    </MenuDetailLayout>
  );
}

const styles = StyleSheet.create({
  identity: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: wp("3%"),
    paddingVertical: hp("1%"),
  },
  icon: {
    width: wp("14%"),
    height: wp("14%"),
    borderRadius: wp("2%"),
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  vehicleImage: { width: "100%", height: "100%" },
  copy: { flex: 1, gap: hp("0.7%") },
  vehicleName: { fontSize: fSize(2.0), fontWeight: "700" },
  value: { fontSize: fSize(1.6) },
  fieldValue: { fontSize: fSize(1.65), fontWeight: "600" },
  caption: { fontSize: fSize(1.3) },
  section: { gap: hp("1.2%") },
  sectionTitle: { fontSize: fSize(1.75), fontWeight: "600" },
  rowsContainer: { gap: hp("1%"), paddingVertical: hp("0.4%") },
  pairRow: {
    flexDirection: "row",
    gap: wp("4%"),
    paddingBottom: hp("1%"),
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth },
  pairCell: { flex: 1, gap: hp("0.35%") },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: wp("4%"),
    paddingVertical: hp("0.5%"),
  },
  field: { width: "46%", gap: hp("0.4%") },
  notes: { gap: hp("0.4%"), paddingVertical: hp("0.5%") },
  note: { textAlign: "center", fontSize: fSize(1.3) },
});
