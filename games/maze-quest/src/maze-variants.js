import { mulberry32 } from './utils.js';

/**
 * Maze Variants Module
 * Provides different maze generation algorithms for teacher selection.
 * All variants return the same grid structure: { w, h, cells }
 */

// ===== Classic DFS Maze (original) =====
export function generateClassicMaze({ w, h, seed = 1, extraOpenings = 0 }) {
  const rand = mulberry32(seed);
  const cells = Array.from({ length: h }, () => Array.from({ length: w }, () => ({ n: true, e: true, s: true, w: true, v: false })));

  function neighbors(cx, cy) {
    const out = [];
    if (cy > 0 && !cells[cy - 1][cx].v) out.push({ x: cx, y: cy - 1, dir: 'n' });
    if (cx < w - 1 && !cells[cy][cx + 1].v) out.push({ x: cx + 1, y: cy, dir: 'e' });
    if (cy < h - 1 && !cells[cy + 1][cx].v) out.push({ x: cx, y: cy + 1, dir: 's' });
    if (cx > 0 && !cells[cy][cx - 1].v) out.push({ x: cx - 1, y: cy, dir: 'w' });
    return out;
  }

  function knock(cx, cy, nx, ny, dir) {
    const a = cells[cy][cx];
    const b = cells[ny][nx];
    if (dir === 'n') { a.n = false; b.s = false; }
    if (dir === 'e') { a.e = false; b.w = false; }
    if (dir === 's') { a.s = false; b.n = false; }
    if (dir === 'w') { a.w = false; b.e = false; }
  }

  const stack = [{ x: 0, y: 0 }];
  cells[0][0].v = true;

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const ns = neighbors(cur.x, cur.y);
    if (!ns.length) {
      stack.pop();
      continue;
    }
    const pick = ns[Math.floor(rand() * ns.length)];
    knock(cur.x, cur.y, pick.x, pick.y, pick.dir);
    cells[pick.y][pick.x].v = true;
    stack.push({ x: pick.x, y: pick.y });
  }

  // Add loops
  const extra = Math.max(0, Math.floor(Number(extraOpenings) || 0));
  if (extra > 0) {
    const dirs = [
      { dir: 'n', dx: 0, dy: -1 },
      { dir: 'e', dx: 1, dy: 0 },
      { dir: 's', dx: 0, dy: 1 },
      { dir: 'w', dx: -1, dy: 0 }
    ];

    let opened = 0;
    let guard = 0;
    while (opened < extra && guard < extra * 40) {
      guard++;
      const cx = Math.floor(rand() * w);
      const cy = Math.floor(rand() * h);
      const pick = dirs[Math.floor(rand() * dirs.length)];
      const nx = cx + pick.dx;
      const ny = cy + pick.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;

      const a = cells[cy][cx];
      if (pick.dir === 'n' && !a.n) continue;
      if (pick.dir === 'e' && !a.e) continue;
      if (pick.dir === 's' && !a.s) continue;
      if (pick.dir === 'w' && !a.w) continue;

      knock(cx, cy, nx, ny, pick.dir);
      opened++;
    }
  }

  return { w, h, cells };
}

