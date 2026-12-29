import { describe, expect, it, vi } from "vitest";

import { changedLine, originLine, dataDate, partLine, partsOf, restoreLines, stepsOf, type Backup, type RestoreJob } from "@/lib/admin/backups";
import { holdUnauthorized, notifyUnauthorized, setUnauthorizedHandler } from "@/lib/auth-utils";
import { progressText, sendPieces, stoppedLine, type SendPiece } from "@/lib/admin/upload";
import { isClosedNow, noticeAnswer, onClosedChange } from "@/lib/maintenance";
import { SimApiError } from "@/lib/simracing/api";

const backup: Backup = {
  id: "b",
  state: "ready",
  origin: "made",
  originDetail: null,
  turnOneVersion: "2.0.0",
  dataFrom: "2026-12-22T14:15:00",
  restore: { isPossible: true, problem: null },
  isComplete: true,
  createdAt: "",
  finishedAt: null,
  createdBy: "admin",
  sizeBytes: 1,
  sha256: null,
  problem: null,
  parts: [
    { id: "postgres", state: "done", sizeBytes: 1, problem: null },
    { id: "influx", state: "failed", sizeBytes: null, problem: "x" },
    { id: "uploads", state: "done", sizeBytes: 1, problem: null },
  ],
};

const job: RestoreJob = {
  id: "j",
  backupId: "b",
  state: "running",
  step: "accounts",
  parts: [{ id: "postgres", state: "running" }],
  isClosed: true,
  isChanged: false,
  problem: null,
  safetyBackupId: "s",
  mustSignIn: false,
  startedAt: "",
  finishedAt: null,
};

describe("sending a file in pieces", () => {
  const file = new Blob([new Uint8Array(10)]);
  const run = async (send: SendPiece, from = 0) => {
    const seen: number[] = [];
    const waits: number[] = [];
    await sendPieces({ file, chunkBytes: 4, from, send, signal: new AbortController().signal, onProgress: (n) => seen.push(n), wait: async (ms) => void waits.push(ms) });
    return { seen, waits };
  };

  it("sends one after the other, from where it was", async () => {
    const sent: [number, number][] = [];
    const send: SendPiece = async (offset, piece) => (sent.push([offset, piece.size]), offset + piece.size);
    expect((await run(send)).seen).toEqual([4, 8, 10]);
    expect(sent).toEqual([[0, 4], [4, 4], [8, 2]]);
    expect((await run(send, 8)).seen).toEqual([10]);
  });

  it("tries a piece again, waiting longer each time", async () => {
    let failures = 3;
    const send: SendPiece = async (offset, piece) => {
      if (failures-- > 0) throw new TypeError("offline");
      return offset + piece.size;
    };
    expect((await run(send)).waits).toEqual([1000, 2000, 4000]);
  });

  it("gives up after five tries", async () => {
    const send = vi.fn<SendPiece>().mockRejectedValue(new SimApiError(502, "502"));
    await expect(run(send)).rejects.toThrow("502");
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("doesn't try again what can't work", async () => {
    const send = vi.fn<SendPiece>().mockRejectedValue(new SimApiError(404, "gone"));
    await expect(run(send)).rejects.toThrow("gone");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("goes on from where the server says", async () => {
    const offsets: number[] = [];
    // As after a 409: the server already has 8.
    const send: SendPiece = async (offset, piece) => (offsets.push(offset), offsets.length === 1 ? 8 : offset + piece.size);
    await run(send);
    expect(offsets).toEqual([0, 8]);
  });

  it("stops when the server never gets further", async () => {
    const send = vi.fn<SendPiece>().mockResolvedValue(0);
    await expect(run(send)).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("says how far it is", () => {
    expect(progressText(1.2 * 1024 ** 3, 4 * 1024 ** 3)).toBe("1.2 of 4.0 GB");
    expect(stoppedLine(1.2 * 1024 ** 3)).toBe("The upload stopped at 1.2 GB. Pick the same file to go on.");
  });
});

describe("restoring", () => {
  it("offers the parts the backup has", () => expect(partsOf(backup)).toEqual(["postgres", "uploads"]));

  it("says what each choice costs", () => {
    expect(partLine(backup, "postgres", true)).toBe("Everything since 22 Dec, 14:15 is gone.");
    expect(partLine(backup, "postgres", false)).toBe("Stays as it is.");
    expect(partLine({ ...backup, dataFrom: null }, "postgres", true)).toBe("What is here now is gone.");
    expect(dataDate(backup)).toBe("of 22 Dec, 14:15");
    expect(dataDate({ ...backup, dataFrom: null })).toBe("from an unknown date");
    expect(restoreLines(new Set(["postgres"]))).toContain("Everybody signs in again, on Turn One Link too.");
    expect(restoreLines(new Set(["uploads"]))).not.toContain("Everybody signs in again, on Turn One Link too.");
  });

  it("shows only the steps that apply", () => {
    expect(stepsOf(job, true).map((s) => [s.id, s.state])).toEqual([["saving", "done"], ["checking", "done"], ["accounts", "now"], ["finishing", "later"]]);
    const raw = { ...job, safetyBackupId: null, step: "checking" as const, parts: [{ id: "influx" as const, state: "waiting" as const }] };
    expect(stepsOf(raw, false).map((s) => s.id)).toEqual(["checking", "preparing", "raw", "finishing"]);
  });

  it("says whether something changed", () => {
    expect(changedLine({ ...job, state: "failed" })).toBe("Nothing was changed.");
    expect(changedLine({ ...job, state: "failed", isChanged: true, parts: [{ id: "influx", state: "done" }, { id: "uploads", state: "undone" }] })).toBe("Some of it was changed: raw data.");
  });

  it("says where a backup came from", () => {
    expect(originLine(backup)).toBeNull();
    expect(originLine({ ...backup, origin: "uploaded", originDetail: "a.zip" })).toBe("Uploaded: a.zip, data from 22 Dec, 14:15");
    expect(originLine({ ...backup, origin: "uploaded", originDetail: "a.zip", dataFrom: null })).toBe("Uploaded: a.zip, data from an unknown date");
    expect(originLine({ ...backup, origin: "before_restore" })).toBe("Made before a restore");
  });
});

describe("a closed Turn One", () => {
  it("is heard from the answer that says so, until one works", () => {
    const heard = vi.fn();
    const stop = onClosedChange(heard);
    expect(noticeAnswer(503, { message: "busy" })).toBe(false);
    expect(isClosedNow()).toBe(false);
    expect(noticeAnswer(503, { code: "maintenance" })).toBe(true);
    expect(isClosedNow()).toBe(true);
    noticeAnswer(500);
    expect(isClosedNow()).toBe(true);
    noticeAnswer(200);
    expect(isClosedNow()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe("a 401 while a restore is watched", () => {
  it("does nothing until it is let go, and then what it always did", () => {
    const signedOut = vi.fn();
    setUnauthorizedHandler(signedOut);
    const letGo = holdUnauthorized();
    const letGoToo = holdUnauthorized();
    notifyUnauthorized();
    letGo();
    letGo();
    notifyUnauthorized();
    expect(signedOut).not.toHaveBeenCalled();
    letGoToo();
    notifyUnauthorized();
    expect(signedOut).toHaveBeenCalledOnce();
    setUnauthorizedHandler(null);
  });
});
