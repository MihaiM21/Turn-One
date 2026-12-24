/** Runs in the hidden browser started by posters.mjs: draws every scene once and sends the pictures back. */
import { createCloud, dotCount, paintGap, paintPrice, paintTower, paintYear, type Cloud, type CloudState } from "@/lib/rig/cloud";
import { fetchModel } from "@/lib/rig/codec";
import { createInstrument, type Instrument, type Picture } from "@/lib/rig/instrument";
import { LAP, START_S } from "@/lib/lap/sample";
import { MODELS } from "@/lib/rig/models.gen";
import { startMotion, type CarMotion } from "@/lib/rig/motion";
import { MODEL_NAMES } from "@/lib/rig/parts";
import type { SceneName } from "@/lib/rig/timeline";
import { towerRows } from "@/lib/site/board";
import { SAMPLE_BOARD } from "@/lib/site/home";
import { SOCIAL } from "@/lib/site/social";
import { frameView, isViewName, spotlight, VIEW_NAMES, viewNamed } from "@/lib/rig/views";

const SCENES: SceneName[] = [...VIEW_NAMES, "lap", "wall", "led", "tower", "price", "year", "lights"];
/** Where the text starts on a phone, as a share of its height. The page's first words take more room. */
const textTop = (scene: SceneName) => (scene === "drive" ? 0.33 : 0.46);

/** How wide each scene is drawn, and for which screens. */
const SHAPES = [
  { name: "wide", width: 1440, height: 900, ratio: 1, narrow: false },
  { name: "tall", width: 390, height: 844, ratio: 2, narrow: true },
];

/** What the boards say when the page doesn't choose. */
const BOARD_TEXT: Partial<Record<SceneName, string>> = { price: "$0", year: "2025" };

interface Stage {
  rig: Instrument;
  cloud: Cloud;
  car: CarMotion;
  width: number;
  height: number;
  narrow: boolean;
}

/** Draws a scene as it looks when it has come to rest. */
function drawScene({ rig, cloud, car, width, height, narrow }: Stage, scene: SceneName, text = "") {
  const view = viewNamed(isViewName(scene) ? scene : "drive", narrow);
  const framed = frameView(view, { width, height, narrow, textTop: textTop(scene), mouse: [0, 0] });
  const picture: Picture = { ...view, ...framed, ...car, fade: isViewName(scene) ? 1 : 0 };
  rig.draw(picture);
  if (isViewName(scene)) return;
  const state: CloudState = {
    width,
    height,
    narrow,
    mouse: [0, 0],
    time: 0,
    runner: null,
    wallProgress: 0,
    wallRise: 1,
    wallSpins: false,
    lit: 5,
    car: { view: rig.view(framed), shift: framed.shift },
  };
  cloud.prepare(scene);
  if (scene === "led") paintGap(cloud.board("led")!, "+0.52", "#ff2b3f");
  if (scene === "tower") paintTower(cloud.board("tower")!, towerRows(SAMPLE_BOARD), true);
  if (scene === "price") paintPrice(cloud.board("price")!, text);
  if (scene === "year") paintYear(cloud.board("year")!, text);
  cloud.draw(scene, scene, 1, 1, state);
}

async function run() {
  await document.fonts.load('700 40px "Barlow Condensed"');
  await document.fonts.load('600 40px "Barlow Condensed"');
  const meshes = await Promise.all(MODEL_NAMES.map((name) => fetchModel(MODELS[name])));
  // Nothing is picked in a picture: every part of the exploded car is lit the same.
  spotlight.fill(0.55);

  for (const { name, width, height, ratio, narrow } of SHAPES) {
    Object.defineProperty(window, "devicePixelRatio", { value: ratio, configurable: true });
    const [model, dots, out] = [0, 1, 2].map(() => document.createElement("canvas"));
    for (const canvas of [model, dots]) {
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px`;
      document.body.append(canvas);
    }
    const rig = createInstrument(model)!;
    const cloud = createCloud(dots, dotCount(narrow))!;
    MODEL_NAMES.forEach((m, i) => rig.addModel(m, meshes[i]));
    const car = startMotion(LAP, START_S);

    for (const scene of SCENES) {
      drawScene({ rig, cloud, car, width, height, narrow }, scene, BOARD_TEXT[scene]);
      out.width = model.width;
      out.height = model.height;
      const context = out.getContext("2d")!;
      context.fillStyle = "#020202";
      context.fillRect(0, 0, out.width, out.height);
      context.drawImage(isViewName(scene) ? model : dots, 0, 0);
      const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/webp", 0.72));
      await fetch(`/save/${scene}-${name}`, { method: "POST", body: blob });
    }
    if (!narrow) await drawSocial(rig, cloud, model, dots, car);
    rig.dispose();
    cloud.dispose();
    model.remove();
    dots.remove();
  }
}

/** The pictures shown when a page is shared: its scene, its title and the logo. */
async function drawSocial(rig: Instrument, cloud: Cloud, model: HTMLCanvasElement, dots: HTMLCanvasElement, car: CarMotion) {
  const [width, height] = [1200, 630];
  for (const canvas of [model, dots]) canvas.style.width = `${width}px`;
  for (const canvas of [model, dots]) canvas.style.height = `${height}px`;
  rig.resize();
  cloud.resize();
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const context = out.getContext("2d")!;
  for (const { file, scene, text, title } of SOCIAL) {
    drawScene({ rig, cloud, car, width, height, narrow: false }, scene, text);
    context.fillStyle = "#020202";
    context.fillRect(0, 0, width, height);
    context.drawImage(isViewName(scene) ? model : dots, 0, 0);
    // Keeps the drawing out of the title.
    const shade = context.createLinearGradient(0, 0, 640, 0);
    shade.addColorStop(0.6, "#020202");
    shade.addColorStop(1, "#02020200");
    context.fillStyle = shade;
    context.fillRect(0, 0, 640, height);

    // Long titles get smaller letters: four lines fit.
    const size = title.length > 34 ? 84 : 104;
    context.font = `700 ${size}px "Barlow Condensed"`;
    context.fillStyle = "#ede8de";
    const lines: string[] = [];
    for (const word of title.toUpperCase().split(" ")) {
      const longer = `${lines.at(-1) ?? ""} ${word}`.trim();
      if (lines.length && context.measureText(longer).width < 470) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    lines.forEach((line, i) => context.fillText(line, 64, 318 + (i - (lines.length - 1) / 2) * size * 0.9 + size * 0.35));

    context.setTransform(0.62, 0, 0, 0.62, 64, 52);
    context.fillStyle = "#f4f4f4";
    context.fill(new Path2D("M0 0h69v18H0zM27 27h19v53H27z"));
    context.fillStyle = "#e8112f";
    context.fill(new Path2D("M73 0h28v80H82V18h-9z"));
    context.resetTransform();
    const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/jpeg", 0.86));
    await fetch(`/save/social:${file}`, { method: "POST", body: blob });
  }
}

run()
  .then(() => fetch("/done", { method: "POST" }))
  .catch((error) => fetch("/failed", { method: "POST", body: String(error?.stack ?? error) }));
