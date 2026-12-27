/**
 * Count and checksum every table in a database, to compare a restored one with
 * the original (docs/environments.md, "Restoring a backup"). Two databases
 * holding the same rows print the same lines, whatever order the rows are in.
 *
 * Prints counts and checksums, never what a row says. Writes nothing.
 *
 * Usage:
 *   npm run db:fingerprint                   # local
 *   DATABASE_URL="…" npm run db:fingerprint  # a deployed database
 */

import { Prisma, PrismaClient } from '@prisma/client';

interface TableFingerprint {
  table: string;
  rows: number;
  checksum: string;
}

async function fingerprint(
  prisma: Prisma.TransactionClient
): Promise<TableFingerprint[]> {
  const tables = await prisma.$queryRaw<Array<{ name: string }>>`
    SELECT tablename AS name FROM pg_tables
    WHERE schemaname = 'public' ORDER BY tablename`;

  const lines: TableFingerprint[] = [];
  for (const { name } of tables) {
    // A name out of the database's own catalogue, quoted as an identifier.
    const table = Prisma.raw(`"${name.replaceAll('"', '""')}"`);
    const [line] = await prisma.$queryRaw<
      Array<{ rows: number; checksum: string }>
    >`SELECT count(*)::int AS rows,
             md5(coalesce(string_agg(row_sum, '' ORDER BY row_sum), '')) AS checksum
      FROM (SELECT md5(t::text) AS row_sum FROM ${table} t) sums`;
    lines.push({ table: name, ...line });
  }
  return lines;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    // One snapshot, so a booking made halfway through can't split the answer.
    const lines = await prisma.$transaction(
      async tx => {
        // A timestamp's text depends on the session's zone.
        await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
        return fingerprint(tx);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 120_000,
      }
    );

    const filled = lines.filter(line => line.rows > 0);
    for (const { table, rows, checksum } of filled) {
      console.log(`${table}  ${rows}  ${checksum}`);
    }
    const total = filled.reduce((sum, line) => sum + line.rows, 0);
    console.log(
      `${filled.length} of ${lines.length} tables hold rows, ${total} rows in all.`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error('Could not read the database:', error);
  process.exit(1);
});
