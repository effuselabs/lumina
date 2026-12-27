import { createHmac, timingSafeEqual } from 'crypto';

/**
 * An id that proves it came from this server, for a link in a client's email.
 * Clients have no account, so holding the link is what lets them in, and a
 * record's id alone never does.
 *
 * A signature is good for one purpose: a link to one thing can't be turned
 * into a link to another by swapping the page it is on.
 */
type Purpose = 'visit' | 'emails';

/** 160 bits, in letters and digits that no mail app cuts a link at. */
const LENGTH = 40;

function signature(purpose: Purpose, id: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET is needed to sign a link');
  return createHmac('sha256', secret)
    .update(`${purpose}:${id}`)
    .digest('hex')
    .slice(0, LENGTH);
}

export function signId(purpose: Purpose, id: string): string {
  return `${id}.${signature(purpose, id)}`;
}

/** The id a signed one carries, or null when it isn't one of ours. */
export function readSignedId(purpose: Purpose, signed: string): string | null {
  const [id, given, ...rest] = signed.split('.');
  if (!id || given?.length !== LENGTH || rest.length > 0) return null;
  const expected = signature(purpose, id);
  const same = timingSafeEqual(
    Buffer.from(given, 'latin1'),
    Buffer.from(expected, 'latin1')
  );
  return same ? id : null;
}
