// Render frame diam tanpa Remotion: node scripts/stills.mjs out/s 0,100,500 [skala]
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const [, , prefix = "out/s", list = "0", scale = "0.5"] = process.argv;
rmSync("out/js", { recursive: true, force: true });
execSync("tsc -p tsconfig.stills.json", { stdio: "inherit" });
mkdirSync(prefix.split("/").slice(0, -1).join("/") || ".", { recursive: true });

export async function openWorld(scale) {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage();
  page.on("console", (m) => console.log("[browser]", m.text()));
  page.on("pageerror", (e) => console.log("[error]", e.message));
  await page.route("http://x/**", (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path) return route.fulfill({ contentType: "text/html", body: "<canvas id=c></canvas>" });
    const body = readFileSync(`out/js/${path.replace(/\.js$/, "")}.js`, "utf8").replace(/(from\s+["'])(\.\/[^"']+?)(["'])/g, "$1$2.js$3");
    route.fulfill({ contentType: "text/javascript", body });
  });
  await page.goto("http://x/");
  await page.evaluate(async (s) => {
    const m = await import("http://x/world.js");
    const c = document.getElementById("c");
    c.width = Math.round(1080 * s);
    c.height = Math.round(1920 * s);
    window.world = m.createWorld(c);
  }, scale);
  const frame = async (f, type = "image/png") =>
    Buffer.from((await page.evaluate(([f, type]) => { window.world.render(f); return document.getElementById("c").toDataURL(type, 0.92); }, [f, type])).split(",")[1], "base64");
  return { browser, frame };
}

const w = await openWorld(Number(scale));
for (const f of list.split(",").map(Number)) {
  const t = Date.now();
  writeFileSync(`${prefix}${String(f).padStart(4, "0")}.png`, await w.frame(f));
  console.log("frame", f, Date.now() - t, "ms");
}
await w.browser.close();
