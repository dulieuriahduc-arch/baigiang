(function () {
  'use strict';

  // Embedded Intro designer for tools/text3d.html
  // Uses the same popup token + postMessage protocol as tools/intro.js

  const qs = new URLSearchParams(window.location.search);
  const token = String(qs.get('token') || '').trim();

  const canvas = document.getElementById('cvIntro');
  if (!canvas) return;

  const ctx = canvas.getContext('2d', { alpha: true });

  // Shared status/download slots from text3d layout
  const statusEl = document.getElementById('status');
  const downloadEl = document.getElementById('download');

  const elIntroType = document.getElementById('intro_introType');
  const elVideoBox = document.getElementById('intro_videoBox');
  const elVideoFile = document.getElementById('intro_videoFile');

  const elTitleText = document.getElementById('intro_titleText');
  const elSubText = document.getElementById('intro_subText');
  const elTitleColor = document.getElementById('intro_titleColor');
  const elAccentColor = document.getElementById('intro_accentColor');
  const elPresetList = document.getElementById('intro_presetList');
  const elTheme = document.getElementById('intro_theme');
  const elTitleStyle = document.getElementById('intro_titleStyle');
  const elTitleFont = document.getElementById('intro_titleFont');
  const elSubFont = document.getElementById('intro_subFont');
  const elBgStyle = document.getElementById('intro_bgStyle');
  const elOverlayStyle = document.getElementById('intro_overlayStyle');
  const elParticleLevel = document.getElementById('intro_particleLevel');
  const elGlowLevel = document.getElementById('intro_glowLevel');
  const elVignetteLevel = document.getElementById('intro_vignetteLevel');

  const elEffectTitle = document.getElementById('intro_effectTitle');
  const elEffectSub = document.getElementById('intro_effectSub');
  const elEffectBg = document.getElementById('intro_effectBg');
  const elEffectList = document.getElementById('intro_effectList');

  const elFxOnBg = document.getElementById('intro_fxOnBg');
  const elFxOnTitle = document.getElementById('intro_fxOnTitle');
  const elFxOnSub = document.getElementById('intro_fxOnSub');

  const btnFxTargetTitle = document.getElementById('intro_fxTargetTitle');
  const btnFxTargetSub = document.getElementById('intro_fxTargetSub');
  const btnFxTargetBg = document.getElementById('intro_fxTargetBg');
  const curFxTitle = document.getElementById('intro_curFxTitle');
  const curFxSub = document.getElementById('intro_curFxSub');
  const curFxBg = document.getElementById('intro_curFxBg');

  const elDuration = document.getElementById('intro_duration');
  const elFps = document.getElementById('intro_fps');
  const elBgMode = document.getElementById('intro_bgMode');
  const elBgColor = document.getElementById('intro_bgColor');

  const elShapeType = document.getElementById('intro_shapeType');
  const btnAddShape = document.getElementById('intro_btnAddShape');
  const elObjectList = document.getElementById('intro_objectList');
  const btnObjUp = document.getElementById('intro_btnObjUp');
  const btnObjDown = document.getElementById('intro_btnObjDown');
  const btnDeleteObj = document.getElementById('intro_btnDeleteObj');
  const elObjProps = document.getElementById('intro_objProps');

  const btnAlignLeft = document.getElementById('intro_btnAlignLeft');
  const btnAlignCenterX = document.getElementById('intro_btnAlignCenterX');
  const btnAlignRight = document.getElementById('intro_btnAlignRight');
  const btnAlignTop = document.getElementById('intro_btnAlignTop');
  const btnAlignCenterY = document.getElementById('intro_btnAlignCenterY');
  const btnAlignBottom = document.getElementById('intro_btnAlignBottom');

  // Convert panel buttons
  const btnMake = document.getElementById('btnWebm');
  const btnInsert = document.getElementById('btnInsertWebm');
  const btnInsertBg = document.getElementById('btnInsertWebmBg');

  let lastBlob = null;
  let lastMeta = null;

  let bgVideo = null; // HTMLVideoElement
  let bgVideoUrl = '';

  let activeFxTarget = 'title'; // 'title' | 'sub' | 'bg'

  // Object model (layers)
  const objects = [];
  let selectedObjId = '';
  const hitBoxes = new Map();

  // Drag / resize interaction
  let dragState = null;
  const HANDLE_PAD = 10;

  const INTRO_THEMES = {
    aurora: {
      id: 'aurora',
      title: '#f8fbff',
      accent: '#38bdf8',
      bg: '#081121',
      secondary: '#7dd3fc',
      glow: 'rgba(56,189,248,0.30)',
      shadow: 'rgba(8,47,73,0.42)'
    },
    sunrise: {
      id: 'sunrise',
      title: '#fff7ed',
      accent: '#fb923c',
      bg: '#1b1022',
      secondary: '#fdba74',
      glow: 'rgba(251,146,60,0.28)',
      shadow: 'rgba(120,53,15,0.40)'
    },
    royal: {
      id: 'royal',
      title: '#eef2ff',
      accent: '#818cf8',
      bg: '#0f1232',
      secondary: '#c4b5fd',
      glow: 'rgba(129,140,248,0.28)',
      shadow: 'rgba(30,27,75,0.42)'
    },
    rose: {
      id: 'rose',
      title: '#fff1f2',
      accent: '#fb7185',
      bg: '#20101d',
      secondary: '#f9a8d4',
      glow: 'rgba(251,113,133,0.26)',
      shadow: 'rgba(136,19,55,0.42)'
    },
    forest: {
      id: 'forest',
      title: '#ecfdf5',
      accent: '#22c55e',
      bg: '#071b15',
      secondary: '#86efac',
      glow: 'rgba(34,197,94,0.24)',
      shadow: 'rgba(20,83,45,0.40)'
    }
  };

  const INTRO_PRESETS = [
    {
      id: 'aurora-class',
      name: 'Aurora Class',
      desc: 'Xanh ngọc hiện đại, sáng mềm và dễ đọc.',
      theme: 'aurora',
      title: 'BÀI HỌC',
      sub: 'Chào mừng các em',
      titleStyle: 'glow',
      titleFont: "'Montserrat', 'Be Vietnam Pro', 'Segoe UI', sans-serif",
      subFont: "'Be Vietnam Pro', 'Segoe UI', sans-serif",
      bgStyle: 'aurora',
      overlayStyle: 'softGlow',
      particles: 2,
      glow: 2,
      vignette: 2,
      effectTitle: 'softRise',
      effectSub: 'fade',
      effectBg: 'driftZoom'
    },
    {
      id: 'gold-stage',
      name: 'Gold Stage',
      desc: 'Sân khấu sang trọng cho intro mở đầu.',
      theme: 'sunrise',
      title: 'CHÀO MỪNG',
      sub: 'Bắt đầu tiết học thật hứng khởi',
      titleStyle: 'cinema',
      titleFont: "'Cormorant Garamond', 'Times New Roman', serif",
      subFont: "'Montserrat', 'Segoe UI', sans-serif",
      bgStyle: 'spotlight',
      overlayStyle: 'rays',
      particles: 1,
      glow: 3,
      vignette: 3,
      effectTitle: 'rotateIn',
      effectSub: 'softRise',
      effectBg: 'fade'
    },
    {
      id: 'tech-grid',
      name: 'Tech Grid',
      desc: 'Phong cách công nghệ, sắc nét, chuyên nghiệp.',
      theme: 'royal',
      title: 'KHỞI ĐỘNG',
      sub: 'Cùng khám phá nội dung mới',
      titleStyle: 'outline',
      titleFont: "'Space Grotesk', 'Segoe UI', sans-serif",
      subFont: "'Lexend', 'Segoe UI', sans-serif",
      bgStyle: 'grid',
      overlayStyle: 'glass',
      particles: 2,
      glow: 2,
      vignette: 1,
      effectTitle: 'slideLeft',
      effectSub: 'blurIn',
      effectBg: 'zoomOut'
    },
    {
      id: 'rose-glass',
      name: 'Rose Glass',
      desc: 'Hồng trong trẻo, mềm mại, hợp intro cảm xúc.',
      theme: 'rose',
      title: 'BẮT ĐẦU',
      sub: 'Một hành trình mới đang mở ra',
      titleStyle: 'glass',
      titleFont: "'Lexend', 'Segoe UI', sans-serif",
      subFont: "'Be Vietnam Pro', 'Segoe UI', sans-serif",
      bgStyle: 'mesh',
      overlayStyle: 'softGlow',
      particles: 3,
      glow: 2,
      vignette: 1,
      effectTitle: 'pop',
      effectSub: 'flicker',
      effectBg: 'driftZoom'
    },
    {
      id: 'tieu-hoc-sparkle',
      name: 'Tiểu Học Rực Sáng',
      desc: 'Màu tươi vui, thân thiện, hợp mở đầu bài giảng tiểu học.',
      theme: 'forest',
      title: 'CHÚNG TA CÙNG HỌC',
      sub: 'Khám phá bài học thật vui nhé',
      titleStyle: 'glow',
      titleFont: "'Montserrat', 'Be Vietnam Pro', 'Segoe UI', sans-serif",
      subFont: "'Be Vietnam Pro', 'Segoe UI', sans-serif",
      bgStyle: 'aurora',
      overlayStyle: 'softGlow',
      particles: 3,
      glow: 3,
      vignette: 1,
      effectTitle: 'pop',
      effectSub: 'softRise',
      effectBg: 'driftZoom'
    },
    {
      id: 'thcs-modern',
      name: 'THCS Hiện Đại',
      desc: 'Gọn, sáng, chín chắn hơn cho bài giảng THCS.',
      theme: 'royal',
      title: 'KHỞI ĐỘNG BÀI HỌC',
      sub: 'Sẵn sàng vào nội dung chính',
      titleStyle: 'outline',
      titleFont: "'Space Grotesk', 'Segoe UI', sans-serif",
      subFont: "'Lexend', 'Segoe UI', sans-serif",
      bgStyle: 'mesh',
      overlayStyle: 'glass',
      particles: 1,
      glow: 2,
      vignette: 2,
      effectTitle: 'slideLeft',
      effectSub: 'fade',
      effectBg: 'zoomOut'
    },
    {
      id: 'khai-giang-grand',
      name: 'Khai Giảng Trang Trọng',
      desc: 'Sân khấu mở đầu long trọng cho lễ khai giảng và sự kiện.',
      theme: 'sunrise',
      title: 'LỄ KHAI GIẢNG',
      sub: 'Chào năm học mới đầy cảm hứng',
      titleStyle: 'cinema',
      titleFont: "'Cormorant Garamond', 'Times New Roman', serif",
      subFont: "'Montserrat', 'Segoe UI', sans-serif",
      bgStyle: 'spotlight',
      overlayStyle: 'rays',
      particles: 2,
      glow: 3,
      vignette: 3,
      effectTitle: 'rotateIn',
      effectSub: 'blurIn',
      effectBg: 'fade'
    },
    {
      id: 'tro-choi-burst',
      name: 'Trò Chơi Bùng Nổ',
      desc: 'Tăng nhịp, nổi bật và giàu năng lượng cho intro trò chơi.',
      theme: 'rose',
      title: 'SẴN SÀNG CHƠI',
      sub: 'Vào game và chinh phục thử thách',
      titleStyle: 'solid',
      titleFont: "'Lexend', 'Segoe UI', sans-serif",
      subFont: "'Be Vietnam Pro', 'Segoe UI', sans-serif",
      bgStyle: 'mesh',
      overlayStyle: 'rays',
      particles: 3,
      glow: 3,
      vignette: 1,
      effectTitle: 'flash',
      effectSub: 'flicker',
      effectBg: 'driftZoom'
    },
    {
      id: 'cong-nghe-future',
      name: 'Công Nghệ Tương Lai',
      desc: 'Phong cách công nghệ rõ nét, hợp intro STEM và tin học.',
      theme: 'aurora',
      title: 'CÔNG NGHỆ SỐ',
      sub: 'Bắt đầu hành trình khám phá tương lai',
      titleStyle: 'outline',
      titleFont: "'Space Grotesk', 'Segoe UI', sans-serif",
      subFont: "'Lexend', 'Segoe UI', sans-serif",
      bgStyle: 'grid',
      overlayStyle: 'glass',
      particles: 2,
      glow: 2,
      vignette: 2,
      effectTitle: 'swing',
      effectSub: 'blurIn',
      effectBg: 'driftZoom'
    }
  ];

  function isActive() {
    try {
      return String(document.body && document.body.dataset ? document.body.dataset.sliToolMode : '') === 'intro';
    } catch (_) {
      return false;
    }
  }

  function setStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = String(msg || '');
  }

  function clamp(n, a, b) {
    n = Number(n);
    if (!Number.isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  function safeColor(value, fallback) {
    const v = String(value || '').trim();
    return v || fallback;
  }

  function hexToRgb(hex) {
    const v = String(hex || '').trim().replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
    return {
      r: parseInt(v.slice(0, 2), 16),
      g: parseInt(v.slice(2, 4), 16),
      b: parseInt(v.slice(4, 6), 16)
    };
  }

  function rgba(hex, alpha) {
    const rgb = hexToRgb(hex);
    if (!rgb) return `rgba(56,189,248,${Number(alpha) || 1})`;
    return `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(alpha, 0, 1)})`;
  }

  function setInputValue(el, value) {
    try {
      if (el) el.value = String(value == null ? '' : value);
    } catch (_) {}
  }

  function getThemeDef(themeId) {
    const key = String(themeId || '').trim();
    return INTRO_THEMES[key] || INTRO_THEMES.aurora;
  }

  function getThemePalette() {
    const theme = getThemeDef(elTheme && elTheme.value);
    return {
      themeId: theme.id,
      title: safeColor(elTitleColor && elTitleColor.value, theme.title),
      accent: safeColor(elAccentColor && elAccentColor.value, theme.accent),
      bg: safeColor(elBgColor && elBgColor.value, theme.bg),
      secondary: theme.secondary,
      glow: theme.glow,
      shadow: theme.shadow
    };
  }

  function getTitleFontFamily() {
    return String((elTitleFont && elTitleFont.value) || "'Montserrat', 'Be Vietnam Pro', 'Segoe UI', sans-serif");
  }

  function getSubFontFamily() {
    return String((elSubFont && elSubFont.value) || "'Be Vietnam Pro', 'Segoe UI', sans-serif");
  }

  function getTitleStyleValue() {
    return String((elTitleStyle && elTitleStyle.value) || 'glow');
  }

  function getBgStyleValue() {
    return String((elBgStyle && elBgStyle.value) || 'aurora');
  }

  function getOverlayStyleValue() {
    return String((elOverlayStyle && elOverlayStyle.value) || 'softGlow');
  }

  function getLevelValue(el, fallback) {
    const n = Number(el && el.value);
    return Number.isFinite(n) ? clamp(n, 0, 3) : fallback;
  }

  function applyThemeDefaults(themeId) {
    const theme = getThemeDef(themeId);
    setInputValue(elTitleColor, theme.title);
    setInputValue(elAccentColor, theme.accent);
    setInputValue(elBgColor, theme.bg);
  }

  function applyIntroPreset(presetId) {
    const preset = INTRO_PRESETS.find((item) => String(item.id) === String(presetId));
    if (!preset) return;
    setInputValue(elTheme, preset.theme);
    applyThemeDefaults(preset.theme);
    setInputValue(elTitleText, preset.title);
    setInputValue(elSubText, preset.sub);
    setInputValue(elTitleStyle, preset.titleStyle);
    setInputValue(elTitleFont, preset.titleFont);
    setInputValue(elSubFont, preset.subFont);
    setInputValue(elBgStyle, preset.bgStyle);
    setInputValue(elOverlayStyle, preset.overlayStyle);
    setInputValue(elParticleLevel, preset.particles);
    setInputValue(elGlowLevel, preset.glow);
    setInputValue(elVignetteLevel, preset.vignette);
    setInputValue(elEffectTitle, preset.effectTitle);
    setInputValue(elEffectSub, preset.effectSub);
    setInputValue(elEffectBg, preset.effectBg);
    syncCurrentFxLabels();
    syncEffectListUi();
    renderIntroPresetCards(preset.id);
  }

  function renderIntroPresetCards(activeId) {
    if (!elPresetList) return;
    const selectedId = String(activeId || '').trim();
    elPresetList.textContent = '';
    for (const preset of INTRO_PRESETS) {
      const theme = getThemeDef(preset.theme);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'intro-preset-card' + (selectedId && selectedId === preset.id ? ' is-active' : '');

      const swatch = document.createElement('div');
      swatch.className = 'intro-preset-swatch';
      swatch.style.background = `linear-gradient(135deg, ${theme.bg} 0%, ${rgba(theme.accent, 0.28)} 52%, ${rgba(theme.secondary, 0.38)} 100%)`;

      const name = document.createElement('div');
      name.className = 'intro-preset-name';
      name.textContent = preset.name;

      const meta = document.createElement('div');
      meta.className = 'intro-preset-meta';
      meta.textContent = preset.desc;

      btn.appendChild(swatch);
      btn.appendChild(name);
      btn.appendChild(meta);
      btn.addEventListener('click', () => applyIntroPreset(preset.id));
      elPresetList.appendChild(btn);
    }
  }

  function deepClone(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; }
  }

  function uid(prefix) {
    return String(prefix || 'id') + '_' + Date.now() + '_' + Math.random().toString(16).slice(2);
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
    const out = { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0, blur: 0 };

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
    } else if (effect === 'softRise') {
      out.alpha = tt;
      out.y = (1 - tt) * 42;
      out.scale = 0.94 + tt * 0.06;
      out.blur = (1 - tt) * 10;
    } else if (effect === 'driftZoom') {
      out.alpha = tt;
      out.scale = 1.08 - tt * 0.08;
      out.x = (1 - tt) * 36;
      out.y = (1 - tt) * 18;
    } else if (effect === 'swing') {
      out.alpha = tt;
      out.rot = (1 - tt) * 0.28 * Math.sin(tt * Math.PI * 1.25);
      out.y = (1 - tt) * 16;
    } else if (effect === 'blurIn') {
      out.alpha = tt;
      out.blur = (1 - tt) * 18;
      out.scale = 0.97 + tt * 0.03;
    } else if (effect === 'flash') {
      out.alpha = clamp(tt * 1.18, 0, 1);
      out.scale = 0.88 + tt * 0.12;
      out.blur = (1 - tt) * 8;
    } else if (effect === 'flicker') {
      out.alpha = clamp(tt * 0.85 + Math.abs(Math.sin(t * Math.PI * 9)) * 0.25, 0, 1);
      out.scale = 0.98 + tt * 0.02;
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
    { id: 'shake', name: 'Shake' },
    { id: 'softRise', name: 'Soft Rise' },
    { id: 'driftZoom', name: 'Drift Zoom' },
    { id: 'swing', name: 'Swing' },
    { id: 'blurIn', name: 'Blur In' },
    { id: 'flash', name: 'Flash' },
    { id: 'flicker', name: 'Flicker' }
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

  function syncCurrentFxLabels() {
    if (curFxTitle && elEffectTitle) curFxTitle.textContent = effectName(elEffectTitle.value) || 'Fade';
    if (curFxSub && elEffectSub) curFxSub.textContent = effectName(elEffectSub.value) || 'Fade';
    if (curFxBg && elEffectBg) curFxBg.textContent = effectName(elEffectBg.value) || 'Fade';
  }

  function setActiveFxTarget(target) {
    const t = (target === 'bg' || target === 'sub' || target === 'title') ? target : 'title';
    activeFxTarget = t;
    try {
      if (btnFxTargetTitle) btnFxTargetTitle.style.opacity = (t === 'title') ? '1' : '0.7';
      if (btnFxTargetSub) btnFxTargetSub.style.opacity = (t === 'sub') ? '1' : '0.7';
      if (btnFxTargetBg) btnFxTargetBg.style.opacity = (t === 'bg') ? '1' : '0.7';
    } catch (_) {}
    syncEffectListUi();
  }

  function ensureEffectSelectOptions() {
    const selects = [elEffectTitle, elEffectSub, elEffectBg].filter(Boolean);
    if (!selects.length) return;

    for (const sel of selects) {
      const existing = new Set();
      for (const opt of Array.from(sel.options || [])) existing.add(String(opt.value || ''));
      for (const ef of EFFECTS) {
        if (existing.has(ef.id)) continue;
        const o = document.createElement('option');
        o.value = ef.id;
        o.textContent = ef.name;
        sel.appendChild(o);
      }
      if (!String(sel.value || '').trim()) sel.value = 'fade';
    }

    syncCurrentFxLabels();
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

  function drawEffectThumb(g, effectId, t01, w, h) {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(2,6,23,0.75)';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(56,189,248,0.12)';
    g.fillRect(0, h * 0.55, w, h * 0.45);

    const E = applyEffect(effectId, clamp(t01, 0, 1));

    const cx = w / 2;
    const cy = h / 2;

    g.save();
    g.translate(cx + E.x * 0.35, cy + E.y * 0.35);
    g.rotate(E.rot || 0);
    g.scale(E.scale, E.scale);
    g.globalAlpha = E.alpha;

    g.fillStyle = '#38bdf8';
    g.globalAlpha = E.alpha * 0.85;
    g.fillRect(-w * 0.26, 18, w * 0.52, 6);

    g.globalAlpha = E.alpha;
    g.font = "900 20px 'Segoe UI', Tahoma, Arial, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(226,232,240,0.96)';
    g.fillText('INTRO', 0, 2);

    g.restore();
  }

  function renderEffectList() {
    if (!elEffectList) return;
    ensureEffectSelectOptions();

    elEffectList.textContent = '';

    for (const ef of EFFECTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.setAttribute('data-effect', ef.id);

      const cv = document.createElement('canvas');
      cv.width = 360;
      cv.height = 90;

      const head = document.createElement('div');
      head.className = 'tileHead';
      const name = document.createElement('div');
      name.className = 'tileName';
      name.textContent = ef.name;
      const badge = document.createElement('span');
      badge.className = 'badge secondary';
      badge.textContent = 'FX';
      head.appendChild(name);
      head.appendChild(badge);

      btn.appendChild(cv);
      btn.appendChild(head);

      btn.addEventListener('click', () => setSelectedEffect(ef.id));

      elEffectList.appendChild(btn);

      const g = cv.getContext('2d');
      drawEffectThumb(g, ef.id, 0.65, cv.width, cv.height);
    }

    syncEffectListUi();
  }

  let _thumbTick = 0;
  function updateEffectThumbs() {
    if (!elEffectList) return;
    const now = Date.now();
    if (now - _thumbTick < 220) return;
    _thumbTick = now;
    const t = ((now % 1200) / 1200);
    const tiles = elEffectList.querySelectorAll('.tile');
    tiles.forEach((tile) => {
      const cv = tile.querySelector('canvas');
      if (!cv) return;
      const g = cv.getContext('2d');
      const eid = String(tile.getAttribute('data-effect') || 'fade');
      drawEffectThumb(g, eid, t, cv.width, cv.height);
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
      if (elBgColor) {
        elBgColor.disabled = !on;
        elBgColor.style.opacity = on ? '1' : '0.6';
      }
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

  function roundRectPath(x, y, w, h, r) {
    const rr = Math.max(0, Math.min(Number(r) || 0, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawVideoBackground(t01) {
    if (!bgVideo) return;
    const v = bgVideo;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;

    const target = clamp(t01, 0, 1) * Math.min(v.duration, 60);
    try { if (Math.abs((v.currentTime || 0) - target) > 0.12) v.currentTime = target; } catch (_) {}

    const vw = v.videoWidth || 1280;
    const vh = v.videoHeight || 720;
    if (!vw || !vh) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const s = Math.max(cw / vw, ch / vh);
    const dw = vw * s;
    const dh = vh * s;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;

    ctx.drawImage(v, dx, dy, dw, dh);

    ctx.fillStyle = 'rgba(2,6,23,0.30)';
    ctx.fillRect(0, 0, cw, ch);
  }

  function drawBackdropSurface(style, palette, t01) {
    const w = canvas.width;
    const h = canvas.height;
    const accent = palette.accent;
    const secondary = palette.secondary;
    const bg = palette.bg;
    const t = clamp(t01, 0, 1);

    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, bg);
    base.addColorStop(0.55, rgba(accent, 0.18));
    base.addColorStop(1, rgba(secondary, 0.18));
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    if (style === 'plain') return;

    if (style === 'spotlight') {
      const spot = ctx.createRadialGradient(w * 0.5, h * 0.24, 20, w * 0.5, h * 0.28, h * 0.82);
      spot.addColorStop(0, rgba('#ffffff', 0.28));
      spot.addColorStop(0.28, rgba(accent, 0.24));
      spot.addColorStop(1, rgba(bg, 0));
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (style === 'mesh') {
      const orbs = [
        { x: w * 0.18, y: h * 0.20, c: accent, r: h * 0.44 },
        { x: w * 0.78, y: h * 0.28, c: secondary, r: h * 0.40 },
        { x: w * 0.58, y: h * 0.78, c: '#ffffff', r: h * 0.28 }
      ];
      orbs.forEach((orb, idx) => {
        const driftX = Math.sin(t * Math.PI * 2 + idx) * 28;
        const driftY = Math.cos(t * Math.PI * 2 + idx * 1.7) * 18;
        const g = ctx.createRadialGradient(orb.x + driftX, orb.y + driftY, 0, orb.x + driftX, orb.y + driftY, orb.r);
        g.addColorStop(0, rgba(orb.c, idx === 2 ? 0.22 : 0.30));
        g.addColorStop(1, rgba(orb.c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      return;
    }

    if (style === 'grid') {
      ctx.save();
      ctx.strokeStyle = rgba(accent, 0.16);
      ctx.lineWidth = 1;
      const step = 52;
      const offset = (t * step * 2) % step;
      for (let x = -step; x < w + step; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + offset, 0);
        ctx.lineTo(x + offset, h);
        ctx.stroke();
      }
      for (let y = -step; y < h + step; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y + offset);
        ctx.lineTo(w, y + offset);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const aurora = ctx.createLinearGradient(0, 0, w, h);
    aurora.addColorStop(0, rgba('#ffffff', 0.06));
    aurora.addColorStop(0.32, rgba(accent, 0.22));
    aurora.addColorStop(0.66, rgba(secondary, 0.18));
    aurora.addColorStop(1, rgba(bg, 0));
    ctx.fillStyle = aurora;
    ctx.fillRect(0, 0, w, h);

    const beam = ctx.createRadialGradient(w * 0.68, h * 0.24, 0, w * 0.68, h * 0.24, h * 0.55);
    beam.addColorStop(0, rgba(accent, 0.26));
    beam.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);
  }

  function drawOverlaySurface(style, palette, t01) {
    const w = canvas.width;
    const h = canvas.height;
    const accent = palette.accent;
    const secondary = palette.secondary;
    const t = clamp(t01, 0, 1);

    if (style === 'none') return;

    if (style === 'glass') {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      roundRectPath(40, 40, w - 80, h - 80, 32);
      ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.10);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (style === 'rays') {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.14);
      for (let i = 0; i < 9; i++) {
        const angle = (-0.65 + i * 0.16) + Math.sin(t * Math.PI * 2 + i) * 0.02;
        ctx.save();
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(0, 0, 0, h * 0.9);
        grad.addColorStop(0, rgba(i % 2 === 0 ? accent : secondary, 0.18));
        grad.addColorStop(1, rgba(accent, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(-18, 0, 36, h * 0.88);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, h * 0.58);
    glow.addColorStop(0, rgba('#ffffff', 0.12));
    glow.addColorStop(0.32, rgba(accent, 0.14));
    glow.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  function drawParticles(level, palette, t01) {
    const countMap = [0, 16, 28, 42];
    const count = countMap[getLevelValue(elParticleLevel, level)] || 0;
    if (!count) return;
    const w = canvas.width;
    const h = canvas.height;
    const accent = palette.accent;
    const secondary = palette.secondary;
    const t = clamp(t01, 0, 1);

    ctx.save();
    for (let i = 0; i < count; i++) {
      const seed = i + 1;
      const x = (Math.sin(seed * 78.233) * 43758.5453 % 1 + 1) % 1;
      const y = (Math.sin(seed * 15.873) * 14321.3351 % 1 + 1) % 1;
      const drift = (t * (0.12 + (seed % 5) * 0.03));
      const px = ((x + drift) % 1) * w;
      const py = ((y + drift * 0.6) % 1) * h;
      const radius = 1.4 + (seed % 4) * 0.9;
      const color = (seed % 3 === 0) ? secondary : accent;
      ctx.beginPath();
      ctx.fillStyle = rgba(color, 0.16 + (seed % 4) * 0.08);
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVignette(level) {
    const v = clamp(level, 0, 3);
    if (!v) return;
    const g = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.18, canvas.width / 2, canvas.height / 2, canvas.height * 0.86);
    g.addColorStop(0.55, 'rgba(2,6,23,0)');
    g.addColorStop(1, `rgba(2,6,23,${0.10 + v * 0.08})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawBackgroundLayer(t01, transform) {
    const T = transform || { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0, blur: 0 };
    const palette = getThemePalette();
    const mode = String((elBgMode && elBgMode.value) || 'transparent');
    const particleLevel = getLevelValue(elParticleLevel, 2);
    const vignetteLevel = getLevelValue(elVignetteLevel, 2);

    clearCanvas();

    if (mode === 'solid') {
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.save();
    ctx.translate(canvas.width / 2 + (T.x || 0) * 0.22, canvas.height / 2 + (T.y || 0) * 0.22);
    ctx.rotate((T.rot || 0) * 0.35);
    ctx.scale(T.scale || 1, T.scale || 1);
    ctx.globalAlpha = (typeof T.alpha === 'number') ? T.alpha : 1;
    if (T.blur > 0.1) ctx.filter = `blur(${Math.round(T.blur)}px)`;
    ctx.translate(-canvas.width / 2, -canvas.height / 2);

    if (getIntroType() === 'video') {
      drawVideoBackground(t01);
    } else {
      drawBackdropSurface(getBgStyleValue(), palette, t01);
    }
    drawOverlaySurface(getOverlayStyleValue(), palette, t01);
    drawParticles(particleLevel, palette, t01);
    ctx.restore();

    drawVignette(vignetteLevel);
  }

  function getObj(id) {
    const sid = String(id || '');
    return objects.find((o) => String(o.id) === sid) || null;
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

    const r = t === 'roundRect' ? Math.max(0, Math.min(Number(round) || 24, Math.min(w, h) / 2)) : 0;
    const x = -w / 2;
    const y = -h / 2;
    ctx.beginPath();
    if (!r) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function shapeName(shapeType) {
    const t = String(shapeType || 'rect');
    if (t === 'textbox') return 'Textbox';
    if (t === 'roundRect') return 'Chữ nhật bo góc';
    if (t === 'circle') return 'Hình tròn';
    if (t === 'triangle') return 'Tam giác';
    if (t === 'star') return 'Ngôi sao';
    return 'Hình chữ nhật';
  }

  function isDeletable(o) {
    return !!(o && (o.kind === 'shape' || o.kind === 'textbox'));
  }

  function ensureDefaultObjects() {
    if (objects.length) return;
    objects.push({ id: 'title', kind: 'title', name: 'Tiêu đề', visible: true, props: { x: 0, y: 0, size: 92 } });
    objects.push({ id: 'sub', kind: 'sub', name: 'Phụ đề', visible: true, props: { x: 0, y: 0, size: 40 } });
    selectedObjId = 'title';
  }

  function syncActionButtons() {
    const o = getObj(selectedObjId);
    if (btnDeleteObj) btnDeleteObj.disabled = !isDeletable(o);
    const idx = objects.findIndex((x) => String(x.id) === String(selectedObjId));
    if (btnObjUp) btnObjUp.disabled = idx <= 0;
    if (btnObjDown) btnObjDown.disabled = idx < 0 || idx >= (objects.length - 1);
  }

  function setSelectedObj(id) {
    const o = getObj(id);
    if (!o) return;
    selectedObjId = String(o.id);
    renderObjectList();
    renderPropsPanel();
    syncActionButtons();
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
    syncActionButtons();
  }

  function createShape(shapeType) {
    ensureDefaultObjects();
    const st = String(shapeType || 'rect');
    if (st === 'textbox') {
      const id = uid('textbox');
      const o = {
        id,
        kind: 'textbox',
        name: 'Textbox',
        visible: true,
        props: {
          text: 'Nội dung textbox\nNhấn Enter để xuống hàng',
          x: 0,
          y: 150,
          w: 560,
          h: 180,
          rotateDeg: 0,
          size: 34,
          color: '#f8fafc',
          fill: '#0f172a',
          opacity: 0.34,
          radius: 24,
          padding: 24,
          fontFamily: getSubFontFamily(),
          align: 'left'
        }
      };
      objects.splice(0, 0, o);
      selectedObjId = id;
      renderObjectList();
      renderPropsPanel();
      syncActionButtons();
      return;
    }
    const id = uid('shape');
    const o = {
      id,
      kind: 'shape',
      name: 'Hình: ' + shapeName(st),
      visible: true,
      props: { shapeType: st, x: 0, y: 120, w: 520, h: 180, rotateDeg: 0, fill: '#38bdf8', opacity: 0.20 }
    };
    objects.splice(0, 0, o);
    selectedObjId = id;
    renderObjectList();
    renderPropsPanel();
    syncActionButtons();
  }

  function renderObjectList() {
    if (!elObjectList) return;
    ensureDefaultObjects();
    elObjectList.textContent = '';

    for (const o of objects) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'presetBtn' + (String(o.id) === String(selectedObjId) ? ' is-active' : '');

      const name = document.createElement('span');
      name.className = 'presetName';
      name.textContent = o.name;

      const meta = document.createElement('span');
      meta.className = 'presetMeta';

      const badge = document.createElement('span');
      badge.className = 'badge secondary';
      badge.textContent = (o.kind === 'shape') ? 'HÌNH' : (o.kind === 'textbox' ? 'TEXT' : (o.kind === 'title' ? 'TITLE' : 'SUB'));

      const vis = document.createElement('span');
      vis.className = 'badge' + (o.visible ? '' : ' secondary');
      vis.textContent = o.visible ? 'HIỆN' : 'ẨN';

      meta.appendChild(badge);
      meta.appendChild(vis);

      btn.appendChild(name);
      btn.appendChild(meta);
      btn.addEventListener('click', () => setSelectedObj(o.id));

      elObjectList.appendChild(btn);
    }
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
    lab.style.display = 'flex';
    lab.style.alignItems = 'center';
    lab.style.gap = '8px';
    lab.style.fontWeight = '900';
    lab.style.fontSize = '12px';
    lab.style.color = '#cbd5e1';
    const inp = document.createElement('input');
    inp.id = id;
    inp.type = 'checkbox';
    inp.checked = !!checked;
    lab.appendChild(inp);
    lab.appendChild(document.createTextNode(label));
    wrap.appendChild(lab);
    return { wrap, inp };
  }

  function renderPropsPanel() {
    if (!elObjProps) return;
    ensureDefaultObjects();
    const o = getObj(selectedObjId);
    elObjProps.textContent = '';
    if (!o) return;

    const vis = makeCheckbox('intro_objVisible', 'Hiển thị', o.visible);
    vis.inp.addEventListener('change', () => {
      o.visible = !!vis.inp.checked;
      renderObjectList();
    });
    elObjProps.appendChild(vis.wrap);

    if (o.kind === 'shape') {
      const props = o.props || (o.props = {});
      const typeWrap = document.createElement('div');
      const typeLab = document.createElement('label');
      typeLab.setAttribute('for', 'intro_objShapeType');
      typeLab.textContent = 'Kiểu hình';
      const typeSel = document.createElement('select');
      typeSel.id = 'intro_objShapeType';
      ['rect', 'roundRect', 'circle', 'triangle', 'star'].forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = shapeName(t);
        typeSel.appendChild(opt);
      });
      typeSel.value = String(props.shapeType || 'rect');
      typeWrap.appendChild(typeLab);
      typeWrap.appendChild(typeSel);

      const row = document.createElement('div');
      row.className = 'row';
      const x = makeNumberInput('intro_objX', 'X (px)', props.x || 0, -1000, 1000, 1);
      const y = makeNumberInput('intro_objY', 'Y (px)', props.y || 0, -1000, 1000, 1);
      row.appendChild(x.wrap);
      row.appendChild(y.wrap);

      const row2 = document.createElement('div');
      row2.className = 'row';
      const w = makeNumberInput('intro_objW', 'Rộng (px)', props.w || 300, 10, 2000, 1);
      const h = makeNumberInput('intro_objH', 'Cao (px)', props.h || 200, 10, 2000, 1);
      row2.appendChild(w.wrap);
      row2.appendChild(h.wrap);

      const row3 = document.createElement('div');
      row3.className = 'row';
      const rot = makeNumberInput('intro_objRot', 'Xoay (độ)', props.rotateDeg || 0, -180, 180, 1);
      const op = makeNumberInput('intro_objOpacity', 'Độ đậm (0-1)', (typeof props.opacity === 'number' ? props.opacity : 0.2), 0, 1, 0.05);
      row3.appendChild(rot.wrap);
      row3.appendChild(op.wrap);

      const fill = makeColorInput('intro_objFill', 'Màu hình', props.fill || '#38bdf8');

      elObjProps.appendChild(typeWrap);
      elObjProps.appendChild(row);
      elObjProps.appendChild(row2);
      elObjProps.appendChild(row3);
      elObjProps.appendChild(fill.wrap);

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

      return;
    }

    if (o.kind === 'textbox') {
      const props = o.props || (o.props = {});
      const textWrap = document.createElement('div');
      const textLab = document.createElement('label');
      textLab.setAttribute('for', 'intro_textboxText');
      textLab.textContent = 'Nội dung';
      const textArea = document.createElement('textarea');
      textArea.id = 'intro_textboxText';
      textArea.rows = 5;
      textArea.placeholder = 'Nhập nội dung textbox...';
      textArea.value = String(props.text || '');
      textWrap.appendChild(textLab);
      textWrap.appendChild(textArea);

      const row = document.createElement('div');
      row.className = 'row';
      const x = makeNumberInput('intro_tbX', 'X (px)', props.x || 0, -900, 900, 1);
      const y = makeNumberInput('intro_tbY', 'Y (px)', props.y || 0, -900, 900, 1);
      row.appendChild(x.wrap);
      row.appendChild(y.wrap);

      const row2 = document.createElement('div');
      row2.className = 'row';
      const w = makeNumberInput('intro_tbW', 'Rộng (px)', props.w || 400, 80, 2000, 1);
      const h = makeNumberInput('intro_tbH', 'Cao (px)', props.h || 140, 60, 2000, 1);
      row2.appendChild(w.wrap);
      row2.appendChild(h.wrap);

      const row3 = document.createElement('div');
      row3.className = 'row';
      const size = makeNumberInput('intro_tbSize', 'Cỡ chữ', props.size || 34, 12, 200, 1);
      const rot = makeNumberInput('intro_tbRot', 'Xoay (độ)', props.rotateDeg || 0, -180, 180, 1);
      row3.appendChild(size.wrap);
      row3.appendChild(rot.wrap);

      const row4 = document.createElement('div');
      row4.className = 'row';
      const color = makeColorInput('intro_tbColor', 'Màu chữ', props.color || '#f8fafc');
      const fill = makeColorInput('intro_tbFill', 'Màu nền', props.fill || '#0f172a');
      row4.appendChild(color.wrap);
      row4.appendChild(fill.wrap);

      const row5 = document.createElement('div');
      row5.className = 'row';
      const opacity = makeNumberInput('intro_tbOpacity', 'Độ đậm nền', (typeof props.opacity === 'number' ? props.opacity : 0.34), 0, 1, 0.05);
      const padding = makeNumberInput('intro_tbPadding', 'Đệm trong', props.padding || 24, 0, 80, 1);
      row5.appendChild(opacity.wrap);
      row5.appendChild(padding.wrap);

      const row6 = document.createElement('div');
      row6.className = 'row';
      const radius = makeNumberInput('intro_tbRadius', 'Bo góc', props.radius || 24, 0, 80, 1);

      const alignWrap = document.createElement('div');
      const alignLab = document.createElement('label');
      alignLab.setAttribute('for', 'intro_tbAlign');
      alignLab.textContent = 'Canh chữ';
      const alignSel = document.createElement('select');
      alignSel.id = 'intro_tbAlign';
      ['left', 'center', 'right'].forEach((value) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = value === 'left' ? 'Trái' : (value === 'center' ? 'Giữa' : 'Phải');
        alignSel.appendChild(opt);
      });
      alignSel.value = String(props.align || 'left');
      alignWrap.appendChild(alignLab);
      alignWrap.appendChild(alignSel);
      row6.appendChild(radius.wrap);
      row6.appendChild(alignWrap);

      const fontWrap = document.createElement('div');
      const fontLab = document.createElement('label');
      fontLab.setAttribute('for', 'intro_tbFont');
      fontLab.textContent = 'Font';
      const fontSel = document.createElement('select');
      fontSel.id = 'intro_tbFont';
      [
        { value: "'Be Vietnam Pro', 'Segoe UI', sans-serif", label: 'Be Vietnam Pro' },
        { value: "'Montserrat', 'Segoe UI', sans-serif", label: 'Montserrat' },
        { value: "'Lexend', 'Segoe UI', sans-serif", label: 'Lexend' },
        { value: "'Space Grotesk', 'Segoe UI', sans-serif", label: 'Space Grotesk' },
        { value: "'Cormorant Garamond', 'Times New Roman', serif", label: 'Cormorant Garamond' }
      ].forEach((item) => {
        const opt = document.createElement('option');
        opt.value = item.value;
        opt.textContent = item.label;
        fontSel.appendChild(opt);
      });
      fontSel.value = String(props.fontFamily || getSubFontFamily());
      fontWrap.appendChild(fontLab);
      fontWrap.appendChild(fontSel);

      elObjProps.appendChild(textWrap);
      elObjProps.appendChild(row);
      elObjProps.appendChild(row2);
      elObjProps.appendChild(row3);
      elObjProps.appendChild(row4);
      elObjProps.appendChild(row5);
      elObjProps.appendChild(row6);
      elObjProps.appendChild(fontWrap);

      const apply = () => {
        props.text = String(textArea.value || '');
        props.x = Number(x.inp.value) || 0;
        props.y = Number(y.inp.value) || 0;
        props.w = Math.max(80, Number(w.inp.value) || 80);
        props.h = Math.max(60, Number(h.inp.value) || 60);
        props.size = Math.max(12, Number(size.inp.value) || 12);
        props.rotateDeg = Number(rot.inp.value) || 0;
        props.color = String(color.inp.value || '#f8fafc');
        props.fill = String(fill.inp.value || '#0f172a');
        props.opacity = clamp(Number(opacity.inp.value), 0, 1);
        props.padding = Math.max(0, Number(padding.inp.value) || 0);
        props.radius = Math.max(0, Number(radius.inp.value) || 0);
        props.align = String(alignSel.value || 'left');
        props.fontFamily = String(fontSel.value || getSubFontFamily());
        o.name = 'Textbox';
        renderObjectList();
      };
      [textArea, x.inp, y.inp, w.inp, h.inp, size.inp, rot.inp, color.inp, fill.inp, opacity.inp, padding.inp, radius.inp, alignSel, fontSel].forEach((el) => {
        el.addEventListener('input', apply);
        el.addEventListener('change', apply);
      });

      return;
    }

    if (o.kind === 'title' || o.kind === 'sub') {
      const props = o.props || (o.props = {});
      const row = document.createElement('div');
      row.className = 'row';
      const x = makeNumberInput('intro_txtX', 'X (px)', props.x || 0, -600, 600, 1);
      const y = makeNumberInput('intro_txtY', 'Y (px)', props.y || 0, -600, 600, 1);
      row.appendChild(x.wrap);
      row.appendChild(y.wrap);
      const size = makeNumberInput('intro_txtSize', 'Cỡ chữ', props.size || (o.kind === 'title' ? 92 : 40), 10, 200, 1);
      elObjProps.appendChild(row);
      elObjProps.appendChild(size.wrap);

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

  function screenToCanvas(ev) {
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
      } else if (o.kind === 'textbox') {
        const p = o.props || {};
        const x = cx + (Number(p.x) || 0);
        const y = cy + (Number(p.y) || 0);
        const w = Math.max(1, Number(p.w) || 1);
        const h = Math.max(1, Number(p.h) || 1);
        hitBoxes.set(o.id, { x: x - w / 2, y: y - h / 2, w, h, z: 15 });
      } else if (o.kind === 'title') {
        const p = o.props || { x: 0, y: 0, size: 92 };
        const size = Math.max(10, Number(p.size) || 92);
        ctx.save();
        ctx.font = `900 ${size}px ${getTitleFontFamily()}`;
        const tw = Math.min(1040, Math.max(260, ctx.measureText(title).width + 180));
        ctx.restore();
        const x = cx + (Number(p.x) || 0);
        const y = cy + (Number(p.y) || 0);
        hitBoxes.set(o.id, { x: x - tw / 2, y: y - 138, w: tw, h: 196, z: 20 });
      } else if (o.kind === 'sub') {
        const p = o.props || { x: 0, y: 0, size: 40 };
        const size = Math.max(10, Number(p.size) || 40);
        ctx.save();
        ctx.font = `800 ${size}px ${getSubFontFamily()}`;
        const text = sub || ' ';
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
    return hitBoxes.get(selectedObjId) || null;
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

  function drawTitlePanel(width, titleStyle, palette, alpha, glowLevel) {
    const top = -94;
    const height = 132;
    if (titleStyle === 'glass') {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRectPath(-width / 2, top, width, height, 28);
      ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.18);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (titleStyle === 'solid') {
      const panel = ctx.createLinearGradient(-width / 2, top, width / 2, top + height);
      panel.addColorStop(0, rgba(palette.accent, 0.88));
      panel.addColorStop(1, rgba(palette.secondary, 0.84));
      ctx.fillStyle = panel;
      roundRectPath(-width / 2, top, width, height, 28);
      ctx.fill();
      return;
    }
    if (titleStyle === 'cinema') {
      const halo = ctx.createRadialGradient(0, -20, 12, 0, -20, width * 0.42);
      halo.addColorStop(0, rgba('#ffffff', 0.20 + glowLevel * 0.05));
      halo.addColorStop(0.32, rgba(palette.accent, 0.18 + glowLevel * 0.04));
      halo.addColorStop(1, rgba(palette.accent, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(-width * 0.7, -150, width * 1.4, 240);
      return;
    }

    ctx.fillStyle = rgba(palette.accent, titleStyle === 'outline' ? 0.12 : 0.18 + glowLevel * 0.04);
    roundRectPath(-width / 2, top, width, height, 24);
    ctx.fill();
    ctx.strokeStyle = rgba(palette.accent, titleStyle === 'outline' ? 0.28 : 0.22);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawTextboxObject(obj) {
    if (!obj || obj.kind !== 'textbox') return;
    const p = obj.props || {};
    const boxW = Math.max(80, Number(p.w) || 80);
    const boxH = Math.max(60, Number(p.h) || 60);
    const boxX = canvas.width / 2 + (Number(p.x) || 0);
    const boxY = canvas.height / 2 + (Number(p.y) || 0);
    const radius = Math.max(0, Number(p.radius) || 0);
    const padding = Math.max(0, Number(p.padding) || 0);
    const rotation = (Number(p.rotateDeg) || 0) * (Math.PI / 180);
    const fontSize = Math.max(12, Number(p.size) || 12);
    const fontFamily = String(p.fontFamily || getSubFontFamily());
    const lineHeight = Math.round(fontSize * 1.35);
    const text = String(p.text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = text.split('\n');
    const align = String(p.align || 'left');

    ctx.save();
    ctx.translate(boxX, boxY);
    ctx.rotate(rotation);
    ctx.globalAlpha = clamp((typeof p.opacity === 'number' ? p.opacity : Number(p.opacity)), 0, 1);
    ctx.fillStyle = String(p.fill || '#0f172a');
    roundRectPath(-boxW / 2, -boxH / 2, boxW, boxH, radius);
    ctx.fill();
    ctx.strokeStyle = rgba(getThemePalette().accent, 0.28);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = String(p.color || '#f8fafc');
    ctx.font = `800 ${fontSize}px ${fontFamily}`;
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(2,6,23,0.28)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;

    const left = -boxW / 2 + padding;
    const top = -boxH / 2 + padding;
    const right = boxW / 2 - padding;
    const usableWidth = Math.max(20, boxW - padding * 2);
    let y = top;
    ctx.textAlign = align === 'center' ? 'center' : (align === 'right' ? 'right' : 'left');
    const drawX = align === 'center' ? ((left + right) / 2) : (align === 'right' ? right : left);

    for (const rawLine of lines) {
      const line = String(rawLine || '');
      const words = line.split(/\s+/).filter(Boolean);
      if (!words.length) {
        y += lineHeight;
        continue;
      }
      let current = '';
      const wrapped = [];
      for (const word of words) {
        const next = current ? `${current} ${word}` : word;
        if (ctx.measureText(next).width <= usableWidth || !current) {
          current = next;
        } else {
          wrapped.push(current);
          current = word;
        }
      }
      if (current) wrapped.push(current);
      for (const wrapLine of wrapped) {
        if (y + lineHeight > (boxH / 2 - padding + top + boxH / 2)) break;
        ctx.fillText(wrapLine, drawX, y);
        y += lineHeight;
      }
    }
    ctx.restore();
  }

  function drawTextLayer(title, sub, titleColor, accent, transform, which) {
    const T = transform || { alpha: 1, x: 0, y: 0, scale: 1, rot: 0, shake: 0, blur: 0 };
    const shake = T.shake ? T.shake : 0;
    const tms = Date.now();
    const sx = shake ? (Math.sin(tms / 43) * shake) : 0;
    const sy = shake ? (Math.cos(tms / 57) * shake) : 0;
    const palette = getThemePalette();
    const glowLevel = getLevelValue(elGlowLevel, 2);

    const cx = canvas.width / 2 + sx;
    const cy = canvas.height / 2 + sy;

    ctx.save();
    ctx.translate(cx + (T.x || 0), cy + (T.y || 0));
    ctx.rotate(T.rot || 0);
    ctx.scale(T.scale || 1, T.scale || 1);
    ctx.globalAlpha = (typeof T.alpha === 'number') ? T.alpha : 1;
    if (T.blur > 0.1) ctx.filter = `blur(${Math.round(T.blur)}px)`;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = palette.shadow;
    ctx.shadowBlur = 24 + glowLevel * 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 12;

    if (which === 'title') {
      const o = getObj('title');
      const p = (o && o.props) ? o.props : { x: 0, y: 0, size: 92 };
      const titleStyle = getTitleStyleValue();
      const fontFamily = getTitleFontFamily();
      const textValue = title || 'INTRO';
      const fontSize = Math.max(10, Number(p.size) || 92);
      ctx.translate(Number(p.x) || 0, Number(p.y) || 0);
      ctx.font = `900 ${fontSize}px ${fontFamily}`;

      const lineW = Math.min(980, Math.max(320, ctx.measureText(textValue).width + 180));
      drawTitlePanel(lineW, titleStyle, palette, (typeof T.alpha === 'number' ? T.alpha : 1), glowLevel);

      if (titleStyle === 'outline') {
        ctx.strokeStyle = rgba(accent, 0.92);
        ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.08));
        ctx.strokeText(textValue, 0, -12);
      }

      if (titleStyle === 'glow' || titleStyle === 'cinema') {
        ctx.shadowColor = rgba(accent, 0.48);
        ctx.shadowBlur = 26 + glowLevel * 10;
      } else if (titleStyle === 'solid') {
        ctx.shadowColor = rgba('#000000', 0.22);
        ctx.shadowBlur = 18;
      }

      const lineY = 86;
      ctx.fillStyle = accent;
      ctx.globalAlpha = (typeof T.alpha === 'number' ? T.alpha : 1) * 0.85;
      roundRectPath(-lineW / 2, lineY, lineW, titleStyle === 'cinema' ? 12 : 10, 999);
      ctx.fill();
      ctx.globalAlpha = (typeof T.alpha === 'number' ? T.alpha : 1);
      ctx.fillStyle = (titleStyle === 'solid') ? '#ffffff' : titleColor;
      ctx.fillText(textValue, 0, -12);

      if (titleStyle !== 'solid') {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(textValue, -3, -18);
        ctx.globalAlpha = (typeof T.alpha === 'number' ? T.alpha : 1);
      }
    } else if (which === 'sub') {
      if (sub) {
        const o = getObj('sub');
        const p = (o && o.props) ? o.props : { x: 0, y: 0, size: 40 };
        ctx.translate(Number(p.x) || 0, Number(p.y) || 0);
        ctx.shadowBlur = 12 + glowLevel * 3;
        ctx.shadowColor = rgba(accent, 0.18);
        ctx.font = `800 ${Math.max(10, Number(p.size) || 40)}px ${getSubFontFamily()}`;
        ctx.fillStyle = 'rgba(226,232,240,0.95)';
        ctx.fillText(sub, 0, 86);

        ctx.globalAlpha = 0.7;
        ctx.fillStyle = rgba(accent, 0.85);
        roundRectPath(-Math.min(260, Math.max(120, sub.length * 8)) / 2, 118, Math.min(260, Math.max(120, sub.length * 8)), 4, 999);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawFrame(tms, forExportDurationMs, showSelection) {
    const dur = Math.max(1, Number(forExportDurationMs || 3000));
    const t = clamp(tms / dur, 0, 1);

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

    drawBackgroundLayer(t, Ebg);

    const title = String((elTitleText && elTitleText.value) || '').trim();
    const sub = String((elSubText && elSubText.value) || '').trim();
    const titleColor = String((elTitleColor && elTitleColor.value) || '#ffffff');
    const accent = String((elAccentColor && elAccentColor.value) || '#38bdf8');

    for (const o of objects) {
      if (!o || !o.visible) continue;
      if (o.kind === 'shape') {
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
      if (o.kind === 'textbox') {
        drawTextboxObject(o);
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

    if (showSelection !== false) drawSelectionOverlay();
  }

  function getSupportedMime() {
    const list = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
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
    if (btnInsert) btnInsert.disabled = true;
    if (btnInsertBg) btnInsertBg.disabled = true;
    if (downloadEl) downloadEl.textContent = '';

    const durationSec = Number(elDuration && elDuration.value) || 3;
    const fps = Number(elFps && elFps.value) || 24;
    const durMs = Math.max(500, Math.round(durationSec * 1000));

    const mime = getSupportedMime();
    if (!mime) {
      alert('Trình duyệt không hỗ trợ MediaRecorder WEBM.');
      return;
    }

    setStatus('Đang tạo WEBM…');

    if (getIntroType() === 'video' && bgVideo) {
      try {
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
      try { if (e.data && e.data.size) chunks.push(e.data); } catch (_) {}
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

    let frame = 0;
    const totalFrames = Math.max(1, Math.round((durMs / 1000) * fps));
    const frameMs = 1000 / fps;

    rec.start(250);
    await new Promise((resolve) => setTimeout(resolve, 60));

    await new Promise((resolve) => {
      const tick = () => {
        const tms = frame * frameMs;
        drawFrame(tms, durMs, false);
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

    if (downloadEl) {
      downloadEl.textContent = '';
      downloadEl.appendChild(a);
    }

    if (btnInsert) btnInsert.disabled = false;
    if (btnInsertBg) btnInsertBg.disabled = false;
    setStatus('✅ Đã tạo WEBM.');
  }

  function postResult(asBackground) {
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
        kind: 'webm',
        asBackground: !!asBackground
      }, '*');
    } catch (e) {
      console.error(e);
      alert('Không gửi được dữ liệu về cửa sổ cha.');
      return;
    }

    try { window.close(); } catch (_) {}
  }

  function wire() {
    ensureDefaultObjects();
    ensureEffectSelectOptions();
    renderIntroPresetCards('');
    if (INTRO_PRESETS.length) applyIntroPreset(INTRO_PRESETS[0].id);
    renderEffectList();
    renderObjectList();
    renderPropsPanel();
    syncActionButtons();

    setActiveFxTarget('title');
    syncUi();

    [elIntroType, elTitleText, elSubText, elTitleColor, elAccentColor, elEffectTitle, elEffectSub, elEffectBg, elFxOnBg, elFxOnTitle, elFxOnSub, elDuration, elFps, elBgMode, elBgColor, elTitleStyle, elTitleFont, elSubFont, elBgStyle, elOverlayStyle, elParticleLevel, elGlowLevel, elVignetteLevel].forEach((el) => {
      if (!el) return;
      el.addEventListener('input', syncUi);
      el.addEventListener('change', syncUi);
    });

    if (elTheme) {
      elTheme.addEventListener('change', () => {
        applyThemeDefaults(elTheme.value);
        renderIntroPresetCards('');
      });
    }

    if (elVideoFile) {
      elVideoFile.addEventListener('change', () => {
        const f = elVideoFile.files && elVideoFile.files[0];
        loadBgVideo(f);
      });
    }

    if (btnFxTargetTitle) btnFxTargetTitle.addEventListener('click', () => setActiveFxTarget('title'));
    if (btnFxTargetSub) btnFxTargetSub.addEventListener('click', () => setActiveFxTarget('sub'));
    if (btnFxTargetBg) btnFxTargetBg.addEventListener('click', () => setActiveFxTarget('bg'));

    [elEffectTitle, elEffectSub, elEffectBg].forEach((sel) => {
      if (!sel) return;
      sel.addEventListener('change', () => {
        syncCurrentFxLabels();
        syncEffectListUi();
      });
    });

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
        syncActionButtons();
      });
    }

    if (btnObjUp) btnObjUp.addEventListener('click', () => moveSelected(-1));
    if (btnObjDown) btnObjDown.addEventListener('click', () => moveSelected(1));

    if (btnAlignLeft) btnAlignLeft.addEventListener('click', () => alignSelected('left'));
    if (btnAlignCenterX) btnAlignCenterX.addEventListener('click', () => alignSelected('centerX'));
    if (btnAlignRight) btnAlignRight.addEventListener('click', () => alignSelected('right'));
    if (btnAlignTop) btnAlignTop.addEventListener('click', () => alignSelected('top'));
    if (btnAlignCenterY) btnAlignCenterY.addEventListener('click', () => alignSelected('centerY'));
    if (btnAlignBottom) btnAlignBottom.addEventListener('click', () => alignSelected('bottom'));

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
        postResult();
      });
    }

    if (btnInsertBg) {
      btnInsertBg.addEventListener('click', () => {
        postResult(true);
      });
    }

    canvas.addEventListener('mousedown', (ev) => {
      if (!isActive()) return;
      const pt = screenToCanvas(ev);
      rebuildHitBoxes();
      const hitId = hitTest(pt);
      if (hitId) setSelectedObj(hitId);

      const o = getObj(selectedObjId);
      if (!o || !pt) return;

      const b = getSelectedBox();
      const handle = getResizeHandle(pt, b);
      dragState = {
        mode: handle ? 'resize' : 'move',
        objId: selectedObjId,
        handle: handle || '',
        startPt: pt,
        startProps: deepClone(o.props || {})
      };

      try { ev.preventDefault(); } catch (_) {}
    });

    window.addEventListener('mousemove', (ev) => {
      if (!dragState) return;
      if (!isActive()) return;
      const o = getObj(dragState.objId);
      if (!o) return;
      const pt = screenToCanvas(ev);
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
        if (o.kind === 'shape' || o.kind === 'textbox') {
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

  function previewLoop() {
    if (isActive()) {
      const durationSec = Number(elDuration && elDuration.value) || 3;
      const durMs = Math.max(500, Math.round(durationSec * 1000));
      const tms = Date.now() % durMs;
      drawFrame(tms, durMs, true);
      updateEffectThumbs();
    }
    requestAnimationFrame(previewLoop);
  }

  wire();
  requestAnimationFrame(previewLoop);
})();
