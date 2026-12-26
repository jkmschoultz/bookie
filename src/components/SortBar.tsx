import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import type { BookFilter } from '@/shelf/filter';
import { SORT_LABELS, type SortMode } from '@/shelf/grouping';
import { useUi } from '@/store/uiStore';
import { STATUS_LABELS, type ReadStatus } from '@/types';

import { Chip } from './Chip';
import { SearchGlyph } from './SearchGlyph';

const SORT_MODES = Object.keys(SORT_LABELS) as SortMode[];
const STATUSES: ReadStatus[] = ['reading', 'read', 'owned', 'want', 'dnf'];

/** Drawn heights, so the Friends hallway can line a bookcase up with the shelf below these (see SHELF_CONTROLS). */
const SORT_ROW = 36;
const FILTER_ROW = 28;
const ROW_GAP = 8;
const BOTTOM = 10;
const SIDE = 16;
/** How tall the bar is: with the filter row, and without. */
export const SHELF_CONTROLS = { filters: SORT_ROW + ROW_GAP + FILTER_ROW + BOTTOM, sortOnly: SORT_ROW + BOTTOM };

interface Props {
  sortMode: SortMode;
  onSortMode: (mode: SortMode) => void;
  /** The sorts on offer; all of them unless said. */
  modes?: SortMode[];
  search: string;
  onSearch: (search: string) => void;
  /** Filtering by status and ownership. Left out where books have neither (shelves of reading ideas). */
  filters?: Pick<BookFilter, 'statuses' | 'owned'> & {
    onChange: (filters: Pick<BookFilter, 'statuses' | 'owned'>) => void;
    /** What the ownership filter calls books they own: "On my shelf", "On their shelf". */
    ownedLabel: string;
  };
}

/** Searching, sorting and filtering a shelf, the same on yours and on a friend's. */
export function ShelfControls({ sortMode, onSortMode, modes = SORT_MODES, search, onSearch, filters }: Props) {
  const [searching, setSearching] = useState(search !== '');
  const window = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(window.width);
  const reducedMotion = useReducedMotion();
  const opened = useSharedValue(searching ? 1 : 0);
  useEffect(() => {
    const to = searching ? 1 : 0;
    opened.set(reducedMotion ? to : withTiming(to, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [searching, reducedMotion, opened]);
  // The field grows from the round button over the sorts, like the one for finding a friend; the shelf below stays put.
  const full = Math.max(SORT_ROW, rowWidth - 2 * SIDE);
  const field = useAnimatedStyle(() => ({ width: SORT_ROW + (full - SORT_ROW) * opened.value }));
  const fieldContent = useAnimatedStyle(() => ({ opacity: opened.value }));
  const sorts = useAnimatedStyle(() => ({ opacity: 1 - opened.value }));
  const close = () => {
    setSearching(false);
    onSearch('');
  };
  const { statuses = [], owned = null, onChange, ownedLabel = '' } = filters ?? {};
  const toggleOwned = (value: boolean) => onChange?.({ statuses, owned: owned === value ? null : value });

  return (
    <View style={styles.container}>
      <View style={styles.sortRow} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.sorts, sorts]} pointerEvents={searching ? 'none' : 'auto'} aria-hidden={searching}>
          <View style={styles.divider} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortChips} keyboardShouldPersistTaps="handled">
            {modes.map((mode) => (
              <Chip key={mode} label={SORT_LABELS[mode]} selected={sortMode === mode} onPress={() => onSortMode(mode)} />
            ))}
          </ScrollView>
        </Animated.View>
        <Animated.View style={[styles.field, field]}>
          {searching ? (
            <>
              <View style={styles.searchIcon}>
                <SearchGlyph />
              </View>
              <Animated.View style={[styles.fieldInner, fieldContent]}>
                <TextInput
                  value={search}
                  onChangeText={onSearch}
                  placeholder="Title, author or series"
                  placeholderTextColor={Colors.textMuted}
                  autoFocus
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  onKeyPress={(e) => e.nativeEvent.key === 'Escape' && close()}
                  accessibilityLabel="Search this shelf"
                  style={styles.input}
                />
                <Pressable onPress={close} hitSlop={8} style={styles.close} accessibilityRole="button" accessibilityLabel="Close search">
                  <Text style={styles.closeText}>✕</Text>
                </Pressable>
              </Animated.View>
            </>
          ) : (
            <Pressable onPress={() => setSearching(true)} hitSlop={6} style={styles.searchIcon} accessibilityRole="button" accessibilityLabel="Search this shelf">
              <SearchGlyph />
            </Pressable>
          )}
        </Animated.View>
      </View>
      {onChange && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
          <Chip small label="All" selected={statuses.length === 0 && owned === null} onPress={() => onChange({ statuses: [], owned: null })} />
          {STATUSES.map((s) => (
            <Chip
              key={s}
              small
              label={STATUS_LABELS[s]}
              selected={statuses.includes(s)}
              onPress={() => onChange({ statuses: statuses.includes(s) ? statuses.filter((x) => x !== s) : [...statuses, s], owned })}
            />
          ))}
          {/* Ownership is a separate filter that combines with the status ones; tap the lit chip again to clear it. */}
          <View style={styles.divider} />
          <Chip small label={ownedLabel} selected={owned === true} onPress={() => toggleOwned(true)} />
          <Chip small label="Not owned" selected={owned === false} onPress={() => toggleOwned(false)} />
        </ScrollView>
      )}
    </View>
  );
}

