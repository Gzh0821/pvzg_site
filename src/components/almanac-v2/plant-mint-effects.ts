import { groundFireTile } from './ground-fire-cues';
import type { EffectCue, PreviewBounds } from './plant-effect-cues';
import { lawnTarget } from './plant-lob-projectiles';
import { battleScale, flightFrames } from './projectile-motion';

// The almanac has no enemies or tombstones. Each strike draws a fresh lawn cell.
function randomCell(bounds: PreviewBounds) {
  return lawnTarget(bounds, Math.floor(Math.random() * 9), Math.floor(Math.random() * 5));
}

// The game lawn has 68 × 80.77 world-unit tiles. Board-wide effects share
// its proportions when all 45 cells are projected into the preview.
function lawnScale(bounds: PreviewBounds) {
  return Math.min((bounds.right - bounds.left) / (9 * 68), (bounds.bottom - bounds.top) / (5 * 80.77));
}

export const mintEffects = {
  appeasemint({ right }: PreviewBounds): EffectCue[] {
    const toX = right + 60;
    return Array.from({ length: 6 }, (_, i) => ({
      frame: 45 + i * 7.5, pack: 'pea-projectiles', armature: 'pea_g', clip: 'Idle',
      x: 0, y: -15 / battleScale, toX, frames: flightFrames(toX, 8), scale: 1, projectile: true,
    }));
  },

  armamint(bounds: PreviewBounds): EffectCue[] {
    const scale = 0.5 * lawnScale(bounds);
    const drop = 700 * (bounds.bottom - bounds.top) / (5 * 80.77);
    return Array.from({ length: 5 }, (_, i) => {
      const [x, y] = randomCell(bounds);
      const frame = 80 + (i + 1) * 7.5;
      // The missile starts above the lawn and takes 30 simulation ticks to hit.
      return [
        { frame, armature: 'Prj', clip: 'i', x, y: y - drop, toY: y,
          frames: 15, followRotation: true, scale, projectile: true },
        { frame: frame + 15, armature: 'Par', clip: 'Play', x, y, scale, projectile: true },
      ];
    }).flat();
  },

  spearmint(bounds: PreviewBounds): EffectCue[] {
    const x = bounds.left;
    const scale = 0.6 * lawnScale(bounds);
    const toX = bounds.right + 154 * scale;
    const unitsPerTick = 5 * (bounds.right - bounds.left) / (9 * 68);
    return Array.from({ length: 5 }, (_, lane) => ({
      frame: 20, armature: 'Saw', clip: 'Idle', x, y: lawnTarget(bounds, 0, lane)[1],
      toX, frames: (toX - x) / (2 * unitsPerTick), scale, projectile: true,
    }));
  },

  peppermint(bounds: PreviewBounds): EffectCue[] {
    const width = (bounds.right - bounds.left) / 9;
    const height = (bounds.bottom - bounds.top) / 5;
    const sourceColumn = Math.floor(-bounds.left / width);
    const sourceLane = Math.floor(-bounds.top / height);
    const cues: EffectCue[] = [];
    for (let lane = 0; lane < 5; lane++) {
      for (let column = 0; column < 9; column++) {
        const [x, y] = lawnTarget(bounds, column, lane);
        const distance = Math.abs(column - sourceColumn) + Math.abs(lane - sourceLane);
        const frame = 25 + distance * 30 / 18;
        // Fit the fire to its projected tile and let the plant remain visible in front.
        cues.push(...groundFireTile(frame, 60, x, y, 0.24 * width / 68, 0.06 * height / 80.77)
          .map(cue => ({ ...cue, ground: true })));
      }
    }
    return cues;
  },

  bombardmint(bounds: PreviewBounds): EffectCue[] {
    const scale = lawnScale(bounds);
    return Array.from({ length: 4 }, (_, i) => {
      const [x, y] = i ? randomCell(bounds) : [0, 0];
      const frame = i ? 22 + (i - 1) * 7.5 : 1;
      return [
        { frame, pack: 'cherry_bomb', armature: 'Explosion', clip: 'Play', x, y, scale: 0.7 * scale },
        { frame, pack: 'cherry_bomb', armature: 'Rear', clip: 'Play', x, y, scale: 0.5 * scale, ground: true },
      ];
    }).flat();
  },
};
