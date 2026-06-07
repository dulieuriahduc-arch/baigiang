import { CONFIG } from './config.js';
import { clamp } from './utils.js';
import { cellHasWall } from './maze.js';
import { drawWallFrame3D, drawWalls3D } from './wall-3d.js';

const OBSTACLE_ASSETS = {
  tree: new URL('../assets/obstacles/tree.svg', import.meta.url).toString(),
  rock: new URL('../assets/obstacles/rock.svg', import.meta.url).toString(),
  animal: new URL('../assets/obstacles/animal.svg', import.meta.url).toString(),
  water: new URL('../assets/obstacles/water.svg', import.meta.url).toString()
};

const obstacleImageCache = new Map();

function getObstacleImage(kind) {
  const key = String(kind || '').toLowerCase();
  const src = OBSTACLE_ASSETS[key];
  if (!src) return null;
  if (obstacleImageCache.has(key)) return obstacleImageCache.get(key);
  const img = new Image();
  img.decoding = 'async';
  img.loading = 'eager';
  img.src = src;
  obstacleImageCache.set(key, img);
  return img;
}

function rand01(x, y, seed = 0) {
  const v = Math.sin((x * 127.1 + y * 311.7 + seed * 74.7)) * 43758.5453123;
  return v - Math.floor(v);
}

