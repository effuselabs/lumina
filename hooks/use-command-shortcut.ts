import { useEffect } from 'react';

/**
 * Opens on ⌘K, or Ctrl+K off a Mac, from anywhere on the page. Apart from
 * the palette itself, so the shell can listen without loading it.
 */
export function useCommandShortcut(onToggle: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === 'k' &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();
        onToggle();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onToggle]);
}
