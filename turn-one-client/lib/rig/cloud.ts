import type { ModelMesh } from "./codec";
import { buildShape, KIND, TRACK_X, TRACK_Y, write, type Board, type Shape, type ShapeName } from "./dots";
import { createProgram } from "./gl";
import { LAP } from "@/lib/lap/sample";
import {
  chain,
  clamp,
  HALF_FOV,
  mix,
  perspective,
  rotateX,
  rotateY,
  rotateZ,
  scale,
  seededRandom,
  smooth,
  translate,
  type Mat4,
} from "./math";
import type { Vec2, Vec3 } from "./types";

/** Distance from the camera to the plane the shapes stand on. */
const DISTANCE = 6.3;

const VERTEX = `#version 300 es
precision highp float;
in vec4 fromPlace, toPlace, fromColour, toColour;
in vec2 seed;
uniform mat4 fromModel, toModel, projection;
uniform vec2 fromShift, toShift, kind, size;
uniform vec3 fromEffect, toEffect, fromRunner, toRunner;
uniform float progress, time, pixels, alpha;
out vec4 colour;

float ease(float x) { return x < .5 ? 4. * x * x * x : 1. - pow(-2. * x + 2., 3.) / 2.; }

/** What is special about a shape; p.w is the number stored with each dot. */
void effect(inout vec4 p, inout vec4 c, float kind, vec3 e, vec3 runner) {
  if (kind > ${KIND.lap}. - .5 && kind < ${KIND.lap}. + .5) {            // lap: a light runs around it
    if (e.y < .5) return;
    c.rgb = max(c.rgb, vec3(max(0., 1. - distance(p.xy, runner.xy) / e.x) * .95));
    float behind = runner.z - p.w;
    if (p.w >= 0. && behind > 0. && behind < .06) {
      float k = 1. - behind / .06;
      c.rgb = mix(c.rgb, vec3(1.), k * .75);
      c.a *= 1. + k * .35;
    }
  } else if (kind > ${KIND.wall}. - .5 && kind < ${KIND.wall}. + .5) {   // wall: grows, and dims away from one corner
    p.z *= e.x;
    float away = abs(p.w - e.y);
    away = min(away, 1. - away);
    float dim = smoothstep(.045, .1, away) * e.z;
    c.rgb *= 1. - .9 * dim;
    c.a *= 1. - .5 * dim;
  } else if (kind > ${KIND.lights}. - .5) {                              // lights: one more pair at a time
    if (p.w > -.5 && p.w < e.x - .001) {
      float k = clamp(e.x - p.w, 0., 1.);
      c.rgb = mix(c.rgb, vec3(1., .09, .13), k);
      c.a *= 1. + k * .3;
    }
  }
}

void main() {
  vec4 a = fromPlace, b = toPlace, ca = fromColour, cb = toColour;
  effect(a, ca, kind.x, fromEffect, fromRunner);
  effect(b, cb, kind.y, toEffect, toRunner);
  ca.a *= size.x;
  cb.a *= size.y;
  float k = ease(clamp((progress - seed.y * .42) / .58, 0., 1.));
  vec3 p = mix((fromModel * vec4(a.xyz, 1.)).xyz, (toModel * vec4(b.xyz, 1.)).xyz, k);
  float air = sin(3.14159 * k);
  vec3 drift = vec3(sin(seed.x * 91. + time * .9), sin(seed.x * 47. + time * .7 + 1.), cos(seed.x * 73. + time * .8));
  p += air * (vec3(.35 * (seed.x - .5), .34 * (seed.x - .3), .55 * seed.x) + drift * .2);
  gl_Position = projection * vec4(p.xy, p.z - ${DISTANCE}, 1.);
  gl_Position.xy += mix(fromShift, toShift, k) * gl_Position.w;
  colour = mix(ca, cb, k);
  float s = pixels * max(colour.a, air * .012) / gl_Position.w;
  colour.a = alpha * min(1., s);
  gl_PointSize = max(1., s);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec4 colour;
out vec4 result;
void main() {
  float a = smoothstep(.5, .34, length(gl_PointCoord - .5)) * colour.a;
  result = vec4(colour.rgb * vec3(1., .975, .925) * a, a);
}`;

