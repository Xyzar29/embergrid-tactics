// Screenshot staging: ?shot=cover|threat|nova|victory arranges a real, playable
// battle state (same code paths as play) so the maker's screenshots are honest
// renders of the game at its richest moments.

function place(game, name, x, y, hp) {
  const unit = game.state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function setCurrent(game, unit, orderNames) {
  const byName = (n) => game.state.units.find((u) => u.name === n);
  const named = orderNames.map(byName).filter(Boolean);
  const rest = game.state.units.filter((u) => !named.includes(u));
  game.state.order = [...named, ...rest].map((u) => u.id);
  game.state.turnIndex = game.state.order.indexOf(unit.id);
  unit.ap = 2;
  unit.hasMoved = false;
  unit.hasActed = false;
  unit.cooldownLeft = 0;
  game.cursor = { x: unit.x, y: unit.y };
}

function stageCover(game) {
  // Mission 2, Round 3: Ivo the Embermage to act, bridge fight in full swing.
  game.startMission(1, 4242, { silent: true });
  game.state.round = 3;
  place(game, "Bram", 6, 4, 29);
  place(game, "Sella", 3, 3, 24);
  const ivo = place(game, "Ivo", 5, 5, 18);
  place(game, "Mira", 3, 5, 26);
  place(game, "Pell", 2, 1, 20);
  place(game, "Tomas", 5, 3, 31);
  const brute = place(game, "Cinder Brute", 7, 4, 27);
  place(game, "Shrine Revenant", 8, 4, 14);
  place(game, "Cinder Acolyte", 9, 1, 17);
  place(game, "Ash Hound", 9, 5, 11);
  game.unitById(game.state.units.find((u) => u.name === "Bram").id).shield = 6;
  setCurrent(game, ivo, ["Sella", "Ash Hound", "Ivo", "Shrine Revenant", "Mira", "Cinder Brute", "Bram", "Cinder Acolyte"]);
  game.targeting = "move";
  game.targetId = brute.id;
  game.hover = { x: 6, y: 5 };
  game.cursor = { x: brute.x, y: brute.y };
  game.logLines = [
    "Ivo to act — blue is movement, red is Cinder staff range.",
    "Bram holds the bridge, shielded by Mira.",
    "Shrine Revenant at 14 HP: finish it before Round 8!",
    "Sella crits the Ash Hound for 14.",
  ];
  game.dom.boardBanner.hidden = true;
  game.refresh();
}

// Duplicate enemy names (three Ash Hounds) need placement by class, in order.
function placeByClass(game, classId, spots) {
  const units = game.state.units.filter((u) => u.classId === classId);
  spots.forEach(([x, y, hp], i) => {
    const unit = units[i];
    if (!unit) return;
    unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
    if (hp !== undefined) unit.hp = hp;
  });
}

function stageThreat(game) {
  // Mission 1, Round 2: Sella on high ground plans her move with the enemy
  // threat overlay (T) lit — red wash is where the pack can strike next,
  // blue is her movement, red frames her high-ground-extended range.
  game.startMission(0, 4242, { silent: true });
  game.state.round = 2;
  const sella = place(game, "Sella", 1, 4, 24); // high ground: range 2-5
  place(game, "Bram", 6, 4, 30); // holds the bridge approach, inside the threat zone
  place(game, "Tomas", 5, 3, 33);
  place(game, "Ivo", 4, 4, 19); // emberwood cover
  place(game, "Mira", 2, 6, 26); // emberwood cover
  game.unitById(game.state.units.find((u) => u.name === "Bram").id).shield = 6;
  place(game, "Cinder Brute", 9, 4, 34); // east end of the bridge
  placeByClass(game, "hound", [[10, 3, 18], [10, 5, 12], [11, 6, 18]]);
  placeByClass(game, "acolyte", [[11, 2, 17], [10, 7, 14]]); // one in forest cover
  setCurrent(game, sella, ["Bram", "Sella", "Cinder Brute", "Mira", "Ivo", "Tomas"]);
  game.showThreat = true;
  game.targeting = "move";
  game.targetId = null;
  game.targetTile = null;
  game.hover = { x: 2, y: 3 }; // emberwood tile: forecast panel explains cover
  game.cursor = { x: 2, y: 3 };
  game.logLines = [
    "Threat overlay (T): red = pack can strike here next.",
    "Sella on high ground: range 2–5, +2 damage.",
    "Ivo and Mira in emberwood cover: -30% to be hit.",
  ];
  game.dom.boardBanner.hidden = true;
  game.refresh();
}

function stageNova(game) {
  // Mission 3: Ember Nova aimed at the Tyrant's cluster, blast preview lit.
  game.startMission(2, 777, { silent: true });
  game.state.round = 4;
  place(game, "Bram", 4, 6, 30);
  place(game, "Sella", 3, 7, 24);
  const ivo = place(game, "Ivo", 5, 4, 22);
  place(game, "Mira", 6, 6, 21);
  place(game, "Tomas", 7, 6, 33);
  place(game, "Pell", 8, 7, 19);
  place(game, "The Ash Tyrant", 5, 1, 44);
  place(game, "Cinder Brute", 4, 2, 31);
  place(game, "Ash Hound", 5, 3, 18);
  setCurrent(game, ivo, ["Ivo", "The Ash Tyrant", "Mira", "Cinder Brute", "Bram", "Sella"]);
  game.targeting = "ability";
  game.targetTile = { x: 5, y: 2 };
  game.targetId = null;
  game.hover = { x: 5, y: 2 };
  game.cursor = { x: 5, y: 2 };
  game.logLines = [
    "Ember Nova preview: 3×3 blast, 11 damage to everyone inside.",
    "The ash spreads every round — keep moving!",
    "Mira shields Bram before the Brutes close in.",
  ];
  game.dom.boardBanner.hidden = true;
  game.refresh();
}

function stageVictory(game) {
  game.startMission(0, 99, { silent: true });
  game.state.round = 5;
  game.state.over = true;
  game.mode = "victory";
  game.stats = { kills: 6, damage: 118, healed: 24, losses: 0 };
  for (const enemy of game.state.units.filter((u) => u.team === "enemy")) enemy.alive = false;
  place(game, "Bram", 8, 4, 24);
  place(game, "Sella", 7, 3, 24);
  place(game, "Ivo", 6, 5, 15);
  place(game, "Mira", 7, 5, 26);
  place(game, "Tomas", 9, 4, 28);
  const bram = game.state.units.find((u) => u.name === "Bram");
  game.state.turnIndex = game.state.order.indexOf(bram.id);
  game.targetId = null;
  game.logLines = ["Emberwood Crossing is held — every ash creature felled."];
  game.refresh();
  game.showVictory();
}

export function applyShotStage(game, shotName) {
  if (shotName === "cover") stageCover(game);
  else if (shotName === "threat") stageThreat(game);
  else if (shotName === "nova") stageNova(game);
  else if (shotName === "victory") stageVictory(game);
}
