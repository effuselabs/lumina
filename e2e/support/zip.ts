import { readFileSync } from 'fs';
import type { Download } from '@playwright/test';
import { inflateRawSync } from 'zlib';

/**
 * The files in a downloaded zip, by name. Read from the zip's own directory,
 * as an unzipper does; that a real one opens it is `__tests__/lib/zip.test.ts`
 * (the browsers' CI image has none).
 */
export async function filesIn(
  download: Download
): Promise<Map<string, string>> {
  const bytes = readFileSync(await download.path());
  const end = bytes.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  const files = new Map<string, string>();
  let at = bytes.readUInt32LE(end + 16);
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left -= 1) {
    const packed = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.toString('utf8', at + 46, at + 46 + nameLength);
    const start =
      local +
      30 +
      bytes.readUInt16LE(local + 26) +
      bytes.readUInt16LE(local + 28);
    files.set(
      name,
      inflateRawSync(bytes.subarray(start, start + packed)).toString('utf8')
    );
    at +=
      46 +
      nameLength +
      bytes.readUInt16LE(at + 30) +
      bytes.readUInt16LE(at + 32);
  }
  return files;
}
