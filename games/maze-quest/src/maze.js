// Re-export the new modular maze generator
export { generateMaze, MAZE_VARIANTS } from './maze-variants.js';

export function cellHasWall(cell, dir) {
  if (!cell) return true;
  if (dir === 'n') return !!cell.n;
  if (dir === 'e') return !!cell.e;
  if (dir === 's') return !!cell.s;
  if (dir === 'w') return !!cell.w;
  return true;
}

export function bfsPath(maze, from, to) {
  const W = maze.w;
  const H = maze.h;
  const isBlocked = (x, y) => {
    const b = maze && maze.blocked;
    return !!(b && b[y] && b[y][x]);
  };

  if (isBlocked(from.x, from.y) || isBlocked(to.x, to.y)) return [];
  const key = (x, y) => `${x},${y}`;
  const q = [{ x: from.x, y: from.y }];
  const prev = new Map();
  prev.set(key(from.x, from.y), null);

  while (q.length) {
    const cur = q.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    const cell = maze.cells[cur.y][cur.x];

    const moves = [
      { dir: 'n', dx: 0, dy: -1 },
      { dir: 'e', dx: 1, dy: 0 },
      { dir: 's', dx: 0, dy: 1 },
      { dir: 'w', dx: -1, dy: 0 }
    ];

    for (const m of moves) {
      if (cellHasWall(cell, m.dir)) continue;
      const nx = cur.x + m.dx;
      const ny = cur.y + m.dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (isBlocked(nx, ny)) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, { x: cur.x, y: cur.y });
      q.push({ x: nx, y: ny });
    }
  }

  const destKey = key(to.x, to.y);
  if (!prev.has(destKey)) return [];
  const path = [];
  let cur = { x: to.x, y: to.y };
  while (cur) {
    path.push(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  path.reverse();
  return path;
}
