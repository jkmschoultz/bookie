import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccount } from '@/account/AccountProvider';
import { cachedClub, clubBookToDraw, finishClubBook, getClub, meetingDay, meetingsOf, nextMeetingOf, removeClubBook, setClubCurrent, type ClubBook, type ClubDetail } from '@/account/clubs';
import { alert } from '@/components/alert';
import { BookPageCover, BookTitle, Section } from '@/components/BookPage';
import { Button } from '@/components/clubs/Button';
import { MeetingPicker, meetingsValid } from '@/components/clubs/MeetingPicker';
import { MemberProgressList } from '@/components/clubs/MemberProgressList';
import { YourShelf } from '@/components/YourShelf';
import { Colors } from '@/constants/theme';
import { fromFriend } from '@/library/fromFriend';

/** One of a club's books: how everyone's getting on with it, adding it to your own shelf, and (for whoever runs the club) picking it. */
export default function ClubBookScreen() {
  const { id, book: bookId } = useLocalSearchParams<{ id: string; book: string }>();
  const { status, account } = useAccount();
  const [club, setClub] = useState<ClubDetail | null>(() => cachedClub(id) ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const signedIn = status === 'signedIn';
  useEffect(() => {
    if (club || !signedIn) return;
    getClub(id)
      .then(setClub)
      .catch((e) => setProblem(e instanceof Error ? e.message : 'Couldn’t load this book.'));
  }, [id, club, signedIn]);

  const book = club?.books.find((b) => b.id === bookId);
  if (club && book && account) return <Details club={club} item={book} you={account.id} />;
  const message = club ? 'This book is no longer in the club.' : (problem ?? (status === 'signedOut' ? 'Sign in to see your book clubs.' : null));
  return <View style={styles.missing}>{message ? <Text style={styles.muted}>{message}</Text> : <ActivityIndicator color={Colors.accent} />}</View>;
}

function Details({ club, item, you }: { club: ClubDetail; item: ClubBook; you: string }) {
  const insets = useSafeAreaInsets();
  const scrollY = useRef(0);
  const book = useMemo(() => clubBookToDraw(item), [item]);
  const isOwner = club.ownerId === you;
  const by = club.members.find((m) => m.userId === item.suggestedBy);

  // A club that meets regularly carries on doing so with its next book; a date picked by hand was for the last one.
  const [meetings, setMeetings] = useState(() => ({ schedule: club.schedule ?? null, meetOn: null as string | null }));
  const [busy, setBusy] = useState(false);

  /** Each of these changes the club, so it goes back there to show it. */
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      router.back();
    } catch (e) {
      alert('Couldn’t do that', e instanceof Error ? e.message : undefined);
      setBusy(false);
    }
  };
  const pick = () => act(() => setClubCurrent(club.id, item.id, meetings));
  const remove = () =>
    alert(`Remove ${item.book.title}?`, 'It goes from the club for everyone. Copies on people’s own shelves stay.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => act(() => removeClubBook(club.id, item.id)) },
    ]);

  const suggestedBy = by ? `Suggested by ${by.userId === you ? 'you' : by.name}` : null;
  const meetsOn = item.state === 'current' ? nextMeetingOf(meetingsOf(club)) : item.meetOn;
  const meeting = meetsOn ? `${item.state === 'past' ? 'Met' : 'Meeting'} ${meetingDay(meetsOn)}` : null;
  const line = [meeting, suggestedBy].filter(Boolean).join(' · ');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={32}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
      <BookPageCover book={book} scrollY={scrollY} flies={false} />
      <BookTitle book={book} />
      {!!line && <Text style={[styles.muted, { textAlign: 'center' }]}>{line}</Text>}

      <YourShelf book={book} toAdd={(status) => fromFriend(book, status)} />

      <Section title="How everyone’s getting on">
        <MemberProgressList club={club} bookId={item.id} you={you} />
        <Text style={styles.hint}>This follows the book on each member’s own shelf.</Text>
      </Section>

      {isOwner && (
        <Section title={item.state === 'current' ? 'The club’s book' : item.state === 'past' ? 'Read it again' : 'Pick this book'}>
          {item.state === 'current' ? (
            <Button title="We’ve finished it" primary disabled={busy} onPress={() => act(() => finishClubBook(club.id))} />
          ) : (
            <>
              <Text style={styles.muted}>When you meet (optional)</Text>
              <MeetingPicker value={meetings} onChange={setMeetings} />
              <Button title="Read this now" primary disabled={busy || !meetingsValid(meetings)} onPress={pick} />
            </>
          )}
        </Section>
      )}
      {(isOwner || (item.state === 'suggested' && item.suggestedBy === you)) && <Button title="Remove from the club" danger disabled={busy} onPress={remove} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 22, maxWidth: 640, width: '100%', alignSelf: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  muted: { color: Colors.textMuted, fontSize: 14 },
  hint: { color: Colors.textMuted, fontSize: 12 },
});
