import { groupThousands } from "@/lib/lap/format";
import type { AdminBetaApplicationList, BetaStatus } from "@/lib/simracing/api";

/** The closed beta is sized at 20 to 50 drivers. */
export const BETA_PLACES = 50;

export type BetaFilter = BetaStatus | "all";
export const BETA_FILTERS: { value: BetaFilter; name: string }[] = [
  { value: "pending", name: "Pending" },
  { value: "accepted", name: "Accepted" },
  { value: "declined", name: "Declined" },
  { value: "all", name: "All" },
];
export const STATUS_WORDS: Record<BetaStatus, string> = { pending: "Pending", accepted: "Accepted", declined: "Declined" };

export const readBetaFilter = (value: string | null): BetaFilter => BETA_FILTERS.find((f) => f.value === value)?.value ?? "pending";

export const betaCount = (list: AdminBetaApplicationList, filter: BetaFilter) => (filter === "all" ? list.pending + list.accepted + list.declined : list[filter]);

export const betaLine = (list: AdminBetaApplicationList) =>
  `${groupThousands(betaCount(list, "all"))} applied, ${groupThousands(list.accepted)} of ${BETA_PLACES} places taken.`;

export const optionLabel = <T extends string>(options: { value: T; label: string }[], value: T) => options.find((o) => o.value === value)?.label ?? value;
