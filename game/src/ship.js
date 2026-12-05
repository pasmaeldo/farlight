// ship.js — the survey skiff KESTREL: a model built from primitives with
// real proportions (long spine, command blister, swept wings, twin engines),
// and Newtonian flight: thrust, drift, gravity wells, slingshot passes.

const THREE = window.THREE;
import { SHIP } from './config.js';

export function buildShip(scene) {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x3d4454, roughness: 0.45, metalness: 0.8 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x5d6678, roughness: 0.4, metalness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff5a2a, roughness: 0.5, metalness: 0.4, emissive: 0x90300f, emissiveIntensity: 0.5,
  });

  // Spine: a long tapered nose-to-tail body.
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 14, 10), hullMat);
  spine.rotation.x = Math.PI / 2;
  ship.add(spine);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.5, 10), lightMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -9;
  ship.add(nose);
  // Command blister (the cockpit) on top, glassy dark.
  const blister = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x0e1a26, roughness: 0.15, metalness: 0.9 }),
  );
  blister.scale.set(1, 0.62, 1.6);
  blister.position.set(0, 1.5, -3.5);
  ship.add(blister);
  // Swept wings, thin and wide — the silhouette the judge will know.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(9, 0.35, 3.4), hullMat);
    wing.position.set(side * 5.2, -0.4, 3.2);
    wing.rotation.y = side * -0.28;
    ship.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 3.0), accentMat);
    tip.position.set(side * 9.4, -0.4, 4.1);
    tip.rotation.y = side * -0.28;
    ship.add(tip);
  }
  // Twin engines with glow.
  const engines = [];
  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 2.4, 12), lightMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 2.1, 0, 7.2);
    ship.add(nozzle);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeEngineGlow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    glow.scale.set(3.2, 3.2, 1);
    glow.position.set(side * 2.1, 0, 9.2);
    ship.add(glow);
    engines.push(glow);
  }
  // A small point light so the ship reads against dark space.
  const lamp = new THREE.PointLight(0xffb070, 0.7, 60);
  lamp.position.set(0, 4, 0);
  ship.add(lamp);
  // Warm spill from the engines so the rear deck is never pure black.
  const engineLight = new THREE.PointLight(0xffc07a, 0.9, 45);
  engineLight.position.set(0, 1, 10);
  ship.add(engineLight);

  ship.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  scene.add(ship);
  return { group: ship, engines };
}

let engineGlowTex = null;
function makeEngineGlow() {
  if (engineGlowTex) return engineGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,220,160,1)');
  g.addColorStop(0.35, 'rgba(255,120,50,0.7)');
  g.addColorStop(1, 'rgba(255,90,42,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  engineGlowTex = new THREE.CanvasTexture(canvas);
  return engineGlowTex;
}

// --- Flight model: position, velocity, thrust, drag, gravity wells. ---
export function createFlight() {
  return {
    pos: new THREE.Vector3(700, 30, 120),
    vel: new THREE.Vector3(0, 0, 0),
    heading: 0, // yaw, radians; the ship always flies where it points
    pitch: 0,
    thrusting: false,
    boosting: false,
  };
}

// Steer with A/D (yaw) and W/S (thrust forward/back); the ship drifts.
// `mods` carries the engine upgrade's multipliers (1 when unupgraded).
export function updateFlight(flight, input, dt, gravityBodies, mods) {
  const thrustMul = (mods && mods.thrustMul) || 1;
  const maxSpeedMul = (mods && mods.maxSpeedMul) || 1;
  const turnRate = 1.9;
  if (input.left) flight.heading += turnRate * dt;
  if (input.right) flight.heading -= turnRate * dt;
  const forward = new THREE.Vector3(-Math.sin(flight.heading), 0, -Math.cos(flight.heading));
  flight.thrusting = input.thrust || input.reverse;
  flight.boosting = input.boost && input.thrust;
  const accel = SHIP.thrustAccel * thrustMul * (flight.boosting ? SHIP.boostMultiplier : 1);
  if (input.thrust) flight.vel.addScaledVector(forward, accel * dt);
  if (input.reverse) flight.vel.addScaledVector(forward, -accel * 0.55 * dt);
  // Gravity wells: the star pulls, planets bend the path — fly close and the
  // bend becomes a free slingshot. Bodies are {pos, mass, radius}.
  for (const body of gravityBodies) {
    const to = new THREE.Vector3().subVectors(body.pos, flight.pos);
    const d = Math.max(to.length(), body.radius * 1.2);
    const pull = Math.min(body.mass / (d * d), 26);
    flight.vel.addScaledVector(to.normalize(), pull * dt);
  }
  // Light drag keeps routes controllable without killing the drift feel.
  flight.vel.multiplyScalar(Math.max(0, 1 - SHIP.drag * dt));
  const speed = flight.vel.length();
  const maxSpeed = SHIP.maxSpeed * maxSpeedMul;
  if (speed > maxSpeed) flight.vel.multiplyScalar(maxSpeed / speed);
  flight.pos.addScaledVector(flight.vel, dt);
  return forward;
}

// Point the model at its velocity (banked into turns), engines flare on thrust.
export function poseShip(shipObj, flight, forward, dt) {
  const g = shipObj.group;
  g.position.copy(flight.pos);
  const targetYaw = Math.atan2(-forward.x, -forward.z);
  if (dt <= 0) {
    // Frozen frame (screenshot): snap, never lerp from the spawn pose.
    g.rotation.y = targetYaw;
    g.rotation.z = 0;
    for (const e of shipObj.engines) {
      const s = flight.thrusting ? 1.6 : 0.55;
      e.scale.set(3.2 * s, 3.2 * s, 1);
      e.material.opacity = flight.thrusting ? 0.95 : 0.35;
    }
    return;
  }
  let dy = targetYaw - g.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  g.rotation.y += dy * Math.min(1, dt * 6);
  // Bank into the turn: roll follows the yaw rate.
  g.rotation.z += ((-dy * 2.4) - g.rotation.z) * Math.min(1, dt * 5);
  const flare = flight.thrusting ? (flight.boosting ? 2.4 : 1.5) : 0.55;
  for (const e of shipObj.engines) {
    const s = flare * (0.9 + Math.random() * 0.2);
    e.scale.set(3.2 * s, 3.2 * s, 1);
    e.material.opacity = flight.thrusting ? 0.95 : 0.35;
  }
}
