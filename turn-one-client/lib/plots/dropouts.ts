/**
 * A sensor that says exactly zero for a moment, between readings far from it, was silent: the track is not 28 °C, 0 °C
 * and 28 °C in three minutes. Those readings are left empty.
 */
export function withoutDropouts<T extends object, K extends keyof T>(rows: readonly T[], ...keys: K[]): (Omit<T, K> & Record<K, T[K] | null>)[] {
  const isZero = (key: K) => rows.filter((r) => r[key] === 0).length;
  // A key that is often zero may well be zero.
  const suspect = keys.filter((key) => isZero(key) > 0 && isZero(key) < rows.length * 0.1 && rows.every((r) => r[key] === 0 || Math.abs(Number(r[key])) > 5));
  return rows.map((row) => Object.assign({}, row, Object.fromEntries(suspect.filter((key) => row[key] === 0).map((key) => [key, null]))) as Omit<T, K> & Record<K, T[K] | null>);
}
