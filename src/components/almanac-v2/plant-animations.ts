import { instantAnimations } from './plant-instant-animations';
import { supportAnimations } from './plant-support-animations';
import { meleeAnimations } from './plant-melee-animations';
import { rangedAnimations } from './plant-ranged-animations';
import { marigoldTurn, variantAnimations } from './plant-variant-animations';
import { mgpAnimations } from './plant-mgp-animations';
import { thistleEffects, shootingStarEffects } from './plant-guided-projectiles';
import { produceEffects } from './plant-produce-effects';
import { mintEffects } from './plant-mint-effects';
import { peaProjectiles } from './plant-pea-projectiles';
import { lobProjectiles } from './plant-lob-projectiles';
import { battleScale, citronFoodSpeed, citronShootSpeed } from './projectile-motion';
import { shadowPeaEffects } from './shadow-pea-effects';
import { cannonProjectiles, prismShot } from './plant-cannon-projectiles';
import { bloomerangEffects, pinkForwardStars, pinkStarEffects, rotoEffects, starfruitEffects } from './plant-directional-projectiles';
import { knockbackSpore, scaredyEffects, shortSporeEffects } from './plant-spore-projectiles';
import { plantActionEffects } from './plant-action-effects';
import { firePeashooterFood, jalapenoFire, pyreVineEffects } from './ground-fire-cues';
import {
  anthuriumBolt, coldSnapdragonEffects, darkMatter, gloomShroomEffects, groundSpikes,
  infernoEffects, lightningReedAttack, mineEffects, parsnipFood, redStingerShots,
  snapdragonEffects, type EffectTrack,
} from './plant-effect-cues';

export type PlantAction = 'Food' | 'Water' | 'Shoot' | 'Lob' | 'Lob_Butter' | 'Produce' | 'Freeze' | 'Coin' | 'Attack' | 'Block' | 'ChargedShot' | 'Skill' | 'ProduceFood';
export type SlotSelection = Readonly<Record<string, number>> | ((slot: string) => number | undefined);
export type ClipStep = string | {
  clip: string;
  repeats?: number;
  speed?: number;
  scale?: number;
  seconds?: number;
  fromFrame?: number;
  toFrame?: number;
  foodAppearance?: boolean;
  slots?: SlotSelection;
  child?: { slot: string; clip: string };
};
type ActionClips = Partial<Record<PlantAction, ClipStep | readonly ClipStep[]>>;

export interface PlantAnimationConfig {
  armature: string;
  pack?: string;
  idle: string;
  randomIdle?: readonly string[];
  /** RandRate from the display prefab, 100 by default. Repeated entries weight the idle choices. */
  randomRate?: number;
  costumes: number;
  actions: ActionClips;
  upgradedActions?: ActionClips;
  alternateShot?: { clip: string; effects: EffectTrack; chance?: number };
  /** Release the food light at this event while the body plays its remaining frames. */
  foodEndFrame?: number;
  recoverAfter?: Partial<Record<PlantAction, readonly ClipStep[]>>;
  bodySlots?: readonly string[];
  /** Always-visible particles that can extend well beyond the plant. */
  effectSlots?: readonly string[];
  framing?: 'flight';
  /** Upward preview offset as a fraction of card height. */
  previewLift?: number;
  bodyOffset?: readonly [number, number];
  ambient?: { armature: string; clip: string; y: number; scale: number };
  foodShield?: { frame: number; positions: readonly number[]; scale: number };
  /** Additional atlases used by dynamically generated effects. */
  effectPacks?: readonly string[];
  effects?: Partial<Record<PlantAction, EffectTrack>>;
  foodSlots?: SlotSelection;
}

const shoot = { Food: 'Food', Water: 'Water', Shoot: 'Shoot' };
const lob = { Food: 'Food', Water: 'Water', Lob: 'Lob' };
const sun = { Food: 'Food', Water: 'Water', Produce: 'Produce' };
const defend = { Food: 'Food', Water: 'Water' };

// Citron shrinks after firing and finishes recharging at frame 210.
const citronRecharge = [{ clip: 'Shrink', toFrame: 32 }, { clip: 'Charge', toFrame: 210, speed: 5 }];
const armor = { ARMOR: 0 };
// Apply the upgrade at the frame where the game changes the plant's slots.
function upgradeAt(frame: number) {
  return [{ clip: 'Food', toFrame: frame }, { clip: 'Food', fromFrame: frame, foodAppearance: true }];
}
const wearArmor = { Food: upgradeAt(12), Water: 'Water' };

