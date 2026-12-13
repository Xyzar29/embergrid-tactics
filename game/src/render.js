// Canvas rendering: dusk terrain, readable overlays, distinct unit silhouettes.
// All art is drawn in code — no image files, nothing loaded over the network.
import { BOARD_COLS, BOARD_ROWS, TILE } from "./data.js";
import { tileKey } from "./board.js";

const px = (t) => t * TILE;
const center = (t) => t * TILE + TILE / 2;

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTerrainTile(ctx, ch, x, y, time) {
  const X = px(x), Y = px(y);
  const checker = (x + y) % 2 === 0;
  const base = {
    ".": checker ? "#3d3a55" : "#36334d",
    F: checker ? "#2c4638" : "#27402f",
    H: checker ? "#5d4f42" : "#544639",
    "~": checker ? "#1d4e63" : "#1a4659",
    B: "#6b4a2e",
    "#": "#2a2438",
    A: checker ? "#3a2626" : "#332222",
    S: checker ? "#4d4258" : "#463c52",
  }[ch] || "#3d3a55";
  ctx.fillStyle = base;
  ctx.fillRect(X, Y, TILE, TILE);

  if (ch === ".") {
    ctx.fillStyle = "rgba(255,190,110,0.10)";
    for (let i = 0; i < 3; i++) {
      const gx = X + 8 + hash2(x * 3 + i, y) * 48, gy = Y + 10 + hash2(x, y * 3 + i) * 44;
      ctx.fillRect(gx, gy, 3, 7);
    }
  } else if (ch === "F") {
    drawEmberTree(ctx, X + 19, Y + 52, 1.18);
    drawEmberTree(ctx, X + 46, Y + 46, 0.92);
    drawEmberTree(ctx, X + 33, Y + 56, 0.7);
    ctx.fillStyle = "rgba(255,170,80,0.5)";
    ctx.beginPath(); ctx.arc(X + 32, Y + 14, 2.4, 0, 7); ctx.fill();
  } else if (ch === "H") {
    ctx.strokeStyle = "rgba(255,220,170,0.35)"; ctx.lineWidth = 2.5;
    for (const r of [24, 16, 8]) {
      ctx.beginPath(); ctx.arc(X + 32, Y + 40, r, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath();
    ctx.moveTo(X + 32, Y + 8); ctx.lineTo(X + 40, Y + 20); ctx.lineTo(X + 24, Y + 20);
    ctx.closePath(); ctx.fill();
  } else if (ch === "~") {
    ctx.strokeStyle = "rgba(140,220,240,0.55)"; ctx.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const wy = Y + 20 + i * 22 + Math.sin(time / 700 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(X + 8, wy);
      ctx.quadraticCurveTo(X + 22, wy - 6, X + 34, wy);
      ctx.quadraticCurveTo(X + 46, wy + 6, X + 57, wy);
      ctx.stroke();
    }
  } else if (ch === "B") {
    ctx.fillStyle = "#7d5836";
    for (let i = 0; i < 4; i++) ctx.fillRect(X + 2, Y + 4 + i * 15, TILE - 4, 11);
    ctx.fillStyle = "#4a3018";
    ctx.fillRect(X + 4, Y, 5, TILE); ctx.fillRect(X + TILE - 9, Y, 5, TILE);
  } else if (ch === "#") {
    ctx.fillStyle = "#453b5e";
    roundedRect(ctx, X + 5, Y + 9, TILE - 10, TILE - 14, 5); ctx.fill();
    ctx.fillStyle = "#574a75";
    roundedRect(ctx, X + 5, Y + 9, TILE - 10, 16, 5); ctx.fill();
    ctx.strokeStyle = "rgba(10,8,18,0.6)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X + 18, Y + 26); ctx.lineTo(X + 28, Y + 40); ctx.lineTo(X + 22, Y + 54);
    ctx.moveTo(X + 44, Y + 24); ctx.lineTo(X + 38, Y + 42);
    ctx.stroke();
  } else if (ch === "A") {
    const glow = 0.55 + 0.3 * Math.sin(time / 420 + x * 1.7 + y);
    ctx.strokeStyle = "rgba(255," + Math.round(90 + glow * 70) + ",30," + glow + ")";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(X + 8, Y + 44); ctx.lineTo(X + 24, Y + 32); ctx.lineTo(X + 36, Y + 42); ctx.lineTo(X + 55, Y + 26);
    ctx.moveTo(X + 24, Y + 32); ctx.lineTo(X + 30, Y + 16);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,150,50," + glow + ")";
    ctx.beginPath(); ctx.arc(X + 46, Y + 48, 3.2, 0, 7); ctx.fill();
  } else if (ch === "S") {
    ctx.strokeStyle = "rgba(255,205,120,0.85)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(X + 32, Y + 32, 23, 0, 7); ctx.stroke();
    ctx.strokeStyle = "rgba(255,205,120,0.35)";
    ctx.beginPath(); ctx.arc(X + 32, Y + 32, 28, 0, 7); ctx.stroke();
    drawLanternPost(ctx, X + 32, Y + 34, 1, time);
  }
  ctx.strokeStyle = "rgba(12,10,22,0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(X + 0.5, Y + 0.5, TILE - 1, TILE - 1);
}

function drawEmberTree(ctx, cx, baseY, s) {
  ctx.fillStyle = "#3a2818";
  ctx.fillRect(cx - 3 * s, baseY - 14 * s, 6 * s, 15 * s);
  const greens = ["#1e5c3a", "#26734a", "#2f8a57"];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    const w = (22 - i * 5) * s, top = baseY - (40 - i * 11) * s;
    ctx.moveTo(cx - w / 2, baseY - 12 * s - i * 10 * s);
    ctx.lineTo(cx + w / 2, baseY - 12 * s - i * 10 * s);
    ctx.lineTo(cx, top);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,170,80,0.85)";
  ctx.beginPath(); ctx.arc(cx + 5 * s, baseY - 24 * s, 2.2 * s, 0, 7); ctx.fill();
}

