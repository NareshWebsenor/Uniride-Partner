import { groupDriverFields, groupVehicleFields, vehicleCategoryErrors } from '@/utils/registrationCategories';
import type { RegistrationField, VehicleOptions } from '@/interface/driverRegistration.type';
const field = (key: string, enabled = true): RegistrationField => ({
  key, label: key, enabled, required: false, type: 'text', options: [], expiry: false,
});
test('groups only returned enabled fields, keeping category and within-category order', () => {
  const groups = groupDriverFields([
    field('licence_front'), field('first_name'), field('licence_number'),
    field('government_id_file', false), field('email'), field('phone'),
    field('profile_photo'), field('bank_account'), field('custom_question'),
  ]);
  expect(groups.map(group => group.id)).toEqual(['driving_licence', 'personal', 'profile_photo', 'bank']);
  expect(groups[0].fields.map(item => item.key)).toEqual(['licence_front', 'licence_number']);
  expect(groups[1].fields.map(item => item.key)).toEqual(['first_name', 'custom_question']);
  expect(groups[3].fields.map(item => item.key)).toEqual(['bank_account']);
  expect(groupDriverFields([])).toEqual([]);
  expect(groupDriverFields([field('first_name')]).some(group => group.id === 'bank')).toBe(false);
});
test('all configured document families group their returned parts without inventing front/back', () => {
  const documents = ['government_id', 'address_proof', 'driver_permit', 'background_check', 'medical_certificate', 'training_certificate', 'work_authorization'];
  for (const key of documents) {
    const [group] = groupDriverFields([field(`${key}_number`), field(`${key}_authority`)]);
    expect(group.id).toBe(key);
    expect(group.fields).toHaveLength(2);
  }
});
const options: VehicleOptions = { types: [], brands: [], models: [], categories: [], amenities: [], form: [
  { key: 'insurance', label: 'Custom policy', group: 'document', required: true, parts: ['number'] },
  { key: 'color', label: 'Colour', group: 'basic', required: true, parts: [] },
  { key: 'images', label: 'Photos', group: 'basic', required: false, parts: [] },
] };
test('vehicle model has fixed choices and returned basics; documents retain exact parts and labels', () => {
  const groups = groupVehicleFields(options);
  expect(groups.map(group => group.id)).toEqual(['model', 'insurance', 'images']);
  expect(groups[0].fields.map(item => item.key)).toEqual(['color']);
  expect(groups[1].label).toBe('Custom policy');
  expect(groups[1].fields[0].parts).toEqual(['number']);
  expect(groupVehicleFields({ ...options, form: [] }).map(group => group.id)).toEqual(['model']);
});
test('detail validation does not require completing other vehicle categories first', () => {
  const errors = { model_id: 'required', colour: 'required', 'documents.insurance.number': 'required', images: 'invalid' };
  const [model, insurance, images] = groupVehicleFields(options);
  expect(vehicleCategoryErrors(model, errors)).toEqual({ model_id: 'required', colour: 'required' });
  expect(vehicleCategoryErrors(insurance, errors)).toEqual({ 'documents.insurance.number': 'required' });
  expect(vehicleCategoryErrors(images, errors)).toEqual({ images: 'invalid' });
});
