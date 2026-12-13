// EMBERGRID data: unit classes, terrain rules and the three campaign missions.
// Everything the balance numbers live in is here, so the rules read in one place.

export const BOARD_COLS = 12;
export const BOARD_ROWS = 9;
export const TILE = 64;

// Terrain: moveCost Infinity blocks movement; cover lowers incoming hit chance;
// high ground extends ranged reach and damage; ash burns whoever ends a turn on it.
export const TERRAIN = {
  ".": { name: "Duskfield", moveCost: 1, cover: 0, blocksSight: false, blurb: "Open ground." },
  F: { name: "Emberwood", moveCost: 2, cover: 30, blocksSight: false, blurb: "Cover: attackers suffer -30% hit." },
  H: { name: "High ground", moveCost: 2, cover: 10, blocksSight: false, high: true, blurb: "+1 range and +2 damage for ranged attacks; -10% to be hit." },
  "~": { name: "River", moveCost: Infinity, cover: 0, blocksSight: false, blurb: "Impassable. Cross at the bridge." },
  B: { name: "Bridge", moveCost: 1, cover: 0, blocksSight: false, blurb: "A narrow crossing. Hold it." },
  "#": { name: "Ruin wall", moveCost: Infinity, cover: 0, blocksSight: true, blurb: "Blocks movement and line of sight." },
  A: { name: "Burning ash", moveCost: 1, cover: 0, blocksSight: false, hazard: 4, blurb: "Ending a turn here burns for 4." },
  S: { name: "Lantern shrine", moveCost: 1, cover: 10, blocksSight: false, shrine: true, blurb: "A keeper ending a turn here heals 6 and gains a shield." },
};

// Four hero classes, each with a basic attack and one signature ability.
export const HERO_CLASSES = {
  warden: {
    className: "Warden", icon: "🛡", color: "#3fa8b8", cloak: "#1f6f7a", skin: "#f2c79b",
    hp: 36, move: 4, speed: 6, power: 11, range: [1, 1], accuracy: 92, crit: 8,
    weapon: "Lantern maul", ability: "Shield Shove", abilityKind: "push", cooldown: 2,
    blurb: "Front-line keeper. Shield Shove knocks an enemy back a tile and staggers it.",
  },
  arbalist: {
    className: "Arbalist", icon: "🎯", color: "#a5e85e", cloak: "#4a6b2a", skin: "#e8b088",
    hp: 24, move: 5, speed: 9, power: 9, range: [2, 4], accuracy: 88, crit: 18,
    weapon: "Ember arbalest", ability: "Piercing Bolt", abilityKind: "pierce", cooldown: 3,
    blurb: "Long-range marksman. Piercing Bolt spears every enemy in a straight line.",
  },
  embermage: {
    className: "Embermage", icon: "🔥", color: "#ff9d3c", cloak: "#8a3c10", skin: "#f7d7ae",
    hp: 22, move: 4, speed: 7, power: 10, range: [1, 3], accuracy: 86, crit: 12,
    weapon: "Cinder staff", ability: "Ember Nova", abilityKind: "nova", cooldown: 3,
    blurb: "Area artillery. Ember Nova blasts a 3×3 patch — allies included, so aim wide.",
  },
  lanterner: {
    className: "Lanterner", icon: "🏮", color: "#ffd98a", cloak: "#7a5a1e", skin: "#f2c79b",
    hp: 26, move: 5, speed: 8, power: 7, range: [1, 3], accuracy: 90, crit: 6,
    weapon: "Dawnlight", ability: "Radiant Mend", abilityKind: "mend", cooldown: 2,
    blurb: "Healer and shield-bearer. Radiant Mend restores 12 HP and grants a 6-point shield.",
  },
};

// Enemy classes mirror the heroes' roles so the AI plays a real combined-arms game.
export const ENEMY_CLASSES = {
  hound: {
    className: "Ash Hound", icon: "🐺", color: "#e5484d", cloak: "#4a1f24", skin: "#8a5a52",
    hp: 18, move: 6, speed: 11, power: 8, range: [1, 1], accuracy: 90, crit: 10,
    weapon: "Cinder fangs", ability: "Lunge", abilityKind: "lunge", cooldown: 3,
    blurb: "Fast pack hunter. Lunges at wounded keepers.",
  },
  acolyte: {
    className: "Cinder Acolyte", icon: "🕯", color: "#c95ee8", cloak: "#3d2350", skin: "#c9a8b8",
    hp: 17, move: 4, speed: 7, power: 9, range: [2, 4], accuracy: 85, crit: 10,
    weapon: "Ash hex", ability: "Hex Bolt", abilityKind: "hex", cooldown: 3,
    blurb: "Ranged cultist who prefers cover and high ground.",
  },
  brute: {
    className: "Cinder Brute", icon: "👹", color: "#ff6b4a", cloak: "#571f14", skin: "#a8705c",
    hp: 40, move: 3, speed: 4, power: 13, range: [1, 1], accuracy: 84, crit: 8,
    weapon: "Slag club", ability: "Slam", abilityKind: "slam", cooldown: 3,
    blurb: "A walking furnace. Slow, huge, and very hard to move.",
  },
  wraith: {
    className: "Ash Wraith", icon: "👻", color: "#9adbe8", cloak: "#2c3e50", skin: "#d8e8ee",
    hp: 20, move: 5, speed: 10, power: 10, range: [1, 2], accuracy: 90, crit: 16,
    weapon: "Cold ember", ability: "Fade Step", abilityKind: "fade", cooldown: 3,
    blurb: "Drifts through ruins and strikes from the ash itself.",
  },
  tyrant: {
    className: "The Ash Tyrant", icon: "👑", color: "#ff3b30", cloak: "#2a0e12", skin: "#b08878",
    hp: 62, move: 4, speed: 8, power: 14, range: [1, 3], accuracy: 88, crit: 14,
    weapon: "Heart of Ash", ability: "Ashfall", abilityKind: "ashfall", cooldown: 3,
    blurb: "The thing that burned the valley. End it, and the lanterns win.",
  },
};

