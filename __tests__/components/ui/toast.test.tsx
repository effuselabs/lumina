import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { toast } from 'sonner';
import { toastUndo } from '../../../components/ui/toast';

jest.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign(jest.fn(), { custom: jest.fn(), dismiss: jest.fn() }),
}));

type Options = { onAutoClose: () => void; onDismiss: () => void };
const custom = toast.custom as unknown as jest.Mock<
  string,
  [(id: string) => ReactElement, Options]
>;

/** Show an undo toast and hand back its rendered body and its callbacks. */
function show(onUndo = jest.fn(), onKeep = jest.fn()) {
  custom.mockReturnValueOnce('t1');
  toastUndo({ message: 'Appointment cancelled', onUndo, onKeep });
  const [render_, options] = custom.mock.calls.at(-1)!;
  render(render_('t1'));
  return { onUndo, onKeep, options };
}

describe('toastUndo', () => {
  beforeEach(() => jest.clearAllMocks());

  it('says what happened and offers Undo', () => {
    show();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Appointment cancelled'
    );
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('undoes once, dismisses, and never keeps after', () => {
    const { onUndo, onKeep, options } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(toast.dismiss).toHaveBeenCalledWith('t1');

    // Sonner reports the dismissal it was just asked for.
    act(() => options.onDismiss());
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onKeep).not.toHaveBeenCalled();
  });

  it('keeps the change once the window passes', () => {
    const { onUndo, onKeep, options } = show();
    act(() => options.onAutoClose());
    expect(onKeep).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).not.toHaveBeenCalled();
  });

  it('keeps the change when the toast is swiped away', () => {
    const { onKeep, options } = show();
    act(() => options.onDismiss());
    expect(onKeep).toHaveBeenCalledTimes(1);
  });
});
