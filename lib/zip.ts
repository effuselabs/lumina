import { deflateRawSync } from 'zlib';

/**
 * Several files as one .zip (#287): the parts of the format every unzipper
 * reads, and nothing else. No folders, no encryption, under 4 GB.
 */

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit += 1)
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

/** The names in the zip are UTF-8. */
const UTF8 = 0x0800;
const DEFLATE = 8;

export function zip(
  files: { name: string; text: string }[],
  now: Date = new Date()
): Buffer {
  // MS-DOS time: two-second steps, years since 1980.
  const time =
    (now.getUTCHours() << 11) |
    (now.getUTCMinutes() << 5) |
    (now.getUTCSeconds() >> 1);
  const date =
    ((now.getUTCFullYear() - 1980) << 9) |
    ((now.getUTCMonth() + 1) << 5) |
    now.getUTCDate();

  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const { name, text } of files) {
    const path = Buffer.from(name, 'utf8');
    const content = Buffer.from(text, 'utf8');
    const packed = deflateRawSync(content);

    // The same 26 bytes describe the file beside it and in the directory.
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0); // needs version 2.0
    about.writeUInt16LE(UTF8, 2);
    about.writeUInt16LE(DEFLATE, 4);
    about.writeUInt16LE(time, 6);
    about.writeUInt16LE(date, 8);
    about.writeUInt32LE(crc32(content), 10);
    about.writeUInt32LE(packed.length, 14);
    about.writeUInt32LE(content.length, 18);
    about.writeUInt16LE(path.length, 22);

    const local = Buffer.concat([Buffer.from('PK\x03\x04'), about, path]);
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(offset, 10);
    directory.push(
      Buffer.concat([
        Buffer.from('PK\x01\x02'),
        Buffer.from([20, 0]), // made by version 2.0
        about,
        rest,
        path,
      ])
    );
    parts.push(local, packed);
    offset += local.length + packed.length;
  }

  const listing = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(listing.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, listing, end]);
}
