// "Persimpangan Pagi": dua karakter pria, 2D di Canvas2D, cel-shaded bertinta, mata + alis + mulut ekspresif.
// Kanvas 600x1000, telapak kaki di y = 975, dewasa 800 px = 1,7 m, 3,5 tinggi kepala.
export const CARD_W = 600;
export const CARD_H = 1000;
export const SOLE_Y = 975;
export const SEAT_Y = 932; // pinggul saat duduk di tanah, di bibir lubang
export const ADULT_PX = 800; // tinggi kartu 1000 px = 2,125 m
export const INK = "#241726";

const HEAD_H = ADULT_PX / 3.5; // 229 px
const HEAD_W = HEAD_H / 0.94; // kepala bean, tinggi/lebar 0,94
const LEG = HEAD_H * 1.4; // 320 px
const LIMB = 15; // ~0,06 lebar kepala
const LINE = 8; // garis tinta dasar
const CX = 300;

export type View = "depan" | "serong" | "samping" | "belakang"; // serong & samping menghadap KANAN
export type Face =
  | "netral" | "tenang" | "senyum" | "fokus" | "terburu" | "yakin" | "kaget"
  | "takut" | "sakit" | "menyesal" | "sadar" | "sedih" | "berpikir" | "lega";
export type Action = "berdiri" | "jalan" | "jatuh" | "duduk" | "napas";
export type Who = "pintar" | "bijak";

export type Pose = {
  who: Who;
  view: View;
  action: Action;
  face: Face;
  flip?: boolean; // cermin: menghadap kiri
  phase?: number; // 0..1 siklus jalan
  lean?: number; // derajat condong ke depan; bawaan per karakter
  look?: number; // -1..1 lirikan
  blink?: boolean;
  dirt?: number; // 0..1 debu, noda, memar
  rim?: string; // cahaya tepi dalam (golden hour), mis. "#ffcf9e"
};

type Outfit = {
  skin: string; hair: string; jacket: string; inner: string; pants: string; shoes: string; accent: string;
  lean: { berdiri: number; jalan: number };
  stride: number; bob: number;
};

export const OUTFITS: Record<Who, Outfit> = {
  pintar: {
    skin: "#eeb98e", hair: "#2a1d24", jacket: "#2e4067", inner: "#aeb8c6", pants: "#454b5a", shoes: "#2f2a33",
    accent: "#a8452f", // tali & tas selempang
    lean: { berdiri: 5, jalan: 7 }, stride: 92, bob: 20,
  },
  bijak: {
    skin: "#d9a074", hair: "#4a3329", jacket: "#d6b585", inner: "#f4e8cf", pants: "#7b5a43", shoes: "#4c3426",
    accent: "#5f7d5a", // syal hijau lumut, pembeda dari latar keemasan
    lean: { berdiri: 0, jalan: 1 }, stride: 64, bob: 12,
  },
};

type P = [number, number];
type Ctx = CanvasRenderingContext2D;

function shade(hex: string, k = 0.7): string {
  const n = parseInt(hex.slice(1), 16);
  // bayangan digeser ke ungu-biru, tidak pernah ke cokelat
  const r = Math.round((n >> 16) * k * 0.96);
  const g = Math.round(((n >> 8) & 255) * k * 0.95);
  const b = Math.round(Math.min(255, (n & 255) * k * 1.08 + 8));
  return `rgb(${r},${g},${b})`;
}

/**
 * Bentuk cel-shaded: siluet tinta digeser ke bawah-kanan (garis lebih tebal di sisi bayangan),
 * warna dasar, satu bidang bayangan bertepi keras, lalu garis tinta.
 */
function cel(c: Ctx, color: string, path: (p: Path2D) => void, shadow?: (p: Path2D) => void, width = LINE): void {
  const body = new Path2D();
  path(body);
  body.closePath();
  c.save();
  c.translate(3, 4);
  c.fillStyle = INK;
  c.strokeStyle = INK;
  c.lineWidth = width;
  c.fill(body);
  c.stroke(body);
  c.restore();
  c.fillStyle = color;
  c.fill(body);
  if (shadow) {
    const s = new Path2D();
    shadow(s);
    s.closePath();
    c.save();
    c.clip(body);
    c.fillStyle = shade(color);
    c.fill(s);
    c.restore();
  }
  c.strokeStyle = INK;
  c.lineWidth = width;
  c.stroke(body);
}

