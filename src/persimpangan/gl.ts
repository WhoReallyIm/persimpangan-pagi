// Pembantu WebGL2 kecil: program, mesh ber-instance, tekstur kanvas, dan target render.
export type GL = WebGL2RenderingContext;

export type Program = { use: () => void; set: (name: string, v: number | ArrayLike<number>) => void; tex: (name: string, unit: number, t: WebGLTexture) => void };

export function program(gl: GL, vs: string, fs: string): Program {
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}\n${src}`);
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Link: ${gl.getProgramInfoLog(p)}`);
  const info = new Map<string, { loc: WebGLUniformLocation; type: number }>();
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(p, i)!;
    info.set(u.name, { loc: gl.getUniformLocation(p, u.name)!, type: u.type });
  }
  return {
    use: () => gl.useProgram(p),
    set: (name, v) => {
      const u = info.get(name);
      if (!u) return;
      if (typeof v === "number") gl.uniform1f(u.loc, v);
      else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.loc, false, v as Float32Array);
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, v as number[]);
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, v as number[]);
      else gl.uniform4fv(u.loc, v as number[]);
    },
    tex: (name, unit, t) => {
      const u = info.get(name);
      if (!u) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(u.loc, unit);
    },
  };
}

export type Mesh = { vao: WebGLVertexArrayObject; count: number; instances: number; inst: WebGLBuffer | null };

/** Atribut: 0 posisi(3), 1 normal(3), 2 warna(3), 3 bobot goyang(1); instance: 4 xyz+skala, 5 rot, fase, tint. */
export type Geo = { pos: number[]; nrm: number[]; col: number[]; sway: number[] };

export function mesh(gl: GL, g: Geo, instances?: Float32Array): Mesh {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const attr = (loc: number, size: number, data: number[]) => {
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  attr(0, 3, g.pos);
  attr(1, 3, g.nrm);
  attr(2, 3, g.col);
  attr(3, 1, g.sway);
  const data = instances ?? new Float32Array([0, 0, 0, 1, 0, 0, 0.5]);
  const inst = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 28, 0);
  gl.vertexAttribDivisor(4, 1);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 28, 16);
  gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);
  return { vao, count: g.pos.length / 3, instances: data.length / 7, inst };
}

export function draw(gl: GL, m: Mesh): void {
  gl.bindVertexArray(m.vao);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.instances);
}

export function canvasTexture(gl: GL, canvas: HTMLCanvasElement, into?: WebGLTexture): WebGLTexture {
  const t = into ?? gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export type Target = { fbo: WebGLFramebuffer; color: WebGLTexture; depth: WebGLTexture | null; w: number; h: number };

function texture(gl: GL, w: number, h: number, internal: number, format: number, type: number, filter: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export function target(gl: GL, w: number, h: number, withDepth = false): Target {
  const color = texture(gl, w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
  const depth = withDepth ? texture(gl, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST) : null;
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  return { fbo, color, depth, w, h };
}

export function msaa(gl: GL, w: number, h: number, samples = 4): WebGLFramebuffer {
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  for (const [fmt, att] of [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
    const rb = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(samples, gl.getParameter(gl.MAX_SAMPLES) as number), fmt, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, rb);
  }
  return fbo;
}
