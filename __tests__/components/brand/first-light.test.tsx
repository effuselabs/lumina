import { render } from '@testing-library/react';
import { FirstLight } from '@/components/brand/first-light';

/**
 * First Light in the app (docs/visual-language.md, "The mark"; #157).
 */
describe('FirstLight', () => {
  it('fades its horizon at 24px and above', () => {
    const { container } = render(<FirstLight size={32} />);
    const horizon = container.querySelector('rect:not(clipPath rect)')!;
    expect(horizon.getAttribute('fill')).toMatch(/^url\(#.+horizon\)$/);
    expect(horizon.getAttribute('width')).toBe('30');
  });

  it('draws a solid bar below 24px, where the fade goes faint', () => {
    const { container } = render(<FirstLight size={22} />);
    const horizon = container.querySelector('rect')!;
    expect(horizon.getAttribute('fill')).toBe('currentColor');
    expect(horizon.getAttribute('width')).toBe('26');
    expect(container.querySelectorAll('linearGradient')).toHaveLength(1);
  });

  it('is decorative unless it is given a name', () => {
    const { container, getByRole } = render(
      <>
        <FirstLight size={22} />
        <FirstLight size={64} label="Lumina" />
      </>
    );
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(getByRole('img', { name: 'Lumina' })).toBeInTheDocument();
  });

  it('gives each mark on a page its own gradients', () => {
    const { container } = render(
      <>
        <FirstLight size={32} />
        <FirstLight size={32} />
      </>
    );
    const ids = [...container.querySelectorAll('[id]')].map(node => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('rises only when asked, and only where motion is welcome', () => {
    const still = render(<FirstLight size={64} />).container;
    expect(still.querySelector('clipPath')).toBeNull();
    expect(still.innerHTML).not.toMatch(/animate-/);

    const rising = render(<FirstLight size={64} rising />).container;
    expect(rising.querySelector('clipPath')).not.toBeNull();
    const animated = [...rising.querySelectorAll('[class*="animate-"]')];
    expect(animated).toHaveLength(2);
    for (const node of animated) {
      // Every animation is behind motion-safe: reduced motion plays none.
      const classes = node.getAttribute('class')!.split(/\s+/);
      expect(classes.filter(c => c.includes('animate-'))).toEqual(
        classes
          .filter(c => c.includes('animate-'))
          .filter(c => c.startsWith('motion-safe:'))
      );
    }
  });
});
