import { readSignedId, signId } from '@/lib/security/signed-link';

/**
 * Where a client chooses which emails they get (#282). The link is the only
 * way in, and it opens one client's choices at one salon.
 */
export const emailChoicesPath = (clientId: string) =>
  `/booking/emails/${signId('emails', clientId)}`;

/** What a mail app's own Unsubscribe button posts to. */
export const oneClickPath = (clientId: string) =>
  `/api/public/emails/${signId('emails', clientId)}`;

/** The client a link's last part is for, or null when we didn't make it. */
export const clientFromLink = (signed: string) =>
  readSignedId('emails', signed);
