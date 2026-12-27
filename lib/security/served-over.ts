/**
 * How people reach this server, read from `NEXTAUTH_URL`: the address Auth.js
 * itself goes by. A production build also runs in the end-to-end tests and on
 * a salon's own network, so `NODE_ENV` can't answer either question.
 */
type Env = Record<string, string | undefined>;

function address({ NEXTAUTH_URL = '' }: Env): URL | null {
  return URL.canParse(NEXTAUTH_URL) ? new URL(NEXTAUTH_URL) : null;
}

/**
 * Whether cookies should be https-only. Over plain http Safari drops a
 * `Secure` cookie, even on localhost, and booking then fails its CSRF check.
 */
export function secureCookies(env: Env = process.env): boolean {
  return env.NODE_ENV === 'production' && address(env)?.protocol !== 'http:';
}

/** Whether only this computer can use it, which no real salon's server is. */
export function servesOnlyThisComputer(env: Env = process.env): boolean {
  return ['localhost', '127.0.0.1'].includes(address(env)?.hostname ?? '');
}
