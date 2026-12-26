/**
 * @jest-environment node
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import ts from 'typescript';

/**
 * The parts of docs/voice.md a test can hold (#127), over every word the
 * product shows: the text between tags, and the strings with a space in them.
 *
 * A rule nothing breaks stays that way. A rule the older screens still break
 * lists them in RATCHET, which only shrinks (#250): fix a file, take it off.
 */

const RULES = {
  hype: /\b(seamless(ly)?|effortless(ly)?|revolutionary|AI-powered|all-in-one|streamlined?|elevate|unlock|empower(s|ing)?|trusted by|cutting-edge|world-class)\b/i,
  'a team we may not have': /\bour (team|experts|servers)\b/i,
  please: /\bplease\b/i,
  'successfully, or oops': /\b(successfully|oops|whoops)\b/i,
  'a word from somewhere else': /\b(takings|surnames?|down the phone)\b/i,
} as const;
type Rule = keyof typeof RULES;

const RATCHET: Record<Rule, string[]> = {
  hype: [],
  'a team we may not have': ['components/auth/signin-form.tsx'],
  please: [
    'app/auth/staff-invite/staff-invite-form.tsx',
    'components/auth/signin-form.tsx',
    'components/auth/signup-form.tsx',
    'components/payments/payment-form.tsx',
    'components/staff/staff-edit-dialog.tsx',
    'components/staff/staff-invite-dialog.tsx',
    'lib/email/templates/appointment-reminder.ts',
    'lib/email/templates/booking-confirmation-email.tsx',
    'lib/email/templates/booking-confirmation.ts',
  ],
  'successfully, or oops': [
    'app/auth/staff-invite/staff-invite-form.tsx',
    'components/payments/payment-form.tsx',
    'components/payments/pos-interface.tsx',
    'lib/email/templates/booking-confirmation-email.tsx',
  ],
  'a word from somewhere else': [
    'components/auth/signin-form.tsx',
    'components/settings/device-section.tsx',
    'components/settings/takings-section.tsx',
    'components/today/today-view.tsx',
  ],
};

/** The words a file shows, without its comments, classes or identifiers. */
function wordsIn(file: string, source: string): string[] {
  const words: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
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

const files = execFileSync(
  'git',
  [
    'ls-files',
    'app/**/*.tsx',
    'app/*.tsx',
    'components/**/*.tsx',
    'lib/site',
    'lib/email/templates',
  ],
  { encoding: 'utf8' }
)
  .trim()
  .split('\n');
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

describe.each(Object.keys(RULES) as Rule[])('%s', rule => {
  const offenders = files.filter(file =>
    words.get(file)?.some(text => RULES[rule].test(text))
  );

  it('is in no new file', () => {
    expect(offenders.filter(file => !RATCHET[rule].includes(file))).toEqual([]);
  });

  it('is struck off the list once a file is rewritten', () => {
    expect(RATCHET[rule].filter(file => !offenders.includes(file))).toEqual([]);
  });
});
