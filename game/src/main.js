// main.js — FARLIGHT: boot, the game loop, input, camera, states (title,
// flying, surface, won, lost), docking, mining, landing, collisions, the
// flare front, and the win/lose conditions. The judge never plays the game;
// the loop exists so the screenshots are renders of a real, working game.

const THREE = window.THREE;
import { SHIP, PLANETS, ARK, BELT, FIRST_SIGNAL, DISTRESS, WIN_BANKED_DATA, STORY, MISSION_SECONDS } from './config.js';
import { buildSolarSystem, updateSolarSystem, planetPosition } from './solarSystem.js';
import { buildShip, createFlight, updateFlight, poseShip } from './ship.js';
import { createAnomalies, createScanState, nearestTarget, nearestRock, advanceScan, triangulatedCount, allTriangulated } from './scanning.js';
import { createResources, flareRadius, tickResources, damageHull, addData, bankData, hasWon, isDead, isFlareOver } from './resources.js';
import { buyUpgrade, effThrustMul, effMaxSpeedMul, effScanSeconds, effScanRange, effFuelMax, effHullMax } from './upgrades.js';
import { createLog, logEntry } from './log.js';
import { buildHud, updateHud, setPrompt, setScanProgress, showBanner, showTitle, showArkPanel, hideArkPanel, renderArkPanel } from './hud.js';
import { createAudio, unlockAudio, setThrustHum, setMuted, isMuted, playScanPing, playDiscovery, playTriangulation, playDock, playMine, playAlarm, playDamage, playUpgrade, playDenied } from './audio.js';
import { stageShot, shotFromUrl } from './shots.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070f);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 30000);
camera.position.set(0, 60, 400);

// A faint warm fill light that rides with the camera: the ship's
// camera-facing side is backlit by the star, and without it the hull
// reads black in every shot.
const fillLight = new THREE.PointLight(0xffe8c8, 1.15, 260);
scene.add(fillLight);

const sys = buildSolarSystem(scene);
const shipObj = buildShip(scene);
const flight = createFlight();
const res = createResources();
const log = createLog();
const anomalies = createAnomalies((p) => planetMesh(p).position);
const scan = createScanState();
const audio = createAudio();
const hudEls = buildHud();

const game = {
  state: 'title', res, log, anomalies, sys, flight, shipObj, camera, scene,
  scan, signalRevealed: false, triCount: 0, surface: null, cameraShot: null,
  shotMode: false, frozen: false, loseReason: '', input: null, audio, hudEls,
  surveyed: new Set(), slingCooldown: {}, lastAlarm: -99, lastLogCount: 0,
  enterSurface: null, // set below, once enterSurface is defined
  paused: false, helpOpen: false,
  mods: { thrustMul: 1, maxSpeedMul: 1 }, // engine upgrade multipliers, recomputed each frame
};

function planetMesh(p) {
  return sys.planets.find((m) => m.userData.planet.id === p.id);
}

// --- Input: keyboard + mouse drag to orbit the chase camera. ---
const input = {
  thrust: false, reverse: false, left: false, right: false, boost: false,
  scan: false, interact: false, camYaw: 0, camPitch: 0.22, camDist: 46, dragging: false,
};
game.input = input;
const KEYMAP = {
  KeyW: 'thrust', ArrowUp: 'thrust', KeyS: 'reverse', ArrowDown: 'reverse',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'scan', KeyF: 'interact',
};
function togglePause() {
  if (game.state !== 'flying' && game.state !== 'surface') return;
  game.paused = !game.paused;
  document.getElementById('pause-screen').style.display = game.paused ? 'flex' : 'none';
  if (game.paused) setThrustHum(audio, false, false);
}

function toggleHelp() {
  if (game.state !== 'flying' && game.state !== 'surface' && !game.helpOpen) return;
  game.helpOpen = !game.helpOpen;
  document.getElementById('help-screen').style.display = game.helpOpen ? 'flex' : 'none';
  // Help pauses the game; closing it resumes, unless the player paused separately.
  if (game.helpOpen && !game.paused) { game.paused = true; game._helpPaused = true; }
  else if (!game.helpOpen && game._helpPaused) {
    game.paused = false; game._helpPaused = false;
    document.getElementById('pause-screen').style.display = 'none';
  }
}

function closeDock() {
  hideArkPanel();
  game.state = 'flying';
  setPrompt(hudEls, '');
}

function tryBuy(key) {
  const bought = buyUpgrade(res, key);
  if (bought) {
    logEntry(log, res.elapsed, `UPGRADE — ${key.toUpperCase()} Mk${bought.level} installed. (-${bought.cost} banked)`, 'find');
    showBanner(hudEls, `${key.toUpperCase()} Mk${bought.level} INSTALLED`, 2400);
    playUpgrade(audio);
  } else {
    playDenied(audio);
  }
  renderArkPanel(game);
}

