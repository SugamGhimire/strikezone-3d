'use client';
import { useGameStore } from '../store/gameStore.js';
import { MAPS_CONFIG } from '../game/config.js';

function kd(k, d) {
  return d > 0 ? (k / d).toFixed(2) : k.toFixed(2);
}

export function Scoreboard() {
  const showScoreboard = useGameStore((s) => s.showScoreboard);
  const scoreboard = useGameStore((s) => s.scoreboard);
  const hud = useGameStore((s) => s.hud);
  const settings = useGameStore((s) => s.settings);

  if (!showScoreboard) return null;

  const blueTeam = scoreboard.filter((e) => e.team === 'BLUE').sort((a, b) => b.score - a.score);
  const redTeam = scoreboard.filter((e) => e.team === 'RED').sort((a, b) => b.score - a.score);
  const mvp = [...blueTeam, ...redTeam].reduce((m, e) => (!m || e.score > m.score ? e : m), null);

  const renderRows = (list) =>
    list.map((e) => {
      const isMvp = mvp && e.id === mvp.id;
      return (
        <tr key={e.id} className={`${e.isPlayer ? 'is-player' : ''} ${isMvp ? 'is-mvp' : ''}`}>
          <td className="sb-name">
            {isMvp && <span className="sb-mvp-tag">MVP</span>}
            {e.isPlayer && <span className="sb-you-tag">YOU</span>}
            {e.name}
          </td>
          <td>{e.kills}</td>
          <td>{e.deaths}</td>
          <td>{e.assists}</td>
          <td>{e.headshots ?? 0}</td>
          <td className="sb-score">{e.score}</td>
          <td>{kd(e.kills, e.deaths)}</td>
        </tr>
      );
    });

  const TeamBlock = ({ title, cls, list, score }) => (
    <div className={`sb-team ${cls}`}>
      <div className="sb-team-head">
        <span className="sb-team-label">{title}</span>
        <span className="sb-team-score">{score}</span>
      </div>
      <table className="sb-table">
        <thead>
          <tr>
            <th>OPERATOR</th><th>K</th><th>D</th><th>A</th><th>HS</th><th>PTS</th><th>K/D</th>
          </tr>
        </thead>
        <tbody>{renderRows(list)}</tbody>
      </table>
    </div>
  );

  return (
    <div className="sb-overlay">
      <div className="sb-panel">
        <div className="sb-header">
          <div className="sb-header-left">
            <div className="sb-title">TEAM DEATHMATCH</div>
            <div className="sb-sub">
              {MAPS_CONFIG[settings.mapId]?.name || 'IRON DOCKYARD'} • EXPERT AI • FIRST TO {hud.scoreLimit}
            </div>
          </div>
          <div className="sb-score-center">
            <span className="sb-blue">{hud.blueScore}</span>
            <span className="sb-timer">{hud.timerText}</span>
            <span className="sb-red">{hud.redScore}</span>
          </div>
        </div>

        <div className="sb-teams">
          <TeamBlock title="BLUE TEAM" cls="blue" list={blueTeam} score={hud.blueScore} />
          <div className="sb-vs">VS</div>
          <TeamBlock title="RED TEAM" cls="red" list={redTeam} score={hud.redScore} />
        </div>

        <div className="sb-footer">HOLD [TAB] TO VIEW — RELEASE TO RESUME</div>
      </div>
    </div>
  );
}
