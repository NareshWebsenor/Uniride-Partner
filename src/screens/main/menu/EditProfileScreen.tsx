import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import ImagePicker from 'react-native-image-crop-picker';
import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
  types,
} from '@react-native-documents/picker';
import { useNavigation } from '@react-navigation/native';
import {
  Alert,
  Button,
  Dropdown,
  Text,
  TextInput,
  useToast,
} from '@/components/ui';
import OnboardingDateField from '@/components/driverOnboarding/OnboardingDateField';
import UploadSourceSheet from '@/components/driverOnboarding/UploadSourceSheet';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { LocalUpload } from '@/interface/driverOnboarding.type';
import {
  MAX_PHOTO_BYTES,
  PHOTO_MIME_TYPES,
  updateDriverProfile,
  uploadDriverProfilePhoto,
} from '@/service/rest/driverProfile';
import { DriverApiError } from '@/service/rest/driverClient';
import { useAuthStore } from '@/store/authStore';
import { driverErrorMessage } from '@/utils/driverApiError';
import {
  buildProfilePatch,
  profileDetails,
  initialEditProfileForm,
  validateProfilePatch,
  type AddressFormValues,
  type EditProfileFormValues,
} from '@/utils/editProfile';
import { resolveDriverAssetSource } from '@/utils/menuDocuments';
import { Ionicons } from '@/utils/fontIcon.utils';
import { fSize, hp, wp } from '@/utils/responsive.utils';
import MenuDetailLayout, { DetailCard } from './MenuDetailLayout';

let photoCopySequence = 0;

function normalizeMime(raw: string | undefined | null): string {
  const value = (raw || 'image/jpeg').toLowerCase();
  return value === 'image/jpg' ? 'image/jpeg' : value;
}

