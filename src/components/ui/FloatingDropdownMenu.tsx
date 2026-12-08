import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useTextSizeStore } from '@/store/textSizeStore';
import { TEXT_SIZE_SCALES } from '@/interface/textSize.type';
import { Ionicons } from '@/utils/fontIcon.utils';
import { fSize, hp, wp } from '@/utils/responsive.utils';
import type { DropdownOption } from './Dropdown';
import { Text } from './Text';
import { SearchInput } from './TextInput';

export type DropdownAnchor = { x: number; y: number; width: number; height: number };

export default function FloatingDropdownMenu({ anchor, measureAnchor, options, value, label, searchable, disabled, onSelect, onClose }: {
  anchor: DropdownAnchor; measureAnchor: (onMeasured: (anchor: DropdownAnchor) => void) => void; options: readonly DropdownOption[]; value?: string; label?: string;
  searchable?: boolean; disabled?: boolean; onSelect: (value: string) => void; onClose: () => void;
}) {
  const colors = useThemeColor();
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scale = useTextSizeStore(state => TEXT_SIZE_SCALES[state.size]);
  const root = useRef<View>(null);
  const [bounds, setBounds] = useState({ x: 0, y: 0, width: window.width, height: window.height });
  const [currentAnchor, setCurrentAnchor] = useState(anchor);
  const [positioned, setPositioned] = useState(false);
  const [query, setQuery] = useState('');
  const active = useRef(true);
  const measure = useCallback(() => {
    root.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      if (!active.current || measuredWidth <= 0 || measuredHeight <= 0) return;
      measureAnchor(next => {
        if (!active.current) return;
        setBounds({ x, y, width: measuredWidth, height: measuredHeight });
        setCurrentAnchor(next);
        setPositioned(true);
      });
    });
  }, [measureAnchor]);
  useEffect(() => {
    active.current = true;
    const hidden = Keyboard.addListener('keyboardDidHide', measure);
    const shown = Keyboard.addListener('keyboardDidShow', measure);
    return () => { active.current = false; hidden.remove(); shown.remove(); };
  }, [measure]);
  const filtered = options.filter(option => option.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const rowHeight = Math.max(48, hp('6.5%'), fSize(2) * scale * window.fontScale * 2 + hp('2%'));
  const padding = wp('2%');
  const gap = hp('0.6%');
  const searchHeight = searchable ? Math.max(48, hp('7%')) : 0;
  const desiredHeight = Math.min(5, Math.max(1, filtered.length)) * rowHeight + padding * 2 + searchHeight;
  const bottomEdge = bounds.height - insets.bottom - gap;
  const below = currentAnchor.y - bounds.y + currentAnchor.height + gap;
  const above = currentAnchor.y - bounds.y - gap;
  const belowSpace = Math.max(0, bottomEdge - below);
  const aboveSpace = Math.max(0, above - insets.top - gap);
  const upward = belowSpace < desiredHeight && aboveSpace > belowSpace;
  const available = upward ? aboveSpace : belowSpace;
  const height = Math.min(desiredHeight, available);
  const width = Math.min(currentAnchor.width, bounds.width - padding * 2);
  const left = Math.max(padding, Math.min(currentAnchor.x - bounds.x, bounds.width - width - padding));
  const top = upward ? above - height : below;

  return (
    <Modal transparent visible={!disabled} animationType="none" statusBarTranslucent
      onShow={measure} onRequestClose={onClose} onDismiss={onClose}>
      <View ref={root} style={styles.root} testID="floating-dropdown-root"
        onLayout={measure}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose}
          testID="floating-dropdown-backdrop" accessibilityRole="button" accessibilityLabel={t('ui.dismiss')} />
        {positioned && <View accessibilityViewIsModal accessibilityLabel={label} testID="floating-dropdown-menu"
          style={[styles.popup, { top, left, width, height, padding, borderRadius: wp('3%'),
            backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}>
          {searchable && <View style={{ height: searchHeight }}>
            <SearchInput value={query} onChangeText={setQuery} />
          </View>}
          <FlatList data={filtered} keyExtractor={item => item.value}
            testID="floating-dropdown-options" style={styles.list}
            keyboardShouldPersistTaps="handled" nestedScrollEnabled
            getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
            ListEmptyComponent={<View style={{ height: rowHeight, justifyContent: 'center' }}>
              <Text tone="secondary">{t('ui.dropdownEmpty')}</Text>
            </View>}
            renderItem={({ item }) => {
              const selected = item.value === value;
              return <Pressable testID={`floating-dropdown-option-${item.value}`}
                accessibilityRole="radio" accessibilityLabel={item.label}
                accessibilityState={{ checked: selected, disabled }} disabled={disabled}
                onPress={() => { if (!disabled) onSelect(item.value); }}
                style={[styles.row, { height: rowHeight, paddingHorizontal: wp('3%'), borderRadius: wp('2%'),
                  backgroundColor: selected ? colors.surfaceRaised : colors.transparent }]}>
                <Text numberOfLines={2} style={styles.label}>{item.label}</Text>
                {selected && <Ionicons name="checkmark" size={wp('5%')} color={colors.primary} />}
              </Pressable>;
            }} />
        </View>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  popup: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, elevation: 8,
    shadowOffset: { width: 0, height: hp('0.4%') }, shadowOpacity: 0.16, shadowRadius: wp('2%') },
  list: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: wp('2%') },
  label: { flex: 1, fontWeight: '400' },
});
