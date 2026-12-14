import type { PlantAnimationConfig, SlotSelection } from './plant-animations';
import { cue, type EffectCue } from './plant-effect-cues';
import type { Form } from './plant-forms';
import { drop } from './plant-produce-effects';

const water = { Water: 'Water' };
const support = { Food: 'Food', ...water };
const randomIdle = ['Random'];
const normal = { zh: '普通', en: 'Normal' };
const powered = { zh: '强化', en: 'Boosted' };
const upgrade = { Food: { index: 1 } };

function upgradedIdle(idle: string): Form[] {
  return [{ ...normal, afterAction: upgrade }, { ...powered, idle, actions: { Food: null } }];
}

function glacierSlots(lit: boolean): SlotSelection {
  return slot => slot.endsWith('_LIT') ? (lit ? 0 : -1) : undefined;
}

function chardLeaves(count: number): SlotSelection {
  return slot => {
    const hand = slot.match(/HAND([012])/);
    if (hand) return Number(hand[1]) < 3 - count ? -1 : 0;
  };
}

function chardForm(leaves: number): Form {
  const slots = chardLeaves(leaves);
  return {
    zh: leaves + ' 片叶', en: leaves + (leaves === 1 ? ' leaf' : ' leaves'), slots,
    actions: {
      Food: { clip: 'Food', slots: chardLeaves(3) },
      Block: leaves ? [
        { clip: 'Ready', speed: 1.5 }, { clip: 'Bounce', speed: 1.5, toFrame: 5 },
        { clip: 'Bounce', speed: 1.5, fromFrame: 5, slots: chardLeaves(leaves - 1) },
      ] : null,
    },
    effects: { Block: leaves ? [cue(37 / 1.5, 'hand_thrown', ['PlayR', 'PlayL', 'PlayM'][3 - leaves], { projectile: true })] : [] },
    afterAction: { Food: { index: 0 }, Block: leaves ? { index: 4 - leaves } : undefined },
  };
}

function umbrellaForm(iron: boolean, excited: boolean): Form {
  const suffix = (excited ? '_Excited' : '') + (iron ? '_Infi' : '');
  return {
    zh: (iron ? '无敌' : '普通') + (excited ? ' · 警戒' : ''), en: (iron ? 'Invincible' : 'Normal') + (excited ? ' · Alert' : ''),
    idle: 'Idle' + suffix, randomIdle: ['Random' + suffix],
    actions: {
      Food: iron ? null : { clip: 'Idle' + (excited ? '_Excited' : '') + '_Infi', seconds: 0.8 },
      Water: iron ? 'Water_Infi' : 'Water', Block: { clip: iron ? 'Block_Infi' : 'Block', speed: 0.7 },
    },
    afterAction: { Food: { index: excited ? 3 : 2 } },
  };
}

function lilyPads(clip: string) {
  return [[-111, 0], [111, 0], [0, -96], [0, 85]].map(([x, y]) =>
    cue(0, 'LilyPad', clip, { x, y, scale: 0.58, ground: y <= 0, frames: 64 }));
}

function electricFence(food: boolean) {
  const clip = food ? 'food' : 'normal';
  return [
    cue(10, 'GroundEffectCenter', clip, { ground: true, frames: 60, scale: 0.85 }),
    ...[-2, -1, 1, 2].map((column, i) => cue(10, 'GroundEffect', clip + i % 3,
      { x: column * 85, ground: true, frames: 60, scale: 0.94 })),
  ];
}

function healing(food: boolean) {
  const tiles: EffectCue[] = [];
  for (const x of food ? [-116, 0, 116] : [116]) {
    for (const y of food ? [-90, 0, 90] : [0]) {
      const position = { x, y, scale: food ? 0.6 : 0.85, ground: y < 0 };
      tiles.push(cue(food ? 16 : 9, 'HealPar', food ? 'Start' : 'Throw', position),
        cue(food ? 76 : 69, 'HealPar', 'Loop', { ...position, frames: 31 }),
        cue(food ? 107 : 100, 'HealPar', 'End', position));
    }
  }
  return tiles;
}