function drawGardenGround(ctx, maze, tile, obstacleMap) {
  const w = maze.w * tile;
  const h = maze.h * tile;

  // Continuous grass base (no visible grid)
  ctx.fillStyle = 'rgba(34,197,94,0.10)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(22,163,74,0.06)';
  ctx.fillRect(0, 0, w, h);

  // Speckles / soft patches
  const speckCountPerCell = tile >= 20 ? 2 : 1;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const cx = x * tile + tile * 0.5;
      const cy = y * tile + tile * 0.5;
      const isRoom = maze.cells[y][x].roomId >= 0;

      // rooms: slightly richer grass
      if (isRoom) {
        ctx.fillStyle = 'rgba(34,197,94,0.06)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, tile * 0.55, tile * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < speckCountPerCell; i++) {
        const r = rand01(x, y, i * 13 + 1);
        if (r < 0.40) continue;
        const dx = (rand01(x, y, i * 17 + 2) - 0.5) * tile * 0.9;
        const dy = (rand01(x, y, i * 19 + 3) - 0.5) * tile * 0.9;
        const rr = clamp(tile * (0.03 + rand01(x, y, i * 23 + 4) * 0.04), 1.2, 2.4);
        ctx.fillStyle = 'rgba(16,125,54,0.10)';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Dirt paths: draw rounded strokes along open connections in non-room cells
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pathW = clamp(tile * 0.36, 7, 18);

  // darker edge underlay
  ctx.strokeStyle = 'rgba(92,56,24,0.18)';
  ctx.lineWidth = pathW + 2;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const cell = maze.cells[y][x];
      if (cell.roomId >= 0) continue;
      const cx = x * tile + tile * 0.5;
      const cy = y * tile + tile * 0.5;
      if (!cellHasWall(cell, 'n')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - tile);
        ctx.stroke();
      }
      if (!cellHasWall(cell, 'e')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + tile, cy);
        ctx.stroke();
      }
      if (!cellHasWall(cell, 's')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy + tile);
        ctx.stroke();
      }
      if (!cellHasWall(cell, 'w')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - tile, cy);
        ctx.stroke();
      }
    }
  }

  // main path
  ctx.strokeStyle = 'rgba(120,72,32,0.26)';
  ctx.lineWidth = pathW;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const cell = maze.cells[y][x];
      if (cell.roomId >= 0) continue;
      const cx = x * tile + tile * 0.5;
      const cy = y * tile + tile * 0.5;
      if (!cellHasWall(cell, 'n')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - tile);
        ctx.stroke();
      }
      if (!cellHasWall(cell, 'e')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + tile, cy);
        ctx.stroke();
      }
      if (!cellHasWall(cell, 's')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy + tile);
        ctx.stroke();
      }
      if (!cellHasWall(cell, 'w')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - tile, cy);
        ctx.stroke();
      }

      // center blot to soften intersections
      ctx.fillStyle = 'rgba(120,72,32,0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, clamp(tile * 0.22, 4.5, 11), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Water puddles (behind walls/players)
  if (obstacleMap && obstacleMap.size) {
    for (const [k, o] of obstacleMap.entries()) {
      if (!o) continue;
      if (String(o.kind || '').toLowerCase() !== 'water') continue;
      const parts = String(k).split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const cx = x * tile + tile * 0.5;
      const cy = y * tile + tile * 0.5;
      ctx.save();
      ctx.fillStyle = 'rgba(56,189,248,0.20)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + tile * 0.05, tile * 0.42, tile * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,232,240,0.10)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + tile * 0.05, tile * 0.32, tile * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Shade blocked tiles very subtly (keeps layout readable without showing grid)
  if (maze.blocked) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        if (!maze.blocked[y] || !maze.blocked[y][x]) continue;
        const cx = x * tile + tile * 0.5;
        const cy = y * tile + tile * 0.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, tile * 0.45, tile * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawGame(ctx, view) {
  const {
    canvasW,
    canvasH,
    maze,
    players,
    keys,
    exit,
    pathToExit,
    tileSize,
    doorOpen,
    wallThickness,
    showStats,
    edgeToEdge
  } = (view && typeof view === 'object') ? view : {};

  const tile = Number(tileSize || 0) || CONFIG.tileSize;
  const mazeWpx = maze.w * tile;
  const mazeHpx = maze.h * tile;

  // Position maze
  // Teacher wants edge-to-edge vertically; keep width centered.
  const ox = Math.max(0, Math.floor((canvasW - mazeWpx) / 2));
  const oy = edgeToEdge ? 0 : Math.max(10, Math.floor((canvasH - mazeHpx) / 2));

  const theme = String(maze.theme || '').toLowerCase();
  const isGarden = theme === 'garden' || !!maze.obstacles || !!maze.blocked;
  const obstacleMap = new Map();
  if (Array.isArray(maze.obstacles)) {
    for (const o of maze.obstacles) {
      if (!o) continue;
      const x = Number(o.x);
      const y = Number(o.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      obstacleMap.set(`${x},${y}`, o);
    }
  }

  // Enhanced ground rendering (garden: grass + dirt paths + water)
  ctx.save();
  ctx.translate(ox, oy);
  if (isGarden) {
    drawGardenGround(ctx, maze, tile, obstacleMap);

    // Visible playfield boundary (since internal walls are hidden in garden mode)
    // Teacher view requests a single big frame (outer slide), so hide this inner frame.
    if (!edgeToEdge) {
      ctx.save();
      ctx.strokeStyle = 'rgba(226,232,240,0.14)';
      ctx.lineWidth = 3;
      roundRect(ctx, 2, 2, maze.w * tile - 4, maze.h * tile - 4, 14);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        const cell = maze.cells[y][x];
        const cx = x * tile;
        const cy = y * tile;
        const isRoom = cell.roomId >= 0;
        const baseGreen = isRoom ? 'rgba(34,197,94,0.12)' : 'rgba(34,197,94,0.08)';
        ctx.fillStyle = baseGreen;
        ctx.fillRect(cx, cy, tile, tile);

        if ((x + y) % 3 === 0) {
          ctx.fillStyle = 'rgba(22,163,74,0.04)';
          ctx.fillRect(cx, cy, tile, tile);
        }

        if (isRoom && tile >= 20 && (x * 7 + y * 11) % 17 === 0) {
          ctx.fillStyle = 'rgba(251,191,36,0.3)';
          ctx.beginPath();
          ctx.arc(cx + tile * 0.3, cy + tile * 0.7, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();

  // Optional path
  if (Array.isArray(pathToExit) && pathToExit.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56,189,248,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    for (let i = 0; i < pathToExit.length; i++) {
      const p = pathToExit[i];
      const cx = ox + p.x * tile + tile * 0.5;
      const cy = oy + p.y * tile + tile * 0.5;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3D stone + grass walls
  // - Garden: draw a 3D frame around the whole maze area (visible, no internal grid)
  // - Non-garden: draw full maze walls
  {
    const wt = Number(wallThickness || 0) || CONFIG.wallThickness;
    if (isGarden) {
      drawWallFrame3D(ctx, ox, oy, maze.w * tile, maze.h * tile, wt, { tile });
    } else {
      drawWalls3D(ctx, maze, ox, oy, tile, wt);
    }

    // Keep small decorative elements on thick outer walls
    if (!isGarden && wt >= 3 && tile >= 22) {
      for (let y = 0; y < maze.h; y++) {
        for (let x = 0; x < maze.w; x++) {
          const cell = maze.cells[y][x];
          const x0 = ox + x * tile;
          const y0 = oy + y * tile;

          if (!cell) continue;
          ctx.save();
          ctx.font = '900 16px Segoe UI Emoji, Segoe UI, Tahoma, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (cellHasWall(cell, 'n') && y === 0 && (x % 7 === 0)) {
            ctx.fillStyle = 'rgba(21,128,61,0.40)';
            ctx.fillText('🌳', x0 + tile * 0.5, y0 - 6);
          }
          if (cellHasWall(cell, 'w') && x === 0 && (y % 5 === 1)) {
            ctx.fillStyle = 'rgba(21,128,61,0.40)';
            ctx.fillText('🌿', x0 - 8, y0 + tile * 0.5);
          }
          ctx.restore();
        }
      }
    }
  }

  // Garden obstacles (assets + emoji fallback)
  if (isGarden && obstacleMap.size) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${clamp(Math.floor(tile * 0.70), 12, 20)}px Segoe UI Emoji, Segoe UI, Tahoma, sans-serif`;

    for (const [k, o] of obstacleMap.entries()) {
      if (!o) continue;
      const parts = String(k).split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const kind = String(o.kind || '').toLowerCase();

      const px = ox + x * tile + tile * 0.5;
      const py = oy + y * tile + tile * 0.5;

      // shadow blob
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.beginPath();
      ctx.ellipse(px, py + tile * 0.22, tile * 0.30, tile * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Water already painted as puddle in ground; still allow an icon if desired.
      const img = getObstacleImage(kind);
      if (img && img.complete && img.naturalWidth > 0) {
        const base = kind === 'tree' ? 0.98 : (kind === 'animal' ? 0.82 : 0.90);
        const s = clamp(tile * base, 18, 46);
        ctx.globalAlpha = 0.96;
        ctx.drawImage(img, px - s / 2, py - s / 2, s, s);
        ctx.globalAlpha = 1;
      } else {
        if (img && !img.complete) {
          // keep loading; fall back to emoji this frame
        }
        const fallback = String(o.emoji || (kind === 'tree' ? '🌳' : kind === 'rock' ? '🪨' : kind === 'animal' ? '🐾' : kind === 'water' ? '💧' : '🪨'));
        ctx.fillStyle = 'rgba(226,232,240,0.92)';
        ctx.fillText(fallback, px, py);
      }
    }
    ctx.restore();
  }

  // Exit
  {
    const ex = ox + exit.x * tile + tile * 0.5;
    const ey = oy + exit.y * tile + tile * 0.5;
    const r = clamp(tile * 0.32, 7, 12);
    ctx.save();
    ctx.fillStyle = doorOpen ? 'rgba(34,197,94,0.92)' : 'rgba(148,163,184,0.35)';
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#05210f';
    ctx.font = '900 14px Segoe UI, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(doorOpen ? '🚪' : '🔒', ex, ey + 1);
    ctx.restore();
  }

  // Players (multi-user)
  {
    const list = Array.isArray(players) ? players : [];
    const others = list.filter(p => p && !p.isSelf);
    const self = list.find(p => p && p.isSelf) || null;

    // Draw others first
    for (const p of others) {
      const px = ox + p.x * tile + tile * 0.5;
      const py = oy + p.y * tile + tile * 0.5;
      const r = clamp(tile * 0.30, 8, 12);

      ctx.save();
      ctx.fillStyle = 'rgba(148,163,184,0.16)';
      ctx.beginPath();
      ctx.arc(px, py, r + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(226,232,240,0.92)';
      ctx.font = '900 18px Segoe UI Emoji, Segoe UI, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.avatar || '🙂', px, py);

      const label = String(p.name || '').trim();
      if (label) {
        const stats = showStats
          ? `${Number(p.score || 0)} • ${Number(p.keys || 0)}/${Number(p.totalKeys || 0)}`
          : '';

        const lines = showStats && stats ? [label, stats] : [label];
        const fontSize = showStats && stats ? 11 : 11;
        ctx.font = `800 ${fontSize}px Segoe UI, Tahoma, sans-serif`;

        const widths = lines.map((s) => ctx.measureText(String(s)).width);
        const tw = Math.max(...widths);
        const padX = 6;
        const lineH = 12;
        const boxH = (lines.length * lineH) + 6;
        const bx = px - (tw / 2) - padX;
        const by = py - r - (lines.length === 2 ? 28 : 18);

        ctx.fillStyle = 'rgba(0,0,0,0.50)';
        ctx.strokeStyle = 'rgba(226,232,240,0.12)';
        ctx.lineWidth = 1;
        roundRect(ctx, bx, by, tw + padX * 2, boxH, 9);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(226,232,240,0.92)';
        lines.forEach((s, idx) => {
          ctx.fillText(String(s), px, by + 6 + lineH * idx + 6);
        });
      }
      ctx.restore();
    }

    // Draw self on top
    if (self) {
      const px = ox + self.x * tile + tile * 0.5;
      const py = oy + self.y * tile + tile * 0.5;
      const r = clamp(tile * 0.38, 9, 14);

      ctx.save();
      ctx.fillStyle = 'rgba(56,189,248,0.20)';
      ctx.beginPath();
      ctx.arc(px, py, r + 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(226,232,240,0.92)';
      ctx.font = '900 20px Segoe UI Emoji, Segoe UI, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(self.avatar || '🤖', px, py);

      const label = String(self.name || '').trim();
      if (label) {
        const stats = showStats
          ? `${Number(self.score || 0)} • ${Number(self.keys || 0)}/${Number(self.totalKeys || 0)}`
          : '';

        const lines = showStats && stats ? [label, stats] : [label];
        ctx.font = `800 12px Segoe UI, Tahoma, sans-serif`;

        const widths = lines.map((s) => ctx.measureText(String(s)).width);
        const tw = Math.max(...widths);
        const padX = 8;
        const lineH = 13;
        const boxH = (lines.length * lineH) + 7;
        const bx = px - (tw / 2) - padX;
        const by = py - r - (lines.length === 2 ? 34 : 22);

        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.strokeStyle = 'rgba(56,189,248,0.22)';
        ctx.lineWidth = 1;
        roundRect(ctx, bx, by, tw + padX * 2, boxH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(226,232,240,0.95)';
        lines.forEach((s, idx) => {
          ctx.fillText(String(s), px, by + 7 + lineH * idx + 6);
        });
      }
      ctx.restore();
    }
  }

  // Keys (draw late so they stay above obstacles/players)
  keys.forEach((k) => {
    const cx = ox + k.x * tile + tile * 0.5;
    const cy = oy + k.y * tile + tile * 0.36;
    ctx.save();

    if (CONFIG.keyGlow) {
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 0.55);
      g.addColorStop(0, 'rgba(250,204,21,0.55)');
      g.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, tile * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '900 18px Segoe UI Emoji, Segoe UI, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🗝️', cx, cy);

    ctx.restore();
  });

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
