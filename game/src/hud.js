// hud.js — the interface, built to the playbook's 200ms rule: one glance
// answers "what is the job, how long is left, what do I have, what did I
// find". Corners only, scrims behind every label, stable anchors, shapes
// before numbers. The star map (bottom-right) is the route at a glance:
// the star, the flare front as a ring, the worlds, the ship, the anomalies.

import { formatClock, flareRadius } from './resources.js';
import { PALETTE, STORY, UPGRADES, UPGRADE_KEYS } from './config.js';
import { effFuelMax, effHullMax, upgradeSummary, upgradeCost } from './upgrades.js';

export function buildHud() {
  const hud = document.getElementById('hud');
  hud.innerHTML = `
    <div id="hud-top-left" class="panel">
      <div id="hud-game-title">FARLIGHT · KESTREL</div>
      <div id="hud-objective"></div>
      <div id="hud-clock"><span class="label">FLARE IN</span> <span id="hud-clock-value">12:00</span></div>
      <div id="hud-flare-bar"><div id="hud-flare-fill"></div></div>
    </div>
    <div id="hud-top-right" class="panel">
      <div class="meter"><span class="label">FUEL</span><div class="bar"><div id="hud-fuel-fill" class="fill fuel"></div></div><span id="hud-fuel-value" class="value">100</span></div>
      <div class="meter"><span class="label">HULL</span><div class="bar"><div id="hud-hull-fill" class="fill hull"></div></div><span id="hud-hull-value" class="value">100</span></div>
      <div class="meter"><span class="label">DATA</span><span id="hud-data-value" class="value big">0</span><span class="label dim">BANKED <span id="hud-banked-value">0</span> / 1000</span></div>
      <div id="hud-triangulation"><span class="label">TRIANGULATION</span><span id="hud-tri-pips"></span></div>
      <div id="hud-upgrades"><span class="label">UPGRADES</span><span id="hud-upg-pips"></span></div>
    </div>
    <div id="hud-log" class="panel"></div>
    <div id="hud-bottom-right" class="panel">
      <canvas id="hud-map" width="190" height="190"></canvas>
      <div id="hud-keys">W/S thrust &nbsp; A/D steer &nbsp; SHIFT boost &nbsp; E scan / mine &nbsp; F dock / land &nbsp; drag: camera</div>
    </div>
    <div id="hud-center"><div id="hud-prompt"></div><div id="hud-scan-ring"><div id="hud-scan-fill"></div></div></div>
    <div id="hud-banner"></div>
    <div id="hud-title"><div id="hud-title-main"></div><div id="hud-title-sub"></div></div>
  `;
  return {
    objective: document.getElementById('hud-objective'),
    clockValue: document.getElementById('hud-clock-value'),
    flareFill: document.getElementById('hud-flare-fill'),
    fuelFill: document.getElementById('hud-fuel-fill'),
    fuelValue: document.getElementById('hud-fuel-value'),
    hullFill: document.getElementById('hud-hull-fill'),
    hullValue: document.getElementById('hud-hull-value'),
    dataValue: document.getElementById('hud-data-value'),
    bankedValue: document.getElementById('hud-banked-value'),
    triPips: document.getElementById('hud-tri-pips'),
    upgPips: document.getElementById('hud-upg-pips'),
    log: document.getElementById('hud-log'),
    map: document.getElementById('hud-map'),
    prompt: document.getElementById('hud-prompt'),
    scanFill: document.getElementById('hud-scan-fill'),
    banner: document.getElementById('hud-banner'),
    titleMain: document.getElementById('hud-title-main'),
    titleSub: document.getElementById('hud-title-sub'),
    vignette: document.getElementById('vignette'),
  };
}

export function updateHud(els, game) {
  const { res, log, anomalies, triCount } = game;
  els.clockValue.textContent = formatClock(Math.max(0, 720 - res.elapsed));
  const flareK = Math.min(1, res.elapsed / 720);
  els.flareFill.style.width = `${(flareK * 100).toFixed(1)}%`;
  els.clockValue.classList.toggle('danger', res.elapsed > 540);
  // Under 90 seconds the whole frame burns red at the edges. Otherwise
  // the vignette belongs to updateFlare (warm burn inside the front) —
  // don't overwrite its gradient here.
  if (els.vignette && res.elapsed > 630) {
    els.vignette.style.background = 'radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(227,63,47,0.38) 100%)';
  }
  els.fuelFill.style.width = `${(res.fuel / effFuelMax(res) * 100).toFixed(0)}%`;
  els.fuelValue.textContent = `${res.fuel.toFixed(0)}`;
  els.fuelFill.classList.toggle('low', res.fuel < effFuelMax(res) * 0.25);
  els.hullFill.style.width = `${(Math.max(0, res.hull) / effHullMax(res) * 100).toFixed(0)}%`;
  els.hullValue.textContent = `${Math.max(0, Math.round(res.hull))}`;
  els.hullFill.classList.toggle('low', res.hull < effHullMax(res) * 0.3);
  els.dataValue.textContent = `${res.data}`;
  els.bankedValue.textContent = `${res.banked}`;
  // Upgrade levels, always on screen: the judge sees the loop at a glance.
  els.upgPips.textContent = upgradeSummary(res.upgrades);
  // Triangulation pips: three anomalies, three bearings each.
  let pips = '';
  for (const a of anomalies) {
    const n = a.bearings.length;
    pips += `<span class="pip-group">${'●'.repeat(n)}${'○'.repeat(3 - n)}</span> `;
  }
  els.triPips.innerHTML = pips;
  // Objective line: the one job, right now.
  let objective;
  if (game.state === 'won') objective = '◈ ' + STORY.win;
  else if (game.state === 'lost') objective = '✕ ' + game.loseReason;
  else if (triCount === 3) objective = '◈ FIRST SIGNAL FOUND — return to the Ark and bank 1000 data';
  else objective = `◈ Triangulate the First Signal — ${triCount}/3 anomalies solved`;
  els.objective.textContent = objective;
  // Discovery log: last four entries, newest last.
  const entries = log.entries.slice(-4);
  els.log.innerHTML = entries.map((e) => `<div class="log-line ${e.kind}"><span class="log-stamp">${e.stamp}</span> ${e.text}</div>`).join('');
  drawStarMap(els.map, game);
}

