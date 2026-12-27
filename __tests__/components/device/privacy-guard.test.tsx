import PrivacyGuard from '@/components/device/privacy-guard';
import { fireEvent, render, screen } from '@testing-library/react';
import { signOut } from 'next-auth/react';

jest.mock('next-auth/react', () => ({ signOut: jest.fn() }));

/**
 * The idle watch's own arithmetic (#258). What it does in a real page, with
 * the wifi down and across reloads, is in e2e/shared-device.spec.ts.
 */
const KEY = 'lumina-last-active';
const NOW = new Date('2026-12-27T18:00:00Z').getTime();
const minutes = (count: number) => count * 60_000;
const guard = () => render(<PrivacyGuard logo={null} signedInAt={1000} />);
const cover = () => screen.queryByRole('dialog', { name: 'Privacy screen' });

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  // jest.setup.ts has a localStorage that forgets: one that remembers.
  const kept = new Map<string, string>();
  jest
    .mocked(window.localStorage.getItem)
    .mockImplementation(key => kept.get(key) ?? null);
  jest
    .mocked(window.localStorage.setItem)
    .mockImplementation((key, value) => void kept.set(key, value));
  // Never answers, as with the wifi down.
  jest.mocked(signOut).mockReturnValue(new Promise(() => {}));
});
afterEach(() => jest.useRealTimers());

describe('the idle watch', () => {
  it('starts covered when the page is loaded again after a while', () => {
    window.localStorage.setItem(KEY, `1000:${NOW - minutes(5)}`);
    guard();
    expect(cover()).toHaveTextContent('Tap anywhere to continue');
  });

  it('starts open for a new sign-in, whatever the last one left behind', () => {
    window.localStorage.setItem(KEY, `999:${NOW - minutes(600)}`);
    guard();
    expect(cover()).toBeNull();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('counts the time a tablet spent asleep, when no tick could run', () => {
    guard();
    jest.setSystemTime(NOW + minutes(31));
    fireEvent.pointerDown(document.body);
    expect(cover()).toHaveTextContent('Signing out');
    fireEvent.click(cover()!);
    expect(cover()).toHaveTextContent('Signing out');
  });

  it('stays open while another tab of the same sign-in is in use', () => {
    guard();
    jest.setSystemTime(NOW + minutes(10));
    window.localStorage.setItem(KEY, `1000:${NOW + minutes(10)}`);
    fireEvent.pointerDown(document.body);
    expect(cover()).toBeNull();
  });
});
