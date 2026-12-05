// Waktu, kamera, guncangan, transisi, dan akting. Murni (tanpa DOM/WebGL) agar bisa diuji di Node.
import { clamp, lerp, lerp3, smooth, type V3 } from "./math";
import { SHOTS } from "./shots";
import type { Action, Face, View, Who } from "./toon";
import type { PresetName } from "./lights";

export const FPS = 30;
export const DURATION = 2490; // 83,0 detik; "nah ini.mp3" = 83,208 dtk, bicara berakhir f2484, sisa 6 frame senyap dipotong
export const WIDTH = 1080;
export const HEIGHT = 1920;
export { SHOTS };

export type ActorShot = { who: Who; from: V3; to: V3; view: View; action: Action; face: Face; flip: boolean };
export type Shot = {
  id: string;
  a: number;
  b: number;
  fov: number[];
  pos: number[][];
  look: number[][];
  roll: number;
  dof: number; // radius blur maksimum (px pada tinggi 1920); 0 = tajam
  preset: string;
  actors: ActorShot[] | any[];
  glide?: number;
  ease?: boolean;
};

export const XFADE = [1200, 1590, 1890]; // cross-dissolve 15 frame pada pergantian waktu/tempat
export const XFADE_LEN = 15;
/** [frame mulai, amplitudo meter]. Mendarat 2 frame sebelum katanya. */
export const KICKS: [number, number][] = [[656, 0.035], [748, 0.11]];
export const COVER_BREAK = 655; // penutup lubang ambrol (klik halus di audio pada f656)

export function shotAt(frame: number): number {
  const i = SHOTS.findIndex((s) => frame >= s.a && frame < s.b);
  return i < 0 ? SHOTS.length - 1 : i;
}

export type Cam = { pos: V3; look: V3; fov: number; roll: number };

/** u boleh sedikit di luar 0..1 (shot keluar tetap bergerak saat cross-dissolve). */
export function cameraAt(i: number, frame: number): Cam {
  const s = SHOTS[i];
  const raw = (frame - s.a) / (s.b - s.a);
  // sebagian linear agar tidak pernah diam, sebagian smootherstep agar halus
  let u = raw > 1 || raw < 0 ? raw : lerp(raw, smooth(raw), 0.25);
  if (s.ease) u = 1 - Math.pow(1 - clamp(raw), 1.8);
  let pos = lerp3(s.pos[0] as V3, s.pos[1] as V3, u);
  let look = lerp3(s.look[0] as V3, s.look[1] as V3, u);
  let fov = lerp(s.fov[0], s.fov[1], u);
  if (s.glide && i > 0 && frame - s.a < s.glide) {
    const prev = cameraAt(i - 1, s.a);
    const k = smooth((frame - s.a) / s.glide);
    pos = lerp3(prev.pos, pos, k);
    look = lerp3(prev.look, look, k);
    fov = lerp(prev.fov, fov, k);
  }
  for (const [f0, amp] of KICKS) {
    const k = frame - f0;
    if (k >= 0 && k < 7) {
      const v = amp * (1 - k / 7) * (k % 2 ? -1 : 1);
      pos = [pos[0] + v * 0.6, pos[1] + v, pos[2]];
      look = [look[0] + v * 0.3, look[1] + v * 0.5, look[2]];
    }
  }
  return { pos, look, fov, roll: s.roll };
}

export type ActorState = {
  who: Who;
  pos: V3;
  view: View;
  action: Action;
  face: Face;
  flip: boolean;
  phase: number;
  blink: boolean;
  dirt: number;
  breathe: number; // skala tinggi
  tilt: number; // radian
};

const STRIDE_CYCLE: Record<Who, number> = { pintar: 1.5, bijak: 1.2 }; // meter per siklus dua langkah

/** Kedip tiap 0,5-2,3 detik, lamanya 4 frame. */
function blinking(frame: number, seed: number): boolean {
  let t = seed * 7;
  let k = 0;
  while (t < frame) {
    t += 15 + ((k * 37 + seed * 11) % 55);
    k++;
  }
  return t - frame < 4;
}

