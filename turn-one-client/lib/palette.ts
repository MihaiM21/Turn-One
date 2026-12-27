/**
 * The v2 colours by value, for canvas, WebGL and SVG attributes, which can't read CSS variables.
 * Each one has a twin in `app/globals.css`; `lib/__tests__/palette.test.ts` fails when they differ.
 *
 * Colour belongs to the data. Controls and panels stay neutral, and crimson is only the main action.
 */
export const PALETTE = {
  /** Phosphor cream: headings and drawings on the public site. */
  bone: "#ede8de",
  /** The main action, and the point being made. Never a data colour. */
  crimson: "#d40924",

  /** Time lost against the reference. */
  lost: "#ff5263",
  /** Time gained against the reference. */
  gained: "#00e436",
  /** The best lap, as a line or a fill. */
  best: "#b24bf3",
  /** The best lap as text: `best` is too dark to read at small sizes. */
  bestText: "#c98aff",
  /** Braking. */
  brake: "#ffc61a",

  panel: "#131211",
  panelRaised: "#201f1e",
  panelActive: "#2d2b2a",
  panelLine: "#262524",
  ink: "#f5f4f2",
  inkMid: "#c5c2bf",
  inkDim: "#a09d9a",
} as const;

export type PaletteColor = keyof typeof PALETTE;

/** `bestText` -> `--best-text` */
export const cssVariable = (name: PaletteColor) => `--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
