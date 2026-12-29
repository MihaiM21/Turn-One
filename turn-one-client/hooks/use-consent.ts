"use client";

import { useSyncExternalStore } from "react";

import { CONSENT_KEY, consentStatus, parseConsent, type ConsentStatus } from "@/lib/consent";

const listeners = new Set<() => void>();
let settingsOpen = false;
/** Used when storage is blocked, so the answer still holds until the page is closed. */
let memory: string | null = null;

const emit = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function currentStatus(): ConsentStatus {
  let raw = memory;
  try {
    raw = localStorage.getItem(CONSENT_KEY) ?? memory;
  } catch {
    // Storage blocked: fall back to this page's answer.
  }
  const privacyControl = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  return consentStatus(parseConsent(raw), privacyControl);
}

export function answerConsent(analytics: boolean) {
  memory = JSON.stringify({ analytics, at: Date.now() });
  try {
    localStorage.setItem(CONSENT_KEY, memory);
  } catch {
    // Storage blocked: `memory` keeps it for this page.
  }
  settingsOpen = false;
  emit();
}

export function openConsentSettings() {
  settingsOpen = true;
  emit();
}

export function useConsent(): { status: ConsentStatus; settingsOpen: boolean } {
  const status = useSyncExternalStore<ConsentStatus>(subscribe, currentStatus, () => "loading");
  const open = useSyncExternalStore(subscribe, () => settingsOpen, () => false);
  return { status, settingsOpen: open };
}
