/**
 * Reading and writing the files a spreadsheet opens (#248, #287). What
 * `writeCsv` writes, `readCsv` reads back unchanged.
 */

/**
 * A cell starting like this is run as a formula by Excel and Sheets, and what
 * clients type ends up in these files. An apostrophe in front makes it text;
 * reading takes one off again.
 */
const FORMULA = /^'*[=+\-@\t\r]/;
const GUARDED = /^'+[=+\-@\t\r]/;

type Cell = string | number | null | undefined;

const cell = (value: Cell): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = FORMULA.test(value) ? `'${value}` : value;
  return /[",;\t\r\n]|^\s|\s$/.test(text)
    ? `"${text.replace(/"/g, '""')}"`
    : text;
};

/** With a byte order mark, or Excel reads "Zoë" as "ZoÃ«". */
export const writeCsv = (rows: Cell[][]): string =>
  `\uFEFF${rows.map(row => row.map(cell).join(',')).join('\r\n')}\r\n`;

/** Excel writes semicolons where the comma is the decimal mark. */
function separatorOf(text: string): string {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (char === '\n') break;
    else if (char in counts) counts[char as keyof typeof counts] += 1;
  }
  return Object.entries(counts).sort(([, a], [, b]) => b - a)[0][0];
}

/** Every row with something in it, and the line of the file it starts on. */
export function readCsv(file: string): { line: number; cells: string[] }[] {
  const text = file.replace(/^\uFEFF/, '');
  const separator = separatorOf(text);
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let value = '';
  let quoted = false;
  let line = 1;
  let startedOn = 1;

  const endCell = () => {
    cells.push(GUARDED.test(value) ? value.slice(1) : value);
    value = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some(each => each.trim())) rows.push({ line: startedOn, cells });
    cells = [];
    startedOn = line;
  };

  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    // \r\n, \n, or a \r alone from an old Mac: one line each.
    const newLine = char === '\n' || (char === '\r' && text[at + 1] !== '\n');
    if (newLine) line += 1;
    if (quoted) {
      if (char !== '"') value += char;
      else if (text[at + 1] === '"') {
        value += '"';
        at += 1;
      } else quoted = false;
    } else if (char === '"' && value === '') quoted = true;
    else if (char === separator) endCell();
    else if (newLine) endRow();
    else if (char !== '\r') value += char;
  }
  endRow();
  return rows;
}
