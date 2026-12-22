export type ApplicationState = 'invited' | 'changes_requested' | 'pending_review' | 'activation_pending' | 'active';
export type EditableState = 'invited' | 'changes_requested';
export type DriveMode = 'fleet_partner' | 'own_vehicle';
export type FileAnswer = { name: string; expires_on?: string };
export type AddressAnswer = { line1: string; line2?: string; city: string; region?: string; postcode?: string; country: string };
export type Answer = string | boolean | FileAnswer | AddressAnswer;
export type Answers = Record<string, Answer>;
export type RegistrationField = {
  key: string; label: string; type: 'text' | 'email' | 'tel' | 'number' | 'date' | 'select' | 'checkbox' | 'address' | 'file';
  required: boolean; enabled: boolean; options: string[]; expiry: boolean;
  validation?: { minLength?: number; maxLength?: number; minDigits?: number; maxDigits?: number; min?: number; max?: number; pattern?: string; patternMessage?: string };
};
export type PreferredService = 'ride' | 'chauffeur';
export type PreferredDriverType = 'salary' | 'salary_commission' | 'freelance';
export type PreferencesResponse = { preferred_services: PreferredService[]; preferred_driver_type: PreferredDriverType };
export type VehicleDocumentPart = 'number' | 'issue_date' | 'valid_until' | 'file' | 'authority' | 'provider' | 'policy_type' | 'coverage_amount';
export type VehicleDocument = Partial<Record<VehicleDocumentPart, string | number>>;
export type VehicleField = {
  key: string; group: 'basic' | 'document' | 'detail'; label: string;
  required: boolean; parts: VehicleDocumentPart[];
};
export type Vehicle = {
  model_id: string; category_id: string; fuel_type_id?: string; registration_number: string;
  colour?: string; year?: number; images?: string[]; amenity_ids?: string[];
  documents?: Record<string, VehicleDocument>; details?: Record<string, string | number>;
};
export type VehicleDraft = {
  type_id: string; brand_id: string; model_id: string; category_id?: string; fuel_type_id: string;
  year: string; registration_number: string; colour: string;
  images: string[]; amenity_ids: string[];
  documents: Record<string, VehicleDocument>; details: Record<string, string | number>;
};
export type VehicleCategory = {
  category_id: string;
  name: string;
  booking_tier?: string;
  image_url?: string | null;
};
export type VehicleOptions = {
  types: { type_id: string; name: string; image_url?: string | null }[];
  brands: { brand_id: string; type_id: string; name: string; image_url?: string | null }[];
  models: {
    model_id: string; brand_id: string; type_id: string; name: string;
    image_url?: string | null; passenger_capacity: number; luggage_capacity: number;
    fuel_types: { fuel_type_id: string; name: string; image_url?: string | null }[];
  }[];
  categories: VehicleCategory[];
  form: VehicleField[];
  amenities: { amenity_id: string; name: string; icon_url: string | null }[];
};
export type RegistrationForm = {
  application_id: string; state: ApplicationState; source: string; email: string;
  driver_type: null; drive_mode: DriveMode | null; vehicle: Vehicle | null;
  form_version: number; expires_at: string; reason: string | null; answers: Answers; fields: RegistrationField[];
  fleet_required?: boolean; driver_fields_submitted?: boolean;
  vehicle_form?: VehicleField[];
  preferred_services?: PreferredService[];
  preferred_driver_type?: PreferredDriverType | null;
  password_set?: boolean; terms_accepted?: boolean; phone_required?: boolean; phone_verified?: boolean;
};
export type VerifyResponse =
  | {
      state: EditableState;
      application_id: string;
      token: string;
      phone_required: boolean;
      phone_verified: boolean;
      reason: string | null;
    }
  | { state: 'pending_review' | 'activation_pending' | 'active'; application_id: string };
export type EmailCodeResponse = { message: string; expires_in: number; email_sent: boolean; development_code?: string };
export type EmailCodePayload = { email: string };
export type PhoneCodeResponse = { phone: string; development_code?: string; expires_in?: number };
export type PhoneVerifyResponse = { phone: string; phone_verified: true };
export type DriveModeResponse = { drive_mode: DriveMode };
export type SaveVehicleResponse = { id: string; state: 'pending_review' };
export type SubmitPayload = { token: string; answers: Answers; accept_terms: true; contactKeys?: string[] };
export type SubmitResponse =
  | { id: string; state: 'pending_review'; fleet_required: false }
  | { id: string; state: EditableState; fleet_required: true };
export type DriverLoginResponse = {
  session: string; token_type: 'Bearer'; expires_in: number;
  user: { id: string; driver_id: string; email: string; name: string; actor_type: 'driver'; permissions: string[]; mfa_required: boolean };
};
export type DriverFileRef = { name: string; url: string };
export type DriverLicence = {
  number?: string | null;
  expires_on?: string | null;
  expiry_status?: string | null;
  issue_date?: string | null;
  authority?: string | null;
  file?: DriverFileRef | null;
};
export type DriverProfileDocument = {
  key: string;
  label?: string | null;
  number?: string | null;
  issue_date?: string | null;
  valid_until?: string | null;
  authority?: string | null;
  file?: DriverFileRef | null;
  expiry_status?: string | null;
};
export type DriverVehicleInsurance = {
  provider?: string | null;
  expires_on?: string | null;
  expiry_status?: string | null;
};
export type DriverProfileVehicle = {
  vehicle_id?: string;
  code?: string | null;
  name?: string | null;
  brand?: string | null;
  model?: string | null;
  category?: string | null;
  registration_number?: string | null;
  color?: string | null;
  year?: number | null;
  level?: string | null;
  passenger_capacity?: number | null;
  luggage_capacity?: number | null;
  operational_status?: string | null;
  image_url?: string | null;
  insurance?: DriverVehicleInsurance | null;
  next_service_date?: string | null;
};
export type DriverAddress = {
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postcode?: string | null;
  country: string;
};
export type DriverAvailabilityStatus = 'available' | 'offline' | 'on_trip';

export function isDriverAvailabilityStatus(value: unknown): value is DriverAvailabilityStatus {
  return value === 'available' || value === 'offline' || value === 'on_trip';
}

export type DriverProfile = {
  id: string; driver_id?: string; code?: string; email: string; name: string;
  first_name?: string; last_name?: string; phone?: string | null;
  date_of_birth?: string | null; gender?: string | null; gender_options?: string[];
  photo?: DriverFileRef | null;
  status?: string; availability?: DriverAvailabilityStatus; availability_changed_at?: string | null;
  driver_type?: string; drive_mode?: string | null;
  service_eligibility?: string[]; member_since?: string | null;
  licence?: DriverLicence | null;
  address?: DriverAddress | null;
  emergency_contact?: string | Record<string, unknown> | null;
  bank_account?: Record<string, unknown> | null;
  tax_id?: string | null;
  documents?: DriverProfileDocument[];
  vehicle?: DriverProfileVehicle | null;
  other_vehicles?: DriverProfileVehicle[];
  zones?: unknown[];
  compensation?: Record<string, unknown> | null;
  preferences?: { services?: string[]; driver_type?: string | null } | null;
};
export type RegistrationCredential = {
  token: string; applicationId: string; email: string; expiresAt?: string;
  phoneRequired?: boolean; phoneVerified?: boolean; phone?: string;
  correctionReason?: string; passwordSet?: boolean; driveMode?: DriveMode; driveModeSet?: boolean;
};
