import type { Metadata } from "next";

import { generateSEO } from "@/lib/seo";

import { socialImage } from "./social";

/** Title, description and picture of a v2 public page, for search engines and shared links. */
export const pageMetadata = (url: string, { title, description }: { title: string; description: string }): Metadata =>
  generateSEO({ title, description, url, image: socialImage(url) });
