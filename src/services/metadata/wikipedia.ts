/** A book on one of Wikipedia's bestseller lists. */
export interface Bestseller {
  title: string;
  /** The first one named. */
  author: string;
}

interface WikiPage {
  parse?: { wikitext: string };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "''[[James (novel)|James]]''" → "James". References, templates and tags go. */
function plainText(wiki: string): string {
  return wiki
    .replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first of several authors: "[[Bill Clinton]] and [[James Patterson]]" → "Bill Clinton". */
const firstAuthor = (wiki: string) => plainText(wiki.split(/<br|\n/)[0]).split(/,| and | with | & /)[0].trim();

/**
 * The books in Wikipedia's tables of a year's number ones, latest week first, each once. A book, or an author, with
 * several weeks running has one cell across those rows (rowspan). Pure, for testing.
 */
export function parseNumberOnes(wikitext: string): Bestseller[] {
  const weeks: (Bestseller & { day: number })[] = [];
  for (const table of wikitext.match(/^\{\|[\s\S]*?^\|\}/gm) ?? []) {
    const rows = table.split(/^\|-.*$/m);
    const headings = (rows[0].match(/^!.*$/gm) ?? []).map((h) => plainText(h.slice(h.lastIndexOf('|') + 1)).toLowerCase());
    const titleAt = headings.findIndex((h) => h.startsWith('title'));
    const authorAt = headings.findIndex((h) => h.startsWith('author'));
    if (titleAt < 0 || authorAt < 0) continue;
    // Cells still reaching down from earlier rows, by column.
    const reaching: { text: string; rows: number }[] = [];
    for (const row of rows.slice(1)) {
      const cells = row.split(/^[|!](?!\})/m).slice(1);
      const line: string[] = [];
      for (let col = 0; col < headings.length; col++) {
        const above = reaching[col];
        if (above?.rows > 0) {
          line[col] = above.text;
          above.rows--;
          continue;
        }
        const cell = cells.shift() ?? '';
        // What's before the first bar is the cell's layout, unless the bar is inside a link or template.
        const [, layout = '', text] = cell.match(/^([^|[\]{}]*)\|([\s\S]*)$/) ?? [null, '', cell];
        line[col] = text;
        reaching[col] = { text, rows: Number(layout.match(/rowspan\s*=\s*"?(\d+)/)?.[1] ?? 1) - 1 };
      }
      const [, month, day] = line[0].match(new RegExp(`(${MONTHS.join('|')}) (\\d+)`)) ?? [];
      const title = plainText(line[titleAt]);
      const author = firstAuthor(line[authorAt]);
      if (month && title && author) weeks.push({ title, author, day: MONTHS.indexOf(month) * 31 + Number(day) });
    }
  }
  const seen = new Set<string>();
  return weeks
    .sort((a, b) => b.day - a.day)
    .filter(({ title }) => !seen.has(title) && seen.add(title))
    .map(({ title, author }) => ({ title, author }));
}

/** A page's text, or '' when there's no such page. */
async function wikitext(page: string): Promise<string> {
  // origin=* is how Wikipedia lets a web page ask without signing in.
  const res = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&page=${page}&prop=wikitext&redirects=1&format=json&formatversion=2&origin=*`);
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
  return ((await res.json()) as WikiPage).parse?.wikitext ?? '';
}

/** The New York Times number ones of a year, latest first, as Wikipedia has them. None when it has no page for the year. */
export const numberOnes = async (year: number) => parseNumberOnes(await wikitext(`List_of_The_New_York_Times_number-one_books_of_${year}`));

/** The books in a year's section of a decade page: "#''Title'' by [[Author]]", best-selling first. Pure, for testing. */
export function parseYearsBest(text: string, year: number): Bestseller[] {
  const [, section = ''] = text.split(new RegExp(`^==\\s*${year}\\s*==\\s*$`, 'm'));
  return (section.split(/^==/m)[0].match(/^#.*$/gm) ?? []).flatMap((line) => {
    // The title is in italics, so a "by" in it isn't mistaken for the one before the author.
    const [, title, author] = line.match(/^#\s*''(.+?)''\s*by\s+(.+)$/) ?? [];
    return title && author ? [{ title: plainText(title), author: firstAuthor(author) }] : [];
  });
}

/** The ten books that sold most in the US in each of the last two years, from Publishers Weekly, as Wikipedia has them. */
export async function yearsBest(thisYear: number): Promise<Bestseller[]> {
  const years = [thisYear - 1, thisYear - 2];
  // Both years are on one page, except early in a decade.
  const decades = [...new Set(years.map((y) => Math.floor(y / 10) * 10))];
  const pages = await Promise.all(decades.map((d) => wikitext(`Publishers_Weekly_list_of_bestselling_novels_in_the_United_States_in_the_${d}s`)));
  return years.flatMap((y) => pages.flatMap((page) => parseYearsBest(page, y)));
}
