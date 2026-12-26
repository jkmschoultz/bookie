import { bookDetails, type BookDetails } from '@shared/clubs';
import { emptyDraft, today, type NewBook } from '@/types';

/**
 * A book on a friend's shelf, as a new book of your own: its details, never their status, rating, dates or whether
 * they own it. `status` is 'owned' for one on your shelf, unread (as a book you add starts), or 'want' for one you want
 * to read and don't have.
 */
export function fromFriend(book: BookDetails, status: 'owned' | 'want'): NewBook {
  return {
    ...emptyDraft(),
    ...bookDetails(book),
    status,
    owned: status === 'owned',
    rating: null,
    dateAdded: today(),
    dateStarted: null,
    dateFinished: null,
    statusChangedAt: null,
    notes: null,
  };
}
