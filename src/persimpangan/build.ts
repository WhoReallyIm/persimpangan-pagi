// Geometri dunia: medan, lubang, rumput, ilalang, batu, bunga, pohon, penutup lubang.
import type { Geo } from "./gl";
import { height, HOLE, HOLE_R, type Plant } from "./layout";
import { add, cross, norm, rng, sub, type V3 } from "./math";

export const geo = (): Geo => ({ pos: [], nrm: [], col: [], sway: [] });

export function hex(h: string): V3 {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function vert(g: Geo, p: V3, n: V3, c: V3, s = 0): void {
  g.pos.push(...p);
  g.nrm.push(...n);
  g.col.push(...c);
  g.sway.push(s);
}

function tri(g: Geo, a: V3, b: V3, c: V3, col: V3, sway: V3 = [0, 0, 0], n?: V3): void {
  const nn = n ?? norm(cross(sub(b, a), sub(c, a)));
  vert(g, a, nn, col, sway[0]);
  vert(g, b, nn, col, sway[1]);
  vert(g, c, nn, col, sway[2]);
}

export function instances(list: Plant[]): Float32Array {
  const out = new Float32Array(list.length * 7);
  list.forEach((p, i) => out.set([p.p[0], p.p[1], p.p[2], p.s, p.rot, p.phase, p.tint], i * 7));
  return out;
}

export function terrain(): Geo {
  const g = geo();
  const axis = (from: number, to: number, fine0: number, fine1: number) => {
    const out: number[] = [];
    let x = from;
    while (x < to) {
      out.push(x);
      x += x > fine0 && x < fine1 ? 0.45 : 1.6;
    }
    out.push(to);
    return out;
  };
  const xs = axis(-110, 112, -12, 14);
  const zs = axis(-180, 70, -66, 16);
  const p = (x: number, z: number): V3 => [x, height(x, z), z];
  const n = (x: number, z: number): V3 => norm([height(x - 0.3, z) - height(x + 0.3, z), 0.6, height(x, z - 0.3) - height(x, z + 0.3)]);
  const c: V3 = [1, 1, 1];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const q = [[xs[i], zs[j]], [xs[i], zs[j + 1]], [xs[i + 1], zs[j + 1]], [xs[i + 1], zs[j]]];
      for (const k of [0, 1, 2, 0, 2, 3]) vert(g, p(q[k][0], q[k][1]), n(q[k][0], q[k][1]), c);
    }
  return g;
}

/** Dinding dan dasar lubang, berlapis tanah makin gelap ke bawah. */
export function pit(): Geo {
  const g = geo();
  const N = 28;
  const r = rng(5);
  const layers: [number, string][] = [[0, "#6a4a34"], [-0.16, "#4a3228"], [-0.6, "#2e1f24"], [-1.4, "#1d131c"], [-2.6, "#100a12"]];
  const radius = (i: number, l: number) => HOLE_R * (1.02 - l * 0.02 + 0.07 * Math.sin(i * 2.3 + l) * (l ? 1 : 0.3));
  const at = (i: number, l: number): V3 => {
    const a = ((i % N) / N) * Math.PI * 2;
    return [HOLE[0] + Math.cos(a) * radius(i % N, l), layers[l][0], HOLE[2] + Math.sin(a) * radius(i % N, l)];
  };
  for (let l = 0; l < layers.length - 1; l++)
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      const nn: V3 = [-Math.cos(a), 0.25, -Math.sin(a)];
      const col = hex(layers[l][1]);
      const k = 0.9 + r() * 0.2;
      const shaded: V3 = [col[0] * k, col[1] * k, col[2] * k];
      tri(g, at(i, l), at(i + 1, l + 1), at(i, l + 1), shaded, [0, 0, 0], nn);
      tri(g, at(i, l), at(i + 1, l), at(i + 1, l + 1), shaded, [0, 0, 0], nn);
    }
  for (let i = 0; i < N; i++) tri(g, [HOLE[0], -2.6, HOLE[2]], at(i + 1, 4), at(i, 4), hex("#140d16"), [0, 0, 0], [0, 1, 0]);
  return g;
}

