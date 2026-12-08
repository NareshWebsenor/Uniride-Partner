import type { Answer, ApplicationState, RegistrationField, RegistrationForm, Vehicle, VehicleOptions, VehicleField, VehicleDocument, VehicleDocumentPart, PreferredService, PreferredDriverType } from '@/interface/driverRegistration.type';
import { DriverApiError } from './driverClient';

export const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
export const str = (v: unknown): v is string => typeof v === "string";
export const text = (v: unknown): v is string => str(v) && v.trim().length > 0;
export const number = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
export const state = (v: unknown): v is ApplicationState =>
  v === "invited" ||
  v === "changes_requested" ||
  v === "pending_review" ||
  v === "activation_pending" ||
  v === "active";
export const nullableText = (v: unknown) => v === null || str(v);
const file = (v: unknown): v is { name: string; expires_on?: string } =>
  record(v) &&
  text(v.name) &&
  (v.expires_on === undefined || str(v.expires_on));
function answer(v: unknown): v is Answer {
  return (
    str(v) ||
    typeof v === "boolean" ||
    file(v) ||
    (record(v) &&
      str(v.line1) &&
      str(v.city) &&
      str(v.country) &&
      ["line2", "region", "postcode"].every(
        (key) => v[key] === undefined || str(v[key]),
      ))
  );
}
function field(v: unknown): v is RegistrationField {
  if (
    !record(v) ||
    !text(v.key) ||
    !str(v.label) ||
    !str(v.type) ||
    ![
      "text",
      "email",
      "tel",
      "number",
      "date",
      "select",
      "checkbox",
      "address",
      "file",
    ].includes(v.type) ||
    typeof v.required !== "boolean" ||
    typeof v.enabled !== "boolean" ||
    typeof v.expiry !== "boolean" ||
    !Array.isArray(v.options) ||
    !v.options.every(str)
  )
    return false;
  if (v.validation !== undefined) {
    if (!record(v.validation)) return false;
    const validation = v.validation;
    if (
      !["minLength", "maxLength", "minDigits", "maxDigits", "min", "max"].every(
        (key) => validation[key] === undefined || number(validation[key]),
      ) ||
      !["pattern", "patternMessage"].every(
        (key) => validation[key] === undefined || str(validation[key]),
      )
    )
      return false;
  }
  return true;
}
export const preferredService = (v: unknown): v is PreferredService => v === 'ride' || v === 'chauffeur';
export const preferredDriverType = (v: unknown): v is PreferredDriverType =>
  v === 'salary' || v === 'salary_commission' || v === 'freelance';
const documentParts: VehicleDocumentPart[] = [
  'number', 'issue_date', 'valid_until', 'file', 'authority', 'provider', 'policy_type', 'coverage_amount',
];
function vehicleField(v: unknown): v is VehicleField {
  return record(v) && text(v.key) && str(v.label) && typeof v.required === 'boolean' &&
    (v.group === 'basic' || v.group === 'document' || v.group === 'detail') &&
    Array.isArray(v.parts) && v.parts.every(part => documentParts.some(allowed => allowed === part)) &&
    new Set(v.parts).size === v.parts.length;
}
function vehicleFieldList(v: unknown): v is VehicleField[] {
  return Array.isArray(v) && v.every(vehicleField) && new Set(v.map(item => item.key)).size === v.length;
}
function document(v: unknown): v is VehicleDocument {
  return record(v) && Object.entries(v).every(([key, value]) =>
    documentParts.some(part => part === key) && (key === 'coverage_amount' ? number(value) : str(value)));
}
function vehicle(v: unknown): v is Vehicle {
  return record(v) && text(v.model_id) && text(v.category_id) && str(v.registration_number) &&
    (v.fuel_type_id === undefined || str(v.fuel_type_id)) &&
    (v.year === undefined || number(v.year)) &&
    (v.colour === undefined || str(v.colour)) &&
    (v.images === undefined || (Array.isArray(v.images) && v.images.every(text))) &&
    (v.amenity_ids === undefined || (Array.isArray(v.amenity_ids) && v.amenity_ids.every(text))) &&
    (v.documents === undefined || (record(v.documents) && Object.values(v.documents).every(document))) &&
    (v.details === undefined || (record(v.details) && Object.values(v.details).every(value => str(value) || number(value))));
}
export function normalizeVehicle(v: unknown): Vehicle | null {
  if (!vehicle(v)) return null;
  return {
    model_id: v.model_id,
    category_id: v.category_id,
    registration_number: v.registration_number,
    ...(v.fuel_type_id !== undefined ? { fuel_type_id: v.fuel_type_id } : {}),
    ...(v.year !== undefined ? { year: v.year } : {}),
    ...(v.colour !== undefined ? { colour: v.colour } : {}),
    ...(v.images !== undefined ? { images: v.images } : {}),
    ...(v.amenity_ids !== undefined ? { amenity_ids: v.amenity_ids } : {}),
    ...(v.documents !== undefined ? { documents: v.documents } : {}),
    ...(v.details !== undefined ? { details: v.details } : {}),
  };
}
export function form(v: unknown): v is RegistrationForm {
  return (
    record(v) &&
    str(v.application_id) &&
    state(v.state) &&
    str(v.source) &&
    text(v.email) &&
    (v.drive_mode === null ||
      v.drive_mode === "own_vehicle" ||
      v.drive_mode === "fleet_partner") &&
    (v.vehicle === null || vehicle(v.vehicle)) &&
    number(v.form_version) &&
    str(v.expires_at) &&
    (!v.expires_at || Number.isFinite(Date.parse(v.expires_at))) &&
    nullableText(v.reason) &&
    record(v.answers) &&
    Object.values(v.answers).every(answer) &&
    Array.isArray(v.fields) &&
    v.fields.every(field) &&
    new Set(v.fields.map((item) => item.key)).size === v.fields.length &&
    (v.vehicle_form === undefined || vehicleFieldList(v.vehicle_form)) &&
    (v.preferred_services === undefined ||
      (Array.isArray(v.preferred_services) && v.preferred_services.every(preferredService) &&
        new Set(v.preferred_services).size === v.preferred_services.length)) &&
    (v.preferred_driver_type === undefined || v.preferred_driver_type === null || preferredDriverType(v.preferred_driver_type)) &&
    ['password_set', 'terms_accepted', 'phone_required', 'phone_verified'].every(key =>
      v[key] === undefined || typeof v[key] === 'boolean')
  );
}
const optionalCount = (v: unknown) =>
  v === undefined || v === null || number(v);

