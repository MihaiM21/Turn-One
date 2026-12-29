import Link from "next/link";

import { linkClass } from "@/components/workbench/button";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { count } from "@/lib/admin/laps";
import { totals, type Account } from "@/lib/admin/users";
import { groupThousands } from "@/lib/lap/format";
import { ADMIN_PANEL_PANELS } from "@/lib/workbench/levels";

/** The admin pages the menu keeps quiet. */
const QUIET = [
  { href: "/admin/usage", name: "Usage" },
  { href: "/admin/media", name: "Media" },
  { href: "/admin/notifications", name: "Notifications to drivers" },
  { href: "/admin/predictions", name: "Prediction results" },
  { href: "/admin/trivia", name: "Trivia questions" },
  { href: "/admin/export-graphs", name: "Export graphs" },
];

export function NumbersPanel({ accounts, online }: { accounts: ReturnType<typeof useAnswer<Account[]>>; online: number | undefined }) {
  const all = accounts.data && totals(accounts.data);
  return (
    <Panel title={ADMIN_PANEL_PANELS.numbers} className="flex-1">
      {all ? (
        <>
          <Figures
            className="grid-cols-[repeat(auto-fit,minmax(72px,1fr))] gap-x-2.5 gap-y-1 pb-1 pt-0"
            figures={[
              { name: "Accounts", value: all.accounts },
              { name: "Online", value: online ?? "–" },
              { name: "Active 7d", value: all.active },
              { name: "New 7d", value: all.fresh },
              { name: "Tokens", value: all.tokens },
            ]}
          />
          <p className="px-edge pb-1.5 leading-snug text-ink-mid">
            {count(all.admins, "admin")}, {count(all.creators, "creator")}, {groupThousands(all.pro)} Pro, {groupThousands(all.elite)} Elite, {count(all.coins, "coin")}.
          </p>
        </>
      ) : (
        <PanelNote>{accounts.error ? "The numbers come with the accounts, which didn’t load." : "Loading numbers…"}</PanelNote>
      )}
      <nav aria-label="More admin pages" className="border-t border-panel-line px-edge py-1 leading-snug">
        <ul className="flex flex-wrap gap-x-3.5">
          {QUIET.map((page) => (
            <li key={page.href}>
              <Link href={page.href} className={linkClass}>
                {page.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Panel>
  );
}
