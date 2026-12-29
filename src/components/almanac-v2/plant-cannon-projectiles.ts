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

export const prismShot = ({ right }: PreviewBounds) =>
  [flight(8, 'prj0', { x: 39.826, y: -80.52, scale: 1, projectile: true }, right + 75, 8)];

// One stored charge. The attack emits at frame 5 and checks for another shot at 10.
export function mirrorShot(stage: number) {
  const charged = { CHG_0: 0 };
  return [
    { clip: 'ChargeStart' + stage, slots: charged },
    { clip: 'ChargeLoop' + stage, repeats: 3, slots: charged },
    { clip: 'ChargeAttack' + stage, toFrame: 5, slots: charged },
    { clip: 'ChargeAttack' + stage, fromFrame: 5, toFrame: 10, slots: { CHG_0: -1 } },
    'ChargeEnd' + stage,
  ];
}

export const mirrorProjectile = (stage: number) => ({ right }: PreviewBounds) => [{
  ...flight(5, 'prj0', { x: 0, y: -87.526, scale: 1, projectile: true }, right + 75, 8),
  onClip: 'ChargeAttack' + stage, pack: 'magnifyinggrass',
}];

export const cannonProjectiles = {
  aquavine: {
    // Both prefab references point to root/prj_point. Food overrides the
    // projectile height with zero at frame 45, where the socket is level.
    Shoot: ({ right }: PreviewBounds) => [{ ...flight(10, 'Prj0',
      { x: 0, y: 0, scale: 1, projectile: true }, right + 64, 8), bone: 'prj_point', clip: 'i' }],
    Food: ({ right }: PreviewBounds) => [{ ...flight(45, 'PrjFood',
      { x: 0, y: 0, scale: 1.2, projectile: true }, right + 160, 8), bone: 'prj_point', clip: 'idle' }],
  },
  cactus: {
    Shoot: ({ right }: PreviewBounds, upgraded: boolean) => [flight(18, upgraded ? 'PrjFood' : 'Prj0',
      { x: 53.48, y: -112.386, scale: 1, projectile: true }, right + 72, 11)],
  },
  mirrornut: {
    ...plantActionEffects.mirrornut,
    Shoot: mirrorProjectile(0),
  },
  guacodile: {
    Shoot: ({ right }: PreviewBounds) => [{ ...flight(31, 'prj0',
      { x: 25.827, y: -52.925, scale: 1, projectile: true }, right + 50, 8), clip: 'idle' }],
    Food: ({ right }: PreviewBounds) => [35, 90].flatMap(frame => {
      const runner = flight(frame, 'GuacodileShot', { x: 0, y: 0, scale: 1, projectile: true }, right + 100, 4.5);
      return [runner, { ...runner, armature: 'plantWave', pack: 'water-splash', background: 'water',
        scale: 0.5 / battleScale, ground: true }];
    }),
  },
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
