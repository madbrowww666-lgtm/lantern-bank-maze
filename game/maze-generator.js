// maze-generator.js — carves one tile maze per level and places the exit door,
// light motes in dead ends, bank shrines, the brass key and its iron gate.

// Small seeded random source so a shared ?seed= link rebuilds the same mazes.
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// The 8 mazes get harder for stated reasons: more tiles, a shorter lantern
// radius, more wisp thieves, and from maze 4 a locked gate on the exit route.
export const LEVEL_TABLE = [
  { tiles: 15, lanternRadius: 5.2, wisps: 0, motes: 6,  shrines: 2, breaks: 2, flares: 2, gate: false, parSeconds: 75 },
  { tiles: 17, lanternRadius: 4.8, wisps: 0, motes: 8,  shrines: 2, breaks: 2, flares: 2, gate: false, parSeconds: 95 },
  { tiles: 19, lanternRadius: 4.4, wisps: 1, motes: 10, shrines: 3, breaks: 3, flares: 2, gate: false, parSeconds: 120 },
  { tiles: 21, lanternRadius: 4.1, wisps: 1, motes: 11, shrines: 3, breaks: 3, flares: 3, gate: true,  parSeconds: 150 },
  { tiles: 23, lanternRadius: 3.8, wisps: 2, motes: 13, shrines: 3, breaks: 3, flares: 3, gate: true,  parSeconds: 180 },
  { tiles: 25, lanternRadius: 3.5, wisps: 2, motes: 15, shrines: 4, breaks: 4, flares: 3, gate: true,  parSeconds: 215 },
  { tiles: 27, lanternRadius: 3.2, wisps: 3, motes: 17, shrines: 4, breaks: 4, flares: 4, gate: true,  parSeconds: 255 },
  { tiles: 29, lanternRadius: 3.0, wisps: 3, motes: 20, shrines: 4, breaks: 5, flares: 4, gate: true,  parSeconds: 300 },
];

export function tileIndex(maze, x, y) { return y * maze.tiles + x; }
export function isWallTile(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.tiles || y >= maze.tiles) return true;
  return maze.walls[tileIndex(maze, x, y)] === 1;
}

// Recursive-backtracker carve on the odd tile lattice, then knock out a few
// extra walls so the maze has loops: a wrong turn can circle back at a cost
// in steps instead of always forcing a full retreat.
export function carveMazeTiles(tiles, random) {
  const walls = new Uint8Array(tiles * tiles).fill(1);
  const at = (x, y) => y * tiles + x;
  const stack = [[1, 1]];
  walls[at(1, 1)] = 0;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = dirs.filter(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx > 0 && ny > 0 && nx < tiles - 1 && ny < tiles - 1 && walls[at(nx, ny)] === 1;
    });
    if (!options.length) { stack.pop(); continue; }
    const [dx, dy] = options[Math.floor(random() * options.length)];
    walls[at(x + dx / 2, y + dy / 2)] = 0;
    walls[at(x + dx, y + dy)] = 0;
    stack.push([x + dx, y + dy]);
  }
  const loopsToKnock = Math.floor(tiles / 3);
  for (let i = 0; i < loopsToKnock; i++) {
    const x = 1 + Math.floor(random() * (tiles - 2));
    const y = 1 + Math.floor(random() * (tiles - 2));
    if (walls[at(x, y)] === 1 && ((x % 2 === 0) !== (y % 2 === 0))) walls[at(x, y)] = 0;
  }
  return walls;
}

// Breadth-first distances over floor tiles; blockedTiles (the locked gate)
// count as walls. Returns distance and parent maps for path rebuilding.
export function measureFloorDistances(maze, startX, startY, blockedTiles = new Set()) {
  const dist = new Int32Array(maze.tiles * maze.tiles).fill(-1);
  const parent = new Int32Array(maze.tiles * maze.tiles).fill(-1);
  const queue = [tileIndex(maze, startX, startY)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.tiles, cy = Math.floor(cur / maze.tiles);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (isWallTile(maze, nx, ny)) continue;
      const ni = tileIndex(maze, nx, ny);
      if (dist[ni] !== -1 || blockedTiles.has(ni)) continue;
      dist[ni] = dist[cur] + 1;
      parent[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, parent };
}

export function rebuildPathTiles(maze, parent, targetIndex) {
  const path = [];
  for (let cur = targetIndex; cur !== -1; cur = parent[cur]) {
    path.push({ x: cur % maze.tiles, y: Math.floor(cur / maze.tiles) });
  }
  return path.reverse();
}

function listDeadEndTiles(maze) {
  const ends = [];
  for (let y = 1; y < maze.tiles - 1; y++) for (let x = 1; x < maze.tiles - 1; x++) {
    if (isWallTile(maze, x, y)) continue;
    let wallNeighbours = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isWallTile(maze, x + dx, y + dy)) wallNeighbours++;
    if (wallNeighbours === 3) ends.push({ x, y });
  }
  return ends;
}