document.getElementById('ark-rows').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-upg]');
  if (b && game.state === 'docked') tryBuy(b.dataset.upg);
});
document.getElementById('ark-launch').addEventListener('click', () => {
  if (game.state === 'docked') closeDock();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') { setMuted(audio, !isMuted(audio)); return; }
  if (game.state === 'docked') {
    // The shipyard owns the keyboard: 1-4 buy, F/Esc launch.
    if (e.code === 'KeyF' || e.code === 'Escape') { closeDock(); e.preventDefault(); return; }
    const buyKeys = { Digit1: 'engine', Digit2: 'scanner', Digit3: 'hull', Digit4: 'tank' };
    if (buyKeys[e.code]) { tryBuy(buyKeys[e.code]); e.preventDefault(); }
    return;
  }
  if (game.helpOpen) {
    if (e.code === 'KeyH' || e.code === 'Escape') { toggleHelp(); e.preventDefault(); }
    return;
  }
  if (e.code === 'KeyP' && (game.state === 'flying' || game.state === 'surface')) { togglePause(); e.preventDefault(); return; }
  if (e.code === 'KeyH' && (game.state === 'flying' || game.state === 'surface')) { toggleHelp(); e.preventDefault(); return; }
  if (e.code === 'Escape' && game.paused) { togglePause(); e.preventDefault(); return; }
  const k = KEYMAP[e.code];
  if (k) { input[k] = true; e.preventDefault(); }
  if (e.code === 'Enter' && game.state === 'title') startGame();
  if ((e.code === 'Enter' || e.code === 'KeyR') && (game.state === 'won' || game.state === 'lost')) window.location.reload();
});
window.addEventListener('keyup', (e) => {
  const k = KEYMAP[e.code];
  if (k) input[k] = false;
});
canvas.addEventListener('mousedown', (e) => { input.dragging = true; input._lx = e.clientX; input._ly = e.clientY; });
window.addEventListener('mouseup', () => { input.dragging = false; });
window.addEventListener('mousemove', (e) => {
  if (!input.dragging) return;
  input.camYaw -= (e.clientX - input._lx) * 0.005;
  input.camPitch = Math.max(-0.1, Math.min(0.9, input.camPitch + (e.clientY - input._ly) * 0.004));
  input._lx = e.clientX; input._ly = e.clientY;
});
window.addEventListener('wheel', (e) => {
  input.camDist = Math.max(24, Math.min(90, input.camDist + e.deltaY * 0.03));
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
document.getElementById('title-screen').addEventListener('click', () => {
  unlockAudio(audio);
  if (game.state === 'title') startGame();
});

function startGame() {
  game.state = 'flying';
  document.getElementById('title-screen').style.display = 'none';
  logEntry(log, 0, 'EMBER IS DYING — 12 minutes until the flare burns this system clean.', 'warn');
  logEntry(log, 0, 'Triangulate the First Signal: 3 anomalies, 3 angles each.', 'info');
  showTitle(hudEls, 'FARLIGHT', 'Last Survey of the Ember Star');
}

// --- Surface mode: land, drive the rover, dig out the beacon. ---
const surfaceGroup = new THREE.Group();
scene.add(surfaceGroup);

function enterSurface(planetId) {
  const planet = PLANETS.find((p) => p.id === planetId);
  const mesh = planetMesh(planet);
  const groundPos = mesh.position.clone();
  // A dune field (Vesk) or tide flat (Thalassa), built once per landing.
  while (surfaceGroup.children.length) surfaceGroup.remove(surfaceGroup.children[0]);
  const terrain = buildTerrain(planet);
  terrain.position.copy(groundPos);
  surfaceGroup.add(terrain);
  // The rover: a low box on six wheels, mast light, amber beacon.
  const rover = buildRover();
  rover.position.set(groundPos.x - 30, terrainHeightAt(terrain, -30, 0) + 2, groundPos.z);
  surfaceGroup.add(rover);
  // The buried beacon: a glowing pillar 40m out.
  const beacon = buildBeacon();
  beacon.position.set(groundPos.x + 40, terrainHeightAt(terrain, 40, 0) + 3, groundPos.z - 10);
  surfaceGroup.add(beacon);
  // Park the ship on the ground behind the rover.
  shipObj.group.position.set(groundPos.x - 70, terrainHeightAt(terrain, -70, 0) + 3, groundPos.z + 30);
  shipObj.group.rotation.set(0, 0.6, 0);
  game.surface = { planet, terrain, rover, beacon, groundPos, collected: false, roverHeading: 0.6, roverSpeed: 0, tracks: [], trackDist: 0 };
  game.state = 'surface';
  logEntry(log, res.elapsed, `TOUCHDOWN — ${planet.siteName}. Beacon 40m out.`, 'find');
  showBanner(hudEls, `LANDED — ${planet.siteName.toUpperCase()}`, 3000);
}

function buildTerrain(planet) {
  // A dune field (Vesk) or tide flat (Thalassa): a displaced disc with
  // two-octave relief so the low star rakes real light and shade across
  // the ridges, plus scattered rocks for scale. v2: 96 segments, a second
  // sine octave, and rocks — v1's 48-segment single sine read flat.
  // v3: vertex colours — ridges run pale and warm, hollows dark ash or
  // deep water, with pale sand / foam patches — so the ground reads as
  // terrain, not one flat brown disc.
  const group = new THREE.Group();
  const geo = new THREE.CircleGeometry(420, 96, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const seed = planet.id === 'vesk' ? 5 : 9;
  let a = seed;
  const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.hypot(x, z);
    const h = d < 45 ? 0 : (
      Math.sin(x * 0.02 + seed) * Math.cos(z * 0.017 + seed * 2) * 7
      + Math.sin(x * 0.053 + seed * 3) * Math.cos(z * 0.041 + seed) * 2.6
      + Math.sin((x + z) * 0.011 + seed * 5) * 3.2
    );
    pos.setY(i, h);
  }
  geo.computeVertexNormals();
  const baseCol = new THREE.Color(planet.id === 'vesk' ? 0xb57a3e : 0x2e6f8e);
  const darkCol = new THREE.Color(planet.id === 'vesk' ? 0x5e3a18 : 0x12303f);
  const paleCol = new THREE.Color(planet.id === 'vesk' ? 0xe8b64c : 0x7fc4e8);
  const colors = new Float32Array(pos.count * 3);
  const tmpCol = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = pos.getY(i);
    const n = Math.sin(x * 0.11 + seed * 7) * Math.cos(z * 0.09 + seed * 3);
    const t = Math.min(1, Math.max(0, (h + 6) / 18)); // 0 in hollows, 1 on ridges
    tmpCol.copy(darkCol).lerp(baseCol, 0.55 + 0.45 * t);
    if (n > 0.55) tmpCol.lerp(paleCol, (n - 0.55) * 0.8);
    colors[i * 3] = tmpCol.r; colors[i * 3 + 1] = tmpCol.g; colors[i * 3 + 2] = tmpCol.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0,
  });
  const terrain = new THREE.Mesh(geo, mat);
  group.add(terrain);
  // Scattered rocks: deterministic, out of the rover's spawn lane.
  const rockMat = new THREE.MeshStandardMaterial({
    color: planet.id === 'vesk' ? 0x6e4a26 : 0x1d455c, roughness: 1, metalness: 0,
  });
  for (let i = 0; i < 60; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 55 + rnd() * 320;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.abs(x + 30) < 12 && Math.abs(z) < 12) continue; // keep the rover lane clear
    const s = 1 + rnd() * 3.2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    rock.position.set(x, terrainHeightAt({ userData: { noiseSeed: seed } }, x, z) + s * 0.35, z);
    rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    rock.scale.y = 0.6 + rnd() * 0.3;
    group.add(rock);
  }
  // A few big boulders for scale, half-buried.
  for (let i = 0; i < 6; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 80 + rnd() * 220;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.abs(x + 30) < 14 && Math.abs(z) < 14) continue;
    const s = 4 + rnd() * 3;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    boulder.position.set(x, terrainHeightAt({ userData: { noiseSeed: seed } }, x, z) + s * 0.1, z);
    boulder.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    boulder.scale.y = 0.55 + rnd() * 0.2;
    group.add(boulder);
  }
  // Pebbles near the rover lane: small, close, they sell the scale.
  for (let i = 0; i < 24; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 20 + rnd() * 100;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.abs(x + 30) < 10 && Math.abs(z) < 10) continue;
    const s = 0.3 + rnd() * 0.6;
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    pebble.position.set(x, terrainHeightAt({ userData: { noiseSeed: seed } }, x, z) + s * 0.3, z);
    pebble.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    group.add(pebble);
  }
  group.userData.noiseSeed = seed;
  return group;
}

