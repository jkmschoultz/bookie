import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { findCoverOptions } from '@/services/metadata/covers';
import { fetchAhead, withDetails } from '@/services/metadata/details';
import { completeSearchResult, type OLSearchDoc } from '@/services/metadata/lookup';
import { coverUrl } from '@/services/metadata/openLibrary';
import { searchBooks } from '@/services/metadata/search';
import { useUi } from '@/store/uiStore';

/** How long results stand, with no more typing, before details are fetched ahead. */
const SETTLED_MS = 500;
/** Covers that fit across a phone. */
const COVERS_AHEAD = 5;

export default function SearchScreen() {
  const setDraft = useUi((s) => s.setDraft);
  const [query, setQuery] = useState('');
  /** What the last finished search found, and which search that was: they stay up while the next one is on its way. */
  const [results, setResults] = useState<{ query: string; docs: OLSearchDoc[] }>({ query: '', docs: [] });
  const [searching, setSearching] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const found = await searchBooks(q, ctrl.signal);
        if (!ctrl.signal.aborted) setResults({ query: q, docs: found });
      } catch {
        if (!ctrl.signal.aborted) setError('Search failed. Check your connection.');
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 400);
    // Typing on, or leaving, calls this search off.
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setSearching(false);
    };
  }, [query]);

  // Once a search has settled, get the first few books' details ahead of a tap; typing again calls that off.
  useEffect(() => {
    if (!results.docs.length || results.query !== query.trim()) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => fetchAhead(results.docs, ctrl.signal), SETTLED_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [results, query]);

  const tooShort = query.trim().length < 3;

  const choose = async (doc: OLSearchDoc) => {
    setOpening(doc.key);
    try {
      // Its other covers are wanted on the next page, so they start loading now too.
      findCoverOptions({ workKey: doc.key, title: doc.title }).then((urls) => Image.prefetch(urls.slice(0, COVERS_AHEAD)).catch(() => {}));
      setDraft(await completeSearchResult(await withDetails(doc)));
      // The work key lets the form offer the covers of the book's other editions.
      router.push({ pathname: '/add/manual', params: { work: doc.key } });
    } finally {
      setOpening(null);
    }
  };

  return (
    // The list is the screen's main container so iOS can inset it below the see-through header; the search box
    // rides at the top of it.
    <FlatList
      data={tooShort ? [] : results.docs}
      keyExtractor={(d) => d.key}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screen}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.header}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Title, author, both, or ISBN"
            placeholderTextColor={Colors.textMuted}
            autoFocus
            returnKeyType="search"
            style={styles.input}
          />
          {searching && !tooShort && <ActivityIndicator color={Colors.accent} style={{ marginTop: 12 }} />}
          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      renderItem={({ item }) => (
        <Pressable style={({ pressed }) => [styles.result, pressed && { backgroundColor: Colors.surface }]} onPress={() => choose(item)} disabled={!!opening}>
          {item.cover_i ? (
            <Image source={coverUrl(item.cover_i, 'S')} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={[styles.thumb, { backgroundColor: Colors.surfaceRaised }]} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {[item.author_name?.join(', '), item.first_publish_year].filter(Boolean).join(' · ')}
            </Text>
            {item.number_of_pages_median && <Text style={styles.meta}>{item.number_of_pages_median} pages</Text>}
          </View>
          {opening === item.key && <ActivityIndicator color={Colors.accent} />}
        </Pressable>
      )}
      ListEmptyComponent={
        !tooShort && !error && results.query === query.trim() ? <Text style={styles.empty}>No books found.</Text> : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  header: { marginBottom: 4 },
  input: {
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  result: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 8 },
  thumb: { width: 44, height: 66, borderRadius: 3 },
  title: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  meta: { color: Colors.textMuted, fontSize: 13, marginTop: 2 },
  empty: { color: Colors.textMuted, textAlign: 'center', marginTop: 40 },
  error: { color: Colors.danger, marginTop: 12 },
});
