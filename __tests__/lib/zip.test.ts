/** @jest-environment node */
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { zip } from '@/lib/zip';

/** Read by a real unzipper, which checks each file's sum. */

const FILES = [
  { name: 'read me.txt', text: 'Zoë’s salon\r\n' },
  { name: 'visits.csv', text: 'a,b\r\n'.repeat(5000) },
  { name: 'empty.csv', text: '' },
];

it('makes a zip that another program opens', () => {
  const folder = mkdtempSync(join(tmpdir(), 'zip-'));
  try {
    const path = join(folder, 'all.zip');
    writeFileSync(path, zip(FILES, new Date('2026-12-27T16:00:00Z')));
    execFileSync('unzip', ['-q', path, '-d', folder]);
    for (const { name, text } of FILES)
      expect(readFileSync(join(folder, name), 'utf8')).toBe(text);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
