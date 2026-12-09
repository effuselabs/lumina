import {
  PRIVACY_AFTER_MS,
  SIGN_OUT_AFTER_MS,
  devicePreferences,
  idleState,
} from '@/lib/device/shared-device';
import { maskEmail, maskName, maskPhone } from '@/lib/device/mask';

describe('maskName', () => {
  it.each([
    ['Amber Martinez', 'Amber M.'],
    ['  Amber   Martinez ', 'Amber M.'],
    ['Mary Jane Watson', 'Mary Jane W.'],
    ['Cher', 'Cher'],
    ['Zoë Ångström', 'Zoë Å.'],
    ['', ''],
  ])('%j → %j', (full, masked) => expect(maskName(full)).toBe(masked));
});

describe('maskPhone', () => {
  it.each([
    ['(555) 123-4567', '•••• 4567'],
    ['+1 204 555 0199', '•••• 0199'],
    ['555.123.4567', '•••• 4567'],
    ['123', '••••'],
  ])('%j → %j', (phone, masked) => expect(maskPhone(phone)).toBe(masked));

  it('never shows more than four digits', () => {
    expect(maskPhone('+44 20 7946 0958').replace(/\D/g, '')).toHaveLength(4);
  });
});

describe('idleState', () => {
  it('stays open for two minutes, then covers', () => {
    expect(idleState(0)).toBe('open');
    expect(idleState(PRIVACY_AFTER_MS - 1)).toBe('open');
    expect(idleState(PRIVACY_AFTER_MS)).toBe('covered');
  });

  it('warns for the last minute, then signs out at thirty', () => {
    expect(idleState(SIGN_OUT_AFTER_MS - 60_001)).toBe('covered');
    expect(idleState(SIGN_OUT_AFTER_MS - 60_000)).toBe('warning');
    expect(idleState(SIGN_OUT_AFTER_MS)).toBe('signed-out');
  });
});

describe('devicePreferences', () => {
  const from = (cookies: Record<string, string>) =>
    devicePreferences(name => cookies[name]);

  it('is an ordinary device by default: glass on, motion as the system says', () => {
    expect(from({})).toEqual({
      shared: false,
      glass: true,
      reduceMotion: false,
    });
  });

  it('turns glass off by default on a shared device', () => {
    expect(from({ 'lumina-shared-device': '1' })).toEqual({
      shared: true,
      glass: false,
      reduceMotion: false,
    });
  });

  it('keeps a choice made on the device', () => {
    expect(
      from({
        'lumina-shared-device': '1',
        'lumina-glass': 'on',
        'lumina-motion': 'reduce',
      })
    ).toEqual({ shared: true, glass: true, reduceMotion: true });
    expect(from({ 'lumina-glass': 'off' }).glass).toBe(false);
  });
});

describe('maskEmail', () => {
  it.each([
    ['ana.ruiz@gmail.com', 'a•••@gmail.com'],
    ['@nobody', '••••'],
    ['plain', '••••'],
  ])('%j → %j', (email, masked) => expect(maskEmail(email)).toBe(masked));
});
