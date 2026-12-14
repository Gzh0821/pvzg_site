import { groundFireTile } from './ground-fire-cues';
import type { PlantAnimationConfig } from './plant-animations';
import { cue, type EffectCue, type PreviewBounds } from './plant-effect-cues';
import type { Form } from './plant-forms';
import { instantAnimations, instantForms } from './plant-instant-animations';
import { drop, produceEffects } from './plant-produce-effects';
import { atomForms, rangedAnimations } from './plant-ranged-animations';
import { flightFrames } from './projectile-motion';

function turnip(index: number) {
  const form = instantForms.powerplant[index];
  return { ...instantAnimations.powerplant, pack: 'pack' in form ? form.pack : 'powerplant', effects: form.effects };
}

// A normal turn creates another flower. A Plant Food turn only drops coins.
export function marigoldTurn() {
  const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'pink', 'purple'];
  const armature = 'MariGold_' + colors[Math.floor(Math.random() * colors.length)];
  return [cue(17, armature, 'Spawn', { inheritCostume: true }),
    cue(39, armature, 'Idle', { inheritCostume: true, frames: 68 })];
}

function marigold(color: string, packs: string[] = [], turn?: (bounds: PreviewBounds) => EffectCue[]) {
  const { Coin, Food } = produceEffects.marigold;
  return {
    pack: 'marigold', armature: 'MariGold_' + color, idle: 'Idle', randomIdle: ['Random'], randomRate: 20, costumes: 2,
    actions: { Food: 'Attack', Water: 'Water', Coin: 'Produce' }, effectPacks: ['coin-drop', ...packs],
    effects: { Coin, Food: (bounds: PreviewBounds) => [...Food(bounds), ...(turn?.(bounds) ?? [])] },
  };
}

// Only the first "turn" event on the Attack timeline triggers the color's ability.
function marigoldFire({ left, right }: PreviewBounds) {
  const effects: EffectCue[] = [];
  for (let i = Math.ceil(left / 136); i <= Math.floor(right / 136); i++) {
    effects.push(...groundFireTile(17 + Math.abs(i) * 30 / 9, 60, i * 136, 16, 0.48, 0.24));
  }
  return effects;
}

function marigoldPeas() {
  return Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    return cue(17, 'pea0', 'Idle', { pack: 'pea-projectiles', y: -88.206, toX: 400 * Math.cos(angle),
      toY: -88.206 + 400 * Math.sin(angle), frames: flightFrames(400, 8), projectile: true });
  });
}

const mushrooms = ['PuffShroom', 'FumeShroom', 'ScaredyShroom', 'GloomVine', 'HypnoShroom', 'Vamporcini'];
function marigoldMushroom() {
  const choices = [...mushrooms, ...mushrooms.slice(0, 3)];
  const armature = choices[Math.floor(Math.random() * choices.length)];
  return [cue(17, armature, 'Idle', { pack: armature.toLowerCase(), frames: 60, hiddenSlotSuffixes: ['COS0', 'COS1'] })];
}

// Nut spawners use the intact plant in the almanac, then roll a different
// armature. The Bowling timelines already contain the rotations and bounces.
function bowling(pack: string, armature = 'Bowling', idle = 'Idle'): PlantAnimationConfig {
  const nut = armature !== 'Bowling' && idle !== 'Idle';
  const ball = nut ? 'Bowling' : armature;
  const clip = pack === 'tallnut' ? 'Idle0' : 'Idle';
  return {
    pack, armature, idle, costumes: 0, framing: 'flight',
    randomIdle: idle === 'Idle1' ? (pack === 'explodeonut' ? ['Rand11'] : ['Rand11', 'Rand12']) : undefined,
    actions: { Shoot: { clip: idle, seconds: 1.2 }, ...(nut && { Water: 'Water' }) },
    effects: { Shoot: ({ left, right }) => [cue(0, ball, clip, {
      x: left - 42, toX: right + 42, y: pack === 'tallnut' ? -104 : 0, frames: 36, hidePlant: true,
    })] },
  };
}

function hollyBarrier(armature: string) {
  return { pack: 'hollyknight', armature, idle: 'Idle', costumes: 0, actions: { Attack: 'Attack', Skill: 'Spawn' } };
}

export const variantForms = {
  bamboobusket: [0, 1, 2].map(i => ({
    zh: ['完整', '受损', '破损'][i], en: ['Intact', 'Damaged', 'Cracked'][i],
    idle: 'Idle' + i, enter: 'Spawn' + i, actions: { Skill: 'Spawn' + i },
  })),
  seedling: [
    { ...atomForms[1], afterAction: { Skill: { index: 1 }, Food: { index: 2 } } },
    { ...atomForms[2], afterAction: { Skill: { index: 2 }, Food: { index: 2 } } },
    atomForms[0],
  ],
} satisfies Record<string, Form[]>;

export const variantAnimations = {
  powerplant_alpha: turnip(1),
  powerplant_beta: turnip(2),
  powerplant_gamma: turnip(3),
  powerplant_delta: turnip(4),
  powerplant_epsilon: turnip(0),
  marigold_red: marigold('red', ['ground-fire'], marigoldFire),
  marigold_orange: marigold('orange'),
  marigold_yellow: marigold('yellow', ['sun-drop'], bounds =>
    [-1, 1].map(dir => drop(bounds, 17, 'Sun', 0.42 * 1.15, dir * 35, 88.206, dir * 2, 10))),
  marigold_green: marigold('green', ['pea-projectiles'], marigoldPeas),
  marigold_blue: marigold('blue'),
  marigold_pink: marigold('pink', mushrooms.map(name => name.toLowerCase()), marigoldMushroom),
  marigold_purple: marigold('purple'),
  tool_projectile_bowlingbulb1: bowling('bowlingbulb', 'Prj0'),
  tool_projectile_bowlingbulb2: bowling('bowlingbulb', 'Prj1'),
  tool_projectile_bowlingbulb3: bowling('bowlingbulb', 'Prj2'),
  tool_projectile_bowlingbulb_explode: bowling('bowlingbulb', 'PrjFood'),
  tool_projectile_bowlingbulb_iceburg: bowling('iceburg'),
  tool_projectile_bowling_wallnut: bowling('wallnut', 'Wall-nut', 'Idle1'),
  tool_projectile_bowling_explodeonut: bowling('explodeonut', 'ExplodeONut', 'Idle1'),
  tool_projectile_bowling_holonut: bowling('holonut', 'Bowling', 'Static'),
  tool_projectile_bowling_primalwallnut: bowling('primalwallnut', 'Wall-nut', 'Idle1'),
  tool_projectile_bowling_tallnut: bowling('tallnut', 'TallNut', 'Idle0'),
  bamboobusket: { pack: 'bamboozle', armature: 'Shell', idle: 'Idle0', costumes: 0, actions: { Skill: 'Spawn0' } },
  atombomb: { ...rangedAnimations.atombomb_seedling, pack: 'atombomb_seedling', effects: atomForms[0].effects },
  seedling: { ...rangedAnimations.atombomb_seedling, pack: 'atombomb_seedling' },
  hollybarrierleaf: hollyBarrier('Barrier'),
  hollybarrierleafplantfood: hollyBarrier('BarrierFood'),
} as const satisfies Record<string, PlantAnimationConfig>;
