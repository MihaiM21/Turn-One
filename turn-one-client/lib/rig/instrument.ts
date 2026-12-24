import { UNIT, type ModelMesh } from "./codec";
import { bindTexture, createProgram, createTarget, createTexture, deleteTarget, type Target } from "./gl";
import { LAP } from "@/lib/lap/sample";
import { clamp, HALF_FOV, lookAt, mix, normalise, perspective, type Mat4 } from "./math";
import { MODELS } from "./models.gen";
import { displacement, FIRST_PART, partNamed, PARTS, pivotOf, PIVOTS, type Apart } from "./parts";
import { ROAD_STRIDE, roadLines } from "./road";
import * as shaders from "./shaders";
import type { ModelName, Part, Vec2, Vec3 } from "./types";

/** Everything that decides one picture. The director fills this in every frame. */
export interface Picture extends Apart {
  eye: Vec3;
  target: Vec3;
  /** Moves the picture on screen, in half-screens, to leave room for text. */
  shift: Vec2;
  /** Lifts the power unit and its surroundings, metres. */
  lift: number;
  /** 0 hides the track, 1 shows it. */
  road: number;
  /** Fades out the right-hand side of the track, for shots taken from there. */
  nearSide: number;
  /** 1 draws a part solid, 0 not at all. Halfway it is a bare outline. */
  solid: (part: Part) => number;
  /** Outline strength of parts that aren't solid. */
  ghost: (part: Part) => number;
  /** Multiplies a solid part's shading. */
  shade: (part: Part) => number;
  /** Strength of a solid part's lines. */
  ink: (part: Part) => number;
  /** Whole picture, 0 to 1. */
  fade: number;
  /** How the car is moving. */
  distanceM: number;
  /** Radians the road wheels have rolled. */
  rolled: number;
  /** Radians, positive to the left. */
  steer: number;
  pitch: number;
  roll: number;
}

/** A point on screen in CSS pixels, and how far it is from the camera in metres. */
export interface ScreenPoint {
  x: number;
  y: number;
  depth: number;
}

const NEAR = 0.1;
const FAR = 600;
/** One texel per part; room for more than we have. */
const DATA_WIDTH = 256;
/** Turns of the steering wheel for each radian at the front wheels. */
export const WHEEL_RATIO = 3.4;

export interface Instrument {
  addModel: (name: ModelName, mesh: ModelMesh) => void;
  has: (name: ModelName) => boolean;
  resize: () => void;
  draw: (picture: Picture) => void;
  /** Where a part, or a point fixed to it, was in the last picture. */
  project: (partName: string) => ScreenPoint;
  view: (picture: Pick<Picture, "eye" | "target">) => Mat4;
  dispose: () => void;
}

/** How many real pixels one drawn dot takes. Small screens get finer dots, or detail turns to mush. */
export function dotSize(width: number, height: number, pixelRatio: number): number {
  if (pixelRatio > 1.2) return Math.round((width < 700 ? 1.5 : 2.3) * pixelRatio);
  return height > 1300 ? 3 : 2;
}

