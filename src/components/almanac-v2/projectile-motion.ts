// Character.onEnable applies the battle scale after loading the prefab.
// Shots use world units per 60 Hz tick; the preview uses plant-local units.
export const battleScale = 0.42;
export function flightFrames(distance: number, speed: number, fps = 30) {
  return distance * battleScale * fps / (60 * speed);
}

// Compress the battlefield to five preview lanes. The side shots lose their
// lateral speed over one lane, then keep their original horizontal speed.
export function laneFlight(localHeight: number, distance: number, sign: number, vx: number, vy: number) {
  const laneHeight = localHeight / 5;
  const gameLaneHeight = 80.77;
  const unitsPerFrame = 2 * vx * laneHeight / gameLaneHeight;
  return { frames: distance / unitsPerFrame, laneFrames: gameLaneHeight / vy, laneOffset: sign * laneHeight };
}

export const citronFoodSpeed = 0.7;
export const citronShootSpeed = 9.5 / 7;
