import { router, useLocalSearchParams } from 'expo-router';

import { suggestToClub } from '@/account/clubs';
import { alert } from '@/components/alert';
import { BookSearch } from '@/components/BookSearch';
import { withDetails } from '@/services/metadata/details';
import { completeSearchResult, type OLSearchDoc } from '@/services/metadata/lookup';

/** Finding a book to suggest to a club: tapping one suggests it. */
export default function SuggestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const suggest = async (doc: OLSearchDoc) => {
    try {
      await suggestToClub(id, await completeSearchResult(await withDetails(doc)));
      router.back();
    } catch (e) {
      alert('Couldn’t suggest it', e instanceof Error ? e.message : undefined);
    }
  };
  return <BookSearch onChoose={suggest} />;
}
