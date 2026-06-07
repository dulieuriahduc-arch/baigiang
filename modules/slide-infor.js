(function () {
  'use strict';

  // SlideInfor (PowerPoint-like) module
  // - Editor: free-position elements (text/image/video/shape/table/chart)
  // - Storage: slide.design JSON
  // - Renderer: deterministic HTML from JSON

  const SlideInfor = {};

  // -------- Editor Tool Registry --------
  // Tools are registered from external scripts (see modules/slide-infor-tools/*)
  // so the ribbon UI can be managed professionally by separate modules.
  const __toolState = {
    tools: [],
    byId: Object.create(null)
  };

  SlideInfor.registerEditorTool = function registerEditorTool(tool) {
    const t = (tool && typeof tool === 'object') ? tool : null;
    const id = String(t?.id || '').trim();
    if (!id) return;
    if (__toolState.byId[id]) return; // de-dupe
    __toolState.byId[id] = t;
    __toolState.tools.push(t);

    try {
      window.dispatchEvent(new CustomEvent('sli-editor-tools-changed', { detail: { id } }));
    } catch {
      try { window.dispatchEvent(new Event('sli-editor-tools-changed')); } catch {}
    }
  };

  SlideInfor.getEditorTools = function getEditorTools() {
    return __toolState.tools.slice().sort((a, b) => {
      const ra = Number(a?.row ?? 1) || 1;
      const rb = Number(b?.row ?? 1) || 1;
      if (ra !== rb) return ra - rb;
      const ga = String(a?.group ?? '');
      const gb = String(b?.group ?? '');
      if (ga !== gb) return ga.localeCompare(gb);
      const oa = Number(a?.order ?? 0) || 0;
      const ob = Number(b?.order ?? 0) || 0;
      if (oa !== ob) return oa - ob;
      return String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
    });
  };

  // Default slide size: Full HD (16:9). Existing slides keep their stored size.
  const DEFAULT_STAGE = { width: 1920, height: 1080 };
  const DEFAULT_SAFE_AREA = { top: 60, bottom: 60 };

  // Allow placing objects outside the slide background (editor).
  // Keep a wide bound to avoid runaway numbers while still supporting off-canvas layout.
  const POS_MIN = -50000;
  const POS_MAX = 50000;

  function normalizeTableColWidths(cols, raw) {
    const c = clamp(cols ?? 1, 1, 12);
    const arr0 = Array.isArray(raw) ? raw.map((x) => Number(x)).filter((x) => Number.isFinite(x)) : [];
    let arr = arr0.slice(0, c);
    while (arr.length < c) arr.push(1);

    // Clamp each column width to a reasonable range so dragging can't collapse columns.
    const minW = (c <= 1) ? 1 : 0.05;
    const maxW = (c <= 1) ? 1 : 0.95;
    arr = arr.map((x) => clamp(x, minW, maxW));

    let sum = arr.reduce((s, x) => s + (Number(x) || 0), 0);
    if (!Number.isFinite(sum) || sum <= 0) {
      const eq = 1 / c;
      return Array.from({ length: c }, () => eq);
    }
    arr = arr.map((x) => (Number(x) || 0) / sum);

    // Re-clamp after normalization, then renormalize once.
    arr = arr.map((x) => clamp(x, minW, maxW));
    sum = arr.reduce((s, x) => s + (Number(x) || 0), 0) || 1;
    arr = arr.map((x) => (Number(x) || 0) / sum);
    return arr;
  }

  function normalizeTableRowHeights(rows, raw) {
    const r = clamp(rows ?? 1, 1, 20);
    const arr0 = Array.isArray(raw) ? raw.map((x) => Number(x)).filter((x) => Number.isFinite(x)) : [];
    let arr = arr0.slice(0, r);
    const minPx = 28;
    while (arr.length < r) arr.push(44);
    arr = arr.map((x) => clamp(x, minPx, 2000));
    return arr;
  }

  function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  }

  function lerp(a, b, t) {
    const x = Number(a) || 0;
    const y = Number(b) || 0;
    const k = Number(t) || 0;
    return x + (y - x) * k;
  }

  function dist2(a, b) {
    const dx = (Number(a?.x) || 0) - (Number(b?.x) || 0);
    const dy = (Number(a?.y) || 0) - (Number(b?.y) || 0);
    return dx * dx + dy * dy;
  }

  function normalizeCssToken(value) {
    return String(value || '').replace(/\s+/g, '').toLowerCase();
  }

  function hasLegacyCorrectHighlight(style) {
    if (!style || !style._qCorrect) return false;
    return normalizeCssToken(style.bg) === '#dcfce7'
      && normalizeCssToken(style.stroke) === '#16a34a'
      && Number(style.strokeWidth) === 3;
  }

  function rectFromEl(el) {
    const x = Number(el?.x) || 0;
    const y = Number(el?.y) || 0;
    const w = Math.max(0, Number(el?.w) || 0);
    const h = Math.max(0, Number(el?.h) || 0);
    return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
  }

  function intersectRectEdge(rect, from, to) {
    // Segment from->to, return intersection point with rect border, closest to `from`.
    const x1 = Number(from?.x) || 0;
    const y1 = Number(from?.y) || 0;
    const x2 = Number(to?.x) || 0;
    const y2 = Number(to?.y) || 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const eps = 1e-6;

    const candidates = [];
    const pushIf = (t) => {
      if (!Number.isFinite(t)) return;
      if (t < 0 || t > 1) return;
      const x = x1 + dx * t;
      const y = y1 + dy * t;
      if (x + eps < rect.left || x - eps > rect.right || y + eps < rect.top || y - eps > rect.bottom) return;
      candidates.push({ t, x, y });
    };

    if (Math.abs(dx) > eps) {
      pushIf((rect.left - x1) / dx);
      pushIf((rect.right - x1) / dx);
    }
    if (Math.abs(dy) > eps) {
      pushIf((rect.top - y1) / dy);
      pushIf((rect.bottom - y1) / dy);
    }

    if (!candidates.length) {
      return {
        x: clamp(x2, rect.left, rect.right),
        y: clamp(y2, rect.top, rect.bottom)
      };
    }

    candidates.sort((a, b) => a.t - b.t);
    return { x: candidates[0].x, y: candidates[0].y };
  }

  function branchCubicPoint(p0, c0, c1, p1, t) {
    const k = clamp(t, 0, 1);
    const u = 1 - k;
    const uu = u * u;
    const uuu = uu * u;
    const tt = k * k;
    const ttt = tt * k;
    const x = (uuu * p0.x) + (3 * uu * k * c0.x) + (3 * u * tt * c1.x) + (ttt * p1.x);
    const y = (uuu * p0.y) + (3 * uu * k * c0.y) + (3 * u * tt * c1.y) + (ttt * p1.y);
    return { x, y };
  }

  function branchCubicTangent(p0, c0, c1, p1, t) {
    const k = clamp(t, 0, 1);
    const u = 1 - k;
    const x = (3 * u * u * (c0.x - p0.x)) + (6 * u * k * (c1.x - c0.x)) + (3 * k * k * (p1.x - c1.x));
    const y = (3 * u * u * (c0.y - p0.y)) + (6 * u * k * (c1.y - c0.y)) + (3 * k * k * (p1.y - c1.y));
    return { x, y };
  }

  function branchOutlinePath(p0, c0, c1, p1, w0, w1) {
    const samples = 28;
    const left = [];
    const right = [];
    const baseW0 = clamp(w0 ?? 28, 2, 240);
    const baseW1 = clamp(w1 ?? 10, 2, 240);

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = branchCubicPoint(p0, c0, c1, p1, t);
      const d = branchCubicTangent(p0, c0, c1, p1, t);
      const len = Math.hypot(d.x, d.y) || 1;
      const nx = -d.y / len;
      const ny = d.x / len;
      const half = lerp(baseW0, baseW1, t) / 2;
      left.push({ x: p.x + nx * half, y: p.y + ny * half });
      right.push({ x: p.x - nx * half, y: p.y - ny * half });
    }

    const fmt = (n) => (Math.round((Number(n) || 0) * 1000) / 1000);
    const L0 = left[0];
    let d = `M ${fmt(L0.x)} ${fmt(L0.y)}`;
    for (let i = 1; i < left.length; i++) {
      const q = left[i];
      d += ` L ${fmt(q.x)} ${fmt(q.y)}`;
    }
    for (let i = right.length - 1; i >= 0; i--) {
      const q = right[i];
      d += ` L ${fmt(q.x)} ${fmt(q.y)}`;
    }
    d += ' Z';
    return d;
  }

  function rectSideAnchorToward(rect, towardPoint) {
    const r = rect || { left: 0, top: 0, right: 0, bottom: 0 };
    const cx = (Number(r.left) + Number(r.right)) / 2;
    const cy = (Number(r.top) + Number(r.bottom)) / 2;
    const tx = Number(towardPoint?.x) || 0;
    const ty = Number(towardPoint?.y) || 0;
    const dx = tx - cx;
    const dy = ty - cy;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return (dx >= 0)
        ? { x: Number(r.right) || 0, y: cy }
        : { x: Number(r.left) || 0, y: cy };
    }
    return (dy >= 0)
      ? { x: cx, y: Number(r.bottom) || 0 }
      : { x: cx, y: Number(r.top) || 0 };
  }

  function branchAbsPoints(el, elsById) {
    const seen = new Set();

    const inner = (el0) => {
      const idSelf = String(el0?.id || '').trim();
      if (idSelf) {
        if (seen.has(idSelf)) {
          return {
            p0: { x: Number(el0?.p0?.x) || 0, y: Number(el0?.p0?.y) || 0, attachElId: '' },
            p1: { x: Number(el0?.p1?.x) || 0, y: Number(el0?.p1?.y) || 0, attachElId: '' },
            c0: { x: Number(el0?.c0?.x) || 0, y: Number(el0?.c0?.y) || 0 },
            c1: { x: Number(el0?.c1?.x) || 0, y: Number(el0?.c1?.y) || 0 }
          };
        }
        seen.add(idSelf);
      }

      const p0 = (el0?.p0 && typeof el0.p0 === 'object') ? el0.p0 : {};
      const p1 = (el0?.p1 && typeof el0.p1 === 'object') ? el0.p1 : {};
      const c0 = (el0?.c0 && typeof el0.c0 === 'object') ? el0.c0 : {};
      const c1 = (el0?.c1 && typeof el0.c1 === 'object') ? el0.c1 : {};

      const out = {
        p0: {
          x: Number(p0.x) || 0,
          y: Number(p0.y) || 0,
          attachElId: p0.attachElId ? String(p0.attachElId) : '',
          attachEnd: (p0.attachEnd === 'p0' || p0.attachEnd === 'p1') ? String(p0.attachEnd) : ''
        },
        p1: {
          x: Number(p1.x) || 0,
          y: Number(p1.y) || 0,
          attachElId: p1.attachElId ? String(p1.attachElId) : '',
          attachEnd: (p1.attachEnd === 'p0' || p1.attachEnd === 'p1') ? String(p1.attachEnd) : ''
        },
        c0: { x: Number(c0.x) || 0, y: Number(c0.y) || 0 },
        c1: { x: Number(c1.x) || 0, y: Number(c1.y) || 0 }
      };

      const resolveAttach = (ptKey) => {
        try {
          const pt = out[ptKey];
          const other = (ptKey === 'p0') ? out.p1 : out.p0;
          const id = String(pt.attachElId || '').trim();
          if (!id) return;
          const target = (elsById && typeof elsById.get === 'function') ? elsById.get(id) : null;
          if (!target) return;

          if (String(target.type) === 'branch') {
            const absT = inner(target);
            const toward = { x: Number(other.x) || 0, y: Number(other.y) || 0 };
            const a0 = { x: Number(absT?.p0?.x) || 0, y: Number(absT?.p0?.y) || 0 };
            const a1 = { x: Number(absT?.p1?.x) || 0, y: Number(absT?.p1?.y) || 0 };

            let end = (pt.attachEnd === 'p0' || pt.attachEnd === 'p1') ? pt.attachEnd : '';
            if (!end) {
              const d20 = dist2(a0, toward);
              const d21 = dist2(a1, toward);
              end = (d20 <= d21) ? 'p0' : 'p1';
            }
            const a = (end === 'p1') ? a1 : a0;
            pt.x = a.x;
            pt.y = a.y;
            pt.attachEnd = end;
            return;
          }

          const r = rectFromEl(target);
          const toward = { x: Number(other.x) || 0, y: Number(other.y) || 0 };
          const a = rectSideAnchorToward(r, toward);
          pt.x = a.x;
          pt.y = a.y;
        } catch {}
      };

      try {
        resolveAttach('p0');
        resolveAttach('p1');
      } catch {}

      return out;
    };

    return inner(el);
  }

  function branchBoxFromPoints(abs, w0, w1) {
    const pts = [abs?.p0, abs?.p1, abs?.c0, abs?.c1].filter(Boolean);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    pts.forEach((p) => {
      const x = Number(p.x) || 0;
      const y = Number(p.y) || 0;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    });
    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
      return { x: 0, y: 0, w: 10, h: 10 };
    }
    const pad = Math.max(12, (Math.max(Number(w0) || 0, Number(w1) || 0) / 2) + 10);
    const x = minX - pad;
    const y = minY - pad;
    const w = Math.max(10, (maxX - minX) + pad * 2);
    const h = Math.max(10, (maxY - minY) + pad * 2);
    return { x, y, w, h };
  }

  function syncBranchBox(el, elsById) {
    if (!el || String(el.type) !== 'branch') return;
    try {
      if (window.SliBranchEditor
        && typeof window.SliBranchEditor.branchAbsPoints === 'function'
        && typeof window.SliBranchEditor.branchBoxFromPoints === 'function') {
        const abs = window.SliBranchEditor.branchAbsPoints(el, elsById);
        const box = window.SliBranchEditor.branchBoxFromPoints(abs, el.w0, el.w1);
        el.x = clamp(box.x, POS_MIN, POS_MAX);
        el.y = clamp(box.y, POS_MIN, POS_MAX);
        el.w = clamp(box.w, 10, 50000);
        el.h = clamp(box.h, 10, 50000);
        return;
      }
    } catch {}
    const abs = branchAbsPoints(el, elsById);
    const box = branchBoxFromPoints(abs, el.w0, el.w1);
    el.x = clamp(box.x, POS_MIN, POS_MAX);
    el.y = clamp(box.y, POS_MIN, POS_MAX);
    el.w = clamp(box.w, 10, 50000);
    el.h = clamp(box.h, 10, 50000);
  }

  function uid(prefix) {
    return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
  }

  function deepClone(obj) {
    try {
      return (typeof structuredClone === 'function') ? structuredClone(obj) : JSON.parse(JSON.stringify(obj));
    } catch {
      return JSON.parse(JSON.stringify(obj || {}));
    }
  }

  function normalizePage(page, index) {
    const p = (page && typeof page === 'object') ? page : {};
    return {
      id: String(p.id || uid('page')),
      name: (typeof p.name === 'string' && p.name.trim()) ? String(p.name) : '',
      elements: Array.isArray(p.elements) ? p.elements.map(normalizeEl).filter(Boolean) : []
    };
  }

  function defineElementsAlias(design) {
    if (!design || typeof design !== 'object') return;
    try {
      Object.defineProperty(design, 'elements', {
        enumerable: false,
        configurable: true,
        get() {
          const pages = Array.isArray(design.pages) ? design.pages : [];
          const i = Number.isFinite(Number(design.activePage)) ? Number(design.activePage) : 0;
          const p = pages[i] || pages[0];
          return Array.isArray(p?.elements) ? p.elements : [];
        },
        set(v) {
          const pages = Array.isArray(design.pages) ? design.pages : [];
          const i = Number.isFinite(Number(design.activePage)) ? Number(design.activePage) : 0;
          if (!pages[i]) return;
          pages[i].elements = Array.isArray(v) ? v : [];
        }
      });
    } catch {
      // If defineProperty fails, fallback to a normal enumerable property.
      try {
        design.elements = Array.isArray(design.elements) ? design.elements : [];
      } catch {}
    }
  }

  function ensureDesign(design) {
    const d0 = (design && typeof design === 'object') ? design : {};

    // Preserve SlideInfor master schema (used by Slide master infor / embedded sequence).
    // `ensureDesign` normalizes layout fields and historically dropped unknown keys.
    // We explicitly carry this extension field forward so master/child presentation works.
    let preservedSliMaster = null;
    try {
      if (d0 && typeof d0 === 'object' && d0.sliMaster && typeof d0.sliMaster === 'object') {
        preservedSliMaster = (typeof structuredClone === 'function')
          ? structuredClone(d0.sliMaster)
          : JSON.parse(JSON.stringify(d0.sliMaster));
      }
    } catch {
      preservedSliMaster = null;
    }

    // Preserve lesson presentation background music settings (SlideInfor extension).
    let preservedBgm = null;
    try {
      if (d0 && typeof d0 === 'object') {
        const raw = d0.bgm;
        if (typeof raw === 'string') {
          const u = String(raw || '').trim();
          if (u) preservedBgm = { url: u, loop: true, volume: 0.7 };
        } else if (raw && typeof raw === 'object') {
          const url = String(raw.url || '').trim();
          if (url) {
            const loop = (raw.loop === undefined || raw.loop === null) ? true : !!raw.loop;
            const volRaw = (raw.volume === undefined || raw.volume === null) ? 0.7 : Number(raw.volume);
            const volume = Number.isFinite(volRaw) ? clamp(volRaw, 0, 1) : 0.7;
            preservedBgm = { url, loop, volume };
          }
        }
      }
    } catch {
      preservedBgm = null;
    }

    // Preserve editor preference: lock automatic stage growth by default.
    let preservedAutoStageHeightLocked = true;
    try {
      if (d0 && typeof d0 === 'object' && d0.autoStageHeightLocked === false) {
        preservedAutoStageHeightLocked = false;
      }
    } catch {
      preservedAutoStageHeightLocked = true;
    }

    let pages = Array.isArray(d0.pages) ? d0.pages.map(normalizePage).filter(Boolean) : null;
    if (!pages || !pages.length) {
      // Backward-compatible: treat legacy `elements` as page 1.
      const legacyEls = Array.isArray(d0.elements) ? d0.elements.map(normalizeEl).filter(Boolean) : [];
      pages = [normalizePage({ id: uid('page'), elements: legacyEls }, 0)];
    }

    let activePage = Number(d0.activePage);
    if (!Number.isFinite(activePage)) activePage = 0;
    activePage = clamp(activePage, 0, Math.max(0, pages.length - 1));

    const d = {
      version: 1,
      stage: {
        width: Number(d0.stage?.width) || DEFAULT_STAGE.width,
        height: Number(d0.stage?.height) || DEFAULT_STAGE.height
      },
      safeArea: {
        top: clamp(d0.safeArea?.top ?? DEFAULT_SAFE_AREA.top, 0, 2000),
        bottom: clamp(d0.safeArea?.bottom ?? DEFAULT_SAFE_AREA.bottom, 0, 2000)
      },
      background: {
        color: (d0.background && typeof d0.background.color === 'string') ? d0.background.color : '#ffffff'
      },
      autoStageHeightLocked: preservedAutoStageHeightLocked,
      pages,
      activePage
    };
    if (preservedSliMaster) d.sliMaster = preservedSliMaster;
    if (preservedBgm) d.bgm = preservedBgm;
    defineElementsAlias(d);
    return d;
  }

  // -------- Public helpers (standard usage) --------
  // Expose ensureDesign for callers that want to normalize designs.
  SlideInfor.ensureDesign = ensureDesign;

  // Render design into a host and auto-fit it (used for preview/playback).
  // opts is optional (e.g., { showSafeGuides: false } for presentation).
  SlideInfor.renderInto = function renderInto(hostEl, design, opts) {
    if (!hostEl || hostEl.nodeType !== 1) return;
    if (typeof SlideInfor.renderHtml !== 'function') return;
    try { ensureStylesInjected(); } catch {}
    const d = ensureDesign(design);
    hostEl.innerHTML = SlideInfor.renderHtml(d, opts);
    try {
      if (!opts?.disableAutoFit && !hostEl.__sli_disableAutoFit && typeof SlideInfor.mountAutoFit === 'function') {
        SlideInfor.mountAutoFit(hostEl);
      }
    } catch {}

    // Mindmap iframes need a postMessage bridge after DOM render.
    // Iframes may take time to load, so we retry mounting with exponential backoff.
    try {
      if (typeof SlideInfor.mountMindmaps === 'function') {
        SlideInfor.mountMindmaps(hostEl, d, opts);
        // 🚀 OPTIMIZED: Dùng 1 retry thay vì 3 lần setTimeout
        // Mindmap frames thường load xong trong 500ms
        setTimeout(() => {
          try { SlideInfor.mountMindmaps(hostEl, d, opts); } catch {}
        }, 400);
      }
    } catch {}

    // Note (popup annotation) needs runtime event bindings after DOM render.
    try {
      if (typeof SlideInfor.mountNotes === 'function') SlideInfor.mountNotes(hostEl, d, opts);
    } catch {}

    // Collapsible sections need toggle handlers after DOM render.
    try {
      if (typeof SlideInfor.mountSections === 'function') SlideInfor.mountSections(hostEl, d, opts);
    } catch {}

    // Embed iframes with inline HTML need srcdoc set after DOM render (to avoid escaping issues).
    try {
      SlideInfor.mountEmbedIframes(hostEl);
    } catch {}
  };

  // Mount embed iframes with data-sli-html attribute (base64 encoded HTML)
  SlideInfor.mountEmbedIframes = function mountEmbedIframes(hostEl) {
    if (!hostEl) return;
    const iframes = hostEl.querySelectorAll('iframe[data-sli-html]');
    iframes.forEach((iframe) => {
      try {
        const b64 = iframe.getAttribute('data-sli-html');
        if (!b64) return;
        let html = '';
        try {
          const bin = atob(b64);
          if (typeof TextDecoder !== 'undefined') {
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i) & 0xff;
            html = new TextDecoder('utf-8').decode(bytes);
          } else {
            html = decodeURIComponent(escape(bin));
          }
        } catch (_) {
          html = decodeURIComponent(escape(atob(b64)));
        }
        try {
          // Backward compatibility for older show-image embeds:
          // - fix missing /data prefix in local image src
          // - ensure slideshow keeps looping
          // - add sparkle stars if absent
          const compat = `<script>(function(){try{var r=document;var imgs=[].slice.call(r.querySelectorAll('.sli-show-img'));if(!imgs.length)return;imgs.forEach(function(i){try{var s=String(i.getAttribute('src')||'').trim();if(s&&s.charAt(0)==='/'&&s.indexOf('/data/')!==0&&s.indexOf('/api/')!==0&&s.indexOf('/submissions/')!==0&&s.indexOf('/docs/')!==0){i.setAttribute('src','/data'+s)}}catch(_){}});var alive=imgs.slice();imgs.forEach(function(i){i.addEventListener('error',function(){alive=alive.filter(function(x){return x!==i});i.classList.remove('is-active')},{once:true})});var idx=0;if(alive.length){alive[0].classList.add('is-active')}setInterval(function(){if(!alive.length)return;var p=idx;idx=(idx+1)%alive.length;alive[p].classList.remove('is-active');alive[idx].classList.add('is-active')},2600);var wrap=r.getElementById('stars')||r.querySelector('.stars');if(!wrap){wrap=r.createElement('div');wrap.className='stars';wrap.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden;';(r.getElementById('showWrap')||r.body).appendChild(wrap)}if(!wrap.querySelector('.star')){for(var n=0;n<36;n+=1){var e=r.createElement('span');e.className='star';var z=1+Math.random()*2.2;e.style.cssText='position:absolute;border-radius:50%;background:#fff;left:'+(Math.random()*100).toFixed(2)+'%;top:'+(Math.random()*100).toFixed(2)+'%;width:'+z.toFixed(2)+'px;height:'+z.toFixed(2)+'px;opacity:.48;box-shadow:0 0 8px rgba(255,255,255,.7),0 0 20px rgba(251,191,36,.28);animation:twinkle '+(3.2+Math.random()*3.8).toFixed(2)+'s ease-in-out infinite;animation-delay:'+(Math.random()*4.2).toFixed(2)+'s;';wrap.appendChild(e)}}}catch(_){}})();<\/script>`;
          if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, compat + '</body>');
          else html += compat;
        } catch {}
        iframe.srcdoc = html;
        iframe.removeAttribute('data-sli-html');
      } catch (e) {
        console.warn('[SlideInfor] Failed to decode embed HTML:', e);
      }
    });
  };

  // -------- Mindmap iframe bridge --------
  // Mindmap presenter/editor are separate pages loaded in iframes.
  // We feed them element data via postMessage so they can render.
  const __mmHosts = new Set();
  function __ensureMindmapBridgeOnce() {
    if (SlideInfor.__mmBridgeInstalled) return;
    SlideInfor.__mmBridgeInstalled = true;

    window.addEventListener('message', (ev) => {
      const data = ev && ev.data;
      if (!data || typeof data !== 'object') return;
      if (String(data.type || '') !== 'mindmap:ready') return;
      const srcWin = ev.source;
      if (!srcWin) return;

      // Find the iframe whose contentWindow is the message source.
      try {
        __mmHosts.forEach((host) => {
          try {
            const st = host && host.__sliMmState ? host.__sliMmState : null;
            if (!st || !st.mapById) return;
            const iframes = host.querySelectorAll ? host.querySelectorAll('iframe.sli-mindmap-frame') : [];
            for (let i = 0; i < iframes.length; i++) {
              const fr = iframes[i];
              if (!fr || !fr.contentWindow) continue;
              if (fr.contentWindow !== srcWin) continue;
              const wrap = fr.closest ? fr.closest('.sli-el.sli-mindmap[data-el]') : null;
              const elId = wrap ? String(wrap.getAttribute('data-el') || '') : '';
              if (!elId) return;
              const el = st.mapById.get(String(elId));
              if (!el) return;
              try {
                st.sendToFrame(fr, el);
              } catch {}
              return;
            }
          } catch {}
        });
      } catch {}
    });
  }

  SlideInfor.mountMindmaps = function mountMindmaps(hostEl, design, opts) {
    if (!hostEl || !hostEl.querySelectorAll) return;
    __ensureMindmapBridgeOnce();
    __mmHosts.add(hostEl);

    const d = ensureDesign(design);
    const pages = Array.isArray(d.pages) ? d.pages : [];
    let pageIndex = Number.isFinite(Number(opts?.pageIndex)) ? Number(opts.pageIndex) : Number(d.activePage) || 0;
    pageIndex = clamp(pageIndex, 0, Math.max(0, pages.length - 1));
    const pageEls = (pages[pageIndex] && Array.isArray(pages[pageIndex].elements)) ? pages[pageIndex].elements : [];
    const mapById = new Map();
    pageEls.forEach((e) => {
      const id = String(e?.id || '').trim();
      if (id) mapById.set(id, e);
    });

    const mmModeRaw = String(opts?.mode || '').toLowerCase();
    const mmMode = (mmModeRaw === 'editor') ? 'editor' : (mmModeRaw === 'student') ? 'student' : 'teacher';
    const slideNumber = (opts && opts.slideNumber != null) ? Number(opts.slideNumber) : null;

    const sendToFrame = (frame, el) => {
      if (!frame || !frame.contentWindow || !el) return;
      if (String(el.type) !== 'mindmap') return;
      const mm = (el.mindmap && typeof el.mindmap === 'object') ? el.mindmap : { center: '', branches: [], layout: 'balanced', rawList: '' };
      // Use a large step to show the full map; presenter will clamp to total.
      const step = 999999;
      frame.contentWindow.postMessage({
        type: 'mindmap:present',
        mindmap: mm,
        step,
        mode: mmMode,
        interactive: false,
        rootAlign: 'left',
        ...(Number.isFinite(slideNumber) ? { slideNumber } : {})
      }, '*');
    };

    hostEl.__sliMmState = { mapById, pageIndex, opts: opts || null, sendToFrame };

    const frames = hostEl.querySelectorAll('iframe.sli-mindmap-frame');
    frames.forEach((frame) => {
      const wrap = frame && frame.closest ? frame.closest('.sli-el.sli-mindmap[data-el]') : null;
      const elId = wrap ? String(wrap.getAttribute('data-el') || '') : '';
      const el = elId ? mapById.get(elId) : null;
      if (!el) return;
      try { sendToFrame(frame, el); } catch {}
      try {
        if (!frame.__sliMmOnloadBound) {
          frame.__sliMmOnloadBound = true;
          frame.addEventListener('load', () => {
            try {
              const wrap2 = frame.closest ? frame.closest('.sli-el.sli-mindmap[data-el]') : null;
              const elId2 = wrap2 ? String(wrap2.getAttribute('data-el') || '') : '';
              const el2 = elId2 ? (hostEl.__sliMmState && hostEl.__sliMmState.mapById ? hostEl.__sliMmState.mapById.get(elId2) : null) : null;
              if (el2) sendToFrame(frame, el2);
            } catch {}
          });
        }
      } catch {}
    });
  };

  // -------- Note (popup annotation) --------
  const __sliNoteState = {
    installed: false,
    hostsBySlide: new Map() // slideNumber -> host
  };

  function getSlideNumberFromHostIdForNote(hostId) {
    const id = String(hostId || '');
    let m = id.match(/^sliTeacherHost(\d+)$/);
    if (m) return { slideNumber: Number(m[1]), role: 'teacher' };
    m = id.match(/^sliStudentHost(\d+)$/);
    if (m) return { slideNumber: Number(m[1]), role: 'student' };
    return { slideNumber: null, role: '' };
  }

  function escapeNoteTextToHtml(text) {
    const s = String(text ?? '');
    return escapeHtml(s).replace(/\r\n|\r|\n/g, '<br>');
  }

  function ensureNoteOverlay() {
    let ov = document.getElementById('sliNoteOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'sliNoteOverlay';
    ov.className = 'sli-note-overlay';
    ov.innerHTML = `
      <div class="sli-note-backdrop" data-sli-note-close="1"></div>
      <div class="sli-note-dialog" role="dialog" aria-modal="true" aria-label="Chú thích" tabindex="-1">
        <div class="sli-note-head">
          <div class="sli-note-title" id="sliNoteTitle">Chú thích</div>
          <button type="button" class="sli-note-close" data-sli-note-close="1" aria-label="Đóng">✕</button>
        </div>
        <div class="sli-note-body" id="sliNoteBody"></div>
      </div>
    `;
    document.body.appendChild(ov);
    return ov;
  }

  function positionNoteDialog(dialog, anchorRect) {
    if (!dialog) return;
    const vw = Math.max(1, window.innerWidth || 1);
    const vh = Math.max(1, window.innerHeight || 1);
    const pad = 16;

    // Get dialog size
    let dw = dialog.offsetWidth || 400;
    let dh = dialog.offsetHeight || 200;
    
    // Mặc định ở giữa màn hình
    let left = Math.round((vw - dw) / 2);
    let top = Math.round((vh - dh) / 2);

    const rect = (anchorRect && typeof anchorRect === 'object') ? anchorRect : null;
    if (rect && Number.isFinite(rect.right) && Number.isFinite(rect.top)) {
      // Kiểm tra rect có hợp lệ không (trong viewport)
      if (rect.right > 0 && rect.right < vw && rect.top > 0 && rect.top < vh) {
        // Ưu tiên hiển thị bên phải button
        left = Math.round(rect.right + 16);
        top = Math.round(rect.top);
        
        // Nếu không đủ chỗ bên phải, thử bên trái
        if (left + dw > vw - pad) {
          left = Math.round(rect.left - dw - 16);
        }
        
        // Nếu vẫn không đủ (quá hẹp), hiển thị ở dưới
        if (left < pad) {
          left = Math.max(pad, Math.round(rect.left));
          top = Math.round(rect.bottom + 12);
        }
      }
    }

    // Clamp trong viewport
    left = clamp(left, pad, Math.max(pad, vw - dw - pad));
    top = clamp(top, pad, Math.max(pad, vh - dh - pad));

    dialog.style.left = left + 'px';
    dialog.style.top = top + 'px';
    dialog.style.transform = 'scale(1)';
  }

  function showNotePopup({ title, html, anchorRect }) {
    const ov = ensureNoteOverlay();
    const dialog = ov.querySelector('.sli-note-dialog');
    const titleEl = ov.querySelector('#sliNoteTitle');
    const bodyEl = ov.querySelector('#sliNoteBody');
    if (titleEl) titleEl.textContent = String(title || 'Chú thích');
    if (bodyEl) bodyEl.innerHTML = String(html || '');

    // Đặt vị trí mặc định ở giữa màn hình trước
    if (dialog) {
      dialog.style.left = '50%';
      dialog.style.top = '50%';
      dialog.style.transform = 'translate(-50%, -50%) scale(0.98)';
    }

    ov.classList.add('is-open');
    try { ov.setAttribute('aria-hidden', 'false'); } catch {}

    // Sau khi dialog visible, tính toán lại vị trí chính xác
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        try { 
          if (dialog) {
            dialog.style.transform = 'scale(1)';
            positionNoteDialog(dialog, anchorRect); 
          }
        } catch {}
        try { dialog && dialog.focus && dialog.focus(); } catch {}
      });
    });
  }

  function closeNotePopup() {
    const ov = document.getElementById('sliNoteOverlay');
    if (!ov) return;
    ov.classList.remove('is-open');
    try { ov.setAttribute('aria-hidden', 'true'); } catch {}
  }

  function installGlobalNoteHandlers() {
    if (__sliNoteState.installed) return;
    __sliNoteState.installed = true;

    const ov = ensureNoteOverlay();
    ov.addEventListener('click', (ev) => {
      const t = ev && ev.target;
      if (!t) return;
      const shouldClose = !!(t.getAttribute && t.getAttribute('data-sli-note-close') === '1');
      if (shouldClose) closeNotePopup();
    });

    document.addEventListener('pointerdown', (ev) => {
      const overlay = document.getElementById('sliNoteOverlay');
      if (!overlay || !overlay.classList.contains('is-open')) return;
      const dialog = overlay.querySelector('.sli-note-dialog');
      if (!dialog) return;
      if (dialog.contains(ev.target)) return;
      if (overlay.contains(ev.target)) closeNotePopup();
    }, true);

    document.addEventListener('keydown', (ev) => {
      const overlay = document.getElementById('sliNoteOverlay');
      if (!overlay || !overlay.classList.contains('is-open')) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeNotePopup();
      }
    }, true);

    // Close when mouse leaves popup (interpretation of “di chuyển chuột sang chỗ khác thì đóng”)
    try {
      const dialog = ov.querySelector('.sli-note-dialog');
      let leaveTimer = 0;
      if (dialog) {
        dialog.addEventListener('mouseleave', () => {
          if (leaveTimer) clearTimeout(leaveTimer);
          leaveTimer = setTimeout(() => {
            try {
              const overlay = document.getElementById('sliNoteOverlay');
              if (overlay && overlay.classList.contains('is-open')) closeNotePopup();
            } catch {}
          }, 220);
        });
        dialog.addEventListener('mouseenter', () => {
          if (leaveTimer) clearTimeout(leaveTimer);
          leaveTimer = 0;
        });
      }
    } catch {}

    // Socket sync (teacher -> students)
    try {
      const socket = window.socket;
      if (socket && typeof socket.on === 'function') {
        try { socket.off('sli:notePopup'); } catch {}
        socket.on('sli:notePopup', (payload) => {
          const p = payload && typeof payload === 'object' ? payload : null;
          if (!p) return;
          const slideNumber = Number(p.slideNumber);
          const open = !!p.open;
          const elId = String(p.elId || '').trim();
          if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

          const host = __sliNoteState.hostsBySlide.get(String(slideNumber)) || null;
          if (!host) return;

          if (!open) {
            closeNotePopup();
            return;
          }

          if (!elId || elId === '__any__') return;
          const map = host.__sliNoteById instanceof Map ? host.__sliNoteById : null;
          const annotMap = host.__sliAnnotById instanceof Map ? host.__sliAnnotById : null;
          let el = map ? map.get(elId) : null;
          let title = 'Chú thích';
          let html = '';
          if (el) {
            title = String(el.label ?? 'Chú thích');
            html = escapeNoteTextToHtml(String(el.note ?? ''));
          } else if (annotMap) {
            const aEl = annotMap.get(elId);
            if (aEl && aEl.annotation) {
              html = escapeNoteTextToHtml(String(aEl.annotation));
            }
          }
          let anchorRect = null;
          try {
            const safeId = String(elId).replace(/"/g, '\\"');
            const wrap = host.querySelector && host.querySelector(`[data-el="${safeId}"]`);
            const btn = wrap && wrap.querySelector ? wrap.querySelector('.sli-note-btn') : null;
            if (btn && btn.getBoundingClientRect) anchorRect = btn.getBoundingClientRect();
          } catch {}
          showNotePopup({ title, html, anchorRect });
        });
      }
    } catch {}
  }

  SlideInfor.mountNotes = function mountNotes(hostEl, design, opts) {
    if (!hostEl || !hostEl.querySelectorAll) return;

    installGlobalNoteHandlers();

    const d = ensureDesign(design);
    const pages = Array.isArray(d.pages) ? d.pages : [];
    let pageIndex = Number.isFinite(Number(opts?.pageIndex)) ? Number(opts.pageIndex) : Number(d.activePage) || 0;
    pageIndex = clamp(pageIndex, 0, Math.max(0, pages.length - 1));
    const pageEls = (pages[pageIndex] && Array.isArray(pages[pageIndex].elements)) ? pages[pageIndex].elements : [];

    const noteById = new Map();
    const annotById = new Map();
    pageEls.forEach((el) => {
      if (!el || typeof el !== 'object') return;
      const id = String(el.id || '').trim();
      if (!id) return;
      if (String(el.type) === 'note') noteById.set(id, el);
      if (el.annotation) annotById.set(id, el);
    });
    hostEl.__sliNoteById = noteById;
    hostEl.__sliAnnotById = annotById;

    const meta = getSlideNumberFromHostIdForNote(hostEl.id);
    if (meta.slideNumber) {
      __sliNoteState.hostsBySlide.set(String(meta.slideNumber), hostEl);
    }

    if (hostEl.__sliNoteBound) return;
    hostEl.__sliNoteBound = true;

    hostEl.addEventListener('click', (ev) => {
      const t = ev && ev.target;
      if (!t || !t.closest) return;
      const btn = t.closest('.sli-note-btn');
      if (!btn) return;
      if (btn.disabled) return;
      const wrap = btn.closest('.sli-el.sli-note');
      if (!wrap || !wrap.getAttribute) return;
      const elId = String(wrap.getAttribute('data-el') || '').trim();
      if (!elId) return;
      const el = noteById.get(elId);
      const title = el ? String(el.label ?? 'Chú thích') : 'Chú thích';
      const html = el ? escapeNoteTextToHtml(String(el.note ?? '')) : '';
      
      // Dùng vị trí click thay vì getBoundingClientRect để tránh vấn đề scale/transform
      let anchorRect = null;
      try { 
        const btnRect = btn.getBoundingClientRect();
        // Tạo anchorRect từ vị trí click với size của button
        anchorRect = {
          left: btnRect.left,
          right: btnRect.right,
          top: btnRect.top,
          bottom: btnRect.bottom,
          width: btnRect.width,
          height: btnRect.height
        };
      } catch {}
      
      showNotePopup({ title, html, anchorRect });

      // Teacher broadcast so students see instantly.
      try {
        if (meta.role === 'teacher' && meta.slideNumber && window.socket && window.socket.connected) {
          window.socket.emit('sli:notePopup', { slideNumber: meta.slideNumber, elId, open: true, ts: Date.now() });
        }
      } catch {}
    });

    // Annotation badge click hoặc click vào element có annotation → hiện popup chú thích
    hostEl.addEventListener('click', (ev) => {
      const t = ev && ev.target;
      if (!t || !t.closest) return;
      // Ưu tiên badge click
      const badge = t.closest('.sli-annotation-badge');
      let elId = '';
      let anchorEl = null;
      if (badge) {
        elId = String(badge.getAttribute('data-annotation-el') || '').trim();
        anchorEl = badge;
      } else {
        // Click vào chính element có annotation
        const wrap = t.closest('.sli-el[data-el]');
        if (wrap) {
          elId = String(wrap.getAttribute('data-el') || '').trim();
          anchorEl = wrap;
        }
      }
      if (!elId) return;
      const el = annotById.get(elId);
      if (!el || !el.annotation) return;
      const title = 'Chú thích';
      const html = escapeNoteTextToHtml(String(el.annotation));
      let anchorRect = null;
      try {
        const r = anchorEl.getBoundingClientRect();
        anchorRect = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      } catch {}
      showNotePopup({ title, html, anchorRect });
      try {
        if (meta.role === 'teacher' && meta.slideNumber && window.socket && window.socket.connected) {
          window.socket.emit('sli:notePopup', { slideNumber: meta.slideNumber, elId, open: true, ts: Date.now() });
        }
      } catch {}
    });

    // Best-effort close broadcast for teacher.
    try {
      if (meta.role === 'teacher' && meta.slideNumber && window.socket && window.socket.connected && !hostEl.__sliNoteCloseBroadcastBound) {
        hostEl.__sliNoteCloseBroadcastBound = true;
        document.addEventListener('click', (ev) => {
          const t = ev && ev.target;
          if (!t || !t.getAttribute) return;
          const isClose = t.getAttribute('data-sli-note-close') === '1';
          if (!isClose) return;
          try { window.socket.emit('sli:notePopup', { slideNumber: meta.slideNumber, elId: '__any__', open: false, ts: Date.now() }); } catch {}
        }, true);
      }
    } catch {}
  };

  // -------- Collapsible Section elements --------
  SlideInfor.mountSections = function mountSections(hostEl, design, opts) {
    if (!hostEl || !hostEl.querySelectorAll) return;

    const d = ensureDesign(design);
    const pages = Array.isArray(d.pages) ? d.pages : [];
    let pageIndex = Number.isFinite(Number(opts?.pageIndex)) ? Number(opts.pageIndex) : Number(d.activePage) || 0;
    pageIndex = clamp(pageIndex, 0, Math.max(0, pages.length - 1));
    const pageEls = (pages[pageIndex] && Array.isArray(pages[pageIndex].elements)) ? pages[pageIndex].elements : [];

    const sectionById = new Map();
    pageEls.forEach((el) => {
      if (!el || typeof el !== 'object') return;
      if (String(el.type) !== 'section') return;
      const id = String(el.id || '').trim();
      if (!id) return;
      sectionById.set(id, el);
    });
    hostEl.__sliSectionById = sectionById;

    // Ensure SlideLayoutSections styles are loaded
    if (window.SlideLayoutSections && typeof window.SlideLayoutSections.mountSections === 'function') {
      try {
        window.SlideLayoutSections.mountSections(hostEl, {
          onToggle: ({ elId, collapsed }) => {
            // Update element state
            const el = sectionById.get(elId);
            if (el) {
              el.collapsed = collapsed;
            }
            // Trigger onChange if in editor mode
            if (opts && typeof opts.onChange === 'function') {
              opts.onChange();
            }
          }
        });
      } catch (_) {}
      return;
    }

    // Fallback: simple toggle handler
    if (hostEl.__sliSectionBound) return;
    hostEl.__sliSectionBound = true;

    hostEl.addEventListener('click', (ev) => {
      const t = ev && ev.target;
      if (!t || !t.closest) return;
      const toggle = t.closest('[data-sli-section-toggle]');
      if (!toggle) return;

      const section = toggle.closest('.sli-section');
      if (!section) return;

      const elId = section.getAttribute('data-el');
      const isCollapsed = section.getAttribute('data-section-collapsed') === '1';

      // Toggle
      if (isCollapsed) {
        section.setAttribute('data-section-collapsed', '0');
        section.classList.remove('collapsed');
        const body = section.querySelector('.sli-section-body');
        if (body) {
          body.style.maxHeight = '';
          body.style.opacity = '1';
          body.style.padding = '12px 16px';
        }
        const toggleEl = section.querySelector('.sli-section-toggle');
        if (toggleEl) toggleEl.style.transform = '';
      } else {
        section.setAttribute('data-section-collapsed', '1');
        section.classList.add('collapsed');
        const body = section.querySelector('.sli-section-body');
        if (body) {
          body.style.maxHeight = '0';
          body.style.opacity = '0';
          body.style.padding = '0 16px';
        }
        const toggleEl = section.querySelector('.sli-section-toggle');
        if (toggleEl) toggleEl.style.transform = 'rotate(180deg)';
      }

      // Update model
      const el = sectionById.get(elId);
      if (el) {
        el.collapsed = !isCollapsed;
      }

      // Callback
      if (opts && typeof opts.onChange === 'function') {
        opts.onChange();
      }
    });

    // Handler để lưu nội dung khi chỉnh sửa title và content
    hostEl.addEventListener('blur', (ev) => {
      const t = ev && ev.target;
      if (!t || !t.closest) return;
      
      const section = t.closest('.sli-section');
      if (!section) return;
      
      const elId = section.getAttribute('data-el');
      const el = sectionById.get(elId);
      if (!el) return;

      // Lưu title
      if (t.classList.contains('sli-section-title')) {
        el.title = t.textContent || '';
        if (opts && typeof opts.onChange === 'function') {
          opts.onChange();
        }
      }
      
      // Lưu content
      if (t.classList.contains('sli-section-content')) {
        el.contentHtml = t.innerHTML || '';
        if (opts && typeof opts.onChange === 'function') {
          opts.onChange();
        }
      }
    }, true);
  };

  // Mount editor and bind changes back onto `slide.design`.
  // - Keeps JSON schema normalized
  // - Optional: suppress first change event (useful to avoid dirty-on-mount)
  SlideInfor.mountEditorForSlide = function mountEditorForSlide(hostEl, slide, opts) {
    const s = (slide && typeof slide === 'object') ? slide : null;
    if (!s) return null;
    if (!hostEl || hostEl.nodeType !== 1) return null;
    if (typeof SlideInfor.mountEditor !== 'function') return null;

    s.design = ensureDesign(s.design);

    const onDesignChange = (opts && typeof opts.onDesignChange === 'function') ? opts.onDesignChange : function () {};
    const onRequestUpload = (opts && typeof opts.onRequestUpload === 'function') ? opts.onRequestUpload : null;
    const onRequestUploadBlob = (opts && typeof opts.onRequestUploadBlob === 'function') ? opts.onRequestUploadBlob : null;
    const onRequestImportUrl = (opts && typeof opts.onRequestImportUrl === 'function') ? opts.onRequestImportUrl : null;
    const onRequestImportLocal = (opts && typeof opts.onRequestImportLocal === 'function') ? opts.onRequestImportLocal : null;
    const onToggleTopPanel = (opts && typeof opts.onToggleTopPanel === 'function') ? opts.onToggleTopPanel : null;
    const getTopPanelCollapsed = (opts && typeof opts.getTopPanelCollapsed === 'function') ? opts.getTopPanelCollapsed : null;

    // Visual-editor integrations (optional)
    const getQuestionTypeOptions = (opts && typeof opts.getQuestionTypeOptions === 'function') ? opts.getQuestionTypeOptions : null;
    const getQuestionType = (opts && typeof opts.getQuestionType === 'function') ? opts.getQuestionType : null;
    const setQuestionType = (opts && typeof opts.setQuestionType === 'function') ? opts.setQuestionType : null;
    const getTimeLimitSec = (opts && typeof opts.getTimeLimitSec === 'function') ? opts.getTimeLimitSec : null;
    const setTimeLimitSec = (opts && typeof opts.setTimeLimitSec === 'function') ? opts.setTimeLimitSec : null;
    let suppress = (opts && Object.prototype.hasOwnProperty.call(opts, 'suppressFirstChange')) ? !!opts.suppressFirstChange : false;

    return SlideInfor.mountEditor(hostEl, {
      design: s.design,
      onChange: (nextDesign) => {
        s.design = nextDesign;
        if (suppress) {
          suppress = false;
          return;
        }
        onDesignChange(nextDesign);
      },
      onRequestUpload,
      onRequestUploadBlob,
      onRequestImportUrl,
      onRequestImportLocal,
      onToggleTopPanel,
      getTopPanelCollapsed,
      getQuestionTypeOptions,
      getQuestionType,
      setQuestionType,
      getTimeLimitSec,
      setTimeLimitSec
    });
  };

  function normalizeEl(el) {
    if (!el || typeof el !== 'object') return null;
    const type = String(el.type || '').trim();
    if (!type) return null;

    const out = {
      id: String(el.id || uid('el')),
      type,
      x: clamp(el.x ?? 40, POS_MIN, POS_MAX),
      y: clamp(el.y ?? 40, POS_MIN, POS_MAX),
      w: clamp(el.w ?? 320, 10, 50000),
      h: clamp(el.h ?? 180, 10, 50000),
      rotate: clamp(el.rotate ?? 0, -360, 360),
      z: Number.isFinite(Number(el.z)) ? Number(el.z) : 0,
      locked: !!el.locked,
      style: (el.style && typeof el.style === 'object') ? Object.assign({}, el.style) : {}
    };

    if (type === 'text') {
      out.html = String(el.html ?? 'Nhập văn bản…');
    } else if (type === 'note') {
      out.label = String(el.label ?? 'Chú thích');
      out.note = String(el.note ?? '');
    } else if (type === 'embed') {
      out.src = String(el.src ?? '');
      out.html = String(el.html ?? '');
      out.baseW = Number(el.baseW) || out.w;
      out.baseH = Number(el.baseH) || out.h;
      if (el.officeFile) out.officeFile = true;
      if (el.fileName) out.fileName = String(el.fileName);
    } else if (type === 'image' || type === 'video' || type === 'audio') {
      out.url = String(el.url ?? '');
      if (type === 'video') {
        out.embedHtml = String(el.embedHtml ?? '');
      }
      if (type !== 'audio') out.objectFit = (el.objectFit === 'cover') ? 'cover' : 'contain';
      if (type === 'audio') {
        out.autoplay = !!el.autoplay;
        out.loop = (el.loop === undefined || el.loop === null) ? false : !!el.loop;
        const vr = (el.volume === undefined || el.volume === null) ? 1 : Number(el.volume);
        out.volume = Number.isFinite(vr) ? clamp(vr, 0, 1) : 1;
      }
    } else if (type === 'shape') {
      out.shape = (el.shape === 'ellipse') ? 'ellipse' : 'rect';
    } else if (type === 'mindmap') {
      // Embedded mindmap (rendered via iframe presenter). Data is stored directly on the element.
      const mm0 = (el.mindmap && typeof el.mindmap === 'object') ? el.mindmap : null;
      const center = mm0 ? String(mm0.center ?? '') : '';
      const layout = mm0 ? String(mm0.layout || '').toLowerCase() : '';
      const branches = mm0 && Array.isArray(mm0.branches) ? mm0.branches : [];
      const rawList = mm0 && typeof mm0.rawList === 'string' ? mm0.rawList : '';
      const edgeBend = mm0 && mm0.edgeBend && typeof mm0.edgeBend === 'object' ? mm0.edgeBend : undefined;
      const view0 = mm0 && mm0.view && typeof mm0.view === 'object' ? mm0.view : null;
      const panX = view0 && Number.isFinite(Number(view0.panX)) ? Number(view0.panX) : undefined;
      const panY = view0 && Number.isFinite(Number(view0.panY)) ? Number(view0.panY) : undefined;
      const zoom = view0 && Number.isFinite(Number(view0.zoom)) ? clamp(Number(view0.zoom), 0.35, 3.0) : undefined;
      out.mindmap = {
        center,
        layout: (layout === 'right' || layout === 'line') ? layout : 'balanced',
        branches: Array.isArray(branches) ? branches : [],
        ...(rawList ? { rawList } : {}),
        ...(edgeBend ? { edgeBend } : {})
        ,...(panX != null || panY != null || zoom != null ? { view: { ...(panX != null ? { panX } : {}), ...(panY != null ? { panY } : {}), ...(zoom != null ? { zoom } : {}) } } : {})
      };
    } else if (type === 'branch') {
      const p0 = (el.p0 && typeof el.p0 === 'object') ? el.p0 : {};
      const p1 = (el.p1 && typeof el.p1 === 'object') ? el.p1 : {};
      const c0 = (el.c0 && typeof el.c0 === 'object') ? el.c0 : {};
      const c1 = (el.c1 && typeof el.c1 === 'object') ? el.c1 : {};

      out.p0 = {
        x: clamp(p0.x ?? out.x, POS_MIN, POS_MAX),
        y: clamp(p0.y ?? out.y, POS_MIN, POS_MAX),
        attachElId: p0.attachElId ? String(p0.attachElId) : '',
        attachEnd: (p0.attachEnd === 'p0' || p0.attachEnd === 'p1') ? String(p0.attachEnd) : ''
      };
      out.p1 = {
        x: clamp(p1.x ?? (out.x + out.w), POS_MIN, POS_MAX),
        y: clamp(p1.y ?? (out.y + out.h), POS_MIN, POS_MAX),
        attachElId: p1.attachElId ? String(p1.attachElId) : '',
        attachEnd: (p1.attachEnd === 'p0' || p1.attachEnd === 'p1') ? String(p1.attachEnd) : ''
      };
      out.c0 = {
        x: clamp(c0.x ?? (out.p0.x + 180), POS_MIN, POS_MAX),
        y: clamp(c0.y ?? (out.p0.y - 120), POS_MIN, POS_MAX)
      };
      out.c1 = {
        x: clamp(c1.x ?? (out.p1.x - 180), POS_MIN, POS_MAX),
        y: clamp(c1.y ?? (out.p1.y + 120), POS_MIN, POS_MAX)
      };
      out.w0 = clamp(el.w0 ?? 28, 2, 240);
      out.w1 = clamp(el.w1 ?? 10, 2, 240);
      out.color = safeCssColor(el.color, '#334155');
      out.text = String(el.text ?? '');
      out.textDx = clamp(el.textDx ?? 0, -5000, 5000);
      out.textDy = clamp(el.textDy ?? 0, -5000, 5000);
      out.rotate = 0;
      try {
        const abs = branchAbsPoints(out, null);
        const box = branchBoxFromPoints(abs, out.w0, out.w1);
        out.x = clamp(box.x, POS_MIN, POS_MAX);
        out.y = clamp(box.y, POS_MIN, POS_MAX);
        out.w = clamp(box.w, 10, 50000);
        out.h = clamp(box.h, 10, 50000);
      } catch {}
    } else if (type === 'table') {
      const rows = clamp(el.rows ?? 3, 1, 20);
      const cols = clamp(el.cols ?? 3, 1, 12);
      out.rows = rows;
      out.cols = cols;
      out.cells = Array.isArray(el.cells) ? el.cells.map((r) => Array.isArray(r) ? r.map((c) => String(c ?? '')) : []) : [];
      out.colWidths = normalizeTableColWidths(cols, el.colWidths);
      out.rowHeightsPx = normalizeTableRowHeights(rows, el.rowHeightsPx);
    } else if (type === 'chart') {
      out.chartType = (el.chartType === 'pie') ? 'pie' : 'bar';
      out.series = Array.isArray(el.series)
        ? el.series.map((p) => ({ label: String(p?.label ?? ''), value: Number(p?.value ?? 0) || 0 }))
        : [
          { label: 'A', value: 4 },
          { label: 'B', value: 7 },
          { label: 'C', value: 3 }
        ];
    } else if (type === 'question') {
      // Embedded questions (interactive UI mounted by host).
      out.q = (el.q && typeof el.q === 'object') ? deepClone(el.q) : { type: String(el.questionType || 'choice') };
      // Optional: allow tool/layout flags.
      if (Object.prototype.hasOwnProperty.call(el, 'tfLayout')) out.tfLayout = !!el.tfLayout;
    } else if (type === 'math') {
      // Công thức toán học (LaTeX)
      out.latex = String(el.latex ?? '');
      out.fontSize = clamp(el.fontSize ?? 24, 8, 200);
    } else if (type === 'geometry') {
      // Hình học
      out.url = String(el.url ?? '');
    }

    // Animation schema: out.animations = [ {type, group, params} ]
    if (Array.isArray(el.animations)) {
      out.animations = el.animations.map((a) => {
        if (!a || typeof a !== 'object') return null;
        return {
          type: String(a.type || '').trim(),
          group: String(a.group || '').trim(), // enter, idle, exit, move
          params: (a.params && typeof a.params === 'object') ? a.params : {}
        };
      }).filter(Boolean);
    } else {
      out.animations = [];
    }

    // Keep extra metadata for editor-only grouping/binding.
    if (Object.prototype.hasOwnProperty.call(el, 'bundleId')) out.bundleId = String(el.bundleId || '');
    if (Object.prototype.hasOwnProperty.call(el, 'bindQuestionId')) out.bindQuestionId = String(el.bindQuestionId || '');
    if (Object.prototype.hasOwnProperty.call(el, 'editorOnly')) out.editorOnly = !!el.editorOnly;

    // Animation ordering (editor): used by SliAnimations for sequential playback.
    if (Object.prototype.hasOwnProperty.call(el, 'animOrder')) {
      const ao = Number(el.animOrder);
      if (Number.isFinite(ao)) out.animOrder = clamp(ao, 0, 1000000);
    }

    // Annotation popup: text hiển thị dạng popup khi bấm vào element (trình chiếu)
    if (el.annotation && typeof el.annotation === 'string' && el.annotation.trim()) {
      out.annotation = el.annotation.trim();
    }

    return out;
  }

  function isPageBackgroundMedia(el) {
    return !!(el && (el.type === 'image' || el.type === 'video' || el.type === 'embed') && el.style && el.style._pageBgMedia);
  }

  function getPageBackgroundMediaBox(design) {
    const stageW = Math.max(10, Number(design?.stage?.width) || DEFAULT_STAGE.width);
    const rawStageH = Math.max(10, Number(design?.stage?.height) || DEFAULT_STAGE.height);
    const pageH = Math.max(10, Math.min(rawStageH, DEFAULT_STAGE.height));
    return { x: 0, y: 0, w: stageW, h: pageH };
  }

  function getPageBackgroundMediaZ(design) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    let minNormalZ = Infinity;
    let maxBgZ = -Infinity;
    els.forEach((el) => {
      const z = Number(el?.z);
      const numZ = Number.isFinite(z) ? z : 0;
      if (isPageBackgroundMedia(el)) {
        if (numZ > maxBgZ) maxBgZ = numZ;
        return;
      }
      if (numZ < minNormalZ) minNormalZ = numZ;
    });
    if (Number.isFinite(minNormalZ)) {
      const aboveBg = Number.isFinite(maxBgZ) ? (maxBgZ + 0.01) : (minNormalZ - 0.01);
      return Math.min(minNormalZ - 0.01, aboveBg);
    }
    if (Number.isFinite(maxBgZ)) return maxBgZ + 0.01;
    return 0;
  }

  function applyPageBackgroundMediaDefaults(base, design, kind, opts) {
    if (!base || !design) return base;
    const wantsPageBg = !!(opts?.asPageBackground || opts?.fullSlide || opts?.asSlideBackground);
    if (!wantsPageBg || (kind !== 'image' && kind !== 'video' && kind !== 'embed')) return base;
    const box = getPageBackgroundMediaBox(design);
    base.x = box.x;
    base.y = box.y;
    base.w = box.w;
    base.h = box.h;
    base.rotate = 0;
    base.z = getPageBackgroundMediaZ(design);
    base.objectFit = 'cover';
    if (!base.style || typeof base.style !== 'object') base.style = {};
    base.style._pageBgMedia = true;
    base.style.strokeWidth = 0;
    if (kind === 'image' && !String(base.style.bg || '').trim()) base.style.bg = '#0f172a';
    if (kind === 'video' && !String(base.style.bg || '').trim()) base.style.bg = '#000000';
    if (kind === 'embed') {
      base.baseW = box.w;
      base.baseH = box.h;
      if (!String(base.style.bg || '').trim()) base.style.bg = '#ffffff';
    }
    return base;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeCssColor(c, fallback) {
    const s = String(c ?? '').trim();
    if (!s) return fallback;
    // Allow hex/rgb/rgba/hsl/hsla and named colors.
    if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
    if (/^(rgb|rgba|hsl|hsla)\(/i.test(s)) return s;
    if (/^[a-z]+$/i.test(s)) return s;
    return fallback;
  }

  function normalizeRuntimeUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    try {
      if (window.MediaUtils && typeof window.MediaUtils.normalizeRuntimeUrl === 'function') {
        return String(window.MediaUtils.normalizeRuntimeUrl(u) || u);
      }
    } catch {}
    return u;
  }

  function extractYouTubeId(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    try {
      if (window.MediaUtils && typeof window.MediaUtils.extractYouTubeId === 'function') {
        return String(window.MediaUtils.extractYouTubeId(s) || '');
      }
    } catch {}
    const m = s.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
    return m ? String(m[1] || '') : '';
  }

  function getElStyle(el, design) {
    const st = el.style || {};
    const bg = safeCssColor(st.fill, (el.type === 'shape') ? '#e2e8f0' : 'transparent');
    const borderColor = safeCssColor(st.stroke, '#334155');
    const borderW = clamp(st.strokeWidth ?? 1, 0, 20);

    const fontSize = clamp(st.fontSize ?? 60, 8, 200);
    const color = safeCssColor(st.color, '#0f172a');
    const align = (st.align === 'center' || st.align === 'right') ? st.align : 'left';

    return {
      bg,
      borderColor,
      borderW,
      fontSize,
      color,
      align,
      bold: !!st.bold,
      italic: !!st.italic,
      underline: !!st.underline
    };
  }

  function parseChartSeriesText(text) {
    const out = [];
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    lines.forEach((raw) => {
      const line = String(raw || '').trim();
      if (!line) return;
      if (line.startsWith('#')) return;

      // Allow: label,value  OR  label\tvalue  OR  label: value  OR  single-value lines
      let label = '';
      let value = 0;
      if (line.includes('\t')) {
        const parts = line.split('\t');
        label = String(parts[0] || '').trim();
        value = Number(String(parts[1] || '').trim());
      } else if (line.includes(',')) {
        const parts = line.split(',');
        label = String(parts[0] || '').trim();
        value = Number(String(parts.slice(1).join(',') || '').trim());
      } else if (line.includes(':')) {
        const parts = line.split(':');
        label = String(parts[0] || '').trim();
        value = Number(String(parts.slice(1).join(':') || '').trim());
      } else {
        label = '';
        value = Number(line);
      }

      if (!Number.isFinite(value)) value = 0;
      if (!label) label = `Mục ${out.length + 1}`;
      out.push({ label, value });
    });
    return out.slice(0, 30);
  }

  function renderChartSvg(el, style) {
    const series = Array.isArray(el.series) ? el.series : [];
    const w = 600;
    const h = 360;

    if (!series.length) return '';

    if (el.chartType === 'pie') {
      const total = series.reduce((sum, p) => sum + Math.max(0, Number(p.value) || 0), 0) || 1;
      const cx = 180;
      const cy = 180;
      const r = 140;

      let a0 = -Math.PI / 2;
      const colors = ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185', '#22d3ee'];
      const paths = [];
      series.forEach((p, i) => {
        const v = Math.max(0, Number(p.value) || 0);
        const a1 = a0 + (2 * Math.PI * (v / total));
        const x1 = cx + r * Math.cos(a0);
        const y1 = cy + r * Math.sin(a0);
        const x2 = cx + r * Math.cos(a1);
        const y2 = cy + r * Math.sin(a1);
        const large = (a1 - a0) > Math.PI ? 1 : 0;
        const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
        const fill = colors[i % colors.length];
        paths.push(`<path d="${d}" fill="${fill}" stroke="#0f172a" stroke-opacity="0.15" stroke-width="1" />`);
        a0 = a1;
      });

      const legend = series.slice(0, 8).map((p, i) => {
        const fill = colors[i % colors.length];
        return `
          <div style="display:flex; align-items:center; gap:8px; font-size:14px;">
            <span style="display:inline-block; width:10px; height:10px; border-radius:2px; background:${fill};"></span>
            <span>${escapeHtml(p.label || '')}</span>
          </div>
        `;
      }).join('');

      return `
        <div style="display:flex; gap:14px; align-items:center; height:100%; width:100%;">
          <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" style="width:70%; height:100%;">
            ${paths.join('')}
          </svg>
          <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:6px;">
            ${legend}
          </div>
        </div>
      `;
    }

    // bar
    const maxV = Math.max(1, ...series.map(p => Math.max(0, Number(p.value) || 0)));
    const pad = 28;
    const chartW = w - pad * 2;
    const chartH = h - pad * 2;
    const barW = chartW / Math.max(1, series.length);

    const colors = ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185', '#22d3ee'];

    const bars = series.map((p, i) => {
      const v = Math.max(0, Number(p.value) || 0);
      const bh = Math.round((v / maxV) * (chartH - 30));
      const x = pad + i * barW + Math.round(barW * 0.18);
      const y = pad + (chartH - 24) - bh;
      const bw = Math.max(10, Math.round(barW * 0.64));
      const fill = colors[i % colors.length];
      const label = escapeHtml(p.label || '');
      return `
        <g>
          <rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6" fill="${fill}" />
          <text x="${x + bw / 2}" y="${pad + chartH}" text-anchor="middle" font-size="14" fill="#334155">${label.slice(0, 10)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" style="width:100%; height:100%;">
        <rect x="0" y="0" width="${w}" height="${h}" fill="transparent" />
        <line x1="${pad}" y1="${pad + chartH - 24}" x2="${pad + chartW}" y2="${pad + chartH - 24}" stroke="#94a3b8" stroke-width="2" />
        ${bars}
      </svg>
    `;
  }

  SlideInfor.renderHtml = function renderHtml(design, opts) {
    const d = ensureDesign(design);
    const stageW = Number(d.stage.width) || DEFAULT_STAGE.width;
    const stageH = Number(d.stage.height) || DEFAULT_STAGE.height;

    const isEditorMode = String(opts?.mode || '') === 'editor';
    const isPresentMode = String(opts?.mode || '') === 'present';

    // Page selection (multi-page in a single SlideInfor slide)
    const pages = Array.isArray(d.pages) ? d.pages : [];
    let pageIndex = Number.isFinite(Number(opts?.pageIndex)) ? Number(opts.pageIndex) : Number(d.activePage) || 0;
    pageIndex = clamp(pageIndex, 0, Math.max(0, pages.length - 1));
    const pageEls = (pages[pageIndex] && Array.isArray(pages[pageIndex].elements)) ? pages[pageIndex].elements : [];

    const elsById = new Map();
    try {
      pageEls.forEach((e) => {
        const id = String(e?.id || '').trim();
        if (id) elsById.set(id, e);
      });
    } catch {}

    const safeTop = clamp(d.safeArea?.top ?? 0, 0, Math.floor(stageH / 2));
    const safeBottom = clamp(d.safeArea?.bottom ?? 0, 0, Math.floor(stageH / 2));

    const bg = safeCssColor(d.background?.color, '#ffffff');

    const showSafeGuides = !(opts && (opts.showSafeGuides === false || opts.hideSafeGuides === true));
    const safeGuides = (showSafeGuides && (safeTop || safeBottom)) ? `
      ${safeTop ? `<div class="sli-safe-band" style="position:absolute; left:0; top:0; width:100%; height:${safeTop}px;"></div>
                   <div class="sli-safe-line" style="position:absolute; left:0; top:${safeTop}px; width:100%;"></div>` : ''}
      ${safeBottom ? `<div class="sli-safe-band" style="position:absolute; left:0; bottom:0; width:100%; height:${safeBottom}px;"></div>
                      <div class="sli-safe-line" style="position:absolute; left:0; top:${Math.max(0, stageH - safeBottom)}px; width:100%;"></div>` : ''}
    ` : '';

    const sortedEls = pageEls.slice().sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
    const elHtmlArr = sortedEls
      .map((el) => {
        // Editor-only elements should not appear in presenter/student/teacher.
        if (!isEditorMode && el && el.editorOnly) return '';
        const st = getElStyle(el, d);
        const baseStyle = [
          `position:absolute`,
          `left:${Number(el.x) || 0}px`,
          `top:${Number(el.y) || 0}px`,
          `width:${Number(el.w) || 10}px`,
          `height:${Number(el.h) || 10}px`,
          `transform:rotate(${Number(el.rotate) || 0}deg)`,
          `transform-origin:center center`,
          `z-index:${Number(el.z) || 0}`
        ].join(';');

        if (el.type === 'text') {
          const fontFamily = String(el.style?.fontFamily || 'Arial').trim() || 'Arial';
          // Trong trình chiếu, ẩn đánh dấu đáp án đúng (hiện neutral cho tất cả option)
          const isQOption = !!el.style?._qRole && el.style._qRole === 'option';
          const isQDropzone = !!el.style?._qRole && el.style._qRole === 'dropzone';
          const editorShowCorrectTick = isEditorMode && isQOption && el.style._qCorrect;
          const legacyCorrectHighlight = isQOption && hasLegacyCorrectHighlight(el.style);
          const bgVal = legacyCorrectHighlight ? '#f1f5f9' : safeCssColor(el.style?.bg, 'transparent');
          const borderWVal = legacyCorrectHighlight ? 2 : st.borderW;
          const borderCVal = legacyCorrectHighlight ? '#94a3b8' : st.borderColor;
          const borderStyle = el.style?.strokeDash ? 'dashed' : 'solid';
          const vAlign = String(el.style?.vAlign || '').trim().toLowerCase();
          const justifyContent = vAlign === 'bottom' ? 'flex-end' : (vAlign === 'center' ? 'center' : 'flex-start');
          const textStyle = [
            baseStyle,
            'overflow:hidden',
            `padding:${editorShowCorrectTick ? '10px 44px 10px 12px' : '10px 12px'}`,
            `font-family:${fontFamily}, sans-serif`,
            `font-size:${st.fontSize}px`,
            `color:${st.color}`,
            `text-align:${st.align}`,
            `font-weight:${st.bold ? 800 : 500}`,
            `font-style:${st.italic ? 'italic' : 'normal'}`,
            `text-decoration:${st.underline ? 'underline' : 'none'}`,
            `background:${bgVal}`,
            `border:${borderWVal}px ${borderStyle} ${borderCVal}`,
            'border-radius:10px',
            'line-height:1.45',
            'white-space:normal',
            'word-break:break-word',
            'overflow-wrap:anywhere'
          ].join(';');
          const textLayoutStyle = vAlign
            ? textStyle + `;display:flex;flex-direction:column;justify-content:${justifyContent}`
            : textStyle;
          // Thêm data attributes cho question bundle elements
          const qAttrs = [];
          if (el.style?._qRole) {
            qAttrs.push(`data-qrole="${escapeHtml(el.style._qRole)}"`);
            if (el.bundleId) qAttrs.push(`data-bundleid="${escapeHtml(el.bundleId)}"`);
            if (el.style._qType) qAttrs.push(`data-qtype="${escapeHtml(el.style._qType)}"`);
            if (el.style._qIdx != null) qAttrs.push(`data-qidx="${Number(el.style._qIdx)}"`);
            if (el.style._qLabel) qAttrs.push(`data-qlabel="${escapeHtml(el.style._qLabel)}"`);
            if (el.style._qCorrect != null) qAttrs.push(`data-qcorrect="${el.style._qCorrect ? '1' : '0'}"`);
          }
          const qAttrStr = qAttrs.length ? ' ' + qAttrs.join(' ') : '';
          const elClass = 'sli-el sli-text'
            + (isQOption ? (isEditorMode ? ' sli-q-opt-editor' : ' sli-q-opt') : '')
            + (isQDropzone && !isEditorMode ? ' sli-q-drop' : '');
          const correctBadgeHtml = editorShowCorrectTick
            ? '<span class="sli-editor-correct-badge" aria-hidden="true">✓</span>'
            : '';
          return `<div class="${elClass}" data-el="${escapeHtml(el.id)}"${qAttrStr} style="${textLayoutStyle}">${correctBadgeHtml}${String(el.html ?? '')}</div>`;
        }

        if (el.type === 'note') {
          const label = String(el.label ?? 'Chú thích');
          // Không dùng disabled/pointer-events:none trong editor mode để cho phép kéo thả
          const boxStyle = [
            baseStyle,
            'padding:0',
            'border:0',
            'background:transparent',
            'overflow:visible'
          ].join(';');
          // Trong editor mode, thêm class để css xử lý cursor
          const editorClass = isEditorMode ? 'sli-note-editor' : '';
          return `
            <div class="sli-el sli-note ${editorClass}" data-el="${escapeHtml(el.id)}" style="${boxStyle}">
              <button type="button" class="sli-note-btn">
                <span class="sli-note-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10"/><path d="M7 11h10"/><path d="M7 15h6"/><path d="M5 3h14a2 2 0 0 1 2 2v12l-4 4H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>
                </span>
                <span class="sli-note-label">${escapeHtml(label)}</span>
              </button>
            </div>
          `;
        }

        if (el.type === 'question') {
          const q = (el.q && typeof el.q === 'object') ? el.q : { type: String(el.questionType || 'choice') };
          const qType = String(q.type || '').trim() || 'choice';
          const QT = window.QuestionTypeModules;

          let inner = '';
          if (QT && typeof QT.renderStaticHtml === 'function') {
            try {
              inner = String(QT.renderStaticHtml(q, { slideNumber: opts?.slideNumber }) || '');
            } catch {
              inner = '';
            }
          }

          if (!inner) {
            inner = `<div style="height:100%; display:flex; align-items:center; justify-content:center; color:#64748b; font-weight:900;">(Câu hỏi: ${escapeHtml(qType)})</div>`;
          }

          // Dedicated True/False layout.
          // - Editor: clickable to set correct answer (no popup).
          // - Presentation: shows the same layout, but is non-interactive and does not reveal the correct answer.
          const isTfLayout = qType === 'boolean' && !!el.tfLayout;
          if (isTfLayout) {
            // Prefer the shared module renderer when available.
            try {
              if (window.TrueFalseForm && typeof window.TrueFalseForm.renderStaticInner === 'function') {
                inner = String(window.TrueFalseForm.renderStaticInner(q, { isEditorMode, slideNumber: opts?.slideNumber }) || '');
              }
            } catch {}

            if (!inner) {
              const prompt = String(q.text || '').trim();
              const isTrueCorrect = isEditorMode && (q.answer === true || String(q.answer) === 'true');
              const isFalseCorrect = isEditorMode && (q.answer === false || String(q.answer) === 'false');
              const borderTrue = isTrueCorrect ? 3 : 2;
              const borderFalse = isFalseCorrect ? 3 : 2;
              const borderAlphaTrue = isTrueCorrect ? 0.55 : 0.18;
              const borderAlphaFalse = isFalseCorrect ? 0.55 : 0.18;
              inner = `
                <div class="sli-tf-wrap" style="width:100%; height:100%; display:flex; flex-direction:column; gap:10px; box-sizing:border-box;">
                  ${prompt ? `<div class="sli-tf-prompt" style="white-space:pre-wrap; line-height:1.55; font-weight:900; color:#0f172a; padding:12px 18px 0 18px; box-sizing:border-box;">${escapeHtml(prompt)}</div>` : ''}
                  <div class="sli-tf-layout" style="pointer-events:auto; width:100%; flex:1 1 auto; display:flex; align-items:center; justify-content:center; gap:14px; padding:8px 18px; box-sizing:border-box;">
                    <div class="sli-tf-opt" data-val="true" data-picked="${isTrueCorrect ? '1' : '0'}" style="min-width:180px; height:64px; border-radius:16px; border:${borderTrue}px solid rgba(15,23,42,${borderAlphaTrue}); background:rgba(255,255,255,0.70); display:flex; align-items:center; justify-content:center; font-weight:1000; font-size:24px; cursor:pointer; user-select:none;">
                      ✅ Đúng
                    </div>
                    <div class="sli-tf-opt" data-val="false" data-picked="${isFalseCorrect ? '1' : '0'}" style="min-width:180px; height:64px; border:${borderFalse}px solid rgba(15,23,42,${borderAlphaFalse}); background:rgba(255,255,255,0.70); display:flex; align-items:center; justify-content:center; font-weight:1000; font-size:24px; cursor:pointer; user-select:none;">
                      ❌ Sai
                    </div>
                  </div>
                </div>
              `;
            }
          } else if (isEditorMode) {
            // Editor UX: the static preview may contain inputs/buttons. Disable pointer events
            // so clicks always select/move the element instead of interacting with the preview.
            inner = `<div class="sli-qpreview" style="pointer-events:none; height:100%;">${inner}</div>`;
          }

          const boxStyle = (() => {
            const isTfLayout = qType === 'boolean' && !!el.tfLayout;
            if (isTfLayout) {
              return [
                baseStyle,
                'border:0px solid transparent',
                'border-radius:14px',
                // Avoid cropping the big TF buttons across all modes.
                'overflow:visible',
                `background:${safeCssColor(el.style?.bg, 'transparent')}`,
                'padding:0'
              ].join(';');
            }
            return [
              baseStyle,
              `border:${st.borderW}px solid ${st.borderColor}`,
              'border-radius:14px',
              'overflow:hidden',
              `background:${safeCssColor(el.style?.bg, '#ffffff')}`,
              'padding:12px'
            ].join(';');
          })();

          return `<div class="sli-el sli-question" data-el="${escapeHtml(el.id)}" data-qtype="${escapeHtml(qType)}" style="${boxStyle}">${inner}</div>`;
        }

        if (el.type === 'image') {
          const url = normalizeRuntimeUrl(el.url);
          const fit = (el.objectFit === 'cover') ? 'cover' : 'contain';
          const isPageBg = isPageBackgroundMedia(el);
          const imgStyle = [
            baseStyle,
            `border:${isPageBg ? 0 : st.borderW}px solid ${isPageBg ? 'transparent' : st.borderColor}`,
            `border-radius:${isPageBg ? 0 : 12}px`,
            `background:${safeCssColor(el.style?.bg, '#f1f5f9')}`,
            'overflow:hidden'
          ].join(';');
          const fxKey = String(el.style?._imgEffect || 'none').trim().toLowerCase();
          const fxStrength = clamp(Number(el.style?._imgFxStrength), 0, 2);
          const strength = Number.isFinite(fxStrength) ? fxStrength : 1;
          let imgFilter = 'none';
          if (fxKey === 'bright') {
            imgFilter = `brightness(${(1 + (0.35 * strength)).toFixed(3)})`;
          } else if (fxKey === 'contrast') {
            imgFilter = `contrast(${(1 + (0.5 * strength)).toFixed(3)}) saturate(${(1 + (0.2 * strength)).toFixed(3)})`;
          } else if (fxKey === 'grayscale') {
            imgFilter = `grayscale(${Math.min(1, 0.45 + (0.55 * strength)).toFixed(3)})`;
          } else if (fxKey === 'sepia') {
            imgFilter = `sepia(${Math.min(1, 0.45 + (0.55 * strength)).toFixed(3)}) saturate(${(1 + (0.25 * strength)).toFixed(3)})`;
          }
          const inner = url
            ? `<img src="${escapeHtml(url)}" alt="" draggable="false" style="width:100%; height:100%; object-fit:${fit}; display:block; filter:${imgFilter};" onerror="this.style.display='none';" />`
            : `<div style="height:100%; display:flex; align-items:center; justify-content:center; color:#64748b; font-weight:800;">(Chưa có ảnh)</div>`;
          const qImgAttrs = [];
          if (el.style?._qRole) {
            qImgAttrs.push(`data-qrole="${escapeHtml(el.style._qRole)}"`);
            if (el.bundleId) qImgAttrs.push(`data-bundleid="${escapeHtml(el.bundleId)}"`);
          }
          const qImgAttrStr = qImgAttrs.length ? ' ' + qImgAttrs.join(' ') : '';
          return `<div class="sli-el sli-image" data-el="${escapeHtml(el.id)}"${qImgAttrStr} style="${imgStyle}">${inner}</div>`;
        }

        if (el.type === 'video') {
          const url = normalizeRuntimeUrl(el.url);
          const embedHtml = String(el.embedHtml || '').trim();
          const fit = (el.objectFit === 'cover') ? 'cover' : 'contain';
          const isPageBg = isPageBackgroundMedia(el);
          const boxStyle = [
            baseStyle,
            `border:${isPageBg ? 0 : st.borderW}px solid ${isPageBg ? 'transparent' : st.borderColor}`,
            `border-radius:${isPageBg ? 0 : 12}px`,
            'overflow:hidden',
            `background:${safeCssColor(el.style?.bg, '#0b1220')}`
          ].join(';');
          const ytId = url ? extractYouTubeId(url) : '';
          let inner = '';
          if (url) {
            inner = ytId
              ? `<iframe src="https://www.youtube.com/embed/${escapeHtml(ytId)}" style="width:100%; height:100%; border:0; display:block;" allowfullscreen></iframe>`
              : `<video src="${escapeHtml(url)}" controls style="width:100%; height:100%; display:block; object-fit:${fit}; background:transparent;"></video>`;
          } else if (embedHtml) {
            // Sử dụng embedHtml nếu có (YouTube embed hoặc video embed khác)
            inner = embedHtml;
          } else {
            inner = `<div style="height:100%; display:flex; align-items:center; justify-content:center; color:#94a3b8; font-weight:800;">(Chưa có video)</div>`;
          }
          return `<div class="sli-el sli-video" data-el="${escapeHtml(el.id)}" style="${boxStyle}">${inner}</div>`;
        }

        if (el.type === 'embed') {
          const src = String(el.src || '').trim();
          const rawHtml = String(el.html || '').trim();
          const curW = Number(el.w) || 800;
          const curH = Number(el.h) || 500;
          const baseW = Number(el.baseW) || curW;
          const baseH = Number(el.baseH) || curH;
          const scaleX = curW / baseW;
          const scaleY = curH / baseH;
          const scale = Math.min(scaleX, scaleY);
          const boxStyle = [
            baseStyle,
            `border:${st.borderW}px solid ${st.borderColor}`,
            'border-radius:8px',
            'overflow:hidden',
            `background:${safeCssColor(el.style?.bg, '#f8fafc')}`
          ].join(';');
          let inner = '';
          const iframeWrapStyle = `position:absolute; left:0; top:0; width:${baseW}px; height:${baseH}px; transform:scale(${scale.toFixed(4)}); transform-origin:0 0;`;
          if (el.officeFile && src) {
            const fileUrl = normalizeRuntimeUrl(src);
            const fName = escapeHtml(el.fileName || src.split('/').pop() || 'File');
            const ext = String(fName.split('.').pop() || '').toLowerCase();
            if (ext === 'pdf') {
              // PDF - render inline trong iframe
              inner = `<div class="sli-embed-scale-wrap" data-basew="${baseW}" data-baseh="${baseH}" style="${iframeWrapStyle}"><iframe src="${escapeHtml(fileUrl)}" style="width:100%; height:100%; border:0; display:block;" loading="lazy"></iframe></div>`;
            } else {
              // Office file - hiển thị siêu liên kết
              const iconMap = { doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', ppt: '📙', pptx: '📙' };
              const labelMap = { doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', ppt: 'PowerPoint', pptx: 'PowerPoint' };
              const icon = iconMap[ext] || '📄';
              const label = labelMap[ext] || 'Office';
              inner = `<div style="height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px;">
                  <span style="font-size:48px;">${icon}</span>
                  <a href="${escapeHtml(fileUrl)}" target="_blank" rel="noopener" style="font-size:15px; font-weight:700; color:#2563eb; text-decoration:underline; max-width:90%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; cursor:pointer;">${fName}</a>
                  <span style="font-size:12px; color:#6b7280;">${label} — Nhấn để mở</span>
                </div>`;
            }
          } else if (rawHtml) {
            // Full HTML content - use data-sli-html attribute and set srcdoc via JS later
            // This avoids escaping issues with complex HTML
            const htmlB64 = btoa(unescape(encodeURIComponent(rawHtml)));
            inner = `<div class="sli-embed-scale-wrap" data-basew="${baseW}" data-baseh="${baseH}" style="${iframeWrapStyle}"><iframe data-sli-html="${htmlB64}" style="width:100%; height:100%; border:0; display:block;" allowfullscreen loading="lazy"></iframe></div>`;
          } else if (src) {
            // Local file or external URL
            let iframeSrc = normalizeRuntimeUrl(src);
            // Proxy external URLs to bypass X-Frame-Options blocking
            if (/^https?:\/\//i.test(src) && !/youtube\.com\/embed\//i.test(src) && !/player\.vimeo\.com\//i.test(src) && !/docs\.google\.com\//i.test(src)) {
              iframeSrc = '/api/embed-proxy?url=' + encodeURIComponent(src);
            }
            inner = `<div class="sli-embed-scale-wrap" data-basew="${baseW}" data-baseh="${baseH}" style="${iframeWrapStyle}"><iframe src="${escapeHtml(iframeSrc)}" style="width:100%; height:100%; border:0; display:block;" allowfullscreen loading="lazy"></iframe></div>`;
          } else {
            inner = `<div style="height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#64748b; font-weight:700; gap:8px;">
                <span style="font-size:32px;">🌐</span>
                <span>(Chưa có URL hoặc HTML)</span>
              </div>`;
          }
          return `<div class="sli-el sli-embed" data-el="${escapeHtml(el.id)}" style="${boxStyle}">${inner}</div>`;
        }

        if (el.type === 'audio') {
          const url = normalizeRuntimeUrl(el.url);
          const boxStyle = [
            baseStyle,
            `border:${st.borderW}px solid ${st.borderColor}`,
            'border-radius:12px',
            'overflow:hidden',
            `background:${safeCssColor(el.style?.bg, '#ffffff')}`,
            'padding:10px'
          ].join(';');

          const auto = !!el.autoplay;
          const loop = !!el.loop;
          const vol = Number.isFinite(Number(el.volume)) ? clamp(Number(el.volume), 0, 1) : 1;

          const inner = url
            ? `<div style="display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="font-weight:1000; color:#0f172a;">🎵 Âm thanh</div>
                  <div style="flex:1;"></div>
                  <div style="font-size:12px; color:#64748b; font-weight:900;">${auto ? 'Tự phát' : ''}${auto && loop ? ' • ' : ''}${loop ? 'Lặp' : ''}</div>
                </div>
                <audio
                  src="${escapeHtml(url)}"
                  controls
                  preload="metadata"
                  ${loop ? 'loop' : ''}
                  data-sli-audio="1"
                  data-sli-autoplay="${auto ? '1' : '0'}"
                  data-sli-volume="${String(vol)}"
                  style="width:100%; display:block;"
                ></audio>
              </div>`
            : `<div style="height:100%; min-height:64px; display:flex; align-items:center; justify-content:center; color:#64748b; font-weight:900;">(Chưa có âm thanh)</div>`;
          return `<div class="sli-el sli-audio" data-el="${escapeHtml(el.id)}" style="${boxStyle}">${inner}</div>`;
        }

        if (el.type === 'shape') {
          const shape = (el.shape === 'ellipse') ? '50%' : '14px';
          const shapeStyle = [
            baseStyle,
            `background:${st.bg}`,
            `border:${st.borderW}px solid ${st.borderColor}`,
            `border-radius:${shape}`
          ].join(';');
          return `<div class="sli-el sli-shape" data-el="${escapeHtml(el.id)}" style="${shapeStyle}"></div>`;
        }

        if (el.type === 'math') {
          // Render công thức toán học với KaTeX hoặc MathJax
          const latex = String(el.latex || '').trim();
          const fontSize = Number(el.fontSize) || 24;
          // Ẩn border khi present mode
          const borderStyle = isPresentMode ? 'border:none' : `border:${st.borderW}px solid ${st.borderColor}`;
          const boxStyle = [
            baseStyle,
            borderStyle,
            'border-radius:8px',
            'overflow:hidden',
            isPresentMode ? 'background:transparent' : `background:${safeCssColor(el.style?.bg, '#ffffff')}`,
            'display:flex',
            'align-items:center',
            'justify-content:center',
            `font-size:${fontSize}px`,
            'padding:8px'
          ].join(';');
          const inner = latex
            ? `<span class="sli-math-content" data-latex="${escapeHtml(latex)}">${escapeHtml(latex)}</span>`
            : `<div style="color:#64748b; font-weight:800;">(Công thức)</div>`;
          return `<div class="sli-el sli-math" data-el="${escapeHtml(el.id)}" style="${boxStyle}">${inner}</div>`;
        }

        if (el.type === 'geometry') {
          // Render hình học - hiển thị ảnh nếu có URL
          const url = normalizeRuntimeUrl(el.url);
          // Ẩn border khi present mode
          const borderStyle = isPresentMode ? 'border:none' : `border:${st.borderW}px solid ${st.borderColor}`;
          const boxStyle = [
            baseStyle,
            borderStyle,
            'border-radius:8px',
            'overflow:hidden',
            isPresentMode ? 'background:transparent' : `background:${safeCssColor(el.style?.bg, '#ffffff')}`
          ].join(';');
          const inner = url
            ? `<img src="${escapeHtml(url)}" alt="Hình học" style="width:100%; height:100%; object-fit:contain; display:block;" onerror="this.style.display='none';" />`
            : `<div style="height:100%; display:flex; align-items:center; justify-content:center; color:#64748b; font-weight:800;">(Hình học)</div>`;
          return `<div class="sli-el sli-geometry" data-el="${escapeHtml(el.id)}" style="${boxStyle}">${inner}</div>`;
        }

        if (el.type === 'mindmap') {
          const boxStyle = [
            baseStyle,
            `border:${st.borderW}px solid ${st.borderColor}`,
            'border-radius:12px',
            'overflow:hidden',
            `background:${safeCssColor(el.style?.bg, '#ffffff')}`
          ].join(';');
          const src = '/modules/mindmap/mindmap-presenter.html';
          return `
            <div class="sli-el sli-mindmap" data-el="${escapeHtml(el.id)}" style="${boxStyle}">
              <iframe class="sli-mindmap-frame" src="${escapeHtml(src)}" title="Mindmap" loading="lazy"></iframe>
            </div>
          `;
        }

        if (el.type === 'branch') {
          try {
            if (window.SliBranchEditor && typeof window.SliBranchEditor.renderHtml === 'function') {
              return window.SliBranchEditor.renderHtml(el, elsById, isEditorMode);
            }
          } catch {}
          const abs = branchAbsPoints(el, elsById);
          const box = branchBoxFromPoints(abs, el.w0, el.w1);
          const bx = Number(box.x) || 0;
          const by = Number(box.y) || 0;
          const bw = Math.max(10, Number(box.w) || 10);
          const bh = Math.max(10, Number(box.h) || 10);

          const p0 = { x: abs.p0.x - bx, y: abs.p0.y - by };
          const p1 = { x: abs.p1.x - bx, y: abs.p1.y - by };
          const c0 = { x: abs.c0.x - bx, y: abs.c0.y - by };
          const c1 = { x: abs.c1.x - bx, y: abs.c1.y - by };
          const outline = branchOutlinePath(p0, c0, c1, p1, el.w0, el.w1);
          const fill = safeCssColor(el.color, '#334155');

          const center = `M ${p0.x} ${p0.y} C ${c0.x} ${c0.y} ${c1.x} ${c1.y} ${p1.x} ${p1.y}`;
          const centerId = `sli-branch-center-${String(el.id || '').replace(/[^a-zA-Z0-9_-]+/g, '_')}`;

          const text = String(el.text || '');

          const branchStyle = [
            `position:absolute`,
            `left:${bx}px`,
            `top:${by}px`,
            `width:${bw}px`,
            `height:${bh}px`,
            `transform:rotate(0deg)`,
            `transform-origin:center center`,
            `z-index:${Number(el.z) || 0}`
          ].join(';');

          const showText = isEditorMode || String(text || '').trim();

          // Map legacy textDx/textDy offsets onto SVG textPath controls.
          // - textDx: approximate along-path shift as a percentage of the local box width
          // - textDy: perpendicular-ish shift via dy
          const dxPx = Number(el.textDx) || 0;
          const dyPx = Number(el.textDy) || 0;
          const startOffset = clamp(50 + ((bw > 0) ? (dxPx / bw) * 100 : 0), 0, 100);
          const textSvg = showText
            ? `
              <path class="sli-branch-center" id="${escapeHtml(centerId)}" d="${escapeHtml(center)}" fill="none" stroke="none" />
              <path class="sli-branch-textbox-border" d="${escapeHtml(center)}" fill="none" />
              <path class="sli-branch-textbox-bg" d="${escapeHtml(center)}" fill="none" />
              <text class="sli-branch-text-svg" data-sli-ui="1" ${isEditorMode ? 'contenteditable="true"' : ''}>
                <textPath class="sli-branch-textpath" href="#${escapeHtml(centerId)}" startOffset="${startOffset.toFixed(3)}%" ${dyPx ? `dy="${Math.round(dyPx)}"` : ''}>${escapeHtml(text || '')}</textPath>
              </text>
            `
            : '';

          return `<div class="sli-el sli-branch" data-el="${escapeHtml(el.id)}" style="${branchStyle}">
              <svg class="sli-branch-svg" viewBox="0 0 ${bw} ${bh}" preserveAspectRatio="none" style="position:absolute; inset:0; width:100%; height:100%;">
                <path class="sli-branch-path" d="${escapeHtml(outline)}" fill="${escapeHtml(fill)}" opacity="0.98" />
                ${textSvg}
              </svg>
            </div>`;
        }

        if (el.type === 'table') {
          const rows = clamp(el.rows ?? 3, 1, 20);
          const cols = clamp(el.cols ?? 3, 1, 12);
          const cells = Array.isArray(el.cells) ? el.cells : [];
          const colWidths = normalizeTableColWidths(cols, el.colWidths);
          const rowHeightsPx = normalizeTableRowHeights(rows, el.rowHeightsPx);

          const tableStyle = [
            baseStyle,
            `border:${st.borderW}px solid ${st.borderColor}`,
            'border-radius:12px',
            'overflow:hidden',
            `background:${safeCssColor(el.style?.bg, '#ffffff')}`
          ].join(';');

          const grid = [];
          for (let r = 0; r < rows; r++) {
            const row = Array.isArray(cells[r]) ? cells[r] : [];
            for (let c = 0; c < cols; c++) {
              const v = (row[c] !== undefined && row[c] !== null) ? String(row[c]) : '';
              const cellStyle = `border-right:1px solid rgba(15,23,42,0.12); border-bottom:1px solid rgba(15,23,42,0.12); padding:10px; font-size:${Math.max(14, Math.min(28, st.fontSize))}px; color:${st.color};`;
              if (isEditorMode) {
                grid.push(`<div class="sli-table-cell" contenteditable="true" spellcheck="false" data-r="${r}" data-c="${c}" style="${cellStyle} outline:none; white-space:pre-wrap; word-break:break-word; overflow-wrap:anywhere;">${escapeHtml(v)}</div>`);
              } else {
                grid.push(`<div style="${cellStyle} white-space:pre-wrap; word-break:break-word; overflow-wrap:anywhere;">${escapeHtml(v)}</div>`);
              }
            }
          }

          const colsCss = colWidths.map((w) => `${(Number(w) * 100).toFixed(6)}%`).join(' ');
          const rowsCss = rowHeightsPx.map((px) => `${Math.round(Number(px) || 0)}px`).join(' ');
          const gridStyle = `display:grid; grid-template-columns:${colsCss}; grid-template-rows:${rowsCss}; grid-auto-rows:minmax(28px, auto); width:100%; align-content:start;`;

          const resizers = isEditorMode
            ? `<div class="sli-table-resizers" contenteditable="false" data-sli-ui="1" style="position:absolute; inset:0; z-index:4; pointer-events:none;">
                ${cols > 1 ? colWidths.slice(0, cols - 1).map((_, i) => {
                  const pos = colWidths.slice(0, i + 1).reduce((s, x) => s + (Number(x) || 0), 0) * (Number(el.w) || 10);
                  return `<div class="sli-table-col-resize" data-col="${i}" contenteditable="false" data-sli-ui="1" style="position:absolute; top:0; bottom:0; left:${pos}px; width:12px; transform:translateX(-6px); cursor:col-resize; pointer-events:auto;"></div>`;
                }).join('') : ''}
                ${rows > 1 ? rowHeightsPx.slice(0, rows - 1).map((_, i) => {
                  const y = rowHeightsPx.slice(0, i + 1).reduce((s, x) => s + (Number(x) || 0), 0);
                  return `<div class="sli-table-row-resize" data-row="${i}" contenteditable="false" data-sli-ui="1" style="position:absolute; left:0; right:0; top:${y}px; height:12px; transform:translateY(-6px); cursor:row-resize; pointer-events:auto;"></div>`;
                }).join('') : ''}
              </div>`
            : '';

          // Ensure the outer box height matches stored row heights.
          const fixedStyle = `${tableStyle}; position:absolute; height:${Math.round(rowHeightsPx.reduce((s, x) => s + (Number(x) || 0), 0))}px;`;
          return `<div class="sli-el sli-table" data-el="${escapeHtml(el.id)}" style="${fixedStyle}"><div class="sli-table-grid" style="${gridStyle}">${grid.join('')}</div>${resizers}</div>`;
        }

        if (el.type === 'chart') {
          const boxStyle = [
            baseStyle,
            `border:${st.borderW}px solid ${st.borderColor}`,
            'border-radius:12px',
            'overflow:hidden',
            `background:${safeCssColor(el.style?.bg, '#ffffff')}`
          ].join(';');
          return `<div class="sli-el sli-chart" data-el="${escapeHtml(el.id)}" style="${boxStyle}">${renderChartSvg(el, st)}</div>`;
        }

        // Collapsible section element
        if (el.type === 'section') {
          if (window.SlideLayoutSections && typeof window.SlideLayoutSections.renderSectionHtml === 'function') {
            return window.SlideLayoutSections.renderSectionHtml(el, isEditorMode);
          }
          // Render section giống mẫu - tiêu đề lớn + nội dung
          const collapsed = !!el.collapsed;
          const title = escapeHtml(String(el.title || 'Nhấp để chỉnh sửa văn bản'));
          const contentHtml = String(el.contentHtml || '<p>Nhấp để chỉnh sửa văn bản</p>');
          const editableAttr = isEditorMode ? 'contenteditable="true" spellcheck="false"' : '';
          const sectionStyle = [
            `position:absolute`,
            `left:${Number(el.x) || 0}px`,
            `top:${Number(el.y) || 0}px`,
            `width:${Number(el.w) || 800}px`,
            `height:${Number(el.h) || 200}px`,
            `z-index:${Number(el.z) || 0}`,
            `background:#ffffff`,
            `border:2px solid #3b82f6`,
            `border-radius:8px`,
            `overflow:hidden`,
            `box-sizing:border-box`
          ].join(';');
          const headerStyle = `display:flex; align-items:center; justify-content:space-between; padding:12px 16px; border-bottom:1px solid #e5e7eb;`;
          const titleStyle = `font-weight:700; font-size:80px; color:#1e40af; flex:1; outline:none;`;
          const toggleBtnStyle = `width:32px; height:32px; display:flex; align-items:center; justify-content:center; cursor:pointer; border-radius:4px; background:#f1f5f9;`;
          const toggleStyle = `font-size:18px; color:#64748b; transition:transform 0.3s; ${collapsed ? 'transform:rotate(180deg);' : ''}`;
          const bodyStyle = collapsed ? 'max-height:0; overflow:hidden; opacity:0; padding:0 16px;' : 'padding:12px 16px; font-size:60px; line-height:1.6; color:#374151;';
          const contentStyle = `outline:none; min-height:40px;`;
          return `
            <div class="sli-el sli-section" data-el="${escapeHtml(el.id)}" data-section-collapsed="${collapsed ? '1' : '0'}" style="${sectionStyle}">
              <div class="sli-section-header" style="${headerStyle}">
                <span class="sli-section-title" ${editableAttr} style="${titleStyle}">${title}</span>
                <div class="sli-section-toggle-btn" data-sli-section-toggle="1" style="${toggleBtnStyle}">
                  <span class="sli-section-toggle" style="${toggleStyle}">^</span>
                </div>
              </div>
              <div class="sli-section-body" style="${bodyStyle}">
                <div class="sli-section-content" ${editableAttr} style="${contentStyle}">${contentHtml}</div>
              </div>
            </div>
          `;
        }

        return '';
      });

    // Thêm annotation badge nếu element có annotation
    const els = elHtmlArr.map((html, idx) => {
        if (!html) return html;
        const el = sortedEls[idx];
        if (!el || !el.annotation) return html;
        const badge = `<span class="sli-annotation-badge" data-annotation-el="${escapeHtml(el.id)}" title="${escapeHtml(el.annotation.substring(0, 50))}">💬</span>`;
        // Chèn badge trước thẻ đóng cuối cùng
        const lastClose = html.lastIndexOf('</div>');
        if (lastClose >= 0) {
          return html.substring(0, lastClose) + badge + html.substring(lastClose);
        }
        return html + badge;
      })
      .join('');

    // Wrapper includes an auto-fit host. Consumer should call SlideInfor.mountAutoFit(host).
    // Luôn cho phép cuộn dọc khi nội dung vượt quá viewport
    return `
      <div class="sli-fit" style="position:relative; width:100%; overflow-x:hidden; overflow-y:auto;">
        <div class="sli-stage" data-sli-stage="1" data-w="${stageW}" data-h="${stageH}" style="width:${stageW}px; height:${stageH}px; position:absolute; left:0; top:0; background:${bg}; transition: height 0.2s ease-out;">
          ${safeGuides}
          ${els}
        </div>
      </div>
    `;
  };

  SlideInfor.mountAutoFit = function mountAutoFit(hostEl) {
    if (!hostEl || hostEl.nodeType !== 1) return;

    if (hostEl.__sli_disableAutoFit) {
      const stageEl = hostEl.querySelector('.sli-stage');
      const fitEl = hostEl.querySelector('.sli-fit');
      if (stageEl) {
        stageEl.style.transformOrigin = 'top left';
        stageEl.style.transform = 'translate(0px, 0px) scale(1)';
      }
      if (fitEl && stageEl) {
        const h = Number(stageEl.getAttribute('data-h')) || stageEl.offsetHeight || 0;
        if (h > 0) fitEl.style.height = h + 'px';
        fitEl.style.position = 'relative';
      }
      return;
    }

    // Ensure absolute children (sli-fit) are contained within the host.
    try {
      const pos = window.getComputedStyle(hostEl).position;
      if (!pos || pos === 'static') hostEl.style.position = 'relative';
    } catch {}

    const stage = hostEl.querySelector('.sli-stage');
    if (!stage) return;

    const fitEl = hostEl.querySelector('.sli-fit');

    // If this host was previously auto-fitted, detach old observers to avoid
    // stale callbacks writing transforms to removed stages.
    try {
      if (hostEl.__sli_ro && typeof hostEl.__sli_ro.disconnect === 'function') {
        hostEl.__sli_ro.disconnect();
      }
    } catch {}

    let __retryFrames = 0;
    const fit = () => {
      const w = Number(stage.getAttribute('data-w')) || DEFAULT_STAGE.width;
      const h = Number(stage.getAttribute('data-h')) || DEFAULT_STAGE.height;
      const availW = hostEl.clientWidth;
      const availH = hostEl.clientHeight;

      // When the host is in a hidden/collapsed layout (or not yet measured),
      // clientWidth/Height can be 0, which makes the stage appear "blank" due
      // to overflow clipping. Keep retrying briefly until layout is ready.
      if (!availW || !availH) {
        stage.style.transformOrigin = 'top left';
        stage.style.transform = 'translate(0px, 0px) scale(1)';
        if (__retryFrames < 30) {
          __retryFrames++;
          requestAnimationFrame(fit);
        }
        return;
      }

      // Scale contain theo cả chiều rộng + cao để lấp đầy tối đa vùng chứa
      // và giữ nhất quán giữa editor và trình chiếu.
      const mul = clamp(hostEl.__sli_fitScale ?? 1, 0.25, 4.0);

      const baseScale = Math.min(availW / w, availH / h);
      const s = Math.max(0.01, baseScale * mul);
      const scaledW = w * s;
      const scaledH = h * s;
      let tx = (availW - scaledW) / 2;
      let ty = 0; // Luôn bắt đầu từ top

      // Cập nhật chiều cao sli-fit để scroll hoạt động khi nội dung vượt quá
      if (fitEl) {
        fitEl.style.height = `${scaledH}px`;
        fitEl.style.position = 'relative';
      }

      // Optional pan offsets (used for cursor-anchored zoom)
      // These are in host pixels (same space as tx/ty before scale is applied).
      try {
        const panX = Number(hostEl.__sli_fitPanX) || 0;
        const panY = Number(hostEl.__sli_fitPanY) || 0;
        tx += panX;
        ty += panY;
      } catch {}

      // Avoid visible "letterbox" seams from integer rounding:
      // - keep sub-pixel translation
      // - snap very small offsets to 0
      if (Math.abs(tx) < 0.5) tx = 0;
      if (Math.abs(ty) < 0.5) ty = 0;

      stage.style.transformOrigin = 'top left';
      stage.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    };

    // ResizeObserver (best)
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => fit());
      ro.observe(hostEl);
      // store reference so it won't GC
      hostEl.__sli_ro = ro;
    }

    requestAnimationFrame(fit);
    setTimeout(fit, 0);
  };

  // -------- Editor --------

  function ensureStylesInjected() {
    if (document.getElementById('slide-infor-styles-v1')) return;
    const style = document.createElement('style');
    style.id = 'slide-infor-styles-v1';
    style.textContent = `
      /* === SlideInfor Editor - Full Height === */
      .sli-infor-host-group{flex:1; display:flex; flex-direction:column; min-height:400px;}
      #slideInforEditorHost{flex:1; display:flex; flex-direction:column; min-height:0;}
      .sli-ppt-root{display:flex; flex-direction:column; flex:1; min-height:0; background:#e8e8e8; font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,sans-serif; color:#333;}
      
      /* Toolbar - compact */
      .sli-ppt-top{flex-shrink:0; background:#fafafa; border-bottom:1px solid #ddd;}
      .sli-ribbon{display:flex; flex-wrap:wrap; gap:4px; padding:4px 8px; background:#fafafa; align-items:flex-start;}
      .sli-ribbon-row{display:flex; flex-wrap:wrap; gap:4px; align-items:flex-start;}
      .sli-ribbon-group{display:flex; flex-wrap:wrap; gap:2px; align-items:flex-start; padding-right:8px; margin-right:4px; border-right:1px solid #e0e0e0;}
      .sli-ribbon-group:last-child{border-right:none; padding-right:0; margin-right:0;}
      
      .sli-toolbtn{border:1px solid #ddd; background:#fff; border-radius:4px; padding:4px 6px; cursor:pointer; font-weight:500; font-size:11px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-width:40px; transition:all 0.1s; color:#444;}
      .sli-toolbtn:hover{background:#e8f0fe; border-color:#b8d4f8; color:#1a73e8;}
      .sli-toolbtn.is-active{background:#e8f0fe; border-color:#93c5fd; color:#1d4ed8; box-shadow:inset 0 0 0 1px rgba(59,130,246,0.12);}
      .sli-toolbtn.is-danger{background:#fff5f5 !important; color:#c53030 !important; border-color:#feb2b2 !important;}
      .sli-toolbtn.is-disabled{opacity:0.4; cursor:not-allowed;}
      .sli-ic{width:18px; height:18px; display:block;}
      .sli-toollabel{font-size:9px; color:#555; text-align:center; white-space:nowrap;}
      
      .sli-toolctrl{display:flex; align-items:center; gap:3px; border:1px solid #ddd; background:#fff; border-radius:4px; padding:2px 4px;}
      .sli-toolctrl:hover{border-color:#b8d4f8;}
      .sli-toolctrl .sli-ctrl-input{height:22px; padding:2px 6px; border-radius:3px; border:1px solid #ddd; background:#fff; font-size:11px; font-weight:500; color:#333;}
      .sli-toolctrl .sli-ctrl-input:focus{border-color:#1a73e8; outline:none;}
      .sli-toolctrl .sli-ctrl-input[type="color"]{padding:0; width:24px; min-width:24px; height:20px; border-radius:3px; cursor:pointer;}
      .sli-toolctrl select.sli-ctrl-input{padding:2px 18px 2px 6px; cursor:pointer; appearance:none; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E"); background-repeat:no-repeat; background-position:right 4px center;}

      /* Body: Canvas only (full) */
      .sli-ppt-body{flex:1; display:flex; min-height:0; overflow:hidden;}
      .sli-ppt-slides{display:none;}
      .sli-ppt-props{display:none;}
      
      /* Canvas Area - full space */
      .sli-ppt-canvas-area{flex:1; position:relative; background:#e8e8e8; overflow:hidden;}
      .sli-canvas-wrap{position:absolute; inset:0; overflow:auto; display:flex; align-items:center; justify-content:center; padding:16px; box-sizing:border-box;}
      .sli-editor .sli-canvas-wrap{overflow:visible !important;}
      .sli-canvas-wrap .sli-fit{position:relative;}
      .sli-stage{background:#fff; box-shadow:0 2px 12px rgba(0,0,0,0.12); position:relative;}
      .sli-editor .sli-q-opt-editor,
      .sli-q-opt-editor{overflow:visible !important;}
      .sli-editor-correct-badge{position:absolute; top:8px; right:8px; width:26px; height:26px; border-radius:999px; background:linear-gradient(135deg,#22c55e 0%,#16a34a 55%,#34d399 100%); color:#fff; display:flex; align-items:center; justify-content:center; font-size:16px; font-weight:900; box-shadow:0 8px 20px rgba(22,163,74,0.30),0 0 0 4px rgba(74,222,128,0.16); pointer-events:none; animation:sliEditorCorrectGlow 1.9s ease-in-out infinite; z-index:3;}
      @keyframes sliEditorCorrectGlow{0%,100%{transform:scale(1); box-shadow:0 8px 20px rgba(22,163,74,0.30),0 0 0 4px rgba(74,222,128,0.16);}50%{transform:scale(1.08); box-shadow:0 12px 24px rgba(22,163,74,0.38),0 0 0 7px rgba(74,222,128,0.12);}}
      
      /* Status Bar - minimal */
      .sli-ppt-status{flex-shrink:0; display:flex; align-items:center; justify-content:space-between; padding:2px 8px; background:#f5f5f5; border-top:1px solid #ddd; min-height:22px;}
      .sli-status-left{display:flex; align-items:center; gap:6px;}
      .sli-status-right{display:flex; align-items:center; gap:4px;}
      .sli-boundary-warn{display:none; align-items:center; gap:4px; font-size:10px; color:#b45309; background:#fef3c7; padding:2px 8px; border-radius:4px; border:1px solid #fcd34d;}
      .sli-boundary-warn.is-visible{display:flex;}
      .sli-boundary-warn svg{width:12px; height:12px; flex-shrink:0;}
      .sli-zoom-controls{display:flex; align-items:center; gap:3px;}
      .sli-zoom-btn{width:18px; height:16px; border:1px solid #ccc; background:#fff; color:#555; border-radius:3px; cursor:pointer; display:flex; align-items:center; justify-content:center; font-size:11px;}
      .sli-zoom-btn:hover{background:#eee;}
      .sli-zoom-slider{width:60px; height:3px; -webkit-appearance:none; background:#ccc; border-radius:2px;}
      .sli-zoom-slider::-webkit-slider-thumb{-webkit-appearance:none; width:8px; height:8px; background:#666; border-radius:50%; cursor:pointer;}
      .sli-zoom-value{font-size:9px; color:#555; min-width:28px; text-align:center;}

      /* Legacy support */
      .sli-editor{display:block; height:100%;}
      .sli-topbar{display:none;}
      .sli-zoom{display:none;}
      .sli-props-inline{display:none;}

      .sli-props-details{border:1px solid #e5e7eb; border-radius:12px; overflow:hidden; background:#f1f5f9;}
      .sli-props-details summary{list-style:none; cursor:pointer; user-select:none; padding:10px 12px; font-weight:900; color:#0f172a; background:#f1f5f9; border-bottom:1px solid #e5e7eb;}
      .sli-props-details summary::-webkit-details-marker{display:none;}
      .sli-safe-band{background:#e8e8e8; pointer-events:none;}
      .sli-safe-line{display:none;}
      /* UX: hide top/bottom safe-area guide lines/bands (looks like slide borders) */
      .sli-editor .sli-safe-band,
      .sli-editor .sli-safe-line{display:none;}
      .sli-select-box{position:absolute; border:3px solid #3b82f6; border-radius:12px; pointer-events:none; z-index:999999 !important;}
      .sli-align-guide{position:absolute; display:none; pointer-events:none; z-index:999998 !important; background:linear-gradient(180deg, rgba(59,130,246,0.10), rgba(59,130,246,0.95), rgba(59,130,246,0.10)); box-shadow:0 0 0 1px rgba(191,219,254,0.45), 0 0 18px rgba(59,130,246,0.35);}
      .sli-align-guide-v{top:0; bottom:0; width:2px; margin-left:-1px;}
      .sli-align-guide-h{left:0; right:0; height:2px; margin-top:-1px;}
      .sli-sel-actions{position:absolute; right:-2px; top:-40px; display:flex; gap:8px; pointer-events:auto; z-index:999999 !important;}
      /* Selected element: bring to front visually for tool access */
      .sli-el.is-selected-focus{z-index:99990 !important; box-shadow:0 0 0 3px rgba(59,130,246,0.5), 0 4px 20px rgba(0,0,0,0.15);}
      /* Embed element: pointer events for iframe - blocked in editor, enabled in presentation */
      .sli-editor .sli-embed iframe{pointer-events:none;}
      .sli-editor .sli-embed.is-selected-focus iframe{pointer-events:auto;}
      .sli-host:not(.sli-editor) .sli-embed iframe{pointer-events:auto;}
      /* Branch: action buttons docked near the curve (no selection box) */
      .sli-branch-actions{position:absolute; display:flex; gap:8px; pointer-events:auto;
        transform:translate(-50%, -50%);
        z-index:99999;
      }
      .sli-sel-btn{height:32px; width:34px; display:flex; align-items:center; justify-content:center;
        border-radius:10px; border:1px solid #cbd5e1; background:#ffffff; color:#0f172a;
        font-weight:900; cursor:pointer; box-shadow:0 2px 10px rgba(15,23,42,0.12);
      }
      .sli-sel-btn:active{transform:scale(0.98);}
      .sli-sel-btn.is-danger{border-color:#fecaca; color:#b91c1c;}
      .sli-sel-btn.is-danger:hover{background:#fff1f2;}
      .sli-sel-color{height:32px; width:38px; min-width:38px; padding:0; border-radius:10px; border:1px solid #cbd5e1; background:#ffffff; box-shadow:0 2px 10px rgba(15,23,42,0.12); cursor:pointer;}
      .sli-branch-attach-btn{position:absolute; height:20px; width:20px; border-radius:8px; border:1px solid #cbd5e1; background:#ffffff; box-shadow:0 2px 10px rgba(15,23,42,0.12);
        display:flex; align-items:center; justify-content:center; font-weight:900; cursor:pointer; pointer-events:auto;}
      .sli-branch-attach-btn:active{transform:scale(0.98);}
      .sli-anchor-dot{position:absolute; width:10px; height:10px; border-radius:999px;
        background:rgba(59,130,246,0.12); border:2px solid rgba(59,130,246,0.55);
        pointer-events:none; z-index:50; display:none;}
      .sli-anchor-dot.is-active{background:rgba(59,130,246,0.35); border-color:rgba(59,130,246,0.95);}
      .sli-move-edge{position:absolute; pointer-events:auto; background:transparent; z-index:999999 !important;}
      .sli-move-edge.top{left:-2px; right:-2px; top:-8px; height:12px; cursor:move;}
      .sli-move-edge.bottom{left:-2px; right:-2px; bottom:-8px; height:12px; cursor:move;}
      .sli-move-edge.left{top:-2px; bottom:-2px; left:-8px; width:12px; cursor:move;}
      .sli-move-edge.right{top:-2px; bottom:-2px; right:-8px; width:12px; cursor:move;}
      .sli-rotate-handle{position:absolute; width:18px; height:18px; background:#3b82f6; border:2px solid #ffffff; border-radius:999px; pointer-events:auto; cursor:grab; display:flex; align-items:center; justify-content:center; z-index:999999 !important;}
      .sli-rotate-handle:active{cursor:grabbing;}
      .sli-rotate-handle svg{width:12px; height:12px; display:block; color:#ffffff;}
      .sli-rotate-handle svg *{pointer-events:none;}
      .sli-rotate-link{position:absolute; width:2px; background:#3b82f6; opacity:0.9; pointer-events:none; z-index:999998 !important;}
      .sli-handle{position:absolute; width:12px; height:12px; background:#3b82f6; border:2px solid #ffffff; border-radius:4px; pointer-events:auto; z-index:999999 !important;}
      .sli-handle.nw{left:-7px; top:-7px; cursor:nwse-resize;}
      .sli-handle.ne{right:-7px; top:-7px; cursor:nesw-resize;}
      .sli-handle.sw{left:-7px; bottom:-7px; cursor:nesw-resize;}
      .sli-handle.se{right:-7px; bottom:-7px; cursor:nwse-resize;}
      .sli-props{border:1px solid #e5e7eb; border-radius:12px; background:#fff; padding:12px; overflow:auto;}
      .sli-props h4{margin:0 0 10px 0; font-size:14px; font-weight:900; color:#0f172a;}
      .sli-row{display:grid; grid-template-columns: 1fr 1fr; gap:10px; margin-bottom:10px;}
      .sli-field{display:flex; flex-direction:column; gap:6px;}
      .sli-label{font-size:12px; font-weight:900; color:#334155;}
      .sli-input{width:100%; padding:8px 10px; border-radius:10px; border:1px solid #cbd5e1; background:#fff; font-weight:800;}
      .sli-mini{height:30px; padding:4px 8px; border-radius:9px; font-weight:900; font-size:12px;}
      .sli-mini[type="color"]{padding:0; width:34px; min-width:34px;}
      .sli-mini[type="number"]{width:78px;}
      .sli-mini.sli-url{width:min(360px, 36vw);}
      .sli-small{font-size:12px; color:#64748b; font-weight:700; line-height:1.4;}
      .sli-danger{background:#ef4444 !important; color:#fff !important; border-color:#ef4444 !important;}
      .sli-muted{background:#e5e7eb !important; color:#334155 !important; border-color:#e5e7eb !important;}
      .sli-el{user-select:none;}
      .sli-el.sli-text{user-select:text;}
      .sli-el.sli-image img{-webkit-user-drag:none; user-select:none;}

      /* Note (popup annotation) */
      .sli-el.sli-note{user-select:none;}
      .sli-el.sli-note.sli-note-editor{cursor:move;}
      .sli-el.sli-note.sli-note-editor .sli-note-btn{cursor:pointer;}
      .sli-note-btn{width:100%; height:100%; border-radius:12px; border:1px solid rgba(15,23,42,0.18);
        background:rgba(255,255,255,0.92); color:#0f172a; font-weight:1000; font-size:16px;
        display:flex; align-items:center; justify-content:center; gap:8px; cursor:pointer;
        box-shadow:0 10px 26px rgba(15,23,42,0.14);
        transition:transform 140ms ease, box-shadow 140ms ease, background 140ms ease;
      }
      .sli-note-btn:hover{transform:translateY(-1px); box-shadow:0 14px 30px rgba(15,23,42,0.18); background:rgba(255,255,255,0.98);}
      .sli-note-btn:active{transform:translateY(0px) scale(0.99);}
      .sli-note-btn .sli-note-ic{width:18px; height:18px; display:block; opacity:0.92;}
      .sli-note-btn .sli-note-ic svg{width:18px; height:18px; display:block;}

      .sli-note-overlay{position:fixed; inset:0; z-index:999999; display:none;}
      .sli-note-overlay.is-open{display:block;}
      .sli-note-backdrop{position:absolute; inset:0; background:rgba(15,23,42,0.12); -webkit-backdrop-filter:blur(2px); backdrop-filter:blur(2px);
        opacity:0; transition:opacity 160ms ease;}
      .sli-note-overlay.is-open .sli-note-backdrop{opacity:1;}
      .sli-note-dialog{position:fixed; width:min(520px, calc(100vw - 24px)); max-height:min(72vh, 720px);
        overflow:auto; border-radius:16px; border:1px solid rgba(226,232,240,0.9);
        background:rgba(255,255,255,0.98); box-shadow:0 22px 60px rgba(15,23,42,0.22);
        left:50%; top:50%; transform:translate(-50%, -50%) scale(0.98); opacity:0;
        transition:transform 180ms ease, opacity 180ms ease; z-index:1;
      }
      .sli-note-overlay.is-open .sli-note-dialog{opacity:1;}
      .sli-note-head{display:flex; align-items:center; justify-content:space-between; gap:10px;
        padding:10px 12px; border-bottom:1px solid rgba(226,232,240,0.95); background:rgba(15,23,42,0.04);}
      .sli-note-title{font-weight:1000; color:#0f172a;}
      .sli-note-close{height:30px; width:34px; border-radius:12px; border:1px solid rgba(15,23,42,0.16);
        background:rgba(255,255,255,0.92); cursor:pointer; font-weight:1000; color:#0f172a;}
      .sli-note-close:active{transform:scale(0.98);}
      .sli-note-body{padding:12px 14px; color:#0f172a; font-weight:800; line-height:1.6; font-size:18px;
        white-space:normal; word-break:break-word; overflow-wrap:anywhere;}

      /* Annotation badge (popup annotation gắn vào element) */
      .sli-annotation-badge{position:absolute; top:4px; right:4px; width:28px; height:28px; display:flex; align-items:center; justify-content:center;
        font-size:16px; cursor:pointer; z-index:2; border-radius:50%; background:rgba(59,130,246,0.15);
        transition:transform 140ms ease, background 140ms ease; user-select:none; pointer-events:auto;
        animation:sli-annot-pulse 2s ease-in-out infinite;}
      .sli-annotation-badge:hover{transform:scale(1.2); background:rgba(59,130,246,0.3);}
      @keyframes sli-annot-pulse{0%,100%{opacity:1;}50%{opacity:0.6;}}

      /* Note Edit Popup (Editor mode) */
      .sli-note-edit-overlay{position:fixed; inset:0; z-index:999999; display:none;}
      .sli-note-edit-overlay.is-open{display:block;}
      .sli-note-edit-backdrop{position:absolute; inset:0; background:rgba(15,23,42,0.25); backdrop-filter:blur(2px);}
      .sli-note-edit-dialog{position:fixed; width:min(400px, calc(100vw - 32px)); background:#fff;
        border-radius:16px; box-shadow:0 20px 50px rgba(15,23,42,0.3); overflow:hidden; z-index:1;}
      .sli-note-edit-header{display:flex; align-items:center; justify-content:space-between; padding:14px 16px;
        background:#f8fafc; border-bottom:1px solid #e2e8f0; font-weight:900; color:#0f172a;}
      .sli-note-edit-close{width:32px; height:32px; border-radius:8px; border:1px solid #e2e8f0;
        background:#fff; cursor:pointer; font-size:16px; color:#64748b; transition:all 0.15s ease;}
      .sli-note-edit-close:hover{background:#f1f5f9; color:#0f172a;}
      .sli-note-edit-body{padding:16px;}
      .sli-note-edit-body .sli-field{margin-bottom:12px;}
      .sli-note-edit-body .sli-label{display:block; font-weight:800; font-size:13px; color:#64748b; margin-bottom:6px;}
      .sli-note-edit-body .sli-input{width:100%; padding:10px 12px; border:1px solid #e2e8f0; border-radius:8px;
        font-size:15px; font-weight:700; color:#0f172a; background:#fff; transition:border-color 0.15s ease;}
      .sli-note-edit-body .sli-input:focus{outline:none; border-color:#3b82f6; box-shadow:0 0 0 3px rgba(59,130,246,0.15);}
      .sli-note-edit-body textarea.sli-input{resize:vertical; min-height:120px; font-family:inherit;}
      .sli-note-edit-footer{display:flex; gap:10px; justify-content:flex-end; padding:12px 16px;
        background:#f8fafc; border-top:1px solid #e2e8f0;}
      .sli-note-edit-footer .sli-btn{padding:10px 18px; border-radius:8px; font-weight:800; cursor:pointer;
        transition:all 0.15s ease;}
      .sli-note-edit-cancel{background:#fff; border:1px solid #e2e8f0; color:#64748b;}
      .sli-note-edit-cancel:hover{background:#f1f5f9; color:#0f172a;}
      .sli-note-edit-save{background:#3b82f6; border:1px solid #3b82f6; color:#fff;}
      .sli-note-edit-save:hover{background:#2563eb;}

      /* Branch element (curved ribbon) */
      .sli-el.sli-branch{user-select:none;}
      .sli-el.sli-branch svg *{pointer-events:none;}
      .sli-editor .sli-el.sli-branch .sli-branch-path{pointer-events:auto;}
      .sli-el.sli-branch .sli-branch-text-svg{font-weight:900; fill:#0f172a; font-size:18px;}
      .sli-el.sli-branch .sli-branch-textpath{dominant-baseline:middle;}
      .sli-el.sli-branch .sli-branch-textbox-border{stroke:rgba(15,23,42,0.18); stroke-width:28; stroke-linecap:round; stroke-linejoin:round;}
      .sli-el.sli-branch .sli-branch-textbox-bg{stroke:rgba(255,255,255,0.92); stroke-width:26; stroke-linecap:round; stroke-linejoin:round;}
      .sli-el.sli-branch .sli-branch-textbox-border,
      .sli-el.sli-branch .sli-branch-textbox-bg{display:none;}
      .sli-el.sli-branch.is-textbox-open .sli-branch-textbox-border,
      .sli-el.sli-branch.is-textbox-open .sli-branch-textbox-bg{display:block;}
      .sli-editor .sli-el.sli-branch .sli-branch-text-svg,
      .sli-editor .sli-el.sli-branch .sli-branch-text-svg *{pointer-events:auto; user-select:text; cursor:text;}
      .sli-editor .sli-el.sli-branch .sli-branch-text-svg[contenteditable="true"]:focus{outline:2px solid rgba(59,130,246,0.65); outline-offset:2px;}

      .sli-branch-handle{position:absolute; width:18px; height:18px; border-radius:999px;
        background:#3b82f6; border:2px solid #ffffff; box-shadow:0 2px 10px rgba(15,23,42,0.12);
        pointer-events:auto; z-index:99999;
      }
      .sli-branch-handle.is-mid{width:20px; height:20px; border-radius:999px; background:#3b82f6;}
      .sli-branch-handle:active{transform:scale(0.98);}

      /* File link rendering inside text (shown in editor + presentation) */
      .sli-el.sli-text .sli-file-link{display:inline-flex; align-items:center; gap:8px; padding:4px 10px; border-radius:999px;
        border:1px solid rgba(15,23,42,0.18); background:rgba(248,250,252,0.92); color:#0f172a; text-decoration:none; font-weight:900;}
      .sli-el.sli-text .sli-file-link:hover{text-decoration:underline;}
      .sli-el.sli-text .sli-file-badge{display:inline-flex; align-items:center; justify-content:center; height:20px; padding:0 8px;
        border-radius:999px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-size:0.72em; font-weight:900; line-height:1;}
      .sli-el.sli-text .sli-file-name{font-size:0.92em; font-weight:900; color:#0f172a;}

      /* Inline media embed inside text (shown in editor + presentation) */
      .sli-el.sli-text .sli-embed-wrap{display:block; max-width:100%; margin:8px 0; padding:8px; border-radius:12px;
        border:1px solid rgba(15,23,42,0.18); background:rgba(248,250,252,0.92);
      }
      .sli-el.sli-text .sli-embed-img{display:block; max-width:100%; height:auto; border-radius:10px;}
      .sli-el.sli-text .sli-embed-video{display:block; width:100%; max-width:100%; border-radius:10px;}
      .sli-el.sli-text .sli-embed-caption{margin-top:6px; font-size:12px; color:#334155; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      /* Editor-only: show a faint box border for text placeholders (not shown in presentation) */
      .sli-editor .sli-el.sli-text{box-shadow: inset 0 0 0 1px rgba(15,23,42,0.35); border-radius:6px; overflow:auto !important;}

      /* Editor-only: inline insert UI for empty text boxes (never shown in presentation)
         Render as a small popup near the top edge; don't block normal typing/clicking. */
      .sli-editor .sli-el.sli-text .sli-empty-ui{display:none !important;}
      .sli-editor .sli-empty-ui button{height:26px; padding:4px 10px; border-radius:10px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-weight:900; font-size:12px; cursor:pointer; pointer-events:auto;}
      .sli-editor .sli-empty-ui button:active{transform:scale(0.98);}
      .sli-editor .sli-empty-ui button[disabled]{opacity:0.45; cursor:not-allowed;}
      .sli-editor .sli-empty-ui input{height:26px; width:min(320px, calc(100% - 120px)); padding:4px 10px; border-radius:10px; border:1px solid #cbd5e1; background:#fff; font-weight:800; font-size:12px; color:#0f172a; pointer-events:auto;}
      .sli-editor .sli-el[contenteditable="true"]{outline:none;}

      /* Editor-only: table column resize handles */
      .sli-editor .sli-table-col-resize{background:transparent;}
      .sli-editor .sli-table-col-resize::after{content:''; position:absolute; left:50%; top:8px; bottom:8px; width:2px; transform:translateX(-50%);
        background:rgba(59,130,246,0.35); border-radius:2px; opacity:0.55;}
      .sli-editor .sli-table-col-resize:hover::after{opacity:0.9; background:rgba(59,130,246,0.65);}

      /* Editor-only: table row resize handles */
      .sli-editor .sli-table-row-resize{background:transparent;}
      .sli-editor .sli-table-row-resize::after{content:''; position:absolute; top:50%; left:8px; right:8px; height:2px; transform:translateY(-50%);
        background:rgba(59,130,246,0.35); border-radius:2px; opacity:0.55;}
      .sli-editor .sli-table-row-resize:hover::after{opacity:0.9; background:rgba(59,130,246,0.65);}

      /* Editor-only: table cell range selection */
      .sli-editor .sli-table-cell.is-selected{background:rgba(59,130,246,0.10); box-shadow: inset 0 0 0 2px rgba(59,130,246,0.55);}
      .sli-editor .sli-table-cell.is-active{background:rgba(59,130,246,0.12); box-shadow: inset 0 0 0 2px rgba(59,130,246,0.85);}
      
      /* Mindmap element (iframe presenter) */
      .sli-el.sli-mindmap{border-radius:12px; overflow:hidden;}
      .sli-el.sli-mindmap .sli-mindmap-frame{width:100%; height:100%; border:0; display:block; background:transparent;}
      .sli-editor .sli-el.sli-mindmap .sli-mindmap-frame{pointer-events:none;}
      .sli-editor .sli-el.sli-mindmap.is-mm-editing .sli-mindmap-frame{pointer-events:auto;}
      
      /* Mindmap editor overlay (created in editor mode) */
      .sli-mm-overlay{position:fixed; inset:0; z-index:10060; display:none; align-items:stretch; justify-content:stretch;
        background:rgba(0,0,0,0.55); -webkit-backdrop-filter:blur(6px); backdrop-filter:blur(6px); padding:16px; box-sizing:border-box;}
      .sli-mm-dialog{width:min(1200px, calc(100vw - 32px)); height:min(860px, calc(100vh - 32px)); margin:auto; background:rgba(255,255,255,0.97);
        border:1px solid rgba(226,232,240,0.9); border-radius:14px; overflow:hidden; display:flex; flex-direction:column;}
      .sli-mm-head{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; background:rgba(15,23,42,0.06);
        border-bottom:1px solid rgba(226,232,240,0.9);}
      .sli-mm-title{font-weight:900; color:#0f172a;}
      .sli-mm-actions{display:flex; gap:8px; align-items:center;}
      .sli-mm-btn{height:30px; padding:0 10px; border-radius:10px; border:1px solid rgba(15,23,42,0.18); background:rgba(255,255,255,0.92);
        color:#0f172a; font-weight:900; cursor:pointer;}
      .sli-mm-btn:active{transform:scale(0.98);}
      .sli-mm-body{flex:1; min-height:0;}
      .sli-mm-iframe{width:100%; height:100%; border:0; display:block; background:transparent;}
      
      /* Mindmap outline popup sát lề trái */
      .sli-mm-outline-popup{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; font-size:13px;}
      .sli-mm-outline-head{padding:10px 12px; font-weight:900; font-size:13px; border-bottom:1px solid #e5e7eb; background:#eef2f7;
        display:flex; align-items:center; justify-content:space-between;}
      .sli-mm-outline-zoom{display:flex; align-items:center; gap:6px;}
      .sli-mm-outline-zoom-btn{border:1px solid #cbd5e1; background:#fff; border-radius:6px; font-size:12px; font-weight:900; width:22px; height:22px; cursor:pointer;}
      .sli-mm-outline-zoom-label{font-size:11px; color:#475569; min-width:40px; text-align:center;}
      .sli-mm-outline-close{border:none; background:transparent; font-size:18px; cursor:pointer; color:#64748b; padding:0 4px;}
      .sli-mm-outline-close:hover{color:#ef4444;}
      .sli-mm-outline-edit{flex:1; width:100%; border:none; outline:none; resize:none; padding:8px 12px; font-size:calc(14px * var(--mm-outline-zoom, 1));
        font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; font-weight:700; background:#fff; white-space:pre-wrap; overflow:auto; box-sizing:border-box; line-height:1.35; color:#1f2937;}
      .sli-mm-outline-list{flex:1; width:100%; overflow:auto; background:#fff; padding:6px 0; box-sizing:border-box;}
      .sli-mm-outline-item{display:flex; align-items:center; gap:4px; padding:4px 8px; cursor:grab; border-bottom:1px solid transparent; transition:background 0.15s;}
      .sli-mm-outline-item:hover{background:rgba(59,130,246,0.08);}
      .sli-mm-outline-item.dragging{opacity:0.5; background:#e0e7ff;}
      .sli-mm-outline-item.drag-over{border-bottom:2px solid #3b82f6; background:rgba(59,130,246,0.12);}
      .sli-mm-outline-item .drag-handle{cursor:grab; color:#94a3b8; font-size:12px; flex-shrink:0; user-select:none;}
      .sli-mm-outline-item .drag-handle:hover{color:#3b82f6;}
      .sli-mm-outline-item .item-text{flex:1; min-width:0; border:none; outline:none; background:transparent; font-family:inherit; font-weight:inherit; font-size:inherit; color:inherit; padding:2px 4px; border-radius:4px;}
      .sli-mm-outline-item .item-text:focus{background:rgba(59,130,246,0.1); box-shadow:0 0 0 2px rgba(59,130,246,0.3);}
      .sli-mm-outline-item .indent-btns{display:flex; gap:2px; opacity:0; transition:opacity 0.15s;}
      .sli-mm-outline-item:hover .indent-btns{opacity:1;}
      .sli-mm-outline-item .indent-btn{border:none; background:#e2e8f0; color:#475569; width:18px; height:18px; border-radius:4px; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;}
      .sli-mm-outline-item .indent-btn:hover{background:#3b82f6; color:#fff;}
      .sli-mm-outline-line{white-space:pre-wrap; word-break:break-word; line-height:1.25;}
      .sli-mm-outline-line.lvl-0{font-size:calc(16px * var(--mm-outline-zoom, 1)); font-weight:900; color:#0f172a;}
      .sli-mm-outline-line.lvl-1{font-size:calc(14px * var(--mm-outline-zoom, 1)); font-weight:800; color:#1f2937; margin-left:6px;}
      .sli-mm-outline-line.lvl-2{font-size:calc(13px * var(--mm-outline-zoom, 1)); font-weight:700; color:#374151; margin-left:12px;}
      .sli-mm-outline-line.lvl-3{font-size:calc(12px * var(--mm-outline-zoom, 1)); font-weight:600; color:#4b5563; margin-left:18px;}
      .sli-mm-outline-line.lvl-4,.sli-mm-outline-line.lvl-5,.sli-mm-outline-line.lvl-6{font-size:calc(11px * var(--mm-outline-zoom, 1)); font-weight:600; color:#6b7280; margin-left:24px;}
      .sli-mm-outline-hint{padding:6px 12px; font-size:11px; color:#64748b; border-top:1px solid #e5e7eb; background:#f1f5f9;}
      .sli-mm-outline-resize{position:absolute; background:transparent;}
      .sli-mm-outline-resize.resize-e{right:-4px; top:10px; bottom:10px; width:8px; cursor:ew-resize;}
      .sli-mm-outline-resize.resize-s{bottom:-4px; left:10px; right:10px; height:8px; cursor:ns-resize;}
      .sli-mm-outline-resize.resize-se{right:-4px; bottom:-4px; width:12px; height:12px; cursor:nwse-resize;}
      .sli-mm-outline-resize.resize-w{left:-4px; top:10px; bottom:10px; width:8px; cursor:ew-resize;}
      .sli-mm-outline-resize.resize-n{top:-4px; left:10px; right:10px; height:8px; cursor:ns-resize;}
      .sli-mm-outline-resize:hover{background:rgba(59,130,246,0.2);}
      .sli-mm-outline-copy-btn{border:none; background:#e2e8f0; color:#475569; padding:2px 6px; border-radius:4px; font-size:11px; cursor:pointer; margin-right:4px;}
      .sli-mm-outline-copy-btn:hover{background:#3b82f6; color:#fff;}
      .sli-mm-outline-copy-btn.copied{background:#22c55e; color:#fff;}
      .sli-mm-outline-mode-btn{border:none; background:#f1f5f9; color:#64748b; padding:2px 6px; border-radius:4px; font-size:11px; cursor:pointer; margin-right:4px;}
      .sli-mm-outline-mode-btn:hover{background:#e2e8f0; color:#1f2937;}
      .sli-mm-outline-mode-btn.active{background:#3b82f6; color:#fff;}
      .sli-mm-outline-textarea{flex:1; width:100%; border:none; outline:none; resize:none; padding:8px 12px; font-size:calc(13px * var(--mm-outline-zoom, 1));
        font-family:Consolas,Monaco,'Courier New',monospace; background:#fff; white-space:pre; overflow:auto; box-sizing:border-box; line-height:1.4; color:#1f2937; display:none;}
      .sli-mm-outline-popup.text-mode .sli-mm-outline-list{display:none;}
      .sli-mm-outline-popup.text-mode .sli-mm-outline-textarea{display:block;}

    `;
    document.head.appendChild(style);
  }

  function getSelectedEl(design, selectedId) {
    if (!design || !Array.isArray(design.elements)) return null;
    return design.elements.find((e) => String(e.id) === String(selectedId)) || null;
  }

  function ensureZOrder(design) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    if (!els.length) return;
    // Normalize z to unique integer slots to avoid duplicate-z edge cases.
    const sorted = els
      .map((e, idx) => ({ e, idx, z: Number.isFinite(Number(e?.z)) ? Number(e.z) : idx }))
      .sort((a, b) => {
        if (a.z !== b.z) return a.z - b.z;
        return a.idx - b.idx;
      });
    sorted.forEach((rec, idx) => {
      rec.e.z = idx;
    });
  }

  function resolveArrangeElements(design, idsOrId) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    if (!els.length) return [];
    const rawIds = Array.isArray(idsOrId) ? idsOrId : [idsOrId];
    const idSet = new Set(rawIds.map((v) => String(v || '')).filter(Boolean));
    if (!idSet.size) return [];
    return els.filter((e) => idSet.has(String(e?.id || '')));
  }

  function bringToFront(design, idsOrId) {
    ensureZOrder(design);
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const targets = resolveArrangeElements(design, idsOrId);
    if (!targets.length) return;
    let maxZ = Math.max(-1, ...els.map((e) => Number(e?.z) || 0));
    targets
      .slice()
      .sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0))
      .forEach((el) => {
        maxZ += 1;
        el.z = maxZ;
      });
  }

  function sendToBack(design, idsOrId) {
    ensureZOrder(design);
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const targets = resolveArrangeElements(design, idsOrId);
    if (!targets.length) return;
    const minZ = Math.min(0, ...els.map((e) => Number(e?.z) || 0));
    const startZ = minZ - targets.length;
    targets
      .slice()
      .sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0))
      .forEach((el, idx) => {
        el.z = startZ + idx;
      });
  }

  function bringForward(design, idsOrId) {
    ensureZOrder(design);
    const els = Array.isArray(design?.elements) ? design.elements : [];
    if (!els.length) return;
    const targets = resolveArrangeElements(design, idsOrId);
    if (!targets.length) return;
    const targetIds = new Set(targets.map((e) => String(e.id)));
    const ordered = els.slice().sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
    for (let i = ordered.length - 2; i >= 0; i -= 1) {
      const cur = ordered[i];
      const next = ordered[i + 1];
      if (!cur || !next) continue;
      if (!targetIds.has(String(cur.id))) continue;
      if (targetIds.has(String(next.id))) continue;
      const tmp = cur.z;
      cur.z = next.z;
      next.z = tmp;
      ordered[i] = next;
      ordered[i + 1] = cur;
    }
  }

  function sendBackward(design, idsOrId) {
    ensureZOrder(design);
    const els = Array.isArray(design?.elements) ? design.elements : [];
    if (!els.length) return;
    const targets = resolveArrangeElements(design, idsOrId);
    if (!targets.length) return;
    const targetIds = new Set(targets.map((e) => String(e.id)));
    const ordered = els.slice().sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
    for (let i = 1; i < ordered.length; i += 1) {
      const prev = ordered[i - 1];
      const cur = ordered[i];
      if (!cur || !prev) continue;
      if (!targetIds.has(String(cur.id))) continue;
      if (targetIds.has(String(prev.id))) continue;
      const tmp = cur.z;
      cur.z = prev.z;
      prev.z = tmp;
      ordered[i - 1] = cur;
      ordered[i] = prev;
    }
  }

  function addElement(design, kind, opts) {
    const stageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
    const safeTop = clamp(design?.safeArea?.top ?? 0, 0, Math.floor(stageH / 2));
    const safeBottom = clamp(design?.safeArea?.bottom ?? 0, 0, Math.floor(stageH / 2));
    const defaultY = Math.max(80, safeTop + 20);

    const els = Array.isArray(design?.elements) ? design.elements : [];
    const maxZ = els.length ? Math.max(0, ...els.map(e => Number(e?.z) || 0)) : 0;

    const base = {
      id: uid(kind),
      type: kind,
      x: 80,
      y: defaultY,
      w: 420,
      h: 220,
      rotate: 0,
      z: els.length,
      style: { stroke: '#cbd5e1', strokeWidth: 1, fontSize: 60, color: '#0f172a' }
    };

    const defaultQuestionForType = SlideInfor.defaultQuestionForType;

    const fitBox = opts && opts.box ? opts.box : null;
    if (fitBox) {
      // Fit exactly into provided box (e.g., selected text placeholder).
      base.x = Number(fitBox.x) || 0;
      base.y = Number(fitBox.y) || 0;
      base.w = Math.max(10, Number(fitBox.w) || base.w);
      base.h = Math.max(10, Number(fitBox.h) || base.h);
      base.rotate = Number(fitBox.rotate) || 0;
      base.z = Number.isFinite(Number(opts?.z)) ? Number(opts.z) : (maxZ + 1);
    } else {
      // Prevent default element from falling into the bottom safe area.
      const maxY = Math.max(safeTop, (stageH - safeBottom) - base.h);
      base.y = clamp(base.y, safeTop, maxY);
      base.z = Number.isFinite(Number(opts?.z)) ? Number(opts.z) : base.z;
    }

    if (kind === 'text') {
      base.h = 180;
      // Default to empty so inline insert UI can appear automatically.
      base.html = '';
      base.style.strokeWidth = 0;
    } else if (kind === 'note') {
      base.w = 200;
      base.h = 52;
      base.label = 'Chú thích';
      base.note = '';
      base.style.bg = '#ffffff';
      base.style.stroke = '#334155';
      base.style.strokeWidth = 1;
    } else if (kind === 'question') {
      base.w = 560;
      base.h = 320;
      base.q = (typeof defaultQuestionForType === 'function')
        ? defaultQuestionForType(opts?.questionType || opts?.qtype || 'choice')
        : { type: String(opts?.questionType || opts?.qtype || 'choice') || 'choice', text: 'Chọn đáp án đúng:' };
      base.style.bg = '#ffffff';
      base.style.stroke = '#334155';
      base.style.strokeWidth = 2;
    } else if (kind === 'image') {
      base.url = String(opts?.url || '');
      base.objectFit = 'contain';
      base.style.bg = '#f1f5f9';
      applyPageBackgroundMediaDefaults(base, design, kind, opts);
    } else if (kind === 'video') {
      base.url = (opts && opts.url) ? String(opts.url) : '';
      base.style.bg = '#0b1220';
      applyPageBackgroundMediaDefaults(base, design, kind, opts);
    } else if (kind === 'embed') {
      base.w = Number(opts?.w) || 800;
      base.h = Number(opts?.h) || 500;
      base.baseW = base.w;
      base.baseH = base.h;
      base.src = String(opts?.src || opts?.url || '');
      base.html = String(opts?.html || '');
      base.style.bg = '#f8fafc';
      applyPageBackgroundMediaDefaults(base, design, kind, opts);
    } else if (kind === 'audio') {
      base.h = 120;
      base.url = '';
      base.autoplay = true;
      base.loop = false;
      base.volume = 1;
      base.style.bg = '#ffffff';
    } else if (kind === 'shape') {
      base.shape = 'rect';
      base.style.fill = '#e2e8f0';
      base.style.stroke = '#334155';
      base.style.strokeWidth = 2;
    } else if (kind === 'table') {
      const r = clamp(opts?.rows ?? opts?.r ?? 3, 1, 20);
      const c = clamp(opts?.cols ?? opts?.c ?? 3, 1, 12);
      base.rows = r;
      base.cols = c;
      base.cells = Array.from({ length: r }, () => Array.from({ length: c }, () => ''));
      base.colWidths = normalizeTableColWidths(base.cols, null);
      base.rowHeightsPx = normalizeTableRowHeights(base.rows, null);
      base.style.bg = '#ffffff';
    } else if (kind === 'chart') {
      base.chartType = 'bar';
      base.series = [
        { label: 'A', value: 4 },
        { label: 'B', value: 7 },
        { label: 'C', value: 3 }
      ];
      base.style.bg = '#ffffff';
    } else if (kind === 'mindmap') {
      base.w = 760;
      base.h = 420;
      base.style.bg = '#ffffff';
      base.style.stroke = '#cbd5e1';
      base.style.strokeWidth = 1;
      base.mindmap = { center: '', branches: [], layout: 'balanced', rawList: '' };
    } else if (kind === 'branch') {
      // Curved branch connector (Bezier ribbon)
      base.w = 520;
      base.h = 220;
      base.style.strokeWidth = 0;
      try {
        const x0 = Number(base.x) || 80;
        const y0 = Number(base.y) || defaultY;
        base.p0 = { x: x0 + 20, y: y0 + 40, attachElId: '' };
        base.p1 = { x: x0 + 520, y: y0 + 180, attachElId: '' };
        base.c0 = { x: x0 + 220, y: y0 - 60 };
        base.c1 = { x: x0 + 320, y: y0 + 300 };
        base.w0 = 26;
        base.w1 = 10;
        base.color = '#334155';
        base.text = '';
        base.textDx = 0;
        base.textDy = 0;
        base.rotate = 0;
      } catch {}
    } else if (kind === 'section') {
      // Collapsible content section - mẫu đơn giản
      const stageW = Number(design?.stage?.width) || DEFAULT_STAGE.width;
      base.w = stageW - 120;
      base.h = 200;
      base.x = 60;
      base.title = opts?.title || 'Nhấp để chỉnh sửa văn bản';
      base.collapsed = !!opts?.collapsed;
      base.contentHtml = opts?.contentHtml || '<p>Nhấp để chỉnh sửa văn bản</p>';
      base.style.fontSize = 18;
    }

    if (!Array.isArray(design.elements)) design.elements = [];
    design.elements.push(base);
    return base.id;
  }

  // Reusable defaults for embedded question elements.
  SlideInfor.defaultQuestionForType = SlideInfor.defaultQuestionForType || function defaultQuestionForType(t) {
    const type = String(t || 'choice').trim() || 'choice';
    if (type === 'choice' || type === 'multiple') {
      return { type, text: 'Chọn đáp án đúng:', options: ['A', 'B', 'C', 'D'], answer: (type === 'choice') ? 0 : [0] };
    }
    if (type === 'boolean') {
      return { type, text: 'Đúng hay Sai?', answer: true };
    }
    if (type === 'fill') {
      return { type, text: 'Điền từ: ____', answer: '' };
    }
    if (type === 'fillkeotha') {
      return { type, text: 'Kéo thả: ____', options: ['từ1', 'từ2', 'từ3'], answer: [] };
    }
    if (type === 'sort') {
      return { type, text: 'Sắp xếp theo thứ tự:', options: ['1', '2', '3'], answer: '' };
    }
    if (type === 'sapxepcau') {
      return { type, text: 'Sắp xếp thành câu đúng:', answer: 'Em/đi/học' };
    }
    if (type === 'ghepnoi') {
      return { type, text: 'Ghép nối:', answer: '1_A\n2_B\n3_C' };
    }
    if (type === 'ghephinh') {
      return { type, text: 'Ghép hình:', answer: 'Tên ảnh_https://...' };
    }
    if (type === 'quantam') {
      return { type, placeholder: 'Học sinh nhập cụm từ…' };
    }
    if (type === 'binhchonsao') {
      return { type, maxStars: 5 };
    }
    if (type === 'essay') {
      return { type, text: 'Viết câu trả lời:' };
    }
    if (type === 'upload') {
      return { type, text: 'Nộp bài:' };
    }
    if (type === 'peergrade') {
      return { type, text: 'Chấm điểm (Peer):' };
    }
    if (type === 'rubric') {
      return { type, text: 'Phiếu chấm:' };
    }
    return { type, text: '' };
  };

  function removeElement(design, id) {
    if (!design || !Array.isArray(design.elements)) return;
    const idx = design.elements.findIndex((e) => String(e.id) === String(id));
    if (idx >= 0) design.elements.splice(idx, 1);
  }

  SlideInfor.mountEditor = function mountEditor(hostEl, opts) {
    ensureStylesInjected();
    if (!hostEl) return;

    const onChange = (opts && typeof opts.onChange === 'function') ? opts.onChange : function () {};
    const onRequestUpload = (opts && typeof opts.onRequestUpload === 'function') ? opts.onRequestUpload : null;
    const onRequestUploadBlob = (opts && typeof opts.onRequestUploadBlob === 'function') ? opts.onRequestUploadBlob : null;
    const onRequestImportUrl = (opts && typeof opts.onRequestImportUrl === 'function') ? opts.onRequestImportUrl : null;
    const onRequestImportLocal = (opts && typeof opts.onRequestImportLocal === 'function') ? opts.onRequestImportLocal : null;
    const onToggleTopPanel = (opts && typeof opts.onToggleTopPanel === 'function') ? opts.onToggleTopPanel : null;
    const getTopPanelCollapsed = (opts && typeof opts.getTopPanelCollapsed === 'function') ? opts.getTopPanelCollapsed : null;
    const onDeleteAsset = (opts && typeof opts.onDeleteAsset === 'function') ? opts.onDeleteAsset : null;

    // Visual editor integrations (optional)
    const getQuestionTypeOptions = (opts && typeof opts.getQuestionTypeOptions === 'function') ? opts.getQuestionTypeOptions : null;
    const getQuestionType = (opts && typeof opts.getQuestionType === 'function') ? opts.getQuestionType : null;
    const setQuestionType = (opts && typeof opts.setQuestionType === 'function') ? opts.setQuestionType : null;
    const getTimeLimitSec = (opts && typeof opts.getTimeLimitSec === 'function') ? opts.getTimeLimitSec : null;
    const setTimeLimitSec = (opts && typeof opts.setTimeLimitSec === 'function') ? opts.setTimeLimitSec : null;

    let design = ensureDesign(opts?.design);
    let selectedId = null; // active element id (last focused)
    const selectedIds = new Set(); // multi-selection
    let showAdvanced = true;
    let ribbonCollapsed = false;

    // Table: Excel-like range selection state (editor-only)
    let __tableSheet = { tableId: '', anchor: null, active: null, selecting: false, editing: false };
    let __tableSheetGlobalBound = false;

    // Branch: curved textbox background is hidden by default; double-click opens for one branch at a time.
    let __branchTextBoxOpenId = '';
    const setBranchTextBoxOpen = (id) => {
      const nextId = id ? String(id) : '';
      if (__branchTextBoxOpenId === nextId) return;
      const prevId = __branchTextBoxOpenId;
      __branchTextBoxOpenId = nextId;
      try {
        if (prevId) {
          const prevNode = canvasWrap ? canvasWrap.querySelector(`[data-el="${CSS.escape(String(prevId))}"]`) : null;
          if (prevNode) prevNode.classList.remove('is-textbox-open');
        }
      } catch {}
      try {
        if (nextId) {
          const node = canvasWrap ? canvasWrap.querySelector(`[data-el="${CSS.escape(String(nextId))}"]`) : null;
          if (node) node.classList.add('is-textbox-open');
          // Try focus editable text
          const textEl = node ? node.querySelector('.sli-branch-text-svg') : null;
          if (textEl && typeof textEl.focus === 'function') {
            try { textEl.focus({ preventScroll: true }); } catch { try { textEl.focus(); } catch {} }
          }
        }
      } catch {}
    };

    function getPageCount() {
      return Array.isArray(design?.pages) ? design.pages.length : 1;
    }

    function getActivePageIndex() {
      const i = Number(design?.activePage);
      return Number.isFinite(i) ? clamp(i, 0, Math.max(0, getPageCount() - 1)) : 0;
    }

    function setActivePageIndex(nextIndex) {
      const n = clamp(Number(nextIndex) || 0, 0, Math.max(0, getPageCount() - 1));
      if (Number(design.activePage) === n) return;
      design.activePage = n;
      clearSelection();
      notifyUiChanged(false);
    }

    function ensurePagesAtLeastOne() {
      if (!Array.isArray(design.pages)) design.pages = [];
      if (!design.pages.length) design.pages.push(normalizePage({ id: uid('page'), elements: [] }, 0));
      if (!Number.isFinite(Number(design.activePage))) design.activePage = 0;
      design.activePage = clamp(Number(design.activePage) || 0, 0, Math.max(0, design.pages.length - 1));
    }

    function clonePageWithNewIds(page) {
      const p = (page && typeof page === 'object') ? page : {};
      const els = Array.isArray(p.elements) ? p.elements : [];
      const clonedEls = els.map((e) => {
        const c = deepClone(e);
        c.id = uid('el');
        return normalizeEl(c);
      }).filter(Boolean);
      return normalizePage({ id: uid('page'), name: p.name || '', elements: clonedEls }, 0);
    }

    function addPage() {
      ensurePagesAtLeastOne();
      const at = getActivePageIndex();
      const next = normalizePage({ id: uid('page'), elements: [] }, 0);
      design.pages.splice(at + 1, 0, next);
      design.activePage = at + 1;
      clearSelection();
      notifyUiChanged(false);
    }

    function duplicatePage() {
      ensurePagesAtLeastOne();
      const at = getActivePageIndex();
      const cur = design.pages[at];
      const next = clonePageWithNewIds(cur);
      design.pages.splice(at + 1, 0, next);
      design.activePage = at + 1;
      clearSelection();
      notifyUiChanged(false);
    }

    function deletePage() {
      ensurePagesAtLeastOne();
      if (design.pages.length <= 1) return;
      const at = getActivePageIndex();
      design.pages.splice(at, 1);
      design.activePage = clamp(at, 0, Math.max(0, design.pages.length - 1));
      clearSelection();
      notifyUiChanged(false);
    }

    // Make host focusable so keyboard shortcuts can be scoped safely.
    try {
      if (!hostEl.hasAttribute('tabindex')) hostEl.tabIndex = 0;
    } catch {}

    // SlideInfor Editor layout - Clean
    hostEl.innerHTML = `
      <div class="sli-ppt-root">
        <div class="sli-ppt-top">
          <div class="sli-ribbon" id="sliRibbon"></div>
        </div>
        <div class="sli-ppt-body">
          <div class="sli-ppt-canvas-area">
            <div class="sli-canvas-wrap" id="sliCanvasWrap"></div>
          </div>
        </div>
        <div class="sli-ppt-status">
          <div class="sli-status-left">
            <div class="sli-boundary-warn" id="sliBoundaryWarn" title="Có đối tượng vượt lề slide">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              <span id="sliBoundaryWarnText">Vượt lề</span>
            </div>
          </div>
          <div class="sli-status-right">
            <div class="sli-zoom-controls">
              <button type="button" class="sli-zoom-btn" id="sliZoomOut" title="Thu nhỏ">−</button>
              <input type="range" class="sli-zoom-slider" id="sliZoomRange" min="25" max="400" step="5" value="100" />
              <span class="sli-zoom-value" id="sliZoomValue">100%</span>
              <button type="button" class="sli-zoom-btn" id="sliZoomIn" title="Phóng to">+</button>
            </div>
          </div>
        </div>
      </div>
      <div class="sli-props" id="sliProps" style="display:none !important;"></div>
      <div class="sli-qpopup is-hidden" id="sliQuestionPopup" role="dialog" aria-label="Soạn câu hỏi"></div>
    `;

    const canvasWrap = hostEl.querySelector('#sliCanvasWrap');
    const propsEl = hostEl.querySelector('#sliProps');
    const ribbonEl = hostEl.querySelector('#sliRibbon');
    const qPopupEl = hostEl.querySelector('#sliQuestionPopup');
    const zoomValueEl = hostEl.querySelector('#sliZoomValue');
    const boundaryWarnEl = hostEl.querySelector('#sliBoundaryWarn');
    const boundaryWarnTextEl = hostEl.querySelector('#sliBoundaryWarnText');

    // Kiểm tra element vượt lề và hiển thị cảnh báo
    const checkBoundaryWarning = () => {
      try {
        if (!boundaryWarnEl) return;
        const stageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
        const stageW = Number(design?.stage?.width) || DEFAULT_STAGE.width;
        const els = Array.isArray(design?.elements) ? design.elements : [];
        let topOverflow = false;
        let bottomOverflow = false;
        for (const el of els) {
          if (el.locked || el.editorOnly) continue;
          const y = Number(el.y) || 0;
          const h = Number(el.h) || 0;
          if (y < 0) topOverflow = true;
          if (y + h > stageH) bottomOverflow = true;
        }
        if (topOverflow || bottomOverflow) {
          boundaryWarnEl.classList.add('is-visible');
          if (boundaryWarnTextEl) {
            if (topOverflow && bottomOverflow) boundaryWarnTextEl.textContent = 'Vượt lề trên+dưới';
            else if (topOverflow) boundaryWarnTextEl.textContent = 'Vượt lề trên';
            else boundaryWarnTextEl.textContent = 'Vượt lề dưới';
          }
        } else {
          boundaryWarnEl.classList.remove('is-visible');
        }
      } catch {}
    };

    // View zoom state: multiplies auto-fit scale
    const zoomOutBtn = hostEl.querySelector('#sliZoomOut');
    const zoomInBtn = hostEl.querySelector('#sliZoomIn');
    const zoomRange = hostEl.querySelector('#sliZoomRange');
    let viewScale = clamp(canvasWrap?.__sli_fitScale ?? 1, 0.25, 4.0);

    // Update zoom value display
    const updateZoomDisplay = () => {
      if (zoomValueEl) zoomValueEl.textContent = Math.round(viewScale * 100) + '%';
      if (zoomRange) zoomRange.value = String(Math.round(viewScale * 100));
    };

    const applyViewScale = () => {
      try {
        if (!canvasWrap) return;
        canvasWrap.__sli_fitScale = viewScale;
        updateZoomDisplay();
        SlideInfor.mountAutoFit(canvasWrap);
      } catch {}
    };

    try {
      if (zoomRange) {
        zoomRange.value = String(Math.round(viewScale * 100));
        zoomRange.addEventListener('input', () => {
          viewScale = clamp((Number(zoomRange.value) || 100) / 100, 0.25, 4.0);
          applyViewScale();
        });
      }
      if (zoomOutBtn) {
        zoomOutBtn.addEventListener('click', () => {
          viewScale = clamp(viewScale - 0.1, 0.25, 4.0);
          applyViewScale();
        });
      }
      if (zoomInBtn) {
        zoomInBtn.addEventListener('click', () => {
          viewScale = clamp(viewScale + 0.1, 0.25, 4.0);
          applyViewScale();
        });
      }
    } catch {}

    // Ctrl + mouse wheel: zoom slide background (override browser page zoom while over the canvas)
    try {
      const onWheel = (ev) => {
        try {
          if (!ev || !ev.ctrlKey) return;
          // Only when the wheel happens over the canvas area.
          if (!canvasWrap) return;
          const t = ev.target;
          if (t && canvasWrap.contains && !canvasWrap.contains(t)) return;

          // Prevent browser zoom.
          try { ev.preventDefault(); } catch {}
          try { ev.stopPropagation(); } catch {}

          const stage = canvasWrap.querySelector ? canvasWrap.querySelector('.sli-stage') : null;
          if (!stage) return;

          const dy = Number(ev.deltaY) || 0;
          // Smooth zoom for both mouse wheel and trackpad.
          const factor = Math.exp(-dy * 0.0015);

          const nextViewScale = clamp(viewScale * factor, 0.5, 2.0);
          if (Math.abs(nextViewScale - viewScale) < 1e-6) return;

          // Cursor position in host coordinates
          const hostRect = canvasWrap.getBoundingClientRect();
          const cx = (Number(ev.clientX) || 0) - (Number(hostRect.left) || 0);
          const cy = (Number(ev.clientY) || 0) - (Number(hostRect.top) || 0);

          const w = Number(stage.getAttribute('data-w')) || DEFAULT_STAGE.width;
          const h = Number(stage.getAttribute('data-h')) || DEFAULT_STAGE.height;
          const availW = canvasWrap.clientWidth;
          const availH = canvasWrap.clientHeight;
          if (!availW || !availH) {
            viewScale = nextViewScale;
            applyViewScale();
            return;
          }

          const base = Math.min(availW / w, availH / h);
          const s0 = base * clamp(viewScale, 0.5, 2.0);
          const s1 = base * clamp(nextViewScale, 0.5, 2.0);

          const centerTx0 = (availW - (w * s0)) / 2;
          const centerTy0 = (availH - (h * s0)) / 2;
          const panX0 = Number(canvasWrap.__sli_fitPanX) || 0;
          const panY0 = Number(canvasWrap.__sli_fitPanY) || 0;
          const tx0 = centerTx0 + panX0;
          const ty0 = centerTy0 + panY0;

          // Stage-space point under cursor before zoom
          const px = (cx - tx0) / (s0 || 1);
          const py = (cy - ty0) / (s0 || 1);

          // Desired translation after zoom so (px,py) stays under cursor
          const tx1 = cx - (px * s1);
          const ty1 = cy - (py * s1);

          const centerTx1 = (availW - (w * s1)) / 2;
          const centerTy1 = (availH - (h * s1)) / 2;

          let panX1 = tx1 - centerTx1;
          let panY1 = ty1 - centerTy1;

          // Keep pan within a reasonable range to avoid losing the stage completely.
          panX1 = clamp(panX1, -availW, availW);
          panY1 = clamp(panY1, -availH, availH);

          canvasWrap.__sli_fitPanX = panX1;
          canvasWrap.__sli_fitPanY = panY1;

          viewScale = nextViewScale;
          applyViewScale();
        } catch {}
      };

      if (canvasWrap && !canvasWrap.__sliWheelZoomBound) {
        canvasWrap.__sliWheelZoomBound = true;
        canvasWrap.addEventListener('wheel', onWheel, { passive: false });
      }
    } catch {}

    let __qPopupClosedForId = null;

    // Mindmap editor overlay (iframe) - created once per editor host.
    let __mmOverlay = null;
    let __mmFrame = null;
    let __mmEditingElId = '';
    let __mmEmitTimer = 0;
    let __mmClosing = false;
    let __mmCloseTimer = 0;
    // Inline edit mode: interact directly with presenter iframe inside the slide.
    let __mmInlineElId = '';
    let __mmInlineFrame = null;

    function scheduleMindmapEmit() {
      if (__mmEmitTimer) return;
      __mmEmitTimer = setTimeout(() => {
        __mmEmitTimer = 0;
        emitChange();
      }, 120);
    }

    function normalizeMindmapForEdit(mm) {
      const mm0 = (mm && typeof mm === 'object') ? mm : null;
      const center = String(mm0?.center ?? '').trim();
      const layout0 = String(mm0?.layout || '').toLowerCase();
      const layout = (layout0 === 'right' || layout0 === 'line') ? layout0 : 'balanced';
      const branches = Array.isArray(mm0?.branches) ? mm0.branches : [];
      const rawList = (typeof mm0?.rawList === 'string') ? mm0.rawList : '';
      const edgeBend = (mm0?.edgeBend && typeof mm0.edgeBend === 'object') ? mm0.edgeBend : undefined;
      const view0 = (mm0?.view && typeof mm0.view === 'object') ? mm0.view : null;
      const panX = view0 && Number.isFinite(Number(view0.panX)) ? Number(view0.panX) : undefined;
      const panY = view0 && Number.isFinite(Number(view0.panY)) ? Number(view0.panY) : undefined;
      const zoom = view0 && Number.isFinite(Number(view0.zoom)) ? clamp(Number(view0.zoom), 0.35, 3.0) : undefined;
      return {
        center,
        layout,
        branches,
        rawList,
        ...(edgeBend ? { edgeBend } : {}),
        ...(panX != null || panY != null || zoom != null
          ? { view: { ...(panX != null ? { panX } : {}), ...(panY != null ? { panY } : {}), ...(zoom != null ? { zoom } : {}) } }
          : {})
      };
    }

    function stripMmBulletPrefix(lineText) {
      const s = String(lineText || '');
      return s.replace(/^\s*(?:[-*•]+\s+|\d+[\.)]\s+)/, '');
    }

    function mmDetectIndentLevel(rawLine) {
      const line = String(rawLine || '');
      let i = 0;
      let tabs = 0;
      let spaces = 0;
      while (i < line.length) {
        const ch = line[i];
        if (ch === '\t') {
          tabs += 1;
          i += 1;
          continue;
        }
        if (ch === ' ') {
          spaces += 1;
          i += 1;
          continue;
        }
        break;
      }
      return tabs + Math.floor(spaces / 4);
    }

    function mmTrimIndent(rawLine) {
      const line = String(rawLine || '');
      return line.replace(/^[\t ]+/, '');
    }

    function mmWrapSelectionWith(textarea, left, right, onChange) {
      if (!textarea) return;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = String(textarea.value || '');
      if (start == null || end == null) return;
      const selected = value.slice(start, end);
      textarea.value = value.slice(0, start) + left + selected + right + value.slice(end);
      textarea.focus();
      textarea.selectionStart = start + left.length;
      textarea.selectionEnd = end + left.length;
      try { onChange && onChange(); } catch {}
    }

    function mmGetSelectedLineRange(textarea) {
      const value = String(textarea?.value || '');
      const start = textarea?.selectionStart || 0;
      const end = textarea?.selectionEnd || 0;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineEndIdx = value.indexOf('\n', end);
      const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
      return { lineStart, lineEnd };
    }

    function mmIndentSelection(textarea, onChange) {
      if (!textarea) return;
      const value = String(textarea.value || '');
      const { lineStart, lineEnd } = mmGetSelectedLineRange(textarea);
      const before = value.slice(0, lineStart);
      const block = value.slice(lineStart, lineEnd);
      const after = value.slice(lineEnd);
      const indented = block.split('\n').map((ln) => ('\t' + ln)).join('\n');
      textarea.value = before + indented + after;
      textarea.selectionStart = (textarea.selectionStart || 0) + 1;
      textarea.selectionEnd = (textarea.selectionEnd || 0) + 1;
      try { onChange && onChange(); } catch {}
    }

    function mmOutdentSelection(textarea, onChange) {
      if (!textarea) return;
      const value = String(textarea.value || '');
      const { lineStart, lineEnd } = mmGetSelectedLineRange(textarea);
      const before = value.slice(0, lineStart);
      const block = value.slice(lineStart, lineEnd);
      const after = value.slice(lineEnd);

      const lines = block.split('\n');
      let removed = 0;
      const outdented = lines.map((ln) => {
        if (ln.startsWith('\t')) { removed += 1; return ln.slice(1); }
        if (ln.startsWith('    ')) { removed += 1; return ln.slice(4); }
        if (ln.startsWith('  ')) { removed += 1; return ln.slice(2); }
        if (ln.startsWith(' ')) { removed += 1; return ln.slice(1); }
        return ln;
      }).join('\n');

      textarea.value = before + outdented + after;
      textarea.selectionStart = Math.max(lineStart, (textarea.selectionStart || 0) - removed);
      textarea.selectionEnd = Math.max(lineStart, (textarea.selectionEnd || 0) - removed);
      try { onChange && onChange(); } catch {}
    }

    function mmReduceIndentPrefix(prefix) {
      const s = String(prefix || '');
      if (!s) return '';
      if (s.endsWith('\t')) return s.slice(0, -1);
      if (s.endsWith('    ')) return s.slice(0, -4);
      if (s.endsWith('  ')) return s.slice(0, -2);
      if (s.endsWith(' ')) return s.slice(0, -1);
      return s.slice(0, -1);
    }

    function mmHandleEnterIndent(textarea, onChange) {
      if (!textarea) return;
      const value = String(textarea.value || '');
      const start = textarea.selectionStart ?? 0;
      const end = textarea.selectionEnd ?? start;

      const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const nextNl = value.indexOf('\n', start);
      const lineEnd = nextNl === -1 ? value.length : nextNl;
      const line = value.slice(lineStart, lineEnd);

      const m = line.match(/^[\t ]+/);
      const indent = m ? m[0] : '';
      const content = String(line.slice(indent.length) || '').trim();

      if (!content && indent) {
        const reduced = mmReduceIndentPrefix(indent);
        const newLine = reduced + line.slice(indent.length);
        textarea.value = value.slice(0, lineStart) + newLine + value.slice(lineEnd);
        const pos = lineStart + reduced.length;
        textarea.selectionStart = pos;
        textarea.selectionEnd = pos;
        try { onChange && onChange(); } catch {}
        return;
      }

      const insert = `\n${indent}`;
      textarea.value = value.slice(0, start) + insert + value.slice(end);
      const pos = start + insert.length;
      textarea.selectionStart = pos;
      textarea.selectionEnd = pos;
      try { onChange && onChange(); } catch {}
    }

    function parseOutlineToMindmap(rawOutlineText, baseMm) {
      const base = normalizeMindmapForEdit(baseMm);
      const text = String(rawOutlineText || '').replace(/\r\n/g, '\n');
      const lines = text.split('\n');

      const items = [];
      for (const rawLine of lines) {
        const trimmed = mmTrimIndent(rawLine);
        const content0 = stripMmBulletPrefix(trimmed).trimEnd();
        const raw = String(content0 || '').replace(/\\n/g, '\n');
        const content = raw.replace(/\u200b/g, '').trim() || (raw.includes('\u200b') ? '\u200b' : '');
        if (!content) continue;
        if (/^\|+$/.test(content)) continue;
        const level = clamp(mmDetectIndentLevel(rawLine), 0, 50);
        items.push({ level, text: content });
      }

      if (!items.length) {
        // If user cleared input, keep existing content but persist rawList.
        return { ...base, rawList: text };
      }

      const center = String(items[0].text || '').trim();
      const root = { level: -1, node: { text: '__root__', children: [] } };
      const stack = [root];

      for (const it of items.slice(1)) {
        while (stack.length > 1 && stack[stack.length - 1].level >= it.level) stack.pop();
        const parent = stack[stack.length - 1];
        const node = { text: it.text, children: [] };
        parent.node.children.push(node);
        stack.push({ level: it.level, node });
      }

      const topLevel = root.node.children || [];
      const branches = topLevel.map((n, idx) => {
        let side = (idx % 2 === 0) ? 'right' : 'left';
        let text0 = String(n.text || '').trim();
        const m = text0.match(/^\s*([RrLl])\s*:\s*(.+)$/);
        if (m) {
          side = (String(m[1]).toLowerCase() === 'l') ? 'left' : 'right';
          text0 = String(m[2] || '').trim();
        }
        return {
          side,
          text: text0,
          children: Array.isArray(n.children) ? n.children.map((c) => ({ text: String(c?.text || '').trim(), children: Array.isArray(c?.children) ? c.children : [] })) : []
        };
      }).filter((b) => b.text || (b.children && b.children.length));

      const out = {
        ...base,
        center: center || base.center,
        branches,
        rawList: text
      };

      // Keep layout/view from current design; outline only affects structure.
      return out;
    }

    function mindmapToOutline(mm) {
      const mm0 = (mm && typeof mm === 'object') ? mm : null;
      const center = String(mm0?.center || '').trim();
      const branches = Array.isArray(mm0?.branches) ? mm0.branches : [];
      const lines = [];
      if (center) lines.push(center);

      const walk = (node, depth, sidePrefix) => {
        const indent = '\t'.repeat(depth);
        const text = String(node?.text || '').trim();
        if (!text) return;
        lines.push(`${indent}${sidePrefix || ''}${text}`);
        if (Array.isArray(node?.children)) {
          node.children.forEach((child) => walk(child, depth + 1, ''));
        }
      };

      branches.forEach((br) => {
        const side = String(br?.side || '').toLowerCase();
        const prefix = side === 'left' ? 'L: ' : (side === 'right' ? 'R: ' : '');
        walk(br, 1, prefix);
      });

      return lines.join('\n');
    }

    function outlineToPreviewHtml(rawText) {
      const text = String(rawText || '').replace(/\r\n/g, '\n');
      const lines = text.split('\n');
      let firstFound = false;
      const out = [];

      for (const line of lines) {
        const trimmed = mmTrimIndent(line);
        const content0 = stripMmBulletPrefix(trimmed).trimEnd();
        const content = String(content0 || '').trim();
        if (!content) {
          out.push('<div class="sli-mm-outline-line empty">&nbsp;</div>');
          continue;
        }

        let level = clamp(mmDetectIndentLevel(line), 0, 6);
        if (!firstFound) {
          level = 0;
          firstFound = true;
        }

        out.push(`<div class="sli-mm-outline-line lvl-${level}">${escapeHtml(content)}</div>`);
      }

      return out.join('');
    }

    function requestSaveLessonNow() {
      try {
        if (window.saveLessonData && typeof window.saveLessonData === 'function') {
          window.saveLessonData();
          return;
        }
      } catch {}
      try {
        window.dispatchEvent(new CustomEvent('sli:requestSaveLesson', { detail: { source: 'mindmap' } }));
      } catch {}
    }

    function applyMindmapEdit(mm, edit) {
      const mm0 = normalizeMindmapForEdit(mm);
      const op = String(edit?.op || '');

      const branches = Array.isArray(mm0.branches) ? mm0.branches : [];
      const finalize = () => {
        mm0.branches = branches;
        mm0.rawList = mindmapToOutline(mm0);
        return mm0;
      };

      const getBranch = (bi) => {
        const i = Number(bi);
        if (!Number.isFinite(i) || i < 0 || i >= branches.length) return null;
        return branches[i];
      };

      const getNodeByPath = (path) => {
        const p = Array.isArray(path) ? path.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : [];
        if (!p.length) return null;
        const b = getBranch(p[0]);
        if (!b) return null;
        if (p.length === 1) return { kind: 'branch', node: b, branchIndex: p[0] };
        let cur = b;
        for (let i = 1; i < p.length; i++) {
          const idx = p[i];
          const arr = Array.isArray(cur.children) ? cur.children : [];
          if (idx < 0 || idx >= arr.length) return null;
          cur = arr[idx];
        }
        return { kind: 'node', node: cur, branchIndex: p[0] };
      };

      const getParentArrayAndIndex = (path) => {
        const p = Array.isArray(path) ? path.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : [];
        if (p.length < 2) return null;
        const b = getBranch(p[0]);
        if (!b) return null;
        let cur = b;
        for (let i = 1; i < p.length - 1; i++) {
          const idx = p[i];
          const arr = Array.isArray(cur.children) ? cur.children : [];
          if (idx < 0 || idx >= arr.length) return null;
          cur = arr[idx];
        }
        const parentArr = Array.isArray(cur.children) ? cur.children : [];
        const lastIdx = p[p.length - 1];
        return { parentArr, lastIdx, branchIndex: p[0] };
      };

      if (op === 'setCenterText') {
        mm0.center = String(edit?.text || '').trim();
        return finalize();
      }

      if (op === 'setNodeText') {
        const hit = getNodeByPath(edit?.path);
        if (hit && hit.node) hit.node.text = String(edit?.text || '').trim();
        return finalize();
      }

      if (op === 'addChild') {
        const hit = getNodeByPath(edit?.path);
        const text = String(edit?.text || '').trim();
        if (!hit || !hit.node || !text) return finalize();
        if (!Array.isArray(hit.node.children)) hit.node.children = [];
        hit.node.children.push({ text, children: [] });
        return finalize();
      }

      if (op === 'deleteNode') {
        const p = Array.isArray(edit?.path) ? edit.path : null;
        if (!p || !p.length) return finalize();
        if (p.length === 1) {
          const bi = Number(p[0]);
          if (Number.isFinite(bi) && bi >= 0 && bi < branches.length) branches.splice(bi, 1);
          mm0.branches = branches;
          return finalize();
        }
        const slot = getParentArrayAndIndex(p);
        if (!slot) return finalize();
        const { parentArr, lastIdx } = slot;
        if (lastIdx >= 0 && lastIdx < parentArr.length) parentArr.splice(lastIdx, 1);
        return finalize();
      }

      if (op === 'moveSubtree') {
        const srcPath = Array.isArray(edit?.srcPath) ? edit.srcPath : null;
        const dstPath = Array.isArray(edit?.dstPath) ? edit.dstPath : null;
        if (!srcPath || !dstPath) return finalize();
        if (Number(srcPath[0]) !== Number(dstPath[0])) return finalize();
        if (srcPath.length < 2) return finalize();

        const srcSlot = getParentArrayAndIndex(srcPath);
        const dstHit = getNodeByPath(dstPath);
        if (!srcSlot || !dstHit || !dstHit.node) return finalize();
        const { parentArr, lastIdx } = srcSlot;
        if (lastIdx < 0 || lastIdx >= parentArr.length) return finalize();
        const moved = parentArr.splice(lastIdx, 1)[0];
        if (!moved) return finalize();
        if (!Array.isArray(dstHit.node.children)) dstHit.node.children = [];
        dstHit.node.children.push(moved);
        return finalize();
      }

      if (op === 'setEdgeBend') {
        const key = String(edit?.key || '').trim();
        const bend = (edit?.bend && typeof edit.bend === 'object') ? edit.bend : null;
        if (key && bend) {
          if (!mm0.edgeBend || typeof mm0.edgeBend !== 'object') mm0.edgeBend = {};
          mm0.edgeBend[key] = bend;
        }
        return finalize();
      }

      if (op === 'setBranchDy') {
        const bi = Number(edit?.branchIndex);
        const b = getBranch(bi);
        if (b) b.manualDy = Number(edit?.manualDy) || 0;
        return finalize();
      }

      if (op === 'setNodeDy') {
        const hit = getNodeByPath(edit?.path);
        if (hit && hit.node) hit.node.manualDy = Number(edit?.manualDy) || 0;
        return finalize();
      }

      if (op === 'setNodeBox') {
        const hit = getNodeByPath(edit?.path);
        const box = (edit?.box && typeof edit.box === 'object') ? edit.box : null;
        if (hit && hit.node && box) {
          const w = Number(box.w);
          const h = Number(box.h);
          hit.node.box = {
            ...(Number.isFinite(w) ? { w: clamp(Math.round(w), 60, 1200) } : {}),
            ...(Number.isFinite(h) ? { h: clamp(Math.round(h), 24, 420) } : {})
          };
        }
        return finalize();
      }

      if (op === 'setView') {
        const v0 = (edit?.view && typeof edit.view === 'object') ? edit.view : null;
        if (v0) {
          const panX = Number(v0.panX);
          const panY = Number(v0.panY);
          const zoom = Number(v0.zoom);
          mm0.view = {
            ...(Number.isFinite(panX) ? { panX } : {}),
            ...(Number.isFinite(panY) ? { panY } : {}),
            ...(Number.isFinite(zoom) ? { zoom: clamp(zoom, 0.35, 3.0) } : {})
          };
        }
        return finalize();
      }

      return finalize();
    }

    function bindMindmapInlineMessaging() {
      if (hostEl.__sliMmInlineMsgBound) return;
      hostEl.__sliMmInlineMsgBound = true;
      window.addEventListener('message', (ev) => {
        const data = ev && ev.data;
        if (!data || typeof data !== 'object') return;
        const t = String(data.type || '');
        if (!__mmInlineElId || !__mmInlineFrame || !__mmInlineFrame.contentWindow) return;
        if (ev.source !== __mmInlineFrame.contentWindow) return;
        const el = getSelectedEl(design, __mmInlineElId);
        if (!el || String(el.type) !== 'mindmap' || el.locked) return;

        if (t === 'mindmap:layout') {
          const lm = String(data.layout || '').toLowerCase();
          el.mindmap = normalizeMindmapForEdit(el.mindmap);
          el.mindmap.layout = (lm === 'right' || lm === 'line') ? lm : 'balanced';
          scheduleMindmapEmit();
          return;
        }
        if (t === 'mindmap:edit') {
          el.mindmap = applyMindmapEdit(el.mindmap, data);
          scheduleMindmapEmit();
          return;
        }
      });
    }

    function enterInlineMindmapEdit(elId) {
      const id = String(elId || '');
      const el = getSelectedEl(design, id);
      if (!el || String(el.type) !== 'mindmap' || el.locked) return;
      const node = canvasWrap ? canvasWrap.querySelector(`[data-el="${CSS.escape(String(id))}"]`) : null;
      const frame = node ? node.querySelector('iframe.sli-mindmap-frame') : null;
      if (!node || !frame || !frame.contentWindow) return;

      bindMindmapInlineMessaging();
      __mmInlineElId = id;
      __mmInlineFrame = frame;
      try { node.classList.add('is-mm-editing'); } catch {}

      // Popup outline đã được show từ setSelected, chỉ cần đảm bảo nó đang hiển thị
      if (!__mmOutlinePopup || __mmOutlineElId !== id) {
        showMindmapOutlinePopup(id, node);
      }

      try {
        frame.contentWindow.postMessage({
          type: 'mindmap:present',
          mindmap: normalizeMindmapForEdit(el.mindmap),
          step: 999999,
          mode: 'editor',
          interactive: true,
          rootAlign: 'left'
        }, '*');
      } catch {}
    }

    // Global outline popup reference
    let __mmOutlinePopup = null;
    let __mmOutlineElId = '';

    function showMindmapOutlinePopup(elId, node) {
      hideMindmapOutlinePopup();
      const el = getSelectedEl(design, elId);
      if (!el || String(el.type) !== 'mindmap') return;

      const mm = normalizeMindmapForEdit(el.mindmap);
      let outlineText = String(mm.rawList || '').trim();
      if (!outlineText) {
        outlineText = mindmapToOutline(mm);
      }

      // Position calculations
      const rect = node.getBoundingClientRect();
      const stageRect = canvasWrap ? canvasWrap.getBoundingClientRect() : { left: 0, top: 0 };
      const mmLeft = rect.left - stageRect.left;
      const mmTop = rect.top - stageRect.top;
      const mmWidth = rect.width;
      const mmHeight = rect.height;

      const frame = node.querySelector('iframe.sli-mindmap-frame');
      // Ẩn toolbar trong iframe
      if (frame && frame.contentWindow) {
        try { frame.contentWindow.postMessage({ type: 'mindmap:hideOverlay' }, '*'); } catch {}
      }

      // ======= POPUP danh sách phân cấp BÊN NGOÀI lề trái =======
      const popupWidth = 260;
      const popup = document.createElement('div');
      popup.className = 'sli-mm-outline-popup';
      popup.setAttribute('data-sli-ui', '1');
      popup.innerHTML = `
        <div class="sli-mm-outline-head">
          <span>📋 Danh sách phân cấp</span>
          <div class="sli-mm-outline-zoom">
            <button type="button" class="sli-mm-outline-mode-btn active" data-mode="list" title="Chế độ kéo thả">⋮⋮</button>
            <button type="button" class="sli-mm-outline-mode-btn" data-mode="text" title="Chế độ chọn text">📝</button>
            <button type="button" class="sli-mm-outline-copy-btn" title="Sao chép tất cả">📋 Copy</button>
            <button type="button" class="sli-mm-outline-zoom-btn" data-zoom="-" title="Thu nhỏ">−</button>
            <span class="sli-mm-outline-zoom-label">100%</span>
            <button type="button" class="sli-mm-outline-zoom-btn" data-zoom="+" title="Phóng to">+</button>
            <button type="button" class="sli-mm-outline-close" title="Đóng">×</button>
          </div>
        </div>
        <div class="sli-mm-outline-list"></div>
        <textarea class="sli-mm-outline-textarea" placeholder="Dòng 1 = tâm, các dòng sau dùng Tab để phân cấp..."></textarea>
        <div class="sli-mm-outline-hint">⋮⋮ = kéo thả | 📝 = soạn như Word | Ctrl+A chọn tất cả</div>
        <div class="sli-mm-outline-resize resize-e" data-resize="e"></div>
        <div class="sli-mm-outline-resize resize-s" data-resize="s"></div>
        <div class="sli-mm-outline-resize resize-se" data-resize="se"></div>
        <div class="sli-mm-outline-resize resize-w" data-resize="w"></div>
        <div class="sli-mm-outline-resize resize-n" data-resize="n"></div>
      `;
      
      // Đặt popup bên ngoài, bên trái của mindmap (không chồng lên)
      const popupLeft = Math.max(0, mmLeft - popupWidth - 10);
      popup.style.cssText = `
        --mm-outline-zoom: 1;
        position: absolute;
        left: ${popupLeft}px;
        top: ${mmTop}px;
        width: ${popupWidth}px;
        height: ${Math.min(mmHeight, 400)}px;
        min-width: 180px;
        min-height: 150px;
        z-index: 200;
        display: flex;
        flex-direction: column;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        box-shadow: 4px 0 16px rgba(15,23,42,0.15);
        overflow: visible;
      `;

      if (canvasWrap) {
        canvasWrap.appendChild(popup);
      } else {
        document.body.appendChild(popup);
      }
      __mmOutlinePopup = popup;
      __mmOutlineElId = elId;

      // Event handlers
      const closeBtn = popup.querySelector('.sli-mm-outline-close');
      const listEl = popup.querySelector('.sli-mm-outline-list');
      const zoomLabel = popup.querySelector('.sli-mm-outline-zoom-label');
      const zoomBtns = popup.querySelectorAll('.sli-mm-outline-zoom-btn');

      if (closeBtn) {
        closeBtn.addEventListener('click', () => hideMindmapOutlinePopup());
      }

      // Parse outline text to array of {level, text}
      const parseOutlineLines = (raw) => {
        const text = String(raw || '').replace(/\r\n/g, '\n');
        const lines = text.split('\n');
        const result = [];
        let firstFound = false;
        for (const line of lines) {
          const trimmed = mmTrimIndent(line);
          const content = stripMmBulletPrefix(trimmed).trim();
          if (!content) continue;
          let level = clamp(mmDetectIndentLevel(line), 0, 6);
          if (!firstFound) { level = 0; firstFound = true; }
          result.push({ level, text: content });
        }
        return result;
      };

      // Convert array back to outline text
      const linesToOutline = (items) => {
        return items.map((it, idx) => {
          const tabs = idx === 0 ? '' : '\t'.repeat(it.level);
          return tabs + it.text;
        }).join('\n');
      };

      // Render list items
      const renderList = () => {
        if (!listEl) return;
        const items = listEl.__items || [];
        listEl.innerHTML = '';
        items.forEach((it, idx) => {
          const div = document.createElement('div');
          div.className = 'sli-mm-outline-item';
          div.draggable = true;
          div.dataset.idx = String(idx);
          
          // Level-based styling
          const lvlClass = `lvl-${clamp(it.level, 0, 6)}`;
          const marginLeft = idx === 0 ? 0 : it.level * 12;
          
          div.innerHTML = `
            <span class="drag-handle" title="Kéo để di chuyển">⋮⋮</span>
            <input type="text" class="item-text sli-mm-outline-line ${lvlClass}" value="${escapeHtml(it.text)}" style="margin-left:${marginLeft}px">
            <div class="indent-btns">
              <button type="button" class="indent-btn" data-dir="-1" title="Giảm cấp (Shift+Tab)">◀</button>
              <button type="button" class="indent-btn" data-dir="1" title="Tăng cấp (Tab)">▶</button>
            </div>
          `;
          listEl.appendChild(div);
        });
      };

      // Apply changes to mindmap
      let applyTimer = null;
      const applyChanges = () => {
        const curEl = getSelectedEl(design, __mmOutlineElId);
        if (!curEl || String(curEl.type) !== 'mindmap' || curEl.locked) return;
        const items = listEl.__items || [];
        const outlineStr = linesToOutline(items);
        const prev = normalizeMindmapForEdit(curEl.mindmap);
        const next = parseOutlineToMindmap(outlineStr, prev);
        next.layout = prev.layout;
        if (prev.view) next.view = prev.view;
        if (prev.edgeBend) next.edgeBend = prev.edgeBend;
        curEl.mindmap = next;
        try { SlideInfor.mountMindmaps(canvasWrap, design, { mode: 'editor', pageIndex: Number(design.activePage) || 0 }); } catch {}
        scheduleMindmapEmit();
      };

      const scheduleApply = () => {
        if (applyTimer) clearTimeout(applyTimer);
        applyTimer = setTimeout(applyChanges, 200);
      };

      // Initialize list
      if (listEl) {
        listEl.__items = parseOutlineLines(outlineText);
        renderList();

        // Drag & Drop
        let dragIdx = -1;
        
        listEl.addEventListener('dragstart', (e) => {
          const item = e.target.closest('.sli-mm-outline-item');
          if (!item) return;
          dragIdx = parseInt(item.dataset.idx, 10);
          item.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(dragIdx));
        });

        listEl.addEventListener('dragend', (e) => {
          const item = e.target.closest('.sli-mm-outline-item');
          if (item) item.classList.remove('dragging');
          listEl.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
          dragIdx = -1;
        });

        listEl.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const item = e.target.closest('.sli-mm-outline-item');
          if (!item) return;
          listEl.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
          item.classList.add('drag-over');
        });

        listEl.addEventListener('dragleave', (e) => {
          const item = e.target.closest('.sli-mm-outline-item');
          if (item) item.classList.remove('drag-over');
        });

        listEl.addEventListener('drop', (e) => {
          e.preventDefault();
          const targetItem = e.target.closest('.sli-mm-outline-item');
          if (!targetItem) return;
          const targetIdx = parseInt(targetItem.dataset.idx, 10);
          listEl.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
          
          if (dragIdx < 0 || dragIdx === targetIdx) return;
          
          const items = listEl.__items || [];
          const movedItem = items[dragIdx];
          if (!movedItem) return;
          
          // Di chuyển item (không cho di chuyển chủ đề - index 0)
          if (dragIdx === 0) return;
          
          items.splice(dragIdx, 1);
          const insertIdx = targetIdx > dragIdx ? targetIdx : targetIdx;
          items.splice(insertIdx, 0, movedItem);
          
          listEl.__items = items;
          renderList();
          scheduleApply();
        });

        // Text input changes
        listEl.addEventListener('input', (e) => {
          const input = e.target.closest('.item-text');
          if (!input) return;
          const item = input.closest('.sli-mm-outline-item');
          if (!item) return;
          const idx = parseInt(item.dataset.idx, 10);
          const items = listEl.__items || [];
          if (items[idx]) {
            items[idx].text = input.value;
            scheduleApply();
          }
        });

        // Indent buttons
        listEl.addEventListener('click', (e) => {
          const btn = e.target.closest('.indent-btn');
          if (!btn) return;
          const item = btn.closest('.sli-mm-outline-item');
          if (!item) return;
          const idx = parseInt(item.dataset.idx, 10);
          if (idx === 0) return; // Cannot indent topic
          
          const dir = parseInt(btn.dataset.dir, 10) || 0;
          const items = listEl.__items || [];
          if (items[idx]) {
            items[idx].level = clamp(items[idx].level + dir, 1, 6);
            renderList();
            scheduleApply();
          }
        });

        // Keyboard shortcuts (Tab/Shift+Tab for indent)
        listEl.addEventListener('keydown', (e) => {
          if (e.key !== 'Tab') return;
          const input = e.target.closest('.item-text');
          if (!input) return;
          e.preventDefault();
          const item = input.closest('.sli-mm-outline-item');
          if (!item) return;
          const idx = parseInt(item.dataset.idx, 10);
          if (idx === 0) return;
          
          const dir = e.shiftKey ? -1 : 1;
          const items = listEl.__items || [];
          if (items[idx]) {
            items[idx].level = clamp(items[idx].level + dir, 1, 6);
            renderList();
            // Re-focus input
            const newInput = listEl.querySelector(`[data-idx="${idx}"] .item-text`);
            if (newInput) newInput.focus();
            scheduleApply();
          }
        });

        // Enter to add new item
        listEl.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          const input = e.target.closest('.item-text');
          if (!input) return;
          e.preventDefault();
          const item = input.closest('.sli-mm-outline-item');
          if (!item) return;
          const idx = parseInt(item.dataset.idx, 10);
          const items = listEl.__items || [];
          const currentLevel = items[idx] ? items[idx].level : 1;
          const newItem = { level: currentLevel, text: '' };
          items.splice(idx + 1, 0, newItem);
          listEl.__items = items;
          renderList();
          // Focus new item
          const newInput = listEl.querySelector(`[data-idx="${idx + 1}"] .item-text`);
          if (newInput) newInput.focus();
          scheduleApply();
        });

        // Backspace to delete empty item
        listEl.addEventListener('keydown', (e) => {
          if (e.key !== 'Backspace') return;
          const input = e.target.closest('.item-text');
          if (!input || input.value) return;
          const item = input.closest('.sli-mm-outline-item');
          if (!item) return;
          const idx = parseInt(item.dataset.idx, 10);
          if (idx === 0) return; // Cannot delete topic
          e.preventDefault();
          const items = listEl.__items || [];
          items.splice(idx, 1);
          listEl.__items = items;
          renderList();
          // Focus previous item
          const prevInput = listEl.querySelector(`[data-idx="${Math.max(0, idx - 1)}"] .item-text`);
          if (prevInput) prevInput.focus();
          scheduleApply();
        });
      }

      // Zoom controls
      const setZoom = (next) => {
        const z = clamp(Number(next) || 1, 0.7, 1.8);
        popup.style.setProperty('--mm-outline-zoom', String(z));
        if (zoomLabel) zoomLabel.textContent = `${Math.round(z * 100)}%`;
      };
      if (zoomBtns) {
        zoomBtns.forEach((btn) => {
          btn.addEventListener('click', () => {
            const cur = parseFloat(getComputedStyle(popup).getPropertyValue('--mm-outline-zoom')) || 1;
            const dir = btn.getAttribute('data-zoom') === '+' ? 0.1 : -0.1;
            setZoom(cur + dir);
          });
        });
      }

      // Resize handling
      const resizeHandles = popup.querySelectorAll('.sli-mm-outline-resize');
      resizeHandles.forEach((handle) => {
        handle.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const dir = handle.dataset.resize || '';
          const startX = e.clientX;
          const startY = e.clientY;
          const startW = popup.offsetWidth;
          const startH = popup.offsetHeight;
          const startL = popup.offsetLeft;
          const startT = popup.offsetTop;
          const minW = 180;
          const minH = 150;

          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;

            if (dir.includes('e')) {
              popup.style.width = Math.max(minW, startW + dx) + 'px';
            }
            if (dir.includes('w')) {
              const newW = Math.max(minW, startW - dx);
              popup.style.width = newW + 'px';
              popup.style.left = (startL + startW - newW) + 'px';
            }
            if (dir.includes('s')) {
              popup.style.height = Math.max(minH, startH + dy) + 'px';
            }
            if (dir.includes('n')) {
              const newH = Math.max(minH, startH - dy);
              popup.style.height = newH + 'px';
              popup.style.top = (startT + startH - newH) + 'px';
            }
          };

          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
          };

          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
      });

      // Drag to move popup (by header)
      const headEl = popup.querySelector('.sli-mm-outline-head');
      if (headEl) {
        headEl.style.cursor = 'move';
        headEl.addEventListener('mousedown', (e) => {
          if (e.target.closest('button')) return; // Don't drag when clicking buttons
          e.preventDefault();
          const startX = e.clientX;
          const startY = e.clientY;
          const startL = popup.offsetLeft;
          const startT = popup.offsetTop;

          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            popup.style.left = (startL + dx) + 'px';
            popup.style.top = (startT + dy) + 'px';
          };

          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
          };

          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
      }

      // Mode toggle (list vs text)
      const modeBtns = popup.querySelectorAll('.sli-mm-outline-mode-btn');
      const textareaEl = popup.querySelector('.sli-mm-outline-textarea');
      
      // Timer for textarea changes
      let textareaApplyTimer = null;
      const applyTextareaChanges = () => {
        if (!textareaEl || !listEl) return;
        const items = parseOutlineLines(textareaEl.value);
        listEl.__items = items;
        // Also apply to mindmap
        const curEl = getSelectedEl(design, __mmOutlineElId);
        if (!curEl || String(curEl.type) !== 'mindmap' || curEl.locked) return;
        const outlineStr = textareaEl.value;
        const prev = normalizeMindmapForEdit(curEl.mindmap);
        const next = parseOutlineToMindmap(outlineStr, prev);
        next.layout = prev.layout;
        if (prev.view) next.view = prev.view;
        if (prev.edgeBend) next.edgeBend = prev.edgeBend;
        curEl.mindmap = next;
        try { SlideInfor.mountMindmaps(canvasWrap, design, { mode: 'editor', pageIndex: Number(design.activePage) || 0 }); } catch {}
        scheduleMindmapEmit();
      };
      
      const scheduleTextareaApply = () => {
        if (textareaApplyTimer) clearTimeout(textareaApplyTimer);
        textareaApplyTimer = setTimeout(applyTextareaChanges, 400);
      };
      
      // Listen for textarea edits
      if (textareaEl) {
        textareaEl.addEventListener('input', scheduleTextareaApply);
      }
      
      modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.mode;
          modeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
          popup.classList.toggle('text-mode', mode === 'text');
          
          if (mode === 'text' && textareaEl && listEl) {
            // Sync list to textarea
            const items = listEl.__items || [];
            textareaEl.value = linesToOutline(items);
            textareaEl.focus();
            textareaEl.select();
          } else if (mode === 'list' && textareaEl && listEl) {
            // Sync textarea back to list
            const items = parseOutlineLines(textareaEl.value);
            listEl.__items = items;
            renderList();
          }
        });
      });

      // Copy button
      const copyBtn = popup.querySelector('.sli-mm-outline-copy-btn');
      if (copyBtn && listEl) {
        copyBtn.addEventListener('click', async () => {
          const items = listEl.__items || [];
          const text = linesToOutline(items);
          try {
            await navigator.clipboard.writeText(text);
            copyBtn.textContent = '✓ Đã copy';
            copyBtn.classList.add('copied');
            setTimeout(() => {
              copyBtn.textContent = '📋 Copy';
              copyBtn.classList.remove('copied');
            }, 1500);
          } catch (err) {
            // Fallback: select textarea
            if (textareaEl) {
              textareaEl.value = text;
              popup.classList.add('text-mode');
              modeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === 'text'));
              textareaEl.focus();
              textareaEl.select();
            }
          }
        });
      }
    }

    function hideMindmapOutlinePopup() {
      if (__mmOutlinePopup) {
        try { __mmOutlinePopup.remove(); } catch {}
        __mmOutlinePopup = null;
        __mmOutlineElId = '';
      }
    }

    function exitInlineMindmapEdit(elId) {
      const id = String(elId || __mmInlineElId || '');
      if (!id) return;
      hideMindmapOutlinePopup(); // Đóng popup outline khi thoát edit
      const node = canvasWrap ? canvasWrap.querySelector(`[data-el="${CSS.escape(String(id))}"]`) : null;
      const frame = node ? node.querySelector('iframe.sli-mindmap-frame') : null;
      try { if (node) node.classList.remove('is-mm-editing'); } catch {}
      try {
        const el = getSelectedEl(design, id);
        if (el && String(el.type) === 'mindmap' && frame && frame.contentWindow) {
          frame.contentWindow.postMessage({
            type: 'mindmap:present',
            mindmap: normalizeMindmapForEdit(el.mindmap),
            step: 999999,
            mode: 'editor',
            interactive: false,
            rootAlign: 'left'
          }, '*');
        }
      } catch {}
      if (__mmInlineElId === id) {
        __mmInlineElId = '';
        __mmInlineFrame = null;
      }
    }

    function ensureMindmapOverlay() {
      if (__mmOverlay && __mmFrame) return;
      const ov = document.createElement('div');
      ov.className = 'sli-mm-overlay';
      ov.setAttribute('data-sli-ui', '1');
      ov.innerHTML = `
        <div class="sli-mm-dialog" role="dialog" aria-label="Mindmap editor">
          <div class="sli-mm-head">
            <div class="sli-mm-title">Bản đồ tư duy</div>
            <div class="sli-mm-actions">
              <button type="button" class="sli-mm-btn" data-sli-mm-save="1">Lưu</button>
              <button type="button" class="sli-mm-btn" data-sli-mm-close="1">Đóng</button>
            </div>
          </div>
          <div class="sli-mm-body">
            <iframe class="sli-mm-iframe" title="Mindmap Editor" src="/modules/mindmap/mindmap-editor.html"></iframe>
          </div>
        </div>
      `;
      document.body.appendChild(ov);
      const fr = ov.querySelector('iframe');
      const closeBtn = ov.querySelector('[data-sli-mm-close="1"]');
      const saveBtn = ov.querySelector('[data-sli-mm-save="1"]');

      let __mmSaving = false;
      let __mmSaveTimer = 0;

      const tryToast = (msg) => {
        try {
          if (window.showToast && typeof window.showToast === 'function') {
            window.showToast(String(msg || ''));
            return true;
          }
        } catch {}
        return false;
      };

      const doSaveLessonNow = async () => {
        // Visual editor exposes saveLessonData(); teacher/student runtime usually won't.
        try {
          if (window.saveLessonData && typeof window.saveLessonData === 'function') {
            const p = window.saveLessonData();
            // Best-effort: wait if it returned a promise
            if (p && typeof p.then === 'function') await p;
            tryToast('Đã lưu bài giảng');
            return;
          }
        } catch (e) {
          try { console.warn('Mindmap save failed', e); } catch {}
          if (!tryToast('Không thể lưu bài giảng')) {
            try { alert('❌ Không thể lưu bài giảng!'); } catch {}
          }
          return;
        }

        // Fallback: let host app handle it.
        try {
          window.dispatchEvent(new CustomEvent('sli:requestSaveLesson', { detail: { source: 'mindmap' } }));
          tryToast('Đã gửi yêu cầu lưu');
        } catch {}
      };

      const requestFlushThenSave = () => {
        __mmSaving = true;
        try {
          if (__mmFrame && __mmFrame.contentWindow) {
            __mmFrame.contentWindow.postMessage({ type: 'mindmap:requestState' }, '*');
          }
        } catch {}
        try {
          if (__mmSaveTimer) clearTimeout(__mmSaveTimer);
        } catch {}
        // Fallback: if update message is slow/missed, still save after a short delay.
        __mmSaveTimer = setTimeout(() => {
          __mmSaveTimer = 0;
          __mmSaving = false;
          doSaveLessonNow();
        }, 450);
      };

      const doHide = () => {
        try { ov.style.display = 'none'; } catch {}
        __mmEditingElId = '';
        __mmClosing = false;
      };

      const requestFlushThenHide = () => {
        // Mindmap editor debounces updates; request a final immediate push.
        __mmClosing = true;
        try {
          if (__mmFrame && __mmFrame.contentWindow) {
            __mmFrame.contentWindow.postMessage({ type: 'mindmap:requestState' }, '*');
          }
        } catch {}
        try {
          if (__mmCloseTimer) clearTimeout(__mmCloseTimer);
        } catch {}
        __mmCloseTimer = setTimeout(() => {
          __mmCloseTimer = 0;
          doHide();
        }, 450);
      };

      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          requestFlushThenHide();
        });
      }
      if (saveBtn) {
        saveBtn.addEventListener('click', () => {
          requestFlushThenSave();
        });
      }
      ov.addEventListener('pointerdown', (ev) => {
        // Click outside dialog closes.
        try {
          const dlg = ov.querySelector('.sli-mm-dialog');
          if (dlg && ev && ev.target && dlg.contains(ev.target)) return;
        } catch {}
        requestFlushThenHide();
      });
      __mmOverlay = ov;
      __mmFrame = fr;

      // Listen for editor handshake + updates.
      if (!hostEl.__sliMmEditorMsgBound) {
        hostEl.__sliMmEditorMsgBound = true;
        window.addEventListener('message', (ev) => {
          const data = ev && ev.data;
          if (!data || typeof data !== 'object') return;
          const t = String(data.type || '');

          if (t === 'mindmap:editorReady') {
            // Send init for current editing element.
            if (!__mmEditingElId || !__mmFrame || !__mmFrame.contentWindow) return;
            if (ev.source !== __mmFrame.contentWindow) return;
            const el = getSelectedEl(design, __mmEditingElId);
            if (!el || String(el.type) !== 'mindmap') return;
            const mm = (el.mindmap && typeof el.mindmap === 'object') ? el.mindmap : { center: '', branches: [], layout: 'balanced', rawList: '' };
            try {
              __mmFrame.contentWindow.postMessage({ type: 'mindmap:init', slideIndex: Number(design.activePage) || 0, mindmap: mm }, '*');
            } catch {}
            return;
          }

          if (t === 'mindmap:update') {
            // Editor sends updated mindmap state.
            if (!__mmEditingElId) return;
            if (!__mmFrame || !__mmFrame.contentWindow) return;
            if (ev.source !== __mmFrame.contentWindow) return;
            const el = getSelectedEl(design, __mmEditingElId);
            if (!el || String(el.type) !== 'mindmap' || el.locked) return;

            const mm0 = (data.mindmap && typeof data.mindmap === 'object') ? data.mindmap : { center: '', branches: [], layout: 'balanced' };
            const center = String(mm0.center ?? '').trim();
            const layout = String(mm0.layout || '').toLowerCase();
            const branches = Array.isArray(mm0.branches) ? mm0.branches : [];
            const rawList = (typeof mm0.rawList === 'string') ? mm0.rawList : '';
            const edgeBend = (mm0.edgeBend && typeof mm0.edgeBend === 'object') ? mm0.edgeBend : undefined;
            const view0 = (mm0.view && typeof mm0.view === 'object') ? mm0.view : null;
            const panX = view0 && Number.isFinite(Number(view0.panX)) ? Number(view0.panX) : undefined;
            const panY = view0 && Number.isFinite(Number(view0.panY)) ? Number(view0.panY) : undefined;
            const zoom = view0 && Number.isFinite(Number(view0.zoom)) ? clamp(Number(view0.zoom), 0.35, 3.0) : undefined;
            el.mindmap = {
              center,
              layout: (layout === 'right' || layout === 'line') ? layout : 'balanced',
              branches,
              ...(rawList ? { rawList } : { rawList: '' }),
              ...(edgeBend ? { edgeBend } : {}),
              ...(panX != null || panY != null || zoom != null ? { view: { ...(panX != null ? { panX } : {}), ...(panY != null ? { panY } : {}), ...(zoom != null ? { zoom } : {}) } } : {})
            };

            // Update any presenter iframe behind the overlay without full re-render.
            try { SlideInfor.mountMindmaps(canvasWrap, design, { mode: 'editor', pageIndex: Number(design.activePage) || 0 }); } catch {}
            scheduleMindmapEmit();

            // If user clicked Save, save after flush arrives.
            try {
              if (__mmSaving) {
                if (__mmSaveTimer) {
                  clearTimeout(__mmSaveTimer);
                  __mmSaveTimer = 0;
                }
                __mmSaving = false;
                setTimeout(() => {
                  doSaveLessonNow();
                }, 50);
              }
            } catch {}

            // If user requested close, hide after we receive the flush update.
            try {
              if (__mmClosing && __mmOverlay) {
                if (__mmCloseTimer) {
                  clearTimeout(__mmCloseTimer);
                  __mmCloseTimer = 0;
                }
                // Small delay to allow UI update / emit.
                setTimeout(() => {
                  try { if (__mmOverlay) __mmOverlay.style.display = 'none'; } catch {}
                  __mmEditingElId = '';
                  __mmClosing = false;
                }, 40);
              }
            } catch {}
            return;
          }
        });
      }
    }

    function openMindmapEditor(elId) {
      const id = elId ? String(elId) : '';
      const el = id ? getSelectedEl(design, id) : null;
      if (!el || String(el.type) !== 'mindmap') return;
      if (el.locked) return;
      // Inline edit mode: interact directly on the slide (no separate form page).
      enterInlineMindmapEdit(id);
    }

    // Mở popup nhập nội dung note khi click trong editor
    function openNoteEditPopup(el, elId, anchorEl) {
      if (!el || String(el.type) !== 'note') return;
      if (el.locked) return;
      
      // Tạo overlay popup
      let overlay = document.getElementById('sliNoteEditOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'sliNoteEditOverlay';
        overlay.className = 'sli-note-edit-overlay';
        document.body.appendChild(overlay);
      }
      
      const labelVal = String(el.label || 'Chú thích');
      const noteVal = String(el.note || '');
      
      overlay.innerHTML = `
        <div class="sli-note-edit-backdrop"></div>
        <div class="sli-note-edit-dialog">
          <div class="sli-note-edit-header">
            <span>📝 Chỉnh sửa Ghi chú</span>
            <button type="button" class="sli-note-edit-close" title="Đóng">✕</button>
          </div>
          <div class="sli-note-edit-body">
            <div class="sli-field" style="margin-bottom:12px;">
              <label class="sli-label">Nhãn nút</label>
              <input type="text" class="sli-input" id="sliNoteEditLabel" value="${escapeHtml(labelVal)}" placeholder="Chú thích">
            </div>
            <div class="sli-field">
              <label class="sli-label">Nội dung</label>
              <textarea class="sli-input" id="sliNoteEditText" rows="6" placeholder="Nhập nội dung ghi chú...">${escapeHtml(noteVal)}</textarea>
            </div>
          </div>
          <div class="sli-note-edit-footer">
            <button type="button" class="sli-btn sli-note-edit-cancel">Hủy</button>
            <button type="button" class="sli-btn sli-note-edit-save">💾 Lưu</button>
          </div>
        </div>
      `;
      
      overlay.classList.add('is-open');
      
      // Đặt vị trí popup gần note button
      const dialog = overlay.querySelector('.sli-note-edit-dialog');
      if (dialog && anchorEl) {
        try {
          const rect = anchorEl.getBoundingClientRect();
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          const popW = 400;
          const popH = 320;
          const pad = 12;
          
          // Ưu tiên hiển thị bên phải, nếu không đủ chỗ thì bên trái
          let left = rect.right + pad;
          if (left + popW > vw - pad) {
            left = rect.left - popW - pad;
          }
          if (left < pad) left = pad;
          
          // Căn theo top của button
          let top = rect.top;
          if (top + popH > vh - pad) {
            top = vh - popH - pad;
          }
          if (top < pad) top = pad;
          
          dialog.style.position = 'fixed';
          dialog.style.left = `${Math.round(left)}px`;
          dialog.style.top = `${Math.round(top)}px`;
          dialog.style.margin = '0';
        } catch (_) {}
      }
      
      // Focus vào textarea
      const textarea = overlay.querySelector('#sliNoteEditText');
      if (textarea) setTimeout(() => textarea.focus(), 50);
      
      // Event handlers
      const close = () => {
        overlay.classList.remove('is-open');
        overlay.innerHTML = '';
      };
      
      const save = () => {
        const newLabel = (overlay.querySelector('#sliNoteEditLabel')?.value || '').trim() || 'Chú thích';
        const newNote = overlay.querySelector('#sliNoteEditText')?.value || '';
        el.label = newLabel;
        el.note = newNote;
        close();
        renderCanvas();
        renderProps();
        if (typeof onChange === 'function') onChange();
      };
      
      overlay.querySelector('.sli-note-edit-backdrop')?.addEventListener('click', close);
      overlay.querySelector('.sli-note-edit-close')?.addEventListener('click', close);
      overlay.querySelector('.sli-note-edit-cancel')?.addEventListener('click', close);
      overlay.querySelector('.sli-note-edit-save')?.addEventListener('click', save);
      
      // Enter trong label input -> focus textarea
      overlay.querySelector('#sliNoteEditLabel')?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          textarea?.focus();
        }
      });
      
      // Ctrl+Enter trong textarea -> save
      textarea?.addEventListener('keydown', (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
          ev.preventDefault();
          save();
        }
      });
    }

    function hideQuestionPopup() {
      if (!qPopupEl) return;
      qPopupEl.classList.add('is-hidden');
      qPopupEl.innerHTML = '';
    }

    function positionQuestionPopupNearSelected() {
      if (!qPopupEl || qPopupEl.classList.contains('is-hidden')) return;
      const el = getSelectedEl(design, selectedId);
      if (!el || String(el.type) !== 'question') return;

      // Find the element box in DOM (inside stage, already scaled), then place popup near it.
      const node = canvasWrap ? canvasWrap.querySelector(`[data-el="${CSS.escape(String(el.id))}"]`) : null;
      const r = node && node.getBoundingClientRect ? node.getBoundingClientRect() : null;
      if (!r) return;

      // Measure popup
      const popW = Math.max(260, qPopupEl.offsetWidth || 420);
      const popH = Math.max(180, qPopupEl.offsetHeight || 260);
      const pad = 10;
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;

      // Prefer right side; fallback left; clamp inside viewport
      let left = r.right + 12;
      if (left + popW + pad > vw) left = r.left - 12 - popW;
      if (left < pad) left = pad;

      // Prefer align to top; clamp
      let top = r.top;
      if (top + popH + pad > vh) top = vh - popH - pad;
      if (top < pad) top = pad;

      qPopupEl.style.left = `${Math.round(left)}px`;
      qPopupEl.style.top = `${Math.round(top)}px`;
    }

    // Keep popup positioned when scrolling/resizing.
    try {
      if (!hostEl.__sli_qpopup_bound) {
        hostEl.__sli_qpopup_bound = true;
        window.addEventListener('resize', () => {
          try { positionQuestionPopupNearSelected(); } catch {}
        });
        window.addEventListener('scroll', () => {
          try { positionQuestionPopupNearSelected(); } catch {}
        }, true);
      }
    } catch {}

    function setRibbonCollapsed(next) {
      ribbonCollapsed = !!next;
      try {
        if (ribbonEl) ribbonEl.classList.toggle('is-collapsed', ribbonCollapsed);
      } catch {}
      // Nudge canvas fit without marking design dirty.
      try {
        if (canvasWrap && typeof SlideInfor.mountAutoFit === 'function') SlideInfor.mountAutoFit(canvasWrap);
      } catch {}
    }

    function toggleRibbonCollapsed() {
      setRibbonCollapsed(!ribbonCollapsed);
    }

    // ========== ELEMENT CLIPBOARD (Ctrl+C/V/D) ==========
    // Global clipboard for copy/paste elements across SlideInfor editors
    if (!window.__sliElementClipboard) {
      window.__sliElementClipboard = { elements: null, designSig: '' };
    }
    const __elClipboard = window.__sliElementClipboard;

    function copySelectedToClipboard() {
      if (!selectedIds.size) return false;
      const ids = Array.from(selectedIds);
      const toCopy = new Set();
      const bundleIds = new Set();

      ids.forEach((id) => {
        const el = getSelectedEl(design, id);
        if (!el) return;
        const b = String(el.bundleId || '').trim();
        if (!b) {
          toCopy.add(String(id));
          return;
        }
        bundleIds.add(b);
        const all = Array.isArray(design.elements) ? design.elements : [];
        all.forEach((e) => {
          if (String(e?.bundleId || '').trim() === b) toCopy.add(String(e.id));
        });
      });

      const elements = [];
      Array.from(toCopy).forEach((id) => {
        const el = getSelectedEl(design, id);
        if (el) elements.push(deepClone(el));
      });

      if (!elements.length) return false;
      __elClipboard.elements = elements;
      __elClipboard.designSig = __computeDesignSig(design);
      return true;
    }

    function pasteFromClipboard() {
      if (!__elClipboard.elements || !__elClipboard.elements.length) return false;

      const stageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
      const safeTop = clamp(design?.safeArea?.top ?? 0, 0, Math.floor(stageH / 2));
      const safeBottom = clamp(design?.safeArea?.bottom ?? 0, 0, Math.floor(stageH / 2));
      const maxYFor = (h) => Math.max(safeTop, (stageH - safeBottom) - (Number(h) || 0));

      if (!Array.isArray(design.elements)) design.elements = [];
      const maxZ = design.elements.length ? Math.max(0, ...design.elements.map(e => Number(e?.z) || 0)) : 0;

      // Map old bundleIds to new ones
      const bundleIdSet = new Set();
      __elClipboard.elements.forEach((e) => {
        const b = String(e?.bundleId || '').trim();
        if (b) bundleIdSet.add(b);
      });
      const bundleIdMap = new Map();
      bundleIdSet.forEach((b) => bundleIdMap.set(b, uid('bundle')));

      const clones = [];
      const newSelectedIds = [];
      let z = maxZ + 1;

      __elClipboard.elements.forEach((src) => {
        const c = normalizeEl(deepClone(src));
        if (!c) return;
        c.id = uid(String(src.type || 'el'));
        c.z = z;
        z += 1;
        // Offset paste position slightly
        c.x = clamp((Number(c.x) || 0) + 20, 0, 50000);
        c.y = clamp((Number(c.y) || 0) + 20, safeTop, maxYFor(c.h));
        const b0 = String(src.bundleId || '').trim();
        if (b0) c.bundleId = bundleIdMap.get(b0) || uid('bundle');
        clones.push(c);
        newSelectedIds.push(String(c.id));
      });

      if (!clones.length) return false;
      design.elements.push(...clones);

      // Select the pasted elements
      selectedIds.clear();
      newSelectedIds.forEach((id) => selectedIds.add(String(id)));
      selectedId = newSelectedIds.length ? String(newSelectedIds[newSelectedIds.length - 1]) : null;
      notifyUiChanged(false);
      return true;
    }

    // ========== END ELEMENT CLIPBOARD ==========

    // Undo (Ctrl+Z) - keep a small history (max 5 snapshots)
    const __UNDO_LIMIT = 5;
    const __undo = {
      stack: [],
      baseline: null,
      baselineSig: '',
      groupActive: false,
      groupTimer: 0,
      applying: false
    };

    function __computeDesignSig(d) {
      try {
        return JSON.stringify(d);
      } catch {
        // Fallback: treat as changed.
        return String(Date.now()) + '_' + Math.random().toString(16).slice(2);
      }
    }

    function __resetUndoBaseline() {
      try {
        if (__undo.groupTimer) clearTimeout(__undo.groupTimer);
      } catch {}
      __undo.groupTimer = 0;
      __undo.groupActive = false;
      __undo.stack = [];
      __undo.baseline = deepClone(design);
      __undo.baselineSig = __computeDesignSig(design);
    }

    function __touchUndoGroupTimer() {
      try {
        if (__undo.groupTimer) clearTimeout(__undo.groupTimer);
      } catch {}
      __undo.groupTimer = setTimeout(() => {
        __undo.groupActive = false;
        __undo.groupTimer = 0;
      }, 700);
    }

    function __maybeCaptureUndoCheckpoint() {
      if (__undo.applying) return;

      const sig = __computeDesignSig(design);
      if (sig === __undo.baselineSig) {
        // Still refresh group timer so repeated emits during drag stay grouped.
        if (__undo.groupActive) __touchUndoGroupTimer();
        return;
      }

      // Start of a new change group: push the previous baseline once.
      if (!__undo.groupActive) {
        const snapDesign = __undo.baseline ? __undo.baseline : deepClone(design);
        const snap = {
          design: snapDesign,
          selectedId: selectedId ? String(selectedId) : null,
          selectedIds: Array.from(selectedIds).map((x) => String(x))
        };
        __undo.stack.push(snap);
        if (__undo.stack.length > __UNDO_LIMIT) __undo.stack.shift();
        __undo.groupActive = true;
      }

      // Always move baseline forward to the latest emitted state.
      __undo.baseline = deepClone(design);
      __undo.baselineSig = sig;
      __touchUndoGroupTimer();
    }

    function __applyUndoSnapshot(snap) {
      if (!snap || !snap.design) return false;
      __undo.applying = true;
      try {
        design = ensureDesign(deepClone(snap.design));

        // Restore selection if possible.
        selectedIds.clear();
        const list = Array.isArray(snap.selectedIds) ? snap.selectedIds : [];
        list.forEach((id) => {
          const sid = String(id || '');
          if (sid) selectedIds.add(sid);
        });
        selectedId = snap.selectedId ? String(snap.selectedId) : null;
        if (selectedId && !selectedIds.has(selectedId)) selectedId = selectedIds.size ? String(selectedIds.values().next().value) : null;

        // Clear table selection state (it is UI-only).
        try { __tableSheet = { tableId: '', anchor: null, active: null, selecting: false, editing: false }; } catch {}

        renderCanvas();
        renderRibbon();
        renderProps(false);
        try { updateSelectionOverlay(); } catch {}
        emitChange();

        __undo.baseline = deepClone(design);
        __undo.baselineSig = __computeDesignSig(design);
        __undo.groupActive = false;
        try {
          if (__undo.groupTimer) clearTimeout(__undo.groupTimer);
        } catch {}
        __undo.groupTimer = 0;
        return true;
      } catch {
        return false;
      } finally {
        __undo.applying = false;
      }
    }

    // Tự động điều chỉnh chiều cao stage theo nội dung (tăng khi tràn, giảm khi thu vào)
    function autoAdjustStageHeight() {
      try {
        if (design?.autoStageHeightLocked !== false) return false;
        const els = Array.isArray(design?.elements) ? design.elements : [];
        const curH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
        
        // Tìm vị trí bottom xa nhất của các element
        let maxBottom = 0;
        for (const el of els) {
          if (el.locked || el.editorOnly) continue;
          const bottom = (Number(el.y) || 0) + (Number(el.h) || 0);
          if (bottom > maxBottom) maxBottom = bottom;
        }
        
        const padding = 100;
        const neededH = maxBottom + padding;
        
        // Làm tròn theo bội số 200, tối thiểu là 1080 (mặc định)
        let newH = Math.max(DEFAULT_STAGE.height, Math.ceil(neededH / 200) * 200);
        
        // Nếu không có element hoặc tất cả đều trong vùng mặc định → về 1080
        if (!els.length || maxBottom <= DEFAULT_STAGE.height - padding) {
          newH = DEFAULT_STAGE.height;
        }
        
        if (newH !== curH) {
          design.stage.height = newH;
          return true;
        }
      } catch {}
      return false;
    }

    function emitChange() {
      try { __maybeCaptureUndoCheckpoint(); } catch {}
      // Tự động điều chỉnh chiều cao stage theo nội dung
      const adjusted = autoAdjustStageHeight();
      const next = deepClone(design);
      // Runtime alias (active page elements) should not be persisted.
      try { delete next.elements; } catch {}
      onChange(next);
      try { checkBoundaryWarning(); } catch {}
      // Nếu chiều cao thay đổi, cập nhật trực tiếp style thay vì re-render toàn bộ
      if (adjusted) {
        try {
          const stageEl = canvasWrap ? canvasWrap.querySelector('.sli-stage') : null;
          if (stageEl) {
            const newH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
            stageEl.style.height = `${newH}px`;
            stageEl.setAttribute('data-h', String(newH));
            // Cập nhật chiều cao container và trigger re-fit
            SlideInfor.mountAutoFit(canvasWrap);
          }
        } catch {}
      }
    }

    function setSelected(id) {
      selectedId = id ? String(id) : null;
      selectedIds.clear();
      if (selectedId) selectedIds.add(selectedId);
      // Close branch textbox if switching selection.
      try {
        if (__branchTextBoxOpenId && String(__branchTextBoxOpenId) !== String(selectedId || '')) {
          setBranchTextBoxOpen('');
        }
      } catch {}

      // Clear table range selection when switching away from the table.
      try {
        if (__tableSheet && __tableSheet.tableId && String(__tableSheet.tableId) !== String(selectedId || '')) {
          __tableSheet = { tableId: '', anchor: null, active: null, selecting: false, editing: false };
        }
      } catch {}

      // Tự động hiển thị popup outline khi chọn mindmap element
      try {
        const el = getSelectedEl(design, selectedId);
        if (el && String(el.type) === 'mindmap' && !el.locked) {
          const node = canvasWrap ? canvasWrap.querySelector(`[data-el="${CSS.escape(String(selectedId))}"]`) : null;
          if (node) {
            showMindmapOutlinePopup(selectedId, node);
            // Cũng vào chế độ inline edit
            enterInlineMindmapEdit(selectedId);
          }
        } else {
          hideMindmapOutlinePopup();
        }
      } catch {}
    }

    function clearSelection() {
      selectedId = null;
      selectedIds.clear();
      try { setBranchTextBoxOpen(''); } catch {}
      try { __tableSheet = { tableId: '', anchor: null, active: null, selecting: false, editing: false }; } catch {}
    }

    function toggleSelected(id) {
      const sid = id ? String(id) : '';
      if (!sid) return;
      if (selectedIds.has(sid)) {
        selectedIds.delete(sid);
        if (selectedId === sid) {
          const next = selectedIds.values().next();
          selectedId = next && !next.done ? String(next.value) : null;
        }
      } else {
        selectedIds.add(sid);
        selectedId = sid;
      }
      if (!selectedIds.size) selectedId = null;
    }

    function getSelected() {
      return getSelectedEl(design, selectedId);
    }

    function getSelectedList() {
      if (!selectedIds.size) return [];
      const out = [];
      selectedIds.forEach((id) => {
        const el = getSelectedEl(design, id);
        if (el) out.push(el);
      });
      return out;
    }

    function selectAll() {
      selectedIds.clear();
      const els = Array.isArray(design.elements) ? design.elements.slice() : [];
      // Prefer top-most as active (highest z)
      els.sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
      els.forEach((e) => selectedIds.add(String(e.id)));
      selectedId = els.length ? String(els[els.length - 1].id) : null;
    }

    function notifyUiChanged(minimalProps) {
      // IMPORTANT: before re-rendering the canvas, flush any active contenteditable text
      // into the in-memory model. Otherwise a rerender can rebuild DOM from stale el.html
      // and appear to "lose" the last typed characters.
      try {
        const active = document.activeElement;
        const isEditable = !!(active && active.isContentEditable);
        if (isEditable && canvasWrap && canvasWrap.contains(active) && active.closest) {
          const node = active.closest('.sli-text[data-el]');
          const id = node ? String(node.getAttribute('data-el') || '') : '';
          const el = id ? getSelectedEl(design, id) : null;
          if (node && id && el && String(el.type) === 'text') {
            // Clone and strip editor-only UI, but preserve any user-typed chars that may
            // have landed inside the caret pad.
            const clone = node.cloneNode(true);
            clone.querySelectorAll('.sli-empty-ui,.sli-empty-actions').forEach((n) => { try { n.remove(); } catch {} });
            clone.querySelectorAll('.sli-caret-pad').forEach((n) => {
              try {
                const t = String(n.textContent || '').replace(/\u200b/g, '');
                if (t) n.replaceWith(document.createTextNode(t));
                else n.remove();
              } catch {
                try { n.remove(); } catch {}
              }
            });

            let html = '';
            try { html = String(clone.innerHTML || ''); } catch { html = String(node.innerHTML || ''); }
            html = html.replace(/\u200b/g, '');
            // Local normalization (same behavior as normalizeRichHtmlFromEditable)
            let s = String(html ?? '');
            s = s.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
            try {
              s = s.replace(/<\/(div|p)>\s*<\1\b[^>]*>/gi, '<br>');
              s = s.replace(/<\/?(div|p)\b[^>]*>/gi, '');
            } catch {}
            s = s.trim();
            s = s.replace(/^(?:<br\s*\/?\?>\s*)+/i, '');
            s = s.replace(/(?:\s*<br\s*\/?\?>)+$/i, '');
            el.html = String(s || '').trim();
          }
        }
      } catch {}

      renderCanvas();
      renderRibbon();
      renderProps(!!minimalProps);
      emitChange();
    }

    function focusTextCaretById(id, preferEnd) {
      const el = id ? getSelectedEl(design, id) : null;
      if (!el || String(el.type) !== 'text') return;

      const tryFocus = () => {
        try {
          const safeId = String(id).replace(/"/g, '\\"');
          const node = canvasWrap?.querySelector?.(`[data-el="${safeId}"]`);
          if (!node || !node.isContentEditable) return false;
          node.focus();

          const sel = window.getSelection ? window.getSelection() : null;
          if (!sel || !document.createRange) return true;
          const range = document.createRange();

          // Prefer placing the caret into the editable caret pad (if present),
          // otherwise place at end/start of the contenteditable.
          const pad = node.querySelector ? node.querySelector('.sli-caret-pad') : null;
          if (pad) {
            range.selectNodeContents(pad);
            range.collapse(false);
          } else if (preferEnd) {
            range.selectNodeContents(node);
            range.collapse(false);
          } else {
            range.selectNodeContents(node);
            range.collapse(true);
          }
          sel.removeAllRanges();
          sel.addRange(range);
          return true;
        } catch {
          return false;
        }
      };

      // Wait for DOM to be rendered.
      requestAnimationFrame(() => {
        if (tryFocus()) return;
        requestAnimationFrame(() => { tryFocus(); });
      });
    }

    function add(kind, opts) {
      const nextId = addElement(design, kind, opts);
      setSelected(nextId);
      notifyUiChanged(false);

      // Auto-enter text editing when inserting a new text box.
      if (String(kind || '') === 'text') {
        focusTextCaretById(nextId, false);
      }

      return nextId;
    }

    function delSelected() {
      if (!selectedIds.size) return;
      const ids = Array.from(selectedIds);
      const toDelete = new Set();

      // Bundle delete: if any selected element has bundleId,
      // delete all elements with the same bundleId.
      ids.forEach((id) => {
        const el = getSelectedEl(design, id);
        if (!el) return;
        const b = String(el.bundleId || '').trim();
        if (!b) {
          toDelete.add(String(id));
          return;
        }
        const all = Array.isArray(design.elements) ? design.elements : [];
        all.forEach((e) => {
          if (String(e?.bundleId || '').trim() === b) toDelete.add(String(e.id));
        });
      });

      // Collect asset URLs to delete
      const assetsToDelete = [];
      Array.from(toDelete).forEach((id) => {
        const el = getSelectedEl(design, id);
        if (!el) return;
        // Embed with local HTML file
        if (el.type === 'embed' && el.src && el.src.endsWith('.html') && !el.src.startsWith('http')) {
          assetsToDelete.push(el.src);
        }
        // Image/video/audio with local file
        if ((el.type === 'image' || el.type === 'video' || el.type === 'audio') && el.url && !el.url.startsWith('http')) {
          assetsToDelete.push(el.url);
        }
      });

      Array.from(toDelete).forEach((id) => removeElement(design, id));
      clearSelection();
      notifyUiChanged(false);

      // Delete asset files
      if (onDeleteAsset && assetsToDelete.length > 0) {
        assetsToDelete.forEach((url) => {
          try { onDeleteAsset(url); } catch (e) { console.warn('Delete asset failed:', url, e); }
        });
      }
    }

    function duplicateSelected() {
      if (!selectedIds.size) return false;

      const stageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
      const safeTop = clamp(design?.safeArea?.top ?? 0, 0, Math.floor(stageH / 2));
      const safeBottom = clamp(design?.safeArea?.bottom ?? 0, 0, Math.floor(stageH / 2));
      const maxYFor = (h) => Math.max(safeTop, (stageH - safeBottom) - (Number(h) || 0));

      const ids = Array.from(selectedIds);
      const toCopy = new Set();
      const bundleIds = new Set();

      ids.forEach((id) => {
        const el = getSelectedEl(design, id);
        if (!el) return;
        const b = String(el.bundleId || '').trim();
        if (!b) {
          toCopy.add(String(id));
          return;
        }
        bundleIds.add(b);
        const all = Array.isArray(design.elements) ? design.elements : [];
        all.forEach((e) => {
          if (String(e?.bundleId || '').trim() === b) toCopy.add(String(e.id));
        });
      });

      if (!Array.isArray(design.elements)) design.elements = [];

      const maxZ = design.elements.length ? Math.max(0, ...design.elements.map(e => Number(e?.z) || 0)) : 0;

      const bundleIdMap = new Map();
      bundleIds.forEach((b) => bundleIdMap.set(b, uid('bundle')));

      const clones = [];
      const newSelectedIds = [];
      let z = maxZ + 1;
      Array.from(toCopy).forEach((id) => {
        const src = getSelectedEl(design, id);
        if (!src) return;
        const c = normalizeEl(deepClone(src));
        if (!c) return;
        c.id = uid(String(src.type || 'el'));
        c.z = z;
        z += 1;
        c.x = clamp((Number(c.x) || 0) + 10, 0, 50000);
        c.y = clamp((Number(c.y) || 0) + 10, safeTop, maxYFor(c.h));
        const b0 = String(src.bundleId || '').trim();
        if (b0) c.bundleId = bundleIdMap.get(b0) || uid('bundle');
        clones.push(c);
        newSelectedIds.push(String(c.id));
      });

      if (!clones.length) return false;
      design.elements.push(...clones);

      // Select the duplicated elements
      selectedIds.clear();
      newSelectedIds.forEach((id) => selectedIds.add(String(id)));
      selectedId = newSelectedIds.length ? String(newSelectedIds[newSelectedIds.length - 1]) : null;
      notifyUiChanged(false);
      return true;
    }

    function bringFront() {
      const ids = selectedIds.size > 1
        ? Array.from(selectedIds)
        : [String(selectedId || '')].filter(Boolean);
      if (!ids.length) return;
      bringToFront(design, ids);
      notifyUiChanged(true);
    }

    function sendBack() {
      const ids = selectedIds.size > 1
        ? Array.from(selectedIds)
        : [String(selectedId || '')].filter(Boolean);
      if (!ids.length) return;
      sendToBack(design, ids);
      notifyUiChanged(true);
    }

    function bringFwd() {
      const ids = selectedIds.size > 1
        ? Array.from(selectedIds)
        : [String(selectedId || '')].filter(Boolean);
      if (!ids.length) return;
      bringForward(design, ids);
      notifyUiChanged(true);
    }

    function sendBwd() {
      const ids = selectedIds.size > 1
        ? Array.from(selectedIds)
        : [String(selectedId || '')].filter(Boolean);
      if (!ids.length) return;
      sendBackward(design, ids);
      notifyUiChanged(true);
    }

    function toggleAdvanced() {
      showAdvanced = !showAdvanced;
      renderRibbon();
      renderProps(false);
    }

    function createIconButton({ title, label, iconSvg, danger }) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sli-toolbtn' + (danger ? ' is-danger' : '');
      if (title) btn.title = String(title);
      if (iconSvg) {
        const ic = document.createElement('span');
        ic.className = 'sli-ic';
        ic.innerHTML = String(iconSvg);
        btn.appendChild(ic);
      }
      if (label) {
        const lab = document.createElement('div');
        lab.className = 'sli-toollabel';
        lab.textContent = String(label);
        btn.appendChild(lab);
      }
      return btn;
    }

    function setDisabled(el, disabled) {
      if (!el) return;
      if (disabled) {
        el.classList.add('is-disabled');
        try { el.setAttribute('aria-disabled', 'true'); } catch {}
        if ('disabled' in el) el.disabled = true;
      } else {
        el.classList.remove('is-disabled');
        try { el.removeAttribute('aria-disabled'); } catch {}
        if ('disabled' in el) el.disabled = false;
      }
    }

    function isAutoStageHeightLocked() {
      return design?.autoStageHeightLocked !== false;
    }

    function toggleAutoStageHeightLock() {
      design.autoStageHeightLocked = !isAutoStageHeightLocked();

      if (design.autoStageHeightLocked === false) {
        try {
          const adjusted = autoAdjustStageHeight();
          if (adjusted) {
            const stageEl = canvasWrap ? canvasWrap.querySelector('.sli-stage') : null;
            if (stageEl) {
              const newH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
              stageEl.style.height = `${newH}px`;
              stageEl.setAttribute('data-h', String(newH));
              SlideInfor.mountAutoFit(canvasWrap);
            }
          }
        } catch {}
      }

      notifyUiChanged(true);
    }

    function renderRibbon() {
      if (!ribbonEl) return;
      const tools = (typeof SlideInfor.getEditorTools === 'function') ? SlideInfor.getEditorTools() : [];
      if (!tools.length) {
        ribbonEl.innerHTML = '<div class="sli-small">(Chưa nạp module ribbon tools)</div>';
        return;
      }

      // Ensure collapse state is applied after rerender.
      try { ribbonEl.classList.toggle('is-collapsed', !!ribbonCollapsed); } catch {}

      const ctx = {
        hostEl,
        canvasWrap,
        design,
        selectedId,
        getSelected,
        getSelectedList,
        setSelected,
        showAdvanced,
        getPageCount,
        getActivePageIndex,
        setActivePageIndex,
        addPage,
        duplicatePage,
        deletePage,
        add,
        openMindmapEditor,
        delSelected,
        bringFront,
        sendBack,
        bringForward: bringFwd,
        sendBackward: sendBwd,
        toggleAdvanced,
        // Ribbon collapse
        onToggleRibbon: toggleRibbonCollapsed,
        getRibbonCollapsed: () => !!ribbonCollapsed,

        // Question type integration (provided by visual-editor.js)
        getQuestionTypeOptions,
        getQuestionType,
        setQuestionType,
        getTimeLimitSec,
        setTimeLimitSec,

        onRequestUpload,
        onRequestUploadBlob,
        onRequestImportUrl,
        onRequestImportLocal,
        onToggleTopPanel,
        getTopPanelCollapsed,
        clamp,
        safeCssColor,
        escapeHtml,
        notifyUiChanged,
        createIconButton,
        setDisabled
      };

      function normalizeSelectionType(type) {
        const t = String(type || '').trim();
        if (!t) return '';
        if (t === 'image' || t === 'video') return 'media';
        return t;
      }

      function getSelectionMeta() {
        const list = getSelectedList();
        const meta = {
          hasSelection: !!(list && list.length),
          count: Array.isArray(list) ? list.length : 0,
          rawTypes: new Set(),
          type: null,
          normTypes: new Set(),
          normType: null
        };

        if (!meta.hasSelection) return meta;
        (list || []).forEach((e) => {
          const rt = String(e?.type || '').trim();
          if (rt) meta.rawTypes.add(rt);
          const nt = normalizeSelectionType(rt);
          if (nt) meta.normTypes.add(nt);
        });

        if (meta.rawTypes.size === 1) meta.type = meta.rawTypes.values().next().value;
        if (meta.normTypes.size === 1) meta.normType = meta.normTypes.values().next().value;
        return meta;
      }

      const selMeta = getSelectionMeta();
      const CONTEXT_GROUPS = new Set(['Common', 'Text', 'Media', 'Shape', 'Table', 'Chart', 'Embed']);

      function getEffectiveGroup(tool) {
        const row = Number(tool?.row ?? 1) || 1;
        const g = String(tool?.group ?? '');
        if (row === 2 && CONTEXT_GROUPS.has(g)) return 'Context';
        return g;
      }

      function isToolVisible(tool) {
        // Tool-level predicate (optional)
        const pred = (typeof tool?.isVisible === 'function')
          ? tool.isVisible
          : (typeof tool?.visible === 'function')
            ? tool.visible
            : null;
        if (pred) {
          try {
            const ok = !!pred({ ctx, selection: selMeta });
            if (!ok) return false;
          } catch {
            // If predicate crashes, don't hide tools unexpectedly.
          }
        }

        const row = Number(tool?.row ?? 1) || 1;
        const g = String(tool?.group ?? '');

        // Arrange row: only show when something is selected
        if (g === 'Arrange') return !!selMeta.hasSelection;

        // Contextual row: hide unrelated groups (instead of just disabling)
        if (row === 2 && CONTEXT_GROUPS.has(g)) {
          // Keep Common and Text always visible to avoid UI jumping.
          // Individual tools handle disabling when not applicable.
          if (g === 'Common' || g === 'Text') return true;

          if (!selMeta.hasSelection) return false;
          if (!selMeta.normType) return false; // mixed selection => hide specialized tools
          if (g === 'Media') return selMeta.normType === 'media';
          if (g === 'Shape') return selMeta.normType === 'shape';
          if (g === 'Table') return selMeta.normType === 'table';
          if (g === 'Chart') return selMeta.normType === 'chart';
          if (g === 'Embed') return selMeta.normType === 'embed';
        }

        return true;
      }

      function contextGroupWeight(group) {
        if (group === 'Common') return 0;
        if (group === 'Text') return 10;
        if (group === 'Media') return 20;
        if (group === 'Shape') return 30;
        if (group === 'Table') return 40;
        if (group === 'Chart') return 50;
        if (group === 'Embed') return 55;
        return 999;
      }

      function sortToolsForGroup(list, effectiveGroup) {
        const arr = Array.isArray(list) ? list.slice() : [];
        arr.sort((a, b) => {
          if (effectiveGroup === 'Context') {
            const wa = contextGroupWeight(String(a?.group ?? ''));
            const wb = contextGroupWeight(String(b?.group ?? ''));
            if (wa !== wb) return wa - wb;
          }
          const oa = Number(a?.order ?? 0) || 0;
          const ob = Number(b?.order ?? 0) || 0;
          if (oa !== ob) return oa - ob;
          return String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
        });
        return arr;
      }

      const byRow = new Map();
      tools.forEach((t) => {
        if (!t) return;
        if (!isToolVisible(t)) return;
        const row = Number(t?.row ?? 1) || 1;
        if (!byRow.has(row)) byRow.set(row, []);
        byRow.get(row).push(t);
      });

      const rows = Array.from(byRow.keys()).sort((a, b) => a - b);
      ribbonEl.innerHTML = '';

      rows.forEach((row) => {
        const rowEl = document.createElement('div');
        rowEl.className = 'sli-ribbon-row';

        const toolsInRow = byRow.get(row) || [];
        const byGroup = new Map();
        toolsInRow.forEach((t) => {
          const g = getEffectiveGroup(t);
          if (!byGroup.has(g)) byGroup.set(g, []);
          byGroup.get(g).push(t);
        });

        const preferredOrder = ['Arrange','Insert','Text','Media','Shape','Table','Chart','Context',''];
        const groupKeys = Array.from(byGroup.keys()).sort((a, b) => {
          const ia = preferredOrder.indexOf(a);
          const ib = preferredOrder.indexOf(b);
          const ra = ia === -1 ? 999 : ia;
          const rb = ib === -1 ? 999 : ib;
          if (ra !== rb) return ra - rb;
          return String(a || '').localeCompare(String(b || ''));
        });

        groupKeys.forEach((g) => {
          const groupEl = document.createElement('div');
          groupEl.className = 'sli-ribbon-group';
          const list0 = byGroup.get(g) || [];
          const list = sortToolsForGroup(list0, g);
          if (!list.length) return;
          list.forEach((tool) => {
            try {
              if (typeof tool.render === 'function') {
                tool.render({ ctx, host: groupEl });
              }
            } catch (e) {
              // swallow tool errors to avoid breaking editor
              console.warn('[SlideInfor tool]', tool?.id, e);
            }
          });
          rowEl.appendChild(groupEl);
        });

        if (rowEl.childNodes && rowEl.childNodes.length) {
          if (row === 1) {
            const lockGroupEl = document.createElement('div');
            lockGroupEl.className = 'sli-ribbon-group';
            const lockBtn = createIconButton({
              title: isAutoStageHeightLocked()
                ? 'Đang khóa tự tăng chiều cao slide khi kéo tràn xuống dưới'
                : 'Đang mở khóa: slide có thể tự tăng chiều cao khi nội dung tràn xuống dưới',
              label: isAutoStageHeightLocked() ? 'Khóa' : 'Mở',
              iconSvg: isAutoStageHeightLocked()
                ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 1 1 8 0v3"/></svg>'
                : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M16 11V8a4 4 0 0 0-7.2-2.4"/></svg>'
            });
            lockBtn.classList.toggle('is-active', isAutoStageHeightLocked());
            lockBtn.addEventListener('click', toggleAutoStageHeightLock);
            lockGroupEl.appendChild(lockBtn);
            rowEl.appendChild(lockGroupEl);
          }
          ribbonEl.appendChild(rowEl);
        }
      });
    }

    // If tool modules load after mount, auto-refresh ribbon.
    const __onToolsChanged = () => {
      try { renderRibbon(); } catch {}
    };
    try {
      if (hostEl.__sli_onToolsChanged) {
        window.removeEventListener('sli-editor-tools-changed', hostEl.__sli_onToolsChanged);
      }
      hostEl.__sli_onToolsChanged = __onToolsChanged;
      window.addEventListener('sli-editor-tools-changed', __onToolsChanged);
    } catch {}

    function renderCanvas() {
      // IMPORTANT: renderCanvas rebuilds DOM via innerHTML. If a textbox is currently being
      // edited, flush its latest content into the model first to avoid losing the last
      // typed characters (especially when caret-pad was active).
      try {
        const active = document.activeElement;
        const isEditable = !!(active && active.isContentEditable);
        if (isEditable && canvasWrap && canvasWrap.contains(active) && active.closest) {
          const node = active.closest('.sli-text[data-el]');
          const id = node ? String(node.getAttribute('data-el') || '') : '';
          const el = id ? getSelectedEl(design, id) : null;
          if (node && id && el && String(el.type) === 'text') {
            const clone = node.cloneNode(true);
            clone.querySelectorAll('.sli-empty-ui,.sli-empty-actions').forEach((n) => { try { n.remove(); } catch {} });
            clone.querySelectorAll('.sli-caret-pad').forEach((n) => {
              try {
                const t = String(n.textContent || '').replace(/\u200b/g, '');
                if (t) n.replaceWith(document.createTextNode(t));
                else n.remove();
              } catch {
                try { n.remove(); } catch {}
              }
            });

            let html = '';
            try { html = String(clone.innerHTML || ''); } catch { html = String(node.innerHTML || ''); }
            html = html.replace(/\u200b/g, '');
            let s = String(html ?? '');
            s = s.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
            try {
              s = s.replace(/<\/(div|p)>\s*<\1\b[^>]*>/gi, '<br>');
              s = s.replace(/<\/?(div|p)\b[^>]*>/gi, '');
            } catch {}
            s = s.trim();
            s = s.replace(/^(?:<br\s*\/?\?>\s*)+/i, '');
            s = s.replace(/(?:\s*<br\s*\/?\?>)+$/i, '');
            el.html = String(s || '').trim();
          }
        }
      } catch {}

      canvasWrap.innerHTML = SlideInfor.renderHtml(design, { mode: 'editor' });
      SlideInfor.mountAutoFit(canvasWrap);

      // Mount embed iframes with inline HTML (base64 decoded)
      try { SlideInfor.mountEmbedIframes(canvasWrap); } catch {}

      // Feed mindmap presenter iframes after render.
      try { SlideInfor.mountMindmaps(canvasWrap, design, { mode: 'editor', pageIndex: Number(design.activePage) || 0 }); } catch {}

      // Kiểm tra boundary warning sau mỗi lần render
      try { checkBoundaryWarning(); } catch {}

      // Make stage interactive
      const stage = canvasWrap.querySelector('.sli-stage');
      if (!stage) return;

      const stageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
      const safeTop = clamp(design?.safeArea?.top ?? 0, 0, Math.floor(stageH / 2));
      const safeBottom = clamp(design?.safeArea?.bottom ?? 0, 0, Math.floor(stageH / 2));
      const maxYFor = (h) => Math.max(safeTop, (stageH - safeBottom) - (Number(h) || 0));

      // Cache DOM nodes by element id for fast drag/resize updates.
      const domById = new Map();
      stage.querySelectorAll('[data-el]').forEach((node) => {
        const id = String(node.getAttribute('data-el') || '');
        if (!id) return;
        domById.set(id, node);
      });

      // Restore branch textbox open state after re-render.
      try {
        if (__branchTextBoxOpenId) {
          const node = domById.get(String(__branchTextBoxOpenId));
          if (node) node.classList.add('is-textbox-open');
        }
      } catch {}

      // Overlay selection box
      const selBox = document.createElement('div');
      selBox.className = 'sli-select-box';
      selBox.style.display = 'none';
      stage.appendChild(selBox);

      // Always-visible selection actions (delete + duplicate)
      const selActions = document.createElement('div');
      selActions.className = 'sli-sel-actions';
      selActions.setAttribute('contenteditable', 'false');
      selActions.setAttribute('data-sli-ui', '1');
      selActions.style.display = 'none';

      const mkSelBtn = (title, text, danger) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sli-sel-btn' + (danger ? ' is-danger' : '');
        b.title = title;
        b.setAttribute('aria-label', title);
        b.setAttribute('contenteditable', 'false');
        b.setAttribute('data-sli-ui', '1');
        b.textContent = text;
        // Prevent stage pointer handlers (lasso/clear selection)
        b.addEventListener('pointerdown', (ev) => {
          try { ev.preventDefault(); } catch {}
          try { ev.stopPropagation(); } catch {}
          try { if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation(); } catch {}
        });
        return b;
      };

      const btnDup = mkSelBtn('Sao chép', '📄', false);
      const btnLock = mkSelBtn('Khóa/Mở khóa', '🔒', false);
      const btnMindmapEdit = mkSelBtn('Sửa mindmap', '🧠', false);
      const btnMindmapDone = mkSelBtn('Xong', '✓', false);
      const btnMindmapSave = mkSelBtn('Lưu', '💾', false);
      const btnBranchThickDown = mkSelBtn('Giảm dày nhánh', '−', false);
      const btnBranchThickUp = mkSelBtn('Tăng dày nhánh', '+', false);
      const inpBranchColor = document.createElement('input');
      inpBranchColor.type = 'color';
      inpBranchColor.className = 'sli-sel-color';
      inpBranchColor.setAttribute('contenteditable', 'false');
      inpBranchColor.setAttribute('data-sli-ui', '1');
      inpBranchColor.title = 'Màu nhánh';
      inpBranchColor.style.display = 'none';
      // Prevent stage pointer handlers (lasso/clear selection)
      inpBranchColor.addEventListener('pointerdown', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try { if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation(); } catch {}
      });

      const btnPickFile = mkSelBtn('Chọn tệp', '📎', false);
      const btnEditVideo = mkSelBtn('Sửa video', '✏️', false);
      const btnDel = mkSelBtn('Xóa', '✕', true);
      btnDup.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        duplicateSelected();
      });
      btnLock.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try {
          const list = getSelectedList();
          if (!list.length) return;
          const allLocked = list.every((e) => !!e?.locked);
          list.forEach((e) => {
            if (!e) return;
            e.locked = !allLocked;
          });
          notifyUiChanged(true);
        } catch {}
      });
      btnPickFile.addEventListener('click', async (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try {
          const el = getSelectedEl(design, selectedId);
          const ok = !!el && (String(el.type) === 'image' || String(el.type) === 'video') && typeof onRequestUpload === 'function';
          if (!ok) return;
          const next = await onRequestUpload({
            selectedElId: el.id,
            oldUrl: String(el.url || ''),
            kind: el.type
          });
          if (next && typeof next === 'string') {
            el.url = String(next);
            notifyUiChanged(true);
          }
        } catch (e) {
          console.warn('[SlideInfor] pick file failed', e);
        }
      });
      btnEditVideo.style.display = 'none';
      btnEditVideo.addEventListener('click', async (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try {
          const el = getSelectedEl(design, selectedId);
          if (!el || String(el.type) !== 'video' || el.locked) return;
          const src = String(el.url || '').trim();
          if (!src) {
            alert('Video chưa có URL');
            return;
          }
          // Check if SliVideoEditor is available
          if (!window.SliVideoEditor || typeof window.SliVideoEditor.showVideoEditorFromUrl !== 'function') {
            alert('Chức năng chỉnh sửa video chưa sẵn sàng');
            return;
          }
          // Show video editor with URL (will show loading overlay)
          let result = null;
          try {
            result = await window.SliVideoEditor.showVideoEditorFromUrl(src);
          } catch (err) {
            alert('Không thể mở video: ' + (err.message || err));
            return;
          }
          if (result && result.action === 'insert' && result.blob) {
            const filename = `edited_${Date.now()}.webm`;
            if (typeof onRequestUploadBlob === 'function') {
              const next = await onRequestUploadBlob({
                selectedElId: el.id,
                oldUrl: String(el.url || ''),
                blob: result.blob,
                filename: filename
              });
              if (next && typeof next === 'string') {
                el.url = String(next);
                notifyUiChanged(true);
              }
            }
          }
        } catch (e) {
          console.warn('[SlideInfor] edit video failed', e);
        }
      });
      btnDel.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        delSelected();
      });

      btnMindmapEdit.style.display = 'none';
      btnMindmapDone.style.display = 'none';
      btnMindmapSave.style.display = 'none';
      btnMindmapEdit.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try { enterInlineMindmapEdit(String(selectedId || '')); } catch {}
      });
      btnMindmapDone.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try { exitInlineMindmapEdit(String(selectedId || '')); } catch {}
      });
      btnMindmapSave.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try { requestSaveLessonNow(); } catch {}
      });

      btnBranchThickDown.style.display = 'none';
      btnBranchThickUp.style.display = 'none';
      btnBranchThickDown.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try {
          const el = getSelectedEl(design, selectedId);
          if (!el || String(el.type) !== 'branch' || el.locked) return;
          const step = 4;
          el.w0 = clamp((Number(el.w0) || 0) - step, 2, 240);
          el.w1 = clamp((Number(el.w1) || 0) - step, 2, 240);
          try { syncBranchBox(el, elsMap()); } catch { try { syncBranchBox(el); } catch {} }
          scheduleVisualUpdate();
          scheduleEmitChange();
        } catch {}
      });
      btnBranchThickUp.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        try {
          const el = getSelectedEl(design, selectedId);
          if (!el || String(el.type) !== 'branch' || el.locked) return;
          const step = 4;
          el.w0 = clamp((Number(el.w0) || 0) + step, 2, 240);
          el.w1 = clamp((Number(el.w1) || 0) + step, 2, 240);
          try { syncBranchBox(el, elsMap()); } catch { try { syncBranchBox(el); } catch {} }
          scheduleVisualUpdate();
          scheduleEmitChange();
        } catch {}
      });
      inpBranchColor.addEventListener('input', () => {
        try {
          const el = getSelectedEl(design, selectedId);
          if (!el || String(el.type) !== 'branch' || el.locked) return;
          el.color = String(inpBranchColor.value || '').trim();
          scheduleVisualUpdate();
          scheduleEmitChange();
        } catch {}
      });

      selActions.appendChild(btnPickFile);
      selActions.appendChild(btnEditVideo);
      selActions.appendChild(btnDup);
      selActions.appendChild(btnLock);
      selActions.appendChild(btnMindmapEdit);
      selActions.appendChild(btnMindmapDone);
      selActions.appendChild(btnMindmapSave);
      selActions.appendChild(inpBranchColor);
      selActions.appendChild(btnBranchThickDown);
      selActions.appendChild(btnBranchThickUp);
      selActions.appendChild(btnDel);
      selBox.appendChild(selActions);

      // Edge grips to allow moving by grabbing borders (without blocking inner clicks)
      const moveEdges = ['top', 'right', 'bottom', 'left'].map((pos) => {
        const e = document.createElement('div');
        e.className = `sli-move-edge ${pos}`;
        e.style.display = 'none';
        selBox.appendChild(e);
        return e;
      });

      // Lasso (marquee) selection box
      const lassoBox = document.createElement('div');
      lassoBox.className = 'sli-select-box';
      lassoBox.style.display = 'none';
      lassoBox.style.borderStyle = 'dashed';
      lassoBox.style.opacity = '0.9';
      stage.appendChild(lassoBox);

      // Rotate handle (separate from selBox so it doesn't rotate with the box)
      const rotateHandle = document.createElement('div');
      rotateHandle.className = 'sli-rotate-handle';
      rotateHandle.style.display = 'none';
      rotateHandle.title = 'Xoay';
      rotateHandle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
      stage.appendChild(rotateHandle);

      const rotateLink = document.createElement('div');
      rotateLink.className = 'sli-rotate-link';
      rotateLink.style.display = 'none';
      stage.appendChild(rotateLink);

      const alignGuideV = document.createElement('div');
      alignGuideV.className = 'sli-align-guide sli-align-guide-v';
      stage.appendChild(alignGuideV);

      const alignGuideH = document.createElement('div');
      alignGuideH.className = 'sli-align-guide sli-align-guide-h';
      stage.appendChild(alignGuideH);

      const handles = ['nw','ne','sw','se'].map((pos) => {
        const h = document.createElement('div');
        h.className = `sli-handle ${pos}`;
        h.style.display = 'none';
        selBox.appendChild(h);
        return h;
      });

      function hideAlignGuides() {
        alignGuideV.style.display = 'none';
        alignGuideH.style.display = 'none';
      }

      function updateAlignGuides(guides) {
        const x = Number(guides?.x);
        const y = Number(guides?.y);
        if (Number.isFinite(x)) {
          alignGuideV.style.display = 'block';
          alignGuideV.style.left = `${x}px`;
        } else {
          alignGuideV.style.display = 'none';
        }
        if (Number.isFinite(y)) {
          alignGuideH.style.display = 'block';
          alignGuideH.style.top = `${y}px`;
        } else {
          alignGuideH.style.display = 'none';
        }
      }

      function getGuideBoundsForRect(x, y, w, h) {
        const left = Number(x) || 0;
        const top = Number(y) || 0;
        const width = Math.max(0, Number(w) || 0);
        const height = Math.max(0, Number(h) || 0);
        return {
          left,
          top,
          right: left + width,
          bottom: top + height
        };
      }

      function getDragSelectionBounds(d, dx, dy) {
        if (!d) return null;
        if (d.mode === 'move') {
          const cur = getSelectedEl(design, selectedId);
          if (!cur) return null;
          return getGuideBoundsForRect((Number(d.ox) || 0) + dx, (Number(d.oy) || 0) + dy, cur.w, cur.h);
        }
        if (d.mode !== 'move-group') return null;
        const list = Array.isArray(d.group) ? d.group : [];
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        list.forEach((rec) => {
          const cur = getSelectedEl(design, rec.id);
          if (!cur) return;
          const rect = getGuideBoundsForRect((Number(rec.ox) || 0) + dx, (Number(rec.oy) || 0) + dy, cur.w, cur.h);
          minX = Math.min(minX, rect.left);
          minY = Math.min(minY, rect.top);
          maxX = Math.max(maxX, rect.right);
          maxY = Math.max(maxY, rect.bottom);
        });
        if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) return null;
        return { left: minX, top: minY, right: maxX, bottom: maxY };
      }

      function resolveDragGuideSnap(d, rawDx, rawDy) {
        const bounds = getDragSelectionBounds(d, rawDx, rawDy);
        if (!bounds) return { dx: rawDx, dy: rawDy, guides: null };

        const excludedIds = new Set(
          d.mode === 'move-group'
            ? (Array.isArray(d.group) ? d.group.map((rec) => String(rec.id || '')) : [])
            : [String(selectedId || '')]
        );

        const stageWidth = Number(design?.stage?.width) || stageW || DEFAULT_STAGE.width;
        const stageHeight = Number(design?.stage?.height) || stageH || DEFAULT_STAGE.height;
        const verticalTargets = [0, stageWidth / 2, stageWidth];
        const horizontalTargets = [0, stageHeight / 2, stageHeight];

        const els = Array.isArray(design.elements) ? design.elements : [];
        els.forEach((item) => {
          const itemId = String(item?.id || '');
          if (!itemId || excludedIds.has(itemId)) return;
          const rect = getGuideBoundsForRect(item.x, item.y, item.w, item.h);
          verticalTargets.push(rect.left, (rect.left + rect.right) / 2, rect.right);
          horizontalTargets.push(rect.top, (rect.top + rect.bottom) / 2, rect.bottom);
        });

        const movingX = [bounds.left, (bounds.left + bounds.right) / 2, bounds.right];
        const movingY = [bounds.top, (bounds.top + bounds.bottom) / 2, bounds.bottom];
        const SNAP_THRESHOLD = 8;

        let bestX = null;
        verticalTargets.forEach((target) => {
          movingX.forEach((anchor) => {
            const delta = target - anchor;
            const dist = Math.abs(delta);
            if (dist > SNAP_THRESHOLD) return;
            if (!bestX || dist < bestX.dist) bestX = { delta, dist, target };
          });
        });

        let bestY = null;
        horizontalTargets.forEach((target) => {
          movingY.forEach((anchor) => {
            const delta = target - anchor;
            const dist = Math.abs(delta);
            if (dist > SNAP_THRESHOLD) return;
            if (!bestY || dist < bestY.dist) bestY = { delta, dist, target };
          });
        });

        return {
          dx: rawDx + (bestX ? bestX.delta : 0),
          dy: rawDy + (bestY ? bestY.delta : 0),
          guides: {
            x: bestX ? bestX.target : null,
            y: bestY ? bestY.target : null
          }
        };
      }


      function elsMap() {
        const m = new Map();
        const list = Array.isArray(design.elements) ? design.elements : [];
        list.forEach((e) => {
          const id = String(e?.id || '').trim();
          if (id) m.set(id, e);
        });
        return m;
      }

      function updateBranchDom(node, el, map) {
        if (!node || !el || String(el.type) !== 'branch') return;
        try {
          if (window.SliBranchEditor && typeof window.SliBranchEditor.updateDom === 'function') {
            window.SliBranchEditor.updateDom(node, el, map);
            return;
          }
        } catch {}
      }

      function updateBranchesAttachedTo(movedIds) {
        try {
          const ids = Array.isArray(movedIds) ? movedIds.map(String) : [];
          if (!ids.length) return;
          const map = elsMap();
          const list = Array.isArray(design.elements) ? design.elements : [];
          list.forEach((e) => {
            if (!e || String(e.type) !== 'branch') return;
            const a0 = String(e?.p0?.attachElId || '').trim();
            const a1 = String(e?.p1?.attachElId || '').trim();
            if (!a0 && !a1) return;
            if (!ids.includes(a0) && !ids.includes(a1)) return;
            const node = domById.get(String(e.id));
            if (!node) return;
            updateBranchDom(node, e, map);
          });
        } catch {}
      }

      function updateSelectionOverlay() {
        const list = getSelectedList();
        const map = elsMap();

        // Update is-selected-focus class on DOM nodes
        try {
          const selectedIdSet = new Set(Array.from(selectedIds));
          domById.forEach((node, id) => {
            const isSelected = selectedIdSet.has(id);
            node.classList.toggle('is-selected-focus', isSelected);
          });
        } catch {}

        if (!list.length) {
          try { if (__mmInlineElId) exitInlineMindmapEdit(__mmInlineElId); } catch {}
          selBox.style.display = 'none';
          selActions.style.display = 'none';
          handles.forEach(h => (h.style.display = 'none'));
          moveEdges.forEach(e => (e.style.display = 'none'));
          rotateHandle.style.display = 'none';
          rotateLink.style.display = 'none';
          inpBranchColor.style.display = 'none';
          btnBranchThickDown.style.display = 'none';
          btnBranchThickUp.style.display = 'none';
          btnMindmapEdit.style.display = 'none';
          btnMindmapDone.style.display = 'none';
          btnMindmapSave.style.display = 'none';
          btnEditVideo.style.display = 'none';
          try {
            if (stage.__sliBranch && typeof stage.__sliBranch.updateOverlay === 'function') stage.__sliBranch.updateOverlay();
          } catch {}
          return;
        }

        const multi = list.length > 1;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        list.forEach((e) => {
          if (e && String(e.type) === 'branch') {
            try { syncBranchBox(e, map); } catch {}
          }
          const x = Number(e.x) || 0;
          const y = Number(e.y) || 0;
          const w = Number(e.w) || 0;
          const h = Number(e.h) || 0;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x + w);
          maxY = Math.max(maxY, y + h);
        });
        if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
          selBox.style.display = 'none';
          handles.forEach(h => (h.style.display = 'none'));
          rotateHandle.style.display = 'none';
          rotateLink.style.display = 'none';
          return;
        }

        // Visual padding so the box doesn't sit flush on the object edge.
        const selPad = 6;

        // Rotate selection box with the selected element rotation (single selection only).
        let selRot = 0;
        try {
          if (!multi) {
            const one = getSelectedEl(design, selectedId);
            if (one && !one.locked && String(one.type) !== 'branch') selRot = Number(one.rotate) || 0;
          }
        } catch {}

        minX = minX - selPad;
        minY = minY - selPad;
        maxX = maxX + selPad;
        maxY = maxY + selPad;

        // Default: show selection box + actions (non-branch).
        selBox.style.display = 'block';
        selBox.style.left = `${minX}px`;
        selBox.style.top = `${minY}px`;
        selBox.style.width = `${Math.max(0, maxX - minX)}px`;
        selBox.style.height = `${Math.max(0, maxY - minY)}px`;
        selBox.style.transformOrigin = '50% 50%';
        selBox.style.transform = `rotate(${selRot}deg)`;

        selActions.style.display = 'flex';
        try {
          if (stage.__sliBranch && typeof stage.__sliBranch.updateOverlay === 'function') stage.__sliBranch.updateOverlay();
        } catch {}

        // Do not separately rotate selActions; it will follow selBox transform.
        try {
          selActions.style.transform = '';
          selActions.style.transformOrigin = '';
        } catch {}

        // Update lock + file buttons based on selection
        try {
          const allLocked = list.every((e) => !!e?.locked);
          btnLock.textContent = allLocked ? '🔓' : '🔒';
          btnLock.title = allLocked ? 'Mở khóa' : 'Khóa';
        } catch {}
        try {
          const single = list.length === 1;
          const el0 = single ? list[0] : null;
          const canPick = !!el0 && (String(el0.type) === 'image' || String(el0.type) === 'video') && typeof onRequestUpload === 'function' && !el0.locked;
          btnPickFile.style.display = canPick ? 'flex' : 'none';
        } catch {
          btnPickFile.style.display = 'none';
        }
        try {
          const single = list.length === 1;
          const el0 = single ? list[0] : null;
          const canEdit = !!el0 && String(el0.type) === 'video' && String(el0.url || '').trim() && typeof onRequestUploadBlob === 'function' && !el0.locked;
          btnEditVideo.style.display = canEdit ? 'flex' : 'none';
        } catch {
          btnEditVideo.style.display = 'none';
        }

        // Multi-select: only show group box; disable resize/rotate handles to keep UX minimal.
        if (multi) {
          try { if (__mmInlineElId) exitInlineMindmapEdit(__mmInlineElId); } catch {}
          handles.forEach(h => (h.style.display = 'none'));
          moveEdges.forEach(e => (e.style.display = 'block'));
          rotateHandle.style.display = 'none';
          rotateLink.style.display = 'none';
          inpBranchColor.style.display = 'none';
          btnBranchThickDown.style.display = 'none';
          btnBranchThickUp.style.display = 'none';
          btnMindmapEdit.style.display = 'none';
          btnMindmapDone.style.display = 'none';
          btnMindmapSave.style.display = 'none';
          btnEditVideo.style.display = 'none';
          try {
            if (stage.__sliBranch && typeof stage.__sliBranch.updateOverlay === 'function') stage.__sliBranch.updateOverlay();
          } catch {}
          return;
        }

        const el = getSelectedEl(design, selectedId);
        if (!el || el.locked) {
          try { if (__mmInlineElId) exitInlineMindmapEdit(__mmInlineElId); } catch {}
          handles.forEach(h => (h.style.display = 'none'));
          moveEdges.forEach(e => (e.style.display = 'none'));
          rotateHandle.style.display = 'none';
          rotateLink.style.display = 'none';
          inpBranchColor.style.display = 'none';
          btnBranchThickDown.style.display = 'none';
          btnBranchThickUp.style.display = 'none';
          btnMindmapEdit.style.display = 'none';
          btnMindmapDone.style.display = 'none';
          btnMindmapSave.style.display = 'none';
          btnEditVideo.style.display = 'none';
          try {
            if (stage.__sliBranch && typeof stage.__sliBranch.updateOverlay === 'function') stage.__sliBranch.updateOverlay();
          } catch {}
          return;
        }

        // Mindmap: allow toggling inline interaction without showing external form UI.
        if (String(el.type) === 'mindmap') {
          // If selection moved away from the current inline editing element, exit.
          try {
            if (__mmInlineElId && __mmInlineElId !== String(el.id)) exitInlineMindmapEdit(__mmInlineElId);
          } catch {}

          const isEditing = (__mmInlineElId && __mmInlineElId === String(el.id));
          btnMindmapEdit.style.display = isEditing ? 'none' : 'flex';
          btnMindmapDone.style.display = isEditing ? 'flex' : 'none';
          btnMindmapSave.style.display = isEditing ? 'flex' : 'none';
        } else {
          try { if (__mmInlineElId) exitInlineMindmapEdit(__mmInlineElId); } catch {}
          btnMindmapEdit.style.display = 'none';
          btnMindmapDone.style.display = 'none';
          btnMindmapSave.style.display = 'none';
        }

        if (String(el.type) === 'branch') {
          // Branch is edited via on-curve points; no selection box / resize / rotate.
          selBox.style.display = 'none';
          selActions.style.display = 'none';
          handles.forEach(h => (h.style.display = 'none'));
          moveEdges.forEach(e => (e.style.display = 'none'));
          rotateHandle.style.display = 'none';
          rotateLink.style.display = 'none';

          // Hide old in-box quick formatting; use branchActions instead.
          inpBranchColor.style.display = 'none';
          btnBranchThickDown.style.display = 'none';
          btnBranchThickUp.style.display = 'none';

          btnMindmapEdit.style.display = 'none';
          btnMindmapDone.style.display = 'none';
          btnMindmapSave.style.display = 'none';

          try {
            if (stage.__sliBranch && typeof stage.__sliBranch.updateOverlay === 'function') {
              stage.__sliBranch.updateOverlay();
            }
          } catch {}
          return;
        }

        try {
          if (stage.__sliBranch && typeof stage.__sliBranch.updateOverlay === 'function') stage.__sliBranch.updateOverlay();
        } catch {}
        inpBranchColor.style.display = 'none';
        btnBranchThickDown.style.display = 'none';
        btnBranchThickUp.style.display = 'none';

        handles.forEach(h => (h.style.display = 'block'));
        moveEdges.forEach(e => (e.style.display = 'block'));
        const cx = (Number(el.x) || 0) + (Number(el.w) || 0) / 2;
        const topY = (Number(el.y) || 0) - selPad;
        const handleY = topY - 26;
        rotateHandle.style.display = 'block';
        rotateHandle.style.left = `${cx - 10}px`;
        rotateHandle.style.top = `${handleY}px`;

        rotateLink.style.display = 'block';
        rotateLink.style.left = `${cx - 1}px`;
        rotateLink.style.top = `${handleY + 14}px`;
        rotateLink.style.height = `${Math.max(6, (topY - (handleY + 14)))}px`;
      }

      function applySelectionToDom() {
        if (!selectedIds.size) return;
        const ids = (selectedIds.size > 1) ? Array.from(selectedIds) : [String(selectedId || '')].filter(Boolean);
        const map = elsMap();
        ids.forEach((id) => {
          const el = getSelectedEl(design, id);
          const node = domById.get(String(id));
          if (!el || !node) return;
          if (String(el.type) === 'branch') {
            updateBranchDom(node, el, map);
            return;
          }
          node.style.left = `${Number(el.x) || 0}px`;
          node.style.top = `${Number(el.y) || 0}px`;
          node.style.width = `${Number(el.w) || 10}px`;
          node.style.height = `${Number(el.h) || 10}px`;
          node.style.transform = `rotate(${Number(el.rotate) || 0}deg)`;
          node.style.zIndex = String(Number(el.z) || 0);
          if (String(el.type) === 'embed') {
            try {
              const wrap = node.querySelector('.sli-embed-scale-wrap');
              if (wrap) {
                const bw = Math.max(1, Number(wrap.getAttribute('data-basew')) || Number(el.baseW) || Number(el.w) || 1);
                const bh = Math.max(1, Number(wrap.getAttribute('data-baseh')) || Number(el.baseH) || Number(el.h) || 1);
                const cw = Math.max(1, Number(el.w) || 1);
                const ch = Math.max(1, Number(el.h) || 1);
                const sc = Math.min(cw / bw, ch / bh);
                wrap.style.width = `${bw}px`;
                wrap.style.height = `${bh}px`;
                wrap.style.transform = `scale(${sc.toFixed(4)})`;
                wrap.style.transformOrigin = '0 0';
              }
            } catch {}
          }
        });
      }

      // While dragging/resizing: avoid re-rendering props; just update inputs.
      function updatePropsInputs() {
        if (!propsEl || !propsEl.classList.contains('is-open')) return;
        const el = getSelectedEl(design, selectedId);
        if (!el) return;
        const xEl = propsEl.querySelector('#sliX');
        const yEl = propsEl.querySelector('#sliY');
        const wEl = propsEl.querySelector('#sliW');
        const hEl = propsEl.querySelector('#sliH');
        if (xEl) xEl.value = String(Number(el.x) || 0);
        if (yEl) yEl.value = String(Number(el.y) || 0);
        if (wEl) wEl.value = String(Number(el.w) || 0);
        if (hEl) hEl.value = String(Number(el.h) || 0);
      }

      // Throttle change emits during drag/resize (deepClone can be expensive).
      let __emitTimer = null;
      function scheduleEmitChange() {
        if (__emitTimer) return;
        __emitTimer = setTimeout(() => {
          __emitTimer = null;
          emitChange();
        }, 90);
      }

      // Batch visual updates for smooth pointermove.
      let __raf = 0;
      function scheduleVisualUpdate() {
        if (__raf) return;
        __raf = requestAnimationFrame(() => {
          __raf = 0;
          applySelectionToDom();
          updateSelectionOverlay();
          updatePropsInputs();
        });
      }

      // Install Branch editor module (optional). It registers capture listeners so
      // branch interactions don't need to be implemented inside SlideInfor core.
      try {
        if (window.SliBranchEditor && typeof window.SliBranchEditor.install === 'function') {
          window.SliBranchEditor.install({
            stage,
            canvasWrap,
            getDesign: () => design,
            getSelectedId: () => selectedId,
            getSelectedList,
            getSelectedEl,
            setSelected,
            duplicateSelected,
            delSelected,
            notifyUiChanged,
            scheduleVisualUpdate,
            scheduleEmitChange,
            pointerToStage,
            elsMap,
            renderRibbon,
            renderProps,
            updateSelectionOverlay,
            setBranchTextBoxOpen,
            emitChange,
            // Optional: let module flush any pending change timer before final emit.
            flushEmit: () => {
              try {
                if (__emitTimer) {
                  clearTimeout(__emitTimer);
                  __emitTimer = null;
                }
              } catch {}
            },
            syncBranchBox
          });
        }
      } catch {}

      function hitTestId(target) {
        const node = target && target.closest ? target.closest('[data-el]') : null;
        return node ? String(node.getAttribute('data-el') || '') : '';
      }

      // When elements overlap (e.g., multiple branches close together), event.target
      // only gives the top-most node. This collects *all* stacked element ids under
      // the pointer so we can cycle selection.
      function hitTestIdsAtPointer(ev) {
        try {
          if (!ev || !Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return [];
          if (typeof document.elementsFromPoint !== 'function') return [];
          const nodes = document.elementsFromPoint(ev.clientX, ev.clientY);
          const out = [];
          nodes.forEach((n) => {
            try {
              if (!n || !n.closest) return;
              // Ignore editor UI overlays.
              if (n.closest('[data-sli-ui="1"]')) return;
              const elNode = n.closest('[data-el]');
              if (!elNode) return;
              const id = String(elNode.getAttribute('data-el') || '');
              if (!id) return;
              if (!out.includes(id)) out.push(id);
            } catch {}
          });
          return out;
        } catch {
          return [];
        }
      }

      let __pickCycle = { x: 0, y: 0, time: 0, key: '', idx: 0 };
      const pickCycleNext = (ev, ids) => {
        const key = Array.isArray(ids) ? ids.join('|') : '';
        const now = Date.now();
        const sameSpot = (Math.abs((Number(ev.clientX) || 0) - (Number(__pickCycle.x) || 0)) <= 2)
          && (Math.abs((Number(ev.clientY) || 0) - (Number(__pickCycle.y) || 0)) <= 2)
          && ((now - (Number(__pickCycle.time) || 0)) <= 700)
          && (String(__pickCycle.key || '') === String(key || ''));

        let idx = 0;
        if (sameSpot) {
          idx = ((Number(__pickCycle.idx) || 0) + 1) % Math.max(1, ids.length);
        } else {
          // If cycling starts with Alt+click, prefer starting from the next of current selection.
          const cur = String(selectedId || '');
          const at = cur ? ids.indexOf(cur) : -1;
          idx = (at >= 0) ? ((at + 1) % Math.max(1, ids.length)) : 0;
        }

        __pickCycle = { x: Number(ev.clientX) || 0, y: Number(ev.clientY) || 0, time: now, key, idx };
        return ids[idx] || '';
      };

      // Some question types may render interactive answer controls inside the element.
      // When the user clicks those controls, we should not pop the floating authoring popup
      // (and should not start dragging the element).
      function isQuestionAnswerInteractionTarget(target) {
        try {
          if (!target || !target.closest) return false;
          const qNode = target.closest('.sli-question[data-el]');
          if (!qNode) return false;
          // Clicking the outer box is for selecting/moving (allow popup).
          if (target === qNode) return false;
          // Heuristic: common interactive/answer nodes.
          const sel = [
            'input',
            'textarea',
            'select',
            'button',
            'label',
            'a',
            '.sli-tf-opt',
            '.opt-item',
            '.options-list',
            '.fill-slot',
            '.fill-options'
          ].join(',');
          return !!target.closest(sel);
        } catch {
          return false;
        }
      }

      function rectFromPoints(a, b) {
        const x1 = Number(a.x) || 0;
        const y1 = Number(a.y) || 0;
        const x2 = Number(b.x) || 0;
        const y2 = Number(b.y) || 0;
        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const right = Math.max(x1, x2);
        const bottom = Math.max(y1, y2);
        return { left, top, right, bottom, width: right - left, height: bottom - top };
      }

      function rectIntersects(a, b) {
        return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
      }

      function lassoPick(rect) {
        const out = [];
        const els = Array.isArray(design.elements) ? design.elements : [];
        els.forEach((e) => {
          const r = {
            left: Number(e.x) || 0,
            top: Number(e.y) || 0,
            right: (Number(e.x) || 0) + (Number(e.w) || 0),
            bottom: (Number(e.y) || 0) + (Number(e.h) || 0)
          };
          if (rectIntersects(rect, r)) out.push(String(e.id));
        });
        return out;
      }

      let drag = null;

      function pointerToStage(ev) {
        const rect = stage.getBoundingClientRect();
        // reverse transform: translate+scale applied on stage via CSS
        // We can compute scale from its transform (matrix)
        const tr = window.getComputedStyle(stage).transform;
        let scale = 1;
        if (tr && tr !== 'none') {
          const m = tr.match(/matrix\(([^)]+)\)/);
          if (m) {
            const parts = m[1].split(',').map(x => Number(x.trim()));
            if (parts.length >= 4 && Number.isFinite(parts[0])) scale = parts[0];
          }
        }
        const x = (ev.clientX - rect.left) / scale;
        const y = (ev.clientY - rect.top) / scale;
        return { x, y };
      }

      stage.addEventListener('pointerdown', (ev) => {
        try { hostEl.focus({ preventScroll: true }); } catch {}
        // Hit-test: support cycling through overlapping elements.
        let id = hitTestId(ev.target);
        let stacked = [];
        try {
          stacked = hitTestIdsAtPointer(ev);
          if (stacked.length) id = stacked[0];
        } catch {}

        // Alt+click (or repeated click at same position) cycles through overlapped candidates.
        try {
          if (id && Array.isArray(stacked) && stacked.length > 1 && (ev.altKey)) {
            id = pickCycleNext(ev, stacked);
          } else if (id && Array.isArray(stacked) && stacked.length > 1) {
            // Repeated click cycle without modifier.
            id = pickCycleNext(ev, stacked);
          } else {
            // Reset cycle context for non-overlap clicks.
            __pickCycle = { x: Number(ev.clientX) || 0, y: Number(ev.clientY) || 0, time: Date.now(), key: (stacked || []).join('|'), idx: 0 };
          }
        } catch {}
        if (!id) {
          hideAlignGuides();
          // Lasso selection by dragging on empty canvas.
          if (ev.button === 0) {
            const p0 = pointerToStage(ev);
            drag = {
              mode: 'lasso',
              startX: p0.x,
              startY: p0.y,
              lastX: p0.x,
              lastY: p0.y,
              additive: !!(ev.shiftKey || ev.ctrlKey || ev.metaKey),
              moved: false
            };
            lassoBox.style.display = 'block';
            lassoBox.style.left = `${p0.x}px`;
            lassoBox.style.top = `${p0.y}px`;
            lassoBox.style.width = '0px';
            lassoBox.style.height = '0px';
            stage.setPointerCapture(ev.pointerId);
            ev.preventDefault();
            return;
          }

          clearSelection();
          renderRibbon();
          renderProps();
          updateSelectionOverlay();
          return;
        }

        // Multi-select toggle with Shift/Ctrl (Windows-like)
        if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
          toggleSelected(id);
          renderRibbon();
          renderProps();
          updateSelectionOverlay();
          ev.preventDefault();
          return;
        }

        // If clicking within an existing multi-selection, keep group and just focus active.
        const sid = String(id);
        if (selectedIds.size > 1 && selectedIds.has(sid)) {
          selectedId = sid;
        } else {
          setSelected(sid);
        }
        const el = getSelectedEl(design, selectedId);
        if (!el) return;

        // UX: clicking on answer/option controls should not open popup.
        if (String(el.type) === 'question' && isQuestionAnswerInteractionTarget(ev.target)) {
          // Special case: dedicated True/False layout lets user click directly to set answer.
          try {
            const opt = ev.target && ev.target.closest ? ev.target.closest('.sli-tf-opt') : null;
            if (opt) {
              const ensureQ = () => {
                if (!el.q || typeof el.q !== 'object') el.q = { type: 'choice' };
                if (!el.q.type) el.q.type = 'choice';
                return el.q;
              };
              const qq = ensureQ();
              if (String(qq.type || '') === 'boolean' && !!el.tfLayout) {
                const v = String(opt.getAttribute('data-val') || '');
                if (v === 'true' || v === 'false') {
                  qq.answer = (v === 'true');
                  renderCanvas();
                  emitChange();
                }
              }
            }
          } catch {}
          try {
            __qPopupClosedForId = String(el.id);
            hideQuestionPopup();
          } catch {}
          renderRibbon();
          renderProps();
          updateSelectionOverlay();
          // Do not start dragging; let the inner interaction (if any) proceed.
          return;
        }

        // Note element: click vào button mở popup edit ngay tại vị trí note
        if (String(el.type) === 'note') {
          const noteBtn = ev.target && ev.target.closest ? ev.target.closest('.sli-note-btn') : null;
          if (noteBtn) {
            renderRibbon();
            renderProps();
            updateSelectionOverlay();
            openNoteEditPopup(el, String(el.id), noteBtn);
            ev.preventDefault();
            return;
          }
        }

        renderRibbon();
        renderProps();
        updateSelectionOverlay();

        // allow dragging on element except when editing text
        const isTextEditing = (el.type === 'text') && (ev.target && ev.target.closest && ev.target.closest('.sli-text'));
        const isEditable = !!(ev.target && ev.target.isContentEditable);
        if (isEditable) return;
        if (el.locked) return;

        const p = pointerToStage(ev);
        if (selectedIds.size > 1) {
          const snapshot = [];
          selectedIds.forEach((id2) => {
            const e2 = getSelectedEl(design, id2);
            if (!e2 || e2.locked) return;
            if (String(e2.type) === 'branch') {
              snapshot.push({
                id: String(id2),
                kind: 'branch',
                ox: Number(e2.x) || 0,
                oy: Number(e2.y) || 0,
                p0: { x: Number(e2?.p0?.x) || 0, y: Number(e2?.p0?.y) || 0, attachElId: String(e2?.p0?.attachElId || '') },
                p1: { x: Number(e2?.p1?.x) || 0, y: Number(e2?.p1?.y) || 0, attachElId: String(e2?.p1?.attachElId || '') },
                c0: { x: Number(e2?.c0?.x) || 0, y: Number(e2?.c0?.y) || 0 },
                c1: { x: Number(e2?.c1?.x) || 0, y: Number(e2?.c1?.y) || 0 }
              });
            } else {
              snapshot.push({ id: String(id2), kind: 'box', ox: Number(e2.x) || 0, oy: Number(e2.y) || 0 });
            }
          });
          drag = {
            mode: 'move-group',
            startX: p.x,
            startY: p.y,
            group: snapshot
          };
        } else {
          if (String(el.type) === 'branch') {
            drag = {
              mode: 'move-branch',
              startX: p.x,
              startY: p.y,
              p0: { x: Number(el?.p0?.x) || 0, y: Number(el?.p0?.y) || 0, attachElId: String(el?.p0?.attachElId || '') },
              p1: { x: Number(el?.p1?.x) || 0, y: Number(el?.p1?.y) || 0, attachElId: String(el?.p1?.attachElId || '') },
              c0: { x: Number(el?.c0?.x) || 0, y: Number(el?.c0?.y) || 0 },
              c1: { x: Number(el?.c1?.x) || 0, y: Number(el?.c1?.y) || 0 }
            };
          } else {
            drag = {
              mode: 'move',
              startX: p.x,
              startY: p.y,
              ox: el.x,
              oy: el.y
            };
          }
        }
        stage.setPointerCapture(ev.pointerId);
        ev.preventDefault();
      });

      // Double-click mindmap to open editor overlay.
      stage.addEventListener('dblclick', (ev) => {
        try {
          const node = ev && ev.target && ev.target.closest ? ev.target.closest('.sli-el[data-el]') : null;
          if (!node) return;
          const id = String(node.getAttribute('data-el') || '');
          if (!id) return;
          const el = getSelectedEl(design, id);
          if (!el) return;
          
          // Note element: mở popup nhập nội dung khi double-click
          if (String(el.type) === 'note') {
            setSelected(id);
            renderRibbon();
            renderProps();
            updateSelectionOverlay();
            const noteBtn = node.querySelector('.sli-note-btn') || node;
            openNoteEditPopup(el, id, noteBtn);
            try { ev.preventDefault(); } catch {}
            return;
          }
          
          if (String(el.type) !== 'mindmap') return;
          setSelected(id);
          renderRibbon();
          renderProps();
          updateSelectionOverlay();
          openMindmapEditor(id);
          try { ev.preventDefault(); } catch {}
        } catch {}
      });

      // Resize handles
      const handleMap = { nw: [-1,-1], ne: [1,-1], sw: [-1,1], se: [1,1] };
      handles.forEach((h) => {
        h.addEventListener('pointerdown', (ev) => {
          const el = getSelectedEl(design, selectedId);
          if (!el || el.locked) return;
          const pos = String(h.className.split(' ').pop());
          const p = pointerToStage(ev);
          drag = {
            mode: 'resize',
            handle: pos,
            startX: p.x,
            startY: p.y,
            ox: el.x,
            oy: el.y,
            ow: el.w,
            oh: el.h
          };
          stage.setPointerCapture(ev.pointerId);
          ev.preventDefault();
          ev.stopPropagation();
        });
      });

      function startMoveFromSelectionBorder(ev) {
        if (!selectedIds.size || !selectedId) return;
        const el = getSelectedEl(design, selectedId);
        if (!el || el.locked) return;
        const p = pointerToStage(ev);

        if (selectedIds.size > 1) {
          const snapshot = [];
          selectedIds.forEach((id2) => {
            const e2 = getSelectedEl(design, id2);
            if (!e2 || e2.locked) return;
            if (String(e2.type) === 'branch') {
              snapshot.push({
                id: String(id2),
                kind: 'branch',
                ox: Number(e2.x) || 0,
                oy: Number(e2.y) || 0,
                p0: { x: Number(e2?.p0?.x) || 0, y: Number(e2?.p0?.y) || 0, attachElId: String(e2?.p0?.attachElId || '') },
                p1: { x: Number(e2?.p1?.x) || 0, y: Number(e2?.p1?.y) || 0, attachElId: String(e2?.p1?.attachElId || '') },
                c0: { x: Number(e2?.c0?.x) || 0, y: Number(e2?.c0?.y) || 0 },
                c1: { x: Number(e2?.c1?.x) || 0, y: Number(e2?.c1?.y) || 0 }
              });
            } else {
              snapshot.push({ id: String(id2), kind: 'box', ox: Number(e2.x) || 0, oy: Number(e2.y) || 0 });
            }
          });
          if (!snapshot.length) return;
          drag = {
            mode: 'move-group',
            startX: p.x,
            startY: p.y,
            group: snapshot
          };
        } else {
          if (String(el.type) === 'branch') {
            drag = {
              mode: 'move-branch',
              startX: p.x,
              startY: p.y,
              p0: { x: Number(el?.p0?.x) || 0, y: Number(el?.p0?.y) || 0, attachElId: String(el?.p0?.attachElId || '') },
              p1: { x: Number(el?.p1?.x) || 0, y: Number(el?.p1?.y) || 0, attachElId: String(el?.p1?.attachElId || '') },
              c0: { x: Number(el?.c0?.x) || 0, y: Number(el?.c0?.y) || 0 },
              c1: { x: Number(el?.c1?.x) || 0, y: Number(el?.c1?.y) || 0 }
            };
          } else {
            drag = {
              mode: 'move',
              startX: p.x,
              startY: p.y,
              ox: el.x,
              oy: el.y
            };
          }
        }

        stage.setPointerCapture(ev.pointerId);
        ev.preventDefault();
        ev.stopPropagation();
      }

      // Allow moving by grabbing any edge of the selection rectangle.
      moveEdges.forEach((edge) => {
        edge.addEventListener('pointerdown', (ev) => {
          try { hostEl.focus({ preventScroll: true }); } catch {}
          startMoveFromSelectionBorder(ev);
        });
      });

      // Rotate handle
      rotateHandle.addEventListener('pointerdown', (ev) => {
        const el = getSelectedEl(design, selectedId);
        if (!el || el.locked) return;
        const p = pointerToStage(ev);
        const cx = (Number(el.x) || 0) + (Number(el.w) || 0) / 2;
        const cy = (Number(el.y) || 0) + (Number(el.h) || 0) / 2;
        const a0 = Math.atan2(p.y - cy, p.x - cx);
        drag = {
          mode: 'rotate',
          cx,
          cy,
          startAngle: a0,
          or: Number(el.rotate) || 0
        };
        stage.setPointerCapture(ev.pointerId);
        ev.preventDefault();
        ev.stopPropagation();
      });

      stage.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        if (drag.mode !== 'lasso' && !selectedId) return;
        const el = getSelectedEl(design, selectedId);
        // For lasso we don't need a selected element.
        if (!el && drag.mode !== 'lasso') return;

        const p = pointerToStage(ev);
        const dx = p.x - drag.startX;
        const dy = p.y - drag.startY;
        let snappedDx = dx;
        let snappedDy = dy;

        if (drag.mode === 'move' || drag.mode === 'move-group') {
          const snap = resolveDragGuideSnap(drag, dx, dy);
          snappedDx = snap.dx;
          snappedDy = snap.dy;
          updateAlignGuides(snap.guides);
        } else {
          hideAlignGuides();
        }

        if (drag.mode === 'lasso') {
          drag.lastX = p.x;
          drag.lastY = p.y;
          if (!drag.moved) {
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
          }
          const rect = rectFromPoints({ x: drag.startX, y: drag.startY }, { x: p.x, y: p.y });
          lassoBox.style.display = 'block';
          lassoBox.style.left = `${rect.left}px`;
          lassoBox.style.top = `${rect.top}px`;
          lassoBox.style.width = `${rect.width}px`;
          lassoBox.style.height = `${rect.height}px`;

          // Live highlight via selection overlay: update selectedIds in-memory only.
          const hits = lassoPick(rect);
          if (drag.additive) {
            hits.forEach((hid) => selectedIds.add(String(hid)));
          } else {
            selectedIds.clear();
            hits.forEach((hid) => selectedIds.add(String(hid)));
          }
          const next = selectedIds.values().next();
          selectedId = (next && !next.done) ? String(next.value) : null;
          updateSelectionOverlay();
          renderRibbon();
          renderProps(true);
          return;
        }

        if (drag.mode === 'move-branch') {
          if (String(el.type) !== 'branch') return;
          const setPt = (k, v, allowAttach) => {
            if (!el[k] || typeof el[k] !== 'object') el[k] = {};
            el[k].x = clamp((Number(v?.x) || 0) + dx, POS_MIN, POS_MAX);
            el[k].y = clamp((Number(v?.y) || 0) + dy, POS_MIN, POS_MAX);
            if (allowAttach) el[k].attachElId = String(v?.attachElId || '');
          };
          setPt('p0', drag.p0, true);
          setPt('p1', drag.p1, true);
          setPt('c0', drag.c0, false);
          setPt('c1', drag.c1, false);
          try { syncBranchBox(el, elsMap()); } catch { try { syncBranchBox(el); } catch {} }
        } else if (drag.mode === 'branch-mid') {
          if (String(el.type) !== 'branch') return;
          // Move the curve by adjusting both control points so the chosen mid-point stays under the cursor.
          const t = clamp(Number(drag.t) || 0.5, 0.01, 0.99);
          const denom = 3 * (1 - t) * t;
          if (!denom) return;
          const ctrlDx = dx / denom;
          const ctrlDy = dy / denom;
          if (!el.c0 || typeof el.c0 !== 'object') el.c0 = {};
          if (!el.c1 || typeof el.c1 !== 'object') el.c1 = {};
          el.c0.x = clamp((Number(drag.c0?.x) || 0) + ctrlDx, POS_MIN, POS_MAX);
          el.c0.y = clamp((Number(drag.c0?.y) || 0) + ctrlDy, POS_MIN, POS_MAX);
          el.c1.x = clamp((Number(drag.c1?.x) || 0) + ctrlDx, POS_MIN, POS_MAX);
          el.c1.y = clamp((Number(drag.c1?.y) || 0) + ctrlDy, POS_MIN, POS_MAX);
          try { syncBranchBox(el, elsMap()); } catch { try { syncBranchBox(el); } catch {} }
        } else if (drag.mode === 'branch-point') {
          if (String(el.type) !== 'branch') return;
          const ptKey = String(drag.point || '');
          const base = (ptKey === 'p0') ? drag.p0 : (ptKey === 'p1') ? drag.p1 : null;
          if (!base) return;
          if (!el[ptKey] || typeof el[ptKey] !== 'object') el[ptKey] = {};
          el[ptKey].x = clamp((Number(base?.x) || 0) + dx, POS_MIN, POS_MAX);
          el[ptKey].y = clamp((Number(base?.y) || 0) + dy, POS_MIN, POS_MAX);
          if (ptKey === 'p0' || ptKey === 'p1') {
            // While dragging, keep endpoint detached; snapping happens on pointerup.
            el[ptKey].attachElId = '';
          }
          try { syncBranchBox(el, elsMap()); } catch { try { syncBranchBox(el); } catch {} }
        } else if (drag.mode === 'move') {
          el.x = clamp(drag.ox + snappedDx, POS_MIN, POS_MAX);
          el.y = clamp(drag.oy + snappedDy, POS_MIN, POS_MAX);

          // Update branches that attach to this element.
          try { updateBranchesAttachedTo([String(selectedId)]); } catch {}
        } else if (drag.mode === 'move-group') {
          const list = Array.isArray(drag.group) ? drag.group : [];
          const movedIds = [];
          list.forEach((rec) => {
            const e2 = getSelectedEl(design, rec.id);
            if (!e2 || e2.locked) return;
            movedIds.push(String(rec.id));
            if (String(rec.kind) === 'branch' || String(e2.type) === 'branch') {
              const setPt = (k, v, allowAttach) => {
                if (!e2[k] || typeof e2[k] !== 'object') e2[k] = {};
                  e2[k].x = clamp((Number(v?.x) || 0) + dx, POS_MIN, POS_MAX);
                  e2[k].y = clamp((Number(v?.y) || 0) + dy, POS_MIN, POS_MAX);
                if (allowAttach) e2[k].attachElId = String(v?.attachElId || '');
              };
              setPt('p0', rec.p0, true);
              setPt('p1', rec.p1, true);
              setPt('c0', rec.c0, false);
              setPt('c1', rec.c1, false);
              try { syncBranchBox(e2, elsMap()); } catch { try { syncBranchBox(e2); } catch {} }
            } else {
              e2.x = clamp((Number(rec.ox) || 0) + snappedDx, POS_MIN, POS_MAX);
              e2.y = clamp((Number(rec.oy) || 0) + snappedDy, POS_MIN, POS_MAX);
            }
          });

          // Update branches that attach to any moved element.
          try { updateBranchesAttachedTo(movedIds); } catch {}
        } else if (drag.mode === 'resize') {
          const sgn = handleMap[drag.handle] || [1,1];
          const nx = (sgn[0] < 0) ? (drag.ox + dx) : drag.ox;
          const ny = (sgn[1] < 0) ? (drag.oy + dy) : drag.oy;
          const nw = (sgn[0] < 0) ? (drag.ow - dx) : (drag.ow + dx);
          const nh = (sgn[1] < 0) ? (drag.oh - dy) : (drag.oh + dy);
          el.x = clamp(nx, POS_MIN, POS_MAX);
          el.y = clamp(ny, POS_MIN, POS_MAX);
          el.w = clamp(nw, 10, 50000);
          el.h = clamp(nh, 10, 50000);

          // Update branches that attach to this element.
          try { updateBranchesAttachedTo([String(selectedId)]); } catch {}
        } else if (drag.mode === 'rotate') {
          const a1 = Math.atan2(p.y - drag.cy, p.x - drag.cx);
          const deltaDeg = (a1 - drag.startAngle) * 180 / Math.PI;
          el.rotate = clamp((Number(drag.or) || 0) + deltaDeg, -360, 360);

          // Update branches that attach to this element.
          try { updateBranchesAttachedTo([String(selectedId)]); } catch {}
        }

        // Auto-scroll mượt mà khi kéo element gần lề viewport
        try {
          if (canvasWrap && (drag.mode === 'move' || drag.mode === 'move-group' || drag.mode === 'resize')) {
            const rect = canvasWrap.getBoundingClientRect();
            const scrollMargin = 60; // pixels từ lề để bắt đầu scroll
            const scrollSpeed = 8; // tốc độ scroll
            const pointerY = ev.clientY - rect.top;
            const viewH = rect.height;
            
            if (pointerY > viewH - scrollMargin) {
              // Gần lề dưới - scroll xuống
              canvasWrap.scrollBy({ top: scrollSpeed, behavior: 'auto' });
            } else if (pointerY < scrollMargin && canvasWrap.scrollTop > 0) {
              // Gần lề trên - scroll lên
              canvasWrap.scrollBy({ top: -scrollSpeed, behavior: 'auto' });
            }
          }
        } catch {}

        // Auto-expand canvas height khi kéo object xuống lề dưới (chỉ khi mở khóa)
        try {
          if (design?.autoStageHeightLocked === false && (drag.mode === 'move' || drag.mode === 'move-group' || drag.mode === 'resize')) {
            const currentStageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
            const expandMargin = 80; // pixels từ lề dưới để bắt đầu mở rộng
            
            // Tìm vị trí bottom của object đang kéo
            let objBottom = 0;
            
            if (drag.mode === 'move' && el) {
              objBottom = (Number(el.y) || 0) + (Number(el.h) || 0);
            } else if (drag.mode === 'resize' && el) {
              objBottom = (Number(el.y) || 0) + (Number(el.h) || 0);
            } else if (drag.mode === 'move-group') {
              const list = Array.isArray(drag.group) ? drag.group : [];
              list.forEach((rec) => {
                const e2 = getSelectedEl(design, rec.id);
                if (!e2 || e2.locked) return;
                const bottom = (Number(e2.y) || 0) + (Number(e2.h) || 0);
                if (bottom > objBottom) objBottom = bottom;
              });
            }
            
            // Nếu object gần chạm lề dưới canvas, tăng chiều cao canvas
            if (objBottom > currentStageH - expandMargin) {
              const newStageH = Math.ceil((objBottom + 200) / 100) * 100; // Làm tròn 100px, thêm padding 200px
              if (newStageH > currentStageH) {
                design.stage.height = newStageH;
                
                // Cập nhật trực tiếp DOM để có hiệu ứng mở rộng mượt mà
                const stageEl = canvasWrap ? canvasWrap.querySelector('.sli-stage') : null;
                if (stageEl) {
                  stageEl.style.height = `${newStageH}px`;
                  stageEl.setAttribute('data-h', String(newStageH));
                }
              }
            }
          }
        } catch {}
        // Smooth UX: update DOM directly; avoid heavy re-render per move.
        scheduleVisualUpdate();
        scheduleEmitChange();
      });

      function endDragCommit() {
        if (!drag) return;

        hideAlignGuides();

        const d = drag;

        // Finish lasso
        if (d.mode === 'lasso') {
          try {
            lassoBox.style.display = 'none';
          } catch {}

          // If it was just a click (no drag), treat as clear selection.
          if (!drag.moved) {
            clearSelection();
          }

          drag = null;
          renderRibbon();
          renderProps(false);
          updateSelectionOverlay();
          return;
        }

        // Ensure branch boxes are synced after group moves.
        try {
          if (d.mode === 'move-group') {
            const map = elsMap();
            const list = Array.isArray(d.group) ? d.group : [];
            list.forEach((rec) => {
              if (String(rec.kind) !== 'branch') return;
              const b = getSelectedEl(design, rec.id);
              if (b && String(b.type) === 'branch') {
                try { syncBranchBox(b, map); } catch { try { syncBranchBox(b); } catch {} }
              }
            });
          }
        } catch {}

        drag = null;
        try {
          if (__emitTimer) {
            clearTimeout(__emitTimer);
            __emitTimer = null;
          }
        } catch {}
        // Ensure final state is applied and persisted.
        try { applySelectionToDom(); } catch {}
        try { updateSelectionOverlay(); } catch {}
        try { renderProps(true); } catch {}
        emitChange();
      }

      stage.addEventListener('pointerup', endDragCommit);
      stage.addEventListener('pointercancel', endDragCommit);

      // Keyboard shortcuts (scoped to this editor)
      const onKeyDown = (ev) => {
        try {
          const t = ev.target;
          const tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
          const isMarkedEditorInput = !!(t && ((t.getAttribute && t.getAttribute('data-sli-editor-input') === '1') || (t.closest && t.closest('[data-sli-editor-input="1"]'))));
          const isTyping = !!(t && (t.isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select'));
          // Only when focus is within this editor.
          const focusedInside = (hostEl === document.activeElement) || (hostEl.contains(document.activeElement));
          if (!focusedInside) return;
          if (isMarkedEditorInput) return;

          const nudge = (dx, dy) => {
            if (!selectedIds.size) return false;
            const stepX = Number(dx) || 0;
            const stepY = Number(dy) || 0;
            if (!stepX && !stepY) return false;
            selectedIds.forEach((id) => {
              const el = getSelectedEl(design, id);
              if (!el || el.locked) return;
              el.x = clamp((Number(el.x) || 0) + stepX, POS_MIN, POS_MAX);
              el.y = clamp((Number(el.y) || 0) + stepY, POS_MIN, POS_MAX);
            });
            // Smooth update + persist
            try { scheduleVisualUpdate(); } catch {}
            try { scheduleEmitChange(); } catch {}
            return true;
          };

          // ESC: clear selection
          if (ev.key === 'Escape') {
            if (selectedIds.size) {
              clearSelection();
              renderRibbon();
              renderProps(false);
              updateSelectionOverlay();
              ev.preventDefault();
            }
            return;
          }

          // Ctrl+Z / Cmd+Z: undo (editor-level) when not typing inside inputs
          if (!isTyping && (ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'z' || ev.key === 'Z')) {
            try {
              if (__undo && Array.isArray(__undo.stack) && __undo.stack.length) {
                const snap = __undo.stack.pop();
                if (snap) {
                  __applyUndoSnapshot(snap);
                  ev.preventDefault();
                }
              }
            } catch {}
            return;
          }

          if (isTyping) return;

          // Arrow keys: nudge (1px, Shift=10px)
          if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
            const step = ev.shiftKey ? 10 : 1;
            let dx = 0;
            let dy = 0;
            if (ev.key === 'ArrowLeft') dx = -step;
            if (ev.key === 'ArrowRight') dx = step;
            if (ev.key === 'ArrowUp') dy = -step;
            if (ev.key === 'ArrowDown') dy = step;
            if (nudge(dx, dy)) {
              ev.preventDefault();
            }
            return;
          }

          // Ctrl+A: select all
          if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'a' || ev.key === 'A')) {
            selectAll();
            renderRibbon();
            renderProps(false);
            updateSelectionOverlay();
            ev.preventDefault();
            return;
          }

          // Delete: delete selected
          if (ev.key === 'Delete' || ev.key === 'Backspace') {
            if (selectedIds.size) {
              delSelected();
              ev.preventDefault();
            }
            return;
          }

          // Ctrl+C: copy selected elements to clipboard
          if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'c' || ev.key === 'C')) {
            if (selectedIds.size) {
              copySelectedToClipboard();
              ev.preventDefault();
            }
            return;
          }

          // Ctrl+V: paste from clipboard (elements or images from system clipboard)
          if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'v' || ev.key === 'V')) {
            // If we have elements in clipboard, paste them
            if (__elClipboard.elements && __elClipboard.elements.length) {
              pasteFromClipboard();
              ev.preventDefault();
            }
            // Otherwise, let the global paste handler deal with images
            return;
          }

          // Ctrl+D: duplicate selected elements
          if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'd' || ev.key === 'D')) {
            if (selectedIds.size) {
              duplicateSelected();
              ev.preventDefault();
            }
            return;
          }

          // Ctrl+X: cut selected elements (copy + delete)
          if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'x' || ev.key === 'X')) {
            if (selectedIds.size) {
              copySelectedToClipboard();
              delSelected();
              ev.preventDefault();
            }
            return;
          }
        } catch {}
      };

      try {
        if (hostEl.__sli_onKeyDown) window.removeEventListener('keydown', hostEl.__sli_onKeyDown, true);
        hostEl.__sli_onKeyDown = onKeyDown;
        window.addEventListener('keydown', onKeyDown, true);
      } catch {}

      const onPasteMedia = async (ev) => {
        try {
          if (!ev || !ev.clipboardData || typeof onRequestUploadBlob !== 'function') return;
          const target = ev.target;
          if (target && target.closest) {
            if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
          }
          const active = document.activeElement;
          if (active && active !== hostEl && active.closest && active.closest('[contenteditable="true"], input, textarea, select')) return;
          if (hostEl && hostEl.contains && target && !hostEl.contains(target)) return;

          const items = Array.from(ev.clipboardData.items || []);
          const mediaItem = items.find((item) => {
            const mime = String(item?.type || '').toLowerCase();
            return item && item.kind === 'file' && (mime.startsWith('image/') || mime.startsWith('video/'));
          });
          if (!mediaItem) return;

          const file = mediaItem.getAsFile ? mediaItem.getAsFile() : null;
          if (!file) return;
          const mime = String(file.type || mediaItem.type || '').toLowerCase();
          const kind = mime.startsWith('video/') ? 'video' : 'image';

          try { ev.preventDefault(); } catch {}
          try { ev.stopPropagation(); } catch {}

          const uploadedUrl = await onRequestUploadBlob({
            blob: file,
            filename: String(file.name || `${kind}_${Date.now()}${kind === 'video' ? '.mp4' : '.png'}`),
            oldUrl: '',
            kind
          });
          if (!uploadedUrl || typeof uploadedUrl !== 'string') return;
          add(kind, { url: uploadedUrl, asPageBackground: true });
          notifyUiChanged(true);
        } catch (err) {
          console.warn('[SlideInfor] paste media failed', err);
        }
      };

      try {
        if (hostEl.__sli_onPasteMedia) window.removeEventListener('paste', hostEl.__sli_onPasteMedia, true);
        hostEl.__sli_onPasteMedia = onPasteMedia;
        window.addEventListener('paste', onPasteMedia, true);
      } catch {}

      // Text edit sync
      stage.querySelectorAll('.sli-text').forEach((node) => {
        const id = String(node.getAttribute('data-el') || '');
        node.setAttribute('contenteditable', 'true');

        const normalizeRichHtmlFromEditable = (html) => {
          let s = String(html ?? '');
          // Normalize spaces/caret artifacts
          s = s.replace(/\u00a0/g, ' ');
          s = s.replace(/\u200b/g, '');
          // Normalize block wrappers created by contenteditable Enter
          try {
            s = s.replace(/<\/(div|p)>\s*<\1\b[^>]*>/gi, '<br>');
            s = s.replace(/<\/?(div|p)\b[^>]*>/gi, '');
          } catch {}
          // Trim redundant breaks
          s = s.trim();
          s = s.replace(/^(?:<br\s*\/?>\s*)+/i, '');
          s = s.replace(/(?:\s*<br\s*\/?>)+$/i, '');
          return s.trim();
        };

        // Stabilize Enter behavior: insert a line break instead of creating nested block wrappers.
        // This reduces cases where contenteditable HTML becomes inconsistent and appears to "lose" text.
        if (!node.__sliRichEnterBound) {
          node.__sliRichEnterBound = true;
          node.addEventListener('keydown', (ev) => {
            try {
              if (!ev || ev.defaultPrevented) return;
              if (String(ev.key || '') !== 'Enter') return;
              if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
              // Shift+Enter: allow browser default (often line break) to preserve expected behavior.
              if (ev.shiftKey) return;
              // Insert <br> line break for consistency.
              ev.preventDefault();
              try {
                document.execCommand('insertLineBreak');
              } catch (_) {
                try { document.execCommand('insertHTML', false, '<br>'); } catch (_) {}
              }

              // Some browsers don't reliably fire an input event for execCommand.
              // Force one so the model persists before any re-render.
              try {
                requestAnimationFrame(() => {
                  try { node.dispatchEvent(new Event('input', { bubbles: true })); } catch {}
                });
              } catch {
                try { setTimeout(() => { try { node.dispatchEvent(new Event('input', { bubbles: true })); } catch {} }, 0); } catch {}
              }
            } catch (_) {
              // ignore
            }
          }, true);
        }

        const isEmptyNode = () => {
          try {
            let txt = '';
            try {
              const clone = node.cloneNode(true);
              // Strip editor-only UI. Keep caret-pad text (minus ZWSP) so we don't
              // falsely treat a just-typed first character as empty.
              clone.querySelectorAll('.sli-empty-ui,.sli-empty-actions').forEach((n) => { try { n.remove(); } catch {} });
              txt = String(clone.textContent || '');
            } catch {
              txt = String(node.textContent || '');
            }
            txt = txt.replace(/\u00a0/g, ' ').trim();
            txt = txt.replace(/\u200b/g, '').trim();
            if (txt) return false;
            // If any meaningful element nodes exist, treat as not-empty
            const hasMeaningful = !!node.querySelector('img,video,iframe,table,svg');
            if (hasMeaningful) return false;
          } catch {}
          return true;
        };

        const ensureCaretPad = () => {
          try {
            let pad = node.querySelector('.sli-caret-pad');
            if (pad) return pad;
            pad = document.createElement('span');
            pad.className = 'sli-caret-pad';
            pad.setAttribute('data-sli-ui', '1');
            // Zero-width space gives the caret a real text node to land in.
            pad.textContent = '\u200b';
            // Keep it visually non-intrusive.
            pad.style.display = 'inline-block';
            pad.style.minWidth = '1px';
            pad.style.lineHeight = '1';
            node.insertBefore(pad, node.firstChild);
            return pad;
          } catch {
            return null;
          }
        };

        const removeCaretPad = () => {
          try {
            node.querySelectorAll('.sli-caret-pad').forEach((n) => {
              try {
                const t = String(n.textContent || '').replace(/\u200b/g, '');
                if (t) {
                  const tn = document.createTextNode(t);
                  n.replaceWith(tn);
                  // Đặt con trỏ sau text vừa gõ
                  try {
                    const sel = window.getSelection();
                    if (sel) {
                      const r = document.createRange();
                      r.setStartAfter(tn);
                      r.collapse(true);
                      sel.removeAllRanges();
                      sel.addRange(r);
                    }
                  } catch {}
                } else {
                  n.remove();
                }
              } catch {
                try { n.remove(); } catch {}
              }
            });
          } catch {}
        };

        const setEmptyClass = () => {
          const empty = isEmptyNode();
          try {
            if (empty) node.classList.add('sli-empty');
            else node.classList.remove('sli-empty');
          } catch {}

          // When empty, keep an editable caret pad so typing works immediately.
          if (empty) {
            ensureCaretPad();
          } else {
            removeCaretPad();
          }
        };

        const fileNameFromUrl = (u) => {
          const s = String(u || '').trim();
          if (!s) return '';
          const clean = s.split('#')[0].split('?')[0];
          const parts = clean.split('/');
          return String(parts[parts.length - 1] || '').trim();
        };

        const decodeUrlPart = (s) => {
          const v = String(s || '');
          try { return decodeURIComponent(v); } catch { return v; }
        };

        const fileExtFromUrl = (u) => {
          const raw = fileNameFromUrl(u);
          const name = decodeUrlPart(raw);
          const m = name.match(/\.([a-zA-Z0-9]{1,10})$/);
          return m ? String(m[1] || '').toLowerCase() : '';
        };

        const fileTypeLabelFromExt = (ext) => {
          const e = String(ext || '').toLowerCase();
          if (!e) return 'TỆP';
          const map = {
            pdf: 'PDF',
            doc: 'DOC',
            docx: 'DOCX',
            xls: 'XLS',
            xlsx: 'XLSX',
            ppt: 'PPT',
            pptx: 'PPTX',
            mp4: 'MP4',
            webm: 'WEBM',
            mov: 'MOV',
            mp3: 'MP3',
            wav: 'WAV',
            zip: 'ZIP',
            rar: 'RAR'
          };
          if (map[e]) return map[e];
          return e.toUpperCase().slice(0, 8);
        };

        const isImageExt = (ext) => {
          const e = String(ext || '').toLowerCase();
          return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(e);
        };

        const isVideoExt = (ext) => {
          const e = String(ext || '').toLowerCase();
          return ['mp4', 'webm', 'mov', 'm4v', 'ogg'].includes(e);
        };

        const buildFileLinkHtml = (url) => {
          const u = String(url || '').trim();
          const rawName = fileNameFromUrl(u);
          const name = decodeUrlPart(rawName) || 'Tệp';
          const ext = fileExtFromUrl(u);
          const label = fileTypeLabelFromExt(ext);
          const safeUrl = escapeHtml(u);
          const safeLabel = escapeHtml(label);
          const safeName = escapeHtml(name);
          return `<a class="sli-file-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer" data-ext="${escapeHtml(ext)}"><span class="sli-file-badge">${safeLabel}</span><span class="sli-file-name">${safeName}</span></a>`;
        };

        const buildEmbedHtml = (url) => {
          const u = String(url || '').trim();
          const rawName = fileNameFromUrl(u);
          const name = decodeUrlPart(rawName) || 'Tệp';
          const ext = fileExtFromUrl(u);
          const safeUrl = escapeHtml(u);
          const safeName = escapeHtml(name);

          if (isImageExt(ext)) {
            return `<div class="sli-embed-wrap" contenteditable="false" data-kind="image"><img class="sli-embed-img" src="${safeUrl}" alt="${safeName}" loading="lazy" /><div class="sli-embed-caption">${safeName}</div></div>`;
          }
          if (isVideoExt(ext)) {
            return `<div class="sli-embed-wrap" contenteditable="false" data-kind="video"><video class="sli-embed-video" src="${safeUrl}" controls preload="metadata"></video><div class="sli-embed-caption">${safeName}</div></div>`;
          }
          return buildFileLinkHtml(u);
        };

        const insertHtml = (html) => {
          const el = getSelectedEl(design, id);
          if (!el) return;

          const fitTextBoxToContent = (mode) => {
            try {
              const cur = getSelectedEl(design, id);
              if (!cur) return;
              const stageH = Number(design?.stage?.height) || DEFAULT_STAGE.height;
              const stageW = Number(design?.stage?.width) || DEFAULT_STAGE.width;
              const safeTop = clamp(design?.safeArea?.top ?? 0, 0, Math.floor(stageH / 2));
              const safeBottom = clamp(design?.safeArea?.bottom ?? 0, 0, Math.floor(stageH / 2));
              const margin = 20;

              // scrollHeight is the full content height regardless of the current box height.
              const neededH = Math.max(40, Math.ceil(node.scrollHeight || 0));
              const maxBottom = Math.max(margin, stageH - safeBottom - margin);

              if (mode === 'exact') {
                cur.h = neededH;
              } else {
                // Only grow to avoid fighting manual sizing.
                if (neededH > (Number(cur.h) || 0) - 2) cur.h = neededH;
              }

              // Keep within stage bounds by moving up if needed.
              const topLimit = safeTop + margin;
              const bottom = (Number(cur.y) || 0) + (Number(cur.h) || 0);
              if (bottom > maxBottom) {
                const newY = Math.max(topLimit, maxBottom - (Number(cur.h) || 0));
                cur.y = newY;
              }

              // Clamp x/y to reasonable range just in case.
              cur.x = clamp(cur.x ?? 0, 0, Math.max(0, stageW - 10));
              cur.y = clamp(cur.y ?? 0, 0, Math.max(0, stageH - 10));

              // Apply to DOM immediately.
              try {
                node.style.top = `${Number(cur.y) || 0}px`;
                node.style.height = `${Number(cur.h) || 10}px`;
              } catch {}

              try { updateSelectionOverlay(); } catch {}
            } catch {}
          };

          el.html = normalizeRichHtmlFromEditable(String(html || ''));
          try { node.innerHTML = String(el.html || ''); } catch {}
          setEmptyClass();
          // After inserting media/link, auto-fit box to wrap content.
          fitTextBoxToContent('exact');
          emitChange();

          // Re-fit once media finishes loading (image/video metadata).
          try {
            requestAnimationFrame(() => fitTextBoxToContent('grow'));
          } catch {}
        };

        const ensureEmptyUi = () => {
          let ui = null;
          try { ui = node.querySelector('.sli-empty-ui'); } catch {}
          if (ui) return;

          ui = document.createElement('div');
          ui.className = 'sli-empty-ui';
          ui.setAttribute('contenteditable', 'false');

          // Background is pointer-events:none via CSS; controls are pointer-events:auto.
          // Still stop propagation for controls so canvas drag/selection won't trigger.
          const stop = (ev) => {
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          };

          const btnFile = document.createElement('button');
          btnFile.type = 'button';
          btnFile.textContent = '📎 Tệp';
          btnFile.title = 'Chèn tệp vào ô text';
          btnFile.disabled = !(typeof onRequestUpload === 'function');

          const inputUrl = document.createElement('input');
          inputUrl.type = 'text';
          inputUrl.placeholder = 'Dán link…';
          inputUrl.autocomplete = 'off';

          const btnInsert = document.createElement('button');
          btnInsert.type = 'button';
          btnInsert.textContent = 'Chèn';
          btnInsert.title = 'Chèn link vào ô text';

          const doInsertUrl = () => {
            const u = String(inputUrl.value || '').trim();
            if (!u) return;
            setSelected(id);
            renderRibbon();
            renderProps(true);
            const ext = fileExtFromUrl(u);
              if (ext) insertHtml(buildEmbedHtml(u));
              else insertHtml(`<a class="sli-file-link" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer"><span class="sli-file-badge">LINK</span><span class="sli-file-name">${escapeHtml(u)}</span></a>`);
          };

          btnInsert.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
            doInsertUrl();
          });

          inputUrl.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
              doInsertUrl();
            }
          });

          // Prevent drag/select on the canvas while interacting with the controls.
          btnFile.addEventListener('pointerdown', stop, true);
          btnInsert.addEventListener('pointerdown', stop, true);
          inputUrl.addEventListener('pointerdown', stop, true);

          inputUrl.addEventListener('focus', () => {
            setSelected(id);
            renderRibbon();
            renderProps(true);
            updateSelectionOverlay();
          });

          btnFile.addEventListener('click', async (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
            if (typeof onRequestUpload !== 'function') return;
            setSelected(id);
            renderRibbon();
            renderProps(true);
            const next = await onRequestUpload({ selectedElId: id, oldUrl: '', kind: 'file' });
            if (!next || typeof next !== 'string' || !String(next).trim()) return;
            const url = String(next).trim();
            insertHtml(buildEmbedHtml(url));
          });

          ui.appendChild(btnFile);
          ui.appendChild(inputUrl);
          ui.appendChild(btnInsert);
          node.appendChild(ui);
        };

        // Ensure the empty UI exists; visibility is controlled by the empty class.
        ensureCaretPad();
        // ensureEmptyUi(); // Disabled - empty-ui hidden
        setEmptyClass();

        // Allow clicking embedded media/links without triggering canvas drag/selection.
        if (!node.__sliStopEmbedPointer) {
          node.__sliStopEmbedPointer = true;
          node.addEventListener('pointerdown', (ev) => {
            try {
              const t = ev.target;
              if (!t || !t.closest) return;
              if (t.closest('.sli-embed-wrap') || t.closest('.sli-file-link')) {
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
              }
            } catch {}
          }, true);
        }

        node.addEventListener('input', () => {
          const el = getSelectedEl(design, id);
          if (!el) return;

          // Save cleaned HTML (strip editor-only UI) without mutating the DOM,
          // so typing/caret behaves like a normal text box.
          let cleaned = '';
          try {
            const clone = node.cloneNode(true);
            clone.querySelectorAll('.sli-empty-ui,.sli-empty-actions').forEach((n) => { try { n.remove(); } catch {} });
            // Preserve any user-typed chars that may have landed inside the caret pad
            // (common when the box was empty and caret pad was used to allow immediate typing).
            clone.querySelectorAll('.sli-caret-pad').forEach((n) => {
              try {
                const t = String(n.textContent || '').replace(/\u200b/g, '');
                if (t) n.replaceWith(document.createTextNode(t));
                else n.remove();
              } catch {
                try { n.remove(); } catch {}
              }
            });
            cleaned = String(clone.innerHTML || '');
          } catch {
            cleaned = String(node.innerHTML || '');
          }

          // Strip any leftover zero-width spaces.
          cleaned = cleaned.replace(/\u200b/g, '');

          // Persist a normalized HTML representation to avoid browser-specific wrappers.
          el.html = normalizeRichHtmlFromEditable(cleaned);

          // If this text box is bound to a question, sync into question.q.text
          // (used by the True/False layout module title).
          try {
            const bindId = String(el.bindQuestionId || '').trim();
            if (bindId) {
              const qEl = getSelectedEl(design, bindId);
              if (qEl && String(qEl.type) === 'question') {
                if (!qEl.q || typeof qEl.q !== 'object') qEl.q = { type: 'boolean' };
                // Extract plain text from node (strip editor-only UI).
                let txt = '';
                try {
                  const clone = node.cloneNode(true);
                  clone.querySelectorAll('.sli-empty-ui,.sli-empty-actions').forEach((n) => { try { n.remove(); } catch {} });
                  clone.querySelectorAll('.sli-caret-pad').forEach((n) => {
                    try {
                      const t = String(n.textContent || '').replace(/\u200b/g, '');
                      if (t) n.replaceWith(document.createTextNode(t));
                      else n.remove();
                    } catch {
                      try { n.remove(); } catch {}
                    }
                  });
                  txt = String(clone.textContent || '');
                } catch {
                  txt = String(node.textContent || '');
                }
                txt = txt.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
                txt = txt.replace(/\s+/g, ' ').trim();
                qEl.q.text = txt;
              }
            }
          } catch {}

          try { setEmptyClass(); } catch {}
          emitChange();
        });

        // If an embedded image/video loads later, grow box to wrap it.
        if (!node.__sliAutoFitMedia) {
          node.__sliAutoFitMedia = true;
          const refit = () => {
            try {
              const el = getSelectedEl(design, id);
              if (!el) return;
              const neededH = Math.max(40, Math.ceil(node.scrollHeight || 0));
              if (neededH > (Number(el.h) || 0) - 2) {
                el.h = neededH;
                try { node.style.height = `${Number(el.h) || 10}px`; } catch {}
                try { updateSelectionOverlay(); } catch {}
                emitChange();
              }
            } catch {}
          };
          node.addEventListener('load', refit, true);
          node.addEventListener('loadedmetadata', refit, true);
        }
      });

      // Branch text sync (SVG textPath)
      stage.querySelectorAll('.sli-branch').forEach((node) => {
        const id = String(node.getAttribute('data-el') || '');
        const textEl = node.querySelector('.sli-branch-text-svg');
        const textPath = node.querySelector('.sli-branch-textpath');
        if (!id || !textEl || !textPath) return;
        if (!(textEl.isContentEditable || String(textEl.getAttribute('contenteditable') || '') === 'true')) return;

        const syncIntoModel = () => {
          const el = getSelectedEl(design, id);
          if (!el || String(el.type) !== 'branch') return;
          // textPath.textContent is plain text; preserve as-is.
          el.text = String(textPath.textContent || '');
          emitChange();
        };

        if (!textEl.__sliBranchTextBound) {
          textEl.__sliBranchTextBound = true;
          try { textEl.setAttribute('contenteditable', 'true'); } catch {}
          textEl.addEventListener('input', syncIntoModel);
          textEl.addEventListener('keyup', syncIntoModel);
          textEl.addEventListener('blur', syncIntoModel);
          textEl.addEventListener('focus', () => {
            try {
              setSelected(id);
              renderRibbon();
              renderProps(true);
              updateSelectionOverlay();
            } catch {}
          });
        }
      });

      // Table sheet helpers (Excel-ish): range selection + TSV copy/paste
      function __sliParseGridText(text) {
        const lines = String(text || '').replace(/\r/g, '').split('\n');
        const rows = [];
        lines.forEach((raw) => {
          const line = String(raw ?? '').trimEnd();
          if (!line.trim()) return;
          const parts = line.includes('\t') ? line.split('\t') : line.split(',');
          rows.push(parts.map((x) => String(x ?? '')));
        });
        return rows;
      }

      function __sliGridToTsv(grid, r0, c0, r1, c1) {
        const out = [];
        for (let r = r0; r <= r1; r += 1) {
          const row = [];
          for (let c = c0; c <= c1; c += 1) row.push(String(grid?.[r]?.[c] ?? ''));
          out.push(row.join('\t'));
        }
        return out.join('\n');
      }

      function __sliWriteClipboardText(text) {
        const s = String(text ?? '');
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(s);
        }
        // Fallback
        return new Promise((resolve) => {
          const ta = document.createElement('textarea');
          ta.value = s;
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          ta.style.top = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch {}
          document.body.removeChild(ta);
          resolve();
        });
      }

      function __sliGetTableById(tableId) {
        const tid = String(tableId || '');
        if (!tid) return null;
        return getSelectedEl(design, tid) || (Array.isArray(design.elements) ? design.elements.find((e) => String(e?.id) === tid) : null);
      }

      function __sliEnsureTableCells(el) {
        if (!el || el.type !== 'table') return { rows: 0, cols: 0, cells: [] };
        const rows = clamp(el.rows ?? 3, 1, 20);
        const cols = clamp(el.cols ?? 3, 1, 12);
        const cells0 = Array.isArray(el.cells) ? el.cells : (el.cells = []);
        while (cells0.length < rows) cells0.push([]);
        for (let rr = 0; rr < rows; rr += 1) {
          if (!Array.isArray(cells0[rr])) cells0[rr] = [];
          while (cells0[rr].length < cols) cells0[rr].push('');
          while (cells0[rr].length > cols) cells0[rr].pop();
        }
        while (cells0.length > rows) cells0.pop();
        return { rows, cols, cells: cells0 };
      }

      function __sliSetTableCellValue(tableId, rr, cc, value, { updateDom } = {}) {
        try {
          const tid = String(tableId || '');
          const el = __sliGetTableById(tid);
          if (!tid || !el || el.type !== 'table') return;
          const { rows, cols, cells } = __sliEnsureTableCells(el);
          const r = clamp(rr, 0, rows - 1);
          const c = clamp(cc, 0, cols - 1);
          cells[r][c] = String(value ?? '');

          if (updateDom) {
            const tableNode = stage.querySelector(`.sli-el.sli-table[data-el=\"${CSS.escape(String(tid))}\"]`);
            const grid = tableNode ? tableNode.querySelector('.sli-table-grid') : null;
            const node = grid ? grid.children[r * cols + c] : null;
            if (node) node.textContent = String(value ?? '');
          }
        } catch {}
      }

      function __sliGetRangeForTable(tableId) {
        const tid = String(tableId || '');
        if (!tid) return null;
        if (!__tableSheet || String(__tableSheet.tableId || '') !== tid) return null;
        const a = __tableSheet.anchor;
        const b = __tableSheet.active;
        if (!a || !b) return null;
        const r0 = Math.min(Number(a.r) || 0, Number(b.r) || 0);
        const r1 = Math.max(Number(a.r) || 0, Number(b.r) || 0);
        const c0 = Math.min(Number(a.c) || 0, Number(b.c) || 0);
        const c1 = Math.max(Number(a.c) || 0, Number(b.c) || 0);
        return { r0, r1, c0, c1 };
      }

      function __sliApplyTableSelectionDom(tableId) {
        try {
          const tid = String(tableId || '');
          if (!tid) return;
          const range = __sliGetRangeForTable(tid);
          const tableNode = stage.querySelector(`.sli-el.sli-table[data-el="${CSS.escape(tid)}"]`);
          if (!tableNode) return;
          const nodes = tableNode.querySelectorAll('.sli-table-cell');
          nodes.forEach((n) => {
            const r = Number(n.getAttribute('data-r'));
            const c = Number(n.getAttribute('data-c'));
            const inRange = range ? (r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1) : false;
            n.classList.toggle('is-selected', !!inRange);
            const isActive = __tableSheet && String(__tableSheet.tableId || '') === tid && __tableSheet.active
              ? (r === Number(__tableSheet.active.r) && c === Number(__tableSheet.active.c))
              : false;
            n.classList.toggle('is-active', !!isActive);
          });
        } catch {}
      }

      function __sliFocusTableCell(tableId, r, c) {
        try {
          const tid = String(tableId || '');
          const el = __sliGetTableById(tid);
          if (!tid || !el || el.type !== 'table') return;
          const rows = clamp(el.rows ?? 3, 1, 20);
          const cols = clamp(el.cols ?? 3, 1, 12);
          const rr = clamp(r, 0, rows - 1);
          const cc = clamp(c, 0, cols - 1);
          const tableNode = stage.querySelector(`.sli-el.sli-table[data-el="${CSS.escape(tid)}"]`);
          const grid = tableNode ? tableNode.querySelector('.sli-table-grid') : null;
          const child = grid ? grid.children[rr * cols + cc] : null;
          if (child && typeof child.focus === 'function') {
            try { child.focus({ preventScroll: true }); } catch { try { child.focus(); } catch {} }
          }
        } catch {}
      }

      // Table cell edit sync (editor-only)
      stage.querySelectorAll('.sli-table-cell[contenteditable="true"]').forEach((cell) => {
        if (cell.__sliBound) return;
        cell.__sliBound = true;

        // Bind global pointerup once to end drag-selection.
        if (!__tableSheetGlobalBound) {
          __tableSheetGlobalBound = true;
          try {
            document.addEventListener('pointerup', () => {
              try {
                if (__tableSheet) __tableSheet.selecting = false;
              } catch {}
            }, true);
          } catch {}
        }

        const scheduleAutoFitTable = (() => {
          let raf = 0;
          return (tableId) => {
            try {
              if (!tableId) return;
              if (raf) cancelAnimationFrame(raf);
              raf = requestAnimationFrame(() => {
                raf = 0;
                try {
                  const tableNode = stage.querySelector(`.sli-el.sli-table[data-el="${CSS.escape(String(tableId))}"]`);
                  if (!tableNode) return;
                  const el = getSelectedEl(design, tableId) || (Array.isArray(design.elements) ? design.elements.find((e) => String(e?.id) === String(tableId)) : null);
                  if (!el || el.type !== 'table') return;

                  const rows = clamp(el.rows ?? 3, 1, 20);
                  const cols = clamp(el.cols ?? 3, 1, 12);
                  const grid = tableNode.querySelector('.sli-table-grid');
                  if (!grid) return;

                  const children = grid.children;
                  const base = normalizeTableRowHeights(rows, el.rowHeightsPx);
                  const next = base.slice();
                  const minPx = 28;

                  for (let r = 0; r < rows; r++) {
                    let need = minPx;
                    for (let c = 0; c < cols; c++) {
                      const idx = r * cols + c;
                      const node = children[idx];
                      if (!node) continue;
                      const h = Math.max(Number(node.scrollHeight) || 0, Number(node.offsetHeight) || 0);
                      if (Number.isFinite(h) && h > need) need = h;
                    }
                    next[r] = Math.max(Number(next[r]) || minPx, Math.ceil(need));
                  }

                  const sum = next.reduce((s, x) => s + (Number(x) || 0), 0);
                  const prevSum = (Array.isArray(el.rowHeightsPx) ? el.rowHeightsPx : base).reduce((s, x) => s + (Number(x) || 0), 0);
                  const changed = next.some((v, i) => Math.abs((Number(v) || 0) - (Number(base[i]) || 0)) > 0.5);

                  if (changed || sum > (Number(el.h) || 0) + 1 || sum > prevSum + 1) {
                    el.rowHeightsPx = next;
                    // Only auto-grow height (never shrink) to avoid jumpy UI.
                    if (sum > (Number(el.h) || 0) + 1) {
                      el.h = Math.ceil(sum);
                      try { tableNode.style.height = `${Number(el.h) || 10}px`; } catch {}
                    }
                    try {
                      grid.style.gridTemplateRows = next.map((px) => `${Math.round(Number(px) || minPx)}px`).join(' ');
                    } catch {}
                    try {
                      const handles = tableNode.querySelectorAll('.sli-table-row-resize');
                      handles.forEach((h) => {
                        const i0 = clamp(Number(h.getAttribute('data-row')) + 1, 1, rows - 1);
                        const y = next.slice(0, i0).reduce((s, x) => s + (Number(x) || 0), 0);
                        h.style.top = y + 'px';
                      });
                    } catch {}
                    try { updateSelectionOverlay(); } catch {}
                    scheduleEmitChange();
                  }
                } catch {}
              });
            } catch {}
          };
        })();

        const onInput = () => {
          try {
            const tableId = String(cell.closest('[data-el]')?.getAttribute('data-el') || '');
            if (!tableId) return;
            const el = getSelectedEl(design, tableId) || (Array.isArray(design.elements) ? design.elements.find((e) => String(e?.id) === tableId) : null);
            if (!el || el.type !== 'table') return;

            const r = Number(cell.getAttribute('data-r'));
            const c = Number(cell.getAttribute('data-c'));
            if (!Number.isFinite(r) || !Number.isFinite(c) || r < 0 || c < 0) return;

            const rows = clamp(el.rows ?? 3, 1, 20);
            const cols = clamp(el.cols ?? 3, 1, 12);
            if (r >= rows || c >= cols) return;

            const cells = Array.isArray(el.cells) ? el.cells : (el.cells = []);
            while (cells.length < rows) cells.push([]);
            while (Array.isArray(cells[r]) && cells[r].length < cols) cells[r].push('');
            if (!Array.isArray(cells[r])) cells[r] = [];

            const txt = String(cell.textContent || '').replace(/\u00a0/g, '');
            cells[r][c] = txt;
            scheduleAutoFitTable(tableId);
            scheduleEmitChange();
          } catch {}
        };

        cell.addEventListener('input', onInput);

        // Keep selection + sheet-like behaviors.
        const getMeta = () => {
          const tableId = String(cell.closest('[data-el]')?.getAttribute('data-el') || '');
          const el = tableId ? __sliGetTableById(tableId) : null;
          const r = Number(cell.getAttribute('data-r'));
          const c = Number(cell.getAttribute('data-c'));
          return { tableId, el, r, c };
        };

        cell.addEventListener('focus', () => {
          try {
            const { tableId, el, r, c } = getMeta();
            if (!tableId || !el || el.type !== 'table') return;

            setSelected(tableId);
            renderRibbon();
            renderProps(true);
            updateSelectionOverlay();

            // Initialize selection to active cell if none.
            if (!__tableSheet || String(__tableSheet.tableId || '') !== String(tableId)) {
              __tableSheet = { tableId, anchor: { r, c }, active: { r, c }, selecting: false, editing: false };
            } else if (!__tableSheet.anchor || !__tableSheet.active) {
              __tableSheet.anchor = { r, c };
              __tableSheet.active = { r, c };
              __tableSheet.editing = false;
            } else {
              __tableSheet.active = { r, c };
            }
            __sliApplyTableSelectionDom(tableId);
          } catch {}
        });

        cell.addEventListener('dblclick', () => {
          try {
            const { tableId, el, r, c } = getMeta();
            if (!tableId || !el || el.type !== 'table') return;
            __tableSheet = { tableId, anchor: { r, c }, active: { r, c }, selecting: false, editing: true };
            __sliApplyTableSelectionDom(tableId);
          } catch {}
        });

        cell.addEventListener('pointerdown', (ev) => {
          try {
            if (!ev || ev.button !== 0) return;
            const { tableId, el, r, c } = getMeta();
            if (!tableId || !el || el.type !== 'table') return;

            // Select the table for property panel + ribbon.
            setSelected(tableId);
            renderRibbon();
            renderProps(true);
            updateSelectionOverlay();

            const sameTable = __tableSheet && String(__tableSheet.tableId || '') === String(tableId);
            if (!sameTable || !__tableSheet.anchor || !ev.shiftKey) {
              __tableSheet = { tableId, anchor: { r, c }, active: { r, c }, selecting: true, editing: false };
            } else {
              __tableSheet.tableId = tableId;
              __tableSheet.active = { r, c };
              __tableSheet.selecting = true;
              __tableSheet.editing = false;
            }

            __sliApplyTableSelectionDom(tableId);
            __sliFocusTableCell(tableId, r, c);

            try { ev.preventDefault(); } catch {}
            try { ev.stopPropagation(); } catch {}
            try { if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation(); } catch {}
          } catch {}
        });

        cell.addEventListener('pointerenter', () => {
          try {
            const { tableId, el, r, c } = getMeta();
            if (!tableId || !el || el.type !== 'table') return;
            if (!__tableSheet || !__tableSheet.selecting) return;
            if (String(__tableSheet.tableId || '') !== String(tableId)) return;
            __tableSheet.active = { r, c };
            __sliApplyTableSelectionDom(tableId);
          } catch {}
        });

        cell.addEventListener('paste', (ev) => {
          try {
            const txt = (ev && ev.clipboardData && ev.clipboardData.getData) ? String(ev.clipboardData.getData('text/plain') || '') : '';
            if (!txt) return;
            // Only handle multi-cell paste (TSV/CSV/newlines)
            if (!(/\t|\r?\n/.test(txt))) return;

            const { tableId, el, r, c } = getMeta();
            if (!tableId || !el || el.type !== 'table') return;

            const parsed = __sliParseGridText(txt);
            if (!parsed.length) return;

            try { ev.preventDefault(); } catch {}

            const rows = clamp(el.rows ?? 3, 1, 20);
            const cols = clamp(el.cols ?? 3, 1, 12);
            const cells0 = Array.isArray(el.cells) ? el.cells : (el.cells = []);
            while (cells0.length < rows) cells0.push([]);
            for (let rr = 0; rr < rows; rr += 1) {
              if (!Array.isArray(cells0[rr])) cells0[rr] = [];
              while (cells0[rr].length < cols) cells0[rr].push('');
            }

            const tableNode = stage.querySelector(`.sli-el.sli-table[data-el="${CSS.escape(String(tableId))}"]`);
            const grid = tableNode ? tableNode.querySelector('.sli-table-grid') : null;
            const children = grid ? grid.children : null;

            let maxDr = 0;
            let maxDc = 0;
            parsed.forEach((row, dr) => {
              maxDr = Math.max(maxDr, dr);
              (Array.isArray(row) ? row : []).forEach((val, dc) => {
                maxDc = Math.max(maxDc, dc);
                const rr = r + dr;
                const cc = c + dc;
                if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) return;
                const v = String(val ?? '');
                cells0[rr][cc] = v;
                const idx2 = rr * cols + cc;
                const node2 = children ? children[idx2] : null;
                if (node2) node2.textContent = v;
              });
            });

            __tableSheet = { tableId, anchor: { r, c }, active: { r: Math.min(rows - 1, r + maxDr), c: Math.min(cols - 1, c + maxDc) }, selecting: false };
            __sliApplyTableSelectionDom(tableId);
            scheduleAutoFitTable(tableId);
            scheduleEmitChange();
          } catch {}
        });

        cell.addEventListener('keydown', (ev) => {
          try {
            if (!ev) return;
            const { tableId, el, r, c } = getMeta();
            if (!tableId || !el || el.type !== 'table') return;

            const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || '');
            const mod = isMac ? ev.metaKey : ev.ctrlKey;

            // If user is selecting text inside a cell, don't override clipboard.
            const sel = (window.getSelection && typeof window.getSelection === 'function') ? window.getSelection() : null;
            const hasTextSelection = !!(sel && !sel.isCollapsed);

            const isEditing = !!(__tableSheet && String(__tableSheet.tableId || '') === String(tableId) && __tableSheet.editing);

            if (ev.key === 'F2') {
              try { ev.preventDefault(); } catch {}
              __tableSheet = { tableId, anchor: { r, c }, active: { r, c }, selecting: false, editing: true };
              __sliApplyTableSelectionDom(tableId);
              return;
            }

            if (ev.key === 'Escape') {
              if (isEditing) {
                try { ev.preventDefault(); } catch {}
                __tableSheet.editing = false;
                __sliApplyTableSelectionDom(tableId);
              }
              return;
            }

            if (mod && (ev.key === 'c' || ev.key === 'C')) {
              if (hasTextSelection) return;
              const range = __sliGetRangeForTable(tableId);
              if (!range) return;
              try { ev.preventDefault(); } catch {}
              const grid = Array.isArray(el.cells) ? el.cells : [];
              __sliWriteClipboardText(__sliGridToTsv(grid, range.r0, range.c0, range.r1, range.c1));
              return;
            }

            if (mod && (ev.key === 'a' || ev.key === 'A')) {
              if (hasTextSelection) return;
              try { ev.preventDefault(); } catch {}
              const rows = clamp(el.rows ?? 3, 1, 20);
              const cols = clamp(el.cols ?? 3, 1, 12);
              __tableSheet = { tableId, anchor: { r: 0, c: 0 }, active: { r: rows - 1, c: cols - 1 }, selecting: false, editing: false };
              __sliApplyTableSelectionDom(tableId);
              return;
            }

            if (mod && (ev.key === 'x' || ev.key === 'X')) {
              if (hasTextSelection || isEditing) return;
              const range = __sliGetRangeForTable(tableId);
              if (!range) return;
              try { ev.preventDefault(); } catch {}

              const grid = Array.isArray(el.cells) ? el.cells : [];
              __sliWriteClipboardText(__sliGridToTsv(grid, range.r0, range.c0, range.r1, range.c1));
              for (let rr = range.r0; rr <= range.r1; rr += 1) {
                for (let cc = range.c0; cc <= range.c1; cc += 1) {
                  __sliSetTableCellValue(tableId, rr, cc, '', { updateDom: true });
                }
              }
              scheduleAutoFitTable(tableId);
              scheduleEmitChange();
              return;
            }

            if (ev.key === 'Delete') {
              if (hasTextSelection) return;
              const range = __sliGetRangeForTable(tableId);
              if (!range) return;
              try { ev.preventDefault(); } catch {}

              const rows = clamp(el.rows ?? 3, 1, 20);
              const cols = clamp(el.cols ?? 3, 1, 12);
              const cells0 = Array.isArray(el.cells) ? el.cells : (el.cells = []);
              while (cells0.length < rows) cells0.push([]);
              for (let rr = 0; rr < rows; rr += 1) {
                if (!Array.isArray(cells0[rr])) cells0[rr] = [];
                while (cells0[rr].length < cols) cells0[rr].push('');
              }

              const tableNode = stage.querySelector(`.sli-el.sli-table[data-el="${CSS.escape(String(tableId))}"]`);
              const grid = tableNode ? tableNode.querySelector('.sli-table-grid') : null;
              const children = grid ? grid.children : null;

              for (let rr = range.r0; rr <= range.r1; rr += 1) {
                for (let cc = range.c0; cc <= range.c1; cc += 1) {
                  if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
                  cells0[rr][cc] = '';
                  const idx2 = rr * cols + cc;
                  const node2 = children ? children[idx2] : null;
                  if (node2) node2.textContent = '';
                }
              }

              scheduleAutoFitTable(tableId);
              scheduleEmitChange();
              return;
            }

            // Backspace behaves like Delete in sheet mode (when not editing text)
            if (ev.key === 'Backspace' && !hasTextSelection && !isEditing) {
              const range = __sliGetRangeForTable(tableId);
              if (!range) return;
              try { ev.preventDefault(); } catch {}
              for (let rr = range.r0; rr <= range.r1; rr += 1) {
                for (let cc = range.c0; cc <= range.c1; cc += 1) {
                  __sliSetTableCellValue(tableId, rr, cc, '', { updateDom: true });
                }
              }
              scheduleAutoFitTable(tableId);
              scheduleEmitChange();
              return;
            }

            // Enter commits and moves down/up like Excel (no newline)
            if (ev.key === 'Enter') {
              try { ev.preventDefault(); } catch {}
              const rows = clamp(el.rows ?? 3, 1, 20);
              const cols = clamp(el.cols ?? 3, 1, 12);
              const dr = ev.shiftKey ? -1 : 1;
              const nr = clamp(r + dr, 0, rows - 1);
              const nc = clamp(c, 0, cols - 1);
              __tableSheet = { tableId, anchor: { r: nr, c: nc }, active: { r: nr, c: nc }, selecting: false, editing: false };
              __sliApplyTableSelectionDom(tableId);
              __sliFocusTableCell(tableId, nr, nc);
              return;
            }

            // Arrow keys navigate cells when not in edit mode.
            // Shift+Arrow expands selection range (Excel-like).
            if (!isEditing && !hasTextSelection && /^Arrow(Up|Down|Left|Right)$/.test(String(ev.key || '')) && !ev.altKey && !mod) {
              try { ev.preventDefault(); } catch {}
              const rows = clamp(el.rows ?? 3, 1, 20);
              const cols = clamp(el.cols ?? 3, 1, 12);
              let nr = r;
              let nc = c;
              if (ev.key === 'ArrowUp') nr = Math.max(0, r - 1);
              if (ev.key === 'ArrowDown') nr = Math.min(rows - 1, r + 1);
              if (ev.key === 'ArrowLeft') nc = Math.max(0, c - 1);
              if (ev.key === 'ArrowRight') nc = Math.min(cols - 1, c + 1);

              if (ev.shiftKey) {
                const anchor0 = (__tableSheet && String(__tableSheet.tableId || '') === String(tableId) && __tableSheet.anchor)
                  ? __tableSheet.anchor
                  : { r, c };
                __tableSheet = { tableId, anchor: { r: anchor0.r, c: anchor0.c }, active: { r: nr, c: nc }, selecting: false, editing: false };
              } else {
                __tableSheet = { tableId, anchor: { r: nr, c: nc }, active: { r: nr, c: nc }, selecting: false, editing: false };
              }
              __sliApplyTableSelectionDom(tableId);
              __sliFocusTableCell(tableId, nr, nc);
              return;
            }

            // Tab: move to next/prev cell like a sheet.
            if (ev.key === 'Tab') {
              try { ev.preventDefault(); } catch {}
              const rows = clamp(el.rows ?? 3, 1, 20);
              const cols = clamp(el.cols ?? 3, 1, 12);
              const dir = ev.shiftKey ? -1 : 1;
              let nr = r;
              let nc = c + dir;
              if (nc >= cols) { nc = 0; nr = Math.min(rows - 1, nr + 1); }
              if (nc < 0) { nc = cols - 1; nr = Math.max(0, nr - 1); }

              __tableSheet = { tableId, anchor: { r: nr, c: nc }, active: { r: nr, c: nc }, selecting: false, editing: false };
              __sliApplyTableSelectionDom(tableId);
              __sliFocusTableCell(tableId, nr, nc);
              return;
            }

            // Typing in sheet mode replaces the active cell content (Excel-like)
            if (!isEditing && !hasTextSelection && !mod && !ev.altKey && String(ev.key || '').length === 1) {
              __tableSheet = { tableId, anchor: { r, c }, active: { r, c }, selecting: false, editing: true };
              __sliApplyTableSelectionDom(tableId);
              // Replace existing content before the first character is inserted.
              __sliSetTableCellValue(tableId, r, c, '', { updateDom: true });
              scheduleAutoFitTable(tableId);
              scheduleEmitChange();
              return;
            }

            // Ensure active cell stays in sync if user clicks/edits.
            if (!__tableSheet || String(__tableSheet.tableId || '') !== String(tableId)) {
              __tableSheet = { tableId, anchor: { r, c }, active: { r, c }, selecting: false, editing: false };
              __sliApplyTableSelectionDom(tableId);
            } else if (__tableSheet.active && (Number(__tableSheet.active.r) !== r || Number(__tableSheet.active.c) !== c)) {
              __tableSheet.active = { r, c };
              __sliApplyTableSelectionDom(tableId);
            }
          } catch {}
        });
      });

      // Re-apply range selection visuals after rerender.
      try {
        if (__tableSheet && __tableSheet.tableId) __sliApplyTableSelectionDom(__tableSheet.tableId);
      } catch {}

      // Auto-fit all tables once after render (handles initial load with wrapped content)
      try {
        stage.querySelectorAll('.sli-el.sli-table[data-el]').forEach((tableNode) => {
          const tableId = String(tableNode.getAttribute('data-el') || '');
          if (!tableId) return;
          // Trigger the same logic by simulating schedule.
          // Find any cell and use its bound helper; if none, skip.
          const anyCell = tableNode.querySelector('.sli-table-cell[contenteditable="true"]');
          if (anyCell && typeof anyCell.dispatchEvent === 'function') {
            // Direct call is not accessible here; do a minimal measurement inline.
            const el = getSelectedEl(design, tableId) || (Array.isArray(design.elements) ? design.elements.find((e) => String(e?.id) === String(tableId)) : null);
            if (!el || el.type !== 'table') return;
            const rows = clamp(el.rows ?? 3, 1, 20);
            const cols = clamp(el.cols ?? 3, 1, 12);
            const grid = tableNode.querySelector('.sli-table-grid');
            if (!grid) return;
            const children = grid.children;
            const base = normalizeTableRowHeights(rows, el.rowHeightsPx);
            const next = base.slice();
            const minPx = 28;
            for (let r = 0; r < rows; r++) {
              let need = minPx;
              for (let c = 0; c < cols; c++) {
                const idx = r * cols + c;
                const node = children[idx];
                if (!node) continue;
                const h = Math.max(Number(node.scrollHeight) || 0, Number(node.offsetHeight) || 0);
                if (Number.isFinite(h) && h > need) need = h;
              }
              next[r] = Math.max(Number(next[r]) || minPx, Math.ceil(need));
            }
            const sum = next.reduce((s, x) => s + (Number(x) || 0), 0);
            el.rowHeightsPx = next;
            if (sum > (Number(el.h) || 0) + 1) {
              el.h = Math.ceil(sum);
              try { tableNode.style.height = `${Number(el.h) || 10}px`; } catch {}
            }
            try { grid.style.gridTemplateRows = next.map((px) => `${Math.round(Number(px) || minPx)}px`).join(' '); } catch {}
            try {
              const handles = tableNode.querySelectorAll('.sli-table-row-resize');
              handles.forEach((h) => {
                const i0 = clamp(Number(h.getAttribute('data-row')) + 1, 1, rows - 1);
                const y = next.slice(0, i0).reduce((s, x) => s + (Number(x) || 0), 0);
                h.style.top = y + 'px';
              });
            } catch {}
          }
        });
      } catch {}

      // Table column resize (editor-only)
      stage.querySelectorAll('.sli-table-col-resize').forEach((handle) => {
        if (handle.__sliBound) return;
        handle.__sliBound = true;

        handle.addEventListener('pointerdown', (ev) => {
          try {
            const tableNode = handle.closest('[data-el]');
            const tableId = String(tableNode?.getAttribute('data-el') || '');
            if (!tableId) return;

            const el = getSelectedEl(design, tableId) || (Array.isArray(design.elements) ? design.elements.find((e) => String(e?.id) === tableId) : null);
            if (!el || el.type !== 'table') return;
            if (el.locked) return;

            // Focus + selection
            try { hostEl.focus({ preventScroll: true }); } catch {}
            setSelected(tableId);
            renderRibbon();
            renderProps(true);
            updateSelectionOverlay();

            const cols = clamp(el.cols ?? 3, 1, 12);
            if (cols <= 1) return;
            const boundary = clamp(Number(handle.getAttribute('data-col')) + 1, 1, cols - 1);

            const rect = tableNode.getBoundingClientRect();
            const startClientX = Number(ev.clientX) || 0;
            const start = normalizeTableColWidths(cols, el.colWidths);

            const minW = 0.05;
            const applyWidthsToDom = (wArr) => {
              try {
                const grid = tableNode.querySelector('.sli-table-grid');
                if (grid) {
                  const colsCss = wArr.map((w) => `${(Number(w) * 100).toFixed(6)}%`).join(' ');
                  grid.style.gridTemplateColumns = colsCss;
                }
              } catch {}
              try {
                const handles = tableNode.querySelectorAll('.sli-table-col-resize');
                handles.forEach((h) => {
                  const i0 = clamp(Number(h.getAttribute('data-col')) + 1, 1, cols - 1);
                  const pos = wArr.slice(0, i0).reduce((s, x) => s + (Number(x) || 0), 0) * (Number(el.w) || 10);
                  h.style.left = pos + 'px';
                });
              } catch {}
            };

            const onMove = (e2) => {
              try {
                const curRectW = Math.max(1, rect.width || 1);
                const dxPx = (Number(e2.clientX) || 0) - startClientX;
                const dFrac = dxPx / curRectW;

                const next = start.slice();
                next[boundary - 1] = (Number(next[boundary - 1]) || 0) + dFrac;
                next[boundary] = (Number(next[boundary]) || 0) - dFrac;

                // Clamp adjacent columns
                next[boundary - 1] = clamp(next[boundary - 1], minW, 0.95);
                next[boundary] = clamp(next[boundary], minW, 0.95);

                // Keep total sum stable by renormalizing
                const fixed = normalizeTableColWidths(cols, next);
                el.colWidths = fixed;
                applyWidthsToDom(fixed);
                scheduleEmitChange();
              } catch {}
            };

            const onUp = () => {
              try {
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onUp);
              } catch {}
              try {
                if (__emitTimer) {
                  clearTimeout(__emitTimer);
                  __emitTimer = null;
                }
              } catch {}
              emitChange();
            };

            try {
              handle.setPointerCapture(ev.pointerId);
            } catch {}

            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onUp);

            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          } catch {}
        });
      });

      // Table row resize (editor-only)
      stage.querySelectorAll('.sli-table-row-resize').forEach((handle) => {
        if (handle.__sliBound) return;
        handle.__sliBound = true;

        handle.addEventListener('pointerdown', (ev) => {
          try {
            const tableNode = handle.closest('[data-el]');
            const tableId = String(tableNode?.getAttribute('data-el') || '');
            if (!tableId) return;

            const el = getSelectedEl(design, tableId) || (Array.isArray(design.elements) ? design.elements.find((e) => String(e?.id) === tableId) : null);
            if (!el || el.type !== 'table') return;
            if (el.locked) return;

            // Focus + selection
            try { hostEl.focus({ preventScroll: true }); } catch {}
            setSelected(tableId);
            renderRibbon();
            renderProps(true);
            updateSelectionOverlay();

            const rows = clamp(el.rows ?? 3, 1, 20);
            if (rows <= 1) return;
            const boundary = clamp(Number(handle.getAttribute('data-row')) + 1, 1, rows - 1);

            const grid = tableNode.querySelector('.sli-table-grid');
            if (!grid) return;
            const startClientY = Number(ev.clientY) || 0;
            const start = normalizeTableRowHeights(rows, el.rowHeightsPx);

            const minPx = 28;
            const applyHeightsToDom = (hArr) => {
              try {
                grid.style.gridTemplateRows = hArr.map((px) => `${Math.round(Number(px) || minPx)}px`).join(' ');
              } catch {}
              try {
                const handles = tableNode.querySelectorAll('.sli-table-row-resize');
                handles.forEach((h) => {
                  const i0 = clamp(Number(h.getAttribute('data-row')) + 1, 1, rows - 1);
                  const y = hArr.slice(0, i0).reduce((s, x) => s + (Number(x) || 0), 0);
                  h.style.top = y + 'px';
                });
              } catch {}
            };

            const onMove = (e2) => {
              try {
                const dyPx = (Number(e2.clientY) || 0) - startClientY;
                const next = start.slice();
                next[boundary - 1] = (Number(next[boundary - 1]) || 0) + dyPx;
                next[boundary] = (Number(next[boundary]) || 0) - dyPx;
                next[boundary - 1] = clamp(next[boundary - 1], minPx, 2000);
                next[boundary] = clamp(next[boundary], minPx, 2000);
                el.rowHeightsPx = next;
                // Keep overall height stable when dragging.
                el.h = Math.ceil(next.reduce((s, x) => s + (Number(x) || 0), 0));
                try { tableNode.style.height = `${Number(el.h) || 10}px`; } catch {}
                applyHeightsToDom(next);
                scheduleEmitChange();
              } catch {}
            };

            const onUp = () => {
              try {
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onUp);
              } catch {}
              try {
                if (__emitTimer) {
                  clearTimeout(__emitTimer);
                  __emitTimer = null;
                }
              } catch {}
              emitChange();
            };

            try { handle.setPointerCapture(ev.pointerId); } catch {}
            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onUp);

            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          } catch {}
        });
      });

      updateSelectionOverlay();
    }

    function renderQuestionPopup() {
      if (!qPopupEl) return;
      const el = getSelectedEl(design, selectedId);
      if (!el || String(el.type) !== 'question') {
        __qPopupClosedForId = null;
        hideQuestionPopup();
        return;
      }

      // If user closed popup for this selection, keep it hidden until selection changes.
      if (__qPopupClosedForId && String(__qPopupClosedForId) === String(el.id)) {
        hideQuestionPopup();
        return;
      }

      const ensureQ = () => {
        if (!el.q || typeof el.q !== 'object') el.q = { type: 'choice' };
        if (!el.q.type) el.q.type = 'choice';
        return el.q;
      };

      const q = ensureQ();
      const qType = String(q.type || 'choice');

      const qText = (q.text !== undefined && q.text !== null) ? String(q.text) : '';

      const coerceOptLines = (input) => {
        if (Array.isArray(input)) {
          const a = input.map((x) => String(x ?? ''));
          return a.length ? a : [''];
        }
        const s = String(input ?? '');
        const a = s.split(/\r?\n/).map((x) => String(x ?? ''));
        return a.length ? a : [''];
      };

      const optsLines = coerceOptLines(q.options);
      const parseIndex = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      };
      const choiceAns = (() => {
        if (typeof q.answer === 'number') return q.answer;
        if (typeof q.answer === 'string' && String(q.answer).trim() !== '') return parseIndex(q.answer);
        return 0;
      })();
      const multipleAns = (() => {
        if (Array.isArray(q.answer)) return q.answer.map((x) => Number(x)).filter((n) => Number.isFinite(n));
        return [];
      })();

      const renderOptRows = (kind) => {
        const isMultiple = kind === 'multiple';
        const name = isMultiple ? '' : 'sliQPCorrect';
        return optsLines.map((opt, i) => {
          const checked = isMultiple
            ? (multipleAns.includes(i) ? 'checked' : '')
            : (i === choiceAns ? 'checked' : '');
          // Parse option để hiển thị preview hình nếu có
          const parsed = window.OptionImageHelper?.parseOption(opt) || { text: opt, image: '' };
          const hasImage = !!parsed.image;
          const imgPreview = hasImage ? `<img src="${escapeHtml(parsed.image)}" style="max-height:28px;max-width:40px;border-radius:4px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event)" onerror="this.style.display='none'">` : '';
          return `
            <div style="display:flex; gap:8px; align-items:center; margin-bottom:8px;" data-sli-qpopt-row="${i}">
              <input type="${isMultiple ? 'checkbox' : 'radio'}" ${name ? `name="${name}"` : ''} data-sli-qpopt-correct="${i}" ${checked}>
              <input class="sli-input" type="text" data-sli-qpopt-input="${i}" value="${escapeHtml(parsed.text)}" placeholder="Nhập đáp án..." style="flex:1;">
              <span class="sli-opt-img-preview" data-idx="${i}">${imgPreview}</span>
              <button type="button" class="sli-btn sli-muted" data-sli-qpopt-img="${i}" title="Chèn hình" style="padding:2px 6px;">🖼️</button>
              <button type="button" class="sli-btn sli-muted" data-sli-qpopt-remove="${i}" title="Xóa">✕</button>
              <input type="hidden" data-sli-qpopt-imgurl="${i}" value="${escapeHtml(parsed.image || '')}">
            </div>
          `;
        }).join('');
      };

      const choiceEditorHtml = `
        <div class="sli-field" style="margin-bottom:10px;">
          <div class="sli-label">Các đáp án</div>
          <div class="sli-small" style="margin-top:6px;">Chọn đáp án đúng. Enter để thêm dòng mới. Dán nhiều dòng để tự tạo.</div>
          <div style="margin-top:10px;">${renderOptRows('choice')}</div>
          <button type="button" class="sli-btn" id="sliQPOptAdd">➕ Thêm đáp án</button>
        </div>
      `;

      const multipleEditorHtml = `
        <div class="sli-field" style="margin-bottom:10px;">
          <div class="sli-label">Các đáp án</div>
          <div class="sli-small" style="margin-top:6px;">Tích chọn các đáp án đúng. Enter để thêm dòng mới. Dán nhiều dòng để tự tạo.</div>
          <div style="margin-top:10px;">${renderOptRows('multiple')}</div>
          <button type="button" class="sli-btn" id="sliQPOptAdd">➕ Thêm đáp án</button>
        </div>
      `;

      const booleanEditorHtml = `
        <div class="sli-field" style="margin-bottom:10px;">
          <div class="sli-label">Đáp án đúng</div>
          <select class="sli-input" id="sliQPBool">
            <option value="true" ${(q.answer === true || String(q.answer) === 'true') ? 'selected' : ''}>✅ Đúng</option>
            <option value="false" ${(q.answer === false || String(q.answer) === 'false') ? 'selected' : ''}>❌ Sai</option>
          </select>
        </div>
      `;

      const legacyOptions = Array.isArray(q.options) ? q.options.map((x) => String(x ?? '')).join('\n') : String(q.options ?? '');
      const legacyAnswer = (q.answer !== undefined && q.answer !== null)
        ? (Array.isArray(q.answer) ? q.answer.map((x) => String(x ?? '')).join('\n') : String(q.answer))
        : '';
      const showLegacyOptionsAnswer = !(['choice', 'multiple', 'boolean', 'essay', 'upload'].includes(qType));

      qPopupEl.innerHTML = `
        <div class="sli-qpopup-head" data-sli-ui="1">
          <div class="sli-qpopup-title">📝 Soạn câu hỏi</div>
          <button type="button" class="sli-qpopup-close" id="sliQPClose" title="Đóng">✕</button>
        </div>
        <div class="sli-props-details" style="border-radius:12px;">
          <div class="sli-props-body">
            <div class="sli-field" style="margin-bottom:10px;">
              <div class="sli-label">Nội dung</div>
              <textarea class="sli-input" id="sliQPText" style="height:90px; font-family:inherit; font-weight:800;">${escapeHtml(qText)}</textarea>
            </div>
            ${qType === 'choice' ? choiceEditorHtml : ''}
            ${qType === 'multiple' ? multipleEditorHtml : ''}
            ${qType === 'boolean' ? booleanEditorHtml : ''}
            ${showLegacyOptionsAnswer ? `
              <div class="sli-field" style="margin-bottom:10px;">
                <div class="sli-label">Options (mỗi dòng 1 lựa chọn)</div>
                <textarea class="sli-input" id="sliQPOptions" style="height:90px; font-family:inherit; font-weight:800;">${escapeHtml(legacyOptions)}</textarea>
              </div>
              <div class="sli-field" style="margin-bottom:10px;">
                <div class="sli-label">Answer (tuỳ loại; có thể nhiều dòng)</div>
                <textarea class="sli-input" id="sliQPAnswer" style="height:70px; font-family:inherit; font-weight:800;">${escapeHtml(legacyAnswer)}</textarea>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      qPopupEl.classList.remove('is-hidden');

      // Bind close
      const btnClose = qPopupEl.querySelector('#sliQPClose');
      if (btnClose) {
        btnClose.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          __qPopupClosedForId = String(el.id);
          hideQuestionPopup();
        }, true);
      }

      // Reposition after render to account for popup size.
      requestAnimationFrame(() => {
        try { positionQuestionPopupNearSelected(); } catch {}
      });

      const focusOpt = (idx) => {
        try {
          const input = qPopupEl.querySelector(`[data-sli-qpopt-input="${idx}"]`);
          if (input && typeof input.focus === 'function') input.focus();
        } catch (_) {}
      };

      const writeOptionsFromInputs = () => {
        const qq = ensureQ();
        const rows = qPopupEl.querySelectorAll ? qPopupEl.querySelectorAll('[data-sli-qpopt-row]') : [];
        const lines = Array.from(rows).map((row) => {
          const idx = row.getAttribute('data-sli-qpopt-row');
          const textInput = row.querySelector(`[data-sli-qpopt-input="${idx}"]`);
          const imgInput = row.querySelector(`[data-sli-qpopt-imgurl="${idx}"]`);
          const text = String(textInput?.value ?? '').trim();
          const img = String(imgInput?.value ?? '').trim();
          // Serialize: nếu có hình thì thêm [img]url
          if (img) {
            return text ? `${text} [img]${img}` : `[img]${img}`;
          }
          return text;
        });
        qq.options = lines.join('\n');
      };

      // Handler chèn hình vào đáp án
      const handleInsertOptionImage = (idx) => {
        const lessonPath = (typeof getLessonPath === 'function') ? getLessonPath() : '';
        const row = qPopupEl.querySelector(`[data-sli-qpopt-row="${idx}"]`);
        if (!row) return;
        
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.onchange = async () => {
          const file = fileInput.files?.[0];
          if (!file) return;
          
          try {
            // Upload hình
            const form = new FormData();
            form.append('path', lessonPath);
            form.append('oldUrl', '');
            form.append('file', file, file.name || 'image.jpg');
            
            const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: form });
            const data = await resp.json();
            
            if (!data?.success || !data?.url) {
              alert('Không thể tải hình: ' + (data?.message || 'Lỗi'));
              return;
            }
            
            // Cập nhật hidden input và preview
            const imgInput = row.querySelector(`[data-sli-qpopt-imgurl="${idx}"]`);
            const previewSpan = row.querySelector(`.sli-opt-img-preview[data-idx="${idx}"]`);
            
            if (imgInput) imgInput.value = data.url;
            if (previewSpan) {
              previewSpan.innerHTML = `<img src="${escapeHtml(data.url)}" style="max-height:28px;max-width:40px;border-radius:4px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event)" onerror="this.style.display='none'">`;
            }
            
            writeOptionsFromInputs();
            renderCanvas();
            emitChange();
          } catch (e) {
            alert('Lỗi tải hình: ' + (e.message || e));
          }
        };
        fileInput.click();
      };

      // Bind image insert buttons
      qPopupEl.querySelectorAll('[data-sli-qpopt-img]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const idx = Number(btn.getAttribute('data-sli-qpopt-img'));
          handleInsertOptionImage(idx);
        });
      });

      const qTextEl = qPopupEl.querySelector('#sliQPText');
      if (qTextEl) {
        qTextEl.addEventListener('input', () => {
          const qq = ensureQ();
          qq.text = String(qTextEl.value || '');
          renderCanvas();
          emitChange();
        });
      }

      const qBool = qPopupEl.querySelector('#sliQPBool');
      if (qBool) {
        qBool.addEventListener('change', () => {
          const qq = ensureQ();
          qq.answer = (String(qBool.value) === 'true');
          renderCanvas();
          emitChange();
        });
      }

      const qOptionsEl = qPopupEl.querySelector('#sliQPOptions');
      if (qOptionsEl) {
        qOptionsEl.addEventListener('input', () => {
          const qq = ensureQ();
          qq.options = String(qOptionsEl.value || '');
          renderCanvas();
          emitChange();
        });
      }

      const qAnswerEl = qPopupEl.querySelector('#sliQPAnswer');
      if (qAnswerEl) {
        qAnswerEl.addEventListener('input', () => {
          const qq = ensureQ();
          qq.answer = String(qAnswerEl.value || '');
          renderCanvas();
          emitChange();
        });
      }

      const bindOptInputs = () => {
        const qq = ensureQ();
        const inputs = qPopupEl.querySelectorAll ? qPopupEl.querySelectorAll('[data-sli-qpopt-input]') : [];
        inputs.forEach((inp) => {
          inp.addEventListener('input', () => {
            writeOptionsFromInputs();
            renderCanvas();
            emitChange();
          });

          inp.addEventListener('keydown', (ev) => {
            if (ev.key !== 'Enter') return;
            ev.preventDefault();
            const idx = Number(inp.getAttribute('data-sli-qpopt-input'));
            const cur = (typeof qq.options === 'string') ? qq.options.split(/\r?\n/) : (Array.isArray(qq.options) ? qq.options.map((x) => String(x ?? '')) : ['']);
            const safe = cur.length ? cur.slice() : [''];
            const insertAt = (Number.isFinite(idx) ? idx + 1 : safe.length);
            safe.splice(insertAt, 0, '');
            qq.options = safe.join('\n');
            renderCanvas();
            renderQuestionPopup();
            emitChange();
            setTimeout(() => focusOpt(insertAt), 0);
          });

          inp.addEventListener('paste', (ev) => {
            try {
              const txt = (ev.clipboardData && ev.clipboardData.getData) ? String(ev.clipboardData.getData('text') || '') : '';
              if (!/\r?\n/.test(txt)) return;
              const lines = txt.split(/\r?\n/);
              if (!lines.length) return;

              ev.preventDefault();
              const idx = Number(inp.getAttribute('data-sli-qpopt-input'));
              const cur = (typeof qq.options === 'string') ? qq.options.split(/\r?\n/) : (Array.isArray(qq.options) ? qq.options.map((x) => String(x ?? '')) : ['']);
              const safe = cur.length ? cur.slice() : [''];
              const at = Number.isFinite(idx) ? idx : safe.length;
              safe[at] = String(lines[0] ?? '');
              const extra = lines.slice(1).map((x) => String(x ?? ''));
              if (extra.length) safe.splice(at + 1, 0, ...extra);
              qq.options = safe.join('\n');
              renderCanvas();
              renderQuestionPopup();
              emitChange();
              setTimeout(() => focusOpt(at + extra.length), 0);
            } catch (_) {
              // ignore
            }
          });
        });
      };

      const bindOptRemoveButtons = () => {
        const qq = ensureQ();
        const btns = qPopupEl.querySelectorAll ? qPopupEl.querySelectorAll('[data-sli-qpopt-remove]') : [];
        btns.forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-sli-qpopt-remove'));
            const cur = (typeof qq.options === 'string') ? qq.options.split(/\r?\n/) : (Array.isArray(qq.options) ? qq.options.map((x) => String(x ?? '')) : ['']);
            const safe = cur.length ? cur.slice() : [''];
            const at = Number.isFinite(idx) ? idx : -1;
            if (at < 0 || at >= safe.length) return;
            safe.splice(at, 1);
            if (!safe.length) safe.push('');

            if (String(qq.type || '') === 'choice') {
              const a = Number(qq.answer);
              if (Number.isFinite(a)) {
                if (a === at) qq.answer = 0;
                else if (a > at) qq.answer = a - 1;
              } else {
                qq.answer = 0;
              }
            }
            if (String(qq.type || '') === 'multiple') {
              const ans = Array.isArray(qq.answer) ? qq.answer.slice() : [];
              const mapped = ans
                .map((x) => Number(x))
                .filter((n) => Number.isFinite(n))
                .map((n) => (n > at ? n - 1 : n))
                .filter((n) => n !== at);
              qq.answer = Array.from(new Set(mapped)).sort((a, b) => a - b);
            }

            qq.options = safe.join('\n');
            renderCanvas();
            renderQuestionPopup();
            emitChange();
            setTimeout(() => focusOpt(Math.max(0, Math.min(at, safe.length - 1))), 0);
          });
        });
      };

      const bindOptAddButton = () => {
        const btn = qPopupEl.querySelector('#sliQPOptAdd');
        if (!btn) return;
        btn.addEventListener('click', () => {
          const qq = ensureQ();
          const cur = (typeof qq.options === 'string') ? qq.options.split(/\r?\n/) : (Array.isArray(qq.options) ? qq.options.map((x) => String(x ?? '')) : ['']);
          const safe = cur.length ? cur.slice() : [''];
          safe.push('');
          qq.options = safe.join('\n');
          renderCanvas();
          renderQuestionPopup();
          emitChange();
          setTimeout(() => focusOpt(safe.length - 1), 0);
        });
      };

      const bindCorrectSelectors = () => {
        const qq = ensureQ();
        const nodes = qPopupEl.querySelectorAll ? qPopupEl.querySelectorAll('[data-sli-qpopt-correct]') : [];
        nodes.forEach((n) => {
          n.addEventListener('change', () => {
            const idx = Number(n.getAttribute('data-sli-qpopt-correct'));
            if (!Number.isFinite(idx)) return;
            if (String(qq.type || '') === 'choice') {
              qq.answer = idx;
            } else if (String(qq.type || '') === 'multiple') {
              const checked = Array.from(nodes)
                .filter((x) => !!x.checked)
                .map((x) => Number(x.getAttribute('data-sli-qpopt-correct')))
                .filter((i) => Number.isFinite(i));
              qq.answer = Array.from(new Set(checked)).sort((a, b) => a - b);
            }
            renderCanvas();
            emitChange();
          });
        });
      };

      bindOptInputs();
      bindOptRemoveButtons();
      bindOptAddButton();
      bindCorrectSelectors();

      // Reset closed flag if popup is visible for current id
      __qPopupClosedForId = null;
    }

    function renderProps(minimal) {
      const el = getSelectedEl(design, selectedId);
      const normalizeBgm = (d) => {
        try {
          const raw = d && typeof d === 'object' ? d.bgm : null;
          if (!raw || typeof raw !== 'object') return null;
          const url = String(raw.url || '').trim();
          if (!url) return null;
          const loop = (raw.loop === undefined || raw.loop === null) ? true : !!raw.loop;
          const vr = (raw.volume === undefined || raw.volume === null) ? 0.7 : Number(raw.volume);
          const volume = Number.isFinite(vr) ? clamp(vr, 0, 1) : 0.7;
          return { url, loop, volume };
        } catch {
          return null;
        }
      };

      const bgm = normalizeBgm(design);
      const bgmUrl = bgm ? normalizeRuntimeUrl(bgm.url) : '';

      const bgmUi = bgm ? `
        <details class="sli-props-details" open>
          <summary>🎵 Nhạc nền</summary>
          <div class="sli-props-body">
            <div class="sli-small" style="margin-bottom:10px; color:#64748b;">Nhạc nền dùng khi trình chiếu SlideInfor. Đây là xem trước trong chế độ soạn.</div>
            <audio id="sliBgmPreview" controls preload="metadata" src="${escapeHtml(bgmUrl)}" style="width:100%;"></audio>
            <div class="sli-row" style="margin-top:10px;">
              <button type="button" class="sli-btn sli-muted" id="sliBgmStop" style="width:100%;">⏹ Dừng</button>
              <button type="button" class="sli-btn" id="sliBgmRemove" style="width:100%;">🗑️ Xóa nhạc</button>
            </div>
            <div class="sli-row" style="margin-top:10px; align-items:center;">
              <label style="display:flex; align-items:center; gap:8px; font-weight:900; color:#0f172a;">
                <input id="sliBgmLoop" type="checkbox" ${bgm.loop ? 'checked' : ''}>
                Lặp
              </label>
              <div style="flex:1;"></div>
            </div>
            <div class="sli-field" style="margin-top:10px;">
              <div class="sli-label">Âm lượng</div>
              <input class="sli-input" id="sliBgmVolume" type="range" min="0" max="1" step="0.01" value="${String(bgm.volume)}">
              <div class="sli-small" id="sliBgmVolumeLabel">${Math.round(bgm.volume * 100)}%</div>
            </div>
          </div>
        </details>
      ` : '';

      // UX: always show props for embedded question and mindmap elements,
      // even if Advanced mode is off.
      if (!el || (!showAdvanced && !['question', 'mindmap'].includes(String(el.type)))) {
        if (!bgmUi) {
          propsEl.classList.remove('is-open');
          propsEl.innerHTML = '';
          try { hideQuestionPopup(); } catch {}
          return;
        }
        // No element selected, but has BGM -> show BGM preview form.
        propsEl.classList.add('is-open');
        propsEl.innerHTML = `${bgmUi}`;

        const a = propsEl.querySelector('#sliBgmPreview');
        const stopBtn = propsEl.querySelector('#sliBgmStop');
        const removeBtn = propsEl.querySelector('#sliBgmRemove');
        const loopEl = propsEl.querySelector('#sliBgmLoop');
        const volEl = propsEl.querySelector('#sliBgmVolume');
        const volLab = propsEl.querySelector('#sliBgmVolumeLabel');

        if (a) {
          try { a.loop = !!bgm.loop; } catch {}
          try { a.volume = bgm.volume; } catch {}
        }
        if (stopBtn && a) {
          stopBtn.addEventListener('click', () => {
            try { a.pause(); } catch {}
            try { a.currentTime = 0; } catch {}
          });
        }
        if (removeBtn) {
          removeBtn.addEventListener('click', () => {
            const okDel = confirm('Xóa nhạc nền của SlideInfor?');
            if (!okDel) return;
            try { delete design.bgm; } catch (_) { design.bgm = null; }
            renderCanvas();
            renderRibbon();
            renderProps();
            emitChange();
          });
        }
        if (loopEl) {
          loopEl.addEventListener('change', () => {
            if (!design.bgm || typeof design.bgm !== 'object') design.bgm = { url: String(bgm.url), loop: true, volume: 0.7 };
            design.bgm.loop = !!loopEl.checked;
            try { if (a) a.loop = !!loopEl.checked; } catch {}
            emitChange();
          });
        }
        if (volEl) {
          volEl.addEventListener('input', () => {
            const v = clamp(volEl.value, 0, 1);
            if (!design.bgm || typeof design.bgm !== 'object') design.bgm = { url: String(bgm.url), loop: true, volume: 0.7 };
            design.bgm.volume = v;
            try { if (a) a.volume = v; } catch {}
            if (volLab) volLab.textContent = `${Math.round(v * 100)}%`;
            emitChange();
          });
        }

        return;
      }

      propsEl.classList.add('is-open');

      const st = el.style || (el.style = {});

      const num = (v) => (Number.isFinite(Number(v)) ? String(Number(v)) : '');

      // Animations (optional). Stored on el.animations = [ {type, group, params} ]
      const getAnim = (group) => {
        const list = Array.isArray(el.animations) ? el.animations : [];
        const g = String(group || '').trim();
        for (let i = 0; i < list.length; i += 1) {
          const a = list[i];
          if (!a || typeof a !== 'object') continue;
          if (String(a.group || '').trim() !== g) continue;
          return a;
        }
        return null;
      };

      const getAnimParamNum = (a, key, fallback) => {
        try {
          const v = a && a.params && typeof a.params === 'object' ? a.params[key] : undefined;
          const n = Number(v);
          if (Number.isFinite(n)) return n;
        } catch {}
        return fallback;
      };

      const getAnimParamStr = (a, key, fallback) => {
        try {
          const v = a && a.params && typeof a.params === 'object' ? a.params[key] : undefined;
          const s = String(v ?? '').trim();
          if (s) return s;
        } catch {}
        return String(fallback ?? '').trim();
      };

      const enterAnim = getAnim('enter');
      const enterType = enterAnim ? String(enterAnim.type || '').trim() : '';
      const enterDur = clamp(getAnimParamNum(enterAnim, 'durationMs', 450), 0, 20000);
      const enterDelay = clamp(getAnimParamNum(enterAnim, 'delayMs', 0), 0, 20000);
      const enterTrigger0 = getAnimParamStr(enterAnim, 'trigger', 'auto');
      const enterTrigger = (enterTrigger0 === 'click') ? 'click' : 'auto';

      let enterOptions = '';
      try {
        if (window.SliAnimations && typeof window.SliAnimations.listEffects === 'function') {
          const list = window.SliAnimations.listEffects({ group: 'enter' }) || [];
          enterOptions = list.map((it) => {
            const v = String(it?.id ?? '').trim();
            const t = String(it?.label ?? v).trim();
            if (!v) return '';
            return `<option value="${escapeHtml(v)}" ${v === enterType ? 'selected' : ''}>${escapeHtml(t)}</option>`;
          }).join('');
        }
      } catch {}

      const animUi = `
        <details class="sli-props-details" open>
          <summary>🎬 Animation</summary>
          <div class="sli-props-body">
            <div class="sli-field" style="margin-bottom:10px;">
              <div class="sli-label">Hiệu ứng vào (Enter)</div>
              <select class="sli-input" id="sliAnimEnterType">
                <option value="" ${enterType ? '' : 'selected'}>(Không)</option>
                ${enterOptions}
              </select>
            </div>
            <div class="sli-field" style="margin-bottom:10px;">
              <div class="sli-label">Kích hoạt</div>
              <select class="sli-input" id="sliAnimEnterTrigger">
                <option value="auto" ${enterTrigger === 'auto' ? 'selected' : ''}>Tự động</option>
                <option value="click" ${enterTrigger === 'click' ? 'selected' : ''}>Bấm chuột</option>
              </select>
            </div>
            <div class="sli-row">
              <div class="sli-field"><div class="sli-label">Delay (ms)</div><input class="sli-input" id="sliAnimEnterDelay" type="number" min="0" max="20000" value="${num(enterDelay)}"></div>
              <div class="sli-field"><div class="sli-label">Duration (ms)</div><input class="sli-input" id="sliAnimEnterDur" type="number" min="0" max="20000" value="${num(enterDur)}"></div>
            </div>
            <div class="sli-small">Animation chạy khi trình chiếu (mode: present).</div>
          </div>
        </details>
      `;

      // Slide-level animation order list (Enter)
      const pageElsForOrder = Array.isArray(design.elements) ? design.elements : [];
      const hasEnter = (e) => {
        const list = Array.isArray(e?.animations) ? e.animations : [];
        for (let i = 0; i < list.length; i += 1) {
          const a = list[i];
          if (!a || typeof a !== 'object') continue;
          if (String(a.group || '').trim() !== 'enter') continue;
          if (!String(a.type || '').trim()) continue;
          return true;
        }
        return false;
      };

      const summarizeEl = (e) => {
        const t = String(e?.type || '').trim();
        if (t === 'text') {
          const raw = String(e?.html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
          return raw ? `Text: ${raw.slice(0, 40)}` : 'Text';
        }
        if (t === 'image') {
          const u = String(e?.url || '').trim();
          return u ? `Image: ${u.split('/').pop()}` : 'Image';
        }
        if (t === 'video') {
          const u = String(e?.url || '').trim();
          return u ? `Video: ${u.split('/').pop()}` : 'Video';
        }
        if (t === 'shape') return `Shape: ${String(e?.shape || 'rect')}`;
        if (t === 'question') {
          const qType = String(e?.q?.type || e?.questionType || '').trim();
          return qType ? `Question: ${qType}` : 'Question';
        }
        if (t === 'table') return 'Table';
        if (t === 'chart') return `Chart: ${String(e?.chartType || 'bar')}`;
        if (t === 'mindmap') return 'Mindmap';
        if (t === 'branch') return 'Branch';
        return t || 'Element';
      };

      const orderCandidates = pageElsForOrder
        .filter((e) => e && !e.locked && !e.editorOnly && hasEnter(e))
        .slice();

      // Sort by explicit animOrder; fallback to z-index
      orderCandidates.sort((a, b) => {
        const ao = Number(a?.animOrder);
        const bo = Number(b?.animOrder);
        const aHas = Number.isFinite(ao);
        const bHas = Number.isFinite(bo);
        if (aHas && bHas && ao !== bo) return ao - bo;
        if (aHas && !bHas) return -1;
        if (!aHas && bHas) return 1;
        return (Number(a?.z) || 0) - (Number(b?.z) || 0);
      });

      const orderListHtml = orderCandidates.length
        ? orderCandidates.map((e, idx) => {
            const id = String(e?.id || '').trim();
            const label = summarizeEl(e);
            return `
              <div data-sli-anim-order-item="1" data-elid="${escapeHtml(id)}" style="display:flex; align-items:center; gap:8px; padding:8px; border:1px solid rgba(226,232,240,0.9); border-radius:10px; background:#fff;">
                <div class="sli-anim-order-handle" title="Kéo để sắp xếp" style="cursor:grab; user-select:none; font-weight:1000; width:18px; text-align:center; color:#64748b;">☰</div>
                <div style="flex:1; min-width:0;">
                  <div style="font-weight:900; color:#0f172a; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${idx + 1}. ${escapeHtml(label)}</div>
                </div>
                <button type="button" class="sli-btn sli-muted" data-sli-anim-move="up" title="Lên" style="padding:6px 10px;">↑</button>
                <button type="button" class="sli-btn sli-muted" data-sli-anim-move="down" title="Xuống" style="padding:6px 10px;">↓</button>
              </div>
            `;
          }).join('')
        : `<div class="sli-small" style="color:#64748b;">(Chưa có đối tượng nào có hiệu ứng Enter)</div>`;

      const orderUi = `
        <details class="sli-props-details" open>
          <summary>🧾 Thứ tự hiệu ứng (Enter)</summary>
          <div class="sli-props-body">
            <div class="sli-small" style="margin-bottom:10px;">Kéo thả (hoặc dùng ↑↓) để sắp xếp thứ tự chạy.</div>
            <div id="sliAnimOrderList" style="display:flex; flex-direction:column; gap:8px; max-height: 280px; overflow:auto;">
              ${orderListHtml}
            </div>
          </div>
        </details>
      `;

      const common = `
        <div class="sli-row">
          <div class="sli-field"><div class="sli-label">X</div><input class="sli-input" id="sliX" type="number" value="${num(el.x)}"></div>
          <div class="sli-field"><div class="sli-label">Y</div><input class="sli-input" id="sliY" type="number" value="${num(el.y)}"></div>
        </div>
        <div class="sli-row">
          <div class="sli-field"><div class="sli-label">W</div><input class="sli-input" id="sliW" type="number" value="${num(el.w)}"></div>
          <div class="sli-field"><div class="sli-label">H</div><input class="sli-input" id="sliH" type="number" value="${num(el.h)}"></div>
        </div>
        <div class="sli-field" style="margin-bottom:10px;">
          <div class="sli-label">Xoay</div>
          <input class="sli-input" id="sliRotate" type="range" min="-180" max="180" value="${num(el.rotate || 0)}">
          <div class="sli-small">${num(el.rotate || 0)}°</div>
        </div>
        <div class="sli-row">
          <div class="sli-field"><div class="sli-label">Viền</div><input class="sli-input" id="sliStroke" type="color" value="${safeCssColor(st.stroke, '#cbd5e1')}"></div>
          <div class="sli-field"><div class="sli-label">Dày</div><input class="sli-input" id="sliStrokeW" type="number" min="0" max="20" value="${num(st.strokeWidth ?? 1)}"></div>
        </div>
      `;

      // Optional extra UI shown before the common X/Y/W/H controls.
      let preCommon = '';
      let specific = '';
      if (el.type === 'text') {
        // Text style đã có trong ribbon (text-rich-format.js)
        // Chỉ giữ lại nút Khóa
        specific = `
          <div class="sli-row">
            <button type="button" class="sli-btn" id="sliLock" style="width:100%;">${el.locked ? '🔒 Đã khóa' : '🔓 Khóa'}</button>
          </div>
        `;
      } else if (el.type === 'note') {
        specific = `
          <div class="sli-field" style="margin-bottom:10px;">
            <div class="sli-label">Nhãn nút</div>
            <input class="sli-input" id="sliNoteLabel" type="text" value="${escapeHtml(String(el.label || 'Chú thích'))}" placeholder="Chú thích">
          </div>
          <div class="sli-field" style="margin-bottom:10px;">
            <div class="sli-label">Nội dung chú thích</div>
            <textarea class="sli-input" id="sliNoteText" style="height:140px; font-family:inherit; font-weight:800;">${escapeHtml(String(el.note || ''))}</textarea>
            <div class="sli-small" style="margin-top:6px;">Khi trình chiếu: bấm nút để hiện popup. Popup tự đóng khi bấm ra ngoài hoặc nhấn ✕.</div>
          </div>
          <div style="display:flex; gap:8px; margin-top:6px;">
            <button type="button" class="sli-btn" id="sliLock" style="flex:1;">${el.locked ? '🔒 ' : ''}Khóa</button>
            <span style="flex:1;"></span>
          </div>
        `;
      } else if (el.type === 'question') {
        const ensureQ = () => {
          if (!el.q || typeof el.q !== 'object') el.q = { type: 'choice' };
          if (!el.q.type) el.q.type = 'choice';
          return el.q;
        };

        const QT = window.QuestionTypeModules;
        const opts = (QT && typeof QT.getOptions === 'function')
          ? QT.getOptions({ exclude: ['info', 'content', 'master', 'mindmap'] })
          : [];
        const q = ensureQ();
        const qType = String(q.type || 'choice');
        const optHtml = (Array.isArray(opts) && opts.length)
          ? opts.map((it) => {
              const v = String(it?.value ?? '');
              const t = String(it?.label ?? v);
              if (!v) return '';
              return `<option value="${escapeHtml(v)}" ${v === qType ? 'selected' : ''}>${escapeHtml(t)}</option>`;
            }).join('')
          : `<option value="choice" ${qType === 'choice' ? 'selected' : ''}>Trắc nghiệm (1 đáp án)</option>`;

        // Properties panel: config-only + question type.
        specific = `
          <div class="sli-small" style="margin-bottom:10px;">Chỉnh nội dung câu hỏi ngay trên slide (khung “Câu hỏi” phía trên canvas).</div>
          <div class="sli-field" style="margin-bottom:10px;">
            <div class="sli-label">Loại câu hỏi</div>
            <select class="sli-input" id="sliQType">${optHtml}</select>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="sli-btn sli-muted" id="sliLock" style="flex:1;">${el.locked ? '🔒 ' : ''}Khóa</button>
            <span style="flex:1;"></span>
          </div>
        `;
      } else if (el.type === 'image' || el.type === 'video' || el.type === 'audio') {
        specific = `
          <div class="sli-field" style="margin-bottom:10px;">
            <div class="sli-label">URL</div>
            <input class="sli-input" id="sliUrl" type="text" value="${escapeHtml(el.url || '')}" placeholder="/data/... hoặc https://...">
            <div class="sli-small" style="margin-top:6px;">Có thể dán link hoặc bấm “Chọn tệp”.</div>
            <div style="display:flex; gap:8px; margin-top:8px;">
              <button type="button" class="sli-btn" id="sliPick" style="flex:1;">📁 Chọn tệp</button>
              <button type="button" class="sli-btn sli-muted" id="sliLock" style="flex:1;">${el.locked ? '🔒 ' : ''}Khóa</button>
            </div>
          </div>
        `;
        if (el.type === 'audio') {
          const auto = !!el.autoplay;
          const loop = !!el.loop;
          const vol = Number.isFinite(Number(el.volume)) ? clamp(Number(el.volume), 0, 1) : 1;
          specific += `
            <div class="sli-row" style="margin-top:10px;">
              <button type="button" class="sli-btn" id="sliAudioPlay" style="width:100%;">▶️ Phát / Tạm dừng</button>
              <button type="button" class="sli-btn sli-muted" id="sliAudioStop" style="width:100%;">⏹ Dừng</button>
            </div>
            <div class="sli-row" style="margin-top:10px; align-items:center;">
              <label style="display:flex; align-items:center; gap:8px; font-weight:900; color:#0f172a;">
                <input id="sliAudioAutoplay" type="checkbox" ${auto ? 'checked' : ''}>
                Tự phát khi trình chiếu
              </label>
            </div>
            <div class="sli-row" style="margin-top:10px; align-items:center;">
              <label style="display:flex; align-items:center; gap:8px; font-weight:900; color:#0f172a;">
                <input id="sliAudioLoop" type="checkbox" ${loop ? 'checked' : ''}>
                Lặp
              </label>
            </div>
            <div class="sli-field" style="margin-top:10px;">
              <div class="sli-label">Âm lượng</div>
              <input class="sli-input" id="sliAudioVolume" type="range" min="0" max="1" step="0.01" value="${String(vol)}">
              <div class="sli-small" id="sliAudioVolumeLabel">${Math.round(vol * 100)}%</div>
            </div>
          `;
        }
      } else if (el.type === 'shape') {
        specific = `
          <div class="sli-row">
            <div class="sli-field"><div class="sli-label">Loại</div>
              <select class="sli-input" id="sliShape">
                <option value="rect" ${String(el.shape||'rect')==='rect'?'selected':''}>Chữ nhật</option>
                <option value="ellipse" ${String(el.shape||'')==='ellipse'?'selected':''}>Elip</option>
              </select>
            </div>
            <div class="sli-field"><div class="sli-label">Màu nền</div><input class="sli-input" id="sliFill" type="color" value="${safeCssColor(st.fill, '#e2e8f0')}"></div>
          </div>
          <div class="sli-row">
            <button type="button" class="sli-btn" id="sliLock" style="width:100%;">${el.locked ? '🔒 ' : ''}Khóa</button>
            <span></span>
          </div>
        `;
      } else if (el.type === 'branch') {
        specific = `
          <div class="sli-row">
            <div class="sli-field"><div class="sli-label">Màu nhánh</div><input class="sli-input" id="sliBranchColor" type="color" value="${safeCssColor(el.color, '#334155')}"></div>
            <div class="sli-field"><div class="sli-label">&nbsp;</div><button type="button" class="sli-btn" id="sliLock" style="width:100%;">${el.locked ? '🔒 ' : ''}Khóa</button></div>
          </div>
        `;
      } else if (el.type === 'mindmap') {
        const mm0 = normalizeMindmapForEdit(el.mindmap);
        // Danh sách phân cấp đã được chuyển sang popup sát lề trái trong visual-editor.js
        preCommon = '';

        specific = `
          <div style="display:flex; gap:8px; margin-top:10px;">
            <button type="button" class="sli-btn" id="sliMindmapEdit" style="flex:1;">🧠 Sửa mindmap</button>
            <button type="button" class="sli-btn sli-muted" id="sliLock" style="flex:1;">${el.locked ? '🔒 ' : ''}Khóa</button>
          </div>
          <div class="sli-small" style="margin-top:8px;">Mẹo: double-click trực tiếp trên mindmap để mở nhanh.</div>
        `;
      } else if (el.type === 'table') {
        specific = `
          <div class="sli-row">
            <div class="sli-field"><div class="sli-label">Hàng</div><input class="sli-input" id="sliRows" type="number" min="1" max="20" value="${num(el.rows || 3)}"></div>
            <div class="sli-field"><div class="sli-label">Cột</div><input class="sli-input" id="sliCols" type="number" min="1" max="12" value="${num(el.cols || 3)}"></div>
          </div>
          <div class="sli-small">Chỉnh nội dung bảng: click vào ô trong canvas và gõ trực tiếp.</div>
          <div style="display:flex; gap:8px; margin-top:10px;">
            <button type="button" class="sli-btn sli-muted" id="sliLock" style="flex:1;">${el.locked ? '🔒 ' : ''}Khóa</button>
            <span style="flex:1;"></span>
          </div>
        `;
      } else if (el.type === 'chart') {
        specific = `
          <div class="sli-row">
            <div class="sli-field"><div class="sli-label">Kiểu</div>
              <select class="sli-input" id="sliChartType">
                <option value="bar" ${String(el.chartType||'bar')==='bar'?'selected':''}>Cột</option>
                <option value="pie" ${String(el.chartType||'')==='pie'?'selected':''}>Tròn</option>
              </select>
            </div>
            <div class="sli-field"><div class="sli-label">Nền</div><input class="sli-input" id="sliBg" type="color" value="${safeCssColor(st.bg, '#ffffff')}"></div>
          </div>
          <div class="sli-field" style="margin-top:10px;">
            <div class="sli-label">Dữ liệu (mỗi dòng: Nhãn,Giá trị)</div>
            <textarea class="sli-input" id="sliSeries" style="height:120px; font-family:inherit; font-weight:800;">${escapeHtml((Array.isArray(el.series)?el.series:[]).map(p=>`${String(p?.label??'').trim()||'Mục'},${Number(p?.value??0)||0}`).join('\n'))}</textarea>
            <div class="sli-small" style="margin-top:6px;">Hỗ trợ dán từ Excel: TAB, dấu phẩy, hoặc “nhãn: giá trị”. Dòng bắt đầu bằng # sẽ bỏ qua.</div>
          </div>
          <div style="display:flex; gap:8px; margin-top:10px;">
            <button type="button" class="sli-btn sli-muted" id="sliLock" style="flex:1;">${el.locked ? '🔒 ' : ''}Khóa</button>
            <span style="flex:1;"></span>
          </div>
        `;
      }

      // Annotation (chú thích popup) - cho tất cả element trừ note
      let annotationUi = '';
      if (el.type !== 'note') {
        const ann = String(el.annotation || '');
        annotationUi = `
          <div class="sli-field" style="margin-top:10px; margin-bottom:10px;">
            <div class="sli-label">💬 Chú thích popup</div>
            <textarea class="sli-input" id="sliAnnotation" rows="3" placeholder="Nhập chú thích... (popup hiện khi bấm vào element lúc trình chiếu)"
              style="font-family:inherit; font-weight:800;">${escapeHtml(ann)}</textarea>
            <div class="sli-small" style="margin-top:4px;">Để trống = không có chú thích. Khi trình chiếu: bấm vào sẽ hiện popup.</div>
          </div>
        `;
      }

      propsEl.innerHTML = `
        ${animUi}
        ${orderUi}
        <details class="sli-props-details" open>
          <summary>⚙️ Thuộc tính • ${escapeHtml(el.type)}</summary>
          <div class="sli-props-body">
            ${preCommon}
            ${common}
            ${specific}
            ${annotationUi}
          </div>
        </details>
        ${bgmUi}
      `;

      // Bind BGM preview UI (when present)
      if (bgmUi) {
        const a = propsEl.querySelector('#sliBgmPreview');
        const stopBtn = propsEl.querySelector('#sliBgmStop');
        const removeBtn = propsEl.querySelector('#sliBgmRemove');
        const loopEl = propsEl.querySelector('#sliBgmLoop');
        const volEl = propsEl.querySelector('#sliBgmVolume');
        const volLab = propsEl.querySelector('#sliBgmVolumeLabel');

        if (a) {
          try { a.loop = !!bgm.loop; } catch {}
          try { a.volume = bgm.volume; } catch {}
        }
        if (stopBtn && a) {
          stopBtn.addEventListener('click', () => {
            try { a.pause(); } catch {}
            try { a.currentTime = 0; } catch {}
          });
        }
        if (removeBtn) {
          removeBtn.addEventListener('click', () => {
            const okDel = confirm('Xóa nhạc nền của SlideInfor?');
            if (!okDel) return;
            try { delete design.bgm; } catch (_) { design.bgm = null; }
            renderCanvas();
            renderRibbon();
            renderProps();
            emitChange();
          });
        }
        if (loopEl) {
          loopEl.addEventListener('change', () => {
            if (!design.bgm || typeof design.bgm !== 'object') design.bgm = { url: String(bgm.url), loop: true, volume: 0.7 };
            design.bgm.loop = !!loopEl.checked;
            try { if (a) a.loop = !!loopEl.checked; } catch {}
            emitChange();
          });
        }
        if (volEl) {
          volEl.addEventListener('input', () => {
            const v = clamp(volEl.value, 0, 1);
            if (!design.bgm || typeof design.bgm !== 'object') design.bgm = { url: String(bgm.url), loop: true, volume: 0.7 };
            design.bgm.volume = v;
            try { if (a) a.volume = v; } catch {}
            if (volLab) volLab.textContent = `${Math.round(v * 100)}%`;
            emitChange();
          });
        }
      }

      // Render question editor popup (floating)
      try { renderQuestionPopup(); } catch (_) {}
      try { positionQuestionPopupNearSelected(); } catch (_) {}

      const bindNum = (id, prop, min, max) => {
        const input = propsEl.querySelector('#' + id);
        if (!input) return;
        input.addEventListener('input', () => {
          el[prop] = clamp(input.value, min, max);
          renderCanvas();
          emitChange();
        });
      };

      function upsertAnim(group, type, params) {
        const g = String(group || '').trim();
        const t = String(type || '').trim();
        const list0 = Array.isArray(el.animations) ? el.animations : [];
        const list = list0.filter((a) => !(a && typeof a === 'object' && String(a.group || '').trim() === g));
        if (t) {
          list.push({ type: t, group: g, params: (params && typeof params === 'object') ? params : {} });
        }
        el.animations = list;
      }

      // Bind animation UI
      const animType = propsEl.querySelector('#sliAnimEnterType');
      const animTrigger = propsEl.querySelector('#sliAnimEnterTrigger');
      const animDelay = propsEl.querySelector('#sliAnimEnterDelay');
      const animDur = propsEl.querySelector('#sliAnimEnterDur');
      const applyEnterAnim = () => {
        const t = animType ? String(animType.value || '').trim() : '';
        const trigger = (animTrigger && String(animTrigger.value || '').trim() === 'click') ? 'click' : 'auto';
        const delayMs = animDelay ? clamp(animDelay.value, 0, 20000) : 0;
        const durationMs = animDur ? clamp(animDur.value, 0, 20000) : 450;
        if (!t) {
          upsertAnim('enter', '', {});
        } else {
          upsertAnim('enter', t, { trigger, delayMs, durationMs });
        }
        renderCanvas();
        emitChange();
      };
      if (animType) animType.addEventListener('change', applyEnterAnim);
      if (animTrigger) animTrigger.addEventListener('change', applyEnterAnim);
      if (animDelay) animDelay.addEventListener('input', applyEnterAnim);
      if (animDur) animDur.addEventListener('input', applyEnterAnim);

      // Bind animation order list
      const orderList = propsEl.querySelector('#sliAnimOrderList');
      const applyAnimOrderFromDom = () => {
        if (!orderList) return;
        const kids = Array.from(orderList.children || []).filter((n) => n && n.getAttribute && n.getAttribute('data-sli-anim-order-item') === '1');
        const ids = kids
          .map((n) => String(n.getAttribute('data-elid') || '').trim())
          .filter(Boolean);
        if (!ids.length) return;
        const map = new Map();
        ids.forEach((id, i) => map.set(id, i + 1));
        const els = Array.isArray(design.elements) ? design.elements : [];
        els.forEach((e) => {
          const id = String(e?.id || '').trim();
          if (!id) return;
          if (!map.has(id)) return;
          e.animOrder = map.get(id);
        });
        renderCanvas();
        emitChange();
        try { renderProps(); } catch {}
      };

      const moveItem = (item, dir) => {
        if (!orderList || !item) return;
        const sib = (dir === 'up') ? item.previousElementSibling : item.nextElementSibling;
        if (!sib) return;
        try {
          if (dir === 'up') orderList.insertBefore(item, sib);
          else orderList.insertBefore(sib, item);
        } catch {}
        applyAnimOrderFromDom();
      };

      if (orderList) {
        // Up/Down buttons fallback (works even without Sortable)
        const items = orderList.querySelectorAll ? orderList.querySelectorAll('[data-sli-anim-order-item="1"]') : [];
        items.forEach((it) => {
          const up = it.querySelector ? it.querySelector('[data-sli-anim-move="up"]') : null;
          const down = it.querySelector ? it.querySelector('[data-sli-anim-move="down"]') : null;
          if (up) up.addEventListener('click', () => moveItem(it, 'up'));
          if (down) down.addEventListener('click', () => moveItem(it, 'down'));
        });

        // Drag-drop when SortableJS is available (visual-editor already loads it)
        try {
          if (window.Sortable && typeof window.Sortable === 'function') {
            new window.Sortable(orderList, {
              animation: 150,
              handle: '.sli-anim-order-handle',
              draggable: '[data-sli-anim-order-item="1"]',
              onEnd: () => applyAnimOrderFromDom()
            });
          }
        } catch {}
      }

      bindNum('sliX', 'x', 0, 50000);
      bindNum('sliY', 'y', 0, 50000);
      bindNum('sliW', 'w', 10, 50000);
      bindNum('sliH', 'h', 10, 50000);

      const rot = propsEl.querySelector('#sliRotate');
      if (rot) {
        rot.addEventListener('input', () => {
          el.rotate = clamp(rot.value, -180, 180);
          renderCanvas();
          emitChange();
        });
      }

      const stroke = propsEl.querySelector('#sliStroke');
      if (stroke) {
        stroke.addEventListener('input', () => {
          st.stroke = String(stroke.value || '').trim();
          renderCanvas();
          emitChange();
        });
      }

      const strokeW = propsEl.querySelector('#sliStrokeW');
      if (strokeW) {
        strokeW.addEventListener('input', () => {
          st.strokeWidth = clamp(strokeW.value, 0, 20);
          renderCanvas();
          emitChange();
        });
      }

      const lockBtn = propsEl.querySelector('#sliLock');
      if (lockBtn) {
        lockBtn.addEventListener('click', () => {
          el.locked = !el.locked;
          renderCanvas();
          renderProps();
          emitChange();
        });
      }

      const bg = propsEl.querySelector('#sliBg');
      if (bg) {
        bg.addEventListener('input', () => {
          st.bg = String(bg.value || '').trim();
          renderCanvas();
          emitChange();
        });
      }

      // Text style handlers đã được chuyển vào ribbon (text-rich-format.js)
      // Chỉ giữ lại handler cho lock button

      if (el.type === 'note') {
        const lab = propsEl.querySelector('#sliNoteLabel');
        if (lab) {
          lab.addEventListener('input', () => {
            el.label = String(lab.value || '').trim();
            renderCanvas();
            emitChange();
          });
        }
        const ta = propsEl.querySelector('#sliNoteText');
        if (ta) {
          ta.addEventListener('input', () => {
            el.note = String(ta.value || '');
            emitChange();
          });
          ta.addEventListener('change', () => {
            renderCanvas();
            emitChange();
          });
        }
      }

      // Annotation handler (cho tất cả element trừ note)
      {
        const annTa = propsEl.querySelector('#sliAnnotation');
        if (annTa) {
          annTa.addEventListener('input', () => {
            const v = String(annTa.value || '').trim();
            if (v) el.annotation = v;
            else delete el.annotation;
            emitChange();
          });
          annTa.addEventListener('change', () => {
            renderCanvas();
            emitChange();
          });
        }
      }

      if (el.type === 'question') {
        const typeSel = propsEl.querySelector('#sliQType');
        if (typeSel) {
          typeSel.addEventListener('change', () => {
            const ensureQ = () => {
              if (!el.q || typeof el.q !== 'object') el.q = { type: 'choice' };
              if (!el.q.type) el.q.type = 'choice';
              return el.q;
            };
            const prev = ensureQ();
            const nextType = String(typeSel.value || 'choice');
            const mk = (window.SlideInfor && typeof window.SlideInfor.defaultQuestionForType === 'function')
              ? window.SlideInfor.defaultQuestionForType
              : null;
            const next = mk ? mk(nextType) : { type: nextType };
            if (prev.text) next.text = prev.text;
            if (prev.content) next.content = prev.content;
            const needsOptions = (t) => ['choice', 'multiple', 'fillkeotha', 'sort'].includes(String(t || ''));
            if (needsOptions(nextType)) {
              if (typeof prev.options === 'string') next.options = prev.options;
              else if (Array.isArray(prev.options)) next.options = prev.options.map((x) => String(x ?? '')).join('\n');
            }
            el.q = next;
            // User explicitly changed type -> allow popup again.
            try { __qPopupClosedForId = null; } catch {}
            renderCanvas();
            renderProps();
            emitChange();
          });
        }
      }

      // Re-bind popup after props render, because selection may have changed.
      try { renderQuestionPopup(); } catch (_) {}

      if (el.type === 'image' || el.type === 'video' || el.type === 'audio') {
        const url = propsEl.querySelector('#sliUrl');
        if (url) {
          try { url.dataset.prevUrl = String(el.url || '').trim(); } catch {}
          url.addEventListener('change', () => {
            try { url.dataset.prevUrl = String(el.url || '').trim(); } catch {}
            el.url = String(url.value || '').trim();
            renderCanvas();
            emitChange();
          });
          url.addEventListener('blur', async () => {
            if (!onRequestImportUrl) return;
            const prev = String(url.dataset.prevUrl || '').trim();
            const next = await onRequestImportUrl({ url: String(el.url || ''), oldUrl: prev, kind: el.type, selectedElId: el.id });
            if (next && typeof next === 'string' && String(next).trim() && String(next).trim() !== String(el.url || '').trim()) {
              el.url = String(next).trim();
              try { url.dataset.prevUrl = String(el.url || '').trim(); } catch {}
              renderCanvas();
              emitChange();
            }
          });
        }
        const pick = propsEl.querySelector('#sliPick');
        if (pick) {
          pick.addEventListener('click', async () => {
            if (!onRequestUpload) return;
            const next = await onRequestUpload({ selectedElId: el.id, oldUrl: String(el.url || ''), kind: el.type });
            if (next && typeof next === 'string') {
              el.url = String(next);
              renderCanvas();
              emitChange();
            }
          });
        }

        if (el.type === 'audio') {
          const ap = propsEl.querySelector('#sliAudioAutoplay');
          const lp = propsEl.querySelector('#sliAudioLoop');
          const vol = propsEl.querySelector('#sliAudioVolume');
          const volLab = propsEl.querySelector('#sliAudioVolumeLabel');
          const btnPlay = propsEl.querySelector('#sliAudioPlay');
          const btnStop = propsEl.querySelector('#sliAudioStop');

          const getCanvasAudioEl = () => {
            try {
              const safeId = String(el.id).replace(/"/g, '\\"');
              const wrap = canvasWrap && canvasWrap.querySelector ? canvasWrap.querySelector(`[data-el="${safeId}"]`) : null;
              const a = wrap && wrap.querySelector ? wrap.querySelector('audio[data-sli-audio="1"]') : null;
              return a || null;
            } catch {
              return null;
            }
          };

          const applyAudioSettingsTo = (a) => {
            if (!a) return;
            try { a.loop = !!el.loop; } catch {}
            const vv = Number.isFinite(Number(el.volume)) ? clamp(Number(el.volume), 0, 1) : 1;
            try { a.volume = vv; } catch {}
          };

          if (ap) {
            ap.addEventListener('change', () => {
              el.autoplay = !!ap.checked;
              renderCanvas();
              emitChange();
            });
          }
          if (lp) {
            lp.addEventListener('change', () => {
              el.loop = !!lp.checked;
              renderCanvas();
              emitChange();
            });
          }
          if (vol) {
            vol.addEventListener('input', () => {
              const v = clamp(vol.value, 0, 1);
              el.volume = v;
              if (volLab) volLab.textContent = `${Math.round(v * 100)}%`;
              renderCanvas();
              emitChange();
            });
          }

          if (btnPlay) {
            btnPlay.addEventListener('click', () => {
              const a = getCanvasAudioEl();
              if (!a) {
                alert('❌ Chưa có âm thanh. Hãy dán URL hoặc bấm “Chọn tệp”.');
                return;
              }
              applyAudioSettingsTo(a);
              try {
                if (!a.paused && !a.ended) {
                  a.pause();
                  return;
                }
              } catch {}
              try {
                const p = a.play();
                if (p && typeof p.catch === 'function') p.catch(() => { /* ignore */ });
              } catch {}
            });
          }

          if (btnStop) {
            btnStop.addEventListener('click', () => {
              const a = getCanvasAudioEl();
              if (!a) return;
              try { a.pause(); } catch {}
              try { a.currentTime = 0; } catch {}
            });
          }
        }
      }

      if (el.type === 'shape') {
        const fill = propsEl.querySelector('#sliFill');
        if (fill) {
          fill.addEventListener('input', () => {
            st.fill = String(fill.value || '').trim();
            renderCanvas();
            emitChange();
          });
        }
        const shape = propsEl.querySelector('#sliShape');
        if (shape) {
          shape.addEventListener('change', () => {
            el.shape = String(shape.value || 'rect');
            renderCanvas();
            emitChange();
          });
        }
      }

      if (el.type === 'branch') {
        const bc = propsEl.querySelector('#sliBranchColor');
        if (bc) {
          const isPageBg = isPageBackgroundMedia(el);
          bc.addEventListener('input', () => {
            el.color = String(bc.value || '').trim();
            renderCanvas();
            emitChange();
          });
        }
      }

      if (el.type === 'mindmap') {
        const editBtn = propsEl.querySelector('#sliMindmapEdit');
        if (editBtn) {
          editBtn.addEventListener('click', () => {
            openMindmapEditor(String(el.id || ''));
          });
        }
        const rawTa = propsEl.querySelector('#sliMindmapRawList');
        if (rawTa) {
          let t = null;
          const apply = () => {
            try {
              const cur = getSelectedEl(design, selectedId);
              if (!cur || String(cur.type) !== 'mindmap' || cur.locked) return;
              const prev = normalizeMindmapForEdit(cur.mindmap);
              const next = parseOutlineToMindmap(String(rawTa.value || ''), prev);
              // Preserve view + layout explicitly
              next.layout = prev.layout;
              if (prev.view) next.view = prev.view;
              if (prev.edgeBend) next.edgeBend = prev.edgeBend;
              cur.mindmap = next;
              try { SlideInfor.mountMindmaps(canvasWrap, design, { mode: 'editor', pageIndex: Number(design.activePage) || 0 }); } catch {}
              scheduleMindmapEmit();
            } catch {}
          };
          const scheduleApply = () => {
            if (t) clearTimeout(t);
            t = setTimeout(apply, 160);
          };

          rawTa.addEventListener('keydown', (e) => {
            if (!e) return;

            // Ctrl/Meta shortcuts: bold/italic/underline marker wraps
            if ((e.ctrlKey || e.metaKey) && !e.altKey) {
              const k = String(e.key || '').toLowerCase();
              if (k === 'b') {
                e.preventDefault();
                mmWrapSelectionWith(rawTa, '**', '**', scheduleApply);
                return;
              }
              if (k === 'i') {
                e.preventDefault();
                mmWrapSelectionWith(rawTa, '*', '*', scheduleApply);
                return;
              }
              if (k === 'u') {
                e.preventDefault();
                mmWrapSelectionWith(rawTa, '__', '__', scheduleApply);
                return;
              }
            }

            if (e.key === 'Tab') {
              e.preventDefault();

              if (e.shiftKey) {
                mmOutdentSelection(rawTa, scheduleApply);
                return;
              }

              // If cursor is on a whitespace-only line, indent relative to previous non-empty line.
              const start = rawTa.selectionStart ?? 0;
              const end = rawTa.selectionEnd ?? start;
              const collapsed = start === end;
              if (collapsed) {
                const value = String(rawTa.value || '');
                const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
                const nextNl = value.indexOf('\n', start);
                const lineEnd = nextNl === -1 ? value.length : nextNl;
                const line = value.slice(lineStart, lineEnd);
                const isWhitespaceOnly = /^\s*$/.test(line);
                if (isWhitespaceOnly) {
                  const currentIndentMatch = line.match(/^[\t ]+/);
                  const currentIndent = currentIndentMatch ? currentIndentMatch[0] : '';

                  let prevIndent = '';
                  let scanPos = Math.max(0, lineStart - 2);
                  while (scanPos >= 0) {
                    const prevLineStart = value.lastIndexOf('\n', scanPos) + 1;
                    const prevLineEndIdx = value.indexOf('\n', prevLineStart);
                    const prevLineEnd = prevLineEndIdx === -1 ? value.length : prevLineEndIdx;
                    const prevLine = value.slice(prevLineStart, prevLineEnd);
                    if (prevLine.trim().length) {
                      const m = prevLine.match(/^[\t ]+/);
                      prevIndent = m ? m[0] : '';
                      break;
                    }
                    if (prevLineStart <= 0) break;
                    scanPos = prevLineStart - 2;
                  }

                  const base = currentIndent.length ? currentIndent : prevIndent;
                  const nextIndent = base + '\t';
                  const nextLine = nextIndent + line.slice(currentIndent.length);
                  rawTa.value = value.slice(0, lineStart) + nextLine + value.slice(lineEnd);
                  const pos = lineStart + nextIndent.length;
                  rawTa.selectionStart = pos;
                  rawTa.selectionEnd = pos;
                  scheduleApply();
                  return;
                }
              }

              mmIndentSelection(rawTa, scheduleApply);
              return;
            }

            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault();
              mmHandleEnterIndent(rawTa, scheduleApply);
            }
          });
          rawTa.addEventListener('input', () => {
            scheduleApply();
          });
          rawTa.addEventListener('change', apply);
          rawTa.addEventListener('blur', apply);
        }
      }

      if (el.type === 'table') {
        const rows = propsEl.querySelector('#sliRows');
        const cols = propsEl.querySelector('#sliCols');
        const applyTableShape = () => {
          const r = clamp(rows ? rows.value : el.rows, 1, 20);
          const c = clamp(cols ? cols.value : el.cols, 1, 12);
          el.rows = r;
          el.cols = c;
          // resize existing cell matrix
          const cells = Array.isArray(el.cells) ? el.cells : [];
          const out = [];
          for (let i = 0; i < r; i++) {
            const row = Array.isArray(cells[i]) ? cells[i] : [];
            const nr = [];
            for (let j = 0; j < c; j++) nr.push(String(row[j] ?? ''));
            out.push(nr);
          }
          el.cells = out;
          renderCanvas();
          emitChange();
        };
        if (rows) rows.addEventListener('change', applyTableShape);
        if (cols) cols.addEventListener('change', applyTableShape);
      }

      if (el.type === 'chart') {
        const ct = propsEl.querySelector('#sliChartType');
        if (ct) {
          ct.addEventListener('change', () => {
            el.chartType = String(ct.value || 'bar');
            renderCanvas();
            emitChange();
          });
        }
        const series = propsEl.querySelector('#sliSeries');
        if (series) {
          let t = null;
          const apply = () => {
            try {
              const next = parseChartSeriesText(String(series.value || ''));
              if (next.length) el.series = next;
              renderCanvas();
              emitChange();
            } catch {}
          };

          // Live-ish update with small debounce.
          series.addEventListener('input', () => {
            if (t) clearTimeout(t);
            t = setTimeout(apply, 120);
          });
          series.addEventListener('change', apply);
        }
      }
    }

    // Initial render
    renderCanvas();
    renderRibbon();
    renderProps(false);
    try { __resetUndoBaseline(); } catch {}
    emitChange();

    // Public-ish API (optional)
    return {
      getDesign: () => deepClone(design),
      setDesign: (next) => {
        design = ensureDesign(next);
        setSelected(null);
        renderCanvas();
        renderRibbon();
        renderProps(false);
        try { __resetUndoBaseline(); } catch {}
        emitChange();
      },
      getSelectedId: () => selectedId,
      hasSelection: () => !!selectedIds.size,
      setSelectedId: (id) => {
        setSelected(id);
        renderRibbon();
        renderProps(false);
      },
      deleteSelected: () => {
        if (!selectedIds.size) return false;
        delSelected();
        return true;
      },
      duplicateSelected: () => {
        return duplicateSelected();
      },
      copySelected: () => {
        return copySelectedToClipboard();
      },
      paste: () => {
        return pasteFromClipboard();
      },
      cutSelected: () => {
        if (!selectedIds.size) return false;
        copySelectedToClipboard();
        delSelected();
        return true;
      }
    };
  };

  window.SlideInfor = SlideInfor;

  // Expose a minimal set of geometry internals for optional external modules.
  // This enables feature extraction (e.g., Branch editor) without converting to ESM/bundlers.
  try {
    SlideInfor.__internals = {
      clamp,
      lerp,
      dist2,
      rectFromEl,
      safeCssColor,
      escapeHtml,
      POS_MIN,
      POS_MAX
    };
  } catch {}
})();