export const ALL_CLASSES = { ...HERO_CLASSES, ...ENEMY_CLASSES };

// Three missions: a crossing, a shrine defence against the clock, and the boss.
export const MISSIONS = [
  {
    id: "emberwood-crossing",
    title: "Emberwood Crossing",
    subtitle: "Hold the bridge, break the pack",
    objective: "Defeat every ash creature",
    objectiveKind: "rout",
    briefing: "Ash hounds have taken the far bank. Cross the bridge, use the emberwood for cover, and put every last one down.",
    map: [
      "....FF..~~..",
      ".F..FF..~~.F",
      "....H...~~..",
      "..F.....BB..",
      ".H..F...BB.A",
      "....##..~~..",
      "..F.##..~~F.",
      "....F...~~..",
      ".F....H.~~.A",
    ],
    heroes: [
      ["warden", "Bram", 2, 4], ["arbalist", "Sella", 1, 2], ["embermage", "Ivo", 1, 6],
      ["lanterner", "Mira", 0, 4], ["warden", "Tomas", 2, 7],
    ],
    enemies: [
      ["hound", "Ash Hound", 9, 3], ["hound", "Ash Hound", 10, 5], ["acolyte", "Cinder Acolyte", 11, 2],
      ["acolyte", "Cinder Acolyte", 11, 7], ["brute", "Cinder Brute", 10, 4], ["hound", "Ash Hound", 9, 7],
    ],
  },
  {
    id: "flooded-shrine",
    title: "The Flooded Shrine",
    subtitle: "Kill the Revenant before the ash rises",
    objective: "Defeat the Shrine Revenant by Round 8",
    objectiveKind: "boss",
    bossName: "Shrine Revenant",
    roundLimit: 8,
    briefing: "The shrine lantern still burns in the flooded ruin. Its Revenant must fall before Round 8, when the ash tide swallows the light.",
    map: [
      "..F...~~..F.",
      "....#.~~.#..",
      ".H..#.SS.#A.",
      "....#....#..",
      "..F...BB...A",
      "....#....#..",
      ".A..#.SS.#..",
      "....#.~~.#.F",
      "..F...~~....",
    ],
    heroes: [
      ["warden", "Bram", 2, 4], ["arbalist", "Sella", 1, 1], ["embermage", "Ivo", 1, 7],
      ["lanterner", "Mira", 0, 4], ["arbalist", "Pell", 2, 6], ["warden", "Tomas", 2, 2],
    ],
    enemies: [
      ["wraith", "Shrine Revenant", 8, 4], ["acolyte", "Cinder Acolyte", 9, 1],
      ["acolyte", "Cinder Acolyte", 9, 7], ["hound", "Ash Hound", 10, 3],
      ["hound", "Ash Hound", 10, 5], ["brute", "Cinder Brute", 7, 4], ["wraith", "Ash Wraith", 10, 0],
    ],
  },
  {
    id: "heart-of-ash",
    title: "Heart of Ash",
    subtitle: "Face the Tyrant in its own fire",
    objective: "Defeat the Ash Tyrant",
    objectiveKind: "boss",
    bossName: "The Ash Tyrant",
    ashSpreads: true,
    briefing: "The Tyrant waits in a caldera of burning ash, and the ash spreads every round. Keep moving, shield the wounded, and burn the burner.",
    map: [
      "A..F....F..A",
      "..##..HH.##.",
      ".F...AA...F.",
      "....AAAA....",
      ".H.AA..AA.H.",
      "....AAAA....",
      ".F...AA...F.",
      "..##..SS.##.",
      "....F..F....",
    ],
    heroes: [
      ["warden", "Bram", 5, 8], ["arbalist", "Sella", 3, 8], ["embermage", "Ivo", 8, 8],
      ["lanterner", "Mira", 6, 7], ["warden", "Tomas", 4, 7], ["arbalist", "Pell", 7, 8],
    ],
    enemies: [
      ["tyrant", "The Ash Tyrant", 5, 1], ["brute", "Cinder Brute", 4, 2],
      ["brute", "Cinder Brute", 7, 2], ["acolyte", "Cinder Acolyte", 2, 1],
      ["acolyte", "Cinder Acolyte", 9, 1], ["wraith", "Ash Wraith", 3, 4],
      ["wraith", "Ash Wraith", 8, 4], ["hound", "Ash Hound", 5, 3],
    ],
  },
];
