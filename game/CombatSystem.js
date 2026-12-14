'use client';
import * as THREE from 'three';

// Tactical Equipment & Explosives: Frag Grenade, Smoke Grenade, Flashbang
export class CombatSystem {
  constructor(scene, audio, shaderManager) {
    this.scene = scene;
    this.audio = audio;
    this.shaders = shaderManager;

    this.grenades = [];
    this.smokeZones = [];
    this.explosions = [];
    this.inventory = { frag: 2, smoke: 1, flash: 1 };
    this.flashAlpha = 0;
  }

  reset() {
    this.clear();
    this.inventory = { frag: 2, smoke: 1, flash: 1 };
    this.flashAlpha = 0;
  }

  throwGrenade(type, origin, cameraQuat) {
    if ((this.inventory[type] || 0) <= 0) return false;
    this.inventory[type] -= 1;

    const color = type === 'frag' ? 0x3f6212 : type === 'smoke' ? 0x64748b : 0xfacc15;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.5 })
    );
    mesh.position.copy(origin).add(new THREE.Vector3(0, -0.1, 0));

    const dir = new THREE.Vector3(0, 0.24, -1).applyQuaternion(cameraQuat).normalize();
    const vel = dir.multiplyScalar(19);

    this.scene.add(mesh);
    this.grenades.push({
      type,
      mesh,
      vel,
      fuse: type === 'frag' ? 2.1 : 1.5,
    });
    if (this.audio.playGrenadeThrow) this.audio.playGrenadeThrow();
    else this.audio.playKnifeSwing(false);
    return true;
  }

  update(dt, mapManager, player, bots, onDamageBot, onDamagePlayer) {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.55);
    }

    // Update active grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 18 * dt;

      const nextPos = g.mesh.position.clone().addScaledVector(g.vel, dt);
      if (nextPos.y <= 0.12) {
        nextPos.y = 0.12;
        g.vel.y = -g.vel.y * 0.42;
        g.vel.x *= 0.72;
        g.vel.z *= 0.72;
      }
      g.mesh.position.copy(nextPos);
      g.mesh.rotation.x += dt * 6;

      if (g.fuse <= 0) {
        const pos = g.mesh.position.clone();
        this.scene.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mesh.material.dispose();
        this.grenades.splice(i, 1);

        this._detonate(g.type, pos, player, bots, onDamageBot, onDamagePlayer);
      }
    }

    // Update smoke clouds
    for (let i = this.smokeZones.length - 1; i >= 0; i--) {
      const s = this.smokeZones[i];
      s.life -= dt;
      s.mesh.lookAt(player.position);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.smokeZones.splice(i, 1);
      }
    }

    // Update explosion flashes
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.life -= dt;
      e.mesh.scale.addScalar(dt * 18);
      e.mesh.material.opacity = Math.max(0, e.life / 0.35);
      if (e.life <= 0) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        e.mesh.material.dispose();
        this.explosions.splice(i, 1);
      }
    }
  }

  _detonate(type, pos, player, bots, onDamageBot, onDamagePlayer) {
    if (type === 'frag') {
      this.audio.playExplosion(pos);
      const expMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })
      );
      expMesh.position.copy(pos);
      this.scene.add(expMesh);
      this.explosions.push({ mesh: expMesh, life: 0.35 });

      const radius = 8.5;
      const pDist = pos.distanceTo(player.position);
      if (pDist < radius) {
        const dmg = Math.round((1 - pDist / radius) * 95);
        onDamagePlayer(dmg, pos);
      }
      for (const b of bots) {
        if (!b.alive) continue;
        if (!player.friendlyFire && b.team === player.team) continue;
        const d = pos.distanceTo(b.root.position);
        if (d < radius) {
          const dmg = Math.round((1 - d / radius) * 125);
          onDamageBot(b, dmg, 'FRAG GRENADE');
        }
      }
    } else if (type === 'smoke') {
      this.audio.playImpact(pos.distanceTo(player.position), pos);
      const smokeMat = this.shaders.createSmokeMaterial();
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.5), smokeMat);
      mesh.position.set(pos.x, pos.y + 2.4, pos.z);
      this.scene.add(mesh);
      this.smokeZones.push({ pos, radius: 4.5, mesh, life: 11 });
    } else if (type === 'flash') {
      this.audio.playFlashbang();
      const pDist = pos.distanceTo(player.position);
      if (pDist < 16) {
        this.flashAlpha = Math.max(this.flashAlpha, Math.min(1, 1.15 - pDist / 16));
      }
      for (const b of bots) {
        if (b.alive && b.team !== player.team && pos.distanceTo(b.root.position) < 15) {
          b.reactionTimer = -2.2; // stunned for ~2.2s
        }
      }
    }
  }

  clear() {
    for (const g of this.grenades) this.scene.remove(g.mesh);
    for (const s of this.smokeZones) this.scene.remove(s.mesh);
    for (const e of this.explosions) this.scene.remove(e.mesh);
    this.grenades = [];
    this.smokeZones = [];
    this.explosions = [];
  }
}
