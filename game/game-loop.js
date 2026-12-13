// game-loop.js — boots Lantern Bank, owns the run state, reads keyboard and
// mouse, advances the timer, and calls each system in turn: movement, map
// memory, mote pickup, wisp theft, key and gate, exit and level flow.

import { buildLevelMaze, makeSeededRandom, tileIndex } from "./maze-generator.js";
import {
  movePlayerOneFrame, planClickPathToTile,
  breakWallPlayerFaces, dropChalkMarkUnderPlayer, flareLanternToRevealAndFreeze,
} from "./player-movement.js";
import { rememberTilesInsideLanternLight, drawMinimapFromMemory, exploredPercent } from "./map-memory.js";
import {
  collectLightMoteUnderPlayer, bankCarriedLightAtShrine,
  bankCarriedLightAtExitFaceValue, wispStealsUnbankedLight, multiplierForCarrying,
} from "./risk-bank.js";
import { spawnWispsFarFromStart, moveWispsOneFrame, wispTouchingPlayer, banishWispToFarCorner } from "./guard-wisps.js";
import { drawMazeFrame } from "./render-maze.js";
import {
  refreshHudNumbers, showStartCard, showPauseCard,
  showLevelClearCard, showRunCompleteCard, hideOverlayCard,
} from "./hud.js";
import * as tones from "./audio-tones.js";

// Systems are switched on one at a time during development benchmarking;
// the shipped game runs with every switch on.
const FEATURE_SWITCHES = {
  riskBankDecision: true,  // motes, shrines, multiplier, BANK button
  routeChangingTools: true, // break wall, chalk mark, lantern flare
  wispThievesAndGate: true, // guard wisps, brass key, iron gate
  mouseClickWalking: true,  // click a corridor to walk there
  soundAndFinishCards: true // WebAudio tones, pause/clear/complete cards
};

const params = new URLSearchParams(location.search);
const runSeed = Number(params.get("seed")) || 20261213;
const startLevel = Math.min(8, Math.max(1, Number(params.get("level")) || 1));

const mazeCanvas = document.getElementById("maze-canvas");
const minimapCanvas = document.getElementById("minimap-canvas");

const state = {
  phase: "start-card", // start-card | playing | paused | level-clear | run-complete
  level: startLevel,
  maze: null,
  player: { x: 1.5, y: 1.5 },
  facing: { x: 1, y: 0 },
  isWalking: false,
  clickPath: [],
  exploredTiles: new Set(),
  chalkMarks: new Set(),
  brokenWalls: new Set(),
  wisps: [],
  carrying: 0,
  banked: 0,
  bankedAtMazeStart: 0,
  steps: 0,
  totalSteps: 0,
  elapsedSeconds: 0,
  totalElapsedSeconds: 0,
  timePenaltySeconds: 0,
  motesCollected: 0,
  timesBanked: 0,
  lightStolen: 0,
  wispHits: 0,
  hasKey: false,
  breakCharges: 0,
  chalkMarksLeft: 12,
  flareCharges: 0,
  flareUntil: -1,
  wispGraceUntil: -1,
  shakeUntil: -1,
  floaters: [],
  lastDeadEndTile: -1,
};
const wispRandom = makeSeededRandom(runSeed ^ 0x9e3779b9);
const keysDown = { up: false, down: false, left: false, right: false };

function loadMazeLevel(levelNumber) {
  state.level = levelNumber;
  state.maze = buildLevelMaze(levelNumber, runSeed);
  state.player = { x: 1.5, y: 1.5 };
  state.facing = { x: 1, y: 0 };
  state.clickPath = [];
  state.exploredTiles = new Set();
  state.chalkMarks = new Set();
  state.brokenWalls = new Set();
  state.carrying = 0;
  state.bankedAtMazeStart = state.banked;
  state.steps = 0;
  state.elapsedSeconds = 0;
  state.hasKey = false;
  state.breakCharges = state.maze.spec.breaks;
  state.chalkMarksLeft = 12;
  state.flareCharges = state.maze.spec.flares;
  state.flareUntil = -1;
  state.wispGraceUntil = -1;
  state.floaters = [];
  state.lastDeadEndTile = -1;
  state.wisps = FEATURE_SWITCHES.wispThievesAndGate
    ? spawnWispsFarFromStart(state, state.maze.spec.wisps, wispRandom) : [];
  rememberTilesInsideLanternLight(state, state.maze.spec.lanternRadius * 0.72);
}

