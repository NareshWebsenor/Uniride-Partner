import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDriverRegistration } from '@/hooks/useDriverRegistration';
import { clearRegistrationDraft, useRegistrationStore } from '@/store/registrationStore';
import {
  clearRegistrationCredential,
  getRegistrationCredential,
  savePendingDriverSession,
  saveRegistrationCredential,
} from '@/service/driverSession';
import {
  loadRegistrationForm,
  loadVehicleOptions,
  saveRegistrationVehicle,
  setRegistrationDriveMode,
  submitRegistration,
  saveRegistrationPreferences,
} from '@/service/rest/auth';
import { DriverApiError } from '@/service/rest/driverClient';
import type {
  Answer,
  RegistrationField,
  RegistrationForm,
  VehicleDraft,
  VehicleOptions,
} from '@/interface/driverRegistration.type';
import { emptyVehicleDraft } from '@/utils/registrationVehicle';

const mockNavigation = { replace: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation }));
jest.mock('@/service/config', () => ({
  DRIVER_API_URL: 'https://test.invalid/v1',
  DRIVER_WORKSPACE: 'test',
}));
jest.mock('@/service/driverSession', () => ({
  getRegistrationCredential: jest.fn(),
  clearRegistrationCredential: jest.fn(),
  savePendingDriverSession: jest.fn(),
  saveRegistrationCredential: jest.fn(),
}));
jest.mock('@/service/rest/auth', () => ({
  loadRegistrationForm: jest.fn(),
  loadVehicleOptions: jest.fn(),
  saveRegistrationVehicle: jest.fn(),
  setRegistrationDriveMode: jest.fn(),
  saveRegistrationPreferences: jest.fn(),
  submitRegistration: jest.fn(),
}));

const credential = {
  passwordSet: true,
  token: 'registration-test-token',
  applicationId: 'application-1',
  email: 'test@example.invalid',
};
function form(): RegistrationForm {
  return {
    application_id: credential.applicationId,
    state: 'invited',
    source: 'self',
    email: credential.email,
    driver_type: null,
    drive_mode: null,
    vehicle: null,
    form_version: 1,
    expires_at: '2099-01-01T00:00:00Z',
    reason: null,
    answers: {},
    fields: [
      {
        key: 'first_name',
        label: 'First name',
        type: 'text',
        required: true,
        enabled: true,
        options: [],
        expiry: false,
      },
    ],
  };
}
const catalog: VehicleOptions = {
  categories: [{ category_id: 'sedan', name: 'Sedan' }],
  amenities: [],
  form: [
    { key: 'color', group: 'basic', label: 'Color', required: true, parts: [] },
    { key: 'manufacturing_year', group: 'basic', label: 'Year', required: true, parts: [] },
    { key: 'insurance', group: 'document', label: 'Insurance', required: true, parts: ['number', 'valid_until', 'file'] },
  ],
  types: [{ type_id: 'car', name: 'Car' }],
  brands: [{ brand_id: 'brand', type_id: 'car', name: 'Brand' }],
  models: [
    {
      model_id: 'model',
      brand_id: 'brand',
      type_id: 'car',
      name: 'Model',
      passenger_capacity: 4,
      luggage_capacity: 2,
      fuel_types: [],
    },
  ],
};
function vehicle(): VehicleDraft {
  return {
    ...emptyVehicleDraft(),
    type_id: 'car',
    brand_id: 'brand',
    model_id: 'model',
    category_id: 'sedan',
    year: '2022',
    registration_number: 'dl 01 ab 1234',
    colour: 'White',
    documents: {
      insurance: { number: 'POL-123', file: 'insurance.pdf', valid_until: '2099-12-31' },
    },
  };
}