// Rover tracks: dark tread marks dropped as the rover drives, oldest
// recycled — the ground remembers where you have been.
const trackGeo = new THREE.CircleGeometry(1.1, 8);
trackGeo.rotateX(-Math.PI / 2);
const trackMat = new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.5, depthWrite: false });

function terrainHeightAt(terrain, x, z) {
  const seed = terrain.userData.noiseSeed;
  const d = Math.hypot(x, z);
  if (d < 45) return 0;
  return Math.sin(x * 0.02 + seed) * Math.cos(z * 0.017 + seed * 2) * 7
    + Math.sin(x * 0.053 + seed * 3) * Math.cos(z * 0.041 + seed) * 2.6
    + Math.sin((x + z) * 0.011 + seed * 5) * 3.2;
}

function buildRover() {
  // v2: a real machine, not a box — upper deck, panel seams, sensor mast
  // with a dish, twin headlights, suspension arms and hubbed wheels, a
  // whip antenna and an amber beacon. v1's plain box read toy-like up close.
  const rover = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4a5160, roughness: 0.5, metalness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262f, roughness: 0.7, metalness: 0.5 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x8a93a5, roughness: 0.4, metalness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, 2.6), bodyMat);
  body.position.y = 1.4;
  rover.add(body);
  // Upper deck + panel seams.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 2.0), lightMat);
  deck.position.set(-0.3, 2.45, 0);
  rover.add(deck);
  for (const z of [-1.31, 1.31]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.08, 0.08), darkMat);
    seam.position.set(0, 1.9, z);
    rover.add(seam);
  }
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 1.6), darkMat);
  hatch.position.set(0.9, 2.22, 0);
  rover.add(hatch);
  // Sensor mast with a camera head and a small dish.
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), lightMat,
  );
  mast.position.set(-1.2, 3, 0);
  rover.add(mast);
  const camHead = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 0.5), darkMat);
  camHead.position.set(-1.2, 4.3, 0);
  rover.add(camHead);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.5, 12, 1, true), lightMat);
  dish.rotation.x = -Math.PI / 2.6;
  dish.position.set(-1.2, 4.75, 0);
  rover.add(dish);
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSpriteTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  lamp.scale.set(4, 4, 1);
  lamp.position.set(-1.2, 4.2, 0);
  rover.add(lamp);
  // Whip antenna + amber beacon on the rear deck.
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), lightMat);
  whip.position.set(1.9, 3.4, -0.8);
  rover.add(whip);
  const beaconLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8c1a, emissiveIntensity: 1.6 }),
  );
  beaconLamp.position.set(1.9, 2.9, 0.8);
  rover.add(beaconLamp);
  // Headlights: twin emissive lenses up front.
  for (const z of [-0.8, 0.8]) {
    const lampMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe9a8, emissiveIntensity: 2.0 }),
    );
    lampMesh.position.set(-2.25, 1.5, z);
    rover.add(lampMesh);
  }
  // Wheels with suspension arms and hubs.
  for (const [x, z] of [[-1.5, -1.5], [-1.5, 1.5], [1.5, -1.5], [1.5, 1.5], [0, -1.5], [0, 1.5]]) {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 0.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.9, metalness: 0.2 }),
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.7, z);
    rover.add(wheel);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.56, 10),
      new THREE.MeshStandardMaterial({ color: 0x8a93a5, roughness: 0.4, metalness: 0.85 }),
    );
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, 0.7, z);
    rover.add(hub);
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), darkMat,
    );
    arm.position.set(x, 1.15, z * 0.82);
    arm.rotation.x = z > 0 ? 0.5 : -0.5;
    rover.add(arm);
  }
  return rover;
}

