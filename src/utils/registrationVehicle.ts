import i18n from "@/localizations";
import type {
  RegistrationForm,
  Vehicle,
  VehicleDocument,
  VehicleDocumentPart,
  VehicleDraft,
  VehicleField,
  VehicleOptions,
} from "@/interface/driverRegistration.type";
import { isCurrentDate, parseLocalDate } from "./driverOnboarding";

export const VEHICLE_POLICY_TYPES = [
  "comprehensive",
  "third_party",
  "own_damage",
  "other",
] as const;
const present = (value: unknown) =>
  value !== undefined && value !== null && String(value).trim() !== "";

export function resolveVehicleFields(
  options?: VehicleOptions | null,
  form?: RegistrationForm | null
): VehicleField[] {
  return options?.form ?? form?.vehicle_form ?? [];
}

export function emptyVehicleDraft(): VehicleDraft {
  return {
    type_id: "",
    brand_id: "",
    model_id: "",
    category_id: "",
    fuel_type_id: "",
    year: "",
    registration_number: "",
    colour: "",
    images: [],
    amenity_ids: [],
    documents: {},
    details: {},
  };
}

export function requiresVehiclePart(field: VehicleField, part: VehicleDocumentPart, started: boolean) {
  return field.required || (started && ["number", "valid_until", "file"].includes(part));
}

export function validateVehicle(
  value: VehicleDraft,
  options: VehicleOptions,
  vehicleFields: VehicleField[] = options.form
): Record<string, string> {
  const errors: Record<string, string> = {};
  const required = i18n.t("driverRegistration.vehicleRequired");
  const invalid = i18n.t("driverRegistration.vehicleInvalidChoice");
  const invalidNumber = i18n.t("driverRegistration.vehicleNumberError");
  if (!options.types.some((type) => type.type_id === value.type_id))
    errors.type_id = invalid;
  if (
    !options.brands.some(
      (brand) =>
        brand.brand_id === value.brand_id && brand.type_id === value.type_id
    )
  ) {
    errors.brand_id = invalid;
  }
  const model = options.models.find(
    (item) =>
      item.model_id === value.model_id &&
      item.brand_id === value.brand_id &&
      item.type_id === value.type_id
  );
  if (!model) errors.model_id = invalid;
  if (
    (model?.fuel_types.length || value.fuel_type_id) &&
    !model?.fuel_types.some((fuel) => fuel.fuel_type_id === value.fuel_type_id)
  )
    errors.fuel_type_id = invalid;
  if (
    !options.categories.some(
      (category) => category.category_id === value.category_id
    )
  )
    errors.category_id = invalid;
  const registration = value.registration_number.trim();
  if (registration.length < 2 || registration.length > 20) {
    errors.registration_number = i18n.t(
      "driverRegistration.vehicleRegistrationError"
    );
  }
  if (
    value.amenity_ids.length > 50 || value.amenity_ids.some(
      (id) => !options.amenities.some((amenity) => amenity.amenity_id === id)
    )
  ) {
    errors.amenity_ids = invalid;
  }
  for (const field of vehicleFields) {
    if (field.group === "basic") {
      if (field.key === "color") {
        if (field.required && !value.colour.trim()) errors.colour = required;
        else if (value.colour.trim().length > 40) errors.colour = invalid;
      } else if (field.key === "manufacturing_year") {
        if (field.required && !value.year.trim()) errors.year = required;
        else if (
          value.year.trim() &&
          (!/^\d{4}$/.test(value.year) ||
            Number(value.year) < 1950 ||
            Number(value.year) > new Date().getFullYear() + 1)
        ) {
          errors.year = i18n.t("driverRegistration.vehicleYearError", {
            year: new Date().getFullYear() + 1,
          });
        }
      } else if (field.key === "images") {
        if (field.required && !value.images.length) errors.images = required;
        else if (
          value.images.length > 10 ||
          value.images.some((name) => !/\.(jpe?g|png|webp)$/i.test(name))
        ) {
          errors.images = i18n.t("driverRegistration.vehicleImagesError");
        }
      } else {
        errors[field.key] = i18n.t(
          "driverRegistration.vehicleUnsupportedField"
        );
      }
    } else if (field.group === "detail") {
      const detail = value.details[field.key];
      if (!present(detail)) {
        if (field.required) errors[`details.${field.key}`] = required;
      } else if (
        field.key === "current_km" &&
        (!/^\d+$/.test(String(detail)) || !Number.isSafeInteger(Number(detail)))
      ) {
        errors[`details.${field.key}`] = invalidNumber;
      } else if (field.key === "vin" && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(String(detail).trim())) {
        errors[`details.${field.key}`] = invalid;
      } else if (["chassis_number", "engine_number"].includes(field.key) && String(detail).trim().length > 30) {
        errors[`details.${field.key}`] = invalid;
      }
    } else {
      const document = value.documents[field.key] ?? {};
      const started = field.parts.some((part) => present(document[part]));
      if (!field.required && !started) continue;
      for (const part of field.parts) {
        const key = `documents.${field.key}.${part}`;
        const partValue = document[part];
        if (!present(partValue)) {
          if (requiresVehiclePart(field, part, started))
            errors[key] = required;
          continue;
        }
        if (part === "valid_until" && !isCurrentDate(String(partValue))) {
          errors[key] = i18n.t("driverRegistration.vehicleExpiryError");
        } else if (
          part === "issue_date" &&
          !parseLocalDate(String(partValue))
        ) {
          errors[key] = i18n.t("driverRegistration.vehicleDateError");
        } else if (
          part === "coverage_amount" &&
          (!Number.isFinite(Number(partValue)) || Number(partValue) < 0)
        ) {
          errors[key] = invalidNumber;
        } else if (
          part === "policy_type" &&
          !VEHICLE_POLICY_TYPES.some((policy) => policy === partValue)
        ) {
          errors[key] = invalid;
        }
      }
    }
  }
  return errors;
}

