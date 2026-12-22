import { ANATOMY } from "./anatomy";
import {
  createCloud,
  dotCount,
  paintGap,
  paintPrice,
  paintTower,
  paintYear,
  projectSample,
  type Cloud,
  type CloudState,
  type TowerRow,
} from "./cloud";
import { fetchModel, type ModelMesh } from "./codec";
import { motionPaused, stepTour, TOUR_STEP_S, tourPart, tourPlaying } from "./controls";
import { createInstrument, WHEEL_RATIO, type Instrument, type Picture } from "./instrument";
import { lapSeconds, sampleAt } from "@/lib/lap/lap";
import { LAP, START_S } from "@/lib/lap/sample";
import { clamp, HALF_FOV, mix, smooth } from "./math";
import { MODELS } from "./models.gen";
import { advance, approach, startLights, startMotion } from "./motion";
import { createLabels, setText } from "./overlay";
import { partNamed } from "./parts";
import { isSceneName, momentAt, type SceneName } from "./timeline";
import type { ModelName, Part, Vec2 } from "./types";
import { blendViews, frameView, isViewName, needsOf, spotlight, viewNamed, WIDE, type View, type ViewName } from "./views";

/** Two scenes on one section, or two pages: how long the change takes, seconds. */
const CHANGE_S = 1.2;
/** A part that has just arrived draws itself in this time. */
const ARRIVE_S = 0.9;
/** The lights around the lap run this many times faster than the car. */
const LAP_LIGHT_SPEED = 9;
const GAP_SPEED = 3.2;
/** Slower than this for two seconds and we show pictures instead. */
const TOO_SLOW_S = 1 / 18;

const COLOURS = { lost: "#ff2b3f", gained: "#00e436", level: "#f4f4f4" };

interface Section {
  element: HTMLElement;
  scene: SceneName;
  /** The scene it showed before, while it changes. */
  previous: SceneName;
  /** 0 to 1 */
  changed: number;
  /** The text block; on a phone the drawing stays above it. */
  text: HTMLElement | null;
  /** Several speed-wall sections share one flight over the lap. */
  flight: HTMLElement | null;
  labels: HTMLElement[];
}

export interface DirectorParts {
  /** Holds the sections, `data-scene`. */
  content: HTMLElement;
  model: HTMLCanvasElement;
  dots: HTMLCanvasElement;
  lines: SVGSVGElement;
  /** Gear and speed on the steering wheel's display. */
  dash: HTMLElement;
  /** The first drawing is on screen. */
  onReady: () => void;
  /** This device can't keep up, or lost its graphics context. */
  onGiveUp: () => void;
}

export interface Director {
  dispose: () => void;
}

/**
 * Reads which section is on screen and moves the instrument between what the sections ask for.
 * Sections come and go with the page; the director stays. Returns null without WebGL2.
 */