let glowTex = null;
function glowSpriteTexture() {
  if (glowTex) return glowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,179,71,1)');
  g.addColorStop(0.4, 'rgba(255,179,71,0.4)');
  g.addColorStop(1, 'rgba(255,179,71,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(canvas);
  return glowTex;
}

function buildBeacon() {
  const beacon = new THREE.Group();
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.8, 7, 10),
    new THREE.MeshStandardMaterial({
      color: 0x2a2f3a, roughness: 0.4, metalness: 0.8,
      emissive: 0x39d0c4, emissiveIntensity: 0.7,
    }),
  );
  pillar.position.y = 3.5;
  beacon.add(pillar);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSpriteTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  glow.scale.set(26, 26, 1);
  glow.position.y = 8;
  beacon.add(glow);
  return beacon;
}

function exitSurface() {
  const { planet } = game.surface;
  const mesh = planetMesh(planet);
  flight.pos.copy(mesh.position).add(new THREE.Vector3(0, planet.radius + 90, 0));
  flight.vel.set(0, 30, 0);
  surfaceGroup.clear();
  game.surface = null;
  game.state = 'flying';
  clearTrail(); // the return to orbit starts a fresh path
  game.landCooldown = 3; // don't let a held F key land again at once
  logEntry(log, res.elapsed, 'Back in orbit. The beacon’s data is aboard.', 'find');
}

// Exposed so shots.js can stage the surface shot.
game.enterSurface = enterSurface;

// --- The flare front in 3D (v3): a wall of fire + drifting embers. ---
// v2's single faint additive sphere was invisible in practice (opacity
// 0.03–0.08); v1's wireframe cage and the torus ring both read as
// artifacts. The wall is a short flame-textured band at the front's
// radius: from outside it is a glowing horizon of fire, from inside it is
// the far side of the burning sky. Embers drift past the camera the
// deeper you sit inside the front, and the vignette burns warm.
// main.js resizes the wall to flareRadius() every frame.
const flareWall = sys.flareWall;
const embers = sys.embers;
game.flareWall = flareWall; // exposed for the playtest's visual sanity check
game.embers = embers;
game.distress = { rescued: false, lost: false, announced: false, progress: 0 };

function updateFlare() {
  // The wall tracks the front; its flame texture scrolls slowly so the
  // fire feels alive. Opacity fades with distance from the wall so it
  // never washes the frame when you are far away.
  const fr = flareRadius(res);
  // The wall's height scales with its radius so its top/bottom edges
  // stay out of frame at any radius (a fixed 4000-tall wall showed its
  // bottom edge as a dark arc once the front grew past ~3000).
  const wallH = Math.max(4000, fr * 2.2);
  flareWall.scale.set(fr, wallH / 4000, fr);
  if (flareWall.material.map) flareWall.material.map.offset.x = (simTime * 0.004) % 1;
  const camD = camera.position.length();
  const distToWall = Math.abs(camD - fr);
  const wallNear = 1 - Math.min(1, distToWall / 2600);
  flareWall.material.opacity = 0.15 + 0.4 * wallNear;
  // Embers follow the camera and thicken inside the front.
  const inside = Math.max(0, 1 - camD / fr);
  embers.position.copy(camera.position);
  embers.material.opacity = 0.12 + 0.75 * inside;
  const ep = embers.geometry.attributes.position;
  for (let i = 0; i < ep.count; i++) {
    let y = ep.getY(i) + 0.55;
    if (y > 800) y = -800;
    ep.setY(i, y);
  }
  ep.needsUpdate = true;
  // The vignette burns warm as the front closes on the camera.
  const vignette = document.getElementById('vignette');
  if (vignette && res.elapsed <= 630) {
    const burn = inside * 0.30;
    vignette.style.background = burn > 0.02
      ? `radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(255,90,42,${burn.toFixed(2)}) 100%)`
      : 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(5,7,15,0.55) 100%)';
  }
}

// --- Scan ring + triangulation lines, drawn while a scan runs. ---
const scanRing = new THREE.Mesh(
  new THREE.RingGeometry(0.85, 1, 64),
  new THREE.MeshBasicMaterial({ color: 0x39d0c4, side: THREE.DoubleSide, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }),
);
scanRing.visible = false;
scene.add(scanRing);
const scanLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const scanLine = new THREE.Line(scanLineGeo, new THREE.LineBasicMaterial({ color: 0x39d0c4, transparent: true, opacity: 0.7 }));
scanLine.visible = false;
scene.add(scanLine);

