import { numberOnes, parseNumberOnes, parseYearsBest } from '../wikipedia';

/** Two lists, as Wikipedia writes them: a cell reaches down over the weeks a book, or an author, stayed at number one. */
const PAGE = `Intro with a [[link]].

==Fiction==
{| class="wikitable sortable plainrowheaders"
!scope=col|Issue date
!scope=col|Title
!scope=col|Author(s)
!scope=col|Publisher
!scope=col class=unsortable|{{Ref heading}}
|-
!scope="row"|{{dts|January 26}}
|rowspan="2"|''[[Fourth Wing]]''
|rowspan="3"|[[Rebecca Yarros]]
|rowspan="3"|[[Red Tower Books]]
|align="center"|<ref>{{cite web|url=https://www.nytimes.com/|title=Combined Print & E-Book Fiction|date=January 26, 2025}}</ref>
|-
!scope="row"|{{dts|February 2}}
|align="center"|<ref>{{cite web|url=https://www.nytimes.com/}}</ref>
|-
!scope="row"|{{dts|February 9}}
|rowspan="1"|''[[Onyx Storm]]''
|align="center"|<ref name="a"/>
|-
!scope="row"|{{dts|March 2}}
|''[[James (novel)|James]]''
|[[Percival Everett]]
|[[Doubleday (publisher)|Doubleday]]
|
|}

==Nonfiction==
{| class="wikitable"
!scope=col|Issue date
!scope=col|Title
!scope=col|Author(s)
!scope=col|Publisher
|-
!scope="row"|{{dts|February 16}}
|''Fight''
|Jonathan Allen and [[Amie Parnes]]
|Morrow
|-
!scope="row"|{{dts|February 23}}
|''[[Onyx Storm]]''
|[[Rebecca Yarros]]
|Red Tower
|}

{| class="wikitable"
!Something else
|-
|''Not a book''
|}
`;

describe('number ones', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads every list, latest week first, each book once', () => {
    expect(parseNumberOnes(PAGE)).toEqual([
      { title: 'James', author: 'Percival Everett' },
      { title: 'Onyx Storm', author: 'Rebecca Yarros' },
      { title: 'Fight', author: 'Jonathan Allen' },
      { title: 'Fourth Wing', author: 'Rebecca Yarros' },
    ]);
  });

  it('has none for a year with no page yet, but says when Wikipedia is down', async () => {
    const answer = (ok: boolean, body: unknown) => jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok, status: ok ? 200 : 503, json: () => Promise.resolve(body) } as Response);
    answer(true, { error: { code: 'missingtitle' } });
    expect(await numberOnes(2030)).toEqual([]);
    answer(false, {});
    await expect(numberOnes(2026)).rejects.toThrow('503');
  });
});

it('reads the best-selling books of one year', () => {
  const page = `==2024==
#''[[The Women (Hannah novel)|The Women]]'' by [[Kristin Hannah]]
==2025==
#''The Let Them Theory'' by [[Mel Robbins]]
#''Stand by Me'' by Dav Pilkey<ref>{{cite web|title=Sales by title}}</ref>

==References==
# not one`;
  expect(parseYearsBest(page, 2025)).toEqual([
    { title: 'The Let Them Theory', author: 'Mel Robbins' },
    { title: 'Stand by Me', author: 'Dav Pilkey' },
  ]);
  expect(parseYearsBest(page, 2024)).toEqual([{ title: 'The Women', author: 'Kristin Hannah' }]);
  expect(parseYearsBest(page, 2026)).toEqual([]);
});
