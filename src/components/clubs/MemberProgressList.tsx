import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getClubProgress, PROGRESS_LABELS, type ClubDetail, type MemberProgress } from '@/account/clubs';
import { friendColour } from '@/account/friends';
import { Colors, Fonts } from '@/constants/theme';

export function Initial({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: friendColour(name) }]}>
      <Text style={[styles.initial, { fontSize: size * 0.45 }]}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

/** Where each member stands with one of the club's books, from the copy on their own shelf. */
export function MemberProgressList({ club, bookId, you }: { club: ClubDetail; bookId: string; you?: string }) {
  const [progress, setProgress] = useState<MemberProgress[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Asked again on coming back, e.g. from marking your own copy as read.
  useFocusEffect(
    useCallback(() => {
      let here = true;
      getClubProgress(club.id, bookId)
        .then((p) => {
          if (!here) return;
          setProgress(p);
          setFailed(false);
        })
        .catch(() => here && setFailed(true));
      return () => {
        here = false;
      };
    }, [club.id, bookId]),
  );
  if (failed && !progress) return <Text style={styles.muted}>Couldn’t load how everyone’s getting on.</Text>;
  return (
    <View style={styles.list}>
      {club.members.map((m) => {
        const p = progress?.find((x) => x.userId === m.userId);
        return (
          <View key={m.userId} style={styles.row}>
            <Initial name={m.name} />
            <Text style={styles.name} numberOfLines={1}>
              {m.userId === you ? 'You' : m.name}
            </Text>
            <Text
              style={[styles.state, p?.state === 'reading' && styles.reading, p?.state === 'finished' && styles.finished]}
              accessibilityLabel={p && `${PROGRESS_LABELS[p.state]}${p.rating != null ? `, ${p.rating} out of 5 stars` : ''}`}>
              {p ? PROGRESS_LABELS[p.state] : ' '}
              {p?.rating != null && ` · ★ ${p.rating}`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff8ea', fontFamily: Fonts.serif, fontWeight: '700' },
  name: { flex: 1, color: Colors.text, fontSize: 15 },
  state: { color: Colors.textMuted, fontSize: 14 },
  reading: { color: Colors.text, fontWeight: '600' },
  finished: { color: Colors.accent, fontWeight: '600' },
  muted: { color: Colors.textMuted, fontSize: 14 },
});
