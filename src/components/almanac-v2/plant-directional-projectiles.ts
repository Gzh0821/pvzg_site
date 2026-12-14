import { cue, type LocalEffectCue, type PreviewBounds } from './plant-effect-cues';
import { battleScale, flightFrames } from './projectile-motion';

// A turn inside the card leaves the spinning boomerang visible on both legs.
// The normal throw meets Catch on frame 40. Food throws have independent speeds.
function boomerangs(bounds: PreviewBounds, food: boolean): LocalEffectCue[] {
  const x = (food ? 0 : 26.89) - 3.652;
  const y = -71.718;
  const right = (bounds.right - x) * 0.78;
  const endpoints = [{ dx: right, dy: 0, speed: 8 }];
  if (food) endpoints.push(
    { dx: (bounds.left - x) * 0.78, dy: 0, speed: 8 },
    { dx: 0, dy: (bounds.top - y) * 0.78, speed: 5 },
    { dx: 0, dy: (bounds.bottom - y) * 0.78, speed: 5 },
  );

  return Array.from({ length: food ? 16 : 1 }, (_, i) => endpoints.map(({ dx, dy, speed }) => ({
    frame: food ? (0.01 + i * 2 / 16) * 30 : 15,
    armature: 'Projectile0', clip: 'Idle', x, y, toX: x + dx, toY: y + dy,
    scale: 1, projectile: true, turnFrames: 9,
    frames: food ? flightFrames(2 * Math.hypot(dx, dy), speed * (0.8 + Math.random() * 0.4)) + 9 : 25,
  }))).flat();
}

export const bloomerangEffects = {
  Shoot: (bounds: PreviewBounds) => boomerangs(bounds, false),
  Food: (bounds: PreviewBounds) => boomerangs(bounds, true),
};

// StarFruit uses the lawn tile aspect ratio to aim its two forward diagonals.
const diagonal = 80.77 / (1.732 * 68);
const starDirections = [[-1, 0], [0, -1], [0, 1], [1, -diagonal], [1, diagonal]] as const;
function flyingShot(bounds: PreviewBounds, frame: number, armature: string, x: number, y: number,
  dx: number, dy: number, speed: number, margin: number): LocalEffectCue {
  const tx = dx === 0 ? Infinity : ((dx < 0 ? bounds.left - margin : bounds.right + margin) - x) / dx;
  const ty = dy === 0 ? Infinity : ((dy < 0 ? bounds.top - margin : bounds.bottom + margin) - y) / dy;
  const length = Math.min(tx, ty);
  return { frame, armature, clip: 'Idle', scale: 1, projectile: true, x, y,
    toX: x + dx * length, toY: y + dy * length, frames: flightFrames(Math.hypot(dx, dy) * length, speed) };
}

function stars(bounds: PreviewBounds, food: boolean): LocalEffectCue[] {
  return Array.from({ length: food ? 30 : 1 }, (_, i) => starDirections.map(([dx, dy]) => {
    const y = -59.512 + (food ? (30 * Math.random() - 15) / battleScale : 0);
    const speed = 11 + (food ? 3 * Math.random() - 1.5 : 0);
    return flyingShot(bounds, food ? 15.5 + i * 2 : 20, food ? 'ProjectileFood' : 'Projectile0',
      -10.556, y, dx, dy, speed, 71);
  })).flat();
}

export const starfruitEffects = {
  Shoot: (bounds: PreviewBounds) => stars(bounds, false),
  Food: (bounds: PreviewBounds) => stars(bounds, true),
};

function pinkStar(bounds: PreviewBounds, frame: number, degrees: number, food: boolean) {
  const angle = degrees * Math.PI / 180;
  return flyingShot(bounds, frame, food ? 'ProjectileFood' : 'Projectile0', 0, -59.512,
    Math.cos(angle), -Math.sin(angle), 11, 72);
}

const starAxes = [0, 72, 144, 216, 288];
export const pinkStarEffects = {
  Shoot: (bounds: PreviewBounds) => starAxes.map(axis => pinkStar(bounds, 20, axis + 180, false)),
  Food: (bounds: PreviewBounds) => Array.from({ length: 20 }, (_, i) => {
    // foodStart at frame 15. The first 60 Hz tween tick spends charge 19.
    const frame = 15 + 0.5 + i * 3;
    const offset = 3 * (19 - i);
    // Each axis emits its negative/positive pair in that order, even when
    // both angles coincide on the final volley. Each star then flies straight.
    return starAxes.flatMap(axis => [
      pinkStar(bounds, frame, axis - offset, true), pinkStar(bounds, frame, axis + offset, true),
    ]);
  }).flat(),
};
export const pinkForwardStars = (bounds: PreviewBounds) => starAxes.map(axis => pinkStar(bounds, 20, axis, false));

function rotoVolley(bounds: PreviewBounds, frame: number, food: boolean) {
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([column, lane]) => {
    const spread = food ? 1.5 - 3 * Math.random() : 0;
    const dx = 68 * column + 2 * spread;
    const dy = 80.77 * lane;
    const shot = flyingShot(bounds, frame, food ? 'prjFood' : 'prj0', -0.242, -78.092,
      dx, dy, 8 + spread, food ? 60 : 180);
    return { ...shot, scaleX: column, angle: Math.atan2(column * dy, Math.abs(dx)) * 180 / Math.PI };
  });
}

export const rotoEffects = {
  Shoot: (bounds: PreviewBounds) => [9, 12, 15].flatMap(frame => rotoVolley(bounds, frame, false)),
  Food: (bounds: PreviewBounds) => Array.from({ length: 60 }, (_, i) => rotoVolley(bounds, 30.5 + i, true)).flat(),
};

export function grapes({ left, right, top, bottom }: PreviewBounds) {
  const shots = [cue(20, 'Explosion', 'Play', { scale: 0.62, hidePlant: true })];
  // GrapeShot.shoot visits the eight neighbours. The horizontal direction
  // takes precedence when choosing the projectile's diagonal rolling clip.
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      const clip = dx < 0 ? 'WalkL' : dx > 0 ? 'WalkR' : dy < 0 ? 'WalkU' : 'WalkD';
      const distance = Math.max(-left, right, -top, bottom) + 84;
      shots.push(cue(20, 'Projectile', clip, {
        y: -50, toX: dx * distance, toY: -50 + dy * distance * 1.15, scale: 0.65, frames: distance / 18, projectile: true,
      }));
    }
  }
  return shots;
}