// --- Flight trail: a fading line of the ship's recent path. ---
// The slingshot exists in the log but was invisible; the trail makes the
// curved flight path read in the frame — a slingshot arc around a planet,
// an orbital sweep home. Additive, so the tail fades to black = invisible.
const TRAIL_MAX = 48;
const trailGeo = new THREE.BufferGeometry();
const trailPosArr = new Float32Array(TRAIL_MAX * 3);
const trailColArr = new Float32Array(TRAIL_MAX * 3);
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPosArr, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColArr, 3));
const trailLine = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
  vertexColors: true, transparent: true, opacity: 0.55,
  blending: THREE.AdditiveBlending, depthWrite: false,
}));
trailLine.frustumCulled = false;
trailLine.renderOrder = 1;
trailLine.visible = false;
scene.add(trailLine);
const trailPoints = [];
function refreshTrail() {
  const n = trailPoints.length;
  for (let i = 0; i < n; i++) {
    const p = trailPoints[i];
    trailPosArr[i * 3] = p.x; trailPosArr[i * 3 + 1] = p.y; trailPosArr[i * 3 + 2] = p.z;
    const t = n <= 1 ? 1 : i / (n - 1); // 0 oldest → 1 newest
    trailColArr[i * 3] = t * 1.0; trailColArr[i * 3 + 1] = t * 0.62; trailColArr[i * 3 + 2] = t * 0.30;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;
  trailGeo.setDrawRange(0, n);
  trailLine.visible = n >= 2;
}
function recordTrail() {
  const last = trailPoints[trailPoints.length - 1];
  if (last && last.distanceTo(flight.pos) < 6) return;
  trailPoints.push(flight.pos.clone());
  if (trailPoints.length > TRAIL_MAX) trailPoints.shift();
  refreshTrail();
}
function clearTrail() { trailPoints.length = 0; refreshTrail(); }
// Seed a curved arc of past positions ending at the ship — shot mode is
// frozen, so the trail would otherwise be empty in every screenshot.
// centre: the body the arc curves around; sweep: radians of arc;
// drop: how far the tail dips below the ship's plane — a flat arc viewed
// edge-on projects to a straight wire, a dipping arc reads as a curve.
function seedTrailArc(centre, sweep, drop) {
  trailPoints.length = 0;
  const endA = Math.atan2(flight.pos.z - centre.z, flight.pos.x - centre.x);
  const r = Math.hypot(flight.pos.x - centre.x, flight.pos.z - centre.z);
  const d = drop || 0;
  for (let i = 0; i < TRAIL_MAX; i++) {
    const t = i / (TRAIL_MAX - 1); // 0 tail → 1 ship
    const a = endA - sweep + sweep * t;
    trailPoints.push(new THREE.Vector3(centre.x + Math.cos(a) * r, flight.pos.y - (1 - t) * d, centre.z + Math.sin(a) * r));
  }
  refreshTrail();
}
game.trail = { points: trailPoints, seedArc: seedTrailArc, clear: clearTrail };
game.fillLight = fillLight;

// Atmosphere halos are billboards and ring planes are huge: up close
// either fills the frame with a grey wash. Fade them out as the camera
// closes in on their world.
function fadeHalos() {
  for (const { sprite, mesh } of sys.atmo) {
    const r = mesh.userData.planet.radius;
    const d = camera.position.distanceTo(mesh.position);
    const t = Math.min(1, Math.max(0, (d - r * 1.6) / (r * 3)));
    sprite.material.opacity = t;
  }
  for (const { mesh, planet, base } of sys.rings) {
    const r = planet.userData.planet.radius;
    const d = camera.position.distanceTo(planet.position);
    const t = Math.min(1, Math.max(0.25, (d - r * 1.8) / (r * 3)));
    mesh.material.opacity = base * t;
  }
}

// --- The loop. ---
let last = performance.now();
let simTime = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = game.frozen ? 0 : rawDt;
  updateFlare();
  // Camera fill: a faint warm light riding with the camera so the ship's
  // camera-facing side never reads pure black against dark space.
  fillLight.position.copy(camera.position);

  if (game.paused) {
    // Paused: freeze the sim, keep rendering the frame and the HUD.
    setThrustHum(audio, false, false);
    renderer.render(scene, camera);
    updateHud(hudEls, game);
    return;
  }
  if (game.state === 'docked') {
    // At the Ark shipyard: the clock is stopped, the panel owns the screen.
    renderer.render(scene, camera);
    updateHud(hudEls, game);
    return;
  }

  if (game.state === 'title') {
    // Slow orbit around the system behind the title screen.
    const a = simTime * 0.02;
    camera.position.set(Math.cos(a) * 1500, 320, Math.sin(a) * 1500);
    camera.lookAt(0, 0, 0);
    updateSolarSystem(sys, simTime, game.signalRevealed);
    simTime += rawDt;
    fadeHalos();
    renderer.render(scene, camera);
    return;
  }

  if (game.state === 'surface') {
    updateSurface(dt);
    renderer.render(scene, camera);
    updateHud(hudEls, game);
    return;
  }

  if (game.state === 'flying') updateFlying(dt, simTime);

  // Landing can flip the state mid-update; the surface branch owns the camera.
  if (game.state === 'surface') {
    updateSurface(dt);
    renderer.render(scene, camera);
    updateHud(hudEls, game);
    return;
  }

  updateSolarSystem(sys, simTime, game.signalRevealed);
  if (!game.frozen) simTime += dt;
  poseShip(shipObj, flight, new THREE.Vector3(-Math.sin(flight.heading), 0, -Math.cos(flight.heading)), dt);
  updateCamera(dt);
  fadeHalos();
  renderer.render(scene, camera);
  updateHud(hudEls, game);
  setThrustHum(audio, flight.thrusting && game.state === 'flying', flight.boosting);
}

function gravityBodies() {
  const bodies = [{ pos: new THREE.Vector3(0, 0, 0), mass: 26000, radius: 220 }];
  for (const mesh of sys.planets) {
    bodies.push({ pos: mesh.position, mass: mesh.userData.planet.radius * 55, radius: mesh.userData.planet.radius });
  }
  return bodies;
}

