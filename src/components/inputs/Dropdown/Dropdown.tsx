import React, { useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, TextStyle, useWindowDimensions, View, ViewStyle } from 'react-native';
import SelectDropdown from 'react-native-select-dropdown';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { Ionicons } from '@/utils/fontIcon.utils';
import type { themeType } from '@/interface/theme.type';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useTextSizeStore } from '@/store/textSizeStore';
import { TEXT_SIZE_SCALES } from '@/interface/textSize.type';
import { fSize, hp, wp } from '@/utils/responsive.utils';

type Item = string | object;
interface DropdownProps<T extends Item> {
  data: T[];
  placeHolder: string;
  onSelect: (item: T) => void;
  error?: string;
  defaultValueIndex?: number;
  labelStyle?: TextStyle;
  buttonStyle?: ViewStyle;
  buttonTextStyle?: TextStyle;
  containerStyle?: ViewStyle;
  label?: string;
  isRequired?: boolean;
  disabled?: boolean;
  defaultValue?: T;
  isSearchable?: boolean;
  /** Retained for existing callers; this adapter now uses SelectDropdown. */
  presentation?: 'sheet' | 'inline' | 'floating';
}

function getValue(item: unknown): string {
  if (typeof item === 'string') return item;
  if (!item || typeof item !== 'object') return '';
  for (const key of ['name', 'label', 'value', 'title']) {
    if (key in item) {
      const value = Reflect.get(item, key);
      if (typeof value === 'string' || typeof value === 'number') return String(value);
    }
  }
  return '';
}

export default function DropDown<T extends Item>({
  data, placeHolder, onSelect, error, buttonTextStyle, isSearchable = false,
  defaultValue, containerStyle, label, isRequired = false, disabled,
  defaultValueIndex, labelStyle, buttonStyle,
}: DropdownProps<T>) {
  const styles = useThemedStyles(createStyle);
  const colors = useThemeColor();
  const { t } = useTranslation();
  const ref = useRef<SelectDropdown>(null);
  const [buttonWidth, setButtonWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const scale = useTextSizeStore(state => TEXT_SIZE_SCALES[state.size]);
  const rowHeight = Math.max(48, fSize(1.65) * scale * fontScale * 2 + hp('0.5%'));
  const index = defaultValue !== undefined
    ? data.findIndex(item => item === defaultValue || getValue(item) === getValue(defaultValue))
    : defaultValueIndex;
  const controlled = defaultValueIndex !== undefined || defaultValue !== undefined;
  useEffect(() => {
    if (!controlled) return;
    if (index !== undefined && index >= 0 && index < data.length) ref.current?.selectIndex(index);
    else ref.current?.reset();
  }, [controlled, index, data]);
  return (
    <View style={containerStyle}>
      {label && <Text style={[styles.label, labelStyle]}>
        {isRequired ? t('ui.requiredLabel', { label }) : label}
      </Text>}
      <SelectDropdown ref={ref} data={data} disabled={disabled}
        statusBarTranslucent
        // v4 forwards search && [0] to FlatList. Omit false: RN requires an iterable or undefined.
        search={isSearchable ? true : undefined} searchPlaceHolder={t('auth.search')}
        searchPlaceHolderColor={colors.textSecondary}
        searchInputStyle={{ backgroundColor: colors.surface }}
        searchInputTxtColor={colors.textPrimary}
        defaultValue={defaultValue}
        defaultValueByIndex={index !== undefined && index >= 0 ? index : undefined}
        onSelect={(_item: unknown, selectedIndex: number) => {
          if (!disabled && data[selectedIndex] !== undefined) onSelect(data[selectedIndex]);
        }}
        renderButton={(selectedItem: unknown, isOpened: boolean) => (
          <View style={[styles.button, disabled && { backgroundColor: colors.disabled }, buttonStyle, isOpened && styles.openButton]}
            onLayout={event => setButtonWidth(event.nativeEvent.layout.width)}
            accessibilityLabel={label ?? placeHolder} accessibilityState={{ expanded: isOpened, disabled }}>
            <Text style={[styles.buttonText, !getValue(selectedItem) && { color: colors.textSecondary }, buttonTextStyle]}>
              {getValue(selectedItem) || placeHolder}
            </Text>
            <Ionicons name={isOpened ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={wp('5%')} color={colors.textSecondary} />
          </View>
        )}
        renderItem={(item: unknown, _index: number, isSelected: boolean) => (
          <View style={[styles.itemContainer, { height: rowHeight }]}>
            <View style={[styles.item, isSelected && styles.selectedItem]}>
              <View style={styles.check}>
                {isSelected && <Ionicons name="checkmark" size={wp('4.5%')} color={colors.primary} />}
              </View>
              <Text numberOfLines={2} style={[styles.itemText, isSelected && styles.selectedText]}>{getValue(item)}</Text>
            </View>
          </View>
        )}
        showsVerticalScrollIndicator={false}
        dropdownOverlayColor={colors.transparent}
        dropdownStyle={{ ...styles.menu, ...(buttonWidth > 20 ? { width: buttonWidth - 20,
          transform: [{ translateX: I18nManager.isRTL ? -10 : 10 }] } : {}), height: Math.min(5, Math.max(1, data.length)) * rowHeight + (isSearchable ? rowHeight : 0) }}
      />
      {error && <Text tone="error" variant="caption" style={styles.error}>{error}</Text>}
    </View>
  );
}
const createStyle = (theme: themeType) => StyleSheet.create({
  label: { color: theme.textPrimary, fontSize: fSize(1.8), marginBottom: hp('0.7%') },
  button: { width: '100%', minHeight: Math.max(48, hp('6.5%')), backgroundColor: theme.surface,
    borderWidth: 1, borderColor: theme.border, borderRadius: wp('3%'), flexDirection: 'row',
    alignItems: 'center', paddingHorizontal: wp('3%'), paddingVertical: hp('1%'), gap: wp('2%') },
  buttonText: { flex: 1, fontSize: fSize(1.8), color: theme.textPrimary },
  openButton: { borderColor: theme.primary },
  menu: { backgroundColor: theme.surface, borderRadius: wp('3%'),
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border,
    shadowColor: theme.shadow, shadowOffset: { width: 0, height: hp('0.5%') },
    shadowOpacity: 0.18, shadowRadius: wp('3%'), elevation: 8 },
  selectedText: { fontWeight: '600', color: theme.primary },
  selectedItem: { backgroundColor: theme.surfaceRaised },
  itemContainer: { paddingHorizontal: wp('1%'), paddingVertical: hp('0.3%') },
  check: { width: wp('5%'), alignItems: 'center' },
  item: { flex: 1, borderRadius: wp('1.5%'), flexDirection: 'row', paddingHorizontal: wp('2%'),
    alignItems: 'center', gap: wp('2%') },
  itemText: { flex: 1, fontSize: fSize(1.65), color: theme.textPrimary },
  error: { marginTop: hp('0.5%'), marginLeft: wp('1%') },
});
