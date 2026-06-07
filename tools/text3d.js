(function () {
  'use strict';

  const qs = new URLSearchParams(window.location.search);
  const token = String(qs.get('token') || '').trim();
  const initialMode = String(qs.get('mode') || '').trim().toLowerCase();

  const elTxt = document.getElementById('txt');
  const elPreset = document.getElementById('preset');
  const elPresetGallery = document.getElementById('presetGallery');
  const elPresetList = document.getElementById('presetList');
  const elPresetListText = document.getElementById('presetListText');
  const elPresetListImage = document.getElementById('presetListImage');
  const elLeftText = document.getElementById('leftText');
  const elLeftImage = document.getElementById('leftImage');
  const elLeftIntro = document.getElementById('leftIntro');
  const leftIntroTools = document.getElementById('leftIntroTools');
  const btnIntroOpenMediaEditor = document.getElementById('intro_openMediaEditor');
  const elSourceMode = document.getElementById('sourceMode');
  const elImageBox = document.getElementById('imageBox');
  const elTextBox = document.getElementById('textBox');
  const elImgFile = document.getElementById('imgFile');
  const elImgThumb = document.getElementById('imgThumb');
  const btnClearImg = document.getElementById('btnClearImg');
  const elSize = document.getElementById('size');
  const elDepth = document.getElementById('depth');
  const elColor = document.getElementById('color');
  const elEdge = document.getElementById('edge');
  const elFont = document.getElementById('font');
  const elShadow = document.getElementById('shadow');
  const elWobble = document.getElementById('wobble');

  const elSizeRange = document.getElementById('sizeRange');
  const elSizeMinus = document.getElementById('sizeMinus');
  const elSizePlus = document.getElementById('sizePlus');
  const elSizeVal = document.getElementById('sizeVal');

  const elDepthRange = document.getElementById('depthRange');
  const elDepthMinus = document.getElementById('depthMinus');
  const elDepthPlus = document.getElementById('depthPlus');
  const elDepthVal = document.getElementById('depthVal');

  const elShadowRange = document.getElementById('shadowRange');
  const elShadowMinus = document.getElementById('shadowMinus');
  const elShadowPlus = document.getElementById('shadowPlus');
  const elShadowVal = document.getElementById('shadowVal');

  const elWobbleRange = document.getElementById('wobbleRange');
  const elWobbleMinus = document.getElementById('wobbleMinus');
  const elWobblePlus = document.getElementById('wobblePlus');
  const elWobbleVal = document.getElementById('wobbleVal');

  const elFx1 = document.getElementById('fx1');
  const elFx1Amt = document.getElementById('fx1Amt');
  const elFx2 = document.getElementById('fx2');
  const elFx2Amt = document.getElementById('fx2Amt');
  const elFx3 = document.getElementById('fx3');
  const elFx3Amt = document.getElementById('fx3Amt');

  const elFx1AmtRange = document.getElementById('fx1AmtRange');
  const elFx1AmtMinus = document.getElementById('fx1AmtMinus');
  const elFx1AmtPlus = document.getElementById('fx1AmtPlus');
  const elFx1AmtVal = document.getElementById('fx1AmtVal');

  const elFx2AmtRange = document.getElementById('fx2AmtRange');
  const elFx2AmtMinus = document.getElementById('fx2AmtMinus');
  const elFx2AmtPlus = document.getElementById('fx2AmtPlus');
  const elFx2AmtVal = document.getElementById('fx2AmtVal');

  const elFx3AmtRange = document.getElementById('fx3AmtRange');
  const elFx3AmtMinus = document.getElementById('fx3AmtMinus');
  const elFx3AmtPlus = document.getElementById('fx3AmtPlus');
  const elFx3AmtVal = document.getElementById('fx3AmtVal');

  const elGifBgMode = document.getElementById('gifBgMode');
  const elGifBgColor = document.getElementById('gifBgColor');

  const btnPng = document.getElementById('btnPng');
  const btnGif = document.getElementById('btnGif');
  const btnInsertPng = document.getElementById('btnInsertPng');
  const btnInsertGif = document.getElementById('btnInsertGif');
  const btnWebm = document.getElementById('btnWebm');
  const btnInsertWebm = document.getElementById('btnInsertWebm');
  const btnInsertPngBg = document.getElementById('btnInsertPngBg');
  const btnInsertGifBg = document.getElementById('btnInsertGifBg');
  const btnInsertWebmBg = document.getElementById('btnInsertWebmBg');
  const btnClose = document.getElementById('btnClose');

  const statusEl = document.getElementById('status');
  const downloadEl = document.getElementById('download');

  const gifProgressWrap = document.getElementById('gifProgressWrap');
  const gifProgressBar = document.getElementById('gifProgressBar');
  const gifProgressText = document.getElementById('gifProgressText');

  const canvas = document.getElementById('cv');
  const ctx = canvas.getContext('2d', { alpha: true });

  const canvasIntro = document.getElementById('cvIntro');
  const panelText3dControls = document.getElementById('panelText3dControls');
  const panelIntroControls = document.getElementById('panelIntroControls');

  let uiMode = 'text3d'; // 'text3d' | 'intro'

  function setUiMode(next) {
    const m = (String(next || '').trim().toLowerCase() === 'intro') ? 'intro' : 'text3d';
    uiMode = m;
    try { document.body.dataset.sliToolMode = m; } catch (_) {}

    // Canvases
    try {
      if (canvas) canvas.classList.toggle('is-hidden', m === 'intro');
      if (canvasIntro) canvasIntro.classList.toggle('is-hidden', m !== 'intro');
    } catch (_) {}

    // Right controls
    try {
      if (panelText3dControls) panelText3dControls.classList.toggle('is-hidden', m === 'intro');
      if (panelIntroControls) panelIntroControls.classList.toggle('is-hidden', m !== 'intro');
    } catch (_) {}

    // Left Intro tools (effects) only when Intro is active
    try {
      if (leftIntroTools) leftIntroTools.classList.toggle('is-hidden', m !== 'intro');
    } catch (_) {}

    // Convert buttons
    try {
      const isIntro = (m === 'intro');
      if (btnPng) btnPng.classList.toggle('is-hidden', isIntro);
      if (btnInsertPng) btnInsertPng.classList.toggle('is-hidden', isIntro);
      if (btnGif) btnGif.classList.toggle('is-hidden', isIntro);
      if (btnInsertGif) btnInsertGif.classList.toggle('is-hidden', isIntro);
      if (btnWebm) btnWebm.classList.toggle('is-hidden', !isIntro);
      if (btnInsertWebm) btnInsertWebm.classList.toggle('is-hidden', !isIntro);
      if (btnInsertPngBg) btnInsertPngBg.classList.toggle('is-hidden', isIntro);
      if (btnInsertGifBg) btnInsertGifBg.classList.toggle('is-hidden', isIntro);
      if (btnInsertWebmBg) btnInsertWebmBg.classList.toggle('is-hidden', !isIntro);
    } catch (_) {}

    // Clear download/status when switching tool modes
    try {
      if (downloadEl) downloadEl.textContent = '';
      if (statusEl) statusEl.textContent = '';
    } catch (_) {}
  }

  let lastPng = null; // { dataUrl, w, h }
  let lastGif = null; // { dataUrl, w, h }

  let selectedImage = null; // HTMLImageElement
  let selectedImageName = '';

  const PRESETS = [
    {
      id: 'neon-ice',
      name: 'Neon Ice (xanh neon)',
      txt: 'CHỮ 3D',
      font: "Impact, Haettenschweiler, 'Arial Black', sans-serif",
      size: 144,
      depth: 24,
      color: '#e6fbff',
      edge: '#38bdf8',
      shadow: 22,
      wobble: 12,
      fx1: 'glow',
      fx1Amt: 60,
      fx2: 'pulse',
      fx2Amt: 30,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'gold-award',
      name: 'Gold Award (vàng nổi bật)',
      txt: 'GIẢI NHẤT',
      font: "'Segoe UI', Tahoma, Arial, sans-serif",
      size: 168,
      depth: 32,
      color: '#fff3b0',
      edge: '#f59e0b',
      shadow: 30,
      wobble: 10,
      fx1: 'outline',
      fx1Amt: 40,
      fx2: 'bounce',
      fx2Amt: 25,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'fire',
      name: 'Fire (đỏ/cam)',
      txt: 'BÙNG NỔ',
      font: "Impact, Haettenschweiler, 'Arial Black', sans-serif",
      size: 144,
      depth: 32,
      color: '#fff7ed',
      edge: '#fb7185',
      shadow: 22,
      wobble: 14,
      bgMode: 'solid',
      bgColor: '#0b1220'
    },
    {
      id: 'emerald',
      name: 'Emerald (xanh lá sang)',
      txt: 'TỐT LẮM',
      font: "'Segoe UI', Tahoma, Arial, sans-serif",
      size: 144,
      depth: 20,
      color: '#ecfdf5',
      edge: '#10b981',
      shadow: 16,
      wobble: 8,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'pink-candy',
      name: 'Pink Candy (hồng nổi)',
      txt: 'WOW!',
      font: "Arial Black, Arial, sans-serif",
      size: 200,
      depth: 24,
      color: '#fff1f2',
      edge: '#fb7185',
      shadow: 22,
      wobble: 16,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'night',
      name: 'Night (nền tối + chữ sáng)',
      txt: 'TRÌNH CHIẾU',
      font: "'Segoe UI', Tahoma, Arial, sans-serif",
      size: 144,
      depth: 20,
      color: '#ffffff',
      edge: '#a78bfa',
      shadow: 30,
      wobble: 10,
      bgMode: 'solid',
      bgColor: '#0b1220'
    },
    {
      id: 'purple-glow',
      name: 'Purple Glow (tím phát sáng)',
      txt: 'SIÊU ĐỈNH',
      font: "Arial Black, Arial, sans-serif",
      size: 144,
      depth: 24,
      color: '#f5f3ff',
      edge: '#a78bfa',
      shadow: 22,
      wobble: 12,
      fx1: 'glow',
      fx1Amt: 70,
      fx2: 'hue',
      fx2Amt: 30,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'chalkboard',
      name: 'Chalkboard (bảng phấn)',
      txt: 'LÀM BÀI NÀO!',
      font: "'Times New Roman', serif",
      size: 144,
      depth: 16,
      color: '#ffffff',
      edge: '#22c55e',
      shadow: 16,
      wobble: 8,
      bgMode: 'solid',
      bgColor: '#0b1220'
    },
    {
      id: 'sunset',
      name: 'Sunset (hoàng hôn)',
      source: 'text',
      txt: 'CỐ LÊN',
      font: "Impact, Haettenschweiler, 'Arial Black', sans-serif",
      size: 168,
      depth: 24,
      color: '#fff7ed',
      edge: '#f97316',
      shadow: 22,
      wobble: 14,
      bgMode: 'solid',
      bgColor: '#111827'
    },

    // Image presets (apply to Image mode)
    {
      id: 'img-sticker-glow',
      name: 'Ảnh: Sticker Glow',
      source: 'image',
      depth: 24,
      edge: '#38bdf8',
      shadow: 30,
      wobble: 10,
      fx1: 'outline',
      fx1Amt: 60,
      fx2: 'glow',
      fx2Amt: 60,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'img-pop',
      name: 'Ảnh: Pop (nổi mạnh)',
      source: 'image',
      depth: 32,
      edge: '#fb7185',
      shadow: 30,
      wobble: 14,
      bgMode: 'solid',
      bgColor: '#0b1220'
    },
    {
      id: 'img-clean',
      name: 'Ảnh: Clean (nhẹ, rõ)',
      source: 'image',
      depth: 16,
      edge: '#e2e8f0',
      shadow: 16,
      wobble: 8,
      bgMode: 'transparent',
      bgColor: '#000000'
    },
    {
      id: 'img-gold',
      name: 'Ảnh: Gold Rim',
      source: 'image',
      depth: 24,
      edge: '#f59e0b',
      shadow: 22,
      wobble: 10,
      bgMode: 'solid',
      bgColor: '#111827'
    }
  ];

  function setStatus(msg) {
    statusEl.textContent = String(msg || '');
  }

  function getSourceMode() {
    const v = String((elSourceMode && elSourceMode.value) || 'text').trim();
    return (v === 'image') ? 'image' : 'text';
  }

  function setSourceMode(nextMode) {
    const m = (String(nextMode || '').trim() === 'image') ? 'image' : 'text';
    try {
      if (elSourceMode) elSourceMode.value = m;
    } catch (_) {}
    try { syncSourceUi(); } catch (_) {}
  }

  function syncSourceUi() {
    try {
      const mode = getSourceMode();
      if (elImageBox) elImageBox.classList.toggle('is-hidden', mode !== 'image');
      if (elTextBox) elTextBox.classList.toggle('is-hidden', mode !== 'text');
    } catch (_) {}
  }

  function setGifProgress(p) {
    try {
      const pct = clamp(Math.round((Number(p) || 0) * 100), 0, 100);
      if (gifProgressWrap) gifProgressWrap.classList.remove('is-hidden');
      if (gifProgressBar) gifProgressBar.style.width = pct + '%';
      if (gifProgressText) gifProgressText.textContent = pct + '%';
    } catch (_) {}
  }

  function resetGifProgress() {
    try {
      if (gifProgressWrap) gifProgressWrap.classList.add('is-hidden');
      if (gifProgressBar) gifProgressBar.style.width = '0%';
      if (gifProgressText) gifProgressText.textContent = '0%';
    } catch (_) {}
  }

  function clamp(n, a, b) {
    n = Number(n);
    if (!Number.isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  function seedFromTokenOrNow() {
    const s = token || '';
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    // fold time so each run changes a bit even without token
    h ^= (Date.now() & 0xffffffff);
    return h >>> 0;
  }

  const __fxSeed = seedFromTokenOrNow();

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function easeInOutSine(x) {
    const t = clamp(x, 0, 1);
    return -(Math.cos(Math.PI * t) - 1) / 2;
  }

  function getFxType(v) {
    const s = String(v || '').trim();
    return s;
  }

  function getFxAmt(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return clamp(n, 0, 100);
  }

  function getEffectsStack() {
    const stack = [];
    const add = (typeEl, amtEl) => {
      const type = getFxType(typeEl && typeEl.value);
      const amt = getFxAmt(amtEl && amtEl.value);
      if (!type || type === 'none' || amt <= 0) return;
      stack.push({ type, amt });
    };
    add(elFx1, elFx1Amt);
    add(elFx2, elFx2Amt);
    add(elFx3, elFx3Amt);
    return stack;
  }

  function applyEffectsToCanvas(baseCanvas, effects, t01) {
    const src = baseCanvas;
    const stack = Array.isArray(effects) ? effects : [];
    if (!src || !src.width || !src.height || !stack.length) return src;

    const w = src.width;
    const h = src.height;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const o = out.getContext('2d', { alpha: true });

    // Precompute transform parameters by combining transform-like effects.
    let tx = 0;
    let ty = 0;
    let scale = 1;
    let rot = 0;
    let hueDeg = 0;
    let glowBlur = 0;
    let outlinePx = 0;

    const rnd = mulberry32((__fxSeed ^ Math.floor((t01 || 0) * 1e9)) >>> 0);
    const s = Math.sin((t01 || 0) * Math.PI * 2);
    const c = Math.cos((t01 || 0) * Math.PI * 2);

    for (const fx of stack) {
      const type = String(fx.type || '');
      const amt = clamp(fx.amt, 0, 100);
      if (type === 'pulse') {
        const a = (amt / 100) * 0.22;
        scale *= (1 + a * s);
      } else if (type === 'bounce') {
        const a = (amt / 100) * 22;
        ty += -Math.abs(s) * a;
      } else if (type === 'float') {
        const a = (amt / 100) * 18;
        ty += s * a;
      } else if (type === 'spin') {
        const a = (amt / 100) * (Math.PI / 10);
        rot += a * s;
      } else if (type === 'shake') {
        const a = (amt / 100) * 10;
        tx += (rnd() - 0.5) * 2 * a;
        ty += (rnd() - 0.5) * 2 * a;
      } else if (type === 'hue') {
        const a = (amt / 100) * 120;
        hueDeg += a * s;
      } else if (type === 'glow') {
        const a = (amt / 100) * 22;
        glowBlur = Math.max(glowBlur, a);
      } else if (type === 'outline') {
        const a = Math.max(1, Math.round((amt / 100) * 8));
        outlinePx = Math.max(outlinePx, a);
      }
    }

    // Optional glow (behind)
    const glowColor = safeColor(elEdge?.value, '#38bdf8');
    if (glowBlur > 0.5) {
      o.save();
      o.translate(w / 2, h / 2);
      o.rotate(rot);
      o.scale(scale, scale);
      o.translate(-w / 2 + tx, -h / 2 + ty);
      o.filter = `blur(${Math.max(1, Math.round(glowBlur))}px)`;
      o.globalAlpha = 0.9;
      o.drawImage(src, 0, 0);
      o.globalCompositeOperation = 'source-in';
      o.filter = 'none';
      o.fillStyle = glowColor;
      o.fillRect(0, 0, w, h);
      o.restore();
    }

    // Optional outline (behind)
    if (outlinePx > 0) {
      o.save();
      o.translate(w / 2, h / 2);
      o.rotate(rot);
      o.scale(scale, scale);
      o.translate(-w / 2 + tx, -h / 2 + ty);
      o.globalAlpha = 1;
      // Draw 8-direction offsets
      const offsets = [
        [-outlinePx, 0],
        [outlinePx, 0],
        [0, -outlinePx],
        [0, outlinePx],
        [-outlinePx, -outlinePx],
        [outlinePx, -outlinePx],
        [-outlinePx, outlinePx],
        [outlinePx, outlinePx]
      ];
      for (const [ox, oy] of offsets) {
        o.drawImage(src, ox, oy);
      }
      o.globalCompositeOperation = 'source-in';
      o.fillStyle = glowColor;
      o.fillRect(0, 0, w, h);
      o.restore();
    }

    // Main content with optional hue filter.
    o.save();
    o.translate(w / 2, h / 2);
    o.rotate(rot);
    o.scale(scale, scale);
    o.translate(-w / 2 + tx, -h / 2 + ty);
    if (Math.abs(hueDeg) > 0.5) {
      o.filter = `hue-rotate(${Math.round(hueDeg)}deg)`;
    }
    o.drawImage(src, 0, 0);
    o.restore();

    return out;
  }

  function applyBgToCanvas(out, bgMode) {
    if (!bgMode || !bgMode.type) return out;
    try {
      if (bgMode.type === 'solid') {
        const bg = safeColor(bgMode.color, '#000000');
        const tmp = document.createElement('canvas');
        tmp.width = out.width;
        tmp.height = out.height;
        const tctx = tmp.getContext('2d', { alpha: true });
        tctx.fillStyle = bg;
        tctx.fillRect(0, 0, tmp.width, tmp.height);
        tctx.drawImage(out, 0, 0);
        return tmp;
      }

      if (bgMode.type === 'key') {
        const key = safeColor(bgMode.color, '#ff00ff');
        const tmp = document.createElement('canvas');
        tmp.width = out.width;
        tmp.height = out.height;
        const tctx = tmp.getContext('2d', { alpha: false });
        tctx.fillStyle = key;
        tctx.fillRect(0, 0, tmp.width, tmp.height);
        tctx.drawImage(out, 0, 0);
        return tmp;
      }
    } catch (_) {}

    return out;
  }

  function renderFinalCanvas(tiltX, tiltY, bgMode, t01) {
    // Render on true transparent canvas first, then apply effects,
    // and only then apply background/keying (prevents magenta-key artifacts).
    const baseTransparent = renderToTransparentCanvas(tiltX, tiltY);
    const fx = getEffectsStack();
    const effected = applyEffectsToCanvas(baseTransparent, fx, t01);
    return applyBgToCanvas(effected, bgMode);
  }

  function fillSelectOptions(selectEl, items) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    for (const it of items) {
      const opt = document.createElement('option');
      opt.value = String(it.value);
      opt.textContent = String(it.label);
      selectEl.appendChild(opt);
    }
  }

  function initEffectsUi() {
    const fxOptions = [
      { value: 'none', label: '(Không)' },
      { value: 'pulse', label: 'Pulse (phóng/thu)' },
      { value: 'bounce', label: 'Bounce (nảy)' },
      { value: 'float', label: 'Float (lơ lửng)' },
      { value: 'spin', label: 'Spin (xoay)' },
      { value: 'shake', label: 'Shake (rung)' },
      { value: 'hue', label: 'Hue (đổi màu)' },
      { value: 'glow', label: 'Glow (phát sáng)' },
      { value: 'outline', label: 'Outline (viền)' }
    ];
    const amtOptions = [
      { value: 0, label: '0' },
      { value: 10, label: '10' },
      { value: 20, label: '20' },
      { value: 30, label: '30' },
      { value: 40, label: '40' },
      { value: 50, label: '50' },
      { value: 60, label: '60' },
      { value: 70, label: '70' },
      { value: 80, label: '80' },
      { value: 90, label: '90' },
      { value: 100, label: '100' }
    ];

    [elFx1, elFx2, elFx3].forEach((el) => fillSelectOptions(el, fxOptions));
    [elFx1Amt, elFx2Amt, elFx3Amt].forEach((el) => fillSelectOptions(el, amtOptions));

    // Reasonable defaults
    if (elFx1) elFx1.value = 'none';
    if (elFx2) elFx2.value = 'none';
    if (elFx3) elFx3.value = 'none';
    if (elFx1Amt) elFx1Amt.value = '0';
    if (elFx2Amt) elFx2Amt.value = '0';
    if (elFx3Amt) elFx3Amt.value = '0';
  }

  function safeColor(s, fallback) {
    const v = String(s || '').trim();
    if (!v) return fallback;
    return v;
  }

  function normalizeHexColor(s) {
    const v = String(s || '').trim();
    const m = v.match(/^#?([0-9a-fA-F]{6})$/);
    if (!m) return null;
    return '#' + m[1].toLowerCase();
  }

  function setSelectValue(sel, v) {
    try {
      if (!sel) return;
      const s = String(v);
      const opts = Array.from(sel.options || []);
      const exists = opts.some(o => String(o.value) === s);
      if (exists) sel.value = s;
    } catch (_) {}
  }

  function dispatchChange(el) {
    try {
      if (!el) return;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (_) {}
  }

  function getSelectNumericOptions(selectEl) {
    try {
      if (!selectEl) return [];
      const opts = Array.from(selectEl.options || []);
      const nums = opts
        .map((o) => Number(o.value))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      // unique
      return nums.filter((n, i) => i === 0 || n !== nums[i - 1]);
    } catch (_) {
      return [];
    }
  }

  function nearestOptionValue(options, value) {
    const v = Number(value);
    if (!Number.isFinite(v) || !options || !options.length) return null;
    let best = options[0];
    let bestD = Math.abs(best - v);
    for (let i = 1; i < options.length; i++) {
      const d = Math.abs(options[i] - v);
      if (d < bestD) {
        bestD = d;
        best = options[i];
      }
    }
    return best;
  }

  function bindSliderToSelect(selectEl, rangeEl, minusBtn, plusBtn, valEl) {
    if (!selectEl || !rangeEl) return;

    // Already bound: just resync UI.
    try {
      if (typeof rangeEl.__syncFromSelect === 'function') {
        rangeEl.__syncFromSelect();
        return;
      }
    } catch (_) {}

    const options = getSelectNumericOptions(selectEl);
    if (options.length) {
      try {
        rangeEl.min = String(options[0]);
        rangeEl.max = String(options[options.length - 1]);
      } catch (_) {}
    }

    function updateButtons(currentVal) {
      if (!options.length) return;
      const idx = options.indexOf(Number(currentVal));
      if (minusBtn) minusBtn.disabled = idx <= 0;
      if (plusBtn) plusBtn.disabled = idx < 0 ? false : idx >= options.length - 1;
    }

    function syncFromSelect() {
      const v = Number(selectEl.value);
      if (Number.isFinite(v)) {
        try { rangeEl.value = String(v); } catch (_) {}
        if (valEl) valEl.textContent = String(v);
        updateButtons(v);
      }
    }

    function setSelectAndNotify(v) {
      const next = options.length ? nearestOptionValue(options, v) : Number(v);
      if (next == null) return;
      setSelectValue(selectEl, next);
      dispatchChange(selectEl);
      syncFromSelect();
    }

    rangeEl.addEventListener('input', () => {
      setSelectAndNotify(rangeEl.value);
    });

    if (minusBtn) {
      minusBtn.addEventListener('click', () => {
        const cur = Number(selectEl.value);
        const idx = options.indexOf(cur);
        if (idx > 0) setSelectAndNotify(options[idx - 1]);
      });
    }
    if (plusBtn) {
      plusBtn.addEventListener('click', () => {
        const cur = Number(selectEl.value);
        const idx = options.indexOf(cur);
        if (idx >= 0 && idx < options.length - 1) setSelectAndNotify(options[idx + 1]);
      });
    }

    selectEl.addEventListener('change', syncFromSelect);
    syncFromSelect();

    // cache for later resync calls
    try { rangeEl.__syncFromSelect = syncFromSelect; } catch (_) {}
  }

  function setColorInputValue(el, v) {
    try {
      if (!el) return;
      const hex = normalizeHexColor(v);
      if (hex) el.value = hex;
    } catch (_) {}
  }

  function applyPresetById(id) {
    const pid = String(id || '').trim();
    const p = PRESETS.find(x => String(x.id) === pid);
    if (!p) return;

    try { if (elTxt && p.txt != null) elTxt.value = String(p.txt); } catch (_) {}
    try { if (elFont && p.font) elFont.value = String(p.font); } catch (_) {}
    if (p.size != null) setSelectValue(elSize, p.size);
    if (p.depth != null) setSelectValue(elDepth, p.depth);
    if (p.shadow != null) setSelectValue(elShadow, p.shadow);
    if (p.wobble != null) setSelectValue(elWobble, p.wobble);
    if (p.color != null) setColorInputValue(elColor, p.color);
    if (p.edge != null) setColorInputValue(elEdge, p.edge);
    if (p.bgMode != null) setSelectValue(elGifBgMode, p.bgMode || 'transparent');
    if (p.bgColor != null) setColorInputValue(elGifBgColor, p.bgColor || '#000000');

    // Effects (optional)
    try {
      if (elFx1) elFx1.value = String(p.fx1 || 'none');
      if (elFx2) elFx2.value = String(p.fx2 || 'none');
      if (elFx3) elFx3.value = String(p.fx3 || 'none');
      if (elFx1Amt) elFx1Amt.value = String(p.fx1Amt ?? 0);
      if (elFx2Amt) elFx2Amt.value = String(p.fx2Amt ?? 0);
      if (elFx3Amt) elFx3Amt.value = String(p.fx3Amt ?? 0);
    } catch (_) {}

    // If preset is image-only, auto-switch to image mode for convenience
    const src = String(p.source || '').trim();
    if (src === 'image' && elSourceMode) {
      elSourceMode.value = 'image';
    }

    try { syncSourceUi(); } catch (_) {}
    try { syncGifBgUi(); } catch (_) {}
    try {
      // keep sliders in sync when preset changes values programmatically
      if (elSizeRange) bindSliderToSelect(elSize, elSizeRange, elSizeMinus, elSizePlus, elSizeVal);
      if (elDepthRange) bindSliderToSelect(elDepth, elDepthRange, elDepthMinus, elDepthPlus, elDepthVal);
      if (elShadowRange) bindSliderToSelect(elShadow, elShadowRange, elShadowMinus, elShadowPlus, elShadowVal);
      if (elWobbleRange) bindSliderToSelect(elWobble, elWobbleRange, elWobbleMinus, elWobblePlus, elWobbleVal);
      if (elFx1AmtRange) bindSliderToSelect(elFx1Amt, elFx1AmtRange, elFx1AmtMinus, elFx1AmtPlus, elFx1AmtVal);
      if (elFx2AmtRange) bindSliderToSelect(elFx2Amt, elFx2AmtRange, elFx2AmtMinus, elFx2AmtPlus, elFx2AmtVal);
      if (elFx3AmtRange) bindSliderToSelect(elFx3Amt, elFx3AmtRange, elFx3AmtMinus, elFx3AmtPlus, elFx3AmtVal);
    } catch (_) {}
  }

  function drawTileThumb(cv, preset, tms) {
    if (!cv) return;
    const tctx = cv.getContext('2d', { alpha: true });
    const w = cv.width || 360;
    const h = cv.height || 120;
    cv.width = w;
    cv.height = h;

    // background
    const bgMode = String(preset.bgMode || 'transparent');
    const bg = normalizeHexColor(preset.bgColor) || '#0b1220';
    if (bgMode === 'solid') {
      tctx.fillStyle = bg;
      tctx.fillRect(0, 0, w, h);
    } else {
      tctx.clearRect(0, 0, w, h);
      const g = tctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, 'rgba(2,6,23,0.35)');
      g.addColorStop(1, 'rgba(15,23,42,0.25)');
      tctx.fillStyle = g;
      tctx.fillRect(0, 0, w, h);
    }

    const edge = normalizeHexColor(preset.edge) || '#38bdf8';
    const shadow = clamp(preset.shadow, 0, 40);
    const depth = clamp(preset.depth, 0, 80);
    const wobble = clamp(preset.wobble, 0, 18);
    const now = Number.isFinite(Number(tms)) ? Number(tms) : Date.now();
    const tiltX = wobble ? (Math.sin(now / 900) * wobble * 0.08) : 0;
    const tiltY = wobble ? (Math.cos(now / 950) * wobble * 0.08) : 0;

    // draw simplified preview
    const src = String(preset.source || 'text');
    if (src === 'image') {
      // placeholder "photo" with 3D feel
      const iw = Math.round(w * 0.55);
      const ih = Math.round(h * 0.70);
      const x = Math.round((w - iw) / 2);
      const y = Math.round((h - ih) / 2);

      // depth layers
      for (let i = depth; i >= 1; i -= 2) {
        const ox = Math.round(i * (1 + tiltX));
        const oy = Math.round(i * (1 + tiltY));
        tctx.globalAlpha = 0.06;
        tctx.fillStyle = 'rgba(226,232,240,0.18)';
        tctx.fillRect(x + ox, y + oy, iw, ih);
      }

      if (shadow > 0) {
        tctx.shadowColor = edge;
        tctx.shadowBlur = Math.max(6, Math.round(shadow * 0.8));
      }
      tctx.globalAlpha = 1;
      tctx.fillStyle = 'rgba(226,232,240,0.16)';
      tctx.fillRect(x, y, iw, ih);
      tctx.shadowColor = 'transparent';
      tctx.shadowBlur = 0;

      tctx.globalAlpha = 0.9;
      tctx.strokeStyle = edge;
      tctx.lineWidth = 3;
      tctx.strokeRect(x + 1, y + 1, iw - 2, ih - 2);
      tctx.globalAlpha = 1;
      return;
    }

    // text preview
    const text = String(preset.txt || 'CHỮ 3D');
    const fontPx = 44;
    const fill = normalizeHexColor(preset.color) || '#ffffff';
    const font = preset.font || "'Segoe UI', Tahoma, Arial, sans-serif";

    tctx.save();
    tctx.translate(w / 2, h / 2);
    tctx.font = `900 ${fontPx}px ${font}`;
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';

    const dx = Math.round(1 + tiltX);
    const dy = Math.round(1 + tiltY);
    tctx.fillStyle = edge;
    for (let i = Math.min(depth, 18); i >= 1; i--) {
      tctx.globalAlpha = 0.9;
      tctx.fillText(text, i * dx, i * dy);
    }

    if (shadow > 0) {
      tctx.shadowColor = 'rgba(0,0,0,0.45)';
      tctx.shadowBlur = shadow;
      tctx.shadowOffsetX = Math.round(shadow * 0.25);
      tctx.shadowOffsetY = Math.round(shadow * 0.35);
    }
    tctx.globalAlpha = 1;
    tctx.fillStyle = fill;
    tctx.fillText(text, 0, 0);
    tctx.restore();
  }

  function renderPresetGallery() {
    if (!elPresetGallery) return;
    elPresetGallery.textContent = '';

    const reduceMotion = (() => {
      try {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      } catch (_) {
        return false;
      }
    })();

    PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.title = String(p.name || p.id);

      const head = document.createElement('div');
      head.className = 'tileHead';

      const name = document.createElement('div');
      name.className = 'tileName';
      name.textContent = String(p.name || p.id);

      const badge = document.createElement('div');
      const src = String(p.source || 'text');
      badge.className = (src === 'image') ? 'badge secondary' : 'badge';
      badge.textContent = (src === 'image') ? 'ẢNH' : 'CHỮ';

      head.appendChild(name);
      head.appendChild(badge);

      const cv = document.createElement('canvas');
      cv.width = 360;
      cv.height = 120;

      btn.appendChild(head);
      btn.appendChild(cv);

      btn.addEventListener('click', () => {
        try { if (elPreset) elPreset.value = String(p.id); } catch (_) {}
        applyPresetById(p.id);
        syncSourceUi();
        syncGifBgUi();
        onAnyChange();
      });

      elPresetGallery.appendChild(btn);

      // Static initial draw
      drawTileThumb(cv, p, performance.now());

      // Animate only when hovered/focused (keeps CPU low)
      let raf = 0;
      const start = () => {
        if (reduceMotion) return;
        if (raf) return;
        const tick = (t) => {
          drawTileThumb(cv, p, t);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
      const stop = () => {
        if (!raf) return;
        try { cancelAnimationFrame(raf); } catch (_) {}
        raf = 0;
        drawTileThumb(cv, p, performance.now());
      };

      btn.addEventListener('mouseenter', start);
      btn.addEventListener('mouseleave', stop);
      btn.addEventListener('focus', start);
      btn.addEventListener('blur', stop);
    });
  }

  function renderPresetButtonsInto(containerEl, filterFn, modeToSet) {
    if (!containerEl) return;
    containerEl.textContent = '';

    const activeId = String(elPreset?.value || '').trim();
    const items = PRESETS.filter(filterFn);
    for (const p of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'presetBtn' + (String(p.id) === activeId ? ' is-active' : '');
      btn.title = String(p.name || p.id);

      const cv = document.createElement('canvas');
      cv.className = 'presetThumb';
      cv.width = 220;
      cv.height = 88;
      try { drawTileThumb(cv, p, performance.now()); } catch (_) {}

      const name = document.createElement('div');
      name.className = 'presetName';
      name.textContent = String(p.name || p.id);

      const meta = document.createElement('div');
      meta.className = 'presetMeta';

      if (p.fx1 && String(p.fx1) !== 'none') {
        const fx = document.createElement('span');
        fx.className = 'chip';
        fx.textContent = 'FX';
        meta.appendChild(fx);
      }

      btn.appendChild(cv);
      btn.appendChild(name);
      btn.appendChild(meta);

      btn.addEventListener('click', () => {
        setSourceMode(modeToSet);
        try { if (elPreset) elPreset.value = String(p.id); } catch (_) {}
        applyPresetById(p.id);
        onAnyChange();
        renderPresetList();
      });

      containerEl.appendChild(btn);
    }
  }

  function renderPresetList() {
    // New 3-column UI uses two separate lists; keep fallback to old single list.
    const hasSplit = !!(elPresetListText || elPresetListImage);
    if (!hasSplit && !elPresetList) return;

    const isImage = (p) => String(p.source || 'text') === 'image';
    const isText = (p) => !isImage(p);

    if (elPresetListText) {
      renderPresetButtonsInto(elPresetListText, isText, 'text');
    }
    if (elPresetListImage) {
      renderPresetButtonsInto(elPresetListImage, isImage, 'image');
    }

    // Fallback: single list shows current mode only.
    if (elPresetList && !hasSplit) {
      const mode = getSourceMode();
      renderPresetButtonsInto(elPresetList, mode === 'image' ? isImage : isText, mode);
    }
  }

  function hexToInt(hex) {
    const h = normalizeHexColor(hex);
    if (!h) return null;
    return parseInt(h.slice(1), 16);
  }

  function measureText(text, fontPx, fontFamily) {
    const mcv = document.createElement('canvas');
    const mctx = mcv.getContext('2d');
    mctx.font = `900 ${fontPx}px ${fontFamily}`;
    const metrics = mctx.measureText(text);
    const w = Math.ceil(metrics.width);
    const h = Math.ceil(fontPx * 1.2);
    return { w, h };
  }

  function resizeToFit(text, fontPx, depthPx) {
    const pad = Math.max(40, Math.round(fontPx * 0.35));
    const m = measureText(text, fontPx, elFont.value);
    const w = clamp(m.w + pad * 2 + depthPx * 2 + 20, 320, 1920);
    const h = clamp(m.h + pad * 2 + depthPx * 2 + 20, 180, 1080);
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    return { w: canvas.width, h: canvas.height, pad };
  }

  function resizeCanvasToFitImage(img, depthPx) {
    const pad = 60;
    const nw = Math.max(1, Math.round(img?.naturalWidth || img?.width || 800));
    const nh = Math.max(1, Math.round(img?.naturalHeight || img?.height || 450));
    const maxW = 1200;
    const maxH = 650;
    const scale = Math.min(1, maxW / nw, maxH / nh);
    const drawW = Math.max(1, Math.round(nw * scale));
    const drawH = Math.max(1, Math.round(nh * scale));

    const w = clamp(drawW + pad * 2 + depthPx * 2 + 20, 320, 1920);
    const h = clamp(drawH + pad * 2 + depthPx * 2 + 20, 180, 1080);
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    return { w: canvas.width, h: canvas.height, pad, drawW, drawH };
  }

  function draw3DOnce(opts) {
    const text = String(opts.text || '').trim() || 'CHỮ 3D';
    const fontPx = clamp(opts.fontPx, 24, 260);
    const depth = clamp(opts.depth, 0, 80);
    const shadow = clamp(opts.shadow, 0, 40);
    const fill = safeColor(opts.fill, '#ffffff');
    const edge = safeColor(opts.edge, '#0ea5e9');
    const tiltX = Number(opts.tiltX) || 0;
    const tiltY = Number(opts.tiltY) || 0;

    const size = resizeToFit(text, fontPx, depth);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Transparent background; draw a faint guide gradient only for preview readability.
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, 'rgba(2,6,23,0.35)');
    g.addColorStop(1, 'rgba(15,23,42,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.font = `900 ${fontPx}px ${elFont.value}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Drop shadow for main face
    if (shadow > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = shadow;
      ctx.shadowOffsetX = Math.round(shadow * 0.25);
      ctx.shadowOffsetY = Math.round(shadow * 0.35);
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }

    // Extrude: draw text repeatedly with offset
    const dx = Math.round(1 + tiltX);
    const dy = Math.round(1 + tiltY);
    ctx.fillStyle = edge;
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    for (let i = depth; i >= 1; i--) {
      const ox = i * dx;
      const oy = i * dy;
      ctx.globalAlpha = 0.92;
      ctx.fillText(text, ox, oy);
    }

    // Face
    ctx.globalAlpha = 1;
    ctx.fillStyle = fill;
    if (shadow > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = shadow;
      ctx.shadowOffsetX = Math.round(shadow * 0.25);
      ctx.shadowOffsetY = Math.round(shadow * 0.35);
    }
    ctx.fillText(text, 0, 0);

    // Specular highlight
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, -Math.round(fontPx * 0.03), -Math.round(fontPx * 0.06));

    ctx.restore();

    // Clear preview background to true transparent for export: redraw on transparent
    // (Keep preview gradient only visually; for export we re-render without it.)
    return { w: canvas.width, h: canvas.height };
  }

  function drawImage3DOnce(opts) {
    const img = opts.img || null;
    const depth = clamp(opts.depth, 0, 80);
    const shadow = clamp(opts.shadow, 0, 40);
    const edge = safeColor(opts.edge, '#0ea5e9');
    const tiltX = Number(opts.tiltX) || 0;
    const tiltY = Number(opts.tiltY) || 0;

    const size = resizeCanvasToFitImage(img, depth);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // preview gradient
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, 'rgba(2,6,23,0.35)');
    g.addColorStop(1, 'rgba(15,23,42,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const dx = Math.round(1 + tiltX);
    const dy = Math.round(1 + tiltY);

    ctx.save();
    ctx.translate(cx, cy);

    if (!img) {
      ctx.fillStyle = 'rgba(226,232,240,0.85)';
      ctx.font = "900 34px 'Segoe UI', Tahoma, Arial, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Chọn ảnh để tạo GIF 3D', 0, 0);
      ctx.restore();
      return;
    }

    const x = -size.drawW / 2;
    const y = -size.drawH / 2;

    // Depth layers
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    for (let i = depth; i >= 1; i--) {
      const ox = i * dx;
      const oy = i * dy;
      ctx.globalAlpha = 0.08;
      ctx.drawImage(img, x + ox, y + oy, size.drawW, size.drawH);
    }

    // Drop shadow
    if (shadow > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = shadow;
      ctx.shadowOffsetX = Math.round(shadow * 0.25);
      ctx.shadowOffsetY = Math.round(shadow * 0.35);
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }

    ctx.globalAlpha = 1;
    ctx.drawImage(img, x, y, size.drawW, size.drawH);

    // Glow edge
    if (shadow > 0) {
      ctx.shadowColor = edge;
      ctx.shadowBlur = Math.max(6, Math.round(shadow * 0.8));
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(img, x, y, size.drawW, size.drawH);
    }

    ctx.restore();
  }

  function renderTextToTransparentCanvas(tiltX, tiltY) {
    const text = String(elTxt.value || '').trim() || 'CHỮ 3D';
    const fontPx = clamp(elSize.value, 24, 260);
    const depth = clamp(elDepth.value, 0, 80);
    const shadow = clamp(elShadow.value, 0, 40);
    const fill = safeColor(elColor.value, '#ffffff');
    const edge = safeColor(elEdge.value, '#0ea5e9');

    // Resize based on content
    const m = resizeToFit(text, fontPx, depth);

    // Draw transparent output
    const out = document.createElement('canvas');
    out.width = m.w;
    out.height = m.h;
    const o = out.getContext('2d', { alpha: true });

    const cx = out.width / 2;
    const cy = out.height / 2;

    o.save();
    o.translate(cx, cy);
    o.font = `900 ${fontPx}px ${elFont.value}`;
    o.textAlign = 'center';
    o.textBaseline = 'middle';

    // Extrude
    const dx = Math.round(1 + (Number(tiltX) || 0));
    const dy = Math.round(1 + (Number(tiltY) || 0));
    o.fillStyle = edge;
    o.shadowColor = 'transparent';
    o.shadowBlur = 0;

    for (let i = depth; i >= 1; i--) {
      o.globalAlpha = 0.92;
      o.fillText(text, i * dx, i * dy);
    }

    // Face shadow
    if (shadow > 0) {
      o.shadowColor = 'rgba(0,0,0,0.45)';
      o.shadowBlur = shadow;
      o.shadowOffsetX = Math.round(shadow * 0.25);
      o.shadowOffsetY = Math.round(shadow * 0.35);
    } else {
      o.shadowColor = 'transparent';
      o.shadowBlur = 0;
      o.shadowOffsetX = 0;
      o.shadowOffsetY = 0;
    }

    o.globalAlpha = 1;
    o.fillStyle = fill;
    o.fillText(text, 0, 0);

    // highlight
    o.shadowColor = 'transparent';
    o.shadowBlur = 0;
    o.globalAlpha = 0.18;
    o.fillStyle = '#ffffff';
    o.fillText(text, -Math.round(fontPx * 0.03), -Math.round(fontPx * 0.06));

    o.restore();
    return out;
  }

  function resizeImageToFitExport(img, depthPx, shadowPx) {
    const pad = 60;
    const nw = Math.max(1, Math.round(img?.naturalWidth || img?.width || 800));
    const nh = Math.max(1, Math.round(img?.naturalHeight || img?.height || 450));
    const maxEdge = 900;
    const scale = Math.min(1, maxEdge / Math.max(nw, nh));
    const drawW = Math.max(1, Math.round(nw * scale));
    const drawH = Math.max(1, Math.round(nh * scale));
    const extra = Math.round(Math.max(depthPx * 2, 0) + Math.max(shadowPx, 0) * 1.2);
    const w = clamp(drawW + pad * 2 + extra + 20, 320, 1920);
    const h = clamp(drawH + pad * 2 + extra + 20, 180, 1080);
    return { w, h, drawW, drawH, pad };
  }

  function renderImageToTransparentCanvas(tiltX, tiltY) {
    const img = selectedImage;
    const depth = clamp(elDepth.value, 0, 80);
    const shadow = clamp(elShadow.value, 0, 40);
    const edge = safeColor(elEdge.value, '#0ea5e9');

    if (!img) {
      const out = document.createElement('canvas');
      out.width = 900;
      out.height = 450;
      const o = out.getContext('2d', { alpha: true });
      o.fillStyle = 'rgba(255,255,255,0.9)';
      o.font = "900 34px 'Segoe UI', Tahoma, Arial, sans-serif";
      o.textAlign = 'center';
      o.textBaseline = 'middle';
      o.fillText('Chưa có ảnh', out.width / 2, out.height / 2);
      return out;
    }

    const m = resizeImageToFitExport(img, depth, shadow);
    const out = document.createElement('canvas');
    out.width = Math.round(m.w);
    out.height = Math.round(m.h);
    const o = out.getContext('2d', { alpha: true });

    const cx = out.width / 2;
    const cy = out.height / 2;
    const dx = Math.round(1 + (Number(tiltX) || 0));
    const dy = Math.round(1 + (Number(tiltY) || 0));
    const x = -m.drawW / 2;
    const y = -m.drawH / 2;

    o.save();
    o.translate(cx, cy);

    // Depth layers
    o.shadowColor = 'transparent';
    o.shadowBlur = 0;
    for (let i = depth; i >= 1; i--) {
      const ox = i * dx;
      const oy = i * dy;
      o.globalAlpha = 0.08;
      o.drawImage(img, x + ox, y + oy, m.drawW, m.drawH);
    }

    // Drop shadow
    if (shadow > 0) {
      o.shadowColor = 'rgba(0,0,0,0.45)';
      o.shadowBlur = shadow;
      o.shadowOffsetX = Math.round(shadow * 0.25);
      o.shadowOffsetY = Math.round(shadow * 0.35);
    } else {
      o.shadowColor = 'transparent';
      o.shadowBlur = 0;
      o.shadowOffsetX = 0;
      o.shadowOffsetY = 0;
    }

    o.globalAlpha = 1;
    o.drawImage(img, x, y, m.drawW, m.drawH);

    // Glow edge
    if (shadow > 0) {
      o.shadowColor = edge;
      o.shadowBlur = Math.max(6, Math.round(shadow * 0.8));
      o.shadowOffsetX = 0;
      o.shadowOffsetY = 0;
      o.globalAlpha = 0.9;
      o.drawImage(img, x, y, m.drawW, m.drawH);
    }

    o.restore();
    return out;
  }

  function renderToTransparentCanvas(tiltX, tiltY) {
    return (getSourceMode() === 'image')
      ? renderImageToTransparentCanvas(tiltX, tiltY)
      : renderTextToTransparentCanvas(tiltX, tiltY);
  }

  function renderFrameCanvas(tiltX, tiltY, bgMode) {
    const out = renderToTransparentCanvas(tiltX, tiltY);
    if (!bgMode || !bgMode.type) return out;

    try {
      if (bgMode.type === 'solid') {
        const bg = safeColor(bgMode.color, '#000000');
        const tmp = document.createElement('canvas');
        tmp.width = out.width;
        tmp.height = out.height;
        const tctx = tmp.getContext('2d', { alpha: true });
        tctx.fillStyle = bg;
        tctx.fillRect(0, 0, tmp.width, tmp.height);
        tctx.drawImage(out, 0, 0);
        return tmp;
      }

      if (bgMode.type === 'key') {
        const key = safeColor(bgMode.color, '#ff00ff');
        const tmp = document.createElement('canvas');
        tmp.width = out.width;
        tmp.height = out.height;
        const tctx = tmp.getContext('2d', { alpha: false });
        tctx.fillStyle = key;
        tctx.fillRect(0, 0, tmp.width, tmp.height);
        tctx.drawImage(out, 0, 0);
        return tmp;
      }
    } catch (_) {}

    return out;
  }

  function updatePreview() {
    const depth = clamp(elDepth.value, 0, 80);
    const shadow = clamp(elShadow.value, 0, 40);

    // small wobble in preview, just for look
    const wob = clamp(elWobble.value, 0, 18);
    const tiltX = wob ? (Math.sin(Date.now() / 800) * wob * 0.08) : 0;
    const tiltY = wob ? (Math.cos(Date.now() / 900) * wob * 0.08) : 0;

    // Show an export-accurate preview (including Effects). Keep a faint background for readability.
    const bgMode = String((elGifBgMode && elGifBgMode.value) || 'transparent');
    const bgEnabled = (bgMode === 'solid');
    const bgColor = normalizeHexColor(elGifBgColor ? elGifBgColor.value : '') || '#000000';
    const t01 = (Date.now() % 5000) / 5000;
    const frame = renderFinalCanvas(tiltX, tiltY, bgEnabled ? { type: 'solid', color: bgColor } : null, t01);

    // preview background
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, 'rgba(2,6,23,0.35)');
    g.addColorStop(1, 'rgba(15,23,42,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // fit draw
    const scale = Math.min(1, (canvas.width - 40) / frame.width, (canvas.height - 40) / frame.height);
    const dw = Math.round(frame.width * scale);
    const dh = Math.round(frame.height * scale);
    const dx = Math.round((canvas.width - dw) / 2);
    const dy = Math.round((canvas.height - dh) / 2);
    ctx.drawImage(frame, dx, dy, dw, dh);
  }

  function setDownloadLink(dataUrl, ext) {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `text3d_${Date.now()}.${ext}`;
      a.textContent = `⬇️ Tải ${ext.toUpperCase()}`;
      downloadEl.innerHTML = '';
      downloadEl.appendChild(a);
    } catch (_) {
      downloadEl.textContent = '';
    }
  }

  function postToOpener(kind, dataUrl, w, h, asBackground) {
    if (!window.opener || !token) {
      alert('Không có cửa sổ editor để chèn. Bạn có thể tải xuống.');
      return;
    }
    try {
      window.opener.postMessage({
        type: 'sli3d.result',
        token,
        kind,
        dataUrl,
        width: w,
        height: h,
        asBackground: !!asBackground
      }, '*');
    } catch (e) {
      console.error(e);
      alert('Không gửi được dữ liệu về editor.');
    }
  }

  async function toDataUrl(canvas, mime, quality) {
    mime = mime || 'image/png';
    if (canvas.toDataURL) return canvas.toDataURL(mime, quality);
    return '';
  }

  async function ensureGifJs() {
    if (window.GIF) return true;
    setStatus('Đang tải thư viện GIF…');

    const candidates = [
      // Prefer local (works offline)
      '/tools/vendor/gif/gif.js',
      // Fallback to CDN
      'https://unpkg.com/gif.js.optimized@1.0.1/dist/gif.js'
    ];

    for (const src of candidates) {
      // eslint-disable-next-line no-await-in-loop
      const ok = await new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = () => resolve(!!window.GIF);
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
      });
      if (ok) {
        // Remember the worker script path for this environment.
        window.__gifWorkerScript = src.startsWith('/tools/')
          ? '/tools/vendor/gif/gif.worker.js'
          : 'https://unpkg.com/gif.js.optimized@1.0.1/dist/gif.worker.js';
        return true;
      }
    }

    return false;
  }

  async function makePng() {
    if (getSourceMode() === 'image' && !selectedImage) {
      alert('Bạn đang ở chế độ Ảnh. Hãy chọn ảnh trước.');
      return;
    }
    setStatus('Đang tạo PNG…');
    const out = renderFinalCanvas(0, 0, null, 0);
    const dataUrl = await toDataUrl(out, 'image/png');
    lastPng = { dataUrl, w: out.width, h: out.height };
    btnInsertPng.disabled = !dataUrl;
    if (btnInsertPngBg) btnInsertPngBg.disabled = !dataUrl;
    setDownloadLink(dataUrl, 'png');
    setStatus('✅ PNG sẵn sàng');
  }

  async function makeGif() {
    if (getSourceMode() === 'image' && !selectedImage) {
      alert('Bạn đang ở chế độ Ảnh. Hãy chọn ảnh trước.');
      return;
    }
    const wobble = clamp(elWobble.value, 0, 18);
    if (wobble <= 0) {
      alert('GIF cần biên độ rung > 0 (kéo thanh "biên độ rung").');
      return;
    }

    const bgMode = String((elGifBgMode && elGifBgMode.value) || 'transparent');
    const bgEnabled = (bgMode === 'solid');
    const bgColor = normalizeHexColor(elGifBgColor ? elGifBgColor.value : '') || '#000000';
    const keyColor = '#ff00ff';
    if (!bgEnabled && getSourceMode() !== 'image') {
      // Avoid making the text color equal to the transparency key
      const c1 = normalizeHexColor(elColor.value);
      const c2 = normalizeHexColor(elEdge.value);
      if (c1 === keyColor || c2 === keyColor) {
        alert('Màu chữ/cạnh đang trùng với màu key trong suốt (#ff00ff). Hãy đổi màu khác hoặc bật nền GIF.');
        return;
      }
    }

    const ok = await ensureGifJs();
    if (!ok) {
      alert('Không tải được thư viện GIF (có thể do mất mạng). Bạn vẫn có thể dùng PNG.');
      setStatus('');
      return;
    }

    setStatus('Đang render GIF…');
    resetGifProgress();
    setGifProgress(0);
    btnGif.disabled = true;
    btnInsertGif.disabled = true;
    btnInsertGif.classList.add('is-hidden');
    if (btnInsertGifBg) { btnInsertGifBg.disabled = true; btnInsertGifBg.classList.add('is-hidden'); }

    try {
      const frames = 18;
      const delay = 60;

      // Build one canvas size
      const out0 = renderFinalCanvas(0, 0, bgEnabled ? { type: 'solid', color: bgColor } : { type: 'key', color: keyColor }, 0);
      const w = out0.width;
      const h = out0.height;

      const gif = new window.GIF({
        workers: 2,
        quality: 10,
        width: w,
        height: h,
        workerScript: String(window.__gifWorkerScript || '/tools/vendor/gif/gif.worker.js'),
        ...(bgEnabled
          ? { background: bgColor }
          : { background: keyColor, transparent: (hexToInt(keyColor) ?? 0xff00ff) })
      });

      // progress in [0..1]
      try {
        gif.on('progress', (p) => {
          setGifProgress(p);
        });
      } catch (_) {}

      for (let i = 0; i < frames; i++) {
        const t = (i / frames) * Math.PI * 2;
        const t01 = i / Math.max(1, frames - 1);
        const tiltX = Math.sin(t) * wobble * 0.10;
        const tiltY = Math.cos(t) * wobble * 0.10;
        const frameCanvas = renderFinalCanvas(tiltX, tiltY, bgEnabled ? { type: 'solid', color: bgColor } : { type: 'key', color: keyColor }, t01);
        gif.addFrame(frameCanvas, { copy: true, delay });
      }

      const blob = await new Promise((resolve) => {
        gif.on('finished', (b) => resolve(b));
        gif.render();
      });

      if (!blob) throw new Error('GIF render failed');

      const dataUrl = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.readAsDataURL(blob);
      });

      lastGif = { dataUrl, w, h };
      btnInsertGif.disabled = !dataUrl;
      if (dataUrl) btnInsertGif.classList.remove('is-hidden');
      else btnInsertGif.classList.add('is-hidden');
      if (btnInsertGifBg) {
        btnInsertGifBg.disabled = !dataUrl;
        if (dataUrl) btnInsertGifBg.classList.remove('is-hidden');
        else btnInsertGifBg.classList.add('is-hidden');
      }
      setDownloadLink(dataUrl, 'gif');
      setGifProgress(1);
      setStatus('✅ GIF sẵn sàng');
    } catch (e) {
      console.error(e);
      alert('Không thể tạo GIF. Dùng PNG giúp mình nhé.');
      setStatus('');
    } finally {
      btnGif.disabled = false;
      // keep progress visible if success, hide on error
      if (!lastGif || !lastGif.dataUrl) resetGifProgress();
    }
  }

  // bindings
  btnClose.addEventListener('click', () => window.close());

  btnPng.addEventListener('click', () => { makePng(); });
  btnGif.addEventListener('click', () => { makeGif(); });

  btnInsertPng.addEventListener('click', () => {
    if (!lastPng) return;
    postToOpener('png', lastPng.dataUrl, lastPng.w, lastPng.h);
  });

  btnInsertGif.addEventListener('click', () => {
    if (!lastGif) return;
    postToOpener('gif', lastGif.dataUrl, lastGif.w, lastGif.h);
  });

  if (btnInsertPngBg) {
    btnInsertPngBg.addEventListener('click', () => {
      if (!lastPng) return;
      postToOpener('png', lastPng.dataUrl, lastPng.w, lastPng.h, true);
    });
  }

  if (btnInsertGifBg) {
    btnInsertGifBg.addEventListener('click', () => {
      if (!lastGif) return;
      postToOpener('gif', lastGif.dataUrl, lastGif.w, lastGif.h, true);
    });
  }

  if (btnInsertWebmBg) {
    btnInsertWebmBg.addEventListener('click', () => {
      if (btnInsertWebm && !btnInsertWebm.disabled) {
        btnInsertWebm.click();
      }
    });
  }

  // live preview
  const onAnyChange = () => {
    lastPng = null;
    lastGif = null;
    btnInsertPng.disabled = true;
    if (btnInsertPngBg) btnInsertPngBg.disabled = true;
    btnInsertGif.disabled = true;
    btnInsertGif.classList.add('is-hidden');
    if (btnInsertGifBg) { btnInsertGifBg.disabled = true; btnInsertGifBg.classList.add('is-hidden'); }
    resetGifProgress();
    downloadEl.textContent = '';
    setStatus('');
    updatePreview();
  };

  // Toggle background color input
  function syncGifBgUi() {
    try {
      if (!elGifBgColor) return;
      const on = String((elGifBgMode && elGifBgMode.value) || 'transparent') === 'solid';
      elGifBgColor.disabled = !on;
      elGifBgColor.style.opacity = on ? '1' : '0.6';
    } catch (_) {}
  }

  [elTxt, elPreset, elSourceMode, elSize, elDepth, elColor, elEdge, elFont, elShadow, elWobble, elGifBgMode, elGifBgColor].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', onAnyChange);
    el.addEventListener('change', onAnyChange);
  });

  // Effects controls
  [elFx1, elFx1Amt, elFx2, elFx2Amt, elFx3, elFx3Amt].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', onAnyChange);
    el.addEventListener('change', onAnyChange);
  });

  if (elSourceMode) {
    elSourceMode.addEventListener('change', () => {
      syncSourceUi();
      onAnyChange();
    });
  }

  // mode=text|image is handled by left panel visibility + getSourceMode enforcement

  async function loadSelectedFile(file) {
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      alert('File không phải ảnh.');
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = () => reject(new Error('read failed'));
        r.readAsDataURL(file);
      });

      const img = new Image();
      img.decoding = 'async';
      img.src = dataUrl;
      try {
        await img.decode();
      } catch (_) {
        await new Promise((resolve, reject) => {
          img.onload = () => resolve(true);
          img.onerror = () => reject(new Error('load failed'));
        });
      }

      selectedImage = img;
      selectedImageName = String(file.name || '');
      try {
        if (elImgThumb) {
          elImgThumb.src = img.src;
          elImgThumb.classList.remove('is-hidden');
        }
      } catch (_) {}
      if (elSourceMode) elSourceMode.value = 'image';
      syncSourceUi();
      onAnyChange();
    } catch (e) {
      console.error(e);
      alert('Không đọc được ảnh.');
    }
  }

  if (elImgFile) {
    elImgFile.addEventListener('change', () => {
      const f = elImgFile.files && elImgFile.files[0];
      loadSelectedFile(f);
    });
  }

  // init effects UI
  try { initEffectsUi(); } catch (_) {}

  // Bind sliders (selects stay hidden as source of truth)
  try {
    bindSliderToSelect(elSize, elSizeRange, elSizeMinus, elSizePlus, elSizeVal);
    bindSliderToSelect(elDepth, elDepthRange, elDepthMinus, elDepthPlus, elDepthVal);
    bindSliderToSelect(elShadow, elShadowRange, elShadowMinus, elShadowPlus, elShadowVal);
    bindSliderToSelect(elWobble, elWobbleRange, elWobbleMinus, elWobblePlus, elWobbleVal);
    bindSliderToSelect(elFx1Amt, elFx1AmtRange, elFx1AmtMinus, elFx1AmtPlus, elFx1AmtVal);
    bindSliderToSelect(elFx2Amt, elFx2AmtRange, elFx2AmtMinus, elFx2AmtPlus, elFx2AmtVal);
    bindSliderToSelect(elFx3Amt, elFx3AmtRange, elFx3AmtMinus, elFx3AmtPlus, elFx3AmtVal);
  } catch (_) {}

  if (btnClearImg) {
    btnClearImg.addEventListener('click', () => {
      selectedImage = null;
      selectedImageName = '';
      try { if (elImgFile) elImgFile.value = ''; } catch (_) {}
      try {
        if (elImgThumb) {
          elImgThumb.src = '';
          elImgThumb.classList.add('is-hidden');
        }
      } catch (_) {}
      onAnyChange();
    });
  }

  if (elGifBgMode) {
    elGifBgMode.addEventListener('change', () => {
      syncGifBgUi();
      onAnyChange();
    });
  }

  if (elPreset) {
    // Fill preset options
    try {
      PRESETS.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = String(p.id);
        opt.textContent = String(p.name);
        elPreset.appendChild(opt);
      });
    } catch (_) {}

    elPreset.addEventListener('change', () => {
      const v = String(elPreset.value || '').trim();
      if (!v) return;
      applyPresetById(v);
      syncGifBgUi();
      onAnyChange();
      renderPresetList();
    });
  }

  // Left collapsible module: set mode when user expands
  function wireLeftDetails(detailsEl, mode) {
    if (!detailsEl) return;

    function closeOthers() {
      try {
        if (mode !== 'text' && elLeftText) elLeftText.open = false;
        if (mode !== 'image' && elLeftImage) elLeftImage.open = false;
        if (mode !== 'intro' && elLeftIntro) elLeftIntro.open = false;
      } catch (_) {}
    }

    detailsEl.addEventListener('toggle', () => {
      if (!detailsEl.open) return;
      closeOthers();
      if (mode === 'intro') {
        setUiMode('intro');
      } else {
        setUiMode('text3d');
        setSourceMode(mode);
        onAnyChange();
      }
    });

    const summary = detailsEl.querySelector('summary');
    if (summary) {
      summary.addEventListener('click', () => {
        closeOthers();
        if (mode === 'intro') {
          setUiMode('intro');
        } else {
          setUiMode('text3d');
          setSourceMode(mode);
        }
      });
    }
  }

  wireLeftDetails(elLeftText, 'text');
  wireLeftDetails(elLeftImage, 'image');
  wireLeftDetails(elLeftIntro, 'intro');

  // Optional: open Media Editor from Intro panel
  try {
    if (btnIntroOpenMediaEditor) {
      btnIntroOpenMediaEditor.addEventListener('click', () => {
        const w = 1100;
        const h = 760;
        const left = Math.max(10, Math.round((window.screenX || 0) + (window.outerWidth - w) / 2));
        const top = Math.max(10, Math.round((window.screenY || 0) + (window.outerHeight - h) / 2));
        const url = '/tools/media-editor.html';
        try {
          window.open(url, 'sli_media_editor_tool', `width=${w},height=${h},left=${left},top=${top}`);
        } catch (_) {
          window.open(url, '_blank');
        }
      });
    }
  } catch (_) {}

  // Apply initial mode (if provided) but keep UI switchable.
  if (initialMode === 'intro') {
    try {
      setUiMode('intro');
      if (elLeftIntro) elLeftIntro.open = true;
    } catch (_) {}
  } else if (initialMode === 'image' || initialMode === 'text') {
    try {
      setUiMode('text3d');
      setSourceMode(initialMode);
      if (initialMode === 'image' && elLeftImage) elLeftImage.open = true;
      if (initialMode === 'text' && elLeftText) elLeftText.open = true;
    } catch (_) {}
  }

  // default mode
  if (initialMode !== 'intro') {
    try { setUiMode('text3d'); } catch (_) {}
  }

  syncGifBgUi();
  syncSourceUi();
  renderPresetList();

  // Initial draw + light preview loop
  updatePreview();
  let raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    updatePreview();
  }
  raf = requestAnimationFrame(loop);

  window.addEventListener('beforeunload', () => {
    try { cancelAnimationFrame(raf); } catch (_) {}
  });
})();
