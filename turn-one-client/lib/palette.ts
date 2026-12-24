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

  panel: "#141414",
  panelRaised: "#1f1f1f",
  panelActive: "#2c2c2c",
  panelLine: "#262626",
  ink: "#f4f4f4",
  inkMid: "#bdbdbd",
  inkDim: "#8f8f8f",
} as const;

export type PaletteColor = keyof typeof PALETTE;

/** `bestText` -> `--best-text` */
export const cssVariable = (name: PaletteColor) => `--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
