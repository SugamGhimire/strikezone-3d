'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { WEAPONS_CONFIG, PRIMARY_WEAPONS, SKINS_CONFIG } from '../game/config.js';
import { buildWeaponViewModel } from '../game/WeaponManager.js';
import { ShaderManager } from '../game/ShaderManager.js';
import { useGameStore } from '../store/gameStore.js';

export function WeaponInventory({ onEquipSkin }) {
  const showCustomization = useGameStore((s) => s.showCustomization);
  const career = useGameStore((s) => s.career);
  const updateCareer = useGameStore((s) => s.updateCareer);
  const setUIState = useGameStore((s) => s.setUIState);

  const [previewWeapon, setPreviewWeapon] = useState(career.selectedPrimary || 'assault');
  const previewRef = useRef(null);

  useEffect(() => {
    if (!showCustomization || !previewRef.current) return;
    const container = previewRef.current;
    const w = container.clientWidth || 600;
    const h = container.clientHeight || 240;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 50);
    camera.position.set(0.45, 0.22, 0.85);
    camera.lookAt(0, 0, -0.1);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 1.3);
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(2, 3, 2);
    scene.add(hemi, key);

    const shaders = new ShaderManager();
    const model = buildWeaponViewModel(previewWeapon, career.selectedSkin || 'default', shaders);
    model.position.set(0, 0.04, 0.1);
    scene.add(model);

    let rafId;
    const start = performance.now();
    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const elapsed = (now - start) / 1000;
      model.rotation.y = elapsed * 0.65;
      shaders.update(0.016, elapsed, 0);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      shaders.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    };
  }, [showCustomization, previewWeapon, career.selectedSkin]);

  if (!showCustomization) return null;

  const skinList = Object.values(SKINS_CONFIG);
  const allPreviewWeapons = [...PRIMARY_WEAPONS, 'pistol', 'knife'];

  return (
    <div className="modal-backdrop">
      <div className="panel-card wide-card">
        <div className="panel-header">
          <div>
            <h2>ARMORY & 3D SKIN CUSTOMIZATION</h2>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>Live 3D Preview • Changes apply immediately</span>
          </div>
          <button className="btn-close" onClick={() => setUIState({ showCustomization: false })}>✕</button>
        </div>

        <div ref={previewRef} className="skin-preview-box" />

        <div className="section-title">PREVIEW WEAPON</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {allPreviewWeapons.map((id) => (
            <button
              key={id}
              className={`btn-secondary ${previewWeapon === id ? 'accent-blue' : ''}`}
              style={{ borderColor: previewWeapon === id ? '#38bdf8' : undefined }}
              onClick={() => setPreviewWeapon(id)}
            >
              {WEAPONS_CONFIG[id].name}
            </button>
          ))}
        </div>

        <div className="section-title">SELECT WEAPON SKIN</div>
        <div className="option-grid-4" style={{ marginBottom: 16 }}>
          {skinList.map((s) => {
            const active = career.selectedSkin === s.id;
            const locked = career.level < (s.unlockLevel || 1);
            return (
              <button
                key={s.id}
                className={`select-card ${active ? 'active' : ''} ${locked ? 'locked' : ''}`}
                disabled={locked}
                onClick={() => {
                  if (locked) return;
                  updateCareer({ selectedSkin: s.id });
                  onEquipSkin?.(s.id);
                }}
              >
                <div className="sc-title" style={{ fontSize: 11 }}>{s.name}</div>
                <div style={{ display: 'flex', gap: 4, marginTop: 4, alignItems: 'center' }}>
                  <span style={{ width: 14, height: 14, borderRadius: 3, background: `#${s.primary.toString(16).padStart(6, '0')}`, opacity: locked ? 0.35 : 1 }} />
                  <span style={{ width: 14, height: 14, borderRadius: 3, background: `#${s.accent.toString(16).padStart(6, '0')}`, opacity: locked ? 0.35 : 1 }} />
                  {s.animated && !locked && <span style={{ fontSize: 9, color: '#38bdf8', fontWeight: 800 }}>ANIMATED</span>}
                  {locked && <span style={{ fontSize: 9, color: '#f59e0b', fontWeight: 800 }}>LVL {s.unlockLevel}</span>}
                </div>
              </button>
            );
          })}
        </div>

        <div className="settings-footer">
          <span style={{ fontSize: 12, color: '#94a3b8', alignSelf: 'center' }}>
            Equipped Skin: <strong className="accent-blue">{SKINS_CONFIG[career.selectedSkin]?.name}</strong>
          </span>
          <button className="btn-primary" onClick={() => setUIState({ showCustomization: false })}>DONE</button>
        </div>
      </div>
    </div>
  );
}
