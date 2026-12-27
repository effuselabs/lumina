import { forgetOldOrigins } from './booking-origins';
import { sendDueNotices } from './client-notices';
import { sendDueReminders } from './reminders';

/**
 * Sends reminders from the server itself, so a salon that runs its own copy
 * has nothing else to set up and no scheduler to pay for. Started once, from
 * `instrumentation.ts`.
 */

const EVERY = 10 * 60 * 1000;
/** Out of the way of a server that is still starting. */
const FIRST = 60 * 1000;

let started = false;
let running = false;

async function pass() {
  // A pass that takes longer than the wait is left to finish.
  if (running) return;
  running = true;
  try {
    // Each is sent by its own timer; these are any a restart lost.
    await sendDueNotices();
    const { sent, failed } = await sendDueReminders();
    if (sent || failed) {
      console.log(`Reminders: ${sent} sent, ${failed} failed`);
    }
    await forgetOldOrigins();
  } catch (error) {
    console.error('Reminders didn’t run:', error);
  } finally {
    running = false;
  }
}

export function startReminderTimer(): void {
  if (started) return;
  started = true;
  setTimeout(pass, FIRST).unref();
  setInterval(pass, EVERY).unref();
}