function addFloaterText(text, color) {
  state.floaters.push({ text, color, x: state.player.x, y: state.player.y - 0.7, bornAt: state.elapsedSeconds });
}

function bankLightNow() {
  if (!FEATURE_SWITCHES.riskBankDecision) return;
  const carriedBefore = state.carrying;
  const gained = bankCarriedLightAtShrine(state);
  if (gained > 0) {
    addFloaterText(`+${gained} BANKED ×${multiplierForCarrying(carriedBefore)}`, "#4be3ae");
    if (FEATURE_SWITCHES.soundAndFinishCards) tones.playBankChord();
  }
}

function useBreakWallTool() {
  if (!FEATURE_SWITCHES.routeChangingTools) return;
  const broken = breakWallPlayerFaces(state);
  if (broken) {
    state.shakeUntil = state.elapsedSeconds + 0.18;
    addFloaterText("WALL BROKEN", "#ffb700");
    if (FEATURE_SWITCHES.soundAndFinishCards) tones.playBreakWallCrash();
  }
}

function useChalkTool() {
  if (!FEATURE_SWITCHES.routeChangingTools) return;
  if (dropChalkMarkUnderPlayer(state) && FEATURE_SWITCHES.soundAndFinishCards) tones.playChalkScratch();
}

function useFlareTool() {
  if (!FEATURE_SWITCHES.routeChangingTools) return;
  if (flareLanternToRevealAndFreeze(state)) {
    rememberTilesInsideLanternLight(state, state.maze.spec.lanternRadius * 1.5);
    addFloaterText("FLARE!", "#ffe27a");
    if (FEATURE_SWITCHES.soundAndFinishCards) tones.playFlareWhoosh();
  }
}

function finishMazeAtExit() {
  const carriedOut = state.carrying;
  const multiplierMissed = multiplierForCarrying(carriedOut);
  if (FEATURE_SWITCHES.riskBankDecision) bankCarriedLightAtExitFaceValue(state);
  state.phase = "level-clear";
  if (FEATURE_SWITCHES.soundAndFinishCards) tones.playFinishArpeggio();
  showLevelClearCard(state, {
    seconds: state.elapsedSeconds,
    parSeconds: state.maze.spec.parSeconds,
    steps: state.steps,
    solutionSteps: state.maze.solutionSteps,
    bankedThisMaze: state.banked - state.bankedAtMazeStart,
    carriedOut,
    multiplierMissed,
  });
  wireOverlayButton();
}

function advanceAfterLevelClear() {
  if (state.level >= 8) {
    state.phase = "run-complete";
    showRunCompleteCard(state);
    wireOverlayButton();
  } else {
    loadMazeLevel(state.level + 1);
    state.phase = "playing";
    hideOverlayCard();
  }
}

function restartWholeRun() {
  state.banked = 0;
  state.totalSteps = 0;
  state.totalElapsedSeconds = 0;
  state.timePenaltySeconds = 0;
  state.motesCollected = 0;
  state.timesBanked = 0;
  state.lightStolen = 0;
  state.wispHits = 0;
  loadMazeLevel(1);
  state.phase = "playing";
  hideOverlayCard();
}

function wireOverlayButton() {
  const button = document.getElementById("overlay-button");
  if (!button) return;
  button.addEventListener("click", () => {
    tones.unlockAudioOnFirstInput();
    if (state.phase === "start-card" || state.phase === "paused") {
      state.phase = "playing";
      hideOverlayCard();
    } else if (state.phase === "level-clear") advanceAfterLevelClear();
    else if (state.phase === "run-complete") restartWholeRun();
  });
}

