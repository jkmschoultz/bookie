import type { ReactNode } from 'react';

import { FriendsLibraryHallway } from '@/components/FriendsLibraryHallway';
import { HomeAnimation } from '@/components/HomeAnimation';
import { HomeScreenGuide } from '@/components/HomeScreenGuide';
import { SizeExample } from '@/components/SizeExample';
import { StatusExample } from '@/components/StatusExample';
import { isStandalone, phoneBrowser } from '@/library/bringBooks';
import type { TourStepInfo } from '@/library/onboarding';

export interface TourStep extends TourStepInfo {
  icon: string;
  title: string;
  points: string[];
  /** Shown under the points. */
  visual?: ReactNode;
  /** What the "Psst" alert says about this step to someone who has seen the tour before, if it's not just its title. */
  news?: string;
}

/** The welcome tour, in order. Give a new or changed step the current `TOUR_VERSION` as its `since`. */
export const TOUR_STEPS: TourStep[] = [
  {
    since: 1,
    icon: '📚',
    title: 'Welcome to Bookie',
    points: ['Your books, on a real shelf.', 'Swipe along a shelf, and up and down the bookcase.'],
    visual: <HomeAnimation />,
  },
  {
    // Before adding books, since the home-screen app can start with a library of its own.
    since: 3,
    icon: '📲',
    title: 'Keep it on your home screen',
    points: ['Do this first: the home-screen app can have its own library, separate from this browser.'],
    visual: <HomeScreenGuide thisPhone />,
    phoneBrowserOnly: true,
  },
  {
    since: 1,
    icon: '＋',
    title: 'Fill your shelves',
    points: [
      'Tap ＋ to search, scan a barcode or import from Goodreads. Or try a sample library first.',
      'Books are drawn to size: thicker means a bigger book.',
    ],
    visual: <SizeExample />,
  },
  {
    since: 4,
    icon: '🔖',
    title: 'Read the spines',
    points: ['They show where you are with reading each book. Press and hold one to change it.'],
    visual: <StatusExample />,
  },
  {
    since: 6,
    icon: '👥',
    title: 'Friends and book clubs',
    points: ['Walk past your friends’ bookcases, or start a book club and read together. (Account required)'],
    visual: <FriendsLibraryHallway />,
    news: 'Bookie has book clubs now: read one book at a time with friends, or anyone you send a link. Want a look?',
  },
];

/** Whether the home-screen step applies: in a phone's or tablet's browser, not once Bookie is on the home screen. */
export const inPhoneBrowser = () => phoneBrowser() != null && !isStandalone();