function curve(c: Ctx, pts: P[], width: number, color = INK): void {
  c.beginPath();
  c.moveTo(...pts[0]);
  if (pts.length === 3) c.quadraticCurveTo(...pts[1], ...pts[2]);
  else pts.slice(1).forEach((p) => c.lineTo(...p));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function dot(c: Ctx, [x, y]: P, r: number, color = INK): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

const poly = (pts: P[]) => (p: Path2D) => {
  p.moveTo(...pts[0]);
  pts.slice(1).forEach((q) => p.lineTo(...q));
};

// ───────────────────────── wajah (mata + alis saja) ─────────────────────────

type Eye = "buka" | "tutup" | "senang" | "pejam"; // tutup = lengkung turun, pejam = > <
type FaceDef = {
  eye: Eye;
  lid: number; // 0..1 bukaan kelopak atas
  r?: number; // skala mata
  pupil: number;
  look: [number, number];
  brow: [number, number]; // [ujung luar, ujung dalam] relatif pusat mata; negatif = naik
  browR?: [number, number];
  sweat?: boolean;
};

export const FACES: Record<Face, FaceDef> = {
  netral: { eye: "buka", lid: 1, pupil: 9, look: [0.2, 0], brow: [-46, -46] },
  tenang: { eye: "buka", lid: 0.7, pupil: 9, look: [0.2, 0.1], brow: [-48, -55] },
  senyum: { eye: "senang", lid: 1, pupil: 9, look: [0, 0], brow: [-46, -54] },
  fokus: { eye: "buka", lid: 0.72, pupil: 8, look: [0.6, 0], brow: [-47, -32] },
  terburu: { eye: "buka", lid: 0.9, pupil: 7, look: [0.9, 0], brow: [-52, -30], sweat: true },
  yakin: { eye: "buka", lid: 0.7, pupil: 9, look: [0.5, -0.1], brow: [-52, -40], browR: [-62, -50] },
  kaget: { eye: "buka", lid: 1, r: 1.16, pupil: 5, look: [0, 0.2], brow: [-60, -68] },
  takut: { eye: "buka", lid: 1, r: 1.1, pupil: 5, look: [0, 0.8], brow: [-42, -70], sweat: true },
  sakit: { eye: "pejam", lid: 1, pupil: 9, look: [0, 0], brow: [-36, -58] },
  menyesal: { eye: "buka", lid: 0.55, pupil: 8, look: [0.1, 0.8], brow: [-34, -60] },
  sadar: { eye: "buka", lid: 1, pupil: 8, look: [0.3, 0.2], brow: [-44, -60] },
  sedih: { eye: "tutup", lid: 1, pupil: 9, look: [0, 0], brow: [-34, -58] },
  berpikir: { eye: "buka", lid: 0.85, pupil: 9, look: [-0.8, -0.7], brow: [-44, -44], browR: [-62, -56] },
  lega: { eye: "tutup", lid: 1, pupil: 9, look: [0, 0], brow: [-50, -56] },
};

function drawEyes(c: Ctx, pose: Pose, cy: number): void {
  const d = FACES[pose.face];
  const view = pose.view;
  const gap = HEAD_W * 0.26;
  const mid = CX + (view === "serong" ? 34 : 0);
  const y = cy + 12;
  const eyes: { x: number; side: number; sx: number }[] =
    view === "samping"
      ? [{ x: CX + 66, side: 1, sx: 0.8 }]
      : [
          { x: mid - gap / 2, side: -1, sx: 1 },
          { x: mid + gap / 2, side: 1, sx: view === "serong" ? 0.86 : 1 },
        ];
  for (const e of eyes) {
    const R = 27 * (d.r ?? 1);
    const kind: Eye = pose.blink ? "tutup" : d.eye;
    if (kind === "buka") {
      const white = new Path2D();
      white.ellipse(e.x, y, R * e.sx, R, 0, 0, Math.PI * 2);
      const top = y + R - 2 * R * d.lid;
      c.save();
      c.beginPath();
      c.rect(e.x - 60, top, 120, 120);
      c.clip();
      c.fillStyle = "#fffaf2";
      c.fill(white);
      const lx = pose.look ?? d.look[0];
      dot(c, [e.x + lx * 10 * e.sx, y + d.look[1] * 10 + (1 - d.lid) * 8], d.pupil);
      c.strokeStyle = INK;
      c.lineWidth = 6;
      c.stroke(white);
      c.restore();
      if (d.lid < 1) {
        const half = Math.sqrt(Math.max(0, R * R - (top - y) ** 2)) * e.sx;
        curve(c, [[e.x - half - 2, top], [e.x + half + 2, top]], 8);
      }
    } else if (kind === "pejam") {
      curve(c, [[e.x + e.side * 22, y - 15], [e.x - e.side * 14, y], [e.x + e.side * 22, y + 15]], 9);
    } else {
      const k = kind === "senang" ? -1 : 1;
      curve(c, [[e.x - 23 * e.sx, y - k * 5], [e.x, y + k * 19], [e.x + 23 * e.sx, y - k * 5]], 9);
    }
    const [outer, inner] = e.side > 0 && d.browR ? d.browR : d.brow;
    cel(
      c,
      INK,
      poly([
        [e.x + e.side * 25 * e.sx, y + outer],
        [e.x - e.side * 24 * e.sx, y + inner - 6],
        [e.x - e.side * 26 * e.sx, y + inner + 6],
      ]),
      undefined,
      4,
    );
  }
  if (d.sweat) {
    const x = view === "samping" ? CX + 8 : mid - 88;
    cel(c, "#bfe6ff", (p) => {
      p.moveTo(x, y - 62);
      p.bezierCurveTo(x + 24, y - 30, x + 14, y - 14, x, y - 14);
      p.bezierCurveTo(x - 14, y - 14, x - 24, y - 30, x, y - 62);
    }, undefined, 5);
  }
}

// ───────────────────────── mulut ─────────────────────────

type Mouth = "datar" | "tipis" | "lebar" | "tegas" | "gigit" | "miring" | "menganga" | "gemetar" | "meringis" | "turun" | "o" | "sedih" | "mikir" | "lega";
export const MOUTHS: Record<Face, Mouth> = {
  netral: "datar", tenang: "tipis", senyum: "lebar", fokus: "tegas", terburu: "gigit", yakin: "miring", kaget: "menganga",
  takut: "gemetar", sakit: "meringis", menyesal: "turun", sadar: "o", sedih: "sedih", berpikir: "mikir", lega: "lega",
};
const MOUTH_IN = "#6a2436";
const TONGUE = "#d9696b";

function drawMouth(c: Ctx, pose: Pose, cy: number): void {
  const v = pose.view;
  const x = CX + (v === "samping" ? 72 : v === "serong" ? 38 : 0);
  const y = cy + 70;
  c.save();
  c.translate(x, y);
  c.scale(v === "samping" ? 0.6 : v === "serong" ? 0.9 : 1, 1);
  const q = (a: P, b: P, d: P, w = 7) => curve(c, [a, b, d], w);
  const fill = (path: (p: Path2D) => void, inner: (() => void) | null = null) => {
    const m = new Path2D();
    path(m);
    m.closePath();
    c.fillStyle = MOUTH_IN;
    c.fill(m);
    if (inner) {
      c.save();
      c.clip(m);
      inner();
      c.restore();
    }
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.stroke(m);
  };
  const teeth = (top: number, h: number) => {
    c.fillStyle = "#fffaf2";
    c.fillRect(-50, top, 100, h);
  };
  const tongue = (ty: number) => {
    c.fillStyle = TONGUE;
    c.beginPath();
    c.ellipse(4, ty, 18, 11, 0, 0, Math.PI * 2);
    c.fill();
  };
  switch (MOUTHS[pose.face]) {
    case "datar": q([-17, 0], [0, 4], [17, 0]); break;
    case "tipis": q([-21, -2], [0, 11], [21, -2]); break;
    case "lebar":
      fill((p) => { p.moveTo(-33, -7); p.quadraticCurveTo(0, -1, 33, -7); p.bezierCurveTo(22, 30, -22, 30, -33, -7); }, () => { teeth(-12, 15); tongue(21); });
      break;
    case "tegas": q([-20, 3], [2, 6], [24, -5], 8); break;
    case "gigit":
      fill((p) => p.roundRect(-24, -8, 50, 21, 8), () => teeth(-12, 30));
      curve(c, [[-22, 3], [24, 2]], 4);
      break;
    case "miring": q([-23, 5], [8, 15], [27, -9], 8); q([24, -15], [31, -10], [33, -3], 5); break;
    case "menganga":
      fill((p) => p.ellipse(2, 8, 20, 27, 0.08, 0, Math.PI * 2), () => { teeth(-22, 12); tongue(31); });
      break;
    case "gemetar":
      fill((p) => { p.moveTo(-28, 9); p.quadraticCurveTo(-14, -12, 0, -2); p.quadraticCurveTo(14, -12, 28, 7); p.quadraticCurveTo(0, 24, -28, 9); }, () => tongue(19));
      break;
    case "meringis":
      fill((p) => { p.moveTo(-33, -3); p.quadraticCurveTo(0, -14, 33, -5); p.lineTo(27, 18); p.quadraticCurveTo(0, 9, -29, 20); }, () => teeth(-20, 45));
      q([-31, 8], [0, -1], [30, 7], 4);
      [-11, 11].forEach((dx) => curve(c, [[dx, -8], [dx, 12]], 3));
      break;
    case "turun": q([-20, 7], [0, -7], [20, 6]); break;
    case "o": fill((p) => p.ellipse(0, 4, 10, 12, 0, 0, Math.PI * 2)); break;
    case "sedih": q([-24, 11], [0, -11], [24, 11]); break;
    case "mikir": q([-6, 4], [10, -3], [26, 1]); break;
    case "lega": q([-26, -4], [0, 17], [26, -4], 8); q([-31, -8], [-27, -5], [-26, 0], 4); q([31, -8], [27, -5], [26, 0], 4); break;
  }
  c.restore();
}

// ───────────────────────── kepala & rambut ─────────────────────────

function headPath(cy: number) {
  const rx = HEAD_W / 2;
  const ry = HEAD_H / 2;
  return (p: Path2D) => {
    p.moveTo(CX, cy - ry);
    p.bezierCurveTo(CX + rx * 0.86, cy - ry, CX + rx * 1.13, cy + ry * 0.12, CX + rx * 0.74, cy + ry * 0.72);
    p.bezierCurveTo(CX + rx * 0.4, cy + ry * 1.09, CX - rx * 0.4, cy + ry * 1.09, CX - rx * 0.74, cy + ry * 0.72);
    p.bezierCurveTo(CX - rx * 1.13, cy + ry * 0.12, CX - rx * 0.86, cy - ry, CX, cy - ry);
  };
}

function drawHair(c: Ctx, pose: Pose, cy: number): void {
  const o = OUTFITS[pose.who];
  const sharp = pose.who === "pintar"; // belah tajam menyapu ke depan vs bulat rapi
  const t = cy - HEAD_H / 2;
  const L = CX - HEAD_W / 2;
  const R = CX + HEAD_W / 2;
  const shadowSide = poly([[CX + 30, t - 60], [R + 60, t - 40], [R + 60, cy + 130], [CX + 76, cy + 90]]);
  const crown = (p: Path2D, endY: number) => {
    p.moveTo(L + 2, endY);
    p.bezierCurveTo(L - 12, t - 8, CX - 55, t - 26, CX, t - 18);
    p.bezierCurveTo(CX + 70, t - 26, R + 12, t - 4, R - 2, endY);
  };
  if (pose.view === "belakang") {
    cel(c, o.hair, (p) => {
      crown(p, cy + 22);
      p.bezierCurveTo(R - 18, cy + 92, CX + 40, cy + 92, CX, cy + 84);
      p.bezierCurveTo(CX - 40, cy + 92, L + 18, cy + 92, L + 2, cy + 22);
    }, shadowSide);
    if (sharp) curve(c, [[CX - 30, t + 8], [CX + 20, t + 36], [CX + 70, t + 30]], 6);
    else curve(c, [[CX - 12, t + 26], [CX + 16, t + 14], [CX + 20, t + 46]], 6);
    return;
  }
  const side = pose.view === "samping";
  const shift = pose.view === "serong" ? 26 : 0;
  if (side) {
    cel(c, o.hair, (p) => {
      p.moveTo(R - 12, t + 62);
      p.bezierCurveTo(R - 24, t - 6, CX + 20, t - 28, CX - 20, t - 16);
      p.bezierCurveTo(L - 4, t - 4, L - 14, cy + 30, L + 22, cy + 76);
      p.quadraticCurveTo(CX - 52, cy + 74, CX - 42, cy + 26);
      p.quadraticCurveTo(CX - 34, cy - 40, CX + 22, cy - 52);
      p.quadraticCurveTo(CX + 78, cy - 58, R - 12, t + 62);
    }, poly([[L - 30, t - 30], [CX - 52, t - 30], [CX - 66, cy + 100], [L - 30, cy + 100]]));
    if (sharp)
      cel(c, o.hair, (p) => {
        p.moveTo(CX + 36, t - 8);
        p.quadraticCurveTo(R + 2, t - 22, R + 26, t + 6);
        p.quadraticCurveTo(R + 4, t + 8, R + 8, t + 34);
        p.quadraticCurveTo(R - 16, t + 30, R - 22, t + 56);
        p.quadraticCurveTo(CX + 70, t + 30, CX + 36, t - 8);
      });
    return;
  }
  if (sharp) {
    cel(c, o.hair, (p) => {
      crown(p, cy - 6);
      p.lineTo(R - 22, cy - 30);
      p.quadraticCurveTo(R - 30, t + 56, CX + 52 + shift, t + 52);
      p.lineTo(CX + 80 + shift, t + 56); // jambul runcing
      p.quadraticCurveTo(CX + 12 + shift, t + 52, CX - 34 + shift, t + 32);
      p.quadraticCurveTo(L + 30, t + 62, L + 22, cy - 28);
    }, shadowSide);
    curve(c, [[CX - 34 + shift, t + 42], [CX - 8, t + 4], [CX + 52, t + 2]], 6);
  } else {
    cel(c, o.hair, (p) => {
      crown(p, cy + 2);
      p.lineTo(R - 20, cy - 20);
      p.quadraticCurveTo(R - 24, t + 38, CX + 36 + shift, t + 34);
      p.quadraticCurveTo(CX + shift, t + 56, CX - 40 + shift, t + 38);
      p.quadraticCurveTo(L + 26, t + 52, L + 22, cy - 20);
    }, shadowSide);
  }
}

function drawHead(c: Ctx, pose: Pose, cy: number): void {
  const o = OUTFITS[pose.who];
  const back = pose.view === "belakang";
  const ear = (x: number) =>
    cel(c, o.skin, (p) => p.ellipse(x, cy + 24, 17, 23, 0, 0, Math.PI * 2), undefined, 6);
  if (pose.view === "depan" || back) [-1, 1].forEach((s) => ear(CX + s * (HEAD_W / 2 - 4)));
  if (pose.view === "serong") ear(CX - HEAD_W / 2 + 6);
  const shadow = (p: Path2D) => {
    p.moveTo(CX + 74, cy - 130);
    p.bezierCurveTo(CX + 112, cy - 20, CX + 74, cy + 92, CX - 36, cy + 128);
    p.lineTo(CX + 170, cy + 140);
    p.lineTo(CX + 170, cy - 130);
  };
  cel(c, o.skin, headPath(cy), shadow, 9);
  if (!back) {
    drawEyes(c, pose, cy);
    drawMouth(c, pose, cy);
  }
  drawHair(c, pose, cy);
  if (pose.view === "samping") {
    ear(CX - 28);
  }
  const dirt = pose.dirt ?? 0;
  if (dirt > 0 && !back) {
    c.save();
    c.globalAlpha = Math.min(1, dirt) * 0.7;
    c.fillStyle = "#8a6a4c";
    const x = pose.view === "samping" ? CX + 38 : CX - 66;
    c.beginPath();
    c.ellipse(x, cy + 62, 24, 13, -0.4, 0, Math.PI * 2);
    c.fill();
    dot(c, [x + 28, cy + 78], 5, "#8a6a4c");
    c.restore();
    [0, 14, 28].forEach((dx) => curve(c, [[x - 16 + dx, cy + 54], [x - 24 + dx, cy + 72]], 4));
  }
}

// ───────────────────────── badan ─────────────────────────

let massOnly = false; // true saat membuat masker cahaya tepi (kepala + badan saja)

/** Tungkai tongkat bertinta dengan sedikit lengkung lutut/siku. */
function limb(c: Ctx, a: P, joint: P, b: P, width = LIMB): void {
  curve(c, [a, [2 * joint[0] - (a[0] + b[0]) / 2, 2 * joint[1] - (a[1] + b[1]) / 2], b], width);
}

function shoe(c: Ctx, pose: Pose, x: number, y: number, dir: number, angle = 0): void {
  const o = OUTFITS[pose.who];
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  if (dir === 0) {
    cel(c, o.shoes, (p) => p.ellipse(0, -13, 29, 15, 0, 0, Math.PI * 2), undefined, 7);
  } else {
    c.scale(dir, 1);
    cel(c, o.shoes, (p) => {
      p.moveTo(-20, -2);
      p.quadraticCurveTo(-24, -30, 2, -29);
      p.quadraticCurveTo(48, -24, 46, -8);
      p.quadraticCurveTo(44, 0, 30, 0);
      p.lineTo(-14, 0);
    }, undefined, 7);
  }
  c.restore();
}

/** Celana: pipa pendek dari pinggul sampai setengah paha, lalu tungkai tongkat. */
function leg(c: Ctx, pose: Pose, hip: P, knee: P, foot: P, dir: number, angle = 0): void {
  if (massOnly) return;
  const o = OUTFITS[pose.who];
  limb(c, hip, knee, [foot[0], foot[1] - 20]);
  const mid: P = [hip[0] + (knee[0] - hip[0]) * 0.7, hip[1] + (knee[1] - hip[1]) * 0.7];
  curve(c, [hip, mid], 48);
  curve(c, [hip, mid], 33, o.pants);
  shoe(c, pose, foot[0], foot[1], dir, angle);
}

function arm(c: Ctx, pose: Pose, from: P, elbow: P, hand: P): void {
  if (massOnly) return;
  const o = OUTFITS[pose.who];
  limb(c, from, elbow, hand);
  const cuff: P = [from[0] + (elbow[0] - from[0]) * 0.72, from[1] + (elbow[1] - from[1]) * 0.72];
  curve(c, [from, cuff], 44);
  curve(c, [from, cuff], 29, o.jacket);
  dot(c, hand, 17); // tangan titik tinta
}

function drawTorso(c: Ctx, pose: Pose, hip: number): void {
  const o = OUTFITS[pose.who];
  const v = pose.view;
  const top = hip - 220;
  const narrow = v === "samping" ? 0.7 : v === "serong" ? 0.9 : 1;
  const w = 76 * narrow;
  const hem = (pose.who === "bijak" ? 92 : 84) * narrow;
  const bottom = hip + (pose.who === "bijak" ? 40 : 18);
  const jacket = (p: Path2D) => {
    p.moveTo(CX - w + 12, top + 6);
    p.quadraticCurveTo(CX, top - 16, CX + w - 12, top + 6);
    p.quadraticCurveTo(CX + w + 6, top + 22, CX + w + 2, top + 74);
    p.lineTo(CX + hem, bottom);
    p.quadraticCurveTo(CX, bottom + 16, CX - hem, bottom);
    p.lineTo(CX - w - 2, top + 74);
    p.quadraticCurveTo(CX - w - 6, top + 22, CX - w + 12, top + 6);
  };
  cel(c, o.jacket, jacket, poly([[CX + w * 0.35, top - 20], [CX + 140, top - 20], [CX + 140, bottom + 30], [CX + w * 0.58, bottom + 30]]), 9);

  const mid = CX + (v === "serong" ? 22 : v === "samping" ? w - 12 : 0);
  if (v === "belakang") {
    curve(c, [[CX, top + 56], [CX + 2, bottom + 4]], 5);
    curve(c, [[CX - 46, top + 26], [CX, top + 44], [CX + 46, top + 26]], 6);
  } else if (v !== "samping") {
    cel(c, o.inner, poly([[mid - 34, top + 2], [mid + 34, top + 2], [mid + 4, top + 108]]), undefined, 6);
    curve(c, [[mid + 3, top + 108], [mid + 1, bottom + 6]], 6);
    [-1, 1].forEach((s) => curve(c, [[mid + s * 36, top + 2], [mid + s * 30, top + 58], [mid + s * 4, top + 108]], 6));
    [-1, 1].forEach((s) => curve(c, [[CX + s * 30, hip - 42], [CX + s * 62 * narrow, hip - 48]], 6));
  } else {
    curve(c, [[mid - 4, top + 14], [mid + 4, top + 80], [CX + hem - 14, bottom - 2]], 5);
  }

  if (pose.who === "pintar") {
    // tali selempang + tas
    const swing = pose.action === "jalan" ? Math.sin((pose.phase ?? 0) * Math.PI * 4) * 8 : 0;
    const flip = v === "belakang" ? -1 : 1;
    const bx = CX + flip * (v === "samping" ? -34 : pose.action === "duduk" ? -80 : 66) + swing;
    const strap: P[] = [[CX + (pose.action === "duduk" ? 1 : -1) * flip * 40 * narrow, top + 4], [bx, hip - 22]];
    curve(c, strap, 22);
    curve(c, strap, 11, o.accent);
    cel(c, o.accent, (p) => p.roundRect(bx - 40, hip - 30, 80, 66, 14), poly([[bx + 12, hip - 60], [bx + 60, hip - 60], [bx + 60, hip + 60], [bx + 20, hip + 60]]), 7);
    curve(c, [[bx - 38, hip - 6], [bx, hip + 6], [bx + 38, hip - 6]], 6);
  }
}

/** Syal pria bijak, digambar setelah kepala agar menutup kerah. */
function drawScarf(c: Ctx, pose: Pose, hip: number): void {
  if (pose.who !== "bijak") return;
  const o = OUTFITS.bijak;
  const top = hip - 220;
  const v = pose.view;
  const w = v === "samping" ? 46 : 66;
  if (v !== "belakang") {
    const x = CX + (v === "samping" ? 24 : v === "serong" ? 34 : 24);
    cel(c, o.accent, poly([[x - 18, top + 14], [x + 18, top + 14], [x + 24, top + 108], [x - 12, top + 114]]), undefined, 7);
  }
  cel(c, o.accent, (p) => {
    p.moveTo(CX - w, top - 4);
    p.quadraticCurveTo(CX, top + 14, CX + w, top - 4);
    p.quadraticCurveTo(CX + w + 12, top + 20, CX + w - 4, top + 30);
    p.quadraticCurveTo(CX, top + 54, CX - w + 4, top + 30);
    p.quadraticCurveTo(CX - w - 12, top + 20, CX - w, top - 4);
  }, poly([[CX + 22, top - 30], [CX + 100, top - 30], [CX + 100, top + 70], [CX + 36, top + 70]]), 7);
}

// ───────────────────────── pose ─────────────────────────

function drawFigure(c: Ctx, pose: Pose): void {
  const o = OUTFITS[pose.who];
  const ph = (pose.phase ?? 0) * Math.PI * 2;
  const v = pose.view;
  const profile = v === "samping" || v === "serong";
  const dir = profile ? 1 : 0;
  const a = pose.action;
  const bob = a === "jalan" ? Math.abs(Math.cos(ph)) * o.bob : 0;
  const hip = a === "duduk" ? SEAT_Y : SOLE_Y - LEG - bob + (a === "jalan" ? o.bob * 0.5 : 0);
  const top = hip - 220;
  const headY = top - HEAD_H / 2 + 20 + (a === "napas" ? -6 : 0);
  const lean = ((pose.lean ?? (a === "jalan" ? o.lean.jalan : a === "duduk" ? 6 : a === "berdiri" ? o.lean.berdiri : 0)) * Math.PI) / 180;
  const hipW = v === "samping" ? 8 : v === "serong" ? 26 : 38;
  const shW = v === "samping" ? 6 : v === "serong" ? 60 : 68;
  const sy = top + 40;

  const sit = a === "duduk" ? -80 : 0; // badan digeser agar lutut tidak tertutup kepala
  const upper = (fn: () => void) => {
    c.save();
    c.translate(sit, 0);
    c.translate(CX, hip);
    c.rotate(profile ? lean : 0);
    c.translate(-CX, -hip);
    fn();
    c.restore();
  };

  // kaki
  type L = { hip: P; knee: P; foot: P; angle?: number };
  const legs: L[] = [-1, 1].map((s) => {
    const h: P = [CX + sit + s * hipW, hip];
    if (a === "jalan") {
      const sw = Math.sin(ph) * s;
      const up = Math.max(0, Math.cos(ph) * s) * 40;
      const x = h[0] + (profile ? sw * o.stride : sw * 6);
      return { hip: h, knee: [(h[0] + x) / 2 + (profile ? 12 + up * 0.5 : 0), (hip + SOLE_Y) / 2 - up * 0.4], foot: [x, SOLE_Y - up] };
    }
    if (a === "jatuh") {
      return s < 0
        ? { hip: h, knee: [CX - 96, hip + 118], foot: [CX - 150, hip + 236], angle: 0.6 }
        : { hip: h, knee: [CX + 122, hip + 66], foot: [CX + 150, hip + 196], angle: -0.7 };
    }
    if (a === "duduk") {
      return s < 0
        ? { hip: h, knee: [CX + 90, SOLE_Y - 22], foot: [CX + 226, SOLE_Y] } // kaki diluruskan
        : { hip: h, knee: [CX + 104, hip - 146], foot: [CX + 142, SOLE_Y - 6] }; // lutut ditekuk, betis memar
    }
    return { hip: h, knee: [h[0] + s * 4, (hip + SOLE_Y) / 2], foot: [CX + s * (hipW + 8), SOLE_Y] };
  });

  // lengan: [siku, tangan]
  const arms: { from: P; elbow: P; hand: P; front: boolean }[] = [-1, 1].map((s) => {
    const from: P = [CX + s * shW, sy];
    if (a === "jatuh") {
      return { from, elbow: [CX + s * 150, sy - 6 - s * 20], hand: [CX + s * 178, sy - 118 - s * 28], front: true };
    }
    if (a === "duduk") {
      // kedua tangan memegang betis kaki yang ditekuk
      const hand: P = s < 0 ? [CX + 200, hip - 88] : [CX + 212, hip - 46];
      return { from, elbow: [(from[0] + hand[0]) / 2 - 4, (from[1] + hand[1]) / 2 + (s < 0 ? 40 : -4)], hand, front: true };
    }
    if (a === "napas") {
      return s > 0
        ? { from, elbow: [CX + 118, sy + 92], hand: [CX + 18, sy + 78], front: true } // tangan di dada
        : { from, elbow: [CX - 96, sy + 98], hand: [CX - 100, sy + 184], front: false };
    }
    if (a === "jalan") {
      const sw = -Math.sin(ph) * s;
      const fast = pose.who === "pintar" ? 1.35 : 0.8;
      return profile
        ? { from, elbow: [from[0] + sw * 46 * fast - 10, sy + 90], hand: [from[0] + sw * 100 * fast, sy + 164 - Math.abs(sw) * 24], front: s > 0 }
        : { from, elbow: [CX + s * 112, sy + 88], hand: [CX + s * (118 + sw * 10), sy + 172 - Math.max(0, sw) * 24], front: false };
    }
    const x = v === "samping" ? CX + s * 12 - 4 : CX + s * 104;
    return { from, elbow: [v === "samping" ? x - 8 : CX + s * 100, sy + 94], hand: [x + (v === "samping" ? 6 : 0), sy + 182], front: v === "samping" && s > 0 };
  });

  // urutan lapisan: lengan jauh → kaki → badan → kepala → syal → lengan dekat
  upper(() => arms.filter((m) => !m.front).forEach((m) => arm(c, pose, m.from, m.elbow, m.hand)));
  legs.forEach((l, i) => {
    if (a !== "duduk") leg(c, pose, l.hip, l.knee, l.foot, dir, l.angle);
  });
  upper(() => drawTorso(c, pose, hip));
  if (a === "duduk") legs.forEach((l) => leg(c, pose, l.hip, l.knee, l.foot, 1));
  upper(() => {
    drawHead(c, pose, headY);
    drawScarf(c, pose, hip);
    arms.filter((m) => m.front).forEach((m) => arm(c, pose, m.from, m.elbow, m.hand));
  });

  // debu & robekan di pakaian, memar di betis
  const dirt = pose.dirt ?? 0;
  if (dirt > 0) {
    c.save();
    c.globalCompositeOperation = "source-atop";
    c.globalAlpha = 0.55 * Math.min(1, dirt);
    c.fillStyle = "#b59a76";
    [[-40, -40, 34], [34, -96, 22], [48, -8, 28], [96, -62, 22], [-62, -150, 18]].forEach(([dx, dy, r]) => {
      c.beginPath();
      c.ellipse(CX + sit + dx, hip + dy, r, r * 0.65, 0.5, 0, Math.PI * 2);
      c.fill();
    });
    c.restore();
    if (a === "duduk") dot(c, [CX + 128, hip - 24], 15 * Math.min(1, dirt), "#7a4a86");
  }
}

let scratch: HTMLCanvasElement | null = null;

/** Gambar satu karakter ke konteks 600x1000 (kartu billboard). */
export function drawCharacter(c: Ctx, pose: Pose): void {
  scratch ??= document.createElement("canvas");
  scratch.width = CARD_W;
  scratch.height = CARD_H;
  const s = scratch.getContext("2d") as Ctx;
  s.lineCap = "round";
  s.lineJoin = "round";
  if (pose.action === "jatuh") {
    // terguling ke belakang, berputar pada pusat badan
    s.translate(CX, 600);
    s.rotate(-0.5);
    s.scale(0.9, 0.9);
    s.translate(-CX, -600);
  }
  drawFigure(s, pose);

  if (pose.rim) {
    // cahaya tepi DALAM saja: kiri-atas, kepala & badan, garis tinta tetap utuh
    const mass = document.createElement("canvas");
    mass.width = CARD_W;
    mass.height = CARD_H;
    const m = mass.getContext("2d") as Ctx;
    m.lineCap = "round";
    m.lineJoin = "round";
    m.setTransform(s.getTransform());
    massOnly = true;
    drawFigure(m, pose);
    massOnly = false;
    const r = document.createElement("canvas");
    r.width = CARD_W;
    r.height = CARD_H;
    const k = r.getContext("2d") as Ctx;
    k.drawImage(mass, 0, 0);
    k.globalCompositeOperation = "source-in";
    k.fillStyle = pose.rim;
    k.fillRect(0, 0, CARD_W, CARD_H);
    k.globalCompositeOperation = "destination-out";
    k.drawImage(mass, 15, 10);
    k.globalCompositeOperation = "destination-in";
    k.drawImage(mass, 7, 6);
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = "source-atop";
    s.drawImage(r, 0, 0);
    s.globalCompositeOperation = "source-over";
  }

  c.clearRect(0, 0, CARD_W, CARD_H);
  c.save();
  if (pose.flip) {
    c.translate(CARD_W, 0);
    c.scale(-1, 1);
  }
  c.drawImage(scratch, 0, 0);
  c.restore();
}
