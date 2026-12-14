'use client';
import { useEffect, useState } from 'react';
import { WEAPONS_CONFIG, PRIMARY_WEAPONS, MAPS_CONFIG } from '../game/config.js';
import { useGameStore } from '../store/gameStore.js';
import MenuOperator from './MenuOperator';

export function MainMenu({ onDeploy, onResume }) {
  const gameState = useGameStore((s) => s.gameState);
  const matchActive = useGameStore((s) => s.matchActive);
  const hud = useGameStore((s) => s.hud);
  const career = useGameStore((s) => s.career);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const updateCareer = useGameStore((s) => s.updateCareer);
  const setUIState = useGameStore((s) => s.setUIState);
  const [pickMode, setPickMode] = useState(false);
  const [nameDraft, setNameDraft] = useState(null);
  const renamesLeft = Math.max(0, 2 - (career.nameChanges || 0));

  // Reset the mode picker whenever we leave the menu (e.g. after a match ends)
  useEffect(() => {
    if (gameState !== 'MENU') setPickMode(false);
  }, [gameState]);

  // Hover tick on any interactive menu element (throttled to avoid spam)
  useEffect(() => {
    let lastEl = null;
    let lastT = 0;
    const onOver = (e) => {
      if (!e.target.closest?.('.menu-screen')) return;
      const t = e.target.closest('button, .select-card, input, select, a');
      if (!t || t === lastEl) return;
      lastEl = t;
      const now = performance.now();
      if (now - lastT < 90) return;
      lastT = now;
      window.__sz?.audio?.playHover?.();
    };
    window.addEventListener('mouseover', onOver);
    return () => window.removeEventListener('mouseover', onOver);
  }, []);

  if (gameState !== 'MENU') return null;

  const xpNeeded = career.level * 400;
  const xpPct = Math.min(100, Math.round((career.xp / xpNeeded) * 100));

  // Commit a callsign change — counts as one of only 2 allowed renames
  const commitName = () => {
    if (nameDraft === null) return;
    const next = nameDraft.trim();
    setNameDraft(null);
    if (!next || next === (career.playerName || 'OPERATOR')) return;
    if (renamesLeft <= 0) return;
    updateCareer({ playerName: next, nameChanges: (career.nameChanges || 0) + 1 });
  };

  return (
    <div className="menu-screen">
      <div className="menu-bg-grid" />
      <button className="play-cta" onClick={() => setPickMode(true)}>
        <span className="play-cta-title">PLAY</span>
        <span className="play-cta-sub">
          {settings.mode.toUpperCase()} • {MAPS_CONFIG[settings.mapId]?.name || 'IRON DOCKYARD'} • {settings.teamSize}v{settings.teamSize}
        </span>
      </button>

      {/* Stylized low-poly operator — left side key art */}
      <MenuOperator />

      <div className="menu-container">
        <header className="menu-header">
          <div className="menu-brand">
            <div className="brand-tag">NEXT-GEN TACTICAL COMBAT SIMULATION</div>
            <h1 className="game-logo">STRIKEZONE <span className="logo-3d">3D</span></h1>
          </div>

          <div className="menu-header-right">
            <div className="player-name-box">
              <label htmlFor="player-name-input">
                CALLSIGN {renamesLeft > 0 ? <span className="rename-hint">{renamesLeft} RENAME{renamesLeft > 1 ? 'S' : ''} LEFT</span> : <span className="rename-hint locked">LOCKED</span>}
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={16}
                disabled={renamesLeft <= 0}
                value={nameDraft ?? (career.playerName || 'OPERATOR')}
                onChange={(e) => setNameDraft(e.target.value.toUpperCase())}
                onBlur={commitName}
                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                placeholder="OPERATOR"
              />
            </div>

            <div className="player-rank-card">
              <div className="rank-info">
                <span>OPERATOR LEVEL <strong>{career.level}</strong></span>
                <span style={{ color: '#a3a3a3', fontFamily: 'var(--font-mono)' }}>{career.xp} / {xpNeeded} XP</span>
              </div>
              <div className="xp-bar-track">
                <div className="xp-bar-fill" style={{ width: `${xpPct}%` }} />
              </div>
            </div>

            <button
              className="icon-btn"
              title="SETTINGS"
              aria-label="Settings"
              onClick={() => setUIState({ showSettings: true })}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3.2" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h.01a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" />
              </svg>
            </button>
          </div>
        </header>

        <div className="menu-grid">
          <div className="menu-col">
            {matchActive && (
              <button className="btn-primary btn-deploy btn-resume-active" onClick={onResume}>
                <span className="btn-title">RESUME ACTIVE MATCH</span>
                <span className="btn-sub">BLUE {hud.blueScore} - {hud.redScore} RED • TEAM BLUE • {hud.timerText}</span>
              </button>
            )}

          </div>

        </div>
      </div>

      {/* LOADOUT — pinned to the far right edge, aligned with the top-right header */}
      <div className="menu-loadout">
        <div className="menu-section" style={{ height: '100%' }}>
          <div className="section-title">PRIMARY WEAPON LOADOUT (SLOT 1)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {PRIMARY_WEAPONS.map((id) => {
              const w = WEAPONS_CONFIG[id];
              const unlocked = career.level >= w.unlockLevel;
              const selected = career.selectedPrimary === id;
              return (
                <button
                  key={id}
                  className={`select-card ${selected ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                  onClick={() => unlocked && updateCareer({ selectedPrimary: id })}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="sc-title" style={{ margin: 0 }}>{w.name}</span>
                    <span className={`weapon-unlock-tag ${unlocked ? '' : 'locked-tag'}`}>
                      {unlocked ? w.type.toUpperCase() : `UNLOCKS LVL ${w.unlockLevel}`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 14, fontSize: 11, color: '#94a3b8' }}>
                    <span>DMG: <strong style={{ color: '#f1f5f9' }}>{w.damage}{w.pellets > 1 ? `x${w.pellets}` : ''}</strong></span>
                    <span>RPM: <strong style={{ color: '#f1f5f9' }}>{w.fireRate}</strong></span>
                    <span>MAG: <strong style={{ color: '#f1f5f9' }}>{w.magSize}</strong></span>
                    <span>OPTIC: <strong style={{ color: '#f1f5f9' }}>{w.sightType.toUpperCase()}</strong></span>
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 12, fontSize: 11, color: '#94a3b8' }}>
            Secondary [2]: <strong style={{ color: '#f1f5f9' }}>P226 TACTICAL</strong> &nbsp;•&nbsp; Melee [3]: <strong style={{ color: '#f1f5f9' }}>RECON KARAMBIT</strong>
          </div>
        </div>
      </div>

      {/* MODE SELECT — split screen halves after pressing PLAY */}
      {pickMode && (
        <div className="mode-select-screen">
          <button
            className="mode-half"
            onClick={() => { updateSettings({ mode: 'tdm' }); onDeploy(); }}
          >
            <span className="mode-half-title">TEAM DEATHMATCH</span>
            <span className="mode-half-desc">BLUE vs RED — FIRST TO {settings.scoreLimit} KILLS</span>
          </button>
          <button
            className="mode-half"
            onClick={() => { updateSettings({ mode: 'practice' }); onDeploy(); }}
          >
            <span className="mode-half-title">TACTICAL PRACTICE</span>
            <span className="mode-half-desc">PASSIVE RANGE — TEST WEAPONS & MOVEMENT</span>
          </button>
          <button className="mode-back" onClick={() => setPickMode(false)}>← BACK</button>
        </div>
      )}

      {/* STORE — icon only, bottom right */}
      <button
        className="store-cta"
        title="WEAPON STORE"
        aria-label="Weapon store"
        onClick={() => setUIState({ showCustomization: true })}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      </button>
    </div>
  );
}