export default function EditProfileScreen() {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const toast = useToast();
  const navigation = useNavigation();
  const driverProfile = useAuthStore((state) => state.driverProfile);
  const token = useAuthStore((state) => state.token);

  const [form, setForm] = useState<EditProfileFormValues>(() =>
    initialEditProfileForm(driverProfile),
  );
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [error, setError] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);
  const mounted = useRef(true);
  const picking = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const photoSource = resolveDriverAssetSource(driverProfile?.photo?.url, token);
  useEffect(() => {
    setPhotoFailed(false);
  }, [photoSource?.uri]);

  const patch = useMemo(
    () => buildProfilePatch(driverProfile, form),
    [driverProfile, form],
  );
  const hasChanges = Object.keys(patch).length > 0;

  const details = profileDetails(driverProfile);
  const workType = (type?: string | null) =>
    type === 'salary' || type === 'freelance' || type === 'salary_commission'
      ? t(`driverRegistration.driverTypes.${type}`) : type;
  const services = (items?: string[]) => items?.map(item =>
    item === 'ride' || item === 'chauffeur' ? t(`driverRegistration.services.${item}`) : item,
  ).join(', ');
  const driveMode = driverProfile?.drive_mode === 'own_vehicle' ? t('driverRegistration.ownVehicle')
    : driverProfile?.drive_mode === 'fleet_partner' ? t('driverRegistration.companyVehicle') : undefined;
  const accountRows = {
    work: [workType(driverProfile?.driver_type), driveMode,
      services(driverProfile?.service_eligibility)].filter(Boolean).join(' · '),
    preferred: [workType(driverProfile?.preferences?.driver_type), services(driverProfile?.preferences?.services)]
      .filter(Boolean).join(' · '),
    ...details,
  };

  const genderOptions = useMemo(() => {
    const configured = driverProfile?.gender_options;
    if (configured?.length) return configured.map(value => ({ label: value, value }));
    const base = [
      { label: t('menuProfile.genderMale'), value: 'Male' },
      { label: t('menuProfile.genderFemale'), value: 'Female' },
      { label: t('menuProfile.genderOther'), value: 'Other' },
    ];
    if (form.gender && !base.some((item) => item.value === form.gender)) {
      return [...base, { label: form.gender, value: form.gender }];
    }
    return base;
  }, [driverProfile?.gender_options, form.gender, t]);

  const updateField = <K extends Exclude<keyof EditProfileFormValues, 'address'>>(
    key: K,
    value: EditProfileFormValues[K],
  ) => {
    setError('');
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateAddress = <K extends keyof AddressFormValues>(
    key: K,
    value: string,
  ) => {
    setError('');
    setForm((prev) => ({
      ...prev,
      address: { ...prev.address, [key]: value },
    }));
  };

  const handleSave = async () => {
    if (saving || photoBusy) return;
    const validationKey = validateProfilePatch(patch);
    if (validationKey) {
      setError(t(validationKey));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateDriverProfile(patch);
      if (!mounted.current) return;
      toast.show({ key: 'menuDetails.saved' }, 'success');
      navigation.goBack();
    } catch (failure) {
      if (mounted.current) {
        setError(driverErrorMessage(failure));
      }
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  const handleChoosePhoto = async (source: 'camera' | 'gallery' | 'document') => {
    if (picking.current || photoBusy || saving) return;
    setSheetOpen(false);
    picking.current = true;
    setError('');
    try {
      let file: LocalUpload;
      if (source === 'document') {
        const [picked] = await pick({
          mode: 'open',
          type: [types.images],
          allowMultiSelection: false,
        });
        file = {
          uri: picked.uri,
          mime: normalizeMime(picked.type),
          name: picked.name ?? 'photo.jpg',
          size: picked.size ?? 0,
        };
      } else {
        const imageOptions = {
          mediaType: 'photo' as const,
          multiple: false as const,
          cropping: false,
          compressImageMaxWidth: 1600,
          compressImageMaxHeight: 1600,
          compressImageQuality: 0.7,
          forceJpg: true,
          includeExif: false,
        };
        const image =
          source === 'camera'
            ? await ImagePicker.openCamera(imageOptions)
            : await ImagePicker.openPicker(imageOptions);
        const rawPath = image.path || image.sourceURL || '';
        const uri =
          !rawPath || /^(file|content):\/\//.test(rawPath)
            ? rawPath
            : `file://${rawPath}`;
        file = {
          uri,
          mime: normalizeMime(image.mime),
          name: image.filename ?? 'photo.jpg',
          size: Number.isFinite(image.size) ? image.size : 0,
        };
      }

      if (!mounted.current) return;
      if (!PHOTO_MIME_TYPES.includes(file.mime as (typeof PHOTO_MIME_TYPES)[number])) {
        setError(t('menuProfile.photoUnsupported'));
        return;
      }
      if (!Number.isFinite(file.size) || file.size < 0 || file.size > MAX_PHOTO_BYTES) {
        setError(t('menuProfile.photoTooLarge'));
        return;
      }
      if (source === 'document') {
        const ext = file.mime.split('/')[1] || 'jpg';
        const [copy] = await keepLocalCopy({
          destination: 'cachesDirectory',
          files: [{ uri: file.uri, fileName: `profile-photo-${Date.now()}-${++photoCopySequence}.${ext}` }],
        });
        if (!mounted.current) return;
        if (copy.status !== 'success') {
          throw new DriverApiError(0, 'file_unavailable');
        }
        file = { ...file, uri: copy.localUri };
      }

      setPhotoBusy(true);
      await uploadDriverProfilePhoto(file);
      if (mounted.current) {
        toast.show({ key: 'menuProfile.photoUpdated' }, 'success');
      }
    } catch (failure) {
      if (!mounted.current) return;
      const cancelled =
        isErrorWithCode(failure) &&
        (failure.code === errorCodes.OPERATION_CANCELED ||
          failure.code === 'E_PICKER_CANCELLED');
      if (!cancelled) {
        setError(driverErrorMessage(failure));
      }
    } finally {
      picking.current = false;
      if (mounted.current) setPhotoBusy(false);
    }
  };

  return (
    <MenuDetailLayout
      title={t('menuProfile.editProfile')}
      testID="edit-profile-screen"
      footer={
        <Button
          testID="edit-profile-save"
          title={t('menuProfile.saveChanges')}
          loading={saving}
          disabled={saving || photoBusy || !hasChanges}
          onPress={() => void handleSave()}
        />
      }
    >
      {error ? <Alert tone="error" message={error} /> : null}

      <DetailCard>
        <View style={styles.photoRow}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: colors.tabActiveBackground },
            ]}
          >
            {photoSource && !photoFailed ? (
              <Image
                source={photoSource}
                resizeMode="cover"
                accessibilityLabel={driverProfile?.name ?? t('menuDocuments.photo')}
                style={styles.avatarImage}
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <Ionicons name="person" size={wp('9%')} color={colors.primary} />
            )}
          </View>
          <View style={styles.photoCopy}>
            <Text style={styles.name}>
              {driverProfile?.name || t('menu.demoName')}
            </Text>
            {driverProfile?.email ? (
              <Text tone="secondary" style={styles.caption}>
                {driverProfile.email}
              </Text>
            ) : null}
            <Text tone="secondary" style={styles.hint}>
              {t('menuProfile.photoLimit')}
            </Text>
          </View>
          <Button
            testID="edit-profile-change-photo"
            title={t('menuProfile.changePhoto')}
            variant="outline"
            loading={photoBusy}
            disabled={photoBusy || saving}
            style={styles.photoButton}
            onPress={() => setSheetOpen(true)}
          />
        </View>
        {(['work', 'preferred', 'zones', 'compensation', 'bank', 'tax'] as const).map(key =>
          accountRows[key] ? (
            <Text key={key} tone="secondary" style={styles.caption}>
              {t(`menuProfile.${key}`, { value: accountRows[key] })}
            </Text>
          ) : null,
        )}
      </DetailCard>

      <Text tone="secondary" style={styles.hint}>
        {t('menuProfile.companyManagedHint')}
      </Text>

      <DetailCard>
        <View style={styles.formSection}>
          <TextInput
            testID="edit-profile-phone"
            label={t('menuProfile.phone')}
            value={form.phone}
            onChangeText={(value) => updateField('phone', value)}
            keyboardType="phone-pad"
            editable={!saving}
          />
          <OnboardingDateField
            testID="edit-profile-dob"
            label={t('menuProfile.dateOfBirth')}
            value={form.date_of_birth}
            onChange={(value) => updateField('date_of_birth', value)}
            allowPast
            disabled={saving}
          />
          <Dropdown
            label={t('menuProfile.gender')}
            placeholder={t('menuProfile.genderPlaceholder')}
            options={genderOptions}
            value={form.gender || undefined}
            onValueChange={(value: string) => updateField('gender', value)}
            disabled={saving}
          />
          <TextInput
            testID="edit-profile-emergency"
            label={t('menuProfile.emergencyContact')}
            placeholder={t('menuProfile.emergencyPlaceholder')}
            value={form.emergency_contact}
            onChangeText={(value) => updateField('emergency_contact', value)}
            editable={!saving}
          />
        </View>
      </DetailCard>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('menuProfile.addressSection')}
        </Text>
        <DetailCard>
          <View style={styles.formSection}>
            <TextInput
              testID="edit-profile-line1"
              label={t('menuProfile.line1')}
              value={form.address.line1}
              onChangeText={(value) => updateAddress('line1', value)}
              editable={!saving}
            />
            <TextInput
              testID="edit-profile-line2"
              label={t('menuProfile.line2')}
              value={form.address.line2}
              onChangeText={(value) => updateAddress('line2', value)}
              editable={!saving}
            />
            <TextInput
              testID="edit-profile-city"
              label={t('menuProfile.city')}
              value={form.address.city}
              onChangeText={(value) => updateAddress('city', value)}
              editable={!saving}
            />
            <TextInput
              testID="edit-profile-region"
              label={t('menuProfile.region')}
              value={form.address.region}
              onChangeText={(value) => updateAddress('region', value)}
              editable={!saving}
            />
            <TextInput
              testID="edit-profile-postcode"
              label={t('menuProfile.postcode')}
              value={form.address.postcode}
              onChangeText={(value) => updateAddress('postcode', value)}
              editable={!saving}
            />
            <TextInput
              testID="edit-profile-country"
              label={t('menuProfile.country')}
              value={form.address.country}
              autoCapitalize="characters"
              maxLength={2}
              onChangeText={(value) => updateAddress('country', value.toUpperCase())}
              editable={!saving}
            />
          </View>
        </DetailCard>
      </View>

      <UploadSourceSheet
        visible={sheetOpen}
        hasFile={false}
        onClose={() => setSheetOpen(false)}
        onCamera={() => void handleChoosePhoto('camera')}
        onGallery={() => void handleChoosePhoto('gallery')}
        onFiles={() => void handleChoosePhoto('document')}
        onDelete={() => setSheetOpen(false)}
      />
    </MenuDetailLayout>
  );
}

const styles = StyleSheet.create({
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('3%'),
    paddingVertical: hp('0.6%'),
  },
  avatar: {
    width: wp('15%'),
    height: wp('15%'),
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
  photoCopy: { flex: 1, gap: hp('0.35%') },
  name: { fontSize: fSize(1.85), fontWeight: '600' },
  caption: { fontSize: fSize(1.4) },
  hint: { fontSize: fSize(1.3) },
  photoButton: { minHeight: 48, paddingHorizontal: wp('3%') },
  formSection: { gap: hp('1.4%'), paddingVertical: hp('0.5%') },
  section: { gap: hp('1%') },
  sectionTitle: { fontSize: fSize(1.75), fontWeight: '600' },
});
