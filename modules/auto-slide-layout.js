(function () {
  'use strict';

  const STYLE_ID = 'auto-slide-layout-styles-v1';
  const LS_ENABLED = 'autoSlideLayout.enabled';
  const LS_MEDIA_SIDE = 'autoSlideLayout.mediaSide';

  const state = {
    enabled: true,
    mediaSide: 'auto' // auto | left | right
  };

  function normalizeMediaSide(v) {
    const s = String(v || '').toLowerCase();
    return (s === 'left' || s === 'right') ? s : 'auto';
  }

  function applyMediaSideClasses(root) {
    if (!root) return;
    const main = root.querySelector('.asl-main');
    if (!main) return;
    const hasMedia = main.classList.contains('asl-has-media');
    main.classList.remove('asl-media-left');
    main.classList.remove('asl-media-right');
    main.classList.remove('asl-auto-side');
    if (!hasMedia) return;

    let mediaSide = normalizeMediaSide(state.mediaSide);
    if (mediaSide === 'right') main.classList.add('asl-media-right');
    else if (mediaSide === 'left') main.classList.add('asl-media-left');
  }

  function getMediaAspectFromRoot(root) {
    try {
      const mediaScale = root ? root.querySelector('.asl-media-scale') : null;
      if (!mediaScale) return null;

      const img = mediaScale.querySelector('img');
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        return img.naturalWidth / img.naturalHeight;
      }

      const video = mediaScale.querySelector('video');
      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        return video.videoWidth / video.videoHeight;
      }

      const iframe = mediaScale.querySelector('iframe');
      if (iframe && isVideoIframe(iframe)) {
        return 16 / 9;
      }
    } catch (_) {}
    return null;
  }

  function applyAutoMediaDecision(root) {
    try {
      if (!root) return;
      const main = root.querySelector('.asl-main');
      if (!main || !main.classList.contains('asl-has-media')) return;

      // Forced left/right takes precedence.
      if (normalizeMediaSide(state.mediaSide) !== 'auto') {
        main.classList.remove('asl-auto-side');
        return;
      }

      const aspect = getMediaAspectFromRoot(root);
      if (!Number.isFinite(aspect) || aspect <= 0) {
        main.classList.remove('asl-auto-side');
        return;
      }

      // Portrait-ish media: side-by-side uses the slide space better.
      const shouldSide = aspect <= 0.95;
      if (shouldSide) main.classList.add('asl-auto-side');
      else main.classList.remove('asl-auto-side');
    } catch (_) {}
  }

  function isInteractiveType(questionType) {
    const t = String(questionType || '').trim().toLowerCase();
    // Các type có tương tác kéo/thả/nhập liệu phức tạp thường bị lệch khi scale bằng transform.
    return t === 'fill' || t === 'fillkeotha' || t === 'sort' || t === 'sapxepcau' || t === 'ghepnoi' || t === 'ghephinh';
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .asl-root{display:flex;flex-direction:column;height:100%;width:100%;}
      .asl-title{flex:0 0 auto;padding:12px 16px 10px 16px;text-align:center;overflow:hidden;}
      .asl-title-fit{height:100%;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;}
      .asl-title-scale{transform-origin:top left;display:flex;align-items:center;justify-content:center;}
      .asl-title-inner{font-size:clamp(28px,4.2vw,54px);font-weight:1000;line-height:1.15;text-transform:uppercase;letter-spacing:0.03em;display:inline-block;padding:10px 14px;border-radius:14px;}
      .asl-title-inner > *{margin:0;text-align:center !important;}
      .asl-title-inner p{font-weight:800;}
      /* Ensure title is always large even if original element had inline font-size */
      .asl-title-inner h1,.asl-title-inner h2,.asl-title-inner h3,.asl-title-inner p,.asl-title-inner div,.asl-title-inner span,.asl-title-inner strong{font-size:inherit !important;line-height:inherit !important;}

      /* Title background by mode for contrast */
      .asl-root[data-asl-mode="teacher"] .asl-title-inner{background:rgba(255, 255, 255, 0.55);color:#e2e8f0;border:1px solid rgba(226,232,240,0.16);}
      .asl-root[data-asl-mode="student"] .asl-title-inner{background:rgba(255, 255, 255, 0.55);color:inherit;border:1px solid rgba(15,23,42,0.10);}

      .asl-main{flex:1 1 auto;min-height:0;display:grid;gap:16px;padding:0 16px 16px 16px;}
      .asl-main.asl-no-media{grid-template-columns:1fr;}
      /* Default when media exists: vertical (top-to-bottom). */
      .asl-main.asl-has-media{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) minmax(0,1fr);}
      /* Auto mode may switch to side-by-side for tall media. */
      .asl-main.asl-has-media.asl-auto-side{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:unset;}
      /* Optional side-by-side when user forces left/right. */
      .asl-main.asl-has-media.asl-media-left{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:unset;}
      .asl-main.asl-has-media.asl-media-right{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:unset;}

      .asl-media{min-height:0;overflow:hidden;}
      .asl-media-fit{height:100%;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;}
      .asl-media-scale{transform-origin:top left;display:flex;align-items:center;justify-content:center;height:100%;width:100%;}
      .asl-media-scale > *{max-width:100%;max-height:100%;}
      .asl-media-scale img,.asl-media-scale video{width:100% !important;height:100% !important;max-width:100% !important;max-height:100% !important;object-fit:contain;display:block;}
      .asl-media-scale iframe{max-width:100% !important;max-height:100% !important;}

      .asl-body{min-height:0;overflow:hidden;}
      .asl-body-fit{height:100%;width:100%;overflow:hidden;}
      .asl-body-scale{transform-origin:top left;font-size:32px;line-height:1.55;}

      /* If slide already uses its own two-column templates, keep them readable */
      .asl-root .slide-info-template{width:100%;}

      @media (max-width: 900px){
        .asl-main.asl-has-media{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) minmax(0,1fr);}
        .asl-main.asl-has-media.asl-auto-side{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) minmax(0,1fr);}
        .asl-main.asl-has-media.asl-media-left{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) minmax(0,1fr);}
        .asl-main.asl-has-media.asl-media-right{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) minmax(0,1fr);}
      }
    `;
    document.head.appendChild(style);
  }

  function loadState() {
    try {
      const enabledRaw = localStorage.getItem(LS_ENABLED);
      if (enabledRaw !== null) state.enabled = enabledRaw === '1';
      const sideRaw = localStorage.getItem(LS_MEDIA_SIDE);
      state.mediaSide = normalizeMediaSide(sideRaw);
    } catch (_) {
      // ignore
    }
  }

  function saveState() {
    try {
      localStorage.setItem(LS_ENABLED, state.enabled ? '1' : '0');
      localStorage.setItem(LS_MEDIA_SIDE, String(state.mediaSide || 'auto'));
    } catch (_) {
      // ignore
    }
  }

  function isElement(el) {
    return !!(el && el.nodeType === 1);
  }

  function isSkippableType(questionType) {
    const t = String(questionType || '').trim().toLowerCase();
    // Title has its own dedicated full-screen rendering.
    // Mindmap/master have custom rendering & interactions.
    // Essay/upload have their own custom layout (teacher/student) and should not be auto-wrapped.
    // Question types (choice, multiple, boolean, fill, etc.) use SlideRenderers với layout riêng
    const skipTypes = [
      'mindmap', 'master', 'title', 'essay', 'upload',
      'choice', 'tracnghiem', 'multiple', 'boolean', 'truefalse',
      'fill', 'nhaplieu', 'fillkeotha', 'hoanvi',
      'sort', 'sapxepcau', 'ghepnoi', 'noighep', 'ghephinh',
      'quantam', 'wordcloud', 'binhchonsao', 'starvote', 'peergrade', 'rubric'
    ];
    return skipTypes.includes(t);
  }

  function findTitleCandidate(slideEl) {
    const kids = Array.from(slideEl.children).filter(isElement);
    for (const el of kids) {
      if (el.classList.contains('asl-root')) return null;
      if (el.matches('h1,h2,h3')) return el;
      if (el.matches('p')) {
        const text = (el.textContent || '').trim();
        const strong = el.querySelector('strong');
        if (strong || (text && text.length <= 200)) return el;
      }
      if (el.matches('div.detail-body')) {
        const text = (el.textContent || '').trim();
        if (text) return el;
      }
    }
    return null;
  }

  function findMediaBlock(slideEl) {
    const qurl = slideEl.querySelector('.question-url');
    if (qurl) {
      // Only treat as media if it really contains an embeddable element
      if (qurl.querySelector('img,video,iframe,audio')) return qurl;
    }

    const detailImg = slideEl.querySelector('.detail-img');
    if (detailImg) {
      if (detailImg.querySelector('img,video,iframe,audio')) return detailImg;
    }

    return null;
  }

  const observers = new WeakMap();

  function disconnectObserver(root) {
    const entry = observers.get(root);
    if (entry && entry.observer) {
      try { entry.observer.disconnect(); } catch (_) {}
    }
    observers.delete(root);
  }

  function fitScale(fit, scaleEl, limits) {
    if (!fit || !scaleEl) return;
    const maxUp = Number.isFinite(limits?.maxUp) ? limits.maxUp : 1.35;
    const minDown = Number.isFinite(limits?.minDown) ? limits.minDown : 0.55;

    // Reset
    scaleEl.style.transform = 'translate(0px, 0px) scale(1)';

    const availW = fit.clientWidth;
    const availH = fit.clientHeight;
    if (!availW || !availH) return;

    const contentW = Math.max(1, scaleEl.scrollWidth);
    const contentH = Math.max(1, scaleEl.scrollHeight);

    const sW = availW / contentW;
    const sH = availH / contentH;
    let s = Math.min(sW, sH);

    if (s > 1) s = Math.min(s, maxUp);
    s = Math.max(minDown, Math.min(s, s > 1 ? s : 1));

    // If content is small, try to upscale a bit to fill
    if (contentH < availH * 0.75 && contentW < availW * 0.75) {
      const up = Math.min(maxUp, Math.min(sW, sH));
      s = Math.max(s, up);
    }

    const scaledW = contentW * s;
    const scaledH = contentH * s;
    const tx = Math.max(0, Math.round((availW - scaledW) / 2));
    const ty = Math.max(0, Math.round((availH - scaledH) / 2));

    // Keep translation unscaled: translate AFTER scale (CSS transforms apply right-to-left).
    scaleEl.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
  }

  function fitFontSize(fit, el, limits) {
    if (!fit || !el) return;
    const minPx = Number.isFinite(limits?.minPx) ? limits.minPx : 18;
    const maxPx = Number.isFinite(limits?.maxPx) ? limits.maxPx : 40;
    const basePx = Number.isFinite(limits?.basePx) ? limits.basePx : 32;

    // Reset transform scaling to avoid pointer offset issues
    el.style.transform = 'scale(1)';

    const availW = fit.clientWidth;
    const availH = fit.clientHeight;
    if (!availW || !availH) return;

    const fitsAt = (px) => {
      el.style.fontSize = px + 'px';
      const w = Math.max(1, el.scrollWidth);
      const h = Math.max(1, el.scrollHeight);
      return w <= availW && h <= availH;
    };

    let low = minPx;
    let high = maxPx;
    let best = minPx;

    if (fitsAt(basePx)) {
      best = basePx;
      low = basePx;
    } else {
      high = basePx;
    }

    for (let i = 0; i < 14; i++) {
      const mid = Math.floor((low + high) / 2);
      if (fitsAt(mid)) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    el.style.fontSize = best + 'px';
  }

  function isVideoIframe(iframe) {
    if (!iframe) return false;
    const src = String(iframe.getAttribute('src') || '').toLowerCase();
    if (!src) return false;

    // Exclude document viewers
    if (src.includes('.pdf')) return false;
    if (src.includes('docs.google.com/gview')) return false;
    if (src.includes('officeapps')) return false;
    if (src.includes('view.officeapps')) return false;
    if (src.includes('microsoft.com')) {
      // crude but avoids breaking Office embeds
      if (src.includes('office') || src.includes('view')) return false;
    }

    // Positive signals
    if (iframe.hasAttribute('allowfullscreen')) return true;
    if (src.includes('youtube.com') || src.includes('youtu.be')) return true;
    if (src.includes('player.vimeo.com')) return true;
    if (src.includes('/embed')) return true;
    if (src.includes('/video/')) return true;
    if (src.includes('player')) return true;
    return false;
  }

  function fitVideoIframes(root) {
    const fit = root ? root.querySelector('.asl-media-fit') : null;
    const scaleEl = root ? root.querySelector('.asl-media-scale') : null;
    if (!fit || !scaleEl) return;

    const availW = fit.clientWidth;
    const availH = fit.clientHeight;
    if (!availW || !availH) return;

    const iframes = Array.from(scaleEl.querySelectorAll('iframe'));
    for (const iframe of iframes) {
      if (!isVideoIframe(iframe)) {
        // Reset any previous sizing we applied
        iframe.style.width = '';
        iframe.style.height = '';
        iframe.style.maxWidth = '100%';
        iframe.style.maxHeight = '100%';
        continue;
      }

      const aspect = 16 / 9;
      const byW = { w: availW, h: availW / aspect };
      const byH = { w: availH * aspect, h: availH };
      const use = (byW.h <= availH) ? byW : byH;

      iframe.style.width = Math.floor(use.w) + 'px';
      iframe.style.height = Math.floor(use.h) + 'px';
      iframe.style.maxWidth = '100%';
      iframe.style.maxHeight = '100%';
      iframe.style.border = iframe.style.border || '0';
      iframe.style.display = 'block';
    }
  }

  function fitAllScale(root) {
    if (!root) return;
    const mode = String(root.getAttribute('data-asl-mode') || '').toLowerCase();
    const interactive = root.getAttribute('data-asl-interactive') === '1';
    const qtype = String(root.getAttribute('data-asl-qtype') || '').toLowerCase();
    const isInfoLike = (qtype === 'info' || qtype === 'content');

    // Keep embedded videos correctly proportioned inside media column.
    // (Important before transform scaling, so scrollWidth/scrollHeight reflect the correct box.)
    fitVideoIframes(root);

    // Auto-pick vertical vs side-by-side (when mediaSide=auto)
    applyAutoMediaDecision(root);

    // Title: keep prominent but shrink if very long.
    // Teacher preview needs more upscaling to visually fill 16:9.
    const titleLimits = (mode === 'student' && interactive)
      ? { maxUp: 1.0, minDown: 1.0 }
      : (mode === 'teacher' ? { maxUp: 1.30, minDown: 0.70 } : { maxUp: 1.30, minDown: 0.70 });

    // On student interactive slides, avoid transform scaling to reduce drag/drop offset issues.
    const bodyLimits = (mode === 'student' && interactive)
      ? { maxUp: 1.0, minDown: 1.0 }
      : (mode === 'teacher'
        ? (isInfoLike ? { maxUp: 2.2, minDown: 0.55 } : { maxUp: 2.0, minDown: 0.55 })
        : (isInfoLike ? { maxUp: 1.8, minDown: 0.55 } : { maxUp: 2.0, minDown: 0.55 }));
    // Media: contain-only to avoid cropping; allow upscaling for small images/videos to better fill the frame.
    const mediaLimits = (mode === 'student' && interactive) ? { maxUp: 2.5, minDown: 1.0 } : { maxUp: 2.5, minDown: 0.55 };

    fitScale(root.querySelector('.asl-title-fit'), root.querySelector('.asl-title-scale'), titleLimits);

    const bodyFit = root.querySelector('.asl-body-fit');
    const bodyScale = root.querySelector('.asl-body-scale');
    if (mode === 'student' && interactive) {
      // Safer than transform-scaling for drag/drop: adjust font-size to fit.
      fitFontSize(bodyFit, bodyScale, { minPx: 18, maxPx: 42, basePx: 30 });
    } else {
      fitScale(bodyFit, bodyScale, bodyLimits);
    }

    fitScale(root.querySelector('.asl-media-fit'), root.querySelector('.asl-media-scale'), mediaLimits);
  }

  function scheduleFit(root) {
    if (!root) return;
    const entry = observers.get(root) || {};
    if (entry.raf) return;
    entry.raf = requestAnimationFrame(() => {
      entry.raf = 0;
      fitAllScale(root);
    });
    observers.set(root, entry);
  }

  function setupAutoFit(root) {
    if (!root || !('ResizeObserver' in window)) return;
    disconnectObserver(root);

    const observer = new ResizeObserver(() => scheduleFit(root));
    observer.observe(root);

    const fit = root.querySelector('.asl-body-fit');
    if (fit) observer.observe(fit);

    const mediaFit = root.querySelector('.asl-media-fit');
    if (mediaFit) observer.observe(mediaFit);

    observers.set(root, { observer, raf: 0 });

    // Media may load after initial render; re-fit when it does.
    try {
      const imgs = Array.from(root.querySelectorAll('.asl-media-scale img'));
      for (const img of imgs) {
        img.addEventListener('load', () => scheduleFit(root), { passive: true });
        img.addEventListener('error', () => scheduleFit(root), { passive: true });
      }
      const videos = Array.from(root.querySelectorAll('.asl-media-scale video'));
      for (const v of videos) {
        v.addEventListener('loadedmetadata', () => scheduleFit(root), { passive: true });
        v.addEventListener('loadeddata', () => scheduleFit(root), { passive: true });
      }
    } catch (_) {}

    scheduleFit(root);
  }

  function applyToSlideElement(slideEl, opts) {
    ensureStyles();
    loadState();

    if (!isElement(slideEl)) return;

    const questionType = opts && opts.questionType;
    const mode = String((opts && opts.mode) || '').toLowerCase();
    const force = !!(opts && opts.force);

    if (!force) {
      if (!state.enabled) return;
      if (isSkippableType(questionType)) return;
    }

    // Avoid double-wrapping
    if (slideEl.querySelector(':scope > .asl-root')) {
      const root = slideEl.querySelector(':scope > .asl-root');
      if (root) {
        // Settings may change at runtime; keep classes in sync.
        applyMediaSideClasses(root);
        setupAutoFit(root);
      }
      return;
    }

    const hasInfoTemplate = !!slideEl.querySelector('.slide-info-template');
    const isInfoLike = ['info', 'content'].includes(String(questionType || '').trim().toLowerCase());

    // SlideInfor (PowerPoint-like) uses its own 16:9 stage + auto-fit.
    // Do NOT wrap it with ASL, otherwise transforms/layout can break sizing
    // and cause blank/overflow on some browsers.
    if (String(questionType || '').trim().toLowerCase() === 'info') {
      const hasSlideInforStage = !!slideEl.querySelector('.sli-stage, [data-sli-stage="1"], .sli-fit');
      const hasSlideInforHost = !!slideEl.querySelector('[id^="sliStudentHost"], [id^="sliTeacherHost"], #slideInforPreviewHost');
      if (hasSlideInforStage || hasSlideInforHost) {
        return;
      }
    }

    const titleEl = findTitleCandidate(slideEl);
    const mediaEl = (hasInfoTemplate || isInfoLike) ? null : findMediaBlock(slideEl);

    const allChildren = Array.from(slideEl.childNodes);

    const root = document.createElement('div');
    root.className = 'asl-root';
    root.setAttribute('data-asl-mode', mode || '');
    root.setAttribute('data-asl-interactive', (isInteractiveType(questionType) ? '1' : '0'));
    root.setAttribute('data-asl-qtype', String(questionType || ''));

    const titleWrap = document.createElement('div');
    titleWrap.className = 'asl-title';

    const titleFit = document.createElement('div');
    titleFit.className = 'asl-title-fit';
    const titleScale = document.createElement('div');
    titleScale.className = 'asl-title-scale';

    const titleInner = document.createElement('div');
    titleInner.className = 'asl-title-inner';

    if (titleEl) {
      titleInner.appendChild(titleEl);
    }
    titleScale.appendChild(titleInner);
    titleFit.appendChild(titleScale);
    titleWrap.appendChild(titleFit);

    const main = document.createElement('div');

    let mediaSide = normalizeMediaSide(state.mediaSide);

    const hasMedia = !!mediaEl;
    main.className = 'asl-main ' + (hasMedia ? 'asl-has-media' : 'asl-no-media');

    if (hasMedia) {
      if (mediaSide === 'right') main.classList.add('asl-media-right');
      else if (mediaSide === 'left') main.classList.add('asl-media-left');
    }

    const mediaCol = document.createElement('div');
    mediaCol.className = 'asl-media';

    const mediaFit = document.createElement('div');
    mediaFit.className = 'asl-media-fit';
    const mediaScale = document.createElement('div');
    mediaScale.className = 'asl-media-scale';
    mediaFit.appendChild(mediaScale);
    mediaCol.appendChild(mediaFit);

    const bodyCol = document.createElement('div');
    bodyCol.className = 'asl-body';
    const bodyFit = document.createElement('div');
    bodyFit.className = 'asl-body-fit';
    const bodyScale = document.createElement('div');
    bodyScale.className = 'asl-body-scale';

    bodyFit.appendChild(bodyScale);
    bodyCol.appendChild(bodyFit);

    // Move remaining nodes into bodyScale (except title/media)
    for (const node of allChildren) {
      if (node === root) continue;
      if (node === titleEl) continue;
      if (node === mediaEl) continue;
      bodyScale.appendChild(node);
    }

    // If no title candidate found, keep title bar minimal but still present
    if (!titleEl) {
      titleWrap.style.display = 'none';
    }

    if (hasMedia) {
      mediaScale.appendChild(mediaEl);
      if (mediaSide === 'right') {
        main.appendChild(bodyCol);
        main.appendChild(mediaCol);
      } else {
        // auto(vertical) + left both place media first
        main.appendChild(mediaCol);
        main.appendChild(bodyCol);
      }
    } else {
      main.appendChild(bodyCol);
    }

    root.appendChild(titleWrap);
    root.appendChild(main);

    // Clear and re-append
    slideEl.innerHTML = '';
    slideEl.appendChild(root);

    // Reduce scrollbars inside slide canvas when using auto layout
    // For interactive student slides, allow scrolling to avoid transform-scale drag/drop issues.
    try {
      if (mode === 'student' && isInteractiveType(questionType)) {
        slideEl.style.overflow = 'auto';
      } else {
        slideEl.style.overflow = 'hidden';
      }
    } catch (_) {}

    setupAutoFit(root);
  }

  function unapplyFromSlideElement(slideEl) {
    if (!isElement(slideEl)) return;
    const root = slideEl.querySelector(':scope > .asl-root');
    if (!root) return;

    const titleInner = root.querySelector('.asl-title-inner');
    const mediaScale = root.querySelector('.asl-media-scale');
    const bodyScale = root.querySelector('.asl-body-scale');

    const restored = [];
    if (titleInner) {
      const titleKids = Array.from(titleInner.childNodes);
      for (const n of titleKids) restored.push(n);
    }
    if (mediaScale) {
      const mediaKids = Array.from(mediaScale.childNodes);
      for (const n of mediaKids) restored.push(n);
    }
    if (bodyScale) {
      const bodyKids = Array.from(bodyScale.childNodes);
      for (const n of bodyKids) restored.push(n);
    }

    disconnectObserver(root);

    slideEl.innerHTML = '';
    for (const n of restored) slideEl.appendChild(n);

    try { slideEl.style.overflow = ''; } catch (_) {}
  }

  function setState(next) {
    if (!next || typeof next !== 'object') return { ...state };
    if (typeof next.enabled === 'boolean') state.enabled = next.enabled;
    if (next.mediaSide != null) state.mediaSide = normalizeMediaSide(next.mediaSide);
    saveState();
    return { ...state };
  }

  function mount(hostId, opts) {
    ensureStyles();
    loadState();

    const host = document.getElementById(hostId);
    if (!host) return;

    const onChange = (opts && typeof opts.onChange === 'function') ? opts.onChange : null;

    host.innerHTML = `
      <div style="margin-top:10px; padding:10px; border:1px solid #e2e8f0; border-radius:10px; background:#ffffff;">
        <div style="font-weight:900; font-size:13px; color:#0f172a; margin-bottom:8px;">🧩 Hiển thị mặc định</div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          <label style="display:flex; gap:8px; align-items:center; font-weight:700; font-size:13px; color:#334155;">
            <input id="aslEnabled" type="checkbox" ${state.enabled ? 'checked' : ''} />
            Bật
          </label>

          <label style="display:flex; gap:8px; align-items:center; font-weight:700; font-size:13px; color:#334155;">
            Media
            <select id="aslMediaSide" style="padding:6px 8px; border:1px solid #cbd5e1; border-radius:8px; font-weight:800;">
              <option value="auto" ${state.mediaSide === 'auto' ? 'selected' : ''}>Tự động</option>
              <option value="left" ${state.mediaSide === 'left' ? 'selected' : ''}>Trái</option>
              <option value="right" ${state.mediaSide === 'right' ? 'selected' : ''}>Phải</option>
            </select>
          </label>
        </div>
      </div>
    `;

    const enabledEl = host.querySelector('#aslEnabled');
    const sideEl = host.querySelector('#aslMediaSide');

    if (enabledEl) {
      enabledEl.addEventListener('change', () => {
        state.enabled = !!enabledEl.checked;
        saveState();
        if (onChange) onChange({ ...state });
      });
    }

    if (sideEl) {
      sideEl.addEventListener('change', () => {
        const v = String(sideEl.value || 'auto');
        state.mediaSide = (v === 'left' || v === 'right') ? v : 'auto';
        saveState();
        if (onChange) onChange({ ...state });
      });
    }
  }

  window.AutoSlideLayout = {
    mount,
    applyToSlideElement,
    unapplyFromSlideElement,
    setState,
    getState: () => ({ ...state })
  };
})();
