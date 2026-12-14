'use client';
import * as THREE from 'three';
import { WEAPONS_CONFIG } from './config.js';

export class PickupSystem {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.pickups = [];
  }

  spawnInitialPickups(spawnList) {
    this.clear();
    for (const item of spawnList) {
      this.createPickup(item.pos, item.type, item.weaponId, false);
    }
  }

  createPickup(pos, type, weaponId = null, isDropped = false) {
    const group = new THREE.Group();
    group.position.copy(pos);

    let label = '';
    let color = 0x38bdf8;

    if (type === 'health') {
      color = 0x22c55e;
      label = 'MEDKIT (+45 HP)';
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.25, 0.45),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
      );
      const cross = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.1),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      group.add(box, cross);
    } else if (type === 'ammo') {
      color = 0xf59e0b;
      label = 'AMMO CRATE';
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.35, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.65, metalness: 0.3 })
      );
      group.add(box);
    } else {
      const cfg = WEAPONS_CONFIG[weaponId] || WEAPONS_CONFIG.ak47;
      label = cfg.name;
      color = 0x38bdf8;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.18, 0.72),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 })
      );
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 })
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.04, -0.45);
      group.add(body, barrel);
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.55, 20),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.45;
    group.add(ring);

    this.scene.add(group);
    this.pickups.push({
      group,
      type,
      weaponId,
      label,
      isDropped,
      life: isDropped ? 28 : Infinity,
      respawnTimer: 0,
      active: true,
      baseY: pos.y,
    });
  }

  update(dt, elapsed, playerPos) {
    let nearest = null;
    let nearestDist = 2.8;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.group.visible = true;
        }
        continue;
      }

      if (p.isDropped) {
        p.life -= dt;
        if (p.life <= 0) {
          this.scene.remove(p.group);
          this.pickups.splice(i, 1);
          continue;
        }
      }

      p.group.rotation.y += dt * 1.4;
      p.group.position.y = p.baseY + Math.sin(elapsed * 2.5 + i) * 0.08;

      const d = p.group.position.distanceTo(playerPos);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = p;
      }
    }

    return nearest;
  }

  consumePickup(pickup, player, weaponManager) {
    if (!pickup || !pickup.active) return;

    if (pickup.type === 'health') {
      if (player.hp >= player.maxHp) return;
      player.hp = Math.min(player.maxHp, player.hp + 45);
      this.audio.playPickup();
    } else if (pickup.type === 'ammo') {
      weaponManager.addAmmo();
    } else if (pickup.type === 'weapon') {
      const oldId = weaponManager.replacePrimaryWeapon(pickup.weaponId);
      if (oldId && oldId !== pickup.weaponId) {
        this.createPickup(
          new THREE.Vector3(player.position.x, player.position.y - 1.1, player.position.z),
          'weapon',
          oldId,
          true
        );
      }
    }

    if (pickup.isDropped) {
      this.scene.remove(pickup.group);
      this.pickups = this.pickups.filter((x) => x !== pickup);
    } else {
      pickup.active = false;
      pickup.group.visible = false;
      pickup.respawnTimer = 18;
    }
  }

  clear() {
    for (const p of this.pickups) {
      this.scene.remove(p.group);
    }
    this.pickups = [];
  }
}