// ===== Room-Based Maze (easier, ~10 rooms, wide corridors) =====
export function generateRoomsMaze({ w, h, seed = 1 }) {
  const rand = mulberry32(seed);
  const cells = Array.from({ length: h }, () => Array.from({ length: w }, () => ({ n: true, e: true, s: true, w: true, v: false, roomId: -1 })));

  // Generate 8-12 rooms of varying sizes (2x2 to 5x5)
  const roomCount = 8 + Math.floor(rand() * 5); // 8-12 rooms
  const rooms = [];
  const occupied = new Set();

  function canPlaceRoom(rx, ry, rw, rh) {
    if (rx < 0 || ry < 0 || rx + rw > w || ry + rh > h) return false;
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        if (occupied.has(`${x},${y}`)) return false;
      }
    }
    return true;
  }

  function placeRoom(rx, ry, rw, rh, roomId) {
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        occupied.add(`${x},${y}`);
        cells[y][x].roomId = roomId;
        cells[y][x].v = true;
        // Open all interior walls
        if (y > ry) cells[y][x].n = false;
        if (x < rx + rw - 1) cells[y][x].e = false;
        if (y < ry + rh - 1) cells[y][x].s = false;
        if (x > rx) cells[y][x].w = false;
      }
    }
    rooms.push({ x: rx, y: ry, w: rw, h: rh, id: roomId });
  }

  // Place rooms with random sizes and positions
  for (let i = 0; i < roomCount; i++) {
    const rw = 2 + Math.floor(rand() * 4); // 2-5
    const rh = 2 + Math.floor(rand() * 4); // 2-5
    
    let placed = false;
    for (let attempt = 0; attempt < 150; attempt++) {
      const rx = Math.floor(rand() * (w - rw));
      const ry = Math.floor(rand() * (h - rh));
      
      if (canPlaceRoom(rx, ry, rw, rh)) {
        placeRoom(rx, ry, rw, rh, i);
        placed = true;
        break;
      }
    }
    
    if (!placed && rooms.length > 0) break; // Can't fit more rooms
  }

  // Connect rooms with corridors (wide passages, offset doors)
  function findRoomEdgeCells(room) {
    const edges = { n: [], e: [], s: [], w: [] };
    for (let x = room.x; x < room.x + room.w; x++) {
      if (room.y > 0) edges.n.push({ x, y: room.y });
      if (room.y + room.h < h) edges.s.push({ x, y: room.y + room.h - 1 });
    }
    for (let y = room.y; y < room.y + room.h; y++) {
      if (room.x > 0) edges.w.push({ x: room.x, y });
      if (room.x + room.w < w) edges.e.push({ x: room.x + room.w - 1, y });
    }
    return edges;
  }

  function knockWall(cx, cy, dir) {
    if (cy < 0 || cy >= h || cx < 0 || cx >= w) return;
    const cell = cells[cy][cx];
    const dirs = { n: { dx: 0, dy: -1 }, e: { dx: 1, dy: 0 }, s: { dx: 0, dy: 1 }, w: { dx: -1, dy: 0 } };
    const d = dirs[dir];
    if (!d) return;
    const nx = cx + d.dx;
    const ny = cy + d.dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
    
    if (dir === 'n') { cell.n = false; cells[ny][nx].s = false; }
    if (dir === 'e') { cell.e = false; cells[ny][nx].w = false; }
    if (dir === 's') { cell.s = false; cells[ny][nx].n = false; }
    if (dir === 'w') { cell.w = false; cells[ny][nx].e = false; }
    
    cells[ny][nx].v = true;
  }

  function connectRooms(roomA, roomB) {
    // Pick offset door positions from each room
    const edgesA = findRoomEdgeCells(roomA);
    const edgesB = findRoomEdgeCells(roomB);
    
    // Try to find closest edges between rooms
    const allEdgesA = [...edgesA.n, ...edgesA.e, ...edgesA.s, ...edgesA.w];
    const allEdgesB = [...edgesB.n, ...edgesB.e, ...edgesB.s, ...edgesB.w];
    
    if (!allEdgesA.length || !allEdgesB.length) return;
    
    const startCell = allEdgesA[Math.floor(rand() * allEdgesA.length)];
    const endCell = allEdgesB[Math.floor(rand() * allEdgesB.length)];
    
    // Carve wide corridor (2-3 cells wide)
    let cx = startCell.x;
    let cy = startCell.y;
    const corridorWidth = 1 + Math.floor(rand() * 2); // 1-2 extra parallel paths
    
    // Simple L-shaped corridor
    const dx = endCell.x - cx;
    const dy = endCell.y - cy;
    
    // Horizontal first
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    while (cx !== endCell.x) {
      for (let offset = 0; offset <= corridorWidth; offset++) {
        const ty = cy + offset;
        if (ty >= 0 && ty < h) {
          cells[ty][cx].v = true;
          if (stepX > 0 && cx < w - 1) knockWall(cx, ty, 'e');
          if (stepX < 0 && cx > 0) knockWall(cx, ty, 'w');
        }
      }
      cx += stepX;
    }
    
    // Then vertical
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    while (cy !== endCell.y) {
      for (let offset = 0; offset <= corridorWidth; offset++) {
        const tx = cx + offset;
        if (tx >= 0 && tx < w) {
          cells[cy][tx].v = true;
          if (stepY > 0 && cy < h - 1) knockWall(tx, cy, 's');
          if (stepY < 0 && cy > 0) knockWall(tx, cy, 'n');
        }
      }
      cy += stepY;
    }
  }

  // Connect all rooms in sequence + some random connections for loops
  for (let i = 1; i < rooms.length; i++) {
    connectRooms(rooms[i - 1], rooms[i]);
  }
  
  // Add extra connections for loops
  const extraConnections = Math.min(3, Math.floor(rooms.length / 3));
  for (let i = 0; i < extraConnections; i++) {
    const a = rooms[Math.floor(rand() * rooms.length)];
    const b = rooms[Math.floor(rand() * rooms.length)];
    if (a !== b) connectRooms(a, b);
  }

  // Fill any unreachable cells with corridors
  const visited = new Set();
  const queue = [{ x: 0, y: 0 }];
  visited.add('0,0');
  
  while (queue.length) {
    const { x, y } = queue.shift();
    const dirs = [
      { dx: 0, dy: -1, dir: 'n' },
      { dx: 1, dy: 0, dir: 'e' },
      { dx: 0, dy: 1, dir: 's' },
      { dx: -1, dy: 0, dir: 'w' }
    ];
    
    for (const d of dirs) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const k = `${nx},${ny}`;
      if (visited.has(k)) continue;
      
      const cell = cells[y][x];
      if (d.dir === 'n' && !cell.n) { visited.add(k); queue.push({ x: nx, y: ny }); }
      if (d.dir === 'e' && !cell.e) { visited.add(k); queue.push({ x: nx, y: ny }); }
      if (d.dir === 's' && !cell.s) { visited.add(k); queue.push({ x: nx, y: ny }); }
      if (d.dir === 'w' && !cell.w) { visited.add(k); queue.push({ x: nx, y: ny }); }
    }
  }

  return { w, h, cells, rooms };
}