export function drawLanternPost(ctx, cx, baseY, s, time) {
  const flicker = 0.85 + 0.15 * Math.sin(time / 180 + cx);
  const grad = ctx.createRadialGradient(cx, baseY - 22 * s, 2, cx, baseY - 22 * s, 34 * s);
  grad.addColorStop(0, "rgba(255,190,90," + 0.55 * flicker + ")");
  grad.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, baseY - 22 * s, 34 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = "#2a1c10"; ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(cx, baseY); ctx.lineTo(cx, baseY - 30 * s); ctx.stroke();
  ctx.fillStyle = "#ffcf7d";
  roundedRect(ctx, cx - 7 * s, baseY - 30 * s, 14 * s, 17 * s, 3 * s); ctx.fill();
  ctx.strokeStyle = "#2a1c10"; ctx.lineWidth = 2 * s;
  roundedRect(ctx, cx - 7 * s, baseY - 30 * s, 14 * s, 17 * s, 3 * s); ctx.stroke();
}

// --- overlays: movement, attack range, ability blast, threat, path ---
export function drawOverlays(ctx, view, time) {
  const { state } = view;
  if (view.showThreat && view.threat) {
    ctx.fillStyle = "rgba(229,72,77,0.20)";
    for (const key of view.threat) {
      const [x, y] = key.split(",").map(Number);
      ctx.fillRect(px(x) + 2, px(y) + 2, TILE - 4, TILE - 4);
    }
  }
  if (view.moveTiles) {
    for (const entry of view.moveTiles.values()) {
      ctx.fillStyle = "rgba(64,180,255,0.34)";
      roundedRect(ctx, px(entry.x) + 3, px(entry.y) + 3, TILE - 6, TILE - 6, 8); ctx.fill();
      ctx.fillStyle = "rgba(210,240,255,0.95)";
      ctx.beginPath(); ctx.arc(center(entry.x), center(entry.y), 5, 0, 7); ctx.fill();
      ctx.fillStyle = "#0b2a3d";
      ctx.font = "bold 11px Trebuchet MS, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(entry.cost), center(entry.x), center(entry.y) + 0.5);
    }
  }
  const frameTiles = (tiles, color, width, inset) => {
    if (!tiles) return;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    for (const t of tiles) {
      roundedRect(ctx, px(t.x) + inset, px(t.y) + inset, TILE - inset * 2, TILE - inset * 2, 7);
      ctx.stroke();
    }
  };
  if (view.attackTiles) {
    ctx.fillStyle = "rgba(255,70,60,0.13)";
    for (const t of view.attackTiles) ctx.fillRect(px(t.x) + 2, px(t.y) + 2, TILE - 4, TILE - 4);
  }
  frameTiles(view.attackTiles, "rgba(255,70,60,0.92)", 3.5, 4);
  if (view.abilityTiles) {
    ctx.fillStyle = "rgba(255,170,60,0.14)";
    for (const t of view.abilityTiles) ctx.fillRect(px(t.x) + 2, px(t.y) + 2, TILE - 4, TILE - 4);
  }
  frameTiles(view.abilityTiles, "rgba(255,170,60,0.95)", 3.5, 4);
  if (view.blastTiles) {
    for (const t of view.blastTiles) {
      ctx.fillStyle = "rgba(255,90,20,0.62)";
      roundedRect(ctx, px(t.x) + 2, px(t.y) + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
      roundedRect(ctx, px(t.x) + 5, px(t.y) + 5, TILE - 10, TILE - 10, 6); ctx.stroke();
      ctx.font = "17px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("🔥", center(t.x), center(t.y) + 14);
    }
  }
  // Movement redrawn last so blue stays blue where it overlaps attack range.
  if (view.moveTiles) {
    for (const entry of view.moveTiles.values()) {
      ctx.fillStyle = "rgba(50,160,255,0.42)";
      roundedRect(ctx, px(entry.x) + 7, px(entry.y) + 7, TILE - 14, TILE - 14, 8); ctx.fill();
      ctx.strokeStyle = "rgba(170,225,255,0.95)"; ctx.lineWidth = 2;
      roundedRect(ctx, px(entry.x) + 7, px(entry.y) + 7, TILE - 14, TILE - 14, 8); ctx.stroke();
    }
  }
  if (view.hoverPath && view.hoverPath.length > 1) {
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.setLineDash([2, 9]);
    ctx.beginPath();
    view.hoverPath.forEach((p, i) => {
      const cx = center(p.x), cy = center(p.y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (view.cursor) {
    const X = px(view.cursor.x), Y = px(view.cursor.y), L = 15;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    for (const [cx, cy, dx, dy] of [[X + 3, Y + 3, 1, 1], [X + TILE - 3, Y + 3, -1, 1], [X + 3, Y + TILE - 3, 1, -1], [X + TILE - 3, Y + TILE - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
      ctx.stroke();
    }
  }
  void state; void time;
}

// --- units: one silhouette per class, team ring, HP bar, status badges ---
export function drawUnit(ctx, unit, view, time) {
  const cx = center(unit.drawX ?? unit.x);
  const bob = unit.alive ? Math.sin(time / 480 + unit.id * 1.7) * 1.6 : 0;
  const cy = center(unit.drawY ?? unit.y) + bob;
  const isCurrent = view.currentId === unit.id;
  const isTarget = view.targetId === unit.id;

  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 21, 7, 0, 0, 7); ctx.fill();

  ctx.strokeStyle = unit.team === "hero" ? "#37d0e8" : "#ff5148";
  ctx.lineWidth = isCurrent ? 4.5 : 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 23, 23, 8.5, 0, 0, 7); ctx.stroke();
  if (isCurrent) {
    const pulse = 27 + Math.sin(time / 220) * 3;
    ctx.strokeStyle = "rgba(255,205,120,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 23, pulse, pulse * 0.38, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 52); ctx.lineTo(cx + 9, cy - 52); ctx.lineTo(cx, cy - 40);
    ctx.closePath(); ctx.fill();
  }
  if (isTarget) {
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(cx, cy - 4, 30, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }

  const flash = unit.flashUntil && time < unit.flashUntil;
  const cloak = flash ? "#ffffff" : unit.cloak;
  const big = unit.classId === "brute" || unit.classId === "tyrant";
  const s = big ? 1.22 : 1;

  // cloak body
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx - 15 * s, cy + 23);
  ctx.quadraticCurveTo(cx - 17 * s, cy - 6, cx - 8 * s, cy - 20 * s);
  ctx.lineTo(cx + 8 * s, cy - 20 * s);
  ctx.quadraticCurveTo(cx + 17 * s, cy - 6, cx + 15 * s, cy + 23);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  // belt / sash in class colour
  ctx.fillStyle = flash ? "#ffe9bb" : unit.color;
  ctx.fillRect(cx - 12 * s, cy + 6, 24 * s, 6);
  // head
  ctx.fillStyle = flash ? "#ffffff" : unit.skin;
  ctx.beginPath(); ctx.arc(cx, cy - 27 * s, 10.5 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.stroke();
  // eyes
  ctx.fillStyle = unit.team === "hero" ? "#1c1630" : "#ff3b30";
  ctx.beginPath();
  ctx.arc(cx - 3.6 * s, cy - 27 * s, 1.7, 0, 7);
  ctx.arc(cx + 3.6 * s, cy - 27 * s, 1.7, 0, 7);
  ctx.fill();

  drawClassGear(ctx, unit, cx, cy, s, flash, time);

  // shield bubble
  if (unit.shield > 0) {
    ctx.strokeStyle = "rgba(140,220,255,0.85)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - 6, 29 * s, 0, 7); ctx.stroke();
  }

  // HP bar with numbers — readable at thumbnail size
  const barW = 52, barX = cx - barW / 2, barY = cy - 48 * s;
  ctx.fillStyle = "rgba(10,8,18,0.85)";
  roundedRect(ctx, barX - 2, barY - 2, barW + 4, 13, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#37d67a" : frac > 0.25 ? "#ffb45e" : "#e5484d";
  if (frac > 0) { roundedRect(ctx, barX, barY, barW * frac, 9, 3); ctx.fill(); }
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 10.5px Trebuchet MS, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(unit.hp + "/" + unit.maxHp, cx, barY + 5);

  // class badge
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(cx + 20, cy + 16, 10, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = "12px sans-serif";
  ctx.fillText(unit.icon, cx + 20, cy + 17);

  if (unit.staggered) {
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#ffd98a";
    ctx.fillText("✦ staggered", cx, cy - 60 * s);
  }
}

function drawClassGear(ctx, unit, cx, cy, s, flash, time) {
  const metal = flash ? "#ffffff" : "#cfd8e3";
  ctx.lineCap = "round";
  switch (unit.classId) {
    case "warden": { // horned helm + maul + shield
      ctx.fillStyle = metal;
      ctx.beginPath(); ctx.arc(cx, cy - 30 * s, 11.5 * s, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = metal; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - 11 * s, cy - 32 * s); ctx.quadraticCurveTo(cx - 19 * s, cy - 38 * s, cx - 17 * s, cy - 46 * s);
      ctx.moveTo(cx + 11 * s, cy - 32 * s); ctx.quadraticCurveTo(cx + 19 * s, cy - 38 * s, cx + 17 * s, cy - 46 * s);
      ctx.stroke();
      ctx.fillStyle = "#1f6f7a";
      roundedRect(ctx, cx - 26 * s, cy - 12, 15 * s, 26, 5); ctx.fill();
      ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 2.5;
      roundedRect(ctx, cx - 26 * s, cy - 12, 15 * s, 26, 5); ctx.stroke();
      ctx.strokeStyle = "#6b4a2e"; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(cx + 14 * s, cy + 14); ctx.lineTo(cx + 24 * s, cy - 14); ctx.stroke();
      ctx.fillStyle = metal;
      roundedRect(ctx, cx + 17 * s, cy - 24, 15 * s, 12, 3); ctx.fill();
      break;
    }
    case "arbalist": { // hood + crossbow
      ctx.fillStyle = flash ? "#fff" : "#35511f";
      ctx.beginPath();
      ctx.moveTo(cx - 12 * s, cy - 22 * s);
      ctx.quadraticCurveTo(cx, cy - 46 * s, cx + 12 * s, cy - 22 * s);
      ctx.quadraticCurveTo(cx, cy - 30 * s, cx - 12 * s, cy - 22 * s);
      ctx.fill();
      ctx.strokeStyle = "#6b4a2e"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 8, cy + 2); ctx.lineTo(cx + 27, cy - 6); ctx.stroke();
      ctx.strokeStyle = metal; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx + 24, cy - 16); ctx.lineTo(cx + 30, cy + 4); ctx.stroke();
      ctx.strokeStyle = "#e8dcbf"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx + 24, cy - 16); ctx.lineTo(cx + 18, cy - 6); ctx.lineTo(cx + 30, cy + 4); ctx.stroke();
      break;
    }
    case "embermage": { // pointed hat + flame staff
      ctx.fillStyle = flash ? "#fff" : "#5a2b12";
      ctx.beginPath();
      ctx.moveTo(cx - 14 * s, cy - 33 * s); ctx.lineTo(cx + 14 * s, cy - 33 * s); ctx.lineTo(cx + 3, cy - 58 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - 16 * s, cy - 36 * s, 32 * s, 5);
      ctx.strokeStyle = "#6b4a2e"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 17, cy + 20); ctx.lineTo(cx + 21, cy - 26); ctx.stroke();
      const fl = 1 + Math.sin(time / 130 + unit.id) * 0.16;
      ctx.fillStyle = "#ff9d3c";
      ctx.beginPath(); ctx.ellipse(cx + 21, cy - 34, 7 * fl, 11 * fl, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath(); ctx.ellipse(cx + 21, cy - 31, 3.6, 6, 0, 0, 7); ctx.fill();
      break;
    }
    case "lanterner": { // circlet + held lantern
      ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx, cy - 31 * s, 10.5 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.strokeStyle = "#6b4a2e"; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(cx + 12, cy - 8); ctx.lineTo(cx + 24, cy - 16); ctx.stroke();
      drawLanternPost(ctx, cx + 24, cy + 6, 0.95, time);
      break;
    }
    case "hound": { // ears, snout, tail — a beast, not a person
      ctx.fillStyle = flash ? "#fff" : "#3a2026";
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 6, cy - 34); ctx.lineTo(cx + dir * 13, cy - 50); ctx.lineTo(cx + dir * 14, cy - 32);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = flash ? "#fff" : "#5c3438";
      ctx.beginPath(); ctx.ellipse(cx, cy - 20, 9, 6.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffffff";
      for (const dx of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx - 2, cy - 17); ctx.lineTo(cx + dx + 2, cy - 17); ctx.lineTo(cx + dx, cy - 11);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = flash ? "#fff" : "#3a2026"; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy + 16);
      ctx.quadraticCurveTo(cx - 28, cy + 8 + Math.sin(time / 160 + unit.id) * 4, cx - 26, cy - 6);
      ctx.stroke();
      break;
    }
    case "acolyte": { // tall cowl + candle staff
      ctx.fillStyle = flash ? "#fff" : "#2c1a3d";
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 20);
      ctx.quadraticCurveTo(cx - 10, cy - 54, cx + 2, cy - 56);
      ctx.quadraticCurveTo(cx + 13, cy - 50, cx + 12, cy - 20);
      ctx.quadraticCurveTo(cx, cy - 28, cx - 12, cy - 20);
      ctx.fill();
      ctx.strokeStyle = "#4a3018"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 18, cy + 20); ctx.lineTo(cx + 20, cy - 22); ctx.stroke();
      ctx.fillStyle = "#e8dcbf"; ctx.fillRect(cx + 16.5, cy - 32, 7, 11);
      ctx.fillStyle = "#c95ee8";
      ctx.beginPath(); ctx.ellipse(cx + 20, cy - 37, 3.6, 6, 0, 0, 7); ctx.fill();
      break;
    }
    case "brute": { // horns + slag club
      ctx.strokeStyle = flash ? "#fff" : "#e8dcc8"; ctx.lineWidth = 5;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 10, cy - 38);
        ctx.quadraticCurveTo(cx + dir * 24, cy - 42, cx + dir * 25, cy - 56);
        ctx.stroke();
      }
      ctx.strokeStyle = "#4a3018"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(cx + 16, cy + 16); ctx.lineTo(cx + 30, cy - 16); ctx.stroke();
      ctx.fillStyle = flash ? "#fff" : "#6e3a26";
      ctx.beginPath(); ctx.ellipse(cx + 32, cy - 22, 10, 14, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = "#ff8a3c";
      ctx.beginPath(); ctx.arc(cx + 30, cy - 26, 3, 0, 7); ctx.fill();
      break;
    }
    case "wraith": { // tattered hood, no legs, cold glow
      ctx.fillStyle = "rgba(154,219,232,0.28)";
      ctx.beginPath(); ctx.arc(cx, cy - 8, 30, 0, 7); ctx.fill();
      ctx.fillStyle = flash ? "#fff" : "#22384a";
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy - 20);
      ctx.quadraticCurveTo(cx, cy - 52, cx + 13, cy - 20);
      ctx.quadraticCurveTo(cx + 6, cy - 28, cx, cy - 20);
      ctx.quadraticCurveTo(cx - 6, cy - 28, cx - 13, cy - 20);
      ctx.fill();
      ctx.fillStyle = "#9adbe8";
      ctx.beginPath(); ctx.arc(cx + 20, cy - 12, 5.5, 0, 7); ctx.fill();
      break;
    }
    case "tyrant": { // crown of ash + heart of fire
      ctx.fillStyle = flash ? "#fff" : "#1c0a0e";
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy - 38);
      for (let i = 0; i < 5; i++) {
        ctx.lineTo(cx - 15 + i * 7.5 + 3.75, cy - 56 - (i === 2 ? 6 : 0));
        ctx.lineTo(cx - 15 + (i + 1) * 7.5, cy - 38);
      }
      ctx.closePath(); ctx.fill();
      const pulse = 1 + Math.sin(time / 240) * 0.18;
      ctx.fillStyle = "#ff5148";
      ctx.beginPath(); ctx.arc(cx, cy - 2, 8 * pulse, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath(); ctx.arc(cx, cy - 2, 3.6 * pulse, 0, 7); ctx.fill();
      ctx.strokeStyle = "#2a0e12"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(cx + 18, cy + 18); ctx.lineTo(cx + 32, cy - 24); ctx.stroke();
      ctx.fillStyle = "#ff3b30";
      ctx.beginPath(); ctx.ellipse(cx + 33, cy - 30, 6, 10, 0.4, 0, 7); ctx.fill();
      break;
    }
    default: break;
  }
}

