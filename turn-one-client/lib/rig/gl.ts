/** Thin helpers over WebGL2. Nothing here knows about cars. */
export type GL = WebGL2RenderingContext;

export interface Program {
  program: WebGLProgram;
  /** Location of a uniform; `null` is ignored by WebGL, so a name the compiler dropped is harmless. */
  at: (name: string) => WebGLUniformLocation | null;
}

export function createProgram(gl: GL, vertex: string, fragment: string): Program {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader failed to compile");
    return shader;
  };
  const program = gl.createProgram();
  const shaders = [compile(gl.VERTEX_SHADER, vertex), compile(gl.FRAGMENT_SHADER, fragment)];
  for (const s of shaders) gl.attachShader(program, s);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program failed to link");
  for (const s of shaders) gl.deleteShader(s);

  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at: (name) => {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name)!;
    },
  };
}

type Format = [internal: number, format: number, type: number];

export function createTexture(gl: GL, width: number, height: number, [internal, format, type]: Format, filter: number): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/** Something to draw into: colour textures, and depth for the 3D layers. */
export interface Target {
  buffer: WebGLFramebuffer;
  colours: WebGLTexture[];
  depth?: WebGLTexture;
  width: number;
  height: number;
}

export function createTarget(gl: GL, width: number, height: number, colours: number, withDepth: boolean, filter: number): Target {
  const rgba: Format = [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  const textures = Array.from({ length: colours }, (_, i) => {
    const texture = createTexture(gl, width, height, rgba, filter);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
    return texture;
  });
  gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  let depth: WebGLTexture | undefined;
  if (withDepth) {
    depth = createTexture(gl, width, height, [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  }
  return { buffer, colours: textures, depth, width, height };
}

export function deleteTarget(gl: GL, target: Target) {
  gl.deleteFramebuffer(target.buffer);
  for (const texture of target.colours) gl.deleteTexture(texture);
  if (target.depth) gl.deleteTexture(target.depth);
}

export function bindTexture(gl: GL, unit: number, texture: WebGLTexture, location: WebGLUniformLocation | null) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(location, unit);
}
