import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import type { VehicleField } from "@/interface/driverRegistration.type";
import { hp } from "@/utils/responsive.utils";
import RegistrationFileField from "./RegistrationFileField";

type Props = {
  field: VehicleField;
  value: string[];
  onChange: (images: string[]) => void;
  token: string;
  error?: string;
  disabled?: boolean;
  onApiError: (error: unknown) => void;
  onBusyChange?: (busy: boolean) => void;
};
export default function RegistrationVehicleImages({
  field,
  value,
  onChange,
  token,
  error,
  disabled,
  onApiError,
  onBusyChange,
}: Props) {
  const { t } = useAppTranslation();
  // The empty final slot adds a photo; occupied slots allow replacement or removal.
  const slots = value.length < 10 ? [...value, ""] : value;
  return (
    <View style={styles.images} testID="vehicle-images">
      <Text>
        {field.required
          ? t("driverRegistration.fields.requiredLabel", { label: field.label })
          : field.label}
      </Text>
      <Text tone="secondary">{t("driverRegistration.vehicleImagesHint")}</Text>
      {slots.map((name, index) => (
        <RegistrationFileField
          key={index}
          label={t("driverRegistration.vehicleImageLabel", {
            index: index + 1,
          })}
          imagesOnly
          token={token}
          value={name ? { name } : undefined}
          disabled={disabled}
          onApiError={onApiError}
          onBusyChange={onBusyChange}
          onChange={(file) => {
            const images = [...value];
            if (file) images[index] = file.name;
            else images.splice(index, 1);
            onChange(images);
          }}
        />
      ))}
      {error ? (
        <Text tone="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({ images: { gap: hp("1.5%") } });
