import Link from 'next/link';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { User } from 'lucide-react';
import { Button, SUCCESS_HOLD_MS } from '../../../components/ui/button';

describe('Button Component', () => {
  it('renders with default variant and size', () => {
    render(<Button>Click me</Button>);
    const button = screen.getByRole('button', { name: /click me/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass('h-10', 'px-4', 'text-sm');
  });

  it('renders all variants correctly', () => {
    const variants = [
      'primary',
      'secondary',
      'outline',
      'ghost',
      'destructive',
      'link',
    ] as const;

    variants.forEach(variant => {
      const { unmount } = render(
        <Button variant={variant}>{variant} button</Button>
      );
      const button = screen.getByRole('button', {
        name: new RegExp(`${variant} button`, 'i'),
      });
      expect(button).toBeInTheDocument();
      unmount();
    });
  });

  it('renders all sizes correctly', () => {
    const sizes = ['sm', 'default', 'lg', 'xl', 'icon'] as const;

    sizes.forEach(size => {
      const { unmount } = render(<Button size={size}>{size} button</Button>);
      const button = screen.getByRole('button', {
        name: new RegExp(`${size} button`, 'i'),
      });
      expect(button).toBeInTheDocument();

      if (size === 'sm') expect(button).toHaveClass('h-8');
      if (size === 'default') expect(button).toHaveClass('h-10');
      if (size === 'lg') expect(button).toHaveClass('h-12');
      if (size === 'xl') expect(button).toHaveClass('h-14');
      if (size === 'icon') expect(button).toHaveClass('h-10', 'w-10');

      unmount();
    });
  });

  it('shows loading state correctly', () => {
    render(<Button loading>Loading button</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('data-state', 'loading');
    // The label stays in the layout, hidden, so the width holds (#156).
    expect(screen.getByText('Loading button')).toHaveClass('opacity-0');
    expect(
      screen.getByText('Loading', { selector: '.sr-only' })
    ).toBeInTheDocument();
  });

  it('renders with icon correctly', () => {
    render(<Button icon={<User data-testid="user-icon" />}>With Icon</Button>);
    expect(screen.getByTestId('user-icon')).toBeInTheDocument();
    expect(screen.getByText('With Icon')).toBeInTheDocument();
  });

  it('handles disabled state correctly', () => {
    render(<Button disabled>Disabled button</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });

  it('handles click events', () => {
    const handleClick = jest.fn();
    render(<Button onClick={handleClick}>Clickable</Button>);

    const button = screen.getByRole('button');
    fireEvent.click(button);

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('does not trigger click when loading', () => {
    const handleClick = jest.fn();
    render(
      <Button loading onClick={handleClick}>
        Loading
      </Button>
    );

    const button = screen.getByRole('button');
    fireEvent.click(button);

    expect(handleClick).not.toHaveBeenCalled();
  });

  it('applies custom className correctly', () => {
    render(<Button className="custom-class">Custom</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveClass('custom-class');
  });

  it('forwards ref correctly', () => {
    const ref = jest.fn();
    render(<Button ref={ref}>Ref button</Button>);
    expect(ref).toHaveBeenCalled();
  });

  it('supports asChild prop with Slot', () => {
    render(
      <Button asChild>
        <a href="/test">Link button</a>
      </Button>
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/test');
    expect(link).toHaveTextContent('Link button');
  });

  describe('asChild (#97)', () => {
    it('styles its child link as the button', () => {
      render(
        <Button asChild variant="outline">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      );

      const link = screen.getByRole('link', { name: 'Back to dashboard' });
      expect(link).toHaveAttribute('href', '/dashboard');
      expect(link).toHaveClass('inline-flex', 'border', 'border-line-strong');
      expect(link).toHaveAttribute('data-variant', 'outline');
    });

    it('keeps its icon, inside the link', () => {
      render(
        <Button asChild icon={<User data-testid="icon" />}>
          <Link href="/appointments/new">New Appointment</Link>
        </Button>
      );

      const link = screen.getByRole('link', { name: 'New Appointment' });
      expect(link).toContainElement(screen.getByTestId('icon'));
      expect(link).toHaveClass('inline-flex');
    });
  });

  it('calls the latest onClick after a re-render', () => {
    // The memoised Button compared everything but its handlers, so a parent
    // re-rendering with a new onClick kept calling the first one (#156).
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = render(<Button onClick={first}>Save</Button>);
    rerender(<Button onClick={second}>Save</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('is a plain button unless told otherwise, so it never submits a form', () => {
    render(<Button>Plain</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
    render(<Button type="submit">Send</Button>);
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute(
      'type',
      'submit'
    );
  });

  describe('success (#156)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('draws a check, announces it, then gives the label back', () => {
      const { rerender } = render(<Button>Save</Button>);
      rerender(<Button success>Save</Button>);
      const button = screen.getByRole('button', { name: /save/i });
      expect(button).toHaveAttribute('data-state', 'success');
      expect(screen.getByRole('status')).toHaveTextContent('Done');

      act(() => {
        jest.advanceTimersByTime(SUCCESS_HOLD_MS);
      });
      expect(button).not.toHaveAttribute('data-state');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByText('Save')).not.toHaveClass('opacity-0');
    });
  });
});
