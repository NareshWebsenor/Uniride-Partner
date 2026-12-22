import type { RegistrationField, VehicleField, VehicleOptions } from '@/interface/driverRegistration.type';
import type { TranslationKey } from '@/hooks/useAppTranslation';
import { isLocalOnlyPhoneField } from './registrationContact';

export type RegistrationCategory<T> = {
  id: string;
  titleKey?: TranslationKey;
  label?: string;
  fields: T[];
};
const documents = [
  'driving_licence', 'government_id', 'address_proof', 'driver_permit',
  'background_check', 'medical_certificate', 'training_certificate', 'work_authorization',
] as const;
type DriverCategoryId = typeof documents[number] | 'profile_photo' | 'bank' | 'payment' | 'personal';
function driverCategory(key: string): DriverCategoryId {
  if (key === 'profile_photo') return 'profile_photo';
  if (['licence_number', 'licence_expires_on', 'licence_front'].includes(key)) return 'driving_licence';
  const document = documents.find(prefix => key === prefix || key.startsWith(`${prefix}_`));
  if (document) return document;
  if (/^bank_/.test(key) || ['account_holder_name', 'account_number', 'iban', 'iban_code'].includes(key)) return 'bank';
  if (key === 'tax_id') return 'payment';
  return 'personal';
}
/** Categories only organize returned fields; they never add inputs or document parts. */
export function groupDriverFields(fields: RegistrationField[]): RegistrationCategory<RegistrationField>[] {
  const groups = new Map<string, RegistrationCategory<RegistrationField>>();
  for (const field of fields) {
    if (!field.enabled || (field.key === 'email' && field.type !== 'email') || field.key === 'accept_terms' || isLocalOnlyPhoneField(field)) continue;
    const id = driverCategory(field.key);
    const group: RegistrationCategory<RegistrationField> = groups.get(id) ?? {
      id, titleKey: `driverRegistration.categories.${id}`, fields: [],
      ...(id === 'profile_photo' ? { label: field.label } : {}),
    };
    group.fields.push(field);
    groups.set(id, group);
  }
  return [...groups.values()];
}
export function groupVehicleFields(options: VehicleOptions): RegistrationCategory<VehicleField>[] {
  const model: RegistrationCategory<VehicleField> = {
    id: 'model', titleKey: 'driverRegistration.categories.model', fields: [],
  };
  const groups = [model];
  for (const field of options.form) {
    if (field.group === 'document' || field.key === 'images') {
      groups.push({ id: field.key, label: field.label, fields: [field] });
    } else {
      model.fields.push(field);
    }
  }
  return groups;
}
/** Fixed catalog/registration/amenity errors belong only to Vehicle Model. */
export function vehicleCategoryErrors(
  category: RegistrationCategory<VehicleField>, errors: Record<string, string>,
): Record<string, string> {
  const keys = new Set(category.fields.map(field => field.group === 'detail'
    ? `details.${field.key}` : field.key === 'color' ? 'colour'
      : field.key === 'manufacturing_year' ? 'year' : field.key));
  if (category.id === 'model') {
    ['type_id', 'brand_id', 'model_id', 'category_id', 'fuel_type_id', 'registration_number', 'amenity_ids'].forEach(key => keys.add(key));
  }
  return Object.fromEntries(Object.entries(errors).filter(([key]) => keys.has(key) ||
    category.fields.some(field => field.group === 'document' && key.startsWith(`documents.${field.key}.`))));
}