// ===== Garden Rooms Maze (rooms + themed obstacles/stream) =====
function makeBlockedGrid(w, h) {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => false));
}

function pick(arr, rand) {
  if (!Array.isArray(arr) || !arr.length) return null;
  return arr[Math.floor(rand() * arr.length)];
}

function decorateGarden(maze, seed = 1) {
  const rand = mulberry32((Number(seed) || 1) ^ 0xA71D0F3);
  const w = maze.w;
  const h = maze.h;
  const blocked = makeBlockedGrid(w, h);
  const obstacles = [];

  // Helper: mark obstacle cell
  function mark(x, y, kind, emoji) {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    if ((x === 0 && y === 0) || (x === w - 1 && y === h - 1)) return;
    if (blocked[y][x]) return;
    blocked[y][x] = true;
    obstacles.push({ x, y, kind: String(kind || 'obstacle'), emoji: String(emoji || '🪨') });
  }

  const roomCells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = maze.cells[y][x];
      if (c && Number(c.roomId) >= 0) roomCells.push({ x, y, roomId: c.roomId });
    }
  }

  // Stream: keep it inside a random room to avoid breaking corridors.
  if (Array.isArray(maze.rooms) && maze.rooms.length) {
    const room = pick(maze.rooms, rand);
    if (room) {
      const minX = room.x;
      const maxX = room.x + room.w - 1;
      const minY = room.y;
      const maxY = room.y + room.h - 1;

      let x = minX;
      let y = minY + Math.floor(rand() * Math.max(1, room.h));
      const steps = Math.max(2, maxX - minX + 1);
      for (let i = 0; i < steps; i++) {
        // Make the stream 1-2 cells thick
        mark(x, y, 'water', '🌊');
        if (rand() < 0.35) mark(x, Math.min(maxY, y + 1), 'water', '🌊');

        x++;
        if (x > maxX) break;
        // Wiggle
        const r = rand();
        if (r < 0.33) y = Math.max(minY, y - 1);
        else if (r < 0.66) y = Math.min(maxY, y + 1);
      }
    }
  }

  // Obstacles: only in rooms so paths/corridors remain playable.
  const candidates = roomCells.filter((p) => {
    if ((p.x === 0 && p.y === 0) || (p.x === w - 1 && p.y === h - 1)) return false;
    return true;
  });

  const roomCount = Array.isArray(maze.rooms) ? maze.rooms.length : 0;
  const density = 0.05 + clamp01(roomCount / 14) * 0.02; // ~5-7%
  const target = Math.floor(candidates.length * density);
  const maxObstacles = Math.min(target, Math.floor(w * h * 0.08));

  let guard = 0;
  let placed = 0;
  while (placed < maxObstacles && guard < maxObstacles * 40) {
    guard++;
    const p = pick(candidates, rand);
    if (!p) break;
    if (blocked[p.y][p.x]) continue;

    // Avoid room edges a bit (looks nicer)
    const c = maze.cells[p.y][p.x];
    if (c && (c.n || c.e || c.s || c.w) && rand() < 0.25) continue;

    const r = rand();
    if (r < 0.45) mark(p.x, p.y, 'tree', '🌳');
    else if (r < 0.75) mark(p.x, p.y, 'rock', '🪨');
    else mark(p.x, p.y, 'animal', pick(['🐿️', '🐇', '🐸', '🦊'], rand));
    placed++;
  }

  maze.theme = 'garden';
  maze.blocked = blocked;
  maze.obstacles = obstacles;

  // Garden mode: make space feel continuous (no cell maze walls).
  // Keep only the outer boundary walls so players cannot leave the map.
  try {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cell = maze.cells[y][x];
        if (!cell) continue;
        // open internal walls
        if (y > 0) {
          cell.n = false;
          const up = maze.cells[y - 1][x];
          if (up) up.s = false;
        }
        if (x > 0) {
          cell.w = false;
          const left = maze.cells[y][x - 1];
          if (left) left.e = false;
        }
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cell = maze.cells[y][x];
        if (!cell) continue;
        if (y === 0) cell.n = true;
        if (y === h - 1) cell.s = true;
        if (x === 0) cell.w = true;
        if (x === w - 1) cell.e = true;
      }
    }
  } catch (_) {}

  return maze;
}

