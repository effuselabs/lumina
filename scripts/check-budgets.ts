/**
 * Size budgets (#152): fail the build when what we ship grows.
 *
 * First-load JavaScript is everything a first visit downloads: the shared
 * runtime, the root layout, every layout above the page, and the page. Next's
 * build table leaves the layouts out, so these numbers read higher than it.
 *
 * Run after `next build`. Each budget starts at what the app shipped when it
 * was set. When a change makes something smaller, lower its number in
 * `budgets.json` in the same pull request, so the room it frees cannot be
 * spent by accident later; raise one only in a pull request that says what
 * the bytes buy.
 *
 *   npx tsx scripts/check-budgets.ts
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const NEXT = join(process.cwd(), '.next');

interface Budgets {
  $comment?: string;
  /** Gzipped kilobytes of JavaScript a first visit loads, per route. */
  firstLoadJs: Record<string, number>;
  /** Gzipped kilobytes of all CSS. */
  css: number;
  /** Bytes; no data: URI inlined into CSS or JavaScript may be longer. */
  dataUri: number;
}

const budgets = JSON.parse(
  readFileSync(join(process.cwd(), 'budgets.json'), 'utf8')
) as Budgets;

const gzipKb = (file: string) =>
  gzipSync(readFileSync(join(NEXT, file))).length / 1024;

const json = <T>(file: string): T =>
  JSON.parse(readFileSync(join(NEXT, file), 'utf8')) as T;

const CHUNKS = 'static/chunks';
const chunkNames = readdirSync(join(NEXT, CHUNKS));

/**
 * One entry (a page or a layout) and the shared chunks it waits for. Next 16
 * no longer writes the manifest that listed them for a webpack build, so they
 * are read from the entry itself, which ends by asking webpack to run it once
 * those chunks are in: `e.O(0,[8409,9835],()=>e(e.s=1234))`.
 */
function entryFiles(entry: string): string[] {
  const dir = join(CHUNKS, 'app', dirname(entry));
  if (!existsSync(join(NEXT, dir))) return [];
  const name = readdirSync(join(NEXT, dir)).find(file =>
    file.startsWith(`${basename(entry)}-`)
  );
  if (!name) return [];
  const file = join(dir, name);
  const waits = /\.O\(0,\[([\d,]*)\]/.exec(
    readFileSync(join(NEXT, file), 'utf8')
  );
  if (!waits) throw new Error(`Can't tell which chunks ${file} needs`);
  const shared = waits[1].split(',').flatMap(id => {
    const chunk = chunkNames.find(each => each.startsWith(`${id}-`));
    return chunk ? [join(CHUNKS, chunk)] : [];
  });
  return [file, ...shared];
}

/** The JavaScript a first visit to an app-router page loads. */
function firstLoadFiles(page: string): string[] {
  const { rootMainFiles } = json<{ rootMainFiles: string[] }>(
    'build-manifest.json'
  );
  // The page, the root layout, and the layout of every segment above it.
  const segments = page
    .replace(/\/page$/, '')
    .split('/')
    .filter(Boolean);
  const own = entryFiles(page);
  if (own.length === 0) throw new Error(`No build output for ${page}`);
  const layouts = ['/layout'].concat(
    segments.map((_, i) => `/${segments.slice(0, i + 1).join('/')}/layout`)
  );
  return [
    ...new Set([...rootMainFiles, ...own, ...layouts.flatMap(entryFiles)]),
  ].filter(file => file.endsWith('.js'));
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const failures: string[] = [];
const notes: string[] = [];

function check(name: string, actual: number, budget: number, unit: string) {
  const line = `${name}: ${actual.toFixed(1)} ${unit} (budget ${budget} ${unit})`;
  console.log(line);
  if (actual > budget) failures.push(line);
  else if (budget - actual >= 1) {
    notes.push(
      `${name} is ${(budget - actual).toFixed(1)} ${unit} under budget: lower it to ${Math.ceil(actual)}.`
    );
  }
}

for (const [page, budget] of Object.entries(budgets.firstLoadJs)) {
  const kb = firstLoadFiles(page).reduce((sum, file) => sum + gzipKb(file), 0);
  check(`First-load JavaScript, ${page}`, kb, budget, 'KB');
}

const staticFiles = walk(join(NEXT, 'static'));
const css = staticFiles
  .filter(file => file.endsWith('.css'))
  .reduce((sum, file) => sum + gzipSync(readFileSync(file)).length / 1024, 0);
check('CSS, all of it', css, budgets.css, 'KB');

for (const file of staticFiles.filter(f => /\.(css|js)$/.test(f))) {
  for (const [uri] of readFileSync(file, 'utf8').matchAll(
    /data:[a-z]+\/[a-z0-9.+-]+[;,][^"')\s]*/gi
  )) {
    if (uri.length > budgets.dataUri) {
      failures.push(
        `A ${uri.length}-byte data: URI in ${file.slice(NEXT.length + 1)} (budget ${budgets.dataUri})`
      );
    }
  }
}

for (const note of notes) console.log(`note: ${note}`);
if (failures.length) {
  console.error(`\nOver budget:\n${failures.map(f => `  ${f}`).join('\n')}`);
  process.exit(1);
}
console.log('\nWithin budget.');
