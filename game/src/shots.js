// shots.js — deterministic screenshot staging. Each `?shot=N` composes one
// frame: a fixed ship position, a fixed camera, a fixed mission clock, and a
// pre-filled log — no wall-clock or random layout in shot mode, so the same
// URL always renders the same frame. The four shots tell the story:
// 1) the cover — the ship, the dying star, the flare front;
// 2) scanning Meridian — the triangulation mechanic in action;
// 3) on the surface — the rover and the buried beacon;
// 4) the race home — the flare close behind, the log full.
//
// COVER CHOICE: the dossier's cover is the first screenshot by name, so
// the scan shot (2) is filed as 1-cover.jpg and the star shot (1) as
// 2-scan.jpg. The scan frame sells the game — the ring, the planet, the
// ship, the "TRIANGULATING 3/3" callout — while the star shot is a
// beautiful but generic vista. The swap is a filename rename only; the
// renders themselves are untouched.

const THREE = window.THREE;
import { PLANETS } from './config.js';
import { logEntry } from './log.js';

function faceStar(flight, from) {
  const dx = 0 - from.x, dz = 0 - from.z;
  const len = Math.hypot(dx, dz) || 1;
  const fx = dx / len, fz = dz / len;
  flight.heading = Math.atan2(-fx, -fz);
}

function chaseCamera(game, distance, height, ahead) {
  const f = game.flight;
  const forward = new THREE.Vector3(-Math.sin(f.heading), 0, -Math.cos(f.heading));
  const pos = f.pos.clone().addScaledVector(forward, -distance);
  pos.y = f.pos.y + height;
  const look = f.pos.clone().addScaledVector(forward, ahead);
  look.y = f.pos.y + 2;
  game.cameraShot = { pos, look };
}

function prefillLog(game, lines) {
  game.log.entries = [];
  for (const [t, text, kind] of lines) logEntry(game.log, t, text, kind);
}

