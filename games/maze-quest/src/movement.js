import { clamp } from './utils.js';

// Coordinate system:
// - Player position (x,y) is in "cell-center" coordinates.
//   Cell centers are at integer positions: (0..w-1, 0..h-1)
// - Cell boundaries are at half-integers: cx ± 0.5, cy ± 0.5

export function getCellIndexFromPos(pos, max) {
  const i = Math.floor(Number(pos) + 0.5);
  return clamp(i, 0, Math.max(0, Number(max) - 1));
}

export function getCellFromPos(pos, maze) {
  if (!maze) return { x: 0, y: 0 };
  return {
    x: getCellIndexFromPos(pos.x, maze.w),
    y: getCellIndexFromPos(pos.y, maze.h)
  };
}

function hasWall(maze, cx, cy, dir) {
  if (!maze) return true;
  const x = clamp(cx, 0, maze.w - 1);
  const y = clamp(cy, 0, maze.h - 1);
  const cell = maze.cells?.[y]?.[x];
  if (!cell) return true;
  return !!cell[dir];
}

function isBlocked(maze, cx, cy) {
  if (!maze || !maze.blocked) return false;
  if (cy < 0 || cx < 0 || cy >= maze.h || cx >= maze.w) return true;
  return !!(maze.blocked[cy] && maze.blocked[cy][cx]);
}

function clampToWorld(x, y, maze, r) {
  if (!maze) return { x, y };
  const minX = -0.5 + r;
  const maxX = (maze.w - 1) + 0.5 - r;
  const minY = -0.5 + r;
  const maxY = (maze.h - 1) + 0.5 - r;
  return {
    x: clamp(x, minX, maxX),
    y: clamp(y, minY, maxY)
  };
}

function moveAxis({ x, y, maze, dx, dy, r }) {
  // Move X axis first
  if (dx !== 0) {
    const cy = getCellIndexFromPos(y, maze.h);
    const cx = getCellIndexFromPos(x, maze.w);

    let nx = x + dx;

    if (dx > 0) {
      const boundary = cx + 0.5;
      if (nx + r > boundary) {
        const blocked = (cx >= maze.w - 1) || hasWall(maze, cx, cy, 'e') || isBlocked(maze, cx + 1, cy);
        if (blocked) nx = boundary - r;
      }
    } else {
      const boundary = cx - 0.5;
      if (nx - r < boundary) {
        const blocked = (cx <= 0) || hasWall(maze, cx, cy, 'w') || isBlocked(maze, cx - 1, cy);
        if (blocked) nx = boundary + r;
      }
    }

    x = nx;
  }

  // Move Y axis second
  if (dy !== 0) {
    const cy = getCellIndexFromPos(y, maze.h);
    const cx = getCellIndexFromPos(x, maze.w);

    let ny = y + dy;

    if (dy > 0) {
      const boundary = cy + 0.5;
      if (ny + r > boundary) {
        const blocked = (cy >= maze.h - 1) || hasWall(maze, cx, cy, 's') || isBlocked(maze, cx, cy + 1);
        if (blocked) ny = boundary - r;
      }
    } else {
      const boundary = cy - 0.5;
      if (ny - r < boundary) {
        const blocked = (cy <= 0) || hasWall(maze, cx, cy, 'n') || isBlocked(maze, cx, cy - 1);
        if (blocked) ny = boundary + r;
      }
    }

    y = ny;
  }

  return clampToWorld(x, y, maze, r);
}

export function updatePlayerMovement({
  player,
  maze,
  input,
  dtSec,
  speed = 3.4,
  accel = 16,
  friction = 14,
  radius = 0.22
}) {
  if (!player || !maze) return;

  const dt = clamp(Number(dtSec) || 0, 0, 0.06);

  const ix = (input?.right ? 1 : 0) + (input?.left ? -1 : 0);
  const iy = (input?.down ? 1 : 0) + (input?.up ? -1 : 0);

  let dirX = ix;
  let dirY = iy;
  const mag = Math.hypot(dirX, dirY);
  if (mag > 0) {
    dirX /= mag;
    dirY /= mag;
  }

  // Initialize velocity if absent
  if (!Number.isFinite(player.vx)) player.vx = 0;
  if (!Number.isFinite(player.vy)) player.vy = 0;

  const targetVx = dirX * speed;
  const targetVy = dirY * speed;

  if (mag > 0) {
    const k = 1 - Math.exp(-(Number(accel) || 0) * dt);
    player.vx = player.vx + (targetVx - player.vx) * k;
    player.vy = player.vy + (targetVy - player.vy) * k;
  } else {
    const k = Math.exp(-(Number(friction) || 0) * dt);
    player.vx *= k;
    player.vy *= k;
    if (Math.abs(player.vx) < 1e-3) player.vx = 0;
    if (Math.abs(player.vy) < 1e-3) player.vy = 0;
  }

  const dx = player.vx * dt;
  const dy = player.vy * dt;

  const dist = Math.hypot(dx, dy);
  const maxStep = 0.12;
  const steps = Math.max(1, Math.ceil(dist / maxStep));

  let x = Number(player.x) || 0;
  let y = Number(player.y) || 0;

  for (let i = 0; i < steps; i++) {
    const sx = dx / steps;
    const sy = dy / steps;
    const out = moveAxis({ x, y, maze, dx: sx, dy: sy, r: radius });
    x = out.x;
    y = out.y;
  }

  player.x = x;
  player.y = y;
}