/** Call after validation. Removed admin fields and stale draft keys never enter the payload. */
export function buildVehicle(
  value: VehicleDraft,
  options: VehicleOptions,
  vehicleFields: VehicleField[] = options.form
): Vehicle {
  const vehicle: Vehicle = {
    model_id: value.model_id,
    category_id: value.category_id ?? "",
    registration_number: value.registration_number.trim().toUpperCase(),
    ...(value.fuel_type_id ? { fuel_type_id: value.fuel_type_id } : {}),
    ...(value.amenity_ids.length
      ? { amenity_ids: [...new Set(value.amenity_ids)] }
      : {}),
  };
  for (const field of vehicleFields) {
    if (field.group === "basic") {
      if (field.key === "color" && value.colour.trim())
        vehicle.colour = value.colour.trim();
      if (field.key === "manufacturing_year" && value.year.trim())
        vehicle.year = Number(value.year);
      if (field.key === "images" && value.images.length)
        vehicle.images = [...value.images];
    } else if (field.group === "detail") {
      const detail = value.details[field.key];
      if (present(detail)) {
        vehicle.details = {
          ...vehicle.details,
          [field.key]:
            field.key === "current_km" ? Number(detail) : String(detail).trim(),
        };
      }
    } else {
      const draftDocument = value.documents[field.key] ?? {};
      const document: VehicleDocument = {};
      for (const part of field.parts) {
        const partValue = draftDocument[part];
        if (present(partValue))
          document[part] =
            part === "coverage_amount"
              ? Number(partValue)
              : String(partValue).trim();
      }
      if (Object.keys(document).length)
        vehicle.documents = { ...vehicle.documents, [field.key]: document };
    }
  }
  return vehicle;
}

export function vehicleToDraft(
  vehicle: Vehicle | null,
  options: VehicleOptions
): VehicleDraft {
  if (!vehicle) return emptyVehicleDraft();
  const model = options.models.find(
    (item) => item.model_id === vehicle.model_id
  );
  return {
    type_id: model?.type_id ?? "",
    brand_id: model?.brand_id ?? "",
    model_id: vehicle.model_id,
    category_id: vehicle.category_id,
    fuel_type_id: vehicle.fuel_type_id ?? "",
    year: vehicle.year === undefined ? "" : String(vehicle.year),
    registration_number: vehicle.registration_number,
    colour: vehicle.colour ?? "",
    images: [...(vehicle.images ?? [])],
    amenity_ids: [...(vehicle.amenity_ids ?? [])],
    documents: Object.fromEntries(
      Object.entries(vehicle.documents ?? {}).map(([key, document]) => [
        key,
        { ...document },
      ])
    ),
    details: { ...vehicle.details },
  };
}
