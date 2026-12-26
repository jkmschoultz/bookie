import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Platform, StyleSheet, View, useWindowDimensions, type ListRenderItem } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Wood } from '@/constants/theme';
import { arrangeShelves } from '@/shelf/arrange';
import { SORT_LABELS, type SortMode } from '@/shelf/grouping';
import type { LayoutMode, ShelfRow as Row } from '@/shelf/layout';
import { shelfMetrics, shelfZoom } from '@/shelf/zoom';
import type { SpineRect } from '@/library/bookFlight';
import type { Book } from '@/types';

import { ShelfRow } from './ShelfRow';

interface Props {
  books: Book[];
  sortMode: SortMode;
  layoutMode: LayoutMode;
  onOpen: (book: Book, from?: SpineRect) => void;
  onLongPress: (book: Book) => void;
  bottomInset?: number;
}

/** Which way the bookcases move: the old one off to that side with the new one behind it, or pushed down by it. */
type Move = 'left' | 'right' | 'down';

/** The sorts in the order of their buttons, which always follow this one. */
const SORT_ORDER = Object.keys(SORT_LABELS) as SortMode[];
/** Going to a sort further right moves along to the right, so the bookcases go left; and the other way round. */
const towards = (from: SortMode, to: SortMode): Move => (SORT_ORDER.indexOf(to) > SORT_ORDER.indexOf(from) ? 'left' : 'right');

/** One arrangement of the shelf: the one you're looking at, or an earlier one on its way out. */
interface Scene extends Pick<Props, 'books' | 'sortMode' | 'layoutMode'> {
  id: number;
  filterKey: string;
  empty: ReactNode;
  /** How it came in; not set for the first one, which just fades in. */
  enter?: Move;
  leave?: Move;
}

const SLIDE = { duration: 420, easing: Easing.inOut(Easing.cubic) };
const FALL = { duration: 400, easing: Easing.in(Easing.quad) };
/** A bookcase that lands lifts this much of its height, and settles. */
const BOUNCE = 0.018;
/** Bookcases on their way out at once, at most, when sorts are tapped quickly. */
const MOST_LEAVING = 2;

/**
 * The bookcase, which is swapped for a new one when the books are sorted or filtered differently. A new sort slides in
 * from the side its button is on, as the old one goes the other way; new filters drop a bookcase in from above, which pushes the old one down and
 * off the screen. Searching, or a book that changes, just updates the one that's there.
 */
export function Bookcase({ filterKey = '', empty = null, ...props }: Props & { /** Changes when the filters do. */ filterKey?: string; /** Shown when there are no books. */ empty?: ReactNode }) {
  const { books, sortMode, layoutMode } = props;
  const reducedMotion = useReducedMotion();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: window.height });
  const [scenes, setScenes] = useState<Scene[]>([{ id: 0, books, sortMode, layoutMode, filterKey, empty }]);

  // The last scene is the current one. It's compared with the props while rendering, so the old bookcase never shows
  // the new books.
  const current = scenes[scenes.length - 1];
  const sorted = current.sortMode !== sortMode;
  if (sorted || current.layoutMode !== layoutMode || current.filterKey !== filterKey) {
    const move: Move | undefined = reducedMotion || current.layoutMode !== layoutMode ? undefined : sorted ? towards(current.sortMode, sortMode) : 'down';
    const next: Scene = { id: current.id + 1, books, sortMode, layoutMode, filterKey, empty, enter: move };
    setScenes(move ? [...scenes.slice(0, -1), { ...current, leave: move }].slice(-MOST_LEAVING).concat(next) : [next]);
  } else if (current.books !== books) {
    setScenes([...scenes.slice(0, -1), { ...current, books }]);
  }

  // Side by side, the two bookcases share the upright between them.
  const step = { x: size.width - shelfMetrics(shelfZoom(window.width)).sidePanel, y: size.height };

  const onGone = useCallback((id: number) => setScenes((all) => all.filter((s) => s.id !== id)), [setScenes]);

  return (
    <View style={styles.stage} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {scenes.map((scene) => (
        <Moving key={scene.id} scene={scene} step={step} onGone={onGone}>
          {scene.books.length ? <Case {...props} books={scene.books} sortMode={scene.sortMode} layoutMode={scene.layoutMode} /> : scene === current ? empty : scene.empty}
        </Moving>
      ))}
    </View>
  );
}

