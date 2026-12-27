import { z } from 'zod';

/**
 * Zod for code that runs in the browser.
 *
 * Zod speeds itself up by writing functions as text and running them, after
 * trying it once to see if the page allows it. The content policy doesn't
 * (lib/security/content-policy.ts), and that one try is a violation each time a
 * form loads. A form is checked once, so it has no use for the speed.
 *
 * On the server, import from 'zod'.
 */
z.config({ jitless: true });

export { z };
