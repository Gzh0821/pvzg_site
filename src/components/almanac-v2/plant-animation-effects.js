import lightAtlas from './assets/plant-food-light/atlas.json';
import lightSkeleton from './assets/plant-food-light/skeleton.json';

export function createPlantFoodLight(PIXI, factory, stage, image, position, scale) {
  const key = 'plant_food_light';
  const texture = new PIXI.ImageSource({ resource: image });
  factory.parseDragonBonesData(lightSkeleton, key);
  factory.parseTextureAtlasData(lightAtlas, texture, key);
  const rig = factory.buildArmature(key, key, '', key);
  rig.display.position.copyFrom(position);
  rig.display.scale.set(scale);
  rig.display.visible = false;
  stage.addChildAt(rig.display, 0);

  function play(clip) {
    rig.animation.reset();
    const playback = rig.animation.animationConfig;
    playback.animation = clip;
    playback.actionEnabled = false;
    playback.playTimes = clip === 'Idle' ? 0 : 1;
    playback.fadeInTime = 0;
    rig.animation.playConfig(playback);
    rig.advanceTime(0);
  }

  return {
    start() { rig.display.visible = true; play('Start'); },
    end() { if (rig.display.visible) play('End'); },
    clear() { rig.display.visible = false; },
    advance(dt) {
      if (!rig.display.visible) return;
      rig.advanceTime(dt);
      if (!rig.animation.isCompleted) return;
      if (rig.animation.lastAnimationName === 'Start') play('Idle');
      else rig.display.visible = false;
    },
    destroy() {
      stage.removeChild(rig.display);
      rig.dispose();
      texture.destroy();
    },
  };
}

