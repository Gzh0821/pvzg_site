import type { ClipStep, PlantAnimationConfig, SlotSelection } from './plant-animations';
import { grapes } from './plant-directional-projectiles';
import { cue, type EffectCue, type PreviewBounds } from './plant-effect-cues';
import type { Form } from './plant-forms';
import { drawCells, lob } from './plant-lob-projectiles';
import { drop } from './plant-produce-effects';

const randomIdle = ['Random'];
const water = { Water: 'Water' };
const standard = { Food: 'Food', ...water, Attack: 'Attack' };
const normal = { zh: '普通', en: 'Normal' };
const rest = { zh: '休整', en: 'Resting' };

// Squash's jump event starts six frames of eased travel, six at the apex,
// then three frames of descent. Plant Food visits two targets and comes home.
function squash(food: boolean) {
  const clips: ClipStep[] = ['LookR'];
  const effects: EffectCue[] = [];
  for (const [i, to] of (food ? [89, -89, 0] : [89]).entries()) {
    const from = [0, 89, -89][i];
    const frame = 35 + 39 * i;
    const jump = to > from ? 'JumpR' : 'JumpL';
    const fall = (to > from ? 'FallR' : 'FallL') + (food ? '' : 'Fade');
    clips.push({ clip: jump, toFrame: 25 }, fall);
    effects.push(
      cue(frame, 'Squash', jump, {
        x: from, frames: 25, hidePlant: true,
        trajectory(age) {
          const t = Math.max(0, Math.min(1, (age - 13) / 6));
          const travel = t * (2 - t);
          return { x: (to - from) * travel, y: -86 * travel, dx: 0, dy: 0 };
        },
      }),
      cue(frame + 25, 'Squash', fall, {
        x: to, y: -86, hidePlant: true,
        trajectory: age => ({ x: 0, y: 86 * Math.min(1, age / 3), dx: 0, dy: 0 }),
      }),
    );
  }
  return { clips, effects };
}

const singleSmash = squash(false);
const foodSmash = squash(true);

function headbutt(frame: number, left: boolean, food: boolean) {
  const x = left ? -116 : 116;
  const hits = [cue(frame + 2, 'HitPar', 'Play', { x, y: -62, scale: 0.6, projectile: true })];
  if (food || Math.random() < 0.1) {
    hits.push(...lob(frame, 60 / 0.42, {
      pack: 'kernelpult', armature: 'ProjectileButter0', impact: 'ParticleButter0', scale: 0.5, frames: 20, arc: 52,
    }, (food ? [-134, -68, -8] : [-68]).map(y => [x, y])));
  }
  return hits;
}

function witchMagic(food: boolean) {
  return [
    cue(9, food ? 'ShootPFPar' : 'ShootPar', 'Play1', { x: 48, y: -88, clipWidth: 179, scale: 0.62 }),
    cue(10, 'HitPar', 'Play', { x: 145, y: -88, scale: 0.5 }),
    cue(10, 'TransPar', 'Play', { x: 145, scale: 0.58 }),
    cue(18, food ? 'ToadStool' : 'PuffShroom', 'Idle', {
      pack: food ? 'toadstool' : 'puffshroom', x: 135, scale: food ? 0.52 : 0.84, frames: 65,
    }),
  ];
}

function vampire(food: boolean) {
  const frame = food ? 18 : 13;
  const end = food ? 96 : 65;
  return ['absorbingSmokeBack', 'absorbingSmokeFront', 'bats'].flatMap((armature, i) => {
    const position = { ground: i === 0, scale: i === 2 ? 0.72 : 1 };
    const loop = frame + (i === 2 ? 30 : 16);
    return [cue(frame, armature, 'Start', position),
      cue(loop, armature, 'Idle', { ...position, frames: end - loop }), cue(end, armature, 'Death', position)];
  });
}

