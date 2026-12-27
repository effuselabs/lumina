import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { isCurrent, navigationFor } from '@/components/dashboard/navigation';
import { fireEvent, render, screen } from '@testing-library/react';
import { signOut } from 'next-auth/react';

/**
 * The header defined a sign-out handler and rendered nothing that called it,
 * so no page in the dashboard offered a way to sign out (#136) — on salon
 * devices that are shared, with sessions that last a day.
 */

jest.mock('next-auth/react', () => ({ signOut: jest.fn() }));
jest.mock('@/hooks/use-theme-switcher', () => ({
  useThemeSwitcher: () => ({
    isDark: false,
    isTransitioning: false,
    toggleTheme: jest.fn(),
  }),
}));

describe('DashboardHeader', () => {
  it('offers a labelled way to sign out, which ends the session', () => {
    render(
      <DashboardHeader
        businessName="Sunset Salon"
        userName="Sam"
        items={navigationFor('sunset-salon', 'OWNER')}
        overviewHref="/dashboard/sunset-salon"
        pathname="/dashboard/sunset-salon"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/auth/signin' });
  });
});

describe('the shell navigation', () => {
  const overview = '/dashboard/sunset-salon';
  const current = (role: string, pathname: string) =>
    navigationFor('sunset-salon', role)
      .filter(item => isCurrent(item, pathname, overview))
      .map(item => item.id);

  it('marks one place current, the calendar as part of Appointments', () => {
    expect(current('OWNER', overview)).toEqual(['overview']);
    expect(current('OWNER', `${overview}/`)).toEqual(['overview']);
    expect(current('OWNER', `${overview}/appointments/calendar`)).toEqual([
      'appointments',
    ]);
    expect(current('OWNER', `${overview}/staff`)).toEqual(['staff']);
  });

  it.each(['sales', 'analytics', 'settings'])(
    'shows %s to owners and managers only',
    id => {
      const ids = (role: string) =>
        navigationFor('sunset-salon', role).map(item => item.id);
      expect(ids('OWNER')).toContain(id);
      expect(ids('MANAGER')).toContain(id);
      expect(ids('STAFF')).not.toContain(id);
    }
  );

  it('puts three places on the phone tab bar, the rest under More', () => {
    expect(
      navigationFor('sunset-salon', 'OWNER')
        .filter(item => item.tab)
        .map(item => item.id)
    ).toEqual(['overview', 'appointments', 'clients']);
  });

  it('marks the current place in the header', () => {
    render(
      <DashboardHeader
        businessName="Sunset Salon"
        userName="Sam"
        items={navigationFor('sunset-salon', 'OWNER')}
        overviewHref={overview}
        pathname={`${overview}/clients`}
      />
    );
    expect(screen.getByRole('link', { name: 'Clients' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('link', { name: 'Staff' })).not.toHaveAttribute(
      'aria-current'
    );
  });
});
