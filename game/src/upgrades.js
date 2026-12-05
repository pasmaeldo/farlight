// upgrades.js — the Ark shipyard: spend banked survey data on ship
// systems. One file, one job: the upgrade table's arithmetic. The game
// reads effective values through the eff* helpers, so a level bought at
// the Ark changes thrust, scan speed, hull and fuel everywhere at once.

import { SHIP, UPGRADES, UPGRADE_KEYS } from './config.js';

export function createUpgrades() {
  return { engine: 0, scanner: 0, hull: 0, tank: 0 };
}

export function upgradeLevel(up, key) {
  return up[key] || 0;
}

export function upgradeMaxed(up, key) {
  return upgradeLevel(up, key) >= UPGRADES[key].levels.length;
}

// Cost of the next level, or null when the track is maxed.
export function upgradeCost(up, key) {
  const lvl = upgradeLevel(up, key);
  if (lvl >= UPGRADES[key].levels.length) return null;
  return UPGRADES[key].levels[lvl].cost;
}

// Buy the next level with banked data. Returns the purchase or null
// (maxed, or not enough banked). Buying hull/tank tops the ship up to
// the new maximum — the Ark refits, it does not leave you half-full.
export function buyUpgrade(res, key) {
  const up = res.upgrades;
  const cost = upgradeCost(up, key);
  if (cost === null || res.banked < cost) return null;
  res.banked -= cost;
  up[key] = upgradeLevel(up, key) + 1;
  res.hull = effHullMax(res);
  res.fuel = effFuelMax(res);
  return { key, level: up[key], cost };
}

function levelValue(up, key, field, base) {
  const lvl = upgradeLevel(up, key);
  if (lvl === 0) return base;
  const v = UPGRADES[key].levels[lvl - 1][field];
  return v === undefined ? base : v;
}

export function effFuelMax(res) { return levelValue(res.upgrades, 'tank', 'fuelMax', SHIP.fuelMax); }
export function effHullMax(res) { return levelValue(res.upgrades, 'hull', 'hullMax', SHIP.hullMax); }
export function effThrustMul(res) { return levelValue(res.upgrades, 'engine', 'thrustMul', 1); }
export function effMaxSpeedMul(res) { return levelValue(res.upgrades, 'engine', 'maxSpeedMul', 1); }
export function effScanSeconds(res) { return levelValue(res.upgrades, 'scanner', 'scanSeconds', SHIP.scanSeconds); }
export function effScanRange(res) { return SHIP.scanRange * levelValue(res.upgrades, 'scanner', 'scanRangeMul', 1); }

// One line per track for the HUD: "ENG ●●○ SCN ●○○ HULL ●○○ TNK ●○○".
export function upgradeSummary(up) {
  return UPGRADE_KEYS.map((k) => {
    const lvl = upgradeLevel(up, k);
    const short = { engine: 'ENG', scanner: 'SCN', hull: 'HULL', tank: 'TNK' }[k];
    return `${short} ${'●'.repeat(lvl)}${'○'.repeat(3 - lvl)}`;
  }).join('  ');
}
