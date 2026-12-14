'use client';
import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore.js';

// Zoomed radar shows this many meters of world across the canvas width
const ZOOM_VIEW = 52; // ±26m around the player

export function Minimap({ size = 148, fullMap = false }) {
  const canvasRef = useRef(null);
  const minimapData = useGameStore((s) => s.minimapData);
  const mapGeometry = useGameStore((s) => s.mapGeometry);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const hs = minimapData.halfSize || 99;
    const p = minimapData.player || { x: 0, z: 0, yaw: 0 };

    ctx.clearRect(0, 0, w, h);

    const zoomed = !fullMap;
    // World→pixel projection. Zoomed mode anchors on the player (north-up);
    // fullMap fits the whole arena.
    let mapX, mapY, viewMinX, viewMaxX, viewMinZ, viewMaxZ;
    if (zoomed) {
      const s = w / ZOOM_VIEW;
      mapX = (wx) => w / 2 + (wx - p.x) * s;
      mapY = (wz) => h / 2 + (wz - p.z) * s;
      const hx = ZOOM_VIEW / 2, hz = ZOOM_VIEW / 2;
      viewMinX = p.x - hx; viewMaxX = p.x + hx;
      viewMinZ = p.z - hz; viewMaxZ = p.z + hz;
    } else {
      mapX = (wx) => ((wx + hs) / (hs * 2)) * w;
      mapY = (wz) => ((wz + hs) / (hs * 2)) * h;
      viewMinX = -hs; viewMaxX = hs; viewMinZ = -hs; viewMaxZ = hs;
    }

    // Walkable ground — slate fill like a tactical map
    ctx.fillStyle = fullMap ? '#475569' : 'rgba(45, 55, 72, 0.96)';
    ctx.fillRect(0, 0, w, h);

    // Clip everything to the frame so geometry never bleeds over the edge
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, w, h, 5);
    else ctx.rect(0, 0, w, h);
    ctx.clip();

    // Lane guide lines — faint vertical routes BASE→ENEMY
    ctx.strokeStyle = fullMap ? 'rgba(148,163,184,0.14)' : 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    for (const lm of minimapData.landmarks || []) {
      if (lm.x < viewMinX || lm.x > viewMaxX) continue;
      const x = mapX(lm.x);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Real map geometry — walls, containers, cover blocks
    ctx.fillStyle = fullMap ? '#0f172a' : 'rgba(9, 14, 24, 0.95)';
    for (const r of mapGeometry || []) {
      if (r.x2 < viewMinX || r.x1 > viewMaxX || r.z2 < viewMinZ || r.z1 > viewMaxZ) continue;
      const a = { x: mapX(r.x1), y: mapY(r.z1) };
      const b = { x: mapX(r.x2), y: mapY(r.z2) };
      ctx.fillRect(
        Math.min(a.x, b.x), Math.min(a.y, b.y),
        Math.max(1, Math.abs(b.x - a.x)), Math.max(1, Math.abs(b.y - a.y))
      );
    }

    // Subtle grid on the full tactical map only
    if (fullMap) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const step = w / 12;
      ctx.beginPath();
      for (let i = 1; i < 12; i++) {
        ctx.moveTo(i * step, 0); ctx.lineTo(i * step, h);
        ctx.moveTo(0, i * step); ctx.lineTo(w, i * step);
      }
      ctx.stroke();
    }

    // Lane landmark labels — only when inside the current view
    for (const lm of minimapData.landmarks || []) {
      if (zoomed && (lm.x < viewMinX || lm.x > viewMaxX || lm.z < viewMinZ || lm.z > viewMaxZ)) continue;
      const pt = { x: mapX(lm.x), y: mapY(lm.z) };
      ctx.fillStyle = fullMap ? 'rgba(203,213,225,0.6)' : 'rgba(203,213,225,0.5)';
      ctx.font = `700 ${fullMap ? 9 : 6}px Arial`;
      ctx.textAlign = 'center';
      ctx.fillText(lm.label, pt.x, pt.y + 2);
    }

    const inView = (x, z, pad = 4) =>
      x >= viewMinX - pad && x <= viewMaxX + pad && z >= viewMinZ - pad && z <= viewMaxZ + pad;

    // Spawn posts — your base (blue) and the enemy stronghold (red)
    const drawBase = (base, color, label) => {
      if (!base || (zoomed && !inView(base.x, base.z, 10))) return;
      const pt = { x: mapX(base.x), y: mapY(base.z) };
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      const r = fullMap ? 7 : 5;
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.restore();
      ctx.fillStyle = color;
      ctx.font = `700 ${fullMap ? 8 : 6}px Arial`;
      ctx.textAlign = 'center';
      ctx.fillText(label, pt.x, pt.y - r - 3);
    };
    drawBase(minimapData.playerBase, 'rgba(212,212,216,0.85)', 'BASE');
    drawBase(minimapData.enemyBase, 'rgba(239,68,68,0.9)', 'ENEMY');

    // Friendly BLUE allies
    for (const a of minimapData.allies || []) {
      if (zoomed && !inView(a.x, a.z)) continue;
      const pt = { x: mapX(a.x), y: mapY(a.z) };
      ctx.fillStyle = '#e4e4e7';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, fullMap ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spotted RED enemies
    for (const e of minimapData.enemies || []) {
      if (zoomed && !inView(e.x, e.z)) continue;
      const pt = { x: mapX(e.x), y: mapY(e.z) };
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, fullMap ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow — dead center in zoomed mode, rotated to camera yaw
    const pp = zoomed ? { x: w / 2, y: h / 2 } : { x: mapX(p.x), y: mapY(p.z) };
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-p.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.moveTo(0, fullMap ? -8 : -6);
    ctx.lineTo(fullMap ? 5 : 4, fullMap ? 6 : 4);
    ctx.lineTo(0, fullMap ? 3 : 2);
    ctx.lineTo(fullMap ? -5 : -4, fullMap ? 6 : 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore(); // unclip

    // Edge vignette — soft fade so the frame doesn't look harsh
    if (zoomed) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, w * 0.32, w / 2, h / 2, w * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
      // North indicator
      ctx.fillStyle = 'rgba(228,228,231,0.75)';
      ctx.font = '700 8px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('N', w / 2, 10);
    }
  }, [minimapData, mapGeometry, fullMap]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ display: 'block', borderRadius: 5 }}
    />
  );
}
