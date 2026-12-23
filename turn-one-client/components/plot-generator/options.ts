/** A Select that takes the whole row. */
export const wideSelect = "w-full [&>select]:min-w-0 [&>select]:flex-1"

/** A list with no entry for what is picked would show another one as picked. */
export function withCurrent(options: { value: string; label: string }[], value: string) {
  return options.some((o) => o.value === value) ? options : [{ value, label: options.length ? "Pick one" : "Loading …" }, ...options]
}
