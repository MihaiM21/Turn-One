import type { Metadata } from "next";

import { ProductPage } from "@/components/site-v2/pages/product";
import { PRODUCT } from "@/lib/site/product";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = pageMetadata("/features", PRODUCT.meta);

export default function Page() {
  return <ProductPage />;
}
