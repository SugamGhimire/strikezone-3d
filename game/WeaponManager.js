'use client';
import * as THREE from 'three';
import { WEAPONS_CONFIG, SKINS_CONFIG } from './config.js';

export function buildWeaponViewModel(weaponId, skinId, shaderManager) {
  const cfg = WEAPONS_CONFIG[weaponId] || WEAPONS_CONFIG.assault;
  const skin = SKINS_CONFIG[skinId] || SKINS_CONFIG.default;
  const g = new THREE.Group();

  let primaryMat;
  if (skin.animated && shaderManager) {
    primaryMat = shaderManager.createAnimatedSkinMaterial();
  } else {
    let map = null;
    if (skin.pattern === 'camo') {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = `#${skin.primary.toString(16).padStart(6, '0')}`;
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 45; i++) {
        ctx.fillStyle = i % 2 === 0
          ? `#${skin.secondary.toString(16).padStart(6, '0')}`
          : `#${skin.accent.toString(16).padStart(6, '0')}`;
        ctx.beginPath();
        ctx.ellipse(Math.random() * 128, Math.random() * 128, 8 + Math.random() * 16, 5 + Math.random() * 12, Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
    }
    primaryMat = new THREE.MeshStandardMaterial({
      color: map ? 0xffffff : skin.primary,
      map,
      metalness: skin.metalness,
      roughness: skin.roughness,
    });
  }

  const darkMat = new THREE.MeshStandardMaterial({ color: skin.secondary, metalness: 0.6, roughness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: skin.accent, metalness: 0.75, roughness: 0.28 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const reticleMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // Tactical Gloved Arms
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.34), sleeveMat);
  rightArm.position.set(0.06, -0.15, 0.25);
  rightArm.rotation.set(0.2, -0.15, 0);
  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.11), gloveMat);
  rightGlove.position.set(0.015, -0.09, 0.07);
  g.add(rightArm, rightGlove);

  if (weaponId !== 'knife' && weaponId !== 'pistol') {
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.36), sleeveMat);
    leftArm.position.set(-0.1, -0.14, 0.05);
    leftArm.rotation.set(0.18, 0.38, 0);
    const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 0.11), gloveMat);
    leftGlove.position.set(-0.01, -0.06, -0.16);
    g.add(leftArm, leftGlove);
  }

  if (weaponId === 'knife') {
    const knifeGroup = new THREE.Group();
    knifeGroup.position.set(0.02, -0.02, -0.08);
    knifeGroup.rotation.set(-0.28, 0.35, 0.22);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 12), darkMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, -0.02, 0.04);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.072, 0.018), accentMat);
    guard.position.set(0, 0.0, -0.045);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 8, 16), accentMat);
    ring.position.set(0, -0.02, 0.13);

    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.2,
    });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.052, 0.26), bladeMat);
    blade.position.set(0, 0.014, -0.18);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 4), bladeMat);
    tip.rotation.x = -Math.PI / 2;
    tip.rotation.z = Math.PI / 4;
    tip.scale.set(0.35, 1, 1);
    tip.position.set(0, 0.014, -0.34);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.25), accentMat);
    edge.position.set(0, -0.012, -0.18);

    knifeGroup.add(handle, guard, ring, blade, tip, edge);
    g.add(knifeGroup);
    g.userData.muzzlePos = new THREE.Vector3(0, 0.02, -0.32);
    return g;
  }

  if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.25), primaryMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, 0.23), darkMat);
    frame.position.set(0, -0.035, 0.01);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.07), darkMat);
    grip.position.set(0, -0.095, 0.07);
    grip.rotation.x = 0.22;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.06, 10), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.005, -0.14);
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.015), darkMat);
    rearSight.position.set(0, 0.034, 0.1);
    const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.01, 0.006), reticleMat);
    frontDot.position.set(0, 0.034, -0.11);
    g.add(slide, frame, grip, barrel, rearSight, frontDot);
    g.userData.muzzlePos = new THREE.Vector3(0, 0.01, -0.19);
    g.userData.adsPos = new THREE.Vector3(0, -0.06, -0.44);
    g.userData.sights = [rearSight, frontDot];
    return g;
  }

  // Long guns (Assault, AK47, SMG, Shotgun, Sniper)
  const recLen = weaponId === 'sniper' ? 0.5 : weaponId === 'smg' ? 0.32 : 0.42;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.085, recLen), primaryMat);
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, recLen * 0.72), darkMat);
  handguard.position.set(0, 0.008, -recLen * 0.78);

  const barrelLen = weaponId === 'sniper' ? 0.62 : weaponId === 'shotgun' ? 0.5 : weaponId === 'smg' ? 0.22 : 0.38;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, barrelLen, 12), darkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.016, -recLen * 0.5 - barrelLen * 0.55);

  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.06, 10), accentMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.016, -recLen * 0.5 - barrelLen - 0.01);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.22), darkMat);
  stock.position.set(0, -0.015, recLen * 0.5 + 0.1);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.06), darkMat);
  grip.position.set(0, -0.09, 0.08);
  grip.rotation.x = 0.24;

  g.add(receiver, handguard, barrel, muzzle, stock, grip);

  // Magazine
  if (weaponId === 'ak47') {
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.065), accentMat);
    mag.position.set(0, -0.12, -0.08);
    mag.rotation.x = 0.35;
    g.add(mag);
  } else if (weaponId !== 'shotgun') {
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.062), darkMat);
    mag.position.set(0, -0.11, -0.06);
    mag.rotation.x = 0.16;
    g.add(mag);
  }

  // Sights / Optics — tagged so they can be hidden during ADS for a clean view
  const sights = [];
  if (cfg.sightType === 'scope') {
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.3, 14), darkMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.082, -0.04);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 14), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.082, 0.11);
    sights.push(scopeTube, lens);
    g.add(scopeTube, lens);
  } else if (cfg.sightType === 'holo' || cfg.sightType === 'reddot' || cfg.sightType === 'iron') {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.042, 0.07), darkMat);
    housing.position.set(0, 0.065, -0.02);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), reticleMat);
    dot.position.set(0, 0.068, -0.02);
    sights.push(housing, dot);
    g.add(housing, dot);
  }
  g.userData.sights = sights;

  g.userData.muzzlePos = new THREE.Vector3(0, 0.016, -recLen * 0.5 - barrelLen - 0.05);
  g.userData.adsPos = new THREE.Vector3(0, -0.085, -0.44);
  return g;
}

