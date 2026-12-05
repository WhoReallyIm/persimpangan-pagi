// Uji logika tanpa render: node scripts/cek.mjs
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
rmSync("out/cek-js", { recursive: true, force: true });
execSync("tsc -p tsconfig.stills.json --outDir out/cek-js", { stdio: "inherit" });
for (const f of ["story", "shots", "math", "layout", "lights"]) {
  const p = `out/cek-js/${f}.js`;
  writeFileSync(p, readFileSync(p, "utf8").replace(/(from\s+["'])(\.\/[^"']+?)(["'])/g, "$1$2.js$3"));
}
writeFileSync("out/cek-js/package.json", '{"type":"module"}');
const S = await import("../out/cek-js/story.js");
const L = await import("../out/cek-js/layout.js");
const M = await import("../out/cek-js/math.js");
let gagal = 0;
const cek = (ok, msg) => { console.log(ok ? "OK   " : "GAGAL", msg); if (!ok) gagal++; };

cek(S.SHOTS[0].a === 0 && S.SHOTS.at(-1).b === S.DURATION && S.SHOTS.every((s, i) => !i || s.a === S.SHOTS[i - 1].b), `${S.SHOTS.length} shot bersambung, total ${S.DURATION} frame`);
let bad = [], diam = [], dekat = 1e9, dekatDi = "", run = 0;
let prev = null;
for (let f = 0; f < S.DURATION; f++) {
  const i = S.shotAt(f);
  const c = S.cameraAt(i, f);
  const actors = S.actorsAt(i, f);
  if (![...c.pos, ...c.look, c.fov, ...actors.flatMap((a) => [...a.pos, a.phase, a.tilt])].every(Number.isFinite)) bad.push(f);
  const key = [...c.pos, ...c.look, c.fov];
  const same = prev && prev.i === i && key.every((v, k) => Math.abs(v - prev.key[k]) < 1e-4);
  run = same ? run + 1 : 0;
  if (run === 4) diam.push(f);
  prev = { i, key };
  for (const a of actors) {
    if (a.pos[1] < -0.5) continue;
    const top = a.action === "duduk" ? 0.8 : 1.7;
    for (let h = 0; h <= top; h += 0.1) {
      const d = M.dist(c.pos, [a.pos[0], a.pos[1] + h, a.pos[2]]);
      if (d < dekat) { dekat = d; dekatDi = `${S.SHOTS[i].id} f${f}`; }
    }
  }
}
cek(!bad.length, `nilai kamera & aktor valid di semua frame ${bad.slice(0, 5)}`);
cek(!diam.length, `tidak ada kamera diam >= 4 frame ${diam.slice(0, 5)}`);
cek(dekat >= 2, `jarak lensa-karakter terdekat ${dekat.toFixed(2)} m (${dekatDi})`);
const lay = L.makeLayout();
for (const [k, v] of Object.entries(lay)) console.log("     ", k, v.length);
const onPath = [...lay.reeds, ...lay.edge].filter((p) => L.pathDist(p.p[0], p.p[2]) < L.PATH_HALF).length;
cek(onPath === 0, "tidak ada ilalang di tengah jalur");
cek(lay.reeds.length > 600, "ilalang tinggi masih rapat setelah disaring");
process.exit(gagal ? 1 : 0);
