import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { DRIVER_API_URL, DRIVER_WORKSPACE } from '@/service/config';
import type { Answers, Answer, DriveMode, RegistrationForm, VehicleDraft, PreferredService, PreferredDriverType } from '@/interface/driverRegistration.type';
import type { LocalUpload } from '@/interface/driverOnboarding.type';
import { logger } from '@/utils/logger';

const STORAGE_KEY = `driver-registration-draft:${DRIVER_WORKSPACE}:${DRIVER_API_URL}`;
export type SubmittedDocument = { key: string; label: string; uploaded: boolean };
export type SubmissionSummary = { name: string; documents: SubmittedDocument[] };
export type RegistrationDraft = {
  summary?: SubmissionSummary;
  applicationId: string; email: string; revision: string;
  answers: Answers; driveMode: DriveMode | null; vehicle: VehicleDraft | null;
  services: PreferredService[]; driverType: PreferredDriverType | null;
  status: 'editing' | 'pending_review' | 'activation_pending';
};
type State = {
  uploadPreviewToken: string | null;
  uploadPreviews: Record<string, Pick<LocalUpload, 'uri' | 'mime'>>;
  draft: RegistrationDraft | null; storageError: boolean;
  updateAnswer: (key: string, value: Answer | undefined) => void;
  setDriveMode: (mode: DriveMode) => void;
  setVehicle: (vehicle: VehicleDraft) => void;
  setServices: (services: PreferredService[]) => void;
  setDriverType: (driverType: PreferredDriverType) => void;
};
let writes = Promise.resolve();
function persistDraft() {
  const snapshot = useRegistrationStore.getState().draft;
  writes = writes.then(async () => {
    try {
      if (snapshot) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      else await AsyncStorage.removeItem(STORAGE_KEY);
      useRegistrationStore.setState({ storageError: false });
    } catch {
      useRegistrationStore.setState({ storageError: true });
      logger.warn('registration.draft_save_failed', { scope: 'registration' });
    }
  });
  return writes;
}
export const useRegistrationStore = create<State>((set) => ({
  draft: null, storageError: false, uploadPreviewToken: null, uploadPreviews: {},
  updateAnswer: (key, value) => {
    set(state => {
      if (!state.draft) return state;
      const answers = { ...state.draft.answers };
      if (value === undefined) delete answers[key]; else answers[key] = value;
      return { draft: { ...state.draft, answers } };
    });
    void persistDraft();
  },
  setDriveMode: driveMode => {
    set(state => ({ draft: state.draft ? { ...state.draft, driveMode, driverType: driveMode === 'own_vehicle' && state.draft.driverType === 'salary' ? null : state.draft.driverType } : null }));
    void persistDraft();
  },
  setServices: services => {
    set(state => ({ draft: state.draft ? { ...state.draft, services } : null }));
    void persistDraft();
  },
  setDriverType: driverType => {
    set(state => ({ draft: state.draft ? { ...state.draft, driverType } : null }));
    void persistDraft();
  },
  setVehicle: vehicle => {
    set(state => ({ draft: state.draft ? { ...state.draft, vehicle } : null }));
    void persistDraft();
  },
}));

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isSubmittedDocument(value: unknown): value is SubmittedDocument {
  return record(value) && typeof value.key === 'string' && typeof value.label === 'string' && typeof value.uploaded === 'boolean';
}
function answer(value: unknown): value is Answer {
  if (typeof value === 'string' || typeof value === 'boolean') return true;
  if (!record(value)) return false;
  return Object.values(value).every(part => typeof part === 'string') &&
    (typeof value.name === 'string' || ['line1', 'city', 'country'].every(key => typeof value[key] === 'string'));
}
function vehicleDraft(value: unknown): value is VehicleDraft {
  if (!record(value) || !record(value.documents) || !record(value.details)) return false;
  return ['type_id', 'brand_id', 'model_id', 'fuel_type_id', 'year', 'registration_number', 'colour']
    .every(key => typeof value[key] === 'string') &&
    (value.category_id === undefined || typeof value.category_id === 'string') &&
    Array.isArray(value.images) && value.images.every(item => typeof item === 'string') &&
    Array.isArray(value.amenity_ids) && value.amenity_ids.every(item => typeof item === 'string') &&
    Object.values(value.documents).every(doc => record(doc) && Object.values(doc).every(scalar)) &&
    Object.values(value.details).every(scalar);
}
const scalar = (value: unknown) => typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
const service = (value: unknown): value is PreferredService => value === 'ride' || value === 'chauffeur';
const driverType = (value: unknown): value is PreferredDriverType => value === 'salary' || value === 'salary_commission' || value === 'freelance';
export async function restoreRegistrationDraft() {
  await writes;
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) { useRegistrationStore.setState({ draft: null }); return; }
  try {
    const value: unknown = JSON.parse(raw);
    if (!record(value) || typeof value.applicationId !== 'string' || typeof value.email !== 'string' ||
      typeof value.revision !== 'string' || !record(value.answers) || !Object.values(value.answers).every(answer) ||
      !['editing', 'pending_review', 'activation_pending'].includes(String(value.status)) ||
      !(value.driveMode === null || value.driveMode === 'fleet_partner' || value.driveMode === 'own_vehicle') ||
      !(value.vehicle === null || vehicleDraft(value.vehicle))) throw new Error('invalid_draft');
    const draft: RegistrationDraft = {
      applicationId: value.applicationId, email: value.email, revision: value.revision,
      answers: Object.fromEntries(Object.entries(value.answers).filter((entry): entry is [string, Answer] => answer(entry[1]))),
      driveMode: value.driveMode, vehicle: value.vehicle,
      services: Array.isArray(value.services) ? value.services.filter(service) : [],
      driverType: driverType(value.driverType) && !(value.driveMode === 'own_vehicle' && value.driverType === 'salary') ? value.driverType : null,
      ...(record(value.summary) && typeof value.summary.name === 'string' && Array.isArray(value.summary.documents) &&
        value.summary.documents.every(isSubmittedDocument)
        ? { summary: { name: value.summary.name, documents: value.summary.documents.filter(isSubmittedDocument) } } : {}),
      status: value.status === 'pending_review' ? 'pending_review' : value.status === 'activation_pending' ? 'activation_pending' : 'editing',
    };
    useRegistrationStore.setState({ draft, storageError: false });
  } catch {
    useRegistrationStore.setState({ draft: null, storageError: true });
    logger.warn('registration.draft_invalid', { scope: 'registration' });
  }
}
export async function beginRegistrationDraft(form: RegistrationForm) {
  await restoreRegistrationDraft();
  const previous = useRegistrationStore.getState().draft;
  // Admin edits/reasons/schema changes invalidate the old local baseline.
  const revision = JSON.stringify([form.form_version, form.fields, form.answers, form.reason, form.vehicle_form]);
  const reusable = previous?.applicationId === form.application_id && previous.email === form.email &&
    previous.revision === revision && previous.status === 'editing';
  useRegistrationStore.setState({ draft: reusable ? previous : {
    applicationId: form.application_id, email: form.email, revision,
    answers: { ...form.answers },
    services: form.preferred_services ?? [],
    driverType: form.drive_mode === 'own_vehicle' && form.preferred_driver_type === 'salary' ? null : form.preferred_driver_type ?? null,
    driveMode: form.drive_mode, vehicle: null, status: 'editing',
  } });
  await persistDraft();
}
export async function saveRegistrationStatus(applicationId: string, email: string, status: 'pending_review' | 'activation_pending', summary?: SubmissionSummary) {
  const previous = useRegistrationStore.getState().draft;
  const retained = summary ?? (previous?.applicationId === applicationId && previous.email === email ? previous.summary : undefined);
  useRegistrationStore.setState({ uploadPreviewToken: null, uploadPreviews: {}, draft: { ...(retained ? { summary: retained } : {}), applicationId, email, status, revision: '', answers: {}, driveMode: null, vehicle: null, services: [], driverType: null } });
  await persistDraft();
}
export async function clearRegistrationDraft() {
  useRegistrationStore.setState({ draft: null, uploadPreviewToken: null, uploadPreviews: {} });
  await persistDraft();
}

/** Explicit detail Submit waits for durable local storage; no registration API call. */
export async function saveCurrentRegistrationDraft(): Promise<boolean> {
  await persistDraft();
  return !useRegistrationStore.getState().storageError;
}

/** Session-only preview metadata. Never serialized into drafts or API answers. */
export function rememberRegistrationUpload(token: string, name: string, file: LocalUpload) {
  useRegistrationStore.setState(state => ({
    uploadPreviewToken: token,
    uploadPreviews: {
      ...(state.uploadPreviewToken === token ? state.uploadPreviews : {}),
      [name]: { uri: file.uri, mime: file.mime },
    },
  }));
}
