/** Runs in the hidden browser started by posters.mjs: draws every scene once and sends the pictures back. */
import { createCloud, dotCount, paintGap, paintPrice, paintTower, paintYear, type CloudState } from "@/lib/rig/cloud";
import { fetchModel } from "@/lib/rig/codec";
import { createInstrument, type Picture } from "@/lib/rig/instrument";
import { LAP, START_S } from "@/lib/rig/lap";
import { MODELS } from "@/lib/rig/models.gen";
import { startMotion } from "@/lib/rig/motion";
import { MODEL_NAMES } from "@/lib/rig/parts";
import type { SceneName } from "@/lib/rig/timeline";
import { frameView, isViewName, spotlight, VIEW_NAMES, viewNamed } from "@/lib/rig/views";

const SCENES: SceneName[] = [...VIEW_NAMES, "lap", "wall", "led", "tower", "price", "year", "lights"];
const SHAPES = [
  { name: "wide", width: 1440, height: 900, ratio: 1, narrow: false },
  { name: "tall", width: 390, height: 844, ratio: 2, narrow: true },
];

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
      const view = viewNamed(isViewName(scene) ? scene : "drive", narrow);
      const framed = frameView(view, { width, height, narrow, textTop: 0.46, mouse: [0, 0] });
      const picture: Picture = { ...view, ...framed, ...car, fade: isViewName(scene) ? 1 : 0 };
      rig.draw(picture);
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
      if (!isViewName(scene)) {
        cloud.prepare(scene);
        if (scene === "led") paintGap(cloud.board("led")!, "+0.52", "#ff2b3f");
        if (scene === "tower") paintTower(cloud.board("tower")!, true);
        if (scene === "price") paintPrice(cloud.board("price")!, "$0");
        if (scene === "year") paintYear(cloud.board("year")!, "2025");
        cloud.draw(scene, scene, 1, 1, state);
      }
      out.width = model.width;
      out.height = model.height;
      const context = out.getContext("2d")!;
      context.fillStyle = "#020202";
      context.fillRect(0, 0, out.width, out.height);
      context.drawImage(isViewName(scene) ? model : dots, 0, 0);
      const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/webp", 0.72));
      await fetch(`/save/${scene}-${name}`, { method: "POST", body: blob });
    }
    rig.dispose();
    cloud.dispose();
    model.remove();
    dots.remove();
  }
}

run()
  .then(() => fetch("/done", { method: "POST" }))
  .catch((error) => fetch("/failed", { method: "POST", body: String(error?.stack ?? error) }));
