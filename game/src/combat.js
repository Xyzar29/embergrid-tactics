// Combat maths: forecasts the player can trust, and resolution that explains itself.
import { manhattan, terrainAt } from "./board.js";

// One forecast object drives both the preview panel and the actual roll,
// so what the panel promises is exactly what the dice can do.
export function forecastAttack(state, attacker, target, options = {}) {
  const power = options.power ?? attacker.power;
  const targetTerrain = terrainAt(state, target.x, target.y);
  const attackerTerrain = terrainAt(state, attacker.x, attacker.y);
  const distance = manhattan(attacker.x, attacker.y, target.x, target.y);
  const reasons = [];

  let hit = options.accuracy ?? attacker.accuracy;
  if (targetTerrain.cover) {
    hit -= targetTerrain.cover;
    reasons.push(targetTerrain.name + " cover -" + targetTerrain.cover + "%");
  }
  if (attackerTerrain.high && distance > 1) {
    hit += 10;
    reasons.push("high ground +10%");
  }
  if (target.staggered) {
    hit += 15;
    reasons.push("target staggered +15%");
  }
  if (target.classId === "wraith" && state.map[target.y][target.x] === "A") {
    hit -= 20;
    reasons.push("wraith in ash -20%");
  }
  hit = Math.max(30, Math.min(100, hit));

  let damage = power;
  if (attackerTerrain.high && distance > 1) {
    damage += 2;
    reasons.push("high ground +2 damage");
  }
  const critChance = attacker.crit;
  const critDamage = Math.round(damage * 1.6);
  const shielded = Math.min(target.shield || 0, damage);
  const hpDamage = damage - shielded;
  const kills = hpDamage >= target.hp;

  // Counterattack: a surviving defender in its own range strikes back at 60%.
  let counter = null;
  if (!options.noCounter && target.alive) {
    const [cMin, cMax] = target.range;
    if (distance >= cMin && distance <= cMax) {
      counter = {
        damage: Math.max(1, Math.round(target.power * 0.6)),
        hit: Math.max(30, Math.min(100, target.accuracy - (terrainAt(state, attacker.x, attacker.y).cover || 0))),
      };
    }
  }
  return { hit, damage, critChance, critDamage, shielded, hpDamage, kills, counter, reasons, distance };
}

export function describeForecast(attacker, target, f) {
  const parts = [];
  parts.push(f.hit + "% to hit for " + f.damage);
  if (f.shielded) parts.push(f.shielded + " absorbed by shield");
  if (f.kills) parts.push("LETHAL");
  else parts.push("leaves " + Math.max(0, target.hp - f.hpDamage) + " HP");
  if (f.counter) parts.push("counter " + f.counter.damage + " at " + f.counter.hit + "%");
  return parts.join(" · ");
}

// Apply damage through shield first. Returns what actually happened.
export function applyDamage(state, target, rawDamage) {
  const absorbed = Math.min(target.shield || 0, rawDamage);
  target.shield = (target.shield || 0) - absorbed;
  const hpLoss = rawDamage - absorbed;
  target.hp -= hpLoss;
  let died = false;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    died = true;
  }
  return { absorbed, hpLoss, died };
}

export function rollAttack(state, attacker, target, forecast) {
  const roll = state.rng() * 100;
  if (roll >= forecast.hit) {
    const why = forecast.reasons.find((r) => r.includes("cover") || r.includes("ash"));
    return { outcome: "miss", damage: 0, why: why ? "Missed — " + why : "Missed!" };
  }
  const crit = state.rng() * 100 < forecast.critChance;
  return {
    outcome: crit ? "crit" : "hit",
    damage: crit ? forecast.critDamage : forecast.damage,
    why: crit ? "Critical!" : "",
  };
}

// Seeded RNG so screenshot staging and replays are deterministic.
export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