function ghostForm(stage: number): Form {
  return {
    zh: ['完整', '半透明', '消散中'][stage], en: ['Solid', 'Fading', 'Nearly gone'][stage],
    idle: 'Idle' + stage, randomIdle: ['Rand' + stage],
    actions: { Attack: [{ clip: 'AttackStart' + stage, toFrame: 23 }, { clip: 'AttackLoop', repeats: 2 }, 'AttackEnd' + stage] },
  };
}

function haunt(food: boolean) {
  const frames = food ? 117 : 72;
  const fog = { ground: true, y: -24, scale: 0.52 };
  return [
    cue(11, 'Fog', 'Spawn', fog), cue(71, 'Fog', 'Idle', { ...fog, frames: frames - 60 }),
    cue(11 + frames, 'Fog', 'Fade', { ...fog, projectile: true }),
    ...[-114, 114].map(x => cue(11, 'Ghosts', 'Idle', { x, scale: 0.62, frames })),
  ];
}

function pumpkinFires(bounds: PreviewBounds) {
  return drawCells(bounds, 9).flatMap(([x, y]) => {
    const position = { x, y, scale: 0.38, projectile: true };
    const variant = Math.random() < 0.5 ? 0 : 1;
    return [cue(0, 'foodFire', 'Start' + variant, position),
      cue(70, 'foodFire', 'Idle' + variant, { ...position, frames: 40 }), cue(110, 'foodFire', 'Fade', position)];
  });
}

function frog(food: boolean) {
  const clips: ClipStep[] = [];
  const effects: EffectCue[] = [];
  const count = food ? 4 : 1;
  for (let i = 0; i < count; i++) {
    clips.push('AttackStart', { clip: 'AttackLoop', seconds: 0.5 }, 'AttackEnd');
    effects.push(cue(15 + i * 40, 'tongue', 'Play' + (food ? [5, 4, 6, 5][i] : 5),
      { bone: 'tongue', scaleX: 0.34, scaleY: 0.8 }));
  }
  clips.push({ clip: 'Chew', repeats: 3 }, 'ChewEnd');
  return { clips, effects: (bounds: PreviewBounds) => [
    ...effects, ...Array.from({ length: count }, (_, i) =>
      drop(bounds, 40 * count + 51, 'Sun', 0.42, 0, 72, (i - (count - 1) / 2) * 3, 9)),
  ] };
}
const catchOne = frog(false);
const catchFour = frog(true);

function gourdFire(frame: number, duration: number) {
  const flame = { x: 164, y: -88, scale: 0.58 };
  return [cue(frame, 'Fire', 'Start', { ...flame, frames: duration }), cue(frame + duration, 'Fire', 'Die', flame)];
}

const celeryDirt = (frame: number) => cue(frame, 'dirts', 'Play', { projectile: true });
const celeryFlurry = [{ clip: 'AttackStart', toFrame: 8 }, { clip: 'AttackLoop', repeats: 3 }, 'AttackEnd'] as const;

function pineappleForm(stage: number): Form {
  return {
    zh: ['完整', '轻伤', '受损', '重伤'][stage], en: ['Intact', 'Chipped', 'Damaged', 'Cracked'][stage],
    idle: 'Idle' + stage, randomIdle: ['Rand' + stage],
    actions: { Attack: [{ clip: 'RotateStart' + stage, toFrame: 10 }, { clip: 'RotateLoop', seconds: 1.5 }, 'RotateEnd' + stage] },
    afterAction: { Food: { index: 0 } },
  };
}

function roses(food: boolean) {
  return (food ? [-123, 0, 123] : [122]).flatMap((x, i) => {
    const frame = food ? 22 + i * 6 : 18;
    const beam = { x: x / 2, y: -80, scale: 0.53, scaleX: Math.sign(x || 1) * 0.53, angle: x === 0 ? -90 : 0 };
    const foot = { x, y: x === 0 ? -105 : 0, scale: 0.62 };
    return [
      cue(frame, 'BeamPar', 'Spawn', { ...beam, frames: 15 }),
      cue(frame + 15, 'BeamPar', 'Idle', { ...beam, frames: 24 }), cue(frame + 39, 'BeamPar', 'Die', beam),
      cue(frame + 15, 'FootPar', 'Spawn', foot), cue(frame + 36, 'FootPar', 'Idle', { ...foot, frames: 12 }),
      cue(frame + 48, 'FootPar', 'Die', foot), cue(frame + 26, 'Par', 'Play', foot),
    ];
  });
}

