'use client';

// 3D Positional Web Audio Engine for STRIKEZONE 3D
// Sample-based SFX (CC0 / Mixkit License assets in /public/audio) + procedural fallbacks.
// Buses: master -> destination; sfx / music / ambient -> master.

const AUDIO_BASE = '/audio/';

// Sound banks: group -> list of files. Files are decoded lazily on first use.
const BANKS = {
  // --- Gunshots (real recordings, sliced from CC0 libraries) ---
  'shot.assault': ['rifle-1.wav', 'rifle-2.wav', 'rifle-3.wav', 'rifle-4.wav', 'rifle-5.wav', 'rifle-6.wav'],
  'shot.ak47': ['rifle-1.wav', 'rifle-3.wav', 'rifle-5.wav'],
  'shot.smg': ['pistol-k-1.wav', 'pistol-k-2.wav', 'pistol-k-3.wav', 'pistol-k-4.wav', 'pistol-k-5.wav'],
  'shot.shotgun': ['shotgun-1.wav', 'blackpowder-1.wav', 'blackpowder-3.wav'],
  'shot.sniper': ['sniper-1.wav', 'sniper-2.wav', 'sniper-3.wav', 'sniper-4.wav', 'sniper-5.wav', 'sniper-6.wav'],
  'shot.pistol': ['pistol-1.wav', 'pistol-2.wav', 'pistol-3.wav', 'pistol-4.wav', 'pistol-5.wav', 'pistol-6.wav', 'pistol-7.wav', 'pistol-8.wav'],
  'shot.bot': ['rifle-2.wav', 'rifle-4.wav', 'rifle-6.wav', 'pistol-2.wav', 'pistol-5.wav', 'magnum-1.wav', 'magnum-2.wav'],
  // --- Weapon handling ---
  'fx.move': ['wpn-move.mp3'],
  'fx.release': ['wpn-release.mp3'],
  'fx.empty': ['wpn-empty.mp3'],
  'fx.pump': ['reload-pump.mp3', 'reload-pump-hard.mp3', 'reload-pump-long.mp3'],
  'fx.cylinder': ['reload-cylinder.mp3'],
  'fx.mech': ['wpn-release.mp3', 'ui-lockfast.mp3', 'ui-tool.mp3'],
  'fx.plastic': ['ui-mouse.mp3', 'wpn-move.mp3'],
  'melee.swing': ['melee-slash.mp3'],
  'melee.hit': ['imp-wood.mp3', 'imp-fast.mp3'],
  // --- Impacts ---
  'imp.metal': ['imp-metal.mp3', 'imp-metal2.mp3'],
  'imp.wood': ['imp-wood.mp3'],
  'imp.fast': ['imp-fast.mp3', 'imp-blow.mp3', 'imp-exciting.mp3', 'imp-cool.mp3'],
  'imp.glass': ['imp-glass.mp3'],
  // --- Footsteps ---
  'step.concrete': ['step-tunnel.mp3', 'step-pavement.mp3'],
  'step.wood': ['step-soft.mp3', 'step-forest.mp3'],
  'step.grass': ['step-grass.mp3', 'step-grass2.mp3', 'step-grass-heavy.mp3', 'step-woods.mp3', 'step-waste.mp3', 'step-run-forest.mp3'],
  'step.stone': ['step-stones.mp3', 'step-road.mp3'],
  'step.metal': ['step-tunnel.mp3', 'step-pavement.mp3'],
  // --- Explosives ---
  'expl.small': ['expl-short.mp3', 'expl-shatter.mp3'],
  'expl.large': ['expl-war.mp3', 'expl-battle.mp3', 'expl-echo.mp3'],
  'expl.distant': ['expl-distant.mp3', 'expl-afar.mp3'],
  // --- UI ---
  'ui.click': ['ui-click.mp3', 'ui-mouse.mp3'],
  'ui.select': ['ui-select.mp3', 'ui-bubble.mp3'],
  'ui.close': ['ui-close.mp3'],
  'ui.error': ['ui-error.mp3'],
  'ui.positive': ['ui-positive.mp3'],
  'ui.lock': ['ui-lock.mp3'],
  'ui.lockfast': ['ui-lockfast.mp3'],
  'ui.tool': ['ui-tool.mp3'],
  'ui.quickwin': ['ui-quickwin.mp3'],
  // --- Damage / death ---
  'dmg.body': ['imp-blow.mp3', 'imp-fast.mp3'],
  'death.player': ['death-thud.mp3', 'death-drum.mp3'],
  'death.bot': ['death-thud.mp3'],
  // --- Music / stingers ---
  'music.victory': ['music-fanfare.mp3', 'amb-cheer.mp3'],
  'music.defeat': ['music-eerie.mp3', 'music-suspense.mp3'],
  'sting.impact': ['sting-impact.mp3'],
  // --- Ambience ---
  'amb.drone': ['amb-drone.mp3'],
  'amb.forest': ['amb-forest.mp3'],
  'amb.city': ['amb-city.mp3'],
  'amb.office': ['amb-office.mp3'],
  // --- Kill streak stingers (synthesized risers, no samples needed) ---
};

