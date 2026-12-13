// hud.js — writes the counted run into the page: maze number, timer, step
// count, carrying light with its multiplier, banked score, tool charges,
// the BANK-or-PUSH-DEEPER readout, and the overlay cards (start, pause,
// level clear, run complete).

import { multiplierForCarrying, bankValueOfCarrying, playerStandsOnShrine, describeDecision } from "./risk-bank.js";
import { exploredPercent } from "./map-memory.js";

export function formatClock(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const el = (id) => document.getElementById(id);

export function refreshHudNumbers(state) {
  el("hud-level").textContent = `${state.level} / 8`;
  el("hud-time").textContent = formatClock(state.elapsedSeconds + state.timePenaltySeconds);
  el("hud-steps").textContent = String(state.steps);
  el("hud-carrying").textContent = `${state.carrying} light ×${multiplierForCarrying(state.carrying)}`;
  el("hud-banked").textContent = String(state.banked);
  el("hud-key").textContent = state.hasKey ? "🗝 held" : (state.maze.key && !state.maze.key.taken ? "find it" : "—");
  el("break-count").textContent = `× ${state.breakCharges} left`;
  el("chalk-count").textContent = `× ${state.chalkMarksLeft} left`;
  el("flare-count").textContent = `× ${state.flareCharges} left`;
  el("break-button").disabled = state.breakCharges <= 0;
  el("chalk-button").disabled = state.chalkMarksLeft <= 0;
  el("flare-button").disabled = state.flareCharges <= 0;

  const bankButton = el("bank-button");
  const canBank = state.carrying > 0 && playerStandsOnShrine(state);
  bankButton.disabled = !canBank;
  bankButton.classList.toggle("ready", canBank);
  bankButton.textContent = canBank
    ? `BANK ${state.carrying} LIGHT NOW → +${bankValueOfCarrying(state.carrying)}`
    : "BANK LIGHT AT A BLUE SHRINE";
  el("decision-readout").textContent = describeDecision(state);
  el("run-totals").innerHTML =
    `Map inked: ${exploredPercent(state)}% · motes ${state.motesCollected}/${state.maze.motes.length}` +
    `<br>Run total: ${formatClock(state.totalElapsedSeconds + state.timePenaltySeconds)} · ${state.totalSteps} steps` +
    `<br>Banked ${state.banked} · stolen ${state.lightStolen} light · wisp hits ${state.wispHits}`;
}

export function showStartCard(state) {
  el("overlay").className = "shown";
  el("overlay").innerHTML = `<div class="card">
    <h1>LANTERN BANK</h1>
    <h2>Bank the light or push deeper — 8 mazes, 3 tools</h2>
    <p>Gold light hides in the <b>dead ends</b>. Carry it to a <b>blue shrine</b> and
    BANK it at a multiplier up to ×5 — or PUSH DEEPER for more, while magenta
    <b>wisp thieves</b> hunt every unbanked light you carry.</p>
    <p>Find the glowing <b>EXIT</b> door. Your map inks itself as you walk.
    The run is timed and every step is counted.</p>
    <p><b>WASD / arrows</b> or <b>click a corridor</b> to walk · Space breaks a wall · C chalks · F flares</p>
    <button id="overlay-button" type="button">LIGHT THE LANTERN — MAZE ${state.level} OF 8</button>
  </div>`;
}

export function showPauseCard() {
  el("overlay").className = "shown";
  el("overlay").innerHTML = `<div class="card">
    <h1>PAUSED</h1>
    <p>The wisps wait. The timer waits. The light you carry does not get safer.</p>
    <button id="overlay-button" type="button">KEEP WALKING</button>
  </div>`;
}

export function showLevelClearCard(state, summary) {
  el("overlay").className = "shown";
  el("overlay").innerHTML = `<div class="card">
    <h1>MAZE ${state.level} CLEAR!</h1>
    <h2>The exit door swings shut behind you.</h2>
    <div class="big-numbers">
      Time ${formatClock(summary.seconds)} (par ${formatClock(summary.parSeconds)})<br>
      ${summary.steps} steps · shortest route ${summary.solutionSteps}<br>
      Light banked this maze: ${summary.bankedThisMaze} · total ${state.banked}
    </div>
    <p>${summary.carriedOut > 0
      ? `You carried ${summary.carriedOut} light out at face value ×1 — a shrine would have paid ×${summary.multiplierMissed}.`
      : "You left carrying nothing. Every light was banked or stolen."}</p>
    <button id="overlay-button" type="button">${state.level >= 8 ? "SEE THE RUN TOTAL" : `ENTER MAZE ${state.level + 1} OF 8`}</button>
  </div>`;
}

export function showRunCompleteCard(state) {
  el("overlay").className = "shown";
  el("overlay").innerHTML = `<div class="card">
    <h1>ALL 8 MAZES LIT!</h1>
    <h2>Run complete — timed, counted, banked.</h2>
    <div class="big-numbers">
      Final banked score: ${state.banked}<br>
      Total time ${formatClock(state.totalElapsedSeconds + state.timePenaltySeconds)} · ${state.totalSteps} steps<br>
      ${state.motesCollected} motes gathered · ${state.timesBanked} shrine banks · ${state.lightStolen} light stolen
    </div>
    <p>Bank early and safe, or push deeper and rich — the lantern remembers how you chose.</p>
    <button id="overlay-button" type="button">RUN IT AGAIN</button>
  </div>`;
}

export function hideOverlayCard() {
  el("overlay").className = "";
  el("overlay").innerHTML = "";
}