/** Everything about this moment that decides where the shapes are. */
export interface CloudState {
  width: number;
  height: number;
  narrow: boolean;
  mouse: Vec2;
  /** Seconds, stops while motion is paused. */
  time: number;
  /** Lap sample the light is at, or null while it is off. */
  runner: number | null;
  /** The camera along the speed wall: 0 the whole lap, 0.5 at T8, 1 at T1. */
  wallProgress: number;
  /** How far the wall has grown out of the track. */
  wallRise: number;
  wallSpins: boolean;
  /** How many of the five start lights are on. */
  lit: number;
  /** The car's camera, so the car made of dots lies over the drawn one. */
  car: { view: Mat4; shift: Vec2 };
}

interface Placement {
  model: Mat4;
  shift: Vec2;
  /** Dots keep their size relative to the shape. */
  size: number;
  effect: Vec3;
  runner: Vec3;
}

const NONE: Vec3 = [0, 0, 0];

/** Where the camera stands over the wall: x, y, zoom, tilt, turn. */
const WALL_STOPS = [
  [0, 0, 0.9, -0.98, 0],
  [TRACK_X[553] - 0.05, TRACK_Y[553] + 0.06, 4.1, -1.12, -0.62],
  [TRACK_X[70], TRACK_Y[70], 4.1, -1.12, -0.5],
];

/** Boards stand to one side of the text and face it. */
const BOARDS: Partial<Record<ShapeName, { fit: number; x: number; turn: number }>> = {
  led: { fit: 0.94, x: -0.44, turn: 0.34 },
  tower: { fit: 0.92, x: 0.42, turn: -0.34 },
  price: { fit: 0.96, x: 0.46, turn: -0.34 },
  year: { fit: 0.92, x: 0.44, turn: -0.34 },
};

export function placeShape(name: ShapeName, s: CloudState): Placement {
  const aspect = s.width / s.height;
  const fit = (room: number, onPhone: number) => (s.narrow ? Math.min(1, aspect * onPhone) : Math.min(1, aspect / room));
  const [mx, my] = s.mouse;
  const beside = (x: number, y = 0, phone = 0.36): Vec2 => (s.narrow ? [0, phone] : [x, y]);

  if (name === "car") {
    return { model: chain(translate(0, 0, DISTANCE), s.car.view), shift: s.car.shift, size: 1, effect: NONE, runner: NONE };
  }
  if (name === "lap") {
    const size = fit(1.7, 1.02);
    return {
      model: chain(rotateX(-0.26 + my * 0.05), rotateY(mx * 0.07), scale(0.86 * size)),
      shift: beside(0.38),
      size,
      effect: [0.3, s.runner === null ? 0 : 1, 0],
      runner: s.runner === null ? NONE : [TRACK_X[s.runner], TRACK_Y[s.runner], s.runner / LAP.n],
    };
  }
  if (name === "wall") {
    const p = clamp(s.wallProgress) * 2;
    const leg = Math.min(1, Math.floor(p));
    const k = smooth(p - leg);
    const [x, y, stop, tilt, turn] = WALL_STOPS[leg].map((v, i) => mix(v, WALL_STOPS[leg + 1][i], k));
    // Pull back on the way from one corner to the next.
    const zoom = stop * (leg ? 1 - 0.42 * Math.sin(Math.PI * k) : 1);
    const size = fit(1.7, 1.02);
    const spin = s.wallSpins ? Math.sin(s.time * 0.16) * 0.35 : 0;
    return {
      model: chain(
        rotateX(tilt + my * 0.04),
        rotateZ(turn + mx * 0.06 + spin),
        scale(0.86 * size * zoom),
        translate(-x, -y, -0.18 * clamp(zoom - 1)),
      ),
      shift: beside(0.4, -0.06, 0.3),
      size: size * Math.sqrt(zoom),
      effect: [s.wallRise, p < 1 ? 0.945 : (0.945 + 0.175 * smooth(p - 1)) % 1, smooth(p * 1.6 - 0.5)],
      runner: NONE,
    };
  }
  if (name === "lights") {
    const size = fit(1.7, 1.02);
    return {
      model: chain(rotateX(-0.05 + my * 0.05), rotateY(mx * 0.1), scale((s.narrow ? 0.8 : 1.02) * size)),
      shift: s.narrow ? [0, 0.42] : [0, 0.3],
      size,
      effect: [s.lit, 0, 0],
      runner: NONE,
    };
  }
  const board = BOARDS[name]!;
  const size = fit(1.9, 0.93);
  return {
    model: chain(rotateX(0.04 + my * 0.05), rotateY((s.narrow ? 0.4 : 1) * board.turn + mx * 0.09), scale(board.fit * size)),
    shift: beside(board.x),
    size,
    effect: NONE,
    runner: NONE,
  };
}