export class WeaponManager {
  constructor(scene, camera, audio, shaderManager) {
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;
    this.shaders = shaderManager;

    this.viewGroup = new THREE.Group();
    this.camera.add(this.viewGroup);

    this.currentSlot = 1;
    this.previousSlot = 1;
    this.skinId = 'default';

    this.slots = {
      1: { id: 'assault', mag: 30, reserve: 150, modeIndex: 0, mesh: null },
      2: { id: 'pistol', mag: 15, reserve: 90, modeIndex: 0, mesh: null },
      3: { id: 'knife', mag: 0, reserve: 0, modeIndex: 0, mesh: null },
    };

    this.isAiming = false;
    this.isFiring = false;
    this.triggerReleased = true;
    this.cooldown = 0;
    this.burstRemaining = 0;
    this.burstTimer = 0;

    this.reloading = false;
    this.reloadTimer = 0;

    this.switching = false;
    this.switchTimer = 0;
    this.pendingSlot = 1;

    this.inspectTimer = 0;
    this.knifeAnimTimer = 0;
    this.knifeHeavy = false;

    this.kickZ = 0;
    this.kickRotX = 0;
    this.swayTime = 0;

    this.muzzleFlash = this._createMuzzleFlash();
    this.viewGroup.add(this.muzzleFlash);
    this.muzzleFlashTimer = 0;

    // Object-pooled tracers & particles (zero per-shot allocations)
    this.tracerPool = [];
    this.particlePool = [];
    this._partGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    this._sparkMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this._bloodMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

    for (let i = 0; i < 24; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const mat = new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.8 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.scene.add(line);
      this.tracerPool.push({ line, active: false, life: 0 });
    }

    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(this._partGeo, this._sparkMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({ mesh, active: false, life: 0, vel: new THREE.Vector3() });
    }

    this.raycaster = new THREE.Raycaster();
    this.rebuildAllMeshes();
  }

