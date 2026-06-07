(function () {
  'use strict';

  // Global module for Branch ("nhánh") so future edits stay here.
  // Works in non-ESM environments: loaded via <script src="...">.

  function clamp(n, a, b) {
    const x = Number(n);
    const lo = Number(a);
    const hi = Number(b);
    if (!Number.isFinite(x)) return lo;
    return Math.max(lo, Math.min(hi, x));
  }

  function lerp(a, b, t) {
    return (Number(a) || 0) + ((Number(b) || 0) - (Number(a) || 0)) * (Number(t) || 0);
  }

  function dist2(a, b) {
    const dx = (Number(a?.x) || 0) - (Number(b?.x) || 0);
    const dy = (Number(a?.y) || 0) - (Number(b?.y) || 0);
    return (dx * dx) + (dy * dy);
  }

  function safeCssColor(v, fallback) {
    const s = String(v || '').trim();
    if (!s) return String(fallback || '#334155');
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
    // Conservative: allow rgb/rgba/hsl/hsla and named colors.
    if (/^(rgb|rgba|hsl|hsla)\(/i.test(s)) return s;
    if (/^[a-zA-Z]+$/.test(s)) return s;
    return String(fallback || '#334155');
  }

  function escapeHtml(v) {
    const s = String(v ?? '');
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Overlap-safe hit-testing + cycling (Alt+click or repeated click)
  let __pickCycle = { x: 0, y: 0, time: 0, key: '', idx: 0 };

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

  function pickCycleNext(ev, ids, currentSelectedId) {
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
      const cur = String(currentSelectedId || '');
      const at = cur ? ids.indexOf(cur) : -1;
      idx = (at >= 0) ? ((at + 1) % Math.max(1, ids.length)) : 0;
    }

    __pickCycle = { x: Number(ev.clientX) || 0, y: Number(ev.clientY) || 0, time: now, key, idx };
    return ids[idx] || '';
  }

  function getInternals() {
    try {
      const si = window.SlideInfor;
      const it = si && si.__internals && typeof si.__internals === 'object' ? si.__internals : null;
      return it || {};
    } catch {
      return {};
    }
  }

  function rectFromElFallback(el) {
    const x = Number(el?.x) || 0;
    const y = Number(el?.y) || 0;
    const w = Number(el?.w) || 0;
    const h = Number(el?.h) || 0;
    return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
  }

  function rectFromEl(el) {
    const it = getInternals();
    if (typeof it.rectFromEl === 'function') {
      try {
        return it.rectFromEl(el);
      } catch {}
    }
    return rectFromElFallback(el);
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

  function updateDom(node, el, elsById) {
    if (!node || !el || String(el.type) !== 'branch') return;
    const it = getInternals();
    const POS_MIN = Number.isFinite(Number(it.POS_MIN)) ? Number(it.POS_MIN) : -50000;
    const POS_MAX = Number.isFinite(Number(it.POS_MAX)) ? Number(it.POS_MAX) : 50000;

    const abs = branchAbsPoints(el, elsById);
    const box = branchBoxFromPoints(abs, el.w0, el.w1);

    // Persist box so selection bounds stay correct.
    el.x = clamp(box.x, POS_MIN, POS_MAX);
    el.y = clamp(box.y, POS_MIN, POS_MAX);
    el.w = clamp(box.w, 10, 50000);
    el.h = clamp(box.h, 10, 50000);

    const bx = Number(el.x) || 0;
    const by = Number(el.y) || 0;
    const bw = Math.max(10, Number(el.w) || 10);
    const bh = Math.max(10, Number(el.h) || 10);
    const p0 = { x: abs.p0.x - bx, y: abs.p0.y - by };
    const p1 = { x: abs.p1.x - bx, y: abs.p1.y - by };
    const c0 = { x: abs.c0.x - bx, y: abs.c0.y - by };
    const c1 = { x: abs.c1.x - bx, y: abs.c1.y - by };
    const outline = branchOutlinePath(p0, c0, c1, p1, el.w0, el.w1);
    const fill = safeCssColor(el.color, '#334155');
    const center = `M ${p0.x} ${p0.y} C ${c0.x} ${c0.y} ${c1.x} ${c1.y} ${p1.x} ${p1.y}`;
    const centerId = `sli-branch-center-${String(el.id || '').replace(/[^a-zA-Z0-9_-]+/g, '_')}`;

    try {
      node.style.left = `${bx}px`;
      node.style.top = `${by}px`;
      node.style.width = `${bw}px`;
      node.style.height = `${bh}px`;
      node.style.transform = 'rotate(0deg)';
      node.style.zIndex = String(Number(el.z) || 0);
    } catch {}

    try {
      const svg = node.querySelector('.sli-branch-svg');
      if (svg) svg.setAttribute('viewBox', `0 0 ${bw} ${bh}`);
      const path = node.querySelector('.sli-branch-path');
      if (path) {
        path.setAttribute('d', outline);
        path.setAttribute('fill', fill);
      }

      const centerPath = node.querySelector('.sli-branch-center');
      if (centerPath) {
        centerPath.setAttribute('id', centerId);
        centerPath.setAttribute('d', center);
      }

      try {
        const tbBorder = node.querySelector('.sli-branch-textbox-border');
        if (tbBorder) tbBorder.setAttribute('d', center);
        const tbBg = node.querySelector('.sli-branch-textbox-bg');
        if (tbBg) tbBg.setAttribute('d', center);
      } catch {}

      const textPath = node.querySelector('.sli-branch-textpath');
      if (textPath) {
        try { textPath.setAttribute('href', '#' + centerId); } catch {}
        const dxPx = Number(el.textDx) || 0;
        const dyPx = Number(el.textDy) || 0;
        const startOffset = clamp(50 + ((bw > 0) ? (dxPx / bw) * 100 : 0), 0, 100);
        textPath.setAttribute('startOffset', `${startOffset.toFixed(3)}%`);
        if (dyPx) textPath.setAttribute('dy', String(Math.round(dyPx)));
        else textPath.removeAttribute('dy');
        const nextText = String(el.text || '');
        if (textPath.textContent !== nextText) textPath.textContent = nextText;
      }
    } catch {}
  }

  function renderHtml(el, elsById, isEditorMode) {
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

    const showText = !!(isEditorMode || String(text || '').trim());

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

  function mkSelBtn(title, label, danger) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sli-sel-btn' + (danger ? ' danger' : '');
    b.setAttribute('contenteditable', 'false');
    b.setAttribute('data-sli-ui', '1');
    b.setAttribute('data-sli-branch-ui', '1');
    b.title = title;
    b.textContent = label;
    b.addEventListener('pointerdown', (ev) => {
      try { ev.preventDefault(); } catch {}
      try { ev.stopPropagation(); } catch {}
      try { if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation(); } catch {}
    }, true);
    return b;
  }

  function install(ctx) {
    if (!ctx || !ctx.stage) return null;
    const stage = ctx.stage;

    // If re-render reuses DOM, cleanup prior instance.
    try {
      if (stage.__sliBranch && typeof stage.__sliBranch.destroy === 'function') {
        stage.__sliBranch.destroy();
      }
    } catch {}

    const inst = {
      drag: null,
      branchActions: null,
      branchHandles: null,
      anchorDots: null,
      hover: null,
      destroy: null,
      updateOverlay: null
    };

    // Hover-to-front: when the cursor touches a branch, that branch is temporarily
    // brought to the front (higher z-index) without persisting into the model.
    const hover = {
      id: '',
      prevZ: '',
      boost: 1000000
    };

    const getTopBranchNodeAtPointer = (ev) => {
      try {
        if (!ev || !Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return null;
        if (typeof document.elementsFromPoint !== 'function') return null;
        const nodes = document.elementsFromPoint(ev.clientX, ev.clientY);
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (!n || !n.closest) continue;
          // Ignore editor UI overlays.
          if (n.closest('[data-sli-ui="1"]')) continue;
          const b = n.closest('.sli-el.sli-branch[data-el]');
          if (b) return b;
        }
        return null;
      } catch {
        return null;
      }
    };

    const restoreHovered = () => {
      try {
        if (!hover.id) return;
        const node = stage.querySelector(`.sli-el.sli-branch[data-el="${CSS.escape(String(hover.id))}"]`);
        if (node) {
          if (hover.prevZ !== null && hover.prevZ !== undefined) node.style.zIndex = String(hover.prevZ);
          else node.style.zIndex = '';
        }
      } catch {}
      hover.id = '';
      hover.prevZ = '';
    };

    const setHovered = (id) => {
      const nextId = id ? String(id) : '';
      if (nextId === String(hover.id || '')) return;
      restoreHovered();
      if (!nextId) return;
      try {
        const node = stage.querySelector(`.sli-el.sli-branch[data-el="${CSS.escape(String(nextId))}"]`);
        if (!node) return;
        hover.id = nextId;
        hover.prevZ = (node.style && node.style.zIndex !== undefined) ? String(node.style.zIndex || '') : '';
        const base = Number(node.style.zIndex);
        const z0 = Number.isFinite(base) ? base : 0;
        node.style.zIndex = String(z0 + hover.boost);
      } catch {}
    };

    const anchorDots = [0, 1, 2, 3].map(() => {
      const d = document.createElement('div');
      d.className = 'sli-anchor-dot';
      d.style.display = 'none';
      d.setAttribute('contenteditable', 'false');
      d.setAttribute('data-sli-ui', '1');
      d.setAttribute('data-sli-branch-ui', '1');
      stage.appendChild(d);
      return d;
    });

    const hideAnchorDots = () => {
      try {
        anchorDots.forEach((d) => {
          d.style.display = 'none';
          d.classList.remove('is-active');
        });
      } catch {}
    };

    const anchorSideIndex = (rect, anchor) => {
      const r = rect || { left: 0, top: 0, right: 0, bottom: 0 };
      const a = anchor || { x: 0, y: 0 };
      const eps = 0.5;
      const ax = Number(a.x) || 0;
      const ay = Number(a.y) || 0;
      if (Math.abs(ay - (Number(r.top) || 0)) <= eps) return 0;
      if (Math.abs(ax - (Number(r.right) || 0)) <= eps) return 1;
      if (Math.abs(ay - (Number(r.bottom) || 0)) <= eps) return 2;
      if (Math.abs(ax - (Number(r.left) || 0)) <= eps) return 3;

      const cx = ((Number(r.left) || 0) + (Number(r.right) || 0)) / 2;
      const cy = ((Number(r.top) || 0) + (Number(r.bottom) || 0)) / 2;
      const pts = [
        { x: cx, y: Number(r.top) || 0 },
        { x: Number(r.right) || 0, y: cy },
        { x: cx, y: Number(r.bottom) || 0 },
        { x: Number(r.left) || 0, y: cy }
      ];
      let best = 0;
      let bestD2 = Infinity;
      pts.forEach((p, i) => {
        const d2 = dist2(p, a);
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      });
      return best;
    };

    const showAnchorDotsForRect = (rect, activeIndex) => {
      const r = rect || { left: 0, top: 0, right: 0, bottom: 0 };
      const cx = ((Number(r.left) || 0) + (Number(r.right) || 0)) / 2;
      const cy = ((Number(r.top) || 0) + (Number(r.bottom) || 0)) / 2;
      const pts = [
        { x: cx, y: Number(r.top) || 0 },
        { x: Number(r.right) || 0, y: cy },
        { x: cx, y: Number(r.bottom) || 0 },
        { x: Number(r.left) || 0, y: cy }
      ];
      anchorDots.forEach((d, i) => {
        const p = pts[i] || { x: 0, y: 0 };
        d.style.display = 'block';
        d.style.left = `${(Number(p.x) || 0) - 5}px`;
        d.style.top = `${(Number(p.y) || 0) - 5}px`;
        if (i === Number(activeIndex)) d.classList.add('is-active');
        else d.classList.remove('is-active');
      });
    };

    // Branch-specific actions docked near curve.
    const branchActions = document.createElement('div');
    branchActions.className = 'sli-branch-actions';
    branchActions.setAttribute('contenteditable', 'false');
    branchActions.setAttribute('data-sli-ui', '1');
    branchActions.setAttribute('data-sli-branch-ui', '1');
    branchActions.style.display = 'none';

    const brDup = mkSelBtn('Sao chép', '📄', false);
    const brLock = mkSelBtn('Khóa/Mở khóa', '🔒', false);
    const brThickDown = mkSelBtn('Giảm dày nhánh', '−', false);
    const brThickUp = mkSelBtn('Tăng dày nhánh', '+', false);

    const brColor = document.createElement('input');
    brColor.type = 'color';
    brColor.className = 'sli-sel-color';
    brColor.setAttribute('contenteditable', 'false');
    brColor.setAttribute('data-sli-ui', '1');
    brColor.setAttribute('data-sli-branch-ui', '1');
    brColor.title = 'Màu nhánh';
    brColor.addEventListener('pointerdown', (ev) => {
      try { ev.preventDefault(); } catch {}
      try { ev.stopPropagation(); } catch {}
      try { if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation(); } catch {}
    }, true);

    const brDel = mkSelBtn('Xóa', '✕', true);

    brDup.addEventListener('click', () => {
      try { ctx.duplicateSelected && ctx.duplicateSelected(); } catch {}
    });

    brLock.addEventListener('click', () => {
      try {
        const list = ctx.getSelectedList ? ctx.getSelectedList() : [];
        if (!list.length) return;
        const allLocked = list.every((e) => !!e?.locked);
        list.forEach((e) => {
          if (!e) return;
          e.locked = !allLocked;
        });
        ctx.notifyUiChanged && ctx.notifyUiChanged(true);
      } catch {}
    });

    brThickDown.addEventListener('click', () => {
      try {
        const design = ctx.getDesign && ctx.getDesign();
        const selectedId = ctx.getSelectedId && ctx.getSelectedId();
        const el = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);
        if (!el || String(el.type) !== 'branch' || el.locked) return;
        const step = 4;
        el.w0 = clamp((Number(el.w0) || 0) - step, 2, 240);
        el.w1 = clamp((Number(el.w1) || 0) - step, 2, 240);
        try { ctx.syncBranchBox && ctx.syncBranchBox(el, ctx.elsMap && ctx.elsMap()); } catch {}
        ctx.scheduleVisualUpdate && ctx.scheduleVisualUpdate();
        ctx.scheduleEmitChange && ctx.scheduleEmitChange();
      } catch {}
    });

    brThickUp.addEventListener('click', () => {
      try {
        const design = ctx.getDesign && ctx.getDesign();
        const selectedId = ctx.getSelectedId && ctx.getSelectedId();
        const el = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);
        if (!el || String(el.type) !== 'branch' || el.locked) return;
        const step = 4;
        el.w0 = clamp((Number(el.w0) || 0) + step, 2, 240);
        el.w1 = clamp((Number(el.w1) || 0) + step, 2, 240);
        try { ctx.syncBranchBox && ctx.syncBranchBox(el, ctx.elsMap && ctx.elsMap()); } catch {}
        ctx.scheduleVisualUpdate && ctx.scheduleVisualUpdate();
        ctx.scheduleEmitChange && ctx.scheduleEmitChange();
      } catch {}
    });

    brColor.addEventListener('input', () => {
      try {
        const design = ctx.getDesign && ctx.getDesign();
        const selectedId = ctx.getSelectedId && ctx.getSelectedId();
        const el = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);
        if (!el || String(el.type) !== 'branch' || el.locked) return;
        el.color = String(brColor.value || '').trim();
        ctx.scheduleVisualUpdate && ctx.scheduleVisualUpdate();
        ctx.scheduleEmitChange && ctx.scheduleEmitChange();
      } catch {}
    });

    brDel.addEventListener('click', () => {
      try { ctx.delSelected && ctx.delSelected(); } catch {}
    });

    branchActions.appendChild(brDup);
    branchActions.appendChild(brLock);
    branchActions.appendChild(brColor);
    branchActions.appendChild(brThickDown);
    branchActions.appendChild(brThickUp);
    branchActions.appendChild(brDel);
    stage.appendChild(branchActions);

    const branchHandles = {
      p0: document.createElement('div'),
      p1: document.createElement('div'),
      m1: document.createElement('div')
    };

    Object.keys(branchHandles).forEach((k) => {
      const h = branchHandles[k];
      h.className = 'sli-branch-handle' + ((k === 'm1') ? ' is-mid' : '');
      h.style.display = 'none';
      h.setAttribute('contenteditable', 'false');
      h.setAttribute('data-sli-ui', '1');
      h.setAttribute('data-sli-branch-ui', '1');
      h.title = (k === 'p0') ? 'Đầu nhánh' : (k === 'p1') ? 'Đuôi nhánh' : 'Điểm giữa nhánh';
      try {
        if (k === 'p0' || k === 'p1') h.tabIndex = 0;
      } catch {}
      stage.appendChild(h);
    });

    const putHandle = (h, pt) => {
      h.style.display = 'block';
      const isMid = h.classList && h.classList.contains('is-mid');
      const half = isMid ? 10 : 9;
      h.style.left = `${(Number(pt.x) || 0) - half}px`;
      h.style.top = `${(Number(pt.y) || 0) - half}px`;
    };

    const hideHandles = () => {
      try {
        Object.values(branchHandles).forEach((h) => (h.style.display = 'none'));
      } catch {}
    };

    const updateOverlay = () => {
      const design = ctx.getDesign && ctx.getDesign();
      const selectedId = ctx.getSelectedId && ctx.getSelectedId();
      const list = ctx.getSelectedList ? ctx.getSelectedList() : [];
      const el = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);

      if (!el || el.locked || String(el.type) !== 'branch' || list.length !== 1) {
        branchActions.style.display = 'none';
        hideHandles();
        hideAnchorDots();
        return;
      }

      const map = ctx.elsMap && ctx.elsMap();
      const abs = branchAbsPoints(el, map);

      try {
        putHandle(branchHandles.p0, abs.p0);
        putHandle(branchHandles.p1, abs.p1);
        const mid1 = branchCubicPoint(abs.p0, abs.c0, abs.c1, abs.p1, 0.50);
        putHandle(branchHandles.m1, mid1);
      } catch {
        hideHandles();
      }

      // Dock actions near curve
      try {
        branchActions.style.display = 'flex';
        const w0 = Number(el.w0) || 0;
        const w1 = Number(el.w1) || 0;
        const isP0Thin = (w0 <= w1);
        const t = isP0Thin ? 0.06 : 0.94;
        const pt = branchCubicPoint(abs.p0, abs.c0, abs.c1, abs.p1, t);
        const tg = branchCubicTangent(abs.p0, abs.c0, abs.c1, abs.p1, t);
        const len = Math.hypot(Number(tg.x) || 0, Number(tg.y) || 0) || 1;
        let nx = -(Number(tg.y) || 0) / len;
        let ny = (Number(tg.x) || 0) / len;
        if (ny < 0) { nx = -nx; ny = -ny; }
        const offset = 26;
        const cxp = (Number(pt.x) || 0) + nx * offset;
        const cyp = (Number(pt.y) || 0) + ny * offset;
        const ang = Math.atan2(Number(tg.y) || 0, Number(tg.x) || 0) * 180 / Math.PI;
        branchActions.style.left = `${cxp}px`;
        branchActions.style.top = `${cyp}px`;
        branchActions.style.transform = `translate(-50%, -50%) rotate(${ang.toFixed(3)}deg)`;
        try {
          const allLocked = list.every((e) => !!e?.locked);
          brLock.textContent = allLocked ? '🔓' : '🔒';
          brLock.title = allLocked ? 'Mở khóa' : 'Khóa';
        } catch {}
        try {
          brColor.value = safeCssColor(el.color, '#334155');
        } catch {}
      } catch {
        branchActions.style.display = 'none';
      }
    };

    const pointerToStage = ctx.pointerToStage;

    const startDragMoveBranch = (ev, el) => {
      const p = pointerToStage(ev);
      inst.drag = {
        mode: 'move-branch',
        startX: p.x,
        startY: p.y,
        p0: { x: Number(el?.p0?.x) || 0, y: Number(el?.p0?.y) || 0, attachElId: String(el?.p0?.attachElId || ''), attachEnd: String(el?.p0?.attachEnd || '') },
        p1: { x: Number(el?.p1?.x) || 0, y: Number(el?.p1?.y) || 0, attachElId: String(el?.p1?.attachElId || ''), attachEnd: String(el?.p1?.attachEnd || '') },
        c0: { x: Number(el?.c0?.x) || 0, y: Number(el?.c0?.y) || 0 },
        c1: { x: Number(el?.c1?.x) || 0, y: Number(el?.c1?.y) || 0 }
      };
    };

    const onPointerDownCapture = (ev) => {
      try {
        if (!ev || ev.button !== 0) return;

        // Only handle branch interactions.
        const branchNode = ev.target && ev.target.closest ? ev.target.closest('.sli-el.sli-branch[data-el]') : null;
        const isOnBranchText = !!(ev.target && ev.target.closest && ev.target.closest('.sli-branch-text-svg'));
        const isOnOurUI = !!(ev.target && ev.target.closest && ev.target.closest('[data-sli-branch-ui="1"]'));

        // Handle our handles.
        const handleNode = ev.target && ev.target.closest ? ev.target.closest('.sli-branch-handle') : null;
        if (handleNode) {
          const design = ctx.getDesign && ctx.getDesign();
          const selectedId = ctx.getSelectedId && ctx.getSelectedId();
          const el = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);
          if (!el || el.locked || String(el.type) !== 'branch') return;

          const key = (handleNode === branchHandles.p0) ? 'p0' : (handleNode === branchHandles.p1) ? 'p1' : 'm1';
          const map = ctx.elsMap && ctx.elsMap();
          const abs0 = branchAbsPoints(el, map);
          const p = pointerToStage(ev);

          if (key === 'm1') {
            const t = 0.50;
            const mid0 = branchCubicPoint(abs0.p0, abs0.c0, abs0.c1, abs0.p1, t);
            inst.drag = {
              mode: 'branch-mid',
              point: key,
              t,
              startX: p.x,
              startY: p.y,
              mid: { x: Number(mid0?.x) || 0, y: Number(mid0?.y) || 0 },
              c0: { x: Number(el?.c0?.x) || 0, y: Number(el?.c0?.y) || 0 },
              c1: { x: Number(el?.c1?.x) || 0, y: Number(el?.c1?.y) || 0 }
            };
          } else {
            inst.drag = {
              mode: 'branch-point',
              point: key,
              startX: p.x,
              startY: p.y,
              p0: { x: Number(abs0?.p0?.x) || 0, y: Number(abs0?.p0?.y) || 0, attachElId: String(el?.p0?.attachElId || ''), attachEnd: String(el?.p0?.attachEnd || '') },
              p1: { x: Number(abs0?.p1?.x) || 0, y: Number(abs0?.p1?.y) || 0, attachElId: String(el?.p1?.attachElId || ''), attachEnd: String(el?.p1?.attachEnd || '') },
              c0: { x: Number(el?.c0?.x) || 0, y: Number(el?.c0?.y) || 0 },
              c1: { x: Number(el?.c1?.x) || 0, y: Number(el?.c1?.y) || 0 }
            };

            // Detach endpoint while dragging.
            try {
              if (key === 'p0' && el.p0) {
                el.p0.x = Number(abs0?.p0?.x) || 0;
                el.p0.y = Number(abs0?.p0?.y) || 0;
                el.p0.attachElId = '';
                el.p0.attachEnd = '';
              }
              if (key === 'p1' && el.p1) {
                el.p1.x = Number(abs0?.p1?.x) || 0;
                el.p1.y = Number(abs0?.p1?.y) || 0;
                el.p1.attachElId = '';
                el.p1.attachEnd = '';
              }
            } catch {}
          }

          try { stage.setPointerCapture(ev.pointerId); } catch {}
          try { ev.preventDefault(); } catch {}
          try { ev.stopImmediatePropagation(); } catch {}
          return;
        }

        // Branch body drag/selection
        if (branchNode && !isOnBranchText && !isOnOurUI) {
          const design = ctx.getDesign && ctx.getDesign();
          const stacked = hitTestIdsAtPointer(ev);
          const branchIds = (Array.isArray(stacked) ? stacked : []).filter((cid) => {
            try {
              const e = ctx.getSelectedEl && ctx.getSelectedEl(design, cid);
              return !!e && String(e.type) === 'branch';
            } catch {
              return false;
            }
          });

          // Fallback: use direct target branch.
          let id = '';
          try { id = branchIds[0] || String(branchNode.getAttribute('data-el') || ''); } catch { id = String(branchNode.getAttribute('data-el') || ''); }
          if (!id) return;

          // Cycle selection through overlapped branch candidates.
          try {
            if (branchIds.length > 1) {
              const cur = ctx.getSelectedId && ctx.getSelectedId();
              // Alt+click or repeated click cycles.
              if (ev.altKey) id = pickCycleNext(ev, branchIds, cur);
              else id = pickCycleNext(ev, branchIds, cur);
            } else {
              __pickCycle = { x: Number(ev.clientX) || 0, y: Number(ev.clientY) || 0, time: Date.now(), key: (branchIds || []).join('|'), idx: 0 };
            }
          } catch {}

          ctx.setSelected && ctx.setSelected(id);
          ctx.renderRibbon && ctx.renderRibbon();
          ctx.renderProps && ctx.renderProps(true);
          ctx.updateSelectionOverlay && ctx.updateSelectionOverlay();

          const el = ctx.getSelectedEl && ctx.getSelectedEl(design, id);
          if (!el || el.locked || String(el.type) !== 'branch') return;

          startDragMoveBranch(ev, el);

          try { stage.setPointerCapture(ev.pointerId); } catch {}
          try { ev.preventDefault(); } catch {}
          try { ev.stopImmediatePropagation(); } catch {}
          return;
        }
      } catch {}
    };

    const onPointerMoveCapture = (ev) => {
      if (!inst.drag) return;
      try {
        const design = ctx.getDesign && ctx.getDesign();
        const selectedId = ctx.getSelectedId && ctx.getSelectedId();
        const el = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);
        if (!el || String(el.type) !== 'branch') return;

        const p = pointerToStage(ev);
        const dx = p.x - inst.drag.startX;
        const dy = p.y - inst.drag.startY;

        const it = getInternals();
        const POS_MIN = Number.isFinite(Number(it.POS_MIN)) ? Number(it.POS_MIN) : -50000;
        const POS_MAX = Number.isFinite(Number(it.POS_MAX)) ? Number(it.POS_MAX) : 50000;

        if (inst.drag.mode === 'move-branch') {
          const setPt = (k, v, allowAttach) => {
            if (!el[k] || typeof el[k] !== 'object') el[k] = {};
            el[k].x = clamp((Number(v?.x) || 0) + dx, POS_MIN, POS_MAX);
            el[k].y = clamp((Number(v?.y) || 0) + dy, POS_MIN, POS_MAX);
            if (allowAttach) {
              el[k].attachElId = String(v?.attachElId || '');
              el[k].attachEnd = String(v?.attachEnd || '');
            }
          };
          setPt('p0', inst.drag.p0, true);
          setPt('p1', inst.drag.p1, true);
          setPt('c0', inst.drag.c0, false);
          setPt('c1', inst.drag.c1, false);
          try { ctx.syncBranchBox && ctx.syncBranchBox(el, ctx.elsMap && ctx.elsMap()); } catch {}
        } else if (inst.drag.mode === 'branch-mid') {
          const t = clamp(Number(inst.drag.t) || 0.5, 0.01, 0.99);
          const denom = 3 * (1 - t) * t;
          if (!denom) return;
          const ctrlDx = dx / denom;
          const ctrlDy = dy / denom;
          if (!el.c0 || typeof el.c0 !== 'object') el.c0 = {};
          if (!el.c1 || typeof el.c1 !== 'object') el.c1 = {};
          el.c0.x = clamp((Number(inst.drag.c0?.x) || 0) + ctrlDx, POS_MIN, POS_MAX);
          el.c0.y = clamp((Number(inst.drag.c0?.y) || 0) + ctrlDy, POS_MIN, POS_MAX);
          el.c1.x = clamp((Number(inst.drag.c1?.x) || 0) + ctrlDx, POS_MIN, POS_MAX);
          el.c1.y = clamp((Number(inst.drag.c1?.y) || 0) + ctrlDy, POS_MIN, POS_MAX);
          hideAnchorDots();
          try { ctx.syncBranchBox && ctx.syncBranchBox(el, ctx.elsMap && ctx.elsMap()); } catch {}
        } else if (inst.drag.mode === 'branch-point') {
          const ptKey = String(inst.drag.point || '');
          const base = (ptKey === 'p0') ? inst.drag.p0 : (ptKey === 'p1') ? inst.drag.p1 : null;
          if (!base) return;
          if (!el[ptKey] || typeof el[ptKey] !== 'object') el[ptKey] = {};
          el[ptKey].x = clamp((Number(base?.x) || 0) + dx, POS_MIN, POS_MAX);
          el[ptKey].y = clamp((Number(base?.y) || 0) + dy, POS_MIN, POS_MAX);
          el[ptKey].attachElId = '';
          el[ptKey].attachEnd = '';

          // Show anchor dots for nearest candidate.
          try {
            const map = ctx.elsMap && ctx.elsMap();
            const abs = branchAbsPoints(el, map);
            const otherAbs = (ptKey === 'p0') ? abs.p1 : abs.p0;
            const cur = { x: Number(el?.[ptKey]?.x) || 0, y: Number(el?.[ptKey]?.y) || 0 };

            const showPx = 36;
            let best = null;
            let bestD2 = Infinity;
            const list = Array.isArray(design.elements) ? design.elements : [];
            list.forEach((cand) => {
              if (!cand || String(cand.id) === String(el.id)) return;
              if (String(cand.type) === 'branch') return;
              const r = rectFromEl(cand);
              if (!r.width || !r.height) return;
              const a = rectSideAnchorToward(r, otherAbs);
              const d2 = dist2(a, cur);
              if (d2 <= showPx * showPx && d2 < bestD2) {
                bestD2 = d2;
                best = { rect: r, anchor: a };
              }
            });

            if (best) {
              const idx = anchorSideIndex(best.rect, best.anchor);
              showAnchorDotsForRect(best.rect, idx);
            } else {
              hideAnchorDots();
            }
          } catch {
            hideAnchorDots();
          }

          try { ctx.syncBranchBox && ctx.syncBranchBox(el, ctx.elsMap && ctx.elsMap()); } catch {}
        }

        ctx.scheduleVisualUpdate && ctx.scheduleVisualUpdate();
        ctx.scheduleEmitChange && ctx.scheduleEmitChange();

        try { ev.preventDefault(); } catch {}
        try { ev.stopImmediatePropagation(); } catch {}
      } catch {}
    };

    const onPointerMoveHover = (ev) => {
      try {
        // Do not fight with drag logic.
        if (inst.drag) return;
        const b = getTopBranchNodeAtPointer(ev);
        const id = b ? String(b.getAttribute('data-el') || '') : '';
        setHovered(id);
      } catch {}
    };

    const onPointerLeaveHover = () => {
      try {
        if (inst.drag) return;
        restoreHovered();
      } catch {}
    };

    const commitBranchEndpointSnap = () => {
      try {
        const d = inst.drag;
        if (!d || d.mode !== 'branch-point' || (d.point !== 'p0' && d.point !== 'p1')) return;

        const design = ctx.getDesign && ctx.getDesign();
        const selectedId = ctx.getSelectedId && ctx.getSelectedId();
        const b = ctx.getSelectedEl && ctx.getSelectedEl(design, selectedId);
        if (!b || String(b.type) !== 'branch' || b.locked) return;

        const ptKey = String(d.point);
        const map = ctx.elsMap && ctx.elsMap();
        const abs = branchAbsPoints(b, map);
        const otherAbs = (ptKey === 'p0') ? abs.p1 : abs.p0;
        const cur = { x: Number(b?.[ptKey]?.x) || 0, y: Number(b?.[ptKey]?.y) || 0 };

        const snapPx = 18;
        let best = null;
        let bestD2 = Infinity;
        const list = Array.isArray(design.elements) ? design.elements : [];
        list.forEach((cand) => {
          if (!cand || String(cand.id) === String(b.id)) return;
          if (String(cand.type) === 'branch') {
            const absT = branchAbsPoints(cand, map);
            const a0 = { x: Number(absT?.p0?.x) || 0, y: Number(absT?.p0?.y) || 0, end: 'p0' };
            const a1 = { x: Number(absT?.p1?.x) || 0, y: Number(absT?.p1?.y) || 0, end: 'p1' };
            [a0, a1].forEach((a) => {
              const dx = (Number(a.x) || 0) - (Number(cur.x) || 0);
              const dy = (Number(a.y) || 0) - (Number(cur.y) || 0);
              const d2 = (dx * dx) + (dy * dy);
              if (d2 <= snapPx * snapPx && d2 < bestD2) {
                bestD2 = d2;
                best = { id: String(cand.id), anchor: a, attachEnd: String(a.end) };
              }
            });
            return;
          }

          const r = rectFromEl(cand);
          if (!r.width || !r.height) return;
          const a = rectSideAnchorToward(r, otherAbs);
          const dx = (Number(a.x) || 0) - (Number(cur.x) || 0);
          const dy = (Number(a.y) || 0) - (Number(cur.y) || 0);
          const d2 = (dx * dx) + (dy * dy);
          if (d2 <= snapPx * snapPx && d2 < bestD2) {
            bestD2 = d2;
            best = { id: String(cand.id), anchor: a, attachEnd: '' };
          }
        });

        if (best) {
          if (!b[ptKey] || typeof b[ptKey] !== 'object') b[ptKey] = {};
          b[ptKey].x = Number(best?.anchor?.x) || 0;
          b[ptKey].y = Number(best?.anchor?.y) || 0;
          b[ptKey].attachElId = best.id;
          b[ptKey].attachEnd = String(best.attachEnd || '');
        } else {
          if (!b[ptKey] || typeof b[ptKey] !== 'object') b[ptKey] = {};
          b[ptKey].attachElId = '';
          b[ptKey].attachEnd = '';
        }

        try { ctx.syncBranchBox && ctx.syncBranchBox(b, ctx.elsMap && ctx.elsMap()); } catch {}
      } catch {}
    };

    const onPointerUpCapture = (ev) => {
      if (!inst.drag) return;
      try {
        hideAnchorDots();
        commitBranchEndpointSnap();
        inst.drag = null;
        ctx.scheduleVisualUpdate && ctx.scheduleVisualUpdate();
        // Flush emit timer to persist final state.
        try {
          if (ctx.flushEmit) ctx.flushEmit();
        } catch {}
        ctx.emitChange && ctx.emitChange();
      } catch {}
      try { ev.preventDefault(); } catch {}
      try { ev.stopImmediatePropagation(); } catch {}
    };

    const onDblClickCapture = (ev) => {
      try {
        const branchNode = ev.target && ev.target.closest ? ev.target.closest('.sli-el.sli-branch[data-el]') : null;
        const isOnEditableText = !!(ev.target && ev.target.closest && ev.target.closest('.sli-branch-text-svg'));
        if (!branchNode || isOnEditableText) return;
        const id = String(branchNode.getAttribute('data-el') || '');
        if (!id) return;
        ctx.setSelected && ctx.setSelected(id);
        ctx.setBranchTextBoxOpen && ctx.setBranchTextBoxOpen(String(id));
        ctx.updateSelectionOverlay && ctx.updateSelectionOverlay();
        ctx.renderRibbon && ctx.renderRibbon();
        ctx.renderProps && ctx.renderProps(true);

        try { ev.preventDefault(); } catch {}
        try { ev.stopImmediatePropagation(); } catch {}
      } catch {}
    };

    // Register capture listeners so SlideInfor's stage listeners don't run for branches.
    stage.addEventListener('pointerdown', onPointerDownCapture, true);
    stage.addEventListener('pointermove', onPointerMoveCapture, true);
    stage.addEventListener('pointerup', onPointerUpCapture, true);
    stage.addEventListener('pointercancel', onPointerUpCapture, true);
    stage.addEventListener('dblclick', onDblClickCapture, true);

    // Hover listeners (non-capture). Keep them separate from drag capture logic.
    stage.addEventListener('pointermove', onPointerMoveHover, false);
    stage.addEventListener('pointerleave', onPointerLeaveHover, false);

    inst.branchActions = branchActions;
    inst.branchHandles = branchHandles;
    inst.anchorDots = anchorDots;
    inst.hover = hover;
    inst.updateOverlay = updateOverlay;
    inst.destroy = () => {
      try { stage.removeEventListener('pointerdown', onPointerDownCapture, true); } catch {}
      try { stage.removeEventListener('pointermove', onPointerMoveCapture, true); } catch {}
      try { stage.removeEventListener('pointerup', onPointerUpCapture, true); } catch {}
      try { stage.removeEventListener('pointercancel', onPointerUpCapture, true); } catch {}
      try { stage.removeEventListener('dblclick', onDblClickCapture, true); } catch {}
      try { stage.removeEventListener('pointermove', onPointerMoveHover, false); } catch {}
      try { stage.removeEventListener('pointerleave', onPointerLeaveHover, false); } catch {}
      try { restoreHovered(); } catch {}
      try { branchActions.remove(); } catch {}
      try { Object.values(branchHandles).forEach((h) => { try { h.remove(); } catch {} }); } catch {}
      try { anchorDots.forEach((d) => { try { d.remove(); } catch {} }); } catch {}
      try { stage.__sliBranch = null; } catch {}
    };

    stage.__sliBranch = inst;

    // Initial hide.
    try { updateOverlay(); } catch {}

    return inst;
  }

  window.SliBranchEditor = {
    install,
    renderHtml,
    updateDom,
    branchAbsPoints,
    branchBoxFromPoints,
    branchOutlinePath,
    branchCubicPoint,
    branchCubicTangent
  };
})();