// A representative helmet travels to the shipped ArmorPoint socket. A
// Plant Food burst attracts several at once and throws one per Shoot event.
function helmets(food: boolean) {
  const targets = food ? [-50, 0, 50] : [0];
  return targets.flatMap((offset, i) => {
    const body = { pack: 'bucket', scale: 0.55 };
    const frame = food ? 12 + i * 6 : 18;
    const release = food ? 64 + 10 * i : 78;
    const x = 13.0174 + offset;
    const y = -126.3552 - (food ? 51 : 0);
    return [
      cue(frame, 'Bucket', 'Broken0', { ...body, x: 260, y: -110 + offset, toX: x, toY: y, frames: 15, arc: 26 }),
      cue(frame + 15, 'Bucket', 'Broken0', { ...body, x, y, frames: release - frame - 15 }),
      ...(food ? [cue(release, 'Bucket', 'Broken0', {
        ...body, x, y, toX: 310, toY: -90, frames: 13, angle: seconds => seconds * 450, projectile: true,
      })] : []),
    ];
  });
}

function zoybeanSummon(food: boolean, frame: number) {
  const armature = food ? 'Gargantuar' : 'BasicZombie';
  const pack = food ? 'zoybean-gargantuar' : 'zoybean';
  // Pick once for both clips. ARMOR binds the Cone and Bucket to armorSOCKET.
  const roll = Math.random();
  const slotDisplay = food ? undefined : { name: 'ARMOR', index: roll < 0.5 ? -1 : roll < 0.8 ? 0 : 1 };
  const origin = { x: 88, y: 2, scale: food ? 0.51 : 0.76, scaleX: food ? -0.51 : -0.76, pack, slotDisplay };
  return [
    ...(food ? [cue(frame, 'FogGarg', 'Play', { x: 88, scale: 0.62 })] : [
      cue(frame, 'Fog', 'Spawn', { x: 88, scale: 0.55 }),
      cue(frame + 15, 'Fog', 'Idle', { x: 88, frames: 25, scale: 0.55 }),
      cue(frame + 40, 'Fog', 'Fade', { x: 88, scale: 0.55 }),
    ]),
    cue(frame, armature, 'Spawn', origin),
    cue(frame + (food ? 28 : 40), armature, 'Walk', { ...origin, frames: 80, toX: 360, projectile: true }),
  ];
}

function zoybeanForm(stage: number): Form {
  const growth = ['Grow0', 'Grow1', 'Grow2', 'Grow3'].slice(stage);
  return {
    zh: ['萌芽', '生长', '成熟', '空荚'][stage], en: ['Sprout', 'Growing', 'Mature', 'Empty pod'][stage],
    idle: 'Idle' + stage,
    actions: { Skill: growth },
    effects: { Skill: stage < 3 ? () => zoybeanSummon(false, (2 - stage) * 25 + 15) : [] },
    afterAction: { Skill: { index: 0 }, Food: { index: 0 } },
  };
}

function saints(count: number) {
  return (bounds: Parameters<typeof drop>[0]) => Array.from({ length: count }, (_, i) => {
    const position = { x: count === 1 ? 74 : (i - 1) * 115, scale: count === 1 ? 0.63 : 0.48 };
    return [
      cue(21, 'Saint', 'Spawn', position), cue(51, 'Saint', 'Produce', position),
      drop(bounds, 67, 'Sun', 0.42, position.x, 100, 3, 8),
      cue(76, 'Saint', 'Idle', { ...position, toX: bounds.right + 100, frames: 70, projectile: true }),
    ];
  }).flat();
}