let result: ReturnType<typeof useDriverRegistration>;
let tree: Renderer.ReactTestRenderer | undefined;
function Harness() {
  result = useDriverRegistration();
  return null;
}
const mount = async () => {
  await act(async () => {
    tree = Renderer.create(<Harness />);
  });
};
const next = async () => {
  await act(async () => result.next());
};
const choosePreferences = async () => {
  expect(result.step).toBe('services');
  await act(async () => useRegistrationStore.getState().setServices(['ride', 'chauffeur']));
  await next();
  expect(result.step).toBe('workPreference');
  await act(async () => useRegistrationStore.getState().setDriverType('freelance'));
  await next();
  expect(saveRegistrationPreferences).toHaveBeenLastCalledWith(credential.token, ['ride', 'chauffeur'], 'freelance');
};
const chooseFleetAndOpenForm = async () => {
  await act(async () => useRegistrationStore.getState().setDriveMode('fleet_partner'));
  await next();
  await choosePreferences();
  expect(result.step).toBe('form');
};
const fillPersonalAndReview = async () => {
  await act(async () =>
    useRegistrationStore.getState().updateAnswer('first_name', 'Test'),
  );
  await next();
  expect(result.step).toBe('review');
  await act(async () => result.setAgreed(true));
};

beforeEach(async () => {
  jest.clearAllMocks();
  await clearRegistrationDraft();
  await AsyncStorage.clear();
  useRegistrationStore.setState({ draft: null, storageError: false });
  jest.mocked(getRegistrationCredential).mockResolvedValue(credential);
  jest.mocked(saveRegistrationCredential).mockResolvedValue(undefined);
  jest.mocked(clearRegistrationCredential).mockResolvedValue(undefined);
  jest.mocked(loadRegistrationForm).mockResolvedValue(form());
  jest.mocked(loadVehicleOptions).mockResolvedValue(catalog);
  jest
    .mocked(setRegistrationDriveMode)
    .mockImplementation(async (_token, drive_mode) => ({ drive_mode }));
  jest
    .mocked(saveRegistrationPreferences)
    .mockImplementation(async (_token, preferred_services, preferred_driver_type) => ({ preferred_services, preferred_driver_type }));
  jest
    .mocked(saveRegistrationVehicle)
    .mockResolvedValue({ id: credential.applicationId, state: 'pending_review' });
  jest
    .mocked(submitRegistration)
    .mockResolvedValue({ id: credential.applicationId, state: 'pending_review', fleet_required: false });
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  await clearRegistrationDraft();
  jest.useRealTimers();
});

test('loads token-scoped form, starts at mode, and preserves local edits', async () => {
  await mount();
  expect(loadRegistrationForm).toHaveBeenCalledWith(credential.token);
  expect(saveRegistrationCredential).toHaveBeenCalledWith({
    ...credential,
    expiresAt: form().expires_at,
  });
  expect(result.step).toBe('mode');
  await act(async () =>
    useRegistrationStore.getState().updateAnswer('first_name', 'Local draft'),
  );
  await act(async () => tree?.unmount());
  useRegistrationStore.setState({ draft: null });
  await mount();
  expect(result.draft?.answers.first_name).toBe('Local draft');
  expect(mockNavigation.reset).not.toHaveBeenCalled();
});

test('company flow saves preferences, enforces Terms, and submits driver answers only', async () => {
  await mount();
  await chooseFleetAndOpenForm();
  await next();
  expect(result.step).toBe('form');
  expect(result.fieldErrors.first_name).toBeTruthy();

  await act(async () =>
    useRegistrationStore.getState().updateAnswer('first_name', 'Test'),
  );
  await next();
  expect(result.step).toBe('review');
  await next();
  expect(submitRegistration).not.toHaveBeenCalled();
  expect(result.error).toBeTruthy();

  await act(async () => result.setAgreed(true));
  await next();
  expect(submitRegistration).toHaveBeenCalledWith({
    token: credential.token,
    answers: { first_name: 'Test' },
    accept_terms: true,
  });
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  expect(savePendingDriverSession).toHaveBeenCalledWith(expect.objectContaining({
    token: credential.token,
    applicationId: credential.applicationId,
    email: credential.email,
  }));
  expect(clearRegistrationCredential).toHaveBeenCalledTimes(1);
  expect(useRegistrationStore.getState().draft?.status).toBe('pending_review');
  expect(mockNavigation.reset).toHaveBeenCalledWith({
    index: 0,
    routes: [
      {
        name: 'MainStack',
      },
    ],
  });
});