  _createMuzzleFlash() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 });
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), mat);
    c1.rotation.x = Math.PI / 2;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), mat);
    c2.rotation.z = Math.PI / 2;
    const light = new THREE.PointLight(0xfbbf24, 3.5, 7);
    g.add(c1, c2, light);
    g.visible = false;
    return g;
  }

  rebuildAllMeshes() {
    for (const slotNum of [1, 2, 3]) {
      const s = this.slots[slotNum];
      if (s.mesh) this.viewGroup.remove(s.mesh);
      s.mesh = buildWeaponViewModel(s.id, this.skinId, this.shaders);
      s.mesh.visible = slotNum === this.currentSlot;
      this.viewGroup.add(s.mesh);
    }
  }

  setSkin(skinId) {
    this.skinId = skinId;
    this.rebuildAllMeshes();
  }

  resetLoadout(primaryId = 'assault') {
    const pCfg = WEAPONS_CONFIG[primaryId] || WEAPONS_CONFIG.assault;
    const secCfg = WEAPONS_CONFIG.pistol;

    this.slots[1].id = pCfg.id;
    this.slots[1].mag = pCfg.magSize;
    this.slots[1].reserve = pCfg.reserveSize;
    this.slots[1].modeIndex = 0;

    this.slots[2].id = secCfg.id;
    this.slots[2].mag = secCfg.magSize;
    this.slots[2].reserve = secCfg.reserveSize;
    this.slots[2].modeIndex = 0;

    this.slots[3].id = 'knife';

    this.currentSlot = 1;
    this.previousSlot = 1;
    this.reloading = false;
    this.switching = false;
    this.inspectTimer = 0;
    this.cooldown = 0;
    this.rebuildAllMeshes();
  }

  replacePrimaryWeapon(newWeaponId) {
    const cfg = WEAPONS_CONFIG[newWeaponId];
    if (!cfg) return null;
    const targetSlot = cfg.category === 'secondary' ? 2 : 1;
    const oldId = this.slots[targetSlot].id;

    this.slots[targetSlot].id = cfg.id;
    this.slots[targetSlot].mag = cfg.magSize;
    this.slots[targetSlot].reserve = cfg.reserveSize;
    this.slots[targetSlot].modeIndex = 0;

    this.reloading = false;
    this.currentSlot = targetSlot;
    this.rebuildAllMeshes();
    this.audio.playPickup();
    return oldId;
  }

  // Armory equip: instantly replace the weapon in its proper slot (1=primary, 2=secondary, 3=melee)
  equipWeapon(weaponId) {
    const cfg = WEAPONS_CONFIG[weaponId];
    if (!cfg) return false;
    const target = cfg.category === 'secondary' ? 2 : cfg.category === 'melee' ? 3 : 1;
    const s = this.slots[target];
    if (s.id === cfg.id) return true;
    s.id = cfg.id;
    s.mag = cfg.magSize;
    s.reserve = cfg.reserveSize;
    s.modeIndex = 0;
    if (s.mesh) {
      this.viewGroup.remove(s.mesh);
      s.mesh.traverse((o) => { o.geometry?.dispose?.(); });
    }
    this.currentSlot = target;
    this.previousSlot = target;
    s.mesh = buildWeaponViewModel(cfg.id, this.skinId, this.shaders);
    s.mesh.visible = true;
    this.viewGroup.add(s.mesh);
    this.reloading = false;
    this.reloadTimer = 0;
    this.cooldown = 0;
    this.inspectTimer = 0;
    this.switching = false;
    this.switchTimer = 0;
    this.isAiming = false;
    this.audio.playArmoryEquip?.();
    return true;
  }

  addAmmo() {
    for (const slotNum of [1, 2]) {
      const s = this.slots[slotNum];
      const cfg = WEAPONS_CONFIG[s.id];
      s.reserve = Math.min(cfg.reserveSize * 2, s.reserve + cfg.magSize * 2);
    }
    this.audio.playPickup();
  }

  switchSlot(slotNum) {
    if (![1, 2, 3].includes(slotNum)) return;
    if (slotNum === this.currentSlot && !this.switching) return;
    if (this.reloading) {
      this.reloading = false;
      this.reloadTimer = 0;
    }
    this.previousSlot = this.currentSlot;
    this.pendingSlot = slotNum;
    this.switching = true;
    this.switchTimer = 0.24;
    this.isAiming = false;
    this.inspectTimer = 0;
    this.audio.playWeaponSwitch();
  }

  cycleSlot(dir) {
    let next = this.currentSlot + (dir > 0 ? 1 : -1);
    if (next > 3) next = 1;
    if (next < 1) next = 3;
    this.switchSlot(next);
  }

  getCurrentSlot() {
    return this.slots[this.currentSlot];
  }

  getCurrentConfig() {
    return WEAPONS_CONFIG[this.slots[this.currentSlot].id];
  }

  getFireMode() {
    const s = this.getCurrentSlot();
    const cfg = WEAPONS_CONFIG[s.id];
    return cfg.modes[s.modeIndex] || 'AUTO';
  }

  cycleFireMode() {
    const s = this.getCurrentSlot();
    const cfg = WEAPONS_CONFIG[s.id];
    if (cfg.modes.length > 1) {
      s.modeIndex = (s.modeIndex + 1) % cfg.modes.length;
      this.audio.playMenuClick();
    }
  }

  startInspect() {
    if (this.reloading || this.switching) return;
    this.inspectTimer = 1.6;
    this.isAiming = false;
    this.audio.playInspect?.();
  }

  startReload() {
    const s = this.getCurrentSlot();
    const cfg = WEAPONS_CONFIG[s.id];
    if (this.reloading || this.switching || cfg.category === 'melee') return;
    if (s.mag >= cfg.magSize || s.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = cfg.reloadTime;
    this.isAiming = false;
    this.inspectTimer = 0;
    this.audio.playReload(s.id);
  }

  setTrigger(down) {
    this.isFiring = down;
    if (!down) this.triggerReleased = true;
  }

  triggerKnifeAttack(heavy, player, arena, bots, onHitCallback) {
    if (this.currentSlot !== 3 || this.cooldown > 0 || this.switching) return;
    const cfg = WEAPONS_CONFIG.knife;
    this.knifeHeavy = heavy;
    this.knifeAnimTimer = heavy ? 0.42 : 0.26;
    this.cooldown = heavy ? 0.65 : 0.4;
    this.inspectTimer = 0;
    this.audio.playKnifeSwing(heavy);

    // Melee raycast
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.raycaster.set(this.camera.position, dir);
    this.raycaster.far = cfg.range;

    const targets = [];
    for (const b of bots) {
      if (b.alive && b.team !== player.team) {
        targets.push(b.headMesh, b.torsoMesh);
      }
    }
    const envHits = this.raycaster.intersectObjects(arena.obstacleMeshes, false);
    const envDist = envHits.length > 0 ? envHits[0].distance : cfg.range;
    const hits = this.raycaster.intersectObjects(targets, false);

    if (hits.length > 0 && hits[0].distance <= envDist) {
      const hit = hits[0];
      const bot = hit.object.userData.enemy;
      const isHead = hit.object.userData.isHead === true;
      const baseDmg = heavy ? cfg.heavyDamage : cfg.damage;
      const dmg = Math.round(baseDmg * (isHead ? cfg.headshotMult : 1.0));
      this._spawnParticles(hit.point, 0xdc2626, 8);
      this.audio.playKnifeHit();
      onHitCallback({ hitBot: bot, damage: dmg, isHeadshot: isHead, weaponId: 'knife' });
    } else if (envHits.length > 0) {
      this._spawnParticles(envHits[0].point, 0xfacc15, 4);
      this.audio.playImpact(envHits[0].distance, null, envHits[0].object.userData?.surface);
    }
  }

  update(dt, player, mapManager, bots, baseFov, onHitCallback) {
    const s = this.getCurrentSlot();
    const cfg = WEAPONS_CONFIG[s.id];

    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    // Switching animation
    if (this.switching) {
      this.switchTimer -= dt;
      if (this.switchTimer <= 0.12 && this.currentSlot !== this.pendingSlot) {
        this.slots[this.currentSlot].mesh.visible = false;
        this.currentSlot = this.pendingSlot;
        this.slots[this.currentSlot].mesh.visible = true;
      }
      if (this.switchTimer <= 0) {
        this.switching = false;
      }
    }

    // Reload
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const needed = cfg.magSize - s.mag;
        const take = Math.min(needed, s.reserve);
        s.mag += take;
        s.reserve -= take;
        this.reloading = false;
        this.reloadTimer = 0;
      }
    }

    // Cannot shoot while sprinting or switching or reloading
    const canShoot = !this.switching && !this.reloading && !player.movement.isSprinting;
    if (cfg.category === 'melee') {
      if (this.isFiring && this.triggerReleased && canShoot && this.cooldown <= 0) {
        this.triggerReleased = false;
        this.triggerKnifeAttack(false, player, mapManager, bots, onHitCallback);
      }
    } else if (canShoot) {
      const mode = this.getFireMode();
      if (this.burstRemaining > 0) {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this._fireBullet(player, mapManager, bots, onHitCallback);
          this.burstRemaining -= 1;
          this.burstTimer = 60 / cfg.fireRate;
        }
      } else if (this.isFiring && this.cooldown <= 0) {
        if (mode === 'AUTO') {
          this._fireBullet(player, mapManager, bots, onHitCallback);
        } else if (mode === 'SEMI' && this.triggerReleased) {
          this.triggerReleased = false;
          this._fireBullet(player, mapManager, bots, onHitCallback);
        } else if (mode === 'BURST' && this.triggerReleased) {
          this.triggerReleased = false;
          this._fireBullet(player, mapManager, bots, onHitCallback);
          this.burstRemaining = Math.min(2, s.mag);
          this.burstTimer = 60 / cfg.fireRate;
        }
      }
    }

    // Muzzle flash
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlash.visible = false;
    }

    // Viewmodel animations (ADS, Sprint lower, Inspect, Knife slash, Recoil)
    this.kickZ = THREE.MathUtils.lerp(this.kickZ, 0, Math.min(1, dt * 14));
    this.kickRotX = THREE.MathUtils.lerp(this.kickRotX, 0, Math.min(1, dt * 14));
    if (this.inspectTimer > 0) this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    if (this.knifeAnimTimer > 0) this.knifeAnimTimer = Math.max(0, this.knifeAnimTimer - dt);

    const adsAllowed = this.isAiming && cfg.category !== 'melee' && !player.movement.isSprinting && !this.reloading && !this.switching;

    // ADS: hide sight hardware so nothing obstructs the centre of the screen.
    // The HUD crosshair remains the aiming reference — no scope overlay.
    const sights = s.mesh?.userData?.sights;
    if (sights && sights.length) {
      const wantVisible = !adsAllowed;
      for (const m of sights) if (m.visible !== wantVisible) m.visible = wantVisible;
    }

    const speedRatio = player.movement.getSpeedRatio();
    this.swayTime += dt * (2.0 + speedRatio * 8.0);
    const swayAmt = adsAllowed ? 0.16 : 1.0;
    const idleBreath = Math.sin(this.swayTime * 0.8) * 0.003 * swayAmt;
    const swayX = Math.cos(this.swayTime) * 0.008 * speedRatio * swayAmt;
    const swayY = Math.abs(Math.sin(this.swayTime)) * 0.011 * speedRatio * swayAmt + idleBreath;

    const adsPos = s.mesh.userData.adsPos || new THREE.Vector3(0, -0.068, -0.34);

    let targetX = adsAllowed ? adsPos.x : 0.17;
    let targetY = adsAllowed ? adsPos.y : -0.155;
    let targetZ = (adsAllowed ? adsPos.z : -0.44) + this.kickZ;
    let targetRotX = this.kickRotX;
    let targetRotY = 0;

    if (player.movement.stance === 'CROUCH' && !adsAllowed) {
      targetY -= 0.015;
    } else if (player.movement.stance === 'PRONE' && !adsAllowed) {
      targetY -= 0.03;
      targetRotY -= 0.06;
    }

    if (this.switching) {
      const sp = Math.sin((this.switchTimer / 0.24) * Math.PI);
      targetY -= 0.28 * sp;
      targetRotX -= 0.55 * sp;
    } else if (this.reloading) {
      const rp = 1 - this.reloadTimer / Math.max(0.1, cfg.reloadTime);
      const dip = Math.sin(rp * Math.PI);
      targetY -= 0.16 * dip;
      targetRotX -= 0.45 * dip;
      targetRotY += 0.22 * dip;
    } else if (player.movement.isSprinting) {
      targetY -= 0.08;
      targetRotX -= 0.26;
      targetRotY += 0.35;
    } else if (this.inspectTimer > 0) {
      targetX -= 0.08;
      targetRotY = Math.sin(this.inspectTimer * 3.5) * 0.55;
      targetRotX = 0.2;
    } else if (this.knifeAnimTimer > 0) {
      const p = this.knifeAnimTimer / (this.knifeHeavy ? 0.42 : 0.26);
      targetZ -= Math.sin(p * Math.PI) * 0.22;
      targetRotX -= Math.sin(p * Math.PI) * (this.knifeHeavy ? 0.8 : 0.5);
      targetRotY += Math.sin(p * Math.PI) * 0.45;
    }

    this.viewGroup.position.x = THREE.MathUtils.lerp(this.viewGroup.position.x, targetX + swayX, Math.min(1, dt * 15));
    this.viewGroup.position.y = THREE.MathUtils.lerp(this.viewGroup.position.y, targetY - swayY, Math.min(1, dt * 15));
    this.viewGroup.position.z = THREE.MathUtils.lerp(this.viewGroup.position.z, targetZ, Math.min(1, dt * 15));
    this.viewGroup.rotation.x = THREE.MathUtils.lerp(this.viewGroup.rotation.x, targetRotX, Math.min(1, dt * 14));
    this.viewGroup.rotation.y = THREE.MathUtils.lerp(this.viewGroup.rotation.y, targetRotY, Math.min(1, dt * 14));

    // Guarantee only the active slot's mesh is visible (never show gun while knife is active)
    for (const k of [1, 2, 3]) {
      if (this.slots[k].mesh) {
        this.slots[k].mesh.visible = k === this.currentSlot;
      }
    }
    const showScope = false;

    const targetFov = adsAllowed ? cfg.zoomFov : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * cfg.adsSpeed));
      this.camera.updateProjectionMatrix();
    }

    this._updateEffects(dt);
    return { showScope, adsAllowed };
  }

  _fireBullet(player, mapManager, bots, onHitCallback) {
    const s = this.getCurrentSlot();
    const cfg = WEAPONS_CONFIG[s.id];

    if (s.mag <= 0) {
      this.audio.playEmptyClick();
      this.cooldown = 0.25;
      if (s.reserve > 0) this.startReload();
      return;
    }

    s.mag -= 1;
    this.cooldown = 60 / cfg.fireRate;
    const indoors = mapManager.isIndoors(player.position);
    this.audio.playGunshot(cfg.id, false, 0, null, indoors);

    this.kickZ = 0.065;
    this.kickRotX = 0.075;
    const muzzleLocal = s.mesh.userData.muzzlePos || new THREE.Vector3(0, 0, -0.4);
    this.muzzleFlash.position.copy(muzzleLocal);
    this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlash.visible = true;
    this.muzzleFlashTimer = 0.04;

    const recoilScale = (this.isAiming ? 0.6 : 1.0) * (player.movement.stance === 'PRONE' ? 0.55 : player.movement.stance === 'CROUCH' ? 0.78 : 1.0);
    player.applyRecoil(cfg.recoilPitch * recoilScale, (Math.random() - 0.5) * 2 * cfg.recoilYaw * recoilScale);

    const muzzleWorld = muzzleLocal.clone();
    this.viewGroup.localToWorld(muzzleWorld);

    const targets = [];
    for (const b of bots) {
      if (b.alive && (player.friendlyFire || b.team !== player.team)) {
        targets.push(b.headMesh, b.torsoMesh);
      }
    }

    const speedRatio = player.movement.getSpeedRatio();
    const spread = (cfg.spreadBase + speedRatio * cfg.spreadMove) * (this.isAiming ? 0.3 : 1.0) * (player.movement.stance === 'PRONE' ? 0.65 : 1.0);
    onHitCallback({ shotFired: true });

    for (let p = 0; p < cfg.pellets; p++) {
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * spread,
        -1
      ).normalize();
      dir.applyQuaternion(this.camera.quaternion);

      this.raycaster.set(this.camera.position, dir);
      this.raycaster.far = cfg.range;

      const envHits = this.raycaster.intersectObjects(mapManager.obstacleMeshes, false);
      const envDist = envHits.length > 0 ? envHits[0].distance : cfg.range;

      const botHits = this.raycaster.intersectObjects(targets, false);
      let endPoint = this.camera.position.clone().addScaledVector(dir, envDist);

      if (botHits.length > 0 && botHits[0].distance < envDist) {
        const hit = botHits[0];
        endPoint = hit.point.clone();
        const bot = hit.object.userData.enemy;
        const isHead = hit.object.userData.isHead === true;
        const dmg = Math.round(cfg.damage * (isHead ? cfg.headshotMult : 1.0));
        this._spawnParticles(hit.point, 0xdc2626, 6);
        onHitCallback({ hitBot: bot, damage: dmg, isHeadshot: isHead, weaponId: cfg.id });
      } else if (envHits.length > 0) {
        this._spawnParticles(envHits[0].point, 0xfacc15, 4);
        this.audio.playImpact(envDist, envHits[0].point, envHits[0].object.userData?.surface);
      }

      this._spawnTracer(muzzleWorld, endPoint);
    }
  }

  _spawnTracer(start, end) {
    for (let i = 0; i < this.tracerPool.length; i++) {
      const t = this.tracerPool[i];
      if (!t.active) {
        const posAttr = t.line.geometry.attributes.position;
        posAttr.setXYZ(0, start.x, start.y, start.z);
        posAttr.setXYZ(1, end.x, end.y, end.z);
        posAttr.needsUpdate = true;
        t.line.geometry.computeBoundingSphere();
        t.line.visible = true;
        t.active = true;
        t.life = 0.06;
        return;
      }
    }
  }

  _spawnParticles(pos, colorHex, count) {
    const mat = colorHex === 0xdc2626 ? this._bloodMat : this._sparkMat;
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.mesh.material = mat;
        p.mesh.position.copy(pos);
        p.vel.set((Math.random() - 0.5) * 6, Math.random() * 4 + 1, (Math.random() - 0.5) * 6);
        p.mesh.visible = true;
        p.active = true;
        p.life = 0.25;
        spawned++;
      }
    }
  }

  _updateEffects(dt) {
    for (let i = 0; i < this.tracerPool.length; i++) {
      const t = this.tracerPool[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.line.visible = false;
      }
    }
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        p.vel.y -= 14 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
    }
  }

  dispose() {
    this.camera.remove(this.viewGroup);
    this._partGeo.dispose();
    this._sparkMat.dispose();
    this._bloodMat.dispose();
    for (const t of this.tracerPool) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    }
    for (const p of this.particlePool) {
      this.scene.remove(p.mesh);
    }
  }
}
