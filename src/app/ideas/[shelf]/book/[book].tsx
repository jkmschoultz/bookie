import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookPageCover, BookTitle } from '@/components/BookPage';
import { YourShelf } from '@/components/YourShelf';
import { Colors } from '@/constants/theme';
import { cachedIdeaShelf, fromIdea, getIdeaShelf, ideaBook, ideaShelfInfo, type IdeaShelf } from '@/services/ideas';
import type { Book } from '@/types';

/** A book from a shelf of reading ideas: what it is, and adding it to your own shelf. */
export default function IdeaBookScreen() {
  const { shelf: id, book: bookId } = useLocalSearchParams<{ shelf: string; book: string }>();
  const [shelf, setShelf] = useState<IdeaShelf | null>(() => cachedIdeaShelf(id) ?? null);
  const [problem, setProblem] = useState<string | null>(null);

  const info = ideaShelfInfo(id);
  useEffect(() => {
    if (shelf || !info) return;
    getIdeaShelf(info.id)
      .then(setShelf)
      .catch((e: Error) => setProblem(e.message));
  }, [info, shelf]);

  const book = shelf && ideaBook(shelf, bookId);
  if (book) return <IdeaDetails book={book} />;
  const message = shelf || !info ? 'This book is no longer on the shelf.' : problem;
  return <View style={styles.missing}>{message ? <Text style={styles.muted}>{message}</Text> : <ActivityIndicator color={Colors.accent} />}</View>;
}

function IdeaDetails({ book }: { book: Book }) {
  const insets = useSafeAreaInsets();
  const scrollY = useRef(0);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      alwaysBounceVertical
      onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={32}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
      <BookPageCover book={book} scrollY={scrollY} />
      <BookTitle book={book} />
      <YourShelf book={book} toAdd={(status) => fromIdea(book, status)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 22 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  muted: { color: Colors.textMuted, fontSize: 14, textAlign: 'center' },
});