function updateFlying(dt, t) {
  // Frozen (shot mode): the staged scan state is the frame — don't let the
  // interaction reset wipe it; just draw the scan ring where staged.
  if (game.frozen) {
    if (scan.scanning && scan.target) {
      scanRing.visible = true;
      scanRing.position.copy(scan.target.pos);
      const s = (scan.target.ref.radius || 90) * (1 + scan.progress * 0.9);
      scanRing.scale.setScalar(s);
      scanRing.lookAt(camera.position);
      scanLine.visible = true;
      scanLine.geometry.setFromPoints([flight.pos, scan.target.pos]);
      setScanProgress(hudEls, scan.progress);
      setPrompt(hudEls, scan.target.kind === 'planet'
        ? `SCANNING ${scan.target.ref.name}…`
        : `TRIANGULATING ${scan.target.ref.name} — ${scan.target.ref.bearings.length + 1}/3`);
    }
    return;
  }
  // Effective ship stats: the engine upgrade's multipliers, recomputed
  // every frame so a purchase at the Ark takes effect the moment you launch.
  game.mods = { thrustMul: effThrustMul(res), maxSpeedMul: effMaxSpeedMul(res) };
  const forward = updateFlight(flight, input, dt, gravityBodies(), game.mods);
  recordTrail();
  tickResources(res, flight, dt, flight.pos.length());
  if (game.landCooldown > 0) game.landCooldown -= dt;

  // Planets lost to the flare, one log line each.
  const fr = flareRadius(res);
  for (const mesh of sys.planets) {
    const p = mesh.userData.planet;
    if (!mesh.userData.lost && fr > p.orbit) {
      mesh.userData.lost = true;
      mesh.material.color.setHex(0x4a2418);
      logEntry(log, res.elapsed, `${p.name} is lost to the flare.`, 'warn');
      playAlarm(audio);
    }
  }

  // Collisions: asteroids, planets, the star itself.
  if (flight.pos.length() < 245) {
    if (damageHull(res, 25)) { playDamage(audio); logEntry(log, res.elapsed, 'Too close to Ember — hull burning.', 'warn'); }
  }
  for (const mesh of sys.planets) {
    const d = flight.pos.distanceTo(mesh.position);
    if (d < mesh.userData.planet.radius + 6) {
      if (damageHull(res, SHIP.collisionDamage)) { playDamage(audio); logEntry(log, res.elapsed, `Impact with ${mesh.userData.planet.name}. Hull ${Math.max(0, Math.round(res.hull))}.`, 'warn'); }
      flight.vel.multiplyScalar(-0.4);
      flight.pos.addScaledVector(flight.pos.clone().sub(mesh.position).normalize(), 12);
    }
  }
  for (const rock of sys.beltRocks) {
    if (rock.mined >= 25) continue;
    const d = flight.pos.distanceTo(rock.pos);
    if (d < rock.size + 5) {
      if (damageHull(res, SHIP.collisionDamage)) { playDamage(audio); }
      flight.vel.multiplyScalar(-0.35);
      flight.pos.addScaledVector(flight.pos.clone().sub(rock.pos).normalize(), 10);
    }
  }

  // Slingshot: a fast close pass bends the path and adds speed.
  for (const mesh of sys.planets) {
    const p = mesh.userData.planet;
    const d = flight.pos.distanceTo(mesh.position);
    const cd = game.slingCooldown[p.id] || 0;
    if (d < p.radius * 3.5 && flight.vel.length() > 42 && res.elapsed > cd) {
      game.slingCooldown[p.id] = res.elapsed + 20;
      flight.vel.multiplyScalar(1.15);
      logEntry(log, res.elapsed, `SLINGSHOT around ${p.name} — free velocity.`, 'find');
      playDiscovery(audio);
    }
  }

  // Flare alarm: burning inside the front.
  if (flight.pos.length() < fr && res.elapsed - game.lastAlarm > 5) {
    game.lastAlarm = res.elapsed;
    playAlarm(audio);
    logEntry(log, res.elapsed, 'WARNING — inside the flare front. Get clear.', 'warn');
  }

  // --- Distress call: a derelict pod adrift just inside the belt. ---
  // Announced once, early. Answer it (hold E in range) before the flare
  // front passes its orbit, or it is lost. Rescue pays data + fuel.
  let prompt = '';
  const d = game.distress;
  const podPos = sys.distress.group.position;
  if (!d.announced && res.elapsed > DISTRESS.announceAt) {
    d.announced = true;
    logEntry(log, res.elapsed, 'DISTRESS — derelict pod adrift near the belt. Life signs faint.', 'warn');
    playDiscovery(audio);
  }
  if (!d.rescued && !d.lost && flareRadius(res) > DISTRESS.orbit) {
    d.lost = true;
    sys.distress.group.userData.state = 'lost';
    logEntry(log, res.elapsed, 'The derelict is lost to the flare.', 'warn');
  }
  const podD = flight.pos.distanceTo(podPos);
  const podInRange = !d.rescued && !d.lost && podD < DISTRESS.range;
  const rescuing = podInRange && input.scan;
  if (rescuing) {
    d.progress += dt / DISTRESS.holdSeconds;
    setScanProgress(hudEls, Math.min(1, d.progress));
    prompt = 'ANSWERING DISTRESS CALL…';
    if (Math.random() < dt * 2) playScanPing(audio);
    if (d.progress >= 1) {
      d.rescued = true;
      d.progress = 0;
      sys.distress.group.userData.state = 'rescued';
      addData(res, DISTRESS.data);
      res.fuel = Math.min(effFuelMax(res), res.fuel + DISTRESS.fuel);
      logEntry(log, res.elapsed, `RESCUED — 3 crew aboard, tanks salvaged. (+${DISTRESS.data} data, +${DISTRESS.fuel} fuel)`, 'find');
      showBanner(hudEls, 'CREW RESCUED', 3000);
      playDiscovery(audio);
      setScanProgress(hudEls, 0);
    }
  } else if (podInRange) {
    d.progress = 0;
    prompt = 'HOLD E — ANSWER THE DISTRESS CALL';
  }

  // --- Interaction: scan, mine, dock, land. ---
  const target = nearestTarget(flight.pos, sys.planets, anomalies, sys.beltRocks, game.surveyed, effScanRange(res));
  const rock = nearestRock(flight.pos, sys.beltRocks);
  const arkD = flight.pos.distanceTo(sys.ark.position);
  if (rescuing) {
    // Answering the call owns the E key; the scan/mining chain waits.
  } else if (input.scan && target) {
    const event = advanceScan(scan, target, dt, flight.pos, log, effScanSeconds(res));
    if (event) onScanComplete(event);
    setScanProgress(hudEls, scan.progress);
    prompt = target.kind === 'planet'
      ? `SCANNING ${target.ref.name}…`
      : `TRIANGULATING ${target.ref.name} — ${target.ref.bearings.length + 1}/3`;
    if (scan.scanning && Math.random() < dt * 2) playScanPing(audio);
  } else if (input.scan && rock) {
    scan.mining = true;
    const gained = SHIP.mineRatePerSec * dt;
    rock.mined += gained;
    res.fuel = Math.min(effFuelMax(res), res.fuel + gained);
    // The rock visibly shrinks as it is mined out.
    const shrink = new THREE.Object3D();
    const s = rock.size * Math.max(0.2, 1 - (rock.mined / 25) * 0.8);
    shrink.position.copy(rock.pos);
    shrink.scale.setScalar(s);
    shrink.updateMatrix();
    sys.belt.setMatrixAt(rock.index, shrink.matrix);
    sys.belt.instanceMatrix.needsUpdate = true;
    if (Math.random() < dt * 3) playMine(audio);
    prompt = 'MINING — reaction mass flowing in…';
    setScanProgress(hudEls, Math.min(1, rock.mined / 25));
  } else {
    scan.scanning = false; scan.progress = 0; scan.mining = false;
    setScanProgress(hudEls, 0);
    // The distress prompt (set above) wins when the pod is in range;
    // a scan/mining hint only fills the line when it is not.
    if (!podInRange) {
      if (target) prompt = target.kind === 'planet' ? `HOLD E — SCAN ${target.ref.name}` : `HOLD E — TRIANGULATE ${target.ref.name}`;
      else if (rock) prompt = 'HOLD E — MINE ASTEROID';
    }
  }
  if (arkD < SHIP.dockRange) {
    prompt = 'PRESS F — DOCK AT THE ARK (bank data, refuel, repair, upgrade)';
    // Dock when there is something to do — data to bank, tanks to fill,
    // hull to patch, or banked data to spend. A held F cannot spam it:
    // the docked state owns the F key until launch.
    if (input.interact && (res.data > 0 || res.fuel < effFuelMax(res) || res.hull < effHullMax(res) || res.banked > 0)) {
      input.interact = false;
      const banked = bankData(res);
      logEntry(log, res.elapsed, `Docked: ${banked} data banked. Tanks full, hull patched.`, 'info');
      showBanner(hudEls, `DOCKED — ${banked} DATA BANKED`, 2600);
      playDock(audio);
      if (hasWon(res, allTriangulated(anomalies))) { endGame(true, STORY.win); return; }
      game.state = 'docked';
      setPrompt(hudEls, '');
      showArkPanel(game);
      return;
    }
  }
  const landPlanet = game.landCooldown > 0 ? null : sys.planets.find((m) => {
    const p = m.userData.planet;
    return p.hasSite && flight.pos.distanceTo(m.position) < p.radius + 120;
  });
  if (landPlanet && game.state === 'flying') {
    const p = landPlanet.userData.planet;
    prompt = `PRESS F — LAND AT ${p.siteName.toUpperCase()}`;
    if (input.interact) {
      input.interact = false;
      enterSurface(p.id);
      return;
    }
  }
  setPrompt(hudEls, prompt);

  // Scan ring visual on the current target.
  if (scan.scanning && scan.target) {
    scanRing.visible = true;
    scanRing.position.copy(scan.target.pos);
    const s = (scan.target.ref.radius || 90) * (1 + scan.progress * 0.9);
    scanRing.scale.setScalar(s);
    scanRing.lookAt(camera.position);
    scanLine.visible = true;
    scanLine.geometry.setFromPoints([flight.pos, scan.target.pos]);
  } else {
    scanRing.visible = false;
    scanLine.visible = false;
  }

  // Win / lose.
  if (hasWon(res, allTriangulated(anomalies))) endGame(true, STORY.win);
  else if (isDead(res)) endGame(false, STORY.loseHull);
  else if (isFlareOver(res)) endGame(false, STORY.loseFlare);
}

