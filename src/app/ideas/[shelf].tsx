import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { alert } from '@/components/alert';
import { NoMatch, ShelfControls } from '@/components/SortBar';
import { Bookcase } from '@/components/shelf/Bookcase';
import { Colors } from '@/constants/theme';
import { PULL_OUT_MS, useBookFlight, type SpineRect } from '@/library/bookFlight';
import { cachedIdeaShelf, getIdeaShelf, ideaBookId, ideaShelfInfo, type IdeaShelf } from '@/services/ideas';
import { filterBooks, NO_FILTER } from '@/shelf/filter';
import type { SortMode } from '@/shelf/grouping';
import { useUi } from '@/store/uiStore';
import type { Book } from '@/types';

/** The sorts that mean something for books nobody here has read. */
const MODES: SortMode[] = ['genre', 'author', 'title', 'published'];

const showBook = (book: Book) => alert(book.title, `by ${book.authors.join(', ')}`);

/** Opened from the Friends hallway, which has turned to face this bookcase: the shelf fades in over it. */
const FROM_HALLWAY = FadeIn.duration(450).reduceMotion(ReduceMotion.Never);
const BACK_TO_HALLWAY = FadeOut.duration(450).reduceMotion(ReduceMotion.Never);

/** A shelf of reading ideas (trending, bestsellers…), like a friend's shelf: tapping a book opens its page. */
export default function IdeaShelfScreen() {
  const { shelf: id, from } = useLocalSearchParams<{ shelf: string; from?: string }>();
  const info = ideaShelfInfo(id);
  const insets = useSafeAreaInsets();
  const layoutMode = useUi((s) => s.layoutMode);
  const [sortMode, setSortMode] = useState<SortMode>('genre');
  const [typed, setTyped] = useState('');
  const search = useDeferredValue(typed);
  const [shelf, setShelf] = useState<IdeaShelf | null>(() => cachedIdeaShelf(id) ?? null);
  const [problem, setProblem] = useState<string | null>(null);

  const shelfId = info?.id;
  const load = useCallback(() => {
    if (!shelfId) return;
    getIdeaShelf(shelfId)
      .then(setShelf)
      .catch((e: Error) => setProblem(e.message));
  }, [shelfId]);
  useEffect(load, [load]);

  const visible = useMemo(() => filterBooks(shelf?.books ?? [], { ...NO_FILTER, search }), [shelf, search]);

  // Tapping a book opens its page, as on your own shelf: on the web it flies there from the shelf (see BookFlight).
  const reduceMotion = useReducedMotion();
  const startFlight = useBookFlight((f) => f.start);
  const openBook = (book: Book, rect?: SpineRect) => {
    if (!shelf) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const open = () => router.push({ pathname: '/ideas/[shelf]/book/[book]', params: { shelf: id, book: ideaBookId(shelf, book) } });
    if (rect && Platform.OS === 'web' && !reduceMotion) {
      startFlight(book, rect);
      setTimeout(open, PULL_OUT_MS);
    } else open();
  };

  return (
    <Animated.View style={styles.screen} entering={from === 'hallway' ? FROM_HALLWAY : undefined} exiting={from === 'hallway' ? BACK_TO_HALLWAY : undefined}>
      <Stack.Screen options={{ title: info?.title ?? 'Reading ideas' }} />
      {!info ? (
        <Text style={styles.message}>There’s no shelf here.</Text>
      ) : shelf ? (
        <>
          <Text style={styles.count} numberOfLines={1}>
            {info.about}
          </Text>
          <ShelfControls sortMode={sortMode} onSortMode={setSortMode} modes={MODES} search={typed} onSearch={setTyped} />
          {visible.length ? (
            <Bookcase books={visible} sortMode={sortMode} layoutMode={layoutMode} onOpen={openBook} onLongPress={showBook} bottomInset={insets.bottom} />
          ) : (
            <NoMatch search={search} />
          )}
        </>
      ) : problem ? (
        <>
          <Text style={styles.message}>{problem}</Text>
          <Pressable
            style={styles.retry}
            onPress={() => {
              setProblem(null);
              load();
            }}
            accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </>
      ) : (
        <ActivityIndicator color={Colors.accent} style={{ marginTop: 60 }} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  count: { color: Colors.textMuted, fontSize: 13, paddingHorizontal: 16, paddingVertical: 8 },
  message: { color: Colors.textMuted, fontSize: 15, textAlign: 'center', marginTop: 60, paddingHorizontal: 32, lineHeight: 21 },
  retry: { alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  retryText: { color: Colors.accent, fontSize: 16, fontWeight: '700' },
});
