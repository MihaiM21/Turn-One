const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/**
 * How well something answers a search, from 0 (not at all) to 1. Every word typed has to be in its title or
 * among its other words, in any order; titles count for more, and the beginning of a word for more than its middle.
 */
export function searchScore(query: string, title: string, others = ""): number {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const name = plain(title);
  const rest = plain(others);
  if (name.startsWith(words.join(" "))) return 1;
  let sum = 0;
  for (const word of words) {
    const score = scoreIn(name, word) || scoreIn(rest, word) * 0.5;
    if (!score) return 0;
    sum += score;
  }
  return (sum / words.length) * 0.9;
}

const scoreIn = (text: string, word: string): number => {
  const at = text.indexOf(word);
  if (at < 0) return 0;
  return at === 0 || text.includes(` ${word}`) ? 1 : 0.5;
};
