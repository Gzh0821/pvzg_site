import { groundFireTile } from './ground-fire-cues';
import type { PlantAnimationConfig } from './plant-animations';
import type { EffectCue, PreviewBounds } from './plant-effect-cues';
import { slingVolley } from './plant-lob-projectiles';
import {
  gooFood, peaPodShots, peaProjectiles, seaShooterEffects, shot, skyPeas, threepeaterFood, volley, type Shot,
} from './plant-pea-projectiles';
import { snapConfig } from './plant-ranged-animations';
import { flightFrames } from './projectile-motion';
import { shadowPeaEffects } from './shadow-pea-effects';

const pea = { pack: 'pea-projectiles', armature: 'pea0' };
const yellow = { ...pea, armature: 'YellowPeaPrj', followRotation: true };
const blue = { ...yellow, armature: 'BluePeaPrj' };
const back = { ...pea, x: -73.042, y: -78.764, toX: -390 };
const front = { ...pea, x: 75.194, y: -69.026 };
const peaPacks = ['pea-projectiles'];

// A fifth Shoot event becomes active after Plant Food. Other muzzles
// (Repeater, rear Split Pea, Pea Pod) emit a whole burst on the same event.
function burst(shots: EffectCue[], upgraded: boolean, simultaneous = false) {
  const count = upgraded ? 5 : 4;
  return shots.flatMap(cue => Array.from({ length: count }, (_, i) => {
    const y = simultaneous ? (i - (count - 1) / 2) * 5 : 0;
    const speed = simultaneous ? 1.36 + i * 0.17 : 1.7;
    return { ...cue, frame: cue.frame + (simultaneous ? 0 : i), y: cue.y + y,
      toY: cue.toY === undefined ? undefined : cue.toY + y, frames: cue.frames! / speed,
      laneFrames: cue.laneFrames === undefined ? undefined : cue.laneFrames / speed };
  }));
}

function rapidShot(frame: number, data: Shot) {
  return (_: PreviewBounds, upgraded: boolean) => burst([shot(frame, data)], upgraded);
}

export function podBurst(heads: number) {
  return (_: PreviewBounds, upgraded: boolean) => burst(peaPodShots(heads), upgraded, true);
}

function gatlingShoot(_: PreviewBounds, upgraded: boolean) {
  const shots = [...peaProjectiles.gatling.Shoot];
  if (upgraded) {
    for (const frame of [19, 27]) {
      for (const slope of [-1.2, -0.5, 0.5, 1.2]) {
        shots.push(shot(frame, { ...pea, x: 1.624, toX: 340, toY: -79.306 + 338 * slope,
          frames: flightFrames(338 * Math.hypot(1, slope), 8) }));
      }
    }
  }
  return burst(shots, upgraded, true);
}

function gatlingFood({ left, right, top, bottom }: PreviewBounds) {
  const choices = [pea, yellow, blue];
  const distance = Math.max(-left, right, -top, bottom + 80) * 1.5 + 60;
  return Array.from({ length: 900 }, (_, i) => {
    // The game's cone widens, closes and sweeps back over the two-second burst.
    const angle = (Math.random() - 0.5) * Math.sin(i * 2 * Math.PI / 900) * Math.PI * 150 / 180;
    const y = -79.306 + Math.random() * 24 - 12;
    return shot(20 + (i + 1) / 15, { ...choices[Math.floor(Math.random() * choices.length)],
      x: 1.624, y, toX: 1.624 + distance * Math.cos(angle), toY: y + distance * Math.sin(angle),
      frames: flightFrames(distance, 13.6 * (0.8 + Math.random() * 0.4)) });
  });
}

function fireFood({ top, right }: PreviewBounds) {
  const effects: EffectCue[] = [];
  const cell = 136;
  const tiles = Math.ceil(right / cell);
  for (let i = 0; i <= tiles; i++) {
    const start = 20 + Math.max(0, i - 1) * 30 / 18;
    if (i) effects.push(...groundFireTile(start, 150, i * cell, 16, 0.48, 0.24)
      .map(cue => ({ ...cue, blueFire: true, ground: true })));
    // Each affected tile, including the source, throws three fire peas every 0.2 s.
    for (let frame = start; frame < 170; frame += 6) {
      for (let j = 0; j < 3; j++) {
        const x = (i + Math.random() - 0.5) * cell;
        effects.push(shot(frame + Math.random() * 6, {
          ...(Math.random() < 0.5 ? yellow : blue), x, y: -14, toX: x + (Math.random() * 4 - 2) * cell, toY: 0,
          arc: Math.min(200, -top * 0.68), frames: 30, scale: 0.55,
        }));
      }
    }
  }
  return effects;
}

const food = { clip: 'Food', foodAppearance: true };
const loop = { ...food, seconds: 2 };
const start = { clip: 'FoodStart', foodAppearance: true };
const shoot = { Food: loop, Water: 'Water', Shoot: 'Shoot' };
const standard = { idle: 'Idle', costumes: 1, actions: shoot, foodSlots: (name: string) => {
  if (name.includes('_UG')) return 1;
  if (name.includes('_GUN')) return 0;
} };
const randomIdle = ['Random'];
const twoIdles = ['Rand1', 'Rand2'];

