import { clamp } from './utils.js';
import { cellHasWall } from './maze.js';

function rand01(x, y, seed = 0) {
  const v = Math.sin((x * 127.1 + y * 311.7 + seed * 74.7)) * 43758.5453123;
  return v - Math.floor(v);
}

function fillRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.fill();
}

function strokeRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.stroke();
}

function drawGrassFringe(ctx, x, y, w, thickness, seed) {
  // A thin, slightly irregular grass strip along the top edge.
  const h = clamp(thickness * 0.55, 2, 7);

  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(34,197,94,0.55)');
  g.addColorStop(1, 'rgba(22,163,74,0.14)');
  ctx.fillStyle = g;
  fillRoundRect(ctx, x, y, w, h, Math.min(6, h));

  // Small blades
  const bladeCount = Math.floor(clamp(w / 14, 2, 14));
  ctx.strokeStyle = 'rgba(16,125,54,0.30)';
  ctx.lineWidth = 1;
  for (let i = 0; i < bladeCount; i++) {
    const t = (i + 0.5) / bladeCount;
    const bx = x + t * w;
    const r = rand01(bx, y, seed + i * 19);
    if (r < 0.35) continue;
    const len = h * (0.8 + rand01(bx, y, seed + i * 23) * 0.8);
    ctx.beginPath();
    ctx.moveTo(bx, y + h * 0.15);
    ctx.lineTo(bx + (rand01(bx, y, seed + i * 29) - 0.5) * 4, y - len * 0.35);
    ctx.stroke();
  }
}