/** Returns null when the browser has no WebGL2. */
export function createInstrument(canvas: HTMLCanvasElement): Instrument | null {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!context) return null;
  const gl = context;

  const mesh = createProgram(gl, shaders.MESH_VERTEX, shaders.MESH_FRAGMENT);
  const road = createProgram(gl, shaders.ROAD_VERTEX, shaders.ROAD_FRAGMENT);
  const ink = createProgram(gl, shaders.FULL_VERTEX, shaders.INK_FRAGMENT);
  const blur = createProgram(gl, shaders.FULL_VERTEX, shaders.BLUR_FRAGMENT);
  const screen = createProgram(gl, shaders.FULL_VERTEX, shaders.SCREEN_FRAGMENT);

  const loaded = new Map<ModelName, { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }>();
  const partData = new Float32Array(DATA_WIDTH * 2 * 4);
  const partTexture = createTexture(gl, DATA_WIDTH, 2, [gl.RGBA32F, gl.RGBA, gl.FLOAT], gl.NEAREST);

  const roadBuffer = gl.createBuffer();
  const roadVao = gl.createVertexArray();
  gl.bindVertexArray(roadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, roadBuffer);
  let offset = 0;
  [3, 3, 2, 1].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, ROAD_STRIDE * 4, offset * 4);
    offset += size;
  });
  gl.bindVertexArray(null);

  let width = 0;
  let height = 0;
  let ratio = 1;
  let cell = 2;
  let projection: Mat4 = new Float32Array(16);
  let targets: { solid: Target; ghost: Target; inked: Target; glowA: Target; glowB: Target } | null = null;
  let last: { view: Mat4; shift: Vec2 } | null = null;
  let isClear = false;

  function resize() {
    const nextRatio = Math.min(2, window.devicePixelRatio || 1);
    const nextWidth = canvas.clientWidth || window.innerWidth;
    const nextHeight = canvas.clientHeight || window.innerHeight;
    if (targets && nextWidth === width && nextHeight === height && nextRatio === ratio) return;
    [width, height, ratio] = [nextWidth, nextHeight, nextRatio];
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    isClear = false;
    cell = dotSize(width, height, ratio);
    const [w, h] = [Math.ceil(canvas.width / cell), Math.ceil(canvas.height / cell)];
    if (targets) for (const target of Object.values(targets)) deleteTarget(gl, target);
    targets = {
      solid: createTarget(gl, w, h, 2, true, gl.NEAREST),
      ghost: createTarget(gl, w, h, 2, true, gl.NEAREST),
      inked: createTarget(gl, w, h, 1, false, gl.LINEAR),
      glowA: createTarget(gl, Math.max(1, w >> 1), Math.max(1, h >> 1), 1, false, gl.LINEAR),
      glowB: createTarget(gl, Math.max(1, w >> 1), Math.max(1, h >> 1), 1, false, gl.LINEAR),
    };
    projection = perspective(width / height, NEAR, FAR);
  }

  function addModel(name: ModelName, { vertices, indices }: ModelMesh) {
    const vao = gl.createVertexArray();
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.UNSIGNED_SHORT, false, 8, 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    loaded.set(name, { vao, count: indices.length, buffers });
  }

  /**
   * Position and look of every part. A part that leaves loses its shading first and then thins out to an
   * outline, so two scenes never pile up into one bright mass.
   */
  function placeParts(picture: Picture) {
    for (const part of PARTS) {
      const [x, y, z] = displacement(part, picture);
      const amount = picture.solid(part);
      const isSolid = amount >= 0.5;
      const shaded = clamp(amount * 2 - 1);
      const a = part.index * 4;
      const b = (DATA_WIDTH + part.index) * 4;
      partData[a] = x;
      partData[a + 1] = y;
      partData[a + 2] = z + (part.model === "car" ? 0 : picture.lift);
      partData[a + 3] = isSolid ? 1 : 0;
      partData[b] = pivotOf(part);
      partData[b + 1] = isSolid ? 0 : Math.max(picture.ghost(part) * (1 - amount), amount * 2);
      partData[b + 2] = picture.shade(part) * shaded * shaded;
      partData[b + 3] = mix(0.42, picture.ink(part), shaded);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, partTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, DATA_WIDTH, 2, gl.RGBA, gl.FLOAT, partData);
  }

  const isDrawn = (name: ModelName, layer: 0 | 1) => {
    const first = FIRST_PART[name];
    for (let i = first; i < first + MODELS[name].parts.length; i++) {
      if (partData[layer ? (DATA_WIDTH + i) * 4 + 1 : i * 4 + 3] > 0.02) return true;
    }
    return false;
  };

  function drawMeshes(picture: Picture, view: Mat4, layer: 0 | 1) {
    gl.useProgram(mesh.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, partTexture);
    gl.uniform1i(mesh.at("partData"), 0);
    gl.uniformMatrix4fv(mesh.at("view"), false, view);
    gl.uniformMatrix4fv(mesh.at("projection"), false, projection);
    gl.uniform2f(mesh.at("shift"), picture.shift[0], picture.shift[1]);
    gl.uniform1f(mesh.at("layer"), layer);
    gl.uniform1f(mesh.at("steer"), picture.steer);
    gl.uniform1f(mesh.at("wheelTurn"), -picture.steer * WHEEL_RATIO);

    const pivots = new Float32Array(PIVOTS.length * 4);
    PIVOTS.forEach((p, i) => pivots.set([...p, picture.rolled], i * 4));
    gl.uniform4fv(mesh.at("pivots[0]"), pivots);

    const [cp, sp, cr, sr] = [Math.cos(picture.pitch), Math.sin(picture.pitch), Math.cos(picture.roll), Math.sin(picture.roll)];
    gl.uniformMatrix3fv(mesh.at("lean"), false, new Float32Array([cp, sr * sp, -cr * sp, 0, cr, sr, sp, -sr * cp, cr * cp]));

    // The light stays up and to the front left of the car, whichever way the camera looks.
    const towards = (row: 0 | 1 | 2) => view[row] * 0.35 + view[4 + row] * 0.1 + view[8 + row] * 0.95;
    const key = normalise([towards(0), towards(1), towards(2) + 0.12]);
    gl.uniform3f(mesh.at("key"), key[0], key[1], key[2]);
    gl.uniform3f(mesh.at("up"), view[8], view[9], view[10]);

    for (const [name, model] of loaded) {
      if (!isDrawn(name, layer)) continue;
      const { centre, scale } = MODELS[name];
      gl.uniform1f(mesh.at("unit"), scale / UNIT);
      gl.uniform3f(mesh.at("centre"), centre[0], centre[1], centre[2]);
      gl.uniform1f(mesh.at("firstPart"), FIRST_PART[name]);
      gl.uniform1i(mesh.at("hasLook"), name === "car" ? 0 : 1);
      gl.bindVertexArray(model.vao);
      gl.drawElements(gl.TRIANGLES, model.count, gl.UNSIGNED_SHORT, 0);
    }
  }

  function drawRoad(picture: Picture, view: Mat4, target: Target) {
    const lines = roadLines(LAP, picture.distanceM, picture.road, picture.nearSide);
    gl.useProgram(road.program);
    gl.uniformMatrix4fv(road.at("view"), false, view);
    gl.uniformMatrix4fv(road.at("projection"), false, projection);
    gl.uniform2f(road.at("shift"), picture.shift[0], picture.shift[1]);
    gl.uniform2f(road.at("resolution"), target.width, target.height);
    gl.bindVertexArray(roadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, roadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lines, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, lines.length / ROAD_STRIDE);
  }

  const viewOf: Instrument["view"] = ({ eye, target }) => lookAt(eye, target);
  const drawFull = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  function draw(picture: Picture) {
    if (!targets) resize();
    const t = targets!;
    if (picture.fade <= 0.003) {
      if (isClear) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(gl.COLOR_BUFFER_BIT);
      isClear = true;
      return;
    }
    isClear = false;

    const view = viewOf(picture);
    last = { view, shift: picture.shift };
    placeParts(picture);

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, t.solid.width, t.solid.height);
    for (const layer of [0, 1] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, (layer ? t.ghost : t.solid).buffer);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawMeshes(picture, view, layer);
      if (!layer && picture.road > 0.01) drawRoad(picture, view, t.solid);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);

    gl.useProgram(ink.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.inked.buffer);
    [t.solid.colours[0], t.solid.colours[1], t.solid.depth!, t.ghost.colours[0], t.ghost.colours[1], t.ghost.depth!].forEach((texture, i) =>
      bindTexture(gl, i, texture, ink.at(["solid", "solidFacing", "solidDepth", "ghost", "ghostFacing", "ghostDepth"][i])),
    );
    gl.uniform1f(ink.at("fade"), picture.fade);
    gl.uniform1f(ink.at("near"), NEAR);
    gl.uniform1f(ink.at("far"), FAR);
    drawFull();

    gl.useProgram(blur.program);
    gl.viewport(0, 0, t.glowA.width, t.glowA.height);
    gl.uniform2f(blur.at("size"), t.glowA.width, t.glowA.height);
    for (const [from, to, x, y] of [
      [t.inked, t.glowA, 1, 0],
      [t.glowA, t.glowB, 0, 1],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.buffer);
      bindTexture(gl, 0, from.colours[0], blur.at("image"));
      gl.uniform2f(blur.at("direction"), x, y);
      drawFull();
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(screen.program);
    bindTexture(gl, 0, t.inked.colours[0], screen.at("dots"));
    bindTexture(gl, 1, t.glowB.colours[0], screen.at("glow"));
    gl.uniform2f(screen.at("size"), t.inked.width * cell, t.inked.height * cell);
    gl.uniform1f(screen.at("cell"), cell);
    gl.uniform1f(screen.at("scan"), 4 * ratio);
    drawFull();
  }

  function project(partName: string): ScreenPoint {
    const part = partNamed(partName);
    if (!last) return { x: 0, y: 0, depth: 1 };
    const { view, shift } = last;
    const p = part.at.map((v, i) => v + partData[part.index * 4 + i]);
    const [x, y, z] = [0, 1, 2].map((row) => view[row] * p[0] + view[4 + row] * p[1] + view[8 + row] * p[2] + view[12 + row]);
    const f = 1 / Math.tan(HALF_FOV);
    return {
      x: ((((x * f) / (width / height) / -z + shift[0]) * 0.5) + 0.5) * width,
      y: (0.5 - ((y * f) / -z + shift[1]) * 0.5) * height,
      depth: -z,
    };
  }

  function dispose() {
    for (const { vao, buffers } of loaded.values()) {
      gl.deleteVertexArray(vao);
      for (const b of buffers) gl.deleteBuffer(b);
    }
    if (targets) for (const target of Object.values(targets)) deleteTarget(gl, target);
    gl.deleteTexture(partTexture);
    gl.deleteBuffer(roadBuffer);
    gl.deleteVertexArray(roadVao);
    for (const { program } of [mesh, road, ink, blur, screen]) gl.deleteProgram(program);
    loaded.clear();
    targets = null;
  }

  gl.clearColor(0, 0, 0, 0);
  resize();
  return { addModel, has: (name) => loaded.has(name), resize, draw, project, view: viewOf, dispose };
}
