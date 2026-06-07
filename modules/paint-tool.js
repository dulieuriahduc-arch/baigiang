/* Paint Tool (teacher + student)
 * - Teacher: draw and broadcast strokes to students (one-way)
 * - Student: receive teacher strokes; can draw locally and submit as PNG via POST /api/submit-paint
 *
 * Integration contract (set by host pages):
 *  - window.PaintToolConfig = {
 *      role: 'teacher' | 'student',
 *      getSlideNumber: () => number,
 *      getStudentIdentity?: () => ({ studentName: string, className?: string })
 *    }
 */

(function () {
  const DEFAULT_COLOR = '#ef4444';

  function loadScriptOnce(src, globalName) {
    return new Promise((resolve, reject) => {
      try {
        if (globalName && window[globalName]) return resolve(window[globalName]);
        const existing = document.querySelector(`script[data-painttool-lib="${src}"]`);
        if (existing) {
          existing.addEventListener('load', () => resolve(globalName ? window[globalName] : true));
          existing.addEventListener('error', reject);
          return;
        }
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.defer = true;
        s.setAttribute('data-painttool-lib', src);
        s.onload = () => resolve(globalName ? window[globalName] : true);
        s.onerror = (e) => reject(e);
        document.head.appendChild(s);
      } catch (e) {
        reject(e);
      }
    });
  }

  async function ensureHtml2Canvas() {
    if (window.html2canvas) return window.html2canvas;
    // Best-effort: CDN. If offline, this will fail and we fallback to the SVG method.
    await loadScriptOnce('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', 'html2canvas');
    return window.html2canvas;
  }

  function uid(prefix) {
    const p = String(prefix || 'id');
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function getSlideHostElement(opts) {
    const fallbackToBody = opts && Object.prototype.hasOwnProperty.call(opts, 'fallbackToBody')
      ? !!opts.fallbackToBody
      : true;

    // SlideInforPresent uses a fixed viewport overlay and moves the slide host into
    // a dedicated 16:9 frame. When presenting, paint (and capture) must target that
    // frame, not the original .slide element (which may be empty).
    try {
      if (document.body && document.body.classList && document.body.classList.contains('sli-present-info')) {
        const vp = document.getElementById('sliTeacherViewport') || document.getElementById('sliStudentViewport');
        if (vp && vp.querySelector) {
          const frame = vp.querySelector('.sli-present-frame');
          if (frame && frame.getBoundingClientRect) {
            const r = frame.getBoundingClientRect();
            if (Number.isFinite(r.width) && Number.isFinite(r.height) && r.width >= 2 && r.height >= 2) {
              return frame;
            }
          }
        }
      }
    } catch (_) {}

    // Prefer teacher viewport, else use active slide (student)
    const t = document.getElementById('teacherSlideViewport');
    if (t) return t;
    const active = document.querySelector('.slide.active');
    if (active) return active;
    return fallbackToBody ? document.body : null;
  }

  function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  }

  function el(tag, attrs) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (k === 'style' && v && typeof v === 'object') {
          Object.assign(node.style, v);
        } else if (k === 'class') {
          node.className = String(v);
        } else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2), v);
        } else if (v != null) {
          node.setAttribute(k, String(v));
        }
      });
    }
    return node;
  }

  function safeGetConfig() {
    const cfg = window.PaintToolConfig || {};
    const role = String(cfg.role || '').trim();
    const getSlideNumber = (typeof cfg.getSlideNumber === 'function') ? cfg.getSlideNumber : null;
    const getStudentIdentity = (typeof cfg.getStudentIdentity === 'function') ? cfg.getStudentIdentity : null;
    return { role, getSlideNumber, getStudentIdentity };
  }

  function getSlideHostRect() {
    const el = getSlideHostElement({ fallbackToBody: false });
    if (!el) return null;
    return el.getBoundingClientRect();
  }

  function setupStylesOnce() {
    if (document.getElementById('paintToolStyles')) return;
    const style = el('style', { id: 'paintToolStyles' });
    style.textContent = `
      .paint-tool-launcher{ position:fixed; right:14px; bottom:14px; z-index:10081; }
      .paint-tool-panel{ position:fixed; right:max(10px, env(safe-area-inset-right)); bottom:max(64px, env(safe-area-inset-bottom)); z-index:10080; display:none; flex-direction:column; gap:8px; }
      .paint-tool-card{ background:rgba(15,23,42,0.92); border:1px solid rgba(148,163,184,0.35); border-radius:12px; padding:10px; color:#e5e7eb; width:min(92vw, 260px); min-width:200px; box-shadow:0 10px 24px rgba(0,0,0,0.28); }
      .paint-tool-row{ display:flex; gap:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; }
      .paint-tool-btn{ border:0; border-radius:10px; padding:8px 10px; font-weight:900; cursor:pointer; }
      .paint-tool-btn.primary{ background:#3b82f6; color:white; }
      .paint-tool-btn.danger{ background:#ef4444; color:white; }
      .paint-tool-btn.ghost{ background:rgba(148,163,184,0.14); color:#e5e7eb; }
      .paint-tool-btn:disabled{ opacity:0.35; cursor:not-allowed; }
      .paint-tool-btn.tool-disabled{ opacity:0.35; pointer-events:none; }
      .paint-tool-small{ font-size:12px; font-weight:800; color:#cbd5e1; white-space:nowrap; }
      .paint-tool-status{ font-size:12px; font-weight:900; color:#93c5fd; min-height:16px; }
      .paint-tool-canvas{ position:fixed; left:0; top:0; width:0; height:0; z-index:10075; pointer-events:none; }
      .paint-tool-canvas.is-active{ pointer-events:auto; touch-action:none; }

      /* Responsive layout: avoid text clipping / squashed controls */
      #paintToolPanel .paint-tool-row .paint-tool-btn.ghost{ flex:1 1 calc(50% - 4px); min-width:70px; white-space:nowrap; }
      .paint-toolbox-grid{ display:grid; grid-template-columns:1fr 1fr; gap:6px; }
      .paint-toolbox-grid .paint-tool-btn{ width:100%; text-align:center; font-size:13px; padding:8px 6px; }
      .paint-toolbox-grid .paint-tool-btn.active-tool{ background:rgba(59,130,246,0.35); border:1px solid rgba(59,130,246,0.6); }
      #paintToolPanel .paint-tool-row .paint-tool-btn.danger,
      #paintToolPanel .paint-tool-row .paint-tool-btn.primary{ width:100%; }
      #paintToolPanel input[type="range"]{ flex:1 1 140px; width:100% !important; max-width:100%; }
      #paintToolPanel input[type="color"]{ flex:0 0 auto; }

      .paint-annotation-layer{ position:fixed; z-index:10077; pointer-events:none; overflow:visible; }
      .paint-annotation{ position:absolute; pointer-events:auto; cursor:move; user-select:none; border-radius:6px; padding:6px 10px; max-width:60%; word-break:break-word; }
      .paint-annotation-richtext{ background:rgba(255,255,255,0.95); color:#1e293b; font-size:15px; line-height:1.4; box-shadow:0 2px 8px rgba(0,0,0,0.18); border:1px solid rgba(148,163,184,0.3); }
      .paint-annotation-file{ background:rgba(15,23,42,0.9); color:#e5e7eb; font-size:13px; display:inline-flex; align-items:center; gap:6px; box-shadow:0 2px 8px rgba(0,0,0,0.2); border:1px solid rgba(148,163,184,0.25); }
      .paint-annotation-file a{ color:#93c5fd; text-decoration:underline; pointer-events:auto; }
      .paint-richtext-modal{ position:fixed; z-index:10090; display:flex; flex-direction:column; resize:both; overflow:hidden; min-width:320px; min-height:280px; }
      .paint-richtext-editor{ background:#1e293b; border-radius:12px; padding:14px; width:100%; height:100%; display:flex; flex-direction:column; gap:8px; color:#e5e7eb; box-shadow:0 10px 30px rgba(0,0,0,0.4); border:1px solid rgba(148,163,184,0.3); overflow:hidden; }
      .paint-richtext-titlebar{ display:flex; align-items:center; justify-content:space-between; cursor:move; user-select:none; }
      .paint-richtext-toolbar{ display:flex; gap:4px; flex-wrap:wrap; align-items:center; }
      .paint-richtext-toolbar button{ border:0; border-radius:6px; padding:4px 8px; background:rgba(148,163,184,0.2); color:#e5e7eb; cursor:pointer; font-size:13px; font-weight:700; }
      .paint-richtext-toolbar button:hover{ background:rgba(148,163,184,0.35); }
      .paint-richtext-content{ flex:1; min-height:80px; overflow-y:auto; background:rgba(255,255,255,0.95); color:#1e293b; border-radius:8px; padding:10px; font-size:15px; line-height:1.5; outline:none; }
      .paint-richtext-content img{ max-width:100%; height:auto; border-radius:6px; margin:4px 0; }
      .paint-richtext-actions{ display:flex; gap:8px; justify-content:flex-end; flex-shrink:0; }
      .paint-richtext-resize{ position:absolute; right:0; bottom:0; width:16px; height:16px; cursor:nwse-resize; opacity:0.5; }
      .paint-doc-link{ display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:8px; background:rgba(59,130,246,0.15); color:#93c5fd; font-size:12px; font-weight:700; text-decoration:none; cursor:pointer; border:1px solid rgba(59,130,246,0.3); }
      .paint-doc-link:hover{ background:rgba(59,130,246,0.25); }

      /* === Lightbox phóng to ảnh === */
      .sg-lightbox{ position:fixed; inset:0; z-index:10300; background:rgba(0,0,0,0.92); display:flex; align-items:center; justify-content:center; cursor:zoom-out; }
      .sg-lightbox img{ max-width:96vw; max-height:96vh; object-fit:contain; border-radius:8px; box-shadow:0 0 60px rgba(0,0,0,0.6); }

      /* === Grading Modal === */
      .sg-modal-overlay{ position:fixed; inset:0; z-index:10200; background:rgba(0,0,0,0.7); display:flex; align-items:center; justify-content:center; }
      .sg-modal{ background:#0f172a; border:1px solid rgba(148,163,184,0.35); border-radius:16px; width:min(96vw,720px); max-height:92vh; overflow-y:auto; box-shadow:0 25px 80px rgba(0,0,0,0.5); color:#e5e7eb; }
      .sg-modal-header{ display:flex; align-items:center; justify-content:space-between; padding:14px 16px; border-bottom:1px solid rgba(148,163,184,0.2); }
      .sg-modal-header h3{ margin:0; font-size:15px; font-weight:900; }
      .sg-modal-close{ background:none; border:0; color:#94a3b8; font-size:22px; cursor:pointer; padding:4px 8px; border-radius:8px; }
      .sg-modal-close:hover{ background:rgba(148,163,184,0.2); color:#e5e7eb; }
      .sg-modal-body{ padding:16px; display:flex; flex-direction:column; gap:14px; }
      .sg-preview-section{ display:flex; flex-direction:column; gap:10px; }
      .sg-preview-label{ font-size:12px; font-weight:800; color:#94a3b8; }
      .sg-preview-img-box{ position:relative; display:flex; justify-content:center; background:rgba(2,6,23,0.6); border-radius:12px; padding:10px; overflow:hidden; }
      .sg-preview-img-box img{ max-width:100%; max-height:360px; border-radius:8px; cursor:zoom-in; transition:all 0.2s; }
      .sg-preview-img-box img.zoomed{ max-height:none; max-width:none; width:auto; cursor:zoom-out; }
      .sg-preview-img-box .sg-zoom-hint{ position:absolute; bottom:8px; right:12px; font-size:11px; color:#64748b; pointer-events:none; }
      .sg-preview-pdf-box{ border-radius:12px; overflow:hidden; background:rgba(2,6,23,0.6); padding:8px; }
      .sg-preview-pdf-box embed{ width:100%; height:400px; border-radius:8px; }
      .sg-preview-doc-box{ border-radius:12px; overflow:hidden; background:#fff; }
      .sg-preview-doc-box iframe{ width:100%; height:320px; border:0; border-radius:8px; }
      .sg-attach-section{ display:flex; flex-direction:column; gap:6px; }
      .sg-attach-item{ display:flex; align-items:center; gap:8px; padding:6px 10px; background:rgba(148,163,184,0.08); border-radius:8px; font-size:13px; }
      .sg-attach-item a{ color:#93c5fd; font-weight:700; text-decoration:underline; }
      .sg-grade-section{ border-top:1px solid rgba(148,163,184,0.2); padding-top:14px; display:flex; flex-direction:column; gap:10px; }
      .sg-score-row{ display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
      .sg-score-btn{ width:36px; height:36px; border:2px solid rgba(251,191,36,0.3); background:rgba(251,191,36,0.08); border-radius:8px; font-size:16px; font-weight:900; color:#fbbf24; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:all 0.12s; }
      .sg-score-btn:hover{ border-color:#fbbf24; background:rgba(251,191,36,0.2); }
      .sg-score-btn.active{ border-color:#fbbf24; background:#fbbf24; color:#0f172a; }
      .sg-comment-input{ width:100%; border:1px solid rgba(148,163,184,0.25); border-radius:8px; padding:8px 12px; font-size:13px; background:rgba(255,255,255,0.95); color:#0f172a; }
      .sg-grade-actions{ display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; }
      .sg-grade-actions button{ border:0; border-radius:10px; padding:10px 18px; font-weight:900; font-size:13px; cursor:pointer; }
      .sg-btn-save{ background:#22c55e; color:white; }
      .sg-btn-save:hover{ background:#16a34a; }
      .sg-btn-return{ background:#f59e0b; color:#0f172a; }
      .sg-btn-return:hover{ background:#d97706; }
      .sg-btn-cancel{ background:rgba(148,163,184,0.14); color:#e5e7eb; }
      .sg-btn-cancel:hover{ background:rgba(148,163,184,0.25); }

      /* === Submission Queue Panel === */
      .sg-queue-panel{ position:fixed; left:10px; bottom:70px; z-index:10190; width:min(92vw,340px); max-height:60vh; background:rgba(15,23,42,0.96); border:1px solid rgba(148,163,184,0.35); border-radius:14px; box-shadow:0 10px 40px rgba(0,0,0,0.4); color:#e5e7eb; display:none; flex-direction:column; overflow:hidden; }
      .sg-queue-panel.visible{ display:flex; }
      .sg-queue-header{ display:flex; align-items:center; justify-content:space-between; padding:10px 14px; border-bottom:1px solid rgba(148,163,184,0.2); flex-shrink:0; }
      .sg-queue-header h4{ margin:0; font-size:13px; font-weight:900; }
      .sg-queue-badge{ background:#ef4444; color:white; font-size:11px; font-weight:900; padding:2px 8px; border-radius:999px; min-width:20px; text-align:center; }
      .sg-queue-close{ background:none; border:0; color:#94a3b8; font-size:18px; cursor:pointer; padding:2px 6px; border-radius:6px; }
      .sg-queue-close:hover{ background:rgba(148,163,184,0.2); color:#e5e7eb; }
      .sg-queue-list{ overflow-y:auto; flex:1; padding:6px; }
      .sg-queue-item{ display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:10px; cursor:pointer; transition:all 0.12s; border:1px solid transparent; margin-bottom:4px; }
      .sg-queue-item:hover{ background:rgba(59,130,246,0.12); border-color:rgba(59,130,246,0.3); }
      .sg-queue-item.graded{ opacity:0.5; }
      .sg-queue-item.graded:hover{ opacity:0.8; }
      .sg-queue-thumb{ width:48px; height:48px; border-radius:8px; object-fit:cover; background:rgba(148,163,184,0.1); flex-shrink:0; }
      .sg-queue-thumb-placeholder{ width:48px; height:48px; border-radius:8px; background:rgba(148,163,184,0.1); display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0; }
      .sg-queue-info{ flex:1; min-width:0; }
      .sg-queue-name{ font-size:13px; font-weight:900; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .sg-queue-meta{ font-size:11px; color:#94a3b8; font-weight:700; }
      .sg-queue-score{ font-size:12px; font-weight:900; color:#22c55e; }
      .sg-queue-pending{ font-size:12px; font-weight:800; color:#fbbf24; }
      .sg-queue-toggle{ position:fixed; left:10px; bottom:20px; z-index:10191; border:0; border-radius:12px; padding:10px 16px; font-weight:900; font-size:13px; cursor:pointer; background:#3b82f6; color:white; box-shadow:0 4px 16px rgba(59,130,246,0.4); display:none; }
      .sg-queue-toggle.visible{ display:flex; align-items:center; gap:6px; }
      .sg-queue-toggle:hover{ background:#2563eb; }
      .sg-queue-toggle .sg-toggle-badge{ background:#ef4444; color:white; font-size:11px; font-weight:900; padding:1px 6px; border-radius:999px; }
    `;
    document.head.appendChild(style);
  }

  function createCanvases() {
    const remoteCanvas = el('canvas', { class: 'paint-tool-canvas', id: 'paintRemoteCanvas' });
    const localCanvas = el('canvas', { class: 'paint-tool-canvas', id: 'paintLocalCanvas' });

    // Ensure consistent stacking: local on top
    remoteCanvas.style.zIndex = '10075';
    localCanvas.style.zIndex = '10076';

    document.body.appendChild(remoteCanvas);
    document.body.appendChild(localCanvas);

    const remoteCtx = remoteCanvas.getContext('2d');
    const localCtx = localCanvas.getContext('2d');

    function resizeToHost() {
      const r = getSlideHostRect();
      if (!r || !Number.isFinite(r.width) || !Number.isFinite(r.height) || r.width < 2 || r.height < 2) {
        // If slide isn't ready yet, do NOT expand canvases to full screen.
        [remoteCanvas, localCanvas].forEach((c) => {
          c.style.left = `-9999px`;
          c.style.top = `-9999px`;
          c.style.width = `0px`;
          c.style.height = `0px`;
          if (c.width !== 1) c.width = 1;
          if (c.height !== 1) c.height = 1;
        });
        return { w: 0, h: 0 };
      }
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));

      [remoteCanvas, localCanvas].forEach((c) => {
        c.style.left = `${Math.round(r.left)}px`;
        c.style.top = `${Math.round(r.top)}px`;
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;

        // Only resize backing store when size changes (resizing clears the canvas)
        const nextW = Math.max(1, Math.round(w * dpr));
        const nextH = Math.max(1, Math.round(h * dpr));
        if (c.width !== nextW) c.width = nextW;
        if (c.height !== nextH) c.height = nextH;
      });

      // Reset transforms (safe even if no backing resize happened)
      [remoteCtx, localCtx].forEach((ctx) => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      });

      return { w, h };
    }

    function clearRemote() {
      remoteCtx.clearRect(0, 0, remoteCanvas.width, remoteCanvas.height);
    }

    function clearLocal() {
      localCtx.clearRect(0, 0, localCanvas.width, localCanvas.height);
    }

    return {
      remoteCanvas,
      localCanvas,
      remoteCtx,
      localCtx,
      resizeToHost,
      clearRemote,
      clearLocal
    };
  }

  function createEraserCursor() {
    const c = el('div', {
      style: {
        position: 'fixed',
        left: '0',
        top: '0',
        width: '1px',
        height: '1px',
        borderRadius: '9999px',
        border: '2px solid rgba(148,163,184,0.85)',
        background: 'transparent',
        zIndex: '10084',
        pointerEvents: 'none',
        display: 'none'
      }
    });
    document.body.appendChild(c);
    return c;
  }

  function drawNormSegment(ctx, canvasEl, seg) {
    const w = canvasEl.clientWidth || 1;
    const h = canvasEl.clientHeight || 1;
    const x1 = clamp(seg.from.x, 0, 1) * w;
    const y1 = clamp(seg.from.y, 0, 1) * h;
    const x2 = clamp(seg.to.x, 0, 1) * w;
    const y2 = clamp(seg.to.y, 0, 1) * h;

    const prevOp = ctx.globalCompositeOperation;
    const mode = String(seg.mode || 'draw') === 'erase' ? 'erase' : 'draw';
    if (mode === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = String(seg.color || DEFAULT_COLOR);
    }

    ctx.lineWidth = clamp(seg.width, 0.5, mode === 'erase' ? 48 : 24);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.globalCompositeOperation = prevOp;
  }

  function drawNormText(ctx, canvasEl, t) {
    const w = canvasEl.clientWidth || 1;
    const h = canvasEl.clientHeight || 1;
    const x = clamp(t.x, 0, 1) * w;
    const y = clamp(t.y, 0, 1) * h;
    const text = String(t.text || '').trim();
    if (!text) return;

    const size = clamp(t.size, 10, 72);
    const prevOp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = String(t.color || DEFAULT_COLOR);
    ctx.font = `900 ${size}px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(text, x, y);
    ctx.globalCompositeOperation = prevOp;
  }

  function collectCssTextSafe() {
    const out = [];
    const sheets = Array.from(document.styleSheets || []);
    for (const sheet of sheets) {
      try {
        const rules = sheet && sheet.cssRules ? Array.from(sheet.cssRules) : [];
        for (const r of rules) out.push(r.cssText);
      } catch (_) {
        // Ignore CORS-protected stylesheets
      }
    }
    return out.join('\n');
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      // Same-origin assets are expected; keep anonymous to avoid taint when possible
      try { img.crossOrigin = 'anonymous'; } catch (_) {}
      img.src = src;
    });
  }

  function absolutizeUrlMaybe(u, baseUri) {
    const s = String(u || '').trim();
    if (!s) return s;
    if (/^(data:|blob:|https?:)/i.test(s)) return s;
    if (s.startsWith('//')) return `${window.location.protocol}${s}`;
    if (s.startsWith('/')) return `${window.location.origin}${s}`;
    try {
      return new URL(s, baseUri || document.baseURI || window.location.href).href;
    } catch (_) {
      return s;
    }
  }

  function collectCssTextSafeFromDocument(doc) {
    const out = [];
    const sheets = Array.from((doc && doc.styleSheets) ? doc.styleSheets : []);
    for (const sheet of sheets) {
      try {
        const rules = sheet && sheet.cssRules ? Array.from(sheet.cssRules) : [];
        for (const r of rules) out.push(r.cssText);
      } catch (_) {
        // Ignore CORS-protected stylesheets
      }
    }
    return out.join('\n');
  }

  async function renderElementToPngDataUrlBestEffort(elNode, targetW, targetH, opts) {
    const el = elNode;
    if (!el) throw new Error('missing element');

    const w = Math.max(1, Math.round(Number(targetW) || el.getBoundingClientRect().width || 1));
    const h = Math.max(1, Math.round(Number(targetH) || el.getBoundingClientRect().height || 1));

    const doc = (opts && opts.doc) ? opts.doc : (el.ownerDocument || document);
    const baseUri = (opts && opts.baseUri) ? opts.baseUri : (doc && doc.baseURI ? doc.baseURI : (document.baseURI || window.location.href));

    // Clone element and capture accessible CSS into a foreignObject SVG
    const cloned = el.cloneNode(true);
    try { await patchClonedAssetsAsync({ originalEl: el, clonedEl: cloned, baseUri }); } catch (_) {}
    const cssText = collectCssTextSafeFromDocument(doc);

    // NOTE: foreignObject works best for same-origin resources.
    const html = (() => {
      const wrap = document.createElement('div');
      wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      wrap.style.width = `${w}px`;
      wrap.style.height = `${h}px`;
      wrap.style.overflow = 'hidden';
      const style = document.createElement('style');
      style.textContent = cssText;
      wrap.appendChild(style);
      wrap.appendChild(cloned);
      return wrap.innerHTML;
    })();

    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<foreignObject x="0" y="0" width="100%" height="100%">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;">${html}</div>` +
      `</foreignObject>` +
      `</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImage(url);
      const canvas = document.createElement('canvas');
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/png');
    } finally {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }
  }

  async function patchClonedAssetsAsync({ originalEl, clonedEl, baseUri }) {
    // Rewrite <img> src to absolute so it still loads inside a blob: SVG foreignObject.
    try {
      const imgs = Array.from(clonedEl.querySelectorAll('img'));
      for (const img of imgs) {
        const src = img.getAttribute('src');
        if (src) img.setAttribute('src', absolutizeUrlMaybe(src, baseUri));
        const srcset = img.getAttribute('srcset');
        if (srcset) {
          // Best-effort: only absolutize simple single-url srcset entries.
          const parts = String(srcset)
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)
            .map((entry) => {
              const m = entry.match(/^(\S+)(\s+\S+)?$/);
              if (!m) return entry;
              const url = absolutizeUrlMaybe(m[1], baseUri);
              return `${url}${m[2] || ''}`;
            });
          img.setAttribute('srcset', parts.join(', '));
        }
      }
    } catch (_) {}

    // Replace <canvas> nodes with <img> snapshots (cloneNode would lose the bitmap).
    try {
      const origCanvases = Array.from(originalEl.querySelectorAll('canvas'));
      const clonedCanvases = Array.from(clonedEl.querySelectorAll('canvas'));
      const n = Math.min(origCanvases.length, clonedCanvases.length);
      for (let i = 0; i < n; i++) {
        const oc = origCanvases[i];
        const cc = clonedCanvases[i];
        let dataUrl = '';
        try {
          dataUrl = oc.toDataURL('image/png');
        } catch (_) {
          dataUrl = '';
        }
        if (!dataUrl) continue;

        const img = document.createElement('img');
        img.setAttribute('src', dataUrl);
        // Preserve sizing as much as possible
        try {
          img.className = cc.className || '';
          img.style.cssText = cc.style ? cc.style.cssText : '';
          const w = cc.getAttribute('width');
          const h = cc.getAttribute('height');
          if (w) img.setAttribute('width', w);
          if (h) img.setAttribute('height', h);
        } catch (_) {}

        try {
          cc.replaceWith(img);
        } catch (_) {}
      }
    } catch (_) {}

    // Replace <video> with a captured frame (best effort)
    try {
      const origVideos = Array.from(originalEl.querySelectorAll('video'));
      const clonedVideos = Array.from(clonedEl.querySelectorAll('video'));
      const n = Math.min(origVideos.length, clonedVideos.length);
      for (let i = 0; i < n; i++) {
        const ov = origVideos[i];
        const cv = clonedVideos[i];
        if (!ov || !cv) continue;
        const vw = Math.max(1, ov.videoWidth || Math.round(ov.getBoundingClientRect().width || 1));
        const vh = Math.max(1, ov.videoHeight || Math.round(ov.getBoundingClientRect().height || 1));
        let frameUrl = '';
        try {
          const c = document.createElement('canvas');
          c.width = vw;
          c.height = vh;
          const ctx = c.getContext('2d');
          ctx.drawImage(ov, 0, 0, vw, vh);
          frameUrl = c.toDataURL('image/png');
        } catch (_) {
          frameUrl = '';
        }
        if (!frameUrl) continue;

        const img = document.createElement('img');
        img.setAttribute('src', frameUrl);
        try {
          img.className = cv.className || '';
          img.style.cssText = cv.style ? cv.style.cssText : '';
          const w = cv.getAttribute('width');
          const h = cv.getAttribute('height');
          if (w) img.setAttribute('width', w);
          if (h) img.setAttribute('height', h);
        } catch (_) {}
        try { cv.replaceWith(img); } catch (_) {}
      }
    } catch (_) {}

    // Replace same-origin <iframe> with a snapshot image (best effort).
    // This helps for internal game iframes / same-origin embedded HTML.
    try {
      const origFrames = Array.from(originalEl.querySelectorAll('iframe'));
      const clonedFrames = Array.from(clonedEl.querySelectorAll('iframe'));
      const n = Math.min(origFrames.length, clonedFrames.length);
      for (let i = 0; i < n; i++) {
        const ofr = origFrames[i];
        const cfr = clonedFrames[i];
        if (!ofr || !cfr) continue;

        let doc = null;
        try { doc = ofr.contentDocument; } catch (_) { doc = null; }
        if (!doc) continue;

        // Skip PDF and other special viewers that we cannot snapshot reliably.
        try {
          const src = String(ofr.getAttribute('src') || '');
          if (/\.pdf(\?|#|$)/i.test(src)) continue;
        } catch (_) {}

        const r = ofr.getBoundingClientRect();
        const iw = Math.max(1, Math.round(r.width || 1));
        const ih = Math.max(1, Math.round(r.height || 1));

        let snapUrl = '';
        try {
          const root = doc.documentElement || doc.body;
          if (!root) continue;
          snapUrl = await renderElementToPngDataUrlBestEffort(root, iw, ih, { doc, baseUri: doc.baseURI || baseUri });
        } catch (_) {
          snapUrl = '';
        }
        if (!snapUrl) continue;

        const img = document.createElement('img');
        img.setAttribute('src', snapUrl);
        try {
          img.className = cfr.className || '';
          img.style.cssText = cfr.style ? cfr.style.cssText : '';
          const w = cfr.getAttribute('width');
          const h = cfr.getAttribute('height');
          if (w) img.setAttribute('width', w);
          if (h) img.setAttribute('height', h);
        } catch (_) {}
        try { cfr.replaceWith(img); } catch (_) {}
      }
    } catch (_) {}
  }

  async function buildCompositeSubmissionPngDataUrl({ slideEl, remoteCanvas, localCanvas }) {
    const viewportW = Math.max(1, Math.round(localCanvas.clientWidth || remoteCanvas.clientWidth || 1));
    const viewportH = Math.max(1, Math.round(localCanvas.clientHeight || remoteCanvas.clientHeight || 1));

    // Export exactly what the student sees in the browser for the slide region.
    // This avoids any re-scaling/letterboxing that could shift paint/text positions.
    const dpr = window.devicePixelRatio || 1;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(viewportW * dpr));
    out.height = Math.max(1, Math.round(viewportH * dpr));
    const ctx = out.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1) Slide screenshot (best-effort)
    try {
      // Prefer html2canvas for a true in-browser screenshot.
      let captured = false;
      try {
        const h2c = await ensureHtml2Canvas();
        if (typeof h2c === 'function') {
          const canvasShot = await h2c(slideEl, {
            backgroundColor: '#ffffff',
            logging: false,
            useCORS: true,
            allowTaint: false,
            scale: 1,
            width: viewportW,
            height: viewportH,
            windowWidth: document.documentElement.clientWidth || window.innerWidth || viewportW,
            windowHeight: document.documentElement.clientHeight || window.innerHeight || viewportH,
            scrollX: 0,
            scrollY: 0
          });
          if (canvasShot && canvasShot.getContext) {
            ctx.drawImage(canvasShot, 0, 0, viewportW, viewportH);
            captured = true;
          }
        }
      } catch (_) {
        captured = false;
      }

      if (!captured) {
        const bgDataUrl = await renderElementToPngDataUrlBestEffort(slideEl, viewportW, viewportH);
        const bgImg = await loadImage(bgDataUrl);
        ctx.drawImage(bgImg, 0, 0, viewportW, viewportH);
      }
    } catch (_) {
      // Keep a solid background even if slide capture fails
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, viewportW, viewportH);
    }

    // 2) Teacher strokes (remote) + 3) Student strokes (local)
    try { ctx.drawImage(remoteCanvas, 0, 0, viewportW, viewportH); } catch (_) {}
    try { ctx.drawImage(localCanvas, 0, 0, viewportW, viewportH); } catch (_) {}

    return out.toDataURL('image/png');
  }

  async function submitPaintPng({ dataUrl, slideNumber, studentName, className }) {
    const res = await fetch('/api/submit-paint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentName,
        className,
        slideNumber,
        dataUrl
      })
    });
    const data = await res.json().catch(() => null);
    if (!data || !data.success) {
      throw new Error((data && data.message) ? data.message : 'Submit paint failed');
    }
    return data;
  }

  function mount() {
    setupStylesOnce();
    const { role, getSlideNumber, getStudentIdentity } = safeGetConfig();
    if (!role || !getSlideNumber) {
      console.warn('[PaintTool] Missing PaintToolConfig.role/getSlideNumber');
      return;
    }

    const hasSocket = !!window.socket;
    if (!hasSocket) {
      console.warn('[PaintTool] Missing window.socket');
      return;
    }

    const { remoteCanvas, localCanvas, remoteCtx, localCtx, resizeToHost, clearRemote, clearLocal } = createCanvases();
    const eraserCursor = createEraserCursor();

    // Sử dụng nút Paint đã có trong #fullscreenToggle thay vì tạo mới
    let launcher = document.getElementById('paintBtn') || document.getElementById('paintToolLauncher');
    
    // Chỉ tạo launcher mới nếu không tìm thấy nút có sẵn
    if (!launcher) {
      launcher = el('button', {
        class: 'paint-tool-launcher paint-tool-btn primary',
        type: 'button',
        id: 'paintToolLauncher',
        title: 'Paint',
        'aria-label': 'Paint'
      });
      launcher.textContent = '✏️';

      // Prefer docking next to the existing bottom-right buttons (🏆 leaderboard + 📽️ fullscreen)
      const dock = document.getElementById('fullscreenToggle');
      if (dock) {
        // Override fixed positioning when docked
        launcher.style.position = 'static';
        launcher.style.right = '';
        launcher.style.bottom = '';
        launcher.style.marginRight = '8px';
        // Match existing bottom-right icon buttons (transparent)
        launcher.classList.remove('primary');
        launcher.style.background = 'transparent';
        launcher.style.border = '0';
        launcher.style.padding = '0';
        launcher.style.cursor = 'pointer';
        launcher.style.fontWeight = '900';
        dock.insertBefore(launcher, dock.firstChild);
      } else {
        document.body.appendChild(launcher);
      }
    }

    const panel = el('div', { class: 'paint-tool-panel', id: 'paintToolPanel' });
    const card = el('div', { class: 'paint-tool-card' });

    const title = el('div', { class: 'paint-tool-row' });
    const titleText = el('div', { style: { fontWeight: '1000', fontSize: '14px' } });
    titleText.textContent = (role === 'teacher') ? '🛠️ Công cụ (GV)' : '🛠️ Công cụ (HS)';
    const titleActions = el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } });
    const btnMinPanel = el('button', {
      type: 'button',
      title: 'Thu nhỏ',
      'aria-label': 'Thu nhỏ',
      style: {
        background: 'transparent',
        border: '0',
        color: '#e5e7eb',
        cursor: 'pointer',
        fontWeight: '1000',
        fontSize: '14px',
        lineHeight: '1'
      }
    });
    btnMinPanel.textContent = '—';
    const btnClosePanel = el('button', {
      type: 'button',
      title: 'Đóng',
      'aria-label': 'Đóng',
      style: {
        background: 'transparent',
        border: '0',
        color: '#e5e7eb',
        cursor: 'pointer',
        fontWeight: '1000',
        fontSize: '14px',
        lineHeight: '1'
      }
    });
    btnClosePanel.textContent = '✖';
    titleActions.appendChild(btnMinPanel);
    titleActions.appendChild(btnClosePanel);
    title.appendChild(titleText);
    title.appendChild(titleActions);
    title.style.cursor = 'move';
    title.style.userSelect = 'none';

    const status = el('div', { class: 'paint-tool-status', id: 'paintToolStatus' });
    status.textContent = '';

    let isActive = false;
    let panelOpen = false;
    let panelMinimized = false;
    let color = (role === 'student') ? '#3b82f6' : DEFAULT_COLOR;
    let width = 4;
    let tool = 'pen'; // 'pen' | 'erase' | 'text' | 'select'
    let textValue = '';
    let textSize = 22;

    // Local objects (editable): store strokes + texts so we can select/move them.
    const localStrokesBySlide = new Map();
    const localTextsBySlide = new Map();

    function getLocalStrokes(sn) {
      const s = Number(sn);
      if (!Number.isFinite(s) || s <= 0) return [];
      const arr = localStrokesBySlide.get(s);
      if (Array.isArray(arr)) return arr;
      const next = [];
      localStrokesBySlide.set(s, next);
      return next;
    }

    function getLocalTexts(sn) {
      const s = Number(sn);
      if (!Number.isFinite(s) || s <= 0) return [];
      const arr = localTextsBySlide.get(s);
      if (Array.isArray(arr)) return arr;
      const next = [];
      localTextsBySlide.set(s, next);
      return next;
    }

    function clearLocalState(sn) {
      const s = Number(sn);
      if (!Number.isFinite(s) || s <= 0) return;
      localStrokesBySlide.delete(s);
      localTextsBySlide.delete(s);
    }

    function renderLocalForSlide(sn) {
      const slideNumber = Number(sn);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
      const canvasEl = (role === 'teacher') ? remoteCanvas : localCanvas;
      const ctx = (role === 'teacher') ? remoteCtx : localCtx;
      try { ctx.clearRect(0, 0, canvasEl.width, canvasEl.height); } catch (_) {}

      const strokes = getLocalStrokes(slideNumber);
      for (const st of strokes) {
        if (!st || !Array.isArray(st.points) || st.points.length < 2) continue;
        for (let i = 1; i < st.points.length; i++) {
          const a = st.points[i - 1];
          const b = st.points[i];
          if (!a || !b) continue;
          const seg = {
            slideNumber,
            from: { x: a.x, y: a.y },
            to: { x: b.x, y: b.y },
            width: st.width,
            color: st.color,
            mode: st.mode,
            strokeId: st.id
          };
          try { drawNormSegment(ctx, canvasEl, seg); } catch (_) {}
        }
      }

      const texts = getLocalTexts(slideNumber);
      for (const t of texts) {
        if (!t || !t.text) continue;
        try { drawNormText(ctx, canvasEl, t); } catch (_) {}
      }
    }

    let studentsEnabled = false;
    let studentsEnabledKnown = false;

    // --- Toolbox: gộp tất cả công cụ vào một lưới ---
    const toolbox = el('div', { class: 'paint-toolbox-grid' });

    const btnPen = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnPen.textContent = '✏️ Bút';
    const btnErase = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnErase.textContent = '🧹 Tẩy';
    const btnText = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnText.textContent = '🔤 Text';
    const btnSelect = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnSelect.textContent = '👆 Chọn';
    const btnRichText = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnRichText.textContent = '📝 Văn bản';
    const btnAttachFile = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnAttachFile.textContent = '📎 Tệp tin';
    const btnClear = el('button', { class: 'paint-tool-btn ghost', type: 'button', style: { color: '#f87171' } });
    btnClear.textContent = '🗑️ Xóa';
    const btnSend = el('button', { class: 'paint-tool-btn ghost', type: 'button' });
    btnSend.textContent = '📤 Gửi';

    // Thêm các nút vào toolbox theo quyền
    toolbox.appendChild(btnPen);
    toolbox.appendChild(btnErase);
    toolbox.appendChild(btnText);
    toolbox.appendChild(btnSelect);
    toolbox.appendChild(btnRichText);
    toolbox.appendChild(btnClear);
    // Gửi: chỉ HS
    if (role === 'student') {
      toolbox.appendChild(btnSend);
    }

    // --- Options row (nét, cỡ chữ, màu) ---
    const rowText = el('div', { class: 'paint-tool-row' });
    rowText.appendChild(el('div', { class: 'paint-tool-small' }));
    rowText.firstChild.textContent = 'Cỡ chữ:';
    const inpTextSize = el('input', {
      type: 'range',
      min: '12',
      max: '56',
      value: String(textSize),
      style: { width: '110px' }
    });
    rowText.appendChild(inpTextSize);

    const rowOptions = el('div', { class: 'paint-tool-row' });
    const lblWidth = el('div', { class: 'paint-tool-small' });
    lblWidth.textContent = 'Nét:';
    const inpWidth = el('input', {
      type: 'range',
      min: '1',
      max: '18',
      value: String(width),
      style: { width: '80px' }
    });
    const lblColor = el('div', { class: 'paint-tool-small' });
    lblColor.textContent = 'Màu:';
    const inpColor = el('input', { type: 'color', value: color, style: { width: '34px', height: '26px', border: '0', background: 'transparent', cursor: 'pointer' } });
    rowOptions.appendChild(lblWidth);
    rowOptions.appendChild(inpWidth);
    rowOptions.appendChild(lblColor);
    rowOptions.appendChild(inpColor);

    card.appendChild(title);
    card.appendChild(el('div', { style: { height: '6px' } }));
    card.appendChild(toolbox);
    card.appendChild(el('div', { style: { height: '6px' } }));
    card.appendChild(rowText);
    card.appendChild(rowOptions);
    card.appendChild(el('div', { style: { height: '6px' } }));
    card.appendChild(status);

    panel.appendChild(card);
    document.body.appendChild(panel);

    // --- Annotation layer ---
    const annotationLayer = el('div', { class: 'paint-annotation-layer' });
    document.body.appendChild(annotationLayer);
    const annotationsBySlide = new Map();

    function getAnnotations(sn) {
      const s = Number(sn);
      if (!Number.isFinite(s) || s <= 0) return [];
      let arr = annotationsBySlide.get(s);
      if (!arr) { arr = []; annotationsBySlide.set(s, arr); }
      return arr;
    }

    function repositionAnnotationLayer() {
      const r = getSlideHostRect();
      if (!r || r.width < 2 || r.height < 2) { annotationLayer.style.display = 'none'; return; }
      annotationLayer.style.display = '';
      annotationLayer.style.left = Math.round(r.left) + 'px';
      annotationLayer.style.top = Math.round(r.top) + 'px';
      annotationLayer.style.width = Math.round(r.width) + 'px';
      annotationLayer.style.height = Math.round(r.height) + 'px';
    }

    function renderAnnotationsForSlide(sn) {
      annotationLayer.innerHTML = '';
      repositionAnnotationLayer();
      const anns = getAnnotations(sn);
      const r = getSlideHostRect();
      if (!r || r.width < 2) return;
      for (const ann of anns) createAnnotationDom(ann, r);
    }

    function createAnnotationDom(ann, hostRect) {
      const isFile = ann.type === 'file';
      const div = el('div', { class: 'paint-annotation ' + (isFile ? 'paint-annotation-file' : 'paint-annotation-richtext') });
      div.style.left = (clamp(ann.x, 0, 1) * hostRect.width) + 'px';
      div.style.top = (clamp(ann.y, 0, 1) * hostRect.height) + 'px';
      if (isFile) {
        const icon = el('span'); icon.textContent = '📄';
        const link = el('a', { href: ann.fileUrl || '#', target: '_blank', rel: 'noopener noreferrer' });
        link.textContent = ann.fileName || 'Tệp đính kèm';
        link.addEventListener('click', (e) => e.stopPropagation());
        div.appendChild(icon); div.appendChild(link);
      } else {
        div.innerHTML = ann.html || '';
      }
      let adrag = false, asx = 0, asy = 0, aol = 0, aot = 0;
      div.addEventListener('pointerdown', (e) => {
        if (e.target.tagName === 'A') return;
        adrag = true; asx = e.clientX; asy = e.clientY;
        aol = parseFloat(div.style.left) || 0; aot = parseFloat(div.style.top) || 0;
        try { div.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault(); e.stopPropagation();
      });
      div.addEventListener('pointermove', (e) => {
        if (!adrag) return;
        div.style.left = (aol + e.clientX - asx) + 'px';
        div.style.top = (aot + e.clientY - asy) + 'px';
      });
      const endADrag = (e) => {
        if (!adrag) return; adrag = false;
        const r2 = getSlideHostRect();
        if (r2 && r2.width > 1 && r2.height > 1) {
          ann.x = clamp(parseFloat(div.style.left) / r2.width, 0, 1);
          ann.y = clamp(parseFloat(div.style.top) / r2.height, 0, 1);
          if (role === 'teacher') {
            try { window.socket.emit('paintAnnotationMove', { slideNumber: ann.slideNumber, id: ann.id, x: ann.x, y: ann.y }); } catch (_) {}
          }
        }
        try { div.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      div.addEventListener('pointerup', endADrag);
      div.addEventListener('pointercancel', endADrag);
      annotationLayer.appendChild(div);
    }

    function openRichTextModal(opts) {
      const { onSubmit, initialHtml, docId: existingDocId } = opts || {};

      function getLessonAssetPath() {
        let lessonPath = '';
        try { lessonPath = String(localStorage.getItem('currentLesson') || '').trim(); } catch (_) {}
        if (!lessonPath) lessonPath = (window.PaintToolConfig && window.PaintToolConfig.lessonPath) || '';
        return String(lessonPath || '').trim();
      }

      async function uploadAssetFile(file) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('path', getLessonAssetPath());
        fd.append('oldUrl', '');
        const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: fd });
        const data = await resp.json();
        if (!data || !data.success || !data.url) {
          throw new Error((data && (data.error || data.message)) || 'Upload thất bại');
        }
        return String(data.url || '');
      }

      function ensureEditorSelection() {
        contentEl.focus();
        const sel = window.getSelection ? window.getSelection() : null;
        if (!sel) return;
        if (sel.rangeCount > 0) {
          const cur = sel.getRangeAt(0);
          if (contentEl.contains(cur.commonAncestorContainer)) return;
        }
        const range = document.createRange();
        range.selectNodeContents(contentEl);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }

      function insertHtmlIntoEditor(html) {
        const markup = String(html || '').trim();
        if (!markup) return;

        ensureEditorSelection();

        let inserted = false;
        try {
          inserted = !!document.execCommand('insertHTML', false, markup);
        } catch (_) {}

        if (!inserted) {
          const sel = window.getSelection ? window.getSelection() : null;
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            const hostOk = contentEl.contains(range.commonAncestorContainer);
            if (hostOk) {
              range.deleteContents();
              const tmp = document.createElement('div');
              tmp.innerHTML = markup;
              const frag = document.createDocumentFragment();
              let lastNode = null;
              while (tmp.firstChild) {
                lastNode = frag.appendChild(tmp.firstChild);
              }
              range.insertNode(frag);
              if (lastNode) {
                range.setStartAfter(lastNode);
                range.collapse(true);
                sel.removeAllRanges();
                sel.addRange(range);
              }
              inserted = true;
            }
          }
        }

        if (!inserted) {
          contentEl.insertAdjacentHTML('beforeend', markup);
        }

        try {
          contentEl.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (_) {}
        contentEl.focus();
      }

      async function buildSlideSnapshotData() {
        const slideEl = getSlideHostElement({ fallbackToBody: false }) || getSlideHostElement({ fallbackToBody: true });
        if (!slideEl) throw new Error('Không tìm thấy vùng hiển thị để chụp');

        let dataUrl = '';
        try {
          dataUrl = await buildCompositeSubmissionPngDataUrl({ slideEl, remoteCanvas, localCanvas });
        } catch (_) {
          const rect = slideEl.getBoundingClientRect ? slideEl.getBoundingClientRect() : null;
          const width = Math.max(1, Math.round(rect?.width || slideEl.clientWidth || 1));
          const height = Math.max(1, Math.round(rect?.height || slideEl.clientHeight || 1));
          dataUrl = await renderElementToPngDataUrlBestEffort(slideEl, width, height);
        }

        const rect = slideEl.getBoundingClientRect ? slideEl.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
        return { dataUrl, rect, slideEl };
      }

      async function buildSlideSnapshotPngFile() {
        const snapshot = await buildSlideSnapshotData();
        const response = await fetch(snapshot.dataUrl);
        const blob = await response.blob();
        return new File([blob], `slide-snapshot-${Date.now()}.png`, { type: 'image/png' });
      }

      async function captureNativeDesktopPngFile(mode) {
        const normalizedMode = String(mode || '').trim().toLowerCase();
        const resp = await fetch(`/api/native-screen-capture?mode=${encodeURIComponent(normalizedMode)}`, { method: 'POST' });
        if (resp.status === 404) {
          throw new Error('Server chưa khởi động lại để bật chụp màn hình Windows');
        }
        const data = await resp.json().catch(() => null);
        if (!data || !data.success || !data.dataUrl) {
          throw new Error((data && data.message) || 'Không chụp được màn hình bằng công cụ Windows');
        }
        const blobResp = await fetch(String(data.dataUrl));
        const blob = await blobResp.blob();
        return new File([blob], `${normalizedMode}-${Date.now()}.png`, { type: blob.type || 'image/png' });
      }

      function getDisplayMediaFn() {
        return (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function')
          ? navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices)
          : (typeof navigator.getDisplayMedia === 'function' ? navigator.getDisplayMedia.bind(navigator) : null);
      }

      function chooseCropRectOnSlide(slideRect, popupEl) {
        return new Promise((resolve) => {
          const rect = slideRect || { left: 0, top: 0, width: 0, height: 0 };
          if (!(Number(rect.width) > 1 && Number(rect.height) > 1)) {
            resolve(null);
            return;
          }

          if (popupEl) popupEl.style.visibility = 'hidden';

          const overlay = el('div', {
            style: {
              position: 'fixed',
              inset: '0',
              zIndex: '10120',
              cursor: 'crosshair',
              background: 'rgba(15,23,42,0.08)'
            }
          });
          const hint = el('div', {
            style: {
              position: 'fixed',
              left: `${Math.max(12, Math.round(rect.left))}px`,
              top: `${Math.max(12, Math.round(rect.top) - 46)}px`,
              zIndex: '10121',
              padding: '8px 12px',
              borderRadius: '10px',
              background: 'rgba(15,23,42,0.92)',
              color: '#e5e7eb',
              fontSize: '12px',
              fontWeight: '800',
              boxShadow: '0 8px 24px rgba(0,0,0,0.28)'
            }
          });
          hint.textContent = 'Kéo chuột để chọn vùng cần chụp. Nhấn Esc để huỷ.';

          const bounds = el('div', {
            style: {
              position: 'fixed',
              left: `${Math.round(rect.left)}px`,
              top: `${Math.round(rect.top)}px`,
              width: `${Math.round(rect.width)}px`,
              height: `${Math.round(rect.height)}px`,
              border: '2px solid rgba(59,130,246,0.7)',
              boxSizing: 'border-box',
              pointerEvents: 'none',
              zIndex: '10121'
            }
          });

          const selection = el('div', {
            style: {
              position: 'fixed',
              display: 'none',
              border: '2px dashed #f8fafc',
              background: 'rgba(59,130,246,0.22)',
              boxSizing: 'border-box',
              pointerEvents: 'none',
              zIndex: '10122'
            }
          });

          const cancelBtn = el('button', {
            type: 'button',
            style: {
              position: 'fixed',
              right: '16px',
              top: '16px',
              zIndex: '10123',
              border: '0',
              borderRadius: '999px',
              padding: '10px 14px',
              background: 'rgba(15,23,42,0.92)',
              color: '#e5e7eb',
              fontWeight: '900',
              cursor: 'pointer'
            }
          });
          cancelBtn.textContent = 'Huỷ';

          let dragging = false;
          let startX = 0;
          let startY = 0;

          const clampPoint = (clientX, clientY) => ({
            x: clamp(clientX, rect.left, rect.left + rect.width),
            y: clamp(clientY, rect.top, rect.top + rect.height)
          });

          const paintSelection = (x1, y1, x2, y2) => {
            const left = Math.min(x1, x2);
            const top = Math.min(y1, y2);
            const width = Math.abs(x2 - x1);
            const height = Math.abs(y2 - y1);
            selection.style.display = 'block';
            selection.style.left = `${Math.round(left)}px`;
            selection.style.top = `${Math.round(top)}px`;
            selection.style.width = `${Math.round(width)}px`;
            selection.style.height = `${Math.round(height)}px`;
          };

          const cleanup = (result) => {
            document.removeEventListener('keydown', onKeyDown, true);
            try { overlay.remove(); } catch (_) {}
            try { hint.remove(); } catch (_) {}
            try { bounds.remove(); } catch (_) {}
            try { selection.remove(); } catch (_) {}
            try { cancelBtn.remove(); } catch (_) {}
            if (popupEl) popupEl.style.visibility = '';
            resolve(result);
          };

          const onKeyDown = (ev) => {
            if (ev.key === 'Escape') {
              ev.preventDefault();
              cleanup(null);
            }
          };

          overlay.addEventListener('pointerdown', (ev) => {
            const p = clampPoint(ev.clientX, ev.clientY);
            if (p.x <= rect.left || p.x >= rect.left + rect.width || p.y <= rect.top || p.y >= rect.top + rect.height) return;
            dragging = true;
            startX = p.x;
            startY = p.y;
            paintSelection(startX, startY, startX, startY);
            try { overlay.setPointerCapture(ev.pointerId); } catch (_) {}
            ev.preventDefault();
          });

          overlay.addEventListener('pointermove', (ev) => {
            if (!dragging) return;
            const p = clampPoint(ev.clientX, ev.clientY);
            paintSelection(startX, startY, p.x, p.y);
            ev.preventDefault();
          });

          overlay.addEventListener('pointerup', (ev) => {
            if (!dragging) return;
            dragging = false;
            const p = clampPoint(ev.clientX, ev.clientY);
            const left = Math.min(startX, p.x);
            const top = Math.min(startY, p.y);
            const width = Math.abs(p.x - startX);
            const height = Math.abs(p.y - startY);
            if (width < 12 || height < 12) {
              selection.style.display = 'none';
              return;
            }
            cleanup({ left, top, width, height });
          });

          cancelBtn.addEventListener('click', () => cleanup(null));
          overlay.addEventListener('contextmenu', (ev) => ev.preventDefault());
          document.addEventListener('keydown', onKeyDown, true);

          document.body.appendChild(overlay);
          document.body.appendChild(bounds);
          document.body.appendChild(selection);
          document.body.appendChild(hint);
          document.body.appendChild(cancelBtn);
        });
      }

      async function captureSlideRegionPngFile(popupEl) {
        const snapshot = await buildSlideSnapshotData();
        const cropRect = await chooseCropRectOnSlide(snapshot.rect, popupEl);
        if (!cropRect) throw new Error('Đã huỷ chọn vùng chụp');

        const img = await loadImage(snapshot.dataUrl);
        const scaleX = (img.naturalWidth || img.width || 1) / Math.max(1, Number(snapshot.rect.width) || 1);
        const scaleY = (img.naturalHeight || img.height || 1) / Math.max(1, Number(snapshot.rect.height) || 1);
        const sx = Math.max(0, Math.round((cropRect.left - snapshot.rect.left) * scaleX));
        const sy = Math.max(0, Math.round((cropRect.top - snapshot.rect.top) * scaleY));
        const sw = Math.max(1, Math.round(cropRect.width * scaleX));
        const sh = Math.max(1, Math.round(cropRect.height * scaleY));

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

        const blob = await new Promise((resolve, reject) => {
          canvas.toBlob((result) => {
            if (result) resolve(result);
            else reject(new Error('Không tạo được ảnh vùng chụp'));
          }, 'image/png');
        });

        return new File([blob], `region-capture-${Date.now()}.png`, { type: 'image/png' });
      }

      async function captureSystemScreenPngFile() {
        const getDisplayMedia = getDisplayMediaFn();

        if (!getDisplayMedia) {
          throw new Error('Trình duyệt hiện tại không hỗ trợ chọn tab/cửa sổ để chụp');
        }
        if (window.isSecureContext === false && !/^(localhost|127\.0\.0\.1)$/i.test(String(window.location.hostname || ''))) {
          throw new Error('Chọn tab/cửa sổ cần HTTPS hoặc mở từ localhost');
        }

        let stream = null;
        try {
          stream = await getDisplayMedia({
            video: {
              cursor: 'always',
              displaySurface: 'browser'
            },
            audio: false
          });
        } catch (_) {
          stream = await getDisplayMedia({ video: true, audio: false });
        }

        const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
        if (!track) {
          try { (stream.getTracks() || []).forEach((item) => item.stop()); } catch (_) {}
          throw new Error('Không lấy được nguồn màn hình');
        }

        const video = document.createElement('video');
        video.style.position = 'fixed';
        video.style.left = '-99999px';
        video.style.top = '-99999px';
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        document.body.appendChild(video);

        try {
          const waitForVideoReady = async () => {
            await new Promise((resolve, reject) => {
              const done = () => {
                video.onloadedmetadata = null;
                video.oncanplay = null;
                clearTimeout(timer);
                resolve();
              };
              const fail = () => {
                video.onloadedmetadata = null;
                video.oncanplay = null;
                clearTimeout(timer);
                reject(new Error('Không khởi tạo được khung hình chụp'));
              };
              const timer = setTimeout(fail, 4000);
              if (video.readyState >= 2) {
                done();
                return;
              }
              video.onloadedmetadata = done;
              video.oncanplay = done;
            });
            try { await video.play(); } catch (_) {}
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          };

          await waitForVideoReady();

          let width = Math.max(1, Number(video.videoWidth) || 1);
          let height = Math.max(1, Number(video.videoHeight) || 1);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');

          let frameDrawn = false;
          try {
            if (window.ImageCapture && typeof window.ImageCapture === 'function') {
              const bitmap = await new ImageCapture(track).grabFrame();
              width = Math.max(1, Number(bitmap.width) || width);
              height = Math.max(1, Number(bitmap.height) || height);
              canvas.width = width;
              canvas.height = height;
              ctx.drawImage(bitmap, 0, 0, width, height);
              frameDrawn = true;
            }
          } catch (_) {}

          if (!frameDrawn) {
            ctx.drawImage(video, 0, 0, width, height);
          }

          const blob = await new Promise((resolve, reject) => {
            canvas.toBlob((result) => {
              if (result) resolve(result);
              else reject(new Error('Không tạo được ảnh chụp'));
            }, 'image/png');
          });

          return new File([blob], `screenshot-${Date.now()}.png`, { type: 'image/png' });
        } finally {
          try { video.pause(); } catch (_) {}
          try { video.srcObject = null; } catch (_) {}
          try { video.remove(); } catch (_) {}
          try { (stream.getTracks() || []).forEach((track) => track.stop()); } catch (_) {}
        }
      }

      const popup = el('div', { class: 'paint-richtext-modal' });
      popup.style.left = '50%'; popup.style.top = '50%';
      popup.style.transform = 'translate(-50%, -50%)';
      popup.style.width = 'min(92vw, 540px)'; popup.style.height = 'min(80vh, 480px)';

      const editorBox = el('div', { class: 'paint-richtext-editor' });
      const modalStatus = el('div', {
        style: {
          display: 'none',
          fontSize: '12px',
          fontWeight: '800',
          minHeight: '16px',
          color: '#bfdbfe'
        }
      });

      const setModalMessage = (message, isError) => {
        modalStatus.textContent = String(message || '').trim();
        modalStatus.style.display = message ? 'block' : 'block';
        modalStatus.style.visibility = message ? 'visible' : 'hidden';
        modalStatus.style.color = isError ? '#fecaca' : '#bfdbfe';
      };

      // Title bar (draggable)
      const titleBar = el('div', { class: 'paint-richtext-titlebar' });
      const mTitle = el('div', { style: { fontWeight: '900', fontSize: '14px' } });
      mTitle.textContent = '📝 Soạn thảo văn bản';
      const titleBtns = el('div', { style: { display: 'flex', gap: '6px' } });
      const btnMin = el('button', { type: 'button', style: { background: 'transparent', border: '0', color: '#e5e7eb', cursor: 'pointer', fontWeight: '900', fontSize: '16px' } });
      btnMin.textContent = '—';
      const btnMax = el('button', { type: 'button', style: { background: 'transparent', border: '0', color: '#e5e7eb', cursor: 'pointer', fontWeight: '900', fontSize: '16px' } });
      btnMax.textContent = '⛶';
      const btnClose = el('button', { type: 'button', style: { background: 'transparent', border: '0', color: '#e5e7eb', cursor: 'pointer', fontWeight: '900', fontSize: '16px' } });
      btnClose.textContent = '✖';
      titleBtns.appendChild(btnMin); titleBtns.appendChild(btnMax); titleBtns.appendChild(btnClose);
      titleBar.appendChild(mTitle); titleBar.appendChild(titleBtns);

      // Toolbar
      const toolbar = el('div', { class: 'paint-richtext-toolbar' });
      [{ l: 'B', c: 'bold', s: 'font-weight:900' }, { l: 'I', c: 'italic', s: 'font-style:italic' }, { l: 'U', c: 'underline', s: 'text-decoration:underline' }, { l: 'S', c: 'strikethrough', s: 'text-decoration:line-through' }].forEach((fb) => {
        const b = el('button', { type: 'button' });
        b.innerHTML = '<span style="' + fb.s + '">' + fb.l + '</span>';
        b.addEventListener('click', (ev) => { ev.preventDefault(); document.execCommand(fb.c, false, null); contentEl.focus(); });
        toolbar.appendChild(b);
      });
      // Font size
      const sizeSelect = el('select', { style: { background: 'rgba(148,163,184,0.2)', color: '#e5e7eb', border: '0', borderRadius: '6px', padding: '3px', fontSize: '12px' } });
      [12, 14, 16, 18, 20, 24, 28, 32].forEach((s) => {
        const o = el('option', { value: String(s) }); o.textContent = s + 'px';
        if (s === 16) o.selected = true;
        sizeSelect.appendChild(o);
      });
      sizeSelect.addEventListener('change', () => {
        document.execCommand('fontSize', false, '7');
        contentEl.querySelectorAll('font[size="7"]').forEach((fe) => { fe.removeAttribute('size'); fe.style.fontSize = sizeSelect.value + 'px'; });
        contentEl.focus();
      });
      toolbar.appendChild(sizeSelect);
      // Color
      const mColor = el('input', { type: 'color', value: '#000000', style: { width: '26px', height: '26px', border: '0', background: 'transparent', cursor: 'pointer', borderRadius: '6px' } });
      mColor.addEventListener('input', () => { document.execCommand('foreColor', false, mColor.value); contentEl.focus(); });
      toolbar.appendChild(mColor);
      // Insert image button
      const btnImg = el('button', { type: 'button', title: 'Chèn ảnh' });
      btnImg.textContent = '🖼️';
      const imgInput = el('input', { type: 'file', style: { display: 'none' } });
      imgInput.setAttribute('accept', 'image/*');
      btnImg.addEventListener('click', (ev) => { ev.preventDefault(); imgInput.click(); });
      imgInput.addEventListener('change', async () => {
        const f = imgInput.files && imgInput.files[0];
        if (!f) return;
        setModalMessage('Đang chèn ảnh...', false);
        try {
          const url = await uploadAssetFile(f);
          insertHtmlIntoEditor(`<img src="${url}" alt="${String(f.name || 'image').replace(/"/g, '&quot;')}" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
          setModalMessage('', false);
        } catch (_) {
          // Fallback: base64
          const reader = new FileReader();
          reader.onload = () => {
            insertHtmlIntoEditor(`<img src="${String(reader.result || '')}" alt="${String(f.name || 'image').replace(/"/g, '&quot;')}" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
            setModalMessage('', false);
          };
          reader.readAsDataURL(f);
        }
        imgInput.value = '';
      });
      toolbar.appendChild(btnImg);

      const btnAttach = el('button', { type: 'button', title: 'Đính kèm tệp' });
      btnAttach.textContent = '📎';
      const attachInput = el('input', { type: 'file', style: { display: 'none' } });
      btnAttach.addEventListener('click', (ev) => { ev.preventDefault(); attachInput.click(); });
      attachInput.addEventListener('change', async () => {
        const f = attachInput.files && attachInput.files[0];
        if (!f) return;
        setModalMessage('Đang tải tệp đính kèm...', false);
        try {
          const url = await uploadAssetFile(f);
          insertHtmlIntoEditor(`<a href="${url}" target="_blank" rel="noopener noreferrer">📎 ${String(f.name || 'Tệp đính kèm').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</a>&nbsp;`);
          setModalMessage('', false);
        } catch (e) {
          setModalMessage('❌ ' + (e && e.message ? e.message : 'Lỗi tải tệp'), true);
        }
        attachInput.value = '';
      });
      toolbar.appendChild(btnAttach);

      const btnCapture = el('button', { type: 'button', title: 'Chọn tab, cửa sổ hoặc màn hình để chụp' });
      btnCapture.textContent = '📸';
      btnCapture.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const oldLabel = btnCapture.textContent;
        btnCapture.disabled = true;
        btnCapture.textContent = '⏳';
        setModalMessage('Đang mở hộp chọn tab/cửa sổ/màn hình...', false);
        try {
          const screenFile = await captureSystemScreenPngFile();
          let url = '';
          try {
            url = await uploadAssetFile(screenFile);
          } catch (_) {}
          if (url) {
            insertHtmlIntoEditor(`<img src="${url}" alt="Ảnh chụp màn hình" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
            setModalMessage('', false);
          } else {
            const reader = new FileReader();
            reader.onload = () => {
              insertHtmlIntoEditor(`<img src="${String(reader.result || '')}" alt="Ảnh chụp màn hình" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
              setModalMessage('', false);
            };
            reader.readAsDataURL(screenFile);
          }
        } catch (e) {
          setModalMessage('❌ ' + (e && e.message ? e.message : 'Không chụp được màn hình'), true);
        } finally {
          btnCapture.disabled = false;
          btnCapture.textContent = oldLabel;
        }
      });
      toolbar.appendChild(btnCapture);

      const btnCaptureRegion = el('button', { type: 'button', title: 'Chọn vùng chụp trên màn hình' });
      btnCaptureRegion.textContent = '✂️';
      btnCaptureRegion.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const oldLabel = btnCaptureRegion.textContent;
        btnCaptureRegion.disabled = true;
        btnCaptureRegion.textContent = '⏳';
        setModalMessage('Đang mở công cụ Windows để chọn vùng chụp. Nếu chưa thấy, thu nhỏ trình duyệt hoặc xem trên taskbar.', false);
        try {
          let screenFile = null;
          try {
            screenFile = await captureNativeDesktopPngFile('region');
          } catch (_) {
            screenFile = await captureSlideRegionPngFile(popup);
          }
          let url = '';
          try {
            url = await uploadAssetFile(screenFile);
          } catch (_) {}
          if (url) {
            insertHtmlIntoEditor(`<img src="${url}" alt="Ảnh vùng chụp" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
            setModalMessage('', false);
          } else {
            const reader = new FileReader();
            reader.onload = () => {
              insertHtmlIntoEditor(`<img src="${String(reader.result || '')}" alt="Ảnh vùng chụp" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
              setModalMessage('', false);
            };
            reader.readAsDataURL(screenFile);
          }
        } catch (e) {
          setModalMessage('❌ ' + (e && e.message ? e.message : 'Không chụp được vùng chọn'), true);
        } finally {
          btnCaptureRegion.disabled = false;
          btnCaptureRegion.textContent = oldLabel;
        }
      });
      toolbar.appendChild(btnCaptureRegion);

      const btnCaptureWindow = el('button', { type: 'button', title: 'Chọn một ứng dụng/cửa sổ đang mở để chụp' });
      btnCaptureWindow.textContent = '🪟';
      btnCaptureWindow.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const oldLabel = btnCaptureWindow.textContent;
        btnCaptureWindow.disabled = true;
        btnCaptureWindow.textContent = '⏳';
        setModalMessage('Đang mở danh sách cửa sổ Windows. Nếu chưa thấy, thu nhỏ trình duyệt hoặc xem trên taskbar.', false);
        try {
          const screenFile = await captureNativeDesktopPngFile('window');
          let url = '';
          try {
            url = await uploadAssetFile(screenFile);
          } catch (_) {}
          if (url) {
            insertHtmlIntoEditor(`<img src="${url}" alt="Ảnh cửa sổ ứng dụng" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
            setModalMessage('', false);
          } else {
            const reader = new FileReader();
            reader.onload = () => {
              insertHtmlIntoEditor(`<img src="${String(reader.result || '')}" alt="Ảnh cửa sổ ứng dụng" style="max-width:100%;height:auto;border-radius:6px;margin:4px 0;">`);
              setModalMessage('', false);
            };
            reader.readAsDataURL(screenFile);
          }
        } catch (e) {
          setModalMessage('❌ ' + (e && e.message ? e.message : 'Không chụp được cửa sổ ứng dụng'), true);
        } finally {
          btnCaptureWindow.disabled = false;
          btnCaptureWindow.textContent = oldLabel;
        }
      });
      toolbar.appendChild(btnCaptureWindow);

      // Content area
      const contentEl = el('div', { class: 'paint-richtext-content', contenteditable: 'true' });
      if (initialHtml) contentEl.innerHTML = initialHtml;
      const syncEditorSelection = () => {
        try { ensureEditorSelection(); } catch (_) {}
      };
      contentEl.addEventListener('mouseup', syncEditorSelection);
      contentEl.addEventListener('keyup', syncEditorSelection);
      contentEl.addEventListener('focus', syncEditorSelection);

      // Handle paste images
      contentEl.addEventListener('paste', (e) => {
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (const item of items) {
          if (item.type && item.type.startsWith('image/')) {
            e.preventDefault();
            const blob = item.getAsFile();
            if (!blob) return;
            const reader = new FileReader();
            reader.onload = () => { document.execCommand('insertImage', false, reader.result); };
            reader.readAsDataURL(blob);
            return;
          }
        }
      });

      // Actions
      const actionsRow = el('div', { class: 'paint-richtext-actions' });
      const mCancel = el('button', { class: 'paint-tool-btn ghost', type: 'button', style: { padding: '6px 16px', fontSize: '13px' } });
      mCancel.textContent = 'Đóng';
      actionsRow.appendChild(mCancel);
      if (opts && opts.autoSaveKey) {
        const mSave = el('button', { class: 'paint-tool-btn primary', type: 'button', style: { padding: '6px 16px', fontSize: '13px' } });
        mSave.textContent = '💾 Lưu';
        mSave.addEventListener('click', () => { closePopup(); });
        actionsRow.appendChild(mSave);
      } else if (onSubmit) {
        const mSubmit = el('button', { class: 'paint-tool-btn primary', type: 'button', style: { padding: '6px 16px', fontSize: '13px' } });
        mSubmit.textContent = '📤 Gửi bài';
        mSubmit.addEventListener('click', async () => {
          const html = contentEl.innerHTML.trim();
          if (!html || html === '<br>') { return; }
          mSubmit.disabled = true; mSubmit.textContent = '⏳ Đang gửi…';
          try {
            await onSubmit(html, existingDocId);
            closePopup();
          } catch (e) {
            mSubmit.disabled = false; mSubmit.textContent = '📤 Gửi bài';
            setModalMessage('❌ ' + (e && e.message || 'Lỗi gửi'), true);
          }
        });
        actionsRow.appendChild(mSubmit);
      } else {
        const mInsert = el('button', { class: 'paint-tool-btn primary', type: 'button', style: { padding: '6px 16px', fontSize: '13px' } });
        mInsert.textContent = 'Chèn vào slide';
        mInsert.addEventListener('click', () => {
          const html = contentEl.innerHTML.trim();
          if (!html || html === '<br>') { closePopup(); return; }
          closePopup();
          if (opts && opts.onInsert) opts.onInsert(html);
        });
        actionsRow.appendChild(mInsert);
      }

      editorBox.appendChild(titleBar);
      editorBox.appendChild(toolbar);
      editorBox.appendChild(modalStatus);
      editorBox.appendChild(contentEl);
      editorBox.appendChild(actionsRow);
      popup.appendChild(editorBox);
      document.body.appendChild(popup);
      contentEl.focus();

      let _beforeClose = null;
      const closePopup = () => {
        if (_beforeClose) try { _beforeClose(); } catch (_) {}
        try { popup.remove(); } catch (_) {}
      };
      btnClose.addEventListener('click', closePopup);
      mCancel.addEventListener('click', closePopup);

      // Auto-save mode (HS)
      if (opts && opts.autoSaveKey) {
        const saveKey = opts.autoSaveKey;
        const doSave = () => {
          const h = contentEl.innerHTML;
          try { localStorage.setItem(saveKey, h); } catch (_) {}
          if (opts.onSave) opts.onSave(h);
        };
        _beforeClose = doSave;
        let _ast;
        contentEl.addEventListener('input', () => { clearTimeout(_ast); _ast = setTimeout(doSave, 1000); });
      }

      // Minimize
      let minimized = false;
      btnMin.addEventListener('click', () => {
        minimized = !minimized;
        contentEl.style.display = minimized ? 'none' : '';
        toolbar.style.display = minimized ? 'none' : '';
        actionsRow.style.display = minimized ? 'none' : '';
        if (minimized) { popup.style.height = 'auto'; popup.style.minHeight = '40px'; }
        else { popup.style.minHeight = '280px'; popup.style.height = 'min(80vh, 480px)'; }
      });

      // Maximize toggle
      let maximized = false;
      let prevStyle = {};
      btnMax.addEventListener('click', () => {
        maximized = !maximized;
        if (maximized) {
          prevStyle = { left: popup.style.left, top: popup.style.top, width: popup.style.width, height: popup.style.height, transform: popup.style.transform };
          popup.style.left = '2vw'; popup.style.top = '2vh'; popup.style.width = '96vw'; popup.style.height = '96vh'; popup.style.transform = 'none';
        } else {
          Object.assign(popup.style, prevStyle);
        }
      });

      // Drag title bar
      let pdrag = false, pox = 0, poy = 0;
      titleBar.addEventListener('pointerdown', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        pdrag = true; const r = popup.getBoundingClientRect();
        pox = e.clientX - r.left; poy = e.clientY - r.top;
        popup.style.transform = 'none';
        popup.style.left = r.left + 'px'; popup.style.top = r.top + 'px';
        try { titleBar.setPointerCapture(e.pointerId); } catch (_) {}
      });
      titleBar.addEventListener('pointermove', (e) => {
        if (!pdrag) return;
        popup.style.left = (e.clientX - pox) + 'px'; popup.style.top = (e.clientY - poy) + 'px';
      });
      const endPDrag = (e) => { pdrag = false; try { titleBar.releasePointerCapture(e.pointerId); } catch (_) {} };
      titleBar.addEventListener('pointerup', endPDrag);
      titleBar.addEventListener('pointercancel', endPDrag);
    }

    // Trạng thái doc đã gửi (cho HS sửa lại)
    const docStateBySlide = new Map();
    // HS: file đính kèm theo slide
    const studentFilesBySlide = new Map();

    const fileInput = el('input', { type: 'file', style: { display: 'none' } });
    fileInput.setAttribute('accept', 'image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar');
    document.body.appendChild(fileInput);

    // Drag panel while open; when closed, snap back to default anchored position.
    let panelDragging = false;
    let panelDragOffsetX = 0;
    let panelDragOffsetY = 0;

    function resetPanelPosition() {
      panel.style.left = '';
      panel.style.top = '';
      panel.style.right = '';
      panel.style.bottom = '';
      // fall back to CSS defaults
    }

    function beginDragPanel(evt) {
      if (!panelOpen) return;
      if (!evt || (evt.button != null && evt.button !== 0)) return;
      const r = panel.getBoundingClientRect();
      panelDragging = true;
      panelDragOffsetX = Number(evt.clientX) - r.left;
      panelDragOffsetY = Number(evt.clientY) - r.top;
      panel.style.right = '';
      panel.style.bottom = '';
      panel.style.left = `${Math.round(r.left)}px`;
      panel.style.top = `${Math.round(r.top)}px`;
      try { title.setPointerCapture(evt.pointerId); } catch (_) {}
    }

    function moveDragPanel(evt) {
      if (!panelDragging) return;
      const x = Math.round(Number(evt.clientX) - panelDragOffsetX);
      const y = Math.round(Number(evt.clientY) - panelDragOffsetY);
      panel.style.left = `${x}px`;
      panel.style.top = `${y}px`;
    }

    function endDragPanel(evt) {
      panelDragging = false;
      try { title.releasePointerCapture(evt.pointerId); } catch (_) {}
    }

    title.addEventListener('pointerdown', beginDragPanel);
    title.addEventListener('pointermove', moveDragPanel);
    title.addEventListener('pointerup', endDragPanel);
    title.addEventListener('pointercancel', endDragPanel);

    const btnStudents = el('button', { class: 'paint-tool-btn ghost', type: 'button', style: { gridColumn: '1 / -1' } });
    btnStudents.textContent = '🔓 Mở công cụ HS';
    if (role === 'teacher') {
      toolbox.appendChild(btnStudents);
    }

    function renderToolUi() {
      const toolBtns = [
        { btn: btnPen, key: 'pen', icon: '✏️', label: 'Bút' },
        { btn: btnErase, key: 'erase', icon: '🧹', label: 'Tẩy' },
        { btn: btnText, key: 'text', icon: '🔤', label: 'Text' },
        { btn: btnSelect, key: 'select', icon: '👆', label: 'Chọn' }
      ];
      for (const t of toolBtns) {
        const active = (tool === t.key);
        t.btn.textContent = t.icon + ' ' + t.label;
        t.btn.classList.toggle('active-tool', active);
      }
      rowText.style.display = (tool === 'text') ? 'flex' : 'none';
      rowOptions.style.display = (tool === 'pen' || tool === 'erase') ? 'flex' : 'none';
      // Ẩn color picker khi dùng tẩy, đổi label phù hợp
      lblColor.style.display = (tool === 'erase') ? 'none' : '';
      inpColor.style.display = (tool === 'erase') ? 'none' : '';
      lblWidth.textContent = (tool === 'erase') ? 'Cỡ tẩy:' : 'Nét:';
      inpWidth.max = (tool === 'erase') ? '48' : '18';

      // HS: nếu chưa được mở công cụ → mờ các nút vẽ
      if (role === 'student') {
        const canDraw = !!studentsEnabled;
        [btnPen, btnErase, btnText, btnSelect, btnClear, btnSend, btnRichText, btnAttachFile].forEach((b) => {
          b.classList.toggle('tool-disabled', !canDraw);
          b.disabled = !canDraw;
        });
      }
    }

    function renderCursor() {
      const activeCanvas = (role === 'teacher') ? remoteCanvas : localCanvas;
      const inactiveCanvas = (role === 'teacher') ? localCanvas : remoteCanvas;

      inactiveCanvas.style.cursor = 'default';

      if (!isActive) {
        activeCanvas.style.cursor = 'default';
        eraserCursor.style.display = 'none';
        return;
      }

      if (tool === 'text') {
        activeCanvas.style.cursor = 'text';
        eraserCursor.style.display = 'none';
        return;
      }
      if (tool === 'select') {
        activeCanvas.style.cursor = 'grab';
        eraserCursor.style.display = 'none';
        return;
      }
      if (tool === 'erase') {
        activeCanvas.style.cursor = 'none';
        eraserCursor.style.display = 'block';
        return;
      }
      activeCanvas.style.cursor = 'crosshair';
      eraserCursor.style.display = 'none';
    }

    function applyPanelVisibility() {
      launcher.style.display = '';
      panel.style.display = panelOpen ? 'flex' : 'none';
      if (!panelOpen && !panelMinimized) resetPanelPosition();
      if (role === 'student') {
        remoteCanvas.style.display = '';
        localCanvas.style.display = '';
      }
      renderToolUi();
    }

    launcher.addEventListener('click', () => {
      panelMinimized = false;
      panelOpen = !panelOpen;
      
      // Đặt vị trí panel ngay trên nút launcher khi mở
      if (panelOpen) {
        const launcherRect = launcher.getBoundingClientRect();
        const panelWidth = 260;
        const panelHeight = 400;
        let left = launcherRect.right - panelWidth;
        let top = launcherRect.top - panelHeight - 10;
        if (left < 10) left = 10;
        if (top < 10) top = 10;
        panel.style.right = '';
        panel.style.bottom = '';
        panel.style.left = `${Math.round(left)}px`;
        panel.style.top = `${Math.round(top)}px`;
      }
               
      applyPanelVisibility();
      setActive(panelOpen);
    });

    // Prevent header action buttons from starting a drag.
    [btnMinPanel, btnClosePanel].forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        try { e.preventDefault(); e.stopPropagation(); } catch (_) {}
      });
    });

    btnMinPanel.addEventListener('click', () => {
      if (!panelOpen) return;
      panelOpen = false;
      panelMinimized = true;
      applyPanelVisibility();
      // Keep paint active while minimized
    });

    btnClosePanel.addEventListener('click', () => {
      panelOpen = false;
      panelMinimized = false;
      applyPanelVisibility();
      setActive(false);
    });

    function setActive(next) {
      if (role === 'student' && !studentsEnabled) {
        isActive = false;
        localCanvas.classList.remove('is-active');
        remoteCanvas.classList.remove('is-active');
        renderCursor();
        return;
      }
      isActive = !!next;

      // Ensure canvases follow the current slide immediately when enabling.
      try {
        if (isActive) resizeToHost();
      } catch (_) {}

      // Teacher draws on remoteCanvas; Student draws on localCanvas
      if (role === 'teacher') {
        remoteCanvas.classList.toggle('is-active', isActive);
        localCanvas.classList.remove('is-active');
      } else {
        localCanvas.classList.toggle('is-active', isActive);
        remoteCanvas.classList.remove('is-active');
      }

      renderCursor();
    }

    btnPen.addEventListener('click', () => { tool = 'pen'; renderToolUi(); renderCursor(); });
    btnErase.addEventListener('click', () => { tool = 'erase'; renderToolUi(); renderCursor(); });
    btnText.addEventListener('click', () => { tool = 'text'; renderToolUi(); renderCursor(); });
    btnSelect.addEventListener('click', () => { tool = 'select'; renderToolUi(); renderCursor(); });
    inpTextSize.addEventListener('input', () => { textSize = clamp(inpTextSize.value, 12, 56); });

    btnRichText.addEventListener('click', () => {
      const slideNumber = Number(getSlideNumber());
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) { status.textContent = 'Chưa có slide.'; return; }

      panelOpen = false;
      panelMinimized = false;
      applyPanelVisibility();
      setActive(false);

      if (role === 'student') {
        // HS: mở editor để soạn (auto-save vào localStorage)
        const ident = getStudentIdentity ? getStudentIdentity() : null;
        const sName = String(ident?.studentName || '').trim();
        const autoKey = sName ? ('paintDoc_s' + slideNumber + '_' + sName) : '';
        // Load: localStorage trước, fallback server nếu có bài đã gửi
        let initHtml = '';
        if (autoKey) try { initHtml = localStorage.getItem(autoKey) || ''; } catch (_) {}
        const existing = docStateBySlide.get(slideNumber);
        const doOpen = async () => {
          if (!initHtml && existing?.docUrl) {
            try {
              const r = await fetch('/api/paint-document/content?docUrl=' + encodeURIComponent(existing.docUrl));
              const d = await r.json();
              if (d.success && d.html) initHtml = d.html;
            } catch (_) {}
          }
          openRichTextModal({
            initialHtml: initHtml,
            autoSaveKey: autoKey,
            onSave: () => {
              status.textContent = '💾 Đã lưu văn bản';
              renderStudentSlideInfo();
            }
          });
        };
        doOpen();
      } else {
        // GV: chèn annotation vào slide
        openRichTextModal({
          onInsert: (html) => {
            const ann = { id: uid('ann'), slideNumber, type: 'richtext', x: 0.1, y: 0.1, html };
            getAnnotations(slideNumber).push(ann);
            renderAnnotationsForSlide(slideNumber);
            try { window.socket.emit('paintAnnotation', ann); } catch (_) {}
            status.textContent = '✅ Đã chèn văn bản';
          }
        });
      }
    });

    btnAttachFile.addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const slideNumber = Number(getSlideNumber());
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) { status.textContent = 'Chưa có slide.'; return; }
      status.textContent = '⏳ Đang tải tệp lên…';
      btnAttachFile.disabled = true;
      try {
        let lessonPath = '';
        try { lessonPath = String(localStorage.getItem('currentLesson') || '').trim(); } catch (_) {}
        if (!lessonPath) lessonPath = (window.PaintToolConfig && window.PaintToolConfig.lessonPath) || '';
        const fd = new FormData();
        fd.append('file', file);
        fd.append('path', lessonPath);
        fd.append('oldUrl', '');
        const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: fd });
        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Upload thất bại');
        if (role === 'student') {
          // HS: lưu vào danh sách file đính kèm theo slide
          let files = studentFilesBySlide.get(slideNumber);
          if (!files) { files = []; studentFilesBySlide.set(slideNumber, files); }
          files.push({ name: file.name, url: data.url });
          status.textContent = '✅ Đã đính kèm: ' + file.name;
          renderStudentSlideInfo();
        } else {
          // GV: tạo annotation trên slide
          const ann = { id: uid('ann'), slideNumber, type: 'file', x: 0.05, y: 0.05, fileName: file.name, fileUrl: data.url };
          getAnnotations(slideNumber).push(ann);
          renderAnnotationsForSlide(slideNumber);
          try { window.socket.emit('paintAnnotation', ann); } catch (_) {}
          status.textContent = '✅ Đã đính kèm: ' + file.name;
        }
      } catch (e) {
        status.textContent = '❌ ' + (e && e.message ? e.message : 'Lỗi tải tệp');
      } finally {
        btnAttachFile.disabled = false;
      }
    });

    // --- Thông tin bài HS trên slide (doc đã lưu + file đính kèm + bài đã gửi) ---
    const docLinksContainer = el('div', { style: { display: 'none' } });
    card.insertBefore(docLinksContainer, status);

    function renderStudentSlideInfo() {
      const sn = Number(getSlideNumber());
      docLinksContainer.innerHTML = '';
      let hasContent = false;

      // Hiện bài đã gửi (docState)
      const state = docStateBySlide.get(sn);
      if (state && state.docUrl) {
        hasContent = true;
        const link = el('a', { class: 'paint-doc-link', href: state.docUrl, target: '_blank', rel: 'noopener noreferrer' });
        link.textContent = '📄 Xem bài đã gửi';
        docLinksContainer.appendChild(link);
        if (state.returned) {
          const tag = el('span', { style: { fontSize: '11px', color: '#fbbf24', fontWeight: '700', marginLeft: '6px' } });
          tag.textContent = '⚠️ Yêu cầu sửa lại';
          docLinksContainer.appendChild(tag);
        }
      }

      // Hiện văn bản đã lưu (localStorage)
      const ident = getStudentIdentity ? getStudentIdentity() : null;
      const sName = String(ident?.studentName || '').trim();
      const autoKey = sName ? ('paintDoc_s' + sn + '_' + sName) : '';
      if (autoKey) {
        let saved = '';
        try { saved = localStorage.getItem(autoKey) || ''; } catch (_) {}
        if (saved && saved.trim() && saved.trim() !== '<br>') {
          hasContent = true;
          const tag = el('div', { style: { fontSize: '11px', color: '#34d399', marginTop: '2px' } });
          tag.textContent = '📝 Có văn bản đã lưu';
          docLinksContainer.appendChild(tag);
        }
      }

      // Hiện file đính kèm
      const files = studentFilesBySlide.get(sn);
      if (files && files.length > 0) {
        hasContent = true;
        for (const f of files) {
          const row = el('div', { style: { fontSize: '11px', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' } });
          const icon = el('span'); icon.textContent = '📎';
          const link = el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', style: { color: '#93c5fd', fontSize: '11px' } });
          link.textContent = f.name;
          row.appendChild(icon); row.appendChild(link);
          docLinksContainer.appendChild(row);
        }
      }

      docLinksContainer.style.display = hasContent ? 'block' : 'none';
    }
    // Alias cho backward compat
    const renderDocLinks = renderStudentSlideInfo;

    function openInlineTextEditor({ normPoint, canvasEl, ctx }) {
      const rect = canvasEl.getBoundingClientRect();
      const px = rect.left + clamp(normPoint.x, 0, 1) * rect.width;
      const py = rect.top + clamp(normPoint.y, 0, 1) * rect.height;

      const editor = el('div', {
        contenteditable: 'true',
        style: {
          position: 'fixed',
          left: `${Math.round(px)}px`,
          top: `${Math.round(py)}px`,
          transform: 'translate(0, 0)',
          zIndex: '10082',
          minWidth: '40px',
          maxWidth: '70vw',
          padding: '0',
          margin: '0',
          outline: 'none',
          border: '0',
          background: 'transparent',
          color: String(color || DEFAULT_COLOR),
          fontWeight: '900',
          fontSize: `${clamp(textSize, 12, 56)}px`,
          lineHeight: '1.15',
          whiteSpace: 'pre'
        }
      });

      editor.textContent = '';
      document.body.appendChild(editor);
      try {
        editor.focus();
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(editor);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch (_) {}

      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        try { editor.remove(); } catch (_) {}
      };

      const commit = () => {
        if (done) return;
        const text = String(editor.textContent || '').trim();
        cleanup();
        if (!text) return;

        textValue = text;
        const slideNumber = Number(getSlideNumber());
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

        const payload = { id: uid('txt'), slideNumber, x: normPoint.x, y: normPoint.y, text, size: textSize, color };
        // Store for selection/move
        getLocalTexts(slideNumber).push(payload);
        drawNormText(ctx, canvasEl, payload);

        if (role === 'teacher') {
          try { window.socket.emit('paintText', payload); } catch (_) {}
        } else {
          hasLocalInk = true;
        }
      };

      editor.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cleanup();
        }
      });
      editor.addEventListener('blur', () => commit());
    }

    inpWidth.addEventListener('input', () => {
      const maxW = (tool === 'erase') ? 48 : 18;
      width = clamp(inpWidth.value, 1, maxW);
    });

    inpColor.addEventListener('input', () => {
      color = String(inpColor.value || DEFAULT_COLOR);
    });

    btnClear.addEventListener('click', () => {
      const slideNumber = Number(getSlideNumber());
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      if (role === 'teacher') {
        clearRemote();
        clearLocal();
        clearLocalState(slideNumber);
        annotationsBySlide.delete(slideNumber);
        renderAnnotationsForSlide(slideNumber);
        window.socket.emit('paintClear', { slideNumber });
      } else {
        clearLocal();
        clearLocalState(slideNumber);
      }
    });

    let hasLocalInk = false;

    btnSend.addEventListener('click', async () => {
      try {
        if (role !== 'student') return;
        const slideNumber = Number(getSlideNumber());
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

        const ident = getStudentIdentity ? getStudentIdentity() : null;
        const studentName = String(ident?.studentName || '').trim();
        const className = String(ident?.className || '').trim();
        if (!studentName) { status.textContent = 'Chưa có tên học sinh.'; return; }

        // Thu thập 3 loại dữ liệu
        // 1) Văn bản (localStorage)
        const autoKey = 'paintDoc_s' + slideNumber + '_' + studentName;
        let docHtml = '';
        try { docHtml = localStorage.getItem(autoKey) || ''; } catch (_) {}
        if (docHtml && (!docHtml.trim() || docHtml.trim() === '<br>')) docHtml = '';

        // 2) File đính kèm
        const attachments = studentFilesBySlide.get(slideNumber) || [];

        // 3) Ảnh chụp paint
        let paintDataUrl = '';
        if (hasLocalInk) {
          try {
            const slideEl = getSlideHostElement();
            paintDataUrl = await buildCompositeSubmissionPngDataUrl({ slideEl, remoteCanvas, localCanvas });
          } catch (_) {
            try { paintDataUrl = localCanvas.toDataURL('image/png'); } catch (_2) {}
          }
        }

        if (!docHtml && attachments.length === 0 && !paintDataUrl) {
          status.textContent = 'Chưa có nội dung để gửi (văn bản / tệp / nét vẽ).';
          return;
        }

        btnSend.disabled = true;
        status.textContent = '⏳ Đang gửi bài…';

        const resp = await fetch('/api/submit-combined', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName, className, slideNumber,
            docHtml: docHtml || '',
            attachments: attachments.map(f => ({ name: f.name, url: f.url })),
            paintDataUrl: paintDataUrl || ''
          })
        });
        const data = await resp.json();
        if (!data.success) throw new Error(data.message || 'Lỗi gửi');

        // Cập nhật state
        if (data.docUrl) docStateBySlide.set(slideNumber, { docId: data.docId || '', docUrl: data.docUrl });
        if (docHtml) try { localStorage.removeItem(autoKey); } catch (_) {}
        studentFilesBySlide.delete(slideNumber);
        if (hasLocalInk) { hasLocalInk = false; clearLocal(); clearLocalState(slideNumber); }

        status.textContent = '✅ Đã gửi bài thành công!';
        renderStudentSlideInfo();
        try { panelOpen = false; panelMinimized = false; applyPanelVisibility(); setActive(false); } catch (_) {}
      } catch (e) {
        status.textContent = `❌ ${e && e.message ? e.message : 'Lỗi gửi'}`;
      } finally {
        btnSend.disabled = false;
      }
    });

    // Pointer drawing
    let drawing = false;
    let last = null;

    let currentStroke = null;
    let moving = false;
    let moveTarget = null; // { kind:'stroke'|'text', id, slideNumber, startClient:{x,y}, base:... }

    function distPointToSegment(px, py, ax, ay, bx, by) {
      const abx = bx - ax;
      const aby = by - ay;
      const apx = px - ax;
      const apy = py - ay;
      const ab2 = abx * abx + aby * aby;
      if (ab2 <= 1e-6) return Math.hypot(px - ax, py - ay);
      let t = (apx * abx + apy * aby) / ab2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + t * abx;
      const cy = ay + t * aby;
      return Math.hypot(px - cx, py - cy);
    }

    function hitTestLocal({ slideNumber, normPoint, canvasEl, ctx }) {
      const rect = canvasEl.getBoundingClientRect();
      const px = rect.left + normPoint.x * rect.width;
      const py = rect.top + normPoint.y * rect.height;

      // 1) Text (top-most)
      const texts = getLocalTexts(slideNumber);
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        if (!t || !t.text) continue;
        const tx = rect.left + t.x * rect.width;
        const ty = rect.top + t.y * rect.height;
        const size = clamp(t.size, 10, 72);
        try {
          ctx.font = `900 ${size}px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif`;
        } catch (_) {}
        let tw = 0;
        try { tw = ctx.measureText(String(t.text)).width; } catch (_) { tw = size * String(t.text).length * 0.6; }
        const th = size * 1.15;
        if (px >= tx && px <= tx + tw && py >= ty && py <= ty + th) {
          return { kind: 'text', id: t.id };
        }
      }

      // 2) Strokes
      const strokes = getLocalStrokes(slideNumber);
      let best = null;
      let bestD = Infinity;
      for (let i = strokes.length - 1; i >= 0; i--) {
        const st = strokes[i];
        if (!st || !Array.isArray(st.points) || st.points.length < 2) continue;
        const hitRadius = Math.max(6, Number(st.width || 3) + 6);
        for (let j = 1; j < st.points.length; j++) {
          const a = st.points[j - 1];
          const b = st.points[j];
          const ax = rect.left + a.x * rect.width;
          const ay = rect.top + a.y * rect.height;
          const bx = rect.left + b.x * rect.width;
          const by = rect.top + b.y * rect.height;
          const d = distPointToSegment(px, py, ax, ay, bx, by);
          if (d < hitRadius && d < bestD) {
            bestD = d;
            best = { kind: 'stroke', id: st.id };
          }
        }
      }
      return best;
    }

    function getNormPoint(evt, canvasEl) {
      const rect = canvasEl.getBoundingClientRect();
      const nx = (evt.clientX - rect.left) / Math.max(1, rect.width);
      const ny = (evt.clientY - rect.top) / Math.max(1, rect.height);
      // Strictly require inside bounds.
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
      return { x: clamp(nx, 0, 1), y: clamp(ny, 0, 1) };
    }

    function onPointerDown(evt) {
      if (!isActive) return;
      const canvasEl = (role === 'teacher') ? remoteCanvas : localCanvas;
      const p0 = getNormPoint(evt, canvasEl);
      if (!p0) return;
      const ctx = (role === 'teacher') ? remoteCtx : localCtx;

      if (tool === 'select') {
        const slideNumber = Number(getSlideNumber());
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
        const hit = hitTestLocal({ slideNumber, normPoint: p0, canvasEl, ctx });
        if (!hit) return;
        moving = true;
        moveTarget = {
          kind: hit.kind,
          id: hit.id,
          slideNumber,
          startClient: { x: Number(evt.clientX), y: Number(evt.clientY) }
        };
        // Remember base positions so we can compute final delta for teacher broadcast.
        if (hit.kind === 'text') {
          const t = getLocalTexts(slideNumber).find((x) => x && x.id === hit.id);
          if (t) moveTarget.base = { x: t.x, y: t.y };
        } else {
          const st = getLocalStrokes(slideNumber).find((x) => x && x.id === hit.id);
          if (st && Array.isArray(st.points)) {
            moveTarget.base = { points: st.points.map((pt) => ({ x: pt.x, y: pt.y })) };
          }
        }
        try { canvasEl.setPointerCapture(evt.pointerId); } catch (_) {}
        return;
      }

      drawing = true;
      last = p0;

      if (tool === 'text') {
        drawing = false;
        try { evt.preventDefault(); evt.stopPropagation(); } catch (_) {}
        const p = last;
        // Defer editor creation to avoid immediate blur caused by the same click sequence.
        setTimeout(() => {
          try { openInlineTextEditor({ normPoint: p, canvasEl, ctx }); } catch (_) {}
        }, 0);
        return;
      }

      // Start a new stroke object
      const slideNumber = Number(getSlideNumber());
      if (Number.isFinite(slideNumber) && slideNumber > 0) {
        currentStroke = {
          id: uid('st'),
          slideNumber,
          mode: (tool === 'erase') ? 'erase' : 'draw',
          width,
          color,
          points: [{ x: p0.x, y: p0.y }]
        };
        getLocalStrokes(slideNumber).push(currentStroke);
      } else {
        currentStroke = null;
      }

      try { canvasEl.setPointerCapture(evt.pointerId); } catch (_) {}
    }

    function onPointerMove(evt) {
      const canvasEl = (role === 'teacher') ? remoteCanvas : localCanvas;
      const ctx = (role === 'teacher') ? remoteCtx : localCtx;

      if (moving && moveTarget && isActive) {
        const rect = canvasEl.getBoundingClientRect();
        const dx = (Number(evt.clientX) - Number(moveTarget.startClient.x)) / Math.max(1, rect.width);
        const dy = (Number(evt.clientY) - Number(moveTarget.startClient.y)) / Math.max(1, rect.height);
        const slideNumber = Number(moveTarget.slideNumber);
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

        if (moveTarget.kind === 'text') {
          const t = getLocalTexts(slideNumber).find((x) => x && x.id === moveTarget.id);
          if (t && moveTarget.base) {
            t.x = clamp(Number(moveTarget.base.x) + dx, 0, 1);
            t.y = clamp(Number(moveTarget.base.y) + dy, 0, 1);
          }
        } else {
          const st = getLocalStrokes(slideNumber).find((x) => x && x.id === moveTarget.id);
          if (st && moveTarget.base && Array.isArray(moveTarget.base.points)) {
            st.points = moveTarget.base.points.map((pt) => ({
              x: clamp(Number(pt.x) + dx, 0, 1),
              y: clamp(Number(pt.y) + dy, 0, 1)
            }));
          }
        }

        hasLocalInk = true;
        // Re-render from stored objects (throttled)
        if (!onPointerMove._raf) {
          onPointerMove._raf = requestAnimationFrame(() => {
            onPointerMove._raf = 0;
            renderLocalForSlide(slideNumber);
          });
        }
        return;
      }

      if (!drawing || !isActive) return;
      const p = getNormPoint(evt, canvasEl);
      if (!p) {
        // Stop drawing once the pointer leaves the slide area.
        drawing = false;
        last = null;
        try { canvasEl.releasePointerCapture(evt.pointerId); } catch (_) {}
        return;
      }
      if (!last) last = p;

      const slideNumber = Number(getSlideNumber());
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const mode = (tool === 'erase') ? 'erase' : 'draw';
      const seg = {
        slideNumber,
        from: last,
        to: p,
        width,
        color,
        mode,
        strokeId: currentStroke ? currentStroke.id : ''
      };

      drawNormSegment(ctx, canvasEl, seg);

      if (role === 'teacher') {
        window.socket.emit('paintSegment', seg);
      } else {
        hasLocalInk = true;
      }

      if (currentStroke && Array.isArray(currentStroke.points)) {
        currentStroke.points.push({ x: p.x, y: p.y });
      }

      last = p;
    }

    function onPointerHover(evt) {
      if (!isActive) return;
      if (tool !== 'erase') return;
      const canvasEl = (role === 'teacher') ? remoteCanvas : localCanvas;
      const rect = canvasEl.getBoundingClientRect();
      const r = clamp(width, 1, 48) / 2;
      const size = Math.max(6, Math.round(r * 2));
      eraserCursor.style.width = `${size}px`;
      eraserCursor.style.height = `${size}px`;
      eraserCursor.style.left = `${Math.round(evt.clientX - size / 2)}px`;
      eraserCursor.style.top = `${Math.round(evt.clientY - size / 2)}px`;

      // hide cursor if outside the canvas bounds
      const inside = evt.clientX >= rect.left && evt.clientX <= rect.right && evt.clientY >= rect.top && evt.clientY <= rect.bottom;
      eraserCursor.style.display = inside ? 'block' : 'none';
    }

    function onPointerLeaveCanvas() {
      eraserCursor.style.display = 'none';
    }

    function onPointerUp(evt) {
      drawing = false;
      last = null;
      currentStroke = null;

      if (moving && moveTarget) {
        // Broadcast move to students (teacher only)
        try {
          if (role === 'teacher') {
            const slideNumber = Number(moveTarget.slideNumber);
            const kind = String(moveTarget.kind || '');
            const id = String(moveTarget.id || '');
            if (slideNumber > 0 && id && (kind === 'text' || kind === 'stroke')) {
              let dx = 0;
              let dy = 0;
              if (kind === 'text') {
                const t = getLocalTexts(slideNumber).find((x) => x && x.id === id);
                if (t && moveTarget.base) {
                  dx = Number(t.x) - Number(moveTarget.base.x);
                  dy = Number(t.y) - Number(moveTarget.base.y);
                }
              } else {
                const st = getLocalStrokes(slideNumber).find((x) => x && x.id === id);
                if (st && moveTarget.base && Array.isArray(moveTarget.base.points) && Array.isArray(st.points) && st.points.length) {
                  dx = Number(st.points[0].x) - Number(moveTarget.base.points[0].x);
                  dy = Number(st.points[0].y) - Number(moveTarget.base.points[0].y);
                }
              }
              if (Number.isFinite(dx) && Number.isFinite(dy) && (dx !== 0 || dy !== 0)) {
                window.socket.emit('paintObjectMove', { slideNumber, kind, id, dx, dy });
              }
            }
          }
        } catch (_) {}
        moving = false;
        moveTarget = null;
      }
      const canvasEl = (role === 'teacher') ? remoteCanvas : localCanvas;
      try { canvasEl.releasePointerCapture(evt.pointerId); } catch (_) {}
    }

    // Attach events to both canvases (only one will be active)
    [remoteCanvas, localCanvas].forEach((c) => {
      c.addEventListener('pointerdown', onPointerDown);
      c.addEventListener('pointermove', onPointerMove);
      c.addEventListener('pointermove', onPointerHover);
      c.addEventListener('pointerup', onPointerUp);
      c.addEventListener('pointercancel', onPointerUp);
      c.addEventListener('pointerleave', onPointerUp);
      c.addEventListener('pointerleave', onPointerLeaveCanvas);

      // Touch fallback for some mobile/tablet browsers
      const touchToEvt = (t) => ({
        clientX: Number(t?.clientX),
        clientY: Number(t?.clientY),
        pointerId: 1,
        preventDefault: () => {},
        stopPropagation: () => {}
      });

      c.addEventListener('touchstart', (e) => {
        try {
          if (!e || !e.touches || !e.touches[0]) return;
          e.preventDefault();
          onPointerDown(touchToEvt(e.touches[0]));
        } catch (_) {}
      }, { passive: false });

      c.addEventListener('touchmove', (e) => {
        try {
          if (!e || !e.touches || !e.touches[0]) return;
          e.preventDefault();
          onPointerMove(touchToEvt(e.touches[0]));
          onPointerHover(touchToEvt(e.touches[0]));
        } catch (_) {}
      }, { passive: false });

      c.addEventListener('touchend', (e) => {
        try {
          e.preventDefault();
          onPointerUp({ pointerId: 1 });
        } catch (_) {}
      }, { passive: false });

      c.addEventListener('touchcancel', (e) => {
        try {
          e.preventDefault();
          onPointerUp({ pointerId: 1 });
        } catch (_) {}
      }, { passive: false });
    });

    // Incoming teacher strokes (students)
    const remoteOpsBySlide = new Map();
    const remoteNeedsRerender = new Set();
    const REMOTE_OPS_LIMIT = 6000;

    function pushRemoteOp(slideNumber, op) {
      const sn = Number(slideNumber);
      if (!Number.isFinite(sn) || sn <= 0) return;
      const arr = remoteOpsBySlide.get(sn) || [];
      arr.push(op);
      if (arr.length > REMOTE_OPS_LIMIT) {
        arr.splice(0, arr.length - REMOTE_OPS_LIMIT);
      }
      remoteOpsBySlide.set(sn, arr);
    }

    function renderRemoteForSlide(slideNumber) {
      const sn = Number(slideNumber);
      if (!Number.isFinite(sn) || sn <= 0) return;
      clearRemote();
      const ops = remoteOpsBySlide.get(sn);
      if (!ops || !ops.length) return;
      for (const op of ops) {
        if (!op) continue;
        if (op.kind === 'clear') {
          clearRemote();
          continue;
        }
        if (op.kind === 'seg' && op.seg) {
          try { drawNormSegment(remoteCtx, remoteCanvas, op.seg); } catch (_) {}
        }
        if (op.kind === 'text' && op.text) {
          try { drawNormText(remoteCtx, remoteCanvas, op.text); } catch (_) {}
        }
      }
    }

    window.socket.on('paintSegment', (seg) => {
      try {
        const sn = Number(seg?.slideNumber);
        if (!Number.isFinite(sn) || sn <= 0) return;
        if (!seg || !seg.from || !seg.to) return;

        // Always buffer so we don't lose early strokes (e.g. while lesson/slides are still loading).
        pushRemoteOp(sn, { kind: 'seg', seg });

        const cur = Number(getSlideNumber());
        if (Number.isFinite(cur) && cur > 0 && sn === cur) {
          // If canvas isn't laid out yet, draw would be invisible; re-render later.
          if ((remoteCanvas.clientWidth || 0) <= 1 || (remoteCanvas.clientHeight || 0) <= 1) {
            remoteNeedsRerender.add(sn);
          } else {
            drawNormSegment(remoteCtx, remoteCanvas, seg);
          }
        }
      } catch (_) {}
    });

    window.socket.on('paintClear', (payload) => {
      try {
        const sn = Number(payload?.slideNumber);
        if (!Number.isFinite(sn) || sn <= 0) return;

        pushRemoteOp(sn, { kind: 'clear' });

        const cur = Number(getSlideNumber());
        if (Number.isFinite(cur) && cur > 0 && sn === cur) {
          clearRemote();
          if (role === 'student') clearLocal();
          annotationsBySlide.delete(sn);
          renderAnnotationsForSlide(sn);
        }
      } catch (_) {}
    });

    window.socket.on('paintText', (payload) => {
      try {
        const sn = Number(payload?.slideNumber);
        if (!Number.isFinite(sn) || sn <= 0) return;

        const text = String(payload?.text || '').trim();
        if (!text) return;

        // Always buffer
        pushRemoteOp(sn, { kind: 'text', text: payload });

        const cur = Number(getSlideNumber());
        if (Number.isFinite(cur) && cur > 0 && sn === cur) {
          if ((remoteCanvas.clientWidth || 0) <= 1 || (remoteCanvas.clientHeight || 0) <= 1) {
            remoteNeedsRerender.add(sn);
          } else {
            drawNormText(remoteCtx, remoteCanvas, payload);
          }
        }
      } catch (_) {}
    });

    window.socket.on('paintObjectMove', (payload) => {
      try {
        const sn = Number(payload?.slideNumber);
        if (!Number.isFinite(sn) || sn <= 0) return;
        const kind = String(payload?.kind || '').trim();
        const id = String(payload?.id || '').trim();
        const dx = Number(payload?.dx);
        const dy = Number(payload?.dy);
        if (!id || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
        if (kind !== 'stroke' && kind !== 'text') return;

        const ops = remoteOpsBySlide.get(sn);
        if (!ops || !ops.length) return;

        for (const op of ops) {
          if (!op) continue;
          if (kind === 'stroke' && op.kind === 'seg' && op.seg && String(op.seg.strokeId || '') === id) {
            try {
              op.seg.from = { x: clamp(Number(op.seg.from?.x) + dx, 0, 1), y: clamp(Number(op.seg.from?.y) + dy, 0, 1) };
              op.seg.to = { x: clamp(Number(op.seg.to?.x) + dx, 0, 1), y: clamp(Number(op.seg.to?.y) + dy, 0, 1) };
            } catch (_) {}
          }
          if (kind === 'text' && op.kind === 'text' && op.text && String(op.text.id || '') === id) {
            try {
              op.text.x = clamp(Number(op.text.x) + dx, 0, 1);
              op.text.y = clamp(Number(op.text.y) + dy, 0, 1);
            } catch (_) {}
          }
        }

        const cur = Number(getSlideNumber());
        if (Number.isFinite(cur) && cur > 0 && cur === sn) {
          renderRemoteForSlide(sn);
        }
      } catch (_) {}
    });

    window.socket.on('paintAnnotation', (ann) => {
      try {
        const sn = Number(ann && ann.slideNumber);
        if (!Number.isFinite(sn) || sn <= 0) return;
        getAnnotations(sn).push(ann);
        const cur = Number(getSlideNumber());
        if (cur === sn) renderAnnotationsForSlide(sn);
      } catch (_) {}
    });

    window.socket.on('paintAnnotationMove', (payload) => {
      try {
        const sn = Number(payload && payload.slideNumber);
        if (!Number.isFinite(sn) || sn <= 0) return;
        const anns = getAnnotations(sn);
        const ann = anns.find((a) => a && a.id === payload.id);
        if (ann) {
          ann.x = Number(payload.x); ann.y = Number(payload.y);
          const cur = Number(getSlideNumber());
          if (cur === sn) renderAnnotationsForSlide(sn);
        }
      } catch (_) {}
    });

    // GV trả bài cho HS sửa lại
    window.socket.on('paintDocReturn', (payload) => {
      try {
        if (role !== 'student') return;
        const sn = Number(payload?.slideNumber);
        const docId = String(payload?.docId || '');
        const docUrl = String(payload?.docUrl || '');
        const paintUrl = String(payload?.paintUrl || '');
        const targetStudent = String(payload?.studentName || '');
        const ident = getStudentIdentity ? getStudentIdentity() : null;
        const myName = String(ident?.studentName || '').trim();
        if (!myName || targetStudent !== myName) return;
        if (Number.isFinite(sn) && sn > 0) {
          docStateBySlide.set(sn, { docId, docUrl, paintUrl, returned: true });
          renderDocLinks();
          status.textContent = '⚠️ Giáo viên yêu cầu sửa lại bài slide ' + sn;
        }
      } catch (_) {}
    });

    // === HÀNG ĐỢI BÀI NỘP ===
    const submissionQueue = []; // [{payload, graded, score}]
    let queuePanelEl = null;
    let queueToggleEl = null;

    function ensureQueueUI() {
      if (queueToggleEl) return;
      // Nút toggle
      queueToggleEl = el('button', { class: 'sg-queue-toggle', id: 'sgQueueToggle' });
      queueToggleEl.innerHTML = '📋 Bài nộp <span class="sg-toggle-badge">0</span>';
      queueToggleEl.addEventListener('click', () => {
        if (queuePanelEl) queuePanelEl.classList.toggle('visible');
      });
      document.body.appendChild(queueToggleEl);

      // Panel danh sách
      queuePanelEl = el('div', { class: 'sg-queue-panel', id: 'sgQueuePanel' });
      queuePanelEl.innerHTML = '<div class="sg-queue-header"><h4>📋 Bài nộp cần chấm</h4><button class="sg-queue-close" id="sgQueueClose">✕</button></div><div class="sg-queue-list" id="sgQueueList"></div>';
      document.body.appendChild(queuePanelEl);
      queuePanelEl.querySelector('#sgQueueClose').addEventListener('click', () => {
        queuePanelEl.classList.remove('visible');
      });
    }

    function renderQueueList() {
      ensureQueueUI();
      const list = queuePanelEl.querySelector('#sgQueueList');
      if (!list) return;

      const pending = submissionQueue.filter(s => !s.graded).length;
      // Cập nhật badge
      const badge = queueToggleEl.querySelector('.sg-toggle-badge');
      if (badge) badge.textContent = pending;
      queueToggleEl.classList.toggle('visible', submissionQueue.length > 0);

      // Header badge
      const headerBadge = queuePanelEl.querySelector('.sg-queue-badge');
      if (headerBadge) headerBadge.textContent = pending;

      // Render danh sách (mới nhất lên đầu)
      list.innerHTML = '';
      for (let i = submissionQueue.length - 1; i >= 0; i--) {
        const entry = submissionQueue[i];
        const p = entry.payload;
        const sn = Number(p?.slideNumber);
        const name = String(p?.studentName || 'Không tên');

        const item = el('div', { class: 'sg-queue-item' + (entry.graded ? ' graded' : '') });

        // Thumbnail
        let thumbUrl = String(p?.paintUrl || p?.filePath || '');
        if (!thumbUrl && p?.filename) thumbUrl = '';
        const isImg = thumbUrl && /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(thumbUrl);
        if (isImg) {
          const thumb = el('img', { class: 'sg-queue-thumb', src: thumbUrl, alt: name });
          item.appendChild(thumb);
        } else {
          const ph = el('div', { class: 'sg-queue-thumb-placeholder' });
          if (p?.paint || p?.mindmap) ph.textContent = '🎨';
          else if (p?.camera) ph.textContent = '📷';
          else if (p?.screencapture) ph.textContent = '📸';
          else if (p?.combined) ph.textContent = '📝';
          else if (p?.essayText) ph.textContent = '✍️';
          else ph.textContent = '📎';
          item.appendChild(ph);
        }

        // Info
        const info = el('div', { class: 'sg-queue-info' });
        const nameEl = el('div', { class: 'sg-queue-name' });
        nameEl.textContent = name;
        const meta = el('div', { class: 'sg-queue-meta' });
        meta.textContent = 'Slide ' + sn + ' • ' + formatTime(p?.timestamp);
        info.appendChild(nameEl);
        info.appendChild(meta);

        // Trạng thái
        if (entry.graded) {
          const scoreEl = el('div', { class: 'sg-queue-score' });
          scoreEl.textContent = '✅ ' + entry.score + 'đ';
          info.appendChild(scoreEl);
        } else {
          const pendingEl = el('div', { class: 'sg-queue-pending' });
          pendingEl.textContent = '⏳ Chưa chấm';
          info.appendChild(pendingEl);
        }

        item.appendChild(info);

        // Click mở modal chấm
        const idx = i;
        item.addEventListener('click', () => openGradingModal(entry.payload, idx));
        list.appendChild(item);
      }
    }

    function formatTime(ts) {
      if (!ts) return '';
      try {
        return new Date(ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      } catch (_) { return ''; }
    }

    // GV nhận bài HS
    window.socket.on('studentSubmitted', (payload) => {
      try {
        if (role !== 'teacher') return;
        const studentName = String(payload?.studentName || '');
        if (!studentName) return;

        // Thêm vào hàng đợi
        submissionQueue.push({ payload, graded: false, score: null });

        // Hiện thông báo ngắn ở status
        const sn = Number(payload?.slideNumber);
        status.innerHTML = '';
        const notif = el('div', { style: { fontSize: '12px', cursor: 'pointer', color: '#93c5fd', fontWeight: '800' } });
        notif.innerHTML = '📨 <b>' + studentName + '</b> gửi bài (slide ' + sn + ') — <u>Xem danh sách</u>';
        notif.addEventListener('click', () => {
          ensureQueueUI();
          queuePanelEl.classList.add('visible');
        });
        status.appendChild(notif);

        // Cập nhật danh sách
        renderQueueList();

        // Mở panel nếu chưa mở
        ensureQueueUI();
        queuePanelEl.classList.add('visible');
      } catch (_) {}
    });

    // Lightbox phóng to ảnh fullscreen
    function _openLightbox(src) {
      const overlay = document.createElement('div');
      overlay.className = 'sg-lightbox';
      const img = document.createElement('img');
      img.src = src;
      overlay.appendChild(img);
      overlay.addEventListener('click', () => overlay.remove());
      document.body.appendChild(overlay);
    }

    // Hàm mở modal chấm bài
    function openGradingModal(payload, queueIdx) {
      const sn = Number(payload?.slideNumber);
      const studentName = String(payload?.studentName || '');
      const docUrl = String(payload?.docUrl || '');
      const docId = String(payload?.docId || '');
      const paintUrl = String(payload?.paintUrl || '');
      const atts = Array.isArray(payload?.attachments) ? payload.attachments : [];
      const essayText = String(payload?.essayText || '');
      const filename = String(payload?.filename || '');
      const isPaint = !!payload?.paint;
      const isCamera = !!payload?.camera;
      const isScreenCapture = !!payload?.screencapture;
      const isCombined = !!payload?.combined;

      // Xóa modal cũ nếu có
      const old = document.getElementById('sgGradingModal');
      if (old) old.remove();

      const overlay = el('div', { class: 'sg-modal-overlay', id: 'sgGradingModal' });
      const modal = el('div', { class: 'sg-modal' });

      // Header
      const header = el('div', { class: 'sg-modal-header' });
      const headerLeft = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flex: '1', minWidth: '0' } });
      // Nút Trước/Sau
      const prevBtn = el('button', { class: 'sg-modal-close', type: 'button', style: { fontSize: '16px', padding: '4px 8px' } });
      prevBtn.textContent = '◀';
      prevBtn.title = 'Bài trước';
      prevBtn.addEventListener('click', () => {
        if (typeof queueIdx !== 'number') return;
        let prev = queueIdx - 1;
        while (prev >= 0 && submissionQueue[prev]?.graded) prev--;
        if (prev < 0) prev = queueIdx - 1;
        if (prev >= 0) { overlay.remove(); openGradingModal(submissionQueue[prev].payload, prev); }
      });
      const nextBtn = el('button', { class: 'sg-modal-close', type: 'button', style: { fontSize: '16px', padding: '4px 8px' } });
      nextBtn.textContent = '▶';
      nextBtn.title = 'Bài sau';
      nextBtn.addEventListener('click', () => {
        if (typeof queueIdx !== 'number') return;
        let next = queueIdx + 1;
        while (next < submissionQueue.length && submissionQueue[next]?.graded) next++;
        if (next >= submissionQueue.length) next = queueIdx + 1;
        if (next < submissionQueue.length) { overlay.remove(); openGradingModal(submissionQueue[next].payload, next); }
      });

      const h3 = el('h3', { style: { margin: '0', fontSize: '15px', fontWeight: '900', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } });
      const queuePos = typeof queueIdx === 'number' ? (' (' + (queueIdx + 1) + '/' + submissionQueue.length + ')') : '';
      h3.textContent = '📨 ' + studentName + ' — Slide ' + sn + queuePos;

      headerLeft.appendChild(prevBtn);
      headerLeft.appendChild(h3);
      headerLeft.appendChild(nextBtn);

      const closeBtn = el('button', { class: 'sg-modal-close', type: 'button' });
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', () => overlay.remove());
      header.appendChild(headerLeft);
      header.appendChild(closeBtn);
      modal.appendChild(header);

      const body = el('div', { class: 'sg-modal-body' });

      // === PREVIEW SECTION ===
      const previewSection = el('div', { class: 'sg-preview-section' });

      // Ảnh paint (combined hoặc paint/camera/screencapture)
      let imgUrl = paintUrl;
      if (!imgUrl && payload?.filePath) {
        imgUrl = String(payload.filePath);
      }
      if (!imgUrl && (isPaint || isCamera || isScreenCapture || payload?.mindmap) && filename) {
        imgUrl = '/submissions/' + filename;
      }
      if (imgUrl && /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(imgUrl)) {
        const lbl = el('div', { class: 'sg-preview-label' });
        lbl.textContent = '🎨 Ảnh bài làm (bấm ảnh để phóng to/thu nhỏ)';
        previewSection.appendChild(lbl);
        const box = el('div', { class: 'sg-preview-img-box' });
        const img = el('img', { src: imgUrl, alt: 'Bài làm' });
        img.addEventListener('click', (e) => {
          e.stopPropagation();
          _openLightbox(imgUrl);
        });
        const hint = el('div', { class: 'sg-zoom-hint' });
        hint.textContent = '🔍 Click để phóng to';
        box.appendChild(img);
        box.appendChild(hint);
        previewSection.appendChild(box);
      } else if (imgUrl && /\.pdf$/i.test(imgUrl)) {
        const lbl = el('div', { class: 'sg-preview-label' });
        lbl.textContent = '📄 File PDF bài làm';
        previewSection.appendChild(lbl);
        const box = el('div', { class: 'sg-preview-pdf-box' });
        const embed = el('embed', { src: imgUrl, type: 'application/pdf' });
        box.appendChild(embed);
        previewSection.appendChild(box);
      } else if (imgUrl && /\.(webm|mp4|mov|avi)$/i.test(imgUrl)) {
        const lbl = el('div', { class: 'sg-preview-label' });
        lbl.textContent = '🎬 Video bài làm';
        previewSection.appendChild(lbl);
        const box = el('div', { class: 'sg-preview-img-box' });
        const video = el('video', { src: imgUrl, controls: 'controls', preload: 'metadata', style: { maxWidth: '100%', maxHeight: '360px', borderRadius: '8px' } });
        box.appendChild(video);
        previewSection.appendChild(box);
      } else if (imgUrl) {
        // Ảnh không có extension rõ ràng - thử render như ảnh
        const lbl = el('div', { class: 'sg-preview-label' });
        lbl.textContent = '🎨 Ảnh bài làm (bấm ảnh để phóng to/thu nhỏ)';
        previewSection.appendChild(lbl);
        const box = el('div', { class: 'sg-preview-img-box' });
        const img = el('img', { src: imgUrl, alt: 'Bài làm' });
        img.addEventListener('click', (e) => {
          e.stopPropagation();
          _openLightbox(imgUrl);
        });
        const hint = el('div', { class: 'sg-zoom-hint' });
        hint.textContent = '🔍 Click để phóng to';
        box.appendChild(img);
        box.appendChild(hint);
        previewSection.appendChild(box);
      }

      // Văn bản (HTML doc)
      if (docUrl) {
        const lbl = el('div', { class: 'sg-preview-label' });
        lbl.textContent = '📝 Văn bản bài làm';
        previewSection.appendChild(lbl);
        const box = el('div', { class: 'sg-preview-doc-box' });
        const iframe = el('iframe', { src: docUrl, sandbox: 'allow-same-origin' });
        box.appendChild(iframe);
        previewSection.appendChild(box);
      }

      // Essay text
      if (essayText) {
        const lbl = el('div', { class: 'sg-preview-label' });
        lbl.textContent = '📝 Nội dung bài làm';
        previewSection.appendChild(lbl);
        const txt = el('div', { style: { background: 'rgba(255,255,255,0.95)', color: '#0f172a', padding: '12px', borderRadius: '8px', fontSize: '14px', lineHeight: '1.6', whiteSpace: 'pre-wrap', maxHeight: '200px', overflowY: 'auto' } });
        txt.textContent = essayText;
        previewSection.appendChild(txt);
      }

      body.appendChild(previewSection);

      // === FILE ĐÍNH KÈM ===
      if (atts.length > 0) {
        const attachSection = el('div', { class: 'sg-attach-section' });
        const attLabel = el('div', { class: 'sg-preview-label' });
        attLabel.textContent = '📎 Tệp đính kèm (' + atts.length + ')';
        attachSection.appendChild(attLabel);

        for (const att of atts) {
          const url = String(att.url || '');
          const name = String(att.name || 'Tệp');
          const isImg = /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(url);
          const isPdf = /\.pdf$/i.test(url);

          if (isImg) {
            // Render ảnh trực tiếp
            const box = el('div', { class: 'sg-preview-img-box', style: { marginBottom: '8px' } });
            const lbl2 = el('div', { style: { fontSize: '11px', color: '#94a3b8', marginBottom: '4px' } });
            lbl2.textContent = '📷 ' + name;
            const img = el('img', { src: url, alt: name });
            img.addEventListener('click', (e) => {
              e.stopPropagation();
              img.classList.toggle('zoomed');
            });
            attachSection.appendChild(lbl2);
            box.appendChild(img);
            attachSection.appendChild(box);
          } else if (isPdf) {
            // Render PDF trực tiếp
            const lbl2 = el('div', { style: { fontSize: '11px', color: '#94a3b8', marginBottom: '4px' } });
            lbl2.textContent = '📄 ' + name;
            const box = el('div', { class: 'sg-preview-pdf-box' });
            const embed = el('embed', { src: url, type: 'application/pdf' });
            box.appendChild(embed);
            attachSection.appendChild(lbl2);
            attachSection.appendChild(box);
          } else {
            // File khác: link tải
            const item = el('div', { class: 'sg-attach-item' });
            item.innerHTML = '📎 ';
            const link = el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' });
            link.textContent = name;
            item.appendChild(link);
            attachSection.appendChild(item);
          }
        }

        body.appendChild(attachSection);
      }

      // === CHẤM ĐIỂM ===
      const gradeSection = el('div', { class: 'sg-grade-section' });
      const gradeLbl = el('div', { class: 'sg-preview-label' });
      gradeLbl.textContent = '⭐ Chấm điểm';
      gradeSection.appendChild(gradeLbl);

      // Hàng chọn điểm nhanh
      const scoreRow = el('div', { class: 'sg-score-row' });
      let selectedScore = null;
      for (let i = 1; i <= 10; i++) {
        const btn = el('button', { class: 'sg-score-btn', type: 'button' });
        btn.textContent = i;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedScore = i;
          scoreInput.value = i;
          scoreRow.querySelectorAll('.sg-score-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
        });
        scoreRow.appendChild(btn);
      }
      gradeSection.appendChild(scoreRow);

      // Ô nhập điểm tự do
      const scoreInputRow = el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } });
      const scoreLabel = el('span', { style: { fontSize: '13px', fontWeight: '800', color: '#94a3b8' } });
      scoreLabel.textContent = 'Điểm:';
      const scoreInput = el('input', { type: 'number', class: 'sg-comment-input', style: { width: '80px', textAlign: 'center', fontWeight: '900', fontSize: '16px' }, min: '0', max: '10', step: '0.5', placeholder: '0-10' });
      scoreInput.addEventListener('input', () => {
        selectedScore = Number(scoreInput.value);
        scoreRow.querySelectorAll('.sg-score-btn').forEach(b => {
          b.classList.toggle('active', Number(b.textContent) === Math.round(selectedScore));
        });
      });
      scoreInputRow.appendChild(scoreLabel);
      scoreInputRow.appendChild(scoreInput);
      gradeSection.appendChild(scoreInputRow);

      // Nhận xét
      const commentInput = el('input', { type: 'text', class: 'sg-comment-input', placeholder: 'Nhận xét (tùy chọn)...' });
      gradeSection.appendChild(commentInput);

      // Nút hành động
      const actions = el('div', { class: 'sg-grade-actions' });

      const cancelBtn = el('button', { class: 'sg-btn-cancel', type: 'button' });
      cancelBtn.textContent = '✕ Đóng';
      cancelBtn.addEventListener('click', () => overlay.remove());

      const returnBtn = el('button', { class: 'sg-btn-return', type: 'button' });
      returnBtn.textContent = '↩ Trả bài';
      returnBtn.addEventListener('click', () => {
        try { window.socket.emit('paintDocReturn', { slideNumber: sn, docId, docUrl, paintUrl, studentName }); } catch (_) {}
        status.textContent = '✅ Đã trả lại cho ' + studentName;
        overlay.remove();
      });

      const saveBtn = el('button', { class: 'sg-btn-save', type: 'button' });
      saveBtn.textContent = '💾 Ghi điểm';
      saveBtn.addEventListener('click', async () => {
        const score = Number(scoreInput.value);
        if (!Number.isFinite(score) || score < 0 || score > 10) {
          alert('Điểm phải từ 0 đến 10');
          return;
        }
        const comment = commentInput.value || '';
        try {
          const resp = await fetch('/api/grade-submission', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentName: studentName,
              slideNumber: sn,
              score: score,
              comment: comment
            })
          });
          const data = await resp.json();
          if (data && data.success) {
            status.textContent = '✅ Đã chấm ' + studentName + ': ' + score + ' điểm';
            // Đánh dấu đã chấm trong hàng đợi
            if (typeof queueIdx === 'number' && submissionQueue[queueIdx]) {
              submissionQueue[queueIdx].graded = true;
              submissionQueue[queueIdx].score = score;
            }
            renderQueueList();
            overlay.remove();
            // Tự động mở bài tiếp theo chưa chấm
            const nextIdx = submissionQueue.findIndex(s => !s.graded);
            if (nextIdx >= 0) {
              openGradingModal(submissionQueue[nextIdx].payload, nextIdx);
            }
          } else {
            alert('Lỗi lưu điểm: ' + (data?.message || ''));
          }
        } catch (e) {
          alert('Lỗi: ' + e.message);
        }
      });

      actions.appendChild(cancelBtn);
      actions.appendChild(returnBtn);
      actions.appendChild(saveBtn);
      gradeSection.appendChild(actions);
      body.appendChild(gradeSection);

      modal.appendChild(body);
      overlay.appendChild(modal);

      // Click overlay ngoài modal -> đóng
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.remove();
      });

      document.body.appendChild(overlay);
    }

    window.socket.on('paintStudentEnable', (payload) => {
      try {
        const enabled = !!payload?.enabled;
        if (role === 'teacher') {
          studentsEnabled = enabled;
          studentsEnabledKnown = true;
          btnStudents.textContent = enabled ? '🔒 Tắt công cụ HS' : '🔓 Mở công cụ HS';
          return;
        }

        studentsEnabled = enabled;
        studentsEnabledKnown = true;
        if (enabled) {
          panelOpen = true;
          applyPanelVisibility();
          setActive(true);
          resizeToHost();
          renderToolUi();
          const cur = Number(getSlideNumber());
          if (Number.isFinite(cur) && cur > 0) {
            setTimeout(() => renderRemoteForSlide(cur), 0);
          }
        } else {
          setActive(false);
          applyPanelVisibility();
          renderToolUi();
        }
      } catch (_) {}
    });

    btnStudents.addEventListener('click', () => {
      if (role !== 'teacher') return;
      const next = !studentsEnabled;
      studentsEnabled = next;
      studentsEnabledKnown = true;
      btnStudents.textContent = next ? '🔒 Tắt công cụ HS' : '🔓 Mở công cụ HS';
      try { window.socket.emit('paintStudentEnableSet', { enabled: next }); } catch (_) {}
    });

    // Resize handling
    let raf = 0;
    const requestResize = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        resizeToHost();
        repositionAnnotationLayer();
      });
    };

    window.addEventListener('resize', requestResize);
    window.addEventListener('scroll', requestResize, { passive: true });

    // Polling to follow slide viewport changes and clear on slide change
    let lastSlide = Number(getSlideNumber()) || 0;
    setInterval(() => {
      const now = Number(getSlideNumber()) || 0;
      // Student: luôn resize canvas để nhận nét vẽ từ teacher (remote canvas)
      // studentsEnabled chỉ ảnh hưởng đến việc student có thể tự vẽ hay không
      const shouldResize = (role === 'student') ? true : !!isActive;
      // Follow viewport only when it matters (reduces idle CPU + lag)
      if (shouldResize) requestResize();

      // If we buffered strokes before the canvas had real size, rerender once after layout.
      // Student luôn render nét vẽ teacher
      if (role === 'student' && now > 0 && remoteNeedsRerender.has(now)) {
        if ((remoteCanvas.clientWidth || 0) > 1 && (remoteCanvas.clientHeight || 0) > 1) {
          remoteNeedsRerender.delete(now);
          renderRemoteForSlide(now);
        }
      }

      if (now !== lastSlide) {
        lastSlide = now;
        // Re-render buffered teacher strokes for the newly active slide
        // Student luôn render nét vẽ từ teacher khi chuyển slide
        if (role === 'student') {
          renderRemoteForSlide(now);
        } else {
          clearRemote();
        }
        clearLocal();
        clearLocalState(now);
        hasLocalInk = false;
        status.textContent = '';
        renderAnnotationsForSlide(now);
        renderDocLinks();
      }
    }, 500);

    // Initial layout
    resizeToHost();
    setActive(false);
    renderToolUi();
    applyPanelVisibility();
    renderCursor();

    if (role === 'teacher' && !studentsEnabledKnown) {
      btnStudents.textContent = '🔓 Mở công cụ HS';
    }
    
    // Student: render nét vẽ teacher ngay khi mount (nếu đã có buffer)
    if (role === 'student') {
      const cur = Number(getSlideNumber());
      if (Number.isFinite(cur) && cur > 0) {
        setTimeout(() => renderRemoteForSlide(cur), 100);
      }
    }
  }

  // Auto-mount after DOM ready (with retry because student.html loads this module before window.socket exists)
  function boot(attempt) {
    const tries = Number(attempt) || 0;
    const { role, getSlideNumber } = safeGetConfig();
    const ok = !!role && typeof getSlideNumber === 'function' && !!window.socket;
    if (!ok) {
      if (tries >= 40) {
        console.warn('[PaintTool] Unable to mount (missing config or socket)');
        return;
      }
      setTimeout(() => boot(tries + 1), 250);
      return;
    }
    try { mount(); } catch (e) { console.warn('[PaintTool] mount failed', e); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => boot(0));
  } else {
    boot(0);
  }
})();
