// player-movement.js — smooth keyboard walking with wall sliding, mouse
// click-to-walk pathfinding, and the three route-changing tools: break a
// wall, chalk a mark, flare the lantern.

import { isWallTile, tileIndex, measureFloorDistances, rebuildPathTiles } from "./maze-generator.js";

export const PLAYER_SPEED_TILES_PER_SECOND = 4.6;
const PLAYER_RADIUS = 0.32;

export function tileBlocksPlayer(state, x, y) {
  if (isWallTile(state.maze, x, y)) return true;
  const gate = state.maze.gate;
  return Boolean(gate && !gate.open && gate.x === x && gate.y === y);
}

function circleHitsBlockedTile(state, cx, cy) {
  const minX = Math.floor(cx - PLAYER_RADIUS), maxX = Math.floor(cx + PLAYER_RADIUS);
  const minY = Math.floor(cy - PLAYER_RADIUS), maxY = Math.floor(cy + PLAYER_RADIUS);
  for (let ty = minY; ty <= maxY; ty++) for (let tx = minX; tx <= maxX; tx++) {
    if (!tileBlocksPlayer(state, tx, ty)) continue;
    const nearestX = Math.max(tx, Math.min(cx, tx + 1));
    const nearestY = Math.max(ty, Math.min(cy, ty + 1));
    if ((cx - nearestX) ** 2 + (cy - nearestY) ** 2 < PLAYER_RADIUS ** 2) return true;
  }
  return false;
}

// Moves the player one frame. Keyboard direction wins; otherwise the player
// follows the mouse-click path tile by tile. Returns what happened this
// frame so the loop can play step ticks and wall bumps.
export function movePlayerOneFrame(state, keysDown, deltaSeconds) {
  const events = { steppedOntoNewTile: false, bumpedWall: false };
  let dirX = (keysDown.right ? 1 : 0) - (keysDown.left ? 1 : 0);
  let dirY = (keysDown.down ? 1 : 0) - (keysDown.up ? 1 : 0);
  if (dirX !== 0 || dirY !== 0) {
    state.clickPath = [];
    const length = Math.hypot(dirX, dirY);
    dirX /= length; dirY /= length;
    state.facing = Math.abs(dirX) > Math.abs(dirY)
      ? { x: Math.sign(dirX), y: 0 } : { x: 0, y: Math.sign(dirY) };
  } else if (state.clickPath.length) {
    const target = state.clickPath[0];
    const dx = target.x + 0.5 - state.player.x;
    const dy = target.y + 0.5 - state.player.y;
    if (Math.hypot(dx, dy) < 0.09) { state.clickPath.shift(); return events; }
    const length = Math.hypot(dx, dy);
    dirX = dx / length; dirY = dy / length;
    state.facing = Math.abs(dirX) > Math.abs(dirY)
      ? { x: Math.sign(dirX), y: 0 } : { x: 0, y: Math.sign(dirY) };
  } else {
    return events;
  }

  const step = PLAYER_SPEED_TILES_PER_SECOND * deltaSeconds;
  const beforeTile = tileIndex(state.maze, Math.floor(state.player.x), Math.floor(state.player.y));
  const tryX = state.player.x + dirX * step;
  const tryY = state.player.y + dirY * step;
  let moved = false;
  if (!circleHitsBlockedTile(state, tryX, state.player.y)) { state.player.x = tryX; moved = true; }
  if (!circleHitsBlockedTile(state, state.player.x, tryY)) { state.player.y = tryY; moved = true; }
  if (!moved) events.bumpedWall = true;
  const afterTile = tileIndex(state.maze, Math.floor(state.player.x), Math.floor(state.player.y));
  if (afterTile !== beforeTile) {
    events.steppedOntoNewTile = true;
    state.steps += 1;
    state.totalSteps += 1;
  }
  return events;
}

// Mouse play: clicking a corridor tile walks the shortest open route there
// (the locked gate counts as a wall until the brass key opens it).
export function planClickPathToTile(state, targetX, targetY) {
  if (tileBlocksPlayer(state, targetX, targetY)) return false;
  const blocked = new Set();
  const gate = state.maze.gate;
  if (gate && !gate.open) blocked.add(tileIndex(state.maze, gate.x, gate.y));
  const { dist, parent } = measureFloorDistances(
    state.maze, Math.floor(state.player.x), Math.floor(state.player.y), blocked);
  let targetIndex = tileIndex(state.maze, targetX, targetY);
  if (dist[targetIndex] < 0) {
    // Target sits behind the locked gate: walk to the reachable tile
    // nearest it instead, so a click always answers with movement.
    let bestScore = Infinity;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] < 0) continue;
      const score = Math.abs((i % state.maze.tiles) - targetX)
        + Math.abs(Math.floor(i / state.maze.tiles) - targetY);
      if (score < bestScore) { bestScore = score; targetIndex = i; }
    }
    if (bestScore === Infinity) return false;
  }
  state.clickPath = rebuildPathTiles(state.maze, parent, targetIndex).slice(1);
  return true;
}

// TOOL 1 — break the wall tile the player faces, opening a shortcut that
// did not exist. Outer border walls never break.
export function breakWallPlayerFaces(state) {
  if (state.breakCharges <= 0) return null;
  const tx = Math.floor(state.player.x) + state.facing.x;
  const ty = Math.floor(state.player.y) + state.facing.y;
  if (tx <= 0 || ty <= 0 || tx >= state.maze.tiles - 1 || ty >= state.maze.tiles - 1) return null;
  if (!isWallTile(state.maze, tx, ty)) return null;
  state.maze.walls[tileIndex(state.maze, tx, ty)] = 0;
  state.brokenWalls.add(tileIndex(state.maze, tx, ty));
  state.breakCharges -= 1;
  return { x: tx, y: ty };
}

// TOOL 2 — chalk an X on the floor tile under the player: a route memory
// the player lays down themselves, visible on the maze and the map.
export function dropChalkMarkUnderPlayer(state) {
  if (state.chalkMarksLeft <= 0) return false;
  const index = tileIndex(state.maze, Math.floor(state.player.x), Math.floor(state.player.y));
  if (state.chalkMarks.has(index)) return false;
  state.chalkMarks.add(index);
  state.chalkMarksLeft -= 1;
  return true;
}

// TOOL 3 — flare the lantern: the explored map blooms outward and every
// wisp freezes where it floats for 3 seconds.
export function flareLanternToRevealAndFreeze(state) {
  if (state.flareCharges <= 0) return false;
  state.flareCharges -= 1;
  state.flareUntil = state.elapsedSeconds + 3;
  return true;
}
