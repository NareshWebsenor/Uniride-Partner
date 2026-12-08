import React, { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useRegistrationUpload } from "@/hooks/useRegistrationUpload";
import { useRegistrationStore } from "@/store/registrationStore";
import type { FileAnswer } from "@/interface/driverRegistration.type";
import { fSize, hp, wp } from "@/utils/responsive.utils";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { themeType } from "@/interface/theme.type";
import { useThemeColor } from "@/hooks/useThemeColor";
import { Ionicons } from "@/utils/fontIcon.utils";
import OnboardingDateField from "./OnboardingDateField";
import UploadSourceSheet from "./UploadSourceSheet";

export type RegistrationFileFieldProps = {
  label: string;
  actionLabel?: string;
  value?: FileAnswer;
  token: string;
  onChange: (value: FileAnswer | undefined) => void;
  expiry?: boolean;
  imagesOnly?: boolean;
  large?: boolean;
  required?: boolean;
  error?: string;
  onApiError: (error: unknown) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
};

export default function RegistrationFileField({
  label,
  actionLabel,
  value,
  token,
  onChange,
  expiry,
  imagesOnly = false,
  large = false,
  required,
  error,
  onApiError,
  onBusyChange,
  disabled,
}: RegistrationFileFieldProps) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [failedPreview, setFailedPreview] = useState<string>();
  const preview = useRegistrationStore(state => state.uploadPreviewToken === token && value
    ? state.uploadPreviews[value.name] : undefined);
  const uploadTitle = actionLabel ?? t(imagesOnly
    ? large ? 'driverOnboarding.photoAction' : 'driverRegistration.uploads.addPhoto'
    : 'driverOnboarding.frontAction');
  const upload = useRegistrationUpload({
    token,
    imagesOnly,
    onApiError,
    onBusyChange,
    onUploaded: (name) =>
      onChange({
        name,
        ...(value?.expires_on ? { expires_on: value.expires_on } : {}),
      }),
  });
  const displayFile = value ? preview : upload.pendingFile;
  const showPreview = Boolean(value || upload.pendingFile);
  const previewKey = displayFile ? `${value?.name ?? 'pending'}:${displayFile.uri}` : undefined;
  const isPdf = displayFile?.mime === 'application/pdf' || (!displayFile && /\.pdf$/i.test(value?.name ?? ''));
  const previewUri = displayFile?.mime.startsWith('image/') && previewKey !== failedPreview ? displayFile.uri : undefined;
  const choose = (source: "camera" | "gallery" | "document") => {
    setOpen(false);
    void upload.choose(source);
  };
  const remove = () => {
    if (disabled || upload.busy) return;
    setOpen(false);
    setFailedPreview(undefined);
    upload.reset();
    onChange(undefined);
  };
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {required && <Text tone="secondary" style={styles.required}>{t("driverOnboarding.required")}</Text>}
      </View>
      {showPreview ? (
        <View testID="registration-file-preview-container"
          style={[styles.uploadTile, styles.previewTile, large && styles.largePreview]}>
          {previewUri ? <Image
            key={previewKey}
            testID="registration-file-preview"
            source={{ uri: previewUri }}
            resizeMode="contain"
            style={styles.previewImage}
            accessibilityLabel={t('driverOnboarding.upload.preview', { label })}
            onError={() => setFailedPreview(previewKey)}
          /> : <View style={styles.previewFallback}>
            <Ionicons name={isPdf ? 'document-text-outline' : 'image-outline'} size={wp('7%')} color={colors.textSecondary} />
            <Text style={styles.action}>{t(upload.busy ? 'driverRegistration.uploads.uploading' : isPdf ? 'driverRegistration.uploads.pdfReady' : 'driverRegistration.uploads.fileReady')}</Text>
            {!isPdf && !upload.busy && <Text tone="secondary" style={styles.hint}>{t('driverRegistration.uploads.previewUnavailable')}</Text>}
          </View>}
          <Pressable testID="registration-file-reselect" accessibilityRole="button"
            accessibilityLabel={uploadTitle}
            accessibilityState={{ disabled: Boolean(disabled || upload.busy), busy: upload.busy }}
            disabled={disabled || upload.busy}
            style={StyleSheet.absoluteFillObject}
            onPress={() => { if (!disabled && !upload.busy) setOpen(true); }} />
          {upload.busy && <View style={styles.loadingOverlay} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.hint}>{t('driverRegistration.uploads.uploading')}</Text>
          </View>}
          <Pressable
            testID="registration-file-delete"
            accessibilityRole="button"
            accessibilityLabel={t(imagesOnly
              ? "driverRegistration.uploads.deletePhoto"
              : "driverRegistration.uploads.deleteFile")}
            accessibilityState={{ disabled: Boolean(disabled || upload.busy) }}
            disabled={disabled || upload.busy}
            onPress={remove}
            style={styles.deleteIcon}
          >
            <Ionicons name="trash-outline" size={wp("5%")}
              color={disabled || upload.busy ? colors.disabled : colors.error} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          testID="registration-file-add"
          accessibilityRole="button"
          accessibilityLabel={uploadTitle}
          accessibilityState={{ disabled: Boolean(disabled || upload.busy), busy: upload.busy }}
          disabled={disabled || upload.busy}
          style={[styles.uploadTile, large && styles.large]}
          onPress={() => { if (!disabled && !upload.busy) setOpen(true); }}
        >
          {upload.busy ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="camera-outline" size={wp("5%")}
            color={disabled || upload.busy ? colors.disabled : colors.textPrimary} />}
          <Text style={styles.action}>{upload.busy ? t("driverRegistration.uploads.uploading") : uploadTitle}</Text>
          <Text tone="secondary" style={styles.hint}>{t("driverRegistration.uploadTileHint")}</Text>
        </Pressable>
      )}
      <Text variant="caption" tone="secondary">
        {t(
          imagesOnly
            ? "driverRegistration.uploads.photoLimit"
            : "driverRegistration.uploads.limit"
        )}
      </Text>
      {(expiry || value?.expires_on) && value && (
        <OnboardingDateField
          label={t("driverRegistration.uploads.expiry")}
          value={value.expires_on ?? ""}
          testID="registration-file-expiry"
          disabled={disabled || upload.busy}
          onChange={(expires_on) => onChange({ ...value, expires_on })}
        />
      )}
      {(upload.error || error) && (
        <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
          {upload.error || error}
        </Text>
      )}
      <UploadSourceSheet
        visible={open}
        hasFile={Boolean(value)}
        onClose={() => setOpen(false)}
        onCamera={() => choose("camera")}
        onGallery={() => choose("gallery")}
        onFiles={() => choose("document")}
        onDelete={remove}
      />
    </View>
  );
}

