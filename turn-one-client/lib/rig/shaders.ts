/**
 * How a frame is drawn:
 *  1. MESH twice, at low resolution: solid parts, then parts shown only as an outline. Each writes
 *     brightness, a piece number, outline strength and presence, plus surface direction and depth.
 *  2. ROAD adds the track to the solid layer.
 *  3. INK turns both layers into lines and halftone dots.
 *  4. BLUR makes the glow.
 *  5. SCREEN enlarges each dot to `cell` pixels and adds glow and scan lines.
 */

// Textures default to low precision, which phones really use: depth and part positions need all of it.
const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** Ordered 4x4 pattern, 0 to 15. */
const BAYER = `const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
float bayer(ivec2 c) { return BAYER[(c.x & 3) + (c.y & 3) * 4]; }
`;

export const MESH_VERTEX = `${HEADER}
layout(location = 0) in vec3 position;
layout(location = 1) in float group;      // part in the low byte, piece of the part in the high byte
uniform mat4 view, projection;
uniform vec3 centre;
uniform float unit;
uniform vec2 shift;                       // moves the picture on screen without turning the camera
uniform float firstPart, layer, steer, wheelTurn;
uniform sampler2D partData;               // row 0: offset, solid. row 1: pivot, outline, shade, ink
uniform vec4 pivots[6];                   // xyz, and how far the road wheels have rolled
uniform mat3 lean;
uniform bool hasLook;                     // PU26 uses two piece numbers for its lit and dark surfaces
out vec3 seen;
out float piece, outline, shade, ink, look;

void main() {
  int part = int(mod(group, 256.) + firstPart + .5);
  vec4 moved = texelFetch(partData, ivec2(part, 0), 0);
  vec4 style = texelFetch(partData, ivec2(part, 1), 0);
  vec3 p = position * unit + centre;

  int pivot = int(style.x + .5);
  if (pivot == 5) {                       // steering wheel, about its own axis
    vec3 r = p - pivots[5].xyz;
    float c = cos(wheelTurn), s = sin(wheelTurn);
    p = vec3(r.x, c * r.y - s * r.z, s * r.y + c * r.z) + pivots[5].xyz;
  } else if (pivot > 0) {                 // road wheels roll, and the front ones steer
    vec3 r = p - pivots[pivot].xyz;
    float c = cos(pivots[pivot].w), s = sin(pivots[pivot].w);
    r = vec3(c * r.x + s * r.z, r.y, -s * r.x + c * r.z);
    if (pivot < 3) {
      float c2 = cos(steer), s2 = sin(steer);
      r = vec3(c2 * r.x - s2 * r.y, s2 * r.x + c2 * r.y, r.z);
    }
    p = r + pivots[pivot].xyz;
  }

  p += moved.xyz;
  vec3 hub = vec3(-1.6, 0., .2);
  p = lean * (p - hub) + hub;
  vec4 e = view * vec4(p, 1.);
  seen = e.xyz;
  piece = mod(float(part) * 37. + floor(group / 256.) * 11., 251.) + 2.;
  outline = style.y;
  shade = style.z;
  ink = style.w;
  look = hasLook ? floor(group / 256.) : 0.;
  gl_Position = projection * e;
  gl_Position.xy += shift * gl_Position.w;
  if ((layer < .5 ? moved.w : style.y) < .02) gl_Position = vec4(2., 2., 2., 1.);
}`;

export const MESH_FRAGMENT = `${HEADER}
in vec3 seen;
in float piece, outline, shade, ink, look;
uniform vec3 key, up;
uniform float layer;
layout(location = 0) out vec4 surface;    // brightness, piece, outline, presence and ink
layout(location = 1) out vec4 facing;

void main() {
  vec3 n = normalize(cross(dFdx(seen), dFdy(seen)));
  vec3 v = normalize(-seen);
  if (dot(n, v) < 0.) n = -n;
  float lit = max(dot(n, key), 0.);
  float rim = 1. - max(dot(n, v), 0.);
  float l = .78 * pow(lit, 2.1) + .5 * pow(rim, 2.6) * (.45 + .55 * max(dot(n, up), 0.)) + .05;
  if (look > 254.5) l = .72;
  else if (look > 253.5) l = .06;
  surface = vec4(min(l * shade, .72), floor(piece + .5) / 255., layer < .5 ? 0. : outline, .52 + .48 * ink);
  facing = vec4(n * .5 + .5, 1.);
}`;

export const ROAD_VERTEX = `${HEADER}
layout(location = 0) in vec3 start;
layout(location = 1) in vec3 end;
layout(location = 2) in vec2 corner;
layout(location = 3) in float brightness;
uniform mat4 view, projection;
uniform vec2 shift, resolution;
out float light;

void main() {
  vec4 a = view * vec4(start, 1.), b = view * vec4(end, 1.);
  float near = -.12;
  if (a.z > near && b.z > near) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (a.z > near) a = mix(b, a, (near - b.z) / (a.z - b.z));
  if (b.z > near) b = mix(a, b, (near - a.z) / (b.z - a.z));
  vec4 ca = projection * a, cb = projection * b;
  ca.xy += shift * ca.w;
  cb.xy += shift * cb.w;
  vec2 d = normalize((cb.xy / cb.w - ca.xy / ca.w) * resolution + 1e-5);
  vec4 c = corner.x < .5 ? ca : cb;
  c.xy += vec2(-d.y, d.x) * corner.y * 1.25 / resolution * c.w;
  gl_Position = c;
  light = brightness * clamp(1.6 + mix(a.z, b.z, corner.x) / 62., .12, 1.);
}`;

