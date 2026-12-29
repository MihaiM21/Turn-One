"use client";

import { useIsWindows, useLinkRelease } from "@/hooks/use-link-release";
import { BETA_SIGNUP_HREF } from "@/lib/navigation/site-nav";
import { formatBytes } from "@/lib/simracing/api";
import { JOIN } from "@/lib/site/shared";

import { GoLink, SMALL } from "./ui";

/** The way in: the installer once there is one, the beta until then. */
export function LinkDownload() {
  const { release } = useLinkRelease();
  const isWindows = useIsWindows();
  if (!release?.available || !release.downloadUrl) {
    return (
      <>
        <GoLink href={BETA_SIGNUP_HREF}>{JOIN}</GoLink>
        <p className={`${SMALL} mt-3.5`}>The installer goes to beta drivers from January 2027.</p>
      </>
    );
  }
  const facts = [
    release.version && `Version ${release.version}`,
    release.sizeBytes && formatBytes(release.sizeBytes),
    release.sha256 && `SHA-256 ${release.sha256.slice(0, 12)}…`,
  ].filter(Boolean);
  return (
    <>
      <GoLink href={release.downloadUrl} prefetch={false}>
        Download for Windows
      </GoLink>
      <p className={`${SMALL} mt-3.5`} title={release.sha256 ?? undefined}>
        {facts.join(", ")}
      </p>
      {isWindows === false ? <p className={`${SMALL} mt-1`}>Link only runs on Windows 10 and 11.</p> : null}
    </>
  );
}