function clamp01(v) {
  const n = Number(v) || 0;
  return Math.max(0, Math.min(1, n));
}

export function generateGardenMaze({ w, h, seed = 1 }) {
  const base = generateRoomsMaze({ w, h, seed });
  return decorateGarden(base, seed);
}

// ===== Circular Maze (radial rooms) =====
export function generateCircularMaze({ w, h, seed = 1 }) {
  const rand = mulberry32(seed);
  const cells = Array.from({ length: h }, () => Array.from({ length: w }, () => ({ n: true, e: true, s: true, w: true, v: false })));

  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const maxRadius = Math.min(cx, cy) - 1;

  // Create concentric rings
  for (let r = 0; r <= maxRadius; r++) {
    for (let angle = 0; angle < 360; angle += 15) {
      const rad = (angle * Math.PI) / 180;
      const x = Math.round(cx + r * Math.cos(rad));
      const y = Math.round(cy + r * Math.sin(rad));
      
      if (x >= 0 && x < w && y >= 0 && y < h) {
        cells[y][x].v = true;
        
        // Connect to center
        if (r > 0) {
          const px = Math.round(cx + (r - 1) * Math.cos(rad));
          const py = Math.round(cy + (r - 1) * Math.sin(rad));
          
          if (px >= 0 && px < w && py >= 0 && py < h) {
            if (x === px && y < py && cells[y][x].s) { cells[y][x].s = false; cells[py][px].n = false; }
            if (x === px && y > py && cells[y][x].n) { cells[y][x].n = false; cells[py][px].s = false; }
            if (y === py && x < px && cells[y][x].e) { cells[y][x].e = false; cells[py][px].w = false; }
            if (y === py && x > px && cells[y][x].w) { cells[y][x].w = false; cells[py][px].e = false; }
          }
        }
      }
    }
  }

  // Add random radial spokes
  for (let i = 0; i < 6; i++) {
    const angle = rand() * 360;
    const rad = (angle * Math.PI) / 180;
    for (let r = 0; r <= maxRadius; r++) {
      const x = Math.round(cx + r * Math.cos(rad));
      const y = Math.round(cy + r * Math.sin(rad));
      if (x >= 0 && x < w && y >= 0 && y < h) {
        cells[y][x].v = true;
      }
    }
  }

  return { w, h, cells };
}

// ===== Master Generator Selector =====
export function generateMaze({ w, h, seed = 1, variant = 'rooms', extraOpenings = 0 }) {
  const v = String(variant || 'rooms').toLowerCase().trim();

  if (v === 'garden' || v === 'vuon' || v === 'khuvuon') {
    return generateGardenMaze({ w, h, seed });
  }
  
  if (v === 'classic' || v === 'dfs') {
    return generateClassicMaze({ w, h, seed, extraOpenings });
  }
  
  if (v === 'circular' || v === 'radial') {
    return generateCircularMaze({ w, h, seed });
  }
  
  // Default: rooms (easiest)
  return generateRoomsMaze({ w, h, seed });
}

// Export named variants for UI
export const MAZE_VARIANTS = [
  { id: 'garden', name: 'Khu vườn (Phòng + Vật cản)', description: 'Cỏ • đường đất • cây/đá/thú • suối' },
  { id: 'rooms', name: 'Phòng & Hành lang (Dễ)', description: '~10 phòng, lối đi rộng, thông nhau' },
  { id: 'classic', name: 'Mê cung truyền thống', description: 'Nhiều ngõ hẹp, khó hơn' },
  { id: 'circular', name: 'Mê cung tròn', description: 'Các vòng tròn đồng tâm' }
];
