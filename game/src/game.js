// EMBERGRID game orchestration: campaign flow, initiative turns, input,
// abilities, enemy activations, and the title / help / victory / defeat screens.
import { ALL_CLASSES, BOARD_COLS, BOARD_ROWS, HERO_CLASSES, MISSIONS, TILE } from "./data.js";
import {
  blastTiles, canTarget, effectiveRange, hasLineOfSight, lineTiles, manhattan,
  pathTo, reachableTiles, terrainAt, threatTiles, tileKey, tilesInRangeBand, unitAt,
} from "./board.js";
import { applyDamage, describeForecast, forecastAttack, makeRng, rollAttack } from "./combat.js";
import { chooseEnemyActivation } from "./ai.js";
import { drawBattle } from "./render.js";
import { SoundEngine } from "./audio.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ABILITY_RANGE = { push: [1, 1], pierce: [1, 5], nova: [1, 3], mend: [0, 3], slam: [1, 1], ashfall: [1, 3] };

export class EmbergridGame {
  constructor(dom) {
    this.dom = dom;
    this.ctx = dom.canvas.getContext("2d");
    this.ctx.scale(1.5, 1.5);
    this.sound = new SoundEngine();
    this.mode = "title";
    this.missionIndex = 0;
    this.state = null;
    this.targeting = "move";
    this.cursor = { x: 2, y: 4 };
    this.hover = null;
    this.targetId = null;
    this.targetTile = null;
    this.busy = false;
    this.effects = [];
    this.floaters = [];
    this.logLines = [];
    this.showThreat = false;
    this.undoSnapshot = null;
    this.stats = { kills: 0, damage: 0, healed: 0, losses: 0 };
    this.unlocked = this.loadProgress();
    this.bindInput();
    this.startMission(0, 20261214, { silent: true });
    this.showTitle();
    requestAnimationFrame((t) => this.frame(t));
  }

  loadProgress() {
    try {
      const raw = localStorage.getItem("embergrid-progress");
      if (raw) return Math.min(MISSIONS.length, Math.max(1, JSON.parse(raw).unlocked || 1));
    } catch (err) { /* private mode: progress simply does not persist */ }
    return 1;
  }

  saveProgress() {
    try { localStorage.setItem("embergrid-progress", JSON.stringify({ unlocked: this.unlocked })); }
    catch (err) { /* ignore */ }
  }

  // ---------- mission setup ----------
  makeUnit(classId, name, x, y, team, id) {
    const c = ALL_CLASSES[classId];
    return {
      id, classId, name, x, y, drawX: x, drawY: y, team,
      className: c.className, icon: c.icon, color: c.color, cloak: c.cloak, skin: c.skin,
      hp: c.hp, maxHp: c.hp, move: c.move, speed: c.speed, power: c.power,
      range: [...c.range], accuracy: c.accuracy, crit: c.crit,
      weapon: c.weapon, ability: c.ability, abilityKind: c.abilityKind,
      cooldown: c.cooldown, cooldownLeft: 0, blurb: c.blurb,
      alive: true, shield: 0, staggered: false, ap: 0, hasMoved: false, hasActed: false,
      flashUntil: 0,
    };
  }

  startMission(index, seed = 20261214, options = {}) {
    this.missionIndex = index;
    const mission = MISSIONS[index];
    let id = 1;
    const units = [
      ...mission.heroes.map(([c, n, x, y]) => this.makeUnit(c, n, x, y, "hero", id++)),
      ...mission.enemies.map(([c, n, x, y]) => this.makeUnit(c, n, x, y, "enemy", id++)),
    ];
    this.state = {
      mission, map: mission.map.map((row) => row.split("")),
      units, round: 1, rng: makeRng(seed + index * 7919),
      order: [], turnIndex: 0, over: false,
    };
    this.stats = { kills: 0, damage: 0, healed: 0, losses: 0 };
    this.logLines = [];
    this.effects = [];
    this.floaters = [];
    this.targetId = null;
    this.targetTile = null;
    this.undoSnapshot = null;
    this.buildInitiative();
    this.mode = "battle";
    this.dom.overlay.hidden = true;
    this.dom.objectiveText.textContent = mission.objective;
    this.log("Mission " + (index + 1) + ": " + mission.title + " — " + mission.objective + ".");
    this.beginActivation({ silent: options.silent });
    this.refresh();
  }

  buildInitiative() {
    // Speed decides activation order each round; heroes win ties.
    this.state.order = this.state.units
      .filter((u) => u.alive)
      .sort((a, b) => b.speed - a.speed || (a.team === b.team ? a.id - b.id : a.team === "hero" ? -1 : 1))
      .map((u) => u.id);
    this.state.turnIndex = 0;
  }

  currentUnit() {
    if (!this.state) return null;
    const id = this.state.order[this.state.turnIndex];
    return this.state.units.find((u) => u.id === id) || null;
  }

  unitById(id) {
    return this.state.units.find((u) => u.id === id) || null;
  }

  beginActivation(options = {}) {
    const unit = this.currentUnit();
    if (!unit) return;
    unit.ap = unit.staggered ? 1 : 2;
    if (unit.staggered) this.log(unit.name + " is staggered — only 1 action point.");
    unit.staggered = false;
    unit.hasMoved = false;
    unit.hasActed = false;
    if (unit.cooldownLeft > 0) unit.cooldownLeft -= 1;
    this.targeting = "move";
    this.targetId = null;
    this.targetTile = null;
    this.undoSnapshot = null;
    this.cursor = { x: unit.x, y: unit.y };
    if (!options.silent) {
      this.sound.turnChime(unit.team === "hero");
      this.showBanner(unit.team === "hero" ? unit.name + " — your move" : unit.name + " acts");
    }
    this.refresh();
    if (unit.team === "enemy" && !this.state.over && !options.silent) {
      this.runEnemyActivation(unit);
    }
  }

  async endActivation() {
    const unit = this.currentUnit();
    if (!unit || this.state.over) return;
    this.applyEndOfTurnTerrain(unit);
    if (this.checkBattleEnd()) return;
    await sleep(180);
    this.advanceTurn();
  }