// Which bank group each top-level key belongs to (for lazy group preloading)
const GROUPS = {
  core: ['shot.assault', 'shot.ak47', 'shot.smg', 'shot.shotgun', 'shot.sniper', 'shot.pistol', 'shot.bot',
    'fx.move', 'fx.release', 'fx.empty', 'fx.pump', 'fx.cylinder', 'fx.mech', 'fx.plastic',
    'melee.swing', 'melee.hit', 'imp.metal', 'imp.wood', 'imp.fast', 'imp.glass',
    'step.concrete', 'step.wood', 'step.grass', 'step.stone', 'step.metal',
    'ui.click', 'ui.select', 'ui.close', 'ui.error', 'ui.positive', 'ui.lock', 'ui.lockfast', 'ui.tool', 'ui.quickwin',
    'dmg.body', 'death.player', 'death.bot'],
  combat: ['expl.small', 'expl.large', 'expl.distant', 'music.victory', 'music.defeat', 'sting.impact'],
  ambience: ['amb.drone', 'amb.forest', 'amb.city', 'amb.office'],
};

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.ambientGain = null;
    this.noiseBuffer = null;
    this.ambientSource = null;
    this._ambientLoops = [];

    this.buffers = {};       // url -> AudioBuffer
    this.loading = {};       // url -> Promise
    this.groupsLoaded = {};  // group -> bool

    this.masterVolume = 0.8;
    this.sfxVolume = 0.75;
    this.musicVolume = 0.35;
    this.ambientVolume = 0.4;
    this.muted = false;

    this._listenerPos = { x: 0, y: 0, z: 0 };
  }

  init() {
    if (typeof window === 'undefined') return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.ambientGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.ambientGain.connect(this.masterGain);

    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    this.applyVolumes();
    this._preloadGroup('core');
    this._bindUnlock();
  }

  // Browsers only allow AudioContext output after a user gesture.
  // Resume eagerly on the first interaction instead of waiting for an SFX call.
  _bindUnlock() {
    if (this._unlockBound || typeof window === 'undefined') return;
    this._unlockBound = true;
    const unlock = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };
    const opts = { passive: true };
    window.addEventListener('pointerdown', unlock, opts);
    window.addEventListener('keydown', unlock, opts);
    window.addEventListener('mousedown', unlock, opts);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) unlock();
    });
  }

  // Full readiness preload for the deployment screen.
  // Loads every bank in the given groups with bounded concurrency and reports
  // 0..1 progress. Never rejects — failed files are skipped.
  preloadAll(groups = ['core'], onProgress = null) {
    this.init();
    if (!this.ctx) return Promise.resolve(0);

    const urls = [];
    const seen = new Set();
    for (const g of groups) {
      for (const bank of GROUPS[g] || []) {
        for (const u of this._urls(bank)) {
          if (!seen.has(u)) { seen.add(u); urls.push(u); }
        }
      }
    }
    const total = urls.length;
    if (total === 0) { onProgress?.(1); return Promise.resolve(1); }

    let done = 0;
    const report = () => onProgress?.(Math.min(1, done / total));
    report();

    const queue = [...urls];
    const workers = Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const u = queue.shift();
        try { await this._load(u); } catch {}
        done++;
        report();
      }
    });
    return Promise.all(workers).then(() => 1);
  }

  setSettings({ masterVolume, sfxVolume, musicVolume, ambientVolume, muted }) {
    if (typeof masterVolume === 'number') this.masterVolume = masterVolume;
    if (typeof sfxVolume === 'number') this.sfxVolume = sfxVolume;
    if (typeof musicVolume === 'number') this.musicVolume = musicVolume;
    if (typeof ambientVolume === 'number') this.ambientVolume = ambientVolume;
    if (typeof muted === 'boolean') this.muted = muted;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.02);
    this.ambientGain.gain.setTargetAtTime(this.ambientVolume, now, 0.02);
  }

  // ---------- Sample loading ----------

  _urls(bankKey) {
    return (BANKS[bankKey] || []).map((f) => AUDIO_BASE + f);
  }

  _load(url) {
    if (this.buffers[url]) return Promise.resolve(this.buffers[url]);
    if (this.loading[url]) return this.loading[url];
    this.loading[url] = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('audio ' + r.status);
        return r.arrayBuffer();
      })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((buf) => { this.buffers[url] = buf; return buf; })
      .catch(() => null)
      .finally(() => { delete this.loading[url]; });
    return this.loading[url];
  }

  _preloadGroup(group) {
    if (this.groupsLoaded[group]) return;
    this.groupsLoaded[group] = true;
    const banks = GROUPS[group] || [];
    // Sequential-ish load with small concurrency to avoid decode spikes
    let i = 0;
    const step = () => {
      if (i >= banks.length || !this.ctx) return;
      const bank = banks[i++];
      for (const url of this._urls(bank)) this._load(url);
      setTimeout(step, 60);
    };
    step();
  }

  _bufferFor(bankKey) {
    const urls = this._urls(bankKey);
    const ready = urls.filter((u) => this.buffers[u]);
    if (ready.length === 0) {
      // Kick off load; return null this call
      for (const u of urls) this._load(u);
      return null;
    }
    return this.buffers[ready[(Math.random() * ready.length) | 0]];
  }

  // ---------- Positional graph ----------

  updateListener(pos, forward, up) {
    if (pos) { this._listenerPos.x = pos.x; this._listenerPos.y = pos.y; this._listenerPos.z = pos.z; }
    if (!this.ctx || !this.ctx.listener) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = forward.x;
      l.forwardY.value = forward.y;
      l.forwardZ.value = forward.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    }
  }

  _outNode(worldPos, bus) {
    const dest = bus || this.sfxGain;
    if (!worldPos || !this.ctx.createPanner) return dest;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 4;
    panner.maxDistance = 90;
    panner.rolloffFactor = 1.15;
    panner.positionX.value = worldPos.x;
    panner.positionY.value = worldPos.y;
    panner.positionZ.value = worldPos.z;
    panner.connect(dest);
    return panner;
  }

  _playBuffer(buf, { worldPos = null, vol = 1, rate = 1, delay = 0, bus = null, loop = false, trim = 0 } = {}) {
    if (!this.ctx || !buf) return null;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.loop = loop;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, vol), now);

    const dest = this._outNode(worldPos, bus);
    src.connect(gain);
    gain.connect(dest);

    // Many sample files are long field recordings (e.g. step-grass.mp3 is
    // ~10s of footsteps). `trim` caps playback so SFX don't ring on after
    // the action that triggered them has ended.
    const playDur = trim > 0 ? Math.min(buf.duration, trim) : buf.duration;

    // CRITICAL: only disconnect per-instance panners. The shared bus gains
    // (sfx/music/ambient/master) must NEVER be disconnected — doing so silences
    // every subsequent sound routed through them.
    const isSharedBus = dest === this.sfxGain || dest === this.musicGain
      || dest === this.ambientGain || dest === this.masterGain;
    const cleanup = () => {
      try { src.disconnect(); gain.disconnect(); if (!isSharedBus) dest.disconnect(); } catch {}
    };
    src.onended = cleanup;
    src.start(now);
    if (!loop) src.stop(now + playDur / Math.max(0.1, rate) + 0.05);
    return src;
  }

  // Per-bank maximum playback lengths (seconds). Sample files are often much
  // longer than the event they represent — trim keeps SFX tight.
  static TRIM = {
    'step.': 0.45,
    'imp.': 0.45,
    'melee.': 0.55,
    'ui.': 0.45,
    'fx.': 0.9,
    'dmg.': 0.7,
    'death.': 1.4,
    'shot.': 1.6,
    'expl.': 0,
    'music.': 0,
    'sting.': 0,
    'amb.': 0,
  };

  // Play a random buffer from a bank. If not yet decoded, loads and plays when ready.
  _play(bankKey, opts = {}) {
    const buf = this._bufferFor(bankKey);
    if (!opts.trim) {
      for (const prefix of Object.keys(AudioManager.TRIM)) {
        if (bankKey.startsWith(prefix)) { opts = { ...opts, trim: AudioManager.TRIM[prefix] }; break; }
      }
    }
    if (buf) return this._playBuffer(buf, opts);
    // Not loaded yet: wait for first url then play
    const urls = this._urls(bankKey);
    if (urls.length) {
      this._load(urls[0]).then((b) => {
        if (b && this.ctx) this._playBuffer(b, opts);
      });
    }
    return null;
  }

  // Deterministic sequential playback for reload/handling sequences
  _playSeq(bankKey, times, opts = {}) {
    for (const t of times) this._play(bankKey, { ...opts, delay: t });
  }

  // ---------- Procedural helpers (fallbacks & layers) ----------

  _playNoise(duration, filterFreq, filterType = 'bandpass', gainVal = 0.5, dest = null, delay = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest || this.sfxGain);
    src.start(now);
    src.stop(now + duration);
  }

  _playTone(freqStart, freqEnd, duration, type = 'sine', gainVal = 0.3, delay = 0, dest = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(dest || this.sfxGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  // ---------- Public SFX API ----------

  playMenuClick() {
    this.init();
    this._play('ui.click', { vol: 0.5 });
    if (!this._bufferFor('ui.click')) this._playTone(760, 500, 0.045, 'triangle', 0.1);
  }

  // Subtle UI hover tick — short high-pitched click for menu navigation
  playHover() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this._play('ui.click', { vol: 0.16, rate: 1.45 });
    if (!this._bufferFor('ui.click')) this._playTone(1400, 1100, 0.03, 'triangle', 0.05);
  }

  playWeaponSwitch() {
    this.init();
    this._play('fx.move', { vol: 0.75 });
    this._play('ui.lockfast', { vol: 0.4, delay: 0.05 });
  }

  playInspect() {
    this.init();
    this._play('fx.release', { vol: 0.6 });
    this._play('fx.plastic', { vol: 0.3, delay: 0.4 });
  }

  playPickup() {
    this.init();
    this._play('ui.positive', { vol: 0.55 });
    this._play('ui.select', { vol: 0.3, delay: 0.08 });
  }

  playGunshot(weaponId = 'assault', isBot = false, distance = 0, worldPos = null, indoors = false) {
    this.init();
    if (!this.ctx) return;
    const atten = isBot ? Math.max(0.12, 1 - distance / 70) : 1.0;
    const rate = 0.94 + Math.random() * 0.12;

    let bank = 'shot.' + (weaponId || 'assault');
    if (isBot) bank = 'shot.bot';
    if (!BANKS[bank]) bank = 'shot.assault';

    const buf = this._bufferFor(bank);
    // Throttled dev diagnostic — proves every shot reaches the audio graph
    this._dbgShots = (this._dbgShots || 0) + 1;
    if (this._dbgShots <= 3 || this._dbgShots % 20 === 0) {
      console.debug(`[SZ-AUDIO] shot#${this._dbgShots} w=${weaponId} bot=${isBot} ctx=${this.ctx.state} buf=${!!buf}`);
    }
    if (buf) {
      // Layer a subtle low thump for body when sample not yet loaded is unnecessary — sample has full spectrum
      this._playBuffer(buf, {
        worldPos,
        vol: 0.95 * atten * (indoors ? 1.05 : 1.0),
        rate,
        trim: 1.3,
      });
    } else {
      // Procedural fallback while samples decode
      this._play(bank, { worldPos, vol: 0.95 * atten, rate });
      const dest = worldPos ? this._outNode(worldPos) : null;
      this._playNoise(0.14, 1200, 'lowpass', 0.5 * atten, dest);
      if (dest) setTimeout(() => { try { dest.disconnect(); } catch {} }, 400);
    }

  }

  playKnifeSwing(heavy = false) {
    this.init();
    this._play('melee.swing', { vol: heavy ? 0.7 : 0.5, rate: heavy ? 0.85 : 1.1 });
  }

  playKnifeHit() {
    this.init();
    this._play('melee.hit', { vol: 0.6 });
    this._playTone(150, 55, 0.1, 'sawtooth', 0.2);
  }

  playGrenadeThrow() {
    this.init();
    this._play('ui.tool', { vol: 0.5 });
  }

  playReload(weaponId = 'assault') {
    this.init();
    const id = weaponId || 'assault';
    if (id === 'shotgun') {
      this._playSeq('fx.pump', [0.15, 0.9, 1.7], { vol: 0.7 });
      this._play('fx.mech', { vol: 0.4, delay: 0.5 });
      return;
    }
    if (id === 'pistol') {
      this._playSeq('fx.mech', [0.1, 0.75], { vol: 0.55 });
      this._play('fx.move', { vol: 0.4, delay: 0.35 });
      return;
    }
    if (id === 'sniper') {
      this._playSeq('fx.mech', [0.1, 0.8, 1.6], { vol: 0.55 });
      this._play('fx.cylinder', { vol: 0.5, delay: 1.9 });
      return;
    }
    // rifles / smg
    this._play('fx.move', { vol: 0.55, delay: 0.1 });
    this._playSeq('fx.mech', [0.45, 1.15], { vol: 0.5 });
    this._play('fx.plastic', { vol: 0.35, delay: 1.35 });
  }

  playEmptyClick() {
    this.init();
    this._play('fx.empty', { vol: 0.6 });
    this._play('fx.mech', { vol: 0.3, delay: 0.03 });
  }

  playImpact(distance = 0, worldPos = null, surface = null) {
    this.init();
    const atten = Math.max(0.08, 1 - distance / 55);
    let bank = 'imp.fast';
    if (surface === 'metal') bank = Math.random() < 0.5 ? 'imp.metal' : 'imp.fast';
    else if (surface === 'wood') bank = 'imp.wood';
    else if (surface === 'glass') bank = 'imp.glass';
    this._play(bank, { worldPos, vol: 0.55 * atten, rate: 0.9 + Math.random() * 0.25 });
    // faint ricochet whine occasionally
    if (Math.random() < 0.18) {
      const dest = worldPos ? this._outNode(worldPos) : null;
      this._playTone(2200, 900, 0.09, 'sine', 0.06 * atten, 0, dest);
      if (dest) setTimeout(() => { try { dest.disconnect(); } catch {} }, 400);
    }
  }

  playExplosion(worldPos = null) {
    this.init();
    this._preloadGroup('combat');
    this._play('expl.small', { worldPos, vol: 1.0 });
    this._play('expl.large', { worldPos, vol: 0.85, delay: 0.04 });
    this._play('expl.distant', { worldPos, vol: 0.4, delay: 0.12 });
    const dest = worldPos ? this._outNode(worldPos) : null;
    this._playTone(110, 28, 0.6, 'sawtooth', 0.4, 0, dest);
    if (dest) setTimeout(() => { try { dest.disconnect(); } catch {} }, 1600);
  }

  playFlashbang() {
    this.init();
    this._playNoise(0.25, 3200, 'highpass', 0.55);
    this._playTone(3400, 2900, 1.4, 'sine', 0.18);
    this._play('ui.error', { vol: 0.2, delay: 0.1 });
  }

  playFootstep(stance = 'stand', isBot = false, distance = 0, worldPos = null, surface = null) {
    this.init();
    const atten = isBot ? Math.max(0.04, 1 - distance / 32) : 0.8;
    let bank = 'step.grass';
    if (surface === 'concrete' || surface === 'stone') bank = surface === 'stone' ? 'step.stone' : 'step.concrete';
    else if (surface === 'wood') bank = 'step.wood';
    else if (surface === 'metal') bank = 'step.metal';
    this._play(bank, {
      worldPos,
      vol: (stance === 'land' ? 0.7 : 0.42) * atten,
      rate: stance === 'land' ? 0.8 : 0.95 + Math.random() * 0.1,
    });
    if (!isBot && stance !== 'land') {
      this._playNoise(0.04, 400, 'lowpass', 0.1 * atten);
    }
  }

  playHitmarker(isHeadshot = false) {
    this.init();
    if (isHeadshot) {
      this._play('ui.lock', { vol: 0.55 });
      this._playTone(1350, 1780, 0.08, 'sine', 0.2);
    } else {
      this._play('ui.click', { vol: 0.5 });
    }
  }

  playKillConfirm() {
    this.init();
    this._play('ui.quickwin', { vol: 0.5 });
    this._play('ui.positive', { vol: 0.3, delay: 0.05 });
  }

  playPlayerDamage() {
    this.init();
    this._play('dmg.body', { vol: 0.5 });
    this._playTone(140, 55, 0.16, 'sawtooth', 0.22);
  }

  playDeath() {
    this.init();
    this._preloadGroup('combat');
    this._play('death.player', { vol: 0.8 });
    this._play('sting.impact', { vol: 0.4, delay: 0.15 });
    this._playTone(220, 42, 0.65, 'sawtooth', 0.3);
  }

  playBotDeath(worldPos = null) {
    this.init();
    const dest = worldPos ? this._outNode(worldPos) : null;
    this._play('death.bot', { worldPos, vol: 0.6 });
    this._playTone(190, 48, 0.42, 'sawtooth', 0.2, 0, dest);
    this._playNoise(0.3, 500, 'lowpass', 0.2, dest);
    if (dest) setTimeout(() => { try { dest.disconnect(); } catch {} }, 1200);
  }

  playJump() {
    this.init();
    // Soft cloth/foot scuff instead of a whoosh
    this._play('step.stone', { vol: 0.16, rate: 0.8 });
  }

  playCountBeep(final = false) {
    this.init();
    this._playTone(final ? 660 : 920, final ? 620 : 880, 0.1, 'square', 0.14);
  }

  playVictory() {
    this.init();
    this._preloadGroup('combat');
    this._play('music.victory', { vol: 0.9, bus: this.musicGain });
  }

  playDefeat() {
    this.init();
    this._preloadGroup('combat');
    this._play('music.defeat', { vol: 0.85, bus: this.musicGain });
  }

  playArmoryOpen() {
    this.init();
    this._play('ui.select', { vol: 0.5 });
    this._play('ui.lock', { vol: 0.3, delay: 0.08 });
  }

  playArmoryEquip() {
    this.init();
    this._play('fx.move', { vol: 0.6 });
    this._play('ui.positive', { vol: 0.45, delay: 0.1 });
  }

  // ---------- Kill streak announcements ----------

  // Rising synthesized sting — pitch & layers scale with streak tier.
  playStreak(tier = 2) {
    this.init();
    if (!this.ctx) return;
    const t = Math.min(6, Math.max(2, tier));
    const base = 520 + t * 60;
    // Sub drop
    this._playTone(90, 45, 0.28, 'sine', 0.3);
    // Rising arpeggio — bigger streaks get more notes & brighter timbre
    const notes = t <= 2 ? 2 : t <= 4 ? 3 : t <= 5 ? 4 : 5;
    for (let i = 0; i < notes; i++) {
      const f = base * Math.pow(1.26, i);
      this._playTone(f, f, 0.14, i === notes - 1 ? 'square' : 'triangle', 0.16, 0.05 + i * 0.09);
    }
    // Sparkle tail on high tiers
    if (t >= 5) {
      this._play('ui.quickwin', { vol: 0.4, delay: 0.1 + notes * 0.09 });
      this._play('ui.positive', { vol: 0.35, delay: 0.2 + notes * 0.09 });
    }
  }

  // Short radio-style voice call for the streak name (browser TTS — original, no samples).
  announceStreak(text) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05;
      u.pitch = 0.85;
      u.volume = Math.min(1, (this.masterVolume ?? 0.8) * (this.muted ? 0 : 1));
      const voices = window.speechSynthesis.getVoices();
      const v = voices.find((x) => /en[-_]US/i.test(x.lang) && /male|david|daniel|google/i.test(x.name))
        || voices.find((x) => /en/i.test(x.lang));
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  // ---------- Ambience ----------

  // Ambient beds are disabled by design — the game runs clean SFX only
  // (gunfire, impacts, UI, streaks, victory/defeat stingers). Any previous
  // loop is stopped so nothing keeps humming in the background.
  startAmbient() {
    this.stopAmbient();
  }

  setAmbientLevel(v) { /* kept for API compat */ }

  stopAmbient() {
    for (const l of this._ambientLoops || []) {
      try { l.src.stop(); } catch {}
      try { l.src.disconnect(); l.gain.disconnect(); } catch {}
    }
    this._ambientLoops = [];
    if (this.ambientSource) {
      try { this.ambientSource.stop(); } catch {}
      try { this._ambientNodes?.forEach((n) => n.disconnect()); } catch {}
      this.ambientSource = null;
      this._ambientNodes = null;
    }
  }

  dispose() {
    this.stopAmbient();
    if (this.ctx) {
      try { this.ctx.close(); } catch {}
      this.ctx = null;
    }
    this.buffers = {};
    this.loading = {};
  }
}
