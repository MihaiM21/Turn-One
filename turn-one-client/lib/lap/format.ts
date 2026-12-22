/** `2:04.442` */
export function formatLapTime(ms: number, digits = 3): string {
  const minutes = Math.floor(ms / 60000);
  return `${minutes}:${((ms % 60000) / 1000).toFixed(digits).padStart(digits ? digits + 3 : 2, "0")}`;
}

/** `+1.22`, `−0.09`. A real minus sign, as wide as the plus. */
export function formatSigned(value: number, digits = 2): string {
  const text = Math.abs(value).toFixed(digits);
  const isZero = Number(text) === 0;
  return `${isZero ? "" : value > 0 ? "+" : "−"}${text}`;
}

/** `5 530 m` */
export const formatMetres = (metres: number) => `${groupThousands(metres)} m`;
export const groupThousands = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, " ");

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
export const numberWord = (n: number) => WORDS[n] ?? String(n);
