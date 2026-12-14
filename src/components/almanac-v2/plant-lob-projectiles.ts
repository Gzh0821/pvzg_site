import { laneFlight } from './projectile-motion';
import type { EffectCue, LocalEffectCue, PreviewBounds } from './plant-effect-cues';

type Round = {
  armature: string;
  pack?: string;
  impact: string;
  scale: number;
  clip?: string;
  impactClip?: string;
  airburst?: boolean;
  followRotation?: boolean;
  arc?: number;
  frames?: number;
};
type Target = readonly [x: LocalEffectCue['x'], y: number];
const forward = (fraction: number, y: number): Target => [{ rightEdgeFraction: fraction }, y];
const ahead = [forward(0.93, -12)];

// Project cell centers into the card in plant-local coordinates. Zero is the
// actual plant origin, which can move off center with the prefab and layout.
export function lawnTarget(bounds: PreviewBounds, column: number, lane: number): [number, number] {
  return [
    bounds.left + (column + 0.5) / 9 * (bounds.right - bounds.left),
    bounds.top + (lane + 0.5) / 5 * (bounds.bottom - bounds.top),
  ];
}

function draw<T>(pool: T[], count: number): T[] {
  return Array.from({ length: count }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}

export function drawCells(bounds: PreviewBounds, count: number, firstColumn = 0, lastColumn = 8) {
  const cells: [number, number][] = [];
  for (let column = firstColumn; column <= lastColumn; column++) {
    for (let lane = 0; lane < 5; lane++) cells.push(lawnTarget(bounds, column, lane));
  }
  return draw(cells, count);
}

// A.K.E.E. chooses one forward enemy per occupied lane. The card represents
// three occupied lanes; their targets must be to the right of the plant.
function akeeTargets(bounds: PreviewBounds): Target[] {
  const columns = Array.from({ length: 9 }, (_, i) => i).filter(i => lawnTarget(bounds, i, 0)[0] > 0);
  return draw([0, 1, 2, 3, 4], 3).map(lane =>
    lawnTarget(bounds, columns[Math.floor(Math.random() * columns.length)], lane));
}

// Start at the shipped prefab's cabbageSpawnPoint and use its release event.
// Resolve flight and impact against the same landing spot for this throw.
export function lob(frame: number, height: number, round: Round, targets = ahead, x = 0, top = -Infinity): EffectCue[] {
  return targets.flatMap(([toX, toY]) => {
    const frames = round.frames ?? (typeof toX === 'number' ? 28 : 19 + Math.round(toX.rightEdgeFraction * 10));
    const burstY = round.airburst ? Math.max(top + 8, toY - 92) : toY;
    const mirrorImpact = round.followRotation && typeof toX === 'number' && toX < x;
    return [
      { frame, pack: round.pack, armature: round.armature, clip: round.clip ?? 'Idle', x, y: -height,
        toX, toY: burstY, arc: round.arc ?? 92, scale: round.scale, followRotation: round.followRotation, frames, projectile: true },
      { frame: frame + frames, pack: round.pack, armature: round.impact, clip: round.impactClip ?? 'Play',
        x: toX, y: burstY, scale: round.scale, scaleX: mirrorImpact ? -round.scale : round.scale, projectile: true },
      ...(round.airburst ? [
        { frame: frame + frames, armature: 'Shoot', clip: 'Play0', x: toX, y: toY, scale: 0.24, projectile: true },
        { frame: frame + frames, armature: 'Splash', clip: 'Play', x: toX, y: toY, scale: 0.5, projectile: true },
      ] : []),
    ];
  });
}

const heart: Round = { armature: 'Prj0', clip: 'idle', impact: 'Hit', impactClip: 'Play0', scale: 1, frames: 30 };
const cabbage: Round = { armature: 'Projectile1', impact: 'Particle1', impactClip: 'Pop', scale: 0.85 };
const corn: Round = { armature: 'Projectile0', impact: 'Particle0', scale: 0.9 };
const butter: Round = { armature: 'ProjectileButter0', impact: 'ParticleButter0', scale: 0.85 };
const melon: Round = { armature: 'Projectile0', impact: 'Particle0', scale: 0.65 };
const pepper: Round = { armature: 'Prj0', impact: 'Par0', scale: 0.6 };
const pepperFood: Round = { armature: 'PrjFood', impact: 'ParFood', scale: 0.55 };
const akee: Round = { followRotation: true, armature: 'Prj', clip: 'idle', impact: 'Par', impactClip: 'Play0', scale: 0.85 };
const apple: Round = { followRotation: true, armature: 'Prj0', impact: 'Par0', scale: 0.7 };

function turkeyFlock(bounds: PreviewBounds, food: boolean): EffectCue[] {
  const tileWidth = (bounds.right - bounds.left) / 9;
  const tileHeight = (bounds.bottom - bounds.top) / 5;
  const frame = food ? 23 : 18;
  const scale = Math.min(0.7, tileHeight / 224);
  const round = { armature: food ? '_chicken_big' : '_chicken', clip: 'idle', impact: 'Par', impactClip: 'Pop', scale, frames: 30 };
  // The normal throw lands two columns short of its target. Food fills the empty lawn.
  const landings = food ? drawCells(bounds, 15).map(([x, y]) => [x, y + 83 * scale]) : [[bounds.right - 2 * tileWidth, 0]];
  return landings.flatMap(([x, y]) => {
    const end = bounds.right + (food ? 221 : 138) * scale;
    const speed = food ? 1 : 2; // Friendly big/small turkey WalkSPS, in tiles per second.
    return [
      ...lob(frame, 155.324, round, [[x, y]]),
      { frame: frame + round.frames, armature: food ? 'ChickenBig' : 'Chicken', clip: 'IdleWalk',
        x, y, toX: end, scale, scaleX: -scale, frames: 30 * (end - x) / (tileWidth * speed), projectile: true },
    ];
  });
}

function turnipChildren(bounds: PreviewBounds): EffectCue[] {
  const tileWidth = (bounds.right - bounds.left) / 9;
  const tileHeight = (bounds.bottom - bounds.top) / 5;
  const scale = Math.min(1, tileWidth / 175, tileHeight / 212);
  const cells: [number, number][] = [];
  for (let column = 0; column < 9; column++) {
    for (let lane = 0; lane < 5; lane++) {
      const [x, centerY] = lawnTarget(bounds, column, lane);
      // The rig origin is near the roots. Place its feet toward the bottom of the tile.
      const y = centerY + 62 * scale;
      if (Math.abs(x) > tileWidth / 2 || Math.abs(y) > tileHeight / 2) cells.push([x, y]);
    }
  }
  return draw(cells, 2).flatMap(([x, y]) => {
    const child = { armature: 'Turnip', scale, projectile: true };
    // throw is frame 30. leapTo takes 0.8 seconds, then LeapEnd runs for 15 frames.
    return [
      { ...child, frame: 30, clip: 'Flying', x: 0, y: 0, toX: x, toY: y, arc: 200 * tileHeight / 80.77, frames: 24 },
      { ...child, frame: 54, clip: 'LeapEnd', x, y, ground: y < 0 },
      { ...child, frame: 69, clip: 'Idle0', x, y, frames: 60, ground: y < 0 },
    ];
  });
}

function duskBuds(food: boolean, targets: Target[]) {
  return targets.flatMap(target => lob(food ? 22 : 12, 130.802, {
    followRotation: food, armature: food ? 'PrjFood' : 'Prj0', clip: 'idle', impact: food ? 'ParFood' : 'Par0',
    // Same 60 simulation ticks in the air. Food gravity is 2 versus 2/3;
    // preserve the threefold arc on the compressed almanac lawn.
    impactClip: Math.random() < 0.5 ? 'Play' : 'Play2', scale: 1, frames: 30, arc: food ? 276 : 92,
  }, [target], -41.306));
}

export const poweredDuskLob = () => duskBuds(false, [-63, -15, 33].map(y => forward(0.93, y)));

function melonVolley(impact: string, airburst = false) {
  const mega = { armature: 'ProjectileMega', impact, scale: 0.62, airburst };
  // With no zombies in a wave's target columns, MelonPult fills all five
  // shots independently from the entire lawn. The same tile can be hit twice.
  return {
    Lob: lob(20, 137.112, { ...melon, airburst }),
    Food: (bounds: PreviewBounds) => [25, 41, 53, 65].flatMap(frame => {
      const targets = Array.from({ length: 5 }, () =>
        lawnTarget(bounds, Math.floor(Math.random() * 9), Math.floor(Math.random() * 5)));
      return lob(frame, 137.112, mega, targets, 0, bounds.top);
    }),
  };
}

const snow: Round = { followRotation: true, armature: 'Prj', impact: 'Par', scale: 1, frames: 30 };
const frozen: Round = { ...snow, pack: 'snowpea', armature: 'prj_f', impact: 'par_f' };
export function iceBloomShards(bounds: PreviewBounds) {
  // Ice Bloom reuses snowdrop_freeze at its own lobPoint and explosion event.
  return lob(30, 170.116, { ...frozen, scale: 0.65, arc: 58 }, drawCells(bounds, 4));
}
const spore: Round = { armature: 'Prj0', clip: 'i', impact: 'Par0', scale: 1, frames: 30 };

function liquidLob(bounds: PreviewBounds, isButter: boolean, food: boolean) {
  const round = isButter ? { ...butter, pack: 'kernelpult', frames: 30 }
    : { armature: 'Projectile', impact: 'Particle', scale: 1, frames: 30 };
  const frame = isButter ? (food ? 13 : 9) : (food ? 17 : 20);
  const height = isButter ? 102.364 : 128.336;
  // A bite triggers Buttercup nearby. Sap-fling aims down the lane.
  // With an empty lawn both food attacks also cover 20 distinct cells.
  const targets: Target[] = food ? drawCells(bounds, 20) : [[bounds.right * (isButter ? 0.25 : 0.89), 0]];
  // The tile prefab scales 194 artwork units to one 68-unit lawn tile.
  const cellScale = Math.min((bounds.right - bounds.left) / 9, (bounds.bottom - bounds.top) / 5) / 194;
  const shots = lob(frame, height, { ...round, arc: isButter && !food ? 92 : 62,
    scale: food ? Math.min(round.scale, cellScale * 2) : round.scale }, targets);
  for (const [x, y] of targets) {
    const tile = { armature: isButter ? 'butterTile' : 'sapflingTile', x, y, scale: cellScale, projectile: true, ground: true };
    // The Spawn clip switches to Idle itself. Shorten the field lifetime in the card.
    shots.push({ ...tile, frame: frame + 30, clip: 'Spawn', frames: 36 },
      { ...tile, frame: frame + 66, clip: 'Fade' });
  }
  return shots;
}

const seedFluff = { armature: 'shoot_throw', clip: 'Play', bone: 'hair_threw', x: 0, y: 0, scale: 1 };

function dandelionSeed(bounds: PreviewBounds, frame: number, armature: string): EffectCue {
  const distance = bounds.right + 100;
  const lane = Math.floor(Math.random() * 3) - 1;
  const { frames, laneFrames, laneOffset } = laneFlight(bounds.bottom - bounds.top, distance, lane, 2.2, 4.5);
  return { ...seedFluff, frame, armature, clip: 'Idle', toX: distance, toY: laneOffset, laneFrames, frames, projectile: true };
}

export function dandelionBlow(bounds: PreviewBounds): EffectCue[] {
  // Blow starts at frame 7. The 1.1-second countdown releases one seed per integer crossed.
  const seeds = Array.from({ length: 12 }, (_, i) => dandelionSeed(bounds, 7 + i * 33 / 12, 'PrjSmall'));
  return [...seeds, { ...seedFluff, frame: 52 }];
}

function dandelionRain(bounds: PreviewBounds): EffectCue[] {
  const cellWidth = (bounds.right - bounds.left) / 9;
  const heightScale = (bounds.bottom - bounds.top) / (5 * 80.77);
  const scale = Math.min(1, cellWidth / 91);
  const effects: EffectCue[] = [53, 72, 93].map(frame => ({ ...seedFluff, frame }));
  // foodShoot visits the right, left and middle thirds. In an empty lawn
  // each wave fills its seven shots from distinct cells in that third.
  for (const [frame, column] of [[44, 6], [63, 0], [84, 3]]) {
    for (const [center, y] of drawCells(bounds, 7, column, column + 2)) {
      const x = center + (0.5 - Math.random()) * cellWidth;
      const height = (1000 + 200 * Math.random()) * heightScale;
      const ticks = 100 + 40 * Math.random();
      const gravity = 0.025 * Math.random() - 0.1;
      const frames = ticks / 2;
      effects.push({ frame, armature: 'PrjFood', clip: 'Idle', x: x + 300 * cellWidth / 68,
        y: y - height, toX: x, toY: y, arc: gravity * ticks ** 2 / 8 * heightScale, frames, scale, projectile: true },
      { frame: frame + frames, armature: 'ParFood', clip: 'Play', x, y, scale, scaleX: -scale, projectile: true });
    }
  }
  return effects;
}

export function slingVolley(bounds: PreviewBounds, food: boolean, count = food ? 10 : 5) {
  // Represent one enemy in each lane. SlingPea shuffles occupied lanes and
  // always gives the next shot to the target with the fewest assigned peas.
  const targets = [0, 1, 2, 3, 4].map(lane =>
    lawnTarget(bounds, 6 + Math.floor(Math.random() * 3), lane));
  const height = bounds.bottom - bounds.top;
  return (food ? [30, 50, 70, 90] : [30]).flatMap(frame => {
    const lanes = draw([...targets], targets.length);
    return Array.from({ length: count }, (_, i) => lanes[i % lanes.length]).flatMap(([x, y]) => {
      const ticks = 48 + Math.random() * 12;
      // Compress the vertical arc into the preview while retaining the
      // original gravity relationship between a round's airtime and height.
      const arc = 0.22 * height * (ticks / 60) ** 2;
      return lob(frame, 113.198, { armature: 'prj0', impact: 'par0', scale: 1,
        frames: ticks / 2, arc }, [[x, y]], -2.848);
    });
  });
}

function hollyLeaves(bounds: PreviewBounds, food: boolean): EffectCue[] {
  const targets = food ? drawCells(bounds, 4) : [lawnTarget(bounds, 7, 2)];
  const heightScale = (bounds.bottom - bounds.top) / (5 * 80.77);
  const scale = Math.min((bounds.right - bounds.left) / (9 * 170), (bounds.bottom - bounds.top) / (5 * 170));
  return targets.flatMap(([x, y], i) => {
    const frame = food ? [1, 16, 27, 38][i] : 51;
    const barrier = food ? 'BarrierFood' : 'Barrier';
    const landing = frame + 30;
    return [
      ...(!food ? [{ frame: 0, armature: 'Target', clip: 'Idle', x, y, scale: scale / 2, frames: 50, ground: true }] : []),
      { frame, armature: food ? 'PrjFood' : 'Prj', clip: 'idle', x: x - heightScale, y: y - 1000 * heightScale,
        toX: x, toY: y, frames: 30, arc: 0.4444 * 60 ** 2 / 8 * heightScale, scale, followRotation: true, projectile: true },
      { frame: landing, armature: 'Par', clip: 'Play', x, y, scale, projectile: true },
      { frame: landing, armature: barrier, clip: 'Spawn', x, y, scale, ground: true, projectile: true },
      { frame: landing + 15, armature: barrier, clip: 'Idle', x, y, scale, ground: true, frames: 60, projectile: true },
    ];
  });
}

function stickyRiceVolley(bounds: PreviewBounds, food: boolean): EffectCue[] {
  // The card demonstrates ShootR then ShootL. Food fires once at every
  // zombie, represented by three distinct targets across the preview.
  const targets = food
    ? [lawnTarget(bounds, 1, 1), lawnTarget(bounds, 6, 2), lawnTarget(bounds, 3, 3)]
    : [[bounds.right * 0.8, 0], [bounds.left * 0.8, 0]];
  return targets.flatMap(([x, y], i) => {
    const frame = food ? 26 : 24 + 55 * i;
    const landing = frame + 30;
    const cellHeight = (bounds.bottom - bounds.top) / 5;
    const scale = Math.min(1, cellHeight / 94);
    const rice = { x, y, armature: 'Rice', scale, projectile: true,
      hiddenSlotSuffixes: food ? undefined : ['_L1', '_L2'] };
    const lifespan = food ? 90 : 37.5;
    return [
      ...lob(frame, 123.86, { armature: food ? 'PrjFood' : 'Prj0', clip: 'i', impact: 'Par',
        scale: 1.1, frames: 30, arc: cellHeight * 0.95, followRotation: true }, [[x, y - cellHeight * 0.3]]),
      // Spawn switches to Idle on its own timeline.
      { ...rice, frame: landing, clip: 'Spawn', frames: lifespan },
      { ...rice, frame: landing + lifespan, clip: 'Explode' },
    ];
  });
}

function blastberries(bounds: PreviewBounds, food: boolean): EffectCue[] {
  const frame = food ? 22 : 12;
  const launchX = -49.388, launchY = -50.136;
  const height = bounds.bottom - bounds.top;
  const cell = Math.min((bounds.right - bounds.left) / 9, bounds.right * 0.14);
  // Leave each lane visible through the five simultaneous burst effects.
  const scale = Math.min(1, height / (5 * (food ? 245 : 100)));
  return (food ? [0, 1, 2, 3, 4] : [2]).flatMap(lane => {
    const targetY = food ? lawnTarget(bounds, 6, lane)[1] : 0;
    const targetX = bounds.right * 0.43;
    const x = (launchX + targetX) / 2;
    // SelfExplodeCD interrupts the one-second throw halfway through its parabola.
    const arc = height * 0.18;
    const y = (launchY + targetY) / 2 - arc;
    const burst = frame + 15;
    const cues: EffectCue[] = [
      { frame, armature: food ? 'PrjFood' : 'Prj0', clip: 'i', x: launchX, y: launchY,
        toX: x, toY: y, arc: arc / 4, frames: 15, scale, projectile: true },
      { frame: burst, armature: 'Par', clip: 'Play' + Math.floor(Math.random() * 4), x, y, scale, projectile: true },
    ];
    let toX = targetX;
    for (let i = 0; i < 5; i++) {
      const ticks = 60 * (0.18 + (0.25 - 0.18) * i / 5);
      const toY = targetY - 10 * height / (5 * 80.77);
      cues.push({ frame: burst, armature: food ? 'PrjSmallFood' : 'PrjSmall0', clip: 'i', x, y, toX, toY,
        frames: ticks / 2, arc: 0.05 * ticks ** 2 / 8 * height / (5 * 80.77), scale, projectile: true },
      { frame: burst + ticks / 2, armature: 'ParSmall', clip: 'Play', x: toX, y: targetY, scale, projectile: true });
      toX += cell * (0.8 + 0.2 * Math.random());
    }
    return cues;
  });
}

function lotusShot(bounds: PreviewBounds, food: boolean, water: boolean): EffectCue[] {
  if (!water && !food) {
    return lob(33, 172.782, { armature: 'prj0', clip: 'i', impact: 'par0', scale: 1, frames: 30 },
      [[bounds.right * 0.83, 0]], -0.426);
  }
  const frame = food ? 34 : 33, x = 42.218;
  const end = Math.max(x + 1, bounds.right * 0.85);
  const unit = Math.min((bounds.right - bounds.left) / (9 * 68), (end - x) / 165);
  // The torpedo starts at 0.5 world units/tick and accelerates by 0.1 each tick.
  const travel = (age: number) => unit * (age + 0.2 * age ** 2);
  const frames = (Math.sqrt(1 + 0.8 * (end - x) / unit) - 1) / 0.4;
  const path = (age: number) => ({ x: travel(age), y: 0, dx: 1, dy: 0 });
  const cues: EffectCue[] = [
    { frame, armature: food ? 'prj_missile_pf' : 'prj_missile', clip: 'spawn', x, y: 0, scale: 1,
      frames, trajectory: path, projectile: true },
    { frame: frame + frames, armature: food ? 'par_missile_pf' : 'par_missile', clip: 'Play', x: end, y: 0,
      scale: 1, projectile: true },
  ];
  if (water) {
    cues.push({ frame: frame + 21, armature: 'MowerWater', pack: 'torpedo-wake', clip: 'Idle',
      x: x - 47.984, y: 8.884, scale: 0.7, scaleY: 0.3, frames: frames - 21,
      trajectory: age => path(age + 21), projectile: true, ground: true },
    { frame: frame + frames, armature: 'par_water', clip: 'Play', x: end, y: 0, scale: 1, projectile: true });
  }
  return cues;
}

export const lobProjectiles = {
  blastberry: { Lob: (bounds: PreviewBounds) => blastberries(bounds, false), Food: (bounds: PreviewBounds) => blastberries(bounds, true) },
  lotorpedo: {
    Shoot: (bounds: PreviewBounds, _upgraded: boolean, background: string) => lotusShot(bounds, false, background === 'water'),
    Food: (bounds: PreviewBounds, _upgraded: boolean, background: string) => lotusShot(bounds, true, background === 'water'),
  },
  stickybombrice: { Lob: (bounds: PreviewBounds) => stickyRiceVolley(bounds, false), Food: (bounds: PreviewBounds) => stickyRiceVolley(bounds, true) },
  slingpea: { Lob: (bounds: PreviewBounds) => slingVolley(bounds, false), Food: (bounds: PreviewBounds) => slingVolley(bounds, true) },
  hollyknight: { Shoot: (bounds: PreviewBounds) => hollyLeaves(bounds, false), Food: (bounds: PreviewBounds) => hollyLeaves(bounds, true) },
  dandelion: {
    Shoot: (bounds: PreviewBounds) => [dandelionSeed(bounds, 30, 'Prj0'), { ...seedFluff, frame: 31 }],
    Food: dandelionRain,
  },
  sapfling: {
    Lob: (bounds: PreviewBounds) => liquidLob(bounds, false, false),
    Food: (bounds: PreviewBounds) => liquidLob(bounds, false, true),
  },
  buttercup: {
    Lob: (bounds: PreviewBounds) => liquidLob(bounds, true, false),
    Food: (bounds: PreviewBounds) => liquidLob(bounds, true, true),
  },
  snowdrop: {
    Lob: lob(22, 133.884, snow),
    Freeze: lob(22, 133.884, frozen),
    Food: (bounds: PreviewBounds) => lob(27, 133.884, frozen, drawCells(bounds, 3)),
  },
  sporeshroom: {
    Shoot: lob(22, 119.918, spore, ahead, 45.732),
    Food: (bounds: PreviewBounds) => {
      // Each foodShoot event picks an enemy independently from the same group.
      const enemies = drawCells(bounds, 3);
      return [19, 34, 49].flatMap(frame => lob(frame, 119.918, { ...spore, armature: 'PrjFood', impact: 'ParFood' },
        [enemies[Math.floor(Math.random() * enemies.length)]], 45.732));
    },
  },
  bloominghearts: {
    Lob: lob(18, 143.964, heart),
    // One shot per enemy. Preview three separate zombies at random cells.
    // Each fresh target receives all three debuff stacks from the food shot.
    Food: (bounds: PreviewBounds) => lob(19, 143.964, {
      ...heart, armature: 'PrjFood', impactClip: 'Play2',
    }, drawCells(bounds, 3)),
  },
  dusklobber: {
    Lob: () => duskBuds(false, [forward(0.93, -15)]),
    Food: (bounds: PreviewBounds) => duskBuds(true, drawCells(bounds, 4)),
  },
  cabbagepult: {
    Lob: lob(15, 155.324, cabbage),
    Food: (bounds: PreviewBounds) => lob(9, 155.324, { ...cabbage, armature: 'ProjectileMega', impact: 'ParticleMega', scale: 0.63 }, drawCells(bounds, 3)),
  },
  kernelpult: {
    Lob: lob(20, 172.478, corn),
    Lob_Butter: lob(20, 172.478, butter),
    Food: (bounds: PreviewBounds) => lob(10, 172.478, { ...butter, armature: 'ProjectileButter2', scale: 0.68 }, drawCells(bounds, 3)),
  },
  melonpult: melonVolley('ParticleMega'),
  wintermelon: melonVolley('ParticleMega'),
  cantaloupe: melonVolley('Particle2', true),
  pepperpult: {
    Lob: lob(10, 152.342, pepper),
    Food: (bounds: PreviewBounds) => [
      ...lob(32, 152.342, pepperFood, drawCells(bounds, 3, 0, 3)),
      ...lob(49, 152.342, pepperFood, drawCells(bounds, 3, 5, 8)),
      ...lob(66, 152.342, pepperFood, drawCells(bounds, 3, 2, 6)),
    ],
  },
  akee: {
    Lob: lob(12, 149.914, akee),
    Food: (bounds: PreviewBounds) => lob(51, 149.914, { ...akee, armature: 'PrjFood', impact: 'ParFood' }, akeeTargets(bounds)),
  },
  applemortar: {
    Lob: lob(24, 161.946, apple, [forward(0.86, -64), forward(0.94, -16), forward(0.86, 20)], 8.514),
    Food: (bounds: PreviewBounds) => lob(52, 161.946, { ...apple, followRotation: false, armature: 'PrjFood', impact: 'ParFood' }, drawCells(bounds, 3), 8.514),
  },
  turkeypult: {
    Lob: (bounds: PreviewBounds) => turkeyFlock(bounds, false),
    Food: (bounds: PreviewBounds) => turkeyFlock(bounds, true),
  },
  turnip: { Food: turnipChildren },
};
