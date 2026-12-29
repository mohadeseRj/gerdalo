import { useRef } from 'react';

/**
 * The id of the next press of a button (F-329). Repeats of a press send the same id, so the server
 * counts them once; `done` starts the next press.
 */
export function usePress() {
  const id = useRef('');
  return {
    id: () => (id.current ||= crypto.randomUUID()),
    done: () => { id.current = ''; },
  };
}
