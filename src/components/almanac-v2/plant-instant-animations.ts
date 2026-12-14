import { grapes } from './plant-directional-projectiles';
import type { PlantAnimationConfig } from './plant-animations';
import { cue, type EffectCue, type PreviewBounds } from './plant-effect-cues';
import type { Form } from './plant-forms';
import { drawCells, iceBloomShards, lob } from './plant-lob-projectiles';
import { drop } from './plant-produce-effects';

function turnipTile(armature: string) {
  return [cue(55, armature, 'Idle_Unlit', { pack: 'power-tile', scale: 0.85, ground: true, hidePlant: true, frames: 60 })];
}

function noctarineFog(powered: boolean) {
  const armature = powered ? 'BuffGroundPar_D' : 'BuffGroundPar_N';
  const fog = { ground: true, scale: 0.55 };
  return [cue(20, armature, 'Spawn', fog), cue(80, armature, 'Idle', { ...fog, frames: 60, hidePlant: true }),
    cue(140, armature, 'Death', { ...fog, hidePlant: true })];
}

export const instantForms = {
  powerplant: [
    { zh: '默认', en: 'Default', effects: { Skill: turnipTile('Turnip') } },
    ...['Alpha', 'Beta', 'Gamma', 'Delta'].map((name, i) => ({
      zh: ['α', 'β', 'γ', 'δ'][i], en: name, pack: 'powerplant-' + name.toLowerCase(), effects: { Skill: turnipTile(name) },
    })),
  ],
  noctarine: [
    { zh: '普通', en: 'Normal', powered: false, effects: { Attack: noctarineFog(false) } },
    { zh: '暗影强化', en: 'Shadow-powered', powered: true, effects: { Attack: noctarineFog(true) } },
  ],
} satisfies Record<string, Form[]>;

function butterBurst(bounds: PreviewBounds) {
  const shots = lob(16, 100.024, {
    armature: 'ProjectileButter0', impact: 'ParticleButter0', pack: 'kernelpult', scale: 0.48, frames: 30, arc: 72,
  }, drawCells(bounds, 8));
  const tileSize = Math.min(94, (bounds.right - bounds.left) / 4, (bounds.bottom - bounds.top) / 4);
  for (const column of [-1, 0, 1]) {
    for (const lane of [-1, 0, 1]) {
      const tile = { x: column * tileSize, y: lane * tileSize, scale: tileSize / 194, ground: true, pack: 'buttercup', hidePlant: true };
      shots.push(cue(16, 'butterTile', 'Spawn', tile), cue(23, 'butterTile', 'Idle', { ...tile, frames: 53 }),
        cue(76, 'butterTile', 'Fade', tile));
    }
  }
  shots.push(cue(16, 'Par', 'Play', { hidePlant: true }));
  return shots;
}

function gust({ left, right }: PreviewBounds) {
  const effects: EffectCue[] = [];
  for (const side of [-1, 1]) {
    const toX = side < 0 ? left : right;
    for (const lane of [-1, 0, 1]) {
      const strong = lane === 0;
      effects.push(cue(19, strong ? 'StrongPar' : 'WeakPar', 'Play', {
        x: 0, toX, y: -64 + lane * 82, scale: 0.56, scaleX: 0.56 * side, ground: true,
      }));
    }
  }
  return effects;
}

function perfume({ left, right }: PreviewBounds) {
  const tiles: EffectCue[] = [];
  for (let tile = Math.round(left / 136); tile <= Math.round(right / 136); tile++) {
    const frame = 13 + Math.abs(tile) * 30 / 18;
    const fire = { x: tile * 136, y: 16, scale: 0.48, scaleY: 0.36, ground: true };
    tiles.push(cue(frame, 'fire', 'Spawn', fire), cue(frame + 25, 'fire', 'Idle', { ...fire, frames: 50 }),
      cue(frame + 75, 'fire', 'Fade', fire));
  }
  return tiles;
}

function sunBomb(x: number, y: number, food: boolean) {
  const base = { pack: 'sun-bomb', x, y, scale: 0.42, hidePlant: !food };
  return [
    ...(food ? [cue(20, 'FoodRay', 'Play', { x, y, scale: 0.6 })] : []),
    cue(20, 'Ray', 'Start', { ...base, ground: true }), cue(40, 'Ray', 'Idle', { ...base, ground: true, frames: 30 }),
    cue(20, 'Sun', 'Purple', { ...base, y: y - 130, toY: y, frames: 50 }),
    cue(70, 'Ray', 'Die', base), cue(70, 'Blast', 'Play', base),
  ];
}

const randomIdle = ['Random'];
const attack = { Attack: 'Attack' };

