// Karakter sebagai kartu billboard: tekstur digambar ulang hanya saat pose berubah.
import { canvasTexture, type GL } from "./gl";
import type { ActorState } from "./story";
import { CARD_H, CARD_W, drawCharacter, SOLE_Y } from "./toon";

export const CARD_M = { w: (CARD_W / 800) * 1.7, h: (CARD_H / 800) * 1.7, anchorY: 1 - SOLE_Y / CARD_H };

export function makeCast(gl: GL) {
  const slots = new Map<string, { key: string; tex: WebGLTexture; canvas: HTMLCanvasElement }>();
  return (a: ActorState, rim: string): WebGLTexture => {
    const pose = { who: a.who, view: a.view, action: a.action, face: a.face, flip: a.flip, phase: a.phase, blink: a.blink, dirt: a.dirt, rim };
    const key = JSON.stringify(pose);
    let slot = slots.get(a.who);
    if (!slot) {
      const canvas = document.createElement("canvas");
      canvas.width = CARD_W;
      canvas.height = CARD_H;
      slot = { key: "", canvas, tex: gl.createTexture()! };
      slots.set(a.who, slot);
    }
    if (slot.key !== key) {
      drawCharacter(slot.canvas.getContext("2d")!, pose);
      canvasTexture(gl, slot.canvas, slot.tex);
      slot.key = key;
    }
    return slot.tex;
  };
}
