import { plantActionEffects } from './plant-action-effects';
import type { LocalEffectCue, PreviewBounds } from './plant-effect-cues';
import { battleScale, citronFoodSpeed, citronShootSpeed, flightFrames } from './projectile-motion';

const coconut = { x: 66.538, y: -79.306, scale: 1, projectile: true };
const plasma = { x: 0, y: -67.552, scale: 1, projectile: true };

function flight(frame: number, armature: string, origin: typeof coconut, end: number, speed: number) {
  const frames = Math.max(1, flightFrames(end - origin.x, speed));
  return { ...origin, frame, armature, clip: 'Idle', toX: end, frames };
}

function coconutFood(bounds: PreviewBounds): LocalEffectCue[] {
  // The heavy shell arms on entering the last column even on an empty lawn.
  const speedRetention = 1 / 1.2;
  const brakingDistance = 6 / battleScale * (1 - speedRetention ** 38) / (1 - speedRetention);
  const impact = bounds.right * 0.85;
  const ignite = Math.max(coconut.x, impact - brakingDistance);
  const shell = flight(24, 'PrjFood', coconut, ignite, 6);
  const frame = shell.frame + shell.frames;
  return [
    shell,
    { ...coconut, frame, armature: 'PrjFood', clip: 'Explode', x: ignite, toX: impact, frames: 19, speedRetention },
    { ...coconut, frame: frame + 19, armature: 'ParFood', clip: 'Play', x: impact, y: 0 },
  ];
}

export const cannonProjectiles = {
  coconutcannon: {
    Shoot: ({ right }: PreviewBounds) => [flight(12, 'Prj0', coconut, right + 114.5 * coconut.scale, 17)],
    Food: coconutFood,
  },
  citron: {
    Shoot: ({ right }: PreviewBounds) => [flight(9 / citronShootSpeed, 'Prj0', plasma, right + 86.67, 6)],
    Food: ({ right }: PreviewBounds) => [
      ...plantActionEffects.citron.Food,
      flight(18 / citronFoodSpeed, 'PrjFood', plasma, right + 111.72, 6),
    ],
  },
};
