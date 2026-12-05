import { Composition } from "remotion";
import { Persimpangan } from "./persimpangan/Persimpangan";
import { DURATION, FPS, HEIGHT, WIDTH, validateTimeline } from "./persimpangan/story";

validateTimeline();

export const Root: React.FC = () => (
  <Composition id="Persimpangan" component={Persimpangan} durationInFrames={DURATION} fps={FPS} width={WIDTH} height={HEIGHT} />
);
