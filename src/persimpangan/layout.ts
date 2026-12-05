// Tata dunia: jalur, lubang, tinggi medan, sebaran vegetasi & batu. Murni, bisa diuji di Node.
import { clamp, rng, type V3 } from "./math";
import { actorsAt, cameraAt, SHOTS } from "./story";

export const HOLE: V3 = [-2.1, 0, -22.5];
export const HOLE_R = 0.75;
export const DEST: V3 = [-4, 0, -56];
export const TRUNK: [number, number][] = [[0, 16], [0, 0]];
export const LEFT: [number, number][] = [[0, 0], [-0.8, -2], [-1.3, -6], [-2.1, -22.5], [-4, -56]];
export const RIGHT: [number, number][] = [[0, 0], [0.8, -2], [2.2, -6], [7, -16], [7, -28], [4, -44], [-4, -56]];
export const AFTER: [number, number][] = [[-4, -56], [-4.5, -66]];
export const PATHS = [TRUNK, LEFT, RIGHT, AFTER];
export const PATH_HALF = 0.68;
export const HILL = { x: 1.5, z: -33, r: 4.6, h: 2.7 };

export function segDist(x: number, z: number, line: [number, number][]): number {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
export const pathDist = (x: number, z: number) => Math.min(...PATHS.map((p) => segDist(x, z, p)));

const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function height(x: number, z: number): number {
  const r = Math.hypot(x - HILL.x, z - HILL.z) / HILL.r;
  const knoll = r < 1 ? HILL.h * (1 - r * r) ** 2 : 0;
  // perbukitan jauh di sekeliling arena
  const out = Math.max(ss(18, 48, Math.abs(x - 1)), ss(72, 108, -z), ss(34, 60, z));
  const roll = 5.5 + 3.2 * Math.sin(x * 0.071 + 1.3) + 2.4 * Math.sin(z * 0.093 + x * 0.031) + 1.2 * Math.sin((x + z) * 0.19);
  const bumps = (Math.sin(x * 0.83) * Math.sin(z * 0.71) + Math.sin(x * 0.37 + z * 0.29)) * 0.07 * ss(1.2, 4, pathDist(x, z));
  return knoll + out * Math.max(0, roll) + bumps;
}

export type Plant = { p: V3; s: number; rot: number; phase: number; tint: number };

// ── jarak aman & garis pandang ─────────────────────────
type View = { cam: V3; targets: V3[] };
let views: View[] | null = null;
function allViews(): View[] {
  if (views) return views;
  views = [];
  SHOTS.forEach((s, i) => {
    for (let k = 0; k <= 10; k++) {
      const f = s.a + ((s.b - s.a - 1) * k) / 10;
      const cam = cameraAt(i, f).pos;
      const targets: V3[] = [];
      for (const a of actorsAt(i, f)) {
        const y = Math.max(0, a.pos[1]);
        const insert = s.id === "2D" || s.id === "3A";
        const hs = insert ? [0.12, 0.45] : a.action === "duduk" ? [0.2, 0.75] : [0.55, 1.0, 1.5];
        // kiri, tengah, kanan badan terhadap lensa
        const sx = cam[2] - a.pos[2];
        const sz = a.pos[0] - cam[0];
        const n = Math.hypot(sx, sz) || 1;
        for (const h of hs) for (const w of [-0.3, 0, 0.3]) targets.push([a.pos[0] + (sx / n) * w, y + h, a.pos[2] + (sz / n) * w]);
      }
      if (s.id[0] === "1") targets.push([-1.4, 0.15, -8], [2.4, 0.15, -8]); // kedua mulut jalur terbaca
      views!.push({ cam, targets });
    }
  });
  return views;
}

/** true bila tanaman setinggi h berjari-jari r terlalu dekat lensa atau menutup subjek. */
export function blocks(x: number, z: number, y0: number, h: number, r: number, minLens = 2): boolean {
  for (const v of allViews()) {
    const [cx, cy, cz] = v.cam;
    if (cy < y0 + h + 1 && Math.hypot(x - cx, z - cz) < minLens + r) return true;
    for (const t of v.targets) {
      const dx = t[0] - cx;
      const dz = t[2] - cz;
      const u = clamp(((x - cx) * dx + (z - cz) * dz) / (dx * dx + dz * dz || 1), 0, 0.97);
      if (Math.hypot(x - cx - dx * u, z - cz - dz * u) < r && cy + (t[1] - cy) * u < y0 + h) return true;
    }
  }
  return false;
}

function scatter(seed: number, count: number, pick: (r: () => number) => [number, number], ok: (x: number, z: number, s: number) => boolean, size: [number, number]): Plant[] {
  const r = rng(seed);
  const out: Plant[] = [];
  for (let tries = 0; out.length < count && tries < count * 12; tries++) {
    const [x, z] = pick(r);
    const s = size[0] + r() * (size[1] - size[0]);
    if (!ok(x, z, s)) continue;
    out.push({ p: [x, height(x, z), z], s, rot: r() * Math.PI * 2, phase: r() * Math.PI * 2, tint: r() });
  }
  return out;
}

const nearHole = (x: number, z: number) => Math.hypot(x - HOLE[0], z - HOLE[2]);
const area = (x0: number, x1: number, z0: number, z1: number) => (r: () => number): [number, number] => [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)];
const along = (line: [number, number][], from: number, to: number) => (r: () => number): [number, number] => {
  const i = Math.floor(r() * (line.length - 1));
  const t = r();
  const x = line[i][0] + (line[i + 1][0] - line[i][0]) * t;
  const z = line[i][1] + (line[i + 1][1] - line[i][1]) * t;
  const side = r() < 0.5 ? -1 : 1;
  return [x + side * (from + r() * (to - from)), z + (r() - 0.5)];
};

