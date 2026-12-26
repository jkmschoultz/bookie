import { Platform } from 'react-native';

/**
 * Asks the browser not to clear this site's storage when it runs low on space or hasn't been used for a while. The
 * browser decides: some ask the user, some go by how much the site is used. Phones never clear an app's library.
 */
export async function keepLibrary(): Promise<void> {
  if (Platform.OS !== 'web') return;
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not supported here: the library is kept as long as the browser likes, as before.
  }
}