function checkPickupsAndHazards() {
  const px = Math.floor(state.player.x), py = Math.floor(state.player.y);

  if (FEATURE_SWITCHES.riskBankDecision) {
    const mote = collectLightMoteUnderPlayer(state);
    if (mote) {
      addFloaterText(`+1 LIGHT ×${multiplierForCarrying(state.carrying)}`, "#ffd75e");
      if (FEATURE_SWITCHES.soundAndFinishCards) tones.playMoteChime(multiplierForCarrying(state.carrying));
    }
  }

  if (FEATURE_SWITCHES.wispThievesAndGate) {
    const { key, gate } = state.maze;
    if (key && !key.taken && key.x === px && key.y === py) {
      key.taken = true;
      state.hasKey = true;
      addFloaterText("BRASS KEY!", "#ffb700");
      if (FEATURE_SWITCHES.soundAndFinishCards) tones.playKeyPickupJingle();
    }
    if (gate && !gate.open && state.hasKey
        && Math.abs(gate.x - px) + Math.abs(gate.y - py) === 1) {
      gate.open = true;
      state.hasKey = false;
      addFloaterText("GATE UNLOCKED", "#4be3ae");
      if (FEATURE_SWITCHES.soundAndFinishCards) tones.playGateUnlockClank();
    }
    const thief = wispTouchingPlayer(state);
    if (thief && state.carrying > 0) {
      const stolen = wispStealsUnbankedLight(state);
      state.shakeUntil = state.elapsedSeconds + 0.35;
      addFloaterText(`-${stolen} LIGHT STOLEN! +5s`, "#ff4fd8");
      banishWispToFarCorner(state, thief, wispRandom);
      if (FEATURE_SWITCHES.soundAndFinishCards) tones.playWispStealShriek();
    } else if (thief) {
      banishWispToFarCorner(state, thief, wispRandom);
    }
  }

  // A dead end you can feel: stepping into one with no mote left plays a
  // hollow note, so wrong turns register in the ears as well as the steps.
  const hereIndex = tileIndex(state.maze, px, py);
  let wallNeighbours = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = px + dx, ny = py + dy;
    if (nx < 0 || ny < 0 || nx >= state.maze.tiles || ny >= state.maze.tiles
        || state.maze.walls[tileIndex(state.maze, nx, ny)] === 1) wallNeighbours++;
  }
  if (wallNeighbours === 3 && hereIndex !== state.lastDeadEndTile) {
    state.lastDeadEndTile = hereIndex;
    if (FEATURE_SWITCHES.soundAndFinishCards) tones.playDeadEndHollowNote();
  } else if (wallNeighbours < 3) {
    state.lastDeadEndTile = -1;
  }

  if (px === state.maze.exit.x && py === state.maze.exit.y) finishMazeAtExit();
}

let lastFrameAt = performance.now();
let bumpCooldownUntil = 0;
function runOneFrame(now) {
  requestAnimationFrame(runOneFrame);
  const deltaSeconds = Math.min(0.05, (now - lastFrameAt) / 1000);
  lastFrameAt = now;

  if (state.phase === "playing") {
    state.elapsedSeconds += deltaSeconds;
    state.totalElapsedSeconds += deltaSeconds;
    const wasX = state.player.x, wasY = state.player.y;
    const events = movePlayerOneFrame(state, keysDown, deltaSeconds);
    state.isWalking = Math.hypot(state.player.x - wasX, state.player.y - wasY) > 0.001;
    if (events.steppedOntoNewTile && FEATURE_SWITCHES.soundAndFinishCards) tones.playStepTick();
    if (events.bumpedWall && state.elapsedSeconds > bumpCooldownUntil) {
      bumpCooldownUntil = state.elapsedSeconds + 0.28;
      if (FEATURE_SWITCHES.soundAndFinishCards) tones.playWallBumpThud();
    }
    // Memory inks a little inside the visible light pool, so the minimap
    // visibly fills corridor by corridor instead of all at once.
    const radius = state.maze.spec.lanternRadius * 0.72
      * (state.elapsedSeconds < state.flareUntil ? 1.9 : 1);
    rememberTilesInsideLanternLight(state, radius);
    if (FEATURE_SWITCHES.wispThievesAndGate) moveWispsOneFrame(state, deltaSeconds, wispRandom);
    checkPickupsAndHazards();
    state.floaters = state.floaters.filter((f) => state.elapsedSeconds - f.bornAt < 1.6);
  } else {
    state.isWalking = false;
  }

  drawMazeFrame(state, mazeCanvas);
  drawMinimapFromMemory(state, minimapCanvas);
  refreshHudNumbers(state);
}

