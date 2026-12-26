import { router, useLocalSearchParams } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAccount } from '@/account/AccountProvider';
import { joinByClubLink, membersLine, previewClubLink } from '@/account/clubs';
import { formStyles, LinkButton, PrimaryButton } from '@/components/account/Form';
import { ShareChoice } from '@/components/clubs/ShareChoice';
import { Colors, Fonts } from '@/constants/theme';

const home = () => router.replace('/');

/**
 * An invite link to a book club: what it is, then joining. Someone new makes an account on the way (or signs in), and
 * comes back here to join.
 */
export default function JoinClubScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { status, account, pendingLink } = useAccount();
  const [club, setClub] = useState<{ name: string; members: number; full: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Someone who hides their shelf has to choose to share; null until they've touched the switch. */
  const [chosen, setChosen] = useState<boolean | null>(null);
  const share = chosen ?? account?.shelfVisible ?? false;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    previewClubLink(code)
      .then(setClub)
      .catch((e) => setProblem(e instanceof Error ? e.message : 'Couldn’t open this invitation.'));
  }, [code]);
  useEffect(() => {
    // The app can start here, from the link.
    SplashScreen.hideAsync();
    load();
  }, [load]);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await joinByClubLink(code, share);
      router.replace({ pathname: '/clubs/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t join. Try again.');
      setBusy(false);
    }
  };

  if (problem)
    return (
      <View style={styles.centre}>
        <Text style={styles.lead}>{problem}</Text>
        <LinkButton
          title="Try again"
          onPress={() => {
            setProblem(null);
            load();
          }}
        />
        <LinkButton title="Go to my shelf" onPress={home} />
      </View>
    );
  if (!club || status === 'checking')
    return (
      <View style={styles.centre}>
        <ActivityIndicator color={Colors.accent} />
      </View>
    );

  const signedIn = status === 'signedIn' && !!account;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>You’re invited to a book club</Text>
      <Text style={styles.name}>{club.name}</Text>
      <Text style={styles.muted}>{membersLine(club.members)}</Text>
      <Text style={styles.lead}>Read one book at a time together, suggest what’s next, and see how everyone’s getting on.</Text>
      {signedIn ? (
        <>
          <Text style={styles.muted}>Everyone in the club sees your name, {account.displayName ?? account.username}, and the books you suggest.</Text>
          <ShareChoice value={share} onChange={setChosen} disabled={busy} />
          {/* Books on this device still waiting for a choice don't stop anyone joining. */}
          <PrimaryButton title="Join the club" busy={busy} disabled={club.full && !busy} onPress={join} />
          {pendingLink && <LinkButton title="Choose what happens to the books on this device" onPress={() => router.push('/account')} />}
          {club.full && <Text style={formStyles.error}>This club is full.</Text>}
          {error && <Text style={formStyles.error}>{error}</Text>}
        </>
      ) : (
        <>
          <Text style={styles.muted}>Bookie keeps your books on a shelf like a real one. Clubs need a free account, so the others know who you are.</Text>
          <PrimaryButton title="Create an account to join" onPress={() => router.push('/account')} />
          <LinkButton title="I already have an account" onPress={() => router.push({ pathname: '/account', params: { mode: 'signin' } })} />
        </>
      )}
      <LinkButton title="Not now" onPress={home} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 14, paddingBottom: 60, maxWidth: 480, width: '100%', alignSelf: 'center' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  kicker: { color: Colors.accent, fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  name: { color: Colors.text, fontFamily: Fonts.serif, fontSize: 32, fontWeight: '700', textAlign: 'center' },
  lead: { color: Colors.text, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  muted: { color: Colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
