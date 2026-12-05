// Preset cahaya per suasana. Nilai warna = warna layar (tanpa konversi ruang warna).
import { clamp, lerp, lerp3, smooth, type V3 } from "./math";

export type Preset = {
  sunAz: number; // derajat relatif arah kamera (0 = matahari di depan = backlight)
  sunEl: number;
  sun: V3;
  amb: V3; // warna bayangan (selalu ungu-biru)
  skyTop: V3;
  skyHor: V3;
  fog: V3;
  fogNear: number;
  fogFar: number;
  mist: number; // kerapatan kabut tipis
  motes: number; // partikel cahaya
  sat: number;
  split: number; // 0..1 sisi kanan dunia makin hangat
  glow: number; // pendar matahari volumetrik
  rim: string;
};

export type PresetName = "kabut" | "dingin" | "bahaya" | "lembut" | "jernih" | "emas" | "pagi";

export const PRESETS: Record<PresetName, Preset> = {
  kabut: { sunAz: 42, sunEl: 15, sun: [0.86, 0.83, 0.82], amb: [0.48, 0.53, 0.68], skyTop: [0.5, 0.62, 0.8], skyHor: [0.8, 0.83, 0.87], fog: [0.73, 0.77, 0.83], fogNear: 9, fogFar: 125, mist: 1, motes: 0.25, sat: 0.92, split: 1, glow: 0.35, rim: "#e6eeff" },
  dingin: { sunAz: 60, sunEl: 22, sun: [0.74, 0.75, 0.8], amb: [0.45, 0.5, 0.66], skyTop: [0.44, 0.54, 0.7], skyHor: [0.7, 0.74, 0.8], fog: [0.63, 0.68, 0.75], fogNear: 8, fogFar: 105, mist: 0.85, motes: 0.15, sat: 0.85, split: 0.15, glow: 0.12, rim: "#cfe0ff" },
  bahaya: { sunAz: 100, sunEl: 34, sun: [0.88, 0.84, 0.84], amb: [0.36, 0.39, 0.56], skyTop: [0.36, 0.45, 0.62], skyHor: [0.66, 0.68, 0.74], fog: [0.55, 0.58, 0.66], fogNear: 8, fogFar: 100, mist: 0.5, motes: 0.1, sat: 0.84, split: 0, glow: 0.1, rim: "#d5e2ff" },
  lembut: { sunAz: 50, sunEl: 26, sun: [0.92, 0.85, 0.78], amb: [0.47, 0.5, 0.66], skyTop: [0.48, 0.61, 0.8], skyHor: [0.82, 0.82, 0.83], fog: [0.7, 0.73, 0.79], fogNear: 18, fogFar: 155, mist: 0.45, motes: 0.35, sat: 0.92, split: 0.35, glow: 0.2, rim: "#ffeeda" },
  jernih: { sunAz: 55, sunEl: 24, sun: [1.0, 0.92, 0.8], amb: [0.5, 0.52, 0.68], skyTop: [0.38, 0.6, 0.86], skyHor: [0.86, 0.87, 0.88], fog: [0.76, 0.8, 0.86], fogNear: 22, fogFar: 200, mist: 0.4, motes: 0.45, sat: 1.0, split: 1, glow: 0.35, rim: "#ffeccb" },
  emas: { sunAz: 24, sunEl: 11, sun: [1.3, 0.94, 0.58], amb: [0.5, 0.42, 0.66], skyTop: [0.54, 0.5, 0.68], skyHor: [1.0, 0.77, 0.49], fog: [0.98, 0.74, 0.52], fogNear: 14, fogFar: 175, mist: 0.55, motes: 1, sat: 1.1, split: 0.3, glow: 1, rim: "#ffd59a" },
  pagi: { sunAz: 38, sunEl: 19, sun: [1.16, 0.97, 0.74], amb: [0.5, 0.49, 0.68], skyTop: [0.44, 0.62, 0.86], skyHor: [0.98, 0.86, 0.7], fog: [0.86, 0.8, 0.76], fogNear: 40, fogFar: 260, mist: 0.35, motes: 0.5, sat: 1.04, split: 0.8, glow: 0.5, rim: "#ffe0b0" },
};

export function mixPreset(a: Preset, b: Preset, t: number): Preset {
  const out = { ...a } as Record<string, unknown>;
  for (const k of Object.keys(a) as (keyof Preset)[]) {
    const x = a[k];
    const y = b[k];
    if (typeof x === "number") out[k] = lerp(x, y as number, t);
    else if (Array.isArray(x)) out[k] = lerp3(x, y as V3, t);
    else out[k] = t < 0.5 ? x : y;
  }
  return out as Preset;
}

/** Saat pria bijak berbelok ke kanan (shot 5D) cahaya berubah dari jernih ke emas. */
export function lightAt(shotId: string, name: PresetName, frame: number): Preset {
  if (shotId === "5D") return mixPreset(PRESETS.jernih, PRESETS.emas, smooth(clamp((frame - 1505) / 80)));
  return PRESETS[name];
}
