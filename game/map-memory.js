// map-memory.js — the map that fills as you go: every floor tile the
// lantern light has touched is remembered, drawn bright on the maze, and
// inked onto the minimap. Unexplored corridors stay dark silhouettes.

import { isWallTile, tileIndex } from "./maze-generator.js";

// Marks every tile inside the lantern radius as explored. Walls count as
// seen too, so the minimap inks the corridor shape, not just the floor.
export function rememberTilesInsideLanternLight(state, radiusTiles) {
  const px = state.player.x, py = state.player.y;
  const reach = Math.ceil(radiusTiles);
  let newlySeen = 0;
  for (let ty = Math.floor(py) - reach; ty <= Math.floor(py) + reach; ty++) {
    for (let tx = Math.floor(px) - reach; tx <= Math.floor(px) + reach; tx++) {
      if (tx < 0 || ty < 0 || tx >= state.maze.tiles || ty >= state.maze.tiles) continue;
      if (Math.hypot(tx + 0.5 - px, ty + 0.5 - py) > radiusTiles) continue;
      const index = tileIndex(state.maze, tx, ty);
      if (!state.exploredTiles.has(index)) { state.exploredTiles.add(index); newlySeen++; }
    }
  }
  return newlySeen;
}

export function exploredPercent(state) {
  let floorTiles = 0;
  for (let i = 0; i < state.maze.walls.length; i++) if (state.maze.walls[i] === 0) floorTiles++;
  let seenFloor = 0;
  for (const index of state.exploredTiles) if (state.maze.walls[index] === 0) seenFloor++;
  return floorTiles ? Math.round((seenFloor / floorTiles) * 100) : 0;
}

// Draws the side minimap from memory only: explored floor in warm parchment,
// explored walls as dark ink, chalk marks, shrines and motes once seen, the
// exit always glowing (the way out is marked and worth finding), and the
// player as a white dot with a lantern halo.
export function drawMinimapFromMemory(state, canvas) {
  const ctx = canvas.getContext("2d");
  const tiles = state.maze.tiles;
  const cell = canvas.width / tiles;
  ctx.fillStyle = "#0a0d24";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
    const index = tileIndex(state.maze, x, y);
    if (!state.exploredTiles.has(index)) continue;
    ctx.fillStyle = isWallTile(state.maze, x, y) ? "#232a5e" : "#e8cf9a";
    ctx.fillRect(x * cell, y * cell, Math.ceil(cell), Math.ceil(cell));
  }
  const dot = (x, y, color, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x + 0.5) * cell, (y + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const index of state.chalkMarks) {
    dot(index % tiles, Math.floor(index / tiles), "#ffffff", Math.max(1.6, cell * 0.16));
  }
  for (const shrine of state.maze.shrines) {
    if (state.exploredTiles.has(tileIndex(state.maze, shrine.x, shrine.y))) dot(shrine.x, shrine.y, "#38c8ff", Math.max(2.4, cell * 0.3));
  }
  for (const mote of state.maze.motes) {
    if (!mote.taken && state.exploredTiles.has(tileIndex(state.maze, mote.x, mote.y))) dot(mote.x, mote.y, "#ffb700", Math.max(2, cell * 0.24));
  }
  if (state.maze.key && !state.maze.key.taken
      && state.exploredTiles.has(tileIndex(state.maze, state.maze.key.x, state.maze.key.y))) {
    dot(state.maze.key.x, state.maze.key.y, "#ff8c1a", Math.max(2.6, cell * 0.32));
  }
  // Exit beacon: always marked, pulsing, impossible to lose.
  const pulse = 0.75 + 0.25 * Math.sin(state.elapsedSeconds * 4);
  ctx.fillStyle = "rgba(47,224,138,0.35)";
  ctx.beginPath();
  ctx.arc((state.maze.exit.x + 0.5) * cell, (state.maze.exit.y + 0.5) * cell, cell * 1.5 * pulse, 0, Math.PI * 2);
  ctx.fill();
  dot(state.maze.exit.x, state.maze.exit.y, "#2fe08a", Math.max(3, cell * 0.42));
  // Player with halo.
  ctx.fillStyle = "rgba(255,215,94,0.4)";
  ctx.beginPath();
  ctx.arc(state.player.x * cell, state.player.y * cell, cell * 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(state.player.x * cell, state.player.y * cell, Math.max(2.6, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#7a4d00";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
