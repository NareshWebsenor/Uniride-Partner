import type { RegistrationForm, VehicleOptions } from '@/interface/driverRegistration.type';
import type { RegistrationDraft, SubmissionSummary } from '@/store/registrationStore';

/** Retain display labels/counts only; document contents/numbers are not copied. */
export function registrationSummary(form: RegistrationForm, draft: RegistrationDraft, options?: VehicleOptions | null): SubmissionSummary {
  const name = [draft.answers.first_name, draft.answers.last_name]
    .filter(value => typeof value === 'string').join(' ');
  const documents = form.fields.filter(field => field.enabled && field.type === 'file')
    .map(field => {
      const answer = draft.answers[field.key];
      return { key: field.key, label: field.label,
        uploaded: typeof answer === 'object' && answer !== null && 'name' in answer && Boolean(answer.name) };
    });
  if (draft.driveMode === 'own_vehicle') {
    for (const field of options?.form ?? []) {
      if (field.group !== 'document') continue;
      documents.push({ key: 'vehicle.' + field.key, label: field.label,
        uploaded: field.parts.some(part => {
          const value = draft.vehicle?.documents[field.key]?.[part];
          return typeof value === 'number' || (typeof value === 'string' && value.trim().length > 0);
        }) });
    }
  }
  return { name, documents };
}
