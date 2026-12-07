// solarSystem.js — builds the Ember system: the dying star, six worlds, the
// asteroid belt, the Ark station, the hidden First Signal ring, the advancing
// flare front, and the starfield. One light source (the star) lights it all.

// THREE comes from the vendored UMD build loaded by index.html as a classic
// script, so modules read it off the window instead of importing it.
const THREE = window.THREE;

import { PLANETS, ARK, BELT, FIRST_SIGNAL, DISTRESS } from './config.js';
import {
  makeRng, starTexture, craterTexture, desertTexture, oceanTexture,
  volcanicTexture, bandedTexture, iceTexture, glyphTexture, glowTexture,
  flareWallTexture,
} from './textures.js';

const TEXTURE_FOR = {
  craters: craterTexture, desert: desertTexture, ocean: oceanTexture,
  volcanic: volcanicTexture, bands: bandedTexture, ice: iceTexture,
};

function planetPosition(p, t) {
  const a = THREE.MathUtils.degToRad(p.angle) + t * p.speed;
  return new THREE.Vector3(Math.cos(a) * p.orbit, 0, Math.sin(a) * p.orbit);
}

export function buildSolarSystem(scene) {
  const out = { planets: [], beltRocks: [], ark: null, firstSignal: null, flare: null, star: null, atmo: [], rings: [] };

  // --- The star: Ember, a red giant filling the sky. ---
  const star = new THREE.Mesh(
    new THREE.SphereGeometry(220, 48, 32),
    new THREE.MeshBasicMaterial({ map: starTexture() }),
  );
  scene.add(star);
  out.star = star;

  // Corona: two additive glow shells so the star reads as light, not a ball.
  const coronaTex = glowTexture('rgba(255,190,110,0.9)', 'rgba(255,90,42,0)');
  const coronas = [];
  for (const scale of [1200, 1900]) {
    const corona = new THREE.Sprite(new THREE.SpriteMaterial({
      map: coronaTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    corona.scale.set(scale, scale, 1);
    scene.add(corona);
    coronas.push(corona);
  }
  out.corona = coronas;

  // --- The flare wall: a band of fire at the front's radius. ---
  // v2's faint full sphere was invisible (opacity 0.03–0.08); v1's
  // wireframe cage and the torus ring both read as artifacts. A wall band
  // reads as a front: from outside it is a glowing horizon of flame, from
  // inside it is the far side of the fire, low on the sky. The flame
  // texture is additive and the band is short (open cylinder), so it never
  // washes the frame. main.js resizes it to flareRadius() every frame.
  // The wall is 4000 tall on purpose: from inside, its top and bottom
  // edges stay out of frame, so no hard edge cuts the sky (a 1400-tall
  // wall showed its bottom edge as a dark band across the lower frame).
  const wallGeo = new THREE.CylinderGeometry(1, 1, 4000, 96, 1, true);
  const wallMat = new THREE.MeshBasicMaterial({
    map: flareWallTexture(), transparent: true, opacity: 0.7,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const flareWall = new THREE.Mesh(wallGeo, wallMat);
  flareWall.renderOrder = 2;
  scene.add(flareWall);
  out.flareWall = flareWall;

  // --- Embers: burning motes drifting off the star. ---
  // A point cloud that follows the camera; the motes drift outward and
  // wrap, so the air itself feels hot. Opacity is driven by how deep the
  // camera sits inside the front (main.js).
  const emberCount = 420;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  const emberRng = makeRng(123);
  for (let i = 0; i < emberCount; i++) {
    emberPos[i * 3] = (emberRng() - 0.5) * 1600;
    emberPos[i * 3 + 1] = (emberRng() - 0.5) * 1600;
    emberPos[i * 3 + 2] = (emberRng() - 0.5) * 1600;
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberMat = new THREE.PointsMaterial({
    color: 0xffa050, size: 3.2, sizeAttenuation: true,
    transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  scene.add(embers);
  out.embers = embers;

  // --- The derelict: a distress pod adrift just inside the belt. ---
  // A battered cylinder, a broken panel, one blinking amber light. It
  // tumbles slowly; the light goes steady teal when the crew is rescued,
  // dark when the flare takes it (main.js drives both).
  const pod = new THREE.Group();
  const podHull = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3.6, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.85, metalness: 0.4 }),
  );
  podHull.rotation.z = Math.PI / 2.4;
  pod.add(podHull);
  const podPanel = new THREE.Mesh(
    new THREE.BoxGeometry(7, 0.4, 4),
    new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.6, metalness: 0.7 }),
  );
  podPanel.position.set(2, 3.4, 1);
  podPanel.rotation.set(0.4, 0.3, 0.9);
  pod.add(podPanel);
  const podLight = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,179,71,0.95)', 'rgba(255,179,71,0)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  podLight.scale.set(26, 26, 1);
  podLight.position.set(-5, 2, 0);
  pod.add(podLight);
  const podA = THREE.MathUtils.degToRad(DISTRESS.angle);
  pod.position.set(Math.cos(podA) * DISTRESS.orbit, 18, Math.sin(podA) * DISTRESS.orbit);
  scene.add(pod);
  out.distress = { group: pod, light: podLight, hull: podHull };

  // The one key light in the whole game: warm, from the star's direction.
  const key = new THREE.DirectionalLight(0xffb070, 1.5);
  key.position.set(1, 0.35, 0.4).normalize().multiplyScalar(1000);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x223044, 0.65));
  const rim = new THREE.DirectionalLight(0x7fc4e8, 0.25); // cool counter-light
  rim.position.set(-800, 200, -600);
  scene.add(rim);

  // --- Planets: procedural textures, slow true orbits, axial tilt. ---
  for (const p of PLANETS) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius, 40, 28),
      new THREE.MeshStandardMaterial({ map: TEXTURE_FOR[p.texture](), roughness: 0.95, metalness: 0.02 }),
    );
    mesh.rotation.z = 0.12 + (p.orbit % 7) * 0.03;
    mesh.userData.planet = p;
    scene.add(mesh);
    // A soft atmosphere rim on the worlds that have air.
    if (p.kind === 'ocean' || p.kind === 'gas' || p.kind === 'ice') {
      const atmo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture('rgba(127,196,232,0.35)', 'rgba(127,196,232,0)'),
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      }));
      atmo.scale.set(p.radius * 2.7, p.radius * 2.7, 1);
      mesh.add(atmo);
      // A billboard halo fills the frame when the camera is close to the
      // planet; main.js fades it out by camera distance.
      out.atmo.push({ sprite: atmo, mesh });
    }
    if (p.rings) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.radius * 1.35, p.radius * 2.15, 64),
        new THREE.MeshBasicMaterial({
          color: 0xd8c49a, side: THREE.DoubleSide, transparent: true, opacity: 0.55,
        }),
      );
      ring.rotation.x = Math.PI / 2 - 0.32;
      mesh.add(ring);
      // A ring plane fills the frame when the camera is inside its radius;
      // main.js fades it out by camera distance, like the atmosphere halos.
      out.rings.push({ mesh: ring, planet: mesh, base: 0.55 });
    }
    out.planets.push(mesh);
  }

  // --- The asteroid belt: instanced rocks, one draw call. ---
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: 1, metalness: 0.05 });
  const belt = new THREE.InstancedMesh(rockGeo, rockMat, BELT.count);
  const rng = makeRng(99);
  const dummy = new THREE.Object3D();
  const rocks = [];
  for (let i = 0; i < BELT.count; i++) {
    const a = rng() * Math.PI * 2;
    const r = BELT.inner + rng() * (BELT.outer - BELT.inner);
    const s = 2 + rng() * 7;
    dummy.position.set(Math.cos(a) * r, (rng() - 0.5) * 36, Math.sin(a) * r);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.set(s, s * (0.6 + rng() * 0.7), s);
    dummy.updateMatrix();
    belt.setMatrixAt(i, dummy.matrix);
    rocks.push({ pos: dummy.position.clone(), size: s, mined: 0, angle: a, orbit: r, index: i });
  }
  belt.instanceMatrix.needsUpdate = true;
  scene.add(belt);
  out.belt = belt;
  out.beltRocks = rocks;

  // --- The Ark: a ring station with docking lights, home base. ---
  const ark = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(26, 3.2, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0x8a93a5, roughness: 0.5, metalness: 0.75 }),
  );
  ark.add(ring);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 5, 18, 12),
    new THREE.MeshStandardMaterial({ color: 0x4a5160, roughness: 0.55, metalness: 0.7 }),
  );
  hub.rotation.x = Math.PI / 2;
  ark.add(hub);
  const dockLight = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(57,208,196,0.95)', 'rgba(57,208,196,0)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  dockLight.scale.set(30, 30, 1);
  ark.add(dockLight);
  ark.rotation.x = 0.5;
  scene.add(ark);
  out.ark = ark;

  // --- The First Signal: a derelict alien ring, far out, glyphs glowing. ---
  // Hidden until triangulated: the mesh starts nearly invisible (a shimmer).
  const signal = new THREE.Group();
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(FIRST_SIGNAL.radius, 4.5, 14, 72),
    new THREE.MeshStandardMaterial({
      color: 0x1c2a33, roughness: 0.4, metalness: 0.85,
      emissive: 0x0a2a28, emissiveIntensity: 0.4,
    }),
  );
  signal.add(ringMesh);
  const glyphBand = new THREE.Mesh(
    new THREE.TorusGeometry(FIRST_SIGNAL.radius, 5.4, 8, 72),
    new THREE.MeshBasicMaterial({
      map: glyphTexture(), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  signal.add(glyphBand);
  const signalGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(57,208,196,0.8)', 'rgba(57,208,196,0)'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.0,
  }));
  signalGlow.scale.set(420, 420, 1);
  signal.add(signalGlow);
  signal.position.set(
    Math.cos(THREE.MathUtils.degToRad(FIRST_SIGNAL.angle)) * FIRST_SIGNAL.orbit, 60,
    Math.sin(THREE.MathUtils.degToRad(FIRST_SIGNAL.angle)) * FIRST_SIGNAL.orbit,
  );
  scene.add(signal);
  out.firstSignal = { group: signal, glyphBand, signalGlow };

  // The flare front IS drawn in 3D now: a flame-textured wall band at the
  // front's radius (v3) plus drifting embers — see main.js updateFlare().
  // The front also lives on the HUD (star map ring, FLARE IN clock).

  // --- Starfield: three parallax layers of points. ---
  const starGeo = new THREE.BufferGeometry();
  const starCount = 5200;
  const pos = new Float32Array(starCount * 3);
  const starRng = makeRng(7);
  for (let i = 0; i < starCount; i++) {
    const r = 9000 + starRng() * 6000;
    const th = starRng() * Math.PI * 2;
    const ph = Math.acos(2 * starRng() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.6;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xf4ecdf, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.9,
  }));
  scene.add(stars);

  // --- Nebulae: faint deep-colour washes far out, so the sky is never
  // pure black. Very low alpha, additive — they tint the dark, they never
  // light the frame. (v4: the v3 sky read empty in the cover shot.)
  const nebulae = [];
  const nebDefs = [
    { c: ['rgba(255,90,42,0.10)', 'rgba(255,90,42,0)'], pos: [9000, 1500, 2000], s: 7500 },
    { c: ['rgba(57,208,196,0.08)', 'rgba(57,208,196,0)'], pos: [-7000, -1000, 8000], s: 6500 },
    { c: ['rgba(120,90,200,0.08)', 'rgba(120,90,200,0)'], pos: [3000, 2500, -9500], s: 8000 },
    { c: ['rgba(255,179,71,0.07)', 'rgba(255,179,71,0)'], pos: [-9000, 2000, -4000], s: 6000 },
    { c: ['rgba(255,90,42,0.07)', 'rgba(255,90,42,0)'], pos: [1000, -2500, 10000], s: 7000 },
  ];
  for (const n of nebDefs) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(n.c[0], n.c[1]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    spr.scale.set(n.s, n.s, 1);
    spr.position.set(n.pos[0], n.pos[1], n.pos[2]);
    scene.add(spr);
    nebulae.push(spr);
  }
  out.nebulae = nebulae;

  return out;
}

