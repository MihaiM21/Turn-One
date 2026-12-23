/** Turn One closes for a few minutes while a backup is restored: every answer is then a 503 that says so. */

let isClosed = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === isClosed) return;
  isClosed = next;
  listeners.forEach((listener) => listener());
}

/** Told about every answer. True when this one says Turn One is closed; any other 503 changes nothing. */
export function noticeAnswer(status: number, body?: unknown): boolean {
  const says = status === 503 && (body as { code?: unknown } | null | undefined)?.code === "maintenance";
  if (says) set(true);
  else if (status < 400) set(false);
  return says;
}

export class ClosedError extends Error {}

export const isClosedNow = () => isClosed;
export const onClosedChange = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
