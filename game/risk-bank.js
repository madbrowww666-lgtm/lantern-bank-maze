// risk-bank.js — the one named decision: BANK the carried light at a blue
// shrine for its multiplier, or PUSH DEEPER and let the multiplier grow
// while every unbanked light is one wisp-touch from being stolen.

export function multiplierForCarrying(carrying) {
  return Math.min(5, 1 + Math.floor(carrying / 2));
}

export function bankValueOfCarrying(carrying) {
  return carrying * 10 * multiplierForCarrying(carrying);
}

export function nextMultiplierAt(carrying) {
  // How many more motes until the multiplier ticks up (null at the ×5 cap).
  if (multiplierForCarrying(carrying) >= 5) return null;
  return (multiplierForCarrying(carrying)) * 2 - carrying;
}

// Walking over a gold mote picks it up: carrying rises, the multiplier with
// it, and so does what a wisp can steal.
export function collectLightMoteUnderPlayer(state) {
  const px = Math.floor(state.player.x), py = Math.floor(state.player.y);
  for (const mote of state.maze.motes) {
    if (!mote.taken && mote.x === px && mote.y === py) {
      mote.taken = true;
      state.carrying += 1;
      state.motesCollected += 1;
      return mote;
    }
  }
  return null;
}

export function playerStandsOnShrine(state) {
  const px = Math.floor(state.player.x), py = Math.floor(state.player.y);
  return state.maze.shrines.some((s) => s.x === px && s.y === py);
}

// BANK: lock carried light into the banked score at the full multiplier.
export function bankCarriedLightAtShrine(state) {
  if (state.carrying === 0 || !playerStandsOnShrine(state)) return 0;
  const gained = bankValueOfCarrying(state.carrying);
  state.banked += gained;
  state.carrying = 0;
  state.timesBanked += 1;
  return gained;
}

// Leaving through the exit banks carried light at face value only (×1) —
// the shrine multiplier is the prize for banking before you run.
export function bankCarriedLightAtExitFaceValue(state) {
  const gained = state.carrying * 10;
  state.banked += gained;
  state.carrying = 0;
  return gained;
}

// A wisp touch steals every unbanked light and adds a 5-second time penalty:
// the price of pushing deeper, charged in the open.
export function wispStealsUnbankedLight(state) {
  const stolen = state.carrying;
  state.carrying = 0;
  state.lightStolen += stolen;
  state.wispHits += 1;
  state.timePenaltySeconds += 5;
  return stolen;
}

export function describeDecision(state) {
  const mult = multiplierForCarrying(state.carrying);
  if (state.carrying === 0) return "Carrying 0 light. Gold motes hide in dead ends — go get some, then decide.";
  const atShrine = playerStandsOnShrine(state);
  const next = nextMultiplierAt(state.carrying);
  const bankLine = atShrine
    ? `You stand on a shrine: BANK now locks ${bankValueOfCarrying(state.carrying)} points.`
    : `Reach a blue shrine to BANK ${bankValueOfCarrying(state.carrying)} points.`;
  const pushLine = next === null
    ? "Multiplier is capped at ×5 — pushing deeper only grows the theft."
    : `PUSH DEEPER: ${next} more mote${next === 1 ? "" : "s"} raises you to ×${mult + 1}.`;
  return `${bankLine} ${pushLine} A wisp steals all ${state.carrying} unbanked light.`;
}
