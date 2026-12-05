// Lembar kontak: node scripts/sheet.mjs out/lembar.jpg 0.25 f1,f2,... (default: tengah tiap shot)
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const [, , out = "out/lembar.jpg", scale = "0.25", list] = process.argv;
const mid = [45,150,240,300,375,465,540,600,668,725,765,885,1005,1095,1175,1245,1345,1440,1550,1640,1725,1800,1865,1935,2025,2145,2380];
const frames = list ? list.split(",").map(Number) : mid;
execSync(`rm -rf out/tmp && node scripts/stills.mjs out/tmp/f ${frames.join(",")} ${scale}`, { stdio: ["ignore", "ignore", "inherit"] });
writeFileSync("out/tmp/sheet.py", `
from PIL import Image, ImageDraw
import glob
fs=sorted(glob.glob('out/tmp/f*.png')); im=[Image.open(f).resize((270,480)) for f in fs]
cols=min(len(im),7); rows=(len(im)+cols-1)//cols
S=Image.new('RGB',(cols*276,rows*486),'white')
for i,(f,m) in enumerate(zip(fs,im)):
    d=ImageDraw.Draw(m); d.rectangle([0,0,52,16],fill='black'); d.text((4,3),'f'+f.split('f')[-1][:4],fill='white')
    S.paste(m,((i%cols)*276,(i//cols)*486))
S.save('${out}',quality=90)
`);
execSync("python3 out/tmp/sheet.py");
