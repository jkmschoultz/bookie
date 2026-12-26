import { router, Stack, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccount } from '@/account/AccountProvider';
import {
  cachedClub,
  clubBookToDraw,
  currentBook,
  deleteClub,
  getClub,
  markClubSeen,
  meetingDay,
  meetingsOf,
  membersLine,
  nextMeetingOf,
  removeFromClub,
  scheduleLine,
  setClubSharing,
  type ClubBook,
  type ClubDetail,
} from '@/account/clubs';
import { alert } from '@/components/alert';
import { Section } from '@/components/BookPage';
import { Button } from '@/components/clubs/Button';
import { ClubShelf } from '@/components/clubs/ClubShelf';
import { InviteSheet } from '@/components/clubs/InviteSheet';
import { MeetingSheet } from '@/components/clubs/MeetingSheet';
import { Initial, MemberProgressList } from '@/components/clubs/MemberProgressList';
import { ShareChoice } from '@/components/clubs/ShareChoice';
import { Cover } from '@/components/Cover';
import { Colors, Fonts } from '@/constants/theme';

/** Opened from the Friends hallway, which has turned to face the club's bookcase: the club fades in over it. */
const FROM_HALLWAY = FadeIn.duration(450).reduceMotion(ReduceMotion.Never);
const BACK_TO_HALLWAY = FadeOut.duration(450).reduceMotion(ReduceMotion.Never);

const why = (e: unknown) => (e instanceof Error ? e.message : undefined);
const leave = () => (router.canGoBack() ? router.back() : router.replace('/friends'));

