/** Panels side by side (`row`) or on top of each other (`column`), with the share each one takes. */
export type Layout<Id extends string = string> = Id | Split<Id>;

export interface Split<Id extends string = string> {
  split: "row" | "column";
  parts: Part<Id>[];
}

export interface Part<Id extends string = string> {
  share: number;
  layout: Layout<Id>;
}

export const isPanel = <Id extends string>(layout: Layout<Id>): layout is Id => typeof layout === "string";

/** Every panel of a layout, in reading order. */
export const panelsOf = <Id extends string>(layout: Layout<Id>): Id[] =>
  isPanel(layout) ? [layout] : layout.parts.flatMap((part) => panelsOf(part.layout));

/** Takes a panel away; its neighbours share the room. Null when nothing is left. */
export function without<Id extends string>(layout: Layout<Id>, id: Id): Layout<Id> | null {
  if (isPanel(layout)) return layout === id ? null : layout;
  const parts = layout.parts.flatMap((part) => {
    const rest = without(part.layout, id);
    return rest === null ? [] : [{ ...part, layout: rest }];
  });
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0].layout : { ...layout, parts };
}

/** Adds a panel at the bottom of the last column, or in a new column when there is none. */
export function withPanel<Id extends string>(layout: Layout<Id>, id: Id): Layout<Id> {
  if (panelsOf(layout).includes(id)) return layout;
  if (isPanel(layout)) {
    return { split: "row", parts: [{ share: 0.6, layout }, { share: 0.4, layout: id }] };
  }
  if (layout.split === "column") return { ...layout, parts: withLast(layout.parts, id) };
  const last = layout.parts[layout.parts.length - 1];
  const column: Layout<Id> = isPanel(last.layout)
    ? { split: "column", parts: [{ share: 0.6, layout: last.layout }, { share: 0.4, layout: id }] }
    : withPanel(last.layout, id);
  return { ...layout, parts: [...layout.parts.slice(0, -1), { ...last, layout: column }] };
}

/** The new one gets an even share, taken from all the others. */
function withLast<Id extends string>(parts: Part<Id>[], id: Id): Part<Id>[] {
  const share = 1 / (parts.length + 1);
  const total = parts.reduce((sum, part) => sum + part.share, 0);
  return [...parts.map((part) => ({ ...part, share: (part.share / total) * (1 - share) })), { share, layout: id }];
}

/** Puts new shares on the split at `path`, the index of the part to take at every step down. */
export function resized<Id extends string>(layout: Layout<Id>, path: number[], shares: number[]): Layout<Id> {
  if (isPanel(layout)) return layout;
  const [next, ...rest] = path;
  return {
    ...layout,
    parts: layout.parts.map((part, i) => {
      if (next === undefined) return { ...part, share: shares[i] ?? part.share };
      return i === next ? { ...part, layout: resized(part.layout, rest, shares) } : part;
    }),
  };
}

/** Reads a layout that was kept in the browser. Null when it isn't one, or names a panel we no longer have. */
export function parseLayout<Id extends string>(value: unknown, known: readonly Id[]): Layout<Id> | null {
  const seen = new Set<string>();
  const read = (node: unknown, depth: number): Layout<Id> | null => {
    if (typeof node === "string") {
      const id = known.find((k) => k === node);
      if (!id || seen.has(id)) return null;
      seen.add(id);
      return id;
    }
    if (depth > 6 || typeof node !== "object" || node === null) return null;
    const { split, parts } = node as { split?: unknown; parts?: unknown };
    if ((split !== "row" && split !== "column") || !Array.isArray(parts) || parts.length < 2) return null;
    const pieces = parts.map((part: { share?: unknown; layout?: unknown } | null) => {
      const layout = read(part?.layout, depth + 1);
      const share = part?.share;
      return layout !== null && typeof share === "number" && share > 0 && share <= 1 ? { share, layout } : null;
    });
    return pieces.every((part) => part !== null) ? { split, parts: pieces } : null;
  };
  return read(value, 0);
}
