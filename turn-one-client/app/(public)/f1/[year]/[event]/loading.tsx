// Shown inside the F1 layout (nav and footer stay put) while a page renders.
// The first visit to a session can take several seconds: the F1 API computes
// its data the first time it is asked.
export default function F1Loading() {
  return (
    <div className="gutter min-h-[70svh] bg-background pt-10" role="status" aria-live="polite">
      <p className="text-[#cfcfcf]">Loading session data… the first load of a session can take a few seconds.</p>
    </div>
  )
}
