'use client';
import * as THREE from 'three';
import { DIFFICULTY_CONFIG, GRAPHICS_PRESETS, AGGRESSION_CONFIG, WEAPONS_CONFIG, MAPS_CONFIG, SKINS_CONFIG } from './config.js';
import { ShaderManager } from './ShaderManager.js';
import { MapManager } from './MapManager.js';
import { AudioManager } from './AudioManager.js';
import { PlayerController } from './PlayerController.js';
import { WeaponManager } from './WeaponManager.js';
import { PickupSystem } from './PickupSystem.js';
import { TeamManager } from './TeamManager.js';
import { EnemyAI } from './EnemyAI.js';
import { CombatSystem } from './CombatSystem.js';
import { useGameStore } from '../store/gameStore.js';

export class GameEngine {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(75, w / h, 0.1, 360);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.shaders = new ShaderManager();
    this.shaders.setupPostProcessing(this.renderer, this.scene, this.camera, w, h);

    this.audio = new AudioManager();
    this.mapManager = new MapManager(this.scene, this.shaders);
    this.teamManager = new TeamManager(this.mapManager);
    this.player = new PlayerController(this.camera, this.audio, useGameStore.getState().settings);
    this.weapons = new WeaponManager(this.scene, this.camera, this.audio, this.shaders);
    this.pickups = new PickupSystem(this.scene, this.audio);
    this.ai = new EnemyAI(this.scene, this.mapManager, this.teamManager, this.audio);
    this.combat = new CombatSystem(this.scene, this.audio, this.shaders);

    this.state = 'MENU';
    this.matchActive = false;
    this.matchTimer = 300;
    this.respawnTimer = 0;
    this.deathPhase = null; // 'FALL' | 'COUNTDOWN' | 'RESUMING'
    this.deathFallTimer = 0;
    this.deathResumeTimer = 0;
    this._deathCam = null;
    this._lastCountBeep = 4;
    this._deathInfoBase = null;
    this.lastKiller = 'RED-1';
    this.nearbyPickup = null;
    this.bannerTimer = 0;
    this.bannerText = null;
    this.hudSyncTimer = 0;
    this.ignoreUnlockUntil = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.currentFps = 60;
    this.elapsed = 0;
    this.lastTime = performance.now();
    this.disposed = false;

    this.matchStats = this._freshStats();
    this._streakExpireAt = 0;
    this._streakPopupTimer = 0;
    this._streakPopupActive = false;
    this.applySettings(useGameStore.getState().settings, useGameStore.getState().career);

    this._bindEvents();
    this._loop = this._loop.bind(this);
    this._rafId = requestAnimationFrame(this._loop);

