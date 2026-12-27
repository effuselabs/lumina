/** Where focus was when each open dialog opened, nearest first. */
const openers = new WeakMap<EventTarget, Element[]>();

interface FocusHandlers {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/**
 * Puts keyboard focus back where it was when a dialog or sheet closes.
 *
 * Radix does this only for a dialog opened by its own Trigger. Most of ours
 * are opened by state instead (a row in a list, a block on the calendar), and
 * then Radix cancels the browser's focus and has nowhere to send it, so the
 * next Tab started from the top of the page.
 *
 * Spread over a Radix `Content`, after its props.
 */
export function returnFocus(props: FocusHandlers): Required<FocusHandlers> {
  return {
    onOpenAutoFocus: event => {
      // Radix asks before it moves focus, so this is still the opener.
      const opener = document.activeElement;
      if (event.currentTarget && opener) {
        openers.set(event.currentTarget, [opener]);
      }
      props.onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: event => {
      props.onCloseAutoFocus?.(event);
      if (event.defaultPrevented || !event.currentTarget) return;
      const from = openers.get(event.currentTarget) ?? [];
      const target = from.find(
        element => element.isConnected && element !== document.body
      );
      if (!(target instanceof HTMLElement)) return;
      event.preventDefault();

      // The palette opens the booking sheet as it goes. The sheet keeps
      // focus, and takes over the way back.
      const open = Array.from(
        document.querySelectorAll('[role="dialog"][data-state="open"]')
      ).at(-1);
      if (open && !open.contains(target)) {
        openers.set(open, [...(openers.get(open) ?? []), target]);
        return;
      }
      target.focus();
    },
  };
}