export interface Cloud {
  /** Builds a shape if it isn't there yet. The car needs its mesh first; false until it can be drawn. */
  prepare: (name: ShapeName, car?: ModelMesh) => boolean;
  has: (name: ShapeName) => boolean;
  board: (name: "led" | "tower" | "price" | "year") => Board | null;
  resize: () => void;
  draw: (from: ShapeName, to: ShapeName, progress: number, alpha: number, state: CloudState) => void;
  dispose: () => void;
}

/** Half as many on a phone: they are drawn smaller there anyway. */
export const dotCount = (narrow: boolean) => (narrow ? 17000 : 32000);

/** Returns null when the browser has no WebGL2. */
export function createCloud(canvas: HTMLCanvasElement, count: number): Cloud | null {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!context) return null;
  const gl = context;
  const { program, at } = createProgram(gl, VERTEX, FRAGMENT);
  gl.useProgram(program);

  const inputs = ["fromPlace", "fromColour", "toPlace", "toColour", "seed"].map((name) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    return location;
  });
  const toBuffer = (data: Float32Array) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    return buffer;
  };
  const random = seededRandom(11);
  const seeds = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) seeds.set([random(), clamp((i / count) * 0.75 + random() * 0.25)], i * 2);
  const seedBuffer = toBuffer(seeds);

  const shapes = new Map<ShapeName, { shape: Shape; positions: WebGLBuffer; colours: WebGLBuffer }>();
  let projection: Mat4 = new Float32Array(16);
  let isClear = false;

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const clear = () => {
    if (!isClear) gl.clear(gl.COLOR_BUFFER_BIT);
    isClear = true;
  };

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [width, height] = [canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight];
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width === w && canvas.height === h && projection[0]) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    projection = perspective(width / height, 0.1, 60);
    isClear = false;
  }

  function prepare(name: ShapeName, car?: ModelMesh) {
    if (shapes.has(name)) return true;
    const shape = buildShape(name, count, car);
    if (!shape) return false;
    shapes.set(name, { shape, positions: toBuffer(shape.positions), colours: toBuffer(shape.colours) });
    return true;
  }

  function draw(from: ShapeName, to: ShapeName, progress: number, alpha: number, state: CloudState) {
    const [a, b] = [shapes.get(from), shapes.get(to)];
    if (alpha <= 0.01 || !a || !b) return clear();
    gl.clear(gl.COLOR_BUFFER_BIT);
    isClear = false;
    for (const { shape, colours } of [a, b]) {
      if (!shape.changed) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, colours);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, shape.colours);
      shape.changed = false;
    }
    [a.positions, a.colours, b.positions, b.colours, seedBuffer].forEach((buffer, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(inputs[i], i < 4 ? 4 : 2, gl.FLOAT, false, 0, 0);
    });
    const [p, q] = [placeShape(from, state), placeShape(to, state)];
    gl.uniformMatrix4fv(at("fromModel"), false, p.model);
    gl.uniformMatrix4fv(at("toModel"), false, q.model);
    gl.uniformMatrix4fv(at("projection"), false, projection);
    gl.uniform2f(at("fromShift"), p.shift[0], p.shift[1]);
    gl.uniform2f(at("toShift"), q.shift[0], q.shift[1]);
    gl.uniform2f(at("kind"), a.shape.kind, b.shape.kind);
    gl.uniform2f(at("size"), p.size, q.size);
    gl.uniform3f(at("fromEffect"), ...p.effect);
    gl.uniform3f(at("toEffect"), ...q.effect);
    gl.uniform3f(at("fromRunner"), ...p.runner);
    gl.uniform3f(at("toRunner"), ...q.runner);
    gl.uniform1f(at("progress"), progress);
    gl.uniform1f(at("time"), state.time);
    gl.uniform1f(at("alpha"), alpha);
    gl.uniform1f(at("pixels"), canvas.height / Math.tan(HALF_FOV) / 2);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  resize();
  return {
    prepare,
    has: (name) => shapes.has(name),
    board: (name) => (shapes.get(name)?.shape as Board | undefined) ?? null,
    resize,
    draw,
    dispose: () => {
      for (const { positions, colours } of shapes.values()) {
        gl.deleteBuffer(positions);
        gl.deleteBuffer(colours);
      }
      gl.deleteBuffer(seedBuffer);
      gl.deleteProgram(program);
      shapes.clear();
    },
  };
}

