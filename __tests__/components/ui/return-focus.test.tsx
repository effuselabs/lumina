import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

/** Opened by state, as a row in a list opens one: no Radix Trigger. */
function Rows({ kind }: { kind: 'sheet' | 'dialog' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button>Before</button>
      <button onClick={() => setOpen(true)}>Haircut</button>
      {kind === 'sheet' ? (
        <BottomSheet open={open} onOpenChange={setOpen}>
          <BottomSheetContent onDragClose={() => setOpen(false)}>
            <BottomSheetTitle>Haircut</BottomSheetTitle>
            <BottomSheetDescription>30 minutes</BottomSheetDescription>
          </BottomSheetContent>
        </BottomSheet>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Haircut</DialogTitle>
            <DialogDescription>30 minutes</DialogDescription>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** A dialog that closes as it opens another, as the palette does. */
function Chain() {
  const [step, setStep] = useState<'none' | 'first' | 'second'>('none');
  return (
    <>
      <button onClick={() => setStep('first')}>Search</button>
      <Dialog open={step === 'first'} onOpenChange={() => setStep('none')}>
        <DialogContent>
          <DialogTitle>Find</DialogTitle>
          <DialogDescription>Anything</DialogDescription>
          <button onClick={() => setStep('second')}>New appointment</button>
        </DialogContent>
      </Dialog>
      <Dialog open={step === 'second'} onOpenChange={() => setStep('none')}>
        <DialogContent>
          <DialogTitle>Book</DialogTitle>
          <DialogDescription>A visit</DialogDescription>
        </DialogContent>
      </Dialog>
    </>
  );
}

const press = (name: string) => {
  const button = screen.getByRole('button', { name });
  button.focus();
  fireEvent.click(button);
};

describe('closing a panel puts focus back where it was', () => {
  it.each(['sheet', 'dialog'] as const)('%s', async kind => {
    render(<Rows kind={kind} />);
    press('Haircut');
    const panel = await screen.findByRole('dialog');
    expect(panel).toContainElement(document.activeElement as HTMLElement);

    fireEvent.keyDown(panel, { key: 'Escape' });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Haircut' })).toHaveFocus()
    );
  });

  it('through a dialog that opened another and went', async () => {
    render(<Chain />);
    press('Search');
    await screen.findByRole('dialog', { name: 'Find' });
    press('New appointment');
    const second = await screen.findByRole('dialog', { name: 'Book' });

    fireEvent.keyDown(second, { key: 'Escape' });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Search' })).toHaveFocus()
    );
  });
});
