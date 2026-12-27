"use client";

import { format, formatDistanceToNow } from "date-fns";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useIsWindows, useLinkRelease } from "@/hooks/use-link-release";
import { formatBytes, type SimSession } from "@/lib/simracing/api";
import { isOutdated } from "@/lib/simracing/link-version";
import { SOCIAL_LINKS } from "@/lib/social-links";
import { SETUP_PANELS } from "@/lib/workbench/levels";

export function GetPanel({ sessions, hasFailed }: { sessions: SimSession[] | undefined; hasFailed: boolean }) {
  const { release, loading, error } = useLinkRelease();
  const isWindows = useIsWindows();

  const latest = sessions?.length ? [...sessions].sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt))[0] : null;
  const installed = latest?.clientVersion?.replace(/^v/, "") ?? null;
  const isStreaming = sessions?.some((s) => s.isActive) ?? false;
  const isBehind = !!installed && !!release?.version && isOutdated(installed, release.version);
  const facts = release
    ? [
        ["Version", release.version],
        ["Released", release.releasedAt ? format(new Date(release.releasedAt), "d MMM yyyy") : null],
        ["Size", release.sizeBytes ? formatBytes(release.sizeBytes) : null],
        ["SHA-256", release.sha256],
      ].filter((fact): fact is [string, string] => !!fact[1])
    : [];

  return (
    <Panel title={SETUP_PANELS.get} className="flex-1">
      {loading ? (
        <PanelNote>Loading the newest version…</PanelNote>
      ) : error ? (
        <PanelNote>We couldn’t check for the download. Open the page again in a minute.</PanelNote>
      ) : release?.available && release.downloadUrl ? (
        <>
          <div className="px-edge pb-3">
            <a href={release.downloadUrl} className={mainButtonClass}>
              Download for Windows
            </a>
          </div>
          {isWindows === false ? <PanelNote>You’re not on Windows. Turn One Link only runs on Windows 10 or 11.</PanelNote> : null}
          <dl className="pb-2">
            {facts.map(([name, value]) => (
              <div key={name} className="grid grid-cols-[90px_minmax(0,1fr)] gap-3 px-edge py-0.5">
                <dt className="text-ink-dim">{name}</dt>
                <dd className="break-all font-figures">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          <PanelNote>Coming soon: Turn One Link is in final testing. Join our Discord and we’ll say when the installer is out.</PanelNote>
          <div className="px-edge pb-3">
            <a href={SOCIAL_LINKS.discord} target="_blank" rel="noopener noreferrer" className={buttonClass}>
              Open our Discord
            </a>
          </div>
        </>
      )}
      <div className="border-t border-panel-line pt-2">
        {hasFailed ? (
          <PanelNote>Your sessions didn’t load, so we can’t say what your computer is running.</PanelNote>
        ) : (
          <Figures
            figures={[
              {
                name: "Your Link",
                value: !sessions ? "–" : isStreaming ? "Sending now" : latest ? "Not sending" : "Not seen yet",
                note: latest ? `Last session ${formatDistanceToNow(new Date(latest.startedAt), { addSuffix: true })}` : undefined,
              },
              { name: "Your version", value: installed ?? "–", note: isBehind ? "There is a newer one" : installed && release?.version ? "Up to date" : undefined },
              { name: "Newest version", value: release?.version ?? "–" },
            ]}
          />
        )}
      </div>
    </Panel>
  );
}