  advanceTurn() {
    const state = this.state;
    let guard = 0;
    do {
      state.turnIndex += 1;
      if (state.turnIndex >= state.order.length) {
        state.round += 1;
        if (state.mission.ashSpreads) this.spreadAsh();
        if (state.mission.roundLimit && state.round > state.mission.roundLimit) {
          this.loseBattle("The ash tide rose and swallowed the shrine light.");
          return;
        }
        this.log("— Round " + state.round + " —");
        this.buildInitiative();
      }
      guard += 1;
    } while (guard < 40 && !(this.currentUnit() && this.currentUnit().alive));
    this.beginActivation();
  }

  spreadAsh() {
    const state = this.state;
    const candidates = [];
    for (let y = 0; y < BOARD_ROWS; y++) {
      for (let x = 0; x < BOARD_COLS; x++) {
        if (state.map[y][x] !== ".") continue;
        const nearAsh = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .some(([dx, dy]) => state.map[y + dy] && state.map[y + dy][x + dx] === "A");
        if (nearAsh && !unitAt(state, x, y)) candidates.push({ x, y });
      }
    }
    for (let i = 0; i < 2 && candidates.length; i++) {
      const pick = candidates.splice(Math.floor(state.rng() * candidates.length), 1)[0];
      state.map[pick.y][pick.x] = "A";
      this.addFloater(pick.x, pick.y, "ash spreads", "#ff8a5e", 15);
    }
    if (candidates.length) this.log("The burning ash spreads across the caldera.");
  }

  applyEndOfTurnTerrain(unit) {
    if (!unit.alive) return;
    const terrain = terrainAt(this.state, unit.x, unit.y);
    if (terrain.hazard) {
      const result = applyDamage(this.state, unit, terrain.hazard);
      this.addFloater(unit.x, unit.y, "-" + result.hpLoss + " ash burn", "#ff8a5e");
      this.log(unit.name + " ends in burning ash and takes " + result.hpLoss + ".");
      if (result.died) this.onUnitDeath(unit);
    }
    if (terrain.shrine && unit.team === "hero") {
      const healed = Math.min(6, unit.maxHp - unit.hp);
      unit.hp += healed;
      unit.shield = Math.max(unit.shield, 6);
      this.stats.healed += healed;
      this.addFloater(unit.x, unit.y, "+" + healed + " shrine", "#7fe38a");
      this.log("The shrine restores " + unit.name + " and shields them.");
      this.sound.heal();
    }
  }

  checkBattleEnd() {
    const state = this.state;
    if (state.over) return true;
    const heroesAlive = state.units.some((u) => u.alive && u.team === "hero");
    if (!heroesAlive) {
      this.loseBattle("The last lantern goes out.");
      return true;
    }
    const mission = state.mission;
    if (mission.objectiveKind === "rout") {
      if (!state.units.some((u) => u.alive && u.team === "enemy")) {
        this.winBattle();
        return true;
      }
    } else if (mission.objectiveKind === "boss") {
      const boss = state.units.find((u) => u.name === mission.bossName);
      if (boss && !boss.alive) {
        this.winBattle();
        return true;
      }
    }
    return false;
  }

  winBattle() {
    this.state.over = true;
    this.mode = "victory";
    this.sound.victory();
    const next = this.missionIndex + 2;
    if (next > this.unlocked && next <= MISSIONS.length) {
      this.unlocked = next;
      this.saveProgress();
    }
    this.refresh();
    this.showVictory();
  }

  loseBattle(reason) {
    this.state.over = true;
    this.mode = "defeat";
    this.loseReason = reason;
    this.sound.defeat();
    this.refresh();
    this.showDefeat();
  }

  onUnitDeath(unit) {
    this.sound.death();
    this.addBurst(unit.x, unit.y, unit.team === "hero" ? "#7fe3f0" : "#ff8a5e", 22);
    this.addFloater(unit.x, unit.y, unit.name + " falls", unit.team === "hero" ? "#ff8a76" : "#ffd98a", 19);
    this.log(unit.name + " falls.");
    if (unit.team === "enemy") this.stats.kills += 1;
    else this.stats.losses += 1;
  }

  // ---------- player actions ----------
  canMove(unit) { return unit && unit.ap > 0 && !unit.hasMoved; }
  canAct(unit) { return unit && unit.ap > 0 && !unit.hasActed; }

