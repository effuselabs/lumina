import { expect, test } from './support/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';

/**
 * Analytics showed "-100% vs last period", a utilisation drawn from
 * Math.random(), and a Staff Performance chart with no bars on an axis of
 * $0 to $7 (#123). Its figures are unit-tested in
 * `__tests__/lib/services/analytics-report.test.ts`; this proves the page
 * renders them, draws the staff bars, and switches range.
 */
test('analytics shows the seeded salon its own figures', async ({ page }) => {
  test.setTimeout(90_000);
  const { slug } = await seededBusiness();
  await signInAsOwner(page);

  await page.goto(`/dashboard/${slug}/analytics?range=7d`);
  const main = page.locator('.dashboard-main');
  await expect(
    main.getByRole('heading', { name: 'Analytics', level: 1 })
  ).toBeVisible({ timeout: 30_000 });
  await expect(main.getByText('over the last 7 days')).toBeVisible();

  // The figures that had nothing behind them are gone.
  await expect(main.getByText(/utili[sz]ation/i)).toHaveCount(0);
  await expect(main.getByText(/-100%/)).toHaveCount(0);

  // The seed records completed, paid appointments every week, so the staff
  // chart has bars — it drew none while its layout was wrong.
  const staffCard = main
    .locator('[class*="card"]')
    .filter({ hasText: 'Each stylist’s sales less refunds' })
    .last();
  await expect(
    staffCard.locator('.recharts-bar-rectangle path').first()
  ).toBeVisible();

  await main.getByRole('link', { name: '12 weeks' }).click();
  await expect(page).toHaveURL(/range=12w/);
  await expect(main.getByText('over the last 12 weeks')).toBeVisible();
  await expect(main.getByRole('link', { name: '12 weeks' })).toHaveAttribute(
    'aria-current',
    'page'
  );
});
