import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { expect, newContext, test } from './support/test';

/**
 * Guessing a password: after ten wrong tries from one place the account is
 * closed to it for 15 minutes, right password or not, and stays open to its
 * owner somewhere else.
 */

const prisma = new PrismaClient();
const run = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const email = `limits-${run}@example.com`;
// Its own address, so the other specs' sign-ins aren't counted with these.
const address = (last: number) => `2001:db8::${run.slice(-4)}:${last}`;
const PASSWORD = 'a-long-enough-one';

test.beforeAll(async () => {
  await prisma.user.create({
    data: { email, name: 'Limits', password: await hash(PASSWORD, 4) },
  });
});
test.afterAll(async () => {
  await prisma.user.deleteMany({ where: { email } });
  await prisma.$disconnect();
});

test('ten wrong passwords close the account to whoever sent them', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await page.context().setExtraHTTPHeaders({ 'x-real-ip': address(1) });
  const { csrfToken } = await (await page.request.get('/api/auth/csrf')).json();
  // Sent together, as a script would: each one still counts.
  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      page.request.post('/api/auth/callback/credentials', {
        form: { csrfToken, email, password: `wrong-guess-${index}` },
        headers: { 'x-real-ip': address(1) },
        maxRedirects: 0,
      })
    )
  );

  const signIn = async (on: typeof page) => {
    await on.goto('/auth/signin');
    await on.locator('#email').fill(email);
    await on.locator('#password').fill(PASSWORD);
    await on.getByRole('button', { name: /^sign in$/i }).click();
  };
  await signIn(page);
  await expect(page.getByText('Too many tries')).toBeVisible();

  const elsewhere = await newContext(browser);
  await elsewhere.setExtraHTTPHeaders({ 'x-real-ip': address(2) });
  const other = await elsewhere.newPage();
  await signIn(other);
  await other.waitForURL(url => !url.pathname.startsWith('/auth/'), {
    timeout: 60_000,
  });
  await elsewhere.close();
});
