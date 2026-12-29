import { battleScale, flightFrames, laneFlight } from './projectile-motion';
import type { EffectCue, PreviewBounds } from './plant-effect-cues';

export type Shot = Pick<EffectCue, 'armature'> & Partial<EffectCue>;
const pea: Shot = { pack: 'pea-projectiles', armature: 'pea0' };
const giant: Shot = { ...pea, armature: 'pea_g' };
const yellow: Shot = { ...pea, armature: 'YellowPeaPrj', followRotation: true };
const blue: Shot = { ...pea, armature: 'BluePeaPrj', followRotation: true };
const ice: Shot = { armature: 'prj0' };
const peanut: Shot = { armature: 'pea0' };

export function peanutShots(stage: number) {
  const lower = shot(11, { ...peanut, bone: 'mouthHoleD', x: 0, y: 0 });
  if (stage >= 2) return [lower];
  return [
    shot(11, { ...peanut, bone: 'mouthHoleU', x: 0, y: 0 }),
    { ...lower, onClip: 'Shoot' + stage + '1' },
  ];
}

// The projectile prefabs and the plant prefabs both use 0.5 world scale.
export function shot(frame: number, data: Shot = pea): EffectCue {
  return { x: 66.538, y: -79.306, toX: 390, frames: 11, scale: 1, clip: 'Idle', projectile: true, ...data, frame };
}

// Peashooter.foodShooting spends its pea count evenly over two seconds.
// Sample the game's height and velocity spread reproducibly in the card.
export function volley(count: number, start: number, data: Shot, duration = 60): EffectCue[] {
  return Array.from({ length: count }, (_, i) => {
    const height = (i * 17 % 43) - 21;
    const y = (data.y ?? -79.306) + height;
    return shot(start + (i + 1) * duration / count, { ...data, y, toY: y, frames: 10 + i % 4 });
  });
}

const back: Shot = { ...pea, x: -73.042, y: -78.764, toX: -390 };
const front: Shot = { ...pea, x: 75.194, y: -69.026 };
const vine: Shot = { ...pea, x: 47.442, y: -15.508 };
const electric: Shot = { armature: 'Projectile0', x: 68.186, y: -79.306, frames: 28 };
const primal: Shot = { armature: 'prj0' };

const podFrames = [20, 14, 23, 18, 16];
export function peaPodShots(heads: number): EffectCue[] {
  return podFrames.slice(0, heads).map((frame, i) => shot(frame, {
    ...pea, bone: i ? 'mouthHole' + i : 'mouthHole', x: 0, y: 0, toX: 330,
  }));
}

const threeSpawn: Shot = { ...pea, x: 18.538, y: -79.306 };
export function threepeaterFood(mgp = false): EffectCue[] {
  const count = mgp ? 50 : 30;
  return Array.from({ length: count }, (_, i) => {
    const angle = Math.PI * Math.min(i, count - i) / count;
    const frame = i * 60 / count + 1;
    const x = 18.538 + 350 * Math.cos(angle);
    const y = 350 * Math.sin(angle);
    return [shot(frame, threeSpawn), ...[-1, 1].flatMap(sign => {
      const shots = [shot(frame, { ...threeSpawn, toX: x, toY: -79.306 + sign * y })];
      if (mgp) shots.push(shot(frame, { ...threeSpawn, toX: 18.538 + y, toY: -79.306 + sign * (x - 18.538) }));
      return shots;
    })];
  }).flat();
}

function lanePea(bounds: PreviewBounds, frame: number, data: Shot, x: number, y: number, side: number) {
  const end = bounds.right + 80;
  const { frames, laneFrames, laneOffset } = laneFlight(bounds.bottom - bounds.top, end - x, side, 8, 9);
  return shot(frame, { ...data, x, y, toX: end, toY: y + laneOffset, laneFrames, frames });
}

function gatlingFood(bounds: PreviewBounds): EffectCue[] {
  const types = [pea, yellow, blue];
  return Array.from({ length: 60 }, (_, i) => {
    const frame = 20 + i;
    const data = types[Math.floor(Math.random() * types.length)];
    const height = () => -79.306 + (30 * Math.random() - 15) / battleScale;
    return [
      lanePea(bounds, frame, data, 66.538, height(), 0),
      lanePea(bounds, frame, data, 1.624, height(), -1),
      lanePea(bounds, frame, data, 1.624, height(), 1),
    ];
  }).flat();
}

function electricFood(bounds: PreviewBounds): EffectCue[] {
  const x = 68.186, y = -79.306, end = bounds.right + 110;
  return Array.from({ length: 5 }, () => {
    // Each empty-lawn fallback picks and normalizes its own (1, random - 0.5).
    const dy = (end - x) * (0.5 - Math.random());
    return shot(35, { ...electric, armature: 'ProjectileBig', x, y, toX: end, toY: y + dy,
      frames: flightFrames(Math.hypot(end - x, dy), 11) });
  });
}