test.each<{ type: RegistrationField['type']; value: Answer }>([
  { type: 'text', value: 'wqdefr2344' },
  { type: 'date', value: '2099-11-30' },
  { type: 'email', value: 'contact@example.invalid' },
  { type: 'number', value: '42' },
  { type: 'select', value: 'Day' },
  { type: 'checkbox', value: true },
  { type: 'address', value: { line1: 'Road', city: 'Delhi', country: 'IN' } },
  { type: 'file', value: { name: 'licence.pdf', expires_on: '2099-11-30' } },
])(
  '$type correction clears only its stale error before Continue',
  async ({ type, value }) => {
    const response = form();
    response.fields.push({
      key: 'licence',
      label: 'Licence',
      type,
      required: true,
      enabled: true,
      options: ['Day'],
      expiry: true,
    });
    jest.mocked(loadRegistrationForm).mockResolvedValue(response);
    await mount();
    await chooseFleetAndOpenForm();
    expect(result.fieldErrors).toEqual({});
    await next();
    expect(result.fieldErrors.licence).toBeTruthy();
    const untouchedError = result.fieldErrors.first_name;
    await act(async () => result.updateAnswer('licence', value));
    expect(result.draft?.answers.licence).toEqual(value);
    expect(result.fieldErrors.licence).toBeUndefined();
    expect(result.fieldErrors.first_name).toBe(untouchedError);
    expect(result.step).toBe('form');
    await act(async () => result.updateAnswer('licence', undefined));
    expect(result.fieldErrors.licence).toBeUndefined();
    await next();
    expect(result.fieldErrors.licence).toBeTruthy();
    expect(result.step).toBe('form');
    expect(submitRegistration).not.toHaveBeenCalled();
  },
);

test.each([false, true])('own vehicle validates the complete category draft (fuel available: %s), submits driver before vehicle', async withFuel => {
  const options = {
    ...catalog,
    models: catalog.models.map(model => ({ ...model, fuel_types: withFuel ? [{ fuel_type_id: 'petrol', name: 'Petrol' }] : [] })),
  };
  jest.mocked(loadVehicleOptions).mockResolvedValue(options);
  await mount();
  await act(async () => useRegistrationStore.getState().setDriveMode('own_vehicle'));
  await next();
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  await choosePreferences();
  expect(result.step).toBe('form');
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  jest.mocked(submitRegistration).mockResolvedValueOnce({ id: credential.applicationId, state: 'invited', fleet_required: true });
  await fillPersonalAndReview();
  await next();
  expect(clearRegistrationCredential).not.toHaveBeenCalled();
  expect(result.step).toBe('vehicleFields');
  await next();
  expect(Object.keys(result.vehicleErrors).length).toBeGreaterThan(0);
  expect(saveRegistrationVehicle).not.toHaveBeenCalled();
  const completeVehicle = { ...vehicle(), fuel_type_id: withFuel ? 'petrol' : '' };
  await act(async () => result.updateVehicle(completeVehicle));
  jest.mocked(saveRegistrationVehicle).mockRejectedValueOnce(new DriverApiError(400, 'invalid_vehicle', 'The vehicle details are not valid.'));
  await next();
  expect(result.step).toBe('vehicleFields');
  expect(result.error).toBe('The vehicle details are not valid.');
  await next();
  expect(saveRegistrationVehicle).toHaveBeenLastCalledWith(credential.token, expect.objectContaining({
    model_id: 'model', category_id: 'sedan', registration_number: 'DL 01 AB 1234',
    colour: 'White', year: 2022, documents: completeVehicle.documents,
  }));
  expect(jest.mocked(saveRegistrationVehicle).mock.calls[1][1]).not.toHaveProperty('answers');
  expect(mockNavigation.reset).toHaveBeenCalled();
  expect(submitRegistration).toHaveBeenCalledTimes(1);
  expect(submitRegistration).toHaveBeenCalledWith({ token: credential.token, answers: { first_name: 'Test' }, accept_terms: true });
});

