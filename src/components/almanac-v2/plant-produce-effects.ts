import type { EffectCue, PreviewBounds } from './plant-effect-cues';
import { battleScale } from './projectile-motion';

type Pickup = 'Sun' | 'CoinGolden' | 'CoinSilver' | 'plantfood';

export function drop(bounds: PreviewBounds, frame: number, armature: Pickup, scale: number,
  x: number, height: number, vx: number, vy: number): EffectCue {
  // The almanac has less headroom than the lawn. Limit the peak and landing
  // to this card and let the pickup animate briefly on the ground.
  const radius = (armature === 'Sun' ? 106 : 120) * scale;
  const y = Math.max(-height, bounds.top + radius);
  const floor = Math.max(y, Math.min(0, bounds.bottom - radius));
  const gravity = 1.1 / battleScale;
  const speed = Math.min(vy / battleScale, Math.sqrt(2 * gravity * Math.max(0, y - bounds.top - radius)));
  const flight = (speed + Math.sqrt(speed * speed + 2 * gravity * (floor - y))) / gravity;
  const landing = Math.max(bounds.left + radius, Math.min(bounds.right - radius, x + vx * flight / battleScale));
  return {
    frame, armature, pack: armature === 'Sun' ? 'sun-drop' : armature === 'plantfood' ? 'plant-food-drop' : 'coin-drop',
    clip: armature === 'Sun' ? 'Normal' : 'Idle', scale, x, y, projectile: true, frames: flight + 36,
    trajectory(age) {
      const t = Math.min(age, flight);
      return { x: flight ? (landing - x) * t / flight : 0, y: t * (gravity * t / 2 - speed), dx: 0, dy: 0 };
    },
  };
}

type SunValue = 25 | 50 | 75 | 100;

// 100 is two medium suns. All other values used by these plants are a single pickup.
function suns(frames: number[], value: SunValue, height: number) {
  return (bounds: PreviewBounds) => frames.flatMap(frame => {
    const offsets = value === 100 ? [-15 / battleScale, 15 / battleScale] : [0];
    const scale = value === 25 ? 0.7 : value === 75 ? 1.15 : 1;
    return offsets.map(x => drop(bounds, frame, 'Sun', 0.42 * scale, x, height, 6 * Math.random() - 3, 10));
  });
}

function shineVineSun(bounds: PreviewBounds) {
  const vx = 2 + 2 * Math.random();
  const vy = 4 + 4 * Math.random();
  const factor = 7 / Math.hypot(vx, vy);
  return [drop(bounds, 12, 'Sun', 0.42, -76.827, 30 / battleScale, vx * factor, vy * factor)];
}

// The PRODUCE socket moves between bursts. The game launches each sun away
// from the body's shadow at that frame, splitting 100 / 125 / 150 by value.
function goldBloomSuns(bounds: PreviewBounds) {
  const bursts = [
    { frame: 24, x: -111, height: 143, shadowX: -12, sizes: [1, 1] },
    { frame: 31, x: 57, height: 180, shadowX: -8, sizes: [1.15, 1] },
    { frame: 42, x: 23, height: 235, shadowX: 0, sizes: [1.15, 1.15] },
  ];
  return bursts.flatMap(({ frame, x, height, shadowX, sizes }) => sizes.map(size => {
    const dx = x - shadowX;
    const speed = (7 + 6 * Math.random()) / Math.hypot(dx, height);
    return drop(bounds, frame, 'Sun', 0.42 * size, x, height, dx * speed, height * speed);
  }));
}

function coins(count: number) {
  return (bounds: PreviewBounds) => Array.from({ length: count }, () =>
    drop(bounds, 17, Math.random() < 0.1 ? 'CoinGolden' : 'CoinSilver', 0.42 * 0.7,
      0, 88.206, 6 * Math.random() - 3, 10));
}

// Food starts after the 35-frame Grow clip on immature Sun-shrooms.
const grownSunShroomFood = suns([64, 64, 64], 75, 109.834);
export const smallSunShroomProduce = { Produce: suns([17], 25, 109.834 * 0.6), Food: grownSunShroomFood };
export const mediumSunShroomProduce = { Produce: suns([15], 50, 109.834 * 0.8), Food: grownSunShroomFood };
export const poweredMoonflowerProduce = { Produce: suns([22], 100, 109.834), Food: suns([31], 100, 109.834) };

export const produceEffects = {
  // The appear event requests 150 sun with the +25 production bonus.
  enlightenmint: { Produce: (bounds: PreviewBounds) => [1.15, 1.15, 0.7].map((size, i) =>
    drop(bounds, 20, 'Sun', 0.42 * size, (i - 1) * 15 / battleScale, 0, 6 * Math.random() - 3, 10)) },
  goldbloom: { Produce: goldBloomSuns },
  sunflower: { Produce: suns([23], 50, 109.834), Food: suns([4, 12, 20], 50, 109.834) },
  twinsunflower: { Produce: suns([23], 100, 87.216), Food: suns([4, 12, 20], 100, 87.216) },
  primalsunflower: { Produce: suns([20], 75, 100.818), Food: suns([25, 30, 35], 75, 100.818) },
  sunshroom: { Produce: suns([15], 75, 109.834), Food: suns([29, 29, 29], 75, 109.834) },
  moonflower: { Produce: suns([22], 25, 109.834), Food: suns([31], 25, 109.834) },
  shinevine: { Produce: shineVineSun },
  marigold: { Coin: coins(1), Food: coins(5) },
};
