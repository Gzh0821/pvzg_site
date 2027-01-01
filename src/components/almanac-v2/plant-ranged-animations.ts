import type { ClipStep, PlantAnimationConfig, SlotSelection } from './plant-animations';
import { cue, lightningReedAttack, type PreviewBounds } from './plant-effect-cues';
import type { Form } from './plant-forms';
import { drawCells, lob } from './plant-lob-projectiles';
import { rollBulb, seedlings, snapPea, snapVolley, troopers } from './plant-summon-effects';
import { battleScale, flightFrames } from './projectile-motion';

const water = { Water: 'Water' };
const ready = { zh: '就绪', en: 'Ready' };
const resting = { zh: '休整', en: 'Resting' };
const rest = { index: 1, recovery: { index: 0, seconds: 1.5 } };
const randomIdle = ['Random'];
const aim = ['TakeAim', { clip: 'Steady', seconds: 0.4 }, 'Launch'] as const;
const launcherForms: Form[] = [
  { ...ready, enter: 'GetReady', afterAction: { Shoot: rest, Food: rest } },
  { ...resting, idle: 'IdleSad', randomIdle: ['RandomSad'], actions: { Shoot: null, Water: null }, afterAction: { Food: rest } },
];

// Keep the entire aiming ring above the bottom row of controls.
function aimPoint(bounds: PreviewBounds): [number, number] {
  return [Math.min(bounds.right * 0.72, bounds.right - 76), Math.min(0, bounds.bottom - 145)];
}

// Banana Launcher and Missile Toe spawn their projectile above the target.
// The Launch clip already includes the departure animation at the plant.
function launcher(ice: boolean, food: boolean) {
  return (bounds: PreviewBounds) => {
    const frames = food ? (ice ? [0, 17, 29, 40] : [5, 14, 22, 30]) : [ice ? 20 : 18];
    const targets = food ? drawCells(bounds, frames.length) : [aimPoint(bounds)];
    return frames.flatMap((frame, i) => {
      const [x, y] = targets[i];
      const top = bounds.top - 92;
      const travel = Math.max(8, (y - top) / 19);
      return [
        ...(!food ? [cue(0, 'Target', 'Idle', { x, y, scale: 0.25, ground: true, frames: frame + travel })] : []),
        cue(frame, ice ? 'prj0' : 'Projectile0', 'Idle', {
          x, y: top, toY: y, frames: travel, followRotation: true, scale: 0.64, projectile: true,
        }),
        cue(frame + travel, ice ? 'par0' : 'Particle0', 'Play', { x, y, scale: 0.62, projectile: true }),
      ];
    });
  };
}

function bowlingSlots(used: number): SlotSelection {
  return name => {
    const slot = name.match(/_B([012])_([MH])/);
    if (slot) return (Number(slot[1]) >= used) === (slot[2] === 'M') ? 0 : -1;
  };
}

function bowlingForm(used: number): Form {
  const slots = bowlingSlots(used);
  const clip = 'Shoot' + used;
  const next = used + 1;
  return {
    zh: ['满载', '剩余两颗', '剩余一颗', '装填中'][used], en: ['Loaded', 'Two left', 'One left', 'Reloading'][used], slots,
    actions: {
      Shoot: used === 3 ? null : [{ clip, toFrame: 20 }, { clip, fromFrame: 20, slots: bowlingSlots(next) }],
      Skill: used ? Array.from({ length: used }, (_, i) => ({ clip: 'Load' + i, slots: bowlingSlots(0) })) : null,
    },
    afterAction: { Shoot: used === 3 ? undefined : { index: next }, Skill: { index: 0 }, Food: { index: 0 } },
    effects: { Shoot: ({ right }) => [rollBulb(used, 20, right)] },
  };
}

function bamboo(food: boolean) {
  return ({ right }: PreviewBounds) => {
    const armature = food ? 'PrjFood' : 'Prj';
    const distance = right * 0.87;
    const leg = (returning: boolean) => (frame: number) => {
      const t = Math.min(1, frame / 30);
      const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
      return { x: distance * (returning ? 1 - eased : eased), y: 0, dx: 0, dy: 0 };
    };
    return [cue(8, armature, 'Spawn', { frames: 30, scale: 0.63, trajectory: leg(false) }),
      cue(38, armature, 'Turn', { frames: 30, scale: 0.63, trajectory: leg(true) }),
      cue(68, armature, 'DieL', { frames: 10, scale: 0.63, projectile: true })];
  };
}

