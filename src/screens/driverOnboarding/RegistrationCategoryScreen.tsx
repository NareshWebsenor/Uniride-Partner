import VehicleSelectionStep, { vehicleSelection, vehicleSelectionSteps } from '@/components/driverOnboarding/VehicleSelectionStep';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import OnboardingLayout from '@/components/driverOnboarding/OnboardingLayout';
import RegistrationFields from '@/components/driverOnboarding/RegistrationFields';
import RegistrationVehicle from '@/components/driverOnboarding/RegistrationVehicle';
import { Text } from '@/components/ui';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import type { useDriverRegistration } from '@/hooks/useDriverRegistration';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { themeType } from '@/interface/theme.type';
import { saveCurrentRegistrationDraft } from '@/store/registrationStore';
import { groupDriverFields, groupVehicleFields, vehicleCategoryErrors } from '@/utils/registrationCategories';
import { validateAnswers } from '@/utils/registrationValidation';
import { validateVehicle } from '@/utils/registrationVehicle';
import { Ionicons } from '@/utils/fontIcon.utils';
import { fSize, hp, wp } from '@/utils/responsive.utils';

type Flow = ReturnType<typeof useDriverRegistration>;
export default function RegistrationCategoryScreen({ flow }: { flow: Flow }) {
  const { t } = useAppTranslation();
  const colors = useThemeColor();
  const styles = useThemedStyles(createStyles);
  const [selected, setSelected] = useState<string | null>(null);
  const [modelStep, setModelStep] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const savingRef = useRef(false);
  const mounted = useRef(true);
  const disabled = flow.busy || flow.uploading || flow.cooldown > 0 || saving;
  const vehicleStage = flow.step === 'vehicleFields';
  const driverGroups = groupDriverFields(flow.form?.fields ?? []);
  const vehicleGroups = flow.options ? groupVehicleFields(flow.options) : [];
  const vehicle = flow.draft?.vehicle;
  const vehicleErrors = vehicle && flow.options ? validateVehicle(vehicle, flow.options) : {};
  const rows = vehicleStage ? vehicleGroups.map(group => ({
    id: group.id, label: group.label ?? t(group.titleKey ?? 'driverRegistration.categories.personal'),
    errors: vehicleCategoryErrors(group, vehicleErrors),
    required: group.id === 'model' || group.fields.some(field => field.required),
    snapshot: JSON.stringify(group.id === 'model' ? [vehicle?.model_id, vehicle?.category_id,
      vehicle?.registration_number, vehicle?.fuel_type_id, vehicle?.colour, vehicle?.year, vehicle?.details, vehicle?.amenity_ids]
      : group.id === 'images' ? vehicle?.images : vehicle?.documents[group.id]),
    hasData: group.id === 'model' ? Boolean(vehicle?.model_id)
      : group.id === 'images' ? Boolean(vehicle?.images.length)
        : Object.values(vehicle?.documents[group.id] ?? {}).some(value => String(value).trim()),
  })) : driverGroups.map(group => ({
    id: group.id, label: group.label ?? t(group.titleKey ?? 'driverRegistration.categories.personal'),
    errors: validateAnswers(group.fields, flow.draft?.answers ?? {}, flow.form?.email ?? ''),
    required: group.fields.some(field => field.required),
    snapshot: JSON.stringify(group.fields.map(field => flow.draft?.answers[field.key])),
    hasData: group.fields.some(field => {
      const value = flow.draft?.answers[field.key];
      return value !== undefined && value !== '';
    }),
  }));
  const completed = (row: typeof rows[number]) => !Object.keys(row.errors).length &&
    (row.hasData || saved[row.id] === row.snapshot);
  const current = rows.find(row => row.id === selected);
  const driverGroup = !vehicleStage ? driverGroups.find(group => group.id === selected) : undefined;
  const vehicleGroup = vehicleStage ? vehicleGroups.find(group => group.id === selected) : undefined;
  const isModel = vehicleStage && selected === 'model';
  const selectionStep = isModel ? vehicleSelectionSteps[modelStep] : undefined;
  const selection = selectionStep && vehicle && flow.options ? vehicleSelection(selectionStep, vehicle, flow.options) : undefined;
  const selectionValid = !selection || selection.items.some(item => item.id === selection.selectedId);
  const stepTitles = ['driverRegistration.vehicleStepType', 'driverRegistration.vehicleStepBrand',
    'driverRegistration.vehicleStepModel', 'driverRegistration.vehicleStepCategory'] as const;
  const completeCount = rows.filter(completed).length;
  const hasUpload = driverGroup?.fields.some(field => field.type === 'file') ||
    vehicleGroup?.fields.some(field => field.key === 'images' || field.parts.includes('file'));
  const back = useCallback(() => {
    if (disabled || savingRef.current) return true;
    if (isModel && modelStep > 0) { setModelStep(step => step - 1); setAttempted(false); return true; }
    if (selected) { setSelected(null); setAttempted(false); }
    else flow.back();
    return true;
  }, [disabled, selected, isModel, modelStep, flow.back]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back);
    return () => listener.remove();
  }, [back]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const next = async () => {
    if (disabled || savingRef.current) return;
    if (selectionStep) {
      if (selectionValid) { setModelStep(step => step + 1); setAttempted(false); }
      return;
    }
    setAttempted(true);
    const invalid = current ?? rows.find(row => Object.keys(row.errors).length > 0);
    if (invalid && Object.keys(invalid.errors).length) {
      setSelected(invalid.id);
      if (vehicleStage && invalid.id === 'model') {
        const invalidStep = ['type_id', 'brand_id', 'model_id', 'category_id'].findIndex(key => invalid.errors[key]);
        setModelStep(invalidStep < 0 ? 4 : invalidStep);
      }
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (!await saveCurrentRegistrationDraft() || !mounted.current) return;
      if (current) {
        setSaved(previous => ({ ...previous, [current.id]: current.snapshot }));
        setSelected(null);
        setAttempted(false);
      } else flow.next();
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  const firstName = flow.draft?.answers.first_name;
  const welcome = typeof firstName === 'string' && firstName.trim()
    ? t('driverOnboarding.welcome', { name: firstName.trim() }) : t('driverOnboarding.welcomeFallback');
  const instructions = current?.id === 'profile_photo'
    ? ['documents.photo.faceInstruction', 'documents.photo.lightingInstruction', 'documents.photo.accessoriesInstruction'] as const
    : ['cornersInstruction', 'originalInstruction'] as const;
  return (
    <OnboardingLayout
      key={isModel ? `model-${modelStep}` : current?.id ?? 'checklist'}
      title={selectionStep ? t(stepTitles[modelStep]) : isModel ? t('driverRegistration.vehicleHeading') : current?.label ?? welcome}
      description={current ? t(current.id === 'profile_photo'
        ? 'driverOnboarding.documents.photo.description' : 'driverRegistration.categoryDetailDescription')
        : t('driverRegistration.categoryRemaining', { count: rows.filter(row => row.required && !completed(row)).length })}
      testID={current ? `registration-detail-${current.id}` : `registration-checklist-${vehicleStage ? 'vehicle' : 'driver'}`}
      loading={flow.busy || saving}
      onBack={back} onContinue={() => { void next(); }} disabled={disabled || !selectionValid}
      continueLabel={t(selectionStep ? 'driverOnboarding.continue' : current ? 'driverOnboarding.submit' : vehicleStage ? 'driverRegistration.submit' : 'driverOnboarding.continue')}
    >
      {flow.error ? <Text tone="error" accessibilityRole="alert">{flow.error}</Text> : null}
      {flow.storageError ? <Text tone="error">{t('driverRegistration.draftSaveFailed')}</Text> : null}
      {flow.form?.reason ? <Text accessibilityRole="alert">{flow.form.reason}</Text> : null}
      {flow.busy || saving ? <Text accessibilityLiveRegion="polite">{t('driverRegistration.loading')}</Text> : null}
      {flow.cooldown > 0 ? <Text>{t('partnerAuth.resendIn', { count: flow.cooldown })}</Text> : null}
      {!current && rows.length > 0 && <>
        <View style={styles.progress} accessibilityRole="progressbar"
          accessibilityLabel={t('driverOnboarding.progress', { stage: completeCount, total: rows.length })}
          accessibilityValue={{ min: 0, max: rows.length, now: completeCount }}>
          {rows.map(row => <View key={row.id} style={[styles.segment, completed(row) && styles.complete]} />)}
        </View>
        <View>{rows.map(row => <Pressable key={row.id} testID={`registration-category-${row.id}`}
          accessibilityRole="button" accessibilityLabel={row.label} disabled={disabled}
          onPress={() => { setSelected(row.id); setModelStep(0); setAttempted(false); }} style={styles.row}>
          <View style={styles.copy}>
            <Text style={styles.label}>{row.label}</Text>
            {completed(row) ? <Text tone="success" style={styles.status}>{t('driverOnboarding.completed')}</Text>
              : !row.required ? <Text tone="secondary" style={styles.status}>{t('driverRegistration.categoryOptional')}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={wp('4%')} color={colors.textSecondary} />
        </Pressable>)}</View>
      </>}
      {driverGroup && flow.form && flow.draft && flow.credential && <RegistrationFields
        fields={driverGroup.fields} answers={flow.draft.answers} email={flow.form.email} token={flow.credential.token}
        onChange={flow.updateAnswer} errors={attempted ? current?.errors ?? {} : {}}
        onApiError={flow.onApiError} onBusyChange={flow.onBusyChange} disabled={disabled} />}
      {selectionStep && vehicle && flow.options && <VehicleSelectionStep step={selectionStep}
        value={vehicle} options={flow.options} onChange={flow.updateVehicle} disabled={disabled} />}
      {!selectionStep && vehicleGroup && vehicle && flow.options && flow.credential && <RegistrationVehicle
        value={vehicle} onChange={flow.updateVehicle} options={flow.options} token={flow.credential.token}
        categoryDetail vehicleFields={vehicleGroup.fields} showCatalogDropdowns={false} showFuel={vehicleGroup.id === 'model'}
        showRegistrationNumber={vehicleGroup.id === 'model'} showAmenities={vehicleGroup.id === 'model'}
        errors={attempted ? current?.errors ?? {} : {}}
        onApiError={flow.onApiError} onBusyChange={flow.onBusyChange} disabled={disabled} />}
      {current && hasUpload && <View style={styles.instructions}>
        <Text>{t('driverOnboarding.beforeUpload')}</Text>
        {instructions.map(key => <View key={key} style={styles.instruction}>
          <Ionicons name="checkmark-outline" size={wp('4%')} color={colors.textSecondary} />
          <Text tone="secondary" style={styles.instructionText}>{t(`driverOnboarding.${key}`)}</Text>
        </View>)}
      </View>}
    </OnboardingLayout>
  );
}
const createStyles = (theme: themeType) => StyleSheet.create({
  progress: { flexDirection: 'row', gap: wp('1%') },
  segment: { flex: 1, height: Math.max(3, hp('0.4%')), backgroundColor: theme.border },
  complete: { backgroundColor: theme.success },
  row: { minHeight: Math.max(48, hp('8%')), paddingVertical: hp('2%'), flexDirection: 'row',
    alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border, gap: wp('2%') },
  copy: { flex: 1, gap: hp('0.5%') },
  label: { fontSize: fSize(1.8) },
  status: { fontSize: fSize(1.35) },
  instructions: { gap: hp('1%') },
  instruction: { flexDirection: 'row', gap: wp('2%'), alignItems: 'flex-start' },
  instructionText: { flex: 1, fontSize: fSize(1.4) },
});
