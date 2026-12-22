import type { ViewName } from "@/lib/rig/views";

/** The picture shown when a page is shared, 1200×630. Drawn by scripts/rig/posters.mjs. */
export interface SocialPicture {
  /** In public/og-images. */
  file: string;
  scene: ViewName;
  title: string;
}

export const SOCIAL: SocialPicture[] = [{ file: "home.jpg", scene: "drive", title: "Find the tenth in every corner" }];

export const HOME_IMAGE = "/og-images/home.jpg";
