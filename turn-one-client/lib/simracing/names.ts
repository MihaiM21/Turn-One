/** Written in capitals in a car's name, whatever a sim calls it. */
const CAPITALS = /^(gt\d?|gtr|gte|lms|amr|bmw|amg|rs|sro|tcr|lmp\d|lmdh|mx\d|f\d|r\d|m\d|v\d+|ii|iii|gt3r|tt)$/i;

/** `ferrari_488_gt3` as "Ferrari 488 GT3". A name that already reads well stays as it is. */
export function carName(model: string | null | undefined): string {
  const name = model?.trim();
  if (!name) return "";
  if (!name.includes("_")) return name;
  return name
    .split("_")
    .filter(Boolean)
    .map((word) => (CAPITALS.test(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}

/** "AC_PRACTICE" and "Practice" as "Practice". */
export function sessionKind(session: { sessionKind?: string; sessionType?: string }): string {
  const raw = (session.sessionKind || session.sessionType || "").replace(/^AC_/, "").replace(/_/g, " ").trim().toLowerCase();
  return raw && raw !== "unknown" && raw !== "other" ? raw[0].toUpperCase() + raw.slice(1) : "";
}
