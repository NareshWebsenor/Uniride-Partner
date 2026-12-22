import type {
  VehicleDraft,
  VehicleOptions,
} from "@/interface/driverRegistration.type";
import {
  buildVehicle,
  emptyVehicleDraft,
  resolveVehicleFields,
  validateVehicle,
  vehicleToDraft,
} from "@/utils/registrationVehicle";
import { localDateString } from "@/utils/driverOnboarding";

const options: VehicleOptions = {
  types: [
    { type_id: "car", name: "Car" },
    { type_id: "van", name: "Van" },
  ],
  brands: [
    { brand_id: "toyota", type_id: "car", name: "Toyota" },
    { brand_id: "ford", type_id: "van", name: "Ford" },
  ],
  models: [
    {
      model_id: "innova",
      brand_id: "toyota",
      type_id: "car",
      name: "Innova",
      passenger_capacity: 6,
      luggage_capacity: 3,
      fuel_types: [{ fuel_type_id: "diesel", name: "Diesel" }],
    },
    {
      model_id: "transit",
      brand_id: "ford",
      type_id: "van",
      name: "Transit",
      passenger_capacity: 8,
      luggage_capacity: 4,
      fuel_types: [],
    },
  ],
  categories: [{ category_id: "sedan", name: "Sedan" }],
  amenities: [{ amenity_id: "ac", name: "Air Conditioning", icon_url: null }],
  form: [
    { key: "color", group: "basic", label: "Color", required: true, parts: [] },
    {
      key: "manufacturing_year",
      group: "basic",
      label: "Year",
      required: true,
      parts: [],
    },
    {
      key: "images",
      group: "basic",
      label: "Images",
      required: false,
      parts: [],
    },
    {
      key: "vehicle_registration",
      group: "document",
      label: "Registration",
      required: true,
      parts: ["number", "valid_until", "file"],
    },
    {
      key: "insurance",
      group: "document",
      label: "Insurance",
      required: false,
      parts: ["number", "valid_until", "file", "issue_date", "authority"],
    },
    {
      key: "current_km",
      group: "detail",
      label: "Mileage",
      required: false,
      parts: [],
    },
    { key: "vin", group: "detail", label: "VIN", required: false, parts: [] },
  ],
};
const draft = (): VehicleDraft => ({
  ...emptyVehicleDraft(),
  type_id: "car",
  brand_id: "toyota",
  model_id: "innova",
  category_id: "sedan",
  fuel_type_id: "diesel",
  year: "2022",
  registration_number: " rj14ab1234 ",
  colour: " White ",
  documents: {
    vehicle_registration: {
      number: "RC-123",
      file: "rc.jpg",
      valid_until: "2099-12-31",
    },
  },
});

test("builds new vehicle payload without answers, type, brand, or unlisted admin keys", () => {
  const value = {
    ...draft(),
    images: ["car.jpg"],
    amenity_ids: ["ac"],
    details: { current_km: "42", vin: " 1HGCM82633A004352 ", removed: "drop" },
  };
  value.documents.removed_document = { file: "old.pdf" };
  expect(validateVehicle(value, options)).toEqual({});
  expect(buildVehicle(value, options)).toEqual({
    model_id: "innova",
    category_id: "sedan",
    fuel_type_id: "diesel",
    registration_number: "RJ14AB1234",
    colour: "White",
    year: 2022,
    images: ["car.jpg"],
    amenity_ids: ["ac"],
    documents: {
      vehicle_registration: {
        number: "RC-123",
        file: "rc.jpg",
        valid_until: "2099-12-31",
      },
    },
    details: { current_km: 42, vin: "1HGCM82633A004352" },
  });
});

test("requires category and model fuel, validates catalog cascade and amenities", () => {
  expect(
    validateVehicle({ ...draft(), category_id: "" }, options)
  ).toHaveProperty("category_id");
  expect(
    validateVehicle({ ...draft(), fuel_type_id: "" }, options)
  ).toHaveProperty("fuel_type_id");
  expect(
    validateVehicle({ ...draft(), type_id: "van" }, options)
  ).toHaveProperty("brand_id");
  expect(
    validateVehicle({ ...draft(), model_id: "transit" }, options)
  ).toHaveProperty("model_id");
  expect(
    validateVehicle({ ...draft(), amenity_ids: ["removed"] }, options)
  ).toHaveProperty("amenity_ids");
  expect(
    validateVehicle(
      {
        ...draft(),
        type_id: "van",
        brand_id: "ford",
        model_id: "transit",
        fuel_type_id: "",
      },
      options
    )
  ).toEqual({});
});