export const supportForms = {
  hypnoshroom: upgradedIdle('Idle_Food'),
  sunbean: upgradedIdle('FoodLoop'),
  plantern: upgradedIdle('Idle_Food'),
  torchwood: upgradedIdle('Idle_Blue'),
  shadowshroom: [{ ...normal, powered: false }, { zh: '暗影强化', en: 'Shadow-powered', powered: true }],
  lilypad: [
    { zh: '水中', en: 'Water', effects: { Food: lilyPads('Idle_Water') } },
    { zh: '地面', en: 'Ground', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'],
      actions: { Food: { clip: 'Idle', seconds: 2 } }, effects: { Food: lilyPads('Idle') } },
  ],
  glaciershroom: [
    { ...normal, slots: glacierSlots(false), afterAction: { Attack: { index: 1 }, Food: { index: 2 } } },
    { zh: '休眠', en: 'Asleep', idle: 'Sleep', slots: glacierSlots(false), actions: { Attack: null, Water: null, Skill: 'Wake' },
      afterAction: { Skill: { index: 0 }, Food: { index: 2 } } },
    { ...powered, slots: glacierSlots(true), afterAction: { Attack: { index: 1 } } },
  ],
  chardguard: [3, 2, 1, 0].map(chardForm),
  zoybeanpod: [0, 1, 2, 3].map(zoybeanForm),
  floawerPot: [
    { ...normal, enter: 'Recover_Iron', afterAction: { Food: { index: 2 }, Skill: { index: 1 } } },
    { zh: '已种植', en: 'Planted', enter: 'Plant', idle: 'Idle_Planted',
      actions: { Skill: 'Recover' }, afterAction: { Skill: { index: 0 }, Food: { index: 3 } } },
    { zh: '铁花盆', en: 'Iron pot', idle: 'Idle_Iron', randomIdle: ['Rand1_Iron'],
      actions: { Food: null, Skill: 'Plant_Iron' }, afterAction: { Skill: { index: 3 } } },
    { zh: '铁花盆 · 已种植', en: 'Planted iron pot', idle: 'Idle_Planted_Iron', enter: 'Plant_Iron',
      actions: { Food: null, Skill: 'Recover_Iron' }, afterAction: { Skill: { index: 2 } } },
  ],
  umbrellaleaf: [umbrellaForm(false, false), umbrellaForm(false, true), umbrellaForm(true, false), umbrellaForm(true, true)],
} satisfies Record<string, Form[]>;

