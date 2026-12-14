'use client';
import * as THREE from 'three';

export class TeamManager {
  constructor(mapManager) {
    this.mapManager = mapManager;
    this.blueScore = 0;
    this.redScore = 0;
    this.scoreLimit = 40;
  }

  reset(scoreLimit = 40) {
    this.blueScore = 0;
    this.redScore = 0;
    this.scoreLimit = scoreLimit;
  }

  addKill(killerTeam) {
    if (killerTeam === 'BLUE') this.blueScore += 1;
    else if (killerTeam === 'RED') this.redScore += 1;
  }

  hasWinner() {
    if (this.blueScore >= this.scoreLimit) return 'BLUE';
    if (this.redScore >= this.scoreLimit) return 'RED';
    return null;
  }

  // Safe team spawn selection: avoids spawning near opposing team
  getSafeSpawn(team, bots, playerPos, playerTeam) {
    const candidates = team === 'BLUE' ? this.mapManager.blueSpawns : this.mapManager.redSpawns;
    let best = candidates[0];
    let bestMinEnemyDist = -1;

    for (const sp of candidates) {
      let minEnemyDist = Infinity;
      if (playerTeam !== team) {
        minEnemyDist = Math.min(minEnemyDist, sp.distanceTo(playerPos));
      }
      for (const b of bots) {
        if (b.alive && b.team !== team) {
          minEnemyDist = Math.min(minEnemyDist, sp.distanceTo(b.root.position));
        }
      }
      // Small jitter so two bots don't overlap identically
      const jitterScore = minEnemyDist + Math.random() * 4;
      if (jitterScore > bestMinEnemyDist) {
        bestMinEnemyDist = jitterScore;
        best = sp;
      }
    }

    return new THREE.Vector3(
      best.x + (Math.random() - 0.5) * 2.2,
      best.y,
      best.z + (Math.random() - 0.5) * 2.2
    );
  }
}
