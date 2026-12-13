// Enemy AI: every ash creature scores every tile it can reach against every
// keeper it could strike from there, then takes the best combined plan.
// Kills, wounded targets, cover, high ground and staying out of the ash all count.
import { canTarget, manhattan, pathTo, reachableTiles, terrainAt } from "./board.js";
import { forecastAttack } from "./combat.js";

function scoreTileForUnit(state, unit, x, y) {
  const terrain = terrainAt(state, x, y);
  let score = 0;
  score += (terrain.cover || 0) * 0.22;          // prefer cover
  if (terrain.high && unit.range[1] > 1) score += 7; // ranged units take the hill
  if (terrain.hazard) score -= 26;               // never end a turn in the ash if avoidable
  if (terrain.shrine) score -= 6;                // shrines are for keepers
  // Melee units want contact; ranged units keep a respectful distance.
  const heroes = state.units.filter((u) => u.alive && u.team === "hero");
  if (heroes.length) {
    const nearest = Math.min(...heroes.map((h) => manhattan(x, y, h.x, h.y)));
    if (unit.range[1] === 1) score -= nearest * 2.4;
    else score -= Math.abs(nearest - 3) * 1.6;
  }
  return score;
}

function scoreAttack(state, unit, target, fromX, fromY) {
  // Forecast as if the unit already stood on the candidate tile.
  const ghost = { ...unit, x: fromX, y: fromY };
  const f = forecastAttack(state, ghost, target);
  let score = (f.hit / 100) * f.hpDamage * 3.2;
  if (f.kills) score += 90;                                   // finish the wounded
  score += (1 - target.hp / target.maxHp) * 26;               // focus fire
  if (target.classId === "lanterner") score += 14;            // kill the healer first
  if (target.classId === "embermage") score += 9;
  if (f.counter) score -= (f.counter.hit / 100) * f.counter.damage * 1.7;
  if (unit.abilityKind === "slam" && f.kills) score += 10;
  return { score, forecast: f };
}

// Returns { path, destination, targetId, useAbility } for one enemy activation.
export function chooseEnemyActivation(state, unit) {
  const reach = reachableTiles(state, unit);
  const origins = [{ x: unit.x, y: unit.y, cost: 0 }, ...reach.stops.values()];
  const heroes = state.units.filter((u) => u.alive && u.team === "hero");
  let best = null;

  for (const origin of origins) {
    const tileScore = scoreTileForUnit(state, unit, origin.x, origin.y);
    const ghost = { ...unit, x: origin.x, y: origin.y };
    for (const hero of heroes) {
      if (!canTarget(state, ghost, hero)) continue;
      const { score } = scoreAttack(state, unit, hero, origin.x, origin.y);
      const total = tileScore + score;
      if (!best || total > best.total) {
        best = { total, destination: origin, targetId: hero.id, useAbility: false };
      }
      // Signature abilities when they clearly pay off.
      if (unit.cooldownLeft <= 0 && unit.abilityKind === "slam") {
        const boosted = total + 16;
        if (boosted > best.total) best = { total: boosted, destination: origin, targetId: hero.id, useAbility: true };
      }
      if (unit.cooldownLeft <= 0 && unit.abilityKind === "ashfall") {
        const clustered = heroes.filter((h) => manhattan(h.x, h.y, hero.x, hero.y) <= 1).length;
        if (clustered >= 2 && total + 30 > best.total) {
          best = { total: total + 30, destination: origin, targetId: hero.id, useAbility: true };
        }
      }
    }
    // No attack from here: still consider advancing to a strong tile.
    const advance = tileScore + (unit.range[1] === 1 ? 4 : 0);
    if (!best || advance > best.total) {
      best = { total: advance, destination: origin, targetId: null, useAbility: false };
    }
  }

  if (!best) return { path: null, destination: { x: unit.x, y: unit.y }, targetId: null, useAbility: false };
  const path = (best.destination.x === unit.x && best.destination.y === unit.y)
    ? null
    : pathTo(reach, best.destination.x, best.destination.y);
  return { path, destination: best.destination, targetId: best.targetId, useAbility: best.useAbility };
}
