import type {
  DriverAddress,
  DriverProfile,
} from '@/interface/driverRegistration.type';
import type { UpdateDriverProfilePayload } from '@/service/rest/driverProfile';
import { parseLocalDate } from '@/utils/driverOnboarding';

export type AddressFormValues = {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
};

export type EditProfileFormValues = {
  phone: string;
  emergency_contact: string;
  date_of_birth: string;
  gender: string;
  address: AddressFormValues;
};

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function initialEmergencyContact(profile: DriverProfile | null | undefined): string {
  const raw = profile?.emergency_contact;
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    const parts = [str(rec.name), str(rec.phone)].filter(Boolean);
    return parts.join(' – ');
  }
  return '';
}

function normalizeAddressForm(addr: DriverAddress | null | undefined): AddressFormValues {
  return {
    line1: str(addr?.line1),
    line2: str(addr?.line2),
    city: str(addr?.city),
    region: str(addr?.region),
    postcode: str(addr?.postcode),
    country: str(addr?.country).toUpperCase(),
  };
}

export function initialEditProfileForm(
  profile: DriverProfile | null | undefined,
): EditProfileFormValues {
  return {
    phone: str(profile?.phone),
    emergency_contact: initialEmergencyContact(profile),
    date_of_birth: str(profile?.date_of_birth),
    gender: str(profile?.gender),
    address: normalizeAddressForm(profile?.address),
  };
}

function buildCompleteAddress(values: AddressFormValues): DriverAddress {
  const line1 = values.line1.trim();
  const line2 = values.line2.trim();
  const city = values.city.trim();
  const region = values.region.trim();
  const postcode = values.postcode.trim();
  const country = values.country.trim().toUpperCase();
  return {
    line1,
    ...(line2 ? { line2 } : {}),
    city,
    ...(region ? { region } : {}),
    ...(postcode ? { postcode } : {}),
    country,
  };
}

function addressChanged(
  initial: AddressFormValues,
  current: AddressFormValues,
): boolean {
  return (
    initial.line1 !== current.line1.trim() ||
    initial.line2 !== current.line2.trim() ||
    initial.city !== current.city.trim() ||
    initial.region !== current.region.trim() ||
    initial.postcode !== current.postcode.trim() ||
    initial.country !== current.country.trim().toUpperCase()
  );
}

/** Builds a partial PATCH /v1/driver/me payload containing only changed fields. */
export function buildProfilePatch(
  profile: DriverProfile | null | undefined,
  form: EditProfileFormValues,
): UpdateDriverProfilePayload {
  const base = initialEditProfileForm(profile);
  const patch: UpdateDriverProfilePayload = {};

  if (form.phone.trim() !== base.phone) {
    patch.phone = form.phone.trim();
  }
  if (form.emergency_contact.trim() !== base.emergency_contact) {
    patch.emergency_contact = form.emergency_contact.trim();
  }
  if (form.date_of_birth.trim() !== base.date_of_birth) {
    patch.date_of_birth = form.date_of_birth.trim();
  }
  if (form.gender.trim() !== base.gender) {
    patch.gender = form.gender.trim();
  }
  if (addressChanged(base.address, form.address)) {
    patch.address = buildCompleteAddress(form.address);
  }
  return patch;
}

export type EditProfileValidationErrorKey =
  | 'menuProfile.emptyPatch'
  | 'menuProfile.invalidPhone'
  | 'menuProfile.invalidDob'
  | 'menuProfile.invalidAddress';

export function validateProfilePatch(
  patch: UpdateDriverProfilePayload,
  now = new Date(),
): EditProfileValidationErrorKey | null {
  if (Object.keys(patch).length === 0) {
    return 'menuProfile.emptyPatch';
  }
  if (patch.phone !== undefined) {
    const digits = patch.phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return 'menuProfile.invalidPhone';
    }
  }
  if (patch.date_of_birth !== undefined) {
    const dob = parseLocalDate(patch.date_of_birth);
    if (!dob) return 'menuProfile.invalidDob';
    const beforeBirthday = now.getMonth() < dob.getMonth() ||
      (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
    const age = now.getFullYear() - dob.getFullYear() - Number(beforeBirthday);
    if (age < 16 || age > 100) return 'menuProfile.invalidDob';
  }
  if (patch.address !== undefined) {
    const { line1, city, country } = patch.address;
    if (!line1.trim() || !city.trim() || !/^[A-Z]{2}$/.test(country)) {
      return 'menuProfile.invalidAddress';
    }
  }
  return null;
}

// Never render arbitrary bank or compensation objects returned by a workspace.
function maskedSuffix(value: unknown) {
  const compact = str(value).replace(/[\s-]/g, '');
  if (compact.length <= 4) return '';
  return '••••' + compact.slice(-4);
}

export function profileDetails(profile: DriverProfile | null) {
  const bank = profile?.bank_account;
  const pay = profile?.compensation;
  const salary = pay?.base_salary ?? pay?.salary;
  const commission = pay?.commission_percent ?? pay?.commission_percentage;
  const zones = profile?.zones?.map(zone => {
    if (zone && typeof zone === 'object' && 'name' in zone) return str(zone.name);
    return str(zone);
  }).filter(Boolean).join(', ');
  return {
    zones,
    compensation: [
      str(pay?.label) || str(pay?.name),
      typeof salary === 'number' ? [salary, str(pay?.currency)].join(' ').trim() : '',
      typeof commission === 'number' ? `${commission}%` : '',
    ].filter(Boolean).join(' · '),
    bank: maskedSuffix(bank?.masked_account_number ?? bank?.account_number_masked ?? bank?.account_number),
    tax: maskedSuffix(profile?.tax_id),
  };
}
