'use client';
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { Minimap } from './Minimap.jsx';

export function GameHUD({ hitmarker, damageFlash, damageArrows }) {
  const gameState = useGameStore((s) => s.gameState);
  const pointerLocked = useGameStore((s) => s.pointerLocked);
  const hud = useGameStore((s) => s.hud);
  const fps = useGameStore((s) => s.fps);
  const killFeed = useGameStore((s) => s.killFeed);
  const streakPopup = useGameStore((s) => s.streakPopup);
  const settings = useGameStore((s) => s.settings);
  const showFullMap = useGameStore((s) => s.showFullMap);
  const minimapData = useGameStore((s) => s.minimapData);
  const career = useGameStore((s) => s.career);

  // Weapon-switch toast — show the gun name briefly on 1/2/3 or wheel switch
  const prevWeapon = useRef(hud.weaponName);
  const [switchToast, setSwitchToast] = useState(null);
  useEffect(() => {
    if (hud.weaponName && hud.weaponName !== prevWeapon.current) {
      prevWeapon.current = hud.weaponName;
      setSwitchToast(hud.weaponName);
      const t = setTimeout(() => setSwitchToast(null), 1400);
      return () => clearTimeout(t);
    }
  }, [hud.weaponName]);

  if (gameState !== 'PLAYING') return null;

  const hpColor = hud.hp > 60 ? '#22c55e' : hud.hp > 30 ? '#f59e0b' : '#ef4444';
  const chGap = Math.min(28, Math.round(5 + hud.crosshairSpread * 180));

  return (
    <>
      {/* Damage Vignette */}
      <div className="damage-overlay" style={{ opacity: damageFlash ? 1 : 0 }} />

      {/* Flashbang Blind Overlay */}
      {hud.flashAlpha > 0.01 && (
        <div className="flash-overlay" style={{ opacity: Math.min(1, hud.flashAlpha) }} />
      )}

      {/* Directional Damage Arrows */}
      <div className="damage-indicators">
        {damageArrows.map((a) => (
          <div key={a.id} className="dmg-arrow" style={{ transform: `rotate(${a.angle}rad)` }} />
        ))}
      </div>

      {/* Full Tactical Map [M] */}
      {showFullMap && (
        <div className="modal-backdrop tactical-map-backdrop">
          <div className="tactical-map-card">
            <div className="tactical-map-title">TACTICAL MAP <span>[M] TO CLOSE</span></div>
            <Minimap size={560} fullMap />
          </div>
        </div>
      )}

      <div className="hud-root">
        {/* TOP ROW */}
        <div className="hud-top">
          <div className="hud-minimap-wrap">
            <Minimap size={142} />
            <div className="minimap-label">
              <span>RADAR • {fps} FPS</span>
              <span>[M] MAP</span>
            </div>
            {/* Teammate roster — faint overlay, names + hp% */}
            <div className="squad-roster">
              <div className="roster-row you">
                <span className="roster-dot" />
                <span className="roster-name">{(career.playerName || 'OPERATOR')} (YOU)</span>
                <span className="roster-hp">{hud.hp}%</span>
              </div>
              {(minimapData.allies || []).map((a, i) => (
                <div className="roster-row" key={`${a.name}-${i}`}>
                  <span className="roster-dot ally" />
                  <span className="roster-name">{a.name}</span>
                  <span className="roster-hp">{a.hp ?? '—'}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* TDM Scoreboard Header */}
          <div className="tdm-score-bar">
            <div className="tdm-team blue">
              <span className="tdm-team-name">BLUE</span>
              <span className="tdm-team-score accent-blue">{hud.blueScore}</span>
            </div>
            <div className="tdm-center-timer">
              <div className="timer-digits">{hud.timerText}</div>
              <div className="timer-limit">LIMIT {hud.scoreLimit}</div>
            </div>
            <div className="tdm-team red">
              <span className="tdm-team-score accent-red">{hud.redScore}</span>
              <span className="tdm-team-name">RED</span>
            </div>
          </div>

          <div className="hud-top-right">
            <div className="hud-chips-row">
              <div className="hud-chip">
                <span className="chip-label">SCORE</span>
                <span className="chip-value accent-blue">{hud.playerScore}</span>
              </div>
              <div className="hud-chip">
                <span className="chip-label">K / D</span>
                <span className="chip-value">{hud.playerKills} / {hud.playerDeaths}</span>
              </div>
              {hud.streak >= 2 && (
                <div className="hud-chip" style={{ borderLeftColor: '#ef4444' }}>
                  <span className="chip-label">STREAK</span>
                  <span className="chip-value accent-red">{hud.streak}x</span>
                </div>
              )}
            </div>

            <div className="kill-feed">
              {killFeed.map((k) => (
                <div
                  key={k.id}
                  className={`kill-item ${k.team === 'RED' ? 'red' : ''} ${k.isHeadshot ? 'hs' : ''}`}
                >
                  {k.text}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CENTER CROSSHAIR */}
        {!hud.isScopeActive && (
          <div
            className={`crosshair style-${settings.crosshairStyle}`}
            style={{
              '--ch-color': settings.crosshairColor,
              '--ch-size': `${settings.crosshairSize}px`,
              '--ch-gap': `${chGap}px`,
            }}
          >
            <div className="ch-line ch-top" />
            <div className="ch-line ch-bottom" />
            <div className="ch-line ch-left" />
            <div className="ch-line ch-right" />
            <div className="ch-dot" />
            {hitmarker.active && (
              <div className={`hitmarker ${hitmarker.headshot ? 'headshot' : ''}`}>
                <span className="hm-diag hm-1" />
                <span className="hm-diag hm-2" />
                <span className="hm-diag hm-3" />
                <span className="hm-diag hm-4" />
              </div>
            )}
          </div>
        )}

        {hud.spawnProtected && <div className="spawn-prot-badge">SPAWN PROTECTION ACTIVE</div>}
        {!pointerLocked && (
          <div className="spawn-prot-badge" style={{ top: '8%', color: '#bae6fd' }}>
            CLICK SCREEN TO LOCK MOUSE AIM
          </div>
        )}
        {hud.bannerText && <div className="hud-banner">{hud.bannerText}</div>}
        {streakPopup && (
          <div key={streakPopup.id} className={`streak-popup tier-${Math.min(streakPopup.tier, 8)}`}>
            {streakPopup.text}
          </div>
        )}
        {hud.pickupPrompt && <div className="pickup-prompt">{hud.pickupPrompt}</div>}

        {/* HP readout — bottom, ~10% left of centre */}
        <div className="hp-readout">
          <span className="hp-tag">HP</span>
          <span className="hp-num" style={{ color: hpColor }}>{hud.hp}%</span>
          <span className="hp-stance">{hud.stance}</span>
        </div>

        {/* BOTTOM ROW — vitals left-of-center, weapon centre, kit right-of-center */}
        <div className="hud-bottom">
          {/* Equipment charges — compact icon circles, bottom ~10% right of centre */}
          <div className="nade-cluster">
            <div className="nade-orb frag" title="Frag grenade [5]">
              <span className="nade-glyph">✦</span>
              <span className="nade-key">5</span>
              <span className="nade-count">×{hud.equipment.frag}</span>
            </div>
            <div className="nade-orb smoke" title="Smoke grenade [6]">
              <span className="nade-glyph">◉</span>
              <span className="nade-key">6</span>
              <span className="nade-count">×{hud.equipment.smoke}</span>
            </div>
            <div className="nade-orb flash" title="Flashbang [7]">
              <span className="nade-glyph">✹</span>
              <span className="nade-key">7</span>
              <span className="nade-count">×{hud.equipment.flash}</span>
            </div>
          </div>

        </div>

        {switchToast && (
          <div className="weapon-switch-toast">{switchToast}</div>
        )}
      </div>
    </>
  );
}