/** What a shelf shows when no book is left after searching and filtering. */
export function NoMatch({ search }: { search: string }) {
  return <Text style={styles.noMatch}>{search.trim() ? `No books match “${search.trim()}”.` : 'No books match these filters.'}</Text>;
}

/** The controls of your own shelf, kept in the UI store. */
export function SortBar() {
  const { sortMode, setSortMode, statusFilter, ownedFilter, setFilters, shelfSearch, setShelfSearch } = useUi();
  return (
    <ShelfControls
      sortMode={sortMode}
      onSortMode={setSortMode}
      search={shelfSearch}
      onSearch={setShelfSearch}
      filters={{ statuses: statusFilter, owned: ownedFilter, onChange: setFilters, ownedLabel: 'On my shelf' }}
    />
  );
}

const styles = StyleSheet.create({
  container: { gap: ROW_GAP, paddingBottom: BOTTOM },
  // Fixed heights that don't stretch: a sideways list would otherwise grow to share the screen with the shelf.
  sortRow: { height: SORT_ROW },
  filterRow: { height: FILTER_ROW, flexGrow: 0 },
  row: { gap: 8, paddingHorizontal: SIDE, alignItems: 'center' },
  sorts: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: SIDE + SORT_ROW + 8 },
  sortChips: { gap: 8, paddingLeft: 8, paddingRight: SIDE, alignItems: 'center' },
  field: {
    position: 'absolute',
    left: SIDE,
    top: 0,
    height: SORT_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: SORT_ROW / 2,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    // On the web, 'hidden' would let the browser scroll the growing field sideways to show the focused input.
    overflow: Platform.OS === 'web' ? ('clip' as 'hidden') : 'hidden',
  },
  searchIcon: { width: SORT_ROW - 2, height: SORT_ROW - 2, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  fieldInner: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  divider: { width: 1, height: 16, backgroundColor: Colors.border },
  input: { flex: 1, minWidth: 0, color: Colors.text, fontSize: 16, paddingHorizontal: 4, paddingVertical: 6, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  close: { paddingHorizontal: 14, paddingVertical: 8 },
  closeText: { color: Colors.textMuted, fontSize: 15 },
  noMatch: { color: Colors.textMuted, textAlign: 'center', marginTop: 60, paddingHorizontal: 32 },
});
