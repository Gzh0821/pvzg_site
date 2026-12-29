import type { AnimatedPlant } from './plant-animations';
import type { Form } from './plant-forms';
import { mirrorProjectile, mirrorShot } from './plant-cannon-projectiles';
import { peanutShots } from './plant-pea-projectiles';

export type DamagePose = Partial<Form> & {
  layer: 'body' | 'armor' | 'shield' | 'jelly';
  stage: number;
  count: number;
};

const bodyStages: Partial<Record<AnimatedPlant, number>> = {
  wallnut: 4, primalwallnut: 4, explodeonut: 4, tallnut: 3, pumpkin: 3,
  peanut: 4, endurian: 4, redstinger: 4, mirrornut: 4, murkadamia: 2,
};

// Stages start at zero (intact). Armor covers an intact body. Murkadamia's
// regenerating jelly can also cover a cracked body or a Plant Food shield.
export function damagePose(code: AnimatedPlant, form: Form | undefined, upgraded: boolean,
  stage = 0, jelly = -1): DamagePose | undefined {
  const count = bodyStages[code];
  if (!count || (code === 'redstinger' && form?.idle !== 'Idle_Hide_0')) return;
  const pose: DamagePose = { ...form, layer: upgraded ? 'armor' : 'body', stage, count: upgraded ? 3 : count };
  const hurt = upgraded ? 0 : stage;
  if (hurt) pose.actions = { ...pose.actions, Water: null };

  if (code === 'murkadamia') {
    pose.jelly = jelly >= 0;
    pose.slots = { JELLY: jelly, JELLY_back: jelly, SHIELD: upgraded ? stage : -1 };
    if (hurt) {
      pose.idle = 'Idle10';
      pose.randomIdle = ['Idle11', 'Idle12'];
    }
    if (upgraded) pose.layer = 'shield';
    if (pose.jelly) {
      pose.layer = 'jelly';
      pose.stage = jelly;
      pose.count = 3;
      pose.actions = { ...pose.actions, Block: 'Damage' + hurt };
    }
    return pose;
  }

  if (code === 'endurian') {
    // Each shell owns a different set of spikes, each with just one display.
    pose.slots = name => {
      if (/ARMOR[012]$/.test(name)) return upgraded && name.endsWith(String(stage)) ? 0 : -1;
    };
    if (upgraded && !stage) pose.actions = { Water: null };
    if (hurt) {
      pose.idle = 'Idle' + stage + '0';
      pose.actions = { Water: null, Attack: [
        'AttackStart' + stage, { clip: 'AttackLoop' + stage, repeats: 3 }, 'AttackEnd' + stage,
      ] };
    }
    return pose;
  }

  if (upgraded) {
    pose.slots = { ARMOR: stage };
    return pose;
  }
  if (code === 'mirrornut') pose.slots = { CHG_0: -1 };
  if (!hurt) return pose;
  switch (code) {
    case 'wallnut':
    case 'primalwallnut':
    case 'pumpkin':
      pose.idle = 'Idle' + (stage + 1);
      break;
    case 'tallnut':
      pose.idle = 'Idle' + stage;
      break;
    case 'explodeonut':
      pose.idle = stage === 1 ? 'Rand21' : 'Idle' + (stage + 1);
      pose.randomIdle = stage === 1 ? ['Rand22'] : stage === 2 ? ['Rand31'] : [];
      break;
    case 'redstinger':
      pose.idle = 'Idle_Hide_' + stage;
      break;
    case 'peanut':
      pose.idle = 'Idle' + stage;
      pose.randomIdle = stage === 1 ? ['Rand10', 'Rand11'] : ['Rand' + stage + '0'];
      pose.actions = { Water: null, Shoot: stage === 1 ? ['Shoot10', 'Shoot11'] : 'Shoot' + stage + '0' };
      pose.effects = { Shoot: peanutShots(stage) };
      break;
    case 'mirrornut':
      pose.idle = 'Idle' + stage + '0';
      pose.randomIdle = ['Idle' + stage + '1', 'Idle' + stage + '2'];
      pose.actions = { Water: null, Shoot: mirrorShot(stage) };
      pose.effects = { Shoot: mirrorProjectile(stage) };
      break;
  }
  return pose;
}
