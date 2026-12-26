import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { clubBookToDraw, type ClubBook } from '@/account/clubs';
import { ShelfRow } from '@/components/shelf/ShelfRow';
import { LABEL_MAX_WIDTH, type ShelfRow as Row } from '@/shelf/layout';
import { getSpineStyle } from '@/shelf/spineStyle';

/** One shelf of a club's books, to swipe along: what's been suggested, or what's been read together. */
export function ClubShelf({ label, books, onOpen }: { label: string; books: ClubBook[]; onOpen: (book: ClubBook) => void }) {
  const row = useMemo<Row>(() => {
    const items = books.map((b) => {
      const book = clubBookToDraw(b);
      const style = getSpineStyle(book);
      return { kind: 'spine' as const, key: b.id, book, style, width: style.width };
    });
    const width = items.reduce((sum, i) => sum + i.width, 0);
    return { key: label, items, width, labels: [{ groupKey: label, label, count: books.length, x: 0, width: LABEL_MAX_WIDTH }] };
  }, [label, books]);
  const open = (drawn: { id: number }) => {
    const found = row.items.findIndex((i) => i.kind === 'spine' && i.book.id === drawn.id);
    if (books[found]) onOpen(books[found]);
  };
  return (
    <View style={styles.shelf}>
      <ShelfRow row={row} scrollable zoom={1} onOpen={open} onLongPress={open} />
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { borderRadius: 8, overflow: 'hidden' },
});