function bamboozleShot(food: boolean) {
  return (bounds: PreviewBounds) => {
    const frame = food ? 19 : 18;
    const [x, targetY] = aimPoint(bounds);
    const flight = 45;
    const impact = frame + flight;
    return (food ? [-2, -1, 0, 1, 2] : [0]).flatMap(lane => {
      const y = food ? bounds.top + (bounds.bottom - bounds.top) * (lane + 2.72) / 5 : targetY;
      const target = { x, y, scale: food ? 0.37 : 0.55 };
      return [
        ...(!food ? [cue(0, 'Target', 'Idle', { x, y, scale: 0.25, ground: true, frames: impact })] : []),
        cue(frame, 'Prj', 'Idle', { x: 0, y: -176, toX: x, toY: y, scale: target.scale, frames: flight,
          arc: 91, followRotation: true, projectile: true }),
        cue(impact, 'Par', 'Play', target), cue(impact, 'Shell', 'Spawn0', target),
        cue(impact + 8, 'Shell', 'Idle0', { ...target, frames: 40, projectile: true }),
      ];
    });
  };
}

function bamboozleForm(count: number): Form {
  const shots = (left: number): SlotSelection => name =>
    name.startsWith('PRJ') ? (Number(name.at(-1)) < left ? 0 : -1) : undefined;
  return {
    zh: count + ' 枚竹弹', en: count + (count === 1 ? ' shot' : ' shots'),
    slots: shots(count),
    actions: { Shoot: count ? [{ clip: 'TakeAim', toFrame: 5 }, { clip: 'Steady', seconds: 0.4 },
      { clip: 'Launch', toFrame: 1 }, { clip: 'Launch', fromFrame: 1, slots: shots(count - 1) }] : null,
      Food: { clip: 'Food', slots: shots(5) } },
    afterAction: { Food: { index: 0 }, Shoot: count ? { index: 6 - count } : undefined },
  };
}

function strawberryForm(stage: number): Form {
  const clip = 'Shoot' + stage;
  return {
    zh: ['小型', '中型', '大型'][stage], en: ['Small', 'Medium', 'Large'][stage],
    idle: 'Idle' + stage + '0', randomIdle: ['Idle' + stage + '1', 'Idle' + stage + '2'], enter: 'Grow' + stage,
    actions: { Lob: clip }, afterAction: { Lob: { index: 3, recovery: { seconds: 1.2, index: 1 } }, Food: { index: 0 } },
    effects: { Lob: bounds => lob(11, 79.306, {
      armature: 'Prj' + stage, clip: 'i', impact: 'Par' + stage, frames: 27, arc: 103, followRotation: true, scale: 0.68,
    }, [[bounds.right * 0.79, 0]], 66.538) },
  };
}

function berryCloud(food: boolean) {
  const frame = food ? 25 : 16;
  const targets = food ? [89, -109, 128] : [117];
  const cloud = { scale: 0.76 };
  return [
    cue(frame, 'Cloud', 'Spawn', { ...cloud, toX: targets[0] }),
    ...targets.flatMap((x, i) => {
      const start = frame + 40 + i * 55;
      return [
        cue(start, 'Cloud', 'Attack', { ...cloud, x }),
        ...(i + 1 < targets.length ? [cue(start + 40, 'Cloud', 'Idle1', { ...cloud, x, toX: targets[i + 1], frames: 15 })] : []),
      ];
    }),
    cue(frame + 25 + targets.length * 55, 'Cloud', 'Death', { ...cloud, x: targets.at(-1) }),
  ];
}

function meteors(food: boolean) {
  return (bounds: PreviewBounds) => {
    const frames = food ? [3, 12, 21, 30, 39, 48] : [20, 35];
    const targets = drawCells(bounds, frames.length);
    return frames.flatMap((frame, i) => {
      const [x, y] = targets[i];
      const tile = { x, y, scale: 0.39, ground: true, projectile: true };
      return [
        cue(frame, 'Meteor', 'Idle', {
          x: x - 260, y: y - 300, toX: x, toY: y, frames: 22, followRotation: true, scale: 0.41, projectile: true,
        }),
        cue(frame + 22, 'Meteor', 'Break', { x, y, scale: 0.41, angle: 49, projectile: true }),
        cue(frame + 22, 'BlastParticle', 'Play', { x, y, scale: 0.52, projectile: true }),
        cue(frame + 22, 'Lava', 'Spawn', { ...tile, frames: 56 }), cue(frame + 78, 'Lava', 'Fade', tile),
      ];
    });
  };
}