const createStyles = (theme: themeType) => StyleSheet.create({
  labelRow: { flexDirection: "row", alignItems: "center", gap: wp("2%") },
  label: { flex: 1, fontSize: fSize(1.7) },
  required: { fontSize: fSize(1.3) },
  uploadTile: { borderWidth: 1, borderStyle: "dashed", borderColor: theme.border,
    borderRadius: wp("3%"), minHeight: Math.max(48, hp("14%")), padding: wp("3%"),
    alignItems: "center", justifyContent: "center", gap: hp("0.8%") },
  large: { minHeight: hp("23%") },
  action: { fontSize: fSize(1.55), textAlign: "center" },
  hint: { fontSize: fSize(1.3), textAlign: "center" },
  field: { gap: hp("1%") },
  previewTile: { height: hp("14%"), overflow: "hidden", padding: 0 },
  largePreview: { height: hp("23%") },
  previewImage: { width: "100%", height: "100%" },
  loadingOverlay: { position: "absolute", bottom: hp("0.5%"), alignSelf: "center",
    flexDirection: "row", alignItems: "center", gap: wp("2%"), padding: wp("2%"),
    backgroundColor: theme.surface, borderRadius: wp("2%") },
  previewFallback: { alignItems: "center", gap: hp("0.8%"), paddingHorizontal: wp("12%") },
  deleteIcon: {
    position: "absolute", top: hp("0.5%"), right: wp("1%"),
    backgroundColor: theme.surface, borderRadius: 999,
    width: Math.max(48, wp("12%")),
    height: Math.max(48, wp("12%")),
    alignItems: "center",
    justifyContent: "center",
  },
});
