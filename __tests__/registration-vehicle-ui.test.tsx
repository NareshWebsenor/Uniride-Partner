import { FlatList, TouchableOpacity } from 'react-native';
import FuelDropdown from '@/components/inputs/Dropdown/Dropdown';
import SelectDropdown from 'react-native-select-dropdown';
import React from "react";
import Renderer, { act } from "react-test-renderer";
import { Checkbox, Dropdown, TextInput } from "@/components/ui";
import RegistrationFileField from "@/components/driverOnboarding/RegistrationFileField";
import RegistrationVehicle from "@/components/driverOnboarding/RegistrationVehicle";
import type { VehicleOptions } from "@/interface/driverRegistration.type";
import { emptyVehicleDraft } from "@/utils/registrationVehicle";

jest.mock(
  "@/components/driverOnboarding/RegistrationFileField",
  () => () => null
);

jest.mock('@/hooks/useRegistrationUpload', () => ({
  useRegistrationUpload: () => ({ busy: false, error: '', canRetry: false, choose: jest.fn(), retry: jest.fn(), reset: jest.fn() }),
}));

const catalog: VehicleOptions = {
  form: [],
  amenities: [],
  categories: [{ category_id: "sedan", name: "Sedan" }],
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
};
let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await act(async () => tree?.unmount());
});

test("catalog cascade filters and clears downstream choices; hides empty fuel step", async () => {
  let value = {
    ...emptyVehicleDraft(),
    type_id: "car",
    brand_id: "toyota",
    model_id: "innova",
    fuel_type_id: "diesel",
  };
  const onChange = jest.fn((next) => {
    value = next;
  });
  const render = () => (
    <RegistrationVehicle
      value={value}
      onChange={onChange}
      options={catalog}
      token="test-token"
      errors={{}}
      onApiError={jest.fn()}
    />
  );
  await act(async () => {
    tree = Renderer.create(render());
  });
  let dropdowns = tree.root.findAllByType(Dropdown);
  expect(dropdowns[1].props.options).toEqual([
    { label: "Toyota", value: "toyota" },
  ]);
  expect(dropdowns[2].props.options).toEqual([
    { label: "Innova", value: "innova" },
  ]);
  expect(dropdowns).toHaveLength(4);
  expect(tree.root.findByType(SelectDropdown).props.data).toEqual(catalog.models[0].fuel_types);
  await act(async () => dropdowns[0].props.onValueChange("van"));
  expect(value).toEqual(
    expect.objectContaining({
      type_id: "van",
      brand_id: "",
      model_id: "",
      fuel_type_id: "",
    })
  );
  await act(async () => tree.update(render()));
  dropdowns = tree.root.findAllByType(Dropdown);
  expect(dropdowns).toHaveLength(4);
  expect(dropdowns[1].props.options).toEqual([
    { label: "Ford", value: "ford" },
  ]);
  await act(async () => dropdowns[1].props.onValueChange("ford"));
  await act(async () => tree.update(render()));
  dropdowns = tree.root.findAllByType(Dropdown);
  expect(dropdowns[2].props.options).toEqual([
    { label: "Transit", value: "transit" },
  ]);
  await act(async () => dropdowns[2].props.onValueChange("transit"));
  await act(async () => tree.update(render()));
  expect(tree.root.findAllByType(Dropdown)).toHaveLength(4);
});

test("renders only configured fields and document parts, with separate amenity choices", async () => {
  const options: VehicleOptions = {
    ...catalog,
    form: [
      {
        key: "color",
        group: "basic",
        label: "Paint color",
        required: true,
        parts: [],
      },
      { key: "vin", group: "detail", label: "VIN", required: false, parts: [] },
      {
        key: "insurance",
        group: "document",
        label: "Insurance",
        required: false,
        parts: ["number", "file"],
      },
    ],
    amenities: [{ amenity_id: "ac", name: "Air Conditioning", icon_url: null }],
  };
  const value = emptyVehicleDraft();
  const onChange = jest.fn();
  await act(async () => {
    tree = Renderer.create(
      <RegistrationVehicle
        value={value}
        onChange={onChange}
        options={options}
        token="test-token"
        errors={{}}
        showCatalogDropdowns={false}
        onApiError={jest.fn()}
      />
    );
  });
  const inputs = tree.root.findAllByType(TextInput);
  expect(inputs.map((input) => input.props.testID)).toEqual([
    "registration-vehicle-number",
    "registration-vehicle-colour",
    "vehicle-detail-vin",
    "vehicle-insurance-number",
  ]);
  expect(inputs[1].props.label).toContain("*");
  await act(async () =>
    tree.root.findByType(Checkbox).props.onValueChange(true)
  );
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ amenity_ids: ["ac"] })
  );
});

