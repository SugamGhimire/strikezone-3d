// Download selected Mixkit SFX previews (Mixkit License: free for commercial use, no attribution required)
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public', 'audio');
const BASE = 'https://assets.mixkit.co/active_storage/sfx';

// id -> filename
const FILES = {
  // weapon handling / reload
  '1668': 'wpn-move.mp3',      // Handgun movement
  '1664': 'wpn-release.mp3',   // Handgun release
  '1660': 'wpn-empty.mp3',     // Handgun click
  '1659': 'reload-pump.mp3',   // Shotgun pump
  '1665': 'reload-pump-hard.mp3', // Shotgun hard pump
  '1666': 'reload-pump-long.mp3', // Shotgun long pump
  '1674': 'reload-cylinder.mp3',  // Revolver chamber spin
  '2169': 'melee-slash.mp3',   // Fight with wooden weapons
  '1662': 'shot-game.mp3',     // Game gun shot (extra punchy shot)
  // explosions
  '1694': 'expl-short.mp3',
  '1700': 'expl-echo.mp3',
  '1690': 'expl-distant.mp3',
  '1702': 'expl-war.mp3',
  '2809': 'expl-battle.mp3',
  '2777': 'expl-massive.mp3',
  '2782': 'expl-afar.mp3',
  '1693': 'expl-shatter.mp3',
  // bullet impacts
  '2182': 'imp-wood.mp3',
  '2774': 'imp-metal.mp3',
  '833': 'imp-metal2.mp3',
  '2183': 'imp-glass.mp3',
  '2150': 'imp-blow.mp3',
  '2655': 'imp-fast.mp3',
  '2180': 'imp-exciting.mp3',
  '2909': 'imp-cool.mp3',
  // bullet whizz / whoosh
  '1490': 'whizz-fast.mp3',
  '1489': 'whizz-air.mp3',
  '1492': 'whizz-cine.mp3',
  '1474': 'whizz-wind.mp3',
  '2919': 'whizz-hit.mp3',
  // footsteps
  '532': 'step-grass.mp3',
  '1921': 'step-grass2.mp3',
  '1922': 'step-grass-heavy.mp3',
  '542': 'step-pavement.mp3',
  '1230': 'step-forest.mp3',
  '533': 'step-woods.mp3',
  '1269': 'step-stones.mp3',
  '1274': 'step-road.mp3',
  '543': 'step-tunnel.mp3',
  '534': 'step-soft.mp3',
  '540': 'step-waste.mp3',
  '1236': 'step-run-forest.mp3',
  // UI
  '1109': 'ui-select.mp3',
  '2568': 'ui-click.mp3',
  '1113': 'ui-close.mp3',
  '1110': 'ui-error.mp3',
  '221': 'ui-positive.mp3',
  '2997': 'ui-mouse.mp3',
  '269': 'ui-quickwin.mp3',
  '2858': 'ui-lock.mp3',
  '1124': 'ui-bubble.mp3',
  '2857': 'ui-lockfast.mp3',
  '1131': 'ui-tool.mp3',
  // confirmations / stingers
  '2900': 'sting-impact.mp3',
  '2293': 'music-fanfare.mp3',
  '2291': 'music-eerie.mp3',
  '786': 'music-suspense.mp3',
  '462': 'amb-cheer.mp3',
  '498': 'death-thud.mp3',
  '563': 'death-drum.mp3',
  // ambience
  '2930': 'amb-city.mp3',
  '2744': 'amb-drone.mp3',
  '1213': 'amb-forest.mp3',
  '447': 'amb-office.mp3',
};

const entries = Object.entries(FILES);
let done = 0, failed = [];
function next() {
  if (done >= entries.length) {
    console.log('DONE. failed:', failed);
    return;
  }
  const [id, name] = entries[done++];
  const url = `${BASE}/${id}/${id}-preview.mp3`;
  const out = path.join(OUT, name);
  if (fs.existsSync(out) && fs.statSync(out).size > 3000) { next(); return; }
  try {
    execSync(`curl -sL -A "Mozilla/5.0" -o "${out}" "${url}"`);
    const sz = fs.existsSync(out) ? fs.statSync(out).size : 0;
    if (sz < 3000) { failed.push(id + ':' + name); fs.existsSync(out) && fs.unlinkSync(out); }
    console.log(name, sz);
  } catch (e) { failed.push(id + ':' + name); }
  setTimeout(next, 120);
}
next();