// Advance orbits, spin the star, reveal the signal, tumble the derelict
// and blink its light. The flare wall/embers are driven by main.js
// (updateFlare), which knows the camera position and the mission clock.
export function updateSolarSystem(sys, t, signalRevealed) {
  sys.star.rotation.y = t * 0.004;
  for (const c of sys.corona) c.material.opacity = 0.65 + Math.sin(t * 1.2) * 0.08;
  sys.distress.group.rotation.y = t * 0.12;
  sys.distress.group.rotation.x = Math.sin(t * 0.07) * 0.2;
  // Distress light blinks amber while the crew waits; steady once rescued,
  // dark once lost (main.js sets userData.state).
  const st = sys.distress.group.userData.state || 'waiting';
  if (st === 'waiting') {
    sys.distress.light.material.opacity = 0.35 + 0.65 * (Math.sin(t * 4) > 0 ? 1 : 0.55);
  } else if (st === 'rescued') {
    sys.distress.light.material.opacity = 0.9;
  } else {
    sys.distress.light.material.opacity = 0;
  }
  for (const mesh of sys.planets) {
    const p = mesh.userData.planet;
    mesh.position.copy(planetPosition(p, t));
    mesh.rotation.y = t * 0.02;
  }
  const arkA = THREE.MathUtils.degToRad(ARK.angle) + t * 0.006;
  sys.ark.position.set(Math.cos(arkA) * ARK.orbit, 12, Math.sin(arkA) * ARK.orbit);
  sys.ark.rotation.z = t * 0.1;
  sys.firstSignal.group.rotation.y = t * 0.03;
  sys.firstSignal.group.rotation.x = Math.sin(t * 0.05) * 0.08;
  const target = signalRevealed ? 0.9 : 0.06;
  sys.firstSignal.glyphBand.material.opacity += (target - sys.firstSignal.glyphBand.material.opacity) * 0.02;
  sys.firstSignal.signalGlow.material.opacity += ((signalRevealed ? 0.55 : 0.05) - sys.firstSignal.signalGlow.material.opacity) * 0.02;
}

export { planetPosition };