function grimPins(count: number): SlotSelection {
  return name => {
    if (name.includes('_PINF')) return -1;
    if (name.includes('_PIN')) return Number(name.at(-1)) < count ? Number(count > 1) : -1;
  };
}

const escapeBombs = [
  { slot: 'PM', zh: '土豆地雷', en: 'Potato Mine', pack: 'potatomine', armature: 'ExplosionSpudow', clip: 'Explode', scale: 0.9 },
  { slot: 'PPM', zh: '原始土豆地雷', en: 'Primal Potato Mine', pack: 'primalpotatomine', armature: 'ExplosionSpudow', clip: 'Explode', scale: 0.4 },
  { slot: 'CB', zh: '樱桃炸弹', en: 'Cherry Bomb', pack: 'cherry_bomb', armature: 'Explosion-CHA-BOOF', clip: 'Play', scale: 0.7 },
  { slot: 'GS', zh: '爆裂葡萄', en: 'Grapeshot', pack: 'grapeshot', armature: 'Explosion', clip: 'Play', scale: 0.6 },
];

const digging = ['Ready_Start', 'Ready_Loop', 'Dig_Start', { clip: 'Dig_Loop', repeats: 2 }, 'Dig_End'] as const;
const foodDig = ['Dig_Start', { clip: 'Dig_Loop', seconds: 2 }, 'Dig_End'] as const;
const hiddenBombs = { PM: -1, PPM: -1, CB: -1, GS: -1 };

export const meleeForms = {
  headbutter: [
    { zh: '向右', en: 'Right', actions: { Attack: 'AttackR' }, effects: { Attack: () => headbutt(2, false, false) } },
    { zh: '向左', en: 'Left', actions: { Attack: 'AttackL' }, effects: { Attack: () => headbutt(2, true, false) } },
  ],
  vamporcini: [
    { ...normal, afterAction: { Attack: { index: 1 }, Food: { index: 1 } } },
    { zh: '已吸饱', en: 'Full', idle: 'Idle_Red', randomIdle: ['Random_Red'], actions: { Attack: null } },
  ],
  ghostpepper: [0, 1, 2].map(ghostForm),
  jackolantern: [
    { ...normal, enter: 'Recharge' },
    { ...rest, enter: 'Out', idle: 'Idle_Out', actions: { Attack: null }, afterAction: { Food: { index: 0 } } },
  ],
  firegourd: [
    { zh: '蓄满', en: 'Charged', enter: 'Wake', afterAction: { Attack: { index: 2, recovery: { seconds: 1.5, index: 0 } } } },
    { ...normal, idle: 'Idle0', actions: { Attack: [{ clip: 'Attack_Start0', toFrame: 26 }, { clip: 'Attack_Loop', seconds: 2 }, 'Attack_End'] },
      effects: { Attack: gourdFire(26, 60) }, afterAction: { Attack: { index: 2 } } },
    { ...rest, idle: 'Rest', actions: { Attack: null }, afterAction: { Food: { index: 0 } } },
  ],
  celerystalker: [
    { ...normal, enter: 'Show', effects: { Form: [celeryDirt(8)] } },
    { zh: '潜伏', en: 'Hidden', idle: 'Idle_Hidden', enter: 'Hide', randomIdle: ['Rand1_Hidden', 'Rand2_Hidden', 'Rand3_Hidden'],
      actions: { Water: null, Attack: ['Show', ...celeryFlurry, 'Hide'] },
      effects: { Form: [celeryDirt(12)], Attack: [celeryDirt(8), celeryDirt(123)] }, afterAction: { Food: { index: 0 } } },
  ],
  pineapple: [0, 1, 2, 3].map(pineappleForm),
  grimrose: [
    { ...normal, powered: false, slots: grimPins(1) },
    { zh: '暗影强化', en: 'Shadow-powered', powered: true, slots: grimPins(3), recoverAfter: { Attack: ['Reload'] } },
  ],
  escaperoot: [
    ...escapeBombs.map(({ slot, zh, en, ...explosion }) => ({
      zh, en, slots: hiddenBombs,
      actions: { Attack: [
        { clip: 'Death', toFrame: 25, slots: { ...hiddenBombs, [slot]: 0 }, child: { slot, clip: 'Idle' } },
        { clip: 'Death', fromFrame: 25, slots: { ...hiddenBombs, [slot]: 0 }, child: { slot, clip: 'Attack' } },
      ] },
      effects: { Attack: slot === 'GS'
        ? (bounds: PreviewBounds) => grapes(bounds).map(shot => ({ ...shot, frame: shot.frame + 25, pack: 'grapeshot' }))
        : [cue(45, explosion.armature, explosion.clip, { ...explosion, hidePlant: true })] },
    })),
    { zh: '幼苗', en: 'Seedling', idle: 'Baby_Loop', enter: 'Baby_Start', slots: hiddenBombs, actions: {
      Water: null, Attack: null, Skill: ['Baby_Ready_Start', 'Baby_Ready_Loop', 'Baby_Dig_Start', 'Dig_Loop', 'Baby_End'],
    }, afterAction: { Skill: { index: 0 }, Food: { index: 0 } } },
  ],
} satisfies Record<string, Form[]>;

