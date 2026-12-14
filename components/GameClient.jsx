'use client';
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { GameEngine } from '../game/GameEngine.js';
import { MainMenu } from './MainMenu.jsx';
import { GameHUD } from './GameHUD.jsx';
import { Scoreboard } from './Scoreboard.jsx';
import { Settings } from './Settings.jsx';
import { WeaponInventory } from './WeaponInventory.jsx';
import { ArmoryPanel } from './ArmoryPanel.jsx';

export default function GameClient({ autoStart = false }) {
  const viewportRef = useRef(null);
  const engineRef = useRef(null);

  const hydrate = useGameStore((s) => s.hydrate);
  const hydrated = useGameStore((s) => s.hydrated);
  const gameState = useGameStore((s) => s.gameState);
  const showSettings = useGameStore((s) => s.showSettings);
  const showCustomization = useGameStore((s) => s.showCustomization);
  const career = useGameStore((s) => s.career);
  const deathInfo = useGameStore((s) => s.deathInfo);
  const gameOverInfo = useGameStore((s) => s.gameOverInfo);
  const showStats = useGameStore((s) => s.showStats);
  const deploy = useGameStore((s) => s.deploy);
  const setUIState = useGameStore((s) => s.setUIState);
  const resetCareer = useGameStore((s) => s.resetCareer);

  const [hitmarker, setHitmarker] = useState({ active: false, headshot: false });
  const [damageFlash, setDamageFlash] = useState(false);
  const [damageArrows, setDamageArrows] = useState([]);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!hydrated || !viewportRef.current) return;
    if (engineRef.current) return;

    const engine = new GameEngine(viewportRef.current, {
      onHitmarker: (headshot) => {
        setHitmarker({ active: true, headshot });
        setTimeout(() => setHitmarker({ active: false, headshot: false }), 110);
      },
      onPlayerDamage: (angle) => {
        setDamageFlash(true);
        setTimeout(() => setDamageFlash(false), 200);
        const id = `${Date.now()}-${Math.random()}`;
        setDamageArrows((prev) => [...prev, { id, angle }]);
        setTimeout(() => {
          setDamageArrows((prev) => prev.filter((a) => a.id !== id));
        }, 650);
      },
    });
    engineRef.current = engine;

    if (autoStart) {
      engine.deployMatch();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [hydrated, autoStart]);

  const acc = career.shotsFired > 0 ? Math.round((career.shotsHit / career.shotsFired) * 100) : 0;
  const kd = career.deaths > 0 ? (career.kills / career.deaths).toFixed(2) : career.kills.toFixed(2);

  return (
    <>
      <div ref={viewportRef} className="game-viewport" />

      <MainMenu
        onDeploy={() => engineRef.current?.deployMatch()}
        onResume={() => engineRef.current?.resume()}
      />

      {/* DEPLOYMENT LOADING SEQUENCE */}
      {deploy?.active && (
        <div className="deploy-screen">
          <div className="deploy-bg-grid" />
          <div className="deploy-content">
            <div className="deploy-brand">
              STRIKEZONE <span>3D</span>
            </div>
            <div className="deploy-title">{deploy.error ? 'DEPLOYMENT FAILED' : 'DEPLOYING TO ARENA'}</div>
            <div className="deploy-map">{deploy.mapName || 'SELECTING SECTOR'}</div>
            {deploy.error ? (
              <div className="deploy-error">
                <p>{deploy.error}</p>
                <button className="btn-primary" onClick={() => engineRef.current?.deployMatch()}>RETRY DEPLOYMENT</button>
              </div>
            ) : (
              <>
                <div className="deploy-bar-track">
                  <div className="deploy-bar-fill" style={{ width: `${Math.round((deploy.progress || 0) * 100)}%` }} />
                </div>
                <div className="deploy-meta">
                  <span className="deploy-status">{deploy.status || 'STANDING BY'}</span>
                  <span className="deploy-pct">{Math.round((deploy.progress || 0) * 100)}%</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <GameHUD
        hitmarker={hitmarker}
        damageFlash={damageFlash}
        damageArrows={damageArrows}
      />

      <Scoreboard />

      <Settings
        onApply={(s) => engineRef.current?.applySettings(s, useGameStore.getState().career)}
      />

      <WeaponInventory
        onEquipSkin={(skinId) => engineRef.current?.weapons.setSkin(skinId)}
      />

      <ArmoryPanel
        onEquip={(id) => engineRef.current?.equipArmoryWeapon(id)}
        onClose={() => engineRef.current?.closeArmory()}
      />

      {/* PAUSE MENU — borderless overlay, game stays visible behind */}
      {gameState === 'PAUSED' && !showSettings && !showCustomization && !showStats && (
        <div className="pause-overlay">
          <div className="pause-title">PAUSED</div>
          <div className="pause-actions">
            <button className="pause-btn primary" onClick={() => engineRef.current?.resume()}>RESUME</button>
            <button className="pause-btn" onClick={() => engineRef.current?.deployMatch()}>RESTART MATCH</button>
            <button className="pause-btn" onClick={() => setUIState({ showSettings: true })}>SETTINGS</button>
            <button className="pause-btn" onClick={() => engineRef.current?.openMainMenuPreserveMatch()}>MAIN MENU</button>
            <button className="pause-btn danger" onClick={() => engineRef.current?.quitToMenu()}>END MATCH</button>
          </div>
          <div className="pause-hint">ESC TO RESUME</div>
        </div>
      )}

      {/* DEATH SCREEN — cinematic, fully automatic respawn, no button */}
      {gameState === 'DEAD' && deathInfo && (
        <div className={`death-screen ${deathInfo.phase === 'RESUMING' ? 'resuming' : ''}`}>
          <div className="death-vignette" />
          <div className="death-scanlines" />
          <div className="death-content">
            <div className="death-kicker">HOSTILE CONTACT</div>
            <div className="death-title">{(career.playerName || 'OPERATOR')} ELIMINATED</div>
            <div className="death-byline">
              <span className="death-by">ELIMINATED BY</span>
              <span className="death-killer accent-red">{deathInfo.killer}</span>
            </div>
            <div className="death-mini-stats">
              <span>K <b>{deathInfo.kills}</b></span>
              <span>D <b>{deathInfo.deaths}</b></span>
              <span>PTS <b>{deathInfo.score}</b></span>
            </div>
            {deathInfo.phase === 'RESUMING' ? (
              <div className="death-resuming">REDEPLOYING<span className="death-dots">...</span></div>
            ) : deathInfo.phase === 'COUNTDOWN' ? (
              <div className="death-countdown" key={deathInfo.countdown}>
                <div className="death-count-num">{deathInfo.countdown}</div>
                <div className="death-count-label">AUTO RESPAWN</div>
              </div>
            ) : (
              <div className="death-countdown">
                <div className="death-count-num death-count-small">DOWN</div>
                <div className="death-count-label">K.I.A.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MATCH RESULT — cinematic victory / defeat */}
      {gameState === 'GAMEOVER' && gameOverInfo && (
        <div className={`result-screen ${gameOverInfo.won ? 'victory' : 'defeat'}`}>
          <div className="result-bg-grid" />
          <div className="result-content">
            <div className="result-kicker">{gameOverInfo.won ? 'MISSION COMPLETE' : 'MISSION FAILED'}</div>
            <h1 className={`result-title ${gameOverInfo.won ? 'victory' : 'defeat'}`}>
              {gameOverInfo.won ? 'VICTORY' : 'DEFEAT'}
            </h1>
            <div className="result-scoreline">
              <span className="accent-blue">BLUE {gameOverInfo.blueScore}</span>
              <span className="result-score-sep">—</span>
              <span className="accent-red">{gameOverInfo.redScore} RED</span>
            </div>
            {gameOverInfo.mvpName && (
              <div className="result-mvp">MATCH MVP — <b>{gameOverInfo.mvpName}</b></div>
            )}

            <div className="result-stats-grid">
              <div className="stat-tile"><span className="stat-lbl">SCORE</span><span className="stat-val accent-blue">{gameOverInfo.score}</span></div>
              <div className="stat-tile"><span className="stat-lbl">KILLS</span><span className="stat-val">{gameOverInfo.kills}</span></div>
              <div className="stat-tile"><span className="stat-lbl">DEATHS</span><span className="stat-val">{gameOverInfo.deaths}</span></div>
              <div className="stat-tile"><span className="stat-lbl">ASSISTS</span><span className="stat-val">{gameOverInfo.assists}</span></div>
              <div className="stat-tile"><span className="stat-lbl">HEADSHOTS</span><span className="stat-val accent-red">{gameOverInfo.headshots}</span></div>
              <div className="stat-tile"><span className="stat-lbl">K/D</span><span className="stat-val">{gameOverInfo.deaths > 0 ? (gameOverInfo.kills / gameOverInfo.deaths).toFixed(2) : gameOverInfo.kills.toFixed(2)}</span></div>
            </div>

            {gameOverInfo.roster && (
              <div className="result-roster">
                <div className="result-roster-title">FINAL STANDINGS</div>
                <div className="result-roster-cols">
                  {['BLUE', 'RED'].map((team) => (
                    <table key={team} className={`sb-table result-table ${team.toLowerCase()}`}>
                      <thead>
                        <tr><th>OPERATOR</th><th>K</th><th>D</th><th>A</th><th>HS</th><th>PTS</th></tr>
                      </thead>
                      <tbody>
                        {gameOverInfo.roster.filter((r) => r.team === team)
                          .sort((a, b) => b.score - a.score)
                          .map((r) => (
                            <tr key={r.id} className={`${r.isPlayer ? 'is-player' : ''} ${r.isMvp ? 'is-mvp' : ''}`}>
                              <td className="sb-name">
                                {r.isMvp && <span className="sb-mvp-tag">MVP</span>}
                                {r.name}
                              </td>
                              <td>{r.kills}</td><td>{r.deaths}</td><td>{r.assists}</td>
                              <td>{r.headshots}</td><td className="sb-score">{r.score}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  ))}
                </div>
              </div>
            )}

            <div className="result-footer">
              <span className="result-xp">+{gameOverInfo.xpEarned} XP EARNED</span>
              <div className="result-actions">
                <button className="btn-secondary" onClick={() => engineRef.current?.quitToMenu()}>MAIN MENU</button>
                <button className="btn-primary" onClick={() => engineRef.current?.deployMatch()}>PLAY AGAIN</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CAREER STATISTICS MODAL */}
      {showStats && (
        <div className="modal-backdrop settings-mono">
          <div className="panel-card settings-plain">
            <div className="panel-header">
              <h2>CAREER STATISTICS</h2>
              <button className="btn-close" onClick={() => setUIState({ showStats: false })}>✕</button>
            </div>
            <div className="go-stats-grid">
              <div className="stat-tile"><span className="stat-lbl">HIGH SCORE</span><span className="stat-val accent-blue">{career.highScore}</span></div>
              <div className="stat-tile"><span className="stat-lbl">KILLS</span><span className="stat-val">{career.kills}</span></div>
              <div className="stat-tile"><span className="stat-lbl">DEATHS</span><span className="stat-val">{career.deaths}</span></div>
              <div className="stat-tile"><span className="stat-lbl">LIFETIME K/D</span><span className="stat-val">{kd}</span></div>
              <div className="stat-tile"><span className="stat-lbl">ACCURACY</span><span className="stat-val">{acc}%</span></div>
              <div className="stat-tile"><span className="stat-lbl">HEADSHOTS</span><span className="stat-val accent-red">{career.headshots}</span></div>
              <div className="stat-tile"><span className="stat-lbl">BEST STREAK</span><span className="stat-val">{career.bestStreak}</span></div>
              <div className="stat-tile"><span className="stat-lbl">MATCHES</span><span className="stat-val">{career.matchesPlayed}</span></div>
              <div className="stat-tile"><span className="stat-lbl">WINS</span><span className="stat-val accent-blue">{career.wins}</span></div>
            </div>
            <div className="settings-footer">
              <button className="btn-danger" onClick={resetCareer}>RESET DATA</button>
              <button className="btn-primary" onClick={() => setUIState({ showStats: false })}>CLOSE</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