const loopFood = { clip: 'Food', seconds: 2 } as const;
const stagedFood = ['FoodStart', { clip: 'Fooding', seconds: 1 }, 'FoodEnd'] as const;
const shootLoopFood = { Food: loopFood, Water: 'Water', Shoot: 'Shoot' } as const;
const shootStartFood = { Food: ['FoodStart', loopFood], Water: 'Water', Shoot: 'Shoot' } as const;
const shootStagedFood = { Food: stagedFood, Water: 'Water', Shoot: 'Shoot' } as const;
const fullFoodVolley = { ...shoot, Food: ['FoodStart', { clip: 'Fooding', seconds: 2 }] } as const;
const sporeVolley = { ...shoot, Food: [{ clip: 'FoodStart', speed: 20 }, { clip: 'Fooding', seconds: 2 }] } as const;
const finishVolley = { Food: ['FoodEnd'] } as const;
const sunRepeatedFood = { Food: { clip: 'Food', repeats: 3 }, Water: 'Water', Produce: 'Produce' } as const;

const spikes = { Food: { clip: 'Food', seconds: 5 }, Water: 'Water', Attack: 'Attack' };
// Both wings unfold only during Plant Food, but belong in the fixed camera bounds.
const wings = ['wingL', 'wingR'];
const attack = { Food: 'Food', Water: 'Water', Attack: 'Attack' };
const mine = {
  Food: 'Food', Water: 'Water', Attack: 'Charging',
};

// Shorten the boost interval between the original entrance and exit clips.
const mintActivation = ['Spawn', { clip: 'Idle', seconds: 2 }, 'Death'] as const;
const mint = { idle: 'Idle', costumes: 0, previewLift: 0.1, actions: { Attack: mintActivation } } as const;