test('preferences require a service and work type, preserve Back selection, and clear Staff on Own Vehicle', async () => {
  await mount();
  await act(async () => useRegistrationStore.getState().setDriveMode('fleet_partner'));
  await next();
  await next();
  expect(result.step).toBe('services');
  expect(saveRegistrationPreferences).not.toHaveBeenCalled();
  await act(async () => useRegistrationStore.getState().setServices(['chauffeur']));
  await next();
  await next();
  expect(result.step).toBe('workPreference');
  expect(saveRegistrationPreferences).not.toHaveBeenCalled();
  await act(async () => useRegistrationStore.getState().setDriverType('salary'));
  await act(async () => { result.back(); });
  expect(result.step).toBe('services');
  expect(result.draft?.services).toEqual(['chauffeur']);
  await act(async () => { result.back(); });
  expect(result.step).toBe('mode');
  await act(async () => useRegistrationStore.getState().setDriveMode('own_vehicle'));
  expect(result.draft?.driverType).toBeNull();
  await next();
  await next();
  await next();
  expect(result.step).toBe('workPreference');
  expect(saveRegistrationPreferences).not.toHaveBeenCalled();
});

test('resumed form prefills services and work preference, including correction reason', async () => {
  jest.mocked(loadRegistrationForm).mockResolvedValue({
    ...form(), state: 'changes_requested', reason: 'Replace blurry licence',
    drive_mode: 'fleet_partner', preferred_services: ['chauffeur'], preferred_driver_type: 'salary_commission',
  });
  await mount();
  expect(result.step).toBe('services');
  expect(result.draft?.services).toEqual(['chauffeur']);
  expect(result.draft?.driverType).toBe('salary_commission');
  expect(result.form?.reason).toBe('Replace blurry licence');
  await next();
  await next();
  expect(saveRegistrationPreferences).toHaveBeenCalledWith(credential.token, ['chauffeur'], 'salary_commission');
  expect(result.step).toBe('form');
});

test('preference failure stays on work screen and duplicate taps issue one pending request', async () => {
  await mount();
  await act(async () => useRegistrationStore.getState().setDriveMode('fleet_partner'));
  await next();
  await act(async () => useRegistrationStore.getState().setServices(['ride']));
  await next();
  await act(async () => useRegistrationStore.getState().setDriverType('salary'));
  let rejectRequest!: (failure: Error) => void;
  jest.mocked(saveRegistrationPreferences).mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRequest = reject; }));
  await act(async () => { result.next(); result.next(); });
  expect(saveRegistrationPreferences).toHaveBeenCalledTimes(1);
  expect(result.busy).toBe(true);
  await act(async () => rejectRequest(new DriverApiError(400, 'validation_failed', 'Choose your preferences.')));
  expect(result.step).toBe('workPreference');
  expect(result.error).toBe('Choose your preferences.');
  expect(result.draft?.driverType).toBe('salary');
  await next();
  expect(result.step).toBe('form');
});

test.each([401, 409])(
  '%s submission failure clears registration token and requests fresh verification',
  async status => {
    jest
      .mocked(submitRegistration)
      .mockRejectedValueOnce(
        new DriverApiError(status, 'expired', 'Please verify your email again.'),
      );
    await mount();
    await chooseFleetAndOpenForm();
    await fillPersonalAndReview();
    await next();
    expect(clearRegistrationCredential).toHaveBeenCalledTimes(1);
    expect(mockNavigation.reset).toHaveBeenCalledWith({
      index: 0,
      routes: [
        {
          name: 'LoginScreen',
          params: {
            email: credential.email,
            register: true,
            notice: 'Please verify your email again.',
          },
        },
      ],
    });
    expect(useRegistrationStore.getState().draft?.status).toBe('editing');
  },
);

test('429 disables retry until server deadline and then permits submission', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-18T00:00:00Z'));
  jest
    .mocked(submitRegistration)
    .mockRejectedValueOnce(
      new DriverApiError(429, 'rate_limited', 'Wait briefly.', 3),
    );
  await mount();
  await chooseFleetAndOpenForm();
  await fillPersonalAndReview();
  await next();
  expect(result.cooldown).toBe(3);
  await next();
  expect(submitRegistration).toHaveBeenCalledTimes(1);
  expect(mockNavigation.reset).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(3100));
  await next();
  expect(submitRegistration).toHaveBeenCalledTimes(2);
  expect(mockNavigation.reset).toHaveBeenCalledTimes(1);
});

