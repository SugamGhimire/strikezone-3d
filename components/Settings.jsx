'use client';
import { useGameStore } from '../store/gameStore.js';

function Section({ title, children }) {
  return (
    <div className="settings-section">
      <div className="settings-section-title">{title}</div>
      <div className="settings-section-grid">{children}</div>
    </div>
  );
}

export function Settings({ onApply }) {
  const showSettings = useGameStore((s) => s.showSettings);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setUIState = useGameStore((s) => s.setUIState);

  if (!showSettings) return null;

  const close = () => {
    onApply?.(useGameStore.getState().settings);
    setUIState({ showSettings: false });
  };

  return (
    <div className="modal-backdrop settings-mono">
      <div className="panel-card wide-card settings-plain">
        <div className="panel-header">
          <h2>SETTINGS</h2>
          <button className="btn-close" onClick={close}>✕</button>
        </div>

        <div className="settings-sections">
          <Section title="SOUND">
            <div className="setting-row">
              <label>Master Volume <span>{settings.masterVolume ?? 80}%</span></label>
              <input
                type="range" min="0" max="100" step="5"
                value={settings.masterVolume ?? 80}
                onChange={(e) => updateSettings({ masterVolume: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="setting-row">
              <label>Music & Stingers <span>{settings.musicVolume}%</span></label>
              <input
                type="range" min="0" max="100" step="5"
                value={settings.musicVolume}
                onChange={(e) => updateSettings({ musicVolume: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="setting-row">
              <label>Sound Effects <span>{settings.sfxVolume}%</span></label>
              <input
                type="range" min="0" max="100" step="5"
                value={settings.sfxVolume}
                onChange={(e) => updateSettings({ sfxVolume: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="setting-row setting-row-inline">
              <label>Mute All Audio</label>
              <input
                type="checkbox"
                checked={settings.muted}
                onChange={(e) => updateSettings({ muted: e.target.checked })}
              />
            </div>
          </Section>

          <Section title="VIDEO">
            <div className="setting-row">
              <label>Graphics Quality</label>
              <select
                value={settings.quality}
                onChange={(e) => updateSettings({ quality: e.target.value })}
              >
                <option value="low">Low (Max FPS)</option>
                <option value="medium">Medium (Shadows + Bloom)</option>
                <option value="high">High (PBR + Post-FX)</option>
                <option value="ultra">Ultra (Full Rain + 2x DPR)</option>
              </select>
            </div>
            <div className="setting-row">
              <label>Field of View (FOV) <span>{settings.fov}°</span></label>
              <input
                type="range" min="65" max="105" step="1"
                value={settings.fov}
                onChange={(e) => updateSettings({ fov: parseInt(e.target.value, 10) })}
              />
            </div>
          </Section>

          <Section title="CONTROLS">
            <div className="setting-row">
              <label>Mouse Sensitivity <span>{settings.sensitivity.toFixed(1)}</span></label>
              <input
                type="range" min="0.2" max="3.0" step="0.1"
                value={settings.sensitivity}
                onChange={(e) => updateSettings({ sensitivity: parseFloat(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <label>Crosshair Style</label>
              <select
                value={settings.crosshairStyle}
                onChange={(e) => updateSettings({ crosshairStyle: e.target.value })}
              >
                <option value="cross">Tactical Cross</option>
                <option value="tcross">T-Cross</option>
                <option value="dot">Precision Dot</option>
              </select>
            </div>
            <div className="setting-row">
              <label>Crosshair Color</label>
              <select
                value={settings.crosshairColor}
                onChange={(e) => updateSettings({ crosshairColor: e.target.value })}
              >
                <option value="#38bdf8">Tactical Cyan</option>
                <option value="#22c55e">Laser Green</option>
                <option value="#ef4444">Crimson Red</option>
                <option value="#facc15">Amber Gold</option>
                <option value="#ffffff">Pure White</option>
              </select>
            </div>
          </Section>

          <Section title="MATCH">
            <div className="setting-row">
              <label>Team Size (per side) <span>{settings.teamSize}v{settings.teamSize}</span></label>
              <input
                type="range" min="2" max="6" step="1"
                value={settings.teamSize}
                onChange={(e) => updateSettings({ teamSize: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="setting-row">
              <label>Score Limit <span>{settings.scoreLimit} kills</span></label>
              <input
                type="range" min="15" max="100" step="5"
                value={settings.scoreLimit}
                onChange={(e) => updateSettings({ scoreLimit: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="setting-row setting-row-inline">
              <label>Friendly Fire</label>
              <input
                type="checkbox"
                checked={settings.friendlyFire}
                onChange={(e) => updateSettings({ friendlyFire: e.target.checked })}
              />
            </div>
          </Section>
        </div>

        <div className="settings-footer">
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="btn-secondary"
              onClick={() => {
                onApply?.(useGameStore.getState().settings);
                setUIState({ showSettings: false, showStats: true });
              }}
            >
              STATISTICS
            </button>
            <button
              className="btn-secondary"
              onClick={() => {
                if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
                else document.exitFullscreen?.().catch(() => {});
              }}
            >
              FULLSCREEN
            </button>
          </div>
          <button className="btn-primary" onClick={close}>APPLY & CLOSE</button>
        </div>
      </div>
    </div>
  );
}