/** Rumpun bilah melengkung setinggi 1 satuan. plumes = pucuk benih ilalang. */
export function clump(seed: number, blades: number, width: number, spread: number, color: string, plumes = 0): Geo {
  const g = geo();
  const r = rng(seed);
  const base = hex(color);
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2;
    const root: V3 = [Math.cos(a) * r() * spread, 0, Math.sin(a) * r() * spread];
    const h = 0.62 + r() * 0.38;
    const lean = 0.1 + r() * 0.34;
    const dir: V3 = [Math.cos(a), 0, Math.sin(a)];
    const side: V3 = [-dir[2] * width, 0, dir[0] * width];
    const k = 0.85 + r() * 0.3;
    const col: V3 = [base[0] * k, base[1] * k, base[2] * k];
    const pt = (t: number): V3 => [root[0] + dir[0] * lean * t * t, h * (t - 0.18 * t * t * t), root[2] + dir[2] * lean * t * t];
    const nrm = norm([dir[0] * 0.5, 0.85, dir[2] * 0.5]);
    const S = 3;
    for (let s = 0; s < S; s++) {
      const t0 = s / S;
      const t1 = (s + 1) / S;
      const w0 = 1 - t0 * 0.85;
      const w1 = s === S - 1 ? 0 : 1 - t1 * 0.85;
      const A = add(pt(t0), [side[0] * w0, 0, side[2] * w0]);
      const B = add(pt(t0), [-side[0] * w0, 0, -side[2] * w0]);
      const C = add(pt(t1), [-side[0] * w1, 0, -side[2] * w1]);
      const D = add(pt(t1), [side[0] * w1, 0, side[2] * w1]);
      const s0 = t0 * t0 * h;
      const s1 = t1 * t1 * h;
      tri(g, A, B, C, col, [s0, s0, s1], nrm);
      tri(g, A, C, D, col, [s0, s1, s1], nrm);
    }
    if (b < plumes) {
      const tip = pt(1);
      const top = add(tip, [dir[0] * 0.04, 0.13, dir[2] * 0.04]);
      const seedCol = hex("#c9b172");
      for (const sd of [side, [dir[0] * width, 0, dir[2] * width] as V3]) {
        const m: V3 = add(tip, [dir[0] * 0.02, 0.06, dir[2] * 0.02]);
        const L = add(m, [sd[0] * 0.8, 0, sd[2] * 0.8]);
        const R = add(m, [-sd[0] * 0.8, 0, -sd[2] * 0.8]);
        tri(g, tip, L, top, seedCol, [h, h * 1.05, h * 1.15], nrm);
        tri(g, tip, top, R, seedCol, [h, h * 1.15, h * 1.05], nrm);
      }
    }
  }
  return g;
}

/** Bola icosa bergerigi: batu & tajuk pohon. smooth = normal halus (agar tinta inverted-hull rapat). */
export function blob(g: Geo, center: V3, rx: number, ry: number, rz: number, color: string, seed: number, jitter: number, detail = 1, sway = 0): Geo {
  const t = (1 + Math.sqrt(5)) / 2;
  const v: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => norm(p as V3));
  let faces: V3[][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => v[i]));
  for (let d = 0; d < detail; d++) {
    faces = faces.flatMap(([a, b, c]) => {
      const ab = norm(add(a, b));
      const bc = norm(add(b, c));
      const ca = norm(add(c, a));
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
  }
  const col = hex(color);
  const wob = (p: V3) => 1 + jitter * Math.sin(p[0] * 5.1 + seed) * Math.sin(p[1] * 4.3 + seed * 2) + jitter * 0.7 * Math.sin(p[2] * 6.7 + seed * 3);
  for (const f of faces) {
    for (const p of f) {
      const k = wob(p);
      vert(g, [center[0] + p[0] * rx * k, center[1] + p[1] * ry * k, center[2] + p[2] * rz * k], norm([p[0] / rx, p[1] / ry, p[2] / rz]), col, sway);
    }
  }
  return g;
}

export const rock = (seed: number, color: string): Geo => blob(geo(), [0, 0.42, 0], 1, 0.66, 0.85, color, seed, 0.16, 1);

export function trunk(g: Geo, h: number, r0: number, r1: number, color: string): Geo {
  const col = hex(color);
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const b = ((i + 1) / N) * Math.PI * 2;
    const p = (ang: number, y: number, r: number): V3 => [Math.cos(ang) * r, y, Math.sin(ang) * r];
    const n = (ang: number): V3 => [Math.cos(ang), 0, Math.sin(ang)];
    for (const [ang, y, r] of [[a, 0, r0], [b, h, r1], [b, 0, r0], [a, 0, r0], [a, h, r1], [b, h, r1]]) vert(g, p(ang, y, r), n(ang), col);
  }
  return g;
}