function shuffleInPlace(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Builds the full level: start top-left, exit at the farthest floor tile,
// motes in dead ends (the wrong turns pay), shrines spread along the route,
// and — on gate levels — an iron gate across the exit route with its brass
// key hidden in a dead end reachable before the gate.
export function buildLevelMaze(levelNumber, seed) {
  const spec = LEVEL_TABLE[levelNumber - 1];
  const random = makeSeededRandom(seed * 7919 + levelNumber * 104729);
  const maze = { tiles: spec.tiles, walls: carveMazeTiles(spec.tiles, random), spec };
  maze.start = { x: 1, y: 1 };

  const fromStart = measureFloorDistances(maze, 1, 1);
  let exitIndex = tileIndex(maze, 1, 1);
  for (let i = 0; i < fromStart.dist.length; i++) if (fromStart.dist[i] > fromStart.dist[exitIndex]) exitIndex = i;
  maze.exit = { x: exitIndex % maze.tiles, y: Math.floor(exitIndex / maze.tiles) };
  maze.solutionPath = rebuildPathTiles(maze, fromStart.parent, exitIndex);
  maze.solutionSteps = fromStart.dist[exitIndex];

  const deadEnds = shuffleInPlace(listDeadEndTiles(maze), random)
    .filter((t) => !(t.x === 1 && t.y === 1) && !(t.x === maze.exit.x && t.y === maze.exit.y));
  const taken = new Set([tileIndex(maze, 1, 1), exitIndex]);
  const claim = (t) => { taken.add(tileIndex(maze, t.x, t.y)); return t; };

  maze.gate = null; maze.key = null;
  if (spec.gate) {
    const gateSpot = maze.solutionPath[Math.floor(maze.solutionPath.length * 0.62)];
    maze.gate = { x: gateSpot.x, y: gateSpot.y, open: false };
    taken.add(tileIndex(maze, gateSpot.x, gateSpot.y));
    const reachableBeforeGate = measureFloorDistances(maze, 1, 1, new Set([tileIndex(maze, gateSpot.x, gateSpot.y)]));
    const keySpot = deadEnds.find((t) => !taken.has(tileIndex(maze, t.x, t.y))
      && reachableBeforeGate.dist[tileIndex(maze, t.x, t.y)] > 6);
    if (keySpot) maze.key = claim({ x: keySpot.x, y: keySpot.y, taken: false });
    else maze.gate = null; // never ship an unsolvable gate
  }

  maze.motes = [];
  for (const end of deadEnds) {
    if (maze.motes.length >= spec.motes) break;
    if (!taken.has(tileIndex(maze, end.x, end.y))) maze.motes.push(claim({ x: end.x, y: end.y, taken: false }));
  }
  // Top up with far floor tiles if the maze grew fewer dead ends than motes.
  if (maze.motes.length < spec.motes) {
    const far = [];
    for (let i = 0; i < fromStart.dist.length; i++) if (fromStart.dist[i] > 8 && !taken.has(i)) far.push(i);
    shuffleInPlace(far, random);
    for (const i of far) {
      if (maze.motes.length >= spec.motes) break;
      maze.motes.push(claim({ x: i % maze.tiles, y: Math.floor(i / maze.tiles), taken: false }));
    }
  }

  maze.shrines = [{ x: 1, y: 1 }];
  for (let s = 1; s < spec.shrines; s++) {
    const spot = maze.solutionPath[Math.floor((maze.solutionPath.length * s) / spec.shrines)];
    if (spot && !taken.has(tileIndex(maze, spot.x, spot.y))) maze.shrines.push(claim({ x: spot.x, y: spot.y }));
  }
  return maze;
}