/** A book club: the book you're reading now and how everyone's getting on, what's suggested next, and what you've read. */
export default function ClubScreen() {
  const { id, from, invite } = useLocalSearchParams<{ id: string; from?: string; invite?: string }>();
  const { status, account } = useAccount();
  const navigation = useNavigation();
  const [club, setClub] = useState<ClubDetail | null>(() => cachedClub(id) ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const [inviting, setInviting] = useState(invite === '1');

  const load = useCallback(async () => {
    try {
      const next = await getClub(id);
      setClub(next);
      setProblem(null);
      markClubSeen(next);
    } catch (e) {
      setProblem(why(e) ?? 'Couldn’t load this club.');
    }
  }, [id]);
  useEffect(() => {
    // The app can start here, when the page is opened afresh.
    SplashScreen.hideAsync();
  }, []);
  const signedIn = status === 'signedIn';
  useFocusEffect(
    useCallback(() => {
      if (signedIn) load();
    }, [signedIn, load]),
  );

  return (
    <Animated.View style={styles.screen} entering={from === 'hallway' ? FROM_HALLWAY : undefined} exiting={from === 'hallway' ? BACK_TO_HALLWAY : undefined}>
      <Stack.Screen
        options={{
          title: club?.name ?? 'Book club',
          // Opened from an invite link or afresh, there's nothing to go back to.
          ...(navigation.canGoBack()
            ? null
            : {
                headerLeft: () => (
                  <Pressable onPress={() => router.replace('/')} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.invite}>My shelf</Text>
                  </Pressable>
                ),
              }),
          headerRight: () =>
            club ? (
              <Pressable onPress={() => setInviting(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Invite people">
                <Text style={styles.invite}>Invite</Text>
              </Pressable>
            ) : null,
        }}
      />
      {club && account ? (
        <>
          <Club club={club} you={account.id} onInvite={() => setInviting(true)} onChanged={load} onShare={(share) => setClub({ ...club, share })} />
          <InviteSheet club={club} visible={inviting} isOwner={club.ownerId === account.id} onClose={() => setInviting(false)} onChanged={load} />
        </>
      ) : status === 'signedOut' || status === 'unavailable' ? (
        <Text style={styles.message}>Sign in to see your book clubs.</Text>
      ) : problem ? (
        <Text style={styles.message}>{problem}</Text>
      ) : (
        <ActivityIndicator color={Colors.accent} style={{ marginTop: 60 }} />
      )}
    </Animated.View>
  );
}

function Club({ club, you, onInvite, onChanged, onShare }: { club: ClubDetail; you: string; onInvite: () => void; onChanged: () => Promise<void>; onShare: (share: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const isOwner = club.ownerId === you;
  const current = currentBook(club);
  const suggested = useMemo(() => club.books.filter((b) => b.state === 'suggested'), [club.books]);
  const past = useMemo(() => club.books.filter((b) => b.state === 'past'), [club.books]);
  const [saving, setSaving] = useState(false);
  const [settingMeeting, setSettingMeeting] = useState(false);
  const meetings = meetingsOf(club);
  const meeting = nextMeetingOf(meetings);

  const openBook = (b: ClubBook) => router.push({ pathname: '/clubs/[id]/book/[book]', params: { id: club.id, book: b.id } });
  const suggest = () => router.push({ pathname: '/clubs/[id]/suggest', params: { id: club.id } });

  const share = async (on: boolean) => {
    setSaving(true);
    onShare(on);
    try {
      await setClubSharing(club.id, on);
      await onChanged();
    } catch (e) {
      onShare(!on);
      alert('Couldn’t change that', why(e));
    } finally {
      setSaving(false);
    }
  };

  const ask = (title: string, message: string, button: string, action: () => Promise<unknown>, done: () => unknown) =>
    alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: button,
        style: 'destructive',
        onPress: async () => {
          try {
            await action();
            await done();
          } catch (e) {
            alert('Couldn’t do that', why(e));
          }
        },
      },
    ]);

  const leaveClub = () =>
    ask(
      `Leave ${club.name}?`,
      club.members.length === 1 ? 'You’re the only one in it, so the club and its books go too.' : isOwner ? 'The member who’s been here longest will run it.' : 'You can come back with a new invitation.',
      'Leave',
      () => removeFromClub(club.id, you),
      leave,
    );

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}>
      <Section title="Reading now">
        {current ? (
          <View style={styles.now}>
            <Pressable style={styles.nowBook} onPress={() => openBook(current)} accessibilityRole="button" accessibilityLabel={`${current.book.title}. Open its page`}>
              <Cover book={clubBookToDraw(current)} width={96} />
              <View style={styles.nowText}>
                <Text style={styles.bookTitle}>{current.book.title}</Text>
                <Text style={styles.muted}>{current.book.authors.join(', ')}</Text>
                <Text style={styles.meeting}>{meeting ? `Meeting ${meetingDay(meeting)}` : 'No meeting date yet'}</Text>
                {meetings.schedule && <Text style={styles.muted}>{scheduleLine(meetings.schedule)}</Text>}
              </View>
            </Pressable>
            {isOwner && <Button title={meeting ? 'Change when you meet' : 'Set when you meet'} onPress={() => setSettingMeeting(true)} />}
            <MemberProgressList key={`${current.id}|${club.share}`} club={club} bookId={current.id} you={you} />
          </View>
        ) : (
          <Text style={styles.muted}>
            {isOwner ? (suggested.length ? 'Nothing picked yet. Tap a suggestion below to pick it.' : 'Nothing picked yet. Suggest a book, then pick it to start reading.') : 'Nothing picked yet. Suggest something you’d like to read together.'}
          </Text>
        )}
      </Section>

      <Section title="Suggested next">
        {suggested.length > 0 && <ClubShelf label="Suggested" books={suggested} onOpen={openBook} />}
        <Button title="Suggest a book" onPress={suggest} />
      </Section>

      {past.length > 0 && (
        <Section title="Read together">
          <ClubShelf label="Read together" books={past} onOpen={openBook} />
        </Section>
      )}

      <Section title={membersLine(club.members.length)}>
        {club.members.map((m) => (
          <View key={m.userId} style={styles.member}>
            <Initial name={m.name} />
            <Text style={styles.memberName} numberOfLines={1}>
              {m.userId === you ? `${m.name} (you)` : m.name}
            </Text>
            {m.userId === club.ownerId && <Text style={styles.muted}>Runs the club</Text>}
            {isOwner && m.userId !== you && (
              <Pressable
                onPress={() => ask(`Remove ${m.name}?`, 'They lose the club straight away, and the invite link stops working.', 'Remove', () => removeFromClub(club.id, m.userId), onChanged)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${m.name}`}>
                <Text style={styles.remove}>Remove</Text>
              </Pressable>
            )}
          </View>
        ))}
        <Button title="Invite people" onPress={onInvite} />
      </Section>

      <Section title="Your settings">
        <ShareChoice value={club.share} onChange={share} disabled={saving} />
        <View style={styles.buttons}>
          {isOwner && <Button title="Rename" grow onPress={() => router.push({ pathname: '/clubs/new', params: { rename: club.id } })} />}
          <Button title="Leave" grow danger onPress={leaveClub} />
          {isOwner && club.members.length > 1 && (
            <Button title="Delete" grow danger onPress={() => ask(`Delete ${club.name}?`, 'The club and its books go for everyone in it. Nobody’s own shelf changes.', 'Delete', () => deleteClub(club.id), leave)} />
          )}
        </View>
      </Section>
      {isOwner && <MeetingSheet club={club} visible={settingMeeting} onClose={() => setSettingMeeting(false)} onChanged={onChanged} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  invite: { color: Colors.accent, fontSize: 16, fontWeight: '600', paddingHorizontal: 12 },
  message: { color: Colors.textMuted, fontSize: 15, textAlign: 'center', marginTop: 60, paddingHorizontal: 32, lineHeight: 21 },
  content: { padding: 16, gap: 28, maxWidth: 640, width: '100%', alignSelf: 'center' },
  now: { backgroundColor: Colors.surface, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 18 },
  nowBook: { flexDirection: 'row', gap: 16 },
  nowText: { flex: 1, justifyContent: 'center', gap: 4 },
  bookTitle: { color: Colors.text, fontFamily: Fonts.serif, fontSize: 21, fontWeight: '700' },
  meeting: { color: Colors.accent, fontSize: 15, fontWeight: '600', marginTop: 6 },
  muted: { color: Colors.textMuted, fontSize: 14, lineHeight: 20 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  memberName: { flex: 1, color: Colors.text, fontSize: 16 },
  remove: { color: Colors.textMuted, fontSize: 14, fontWeight: '600' },
  buttons: { flexDirection: 'row', gap: 10 },
});
