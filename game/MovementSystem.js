'use client';
import * as THREE from 'three';

export class MovementSystem {
  constructor(audio) {
    this.audio = audio;
    this.stance = 'STAND'; // STAND | CROUCH | PRONE
    this.currentEyeHeight = 1.7;
    this.stamina = 100;
    this.maxStamina = 100;
    this.isGrounded = true;
    this.isSprinting = false;

    this.radius = 0.4;
    this.gravity = 21.0;
    this.jumpForce = 7.6;

    this.footstepTimer = 0;
    this.landingDip = 0;
    this.headBobPhase = 0;

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      jump: false,
    };

    this._testBox = new THREE.Box3();
  }

  reset() {
    this.stance = 'STAND';
    this.currentEyeHeight = 1.7;
    this.stamina = this.maxStamina;
    this.isGrounded = true;
    this.isSprinting = false;
    this.landingDip = 0;
    this.clearKeys();
  }

  clearKeys() {
    for (const k of Object.keys(this.keys)) this.keys[k] = false;
  }

  toggleCrouch(position, colliders) {
    if (this.stance === 'CROUCH') {
      if (this._canFitHeight(position, 1.85, colliders)) {
        this.stance = 'STAND';
      }
    } else if (this.stance === 'PRONE') {
      if (this._canFitHeight(position, 1.2, colliders)) {
        this.stance = 'CROUCH';
      }
    } else {
      this.stance = 'CROUCH';
    }
  }

  toggleProne(position, colliders) {
    if (this.stance === 'PRONE') {
      if (this._canFitHeight(position, 1.85, colliders)) {
        this.stance = 'STAND';
      } else if (this._canFitHeight(position, 1.2, colliders)) {
        this.stance = 'CROUCH';
      }
    } else {
      this.stance = 'PRONE';
    }
  }

  _canFitHeight(position, targetBodyHeight, colliders) {
    const feetY = position.y - this.currentEyeHeight;
    this._testBox.min.set(position.x - this.radius, feetY + 0.08, position.z - this.radius);
    this._testBox.max.set(position.x + this.radius, feetY + targetBodyHeight, position.z + this.radius);
    for (let i = 0; i < colliders.length; i++) {
      if (this._testBox.intersectsBox(colliders[i])) return false;
    }
    return true;
  }

  getTargetEyeHeight() {
    if (this.stance === 'PRONE') return 0.48;
    if (this.stance === 'CROUCH') return 1.05;
    return 1.7;
  }

  getBodyHeight() {
    if (this.stance === 'PRONE') return 0.65;
    if (this.stance === 'CROUCH') return 1.2;
    return 1.85;
  }

  getVisibilityMultiplier() {
    if (this.stance === 'PRONE') return 0.52;
    if (this.stance === 'CROUCH') return 0.76;
    return 1.0;
  }

  getSpeedRatio() {
    return this._lastSpeedRatio || 0;
  }

  update(dt, position, velocity, yaw, weaponSpeedMult, mapManager) {
    const targetEye = this.getTargetEyeHeight();
    const prevEye = this.currentEyeHeight;
    this.currentEyeHeight = THREE.MathUtils.lerp(this.currentEyeHeight, targetEye, Math.min(1, dt * 11));
    position.y += this.currentEyeHeight - prevEye;

    // Input direction
    const forwardVec = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const rightVec = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const moveDir = new THREE.Vector3();
    if (this.keys.forward) moveDir.add(forwardVec);
    if (this.keys.backward) moveDir.sub(forwardVec);
    if (this.keys.right) moveDir.add(rightVec);
    if (this.keys.left) moveDir.sub(rightVec);
    if (moveDir.lengthSq() > 0) moveDir.normalize();

    // Sprint & Stamina
    const wantsSprint = this.keys.sprint && this.keys.forward && moveDir.lengthSq() > 0 && this.stance === 'STAND';
    if (wantsSprint && this.stamina > 4) {
      this.isSprinting = true;
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.isSprinting = false;
      this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);
    }

    let baseSpeed = 6.8;
    if (this.stance === 'PRONE') baseSpeed = 2.2;
    else if (this.stance === 'CROUCH') baseSpeed = 4.0;
    else if (this.isSprinting) baseSpeed = 10.2;

    const targetSpeed = baseSpeed * weaponSpeedMult;
    const accel = this.isGrounded ? 14.0 : 5.0;
    velocity.x = THREE.MathUtils.lerp(velocity.x, moveDir.x * targetSpeed, Math.min(1, dt * accel));
    velocity.z = THREE.MathUtils.lerp(velocity.z, moveDir.z * targetSpeed, Math.min(1, dt * accel));

    // Jump
    if (this.keys.jump && this.isGrounded && this.stance !== 'PRONE') {
      if (this.stance === 'CROUCH' && this._canFitHeight(position, 1.85, mapManager.colliders)) {
        this.stance = 'STAND';
      }
      velocity.y = this.jumpForce;
      this.isGrounded = false;
    }
    velocity.y -= this.gravity * dt;

    const bodyH = this.getBodyHeight();
    const colliders = mapManager.colliders;

    // X axis
    position.x += velocity.x * dt;
    if (this._collides(position, bodyH, colliders)) {
      position.x -= velocity.x * dt;
      velocity.x = 0;
    }

    // Z axis
    position.z += velocity.z * dt;
    if (this._collides(position, bodyH, colliders)) {
      position.z -= velocity.z * dt;
      velocity.z = 0;
    }

    // Y axis + walkable rooftops/ramps
    const wasGrounded = this.isGrounded;
    const feetY = position.y - this.currentEyeHeight;
    const floorY = mapManager.getFloorHeight(position.x, position.z, feetY);

    position.y += velocity.y * dt;
    if (position.y <= floorY + this.currentEyeHeight) {
      if (!wasGrounded && velocity.y < -4.5) {
        this.landingDip = Math.min(0.22, Math.abs(velocity.y) * 0.018);
        this.audio.playFootstep('land', false, 0, null, mapManager.getSurfaceAt?.(position.x, position.z, feetY));
      }
      position.y = floorY + this.currentEyeHeight;
      velocity.y = 0;
      this.isGrounded = true;
    } else if (this._collides(position, bodyH, colliders)) {
      if (velocity.y < 0) this.isGrounded = true;
      position.y -= velocity.y * dt;
      velocity.y = 0;
    } else {
      this.isGrounded = false;
    }

    this.landingDip = THREE.MathUtils.lerp(this.landingDip, 0, Math.min(1, dt * 12));

    // Footsteps & Head Bob
    const horizSpeed = Math.hypot(velocity.x, velocity.z);
    this._lastSpeedRatio = Math.min(1, horizSpeed / 10.2);

    if (this.isGrounded && horizSpeed > 1.0) {
      this.headBobPhase += dt * (this.isSprinting ? 14 : this.stance === 'PRONE' ? 5 : 9.5);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.audio.playFootstep(this.stance.toLowerCase(), false, 0, null, mapManager.getSurfaceAt?.(position.x, position.z, feetY));
        this.footstepTimer = this.isSprinting ? 0.28 : this.stance === 'CROUCH' ? 0.54 : this.stance === 'PRONE' ? 0.72 : 0.42;
      }
    } else {
      this.footstepTimer = 0.08;
    }
  }

  _collides(pos, bodyH, colliders) {
    const feetY = pos.y - this.currentEyeHeight;
    this._testBox.min.set(pos.x - this.radius, feetY + 0.12, pos.z - this.radius);
    this._testBox.max.set(pos.x + this.radius, feetY + bodyH, pos.z + this.radius);
    for (let i = 0; i < colliders.length; i++) {
      if (this._testBox.intersectsBox(colliders[i])) return true;
    }
    return false;
  }
}