function drawStoneTexture(ctx, x, y, w, h, seed) {
  // Subtle joints and speckles to hint stone blocks.
  ctx.save();
  ctx.globalAlpha = 1;

  const jointW = clamp(h * 0.08, 1, 2);
  const block = clamp(h * 1.2, 10, 22);
  const n = Math.floor(w / block);

  ctx.strokeStyle = 'rgba(2,6,23,0.16)';
  ctx.lineWidth = jointW;
  for (let i = 1; i <= n; i++) {
    const xx = x + (i * w) / (n + 1);
    if (rand01(xx, y, seed + i * 17) < 0.25) continue;
    ctx.beginPath();
    ctx.moveTo(xx, y + h * 0.18);
    ctx.lineTo(xx, y + h * (0.82 + rand01(xx, y, seed + i * 11) * 0.12));
    ctx.stroke();
  }

  // Speckles
  const specks = Math.floor(clamp((w * h) / 420, 6, 32));
  for (let i = 0; i < specks; i++) {
    const rx = x + rand01(x, y, seed + i * 31) * w;
    const ry = y + rand01(x, y, seed + i * 37) * h;
    const rr = clamp(0.8 + rand01(x, y, seed + i * 41) * 1.4, 0.8, 2.2);
    ctx.fillStyle = rand01(rx, ry, seed + i * 13) > 0.5 ? 'rgba(226,232,240,0.10)' : 'rgba(15,23,42,0.10)';
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawWallSegment3D(ctx, x0, y0, x1, y1, thickness, heightPx, seed) {
  const horizontal = Math.abs(y1 - y0) < 0.001;

  // Expand a segment into a rectangle "wall body"
  const half = thickness / 2;
  const rx = horizontal ? Math.min(x0, x1) : x0 - half;
  const ry = horizontal ? (y0 - half) : Math.min(y0, y1);
  const rw = horizontal ? Math.abs(x1 - x0) : thickness;
  const rh = horizontal ? thickness : Math.abs(y1 - y0);

  // Drop shadow (casts down-right)
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  fillRoundRect(ctx, rx + heightPx * 0.55, ry + heightPx * 0.75, rw, rh, Math.min(10, thickness));
  ctx.restore();

  // Stone body
  const g = horizontal
    ? ctx.createLinearGradient(0, ry, 0, ry + rh)
    : ctx.createLinearGradient(rx, 0, rx + rw, 0);

  g.addColorStop(0, 'rgba(226,232,240,0.50)');
  g.addColorStop(0.55, 'rgba(148,163,184,0.42)');
  g.addColorStop(1, 'rgba(51,65,85,0.50)');

  ctx.save();
  ctx.fillStyle = g;
  fillRoundRect(ctx, rx, ry, rw, rh, Math.min(10, thickness));

  // Edge highlight + border
  ctx.strokeStyle = 'rgba(226,232,240,0.22)';
  ctx.lineWidth = 1;
  strokeRoundRect(ctx, rx + 0.5, ry + 0.5, rw - 1, rh - 1, Math.min(10, thickness));

  // Stone texture
  drawStoneTexture(ctx, rx, ry, rw, rh, seed);

  // Top grass strip: use the "upper" edge based on light (top-left)
  if (horizontal) {
    drawGrassFringe(ctx, rx + 1, ry - clamp(heightPx * 0.18, 1, 3), rw - 2, thickness, seed + 101);
  } else {
    // For vertical segments, place grass along the left edge to mimic top surface
    ctx.save();
    ctx.translate(rx - clamp(heightPx * 0.18, 1, 3), ry);
    ctx.rotate(-Math.PI / 2);
    drawGrassFringe(ctx, 0, 0, rh, thickness, seed + 131);
    ctx.restore();
  }

  // Extra 3D cue: inner shadow strip
  ctx.globalAlpha = 1;
  if (horizontal) {
    const sg = ctx.createLinearGradient(0, ry + rh * 0.55, 0, ry + rh);
    sg.addColorStop(0, 'rgba(2,6,23,0)');
    sg.addColorStop(1, 'rgba(2,6,23,0.14)');
    ctx.fillStyle = sg;
    ctx.fillRect(rx + 1, ry + rh * 0.55, rw - 2, rh * 0.45);
  } else {
    const sg = ctx.createLinearGradient(rx + rw * 0.55, 0, rx + rw, 0);
    sg.addColorStop(0, 'rgba(2,6,23,0)');
    sg.addColorStop(1, 'rgba(2,6,23,0.14)');
    ctx.fillStyle = sg;
    ctx.fillRect(rx + rw * 0.55, ry + 1, rw * 0.45, rh - 2);
  }

  ctx.restore();
}

export function drawWallFrame3D(ctx, x, y, w, h, wallThickness, opts = {}) {
  const tile = Number(opts.tile || 0) || 24;
  const wt = clamp(Number(wallThickness || 0) || 2, 2, Math.max(2, tile * 0.22));
  const heightPx = clamp(tile * 0.22, 4, 14);
  const seed0 = Number(opts.seed || 0) || 0;

  // Draw a continuous 3D frame around the maze area so it is visible even when maze border walls are open.
  drawWallSegment3D(ctx, x, y, x + w, y, wt, heightPx, seed0 + 201);
  drawWallSegment3D(ctx, x + w, y, x + w, y + h, wt, heightPx, seed0 + 202);
  drawWallSegment3D(ctx, x, y + h, x + w, y + h, wt, heightPx, seed0 + 203);
  drawWallSegment3D(ctx, x, y, x, y + h, wt, heightPx, seed0 + 204);
}

export function drawWalls3D(ctx, maze, ox, oy, tile, wallThickness, opts = {}) {
  if (!maze || !maze.cells) return;

  const wt = clamp(Number(wallThickness || 0) || 2, 2, Math.max(2, tile * 0.22));
  const heightPx = clamp(tile * 0.22, 4, 14);
  const seed0 = Number(opts.seed || 0) || 0;
  const boundaryOnly = !!opts.boundaryOnly;

  // For very small tiles, the 3D effect becomes noisy; keep it simple.
  if (tile < 14) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(226,232,240,0.28)';
    ctx.lineWidth = wt;
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        const cell = maze.cells[y][x];
        const x0 = ox + x * tile;
        const y0 = oy + y * tile;
        const x1 = x0 + tile;
        const y1 = y0 + tile;
        ctx.beginPath();
        if (cellHasWall(cell, 'n')) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
        if (cellHasWall(cell, 'e')) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
        if (cellHasWall(cell, 's')) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
        if (cellHasWall(cell, 'w')) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  ctx.save();

  // Draw each wall segment once to avoid double-thick overlaps:
  // - Draw north and west for all cells
  // - Draw east on last column
  // - Draw south on last row
  // If boundaryOnly=true, draw only the outer border segments.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const cell = maze.cells[y][x];
      const x0 = ox + x * tile;
      const y0 = oy + y * tile;
      const x1 = x0 + tile;
      const y1 = y0 + tile;

      const seed = seed0 + x * 19 + y * 31;

      if (!boundaryOnly && cellHasWall(cell, 'n')) {
        drawWallSegment3D(ctx, x0, y0, x1, y0, wt, heightPx, seed + 1);
      }
      if (!boundaryOnly && cellHasWall(cell, 'w')) {
        drawWallSegment3D(ctx, x0, y0, x0, y1, wt, heightPx, seed + 2);
      }

      if (!boundaryOnly && x === maze.w - 1 && cellHasWall(cell, 'e')) {
        drawWallSegment3D(ctx, x1, y0, x1, y1, wt, heightPx, seed + 3);
      }
      if (!boundaryOnly && y === maze.h - 1 && cellHasWall(cell, 's')) {
        drawWallSegment3D(ctx, x0, y1, x1, y1, wt, heightPx, seed + 4);
      }

      if (boundaryOnly) {
        if (y === 0 && cellHasWall(cell, 'n')) {
          drawWallSegment3D(ctx, x0, y0, x1, y0, wt, heightPx, seed + 101);
        }
        if (x === 0 && cellHasWall(cell, 'w')) {
          drawWallSegment3D(ctx, x0, y0, x0, y1, wt, heightPx, seed + 102);
        }
        if (x === maze.w - 1 && cellHasWall(cell, 'e')) {
          drawWallSegment3D(ctx, x1, y0, x1, y1, wt, heightPx, seed + 103);
        }
        if (y === maze.h - 1 && cellHasWall(cell, 's')) {
          drawWallSegment3D(ctx, x0, y1, x1, y1, wt, heightPx, seed + 104);
        }
      }
    }
  }

  ctx.restore();
}
