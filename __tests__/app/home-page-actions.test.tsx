import HomePage from '@/app/page';
import { OPEN_SIGNUP_ENV_VAR } from '@/lib/auth/signup-policy';
import { siteLinks } from '@/lib/site/links';
import { render, screen } from '@testing-library/react';

jest.mock('@/app/fonts/display', () => ({ displayFont: '' }));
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
    if (before === undefined) delete process.env[OPEN_SIGNUP_ENV_VAR];
    else process.env[OPEN_SIGNUP_ENV_VAR] = before;
  });

  it('is early access while accounts are closed', () => {
    delete process.env[OPEN_SIGNUP_ENV_VAR];
    render(<HomePage />);

    expect(
      screen.getByRole('link', { name: 'Ask about early access' })
    ).toHaveAttribute('href', siteLinks.earlyAccess);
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
});
