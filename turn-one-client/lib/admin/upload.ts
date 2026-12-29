/**
 * Sends a backup file in pieces. It lives outside the page, so it goes on while you look at another one,
 * and picking the same file again goes on from where it stopped.
 */

import { formatBytes } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";
import { notifyUnauthorized } from "@/lib/auth-utils";
import { noticeAnswer } from "@/lib/maintenance";
import { request, SimApiError, simApiBase } from "@/lib/simracing/api";

const ROOT = "/api/admin/backups/uploads";
const TRIES = 5;

/** How many bytes the server has, after this piece or instead of it. */
export type SendPiece = (offset: number, piece: Blob, signal: AbortSignal) => Promise<number>;

interface Sending {
  file: Blob;
  chunkBytes: number;
  from: number;
  send: SendPiece;
  signal: AbortSignal;
  onProgress: (received: number) => void;
  wait?: (ms: number) => Promise<unknown>;
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Trying these again can't help. */
const isFinal = (error: unknown) => error instanceof SimApiError && [400, 401, 403, 404, 413].includes(error.status);

export async function sendPieces({ file, chunkBytes, from, send, signal, onProgress, wait = pause }: Sending): Promise<void> {
  let offset = from;
  let furthest = from;
  let tries = 0;
  while (offset < file.size) {
    signal.throwIfAborted();
    try {
      // The server can have less or more than we think: it says where to go on.
      offset = await send(offset, file.slice(offset, offset + chunkBytes), signal);
    } catch (error) {
      signal.throwIfAborted();
      if (isFinal(error) || ++tries >= TRIES) throw error;
      await wait(1000 * 2 ** (tries - 1));
      continue;
    }
    if (offset > furthest) {
      furthest = offset;
      tries = 0;
    } else if (++tries >= TRIES) throw new Error("The upload isn't getting any further.");
    onProgress(offset);
  }
}

export const putPiece =
  (id: string): SendPiece =>
  async (offset, piece, signal) => {
    const token = localStorage.getItem("token");
    const res = await fetch(`${simApiBase()}${ROOT}/${id}?offset=${offset}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: piece,
      signal,
    });
    const body = (await res.json().catch(() => null)) as { receivedBytes?: number; message?: string } | null;
    if ((res.ok || res.status === 409) && typeof body?.receivedBytes === "number") return body.receivedBytes;
    if (res.status === 401) notifyUnauthorized();
    noticeAnswer(res.status, body);
    throw new SimApiError(res.status, body?.message ?? `${res.status}`);
  };

export type Upload =
  | { is: "idle" }
  | { is: "starting" | "sending" | "finishing"; name: string; size: number; received: number }
  | { is: "stopped"; name: string; size: number; received: number; problem: string }
  | { is: "refused"; problem: string }
  | { is: "sent"; name: string };

let upload: Upload = { is: "idle" };
/** What the server knows the file by, to go on with it. */
let kept: { id: string; chunkBytes: number; file: string; received: number } | null = null;
let stopper: AbortController | null = null;
const listeners = new Set<() => void>();

export const uploadNow = () => upload;
export const onUploadChange = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const isUploading = (u: Upload) => u.is === "starting" || u.is === "sending" || u.is === "finishing";

const askFirst = (e: BeforeUnloadEvent) => e.preventDefault();
function set(next: Upload) {
  upload = next;
  if (typeof window !== "undefined") {
    if (isUploading(next)) window.addEventListener("beforeunload", askFirst);
    else window.removeEventListener("beforeunload", askFirst);
  }
  listeners.forEach((listener) => listener());
}

const sameFile = (file: File) => `${file.name} ${file.size} ${file.lastModified}`;

export async function sendBackup(file: File): Promise<void> {
  if (isUploading(upload)) return;
  const { signal } = (stopper = new AbortController());
  const { name, size } = file;
  const resumed = kept?.file === sameFile(file);
  set({ is: "starting", name, size, received: resumed ? kept!.received : 0 });
  try {
    if (!resumed) {
      const made = await request<{ id: string; chunkBytes: number }>(ROOT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: name, sizeBytes: size }), signal });
      kept = { ...made, file: sameFile(file), received: 0 };
    }
    const it = kept!;
    const progress = (received: number) => {
      it.received = received;
      if (!signal.aborted) set({ is: "sending", name, size, received });
    };
    progress(it.received);
    await sendPieces({ file, chunkBytes: it.chunkBytes, from: it.received, send: putPiece(it.id), signal, onProgress: progress });
    set({ is: "finishing", name, size, received: size });
    await request(`${ROOT}/${it.id}/finish`, { method: "POST" });
    kept = null;
    set({ is: "sent", name });
  } catch (error) {
    if (signal.aborted) return;
    // The server forgot it, such as after a restart: the next try starts over.
    if (error instanceof SimApiError && error.status === 404 && kept) {
      kept = null;
      if (resumed) {
        set({ is: "idle" });
        return sendBackup(file);
      }
    }
    if (!kept) return set({ is: "refused", problem: problemText(error, "The upload didn’t start. Try again.") });
    set({ is: "stopped", name, size, received: kept.received, problem: problemText(error, "") });
  }
}

export function cancelUpload() {
  stopper?.abort();
  const id = kept?.id;
  kept = null;
  set({ is: "idle" });
  if (id) void request(`${ROOT}/${id}`, { method: "DELETE" }).catch(() => {});
}

/** `1.2 of 4.0 GB` */
export function progressText(done: number, total: number): string {
  const whole = formatBytes(total);
  const unit = whole.split(" ")[1];
  const step = ["B", "KB", "MB", "GB", "TB"].indexOf(unit);
  const part = done / 1024 ** step;
  return `${step ? part.toFixed(1) : Math.round(part)} of ${whole}`;
}

export const stoppedLine = (received: number) => `The upload stopped at ${formatBytes(received)}. Pick the same file to go on.`;
