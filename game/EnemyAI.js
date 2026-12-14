'use client';
import * as THREE from 'three';

const ROLES = ['ASSAULT', 'RUSHER', 'TACTICAL', 'SNIPER', 'SUPPORT'];

// Per-personality tactical profiles
const ROLE_TACTICS = {
  ASSAULT:  { minRange: 5,  maxRange: 20, speedMult: 1.0,  accMult: 1.0,  burstMin: 4, burstMax: 8, fireMult: 1.0,  flank: false, cover: false, huntMult: 1.0 },
  RUSHER:   { minRange: 0,  maxRange: 9,  speedMult: 1.2,  accMult: 0.9,  burstMin: 3, burstMax: 6, fireMult: 0.85, flank: false, cover: false, huntMult: 1.25 },
  TACTICAL: { minRange: 12, maxRange: 28, speedMult: 0.92, accMult: 1.1,  burstMin: 3, burstMax: 5, fireMult: 1.1,  flank: true,  cover: true,  huntMult: 0.9 },
  SNIPER:   { minRange: 24, maxRange: 46, speedMult: 0.78, accMult: 1.3,  burstMin: 1, burstMax: 2, fireMult: 2.0,  flank: false, cover: true,  huntMult: 0.7 },
  SUPPORT:  { minRange: 7,  maxRange: 22, speedMult: 0.95, accMult: 1.0,  burstMin: 4, burstMax: 7, fireMult: 1.0,  flank: false, cover: true,  huntMult: 0.9 },
};

const GRAVITY = 25.0;
const JUMP_VEL = 10.2; // apex ~2.08m — clears crates/barriers, not walls
const MAX_STEP_UP = 0.5;

// Unique callsign pools — every bot gets its own name + id for the roster,
// killfeed and scoreboard.
const BLUE_CALLSIGNS = ['VIPER', 'GHOST', 'HAVOC', 'JINX', 'BLAZE', 'FROST', 'ONYX', 'RAVEN', 'TALON', 'DUNE'];
const RED_CALLSIGNS = ['COBRA', 'HYDRA', 'MAMBA', 'FALCON', 'PANTHER', 'SHADOW', 'RAZOR', 'NOMAD', 'TITAN', 'WRAITH'];

export class EnemyAI {
  constructor(scene, mapManager, teamManager, audio) {
    this.scene = scene;
    this.mapManager = mapManager;
    this.teamManager = teamManager;
    this.audio = audio;
    this.bots = [];
    this.tracers = [];
    this.raycaster = new THREE.Raycaster();
    this.aggression = 1.0; // scaled by user setting
    this._time = 0;

    // Scratch vectors/boxes — zero per-frame allocations
    this._eyePos = new THREE.Vector3();
    this._otherEye = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._goal = new THREE.Vector3();
    this._dummyObj = new THREE.Object3D();
    this._probeBox = new THREE.Box3();
    this._headBox = new THREE.Box3();
    this._ceilBox = new THREE.Box3();

    this.sharedGeo = {
      head: new THREE.BoxGeometry(0.4, 0.4, 0.4),
      torso: new THREE.BoxGeometry(0.66, 0.85, 0.36),
      leg: new THREE.BoxGeometry(0.24, 0.72, 0.26),
      arm: new THREE.BoxGeometry(0.2, 0.62, 0.22),
      gun: new THREE.BoxGeometry(0.08, 0.1, 0.55),
      hpBg: new THREE.PlaneGeometry(0.88, 0.1),
      hpFill: new THREE.PlaneGeometry(0.84, 0.065),
    };
  }

  spawnTeams(teamSize, diffConfig, mode = 'tdm') {
    this.clearAll();
    const allyCount = mode === 'tdm' ? Math.max(0, teamSize - 1) : 0;
    const enemyCount = mode === 'practice' ? 5 : teamSize;

    const allyRoles = this._assignRoles(allyCount);
    const enemyRoles = this._assignRoles(enemyCount);

    const pickNames = (pool, count, offset = 0) => {
      const out = [];
      for (let i = 0; i < count; i++) out.push(pool[(offset + i) % pool.length]);
      return out;
    };
    const blueNames = pickNames(BLUE_CALLSIGNS, allyCount);
    const redNames = pickNames(RED_CALLSIGNS, enemyCount);

    for (let i = 0; i < allyCount; i++) {
      const sp = this.mapManager.blueSpawns[i % this.mapManager.blueSpawns.length];
      this.bots.push(this._createBot(blueNames[i], 'BLUE', sp, diffConfig, false, i * 0.04, allyRoles[i]));
    }

    for (let i = 0; i < enemyCount; i++) {
      const sp = this.mapManager.redSpawns[i % this.mapManager.redSpawns.length];
      this.bots.push(this._createBot(redNames[i], 'RED', sp, diffConfig, false, (i + allyCount) * 0.04, enemyRoles[i]));
    }
  }

  _assignRoles(count) {
    const deck = [...ROLES];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const out = [];
    for (let i = 0; i < count; i++) out.push(deck[i % deck.length]);
    return out;
  }

