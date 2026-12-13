// EMBERGRID boot: wire the DOM shell to the game, honour ?shot= staging.
import { EmbergridGame } from "./game.js";
import { applyShotStage } from "./shots.js";

function collectDom() {
  const byId = (id) => document.getElementById(id);
  return {
    canvas: byId("board"),
    boardBanner: byId("board-banner"),
    objectiveText: byId("objective-text"),
    roundNumber: byId("round-number"),
    turnOrder: byId("turn-order"),
    phaseLabel: byId("phase-label"),
    unitPortrait: byId("unit-portrait"),
    unitTeam: byId("unit-team"),
    unitName: byId("unit-name"),
    unitClass: byId("unit-class"),
    hpFill: byId("hp-fill"),
    hpText: byId("hp-text"),
    unitStats: byId("unit-stats"),
    unitBlurb: byId("unit-blurb"),
    apPips: byId("ap-pips"),
    attackButton: byId("attack-button"),
    attackHint: byId("attack-hint"),
    abilityButton: byId("ability-button"),
    abilityName: byId("ability-name"),
    abilityHint: byId("ability-hint"),
    undoButton: byId("undo-button"),
    waitButton: byId("wait-button"),
    forecastTitle: byId("forecast-title"),
    forecastBody: byId("forecast-body"),
    battleLog: byId("battle-log"),
    helpButton: byId("help-button"),
    soundButton: byId("sound-button"),
    overlay: byId("overlay"),
    overlayCard: byId("overlay-card"),
  };
}

const game = new EmbergridGame(collectDom());
const shot = new URLSearchParams(window.location.search).get("shot");
if (shot) applyShotStage(game, shot);

// Exposed for play-testing in the console; harmless in normal play.
window.embergrid = game;
