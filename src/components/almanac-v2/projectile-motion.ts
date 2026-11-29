// Character.onEnable applies the battle scale after loading the prefab.
// Shots use world units per 60 Hz tick; the preview uses plant-local units.
export const battleScale = 0.42;
export function flightFrames(distance: number, speed: number, fps = 30) {
  return distance * battleScale * fps / (60 * speed);
}

export const citronFoodSpeed = 0.7;
export const citronShootSpeed = 9.5 / 7;