  async moveUnitAlongPath(unit, path) {
    this.busy = true;
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1], to = path[i];
      const steps = 7;
      for (let s = 1; s <= steps; s++) {
        unit.drawX = from.x + (to.x - from.x) * (s / steps);
        unit.drawY = from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 0.12;
        await sleep(26);
      }
      unit.x = to.x; unit.y = to.y;
      unit.drawX = to.x; unit.drawY = to.y;
      this.sound.moveStep();
    }
    this.busy = false;
    this.refresh();
  }

  async playerMoveTo(x, y) {
    const unit = this.currentUnit();
    const reach = reachableTiles(this.state, unit);
    const entry = reach.stops.get(tileKey(x, y));
    if (!entry) return;
    this.undoSnapshot = { x: unit.x, y: unit.y, ap: unit.ap };
    const path = pathTo(reach, x, y);
    unit.hasMoved = true;
    unit.ap -= 1;
    this.targetId = null;
    this.targetTile = null;
    await this.moveUnitAlongPath(unit, path);
    const terrain = terrainAt(this.state, x, y);
    this.log(unit.name + " moves to " + terrain.name + (terrain.cover ? " (cover -" + terrain.cover + "% to be hit)" : "") + ".");
    this.targeting = this.canAct(unit) ? "attack" : "move";
    this.refresh();
    if (unit.ap <= 0) await this.endActivation();
  }

  undoMove() {
    const unit = this.currentUnit();
    if (!unit || !this.undoSnapshot || unit.hasActed || this.busy) return;
    unit.x = this.undoSnapshot.x;
    unit.y = this.undoSnapshot.y;
    unit.drawX = unit.x; unit.drawY = unit.y;
    unit.ap = this.undoSnapshot.ap;
    unit.hasMoved = false;
    this.undoSnapshot = null;
    this.targeting = "move";
    this.log(unit.name + " takes the move back.");
    this.sound.select();
    this.refresh();
  }

  async resolveStrike(attacker, target, options = {}) {
    const forecast = forecastAttack(this.state, attacker, target, options);
    const roll = rollAttack(this.state, attacker, target, forecast);
    const ranged = manhattan(attacker.x, attacker.y, target.x, target.y) > 1;
    if (ranged) {
      this.sound.shoot();
      this.addProjectile(attacker, target, attacker.color);
      await sleep(300);
    } else {
      this.sound.swing();
      this.addSlash(target, attacker.color);
      // lunge toward the target and back
      const ox = attacker.drawX, oy = attacker.drawY;
      attacker.drawX += (target.x - attacker.x) * 0.32;
      attacker.drawY += (target.y - attacker.y) * 0.32;
      await sleep(150);
      attacker.drawX = ox; attacker.drawY = oy;
    }
    if (roll.outcome === "miss") {
      this.sound.miss();
      this.addFloater(target.x, target.y, roll.why, "#cfd8e3", 18);
      this.log(attacker.name + " attacks " + target.name + " — " + roll.why + " (" + forecast.hit + "% to hit).");
      return { forecast, roll, died: false };
    }
    if (roll.outcome === "crit") this.sound.crit(); else this.sound.hit();
    target.flashUntil = performance.now() + 240;
    const result = applyDamage(this.state, target, roll.damage);
    if (attacker.team === "hero") this.stats.damage += result.hpLoss;
    this.addBurst(target.x, target.y, roll.outcome === "crit" ? "#ffd98a" : "#ff8a5e", roll.outcome === "crit" ? 20 : 13);
    this.addFloater(target.x, target.y,
      (roll.outcome === "crit" ? "CRIT " : "") + "-" + result.hpLoss + (result.absorbed ? " (" + result.absorbed + " shielded)" : ""),
      roll.outcome === "crit" ? "#ffd98a" : "#ffffff", roll.outcome === "crit" ? 26 : 22);
    this.log(attacker.name + " hits " + target.name + " for " + result.hpLoss +
      (result.absorbed ? " (" + result.absorbed + " absorbed by shield)" : "") +
      (result.died ? " — lethal!" : ", leaving " + target.hp + " HP."));
    if (result.died) this.onUnitDeath(target);
    this.refresh();
    await sleep(340);
    return { forecast, roll, died: result.died };
  }

  async maybeCounterattack(attacker, defender, forecast) {
    if (!defender.alive || !attacker.alive || !forecast.counter) return;
    await sleep(200);
    this.log(defender.name + " counterattacks!");
    await this.resolveStrike(defender, attacker, { power: forecast.counter.damage, accuracy: forecast.counter.hit, noCounter: true });
  }

  async playerAttack(target) {
    const unit = this.currentUnit();
    if (!this.canAct(unit) || this.busy) return;
    this.busy = true;
    unit.hasActed = true;
    unit.ap -= 1;
    this.targetId = target.id;
    const { forecast } = await this.resolveStrike(unit, target);
    await this.maybeCounterattack(unit, target, forecast);
    this.busy = false;
    this.targetId = null;
    this.refresh();
    if (this.checkBattleEnd()) return;
    if (unit.ap <= 0 || !unit.alive) await this.endActivation();
    else this.targeting = "move";
    this.refresh();
  }

  abilityReady(unit) {
    return unit && unit.cooldownLeft <= 0 && this.canAct(unit);
  }

  async playerAbility(x, y) {
    const unit = this.currentUnit();
    if (!this.abilityReady(unit) || this.busy) return;
    const kind = unit.abilityKind;
    this.busy = true;
    unit.hasActed = true;
    unit.ap -= 1;
    unit.cooldownLeft = unit.cooldown + 1;

    if (kind === "push") {
      const target = unitAt(this.state, x, y);
      this.log(unit.name + " uses Shield Shove on " + target.name + "!");
      const { died } = await this.resolveStrike(unit, target, { power: unit.power - 3, noCounter: true });
      if (!died && target.alive) {
        const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
        const nx = target.x + dx, ny = target.y + dy;
        const blocked = nx < 0 || ny < 0 || nx >= BOARD_COLS || ny >= BOARD_ROWS ||
          !isFinite(terrainAt(this.state, nx, ny).moveCost) || unitAt(this.state, nx, ny);
        if (!blocked) {
          target.x = nx; target.y = ny; target.drawX = nx; target.drawY = ny;
          const terrain = terrainAt(this.state, nx, ny);
          this.addFloater(nx, ny, "shoved into " + terrain.name, "#7fe3f0", 17);
          this.log(target.name + " is shoved into " + terrain.name + ".");
        } else {
          const slam = applyDamage(this.state, target, 4);
          this.addFloater(target.x, target.y, "slammed -" + slam.hpLoss, "#ffd98a", 19);
          this.log(target.name + " slams into the obstacle for " + slam.hpLoss + " more.");
          if (slam.died) this.onUnitDeath(target);
        }
        if (target.alive) target.staggered = true;
      }
    } else if (kind === "pierce") {
      const tiles = lineTiles(this.state, unit.x, unit.y, x, y, 5);
      this.sound.shoot();
      this.log(unit.name + " fires a Piercing Bolt!");
      for (const t of tiles) {
        this.addBurst(t.x, t.y, "#a5e85e", 6);
        const target = unitAt(this.state, t.x, t.y);
        if (target && target.team === "enemy") {
          await this.resolveStrike(unit, target, { power: 9, noCounter: true });
        }
      }
      await sleep(220);
    } else if (kind === "nova") {
      this.sound.nova();
      this.log(unit.name + " calls down an Ember Nova!");
      this.addRing(x, y, "#ff9d3c", 105);
      for (const t of blastTiles(x, y, 1)) this.addBurst(t.x, t.y, "#ff9d3c", 10);
      await sleep(320);
      const victims = blastTiles(x, y, 1)
        .map((t) => unitAt(this.state, t.x, t.y)).filter(Boolean);
      for (const victim of victims) {
        victim.flashUntil = performance.now() + 240;
        const result = applyDamage(this.state, victim, 11);
        if (unit.team === "hero" && victim.team === "enemy") this.stats.damage += result.hpLoss;
        this.addFloater(victim.x, victim.y, "-" + result.hpLoss + " nova", "#ffb45e", 21);
        this.log("Ember Nova burns " + victim.name + " for " + result.hpLoss + ".");
        if (result.died) this.onUnitDeath(victim);
      }
      this.refresh();
      await sleep(380);
    } else if (kind === "mend") {
      const target = unitAt(this.state, x, y);
      this.sound.heal();
      const healed = Math.min(12, target.maxHp - target.hp);
      target.hp += healed;
      target.shield = Math.max(target.shield, 6);
      target.staggered = false;
      this.stats.healed += healed;
      this.addRing(target.x, target.y, "#7fe38a", 44);
      this.addFloater(target.x, target.y, "+" + healed + " HP · shield 6", "#7fe38a", 20);
      this.log(unit.name + " mends " + target.name + " for " + healed + " and shields them.");
      await sleep(420);
    }

    this.busy = false;
    this.targetId = null;
    this.targetTile = null;
    this.refresh();
    if (this.checkBattleEnd()) return;
    if (unit.ap <= 0 || !unit.alive) await this.endActivation();
    else this.targeting = "move";
    this.refresh();
  }

  // ---------- enemy activation ----------
  async runEnemyActivation(unit) {
    await sleep(650);
    if (this.state.over || !unit.alive) return;
    this.busy = true;
    const plan = chooseEnemyActivation(this.state, unit);
    if (plan.path && plan.path.length > 1) {
      unit.hasMoved = true;
      unit.ap -= 1;
      await this.moveUnitAlongPath(unit, plan.path);
      const terrain = terrainAt(this.state, unit.x, unit.y);
      this.log(unit.name + " advances to " + terrain.name + ".");
    }
    const target = plan.targetId ? this.unitById(plan.targetId) : null;
    if (target && target.alive && canTarget(this.state, unit, target)) {
      unit.hasActed = true;
      unit.ap -= 1;
      this.targetId = target.id;
      this.refresh();
      await sleep(320);
      if (plan.useAbility && unit.abilityKind === "slam") {
        unit.cooldownLeft = unit.cooldown + 1;
        this.log(unit.name + " uses Slam!");
        const { forecast } = await this.resolveStrike(unit, target, { power: unit.power + 5 });
        await this.maybeCounterattack(unit, target, forecast);
      } else if (plan.useAbility && unit.abilityKind === "ashfall") {
        unit.cooldownLeft = unit.cooldown + 1;
        this.sound.nova();
        this.log("The Ash Tyrant calls Ashfall!");
        this.addRing(target.x, target.y, "#ff5148", 105);
        await sleep(320);
        for (const t of blastTiles(target.x, target.y, 1)) {
          const victim = unitAt(this.state, t.x, t.y);
          if (victim && victim.team === "hero") {
            const result = applyDamage(this.state, victim, 10);
            this.addFloater(victim.x, victim.y, "-" + result.hpLoss + " ashfall", "#ff8a76", 20);
            if (result.died) this.onUnitDeath(victim);
          }
        }
        this.refresh();
        await sleep(380);
      } else {
        const { forecast } = await this.resolveStrike(unit, target);
        await this.maybeCounterattack(unit, target, forecast);
      }
      this.targetId = null;
    } else {
      this.log(unit.name + " waits in the ash.");
      await sleep(300);
    }
    this.busy = false;
    this.refresh();
    if (this.checkBattleEnd()) return;
    await this.endActivation();
  }

  // ---------- input ----------
  bindInput() {
    const dom = this.dom;
    const tileFromEvent = (event) => {
      const rect = dom.canvas.getBoundingClientRect();
      const x = Math.floor((event.clientX - rect.left) / rect.width * BOARD_COLS);
      const y = Math.floor((event.clientY - rect.top) / rect.height * BOARD_ROWS);
      return { x, y };
    };
    dom.canvas.addEventListener("mousemove", (event) => {
      const t = tileFromEvent(event);
      if (t.x >= 0 && t.y >= 0 && t.x < BOARD_COLS && t.y < BOARD_ROWS) {
        this.hover = t;
        this.cursor = t;
        this.refresh();
      }
    });
    dom.canvas.addEventListener("click", (event) => {
      const t = tileFromEvent(event);
      this.handleTileClick(t.x, t.y);
    });
    dom.attackButton.addEventListener("click", () => this.pressAttackButton());
    dom.abilityButton.addEventListener("click", () => this.pressAbilityButton());
    dom.undoButton.addEventListener("click", () => this.undoMove());
    dom.waitButton.addEventListener("click", () => this.pressWaitButton());
    dom.helpButton.addEventListener("click", () => this.showHelp());
    dom.soundButton.addEventListener("click", () => this.toggleSound());
    window.addEventListener("keydown", (event) => this.handleKey(event));
  }

  toggleSound() {
    const muted = this.sound.toggleMute();
    this.dom.soundButton.textContent = muted ? "Sound off" : "Sound on";
    if (!muted) this.sound.select();
  }

  pressAttackButton() {
    const unit = this.currentUnit();
    if (!unit || unit.team !== "hero" || this.busy || this.mode !== "battle") return;
    const target = this.targetId ? this.unitById(this.targetId) : null;
    if (this.targeting === "attack" && target && target.team === "enemy" && canTarget(this.state, unit, target)) {
      this.playerAttack(target);
      return;
    }
    this.targeting = "attack";
    this.sound.select();
    this.refresh();
  }

  pressAbilityButton() {
    const unit = this.currentUnit();
    if (!unit || unit.team !== "hero" || this.busy || this.mode !== "battle") return;
    if (this.targeting === "ability" && this.targetTile) {
      const { x, y } = this.targetTile;
      this.playerAbility(x, y);
      return;
    }
    if (this.abilityReady(unit)) {
      this.targeting = "ability";
      this.targetId = null;
      this.targetTile = null;
      this.sound.select();
      this.refresh();
    }
  }

  async pressWaitButton() {
    const unit = this.currentUnit();
    if (!unit || unit.team !== "hero" || this.busy || this.mode !== "battle") return;
    this.log(unit.name + " holds position.");
    await this.endActivation();
  }

  handleTileClick(x, y) {
    if (this.mode !== "battle" || this.busy || !this.state || this.state.over) return;
    if (x < 0 || y < 0 || x >= BOARD_COLS || y >= BOARD_ROWS) return;
    const unit = this.currentUnit();
    if (!unit || unit.team !== "hero") return;
    this.cursor = { x, y };
    const clicked = unitAt(this.state, x, y);

    if (this.targeting === "ability" && this.abilityReady(unit)) {
      if (this.isValidAbilityTile(unit, x, y)) {
        if (this.targetTile && this.targetTile.x === x && this.targetTile.y === y) {
          this.playerAbility(x, y);
        } else {
          this.targetTile = { x, y };
          this.targetId = clicked ? clicked.id : null;
          this.sound.select();
          this.refresh();
        }
        return;
      }
    }

    if (clicked && clicked.team === "enemy" && this.canAct(unit) && canTarget(this.state, unit, clicked)) {
      if (this.targeting === "attack" && this.targetId === clicked.id) {
        this.playerAttack(clicked);
      } else {
        this.targeting = "attack";
        this.targetId = clicked.id;
        this.targetTile = null;
        this.sound.select();
        this.refresh();
      }
      return;
    }

    if (this.canMove(unit)) {
      const reach = reachableTiles(this.state, unit);
      if (reach.stops.has(tileKey(x, y))) {
        this.playerMoveTo(x, y);
        return;
      }
    }
    // Clicking terrain or a friend just inspects it.
    this.targetId = clicked ? clicked.id : null;
    this.targetTile = { x, y };
    this.refresh();
  }

  isValidAbilityTile(unit, x, y) {
    const kind = unit.abilityKind;
    const range = ABILITY_RANGE[kind] || unit.range;
    const d = manhattan(unit.x, unit.y, x, y);
    if (d < range[0] || d > range[1]) return false;
    if (d > 1 && kind !== "pierce" && !hasLineOfSight(this.state, unit.x, unit.y, x, y)) return false;
    const target = unitAt(this.state, x, y);
    if (kind === "push") return Boolean(target && target.team === "enemy");
    if (kind === "mend") return Boolean(target && target.team === "hero");
    if (kind === "pierce") {
      return Boolean(target && target.team === "enemy" &&
        (target.x === unit.x || target.y === unit.y));
    }
    if (kind === "nova") return true;
    return false;
  }

  handleKey(event) {
    const key = event.key.toLowerCase();
    if (key === "m") { this.toggleSound(); return; }
    if (key === "h") {
      if (this.mode === "help") this.closeOverlay();
      else this.showHelp();
      return;
    }
    if (this.mode !== "battle") {
      if (key === "enter" || key === " ") {
        const primary = this.dom.overlayCard.querySelector(".big-button, .mission-card:not(:disabled)");
        if (primary) primary.click();
      }
      return;
    }
    const unit = this.currentUnit();
    const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (moves[key]) {
      event.preventDefault();
      this.cursor = {
        x: Math.max(0, Math.min(BOARD_COLS - 1, this.cursor.x + moves[key][0])),
        y: Math.max(0, Math.min(BOARD_ROWS - 1, this.cursor.y + moves[key][1])),
      };
      this.hover = this.cursor;
      this.refresh();
    } else if (key === "enter" || key === " ") {
      event.preventDefault();
      this.handleTileClick(this.cursor.x, this.cursor.y);
    } else if (key === "1") this.pressAttackButton();
    else if (key === "2") this.pressAbilityButton();
    else if (key === "u") this.undoMove();
    else if (key === "e") this.pressWaitButton();
    else if (key === "t") { this.showThreat = !this.showThreat; this.refresh(); }
    else if (key === "escape") {
      this.targeting = "move";
      this.targetId = null;
      this.targetTile = null;
      this.refresh();
    }
    void unit;
  }

  // ---------- view / HUD ----------
  computeView() {
    const state = this.state;
    const unit = this.currentUnit();
    const view = {
      state, currentId: unit ? unit.id : null, targetId: this.targetId,
      cursor: this.mode === "battle" ? this.cursor : null,
      moveTiles: null, attackTiles: null, abilityTiles: null,
      blastTiles: null, hoverPath: null, threat: null, showThreat: this.showThreat,
      effects: this.effects, floaters: this.floaters,
    };
    if (this.showThreat && state) {
      view.threat = new Set();
      for (const enemy of state.units.filter((u) => u.alive && u.team === "enemy")) {
        for (const key of threatTiles(state, enemy)) view.threat.add(key);
      }
    }
    if (!unit || unit.team !== "hero" || this.mode !== "battle" || state.over) return view;

    if (this.targeting === "move" && this.canMove(unit)) {
      const reach = reachableTiles(state, unit);
      view.moveTiles = reach.stops;
      if (this.hover && reach.stops.has(tileKey(this.hover.x, this.hover.y))) {
        view.hoverPath = pathTo(reach, this.hover.x, this.hover.y);
      }
      if (this.canAct(unit)) {
        // Movement and attack range are shown together: planning a turn means
        // seeing where you can stand and what you could strike from here.
        const [min, max] = effectiveRange(state, unit);
        view.attackTiles = tilesInRangeBand(unit.x, unit.y, min, max);
      }
    }
    if (this.targeting === "attack" && this.canAct(unit)) {
      const [min, max] = effectiveRange(state, unit);
      view.attackTiles = tilesInRangeBand(unit.x, unit.y, min, max);
      if (this.canMove(unit)) view.moveTiles = reachableTiles(state, unit).stops;
    }
    if (this.targeting === "ability" && this.abilityReady(unit)) {
      const range = ABILITY_RANGE[unit.abilityKind] || unit.range;
      view.abilityTiles = tilesInRangeBand(unit.x, unit.y, range[0], range[1])
        .filter((t) => unit.abilityKind === "nova" || this.isValidAbilityTile(unit, t.x, t.y) ||
          (unit.abilityKind === "pierce" && (t.x === unit.x || t.y === unit.y)));
      const focus = this.targetTile || this.hover;
      if (focus && this.isValidAbilityTile(unit, focus.x, focus.y)) {
        if (unit.abilityKind === "nova") view.blastTiles = blastTiles(focus.x, focus.y, 1);
        if (unit.abilityKind === "pierce") view.blastTiles = lineTiles(state, unit.x, unit.y, focus.x, focus.y, 5);
      }
    }
    return view;
  }

  frame(time) {
    if (this.state) drawBattle(this.ctx, this.computeView(), time);
    this.effects = this.effects.filter((fx) => time - fx.born < fx.life);
    this.floaters = this.floaters.filter((f) => time - f.born < f.life);
    requestAnimationFrame((t) => this.frame(t));
  }

  refresh() {
    if (!this.state) return;
    const dom = this.dom;
    const unit = this.currentUnit();
    dom.roundNumber.textContent = String(this.state.round);
    this.renderTurnOrder(unit);
    this.renderUnitCard(unit);
    this.renderActions(unit);
    this.renderForecast(unit);
    dom.battleLog.innerHTML = this.logLines.slice(0, 4).map((l) => "<li>" + l + "</li>").join("");
  }

  renderTurnOrder(current) {
    const state = this.state;
    this.dom.turnOrder.innerHTML = state.order.map((id, i) => {
      const u = this.unitById(id);
      const cls = [u.team, i === state.turnIndex ? "current" : i < state.turnIndex ? "done" : "", u.alive ? "" : "dead"].join(" ");
      return '<li class="' + cls + '"><span class="chip" style="background:' + u.color + '">' + u.icon +
        "</span>" + u.name + "</li>";
    }).join("");
    this.dom.phaseLabel.textContent = this.state.over
      ? (this.mode === "victory" ? "Victory!" : "Defeat")
      : current && current.team === "hero" ? "▶ Your move" : "Enemy acting…";
    this.dom.phaseLabel.style.color = current && current.team === "hero" ? "#7fe3f0" : "#ff8a76";
  }

  renderUnitCard(unit) {
    const dom = this.dom;
    const inspected = (this.targetId && this.unitById(this.targetId)) || unit;
    if (!inspected) return;
    dom.unitPortrait.textContent = inspected.icon;
    dom.unitPortrait.style.background =
      "radial-gradient(circle at 50% 35%, " + inspected.color + "55, #241b3c 78%)";
    dom.unitTeam.textContent = inspected.team === "hero" ? "LANTERN KEEPER" : "ASH CREATURE";
    dom.unitTeam.className = inspected.team === "enemy" ? "enemy" : "";
    dom.unitName.textContent = inspected.name;
    dom.unitClass.textContent = inspected.className + " · " + inspected.weapon;
    const frac = Math.max(0, inspected.hp / inspected.maxHp);
    dom.hpFill.style.width = (frac * 100) + "%";
    dom.hpFill.className = frac <= 0.3 ? "low" : "";
    dom.hpText.textContent = inspected.hp + " / " + inspected.maxHp + (inspected.shield ? "  🛡" + inspected.shield : "");
    const [min, max] = effectiveRange(this.state, inspected);
    dom.unitStats.innerHTML =
      "<span>Move <b>" + inspected.move + "</b></span>" +
      "<span>Range <b>" + (min === max ? min : min + "–" + max) + "</b></span>" +
      "<span>Power <b>" + inspected.power + "</b></span>" +
      "<span>Speed <b>" + inspected.speed + "</b></span>" +
      "<span>Hit <b>" + inspected.accuracy + "%</b></span>";
    dom.unitBlurb.textContent = inspected.blurb;
  }

  renderActions(unit) {
    const dom = this.dom;
    const heroTurn = unit && unit.team === "hero" && this.mode === "battle" && !this.state.over;
    dom.apPips.textContent = unit ? "◆".repeat(Math.max(0, unit.ap)) + "◇".repeat(Math.max(0, 2 - unit.ap)) : "";
    dom.attackButton.disabled = !(heroTurn && this.canAct(unit));
    dom.attackButton.className = this.targeting === "attack" ? "armed" : "";
    dom.attackHint.textContent = this.targeting === "attack" && this.targetId
      ? "click target again to strike" : "1 · click a red target";
    dom.abilityName.textContent = unit ? unit.ability : "Ability";
    const ready = heroTurn && this.abilityReady(unit);
    dom.abilityButton.disabled = !ready;
    dom.abilityButton.className = this.targeting === "ability" ? "armed" : "";
    dom.abilityHint.textContent = unit && unit.cooldownLeft > 0
      ? "recharging · " + unit.cooldownLeft + " turn" + (unit.cooldownLeft > 1 ? "s" : "")
      : "2 · signature ability";
    dom.undoButton.disabled = !(heroTurn && this.undoSnapshot && !unit.hasActed);
    dom.waitButton.disabled = !heroTurn;
  }

  renderForecast(unit) {
    const dom = this.dom;
    const title = dom.forecastTitle, body = dom.forecastBody;
    if (!unit) return;
    const target = this.targetId ? this.unitById(this.targetId) : null;

    if (this.targeting === "ability" && unit.team === "hero" && this.targetTile) {
      const { x, y } = this.targetTile;
      title.textContent = unit.ability + " preview";
      if (unit.abilityKind === "nova") {
        const victims = blastTiles(x, y, 1).map((t) => unitAt(this.state, t.x, t.y)).filter(Boolean);
        body.innerHTML = '<span class="big">Ember Nova: 11 damage, 3×3 blast</span><br>' +
          (victims.length
            ? victims.map((v) => (v.team === "hero" ? '<span class="bad">⚠ ally ' : '<span class="good">') +
              v.name + " (" + v.hp + " HP)</span>").join("<br>")
            : "No one in the blast.") +
          '<br><span class="why">Click the tile again to detonate.</span>';
        return;
      }
      if (unit.abilityKind === "mend" && target) {
        body.innerHTML = '<span class="big">Mend ' + target.name + ": +" +
          Math.min(12, target.maxHp - target.hp) + " HP, shield 6</span>" +
          '<br><span class="why">Click again to cast. Also clears stagger.</span>';
        return;
      }
      if (unit.abilityKind === "push" && target) {
        const f = forecastAttack(this.state, unit, target, { power: unit.power - 3, noCounter: true });
        body.innerHTML = '<span class="big">Shield Shove vs ' + target.name + "</span><br>" +
          describeForecast(unit, target, f) +
          '<br><span class="why">Knocks them back a tile and staggers them (1 AP next turn). Click again to shove.</span>';
        return;
      }
      if (unit.abilityKind === "pierce") {
        const victims = lineTiles(this.state, unit.x, unit.y, x, y, 5)
          .map((t) => unitAt(this.state, t.x, t.y)).filter((u) => u && u.team === "enemy");
        body.innerHTML = '<span class="big">Piercing Bolt: 9 damage in a line</span><br>' +
          (victims.length ? "Spears: " + victims.map((v) => v.name + " (" + v.hp + " HP)").join(", ") : "No enemy in the line.") +
          '<br><span class="why">Click again to fire. No counterattack.</span>';
        return;
      }
    }

    if (target && target.team !== unit.team && canTarget(this.state, unit, target)) {
      const f = forecastAttack(this.state, unit, target);
      title.textContent = "Forecast: " + unit.name + " → " + target.name;
      body.innerHTML =
        '<span class="big">' + f.hit + "% hit · " + f.damage + " damage" +
        (f.kills ? ' · <span class="good">LETHAL</span>' : "") + "</span><br>" +
        "Crit " + f.critChance + "% for " + f.critDamage +
        (f.shielded ? " · " + f.shielded + " absorbed by shield" : "") +
        (f.kills ? "" : " · leaves " + Math.max(0, target.hp - f.hpDamage) + " HP") + "<br>" +
        (f.counter ? '<span class="bad">Counter: ' + f.counter.damage + " damage at " + f.counter.hit + "%</span><br>" : "") +
        (f.reasons.length ? '<span class="why">' + f.reasons.join(" · ") + "</span><br>" : "") +
        '<span class="why">' + (unit.team === "hero" ? "Click the target again to strike." : "Incoming!") + "</span>";
      return;
    }

    if (this.hover && this.mode === "battle") {
      const terrain = terrainAt(this.state, this.hover.x, this.hover.y);
      const occupant = unitAt(this.state, this.hover.x, this.hover.y);
      title.textContent = terrain.name + (occupant ? " — " + occupant.name : "");
      body.innerHTML = terrain.blurb +
        (unit.team === "hero"
          ? '<br><span class="why">Blue = movement · red frame = attack range · T = enemy threat.</span>'
          : "");
      return;
    }

    title.textContent = "Combat forecast";
    body.textContent = "Blue tiles are movement. Red frames are attack range. Click an enemy to preview damage before you commit.";
  }

  log(line) {
    this.logLines.unshift(line);
    this.logLines = this.logLines.slice(0, 30);
    if (this.dom.battleLog) {
      this.dom.battleLog.innerHTML = this.logLines.slice(0, 4).map((l) => "<li>" + l + "</li>").join("");
    }
  }

  showBanner(text) {
    const banner = this.dom.boardBanner;
    banner.textContent = text;
    banner.hidden = false;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => { banner.hidden = true; }, 1100);
  }

  // ---------- effects ----------
  tileCenterPx(x, y) { return { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 }; }
  addFloater(x, y, text, color, size) {
    const p = this.tileCenterPx(x, y);
    this.floaters.push({ x: p.x, y: p.y - 34, text, color, size: size || 21, born: performance.now(), life: 1500 });
  }
  addBurst(x, y, color, count) {
    const p = this.tileCenterPx(x, y);
    this.effects.push({ kind: "burst", x: p.x, y: p.y - 8, color, count, seed: Math.floor(Math.random() * 9999), born: performance.now(), life: 620 });
  }
  addRing(x, y, color, radius) {
    const p = this.tileCenterPx(x, y);
    this.effects.push({ kind: "ring", x: p.x, y: p.y - 6, color, radius, born: performance.now(), life: 650 });
  }
  addSlash(target, color) {
    const p = this.tileCenterPx(target.x, target.y);
    this.effects.push({ kind: "slash", x: p.x, y: p.y - 10, color, born: performance.now(), life: 300 });
  }
  addProjectile(from, to, color) {
    const a = this.tileCenterPx(from.x, from.y), b = this.tileCenterPx(to.x, to.y);
    this.effects.push({ kind: "projectile", x0: a.x, y0: a.y - 22, x1: b.x, y1: b.y - 18, color, born: performance.now(), life: 300 });
  }

  // ---------- screens ----------
  closeOverlay() {
    this.dom.overlay.hidden = true;
    if (this.mode === "help") this.mode = this.state && this.state.over ? "victory" : "battle";
    this.refresh();
  }

  heroChipsHtml() {
    return Object.values(HERO_CLASSES).map((c) =>
      '<span class="hero-chip"><span class="face" style="background:' + c.color + '">' + c.icon +
      "</span><b>" + c.className + "</b><span>" + c.ability + "</span></span>").join("");
  }

  showTitle() {
    this.mode = "title";
    const cards = MISSIONS.map((m, i) => {
      const locked = i + 1 > this.unlocked;
      const done = i + 1 < this.unlocked;
      return '<button class="mission-card" data-mission="' + i + '"' + (locked ? " disabled" : "") + ">" +
        '<span class="num">MISSION ' + (i + 1) + (done ? ' · <span class="done">CLEARED ✓</span>' : locked ? " · LOCKED 🔒" : "") + "</span>" +
        "<h3>" + m.title + "</h3><p>" + m.briefing + "</p>" +
        '<span class="meta">🎯 ' + m.objective + " · " + m.enemies.length + " ash creatures</span></button>";
    }).join("");
    this.dom.overlayCard.innerHTML =
      '<p class="kicker">A turn-based tactics campaign</p>' +
      "<h2>EMBERGRID</h2>" +
      '<p class="lede">The ash took the valley. Five lantern-keepers take it back — ' +
      "one initiative order, one bridge, one shrine, one Tyrant at a time. " +
      "Positioning, cover and high ground decide every fight, and every strike shows its forecast first.</p>" +
      '<div class="mission-row">' + cards + "</div>" +
      '<div class="hero-row">' + this.heroChipsHtml() + "</div>" +
      '<button class="big-button" id="title-start">▶ Start Mission 1</button>' +
      '<button class="ghost-button" id="title-help">How to play (H)</button>';
    this.dom.overlay.hidden = false;
    this.dom.overlayCard.querySelectorAll(".mission-card").forEach((card) => {
      card.addEventListener("click", () => {
        this.sound.ensureContext();
        this.sound.select();
        this.startMission(Number(card.dataset.mission));
      });
    });
    this.dom.overlayCard.querySelector("#title-start").addEventListener("click", () => {
      this.sound.ensureContext();
      this.startMission(0);
    });
    this.dom.overlayCard.querySelector("#title-help").addEventListener("click", () => this.showHelp());
    this.refresh();
  }

  showHelp() {
    this.helpReturnMode = this.mode;
    this.mode = "help";
    this.dom.overlayCard.innerHTML =
      '<p class="kicker">How to play</p><h2 style="font-size:42px">KEEP THE LANTERNS LIT</h2>' +
      '<div class="help-grid">' +
      "<span><b>Turn order</b> — units act by Speed, shown in the bar above the board. The highlighted keeper is yours to command.</span>" +
      "<span><b>2 action points</b> — move and act in any order. Blue tiles are movement (number = terrain cost); red frames are attack range.</span>" +
      "<span><b>Forecast first</b> — click an enemy to see hit %, damage, crit and counterattack. Click again to strike. No surprises.</span>" +
      "<span><b>Terrain matters</b> — Emberwood cover -30% to be hit · high ground +1 range, +2 damage · burning ash hurts · shrines heal keepers.</span>" +
      "<span><b>Abilities (2)</b> — Shield Shove pushes &amp; staggers · Piercing Bolt spears a line · Ember Nova blasts 3×3 (allies too!) · Radiant Mend heals + shields.</span>" +
      "<span><b>Keys</b> — WASD/arrows cursor · Enter confirm · 1 attack · 2 ability · T enemy threat · U undo move · E end turn · M mute.</span>" +
      "</div>" +
      '<button class="big-button" id="help-close">Back to the fight</button>';
    this.dom.overlay.hidden = false;
    this.dom.overlayCard.querySelector("#help-close").addEventListener("click", () => {
      this.mode = this.helpReturnMode === "help" ? "battle" : this.helpReturnMode;
      if (this.mode === "title") this.showTitle();
      else { this.dom.overlay.hidden = true; this.refresh(); }
    });
  }

  showVictory() {
    const mission = this.state.mission;
    const last = this.missionIndex >= MISSIONS.length - 1;
    const heroesLeft = this.state.units.filter((u) => u.alive && u.team === "hero").length;
    this.dom.overlayCard.innerHTML =
      '<p class="kicker">Mission ' + (this.missionIndex + 1) + " complete</p>" +
      "<h2>🏮 VICTORY</h2>" +
      '<p class="lede">' + (last
        ? "The Ash Tyrant is cinders and the valley lights its lanterns again. The campaign is yours, keeper."
        : mission.title + " is held. The lanterns burn a little brighter tonight.") + "</p>" +
      '<div class="stat-row">' +
      '<div class="stat-box"><strong>' + this.state.round + "</strong><span>Rounds</span></div>" +
      '<div class="stat-box"><strong>' + this.stats.kills + "</strong><span>Ash felled</span></div>" +
      '<div class="stat-box"><strong>' + this.stats.damage + "</strong><span>Damage dealt</span></div>" +
      '<div class="stat-box"><strong>' + heroesLeft + "</strong><span>Keepers standing</span></div>" +
      "</div>" +
      (last
        ? '<button class="big-button" id="victory-again">↻ Play the campaign again</button>'
        : '<button class="big-button" id="victory-next">▶ Next: ' + MISSIONS[this.missionIndex + 1].title + "</button>") +
      '<button class="ghost-button" id="victory-title">Mission select</button>';
    this.dom.overlay.hidden = false;
    const nextBtn = this.dom.overlayCard.querySelector("#victory-next, #victory-again");
    nextBtn.addEventListener("click", () => this.startMission(last ? 0 : this.missionIndex + 1));
    this.dom.overlayCard.querySelector("#victory-title").addEventListener("click", () => this.showTitle());
  }

  showDefeat() {
    this.dom.overlayCard.innerHTML =
      '<p class="kicker">Mission ' + (this.missionIndex + 1) + " failed</p>" +
      "<h2 style=\"color:#ff8a76\">🌑 DEFEAT</h2>" +
      '<p class="lede">' + (this.loseReason || "The ash wins this round.") +
      " Reposition, use the emberwood, keep Mira behind Bram — and try again.</p>" +
      '<div class="stat-row">' +
      '<div class="stat-box"><strong>' + this.state.round + "</strong><span>Rounds survived</span></div>" +
      '<div class="stat-box"><strong>' + this.stats.kills + "</strong><span>Ash felled</span></div>" +
      '<div class="stat-box"><strong>' + this.stats.damage + "</strong><span>Damage dealt</span></div>" +
      "</div>" +
      '<button class="big-button" id="defeat-retry">↻ Retry ' + this.state.mission.title + "</button>" +
      '<button class="ghost-button" id="defeat-title">Mission select</button>';
    this.dom.overlay.hidden = false;
    this.dom.overlayCard.querySelector("#defeat-retry")
      .addEventListener("click", () => this.startMission(this.missionIndex));
    this.dom.overlayCard.querySelector("#defeat-title")
      .addEventListener("click", () => this.showTitle());
  }
}
