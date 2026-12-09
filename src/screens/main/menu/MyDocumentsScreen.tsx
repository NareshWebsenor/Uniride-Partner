import { useRegistrationStore } from '@/store/registrationStore';
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { Button, Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { TRootStack } from "@/interface/navigation.type";
import { useAuthStore } from "@/store/authStore";
import { useDriverOnboardingStore } from "@/store/driverOnboardingStore";
import {
  documentUploaded,
  driverProfileDocuments,
  type ServerMenuDocument,
} from "@/utils/menuDocuments";
import { Ionicons } from "@/utils/fontIcon.utils";
import { fSize, hp, wp } from "@/utils/responsive.utils";
import MenuDetailLayout, { DetailCard } from "./MenuDetailLayout";
import DocumentCard from "./DocumentCard";

const kinds = ["license", "government"] as const;

function ServerDocumentRow({ document }: { document: ServerMenuDocument }) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const title =
    document.key === "license"
      ? t("menuDocuments.license")
      : document.label || document.key;
  const hasFile = Boolean(document.file?.url);
  const statusKey =
    document.expiryStatus === "valid"
      ? "valid"
      : document.expiryStatus === "expiring"
        ? "expiring"
        : document.expiryStatus === "expired"
          ? "expired"
          : hasFile
            ? "uploaded"
            : "notUploaded";
  const statusColor =
    statusKey === "valid"
      ? colors.success
      : statusKey === "expiring"
        ? colors.warning
        : statusKey === "expired"
          ? colors.error
          : statusKey === "uploaded"
            ? colors.primary
            : colors.textSecondary;
  const viewerKind = document.key === "license" ? "license" : "government";

  return (
    <DetailCard>
      <View style={styles.serverRow}>
        <Ionicons
          name="document-text-outline"
          size={wp("5.4%")}
          color={colors.textPrimary}
        />
        <View style={styles.serverCopy}>
          <Text style={styles.progressLabel}>{title}</Text>
          {document.number ? (
            <Text style={styles.caption} tone="secondary">
              {`${t("menuDocuments.documentNumber")}: ${document.number}`}
            </Text>
          ) : null}
          {document.authority ? (
            <Text style={styles.caption} tone="secondary">
              {`${t("menuDocuments.authority")}: ${document.authority}`}
            </Text>
          ) : null}
          {document.validUntil ? (
            <Text style={styles.caption} tone="secondary">
              {t("menuDocuments.validUntil", { date: document.validUntil })}
            </Text>
          ) : null}
          <View
            style={[styles.badge, { backgroundColor: colors.surfaceRaised }]}
          >
            <Text style={[styles.statusText, { color: statusColor }]}>
              {t(`menuDocuments.${statusKey}`)}
            </Text>
          </View>
        </View>
        {hasFile ? (
          <Button
            title={t("menuDocuments.view")}
            variant="outline"
            testID={`view-server-${document.key}`}
            style={styles.viewButton}
            textStyle={styles.viewButtonText}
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

export default function MyDocumentsScreen() {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const driverProfile = useAuthStore((state) => state.driverProfile);
  const documents = useDriverOnboardingStore((state) => state.documents);
  const draft = useRegistrationStore(state => state.draft);
  const serverDocs = driverProfileDocuments(driverProfile);
  const hasServerDocs = serverDocs.length > 0;
  const pending = !hasServerDocs && (draft?.status === 'pending_review' || draft?.status === 'activation_pending');
  const submitted = draft?.summary?.documents ?? [];
  const total = hasServerDocs
    ? serverDocs.length
    : pending
      ? submitted.length
      : kinds.length;
  const count = hasServerDocs
    ? serverDocs.filter((doc) => Boolean(doc.file?.url)).length
    : pending
      ? submitted.filter(doc => doc.uploaded).length
      : kinds.filter(kind => documentUploaded(kind, documents[kind])).length;
  return (
    <MenuDetailLayout
      title={t("menu.documents")}
      testID="my-documents-screen"
      footer={
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate("HelpSupportScreen")}
          style={styles.support}
        >
          <Text style={styles.caption}>{t("menuDocuments.needHelp")}</Text>
          <Text style={[styles.caption, { color: colors.primary }]}>
            {t("menuDocuments.contactSupport")}
          </Text>
        </Pressable>
      }
    >
      <Text tone="secondary" style={styles.caption}>
        {t("menuDocuments.description")}
      </Text>
      <DetailCard>
        <Text style={styles.progressLabel}>
          {t("menuDocuments.progress", { count, total })}
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: count }}
          accessibilityLabel={t("menuDocuments.progress", {
            count,
            total,
          })}
          style={[styles.track, { backgroundColor: colors.surfaceRaised }]}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${(total ? count / total : 0) * 100}%`,
                backgroundColor: colors.success,
              },
            ]}
          />
        </View>
      </DetailCard>
      <View style={styles.documents}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t("menuDocuments.yourDocuments")}
        </Text>
        {hasServerDocs ? (
          serverDocs.map((document) => (
            <ServerDocumentRow key={document.key} document={document} />
          ))
        ) : pending ? <>
          <Text tone="secondary">{t("menuDocuments.pendingVerification")}</Text>
          {submitted.map(document => <DetailCard key={document.key}>
            <Text style={styles.progressLabel}>{document.label}</Text>
            <Text style={{ color: document.uploaded ? colors.warning : colors.textSecondary }}>
              {t(document.uploaded ? "menuDocuments.pending" : "menuDocuments.notUploaded")}
            </Text>
          </DetailCard>)}
        </> : kinds.map((kind) => (
          <DocumentCard key={kind} kind={kind} document={documents[kind]} />
        ))}
      </View>
    </MenuDetailLayout>
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: fSize(1.5) },
  progressLabel: {
    fontSize: fSize(1.7),
    fontWeight: "500",
    paddingVertical: hp("0.7%"),
  },
  track: {
    height: hp("0.7%"),
    borderRadius: 999,
    overflow: "hidden",
    marginBottom: hp("1%"),
  },
  fill: { height: "100%", borderRadius: 999 },
  documents: { gap: hp("1.2%") },
  serverRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: wp("3%"),
    paddingVertical: hp("0.8%"),
  },
  serverCopy: { flex: 1, gap: hp("0.5%") },
  badge: {
    alignSelf: "flex-start",
    borderRadius: wp("1%"),
    paddingHorizontal: wp("2%"),
    paddingVertical: hp("0.35%"),
  },
  statusText: { fontSize: fSize(1.25) },
  viewButton: {
    minHeight: 48,
    paddingHorizontal: wp("3%"),
    borderRadius: wp("1.8%"),
  },
  viewButtonText: { fontSize: fSize(1.4), fontWeight: "500" },
  sectionTitle: {
    fontSize: fSize(1.7),
    fontWeight: "600",
    marginBottom: hp("0.3%"),
  },
  support: {
    minHeight: 48,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: wp("1%"),
  },
});
