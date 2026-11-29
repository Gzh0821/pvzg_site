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
function lawnTarget(bounds: PreviewBounds, column: number, lane: number): [number, number] {
  return [
    bounds.left + (column + 0.5) / 9 * (bounds.right - bounds.left),
    bounds.top + (lane + 0.5) / 5 * (bounds.bottom - bounds.top),
  ];
}

function draw<T>(pool: T[], count: number): T[] {
  return Array.from({ length: count }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}

function drawCells(bounds: PreviewBounds, count: number, firstColumn = 0, lastColumn = 8) {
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
function lob(frame: number, height: number, round: Round, targets = ahead, x = 0, top = -Infinity): EffectCue[] {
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
const turkey: Round = { armature: '_chicken', clip: 'idle', impact: 'Par', impactClip: 'Pop', scale: 0.7 };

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

function slingVolley(bounds: PreviewBounds, food: boolean) {
  // Represent one enemy in each lane. SlingPea shuffles occupied lanes and
  // always gives the next shot to the target with the fewest assigned peas.
  const targets = [0, 1, 2, 3, 4].map(lane =>
    lawnTarget(bounds, 6 + Math.floor(Math.random() * 3), lane));
  const height = bounds.bottom - bounds.top;
  return (food ? [30, 50, 70, 90] : [30]).flatMap(frame => {
    const lanes = draw([...targets], targets.length);
    return (food ? lanes.concat(lanes) : lanes).flatMap(([x, y]) => {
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

export const lobProjectiles = {
  slingpea: { Lob: (bounds: PreviewBounds) => slingVolley(bounds, false), Food: (bounds: PreviewBounds) => slingVolley(bounds, true) },
  hollyknight: { Shoot: (bounds: PreviewBounds) => hollyLeaves(bounds, false), Food: (bounds: PreviewBounds) => hollyLeaves(bounds, true) },
  dandelion: {
    Shoot: (bounds: PreviewBounds) => {
      const distance = bounds.right + 100;
      const { frames, laneFrames, laneOffset } = laneFlight(bounds.bottom - bounds.top, distance,
        Math.floor(Math.random() * 3) - 1, 2.2, 4.5);
      return [{ ...seedFluff, frame: 30, armature: 'Prj0', clip: 'Idle', toX: distance, toY: laneOffset,
        laneFrames, frames, projectile: true }, { ...seedFluff, frame: 31 }];
    },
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
    Lob: lob(18, 155.324, turkey),
    Food: (bounds: PreviewBounds) => lob(23, 155.324, { ...turkey, armature: '_chicken_big', scale: 0.61 }, drawCells(bounds, 15)),
  },
};
