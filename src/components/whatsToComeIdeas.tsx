import type { ReactNode } from 'react';

import { ReadingCalendarExample, SuggestedReadingExample, VinylAndDvdExample } from '@/components/ComingLaterExamples';
import { CustomShelvesExample } from '@/components/CustomShelvesExample';
import type { IdeaId } from '@shared/ideas';

export interface Idea {
  id: IdeaId;
  title: string;
  body: string;
  visual: ReactNode;
}

/** The ideas for later in "What's to come". */
export const IDEAS: Idea[] = [
  { id: 'suggestions', title: 'Suggested reading', body: 'What to read next, based on your shelves.', visual: <SuggestedReadingExample /> },
  { id: 'shelves', title: 'Make your shelves yours', body: 'Wood, metal or glass, with plants and other small things.', visual: <CustomShelvesExample /> },
  { id: 'calendar', title: 'Reading calendar', body: 'A plan that spreads your books over the month.', visual: <ReadingCalendarExample /> },
  { id: 'media', title: 'Vinyl and DVDs', body: 'Your records and films, next to your books.', visual: <VinylAndDvdExample /> },
];
