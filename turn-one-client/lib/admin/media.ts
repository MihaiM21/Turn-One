/** The pictures admins upload, and what the server is asked about them. */

import { request, simApiBase } from "@/lib/simracing/api";

import { sendJson } from "./words";

export interface Picture {
  id: string;
  url: string;
  fileName: string;
  originalFileName: string;
  altText: string | null;
  size: number;
  uploadedAt: string;
}

export const MOST_BYTES = 5 * 1024 * 1024;

/** Why a file can't be sent, or null when it can. */
export function refusal(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) return "Pick a picture file.";
  if (file.size > MOST_BYTES) return "A picture has to be 5 MB or less.";
  return null;
}

export function findPictures(pictures: Picture[], typed: string): Picture[] {
  const wanted = typed.trim().toLowerCase();
  if (!wanted) return pictures;
  return pictures.filter((p) => p.originalFileName.toLowerCase().includes(wanted) || (p.altText ?? "").toLowerCase().includes(wanted));
}

export function pictureTotals(pictures: Picture[], now = Date.now()) {
  return {
    bytes: pictures.reduce((sum, p) => sum + p.size, 0),
    withAlt: pictures.filter((p) => p.altText?.trim()).length,
    lately: pictures.filter((p) => new Date(p.uploadedAt).getTime() > now - 7 * 24 * 60 * 60 * 1000).length,
  };
}

/** Where the file itself is: next to the API, not under it. */
export const pictureUrl = (picture: Picture) => `${simApiBase()}${picture.url}`;

export const getPictures = () => request<Picture[]>("/api/image");
export function uploadPicture(file: File) {
  const body = new FormData();
  body.append("file", file);
  return request<unknown>("/api/image/upload", { method: "POST", body });
}
export const changePicture = (id: string, altText: string, originalFileName: string) => request<Picture>(`/api/image/${id}`, sendJson("PUT", { altText, originalFileName }));
export const deletePicture = (id: string) => request<unknown>(`/api/image/${id}`, { method: "DELETE" });
