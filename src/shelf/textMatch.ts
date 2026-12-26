/**
 * Forgiving text search, for finding books on a shelf and ranking what a book search found: words in any order, across
 * title and author, ignoring case, accents and punctuation, and allowing for a typing error or two.
 */

/** Lowercase words, without accents or punctuation. "J.R.R. Tolkien" gives "jrr" as well as its letters. */
export function searchWords(text: string): string[] {
  const words = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const initials: string[] = [];
  let run = '';
  for (const w of [...words, '']) {
    if (w.length === 1) run += w;
    else {
      if (run.length > 1) initials.push(run);
      run = '';
    }
  }
  return [...words, ...initials];
}

/** Typing errors allowed in a word: none in short ones, where they'd match nearly anything. */
const typosAllowed = (word: string) => (/^\d+$/.test(word) || word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** Whether `a` becomes `b` with at most `max` letters added, dropped, changed, or swapped with the next one. */
export function withinTypos(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return false;
    before = last;
    last = row;
  }
  return last[b.length] <= max;
}

/** How well one typed word matches one word of a book: 0 (not at all) to 1 (the same). */
function wordScore(typed: string, word: string): number {
  if (typed === word) return 1;
  if (word.startsWith(typed)) return 0.9;
  if (typed.length >= 3 && word.includes(typed)) return 0.7;
  const typos = typosAllowed(typed);
  if (!typos) return 0;
  if (withinTypos(typed, word, typos)) return 0.6;
  // Still typing a longer word, with an error in it already.
  return [0, 1].some((more) => word.length > typed.length + more && withinTypos(typed, word.slice(0, typed.length + more), 1)) ? 0.4 : 0;
}

/**
 * How well a search matches some text, 0 to 1: the average over the typed words of each one's best match. `matched` is
 * the share of typed words found at all; 1 when every word was.
 */
export function matchText(search: string, text: string): { score: number; matched: number } {
  const typed = [...new Set(words(search))];
  if (!typed.length) return { score: 1, matched: 1 };
  const inText = searchWords(text);
  const scores = typed.map((t) => Math.max(0, ...inText.map((w) => wordScore(t, w))));
  return { score: scores.reduce((a, b) => a + b, 0) / typed.length, matched: scores.filter(Boolean).length / typed.length };
}

/** The words of a search as typed: joined initials replace their single letters ("j r r tolkien" → "tolkien", "jrr"). */
function words(search: string): string[] {
  const all = searchWords(search);
  const joined = all.some((w, i) => w.length === 1 && all[i + 1]?.length === 1);
  return joined ? all.filter((w) => w.length > 1) : all;
}