export function createDirector({ content, model, dots, lines, dash, onReady, onGiveUp }: DirectorParts): Director | null {
  const wide = window.matchMedia(WIDE);
  let instrument: Instrument | null = null;
  let cloud: Cloud | null = null;
  try {
    instrument = createInstrument(model);
    cloud = instrument && createCloud(dots, dotCount(!wide.matches));
  } catch (error) {
    console.error("[rig]", error);
  }
  if (!instrument || !cloud) {
    instrument?.dispose();
    return null;
  }
  const rig = instrument;
  const sky = cloud;
  const labels = createLabels(lines);
  const stop = new AbortController();
  const { signal } = stop;

  /* ---------- models ---------- */

  const arrived: Record<ModelName, number> = { car: 0, pu: 0, nk: 0 };
  const asked = new Set<ModelName>();
  let carMesh: ModelMesh | undefined;

  function load(name: ModelName) {
    if (asked.has(name)) return;
    asked.add(name);
    fetchModel(MODELS[name], signal)
      .then((mesh) => {
        if (signal.aborted) return;
        rig.addModel(name, mesh);
        if (name === "car") carMesh = mesh;
      })
      .catch((error) => {
        if (signal.aborted) return;
        console.error("[rig]", error);
        // Try again the next time a scene wants it.
        setTimeout(() => asked.delete(name), 5000);
      });
  }

  /* ---------- sections ---------- */

  let sections: Section[] = [];
  let stale = true;
  /** The scene a page left behind, so the next page can start from it. */
  let shown: SceneName | null = null;
  let leaving: SceneName | null = null;
  let left = 1;

  function readSections() {
    stale = false;
    const before = new Map(sections.map((s) => [s.element, s]));
    const next = [...content.querySelectorAll<HTMLElement>("[data-scene]")].flatMap((element): Section[] => {
      const scene = element.dataset.scene;
      if (!isSceneName(scene)) return [];
      const known = before.get(element);
      const labelList = [...element.querySelectorAll<HTMLElement>("[data-part], [data-sample]")];
      if (known) {
        if (known.scene !== scene) Object.assign(known, { previous: known.scene, scene, changed: 0 });
        return [Object.assign(known, { labels: labelList })];
      }
      return [
        {
          element,
          scene,
          previous: scene,
          changed: 1,
          text: element.querySelector<HTMLElement>("[data-scene-text]"),
          flight: element.closest<HTMLElement>("[data-flight]"),
          labels: labelList,
        },
      ];
    });
    const isNewPage = next.length > 0 && !next.some((s) => before.has(s.element));
    if (isNewPage && shown && shown !== next[0].scene) [leaving, left] = [shown, 0];
    sections = next;
    labels.sweep();
  }

  const observer = new MutationObserver(() => (stale = true));
  observer.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-scene"] });

  /* ---------- what moves ---------- */

  let car = startMotion(LAP, START_S);
  let clock = 0;
  let sinceLights = 0;
  let sinceStep = 0;
  let sinceTower = Infinity;
  let gapText = "";
  let towerRows: TowerRow[] = [];
  const pointer: { at: Vec2; eased: Vec2 } = { at: [0, 0], eased: [0, 0] };
  let ready = false;
  let slow = 0;
  let last = 0;
  let request = 0;

  /** Shows a part only as far as its model has arrived. */
  const whenArrived =
    (value: (p: Part) => number) =>
    (p: Part): number =>
      value(p) * smooth(arrived[p.model]);

  function frame(now: number) {
    request = requestAnimationFrame(frame);
    const elapsed = (now - last) / 1000;
    last = now;
    const dt = clamp(elapsed, 0, 0.05);
    if (stale) readSections();
    if (!sections.length) {
      for (const label of content.querySelectorAll<HTMLElement>("[data-part], [data-sample]")) labels.hide(label);
      hideAll();
      return;
    }

    const screen = window.innerHeight;
    const spans = sections.map((s) => s.element.getBoundingClientRect());
    const moment = momentAt(spans, screen);
    if (moment.alpha <= 0) {
      hideAll();
      return;
    }
    watchSpeed(elapsed);

    const moving = !motionPaused.get();
    const flow = moving ? dt : 0;
    clock += flow;
    car = advance(LAP, car, flow);
    for (const axis of [0, 1] as const) pointer.eased = withAxis(pointer.eased, axis, mix(pointer.eased[axis], pointer.at[axis], approach(dt, 3)));
    for (const name of Object.keys(arrived) as ModelName[]) if (rig.has(name)) arrived[name] = Math.min(1, arrived[name] + dt / ARRIVE_S);
    for (const s of sections) s.changed = Math.min(1, s.changed + dt / CHANGE_S);
    left = Math.min(1, left + dt / CHANGE_S);

    prepareAhead(spans, screen);

    const width = model.clientWidth || window.innerWidth;
    const height = model.clientHeight || screen;
    const narrow = !wide.matches;
    const to = sections[moment.to];
    const from = sections[moment.from];
    let k = moment.progress;
    const toScene: SceneName = to.scene;
    let fromScene: SceneName = from.scene;
    if (moment.to === moment.from) {
      if (leaving && left < 1) [fromScene, k] = [leaving, left];
      else if (to.changed < 1) [fromScene, k] = [to.previous, to.changed];
    }
    shown = toScene;

    /* which picture, and how much of it is drawn and how much is dots */
    const top = (s: Section) => (s.text ? clamp(s.text.offsetTop / screen, 0.24, 0.6) : 0.42);
    const framing = {
      width,
      height,
      narrow,
      textTop: narrow ? mix(top(from), top(to), smooth(k)) : 0.42,
      mouse: pointer.eased,
    };
    const eased = smooth(k);
    const viewOf = (name: ViewName) => viewNamed(name, narrow);
    let view: View;
    let drawn = 0;
    let dotted = 0;
    let dotsFrom: Parameters<Cloud["draw"]>[0] = "lap";
    let dotsTo: Parameters<Cloud["draw"]>[1] = "lap";
    let flight = 1;
    if (isViewName(fromScene) && isViewName(toScene)) {
      view = blendViews(viewOf(fromScene), viewOf(toScene), eased);
      drawn = 1;
    } else if (isViewName(fromScene) && !isViewName(toScene)) {
      view = viewOf(fromScene);
      drawn = 1 - smooth(k * 2.6);
      dotted = smooth(k * 3.2);
      flight = clamp((k - 0.2) / 0.8);
      [dotsFrom, dotsTo] = ["car", toScene];
    } else if (!isViewName(fromScene) && isViewName(toScene)) {
      view = viewOf(toScene);
      drawn = smooth(k * 2 - 1);
      dotted = 1 - smooth(k * 2);
      [dotsFrom, dotsTo] = [fromScene, fromScene];
    } else {
      view = viewOf("drive");
      dotted = 1;
      flight = k;
      if (!isViewName(fromScene) && !isViewName(toScene)) [dotsFrom, dotsTo] = [fromScene, toScene];
    }

    /* the drawing */
    const framed = frameView(view, framing);
    const picture: Picture = {
      ...view,
      ...framed,
      solid: whenArrived(view.solid),
      ghost: whenArrived(view.ghost),
      fade: drawn * moment.alpha,
      distanceM: car.distanceM,
      rolled: car.rolled,
      steer: car.steer,
      pitch: car.pitch,
      roll: car.roll,
    };
    rig.draw(picture);
    if (!ready && (arrived.car > 0.5 || dotted > 0.5)) {
      ready = true;
      onReady();
    }

    /* the dots */
    const isShown = (name: SceneName) => toScene === name || fromScene === name;
    const lapLight = sampleAt(LAP, (clock * LAP_LIGHT_SPEED) % lapSeconds(LAP));
    const lights = startLights(sinceLights);
    if (toScene === "lights" && k > 0.75) sinceLights += flow;
    else if (toScene !== "lights") sinceLights = 0;
    to.element.toggleAttribute("data-lights-out", toScene === "lights" && lights.out);
    const state: CloudState = {
      width,
      height,
      narrow,
      mouse: pointer.eased,
      time: clock,
      runner: k > 0.95 || toScene !== "lap" ? lapLight : null,
      ...wallCamera(to, fromScene === "wall" && from !== to, k, screen),
      lit: moving ? lights.lit : 5,
      car: { view: rig.view(framed), shift: framed.shift },
    };
    if (isShown("led")) showGap();
    if (isShown("tower")) showTower(dt);
    // The car made of dots needs its mesh; until then the next shape simply appears.
    if (dotsFrom === "car" && !sky.prepare("car", carMesh)) dotsFrom = dotsTo;
    sky.draw(dotsFrom, dotsTo, flight, dotted * moment.alpha, state);

    /* labels and readouts */
    tour(dt, moving, isShown("plate") ? (toScene === "plate" ? k : 1 - k) : 0);
    sections.forEach((s, i) => {
      const span = spans[i];
      const leavingUp = clamp((span.bottom - screen * 0.45) / (screen * 0.3));
      const arriving = s === to ? smooth((k - 0.7) / 0.3) : s === from ? 1 - clamp(k * 4) : 0;
      placeLabels(s, arriving * leavingUp * moment.alpha, state);
      if (s === to || s === from) showReadouts(s.element);
    });
    const hands = toScene === "hands" ? k : fromScene === "hands" ? 1 - k : 0;
    showDash(smooth((hands - 0.8) * 5) * moment.alpha * smooth(arrived.car), height);
  }

  function hideAll() {
    rig.draw(BLANK);
    sky.draw("lap", "lap", 1, 0, BLANK_CLOUD);
    dash.style.opacity = "0";
    for (const s of sections) for (const label of s.labels) labels.hide(label);
  }

  /**
   * Models and shapes are fetched and built one and a half screens before they are needed, but nothing
   * beyond the first screen until the visitor scrolls: many never do.
   */
  function prepareAhead(spans: DOMRect[], screen: number) {
    let built = false;
    const reach = window.scrollY > 8 ? 2.5 : 1;
    sections.forEach((s, i) => {
      if (spans[i].top >= screen * reach || spans[i].bottom < -screen * 1.5) return;
      if (isViewName(s.scene)) {
        const needs = needsOf(s.scene);
        // The car first: everything else goes inside it.
        const waiting = needs.includes("car") && !rig.has("car");
        for (const name of waiting ? (["car"] as const) : needs) load(name);
        return;
      }
      // One shape a frame, so building them never holds the page up.
      if (built || sky.has(s.scene)) return;
      sky.prepare(s.scene);
      paint(s);
      built = true;
    });
  }

  function paint(s: Section) {
    const text = s.element.dataset.text ?? "";
    if (s.scene === "price") paintPrice(sky.board("price")!, text);
    if (s.scene === "year") paintYear(sky.board("year")!, text);
    if (s.scene === "led") gapText = "";
    if (s.scene === "tower") {
      towerRows = JSON.parse(s.element.dataset.rows ?? "[]");
      sinceTower = Infinity;
    }
  }

  function wallCamera(to: Section, wasWall: boolean, k: number, screen: number) {
    if (to.scene !== "wall") return { wallProgress: 0, wallRise: 1, wallSpins: false };
    if (!to.flight) return { wallProgress: 0, wallRise: smooth(k * 1.3 - 0.3), wallSpins: true };
    const r = to.flight.getBoundingClientRect();
    const along = clamp(-r.top / Math.max(1, r.height - screen));
    return { wallProgress: smooth((along - 0.2) / 0.7) * 0.5, wallRise: wasWall ? 1 : smooth(k * 1.3 - 0.3), wallSpins: false };
  }

  function showGap() {
    const board = sky.board("led");
    if (!board) return;
    const i = sampleAt(LAP, (clock * GAP_SPEED) % lapSeconds(LAP));
    const gap = LAP.delta[i];
    const text = Math.abs(gap) < 0.005 ? "0.00" : `${gap > 0 ? "+" : "−"}${Math.abs(gap).toFixed(2)}`;
    const colour = LAP.trend[i] > 0 ? COLOURS.lost : LAP.trend[i] < 0 ? COLOURS.gained : COLOURS.level;
    if (text + colour === gapText) return;
    gapText = text + colour;
    paintGap(board, text, colour);
  }

  function showTower(dt: number) {
    const board = sky.board("tower");
    if (!board || (sinceTower += dt) < 0.9) return;
    sinceTower = 0;
    paintTower(board, towerRows, motionPaused.get() || Math.floor(clock / 0.9) % 2 === 0);
  }

  /** Lights one part of the exploded car after another, until the visitor takes over. */
  function tour(dt: number, moving: boolean, visible: number) {
    if (moving && tourPlaying.get() && visible > 0.9 && (sinceStep += dt) > TOUR_STEP_S) {
      stepTour(1);
      sinceStep = 0;
    }
    if (!tourPlaying.get()) sinceStep = 0;
    const lit = tourPart.get();
    for (let i = 0; i < ANATOMY.length; i++) spotlight[i] += ((i === lit ? 1 : 0) - spotlight[i]) * approach(dt, 7);
  }

  function placeLabels(s: Section, opacity: number, state: CloudState) {
    const { width, height, narrow } = state;
    for (const label of s.labels) {
      if (opacity < 0.02) {
        labels.hide(label);
        continue;
      }
      const { part, sample } = label.dataset;
      if (part) {
        const { x, y } = rig.project(part);
        labels.attach(label, { point: [x, y], opacity: opacity * smooth(arrived[partNamed(part).model]), narrow, width, height });
      } else {
        labels.place(label, { point: projectSample(Number(sample), state), opacity, narrow, width, height });
      }
    }
  }

  function showReadouts(element: HTMLElement) {
    for (const out of element.querySelectorAll<HTMLElement>("[data-read]")) {
      setText(out, String(out.dataset.read === "gear" ? car.gear : Math.round(car.speed)));
    }
    for (const bar of element.querySelectorAll<HTMLElement>("[data-bar]")) {
      const pressed = bar.dataset.bar === "brake" ? car.brake : car.throttle;
      bar.style.scale = `1 ${(pressed / 100).toFixed(3)}`;
    }
  }

  function showDash(opacity: number, height: number) {
    dash.style.opacity = opacity.toFixed(3);
    if (opacity < 0.02) return;
    const { x, y, depth } = rig.project("COCKPIT_WHEEL_display");
    // The display is 40 mm high.
    dash.style.fontSize = `${((height / 2 / Math.tan(HALF_FOV) / depth) * 0.04).toFixed(1)}px`;
    setText(dash.children[0], String(car.gear));
    setText(dash.children[1], String(Math.round(car.speed)));
    dash.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${y.toFixed(1)}px - 50%)`;
    dash.style.rotate = `${((-car.steer * WHEEL_RATIO * 180) / Math.PI).toFixed(2)}deg`;
  }

  /** Two seconds of a slideshow is enough to know. A tab that was in the background doesn't count. */
  function watchSpeed(elapsed: number) {
    if (!arrived.car || elapsed > 0.5) return;
    slow = clamp(slow + (elapsed > TOO_SLOW_S ? elapsed : -elapsed), 0, 2);
    if (slow >= 2) onGiveUp();
  }

  /* ---------- outside events ---------- */

  const listen = { passive: true, signal } as const;
  window.addEventListener(
    "resize",
    () => {
      rig.resize();
      sky.resize();
    },
    listen,
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "mouse") pointer.at = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    },
    listen,
  );
  for (const canvas of [model, dots]) canvas.addEventListener("webglcontextlost", onGiveUp, listen);
  // The boards are painted with the site's own font: again once it is there.
  document.fonts?.ready.then(() => {
    if (!signal.aborted) sections.filter((s) => !isViewName(s.scene) && sky.has(s.scene)).forEach(paint);
  });

  request = requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });

  return {
    dispose: () => {
      cancelAnimationFrame(request);
      stop.abort();
      observer.disconnect();
      for (const s of sections) for (const label of s.labels) labels.hide(label);
      labels.dispose();
      rig.dispose();
      sky.dispose();
    },
  };
}

const withAxis = (v: Vec2, axis: 0 | 1, value: number): Vec2 => (axis ? [v[0], value] : [value, v[1]]);

const BLANK: Picture = {
  ...viewNamed("drive", false),
  fade: 0,
  distanceM: 0,
  rolled: 0,
  steer: 0,
  pitch: 0,
  roll: 0,
};
const BLANK_CLOUD = {} as CloudState;