function nightLeaves(food: boolean, leaves = 3): SlotSelection {
  return name => {
    const slot = name.match(/_PRJ([A012])$/);
    if (slot) return slot[1] === 'A' || Number(slot[1]) < leaves ? Number(food) : -1;
  };
}

function nightForm(powered: boolean, food: boolean): Form {
  const id = Number(powered) + 2 * Number(food);
  return {
    zh: ['普通', '暗影强化', '强化叶片', '暗影强化 · 强化叶片'][id],
    en: ['Normal', 'Shadow-powered', 'Upgraded leaves', 'Shadow-powered · Upgraded leaves'][id],
    powered, slots: nightLeaves(food),
    actions: { Attack: [{ clip: 'Attack', toFrame: 43 }, { clip: 'Attack', fromFrame: 43, slots: nightLeaves(food, 2) }] },
    afterAction: { Food: { index: powered ? 3 : 2 } },
    effects: {
      Attack: ({ right }) => [nightShot(43, food ? 'Prj_F' : 'Prj_S', right)],
      Food: ({ right }) => [29, 69, 109].map(frame => nightShot(frame, 'Prj_F_Mega', right)),
    },
  };
}

function nightShot(frame: number, armature: string, right: number) {
  return cue(frame, armature, 'i', {
    x: -14.446, y: -96.732, toX: right + 100, scale: 0.68, frames: flightFrames(right + 114.446, 8), projectile: true,
  });
}

function snapChew(count: number, foodAppearance = false): ClipStep[] {
  const steps: ClipStep[] = [{ clip: 'DiveStart', toFrame: 30, foodAppearance }, { clip: 'DiveLoop', seconds: 2.5 },
    { clip: 'ChewStart', toFrame: 30 }, 'ChewLoop'];
  if (count === 1) return [...steps, 'ChewEnd'];
  // At judge_left_heads, replay from frame 30 until the last head has been fired.
  steps.push({ clip: 'ChewEnd', toFrame: 45 });
  if (count > 2) steps.push({ clip: 'ChewEnd', fromFrame: 30, toFrame: 45, repeats: count - 2 });
  return [...steps, { clip: 'ChewEnd', fromFrame: 30 }];
}

export function snapConfig(mgp: boolean): PlantAnimationConfig {
  return {
    armature: mgp ? 'SnapMGP' : 'SnapPea', pack: 'snappea', idle: 'Idle',
    randomIdle: ['Rand1', 'Rand1', 'Idle', 'Rand2'], randomRate: 50, costumes: 1,
    actions: { Food: snapChew(mgp ? 16 : 4, mgp), ...water, Attack: snapChew(mgp ? 4 : 1), Shoot: [
      { clip: 'DiveStart', toFrame: 30 }, { clip: 'DiveLoop', seconds: 80 / 30 }, 'DiveEnd',
    ] },
    upgradedActions: mgp ? { Attack: snapChew(5) } : undefined,
    effectPacks: ['bucket', 'pea-projectiles'],
    effects: { Attack: snapPea(false, mgp), Food: snapPea(true, mgp), Shoot: (_, upgraded) => snapVolley(mgp, upgraded) },
  };
}

const wake = { index: 1, recovery: { index: 0, seconds: 2 } };
const burst = [{ clip: 'AttackStart', toFrame: 10 }, { clip: 'AttackLoop', seconds: 58 / 30 }, 'AttackEnd'] as const;
const commando = [{ clip: 'AttackStart', toFrame: 25 }, { clip: 'AttackLoop', seconds: 3 }, 'AttackEnd'] as const;