export const mgpAnimations = {
  repeater_mgp: {
    ...standard, armature: 'RepeaterMGP', randomIdle, actions: { ...shoot, Food: [loop, 'FoodBig'] },
    effects: { Shoot: (_, upgraded) => burst(peaProjectiles.repeater.Shoot, upgraded, true),
      Food: [...volley(150, 0, pea), shot(98, { ...pea, armature: 'pea_g' })] },
  },
  threepeater_mgp: {
    ...standard, pack: 'threepeater', armature: 'ThreeMGP', actions: { ...shoot, Shoot: 'Shoot111' },
    effects: { Shoot: (bounds, upgraded) => burst(peaProjectiles.threepeater.Shoot(bounds), upgraded), Food: threepeaterFood(true) },
  },
  splitpea_mgp: {
    ...standard, pack: 'splitpea', armature: 'SplitMGP',
    actions: { ...shoot, Food: [loop, { clip: 'ShootL', toFrame: 16 }], Shoot: 'ShootRL' },
    effects: { Shoot: (_, upgraded) => [
      ...burst([shot(15, front)], upgraded), ...burst([shot(20, back), shot(24, back)], upgraded, true),
    ], Food: [...volley(150, 0, front), ...volley(150, 0, back), shot(75, { ...back, armature: 'pea_g' })] },
  },
  peapod_mgp: {
    ...standard, pack: 'peapod', armature: 'MGPpod', effects: { Food: peaProjectiles.peapod.Food },
    actions: { ...shoot, Food: [start, { clip: 'FoodShoot', repeats: 5 }, 'FoodEnd'] },
  },
  electricpeashooter_mgp: {
    ...standard, pack: 'electricpeashooter', armature: 'ElectricMGP', randomIdle: twoIdles, actions: { ...shoot, Food: food },
    effects: { Shoot: (_, upgraded) => [shot(35, { armature: upgraded ? 'ProjectileMGPUG' : 'ProjectileMGP',
      x: 68.186, frames: 28 })], Food: peaProjectiles.electricpeashooter.Food },
  },
  poisonpeashooter_mgp: {
    ...standard, pack: 'poisonpeashooter', armature: 'GooMGP', randomIdle: ['Random', 'Water', 'Random', 'Random', 'Idle', 'Idle'],
    actions: { ...shoot, Food: food },
    effects: { Shoot: rapidShot(11, { armature: 'Prj0', clip: 'i', x: 90, y: -69.46 }), Food: bounds => gooFood(bounds, 2) },
  },
  seashooter_mgp: {
    ...standard, pack: 'seashooter', armature: 'SeaMGP', randomIdle: twoIdles, effectPacks: peaPacks,
    effects: seaShooterEffects(true, true),
  },
  firepeashooter_mgp: {
    ...standard, pack: 'firepeashooter', armature: 'FireMGP', randomIdle, effectPacks: [...peaPacks, 'ground-fire'],
    actions: { ...shoot, Food: [start, { clip: 'Food', seconds: 5 }] },
    effects: { Shoot: rapidShot(15, yellow), Food: fireFood },
  },
  snowpea_mgp: {
    ...standard, pack: 'snowpea', armature: 'SnowMGP', randomIdle, actions: { ...shoot, Food: [start, loop] },
    effects: { Shoot: rapidShot(15, { armature: 'prj0' }), Food: volley(150, 31, { armature: 'prj0' }) },
  },
  primalpeashooter_mgp: {
    ...standard, pack: 'primalpeashooter', armature: 'PrimalMGP', randomIdle,
    effects: { Shoot: rapidShot(14, { armature: 'prj0' }), Food: volley(60, 0, { armature: 'prj0' }) },
  },
  shadowpeashooter_mgp: {
    ...standard, pack: 'shadowpeashooter', armature: 'ShadowMGP', randomIdle: twoIdles, actions: { ...shoot, Food: food },
    effects: shadowPeaEffects(0, true), foodEndFrame: 50,
  },
  slingpea_mgp: {
    ...standard, pack: 'slingpea', armature: 'SlingMGP', randomIdle,
    actions: { Food: [{ clip: 'Attack', toFrame: 48, foodAppearance: true },
      { clip: 'Attack', fromFrame: 28, toFrame: 48, repeats: 2 }, { clip: 'Attack', fromFrame: 28 }],
      Water: 'Water', Lob: 'Attack' },
    effects: { Lob: (bounds, upgraded) => slingVolley(bounds, false, upgraded ? 25 : 20), Food: bounds => slingVolley(bounds, true, 50) },
  },
  snappea_mgp: { ...snapConfig(true), foodSlots: standard.foodSlots },
  skyshooter_mgp: {
    ...standard, pack: 'skyshooter', armature: 'SkyMGP', randomIdle,
    effects: { Shoot: rapidShot(14, { armature: 'prj0' }), Food: bounds => skyPeas(bounds, 150) },
  },
  gatling_mgp: {
    ...standard, pack: 'gatling', armature: 'GatlingMGP', randomIdle, effectPacks: peaPacks,
    actions: { ...shoot, Food: [start, loop] }, effects: { Shoot: gatlingShoot, Food: gatlingFood },
  },
} as const satisfies Record<string, PlantAnimationConfig>;
