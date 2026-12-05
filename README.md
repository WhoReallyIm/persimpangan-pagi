# Persimpangan Pagi

Video vertikal 1080x1920, 30 fps, 2.490 frame (83 detik). Layar bersih: tanpa subtitel atau teks.

## Menjalankan

1. `npm install`
2. Salin `nah ini.mp3` ke folder `public/` (nama persis sama). Tanpa file ini video tetap ter-render, tetapi **tanpa suara**.
3. `npm run studio` untuk pratinjau, `npm run render` untuk hasil akhir 1440x2560.

## Status pengujian

- Mesin dunia, kamera, dan karakter: sudah dirender dan diperiksa di Chromium (GPU perangkat lunak).
- Pembungkus Remotion (`index.ts`, `Root.tsx`, `Persimpangan.tsx`, `remotion.config.ts`): **belum pernah dijalankan**. Hanya dicek tipenya dengan deklarasi tiruan.
- Versi paket di `package.json` belum diuji pasang.

## Catatan teknis

- 3D ditulis langsung dengan WebGL2 (bukan three.js).
- Mengikuti struktur `SKILL.md`; file referensi `cast.ts`, `story.ts`, `build.ts` Anda tidak diterima.
- Garis tinta dunia hanya pada batu besar, pohon, dan tugu. Bayangan memakai sprite lunak, bukan shadow map.
- Belum ada SFX dan musik.

## Peta file (`src/persimpangan/`)

| File | Isi |
|---|---|
| `shots.ts` | 27 shot: frame, kamera, DOF, aktor |
| `story.ts` | gerak kamera, guncangan, transisi, akting |
| `lights.ts` | preset cahaya |
| `layout.ts` | jalur, lubang, medan, sebaran vegetasi, jarak aman |
| `build.ts`, `paint.ts` | geometri dan tekstur |
| `shade.ts`, `gl.ts`, `math.ts` | shader dan pembantu |
| `world.ts` | perakitan dan render per frame |
| `toon.ts`, `cast.ts` | karakter 2D dan billboard |

## Alat bantu (butuh `tsc`, Playwright, Chromium, ffmpeg, Pillow terpasang global)

- `node scripts/cek.mjs` : uji logika semua frame
- `node scripts/stills.mjs out/s 45,600 0.5` : frame diam
- `node scripts/sheet.mjs` : lembar kontak 27 shot
- `node scripts/video.mjs out/pratinjau.mp4 0.5` : video pratinjau tanpa suara
