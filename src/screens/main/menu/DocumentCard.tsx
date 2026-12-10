import React from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { Button, Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type {
  DocumentDraft,
  DocumentKind,
} from "@/interface/driverOnboarding.type";
import type { TRootStack } from "@/interface/navigation.type";
import {
  documentEditRoutes,
  documentStatus,
  formatDocumentDate,
  type ServerMenuDocument,
} from "@/utils/menuDocuments";
import { Ionicons } from "@/utils/fontIcon.utils";
import { fSize, hp, wp } from "@/utils/responsive.utils";
import { DetailCard } from "./MenuDetailLayout";

export function ServerDocumentCard({
  document,
}: {
  document: ServerMenuDocument;
}) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const normalizedKey = document.key.toLowerCase();
  const title =
    normalizedKey === "license"
      ? t("menuDocuments.license")
      : normalizedKey === "rc" || normalizedKey === "registration_certificate"
        ? t("menuDocuments.rc")
        : normalizedKey === "insurance" || normalizedKey === "vehicle_insurance"
          ? t("menuDocuments.insurance")
          : normalizedKey === "pollution" || normalizedKey === "puc"
            ? t("menuDocuments.pollution")
            : document.label || document.key;

  const hasFile = Boolean(document.file?.url);
  const badge =
    document.expiryStatus === "valid"
      ? { label: t("profile.verified"), text: colors.success, bg: colors.successSurface }
      : document.expiryStatus === "expiring"
        ? { label: t("menuDocuments.expiring"), text: colors.gold, bg: colors.yellowS1 }
        : document.expiryStatus === "expired"
          ? { label: t("menuDocuments.expired"), text: colors.error, bg: colors.errorSurface }
          : hasFile
            ? { label: t("menuDocuments.uploaded"), text: colors.primary, bg: colors.tabActiveBackground }
            : { label: t("menuDocuments.notUploaded"), text: colors.error, bg: colors.errorSurface };

  const subtitle = document.validUntil
    ? t("menuDocuments.validUntil", { date: formatDocumentDate(document.validUntil) })
    : document.number
      ? document.number
      : document.provider
        ? document.provider
        : !hasFile
          ? t("menuDocuments.notUploaded")
          : "";

  const viewerKind =
    normalizedKey === "license"
      ? "license"
      : normalizedKey === "rc" || normalizedKey === "registration_certificate"
        ? "rc"
        : normalizedKey === "insurance" || normalizedKey === "vehicle_insurance"
          ? "insurance"
          : normalizedKey === "pollution" || normalizedKey === "puc"
            ? "pollution"
            : "government";

  return (
    <DetailCard>
      <View style={styles.serverRow}>
        <Ionicons
          name="document-text-outline"
          size={wp("5.4%")}
          color={colors.textPrimary}
        />
        <View style={styles.copy}>
          <Text style={styles.serverTitle}>{title}</Text>
          {subtitle ? (
            <Text style={styles.caption} tone="secondary">
              {subtitle}
            </Text>
          ) : null}
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.status, { color: badge.text }]}>
              {badge.label}
            </Text>
          </View>
        </View>
        {hasFile ? (
          <Button
            title={t("menuDocuments.view")}
            variant="outline"
            testID={`view-server-${document.key}`}
            style={[
              styles.serverViewButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            textStyle={[styles.buttonText, { color: colors.textPrimary }]}
            onPress={() =>
              navigation.navigate("DocumentViewerScreen", {
                kind: viewerKind,
                documentKey: document.key,
              })
            }
          />
        ) : null}
      </View>
    </DetailCard>
  );
}

export default function DocumentCard({
  kind,
  document,
}: {
  kind: DocumentKind;
  document: DocumentDraft;
}) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const status = documentStatus(kind, document);
  const hasFile = Boolean(document.front || document.back);
  const needsUpdate = status === "expired" || status === "expiring";
  const statusColor =
    status === "uploaded"
      ? colors.warning
      : status === "expiring"
      ? colors.warning
      : colors.error;
  return (
    <DetailCard>
      <View style={styles.row}>
        <Ionicons
          name="document-text-outline"
          size={wp("5.4%")}
          color={colors.textPrimary}
        />
        <View style={styles.copy}>
          <Text style={styles.title}>{t(`menuDocuments.${kind}`)}</Text>
          {document.validUntil ? (
            <Text style={styles.caption} tone="secondary">
              {t("menuDocuments.validUntil", { date: document.validUntil })}
            </Text>
          ) : null}
          <View
            style={[styles.badge, { backgroundColor: colors.surfaceRaised }]}
          >
            <Text style={[styles.status, { color: statusColor }]}>
              {t(status === "uploaded" ? "menuDocuments.pending" : `menuDocuments.${status}`)}
            </Text>
          </View>
          {status === "uploaded" ? (
            <Text style={styles.caption} tone="secondary">
              {t("menuDocuments.pendingVerification")}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          {hasFile ? (
            <Button
              title={t("menuDocuments.view")}
              variant="outline"
              testID={`view-${kind}`}
              style={styles.button}
              textStyle={styles.buttonText}
              onPress={() =>
                navigation.navigate("DocumentViewerScreen", { kind })
              }
            />
          ) : null}
          {!hasFile || needsUpdate ? (
            <Button
              title={t(
                hasFile ? "menuDocuments.update" : "menuDocuments.upload"
              )}
              testID={`upload-${kind}`}
              style={styles.button}
              textStyle={styles.buttonText}
              onPress={() => navigation.navigate(documentEditRoutes[kind])}
            />
          ) : null}
        </View>
      </View>
    </DetailCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: wp("3%"),
    paddingVertical: hp("1%"),
  },
  serverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp("3.2%"),
    paddingVertical: hp("0.8%"),
  },
  copy: { flex: 1, gap: hp("0.6%") },
  title: { fontSize: fSize(1.7), fontWeight: "500" },
  serverTitle: { fontSize: fSize(1.85), fontWeight: "600" },
  caption: { fontSize: fSize(1.4) },
  badge: {
    alignSelf: "flex-start",
    borderRadius: wp("1.5%"),
    paddingHorizontal: wp("2.5%"),
    paddingVertical: hp("0.4%"),
    marginTop: hp("0.2%"),
  },
  status: { fontSize: fSize(1.3), fontWeight: "500" },
  actions: { gap: hp("0.5%"), maxWidth: "32%" },
  button: {
    minHeight: 48,
    paddingHorizontal: wp("3%"),
    borderRadius: wp("1.8%"),
  },
  serverViewButton: {
    minHeight: 48,
    minWidth: wp("22%"),
    paddingHorizontal: wp("4%"),
    borderRadius: wp("2.2%"),
  },
  buttonText: { fontSize: fSize(1.45), fontWeight: "500" },
});
