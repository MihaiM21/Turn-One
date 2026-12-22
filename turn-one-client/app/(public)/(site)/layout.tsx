import { MainFooter } from "@/components/footer/main-footer";
import { StickySignupBar } from "@/components/site/sticky-signup-bar";
import { isV2 } from "@/lib/ui-v2";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-pages">
      {children}
      {isV2("site") ? null : (
        <>
          <MainFooter />
          <StickySignupBar />
        </>
      )}
    </div>
  );
}
