// Merakit dunia dan merender satu frame secara deterministik.
import { blob, clump, coverPieces, flower, geo, instances, lip, pit, rock, terrain, tree, trunk } from "./build";
import { CARD_M, makeCast } from "./cast";
import { canvasTexture, draw, mesh, msaa, program, target, type GL, type Mesh, type Program, type Target } from "./gl";
import { DEST, height, HOLE, HOLE_R, makeLayout } from "./layout";
import { lightAt, type Preset } from "./lights";
import { add, basis, clamp, dist, dot, mul, multiply, norm, perspective, rng, sub, viewMatrix, type Basis, type V3 } from "./math";
import { GROUND_BOUNDS, groundMap, leaf, puff, softDot } from "./paint";
import * as S from "./shade";
import { actorsAt, cameraAt, COVER_BREAK, fadeOut, presetOf, SHOTS, shotAt, XFADE, XFADE_LEN, type ActorState, type Cam } from "./story";

const NEAR = 0.15;
const FAR = 600;

export function createWorld(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false, alpha: false }) as GL;
  if (!gl) throw new Error("WebGL2 tidak tersedia. Pakai --gl=angle saat render.");
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("EXT_color_buffer_float tidak tersedia.");
  const W = canvas.width;
  const H = canvas.height;
  const px = H / 1920; // semua parameter piksel diskalakan

  const P = {
    world: program(gl, S.WORLD_VS, S.WORLD_FS),
    ground: program(gl, S.WORLD_VS, S.GROUND_FS),
    card: program(gl, S.CARD_VS, S.CARD_FS),
    soft: program(gl, S.CARD_VS, S.SOFT_FS),
    sky: program(gl, S.QUAD_VS, S.SKY_FS),
    bright: program(gl, S.QUAD_VS, S.BRIGHT_FS),
    blur: program(gl, S.QUAD_VS, S.BLUR_FS),
    post: program(gl, S.QUAD_VS, S.POST_FS),
  };

  const q = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0];
  const quad = mesh(gl, { pos: q, nrm: q.map(() => 0), col: q.map(() => 0), sway: [0, 0, 0, 0, 0, 0] });

  const layout = makeLayout();
  const ground = mesh(gl, terrain());
  const pitMesh = mesh(gl, pit());
  const groundTex = canvasTexture(gl, groundMap());
  const dotTex = canvasTexture(gl, softDot());
  const puffTex = canvasTexture(gl, puff());
  const leafTex = canvasTexture(gl, leaf());
  const cardTex = makeCast(gl);

  const split = <T>(list: T[], k: number) => list.filter((_, i) => i % 3 === k);
  const leaves: Mesh[] = [];
  const shortColors = ["#8ca552", "#7a9a4c", "#a8a85a"];
  const reedColors = ["#a9a45a", "#8f9c52", "#bfae66"];
  for (let k = 0; k < 3; k++) {
    leaves.push(mesh(gl, clump(100 + k, 8, 0.075, 0.28, shortColors[k]), instances(split(layout.short, k))));
    leaves.push(mesh(gl, clump(200 + k, 15, 0.021, 0.22, reedColors[k], 4), instances(split(layout.reeds, k))));
    leaves.push(mesh(gl, clump(300 + k, 12, 0.03, 0.22, reedColors[(k + 1) % 3], 1), instances(split(layout.edge, k))));
  }
  ["#fff3c9", "#f4b6a0", "#f6d45a"].forEach((c, k) => leaves.push(mesh(gl, flower(c), instances(split(layout.flowers, k)))));

  const solids: { m: Mesh; ink: number }[] = [];
  // kerikil kecil tanpa tinta; batu besar bertinta
  ["#b09a7a", "#c2ad8b", "#99897a"].forEach((c, k) => {
    const list = split(layout.pebbles, k);
    solids.push({ m: mesh(gl, rock(k * 3 + 1, c), instances(list.filter((p) => p.s < 0.1))), ink: 0 });
    solids.push({ m: mesh(gl, rock(k * 3 + 2, c), instances(list.filter((p) => p.s >= 0.1))), ink: 0.55 });
  });
  solids.push({ m: mesh(gl, tree(), instances(layout.trees)), ink: 1 });
  // penanda tujuan: tugu batu bersusun dengan bendera kain polos
  const cairn = geo();
  blob(cairn, [0, 0.2, 0], 0.46, 0.24, 0.42, "#a59b8f", 2, 0.08);
  blob(cairn, [0.03, 0.54, 0], 0.34, 0.18, 0.31, "#bcb09e", 5, 0.09);
  blob(cairn, [-0.01, 0.8, 0], 0.22, 0.14, 0.2, "#968f8c", 8, 0.1);
  const pole = trunk(geo(), 2.3, 0.04, 0.03, "#6e4a36");
  blob(pole, [0.3, 2.08, 0], 0.3, 0.17, 0.025, "#f2e3bd", 3, 0.05, 2, 0.05);
  const at = (p: V3, s = 1) => new Float32Array([p[0], height(p[0], p[2]), p[2], s, 0, 0, 0.5]);
  solids.push({ m: mesh(gl, cairn, at([DEST[0] - 1.25, 0, DEST[2] - 0.2])), ink: 1 });
  solids.push({ m: mesh(gl, pole, at([DEST[0] - 1.3, 0, DEST[2] - 1.1])), ink: 0.8 });

  const lipMesh = mesh(gl, lip());
  const cover = coverPieces().map((c) => ({ m: mesh(gl, c.geo), at: c.at }));
  // rumput penyamar yang tumbuh di atas anyaman
  const tufts = Array.from({ length: 16 }, (_, k) => {
    const r = rng(500 + k);
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * HOLE_R * 0.85;
    return { m: mesh(gl, clump(400 + k, 7, 0.05, 0.2, ["#8ca552", "#a8a85a", "#7a9a4c"][k % 3])), at: [HOLE[0] + Math.cos(a) * d, 0.01, HOLE[2] + Math.sin(a) * d] as V3, s: 0.14 + r() * 0.14 };
  });

  const sceneMS = msaa(gl, W, H, 4);
  const scene: Target = target(gl, W, H, true);
  const bw = Math.max(1, W >> 2);
  const bh = Math.max(1, H >> 2);
  const bloomA = target(gl, bw, bh);
  const bloomB = target(gl, bw, bh);

  const instanceBuffer = (m: Mesh, p: V3, s: number, rot: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([p[0], p[1], p[2], s, rot, 0, 0.5]));
  };

  function renderShot(i: number, frame: number, alpha: number): void {
    const shot = SHOTS[i];
    const cam: Cam = cameraAt(i, frame);
    const L: Preset = lightAt(shot.id, presetOf(i), frame);
    const b: Basis = basis(cam.pos, cam.look, cam.roll);
    const aspect = W / H;
    const vp = multiply(perspective(cam.fov, aspect, NEAR, FAR), viewMatrix(cam.pos, b));
    const time = frame / 30;
    const tanY = Math.tan((cam.fov * Math.PI) / 360);

    // matahari relatif kamera, dibekukan per shot
    const c0 = cameraAt(i, shot.a);
    const yaw = Math.atan2(c0.look[0] - c0.pos[0], -(c0.look[2] - c0.pos[2]));
    const az = yaw + (L.sunAz * Math.PI) / 180;
    const el = (L.sunEl * Math.PI) / 180;
    const sunDir: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];

    const common = (p: Program) => {
      p.use();
      p.set("uVP", vp);
      p.set("uCam", cam.pos);
      p.set("uTime", time);
      p.set("uSunDir", sunDir);
      p.set("uSunCol", L.sun);
      p.set("uAmb", L.amb);
      p.set("uFog", L.fog);
      p.set("uFogNear", L.fogNear);
      p.set("uFogFar", L.fogFar);
      p.set("uSplit", L.split);
      p.set("uGlow", L.glow);
      p.set("uMist", L.mist);
      p.set("uInk", 0);
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneMS);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    P.sky.use();
    P.sky.set("uRight", b.right);
    P.sky.set("uUp", b.up);
    P.sky.set("uFwd", b.fwd);
    P.sky.set("uTan", [tanY * aspect, tanY]);
    P.sky.set("uSkyTop", L.skyTop);
    P.sky.set("uSkyHor", L.skyHor);
    P.sky.set("uSunDir", sunDir);
    P.sky.set("uSunCol", L.sun);
    P.sky.set("uFog", L.fog);
    P.sky.set("uGlow", L.glow);
    P.sky.set("uTime", time);
    draw(gl, quad);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    common(P.ground);
    P.ground.tex("uMap", 0, groundTex);
    P.ground.set("uBounds", GROUND_BOUNDS);
    P.ground.set("uHole", [HOLE[0], HOLE[2], HOLE_R]);
    draw(gl, ground);

    common(P.world);
    P.world.set("uLeaf", 0);
    draw(gl, pitMesh);
    draw(gl, lipMesh);
    for (const s of solids) {
      // badan lalu cangkang tinta (inverted hull)
      draw(gl, s.m);
      if (!s.ink) continue;
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.frontFace(gl.CW);
      P.world.set("uInk", s.ink);
      draw(gl, s.m);
      P.world.set("uInk", 0);
      gl.frontFace(gl.CCW);
      gl.disable(gl.CULL_FACE);
    }
    P.world.set("uLeaf", 1);
    for (const m of leaves) draw(gl, m);

    // penutup lubang: utuh, lalu ambrol saat diinjak
    const broken = shot.id[0] >= "3" ? frame - COVER_BREAK : -1;
    if (shot.id !== "5B" ? broken < 40 : frame < 1330) {
      const t = shot.id === "5B" ? clamp((frame - 1314) / 16) : clamp(broken / 34);
      P.world.set("uLeaf", 0);
      const r = rng(8);
      cover.forEach((c) => {
        const delay = r() * 0.3;
        const k = clamp((t - delay) / (1 - delay));
        const inward = k * 0.35;
        const p: V3 = [c.at[0] + (HOLE[0] - c.at[0]) * inward, c.at[1] - k * k * (2.2 + r()), c.at[2] + (HOLE[2] - c.at[2]) * inward];
        instanceBuffer(c.m, p, 1, k * (r() - 0.5) * 5);
        draw(gl, c.m);
      });
      P.world.set("uLeaf", 1);
      tufts.forEach((c, n) => {
        const k = clamp((t - (n % 5) * 0.05) / 0.75);
        instanceBuffer(c.m, [c.at[0], c.at[1] - k * k * 2.4, c.at[2]], c.s, n);
        draw(gl, c.m);
      });
    }

    const actors = actorsAt(i, frame);

    // kartu karakter
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const flatRight = norm([b.right[0], 0, b.right[2]]);
    const tintOf: V3 = [0, 1, 2].map((k) => clamp(0.55 + 0.3 * L.sun[k] + 0.26 * L.amb[k], 0, 1.12)) as V3;
    for (const a of actors) {
      const tex = cardTex(a, L.rim);
      common(P.card);
      P.card.tex("uMap", 0, tex);
      P.card.set("uOrigin", a.pos);
      P.card.set("uRight", flatRight);
      // tegak mengikuti sebagian kemiringan kamera agar tidak gepeng dari atas
      P.card.set("uUp", norm(add(mul([0, 1, 0], 0.5), mul(b.up, 0.5))));
      // pada pandangan dari bukit, karakter diperbesar agar tetap terbaca
      const big = shot.id[0] >= "7" ? 1.9 : 1;
      P.card.set("uSize", [CARD_M.w * big, CARD_M.h * a.breathe * big]);
      P.card.set("uAnchor", [0.5, CARD_M.anchorY]);
      P.card.set("uRot", a.tilt);
      P.card.set("uTint", tintOf);
      draw(gl, quad);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    // lapisan transparan
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const sprite = (tex: WebGLTexture, p: V3, w: number, h: number, color: number[], flat = false, rot = 0) => {
      P.soft.tex("uMap", 0, tex);
      P.soft.set("uOrigin", p);
      P.soft.set("uRight", flat ? [1, 0, 0] : b.right);
      P.soft.set("uUp", flat ? [0, 0, -1] : b.up);
      P.soft.set("uSize", [w, h]);
      P.soft.set("uAnchor", [0.5, 0.5]);
      P.soft.set("uRot", rot);
      P.soft.set("uColor", color);
      draw(gl, quad);
    };
    common(P.soft);

    // bayangan kontak + ekor bayangan menjauhi matahari
    for (const a of actors) {
      if (a.pos[1] < -0.02 || a.action === "jatuh") continue;
      const y = height(a.pos[0], a.pos[2]) + 0.015;
      const wide = a.action === "duduk" ? 1.15 : 0.62;
      sprite(dotTex, [a.pos[0], y, a.pos[2]], wide, 0.42, [0.1, 0.06, 0.16, 0.5], true);
      const away = norm([-sunDir[0], 0, -sunDir[2]]);
      const len = clamp(1.1 / Math.tan(el), 0.6, 4);
      for (let k = 1; k <= 5; k++) {
        const u = (k / 5) * len;
        sprite(dotTex, [a.pos[0] + away[0] * u, y, a.pos[2] + away[2] * u], 0.5, 0.5, [0.1, 0.06, 0.16, 0.2 * (1 - k / 7)], true);
      }
    }

    // kabut tipis mengambang ke kanan
    {
      const r = rng(1234);
      for (let k = 0; k < 90; k++) {
        const x = ((r() * 60 + time * (0.18 + r() * 0.25)) % 60) - 30;
        const p: V3 = [x, 0.25 + r() * 1.1, 8 - r() * 75];
        const d = dist(p, cam.pos);
        const a = L.mist * 0.2 * clamp((d - 6) / 10) * (x > 4 ? 1 - 0.6 * L.split : 1);
        const w = 4 + r() * 6;
        if (a > 0.005) sprite(puffTex, p, w, w * 0.32, [...L.fog.map((v) => Math.min(1, v * 1.08)), a]);
      }
    }

    // debu & daun saat jatuh
    const burst = (start: number, origin: V3, n: number) => {
      const t = (frame - start) / 30;
      if (t < 0 || t > 2.6) return;
      const r = rng(start);
      for (let k = 0; k < n; k++) {
        const a = r() * 6.28;
        const sp = 0.3 + r() * 0.9;
        const isLeaf = k % 3 === 0;
        const p: V3 = [
          origin[0] + Math.cos(a) * (0.45 + sp * Math.min(t, 1.1) * 0.7),
          origin[1] + (isLeaf ? Math.max(0.03, (1.3 + r() * 1.7) * t - 1.8 * t * t) : 0.1 + t * (0.15 + r() * 0.35)),
          origin[2] + Math.sin(a) * (0.45 + sp * Math.min(t, 1.1) * 0.7),
        ];
        if (isLeaf) sprite(leafTex, p, 0.13, 0.13, [0.62, 0.64, 0.3, 1 - clamp((t - 1.8) / 0.8)], false, a + t * 5 * (k % 2 ? 1 : -1));
        else sprite(dotTex, p, 0.2 + t * 0.35, 0.18 + t * 0.28, [0.72, 0.62, 0.5, 0.42 * (1 - t / 2.6)]);
      }
    };
    if (shot.id[0] === "3") {
      burst(COVER_BREAK, HOLE, 36);
      burst(748, HOLE, 54);
    }
    if (shot.id === "5B") burst(1318, HOLE, 40);

    // partikel cahaya melayang
    if (L.motes > 0.02) {
      gl.blendFunc(gl.ONE, gl.ONE);
      const r = rng(4321);
      const fwd = b.fwd;
      for (let k = 0; k < 110; k++) {
        const depth = 2.5 + r() * 14;
        const sx = (r() * 2 - 1) * tanY * aspect * depth;
        const sy = (r() * 2 - 1) * tanY * depth;
        const phase = r() * 6.28;
        const p = add(add(add(cam.pos, mul(fwd, depth)), mul(b.right, sx + Math.sin(time * 0.5 + phase) * 0.18 + 0.0)), mul(b.up, sy + Math.sin(time * 0.37 + phase * 2) * 0.14));
        if (p[1] < 0.15) continue;
        const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + phase * 3);
        const s = 0.018 + r() * 0.03;
        const e = L.motes * tw * 1.1;
        sprite(dotTex, p, s, s, [L.sun[0] * e, L.sun[1] * e * 0.95, L.sun[2] * e * 0.8, 0.9]);
      }
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // resolve MSAA
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sceneMS);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);

    // bloom
    const pass = (p: Program, to: Target, from: WebGLTexture, step: number[]) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
      gl.viewport(0, 0, to.w, to.h);
      p.use();
      p.tex("uMap", 0, from);
      p.set("uStep", step);
      p.set("uThreshold", 0.97);
      draw(gl, quad);
    };
    pass(P.bright, bloomA, scene.color, [1 / W, 1 / H]);
    for (let k = 1; k <= 2; k++) {
      pass(P.blur, bloomB, bloomA.color, [(k * 1.8 * px * 4) / W, 0]);
      pass(P.blur, bloomA, bloomB.color, [0, (k * 1.8 * px * 4) / H]);
    }

    // komposit ke layar
    const focusPoint: V3 = actors.length ? add(actors[shot.id === "5B" ? 1 : 0].pos, [0, actors[0].action === "duduk" ? 0.7 : 1.3, 0]) : cam.look;
    const focus = shot.id === "2D" || shot.id === "3A" ? dist(cam.pos, [HOLE[0], 0.2, HOLE[2]]) : Math.max(0.5, dot(sub(focusPoint, cam.pos), b.fwd));
    const sunZ = dot(sunDir, b.fwd);
    const sunUv = [0.5 + dot(sunDir, b.right) / (Math.max(sunZ, 0.2) * tanY * aspect * 2), 0.5 + dot(sunDir, b.up) / (Math.max(sunZ, 0.2) * tanY * 2)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    if (alpha < 1) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    P.post.use();
    P.post.tex("uMap", 0, scene.color);
    P.post.tex("uDepth", 1, scene.depth!);
    P.post.tex("uBloom", 2, bloomA.color);
    P.post.set("uPx", [1 / W, 1 / H]);
    P.post.set("uNear", NEAR);
    P.post.set("uFar", FAR);
    P.post.set("uFocus", focus);
    P.post.set("uDof", shot.dof * px);
    P.post.set("uSat", L.sat);
    P.post.set("uSun", sunUv);
    P.post.set("uSunCol", L.sun);
    P.post.set("uGlow", L.glow * clamp(sunZ * 1.6));
    const hurt = shot.id === "3C" ? clamp((frame - 748) / 5) * (1 - 0.4 * clamp((frame - 780) / 30)) : 0;
    P.post.set("uVignette", 0.2 + 0.55 * hurt + (shot.id[0] === "3" ? 0.12 : 0) + (shot.id === "8" ? 0.22 * clamp((frame - 2220) / 150) : 0));
    P.post.set("uFade", fadeOut(frame));
    P.post.set("uAlpha", alpha);
    draw(gl, quad);
    gl.disable(gl.BLEND);
    // lepas tekstur agar tidak terjadi feedback loop pada frame berikutnya
    for (let u = 0; u < 3; u++) {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  return {
    render(frame: number): void {
      const i = shotAt(frame);
      const x = XFADE.find((f) => frame >= f && frame < f + XFADE_LEN);
      if (x !== undefined && i > 0) {
        renderShot(i - 1, frame, 1);
        renderShot(i, frame, (frame - x + 1) / (XFADE_LEN + 1));
      } else renderShot(i, frame, 1);
      gl.finish();
    },
  };
}

export type ActorList = ActorState[];
