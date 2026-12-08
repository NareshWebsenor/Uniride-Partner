import FuelDropdown from "@/components/inputs/Dropdown/Dropdown";
import React from "react";
import { StyleSheet, View } from "react-native";
import { Checkbox, Dropdown, Text, TextInput } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import type {
  VehicleDraft,
  VehicleField,
  VehicleOptions,
} from "@/interface/driverRegistration.type";
import { hp } from "@/utils/responsive.utils";
import RegistrationVehicleDocument from "./RegistrationVehicleDocument";
import RegistrationVehicleImages from "./RegistrationVehicleImages";

type Props = {
  value: VehicleDraft;
  onChange: (value: VehicleDraft) => void;
  options: VehicleOptions;
  token: string;
  errors: Record<string, string>;
  vehicleFields?: VehicleField[];
  showCatalogDropdowns?: boolean;
  showFuel?: boolean;
  showRegistrationNumber?: boolean;
  showAmenities?: boolean;
  categoryDetail?: boolean;
  onApiError: (error: unknown) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
};

export default function RegistrationVehicle({
  value,
  onChange,
  options,
  token,
  errors,
  vehicleFields,
  showCatalogDropdowns = true,
  showFuel = showCatalogDropdowns,
  showRegistrationNumber = true,
  showAmenities = true,
  categoryDetail = false,
  onApiError,
  onBusyChange,
  disabled,
}: Props) {
  const { t } = useAppTranslation();
  const brands = options.brands.filter(
    (brand) => brand.type_id === value.type_id
  );
  const models = options.models.filter(
    (model) =>
      model.type_id === value.type_id && model.brand_id === value.brand_id
  );
  const selectedModel = models.find(
    (model) => model.model_id === value.model_id
  );
  const update = (patch: Partial<VehicleDraft>) =>
    onChange({ ...value, ...patch });
  const fields = vehicleFields ?? options.form;
  const label = (field: VehicleField) =>
    field.required
      ? t("driverRegistration.fields.requiredLabel", { label: field.label })
      : field.label;
  return (
    <View style={styles.fields} testID="registration-vehicle">
      {showCatalogDropdowns ? (
        <>
          {!categoryDetail && <Text accessibilityRole="header">
            {t("driverRegistration.vehicleHeading")}
          </Text>}
          {!options.types.length && (
            <Text tone="secondary">
              {t("driverRegistration.vehicleCatalogEmpty")}
            </Text>
          )}
          <Dropdown
            label={t("driverRegistration.vehicleType")}
            value={value.type_id}
            options={options.types.map((type) => ({
              label: type.name,
              value: type.type_id,
            }))}
            disabled={disabled}
            error={errors.type_id}
            onValueChange={(type_id) => {
              if (type_id !== value.type_id)
                update({
                  type_id,
                  brand_id: "",
                  model_id: "",
                  fuel_type_id: "",
                });
            }}
          />
          <Dropdown
            label={t("driverRegistration.vehicleBrand")}
            value={value.brand_id}
            options={brands.map((brand) => ({
              label: brand.name,
              value: brand.brand_id,
            }))}
            disabled={disabled || !value.type_id}
            error={errors.brand_id}
            onValueChange={(brand_id) => {
              if (brand_id !== value.brand_id)
                update({ brand_id, model_id: "", fuel_type_id: "" });
            }}
          />
          <Dropdown
            label={t("driverRegistration.vehicleModel")}
            value={value.model_id}
            options={models.map((model) => ({
              label: model.name,
              value: model.model_id,
            }))}
            disabled={disabled || !value.brand_id}
            error={errors.model_id}
            onValueChange={(model_id) => {
              if (model_id !== value.model_id)
                update({ model_id, fuel_type_id: "" });
            }}
          />
          <Dropdown
            label={t("driverRegistration.selectVehicleCategory")}
            value={value.category_id}
            options={options.categories.map((category) => ({
              label: category.name,
              value: category.category_id,
            }))}
            disabled={disabled}
            error={errors.category_id}
            onValueChange={(category_id) => update({ category_id })}
          />
        </>
      ) : null}
      {showFuel && Boolean(selectedModel?.fuel_types.length) && (
        <FuelDropdown
          presentation="floating"
          label={t("driverRegistration.vehicleFuel")}
          placeHolder={t("ui.selectOption")}
          data={selectedModel?.fuel_types ?? []}
          defaultValue={selectedModel?.fuel_types.find(fuel => fuel.fuel_type_id === value.fuel_type_id)}
          defaultValueIndex={selectedModel?.fuel_types.findIndex(fuel => fuel.fuel_type_id === value.fuel_type_id)}
          isSearchable={false}
          disabled={disabled}
          error={errors.fuel_type_id}
          onSelect={(fuel: unknown) => {
            if (typeof fuel === "object" && fuel !== null && "fuel_type_id" in fuel && typeof fuel.fuel_type_id === "string")
              update({ fuel_type_id: fuel.fuel_type_id });
          }}
        />
      )}
      {showRegistrationNumber && <TextInput
        label={t("driverRegistration.vehicleRegistration")}
        testID="registration-vehicle-number"
        value={value.registration_number}
        onChangeText={(registration_number) =>
          update({ registration_number: registration_number.toUpperCase() })
        }
        maxLength={20}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!disabled}
        error={errors.registration_number}
      />}
      {fields.map((field) => {
        if (field.group === "document")
          return (
            <RegistrationVehicleDocument
              key={field.key}
              field={field}
              standalone={categoryDetail}
              value={value.documents[field.key] ?? {}}
              onChange={(document) =>
                update({
                  documents: { ...value.documents, [field.key]: document },
                })
              }
              token={token}
              errors={errors}
              disabled={disabled}
              onApiError={onApiError}
              onBusyChange={onBusyChange}
            />
          );
        if (field.group === "detail")
          return (
            <TextInput
              key={field.key}
              label={label(field)}
              testID={`vehicle-detail-${field.key}`}
              value={String(value.details[field.key] ?? "")}
              keyboardType={
                field.key === "current_km" ? "number-pad" : "default"
              }
              onChangeText={(next) =>
                update({ details: { ...value.details, [field.key]: next } })
              }
              error={errors[`details.${field.key}`]}
              editable={!disabled}
            />
          );
        if (field.key === "color")
          return (
            <TextInput
              key={field.key}
              label={label(field)}
              testID="registration-vehicle-colour"
              value={value.colour}
              onChangeText={(colour) => update({ colour })}
              editable={!disabled}
              error={errors.colour}
            />
          );
        if (field.key === "manufacturing_year")
          return (
            <TextInput
              key={field.key}
              label={label(field)}
              testID="registration-vehicle-year"
              value={value.year}
              onChangeText={(year) => update({ year })}
              keyboardType="number-pad"
              maxLength={4}
              editable={!disabled}
              error={errors.year}
            />
          );
        if (field.key === "images")
          return (
            <RegistrationVehicleImages
              key={field.key}
              field={field}
              value={value.images}
              onChange={(images) => update({ images })}
              token={token}
              error={errors.images}
              disabled={disabled}
              onApiError={onApiError}
              onBusyChange={onBusyChange}
            />
          );
        return (
          <Text key={field.key} tone="error">
            {t("driverRegistration.vehicleUnsupportedField")}
          </Text>
        );
      })}
      {showAmenities && options.amenities.length > 0 && (
        <View>
          <Text accessibilityRole="header">
            {t("driverRegistration.vehicleAmenities")}
          </Text>
          {options.amenities.map((amenity) => (
            <Checkbox
              key={amenity.amenity_id}
              label={amenity.name}
              disabled={disabled}
              value={value.amenity_ids.includes(amenity.amenity_id)}
              onValueChange={(checked) =>
                update({
                  amenity_ids: checked
                    ? [...new Set([...value.amenity_ids, amenity.amenity_id])]
                    : value.amenity_ids.filter(
                        (id) => id !== amenity.amenity_id
                      ),
                })
              }
            />
          ))}
        </View>
      )}
      {showAmenities && errors.amenity_ids ? (
        <Text tone="error">{errors.amenity_ids}</Text>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({ fields: { gap: hp("2%") } });
