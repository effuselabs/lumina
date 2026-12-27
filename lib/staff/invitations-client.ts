import type {
  InvitationOffer,
  InvitationSent,
} from '@/lib/services/staff-invitations';

/**
 * The browser's side of inviting and joining (#247). Types only from the
 * server modules, so none of their code reaches the browser.
 */

/** A failure the screen can show as it is. */
export class InvitationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvitationRequestError';
  }
}

async function call<T>(
  url: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new InvitationRequestError(
      'Lumina couldn’t be reached. Check the connection and try again.'
    );
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok) {
    throw new InvitationRequestError(
      answer?.error?.userMessage ?? 'That didn’t work. Try again in a minute.'
    );
  }
  return answer as T;
}

const base = (businessId: string) =>
  `/api/businesses/${businessId}/invitations`;

export const inviteStylist = (businessId: string, details: unknown) =>
  call<InvitationSent>(base(businessId), 'POST', details);

/** Give a stylist who was added by name their own sign-in. */
export const inviteToSignIn = (
  businessId: string,
  staffId: string,
  email: string
) => call<InvitationSent>(base(businessId), 'POST', { staffId, email });

export const sendInvitationAgain = (businessId: string, id: string) =>
  call<InvitationSent>(`${base(businessId)}/${id}`, 'POST');

export const cancelInvitation = (businessId: string, id: string) =>
  call<{ ok: true }>(`${base(businessId)}/${id}`, 'DELETE');

export const restoreInvitation = (businessId: string, id: string) =>
  call<{ ok: true }>(`${base(businessId)}/${id}`, 'PATCH');

export const readInvitation = (token: string) =>
  call<InvitationOffer>('/api/staff/invite/verify', 'POST', { token });

export const joinSalon = (join: {
  token: string;
  name?: string;
  password: string;
}) => call<{ ok: true }>('/api/staff/invite/accept', 'POST', join);

export const addStylist = (
  businessId: string,
  stylist: { displayName: string; title: string; everyService: boolean }
) =>
  call<{ id: string }>(`/api/businesses/${businessId}/staff`, 'POST', stylist);

export const saveStylist = (
  businessId: string,
  staffId: string,
  details: unknown
) =>
  call<{ ok: true }>(
    `/api/businesses/${businessId}/staff/${staffId}`,
    'PUT',
    details
  );

export const removeStylist = (businessId: string, staffId: string) =>
  call<{ ok: true }>(
    `/api/businesses/${businessId}/staff/${staffId}`,
    'DELETE'
  );
