// scanning.js — the game's signature mechanic: signal triangulation.
// Three anomalies hum in the dark. Each one must be scanned from three
// different angles around it; the three bearings converge, the anomaly is
// triangulated, and the First Signal's location is revealed piece by piece.
// Scanning a planet surveys it for data; mining an asteroid refuels you.

const THREE = window.THREE;
import { SHIP, ANOMALY_SCANS_NEEDED, ANOMALY_DATA, PLANETS, BELT } from './config.js';

// The three anomalies: Meridian's rings, Haldane's dark side, the belt.
export function createAnomalies(getPlanetPos) {
  const list = [];
  const meridian = PLANETS.find((p) => p.id === 'meridian');
  const haldane = PLANETS.find((p) => p.id === 'haldane');
  list.push({
    id: 'meridian-rings', name: 'MERIDIAN RINGS', bearings: [], radius: meridian.radius,
    getPos: () => getPlanetPos(meridian),
    hint: 'A signal hums in Meridian’s rings. Scan it from three angles.',
  });
  list.push({
    id: 'haldane-dark', name: 'HALDANE DARK SIDE', bearings: [], radius: haldane.radius,
    getPos: () => getPlanetPos(haldane),
    hint: 'Something cold broadcasts from Haldane’s dark side.',
  });
  const beltAngle = THREE.MathUtils.degToRad(BELT.anomalyAngle);
  const beltPos = new THREE.Vector3(
    Math.cos(beltAngle) * ((BELT.inner + BELT.outer) / 2), 0,
    Math.sin(beltAngle) * ((BELT.inner + BELT.outer) / 2),
  );
  list.push({
    id: 'belt-cluster', name: 'BELT CLUSTER', bearings: [], radius: 90,
    getPos: () => beltPos,
    hint: 'A tight cluster in the belt returns your pings twice.',
  });
  return list;
}

export function createScanState() {
  return {
    target: null,       // {kind:'planet'|'anomaly'|'rock', ref, pos}
    progress: 0,        // 0..1 of the current scan
    scanning: false,
    mining: false,
    mineTarget: null,
  };
}

// Find the nearest scannable thing in range of the ship. A surveyed planet
// is skipped — otherwise its anomaly, which sits at the same point, could
// never win the tie and the game would be unwinnable.
export function nearestTarget(shipPos, planetMeshes, anomalies, rocks, surveyed, scanRange) {
  let best = null;
  let bestD = scanRange || SHIP.scanRange;
  for (const mesh of planetMeshes) {
    if (surveyed && surveyed.has(mesh.userData.planet.id)) continue;
    const d = shipPos.distanceTo(mesh.position);
    if (d < bestD) { bestD = d; best = { kind: 'planet', ref: mesh.userData.planet, pos: mesh.position.clone() }; }
  }
  for (const a of anomalies) {
    if (a.bearings.length >= ANOMALY_SCANS_NEEDED) continue;
    const p = a.getPos();
    const d = shipPos.distanceTo(p);
    if (d < bestD) { bestD = d; best = { kind: 'anomaly', ref: a, pos: p.clone() }; }
  }
  return best;
}

export function nearestRock(shipPos, rocks) {
  let best = null;
  let bestD = 120;
  for (const rock of rocks) {
    if (rock.mined >= 25) continue;
    const d = shipPos.distanceTo(rock.pos);
    if (d < bestD) { bestD = d; best = rock; }
  }
  return best;
}

// Advance a scan. Returns a completed event or null.
// A triangulation bearing only counts when it comes from a new angle:
// bearings must be at least 40° apart around the anomaly.
export function advanceScan(scan, target, dt, shipPos, log, scanSeconds) {
  if (!target) { scan.scanning = false; scan.progress = 0; return null; }
  scan.target = target;
  scan.scanning = true;
  scan.progress += dt / (scanSeconds || SHIP.scanSeconds);
  if (scan.progress < 1) return null;
  scan.progress = 0;
  scan.scanning = false;
  if (target.kind === 'planet') {
    return { type: 'planet', planet: target.ref };
  }
  if (target.kind === 'anomaly') {
    const a = target.ref;
    const bearing = Math.atan2(shipPos.z - target.pos.z, shipPos.x - target.pos.x);
    const far = a.bearings.every((b) => {
      let d = Math.abs(b - bearing);
      if (d > Math.PI) d = Math.PI * 2 - d;
      return d > THREE.MathUtils.degToRad(40);
    });
    if (!far) {
      return { type: 'bearing-duplicate', anomaly: a };
    }
    a.bearings.push(bearing);
    const done = a.bearings.length >= ANOMALY_SCANS_NEEDED;
    return { type: 'anomaly', anomaly: a, count: a.bearings.length, done, data: ANOMALY_DATA };
  }
  return null;
}

export function triangulatedCount(anomalies) {
  return anomalies.filter((a) => a.bearings.length >= ANOMALY_SCANS_NEEDED).length;
}

export function allTriangulated(anomalies) {
  return anomalies.every((a) => a.bearings.length >= ANOMALY_SCANS_NEEDED);
}
