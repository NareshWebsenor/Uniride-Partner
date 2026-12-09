import React, { useEffect, useState } from "react";
import { Image, Linking, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Alert, Button, Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemeColor } from "@/hooks/useThemeColor";
import type { LocalUpload } from "@/interface/driverOnboarding.type";
import type { TRootStack } from "@/interface/navigation.type";
import { useAuthStore } from "@/store/authStore";
import { useDriverOnboardingStore } from "@/store/driverOnboardingStore";
import {
  documentEditRoutes,
  findServerDocument,
  resolveDriverAssetSource,
} from "@/utils/menuDocuments";
import { Ionicons } from "@/utils/fontIcon.utils";
import { logger } from "@/utils/logger";
import { fSize, hp, wp } from "@/utils/responsive.utils";
import MenuDetailLayout, { DetailCard } from "./MenuDetailLayout";

function FilePreview({ file, label }: { file: LocalUpload; label: string }) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  const image = file.mime.startsWith("image/");
  const open = async () => {
    if (opening) return;
    setOpening(true);
    setFailed(false);
    try {
      // Only local picker results are opened. Never forward arbitrary URL schemes.
      if (!/^(file|content):\/\//.test(file.uri))
        throw new Error("unsupported-local-uri");
      await Linking.openURL(file.uri);
    } catch {
      setFailed(true);
      logger.warn("menu.document_open_failed", { scope: "local" });
    } finally {
      setOpening(false);
    }
  };
  return (
    <DetailCard>
      <Text style={styles.label}>{label}</Text>
      {image && !failed ? (
        <Image
          source={{ uri: file.uri }}
          resizeMode="contain"
          accessibilityLabel={label}
          style={[styles.image, { backgroundColor: colors.surfaceRaised }]}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={styles.file}>
          <Ionicons
            name="document-text-outline"
            size={wp("10%")}
            color={colors.textSecondary}
          />
          <Text style={styles.filename}>{file.name}</Text>
        </View>
      )}
      {!image ? (
        <Button
          title={t("menuDocuments.openFile")}
          variant="outline"
          onPress={open}
          loading={opening}
        />
      ) : null}
      {failed ? (
        <Alert tone="error" message={t("menuDocuments.previewError")} />
      ) : null}
    </DetailCard>
  );
}

export default function DocumentViewerScreen({
  route,
  navigation,
}: NativeStackScreenProps<TRootStack, "DocumentViewerScreen">) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const { kind, documentKey } = route.params;
  const driverProfile = useAuthStore((state) => state.driverProfile);
  const token = useAuthStore((state) => state.token);
  const document = useDriverOnboardingStore((state) => state.documents[kind]);
  const serverDoc = findServerDocument(driverProfile, kind, documentKey);
  const serverSource = resolveDriverAssetSource(serverDoc?.file?.url, token);
  const [serverImageFailed, setServerImageFailed] = useState(false);
  useEffect(() => {
    setServerImageFailed(false);
  }, [serverSource?.uri]);
  const title = serverDoc
    ? serverDoc.key === "license"
      ? t("menuDocuments.license")
      : serverDoc.label || serverDoc.key
    : t(`menuDocuments.${kind}`);
  const isPdf = Boolean(serverDoc?.file?.name.toLowerCase().endsWith(".pdf"));

  return (
    <MenuDetailLayout
      title={title}
      testID="document-viewer-screen"
      footer={
        serverDoc ? undefined : (
          <Button
            title={t("menuDocuments.update")}
            onPress={() => navigation.navigate(documentEditRoutes[kind])}
          />
        )
      }
    >
      {serverDoc ? (
        <>
          <DetailCard>
            <View style={styles.metaList}>
              {serverDoc.number ? (
                <Text style={styles.note}>
                  {`${t("menuDocuments.documentNumber")}: ${serverDoc.number}`}
                </Text>
              ) : null}
              {serverDoc.issueDate ? (
                <Text style={styles.note} tone="secondary">
                  {`${t("menuDocuments.issueDate")}: ${serverDoc.issueDate}`}
                </Text>
              ) : null}
              {serverDoc.validUntil ? (
                <Text style={styles.note} tone="secondary">
                  {t("menuDocuments.validUntil", { date: serverDoc.validUntil })}
                </Text>
              ) : null}
              {serverDoc.authority ? (
                <Text style={styles.note} tone="secondary">
                  {`${t("menuDocuments.authority")}: ${serverDoc.authority}`}
                </Text>
              ) : null}
            </View>
          </DetailCard>
          {serverSource && !isPdf && !serverImageFailed ? (
            <DetailCard>
              <Image
                source={serverSource}
                resizeMode="contain"
                accessibilityLabel={title}
                style={[styles.image, { backgroundColor: colors.surfaceRaised }]}
                onError={() => setServerImageFailed(true)}
              />
            </DetailCard>
          ) : serverDoc.file ? (
            <DetailCard>
              <View style={styles.file}>
                <Ionicons
                  name="document-text-outline"
                  size={wp("10%")}
                  color={colors.textSecondary}
                />
                <Text style={styles.filename}>{serverDoc.file.name}</Text>
              </View>
            </DetailCard>
          ) : (
            <Text>{t("menuDocuments.notUploaded")}</Text>
          )}
        </>
      ) : document.front || document.back ? (
        <>
          {document.front ? (
            <FilePreview
              key={`front-${document.front.uri}`}
              file={document.front}
              label={t("menuDocuments.front")}
            />
          ) : null}
          {document.back ? (
            <FilePreview
              key={`back-${document.back.uri}`}
              file={document.back}
              label={t("menuDocuments.back")}
            />
          ) : null}
          <Text tone="secondary" style={styles.note}>
            {t("menuDocuments.pendingVerification")}
          </Text>
        </>
      ) : (
        <Text>{t("menuDocuments.notUploaded")}</Text>
      )}
    </MenuDetailLayout>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: fSize(1.7),
    fontWeight: "600",
    paddingVertical: hp("0.8%"),
  },
  image: {
    width: "100%",
    height: hp("31%"),
    borderRadius: wp("2%"),
    marginBottom: hp("1%"),
  },
  file: { alignItems: "center", paddingVertical: hp("3%"), gap: hp("1%") },
  filename: { fontSize: fSize(1.5), textAlign: "center" },
  metaList: { gap: hp("0.6%"), paddingVertical: hp("0.4%") },
  note: { fontSize: fSize(1.4) },
});
