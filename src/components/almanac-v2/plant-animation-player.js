import lightTextureUrl from './assets/plant-food-light/texture.png';
import { createPlantEffects, createPlantFoodLight } from './plant-animation-effects';
import { createLaserBeanSweep } from './laser-bean-sweep';
import { createSnowPeaIce, loadSnowPeaIce } from './plant-snow-pea-ice';
import { formActions, plantForms } from './plant-forms';
import { plantAnimations } from './plant-animations';
import { damagePose } from './plant-damage';

// Almanac.prefab uses a 555 × 470 backdrop. plantDisplayer is 133.578 units
// below its center at 3× scale. These plant DIS prefabs have a 0.5× root.
const gameFrame = { width: 555, height: 470, originY: -133.578, displayScale: 3, prefabScale: 0.5 };

const assetRoot = '/assets/almanac-animation';

async function readAsset(url, signal, format) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response[format]();
}

async function readImage(url, signal) {
  const png = await readAsset(url, signal, 'blob');
  const image = new Image();
  const objectUrl = URL.createObjectURL(png);
  try {
    image.src = objectUrl;
    await image.decode();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  return image;
}

export async function mountPlantAnimation(host, code, displayOffset, signal, onAction, onForm, onFoodUpgrade, getBackground) {
  const config = plantAnimations[code];
  const forms = plantForms(code);
  const alternate = config.alternateShot;
  let nextAlternate = false;
  const packs = new Set(config.effectPacks);
  for (const entry of forms) if (entry.pack) packs.add(entry.pack);
  for (const tracks of [config.effects, { Shoot: alternate?.effects ?? [] }, ...forms.map(form => form.effects)]) {
    for (const cues of Object.values(tracks ?? {})) {
      if (typeof cues === 'function') continue;
      for (const cue of cues) if (cue.pack) packs.add(cue.pack);
    }
  }
  function loadRigAssets(name) {
    const folder = `${assetRoot}/${name}`;
    return Promise.all([
      readAsset(`${folder}/skeleton.json`, signal, 'json'),
      readAsset(`${folder}/atlas.json`, signal, 'json'),
      readImage(`${folder}/texture.png`, signal),
    ]);
  }
  const [{ PIXI, dragonBones }, plantAssets, effectAssets, lightImage, iceImages] = await Promise.all([
    import('./vendor/pixi-8.9.2-dragonbones-5.7.mjs'),
    loadRigAssets(config.pack ?? code),
    Promise.all([...packs].map(async name => [name, await loadRigAssets(name)])),
    readImage(lightTextureUrl, signal),
    (code === 'snowpea' || config.pack === 'snowpea') && loadSnowPeaIce(readImage, signal),
  ]);
  signal.throwIfAborted();

  const foodSlots = new Map();
  const app = new PIXI.Application();
  const textures = [];
  const clock = new dragonBones.WorldClock();
  const probeClock = new dragonBones.WorldClock();
  let factory, armature, probe, observer, resizeObserver;
  let frame;
  let formIndex = 0;
  let form = forms[0];
  let actions = formActions(config, form);
  let jellySpikes, ambient;
  const shields = [];
  let shieldPending = false;
  let damageStage = 0;
  let jellyStage = -1;
  let growth;
  let hasFoodAppearance = false;
  let recovery;
  let costume = -1;
  let action = config.idle;
  let pendingClips = [];
  let secondsLeft = null;
  let effects;
  const foodEffects = [];
  let foodLightActive = false;

  function destroy() {
    observer?.disconnect();
    resizeObserver?.disconnect();
    effects?.destroy();
    for (const effect of foodEffects) effect.destroy();
    for (const shield of shields) shield.dispose();
    jellySpikes?.dispose();
    ambient?.dispose();
    probe?.dispose();
    armature?.dispose();
    factory?.clear(true);
    if (factory) dragonBones.PixiFactory.advanceTime(0);
    if (app.renderer) app.destroy(true, { children: true });
    for (const texture of textures) texture.destroy();
  }

  function applyCostume(rig) {
    for (const slot of rig.getSlots()) {
      if (slot.name.includes('COS')) {
        slot.displayIndex = rig === probe || (costume >= 0 && slot.name.includes(`COS${costume}`)) ? 0 : -1;
      }
    }
    rig.advanceTime(0);
  }

  // Growth can replace the whole armature (Seedling), or its atlas (Tile Turnip).
  function bodyFor(rig, poseForm, timeline) {
    const name = poseForm?.armature ?? config.armature;
    const pack = poseForm?.pack ?? code;
    if (rig && rig.armatureData === factory.getDragonBonesData(pack).getArmature(name)) return rig;
    const next = factory.buildArmature(name, pack);
    timeline.add(next);
    if (rig) {
      const display = rig.display;
      next.display.position.copyFrom(display.position);
      next.display.scale.copyFrom(display.scale);
      if (display.parent) display.parent.addChildAt(next.display, display.parent.getChildIndex(display));
      display.removeFromParent();
      timeline.remove(rig);
      rig.dispose();
    }
    return next;
  }

  function randomClips(poseForm) {
    return poseForm?.randomIdle ?? (poseForm?.idle ? undefined : config.randomIdle);
  }

  function startClip(rig, step, poseForm = form, upgraded = hasFoodAppearance, idleVariant) {
    const clip = typeof step === 'string' ? step : step?.clip ?? idleVariant ?? poseForm?.idle ?? config.idle;
    const size = step?.scale ?? poseForm?.scale ?? 1;
    const target = gameFrame.displayScale * gameFrame.prefabScale * size;
    if (rig === armature && target > rig.display.scale.x) {
      // Sun-shroom grows from its current size to the next stage over one second.
      if (growth?.target !== target) growth = { target, rate: target - rig.display.scale.x };
    } else {
      rig.display.scale.set(target);
      if (rig === armature) growth = undefined;
    }
    rig.animation.reset();
    const playback = rig.animation.animationConfig;
    playback.animation = clip;
    playback.playTimes = !step ? (randomClips(poseForm)?.length ? 1 : 0) : step.seconds ? 0 : step.repeats ?? 1;
    if (step?.fromFrame !== undefined || step?.toFrame !== undefined) {
      const fps = rig.armatureData.frameRate;
      playback.position = (step.fromFrame ?? 0) / fps;
      const end = step.toFrame === undefined ? rig.animation.animations[clip].duration : step.toFrame / fps;
      playback.duration = end - playback.position;
    }
    if (rig === armature && step?.speed) playback.timeScale = step.speed;
    playback.fadeInTime = 0;
    const state = rig.animation.playConfig(playback);
    for (const [name, index] of foodSlots) {
      const slot = rig.getSlot(name);
      slot.displayIndex = (upgraded || step?.foodAppearance) ? index : slot.slotData.displayIndex;
    }
    applyCostume(rig);
    if (poseForm || step?.slots) {
      for (const slot of rig.getSlots()) {
        if (poseForm?.powered !== undefined && slot.name.includes('_DARK')) {
          const index = Number(poseForm.powered);
          // Cocos hides a missing display. The web runtime clamps to the last texture.
          slot.displayIndex = index < slot.displayFrameCount ? index : -1;
        }
        if (poseForm?.heads && /_(HEAD|UH)[0-4]$/.test(slot.name)) {
          const visible = Number(slot.name.at(-1)) < poseForm.heads;
          slot.displayIndex = visible ? Number(slot.name.includes('_UH') && upgraded) : -1;
        }
        const slots = step?.slots ?? poseForm?.slots;
        const index = typeof slots === 'function' ? slots(slot.name) : slots?.[slot.name];
        if (index !== undefined) slot.displayIndex = index < slot.displayFrameCount ? index : -1;
      }
      rig.advanceTime(0);
    }
    if (step?.child) rig.getSlot(step.child.slot).childArmature.animation.play(step.child.clip, 1);
    return state;
  }

  function measureFrame() {
    // Measure in card coordinates once. All outfits, forms and actions share this camera.
    const bodyBounds = new PIXI.Bounds();
    const effectBounds = new PIXI.Bounds();
    const pose = new PIXI.Bounds();
    const idlePose = new PIXI.Bounds();
    let poseWidth = 0, poseHeight = 0;
    const extras = [];

    let parts;
    const visible = slot => slot.displayIndex >= 0 && slot.display?.visible && slot.display.alpha > 0;
    function recordPose(isRest) {
      pose.clear();
      extras.length = 0;
      for (const { slot, body, rect } of parts) {
        if (!visible(slot)) continue;
        slot.display.getBounds(false, rect);
        if (body) pose.addBounds(rect);
        else extras.push(rect);
      }
      // An instant plant can vanish entirely. Hidden blast slots can extend
      // far beyond the card, so never frame them as a replacement body.
      if (!pose.isValid) return;
      if (config.framing === 'flight') {
        if (isRest) idlePose.addBounds(pose);
        poseWidth = Math.max(poseWidth, pose.width);
        poseHeight = Math.max(poseHeight, pose.height);
      }
      bodyBounds.addBounds(pose);
      effectBounds.addBounds(pose);
      for (const rect of extras) {
        if (rect.minX <= pose.maxX && rect.maxX >= pose.minX &&
            rect.minY <= pose.maxY && rect.maxY >= pose.minY) effectBounds.addBounds(rect);
      }
    }

    function measureForm(poseForm, upgraded) {
      probe = bodyFor(probe, poseForm, probeClock);
      startClip(probe, undefined, poseForm, upgraded);
      parts = probe.getSlots().map(slot => {
        const body = !slot.name.includes('COS') && !config.effectSlots?.includes(slot.name) &&
          (config.bodySlots?.includes(slot.name) || foodSlots.has(slot.name) || visible(slot));
        return { slot, body, rect: new PIXI.Bounds() };
      });
      const steps = Object.values(formActions(config, poseForm)).filter(Boolean).flat();
      if (upgraded && config.upgradedActions) steps.push(...Object.values(config.upgradedActions).flat());
      steps.push(...(randomClips(poseForm) ?? []));
      steps.push(...Object.values({ ...config.recoverAfter, ...poseForm?.recoverAfter }).flat());
      if (alternate && formActions(config, poseForm).Shoot) steps.push(alternate.clip);
      if (poseForm?.enter) steps.push(poseForm.enter);
      for (const step of new Set([undefined, ...steps])) {
        const state = startClip(probe, step, poseForm, upgraded);
        const duration = Math.min(state.totalTime, step?.seconds ?? Infinity);
        const count = Math.ceil(duration * probe.armatureData.frameRate);
        const isRest = !step && poseForm === forms[0] && !upgraded;
        recordPose(isRest);
        // Include both sides of display switches and the interpolation between keys.
        const dt = duration / count;
        const epsilon = 1e-6;
        const deltas = [epsilon, dt / 2 - epsilon, dt / 2 - epsilon, epsilon];
        for (let i = 0; i < count; i++) {
          for (const delta of deltas) {
            probeClock.advanceTime(delta);
            recordPose(isRest);
          }
        }
      }
    }
    for (const base of forms.length ? forms : [undefined]) {
      for (const upgraded of foodSlots.size ? [false, true] : [false]) {
        const first = damagePose(code, base, upgraded);
        measureForm(first ?? base, upgraded);
        for (let stage = 1; stage < (first?.count ?? 0); stage++) {
          measureForm(damagePose(code, base, upgraded, stage), upgraded);
        }
        if (base?.jelly) measureForm(damagePose(code, base, upgraded, 0, 0), upgraded);
      }
    }
    return { bodyBounds, effectBounds,
      center: config.framing === 'flight' ? { idlePose, poseWidth, poseHeight } : undefined };
  }

  function layout() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    if (app.screen.width !== w || app.screen.height !== h) app.renderer.resize(w, h);
    const { bodyBounds, effectBounds, center } = frame ??= measureFrame();
    const margin = 6;
    const scale = Math.min(w / gameFrame.width, h / gameFrame.height,
      w / ((center?.poseWidth ?? bodyBounds.width) + 2 * margin),
      h / ((center?.poseHeight ?? bodyBounds.height) + 2 * margin));
    let x, y;
    if (center) {
      const { idlePose } = center;
      x = (w - (idlePose.minX + idlePose.maxX) * scale) / 2;
      y = (h - (idlePose.minY + idlePose.maxY) * scale) / 2;
    } else {
      // Use spare space for effects without letting a large blast shrink the plant.
      const bounds = (effectBounds.width + 2 * margin) * scale <= w &&
        (effectBounds.height + 2 * margin) * scale <= h ? effectBounds : bodyBounds;
      const offset = (size, nativeSize, min, max) => Math.max((margin - min) * scale,
        Math.min((size - nativeSize * scale) / 2, size - (max + margin) * scale));
      x = offset(w, gameFrame.width, bounds.minX, bounds.maxX);
      y = offset(h, gameFrame.height, bounds.minY, bounds.maxY) - h * (config.previewLift ?? 0);
    }
    app.stage.scale.set(scale);
    app.stage.position.set(x, y);
  }

  function setCostume(index) {
    costume = index;
    applyCostume(armature);
    effects?.updateCostume();
  }

  function updatePose() {
    const base = forms[formIndex];
    const hadJelly = form?.jelly;
    const damage = damagePose(code, base, hasFoodAppearance, damageStage, jellyStage);
    form = damage ?? base;
    actions = formActions(config, form);
    onForm(formIndex, damage);
    if (jellySpikes && form.jelly !== hadJelly) {
      jellySpikes.display.visible = true;
      jellySpikes.animation.play(form.jelly ? 'Spawn' : 'Death', 1);
    }
  }

  function nextDamage() {
    if (jellyStage >= 0) {
      jellyStage = jellyStage === 2 ? -1 : jellyStage + 1;
    } else {
      damageStage = (damageStage + 1) % form.count;
      if (!damageStage && forms[formIndex]?.jelly) jellyStage = 0;
    }
    updatePose();
    play(config.idle);
  }

  function selectForm(index) {
    recovery = undefined;
    formIndex = index;
    if (!jellySpikes) damageStage = 0;
    // Shadow power starts with 60% jelly and preserves the layer below it.
    jellyStage = forms[index].jelly ? 1 : -1;
    updatePose();
    armature = bodyFor(armature, form, clock);
    if (jellySpikes) onFoodUpgrade(hasFoodAppearance);
  }

  function setForm(index) {
    shieldPending = false;
    foodLightActive = false;
    for (const effect of foodEffects) effect.clear();
    selectForm(index);
    action = 'Form';
    onAction(action);
    pendingClips = form.enter ? [form.enter] : [];
    playNextClip();
    effects?.play('Form', form.effects, hasFoodAppearance);
  }

  function endFoodLight() {
    if (!foodLightActive) return;
    for (const effect of foodEffects) effect.end();
    foodLightActive = false;
  }

  function playNextClip() {
    let step = pendingClips.shift();
    const result = !step ? form?.afterAction?.[action] : undefined;
    if (!step && action === 'Food') endFoodLight();
    const recoveryClips = form?.recoverAfter?.[action] ?? config.recoverAfter?.[action];
    if (!step && recoveryClips) {
      pendingClips = [...recoveryClips];
      step = pendingClips.shift();
      action = 'Recover';
      onAction(action);
    }
    if (result) {
      selectForm(result.index);
      if (result.recovery) recovery = { ...result.recovery };
    }
    if (step?.foodAppearance && (!hasFoodAppearance || damageStage)) {
      hasFoodAppearance = true;
      damageStage = 0;
      if (form?.layer) updatePose();
      onFoodUpgrade(true);
    }
    if (!step) {
      action = config.idle;
      onAction(action);
    }
    secondsLeft = step?.seconds ?? null;
    startClip(armature, step);
  }

  // Only the shields on the displayed row fit the almanac card. Keep them
  // alive across actions and forms until the player restores the plant.
  function updateFoodShields() {
    const setup = config.foodShield;
    const state = armature.animation.lastAnimationState;
    if (shieldPending && state.currentTime * armature.armatureData.frameRate >= setup.frame - 1e-6) {
      if (!shields.length) {
        for (const x of setup.positions) {
          const shield = factory.buildArmature('Shield', code);
          const size = setup.scale * armature.display.scale.x;
          shield.display.position.set(armature.display.x + x * armature.display.scale.x, armature.display.y);
          // Allied shields mirror the source rig. Moonflower turns its left shield back.
          shield.display.scale.set(x < 0 ? size : -size, size);
          app.stage.addChild(shield.display);
          clock.add(shield);
          shields.push(shield);
        }
      }
      for (const shield of shields) {
        shield.display.visible = true;
        shield.animation.play('Spawn', 1);
      }
      hasFoodAppearance = true;
      shieldPending = false;
      onFoodUpgrade(true);
    }
    for (const shield of shields) {
      if (shield.display.visible && shield.animation.isCompleted) shield.animation.play('Idle', 0);
    }
  }

  function resetFoodUpgrade() {
    for (const shield of shields) shield.display.visible = false;
    hasFoodAppearance = false;
    damageStage = 0;
    jellyStage = forms[formIndex]?.jelly ? 1 : -1;
    updatePose();
    onFoodUpgrade(false);
    play(config.idle);
  }

  function play(name) {
    shieldPending = Boolean(config.foodShield && name === 'Food');
    foodLightActive = name === 'Food';
    if (foodLightActive) {
      if (form?.layer) {
        // The body heals immediately. Existing armor refills at its equip frame.
        if (!hasFoodAppearance) damageStage = 0;
        jellyStage = forms[formIndex]?.jelly ? 0 : -1;
        updatePose();
        if (form.jelly) onFoodUpgrade(true);
      }
      recovery = undefined;
      for (const effect of foodEffects) effect.start();
    } else {
      for (const effect of foodEffects) effect.clear();
    }
    if (form?.jelly && name === 'Block') jellySpikes.animation.play('Attack', 1);
    let clips = (hasFoodAppearance && config.upgradedActions?.[name]) || actions[name];
    let tracks = form?.effects;
    if (name === 'Shoot' && clips && alternate) {
      const useAlternate = alternate.chance === undefined ? nextAlternate : Math.random() < alternate.chance;
      if (alternate.chance === undefined) nextAlternate = !nextAlternate;
      if (useAlternate) {
        clips = alternate.clip;
        tracks = { Shoot: alternate.effects };
      }
    }
    action = name;
    pendingClips = Array.isArray(clips) ? [...clips] : clips ? [clips] : [];
    if (clips) onAction(name);
    playNextClip();
    effects?.play(name, tracks, hasFoodAppearance);
  }

  try {
    await app.init({
      width: gameFrame.width, height: gameFrame.height, resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl', backgroundAlpha: 0, antialias: true, autoStart: false,
    });
    signal.throwIfAborted();
    factory = new dragonBones.PixiFactory(undefined, false);
    // The preview sequences the plant's clips itself. Retain slot-level play
    // actions, which start nested animations such as Bonk Choy's punches.
    function registerRig(name, [skeleton, atlas, image]) {
      for (const body of skeleton.armature) {
        if (body.name !== config.armature && !forms.some(entry => entry.armature === body.name)) continue;
        for (const clip of body.animation) {
          for (const frame of clip.frame ?? []) delete frame.action;
        }
      }
      const texture = new PIXI.ImageSource({ resource: image });
      textures.push(texture);
      factory.parseDragonBonesData(skeleton, name);
      factory.parseTextureAtlasData(atlas, texture, name);
    }
    registerRig(code, plantAssets);
    for (const [name, assets] of effectAssets) registerRig(name, assets);
    // Use the rig's own atlas. An override would also bind textures to same-named child armatures.
    armature = bodyFor(null, form, clock);
    if (config.foodSlots) {
      for (const { name } of armature.getSlots()) {
        const index = typeof config.foodSlots === 'function' ? config.foodSlots(name) : config.foodSlots[name];
        if (index !== undefined) foodSlots.set(name, index);
      }
    }
    const display = armature.display;
    const { width, height, originY, displayScale, prefabScale } = gameFrame;
    const { x, y } = displayOffset ?? { x: 0, y: 0 };
    display.scale.set(displayScale * prefabScale);
    // Cocos positions increase upward, Pixi screen coordinates downward.
    const [bodyX, bodyY] = config.bodyOffset ?? [0, 0];
    display.position.set(
      width / 2 + (x + bodyX * prefabScale) * displayScale,
      height / 2 - originY - (y + bodyY * prefabScale) * displayScale,
    );
    probe = bodyFor(null, form, probeClock);
    probe.display.scale.copyFrom(display.scale);
    probe.display.position.copyFrom(display.position);
    // foodLightPAR is a 0.7× prefab placed at the plant's tile, behind its body.
    foodEffects.push(createPlantFoodLight(PIXI, factory, app.stage, lightImage, display.position, displayScale * 0.7));
    if (iceImages) foodEffects.push(createSnowPeaIce(PIXI, app.stage, display, iceImages));
    if (config.ambient) {
      const { armature, clip, y, scale } = config.ambient;
      ambient = factory.buildArmature(armature, code);
      clock.add(ambient);
      ambient.display.position.set(display.x, display.y + y * display.scale.y);
      ambient.display.scale.set(display.scale.x * scale);
      ambient.animation.play(clip, 0);
      app.stage.addChildAt(ambient.display, 0);
    }
    if (forms.some(entry => entry.jelly)) {
      jellySpikes = factory.buildArmature('_spikes', code, '', code);
      clock.add(jellySpikes);
      jellySpikes.display.position.copyFrom(display.position);
      jellySpikes.display.scale.copyFrom(display.scale);
      jellySpikes.animation.play('Idle', 0);
      jellySpikes.display.visible = false;
      app.stage.addChild(jellySpikes.display);
    }
    app.stage.addChild(display);
    if (config.effects || forms.some(entry => entry.effects)) {
      effects = createPlantEffects({ PIXI, dragonBones, factory, screen: app.screen, code, getPlant: () => armature, tracks: config.effects, applyCostume, getBackground });
    }
    const advanceSweep = code === 'laser_bean' ? createLaserBeanSweep(armature, app.screen, effects, getBackground) : null;
    host.appendChild(app.canvas);
    layout();
    updatePose();
    play(config.idle);
    app.ticker.add(ticker => {
      const dt = Math.min(ticker.deltaMS / 1000, 0.1);
      if (growth) {
        const display = armature.display;
        const size = Math.min(growth.target, display.scale.x + growth.rate * dt);
        display.scale.set(size);
        if (size === growth.target) growth = undefined;
      }
      // Drain DragonBones' shared event and disposal queues. Each card advances
      // its own armatures on the local clock, including nested slot animations.
      dragonBones.PixiFactory.advanceTime(0);
      clock.advanceTime(dt);
      if (jellySpikes?.display.visible && jellySpikes.animation.isCompleted) {
        jellySpikes.display.visible = form.jelly;
        if (form.jelly) jellySpikes.animation.play('Idle', 0);
      }
      for (const effect of foodEffects) effect.advance(dt);
      if (foodLightActive && config.foodEndFrame !== undefined &&
          armature.animation.lastAnimationState.currentTime * armature.armatureData.frameRate >= config.foodEndFrame - 1e-6) {
        endFoodLight();
      }
      if (config.foodShield) updateFoodShields();
      if (recovery) {
        recovery.seconds -= dt;
        if (recovery.seconds <= 0) {
          setForm(recovery.index);
          return;
        }
      }
      effects?.advance(dt);
      advanceSweep?.();
      if (action === config.idle) {
        const variants = randomClips(form);
        if (variants?.length && armature.animation.isCompleted) {
          // AnimationController.playIdle rounds both the rate draw and the choice.
          const variant = Math.random() < (config.randomRate ?? 100) / 200
            ? variants[Math.round(Math.random() * (variants.length - 1))] : undefined;
          startClip(armature, undefined, form, hasFoodAppearance, variant);
        }
        return;
      }
      if (secondsLeft !== null) secondsLeft = Math.max(0, secondsLeft - dt);
      const done = secondsLeft === null ? armature.animation.isCompleted : secondsLeft === 0;
      if (done && (pendingClips.length || !effects?.holdsAction)) playNextClip();
    });
    observer = new IntersectionObserver(([entry]) => {
      if (signal.aborted) return;
      if (entry.isIntersecting) app.start();
      else app.stop();
    });
    observer.observe(host);
    resizeObserver = new ResizeObserver(layout);
    resizeObserver.observe(host);
    app.render();
    signal.addEventListener('abort', destroy, { once: true });
    return { play, setCostume, setForm, nextDamage, resetFoodUpgrade };
  } catch (error) {
    destroy();
    throw error;
  }
}