const KEY_DIRECTIONS = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
};
window.addEventListener("keydown", (event) => {
  tones.unlockAudioOnFirstInput();
  if (KEY_DIRECTIONS[event.code]) {
    keysDown[KEY_DIRECTIONS[event.code]] = true;
    event.preventDefault();
    return;
  }
  if (event.repeat) return;
  if (event.code === "Enter" || event.code === "Space") {
    if (state.phase === "start-card" || state.phase === "paused") {
      state.phase = "playing"; hideOverlayCard(); event.preventDefault(); return;
    }
    if (state.phase === "level-clear") { advanceAfterLevelClear(); event.preventDefault(); return; }
    if (state.phase === "run-complete") { restartWholeRun(); event.preventDefault(); return; }
  }
  if (state.phase !== "playing") return;
  if (event.code === "Space" || event.code === "KeyX") { useBreakWallTool(); event.preventDefault(); }
  else if (event.code === "KeyC") useChalkTool();
  else if (event.code === "KeyF") useFlareTool();
  else if (event.code === "KeyB") bankLightNow();
  else if (event.code === "KeyP" || event.code === "Escape") { state.phase = "paused"; showPauseCard(); wireOverlayButton(); }
  else if (event.code === "KeyR") { state.banked = state.bankedAtMazeStart; loadMazeLevel(state.level); }
  else if (event.code === "KeyM") tones.toggleMute();
});
window.addEventListener("keyup", (event) => {
  if (KEY_DIRECTIONS[event.code]) keysDown[KEY_DIRECTIONS[event.code]] = false;
});

mazeCanvas.addEventListener("pointerdown", (event) => {
  tones.unlockAudioOnFirstInput();
  if (state.phase !== "playing" || !FEATURE_SWITCHES.mouseClickWalking) return;
  const rect = mazeCanvas.getBoundingClientRect();
  const tileX = Math.floor(((event.clientX - rect.left) / rect.width) * state.maze.tiles);
  const tileY = Math.floor(((event.clientY - rect.top) / rect.height) * state.maze.tiles);
  planClickPathToTile(state, tileX, tileY);
});
document.getElementById("bank-button").addEventListener("click", () => { tones.unlockAudioOnFirstInput(); bankLightNow(); });
document.getElementById("break-button").addEventListener("click", () => { tones.unlockAudioOnFirstInput(); useBreakWallTool(); });
document.getElementById("chalk-button").addEventListener("click", () => { tones.unlockAudioOnFirstInput(); useChalkTool(); });
document.getElementById("flare-button").addEventListener("click", () => { tones.unlockAudioOnFirstInput(); useFlareTool(); });

// Read-only snapshot for the local input harness: it verifies that real key
// presses and clicks change the counted run (position, steps, timer).
window.lanternBankState = () => ({
  phase: state.phase,
  level: state.level,
  tiles: state.maze.tiles,
  playerTile: { x: Math.floor(state.player.x), y: Math.floor(state.player.y) },
  player: { x: state.player.x, y: state.player.y },
  exit: state.maze.exit,
  steps: state.steps,
  elapsedSeconds: state.elapsedSeconds,
  carrying: state.carrying,
  banked: state.banked,
  exploredPercent: exploredPercent(state),
  motesLeft: state.maze.motes.filter((m) => !m.taken).map((m) => ({ x: m.x, y: m.y })),
  shrines: state.maze.shrines,
  wisps: state.wisps.map((w) => ({ x: w.x, y: w.y })),
  hasKey: state.hasKey,
  gate: state.maze.gate,
  key: state.maze.key,
  breakCharges: state.breakCharges,
  flareCharges: state.flareCharges,
  chalkMarks: state.chalkMarks.size,
});

loadMazeLevel(startLevel);
showStartCard(state);
wireOverlayButton();
requestAnimationFrame(runOneFrame);