export const meleeAnimations = {
  squash: {
    armature: 'Squash', idle: 'Idle', costumes: 3,
    actions: { Food: foodSmash.clips, ...water, Attack: singleSmash.clips },
    effects: { Food: foodSmash.effects, Attack: singleSmash.effects },
  },
  headbutter: {
    armature: 'HeadButterLettuce', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 40, costumes: 2, effectPacks: ['kernelpult'], framing: 'flight',
    actions: { Food: { clip: 'Food', repeats: 3 }, ...water, Attack: 'AttackR' },
    effects: { Food: [0, 22, 44].flatMap(frame => [...headbutt(frame + 2, false, true), ...headbutt(frame + 13, true, true)]) },
  },
  chilibean: {
    armature: 'Chilibean', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 3, actions: { Food: 'Food', ...water },
    effects: { Food: [-117, 0, 117].flatMap(x => {
      const y = x === 0 ? -108 : 0;
      return [cue(37, 'Chilibean', 'Flying', { toX: x, toY: y, frames: 26, arc: 94, scale: 0.62 }),
        cue(63, 'Chilibean', 'FlyEnd', { x, y, scale: 0.62 }), cue(81, 'Chilibean', 'Idle', { x, y, scale: 0.62, frames: 35 })];
    }) },
  },
  witchhazel: {
    armature: 'WitchHazel', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 2,
    actions: { ...standard, Food: 'Attack' }, effects: { Attack: witchMagic(false), Food: witchMagic(true) },
  },
  vamporcini: {
    armature: 'Vamporcini', idle: 'Idle', randomIdle, costumes: 0, previewLift: 0.12,
    actions: { Food: ['FoodStart', { clip: 'Fooding', seconds: 3 }, 'FoodEnd'], ...water,
      Attack: ['AbsorbStart', { clip: 'Absorbing', seconds: 2 }, 'AbsorbEnd'] },
    effects: { Attack: vampire(false), Food: vampire(true) },
  },
  tanglekelp: {
    armature: 'TangleKelp', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 2, previewLift: 0.07,
    actions: { Food: 'Food', Attack: ['Dive', 'Appear'] },
    effects: {
      Attack: [cue(45, 'TanglingHands', 'Play', { x: 89, scale: 0.67 })],
      Food: bounds => drawCells(bounds, 5).map(([x, y]) => cue(30, 'FoodHands', 'Play', { x, y, scale: 0.45, projectile: true })),
    },
  },
  ghostpepper: {
    armature: 'GhostPepper', idle: 'Idle0', costumes: 2,
    actions: { Food: [{ clip: 'FoodStart', toFrame: 23 }, { clip: 'FoodLoop', seconds: 3.5 }, 'FoodEnd'], ...water, Skill: 'Death' },
    effects: { Attack: haunt(false), Food: haunt(true) },
  },
  jackolantern: {
    armature: 'JackOLantern', idle: 'Idle', randomIdle, costumes: 4, bodyOffset: [3.652, 0],
    actions: { ...standard, Attack: ['AttackStart', { clip: 'AttackLoop', seconds: 2 }, 'AttackEnd'] },
    effects: { Food: pumpkinFires },
  },
  lavaguava: {
    armature: 'LavaGuava', idle: 'Idle', randomIdle, costumes: 2, framing: 'flight',
    actions: { Food: [{ clip: 'FoodStart', toFrame: 80 }, { clip: 'FoodLoop', seconds: 2 }, 'FoodEnd'], ...water, Attack: 'Death' },
    effects: {
      Attack: [cue(84, 'Lava', 'Spawn', { ground: true }), cue(100, 'Lava', 'Idle', { frames: 54, ground: true }),
        cue(154, 'Lava', 'Fade', { hidePlant: true })],
      Food: [-1, 0, 1].map(i => cue(52, 'Crack', ['Idle_L', 'Idle_M0', 'Idle_R'][i + 1], { x: i * 131, ground: true, frames: 88 })),
    },
  },
  toadstool: {
    armature: 'ToadStool', idle: 'Idle', randomIdle, randomRate: 40, costumes: 2, effectPacks: ['sun-drop'],
    actions: { Food: catchFour.clips, ...water, Attack: catchOne.clips }, effects: { Attack: catchOne.effects, Food: catchFour.effects },
  },
  firegourd: {
    armature: 'FireGourd', idle: 'Idle1', randomIdle: ['Rand1'], costumes: 2,
    actions: { Food: [{ clip: 'Attack_Start1', toFrame: 32 }, { clip: 'Attack_Loop', seconds: 3 }, 'Attack_End'], ...water,
      Attack: [{ clip: 'Attack_Start1', toFrame: 32 }, { clip: 'Attack_Loop', seconds: 2 }, 'Attack_End'] },
    effects: { Food: gourdFire(32, 90), Attack: gourdFire(32, 60) },
  },
  celerystalker: {
    armature: 'CeleryStalker', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 2,
    actions: { ...standard, Attack: celeryFlurry }, foodEndFrame: 24,
    effects: { Food: [-119, 0, 119].flatMap(x => {
      const position = { x, y: x ? 0 : -116, scale: 0.63 };
      return [cue(16, 'CeleryStalker', 'Show', position), cue(24, 'dirts', 'Play', position),
        cue(44, 'CeleryStalker', 'Idle', { ...position, frames: 40 })];
    }) },
  },
  pineapple: {
    armature: 'Pineapple', idle: 'Idle0', costumes: 1,
    actions: { Food: [{ clip: 'RotateStart0', toFrame: 10 }, { clip: 'RotateLoop', seconds: 3 }, 'RotateEnd0'], ...water },
  },
  grimrose: {
    armature: 'GrimRose', idle: 'Idle_Almanac', randomIdle: ['Random_Almanac'], costumes: 2,
    actions: { Food: [{ clip: 'FoodStart', toFrame: 22 }, 'FoodLoop', 'FoodEnd'], Water: 'Water_Almanac',
      Attack: [{ clip: 'AttackStart', toFrame: 18 }, 'AttackLoop', 'AttackEnd'] },
    effects: { Attack: roses(false), Food: roses(true) },
  },
  escaperoot: {
    armature: 'EscapeRoot', idle: 'Idle', randomIdle, costumes: 3, effectPacks: ['grapeshot'],
    actions: { Food: foodDig, ...water, Skill: digging },
    effects: { Food: [-115, 115].map((x, i) => cue(15 + 30 * i, 'Spawn', 'Play', { x, scale: 0.64 })) },
  },
} as const satisfies Record<string, PlantAnimationConfig>;