  _createBot(name, team, spawnPos, diffConfig, passive, senseOffset, role) {
    const root = new THREE.Group();
    root.position.set(spawnPos.x, 0, spawnPos.z);

    const isBlue = team === 'BLUE';
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 });
    const teamMat = new THREE.MeshStandardMaterial({ color: isBlue ? 0x2563eb : 0xdc2626, roughness: 0.6 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: isBlue ? 0x38bdf8 : 0xef4444,
      emissive: isBlue ? 0x0284c7 : 0x991b1b,
      emissiveIntensity: 0.7,
    });

    const torsoMesh = new THREE.Mesh(this.sharedGeo.torso, teamMat);
    torsoMesh.position.y = 1.15;
    torsoMesh.castShadow = true;

    const headMesh = new THREE.Mesh(this.sharedGeo.head, armorMat);
    headMesh.position.y = 1.82;
    headMesh.castShadow = true;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.06), visorMat);
    visor.position.set(0, 0.02, 0.2);
    headMesh.add(visor);

    const legL = new THREE.Mesh(this.sharedGeo.leg, armorMat);
    legL.position.set(-0.18, 0.36, 0);
    legL.castShadow = true;

    const legR = new THREE.Mesh(this.sharedGeo.leg, armorMat);
    legR.position.set(0.18, 0.36, 0);
    legR.castShadow = true;

    const armL = new THREE.Mesh(this.sharedGeo.arm, teamMat);
    armL.position.set(-0.44, 1.15, 0.08);
    armL.rotation.x = -0.5;

    const armR = new THREE.Mesh(this.sharedGeo.arm, teamMat);
    armR.position.set(0.44, 1.15, 0.15);
    armR.rotation.x = -1.1;

    const gun = new THREE.Mesh(this.sharedGeo.gun, gunMat);
    gun.position.set(0.32, 1.22, 0.45);

    const hpGroup = new THREE.Group();
    hpGroup.position.y = 2.3;
    const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
    const hpFillMat = new THREE.MeshBasicMaterial({ color: isBlue ? 0x38bdf8 : 0xef4444, side: THREE.DoubleSide });
    const hpBg = new THREE.Mesh(this.sharedGeo.hpBg, hpBgMat);
    const hpFill = new THREE.Mesh(this.sharedGeo.hpFill, hpFillMat);
    hpFill.position.z = 0.005;
    hpGroup.add(hpBg, hpFill);

    // Overhead HP bar is only for enemies — teammate status lives in the roster
    if (!isBlue) root.add(hpGroup);
    root.add(torsoMesh, headMesh, legL, legR, armL, armR, gun);
    this.scene.add(root);

    const bot = {
      id: `${team}-${name}`,
      name,
      team,
      role,
      tactic: ROLE_TACTICS[role] || ROLE_TACTICS.ASSAULT,
      root,
      headMesh,
      torsoMesh,
      legL,
      legR,
      armR,
      gun,
      hpGroup,
      hpFill,
      materials: [armorMat, teamMat, gunMat, visorMat, hpBgMat, hpFillMat],
      hp: diffConfig.botHp,
      maxHp: diffConfig.botHp,
      alive: true,
      passive,
      diff: diffConfig,
      state: 'PATROL', // PATROL | HUNT | COMBAT | COVER | RELOAD | DEAD
      path: [],
      pathTimer: 0,
      aiSenseTimer: senseOffset,
      cachedTarget: null,
      targetId: null,
      lastKnown: null,       // Vector3 — last seen enemy position
      memoryTimer: 0,
      alertPos: null,        // Vector3 — gunfire investigation point
      alertTimer: 0,
      mag: 30,
      reloadTimer: 0,
      fireCooldown: Math.random() * diffConfig.botFireInterval,
      reactionTimer: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      strafeTimer: 1.5,
      walkPhase: 0,
      recoilKick: 0,
      hitFlashTimer: 0,
      deathTimer: 0,
      respawnTimer: 0,
      spawnProtection: 2.0,
      spottedTimer: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      score: 0,
      damageBy: new Set(),
      // Physics / traversal
      vy: 0,
      grounded: true,
      jumpCooldown: 0,
      jumpOrigin: null,
      jumpObstacle: null,
      badObstacles: new Map(), // collider -> expiry time
      // Stuck recovery
      stuckTimer: 0,
      stuckCount: 0,
      lastPos: new THREE.Vector3(spawnPos.x, 0, spawnPos.z),
      sidestepDir: 0,
      sidestepTimer: 0,
      // Combat brains
      burstLeft: 0,
      burstPause: 0,
      coverTarget: null,
      coverTimer: 0,
      flankSign: Math.random() < 0.5 ? 1 : -1,
      scanPoint: null,
      lastHurtTimer: 0,
      wantsMove: false,
      // Per-bot armament (drives unique gunshot audio)
      weaponId: role === 'SNIPER' ? 'sniper'
        : role === 'RUSHER' ? 'smg'
        : role === 'TACTICAL' ? 'ak47'
        : role === 'SUPPORT' ? 'shotgun' : 'assault',
      stepAccum: 0,
    };

    headMesh.userData = { enemy: bot, isHead: true };
    torsoMesh.userData = { enemy: bot, isHead: false };
    return bot;
  }

  damageBot(bot, amount, attackerId, attackerPos) {
    if (!bot.alive || bot.spawnProtection > 0) return { killed: false, assists: [] };
    bot.hp -= amount;
    bot.hitFlashTimer = 0.1;
    bot.lastHurtTimer = 4;
    bot.torsoMesh.material.emissive.setHex(0xffffff);
    bot.torsoMesh.material.emissiveIntensity = 0.45;
    if (attackerId) bot.damageBy.add(attackerId);

    // Getting shot reveals the attacker's general area — bots will hunt it
    if (attackerPos && this._isHostileAttacker(bot, attackerId)) {
      bot.alertPos = attackerPos.clone ? attackerPos.clone() : new THREE.Vector3(attackerPos.x, 0, attackerPos.z);
      bot.alertTimer = 5;
    }

    if (!bot.passive && bot.hp < bot.maxHp * 0.35 && bot.state !== 'COVER') {
      bot.state = 'COVER';
      bot.coverTimer = 1.4 + Math.random() * 1.2;
      const cover = this._pickCover(bot.root.position, attackerPos || bot.root.position);
      bot.coverTarget = cover;
      bot.path = this.mapManager.findPath(bot.root.position, cover);
      bot.pathTimer = 0;
    }

    if (bot.hp <= 0) {
      bot.hp = 0;
      bot.alive = false;
      bot.deaths += 1;
      bot.state = 'DEAD';
      bot.deathTimer = 1.25;
      bot.respawnTimer = 4.0;
      bot.vy = 2.2; // small death pop
      bot.grounded = false;
      bot.hpGroup.visible = false;
      bot.path = [];
      bot.cachedTarget = null;
      const assists = [...bot.damageBy].filter((id) => id !== attackerId);
      bot.damageBy.clear();
      return { killed: true, assists };
    }
    return { killed: false, assists: [] };
  }

  // attackerId 'YOU'/'FRAG GRENADE' = the human player (BLUE team)
  _isHostileAttacker(bot, attackerId) {
    if (attackerId === 'YOU' || attackerId === 'FRAG GRENADE' || attackerId === 'EXPLOSION') {
      return bot.team !== 'BLUE';
    }
    const atk = this.bots.find((b) => b.id === attackerId);
    return atk ? atk.team !== bot.team : false;
  }

  _pickCover(pos, threatPos) {
    let best = this.mapManager.coverPoints[0];
    let bestScore = Infinity;
    for (const pt of this.mapManager.coverPoints) {
      const score = pt.distanceTo(pos) - pt.distanceTo(threatPos) * 0.45;
      if (score < bestScore) {
        bestScore = score;
        best = pt;
      }
    }
    return best.clone();
  }

  // Called when a weapon is fired — enemies of the shooter's team investigate the noise
  alertNoise(pos, shooterTeam, radius = 42) {
    for (const bot of this.bots) {
      if (!bot.alive || bot.passive || bot.team === shooterTeam) continue;
      const d = bot.root.position.distanceTo(pos);
      if (d < radius && bot.alertTimer < 2.5) {
        bot.alertPos = pos.clone ? pos.clone() : new THREE.Vector3(pos.x, 0, pos.z);
        bot.alertTimer = 5;
      }
    }
  }

  respawnBot(bot, player) {
    const sp = this.teamManager.getSafeSpawn(bot.team, this.bots, player.position, player.team);
    bot.root.position.set(sp.x, 0, sp.z);
    bot.root.rotation.set(0, Math.random() * Math.PI * 2, 0);
    bot.hp = bot.maxHp;
    bot.alive = true;
    bot.state = 'PATROL';
    bot.mag = 30;
    bot.reloadTimer = 0;
    bot.path = [];
    bot.cachedTarget = null;
    bot.targetId = null;
    bot.lastKnown = null;
    bot.memoryTimer = 0;
    bot.alertPos = null;
    bot.alertTimer = 0;
    bot.spawnProtection = 2.0;
    bot.vy = 0;
    bot.grounded = true;
    bot.jumpCooldown = 0;
    bot.jumpOrigin = null;
    bot.stuckTimer = 0;
    bot.stuckCount = 0;
    bot.sidestepTimer = 0;
    bot.burstLeft = 0;
    bot.burstPause = 0;
    bot.coverTarget = null;
    bot.lastHurtTimer = 0;
    bot.scanPoint = null;
    bot.badObstacles.clear();
    bot.hpGroup.visible = true;
    bot.hpFill.scale.x = 1;
    bot.hpFill.position.x = 0;
    bot.lastPos.set(sp.x, 0, sp.z);
  }

  update(dt, player, smokeZones, onHitPlayer, onBotKill) {
    this._time += dt;
    this._playerRef = player;

    for (const bot of this.bots) {
      if (!bot.alive) {
        // Procedural death animation: pop up slightly, tip backward, settle
        if (bot.deathTimer > 0) {
          bot.deathTimer -= dt;
          const k = Math.min(1, (1.25 - bot.deathTimer) / 0.7);
          const ease = 1 - Math.pow(1 - k, 3);
          bot.root.rotation.x = -ease * 1.45;
          bot.root.rotation.z = ease * 0.12;
          bot.vy -= GRAVITY * dt;
          bot.root.position.y += bot.vy * dt;
          if (bot.root.position.y < 0) bot.root.position.y = 0;
        }
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          this.respawnBot(bot, player);
        }
        continue;
      }

      if (bot.spawnProtection > 0) bot.spawnProtection = Math.max(0, bot.spawnProtection - dt);
      if (bot.spottedTimer > 0) bot.spottedTimer = Math.max(0, bot.spottedTimer - dt);
      if (bot.lastHurtTimer > 0) bot.lastHurtTimer = Math.max(0, bot.lastHurtTimer - dt);
      if (bot.memoryTimer > 0) bot.memoryTimer = Math.max(0, bot.memoryTimer - dt);
      if (bot.alertTimer > 0) bot.alertTimer = Math.max(0, bot.alertTimer - dt);
      if (bot.jumpCooldown > 0) bot.jumpCooldown -= dt;
      if (bot.burstPause > 0) bot.burstPause -= dt;
      if (bot.coverTimer > 0) bot.coverTimer -= dt;
      if (bot.sidestepTimer > 0) bot.sidestepTimer -= dt;
      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer -= dt;
        if (bot.hitFlashTimer <= 0) {
          bot.torsoMesh.material.emissive.setHex(0x000000);
          bot.torsoMesh.material.emissiveIntensity = 0;
        }
      }
      // Expire blacklisted obstacles
      if (bot.badObstacles.size > 0) {
        for (const [c, exp] of bot.badObstacles) {
          if (exp < this._time) bot.badObstacles.delete(c);
        }
      }

      // Smooth recoil recovery on bot rifle
      bot.recoilKick = THREE.MathUtils.lerp(bot.recoilKick, 0, Math.min(1, dt * 12));
      bot.gun.position.z = 0.45 - bot.recoilKick;
      bot.armR.rotation.x = (bot.reloadTimer > 0 ? -0.55 : -1.1) - bot.recoilKick * 1.4;

      // Billboard HP bar
      bot.hpGroup.lookAt(player.position);
      const hpRatio = Math.max(0.001, bot.hp / bot.maxHp);
      bot.hpFill.scale.x = hpRatio;
      bot.hpFill.position.x = -(1 - hpRatio) * 0.42;

      // Vertical physics — gravity, ground snap, landing on jumped obstacles
      this._physicsStep(bot, dt);

      if (bot.passive) {
        this._patrol(bot, dt);
        continue;
      }

      // Intelligent reload: empty mag, or safe moment with low ammo
      if (bot.reloadTimer > 0) {
        bot.reloadTimer -= dt;
        if (bot.reloadTimer <= 0) bot.mag = 30;
      } else if (bot.mag < 10) {
        const t = bot.cachedTarget;
        const tDead = !t || (t.isPlayer ? !player.alive : !t.ref.alive);
        if (tDead) bot.reloadTimer = 1.6 + Math.random() * 0.5;
      }

      // Staggered perception & line-of-sight checks
      const distToPlayer = bot.root.position.distanceTo(player.position);
      bot.aiSenseTimer -= dt;
      if (bot.aiSenseTimer <= 0) {
        bot.aiSenseTimer = distToPlayer < 36 ? 0.13 : 0.32;
        this._eyePos.set(bot.root.position.x, bot.root.position.y + 1.55, bot.root.position.z);
        bot.cachedTarget = this._findBestTarget(bot, this._eyePos, player, smokeZones);
      }

      const target = bot.cachedTarget;
      const targetValid = target && ((target.isPlayer && player.alive) || (!target.isPlayer && target.ref.alive));

      if (targetValid) {
        const targetPos = target.isPlayer ? player.position : target.ref.root.position;
        bot.spottedTimer = 2.2;
        bot.memoryTimer = 6.0;
        bot.lastKnown = target.isPlayer
          ? new THREE.Vector3(player.position.x, 0, player.position.z)
          : new THREE.Vector3(target.ref.root.position.x, 0, target.ref.root.position.z);
        bot.reactionTimer += dt;
        const dist = bot.root.position.distanceTo(targetPos);

        if (bot.state === 'COVER' && bot.coverTimer > 0) {
          this._holdCover(bot, targetPos, dt, player, onHitPlayer, onBotKill);
        } else {
          bot.state = 'COMBAT';
          this._combatMove(bot, targetPos, dist, dt);
          if (bot.reactionTimer >= bot.diff.reactionTime && bot.reloadTimer <= 0) {
            this._fireControl(bot, target, dist, player, onHitPlayer, onBotKill, dt);
          }
        }
      } else {
        bot.cachedTarget = null;
        bot.reactionTimer = Math.max(0, bot.reactionTimer - dt * 0.5);

        if (bot.state === 'COVER' && bot.coverTimer > 0 && bot.coverTarget) {
          this._holdCover(bot, bot.lastKnown || bot.coverTarget, dt, player, onHitPlayer, onBotKill);
        } else if (bot.memoryTimer > 0 && bot.lastKnown) {
          bot.state = 'HUNT';
          this._hunt(bot, dt);
        } else if (bot.alertTimer > 0 && bot.alertPos) {
          bot.state = 'HUNT';
          this._hunt(bot, dt, bot.alertPos);
        } else {
          if (bot.state === 'COVER') { bot.state = 'PATROL'; bot.coverTarget = null; }
          this._patrol(bot, dt);
        }
      }
    }

    // Cheap ally separation so bots don't stack inside each other
    for (let i = 0; i < this.bots.length; i++) {
      const a = this.bots[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.bots.length; j++) {
        const b = this.bots[j];
        if (!b.alive) continue;
        const dx = b.root.position.x - a.root.position.x;
        const dz = b.root.position.z - a.root.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < 0.81) {
          const d = Math.sqrt(d2);
          const push = (0.9 - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.root.position.x -= nx * push;
          a.root.position.z -= nz * push;
          b.root.position.x += nx * push;
          b.root.position.z += nz * push;
        }
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  // ---------- Vertical physics ----------

  _physicsStep(bot, dt) {
    const pos = bot.root.position;
    bot.vy -= GRAVITY * dt;

    // Ceiling check while rising — bots can't jump through solid ceilings
    if (bot.vy > 0) {
      this._ceilBox.min.set(pos.x - 0.38, pos.y + 0.15, pos.z - 0.38);
      this._ceilBox.max.set(pos.x + 0.38, pos.y + 1.75, pos.z + 0.38);
      for (const c of this.mapManager.colliders) {
        if (this._ceilBox.intersectsBox(c) && c.min.y > pos.y + 0.2) {
          bot.vy = Math.min(bot.vy, 0);
          break;
        }
      }
    }

    pos.y += bot.vy * dt;
    const ground = this.mapManager.getBotGround(pos.x, pos.z, pos.y);

    if (bot.vy <= 0 && pos.y <= ground) {
      const wasAir = !bot.grounded;
      pos.y = ground;
      bot.vy = 0;
      bot.grounded = true;
      // Failed jump detection: jumped but barely moved horizontally → blacklist obstacle
      if (wasAir && bot.jumpOrigin && bot.jumpObstacle) {
        const dx = pos.x - bot.jumpOrigin.x;
        const dz = pos.z - bot.jumpOrigin.z;
        if (dx * dx + dz * dz < 0.64) {
          bot.badObstacles.set(bot.jumpObstacle, this._time + 7);
        }
        bot.jumpOrigin = null;
        bot.jumpObstacle = null;
      } else if (wasAir) {
        bot.jumpOrigin = null;
        bot.jumpObstacle = null;
      }
    } else {
      bot.grounded = false;
    }
  }

  // ---------- Obstacle detection & jumping ----------

  // Probe ahead of the bot: find the lowest obstacle top blocking the path.
  // Returns { top, box, jumpable } or null.
  _probeObstacle(bot, dirX, dirZ) {
    const pos = bot.root.position;
    const px = pos.x + dirX * 0.85;
    const pz = pos.z + dirZ * 0.85;
    const feetY = pos.y;

    this._probeBox.min.set(px - 0.42, feetY + 0.35, pz - 0.42);
    this._probeBox.max.set(px + 0.42, feetY + 1.7, pz + 0.42);

    let bestTop = Infinity;
    let bestBox = null;
    for (const c of this.mapManager.colliders) {
      if (!this._probeBox.intersectsBox(c)) continue;
      if (c.max.y <= feetY + 0.45) continue; // low enough to step onto
      if (this._isBadObstacle(bot, c)) continue;
      if (c.max.y < bestTop) {
        bestTop = c.max.y;
        bestBox = c;
      }
    }
    if (!bestBox) return null;

    const rise = bestTop - feetY;
    if (rise > 1.95) return { top: bestTop, box: bestBox, jumpable: false };

    // Headroom check at the landing spot — no jumping into ceilings/upper floors
    this._headBox.min.set(px - 0.38, bestTop + 0.1, pz - 0.38);
    this._headBox.max.set(px + 0.38, bestTop + 1.85, pz + 0.38);
    for (const c of this.mapManager.colliders) {
      if (c !== bestBox && this._headBox.intersectsBox(c)) {
        return { top: bestTop, box: bestBox, jumpable: false };
      }
    }
    return { top: bestTop, box: bestBox, jumpable: true };
  }

  _isBadObstacle(bot, collider) {
    const exp = bot.badObstacles.get(collider);
    return exp !== undefined && exp > this._time;
  }

  _tryVault(bot, dirX, dirZ) {
    if (!bot.grounded || bot.jumpCooldown > 0) return false;
    const probe = this._probeObstacle(bot, dirX, dirZ);
    if (probe && probe.jumpable) {
      bot.vy = JUMP_VEL * (0.92 + Math.random() * 0.16);
      bot.grounded = false;
      bot.jumpCooldown = 0.9;
      bot.jumpOrigin = bot.root.position.clone();
      bot.jumpObstacle = probe.box;
      return true;
    }
    return false;
  }

  // ---------- Movement ----------

  // Move toward (tx,tz) with collision slide, vaulting and stuck recovery.
  _steer(bot, tx, tz, speed, dt, faceMode = 'move', faceTarget = null) {
    const pos = bot.root.position;
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const distSq = dx * dx + dz * dz;
    const arriveDist = 0.6;
    if (distSq < arriveDist * arriveDist) {
      bot.wantsMove = false;
      return true;
    }
    bot.wantsMove = true;

    const len = Math.sqrt(distSq);
    let nx = dx / len;
    let nz = dz / len;

    // Emergency sidestep while unsticking
    if (bot.sidestepTimer > 0 && bot.sidestepDir !== 0) {
      const px = -nz * bot.sidestepDir;
      const pz = nx * bot.sidestepDir;
      nx = nx * 0.35 + px * 0.65;
      nz = nz * 0.35 + pz * 0.65;
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl;
      nz /= nl;
    }

    // Face movement direction, target, or keep current
    if (faceMode === 'target' && faceTarget) {
      this._smoothTurnTowards(bot, faceTarget.x, faceTarget.z, dt);
    } else if (faceMode === 'move') {
      this._smoothTurnTowards(bot, pos.x + nx, pos.z + nz, dt);
    }

    const step = speed * dt;
    const sx = nx * step;
    const sz = nz * step;
    let blockedX = false;
    let blockedZ = false;

    pos.x += sx;
    if (this._collides(bot, pos)) { pos.x -= sx; blockedX = true; }
    pos.z += sz;
    if (this._collides(bot, pos)) { pos.z -= sz; blockedZ = true; }

    if (blockedX || blockedZ) {
      // Try to vault the obstacle ahead
      const vault = this._tryVault(bot, nx, nz);
      if (!vault && blockedX && blockedZ) {
        // Fully walled in — check if it's a climbable face or a dead end
        const probe = this._probeObstacle(bot, nx, nz);
        if (probe && !probe.jumpable) {
          bot.sidestepDir = bot.sidestepDir === 0 ? (Math.random() < 0.5 ? 1 : -1) : -bot.sidestepDir;
          bot.sidestepTimer = 0.45;
        } else if (!probe) {
          bot.sidestepDir = bot.sidestepDir === 0 ? (Math.random() < 0.5 ? 1 : -1) : -bot.sidestepDir;
          bot.sidestepTimer = 0.4;
        }
      }
    }

    // Walk animation
    const actualSpeed = Math.hypot(nx * speed, nz * speed);
    bot.walkPhase += dt * actualSpeed * 1.9;
    const swing = bot.grounded ? Math.sin(bot.walkPhase) * 0.5 : 0.15;
    bot.legL.rotation.x = swing;
    bot.legR.rotation.x = -swing;

    this._trackStuck(bot, dt, speed);
    return false;
  }

  _collides(bot, pos) {
    const feetY = pos.y;
    this._probeBox.min.set(pos.x - 0.42, feetY + 0.12, pos.z - 0.42);
    this._probeBox.max.set(pos.x + 0.42, feetY + 1.8, pos.z + 0.42);
    for (const c of this.mapManager.colliders) {
      if (this._probeBox.intersectsBox(c)) return true;
    }
    return false;
  }

  // Detect prolonged lack of progress → recover with a new path + sidestep
  _trackStuck(bot, dt, intendedSpeed) {
    const pos = bot.root.position;
    if (!bot.wantsMove || intendedSpeed <= 0) {
      bot.stuckTimer = Math.max(0, bot.stuckTimer - dt * 2);
      bot.lastPos.copy(pos);
      return;
    }
    const dx = pos.x - bot.lastPos.x;
    const dz = pos.z - bot.lastPos.z;
    const moved = Math.hypot(dx, dz);
    bot.lastPos.copy(pos);
    // Compare against what we intended to travel this frame
    if (moved < intendedSpeed * dt * 0.35) {
      bot.stuckTimer += dt;
    } else {
      bot.stuckTimer = Math.max(0, bot.stuckTimer - dt * 1.5);
    }

    if (bot.stuckTimer > 1.25) {
      bot.stuckTimer = 0;
      bot.stuckCount += 1;
      bot.path = [];
      bot.pathTimer = 0;
      bot.sidestepDir = Math.random() < 0.5 ? 1 : -1;
      bot.sidestepTimer = 0.8;
      // Repeated failures at the same spot → force a different objective
      if (bot.stuckCount >= 3) {
        bot.stuckCount = 0;
        bot.memoryTimer = 0;
        bot.alertTimer = 0;
        if (bot.lastKnown) {
          const a = Math.random() * Math.PI * 2;
          const r = 6 + Math.random() * 8;
          bot.lastKnown.set(
            THREE.MathUtils.clamp(bot.lastKnown.x + Math.cos(a) * r, -50, 50),
            0,
            THREE.MathUtils.clamp(bot.lastKnown.z + Math.sin(a) * r, -50, 50)
          );
        }
      }
    }
  }

  // ---------- Behaviors ----------

  _patrol(bot, dt) {
    bot.pathTimer -= dt;
    if (bot.path.length === 0 || bot.pathTimer <= 0) {
      let goal;
      const p = this._playerRef;
      // SUPPORT bots stay glued to the player instead of wandering the map
      if (bot.role === 'SUPPORT' && p && p.alive && p.team === bot.team) {
        const a = Math.random() * Math.PI * 2;
        const r = 5 + Math.random() * 6;
        goal = new THREE.Vector3(
          THREE.MathUtils.clamp(p.position.x + Math.cos(a) * r, -52, 52),
          0,
          THREE.MathUtils.clamp(p.position.z + Math.sin(a) * r, -52, 52)
        );
      } else {
        const pts = this.mapManager.coverPoints;
        goal = pts[Math.floor(Math.random() * pts.length)];
      }
      bot.path = this.mapManager.findPath(bot.root.position, goal);
      bot.pathTimer = 3.5 + Math.random() * 2.5;
    }
    this._followPath(bot, null, bot.diff.botSpeed * 0.72 * bot.tactic.speedMult * this.aggression, dt);
  }

  _hunt(bot, dt, overridePos = null) {
    const dest = overridePos || bot.lastKnown;
    if (!dest) { this._patrol(bot, dt); return; }
    const hdx = bot.root.position.x - dest.x;
    const hdz = bot.root.position.z - dest.z;
    const dist = Math.hypot(hdx, hdz);
    if (dist < 2.5) {
      // Reached destination — hold and scan around briefly
      if (overridePos) bot.alertTimer = Math.min(bot.alertTimer, 0.9);
      else bot.memoryTimer = Math.min(bot.memoryTimer, 1.2);
      if (!bot.scanPoint) {
        bot.scanPoint = new THREE.Vector3(
          dest.x + (Math.random() - 0.5) * 14,
          0,
          dest.z + (Math.random() - 0.5) * 14
        );
      }
      this._smoothTurnTowards(bot, bot.scanPoint.x, bot.scanPoint.z, dt);
      bot.walkPhase += dt * 2;
      bot.legL.rotation.x = Math.sin(bot.walkPhase) * 0.08;
      bot.legR.rotation.x = -Math.sin(bot.walkPhase) * 0.08;
      return;
    }
    bot.scanPoint = null;
    const speed = bot.diff.botSpeed * bot.tactic.speedMult * bot.tactic.huntMult * this.aggression;
    this._followPath(bot, dest, speed, dt);
  }

  _followPath(bot, fallbackGoal, speed, dt) {
    if (bot.path.length === 0 && fallbackGoal) {
      bot.pathTimer -= dt;
      if (bot.pathTimer <= 0) {
        bot.path = this.mapManager.findPath(bot.root.position, fallbackGoal);
        bot.pathTimer = 0.8;
      }
    }
    const nextPt = bot.path[0] || fallbackGoal;
    if (!nextPt) return;

    this._steer(bot, nextPt.x, nextPt.z, speed, dt, 'move');
    const mdx = bot.root.position.x - nextPt.x;
    const mdz = bot.root.position.z - nextPt.z;
    if (bot.path.length > 0 && mdx * mdx + mdz * mdz < 1.96) {
      bot.path.shift();
    }
  }

  // Role-driven combat positioning: advance/retreat to preferred band + strafe/flank
  _combatMove(bot, targetPos, dist, dt) {
    const t = bot.tactic;
    const pos = bot.root.position;

    // Direction to target (XZ)
    const tdx = targetPos.x - pos.x;
    const tdz = targetPos.z - pos.z;
    const tlen = Math.hypot(tdx, tdz) || 1;
    const fwx = tdx / tlen;
    const fwz = tdz / tlen;
    const rx = -fwz;
    const rz = fwx;

    // Range keeping
    let advance = 0;
    if (dist > t.maxRange) advance = 1;
    else if (dist < t.minRange && t.minRange > 0) advance = -0.8;
    else if (t.minRange === 0 && dist > 3.5) advance = 0.7; // RUSHER keeps pushing in

    // Strafe oscillation
    bot.strafeTimer -= dt;
    if (bot.strafeTimer <= 0) {
      bot.strafeDir *= -1;
      bot.strafeTimer = 0.9 + Math.random() * 1.4;
      if (t.flank && Math.random() < 0.4) bot.flankSign *= -1;
    }
    let strafe = bot.strafeDir * 0.75;
    if (t.flank) strafe = bot.flankSign * (0.9 + Math.abs(bot.strafeDir) * 0.3);

    // Compose desired move direction
    let mx = fwx * advance + rx * strafe;
    let mz = fwz * advance + rz * strafe;
    const ml = Math.hypot(mx, mz);
    if (ml < 0.05) {
      // Holding position — small strafe only
      mx = rx * strafe * 0.4;
      mz = rz * strafe * 0.4;
    } else {
      mx /= ml;
      mz /= ml;
    }

    const speed = bot.diff.botSpeed * t.speedMult * this.aggression;
    const gx = pos.x + mx * 3;
    const gz = pos.z + mz * 3;
    this._steer(bot, gx, gz, speed, dt, 'target', targetPos);
  }

  _holdCover(bot, threatPos, dt, player, onHitPlayer, onBotKill) {
    // In cover: face threat, shoot if able, wait out coverTimer
    if (bot.coverTarget) {
      const d = bot.root.position.distanceTo(bot.coverTarget);
      if (d > 1.6) {
        this._followPath(bot, bot.coverTarget, bot.diff.botSpeed * 0.85 * this.aggression, dt);
        return;
      }
    }
    if (threatPos) this._smoothTurnTowards(bot, threatPos.x, threatPos.z, dt);
    // Peek fire while in cover
    const target = bot.cachedTarget;
    const tValid = target && ((target.isPlayer && player.alive) || (!target.isPlayer && target.ref.alive));
    if (tValid && bot.reactionTimer >= bot.diff.reactionTime && bot.reloadTimer <= 0) {
      const tPos = target.isPlayer ? player.position : target.ref.root.position;
      const dist = bot.root.position.distanceTo(tPos);
      this._fireControl(bot, target, dist, player, onHitPlayer, onBotKill, dt);
    }
    bot.walkPhase += dt * 1.2;
    bot.legL.rotation.x = Math.sin(bot.walkPhase) * 0.08;
    bot.legR.rotation.x = -Math.sin(bot.walkPhase) * 0.08;
  }

  _fireControl(bot, target, dist, player, onHitPlayer, onBotKill, dt) {
    const t = bot.tactic;
    const weaponRange = t === ROLE_TACTICS.SNIPER ? 95 : 62;
    if (dist > weaponRange) return;

    // Burst-fire discipline
    if (bot.burstPause > 0) return;
    if (bot.burstLeft <= 0) {
      bot.burstLeft = t.burstMin + Math.floor(Math.random() * (t.burstMax - t.burstMin + 1));
    }

    bot.fireCooldown -= dt;
    if (bot.fireCooldown > 0) return;

    bot.fireCooldown = bot.diff.botFireInterval * t.fireMult * (0.8 + Math.random() * 0.4) / this.aggression;
    bot.burstLeft -= 1;
    if (bot.burstLeft <= 0) {
      bot.burstPause = 0.35 + Math.random() * (t === ROLE_TACTICS.SNIPER ? 0.9 : 0.55);
    }
    this._fireAtTarget(bot, target, dist, player.position, onHitPlayer, onBotKill);
  }

  _smoothTurnTowards(bot, tx, tz, dt) {
    this._dummyObj.position.copy(bot.root.position);
    this._dummyObj.lookAt(tx, bot.root.position.y, tz);
    bot.root.quaternion.slerp(this._dummyObj.quaternion, Math.min(1, dt * 10));
  }

  _forward(bot) {
    return this._fwd.set(0, 0, 1).applyQuaternion(bot.root.quaternion);
  }

  _findBestTarget(bot, eyePos, player, smokeZones) {
    const cands = [];
    const range = bot.diff.perceptionRange * this.aggression;
    const fwd = this._forward(bot);
    // Flattened facing for the FOV cone test (computed once per sense tick)
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    const fwx = fwd.x / fl;
    const fwz = fwd.z / fl;

    const consider = (isPlayer, ref, targetPos) => {
      const d = eyePos.distanceTo(targetPos);
      if (d > range) return;
      // Field-of-view check — bots notice what they roughly face, plus close contacts
      if (d > 6 && bot.lastHurtTimer <= 0) {
        const dx = targetPos.x - eyePos.x;
        const dz = targetPos.z - eyePos.z;
        const dl = Math.hypot(dx, dz);
        if (dl > 0.001 && (dx / dl) * fwx + (dz / dl) * fwz < 0.18) return; // outside ~100° cone
      }
      if (!this._hasLOS(eyePos, targetPos, d, smokeZones)) return;
      cands.push({ isPlayer, ref, dist: d });
    };

    if (player.alive && player.team !== bot.team) {
      const visRange = range * player.movement.getVisibilityMultiplier();
      const chest = this._goal.set(player.position.x, player.position.y - 0.5, player.position.z);
      if (eyePos.distanceTo(chest) < visRange) {
        consider(true, player, chest);
      }
    }

    for (const other of this.bots) {
      if (!other.alive || other.team === bot.team || other === bot) continue;
      this._otherEye.set(other.root.position.x, other.root.position.y + 1.35, other.root.position.z);
      consider(false, other, this._otherEye);
    }

    if (cands.length === 0) return null;
    cands.sort((a, b) => a.dist - b.dist);

    // Target distribution: prefer enemies not already claimed by a closer teammate
    for (const c of cands) {
      if (!this._isClaimed(bot, c.ref, c.isPlayer ? player : null)) return c;
    }
    return cands[0];
  }

  _isClaimed(bot, victimRef, playerObj) {
    for (const other of this.bots) {
      if (other === bot || !other.alive || other.team !== bot.team) continue;
      const t = other.cachedTarget;
      if (!t) continue;
      const sameVictim = t.isPlayer ? (playerObj && t.ref === playerObj) : t.ref === victimRef;
      if (!sameVictim) continue;
      // Only yield if the claimant is meaningfully closer to the victim
      const otherPos = other.root.position;
      const victimPos = t.isPlayer && playerObj ? playerObj.position : victimRef.root.position;
      const otherD = otherPos.distanceTo(victimPos);
      const myD = bot.root.position.distanceTo(victimPos);
      if (otherD < myD - 2) return true;
    }
    return false;
  }

  _hasLOS(origin, targetPos, dist, smokeZones) {
    for (const s of smokeZones) {
      if (s.pos.distanceTo(origin) < s.radius || s.pos.distanceTo(targetPos) < s.radius) {
        return false;
      }
    }
    this._dir.copy(targetPos).sub(origin).normalize();
    this.raycaster.set(origin, this._dir);
    this.raycaster.far = dist;
    const hits = this.raycaster.intersectObjects(this.mapManager.obstacleMeshes, false);
    return hits.length === 0;
  }

  _fireAtTarget(bot, target, dist, playerPos, onHitPlayer, onBotKill) {
    if (bot.mag <= 0) {
      bot.reloadTimer = 1.6;
      return;
    }
    bot.mag -= 1;
    bot.recoilKick = 0.09;

    // Gunfire alerts nearby enemies — they will investigate
    this.alertNoise(bot.root.position, bot.team, 40);

    const tPos = target.isPlayer ? target.ref.position : target.ref.root.position;
    const aimY = target.isPlayer ? tPos.y - 0.35 : tPos.y + 1.3;
    const spread = (1 - bot.diff.botAccuracy * bot.tactic.accMult) * 0.22;
    const aimPt = new THREE.Vector3(
      tPos.x + (Math.random() - 0.5) * spread * dist * 0.3,
      aimY + (Math.random() - 0.5) * spread * dist * 0.25,
      tPos.z + (Math.random() - 0.5) * spread * dist * 0.3
    );

    const muzzle = new THREE.Vector3(bot.root.position.x, bot.root.position.y + 1.35, bot.root.position.z);
    const geo = new THREE.BufferGeometry().setFromPoints([muzzle, aimPt]);
    const mat = new THREE.LineBasicMaterial({
      color: bot.team === 'BLUE' ? 0x38bdf8 : 0xf87171,
      transparent: true,
      opacity: 0.72,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.065 });

    // Fairness cap: even expert bots miss often at range
    const hitChance = Math.min(0.72, bot.diff.botAccuracy * bot.tactic.accMult * Math.max(0.18, 1 - dist / 85));
    if (Math.random() < hitChance) {
      if (target.isPlayer) {
        onHitPlayer(bot, bot.diff.botDamage, bot.root.position);
      } else {
        const res = this.damageBot(target.ref, bot.diff.botDamage, bot.id, bot.root.position);
        if (res.killed) {
          bot.kills += 1;
          bot.score += 100;
          onBotKill(bot, target.ref, res.assists);
        }
      }
    }
  }

  clearAll() {
    for (const b of this.bots) {
      this.scene.remove(b.root);
      b.materials.forEach((m) => m.dispose());
    }
    this.bots = [];
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    }
    this.tracers = [];
  }

  dispose() {
    this.clearAll();
    Object.values(this.sharedGeo).forEach((g) => g.dispose());
  }
}
