import { DataTable, type Column } from "@/components/workbench/data-table";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import type { TelemetryUsageCount, TelemetryUsageSummary } from "@/lib/adminService";
import { groupThousands } from "@/lib/lap/format";
import { ADMIN_USAGE_PANELS } from "@/lib/workbench/levels";

import { LoadProblem } from "../panel/parts";

type Summary = ReturnType<typeof useAnswer<TelemetryUsageSummary>>;

export function NumbersPanel({ summary }: { summary: Summary }) {
  const s = summary.data;
  return (
    <Panel title={ADMIN_USAGE_PANELS.numbers} className="flex-1">
      <LoadProblem error={summary.error} otherwise="The numbers didn’t load." onRetry={summary.reload} />
      {s ? (
        <Figures
          figures={[
            { name: "Tokens", value: s.totalTokensUsed },
            { name: "Requests", value: s.totalRequests },
            { name: "Worked", value: s.successfulRequests },
            { name: "Failed", value: s.failedRequests },
            { name: "Average time", value: `${groupThousands(s.averageDurationMs)} ms` },
          ]}
        />
      ) : summary.error ? null : (
        <PanelNote>Loading numbers…</PanelNote>
      )}
    </Panel>
  );
}

const columns = (name: string, unit: string): Column<TelemetryUsageCount>[] => [
  { title: name, isName: true, cell: (c) => <span className="block max-w-[28ch] truncate">{c.label}</span>, className: "w-full" },
  { title: unit, cell: (c) => groupThousands(c.count) },
];
const PLOTS = columns("Plot", "Requests");
const DRIVERS = columns("Driver", "Tokens");

export function TopPanel({ which, summary }: { which: "plots" | "drivers"; summary: Summary }) {
  const rows = which === "plots" ? summary.data?.topPlotTypes : summary.data?.topUsers;
  return (
    <Panel title={ADMIN_USAGE_PANELS[which]} className="flex-1">
      {!rows ? (
        <PanelNote>{summary.error ? "This comes with the numbers, which didn’t load." : "Loading…"}</PanelNote>
      ) : !rows.length ? (
        <PanelNote>Nothing in this period.</PanelNote>
      ) : (
        <DataTable columns={which === "plots" ? PLOTS : DRIVERS} rows={rows} rowKey={(c) => c.label} />
      )}
    </Panel>
  );
}
