import { useRegistrationStore } from '@/store/registrationStore';
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { TRootStack } from "@/interface/navigation.type";
import { useAuthStore } from "@/store/authStore";
import { useDriverOnboardingStore } from "@/store/driverOnboardingStore";
import {
  documentUploaded,
  driverPersonalDocuments,
} from "@/utils/menuDocuments";
import { fSize, hp, wp } from "@/utils/responsive.utils";
import MenuDetailLayout, { DetailCard } from "./MenuDetailLayout";
import DocumentCard, { ServerDocumentCard } from "./DocumentCard";

const kinds = ["license", "government"] as const;

export default function MyDocumentsScreen() {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const navigation = useNavigation<NavigationProp<TRootStack>>();
  const driverProfile = useAuthStore((state) => state.driverProfile);
  const documents = useDriverOnboardingStore((state) => state.documents);
  const draft = useRegistrationStore(state => state.draft);
  const serverDocs = driverPersonalDocuments(driverProfile);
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
            <ServerDocumentCard key={document.key} document={document} />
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
