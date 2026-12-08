import React from "react";
import { StyleSheet, View } from "react-native";
import { Button, Dropdown, Text, TextInput } from "@/components/ui";
import { useAppTranslation } from "@/hooks/useAppTranslation";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type {
  VehicleDocument,
  VehicleDocumentPart,
  VehicleField,
} from "@/interface/driverRegistration.type";
import type { themeType } from "@/interface/theme.type";
import { VEHICLE_POLICY_TYPES } from "@/utils/registrationVehicle";
import { hp, wp } from "@/utils/responsive.utils";
import OnboardingDateField from "./OnboardingDateField";
import RegistrationFileField from "./RegistrationFileField";

type Props = {
  field: VehicleField;
  value: VehicleDocument;
  onChange: (value: VehicleDocument) => void;
  token: string;
  errors: Record<string, string>;
  disabled?: boolean;
  standalone?: boolean;
  onApiError: (error: unknown) => void;
  onBusyChange?: (busy: boolean) => void;
};

export default function RegistrationVehicleDocument({
  field,
  value,
  onChange,
  token,
  errors,
  disabled,
  standalone = false,
  onApiError,
  onBusyChange,
}: Props) {
  const { t } = useAppTranslation();
  const styles = useThemedStyles(createStyles);
  const update = (part: VehicleDocumentPart, next: string | undefined) => {
    const document = { ...value };
    if (next === undefined) delete document[part];
    else document[part] = next;
    onChange(document);
  };
  const started = field.parts.some((part) => String(value[part] ?? "").trim());
  return (
    <View style={standalone ? styles.standalone : styles.card} testID={`vehicle-document-${field.key}`}>
      {!standalone && <Text accessibilityRole="header">
        {field.required
          ? t("driverRegistration.fields.requiredLabel", { label: field.label })
          : field.label}
      </Text>}
      {field.parts.map((part) => {
        const partValue = String(value[part] ?? "");
        const required =
          field.required ||
          (started && !["issue_date", "authority"].includes(part));
        const baseLabel = t(`driverRegistration.vehicleParts.${part}`);
        const label = required
          ? t("driverRegistration.fields.requiredLabel", { label: baseLabel })
          : baseLabel;
        const error = errors[`documents.${field.key}.${part}`];
        if (part === "file")
          return (
            <RegistrationFileField
              key={part}
              label={baseLabel}
              required={required}
              value={partValue ? { name: partValue } : undefined}
              token={token}
              onChange={(file) => update(part, file?.name)}
              error={error}
              disabled={disabled}
              onApiError={onApiError}
              onBusyChange={onBusyChange}
            />
          );
        if (part === "issue_date" || part === "valid_until")
          return (
            <OnboardingDateField
              key={part}
              label={label}
              value={partValue}
              allowPast={part === "issue_date"}
              onChange={(next) => update(part, next)}
              error={error}
              disabled={disabled}
              testID={`vehicle-${field.key}-${part}`}
            />
          );
        if (part === "policy_type")
          return (
            <Dropdown
              key={part}
              label={label}
              value={partValue}
              options={VEHICLE_POLICY_TYPES.map((policy) => ({
                value: policy,
                label: t(`driverRegistration.vehiclePolicies.${policy}`),
              }))}
              onValueChange={(next) => update(part, next)}
              error={error}
              disabled={disabled}
            />
          );
        return (
          <TextInput
            key={part}
            label={label}
            value={partValue}
            onChangeText={(next) => update(part, next)}
            keyboardType={
              part === "coverage_amount" ? "decimal-pad" : "default"
            }
            editable={!disabled}
            error={error}
            testID={`vehicle-${field.key}-${part}`}
          />
        );
      })}
      {!field.required && started && (
        <Button
          title={t("driverRegistration.clearDocument")}
          variant="outline"
          disabled={disabled}
          onPress={() => onChange({})}
        />
      )}
    </View>
  );
}

const createStyles = (theme: themeType) =>
  StyleSheet.create({
    standalone: { gap: hp("2%") },
    card: {
      gap: hp("1.5%"),
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      borderRadius: wp("3%"),
      padding: wp("3%"),
    },
  });