export const atomForms: Form[] = [
  { zh: '成株', en: 'Mature', enter: 'Spawn', effects: { Attack: seedlings(2), Food: seedlings(2) } },
  { zh: '幼苗', en: 'Seedling', armature: 'Seedling', enter: 'Spawn', idle: 'Idle0',
    actions: { Water: null, Attack: 'Death0', Skill: 'Grow0', Food: 'Grow1' },
    effects: { Attack: seedlings(0) }, afterAction: { Skill: { index: 2 }, Food: { index: 0 } }, recoverAfter: { Food: ['Spawn'] } },
  { zh: '生长期', en: 'Growing', armature: 'Seedling', enter: 'Grow0', idle: 'Idle1',
    actions: { Water: null, Attack: 'Death1', Skill: 'Grow1', Food: 'Grow1' },
    effects: { Attack: seedlings(1) }, afterAction: { Skill: { index: 0 }, Food: { index: 0 } },
    recoverAfter: { Skill: ['Spawn'], Food: ['Spawn'] } },
];

export const rangedForms = {
  bowlingbulb: [0, 1, 2, 3].map(bowlingForm),
  banana: launcherForms,
  missiletoe: launcherForms,
  bamboozle: [5, 4, 3, 2, 1, 0].map(bamboozleForm),
  atombomb_seedling: atomForms,
  strawburst: [
    ...[2, 0, 1].map(strawberryForm),
    { ...resting, idle: 'Idle_Resting', actions: { Lob: null, Water: null }, afterAction: { Food: { index: 0 } } },
  ],
  electricblueberry: [3, 0, 1, 2].map((stage): Form => ({
    zh: ['未充能', '充能一阶段', '充能二阶段', '就绪'][stage],
    en: ['Uncharged', 'First charge', 'Second charge', 'Ready'][stage],
    idle: 'Idle' + stage + '0', randomIdle: [['Idle01'], ['Idle11', 'Idle12', 'Idle13'], ['Idle21', 'Idle22'], ['Idle31', 'Idle32']][stage],
    actions: { Attack: stage === 3 ? 'Attack' : null }, afterAction: { Attack: wake, Food: wake },
  })),
  caulipower: [3, 0, 1, 2].map((stage): Form => ({
    zh: ['未充能', '充能一阶段', '充能二阶段', '就绪'][stage],
    en: ['Uncharged', 'First charge', 'Second charge', 'Ready'][stage],
    idle: 'Idle' + stage, actions: { Shoot: stage === 3 ? 'Attack' : null }, afterAction: { Shoot: wake, Food: { index: 0 } },
  })),
  meteorflower: [
    { ...ready, enter: 'Recover', afterAction: { Attack: wake, Food: wake } },
    { ...resting, idle: 'Idle_Black', actions: { Attack: null }, afterAction: { Food: wake } },
  ],
  nightshade: [nightForm(false, false), nightForm(true, false), nightForm(false, true), nightForm(true, true)],
} satisfies Record<string, Form[]>;

function magicCard(armature: string) {
  return ({ right }: PreviewBounds) => {
    const x = 66.538;
    const toX = right + 40;
    return [cue(13, armature, 'i', {
      x, y: -79.306, scale: 0.5, toX, frames: flightFrames(toX - x, 8), followRotation: true, projectile: true,
    })];
  };
}

