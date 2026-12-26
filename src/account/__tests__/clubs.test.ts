import { emptyDraft } from '@/types';
import { bookDetails, cleanClubName, clubCover, progressOf, type ClubBook, type ClubSummary } from '@shared/clubs';

import { clubBookToDraw, hasClubNews, meetingDay, meetingsOf, nextMeetingOf } from '../clubs';

const item = (id: string, state: ClubBook['state'] = 'suggested'): ClubBook => ({ id, state, meetOn: null, suggestedBy: null, book: bookDetails({ ...emptyDraft(), title: id }) });
const club = (...books: ClubBook[]): ClubSummary => ({ id: 'c', name: 'Club', members: 2, schedule: null, books });

describe('clubs', () => {
  it('tidies names', () => {
    expect(cleanClubName('  Thursday \n club ')).toBe('Thursday club');
    expect(cleanClubName('   ')).toBeNull();
    expect(cleanClubName(3)).toBeNull();
    expect(cleanClubName('a'.repeat(60))).toHaveLength(40);
  });
  it('takes covers only from the book catalogues', () => {
    expect(clubCover('http://covers.openlibrary.org/b/id/1-L.jpg')).toBe('https://covers.openlibrary.org/b/id/1-L.jpg');
    expect(clubCover('https://covers.openlibrary.org.evil.example/1.jpg')).toBeNull();
    expect(clubCover('data:image/png;base64,x')).toBeNull();
  });
  it('gives the furthest of several copies, and a rating only when finished', () => {
    expect(progressOf([])).toEqual({ state: 'notStarted', rating: null });
    expect(progressOf([{ status: 'want', rating: null }, { status: 'read', rating: 4 }])).toEqual({ state: 'finished', rating: 4 });
    expect(progressOf([{ status: 'read', rating: 4 }, { status: 'reading', rating: 4 }])).toEqual({ state: 'reading', rating: null });
  });
  it('draws each book under one steady number', () => {
    const id = clubBookToDraw(item('a')).id;
    expect(clubBookToDraw(item('b')).id).not.toBe(id);
    expect(clubBookToDraw(item('a')).id).toBe(id);
  });
  it('has news when the current book is one you haven’t seen', () => {
    expect(hasClubNews(club(item('a')), {})).toBe(false);
    expect(hasClubNews(club(item('a', 'current')), {})).toBe(true);
    expect(hasClubNews(club(item('a', 'current')), { c: 'a' })).toBe(false);
  });
  it('meets on the date picked for the book, or else by its schedule', () => {
    const regular = { ...club({ ...item('a', 'current'), meetOn: '2027-01-14' }), schedule: { every: 'weekly', weekday: 0 } as const };
    expect(nextMeetingOf(meetingsOf(regular), '2026-12-26')).toBe('2027-01-14');
    expect(nextMeetingOf(meetingsOf({ ...regular, books: [item('a', 'current')] }), '2026-12-26')).toBe('2026-12-28');
    expect(nextMeetingOf(meetingsOf(club(item('a', 'current'))))).toBeNull();
  });
  it('says the year only when it’s another one', () => {
    const now = new Date(2026, 11, 26);
    expect(meetingDay('2026-12-30', now)).toBe('30 December');
    expect(meetingDay('2027-01-14', now)).toBe('14 January 2027');
  });
});
