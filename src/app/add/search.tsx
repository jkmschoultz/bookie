import { Image } from 'expo-image';
import { router } from 'expo-router';

import { BookSearch } from '@/components/BookSearch';
import { findCoverOptions } from '@/services/metadata/covers';
import { withDetails } from '@/services/metadata/details';
import { completeSearchResult, type OLSearchDoc } from '@/services/metadata/lookup';
import { useUi } from '@/store/uiStore';

/** Covers that fit across a phone. */
const COVERS_AHEAD = 5;

export default function SearchScreen() {
  const setDraft = useUi((s) => s.setDraft);

  const choose = async (doc: OLSearchDoc) => {
    // Its other covers are wanted on the next page, so they start loading now too.
    findCoverOptions({ workKey: doc.key, title: doc.title }).then((urls) => Image.prefetch(urls.slice(0, COVERS_AHEAD)).catch(() => {}));
    setDraft(await completeSearchResult(await withDetails(doc)));
    // The work key lets the form offer the covers of the book's other editions.
    router.push({ pathname: '/add/manual', params: { work: doc.key } });
  };

  return <BookSearch onChoose={choose} />;
}
