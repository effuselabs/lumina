import { render, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { Toaster } from '../../../components/ui/toaster';

/*
 * The toaster loads a moment after the page (components/providers.tsx), and
 * Sonner's Toaster only hears toasts made after it mounts. A toast made in
 * that moment was lost: in CI the design system's "Appointment cancelled"
 * never appeared, and an undo toast that is never shown never keeps its
 * change either.
 */
describe('Toaster', () => {
  it('shows a toast made before it mounted, once', async () => {
    toast('Saved before the toaster arrived');

    render(<Toaster />);

    expect(
      await screen.findByText('Saved before the toaster arrived')
    ).toBeInTheDocument();
    expect(
      screen.getAllByText('Saved before the toaster arrived')
    ).toHaveLength(1);
  });
});
