(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 20 2 20"/><circle cx="12" cy="14" r="3"/></svg>';
  const MODAL_ID = 'geometryEditorModal';
  const STYLE_ID = 'geometryEditorStyles';
  const GRID_SIZE = 20;
  const SNAP_RADIUS = 12;

  // Quy đổi đơn vị: 1cm = 37.795px (96 DPI), 1mm = 3.7795px
  const UNIT_FACTORS = { px: 1, cm: 37.795, mm: 3.7795 };
  const getUnit = () => document.getElementById('geoUnit')?.value || 'cm';
  const pxToUnit = (px) => px / UNIT_FACTORS[getUnit()];
  const unitToPx = (val) => val * UNIT_FACTORS[getUnit()];
  const formatUnit = (px) => {
    const u = getUnit();
    const v = pxToUnit(px);
    return u === 'px' ? v.toFixed(0) + ' px' : v.toFixed(2) + ' ' + u;
  };

  const SHAPES = [
    { id: 'point', name: 'Điểm', icon: '•', pts: 1 },
    { id: 'segment', name: 'Đoạn thẳng', icon: '—', pts: 2 },
    { id: 'line', name: 'Đường thẳng', icon: '─', pts: 2 },
    { id: 'ray', name: 'Tia', icon: '→', pts: 2 },
    { id: 'vector', name: 'Vectơ', icon: '⟶', pts: 2 },
    { id: 'circle', name: 'Đường tròn', icon: '○', pts: 2 },
    { id: 'ellipse', name: 'Elip', icon: '⬭', pts: 2 },
    { id: 'arc', name: 'Cung tròn', icon: '⌒', pts: 3 },
    { id: 'triangle', name: 'Tam giác', icon: '△', pts: 3 },
    { id: 'rectangle', name: 'Hình chữ nhật', icon: '▭', pts: 2 },
    { id: 'square', name: 'Hình vuông', icon: '□', pts: 2 },
    { id: 'polygon', name: 'Đa giác', icon: '⬡', pts: -1 },
    { id: 'angle', name: 'Góc', icon: '∠', pts: 3 },
    { id: 'perpendicular', name: 'Vuông góc', icon: '⊥', pts: 3 },
    { id: 'parallel', name: 'Song song', icon: '∥', pts: 3 },
    { id: 'text', name: 'Chú thích', icon: 'A', pts: 1 },
  ];

  let currentTool = 'draw';
  let currentShape = 'segment';
  let drawingPoints = [];
  let shapes = [];
  let selectedIdx = null;
  let dragHandle = null;
  let dragStart = null;
  let canvas = null;
  let ctx2d = null;
  let insertCallback = null;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .geo-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:999999;display:none;align-items:center;justify-content:center;padding:10px}
      .geo-modal{width:min(980px,98vw);height:min(720px,94vh);background:#0f172a;border:1px solid #334155;border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
      .geo-head{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#111827;border-bottom:1px solid #334155}
      .geo-title{font-weight:900;color:#e5e7eb;font-size:14px}
      .geo-close{background:transparent;border:none;color:#e5e7eb;font-size:18px;cursor:pointer}
      .geo-body{flex:1;display:grid;grid-template-columns:150px 1fr 180px;min-height:0;overflow:hidden}
      .geo-sidebar{background:#1e293b;border-right:1px solid #334155;padding:6px;overflow-y:auto}
      .geo-shape-btn{display:flex;align-items:center;gap:5px;width:100%;padding:5px 7px;margin-bottom:2px;border:1px solid transparent;border-radius:6px;background:#0f172a;color:#e5e7eb;cursor:pointer;font-size:11px;text-align:left}
      .geo-shape-btn:hover{background:#334155;border-color:#475569}
      .geo-shape-btn.active{background:#3b82f6;border-color:#60a5fa}
      .geo-shape-icon{font-size:14px;width:18px;text-align:center}
      .geo-canvas-wrap{flex:1;position:relative;background:#fff;overflow:hidden}
      .geo-canvas{width:100%;height:100%;display:block;cursor:crosshair}
      .geo-props{background:#1e293b;border-left:1px solid #334155;padding:8px;overflow-y:auto;font-size:11px;color:#e5e7eb}
      .geo-props-title{font-weight:700;margin-bottom:6px;color:#94a3b8}
      .geo-props-row{display:flex;align-items:center;gap:4px;margin-bottom:4px}
      .geo-props-label{width:40px;color:#94a3b8;font-size:10px}
      .geo-props-input{flex:1;padding:3px 5px;border:1px solid #475569;border-radius:3px;background:#0f172a;color:#e5e7eb;font-size:10px}
      .geo-toolbar{display:flex;gap:5px;padding:5px 8px;background:#1e293b;border-bottom:1px solid #334155;flex-wrap:wrap;align-items:center}
      .geo-tool-btn{padding:4px 8px;border:1px solid #475569;border-radius:4px;background:#0f172a;color:#e5e7eb;cursor:pointer;font-size:10px}
      .geo-tool-btn:hover{background:#334155}
      .geo-tool-btn.active{background:#3b82f6;border-color:#60a5fa}
      .geo-sep{width:1px;height:18px;background:#475569;margin:0 3px}
      .geo-foot{display:flex;gap:8px;justify-content:flex-end;padding:8px 12px;background:#111827;border-top:1px solid #334155}
      .geo-btn{border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;font-size:11px}
      .geo-btn-insert{background:#10b981;color:white}
      .geo-btn-cancel{background:#334155;color:white}
      .geo-btn-clear{background:#ef4444;color:white}
      .geo-hint{font-size:10px;color:#94a3b8;padding:5px 8px;background:#0f172a;border-top:1px solid #334155}
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    ensureStyles();
    if (document.getElementById(MODAL_ID)) return;

    const overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'geo-overlay';

    const shapeBtns = SHAPES.map(s => 
      `<button type="button" class="geo-shape-btn${s.id === currentShape ? ' active' : ''}" data-shape="${s.id}">
        <span class="geo-shape-icon">${s.icon}</span><span>${s.name}</span>
      </button>`
    ).join('');

    overlay.innerHTML = `
      <div class="geo-modal" role="dialog">
        <div class="geo-head">
          <div class="geo-title">🎨 Vẽ hình học</div>
          <button type="button" class="geo-close" data-geo-close>✕</button>
        </div>
        <div class="geo-toolbar">
          <button type="button" class="geo-tool-btn active" data-tool="draw">✏️ Vẽ</button>
          <button type="button" class="geo-tool-btn" data-tool="select">🖱️ Chọn</button>
          <button type="button" class="geo-tool-btn" data-tool="delete">🗑️ Xóa</button>
          <div class="geo-sep"></div>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:3px;font-size:10px">
            <input type="checkbox" id="geoSnapGrid" checked> Lưới
          </label>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:3px;font-size:10px">
            <input type="checkbox" id="geoSnapPoint" checked> Bắt điểm
          </label>
          <div class="geo-sep"></div>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:2px;font-size:10px">
            Màu:<input type="color" id="geoStrokeColor" value="#1e40af" style="width:22px;height:18px;border:none;cursor:pointer">
          </label>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:2px;font-size:10px">
            Nét:<input type="number" id="geoStrokeWidth" value="2" min="1" max="10" style="width:36px;padding:2px;border-radius:3px;border:1px solid #475569;background:#0f172a;color:#e5e7eb;font-size:10px">
          </label>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:2px;font-size:10px">
            Tô:<input type="color" id="geoFillColor" value="#ffffff" style="width:22px;height:18px;border:none;cursor:pointer">
            <input type="checkbox" id="geoFillEnabled">
          </label>
          <div class="geo-sep"></div>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:2px;font-size:10px">
            Đơn vị:<select id="geoUnit" style="padding:2px;border-radius:3px;border:1px solid #475569;background:#0f172a;color:#e5e7eb;font-size:10px">
              <option value="cm" selected>cm</option>
              <option value="mm">mm</option>
              <option value="px">px</option>
            </select>
          </label>
          <div class="geo-sep"></div>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:3px;font-size:10px">
            <input type="checkbox" id="geoShowLength" checked> Độ dài
          </label>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:3px;font-size:10px">
            <input type="checkbox" id="geoShowAngle" checked> Góc
          </label>
          <div class="geo-sep"></div>
          <label style="color:#94a3b8;display:flex;align-items:center;gap:3px;font-size:10px">
            <input type="checkbox" id="geoShowCaption" checked> Chú thích
          </label>
          <input type="text" id="geoCaptionText" value="" placeholder="Nhập chú thích..." style="width:120px;padding:3px 5px;border-radius:3px;border:1px solid #475569;background:#0f172a;color:#e5e7eb;font-size:10px">
        </div>
        <div class="geo-body">
          <div class="geo-sidebar">${shapeBtns}</div>
          <div class="geo-canvas-wrap"><canvas class="geo-canvas" id="geoCanvas"></canvas></div>
          <div class="geo-props" id="geoProps">
            <div class="geo-props-title">Thuộc tính</div>
            <div id="geoPropsList"><div style="color:#64748b">Chọn hình để chỉnh</div></div>
          </div>
        </div>
        <div class="geo-hint" id="geoHint">💡 Click để đặt điểm. Double-click hoàn thành đa giác.</div>
        <div class="geo-foot">
          <button type="button" class="geo-btn geo-btn-clear" data-geo-clear>Xóa tất cả</button>
          <span style="flex:1"></span>
          <button type="button" class="geo-btn geo-btn-cancel" data-geo-cancel>Hủy</button>
          <button type="button" class="geo-btn geo-btn-insert" data-geo-insert>Chèn vào slide</button>
        </div>
      </div>
    `;

    overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
    overlay.querySelector('[data-geo-close]').addEventListener('click', closeModal);
    overlay.querySelector('[data-geo-cancel]').addEventListener('click', closeModal);
    overlay.querySelector('[data-geo-clear]').addEventListener('click', clearCanvas);
    overlay.querySelector('[data-geo-insert]').addEventListener('click', insertToSlide);

    // Update props when unit changes
    overlay.querySelector('#geoUnit')?.addEventListener('change', () => updateProps());

    overlay.querySelectorAll('.geo-shape-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.querySelectorAll('.geo-shape-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentShape = btn.dataset.shape;
        drawingPoints = [];
        updateHint();
        redraw();
      });
    });

    overlay.querySelectorAll('.geo-tool-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.querySelectorAll('.geo-tool-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTool = btn.dataset.tool;
        selectedIdx = null;
        dragHandle = null;
        updateHint();
        redraw();
        updateProps();
      });
    });

    document.body.appendChild(overlay);
  }

  function updateHint() {
    const el = document.getElementById('geoHint');
    if (!el) return;
    if (currentTool === 'select') {
      el.textContent = '🖱️ Click chọn hình. Kéo nút tròn để chỉnh điểm. Kéo hình để di chuyển.';
    } else if (currentTool === 'delete') {
      el.textContent = '🗑️ Click vào hình để xóa.';
    } else {
      const sh = SHAPES.find(s => s.id === currentShape);
      if (currentShape === 'polygon') el.textContent = '💡 Click nhiều điểm, double-click hoàn thành.';
      else if (currentShape === 'text') el.textContent = '💡 Click để đặt chú thích.';
      else el.textContent = `💡 Click ${sh?.pts || 2} điểm để vẽ ${sh?.name || 'hình'}.`;
    }
  }

  function openModal(callback) {
    ensureModal();
    insertCallback = callback;
    shapes = [];
    drawingPoints = [];
    selectedIdx = null;
    dragHandle = null;
    currentTool = 'draw';

    const overlay = document.getElementById(MODAL_ID);
    overlay.style.display = 'flex';
    overlay.querySelectorAll('.geo-tool-btn').forEach(b => b.classList.remove('active'));
    overlay.querySelector('[data-tool="draw"]').classList.add('active');

    canvas = document.getElementById('geoCanvas');
    const wrap = canvas.parentElement;
    canvas.width = wrap.clientWidth;
    canvas.height = wrap.clientHeight;
    ctx2d = canvas.getContext('2d');

    clearCanvas();
    setupCanvasEvents();
    updateHint();
  }

  function closeModal() {
    const overlay = document.getElementById(MODAL_ID);
    if (overlay) overlay.style.display = 'none';
    insertCallback = null;
  }

  function clearCanvas() {
    shapes = [];
    drawingPoints = [];
    selectedIdx = null;
    redraw();
    updateProps();
  }

  const getColor = () => document.getElementById('geoStrokeColor')?.value || '#1e40af';
  const getStrokeWidth = () => Number(document.getElementById('geoStrokeWidth')?.value) || 2;
  const getFillColor = () => document.getElementById('geoFillColor')?.value || '#ffffff';
  const getFillEnabled = () => document.getElementById('geoFillEnabled')?.checked || false;
  const getShowLength = () => document.getElementById('geoShowLength')?.checked ?? true;
  const getShowAngle = () => document.getElementById('geoShowAngle')?.checked ?? true;
  const getSnapGrid = () => document.getElementById('geoSnapGrid')?.checked || false;
  const getSnapPoint = () => document.getElementById('geoSnapPoint')?.checked || false;

  function snap(x, y, excludeIdx) {
    // Bắt điểm trước
    if (getSnapPoint()) {
      for (let i = 0; i < shapes.length; i++) {
        if (i === excludeIdx) continue;
        for (const p of shapes[i].points) {
          if (Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2) < SNAP_RADIUS) {
            return { x: p.x, y: p.y, snapped: true };
          }
        }
      }
    }
    // Bắt lưới
    if (getSnapGrid()) {
      return { x: Math.round(x / GRID_SIZE) * GRID_SIZE, y: Math.round(y / GRID_SIZE) * GRID_SIZE };
    }
    return { x, y };
  }

  function hitTest(x, y) {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const sh = shapes[i];
      // Test handles
      for (let j = 0; j < sh.points.length; j++) {
        const p = sh.points[j];
        if (Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2) < 8) {
          return { idx: i, handle: j };
        }
      }
      // Test shape body
      if (isNearShape(sh, x, y)) return { idx: i, handle: -1 };
    }
    return null;
  }

  function isNearShape(sh, x, y) {
    const pts = sh.points;
    if (pts.length === 0) return false;
    if (pts.length === 1) return Math.sqrt((pts[0].x - x) ** 2 + (pts[0].y - y) ** 2) < 10;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
      if (distToSeg(x, y, p1.x, p1.y, p2.x, p2.y) < 8) return true;
    }
    return false;
  }

  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
    let t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
    return Math.sqrt((px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2);
  }

  function setupCanvasEvents() {
    if (!canvas) return;

    canvas.onmousedown = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (currentTool === 'select') {
        const hit = hitTest(x, y);
        if (hit) {
          selectedIdx = hit.idx;
          dragHandle = hit.handle;
          dragStart = { x, y, pts: shapes[hit.idx].points.map(p => ({ ...p })) };
        } else {
          selectedIdx = null;
          dragHandle = null;
        }
        redraw();
        updateProps();
        return;
      }

      if (currentTool === 'delete') {
        const hit = hitTest(x, y);
        if (hit) {
          shapes.splice(hit.idx, 1);
          selectedIdx = null;
          redraw();
          updateProps();
        }
        return;
      }

      // Draw mode
      const pt = snap(x, y);

      if (currentShape === 'text') {
        const label = prompt('Nhập chú thích:', 'A');
        if (label) {
          shapes.push({ type: 'text', points: [pt], label, color: getColor(), strokeWidth: getStrokeWidth(), fill: null });
          redraw();
        }
        return;
      }

      drawingPoints.push(pt);
      const shDef = SHAPES.find(s => s.id === currentShape);
      const needed = shDef?.pts || 2;

      if (needed > 0 && drawingPoints.length >= needed) {
        addShape(currentShape, [...drawingPoints]);
        drawingPoints = [];
      }
      redraw();
    };

    canvas.onmousemove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Drag mode
      if (currentTool === 'select' && dragStart && selectedIdx !== null) {
        const dx = x - dragStart.x;
        const dy = y - dragStart.y;
        const sh = shapes[selectedIdx];

        if (dragHandle >= 0) {
          const newPt = snap(dragStart.pts[dragHandle].x + dx, dragStart.pts[dragHandle].y + dy, selectedIdx);
          sh.points[dragHandle] = newPt;
        } else {
          sh.points = dragStart.pts.map(p => ({ x: p.x + dx, y: p.y + dy }));
        }
        redraw();
        updateProps();
        return;
      }

      // Preview mode
      if (currentTool === 'draw' && drawingPoints.length > 0) {
        redraw();
        const pt = snap(x, y);
        ctx2d.save();
        ctx2d.strokeStyle = getColor();
        ctx2d.lineWidth = getStrokeWidth();
        ctx2d.setLineDash([4, 4]);
        ctx2d.globalAlpha = 0.6;
        drawShapePath(currentShape, [...drawingPoints, pt]);
        ctx2d.restore();
      }
    };

    canvas.onmouseup = () => { dragStart = null; };

    canvas.ondblclick = () => {
      if (currentTool === 'draw' && currentShape === 'polygon' && drawingPoints.length >= 3) {
        addShape('polygon', [...drawingPoints]);
        drawingPoints = [];
        redraw();
      }
    };
  }

  function addShape(type, points) {
    shapes.push({
      type, points,
      color: getColor(),
      strokeWidth: getStrokeWidth(),
      fill: getFillEnabled() ? getFillColor() : null,
      label: ''
    });
    selectedIdx = shapes.length - 1;
    updateProps();
  }

  function updateProps() {
    const list = document.getElementById('geoPropsList');
    if (!list) return;

    if (selectedIdx === null || !shapes[selectedIdx]) {
      list.innerHTML = '<div style="color:#64748b">Chọn hình để chỉnh</div>';
      return;
    }

    const sh = shapes[selectedIdx];
    const u = getUnit();
    let html = `<div style="margin-bottom:6px;font-weight:700;color:#60a5fa">${sh.type.toUpperCase()}</div>`;

    sh.points.forEach((p, i) => {
      html += `<div class="geo-props-row">
        <span class="geo-props-label">P${i + 1}</span>
        <input class="geo-props-input" type="number" step="0.1" data-pt="${i}" data-axis="x" value="${pxToUnit(p.x).toFixed(u === 'px' ? 0 : 2)}" style="width:45px">
        <input class="geo-props-input" type="number" step="0.1" data-pt="${i}" data-axis="y" value="${pxToUnit(p.y).toFixed(u === 'px' ? 0 : 2)}" style="width:45px">
        <span style="color:#64748b;font-size:9px">${u}</span>
      </div>`;
    });

    // Calculated info with editable length
    if (sh.type === 'segment' && sh.points.length >= 2) {
      const len = Math.sqrt((sh.points[1].x - sh.points[0].x) ** 2 + (sh.points[1].y - sh.points[0].y) ** 2);
      html += `<div class="geo-props-row">
        <span class="geo-props-label">Dài</span>
        <input class="geo-props-input" type="number" step="0.1" id="geoLenInput" value="${pxToUnit(len).toFixed(u === 'px' ? 0 : 2)}" style="width:50px">
        <span style="color:#64748b;font-size:9px">${u}</span>
      </div>`;
    }
    if (sh.type === 'circle' && sh.points.length >= 2) {
      const r = Math.sqrt((sh.points[1].x - sh.points[0].x) ** 2 + (sh.points[1].y - sh.points[0].y) ** 2);
      html += `<div class="geo-props-row">
        <span class="geo-props-label">R</span>
        <input class="geo-props-input" type="number" step="0.1" id="geoRadiusInput" value="${pxToUnit(r).toFixed(u === 'px' ? 0 : 2)}" style="width:50px">
        <span style="color:#64748b;font-size:9px">${u}</span>
      </div>`;
    }
    if (sh.type === 'square' && sh.points.length >= 2) {
      const side = Math.max(Math.abs(sh.points[1].x - sh.points[0].x), Math.abs(sh.points[1].y - sh.points[0].y));
      html += `<div class="geo-props-row">
        <span class="geo-props-label">Cạnh</span>
        <input class="geo-props-input" type="number" step="0.1" id="geoSideInput" value="${pxToUnit(side).toFixed(u === 'px' ? 0 : 2)}" style="width:50px">
        <span style="color:#64748b;font-size:9px">${u}</span>
      </div>`;
    }
    if (sh.type === 'rectangle' && sh.points.length >= 2) {
      const w = Math.abs(sh.points[1].x - sh.points[0].x);
      const h = Math.abs(sh.points[1].y - sh.points[0].y);
      html += `<div class="geo-props-row">
        <span class="geo-props-label">Rộng</span>
        <input class="geo-props-input" type="number" step="0.1" id="geoWidthInput" value="${pxToUnit(w).toFixed(u === 'px' ? 0 : 2)}" style="width:50px">
        <span style="color:#64748b;font-size:9px">${u}</span>
      </div>`;
      html += `<div class="geo-props-row">
        <span class="geo-props-label">Cao</span>
        <input class="geo-props-input" type="number" step="0.1" id="geoHeightInput" value="${pxToUnit(h).toFixed(u === 'px' ? 0 : 2)}" style="width:50px">
        <span style="color:#64748b;font-size:9px">${u}</span>
      </div>`;
    }

    // Label
    html += `<div class="geo-props-row" style="margin-top:6px">
      <span class="geo-props-label">Nhãn</span>
      <input class="geo-props-input" type="text" id="geoLabelInput" value="${sh.label || ''}" placeholder="AB">
    </div>`;

    list.innerHTML = html;

    // Bind events
    list.querySelectorAll('input[data-pt]').forEach(inp => {
      inp.addEventListener('change', () => {
        const pi = Number(inp.dataset.pt);
        const axis = inp.dataset.axis;
        if (sh.points[pi]) {
          sh.points[pi][axis] = unitToPx(Number(inp.value) || 0);
          redraw();
          updateProps();
        }
      });
    });

    const labelInp = document.getElementById('geoLabelInput');
    if (labelInp) {
      labelInp.addEventListener('input', () => {
        sh.label = labelInp.value;
        redraw();
      });
    }

    // Bind length/radius/side inputs
    const lenInp = document.getElementById('geoLenInput');
    if (lenInp && sh.type === 'segment' && sh.points.length >= 2) {
      lenInp.addEventListener('change', () => {
        const newLen = unitToPx(Number(lenInp.value) || 0);
        const dx = sh.points[1].x - sh.points[0].x;
        const dy = sh.points[1].y - sh.points[0].y;
        const oldLen = Math.sqrt(dx * dx + dy * dy) || 1;
        const scale = newLen / oldLen;
        sh.points[1] = { x: sh.points[0].x + dx * scale, y: sh.points[0].y + dy * scale };
        redraw();
        updateProps();
      });
    }

    const radiusInp = document.getElementById('geoRadiusInput');
    if (radiusInp && sh.type === 'circle' && sh.points.length >= 2) {
      radiusInp.addEventListener('change', () => {
        const newR = unitToPx(Number(radiusInp.value) || 0);
        const dx = sh.points[1].x - sh.points[0].x;
        const dy = sh.points[1].y - sh.points[0].y;
        const oldR = Math.sqrt(dx * dx + dy * dy) || 1;
        const scale = newR / oldR;
        sh.points[1] = { x: sh.points[0].x + dx * scale, y: sh.points[0].y + dy * scale };
        redraw();
        updateProps();
      });
    }

    const sideInp = document.getElementById('geoSideInput');
    if (sideInp && sh.type === 'square' && sh.points.length >= 2) {
      sideInp.addEventListener('change', () => {
        const newSide = unitToPx(Number(sideInp.value) || 0);
        const sx = sh.points[1].x >= sh.points[0].x ? 1 : -1;
        const sy = sh.points[1].y >= sh.points[0].y ? 1 : -1;
        sh.points[1] = { x: sh.points[0].x + newSide * sx, y: sh.points[0].y + newSide * sy };
        redraw();
        updateProps();
      });
    }

    const widthInp = document.getElementById('geoWidthInput');
    const heightInp = document.getElementById('geoHeightInput');
    if (widthInp && sh.type === 'rectangle' && sh.points.length >= 2) {
      widthInp.addEventListener('change', () => {
        const newW = unitToPx(Number(widthInp.value) || 0);
        const sx = sh.points[1].x >= sh.points[0].x ? 1 : -1;
        sh.points[1].x = sh.points[0].x + newW * sx;
        redraw();
        updateProps();
      });
    }
    if (heightInp && sh.type === 'rectangle' && sh.points.length >= 2) {
      heightInp.addEventListener('change', () => {
        const newH = unitToPx(Number(heightInp.value) || 0);
        const sy = sh.points[1].y >= sh.points[0].y ? 1 : -1;
        sh.points[1].y = sh.points[0].y + newH * sy;
        redraw();
        updateProps();
      });
    }
  }

  function redraw() {
    if (!ctx2d || !canvas) return;
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);

    // Grid
    ctx2d.save();
    ctx2d.strokeStyle = '#e2e8f0';
    ctx2d.lineWidth = 0.5;
    for (let x = 0; x < canvas.width; x += GRID_SIZE) {
      ctx2d.beginPath();
      ctx2d.moveTo(x, 0);
      ctx2d.lineTo(x, canvas.height);
      ctx2d.stroke();
    }
    for (let y = 0; y < canvas.height; y += GRID_SIZE) {
      ctx2d.beginPath();
      ctx2d.moveTo(0, y);
      ctx2d.lineTo(canvas.width, y);
      ctx2d.stroke();
    }
    ctx2d.restore();

    // Shapes
    shapes.forEach((sh, idx) => {
      ctx2d.save();
      ctx2d.strokeStyle = sh.color;
      ctx2d.fillStyle = sh.fill || 'transparent';
      ctx2d.lineWidth = sh.strokeWidth;
      ctx2d.lineCap = 'round';
      ctx2d.lineJoin = 'round';
      if (idx === selectedIdx) {
        ctx2d.shadowColor = '#3b82f6';
        ctx2d.shadowBlur = 4;
      }
      drawShapePath(sh.type, sh.points, sh);
      ctx2d.restore();

      // Hiển thị độ dài các cạnh
      if (getShowLength()) {
        drawMeasurements(sh);
      }
      
      // Hiển thị góc
      if (getShowAngle()) {
        drawAngles(sh);
      }

      // Label
      if (sh.label && sh.type !== 'text') {
        const c = getCenter(sh.points);
        ctx2d.save();
        ctx2d.font = 'bold 13px sans-serif';
        ctx2d.fillStyle = sh.color;
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'bottom';
        ctx2d.fillText(sh.label, c.x, c.y - 5);
        ctx2d.restore();
      }

      // Handles for selected
      if (idx === selectedIdx && currentTool === 'select') {
        sh.points.forEach((p, pi) => {
          ctx2d.save();
          ctx2d.fillStyle = pi === dragHandle ? '#ef4444' : '#3b82f6';
          ctx2d.beginPath();
          ctx2d.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.strokeStyle = '#fff';
          ctx2d.lineWidth = 1.5;
          ctx2d.stroke();
          ctx2d.restore();
        });
      }
    });

    // Drawing points
    drawingPoints.forEach(p => {
      ctx2d.save();
      ctx2d.fillStyle = '#ef4444';
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    });
  }

  function getCenter(pts) {
    if (!pts.length) return { x: 0, y: 0 };
    const sum = pts.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
    return { x: sum.x / pts.length, y: sum.y / pts.length };
  }

  /**
   * Vẽ độ dài các cạnh lên hình
   */
  function drawMeasurements(sh) {
    const pts = sh.points;
    if (!pts || pts.length < 2) return;
    
    ctx2d.save();
    ctx2d.font = 'bold 11px sans-serif';
    ctx2d.fillStyle = '#0369a1';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    
    // Segment, line, ray, vector: 1 cạnh
    if (['segment', 'line', 'ray', 'vector'].includes(sh.type) && pts.length >= 2) {
      const len = Math.sqrt((pts[1].x - pts[0].x) ** 2 + (pts[1].y - pts[0].y) ** 2);
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      // Offset text lên trên đường
      const ox = -Math.sin(angle) * 12;
      const oy = Math.cos(angle) * 12;
      ctx2d.fillText(formatUnit(len), mx + ox, my + oy);
    }
    
    // Circle: bán kính
    if (sh.type === 'circle' && pts.length >= 2) {
      const r = Math.sqrt((pts[1].x - pts[0].x) ** 2 + (pts[1].y - pts[0].y) ** 2);
      ctx2d.fillText('R=' + formatUnit(r), pts[0].x, pts[0].y - r - 10);
    }
    
    // Rectangle, square
    if (['rectangle', 'square'].includes(sh.type) && pts.length >= 2) {
      const w = Math.abs(pts[1].x - pts[0].x);
      const h = Math.abs(pts[1].y - pts[0].y);
      const minX = Math.min(pts[0].x, pts[1].x);
      const minY = Math.min(pts[0].y, pts[1].y);
      // Chiều rộng (trên)
      ctx2d.fillText(formatUnit(w), minX + w / 2, minY - 8);
      // Chiều cao (trái)
      ctx2d.save();
      ctx2d.translate(minX - 8, minY + h / 2);
      ctx2d.rotate(-Math.PI / 2);
      ctx2d.fillText(formatUnit(h), 0, 0);
      ctx2d.restore();
    }
    
    // Triangle, polygon: các cạnh
    if (['triangle', 'polygon'].includes(sh.type) && pts.length >= 3) {
      for (let i = 0; i < pts.length; i++) {
        const p1 = pts[i];
        const p2 = pts[(i + 1) % pts.length];
        const len = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const ox = -Math.sin(angle) * 10;
        const oy = Math.cos(angle) * 10;
        ctx2d.fillText(formatUnit(len), mx + ox, my + oy);
      }
    }
    
    ctx2d.restore();
  }

  /**
   * Vẽ góc lên hình
   */
  function drawAngles(sh) {
    const pts = sh.points;
    if (!pts) return;
    
    ctx2d.save();
    ctx2d.font = 'bold 10px sans-serif';
    ctx2d.fillStyle = '#dc2626';
    ctx2d.strokeStyle = '#dc2626';
    ctx2d.lineWidth = 1;
    
    // Angle shape: hiển thị góc đo
    if (sh.type === 'angle' && pts.length >= 3) {
      const a1 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      const a2 = Math.atan2(pts[2].y - pts[0].y, pts[2].x - pts[0].x);
      let angle = (a2 - a1) * 180 / Math.PI;
      if (angle < 0) angle += 360;
      if (angle > 180) angle = 360 - angle;
      const midAngle = (a1 + a2) / 2;
      ctx2d.fillText(angle.toFixed(1) + '°', pts[0].x + Math.cos(midAngle) * 40, pts[0].y + Math.sin(midAngle) * 40);
    }
    
    // Triangle: các góc
    if (sh.type === 'triangle' && pts.length >= 3) {
      for (let i = 0; i < 3; i++) {
        const p0 = pts[(i + 2) % 3]; // điểm trước
        const p1 = pts[i];           // đỉnh góc
        const p2 = pts[(i + 1) % 3]; // điểm sau
        const a1 = Math.atan2(p0.y - p1.y, p0.x - p1.x);
        const a2 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        let angle = Math.abs(a2 - a1) * 180 / Math.PI;
        if (angle > 180) angle = 360 - angle;
        // Vẽ cung góc nhỏ
        ctx2d.beginPath();
        ctx2d.arc(p1.x, p1.y, 15, Math.min(a1, a2), Math.max(a1, a2));
        ctx2d.stroke();
        // Text góc
        const midAngle = (a1 + a2) / 2;
        ctx2d.fillText(angle.toFixed(0) + '°', p1.x + Math.cos(midAngle) * 25, p1.y + Math.sin(midAngle) * 25);
      }
    }
    
    // Polygon: các góc (nếu < 8 đỉnh)
    if (sh.type === 'polygon' && pts.length >= 3 && pts.length <= 8) {
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[(i - 1 + pts.length) % pts.length];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % pts.length];
        const a1 = Math.atan2(p0.y - p1.y, p0.x - p1.x);
        const a2 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        let angle = Math.abs(a2 - a1) * 180 / Math.PI;
        if (angle > 180) angle = 360 - angle;
        const midAngle = (a1 + a2) / 2;
        ctx2d.fillText(angle.toFixed(0) + '°', p1.x + Math.cos(midAngle) * 20, p1.y + Math.sin(midAngle) * 20);
      }
    }
    
    // Rectangle/square: đánh dấu góc vuông
    if (['rectangle', 'square'].includes(sh.type) && pts.length >= 2) {
      // Chuẩn hóa tọa độ để xử lý mọi hướng vẽ
      const minX = Math.min(pts[0].x, pts[1].x);
      const maxX = Math.max(pts[0].x, pts[1].x);
      const minY = Math.min(pts[0].y, pts[1].y);
      const maxY = Math.max(pts[0].y, pts[1].y);
      const corners = [
        { x: minX, y: minY, dx: 1, dy: 1 },   // top-left
        { x: maxX, y: minY, dx: -1, dy: 1 },  // top-right
        { x: maxX, y: maxY, dx: -1, dy: -1 }, // bottom-right
        { x: minX, y: maxY, dx: 1, dy: -1 }   // bottom-left
      ];
      ctx2d.strokeStyle = sh.color || '#1e40af';
      corners.forEach(c => {
        // Ký hiệu góc vuông
        const size = 8;
        ctx2d.beginPath();
        ctx2d.moveTo(c.x + c.dx * size, c.y);
        ctx2d.lineTo(c.x + c.dx * size, c.y + c.dy * size);
        ctx2d.lineTo(c.x, c.y + c.dy * size);
        ctx2d.stroke();
      });
    }
    
    ctx2d.restore();
  }

  function drawShapePath(type, pts, sh) {
    if (!pts || !pts.length) return;

    switch (type) {
      case 'text':
        ctx2d.font = `bold ${14 + (sh?.strokeWidth || 2) * 2}px sans-serif`;
        ctx2d.fillStyle = sh?.color || getColor();
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(sh?.label || 'A', pts[0].x, pts[0].y);
        break;

      case 'point':
        ctx2d.beginPath();
        ctx2d.arc(pts[0].x, pts[0].y, 4 + (sh?.strokeWidth || 2), 0, Math.PI * 2);
        ctx2d.fill();
        break;

      case 'segment':
        if (pts.length >= 2) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[0].x, pts[0].y);
          ctx2d.lineTo(pts[1].x, pts[1].y);
          ctx2d.stroke();
        }
        break;

      case 'line':
        if (pts.length >= 2) {
          const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
          const len = Math.sqrt(dx * dx + dy * dy);
          if (len > 0) {
            const ux = dx / len, uy = dy / len;
            ctx2d.beginPath();
            ctx2d.moveTo(pts[0].x - ux * 2000, pts[0].y - uy * 2000);
            ctx2d.lineTo(pts[0].x + ux * 2000, pts[0].y + uy * 2000);
            ctx2d.stroke();
          }
        }
        break;

      case 'ray':
        if (pts.length >= 2) {
          const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
          const len = Math.sqrt(dx * dx + dy * dy);
          if (len > 0) {
            ctx2d.beginPath();
            ctx2d.moveTo(pts[0].x, pts[0].y);
            ctx2d.lineTo(pts[0].x + dx / len * 2000, pts[0].y + dy / len * 2000);
            ctx2d.stroke();
          }
        }
        break;

      case 'vector':
        if (pts.length >= 2) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[0].x, pts[0].y);
          ctx2d.lineTo(pts[1].x, pts[1].y);
          ctx2d.stroke();
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const hl = 12 + (sh?.strokeWidth || 2) * 2;
          ctx2d.beginPath();
          ctx2d.moveTo(pts[1].x, pts[1].y);
          ctx2d.lineTo(pts[1].x - hl * Math.cos(angle - 0.4), pts[1].y - hl * Math.sin(angle - 0.4));
          ctx2d.moveTo(pts[1].x, pts[1].y);
          ctx2d.lineTo(pts[1].x - hl * Math.cos(angle + 0.4), pts[1].y - hl * Math.sin(angle + 0.4));
          ctx2d.stroke();
        }
        break;

      case 'circle':
        if (pts.length >= 2) {
          const r = Math.sqrt((pts[1].x - pts[0].x) ** 2 + (pts[1].y - pts[0].y) ** 2);
          ctx2d.beginPath();
          ctx2d.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
          if (sh?.fill) ctx2d.fill();
          ctx2d.stroke();
        }
        break;

      case 'ellipse':
        if (pts.length >= 2) {
          const rx = Math.abs(pts[1].x - pts[0].x) || 1;
          const ry = Math.abs(pts[1].y - pts[0].y) || 1;
          ctx2d.beginPath();
          ctx2d.ellipse(pts[0].x, pts[0].y, rx, ry, 0, 0, Math.PI * 2);
          if (sh?.fill) ctx2d.fill();
          ctx2d.stroke();
        }
        break;

      case 'arc':
        if (pts.length >= 3) {
          const r = Math.sqrt((pts[1].x - pts[0].x) ** 2 + (pts[1].y - pts[0].y) ** 2);
          const a1 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const a2 = Math.atan2(pts[2].y - pts[0].y, pts[2].x - pts[0].x);
          ctx2d.beginPath();
          ctx2d.arc(pts[0].x, pts[0].y, r, a1, a2);
          ctx2d.stroke();
        }
        break;

      case 'triangle':
        if (pts.length >= 3) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[0].x, pts[0].y);
          ctx2d.lineTo(pts[1].x, pts[1].y);
          ctx2d.lineTo(pts[2].x, pts[2].y);
          ctx2d.closePath();
          if (sh?.fill) ctx2d.fill();
          ctx2d.stroke();
        }
        break;

      case 'rectangle':
        if (pts.length >= 2) {
          const w = pts[1].x - pts[0].x, h = pts[1].y - pts[0].y;
          if (sh?.fill) ctx2d.fillRect(pts[0].x, pts[0].y, w, h);
          ctx2d.strokeRect(pts[0].x, pts[0].y, w, h);
        }
        break;

      case 'square':
        if (pts.length >= 2) {
          const side = Math.max(Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y));
          const sx = pts[1].x >= pts[0].x ? 1 : -1;
          const sy = pts[1].y >= pts[0].y ? 1 : -1;
          if (sh?.fill) ctx2d.fillRect(pts[0].x, pts[0].y, side * sx, side * sy);
          ctx2d.strokeRect(pts[0].x, pts[0].y, side * sx, side * sy);
        }
        break;

      case 'polygon':
        if (pts.length >= 3) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx2d.lineTo(pts[i].x, pts[i].y);
          ctx2d.closePath();
          if (sh?.fill) ctx2d.fill();
          ctx2d.stroke();
        }
        break;

      case 'angle':
        if (pts.length >= 3) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[1].x, pts[1].y);
          ctx2d.lineTo(pts[0].x, pts[0].y);
          ctx2d.lineTo(pts[2].x, pts[2].y);
          ctx2d.stroke();
          const a1 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const a2 = Math.atan2(pts[2].y - pts[0].y, pts[2].x - pts[0].x);
          ctx2d.beginPath();
          ctx2d.arc(pts[0].x, pts[0].y, 25, a1, a2);
          ctx2d.stroke();
        }
        break;

      case 'perpendicular':
        if (pts.length >= 3) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[0].x, pts[0].y);
          ctx2d.lineTo(pts[1].x, pts[1].y);
          ctx2d.stroke();
          const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
          const len = Math.sqrt(dx * dx + dy * dy);
          if (len > 0) {
            const px = -dy / len * 100, py = dx / len * 100;
            ctx2d.beginPath();
            ctx2d.moveTo(pts[2].x - px, pts[2].y - py);
            ctx2d.lineTo(pts[2].x + px, pts[2].y + py);
            ctx2d.stroke();
            ctx2d.strokeRect(pts[2].x - 5, pts[2].y - 5, 10, 10);
          }
        }
        break;

      case 'parallel':
        if (pts.length >= 3) {
          ctx2d.beginPath();
          ctx2d.moveTo(pts[0].x, pts[0].y);
          ctx2d.lineTo(pts[1].x, pts[1].y);
          ctx2d.stroke();
          const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
          ctx2d.beginPath();
          ctx2d.moveTo(pts[2].x - dx, pts[2].y - dy);
          ctx2d.lineTo(pts[2].x + dx, pts[2].y + dy);
          ctx2d.stroke();
        }
        break;
    }
  }

  function insertToSlide() {
    if (!canvas || shapes.length === 0) {
      alert('Chưa vẽ hình nào!');
      return;
    }
    selectedIdx = null;
    
    // Xuất hình không có grid - tạo canvas mới chỉ có shapes
    const exportCanvas = document.createElement('canvas');
    
    // Tính bounding box thực tế của tất cả shapes
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    
    shapes.forEach(sh => {
      const pts = sh.points || [];
      const sw = sh.strokeWidth || 2;
      
      // Tính bounds dựa trên loại shape
      let bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      
      switch (sh.type) {
        case 'circle':
          if (pts.length >= 2) {
            const cx = pts[0].x, cy = pts[0].y;
            const r = Math.hypot(pts[1].x - cx, pts[1].y - cy);
            bounds.minX = cx - r;
            bounds.minY = cy - r;
            bounds.maxX = cx + r;
            bounds.maxY = cy + r;
          }
          break;
        case 'ellipse':
          if (pts.length >= 2) {
            const cx = (pts[0].x + pts[1].x) / 2;
            const cy = (pts[0].y + pts[1].y) / 2;
            const rx = Math.abs(pts[1].x - pts[0].x) / 2;
            const ry = Math.abs(pts[1].y - pts[0].y) / 2;
            bounds.minX = cx - rx;
            bounds.minY = cy - ry;
            bounds.maxX = cx + rx;
            bounds.maxY = cy + ry;
          }
          break;
        case 'triangle':
          if (pts.length >= 2) {
            const x1 = pts[0].x, y1 = pts[0].y;
            const x2 = pts[1].x, y2 = pts[1].y;
            const mx = (x1 + x2) / 2;
            bounds.minX = Math.min(x1, x2, mx);
            bounds.minY = Math.min(y1, y2);
            bounds.maxX = Math.max(x1, x2, mx);
            bounds.maxY = Math.max(y1, y2);
          }
          break;
        case 'arc':
          if (pts.length >= 3) {
            const cx = pts[0].x, cy = pts[0].y;
            const r = Math.hypot(pts[1].x - cx, pts[1].y - cy);
            bounds.minX = cx - r;
            bounds.minY = cy - r;
            bounds.maxX = cx + r;
            bounds.maxY = cy + r;
          }
          break;
        case 'square':
          if (pts.length >= 2) {
            const side = Math.max(Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y));
            const sx = pts[1].x >= pts[0].x ? 1 : -1;
            const sy = pts[1].y >= pts[0].y ? 1 : -1;
            const x = sx > 0 ? pts[0].x : pts[0].x - side;
            const y = sy > 0 ? pts[0].y : pts[0].y - side;
            bounds.minX = x;
            bounds.minY = y;
            bounds.maxX = x + side;
            bounds.maxY = y + side;
          }
          break;
        case 'arrow':
        case 'ray':
        case 'vector':
          if (pts.length >= 2) {
            pts.forEach(pt => {
              bounds.minX = Math.min(bounds.minX, pt.x);
              bounds.minY = Math.min(bounds.minY, pt.y);
              bounds.maxX = Math.max(bounds.maxX, pt.x);
              bounds.maxY = Math.max(bounds.maxY, pt.y);
            });
            // Thêm không gian cho đầu mũi tên
            bounds.minX -= 15; bounds.minY -= 15;
            bounds.maxX += 15; bounds.maxY += 15;
          }
          break;
        case 'text':
          if (pts.length >= 1 && sh.text) {
            const fontSize = sh.fontSize || 16;
            const textWidth = sh.text.length * fontSize * 0.6;
            bounds.minX = pts[0].x;
            bounds.minY = pts[0].y - fontSize;
            bounds.maxX = pts[0].x + textWidth;
            bounds.maxY = pts[0].y + 5;
          }
          break;
        default:
          // Các shape khác: dùng điểm trực tiếp
          pts.forEach(pt => {
            bounds.minX = Math.min(bounds.minX, pt.x);
            bounds.minY = Math.min(bounds.minY, pt.y);
            bounds.maxX = Math.max(bounds.maxX, pt.x);
            bounds.maxY = Math.max(bounds.maxY, pt.y);
          });
      }
      
      // Thêm stroke width vào bounds
      bounds.minX -= sw;
      bounds.minY -= sw;
      bounds.maxX += sw;
      bounds.maxY += sw;
      
      minX = Math.min(minX, bounds.minX);
      minY = Math.min(minY, bounds.minY);
      maxX = Math.max(maxX, bounds.maxX);
      maxY = Math.max(maxY, bounds.maxY);
    });
    
    // Thêm padding cho text thông số (độ dài, góc)
    const showLength = document.getElementById('geoShowLength')?.checked ?? true;
    const showAngle = document.getElementById('geoShowAngle')?.checked ?? true;
    const measurePadding = (showLength || showAngle) ? 20 : 5;
    
    minX = Math.max(0, minX - measurePadding);
    minY = Math.max(0, minY - measurePadding);
    maxX = Math.min(canvas.width, maxX + measurePadding);
    maxY = Math.min(canvas.height, maxY + measurePadding);
    
    const cropW = maxX - minX;
    const cropH = maxY - minY;
    
    if (cropW <= 0 || cropH <= 0) {
      alert('Không có hình để xuất!');
      return;
    }
    
    exportCanvas.width = cropW;
    exportCanvas.height = cropH;
    const expCtx = exportCanvas.getContext('2d');
    
    // Nền trong suốt
    expCtx.clearRect(0, 0, cropW, cropH);
    
    // Vẽ shapes (không grid)
    expCtx.translate(-minX, -minY);
    
    shapes.forEach((sh) => {
      expCtx.save();
      expCtx.strokeStyle = sh.color;
      expCtx.fillStyle = sh.fill || 'transparent';
      expCtx.lineWidth = sh.strokeWidth;
      expCtx.lineCap = 'round';
      expCtx.lineJoin = 'round';
      drawShapePathToCtx(expCtx, sh.type, sh.points, sh);
      expCtx.restore();
      
      // Vẽ thông số nếu được bật
      if (showLength) {
        drawMeasurementsToCtx(expCtx, sh);
      }
      if (showAngle) {
        drawAnglesToCtx(expCtx, sh);
      }
    });
    
    const dataUrl = exportCanvas.toDataURL('image/png');
    
    // Lấy thông tin caption
    const showCaption = document.getElementById('geoShowCaption')?.checked !== false;
    const captionText = document.getElementById('geoCaptionText')?.value || '';
    
    if (typeof insertCallback === 'function') {
      insertCallback(dataUrl, cropW, cropH, showCaption ? captionText : null);
    }
    closeModal();
  }
  
  // Vẽ shape vào context chỉ định
  function drawShapePathToCtx(ctx, type, pts, sh) {
    if (!pts || !pts.length) return;
    switch (type) {
      case 'line':
        if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
        }
        break;
      case 'freehand':
        if (pts.length >= 1) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
        break;
      case 'rect':
      case 'rectangle':
        if (pts.length >= 2) {
          const x = Math.min(pts[0].x, pts[1].x);
          const y = Math.min(pts[0].y, pts[1].y);
          const w = Math.abs(pts[1].x - pts[0].x);
          const h = Math.abs(pts[1].y - pts[0].y);
          if (sh.fill && sh.fill !== 'transparent') ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);
        }
        break;
      case 'square':
        if (pts.length >= 2) {
          const side = Math.max(Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y));
          const sx = pts[1].x >= pts[0].x ? 1 : -1;
          const sy = pts[1].y >= pts[0].y ? 1 : -1;
          const x = sx > 0 ? pts[0].x : pts[0].x - side;
          const y = sy > 0 ? pts[0].y : pts[0].y - side;
          if (sh.fill && sh.fill !== 'transparent') ctx.fillRect(x, y, side, side);
          ctx.strokeRect(x, y, side, side);
        }
        break;
      case 'circle':
        if (pts.length >= 2) {
          const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
          const r = Math.hypot(dx, dy);
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
          if (sh.fill && sh.fill !== 'transparent') ctx.fill();
          ctx.stroke();
        }
        break;
      case 'ellipse':
        if (pts.length >= 2) {
          const cx = (pts[0].x + pts[1].x) / 2;
          const cy = (pts[0].y + pts[1].y) / 2;
          const rx = Math.abs(pts[1].x - pts[0].x) / 2;
          const ry = Math.abs(pts[1].y - pts[0].y) / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          if (sh.fill && sh.fill !== 'transparent') ctx.fill();
          ctx.stroke();
        }
        break;
      case 'triangle':
        if (pts.length >= 2) {
          const x1 = pts[0].x, y1 = pts[0].y;
          const x2 = pts[1].x, y2 = pts[1].y;
          const mx = (x1 + x2) / 2;
          ctx.beginPath();
          ctx.moveTo(mx, y1);
          ctx.lineTo(x1, y2);
          ctx.lineTo(x2, y2);
          ctx.closePath();
          if (sh.fill && sh.fill !== 'transparent') ctx.fill();
          ctx.stroke();
        }
        break;
      case 'polygon':
        if (pts.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.closePath();
          if (sh.fill && sh.fill !== 'transparent') ctx.fill();
          ctx.stroke();
        }
        break;
      case 'arrow':
        if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
          // Đầu mũi tên
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const headLen = 12;
          ctx.beginPath();
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x - headLen * Math.cos(angle - Math.PI / 6), pts[1].y - headLen * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x - headLen * Math.cos(angle + Math.PI / 6), pts[1].y - headLen * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
        break;
      case 'arc':
        if (pts.length >= 3) {
          const [p0, p1, p2] = pts;
          const cx = p0.x, cy = p0.y;
          const r = Math.hypot(p1.x - cx, p1.y - cy);
          const a1 = Math.atan2(p1.y - cy, p1.x - cx);
          const a2 = Math.atan2(p2.y - cy, p2.x - cx);
          ctx.beginPath();
          ctx.arc(cx, cy, r, a1, a2);
          ctx.stroke();
        }
        break;
      case 'text':
        if (pts.length >= 1 && sh.text) {
          ctx.font = `${sh.fontSize || 16}px sans-serif`;
          ctx.fillStyle = sh.color;
          ctx.fillText(sh.text, pts[0].x, pts[0].y);
        }
        break;
      case 'parallel':
        if (pts.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
          const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
          ctx.beginPath();
          ctx.moveTo(pts[2].x - dx, pts[2].y - dy);
          ctx.lineTo(pts[2].x + dx, pts[2].y + dy);
          ctx.stroke();
        }
        break;
      case 'point':
        if (pts.length >= 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'segment':
        if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
        }
        break;
      case 'ray':
        if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
          // Mũi tên ở đầu ray
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const headLen = 10;
          ctx.beginPath();
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x - headLen * Math.cos(angle - Math.PI / 7), pts[1].y - headLen * Math.sin(angle - Math.PI / 7));
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x - headLen * Math.cos(angle + Math.PI / 7), pts[1].y - headLen * Math.sin(angle + Math.PI / 7));
          ctx.stroke();
        }
        break;
      case 'vector':
        if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
          // Mũi tên
          const vAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const vHeadLen = 12;
          ctx.beginPath();
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x - vHeadLen * Math.cos(vAngle - Math.PI / 6), pts[1].y - vHeadLen * Math.sin(vAngle - Math.PI / 6));
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x - vHeadLen * Math.cos(vAngle + Math.PI / 6), pts[1].y - vHeadLen * Math.sin(vAngle + Math.PI / 6));
          ctx.stroke();
        }
        break;
      case 'angle':
        if (pts.length >= 3) {
          // Vẽ 2 cạnh của góc
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[2].x, pts[2].y);
          ctx.stroke();
          // Vẽ cung góc
          const a1 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          const a2 = Math.atan2(pts[2].y - pts[0].y, pts[2].x - pts[0].x);
          const arcR = 20;
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, arcR, a1, a2);
          ctx.stroke();
        }
        break;
      case 'perpendicular':
        if (pts.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
          // Vẽ đường vuông góc qua điểm thứ 3
          const pdx = pts[1].x - pts[0].x, pdy = pts[1].y - pts[0].y;
          const pLen = Math.hypot(pdx, pdy);
          const nx = -pdy / pLen, ny = pdx / pLen;
          ctx.beginPath();
          ctx.moveTo(pts[2].x - nx * pLen / 2, pts[2].y - ny * pLen / 2);
          ctx.lineTo(pts[2].x + nx * pLen / 2, pts[2].y + ny * pLen / 2);
          ctx.stroke();
          // Vẽ dấu vuông góc
          const sqSize = 8;
          ctx.strokeRect(pts[2].x - sqSize / 2, pts[2].y - sqSize / 2, sqSize, sqSize);
        }
        break;
    }
  }

  // Vẽ thông số độ dài vào context xuất
  function drawMeasurementsToCtx(ctx, sh) {
    const pts = sh.points;
    if (!pts || pts.length < 2) return;
    
    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#0369a1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    if (['segment', 'line', 'ray', 'vector'].includes(sh.type) && pts.length >= 2) {
      const len = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      const ox = -Math.sin(angle) * 12;
      const oy = Math.cos(angle) * 12;
      ctx.fillText(formatUnit(len), mx + ox, my + oy);
    }
    
    if (sh.type === 'circle' && pts.length >= 2) {
      const r = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      ctx.fillText('R=' + formatUnit(r), pts[0].x, pts[0].y - r - 10);
    }
    
    if (['rectangle', 'square'].includes(sh.type) && pts.length >= 2) {
      const w = Math.abs(pts[1].x - pts[0].x);
      const h = Math.abs(pts[1].y - pts[0].y);
      const minX = Math.min(pts[0].x, pts[1].x);
      const minY = Math.min(pts[0].y, pts[1].y);
      ctx.fillText(formatUnit(w), minX + w / 2, minY - 8);
      ctx.save();
      ctx.translate(minX - 8, minY + h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(formatUnit(h), 0, 0);
      ctx.restore();
    }
    
    // Tam giác: tính 3 đỉnh thực tế từ 2 điểm gốc
    if (sh.type === 'triangle' && pts.length >= 2) {
      const x1 = pts[0].x, y1 = pts[0].y;
      const x2 = pts[1].x, y2 = pts[1].y;
      const mx = (x1 + x2) / 2;
      // 3 đỉnh thực tế: đỉnh trên (mx, y1), góc dưới trái (x1, y2), góc dưới phải (x2, y2)
      const triPts = [
        { x: mx, y: y1 },
        { x: x1, y: y2 },
        { x: x2, y: y2 }
      ];
      for (let i = 0; i < 3; i++) {
        const p1 = triPts[i];
        const p2 = triPts[(i + 1) % 3];
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const mx2 = (p1.x + p2.x) / 2;
        const my2 = (p1.y + p2.y) / 2;
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const ox = -Math.sin(angle) * 10;
        const oy = Math.cos(angle) * 10;
        ctx.fillText(formatUnit(len), mx2 + ox, my2 + oy);
      }
    }
    
    // Đa giác: dùng điểm trực tiếp
    if (sh.type === 'polygon' && pts.length >= 3) {
      for (let i = 0; i < pts.length; i++) {
        const p1 = pts[i];
        const p2 = pts[(i + 1) % pts.length];
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const ox = -Math.sin(angle) * 10;
        const oy = Math.cos(angle) * 10;
        ctx.fillText(formatUnit(len), mx + ox, my + oy);
      }
    }
    
    ctx.restore();
  }

  // Vẽ thông số góc vào context xuất
  function drawAnglesToCtx(ctx, sh) {
    const pts = sh.points;
    if (!pts) return;
    
    ctx.save();
    ctx.font = 'bold 10px sans-serif';
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1;
    
    if (sh.type === 'angle' && pts.length >= 3) {
      const a1 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      const a2 = Math.atan2(pts[2].y - pts[0].y, pts[2].x - pts[0].x);
      let angle = (a2 - a1) * 180 / Math.PI;
      if (angle < 0) angle += 360;
      if (angle > 180) angle = 360 - angle;
      const midAngle = (a1 + a2) / 2;
      ctx.fillText(angle.toFixed(1) + '°', pts[0].x + Math.cos(midAngle) * 40, pts[0].y + Math.sin(midAngle) * 40);
    }
    
    // Tam giác: tính 3 đỉnh thực tế từ 2 điểm gốc
    if (sh.type === 'triangle' && pts.length >= 2) {
      const x1 = pts[0].x, y1 = pts[0].y;
      const x2 = pts[1].x, y2 = pts[1].y;
      const mx = (x1 + x2) / 2;
      const triPts = [
        { x: mx, y: y1 },
        { x: x1, y: y2 },
        { x: x2, y: y2 }
      ];
      for (let i = 0; i < 3; i++) {
        const p0 = triPts[(i + 2) % 3];
        const p1 = triPts[i];
        const p2 = triPts[(i + 1) % 3];
        const a1 = Math.atan2(p0.y - p1.y, p0.x - p1.x);
        const a2 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        let angle = Math.abs(a2 - a1) * 180 / Math.PI;
        if (angle > 180) angle = 360 - angle;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 15, Math.min(a1, a2), Math.max(a1, a2));
        ctx.stroke();
        const midAngle = (a1 + a2) / 2;
        ctx.fillText(angle.toFixed(0) + '°', p1.x + Math.cos(midAngle) * 25, p1.y + Math.sin(midAngle) * 25);
      }
    }
    
    if (['rectangle', 'square'].includes(sh.type) && pts.length >= 2) {
      // Chuẩn hóa tọa độ để xử lý mọi hướng vẽ
      const minX = Math.min(pts[0].x, pts[1].x);
      const maxX = Math.max(pts[0].x, pts[1].x);
      const minY = Math.min(pts[0].y, pts[1].y);
      const maxY = Math.max(pts[0].y, pts[1].y);
      const corners = [
        { x: minX, y: minY, dx: 1, dy: 1 },   // top-left
        { x: maxX, y: minY, dx: -1, dy: 1 },  // top-right
        { x: maxX, y: maxY, dx: -1, dy: -1 }, // bottom-right
        { x: minX, y: maxY, dx: 1, dy: -1 }   // bottom-left
      ];
      ctx.strokeStyle = sh.color || '#1e40af';
      corners.forEach(c => {
        const size = 8;
        ctx.beginPath();
        ctx.moveTo(c.x + c.dx * size, c.y);
        ctx.lineTo(c.x + c.dx * size, c.y + c.dy * size);
        ctx.lineTo(c.x, c.y + c.dy * size);
        ctx.stroke();
      });
    }
    
    ctx.restore();
  }

  S.registerEditorTool({
    id: 'insert.geometry',
    row: 1,
    group: 'Insert',
    order: 86,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Vẽ hình học (Paint)', label: 'Paint', iconSvg: ICON });
      btn.addEventListener('click', () => {
        openModal((dataUrl, imgW, imgH, caption) => {
          if (!ctx || typeof ctx.add !== 'function') return;
          
          // Add image element
          const id = ctx.add('image', { objectFit: 'contain' });
          
          // Set URL to the data URL
          try {
            const d = ctx.design;
            const pages = Array.isArray(d?.pages) ? d.pages : [];
            const pi = Number.isFinite(Number(d?.activePage)) ? Number(d.activePage) : 0;
            const els = Array.isArray(pages[pi]?.elements) ? pages[pi].elements : (Array.isArray(d?.elements) ? d.elements : []);
            const el = els.find((e) => String(e?.id) === String(id));
            if (el && typeof el === 'object') {
              el.url = dataUrl;
              if (imgW) el.width = imgW;
              if (imgH) el.height = imgH;
              if (caption) {
                el.caption = caption;
                el.showCaption = true;
              }
            }
          } catch (_) {}
          
          try { ctx.notifyUiChanged(true); } catch (_) {}
        });
      });
      host.appendChild(btn);
    }
  });

  window.GeometryEditorModule = { open: openModal, close: closeModal };
})();