test('validation failure preserves editable draft and server message without success navigation', async () => {
  jest
    .mocked(submitRegistration)
    .mockRejectedValueOnce(
      new DriverApiError(
        400,
        'validation_failed',
        'Driving licence is required.',
      ),
    );
  await mount();
  await chooseFleetAndOpenForm();
  await fillPersonalAndReview();
  await next();
  expect(result.error).toBe('Driving licence is required.');
  expect(result.busy).toBe(false);
  expect(mockNavigation.reset).not.toHaveBeenCalled();
  expect(clearRegistrationCredential).not.toHaveBeenCalled();
  expect(useRegistrationStore.getState().draft?.status).toBe('editing');
});

test('missing secure credential goes to verification without loading personal form', async () => {
  jest.mocked(getRegistrationCredential).mockResolvedValueOnce(null);
  await mount();
  expect(loadRegistrationForm).not.toHaveBeenCalled();
  expect(mockNavigation.replace).toHaveBeenCalledWith(
    'LoginScreen',
    expect.objectContaining({ register: true }),
  );
});

test.each(['pending_review', 'activation_pending'] as const)(
  'server terminal state %s bypasses editing',
  async state => {
    jest.mocked(loadRegistrationForm).mockResolvedValueOnce({ ...form(), state });
    await mount();
    expect(result.form).toBeNull();
    expect(mockNavigation.replace).toHaveBeenCalledWith(
      'MainStack',
    );
    expect(savePendingDriverSession).toHaveBeenCalledWith(expect.objectContaining({
      token: credential.token,
      applicationId: credential.applicationId,
      email: credential.email,
    }));
    expect(clearRegistrationCredential).toHaveBeenCalledTimes(1);
    expect(submitRegistration).not.toHaveBeenCalled();
  },
);

test.each(['invited', 'changes_requested'] as const)('resumes saved driver fields in %s at vehicle step', async state => {
  jest.mocked(loadRegistrationForm).mockResolvedValue({ ...form(), state,
    drive_mode: 'own_vehicle', fleet_required: true, driver_fields_submitted: true,
    answers: { first_name: 'Server' }, terms_accepted: true });
  await mount();
  expect(result.step).toBe('vehicleFields');
  expect(result.draft?.answers.first_name).toBe('Server');
  expect(loadVehicleOptions).toHaveBeenCalledTimes(1);
  expect(submitRegistration).not.toHaveBeenCalled();
  expect(clearRegistrationCredential).not.toHaveBeenCalled();
});
test('vehicle GET retry does not resubmit accepted driver fields or clear invitation', async () => {
  await mount();
  await chooseFleetAndOpenForm();
  await fillPersonalAndReview();
  // Server flag is authoritative even if the local mode snapshot differs.
  jest.mocked(submitRegistration).mockResolvedValueOnce({ id: credential.applicationId, state: 'changes_requested', fleet_required: true });
  jest.mocked(loadVehicleOptions).mockRejectedValueOnce(new DriverApiError(503, 'unavailable'));
  await next();
  expect(result.step).toBe('review');
  expect(result.error).toBeTruthy();
  expect(clearRegistrationCredential).not.toHaveBeenCalled();
  await next();
  expect(result.step).toBe('vehicleFields');
  expect(submitRegistration).toHaveBeenCalledTimes(1);
  expect(loadVehicleOptions).toHaveBeenCalledTimes(2);
});
test('fleet_required false finishes even when local mode is Own Vehicle', async () => {
  await mount();
  await act(async () => useRegistrationStore.getState().setDriveMode('own_vehicle'));
  await next();
  await choosePreferences();
  await fillPersonalAndReview();
  await next();
  expect(loadVehicleOptions).not.toHaveBeenCalled();
  expect(saveRegistrationVehicle).not.toHaveBeenCalled();
  expect(mockNavigation.reset).toHaveBeenCalled();
});