test("an empty schema never renders legacy mandatory RC, color or year fields", async () => {
  await act(async () => {
    tree = Renderer.create(
      <RegistrationVehicle
        value={emptyVehicleDraft()}
        onChange={jest.fn()}
        options={catalog}
        token="test-token"
        errors={{}}
        showCatalogDropdowns={false}
        onApiError={jest.fn()}
      />
    );
  });
  expect(
    tree.root.findAllByType(TextInput).map((input) => input.props.testID)
  ).toEqual(["registration-vehicle-number"]);
});

test("vehicle photo slots cap at ten and use image-only uploads", async () => {
  const options: VehicleOptions = {
    ...catalog,
    form: [
      {
        key: "images",
        group: "basic",
        label: "Vehicle photos",
        required: false,
        parts: [],
      },
    ],
  };
  let value = {
    ...emptyVehicleDraft(),
    images: Array.from({ length: 9 }, (_, index) => `photo-${index}.jpg`),
  };
  const onChange = jest.fn((next) => {
    value = next;
  });
  const render = () => (
    <RegistrationVehicle
      value={value}
      onChange={onChange}
      options={options}
      token="test-token"
      errors={{}}
      showCatalogDropdowns={false}
      onApiError={jest.fn()}
    />
  );
  await act(async () => {
    tree = Renderer.create(render());
  });
  let files = tree.root.findAllByType(RegistrationFileField);
  expect(files).toHaveLength(10);
  expect(files.every((file) => file.props.imagesOnly)).toBe(true);
  expect(files[9].props.value).toBeUndefined();
  await act(async () => files[9].props.onChange({ name: "last.webp" }));
  await act(async () => tree.update(render()));
  files = tree.root.findAllByType(RegistrationFileField);
  expect(files).toHaveLength(10);
  expect(files.every((file) => file.props.value)).toBe(true);
  await act(async () => files[0].props.onChange(undefined));
  expect(value.images).toHaveLength(9);
  expect(value.images[0]).toBe("photo-1.jpg");
});

test('custom dropdown uses supplied library with original items, five-row cap and no overlap offset', async () => {
  const onSelect = jest.fn();
  const items = Array.from({ length: 7 }, (_, index) => ({ fuel_type_id: String(index), name: 'Fuel ' + index }));
  await act(async () => {
    tree = Renderer.create(<FuelDropdown data={items} placeHolder="Select" onSelect={onSelect}
      defaultValueIndex={0} error="Required" />);
  });
  const dropdown = tree.root.findByType(SelectDropdown);
  expect(dropdown.props.search).toBeUndefined();
  expect(dropdown.props.statusBarTranslucent).toBe(true);
  expect(dropdown.props.dropdownStyle.marginTop).toBeUndefined();
  const row = dropdown.props.renderItem(items[0], 0, true);
  const height = row.props.style.find((style: { height?: number }) => style?.height)?.height;
  expect(dropdown.props.dropdownStyle.height).toBe(5 * height);
  await act(async () => dropdown.props.onSelect(items[6], 6));
  expect(onSelect).toHaveBeenCalledWith(items[6]);
  await act(async () => tree.update(<FuelDropdown data={items} placeHolder="Select" onSelect={onSelect}
    disabled isSearchable defaultValueIndex={-1} />));
  expect(tree.root.findByType(SelectDropdown).props.disabled).toBe(true);
  expect(tree.root.findByType(SelectDropdown).props.search).toBe(true);
  await act(async () => tree.root.findByType(SelectDropdown).props.onSelect(items[1], 1));
  expect(onSelect).toHaveBeenCalledTimes(1);
});

test('opening non-searchable library dropdown renders a valid FlatList without false sticky indices', async () => {
  await act(async () => {
    tree = Renderer.create(<FuelDropdown data={['Diesel']} placeHolder="Select" onSelect={jest.fn()} />);
  });
  const trigger = tree.root.findAllByType(TouchableOpacity)[0];
  trigger.props.ref.current.measure = (callback: (x: number, y: number, width: number, height: number, pageX: number, pageY: number) => void) =>
    callback(0, 0, 300, 48, 20, 100);
  await act(async () => trigger.props.onPress());
  expect(tree.root.findByType(FlatList).props.stickyHeaderIndices).toBeUndefined();
  expect(tree.root.findByType(FlatList).props.data).toEqual(['Diesel']);
});