export function stageShot(game, id) {
  game.shotMode = true;
  game.frozen = true;
  const sys = game.sys;
  if (id === 1) {
    // COVER: the skiff silhouetted against Ember, the flare front arcing
    // across the system, Meridian and its rings in frame, the Ark behind.
    game.res.elapsed = 210;
    game.res.data = 240;
    game.res.banked = 0;
    game.res.fuel = 78;
    game.anomalies[0].bearings = [0.4];
    const ark = sys.ark.position.clone();
    game.flight.pos.set(ark.x + 180, 42, ark.z + 260);
    game.flight.vel.set(0, 0, 0);
    faceStar(game.flight, game.flight.pos);
    game.flight.thrusting = true; // engines lit for the cover
    chaseCamera(game, 46, 15, 90);
    // Nudge the camera right so the ship sits left of centre, star right.
    const right = new THREE.Vector3(-Math.cos(game.flight.heading), 0, Math.sin(game.flight.heading));
    game.cameraShot.pos.addScaledVector(right, 30);
    prefillLog(game, [
      [12, 'KESTREL launched. Ember is dying.', 'info'],
      [96, 'HALDANE: dead moon. Dark side hides anomaly 1.', 'find'],
      [188, 'TRIANGULATION 1/3 — Meridian bearing locked.', 'signal'],
    ]);
  } else if (id === 2) {
    // SCAN: tight on Meridian, the scan ring expanding, triangulation arcs
    // converging on the rings anomaly.
    game.res.elapsed = 380;
    game.res.data = 480;
    game.res.banked = 90; // banked 240 at the Ark, then spent 150 on ENGINE Mk1
    game.res.upgrades.engine = 1;
    game.res.fuel = 61;
    game.anomalies[0].bearings = [0.4, 2.1];
    const m = sys.planets.find((p) => p.userData.planet.id === 'meridian');
    game.flight.pos.copy(m.position).add(new THREE.Vector3(300, 130, 360));
    game.flight.vel.set(0, 0, 0);
    game.flight.heading = Math.atan2(-(m.position.x - game.flight.pos.x), -(m.position.z - game.flight.pos.z));
    game.flight.thrusting = true;
    chaseCamera(game, 60, 18, 140);
    game.scan.target = { kind: 'anomaly', ref: game.anomalies[0], pos: m.position.clone() };
    game.scan.scanning = true;
    game.scan.progress = 0.62;
    prefillLog(game, [
      [96, 'HALDANE surveyed: dead moon, 60 data.', 'find'],
      [240, 'VESK surveyed: ash dunes, 60 data.', 'find'],
      [352, 'Docked: 240 data banked, tanks full.', 'info'],
      [355, 'UPGRADE — ENGINE Mk1 installed. (-150 banked)', 'find'],
      [371, 'TRIANGULATION 2/3 — Meridian bearing locked.', 'signal'],
    ]);
  } else if (id === 3) {
    // SURFACE: landed on Vesk, the rover at the buried beacon, Ember low on
    // the horizon, dunes stretching out.
    game.res.elapsed = 500;
    game.res.data = 690;
    game.res.banked = 240;
    game.res.fuel = 44;
    game.anomalies[0].bearings = [0.4, 2.1, 4.0];
    game.anomalies[1].bearings = [1.2];
    game.enterSurface('vesk');
    game.hudEls.banner.style.opacity = '0'; // landing banner is mid-fade; keep the frame clean
    // Rover parked beside the beacon, camera low behind it.
    const r = game.surface.rover.position.clone();
    game.cameraShot = {
      pos: new THREE.Vector3(r.x - 26, r.y + 9, r.z + 30),
      look: new THREE.Vector3(r.x + 18, r.y + 2, r.z - 24),
    };
    prefillLog(game, [
      [240, 'VESK surveyed: ash dunes, 60 data.', 'find'],
      [352, 'Docked at the Ark: 240 data banked.', 'info'],
      [430, 'TRIANGULATION 3/3 — Meridian anomaly solved.', 'signal'],
      [492, 'TOUCHDOWN — Ashen Flats. Beacon 40m out.', 'find'],
    ]);
  } else {
    // THE RACE HOME: eleven minutes in, the flare front close behind, the
    // First Signal found, the log full, the Ark ahead.
    game.res.elapsed = 620;
    game.res.data = 860;
    game.res.banked = 720;
    game.res.fuel = 52;
    // Late game: a refitted ship — ENGINE II, SCANNER I, TANK I.
    game.res.upgrades.engine = 2;
    game.res.upgrades.scanner = 1;
    game.res.upgrades.tank = 1;
    for (const a of game.anomalies) a.bearings = [0.4, 2.1, 4.0];
    game.signalRevealed = true;
    const ark = sys.ark.position.clone();
    game.flight.pos.set(ark.x + 420, 55, ark.z + 520);
    game.flight.vel.set(0, 0, 0);
    faceStar(game.flight, game.flight.pos);
    game.flight.heading = Math.atan2(-(ark.x - game.flight.pos.x), -(ark.z - game.flight.pos.z));
    game.flight.thrusting = true;
    chaseCamera(game, 40, 13, 110);
    prefillLog(game, [
      [430, 'TRIANGULATION 3/3 — Meridian anomaly solved.', 'signal'],
      [505, 'HALDANE signal triangulated. 2/3 anomalies done.', 'signal'],
      [548, 'BELT CLUSTER triangulated. THE FIRST SIGNAL IS REAL.', 'signal'],
      [590, 'Docked: 720 data banked. One run left.', 'info'],
      [612, 'FLARE WARNING — the front passed Korvac. Run.', 'warn'],
    ]);
  }
  game.triCount = game.anomalies.filter((a) => a.bearings.length >= 3).length;
}

export function shotFromUrl() {
  const m = /[?&]shot=(\d)/.exec(window.location.search);
  return m ? parseInt(m[1], 10) : 0;
}
