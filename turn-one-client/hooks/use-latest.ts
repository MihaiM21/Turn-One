"use client";

import { useEffect, useRef } from "react";

/** The newest value, for listeners that are added once. */
export function useLatest<T>(value: T) {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  return latest;
}