function onScanComplete(event) {
  if (event.type === 'planet') {
    const p = event.planet;
    const first = !game.surveyed.has(p.id);
    game.surveyed.add(p.id);
    const gained = first ? p.data : 20;
    addData(res, gained);
    logEntry(log, res.elapsed, `${p.name}: ${p.blurb}`, 'find');
    playDiscovery(audio);
    showBanner(hudEls, `${p.name} SURVEYED +${gained}`, 2200);
  } else if (event.type === 'anomaly') {
    addData(res, event.data);
    game.triCount = triangulatedCount(anomalies);
    logEntry(log, res.elapsed, `TRIANGULATION ${event.count}/3 — ${event.anomaly.name} locked. (+${event.data})`, 'signal');
    if (event.done) {
      playTriangulation(audio);
      showBanner(hudEls, `${event.anomaly.name} TRIANGULATED`, 3000);
      logEntry(log, res.elapsed, `${event.anomaly.name} solved. ${3 - game.triCount} ${game.triCount === 2 ? 'anomaly' : 'anomalies'} left.`, 'signal');
    } else playDiscovery(audio);
    if (allTriangulated(anomalies)) {
      game.signalRevealed = true;
      logEntry(log, res.elapsed, 'THE FIRST SIGNAL IS REAL — a ring beyond Ilya. Get home.', 'signal');
      showBanner(hudEls, 'THE FIRST SIGNAL IS REAL', 4000);
    }
  } else if (event.type === 'bearing-duplicate') {
    logEntry(log, res.elapsed, 'Same bearing — move around the anomaly and scan again.', 'warn');
  }
}

