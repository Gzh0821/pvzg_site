import type { LocalEffectCue, PreviewBounds } from './plant-effect-cues';
import { battleScale, flightFrames } from './projectile-motion';

// The first cell change enters the launch tile. Fade on entering the fourth
// column ahead. Offscreen travel still uses the same range on a narrow card.
export function shortSporeEffects(x: number, height: number, release: number) {
  const end = (4 - 0.5) * 68 / battleScale;
  function spore(frame: number, food: boolean): LocalEffectCue {
    const worldHeight = height * battleScale + (food ? 15 - 30 * Math.random() : 0);
    const speed = 8 + (food ? 3 * Math.random() - 1.5 : 0);
    return { frame, x, y: -Math.max(1, worldHeight) / battleScale, toX: end,
      armature: 'prj0', clip: 'Idle', scale: 1, projectile: true, frames: flightFrames(end - x, speed) };
  }
  return {
    Shoot: [spore(release, false)],
    Food: () => Array.from({ length: 30 }, (_, i) => spore(2 + 2 * i, true)),
  };
}

function scaredySpore(bounds: PreviewBounds, frame: number, knockback: boolean, food = false): LocalEffectCue {
  const distance = bounds.right + 50;
  const speed = 8 + (food ? 3 * Math.random() : 0);
  return { frame, bone: 'hole', armature: knockback ? 'Spore2' : 'Spore0', clip: 'Idle', scale: 1,
    projectile: true, x: 0, y: food ? (30 * Math.random() - 15) / battleScale : 0, toX: distance, frames: flightFrames(distance, speed) };
}

export const scaredyEffects = {
  Shoot: (bounds: PreviewBounds) => [scaredySpore(bounds, 16, false)],
  Food: (bounds: PreviewBounds) => Array.from({ length: 40 }, (_, i) => scaredySpore(bounds, 0.5 + i * 1.5, true, true)),
};
export const knockbackSpore = (bounds: PreviewBounds) => [scaredySpore(bounds, 18, true)];
