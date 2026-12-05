// Tekstur Canvas2D: peta tanah + jalur setapak, sprite lunak, daun.
import { HOLE, PATHS, PATH_HALF } from "./layout";
import { rng } from "./math";

export const GROUND_BOUNDS = [-44, -112, 90, 146]; // x0, z0, lebar, dalam (m)

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

export function groundMap(): HTMLCanvasElement {
  const [x0, z0, w, d] = GROUND_BOUNDS;
  const ppm = 22;
  const [c, g] = canvas(w * ppm, d * ppm);
  const X = (x: number) => (x - x0) * ppm;
  const Z = (z: number) => (z - z0) * ppm;
  const r = rng(7);
  const blob = (x: number, y: number, rx: number, ry: number, color: string, alpha = 1) => {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, r() * 3.14, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  };
  g.fillStyle = "#77904f";
  g.fillRect(0, 0, c.width, c.height);
  const greens = ["#657f45", "#8aa056", "#9aa35b", "#5d7a48", "#a49a5e", "#82945a"];
  for (let i = 0; i < 5200; i++) blob(r() * c.width, r() * c.height, 8 + r() * 60, 5 + r() * 30, greens[(r() * greens.length) | 0], 0.28);
  for (let i = 0; i < 38000; i++) {
    const x = r() * c.width;
    const y = r() * c.height;
    g.strokeStyle = r() < 0.5 ? "#55703d" : "#a9b668";
    g.globalAlpha = 0.5;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 7);
    g.stroke();
    g.globalAlpha = 1;
  }
  const stroke = (width: number, color: string, alpha: number, jitter: number) => {
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.lineWidth = width * ppm;
    for (const line of PATHS) {
      g.beginPath();
      line.forEach(([x, z], i) => {
        const px = X(x) + (r() - 0.5) * jitter;
        if (i) g.lineTo(px, Z(z));
        else g.moveTo(px, Z(z));
      });
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  stroke(PATH_HALF * 2 + 0.55, "#8d8250", 0.75, 3);
  stroke(PATH_HALF * 2 + 0.2, "#7a5f40", 0.9, 0); // tepi jalur gelap
  stroke(PATH_HALF * 2 - 0.05, "#bd9a6a", 1, 0);
  stroke(PATH_HALF * 1.15, "#cfae7c", 0.8, 2);
  stroke(0.16, "#a98a60", 0.45, 5); // alur bekas kaki
  // butiran, kerikil, dan retakan di jalur
  for (const line of PATHS) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const n = Math.hypot(bx - ax, bz - az) * 55;
      for (let k = 0; k < n; k++) {
        const t = r();
        const px = X(ax + (bx - ax) * t + (r() - 0.5) * PATH_HALF * 2.2);
        const py = Z(az + (bz - az) * t + (r() - 0.5) * 0.4);
        const s = 0.8 + r() * r() * 4.5;
        blob(px + 1, py + 1.5, s, s * 0.75, "#6d5339", 0.55);
        blob(px, py, s, s * 0.75, ["#d9bd8d", "#a88862", "#c6a878", "#e2cba0"][(r() * 4) | 0], 0.85);
      }
    }
  }
  // tanah lembap di sekeliling lubang
  const grad = g.createRadialGradient(X(HOLE[0]), Z(HOLE[2]), 0.7 * ppm, X(HOLE[0]), Z(HOLE[2]), 1.5 * ppm);
  grad.addColorStop(0, "rgba(72,50,38,0.55)");
  grad.addColorStop(1, "rgba(72,50,38,0)");
  g.fillStyle = grad;
  g.fillRect(X(HOLE[0]) - 40, Z(HOLE[2]) - 40, 80, 80);
  return c;
}

export function softDot(inner = 0): HTMLCanvasElement {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, inner, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
}

export function puff(): HTMLCanvasElement {
  const [c, g] = canvas(256, 128);
  const r = rng(99);
  for (let i = 0; i < 60; i++) {
    const x = 128 + (r() - 0.5) * 150;
    const y = 64 + (r() - 0.5) * 40;
    const s = 14 + r() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, "rgba(255,255,255,0.16)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  return c;
}

export function leaf(): HTMLCanvasElement {
  const [c, g] = canvas(64, 64);
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#241726";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(6, 56);
  g.quadraticCurveTo(10, 10, 58, 8);
  g.quadraticCurveTo(52, 54, 6, 56);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(8, 54);
  g.lineTo(44, 20);
  g.lineWidth = 3;
  g.stroke();
  return c;
}
