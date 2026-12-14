'use client';
import { WEAPONS_CONFIG, PRIMARY_WEAPONS, SKINS_CONFIG } from '../game/config.js';
import { useGameStore } from '../store/gameStore.js';

// In-match armory — weapon loadout station. Does NOT pause or reset the match.
export function ArmoryPanel({ onEquip, onClose }) {
  const showArmory = useGameStore((s) => s.showArmory);
  const career = useGameStore((s) => s.career);
  const hud = useGameStore((s) => s.hud);
  const setUIState = useGameStore((s) => s.setUIState);

  if (!showArmory) return null;

  const close = () => {
    setUIState({ showArmory: false });
    onClose?.();
  };

  const groups = [
    { title: 'PRIMARY WEAPON', ids: PRIMARY_WEAPONS },
    { title: 'SECONDARY', ids: ['pistol'] },
    { title: 'MELEE', ids: ['knife'] },
  ];

  const slotOf = (id) => {
    const c = WEAPONS_CONFIG[id].category;
    return c === 'secondary' ? 2 : c === 'melee' ? 3 : 1;
  };

  return (
    <div className="armory-backdrop">
      <div className="armory-panel">
        <div className="armory-header">
          <div>
            <div className="armory-title">TACTICAL ARMORY</div>
            <div className="armory-sub">LOADOUT STATION — MATCH CONTINUES • STAY SHARP</div>
          </div>
          <button className="btn-close armory-close" onClick={close}>✕</button>
        </div>

        <div className="armory-cols">
          {groups.map((g) => (
            <div className="armory-col" key={g.title}>
              <div className="armory-col-title">{g.title}</div>
              {g.ids.map((id) => {
                const w = WEAPONS_CONFIG[id];
                const unlocked = career.level >= w.unlockLevel;
                const slot = slotOf(id);
                const current = hud.slots?.[slot]?.id === id || hud.weaponId === id;
                const equipped = hud.slots?.[slot]?.id === id;
                return (
                  <button
                    key={id}
                    className={`armory-card ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}`}
                    disabled={!unlocked}
                    onClick={() => unlocked && onEquip?.(id)}
                  >
                    <div className="armory-card-top">
                      <span className="armory-card-name">{w.name}</span>
                      {equipped && <span className="armory-equipped-tag">EQUIPPED</span>}
                    </div>
                    <div className="armory-card-type">{w.type?.toUpperCase()}</div>
                    <div className="armory-card-stats">
                      <span>DMG <b>{w.damage}{w.pellets > 1 ? `×${w.pellets}` : ''}</b></span>
                      <span>RPM <b>{w.fireRate}</b></span>
                      <span>MAG <b>{w.magSize}</b></span>
                      <span>RNG <b>{w.range}m</b></span>
                    </div>
                    {!unlocked && (
                      <div className="armory-locked">UNLOCKS AT LEVEL {w.unlockLevel}</div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="armory-footer">
          <span className="armory-skin-note">
            SKIN: <strong>{SKINS_CONFIG[career.selectedSkin]?.name}</strong> — manage in PAUSE → WEAPON SKINS
          </span>
          <button className="btn-primary armory-done" onClick={close}>CLOSE [E / ESC]</button>
        </div>
      </div>
    </div>
  );
}