export function makeLayout() {
  const clear = (x: number, z: number, margin: number) => pathDist(x, z) > PATH_HALF + margin && nearHole(x, z) > HOLE_R + 0.1;

  const short = [
    ...scatter(11, 9000, area(-14, 17, -64, 16), (x, z) => clear(x, z, 0.05), [0.12, 0.3]),
    ...scatter(12, 3000, area(-42, 44, -105, 30), (x, z) => clear(x, z, 0.1), [0.25, 0.6]),
    ...scatter(13, 1400, along(LEFT, 0.7, 1.4), (x, z) => clear(x, z, -0.02), [0.12, 0.34]),
    ...scatter(14, 1000, along(RIGHT, 0.7, 1.3), (x, z) => clear(x, z, -0.02), [0.1, 0.24]),
  ];
  const tallOk = (x: number, z: number, s: number) => clear(x, z, 0.25) && !blocks(x, z, 0, s * 1.05, 0.15 + s * 0.45);
  const reeds = [
    ...scatter(21, 1100, along(LEFT, 0.95, 3.2), (x, z, s) => z < -4 && segDist(x, z, RIGHT) > 2 && tallOk(x, z, s), [0.95, 1.7]),
    ...scatter(22, 230, (r) => {
      const a = r() * Math.PI * 2;
      const d = HOLE_R + 0.25 + r() * 1.6;
      return [HOLE[0] + Math.cos(a) * d, HOLE[2] + Math.sin(a) * d];
    }, tallOk, [0.75, 1.45]),
    ...scatter(23, 650, area(-16, 18, -66, 14), (x, z, s) => pathDist(x, z) > 2.4 && tallOk(x, z, s), [0.5, 1.15]),
  ];
  // ilalang rendah di sisi jalur: lapisan latar depan yang hanya menutup kaki
  const edge = scatter(24, 900, along(LEFT, 0.8, 1.7), (x, z, s) => clear(x, z, 0.05) && !blocks(x, z, 0, s, 0.1 + s * 0.4), [0.35, 0.75]);

  const pebbles = [
    ...scatter(31, 620, (r) => along(PATHS[Math.floor(r() * 3)], 0.35, 1.0)(r), (x, z) => nearHole(x, z) > HOLE_R + 0.15, [0.018, 0.055]),
    ...scatter(32, 130, area(-12, 15, -62, 12), (x, z, s) => clear(x, z, s) && !blocks(x, z, 0, s, s), [0.14, 0.42]),
  ];
  const flowers = scatter(41, 700, along(RIGHT, 0.8, 2.6), (x, z) => clear(x, z, 0.05) && z < -3, [0.12, 0.24]);

  const trees = [
    ...scatter(51, 90, area(-40, 44, -104, 8), (x, z) => (Math.abs(x - 1) > 17 || z < -66) && !blocks(x, z, height(x, z), 5, 1.8, 4), [0.8, 1.7]),
    { p: [-7.6, 0, -57.8] as V3, s: 1.25, rot: 0.4, phase: 0, tint: 0.9 },
    { p: [12.5, height(12.5, -38), -38] as V3, s: 1.0, rot: 2.1, phase: 2, tint: 0.6 },
    { p: [-15, height(-15, -36), -36] as V3, s: 0.9, rot: 1.1, phase: 4, tint: 0.2 },
  ];
  return { short, reeds, edge, pebbles, flowers, trees };
}