export const rangedAnimations = {
  magicshroom: {
    armature: 'MagicShroom', idle: 'Idle', randomIdle: ['Rand1', 'Rand1', 'Idle', 'Idle', 'Rand2'], costumes: 1,
    actions: { Food: 'Food', ...water, Shoot: 'Shoot', Skill: 'Catch' }, foodEndFrame: 42,
    effects: {
      Shoot: magicCard('Prj'),
      Food: ({ right }) => [cue(19, 'FoodHat', 'Play', { x: right * 0.6, y: -48, scale: 0.5, projectile: true })],
    },
    alternateShot: { clip: 'Shoot', chance: 0.2, effects: magicCard('PrjExchange') },
  },
  lightningreedbaby: {
    armature: 'LightningReed', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 3,
    actions: { Food: 'Food', ...water, Attack: 'Attack' },
    effects: { Attack: lightningReedAttack, Food: [
      cue(0, 'Cloud', 'Spawn', { x: 30, scale: 0.72 }),
      cue(15, 'Cloud', 'Idle', { x: 30, toX: 108, scale: 0.72, frames: 50 }),
      cue(65, 'Cloud', 'Fade', { x: 108, scale: 0.72 }),
    ] },
  },
  bowlingbulb: {
    armature: 'BowlingBulb', idle: 'Idle', costumes: 0,
    actions: { Food: [{ clip: 'FoodStart', slots: bowlingSlots(0) }, { clip: 'FoodLoop', repeats: 3, slots: bowlingSlots(0) },
      { clip: 'FoodShoot', toFrame: 56, slots: bowlingSlots(0) }], ...water, Shoot: 'Shoot0' },
    recoverAfter: { Food: ['Load0'] }, effects: { Food: ({ right }) => [37, 57, 77].map(frame => rollBulb(3, frame, right)) },
  },
  banana: {
    armature: 'BananaLauncher', idle: 'Idle', randomIdle, costumes: 1, actions: { Food: 'Food', ...water, Shoot: aim },
    foodEndFrame: 49, effects: { Shoot: launcher(false, false), Food: launcher(false, true) },
  },
  snappea: snapConfig(false),
  missiletoe: {
    armature: 'MissileToe', idle: 'Idle', randomIdle, costumes: 3, actions: { Food: 'Food', ...water, Shoot: aim },
    foodEndFrame: 52, effects: { Shoot: launcher(true, false), Food: launcher(true, true) },
  },
  bambooshoot: {
    armature: 'BambooShoot', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 1, bodyOffset: [3.652, 0],
    actions: { Food: burst, ...water, Attack: burst }, effects: { Attack: bamboo(false), Food: bamboo(true) },
  },
  bamboozle: {
    armature: 'Bamboozle', idle: 'Idle', randomIdle, costumes: 0, actions: { Food: 'Food', ...water, Shoot: aim },
    effects: { Shoot: bamboozleShot(false), Food: bamboozleShot(true) },
  },
  atombomb_seedling: {
    armature: 'AtomicBombegranate', idle: 'Idle', randomIdle: ['Rand0', 'Rand1', 'Rand0'], costumes: 0,
    actions: { Food: 'Death', ...water, Attack: 'Death' },
  },
  strawburst: {
    armature: 'StrawBurst', idle: 'Idle20', randomRate: 50, costumes: 2, actions: { Food: 'Food', ...water, Lob: 'Shoot2' },
    foodEndFrame: 32, effects: { Food: [cue(1, 'ParFood', 'Play', { x: 88, scale: 0.66, projectile: true })] },
  },
  electricblueberry: {
    armature: 'ElectricBlueBerry', idle: 'Idle30', costumes: 2, actions: { Food: 'Food', ...water, Attack: 'Attack' },
    foodEndFrame: 49, effects: { Attack: berryCloud(false), Food: berryCloud(true) },
  },
  caulipower: {
    armature: 'Caulipower', idle: 'Idle3', costumes: 1,
    actions: { Food: [{ clip: 'FoodStart', toFrame: 18 }, 'FoodLoop0', 'FoodLoop1', 'FoodLoop0', 'FoodLoop1', 'FoodLoop0'], ...water, Shoot: 'Attack' },
    effects: { Shoot: ({ right, top }) => [cue(17, 'Prj', 'idle', {
      y: Math.max(top + 60, -90 / battleScale), toX: right + 72, toY: -66, scale: 0.7, followRotation: true,
      frames: flightFrames(right + 72, 8), projectile: true,
    })] },
  },
  meteorflower: {
    armature: 'MeteorFlower', idle: 'Idle', randomIdle: ['Rand1', 'Rand2'], costumes: 0,
    actions: { Food: 'Food', ...water, Attack: ['SummonStart', { clip: 'Summonning', seconds: 0.5 }, 'SummonEnd'] },
    effects: { Attack: meteors(false), Food: meteors(true) },
  },
  peacommando: {
    armature: 'PeaCommando', idle: 'Idle', randomIdle: ['Rand1', 'Rand2', 'Rand3'], costumes: 0,
    actions: { Food: commando, ...water, Shoot: commando }, effectPacks: ['pea-projectiles'],
    effects: { Shoot: troopers(false), Food: troopers(true) },
  },
  nightshade: {
    armature: 'DarkShade', idle: 'Idle', randomIdle, costumes: 1,
    actions: { Food: { clip: 'Food', repeats: 3, slots: nightLeaves(true) }, ...water, Attack: 'Attack' },
  },
} as const satisfies Record<string, PlantAnimationConfig>;
