import { NextResponse } from 'next/server';

/**
 * Card payments are off unless `CARD_PAYMENTS=true`.
 *
 * What is built charges one Stripe account, the one whose key the server
 * holds, whichever salon the client was paying. Until each salon has its own
 * connected account, a stray key in the environment must not be enough to
 * start taking money.
 */
export function cardPaymentsOff(
  env: Record<string, string | undefined> = process.env
): NextResponse | null {
  return env.CARD_PAYMENTS === 'true'
    ? null
    : NextResponse.json(
        { error: 'Card payments are not available' },
        { status: 404 }
      );
}
