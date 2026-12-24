/** The screen before the app knows who is looking. It only shows when that takes a moment. */
export function Waiting() {
  return (
    <p role="status" className="grid min-h-dvh place-items-center bg-panel text-sm font-medium text-ink-dim">
      Loading…
    </p>
  );
}
