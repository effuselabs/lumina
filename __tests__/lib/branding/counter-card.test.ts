/**
 * @jest-environment node
 */
import { bookingQrSvg } from '@/lib/branding/counter-card';

describe('bookingQrSvg', () => {
  it('draws the link as a square SVG in the colours asked for, filling its box', async () => {
    const svg = await bookingQrSvg('https://uselumina.app/book/clsalon', {
      ink: '#111A1D',
      paper: '#FFFFFF',
    });
    expect(svg).toMatch(/^<svg width="100%" height="100%" role="img"/);
    expect(svg).toMatch(/viewBox="0 0 (\d+) \1"/);
    expect(svg.toLowerCase()).toContain('stroke="#111a1d"');
    expect(svg.toLowerCase()).toContain('fill="#ffffff"');
  });

  it('draws a longer link with more modules, not a smaller one', async () => {
    const side = async (url: string) =>
      Number(
        (await bookingQrSvg(url, { ink: '#000000', paper: '#FFFFFF' })).match(
          /viewBox="0 0 (\d+)/
        )?.[1]
      );
    expect(
      await side(`https://uselumina.app/book/${'x'.repeat(80)}`)
    ).toBeGreaterThan(await side('https://a.b/c'));
  });
});
