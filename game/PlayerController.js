'use client';
import * as THREE from 'three';
import { MovementSystem } from './MovementSystem.js';

export class PlayerController {
  constructor(camera, audio, settingsRef) {
    this.camera = camera;
    this.audio = audio;
    this.settingsRef = settingsRef;
    this.movement = new MovementSystem(audio);

    this.team = 'BLUE';
    this.friendlyFire = false;
    this.position = new THREE.Vector3(0, 1.7, 45);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;

    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.timeSinceDamage = 0;
    this.spawnProtectionTimer = 0;
  }

  reset(spawnPos, friendlyFire = false) {
    this.position.copy(spawnPos);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.hp = this.maxHp;
    this.alive = true;
    this.timeSinceDamage = 0;
    this.spawnProtectionTimer = 2.5;
    this.friendlyFire = friendlyFire;
    this.movement.reset();
    this.syncCamera();
  }

  onMouseMove(dx, dy, isAiming, isScope) {
    if (!this.alive) return;
    const baseSens = (this.settingsRef.sensitivity || 1.0) * 0.0022;
    const mult = isScope ? 0.32 : isAiming ? 0.58 : 1.0;
    this.yaw -= dx * baseSens * mult;
    this.pitch -= dy * baseSens * mult;
    const limit = Math.PI / 2 - 0.04;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  applyRecoil(pitchKick, yawKick) {
    this.pitch = Math.min(Math.PI / 2 - 0.04, this.pitch + pitchKick);
    this.yaw += yawKick;
  }

  takeDamage(amount, attackerPos) {
    if (!this.alive || this.spawnProtectionTimer > 0) return null;
    this.hp = Math.max(0, this.hp - amount);
    this.timeSinceDamage = 0;
    this.audio.playPlayerDamage();

    let angle = 0;
    if (attackerPos) {
      const dx = attackerPos.x - this.position.x;
      const dz = attackerPos.z - this.position.z;
      angle = Math.atan2(dx, -dz) + this.yaw;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.audio.playDeath();
    }
    return { died: !this.alive, angle };
  }

  update(dt, weaponSpeedMult, mapManager) {
    if (!this.alive) return;

    if (this.spawnProtectionTimer > 0) {
      this.spawnProtectionTimer = Math.max(0, this.spawnProtectionTimer - dt);
    }

    this.timeSinceDamage += dt;
    if (this.timeSinceDamage >= 4.5 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 12 * dt);
    }

    this.movement.update(dt, this.position, this.velocity, this.yaw, weaponSpeedMult, mapManager);
    this.syncCamera();
  }

  syncCamera() {
    const bobOffset = this.movement.isGrounded && this.movement.getSpeedRatio() > 0.1
      ? Math.sin(this.movement.headBobPhase) * (this.movement.isSprinting ? 0.055 : 0.025)
      : 0;
    this.camera.position.set(
      this.position.x,
      this.position.y - this.movement.landingDip + bobOffset,
      this.position.z
    );
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }
}