export function actorsAt(i: number, frame: number): ActorState[] {
  const s = SHOTS[i];
  const u = clamp((frame - s.a) / (s.b - s.a), -0.2, 1.2);
  return (s.actors as ActorShot[]).map((a, n) => {
    const falling = a.action === "jatuh";
    let t = u;
    let face = a.face;
    if (falling) t = clamp(u) * clamp(u); // dipercepat gravitasi
    if (s.id === "3A") t = clamp((frame - COVER_BREAK) / 30);
    if (s.id === "5B") t = clamp((frame - 1312) / 40) ** 2; // 1312 = kata baru mulai di audio (f1312,5)
    const pos = lerp3(a.from, a.to, t);
    if (s.id === "3A" && frame > COVER_BREAK) pos[1] -= 0.5 * clamp((frame - COVER_BREAK) / 35) ** 2;
    // akting di dalam shot
    if (s.id === "3A" && frame >= COVER_BREAK) face = "kaget";
    if (s.id === "4A" && frame > 900) face = "menyesal";
    if (s.id === "4B" && frame > 1012) face = "sedih";
    if (s.id === "4D" && frame > 1168) face = "tenang";
    if (s.id === "5A" && frame > 1255) face = "berpikir";
    if (s.id === "5C" && frame < 1420) face = "sedih";
    if (s.id === "5C" && frame > 1470) face = "tenang";
    let action = a.action;
    let view = a.view;
    if (s.id === "5B" && a.who === "pintar" && frame < 1312) {
      action = "jalan";
      face = "yakin";
    }
    const travelled = Math.hypot(a.to[0] - a.from[0], a.to[2] - a.from[2]) * clamp(u);
    const phase = action === "jalan" ? (travelled / STRIDE_CYCLE[a.who] + 0.2) % 1 : 0;
    const tilt = s.id === "3C" ? clamp(u) * 0.7 : s.id === "3B" ? -0.15 * u : 0;
    return {
      who: a.who,
      pos,
      view,
      action,
      face,
      flip: a.flip,
      phase: Math.round(phase * 24) / 24,
      blink: !["sakit", "senyum", "lega", "sedih", "kaget"].includes(face) && blinking(frame, n + (a.who === "bijak" ? 3 : 1)),
      dirt: action === "duduk" ? 1 : 0,
      breathe: 1 + (action === "jalan" || action === "jatuh" ? 0 : Math.sin(frame / (a.action === "napas" ? 19 : 12) + n) * (a.action === "napas" ? 0.016 : 0.005)),
      tilt,
    };
  });
}

export const presetOf = (i: number) => SHOTS[i].preset as PresetName;

/** Gelap ke hitam pada 15 frame terakhir. */
export const fadeOut = (frame: number) => clamp((frame - 2474) / 15);

/** Pemeriksaan timeline; dipanggil dari Root.tsx agar salah ketik batas shot gagal di awal, bukan setelah render berjam-jam. */
export function validateTimeline(): void {
  const err: string[] = [];
  if (SHOTS[0].a !== 0) err.push(`shot pertama mulai di ${SHOTS[0].a}, harus 0`);
  SHOTS.forEach((s, i) => {
    if (s.b <= s.a) err.push(`${s.id}: b (${s.b}) <= a (${s.a})`);
    if (i > 0 && s.a !== SHOTS[i - 1].b) err.push(`${s.id}: a (${s.a}) != b shot sebelumnya (${SHOTS[i - 1].b})`);
  });
  const last = SHOTS[SHOTS.length - 1];
  if (last.b !== DURATION) err.push(`shot terakhir berakhir di ${last.b}, DURATION = ${DURATION}`);
  for (const f of XFADE) if (!SHOTS.some((s) => s.a === f)) err.push(`XFADE ${f} bukan batas shot`);
  for (const [f] of KICKS) if (f < 0 || f >= DURATION) err.push(`KICK ${f} di luar durasi`);
  const b5 = SHOTS.find((s) => s.id === "5B");
  if (!b5 || 1312 < b5.a || 1312 + 40 > b5.b) err.push("jatuh di 5B (f1312-1352) harus di dalam shot 5B");
  if (err.length) throw new Error("Timeline tidak valid:\n" + err.join("\n"));
}