export const ROAD_FRAGMENT = `${HEADER}
in float light;
layout(location = 0) out vec4 surface;
layout(location = 1) out vec4 facing;
void main() { surface = vec4(light, 1., 0., 1.); facing = vec4(.5, .5, 1., 1.); }`;

/** One triangle that covers the screen. */
export const FULL_VERTEX = `${HEADER}
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

export const INK_FRAGMENT = `${HEADER}
uniform sampler2D solid, solidFacing, solidDepth, ghost, ghostFacing, ghostDepth;
uniform float fade, near, far;
out vec4 colour;                          // alpha: 1 for a line, .5 for a dot
${BAYER}
float metres(sampler2D depth, ivec2 c) {
  float x = texelFetch(depth, c, 0).r * 2. - 1.;
  return 2. * near * far / (far + near - x * (far - near));
}

/** A line wherever the piece, the depth or the surface direction changes. */
float edge(sampler2D surface, sampler2D facing, sampler2D depth, ivec2 c, ivec2 last) {
  vec4 a = texelFetch(surface, c, 0);
  float za = metres(depth, c), e = 0.;
  for (int i = 0; i < 2; i++) {
    ivec2 q = min(c + (i == 0 ? ivec2(1, 0) : ivec2(0, 1)), last);
    vec4 b = texelFetch(surface, q, 0);
    if (a.g > .995 || b.g > .995) continue;   // the road is lines already
    if (a.a + b.a < .5) continue;
    if ((a.a < .5) != (b.a < .5)) { e = max(e, 1.); continue; }
    if (abs(a.g - b.g) > .002) e = max(e, .9);
    float zb = metres(depth, q);
    if (abs(za - zb) > .03 * min(za, zb)) e = max(e, .95);
    if (dot(texelFetch(facing, c, 0).xyz * 2. - 1., texelFetch(facing, q, 0).xyz * 2. - 1.) < .62) e = max(e, .74);
  }
  return e;
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), last = textureSize(solid, 0) - 1;
  ivec2 right = min(c + ivec2(1, 0), last), above = min(c + ivec2(0, 1), last);
  vec4 a = texelFetch(solid, c, 0);
  float line = edge(solid, solidFacing, solidDepth, c, last);
  float thin = edge(ghost, ghostFacing, ghostDepth, c, last);
  bool road = a.g > .995;

  float light = a.a > .5 ? clamp((a.r - .1) / .72, 0., 1.) : 0.;
  float threshold = (bayer(c) + .5) / 16.;
  if (road) { light = a.r; threshold = (float((c.x + c.y) & 3) + .5) / 4.; }
  float ink = clamp((max(a.a, max(texelFetch(solid, right, 0).a, texelFetch(solid, above, 0).a)) - .52) / .48, 0., 1.);

  float on = 0., kind = .5;
  if (line > 0.) { on = line * ink; kind = 1.; }
  else if (light > threshold) on = road ? .9 : .86;
  else if (thin > 0. && a.a < .5) {
    on = thin * .42 * max(texelFetch(ghost, c, 0).b, texelFetch(ghost, min(c + 1, last), 0).b);
    kind = 1.;
  }
  if ((bayer(c >> 1) + (bayer(c) + .5) / 16.) / 16. >= fade) on = 0.;
  colour = vec4(vec3(.93, .905, .855) * on, on > 0. ? kind : 0.);
}`;

export const BLUR_FRAGMENT = `${HEADER}
uniform sampler2D image;
uniform vec2 direction, size;
out vec4 colour;
void main() {
  vec2 at = gl_FragCoord.xy / size;
  vec3 sum = vec3(0.);
  float total = 0.;
  for (int i = -6; i <= 6; i++) {
    float w = exp(-float(i * i) / 13.);
    sum += texture(image, at + direction * float(i) * 1.25 / size).rgb * w;
    total += w;
  }
  colour = vec4(sum / total, 1.);
}`;

export const SCREEN_FRAGMENT = `${HEADER}
uniform sampler2D dots, glow;
uniform vec2 size;
uniform float cell, scan;
out vec4 colour;
void main() {
  vec2 at = gl_FragCoord.xy / cell;
  vec4 drawn = texelFetch(dots, min(ivec2(at), textureSize(dots, 0) - 1), 0);
  float shape = drawn.a > .75 ? 1. : smoothstep(.56, .40, length(fract(at) - .5));
  vec3 light = drawn.rgb * shape * .92 + texture(glow, gl_FragCoord.xy / size).rgb * vec3(.62, .585, .53);
  light *= 1. - .13 * step(.5, fract(gl_FragCoord.y / scan));
  colour = vec4(light, clamp(max(light.r, max(light.g, light.b)), 0., 1.));
}`;