export function gooFood(bounds: PreviewBounds, speed = 5): EffectCue[] {
  // Fit the forward lane into the card while keeping the projectile and its
  // 68-world-unit tiles on the same scale. The plant stays at its idle size.
  const tileWidth = 68 / battleScale;
  const scale = Math.min(1, bounds.right / (4.5 * tileWidth));
  const cell = tileWidth * scale;
  const start = 247 * scale;
  const end = bounds.right + 160 * scale;
  const travel = (distance: number) => flightFrames(distance / scale, speed);
  const pea = { armature: 'PrjFood', x: start, y: 0, scale };
  const cues = [
    shot(15, { ...pea, clip: 'spawn', toX: start, frames: 15 }),
    shot(30, { ...pea, clip: 'idle', toX: end, frames: travel(end - start) }),
  ];
  const first = Math.round(start / cell);
  const last = Math.floor(bounds.right / cell);
  for (let col = first; col <= last; col++) {
    const x = col * cell;
    const frame = col === first ? 15 : 30 + travel(x - cell / 2 - start);
    const tile = { armature: 'Tile', ground: true, projectile: true, scale, x, y: 0,
      slotDisplay: { name: 'MAIN', index: col === first ? 0 : col === last ? 2 : 1 } };
    // Tile.Spawn is 10 frames at 24 fps; the plant clock runs at 30 fps.
    const spawn = 10 * 30 / 24;
    cues.push({ ...tile, frame, clip: 'Spawn', frames: spawn },
      { ...tile, frame: frame + spawn, clip: 'Idle', frames: 150 - spawn },
      { ...tile, frame: frame + 150, clip: 'Fade' });
  }
  return cues;
}

// Water heads aim at a target on each side of their lane from the middle
// socket. On land all three sockets fire parallel ordinary peas.
export function seaShooterEffects(swimming: boolean, mgp = false) {
  const data: Shot = swimming ? { armature: 'pea0', followRotation: true } : pea;
  const shoot = (bounds: PreviewBounds, upgraded: boolean) => [-1, 0, 1].flatMap(side => {
    const bone = swimming || !side ? 'shoot0' : side < 0 ? 'shoot1' : 'shoot2';
    const dx = bounds.right + 48;
    const dy = swimming ? side * (bounds.bottom - bounds.top) / 5 : 0;
    const count = mgp ? (upgraded ? 5 : 4) : 1;
    return Array.from({ length: count }, (_, i) => {
      const y = (i - (count - 1) / 2) * 4;
      return shot(14, { ...data, bone, x: 0, y, toX: dx, toY: dy + y,
        frames: flightFrames(Math.hypot(dx, dy), 8 * (mgp ? 1.36 + 0.17 * i : 1)) });
    });
  });
  const food = (bounds: PreviewBounds) => {
    const distance = Math.hypot(bounds.right - bounds.left, bounds.bottom - bounds.top);
    // Three independent directions in the forward semicircle at each decrement.
    const count = mgp ? 150 : 60;
    return Array.from({ length: count * 3 }, (_, i) => {
      const angle = (Math.random() - 0.5) * Math.PI;
      const y = (Math.random() * 30 - 15) / battleScale;
      return shot(1 + Math.floor(i / 3) * 60 / count, { ...data, bone: 'shoot0', x: 0, y,
        toX: distance * Math.cos(angle), toY: y + distance * Math.sin(angle),
        frames: flightFrames(distance, 6.5 + Math.random() * 3) });
    });
  };
  return { Shoot: shoot, Food: food };
}

export function skyPeas(bounds: PreviewBounds, count: number) {
  const end = bounds.right + 64;
  return Array.from({ length: count }, (_, i) => {
    const food = count > 1;
    const speed = food ? 6.5 + 3 * Math.random() : 8;
    const y = -79.306 + (food ? (30 * Math.random() - 15) / battleScale : 0);
    return shot(food ? (i + 1) * 60 / count : 15, { armature: 'prj0', y, toX: end,
      frames: flightFrames(end - 66.538, speed) });
  });
}

export const peaProjectiles = {
  seashooter: seaShooterEffects(true),
  skyshooter: { Shoot: (bounds: PreviewBounds) => skyPeas(bounds, 1), Food: (bounds: PreviewBounds) => skyPeas(bounds, 75) },
  peashooter: { Shoot: [shot(15)], Food: volley(60, 0, pea) },
  repeater: { Shoot: [shot(15), shot(18)], Food: [...volley(90, 0, pea), shot(98, giant)] },
  pvine: { Shoot: [shot(18, vine)], Food: volley(60, 0, vine) },
  threepeater: {
    Shoot: (bounds: PreviewBounds) => [-1, 0, 1].map(side => lanePea(bounds, 18, pea, 18.538, -79.306, side)),
    Food: threepeaterFood(),
  },
  splitpea: {
    Shoot: [shot(15, front), shot(20, back), shot(24, back)],
    Food: [...volley(60, 0, front), ...volley(90, 0, back), shot(75, { ...back, armature: giant.armature })],
  },
  peapod: {
    Shoot: peaPodShots(1),
    Food: [0, 1, 2, 3, 4].map(i => shot(46 + 16 + i * 32, { ...giant, bone: 'mouthHoleBig', x: 0, y: 0, toX: 330 })),
  },
  electricpeashooter: {
    Shoot: [shot(35, electric)],
    Food: electricFood,
  },
  peanut: {
    Shoot: peanutShots(0),
    Food: volley(60, 18, { ...peanut, x: 26.28, y: -89.23 }, 45),
  },
  poisonpeashooter: {
    Shoot: [shot(11, { armature: 'Prj0', clip: 'i', x: 90, y: -69.46 })],
    Food: (bounds: PreviewBounds) => gooFood(bounds),
  },
  firepeashooter: { Shoot: [shot(15, yellow)] },
  gatling: { Shoot: [16, 20, 24, 28].map(frame => shot(frame)), Food: gatlingFood },
  snowpea: { Shoot: [shot(15, ice)], Food: volley(60, 31, ice) },
  primalpeashooter: { Shoot: [shot(15, primal)], Food: [8, 19, 30, 41, 52].map(frame => shot(frame, primal)) },
  megagatling: { Shoot: [15, 16, 17, 18].map(frame => shot(frame)), Food: volley(150, 0, pea) },
};
