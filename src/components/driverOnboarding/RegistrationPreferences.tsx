import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Checkbox, RadioButton, Text } from '@/components/ui';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import type { PreferredDriverType, PreferredService } from '@/interface/driverRegistration.type';
import { useRegistrationStore, type RegistrationDraft } from '@/store/registrationStore';
import { hp } from '@/utils/responsive.utils';

const services: PreferredService[] = ['ride', 'chauffeur'];
const driverTypes: PreferredDriverType[] = ['salary', 'salary_commission', 'freelance'];

export default function RegistrationPreferences({ step, draft, disabled }: {
  step: 'services' | 'workPreference'; draft: RegistrationDraft; disabled: boolean;
}) {
  const { t } = useAppTranslation();
  const setServices = useRegistrationStore(state => state.setServices);
  const setDriverType = useRegistrationStore(state => state.setDriverType);
  return (
    <View style={styles.content} testID={`registration-${step}`}>
      <Text tone="secondary">{t(step === 'services'
        ? 'driverRegistration.servicesDescription' : 'driverRegistration.workPreferenceDescription')}</Text>
      {step === 'services' ? services.map(service => (
        <Card key={service}>
          <Checkbox
            label={t(`driverRegistration.services.${service}`)}
            value={draft.services.includes(service)}
            disabled={disabled}
            onValueChange={checked => {
              if (disabled) return;
              setServices(checked ? [...new Set([...draft.services, service])]
                : draft.services.filter(item => item !== service));
            }}
          />
        </Card>
      )) : driverTypes.filter(type => draft.driveMode !== 'own_vehicle' || type !== 'salary').map(type => (
        <Card key={type}>
          <RadioButton
            label={t(`driverRegistration.driverTypes.${type}`)}
            value={draft.driverType === type}
            disabled={disabled}
            onValueChange={() => { if (!disabled) setDriverType(type); }}
          />
        </Card>
      ))}
      <Text tone="secondary">{t('driverRegistration.preferenceNotice')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ content: { gap: hp('2%') } });
