/**
 * Something a driver picked, kept in this browser. `get` gives the same object back until the choice changes, so
 * it can feed `useSyncExternalStore`.
 */
export function savedChoice<T>(key: string, parse: (saved: string) => T | null, text: (choice: T) => string = String) {
  /** For when storage is blocked: the choice lasts until the page is closed. */
  let thisVisit: T | null = null;
  let last: { saved: string | null; choice: T | null } = { saved: null, choice: null };
  const listeners = new Set<() => void>();
  return {
    /** Null when they never chose. */
    get(): T | null {
      try {
        const saved = localStorage.getItem(key);
        if (saved !== last.saved) last = { saved, choice: saved === null ? null : parse(saved) };
        return last.choice ?? thisVisit;
      } catch {
        return thisVisit;
      }
    },
    set(choice: T): void {
      try {
        localStorage.setItem(key, text(choice));
        thisVisit = null;
      } catch {
        thisVisit = choice;
      }
      for (const listener of listeners) listener();
    },
    /** Also hears a choice made in another tab. */
    onChange(listener: () => void): () => void {
      listeners.add(listener);
      window.addEventListener("storage", listener);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", listener);
      };
    },
  };
}
