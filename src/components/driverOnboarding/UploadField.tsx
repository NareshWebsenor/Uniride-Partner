import ImagePicker from 'react-native-image-crop-picker';
import UploadSourceSheet from './UploadSourceSheet';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import {
  errorCodes,
  isErrorWithCode,
  pick,
  types,
} from '@react-native-documents/picker';
import { IconButton } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import {
  useAppTranslation,
  type TranslationKey,
} from '@/hooks/useAppTranslation';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { UploadFieldProps } from '@/interface/driverOnboarding.type';
import type { themeType } from '@/interface/theme.type';
import { REGISTRATION_FILE_TYPES } from '@/utils/registrationValidation';
import { MAX_ONBOARDING_FILE_BYTES } from '@/utils/driverOnboarding';
import { Ionicons } from '@/utils/fontIcon.utils';
import { logger } from '@/utils/logger';
import { fSize, hp, wp } from '@/utils/responsive.utils';

export default function UploadField({
  label,
  actionLabel,
  value,
  onChange,
  imagesOnly,
  large,
  testID,
  error,
}: UploadFieldProps) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const styles = useThemedStyles(createStyle);
  const [failure, setFailure] = useState<TranslationKey>();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failedPreview, setFailedPreview] = useState<string>();
  const picking = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const choose = async (source: "camera" | "gallery" | "document") => {
    if (picking.current) return;
    setOpen(false);
    picking.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      const file = await (async () => {
        if (source === 'document') {
          const [document] = await pick({
            mode: 'open', requestLongTermAccess: false,
            type: imagesOnly ? [types.images] : [types.images, types.pdf],
            allowMultiSelection: false,
          });
          return document;
        }
        const options = { mediaType: 'photo' as const, multiple: false as const, cropping: false,
          compressImageMaxWidth: 1600, compressImageMaxHeight: 1600, compressImageQuality: 0.7,
          forceJpg: true, includeExif: false };
        const image = source === 'camera' ? await ImagePicker.openCamera(options) : await ImagePicker.openPicker(options);
        const path = image.path || image.sourceURL || '';
        return { uri: path && !/^(file|content):\/\//.test(path) ? `file://${path}` : path,
          size: image.size, type: image.mime === 'image/jpg' ? 'image/jpeg' : image.mime,
          name: image.filename ?? 'upload.jpg', error: null };
      })();
      if (!mounted.current) return;
      if (!file.uri || !file.size || file.size < 0 || file.error) {
        setFailure('driverOnboarding.upload.unreadable');
      } else if (file.size > MAX_ONBOARDING_FILE_BYTES) {
        setFailure('driverOnboarding.upload.tooLarge');
      } else if (
        !REGISTRATION_FILE_TYPES.includes(file.type ?? '') ||
        (imagesOnly && file.type === 'application/pdf')
      ) {
        setFailure(
          imagesOnly
            ? 'driverOnboarding.upload.invalidImage'
            : 'driverOnboarding.upload.invalidType',
        );
      } else {
        onChange({
          uri: file.uri,
          name: file.name ?? label,
          mime: file.type ?? '',
          size: file.size,
        });
        logger.debug('driver_onboarding.file_selected', { scope: 'local' });
      }
    } catch (caught: unknown) {
      if (
        mounted.current &&
        !(
          isErrorWithCode(caught) &&
          (caught.code === errorCodes.OPERATION_CANCELED || caught.code === 'E_PICKER_CANCELLED')
        )
      ) {
        setFailure('driverOnboarding.upload.failed');
        logger.warn('driver_onboarding.file_selection_failed', {
          scope: 'local',
        });
      }
    } finally {
      picking.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        <Text tone="secondary" style={styles.required}>
          {t('driverOnboarding.required')}
        </Text>
      </View>
      <View style={[styles.box, large && styles.large]}>
        {value ? <>
          {value.mime.startsWith('image/') && failedPreview !== value.uri ? (
            <Image source={{ uri: value.uri }} style={styles.preview} resizeMode="contain"
              accessibilityLabel={t('driverOnboarding.upload.preview', { label })}
              onError={() => setFailedPreview(value.uri)} />
          ) : <View style={styles.fallback}>
            <Ionicons name="document-text-outline" size={wp('6%')} color={colors.textPrimary} />
            <Text style={styles.action}>{t(value.mime === 'application/pdf'
              ? 'driverRegistration.uploads.pdfReady' : 'driverRegistration.uploads.previewUnavailable')}</Text>
          </View>}
          <Pressable testID={`${testID}-reselect`} accessibilityRole="button"
            accessibilityLabel={`${label}. ${actionLabel}`} disabled={busy}
            accessibilityState={{ disabled: busy, busy }} style={StyleSheet.absoluteFillObject}
            onPress={() => { if (!busy) setOpen(true); }} />
          <IconButton testID={`${testID}-remove`} style={styles.remove}
            accessibilityLabel={t('driverOnboarding.upload.remove', { label })} disabled={busy}
            onPress={() => { setFailure(undefined); setFailedPreview(undefined); onChange(undefined); }}
            icon={<Ionicons name="trash-outline" size={wp('5%')} color={colors.error} />} />
        </> : <Pressable testID={testID} accessibilityRole="button"
          accessibilityLabel={`${label}. ${actionLabel}`}
          accessibilityState={{ disabled: busy, busy }} disabled={busy}
          onPress={() => { if (!busy) setOpen(true); }} style={styles.empty}>
          <Ionicons name="camera-outline" size={wp('6%')} color={colors.textPrimary} />
          <Text style={styles.action}>{busy ? t('driverOnboarding.upload.selecting') : actionLabel}</Text>
          <Text tone="secondary" style={styles.hint}>{t('driverRegistration.uploadTileHint')}</Text>
        </Pressable>}
      </View>
      <Text tone="secondary" style={styles.hint}>
        {t(imagesOnly ? 'driverRegistration.uploads.photoLimit' : 'driverRegistration.uploads.limit')}
      </Text>
      <UploadSourceSheet visible={open} hasFile={false} onClose={() => setOpen(false)}
        onCamera={() => { void choose('camera'); }} onGallery={() => { void choose('gallery'); }}
        onFiles={() => { void choose('document'); }} onDelete={() => {}} />
      {failure || error ? (
        <Text tone="error" variant="caption" accessibilityLiveRegion="polite">
          {failure ? t(failure) : error}
        </Text>
      ) : null}
    </View>
  );
}

const createStyle = (theme: themeType) =>
  StyleSheet.create({
    wrapper: { gap: hp('0.8%') },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: wp('2%'),
    },
    label: { flex: 1, fontSize: fSize(1.7), fontWeight: '500' },
    required: { fontSize: fSize(1.3) },
    box: {
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      borderRadius: wp('3%'),
      height: hp('14%'),
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      gap: hp('0.8%'),
    },
    large: { height: hp('23%') },
    preview: { width: '100%', height: '100%' },
    empty: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', gap: hp('0.8%'), padding: wp('3%') },
    fallback: { alignItems: 'center', gap: hp('1%'), paddingHorizontal: wp('12%') },
    remove: { position: 'absolute', top: hp('0.5%'), right: wp('1%'), backgroundColor: theme.surface },
    action: { fontSize: fSize(1.55), textAlign: 'center', flexShrink: 1 },
    hint: { fontSize: fSize(1.3), flexShrink: 1, textAlign: 'center' },
  });