export function tree(): Geo {
  const g = trunk(geo(), 2.2, 0.24, 0.13, "#6e4a36");
  blob(g, [0, 3.0, 0], 1.45, 1.15, 1.35, "#6f9450", 1, 0.13, 2, 0.03);
  blob(g, [-0.9, 2.45, 0.35], 0.95, 0.75, 0.9, "#5f8449", 4, 0.14, 2, 0.02);
  blob(g, [0.95, 2.55, -0.2], 0.9, 0.72, 0.85, "#7ea056", 7, 0.14, 2, 0.02);
  blob(g, [0.15, 3.85, 0.05], 0.85, 0.7, 0.8, "#8aab5c", 9, 0.13, 2, 0.04);
  return g;
}

export function flower(petal: string): Geo {
  const g = geo();
  const stem = hex("#6c8c46");
  tri(g, [-0.03, 0, 0], [0.03, 0, 0], [0, 1, 0], stem, [0, 0, 0.9], [0, 1, 0]);
  const c = hex(petal);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = a + 0.75;
    tri(g, [0, 1.02, 0], [Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22], [Math.cos(b) * 0.22, 1, Math.sin(b) * 0.22], c, [0.9, 0.9, 0.9], [0, 1, 0]);
  }
  return g;
}

/** Bibir lubang: gundukan tanah rendah bergerigi dan gumpalan tanah. */
export function lip(): Geo {
  const g = geo();
  const r = rng(61);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r() * 0.08;
    const d = HOLE_R + 0.03 + r() * 0.09;
    const s = 0.045 + r() * 0.065;
    blob(g, [HOLE[0] + Math.cos(a) * d, 0, HOLE[2] + Math.sin(a) * d], s * 1.3, s * 0.55, s, ["#7b5b3f", "#5f4432", "#92714e"][i % 3], i, 0.25);
  }
  return g;
}

/** Anyaman rumput kering & daun yang menyamarkan lubang. Tiap keping jatuh terpisah. */
export function coverPieces(): { geo: Geo; at: V3 }[] {
  const r = rng(77);
  const out: { geo: Geo; at: V3 }[] = [];
  const colors = ["#8c9a50", "#a39a55", "#778c46", "#b2a263", "#6f8444"];
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * HOLE_R * 0.98;
    const at: V3 = [HOLE[0] + Math.cos(a) * d, 0.012 + r() * 0.035, HOLE[2] + Math.sin(a) * d];
    const g = geo();
    const col = hex(colors[(r() * colors.length) | 0]);
    const rot = r() * 6.28;
    const len = 0.2 + r() * 0.22;
    const w = 0.06 + r() * 0.07;
    const u: V3 = [Math.cos(rot) * len, (r() - 0.5) * 0.03, Math.sin(rot) * len];
    const s: V3 = [-Math.sin(rot) * w, 0, Math.cos(rot) * w];
    tri(g, [-u[0], -u[1], -u[2]], s, u, col, [0, 0, 0], [0, 1, 0]);
    tri(g, [-u[0], -u[1], -u[2]], u, [-s[0], 0, -s[2]], col, [0, 0, 0], [0, 1, 0]);
    out.push({ geo: g, at });
  }
  // alas gelap-kehijauan agar lubang benar-benar tersamar
  const base = geo();
  const col = hex("#748546");
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const b = ((i + 1) / 20) * Math.PI * 2;
    tri(base, [0, 0, 0], [Math.cos(b) * HOLE_R * 1.03, 0, Math.sin(b) * HOLE_R * 1.03], [Math.cos(a) * HOLE_R * 1.03, 0, Math.sin(a) * HOLE_R * 1.03], col, [0, 0, 0], [0, 1, 0]);
  }
  out.push({ geo: base, at: [HOLE[0], 0.008, HOLE[2]] });
  return out;
}
