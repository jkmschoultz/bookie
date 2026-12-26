import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { getClubLink, inviteToClub, removeFromClub, type ClubDetail, type ClubLink } from '@/account/clubs';
import { friendName, getFriends, type Friend } from '@/account/friends';
import { alert } from '@/components/alert';
import { Sheet } from '@/components/Sheet';
import { Colors, Fonts } from '@/constants/theme';
import { CLUB_MEMBERS_MAX, INVITE_DAYS } from '@shared/clubs';

import { Button } from './Button';
import { Initial } from './MemberProgressList';

const why = (e: unknown) => (e instanceof Error ? e.message : undefined);

/** Phones have a share sheet; a computer's browser copies the link instead. */
const canShare = () => Platform.OS !== 'web' || (typeof navigator !== 'undefined' && !!navigator.share && navigator.maxTouchPoints > 0);

/** Getting people into a club: a link for anyone, and your friends by name. */
export function InviteSheet({ club, visible, isOwner, onClose, onChanged }: { club: ClubDetail; visible: boolean; isOwner: boolean; onClose: () => void; onChanged: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="Invite people" style={{ maxHeight: '85%' }}>
      <Invite club={club} isOwner={isOwner} onChanged={onChanged} />
    </Sheet>
  );
}

function Invite({ club, isOwner, onChanged }: { club: ClubDetail; isOwner: boolean; onChanged: () => void }) {
  const [link, setLink] = useState<ClubLink | null>(null);
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getClubLink(club.id)
      .then(setLink)
      .catch((e) => setLinkProblem(why(e) ?? 'Couldn’t make a link.'));
    getFriends()
      .then((l) => setFriends(l.friends))
      .catch(() => setFriends([]));
  }, [club.id]);

  const send = async () => {
    if (!link) return;
    const text = `Join “${club.name}”, our book club on Bookie`;
    if (canShare()) {
      // Closing the share sheet without sending isn't a problem to report.
      if (Platform.OS === 'web') await navigator.share({ title: club.name, text, url: link.url }).catch(() => {});
      else await Share.share({ message: `${text}: ${link.url}` }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      alert('Copy this link', link.url);
    }
  };

  const reset = () =>
    alert('Make a new link?', 'The old one stops working. People already in the club stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New link',
        onPress: async () => {
          try {
            setLink(await getClubLink(club.id, true));
            setCopied(false);
          } catch (e) {
            alert('Couldn’t make a new link', why(e));
          }
        },
      },
    ]);

  const act = async (userId: string, action: () => Promise<unknown>) => {
    setBusy(userId);
    try {
      await action();
      onChanged();
    } catch (e) {
      alert('Couldn’t do that', why(e));
    } finally {
      setBusy(null);
    }
  };

  const members = new Set(club.members.map((m) => m.userId));
  const invited = new Set(club.invited.map((m) => m.userId));
  const others = (friends ?? []).filter((f) => !members.has(f.userId));

  return (
    <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Invite people</Text>
      <Text style={styles.text}>Send a link</Text>
      <Text style={styles.hint}>
        Anyone who opens it can join, even without an account yet. It works for up to {INVITE_DAYS} days. A club has room for {CLUB_MEMBERS_MAX}.
      </Text>
      {link ? (
        <>
          <Text selectable style={styles.link} numberOfLines={2}>
            {link.url}
          </Text>
          <View style={styles.buttons}>
            <Button title={canShare() ? 'Share link' : copied ? 'Copied' : 'Copy link'} primary grow onPress={send} />
            {isOwner && <Button title="New link" onPress={reset} />}
          </View>
        </>
      ) : linkProblem ? (
        <Text style={styles.hint}>{linkProblem}</Text>
      ) : (
        <ActivityIndicator color={Colors.accent} />
      )}

      <Text style={[styles.text, { marginTop: 10 }]}>Or invite a friend</Text>
      {friends == null ? (
        <ActivityIndicator color={Colors.accent} />
      ) : !others.length ? (
        <Text style={styles.hint}>{friends.length ? 'All your friends on Bookie are in the club.' : 'You have no friends on Bookie yet. Send them the link instead.'}</Text>
      ) : (
        others.map((f) => (
          <View key={f.userId} style={styles.row}>
            <Initial name={friendName(f)} />
            <Text style={styles.name} numberOfLines={1}>
              {friendName(f)}
            </Text>
            {invited.has(f.userId) ? (
              <Button title="Take back" disabled={busy != null} onPress={() => act(f.userId, () => removeFromClub(club.id, f.userId))} />
            ) : (
              <Button title="Invite" disabled={busy != null} onPress={() => act(f.userId, () => inviteToClub(club.id, f.userId))} />
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10, paddingBottom: 4 },
  title: { color: Colors.text, fontFamily: Fonts.serif, fontSize: 20, fontWeight: '700' },
  text: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  hint: { color: Colors.textMuted, fontSize: 14, lineHeight: 19 },
  link: { color: Colors.accent, fontSize: 14, backgroundColor: Colors.background, borderRadius: 10, padding: 12, overflow: 'hidden' },
  buttons: { flexDirection: 'row', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, color: Colors.text, fontSize: 16 },
});
