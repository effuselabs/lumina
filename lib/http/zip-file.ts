import { NextResponse } from 'next/server';

/** A zip as an answer to a fetch, which gives it its name, kept by nobody. */
export const zipFile = (file: Buffer) =>
  new NextResponse(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="lumina.zip"',
      'Cache-Control': 'no-store',
    },
  });
