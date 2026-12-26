import { openLibraryWorks, type OLSearchDoc } from './openLibrary';
import { Recent } from './recent';

/** Search results are likely tapped near the top, so this many get their details ahead of time. */
export const AHEAD = 5;

const details = new Recent<OLSearchDoc>(200);
/** Details on their way, by work, so tapping a book whose details are being fetched waits for them. */
const coming = new Map<string, Promise<void>>();

/**
 * Fetches the full details of the first few search results in the background: one request for all of them, for the ones
 * not known yet. The caller waits until typing has settled and aborts `signal` when the search changes, so there's
 * never more than one of these going. Failing is fine: a tapped book is then asked for by itself.
 */
export function fetchAhead(docs: OLSearchDoc[], signal: AbortSignal): Promise<void> {
  const keys = docs.slice(0, AHEAD).map((d) => d.key).filter((k) => !details.get(k) && !coming.has(k));
  if (!keys.length) return Promise.resolve();
  const request = openLibraryWorks(keys, signal)
    .then((found) => found.forEach((d) => details.set(d.key, d)))
    .catch(() => {})
    .finally(() => keys.forEach((k) => coming.get(k) === request && coming.delete(k)));
  keys.forEach((k) => coming.set(k, request));
  return request;
}

/** A search result with everything Open Library has on it (genres, ISBNs, publisher), or as it is if that can't be had. */
export async function withDetails(doc: OLSearchDoc): Promise<OLSearchDoc> {
  await coming.get(doc.key);
  const known = details.get(doc.key);
  if (known) return known;
  const [found] = await openLibraryWorks([doc.key]).catch(() => []);
  if (found) details.set(doc.key, found);
  return found ?? doc;
}
