import { Text } from 'react-native';

import { formStyles } from './Form';

/** What an account stores and where, in a few lines. */
export function PrivacyNote() {
  return (
    <Text style={formStyles.note}>
      An account keeps your username, how you sign in (a password stored only as a hash, or a passkey’s public key) and a
      copy of your library, in Cloudflare’s data centres in the EU. Friends you accept see the books on your shelf, with your
      ratings and reading dates; your notes stay private. In a book club, members see your
      name, the books you suggest and, if you share it, how you’re getting on with the club’s books. Cover photos you took stay on the device. If you
      turn on notifications, we keep the address your browser gives us for that device until you turn them off or sign out.
      They travel encrypted through your browser’s maker (such as Apple or Google), and your friends’ ones say when you add,
      start or finish a book, unless you hide your shelf. You can download your data or delete the
      account, with everything in it, any time in Settings. What you delete can stay in our database backups for up to 30
      days. Signing out leaves your books on this device, where anyone who uses it can open them; to remove them, erase
      the library in Settings. An email address left for news about Bookie is kept apart from your account, and stays
      until you remove it under What’s to come. With or without an account, Cloudflare counts visits to Bookie’s website for
      us: which pages are opened, and roughly where from and on what kind of device. It sets no cookies, and never sees your
      books.
    </Text>
  );
}
