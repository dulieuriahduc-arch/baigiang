/**
 * Slide Infor Tool: Chèn câu hỏi trắc nghiệm (choice / multiple) vào canvas.
 * - Tạo 5 text element (1 prompt + 4 đáp án A-D) sửa trực tiếp.
 * - Auto-fit font: max 200 cho tiêu đề, max 150 cho đáp án.
 * - 4 layout pixel-perfect cho 1920×1080.
 * - Context tool Row 2: Mẫu TN + Đáp án đúng + Cỡ chữ.
 * - Highlight vừa đủ cho tools câu hỏi.
 */
(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  // ═══════════════════ Constants ═══════════════════

  const Q_TYPES = [
    { value: 'choice',   label: 'Trắc nghiệm (1 đáp án)', icon: '📋' },
    { value: 'multiple', label: 'Trắc nghiệm (nhiều đáp án)', icon: '☑️' },
    { value: 'boolean',  label: 'Đúng / Sai', icon: '✅' },
    { value: 'fillblank', label: 'Điền khuyết', icon: '✏️' },
    { value: 'sort',     label: 'Sắp xếp', icon: '🔢' },
    { value: 'ghepnoi',  label: 'Ghép nối', icon: '🔗' },
    { value: 'essay',    label: 'Tự luận', icon: '📝' },
  ];

  const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const OPT_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];
  const FILLBLANK_DEFAULT_PROMPT_HTML = 'Nhập câu hỏi ở đây.';
  const DEF_FONT_PROMPT = 100;
  const DEF_FONT_OPTION = 55;
  const MAX_FONT_PROMPT = 200;
  const MAX_FONT_OPTION = 150;
  const M = 80; // margin xung quanh stage (phải > safeArea.top = 60)
  const G = 20; // khoảng cách giữa các ô

  const STYLE_NORMAL  = { bg: '#f1f5f9', stroke: '#94a3b8', strokeWidth: 2 };
  const STYLE_CORRECT = { bg: '#dcfce7', stroke: '#16a34a', strokeWidth: 3 };

  const ICON_Q = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
  const ICON_LAYOUT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>`;

  // ═══════════════════ CSS inject — highlight câu hỏi ═══════════════════

  const css = document.createElement('style');
  css.textContent = [
    '.sli-toolbtn.sli-q-hl{background:#eff6ff;border-color:#93c5fd;color:#1d4ed8;}',
    '.sli-toolbtn.sli-q-hl .sli-toollabel{color:#1d4ed8;}',
    '.sli-toolbtn.sli-q-hl:hover{background:#dbeafe;border-color:#60a5fa;}',
    '.sli-toolbtn.sli-q-active{background:#dbeafe;border-color:#3b82f6;color:#1e40af;box-shadow:0 0 0 2px #bfdbfe;}',
    '.sli-toolbtn.sli-q-active .sli-toollabel{color:#1e40af;}'
  ].join('\n');
  document.head.appendChild(css);

  // ═══════════════════ Helpers ═══════════════════

  function qBundleId() { return 'qb_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4); }
  function stripHtml(s) { return String(s || '').replace(/<[^>]*>/g, ''); }
  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function deepClone(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch { return null; }
  }

  function normalizeFillBlankPromptHtml(html) {
    const raw = String(html || '').trim();
    if (!raw) return FILLBLANK_DEFAULT_PROMPT_HTML;

    const plain = stripHtml(raw).replace(/\s+/g, ' ').trim().toLowerCase();
    const isLegacyTemplate = plain.includes('nhập câu hỏi ở đây') && plain.includes('tạo khuyết') && plain.includes('trên thanh công cụ');
    if (isLegacyTemplate) return FILLBLANK_DEFAULT_PROMPT_HTML;

    return raw;
  }

  function normalizeOptionValues(v) {
    if (Array.isArray(v)) return v.map(x => String(x || '').trim()).filter(Boolean);
    return String(v || '')
      .split(/\r?\n/)
      .map(x => String(x || '').trim())
      .filter(Boolean);
  }

  function extractOptionText(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html || '');
    const text = String(div.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return '';
    const m = text.match(/^(?:[A-H]|\d+)\.\s*(.+)$/);
    return (m && m[1]) ? String(m[1]).trim() : text;
  }

  function isPlaceholderPromptHtml(html) {
    const t = stripHtml(html).replace(/\s+/g, ' ').trim().toLowerCase();
    if (!t) return true;
    return t === 'nội dung câu hỏi'
      || t === 'sắp xếp theo thứ tự đúng'
      || t.indexOf('nhập câu hỏi ở đây') >= 0;
  }

  function htmlFromText(text, makeBold) {
    const safe = escapeHtml(String(text || '').trim()).replace(/\n/g, '<br>');
    if (!safe) return makeBold ? '<b>Nội dung câu hỏi</b>' : 'Nội dung câu hỏi';
    return makeBold ? `<b>${safe}</b>` : safe;
  }

  function getQuestionElement(design, bundleId) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const bid = String(bundleId || '');
    if (bid) return els.find(e => e.type === 'question' && String(e.bundleId || '') === bid) || null;
    return els.find(e => e.type === 'question') || null;
  }

  function findQuestionBlock(design) {
    const bundle = findBundle(design);
    if (bundle) {
      return Object.assign({ questionEl: getQuestionElement(design, bundle.bundleId) }, bundle);
    }
    const qEl = getQuestionElement(design, '');
    if (!qEl) return null;
    const q = (qEl.q && typeof qEl.q === 'object') ? qEl.q : {};
    return {
      prompt: null,
      options: [],
      media: null,
      bundleId: String(qEl.bundleId || ''),
      qtype: String(q.type || qEl.questionType || 'choice'),
      questionEl: qEl
    };
  }

  function removeQuestionBlock(design, block) {
    if (!design || !Array.isArray(design.elements) || !block) return;
    const bid = String(block.bundleId || '');
    if (bid) {
      design.elements = design.elements.filter(el => String(el?.bundleId || '') !== bid);
      return;
    }
    const ids = new Set([
      String(block.prompt?.id || ''),
      String(block.questionEl?.id || '')
    ].filter(Boolean));
    if (!ids.size) return;
    design.elements = design.elements.filter(el => !ids.has(String(el?.id || '')));
  }

  function extractExistingQuestionState(design) {
    const block = findQuestionBlock(design);
    if (!block) return null;

    const carried = deepClone((block.prompt?.style && typeof block.prompt.style._qCarry === 'object') ? block.prompt.style._qCarry : null) || {};
    const qData = Object.assign(
      {},
      carried,
      deepClone((block.questionEl && block.questionEl.q && typeof block.questionEl.q === 'object') ? block.questionEl.q : { type: block.qtype }) || { type: block.qtype }
    );
    const promptHtml = String(block.prompt?.html || '').trim();
    const options = Array.isArray(block.options) && block.options.length
      ? block.options.map(opt => extractOptionText(opt.html || ''))
      : normalizeOptionValues(qData.options);

    if (!qData.text && promptHtml && !isPlaceholderPromptHtml(promptHtml)) {
      qData.text = stripHtml(promptHtml).trim();
    }
    if (options.length) qData.options = options.slice();

    if (block.qtype === 'choice') {
      const correctIdx = block.options.findIndex(opt => !!opt.style?._qCorrect);
      qData.answer = correctIdx >= 0 ? correctIdx : 0;
    } else if (block.qtype === 'multiple') {
      qData.answer = block.options
        .map((opt, idx) => opt.style?._qCorrect ? idx : -1)
        .filter(idx => idx >= 0);
    } else if (block.qtype === 'boolean') {
      const falseIdx = block.options.findIndex(opt => !!opt.style?._qCorrect && String(opt.style?._qLabel || '').trim().toLowerCase() === 'sai');
      qData.answer = falseIdx >= 0 ? false : true;
    } else if (block.qtype === 'sort' && options.length) {
      qData.options = options.slice();
      qData.answer = options.join('\n');
    }

    if (block.prompt?.style?._qType === 'fillblank' && block.prompt?.style?._qData && !qData._qData) {
      qData._qData = deepClone(block.prompt.style._qData) || { mode: 'select', distractors: [] };
    }

    return {
      block,
      qtype: block.qtype,
      promptHtml,
      qData,
      layout: String(block.prompt?.style?._qLayout || ''),
      mediaUrl: String(block.media?.url || '')
    };
  }

  function getStatePromptHtml(state, fallbackText) {
    const promptHtml = String(state?.promptHtml || '').trim();
    if (promptHtml && !isPlaceholderPromptHtml(promptHtml)) return promptHtml;
    const text = String(state?.qData?.text || '').trim() || String(fallbackText || '').trim();
    return htmlFromText(text || 'Nội dung câu hỏi', true);
  }

  function clampIndex(value, maxExclusive) {
    const n = Math.trunc(Number(value));
    if (!Number.isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n >= maxExclusive) return Math.max(0, maxExclusive - 1);
    return n;
  }

  function normalizeAnswerIndices(answer, maxExclusive) {
    const arr = Array.isArray(answer) ? answer : [answer];
    return Array.from(new Set(arr
      .map(v => Math.trunc(Number(v)))
      .filter(v => Number.isFinite(v) && v >= 0 && v < maxExclusive)));
  }

  function setBundleOptionCount(ctx, desiredCount, silent) {
    let bundle = findBundle(ctx.design);
    let target = Math.max(2, Math.min(Number(desiredCount) || 0, bundle?.qtype === 'sort' ? SORT_LABELS.length : LABELS.length));
    while (bundle && bundle.options.length < target) {
      addOptionToBundle(ctx, true);
      bundle = findBundle(ctx.design);
    }
    while (bundle && bundle.options.length > target) {
      removeLastOption(ctx, true);
      bundle = findBundle(ctx.design);
    }
    if (!silent) ctx.notifyUiChanged(false);
  }

  function isQuestionLayoutName(name) {
    return ['right-panel', 'left-panel', 'top-2x2', 'top-inline-4', 'top-stack', 'media-stack', 'media-inline', 'media-top', 'prompt-full'].includes(String(name || ''));
  }

  function isSortLayoutName(name) {
    return ['sort-horizontal', 'sort-vertical', 'sort-word'].includes(String(name || ''));
  }

  function applyBundleQuestionState(ctx, qtype, state) {
    const design = ctx.design;
    const promptHtml = getStatePromptHtml(state, qtype === 'sort' ? 'Sắp xếp theo thứ tự đúng' : 'Nội dung câu hỏi');
    const layout = qtype === 'sort'
      ? (isSortLayoutName(state?.layout) ? state.layout : 'sort-horizontal')
      : (isQuestionLayoutName(state?.layout) ? state.layout : (qtype === 'boolean' ? 'media-inline' : 'top-2x2'));

    const rawOptions = (qtype === 'sort')
      ? (normalizeOptionValues(state?.qData?.options).length ? normalizeOptionValues(state?.qData?.options) : normalizeOptionValues(state?.qData?.answer))
      : normalizeOptionValues(state?.qData?.options);
    const desiredOptions = rawOptions.length ? rawOptions.slice() : null;

    if (qtype !== 'boolean' && desiredOptions && desiredOptions.length >= 2) {
      setBundleOptionCount(ctx, desiredOptions.length, true);
    }

    const bundle = findBundle(design);
    if (!bundle) return;
    bundle.prompt.html = promptHtml;
    bundle.prompt.style._qType = qtype;
    if (bundle.media && state?.mediaUrl) bundle.media.url = state.mediaUrl;

    if (qtype === 'sort') {
      const items = desiredOptions && desiredOptions.length >= 2 ? desiredOptions : bundle.options.map((opt, idx) => extractOptionText(opt.html || '') || `Mục ${idx + 1}`);
      bundle.options.forEach((opt, idx) => {
        const lbl = SORT_LABELS[idx] || String(idx + 1);
        const clr = SORT_COLORS[idx] || SORT_COLORS[0];
        opt.html = `<span style="font-weight:900;color:${clr};margin-right:8px;">${lbl}.</span> ${escapeHtml(items[idx] || `Mục ${lbl}`)}`;
        Object.assign(opt.style, { _qIdx: idx, _qLabel: lbl, _qCorrect: false });
      });
      bundle.prompt.style._qCarry = deepClone(state?.qData) || { type: qtype };
      applySortLayout(design, layout);
      return;
    }

    if (qtype === 'boolean') {
      const correct = state?.qData?.answer === false ? 1 : 0;
      bundle.options.forEach((opt, idx) => applyCorrectStyle(opt, idx === correct));
      bundle.prompt.style._qCarry = deepClone(state?.qData) || { type: qtype };
      applyQuestionLayout(design, layout);
      return;
    }

    const optionTexts = desiredOptions && desiredOptions.length >= 2
      ? desiredOptions
      : bundle.options.map((opt, idx) => extractOptionText(opt.html || '') || `Đáp án ${LABELS[idx] || (idx + 1)}`);
    const correctSet = qtype === 'multiple'
      ? new Set(normalizeAnswerIndices(state?.qData?.answer, optionTexts.length))
      : new Set([clampIndex(state?.qData?.answer, optionTexts.length)]);

    bundle.options.forEach((opt, idx) => {
      const lbl = LABELS[idx] || String(idx + 1);
      const clr = OPT_COLORS[idx] || OPT_COLORS[0];
      opt.html = `<span style="font-weight:900;color:${clr};margin-right:8px;">${lbl}.</span> ${escapeHtml(optionTexts[idx] || `Đáp án ${lbl}`)}`;
      Object.assign(opt.style, { _qIdx: idx, _qLabel: lbl });
      applyCorrectStyle(opt, correctSet.has(idx));
    });
    bundle.prompt.style._qCarry = deepClone(state?.qData) || { type: qtype };
    applyQuestionLayout(design, layout);
  }

  function applyFillBlankState(design, state) {
    const block = findQuestionBlock(design);
    if (!block?.prompt) return;
    block.prompt.html = getStatePromptHtml(state, 'Điền khuyết');
    block.prompt.style._qType = 'fillblank';
    block.prompt.style._qData = deepClone(state?.qData?._qData) || block.prompt.style._qData || { mode: 'select', distractors: [] };
    block.prompt.style._qCarry = deepClone(state?.qData) || { type: 'fillblank' };
  }

  function applyOtherQuestionState(design, qtype, state) {
    const block = findQuestionBlock(design);
    if (!block?.prompt || !block?.questionEl) return;
    block.prompt.html = getStatePromptHtml(state, 'Nội dung câu hỏi');
    block.prompt.style._qType = qtype;
    block.prompt.style._qCarry = deepClone(state?.qData) || { type: qtype };

    const defaultQ = (window.SlideInfor && typeof window.SlideInfor.defaultQuestionForType === 'function')
      ? window.SlideInfor.defaultQuestionForType(qtype)
      : { type: qtype };
    const mergedQ = Object.assign({}, defaultQ, deepClone(state?.qData) || {}, { type: qtype });
    if (!mergedQ.text) {
      const txt = stripHtml(block.prompt.html || '').trim();
      if (txt) mergedQ.text = txt;
    }
    block.questionEl.q = mergedQ;
    block.questionEl.questionType = qtype;
  }

  function insertQuestionByType(ctx, qtype, silent) {
    if (qtype === 'choice' || qtype === 'multiple') insertChoiceIntoCanvas(ctx, qtype, silent);
    else if (qtype === 'boolean') insertBooleanIntoCanvas(ctx, silent);
    else if (qtype === 'sort') insertSortIntoCanvas(ctx, silent);
    else if (qtype === 'fillblank') insertFillBlankIntoCanvas(ctx, silent);
    else if (qtype === 'ghepnoi') insertGhepNoiIntoCanvas(ctx, silent);
    else insertOtherQuestionIntoCanvas(ctx, qtype, silent);
  }

  function switchQuestionTypePreserveData(ctx, qtype) {
    const state = extractExistingQuestionState(ctx.design);
    if (!state) {
      insertQuestionByType(ctx, qtype, false);
      return;
    }
    removeQuestionBlock(ctx.design, state.block);
    insertQuestionByType(ctx, qtype, true);
    if (qtype === 'choice' || qtype === 'multiple' || qtype === 'boolean' || qtype === 'sort') {
      applyBundleQuestionState(ctx, qtype, state);
    } else if (qtype === 'fillblank') {
      applyFillBlankState(ctx.design, state);
    } else if (qtype === 'ghepnoi') {
      applyGhepNoiState(ctx.design, state);
    } else {
      applyOtherQuestionState(ctx.design, qtype, state);
    }
    ctx.notifyUiChanged(false);
  }

  function findBundle(design) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const prompt = els.find(e => e.type === 'text' && e.style?._qRole === 'prompt');
    if (!prompt) return null;
    const bid = String(prompt.bundleId || '');
    if (!bid) return null;
    const options = els.filter(e => e.type === 'text' && e.style?._qRole === 'option' && String(e.bundleId || '') === bid)
                       .sort((a, b) => (a.style?._qIdx || 0) - (b.style?._qIdx || 0));
    const media = els.find(e => e.type === 'image' && e.style?._qRole === 'media' && String(e.bundleId || '') === bid) || null;
    return { prompt, options, media, bundleId: bid, qtype: prompt.style?._qType || 'choice' };
  }

  function hasQuestionBundle(design) { return !!findBundle(design); }

  function applyCorrectStyle(el, isCorrect) {
    if (!el || !el.style) return;
    el.style.bg = STYLE_NORMAL.bg;
    el.style.stroke = STYLE_NORMAL.stroke;
    el.style.strokeWidth = STYLE_NORMAL.strokeWidth;
    el.style._qCorrect = isCorrect;
  }

  /** Tự co font cho vừa ô chứa (heuristic) */
  function autoFitFont(el, maxSize) {
    if (!el || !el.style) return;
    const text = stripHtml(el.html || '');
    const charCount = Math.max(1, text.length);
    const padX = 24, padY = 20; // padding text element
    const boxW = Math.max(80, (el.w || 300) - padX);
    const boxH = Math.max(40, (el.h || 200) - padY);
    const lineH = 1.5;
    let sz = maxSize;
    while (sz > 16) {
      const charW = sz * 0.58;
      const charsPerLine = Math.max(1, Math.floor(boxW / charW));
      const linesAvail = Math.max(1, Math.floor(boxH / (sz * lineH)));
      if (charsPerLine * linesAvail >= charCount) break;
      sz -= 2;
    }
    el.style.fontSize = Math.max(16, sz);
  }

  /** Tính font phù hợp cho 1 element (không gán) */
  function calcFitFont(el, maxSize) {
    if (!el || !el.style) return maxSize;
    const text = stripHtml(el.html || '');
    const charCount = Math.max(1, text.length);
    const padX = 24, padY = 20;
    const boxW = Math.max(80, (el.w || 300) - padX);
    const boxH = Math.max(40, (el.h || 200) - padY);
    const lineH = 1.5;
    let sz = maxSize;
    while (sz > 16) {
      const charW = sz * 0.58;
      const charsPerLine = Math.max(1, Math.floor(boxW / charW));
      const linesAvail = Math.max(1, Math.floor(boxH / (sz * lineH)));
      if (charsPerLine * linesAvail >= charCount) break;
      sz -= 2;
    }
    return Math.max(16, sz);
  }

  /** Auto-fit tất cả elements trong bundle — đồng bộ cỡ chữ đáp án */
  function autoFitBundle(design, maxPrompt, maxOption, opts) {
    const b = findBundle(design);
    if (!b) return;
    autoFitFont(b.prompt, maxPrompt || DEF_FONT_PROMPT);
    const maxOpt = maxOption || DEF_FONT_OPTION;
    const lockOptionFont = !!(opts && opts.lockOptionFont);
    if (lockOptionFont) {
      b.options.forEach(o => {
        if (!o.style || typeof o.style !== 'object') o.style = {};
        o.style.fontSize = maxOpt;
      });
      return;
    }
    let minFont = maxOpt;
    b.options.forEach(o => {
      const f = calcFitFont(o, maxOpt);
      if (f < minFont) minFont = f;
    });
    b.options.forEach(o => { o.style.fontSize = minFont; });
  }

  // ═══════════════════ Layout — Exact pixels for 1920×1080 ═══════════════════
  // M=80 margin (> safeArea.top=60), G=20 gap.
  // Tất cả ô nằm gọn trong [80..1840] x [80..1000]
  // Available: W=1760, H=920

  // Mặc định ưu tiên 3 hàng text lớn để dễ bấm trên điện thoại/máy tính bảng.
  const OPTION_DEFAULT_LINES = 3;
  const COMPACT_OH = Math.ceil(DEF_FONT_OPTION * OPTION_DEFAULT_LINES * 1.32) + 28;
  const PROMPT_FULL_OPTION_LINES = 2;
  const PROMPT_FULL_FONT_OPTION = 55;
  const PROMPT_FULL_OH = Math.ceil(PROMPT_FULL_FONT_OPTION * PROMPT_FULL_OPTION_LINES * 1.5) + 24;

  function applyQuestionLayout(design, layoutName) {
    const bundle = findBundle(design);
    if (!bundle || bundle.options.length < 2) return;
    const p = bundle.prompt;
    const m = bundle.media;
    const o = bundle.options;
    const N = o.length;
    const layout = String(layoutName || '').toLowerCase();

    p.style._qLayout = layout;

    // Available area: 1920-2*80=1760 wide, 1080-2*80=920 tall
    const AW = 1760, AH = 920;
    const halfW = Math.floor((AW - G) / 2); // 870

    if (layout === 'right-panel') {
      const pw = Math.floor((AW - G) * 0.48);
      const ow = AW - pw - G;
      const oh = Math.min(COMPACT_OH, Math.floor((AH - (N - 1) * G) / N));
      const totalH = N * oh + (N - 1) * G;
      const startY = M + Math.floor((AH - totalH) / 2);
      // Prompt + Media chia đôi theo chiều dọc bên trái
      const ph = Math.floor((AH - G) / 2);
      p.x = M;  p.y = M;  p.w = pw;  p.h = ph;
      if (m) { m.x = M;  m.y = M + ph + G;  m.w = pw;  m.h = AH - ph - G; }
      const ox = M + pw + G;
      for (let i = 0; i < N; i++) {
        o[i].x = ox;  o[i].y = startY + i * (oh + G);  o[i].w = ow;  o[i].h = oh;
      }
    } else if (layout === 'left-panel') {
      const pw = Math.floor((AW - G) * 0.48);
      const ow = AW - pw - G;
      const oh = Math.min(COMPACT_OH, Math.floor((AH - (N - 1) * G) / N));
      const totalH = N * oh + (N - 1) * G;
      const startY = M + Math.floor((AH - totalH) / 2);
      for (let i = 0; i < N; i++) {
        o[i].x = M;  o[i].y = startY + i * (oh + G);  o[i].w = ow;  o[i].h = oh;
      }
      // Prompt + Media chia đôi theo chiều dọc bên phải
      const px = M + ow + G;
      const ph = Math.floor((AH - G) / 2);
      p.x = px;  p.y = M;  p.w = pw;  p.h = ph;
      if (m) { m.x = px;  m.y = M + ph + G;  m.w = pw;  m.h = AH - ph - G; }
    } else if (layout === 'top-2x2') {
      const cols = 2;
      const rows = Math.ceil(N / cols);
      const oh = Math.min(COMPACT_OH, Math.floor((AH * 0.62 - (rows - 1) * G) / rows));
      const totalOptH = rows * oh + (rows - 1) * G;
      const ph = AH - totalOptH - G;
      // Prompt + Media chia đôi ngang ở trên
      p.x = M;  p.y = M;  p.w = halfW;  p.h = ph;
      if (m) { m.x = M + halfW + G;  m.y = M;  m.w = halfW;  m.h = ph; }
      const ow = Math.floor((AW - (cols - 1) * G) / cols);
      for (let i = 0; i < N; i++) {
        const col = i % cols, row = Math.floor(i / cols);
        o[i].x = M + col * (ow + G);
        o[i].y = M + ph + G + row * (oh + G);
        o[i].w = ow;  o[i].h = oh;
      }
    } else if (layout === 'top-inline-4') {
      const oh = Math.min(COMPACT_OH, Math.floor(AH * 0.45));
      const ph = AH - oh - G;
      // Prompt + Media chia đôi ngang ở trên
      p.x = M;  p.y = M;  p.w = halfW;  p.h = ph;
      if (m) { m.x = M + halfW + G;  m.y = M;  m.w = halfW;  m.h = ph; }
      const ow = Math.floor((AW - (N - 1) * G) / N);
      const oy = M + ph + G;
      for (let i = 0; i < N; i++) {
        o[i].x = M + i * (ow + G);  o[i].y = oy;  o[i].w = ow;  o[i].h = oh;
      }
    } else if (layout === 'top-stack') {
      const oh = Math.min(COMPACT_OH, Math.floor((AH * 0.75 - (N - 1) * G) / N));
      const totalOptH = N * oh + (N - 1) * G;
      const ph = AH - totalOptH - G;
      // Prompt + Media chia đôi ngang ở trên
      p.x = M;  p.y = M;  p.w = halfW;  p.h = ph;
      if (m) { m.x = M + halfW + G;  m.y = M;  m.w = halfW;  m.h = ph; }
      const oy0 = M + ph + G;
      for (let i = 0; i < N; i++) {
        o[i].x = M;  o[i].y = oy0 + i * (oh + G);  o[i].w = AW;  o[i].h = oh;
      }
    } else if (layout === 'media-stack') {
      // Prompt compact → Media lớn → Đáp án xếp dọc
      const ph = Math.min(COMPACT_OH, Math.floor(AH * 0.13));
      const oh = Math.min(COMPACT_OH, Math.floor((AH * 0.25 - (N - 1) * G) / N));
      const totalOptH = N * oh + (N - 1) * G;
      const mh = AH - ph - totalOptH - 2 * G;
      p.x = M;  p.y = M;  p.w = AW;  p.h = ph;
      if (m) { m.x = M;  m.y = M + ph + G;  m.w = AW;  m.h = mh; }
      const oy0 = M + ph + G + mh + G;
      for (let i = 0; i < N; i++) {
        o[i].x = M;  o[i].y = oy0 + i * (oh + G);  o[i].w = AW;  o[i].h = oh;
      }
    } else if (layout === 'media-inline') {
      // Prompt compact → Media lớn → Đáp án xếp ngang
      const ph = Math.min(COMPACT_OH, Math.floor(AH * 0.13));
      const oh = Math.min(COMPACT_OH, Math.floor(AH * 0.15));
      const mh = AH - ph - oh - 2 * G;
      p.x = M;  p.y = M;  p.w = AW;  p.h = ph;
      if (m) { m.x = M;  m.y = M + ph + G;  m.w = AW;  m.h = mh; }
      const ow = Math.floor((AW - (N - 1) * G) / N);
      const oy = M + ph + G + mh + G;
      for (let i = 0; i < N; i++) {
        o[i].x = M + i * (ow + G);  o[i].y = oy;  o[i].w = ow;  o[i].h = oh;
      }
    } else if (layout === 'media-top') {
      // Media lớn trên cùng → Prompt → Đáp án ngang dưới
      const ph = Math.min(COMPACT_OH, Math.floor(AH * 0.13));
      const oh = Math.min(COMPACT_OH, Math.floor(AH * 0.15));
      const mh = AH - ph - oh - 2 * G;
      if (m) { m.x = M;  m.y = M;  m.w = AW;  m.h = mh; }
      p.x = M;  p.y = M + mh + G;  p.w = AW;  p.h = ph;
      const ow = Math.floor((AW - (N - 1) * G) / N);
      const oy = M + mh + G + ph + G;
      for (let i = 0; i < N; i++) {
        o[i].x = M + i * (ow + G);  o[i].y = oy;  o[i].w = ow;  o[i].h = oh;
      }
    } else if (layout === 'prompt-full') {
      // Prompt lớn → Đáp án 2x dưới (không nhấn media)
      const oh = Math.min(PROMPT_FULL_OH, Math.floor(AH * 0.17));
      const cols = Math.min(N, 2);
      const rows = Math.ceil(N / cols);
      const totalOptH = rows * oh + (rows - 1) * G;
      const ph = AH - totalOptH - G;
      p.x = M;  p.y = M;  p.w = AW;  p.h = ph;
      if (m) { m.x = M;  m.y = M;  m.w = 0;  m.h = 0; }
      const ow = Math.floor((AW - (cols - 1) * G) / cols);
      for (let i = 0; i < N; i++) {
        const col = i % cols, row = Math.floor(i / cols);
        o[i].x = M + col * (ow + G);
        o[i].y = M + ph + G + row * (oh + G);
        o[i].w = ow;  o[i].h = oh;
      }
    }

    o.forEach(function(optEl) {
      if (!optEl || !optEl.style) return;
      optEl.style.vAlign = 'center';
      optEl.style.align = 'left';
      optEl.style.fontSize = (layout === 'prompt-full') ? PROMPT_FULL_FONT_OPTION : DEF_FONT_OPTION;
    });

    // Auto-fit font sau khi đổi layout
    autoFitBundle(
      design,
      DEF_FONT_PROMPT,
      layout === 'prompt-full' ? PROMPT_FULL_FONT_OPTION : DEF_FONT_OPTION,
      { lockOptionFont: true }
    );
  }

  /** Lấy layout hiện tại từ bundle */
  function getCurrentLayout(design) {
    const b = findBundle(design);
    return b?.prompt?.style?._qLayout || 'top-2x2';
  }

  /** Thêm 1 đáp án vào bundle */
  function addOptionToBundle(ctx, silent) {
    const design = ctx.design;
    const bundle = findBundle(design);
    if (!bundle) return;
    const N = bundle.options.length;
    const isSort = bundle.qtype === 'sort';
    const maxLabels = isSort ? SORT_LABELS : LABELS;
    if (N >= maxLabels.length) return;
    const idx = N;
    const lbl = maxLabels[idx], clr = (isSort ? SORT_COLORS : OPT_COLORS)[idx];
    const optId = ctx.add('text', { box: { x: 0, y: 0, w: 400, h: 200 } });
    const optEl = design.elements.find(e => e.id === optId);
    if (optEl) {
      optEl.html = `<span style="font-weight:900;color:${clr};margin-right:8px;">${lbl}.</span> ${isSort ? 'Mục' : 'Đáp án'} ${lbl}`;
      Object.assign(optEl.style, {
        fontSize: DEF_FONT_OPTION, align: 'left', vAlign: 'center', color: '#1e293b',
        ...STYLE_NORMAL,
        _qRole: 'option', _qIdx: idx, _qLabel: lbl, _qCorrect: false
      });
      optEl.bundleId = bundle.bundleId;
    }
    const curLayout = getCurrentLayout(design);
    if (isSort) applySortLayout(design, curLayout);
    else applyQuestionLayout(design, curLayout);
    if (!silent) ctx.notifyUiChanged(false);
  }

  /** Xóa đáp án cuối cùng khỏi bundle */
  function removeLastOption(ctx, silent) {
    const design = ctx.design;
    const bundle = findBundle(design);
    if (!bundle || bundle.options.length <= 2) return;
    const isSort = bundle.qtype === 'sort';
    const last = bundle.options[bundle.options.length - 1];
    const idx = design.elements.indexOf(last);
    if (idx >= 0) design.elements.splice(idx, 1);
    const curLayout = getCurrentLayout(design);
    if (isSort) applySortLayout(design, curLayout);
    else applyQuestionLayout(design, curLayout);
    if (!silent) ctx.notifyUiChanged(false);
  }

  // ═══════════════════ Insert ═══════════════════

  function insertChoiceIntoCanvas(ctx, qtype, silent) {
    const design = ctx.design;
    if (!design) return;
    if (!Array.isArray(design.elements)) design.elements = [];
    const bid = qBundleId();

    // Prompt — vị trí tạm, sẽ bị layout đè
    const promptId = ctx.add('text', { box: { x: M, y: M, w: 1760, h: 400 } });
    const promptEl = design.elements.find(e => e.id === promptId);
    if (promptEl) {
      promptEl.html = '<b>Nội dung câu hỏi</b>';
      Object.assign(promptEl.style, {
        fontSize: DEF_FONT_PROMPT, align: 'center', vAlign: 'center', strokeWidth: 0, bg: 'transparent',
        _qRole: 'prompt', _qType: qtype
      });
      promptEl.bundleId = bid;
    }

    // Media placeholder — vị trí tạm, sẽ bị layout đè
    const mediaId = ctx.add('image', { box: { x: 0, y: 0, w: 400, h: 400 } });
    const mediaEl = design.elements.find(e => e.id === mediaId);
    if (mediaEl) {
      if (!mediaEl.style) mediaEl.style = {};
      mediaEl.style._qRole = 'media';
      mediaEl.bundleId = bid;
    }

    // 4 đáp án A-D — vị trí tạm, sẽ bị layout đè
    for (let i = 0; i < 4; i++) {
      const optId = ctx.add('text', { box: { x: 0, y: 0, w: 400, h: 200 } });
      const optEl = design.elements.find(e => e.id === optId);
      if (optEl) {
        const lbl = LABELS[i], clr = OPT_COLORS[i];
        const isCorrect = (i === 0);
        optEl.html = `<div style="display:flex;align-items:center;gap:0;"><span style="font-weight:900;color:${clr};flex-shrink:0;">${lbl}.</span><span style="flex:1;"> Đáp án ${lbl}</span></div>`;
        Object.assign(optEl.style, {
          fontSize: DEF_FONT_OPTION, align: 'left', vAlign: 'center', color: '#1e293b',
          ...STYLE_NORMAL,
          _qRole: 'option', _qIdx: i, _qLabel: lbl, _qCorrect: isCorrect
        });
        optEl.bundleId = bid;
      }
    }

    // Áp layout mặc định prompt-full (prompt lớn, đáp án stack dưới)
    applyQuestionLayout(design, 'prompt-full');
    if (!silent) ctx.notifyUiChanged(false);
  }

  function insertBooleanIntoCanvas(ctx, silent) {
    const design = ctx.design;
    if (!design) return;
    if (!Array.isArray(design.elements)) design.elements = [];
    const bid = qBundleId();

    const promptId = ctx.add('text', { box: { x: M, y: M, w: 1760, h: 400 } });
    const promptEl = design.elements.find(e => e.id === promptId);
    if (promptEl) {
      promptEl.html = '<b>Nội dung câu hỏi</b>';
      Object.assign(promptEl.style, {
        fontSize: DEF_FONT_PROMPT, align: 'center', vAlign: 'center', strokeWidth: 0, bg: 'transparent',
        _qRole: 'prompt', _qType: 'boolean'
      });
      promptEl.bundleId = bid;
    }

    const mediaId = ctx.add('image', { box: { x: 0, y: 0, w: 400, h: 400 } });
    const mediaEl = design.elements.find(e => e.id === mediaId);
    if (mediaEl) {
      if (!mediaEl.style) mediaEl.style = {};
      mediaEl.style._qRole = 'media';
      mediaEl.bundleId = bid;
    }

    const boolLabels = ['Đúng', 'Sai'];
    const boolColors = ['#10b981', '#ef4444'];
    for (let i = 0; i < 2; i++) {
      const optId = ctx.add('text', { box: { x: 0, y: 0, w: 400, h: 200 } });
      const optEl = design.elements.find(e => e.id === optId);
      if (optEl) {
        const isCorrect = (i === 0);
        optEl.html = `<span style="font-weight:900;color:${boolColors[i]};">${boolLabels[i]}</span>`;
        Object.assign(optEl.style, {
          fontSize: DEF_FONT_OPTION, align: 'left', vAlign: 'center', color: '#1e293b',
          ...STYLE_NORMAL,
          _qRole: 'option', _qIdx: i, _qLabel: boolLabels[i], _qCorrect: isCorrect
        });
        optEl.bundleId = bid;
      }
    }

    applyQuestionLayout(design, 'media-inline');
    if (!silent) ctx.notifyUiChanged(false);
  }

  // ─── Sort-specific layouts ───

  const SORT_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8'];
  const SORT_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#06b6d4'];

  function findSortBundle(design) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const prompt = els.find(e => e.type === 'text' && e.style?._qRole === 'prompt' && e.style?._qType === 'sort');
    if (!prompt) return null;
    const bid = String(prompt.bundleId || '');
    if (!bid) return null;
    const items = els.filter(e => e.type === 'text' && e.style?._qRole === 'option' && String(e.bundleId || '') === bid)
                     .sort((a, b) => (a.style?._qIdx || 0) - (b.style?._qIdx || 0));
    const media = els.find(e => e.type === 'image' && e.style?._qRole === 'media' && String(e.bundleId || '') === bid) || null;
    const dropzone = els.find(e => e.type === 'text' && e.style?._qRole === 'dropzone' && String(e.bundleId || '') === bid) || null;
    return { prompt, options: items, media, dropzone, bundleId: bid, qtype: 'sort' };
  }

  function applySortLayout(design, layoutName) {
    const bundle = findSortBundle(design) || findBundle(design);
    if (!bundle || bundle.qtype !== 'sort' || bundle.options.length < 2) return;
    const p = bundle.prompt;
    const m = bundle.media;
    const o = bundle.options;
    const d = bundle.dropzone;
    const N = o.length;
    const layout = String(layoutName || 'sort-horizontal').toLowerCase();

    p.style._qLayout = layout;

    const AW = 1760, AH = 920;
    const halfW = Math.floor((AW - G) / 2);

    if (layout === 'sort-word') {
      // Prompt trên, drop zone giữa, sort items xếp ngang dưới
      const ph = Math.min(200, Math.floor(AH * 0.15));
      const dh = Math.floor(AH * 0.45);
      const cols = Math.min(N, 5);
      const oh = Math.min(COMPACT_OH, Math.floor((AH - ph - dh - G * 3) / 2));
      p.x = M;  p.y = M;  p.w = AW;  p.h = ph;
      if (m) { m.x = M;  m.y = M;  m.w = 0;  m.h = 0; }
      if (d) { d.x = M;  d.y = M + ph + G;  d.w = AW;  d.h = dh; }
      const ow = Math.floor((AW - (cols - 1) * G) / cols);
      const oy0 = M + ph + G + (d ? dh + G : 0);
      for (let i = 0; i < N; i++) {
        const col = i % cols, row = Math.floor(i / cols);
        o[i].x = M + col * (ow + G);
        o[i].y = oy0 + row * (oh + G);
        o[i].w = ow;
        o[i].h = oh;
      }
    } else if (layout === 'sort-vertical') {
      // Prompt trên full width, sort items bên trái, drop zone bên phải
      const ph = Math.min(200, Math.floor(AH * 0.15));
      const oh = Math.min(COMPACT_OH, Math.floor((AH - ph - G - (N - 1) * G) / N));
      p.x = M;  p.y = M;  p.w = AW;  p.h = ph;
      if (m) { m.x = M;  m.y = M;  m.w = 0;  m.h = 0; }
      const oy0 = M + ph + G;
      const totalOptH = N * oh + (N - 1) * G;
      for (let i = 0; i < N; i++) {
        o[i].x = M;
        o[i].y = oy0 + i * (oh + G);
        o[i].w = halfW;
        o[i].h = oh;
      }
      if (d) { d.x = M + halfW + G;  d.y = oy0;  d.w = halfW;  d.h = Math.max(totalOptH, 200); }
    } else {
      // sort-horizontal: Prompt trên, drop zone giữa, sort items 2 cột dưới
      const ph = Math.min(200, Math.floor(AH * 0.15));
      const dh = Math.floor(AH * 0.35);
      const cols = 2;
      const rows = Math.ceil(N / cols);
      const oh = Math.min(COMPACT_OH, Math.floor((AH - ph - dh - G * 3 - (rows - 1) * G) / rows));
      p.x = M;  p.y = M;  p.w = halfW;  p.h = ph;
      if (m) { m.x = M + halfW + G;  m.y = M;  m.w = halfW;  m.h = ph; }
      if (d) { d.x = M;  d.y = M + ph + G;  d.w = AW;  d.h = dh; }
      const ow = Math.floor((AW - (cols - 1) * G) / cols);
      const oy0 = M + ph + G + dh + G;
      for (let i = 0; i < N; i++) {
        const col = i % cols, row = Math.floor(i / cols);
        o[i].x = M + col * (ow + G);
        o[i].y = oy0 + row * (oh + G);
        o[i].w = ow;
        o[i].h = oh;
      }
    }

    autoFitBundle(design);
  }

  function insertSortIntoCanvas(ctx, silent) {
    const design = ctx.design;
    if (!design) return;
    if (!Array.isArray(design.elements)) design.elements = [];
    const bid = qBundleId();
    const N = 3; // 3 mục mặc định

    // Prompt
    const promptId = ctx.add('text', { box: { x: M, y: M, w: 1760, h: 200 } });
    const promptEl = design.elements.find(e => e.id === promptId);
    if (promptEl) {
      promptEl.html = '<b>Sắp xếp theo thứ tự đúng</b>';
      Object.assign(promptEl.style, {
        fontSize: DEF_FONT_PROMPT, align: 'center', vAlign: 'center', strokeWidth: 0, bg: 'transparent',
        _qRole: 'prompt', _qType: 'sort'
      });
      promptEl.bundleId = bid;
    }

    // Media placeholder
    const mediaId = ctx.add('image', { box: { x: 0, y: 0, w: 400, h: 400 } });
    const mediaEl = design.elements.find(e => e.id === mediaId);
    if (mediaEl) {
      if (!mediaEl.style) mediaEl.style = {};
      mediaEl.style._qRole = 'media';
      mediaEl.bundleId = bid;
    }

    // Sort items — thứ tự đúng là 1→2→3
    for (let i = 0; i < N; i++) {
      const optId = ctx.add('text', { box: { x: 0, y: 0, w: 400, h: 200 } });
      const optEl = design.elements.find(e => e.id === optId);
      if (optEl) {
        const lbl = SORT_LABELS[i], clr = SORT_COLORS[i];
        optEl.html = `<span style="font-weight:900;color:${clr};margin-right:8px;">${lbl}.</span> Mục ${lbl}`;
        Object.assign(optEl.style, {
          fontSize: DEF_FONT_OPTION, align: 'left', vAlign: 'center', color: '#1e293b',
          ...STYLE_NORMAL,
          _qRole: 'option', _qIdx: i, _qLabel: lbl, _qCorrect: false
        });
        optEl.bundleId = bid;
      }
    }

    // Drop zone — vùng chứa đáp án
    const dropId = ctx.add('text', { box: { x: 0, y: 0, w: 800, h: 300 } });
    const dropEl = design.elements.find(e => e.id === dropId);
    if (dropEl) {
      dropEl.html = '<b style="font-size:1.2em;">Vùng chứa</b><br><span style="font-size:0.7em;color:#64748b;">Các đáp án sau khi bấm chọn sẽ vào đây theo thứ tự chọn.</span>';
      Object.assign(dropEl.style, {
        fontSize: 60, align: 'center', vAlign: 'center', color: '#2563eb',
        bg: 'rgba(239,246,255,0.5)', stroke: '#93c5fd', strokeWidth: 3, strokeDash: true,
        _qRole: 'dropzone', _qType: 'sort'
      });
      dropEl.bundleId = bid;
    }

    applySortLayout(design, 'sort-horizontal');
    if (!silent) ctx.notifyUiChanged(false);
  }

  // ═══════════════════ Fill Blank (Điền khuyết) ═══════════════════

  function findFillBlankBundle(design) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const prompt = els.find(e => e.type === 'text' && e.style?._qRole === 'prompt' && e.style?._qType === 'fillblank');
    if (!prompt) return null;
    const normalizedPromptHtml = normalizeFillBlankPromptHtml(prompt.html);
    if (normalizedPromptHtml !== String(prompt.html || '')) {
      prompt.html = normalizedPromptHtml;
    }
    const bid = String(prompt.bundleId || '');
    if (!bid) return null;
    return { prompt, bundleId: bid, qtype: 'fillblank' };
  }

  /** Trích danh sách blanks từ HTML prompt */
  function extractBlanksFromHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html || '');
    const spans = div.querySelectorAll('span.fb-blank[data-fb-answer]');
    const blanks = [];
    spans.forEach((s, i) => {
      blanks.push({ idx: i, answer: s.getAttribute('data-fb-answer') || '' });
    });
    return blanks;
  }

  function insertFillBlankIntoCanvas(ctx, silent) {
    const design = ctx.design;
    if (!design) return;
    if (!Array.isArray(design.elements)) design.elements = [];
    const bid = qBundleId();

    // Prompt lớn — giáo viên nhập câu hỏi rồi bôi đen chữ tạo khuyết
    const promptId = ctx.add('text', { box: { x: M, y: M, w: 1760, h: 920 } });
    const promptEl = design.elements.find(e => e.id === promptId);
    if (promptEl) {
      promptEl.html = FILLBLANK_DEFAULT_PROMPT_HTML;
      Object.assign(promptEl.style, {
        fontSize: 60, align: 'left', vAlign: 'top', color: '#1e293b',
        bg: '#ffffff', stroke: '#93c5fd', strokeWidth: 2,
        _qRole: 'prompt', _qType: 'fillblank',
        _qData: { mode: 'select', distractors: [] }
      });
      promptEl.bundleId = bid;
    }

    if (!silent) ctx.notifyUiChanged(false);
  }

  // ═══════════════════ Ghép Nối (Pair Matching) ═══════════════════

  function findGhepNoiBundle(design) {
    const els = Array.isArray(design?.elements) ? design.elements : [];
    const prompt = els.find(e => e.type === 'text' && e.style?._qRole === 'prompt' && e.style?._qType === 'ghepnoi');
    if (!prompt) return null;
    const bid = String(prompt.bundleId || '');
    if (!bid) return null;
    return { prompt, bundleId: bid, qtype: 'ghepnoi' };
  }

  function insertGhepNoiIntoCanvas(ctx, silent) {
    const design = ctx.design;
    if (!design) return;
    if (!Array.isArray(design.elements)) design.elements = [];
    const bid = qBundleId();
    const N = 3; // 3 cặp mặc định

    // Prompt
    const promptId = ctx.add('text', { box: { x: M, y: M, w: 1760, h: 150 } });
    const promptEl = design.elements.find(e => e.id === promptId);
    if (promptEl) {
      promptEl.html = '<b>Ghép nối các cặp tương ứng</b>';
      Object.assign(promptEl.style, {
        fontSize: DEF_FONT_PROMPT, align: 'center', vAlign: 'center', strokeWidth: 0, bg: 'transparent',
        _qRole: 'prompt', _qType: 'ghepnoi'
      });
      promptEl.bundleId = bid;
    }

    // Tạo N cặp (mỗi cặp = 1 left + 1 right draggable)
    // Bố trí 2 cột: trái là fixed, phải là draggable
    const pairHeight = 80;
    const pairGap = 12;
    const totalHeight = N * (pairHeight + pairGap) - pairGap;
    const startY = M + 150 + G;
    const colWidth = (1760 - G) / 2;
    const leftX = M;
    const rightX = M + colWidth + G;

    for (let i = 0; i < N; i++) {
      const pairY = startY + i * (pairHeight + pairGap);

      // Left item (cố định)
      const leftId = ctx.add('text', { box: { x: leftX, y: pairY, w: colWidth, h: pairHeight } });
      const leftEl = design.elements.find(e => e.id === leftId);
      if (leftEl) {
        leftEl.html = `<span style="font-weight:900;color:#3b82f6;margin-right:8px;">${i + 1}.</span> Thứ ${i + 1}`;
        Object.assign(leftEl.style, {
          fontSize: DEF_FONT_OPTION, align: 'left', vAlign: 'center', color: '#1e293b',
          ...STYLE_NORMAL,
          _qRole: 'option', _qIdx: i, _qSide: 'left', _qType: 'ghepnoi'
        });
        leftEl.bundleId = bid;
      }

      // Right item (kéo được)
      const rightId = ctx.add('text', { box: { x: rightX, y: pairY, w: colWidth, h: pairHeight } });
      const rightEl = design.elements.find(e => e.id === rightId);
      if (rightEl) {
        const letter = String.fromCharCode(65 + i);
        rightEl.html = `<span style="font-weight:900;color:#f59e0b;margin-right:8px;">${letter}.</span> Đáp án ${letter}`;
        Object.assign(rightEl.style, {
          fontSize: DEF_FONT_OPTION, align: 'left', vAlign: 'center', color: '#1e293b',
          bg: '#fef3c7', stroke: '#f59e0b', strokeWidth: 2,
          _qRole: 'option', _qIdx: i, _qSide: 'right', _qDraggable: true, _qType: 'ghepnoi',
          cursor: 'grab'
        });
        rightEl.bundleId = bid;
      }
    }

    applyGhepNoiLayout(design, 'ghepnoi-2col');
    if (!silent) ctx.notifyUiChanged(false);
  }

  function applyGhepNoiLayout(design, layoutName) {
    if (!design || !Array.isArray(design.elements)) return;
    // Layout logic có thể mở rộng sau (flexible positioning, responsive)
    // Hiện tại layout đã được set trong insertGhepNoiIntoCanvas
  }

  function applyGhepNoiState(design, state) {
    // Khôi phục dữ liệu câu hỏi ghép nối từ state cũ
    if (!state || !state.block) return;
    const bundle = findGhepNoiBundle(design);
    if (!bundle) return;

    const { prompt } = bundle;
    const els = Array.isArray(design.elements) ? design.elements : [];
    const pairEls = els.filter(e => e.bundleId === bundle.bundleId && e.style?._qRole === 'option');

    // Cập nhật prompt
    if (state.block.prompt && state.block.prompt.html) {
      prompt.html = state.block.prompt.html;
    }

    // Cập nhật các cặp (nếu có đủ thông tin)
    if (state.block.options && Array.isArray(state.block.options)) {
      const opts = state.block.options;
      for (let i = 0; i < Math.min(pairEls.length / 2, opts.length); i++) {
        const leftEl = pairEls.find(e => e.style?._qSide === 'left' && e.style?._qIdx === i);
        const rightEl = pairEls.find(e => e.style?._qSide === 'right' && e.style?._qIdx === i);
        if (leftEl) leftEl.html = opts[i] || leftEl.html;
        if (rightEl) rightEl.html = opts[i + opts.length / 2] || rightEl.html;
      }
    }
  }

  function insertOtherQuestionIntoCanvas(ctx, qtype, silent) {
    const design = ctx.design;
    if (!design) return;
    if (!Array.isArray(design.elements)) design.elements = [];
    const bid = qBundleId();

    const promptId = ctx.add('text', { box: { x: M, y: M, w: 1760, h: 200 } });
    const promptEl = design.elements.find(e => e.id === promptId);
    if (promptEl) {
      promptEl.html = '<b>Nội dung câu hỏi</b>';
      Object.assign(promptEl.style, { fontSize: DEF_FONT_PROMPT, align: 'center', strokeWidth: 0, bg: 'transparent', _qRole: 'prompt', _qType: qtype });
      promptEl.bundleId = bid;
    }

    const qId = ctx.add('question', { box: { x: M, y: M + 200 + G, w: 1760, h: 920 - 200 - G }, questionType: qtype });
    const qEl = design.elements.find(e => e.id === qId);
    if (qEl) qEl.bundleId = bid;
    if (!silent) ctx.notifyUiChanged(false);
  }

  // ═══════════════════ Layout Preview SVGs ═══════════════════

  function buildSvg(name) {
    const W = 96, H = 54; // tỷ lệ 16:9
    const bg = '#f8fafc', bd = '#cbd5e1', tt = '#e2e8f0', oc = '#0f766e', ob = '#d5f0eb';
    const mc = '#93c5fd', mb = '#eff6ff'; // media colors
    if (name === 'right-panel') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="42" height="22" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="3" y="27" width="42" height="21" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="48" y="3"  width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="48" y="15" width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="48" y="27" width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="48" y="39" width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'left-panel') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3"  width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="3" y="15" width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="3" y="27" width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="3" y="39" width="44" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="50" y="3" width="42" height="22" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="50" y="27" width="42" height="21" rx="2" fill="${mb}" stroke="${mc}"/></svg>`;
    }
    if (name === 'top-2x2') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="43" height="20" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="50" y="3" width="43" height="20" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="3" y="26" width="43" height="11" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="50" y="26" width="43" height="11" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="3" y="39" width="43" height="11" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="50" y="39" width="43" height="11" rx="2" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'top-inline-4') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="43" height="28" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="50" y="3" width="43" height="28" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="3"  y="34" width="20" height="15" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="26" y="34" width="20" height="15" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="49" y="34" width="20" height="15" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="72" y="34" width="20" height="15" rx="2" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'media-stack') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="${W-6}" height="7" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="3" y="12" width="${W-6}" height="22" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="3" y="36" width="${W-6}" height="5" rx="1" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="3" y="43" width="${W-6}" height="5" rx="1" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'media-inline') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="${W-6}" height="7" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="3" y="12" width="${W-6}" height="24" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="3" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="26" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="49" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="72" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'media-top') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="${W-6}" height="24" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="3" y="29" width="${W-6}" height="7" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="3" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="26" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="49" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="72" y="38" width="20" height="10" rx="2" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'prompt-full') {
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="${W-6}" height="30" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="3" y="36" width="43" height="12" rx="2" fill="${ob}" stroke="${oc}"/>` +
        `<rect x="50" y="36" width="43" height="12" rx="2" fill="${ob}" stroke="${oc}"/></svg>`;
    }
    if (name === 'sort-horizontal') {
      const sc = '#6366f1', sb = '#e0e7ff', dc = '#93c5fd', db = '#eff6ff'; // sort + drop colors
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="43" height="8" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="50" y="3" width="43" height="8" rx="2" fill="${mb}" stroke="${mc}"/>` +
        `<rect x="3" y="13" width="${W-6}" height="16" rx="2" fill="${db}" stroke="${dc}" stroke-dasharray="3 2"/><text x="${W/2}" y="23" text-anchor="middle" font-size="6" fill="${dc}">Vùng chứa</text>` +
        `<rect x="3" y="32" width="43" height="9" rx="2" fill="${sb}" stroke="${sc}"/><text x="24" y="39" text-anchor="middle" font-size="7" fill="${sc}">1</text>` +
        `<rect x="50" y="32" width="43" height="9" rx="2" fill="${sb}" stroke="${sc}"/><text x="71" y="39" text-anchor="middle" font-size="7" fill="${sc}">2</text>` +
        `<rect x="3" y="43" width="43" height="9" rx="2" fill="${sb}" stroke="${sc}"/><text x="24" y="50" text-anchor="middle" font-size="7" fill="${sc}">3</text></svg>`;
    }
    if (name === 'sort-vertical') {
      const sc = '#6366f1', sb = '#e0e7ff', dc = '#93c5fd', db = '#eff6ff';
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
        `<rect x="3" y="3" width="${W-6}" height="8" rx="2" fill="none" stroke="${tt}"/>` +
        `<rect x="3" y="14" width="43" height="10" rx="2" fill="${sb}" stroke="${sc}"/><text x="24" y="22" text-anchor="middle" font-size="7" fill="${sc}">1</text>` +
        `<rect x="3" y="26" width="43" height="10" rx="2" fill="${sb}" stroke="${sc}"/><text x="24" y="34" text-anchor="middle" font-size="7" fill="${sc}">2</text>` +
        `<rect x="3" y="38" width="43" height="10" rx="2" fill="${sb}" stroke="${sc}"/><text x="24" y="46" text-anchor="middle" font-size="7" fill="${sc}">3</text>` +
        `<rect x="50" y="14" width="43" height="34" rx="2" fill="${db}" stroke="${dc}" stroke-dasharray="3 2"/><text x="71" y="34" text-anchor="middle" font-size="6" fill="${dc}">Vùng chứa</text></svg>`;
    }
    // top-stack
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="1" y="1" width="${W-2}" height="${H-2}" rx="3" fill="${bg}" stroke="${bd}"/>` +
      `<rect x="3" y="3" width="43" height="14" rx="2" fill="none" stroke="${tt}"/>` +
      `<rect x="50" y="3" width="43" height="14" rx="2" fill="${mb}" stroke="${mc}"/>` +
      `<rect x="3" y="20" width="${W-6}" height="7" rx="1" fill="${ob}" stroke="${oc}"/>` +
      `<rect x="3" y="29" width="${W-6}" height="7" rx="1" fill="${ob}" stroke="${oc}"/>` +
      `<rect x="3" y="38" width="${W-6}" height="7" rx="1" fill="${ob}" stroke="${oc}"/>` +
      `<rect x="3" y="47" width="${W-6}" height="4" rx="1" fill="${ob}" stroke="${oc}"/></svg>`;
  }

  // ═══════════════════ Popup chèn câu hỏi ═══════════════════

  let popupEl = null;
  function hidePopup() { if (popupEl) { popupEl.remove(); popupEl = null; } }

  function showQuestionPopup(ctx, anchor) {
    hidePopup();
    popupEl = document.createElement('div');
    popupEl.style.cssText = 'position:fixed;z-index:100000;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.18);padding:14px;min-width:260px;max-width:380px;';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:14px;font-weight:800;color:#1e293b;margin-bottom:10px;';
    title.textContent = '❓ Chèn câu hỏi vào slide';
    popupEl.appendChild(title);

    const active = findQuestionBlock(ctx.design);
    const has = !!active;
    if (has) {
      const w = document.createElement('div');
      w.style.cssText = 'font-size:12px;color:#b45309;background:#fef3c7;padding:8px 10px;border-radius:8px;margin-bottom:10px;';
      w.textContent = '⚠️ Slide đã có câu hỏi. Chọn loại khác để chuyển loại và giữ lại dữ liệu khi có thể.';
      popupEl.appendChild(w);
    }

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;';
    Q_TYPES.forEach(qt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:12px;font-weight:600;color:#334155;transition:all .12s;text-align:left;';
      btn.onmouseenter = () => { btn.style.borderColor = '#3b82f6'; btn.style.background = '#eff6ff'; };
      btn.onmouseleave = () => { btn.style.borderColor = '#e2e8f0'; btn.style.background = '#f8fafc'; };
      btn.innerHTML = `<span style="font-size:18px">${qt.icon}</span><span>${qt.label}</span>`;
      if (active && String(active.qtype || '') === qt.value) {
        btn.style.borderColor = '#3b82f6';
        btn.style.background = '#dbeafe';
      }
      btn.onclick = (e) => {
        e.stopPropagation();
        switchQuestionTypePreserveData(ctx, qt.value);
        hidePopup();
      };
      grid.appendChild(btn);
    });
    popupEl.appendChild(grid);

    if (typeof window.tryChangeCurrentSlideType === 'function') {
      const modeTitle = document.createElement('div');
      modeTitle.style.cssText = 'font-size:12px;font-weight:800;color:#334155;margin:12px 0 8px;';
      modeTitle.textContent = 'Chế độ slide';
      popupEl.appendChild(modeTitle);

      const modeGrid = document.createElement('div');
      modeGrid.style.cssText = 'display:grid;grid-template-columns:1fr;gap:6px;';
      [
        { value: 'info', label: '📄 Slide trình chiếu' },
        { value: 'mastermedia', label: '🎬 Master Media' },
        { value: 'master', label: '🎮 Master trò chơi' }
      ].forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'display:flex;align-items:center;justify-content:flex-start;padding:8px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;cursor:pointer;font-size:12px;font-weight:700;color:#334155;transition:all .12s;text-align:left;';
        btn.onmouseenter = () => { btn.style.borderColor = '#3b82f6'; btn.style.background = '#eff6ff'; };
        btn.onmouseleave = () => { btn.style.borderColor = '#e2e8f0'; btn.style.background = '#fff'; };
        btn.textContent = item.label;
        btn.onclick = (e) => {
          e.stopPropagation();
          window.tryChangeCurrentSlideType(item.value);
          hidePopup();
        };
        modeGrid.appendChild(btn);
      });
      popupEl.appendChild(modeGrid);
    }

    positionPopup(popupEl, anchor);
  }

  // ═══════════════════ Popup layout templates ═══════════════════

  let layoutPopupEl = null;
  function hideLayoutPopup() { if (layoutPopupEl) { layoutPopupEl.remove(); layoutPopupEl = null; } }

  const LAYOUTS = [
    { name: 'right-panel',  label: 'Khung phải' },
    { name: 'left-panel',   label: 'Khung trái' },
    { name: 'top-2x2',      label: 'Trên + 2×2' },
    { name: 'top-inline-4', label: 'Trên + ngang' },
    { name: 'top-stack',    label: 'Trên + dọc' },
    { name: 'media-stack',  label: 'Media + dọc' },
    { name: 'media-inline', label: 'Media + ngang' },
    { name: 'media-top',    label: 'Media trên' },
    { name: 'prompt-full',  label: 'Câu hỏi lớn' },
  ];

  const SORT_LAYOUTS = [
    { name: 'sort-horizontal', label: 'Ngang 2 cột' },
    { name: 'sort-vertical',   label: 'Dọc' },
    { name: 'sort-word',       label: 'Sắp xếp từ' },
  ];

  function showLayoutPopup(ctx, anchor) {
    hideLayoutPopup();
    layoutPopupEl = document.createElement('div');
    layoutPopupEl.style.cssText = 'position:fixed;z-index:100000;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.18);padding:12px;min-width:220px;';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:13px;font-weight:800;color:#1e293b;margin-bottom:8px;';
    title.textContent = '📐 Mẫu bố cục câu hỏi';
    layoutPopupEl.appendChild(title);

    const isSort = !!findSortBundle(ctx.design);
    const layoutList = isSort ? SORT_LAYOUTS : LAYOUTS;
    const applyFn = isSort ? applySortLayout : applyQuestionLayout;

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr' + (isSort ? '' : ' 1fr') + ';gap:8px;';
    layoutList.forEach(lt => {
      const item = document.createElement('button');
      item.type = 'button';
      item.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;cursor:pointer;transition:all .12s;';
      item.title = lt.label;
      item.onmouseenter = () => { item.style.borderColor = '#3b82f6'; item.style.background = '#eff6ff'; };
      item.onmouseleave = () => { item.style.borderColor = '#e2e8f0'; item.style.background = '#f8fafc'; };

      const wrap = document.createElement('div');
      wrap.innerHTML = buildSvg(lt.name);
      item.appendChild(wrap.firstChild);

      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-size:10px;font-weight:700;color:#475569;';
      lbl.textContent = lt.label;
      item.appendChild(lbl);

      item.onclick = (e) => {
        e.stopPropagation();
        applyFn(ctx.design, lt.name);
        ctx.notifyUiChanged(false);
        hideLayoutPopup();
      };
      grid.appendChild(item);
    });
    layoutPopupEl.appendChild(grid);
    positionPopup(layoutPopupEl, anchor);
  }

  // ═══════════════════ Popup positioning ═══════════════════

  function positionPopup(el, anchor) {
    el.style.left = anchor.left + 'px';
    el.style.top = (anchor.bottom + 4) + 'px';
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      if (!el.parentNode) return;
      const r = el.getBoundingClientRect();
      if (r.right > window.innerWidth - 10) el.style.left = Math.max(10, window.innerWidth - r.width - 10) + 'px';
      if (r.bottom > window.innerHeight - 10) el.style.top = Math.max(10, anchor.top - r.height - 4) + 'px';
    });
    setTimeout(() => {
      const h = (e) => { if (el.parentNode && !el.contains(e.target)) { el.remove(); document.removeEventListener('click', h, true); } };
      document.addEventListener('click', h, true);
    }, 50);
  }

  // ═══════════════════ Slide Master — Lưu/tải bố cục ═══════════════════

  const SLI_PRESET_KEY = 'sli_q_layout_presets';

  function loadPresetStore() {
    try { const r = localStorage.getItem(SLI_PRESET_KEY); const p = r ? JSON.parse(r) : []; return Array.isArray(p) ? p : []; }
    catch { return []; }
  }
  function savePresetStore(items) {
    try { localStorage.setItem(SLI_PRESET_KEY, JSON.stringify(Array.isArray(items) ? items : [])); } catch {}
  }

  function saveCurrentPreset(design) {
    const b = findBundle(design);
    if (!b) return;
    const name = String(prompt('Tên preset:', 'Preset ' + new Date().toLocaleTimeString('vi-VN')) || '').trim();
    if (!name) return;
    const elData = [];
    elData.push({ role: 'prompt', x: b.prompt.x, y: b.prompt.y, w: b.prompt.w, h: b.prompt.h });
    if (b.media) elData.push({ role: 'media', x: b.media.x, y: b.media.y, w: b.media.w, h: b.media.h });
    b.options.forEach((o, i) => elData.push({ role: 'option', idx: i, x: o.x, y: o.y, w: o.w, h: o.h }));
    const store = loadPresetStore();
    store.unshift({ id: 'sp_' + Date.now().toString(36), name, layout: getCurrentLayout(design), optCount: b.options.length, els: elData, ts: Date.now() });
    savePresetStore(store);
  }

  function applyPreset(design, preset) {
    if (!preset || !preset.els) return;
    const b = findBundle(design);
    if (!b) return;
    for (const d of preset.els) {
      let el = null;
      if (d.role === 'prompt') el = b.prompt;
      else if (d.role === 'media') el = b.media;
      else if (d.role === 'option' && d.idx < b.options.length) el = b.options[d.idx];
      if (el) { el.x = d.x; el.y = d.y; el.w = d.w; el.h = d.h; }
    }
    if (preset.layout) b.prompt.style._qLayout = preset.layout;
    autoFitBundle(design);
  }

  let masterPopupEl = null;
  function hideMasterPopup() { if (masterPopupEl) { masterPopupEl.remove(); masterPopupEl = null; } }

  function showMasterPopup(ctx, anchor) {
    hideMasterPopup();
    masterPopupEl = document.createElement('div');
    masterPopupEl.style.cssText = 'position:fixed;z-index:100000;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.18);padding:12px;min-width:280px;max-width:400px;';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:13px;font-weight:800;color:#1e293b;margin-bottom:8px;';
    title.textContent = '🎨 Slide Master';
    masterPopupEl.appendChild(title);

    const store = loadPresetStore();

    // Dropdown
    const sel = document.createElement('select');
    sel.style.cssText = 'width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;margin-bottom:8px;';
    sel.innerHTML = '<option value="">(Chọn preset đã lưu)</option>' +
      store.map(p => `<option value="${p.id}">${p.name} (${p.optCount || '?'} đ/a)</option>`).join('');
    masterPopupEl.appendChild(sel);

    // Buttons
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    const mkBtn = (text, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.cssText = 'padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;cursor:pointer;font-size:12px;font-weight:600;transition:all .12s;';
      b.onmouseenter = () => { b.style.borderColor = '#3b82f6'; b.style.background = '#eff6ff'; };
      b.onmouseleave = () => { b.style.borderColor = '#cbd5e1'; b.style.background = '#f8fafc'; };
      b.textContent = text;
      b.onclick = (e) => { e.stopPropagation(); fn(); };
      return b;
    };

    btnRow.appendChild(mkBtn('💾 Lưu hiện tại', () => {
      saveCurrentPreset(ctx.design);
      hideMasterPopup();
    }));
    btnRow.appendChild(mkBtn('📥 Áp dụng', () => {
      const id = sel.value;
      if (!id) return;
      const found = loadPresetStore().find(p => p.id === id);
      if (found) { applyPreset(ctx.design, found); ctx.notifyUiChanged(false); }
      hideMasterPopup();
    }));
    btnRow.appendChild(mkBtn('🗑️ Xóa', () => {
      const id = sel.value;
      if (!id) return;
      const s = loadPresetStore().filter(p => p.id !== id);
      savePresetStore(s);
      hideMasterPopup();
    }));
    masterPopupEl.appendChild(btnRow);
    positionPopup(masterPopupEl, anchor);
  }

  // ═══════════════════ Tool Registrations ═══════════════════

  // --- Row 1: Nút "Câu hỏi" (Insert) — highlight khi slide có câu hỏi ---
  S.registerEditorTool({
    id: 'insert.questionForm',
    row: 1,
    group: 'Insert',
    order: 55,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Chèn câu hỏi vào slide', label: 'Câu hỏi', iconSvg: ICON_Q });
      const has = hasQuestionBundle(ctx.design);
      btn.classList.add('sli-q-hl');
      if (has) btn.classList.add('sli-q-active');
      btn.addEventListener('click', () => showQuestionPopup(ctx, btn.getBoundingClientRect()));
      host.appendChild(btn);
    }
  });

  // --- Row 2: Nút "Mẫu TN" — cùng hàng context, chỉ hiện khi có bundle ---
  S.registerEditorTool({
    id: 'context.questionLayout',
    row: 2,
    group: 'Context',
    order: 898,
    isVisible: ({ ctx }) => {
      const b = findBundle(ctx.design);
      return !!(b && b.options.length >= 2);
    },
    render: ({ ctx, host }) => {
      const isSort = !!findSortBundle(ctx.design);
      const btn = ctx.createIconButton({ title: 'Mẫu bố cục câu hỏi', label: isSort ? 'Mẫu SX' : 'Mẫu TN', iconSvg: ICON_LAYOUT });
      btn.classList.add('sli-q-hl');
      btn.addEventListener('click', () => showLayoutPopup(ctx, btn.getBoundingClientRect()));
      host.appendChild(btn);

      // Nút Slide Master
      const masterBtn = document.createElement('button');
      masterBtn.type = 'button';
      masterBtn.className = 'sli-toolbtn sli-q-hl';
      masterBtn.title = 'Lưu / tải bố cục đã lưu';
      masterBtn.innerHTML = '<span class="sli-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg></span><div class="sli-toollabel">Slide Master</div>';
      masterBtn.onclick = () => showMasterPopup(ctx, masterBtn.getBoundingClientRect());
      host.appendChild(masterBtn);

      // Nút Auto-fit
      const fitBtn = document.createElement('button');
      fitBtn.type = 'button';
      fitBtn.className = 'sli-toolbtn sli-q-hl';
      fitBtn.title = 'Tự khớp cỡ chữ vào ô';
      fitBtn.innerHTML = '<span class="sli-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg></span><div class="sli-toollabel">Cỡ tự khớp</div>';
      fitBtn.onclick = () => {
        autoFitBundle(ctx.design, MAX_FONT_PROMPT, MAX_FONT_OPTION);
        ctx.notifyUiChanged(false);
      };
      host.appendChild(fitBtn);

      // Nút Thêm đáp án
      const bundle = findBundle(ctx.design);
      const isSortBundle = bundle?.qtype === 'sort';
      const itemLabel = isSortBundle ? 'Mục' : 'Đáp án';
      const maxItems = isSortBundle ? SORT_LABELS.length : LABELS.length;
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'sli-toolbtn sli-q-hl';
      addBtn.title = 'Thêm ' + itemLabel.toLowerCase();
      addBtn.innerHTML = '<span class="sli-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></span><div class="sli-toollabel">+ ' + itemLabel + '</div>';
      if (bundle && bundle.options.length >= maxItems) { addBtn.disabled = true; addBtn.style.opacity = '0.4'; }
      addBtn.onclick = () => addOptionToBundle(ctx);
      host.appendChild(addBtn);

      // Nút Xóa đáp án
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'sli-toolbtn sli-q-hl';
      delBtn.title = 'Xóa ' + itemLabel.toLowerCase() + ' cuối';
      delBtn.innerHTML = '<span class="sli-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/></svg></span><div class="sli-toollabel">− ' + itemLabel + '</div>';
      if (bundle && bundle.options.length <= 2) { delBtn.disabled = true; delBtn.style.opacity = '0.4'; }
      delBtn.onclick = () => removeLastOption(ctx);
      host.appendChild(delBtn);
    }
  });

  // --- Row 2: Đáp án đúng + Cỡ chữ (khi chọn option element) ---
  S.registerEditorTool({
    id: 'context.questionOption',
    row: 2,
    group: 'Context',
    order: 900,
    isVisible: ({ ctx }) => {
      const sel = ctx.getSelected ? ctx.getSelected() : null;
      if (!(sel && sel.type === 'text' && sel.style?._qRole === 'option')) return false;
      const qtype = findBundle(ctx.design)?.qtype || 'choice';
      return qtype !== 'sort';
    },
    render: ({ ctx, host }) => {
      const sel = ctx.getSelected ? ctx.getSelected() : null;
      if (!sel) return;
      const isCorrect = !!sel.style?._qCorrect;
      const qtype = findBundle(ctx.design)?.qtype || 'choice';

      // Toggle đáp án đúng
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = isCorrect ? 'Bỏ chọn đáp án đúng' : 'Đánh dấu đáp án đúng';
      btn.style.cssText = `display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:700;transition:all .15s;border:2px solid ${isCorrect ? '#16a34a' : '#94a3b8'};background:${isCorrect ? '#dcfce7' : '#f8fafc'};color:${isCorrect ? '#15803d' : '#475569'};`;
      btn.innerHTML = isCorrect ? '✅ Đáp án đúng' : '☐ Đánh dấu đúng';
      btn.onclick = () => {
        const bundle = findBundle(ctx.design);
        if (!bundle) return;
        if (qtype === 'choice') {
          bundle.options.forEach(o => applyCorrectStyle(o, false));
          if (!isCorrect) applyCorrectStyle(sel, true);
        } else {
          applyCorrectStyle(sel, !isCorrect);
        }
        ctx.notifyUiChanged(false);
      };
      host.appendChild(btn);
    }
  });

  // --- Row 2: Fill Blank context tools (khi prompt fillblank được chọn) ---
  S.registerEditorTool({
    id: 'context.fillblank',
    row: 2,
    group: 'Context',
    order: 905,
    isVisible: ({ ctx }) => {
      const sel = ctx.getSelected ? ctx.getSelected() : null;
      return !!(sel && sel.type === 'text' && sel.style?._qRole === 'prompt' && sel.style?._qType === 'fillblank');
    },
    render: ({ ctx, host }) => {
      const sel = ctx.getSelected();
      if (!sel) return;
      const qData = sel.style?._qData || (sel.style._qData = { mode: 'select', distractors: [] });

      const normalizedPromptHtml = normalizeFillBlankPromptHtml(sel.html);
      if (normalizedPromptHtml !== String(sel.html || '')) {
        sel.html = normalizedPromptHtml;
        try { ctx.notifyUiChanged(false); } catch (_) {}
      }

      const blanks = extractBlanksFromHtml(sel.html);

      const getPromptNode = () => {
        const stage = document.querySelector('.sli-stage');
        if (!stage) return null;
        return stage.querySelector(`.sli-text[data-el="${sel.id}"]`);
      };

      const getSelectionInfo = () => {
        const node = getPromptNode();
        const wSel = window.getSelection();
        if (!node || !wSel || wSel.rangeCount === 0 || wSel.isCollapsed) {
          return { node, valid: false, text: '' };
        }
        const range = wSel.getRangeAt(0);
        if (!node.contains(range.commonAncestorContainer)) {
          return { node, valid: false, text: '' };
        }
        const text = range.toString().trim();
        return { node, valid: !!text, text };
      };

      // Nút "Tạo khuyết"
      const blankBtn = document.createElement('button');
      blankBtn.type = 'button';
      blankBtn.title = 'Bôi đen chữ rồi bấm nút này để tạo ô khuyết';
      blankBtn.style.cssText = 'display:inline-flex;align-items:center;gap:5px;padding:6px 14px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:800;border:2px solid #6366f1;background:#eef2ff;color:#4338ca;transition:all .15s;';
      blankBtn.textContent = '✏️ Tạo khuyết';
      const updateBlankBtnState = () => {
        const info = getSelectionInfo();
        blankBtn.disabled = !info.valid;
        blankBtn.style.opacity = info.valid ? '1' : '0.45';
        blankBtn.style.cursor = info.valid ? 'pointer' : 'not-allowed';
        blankBtn.style.filter = info.valid ? 'none' : 'grayscale(.15)';
        blankBtn.title = info.valid
          ? ('Tạo ô khuyết cho: ' + info.text)
          : 'Bôi đen chữ trong ô này để tạo khuyết';
      };
      // Giữ text selection khi bấm nút
      blankBtn.addEventListener('mousedown', (e) => { e.preventDefault(); });
      blankBtn.onclick = () => {
        const info = getSelectionInfo();
        const node = info.node;
        if (!node || !info.valid) return;
        const wSel = window.getSelection();
        if (!wSel || wSel.rangeCount === 0) return;
        const range = wSel.getRangeAt(0);
        const selectedText = info.text;

        // Tính index mới
        const curBlanks = extractBlanksFromHtml(node.innerHTML);
        const newIdx = curBlanks.length;

        const span = document.createElement('span');
        span.className = 'fb-blank';
        span.setAttribute('data-fb-idx', String(newIdx));
        span.setAttribute('data-fb-answer', selectedText);
        span.style.cssText = 'border-bottom:3px dashed #6366f1;padding:2px 4px;color:#6366f1;font-weight:900;cursor:default;';
        span.textContent = '(' + (newIdx + 1) + ')____';
        span.setAttribute('contenteditable', 'false');

        range.deleteContents();
        range.insertNode(span);

        try { wSel.removeAllRanges(); } catch (_) {}

        // Lưu HTML
        sel.html = node.innerHTML;
        ctx.notifyUiChanged(true);
      };
      updateBlankBtnState();
      document.addEventListener('selectionchange', updateBlankBtnState);
      document.addEventListener('keyup', updateBlankBtnState, true);
      document.addEventListener('mouseup', updateBlankBtnState, true);
      host.appendChild(blankBtn);

      // Nút bỏ khuyết cuối
      if (blanks.length > 0) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.title = 'Bỏ khuyết cuối cùng (phục hồi lại từ gốc)';
        rmBtn.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:700;border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;';
        rmBtn.textContent = '− Bỏ khuyết (' + blanks.length + ')';
        rmBtn.onclick = () => {
          const stage = document.querySelector('.sli-stage');
          if (!stage) return;
          const node = stage.querySelector(`.sli-text[data-el="${sel.id}"]`);
          if (!node) return;
          const spans = node.querySelectorAll('span.fb-blank[data-fb-answer]');
          if (spans.length === 0) return;
          const last = spans[spans.length - 1];
          const answer = last.getAttribute('data-fb-answer') || '';
          last.replaceWith(document.createTextNode(answer));
          // Cập nhật idx
          node.querySelectorAll('span.fb-blank').forEach((s, i) => {
            s.setAttribute('data-fb-idx', String(i));
            s.textContent = '(' + (i + 1) + ')____';
          });
          sel.html = node.innerHTML;
          ctx.notifyUiChanged(true);
        };
        host.appendChild(rmBtn);
      }

      // Chọn chế độ chơi
      const modeWrap = document.createElement('span');
      modeWrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;color:#475569;';
      modeWrap.textContent = 'Chế độ: ';
      const modeSel = document.createElement('select');
      modeSel.style.cssText = 'padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;font-weight:700;';
      modeSel.innerHTML = '<option value="select">Chọn từ</option><option value="type">Nhập từ</option>';
      modeSel.value = qData.mode || 'select';
      modeSel.onchange = () => {
        qData.mode = modeSel.value;
        ctx.notifyUiChanged(true);
      };
      modeWrap.appendChild(modeSel);
      host.appendChild(modeWrap);

      // Thêm từ nhiễu (chỉ khi mode select)
      if (qData.mode === 'select') {
        const distWrap = document.createElement('div');
        distWrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:5px 8px;border-radius:8px;border:1px solid #fbbf24;background:#fffbeb;color:#92400e;max-width:520px;';

        const distLabel = document.createElement('span');
        distLabel.style.cssText = 'font-size:11px;font-weight:800;white-space:nowrap;';
        distLabel.textContent = '🎭 Từ nhiễu';
        distWrap.appendChild(distLabel);

        const chipEditor = document.createElement('div');
        chipEditor.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:220px;padding:4px 6px;border:1px solid #fcd34d;border-radius:6px;background:#fff;';

        const countChip = document.createElement('span');
        countChip.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#f59e0b;color:#fff;font-size:10px;font-weight:800;';

        const refreshCount = () => {
          countChip.textContent = String((qData.distractors || []).length);
        };

        const saveDistractors = (next) => {
          const cleaned = next.map(s => String(s || '').trim()).filter(Boolean);
          const prev = Array.isArray(qData.distractors) ? qData.distractors : [];
          if (cleaned.join('||') === prev.join('||')) return;
          qData.distractors = cleaned;
          refreshCount();
          ctx.notifyUiChanged(true);
        };

        const addDistractor = (raw) => {
          const text = String(raw || '').trim();
          if (!text) return false;
          const current = Array.isArray(qData.distractors) ? qData.distractors.slice() : [];
          current.push(text);
          saveDistractors(current);
          return true;
        };

        (Array.isArray(qData.distractors) ? qData.distractors : []).forEach((word, idx) => {
          const chip = document.createElement('span');
          chip.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;font-size:11px;font-weight:800;';
          const textNode = document.createElement('span');
          textNode.textContent = word;
          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.textContent = '×';
          removeBtn.title = 'Xóa từ nhiễu';
          removeBtn.style.cssText = 'border:0;background:transparent;color:#b45309;cursor:pointer;font-size:12px;font-weight:900;line-height:1;padding:0;';
          removeBtn.onclick = () => {
            const current = Array.isArray(qData.distractors) ? qData.distractors.slice() : [];
            current.splice(idx, 1);
            saveDistractors(current);
          };
          chip.appendChild(textNode);
          chip.appendChild(removeBtn);
          chipEditor.appendChild(chip);
        });

        const distInput = document.createElement('input');
        distInput.type = 'text';
        distInput.value = '';
        distInput.placeholder = 'Nhập từ rồi Enter';
        distInput.title = 'Nhập từ nhiễu rồi nhấn Enter hoặc dấu phẩy';
        distInput.setAttribute('data-sli-editor-input', '1');
        distInput.style.cssText = 'flex:1 1 120px;min-width:120px;padding:3px 4px;border:0;font-size:11px;font-weight:700;color:#78350f;background:transparent;outline:none;';

        const commitInput = () => {
          const ok = addDistractor(distInput.value);
          if (ok) distInput.value = '';
        };

        distInput.addEventListener('keydown', (ev) => {
          if (ev.isComposing) return;
          if (ev.key === 'Enter' || ev.key === ',') {
            ev.preventDefault();
            ev.stopPropagation();
            commitInput();
            return;
          }
          if (ev.key === 'Backspace') {
            ev.stopPropagation();
            if (!distInput.value) {
              ev.preventDefault();
              const current = Array.isArray(qData.distractors) ? qData.distractors.slice() : [];
              if (current.length > 0) {
                current.pop();
                saveDistractors(current);
              }
            }
          }
        });
        distInput.addEventListener('blur', () => { commitInput(); });
        chipEditor.appendChild(distInput);
        distWrap.appendChild(chipEditor);

        refreshCount();
        distWrap.appendChild(countChip);
        host.appendChild(distWrap);
      }

      // Hiển thị danh sách blanks
      if (blanks.length > 0) {
        const blankList = document.createElement('div');
        blankList.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center;';
        const blankLabel = document.createElement('span');
        blankLabel.style.cssText = 'font-size:11px;font-weight:700;color:#6366f1;';
        blankLabel.textContent = 'Khuyết:';
        blankList.appendChild(blankLabel);
        blanks.forEach((b) => {
          const chip = document.createElement('span');
          chip.style.cssText = 'display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;';
          chip.textContent = '(' + (b.idx + 1) + ') ' + b.answer;
          blankList.appendChild(chip);
        });
        host.appendChild(blankList);
      }
    }
  });

  // Expose cho visual-editor khi tạo child slide master trò chơi
  S._questionInsert = {
    choice: insertChoiceIntoCanvas,
    boolean: insertBooleanIntoCanvas,
    sort: insertSortIntoCanvas,
    fillblank: insertFillBlankIntoCanvas,
    ghepnoi: insertGhepNoiIntoCanvas,
    other: insertOtherQuestionIntoCanvas
  };

})();
