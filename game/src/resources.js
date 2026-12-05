// resources.js — the numbers the route is decided on: fuel, hull, survey
// data (carried vs banked), the mission clock, and the flare front that
// turns the map into a countdown. Every decision spends one of these.

import { SHIP, MISSION_SECONDS, FLARE_START_RADIUS, FLARE_END_RADIUS, WIN_BANKED_DATA } from './config.js';
import { createUpgrades, effFuelMax, effHullMax } from './upgrades.js';

export function createResources() {
  return {
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    data: 0,        // carried, unbanked survey data
    banked: 0,      // banked at the Ark — the number that wins (and buys upgrades)
    upgrades: createUpgrades(),
    elapsed: 0,     // mission seconds
    collisionCooldown: 0,
    flareDamageTick: 0,
  };
}

export function flareRadius(res) {
  const k = Math.min(1, res.elapsed / MISSION_SECONDS);
  return FLARE_START_RADIUS + (FLARE_END_RADIUS - FLARE_START_RADIUS) * k;
}

export function timeLeft(res) {
  return Math.max(0, MISSION_SECONDS - res.elapsed);
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Tick the mission: fuel burn, flare damage, collision cooldown, clock.
export function tickResources(res, flight, dt, shipDistanceFromStar) {
  res.elapsed += dt;
  if (res.collisionCooldown > 0) res.collisionCooldown -= dt;
  if (flight.thrusting) {
    res.fuel -= (flight.boosting ? SHIP.fuelBoostPerSec : SHIP.fuelThrustPerSec) * dt;
  }
  if (res.fuel <= 0) {
    res.fuel = 0;
    flight.thrusting = false;
  }
  // Inside the flare front the hull burns.
  if (shipDistanceFromStar < flareRadius(res)) {
    res.hull -= SHIP.flareDamagePerSec * dt;
    res.flareDamageTick += dt;
  }
  return res;
}

export function damageHull(res, amount) {
  if (res.collisionCooldown > 0) return false;
  res.hull = Math.max(0, res.hull - amount);
  res.collisionCooldown = SHIP.collisionCooldownSec;
  return true;
}

export function addData(res, amount) {
  res.data += amount;
  return res.data;
}

export function bankData(res) {
  const amount = res.data;
  res.banked += amount;
  res.data = 0;
  res.fuel = effFuelMax(res);
  res.hull = effHullMax(res);
  return amount;
}

export function hasWon(res, triangulated) {
  return triangulated && res.banked >= WIN_BANKED_DATA;
}

export function isDead(res) {
  return res.hull <= 0;
}

export function isFlareOver(res) {
  return res.elapsed >= MISSION_SECONDS;
}
