/**
 * @jest-environment node
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import ts from 'typescript';

/**
 * The parts of docs/voice.md a test can hold (#127, #250), over every word the
 * product shows: the text between tags, the strings with a space in them, and
 * what the server answers with. Nothing breaks these rules, and nothing new
 * may.
 */

const RULES = {
  hype: /\b(seamless(ly)?|effortless(ly)?|revolutionary|AI-powered|all-in-one|streamlined?|elevate|unlock|empower(s|ing)?|trusted by|cutting-edge|world-class)\b/i,
  'a team we may not have': /\bour (team|experts|servers)\b/i,
  please: /\bplease\b/i,
  'successfully, or oops': /\b(successfully|oops|whoops)\b/i,
  'a word from somewhere else': /\b(takings|surnames?|down the phone)\b/i,
  'a word nobody says out loud': /\b(could not|on the menu|off the menu)\b/i,
  // Say what happened and what to do: "Those hours weren't saved. Try again."
  'an error that doesn’t help':
    /(?<![-\w])(invalid|failed to|unable to|technical difficult(y|ies)|unexpected error|internal server error|error occurred|encountered an? )/i,
} as const;
type Rule = keyof typeof RULES;

/** Not for the reader: a log line, a thrown `Error`, or text looked for. */
const unseen = (node: ts.Node) =>
  (ts.isCallExpression(node) &&
    /^console\.|\.(includes|startsWith)$/.test(node.expression.getText())) ||
  (ts.isNewExpression(node) &&
    /^(CSRFToken)?Error$/.test(node.expression.getText()));

/** The words a file shows, without its comments, classes or identifiers. */
function wordsIn(file: string, source: string): string[] {
  const words: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || unseen(node)) return;
    if (
      ts.isJsxAttribute(node) &&
      /^(class(Name)?|d|data-.*)$/.test(node.name.getText())
    ) {
      return;
    }
    if (ts.isJsxText(node)) words.push(node.text);
    else if (
      (ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddleOrTemplateTail(node)) &&
      /\s/.test(node.text)
    ) {
      words.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
  return words.map(text => text.replace(/\s+/g, ' '));
}

/** Read by a programmer: run by hand, or a reason the code acts on. */
const NOT_SHOWN = [
  'lib/security/public-booking-sanitizer.ts',
  'lib/services/backward-compatibility.ts',
  'lib/services/data-migration.ts',
];

const files = execFileSync(
  'git',
  [
    'ls-files',
    'app/**/*.tsx',
    'app/*.tsx',
    'components/**/*.tsx',
    'lib/site',
    'lib/email/templates',
    // What the server says, and what the browser says for it.
    'app/api',
    'lib/auth',
    'lib/booking',
    'lib/clients',
    'lib/desk',
    'lib/errors',
    'lib/menu',
    'lib/schedule',
    'lib/security',
    'lib/services',
    'lib/settings',
    'lib/staff',
    'lib/validations',
  ],
  { encoding: 'utf8' }
)
  .trim()
  .split('\n')
  .filter(file => !NOT_SHOWN.includes(file));
const words = new Map(
  files.map(file => [file, wordsIn(file, readFileSync(file, 'utf8'))])
);

it('reads what is shown, and nothing else', () => {
  expect(
    wordsIn(
      'x.tsx',
      `// please\nconst a = <p className="please go" title="Your name">Hello <b>you</b></p>;`
    )
  ).toEqual(['Your name', 'Hello ', 'you']);
  expect(files).toContain('app/page.tsx');
});

it('reads what a server answers, and not what it logs', () => {
  expect(
    wordsIn(
      'x.ts',
      `console.error('Failed to save'); throw new Error('Invalid row'); refuse('Not saved. Try again.');`
    )
  ).toEqual(['Not saved. Try again.']);
  expect(files).toContain('lib/services/booking-engine.ts');
});

it.each(Object.keys(RULES) as Rule[])('%s: nowhere', rule => {
  expect(
    files.flatMap(file =>
      (words.get(file) ?? [])
        .filter(text => RULES[rule].test(text))
        .map(text => `${file}: ${text.trim()}`)
    )
  ).toEqual([]);
});

/**
 * Sentence case for everything, buttons and headings included. A label is a
 * few words with no full stop; these are the ones that are somebody's name.
 */
const NAMES = [
  'Effuse Labs',
  'Northside Hair',
  'New Year’s Day',
  'Search Lumina',
  'Booking by Lumina ·',
  'Sent by Lumina for',
  'Thursday, 4 December',
];
const SMALL = /^(a|an|and|as|at|by|for|from|in|of|on|or|the|to|with|your)$/;

function isTitleCase(text: string): boolean {
  const label = text.trim();
  const said = label.replace(/[^\p{L}\s’'/_-]/gu, ' ').trim();
  const [first, ...rest] = said.split(/\s+/);
  const big = rest.filter(word => !SMALL.test(word));
  return (
    !NAMES.includes(label) &&
    !/[/_]/.test(label) &&
    rest.length < 6 &&
    /^\p{Lu}/u.test(first) &&
    big.length > 0 &&
    big.every(word => /^\p{Lu}\p{Ll}/u.test(word))
  );
}

it('knows a label in title case', () => {
  expect(isTitleCase('Business Role')).toBe(true);
  expect(isTitleCase('Rental Amount ($)')).toBe(true);
  expect(isTitleCase('Role & Employment')).toBe(true);
  expect(isTitleCase('Business role')).toBe(false);
  expect(isTitleCase('Take payment')).toBe(false);
  expect(isTitleCase('America/Winnipeg')).toBe(false);
});

it('has every label in sentence case', () => {
  expect(
    files
      // The people in the home page's example day.
      .filter(
        file =>
          file.endsWith('.tsx') && file !== 'components/home/day-preview.tsx'
      )
      .flatMap(file =>
        (words.get(file) ?? [])
          .filter(isTitleCase)
          .map(text => `${file}: ${text.trim()}`)
      )
  ).toEqual([]);
});
