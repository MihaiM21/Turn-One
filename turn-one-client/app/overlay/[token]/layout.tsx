import type { Metadata } from "next";

import { FONTS_V2 } from "@/lib/fonts-v2";

export const metadata: Metadata = {
    title: "Turn One Overlay",
    robots: { index: false, follow: false },
};

export default function OverlayLayout({ children }: { children: React.ReactNode }) {
    return (
        <div
            className={process.env.UI_V2_OVERLAYS === "1" ? FONTS_V2 : "min-h-screen w-full text-white"}
            data-ui={process.env.UI_V2_OVERLAYS === "1" ? "v2" : undefined}
            style={{ background: "transparent" }}
        >
            {children}
        </div>
    );
}