    // Debug/testing handle (harmless in production)
    if (typeof window !== 'undefined') window.__sz = this;
  }

  _freshStats() {
    return {
      score: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      headshots: 0,
      shotsFired: 0,
      shotsHit: 0,
      streak: 0,
      bestStreak: 0,
    };
  }

  applySettings(settings, career = null) {
    this.player.settingsRef = settings;
    this.audio.setSettings({
      masterVolume: (settings.masterVolume ?? 80) / 100,
      sfxVolume: settings.sfxVolume / 100,
      musicVolume: settings.musicVolume / 100,
      ambientVolume: (settings.ambientVolume ?? 40) / 100,
      muted: settings.muted,
    });

    const preset = GRAPHICS_PRESETS[settings.quality] || GRAPHICS_PRESETS.high;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio, 1.5));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.mapManager.setQuality(settings.quality);
    this.ai.aggression = AGGRESSION_CONFIG.relentless;
    this.usePostProcessing = preset.postprocessing;
    this.shaders.setBloomEnabled(Boolean(preset.bloom));

    // Toggling shadows/pixel-ratio/post-fx at runtime leaves stale shader
    // programs — force every material to recompile or the scene can render
    // black/washed out until the next map rebuild.
    this.scene.traverse((o) => {
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { m.needsUpdate = true; });
      }
    });
    if (this.shaders.composer) {
      this.shaders.composer.setSize?.(window.innerWidth, window.innerHeight);
      this.shaders.setSize?.(window.innerWidth, window.innerHeight);
    }

    if (career && career.selectedSkin && this.weapons.skinId !== career.selectedSkin) {
      const skin = SKINS_CONFIG[career.selectedSkin];
      const allowed = skin && (career.level || 1) >= (skin.unlockLevel || 1);
      this.weapons.setSkin(allowed ? career.selectedSkin : 'default');
    }
  }

  // Readiness-based deployment: preload essential audio, then start the match.
  // Hard cap of 10s — non-critical assets keep loading in the background.
  async deployMatch() {
    if (this._deploying) return;
    this._deploying = true;
    const { settings } = useGameStore.getState();
    const mapName = MAPS_CONFIG[settings.mapId]?.name || 'IRON DOCKYARD';
    const setDeploy = (progress, status, error = null) =>
      useGameStore.getState().setUIState({
        deploy: { active: true, progress, status, mapName, error },
      });

    setDeploy(0.03, 'ESTABLISHING UPLINK');
    try {
      this.audio.init();

      setDeploy(0.08, 'LOADING AUDIO ASSETS');
      const essential = this.audio.preloadAll(['core'], (f) =>
        setDeploy(0.08 + f * 0.72, f < 0.5 ? 'LOADING AUDIO ASSETS' : 'DECODING SOUND BANKS')
      );
      // 10-second hard cap on the initial wait
      const cap = new Promise((res) => setTimeout(res, 10000));
      await Promise.race([essential, cap]);

      setDeploy(0.84, 'INITIALIZING WEAPONS & VIEWMODELS');
      await new Promise((r) => setTimeout(r, 40));

      setDeploy(0.9, 'PREPARING TACTICAL MAP');
      await new Promise((r) => setTimeout(r, 40));

      setDeploy(0.95, 'DEPLOYING AI SQUADS');
      this.startMatch();

      // Optional banks stream in behind the gameplay
      this.audio.preloadAll(['combat']).catch(() => {});

      useGameStore.getState().setUIState({
        deploy: { active: false, progress: 1, status: 'READY', mapName, error: null },
      });
    } catch (err) {
      console.error('Deployment failed:', err);
      useGameStore.getState().setUIState({
        deploy: { active: true, progress: 0, status: 'DEPLOYMENT ERROR', mapName, error: 'Failed to initialize arena. Check console and retry.' },
      });
    } finally {
      this._deploying = false;
    }
  }

  startMatch() {
    const { settings, career } = useGameStore.getState();
    this.applySettings(settings, career);
    this.audio.init();

    this.mapManager.buildMap(settings.mapId, settings.quality);

    // Static top-down geometry for the radar / [M] tactical map — collider
    // footprints only, captured once per match (never per-frame).
    const mapGeometry = [];
    for (const c of this.mapManager.colliders) {
      if (c.max.y - c.min.y < 0.25) continue; // skip flat floor trim
      mapGeometry.push({ x1: c.min.x, z1: c.min.z, x2: c.max.x, z2: c.max.z });
    }
    useGameStore.getState().setUIState({ mapGeometry });

    this.teamManager.reset(settings.scoreLimit);
    this.pickups.spawnInitialPickups(this.mapManager.pickupSpawns);
    this.combat.reset();

    const diffCfg = DIFFICULTY_CONFIG.expert;
    this.ai.aggression = AGGRESSION_CONFIG.relentless;
    this.ai.spawnTeams(settings.teamSize, diffCfg, settings.mode);

    const spawn = this.teamManager.getSafeSpawn('BLUE', this.ai.bots, new THREE.Vector3(), 'BLUE');
    this.player.reset(spawn, settings.friendlyFire);
    this.weapons.resetLoadout(career.selectedPrimary || 'assault');
    const skinCfg = SKINS_CONFIG[career.selectedSkin];
    const skinOk = skinCfg && (career.level || 1) >= (skinCfg.unlockLevel || 1);
    this.weapons.setSkin(skinOk ? career.selectedSkin : 'default');

    this.matchStats = this._freshStats();
    this._streakExpireAt = 0;
    this._streakPopupTimer = 0;
    this._streakPopupActive = false;
    this.deathPhase = null;
    this._deathCam = null;
    this._deathInfoBase = null;
    this.matchTimer = settings.mode === 'practice' ? 0 : settings.matchDuration;
    this.state = 'PLAYING';
    this.matchActive = true;
    this.ignoreUnlockUntil = performance.now() + 450;
    this.showBanner('TEAM DEATHMATCH — ENGAGE!', 2.4);
    this.audio.startAmbient(settings.mapId, MAPS_CONFIG[settings.mapId]?.audio || null);
    this._matchEnded = false;
    this.nearArmory = false;
    this.armoryChannel = 0;
    this.armoryOpen = false;

    useGameStore.getState().setUIState({
      gameState: 'PLAYING',
      matchActive: true,
      killFeed: [],
      showScoreboard: false,
      showFullMap: false,
      showSettings: false,
      showCustomization: false,
      showStats: false,
      showArmory: false,
      gameOverInfo: null,
    });

    this.requestPointerLock();
  }

  showBanner(text, duration = 2.0) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  requestPointerLock() {
    if (typeof document === 'undefined') return;
    if (document.pointerLockElement !== this.renderer.domElement) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {}
    }
  }

  // Browsers reject pointer-lock requests for ~1s after an ESC exit, so a
  // single request on resume can silently fail. Retry until the lock engages.
  _requestPointerLockWithRetry() {
    if (typeof document === 'undefined') return;
    clearTimeout(this._lockRetryTimer);
    let tries = 0;
    const attempt = () => {
      if (document.pointerLockElement === this.renderer.domElement) return;
      if (this.state !== 'PLAYING') return;
      tries++;
      if (tries > 10) return;
      this.requestPointerLock();
      this._lockRetryTimer = setTimeout(attempt, 300);
    };
    attempt();
  }

  exitPointerLock() {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch {}
    }
  }

  pause() {
    if (this.state !== 'PLAYING') return;
    clearTimeout(this._lockRetryTimer);
    this.state = 'PAUSED';
    this.armoryOpen = false;
    this.armoryChannel = 0;
    this.player.movement.clearKeys();
    this.weapons.setTrigger(false);
    this.weapons.isAiming = false;
    this.exitPointerLock();
    useGameStore.getState().setUIState({ gameState: 'PAUSED', showArmory: false });
  }

  resume() {
    if (!this.matchActive) return;
    if (this.state !== 'PAUSED' && this.state !== 'MENU') return;
    this.state = 'PLAYING';
    this.ignoreUnlockUntil = performance.now() + 450;
    useGameStore.getState().setUIState({
      gameState: 'PLAYING',
      showSettings: false,
      showCustomization: false,
      showStats: false,
    });
    this._requestPointerLockWithRetry();
  }

  openMainMenuPreserveMatch() {
    if (this.state === 'PLAYING') {
      this.pause();
    }
    useGameStore.getState().setUIState({ gameState: 'MENU' });
  }

  quitToMenu() {
    clearTimeout(this._lockRetryTimer);
    this.state = 'MENU';
    this.matchActive = false;
    this.armoryOpen = false;
    this.armoryChannel = 0;
    this.player.movement.clearKeys();
    this.weapons.setTrigger(false);
    this.ai.clearAll();
    this.pickups.clear();
    this.combat.clear();
    this.audio.stopAmbient();
    this.exitPointerLock();
    useGameStore.getState().setUIState({ gameState: 'MENU', matchActive: false, showScoreboard: false, showFullMap: false, showArmory: false });
  }

  respawnPlayer() {
    if (this.state !== 'DEAD') return;
    const { settings } = useGameStore.getState();
    const sp = this.teamManager.getSafeSpawn('BLUE', this.ai.bots, this.player.position, 'BLUE');
    this.player.reset(sp, settings.friendlyFire);
    this.state = 'PLAYING';
    this.deathPhase = null;
    this._deathCam = null;
    this.audio.playPickup?.(); // redeploy chime
    useGameStore.getState().setUIState({ gameState: 'PLAYING', deathInfo: null });
    this.requestPointerLock();
  }

  // ---------- Armory (loadout station) ----------

  _armoryAnchor() {
    // Only the player's OWN team armory is interactive — the enemy station
    // is visual dressing and can never open the loadout UI.
    const list = this.mapManager.armories || [];
    const st = list.find((a) => a.team === this.player.team) || null;
    if (!st) return null;
    return { x: st.anchor.x, z: st.anchor.z, r: st.radius };
  }

  _updateArmoryProximity() {
    const a = this._armoryAnchor();
    if (!a) { this.nearArmory = false; return; }
    const d = Math.hypot(this.player.position.x - a.x, this.player.position.z - a.z);
    this.nearArmory = d < a.r;
    if (!this.nearArmory) this.armoryChannel = 0;
  }

  _tryOpenArmory() {
    if (this.armoryChannel > 0 || this.armoryOpen) return;
    // Short channel — must hold position briefly so it can't be used mid-firefight
    this.armoryChannel = 0.7;
    this._armoryChannelPos = this.player.position.clone();
    this.audio.playArmoryOpen?.();
  }

  openArmory() {
    if (this.state !== 'PLAYING' || this.armoryOpen) return;
    this.armoryOpen = true;
    this.armoryChannel = 0;
    this.player.movement.clearKeys();
    this.weapons.setTrigger(false);
    this.weapons.isAiming = false;
    this.exitPointerLock();
    useGameStore.getState().setUIState({ showArmory: true });
  }

  closeArmory() {
    if (!this.armoryOpen) return;
    this.armoryOpen = false;
    useGameStore.getState().setUIState({ showArmory: false });
    this.requestPointerLock();
  }

  equipArmoryWeapon(weaponId) {
    const ok = this.weapons.equipWeapon(weaponId);
    if (ok) {
      const cfg = WEAPONS_CONFIG[weaponId];
      if (cfg?.category === 'primary') {
        useGameStore.getState().updateCareer({ selectedPrimary: weaponId });
      }
    }
    return ok;
  }

  _beginDeathSequence(killerName) {
    this.state = 'DEAD';
    this.deathPhase = 'FALL';
    this.deathFallTimer = 1.7;
    this.respawnTimer = 3.0;
    this.deathResumeTimer = 0.9;
    this._lastCountBeep = 4;
    this.player.movement.clearKeys();
    this.weapons.setTrigger(false);
    this.weapons.isAiming = false;
    this.armoryOpen = false;
    this.armoryChannel = 0;
    this.exitPointerLock();

    // Snapshot camera pose for the death cam animation
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this._deathCam = {
      t: 0,
      startY: this.camera.position.y,
      endY: Math.max(0.4, this.player.position.y - 1.25),
      startPitch: e.x,
      startYaw: e.y,
      roll: 0,
    };

    const killerWeaponId = this._killerWeaponId || null;
    const killerWeaponName = killerWeaponId ? (WEAPONS_CONFIG[killerWeaponId]?.name || killerWeaponId.toUpperCase()) : null;
    this._deathInfoBase = {
      killer: killerName,
      weapon: killerWeaponName,
      kills: this.matchStats.kills,
      deaths: this.matchStats.deaths,
      score: this.matchStats.score,
      streak: this.matchStats.bestStreak,
    };
    useGameStore.getState().setUIState({
      gameState: 'DEAD',
      showArmory: false,
      deathInfo: { ...this._deathInfoBase, countdown: 3, phase: 'FALL' },
    });
  }

  _updateDeathCamera(dt) {
    const dc = this._deathCam;
    if (!dc) return;
    dc.t = Math.min(1, dc.t + dt / 1.7);
    const k = 1 - Math.pow(1 - dc.t, 3); // ease-out
    const y = THREE.MathUtils.lerp(dc.startY, dc.endY, k);
    const roll = 0.55 * k;
    const yawDrift = 0.38 * k;
    const pitchDrift = -0.22 * k;
    this.camera.position.set(this.player.position.x, y, this.player.position.z);
    const euler = new THREE.Euler(dc.startPitch + pitchDrift, dc.startYaw + yawDrift, roll, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }

  _finishMatch(winnerTeam) {
    if (this._matchEnded) return;
    this._matchEnded = true;
    this.state = 'GAMEOVER';
    this.matchActive = false;
    this.armoryOpen = false;
    this.player.movement.clearKeys();
    this.weapons.setTrigger(false);
    this.audio.stopAmbient();
    this.exitPointerLock();
    if (winnerTeam === 'BLUE') this.audio.playVictory?.();
    else this.audio.playDefeat?.();

    const won = winnerTeam === 'BLUE';
    const xpEarned = useGameStore.getState().recordMatchResults({
      won,
      ...this.matchStats,
    });

    // Final roster for the results screen (player + all bots)
    const playerName = useGameStore.getState().career.playerName || 'OPERATOR';
    const roster = [
      {
        id: 'YOU', name: `${playerName} (YOU)`, team: 'BLUE', isPlayer: true, isMvp: false,
        kills: this.matchStats.kills, deaths: this.matchStats.deaths,
        assists: this.matchStats.assists, headshots: this.matchStats.headshots,
        score: this.matchStats.score,
      },
      ...this.ai.bots.map((b) => ({
        id: b.id, name: b.name, team: b.team, isPlayer: false, isMvp: false,
        kills: b.kills, deaths: b.deaths, assists: b.assists,
        headshots: b.headshots || 0, score: b.score,
      })),
    ];
    let mvp = null;
    for (const r of roster) if (!mvp || r.score > mvp.score) mvp = r;
    if (mvp) mvp.isMvp = true;

    useGameStore.getState().setUIState({
      gameState: 'GAMEOVER',
      matchActive: false,
      showArmory: false,
      gameOverInfo: {
        winner: winnerTeam,
        won,
        blueScore: this.teamManager.blueScore,
        redScore: this.teamManager.redScore,
        xpEarned,
        roster,
        mvpName: mvp?.name || null,
        ...this.matchStats,
      },
    });
  }

  _bindEvents() {
    this._onResize = () => {
      if (!this.container) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.shaders.resize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    this._onPLChange = () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      useGameStore.getState().setUIState({ pointerLocked: locked });
      if (this.armoryOpen) return; // armory UI intentionally runs without pointer lock
      if (this.state === 'PLAYING' && !locked && performance.now() > this.ignoreUnlockUntil) {
        this.pause();
      }
    };
    document.addEventListener('pointerlockchange', this._onPLChange);

    this._onMouseMove = (e) => {
      if (this.armoryOpen) return;
      if (this.state !== 'PLAYING' || document.pointerLockElement !== this.renderer.domElement) return;
      const cfg = this.weapons.getCurrentConfig();
      const isScope = this.weapons.isAiming && Boolean(cfg.hasScope);
      this.player.onMouseMove(e.movementX, e.movementY, this.weapons.isAiming, isScope);
    };
    document.addEventListener('mousemove', this._onMouseMove);

    this._onMouseDown = (e) => {
      if (this.armoryOpen) return;
      if (this.state !== 'PLAYING') return;
      if (document.pointerLockElement !== this.renderer.domElement) {
        this.requestPointerLock();
        return;
      }
      if (e.button === 0) {
        this.weapons.setTrigger(true);
      } else if (e.button === 2) {
        if (this.weapons.currentSlot === 3) {
          this.weapons.triggerKnifeAttack(true, this.player, this.mapManager, this.ai.bots, (evt) => this._onWeaponEvent(evt));
        } else {
          this.weapons.isAiming = true;
        }
      }
    };
    window.addEventListener('mousedown', this._onMouseDown);

    this._onMouseUp = (e) => {
      if (this.armoryOpen) return;
      if (e.button === 0) this.weapons.setTrigger(false);
      if (e.button === 2) this.weapons.isAiming = false;
    };
    window.addEventListener('mouseup', this._onMouseUp);

    this._onWheel = (e) => {
      if (this.armoryOpen || this.state !== 'PLAYING') return;
      this.weapons.cycleSlot(e.deltaY > 0 ? 1 : -1);
    };
    window.addEventListener('wheel', this._onWheel, { passive: true });

    this._onContext = (e) => {
      if (this.state === 'PLAYING') e.preventDefault();
    };
    window.addEventListener('contextmenu', this._onContext);

    this._onKeyDown = (e) => {
      if (e.code === 'Escape') {
        if (this.armoryOpen) { this.closeArmory(); return; }
        if (this.state === 'PLAYING') this.pause();
        else if (this.state === 'PAUSED') this.resume();
        return;
      }
      if (this.armoryOpen) {
        if (e.code === 'KeyE') this.closeArmory();
        return; // freeze all gameplay input while armory is open
      }
      if (this.state !== 'PLAYING') return;

      switch (e.code) {
        case 'KeyW': this.player.movement.keys.forward = true; break;
        case 'KeyS': this.player.movement.keys.backward = true; break;
        case 'KeyA': this.player.movement.keys.left = true; break;
        case 'KeyD': this.player.movement.keys.right = true; break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.player.movement.keys.sprint = true;
          break;
        case 'ControlLeft':
        case 'KeyC':
          this.player.movement.toggleCrouch(this.player.position, this.mapManager.colliders);
          break;
        case 'KeyZ':
          this.player.movement.toggleProne(this.player.position, this.mapManager.colliders);
          break;
        case 'Space':
          this.player.movement.keys.jump = true;
          e.preventDefault();
          break;
        case 'KeyR':
          this.weapons.startReload();
          break;
        case 'KeyF':
          this.weapons.startInspect();
          break;
        case 'KeyB':
          this.weapons.cycleFireMode();
          break;
        case 'KeyE':
          if (this.nearArmory && !this.armoryOpen) {
            this._tryOpenArmory();
          } else if (this.nearbyPickup) {
            this.pickups.consumePickup(this.nearbyPickup, this.player, this.weapons);
            this.nearbyPickup = null;
          }
          break;
        case 'Digit1': this.weapons.switchSlot(1); break;
        case 'Digit2': this.weapons.switchSlot(2); break;
        case 'Digit3': this.weapons.switchSlot(3); break;
        case 'Digit5':
        case 'KeyG':
          this.combat.throwGrenade('frag', this.camera.position, this.camera.quaternion);
          break;
        case 'Digit6':
          this.combat.throwGrenade('smoke', this.camera.position, this.camera.quaternion);
          break;
        case 'Digit7':
          this.combat.throwGrenade('flash', this.camera.position, this.camera.quaternion);
          break;
        case 'KeyM':
          useGameStore.getState().setUIState({ showFullMap: !useGameStore.getState().showFullMap });
          break;
        case 'Tab':
          e.preventDefault();
          useGameStore.getState().setUIState({ showScoreboard: true });
          break;
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this._onKeyUp = (e) => {
      switch (e.code) {
        case 'KeyW': this.player.movement.keys.forward = false; break;
        case 'KeyS': this.player.movement.keys.backward = false; break;
        case 'KeyA': this.player.movement.keys.left = false; break;
        case 'KeyD': this.player.movement.keys.right = false; break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.player.movement.keys.sprint = false;
          break;
        case 'Space':
          this.player.movement.keys.jump = false;
          break;
        case 'Tab':
          useGameStore.getState().setUIState({ showScoreboard: false });
          break;
      }
    };
    window.addEventListener('keyup', this._onKeyUp);
  }

  _onWeaponEvent(evt) {
    if (evt.shotFired) {
      this.matchStats.shotsFired += 1;
      // Gunfire noise alerts enemy bots to investigate
      this.ai.alertNoise(this.player.position, 'BLUE', 46);
      return;
    }
    if (evt.hitBot) {
      this.matchStats.shotsHit += 1;
      this.audio.playHitmarker(evt.isHeadshot);
      this.callbacks.onHitmarker?.(evt.isHeadshot);

      const res = this.ai.damageBot(evt.hitBot, evt.damage, 'YOU', this.player.position);
      if (res.killed) {
        this._handlePlayerKillBot(evt.hitBot, evt.isHeadshot, evt.weaponId, res.assists);
      }
    }
  }

  _handlePlayerKillBot(bot, isHeadshot, weaponId, assists) {
    this.matchStats.kills += 1;
    // Streaks only count while alive and playing — post-death grenade kills
    // and kills during GAMEOVER must not extend the chain.
    const streakEligible = this.state === 'PLAYING' && this.player.alive && bot.team !== 'BLUE';
    if (streakEligible) {
      this.matchStats.streak += 1;
      this._streakExpireAt = this.elapsed + 6.0; // kill-chain window
      if (this.matchStats.streak > this.matchStats.bestStreak) {
        this.matchStats.bestStreak = this.matchStats.streak;
      }
      if (this.matchStats.streak >= 2) this._announceStreak(this.matchStats.streak);
    }
    if (isHeadshot) this.matchStats.headshots += 1;

    const pts = (isHeadshot ? 150 : 100) + (weaponId === 'knife' ? 50 : 0);
    this.matchStats.score += pts;
    this.teamManager.addKill('BLUE');
    this.audio.playKillConfirm();

    for (const aId of assists) {
      const aBot = this.ai.bots.find((b) => b.id === aId);
      if (aBot) {
        aBot.assists += 1;
        aBot.score += 40;
      }
    }

    useGameStore.getState().recordLiveEvent({
      kills: 1,
      headshots: isHeadshot ? 1 : 0,
      xp: isHeadshot ? 85 : 55,
      score: this.matchStats.score,
      streak: this.matchStats.streak,
    });

    const playerName = useGameStore.getState().career.playerName || 'OPERATOR';
    useGameStore.getState().pushKillFeed({
      text: isHeadshot ? `HEADSHOT! ${playerName} ➔ ${bot.name}` : `${playerName} [${weaponId.toUpperCase()}] ➔ ${bot.name}`,
      team: 'BLUE',
      isHeadshot,
    });

    const winner = this.teamManager.hasWinner();
    if (winner && useGameStore.getState().settings.mode !== 'practice') {
      this._finishMatch(winner);
    }
  }

  _announceStreak(n) {
    const names = {
      2: 'DOUBLE KILL',
      3: 'TRIPLE KILL',
      4: 'QUAD KILL',
      5: 'PENTA KILL',
      6: 'HEXA KILL',
      7: 'RAMPAGE',
      8: 'UNSTOPPABLE',
    };
    const text = names[n] || `${n} KILL STREAK`;
    this.audio.playStreak?.(n);
    this.audio.announceStreak?.(text);
    this._streakPopupTimer = 1.7;
    this._streakPopupActive = true;
    useGameStore.getState().setUIState({
      streakPopup: { id: `${Date.now()}-${n}`, text, tier: Math.min(n, 8) },
    });
  }

  _handleBotKill(killerBot, victimBot, assists) {
    this.teamManager.addKill(killerBot.team);
    if (assists.includes('YOU')) {
      this.matchStats.assists += 1;
      this.matchStats.score += 40;
    }
    useGameStore.getState().pushKillFeed({
      text: `${killerBot.name} ➔ ${victimBot.name}`,
      team: killerBot.team,
      isHeadshot: false,
    });
    const winner = this.teamManager.hasWinner();
    if (winner && useGameStore.getState().settings.mode !== 'practice') {
      this._finishMatch(winner);
    }
  }

  _handleBotHitPlayer(bot, dmg, pos, weaponId = null) {
    if (this.state !== 'PLAYING' || !this.player.alive) return;
    const res = this.player.takeDamage(dmg, pos);
    if (!res) return;
    this.callbacks.onPlayerDamage?.(res.angle);

    if (res.died) {
      this.matchStats.deaths += 1;
      this.matchStats.streak = 0;
      this.lastKiller = bot.name;
      this._killerWeaponId = weaponId || bot.weaponId || null;
      bot.kills += 1;
      bot.score += 100;
      this.teamManager.addKill(bot.team);

      useGameStore.getState().recordLiveEvent({ deaths: 1 });
      const playerName = useGameStore.getState().career.playerName || 'OPERATOR';
      useGameStore.getState().pushKillFeed({
        text: `${bot.name} ➔ ${playerName}`,
        team: bot.team || 'RED',
        isHeadshot: false,
      });

      const winner = this.teamManager.hasWinner();
      if (winner && useGameStore.getState().settings.mode !== 'practice') {
        this._finishMatch(winner);
        return;
      }

      this._beginDeathSequence(bot.name);
    }
  }

  _formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  _loop(now) {
    if (this.disposed) return;
    this._rafId = requestAnimationFrame(this._loop);

    try {
      this._tick(now);
    } catch (err) {
      console.error('GameEngine tick error:', err);
    }
  }

  _tick(now) {

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    // Rolling FPS monitor & dynamic performance scaling
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 1.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
      if (this.state === 'PLAYING' && this.currentFps < 36) {
        this.shaders.setBloomEnabled(false);
        this.renderer.setPixelRatio(1);
      }
    }

    const { settings } = useGameStore.getState();

    if (this.state === 'PLAYING') {
      if (settings.mode !== 'practice') {
        this.matchTimer -= dt;
        if (this.matchTimer <= 0) {
          const winner = this.teamManager.blueScore >= this.teamManager.redScore ? 'BLUE' : 'RED';
          this._finishMatch(winner);
        }
      } else {
        this.matchTimer += dt;
      }

      this._updateArmoryProximity();

      // Armory open channel — completes after a short hold-still delay
      if (!this.armoryOpen && this.armoryChannel > 0) {
        const moved = this._armoryChannelPos
          ? this.player.position.distanceTo(this._armoryChannelPos) > 0.5
          : true;
        if (moved || this.weapons.isFiring) {
          this.armoryChannel = 0;
        } else {
          this.armoryChannel -= dt;
          if (this.armoryChannel <= 0) this.openArmory();
        }
      }

      let showScope = false;
      let adsAllowed = false;
      if (!this.armoryOpen) {
        const wCfg = this.weapons.getCurrentConfig();
        this.player.update(dt, wCfg.moveSpeedMult || 1.0, this.mapManager);

        // Update 3D audio listener
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        this.audio.updateListener(this.camera.position, fwd, new THREE.Vector3(0, 1, 0));

        const upd = this.weapons.update(
          dt,
          this.player,
          this.mapManager,
          this.ai.bots,
          settings.fov || 75,
          (evt) => this._onWeaponEvent(evt)
        );
        showScope = upd.showScope;
        adsAllowed = upd.adsAllowed;

        this.nearbyPickup = this.pickups.update(dt, this.elapsed, this.player.position);
      }

      this.combat.update(
        dt,
        this.mapManager,
        this.player,
        this.ai.bots,
        (bot, dmg, label) => {
          const res = this.ai.damageBot(bot, dmg, 'YOU', this.player.position);
          if (res.killed) this._handlePlayerKillBot(bot, false, label, res.assists);
        },
        (dmg, pos) => this._handleBotHitPlayer({ name: 'EXPLOSION', team: 'BLUE' }, dmg, pos, 'frag')
      );

      this.ai.update(
        dt,
        this.player,
        this.combat.smokeZones,
        (bot, dmg, pos) => this._handleBotHitPlayer(bot, dmg, pos, bot.weaponId),
        (killerBot, victimBot, assists) => this._handleBotKill(killerBot, victimBot, assists)
      );

      this.mapManager.update(dt);
      this.shaders.update(dt, this.elapsed, this.player.movement.isSprinting ? 1 : 0);

      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.bannerText = null;
      }

      // Kill-chain expiry — streak dies if no kill lands within the window
      if (this.matchStats.streak > 0 && this.elapsed > this._streakExpireAt) {
        this.matchStats.streak = 0;
      }

      // Streak popup auto-dismiss
      if (this._streakPopupActive) {
        this._streakPopupTimer -= dt;
        if (this._streakPopupTimer <= 0) {
          this._streakPopupActive = false;
          useGameStore.getState().setUIState({ streakPopup: null });
        }
      }

      // Sync HUD & Minimap at ~20Hz
      this.hudSyncTimer -= dt;
      if (this.hudSyncTimer <= 0) {
        this.hudSyncTimer = 0.05;
        this._syncStoreHUD(showScope, adsAllowed, settings);
      }
    } else if (this.state === 'DEAD') {
      // Death cam keeps animating; the world (bots, weather) keeps running
      this._updateDeathCamera(dt);
      // Keep the world simulating: bots fight on, grenades finish their flight
      this.combat.update(dt, this.mapManager, this.player, this.ai.bots,
        (b, dmg, label) => {
          const res = this.ai.damageBot(b, dmg, 'YOU', this.player.position);
          if (res.killed) this._handlePlayerKillBot(b, false, label, res.assists);
        },
        () => {}
      );
      this.ai.update(dt, this.player, this.combat.smokeZones,
        (bot, dmg, pos) => this._handleBotHitPlayer(bot, dmg, pos, bot.weaponId),
        (killerBot, victimBot, assists) => this._handleBotKill(killerBot, victimBot, assists)
      );
      this.mapManager.update(dt);
      this.shaders.update(dt, this.elapsed, 0);

      if (this.deathPhase === 'FALL') {
        this.deathFallTimer -= dt;
        if (this.deathFallTimer <= 0) {
          this.deathPhase = 'COUNTDOWN';
          this.respawnTimer = 3.0;
          this._lastCountBeep = 4;
        }
      } else if (this.deathPhase === 'COUNTDOWN') {
        this.respawnTimer -= dt;
        const c = Math.max(0, Math.ceil(this.respawnTimer));
        if (c !== this._lastCountBeep) {
          this._lastCountBeep = c;
          this.audio.playCountBeep(c <= 1);
        }
        useGameStore.getState().setUIState({
          deathInfo: { ...this._deathInfoBase, countdown: c, phase: 'COUNTDOWN' },
        });
        if (this.respawnTimer <= 0) {
          this.deathPhase = 'RESUMING';
          this.deathResumeTimer = 0.9;
        }
      } else if (this.deathPhase === 'RESUMING') {
        this.deathResumeTimer -= dt;
        useGameStore.getState().setUIState({
          deathInfo: { ...this._deathInfoBase, countdown: 0, phase: 'RESUMING' },
        });
        if (this.deathResumeTimer <= 0) {
          this.respawnPlayer();
        }
      }
    }

    // The main menu is a fully opaque DOM overlay — skip the 3D render entirely
    // so the menu stays responsive and the GPU isn't wasted on hidden frames.
    if (this.state === 'MENU') return;

    if (this.usePostProcessing && this.shaders.composer) {
      this.shaders.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _spawnCentroid(list) {
    if (!list || !list.length) return null;
    let x = 0, z = 0;
    for (const s of list) { x += s.x; z += s.z; }
    return { x: x / list.length, z: z / list.length };
  }

  // Enemies the PLAYER can currently see — drives the radar's red contacts.
  _radarVisibleEnemies() {
    const out = [];
    const camPos = this.camera.position;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    fwd.x /= fl; fwd.z /= fl;
    const smoke = this.combat.smokeZones;
    for (const b of this.ai.bots) {
      if (!b.alive || b.team !== 'RED') continue;
      const dx = b.root.position.x - camPos.x;
      const dz = b.root.position.z - camPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 70) continue;
      // Within ~12m contacts show regardless of facing; beyond that require the view cone
      if (dist > 12) {
        const cos = (dx / dist) * fwd.x + (dz / dist) * fwd.z;
        if (cos < 0.45) continue;
      }
      const target = new THREE.Vector3(b.root.position.x, b.root.position.y + 1.2, b.root.position.z);
      if (!this.ai._hasLOS(camPos, target, camPos.distanceTo(target), smoke)) continue;
      out.push({ x: b.root.position.x, z: b.root.position.z });
    }
    return out;
  }

  _syncStoreHUD(showScope, adsAllowed, settings) {
    const slot = this.weapons.getCurrentSlot();
    const cfg = this.weapons.getCurrentConfig();
    const s1 = this.weapons.slots[1];
    const s2 = this.weapons.slots[2];

    const storeState = useGameStore.getState();
    const updatePayload = {
      fps: this.currentFps,
      hud: {
        hp: Math.round(this.player.hp),
        stamina: Math.round(this.player.movement.stamina),
        stance: this.player.movement.stance,
        weaponId: slot.id,
        weaponName: cfg.name,
        weaponCategory: (cfg.category || 'ARMAMENT').toUpperCase(),
        weaponSlot: this.weapons.currentSlot,
        slots: {
          1: { id: s1.id, name: s1.id.toUpperCase(), mag: s1.mag, reserve: s1.reserve },
          2: { id: s2.id, name: 'PISTOL', mag: s2.mag, reserve: s2.reserve },
          3: { id: 'knife', name: 'KNIFE', mag: 0, reserve: 0 },
        },
        equipment: { ...this.combat.inventory },
        fireMode: this.weapons.getFireMode(),
        isReloading: this.weapons.reloading,
        reloadProgress: this.weapons.reloading && cfg.reloadTime > 0 ? 1 - this.weapons.reloadTimer / cfg.reloadTime : 0,
        isAiming: adsAllowed,
        isScopeActive: showScope,
        crosshairSpread: (cfg.spreadBase || 0.01) + this.player.movement.getSpeedRatio() * (cfg.spreadMove || 0.02),
        pickupPrompt: this.nearArmory
          ? 'PRESS [E] — OPEN ARMORY'
          : this.nearbyPickup ? `PRESS [E] TO PICK UP ${this.nearbyPickup.label}` : null,
        armoryChannel: this.armoryChannel > 0 ? this.armoryChannel / 0.7 : 0,
        blueScore: this.teamManager.blueScore,
        redScore: this.teamManager.redScore,
        scoreLimit: settings.scoreLimit,
        timerText: this._formatTime(this.matchTimer),
        playerKills: this.matchStats.kills,
        playerDeaths: this.matchStats.deaths,
        playerScore: this.matchStats.score,
        streak: this.matchStats.streak,
        bannerText: this.bannerText,
        flashAlpha: this.combat.flashAlpha,
        spawnProtected: this.player.spawnProtectionTimer > 0,
      },
      minimapData: {
        player: { x: this.player.position.x, z: this.player.position.z, yaw: this.player.yaw },
        allies: this.ai.bots
          .filter((b) => b.alive && b.team === 'BLUE')
          .map((b) => ({
            x: b.root.position.x,
            z: b.root.position.z,
            name: b.name,
            hp: Math.max(0, Math.round((b.hp / b.maxHp) * 100)),
          })),
        // Radar is fog-of-war: a RED contact only appears while the player
        // can actually see it (view cone + line of sight + range).
        enemies: this._radarVisibleEnemies(),
        enemyBase: this._spawnCentroid(this.mapManager.redSpawns),
        playerBase: this._spawnCentroid(this.mapManager.blueSpawns),
        pickups: this.pickups.pickups
          .filter((p) => p.active)
          .map((p) => ({ x: p.group.position.x, z: p.group.position.z, type: p.type })),
        halfSize: this.mapManager.halfSize,
        landmarks: this.mapManager.landmarks || [],
      },
    };

    if (storeState.showScoreboard) {
      const playerName = storeState.career.playerName || 'OPERATOR';
      updatePayload.scoreboard = [
        {
          id: 'YOU',
          name: `${playerName} (YOU)`,
          team: 'BLUE',
          isPlayer: true,
          kills: this.matchStats.kills,
          deaths: this.matchStats.deaths,
          assists: this.matchStats.assists,
          headshots: this.matchStats.headshots,
          score: this.matchStats.score,
        },
        ...this.ai.bots.map((b) => ({
          id: b.id,
          name: b.name,
          team: b.team,
          isPlayer: false,
          kills: b.kills,
          deaths: b.deaths,
          assists: b.assists,
          headshots: 0,
          score: b.score,
        })),
      ];
    }

    storeState.setUIState(updatePayload);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('pointerlockchange', this._onPLChange);
    document.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('contextmenu', this._onContext);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);

    this.audio.stopAmbient();
    this.audio.dispose?.();
    this.ai.dispose();
    this.weapons.dispose();
    this.mapManager.dispose();
    this.shaders.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