// Each cue uses its own clock so nested rigs start at the scheduled frame.
export function createPlantEffects({ PIXI, dragonBones, factory, screen, code, getPlant, tracks = {}, applyCostume, getBackground }) {
  const plant = getPlant();
  const layer = new PIXI.Container();
  layer.position.copyFrom(plant.display.position);
  layer.scale.copyFrom(plant.display.scale);
  plant.display.parent.addChild(layer);
  let groundLayer;
  let blueFire;
  function getGroundLayer() {
    if (!groundLayer) {
      groundLayer = new PIXI.Container();
      groundLayer.position.copyFrom(layer.position);
      groundLayer.scale.copyFrom(layer.scale);
      layer.parent.addChildAt(groundLayer, 0);
    }
    return groundLayer;
  }
  const fps = plant.armatureData.frameRate;
  const active = [];
  let pending = [];
  let time = 0;

  function dispose(rig, mask) {
    if (mask) {
      rig.display.mask = null;
      mask.destroy();
    }
    rig.display.removeFromParent();
    rig.dispose();
  }

  function clear() {
    for (const { rig, mask } of active) dispose(rig, mask);
    active.length = 0;
    pending = [];
    getPlant().display.visible = true;
    time = 0;
  }

  function advance(dt) {
    if (!active.length && !pending.length) return;
    const plant = getPlant();
    const previous = time;
    time += dt;
    while (pending.length) {
      const next = pending[0];
      if (next.onClip) {
        if (plant.animation.lastAnimationName !== next.onClip) break;
        next.frame += (time - plant.animation.lastAnimationState.currentTime) * fps;
        delete next.onClip;
      }
      if (next.frame / fps > time + 1e-8) break;
      const cue = pending.shift();
      const rig = factory.buildArmature(cue.armature, cue.pack ?? code);
      const clock = new dragonBones.WorldClock();
      clock.add(rig);
      const state = rig.animation.play(cue.clip, cue.frames ? 0 : 1);
      if (cue.blueFire) {
        // The blue ground-fire prefab uses the yellow atlas with HighRed = 1.
        if (!blueFire) {
          blueFire = new PIXI.ColorMatrixFilter();
          blueFire.matrix = [0, 0.5, 0.5, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0];
        }
        rig.display.filters = [blueFire];
      }
      if (cue.armature === plant.name || cue.inheritCostume) applyCostume(rig);
      if (cue.slotDisplay) rig.getSlot(cue.slotDisplay.name).displayIndex = cue.slotDisplay.index;
      if (cue.hiddenSlotSuffixes) {
        for (const slot of rig.getSlots()) {
          if (cue.hiddenSlotSuffixes.some(suffix => slot.name.endsWith(suffix))) slot.visible = false;
        }
      }
      rig.display.scale.set(cue.scaleX ?? cue.scale, cue.scaleY ?? cue.scale);
      rig.display.angle = typeof cue.angle === 'number' ? cue.angle : 0;
      const parent = cue.ground ? getGroundLayer() : layer;
      parent.addChild(rig.display);
      let mask;
      if (cue.clipWidth !== undefined) {
        const bounds = rig.armatureData.aabb;
        mask = new PIXI.Graphics().rect(0, bounds.y, cue.clipWidth, bounds.height).fill(0xffffff);
        mask.scale.copyFrom(rig.display.scale);
        mask.angle = rig.display.angle;
        parent.addChild(mask);
        rig.display.mask = mask;
      }
      const socket = cue.bone ? plant.getBone(cue.bone).globalTransformMatrix : null;
      active.push({ cue, rig, clock, mask, x: socket?.tx ?? 0, y: socket?.ty ?? 0, duration: cue.frames ? cue.frames / fps : state.totalTime });
    }
    for (let i = active.length - 1; i >= 0; i--) {
      const { cue, rig, clock, mask, x, y, duration } = active[i];
      const start = cue.frame / fps;
      const age = Math.max(0, time - start);
      if (age + 1e-8 >= duration) {
        dispose(rig, mask);
        active.splice(i, 1);
        continue;
      }
      clock.advanceTime(Math.max(0, time - Math.max(previous, start)));
      const elapsed = age / duration;
      let progress = elapsed;
      if (cue.holdFrames) {
        progress = Math.max(0, (age * fps - cue.holdFrames) / (cue.frames - cue.holdFrames));
      } else if (cue.turnFrames) {
        const leg = 2 * Math.min(elapsed, 1 - elapsed);
        const ramp = Math.min(1, 2 * cue.turnFrames / cue.frames);
        // Constant velocity until the return tween, then linear deceleration to rest.
        progress = leg <= 1 - ramp ? leg : 1 - ramp / 2 - (1 - leg) ** 2 / (2 * ramp);
        progress /= 1 - ramp / 2;
      } else if (cue.speedRetention) {
        progress = (1 - cue.speedRetention ** (60 * age)) / (1 - cue.speedRetention ** (60 * duration));
      }
      const dx = (cue.toX ?? cue.x) - cue.x;
      const dy = (cue.toY ?? cue.y) - cue.y;
      const arc = cue.arc ?? 0;
      let offsetY = dy * progress - 4 * arc * progress * (1 - progress);
      let tangentY = dy - 4 * arc * (1 - 2 * progress);
      if (cue.laneFrames) {
        const t = Math.min(1, age * fps / cue.laneFrames);
        offsetY = dy * t * (2 - t);
        tangentY = dy * 2 * (1 - t) * cue.frames / cue.laneFrames;
      }
      const path = cue.trajectory?.(age * fps);
      const tangentX = path?.dx ?? dx;
      tangentY = path?.dy ?? tangentY;
      rig.display.position.set(x + cue.x + (path?.x ?? dx * progress), y + cue.y + (path?.y ?? offsetY));
      if (cue.followRotation && (tangentX || tangentY)) {
        const facing = tangentX < 0 ? -1 : 1;
        rig.display.scale.x = facing * cue.scale;
        rig.display.angle = Math.atan2(facing * tangentY, Math.abs(tangentX)) * 180 / Math.PI;
      }
      if (cue.background) rig.display.visible = getBackground() === cue.background;
      if (typeof cue.angle === 'function') rig.display.angle = cue.angle(time);
      if (mask) mask.position.copyFrom(rig.display.position);
    }
    plant.display.visible = !active.some(({ cue }) => cue.hidePlant);
  }

  function play(action, formTracks, foodUpgraded) {
    clear();
    const track = formTracks?.[action] ?? tracks[action] ?? [];
    const { x: rightEdge, y: bottom } = layer.toLocal({ x: screen.width, y: screen.height });
    let cues = track;
    if (typeof track === 'function') {
      const { x: left, y: top } = layer.toLocal({ x: 0, y: 0 });
      cues = track({ left, right: rightEdge, top, bottom }, foodUpgraded, getBackground());
    }
    const resolveX = x => typeof x === 'object' ? x.rightEdgeFraction * rightEdge : x;
    pending = cues.map(cue => ({ ...cue, x: resolveX(cue.x), toX: resolveX(cue.toX) }))
      .sort((a, b) => a.frame - b.frame);
    advance(0);
  }

  function updateCostume() {
    for (const { rig, cue } of active) {
      if (cue.armature === getPlant().name || cue.inheritCostume) applyCostume(rig);
    }
  }

  return {
    play, advance, clear, updateCostume,
    destroy() {
      clear();
      blueFire?.destroy();
    },
    emit(cue) {
      pending.unshift({ ...cue, frame: time * fps, projectile: true });
      advance(0);
    },
    get holdsAction() {
      return pending.some(cue => !cue.projectile) || active.some(({ cue }) => !cue.projectile);
    },
  };
}
