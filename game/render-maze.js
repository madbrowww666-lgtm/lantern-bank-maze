// render-maze.js — draws the maze itself: raised stone wall blocks, warm
// lantern-lit explored floor, dark unexplored silhouettes, the glowing EXIT
// door with its light beam, gold motes, blue bank shrines, magenta wisps,
// and the lantern keeper the player steers.

import { isWallTile, tileIndex } from "./maze-generator.js";

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWallBlock(ctx, x, y, cell, explored, broken) {
  const px = x * cell, py = y * cell;
  ctx.fillStyle = explored ? "#3d468c" : "#1c2150";
  ctx.fillRect(px, py, cell + 1, cell + 1);
  // Raised top face with a lit upper edge: walls read as solid blocks.
  ctx.fillStyle = explored ? "#5a67c4" : "#2a3170";
  roundRectPath(ctx, px + cell * 0.06, py + cell * 0.04, cell * 0.88, cell * 0.8, cell * 0.14);
  ctx.fill();
  ctx.fillStyle = explored ? "rgba(190,200,255,0.85)" : "rgba(120,130,220,0.5)";
  ctx.fillRect(px + cell * 0.1, py + cell * 0.06, cell * 0.8, Math.max(2, cell * 0.07));
  if (broken) { // rubble where a wall was broken through
    ctx.fillStyle = "#8a7a5c";
    ctx.beginPath();
    ctx.arc(px + cell * 0.3, py + cell * 0.78, cell * 0.13, 0, Math.PI * 2);
    ctx.arc(px + cell * 0.62, py + cell * 0.84, cell * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloorTile(ctx, x, y, cell, explored, checker) {
  const px = x * cell, py = y * cell;
  ctx.fillStyle = explored ? (checker ? "#c9a86a" : "#bfa05f") : (checker ? "#141a42" : "#11163a");
  ctx.fillRect(px, py, cell + 1, cell + 1);
  if (explored) {
    ctx.strokeStyle = "rgba(122,84,32,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  }
}

function drawExitDoor(ctx, state, cell) {
  const { exit } = state.maze;
  const cx = (exit.x + 0.5) * cell, cy = (exit.y + 0.5) * cell;
  const pulse = 0.8 + 0.2 * Math.sin(state.elapsedSeconds * 4);
  // Light beam so the way out is findable from anywhere in the maze.
  const beam = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 2.6 * pulse);
  beam.addColorStop(0, "rgba(47,224,138,0.55)");
  beam.addColorStop(1, "rgba(47,224,138,0)");
  ctx.fillStyle = beam;
  ctx.fillRect(cx - cell * 3, cy - cell * 3, cell * 6, cell * 6);
  // Door slab with arch, steps and a bold EXIT sign.
  ctx.fillStyle = "#0d5c3a";
  roundRectPath(ctx, exit.x * cell + cell * 0.08, exit.y * cell + cell * 0.02, cell * 0.84, cell * 0.96, cell * 0.3);
  ctx.fill();
  ctx.fillStyle = "#2fe08a";
  roundRectPath(ctx, exit.x * cell + cell * 0.18, exit.y * cell + cell * 0.12, cell * 0.64, cell * 0.86, cell * 0.24);
  ctx.fill();
  ctx.fillStyle = "#eafff3";
  roundRectPath(ctx, exit.x * cell + cell * 0.3, exit.y * cell + cell * 0.24, cell * 0.4, cell * 0.74, cell * 0.18);
  ctx.fill();
  ctx.fillStyle = "#06402a";
  ctx.font = `900 ${Math.max(11, cell * 0.34)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("EXIT", cx, exit.y * cell - cell * 0.08);
}

function drawBankShrine(ctx, shrine, cell, elapsed, isStart) {
  const cx = (shrine.x + 0.5) * cell, cy = (shrine.y + 0.5) * cell;
  const bob = Math.sin(elapsed * 2.4 + shrine.x) * cell * 0.05;
  ctx.fillStyle = "rgba(56,200,255,0.28)";
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.52, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#38c8ff"; ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.44, 0, Math.PI * 2); ctx.stroke();
  // Floating cyan crystal.
  ctx.fillStyle = "#7fe3ff";
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.34 + bob);
  ctx.lineTo(cx + cell * 0.2, cy + bob);
  ctx.lineTo(cx, cy + cell * 0.34 + bob);
  ctx.lineTo(cx - cell * 0.2, cy + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#e6faff";
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.34 + bob);
  ctx.lineTo(cx + cell * 0.2, cy + bob);
  ctx.lineTo(cx, cy + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c9f2ff";
  ctx.font = `900 ${Math.max(9, cell * 0.26)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(isStart ? "BANK·START" : "BANK", cx, shrine.y * cell + cell * 1.12);
}

function drawLightMote(ctx, mote, cell, elapsed) {
  const cx = (mote.x + 0.5) * cell;
  const cy = (mote.y + 0.5) * cell + Math.sin(elapsed * 3 + mote.x * 1.7 + mote.y) * cell * 0.07;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.55);
  glow.addColorStop(0, "rgba(255,215,94,0.95)");
  glow.addColorStop(0.45, "rgba(255,183,0,0.55)");
  glow.addColorStop(1, "rgba(255,183,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 0.6, cy - cell * 0.6, cell * 1.2, cell * 1.2);
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 2; ctx.stroke();
}

function drawIronGateAndKey(ctx, state, cell) {
  const { gate, key } = state.maze;
  if (key && !key.taken && state.exploredTiles.has(tileIndex(state.maze, key.x, key.y))) {
    const cx = (key.x + 0.5) * cell, cy = (key.y + 0.5) * cell;
    ctx.strokeStyle = "#ffb700"; ctx.lineWidth = Math.max(3, cell * 0.1);
    ctx.beginPath(); ctx.arc(cx - cell * 0.14, cy - cell * 0.1, cell * 0.16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.03, cy);
    ctx.lineTo(cx + cell * 0.3, cy + cell * 0.3);
    ctx.moveTo(cx + cell * 0.18, cy + cell * 0.18);
    ctx.lineTo(cx + cell * 0.3, cy + cell * 0.08);
    ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.font = `900 ${Math.max(9, cell * 0.26)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("KEY", cx, key.y * cell + cell * 1.1);
  }
  if (gate && !gate.open) {
    const px = gate.x * cell, py = gate.y * cell;
    ctx.fillStyle = "#4a2c14";
    ctx.fillRect(px, py, cell, cell);
    ctx.fillStyle = "#c96a1e";
    for (let bar = 0; bar < 4; bar++) ctx.fillRect(px + cell * (0.12 + bar * 0.22), py + cell * 0.05, cell * 0.11, cell * 0.9);
    ctx.fillRect(px + cell * 0.04, py + cell * 0.42, cell * 0.92, cell * 0.14);
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath(); ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.14, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWispThief(ctx, wisp, cell, elapsed, frozen) {
  const cx = wisp.x * cell;
  const cy = wisp.y * cell + Math.sin(elapsed * 5 + wisp.bobPhase) * cell * 0.08;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.75);
  glow.addColorStop(0, frozen ? "rgba(160,220,255,0.8)" : "rgba(255,79,216,0.75)");
  glow.addColorStop(1, "rgba(255,79,216,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 0.8, cy - cell * 0.8, cell * 1.6, cell * 1.6);
  ctx.fillStyle = frozen ? "#bfe6ff" : "#ff4fd8";
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.08, cell * 0.3, Math.PI, 0);
  for (let wave = 0; wave < 4; wave++) {
    const wx = cx + cell * 0.3 - wave * cell * 0.2;
    ctx.quadraticCurveTo(wx - cell * 0.1, cy + cell * 0.34, wx - cell * 0.2, cy + cell * 0.16);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2a0530";
  ctx.beginPath();
  ctx.arc(cx - cell * 0.11, cy - cell * 0.1, cell * 0.055, 0, Math.PI * 2);
  ctx.arc(cx + cell * 0.11, cy - cell * 0.1, cell * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function drawLanternKeeper(ctx, state, cell) {
  const cx = state.player.x * cell, cy = state.player.y * cell;
  const walkBob = state.isWalking ? Math.abs(Math.sin(state.elapsedSeconds * 11)) * cell * 0.05 : 0;
  // Carried-light halo grows with the load: the risk is visible on the body.
  if (state.carrying > 0) {
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * (0.7 + state.carrying * 0.09));
    halo.addColorStop(0, "rgba(255,215,94,0.5)");
    halo.addColorStop(1, "rgba(255,215,94,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(cx - cell * 2, cy - cell * 2, cell * 4, cell * 4);
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(cx, cy + cell * 0.34, cell * 0.3, cell * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  // Hooded cloak.
  ctx.fillStyle = "#0e7a6d";
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.44 - walkBob);
  ctx.quadraticCurveTo(cx + cell * 0.36, cy - cell * 0.1 - walkBob, cx + cell * 0.3, cy + cell * 0.34);
  ctx.lineTo(cx - cell * 0.3, cy + cell * 0.34);
  ctx.quadraticCurveTo(cx - cell * 0.36, cy - cell * 0.1 - walkBob, cx, cy - cell * 0.44 - walkBob);
  ctx.fill();
  ctx.strokeStyle = "#083f38"; ctx.lineWidth = 2; ctx.stroke();
  // Face in the hood shadow.
  ctx.fillStyle = "#f2c894";
  ctx.beginPath(); ctx.arc(cx, cy - cell * 0.2 - walkBob, cell * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#20303a";
  const lookX = state.facing.x * cell * 0.05, lookY = state.facing.y * cell * 0.04;
  ctx.beginPath();
  ctx.arc(cx - cell * 0.06 + lookX, cy - cell * 0.21 - walkBob + lookY, cell * 0.028, 0, Math.PI * 2);
  ctx.arc(cx + cell * 0.06 + lookX, cy - cell * 0.21 - walkBob + lookY, cell * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, swung toward the facing side.
  const lx = cx + state.facing.x * cell * 0.34 + cell * 0.16;
  const ly = cy + cell * 0.08 - walkBob + state.facing.y * cell * 0.1;
  ctx.fillStyle = "#3a2c14";
  roundRectPath(ctx, lx - cell * 0.11, ly - cell * 0.15, cell * 0.22, cell * 0.3, cell * 0.05);
  ctx.fill();
  ctx.fillStyle = "#ffe27a";
  ctx.beginPath(); ctx.arc(lx, ly, cell * 0.085, 0, Math.PI * 2); ctx.fill();
  // Carried count badge above the head.
  if (state.carrying > 0) {
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath(); ctx.arc(cx, cy - cell * 0.66 - walkBob, cell * 0.21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7a4d00"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#3a2700";
    ctx.font = `900 ${Math.max(11, cell * 0.3)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(state.carrying), cx, cy - cell * 0.66 - walkBob + cell * 0.11);
  }
}

// Full frame: tiles, memory shading, pickups, actors, lantern darkness with
// a lit hole around the player, the exit beam shining through, and the
// click-path trail so mouse intent is visible.
export function drawMazeFrame(state, canvas) {
  const ctx = canvas.getContext("2d");
  const tiles = state.maze.tiles;
  const cell = canvas.width / tiles;
  ctx.save();
  if (state.shakeUntil > state.elapsedSeconds) {
    const shake = (state.shakeUntil - state.elapsedSeconds) * 14;
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  ctx.fillStyle = "#0d1130";
  ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);
  for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
    const index = tileIndex(state.maze, x, y);
    const explored = state.exploredTiles.has(index);
    if (isWallTile(state.maze, x, y)) drawWallBlock(ctx, x, y, cell, explored, false);
    else {
      drawFloorTile(ctx, x, y, cell, explored, (x + y) % 2 === 0);
      if (state.brokenWalls.has(index)) drawWallBlock(ctx, x, y, cell, true, true);
    }
  }
  // Click-path trail dots.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (const stepTile of state.clickPath) {
    ctx.beginPath();
    ctx.arc((stepTile.x + 0.5) * cell, (stepTile.y + 0.5) * cell, Math.max(2, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  // Chalk X marks.
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(2.4, cell * 0.09);
  ctx.lineCap = "round";
  for (const index of state.chalkMarks) {
    const mx = (index % tiles + 0.5) * cell, my = (Math.floor(index / tiles) + 0.5) * cell;
    const arm = cell * 0.24;
    ctx.beginPath();
    ctx.moveTo(mx - arm, my - arm); ctx.lineTo(mx + arm, my + arm);
    ctx.moveTo(mx + arm, my - arm); ctx.lineTo(mx - arm, my + arm);
    ctx.stroke();
  }
  for (const shrine of state.maze.shrines) {
    if (state.exploredTiles.has(tileIndex(state.maze, shrine.x, shrine.y))) {
      drawBankShrine(ctx, shrine, cell, state.elapsedSeconds, shrine.x === 1 && shrine.y === 1);
    }
  }
  for (const mote of state.maze.motes) {
    if (!mote.taken && state.exploredTiles.has(tileIndex(state.maze, mote.x, mote.y))) {
      drawLightMote(ctx, mote, cell, state.elapsedSeconds);
    }
  }
  drawIronGateAndKey(ctx, state, cell);
  drawExitDoor(ctx, state, cell);

  // Lantern darkness: explored memory stays readable, the live light pool
  // around the player is brightest, the far maze keeps its silhouette.
  const flicker = 1 + Math.sin(state.elapsedSeconds * 9) * 0.02 + Math.sin(state.elapsedSeconds * 23) * 0.012;
  const lightRadius = cell * state.maze.spec.lanternRadius * flicker
    * (state.elapsedSeconds < state.flareUntil ? 1.9 : 1);
  const darkness = ctx.createRadialGradient(
    state.player.x * cell, state.player.y * cell, lightRadius * 0.35,
    state.player.x * cell, state.player.y * cell, lightRadius * 1.9);
  darkness.addColorStop(0, "rgba(5,6,26,0)");
  darkness.addColorStop(0.55, "rgba(5,6,26,0.18)");
  darkness.addColorStop(1, "rgba(5,6,26,0.62)");
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Exit beam and sign shine through the dark a second time.
  drawExitDoor(ctx, state, cell);

  const frozen = state.elapsedSeconds < state.flareUntil;
  for (const wisp of state.wisps) drawWispThief(ctx, wisp, cell, state.elapsedSeconds, frozen);
  drawLanternKeeper(ctx, state, cell);

  // Floating score text (+120 BANKED, -6 STOLEN) rises and fades.
  ctx.textAlign = "center";
  for (const floater of state.floaters) {
    const age = state.elapsedSeconds - floater.bornAt;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.6);
    ctx.font = `900 ${Math.max(15, cell * 0.52)}px "Trebuchet MS", sans-serif`;
    ctx.fillStyle = floater.color;
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.lineWidth = 4;
    const fx = floater.x * cell, fy = floater.y * cell - age * cell * 0.9;
    ctx.strokeText(floater.text, fx, fy);
    ctx.fillText(floater.text, fx, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
