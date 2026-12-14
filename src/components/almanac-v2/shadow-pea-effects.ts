import type { LocalEffectCue, PreviewBounds } from './plant-effect-cues';
import { battleScale, flightFrames } from './projectile-motion';

export function shadowPeaEffects(moonflowers: 0 | 1 | 2, mgp = false) {
  return {
    Shoot: (bounds: PreviewBounds, upgraded: boolean): LocalEffectCue[] => {
      const origin = { x: 79.81, y: -87.868, scale: 1, projectile: true };
      if (moonflowers) return [{ ...origin, scale: 0.6 / battleScale, frame: 12,
        armature: (moonflowers === 2 ? 'Ray1' : 'Ray0') + (mgp ? '_MGP' : ''), clip: 'Play' }];
      const end = bounds.right + 50;
      return Array.from({ length: mgp ? (upgraded ? 5 : 4) : 1 }, (_, i) =>
        ({ ...origin, frame: 14 + i, armature: 'Prj0', clip: 'i', toX: end, frames: flightFrames(end - origin.x, 8) }));
    },
    Food: (bounds: PreviewBounds): LocalEffectCue[] => {
      // No targets in the card. Unpowered and single-source orbs head to the
      // far side of the lane. Two sources instead aim at the center lawn tile.
      const central = moonflowers === 2;
      const x = central ? (bounds.left + bounds.right) / 2 : bounds.right * 0.86;
      const y = central ? (bounds.top + bounds.bottom) / 2 : 0;
      // Fit the charged orb above the muzzle without moving the plant camera.
      // The highest tier has a tall plume above its face.
      const orbScale = 0.4;
      const orbHeight = [78, 130, 175][moonflowers] * orbScale;
      const chargeY = Math.max(-90 / battleScale, bounds.top + orbHeight + 6);
      return [
        { frame: 15, armature: 'FoodPrj' + moonflowers, clip: 'Spawn', x: 0, y: chargeY,
          toX: x, toY: y, scale: orbScale, holdFrames: 21, frames: 36, projectile: true },
        { frame: 51, armature: 'FoodPar' + moonflowers, clip: 'Play', x, y, scale: 1, projectile: true },
      ];
    },
  };
}
