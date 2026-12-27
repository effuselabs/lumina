import HomePage, { generateMetadata } from '@/app/page';
import { OPEN_SIGNUP_ENV_VAR } from '@/lib/auth/signup-policy';
import { siteLinks } from '@/lib/site/links';
import { render, screen } from '@testing-library/react';

jest.mock('@/app/fonts/display', () => ({ displayFont: '' }));
const host = jest.fn();
jest.mock('next/headers', () => ({
  headers: async () => new Map([['host', host()]]),
}));
jest.mock('@/components/theme-provider', () => ({
  useTheme: () => ({ resolvedTheme: 'dark', setTheme: jest.fn() }),
}));

/**
 * Get started led to "Registration is closed" wherever sign-up is closed,
 * which is the default and what the public site will be (#243). The page
 * offers what this deployment can actually give.
 */
describe("the home page's main action", () => {
  const before = process.env[OPEN_SIGNUP_ENV_VAR];
  afterEach(() => {
    delete process.env.SITE_ONLY;
    if (before === undefined) delete process.env[OPEN_SIGNUP_ENV_VAR];
    else process.env[OPEN_SIGNUP_ENV_VAR] = before;
  });

  it('is early access while accounts are closed', () => {
    delete process.env[OPEN_SIGNUP_ENV_VAR];
    render(<HomePage />);

    // One action, one name, wherever it appears (docs/voice.md).
    for (const link of screen.getAllByRole('link', {
      name: 'Ask about early access',
    })) {
      expect(link).toHaveAttribute('href', siteLinks.earlyAccess);
    }
    expect(siteLinks.earlyAccess).toMatch(/\/products\/lumina#early-access$/);
    // The form asks for no consent to later emails, so the page can't promise
    // one: only a reply.
    expect(screen.getByText(/we’ll write back/)).toBeInTheDocument();
    expect(screen.queryByText(/email you when/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Get started' })).toBeNull();
  });

  it('is an account once they are open', () => {
    process.env[OPEN_SIGNUP_ENV_VAR] = 'true';
    render(<HomePage />);

    for (const link of screen.getAllByRole('link', { name: 'Get started' })) {
      expect(link).toHaveAttribute('href', '/auth/signup');
    }
    expect(
      screen.queryByRole('link', { name: 'Ask about early access' })
    ).toBeNull();
  });

  it('offers no account at all where the page stands alone', () => {
    process.env.SITE_ONLY = 'true';
    process.env[OPEN_SIGNUP_ENV_VAR] = 'true';
    render(<HomePage />);

    expect(
      screen.getAllByRole('link', { name: 'Ask about early access' }).length
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Get started' })).toBeNull();
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toMatch(/^\/auth/);
    }
  });
});

/**
 * The public address was read from NEXT_PUBLIC_APP_URL, which a build fixes:
 * an image built for staging would have stayed hidden from search engines in
 * production.
 */
describe("the home page's place in search engines", () => {
  it.each([
    'staging.uselumina.app',
    'www.uselumina.app',
    'uselumina.app.example.com',
    'localhost:3000',
  ])('is none at %s', async address => {
    host.mockReturnValue(address);
    expect((await generateMetadata()).robots).toEqual({
      index: false,
      follow: true,
    });
  });

  it('is its own at the public address', async () => {
    host.mockReturnValue('uselumina.app');
    const metadata = await generateMetadata();
    expect(metadata.robots).toBeUndefined();
    expect(metadata.alternates?.canonical).toBe('https://uselumina.app');
  });
});