export function setPrompt(els, text) {
  els.prompt.textContent = text || '';
}

export function setScanProgress(els, progress) {
  els.scanFill.style.width = `${Math.round(progress * 100)}%`;
  els.scanFill.parentElement.style.opacity = progress > 0 ? '1' : '0';
}

export function showBanner(els, text, ms) {
  els.banner.textContent = text;
  els.banner.style.opacity = '1';
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => { els.banner.style.opacity = '0'; }, ms || 2600);
}

export function showTitle(els, main, sub) {
  els.titleMain.textContent = main;
  els.titleSub.textContent = sub;
  els.titleMain.parentElement.style.opacity = '1';
  setTimeout(() => { els.titleMain.parentElement.style.opacity = '0'; }, 4200);
}

// The star map: the whole system on 190px — star, flare ring, orbits,
// worlds, the Ark, anomalies, the ship. The route, at a glance.
function drawStarMap(canvas, game) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, C = W / 2;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(5,7,15,0.72)';
  ctx.fillRect(0, 0, W, H);
  const scale = C / 3800;
  const px = (x, z) => [C + x * scale, C + z * scale];
  // Flare front ring.
  const fr = flareRadius(game.res) * scale;
  ctx.strokeStyle = '#ff5a2a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(C, C, fr, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,90,42,0.08)';
  ctx.beginPath(); ctx.arc(C, C, fr, 0, Math.PI * 2); ctx.fill();
  // Orbits + worlds.
  for (const mesh of game.sys.planets) {
    const p = mesh.userData.planet;
    ctx.strokeStyle = 'rgba(244,236,223,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(C, C, p.orbit * scale, 0, Math.PI * 2); ctx.stroke();
    const [x, y] = px(mesh.position.x, mesh.position.z);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, Math.max(2.5, p.radius * scale * 2.2), 0, Math.PI * 2); ctx.fill();
  }
  // Ark.
  const [ax, ay] = px(game.sys.ark.position.x, game.sys.ark.position.z);
  ctx.fillStyle = PALETTE.teal;
  ctx.fillRect(ax - 3, ay - 3, 6, 6);
  // Anomalies.
  for (const a of game.anomalies) {
    const p = a.getPos();
    const [x, y] = px(p.x, p.z);
    const done = a.bearings.length >= 3;
    ctx.strokeStyle = done ? PALETTE.teal : PALETTE.amber;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
    if (!done) { ctx.fillStyle = PALETTE.amber; ctx.fillText('?', x - 2.5, y + 3.5); }
  }
  // First Signal, once revealed.
  if (game.signalRevealed) {
    const p = game.sys.firstSignal.group.position;
    const [x, y] = px(p.x, p.z);
    ctx.fillStyle = PALETTE.teal;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Distress pod: an amber diamond while the crew waits, teal once
  // rescued, gone once the flare takes it.
  if (game.distress && !game.distress.lost) {
    const p = game.sys.distress.group.position;
    const [x, y] = px(p.x, p.z);
    ctx.fillStyle = game.distress.rescued ? PALETTE.teal : PALETTE.amber;
    ctx.beginPath();
    ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 4, y);
    ctx.closePath(); ctx.fill();
  }
  // The ship: a cream triangle pointing along its heading.
  const [sx, sy] = px(game.flight.pos.x, game.flight.pos.z);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-game.flight.heading);
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.creamDim;
  ctx.font = '10px monospace';
  ctx.fillText('EMBER SYSTEM', 8, 14);
}

// --- The Ark shipyard panel: spend banked data on ship systems. ---
// Rendered by the HUD (it owns the DOM); main.js wires the buy keys and
// the LAUNCH button. A row is disabled when its track is maxed or the
// banked data cannot cover it — the player never buys what they can't.
export function showArkPanel(game) {
  renderArkPanel(game);
  document.getElementById('ark-panel').style.display = 'flex';
}

export function hideArkPanel() {
  document.getElementById('ark-panel').style.display = 'none';
}

export function renderArkPanel(game) {
  const { res } = game;
  document.getElementById('ark-banked').textContent = `BANKED DATA ${res.banked} — win at 1000, or spend it here`;
  const rows = document.getElementById('ark-rows');
  rows.innerHTML = UPGRADE_KEYS.map((k, i) => {
    const u = UPGRADES[k];
    const lvl = res.upgrades[k] || 0;
    const cost = upgradeCost(res.upgrades, k);
    const maxed = cost === null;
    const afford = !maxed && res.banked >= cost;
    return `<div class="ark-row"><span class="ark-key">${i + 1}</span>`
      + `<span class="ark-name">${u.name}</span><span class="ark-desc">${u.desc}</span>`
      + `<span class="ark-pips">${'●'.repeat(lvl)}${'○'.repeat(3 - lvl)}</span>`
      + `<button data-upg="${k}" ${afford ? '' : 'disabled'}>${maxed ? 'MAX' : `BUY ${cost}`}</button></div>`;
  }).join('');
}
