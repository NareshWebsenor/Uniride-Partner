import React, { useEffect } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';
import { Button, Checkbox, Text } from '@/components/ui';
import OnboardingChoiceCard from '@/components/driverOnboarding/OnboardingChoiceCard';
import OnboardingLayout from '@/components/driverOnboarding/OnboardingLayout';
import RegistrationPreferences from '@/components/driverOnboarding/RegistrationPreferences';
import RegistrationCategoryScreen from './RegistrationCategoryScreen';
import { TermsStep } from '@/screens/auth/OtpVerificationSteps';
import { useDriverRegistration } from '@/hooks/useDriverRegistration';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import { useRegistrationStore } from '@/store/registrationStore';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { themeType } from '@/interface/theme.type';
import { hp, wp } from '@/utils/responsive.utils';

export default function DriverRegistrationScreen() {
  const flow = useDriverRegistration();
  const styles = useThemedStyles(createStyles);
  const { t } = useAppTranslation();
  const setDriveMode = useRegistrationStore(state => state.setDriveMode);
  const unavailable = () =>
    Alert.alert(
      t('partnerAuth.unavailableTitle'),
      t('partnerAuth.unavailableMessage'),
    );

  useEffect(() => {
    if (flow.step === 'form' || flow.step === 'vehicleFields') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', flow.back);
    return () => sub.remove();
  }, [flow.back, flow.step]);

  const disabled = flow.busy || flow.uploading || flow.cooldown > 0;
  const titles = {
    mode: 'driverRegistration.vehicleChoiceTitle',
    services: 'driverRegistration.servicesTitle',
    workPreference: 'driverRegistration.workPreferenceTitle',
    vehicleFields: 'driverRegistration.vehicleDocumentsTitle',
    form: 'driverRegistration.formTitle',
    review: 'driverRegistration.reviewTitle',
  } as const;

  const selectionInvalid =
    (flow.step === 'mode' && !flow.draft?.driveMode) ||
    (flow.step === 'services' && !flow.draft?.services.length) ||
    (flow.step === 'workPreference' && (!flow.draft?.driverType || (flow.draft.driveMode === 'own_vehicle' && flow.draft.driverType === 'salary'))) ||
    (flow.step === 'review' && !flow.agreed);

  if ((flow.step === 'form' || flow.step === 'vehicleFields') && flow.form && flow.draft) {
    return <RegistrationCategoryScreen key={flow.step} flow={flow} />;
  }

  const continueLabel = t(flow.step === 'vehicleFields'
    ? 'driverRegistration.submit' : 'driverOnboarding.continue');

  return (
    <OnboardingLayout
      title={t(titles[flow.step])}
      testID="driver-registration-screen"
      termsLayout={flow.step === 'review'}
      consent={flow.step === 'review' ? (
        <Checkbox value={flow.agreed} onValueChange={flow.setAgreed} disabled={disabled}
          label={t('partnerAuth.agree')} style={styles.consent} />
      ) : undefined}
      onBack={flow.back}
      onContinue={flow.next}
      continueLabel={continueLabel}
      loading={flow.busy}
      disabled={disabled || !flow.form || !flow.draft || selectionInvalid}
    >
      {flow.error ? (
        <Text tone="error" accessibilityRole="alert">
          {flow.error}
        </Text>
      ) : null}
      {flow.storageError ? (
        <Text tone="error">{t('driverRegistration.draftSaveFailed')}</Text>
      ) : null}
      {flow.cooldown > 0 ? (
        <Text>{t('partnerAuth.resendIn', { count: flow.cooldown })}</Text>
      ) : null}
      {flow.busy ? (
        <Text accessibilityLiveRegion="polite">
          {t('driverRegistration.loading')}
        </Text>
      ) : null}
      {!flow.form && !flow.busy && (
        <Button
          title={t('ui.retry')}
          onPress={flow.load}
          disabled={flow.cooldown > 0}
        />
      )}
      {flow.form && flow.draft && flow.credential ? (
        <View style={styles.content}>
          {flow.form.reason ? (
            <View accessibilityRole="alert">
              <Text>{t('driverRegistration.corrections')}</Text>
              <Text>{flow.form.reason}</Text>
            </View>
          ) : null}
          {flow.step === 'mode' && (
            <>
              <OnboardingChoiceCard
                testID="mode-fleet"
                title={t('driverRegistration.companyVehicle')}
                description={t('driverOnboarding.fleetDescription')}
                badges={[t('driverRegistration.companyVehicle')]}
                image={require('@/assets/images/onboarding/rider.png')}
                selected={flow.draft.driveMode === 'fleet_partner'}
                onPress={() => {
                  if (!disabled) setDriveMode('fleet_partner');
                }}
              />
              <OnboardingChoiceCard
                testID="mode-own"
                title={t('driverRegistration.ownVehicle')}
                description={t('driverOnboarding.ownDriveDescription')}
                badges={[t('driverOnboarding.ownBadge')]}
                image={require('@/assets/images/onboarding/driver.png')}
                selected={flow.draft.driveMode === 'own_vehicle'}
                onPress={() => {
                  if (!disabled) setDriveMode('own_vehicle');
                }}
              />
            </>
          )}
          {(flow.step === 'services' || flow.step === 'workPreference') && (
            <RegistrationPreferences step={flow.step} draft={flow.draft} disabled={disabled} />
          )}
          {flow.step === 'review' && <TermsStep onUnavailable={unavailable} />}
        </View>
      ) : null}
    </OnboardingLayout>
  );
}

const createStyles = (theme: themeType) => StyleSheet.create({
  content: { gap: hp('2.4%') },
  consent: {
    flexDirection: 'row-reverse',
    backgroundColor: theme.surfaceRaised,
    borderRadius: wp('5%'),
    paddingHorizontal: wp('5%'),
    paddingVertical: hp('2%'),
    marginBottom: hp('3%'),
    minHeight: Math.max(48, hp('8%')),
  },
});
