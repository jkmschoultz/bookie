import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { acceptClubInvite, membersLine, removeFromClub, type ClubInvite } from '@/account/clubs';
import { useAccount } from '@/account/AccountProvider';
import { alert } from '@/components/alert';
import { Sheet } from '@/components/Sheet';
import { Colors, Fonts } from '@/constants/theme';

import { Button } from './Button';
import { ShareChoice } from './ShareChoice';

/** A friend's invitation to a club, opened from the hallway: join or decline. */
export function ClubInviteSheet({ invite, onClose, onJoined, onDeclined }: { invite: ClubInvite | null; onClose: () => void; onJoined: (id: string) => void; onDeclined: () => void }) {
  const { account } = useAccount();
  // Kept while the sheet slides away.
  const [shown, setShown] = useState(invite);
  const [chosen, setChosen] = useState<boolean | null>(null);
  if (invite && invite !== shown) {
    setShown(invite);
    setChosen(null);
  }
  const share = chosen ?? account?.shelfVisible ?? false;
  const [busy, setBusy] = useState(false);
  const act = async (action: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    try {
      await action();
      done();
    } catch (e) {
      alert('Couldn’t do that', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  if (!shown || !account) return null;
  return (
    <Sheet visible={!!invite} onClose={onClose} accessibilityLabel={`Invitation to ${shown.name}`}>
      <Text style={styles.title}>{shown.name}</Text>
      <Text style={styles.text}>
        {shown.invitedBy ? `${shown.invitedBy} invites you to this book club.` : 'You’re invited to this book club.'} {membersLine(shown.members)} so far. They’ll see your name and the books you suggest.
      </Text>
      <ShareChoice value={share} onChange={setChosen} disabled={busy} />
      <View style={styles.buttons}>
        <Button title="Decline" grow disabled={busy} onPress={() => act(() => removeFromClub(shown.id, account.id), onDeclined)} />
        <Button title="Join" primary grow disabled={busy} onPress={() => act(() => acceptClubInvite(shown.id, share), () => onJoined(shown.id))} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { color: Colors.text, fontSize: 20, fontFamily: Fonts.serif, fontWeight: '700' },
  text: { color: Colors.textMuted, fontSize: 14, lineHeight: 19 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
