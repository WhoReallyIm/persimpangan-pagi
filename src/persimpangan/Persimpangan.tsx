// Pembungkus Remotion. Layar bersih: tidak ada subtitel, teks, atau label apa pun.
import { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, Audio, getStaticFiles, staticFile, useCurrentFrame } from "remotion";
import { HEIGHT, WIDTH } from "./story";
import { createWorld } from "./world";

export const AUDIO_FILE = "nah ini.mp3";

export const Persimpangan: React.FC = () => {
  const frame = useCurrentFrame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<ReturnType<typeof createWorld> | null>(null);
  // --scale mengubah devicePixelRatio: buffer kanvas ikut resolusi keluaran
  const dpr = window.devicePixelRatio || 1;
  const hasAudio = getStaticFiles().some((f) => f.name === AUDIO_FILE);

  useLayoutEffect(() => {
    if (!canvas.current) return;
    world.current ??= createWorld(canvas.current);
    world.current.render(frame);
  }, [frame]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <canvas ref={canvas} width={Math.round(WIDTH * dpr)} height={Math.round(HEIGHT * dpr)} style={{ width: WIDTH, height: HEIGHT }} />
      {hasAudio ? <Audio src={staticFile(AUDIO_FILE)} volume={1} /> : null}
    </AbsoluteFill>
  );
};
