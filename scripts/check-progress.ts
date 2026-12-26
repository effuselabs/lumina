/**
 * Fails when the home page still lists something as unfinished whose issue
 * has closed (#243). The page's status is a claim made in public, and it went
 * stale once within two weeks; this is what notices.
 *
 *   npm run check:progress
 *
 * Asks GitHub, so it runs on a schedule and when the list changes
 * (.github/workflows/home-page-status.yml), never inside the CI gate: closing
 * an issue must not turn main red.
 */
import { afterLaunch, beforeLaunch } from '../lib/site/progress';

const API = 'https://api.github.com/repos/effuselabs/lumina/issues';

async function isClosed(issue: number): Promise<boolean> {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`${API}/${issue}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for #${issue}`);
  }
  const { state } = (await response.json()) as { state: string };
  return state === 'closed';
}

async function main() {
  const stale: string[] = [];
  for (const { title, issue } of [...beforeLaunch, ...afterLaunch]) {
    if (issue && (await isClosed(issue))) stale.push(`#${issue} ${title}`);
  }

  if (stale.length > 0) {
    console.error(
      `The home page says these aren't done, but their issues are closed.\n` +
        `Move each to \`works\` in lib/site/progress.ts, or point it at the issue that is left:\n\n` +
        stale.map(line => `  ${line}`).join('\n')
    );
    process.exit(1);
  }
  console.log('Everything the home page lists as unfinished is still open.');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
