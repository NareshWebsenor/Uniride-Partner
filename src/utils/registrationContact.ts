import type { RegistrationField } from '@/interface/driverRegistration.type';

// Legacy text placeholders belong to the dedicated phone verification step.
export const isRegistrationPhoneKey = (key: string) =>
  ['phone', 'phone_number', 'mobile', 'mobile_number'].includes(key);
export const isLocalOnlyPhoneField = (field: RegistrationField) =>
  isRegistrationPhoneKey(field.key) && field.type !== 'tel';

export const configuredContact = (field: RegistrationField) =>
  field.enabled && ((field.key === 'email' && field.type === 'email') ||
    (isRegistrationPhoneKey(field.key) && field.type === 'tel'));
