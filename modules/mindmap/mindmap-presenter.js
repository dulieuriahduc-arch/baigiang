(function () {
  const Presenter = {
    layout: 'balanced',
    play: { playing: false, timer: null, step: null, intervalMs: 650 },
    // When true, we accept click-to-add edits (mainly editor preview)
    interactive: false,
    selection: { path: null, depth: null, isCenter: false },
    edgeSel: null,
    edgeBend: {},
    zoom: 1,
    didAutoFocus: false,
    pan: { x: 0, y: 0 },
    rootBoxW: 0,
    rootBoxH: 0,
    lastMindmapKey: '',
    lastPanelSizeKey: '',
    pendingAutoCenterRaf: 0,
    autoCenterAttempts: 0,
    lastAutoFitKey: '',
    lastBounds: null,
    viewPostRaf: 0,
    lastViewPostKey: ''
  };

  const ZWS = '\u200b';

  function clamp(n, a, b) {
    const x = Number(n);
    if (!Number.isFinite(x)) return a;
    return Math.max(a, Math.min(b, x));
  }

  const Drag = {
    active: false,
    branchIndex: null,
    startY: 0,
    startDy: 0,
    moved: false,
    raf: 0,
    suppressClickUntil: 0
  };

  const Move = {
    active: false,
    pointerId: null,
    srcPath: null,
    overPath: null,
    startClientX: 0,
    startClientY: 0,
    moved: false
  };

  const NodeDrag = {
    active: false,
    pointerId: null,
    path: null,
    startClientY: 0,
    startDy: 0,
    raf: 0
  };

  const BendDrag = {
    active: false,
    pointerId: null,
    key: null,
    idx: 0,
    startX: 0,
    startY: 0,
    startDx: 0,
    startDy: 0,
    persistRaf: 0
  };

  const Resize = {
    active: false,
    pointerId: null,
    path: null,
    dir: 1,
    startClientX: 0,
    startW: 0,
    raf: 0
  };

  const Pan = {
    active: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startX: 0,
    startY: 0
  };

  function applyPanTransform() {
    const stage = document.getElementById('stage');
    if (!stage) return;
    const svgEl = stage.querySelector('svg[data-mm-svg="1"]');
    if (!svgEl) return;

    const p = Presenter.pan && typeof Presenter.pan === 'object' ? Presenter.pan : (Presenter.pan = { x: 0, y: 0 });
    const x = Number(p.x) || 0;
    const y = Number(p.y) || 0;
    const z = clamp(Number(Presenter.zoom) || 1, 0.35, 3.0);
    Presenter.zoom = z;
    // Do not round translate: rounding can leave a visible left-gap when rootAlign='left'.
    svgEl.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    svgEl.style.transformOrigin = '0 0';
    svgEl.style.willChange = 'transform';
  }

  function postViewToParentThrottled() {
    try {
      const mode = String((lastState && lastState.mode) || '').toLowerCase();
      if (mode !== 'teacher') return;
      const slideNumber = (lastState && lastState.slideNumber != null) ? Number(lastState.slideNumber) : null;
      if (!Number.isFinite(slideNumber)) return;

      if (Presenter.viewPostRaf) return;
      Presenter.viewPostRaf = window.requestAnimationFrame(() => {
        Presenter.viewPostRaf = 0;
        const p = Presenter.pan && typeof Presenter.pan === 'object' ? Presenter.pan : (Presenter.pan = { x: 0, y: 0 });
        const panX = Math.round((Number(p.x) || 0) * 10) / 10;
        const panY = Math.round((Number(p.y) || 0) * 10) / 10;
        const zoom = Math.round(clamp(Number(Presenter.zoom) || 1, 0.35, 3.0) * 1000) / 1000;
        const key = `${slideNumber}:${panX},${panY},${zoom}`;
        if (key === Presenter.lastViewPostKey) return;
        Presenter.lastViewPostKey = key;
        window.parent && window.parent.postMessage({ type: 'mindmap:view', slideNumber, view: { panX, panY, zoom } }, '*');
      });
    } catch {}
  }

  // NOTE: Presentation pan is done by dragging the background (stage).
  // We intentionally do NOT show any root/panel drag handle in presenter mode.

  function postPanelSizeToParent(widthPx, heightPx) {
    try {
      const mode = String((lastState && lastState.mode) || '').toLowerCase();
      if (mode !== 'teacher' && mode !== 'student') return;
      const slideNumber = (lastState && lastState.slideNumber != null) ? Number(lastState.slideNumber) : null;
      if (!Number.isFinite(slideNumber)) return;

      const w = Math.max(0, Math.round(Number(widthPx) || 0));
      const h = Math.max(0, Math.round(Number(heightPx) || 0));
      if (!w || !h) return;
      const key = `${slideNumber}:${w}x${h}`;
      if (key === Presenter.lastPanelSizeKey) return;
      Presenter.lastPanelSizeKey = key;

      window.parent && window.parent.postMessage({ type: 'mindmap:panelSize', slideNumber, width: w, height: h }, '*');
    } catch {}
  }

  function computeMindmapKey(mm) {
    try {
      return JSON.stringify(mm || null);
    } catch {
      const c = mm && typeof mm === 'object' ? String(mm.center || '') : '';
      const n = mm && typeof mm === 'object' && Array.isArray(mm.branches) ? mm.branches.length : 0;
      return `${c}#${n}`;
    }
  }

  function autoCenterOnRoot(stage, rootX, rootY, vbX, vbY, alignMode) {
    if (!stage) return;
    const sx = Math.round(Number(stage.clientWidth) || 0);
    const sy = Math.round(Number(stage.clientHeight) || 0);
    if (sx <= 0 || sy <= 0) return;
    const z = clamp(Number(Presenter.zoom) || 1, 0.35, 3.0);

    const rootLocalX = (Number(rootX) || 0) - (Number(vbX) || 0);
    const rootLocalY = (Number(rootY) || 0) - (Number(vbY) || 0);

    const am = String(alignMode || '').toLowerCase();
    const rootBoxW = Math.max(0, Number(Presenter.rootBoxW) || 0);
    // Default: center root. If alignMode='left': root node touches the left edge (x=0).
    const anchorLocalX = (am === 'left') ? (rootLocalX - (rootBoxW ? (rootBoxW / 2) : 0)) : rootLocalX;
    const targetX = (am === 'left') ? 0 : (sx / 2);
    const nextX = (am === 'left')
      ? Math.floor(targetX - (anchorLocalX * z))
      : Math.round(targetX - (anchorLocalX * z));
    const nextY = Math.round((sy / 2) - (rootLocalY * z));
    Presenter.pan = { x: nextX, y: nextY };
  }

  function scheduleAutoCenterIfNeeded(stage) {
    try {
      if (!stage) return;
      const mode = String((lastState && lastState.mode) || '').toLowerCase();
      const align = String((lastState && lastState.rootAlign) || '').toLowerCase();
      if (mode !== 'teacher' && mode !== 'student' && align !== 'left') return;

      // Need geometry.
      const geom = Presenter.rootGeom;
      if (!geom || !Number.isFinite(geom.rootX) || !Number.isFinite(geom.rootY)) return;

      const sx = Number(stage.clientWidth) || 0;
      const sy = Number(stage.clientHeight) || 0;
      if (sx > 0 && sy > 0) return; // already has size, no retry required.

      if (Presenter.pendingAutoCenterRaf) return;
      Presenter.autoCenterAttempts = 0;

      const tick = () => {
        Presenter.pendingAutoCenterRaf = 0;
        Presenter.autoCenterAttempts += 1;
        const sx2 = Number(stage.clientWidth) || 0;
        const sy2 = Number(stage.clientHeight) || 0;
        if (sx2 > 0 && sy2 > 0) {
          autoCenterOnRoot(stage, geom.rootX, geom.rootY, geom.vbX, geom.vbY, lastState && lastState.rootAlign);
          try { autoFitIfNeeded(stage); } catch {}
          applyPanTransform();
          return;
        }
        if (Presenter.autoCenterAttempts < 12) {
          Presenter.pendingAutoCenterRaf = requestAnimationFrame(tick);
        }
      };

      Presenter.pendingAutoCenterRaf = requestAnimationFrame(tick);
    } catch {}
  }

  function autoFitIfNeeded(stage) {
    if (!stage) return;
    const mode = String((lastState && lastState.mode) || '').toLowerCase();
    if (mode !== 'teacher' && mode !== 'student') return;
    const geom = Presenter.rootGeom;
    const b = Presenter.lastBounds;
    if (!geom || !b) return;

    const sx = Number(stage.clientWidth) || 0;
    const sy = Number(stage.clientHeight) || 0;
    if (sx <= 0 || sy <= 0) return;

    const align = String((lastState && lastState.rootAlign) || '').toLowerCase();
    const pad = Number.isFinite(b.pad) ? Number(b.pad) : 110;
    const bMinY = Number((b.vMinY != null) ? b.vMinY : b.bMinY);
    const bMaxY = Number((b.vMaxY != null) ? b.vMaxY : b.bMaxY);
    const bMaxX = Number((b.vMaxX != null) ? b.vMaxX : b.bMaxX);
    const vbH = Number(b.vbH);
    const rootLeftX = Number(b.rootLeftX);
    const vbW = Number(b.vbW);

    if (!Number.isFinite(bMinY) || !Number.isFinite(bMaxY) || !Number.isFinite(bMaxX) || !Number.isFinite(vbH) || !Number.isFinite(rootLeftX) || !Number.isFinite(vbW)) {
      return;
    }

    const z0 = clamp(Number(Presenter.zoom) || 1, 0.35, 3.0);
    const contentW = (align === 'left')
      ? Math.max(1, (bMaxX - rootLeftX) + pad)
      : Math.max(1, vbW);
    const contentH = Math.max(1, (bMaxY - bMinY) + pad * 2);

    const pxW = contentW * z0;
    const pxH = contentH * z0;
    const overflowW = pxW > (sx - 4);
    const overflowH = pxH > (sy - 4);
    if (!overflowW && !overflowH) return;

    const zW = sx / contentW;
    const zH = sy / contentH;
    const z1 = clamp(Math.min(z0, zW, zH), 0.35, 3.0);
    if (Math.abs(z1 - z0) < 0.0005) return;

    const slideKey = (lastState && lastState.slideNumber != null) ? String(lastState.slideNumber) : '';
    const key = `${slideKey}|${Math.round(contentW)}x${Math.round(contentH)}|${Math.round(sx)}x${Math.round(sy)}|${z1.toFixed(4)}|${align}`;
    if (key === Presenter.lastAutoFitKey) return;
    Presenter.lastAutoFitKey = key;

    Presenter.zoom = z1;

    // Keep root-left anchored; vertically center the content box.
    autoCenterOnRoot(stage, geom.rootX, geom.rootY, geom.vbX, geom.vbY, align);
    Presenter.pan = Presenter.pan && typeof Presenter.pan === 'object' ? Presenter.pan : { x: 0, y: 0 };
    Presenter.pan.y = Math.round((sy - (vbH * z1)) / 2);
  }

  function toPathString(path) {
    if (!Array.isArray(path)) return '';
    return path.map((n) => String(Number(n))).join(',');
  }

  function fromPathString(s) {
    const raw = String(s || '').trim();
    if (!raw) return [];
    return raw.split(',').map((x) => Number(x)).filter((n) => Number.isFinite(n) && n >= 0);
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const Branches = (window && window.MindmapBranches)
    ? window.MindmapBranches
    : {
        escapeHtml,
        estimateLabelWidth: (text, fontPx) => {
          const t = String(text || '')
            .replace(/__([^_]+)__/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/\*([^*]+)\*/g, '$1')
            .trim();
          const fp = Math.max(12, Number(fontPx) || 14);
          const w = t.length * fp * 0.56 + 18;
          return Math.max(90, Math.min(520, Math.round(w)));
        },
        mkSmoothConnectorPath: (x1, y1, x2, y2, dir) => {
          const dx = Math.abs(x2 - x1);
          const ctrl = Math.max(40, Math.min(150, dx * 0.45));
          const c1x = x1 + dir * ctrl;
          const c2x = x2 - dir * ctrl;
          const dy = y2 - y1;
          const c1y = y1 + dy * 0.12;
          const c2y = y2 - dy * 0.12;
          return `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
        }
      };

  const TextBox = (window && window.MindmapTextBox) ? window.MindmapTextBox : null;
  const InlineToolbar = (window && window.MindmapInlineToolbar) ? window.MindmapInlineToolbar : null;

  function renderFormattedText(text) {
    // Safe formatting: we escape everything, then allow a tiny marker syntax.
    // **bold**, *italic*, __underline__
    // [c:#RRGGBB]colored[/c]
    // Keep newlines for multiline nodes; trim only outer whitespace.
    let s = escapeHtml(String(text || '').trim());
    s = s.replace(/\[c:(#[0-9a-fA-F]{6})\]([\s\S]*?)\[\/c\]/g, '<span style="color:$1">$2</span>');
    s = s.replace(/__([^_]+)__/g, '<u>$1</u>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/\*([^*]+)\*/g, '<i>$1</i>');
    return s;
  }

  function addChildInMindmap(mm, path, text) {
    const safe = normalizeMindmapData({ mindmap: mm });
    const p = Array.isArray(path) ? path.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : [];
    if (!p.length) return null;

    // Branch root
    if (p.length === 1) {
      const bi = p[0];
      const b = safe.branches && safe.branches[bi];
      if (!b) return null;
      if (!Array.isArray(b.children)) b.children = [];
      b.children.push({ text: String(text || '').trim(), children: [] });
      return safe;
    }

    const ref = getNodeRefByPath(safe, p);
    if (!ref || !ref.ref) return null;
    if (!Array.isArray(ref.ref.children)) ref.ref.children = [];
    ref.ref.children.push({ text: String(text || '').trim(), children: [] });
    return safe;
  }

  function deleteNodeInMindmap(mm, path) {
    const safe = normalizeMindmapData({ mindmap: mm });
    const p = Array.isArray(path) ? path.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : [];
    if (!p.length) return null;

    if (p.length === 1) {
      const bi = p[0];
      if (!safe.branches || bi < 0 || bi >= safe.branches.length) return null;
      safe.branches.splice(bi, 1);
      return safe;
    }

    const parentPath = p.slice(0, -1);
    const removeIndex = p[p.length - 1];

    // Parent container
    if (parentPath.length === 1) {
      const b = safe.branches && safe.branches[parentPath[0]];
      if (!b || !Array.isArray(b.children)) return null;
      if (removeIndex < 0 || removeIndex >= b.children.length) return null;
      b.children.splice(removeIndex, 1);
      return safe;
    }

    const pref = getNodeRefByPath(safe, parentPath);
    if (!pref || !pref.ref || !Array.isArray(pref.ref.children)) return null;
    if (removeIndex < 0 || removeIndex >= pref.ref.children.length) return null;
    pref.ref.children.splice(removeIndex, 1);
    return safe;
  }

  function sanitizeHexColor(value) {
    const s = String(value || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      const r = s[1];
      const g = s[2];
      const b = s[3];
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return null;
  }

  function htmlToMindmapText(html) {
    // Converts rich inline HTML back into marker text.
    // Output markers:
    // - **bold**, *italic*, __underline__
    // - [c:#rrggbb]colored[/c]
    // - newlines
    const src = String(html || '');
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${src}</div>`, 'text/html');
    const root = (doc.body && doc.body.firstChild) ? doc.body.firstChild : doc.body;

    const rgbToHex = (rgb) => {
      const m = String(rgb || '').match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      if (!m) return null;
      const to2 = (x) => Math.max(0, Math.min(255, Number(x) || 0)).toString(16).padStart(2, '0');
      return `#${to2(m[1])}${to2(m[2])}${to2(m[3])}`;
    };

    const getColorFromEl = (el) => {
      if (!el || !el.getAttribute) return null;
      const tag = String(el.tagName || '').toLowerCase();
      if (tag === 'font') {
        const raw = el.getAttribute('color');
        return sanitizeHexColor(raw) || sanitizeHexColor(rgbToHex(raw));
      }
      const style = String(el.getAttribute('style') || '');
      const m = style.match(/(?:^|;)\s*color\s*:\s*([^;]+)\s*(?:;|$)/i);
      if (!m) return null;
      const raw = String(m[1] || '').trim();
      return sanitizeHexColor(raw) || sanitizeHexColor(rgbToHex(raw));
    };

    const walk = (node) => {
      if (!node) return '';
      if (node.nodeType === 3) return String(node.nodeValue || '');
      if (node.nodeType !== 1) return '';
      const tag = String(node.tagName || '').toLowerCase();
      if (tag === 'br') return '\n';

      const inner = Array.from(node.childNodes || []).map(walk).join('');

      if (tag === 'b' || tag === 'strong') return `**${inner}**`;
      if (tag === 'i' || tag === 'em') return `*${inner}*`;
      if (tag === 'u') return `__${inner}__`;

      const color = getColorFromEl(node);
      if (color) return `[c:${color}]${inner}[/c]`;

      if (tag === 'div' || tag === 'p') return inner + '\n';
      return inner;
    };

    let out = walk(root);
    out = String(out || '').replace(/\r\n/g, '\n');
    out = out.replace(/\n{3,}/g, '\n\n');
    out = out.replace(/^\n+|\n+$/g, '');
    return out;
  }

  function stripHtmlToText(value) {
    const s = String(value || '');
    return s
      .replace(/<br\s*\/?\s*>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
  }

  function normalizeNode(node) {
    if (typeof node === 'string') {
      const raw = String(node || '');
      const noZws = raw.replace(/\u200b/g, '');
      const trimmed = noZws.trim();
      const text = trimmed || (raw.includes(ZWS) ? ZWS : '');
      return { text, children: [] };
    }
    const n0 = node && typeof node === 'object' ? node : {};
    const raw = String(n0.text || '');
    const noZws = raw.replace(/\u200b/g, '');
    const trimmed = noZws.trim();
    const text = trimmed || (raw.includes(ZWS) ? ZWS : '');
    const children0 = Array.isArray(n0.children) ? n0.children : [];
    const children = children0
      .map(normalizeNode)
      .filter((x) => x.text || (x.children && x.children.length));
    const manualDy = Number.isFinite(n0.manualDy) ? Number(n0.manualDy) : undefined;

    const box0 = (n0.box && typeof n0.box === 'object') ? n0.box : null;
    const bw = box0 && Number.isFinite(box0.w) ? Number(box0.w) : undefined;
    const bh = box0 && Number.isFinite(box0.h) ? Number(box0.h) : undefined;
    const box = (bw != null || bh != null) ? { ...(bw != null ? { w: bw } : {}), ...(bh != null ? { h: bh } : {}) } : undefined;

    const out = { text, children };
    if (manualDy != null) out.manualDy = manualDy;
    if (box) out.box = box;
    return out;
  }

  function normalizeMindmapData(payload) {
    const q = payload && typeof payload === 'object' ? payload : {};
    const mm0 = q.mindmap && typeof q.mindmap === 'object' ? q.mindmap : (q && typeof q === 'object' ? q : {});
    const centerRaw = String(mm0.center ?? mm0.centerText ?? q.center ?? '');
    const center = centerRaw.replace(/\u200b/g, '').trim();
    const layout = String(mm0.layout || '').toLowerCase() === 'balanced' ? 'balanced' : 'right';
    const edgeBend = (mm0.edgeBend && typeof mm0.edgeBend === 'object') ? mm0.edgeBend : undefined;
    const branches0 = Array.isArray(mm0.branches) ? mm0.branches : [];
    const branches = branches0
      .map((b) => {
        const side = String(b && b.side ? b.side : 'right').toLowerCase() === 'left' ? 'left' : 'right';
        const rawText = String((b && b.text) || '');
        const text = rawText.replace(/\u200b/g, '').trim();
        const manualDy = Number.isFinite(b && b.manualDy) ? Number(b.manualDy) : undefined;
        const children0 = Array.isArray(b && b.children)
          ? b.children
          : String((b && b.childrenText) || '')
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean);
        const children = Array.isArray(children0)
          ? children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length))
          : [];
        return manualDy != null ? { side, text, children, manualDy } : { side, text, children };
      })
      .filter((b) => b.text || (b.children && b.children.length));

    const rawList = typeof mm0.rawList === 'string' ? mm0.rawList : undefined;
    // Persisted view (pan/zoom) to allow positioning the map within its box.
    const view0 = (mm0.view && typeof mm0.view === 'object') ? mm0.view : null;
    const panX = view0 && Number.isFinite(Number(view0.panX)) ? Number(view0.panX) : undefined;
    const panY = view0 && Number.isFinite(Number(view0.panY)) ? Number(view0.panY) : undefined;
    const zoom = view0 && Number.isFinite(Number(view0.zoom)) ? clamp(Number(view0.zoom), 0.35, 3.0) : undefined;

    const base = rawList != null ? { center, branches, rawList, layout } : { center, branches, layout };
    if (edgeBend) base.edgeBend = edgeBend;
    if (panX != null || panY != null || zoom != null) {
      base.view = {
        ...(panX != null ? { panX } : {}),
        ...(panY != null ? { panY } : {}),
        ...(zoom != null ? { zoom } : {})
      };
    }
    return base;
  }

  function getRevealOrder(branches) {
    const right = [];
    const left = [];
    (branches || []).forEach((b, idx) => {
      if ((b && b.side) === 'left') left.push(idx);
      else right.push(idx);
    });
    return right.concat(left);
  }

  function computeTotalSteps(mm) {
    const safe = normalizeMindmapData({ mindmap: mm });
    const branches = safe.branches || [];
    let total = 0;
    // One step per node (excluding center): branch root + every child node.
    for (const b of branches) {
      if (b) total += 1;
      const walk = (node) => {
        const children = Array.isArray(node && node.children) ? node.children : [];
        for (const c of children) {
          total += 1;
          walk(c);
        }
      };
      walk(b);
    }
    return Math.max(0, total);
  }

  function buildNodeRevealIndexByPath(branches) {
    const revealOrder = getRevealOrder(branches);
    const seq = [];

    const pushNode = (pathArr) => {
      seq.push(toPathString(pathArr));
    };

    const walk = (branchIdx, node, pathArr) => {
      const children = Array.isArray(node && node.children) ? node.children : [];
      for (let i = 0; i < children.length; i++) {
        const p = pathArr.concat([i]);
        pushNode(p);
        walk(branchIdx, children[i], p);
      }
    };

    for (const branchIdx of revealOrder) {
      const b = branches[branchIdx];
      if (!b) continue;
      // Branch root itself is a step
      pushNode([branchIdx]);
      walk(branchIdx, b, [branchIdx]);
    }

    const map = {};
    for (let i = 0; i < seq.length; i++) {
      map[String(seq[i])] = i + 1;
    }
    return { map, total: seq.length };
  }

  function clearPlayTimer() {
    if (Presenter.play.timer) {
      window.clearInterval(Presenter.play.timer);
      Presenter.play.timer = null;
    }
  }

  function ensurePlayTimerRunning() {
    if (!Presenter.play.playing) return;
    if (Presenter.play.timer) return;

    const total = Number(Presenter.play.total) || 0;
    if (!total) return;

    Presenter.play.timer = window.setInterval(() => {
      if (!Presenter.play.playing) return;
      Presenter.play.step = (Presenter.play.step == null) ? 0 : (Presenter.play.step + 1);
      if (Presenter.play.step >= total) {
        stopPlayback();
        applyState({ step: total });
        return;
      }
      applyState({ step: Presenter.play.step });
    }, Presenter.play.intervalMs);
  }

  // Load "game library" effects CSS; if missing, ask server to recreate it.
  function ensureGameEffectsCssOnce() {
    if (ensureGameEffectsCssOnce.__done) return;
    ensureGameEffectsCssOnce.__done = true;

    const href = '/modules/game/mindmap-effects.css';
    fetch(href, { cache: 'no-store' })
      .then((r) => {
        if (r && r.ok) return true;
        return fetch(`/api/game/ensure?name=${encodeURIComponent('mindmap-effects.css')}`, { cache: 'no-store' })
          .then(() => false)
          .catch(() => false);
      })
      .then((ok) => {
        if (ok) return;
        // Re-attach link (in case initial load 404'd)
        try {
          const existing = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
            .find((l) => String(l.href || '').includes('/modules/game/mindmap-effects.css'));
          if (existing) existing.remove();
        } catch {}
        try {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = `${href}?v=${Date.now()}`;
          document.head.appendChild(link);
        } catch {}
      })
      .catch(() => {});
  }

  function stopPlayback() {
    Presenter.play.playing = false;
    Presenter.play.step = null;
    Presenter.play.total = null;
    clearPlayTimer();
    const btn = document.getElementById('btnShow');
    if (btn) btn.textContent = 'Show';
  }

  // Auto-pause playback when the tab is not visible (save CPU), resume when visible.
  try {
    document.addEventListener('visibilitychange', () => {
      if (!Presenter || !Presenter.play) return;
      const hidden = String(document.visibilityState || '') !== 'visible';
      if (hidden) {
        if (Presenter.play.playing) {
          Presenter.play._pausedByVisibility = true;
          clearPlayTimer();
        }
        return;
      }

      if (Presenter.play._pausedByVisibility) {
        Presenter.play._pausedByVisibility = false;
        ensurePlayTimerRunning();
      }
    });
  } catch {}

  function setOverlayVisible(visible, isDark) {
    const overlay = document.getElementById('overlay');
    if (!overlay) return;
    overlay.style.display = visible ? 'flex' : 'none';
    if (isDark) overlay.classList.add('dark');
    else overlay.classList.remove('dark');
  }

  function setOverlayMode(mode) {
    const m = String(mode || '').toLowerCase();
    const isEditor = (m === 'editor');
    const isTeacher = (m === 'teacher');

    // In the standalone test page, allow switching layout even in teacher mode.
    // Keep normal presenter UX unchanged elsewhere.
    let isTestPage = false;
    try {
      const p = String((window.location && window.location.pathname) || '');
      isTestPage = /mindmap-test\.html$/i.test(p);
    } catch {}

    const layoutLabel = document.querySelector('#overlay label[for="layoutSelect"]');
    const layoutSelect = document.getElementById('layoutSelect');
    const btnShow = document.getElementById('btnShow');
    const btnAdd = document.getElementById('btnAdd');
    const btnPrev = document.getElementById('btnPrevStep');
    const btnNext = document.getElementById('btnNextStep');
    const stepLabel = document.getElementById('stepLabel');

    const showLayout = isEditor || (isTeacher && isTestPage);
    if (layoutLabel) layoutLabel.style.display = showLayout ? '' : 'none';
    if (layoutSelect) layoutSelect.style.display = showLayout ? '' : 'none';
    if (btnShow) btnShow.style.display = isEditor ? '' : 'none';
    if (btnAdd) btnAdd.style.display = isEditor ? '' : 'none';

    if (btnPrev) btnPrev.style.display = isTeacher ? '' : 'none';
    if (btnNext) btnNext.style.display = isTeacher ? '' : 'none';
    if (stepLabel) stepLabel.style.display = isTeacher ? '' : 'none';
  }

  function setStepLabel(step, total) {
    const el = document.getElementById('stepLabel');
    if (!el) return;
    const s = Math.max(0, Number(step) || 0);
    const t = Math.max(0, Number(total) || 0);
    el.textContent = `${s}/${t}`;
  }

  function requestStepNav(dir) {
    if (String(lastState.mode || '') !== 'teacher') return;
    try {
      const slideNumber = (lastState && lastState.slideNumber != null) ? lastState.slideNumber : null;
      window.parent && window.parent.postMessage({ type: 'mindmap:nav', dir: String(dir || ''), slideNumber }, '*');
    } catch {}
  }

  function bindPresentationControlsOnce() {
    if (bindPresentationControlsOnce.__bound) return;
    bindPresentationControlsOnce.__bound = true;

    const btnPrev = document.getElementById('btnPrevStep');
    const btnNext = document.getElementById('btnNextStep');
    if (btnPrev) btnPrev.addEventListener('click', () => requestStepNav('prev'));
    if (btnNext) btnNext.addEventListener('click', () => requestStepNav('next'));

    window.addEventListener('keydown', (e) => {
      if (String(lastState.mode || '') !== 'teacher') return;
      const key = String(e.key || '');
      if (key === 'ArrowRight' || key === 'ArrowDown' || key === ' ') {
        e.preventDefault();
        requestStepNav('next');
      } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
        e.preventDefault();
        requestStepNav('prev');
      }
    }, { passive: false });
  }

  function setLayoutMode(value) {
    const v = String(value || '').toLowerCase();
    if (v === 'right') Presenter.layout = 'right';
    else if (v === 'line') Presenter.layout = 'line';
    else Presenter.layout = 'balanced';
  }

  function isLeafNode(node) {
    const children = Array.isArray(node && node.children) ? node.children : [];
    return !children.length;
  }

  function collectLeaves(node, out) {
    if (!node || typeof node !== 'object') return;
    const children = Array.isArray(node.children) ? node.children : [];
    if (!children.length) {
      out.push(node);
      return;
    }
    for (const c of children) collectLeaves(c, out);
  }

  function buildLeafColorMap(branchTrees) {
    const leaves = [];
    for (const it of branchTrees) collectLeaves(it.node, leaves);
    const n = Math.max(1, leaves.length);
    const map = new Map();
    // Distinct colors: evenly spaced hue wheel
    for (let i = 0; i < leaves.length; i++) {
      const hue = Math.round((i * 360) / n);
      const color = `hsl(${hue} 78% 45%)`;
      map.set(leaves[i], color);
    }
    return map;
  }

  function buildBranchColorByIndex(branchCount) {
    const n = Math.max(1, Number(branchCount) || 1);
    const colors = new Array(n);
    for (let i = 0; i < n; i++) {
      const hue = Math.round((i * 360) / n);
      colors[i] = `hsl(${hue} 78% 45%)`;
    }
    return colors;
  }

  function applyEditToMindmap(mm, edit) {
    // Mutates mm in-place (best-effort). Supports: addChild at path.
    if (!mm || typeof mm !== 'object' || !edit || typeof edit !== 'object') return false;
    const op = String(edit.op || '');
    const text = String(edit.text || '').trim();
    const path = Array.isArray(edit.path) ? edit.path : [];
    if (op !== 'addChild' || !text || !path.length) return false;

    const branches = Array.isArray(mm.branches) ? mm.branches : [];
    const bIdx = path[0];
    if (!Number.isFinite(bIdx) || bIdx < 0 || bIdx >= branches.length) return false;
    let node = branches[bIdx];
    // Branch root: children are stored on branch
    let children = Array.isArray(node.children) ? node.children : (node.children = []);

    for (let i = 1; i < path.length; i++) {
      const idx = path[i];
      if (!Number.isFinite(idx) || idx < 0 || idx >= children.length) return false;
      node = children[idx];
      if (!node || typeof node !== 'object') return false;
      children = Array.isArray(node.children) ? node.children : (node.children = []);
    }

    children.push({ text, children: [] });
    return true;
  }

  function getNodeRefByPath(mm, path) {
    if (!mm || typeof mm !== 'object') return null;
    if (!Array.isArray(path) || !path.length) return null;
    const branches = Array.isArray(mm.branches) ? mm.branches : [];
    const bIdx = path[0];
    if (!Number.isFinite(bIdx) || bIdx < 0 || bIdx >= branches.length) return null;

    if (path.length === 1) return { kind: 'branch', ref: branches[bIdx] };

    let node = null;
    let children = Array.isArray(branches[bIdx].children) ? branches[bIdx].children : (branches[bIdx].children = []);
    for (let i = 1; i < path.length; i++) {
      const idx = path[i];
      if (!Number.isFinite(idx) || idx < 0 || idx >= children.length) return null;
      node = children[idx];
      if (!node || typeof node !== 'object') return null;
      if (i < path.length - 1) {
        children = Array.isArray(node.children) ? node.children : (node.children = []);
      }
    }
    return { kind: 'node', ref: node };
  }

  function setNodeTextInMindmap(mm, path, nextText) {
    const hit = getNodeRefByPath(mm, path);
    if (!hit) return false;
    hit.ref.text = String(nextText || '').trim();
    return true;
  }

  function setNodeBoxInMindmap(mm, path, box) {
    const hit = getNodeRefByPath(mm, path);
    if (!hit) return false;
    const b0 = box && typeof box === 'object' ? box : {};
    const w = Number(b0.w);
    const h = Number(b0.h);
    const out = {};
    if (Number.isFinite(w)) out.w = w;
    if (Number.isFinite(h)) out.h = h;
    hit.ref.box = out;
    return true;
  }

  function isPrefixPath(prefix, full) {
    if (!Array.isArray(prefix) || !Array.isArray(full)) return false;
    if (prefix.length === 0 || prefix.length > full.length) return false;
    for (let i = 0; i < prefix.length; i++) {
      if (prefix[i] !== full[i]) return false;
    }
    return true;
  }

  function moveSubtreeInMindmap(mm, srcPath, dstPath) {
    // Move node at srcPath to become the last child of dstPath.
    // Current implementation supports moving within the same top-level branch.
    if (!mm || typeof mm !== 'object') return false;
    if (!Array.isArray(srcPath) || srcPath.length < 2) return false;
    if (!Array.isArray(dstPath) || dstPath.length < 1) return false;

    const branches = Array.isArray(mm.branches) ? mm.branches : [];
    const sb = srcPath[0];
    const db = dstPath[0];
    if (!Number.isFinite(sb) || !Number.isFinite(db)) return false;
    if (sb < 0 || sb >= branches.length) return false;
    if (db < 0 || db >= branches.length) return false;
    if (sb !== db) return false;
    if (isPrefixPath(srcPath, dstPath)) return false; // cannot move into own subtree

    // Resolve source parent container
    let srcContainer = branches[sb].children;
    if (!Array.isArray(srcContainer)) srcContainer = branches[sb].children = [];
    for (let i = 1; i < srcPath.length - 1; i++) {
      const idx = srcPath[i];
      if (!Number.isFinite(idx) || idx < 0 || idx >= srcContainer.length) return false;
      const n = srcContainer[idx];
      if (!n || typeof n !== 'object') return false;
      if (!Array.isArray(n.children)) n.children = [];
      srcContainer = n.children;
    }
    const srcIndex = srcPath[srcPath.length - 1];
    if (!Number.isFinite(srcIndex) || srcIndex < 0 || srcIndex >= srcContainer.length) return false;
    const [moved] = srcContainer.splice(srcIndex, 1);
    if (!moved) return false;

    // Resolve destination container (append)
    let dstContainer;
    if (dstPath.length === 1) {
      dstContainer = branches[db].children;
      if (!Array.isArray(dstContainer)) dstContainer = branches[db].children = [];
    } else {
      dstContainer = branches[db].children;
      if (!Array.isArray(dstContainer)) dstContainer = branches[db].children = [];
      let node = null;
      for (let i = 1; i < dstPath.length; i++) {
        const idx = dstPath[i];
        if (!Number.isFinite(idx) || idx < 0 || idx >= dstContainer.length) return false;
        node = dstContainer[idx];
        if (!node || typeof node !== 'object') return false;
        if (!Array.isArray(node.children)) node.children = [];
        dstContainer = node.children;
      }
    }
    dstContainer.push(moved);
    return true;
  }

  function countLeaves(node) {
    const children = Array.isArray(node && node.children) ? node.children : [];
    if (!children.length) return 1;
    let sum = 0;
    for (const c of children) sum += countLeaves(c);
    return Math.max(1, sum);
  }

  function maxDepth(node, depth) {
    const children = Array.isArray(node && node.children) ? node.children : [];
    if (!children.length) return depth;
    let m = depth;
    for (const c of children) m = Math.max(m, maxDepth(c, depth + 1));
    return m;
  }

  function collectNodesWithDepth(node, depth, out) {
    if (!node || typeof node !== 'object') return;
    out.push({ node, depth });
    const children = Array.isArray(node.children) ? node.children : [];
    for (const c of children) collectNodesWithDepth(c, depth + 1, out);
  }

  function resolveOverlapsInBand(rootNode, bandTop, bandBottom, scale, boxOf) {
    // Adjust __y positions to ensure nodes don't overlap vertically.
    // We do this per depth because boxes have different heights.
    const all = [];
    collectNodesWithDepth(rootNode, 1, all);

    const byDepth = new Map();
    for (const it of all) {
      if (!Number.isFinite(it.node.__y)) continue;
      const d = it.depth;
      if (!byDepth.has(d)) byDepth.set(d, []);
      byDepth.get(d).push(it.node);
    }

    for (const [depth, nodes] of byDepth.entries()) {
      // Skip branch root itself (depth 1) because it's anchored by band center.
      if (depth <= 1) continue;

      const minGap = 20; // Gap between nodes at same depth

      nodes.sort((a, b) => (a.__y || 0) - (b.__y || 0));

      // Forward pass - ensure no overlaps, let it grow if needed
      let cursor = -Infinity;
      for (const n of nodes) {
        const b = boxOf(n, depth, scale);
        const half = b.h / 2;
        const minY = cursor + half;
        if (n.__y < minY) {
          n.__y = minY;
        }
        cursor = n.__y + half + minGap;
      }
    }
  }

  function shiftSubtreeY(node, delta) {
    if (!node || typeof node !== 'object' || !Number.isFinite(delta) || !delta) return;
    if (Number.isFinite(node.__y)) node.__y += delta;
    const children = Array.isArray(node.children) ? node.children : [];
    for (const c of children) shiftSubtreeY(c, delta);
  }

  function subtreeExtents(node, depth, scale, boxOf) {
    // Returns { top, bottom } in the same coordinate system as __y.
    if (!node || typeof node !== 'object' || !Number.isFinite(node.__y)) return { top: Infinity, bottom: -Infinity };
    const box = boxOf(node, depth, scale);
    let top = node.__y - box.h / 2;
    let bottom = node.__y + box.h / 2;
    const children = Array.isArray(node.children) ? node.children : [];
    for (const c of children) {
      const e = subtreeExtents(c, depth + 1, scale, boxOf);
      top = Math.min(top, e.top);
      bottom = Math.max(bottom, e.bottom);
    }
    return { top, bottom };
  }

  function tidySubtreeWithinBand(rootNode, bandTop, bandBottom, scale, boxOf) {
    // Push sibling subtrees apart by shifting whole subtrees ("đi theo bộ").
    const gapForDepth = (d) => {
      const box = boxOf(null, d, scale);
      return Math.max(20, Math.round(box.h * 0.5) + 16);
    };

    const tidy = (node, depth) => {
      const children = Array.isArray(node && node.children) ? node.children : [];
      if (!children.length) return;

      // First, tidy deeper levels
      for (const c of children) tidy(c, depth + 1);

      // Then, enforce separation between sibling subtrees
      const ordered = children
        .filter((c) => c && typeof c === 'object' && Number.isFinite(c.__y))
        .slice()
        .sort((a, b) => (a.__y || 0) - (b.__y || 0));

      let prev = null;
      for (const c of ordered) {
        if (!prev) {
          prev = c;
          continue;
        }
        const ePrev = subtreeExtents(prev, depth + 1, scale, boxOf);
        const eCur = subtreeExtents(c, depth + 1, scale, boxOf);
        const minGap = gapForDepth(depth + 1);
        const need = (ePrev.bottom + minGap) - eCur.top;
        if (need > 0) {
          shiftSubtreeY(c, need);
        }
        prev = c;
      }

      // Re-center parent over its children (keeps relationships tidy)
      const ys = ordered.map((c) => c.__y).filter((y) => Number.isFinite(y));
      if (ys.length) node.__y = ys.reduce((a, b) => a + b, 0) / ys.length;
    };

    tidy(rootNode, 1);
    
    // Don't clamp to band - let subtrees expand as needed
    // The collision resolution between branches will handle spacing
  }

  function resolveBranchSubtreeCollisions(branchTrees, yStart, yEnd, scale, boxOf) {
    const list = (branchTrees || [])
      .filter((it) => it && it.node && Number.isFinite(it.node.__y))
      .slice()
      .sort((a, b) => (a.node.__y || 0) - (b.node.__y || 0));
    if (list.length <= 1) return;

    // Calculate actual minGap based on the tallest subtree
    const baseGap = 40;
    const minGap = baseGap;

    // Forward pass: push down to avoid overlap
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1].node;
      const cur = list[i].node;
      const ePrev = subtreeExtents(prev, 1, scale, boxOf);
      const eCur = subtreeExtents(cur, 1, scale, boxOf);
      const need = (ePrev.bottom + minGap) - eCur.top;
      if (need > 0) shiftSubtreeY(cur, need);
    }
   }

  function mkCurve(x1, y1, x2, y2, dir, stroke, width) {
    const d = Branches.mkSmoothConnectorPath(x1, y1, x2, y2, dir);
    return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" />`;
  }

  function edgeWidthByDepth(depth, scale) {
    const d = Math.max(1, Number(depth) || 1);
    // Depth 1 (root->branch) thickest; then gradually thinner.
    const base = 6.2 - (d - 1) * 1.35;
    const w = Math.max(1.8, Math.min(6.2, base));
    const s = Number(scale) || 1;
    return Math.max(1.5, Math.round(w * (0.75 + 0.25 * s) * 10) / 10);
  }

  function computeMaxDepthForMindmap(mm) {
    const branches = Array.isArray(mm && mm.branches) ? mm.branches : [];
    let m = 0;
    for (const b of branches) {
      const node = { text: String(b && b.text || ''), children: Array.isArray(b && b.children) ? b.children : [] };
      m = Math.max(m, maxDepth(node, 1));
    }
    return Math.max(0, m);
  }

  function renderSvg(mm, step, mode, revealMode) {
    const stage = document.getElementById('stage');
    if (!stage) return;

    stage.style.overflow = 'hidden';

    const safe = normalizeMindmapData({ mindmap: mm });
    const centerText = safe.center || 'Chủ đề';
    const branches = safe.branches || [];

    const branchColors = buildBranchColorByIndex(branches.length);

    if (!centerText && !branches.length) {
      stage.innerHTML = '<div class="empty">(Chưa có dữ liệu bản đồ tư duy)</div>';
      return;
    }

    const revealOrder = getRevealOrder(branches);

    // Reveal modes:
    // - depth: show all nodes up to depth=N
    // - node (default for teacher/student): one keypress reveals exactly one node (branch root or child)
    const rm = (revealMode === 'depth') ? 'depth' : ((mode === 'teacher' || mode === 'student') ? 'node' : 'node');
    const nodeReveal = buildNodeRevealIndexByPath(branches);
    const totalDepthSteps = computeMaxDepthForMindmap(safe);
    const totalSteps = (rm === 'depth') ? totalDepthSteps : nodeReveal.total;
    const clampedStep = Math.max(0, Math.min(Number(step) || 0, totalSteps));

    const w = Math.max(720, Math.round(stage.clientWidth || 1400));
    const h = Math.max(420, Math.round(stage.clientHeight || 650));
    const rootX = w / 2;
    const rootY = h / 2;

    // Never use scrollbars; use drag-to-pan.
    stage.style.overflow = 'hidden';

    // ===== Auto layout scaling =====
    const marginY = 64;
    const availableH = Math.max(220, h - marginY * 2);

    const rawOffsetByDepth = (depth) => {
      // No horizontal boundary: allow mindmap to expand as deep as needed.
      return 330 + Math.max(0, depth - 1) * 210;
    };

    // No vertical boundary: keep full-size layout, let canvas scroll.
    const scaleForSide = () => 1;

    const boxByDepthScaled = (depth, scale) => {
      const s = scale;
      const clampFont = (f) => Math.max(12, Math.round(f * s));
      const clampW = (x) => Math.max(160, Math.round(x * (0.55 + 0.45 * s)));
      const clampH = (x) => Math.max(38, Math.round(x * (0.55 + 0.45 * s)));
      // Keep normal font-weight by default; bold should come from formatting markers.
      if (depth <= 0) return { w: clampW(280), h: clampH(98), font: clampFont(26), weight: 700 };
      if (depth === 1) return { w: clampW(240), h: clampH(78), font: clampFont(20), weight: 600 };
      // Depth >= 2: text-only (no box). Keep height tighter to reduce clutter.
      if (depth === 2) return { w: clampW(420), h: clampH(60), font: clampFont(16), weight: 400 };
      if (depth === 3) return { w: clampW(420), h: clampH(56), font: clampFont(15), weight: 400 };
      return { w: clampW(420), h: clampH(52), font: clampFont(14), weight: 400 };
    };

    // Node-aware box sizing for overlap avoidance.
    // - Uses node.box.w / node.box.h when present
    // - Otherwise derives height from multiline text (\n)
    const boxOf = (node, depth, scale) => {
      const base = boxByDepthScaled(depth, scale);
      if (!node || typeof node !== 'object') return base;

      const d = Math.max(0, depth | 0);
      const out = { ...base };

      const customW = (node.box && Number.isFinite(node.box.w)) ? Number(node.box.w) : null;
      const customH = (node.box && Number.isFinite(node.box.h)) ? Number(node.box.h) : null;

      // Allow custom width for text-only nodes; boxed nodes keep their default width for stability.
      if (d >= 1 && customW && customW > 30) out.w = Math.max(60, Math.min(1200, Math.round(customW)));

      // Auto height for ALL depths so multiline never gets clipped.
      if (customH && customH > 12) {
        out.h = Math.max(16, Math.min(1200, Math.round(customH)));
        return out;
      }

      const rawText = (typeof node.text === 'string') ? node.text : '';
      const stripped = String(rawText)
        .replace(/__([^_]+)__/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/\[c:(#[0-9a-fA-F]{6})\]/g, '')
        .replace(/\[\/c\]/g, '');

      const logicalLines = stripped.split('\n');
      const innerPad = (d >= 2) ? 18 : 20;
      const charsPerLine = Math.max(6, Math.floor((Math.max(80, out.w) - innerPad) / (out.font * 0.56)));
      let visualLines = 0;
      for (const ln of logicalLines) {
        const len = Math.max(1, String(ln || '').trim().length);
        visualLines += Math.max(1, Math.ceil(len / charsPerLine));
      }
      visualLines = Math.max(1, visualLines);
      const lineH = Math.max(12, Math.round(out.font * 1.25));
      const padding = (d >= 2)
        ? (Math.max(12, Math.round(out.font * 0.9)) + 8)
        : (Math.max(18, Math.round(out.font * 1.1)) + 18);
      const derived = Math.round(visualLines * lineH + padding);
      out.h = Math.max(out.h, Math.min(520, derived));
      return out;
    };

    const maxHeightAtDepth = (rootNode, targetDepth, scale) => {
      const all = [];
      collectNodesWithDepth(rootNode, 1, all);
      let maxH = 0;
      for (const it of all) {
        if (!it || it.depth !== targetDepth) continue;
        const h = boxOf(it.node, it.depth, scale).h;
        if (Number.isFinite(h)) maxH = Math.max(maxH, h);
      }
      return maxH;
    };

    const offsetByDepthScaled = (depth, scale) => {
      // Slightly compress horizontally when dense
      const raw = rawOffsetByDepth(depth);
      return raw * (0.8 + 0.2 * scale);
    };

    const rightBranches = (Presenter.layout === 'right')
      ? revealOrder.slice()
      : revealOrder.filter((idx) => (branches[idx] && branches[idx].side) !== 'left');
    const leftBranches = (Presenter.layout === 'right')
      ? []
      : revealOrder.filter((idx) => (branches[idx] && branches[idx].side) === 'left');

    const calcYPositions = (count) => {
      if (count <= 1) return [rootY];
      const usable = h - 140;
      const spacing = Math.min(170, usable / (count - 1));
      const start = rootY - (spacing * (count - 1)) / 2;
      return Array.from({ length: count }).map((_, i) => start + i * spacing);
    };

    const rightYs = calcYPositions(rightBranches.length);
    const leftYs = calcYPositions(leftBranches.length);

    const revealIndexByPath = nodeReveal.map;

    const isLight = true;

    // Background: allow transparent popup mode.
    stage.style.background = lastState.transparent ? 'transparent' : '#ffffff';
    stage.style.border = '0';

    // Overlay for teacher + editor. Student stays clean.
    // In editor mode, always allow interaction (drag, resize, select)
    Presenter.interactive = (mode === 'editor');
    const showOverlay = (mode === 'editor' || mode === 'teacher');
    setOverlayVisible(showOverlay, !isLight);

    const tone = {
      centerFill: 'rgba(255,255,255,0.98)',
      centerText: '#0f172a',
      nodeFill: 'rgba(255,255,255,0.98)',
      nodeText: '#0f172a',
      edge1: 'rgba(37,99,235,0.90)',
      edge2: 'rgba(71,85,105,0.55)',
      stroke: 'rgba(15,23,42,0.25)'
    };

    const mkNode = (x, y, depth, scale, text, opts) => {
      const box = (opts && opts.node) ? boxOf(opts.node, depth, scale) : boxByDepthScaled(depth, scale);
      const rx = 14;
      const fill = depth === 0 ? tone.centerFill : tone.nodeFill;
      const accent = (opts && opts.accentStroke) ? String(opts.accentStroke) : null;
      const underlineColor = (opts && opts.underlineColor) ? String(opts.underlineColor) : (accent || tone.edge2);
      const stroke = accent ? accent : tone.stroke;
      const strokeW = accent ? 3 : 2;
      const pad = 10;
      const displayText = String(text || '').replace(/\u200b/g, '');
      const html = renderFormattedText(displayText.trim() || '');
      const color = depth === 0 ? tone.centerText : tone.nodeText;
      const weight = box.weight;
      const fontSize = box.font;
      const dataPath = opts && opts.path != null ? ` data-path="${Branches.escapeHtml(String(opts.path))}"` : '';
      const dataDepth = ` data-depth="${depth}"`;
      const revealAttr = (opts && Number.isFinite(opts.revealAt)) ? ` data-mm-reveal="${Math.max(0, Math.floor(Number(opts.revealAt)))}"` : '';
      const cursor = Presenter.interactive ? 'cursor:pointer;' : '';
      const hidden = opts && opts.hidden ? 'display:none;' : '';
      const dir = (opts && Number(opts.dir) === -1) ? -1 : 1;
      // Allow inline editing for all nodes (including center title) in editor mode.
      const editable = Presenter.interactive;
      const editableAttrs = editable ? ' contenteditable="true" spellcheck="false"' : '';
      const editableStyle = editable ? 'cursor:text; outline:none;' : '';

      const isLineLayout = (Presenter.layout === 'line');
      // Layout 'line': show labels on the connector line (no box) for all non-center nodes.
      // Text width determines the extra tail length of the connector.
      // Anchor is the point closest to the parent:
      // - RIGHT: x is the start (left edge)
      // - LEFT:  x is the end (right edge)
      if (depth >= 2 || (isLineLayout && depth >= 1)) {
        // No underline for child nodes (requested): keep clean text-only labels.
        const minW = (depth <= 1) ? 120 : 90;
        const labelW = Math.max(minW, Math.round(opts && opts.labelW ? opts.labelW : box.w));
        const labelH = Math.max(24, Math.round(opts && opts.labelH ? opts.labelH : box.h));
        const foX = (dir === 1) ? x : (x - labelW);
        // In line layout, lift the label a bit so the connector line doesn't cut through text.
        const yOff = (isLineLayout && depth >= 1) ? Math.max(6, Math.round(fontSize * 0.55)) : 0;
        const justify = (dir === 1) ? 'flex-start' : 'flex-end';
        const textAlign = (dir === 1) ? 'left' : 'right';
        const selPath = (Presenter.selection && Array.isArray(Presenter.selection.path)) ? toPathString(Presenter.selection.path) : null;
        const optsPath = String(opts && opts.path != null ? opts.path : '');
        const isSelected = Presenter.interactive && selPath != null && selPath === optsPath;
        // DEBUG: Log selection state
        if (depth === 1) {
          console.log('[MM-DEBUG] Node:', optsPath, 'selPath:', selPath, 'interactive:', Presenter.interactive, 'isSelected:', isSelected);
        }
        const showResizeBox = Presenter.interactive && isSelected && (opts && opts.resizable);
        const selectionBorder = isSelected ? `<rect class="mm-sel-border" x="${foX - 4}" y="${(y - yOff) - labelH / 2 - 4}" width="${labelW + 8}" height="${labelH + 8}" rx="12" ry="12" fill="none" stroke="rgba(59,130,246,0.6)" stroke-width="2" stroke-dasharray="6,3" />` : '';
        // Drag handle: vị trí bên trái hoặc phải tùy theo hướng
        const handleX = (dir === 1) ? (foX - 16) : (foX + labelW + 16);
        const handleY = y - yOff;
        const dragHandle = isSelected ? `<g class="mm-drag-handle" data-path="${Branches.escapeHtml(String(opts.path || ''))}" style="cursor:grab; pointer-events:all;">
          <circle cx="${handleX}" cy="${handleY}" r="10" fill="rgba(59,130,246,0.9)" stroke="#fff" stroke-width="2" />
          <line x1="${handleX}" y1="${handleY - 4}" x2="${handleX}" y2="${handleY + 4}" stroke="#fff" stroke-width="2" stroke-linecap="round" />
          <circle cx="${handleX}" cy="${handleY - 4}" r="1.5" fill="#fff" />
          <circle cx="${handleX}" cy="${handleY}" r="1.5" fill="#fff" />
          <circle cx="${handleX}" cy="${handleY + 4}" r="1.5" fill="#fff" />
        </g>` : '';
        // Resize handle: vị trí bên phải hoặc trái tùy theo hướng
        const resizeX = (dir === 1) ? (foX + labelW) : (foX - 8);
        const resizeHandle = showResizeBox ? `<rect class="mm-resize-box" data-path="${Branches.escapeHtml(String(opts.path || ''))}" x="${resizeX}" y="${(y - yOff) - labelH / 2 - 4}" width="${8}" height="${labelH + 8}" rx="4" ry="4" fill="rgba(59,130,246,0.7)" stroke="#fff" stroke-width="1" style="cursor:ew-resize; pointer-events:all;" />` : '';
        return (
          `<g class="mm-node"${dataPath}${dataDepth}${revealAttr} style="${cursor}${hidden}">` +
          `<foreignObject x="${foX}" y="${(y - yOff) - labelH / 2}" width="${labelW}" height="${labelH}">` +
          `<div xmlns="http://www.w3.org/1999/xhtml" style="width:100%; height:100%; display:flex; align-items:center; justify-content:${justify};">` +
          `<div class="mm-label"${editableAttrs} style="${editableStyle}display:inline-block; width:100%; padding:2px 6px; color:${color}; font-weight:${weight}; font-size:${fontSize}px; line-height:1.2; white-space:pre-wrap; overflow-wrap:anywhere; text-align:${textAlign};">${html}</div>` +
          `</div>` +
          `</foreignObject>` +
          selectionBorder +
          dragHandle +
          resizeHandle +
          `</g>`
        );
      }

      return (
        `<g class="mm-node"${dataPath}${dataDepth}${revealAttr} style="${cursor}${hidden}">` +
        `<rect x="${x - box.w / 2}" y="${y - box.h / 2}" width="${box.w}" height="${box.h}" rx="${rx}" ry="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />` +
        `<foreignObject x="${x - box.w / 2 + pad}" y="${y - box.h / 2 + pad}" width="${box.w - pad * 2}" height="${box.h - pad * 2}">` +
        `<div class="mm-label"${editableAttrs} xmlns="http://www.w3.org/1999/xhtml" style="${editableStyle}width:100%; height:100%; display:flex; align-items:center; justify-content:center; text-align:center; color:${color}; font-weight:${weight}; font-size:${fontSize}px; line-height:1.25; overflow:visible; white-space:pre-wrap; overflow-wrap:anywhere;">${html}</div>` +
        `</foreignObject>` +
        `</g>`
      );
    };

    const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const boundsVisible = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const registerBoundsRect = (bag, left, top, right, bottom) => {
      bag.minX = Math.min(bag.minX, left);
      bag.maxX = Math.max(bag.maxX, right);
      bag.minY = Math.min(bag.minY, top);
      bag.maxY = Math.max(bag.maxY, bottom);
    };
    const registerBoundsCentered = (x, y, bw, bh) => {
      registerBoundsRect(bounds, x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2);
    };
    const registerBoundsCenteredVisible = (x, y, bw, bh) => {
      registerBoundsRect(boundsVisible, x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2);
    };

    const mkNodeWithBounds = (x, y, depth, scale, text, opts) => {
      const box = (opts && opts.node) ? boxOf(opts.node, depth, scale) : boxByDepthScaled(depth, scale);
      // Always register FULL bounds so viewBox stays stable.
      // Also register VISIBLE bounds so auto-fit only reacts when revealed nodes touch the edges.
      const visibleForBounds = !(opts && opts.hidden);
      const isLineLayout = (Presenter.layout === 'line');
      if (depth >= 2 || (isLineLayout && depth >= 1)) {
        const dir = (opts && Number(opts.dir) === -1) ? -1 : 1;
        const minW = (depth <= 1) ? 120 : 90;
        const labelW = Math.max(minW, Math.round(opts && opts.labelW ? opts.labelW : box.w));
        const labelH = Math.max(box.h, Math.round(opts && opts.labelH ? opts.labelH : box.h));
        const yOff = (isLineLayout && depth >= 1) ? Math.max(6, Math.round(box.font * 0.55)) : 0;
        const left = (dir === 1) ? x : (x - labelW);
        const right = (dir === 1) ? (x + labelW) : x;
        const cy = y - yOff;
        registerBoundsRect(bounds, left, cy - labelH / 2, right, cy + labelH / 2);
        if (visibleForBounds) registerBoundsRect(boundsVisible, left, cy - labelH / 2, right, cy + labelH / 2);
      } else {
        registerBoundsCentered(x, y, box.w, box.h);
        if (visibleForBounds) registerBoundsCenteredVisible(x, y, box.w, box.h);
      }
      return mkNode(x, y, depth, scale, text, opts);
    };

    let svg = '';
    let cpSvg = '';
    svg += `<svg data-mm-svg="1" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">`;

    // Center always visible
    // Scale for center is average of both sides; we set 1 here.
    // Root always visible
    svg += `<g>${mkNodeWithBounds(rootX, rootY, 0, 1, centerText, { path: '', node: { text: centerText }, revealAt: 0 })}</g>`;

    const assignLeafYs = (node, yCursorRef, leafPitch) => {
      const children = Array.isArray(node && node.children) ? node.children : [];
      if (!children.length) {
        const y = yCursorRef.value + leafPitch / 2;
        yCursorRef.value += leafPitch;
        node.__y = y;
        return y;
      }
      let sum = 0;
      let count = 0;
      for (const c of children) {
        const cy = assignLeafYs(c, yCursorRef, leafPitch);
        sum += cy;
        count += 1;
      }
      node.__y = count ? (sum / count) : (yCursorRef.value + leafPitch / 2);
      return node.__y;
    };

    const nodeOutX = (geom, dir) => {
      const depth = geom.depth;
      const x = geom.x;
      const scale = geom.scale;
      if (Presenter.layout === 'line' && depth >= 1) {
        const w = Math.max(60, Math.round(geom.labelW || 0));
        if (w) return x + dir * w;
      }
      if (depth >= 2) {
        const w = Math.max(60, Math.round(geom.labelW || 0));
        return x + dir * w;
      }
      const box = boxByDepthScaled(depth, scale);
      return x + dir * (box.w / 2);
    };

    const getEdgeBend = (key) => {
      if (!key) return null;
      const m = Presenter.edgeBend && typeof Presenter.edgeBend === 'object' ? Presenter.edgeBend : {};
      const v = m[key];
      if (!v || typeof v !== 'object') return null;
      const p = (n) => {
        const o = v[n] && typeof v[n] === 'object' ? v[n] : {};
        const dx = Number(o.dx);
        const dy = Number(o.dy);
        return { dx: Number.isFinite(dx) ? dx : 0, dy: Number.isFinite(dy) ? dy : 0 };
      };
      return { p1: p('p1'), p2: p('p2'), p3: p('p3') };
    };

    const mkEdge = (x1, y1, x2, y2, dir, stroke, width, key, depth, visible, revealAt, tail) => {
      if (!visible) return '';

      const dx = Math.abs(x2 - x1);
      const ctrl = Math.max(40, Math.min(150, dx * 0.45));
      const dy = y2 - y1;
      const p1d = { x: x1 + dir * ctrl * 0.85, y: y1 + dy * 0.18 };
      const p2d = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
      const p3d = { x: x2 - dir * ctrl * 0.85, y: y2 - dy * 0.18 };

      const bend = getEdgeBend(key);
      const p1 = bend ? { x: p1d.x + bend.p1.dx, y: p1d.y + bend.p1.dy } : p1d;
      const p2 = bend ? { x: p2d.x + bend.p2.dx, y: p2d.y + bend.p2.dy } : p2d;
      const p3 = bend ? { x: p3d.x + bend.p3.dx, y: p3d.y + bend.p3.dy } : p3d;

      let dPath = `M ${x1} ${y1} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p2.x} ${p2.y} C ${p2.x} ${p2.y}, ${p3.x} ${p3.y}, ${x2} ${y2}`;
      if (tail && Number.isFinite(tail.x) && Number.isFinite(tail.y)) {
        dPath += ` L ${tail.x} ${tail.y}`;
      }

      const revealAttr = Number.isFinite(revealAt) ? ` data-mm-reveal="${Math.max(0, Math.floor(Number(revealAt)))}"` : '';
      const attrs = Presenter.interactive
        ? ` class="mm-edge" data-edge="${Branches.escapeHtml(String(key || ''))}" data-depth="${depth}"${revealAttr} style="cursor:pointer;"`
        : `${revealAttr}`;

      if (Presenter.interactive && key && Presenter.edgeSel === key) {
        const r1 = 6;
        const r2 = 5;
        const r3 = 4;
        const fill = 'rgba(148,163,184,0.85)';
        const strokeCp = 'rgba(15,23,42,0.35)';
        cpSvg += `<circle class="mm-cp" data-edge="${Branches.escapeHtml(String(key))}" data-idx="1" cx="${p1.x}" cy="${p1.y}" r="${r1}" fill="${fill}" stroke="${strokeCp}" stroke-width="1.5" />`;
        cpSvg += `<circle class="mm-cp" data-edge="${Branches.escapeHtml(String(key))}" data-idx="2" cx="${p2.x}" cy="${p2.y}" r="${r2}" fill="${fill}" stroke="${strokeCp}" stroke-width="1.5" />`;
        cpSvg += `<circle class="mm-cp" data-edge="${Branches.escapeHtml(String(key))}" data-idx="3" cx="${p3.x}" cy="${p3.y}" r="${r3}" fill="${fill}" stroke="${strokeCp}" stroke-width="1.5" />`;
      }

      return `<path${attrs} d="${dPath}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" />`;
    };

    const renderTree = (parentGeom, node, dir, scale, branchColor) => {
      const children = Array.isArray(node && node.children) ? node.children : [];
      if (!children.length) return '';

      let out = '';
      const parentX = parentGeom.x;
      const parentY = parentGeom.y;
      const parentDepth = parentGeom.depth;
      const parentScale = parentGeom.scale;
      const parentEndX = nodeOutX(parentGeom, dir);

      for (let childIdx = 0; childIdx < children.length; childIdx++) {
        const child = children[childIdx];
        const depth = parentDepth + 1;
        const childScale = scale;
        const childBox = boxOf(child, depth, childScale);

        // Base X by depth (keeps structure readable), but guarantee it is always beyond the parent's endpoint
        // so the connector never folds back / bends strangely.
        const baseCenterX = rootX + dir * offsetByDepthScaled(depth, childScale);
        const childY = Number.isFinite(child.__y) ? child.__y : parentY;

        let childAnchorX;
        let childLabelW = 0;
        let childLabelH = 0;
        if (depth >= 2) {
          const bw = child && child.box && Number.isFinite(child.box.w) ? Number(child.box.w) : undefined;
          childLabelW = (bw != null)
            ? Math.max(90, Math.min(820, Math.round(bw)))
            : Branches.estimateLabelWidth(child.text || '', childBox.font, { min: 90, max: Math.max(520, Math.min(1200, Math.round(childBox.w))) });
          childLabelH = childBox.h;
          // Anchor is where connector lands: start (right side) or end (left side)
          const anchorFromCenter = baseCenterX - dir * (childLabelW / 2);
          const minGap = 70;
          const minAnchor = parentEndX + dir * minGap;
          childAnchorX = (dir === 1) ? Math.max(anchorFromCenter, minAnchor) : Math.min(anchorFromCenter, minAnchor);
        } else {
          // Box nodes (not used for depth>=2 in current style)
          const boxInX = baseCenterX - dir * (childBox.w / 2);
          const minGap = 70;
          const minIn = parentEndX + dir * minGap;
          const inX = (dir === 1) ? Math.max(boxInX, minIn) : Math.min(boxInX, minIn);
          childAnchorX = inX + dir * (childBox.w / 2);
        }

        if (Array.isArray(node.__path)) {
          child.__path = node.__path.concat([childIdx]);
        }

        const childKey = Array.isArray(child.__path) ? toPathString(child.__path) : '';
        const childRevealAt = (rm === 'depth')
          ? depth
          : (revealIndexByPath[childKey] || 0);
        const childVisible = (rm === 'depth')
          ? (depth <= clampedStep)
          : (childRevealAt > 0 && childRevealAt <= clampedStep);

        const x1 = parentEndX;
        const y1 = parentY;
        const x2 = (depth >= 2) ? childAnchorX : (childAnchorX - dir * (childBox.w / 2));
        const y2 = childY;

        const revealAt = childRevealAt;

        const stroke = (branchColor || tone.edge2);
        const width = edgeWidthByDepth(depth, scale);

        const parentKey = Array.isArray(node.__path) ? toPathString(node.__path) : 'root';
        const edgeKey = `${parentKey}>${childKey}`;
        const isLineLayout = (Presenter.layout === 'line');
        const tail = (isLineLayout && depth >= 2)
          ? { x: (childAnchorX + dir * childLabelW), y: childY }
          : null;
        out += mkEdge(x1, y1, x2, y2, dir, stroke, width, edgeKey, depth, childVisible, revealAt, tail);
        out += mkNodeWithBounds((depth >= 2) ? childAnchorX : (x2 + dir * (childBox.w / 2)), childY, depth, childScale, child.text || '', {
          path: toPathString(child.__path),
          node: child,
          underlineColor: branchColor || null,
          dir,
          labelW: (depth >= 2) ? childLabelW : undefined,
          labelH: (depth >= 2) ? childLabelH : undefined,
          resizable: (depth >= 1),
          hidden: !childVisible,
          revealAt
        });

        const childGeom = (depth >= 2)
          ? { x: childAnchorX, y: childY, depth, scale: childScale, labelW: childLabelW, revealAt }
          : { x: (x2 + dir * (childBox.w / 2)), y: childY, depth, scale: childScale, revealAt };
        // Always render full subtree; hidden nodes stay in DOM and animate when revealed.
        out += renderTree(childGeom, child, dir, scale, branchColor);
      }
      return out;
    };

    // Build shared branch nodes once so leaf colors are unique across the whole map.
    const branchNodes = branches.map((b, idx) => {
      const node = { text: b.text || '', children: Array.isArray(b.children) ? b.children : [] };
      node.__path = [idx];
      return node;
    });
    // Coloring model: only top-level branches have distinct colors; the whole subtree uses that branch color.

    const placeSide = (list, side) => {
      const dir = side === 'left' ? -1 : 1;
      const branchTrees = list
        .map((branchIdx) => {
          const b = branches[branchIdx];
          if (!b) return null;
          return { branchIdx, node: branchNodes[branchIdx] };
        })
        .filter(Boolean);

      const totalLeaves = branchTrees.reduce((acc, it) => acc + countLeaves(it.node), 0) || 1;
      const preferredDepth = 2;
      const scale = scaleForSide(totalLeaves, preferredDepth);

      const bandGap = 14;
      const basePitch = boxByDepthScaled(preferredDepth, scale).h + 12;
      const maxLeafH = Math.max(0, ...branchTrees.map((it) => maxHeightAtDepth(it.node, preferredDepth, scale)));
      const minPitch = Math.max(basePitch, (maxLeafH ? (maxLeafH + 12) : 0));
      const neededH = (totalLeaves * minPitch) + Math.max(0, (branchTrees.length - 1)) * bandGap + 40;
      const sideH = Math.max(availableH, neededH);
      const yStart = rootY - sideH / 2;
      const yEnd = rootY + sideH / 2;

      const leafPitch = minPitch;
      const bandScale = 1;

      // Allocate each branch into its own vertical band (prevents interleaving / overlaps between subtrees)
      let cursorY = yStart;
      for (let bi = 0; bi < branchTrees.length; bi++) {
        const it = branchTrees[bi];
        const leaves = countLeaves(it.node);
        const bandH = Math.max(minPitch, leaves * leafPitch * bandScale);
        const bandTop = cursorY;
        const bandBottom = Math.min(yEnd, bandTop + bandH);
        const bandPitch = leaves > 0 ? (bandBottom - bandTop) / leaves : leafPitch;

        const cursor = { value: bandTop };
        assignLeafYs(it.node, cursor, bandPitch);

        // Resolve overlaps inside this branch band for deeper levels.
        resolveOverlapsInBand(it.node, bandTop, bandBottom, scale, boxOf);

        // Push sibling subtrees as a whole (relationships move together)
        tidySubtreeWithinBand(it.node, bandTop, bandBottom, scale, boxOf);

        // Apply manual drag offset saved on the branch
        const b = branches[it.branchIdx];
        const dy = Number.isFinite(b && b.manualDy) ? Number(b.manualDy) : 0;
        if (dy) shiftSubtreeY(it.node, dy);

        cursorY = bandBottom + bandGap;
      }

      // After manual offsets, allow entire branch subtrees to push each other.
      resolveBranchSubtreeCollisions(branchTrees, yStart, yEnd, scale, boxOf);

      // Apply per-node manualDy (child node vertical adjustments).
      const applyNodeManualDy = (node) => {
        if (!node || typeof node !== 'object') return;
        const children = Array.isArray(node.children) ? node.children : [];
        for (const c of children) {
          const dy = Number.isFinite(c && c.manualDy) ? Number(c.manualDy) : 0;
          if (dy) shiftSubtreeY(c, dy);
          applyNodeManualDy(c);
        }
      };
      for (const it of branchTrees) applyNodeManualDy(it.node);

      // Re-run overlap resolution for depth >= 2 after manual node moves
      for (const it of branchTrees) {
        const leaves = countLeaves(it.node);
        const bandH = Math.max(minPitch, leaves * leafPitch);
        // Estimate band bounds based on node position
        const nodeY = it.node.__y || 0;
        const bandTop = nodeY - bandH / 2;
        const bandBottom = nodeY + bandH / 2;
        resolveOverlapsInBand(it.node, bandTop, bandBottom, scale, boxOf);
      }

      // Re-run collision resolution after manual node moves.
      resolveBranchSubtreeCollisions(branchTrees, yStart, yEnd, scale, boxOf);

      for (const it of branchTrees) {
        const branchIdx = it.branchIdx;
        const b = branches[branchIdx];
        if (!b) continue;

        const branchColor = branchColors[branchIdx] || tone.edge1;

        const branchPath = toPathString([branchIdx]);
        const revealAt = (rm === 'depth') ? 1 : (revealIndexByPath[branchPath] || 1);
        const visible = (rm === 'depth') ? (clampedStep >= 1) : (revealAt <= clampedStep);

        const baseCenterX = rootX + dir * offsetByDepthScaled(1, scale);
        const by = Number.isFinite(it.node.__y) ? it.node.__y : rootY;

        const rootBox = boxOf({ text: centerText }, 0, 1);
        const branchBox = boxOf(it.node, 1, scale);

        const x1 = rootX + dir * (rootBox.w / 2);
        const y1 = rootY;
        const y2 = by;

        const isLineLayout = (Presenter.layout === 'line');
        if (isLineLayout) {
          const labelW = Branches.estimateLabelWidth(b.text || '', branchBox.font, { min: 120, max: 980 });
          const labelH = Math.max(24, Math.round(branchBox.h || 60));
          const anchorFromCenter = baseCenterX - dir * (labelW / 2);
          const minGap = 80;
          const minAnchor = x1 + dir * minGap;
          const bx = (dir === 1) ? Math.max(anchorFromCenter, minAnchor) : Math.min(anchorFromCenter, minAnchor);

          const edgeKey = `root>${toPathString([branchIdx])}`;
          const tail = { x: (bx + dir * labelW), y: by };
          svg += mkEdge(x1, y1, bx, y2, dir, branchColor, edgeWidthByDepth(1, scale), edgeKey, 1, visible, revealAt, tail);
          svg += mkNodeWithBounds(bx, by, 1, scale, b.text || '', {
            path: toPathString([branchIdx]),
            node: it.node,
            dir,
            labelW,
            labelH,
            resizable: true,
            hidden: !visible,
            revealAt
          });
          svg += renderTree({ x: bx, y: by, depth: 1, scale, labelW, revealAt }, it.node, dir, scale, branchColor);
        } else {
          const bx = baseCenterX;
          const x2 = bx - dir * (branchBox.w / 2);
          const edgeKey = `root>${toPathString([branchIdx])}`;
          svg += mkEdge(x1, y1, x2, y2, dir, branchColor, edgeWidthByDepth(1, scale), edgeKey, 1, visible, revealAt, null);
          svg += mkNodeWithBounds(bx, by, 1, scale, b.text || '', {
            path: toPathString([branchIdx]),
            node: it.node,
            dir,
            resizable: true,
            hidden: !visible,
            revealAt
          });
          svg += renderTree({ x: bx, y: by, depth: 1, scale, revealAt }, it.node, dir, scale, branchColor);
        }
      }
    };

    placeSide(rightBranches, 'right');
    placeSide(leftBranches, 'left');

    // Control points should be on top of edges.
    if (Presenter.interactive && cpSvg) {
      svg += `<g data-mm-cp="1">${cpSvg}</g>`;
    }

    svg += `</svg>`;

    const pad = (mode === 'editor') ? 140 : 110;
    const bMinX = Number.isFinite(bounds.minX) ? bounds.minX : 0;
    const bMaxX = Number.isFinite(bounds.maxX) ? bounds.maxX : w;
    const bMinY = Number.isFinite(bounds.minY) ? bounds.minY : 0;
    const bMaxY = Number.isFinite(bounds.maxY) ? bounds.maxY : h;

    const vMinX = Number.isFinite(boundsVisible.minX) ? boundsVisible.minX : bMinX;
    const vMaxX = Number.isFinite(boundsVisible.maxX) ? boundsVisible.maxX : bMaxX;
    const vMinY = Number.isFinite(boundsVisible.minY) ? boundsVisible.minY : bMinY;
    const vMaxY = Number.isFinite(boundsVisible.maxY) ? boundsVisible.maxY : bMaxY;
    const vbX = bMinX - pad;
    const vbY = bMinY - pad;
    const vbW = Math.max(w, (bMaxX - bMinX) + pad * 2);
    const vbH = Math.max(h, (bMaxY - bMinY) + pad * 2);

    // Ask parent (teacher/student) to auto-size the floating panel to match mindmap length.
    // When rootAlign='left', prefer sizing from root-left edge to right-most bound.
    try {
      const align = String((lastState && lastState.rootAlign) || '').toLowerCase();
      const rootBox = boxOf({ text: centerText }, 0, 1);
      const rootBoxW = (rootBox && Number.isFinite(rootBox.w)) ? Number(rootBox.w) : 0;
      const rootLeftX = Number(rootX) - (rootBoxW / 2);

      const wantW = (align === 'left')
        ? Math.max(420, (bMaxX - rootLeftX) + pad)
        : Math.max(420, vbW);
      const wantH = Math.max(320, (bMaxY - bMinY) + pad * 2);
      postPanelSizeToParent(wantW, wantH);

      // Save bounds for auto-fit when branches expand to the edges.
      Presenter.lastBounds = {
        pad,
        bMinX,
        bMaxX,
        bMinY,
        bMaxY,
        vMinX,
        vMaxX,
        vMinY,
        vMaxY,
        vbW,
        vbH,
        rootLeftX
      };
    } catch {}

    svg = svg.replace(
      /<svg\s+data-mm-svg="1"[^>]*>/,
      `<svg data-mm-svg="1" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${Math.round(vbW)}" height="${Math.round(vbH)}" preserveAspectRatio="xMinYMin meet">`
    );

    stage.innerHTML = svg;

    // No root drag button in presentation.

    // Animate newly revealed nodes/edges in presentation.
    try {
      const prev = Number.isFinite(Presenter.lastRenderedStep) ? Presenter.lastRenderedStep : 0;
      const next = clampedStep;
      const shouldAnimate = (next > prev) && (mode === 'teacher' || mode === 'student');
      if (shouldAnimate) {
        const els = stage.querySelectorAll('[data-mm-reveal]');
        els.forEach((el) => {
          const at = Math.max(0, Math.floor(Number(el.getAttribute('data-mm-reveal') || 0)));
          if (at > prev && at <= next) {
            try {
              el.classList.remove('mm-anim-in');
              // Force style recalc to restart animation
              void el.getBBox;
              el.classList.add('mm-anim-in');
            } catch {}
          }
        });
      }
      Presenter.lastRenderedStep = next;
    } catch {}

    // If the mindmap has an explicit saved view, honor it and skip auto-center.
    const slideKey = (lastState && lastState.slideNumber != null) ? String(lastState.slideNumber) : '';
    const key = `${slideKey}|${computeMindmapKey(safe)}`;
    const alignNow = String((lastState && lastState.rootAlign) || '').toLowerCase();
    const modeNow = String(mode || '').toLowerCase();
    const forceLeft = (alignNow === 'left');
    const allowReanchor = !Pan.active;

    const savedView = (safe && safe.view && typeof safe.view === 'object') ? safe.view : null;
    const hasSavedView = !!(savedView && (Number.isFinite(Number(savedView.panX)) || Number.isFinite(Number(savedView.panY)) || Number.isFinite(Number(savedView.zoom))));

    if (hasSavedView) {
      const px = Number.isFinite(Number(savedView.panX)) ? Number(savedView.panX) : 0;
      const py = Number.isFinite(Number(savedView.panY)) ? Number(savedView.panY) : 0;
      const pz = Number.isFinite(Number(savedView.zoom)) ? clamp(Number(savedView.zoom), 0.35, 3.0) : clamp(Number(Presenter.zoom) || 1, 0.35, 3.0);
      Presenter.zoom = pz;
      Presenter.pan = { x: px, y: py };
    } else {
      // Auto-center only when mindmap content changes; otherwise keep user's pan.
      if (key !== Presenter.lastMindmapKey) {
        Presenter.lastMindmapKey = key;
        if (allowReanchor) autoCenterOnRoot(stage, rootX, rootY, vbX, vbY, alignNow);
      } else if (forceLeft && allowReanchor) {
        // Keep root pinned to the slide left edge on every render.
        autoCenterOnRoot(stage, rootX, rootY, vbX, vbY, alignNow);
      }
    }

    applyPanTransform();

    // If content touches the viewport edge, auto-fit (zoom out) to keep it visible.
    try { autoFitIfNeeded(stage); } catch {}
    try { applyPanTransform(); } catch {}

    // If the iframe/layout is not ready yet (stage size is 0), retry auto-center shortly.
    try { scheduleAutoCenterIfNeeded(stage); } catch {}
  }

  let lastState = { mindmap: null, step: 0, mode: 'teacher', slideNumber: null, totalSteps: null, transparent: false, rootAlign: 'center', interactive: false };

  function applyState(next) {
    try { bindResizeOnce(); } catch {}
    lastState = {
      mindmap: next && next.mindmap ? next.mindmap : lastState.mindmap,
      step: next && next.step != null ? next.step : lastState.step,
      mode: next && next.mode ? next.mode : lastState.mode,
      slideNumber: next && next.slideNumber != null ? next.slideNumber : lastState.slideNumber,
      totalSteps: next && next.totalSteps != null ? next.totalSteps : lastState.totalSteps,
      transparent: next && next.transparent != null ? !!next.transparent : lastState.transparent,
      rootAlign: next && next.rootAlign != null ? String(next.rootAlign || '').toLowerCase() : lastState.rootAlign,
      interactive: next && next.interactive != null ? !!next.interactive : lastState.interactive
    };

    try {
      document.body.style.background = lastState.transparent ? 'transparent' : '#ffffff';
      const stageEl = document.getElementById('stage');
      if (stageEl) stageEl.style.background = lastState.transparent ? 'transparent' : '#ffffff';
    } catch {}

    // If we are playing locally in editor mode, keep local step.
    const safe = normalizeMindmapData({ mindmap: lastState.mindmap || { center: '', branches: [] } });

    // Apply persisted global layout mode (balanced/right)
    try {
      const lm = String((safe && safe.layout) || '').toLowerCase();
      setLayoutMode(lm);
      const layoutSel = document.getElementById('layoutSelect');
      if (layoutSel) layoutSel.value = Presenter.layout;
    } catch {}

    // Sync edge bend map from stored JSON (or reset if absent)
    Presenter.edgeBend = (safe.edgeBend && typeof safe.edgeBend === 'object') ? safe.edgeBend : {};

    const totalBranch = computeTotalSteps(safe);
    const totalDepth = computeMaxDepthForMindmap(safe);
    const revealMode = (lastState.mode === 'editor' && Presenter.play.step != null) ? 'depth' : 'branch';
    const total = (revealMode === 'depth') ? totalDepth : totalBranch;
    const useStep = (lastState.mode === 'editor' && Presenter.play.step != null) ? Presenter.play.step : lastState.step;

    try {
      setOverlayMode(lastState.mode);
      bindPresentationControlsOnce();
      setStepLabel(useStep, (lastState.totalSteps != null ? lastState.totalSteps : total));
    } catch {}

    renderSvg(safe, useStep, lastState.mode, revealMode);

    // On a new/empty map in editor mode: focus center title once for immediate typing.
    if (lastState.mode === 'editor' && !Presenter.didAutoFocus) {
      const isEmpty = (!safe.center || safe.center === 'Chủ đề') && (!safe.branches || !safe.branches.length);
      if (isEmpty) {
        Presenter.didAutoFocus = true;
        setTimeout(() => {
          const stage = document.getElementById('stage');
          const label = stage && stage.querySelector ? stage.querySelector('.mm-node[data-depth="0"] .mm-label') : null;
          if (label && label.focus) label.focus();
        }, 0);
      }
    }

    // Clamp local step when mindmap changes
    if (lastState.mode === 'editor' && Presenter.play.step != null) {
      Presenter.play.step = Math.max(0, Math.min(Presenter.play.step, total));
    }
  }

  function bindResizeOnce() {
    if (bindResizeOnce.__bound) return;
    bindResizeOnce.__bound = true;
    window.addEventListener('resize', () => {
      try {
        const stage = document.getElementById('stage');
        if (!stage) return;
        const mode = String((lastState && lastState.mode) || '').toLowerCase();
        const align = String((lastState && lastState.rootAlign) || '').toLowerCase();
        if (mode !== 'teacher' && mode !== 'student' && align !== 'left') return;
        const geom = Presenter.rootGeom;
        if (!geom) return;
        autoCenterOnRoot(stage, geom.rootX, geom.rootY, geom.vbX, geom.vbY, lastState && lastState.rootAlign);
        try { autoFitIfNeeded(stage); } catch {}
        applyPanTransform();
      } catch {}
    });
  }

  function bindOverlayOnce() {
    if (bindOverlayOnce.__bound) return;
    bindOverlayOnce.__bound = true;

    const layout = document.getElementById('layoutSelect');
    if (layout) {
      layout.addEventListener('change', () => {
        setLayoutMode(layout.value);
        // Persist layout choice to parent editor (so it gets saved into JSON)
        try {
          window.parent && window.parent.postMessage({ type: 'mindmap:layout', layout: Presenter.layout }, '*');
        } catch {}
        // Apply locally immediately (so switching right/balanced actually reflows)
        try {
          const mm = normalizeMindmapData({ mindmap: lastState.mindmap || { center: '', branches: [] } });
          mm.layout = Presenter.layout;
          applyState({ mindmap: mm });
        } catch {
          applyState({});
        }
      });
    }

    const zoomRange = document.getElementById('zoomRange');
    const btnZoomIn = document.getElementById('btnZoomIn');
    const btnZoomOut = document.getElementById('btnZoomOut');
    const setZoom = (z) => {
      Presenter.zoom = clamp(Number(z) || 1, 0.35, 3.0);
      if (zoomRange) zoomRange.value = String(Math.round(Presenter.zoom * 100));
      applyPanTransform();
      postViewToParentThrottled();
    };
    if (zoomRange) {
      zoomRange.addEventListener('input', () => {
        setZoom((Number(zoomRange.value) || 100) / 100);
      });
    }
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => setZoom(Presenter.zoom + 0.1));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => setZoom(Presenter.zoom - 0.1));

    const btnShow = document.getElementById('btnShow');
    if (btnShow) {
      btnShow.addEventListener('click', () => {
        if (lastState.mode !== 'editor') return;
        const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
        const total = computeMaxDepthForMindmap(mm);
        if (!total) return;

        if (Presenter.play.playing) {
          stopPlayback();
          applyState({ step: total });
          return;
        }

        Presenter.play.playing = true;
        Presenter.play.step = 0;
        Presenter.play.total = total;
        btnShow.textContent = 'Stop';
        clearPlayTimer();
        applyState({ step: 0 });

        ensurePlayTimerRunning();
      });
    }

    const btnAdd = document.getElementById('btnAdd');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        if (lastState.mode !== 'editor') return;
        const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
        if (!mm.branches || !mm.branches.length) return;
        const txt = window.prompt('Nhập nội dung nhánh con (sẽ thêm vào nhánh đầu tiên):', '');
        const text = String(txt || '').trim();
        if (!text) return;
        const edit = { type: 'mindmap:edit', op: 'addChild', path: [0], text };
        try {
          window.parent && window.parent.postMessage(edit, '*');
        } catch {}
      });
    }

    const stage = document.getElementById('stage');
    if (stage) {
      try {
        InlineToolbar && typeof InlineToolbar.enable === 'function' && InlineToolbar.enable();
      } catch {}

      const getInlineEditTargetFromLabelTarget = (target) => {
        const t = target && target.closest ? target.closest('.mm-label') : null;
        if (!t || !t.isContentEditable) return null;
        const nodeEl = t.closest ? t.closest('.mm-node[data-path]') : null;
        if (!nodeEl) return null;
        const depth = Number(nodeEl.getAttribute('data-depth'));
        const path = fromPathString(nodeEl.getAttribute('data-path'));
        const isCenter = (depth === 0);
        if (!isCenter && !path.length) return null;
        return { labelEl: t, path, depth, isCenter };
      };

      const getCurrentTextByTarget = (target) => {
        const mmNow = normalizeMindmapData({ mindmap: lastState.mindmap });
        if (target && target.isCenter) return String(mmNow.center || '');
        const ref = getNodeRefByPath(mmNow, target.path);
        if (!ref || !ref.ref) return '';
        return String(ref.ref.text || '');
      };

      const commitInlineLabel = (labelEl, target) => {
        const orig = (labelEl && labelEl.dataset && typeof labelEl.dataset.orig === 'string')
          ? labelEl.dataset.orig
          : getCurrentTextByTarget(target);
        const nextRaw = htmlToMindmapText(labelEl.innerHTML);
        const nextText = String(nextRaw || '').trim();
        if (!nextText) {
          // Revert if empty
          labelEl.innerHTML = renderFormattedText(orig);
          return;
        }
        if (nextText === String(orig || '').trim()) return;

        const edit = target && target.isCenter
          ? { type: 'mindmap:edit', op: 'setCenterText', text: nextText }
          : { type: 'mindmap:edit', op: 'setNodeText', path: target.path, text: nextText };
        try { window.parent && window.parent.postMessage(edit, '*'); } catch {}

        const mmLocal = normalizeMindmapData({ mindmap: lastState.mindmap });
        if (target && target.isCenter) {
          mmLocal.center = nextText;
          lastState.mindmap = mmLocal;
          applyState({ mindmap: mmLocal });
          return;
        }

        if (setNodeTextInMindmap(mmLocal, target.path, nextText)) {
          lastState.mindmap = mmLocal;
          applyState({ mindmap: mmLocal });
        }
      };

      // Inline editing: click -> cursor appears, type directly.
      stage.addEventListener('focusin', (e) => {
        if (!Presenter.interactive) return;
        const hit = getInlineEditTargetFromLabelTarget(e && e.target);
        if (!hit) return;
        const { labelEl } = hit;
        const cur = getCurrentTextByTarget(hit);
        labelEl.dataset.orig = cur;

        // For freshly inserted placeholder nodes: select all so typing replaces "..." immediately.
        if (labelEl.dataset && labelEl.dataset.justCreated === '1') {
          try {
            delete labelEl.dataset.justCreated;
            const sel = window.getSelection && window.getSelection();
            if (sel) {
              const range = document.createRange();
              range.selectNodeContents(labelEl);
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch {}
        }
      }, true);

      stage.addEventListener('keydown', (e) => {
        if (!Presenter.interactive) return;
        const hit = getInlineEditTargetFromLabelTarget(e && e.target);
        if (!hit) return;
        const { labelEl } = hit;

        // Tab creates a new child under the current node.
        // (We use an invisible placeholder so the outline parser doesn't drop an empty line.)
        if (e.key === 'Tab' && !e.shiftKey) {
          if (!hit.isCenter) {
            e.preventDefault();
            const mmNow = normalizeMindmapData({ mindmap: lastState.mindmap });
            const ref = getNodeRefByPath(mmNow, hit.path);
            const beforeCount = (ref && ref.ref && Array.isArray(ref.ref.children)) ? ref.ref.children.length : 0;
            const placeholder = ZWS;

            const edit = { type: 'mindmap:edit', op: 'addChild', path: hit.path, text: placeholder };
            try { window.parent && window.parent.postMessage(edit, '*'); } catch {}

            const mmLocal = addChildInMindmap(mmNow, hit.path, placeholder);
            if (mmLocal) {
              lastState.mindmap = mmLocal;
              applyState({ mindmap: mmLocal });
              const newPath = hit.path.concat([beforeCount]);
              const p = toPathString(newPath);
              requestAnimationFrame(() => {
                const newLabel = stage.querySelector(`.mm-node[data-path="${p}"] .mm-label`);
                if (newLabel && newLabel.focus) {
                  try { newLabel.dataset.justCreated = '1'; } catch {}
                  newLabel.focus();
                }
              });
            }

            try { labelEl.blur(); } catch {}
          }
          return;
        }

        // Word-like shortcuts
        if (e.ctrlKey && !e.shiftKey && (e.key === 'b' || e.key === 'B')) {
          e.preventDefault();
          try { document.execCommand('bold', false, null); } catch {}
          return;
        }
        if (e.ctrlKey && !e.shiftKey && (e.key === 'i' || e.key === 'I')) {
          e.preventDefault();
          try { document.execCommand('italic', false, null); } catch {}
          return;
        }
        if (e.ctrlKey && !e.shiftKey && (e.key === 'u' || e.key === 'U')) {
          e.preventDefault();
          try { document.execCommand('underline', false, null); } catch {}
          return;
        }

        // Enter commits; Shift+Enter inserts newline
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          labelEl.blur();
          return;
        }

        // Escape cancels and reverts
        if (e.key === 'Escape') {
          e.preventDefault();
          const orig = (labelEl.dataset && typeof labelEl.dataset.orig === 'string') ? labelEl.dataset.orig : getCurrentTextByTarget(hit);
          labelEl.innerHTML = renderFormattedText(orig);
          labelEl.blur();
        }
      }, true);

      // Delete selected node when not actively editing text.
      stage.addEventListener('keydown', (e) => {
        if (!Presenter.interactive) return;
        if (!e) return;
        if (e.key !== 'Delete' && e.key !== 'Backspace') return;

        const active = document.activeElement;
        const editing = !!(active && active.classList && active.classList.contains('mm-label') && active.isContentEditable);
        if (editing) return;

        const sel = Presenter.selection || {};
        if (sel.isCenter) return;
        if (!Array.isArray(sel.path) || !sel.path.length) return;

        e.preventDefault();
        const edit = { type: 'mindmap:edit', op: 'deleteNode', path: sel.path };
        try { window.parent && window.parent.postMessage(edit, '*'); } catch {}

        const mmNow = normalizeMindmapData({ mindmap: lastState.mindmap });
        const mmLocal = deleteNodeInMindmap(mmNow, sel.path);
        if (mmLocal) {
          lastState.mindmap = mmLocal;
          Presenter.selection = { path: null, depth: null, isCenter: false };
          applyState({ mindmap: mmLocal });
        }
      }, true);

      stage.addEventListener('focusout', (e) => {
        if (!Presenter.interactive) return;
        const hit = getInlineEditTargetFromLabelTarget(e && e.target);
        if (!hit) return;
        const { labelEl } = hit;
        commitInlineLabel(labelEl, hit);
      }, true);

      const getSvgPoint = (evt) => {
        const svgEl = stage.querySelector('svg[data-mm-svg="1"]');
        if (!svgEl) return { x: 0, y: 0 };
        const pt = svgEl.createSVGPoint();
        pt.x = evt.clientX;
        pt.y = evt.clientY;
        const ctm = svgEl.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };
        const p = pt.matrixTransform(ctm.inverse());
        return { x: p.x, y: p.y };
      };

      stage.addEventListener('pointerdown', (e) => {
        if (!Presenter.interactive) return;

        // Drag handle: kéo nút tay cầm để di chuyển node
        const hitDragHandle = e && e.target && e.target.closest ? e.target.closest('.mm-drag-handle[data-path]') : null;
        if (hitDragHandle) {
          const path = fromPathString(hitDragHandle.getAttribute('data-path'));
          if (!path.length) return;
          const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
          const depth = path.length;
          
          if (depth === 1) {
            // Nhánh chính
            const branchIndex = path[0];
            const b = mm.branches && mm.branches[branchIndex];
            if (!b) return;
            Drag.active = true;
            Drag.branchIndex = branchIndex;
            Drag.moved = false;
            const p = getSvgPoint(e);
            Drag.startY = p.y;
            Drag.startDy = Number.isFinite(b.manualDy) ? Number(b.manualDy) : 0;
          } else {
            // Node con
            const ref = getNodeRefByPath(mm, path);
            if (!ref || !ref.ref) return;
            NodeDrag.active = true;
            NodeDrag.pointerId = e.pointerId;
            NodeDrag.path = path;
            NodeDrag.startClientY = e.clientY;
            NodeDrag.startDy = Number.isFinite(ref.ref.manualDy) ? Number(ref.ref.manualDy) : 0;
          }
          try { hitDragHandle.setPointerCapture(e.pointerId); } catch {}
          Drag.suppressClickUntil = Date.now() + 350;
          return;
        }

        // Resize by dragging the selected node border (no square handle)
        const hitResize = e && e.target && e.target.closest ? e.target.closest('.mm-resize-box[data-path]') : null;
        if (hitResize) {
          const path = fromPathString(hitResize.getAttribute('data-path'));
          if (!path.length) return;
          const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
          const ref = getNodeRefByPath(mm, path);
          if (!ref || !ref.ref) return;
          // Determine side by branch side
          const b = mm.branches && mm.branches[path[0]];
          const dir = (b && b.side === 'left') ? -1 : 1;
          const curW = ref.ref && ref.ref.box && Number.isFinite(ref.ref.box.w)
            ? Number(ref.ref.box.w)
            : 240;
          Resize.active = true;
          Resize.pointerId = e.pointerId;
          Resize.path = path;
          Resize.dir = dir;
          Resize.startClientX = e.clientX;
          Resize.startW = curW;
          try { hitResize.setPointerCapture(e.pointerId); } catch {}
          Drag.suppressClickUntil = Date.now() + 350;
          return;
        }

        const target = e && e.target;
        const el = target && target.closest ? target.closest('.mm-node[data-path][data-depth]') : null;
        if (!el) return;
        const depth = Number(el.getAttribute('data-depth'));

        // Kéo trực tiếp node depth >= 1 để di chuyển theo chiều dọc (manualDy)
        // Đường nối sẽ tự khớp theo vị trí mới
        if (depth >= 1) {
          const path = fromPathString(el.getAttribute('data-path'));
          if (!path.length) return;
          const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
          
          if (depth === 1) {
            // Nhánh chính (depth 1): dùng Drag state
            const branchIndex = path[0];
            const b = mm.branches && mm.branches[branchIndex];
            if (!b) return;

            Drag.active = true;
            Drag.branchIndex = branchIndex;
            Drag.moved = false;
            const p = getSvgPoint(e);
            Drag.startY = p.y;
            Drag.startDy = Number.isFinite(b.manualDy) ? Number(b.manualDy) : 0;
            try { el.setPointerCapture(e.pointerId); } catch {}
            return;
          } else {
            // Node con (depth >= 2): dùng NodeDrag state
            const ref = getNodeRefByPath(mm, path);
            if (!ref || !ref.ref) return;

            NodeDrag.active = true;
            NodeDrag.pointerId = e.pointerId;
            NodeDrag.path = path;
            NodeDrag.startClientY = e.clientY;
            NodeDrag.startDy = Number.isFinite(ref.ref.manualDy) ? Number(ref.ref.manualDy) : 0;
            try { el.setPointerCapture(e.pointerId); } catch {}
            Drag.suppressClickUntil = Date.now() + 350;
            return;
          }
        }
      });

      // Drag-to-pan (kéo qua lại): only when dragging empty background.
      stage.addEventListener('pointerdown', (e) => {
        if (!e || e.button !== 0) return;
        const t = e.target;
        const blocked = t && t.closest
          ? (t.closest('#overlay') || t.closest('.mm-node') || t.closest('.mm-edge') || t.closest('.mm-cp') || t.closest('.mm-resize-box'))
          : false;
        if (blocked) return;
        e.preventDefault();

        Pan.active = true;
        Pan.pointerId = e.pointerId;
        Pan.startClientX = e.clientX;
        Pan.startClientY = e.clientY;
        const p = Presenter.pan && typeof Presenter.pan === 'object' ? Presenter.pan : (Presenter.pan = { x: 0, y: 0 });
        Pan.startX = Number(p.x) || 0;
        Pan.startY = Number(p.y) || 0;
        stage.classList.add('mm-panning');
        try { stage.setPointerCapture(e.pointerId); } catch {}
      }, true);

      stage.addEventListener('pointermove', (e) => {
        if (Pan.active) {
          if (Pan.pointerId !== e.pointerId) return;
          e.preventDefault();
          const dx = (e.clientX - Pan.startClientX);
          const dy = (e.clientY - Pan.startClientY);
          Presenter.pan = { x: Pan.startX + dx, y: Pan.startY + dy };
          applyPanTransform();
          postViewToParentThrottled();
          return;
        }
        if (BendDrag.active && Presenter.interactive) {
          if (BendDrag.pointerId !== e.pointerId) return;
          const p = getSvgPoint(e);
          const dx = p.x - BendDrag.startX;
          const dy = p.y - BendDrag.startY;
          const key = BendDrag.key;
          const idx = BendDrag.idx;
          if (!key || !idx) return;

          const map = Presenter.edgeBend && typeof Presenter.edgeBend === 'object' ? Presenter.edgeBend : (Presenter.edgeBend = {});
          const cur = map[key] && typeof map[key] === 'object' ? map[key] : (map[key] = {});
          const slot = (idx === 1) ? 'p1' : (idx === 2) ? 'p2' : 'p3';
          cur[slot] = { dx: BendDrag.startDx + dx, dy: BendDrag.startDy + dy };

          // Persist bend into lesson JSON via editor (throttle to rAF)
          if (!BendDrag.persistRaf) {
            BendDrag.persistRaf = window.requestAnimationFrame(() => {
              BendDrag.persistRaf = 0;
              const m = Presenter.edgeBend && typeof Presenter.edgeBend === 'object' ? Presenter.edgeBend : {};
              const v = m[key];
              if (!v || typeof v !== 'object') return;
              const bend = {
                p1: (v.p1 && typeof v.p1 === 'object') ? v.p1 : { dx: 0, dy: 0 },
                p2: (v.p2 && typeof v.p2 === 'object') ? v.p2 : { dx: 0, dy: 0 },
                p3: (v.p3 && typeof v.p3 === 'object') ? v.p3 : { dx: 0, dy: 0 }
              };
              const edit = { type: 'mindmap:edit', op: 'setEdgeBend', key, bend };
              try { window.parent && window.parent.postMessage(edit, '*'); } catch {}
            });
          }

          // Re-render with same state.
          if (!Drag.raf) {
            Drag.raf = window.requestAnimationFrame(() => {
              Drag.raf = 0;
              applyState({ mindmap: lastState.mindmap });
            });
          }
          return;
        }

        if (NodeDrag.active && Presenter.interactive) {
          if (NodeDrag.pointerId !== e.pointerId) return;
          const path = NodeDrag.path;
          if (!Array.isArray(path) || !path.length) return;
          const dy = (e.clientY - NodeDrag.startClientY);
          const nextDy = Math.max(-2600, Math.min(2600, Math.round((NodeDrag.startDy + dy) * 10) / 10));

          if (!NodeDrag.raf) {
            NodeDrag.raf = window.requestAnimationFrame(() => {
              NodeDrag.raf = 0;
              const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
              const ref = getNodeRefByPath(mm, path);
              if (!ref || !ref.ref) return;
              ref.ref.manualDy = nextDy;
              lastState.mindmap = mm;
              applyState({ mindmap: lastState.mindmap });
            });
          }
          return;
        }

        if (Resize.active && Presenter.interactive) {
          const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
          const path = Resize.path;
          if (!Array.isArray(path) || !path.length) return;
          const dx = e.clientX - Resize.startClientX;
          const delta = Resize.dir * dx;
          const nextW = Math.max(60, Math.min(1200, Math.round(Resize.startW + delta)));
          setNodeBoxInMindmap(mm, path, { w: nextW });
          lastState.mindmap = mm;
          if (!Resize.raf) {
            Resize.raf = window.requestAnimationFrame(() => {
              Resize.raf = 0;
              applyState({ mindmap: lastState.mindmap });
            });
          }
          return;
        }

        if (Move.active && Presenter.interactive) {
          const dx = e.clientX - Move.startClientX;
          const dy = e.clientY - Move.startClientY;
          if (!Move.moved && (Math.abs(dx) + Math.abs(dy) > 8)) Move.moved = true;

          if (Move.moved) {
            let over = null;
            const hit = document.elementFromPoint(e.clientX, e.clientY);
            const overEl = hit && hit.closest ? hit.closest('.mm-node[data-path][data-depth]') : null;
            if (overEl) {
              const p = fromPathString(overEl.getAttribute('data-path'));
              if (p && p.length) over = p;
            }

            // Disallow dropping onto itself or into its own subtree
            if (over && Move.srcPath) {
              const same = over.length === Move.srcPath.length && over.every((v, i) => v === Move.srcPath[i]);
              if (same || isPrefixPath(Move.srcPath, over)) over = null;
              // Keep within the same top-level branch for now
              if (over && over[0] !== Move.srcPath[0]) over = null;
            }

            Move.overPath = over;
          }
          return;
        }

        if (!Drag.active || !Presenter.interactive) return;
        const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
        const bi = Drag.branchIndex;
        const b = mm.branches && mm.branches[bi];
        if (!b) return;

        const p = getSvgPoint(e);
        const delta = p.y - Drag.startY;
        if (Math.abs(delta) > 1.5) Drag.moved = true;
        const nextDy = Math.max(-2600, Math.min(2600, Drag.startDy + delta));
        b.manualDy = nextDy;
        lastState.mindmap = mm;

        if (!Drag.raf) {
          Drag.raf = window.requestAnimationFrame(() => {
            Drag.raf = 0;
            applyState({ mindmap: lastState.mindmap });
          });
        }
      });

      const finishPan = () => {
        if (!Pan.active) return;
        Pan.active = false;
        Pan.pointerId = null;
        const st = document.getElementById('stage');
        if (st) st.classList.remove('mm-panning');

        // Persist pan/zoom in editor mode so SlideInfor can display it the same way.
        try {
          const m = String((lastState && lastState.mode) || '').toLowerCase();
          if (m === 'editor') {
            const p = Presenter.pan && typeof Presenter.pan === 'object' ? Presenter.pan : { x: 0, y: 0 };
            const view = { panX: Number(p.x) || 0, panY: Number(p.y) || 0, zoom: clamp(Number(Presenter.zoom) || 1, 0.35, 3.0) };
            window.parent && window.parent.postMessage({ type: 'mindmap:edit', op: 'setView', view }, '*');
          }
        } catch {}
      };

      const finishDrag = () => {
        if (!Drag.active) return;
        Drag.active = false;
        if (Drag.moved) Drag.suppressClickUntil = Date.now() + 300;
        const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
        const bi = Drag.branchIndex;
        const b = mm.branches && mm.branches[bi];
        if (b) {
          const edit = { type: 'mindmap:edit', op: 'setBranchDy', branchIndex: bi, manualDy: Number(b.manualDy) || 0 };
          try { window.parent && window.parent.postMessage(edit, '*'); } catch {}
        }
        Drag.branchIndex = null;
      };

      const finishNodeDrag = () => {
        if (!NodeDrag.active) return;
        const path = NodeDrag.path;
        NodeDrag.active = false;
        NodeDrag.pointerId = null;
        NodeDrag.path = null;
        NodeDrag.startClientY = 0;
        NodeDrag.startDy = 0;
        if (NodeDrag.raf) {
          try { cancelAnimationFrame(NodeDrag.raf); } catch {}
          NodeDrag.raf = 0;
        }

        if (!Array.isArray(path) || !path.length) return;
        const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
        const ref = getNodeRefByPath(mm, path);
        const ndy = ref && ref.ref && Number.isFinite(ref.ref.manualDy) ? Number(ref.ref.manualDy) : 0;
        const edit = { type: 'mindmap:edit', op: 'setNodeDy', path, manualDy: ndy };
        try { window.parent && window.parent.postMessage(edit, '*'); } catch {}
      };

      const finishBendDrag = () => {
        if (!BendDrag.active) return;
        BendDrag.active = false;
        BendDrag.pointerId = null;
        BendDrag.key = null;
        BendDrag.idx = 0;
        BendDrag.startX = 0;
        BendDrag.startY = 0;
        BendDrag.startDx = 0;
        BendDrag.startDy = 0;
        if (BendDrag.persistRaf) {
          try { cancelAnimationFrame(BendDrag.persistRaf); } catch {}
          BendDrag.persistRaf = 0;
        }
      };

      const finishMove = () => {
        if (!Move.active) return;
        const moved = Move.moved;
        const srcPath = Move.srcPath;
        const dstPath = Move.overPath;
        Move.active = false;
        Move.pointerId = null;
        Move.srcPath = null;
        Move.overPath = null;
        Move.moved = false;

        if (!moved) return;
        Drag.suppressClickUntil = Date.now() + 350;
        if (!Array.isArray(srcPath) || !Array.isArray(dstPath) || !dstPath.length) return;

        const edit = { type: 'mindmap:edit', op: 'moveSubtree', srcPath, dstPath };
        try { window.parent && window.parent.postMessage(edit, '*'); } catch {}

        // Apply locally for immediate preview.
        const mmNow = normalizeMindmapData({ mindmap: lastState.mindmap });
        if (moveSubtreeInMindmap(mmNow, srcPath, dstPath)) {
          lastState.mindmap = mmNow;
          applyState({ mindmap: mmNow });
        }
      };

      const finishResize = () => {
        if (!Resize.active) return;
        const mm = normalizeMindmapData({ mindmap: lastState.mindmap });
        const path = Resize.path;
        Resize.active = false;
        Resize.pointerId = null;
        Resize.path = null;
        Resize.raf = 0;

        if (!Array.isArray(path) || !path.length) return;
        const ref = getNodeRefByPath(mm, path);
        const w = ref && ref.ref && ref.ref.box && Number.isFinite(ref.ref.box.w) ? Number(ref.ref.box.w) : null;
        if (!Number.isFinite(w)) return;
        const edit = { type: 'mindmap:edit', op: 'setNodeBox', path, box: { w } };
        try { window.parent && window.parent.postMessage(edit, '*'); } catch {}
      };

      stage.addEventListener('pointerup', () => { finishPan(); finishResize(); finishMove(); finishDrag(); finishNodeDrag(); finishBendDrag(); });
      stage.addEventListener('pointercancel', () => { finishPan(); finishResize(); finishMove(); finishDrag(); finishNodeDrag(); finishBendDrag(); });

      // Ctrl + mouse wheel: zoom in/out
      stage.addEventListener('wheel', (e) => {
        if (!Presenter.interactive && lastState.mode !== 'teacher') return;
        if (!e || !e.ctrlKey) return;
        e.preventDefault();
        const dy = Number(e.deltaY) || 0;
        const factor = dy < 0 ? 1.1 : 0.9;
        const next = Math.max(0.35, Math.min(3.0, Math.round((Presenter.zoom * factor) * 100) / 100));
        Presenter.zoom = next;
        const zr = document.getElementById('zoomRange');
        if (zr) zr.value = String(Math.round(Presenter.zoom * 100));
        applyPanTransform();
        postViewToParentThrottled();

        // Persist zoom in editor mode.
        try {
          const m = String((lastState && lastState.mode) || '').toLowerCase();
          if (m === 'editor') {
            const p = Presenter.pan && typeof Presenter.pan === 'object' ? Presenter.pan : { x: 0, y: 0 };
            const view = { panX: Number(p.x) || 0, panY: Number(p.y) || 0, zoom: clamp(Number(Presenter.zoom) || 1, 0.35, 3.0) };
            window.parent && window.parent.postMessage({ type: 'mindmap:edit', op: 'setView', view }, '*');
          }
        } catch {}
      }, { passive: false });

      stage.addEventListener('click', (e) => {
        if (!Presenter.interactive) return;
        if (Date.now() < Drag.suppressClickUntil) return;
        const target = e && e.target;

        // Select an edge to show its control points.
        const edge = target && target.closest ? target.closest('.mm-edge[data-edge]') : null;
        if (edge) {
          const key = String(edge.getAttribute('data-edge') || '');
          Presenter.edgeSel = key || null;
          applyState({ mindmap: lastState.mindmap });
          return;
        }

        const el = target && target.closest ? target.closest('[data-path]') : null;
        if (!el) return;
        const depth = Number(el.getAttribute('data-depth'));
        const raw = el.getAttribute('data-path');
        const path = fromPathString(raw);
        // Allow center (depth 0) which uses empty path.
        if (!path.length && depth !== 0) return;
        const clickedLabel = !!(target && target.closest && target.closest('.mm-label'));

        // In editor mode, clicking a node enables interactive (for drag/resize)
        if (lastState.mode === 'editor' && !lastState.interactive) {
          lastState.interactive = true;
        }

        // Selection (for Delete).
        Presenter.selection = {
          path: (depth === 0) ? [] : path,
          depth,
          isCenter: (depth === 0)
        };

        // Re-render to show selection border and drag handle
        applyState({ mindmap: lastState.mindmap });

        // Click on label: inline editing already handles it.
        if (clickedLabel) return;

        // Alt+Click no longer needed (inline editing)
        if (e && e.altKey) return;

        // Click on node background: focus its label so user can edit immediately.
        if (Number.isFinite(depth) && depth >= 0) {
          const p = (depth === 0) ? '' : toPathString(path);
          const label = stage.querySelector(`.mm-node[data-path=\"${p}\"] .mm-label`);
          if (label && label.focus) label.focus();
        }
      });

        stage.addEventListener('pointerdown', (e) => {
          if (!Presenter.interactive) return;
          const t = e && e.target;
          const cp = t && t.closest ? t.closest('.mm-cp[data-edge][data-idx]') : null;
          if (!cp) return;
          e.preventDefault();
          const key = String(cp.getAttribute('data-edge') || '');
          const idx = Number(cp.getAttribute('data-idx'));
          if (!key || !Number.isFinite(idx) || idx < 1 || idx > 3) return;

          const p = getSvgPoint(e);
          const map = Presenter.edgeBend && typeof Presenter.edgeBend === 'object' ? Presenter.edgeBend : (Presenter.edgeBend = {});
          const cur = map[key] && typeof map[key] === 'object' ? map[key] : (map[key] = {});
          const slot = (idx === 1) ? 'p1' : (idx === 2) ? 'p2' : 'p3';
          const off = cur[slot] && typeof cur[slot] === 'object' ? cur[slot] : { dx: 0, dy: 0 };

          BendDrag.active = true;
          BendDrag.pointerId = e.pointerId;
          BendDrag.key = key;
          BendDrag.idx = idx;
          BendDrag.startX = p.x;
          BendDrag.startY = p.y;
          BendDrag.startDx = Number(off.dx) || 0;
          BendDrag.startDy = Number(off.dy) || 0;
          try { cp.setPointerCapture(e.pointerId); } catch {}
          Drag.suppressClickUntil = Date.now() + 250;
        }, true);
    }
  }

  // Boot
  try {
    ensureGameEffectsCssOnce();
  } catch {}

  // Export mindmap as PNG image
  async function exportMindmapAsPng(scale) {
    const stage = document.getElementById('stage');
    if (!stage) throw new Error('Stage not found');

    const svgEl = stage.querySelector('svg[data-mm-svg="1"]');
    if (!svgEl) throw new Error('SVG not found');

    // Get actual content bounds from SVG viewBox or bounding box
    const viewBox = svgEl.getAttribute('viewBox');
    let vw = 1400, vh = 800;
    if (viewBox) {
      const parts = viewBox.split(/\s+/).map(Number);
      if (parts.length >= 4) {
        vw = parts[2] || 1400;
        vh = parts[3] || 800;
      }
    }

    // Clone SVG and prepare for rendering
    const clonedSvg = svgEl.cloneNode(true);
    clonedSvg.setAttribute('width', vw);
    clonedSvg.setAttribute('height', vh);
    clonedSvg.style.transform = '';
    clonedSvg.style.background = '#ffffff';

    // Add white background rect as first element
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', '#ffffff');
    clonedSvg.insertBefore(bgRect, clonedSvg.firstChild);

    // Inline all computed styles to avoid font issues
    const allElements = clonedSvg.querySelectorAll('*');
    allElements.forEach(el => {
      const computed = window.getComputedStyle(el);
      if (el.tagName === 'text' || el.tagName === 'tspan') {
        el.style.fontFamily = computed.fontFamily || 'system-ui, sans-serif';
        el.style.fontSize = computed.fontSize;
        el.style.fontWeight = computed.fontWeight;
      }
    });

    // Serialize SVG to string with proper XML namespace
    const serializer = new XMLSerializer();
    let svgString = serializer.serializeToString(clonedSvg);

    // Ensure proper XML declaration and namespace
    if (!svgString.includes('xmlns=')) {
      svgString = svgString.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    // Use data URL instead of blob URL to avoid tainted canvas
    const base64Svg = btoa(unescape(encodeURIComponent(svgString)));
    const svgDataUrl = 'data:image/svg+xml;base64,' + base64Svg;

    // Render to canvas
    const s = Math.max(1, Math.min(4, scale || 2));
    const canvas = document.createElement('canvas');
    canvas.width = vw * s;
    canvas.height = vh * s;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(s, s);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    
    return new Promise((resolve, reject) => {
      img.onload = () => {
        try {
          ctx.drawImage(img, 0, 0, vw, vh);
          const dataUrl = canvas.toDataURL('image/png');
          resolve(dataUrl);
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = (e) => {
        reject(new Error('Image load failed'));
      };
      img.src = svgDataUrl;
    });
  }

  window.addEventListener('message', (ev) => {
    const data = ev && ev.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'mindmap:present' || data.type === 'mindmap:init') {
      bindOverlayOnce();
      try {
        const mm = normalizeMindmapData({ mindmap: data.mindmap });
        const total = computeTotalSteps(mm);
        const step = clamp(Math.floor(Number(data.step) || 0), 0, total);
        const modeRaw = String(data.mode || 'teacher');
        const mode = (modeRaw === 'student' || modeRaw === 'editor' || modeRaw === 'teacher') ? modeRaw : 'teacher';
        const interactive = !!data.interactive;
        applyState({
          mindmap: mm,
          step,
          mode,
          interactive,
          slideNumber: (data.slideNumber != null ? data.slideNumber : null),
          totalSteps: (data.totalSteps != null ? data.totalSteps : total),
          transparent: !!data.transparent
        });
        // Hide internal overlay toolbar when editing inline from host
        try {
          const ov = document.getElementById('overlay');
          if (ov) ov.style.display = (mode === 'editor') ? 'none' : '';
        } catch {}
      } catch (e) {
        // Fail-safe: never crash the host page
        try {
          applyState({ mindmap: { center: '', branches: [] }, step: 0, mode: 'teacher', interactive: false });
        } catch (_) {}
      }
    }
    if (data.type === 'mindmap:ping') {
      try {
        window.parent && window.parent.postMessage({ type: 'mindmap:pong' }, '*');
      } catch {}
    }
    if (data.type === 'mindmap:setView') {
      try {
        const slideNumber = (data.slideNumber != null) ? Number(data.slideNumber) : null;
        if (Number.isFinite(slideNumber) && lastState && lastState.slideNumber != null && Number(lastState.slideNumber) !== slideNumber) return;
        const v = data.view && typeof data.view === 'object' ? data.view : null;
        if (!v) return;
        const panX = Number(v.panX);
        const panY = Number(v.panY);
        const zoom = Number(v.zoom);
        if (!Number.isFinite(panX) || !Number.isFinite(panY) || !Number.isFinite(zoom)) return;
        Presenter.pan = { x: panX, y: panY };
        Presenter.zoom = clamp(zoom, 0.35, 3.0);
        const zr = document.getElementById('zoomRange');
        if (zr) zr.value = String(Math.round(Presenter.zoom * 100));
        applyPanTransform();
      } catch {}
    }
    if (data.type === 'mindmap:computeTotal') {
      const mm = normalizeMindmapData({ mindmap: data.mindmap });
      const total = computeTotalSteps(mm);
      try {
        window.parent && window.parent.postMessage({ type: 'mindmap:total', slideNumber: data.slideNumber, total }, '*');
      } catch {}
    }
    if (data.type === 'mindmap:export-png') {
      // Export current mindmap as PNG
      exportMindmapAsPng(data.scale || 2).then((dataUrl) => {
        try {
          window.parent && window.parent.postMessage({ type: 'mindmap:export-png-result', dataUrl }, '*');
        } catch {}
      }).catch((err) => {
        try {
          window.parent && window.parent.postMessage({ type: 'mindmap:export-png-result', error: err.message || 'Export failed' }, '*');
        } catch {}
      });
    }
    // External toolbar commands from SlideInfor
    if (data.type === 'mindmap:hideOverlay') {
      const ov = document.getElementById('overlay');
      if (ov) ov.style.display = 'none';
    }
    if (data.type === 'mindmap:showOverlay') {
      const ov = document.getElementById('overlay');
      if (ov) ov.style.display = '';
    }
    if (data.type === 'mindmap:setLayout') {
      const layoutSel = document.getElementById('layoutSelect');
      if (layoutSel && data.layout) {
        layoutSel.value = data.layout;
        layoutSel.dispatchEvent(new Event('change'));
      }
    }
    if (data.type === 'mindmap:setZoom') {
      const z = Number(data.zoom);
      if (Number.isFinite(z)) {
        Presenter.zoom = clamp(z / 100, 0.35, 3.0);
        const zr = document.getElementById('zoomRange');
        if (zr) zr.value = String(z);
        applyPanTransform();
      }
    }
    if (data.type === 'mindmap:zoomIn') {
      const step = 10;
      const cur = Math.round(Presenter.zoom * 100);
      const next = Math.min(250, cur + step);
      Presenter.zoom = clamp(next / 100, 0.35, 3.0);
      const zr = document.getElementById('zoomRange');
      if (zr) zr.value = String(next);
      applyPanTransform();
    }
    if (data.type === 'mindmap:zoomOut') {
      const step = 10;
      const cur = Math.round(Presenter.zoom * 100);
      const next = Math.max(50, cur - step);
      Presenter.zoom = clamp(next / 100, 0.35, 3.0);
      const zr = document.getElementById('zoomRange');
      if (zr) zr.value = String(next);
      applyPanTransform();
    }
    if (data.type === 'mindmap:showAll') {
      const btn = document.getElementById('btnShow');
      if (btn) btn.click();
    }
    if (data.type === 'mindmap:addBranch') {
      const btn = document.getElementById('btnAdd');
      if (btn) btn.click();
    }
  });

  // Initial empty state
  renderSvg({ center: '', branches: [] }, 0, 'teacher');

  // Handshake: let parent know presenter is ready (useful if parent wants to resend state)
  try {
    window.parent && window.parent.postMessage({ type: 'mindmap:ready' }, '*');
  } catch {}

})();
