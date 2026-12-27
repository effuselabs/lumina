import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { toast } from 'sonner';
import { toastUndo } from '../../../components/ui/toast';

jest.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign(jest.fn(), { custom: jest.fn(), dismiss: jest.fn() }),
}));

const custom = toast.custom as unknown as jest.Mock<
  string,
  [(id: string) => ReactElement]
>;

/** Show an undo toast and hand back its callback. */
function show(onUndo = jest.fn()) {
  custom.mockReturnValueOnce('t1');
  toastUndo({ message: 'Appointment cancelled', onUndo });
  const [render_] = custom.mock.calls.at(-1)!;
  render(render_('t1'));
  return { onUndo };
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

  it('undoes once, and dismisses', () => {
    const { onUndo } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(toast.dismiss).toHaveBeenCalledWith('t1');

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
