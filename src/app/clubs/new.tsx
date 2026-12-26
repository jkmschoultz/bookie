import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { useAccount } from '@/account/AccountProvider';
import { cachedClub, createClub, renameClub } from '@/account/clubs';
import { Field, formStyles, PrimaryButton } from '@/components/account/Form';
import { ShareChoice } from '@/components/clubs/ShareChoice';
import { Colors } from '@/constants/theme';
import { cleanClubName, CLUB_NAME_MAX } from '@shared/clubs';

/** Starting a book club, or renaming one you run (`rename` is its id). */
export default function NewClubScreen() {
  const { rename } = useLocalSearchParams<{ rename?: string }>();
  const { account } = useAccount();
  const [name, setName] = useState(() => (rename && cachedClub(rename)?.name) || '');
  // Someone who hides their shelf has to choose to share; null until they've touched the switch.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const share = chosen ?? account?.shelfVisible ?? false;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (rename) {
        await renameClub(rename, name);
        router.back();
      } else router.replace({ pathname: '/clubs/[id]', params: { id: await createClub(name, share), invite: '1' } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: rename ? 'Rename the club' : 'Start a book club' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {!rename && <Text style={styles.lead}>Read one book at a time together. Everyone can suggest books; you pick the next one and when to meet.</Text>}
        <Field label="Name" value={name} onChangeText={setName} maxLength={CLUB_NAME_MAX} autoCapitalize="sentences" autoFocus placeholder="Thursday book club" onSubmitEditing={() => account && cleanClubName(name) && !busy && save()} />
        {!rename && <ShareChoice value={share} onChange={setChosen} />}
        <PrimaryButton title={rename ? 'Save' : 'Start the club'} busy={busy} disabled={!account || !cleanClubName(name)} onPress={save} />
        {error && <Text style={formStyles.error}>{error}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16, paddingBottom: 60, maxWidth: 520, width: '100%', alignSelf: 'center' },
  lead: { color: Colors.text, fontSize: 15, lineHeight: 21 },
});
