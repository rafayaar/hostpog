import { useSyncExternalStore } from 'react';

export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Matches Tailwind's `lg`: the sidebar is visible and pages use their side-by-side layouts. */
export const useWide = () => useMedia('(min-width: 1024px)');
/** Matches Tailwind's `xl`: room for the inbox list, the chat and the visitor panel together. */
export const useExtraWide = () => useMedia('(min-width: 1280px)');
/** Phones and tablets, where Enter should add a line and focusing a field opens the keyboard. */
export const useTouch = () => useMedia('(pointer: coarse)');
