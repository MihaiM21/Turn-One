"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import type { useAnswer } from "@/hooks/use-answer";
import { useIsWide } from "@/hooks/use-is-wide";
import type { TelemetryUsagePoint } from "@/lib/adminService";
import { bucketLabel, RANGES, type Range } from "@/lib/admin/usage";
import type { Account } from "@/lib/admin/users";
import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";
import { ADMIN_USAGE_PANELS } from "@/lib/workbench/levels";

import { LoadProblem } from "../panel/parts";

interface DaysPanelProps {
  series: ReturnType<typeof useAnswer<TelemetryUsagePoint[]>>;
  range: Range;
  userId: string | null;
  users: Account[];
  write: (changes: Record<string, string | null>) => void;
}

const AXIS = { stroke: "var(--ink-dim)", fontSize: 12, tickLine: false } as const;
const TITLES: Record<Range["bucket"], string> = { day: ADMIN_USAGE_PANELS.days, week: "Tokens used each week", month: "Tokens used each month" };

export function DaysPanel({ series, range, userId, users, write }: DaysPanelProps) {
  const isWide = useIsWide();
  const points = series.data?.map((p) => ({ label: bucketLabel(p.periodStart, range.bucket), tokens: p.tokensUsed }));
  const drivers = [...users].sort((a, b) => a.username.localeCompare(b.username)).map((u) => ({ value: u.id, label: u.username }));
  // Changing what is counted starts the list of requests again.
  const controls = (
    <>
      <Select label="Period" hideLabel compact value={range.value} options={[...RANGES]} onChange={(next) => write({ range: next === "30d" ? null : next, page: null })} />
      <Select label="Driver" hideLabel compact value={userId ?? ""} options={[{ value: "", label: "All drivers" }, ...drivers]} onChange={(user) => write({ user, page: null })} />
    </>
  );
  return (
    <Panel title={TITLES[range.bucket]} drawing className="flex-1" tools={isWide ? controls : undefined}>
      <div className="absolute inset-0 flex flex-col">
        {isWide ? null : <div className="flex flex-wrap gap-1.5 px-edge pb-2">{controls}</div>}
        <LoadProblem error={series.error} otherwise="The usage didn’t load." onRetry={series.reload} />
        {!points ? (
          series.error ? null : <PanelNote>Loading usage…</PanelNote>
        ) : !points.length ? (
          <PanelNote>No tokens were used in this period.</PanelNote>
        ) : (
          <figure aria-label={`Tokens used, ${range.label.toLowerCase()}`} className={cn("min-h-0 flex-1 font-figures", series.isStale && "opacity-50")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={points} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--panel-line)" />
                <XAxis dataKey="label" {...AXIS} />
                <YAxis {...AXIS} allowDecimals={false} tickFormatter={groupThousands} />
                <Tooltip
                  cursor={{ fill: "var(--panel-raised)" }}
                  contentStyle={{ background: "var(--panel-raised)", border: "none", borderRadius: 3, color: "var(--ink)" }}
                  itemStyle={{ color: "var(--ink)" }}
                  labelStyle={{ color: "var(--ink-mid)" }}
                />
                <Bar dataKey="tokens" name="Tokens" fill="var(--ink)" maxBarSize={36} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </figure>
        )}
      </div>
    </Panel>
  );
}
