"use client";

import type { ReactNode } from "react";

import { AdvancedSettingsPanel } from "@/components/plot-generator/advanced-settings-panel";
import { DriverSelectionPanel } from "@/components/plot-generator/driver-selection-panel";
import { PlotOptionsPanel } from "@/components/plot-generator/plot-options-panel";
import { RaceSessionPanel } from "@/components/plot-generator/race-session-panel";
import type { useGeneratorCore } from "@/components/plot-generator/use-generator-core";
import { Panel } from "@/components/workbench/panel";
import { GENERATOR_PANELS } from "@/lib/workbench/levels";

import type { PlotSetup } from "./use-plot-setup";

interface SetupPanelProps {
  core: ReturnType<typeof useGeneratorCore>;
  setup: PlotSetup;
  years: string[];
  grid: string[];
  filterToFinished?: boolean;
  /** Under the race: what is wrong with picking it, or what just happened. */
  note?: ReactNode;
  advancedNote?: string;
  advanced?: ReactNode;
  /** After the advanced settings. */
  children?: ReactNode;
  /** Stays in sight at the bottom: the button, and what it costs. */
  foot: ReactNode;
}

/** The race, the drivers and the options of the picked plot. */
export function SetupPanel({ core, setup, years, grid, filterToFinished, note, advancedNote, advanced, children, foot }: SetupPanelProps) {
  const { plot } = setup;
  return (
    <Panel title={GENERATOR_PANELS.setup} className="flex-1">
      <div className="flex min-h-full flex-col [&_:is(button,input,select)]:scroll-mb-32">
        <RaceSessionPanel
          years={years}
          selectedYear={core.selectedYear}
          onYearChange={core.setSelectedYear}
          events={core.availableEvents}
          selectedEventName={core.selectedEventName}
          onEventChange={core.setSelectedEventName}
          sessions={core.availableSessions}
          selectedSession={core.selectedSession}
          onSessionChange={core.setSelectedSession}
          scope={plot.scope ?? "session"}
          filterToFinished={filterToFinished}
          onRefresh={core.handleRefreshSessions}
          isRefreshing={core.isRefreshingSessions}
          onUseLatestRace={core.useLatestRace}
          isResolvingLatestRace={core.isResolvingLatestRace}
        />
        {note}
        <DriverSelectionPanel
          requirement={plot.driverRequirement}
          allDrivers={grid}
          driver1={setup.driver1}
          driver2={setup.driver2}
          multiDrivers={setup.multiDrivers}
          onDriver1Change={setup.setDriver1}
          onDriver2Change={setup.setDriver2}
          onMultiDriversChange={setup.setMultiDrivers}
        />
        <PlotOptionsPanel options={plot.options ?? []} values={setup.options} onChange={setup.setOption} />
        <AdvancedSettingsPanel
          open={setup.isAdvancedOpen}
          onOpenChange={setup.setAdvancedOpen}
          settings={setup.chartSettings}
          onChange={setup.changeChart}
          appearanceFootnote={advancedNote}
        >
          {advanced}
        </AdvancedSettingsPanel>
        {children}
        <div className="sticky bottom-0 mt-auto border-t border-panel-line bg-background px-edge py-2.5">{foot}</div>
      </div>
    </Panel>
  );
}

/** A line in the setup panel about what just happened. */
export function Line({ isProblem = false, children }: { isProblem?: boolean; children: ReactNode }) {
  return (
    <p role={isProblem ? "alert" : "status"} className={`max-w-[46ch] text-pretty px-edge pb-2.5 leading-snug ${isProblem ? "text-lost" : "text-ink-mid"}`}>
      {children}
    </p>
  );
}
