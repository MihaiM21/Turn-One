/** What everything in the bar at the top is made of. The values are in app/globals.css. */

/** Something you press. */
export const barKey =
  "bg-[image:var(--bar-key)] shadow-[var(--bar-key-shadow)] hover:bg-[image:var(--bar-key-hover)] active:bg-[image:var(--bar-key-pressed)] active:shadow-[var(--bar-key-shadow-pressed)] data-[state=open]:bg-[image:var(--bar-key-pressed)] data-[state=open]:shadow-[var(--bar-key-shadow-pressed)]";

/** Something set into the bar. The chosen one of the levels stands on a plate in it. */
export const barWell =
  "bg-[var(--bar-well)] shadow-[var(--bar-well-shadow)] ring-0 hover:bg-[var(--bar-well-hover)] *:aria-pressed:shadow-[var(--bar-plate-shadow)] max-[85rem]:[&>button]:px-2.5";

/** The name of where you are. */
export const barTitle = "font-[family-name:var(--font-barlow-condensed)] text-[22px] font-bold leading-none text-ink stage:text-[27px]";

/**
 * A box as high as the bar, so that what marks it can stand on the bottom line. Its contents keep the middle line
 * of everything else, which from `stage` up is above the scale.
 */
export const barCell = "flex h-[var(--bar)] items-center stage:-mb-2 stage:pb-2";

/** The cursor on the scale: where you are. It hides the ticks under it. */
export const barMark =
  "relative after:absolute after:inset-x-0 after:bottom-px after:h-2 after:bg-[linear-gradient(to_top,var(--crimson)_3px,var(--bar-foot)_3px)]";

/** The same, for a head that leaves the bar on a phone. */
export const barMarkWide =
  "stage:relative stage:after:absolute stage:after:inset-x-0 stage:after:bottom-px stage:after:h-2 stage:after:bg-[linear-gradient(to_top,var(--crimson)_3px,var(--bar-foot)_3px)]";

/** An upright line between two groups. */
export const barRule = "h-6 w-px flex-none bg-[var(--bar-rule)]";
