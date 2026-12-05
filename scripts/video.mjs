// Video pratinjau tanpa Remotion: node scripts/video.mjs out/pratinjau.mp4 0.5 [dari] [sampai]
import { execSync, spawn } from "node:child_process";
import { rmSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [, , out = "out/pratinjau.mp4", scale = "0.5", from = "0", to = "2490"] = process.argv;
rmSync("out/js", { recursive: true, force: true });
execSync("tsc -p tsconfig.stills.json", { stdio: "inherit" });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("[error]", e.message));
await page.route("http://x/**", (route) => {
  const path = new URL(route.request().url()).pathname.slice(1);
  if (!path) return route.fulfill({ contentType: "text/html", body: "<canvas id=c></canvas>" });
  route.fulfill({ contentType: "text/javascript", body: readFileSync(`out/js/${path.replace(/\.js$/, "")}.js`, "utf8").replace(/(from\s+["'])(\.\/[^"']+?)(["'])/g, "$1$2.js$3") });
});
await page.goto("http://x/");
await page.evaluate(async (s) => {
  const m = await import("http://x/world.js");
  const c = document.getElementById("c");
  c.width = Math.round(1080 * s);
  c.height = Math.round(1920 * s);
  window.world = m.createWorld(c);
}, Number(scale));
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
const t0 = Date.now();
for (let f = Number(from); f < Number(to); f++) {
  const url = await page.evaluate((f) => { window.world.render(f); return document.getElementById("c").toDataURL("image/jpeg", 0.93); }, f);
  if (!ff.stdin.write(Buffer.from(url.split(",")[1], "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
  if (f % 150 === 0) console.log("frame", f, ((Date.now() - t0) / 1000).toFixed(0), "s");
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
console.log("selesai", out, ((Date.now() - t0) / 1000).toFixed(0), "s");