export const plantAnimations = {
  ...mgpAnimations,
  ...variantAnimations,
  ...rangedAnimations,
  ...meleeAnimations,
  ...supportAnimations,
  ...instantAnimations,
  appeasemint: { ...mint, armature: 'AppeaseMint', effectPacks: ['pea-projectiles'], effects: { Attack: mintEffects.appeasemint } },
  armamint: { ...mint, armature: 'ArmaMint', effects: { Attack: mintEffects.armamint } },
  bombardmint: { ...mint, armature: 'BombardMint', effectPacks: ['cherry_bomb'], effects: { Attack: mintEffects.bombardmint } },
  peppermint: { ...mint, armature: 'PepperMint', effectPacks: ['ground-fire'], effects: { Attack: mintEffects.peppermint } },
  spearmint: { ...mint, armature: 'SpearMint', effects: { Attack: mintEffects.spearmint } },
  ailmint: { ...mint, armature: 'AilMint' },
  concealmint: { ...mint, armature: 'ConcealMint' },
  containmint: { ...mint, armature: 'ContainMint' },
  enchantmint: { ...mint, armature: 'EnchantMint' },
  enforcemint: { ...mint, armature: 'EnforceMint' },
  filamint: { ...mint, armature: 'FilaMint' },
  reinforcemint: { ...mint, armature: 'ReinforceMint', framing: 'flight' },
  wintermint: { ...mint, armature: 'WinterMint', framing: 'flight' },
  enlightenmint: {
    ...mint, armature: 'EnlightenMint', framing: 'flight', actions: { Produce: mintActivation },
    effectPacks: ['sun-drop'], effects: produceEffects.enlightenmint,
  },
  gravebuster: {
    armature: 'GraveBuster', idle: 'Idle', costumes: 3, bodyOffset: [3.652, 0],
    actions: { Attack: [{ clip: 'Spawn', toFrame: 21 }, 'Busting'] },
  },
  hotpotato: {
    armature: 'HotPotato', idle: 'Idle', randomIdle: ['Random'], costumes: 1, bodyOffset: [3.652, 0], framing: 'flight',
    actions: { Attack: 'Attack' },
    effects: { Attack: ({ top }) => {
      const height = Math.min(60 / battleScale, Math.max(0, -top - 90));
      return [
        { frame: 0, armature: 'HotPotato', clip: 'Attack', x: 0, y: -height, scale: 1, hidePlant: true,
          trajectory(age: number) {
            const t = Math.min(1, Math.max(0, (age - 30) / 75));
            const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
            return { x: 0, y: height * eased, dx: 0, dy: 0 };
          } },
        { frame: 30, armature: 'Vapour', clip: 'Play', x: 0, y: 0, scale: 1 },
        { frame: 105, armature: 'Water', clip: 'Play', x: 0, y: 0, scale: 1, ground: true, hidePlant: true },
      ];
    } },
  },
  hurrikale: {
    armature: 'Hurrikale', idle: 'Idle', randomIdle: ['Random'], costumes: 1, actions: { Attack: 'Attack' },
    effects: { Attack: [
      { frame: 16, armature: 'WindBottom', clip: 'Play', x: 0, y: 0, scale: 1, ground: true },
      { frame: 16, armature: 'WindUpper', clip: 'Play', x: 0, y: 0, scale: 1 },
    ] },
  },
  thymewarp: { armature: 'ThymeWarp', idle: 'Idle', costumes: 2, actions: { Attack: 'Play' } },
  jalapeno: {
    armature: 'Jalapeno', idle: 'Idle', costumes: 1, actions: { Attack: 'Attack' },
    effectPacks: ['ground-fire'], effects: { Attack: jalapenoFire },
  },
  cherry_bomb: {
    armature: 'CherryBomb', idle: 'Idle', costumes: 3, actions: { Attack: 'Attack' },
    effects: { Attack: [
      { frame: 20, armature: 'Rear', clip: 'Play', x: 0, y: 0, scale: 0.7, ground: true, hidePlant: true },
      { frame: 20, armature: 'Explosion-CHA-BOOF', clip: 'Play', x: 0, y: 0, scale: 0.7, hidePlant: true },
    ] },
  },
  blover: {
    armature: 'Blover', idle: 'Idle', randomIdle: ['Random'], costumes: 3, framing: 'flight',
    actions: { Attack: ['BlowStart', { clip: 'Blowing', seconds: 3 }, 'Death'] },
  },
  chomper: {
    armature: 'Chomper', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 1, previewLift: 0.12,
    actions: {
      Food: ['FoodPullStart', { clip: 'FoodPulling', seconds: 3 }, 'FoodPullEndPushStart', { clip: 'FoodPushing', seconds: 3 }, 'FoodPushEnd'],
      Water: 'Water', Attack: ['Attack', 'AttackEmpty'],
    },
  },
  springbean: {
    armature: 'SpringBean', idle: 'Idle', randomIdle: ['Random'], costumes: 3, framing: 'flight',
    actions: { ...attack, Attack: ['Ready', 'Bounce', { clip: 'Sleep', seconds: 1.5 }, 'Recover'] },
  },
  stunion: {
    armature: 'Stunion', idle: 'Idle', randomIdle: ['Random'], costumes: 2, framing: 'flight', actions: attack, foodEndFrame: 90,
    effects: { Food: ({ top, bottom, right }) => {
      const lane = (bottom - top) / 5;
      const scale = Math.min(1, right / 420, lane / 126);
      return [-lane, 0, lane].flatMap(y => ['GasPush', 'GasExpl'].map(armature => ({
        frame: 31, armature, clip: 'Play', x: 0, y, scale, ground: y < 0, projectile: true,
      })));
    } },
  },
  goldbloom: {
    armature: 'GoldBloom', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Idle', 'Rand1', 'Idle', 'Rand1'], costumes: 2, previewLift: 0.1, actions: { Produce: 'Attack' },
    effects: produceEffects.goldbloom, effectPacks: ['sun-drop'],
  },
  bonkchoy: {
    armature: 'BonkChoy', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 10,
    actions: { Food: ['FoodStart', { clip: 'Food', seconds: 2.4 }], Water: 'Water', Attack: 'Attack' },
  },
  lightningreed: {
    armature: 'LightningReed', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 5, actions: attack,
    effects: { Attack: lightningReedAttack, Food: [
      { frame: 0, armature: 'Cloud', clip: 'Spawn', x: 70, y: 0, scale: 0.75 },
      { frame: 15, armature: 'Cloud', clip: 'Fade', x: 70, y: 0, scale: 0.75 },
    ] },
  },
  phatbeet: {
    armature: 'PhatBeet', idle: 'Idle', randomIdle: ['Random'], randomRate: 50, costumes: 2, previewLift: 0.11, actions: attack,
    effects: {
      Attack: [{ frame: 14, armature: 'Wave', clip: 'Play', x: 0, y: 0, scale: 1.2 }],
      Food: [{ frame: 25, armature: 'Wave', clip: 'Play_PF', x: 0, y: 0, scale: 1.2 }],
    },
  },
  gloomshroom: {
    armature: 'GloomShroom', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 0, bodyOffset: [3.652, 0],
    actions: attack, effects: gloomShroomEffects('Play'),
  },
  inferno: { armature: 'Inferno', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 40, costumes: 1, previewLift: 0.09, actions: attack, effects: infernoEffects },
  parsnip: {
    armature: 'Parsnip', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 2, effects: { Food: parsnipFood },
    actions: { Food: ['FoodStart', { clip: 'Fooding', repeats: 2 }, 'FoodEnd'], Water: 'Water', Attack: 'Attack' },
  },
  wasabiwhip: {
    armature: 'WasabiWhip', idle: 'Idle', randomIdle: ['Rand1', 'Rand1', 'Rand1', 'Rand1', 'Rand1', 'Rand1', 'Rand1', 'Rand2', 'Rand1', 'Rand1', 'Rand1', 'Rand1', 'Rand1'], costumes: 1,
    actions: { Food: ['FoodStart', { clip: 'FoodLoop', seconds: 2 }, 'FoodEnd'], Water: 'Water', Attack: 'AttackB' },
  },
  pyrevine: {
    effects: pyreVineEffects,
    armature: 'PyreVine', idle: 'Idle', randomIdle: ['Random'], costumes: 1, previewLift: 0.045, bodyOffset: [3.652, 0],
    actions: {
      Food: ['FoodStart', { clip: 'FoodLoop', seconds: 3 }, 'FoodEnd'],
      Water: 'Water', Attack: ['AttackStart', 'AttackLoop', 'AttackEnd'],
    },
  },
  spikeweed: { armature: 'Spikeweed', idle: 'Idle', randomIdle: ['Random'], costumes: 4, previewLift: 0.045, actions: spikes, effects: { Food: groundSpikes } },
  spikerock: { armature: 'Spikerock', idle: 'Idle', randomIdle: ['Random'], costumes: 3, previewLift: 0.045, actions: spikes, effects: { Food: groundSpikes } },
  iceweed: {
    armature: 'Iceweed', idle: 'Idle', randomIdle: ['Random'], costumes: 1, previewLift: 0.045,
    foodSlots: {
      spks_lit_S2: 1, spk_R4_S1: 1, spk_L4_S1: 1, spk_L3_S1: 1,
      spk_R3_S1: 1, spk_R0_S1: 1, spk_R1_S1: 1, spk_L1_S1: 1,
      spk_L0_S1: 1, face_S1: 1, eyeR_S1: 1, eyeheartR_S1: 1,
      eyebrowR_S1: 1, eyeL_S1: 1, eyeheartL_S1: 1, eyebrowL_S1: 1,
      spk_R2_S1: 1, spk_L2_S1: 1, mouth_S1: 1,
    },
    actions: { Food: { clip: 'Food', foodAppearance: true }, Water: 'Water', Attack: 'Attack' },
    effects: { Food: [{ frame: 29, armature: 'Saw', clip: 'Idle', x: 47, y: -14, scale: 0.33, frames: 24, toX: 240 }] },
  },
  snapdragon: { armature: 'SnapDragon', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 75, costumes: 5, bodySlots: wings, framing: 'flight', actions: attack, effects: snapdragonEffects },
  coldsnapdragon: { armature: 'ColdSnapdragon', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Idle', 'Rand1', 'Idle', 'Rand1'], costumes: 2, bodySlots: wings, framing: 'flight', actions: attack, effects: coldSnapdragonEffects },
  potatomine: { armature: 'PotatoMine', idle: 'Idle', costumes: 3, previewLift: 0.075, actions: mine, effects: mineEffects('PotatoMine', 0.9) },
  primalpotatomine: { armature: 'PotatoMinePrimal', idle: 'Idle', costumes: 2, previewLift: 0.09, actions: mine, effects: mineEffects('PotatoMinePrimal', 0.4) },
  sunflower: { armature: 'Sunflower', effects: produceEffects.sunflower, effectPacks: ['sun-drop'], idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand1', 'Idle'], costumes: 8, actions: sunRepeatedFood },
  peashooter: { armature: 'Peashooter', idle: 'Idle', randomIdle: ['Random'], costumes: 10, effects: peaProjectiles.peashooter, actions: shootLoopFood },
  wallnut: { armature: 'Wall-nut', idle: 'Idle1', randomIdle: ['Rand11', 'Rand12'], costumes: 9, foodSlots: armor, actions: wearArmor },
  cabbagepult: { armature: 'Cabbage-Pult', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 20, costumes: 6, effects: lobProjectiles.cabbagepult, actions: lob },
  bloomerang: {
    armature: 'Bloomerang', idle: 'Idle', costumes: 3, bodyOffset: [3.652, 0], effects: bloomerangEffects,
    actions: { Food: loopFood, Water: 'Water', Shoot: ['Shoot', 'Catch'] },
  },
  twinsunflower: { armature: 'TwinSunflower', effects: produceEffects.twinsunflower, effectPacks: ['sun-drop'], idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], randomRate: 50, costumes: 8, actions: sunRepeatedFood },
  repeater: {
    armature: 'Repeater', idle: 'Idle', randomIdle: ['Random'], costumes: 9, effects: peaProjectiles.repeater,
    actions: { Food: [loopFood, 'FoodBig'], Water: 'Water', Shoot: 'Shoot' },
  },
  snowdrop: {
    armature: 'SnowDrop', effectPacks: ['snowpea'], effects: lobProjectiles.snowdrop, idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 0,
    actions: { Food: 'Food', Water: 'Water', Lob: 'Lob', Freeze: 'Lob_Butter' },
  },
  dandelion: { armature: 'Dandelion', idle: 'Idle', randomIdle: ['Random'], costumes: 2, effects: lobProjectiles.dandelion, actions: shoot },
  pvine: { armature: 'PeaVine', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 1, effects: peaProjectiles.pvine, actions: shootLoopFood },
  kernelpult: {
    armature: 'KernelPult', idle: 'Idle', randomIdle: ['Random'], costumes: 5, effects: lobProjectiles.kernelpult, previewLift: 0.09,
    actions: { Food: 'Food', Water: 'Water', Lob: 'Lob', Lob_Butter: 'Lob_Butter' },
  },
  coconutcannon: { armature: 'CoconutCannon', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 50, costumes: 3, actions: shoot, effects: cannonProjectiles.coconutcannon, foodEndFrame: 50 },
  threepeater: {
    armature: 'Threepeater', idle: 'Idle', costumes: 3, effects: peaProjectiles.threepeater,
    actions: { Food: loopFood, Water: 'Water', Shoot: 'Shoot111' },
  },
  buttercup: { armature: 'Buttercup', effectPacks: ['kernelpult'], effects: lobProjectiles.buttercup, idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 1, actions: lob },
  splitpea: {
    armature: 'SplitPea', idle: 'Idle', costumes: 3, effects: peaProjectiles.splitpea,
    actions: { Food: [loopFood, { clip: 'ShootL', toFrame: 16 }], Water: 'Water', Shoot: 'ShootRL' },
  },
  tallnut: {
    armature: 'TallNut', idle: 'Idle0', costumes: 6, foodSlots: armor,
    actions: { Food: { clip: 'Idle0', seconds: 1.5, foodAppearance: true }, Water: 'Water' },
  },
  peapod: {
    armature: 'Peapod', idle: 'Idle', costumes: 2, effects: peaProjectiles.peapod,
    actions: { Food: ['FoodStart', { clip: 'FoodShoot', repeats: 5 }, 'FoodEnd'], Water: 'Water', Shoot: 'Shoot' },
  },
  melonpult: { armature: 'Melon-pult', idle: 'Idle', costumes: 4, effects: lobProjectiles.melonpult, actions: lob },
  wintermelon: { armature: 'Melon-pult', idle: 'Idle', costumes: 4, effects: lobProjectiles.wintermelon, actions: lob },
  electricpeashooter: { armature: 'ElectricPeashooter', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 1, effects: peaProjectiles.electricpeashooter, actions: shoot },
  sapfling: { armature: 'Sapfling', effects: lobProjectiles.sapfling, foodEndFrame: 50, idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], randomRate: 50, costumes: 1, actions: lob },
  marigold: {
    armature: 'MariGold', idle: 'Idle', randomIdle: ['Random'], randomRate: 20, costumes: 2,
    effects: { ...produceEffects.marigold, Skill: marigoldTurn }, effectPacks: ['coin-drop'],
    actions: { Food: 'Attack', Water: 'Water', Coin: 'Produce', Skill: 'Attack' },
  },
  laser_bean: {
    armature: 'LaserBean', effectPacks: ['water-splash'], idle: 'Idle', randomIdle: ['Random'], costumes: 3, effects: plantActionEffects.laser_bean, previewLift: 0.17, bodyOffset: [3.652, 0],
    bodySlots: ['eyes_lit', 'eyeR_lit', 'eyeL_lit', 'teeth_U', 'teeth_D'],
    actions: { Food: [{ clip: 'FoodStart', toFrame: 26 }, { clip: 'Food', toFrame: 55 }], Water: 'Water', Shoot: 'Shoot' },
    recoverAfter: { Food: ['FoodEnd'] },
  },
  citron: {
    armature: 'Citron', idle: 'Ready', randomIdle: ['Random'], costumes: 3, effects: cannonProjectiles.citron,
    actions: { Food: { clip: 'Food', toFrame: 43, speed: citronFoodSpeed }, Water: 'Water', Shoot: { clip: 'Shoot', toFrame: 34, speed: citronShootSpeed } },
    recoverAfter: { Shoot: citronRecharge, Food: citronRecharge },
  },
  starfruit: {
    armature: 'StarFruit', idle: 'Idle', randomIdle: ['Random'], costumes: 2, effects: starfruitEffects,
    actions: fullFoodVolley, recoverAfter: finishVolley,
  },
  pinkstarfruit: {
    armature: 'PinkStarFruit', idle: 'Idle', randomIdle: ['Random'], costumes: 2,
    actions: { ...fullFoodVolley, Shoot: 'Shoot0' }, recoverAfter: finishVolley, effects: pinkStarEffects,
    alternateShot: { clip: 'Shoot2', effects: pinkForwardStars },
  },
  shootingstarfruit: { armature: 'ShootingStarfruit', effects: shootingStarEffects, idle: 'Idle', randomIdle: ['Random'], costumes: 0, actions: shoot },
  holonut: { armature: 'InfiNut', idle: 'Idle', randomIdle: ['Random'], costumes: 3, foodShield: { frame: 20, positions: [0], scale: 0.72 }, actions: defend },
  magnifyinggrass: {
    armature: 'MagnifyingGrass', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 3, effects: { ...plantActionEffects.magnifyinggrass, Shoot: prismShot },
    alternateShot: { clip: 'Shoot1', chance: 0.5, effects: prismShot },
    recoverAfter: { Food: ['FoodEnd'] },
    actions: { Food: [{ clip: 'FoodStart', toFrame: 9 }, { clip: 'Fooding', seconds: 2.7 }], Water: 'Water', Shoot: 'Shoot0' },
  },
  applemortar: {
    armature: 'AppleMortar', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 30, costumes: 1, effects: lobProjectiles.applemortar, previewLift: 0.09,
    actions: { Food: 'Food', Water: 'Water', Lob: 'Shoot' },
  },
  pumpkin: { armature: 'PumpkinHead', idle: 'Idle1', costumes: 1, previewLift: 0.11, foodSlots: armor, actions: { Food: { clip: 'Idle1', seconds: 1.5, foodAppearance: true } } },
  hollyknight: {
    armature: 'HollyKnight', effects: lobProjectiles.hollyknight, idle: 'Idle', randomIdle: ['Random'], costumes: 1, previewLift: 0.09,
    actions: { Food: 'Food', Water: 'Water', Shoot: ['Ready', 'Shoot'] },
  },
  sunshroom: { armature: 'SunShroom', effects: produceEffects.sunshroom, effectPacks: ['sun-drop'], idle: 'Idle', costumes: 4, actions: sun },
  puffshroom: { armature: 'PuffShroom', idle: 'Idle', randomIdle: ['Random'], costumes: 2, actions: sporeVolley, recoverAfter: finishVolley, effects: shortSporeEffects(33.176, 8.15, 13) },
  fumeshroom: { armature: 'FumeShroom', idle: 'Idle', randomIdle: ['Random'], costumes: 2, effects: plantActionEffects.fumeshroom, previewLift: 0.09, bodyOffset: [3.652, 0], actions: shoot },
  peanut: {
    armature: 'Peanut', idle: 'Idle0', randomIdle: ['Rand01', 'Rand02', 'Rand03'], costumes: 1, effects: peaProjectiles.peanut, foodSlots: armor,
    actions: { Food: [{ clip: 'FoodStart', foodAppearance: true }, { clip: 'FoodLoop', seconds: 1.5 }, 'FoodEnd'], Water: 'Water', Shoot: ['Shoot00', 'Shoot01'] },
  },
  poisonpeashooter: { armature: 'GooPea', idle: 'Idle', randomIdle: ['Random', 'Water', 'Random', 'Random', 'Idle', 'Idle'], costumes: 1, effects: peaProjectiles.poisonpeashooter, actions: shoot },
  scaredyshroom: {
    armature: 'ScaredyShroom', idle: 'Idle', randomIdle: ['Random'], costumes: 2, actions: { ...shootLoopFood, Shoot: 'Shoot2' },
    effects: scaredyEffects, alternateShot: { clip: 'Shoot', effects: knockbackSpore, chance: 0.2 },
  },
  homingthistle: { armature: 'HomingThistle', effects: thistleEffects, idle: 'Idle', randomIdle: ['Random'], costumes: 1, actions: shootStagedFood },
  guacodile: {
    armature: 'Guacodile', effectPacks: ['water-splash'], effects: cannonProjectiles.guacodile, idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 1,
    actions: { Food: { clip: 'FoodLoop', repeats: 2 }, Water: 'Water', Shoot: 'Shoot' },
  },
  seashroom: { armature: 'SeaShroom', idle: 'Idle', randomIdle: ['Random'], costumes: 0, actions: sporeVolley, recoverAfter: finishVolley, effects: shortSporeEffects(46.188, 46.752, 11) },
  seashooter: { armature: 'SeaShooter', effectPacks: ['pea-projectiles'], effects: peaProjectiles.seashooter, idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 0, actions: shootLoopFood },
  aquavine: { armature: 'Aquavine', effects: cannonProjectiles.aquavine, idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Idle'], costumes: 0, previewLift: 0.045, actions: shoot },
  stickybombrice: {
    armature: 'StickyBombRice', effects: lobProjectiles.stickybombrice, idle: 'Idle', randomIdle: ['Rand2', 'Rand1', 'Rand1', 'Rand1'], costumes: 1,
    actions: { Food: 'Food', Water: 'Water', Lob: ['ShootR', 'ShootL'] },
  },
  lotorpedo: { armature: 'Lotus', effectPacks: ['torpedo-wake'], effects: lobProjectiles.lotorpedo, idle: 'Idle', randomIdle: ['Random'], costumes: 1, actions: shoot },
  blastberry: {
    armature: 'BlastBerryVine', effects: lobProjectiles.blastberry, idle: 'Idle', randomIdle: ['Random'], costumes: 0, previewLift: 0.055,
    actions: { Food: 'Food', Water: 'Water', Lob: 'Shoot' },
  },
  pepperpult: { armature: 'PepperPult', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], randomRate: 30, costumes: 4, effects: lobProjectiles.pepperpult, actions: lob },
  firepeashooter: { armature: 'FirePeashooter', idle: 'Idle', randomIdle: ['Random'], costumes: 2, actions: shootStartFood, effects: { ...peaProjectiles.firepeashooter, Food: firePeashooterFood } },
  xshot: { armature: 'Rotobaga', idle: 'Idle', costumes: 2, actions: shoot, effects: rotoEffects, foodEndFrame: 90 },
  sweetpotato: { armature: 'SweetPotato', idle: 'Idle0', randomIdle: ['Rand0'], costumes: 1, actions: defend },
  hotdate: { armature: 'HotDate', idle: 'Idle0', randomIdle: ['Rand0'], costumes: 1, previewLift: 0.09, actions: defend },
  gatling: { armature: 'GatlingPea', idle: 'Idle', randomIdle: ['Random'], costumes: 1, effects: peaProjectiles.gatling, actions: shootStartFood },
  redstinger: {
    armature: 'RedStinger', idle: 'Idle', randomIdle: ['Rand'], costumes: 2, effects: { ...plantActionEffects.redstinger, Shoot: redStingerShots(false) },
    actions: { Food: ['FoodStart', { clip: 'FoodLoop', seconds: 1.5 }, 'FoodEnd'], Water: 'Water', Shoot: 'Shoot' },
  },
  akee: { armature: 'AKEE', idle: 'Idle', randomIdle: ['Random'], randomRate: 30, costumes: 2, effects: lobProjectiles.akee, actions: lob },
  endurian: {
    armature: 'Endurian', idle: 'Idle00', randomIdle: ['Idle01'], costumes: 2,
    foodSlots: slot => slot.endsWith('ARMOR0') ? 0 : undefined,
    actions: { Food: upgradeAt(12), Water: 'Water', Attack: ['AttackStart0', { clip: 'AttackLoop0', repeats: 3 }, 'AttackEnd0'] },
  },
  shinevine: {
    armature: 'ShineVine', effects: produceEffects.shinevine, effectPacks: ['sun-drop'], idle: 'Idle', randomIdle: ['Random'], costumes: 0, bodyOffset: [3.652, 0],
    actions: { Food: 'Food', Water: 'Water', Produce: 'Produce', Attack: 'Attack' },
  },
  turkeypult: { armature: 'TurkeyPult', idle: 'Idle', randomIdle: ['Random'], randomRate: 30, costumes: 1, effects: lobProjectiles.turkeypult, actions: lob },
  snowpea: { armature: 'SnowPea', idle: 'Idle', randomIdle: ['Random'], costumes: 5, effects: peaProjectiles.snowpea, actions: shootStartFood },
  turnip: {
    armature: 'Turnip', idle: 'Idle0', costumes: 1, effects: lobProjectiles.turnip,
    actions: { Food: 'Food', Water: 'Water', Block: ['BlockStart0', 'BlockLoop0'] },
  },
  lychee: {
    armature: 'Lychee', effects: plantActionEffects.lychee, idle: 'Idle', randomIdle: ['Rand'], costumes: 0,
    foodSlots: { SHELL0: 1, SHELL0_eyeL_shade: 1, SHELL0_eyeR_shade: 1 },
    actions: { Food: { clip: 'Idle', seconds: 1.5, foodAppearance: true }, Water: 'Water', Shoot: 'Shoot' },
  },
  cantaloupe: { armature: 'Melon-pult', idle: 'Idle', costumes: 2, effects: lobProjectiles.cantaloupe, actions: lob },
  cactus: {
    armature: 'Cactus', effects: cannonProjectiles.cactus, idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 2,
    foodSlots: slot => slot.includes('stab') ? 1 : slot.includes('Light') ? 0 : undefined,
    actions: { ...shoot, Food: upgradeAt(17) },
  },
  garlic: { armature: 'Garlic', idle: 'Idle00', randomIdle: ['Idle01'], costumes: 2, actions: defend, effects: plantActionEffects.garlic },
  sporeshroom: { armature: 'SporeShroom', effects: lobProjectiles.sporeshroom, idle: 'Idle', randomIdle: ['Random'], costumes: 2, previewLift: 0.09, actions: shoot },
  bloominghearts: { armature: 'BloomingHearts', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3', 'Idle', 'Idle', 'Rand1', 'Rand1'], randomRate: 80, costumes: 2, actions: lob, effects: lobProjectiles.bloominghearts, foodEndFrame: 55 },
  mirrornut: {
    armature: 'MirrorNut', idle: 'Idle00', randomIdle: ['Idle01', 'Idle00'], costumes: 0, effectPacks: ['magnifyinggrass'], effects: cannonProjectiles.mirrornut,
    actions: { Food: 'Food', Water: 'Water', Shoot: ['ChargeStart0', 'ChargeAttack0', 'ChargeEnd0'] },
  },
  primalpeashooter: { armature: 'PrimalPeashooter', idle: 'Idle', randomIdle: ['Random'], costumes: 2, effects: peaProjectiles.primalpeashooter, actions: shootLoopFood },
  primalwallnut: { armature: 'Wall-nut', idle: 'Idle1', randomIdle: ['Rand11', 'Rand12'], costumes: 2, foodSlots: armor, actions: wearArmor },
  primalsunflower: { armature: 'PrimalSunflower', effects: produceEffects.primalsunflower, effectPacks: ['sun-drop'], idle: 'Idle', randomIdle: ['Random'], randomRate: 20, costumes: 2, actions: sun },
  explodeonut: { armature: 'ExplodeONut', idle: 'Idle1', randomIdle: ['Rand11'], costumes: 1, foodSlots: armor, actions: { Food: upgradeAt(13), Water: 'Water' } },
  skyshooter: { armature: 'Skyshooter', effects: peaProjectiles.skyshooter, idle: 'Idle', randomIdle: ['Random'], costumes: 1, actions: shootLoopFood },
  anthurium: {
    armature: 'Anthurium', idle: 'Idle', randomIdle: ['Random'], costumes: 1, actions: { ...shoot, ChargedShot: 'Shoot2' },
    effects: { ...plantActionEffects.anthurium, Shoot: [anthuriumBolt], ChargedShot: [{ ...anthuriumBolt, frame: 25, armature: 'Prj1' }] },
  },
  asparagus: {
    armature: 'Asparagus', idle: 'Idle', randomIdle: ['Random'], costumes: 1, effects: plantActionEffects.asparagus,
    actions: { Food: 'Food', Water: 'Water', Shoot: ['ShootM', 'Reload'] },
  },
  megagatling: { armature: 'MegaGatlingPea', idle: 'Idle', randomIdle: ['Random'], costumes: 1, effects: peaProjectiles.megagatling, actions: shootLoopFood },
  moonflower: { armature: 'Moonflower', effects: produceEffects.moonflower, effectPacks: ['sun-drop'], idle: 'Idle', costumes: 1, foodShield: { frame: 49, positions: [-136, 136], scale: 0.65 }, actions: sun },
  dusklobber: { armature: 'DuskLobber', idle: 'Idle', randomIdle: ['Random'], costumes: 2, actions: lob, effects: lobProjectiles.dusklobber, foodEndFrame: 45 },
  murkadamia: {
    armature: 'MurkamadiaNut', idle: 'Idle00', randomIdle: ['Idle01', 'Idle02'], costumes: 0, previewLift: 0.09,
    foodSlots: { SHIELD: 0 },
    actions: { ...defend, Food: upgradeAt(14) },
  },
  shadowpeashooter: { armature: 'ShadowPeashooter', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 2, actions: shoot, effects: shadowPeaEffects(0), foodEndFrame: 50 },
  slingpea: {
    armature: 'SlingPea', effects: lobProjectiles.slingpea, idle: 'Idle', randomIdle: ['Random'], costumes: 2,
    actions: {
      // At reload (48), return to frame 28 for the next volley. Finish the last recoil.
      Food: [{ clip: 'Attack', toFrame: 48 }, { clip: 'Attack', fromFrame: 28, toFrame: 48, repeats: 2 }, { clip: 'Attack', fromFrame: 28 }],
      Water: 'Water', Lob: 'Attack',
    },
  },
  darkmatterdragonfruit: {
    armature: 'Dragonfruit', idle: 'Idle', randomIdle: ['Random'], costumes: 0, effects: { ...plantActionEffects.darkmatterdragonfruit, Shoot: [darkMatter] },
    actions: { Food: ['FoodStart', { clip: 'FoodLoop', seconds: 1.5 }, 'FoodEnd'], Water: 'Water', Shoot: 'Shoot' },
  },
} as const satisfies Record<string, PlantAnimationConfig>;

export type AnimatedPlant = keyof typeof plantAnimations;

export function supportsPlantAnimation(code: string): code is AnimatedPlant {
  return Object.hasOwn(plantAnimations, code);
}
