import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';

/**
 * Onboarding (#164): four questions, each checked before the next, with the
 * address named the way the salon's country names it and the time zone
 * taken from where the browser is. Creating a salon is proven from a real
 * sign-up in sign-up-loop.spec.ts; this covers the questions, and where
 * onboarding ends, without making one.
 */

test.describe.configure({ timeout: 120_000 });
test.use({ timezoneId: 'America/Winnipeg' });

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
  ).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test(`each step asks, checks, and moves on (${theme})`, async ({ page }) => {
    await page.addInitScript(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await page.emulateMedia({ colorScheme: theme });
    await signInAsOwner(page);
    await page.goto('/onboarding?salon=Northside%20Cuts');
    const next = page.getByRole('button', { name: 'Continue' });
    await expect(next).toBeEnabled({ timeout: 60_000 });

    // The name from sign-up is there; cleared, the step refuses to move on
    // and puts the cursor back in it.
    const name = page.getByLabel('Salon name');
    await expect(name).toHaveValue('Northside Cuts');
    await expectNoAxeViolations(page);
    await name.fill('');
    await next.click();
    await expect(page.getByText('Add the salon’s name')).toBeVisible();
    await expect(name).toBeFocused();
    await name.fill('Northside Cuts');
    await page.getByLabel('Phone').fill('204 555 0199');
    await next.click();

    // A browser in Winnipeg starts on Canada and Central time, in dollars.
    await expect(
      page.getByRole('heading', {
        name: 'Where do clients find Northside Cuts?',
      })
    ).toBeFocused();
    await expect(page.getByLabel('Country')).toHaveValue('CA');
    await expect(page.getByLabel('Time zone')).toHaveValue('America/Winnipeg');
    await expect(page.getByText(/Prices are in CAD/)).toBeVisible();
    await expect(page.getByLabel('Province')).toBeVisible();
    await page.getByLabel('Country').selectOption('GB');
    await expect(page.getByLabel('County')).toBeVisible();
    await expect(page.getByLabel('Postcode')).toBeVisible();
    await expect(page.getByLabel('Time zone')).toHaveValue('Europe/London');
    await page.getByLabel('Country').selectOption('CA');
    await page.getByLabel('Time zone').selectOption('America/Winnipeg');

    await next.click();
    await expect(page.getByText('Add the street address')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByLabel('Street address').fill('1 Portage Ave');
    await page.getByLabel('City').fill('Winnipeg');
    await page.getByLabel('Province').fill('MB');
    await page.getByLabel('Postal code').fill('R3C 0A1');
    await next.click();

    // Every day closed can't be booked.
    await expect(
      page.getByRole('heading', { name: 'When is Northside Cuts open?' })
    ).toBeVisible();
    for (const day of await page.locator('[data-day] [role="switch"]').all()) {
      if ((await day.getAttribute('aria-checked')) === 'true')
        await day.click();
    }
    await next.click();
    await expect(
      page.getByText('Open at least one day, or no one can book')
    ).toBeVisible();
    await page.locator('[data-day="tuesday"] [role="switch"]').click();
    await expectNoAxeViolations(page);
    await next.click();

    await expect(
      page.getByRole('heading', { name: 'How do clients book?' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Create the salon' })
    ).toBeVisible();
    await expectNoAxeViolations(page);

    // Back keeps what was answered.
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(
      page.locator('[data-day="tuesday"] [role="switch"]')
    ).toBeChecked();
  });
}

test('onboarding ends on the booking link and the try-on', async ({ page }) => {
  await signInAsOwner(page);
  const business = await seededBusiness();
  await page.goto(`/dashboard/${business.slug}/welcome`);
  await expect(
    page.getByRole('heading', { level: 1, name: `${business.name} is set up` })
  ).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-booking-link]')).toContainText(
    `/book/${business.id}`
  );
  // The seeded menu is full, so there's no call to add one.
  await expect(page.getByRole('link', { name: 'Add services' })).toHaveCount(0);
  await expectNoAxeViolations(page);
});
