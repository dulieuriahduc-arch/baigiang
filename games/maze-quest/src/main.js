import { CONFIG } from './config.js';
import { qs, nowMs, fitCanvas, hashStringToSeed, mulberry32, postToParent, clamp } from './utils.js';
import { generateMaze, bfsPath } from './maze.js';
import { QuestionEngine, renderQuestionModal, computeAttemptPoints, formatCorrectAnswerText, getQuestionPromptText } from './questions.js';
import { drawGame } from './renderer.js';
import { updatePlayerMovement, getCellIndexFromPos } from './movement.js';
import { Explosion } from './explosion.js';
import { FlowerSparkle } from './flower-sparkle.js';

function main() {
  const params = qs();
  const role = String(params.role || 'student');
  const masterSlideNumber = Number(params.master || 0) || 0;
  const difficulty = parseDifficulty(params.difficulty);

  const canvas = document.getElementById('gameCanvas');
  const overlay = document.getElementById('overlay');
  const btnStart = document.getElementById('btnStart');
  const btnReset = document.getElementById('btnReset');
  const statusEl = document.getElementById('statusText');
  const finishSummaryEl = document.getElementById('finishSummary');
  const finishTableEl = document.getElementById('finishTable');

  const hudName = document.getElementById('hudName');
  const hudScore = document.getElementById('hudScore');
  const hudKeys = document.getElementById('hudKeys');
  const hudTime = document.getElementById('hudTime');
  const hudPlayers = document.getElementById('hudPlayers');

  const playersPanel = document.getElementById('playersPanel');
  const leaderboardPanel = document.getElementById('mqLeaderboard');

  const avatarRow = document.getElementById('avatarRow');

  const qmodal = document.getElementById('qmodal');
  const qtitle = document.getElementById('qtitle');
  const qbody = document.getElementById('qbody');
  const qcancel = document.getElementById('qcancel');

  // Fail-visible diagnostics: avoid the iframe looking "blank" if a runtime error
  // happens or if the parent never replies with the question pack.
  function showFatalOverlay(text) {
    try {
      const msg = String(text || '').trim();
      if (!msg) return;
      if (statusEl) statusEl.textContent = msg;
      if (overlay) overlay.style.display = 'flex';
    } catch (_) {}
  }

  try {
    window.addEventListener('error', (ev) => {
      try {
        const m = ev?.message || ev?.error?.message || 'Lỗi không xác định';
        showFatalOverlay(`Lỗi: ${String(m)}`);
      } catch (_) {}
    });
    window.addEventListener('unhandledrejection', (ev) => {
      try {
        const r = ev?.reason;
        const m = (r && (r.message || r.stack)) ? (r.message || r.stack) : String(r || 'Promise rejected');
        showFatalOverlay(`Lỗi: ${String(m)}`);
      } catch (_) {}
    });
  } catch (_) {}

  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

  // Used for DOM-based effects (canvas -> viewport conversion)
  let lastFxView = null;
  let pendingWrongExplosion = null;

  let explosionLoopTimer = 0;
  let explosionLoopUntilMs = 0;
  let explosionLoopFixedCell = null;
  let explosionLoopCells = null;
  let explosionLoopCellIndex = 0;
  let explosionLoopFollowSelf = false;

  // Student: keep explosions at every wrong-answer position.
  // Stored as cells in maze coordinates: {x,y}
  const wrongExplosionCellKeys = new Set();
  let wrongExplosionCells = [];

  // Student: keep fireworks (flower) at every correct-answer position.
  // Stored as cells in maze coordinates: {x,y}
  const correctFlowerCellKeys = new Set();
  let correctFlowerCells = [];

  let flowerCanvas = null;
  let flowerCleanup = null;
  let flowerRemoveTimer = 0;

  let studentLabel = '';
  let avatar = '🤖';

  let running = false;
  let frozen = false;
  let startedAt = 0;
  let finished = false;
  let sentDone = false;

  // Student can "enter" (move around) before teacher starts.
  let joined = (role === 'teacher');
  let pendingEnter = false;

  let scoreBase = 0;
  let scoreFinishBonus = 0;
  let scoreTimeBonus = 0;

  // Questions come from parent via postMessage (recommended)
  let questionPack = null;
  let qEngine = new QuestionEngine({ questions: [] });

  // Maze/objects
  let maze = null;
  // (x,y) are float positions in cell-center coordinates; vx/vy are cells/sec
  let player = { x: 0, y: 0, vx: 0, vy: 0, avatar };
  let exit = { x: CONFIG.gridW - 1, y: CONFIG.gridH - 1 };
  let keys = [];
  let pathToExit = [];

  function preloadStudentAssets() {
    if (role === 'teacher') return;
    try {
      const sources = [
        '/games/maze-quest/assets/obstacles/tree.svg',
        '/games/maze-quest/assets/obstacles/rock.svg',
        '/games/maze-quest/assets/obstacles/animal.svg',
        '/games/maze-quest/assets/obstacles/water.svg'
      ];
      for (const src of sources) {
        try {
          const img = new Image();
          img.decoding = 'async';
          img.loading = 'eager';
          img.src = src;
        } catch (_) {}
      }
    } catch (_) {}
  }

  function isBlockedCell(cx, cy) {
    if (!maze) return true;
    if (cy < 0 || cx < 0 || cy >= maze.h || cx >= maze.w) return true;
    return !!(maze.blocked && maze.blocked[cy] && maze.blocked[cy][cx]);
  }

  function ensureBlockedGrid() {
    if (!maze) return;
    if (!maze.blocked) {
      maze.blocked = Array.from({ length: maze.h }, () => Array.from({ length: maze.w }, () => false));
      return;
    }
    for (let y = 0; y < maze.h; y++) {
      if (!Array.isArray(maze.blocked[y])) maze.blocked[y] = [];
      for (let x = 0; x < maze.w; x++) {
        if (typeof maze.blocked[y][x] !== 'boolean') maze.blocked[y][x] = !!maze.blocked[y][x];
      }
    }
  }

  function isGoodHomeDoorCell(x, y) {
    if (!maze) return false;
    // Need room above for the house footprint (3 wide x 2 tall above the door cell)
    if (x < 1 || x > maze.w - 2) return false;
    if (y < 2 || y > maze.h - 1) return false;
    if (isBlockedCell(x, y)) return false;
    for (let yy = y - 2; yy <= y - 1; yy++) {
      for (let xx = x - 1; xx <= x + 1; xx++) {
        if (isBlockedCell(xx, yy)) return false;
      }
    }

    // Because the house blocks above the door cell, ensure the door cell is still
    // reachable from at least one other direction.
    try {
      const cell = maze.cells?.[y]?.[x];
      if (!cell) return false;
      let hasOpenNeighbor = false;

      // South
      if (!cell.s && !isBlockedCell(x, y + 1)) hasOpenNeighbor = true;
      // West
      if (!hasOpenNeighbor && !cell.w && !isBlockedCell(x - 1, y)) hasOpenNeighbor = true;
      // East
      if (!hasOpenNeighbor && !cell.e && !isBlockedCell(x + 1, y)) hasOpenNeighbor = true;

      if (!hasOpenNeighbor) return false;
    } catch (_) {
      // If we can't validate, keep it conservative.
      return false;
    }
    return true;
  }

  function pickHomeDoorCell() {
    if (!maze) return { x: 0, y: 0 };
    const cx0 = Math.floor(maze.w / 2);
    const cy0 = clamp(Math.floor(maze.h / 2) + 1, 2, maze.h - 1);

    const maxR = Math.max(maze.w, maze.h);
    for (let r = 0; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const x = clamp(cx0 + dx, 1, maze.w - 2);
          const y = clamp(cy0 + dy, 2, maze.h - 1);
          if (isGoodHomeDoorCell(x, y)) return { x, y };
        }
      }
    }

    // Fallback: bottom-right (previous behavior)
    return { x: maze.w - 2, y: maze.h - 1 };
  }

  function applyHomeBlocking(door) {
    if (!maze || !door) return;
    ensureBlockedGrid();
    const x = Number(door.x) || 0;
    const y = Number(door.y) || 0;
    // Block the house body above the door (player cannot walk through the house)
    for (let yy = y - 2; yy <= y - 1; yy++) {
      for (let xx = x - 1; xx <= x + 1; xx++) {
        if (yy < 0 || xx < 0 || yy >= maze.h || xx >= maze.w) continue;
        maze.blocked[yy][xx] = true;
      }
    }
  }

  function placeKeysIfNeeded() {
    // Keys are per-student. Teacher is observer: don't render local keys.
    if (role === 'teacher') {
      keys = [];
      return;
    }
    if (!maze) return;
    if (!qEngine || !Array.isArray(qEngine.questions)) return;
    if (Array.isArray(keys) && keys.length) return;

    const cfgDifficulty = Number(difficulty) || 3;
    const keySeed = hashStringToSeed(`keys|${studentLabel}|${masterSlideNumber}|${qEngine.total()}|d${cfgDifficulty}`) || 1;
    const rand = mulberry32(keySeed ^ 0x9e3779b9);

    const used = new Set([
      `${getCellIndexFromPos(player.x, maze.w)},${getCellIndexFromPos(player.y, maze.h)}`,
      `${exit.x},${exit.y}`
    ]);

    const next = [];
    for (const q of qEngine.questions) {
      let px = 0;
      let py = 0;
      for (let guard = 0; guard < 999; guard++) {
        px = Math.floor(rand() * maze.w);
        py = Math.floor(rand() * maze.h);
        const k = `${px},${py}`;
        if (maze.blocked && maze.blocked[py] && maze.blocked[py][px]) continue;
        if (!used.has(k)) {
          used.add(k);
          break;
        }
      }
      next.push({ x: px, y: py, qid: String(q.id), slideNumber: Number(q.slideNumber) || 0 });
    }
    keys = next;
  }

  // Realtime shared view (other players)
  const othersByName = new Map();
  let participants = [];
  let lastSentStateAt = 0;
  let lastSentXY = null;

  let lastPanelRenderAt = 0;
  let lastPanelHtml = '';

  function setFinishUiVisible(visible) {
    try {
      if (finishSummaryEl) finishSummaryEl.style.display = visible ? '' : 'none';
      if (finishTableEl) finishTableEl.style.display = visible ? '' : 'none';
      if (!visible) {
        if (finishSummaryEl) finishSummaryEl.innerHTML = '';
        if (finishTableEl) finishTableEl.innerHTML = '';
      }
    } catch (_) {}
  }

  function renderFinishStats() {
    if (!finishSummaryEl || !finishTableEl) return;
    if (!finished) return;
    if (!qEngine || !Array.isArray(qEngine.questions)) return;

    const name = String(studentLabel || '').trim() || '(chưa có)';
    const totalScore = String(getTotalScore());
      const totalQuestions = qEngine.total() || 0;
      let totalWrongAttempts = 0;
      let correctCount = 0;
      let firstTryCorrectCount = 0;
      for (const q of qEngine.questions) {
        const qid = String(q?.id || q?.slideNumber || '');
        if (!qid) continue;
        totalWrongAttempts += Number(qEngine.getAttempts(qid) || 0);
        const rr = qEngine.getResult(qid);
        if (rr) {
          correctCount += 1;
          if (rr.firstTryCorrect) firstTryCorrectCount += 1;
        }
      }

    finishSummaryEl.innerHTML = `
      <div class="fs1">
        <div class="fs-name">👤 ${escapeHtml(name)}</div>
        <div class="fs-score">🏆 ${escapeHtml(totalScore)} điểm</div>
      </div>
        <div class="fs-sub">Bảng thống kê chỉ dành cho em (số lần trả lời tính cả lần đúng).</div>
        <div class="fs-sub">✅ Đúng: <b>${escapeHtml(String(correctCount))}</b>/${escapeHtml(String(totalQuestions))} • 🎯 Đúng ngay lần 1: <b>${escapeHtml(String(firstTryCorrectCount))}</b> • ❌ Sai: <b>${escapeHtml(String(totalWrongAttempts))}</b> lần</div>
        <div class="fs-sub">📌 Điểm cơ bản: <b>${escapeHtml(String(Number(scoreBase || 0).toFixed(2)))}</b> • ⏱️ Thời gian: <b>${escapeHtml(String(Number(scoreTimeBonus || 0).toFixed(2)))}</b> • 🏁 Về đích: <b>${escapeHtml(String(Number(scoreFinishBonus || 0).toFixed(2)))}</b></div>
    `;

    const rows = qEngine.questions.map((q, idx) => {
      const qid = String(q?.id || q?.slideNumber || '');
      const attemptsWrong = qid ? qEngine.getAttempts(qid) : 0;
      const res = qid ? qEngine.getResult(qid) : null;
      const attemptsTotal = res ? Number(res.attemptsTotal || 0) : (Number(attemptsWrong) + 1);
      const points = res ? Number(res.points || 0) : computeAttemptPoints(attemptsWrong);

      const prompt = getQuestionPromptText(q);
      const correct = formatCorrectAnswerText(q);

      return {
        idx: idx + 1,
        prompt: String(prompt || '').trim(),
        correct: String(correct || '').trim(),
        attemptsTotal: Number.isFinite(attemptsTotal) ? attemptsTotal : (Number(attemptsWrong) + 1),
        points: Number.isFinite(points) ? points : 0
      };
    });

    const tableHtml = `
      <div class="ftitle">📊 Thống kê chi tiết</div>
      <table>
        <thead>
          <tr>
            <th class="col-idx">#</th>
            <th>Câu hỏi</th>
            <th>Đáp án đúng</th>
            <th class="col-attempts">Số lần</th>
            <th class="col-points">Điểm</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => {
            return `
              <tr>
                <td class="col-idx">${r.idx}</td>
                <td><div class="qa">${escapeHtml(r.prompt || '(trống)')}</div></td>
                <td><div class="qa">${escapeHtml(r.correct || '(trống)')}</div></td>
                <td class="col-attempts">${Number(r.attemptsTotal) || 0}</td>
                <td class="col-points">${Number(r.points || 0).toFixed(2)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    finishTableEl.innerHTML = tableHtml;
    setFinishUiVisible(true);
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderTeacherPlayersPanel(force = false) {
    if (role !== 'teacher') return;
    if (!playersPanel) return;

    const t = nowMs();
    if (!force && (t - lastPanelRenderAt) < 250) return;
    lastPanelRenderAt = t;

    const rows = [];
    for (const v of othersByName.values()) {
      if (!v || !v.name) continue;
      rows.push(v);
    }

    rows.sort((a, b) => {
      const sa = Number(a.score || 0);
      const sb = Number(b.score || 0);
      if (sb !== sa) return sb - sa;
      const ka = Number(a.keys || 0);
      const kb = Number(b.keys || 0);
      if (kb !== ka) return kb - ka;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    if (hudPlayers) hudPlayers.textContent = String(rows.length);

    // --- FLIP animation: capture old positions
    const oldPos = new Map();
    try {
      playersPanel.querySelectorAll('[data-name]')
        .forEach((el) => {
          const n = String(el.getAttribute('data-name') || '').trim();
          if (!n) return;
          oldPos.set(n, el.getBoundingClientRect());
        });
    } catch (_) {}

    const maxShow = 80;
    const shown = rows.slice(0, maxShow);

    const renderRow = (p, rank) => {
      const name = escapeHtml(String(p.name || '').trim());
      const av = escapeHtml(String(p.avatar || '🙂'));
      const sc = Number(p.score || 0);
      const k = Number(p.keys || 0);
      const tk = Number(p.totalKeys || 0);
      const finishedText = p.finished ? ' • ✅' : '';
      const prog = tk > 0 ? `${k}/${tk}${finishedText}` : `${k}${finishedText}`;
      const pos = `📍 ${Number(p.x) || 0},${Number(p.y) || 0}`;
      return `
        <div class="mq-row mq-anim" data-name="${escapeHtml(String(p.name || '').trim())}">
          <div class="mq-lhs">
            <div class="mq-rk">${rank != null ? String(rank) : ''}</div>
            <div class="mq-av">${av}</div>
            <div style="min-width:0;">
              <div class="mq-nm">${name}</div>
              <div class="mq-sub">${escapeHtml(pos)}</div>
            </div>
          </div>
          <div class="mq-rhs">
            <div class="mq-sc">${sc}</div>
            <div class="mq-kp">🗝️ ${prog}</div>
          </div>
        </div>
      `;
    };

    // Leaderboard (podium top 3): left=3rd, center=1st, right=2nd
    try {
      if (leaderboardPanel) {
        const top3 = shown.slice(0, 3);
        if (!top3.length) {
          leaderboardPanel.innerHTML = `<div class="mq-small">Chưa có dữ liệu.</div>`;
        } else {
          const s1 = Number(top3[0]?.score || 0);
          const s2 = Number(top3[1]?.score || 0);
          const s3 = Number(top3[2]?.score || 0);
          const maxS = Math.max(1, s1, s2, s3);

          const mk = (p, rank, hPct, side) => {
            if (!p) return `<div class="mq-podium-slot"></div>`;
            const name = escapeHtml(String(p.name || '').trim());
            const av = escapeHtml(String(p.avatar || '🙂'));
            const sc = Number(p.score || 0);
            const kk = Number(p.keys || 0);
            const tk = Number(p.totalKeys || 0);
            const prog = tk > 0 ? `${kk}/${tk}` : `${kk}`;
            return `
              <div class="mq-podium-slot">
                <div class="mq-bar mq-bar-${side}" style="height:${hPct}%;">
                  <div class="mq-bar-rank">${rank}</div>
                  <div class="mq-bar-name">${av} ${name}</div>
                  <div class="mq-bar-score">${sc}</div>
                  <div class="mq-bar-sub">🗝️ ${escapeHtml(prog)}</div>
                </div>
              </div>
            `;
          };

          const h1 = Math.max(42, Math.round((s1 / maxS) * 100));
          const h2 = Math.max(28, Math.round((s2 / maxS) * 85));
          const h3 = Math.max(22, Math.round((s3 / maxS) * 72));

          // Order: left(3rd), center(1st), right(2nd)
          leaderboardPanel.innerHTML = `
            <div class="mq-podium" aria-label="Top 3">
              ${mk(top3[2], 3, h3, 'third')}
              ${mk(top3[0], 1, h1, 'first')}
              ${mk(top3[1], 2, h2, 'second')}
            </div>
          `;
        }
      }
    } catch (_) {}

    const html = shown.length
      ? shown.map((p, i) => renderRow(p, i + 1)).join('')
      : `<div class="mq-small">Chưa có học sinh.</div>`;

    if (lastPanelHtml !== html) {
      lastPanelHtml = html;
      playersPanel.innerHTML = html;

      // Apply FLIP transforms after DOM update
      try {
        playersPanel.querySelectorAll('[data-name]')
          .forEach((el) => {
            const n = String(el.getAttribute('data-name') || '').trim();
            if (!n) return;
            const prev = oldPos.get(n);
            if (!prev) return;
            const next = el.getBoundingClientRect();
            const dy = prev.top - next.top;
            if (!Number.isFinite(dy) || Math.abs(dy) < 1) return;
            el.style.transform = `translateY(${dy}px)`;
            el.style.opacity = '0.9';
            requestAnimationFrame(() => {
              el.style.transform = '';
              el.style.opacity = '';
            });
          });
      } catch (_) {}
    }
  }

  function parseDifficulty(raw) {
    const s = String(raw ?? '').trim().toLowerCase();
    const n = Number(s);
    if (Number.isFinite(n)) return clamp(Math.floor(n), 1, 5);
    if (s === 'easy' || s === 'de' || s === 'dễ') return 1;
    if (s === 'normal' || s === 'vua' || s === 'vừa') return 3;
    if (s === 'hard' || s === 'kho' || s === 'khó') return 4;
    return 3;
  }

  function chooseMazeDims({ difficulty, questionCount }) {
    const levelDims = [
      { w: 15, h: 11 },
      { w: 19, h: 13 },
      { w: 23, h: 17 },
      { w: 27, h: 19 },
      { w: 31, h: 23 }
    ];
    const base = levelDims[clamp(Number(difficulty) || 3, 1, 5) - 1] || levelDims[2];
    let w = base.w;
    let h = base.h;

    // Ensure enough space for keys: keep maze reasonably sparse.
    const minCellsNeeded = Math.max(0, Number(questionCount) || 0) + 2; // + start + exit
    while (w * h < minCellsNeeded * 2) {
      w += 2;
      h += 2;
      if (w >= 41 || h >= 31) break;
    }
    return { w, h };
  }

  function computeTileSize({ canvasW, canvasH, mazeW, mazeH, edgeToEdge = false }) {
    const maxTile = Number(CONFIG.tileSize) || 26;
    const minTile = 14;

    if (edgeToEdge) {
      // Prefer filling height (teacher wants garden touch top/bottom), then clamp to width if needed.
      let fitH = Math.floor(canvasH / mazeH);
      if (!Number.isFinite(fitH) || fitH <= 0) fitH = minTile;
      let tile = fitH;
      if (tile * mazeW > canvasW) {
        tile = Math.floor(canvasW / mazeW);
      }
      // In edge-to-edge mode, do NOT cap by CONFIG.tileSize.
      // Otherwise on large screens the garden won't reach the bottom.
      // Still keep a sane upper bound to avoid extreme values.
      return clamp(tile, minTile, Math.max(128, maxTile));
    }

    const margin = 20;
    const fit = Math.floor(Math.min((canvasW - margin) / mazeW, (canvasH - margin) / mazeH));
    return clamp(fit, minTile, maxTile);
  }

  // Input
  const input = { up: false, down: false, left: false, right: false };
  function onKey(ev, down) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      ev.preventDefault();
    }
    if (ev.key === 'ArrowUp') input.up = down;
    if (ev.key === 'ArrowDown') input.down = down;
    if (ev.key === 'ArrowLeft') input.left = down;
    if (ev.key === 'ArrowRight') input.right = down;
  }
  window.addEventListener('keydown', (ev) => onKey(ev, true));
  window.addEventListener('keyup', (ev) => onKey(ev, false));

  // Touch D-pad (for touch devices)
  (function initTouchPad() {
    const pad = document.getElementById('mqTouchPad');
    if (!pad) return;

    const setDir = (dir, down) => {
      if (!dir) return;
      if (dir === 'up') input.up = down;
      if (dir === 'down') input.down = down;
      if (dir === 'left') input.left = down;
      if (dir === 'right') input.right = down;
    };

    const clearAll = () => {
      input.up = false;
      input.down = false;
      input.left = false;
      input.right = false;
      try {
        pad.querySelectorAll('.mq-touchbtn.is-down').forEach((b) => b.classList.remove('is-down'));
      } catch (_) {}
    };

    // Prevent accidental page scrolling when pressing.
    pad.addEventListener('contextmenu', (ev) => ev.preventDefault());

    pad.querySelectorAll('.mq-touchbtn[data-dir]').forEach((btn) => {
      const dir = String(btn.getAttribute('data-dir') || '').trim();
      if (!dir) return;

      const onDown = (ev) => {
        try { ev.preventDefault(); } catch (_) {}
        // If modal is open, don't move.
        try {
          if (qmodal && qmodal.classList && qmodal.classList.contains('active')) return;
        } catch (_) {}

        clearAll();
        setDir(dir, true);
        try { btn.classList.add('is-down'); } catch (_) {}
        try { btn.setPointerCapture(ev.pointerId); } catch (_) {}
      };

      const onUp = (ev) => {
        try { ev.preventDefault(); } catch (_) {}
        setDir(dir, false);
        try { btn.classList.remove('is-down'); } catch (_) {}
      };

      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointercancel', onUp);
      btn.addEventListener('pointerleave', onUp);
      btn.addEventListener('lostpointercapture', onUp);
    });

    // Safety: clear directions when tab loses focus
    window.addEventListener('blur', () => clearAll());
  })();

  const hudCache = { name: null, score: null, keys: null, time: null };
  function setHud() {
    const name = studentLabel || '(chưa có)';
    const score = String(getTotalScore());
    const keysText = `${qEngine.cleared.size}/${qEngine.total()}`;
    const t = running ? Math.max(0, Math.floor((nowMs() - startedAt) / 1000)) : 0;
    const timeText = `${t}s`;

    if (hudName && hudCache.name !== name) {
      hudCache.name = name;
      hudName.textContent = name;
    }
    if (hudScore && hudCache.score !== score) {
      hudCache.score = score;
      hudScore.textContent = score;
    }
    if (hudKeys && hudCache.keys !== keysText) {
      hudCache.keys = keysText;
      hudKeys.textContent = keysText;
    }
    if (hudTime && hudCache.time !== timeText) {
      hudCache.time = timeText;
      hudTime.textContent = timeText;
    }
  }

  function getTotalScore() {
    return Number((scoreBase + scoreFinishBonus + scoreTimeBonus).toFixed(2));
  }

  function buildFromPack(pack) {
    questionPack = pack;
    const qs = Array.isArray(pack?.questions) ? pack.questions : [];

    participants = Array.isArray(pack?.participants) ? pack.participants : [];
    
    // Read variant config from pack (set by teacher)
    const config = (pack && typeof pack.config === 'object') ? pack.config : {};
    // Theme is locked to garden.
    const variant = 'garden';
    const configDifficulty = Number(config.mazeDifficulty || 0) || difficulty;

    qEngine = new QuestionEngine({
      questions: qs.map((q) => ({
        id: String(q.slideNumber ?? q.id ?? ''),
        slideNumber: Number(q.slideNumber) || 0,
        type: q.type,
        text: q.text ?? q.content ?? q.prompt ?? q.question ?? q.stem ?? q.title ?? '',
        content: q.content ?? q.text ?? q.prompt ?? q.question ?? q.stem ?? q.title ?? '',
        options: q.options,
        answer: q.answer
      }))
    });

    // Shared maze seed: all players must see the same maze layout so positions line up.
    const seed = hashStringToSeed(`maze|${masterSlideNumber}|${qEngine.total()}|d${configDifficulty}|${variant}`) || 1;
    const dims = chooseMazeDims({ difficulty: configDifficulty, questionCount: qEngine.total() });
    // More loops (multiple paths) at easier levels; still some loops even on hard.
    const loopRate = clamp(0.06 - (Number(configDifficulty) || 3) * 0.008, 0.015, 0.06);
    const extraOpenings = Math.max(2, Math.floor(dims.w * dims.h * loopRate));
    
    maze = generateMaze({ w: dims.w, h: dims.h, seed, variant, extraOpenings });
    // Exit: bottom-right (classic behavior)
    exit = { x: maze.w - 1, y: maze.h - 1 };
    player = { x: 0, y: 0, vx: 0, vy: 0, avatar };

    // Keys are hidden until teacher starts.
    keys = [];

    // Random start position for each student (stable per student+master)
    try {
      const spawnSeed = hashStringToSeed(`spawn|${studentLabel}|${masterSlideNumber}|d${configDifficulty}`) || (seed ^ 0xA53A9E37);
      const spawnRand = mulberry32(spawnSeed ^ 0xA53A9E37);
      const blocked = new Set([`${exit.x},${exit.y}`]);

      let sx = 0;
      let sy = 0;
      for (let guard = 0; guard < 999; guard++) {
        sx = Math.floor(spawnRand() * maze.w);
        sy = Math.floor(spawnRand() * maze.h);
        const k = `${sx},${sy}`;
        if (blocked.has(k)) continue;
        if (maze.blocked && maze.blocked[sy] && maze.blocked[sy][sx]) continue;
        break;
      }
      player.x = sx;
      player.y = sy;
      player.vx = 0;
      player.vy = 0;
    } catch (_) {}

    pathToExit = [];
    setHud();

    // Reset others view for this master
    try { othersByName.clear(); } catch (_) {}
    lastSentXY = null;
    sendPlayerState(true);

    // If student clicked "enter" before pack arrived.
    if (role !== 'teacher' && pendingEnter) {
      pendingEnter = false;
      joined = true;
      if (overlay) overlay.style.display = 'none';
      sendPlayerState(true);
    }
  }

  let pendingAutoStart = false;

  function beginRunning() {
    startedAt = nowMs();
    running = true;
    placeKeysIfNeeded();
    if (overlay) overlay.style.display = 'none';
    setFinishUiVisible(false);
    if (statusEl) statusEl.textContent = 'Đang chạy…';
    setHud();
  }

  function isDoorOpen() {
    return (qEngine.cleared.size >= qEngine.total()) && (qEngine.total() > 0);
  }

  function sendPlayerState(force = false) {
    if (!maze) return;
    if (!studentLabel) return;
    if (role === 'teacher') return;

    const t = nowMs();
    const minInterval = 120;
    const qx = Math.round((Number(player.x) || 0) * 10) / 10;
    const qy = Math.round((Number(player.y) || 0) * 10) / 10;
    const xyKey = `${qx},${qy}`;
    if (!force) {
      if (lastSentXY === xyKey && (t - lastSentStateAt) < 600) return;
      if ((t - lastSentStateAt) < minInterval) return;
    }

    lastSentStateAt = t;
    lastSentXY = xyKey;

    postToParent({
      type: 'mazeQuest:playerState',
      game: 'maze-quest',
      masterSlideNumber,
      x: qx,
      y: qy,
      avatar,
      keys: Number(qEngine.cleared.size || 0),
      totalKeys: Number(qEngine.total() || 0),
      doorOpen: isDoorOpen(),
      finished: !!finished,
      score: getTotalScore()
    });
  }

  function requestPackFromParent() {
    const ok = postToParent({
      type: 'masterWebGameRequestQuestionPack',
      game: 'maze-quest',
      masterSlideNumber
    });
    if (!ok) {
      // Standalone preview fallback
      studentLabel = role === 'teacher' ? 'Teacher' : 'Student';
      buildFromPack({
        masterSlideNumber,
        questions: [
          { slideNumber: 1, type: 'choice', content: 'Câu hỏi demo: 2 + 2 = ?', options: ['3', '4', '5'], answer: '4' },
          { slideNumber: 2, type: 'boolean', content: 'Trái đất là hành tinh?', options: ['Đúng', 'Sai'], answer: 'Đúng' }
        ]
      });
      statusEl.textContent = 'Chạy thử (không có dữ liệu master thật).';
    }
  }

  function relocateKey(keyObj) {
    const seed = hashStringToSeed(`${studentLabel}|${masterSlideNumber}|relocate|${Date.now()}`) || 1;
    const rand = mulberry32(seed);
    const occupied = new Set(keys.map(k => `${k.x},${k.y}`));
    occupied.delete(`${keyObj.x},${keyObj.y}`);

    for (let guard = 0; guard < 999; guard++) {
      const x = Math.floor(rand() * maze.w);
      const y = Math.floor(rand() * maze.h);
      const k = `${x},${y}`;
      if (occupied.has(k)) continue;
      if (maze.blocked && maze.blocked[y] && maze.blocked[y][x]) continue;
      const pcx = getCellIndexFromPos(player.x, maze.w);
      const pcy = getCellIndexFromPos(player.y, maze.h);
      if (x === pcx && y === pcy) continue;
      if (x === 0 && y === 0) continue;
      if (x === exit.x && y === exit.y) continue;
      keyObj.x = x;
      keyObj.y = y;
      break;
    }
  }

  function computeMazeOffsetsForFx({ canvasW, canvasH, mazeW, mazeH, tile, edgeToEdge }) {
    const mazeWpx = mazeW * tile;
    const mazeHpx = mazeH * tile;
    const ox = Math.max(0, Math.floor((canvasW - mazeWpx) / 2));
    const oy = edgeToEdge ? 0 : Math.max(10, Math.floor((canvasH - mazeHpx) / 2));
    return { ox, oy, mazeWpx, mazeHpx };
  }

  function getViewportPosForFxAt(cellX, cellY) {
    if (!canvas || !maze) return null;
    if (!lastFxView) return null;

    const tile = Number(lastFxView.tile) || 0;
    if (!Number.isFinite(tile) || tile <= 0) return null;

    const pxCanvas = (Number(lastFxView.ox) || 0) + (Number(cellX) || 0) * tile + tile * 0.5;
    const pyCanvas = (Number(lastFxView.oy) || 0) + (Number(cellY) || 0) * tile + tile * 0.5;

    const rect = canvas.getBoundingClientRect();
    const cw = Number(lastFxView.canvasW) || canvas.width || 1;
    const ch = Number(lastFxView.canvasH) || canvas.height || 1;
    const scaleX = rect.width / cw;
    const scaleY = rect.height / ch;

    return {
      x: rect.left + pxCanvas * scaleX,
      y: rect.top + pyCanvas * scaleY
    };
  }

  function firePendingWrongExplosion() {
    if (!pendingWrongExplosion) return;
    const ex = Number(pendingWrongExplosion.x);
    const ey = Number(pendingWrongExplosion.y);
    if (!Number.isFinite(ex) || !Number.isFinite(ey)) {
      pendingWrongExplosion = null;
      return;
    }

    // Student: explosions repeat continuously at *all* wrong-answer positions
    // until end/reload/reset.
    try {
      const key = `${ex},${ey}`;
      if (!wrongExplosionCellKeys.has(key)) {
        wrongExplosionCellKeys.add(key);
        wrongExplosionCells.push({ x: ex, y: ey });
      }
      startExplosionLoop({ followSelf: false, cells: wrongExplosionCells });
    } catch (_) {}

    // Student-only effects: do NOT broadcast VFX to parent/teacher.

    pendingWrongExplosion = null;
  }

  function stopExplosionLoop() {
    try {
      if (explosionLoopTimer) window.clearInterval(explosionLoopTimer);
    } catch (_) {}
    explosionLoopTimer = 0;
    explosionLoopUntilMs = 0;
    explosionLoopFixedCell = null;
    explosionLoopCells = null;
    explosionLoopCellIndex = 0;
    explosionLoopFollowSelf = false;
  }

  function startExplosionLoop({ followSelf = false, cellX = null, cellY = null, cells = null, ttlMs = null } = {}) {
    stopExplosionLoop();

    explosionLoopFollowSelf = !!followSelf;
    if (!explosionLoopFollowSelf && Array.isArray(cells) && cells.length) {
      explosionLoopCells = cells
        .map((c) => ({ x: Number(c?.x), y: Number(c?.y) }))
        .filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
      if (!explosionLoopCells.length) explosionLoopCells = null;
    } else {
      explosionLoopCells = null;
    }

    explosionLoopCellIndex = 0;

    if (!explosionLoopFollowSelf && !explosionLoopCells && Number.isFinite(Number(cellX)) && Number.isFinite(Number(cellY))) {
      explosionLoopFixedCell = { x: Number(cellX), y: Number(cellY) };
    } else {
      explosionLoopFixedCell = null;
    }

    if (Number.isFinite(Number(ttlMs)) && Number(ttlMs) > 0) {
      explosionLoopUntilMs = Date.now() + Number(ttlMs);
    } else {
      explosionLoopUntilMs = 0;
    }

    const burstOnce = () => {
      if (explosionLoopUntilMs && Date.now() > explosionLoopUntilMs) {
        stopExplosionLoop();
        return;
      }

      const spawnAt = (cx, cy) => {
        const pos = getViewportPosForFxAt(cx, cy);
        if (!pos) return;
        try {
          Explosion.show(pos.x, pos.y, { count: 16, spread: 92, durationMs: 560 });
        } catch (_) {}
      };

      if (explosionLoopFollowSelf) {
        spawnAt(Number(player.x) || 0, Number(player.y) || 0);
        return;
      }

      // Student requirement: explode simultaneously at all wrong-answer positions.
      if (explosionLoopCells && explosionLoopCells.length) {
        for (const c of explosionLoopCells) {
          spawnAt(Number(c.x) || 0, Number(c.y) || 0);
        }
        return;
      }

      spawnAt(Number(explosionLoopFixedCell?.x) || 0, Number(explosionLoopFixedCell?.y) || 0);
    };

    burstOnce();
    explosionLoopTimer = window.setInterval(burstOnce, 520);
  }

  function ensureFlowerLayer() {
    if (flowerCanvas && document.body.contains(flowerCanvas)) return flowerCanvas;

    flowerCanvas = document.createElement('canvas');
    flowerCanvas.id = 'mqFlowerCanvas';
    flowerCanvas.style.position = 'fixed';
    flowerCanvas.style.left = '0';
    flowerCanvas.style.top = '0';
    flowerCanvas.style.width = '100vw';
    flowerCanvas.style.height = '100vh';
    flowerCanvas.style.pointerEvents = 'none';
    // Keep below question modal (qmodal) so the question UI is always topmost.
    flowerCanvas.style.zIndex = '1100';
    flowerCanvas.style.display = 'block';

    document.body.appendChild(flowerCanvas);

    try {
      if (typeof flowerCleanup === 'function') flowerCleanup();
    } catch (_) {}
    flowerCleanup = null;

    try {
      flowerCleanup = FlowerSparkle.init(flowerCanvas);
    } catch (_) {}

    return flowerCanvas;
  }

  function removeFlowerLayer() {
    try {
      if (flowerRemoveTimer) window.clearTimeout(flowerRemoveTimer);
    } catch (_) {}
    flowerRemoveTimer = 0;

    try { FlowerSparkle.destroy(); } catch (_) {}
    try {
      if (typeof flowerCleanup === 'function') flowerCleanup();
    } catch (_) {}
    flowerCleanup = null;

    try {
      if (flowerCanvas && flowerCanvas.parentNode) flowerCanvas.parentNode.removeChild(flowerCanvas);
    } catch (_) {}
    flowerCanvas = null;
  }

  function playFlowerAtCell(cellX, cellY, { persist = false, ttlMs = 5000 } = {}) {
    const pos = getViewportPosForFxAt(cellX, cellY);
    if (!pos) return;

    ensureFlowerLayer();

    const maxLife = persist ? 1e9 : 5;
    const sparkleRate = persist ? 0.12 : 0.4;

    try {
      FlowerSparkle.bloom(pos.x, pos.y, { petals: 24, radius: 65, glow: 40, maxLife, sparkleRate });
    } catch (_) {}

    if (!persist) {
      try {
        if (flowerRemoveTimer) window.clearTimeout(flowerRemoveTimer);
      } catch (_) {}
      flowerRemoveTimer = window.setTimeout(() => {
        removeFlowerLayer();
      }, Math.max(0, Number(ttlMs) || 5000));
    }
  }

  function playFlowerAtCells(cells, { persist = false, ttlMs = 5000 } = {}) {
    const list = Array.isArray(cells) ? cells : [];
    if (!list.length) return;

    ensureFlowerLayer();

    const maxLife = persist ? 1e9 : 5;
    const sparkleRate = persist ? 0.12 : 0.4;

    for (const c of list) {
      const cx = Number(c?.x);
      const cy = Number(c?.y);
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
      const pos = getViewportPosForFxAt(cx, cy);
      if (!pos) continue;
      try {
        FlowerSparkle.bloom(pos.x, pos.y, { petals: 24, radius: 65, glow: 40, maxLife, sparkleRate });
      } catch (_) {}
    }

    if (!persist) {
      try {
        if (flowerRemoveTimer) window.clearTimeout(flowerRemoveTimer);
      } catch (_) {}
      flowerRemoveTimer = window.setTimeout(() => {
        removeFlowerLayer();
      }, Math.max(0, Number(ttlMs) || 5000));
    }
  }

  function openQuestionForKey(keyObj) {
    const q = qEngine.questions.find(x => String(x.id) === String(keyObj.qid));
    if (!q) return;

    frozen = true;
    renderQuestionModal({
      modalEl: qmodal,
      titleEl: qtitle,
      bodyEl: qbody,
      cancelBtn: qcancel,
      question: q,
      onSubmit: (val) => {
        const res = qEngine.submitAnswer(q, val);
        if (res.ok) {
          pendingWrongExplosion = null;

          // Correct => fireworks bloom simultaneously at all correct-answer positions
          try {
            const fx = { x: Number(player.x) || 0, y: Number(player.y) || 0 };
            const kk = `${fx.x},${fx.y}`;
            if (!correctFlowerCellKeys.has(kk)) {
              correctFlowerCellKeys.add(kk);
              correctFlowerCells.push(fx);
            }
            playFlowerAtCells(correctFlowerCells, { persist: role !== 'teacher', ttlMs: 5000 });
          } catch (_) {}

          // Student-only effects: do NOT broadcast VFX to parent/teacher.

          scoreBase += Number(res.points || 0);
          // remove key (collected)
          keys = keys.filter(k => k !== keyObj);

          // after collecting all keys, compute path to exit
          if (isDoorOpen()) {
            const pcx = getCellIndexFromPos(player.x, maze.w);
            const pcy = getCellIndexFromPos(player.y, maze.h);
            pathToExit = bfsPath(maze, { x: pcx, y: pcy }, exit);
            statusEl.textContent = 'Đã đủ chìa! Hãy theo đường xanh để về đích.';
          }

          frozen = false;
        } else {
          // wrong => queue explosion at player position; fire only when user presses "Đóng"
          pendingWrongExplosion = {
            x: Number(player.x) || 0,
            y: Number(player.y) || 0,
            ts: Date.now()
          };
          // move key to random position immediately
          relocateKey(keyObj);

          // Keep game frozen while the modal is still open.
          frozen = true;
        }
        setHud();
        sendPlayerState(true);
        return res;
      },
      onCancel: () => {
        // If the last attempt was wrong, show explosion on close.
        firePendingWrongExplosion();
        frozen = false;
      }
    });
  }

  function checkKeyAndExit() {
    if (!maze) return;
    if (!running) return;

    const pcx = getCellIndexFromPos(player.x, maze.w);
    const pcy = getCellIndexFromPos(player.y, maze.h);

    // key pickup: based on current cell
    const k = keys.find(kk => kk.x === pcx && kk.y === pcy);
    if (k) {
      openQuestionForKey(k);
      return;
    }

    // exit: based on current cell
    if (pcx === exit.x && pcy === exit.y) {
      if (isDoorOpen()) {
        finish();
      } else {
        statusEl.textContent = 'Chưa đủ chìa để mở cửa.';
      }
    }
  }

  let lastFrameAt = 0;
  function tick(dtSec) {
    if (frozen || finished) return;
    if (!maze) return;

    // Allow student to move after joining, even before teacher starts.
    if (!running) {
      if (role === 'teacher') return;
      if (!joined) return;
    }

    updatePlayerMovement({
      player,
      maze,
      input,
      dtSec,
      // Tune feel: speed in cells/sec
      speed: 3.6,
      accel: 18,
      friction: 16,
      radius: 0.22
    });

    // Recompute guidance path after all keys (use current cell)
    if (qEngine.cleared.size >= qEngine.total() && qEngine.total() > 0) {
      const pcx = getCellIndexFromPos(player.x, maze.w);
      const pcy = getCellIndexFromPos(player.y, maze.h);
      pathToExit = bfsPath(maze, { x: pcx, y: pcy }, exit);
    }

    checkKeyAndExit();
    sendPlayerState();
  }

  function start() {
    if (running) return;
    if (role !== 'teacher') {
      // Always refresh pack at start so variant/config is consistent across teacher/students.
      pendingAutoStart = true;
      requestPackFromParent();
      if (statusEl) statusEl.textContent = 'Đang tải dữ liệu…';
      return;
    }

    // Teacher: start the real master game for students (server-side), not a local preview.
    if (role === 'teacher') {
      postToParent({
        type: 'mazeQuest:teacherStartMaster',
        masterSlideNumber
      });
      // Teacher view is always an observer; keep rendering even before students start.
      running = true;
      startedAt = nowMs();
      if (overlay) overlay.style.display = 'none';
      if (statusEl) statusEl.textContent = 'Đã gửi lệnh bắt đầu cho lớp…';
      setHud();
      return;
    }

    finished = false;
    sentDone = false;
    scoreBase = 0;
    scoreFinishBonus = 0;
    scoreTimeBonus = 0;

    startedAt = nowMs();
    running = true;
    overlay.style.display = 'none';
    statusEl.textContent = 'Đang chạy…';
    setHud();

    sendPlayerState(true);
  }

  function enterGame() {
    if (role === 'teacher') return;
    if (joined) return;

    // Ensure we have a pack/maze first.
    if (!maze) {
      pendingEnter = true;
      try { requestPackFromParent(); } catch (_) {}
      if (statusEl) statusEl.textContent = 'Đang tải dữ liệu…';
      return;
    }

    joined = true;
    if (overlay) overlay.style.display = 'none';
    sendPlayerState(true);
  }

  function reset() {
    running = false;
    finished = false;
    frozen = false;
    sentDone = false;
    if (role !== 'teacher') joined = false;
    scoreBase = 0;
    scoreFinishBonus = 0;
    scoreTimeBonus = 0;
    if (overlay) overlay.style.display = (role === 'teacher') ? 'none' : 'flex';
    setFinishUiVisible(false);
    if (statusEl) statusEl.textContent = role === 'teacher' ? 'Sẵn sàng' : 'Đang chờ giáo viên…';

    if (questionPack) {
      buildFromPack(questionPack);
    }
    setHud();

    try { stopExplosionLoop(); } catch (_) {}
    try { removeFlowerLayer(); } catch (_) {}

    wrongExplosionCellKeys.clear();
    wrongExplosionCells = [];

    correctFlowerCellKeys.clear();
    correctFlowerCells = [];

    sendPlayerState(true);
  }

  function computeFinishBonus(rank) {
    const total = qEngine.total() || 0;
    if (total <= 0) return 0;
    if (rank === 1) return total / CONFIG.finishBonus.firstDiv;
    if (rank === 2) return total / CONFIG.finishBonus.secondDiv;
    if (rank === 3) return total / CONFIG.finishBonus.thirdDiv;
    const div = Math.max(CONFIG.finishBonus.startDivFromRank, Number(rank) || 4);
    return total / div;
  }

  function finish(extra = {}) {
    if (!running || finished) return;
    finished = true;
    running = false;

    const elapsedSec = Math.max(0, Math.floor((nowMs() - startedAt) / 1000));
    // Simple time bonus: càng nhanh càng nhiều (tối đa totalQuestions)
    const total = qEngine.total() || 0;
    scoreTimeBonus = Math.max(0, Number((total - Math.min(total, elapsedSec / 20)).toFixed(2)));

    const rank = Number(extra.finishRank || 0) || 0;
    scoreFinishBonus = rank ? computeFinishBonus(rank) : 0;

    overlay.style.display = 'flex';
    statusEl.textContent = 'Hoàn thành!';

    // Render local stats for this student
    try { renderFinishStats(); } catch (_) {}

    const finalScore = getTotalScore();

    if (!sentDone && role !== 'teacher') {
      const ok = postToParent({
        type: 'masterWebGameSubmitScore',
        game: 'maze-quest',
        masterSlideNumber,
        score: finalScore,
        done: true
      });
      if (ok) {
        sentDone = true;
        statusEl.textContent = 'Hoàn thành! Đã gửi điểm.';
      } else {
        statusEl.textContent = 'Hoàn thành! (Không gửi được điểm)';
      }
    }

    setHud();

    sendPlayerState(true);

    // Student requirement: flower effect lasts until game ends (or reload)
    try { removeFlowerLayer(); } catch (_) {}

    // Student requirement: explosion repeats until end (or reload)
    try { stopExplosionLoop(); } catch (_) {}

    wrongExplosionCellKeys.clear();
    wrongExplosionCells = [];

    correctFlowerCellKeys.clear();
    correctFlowerCells = [];
  }

  let lastDrawAt = 0;
  function loop() {
    const { w, h } = fitCanvas(canvas, ctx, CONFIG.maxDpr);

    const edgeToEdge = (role === 'teacher') || !!document.querySelector('.wrap.mq-full');

    const t = nowMs();
    const dtSec = lastFrameAt ? clamp((t - lastFrameAt) / 1000, 0, 0.06) : 0;
    lastFrameAt = t;

    // Performance: when waiting/not running (before start), we can draw less often.
    // This keeps the UI responsive on lower-end student devices.
    const shouldThrottleDraw = (role !== 'teacher') && !running && !!maze;
    if (shouldThrottleDraw) {
      const dt = t - lastDrawAt;
      if (dt < 120) {
        // Still keep logic/HUD updated, just skip heavy redraw.
        try { tick(dtSec); } catch { /* ignore */ }
        setHud();
        requestAnimationFrame(loop);
        return;
      }
    }
    lastDrawAt = t;

    if (maze) {
      const tileSizeComputed = computeTileSize({ canvasW: w, canvasH: h, mazeW: maze.w, mazeH: maze.h, edgeToEdge });
      const tile = Number(tileSizeComputed || 0) || CONFIG.tileSize;
      const offs = computeMazeOffsetsForFx({ canvasW: w, canvasH: h, mazeW: maze.w, mazeH: maze.h, tile, edgeToEdge });
      lastFxView = {
        canvasW: w,
        canvasH: h,
        tile,
        ox: offs.ox,
        oy: offs.oy,
        edgeToEdge: !!edgeToEdge
      };

      const wallThickness = clamp((Number(CONFIG.wallThickness) || 2) + ((Number(difficulty) || 3) - 1) * 0.45, 1.8, 4.4);
      const doorOpen = isDoorOpen();

      const players = [];
      for (const v of othersByName.values()) {
        if (!v || !v.name) continue;
        players.push({
          x: Number(v.x) || 0,
          y: Number(v.y) || 0,
          avatar: String(v.avatar || '🙂'),
          name: String(v.name || '').trim(),
          isSelf: false,
          score: Number(v.score || 0),
          keys: Number(v.keys || 0),
          totalKeys: Number(v.totalKeys || 0),
          finished: !!v.finished
        });
      }

      players.push({
        x: player.x,
        y: player.y,
        avatar,
        name: studentLabel,
        isSelf: true,
        score: getTotalScore(),
        keys: Number(qEngine.cleared.size || 0),
        totalKeys: Number(qEngine.total() || 0),
        finished: !!finished
      });

      const keysForDraw = (role === 'teacher') || running ? keys : [];
      drawGame(ctx, {
        canvasW: w,
        canvasH: h,
        maze,
        players,
        keys: keysForDraw,
        exit,
        pathToExit,
        tileSize: tile,
        doorOpen,
        wallThickness,
        showStats: role === 'teacher',
        edgeToEdge: !!edgeToEdge
      });
    } else {
      ctx.fillStyle = '#08101f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(226,232,240,0.86)';
      ctx.font = '900 14px Segoe UI, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Đang tải dữ liệu…', w / 2, h / 2);
    }

    try { tick(dtSec); } catch { /* ignore */ }
    setHud();
    try { renderTeacherPlayersPanel(false); } catch { /* ignore */ }
    requestAnimationFrame(loop);
  }

  // Avatar selection
  if (avatarRow) {
    avatarRow.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('button[data-av]');
      if (!btn) return;
      avatar = String(btn.getAttribute('data-av') || '🤖');
      player.avatar = avatar;
      avatarRow.querySelectorAll('.avatar').forEach(el => el.classList.remove('selected'));
      btn.classList.add('selected');
    });
    const first = avatarRow.querySelector('button[data-av]');
    if (first) first.classList.add('selected');
  }

  // Student in Master mode should not be able to start locally.
  if (role === 'teacher') {
    if (btnStart) btnStart.addEventListener('click', start);
    if (btnReset) btnReset.addEventListener('click', reset);
  } else {
    // Student: allow entering the game immediately (movement), but keys stay hidden until teacher starts.
    try {
      if (btnStart) {
        btnStart.style.display = '';
        btnStart.textContent = '🎮 Vào trò chơi';
        btnStart.addEventListener('click', enterGame);
      }
      if (btnReset) btnReset.style.display = 'none';
    } catch (_) {}
  }

  // Listen to parent start/reset + receive question pack
  window.addEventListener('message', (ev) => {
    if (!ev || typeof ev.data !== 'object' || !ev.data) return;
    if (ev.origin !== window.location.origin) return;

    const msg = ev.data;

    if (msg.type === 'masterWebGameQuestionPack' && String(msg.game || '') === 'maze-quest') {
      studentLabel = String(msg.studentName || msg.name || '').trim() || studentLabel;
      buildFromPack(msg);

      if (role !== 'teacher' && pendingAutoStart) {
        pendingAutoStart = false;
        beginRunning();
        return;
      }

      if (statusEl) statusEl.textContent = role === 'teacher' ? 'Sẵn sàng' : 'Đang chờ giáo viên…';
      setHud();
      return;
    }

    if (msg.type === 'mazeQuest:stateUpdate') {
      const states = Array.isArray(msg.states) ? msg.states : [];
      for (const s of states) {
        const name = String(s?.name || '').trim();
        if (!name) continue;
        if (studentLabel && name === studentLabel) continue;
        // Drop stale entries older than ~10s on insert
        othersByName.set(name, {
          name,
          x: Number(s?.x) || 0,
          y: Number(s?.y) || 0,
          avatar: String(s?.avatar || '🙂'),
          keys: Number(s?.keys || 0),
          totalKeys: Number(s?.totalKeys || 0),
          score: Number(s?.score || 0),
          finished: !!s?.finished,
          ts: Number(s?.ts) || 0
        });
      }
      try { renderTeacherPlayersPanel(true); } catch { /* ignore */ }
      return;
    }

    if (msg.type === 'mazeQuest:effect') {
      const effect = String(msg.effect || '').toLowerCase();
      if (effect !== 'explosion' && effect !== 'flower') return;

      const name = String(msg.name || '').trim();
      // Avoid double-playing on the originating student (they already played it locally on close)
      if (role !== 'teacher' && name && studentLabel && name === studentLabel) return;

      const x = Number(msg.x);
      const y = Number(msg.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;

      if (effect === 'explosion') {
        if (role === 'teacher') {
          const ttlMs = Number(msg.ttlMs) || 5000;
          try { startExplosionLoop({ followSelf: false, cellX: x, cellY: y, ttlMs }); } catch (_) {}
        }
        return;
      }

      if (effect === 'flower') {
        // Teacher should see it for ~5s; student plays locally (no remote play)
        if (role === 'teacher') {
          const ttlMs = Number(msg.ttlMs) || 5000;
          try { playFlowerAtCell(x, y, { persist: false, ttlMs }); } catch (_) {}
        }
        return;
      }

      return;
    }

    if (msg.type === 'mazeQuest:previewSetVariant') {
      if (role !== 'teacher') return;
      const v = String(msg.variant || '').toLowerCase();
      if (!v) return;

      // Instant local preview: rebuild using existing pack but overriding variant.
      if (!questionPack) {
        try { requestPackFromParent(); } catch (_) {}
        return;
      }
      const cfg0 = (questionPack && typeof questionPack.config === 'object') ? questionPack.config : {};
      const nextPack = {
        ...questionPack,
        config: { ...cfg0, mazeVariant: v }
      };
      try {
        buildFromPack(nextPack);
        if (statusEl) statusEl.textContent = `Xem trước: ${v}`;
      } catch (_) {}
      return;
    }

    if (msg.type === 'mazeQuest:forceReloadPack') {
      if (role !== 'teacher') return;
      try {
        requestPackFromParent();
        if (statusEl) statusEl.textContent = 'Đã cập nhật cấu hình…';
      } catch (_) {}
      return;
    }

    if (msg.type === 'mazeQuest:teacherStartMasterAck') {
      if (role !== 'teacher') return;
      const ok = !!msg.ok;
      if (statusEl) {
        statusEl.textContent = ok ? 'Đã bắt đầu (Master)…' : `Không bắt đầu được: ${String(msg.reason || '').trim() || 'Lỗi'}`;
      }
      return;
    }

    if (msg.type === 'game:start') {
      start();
      return;
    }

    if (msg.type === 'game:reset') {
      reset();
      return;
    }

    // Optional: server can tell finish rank later
    if (msg.type === 'mazeQuest:finishRank') {
      if (finished) return;
      finish({ finishRank: Number(msg.rank) || 0 });
    }
  });

  // Role badge
  const roleBadge = document.getElementById('roleBadge');
  if (roleBadge) roleBadge.textContent = role === 'teacher' ? 'Teacher' : 'Student';

  // Load initial pack ASAP
  preloadStudentAssets();
  requestPackFromParent();

  // Watchdog: if we still have no maze/pack after a short delay, show a clear hint.
  try {
    window.setTimeout(() => {
      try {
        if (questionPack || maze) return;
        const ms = Number(masterSlideNumber) || 0;
        const here = String(window.location.origin || '').trim();
        showFatalOverlay(
          `Không nhận được dữ liệu trò chơi (master=${ms}). Hãy kiểm tra đang mở đúng địa chỉ/cổng của máy chủ (VD: ${here}).`
        );
      } catch (_) {}
    }, 2500);
  } catch (_) {}

  // Teacher: no overlay; Student: show overlay until they enter.
  if (overlay) overlay.style.display = (role === 'teacher') ? 'none' : 'flex';
  if (statusEl) statusEl.textContent = role === 'teacher' ? 'Sẵn sàng' : 'Chọn nhân vật rồi bấm “Vào trò chơi” để vào sẵn.';
  setHud();
  requestAnimationFrame(loop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