export function drawEffects(ctx, effects, time) {
  for (const fx of effects) {
    const t = (time - fx.born) / fx.life;
    if (t < 0 || t > 1) continue;
    if (fx.kind === "projectile") {
      const x = fx.x0 + (fx.x1 - fx.x0) * t;
      const y = fx.y0 + (fx.y1 - fx.y0) * t - Math.sin(t * Math.PI) * 26;
      ctx.strokeStyle = fx.color; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - (fx.x1 - fx.x0) * 0.09, y - (fx.y1 - fx.y0) * 0.09 + 4);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
    } else if (fx.kind === "burst") {
      for (let i = 0; i < fx.count; i++) {
        const angle = hash2(fx.seed, i) * Math.PI * 2;
        const dist = t * (26 + hash2(i, fx.seed) * 40);
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(fx.x + Math.cos(angle) * dist, fx.y + Math.sin(angle) * dist - t * 18, 3.4 * (1 - t) + 1, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (fx.kind === "ring") {
      ctx.strokeStyle = fx.color; ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, 12 + t * fx.radius, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === "slash") {
      ctx.strokeStyle = fx.color; ctx.lineWidth = 5; ctx.lineCap = "round";
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 30, -0.9 + t * 1.7, -0.1 + t * 1.7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

export function drawFloaters(ctx, floaters, time) {
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const f of floaters) {
    const t = (time - f.born) / f.life;
    if (t < 0 || t > 1) continue;
    ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
    ctx.font = "bold " + (f.size || 21) + "px Trebuchet MS, sans-serif";
    ctx.lineWidth = 4.5; ctx.strokeStyle = "rgba(10,8,18,0.9)";
    const y = f.y - t * 44;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

export function drawBattle(ctx, view, time) {
  const { state } = view;
  ctx.clearRect(0, 0, BOARD_COLS * TILE, BOARD_ROWS * TILE);
  // dusk vignette behind the board edges
  const sky = ctx.createLinearGradient(0, 0, 0, BOARD_ROWS * TILE);
  sky.addColorStop(0, "#2c2344");
  sky.addColorStop(1, "#1c1630");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BOARD_COLS * TILE, BOARD_ROWS * TILE);
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      drawTerrainTile(ctx, state.map[y][x], x, y, time);
    }
  }
  drawOverlays(ctx, view, time);
  const sorted = state.units.filter((u) => u.alive).sort((a, b) => (a.drawY ?? a.y) - (b.drawY ?? b.y));
  for (const unit of sorted) drawUnit(ctx, unit, view, time);
  drawEffects(ctx, view.effects || [], time);
  drawFloaters(ctx, view.floaters || [], time);
  // soft lantern glow at the corners, keeps the board from looking flat
  const glow = ctx.createRadialGradient(0, 0, 60, 0, 0, 560);
  glow.addColorStop(0, "rgba(255,170,80,0.10)");
  glow.addColorStop(1, "rgba(255,170,80,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, BOARD_COLS * TILE, BOARD_ROWS * TILE);
  void tileKey;
}