test.each(["1949", "2022.5", "", String(new Date().getFullYear() + 2)])(
  "rejects invalid year %s",
  (year) => {
    expect(validateVehicle({ ...draft(), year }, options)).toHaveProperty(
      "year"
    );
  }
);
test.each(["1950", String(new Date().getFullYear() + 1)])(
  "accepts year boundary %s",
  (year) => {
    expect(validateVehicle({ ...draft(), year }, options)).toEqual({});
  }
);

test("empty admin form is authoritative and omits stale color/year/documents/images/details", () => {
  const empty = { ...options, form: [] };
  const value = { ...draft(), year: "", colour: "", documents: {} };
  expect(resolveVehicleFields(empty)).toEqual([]);
  expect(validateVehicle(value, empty)).toEqual({});
  expect(buildVehicle(draft(), empty)).toEqual({
    model_id: "innova",
    category_id: "sedan",
    fuel_type_id: "diesel",
    registration_number: "RJ14AB1234",
  });
});

test("optional started document needs configured parts except issue date and authority", () => {
  const value = draft();
  value.documents.insurance = { number: "POL-1" };
  const errors = validateVehicle(value, options);
  expect(errors["documents.insurance.valid_until"]).toEqual(expect.any(String));
  expect(errors["documents.insurance.file"]).toEqual(expect.any(String));
  expect(errors["documents.insurance.issue_date"]).toBeUndefined();
  value.documents.insurance = {
    number: "POL-1",
    valid_until: localDateString(new Date()),
    file: "policy.pdf",
  };
  expect(validateVehicle(value, options)).toEqual({});
});

test("required document requires every configured part; dates and insurance numbers validated", () => {
  const configured: VehicleOptions = {
    ...options,
    form: [
      {
        key: "insurance",
        group: "document",
        label: "Insurance",
        required: true,
        parts: [
          "number",
          "issue_date",
          "valid_until",
          "file",
          "authority",
          "provider",
          "policy_type",
          "coverage_amount",
        ],
      },
    ],
  };
  const value = draft();
  value.documents.insurance = {
    number: "POL-1",
    issue_date: "2099-02-30",
    valid_until: "2020-01-01",
    file: "policy.pdf",
    coverage_amount: "-1",
    policy_type: "invalid",
  };
  const errors = validateVehicle(value, configured);
  for (const part of [
    "issue_date",
    "valid_until",
    "authority",
    "provider",
    "policy_type",
    "coverage_amount",
  ]) {
    expect(errors[`documents.insurance.${part}`]).toEqual(expect.any(String));
  }
});

test("vehicle photos allow ten images, never PDF; details mileage uses whole numbers", () => {
  expect(
    validateVehicle({ ...draft(), images: Array(11).fill("car.jpg") }, options)
  ).toHaveProperty("images");
  expect(
    validateVehicle({ ...draft(), images: ["car.pdf"] }, options)
  ).toHaveProperty("images");
  expect(
    validateVehicle({ ...draft(), images: Array(10).fill("car.webp") }, options)
  ).toEqual({});
  expect(
    validateVehicle({ ...draft(), details: { current_km: "1.5" } }, options)[
      "details.current_km"
    ]
  ).toEqual(expect.any(String));
  expect(
    validateVehicle({ ...draft(), details: { current_km: "0" } }, options)
  ).toEqual({});
});

test("resume restores uploaded files, details and catalog references without reupload", () => {
  const payload = buildVehicle(draft(), options);
  expect(vehicleToDraft(payload, options)).toEqual({
    ...draft(),
    registration_number: "RJ14AB1234",
    colour: "White",
  });
  const changedCatalog = { ...options, models: [] };
  const resumed = vehicleToDraft(payload, changedCatalog);
  expect(resumed.documents).toEqual(payload.documents);
  expect(validateVehicle(resumed, changedCatalog)).toHaveProperty("model_id");
  expect(vehicleToDraft(null, options)).toEqual(emptyVehicleDraft());
});

test("started optional insurance only requires number, expiry and file", () => {
  const value = draft();
  value.documents.insurance = { number: "ABC", valid_until: "2099-01-01", file: "policy.pdf" };
  expect(validateVehicle(value, options, [{
    key: "insurance", label: "Insurance", required: false, group: "document",
    parts: ["number", "valid_until", "file", "provider", "policy_type", "coverage_amount"],
  }])).toEqual({});
});
