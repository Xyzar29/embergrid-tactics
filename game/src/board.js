// Board geometry: terrain lookup, movement reach, paths, ranges, line of sight.
import { BOARD_COLS, BOARD_ROWS, TERRAIN } from "./data.js";

export const tileKey = (x, y) => x + "," + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_COLS && y < BOARD_ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainCharAt(state, x, y) {
  if (!inBounds(x, y)) return "#";
  return state.map[y][x];
}

export function terrainAt(state, x, y) {
  return TERRAIN[terrainCharAt(state, x, y)] || TERRAIN["."];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function livingUnits(state, team) {
  return state.units.filter((u) => u.alive && (!team || u.team === team));
}

// Dijkstra over terrain costs. Enemies block passage; allies can be passed
// through but not stopped on. Wraiths drift through ruin walls.
export function reachableTiles(state, unit) {
  const best = new Map();
  const startKey = tileKey(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, from: null });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curEntry = best.get(tileKey(cur.x, cur.y));
    if (!curEntry || cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const ch = terrainCharAt(state, nx, ny);
      let step = TERRAIN[ch].moveCost;
      if (unit.classId === "wraith" && ch === "#") step = 2;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const key = tileKey(nx, ny);
      const known = best.get(key);
      if (!known || cost < known.cost) {
        best.set(key, { x: nx, y: ny, cost, from: tileKey(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Tiles you may actually stop on: unoccupied, and not the start tile.
  const stops = new Map();
  for (const [key, entry] of best) {
    if (key === startKey) continue;
    if (unitAt(state, entry.x, entry.y)) continue;
    stops.set(key, entry);
  }
  return { stops, all: best };
}

export function pathTo(reach, x, y) {
  const path = [];
  let key = tileKey(x, y);
  let guard = 0;
  while (key && guard++ < 64) {
    const entry = reach.all.get(key);
    if (!entry) return null;
    path.unshift({ x: entry.x, y: entry.y });
    key = entry.from;
  }
  return path;
}

// Every tile inside a Manhattan range band — the red attack overlay.
export function tilesInRangeBand(cx, cy, minRange, maxRange) {
  const tiles = [];
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      const d = manhattan(cx, cy, x, y);
      if (d >= minRange && d <= maxRange) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Bresenham line; ruin walls (and only ruin walls) block sight.
export function hasLineOfSight(state, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== bx || y !== by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    if (terrainAt(state, x, y).blocksSight) return false;
  }
  return true;
}

// Effective [min, max] range: high ground stretches ranged attacks by one.
export function effectiveRange(state, unit) {
  const [min, max] = unit.range;
  const bonus = max > 1 && terrainAt(state, unit.x, unit.y).high ? 1 : 0;
  return [min, max + bonus];
}

export function canTarget(state, attacker, target, rangeOverride) {
  if (!target.alive) return false;
  const [min, max] = rangeOverride || effectiveRange(state, attacker);
  const d = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (d < min || d > max) return false;
  if (d > 1 && !hasLineOfSight(state, attacker.x, attacker.y, target.x, target.y)) return false;
  return true;
}

// Tiles an enemy could strike next activation (move + range), for the T overlay.
export function threatTiles(state, unit) {
  const threatened = new Set();
  const reach = reachableTiles(state, unit);
  const origins = [{ x: unit.x, y: unit.y }, ...reach.stops.values()];
  const [, maxRange] = unit.range;
  for (const origin of origins) {
    for (const t of tilesInRangeBand(origin.x, origin.y, 1, maxRange + 1)) {
      threatened.add(tileKey(t.x, t.y));
    }
  }
  return threatened;
}

// Straight-line tiles from a unit through a target, for Piercing Bolt.
export function lineTiles(state, fromX, fromY, toX, toY, length) {
  const dx = Math.sign(toX - fromX), dy = Math.sign(toY - fromY);
  if (dx === 0 && dy === 0) return [];
  if (dx !== 0 && dy !== 0) return [];
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const x = fromX + dx * i, y = fromY + dy * i;
    if (!inBounds(x, y)) break;
    if (terrainAt(state, x, y).blocksSight) break;
    tiles.push({ x, y });
  }
  return tiles;
}

export function blastTiles(cx, cy, radius) {
  const tiles = [];
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (inBounds(x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}
