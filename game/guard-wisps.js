// guard-wisps.js — magenta wisp thieves drift the corridors. One that
// smells carried light hunts the player tile by tile; a touch steals every
// unbanked light (risk-bank.js charges the price).

import { isWallTile, tileIndex, measureFloorDistances, rebuildPathTiles } from "./maze-generator.js";

const WISP_SPEED_TILES_PER_SECOND = 2.35; // slower than the player: escapable, not ignorable
const WISP_SMELL_RADIUS_TILES = 7;

export function spawnWispsFarFromStart(state, count, random) {
  const { dist } = measureFloorDistances(state.maze, 1, 1);
  const farTiles = [];
  for (let i = 0; i < dist.length; i++) if (dist[i] > state.maze.tiles) farTiles.push(i);
  const wisps = [];
  for (let n = 0; n < count && farTiles.length; n++) {
    const pick = farTiles.splice(Math.floor(random() * farTiles.length), 1)[0];
    wisps.push({
      x: (pick % state.maze.tiles) + 0.5,
      y: Math.floor(pick / state.maze.tiles) + 0.5,
      path: [], replanAt: 0, bobPhase: random() * Math.PI * 2,
    });
  }
  return wisps;
}

function planWispPath(state, wisp, targetX, targetY) {
  const blocked = new Set();
  const gate = state.maze.gate;
  if (gate && !gate.open) blocked.add(tileIndex(state.maze, gate.x, gate.y));
  const { dist, parent } = measureFloorDistances(
    state.maze, Math.floor(wisp.x), Math.floor(wisp.y), blocked);
  const targetIndex = tileIndex(state.maze, targetX, targetY);
  if (dist[targetIndex] < 0) { wisp.path = []; return; }
  wisp.path = rebuildPathTiles(state.maze, parent, targetIndex).slice(1);
}

// One frame of wisp movement. Wisps hunt only while the player carries
// light — an empty-handed player is beneath their notice, which is exactly
// what makes banking a real relief and pushing deeper a real risk.
export function moveWispsOneFrame(state, deltaSeconds, random) {
  const frozen = state.elapsedSeconds < state.flareUntil;
  for (const wisp of state.wisps) {
    if (frozen) continue;
    if (state.elapsedSeconds >= wisp.replanAt) {
      wisp.replanAt = state.elapsedSeconds + 0.45;
      const playerTileX = Math.floor(state.player.x), playerTileY = Math.floor(state.player.y);
      const smellDistance = Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y);
      if (state.carrying > 0 && smellDistance < WISP_SMELL_RADIUS_TILES) {
        planWispPath(state, wisp, playerTileX, playerTileY);
      } else if (!wisp.path.length) {
        // Idle drift: pick a random open neighbouring corridor and wander.
        const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([dx, dy]) => ({ x: Math.floor(wisp.x) + dx, y: Math.floor(wisp.y) + dy }))
          .filter((t) => !isWallTile(state.maze, t.x, t.y));
        if (options.length) {
          const pick = options[Math.floor(random() * options.length)];
          wisp.path = [pick];
        }
      }
    }
    if (!wisp.path.length) continue;
    const target = wisp.path[0];
    const dx = target.x + 0.5 - wisp.x, dy = target.y + 0.5 - wisp.y;
    const distance = Math.hypot(dx, dy);
    const step = WISP_SPEED_TILES_PER_SECOND * deltaSeconds;
    if (distance < Math.max(0.06, step)) { wisp.x = target.x + 0.5; wisp.y = target.y + 0.5; wisp.path.shift(); }
    else { wisp.x += (dx / distance) * step; wisp.y += (dy / distance) * step; }
  }
}

export function wispTouchingPlayer(state) {
  if (state.elapsedSeconds < state.flareUntil) return null;
  if (state.elapsedSeconds < state.wispGraceUntil) return null;
  for (const wisp of state.wisps) {
    if (Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y) < 0.55) return wisp;
  }
  return null;
}

// After a theft the wisp gloats off to a far corner and cannot touch the
// player again for 2.5 seconds, so one mistake never chains into two.
export function banishWispToFarCorner(state, wisp, random) {
  const { dist } = measureFloorDistances(state.maze, Math.floor(state.player.x), Math.floor(state.player.y));
  const farTiles = [];
  for (let i = 0; i < dist.length; i++) if (dist[i] > state.maze.tiles * 0.8) farTiles.push(i);
  if (farTiles.length) {
    const pick = farTiles[Math.floor(random() * farTiles.length)];
    wisp.x = (pick % state.maze.tiles) + 0.5;
    wisp.y = Math.floor(pick / state.maze.tiles) + 0.5;
  }
  wisp.path = [];
  state.wispGraceUntil = state.elapsedSeconds + 2.5;
}
