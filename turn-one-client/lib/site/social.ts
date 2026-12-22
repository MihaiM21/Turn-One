import type { SceneName } from "@/lib/rig/timeline";

import { ARCHIVE } from "./archive";
import { COMPANY, CONTACT } from "./company";
import { HERO } from "./home";
import { LINK } from "./link";
import { PRICING } from "./pricing";
import { PRODUCT } from "./product";

/** The picture shown when a page is shared, 1200×630. Drawn by scripts/rig/posters.mjs. */
export interface SocialPicture {
  page: string;
  /** In public/og-images. */
  file: string;
  scene: SceneName;
  /** What the board says, for scenes that are one. */
  text?: string;
  title: string;
}

export const SOCIAL: SocialPicture[] = [
  { page: "/", file: "home.jpg", scene: "drive", title: HERO.title },
  { page: "/features", file: "product.jpg", scene: "wall", title: PRODUCT.title },
  { page: "/download", file: "link.jpg", scene: "hands", title: LINK.title },
  { page: "/pricing", file: "pricing.jpg", scene: "price", text: "$0", title: PRICING.title },
  { page: "/company", file: "company.jpg", scene: "engine", title: COMPANY.title },
  { page: "/contact", file: "contact.jpg", scene: "plan", title: CONTACT.title },
  { page: "/f1", file: "archive.jpg", scene: "year", text: "F1", title: ARCHIVE.title },
];

export function socialImage(page: string): string {
  const picture = SOCIAL.find((s) => s.page === page);
  if (!picture) throw new Error(`no social picture for ${page}`);
  return `/og-images/${picture.file}`;
}
