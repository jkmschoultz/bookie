import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { currentBook, meetingsOf, setClubCurrent, type ClubDetail } from '@/account/clubs';
import { alert } from '@/components/alert';
import { Sheet } from '@/components/Sheet';
import { Colors, Fonts } from '@/constants/theme';

import { Button } from './Button';
import { MeetingPicker, meetingsValid } from './MeetingPicker';

/** Changing when the club meets, for whoever runs it. */
export function MeetingSheet({ club, visible, onClose, onChanged }: { club: ClubDetail; visible: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="When you meet">
      <Meeting club={club} onClose={onClose} onChanged={onChanged} />
    </Sheet>
  );
}

function Meeting({ club, onClose, onChanged }: { club: ClubDetail; onClose: () => void; onChanged: () => Promise<void> }) {
  const [value, setValue] = useState(() => meetingsOf(club));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const book = currentBook(club);
    if (!book) return onClose();
    setBusy(true);
    try {
      await setClubCurrent(club.id, book.id, value);
      await onChanged();
      onClose();
    } catch (e) {
      alert('Couldn’t save that', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.content}>
      <Text style={styles.title}>When you meet</Text>
      <MeetingPicker value={value} onChange={setValue} />
      <Button title="Save" primary disabled={busy || !meetingsValid(value)} onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, padding: 20 },
  title: { color: Colors.text, fontSize: 21, fontFamily: Fonts.serif, fontWeight: '700' },
});
