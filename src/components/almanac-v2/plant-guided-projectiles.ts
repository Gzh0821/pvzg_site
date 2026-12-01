import type { EffectCue, PreviewBounds } from './plant-effect-cues';

function starVolley(bounds: PreviewBounds, food: boolean): EffectCue[] {
  const laneHeight = (bounds.bottom - bounds.top) / 5;
  const unit = laneHeight / 80.77;
  // In world units x(t) = -8t + (8/36)t². Reverse at tick 18,
  // cross the launch point at tick 36, then keep accelerating right.
  const end = (bounds.right + 72) / unit;
  const frames = (18 + Math.sqrt(18 ** 2 + 36 * end / 8)) / 2;
  const noteLanes: Record<number, number> = { 10: 4, 20: 4, 30: 0, 40: 0, 50: -1, 60: -1, 70: 0,
    90: 1, 100: 1, 110: 2, 120: 2, 130: 3, 140: 3, 150: 4 };
  // Food emits five ordinary stars on every beat, plus a pitched star on each note.
  return (food ? Array.from({ length: 33 }, (_, i) => (i + 1) * 5) : [23]).flatMap(frame => {
    const note = food ? noteLanes[frame] : undefined;
    return [0, 1, 2, 3, 4, ...(note === undefined ? [] : [note])].map((lane, i) => ({
      frame, armature: i === 5 ? 'ProjectileFood' : 'Projectile0', clip: 'Idle', x: 0, y: -30 * unit,
      scale: 1, projectile: true, frames, followRotation: true,
      trajectory(age: number) {
        const t = age * 2;
        const q = Math.min(1, t / 36);
        const dy = (lane - 2) * laneHeight;
        return { x: unit * (-8 * t + 8 * t * t / 36), y: dy * q * (2 - q),
          dx: unit * (-8 + 16 * t / 36), dy: dy * (1 - q) / 18 };
      },
    }));
  });
}

export const shootingStarEffects = {
  Shoot: (bounds: PreviewBounds) => starVolley(bounds, false),
  Food: (bounds: PreviewBounds) => starVolley(bounds, true),
};

function thistles(bounds: PreviewBounds, food: boolean): EffectCue[] {
  const x = -0.794, y = -66.062;
  const lane = (bounds.bottom - bounds.top) / 5;
  const scale = food ? Math.min(1, lane / 114) : 1;
  const targetX = bounds.right * 0.72 - x, targetY = -lane * 0.72;
  // Keep the target outside the turning circle even on narrow previews.
  const distance = Math.hypot(targetX, targetY);
  const speed = Math.max(0.1, Math.min(8 * lane / 80.77, distance / 16));
  const maxTurn = 4 * Math.PI / 60;
  // Cocos schedule(callback, 1/20, 20, .01) runs once after the
  // delay and twenty more times, closing the ring in the starting direction.
  return Array.from({ length: food ? 21 : 1 }, (_, i) => {
    let angle = -i * 2 * Math.PI / 20;
    const frame = food ? 16.3 + i * 1.5 : 12;
    const points = [{ x: 0, y: 0 }];
    let px = 0, py = 0;
    // One complete turn plus a straight run bounds the sampled flight.
    const maxTicks = 30 + Math.ceil(distance / speed) * 2;
    while (points.length < maxTicks && Math.hypot(targetX - px, targetY - py) > speed) {
      const diff = Math.atan2(targetY - py, targetX - px) - angle;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      angle += Math.max(-maxTurn, Math.min(maxTurn, turn));
      px += speed * Math.cos(angle);
      py += speed * Math.sin(angle);
      points.push({ x: px, y: py });
    }
    points.push({ x: targetX, y: targetY });
    const frames = (points.length - 1) / 2;
    const shot: EffectCue = { frame, armature: food ? 'prj_pf' : 'prj0', clip: 'Idle', x, y, scale,
      frames, projectile: true, followRotation: true, trajectory(age) {
        const tick = Math.min(age * 2, points.length - 1);
        const j = Math.min(Math.floor(tick), points.length - 2);
        const dx = points[j + 1].x - points[j].x, dy = points[j + 1].y - points[j].y;
        return { x: points[j].x + dx * (tick - j), y: points[j].y + dy * (tick - j), dx, dy };
      } };
    return [shot, { frame: frame + frames, armature: food ? 'par_pf' : 'par0', clip: 'Play',
      x: x + targetX, y: y + targetY, scale, projectile: true }];
  }).flat();
}

export const thistleEffects = {
  Shoot: (bounds: PreviewBounds) => thistles(bounds, false),
  Food: (bounds: PreviewBounds) => thistles(bounds, true),
};
