import { instantForms } from './plant-instant-animations';
import { supportForms } from './plant-support-animations';
import { meleeForms } from './plant-melee-animations';
import { rangedForms } from './plant-ranged-animations';
import { variantForms } from './plant-variant-animations';
import { podBurst } from './plant-mgp-animations';
import { mediumSunShroomProduce, poweredMoonflowerProduce, smallSunShroomProduce } from './plant-produce-effects';
import { peaPodShots, seaShooterEffects } from './plant-pea-projectiles';
import { shadowPeaEffects } from './shadow-pea-effects';
import { dandelionBlow, poweredDuskLob } from './plant-lob-projectiles';
import { darkMatter, gloomShroomEffects, redStingerShots, type EffectTrack } from './plant-effect-cues';
import type { AnimatedPlant, PlantAction, PlantAnimationConfig, SlotSelection } from './plant-animations';

export type Form = {
  zh: string;
  en: string;
  armature?: string;
  pack?: string;
  slots?: SlotSelection;
  idle?: string;
  randomIdle?: readonly string[];
  enter?: string;
  afterAction?: Partial<Record<PlantAction, { index: number; recovery?: { seconds: number; index: number } }>>;
  scale?: number;
  powered?: boolean;
  heads?: number;
  jelly?: boolean;
  effects?: Partial<Record<PlantAction | 'Form', EffectTrack>>;
  recoverAfter?: PlantAnimationConfig['recoverAfter'];
  actions?: Partial<Record<PlantAction, PlantAnimationConfig['actions'][PlantAction] | null>>;
};

const normal = { zh: '普通', en: 'Normal' };
const shadow = [{ ...normal, powered: false }, { zh: '暗影强化', en: 'Shadow-powered', powered: true }];
const ground = { zh: '地面', en: 'Ground' };
const water = { zh: '水中', en: 'Water' };
const growFood = [{ clip: 'Grow', scale: 1 }, { clip: 'Food', scale: 1 }];
const mature = { Food: { index: 0 } };
const cannonRest = { index: 1, recovery: { seconds: 1.5, index: 0 } };
const mine = [
  { zh: '已出土', en: 'Armed', enter: 'Grow' },
  { zh: '幼体', en: 'Unarmed', afterAction: mature, idle: 'Idle_Baby', enter: 'Spawn_Baby', actions: { Attack: null, Water: null } },
];

function peaPodForms(mgp: boolean) {
  return [1, 2, 3, 4, 5].map(heads => ({
    zh: `${heads} 个头`, en: `${heads} ${heads === 1 ? 'head' : 'heads'}`, heads,
    effects: { Shoot: mgp ? podBurst(heads) : peaPodShots(heads) },
  }));
}

function shadowPeaForms(mgp: boolean) {
  return [
    shadow[0],
    { ...shadow[1], zh: '一株月光花', en: 'One Moonflower', effects: shadowPeaEffects(1, mgp) },
    { ...shadow[1], zh: '两株以上月光花', en: 'Two or more Moonflowers', effects: shadowPeaEffects(2, mgp) },
  ];
}

function skyShooterForms(mgp: boolean) {
  return [
    { ...ground, enter: 'Land' },
    { zh: '浮空', en: 'Airborne', idle: 'Idle_Sky', enter: 'Fly', randomIdle: mgp ? ['Random_Sky'] : undefined,
      actions: { Shoot: 'Shoot_Sky', Food: { clip: 'Food_Sky', seconds: 2, foodAppearance: mgp }, Water: null } },
  ];
}

function seaShooterForms(mgp: boolean) {
  return [
    { ...water, enter: 'Trans' },
    { ...ground, idle: 'Idle_H', enter: 'Trans_H', randomIdle: mgp ? ['Rand1_H', 'Rand2_H'] : undefined,
      effects: seaShooterEffects(false, mgp), actions: { Shoot: 'Shoot_H', Water: 'Water_H' } },
  ];
}

