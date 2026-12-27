"use client";

import { useState } from "react";

import { buttonClass, linkClass, mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { optionLabel, STATUS_WORDS } from "@/lib/admin/beta";
import { problemText } from "@/lib/admin/laps";
import { day } from "@/lib/admin/words";
import { BETA_INPUTS, BETA_PLATFORMS, BETA_SIMS, setBetaApplicationStatus, type AdminBetaApplication, type BetaStatus } from "@/lib/simracing/api";
import { ADMIN_BETA_PANELS } from "@/lib/workbench/levels";

import { Facts, OutcomeLine, useShowOnPhone } from "../panel/parts";

interface ApplicationPanelProps {
  id: string | null;
  application: AdminBetaApplication | undefined;
  isListed: boolean;
  /** What the last decision did. */
  said: string | null;
  onDecided: (said: string) => void;
}

export function ApplicationPanel({ id, application, isListed, said, onDecided }: ApplicationPanelProps) {
  const top = useShowOnPhone(id, isListed);
  const [isWorking, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function decide(app: AdminBetaApplication, status: BetaStatus) {
    setWorking(true);
    setProblem(null);
    try {
      await setBetaApplicationStatus(app.id, status);
      onDecided(`${app.username} is now ${STATUS_WORDS[status].toLowerCase()}.`);
    } catch (error) {
      setProblem(problemText(error, "The status didn’t change. Try again."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <Panel title={ADMIN_BETA_PANELS.application} className="flex-1">
      <div ref={top} className="scroll-mt-24">
        {!id ? (
          <PanelNote>Pick an application to read it and decide.</PanelNote>
        ) : !application ? (
          <PanelNote>{isListed ? "There is no application here." : "Loading the application…"}</PanelNote>
        ) : (
          <div className="px-edge pb-3">
            <p className="text-[1.15em] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{application.username}</p>
            <p className="leading-snug [overflow-wrap:anywhere]">
              <a href={`mailto:${application.email}`} className={linkClass}>
                {application.email}
              </a>
            </p>
            <Facts
              className="mt-2.5 border-t border-panel-line pt-1.5"
              facts={[
                ["Status", STATUS_WORDS[application.status]],
                ["Applied", day(application.createdAt)],
                ["Sims", application.sims.map((s) => optionLabel(BETA_SIMS, s)).join(", ")],
                ["Platform", optionLabel(BETA_PLATFORMS, application.platform)],
                ["Input", optionLabel(BETA_INPUTS, application.input)],
              ]}
            />
            <p className="mt-2.5 whitespace-pre-wrap border-t border-panel-line pt-2 leading-snug text-ink-mid [overflow-wrap:anywhere]">{application.note || "No note."}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {application.status !== "accepted" ? (
                <button type="button" disabled={isWorking} onClick={() => void decide(application, "accepted")} className={mainButtonClass}>
                  Accept
                </button>
              ) : null}
              {application.status !== "declined" ? (
                <button type="button" disabled={isWorking} onClick={() => void decide(application, "declined")} className={buttonClass}>
                  Decline
                </button>
              ) : null}
              {application.status !== "pending" ? (
                <button type="button" disabled={isWorking} onClick={() => void decide(application, "pending")} className={buttonClass}>
                  Move back to pending
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
      <OutcomeLine outcome={problem ? { text: problem, isProblem: true } : said ? { text: said } : null} />
    </Panel>
  );
}
