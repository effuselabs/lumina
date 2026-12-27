import { expect, takeViolations, test } from './support/test';

/**
 * The content policy itself (#70). That no page breaks it is every other
 * spec's job, through `support/test.ts`; this proves that check can fail.
 */
test('a script nobody wrote into the page never runs', async ({ page }) => {
  await page.goto('/auth/signin');
  expect(takeViolations()).toEqual([]);

  // As a stranger's text would arrive if a page ever printed it as HTML.
  await page.evaluate(() => {
    const holder = document.createElement('div');
    holder.innerHTML = '<img src="data:," onerror="window.ran = true">';
    document.body.append(holder);
  });

  const refused: string[] = [];
  await expect(() => {
    refused.push(...takeViolations());
    expect(refused.join()).toContain('script-src');
  }).toPass();
  expect(await page.evaluate(() => 'ran' in window)).toBe(false);
});

test('every page is given a nonce of its own', async ({ request }) => {
  const nonceOf = async (address: string) => {
    const response = await request.get(address);
    const policy = response.headers()['content-security-policy'];
    const nonce = policy?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce, address).toBeTruthy();
    expect(await response.text()).toContain(`nonce="${nonce}"`);
    return nonce;
  };

  const nonces = [
    await nonceOf('/'),
    await nonceOf('/'),
    await nonceOf('/auth/signin'),
    await nonceOf('/no-such-page'),
  ];
  expect(new Set(nonces).size).toBe(nonces.length);
});