/** Brings a scene in, and takes it out again. Both move in step, so the two bookcases stay side by side. */
function Moving({ scene, step, onGone, children }: { scene: Scene; /** How far apart two bookcases are, across and down. */ step: { x: number; y: number }; onGone: (id: number) => void; children: ReactNode }) {
  const { id, enter, leave } = scene;
  // In steps: 1 is where the next bookcase stands to the right, or below.
  const x = useSharedValue(enter === 'left' ? 1 : enter === 'right' ? -1 : 0);
  const y = useSharedValue(enter === 'down' ? -1 : 0);

  useEffect(() => {
    if (enter === 'left' || enter === 'right') x.set(withTiming(0, SLIDE));
    if (enter === 'down') y.set(withSequence(withTiming(0, FALL), withTiming(-BOUNCE, { duration: 80, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 80, easing: Easing.in(Easing.quad) })));
  }, [enter, x, y]);

  useEffect(() => {
    if (!leave) return;
    if (leave !== 'down') x.set(withTiming(leave === 'left' ? -1 : 1, SLIDE));
    else y.set(withTiming(1, FALL));
    const timer = setTimeout(() => onGone(id), (leave === 'down' ? FALL : SLIDE).duration + 60);
    return () => clearTimeout(timer);
  }, [leave, id, onGone, x, y]);

  const { x: across, y: down } = step;
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * across }, { translateY: y.value * down }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, moved]} pointerEvents={leave ? 'none' : 'auto'} aria-hidden={!!leave}>
      <Animated.View style={styles.container} entering={enter ? undefined : FadeIn.duration(260)}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

/**
 * One bookcase: a vertical list of shelves (swipe up/down), each shelf
 * a horizontal list of books (swipe left/right). Side panels frame it all.
 * In a wide window everything in it is drawn bigger (see shelfZoom); the rest of the screen is not.
 */
function Case({ books, sortMode, layoutMode, onOpen, onLongPress, bottomInset = 0 }: Props) {
  const { width } = useWindowDimensions();
  const zoom = shelfZoom(width);
  const m = shelfMetrics(zoom);
  const shelfWidth = width - 2 * (m.gutter + m.sidePanel);

  // Letters and decades are combined into ranges of about a screen of books each ("A–D", "1960s–1980s").
  const rows = useMemo(
    () => arrangeShelves(books, { sortMode, layoutMode, shelfWidth, zoom, gap: m.gap }),
    [books, sortMode, layoutMode, shelfWidth, zoom, m.gap],
  );

  const renderRow = useCallback<ListRenderItem<Row>>(
    ({ item }) => <ShelfRow row={item} scrollable={item.width > shelfWidth} zoom={zoom} onOpen={onOpen} onLongPress={onLongPress} />,
    [onOpen, onLongPress, shelfWidth, zoom],
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={renderRow}
        getItemLayout={(_, index) => ({ length: m.rowHeight, offset: m.rowHeight * index, index })}
        snapToInterval={m.rowHeight}
        // react-native-web ignores snapToInterval; its pagingEnabled is CSS scroll-snap on each row, which matches it.
        pagingEnabled={Platform.OS === 'web'}
        snapToAlignment="start"
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomInset }}
        ListFooterComponent={<LinearGradient colors={Wood.backPanel} style={{ height: 60 * zoom }} />}
        windowSize={7}
      />
      <LinearGradient colors={Wood.side} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { left: 0, width: m.sidePanel }]} pointerEvents="none" />
      <LinearGradient colors={Wood.side} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { right: 0, width: m.sidePanel }]} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  stage: { flex: 1, overflow: 'hidden' },
  side: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    shadowColor: '#000',
    shadowOpacity: 0.7,
    shadowRadius: 5,
    elevation: 8,
  },
});
