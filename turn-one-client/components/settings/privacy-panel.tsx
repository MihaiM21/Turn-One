"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useShell } from "@/components/shell/shell-context";
import { buttonClass, linkClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Setting, Switch } from "@/components/workbench/setting";
import { openConsentSettings, useConsent } from "@/hooks/use-consent";
import { setVisibility } from "@/lib/simracing/api";
import { getAiConsent, setAiConsent, type AiConsent, type LeaderboardVisibility } from "@/lib/simracing/leaderboards";
import { SETTINGS_PANELS } from "@/lib/workbench/levels";

import { ShownAsSelect, useShownAs } from "./shown-as";

const ON_THE_BOARDS: Record<LeaderboardVisibility, string> = {
  public: "Everyone sees your name, your best laps and your page.",
  anonymous: "Your laps count, under a name that isn’t yours. Your page is only for you.",
  hidden: "Nobody else sees you. You still see where you would be.",
};

/** Who sees your name, and who can open your sessions. */
export function WhoSees() {
  const { sessions } = useShell();
  const shownAs = useShownAs();
  const [isBusy, setBusy] = useState(false);
  const open = sessions.all?.filter((s) => s.visibility === 1) ?? [];

  async function closeAll() {
    setBusy(true);
    const answers = await Promise.allSettled(open.map((s) => setVisibility(s.id, 0)));
    const failed = answers.filter((a) => a.status === "rejected").length;
    sessions.reload();
    setBusy(false);
    if (failed) toast.error(`${failed} of them didn’t change. Try again.`);
    else toast.success("Only you can open your sessions now.");
  }

  return (
    <>
      <Setting name="On the leaderboards" text={shownAs.mode ? ON_THE_BOARDS[shownAs.mode] : "Checking…"}>
        <ShownAsSelect choice={shownAs} hideLabel />
      </Setting>
      <Setting
        name="Your sessions"
        text={
          sessions.all === null
            ? "Checking…"
            : open.length
              ? `Drivers on Pro can open ${open.length} of your ${sessions.all?.length} sessions.`
              : "Only you can open them. To share one with drivers on Pro, use the menu on its page."
        }
      >
        {open.length ? (
          <button type="button" disabled={isBusy} onClick={() => void closeAll()} className={buttonClass}>
            Keep them all to myself
          </button>
        ) : null}
      </Setting>
    </>
  );
}

export function PrivacyPanel() {
  const { status } = useConsent();
  return (
    <Panel title={SETTINGS_PANELS.privacy} className="flex-1">
      <WhoSees />
      <Training />
      <Setting
        name="Counting your visits"
        text={
          <>
            {status === "granted" ? "On: Google Analytics tells us which pages help." : "Off."}{" "}
            <Link href="/cookies" className={linkClass}>
              What it keeps
            </Link>
          </>
        }
      >
        <button type="button" onClick={openConsentSettings} className={buttonClass}>
          Change
        </button>
      </Setting>
    </Panel>
  );
}

/** Asked separately from everything else, and off until the driver says yes. */
function Training() {
  const [consent, setConsent] = useState<AiConsent | null | undefined>(null);
  useEffect(() => {
    let isGone = false;
    getAiConsent().then(
      (answer) => !isGone && setConsent(answer),
      () => !isGone && setConsent(undefined),
    );
    return () => {
      isGone = true;
    };
  }, []);
  if (consent === undefined) return <PanelNote>Whether your laps train our coach didn’t load. Open the page again in a minute.</PanelNote>;
  return (
    <Setting
      name="Train our coach with my laps"
      text="Your laps and what you think of its tips, without your name. Turn it off and they stay out of every later training. Your laps are kept and analysed for you either way."
    >
      {consent ? (
        <Switch
          label="Train our coach with my laps"
          isOn={consent.granted}
          onChange={(granted) => {
            setConsent({ ...consent, granted });
            setAiConsent(granted, consent.version).catch(() => {
              setConsent(consent);
              toast.error("That wasn’t saved. Try again.");
            });
          }}
        />
      ) : null}
    </Setting>
  );
}
