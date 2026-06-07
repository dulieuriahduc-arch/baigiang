(function () {
  'use strict';

  const qs = new URLSearchParams(window.location.search);
  const token = String(qs.get('token') || '').trim();

  const elIntroType = document.getElementById('introType');
  const elVideoBox = document.getElementById('videoBox');
  const elVideoFile = document.getElementById('videoFile');

  const elTitleText = document.getElementById('titleText');
  const elSubText = document.getElementById('subText');
  const elTitleColor = document.getElementById('titleColor');
  const elAccentColor = document.getElementById('accentColor');

  const elEffectTitle = document.getElementById('effectTitle');
  const elEffectSub = document.getElementById('effectSub');
  const elEffectBg = document.getElementById('effectBg');
  const elEffectList = document.getElementById('effectList');
  const elFxOnBg = document.getElementById('fxOnBg');
  const elFxOnTitle = document.getElementById('fxOnTitle');
  const elFxOnSub = document.getElementById('fxOnSub');

  const btnFxTargetTitle = document.getElementById('fxTargetTitle');
  const btnFxTargetSub = document.getElementById('fxTargetSub');
  const btnFxTargetBg = document.getElementById('fxTargetBg');
  const curFxTitle = document.getElementById('curFxTitle');
  const curFxSub = document.getElementById('curFxSub');
  const curFxBg = document.getElementById('curFxBg');

  const elDuration = document.getElementById('duration');
  const elFps = document.getElementById('fps');
  const elBgMode = document.getElementById('bgMode');
  const elBgColor = document.getElementById('bgColor');

  const elShapeType = document.getElementById('shapeType');
  const btnAddShape = document.getElementById('btnAddShape');
  const elObjectList = document.getElementById('objectList');
  const btnObjUp = document.getElementById('btnObjUp');
  const btnObjDown = document.getElementById('btnObjDown');
  const btnDeleteObj = document.getElementById('btnDeleteObj');
  const elObjProps = document.getElementById('objProps');

  const btnAlignLeft = document.getElementById('btnAlignLeft');
  const btnAlignCenterX = document.getElementById('btnAlignCenterX');
  const btnAlignRight = document.getElementById('btnAlignRight');
  const btnAlignTop = document.getElementById('btnAlignTop');
  const btnAlignCenterY = document.getElementById('btnAlignCenterY');
  const btnAlignBottom = document.getElementById('btnAlignBottom');

  const btnMake = document.getElementById('btnMake');
  const btnInsert = document.getElementById('btnInsert');
  const btnClose = document.getElementById('btnClose');

  const statusEl = document.getElementById('status');
  const downloadEl = document.getElementById('download');

  const canvas = document.getElementById('cv');
  const ctx = canvas.getContext('2d', { alpha: true });

  let lastBlob = null;
  let lastMeta = null;

  let bgVideo = null; // HTMLVideoElement
  let bgVideoUrl = '';

  let activeFxTarget = 'title'; // 'title' | 'sub' | 'bg'

  // Object model (layers)
  // Each object: { id, kind: 'title'|'sub'|'shape', name, visible, props }
  // props (shape): { shapeType, x,y,w,h, rotateDeg, fill, opacity }
  // props (title/sub): { x,y, size }
  const objects = [];
  let selectedObjId = '';
  const hitBoxes = new Map();

  // Drag / resize interaction
  let dragState = null;
  // { mode: 'move'|'resize', objId, handle, startPt, startProps }

  const HANDLE_PAD = 10; // px in canvas space

  function deepClone(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; }
  }

  function uid(prefix) {
    return String(prefix || 'id') + '_' + Date.now() + '_' + Math.random().toString(16).slice(2);
  }

  function getObj(id) {
    const sid = String(id || '');
    return objects.find((o) => String(o.id) === sid) || null;
  }

  function isDeletable(o) {
    return !!(o && o.kind === 'shape');
  }

  function isOrderable(o) {
    // allow ordering for all visible objects except background (not an object)
    return !!o;
  }

  function ensureDefaultObjects() {
    if (objects.length) return;
    // draw order follows this list. Default: shapes (none), then title, then sub.
    objects.push({
      id: 'title',
      kind: 'title',
      name: 'Tiêu đề',
      visible: true,
      props: { x: 0, y: 0, size: 92 }
    });
    objects.push({
      id: 'sub',
      kind: 'sub',
      name: 'Phụ đề',
      visible: true,
      props: { x: 0, y: 0, size: 40 }
    });
    selectedObjId = 'title';
  }

  function shapeName(shapeType) {
    const t = String(shapeType || 'rect');
    if (t === 'roundRect') return 'Chữ nhật bo góc';
    if (t === 'circle') return 'Hình tròn';
    if (t === 'triangle') return 'Tam giác';
    if (t === 'star') return 'Ngôi sao';
    return 'Hình chữ nhật';
  }

  function createShape(shapeType) {
    const st = String(shapeType || 'rect');
    const id = uid('shape');
    const o = {
      id,
      kind: 'shape',
      name: 'Hình: ' + shapeName(st),
      visible: true,
      props: {
        shapeType: st,
        x: 0,
        y: 120,
        w: 520,
        h: 180,
        rotateDeg: 0,
        fill: '#38bdf8',
        opacity: 0.20
      }
    };
    objects.push(o);
    selectedObjId = id;
    renderObjectList();
    renderPropsPanel();
    syncDeleteButton();
  }

  function syncDeleteButton() {
    const o = getObj(selectedObjId);
    if (btnDeleteObj) btnDeleteObj.disabled = !isDeletable(o);
    if (btnObjUp) btnObjUp.disabled = !isOrderable(o) || objects.findIndex((x) => String(x.id) === String(selectedObjId)) <= 0;
    if (btnObjDown) btnObjDown.disabled = !isOrderable(o) || objects.findIndex((x) => String(x.id) === String(selectedObjId)) < 0 || objects.findIndex((x) => String(x.id) === String(selectedObjId)) >= (objects.length - 1);
  }

  function setSelectedObj(id) {
    const o = getObj(id);
    if (!o) return;
    selectedObjId = String(o.id);
    renderObjectList();
    renderPropsPanel();
    syncDeleteButton();
  }

  function renderObjectList() {
    if (!elObjectList) return;
    ensureDefaultObjects();
    elObjectList.textContent = '';

    for (const o of objects) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'objBtn' + (String(o.id) === String(selectedObjId) ? ' is-active' : '');

      const left = document.createElement('div');
      left.textContent = o.name;

      const meta = document.createElement('div');
      meta.className = 'objMeta';
      const tag = document.createElement('span');
      tag.className = 'tag secondary';
      tag.textContent = (o.kind === 'shape') ? 'HÌNH' : (o.kind === 'title' ? 'TITLE' : 'SUB');

      const vis = document.createElement('span');
      vis.className = 'tag' + (o.visible ? '' : ' secondary');
      vis.textContent = o.visible ? 'HIỆN' : 'ẨN';

      meta.appendChild(tag);
      meta.appendChild(vis);

      btn.appendChild(left);
      btn.appendChild(meta);

      btn.addEventListener('click', () => setSelectedObj(o.id));
      elObjectList.appendChild(btn);
    }
  }

  function moveSelected(delta) {
    const idx = objects.findIndex((x) => String(x.id) === String(selectedObjId));
    if (idx < 0) return;
    const to = idx + delta;
    if (to < 0 || to >= objects.length) return;
    const tmp = objects[idx];
    objects.splice(idx, 1);
    objects.splice(to, 0, tmp);
    renderObjectList();
    syncDeleteButton();
  }

  function makeNumberInput(id, label, value, min, max, step) {
    const wrap = document.createElement('div');
    const lab = document.createElement('label');
    lab.setAttribute('for', id);
    lab.textContent = label;
    const inp = document.createElement('input');
    inp.id = id;
    inp.type = 'number';
    if (typeof min === 'number') inp.min = String(min);
    if (typeof max === 'number') inp.max = String(max);
    if (typeof step === 'number') inp.step = String(step);
    inp.value = String(value);
    wrap.appendChild(lab);
    wrap.appendChild(inp);
    return { wrap, inp };
  }

  function makeColorInput(id, label, value) {
    const wrap = document.createElement('div');
    const lab = document.createElement('label');
    lab.setAttribute('for', id);
    lab.textContent = label;
    const inp = document.createElement('input');
    inp.id = id;
    inp.type = 'color';
    inp.value = String(value || '#ffffff');
    wrap.appendChild(lab);
    wrap.appendChild(inp);
    return { wrap, inp };
  }

  function makeCheckbox(id, label, checked) {
    const wrap = document.createElement('div');
    const lab = document.createElement('label');
    lab.className = 'toggle';
    const inp = document.createElement('input');
    inp.id = id;
    inp.type = 'checkbox';
    inp.checked = !!checked;
    lab.appendChild(inp);
    const t = document.createTextNode(label);
    lab.appendChild(t);
    wrap.appendChild(lab);
    return { wrap, inp };
  }

  function renderPropsPanel() {
    if (!elObjProps) return;
    ensureDefaultObjects();
    const o = getObj(selectedObjId);
    elObjProps.textContent = '';
    if (!o) return;

    const vis = makeCheckbox('objVisible', ' Hiển thị', o.visible);
    vis.inp.addEventListener('change', () => {
      o.visible = !!vis.inp.checked;
      renderObjectList();
    });
    elObjProps.appendChild(vis.wrap);

    if (o.kind === 'shape') {
      const props = o.props || (o.props = {});
      const grid = document.createElement('div');
      grid.className = 'propGrid';

      const x = makeNumberInput('objX', 'X (px)', props.x || 0, -1000, 1000, 1);
      const y = makeNumberInput('objY', 'Y (px)', props.y || 0, -1000, 1000, 1);
      const w = makeNumberInput('objW', 'Rộng (px)', props.w || 300, 10, 2000, 1);
      const h = makeNumberInput('objH', 'Cao (px)', props.h || 200, 10, 2000, 1);
      grid.appendChild(x.wrap);
      grid.appendChild(y.wrap);
      grid.appendChild(w.wrap);
      grid.appendChild(h.wrap);

      const grid2 = document.createElement('div');
      grid2.className = 'propGrid3';
      const rot = makeNumberInput('objRot', 'Xoay (độ)', props.rotateDeg || 0, -180, 180, 1);
      const op = makeNumberInput('objOpacity', 'Độ đậm (0-1)', (typeof props.opacity === 'number' ? props.opacity : 0.2), 0, 1, 0.05);
      const fill = makeColorInput('objFill', 'Màu hình', props.fill || '#38bdf8');
      grid2.appendChild(rot.wrap);
      grid2.appendChild(op.wrap);
      grid2.appendChild(fill.wrap);

      const typeWrap = document.createElement('div');
      const typeLab = document.createElement('label');
      typeLab.setAttribute('for', 'objShapeType');
      typeLab.textContent = 'Kiểu hình';
      const typeSel = document.createElement('select');
      typeSel.id = 'objShapeType';
      ['rect', 'roundRect', 'circle', 'triangle', 'star'].forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = shapeName(t);
        typeSel.appendChild(opt);
      });
      typeSel.value = String(props.shapeType || 'rect');
      typeWrap.appendChild(typeLab);
      typeWrap.appendChild(typeSel);

      elObjProps.appendChild(typeWrap);
      elObjProps.appendChild(grid);
      elObjProps.appendChild(grid2);

      const apply = () => {
        props.x = Number(x.inp.value) || 0;
        props.y = Number(y.inp.value) || 0;
        props.w = Math.max(10, Number(w.inp.value) || 10);
        props.h = Math.max(10, Number(h.inp.value) || 10);
        props.rotateDeg = Number(rot.inp.value) || 0;
        props.opacity = clamp(Number(op.inp.value), 0, 1);
        props.fill = String(fill.inp.value || '#38bdf8');
        props.shapeType = String(typeSel.value || 'rect');
        o.name = 'Hình: ' + shapeName(props.shapeType);
        renderObjectList();
      };

      [x.inp, y.inp, w.inp, h.inp, rot.inp, op.inp, fill.inp, typeSel].forEach((el) => {
        el.addEventListener('input', apply);
        el.addEventListener('change', apply);
      });
    }

    if (o.kind === 'title' || o.kind === 'sub') {
      const props = o.props || (o.props = {});
      const grid = document.createElement('div');
      grid.className = 'propGrid';
      const x = makeNumberInput('txtX', 'X (px)', props.x || 0, -600, 600, 1);
      const y = makeNumberInput('txtY', 'Y (px)', props.y || 0, -600, 600, 1);
      const size = makeNumberInput('txtSize', 'Cỡ chữ', props.size || (o.kind === 'title' ? 92 : 40), 10, 200, 1);
      grid.appendChild(x.wrap);
      grid.appendChild(y.wrap);
      grid.appendChild(size.wrap);
      elObjProps.appendChild(grid);

      const apply = () => {
        props.x = Number(x.inp.value) || 0;
        props.y = Number(y.inp.value) || 0;
        props.size = Math.max(10, Number(size.inp.value) || 10);
      };
      [x.inp, y.inp, size.inp].forEach((el) => {
        el.addEventListener('input', apply);
        el.addEventListener('change', apply);
      });
    }
  }

  function setStatus(msg) {
    statusEl.textContent = String(msg || '');
  }

  function clamp(n, a, b) {
    n = Number(n);
    if (!Number.isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  function easeInOutSine(x) {
    const t = clamp(x, 0, 1);
    return -(Math.cos(Math.PI * t) - 1) / 2;
  }

  function easeOutCubic(x) {
    const t = clamp(x, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function applyEffect(effect, t) {
    const tt = easeInOutSine(t);
    const out = { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0 };

    if (effect === 'fade') {
      out.alpha = tt;
    } else if (effect === 'slideUp') {
      out.alpha = tt;
      out.y = (1 - tt) * 80;
    } else if (effect === 'slideDown') {
      out.alpha = tt;
      out.y = -(1 - tt) * 80;
    } else if (effect === 'slideLeft') {
      out.alpha = tt;
      out.x = (1 - tt) * 120;
    } else if (effect === 'slideRight') {
      out.alpha = tt;
      out.x = -(1 - tt) * 120;
    } else if (effect === 'zoomIn') {
      out.alpha = tt;
      out.scale = 0.85 + tt * 0.15;
    } else if (effect === 'zoomOut') {
      out.alpha = tt;
      out.scale = 1.10 - tt * 0.10;
    } else if (effect === 'rotateIn') {
      out.alpha = tt;
      out.scale = 0.92 + tt * 0.08;
      out.rot = (1 - tt) * (-0.18);
      out.y = (1 - tt) * 20;
    } else if (effect === 'pop') {
      const e = easeOutCubic(t);
      out.alpha = e;
      const s = 0.78 + e * 0.22;
      // small overshoot near the end
      const overshoot = Math.sin(clamp((e - 0.7) / 0.3, 0, 1) * Math.PI) * 0.06;
      out.scale = s + overshoot;
    } else if (effect === 'bounce') {
      out.alpha = tt;
      const b = Math.sin(tt * Math.PI) * (1 - tt) * 24;
      out.y = -b;
      out.scale = 0.92 + tt * 0.08;
    } else if (effect === 'shake') {
      out.alpha = tt;
      out.shake = (1 - tt) * 10;
    }

    return out;
  }

  const EFFECTS = [
    { id: 'fade', name: 'Fade' },
    { id: 'slideUp', name: 'Slide Up' },
    { id: 'slideDown', name: 'Slide Down' },
    { id: 'slideLeft', name: 'Slide Left' },
    { id: 'slideRight', name: 'Slide Right' },
    { id: 'zoomIn', name: 'Zoom In' },
    { id: 'zoomOut', name: 'Zoom Out' },
    { id: 'rotateIn', name: 'Rotate In' },
    { id: 'pop', name: 'Pop' },
    { id: 'bounce', name: 'Bounce' },
    { id: 'shake', name: 'Shake' }
  ];

  function effectName(id) {
    const v = String(id || '').trim();
    const f = EFFECTS.find((e) => e.id === v);
    return f ? f.name : (v || '');
  }

  function getTargetSelect(target) {
    const t = String(target || '').toLowerCase();
    if (t === 'bg') return elEffectBg;
    if (t === 'sub') return elEffectSub;
    return elEffectTitle;
  }

  function setActiveFxTarget(target) {
    const t = (target === 'bg' || target === 'sub' || target === 'title') ? target : 'title';
    activeFxTarget = t;
    if (btnFxTargetTitle) btnFxTargetTitle.classList.toggle('is-active', t === 'title');
    if (btnFxTargetSub) btnFxTargetSub.classList.toggle('is-active', t === 'sub');
    if (btnFxTargetBg) btnFxTargetBg.classList.toggle('is-active', t === 'bg');
    syncEffectListUi();
  }

  function ensureEffectSelectOptions() {
    const selects = [elEffectTitle, elEffectSub, elEffectBg].filter(Boolean);
    if (!selects.length) return;

    for (const sel of selects) {
      const existing = new Set();
      for (const opt of Array.from(sel.options || [])) {
        existing.add(String(opt.value || ''));
      }
      for (const ef of EFFECTS) {
        if (existing.has(ef.id)) continue;
        const o = document.createElement('option');
        o.value = ef.id;
        o.textContent = ef.name;
        sel.appendChild(o);
      }
      if (!String(sel.value || '').trim()) sel.value = 'fade';
    }

    // defaults
    if (elEffectTitle && !String(elEffectTitle.value || '').trim()) elEffectTitle.value = 'fade';
    if (elEffectSub && !String(elEffectSub.value || '').trim()) elEffectSub.value = 'fade';
    if (elEffectBg && !String(elEffectBg.value || '').trim()) elEffectBg.value = 'fade';
    syncCurrentFxLabels();
  }

  function syncCurrentFxLabels() {
    if (curFxTitle && elEffectTitle) curFxTitle.textContent = effectName(elEffectTitle.value) || 'Fade';
    if (curFxSub && elEffectSub) curFxSub.textContent = effectName(elEffectSub.value) || 'Fade';
    if (curFxBg && elEffectBg) curFxBg.textContent = effectName(elEffectBg.value) || 'Fade';
  }

  function setSelectedEffect(id) {
    const sel = getTargetSelect(activeFxTarget);
    if (!sel) return;
    const v = String(id || '').trim();
    sel.value = v;
    try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
    syncCurrentFxLabels();
    syncEffectListUi();
  }

  function syncEffectListUi() {
    if (!elEffectList) return;
    const sel = getTargetSelect(activeFxTarget);
    const cur = String((sel && sel.value) || 'fade');
    const tiles = elEffectList.querySelectorAll('[data-effect]');
    tiles.forEach((t) => {
      t.classList.toggle('is-active', String(t.getAttribute('data-effect')) === cur);
    });
  }

  function drawEffectThumb(c, effectId, t01) {
    if (!c) return;
    const g = c.getContext('2d');
    if (!g) return;

    const w = c.width || 240;
    const h = c.height || 96;

    g.clearRect(0, 0, w, h);
    // background
    g.fillStyle = 'rgba(2,6,23,0.75)';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(56,189,248,0.12)';
    g.fillRect(0, h * 0.55, w, h * 0.45);

    const E = applyEffect(effectId, clamp(t01, 0, 1));
    const shake = E.shake ? E.shake : 0;
    const sx = shake ? (Math.sin(Date.now() / 43) * shake * 0.25) : 0;
    const sy = shake ? (Math.cos(Date.now() / 57) * shake * 0.25) : 0;

    const cx = w / 2 + sx;
    const cy = h / 2 + sy;

    g.save();
    g.translate(cx + E.x * 0.35, cy + E.y * 0.35);
    g.rotate(E.rot || 0);
    g.scale(E.scale, E.scale);
    g.globalAlpha = E.alpha;

    // underline
    g.fillStyle = '#38bdf8';
    g.globalAlpha = E.alpha * 0.85;
    g.fillRect(-w * 0.26, 18, w * 0.52, 6);

    // text
    g.globalAlpha = E.alpha;
    g.font = "900 22px 'Segoe UI', Tahoma, Arial, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(226,232,240,0.96)';
    g.fillText('INTRO', 0, 2);
    g.font = "800 14px 'Segoe UI', Tahoma, Arial, sans-serif";
    g.fillStyle = 'rgba(226,232,240,0.80)';
    g.fillText('Preview', 0, 28);

    g.restore();
  }

  function renderEffectList() {
    if (!elEffectList) return;
    ensureEffectSelectOptions();

    elEffectList.textContent = '';
    for (const ef of EFFECTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'effectTile';
      btn.setAttribute('data-effect', ef.id);

      const cv = document.createElement('canvas');
      // high DPI-ish for crispness
      cv.width = 360;
      cv.height = 96;

      const name = document.createElement('div');
      name.className = 'effectName';
      name.textContent = ef.name;

      btn.appendChild(cv);
      btn.appendChild(name);

      btn.addEventListener('click', () => {
        setSelectedEffect(ef.id);
      });

      elEffectList.appendChild(btn);
      // draw initial thumb
      drawEffectThumb(cv, ef.id, 0.65);
    }

    syncEffectListUi();
  }

  let _thumbTick = 0;
  function updateEffectThumbs() {
    if (!elEffectList) return;
    const now = Date.now();
    if (now - _thumbTick < 180) return;
    _thumbTick = now;
    const t = ((now % 1200) / 1200);
    const tiles = elEffectList.querySelectorAll('.effectTile');
    tiles.forEach((tile) => {
      const cv = tile.querySelector('canvas');
      const eid = String(tile.getAttribute('data-effect') || 'fade');
      drawEffectThumb(cv, eid, t);
    });
  }

  function getIntroType() {
    const v = String((elIntroType && elIntroType.value) || 'text');
    return v === 'video' ? 'video' : 'text';
  }

  function syncUi() {
    const isVideo = getIntroType() === 'video';
    if (elVideoBox) elVideoBox.classList.toggle('is-hidden', !isVideo);
    try {
      const on = String((elBgMode && elBgMode.value) || 'transparent') === 'solid';
      elBgColor.disabled = !on;
      elBgColor.style.opacity = on ? '1' : '0.6';
    } catch (_) {}
  }

  async function loadBgVideo(file) {
    if (!file) {
      bgVideo = null;
      if (bgVideoUrl) {
        try { URL.revokeObjectURL(bgVideoUrl); } catch (_) {}
      }
      bgVideoUrl = '';
      return;
    }
    if (!String(file.type || '').startsWith('video/')) {
      alert('File không phải video.');
      return;
    }

    if (bgVideoUrl) {
      try { URL.revokeObjectURL(bgVideoUrl); } catch (_) {}
    }
    bgVideoUrl = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.loop = true;
    v.src = bgVideoUrl;
    try {
      await v.play().catch(() => {});
      v.pause();
    } catch (_) {}
    bgVideo = v;
  }

  function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function fillBackground() {
    const mode = String((elBgMode && elBgMode.value) || 'transparent');
    if (mode === 'solid') {
      ctx.fillStyle = String(elBgColor && elBgColor.value ? elBgColor.value : '#0b1220');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      clearCanvas();
    }
  }

  function drawVideoBackground(t01) {
    if (!bgVideo) return;
    const v = bgVideo;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;

    // Seek-ish (best-effort): map t01 into video duration
    const target = clamp(t01, 0, 1) * Math.min(v.duration, 60);
    try { if (Math.abs((v.currentTime || 0) - target) > 0.12) v.currentTime = target; } catch (_) {}

    const vw = v.videoWidth || 1280;
    const vh = v.videoHeight || 720;
    if (!vw || !vh) return;

    // cover
    const cw = canvas.width;
    const ch = canvas.height;
    const s = Math.max(cw / vw, ch / vh);
    const dw = vw * s;
    const dh = vh * s;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;

    ctx.drawImage(v, dx, dy, dw, dh);

    // subtle overlay for text contrast
    ctx.fillStyle = 'rgba(2,6,23,0.30)';
    ctx.fillRect(0, 0, cw, ch);
  }

  function drawBackgroundLayer(t01, transform) {
    const T = transform || { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0 };
    ctx.save();
    ctx.translate(canvas.width / 2 + (T.x || 0), canvas.height / 2 + (T.y || 0));
    ctx.rotate(T.rot || 0);
    ctx.scale(T.scale || 1, T.scale || 1);
    ctx.globalAlpha = (typeof T.alpha === 'number') ? T.alpha : 1;

    // draw background centered
    const mode = String((elBgMode && elBgMode.value) || 'transparent');
    if (getIntroType() === 'video') {
      // video background
      // drawVideoBackground already draws full canvas; emulate by drawing at transformed coordinates
      // by drawing to an offscreen-less approach: we re-run the draw with temporarily shifted origin.
      // Simplest: draw at full size relative to transformed center.
      ctx.save();
      ctx.translate(-canvas.width / 2, -canvas.height / 2);
      // base clear/solid below video for transparency mode
      if (mode === 'solid') {
        ctx.fillStyle = String(elBgColor && elBgColor.value ? elBgColor.value : '#0b1220');
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        clearCanvas();
      }
      drawVideoBackground(t01);
      ctx.restore();
    } else {
      // solid/transparent background
      ctx.save();
      ctx.translate(-canvas.width / 2, -canvas.height / 2);
      if (mode === 'solid') {
        ctx.fillStyle = String(elBgColor && elBgColor.value ? elBgColor.value : '#0b1220');
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        clearCanvas();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawShapePath(shapeType, w, h, round) {
    const t = String(shapeType || 'rect');
    if (t === 'circle') {
      const r = Math.min(w, h) / 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      return;
    }
    if (t === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.closePath();
      return;
    }
    if (t === 'star') {
      const spikes = 5;
      const outer = Math.min(w, h) / 2;
      const inner = outer * 0.45;
      let rot = -Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rot) * outer, Math.sin(rot) * outer);
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(Math.cos(rot) * outer, Math.sin(rot) * outer);
        rot += Math.PI / spikes;
        ctx.lineTo(Math.cos(rot) * inner, Math.sin(rot) * inner);
        rot += Math.PI / spikes;
      }
      ctx.closePath();
      return;
    }
    // rect / roundRect
    const r = t === 'roundRect' ? Math.max(0, Math.min(round || 24, Math.min(w, h) / 2)) : 0;
    const x = -w / 2;
    const y = -h / 2;
    const rr = r;
    ctx.beginPath();
    if (!rr) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawShapesLayer() {
    for (const o of objects) {
      if (!o || o.kind !== 'shape' || !o.visible) continue;
      const p = o.props || {};
      const w = Number(p.w) || 100;
      const h = Number(p.h) || 100;
      const x = Number(p.x) || 0;
      const y = Number(p.y) || 0;
      const rot = (Number(p.rotateDeg) || 0) * (Math.PI / 180);
      const alpha = clamp((typeof p.opacity === 'number' ? p.opacity : Number(p.opacity)), 0, 1);
      const fill = String(p.fill || '#38bdf8');

      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      ctx.save();
      ctx.translate(cx + x, cy + y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fill;
      drawShapePath(p.shapeType, w, h, 28);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTextLayer(title, sub, titleColor, accent, transform, which) {
    const T = transform || { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0 };
    const shake = T.shake ? T.shake : 0;
    const tms = Date.now();
    const sx = shake ? (Math.sin(tms / 43) * shake) : 0;
    const sy = shake ? (Math.cos(tms / 57) * shake) : 0;

    const cx = canvas.width / 2 + sx;
    const cy = canvas.height / 2 + sy;

    ctx.save();
    ctx.translate(cx + (T.x || 0), cy + (T.y || 0));
    ctx.rotate(T.rot || 0);
    ctx.scale(T.scale || 1, T.scale || 1);
    ctx.globalAlpha = (typeof T.alpha === 'number') ? T.alpha : 1;

    // Common text styles
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 12;

    if (which === 'title') {
      const o = getObj('title');
      const p = (o && o.props) ? o.props : { x: 0, y: 0, size: 92 };
      ctx.translate(Number(p.x) || 0, Number(p.y) || 0);
      ctx.font = `900 ${Math.max(10, Number(p.size) || 92)}px 'Segoe UI', Tahoma, Arial, sans-serif`;
      // underline
      const lineW = Math.min(760, Math.max(280, title.length * 34));
      const lineY = 86;
      ctx.fillStyle = accent;
      ctx.globalAlpha = (typeof T.alpha === 'number' ? T.alpha : 1) * 0.85;
      ctx.fillRect(-lineW / 2, lineY, lineW, 10);
      ctx.globalAlpha = (typeof T.alpha === 'number' ? T.alpha : 1);
      ctx.fillStyle = titleColor;
      ctx.fillText(title || 'INTRO', 0, -12);
    } else if (which === 'sub') {
      if (sub) {
        const o = getObj('sub');
        const p = (o && o.props) ? o.props : { x: 0, y: 0, size: 40 };
        ctx.translate(Number(p.x) || 0, Number(p.y) || 0);
        ctx.shadowBlur = 14;
        ctx.font = `800 ${Math.max(10, Number(p.size) || 40)}px 'Segoe UI', Tahoma, Arial, sans-serif`;
        ctx.fillStyle = 'rgba(226,232,240,0.95)';
        ctx.fillText(sub, 0, 86);
      }
    }

    ctx.restore();
  }

  function drawFrame(tms, forExportDurationMs) {
    const dur = Math.max(1, Number(forExportDurationMs || 3000));
    const t = clamp(tms / dur, 0, 1);

    // simple in-out envelope
    const inT = clamp(t / 0.22, 0, 1);
    const outT = clamp((1 - t) / 0.18, 0, 1);
    const env = Math.min(inT, outT);

    const onBg = !!(elFxOnBg && elFxOnBg.checked);
    const onTitle = !!(elFxOnTitle && elFxOnTitle.checked);
    const onSub = !!(elFxOnSub && elFxOnSub.checked);

    const effBg = String((elEffectBg && elEffectBg.value) || 'fade');
    const effTitle = String((elEffectTitle && elEffectTitle.value) || 'fade');
    const effSub = String((elEffectSub && elEffectSub.value) || 'fade');

    const Ebg = onBg ? applyEffect(effBg, env) : { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0 };
    const Et = onTitle ? applyEffect(effTitle, env) : { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0 };
    const Es = onSub ? applyEffect(effSub, env) : { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0 };

    // background
    drawBackgroundLayer(t, Ebg);

    const title = String((elTitleText && elTitleText.value) || '').trim();
    const sub = String((elSubText && elSubText.value) || '').trim();
    const titleColor = String((elTitleColor && elTitleColor.value) || '#ffffff');
    const accent = String((elAccentColor && elAccentColor.value) || '#38bdf8');

    // draw objects in list order (free layering)
    for (const o of objects) {
      if (!o || !o.visible) continue;
      if (o.kind === 'shape') {
        // draw only this shape
        const p = o.props || {};
        const w = Number(p.w) || 100;
        const h = Number(p.h) || 100;
        const x = Number(p.x) || 0;
        const y = Number(p.y) || 0;
        const rot = (Number(p.rotateDeg) || 0) * (Math.PI / 180);
        const alpha = clamp((typeof p.opacity === 'number' ? p.opacity : Number(p.opacity)), 0, 1);
        const fill = String(p.fill || '#38bdf8');

        const cx = canvas.width / 2;
        const cy = canvas.height / 2;

        ctx.save();
        ctx.translate(cx + x, cy + y);
        ctx.rotate(rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fill;
        drawShapePath(p.shapeType, w, h, 28);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (o.kind === 'title') {
        drawTextLayer(title, sub, titleColor, accent, Et, 'title');
        continue;
      }
      if (o.kind === 'sub') {
        drawTextLayer(title, sub, titleColor, accent, Es, 'sub');
        continue;
      }
    }

    // selection overlay
    drawSelectionOverlay();

    // fade out to transparent/black happens via alpha envelope; background is controlled separately.
  }

  function getSupportedMime() {
    const list = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (const m of list) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
      } catch (_) {}
    }
    return '';
  }

  async function makeWebm() {
    lastBlob = null;
    lastMeta = null;
    btnInsert.disabled = true;
    downloadEl.textContent = '';

    const durationSec = Number(elDuration && elDuration.value) || 3;
    const fps = Number(elFps && elFps.value) || 24;
    const durMs = Math.max(500, Math.round(durationSec * 1000));

    const mime = getSupportedMime();
    if (!mime) {
      alert('Trình duyệt không hỗ trợ MediaRecorder WEBM.');
      return;
    }

    setStatus('Đang tạo WEBM…');

    // If video intro, ensure video is ready
    if (getIntroType() === 'video' && bgVideo) {
      try {
        // Try to load metadata
        if (!bgVideo.videoWidth) {
          await new Promise((resolve) => {
            const on = () => resolve(true);
            bgVideo.addEventListener('loadedmetadata', on, { once: true });
            setTimeout(on, 1500);
            try { bgVideo.load(); } catch (_) {}
          });
        }
      } catch (_) {}
    }

    const stream = canvas.captureStream(fps);
    const chunks = [];

    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
    rec.ondataavailable = (e) => {
      try {
        if (e.data && e.data.size) chunks.push(e.data);
      } catch (_) {}
    };

    const blobPromise = new Promise((resolve, reject) => {
      rec.onerror = (e) => reject(e);
      rec.onstop = () => {
        try {
          const blob = new Blob(chunks, { type: mime.split(';')[0] || 'video/webm' });
          resolve(blob);
        } catch (e) {
          reject(e);
        }
      };
    });

    // Render frames at stable interval
    let frame = 0;
    const totalFrames = Math.max(1, Math.round((durMs / 1000) * fps));
    const frameMs = 1000 / fps;

    rec.start(250);

    await new Promise((resolve) => setTimeout(resolve, 60));

    await new Promise((resolve) => {
      const tick = async () => {
        const tms = frame * frameMs;
        drawFrame(tms, durMs);
        frame++;
        if (frame >= totalFrames) {
          try { rec.stop(); } catch (_) {}
          resolve(true);
          return;
        }
        setTimeout(tick, frameMs);
      };
      tick();
    });

    const blob = await blobPromise;

    lastBlob = blob;
    lastMeta = { w: canvas.width, h: canvas.height, durationMs: durMs };

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `intro_${Date.now()}.webm`;
    a.textContent = '⬇ Tải WEBM';
    a.style.color = '#38bdf8';
    a.style.fontWeight = '900';
    a.style.textDecoration = 'none';
    downloadEl.textContent = '';
    downloadEl.appendChild(a);

    btnInsert.disabled = false;
    setStatus('✅ Đã tạo WEBM.');
  }

  function postResultAndClose() {
    if (!lastBlob || !lastMeta) return;
    if (!window.opener) {
      alert('Không có cửa sổ cha để chèn.');
      return;
    }

    try {
      window.opener.postMessage({
        type: 'sli_intro.result',
        token,
        blob: lastBlob,
        width: lastMeta.w,
        height: lastMeta.h,
        durationMs: lastMeta.durationMs,
        kind: 'webm'
      }, '*');
    } catch (e) {
      console.error(e);
      alert('Không gửi được dữ liệu về cửa sổ cha.');
      return;
    }

    try { window.close(); } catch (_) {}
  }

  // Preview loop
  function previewLoop() {
    const durationSec = Number(elDuration && elDuration.value) || 3;
    const durMs = Math.max(500, Math.round(durationSec * 1000));
    const tms = Date.now() % durMs;
    drawFrame(tms, durMs);
    updateEffectThumbs();
    requestAnimationFrame(previewLoop);
  }

  function screenToCanvas(ev) {
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * (canvas.width / Math.max(1, r.width));
    const y = (ev.clientY - r.top) * (canvas.height / Math.max(1, r.height));
    return { x, y };
  }

  function rebuildHitBoxes() {
    hitBoxes.clear();
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const title = String((elTitleText && elTitleText.value) || '').trim() || 'INTRO';
    const sub = String((elSubText && elSubText.value) || '').trim();
    for (const o of objects) {
      if (!o || !o.visible) continue;
      if (o.kind === 'shape') {
        const p = o.props || {};
        const x = cx + (Number(p.x) || 0);
        const y = cy + (Number(p.y) || 0);
        const w = Math.max(1, Number(p.w) || 1);
        const h = Math.max(1, Number(p.h) || 1);
        hitBoxes.set(o.id, { x: x - w / 2, y: y - h / 2, w, h, z: 10 });
      } else if (o.kind === 'title') {
        const p = o.props || { x: 0, y: 0, size: 92 };
        const size = Math.max(10, Number(p.size) || 92);
        ctx.save();
        ctx.font = `900 ${size}px 'Segoe UI', Tahoma, Arial, sans-serif`;
        const tw = Math.min(1000, Math.max(240, ctx.measureText(title).width + 120));
        ctx.restore();
        const x = cx + (Number(p.x) || 0);
        const y = cy + (Number(p.y) || 0);
        hitBoxes.set(o.id, { x: x - tw / 2, y: y - 120, w: tw, h: 170, z: 20 });
      } else if (o.kind === 'sub') {
        const p = o.props || { x: 0, y: 0, size: 40 };
        const size = Math.max(10, Number(p.size) || 40);
        ctx.save();
        ctx.font = `800 ${size}px 'Segoe UI', Tahoma, Arial, sans-serif`;
        const text = sub || ' '; // keep a small hit area even if empty
        const tw = Math.min(980, Math.max(220, ctx.measureText(text).width + 120));
        ctx.restore();
        const x = cx + (Number(p.x) || 0);
        const y = cy + 86 + (Number(p.y) || 0);
        hitBoxes.set(o.id, { x: x - tw / 2, y: y - 60, w: tw, h: 120, z: 19 });
      }
    }
  }

  function hitTest(pt) {
    if (!pt) return null;
    let best = null;
    let bestZ = -Infinity;
    for (const [id, b] of hitBoxes.entries()) {
      if (!b) continue;
      if (pt.x >= b.x && pt.x <= (b.x + b.w) && pt.y >= b.y && pt.y <= (b.y + b.h)) {
        const z = Number(b.z) || 0;
        if (z >= bestZ) {
          bestZ = z;
          best = id;
        }
      }
    }
    return best;
  }

  function getSelectedBox() {
    rebuildHitBoxes();
    const b = hitBoxes.get(selectedObjId);
    return b || null;
  }

  function alignSelected(mode) {
    const o = getObj(selectedObjId);
    if (!o) return;
    const b = getSelectedBox();
    if (!b) return;

    const stageW = canvas.width;
    const stageH = canvas.height;

    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;

    let dx = 0;
    let dy = 0;

    if (mode === 'left') dx = 0 - b.x;
    else if (mode === 'right') dx = stageW - (b.x + b.w);
    else if (mode === 'centerX') dx = (stageW / 2) - cx;

    if (mode === 'top') dy = 0 - b.y;
    else if (mode === 'bottom') dy = stageH - (b.y + b.h);
    else if (mode === 'centerY') dy = (stageH / 2) - cy;

    const p = o.props || (o.props = {});
    p.x = (Number(p.x) || 0) + dx;
    p.y = (Number(p.y) || 0) + dy;

    renderPropsPanel();
  }

  function getResizeHandle(pt, box) {
    if (!pt || !box) return '';
    const corners = [
      { id: 'nw', x: box.x, y: box.y },
      { id: 'ne', x: box.x + box.w, y: box.y },
      { id: 'se', x: box.x + box.w, y: box.y + box.h },
      { id: 'sw', x: box.x, y: box.y + box.h }
    ];
    for (const c of corners) {
      if (Math.abs(pt.x - c.x) <= HANDLE_PAD && Math.abs(pt.y - c.y) <= HANDLE_PAD) return c.id;
    }
    return '';
  }

  function drawSelectionOverlay() {
    const b = getSelectedBox();
    if (!b) return;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(56,189,248,0.90)';
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.setLineDash([]);
    // handles
    const pts = [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x + b.w, b.y + b.h],
      [b.x, b.y + b.h]
    ];
    ctx.fillStyle = 'rgba(56,189,248,0.90)';
    for (const [x, y] of pts) {
      ctx.fillRect(x - 4, y - 4, 8, 8);
    }
    ctx.restore();
  }

  // Events
  [elIntroType, elTitleText, elSubText, elTitleColor, elAccentColor, elEffectTitle, elEffectSub, elEffectBg, elFxOnBg, elFxOnTitle, elFxOnSub, elDuration, elFps, elBgMode, elBgColor].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', syncUi);
    el.addEventListener('change', syncUi);
  });

  if (elIntroType) {
    elIntroType.addEventListener('change', () => {
      syncUi();
    });
  }

  if (elVideoFile) {
    elVideoFile.addEventListener('change', () => {
      const f = elVideoFile.files && elVideoFile.files[0];
      loadBgVideo(f);
    });
  }

  if (btnMake) {
    btnMake.addEventListener('click', async () => {
      try {
        btnMake.disabled = true;
        await makeWebm();
      } catch (e) {
        console.error(e);
        setStatus('❌ Tạo WEBM thất bại.');
      } finally {
        btnMake.disabled = false;
      }
    });
  }

  if (btnInsert) {
    btnInsert.addEventListener('click', () => {
      postResultAndClose();
    });
  }

  if (btnClose) {
    btnClose.addEventListener('click', () => {
      try { window.close(); } catch (_) {}
    });
  }

  if (btnAddShape) {
    btnAddShape.addEventListener('click', () => {
      const st = String((elShapeType && elShapeType.value) || 'rect');
      createShape(st);
    });
  }

  if (btnDeleteObj) {
    btnDeleteObj.addEventListener('click', () => {
      const o = getObj(selectedObjId);
      if (!isDeletable(o)) return;
      const idx = objects.findIndex((x) => String(x.id) === String(selectedObjId));
      if (idx >= 0) objects.splice(idx, 1);
      selectedObjId = 'title';
      renderObjectList();
      renderPropsPanel();
      syncDeleteButton();
    });
  }

  if (btnObjUp) {
    btnObjUp.addEventListener('click', () => moveSelected(-1));
  }
  if (btnObjDown) {
    btnObjDown.addEventListener('click', () => moveSelected(1));
  }

  if (btnAlignLeft) btnAlignLeft.addEventListener('click', () => alignSelected('left'));
  if (btnAlignCenterX) btnAlignCenterX.addEventListener('click', () => alignSelected('centerX'));
  if (btnAlignRight) btnAlignRight.addEventListener('click', () => alignSelected('right'));
  if (btnAlignTop) btnAlignTop.addEventListener('click', () => alignSelected('top'));
  if (btnAlignCenterY) btnAlignCenterY.addEventListener('click', () => alignSelected('centerY'));
  if (btnAlignBottom) btnAlignBottom.addEventListener('click', () => alignSelected('bottom'));

  if (canvas) {
    canvas.addEventListener('mousedown', (ev) => {
      const pt = screenToCanvas(ev);
      rebuildHitBoxes();
      const hitId = hitTest(pt);
      if (hitId) setSelectedObj(hitId);

      const o = getObj(selectedObjId);
      if (!o || !pt) return;

      const b = getSelectedBox();
      const handle = getResizeHandle(pt, b);
      const canResize = (o.kind === 'shape' || o.kind === 'title' || o.kind === 'sub');

      dragState = {
        mode: (handle && canResize) ? 'resize' : 'move',
        objId: selectedObjId,
        handle: handle || '',
        startPt: pt,
        startProps: deepClone(o.props || {})
      };

      try { ev.preventDefault(); } catch (_) {}
    });

    window.addEventListener('mousemove', (ev) => {
      if (!dragState) return;
      const o = getObj(dragState.objId);
      if (!o) return;
      const pt = screenToCanvas(ev);
      if (!pt) return;

      const dx = pt.x - dragState.startPt.x;
      const dy = pt.y - dragState.startPt.y;
      const props = o.props || (o.props = {});

      if (dragState.mode === 'move') {
        props.x = (Number(dragState.startProps.x) || 0) + dx;
        props.y = (Number(dragState.startProps.y) || 0) + dy;
        renderPropsPanel();
        return;
      }

      if (dragState.mode === 'resize') {
        if (o.kind === 'shape') {
          const sp = dragState.startProps;
          const w0 = Math.max(10, Number(sp.w) || 10);
          const h0 = Math.max(10, Number(sp.h) || 10);
          let w = w0;
          let h = h0;
          if (dragState.handle === 'se') { w = w0 + dx; h = h0 + dy; }
          if (dragState.handle === 'nw') { w = w0 - dx; h = h0 - dy; }
          if (dragState.handle === 'ne') { w = w0 + dx; h = h0 - dy; }
          if (dragState.handle === 'sw') { w = w0 - dx; h = h0 + dy; }
          props.w = Math.max(10, w);
          props.h = Math.max(10, h);
          renderPropsPanel();
          return;
        }
        if (o.kind === 'title' || o.kind === 'sub') {
          const sp = dragState.startProps;
          const size0 = Math.max(10, Number(sp.size) || (o.kind === 'title' ? 92 : 40));
          const delta = (dx + dy) * 0.08;
          props.size = Math.max(10, Math.round(size0 + delta));
          renderPropsPanel();
          return;
        }
      }
    }, { passive: true });

    window.addEventListener('mouseup', () => {
      if (!dragState) return;
      dragState = null;
      renderObjectList();
    });
  }

  ensureEffectSelectOptions();
  renderEffectList();

  [elEffectTitle, elEffectSub, elEffectBg].forEach((sel) => {
    if (!sel) return;
    sel.addEventListener('change', () => {
      syncCurrentFxLabels();
      syncEffectListUi();
    });
  });

  if (btnFxTargetTitle) btnFxTargetTitle.addEventListener('click', () => setActiveFxTarget('title'));
  if (btnFxTargetSub) btnFxTargetSub.addEventListener('click', () => setActiveFxTarget('sub'));
  if (btnFxTargetBg) btnFxTargetBg.addEventListener('click', () => setActiveFxTarget('bg'));

  setActiveFxTarget('title');

  ensureDefaultObjects();
  renderObjectList();
  renderPropsPanel();
  syncDeleteButton();

  syncUi();
  requestAnimationFrame(previewLoop);
})();
