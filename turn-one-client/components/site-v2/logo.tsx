/** The T1 mark. Decorative: the link or heading around it carries the name. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 101 80" aria-hidden="true" className={className}>
      <path fill="var(--ink)" d="M0 0h69v18H0zM27 27h19v53H27z" />
      <path fill="#e8112f" d="M73 0h28v80H82V18h-9z" />
    </svg>
  );
}