export const instantAnimations = {
  iceburg: {
    armature: 'IcebergLettuce', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 5,
    actions: { Food: { clip: 'Food', speed: 0.8 }, Water: 'Water', Attack: 'Death' },
  },
  chillypepper: { armature: 'ChillyPepper', idle: 'Idle', costumes: 0, actions: attack, effects: { Attack: gust } },
  imitater: {
    armature: 'Imitater', idle: 'Idle', randomIdle, costumes: 0, actions: { Skill: 'Death' },
    effects: { Skill: [cue(20, 'Peashooter', 'Idle', { pack: 'peashooter', ground: true, frames: 72 })] },
  },
  empea: {
    armature: 'EMPeach', idle: 'Idle', randomIdle, costumes: 3, actions: attack,
    effects: { Attack: [cue(10, 'explosion', 'Play', { y: -80, scale: 0.66, hidePlant: true })] },
  },
  powerplant: { armature: 'TileTurnip', idle: 'Idle', randomIdle, costumes: 4, actions: { Skill: 'Dig' } },
  solartomato: {
    armature: 'SolarTomato', idle: 'Idle', costumes: 2, actions: attack,
    effects: { Attack: [cue(37, 'splat', 'Play', { scale: 0.78, hidePlant: true })] },
  },
  gumnut: {
    armature: 'Gumnut', idle: 'Idle', randomIdle: ['Random', 'Water', 'Idle', 'Idle', 'Random'], costumes: 1,
    actions: { Food: 'Food', Water: 'Water', Attack: 'Death' },
    effects: {
      Attack: [cue(45, 'Par', 'Play'), cue(45, 'Gum', 'Spawn', { x: 105 }),
        cue(65, 'Gum', 'Idle', { x: 105, frames: 30, hidePlant: true }), cue(95, 'Gum', 'Die', { x: 105, hidePlant: true })],
      Food: bounds => drawCells(bounds, 5).flatMap(([x, y]) => [
        cue(62, 'Prj', 'i', { x: -4.5, y: -202.9233, toX: x, toY: y, arc: 52, scale: 0.3, frames: 30, projectile: true }),
        cue(92, 'Par', 'Play', { x, y, scale: 0.46, projectile: true }),
        cue(92, 'Gum', 'Spawn', { x, y, scale: 0.48, projectile: true }),
      ]),
    },
  },
  doomshroom: {
    armature: 'DoomShroom', idle: 'Idle', randomIdle, costumes: 2, actions: attack,
    effects: { Attack: [cue(30, 'Particle', 'Play', { scale: 0.21, hidePlant: true })] },
  },
  icebloom: {
    armature: 'IceBloom', idle: 'Idle', randomIdle, randomRate: 75, costumes: 1,
    actions: { Attack: [{ clip: 'Attack', toFrame: 52 }, 'Death'] },
    effectPacks: ['snowpea'], effects: { Attack: iceBloomShards },
  },
  stallia: {
    armature: 'Stallia', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 2,
    actions: { Food: 'Food', Water: 'Water', Attack: 'Death' },
  },
  goldleaf: {
    armature: 'GoldLeaf', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 3, actions: { Skill: 'Attack' },
    effects: { Skill: [cue(40, 'GoldTile', 'Idle_Normal', { pack: 'gold-tile', scale: 0.85, ground: true, frames: 65, hidePlant: true })] },
  },
  powerlily: {
    armature: 'PowerLily', idle: 'Idle', costumes: 3, actions: { ProduceFood: 'Attack' },
    effectPacks: ['plant-food-drop'], effects: { ProduceFood: bounds => [drop(bounds, 16, 'plantfood', 0.5, 0, 0, 3, 10)] },
  },
  intensivecarrot: {
    armature: 'IntensiveCarrot', idle: 'Idle', randomIdle, costumes: 2, actions: { Skill: 'Death' },
    effects: { Skill: [cue(50, 'Sunflower', 'Idle', { pack: 'sunflower', ground: true, frames: 65, hidePlant: true })] },
  },
  grapeshot: { armature: 'GrapeShot', idle: 'Idle', costumes: 2, actions: attack, effects: { Attack: grapes } },
  perfumeshroom: {
    armature: 'PerfumeShroom', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 2,
    actions: attack, effects: { Attack: perfume },
  },
  moonbean: {
    armature: 'MoonBean', idle: 'Idle', randomIdle, costumes: 0,
    actions: { Food: 'Food', Water: 'Water', Attack: 'Death' },
    effects: { Attack: sunBomb(0, 0, false), Food: [-115, 0, 115].flatMap(x => sunBomb(x, 0, true)) },
  },
  loquat: { armature: 'Loquat', idle: 'Idle', randomIdle, costumes: 0, actions: attack },
  shrinkingviolet: {
    armature: 'ShrinkingViolet', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Idle', 'Idle'], randomRate: 50, costumes: 2,
    actions: { Food: 'Food', Water: 'Water', ...attack },
    effects: { Attack: [cue(67, 'Par', 'Play', { scale: 0.65 })], Food: [cue(67, 'Par', 'Play2', { scale: 0.65 })] },
  },
  noctarine: { armature: 'Noctarine', idle: 'Idle', randomIdle, costumes: 1, actions: attack },
  cranjelly: {
    armature: 'Cranjelly', idle: 'Idle', costumes: 0, actions: { Shoot: 'Death' },
    effects: { Shoot: ({ right }) => [
      cue(50, 'Cranjelly_Projectile', 'Start', { scale: 0.78, y: -48, frames: 21, hidePlant: true }),
      cue(71, 'Cranjelly_Projectile', 'Idle0', { scale: 0.78, y: -48, frames: 30, toX: right + 100, hidePlant: true }),
    ] },
  },
  buduhboom: {
    armature: 'BuduhBoom', idle: 'Idle', costumes: 0, actions: attack,
    effectPacks: ['kernelpult', 'buttercup'], effects: { Attack: butterBurst },
  },
} as const satisfies Record<string, PlantAnimationConfig>;
