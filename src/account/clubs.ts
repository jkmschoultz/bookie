import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import { bookDetails, type BookDetails, type ClubBook, type ClubDetail, type ClubInvite, type ClubSummary, type MemberProgress, type ProgressState } from '@shared/clubs';
import { nextMeeting, weekdayOf, type MeetingSchedule } from '@shared/meetings';
import { fromFriend } from '@/library/fromFriend';
import type { Book } from '@/types';

import { api, publicApi } from './api';

export type { ClubBook, ClubDetail, ClubInvite, ClubSummary, MemberProgress };

const at = (id: string, rest = '') => `/api/clubs/${encodeURIComponent(id)}${rest}`;
const part = encodeURIComponent;

export interface ClubLists {
  clubs: ClubSummary[];
  invites: ClubInvite[];
}

export const getClubs = () => api<ClubLists>('GET', '/api/clubs');
export const createClub = async (name: string, share: boolean) => (await api<{ id: string }>('POST', '/api/clubs', { name, share })).id;
export const renameClub = (id: string, name: string) => api('PATCH', at(id), { name });
export const setClubSharing = (id: string, share: boolean) => api('PATCH', at(id), { share });
export const deleteClub = (id: string) => api('DELETE', at(id));

export const inviteToClub = (id: string, userId: string) => api('POST', at(id, '/members'), { userId });
export const acceptClubInvite = (id: string, share: boolean) => api('POST', at(id, '/join'), { share });
/** Leaves the club or declines its invitation (your own id), takes back an invitation, or removes someone. */
export const removeFromClub = (id: string, userId: string) => api('DELETE', at(id, `/members/${part(userId)}`));

export const suggestToClub = (id: string, book: BookDetails) => api('POST', at(id, '/books'), { book: bookDetails(book) });
export const removeClubBook = (id: string, bookId: string) => api('DELETE', at(id, `/books/${part(bookId)}`));
/** When a club meets: regularly, or on one date picked by hand. */
export interface Meetings {
  schedule: MeetingSchedule | null;
  meetOn: string | null;
}
/** What the club reads now and when it meets. */
export const setClubCurrent = (id: string, bookId: string, { schedule, meetOn }: Meetings) => api('POST', at(id, '/current'), { bookId, meetOn: schedule ? null : meetOn, schedule });
/** The current book joins the ones you've read together. How often the club meets stays as it was. */
export const finishClubBook = (id: string) => api('POST', at(id, '/current'), { bookId: null });
export const getClubProgress = async (id: string, bookId: string) => (await api<{ progress: MemberProgress[] }>('GET', at(id, `/books/${part(bookId)}/progress`))).progress;

export interface ClubLink {
  url: string;
  expiresAt: number;
}

/** Links open the web app, which is where an invited person can start without installing anything. */
const SITE = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://mybookie.pages.dev';

/** The club's invite link. `reset` makes a new one and stops the old one working. */
export async function getClubLink(id: string, reset = false): Promise<ClubLink> {
  const { code, expiresAt } = await api<{ code: string; expiresAt: number }>('POST', at(id, '/link'), { reset });
  return { url: `${SITE}/join/${code}`, expiresAt };
}
export const previewClubLink = (code: string) => publicApi<{ name: string; members: number; full: boolean }>('GET', `/api/clubs/link/${part(code)}`);
export const joinByClubLink = async (code: string, share: boolean) => (await api<{ id: string }>('POST', `/api/clubs/link/${part(code)}/join`, { share })).id;

/** Kept for the visit, so opening a club or one of its books shows at once while it's fetched again. */
const known = new Map<string, ClubDetail>();
export const cachedClub = (id: string) => known.get(id);
export async function getClub(id: string): Promise<ClubDetail> {
  const { club } = await api<{ club: ClubDetail }>('GET', at(id));
  known.set(id, club);
  return club;
}

/** Numbers for drawing only: negative, and apart from friends' books and reading ideas. One per club book, for good. */
const drawIds = new Map<string, number>();
function drawId(bookId: string): number {
  let id = drawIds.get(bookId);
  if (id == null) drawIds.set(bookId, (id = -50_000 - drawIds.size));
  return id;
}

/** A club's book as one the shelf components can draw. */
export const clubBookToDraw = (b: ClubBook): Book => ({ ...fromFriend(b.book, 'owned'), dateAdded: '', id: drawId(b.id) });

export const currentBook = (club: Pick<ClubSummary, 'books'>) => club.books.find((b) => b.state === 'current');

/** Today where you are, as YYYY-MM-DD. */
export const today = (now = new Date()) => [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');

/** When the club meets now: a date picked for the current book wins over the club's schedule. */
export function meetingsOf(club: Pick<ClubSummary, 'books' | 'schedule'>): Meetings {
  const meetOn = currentBook(club)?.meetOn ?? null;
  return { schedule: meetOn ? null : (club.schedule ?? null), meetOn };
}
export const nextMeetingOf = ({ schedule, meetOn }: Meetings, on = today()) => (schedule ? nextMeeting(schedule, on) : meetOn);

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTH_WEEKS = ['First', 'Second', 'Third', 'Fourth', 'Last'];
/** "Every other Thursday". */
export function scheduleLine(s: MeetingSchedule): string {
  if (s.every === 'weekly') return `Every ${WEEKDAYS[s.weekday]}`;
  if (s.every === 'fortnightly') return `Every other ${WEEKDAYS[weekdayOf(s.from)]}`;
  return `${MONTH_WEEKS[s.week - 1]} ${WEEKDAYS[s.weekday]} of the month`;
}

/** "14 January", with the year when it isn't this one. */
export function meetingDay(date: string, now = new Date()): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(y === now.getFullYear() ? {} : { year: 'numeric' }) });
}

export const membersLine = (n: number) => `${n} ${n === 1 ? 'member' : 'members'}`;

export const PROGRESS_LABELS: Record<ProgressState, string> = {
  notStarted: 'Not started',
  reading: 'Reading',
  finished: 'Finished',
  stopped: 'Stopped',
  private: 'Keeps it private',
};

/** The current book each club had when you last opened it, on this device, so a new one shows as news. */
const SEEN_KEY = 'clubs.seen';
export async function loadSeenClubBooks(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await Storage.getItem(SEEN_KEY)) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
export async function markClubSeen(club: ClubDetail): Promise<void> {
  try {
    await Storage.setItem(SEEN_KEY, JSON.stringify({ ...(await loadSeenClubBooks()), [club.id]: currentBook(club)?.id ?? '' }));
  } catch {
    // Only the dot on the club's sign depends on it.
  }
}
export const hasClubNews = (club: ClubSummary, seen: Record<string, string>) => {
  const now = currentBook(club)?.id;
  return !!now && seen[club.id] !== now;
};