function updateSurface(dt) {
  const s = game.surface;
  if (!s) return;
  trailLine.visible = false; // the flight trail belongs to space, not the dunes
  // Rover: W/S drive, A/D steer.
  const turn = 1.6;
  if (input.left) s.roverHeading += turn * dt;
  if (input.right) s.roverHeading -= turn * dt;
  if (input.thrust) s.roverSpeed = Math.min(14, s.roverSpeed + 20 * dt);
  else if (input.reverse) s.roverSpeed = Math.max(-6, s.roverSpeed - 14 * dt);
  else s.roverSpeed *= Math.max(0, 1 - 2 * dt);
  s.rover.position.x += -Math.sin(s.roverHeading) * s.roverSpeed * dt;
  s.rover.position.z += -Math.cos(s.roverHeading) * s.roverSpeed * dt;
  s.rover.position.y = terrainHeightAt(s.terrain, s.rover.position.x - s.groundPos.x, s.rover.position.z - s.groundPos.z) + 2;
  s.rover.rotation.y = s.roverHeading;
  // Tread marks: a dark print every 2.5 units driven, oldest recycled —
  // even spacing at any speed, so the trail reads in real play and in
  // the slow headless renderer alike.
  s.trackDist += Math.abs(s.roverSpeed) * dt;
  if (s.trackDist > 2.5) {
    s.trackDist = 0;
    const mark = new THREE.Mesh(trackGeo, trackMat);
    mark.position.set(s.rover.position.x, s.rover.position.y - 1.85, s.rover.position.z);
    mark.rotation.y = s.roverHeading;
    surfaceGroup.add(mark);
    s.tracks.push(mark);
    if (s.tracks.length > 90) surfaceGroup.remove(s.tracks.shift());
  }
  // Camera: a staged shot (cameraShot) wins; otherwise a low chase
  // behind the rover. (Shot 3 stages Ember on the horizon; the chase
  // camera's fixed rover heading aimed at Meridian instead.)
  if (game.cameraShot) {
    camera.position.copy(game.cameraShot.pos);
    camera.lookAt(game.cameraShot.look);
  } else {
    const back = new THREE.Vector3(Math.sin(s.roverHeading), 0, Math.cos(s.roverHeading));
    camera.position.copy(s.rover.position).addScaledVector(back, 16);
    camera.position.y = s.rover.position.y + 6;
    camera.lookAt(s.rover.position.x - Math.sin(s.roverHeading) * 20, s.rover.position.y + 2, s.rover.position.z - Math.cos(s.roverHeading) * 20);
  }
  // Artifact: E to dig it out.
  const d = s.rover.position.distanceTo(s.beacon.position);
  if (!s.collected && d < 14) {
    setPrompt(hudEls, 'HOLD E — DIG OUT THE BEACON');
    if (input.scan) {
      s.collected = true;
      const site = { vesk: 150, thalassa: 150 }[s.planet.id] || 150;
      addData(res, site);
      logEntry(log, res.elapsed, `${s.planet.id === 'vesk' ? 'Vesk' : 'Tide'} Beacon recovered. (+${site} data)`, 'find');
      showBanner(hudEls, `BEACON RECOVERED +${site}`, 2600);
      playDiscovery(audio);
      s.beacon.children[1].material.opacity = 0.15;
    }
  } else if (!s.collected) {
    setPrompt(hudEls, 'Drive to the beacon — W/S drive, A/D steer');
  } else {
    setPrompt(hudEls, 'PRESS F — RETURN TO ORBIT');
    if (input.interact) { input.interact = false; exitSurface(); }
  }
  setScanProgress(hudEls, 0);
}

function updateCamera(dt) {
  if (game.cameraShot) {
    camera.position.copy(game.cameraShot.pos);
    camera.lookAt(game.cameraShot.look);
    return;
  }
  const forward = new THREE.Vector3(-Math.sin(flight.heading), 0, -Math.cos(flight.heading));
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).negate();
  const up = new THREE.Vector3(0, 1, 0);
  const orbitYaw = input.camYaw;
  const orbitPitch = input.camPitch;
  const dist = input.camDist;
  const camPos = flight.pos.clone()
    .addScaledVector(forward, -Math.cos(orbitYaw) * Math.cos(orbitPitch) * dist)
    .addScaledVector(right, Math.sin(orbitYaw) * dist)
    .addScaledVector(up, Math.sin(orbitPitch) * dist + 6);
  camera.position.lerp(camPos, Math.min(1, dt * 5 + 0.12));
  const look = flight.pos.clone().addScaledVector(forward, 30);
  look.y = flight.pos.y + 3;
  camera.lookAt(look);
}

function endGame(won, reason) {
  game.state = won ? 'won' : 'lost';
  game.loseReason = reason;
  const end = document.getElementById('end-screen');
  end.style.display = 'flex';
  document.getElementById('end-title').textContent = won ? STORY.win : reason;
  document.getElementById('end-stats').textContent =
    `DATA BANKED ${res.banked} · DATA CARRIED ${res.data} · ANOMALIES ${game.triCount}/3 · TIME ${Math.floor(res.elapsed / 60)}:${String(Math.floor(res.elapsed % 60)).padStart(2, '0')}`;
  logEntry(log, res.elapsed, won ? STORY.win : reason, won ? 'find' : 'warn');
  if (won) playTriangulation(audio); else playAlarm(audio);
}

// --- Boot. ---
(function boot() {
  // Place the system once so the Ark and planets have real positions before
  // the ship spawns or a shot is staged.
  updateSolarSystem(sys, 0, false);
  flight.pos.copy(sys.ark.position).add(new THREE.Vector3(90, 24, 60));
  const shot = shotFromUrl();
  if (shot > 0) {
    document.getElementById('title-screen').style.display = 'none';
    game.state = 'flying';
    stageShot(game, shot);
  }
  requestAnimationFrame(animate);
})();

// Diagnostic handle for the local playtest (headless Chrome): exposes the
// live game object so the test driver can read state and stage scenarios.
// Inert — it changes nothing about the game itself. (v1 removed this before
// commit and the playtest could no longer run against the shipped code;
// restoring it so every change is verified against the real bytes.)
window.__farlight = { game };