export const supportAnimations = {
  electriccurrant: {
    armature: 'ElectricCurrant', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 2,
    actions: { Food: ['Food', { clip: 'Idle_Food', seconds: 2 }], ...water,
      Attack: ['AttackStart', { clip: 'AttackLoop', seconds: 1.8 }, 'AttackEnd'] },
    effects: { Attack: electricFence(false), Food: electricFence(true) },
  },
  hypnoshroom: { armature: 'HypnoShroom', idle: 'Idle', randomIdle, costumes: 2, actions: support, effectSlots: ['rays'] },
  sunbean: { armature: 'SunBean', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 1, actions: support },
  magnetshroom: {
    armature: 'MagnetShroom', idle: 'Idle', randomIdle, costumes: 1,
    actions: {
      Food: [{ clip: 'FoodStart', toFrame: 12 }, { clip: 'FoodLoop', seconds: 1.5 }, { clip: 'FoodShoot', repeats: 3 }, 'FoodEnd'],
      ...water, Skill: [{ clip: 'AbsorbStart', toFrame: 18 }, { clip: 'AbsorbLoop', seconds: 0.5 }, { clip: 'AbsorbEnd', toFrame: 35 }],
    },
    recoverAfter: { Skill: [{ clip: 'Resting', seconds: 1.2 }, 'Recover'] },
    effects: { Skill: helmets(false), Food: helmets(true) },
  },
  plantern: {
    armature: 'Plantern', idle: 'Idle', randomIdle: ['Rand'], costumes: 2, actions: support, foodEndFrame: 60,
    ambient: { armature: 'LightLoop', clip: 'Idle', y: -60, scale: 0.9 },
    effects: { Food: bounds => [-85, 85].map(x => drop(bounds, 35, 'Sun', 0.42 * 0.7, x, 75, 2, 10)) },
    effectPacks: ['sun-drop'],
  },
  glaciershroom: {
    armature: 'GlacierShroom', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 0,
    effectSlots: ['fog_back', 'fog_front'],
    actions: { Food: [{ clip: 'Food', toFrame: 25 }, { clip: 'Food', fromFrame: 25, slots: glacierSlots(true) }], ...water, Attack: 'Freeze' },
    effects: {
      Attack: [cue(28, 't_splat', 'Play', { ground: true, scale: 0.7 })],
      Food: [cue(26, 't_splat', 'Play', { y: -95, scale: 0.65 }), cue(25, 'TileBuff', 'Spawn', { ground: true, scale: 0.47, projectile: true })],
    },
  },
  lilypad: {
    armature: 'LilyPad', idle: 'Idle_Water', randomIdle: ['Rand1_Water', 'Rand2_Water', 'Rand3_Water', 'Rand4_Water', 'Rand5_Water'],
    costumes: 1, previewLift: 0.14, actions: { Food: { clip: 'Idle_Water', seconds: 2 }, ...water },
  },
  chardguard: { armature: 'ChardGuard', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 3, actions: support },
  torchwood: { armature: 'Torchwood', idle: 'Idle', randomIdle, costumes: 4, actions: support },
  zoybeanpod: {
    armature: 'ZoyBeanPod', idle: 'Idle0', costumes: 1, actions: { Food: 'Grow2', ...water },
    effectPacks: ['zoybean'], recoverAfter: { Food: ['Grow3'] }, effects: { Food: zoybeanSummon(true, 15) },
  },
  aloe: {
    armature: 'Aloe', idle: 'Idle', randomIdle, costumes: 2, previewLift: 0.12,
    actions: { Food: [{ clip: 'FoodStart', toFrame: 20 }, { clip: 'FoodLoop', seconds: 2.9 }, 'FoodEnd'], ...water,
      Skill: [{ clip: 'HealStart', toFrame: 20 }, 'HealLoop', 'HealEnd'] },
    effects: { Skill: healing(false), Food: healing(true) },
  },
  peach: {
    armature: 'Peach', idle: 'Idle', randomIdle, costumes: 1,
    actions: { Food: [{ clip: 'FoodStart', toFrame: 40 }, 'Fooding', 'FoodEnd'], ...water, Skill: 'Heal' },
    effects: {
      Skill: [-105, 0, 105].map(x => cue(28, 'HealingPar', 'Play', { x, scale: 0.68 })),
      Food: [-105, 0, 105].flatMap(x => [cue(22, 'HealingPar', 'Play', { x, scale: 0.68 }),
        cue(22, 'InvinciblePar', 'Idle', { x, frames: 98, scale: 0.71 }), cue(120, 'InvinciblePar', 'Die', { x, scale: 0.71 })]),
    },
  },
  solarsage: {
    armature: 'SolarSage', idle: 'Idle', randomIdle, randomRate: 50, costumes: 1, effectSlots: ['BG_light'],
    actions: { Food: 'Attack', ...water, Skill: 'Attack' },
    effectPacks: ['sun-drop'], effects: { Skill: saints(1), Food: saints(3) },
  },
  bulbkekengi: {
    armature: 'Bulbkekengi', idle: 'Idle', randomIdle, costumes: 1, actions: support,
    effectSlots: ['rays', 'rays1', 'light', 'flies'],
  },
  floawerPot: {
    armature: 'FloawerPot', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 30, costumes: 0,
    actions: { Food: 'Food', Skill: 'Plant' },
  },
  shadowshroom: {
    armature: 'ShadowShroom', idle: 'Idle', randomIdle, costumes: 1, actions: support,
    effects: { Food: [cue(22, 'particle', 'Food')] },
  },
  gloomvine: {
    armature: 'GloomVine', idle: 'Idle', randomIdle, costumes: 0, previewLift: 0.09,
    actions: { ...support, Attack: 'Attack' }, foodEndFrame: 62,
    effects: { Attack: [cue(20, 'attackParticles', 'Play')], Food: [cue(27, 'foodParticles', 'Play')] },
  },
  umbrellaleaf: { armature: 'UmbrellaLeaf', idle: 'Idle', costumes: 1, actions: support },
} as const satisfies Record<string, PlantAnimationConfig>;
