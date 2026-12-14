import { cue, type EffectCue, type PreviewBounds } from './plant-effect-cues';
import { battleScale, flightFrames } from './projectile-motion';

// Pea Commando releases its upper head first. Each trooper fires twice,
// on frame 8 and again after the frame-10 repeat, then returns to its socket.
export function troopers(food: boolean) {
  return ({ left, right, top }: PreviewBounds) => {
    const effects: EffectCue[] = [];
    const sockets = [[-28.24, -89.94], [2.66, -64.66], [46.62, -42.25]];
    const count = food ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const socket = Math.floor(i * 3 / count);
      const [x, y] = sockets[socket];
      const frame = 16 + socket * 2;
      const width = Math.min(right, -left) * 0.72;
      const tx = food ? (i % 3 - 1) * width : (i - 1) * width;
      const ty = Math.max(top + 44, food && i > 2 ? -118 : -206 + Math.abs(tx) * 0.22);
      const scale = food ? 0.43 : 0.57;
      const hovering = { x: tx, y: ty, scale };
      effects.push(
        cue(frame, 'Head', 'Idle', { x, y, toX: tx, toY: ty, arc: 46, scale, frames: 39 }),
        cue(frame + 39, 'Head', 'Shoot', { ...hovering, frames: 10 }),
        cue(frame + 49, 'Head', 'Shoot', hovering),
        cue(frame + 64, 'Head', 'Idle', { ...hovering, toX: x, toY: y, arc: 28, frames: 30 }),
      );
      for (const at of [frame + 47, frame + 57]) {
        const dx = Math.min(right - tx - 18, 123);
        const dy = -ty - 27;
        if (food) {
          effects.push(cue(at, 'Ray', 'Play', {
            ...hovering, scaleX: Math.hypot(dx, dy) / 520, scaleY: 0.48, angle: Math.atan2(dy, dx) * 180 / Math.PI,
          }));
        } else {
          effects.push(cue(at, 'pea0', 'Idle', {
            pack: 'pea-projectiles', x: tx + 33, y: ty, toX: tx + dx, toY: ty + dy,
            frames: Math.max(6, flightFrames(Math.hypot(dx, dy), 4)), scale: 0.52, projectile: true,
          }));
        }
      }
    }
    return effects;
  };
}

export function snapPea(food: boolean, mgp = false) {
  return ({ left, right, top, bottom }: PreviewBounds, upgraded: boolean) => {
    const effects: EffectCue[] = [];
    const count = mgp ? (food ? 16 : upgraded ? 5 : 4) : food ? 4 : 1;
    const slotDisplay = mgp ? { name: 'gunTube_UG', index: Number(upgraded) } : undefined;
    // Keep the bites above the action buttons and leave room for the buried
    // parent between the two halves of the last row.
    const center = (left + right) / 2;
    const width = right - left, height = bottom - top;
    const scale = count === 16 ? 0.2 : count === 1 ? 0.65 : 0.36;
    for (let i = 0; i < count; i++) {
      let x = 110, y = top + height * 0.74;
      if (count === 16) {
        const column = i % 4 - 1.5, row = Math.floor(i / 4);
        x = center + width * (column * 0.18 + (row === 3 ? Math.sign(column) * 0.1 : 0));
        y = top + height * (0.21 + row * 0.185);
      } else if (count > 1) {
        const column = i - (count - 1) / 2;
        const outside = i === 0 || i === count - 1;
        x = center + width * (outside ? Math.sign(column) * 0.34 : column * 0.24);
        if (!outside) y = top + height * 0.44;
      }
      effects.push(cue(40, mgp ? 'ChildMGP' : 'Child', 'Play1', { x, y, scale, slotDisplay }));
    }
    // The chew end shoots the swallowed head from the plant's PeaSpawnPoint.
    // More than one captured head repeats the end of the chew cycle.
    for (let i = 0; i < count; i++) {
      const frame = 105 + 30 + 75 + 41 + 15 * i;
      const distance = right + 100 - 100.54;
      effects.push(cue(frame, 'head', 'idle', {
        pack: 'bucket', x: 100.54, y: -125.3, toX: right + 100, frames: flightFrames(distance, mgp ? 13.6 : 8), scale: 0.6,
        angle: time => (time - frame / 30) * 400, projectile: true,
      }));
    }
    return effects;
  };
}

export function snapVolley(mgp: boolean, upgraded = false) {
  const slotDisplay = mgp ? { name: 'gunTube_UG', index: Number(upgraded) } : undefined;
  const effects = [cue(40, mgp ? 'ChildMGP' : 'Child', 'Play0', { x: 49, scale: 0.7, slotDisplay })];
  for (const frame of [33, 40, 48]) {
    for (let i = 0; i < (mgp ? upgraded ? 5 : 4 : 1); i++) {
      effects.push(cue(40 + frame + i * 1.5, 'pea0', 'Idle', {
        pack: 'pea-projectiles', x: 72, y: -112, toX: 320, frames: flightFrames(248, 6), scale: 0.68, projectile: true,
      }));
    }
  }
  return effects;
}

export function seedlings(stage: number) {
  const frame = stage === 2 ? 60 : 25;
  const effects = [cue(frame, 'Explode' + stage, 'Play', { scale: [0.85, 0.72, 0.56][stage], hidePlant: true })];
  const targets = stage === 2 ? [-113, 113] : stage === 1 ? [110] : [];
  for (const x of targets) {
    effects.push(
      cue(frame, 'Prj', 'Idle', { y: -50, toX: x, toY: 0, frames: 30, arc: 125, scale: 0.63, followRotation: true, hidePlant: true }),
      cue(frame + 30, 'Par', 'Play', { x, scale: 0.6, hidePlant: true }),
      cue(frame + 30, 'Seedling', 'Spawn', { x, scale: 0.7, hidePlant: true }),
      cue(frame + 55, 'Seedling', 'Idle0', { x, scale: 0.7, frames: 35, hidePlant: true }),
    );
  }
  return effects;
}

export function rollBulb(index: number, frame: number, right: number) {
  const x = [20, -20, 0, 0][index] / battleScale;
  return cue(frame, index === 3 ? 'PrjFood' : 'Prj' + index, 'Idle', {
    x, y: -20 / battleScale, toX: right + 100, scale: 0.8, frames: flightFrames(right + 100 - x, 6), projectile: true,
  });
}
