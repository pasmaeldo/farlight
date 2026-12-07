// textures.js — every texture in the game is painted in code at boot, from a
// fixed seed, so no external image is ever loaded and every run looks the same.
// Realism comes from value structure and hue-shift, not from photo assets:
// shadows shift cool, highlights shift warm, and nothing is pure black/white.

// THREE comes from the vendored UMD build loaded by index.html as a classic
// script, so modules read it off the window instead of importing it.
const THREE = window.THREE;

export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size, painter) {
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size / 2;
  const ctx = canvas.getContext('2d');
  painter(ctx, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function fillNoise(ctx, w, h, rng, base, spots, alphaMin, alphaMax) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < spots; i++) {
    const x = rng() * w, y = rng() * h, r = 1 + rng() * 14;
    const v = Math.floor(120 + rng() * 135);
    ctx.fillStyle = `rgba(${v},${Math.floor(v * 0.82)},${Math.floor(v * 0.62)},${alphaMin + rng() * (alphaMax - alphaMin)})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

// The dying star: large soft mottling, fine grain, and dim granulation
// cells — a dying red giant reads as one glowing surface with slow
// structure, not a field of bright polka dots. (v1's 520 high-alpha kernels
// read spotty at full size; v2 halves their contrast and doubles their
// size, and adds low-frequency blotches so the eye reads scale, not noise.)
export function starTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    // Dark red-orange base, then fine granulation — a dying red giant is
    // mottled and dark, not a field of big light polka dots.
    ctx.fillStyle = '#8f1f0a';
    ctx.fillRect(0, 0, w, h);
    const rng = makeRng(11);
    // Large-scale mottling: slow warm/cool blotches give the surface scale.
    const blotch = ['rgba(255,110,50,', 'rgba(200,50,20,', 'rgba(255,170,80,', 'rgba(120,20,8,'];
    for (let i = 0; i < 26; i++) {
      const x = rng() * w, y = rng() * h, r = 40 + rng() * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = blotch[(rng() * blotch.length) | 0];
      g.addColorStop(0, `${c}${0.09 + rng() * 0.09})`);
      g.addColorStop(1, `${c}0)`);
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Bright flare streaks: a dying giant throws off tongues of fire.
    for (let i = 0; i < 10; i++) {
      const x = rng() * w, y = rng() * h, len = 26 + rng() * 46;
      const ang = rng() * Math.PI * 2;
      const g = ctx.createLinearGradient(x, y, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.addColorStop(0, 'rgba(255,220,150,0.5)');
      g.addColorStop(1, 'rgba(255,90,42,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 2 + rng() * 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
    }
    // Fine grain, kept dim.
    const grain = ['#ff7a3c', '#e33f2f', '#ffb347', '#a02808', '#ff5a2a'];
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = grain[(rng() * grain.length) | 0];
      ctx.globalAlpha = 0.04 + rng() * 0.10;
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 0.5 + rng() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Granulation cells: fewer, larger, softer — bright kernels, not dots.
    for (let i = 0; i < 320; i++) {
      const x = rng() * w, y = rng() * h, r = 5 + rng() * 13;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,205,130,0.36)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.globalAlpha = 0.3 + rng() * 0.3;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Dark lanes between the cells.
    ctx.globalAlpha = 1;
    for (let i = 0; i < 170; i++) {
      ctx.fillStyle = 'rgba(70,10,4,0.13)';
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 8 + rng() * 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Limb darkening: cool the edges toward deep red.
    const edge = ctx.createLinearGradient(0, 0, 0, h);
    edge.addColorStop(0, 'rgba(60,8,4,0.55)');
    edge.addColorStop(0.5, 'rgba(60,8,4,0)');
    edge.addColorStop(1, 'rgba(60,8,4,0.55)');
    ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
  });
}

export function craterTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    fillNoise(ctx, w, h, makeRng(21), '#8f8f96', 500, 0.2, 0.45);
    const rng = makeRng(22);
    for (let i = 0; i < 130; i++) {
      const x = rng() * w, y = rng() * h, r = 2 + rng() * 16;
      ctx.fillStyle = 'rgba(40,40,48,0.5)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220,220,228,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
    }
  });
}

export function desertTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    fillNoise(ctx, w, h, makeRng(31), '#b57a3e', 700, 0.2, 0.5);
    const rng = makeRng(32);
    // Dune bands: long soft waves, warm light from one side.
    for (let i = 0; i < 26; i++) {
      const y = rng() * h;
      ctx.strokeStyle = `rgba(232,182,76,${0.10 + rng() * 0.16})`;
      ctx.lineWidth = 3 + rng() * 9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x / 90 + i) * 9);
      ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const x = rng() * w, y = rng() * h;
      ctx.fillStyle = 'rgba(70,40,18,0.35)';
      ctx.beginPath(); ctx.arc(x, y, 2 + rng() * 5, 0, Math.PI * 2); ctx.fill();
    }
  });
}

export function oceanTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    const rng = makeRng(41);
    ctx.fillStyle = '#1d4d68'; ctx.fillRect(0, 0, w, h);
    // Shallow teal seas and one long island chain.
    for (let i = 0; i < 60; i++) {
      const x = rng() * w, y = rng() * h, r = 6 + rng() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(57,208,196,0.55)');
      g.addColorStop(1, 'rgba(57,208,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#c9a86a';
    for (let i = 0; i < 9; i++) {
      const x = w * 0.15 + i * w * 0.085, y = h * 0.5 + Math.sin(i * 1.1) * h * 0.16;
      ctx.beginPath(); ctx.ellipse(x, y, 14 + rng() * 18, 7 + rng() * 8, rng() * 2, 0, Math.PI * 2); ctx.fill();
    }
    // Cloud wisps.
    for (let i = 0; i < 70; i++) {
      const x = rng() * w, y = rng() * h, r = 4 + rng() * 16;
      ctx.fillStyle = `rgba(244,236,223,${0.08 + rng() * 0.14})`;
      ctx.beginPath(); ctx.ellipse(x, y, r * 2.4, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }
  });
}

export function volcanicTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    fillNoise(ctx, w, h, makeRng(51), '#3a1512', 500, 0.25, 0.5);
    const rng = makeRng(52);
    // Lava cracks: bright warm lines branching across dark crust.
    for (let i = 0; i < 34; i++) {
      let x = rng() * w, y = rng() * h;
      ctx.strokeStyle = `rgba(255,${90 + Math.floor(rng() * 70)},42,${0.55 + rng() * 0.4})`;
      ctx.lineWidth = 1 + rng() * 2.4;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 7; s++) { x += (rng() - 0.5) * 70; y += (rng() - 0.5) * 40; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}

export function bandedTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    const rng = makeRng(61);
    const bands = ['#d8b98a', '#b98d5f', '#e8d3a8', '#a87a4e', '#d8b98a', '#c49a68', '#efe0b8'];
    let y = 0, i = 0;
    while (y < h) {
      const bh = 8 + rng() * 26;
      ctx.fillStyle = bands[i % bands.length];
      ctx.fillRect(0, y, w, bh);
      y += bh; i++;
    }
    // Turbulence: soft ovals smearing the bands, plus the great storm eye.
    for (let j = 0; j < 120; j++) {
      const x = rng() * w, yy = rng() * h, r = 3 + rng() * 12;
      ctx.fillStyle = `rgba(255,90,42,${0.08 + rng() * 0.12})`;
      ctx.beginPath(); ctx.ellipse(x, yy, r * 2.2, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    }
    const ex = w * 0.68, ey = h * 0.62;
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 26);
    g.addColorStop(0, 'rgba(227,63,47,0.9)');
    g.addColorStop(0.6, 'rgba(200,80,50,0.5)');
    g.addColorStop(1, 'rgba(200,80,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(ex, ey, 34, 20, 0, 0, Math.PI * 2); ctx.fill();
  });
}

export function iceTexture() {
  return canvasTexture(512, (ctx, w, h) => {
    fillNoise(ctx, w, h, makeRng(71), '#a8c8dc', 400, 0.15, 0.35);
    const rng = makeRng(72);
    // Pressure ridges: pale lines cracking the ice, cool shadows.
    for (let i = 0; i < 46; i++) {
      let x = rng() * w, y = rng() * h;
      ctx.strokeStyle = `rgba(240,248,252,${0.3 + rng() * 0.35})`;
      ctx.lineWidth = 0.8 + rng() * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += (rng() - 0.5) * 90; y += (rng() - 0.5) * 30; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,40,64,0.35)';
    ctx.fillRect(0, 0, w, h * 0.08); ctx.fillRect(0, h * 0.92, w, h * 0.08);
  });
}

// Alien glyphs for the First Signal ring: concentric bands of marks.
export function glyphTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0a0e1a'; ctx.fillRect(0, 0, 1024, 64);
  const rng = makeRng(81);
  ctx.fillStyle = '#39d0c4';
  ctx.font = '28px monospace';
  for (let x = 8; x < 1024; x += 42) {
    const ch = '◊○△▽◇◆'.charAt(Math.floor(rng() * 6));
    ctx.globalAlpha = 0.5 + rng() * 0.5;
    ctx.fillText(ch, x, 42);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// The flare wall: a band of fire, painted as vertical flame streaks on
// transparency so the cylinder it wraps reads as a burning front, not a
// solid sheet. Deterministic seed, tileable horizontally.
export function flareWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);
  const rng = makeRng(91);
  // Base wash: a FAINT warm tint only — the sky must stay dark so the
  // flame columns read as fire against it. (A 0.85-alpha wash turned the
  // whole frame into brown fog: the wall adds on both sides of the sky.)
  const base = ctx.createLinearGradient(0, 256, 0, 0);
  base.addColorStop(0, 'rgba(255,80,30,0.22)');
  base.addColorStop(0.5, 'rgba(255,120,40,0.08)');
  base.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 256);
  // Flame columns: SHORT, NARROW, layered — a band of fire hugging the
  // horizon, not a curtain filling the sky. The 4000-tall wall's visible
  // band is only the middle of this texture (horizon ≈ y 124); flames
  // live in y 146–256, i.e. at and below eye level. Each tongue is three
  // layers: wide deep-red edge, orange body, narrow white-hot core.
  // Dark sky between the columns is what makes it read as fire.
  // v4: fewer, WIDER tongues (20, not 30) with more height spread — the
  // v3 columns read as thin parallel rain from inside the front.
  for (let i = 0; i < 20; i++) {
    const x = rng() * 1024;
    const hgt = 50 + rng() * 110;
    const wid = 45 + rng() * 55;
    const layers = [
      [2.2, 0.5, [255, 60, 20]],
      [1.3, 0.7, [255, 140, 40]],
      [0.6, 0.95, [255, 220, 130]],
    ];
    for (const [wMul, aMul, [r, g, b]] of layers) {
      const w = wid * wMul;
      const grad = ctx.createLinearGradient(0, 256, 0, 256 - hgt);
      grad.addColorStop(0, `rgba(${r},${g},${b},${0.9 * aMul})`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},${0.55 * aMul})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, 256);
      ctx.quadraticCurveTo(x - w / 4, 256 - hgt * 0.55, x, 256 - hgt);
      ctx.quadraticCurveTo(x + w / 4, 256 - hgt * 0.55, x + w / 2, 256);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Bright fire line at the very base, and near-white cores near it.
  const line = ctx.createLinearGradient(0, 256, 0, 232);
  line.addColorStop(0, 'rgba(255,210,110,0.9)');
  line.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = line;
  ctx.fillRect(0, 232, 1024, 24);
  for (let i = 0; i < 60; i++) {
    const x = rng() * 1024, y = 200 + rng() * 54;
    ctx.fillStyle = `rgba(255,235,180,${0.4 + rng() * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y, 1.5 + rng() * 3, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

// A soft radial glow sprite (engine, star corona, scan rings).
export function glowTexture(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.4, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
