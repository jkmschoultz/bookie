import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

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
/** How tall the bar is on a shelf that isn't being searched: with the filter row, and without. */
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
  const close = () => {
    setSearching(false);
    onSearch('');
  };
  const { statuses = [], owned = null, onChange, ownedLabel = '' } = filters ?? {};
  const toggleOwned = (value: boolean) => onChange?.({ statuses, owned: owned === value ? null : value });

  return (
    <View style={styles.container}>
      {searching && (
        <View style={styles.searchRow}>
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
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sortRow} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {!searching && (
          <>
            <Pressable onPress={() => setSearching(true)} hitSlop={6} style={styles.searchButton} accessibilityRole="button" accessibilityLabel="Search this shelf">
              <SearchGlyph />
            </Pressable>
            <View style={styles.divider} />
          </>
        )}
        {modes.map((mode) => (
          <Chip key={mode} label={SORT_LABELS[mode]} selected={sortMode === mode} onPress={() => onSortMode(mode)} />
        ))}
      </ScrollView>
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
  sortRow: { height: SORT_ROW, flexGrow: 0 },
  filterRow: { height: FILTER_ROW, flexGrow: 0 },
  row: { gap: 8, paddingHorizontal: 16, alignItems: 'center' },
  searchButton: { width: SORT_ROW, height: SORT_ROW, borderRadius: SORT_ROW / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  divider: { width: 1, height: 16, backgroundColor: Colors.border },
  searchRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  input: { flex: 1, minWidth: 0, color: Colors.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 9, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  close: { paddingHorizontal: 14, paddingVertical: 8 },
  closeText: { color: Colors.textMuted, fontSize: 15 },
  noMatch: { color: Colors.textMuted, textAlign: 'center', marginTop: 60, paddingHorizontal: 32 },
});
