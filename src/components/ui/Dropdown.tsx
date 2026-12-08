import FloatingDropdownMenu, { type DropdownAnchor } from './FloatingDropdownMenu';
import { Ionicons } from '@/utils/fontIcon.utils';
import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  useWindowDimensions,
  StyleProp,
  StyleSheet,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useThemeColor } from '@/hooks/useThemeColor';
import { wp } from '@/utils/responsive.utils';
import { Button } from './Button';
import { BottomSheet } from './Modal';
import { RadioButton } from './SelectionControls';
import { Text } from './Text';
import { SearchInput } from './TextInput';

export type DropdownOption = { label: string; value: string };
export type DropdownProps = {
  presentation?: "sheet" | "inline" | "floating";
  label?: string;
  value?: string;
  options: readonly DropdownOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  searchable?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  buttonStyle?: StyleProp<ViewStyle>;
  buttonTextStyle?: StyleProp<TextStyle>;
  trailingIcon?: React.ReactNode;
};

export function Dropdown({
  presentation = "sheet",
  label,
  value,
  options,
  onValueChange,
  placeholder,
  disabled,
  error,
  searchable,
  style,
  labelStyle,
  buttonStyle,
  buttonTextStyle,
  trailingIcon,
}: DropdownProps) {
  const anchorRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<DropdownAnchor>();
  const dimensions = useWindowDimensions();
  const floating = presentation !== 'sheet';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { t } = useTranslation();
  const colors = useThemeColor();
  const selected = options.find(option => option.value === value);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  useEffect(() => { setOpen(false); setAnchor(undefined); }, [disabled, dimensions.width]);
  const measureAnchor = (onMeasured: (next: DropdownAnchor) => void) => {
    anchorRef.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) onMeasured({ x, y, width, height });
    });
  };
  const show = () => {
    if (disabled) return;
    if (open) { close(); return; }
    if (!floating) { setOpen(true); return; }
    Keyboard.dismiss();
    measureAnchor(next => { setAnchor(next); setOpen(true); });
  };
  const choices = <>
        {searchable ? (
          <SearchInput value={query} onChangeText={setQuery} />
        ) : null}
        {options
          .filter(
            option =>
              !searchable ||
              option.label
                .toLocaleLowerCase()
                .includes(query.toLocaleLowerCase()),
          )
          .map(option => (
            <RadioButton
              key={option.value}
              label={option.label}
              value={option.value === value}
              onValueChange={() => {
                if (disabled) return;
                onValueChange(option.value);
                close();
              }}
            />
          ))}
  </>;
  return (
    <View style={[styles.wrapper, style]}>
      {label ? <Text style={labelStyle}>{label}</Text> : null}
      <View ref={anchorRef} collapsable={false} testID="dropdown-anchor">
      <Button
        title={selected?.label ?? placeholder ?? t('ui.selectOption')}
        accessibilityLabel={label}
        accessibilityValue={{
          text: selected?.label ?? placeholder ?? t('ui.selectOption'),
        }}
        accessibilityState={{ expanded: open, disabled }}
        variant="outline"
        disabled={disabled}
        onPress={show}
        style={[
          (trailingIcon || floating) ? styles.withTrailingIcon : undefined,
          buttonStyle,
        ]}
        textStyle={[
          floating && styles.triggerLabel,
          buttonTextStyle,
          !selected && { color: colors.placeHolderColor },
        ]}
        icon={trailingIcon ?? (floating ? <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'} size={wp('4%')} color={colors.textSecondary} /> : undefined)}
      />
      </View>
      {error ? (
        <Text tone="error" variant="caption">
          {error}
        </Text>
      ) : null}
      {floating ? open && anchor && !disabled && (
        <FloatingDropdownMenu anchor={anchor} measureAnchor={measureAnchor} label={label} value={value} options={options}
          searchable={searchable} disabled={disabled} onClose={close}
          onSelect={next => { onValueChange(next); close(); }} />
      ) : <BottomSheet visible={open} onClose={close} title={label}>{choices}</BottomSheet>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: wp('1%') },
  withTrailingIcon: { flexDirection: 'row-reverse', justifyContent: 'space-between' },
  triggerLabel: { flex: 1, textAlign: 'left', fontWeight: '400' },
});