export function normalizeVehicleOptions(v: unknown): VehicleOptions | null {
  if (!record(v) || !Array.isArray(v.types) || !Array.isArray(v.brands) || !Array.isArray(v.models) ||
    !vehicleFieldList(v.form) || !Array.isArray(v.amenities) || !Array.isArray(v.categories)) {
    return null;
  }
  const types: VehicleOptions["types"] = [];
  for (const item of v.types) {
    if (!record(item) || !str(item.name)) return null;
    const type_id = text(item.type_id) ? item.type_id : text(item.id) ? item.id : "";
    if (!type_id) return null;
    types.push({
      type_id,
      name: item.name,
      ...(item.image_url === null || str(item.image_url) ? { image_url: item.image_url } : {}),
    });
  }
  const brands: VehicleOptions["brands"] = [];
  for (const item of v.brands) {
    if (!record(item) || !str(item.name) || !text(item.type_id)) return null;
    const brand_id = text(item.brand_id) ? item.brand_id : text(item.id) ? item.id : "";
    if (!brand_id) return null;
    brands.push({
      brand_id,
      type_id: item.type_id,
      name: item.name,
      ...(item.image_url === null || str(item.image_url) ? { image_url: item.image_url } : {}),
    });
  }
  const models: VehicleOptions["models"] = [];
  for (const item of v.models) {
    if (
      !record(item) ||
      !text(item.brand_id) ||
      !text(item.type_id) ||
      !str(item.name) ||
      !optionalCount(item.passenger_capacity) ||
      !optionalCount(item.luggage_capacity)
    ) {
      return null;
    }
    const model_id = text(item.model_id) ? item.model_id : text(item.id) ? item.id : "";
    if (!model_id) return null;
    const rawFuels = item.fuel_types ?? item.fuels ?? item.fuel_options;
    if (rawFuels !== undefined && rawFuels !== null && !Array.isArray(rawFuels)) {
      return null;
    }
    const fuel_types: VehicleOptions["models"][number]["fuel_types"] = [];
    for (const fuel of rawFuels ?? []) {
      if (!record(fuel) || !str(fuel.name)) return null;
      const fuel_type_id = text(fuel.fuel_type_id) ? fuel.fuel_type_id : text(fuel.id) ? fuel.id : "";
      if (!fuel_type_id) return null;
      fuel_types.push({
        fuel_type_id,
        name: fuel.name,
        ...(fuel.image_url === null || str(fuel.image_url) ? { image_url: fuel.image_url } : {}),
      });
    }
    models.push({
      model_id,
      brand_id: item.brand_id,
      type_id: item.type_id,
      name: item.name,
      ...(item.image_url === null || str(item.image_url) ? { image_url: item.image_url } : {}),
      passenger_capacity: number(item.passenger_capacity) ? item.passenger_capacity : 0,
      luggage_capacity: number(item.luggage_capacity) ? item.luggage_capacity : 0,
      fuel_types,
    });
  }
  const categories: VehicleOptions["categories"] = [];
  for (const item of v.categories) {
    if (!record(item) || !text(item.category_id) || !str(item.name)) return null;
    categories.push({
      category_id: item.category_id,
      name: item.name,
      ...(str(item.booking_tier) ? { booking_tier: item.booking_tier } : {}),
      ...(item.image_url === null || str(item.image_url) ? { image_url: item.image_url } : {}),
    });
  }
  const amenities: VehicleOptions["amenities"] = [];
  for (const item of v.amenities) {
    if (!record(item) || !text(item.amenity_id) || !str(item.name) || !nullableText(item.icon_url)) return null;
    amenities.push({ amenity_id: item.amenity_id, name: item.name, icon_url: str(item.icon_url) ? item.icon_url : null });
  }
  return { types, brands, models, categories, amenities, form: v.form };
}

export function invalid(): never {
  throw new DriverApiError(200, "invalid_response");
}

