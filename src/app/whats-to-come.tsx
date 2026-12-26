import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { alert } from '@/components/alert';
import { NotifyMe } from '@/components/NotifyMe';
import { IDEAS, type Idea } from '@/components/whatsToComeIdeas';
import { Colors, Fonts } from '@/constants/theme';
import { likeIdea, loadLikedIdeas } from '@/services/ideaLikes';
import type { IdeaId } from '@shared/ideas';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Ideas for later on one page, each with a button to say you'd like it. Opened from Settings and "Help Bookie grow". */
export default function WhatsToComeScreen() {
  const insets = useSafeAreaInsets();
  /** Null until it's been read, so a button can't be tapped before it knows which way it goes. */
  const [liked, setLiked] = useState<IdeaId[] | null>(null);
  const [sending, setSending] = useState<IdeaId | null>(null);
  useEffect(() => {
    loadLikedIdeas().then(setLiked);
  }, []);

  const toggle = async (id: IdeaId) => {
    const like = !liked?.includes(id);
    setSending(id);
    try {
      setLiked(await likeIdea(id, like));
      if (like) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      alert('Couldn’t send that', 'Bookie can’t be reached just now. Try again later.');
    } finally {
      setSending(null);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.heading} accessibilityRole="header">
          What’s to come
        </Text>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
          <Text style={styles.close}>Close</Text>
        </Pressable>
      </View>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <Text style={styles.body}>Ideas for later. None of them work yet: tell me which you’d like most.</Text>
        <NotifyMe />
        {IDEAS.map((idea) => (
          <IdeaCard key={idea.id} idea={idea} liked={!!liked?.includes(idea.id)} disabled={!liked || sending != null} onToggle={() => toggle(idea.id)} />
        ))}
        <Text style={styles.note}>“I’d like this” sends only which idea you picked, not your name or your books.</Text>
      </ScrollView>
    </View>
  );
}

function IdeaCard({ idea, liked, disabled, onToggle }: { idea: Idea; liked: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{idea.title}</Text>
      <Text style={styles.body}>{idea.body}</Text>
      {idea.visual}
      <Pressable
        style={[styles.like, liked && styles.liked]}
        onPress={onToggle}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`I’d like this: ${idea.title}`}
        accessibilityState={{ selected: liked, disabled }}>
        <Text style={[styles.likeText, liked && styles.likedText]}>{liked ? '✓ You’d like this' : 'I’d like this'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, maxWidth: 520, width: '100%', alignSelf: 'center' },
  heading: { color: Colors.text, fontSize: 26, fontFamily: Fonts.serif, fontWeight: '700' },
  close: { color: Colors.accent, fontSize: 16, fontWeight: '600' },
  content: { paddingHorizontal: 20, gap: 16, maxWidth: 520, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: Colors.surface, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 8 },
  title: { color: Colors.text, fontSize: 20, fontFamily: Fonts.serif, fontWeight: '700' },
  body: { color: Colors.textMuted, fontSize: 15, lineHeight: 21 },
  like: { alignItems: 'center', marginTop: 8, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.accent },
  liked: { backgroundColor: Colors.accent },
  likeText: { color: Colors.accent, fontSize: 15, fontWeight: '700' },
  likedText: { color: Colors.accentText },
  note: { color: Colors.textMuted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
