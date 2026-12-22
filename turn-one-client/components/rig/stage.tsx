"use client";

import { useEffect, useRef } from "react";

import { rigMode } from "@/lib/rig/controls";
import type { Director } from "@/lib/rig/director";

import styles from "./rig.module.css";

const prefersPictures = () => {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true || typeof DecompressionStream === "undefined";
};

/**
 * The canvases of the 3D instrument, behind every v2 public page. Nothing is downloaded until a page
 * has a `Scene`; text and a picture are on screen first and the drawing takes over. Visitors who ask for
 * less motion or less data, and devices that can't keep up, keep the pictures.
 */
export function RigStage() {
  const model = useRef<HTMLCanvasElement>(null);
  const dots = useRef<HTMLCanvasElement>(null);
  const lines = useRef<SVGSVGElement>(null);
  const dash = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const content = document.getElementById("content");
    if (!content) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let director: Director | null = null;
    let starting = false;
    let gaveUp = prefersPictures();
    let gone = false;

    const setMode = (mode: "waiting" | "live" | "still") => {
      rigMode.set(mode);
      if (mode === "waiting") delete document.documentElement.dataset.rig;
      else document.documentElement.dataset.rig = mode;
    };
    const stop = () => {
      director?.dispose();
      director = null;
    };

    const update = async () => {
      if (gone) return;
      if (gaveUp || calm.matches) {
        stop();
        setMode("still");
        return;
      }
      if (director || starting || !content.querySelector("[data-scene]")) return;
      starting = true;
      setMode("waiting");
      try {
        const { createDirector } = await import("@/lib/rig/director");
        if (gone || calm.matches) return;
        director = createDirector({
          content,
          model: model.current!,
          dots: dots.current!,
          lines: lines.current!,
          dash: dash.current!,
          onReady: () => setMode("live"),
          onGiveUp: () => {
            gaveUp = true;
            void update();
          },
        });
        if (!director) gaveUp = true;
      } catch (error) {
        console.error("[rig]", error);
        gaveUp = true;
      } finally {
        starting = false;
      }
      if (gaveUp || calm.matches) void update();
    };

    const observer = new MutationObserver(() => void update());
    observer.observe(content, { childList: true, subtree: true });
    calm.addEventListener("change", update);
    void update();
    return () => {
      gone = true;
      observer.disconnect();
      calm.removeEventListener("change", update);
      stop();
      setMode("waiting");
    };
  }, []);

  return (
    <div aria-hidden="true">
      <canvas ref={dots} className={styles.canvas} />
      <canvas ref={model} className={styles.canvas} />
      <svg ref={lines} className={styles.lines} />
      <div ref={dash} className={styles.dash}>
        <span />
        <span />
      </div>
    </div>
  );
}