/** Where a point of the lap is on screen, CSS pixels. */
export function projectSample(sample: number, state: CloudState): Vec2 {
  const { model: m, shift } = placeShape("lap", state);
  const [x, y] = [TRACK_X[sample], TRACK_Y[sample]];
  const [px, py, pz] = [0, 1, 2].map((row) => m[row] * x + m[4 + row] * y + m[12 + row]);
  const f = 1 / Math.tan(HALF_FOV);
  const depth = DISTANCE - pz;
  return [
    (((px * f) / (state.width / state.height) / depth + shift[0]) * 0.5 + 0.5) * state.width,
    (0.5 - ((py * f) / depth + shift[1]) * 0.5) * state.height,
  ];
}

/* ---------- what the boards say ---------- */

/** A line of the leaderboard: place, driver, time. */
export type TowerRow = [place: string, driver: string, time: string, isYou?: boolean];
const TOWER_ROWS = 4;
/** Letters that fit between the place and the time. */
const TOWER_NAME = 11;

export const paintGap = (board: Board, text: string, colour: string) =>
  board.paint((c, columns) => write(c, text, columns / 2, 37, 42, colour, "center"));

export const paintTower = (board: Board, rows: TowerRow[], highlight: boolean) =>
  board.paint((c, columns) =>
    rows.slice(0, TOWER_ROWS).forEach(([place, driver, time, isYou], i) => {
      const y = 18 + i * 20.5;
      const colour = !isYou ? "#a8a8a8" : highlight ? "#ff2b3f" : "#ffffff";
      const name = driver.length > TOWER_NAME ? `${driver.slice(0, TOWER_NAME - 1).trimEnd()}.` : driver;
      write(c, place, 4, y, 21, colour, "left", 600);
      write(c, name.toUpperCase(), 29, y, 21, colour, "left", 600);
      write(c, time, columns - 4, y, 21, colour, "right", 600);
    }),
  );

export const paintPrice = (board: Board, text: string) =>
  board.paint((c, columns) => write(c, text, columns / 2, 53, 64, "#ffffff", "center"));

export const paintYear = (board: Board, text: string) =>
  board.paint((c, columns) => write(c, text, columns / 2, 43, 50, "#ffffff", "center"));
