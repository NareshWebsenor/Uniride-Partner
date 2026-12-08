import React from 'react';
import type { VehicleDraft, VehicleOptions } from '@/interface/driverRegistration.type';
import VehicleCatalogGrid from './VehicleCatalogGrid';

export const vehicleSelectionSteps = ['type', 'brand', 'model', 'category'] as const;
export type VehicleSelectionStepName = typeof vehicleSelectionSteps[number];

export function vehicleSelection(step: VehicleSelectionStepName, value: VehicleDraft, options: VehicleOptions) {
  switch (step) {
    case 'type': return { selectedId: value.type_id,
      items: options.types.map(item => ({ id: item.type_id, name: item.name, imageUrl: item.image_url })) };
    case 'brand': return { selectedId: value.brand_id,
      items: options.brands.filter(item => item.type_id === value.type_id)
        .map(item => ({ id: item.brand_id, name: item.name, imageUrl: item.image_url })) };
    case 'model': return { selectedId: value.model_id,
      items: options.models.filter(item => item.type_id === value.type_id && item.brand_id === value.brand_id)
        .map(item => ({ id: item.model_id, name: item.name, imageUrl: item.image_url })) };
    case 'category': return { selectedId: value.category_id,
      items: options.categories.map(item => ({ id: item.category_id, name: item.name, imageUrl: item.image_url })) };
  }
}

export default function VehicleSelectionStep({ step, value, options, onChange, disabled }: {
  step: VehicleSelectionStepName; value: VehicleDraft; options: VehicleOptions;
  onChange: (value: VehicleDraft) => void; disabled: boolean;
}) {
  const selection = vehicleSelection(step, value, options);
  return <VehicleCatalogGrid {...selection} testIDPrefix={`vehicle-step-${step}`} disabled={disabled}
    onSelect={id => {
      if (disabled || id === selection.selectedId || !selection.items.some(item => item.id === id)) return;
      const patch = step === 'type' ? { type_id: id, brand_id: '', model_id: '', fuel_type_id: '' }
        : step === 'brand' ? { brand_id: id, model_id: '', fuel_type_id: '' }
          : step === 'model' ? { model_id: id, fuel_type_id: '' } : { category_id: id };
      onChange({ ...value, ...patch });
    }} />;
}