const forms: Partial<Record<AnimatedPlant, Form[]>> = {
  ...variantForms,
  ...rangedForms,
  ...meleeForms,
  ...supportForms,
  ...instantForms,
  gloomshroom: [shadow[0], { ...shadow[1], effects: gloomShroomEffects('PlayDark') }],
  moonflower: [shadow[0], { ...shadow[1], effects: poweredMoonflowerProduce }],
  dusklobber: [shadow[0], { ...shadow[1], effects: { Lob: poweredDuskLob } }],
  shadowpeashooter: shadowPeaForms(false),
  shadowpeashooter_mgp: shadowPeaForms(true),
  darkmatterdragonfruit: [shadow[0], { ...shadow[1], effects: {
    Shoot: [{ ...darkMatter, armature: 'PrjShadow', clip: 'i' }],
  } }],
  murkadamia: [{ ...shadow[0], jelly: false }, { ...shadow[1], jelly: true }],
  sunshroom: [
    { zh: '大型', en: 'Large', enter: 'Grow' },
    { zh: '小型', en: 'Small', afterAction: mature, idle: 'Idle_Small', scale: 0.6, effects: smallSunShroomProduce, actions: { Produce: 'Produce_Small', Food: growFood } },
    { zh: '中型', en: 'Medium', afterAction: mature, idle: 'Idle_Mid', scale: 0.8, effects: mediumSunShroomProduce, enter: 'Grow', actions: { Produce: 'Produce_Mid', Food: growFood } },
  ],
  potatomine: mine,
  primalpotatomine: mine,
  peapod: peaPodForms(false),
  peapod_mgp: peaPodForms(true),
  redstinger: [
    { zh: '展开', en: 'Open' },
    { zh: '半收拢', en: 'Partly closed', idle: 'Idle_Scared', randomIdle: ['Rand_Scared'], effects: { Shoot: redStingerShots(true) }, actions: { Shoot: 'Shoot_Scared', Water: null } },
    { zh: '收拢', en: 'Closed', idle: 'Idle_Hide_0', actions: { Shoot: null, Water: null } },
  ],
  cactus: [
    { ...ground, enter: 'Recover_Hidden' },
    { zh: '地下', en: 'Underground', idle: 'Idle_Hidden', enter: 'Hide', actions: { Shoot: null, Attack: 'Attack_Hidden', Water: null } },
  ],
  skyshooter: skyShooterForms(false),
  skyshooter_mgp: skyShooterForms(true),
  seashooter: seaShooterForms(false),
  seashooter_mgp: seaShooterForms(true),
  seashroom: [water, { ...ground, idle: 'Idle_Sad', actions: { Shoot: 'Shoot_Sad' } }],
  scaredyshroom: [
    { ...normal, enter: 'HideEnd' },
    { zh: '躲藏', en: 'Hiding', idle: 'Hiding', enter: 'HideStartR', recoverAfter: { Food: ['HideStartR'] }, actions: { Shoot: null, Water: null } },
  ],
  dandelion: [
    { ...normal, enter: 'Recover' },
    { zh: '已吹散', en: 'Dispersed', afterAction: { Food: { index: 0 } }, idle: 'Idle_Blew', enter: 'Blow',
      effects: { Form: dandelionBlow }, actions: { Shoot: null, Water: null } },
  ],
  coconutcannon: [
    { zh: '就绪', en: 'Ready', afterAction: { Shoot: cannonRest, Food: cannonRest }, enter: 'Wake' },
    { zh: '休整', en: 'Resting', afterAction: { Food: cannonRest }, idle: 'Sleep', actions: { Shoot: null, Water: null } },
  ],
};

export const plantForms = (code: AnimatedPlant) => forms[code] ?? [];

export function formActions(config: PlantAnimationConfig, form?: Partial<Form>) {
  return { ...config.actions, ...form?.actions };
}
