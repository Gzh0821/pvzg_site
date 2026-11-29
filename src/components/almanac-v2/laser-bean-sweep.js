import { battleScale } from './projectile-motion';

const surfaceSlots = ['foodHit_FS', 'foodHitFront_FS', 'foodBeam_FS', 'foodBeamFront_FS'];
const tileWidth = 68 / battleScale;
const bodyOffset = 3.652;

// LaserBean.specialPlantUpdateForce reads the animated foodHit socket and
// emits one particle per crossed tile. A preview background has one terrain.
export function createLaserBeanSweep(plant, screen, effects, getBackground) {
  let previousColumn = 0;
  return function advanceSweep() {
    const sweeping = plant.animation.lastAnimationName === 'Food';
    const background = getBackground();
    const surface = sweeping && background === 'water' ? 'Water' : sweeping && background === 'sky' ? 'Sky' : 'Floor';
    for (const name of surfaceSlots) {
      const child = plant.getSlot(name).childArmature;
      if (child && child.animation.lastAnimationName !== surface) child.animation.play(surface, 0);
    }
    if (!sweeping) {
      previousColumn = 0;
      return;
    }
    const hitX = plant.getBone('foodHit').globalTransformMatrix.tx + bodyOffset;
    const column = Math.floor(Math.abs(hitX) / tileWidth);
    if (column === previousColumn) return;
    const right = plant.display.toLocal({ x: screen.width, y: 0 }).x;
    for (let col = previousColumn + 1; col <= column; col++) {
      const x = col * tileWidth - bodyOffset;
      if (x > right + tileWidth || surface === 'Sky') break;
      if (surface === 'Water') {
        effects.emit({ pack: 'water-splash', armature: 'splash', clip: Math.random() < 0.5 ? 'Play' : 'Play2',
          x, y: 0, scale: 0.3 / battleScale });
      } else {
        effects.emit({ armature: 'dirt', clip: 'Play', x, y: 0, scale: 0.6 / battleScale });
      }
    }
    previousColumn = column;
  };
}
