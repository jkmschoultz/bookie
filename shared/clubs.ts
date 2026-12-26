import type { NewBook, ReadStatus } from '../src/types';
import type { MeetingSchedule } from './meetings';

/** Book clubs: what the API and the app agree on. */

export const CLUB_NAME_MAX = 40;
/** People in a club, and invitations waiting, together. */
export const CLUB_MEMBERS_MAX = 20;
/** Books in a club: current, suggested and past. */
export const CLUB_BOOKS_MAX = 200;
export const INVITE_DAYS = 7;

/** A club's name as typed, tidied; null when there's nothing usable. */
export function cleanClubName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return name ? [...name].slice(0, CLUB_NAME_MAX).join('') : null;
}

/** What a book is, as opposed to how someone reads it: what comes across from a friend's shelf, and what a club keeps. */
export const BOOK_DETAILS = [
  'isbn13',
  'isbn10',
  'title',
  'subtitle',
  'authors',
  'genres',
  'series',
  'seriesIndex',
  'pageCount',
  'publishedYear',
  'publisher',
  'coverUrl',
  'heightMm',
  'spineColor',
  'coverPalette',
] as const satisfies readonly (keyof NewBook)[];

export type BookDetails = Pick<NewBook, (typeof BOOK_DETAILS)[number]>;

export const bookDetails = (book: BookDetails) => Object.fromEntries(BOOK_DETAILS.map((k) => [k, book[k]])) as BookDetails;

/**
 * Members of a club may be strangers, and a cover is fetched by everyone who sees it, so only covers from the
 * catalogues Bookie searches go in a club: one from anywhere else could tell its owner who looked.
 */
export function clubCover(url: string | null): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname } = new URL(url);
    if (!/^https?:$/.test(protocol) || !['covers.openlibrary.org', 'books.google.com'].includes(hostname)) return null;
    return url.replace(/^http:/i, 'https:');
  } catch {
    return null;
  }
}

export type ClubBookState = 'suggested' | 'current' | 'past';

export interface ClubBook {
  id: string;
  state: ClubBookState;
  /** YYYY-MM-DD: when the club meets about it, if picked by hand. */
  meetOn: string | null;
  /** The member's user id; null once they've left Bookie. */
  suggestedBy: string | null;
  book: BookDetails;
}

/** A club you're in, as the hallway needs it. */
export interface ClubSummary {
  id: string;
  name: string;
  members: number;
  /** How often it meets, if regularly. The current book's own date wins over it. */
  schedule: MeetingSchedule | null;
  books: ClubBook[];
}

/** An invitation from a friend, waiting for your answer. */
export interface ClubInvite {
  id: string;
  name: string;
  members: number;
  invitedBy: string | null;
}

/** Only a name: members may not be friends, so nobody is given another's username unless it's the name they go by. */
export interface ClubPerson {
  userId: string;
  name: string;
}

export interface ClubDetail extends Omit<ClubSummary, 'members'> {
  ownerId: string;
  members: ClubPerson[];
  /** The friends you've asked who haven't answered. Others' invitations aren't shown to you. */
  invited: ClubPerson[];
  /** Whether the others see where you stand with the club's books. */
  share: boolean;
}

export type ProgressState = 'notStarted' | 'reading' | 'finished' | 'stopped' | 'private';

export interface MemberProgress {
  userId: string;
  state: ProgressState;
  /** Their rating, once they've finished. */
  rating: number | null;
}

const FURTHEST: ProgressState[] = ['notStarted', 'stopped', 'finished', 'reading'];

const stateOf = (status: ReadStatus): ProgressState => (status === 'reading' ? 'reading' : status === 'read' ? 'finished' : status === 'dnf' ? 'stopped' : 'notStarted');

/** Where someone stands with a book, from their copies of it (usually one, or none). Reading it again counts as reading. */
export function progressOf(copies: { status: ReadStatus; rating: number | null }[]): Omit<MemberProgress, 'userId'> {
  let best: Omit<MemberProgress, 'userId'> = { state: 'notStarted', rating: null };
  for (const c of copies) {
    const state = stateOf(c.status);
    if (FURTHEST.indexOf(state) > FURTHEST.indexOf(best.state)) best = { state, rating: state === 'finished' ? c.rating : null };
  }
  return best;
}
