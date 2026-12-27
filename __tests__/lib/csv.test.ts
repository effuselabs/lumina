import { readCsv, writeCsv } from '@/lib/csv';

/** The files a spreadsheet opens (#248, #287). */

const cells = (file: string) => readCsv(file).map(row => row.cells);

it('reads back what it writes, whatever is in it', () => {
  const rows = [
    ['Name', 'Notes'],
    ['Zoë O’Neil', 'Said "no fringe", twice;\nand a second line\r\nand third'],
    ['  spaces kept ', '\ttab first'],
    // Would run as formulas in a spreadsheet, or look as if they would.
    ['=HYPERLINK("http://x")', '+1 204 555 0199'],
    ["'=already quoted", '-5'],
    ["'tis", '@home'],
  ];
  expect(cells(writeCsv(rows))).toEqual(rows);
});

it('never lets what a client typed run as a formula', () => {
  const file = writeCsv([
    ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', 'a=1', -4.5],
  ]);
  expect(file).toBe("\uFEFF'=1+1,'+1,'-1,'@SUM(A1),\"'\t=1\",a=1,-4.5\r\n");
});

it.each([
  [
    'commas',
    'a,b\n1,"2,5"\n',
    [
      ['a', 'b'],
      ['1', '2,5'],
    ],
  ],
  [
    'semicolons',
    'a;b\n1;2,5\n',
    [
      ['a', 'b'],
      ['1', '2,5'],
    ],
  ],
  [
    'tabs',
    'a\tb\n1\t2,5',
    [
      ['a', 'b'],
      ['1', '2,5'],
    ],
  ],
  [
    'old Mac line ends',
    'a,b\r1,2\r',
    [
      ['a', 'b'],
      ['1', '2'],
    ],
  ],
  ['a quote inside a word', 'a\n5\' 4" tall\n', [['a'], ['5\' 4" tall']]],
])('reads %s', (_, file, rows) => {
  expect(cells(file)).toEqual(rows);
});

it('knows which line of the file each row starts on', () => {
  const file = 'name\r\n"two\r\nlines"\r\n\r\n,\r\nlast\r\n';
  expect(readCsv(file).map(row => row.line)).toEqual([1, 2, 6]);
});

it('has nothing to say about an empty file', () => {
  expect(readCsv('')).toEqual([]);
  expect(readCsv('\n\n , \n')).toEqual([]);
});
