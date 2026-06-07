// ===== GLOBAL STATE =====
let lessonPath = '';
let lessonTitle = '';
let slides = [];
let currentSlideIndex = -1;

// Export slides to window for modules like QuestionCanvasEditor
Object.defineProperty(window, 'slides', {
  get: function() { return slides; },
  set: function(val) { slides = val; }
});

// Safety: avoid deleting lesson asset files while edits are unsaved.
// Orphan assets are cleaned up on server when saving the lesson.
// User request: delete assets immediately when removed in editor.
const DEFER_ASSET_DELETION_UNTIL_SAVE = false;

// Use inline actions (icons at bottom-right of each slide item) instead of the floating popup.
window.__inlineSlideActions = true;

// Slide list selection can target either a slide or a SlideInfor page (within an info slide)
let currentSlideListSelection = { kind: 'slide', slideIndex: -1, pageIndex: -1 };

function setSlideListSelection(sel) {
  const s0 = (sel && typeof sel === 'object') ? sel : {};
  const kind = (s0.kind === 'infoPage') ? 'infoPage' : 'slide';
  const slideIndex = Number.isFinite(Number(s0.slideIndex)) ? Number(s0.slideIndex) : -1;
  const pageIndex = Number.isFinite(Number(s0.pageIndex)) ? Number(s0.pageIndex) : -1;
  currentSlideListSelection = { kind, slideIndex, pageIndex };
}

// Exposed for SlideActionsPopup to anchor correctly and to decide delete confirm text
window.getCurrentSlideActionsSelection = function () {
  const s = currentSlideListSelection;
  if (!s || typeof s !== 'object') return null;
  if (s.kind === 'infoPage' && s.slideIndex >= 0 && s.pageIndex >= 0) {
    return { slideIndex: s.slideIndex, pageIndex: s.pageIndex };
  }
  if (typeof currentSlideIndex === 'number' && currentSlideIndex >= 0) {
    return { slideIndex: currentSlideIndex };
  }
  return null;
};

// Exposed for SlideActionsPopup: show/hide "add child" when selecting a SlideInfor slide
window.canCreateChildSlideForSelection = function (sel) {
  const si = Number(sel?.slideIndex);
  const i = Number.isFinite(si) ? si : Number(currentSlideIndex);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return false;
  const slide = slides[i];
  // UX: “Thêm slide con” is no longer available for SlideInfor slides.
  // Keep it for master slides (creates an info slide with parentMasterId).
  const t = slide ? String(slide.type || '') : '';
  return !!slide && (t === 'master' || t === 'mastermedia');
};

// Exposed for SlideInfor ribbon tools: show/hide “Thêm câu hỏi con”
// Only show it for slide type masterinfor.
window.canAddSlideInforMasterChildQuestion = function () {
  const i = Number(currentSlideIndex);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return false;
  const slide = slides[i];
  return !!slide && String(slide.type || '') === 'masterinfor';
};

function dispatchVisualEditorSlideChangeEvent(extraDetail) {
  try {
    const i = Number(currentSlideIndex);
    const slide = (Number.isFinite(i) && i >= 0 && i < slides.length) ? slides[i] : null;
    const detail = {
      slideIndex: (Number.isFinite(i) ? i : -1),
      slideId: slide?.id ? String(slide.id) : '',
      slideType: slide?.type ? String(slide.type) : '',
      ...(extraDetail && typeof extraDetail === 'object' ? extraDetail : {})
    };
    window.dispatchEvent(new CustomEvent('visual-editor:slide-change', { detail }));
  } catch {}
}

// Exposed for SlideActionsPopup
window.addChildSlide = function () {
  try { addChildSlide(); } catch (e) { console.warn('addChildSlide failed', e); }
};

// Called by inline list actions
window.addChildSlideForIndex = function (index) {
  try { addChildSlideForIndex(index); } catch (e) { console.warn('addChildSlideForIndex failed', e); }
};

// Master slide UI state (collapsed groups)
const collapsedMasterIds = new Set();

function getSelectedSlideIndexForAutoCollapse() {
  const sel = currentSlideListSelection;
  if (sel && sel.kind === 'infoPage' && Number.isFinite(Number(sel.slideIndex))) return Number(sel.slideIndex);
  return Number.isFinite(Number(currentSlideIndex)) ? Number(currentSlideIndex) : -1;
}

function buildSlideIndexById() {
  const map = new Map();
  slides.forEach((s, idx) => {
    if (!s || typeof s !== 'object' || !s.id) return;
    const id = String(s.id);
    if (!id) return;
    map.set(id, idx);
  });
  return map;
}

function isContainerSlide(slide) {
  if (!slide || typeof slide !== 'object') return false;
  const t = String(slide.type || '');
  if (t === 'master') return true;
  if (t === 'mastermedia') return true;
  if (t === 'masterinfor') return true;
  return isSlideInforMasterSlide(slide);
}

function hasAnyChildrenById(parentId) {
  const pid = String(parentId || '');
  if (!pid) return false;
  for (const s of slides) {
    if (!s || typeof s !== 'object') continue;
    if (String(s.type || '') === 'master') continue;
    if (s.parentMasterId && String(s.parentMasterId) === pid) return true;
  }
  return false;
}

function isSlideIndexWithinContainer(selectedIndex, containerId, indexById) {
  const ci = String(containerId || '');
  if (!ci) return false;
  if (!Number.isFinite(Number(selectedIndex)) || selectedIndex < 0 || selectedIndex >= slides.length) return false;
  let guard = 0;
  let cur = slides[selectedIndex];
  while (cur && typeof cur === 'object' && guard < 6) {
    if (cur.id && String(cur.id) === ci) return true;
    const pid = cur.parentMasterId ? String(cur.parentMasterId) : '';
    if (!pid) return false;
    if (pid === ci) return true;
    const pIdx = indexById ? indexById.get(pid) : findSlideIndexById(pid);
    if (!Number.isFinite(Number(pIdx)) || pIdx < 0) return false;
    cur = slides[pIdx];
    guard += 1;
  }
  return false;
}

function autoCollapseChildGroups() {
  const selIdx = getSelectedSlideIndexForAutoCollapse();
  if (!Number.isFinite(selIdx) || selIdx < 0 || selIdx >= slides.length) return;
  const indexById = buildSlideIndexById();

  slides.forEach((s) => {
    if (!isContainerSlide(s) || !s.id) return;
    const cid = String(s.id);
    if (!hasAnyChildrenById(cid)) return;
    const inside = isSlideIndexWithinContainer(selIdx, cid, indexById);
    if (inside) collapsedMasterIds.delete(cid);
    else collapsedMasterIds.add(cid);
  });
}

function getDescendantIndicesForParentId(parentId) {
  const pid = String(parentId || '');
  if (!pid) return [];
  const idxById = buildSlideIndexById();
  const out = [];
  const visited = new Set();
  const stack = [pid];
  while (stack.length) {
    const curPid = String(stack.pop() || '');
    if (!curPid || visited.has(curPid)) continue;
    visited.add(curPid);
    slides.forEach((s, idx) => {
      if (!s || typeof s !== 'object') return;
      if (String(s.type || '') === 'master') return;
      if (!s.parentMasterId || String(s.parentMasterId) !== curPid) return;
      out.push(idx);
      if (s.id && idxById.has(String(s.id))) {
        // Allow nested trees (legacy), but keep it bounded via visited.
        stack.push(String(s.id));
      }
    });
  }
  // Keep unique + stable by original order
  return [...new Set(out)].sort((a, b) => a - b);
}

let isDirty = false;
let pendingSaveCloseAfter = false;
let pendingTeachAfterFirstSave = false;
let _veIsComposing = false;
let _veCompositionPending = false;
let _veRenderTimer = null;

// Debounce rendering cho slides list + preview (tránh rebuild DOM liên tục khi gõ)
function _veDebouncedRender() {
  if (_veRenderTimer) return;
  _veRenderTimer = requestAnimationFrame(() => {
    _veRenderTimer = null;
    try { renderSlidesList(); } catch (_) {}
    try { renderPreview(); } catch (_) {}
  });
}

let toastTimer = null;

// SlideInfor editor instance (for type: info)
let slideInforEditorApi = null;
let slideInforEditorMode = '';
let slideInforEditorSlideIndex = -1;
let slideInforSuppressFirstChange = false;
let slideInforUiUpdateTimer = null;
let slideInforUiUpdateLastSlideId = '';
let slideInforTopCollapsed = false;

// SlideInfor background music: propagate across slides (lesson-wide)
// Fired by modules/slide-infor-tools/insert/add-bgm.js
window.addEventListener('sli:bgmChanged', (ev) => {
  try {
    const d = ev && ev.detail && typeof ev.detail === 'object' ? ev.detail : {};
    const bgm = d.bgm && typeof d.bgm === 'object' ? d.bgm : null;
    const url = bgm ? String(bgm.url || '').trim() : '';

    if (!Array.isArray(slides) || !slides.length) return;

    slides.forEach((s) => {
      if (!s || typeof s !== 'object') return;
      const t = String(s.type || '').trim();
      if (t !== 'info' && t !== 'masterinfor') return;
      if (!s.design || typeof s.design !== 'object') return;

      if (!url) {
        try { delete s.design.bgm; } catch (_) { s.design.bgm = null; }
        return;
      }

      const loop = (bgm.loop === undefined || bgm.loop === null) ? true : !!bgm.loop;
      const vr = (bgm.volume === undefined || bgm.volume === null) ? 0.7 : Number(bgm.volume);
      const volume = Number.isFinite(vr) ? Math.max(0, Math.min(1, vr)) : 0.7;
      s.design.bgm = { url, loop, volume };
    });

    isDirty = true;
    try { scheduleSlideInforUiUpdate(); } catch (_) {}
  } catch (_) {
    // ignore
  }
});

// Track per-slide asset URL snapshots to auto-clean orphaned uploaded files.
// Key: slideId (string) -> Set(url)
const __slideAssetUrlSnapshotBySlideId = new Map();

function snapshotSlideAssetUrls(slide) {
  try {
    const s = (slide && typeof slide === 'object') ? slide : null;
    if (!s || !lessonPath) return new Set();
    const prefix = getLessonAssetsUrlPrefix();
    if (!prefix) return new Set();
    return new Set(collectSlideAssetUrls(s, prefix));
  } catch {
    return new Set();
  }
}

function diffRemovedUrls(beforeSet, afterSet) {
  const removed = [];
  const before = (beforeSet instanceof Set) ? beforeSet : new Set();
  const after = (afterSet instanceof Set) ? afterSet : new Set();
  before.forEach((u) => {
    if (!after.has(u)) removed.push(u);
  });
  return removed;
}

function getQuestionDesignElements(design) {
  const d = (design && typeof design === 'object') ? design : null;
  if (!d) return [];
  if (Array.isArray(d.elements)) return d.elements;
  const pages = Array.isArray(d.pages) ? d.pages : [];
  if (!pages.length) return [];
  const active = Number.isFinite(Number(d.activePage)) ? Number(d.activePage) : 0;
  const page = pages[active] || pages[0];
  return Array.isArray(page?.elements) ? page.elements : [];
}

function normalizeQuestionDesignForStorage(design) {
  const d0 = (design && typeof design === 'object') ? design : null;
  if (!d0) return null;
  try {
    const ensured = (window.SlideInfor && typeof window.SlideInfor.ensureDesign === 'function')
      ? window.SlideInfor.ensureDesign(d0)
      : d0;
    const out = normalizeQuestionEditorStage(ensured);
    out.elements = JSON.parse(JSON.stringify(getQuestionDesignElements(out)));
    if (!Number.isFinite(Number(out.activePage))) out.activePage = 0;
    return out;
  } catch {
    return null;
  }
}

function normalizeQuestionEditorStage(design) {
  const d0 = (design && typeof design === 'object') ? design : null;
  if (!d0) return d0;

  const out = JSON.parse(JSON.stringify(d0));
  const stageW = Number(out?.stage?.width) || 0;
  const stageH = Number(out?.stage?.height) || 0;
  if (!stageW || !stageH) return out;

  // Question content should be landscape so it can fill editor/live containers.
  // Auto-normalize old portrait data (e.g. 960x1080) to 16:9.
  const isPortraitLike = stageH > (stageW * 0.9);
  if (!isPortraitLike) return out;

  const targetW = 1920;
  const targetH = 1080;
  const sx = targetW / stageW;
  const sy = targetH / stageH;

  const scaleNumber = (v, factor) => {
    const n = Number(v);
    return Number.isFinite(n) ? (n * factor) : v;
  };

  const scaleElement = (el) => {
    if (!el || typeof el !== 'object') return;
    if (Object.prototype.hasOwnProperty.call(el, 'x')) el.x = scaleNumber(el.x, sx);
    if (Object.prototype.hasOwnProperty.call(el, 'w')) el.w = scaleNumber(el.w, sx);
    if (Object.prototype.hasOwnProperty.call(el, 'y')) el.y = scaleNumber(el.y, sy);
    if (Object.prototype.hasOwnProperty.call(el, 'h')) el.h = scaleNumber(el.h, sy);

    if (el.p0 && typeof el.p0 === 'object') {
      if (Object.prototype.hasOwnProperty.call(el.p0, 'x')) el.p0.x = scaleNumber(el.p0.x, sx);
      if (Object.prototype.hasOwnProperty.call(el.p0, 'y')) el.p0.y = scaleNumber(el.p0.y, sy);
    }
    if (el.p1 && typeof el.p1 === 'object') {
      if (Object.prototype.hasOwnProperty.call(el.p1, 'x')) el.p1.x = scaleNumber(el.p1.x, sx);
      if (Object.prototype.hasOwnProperty.call(el.p1, 'y')) el.p1.y = scaleNumber(el.p1.y, sy);
    }
    if (el.c0 && typeof el.c0 === 'object') {
      if (Object.prototype.hasOwnProperty.call(el.c0, 'x')) el.c0.x = scaleNumber(el.c0.x, sx);
      if (Object.prototype.hasOwnProperty.call(el.c0, 'y')) el.c0.y = scaleNumber(el.c0.y, sy);
    }
    if (el.c1 && typeof el.c1 === 'object') {
      if (Object.prototype.hasOwnProperty.call(el.c1, 'x')) el.c1.x = scaleNumber(el.c1.x, sx);
      if (Object.prototype.hasOwnProperty.call(el.c1, 'y')) el.c1.y = scaleNumber(el.c1.y, sy);
    }
  };

  const pages = Array.isArray(out.pages) ? out.pages : [];
  pages.forEach((p) => {
    const list = Array.isArray(p?.elements) ? p.elements : [];
    list.forEach(scaleElement);
  });

  if (Array.isArray(out.elements)) {
    out.elements.forEach(scaleElement);
  }

  out.stage = { width: targetW, height: targetH };
  return out;
}

function getMasterGameTypeOptionsHtml(gameType) {
  const cur = String(gameType || 'race');
  return [
    { value: 'race', label: 'Chạy đua về đích' },
    { value: 'web:demo-clickspeed', label: 'WebGame: Click tốc độ' },
    { value: 'web:maze-quest', label: 'WebGame: Mê cung nhặt chìa' },
    { value: 'web:quiz-sprint', label: 'WebGame: Quiz Sprint' }
  ].map(item => `<option value="${item.value}" ${cur === item.value ? 'selected' : ''}>${item.label}</option>`).join('');
}

function getMasterGameTypeLabel(gameType) {
  const map = {
    'race': 'Chạy đua về đích',
    'web:demo-clickspeed': 'WebGame: Click tốc độ',
    'web:maze-quest': 'WebGame: Mê cung nhặt chìa',
    'web:quiz-sprint': 'WebGame: Quiz Sprint'
  };
  return map[String(gameType || 'race')] || 'Trò chơi';
}

function getMazeDifficultyLabel(level) {
  const map = {
    1: '1 - Dễ',
    2: '2 - Vừa',
    3: '3 - Chuẩn',
    4: '4 - Khó',
    5: '5 - Rất khó'
  };
  return map[Number(level) || 3] || '3 - Chuẩn';
}

function createMasterPreviewTextEl(id, box, html, style, z) {
  return {
    id,
    type: 'text',
    x: Number(box?.x) || 0,
    y: Number(box?.y) || 0,
    w: Number(box?.w) || 100,
    h: Number(box?.h) || 60,
    rotate: 0,
    z: Number(z) || 1,
    locked: false,
    html: String(html || ''),
    style: Object.assign({
      fontSize: 32,
      color: '#0f172a',
      align: 'center',
      vAlign: 'center',
      bg: '#ffffff',
      stroke: '#cbd5e1',
      strokeWidth: 2
    }, style || {}),
    animations: []
  };
}

function buildMasterGamePreviewDesign(slide) {
  const s = (slide && typeof slide === 'object') ? slide : {};
  const gameType = String(s.gameType || 'race');
  const gameLabel = getMasterGameTypeLabel(gameType);
  const mazeLabel = gameType === 'web:maze-quest'
    ? ` • ${getMazeDifficultyLabel(Number(s.mazeDifficulty) || 3)}`
    : '';
  const childCount = slides.filter(item => item && item.parentMasterId && s.id && String(item.parentMasterId) === String(s.id)).length;

  return {
    version: 1,
    stage: { width: 1920, height: 1080 },
    safeArea: { top: 60, bottom: 60 },
    background: { color: '#f8fafc' },
    pages: [{
      id: `page_${Date.now().toString(36)}`,
      name: 'Master Preview',
      elements: [
        createMasterPreviewTextEl('masterHead', { x: 60, y: 60, w: 1800, h: 96 }, `<b>🎮 Giao diện giáo viên khi chơi</b><br><span style="font-size:20px;color:#475569;">${escapeHtml(gameLabel + mazeLabel)}</span>`, {
          fontSize: 42,
          bg: '#eef2ff',
          stroke: '#c7d2fe',
          color: '#1e1b4b'
        }, 1),
        createMasterPreviewTextEl('masterTeams', { x: 60, y: 186, w: 360, h: 576 }, `<b>Bảng đội chơi</b><br><span style="font-size:22px;color:#475569;">Điểm số, thứ hạng và trạng thái đội sẽ hiện ở đây.</span>`, {
          fontSize: 30,
          align: 'left',
          vAlign: 'top',
          bg: '#ffffff',
          stroke: '#cbd5e1'
        }, 2),
        createMasterPreviewTextEl('masterQuestion', { x: 450, y: 186, w: 1410, h: 340 }, `<b>Câu hỏi đang mở</b><br><span style="font-size:24px;color:#475569;">Khung này mô phỏng vùng hiển thị câu hỏi, đáp án và trạng thái điều khiển của giáo viên.</span>`, {
          fontSize: 34,
          bg: '#ffffff',
          stroke: '#94a3b8',
          color: '#0f172a'
        }, 3),
        createMasterPreviewTextEl('masterAction', { x: 450, y: 556, w: 1410, h: 206 }, `<b>Khu điều phối lượt chơi</b><br><span style="font-size:22px;color:#475569;">Thông báo câu hiện tại, kết quả từng đội và nút thao tác khi chơi sẽ nằm trong vùng này.</span>`, {
          fontSize: 30,
          bg: '#eff6ff',
          stroke: '#93c5fd',
          color: '#1d4ed8'
        }, 4),
        createMasterPreviewTextEl('masterFooter', { x: 60, y: 800, w: 1800, h: 190 }, `<b>${childCount} câu hỏi con đang gắn với master này</b><br><span style="font-size:22px;color:#475569;">Canvas phía trên là bố cục xem trước khi giáo viên vận hành trò chơi. Các tham số liên quan hiển thị trên thanh công cụ.</span>`, {
          fontSize: 28,
          bg: '#fefce8',
          stroke: '#fde68a',
          color: '#854d0e'
        }, 5)
      ]
    }],
    activePage: 0,
    meta: {
      veAutoMasterPreview: true,
      previewKey: `${gameType}:${Number(s.mazeDifficulty) || 3}:${childCount}`
    }
  };
}

function ensureMasterGamePreviewDesign(slide, forceRefresh) {
  const s = (slide && typeof slide === 'object') ? slide : null;
  if (!s || String(s.type || '') !== 'master') return;
  const current = (s.questionDesign && typeof s.questionDesign === 'object') ? s.questionDesign : null;
  const shouldRefresh = !!forceRefresh && !!current?.meta?.veAutoMasterPreview;
  const isEmpty = !current || !Array.isArray(getQuestionDesignElements(current)) || !getQuestionDesignElements(current).length;
  if (!isEmpty && !shouldRefresh) return;
  s.questionDesign = buildMasterGamePreviewDesign(s);
}

function handleMasterGameToolbarChange() {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || String(slide.type || '') !== 'master') return;
  updateSlideData();
  ensureMasterGamePreviewDesign(slide, true);
  isDirty = true;
  renderEditor();
}

function buildQuestionEditorDesignForSlide(slide) {
  const s = (slide && typeof slide === 'object') ? slide : null;
  if (!s) return null;

  let base = null;
  try {
    if (window.QuestionCanvas && typeof window.QuestionCanvas.parseDesign === 'function') {
      base = window.QuestionCanvas.parseDesign(s);
    }
  } catch (_) {}

  if (!base && s.questionDesign && typeof s.questionDesign === 'object') {
    base = s.questionDesign;
  }

  if ((!base || !getQuestionDesignElements(base).length) && String(s.type || '') === 'master') {
    base = buildMasterGamePreviewDesign(s);
  }

  if (!base) {
    base = {
      stage: { width: 1920, height: 1080 },
      safeArea: { top: 0, bottom: 0 },
      background: { color: '#ffffff' },
      pages: [{ elements: [] }],
      activePage: 0
    };
  }

  try {
    if (window.SlideInfor && typeof window.SlideInfor.ensureDesign === 'function') {
      return normalizeQuestionEditorStage(window.SlideInfor.ensureDesign(base));
    }
  } catch (_) {}
  return base;
}

const CANVAS_ONLY_INTERACTIVE_TYPES = new Set(['choice', 'multiple', 'boolean', 'sort', 'sapxepcau', 'ghepnoi', 'ghephinh', 'fillblank']);
const QUESTION_LAYER_PRESET_STORAGE_KEY = 've_question_layer_presets_v1';
const CHOICE_MULTIPLE_LAYER_TEMPLATES = [
  { template: 'right-panel', id: 'builtin_template_right_panel', label: '📚 Mẫu khung phải' },
  { template: 'left-panel', id: 'builtin_template_left_panel', label: '📚 Mẫu khung trái' },
  { template: 'top-2x2', id: 'builtin_template_top_2x2', label: '🪟 Mẫu trên + 2x2' },
  { template: 'top-inline-4', id: 'builtin_template_top_inline_4', label: '➖ Mẫu trên + ngang' }
];

function isCanvasOnlyInteractiveType(type) {
  return CANVAS_ONLY_INTERACTIVE_TYPES.has(String(type || '').trim().toLowerCase());
}

function isChoiceOrMultipleType(type) {
  const t = String(type || '').trim().toLowerCase();
  return t === 'choice' || t === 'multiple' || t === 'tracnghiem';
}

function getChoiceMultipleTemplateByPresetId(presetId) {
  const id = String(presetId || '').trim();
  return CHOICE_MULTIPLE_LAYER_TEMPLATES.find((it) => String(it.id || '') === id) || null;
}

function buildChoiceMultipleLayerPresetOptions(slide) {
  const type = String(slide?.type || '').trim().toLowerCase();
  const list = getQuestionLayerPresetsByType(type);
  const selectedPresetId = String(slide?.questionLayerPresetId || '').trim();

  const presetOpts = list
    .map((it) => {
      const id = String(it?.id || '').trim();
      const name = String(it?.name || 'Layer').trim();
      return `<option value="${escapeHtml(id)}" ${selectedPresetId === id ? 'selected' : ''}>${escapeHtml(name)}</option>`;
    })
    .join('');

  return `
    <option value="">(Chọn layer đã lưu)</option>
    ${presetOpts || '<option value="" disabled>(Chưa có)</option>'}
  `;
}

function buildChoiceMultipleTemplatePreviewSvg(templateName) {
  const t = String(templateName || '').trim().toLowerCase();
  const base = '#f8fafc';
  const border = '#cbd5e1';
  const title = '#e2e8f0';
  const option = '#0f766e';
  const optionBody = '#e2e8f0';
  if (t === 'left-panel') {
    return `<svg viewBox="0 0 200 120" width="100%" height="72" aria-hidden="true"><rect x="1" y="1" width="198" height="118" rx="8" fill="${base}" stroke="${border}"/><rect x="12" y="14" width="82" height="92" rx="4" fill="none" stroke="${title}"/><rect x="106" y="14" width="80" height="20" rx="3" fill="none" stroke="${option}"/><rect x="106" y="38" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="106" y="62" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="106" y="86" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/></svg>`;
  }
  if (t === 'top-2x2') {
    return `<svg viewBox="0 0 200 120" width="100%" height="72" aria-hidden="true"><rect x="1" y="1" width="198" height="118" rx="8" fill="${base}" stroke="${border}"/><rect x="12" y="12" width="176" height="54" rx="4" fill="none" stroke="${title}"/><rect x="12" y="72" width="84" height="16" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="104" y="72" width="84" height="16" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="12" y="92" width="84" height="16" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="104" y="92" width="84" height="16" rx="3" fill="${optionBody}" stroke="${option}"/></svg>`;
  }
  if (t === 'top-inline-4') {
    return `<svg viewBox="0 0 200 120" width="100%" height="72" aria-hidden="true"><rect x="1" y="1" width="198" height="118" rx="8" fill="${base}" stroke="${border}"/><rect x="12" y="12" width="176" height="70" rx="4" fill="none" stroke="${title}"/><rect x="12" y="90" width="41" height="18" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="57" y="90" width="41" height="18" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="102" y="90" width="41" height="18" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="147" y="90" width="41" height="18" rx="3" fill="${optionBody}" stroke="${option}"/></svg>`;
  }
  return `<svg viewBox="0 0 200 120" width="100%" height="72" aria-hidden="true"><rect x="1" y="1" width="198" height="118" rx="8" fill="${base}" stroke="${border}"/><rect x="12" y="14" width="82" height="92" rx="4" fill="none" stroke="${title}"/><rect x="106" y="14" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="106" y="38" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="106" y="62" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/><rect x="106" y="86" width="80" height="20" rx="3" fill="${optionBody}" stroke="${option}"/></svg>`;
}

function buildChoiceMultipleTemplateCardHtml(selectedTemplateName) {
  const selected = String(selectedTemplateName || '').trim().toLowerCase();
  return CHOICE_MULTIPLE_LAYER_TEMPLATES.map((it) => {
    const template = String(it.template || '').trim();
    const active = selected === template;
    return `
      <button type="button" class="q-layer-template-card" data-template="${escapeHtml(template)}" title="${escapeHtml(it.label)}" style="display:flex; flex-direction:column; gap:6px; align-items:stretch; min-width:162px; max-width:178px; border:2px solid ${active ? '#0284c7' : '#cbd5e1'}; border-radius:10px; padding:6px; background:${active ? '#ecfeff' : '#fff'}; cursor:pointer;">
        <span style="display:block; border-radius:8px; overflow:hidden; background:#f8fafc; border:1px solid #e2e8f0;">${buildChoiceMultipleTemplatePreviewSvg(template)}</span>
        <span style="font-size:12px; font-weight:800; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(it.label.replace(/^[^\s]+\s+/, ''))}</span>
      </button>
    `;
  }).join('');
}

function getCanvasOptionLabel(index) {
  return String.fromCharCode(65 + (Number(index) % 26));
}

function parseCanvasOptionLines(slide) {
  const t = String(slide?.type || '').trim().toLowerCase();
  if (t === 'boolean') {
    const opts = String(slide?.options || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
    return (opts.length >= 2) ? opts.slice(0, 2) : ['Đúng', 'Sai'];
  }
  const opts = String(slide?.options || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
  if (opts.length) return opts;
  return ['Đáp án A'];
}

let __qcanvasPendingFocusOptionIndex = -1;
let __qcanvasDragOptionIndex = -1;

function normalizeCanvasOptionHtmlMap(map, maxLen) {
  const out = {};
  const limit = Math.max(0, Number(maxLen) || 0);
  const src = (map && typeof map === 'object') ? map : {};
  Object.keys(src).forEach((k) => {
    const i = Number(k);
    if (!Number.isFinite(i) || i < 0 || i >= limit) return;
    const html = String(src[k] || '').trim();
    if (!html) return;
    out[i] = html;
  });
  return out;
}

function isCanvasOptionCorrect(type, index, answer) {
  const t = String(type || '').trim().toLowerCase();
  const i = Number(index);
  if (!Number.isFinite(i) || i < 0) return false;
  if (t === 'choice') return Number(answer) === i;
  if (t === 'multiple') {
    const arr = Array.isArray(answer) ? answer : [];
    return arr.map(v => Number(v)).some(v => Number.isFinite(v) && v === i);
  }
  return false;
}

function extractCanvasFormValueFromHtml(rawHtml, role, fallbackText = '') {
  const html = String(rawHtml || '').trim();
  if (!html) return String(fallbackText || '').trim();
  try {
    const div = document.createElement('div');
    div.innerHTML = html;
    const byRole = div.querySelector(`[data-qcanvas-role="${role}"]`);
    if (byRole) {
      const txt = String(byRole.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (txt) return txt;
    }
  } catch (_) {}
  return String(stripHtmlTags(html) || fallbackText || '').trim();
}

function buildCanvasOptionFormHtml(type, index, valueText, isCorrect = false, valueHtml = '') {
  const t = String(type || '').trim().toLowerCase();
  const idx = Number(index) || 0;
  const safeValue = escapeHtml(String(valueText || '').trim());
  const richValue = String(valueHtml || '').trim();
  const displayValueHtml = richValue || safeValue;
  if (t === 'boolean') {
    const boolValue = idx === 0 ? 'true' : 'false';
    const label = idx === 0 ? 'ĐÚNG' : 'SAI';
    return `<span class="qcanvas-bool-opt qcanvas-form-row" data-bool-value="${boolValue}" data-option-index="${idx}" style="display:flex; align-items:center; gap:10px; width:100%; box-sizing:border-box;"><span class="qcanvas-form-label" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:64px; height:34px; border:1px solid #94a3b8; border-radius:8px; padding:0 10px; font-size:20px; font-weight:900; color:#334155; background:#f8fafc;">${label}</span><span class="qcanvas-form-value" data-qcanvas-role="option-value" style="display:inline-flex; align-items:center; flex:1 1 auto; min-height:34px; border:1px solid #cbd5e1; border-radius:8px; padding:4px 10px; background:#ffffff;">${displayValueHtml}</span></span>`;
  }

  const cls = t === 'multiple' ? 'qcanvas-opt-multiple' : 'qcanvas-opt-choice';
  const label = getCanvasOptionLabel(idx);
  const pick = (t === 'multiple') ? (isCorrect ? '☑' : '☐') : (isCorrect ? '◉' : '○');
  const rowBorder = '#e2e8f0';
  const valueBorder = '#cbd5e1';
  const tickBadge = isCorrect
    ? '<span class="qcanvas-editor-only" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" style="position:absolute; top:8px; right:8px; width:26px; height:26px; border-radius:999px; background:linear-gradient(135deg,#22c55e 0%,#16a34a 55%,#34d399 100%); color:#fff; display:inline-flex; align-items:center; justify-content:center; font-size:16px; font-weight:900; box-shadow:0 8px 20px rgba(22,163,74,0.30),0 0 0 4px rgba(74,222,128,0.16); pointer-events:none;">✓</span>'
    : '';
  return `<span class="${cls} qcanvas-form-row qcanvas-special-option" data-option-index="${idx}" data-correct="${isCorrect ? '1' : '0'}" style="position:relative; display:flex; align-items:flex-start; gap:12px; width:100%; box-sizing:border-box; border:1px solid ${rowBorder}; border-radius:12px; background:#ffffff; padding:8px 10px 8px 10px;">${tickBadge}<span class="qcanvas-special-controls" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" style="display:inline-flex; align-items:center; gap:10px; padding-top:2px;"><button type="button" class="qcanvas-editor-only" data-qcanvas-action="toggle-correct" data-option-index="${idx}" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" title="Đặt đáp án đúng" style="min-width:36px; height:36px; border:1px solid #94a3b8; border-radius:999px; background:#ffffff; font-weight:900; cursor:pointer; line-height:1; font-size:18px;">${pick}</button><span class="qcanvas-form-label" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:52px; height:42px; border:1px solid #94a3b8; border-radius:10px; font-size:24px; font-weight:900; color:#334155; background:#f8fafc;">${label}</span></span><span class="qcanvas-form-value qcanvas-special-value" data-qcanvas-role="option-value" style="display:block; flex:1 1 auto; min-height:42px; border:1px solid ${valueBorder}; border-radius:10px; padding:8px 12px; background:#ffffff; cursor:text; white-space:pre-wrap; word-break:break-word; overflow-wrap:anywhere; line-height:1.4;">${displayValueHtml}</span><span class="qcanvas-editor-only qcanvas-special-actions" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" style="display:inline-flex; align-items:center; gap:6px; padding-top:2px;"><button type="button" data-qcanvas-action="add-option-at" data-option-index="${idx}" data-qcanvas-add-below="1" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" title="Thêm dòng bên dưới" style="min-width:36px; height:36px; border:1px solid #bfdbfe; color:#1d4ed8; border-radius:10px; background:#eff6ff; cursor:pointer; font-size:20px;">＋</button><span data-qcanvas-drag="option" data-option-index="${idx}" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" draggable="true" title="Kéo để sắp xếp" style="min-width:36px; height:36px; border:1px solid #cbd5e1; border-radius:10px; background:#fff; cursor:grab; display:inline-flex; align-items:center; justify-content:center; user-select:none; font-size:18px;">↕</span><button type="button" data-qcanvas-action="delete-row" data-option-index="${idx}" data-qcanvas-locked="1" data-sli-ui="1" contenteditable="false" title="Xóa hàng" style="min-width:36px; height:36px; border:1px solid #fecaca; color:#b91c1c; border-radius:10px; background:#fff; cursor:pointer; font-size:18px;">✕</button></span></span>`;
}

function lockQcanvasSpecialOptionControls(hostEl) {
  const host = hostEl;
  if (!host) return;

  const locked = host.querySelectorAll('[data-qcanvas-locked="1"]');
  locked.forEach((node) => {
    try { node.setAttribute('contenteditable', 'false'); } catch (_) {}
    try { node.setAttribute('spellcheck', 'false'); } catch (_) {}
  });

  const values = host.querySelectorAll('[data-qcanvas-role="option-value"]');
  values.forEach((node) => {
    try { node.setAttribute('contenteditable', 'true'); } catch (_) {}
    try { node.setAttribute('spellcheck', 'true'); } catch (_) {}
  });
}

function reflowCanvasOptionRowsByDom(hostEl) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  const type = String(slide.type || '').trim().toLowerCase();
  if (type !== 'choice' && type !== 'multiple' && type !== 'boolean') return;

  const design = (slide.questionDesign && typeof slide.questionDesign === 'object') ? slide.questionDesign : null;
  if (!design) return;
  const elements = getQuestionDesignElements(design);
  if (!Array.isArray(elements) || !elements.length) return;

  const optionEls = elements
    .map((el) => {
      const id = String(el?.id || '');
      const m = id.match(/^qcanvas_opt_(\d+)$/);
      if (!m) return null;
      return { el, id, idx: Number(m[1]) };
    })
    .filter(Boolean)
    .sort((a, b) => a.idx - b.idx);

  if (!optionEls.length) return;

  const host = hostEl;
  const stageW = Math.max(320, Number(design?.stage?.width) || 1920);
  const snapThreshold = 14;
  const snapToTargets = (value, targets, threshold) => {
    const base = Number(value);
    if (!Number.isFinite(base) || !Array.isArray(targets) || !targets.length) return base;
    let best = null;
    let bestDelta = Infinity;
    targets.forEach((t) => {
      const n = Number(t);
      if (!Number.isFinite(n)) return;
      const d = Math.abs(n - base);
      if (d > 0.25 && d <= threshold && d < bestDelta) {
        bestDelta = d;
        best = n;
      }
    });
    return Number.isFinite(best) ? best : base;
  };
  let cursorY = Number(optionEls[0].el?.y) || 250;
  const gap = 8;
  let changed = false;

  optionEls.forEach((it) => {
    let targetX = Number(it.el?.x);
    if (!Number.isFinite(targetX)) targetX = 140;
    let targetW = Number(it.el?.w);
    if (!Number.isFinite(targetW) || targetW <= 0) targetW = Math.max(560, stageW - 280);
    targetW = Math.max(240, Math.min(stageW - 40, targetW));

    const otherRows = optionEls.filter((x) => x !== it);
    const xTargets = otherRows.map((x) => Number(x?.el?.x)).filter(Number.isFinite);
    const wTargets = otherRows.map((x) => Number(x?.el?.w)).filter(Number.isFinite);
    const rightTargets = otherRows
      .map((x) => Number(x?.el?.x) + Number(x?.el?.w))
      .filter(Number.isFinite);

    targetX = snapToTargets(targetX, xTargets, snapThreshold);
    targetW = snapToTargets(targetW, wTargets, snapThreshold);
    const snappedRight = snapToTargets(targetX + targetW, rightTargets, snapThreshold);
    targetW = Math.max(240, Math.min(stageW - targetX - 20, snappedRight - targetX));

    let targetH = Math.max(88, Number(it.el?.h) || 88);
    try {
      const valNode = host?.querySelector?.(`[data-el="${it.id}"] [data-qcanvas-role="option-value"]`);
      if (valNode) {
        const need = Math.ceil(Number(valNode.scrollHeight) || 0) + 18;
        if (Number.isFinite(need)) targetH = Math.max(88, need);
      }
    } catch (_) {}

    if (Math.abs((Number(it.el?.h) || 0) - targetH) > 0.5) {
      it.el.h = targetH;
      changed = true;
    }
    if (Math.abs((Number(it.el?.x) || 0) - targetX) > 0.5) {
      it.el.x = targetX;
      changed = true;
    }
    if (Math.abs((Number(it.el?.w) || 0) - targetW) > 0.5) {
      it.el.w = targetW;
      changed = true;
    }
    if (Math.abs((Number(it.el?.y) || 0) - cursorY) > 0.5) {
      it.el.y = cursorY;
      changed = true;
    }

    try {
      const node = host?.querySelector?.(`[data-el="${it.id}"]`);
      if (node) {
        node.style.left = `${Math.round(targetX)}px`;
        node.style.width = `${Math.round(targetW)}px`;
        node.style.top = `${Math.round(cursorY)}px`;
        node.style.height = `${Math.round(targetH)}px`;
      }
    } catch (_) {}

    cursorY += targetH + gap;
  });

  const answerEl = elements.find((el) => String(el?.id || '') === 'qcanvas_answer_key');
  if (answerEl && type !== 'choice' && type !== 'multiple' && type !== 'boolean') {
    const nextY = cursorY + 12;
    if (Math.abs((Number(answerEl.y) || 0) - nextY) > 0.5) {
      answerEl.y = nextY;
      changed = true;
    }
  }

  if (changed) {
    const stored = normalizeQuestionDesignForStorage(design);
    if (stored) slide.questionDesign = stored;
    isDirty = true;
  }
}

function buildCanvasAnswerKeyFormHtml(answerText, type) {
  const raw = String(answerText || '').trim();
  const body = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1).trim() : raw;
  const t = String(type || '').trim().toLowerCase();
  const showRowControls = (t === 'choice' || t === 'multiple' || t === 'boolean' || t === 'sort' || t === 'sapxepcau' || t === 'ghepnoi' || t === 'ghephinh');
  const actionsHtml = showRowControls
    ? `<span class="qcanvas-form-actions" contenteditable="false" style="display:inline-flex; align-items:center; gap:6px;"><button type="button" data-qcanvas-action="add-option" title="Thêm dòng đáp án" style="min-width:34px; height:34px; border:1px solid #cbd5e1; border-radius:8px; background:#ffffff; font-weight:900; cursor:pointer;">＋</button><button type="button" data-qcanvas-action="remove-option" title="Xóa dòng đáp án" style="min-width:34px; height:34px; border:1px solid #cbd5e1; border-radius:8px; background:#ffffff; font-weight:900; cursor:pointer;">－</button></span>`
    : '';
  const answerLabel = (t === 'sort' || t === 'sapxepcau' || t === 'ghepnoi' || t === 'ghephinh') ? 'Danh sách đáp án' : 'Đáp án đúng';
  return `<span class="qcanvas-answer-key qcanvas-form-row" data-qcanvas-role="answer-row" style="display:flex; align-items:center; gap:10px; width:100%; box-sizing:border-box;"><span class="qcanvas-form-label" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:160px; height:34px; border:1px solid #94a3b8; border-radius:8px; padding:0 10px; font-size:18px; font-weight:900; color:#334155; background:#f8fafc;">${answerLabel}</span><span class="qcanvas-form-value" data-qcanvas-role="answer-value" style="display:inline-flex; align-items:center; flex:1 1 auto; min-height:34px; border:1px solid #cbd5e1; border-radius:8px; padding:4px 10px; background:#ffffff;">${escapeHtml(body)}</span>${actionsHtml}</span>`;
}

function buildCanvasSortRowHtml(index, text) {
  const idx = Number(index) || 0;
  const label = `B${idx + 1}`;
  return `<span class="qcanvas-form-row" data-option-index="${idx}" style="display:flex; align-items:center; gap:12px; width:100%; box-sizing:border-box;"><span class="qcanvas-form-label" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:56px; height:40px; border:1px solid #94a3b8; border-radius:10px; font-size:20px; font-weight:900; color:#334155; background:#f8fafc;">${label}</span><span class="qcanvas-form-value" data-qcanvas-role="sort-value" style="display:inline-flex; align-items:center; flex:1 1 auto; min-height:40px; border:1px solid #cbd5e1; border-radius:10px; padding:6px 12px; background:#ffffff;">${escapeHtml(String(text || '').trim())}</span><span class="qcanvas-editor-only" contenteditable="false" style="display:inline-flex; align-items:center; gap:4px;"><button type="button" data-qcanvas-action="delete-row" data-option-index="${idx}" title="Xóa hàng" style="min-width:34px; height:34px; border:1px solid #fecaca; color:#b91c1c; border-radius:10px; background:#fff; cursor:pointer; font-size:18px;">✕</button></span></span>`;
}

function buildCanvasSentenceRowHtml(index, text) {
  const idx = Number(index) || 0;
  const label = `T${idx + 1}`;
  return `<span class="qcanvas-form-row" data-option-index="${idx}" style="display:flex; align-items:center; gap:12px; width:100%; box-sizing:border-box;"><span class="qcanvas-form-label" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:56px; height:40px; border:1px solid #94a3b8; border-radius:10px; font-size:20px; font-weight:900; color:#334155; background:#f8fafc;">${label}</span><span class="qcanvas-form-value" data-qcanvas-role="sentence-value" style="display:inline-flex; align-items:center; flex:1 1 auto; min-height:40px; border:1px solid #cbd5e1; border-radius:10px; padding:6px 12px; background:#ffffff;">${escapeHtml(String(text || '').trim())}</span><span class="qcanvas-editor-only" contenteditable="false" style="display:inline-flex; align-items:center; gap:4px;"><button type="button" data-qcanvas-action="delete-row" data-option-index="${idx}" title="Xóa hàng" style="min-width:34px; height:34px; border:1px solid #fecaca; color:#b91c1c; border-radius:10px; background:#fff; cursor:pointer; font-size:18px;">✕</button></span></span>`;
}

function buildCanvasPairRowHtml(index, leftText, rightText, mode) {
  const idx = Number(index) || 0;
  const leftRole = mode === 'ghephinh' ? 'ghephinh-left-value' : 'ghepnoi-left-value';
  const rightRole = mode === 'ghephinh' ? 'ghephinh-right-value' : 'ghepnoi-right-value';
  const leftLabel = mode === 'ghephinh' ? `H${idx + 1}` : `L${idx + 1}`;
  const rightLabel = mode === 'ghephinh' ? `N${idx + 1}` : `R${idx + 1}`;
  return `<span class="qcanvas-form-row" data-option-index="${idx}" style="display:flex; align-items:center; gap:10px; width:100%; box-sizing:border-box;"><span class="qcanvas-form-label" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:52px; height:38px; border:1px solid #94a3b8; border-radius:8px; font-size:17px; font-weight:900; color:#334155; background:#f8fafc;">${leftLabel}</span><span class="qcanvas-form-value" data-qcanvas-role="${leftRole}" style="display:inline-flex; align-items:center; flex:1 1 45%; min-height:38px; border:1px solid #cbd5e1; border-radius:8px; padding:4px 10px; background:#ffffff;">${escapeHtml(String(leftText || '').trim())}</span><span class="qcanvas-form-label" contenteditable="false" style="display:inline-flex; align-items:center; justify-content:center; min-width:52px; height:38px; border:1px solid #94a3b8; border-radius:8px; font-size:17px; font-weight:900; color:#334155; background:#f8fafc;">${rightLabel}</span><span class="qcanvas-form-value" data-qcanvas-role="${rightRole}" style="display:inline-flex; align-items:center; flex:1 1 45%; min-height:38px; border:1px solid #cbd5e1; border-radius:8px; padding:4px 10px; background:#ffffff;">${escapeHtml(String(rightText || '').trim())}</span><span class="qcanvas-editor-only" contenteditable="false" style="display:inline-flex; align-items:center; gap:4px;"><button type="button" data-qcanvas-action="delete-row" data-option-index="${idx}" title="Xóa hàng" style="min-width:34px; height:34px; border:1px solid #fecaca; color:#b91c1c; border-radius:10px; background:#fff; cursor:pointer; font-size:18px;">✕</button></span></span>`;
}

function renderCanvasLayerToolbar(slide) {
  if (!_veShouldShowTimeLimit(slide) || isCanvasOnlyInteractiveType(slide?.type)) return '';
  return `
    <div style="display:flex; align-items:center; gap:8px; padding:6px 8px; margin-bottom:6px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; flex-wrap:wrap;">
      ${_veTimeLimitCompactHtml(slide, {
        selectId: 'veTimeLimitSec',
        label: 'Tự kết thúc',
        title: 'Thời gian tự kết thúc và đếm ngược của câu hỏi',
        wrapStyle: 'display:inline-flex;align-items:center;gap:6px;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;font-size:12px;font-weight:800;color:#1e40af;white-space:nowrap;cursor:pointer;',
        selectStyle: 'border:none;background:transparent;font-size:12px;font-weight:900;color:#1e40af;padding:0 2px;min-width:58px;cursor:pointer;appearance:none;-webkit-appearance:none;'
      })}
      <span style="font-size:12px; color:#64748b;">Hết giờ sẽ tự kết thúc câu hỏi khi trình chiếu.</span>
    </div>`;
}

function readCanvasAnswerFromKey(type, keyText, optionCount, fallbackAnswer) {
  const t = String(type || '').trim().toLowerCase();
  const raw = String(keyText || '').trim();
  if (!raw) return fallbackAnswer;
  const afterColon = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : raw;
  const body = String(afterColon || '').trim();

  if (t === 'boolean') {
    const s = body.toLowerCase();
    if (s.includes('đúng') || s === 'true' || s === '1') return true;
    if (s.includes('sai') || s === 'false' || s === '0') return false;
    return fallbackAnswer;
  }

  const toIndex = (token) => {
    const tk = String(token || '').trim();
    if (!tk) return -1;
    if (/^\d+$/.test(tk)) {
      const n = Number(tk) - 1;
      return (n >= 0 && n < optionCount) ? n : -1;
    }
    const ch = tk.charAt(0).toUpperCase();
    if (ch >= 'A' && ch <= 'Z') {
      const n = ch.charCodeAt(0) - 65;
      return (n >= 0 && n < optionCount) ? n : -1;
    }
    return -1;
  };

  if (t === 'choice') {
    const idx = toIndex(body.split(/[\s,;]+/g).find(Boolean) || '');
    return idx >= 0 ? idx : fallbackAnswer;
  }

  if (t === 'multiple') {
    const tokens = body.split(/[\s,;]+/g).map(s => String(s || '').trim()).filter(Boolean);
    const indices = Array.from(new Set(tokens.map(toIndex).filter(i => i >= 0))).sort((a, b) => a - b);
    return indices.length ? indices : (Array.isArray(fallbackAnswer) ? fallbackAnswer : []);
  }

  return fallbackAnswer;
}

function formatCanvasAnswerKey(slide, optionCount) {
  const t = String(slide?.type || '').trim().toLowerCase();
  if (t === 'boolean') {
    const ans = (slide?.answer === false || String(slide?.answer) === 'false') ? 'Sai' : 'Đúng';
    return `Đáp án đúng: ${ans}`;
  }
  if (t === 'choice') {
    const idx = Number.isFinite(Number(slide?.answer)) ? Number(slide.answer) : 0;
    const safe = Math.max(0, Math.min(optionCount - 1, idx));
    return `Đáp án đúng: ${getCanvasOptionLabel(safe)}`;
  }
  if (t === 'multiple') {
    const arr = Array.isArray(slide?.answer) ? slide.answer : [];
    const labels = arr
      .map(i => Number(i))
      .filter(i => Number.isFinite(i) && i >= 0 && i < optionCount)
      .sort((a, b) => a - b)
      .map(getCanvasOptionLabel);
    return `Đáp án đúng: ${labels.join(', ') || 'A'}`;
  }
  return '';
}

function loadQuestionLayerPresetStore() {
  try {
    const raw = localStorage.getItem(QUESTION_LAYER_PRESET_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveQuestionLayerPresetStore(items) {
  try {
    localStorage.setItem(QUESTION_LAYER_PRESET_STORAGE_KEY, JSON.stringify(Array.isArray(items) ? items : []));
  } catch (_) {}
}

function getQuestionLayerPresetsByType(type) {
  const t = String(type || '').trim().toLowerCase();
  return loadQuestionLayerPresetStore().filter((it) => String(it?.type || '').trim().toLowerCase() === t);
}

function getQuestionLayerPresetOptionsHtml(type, selectedId) {
  const list = getQuestionLayerPresetsByType(type);
  const sid = String(selectedId || '');
  return list.map((it) => {
    const id = String(it.id || '');
    const name = String(it.name || 'Layer').trim();
    return `<option value="${escapeHtml(id)}" ${id === sid ? 'selected' : ''}>${escapeHtml(name)}</option>`;
  }).join('');
}

function getActiveQuestionLayerPresetSelect() {
  return document.getElementById('questionLayerPresetSelectPopup')
    || document.getElementById('questionLayerPresetSelect')
    || null;
}

function getSelectedQuestionLayerPresetId() {
  const select = getActiveQuestionLayerPresetSelect();
  return String(select?.value || '').trim();
}

function refreshQuestionLayerToolPopup() {
  const popup = document.getElementById('questionLayerToolPopup');
  if (!popup || currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;
  const selectedPresetId = String(slide?.questionLayerPresetId || getSelectedQuestionLayerPresetId() || '');
  const opts = getQuestionLayerPresetOptionsHtml(slide.type, selectedPresetId);
  const body = popup.querySelector('[data-layer-popup-body="1"]');
  if (!body) return;
  body.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:8px;">
      <select class="form-select" id="questionLayerPresetSelectPopup" onchange="updateSlideData()">
        <option value="">(Chọn layer đã lưu)</option>
        ${opts}
      </select>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" onclick="saveCurrentQuestionLayerPreset()">💾 Lưu layer</button>
        <button type="button" class="btn btn-secondary" onclick="applySelectedQuestionLayerPreset()">📥 Lấy layer</button>
        <button type="button" class="btn btn-secondary" onclick="updateSelectedQuestionLayerPreset()">✏️ Sửa layer</button>
        <button type="button" class="btn btn-secondary" onclick="deleteSelectedQuestionLayerPreset()">🗑️ Xóa</button>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" onclick="applySchoolQuestionLayout('th')">🏫 Layer TH</button>
        <button type="button" class="btn btn-secondary" onclick="applySchoolQuestionLayout('thcs')">🏫 Layer THCS HTK</button>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" onclick="applyAnswerLayoutTemplate('right-panel')">📚 Mẫu khung phải</button>
        <button type="button" class="btn btn-secondary" onclick="applyAnswerLayoutTemplate('left-panel')">📚 Mẫu khung trái</button>
        <button type="button" class="btn btn-secondary" onclick="applyAnswerLayoutTemplate('top-2x2')">🪟 Mẫu trên + 2x2</button>
        <button type="button" class="btn btn-secondary" onclick="applyAnswerLayoutTemplate('top-inline-4')">➖ Mẫu trên + ngang</button>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" onclick="applyAiQuestionLayout('balanced')">🤖 AI 1</button>
        <button type="button" class="btn btn-secondary" onclick="applyAiQuestionLayout('columns')">🤖 AI 2</button>
        <button type="button" class="btn btn-secondary" onclick="applyAiQuestionLayout('compact')">🤖 AI 3</button>
      </div>
    </div>
  `;
}

function openQuestionLayerToolPopup(anchorBtn) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;

  const old = document.getElementById('questionLayerToolPopup');
  if (old) old.remove();

  const popup = document.createElement('div');
  popup.id = 'questionLayerToolPopup';
  popup.style.position = 'fixed';
  popup.style.zIndex = '60000';
  popup.style.minWidth = '360px';
  popup.style.maxWidth = 'min(92vw, 560px)';
  popup.style.background = '#fff';
  popup.style.border = '1px solid #cbd5e1';
  popup.style.borderRadius = '10px';
  popup.style.boxShadow = '0 14px 40px rgba(15,23,42,0.22)';
  popup.style.padding = '10px';
  popup.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
      <strong style="font-size:14px; color:#0f172a;">Layer theo loại câu hỏi</strong>
      <button type="button" class="btn btn-secondary" id="closeQuestionLayerToolPopup" style="padding:4px 8px;">✕</button>
    </div>
    <div data-layer-popup-body="1"></div>
  `;

  document.body.appendChild(popup);
  refreshQuestionLayerToolPopup();

  const closeBtn = popup.querySelector('#closeQuestionLayerToolPopup');
  if (closeBtn) closeBtn.addEventListener('click', () => popup.remove());

  const rect = anchorBtn?.getBoundingClientRect ? anchorBtn.getBoundingClientRect() : null;
  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  const vh = window.innerHeight || document.documentElement.clientHeight || 720;
  const pw = 420;
  const ph = 220;
  let left = rect ? rect.left : Math.max(12, (vw - pw) / 2);
  let top = rect ? (rect.bottom + 8) : Math.max(12, (vh - ph) / 2);
  if (left + pw > vw - 12) left = Math.max(12, vw - pw - 12);
  if (top + ph > vh - 12) top = Math.max(12, (rect ? rect.top - ph - 8 : vh - ph - 12));
  popup.style.left = `${Math.max(12, Math.round(left))}px`;
  popup.style.top = `${Math.max(12, Math.round(top))}px`;

  setTimeout(() => {
    const onDocClick = (ev) => {
      if (!popup.contains(ev.target) && ev.target !== anchorBtn) {
        popup.remove();
        document.removeEventListener('mousedown', onDocClick, true);
      }
    };
    document.addEventListener('mousedown', onDocClick, true);
  }, 0);
}

function mountQuestionLayerRibbonTool(hostEl, slide) {
  if (!hostEl || !slide) return;
  // Đặt template cards ở container riêng NGOÀI #sliRibbon để tránh bị renderRibbon() xóa
  const editorWrap = hostEl.closest('.question-canvas-editor') || hostEl.parentElement;
  if (!editorWrap) return;

  const liveSlide = slides[currentSlideIndex] || slide;
  const showLayerGroup = isChoiceOrMultipleType(liveSlide?.type);
  const showTimeLimitTool = _veShouldShowTimeLimit(liveSlide);

  let layerBar = editorWrap.querySelector('#qLayerTemplateBar');
  if (!showLayerGroup && !showTimeLimitTool) {
    if (layerBar) layerBar.style.display = 'none';
    return;
  }

  if (!layerBar) {
    layerBar = document.createElement('div');
    layerBar.id = 'qLayerTemplateBar';
    layerBar.style.cssText = 'display:flex; align-items:center; gap:8px; padding:6px 8px; background:#f8fafc; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;';
    layerBar.innerHTML = `
      <div id="qLayerTemplateCards" style="display:flex; gap:6px; flex-wrap:nowrap; overflow-x:auto;"></div>
      <div id="qLayerTimeLimitTool" style="display:flex; align-items:center; gap:6px;"></div>
      <div style="display:flex; align-items:center; gap:6px; margin-left:auto;">
        <select id="qLayerRibbonSelect" style="height:28px; padding:2px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; min-width:180px; max-width:260px; background:#fff;"></select>
        <button type="button" id="qLayerRibbonManageBtn" title="Quản lý layer đã lưu" style="height:28px; padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px; background:#fff; cursor:pointer; font-size:14px;">⚙️</button>
      </div>
    `;
    editorWrap.insertBefore(layerBar, editorWrap.firstChild);
  }
  layerBar.style.display = '';

  const cardsHost = layerBar.querySelector('#qLayerTemplateCards');
  const timeHost = layerBar.querySelector('#qLayerTimeLimitTool');
  const select = layerBar.querySelector('#qLayerRibbonSelect');
  const manageBtn = layerBar.querySelector('#qLayerRibbonManageBtn');
  const selectedPresetId = String(liveSlide?.questionLayerPresetId || '').trim();
  const selectedTemplate = getChoiceMultipleTemplateByPresetId(selectedPresetId);

  if (cardsHost) {
    cardsHost.style.display = showLayerGroup ? 'flex' : 'none';
    cardsHost.innerHTML = showLayerGroup ? buildChoiceMultipleTemplateCardHtml(selectedTemplate?.template || '') : '';
    cardsHost.querySelectorAll('[data-template]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const templateName = String(btn.getAttribute('data-template') || '').trim();
        if (templateName) applyAnswerLayoutTemplate(templateName);
      });
    });
  }

  if (timeHost) {
    timeHost.style.display = showTimeLimitTool ? 'flex' : 'none';
    timeHost.innerHTML = showTimeLimitTool
      ? _veTimeLimitCompactHtml(liveSlide, {
          selectId: 'veTimeLimitSec',
          label: 'Tự kết thúc',
          title: 'Thời gian tự kết thúc và đếm ngược của câu hỏi',
          wrapStyle: 'display:inline-flex;align-items:center;gap:6px;padding:6px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;font-size:12px;font-weight:800;color:#1e40af;white-space:nowrap;cursor:pointer;',
          selectStyle: 'border:none;background:transparent;font-size:12px;font-weight:900;color:#1e40af;padding:0 2px;min-width:58px;cursor:pointer;appearance:none;-webkit-appearance:none;'
        })
      : '';
  }

  if (select) {
    if (select.parentElement) select.parentElement.style.display = showLayerGroup ? 'flex' : 'none';
    select.innerHTML = buildChoiceMultipleLayerPresetOptions(liveSlide);
    if (!select.__qLayerBound) {
      select.__qLayerBound = true;
      select.addEventListener('change', () => {
        const presetId = String(select.value || '').trim();
        if (presetId) applyQuestionLayerPresetById(presetId);
      });
    }
  }

  if (manageBtn && !manageBtn.__qLayerManageBound) {
    manageBtn.__qLayerManageBound = true;
    manageBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openQuestionLayerToolPopup(manageBtn);
    });
  }
}

function saveCurrentQuestionLayerPreset() {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;

  persistMountedEditorDesignForSlide(currentSlideIndex);
  const design = slide.questionDesign && typeof slide.questionDesign === 'object' ? slide.questionDesign : null;
  if (!design) {
    showToast('Chưa có layer để lưu');
    return;
  }

  const defaultName = `Layer ${String(slide.type || '').toUpperCase()} ${new Date().toLocaleTimeString('vi-VN')}`;
  const name = String(prompt('Tên layer preset:', defaultName) || '').trim();
  if (!name) return;

  const store = loadQuestionLayerPresetStore();
  const item = {
    id: `lp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    type: String(slide.type || '').trim().toLowerCase(),
    design: JSON.parse(JSON.stringify(design)),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  store.unshift(item);
  saveQuestionLayerPresetStore(store);
  showToast('Đã lưu layer preset');
  refreshQuestionLayerToolPopup();
  renderEditor();
}

function applyQuestionLayerPresetById(idRaw) {
  if (currentSlideIndex < 0) return false;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return false;
  const id = String(idRaw || '').trim();
  if (!id) {
    showToast('Hãy chọn preset');
    return false;
  }

  const store = loadQuestionLayerPresetStore();
  const found = store.find((it) => String(it?.id || '') === id);
  if (!found || !found.design) {
    showToast('Không tìm thấy preset');
    return false;
  }

  const prevDesign = (slide.questionDesign && typeof slide.questionDesign === 'object') ? slide.questionDesign : null;
  let prevPromptHtml = '';
  if (prevDesign) {
    const prevPrompt = getQuestionDesignElements(prevDesign).find((el) => String(el?.id || '') === 'qcanvas_prompt');
    prevPromptHtml = String(prevPrompt?.html || prevPrompt?.text || '').trim();
  }

  const stored = normalizeQuestionDesignForStorage(found.design);
  if (!stored) return;
  slide.questionDesign = stored;
  slide.questionLayerPresetId = id;

  // Giữ nguyên dữ liệu hiện có (đáp án/nội dung), chỉ đổi bố cục layer.
  ensureCanvasOnlyQuestionDesign(slide);

  if (prevPromptHtml) {
    const nextDesign = slide.questionDesign && typeof slide.questionDesign === 'object' ? slide.questionDesign : null;
    const nextPrompt = nextDesign ? getQuestionDesignElements(nextDesign).find((el) => String(el?.id || '') === 'qcanvas_prompt') : null;
    if (nextPrompt) nextPrompt.html = prevPromptHtml;
  }

  syncCanvasOnlyQuestionDataFromDesign(slide);
  isDirty = true;
  refreshQuestionLayerToolPopup();
  renderEditor();
  renderPreview();
  renderSlidesList();
  return true;
}

function applySelectedQuestionLayerPreset() {
  const id = getSelectedQuestionLayerPresetId();
  applyQuestionLayerPresetById(id);
}

function applySchoolQuestionLayout(levelRaw) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;

  const level = String(levelRaw || '').trim().toLowerCase();
  if (level === 'thcs') {
    applyAiQuestionLayout('columns');
    slide.questionLayerPresetId = 'builtin_thcs_htk';
    showToast('Đã áp layer THCS HTK');
    return;
  }

  applyAiQuestionLayout('balanced');
  slide.questionLayerPresetId = 'builtin_th';
  showToast('Đã áp layer TH');
}

function updateSelectedQuestionLayerPreset() {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;

  const id = getSelectedQuestionLayerPresetId();
  if (!id) {
    showToast('Hãy chọn preset');
    return;
  }

  persistMountedEditorDesignForSlide(currentSlideIndex);
  const design = slide.questionDesign && typeof slide.questionDesign === 'object' ? slide.questionDesign : null;
  if (!design) {
    showToast('Chưa có layer để cập nhật');
    return;
  }

  const store = loadQuestionLayerPresetStore();
  const idx = store.findIndex((it) => String(it?.id || '') === id);
  if (idx < 0) {
    showToast('Không tìm thấy preset');
    return;
  }

  const oldName = String(store[idx]?.name || 'Layer');
  const nextName = String(prompt('Sửa tên layer:', oldName) || '').trim() || oldName;
  store[idx] = {
    ...store[idx],
    name: nextName,
    type: String(slide.type || '').trim().toLowerCase(),
    design: JSON.parse(JSON.stringify(design)),
    updatedAt: Date.now()
  };
  saveQuestionLayerPresetStore(store);
  slide.questionLayerPresetId = id;
  showToast('Đã sửa layer preset');
  refreshQuestionLayerToolPopup();
  renderEditor();
}

function deleteSelectedQuestionLayerPreset() {
  const id = getSelectedQuestionLayerPresetId();
  if (!id) {
    showToast('Hãy chọn preset');
    return;
  }
  const store = loadQuestionLayerPresetStore();
  const next = store.filter((it) => String(it?.id || '') !== id);
  if (next.length === store.length) return;
  saveQuestionLayerPresetStore(next);
  showToast('Đã xóa preset');
  refreshQuestionLayerToolPopup();
  renderEditor();
}

function applyAiQuestionLayout(variant) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;

  ensureCanvasOnlyQuestionDesign(slide);
  const design = slide.questionDesign && typeof slide.questionDesign === 'object' ? slide.questionDesign : null;
  if (!design) return;

  const elements = getQuestionDesignElements(design);
  const stageW = Number(design?.stage?.width) || 1920;
  const stageH = Number(design?.stage?.height) || 1080;
  const v = String(variant || 'balanced');

  const repositionByIdPrefix = (prefix, layoutFn) => {
    elements
      .filter(el => String(el?.id || '').startsWith(prefix))
      .sort((a, b) => {
        const ai = Number((String(a.id).match(/(\d+)$/) || [0, 0])[1]);
        const bi = Number((String(b.id).match(/(\d+)$/) || [0, 0])[1]);
        return ai - bi;
      })
      .forEach((el, i, arr) => layoutFn(el, i, arr.length));
  };

  const setPromptStyle = () => {
    const prompt = elements.find(el => String(el?.id || '') === 'qcanvas_prompt');
    if (!prompt) return;
    prompt.x = 100;
    prompt.y = 60;
    prompt.w = stageW - 200;
    prompt.h = 120;
    prompt.style = { ...(prompt.style || {}), fontSize: 52, bold: true, align: 'left' };
  };

  setPromptStyle();

  if (v === 'columns') {
    repositionByIdPrefix('qcanvas_opt_', (el, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      el.x = col === 0 ? 140 : Math.floor(stageW / 2) + 20;
      el.y = 240 + row * 86;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 96;
    });
    repositionByIdPrefix('qcanvas_sort_step_', (el, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      el.x = col === 0 ? 140 : Math.floor(stageW / 2) + 20;
      el.y = 250 + row * 86;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 66;
    });
    repositionByIdPrefix('qcanvas_sentence_step_', (el, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      el.x = 140 + col * Math.floor((stageW - 280) / 3);
      el.y = 250 + row * 86;
      el.w = Math.floor((stageW - 320) / 3);
      el.h = 66;
    });
    repositionByIdPrefix('qcanvas_pair_left_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_pair_right_', (el, i) => {
      el.x = Math.floor(stageW / 2) + 20;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_ghephinh_left_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_ghephinh_right_', (el, i) => {
      el.x = Math.floor(stageW / 2) + 20;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
  } else if (v === 'compact') {
    repositionByIdPrefix('qcanvas_opt_', (el, i) => {
      el.x = 180;
      el.y = 230 + i * 70;
      el.w = stageW - 360;
      el.h = 96;
      el.style = { ...(el.style || {}), fontSize: 32 };
    });
    repositionByIdPrefix('qcanvas_sort_step_', (el, i) => {
      el.x = 180;
      el.y = 230 + i * 70;
      el.w = stageW - 360;
      el.h = 58;
      el.style = { ...(el.style || {}), fontSize: 32 };
    });
    repositionByIdPrefix('qcanvas_sentence_step_', (el, i) => {
      el.x = 180;
      el.y = 230 + i * 70;
      el.w = stageW - 360;
      el.h = 58;
      el.style = { ...(el.style || {}), fontSize: 32 };
    });
    repositionByIdPrefix('qcanvas_pair_left_', (el, i) => {
      el.x = 180;
      el.y = 230 + i * 66;
      el.w = Math.floor((stageW - 420) / 2);
      el.h = 56;
      el.style = { ...(el.style || {}), fontSize: 30 };
    });
    repositionByIdPrefix('qcanvas_pair_right_', (el, i) => {
      el.x = 220 + Math.floor((stageW - 420) / 2);
      el.y = 230 + i * 66;
      el.w = Math.floor((stageW - 420) / 2);
      el.h = 56;
      el.style = { ...(el.style || {}), fontSize: 30 };
    });
    repositionByIdPrefix('qcanvas_ghephinh_left_', (el, i) => {
      el.x = 180;
      el.y = 230 + i * 66;
      el.w = Math.floor((stageW - 420) / 2);
      el.h = 56;
      el.style = { ...(el.style || {}), fontSize: 28 };
    });
    repositionByIdPrefix('qcanvas_ghephinh_right_', (el, i) => {
      el.x = 220 + Math.floor((stageW - 420) / 2);
      el.y = 230 + i * 66;
      el.w = Math.floor((stageW - 420) / 2);
      el.h = 56;
      el.style = { ...(el.style || {}), fontSize: 30 };
    });
  } else {
    repositionByIdPrefix('qcanvas_opt_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = stageW - 280;
      el.h = 96;
    });
    repositionByIdPrefix('qcanvas_sort_step_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = stageW - 280;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_sentence_step_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = stageW - 280;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_pair_left_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_pair_right_', (el, i) => {
      el.x = Math.floor(stageW / 2) + 20;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_ghephinh_left_', (el, i) => {
      el.x = 140;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
    repositionByIdPrefix('qcanvas_ghephinh_right_', (el, i) => {
      el.x = Math.floor(stageW / 2) + 20;
      el.y = 250 + i * 78;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 60;
    });
  }

  const stored = normalizeQuestionDesignForStorage(design);
  if (!stored) return;
  slide.questionDesign = stored;
  syncCanvasOnlyQuestionDataFromDesign(slide);
  isDirty = true;
  renderEditor();
  renderPreview();
  renderSlidesList();
  showToast('Đã áp bố cục AI');
}

function applyAnswerLayoutTemplate(templateRaw) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;

  const type = String(slide.type || '').trim().toLowerCase();
  if (type !== 'choice' && type !== 'multiple' && type !== 'boolean') {
    showToast('Loại này sẽ có mẫu riêng ở bước sau');
    return;
  }

  ensureCanvasOnlyQuestionDesign(slide);
  const design = slide.questionDesign && typeof slide.questionDesign === 'object' ? slide.questionDesign : null;
  if (!design) return;

  const template = String(templateRaw || '').trim().toLowerCase();
  const elements = getQuestionDesignElements(design);
  const stageW = Number(design?.stage?.width) || 1920;
  const stageH = Number(design?.stage?.height) || 1080;

  const opts = elements
    .filter((el) => /^qcanvas_opt_\d+$/.test(String(el?.id || '')))
    .sort((a, b) => {
      const ai = Number((String(a.id).match(/(\d+)$/) || [0, 0])[1]);
      const bi = Number((String(b.id).match(/(\d+)$/) || [0, 0])[1]);
      return ai - bi;
    });

  if (!opts.length) {
    showToast('Chưa có đáp án để áp mẫu');
    return;
  }

  const prompt = elements.find((el) => String(el?.id || '') === 'qcanvas_prompt');
  if (prompt) {
    prompt.h = 120;
    prompt.z = 5;
  }

  if (template === 'two-columns') {
    if (prompt) {
      prompt.x = 120;
      prompt.y = 70;
      prompt.w = stageW - 240;
    }
    opts.forEach((el, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      el.x = col === 0 ? 140 : Math.floor(stageW / 2) + 20;
      el.y = 240 + row * 112;
      el.w = Math.floor(stageW / 2) - 180;
      el.h = 96;
      el.z = 20 + i;
    });
    slide.questionLayerPresetId = 'builtin_template_two_columns';
    showToast('Đã áp mẫu 2 cột');
  } else if (template === 'left-panel') {
    if (prompt) {
      prompt.x = Math.floor(stageW * 0.54);
      prompt.y = 240;
      prompt.w = Math.max(480, stageW - Math.floor(stageW * 0.54) - 120);
      prompt.h = 520;
    }
    const leftX = 120;
    const leftW = Math.max(480, Math.floor(stageW * 0.46));
    opts.forEach((el, i) => {
      el.x = leftX;
      el.y = 240 + i * 112;
      el.w = leftW;
      el.h = 96;
      el.z = 20 + i;
    });
    slide.questionLayerPresetId = 'builtin_template_left_panel';
    showToast('Đã áp mẫu khung trái');
  } else if (template === 'right-panel') {
    if (prompt) {
      prompt.x = 120;
      prompt.y = 240;
      prompt.w = Math.floor(stageW * 0.46);
      prompt.h = 520;
    }
    const rightX = Math.floor(stageW * 0.56);
    const rightW = Math.max(480, stageW - rightX - 120);
    opts.forEach((el, i) => {
      el.x = rightX;
      el.y = 240 + i * 112;
      el.w = rightW;
      el.h = 96;
      el.z = 20 + i;
    });
    slide.questionLayerPresetId = 'builtin_template_right_panel';
    showToast('Đã áp mẫu khung phải');
  } else if (template === 'top-2x2') {
    const topY = 70;
    const gridStartY = Math.max(620, Math.floor(stageH * 0.60));
    if (prompt) {
      prompt.x = 120;
      prompt.y = topY;
      prompt.w = stageW - 240;
      prompt.h = Math.max(300, gridStartY - topY - 40);
      prompt.style = { ...(prompt.style || {}), align: 'center' };
    }
    const gapX = 36;
    const gapY = 24;
    const colW = Math.floor((stageW - 280 - gapX) / 2);
    opts.forEach((el, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      el.x = 140 + col * (colW + gapX);
      el.y = gridStartY + row * (96 + gapY);
      el.w = colW;
      el.h = 96;
      el.z = 20 + i;
    });
    slide.questionLayerPresetId = 'builtin_template_top_2x2';
    showToast('Đã áp mẫu trên + 2x2');
  } else if (template === 'top-inline-4') {
    const topY = 70;
    const rowY = Math.max(760, Math.floor(stageH * 0.76));
    if (prompt) {
      prompt.x = 120;
      prompt.y = topY;
      prompt.w = stageW - 240;
      prompt.h = Math.max(300, rowY - topY - 50);
      prompt.style = { ...(prompt.style || {}), align: 'center' };
    }
    const gap = 24;
    const count = Math.max(1, opts.length);
    const colW = Math.max(220, Math.floor((stageW - 280 - (count - 1) * gap) / count));
    opts.forEach((el, i) => {
      el.x = 140 + i * (colW + gap);
      el.y = rowY;
      el.w = colW;
      el.h = 96;
      el.z = 20 + i;
    });
    slide.questionLayerPresetId = 'builtin_template_top_inline_4';
    showToast('Đã áp mẫu trên + ngang');
  } else {
    if (prompt) {
      prompt.x = 120;
      prompt.y = 70;
      prompt.w = stageW - 240;
    }
    opts.forEach((el, i) => {
      el.x = 140;
      el.y = 240 + i * 112;
      el.w = stageW - 280;
      el.h = 96;
      el.z = 20 + i;
    });
    slide.questionLayerPresetId = 'builtin_template_stack';
    showToast('Đã áp mẫu dọc');
  }

  const stored = normalizeQuestionDesignForStorage(design);
  if (stored) slide.questionDesign = stored;
  syncCanvasOnlyQuestionDataFromDesign(slide);
  isDirty = true;
  renderEditor();
  renderPreview();
  renderSlidesList();
}

function syncCanvasOnlyQuestionDataFromDesign(slide) {
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return false;
  const design = (slide.questionDesign && typeof slide.questionDesign === 'object') ? slide.questionDesign : null;
  if (!design) return false;

  const elements = getQuestionDesignElements(design);
  if (!Array.isArray(elements) || !elements.length) return false;

  const type = String(slide.type || '').trim().toLowerCase();

  if (type === 'sort') {
    const rows = [];
    elements.forEach((el) => {
      const id = String(el?.id || '');
      const m = id.match(/^qcanvas_sort_step_(\d+)$/);
      if (!m) return;
      const rawHtml = String(el?.html || el?.text || '');
      rows.push({
        idx: Number(m[1]),
        text: extractCanvasFormValueFromHtml(rawHtml, 'sort-value', String(stripHtmlTags(rawHtml) || '').trim())
      });
    });
    rows.sort((a, b) => a.idx - b.idx);
    const steps = rows.map(r => String(r.text || '').trim()).filter(Boolean);
    if (!steps.length) return false;
    slide.answer = steps.join('\n');
    slide.options = undefined;
    return true;
  }

  if (type === 'sapxepcau') {
    const rows = [];
    elements.forEach((el) => {
      const id = String(el?.id || '');
      const m = id.match(/^qcanvas_sentence_step_(\d+)$/);
      if (!m) return;
      const rawHtml = String(el?.html || el?.text || '');
      rows.push({
        idx: Number(m[1]),
        text: extractCanvasFormValueFromHtml(rawHtml, 'sentence-value', String(stripHtmlTags(rawHtml) || '').trim())
      });
    });
    rows.sort((a, b) => a.idx - b.idx);
    const tokens = rows.map(r => String(r.text || '').trim()).filter(Boolean);
    if (!tokens.length) return false;
    slide.answer = tokens.join(' ');
    slide.options = undefined;
    return true;
  }

  if (type === 'ghepnoi') {
    const pairsByIdx = new Map();
    elements.forEach((el) => {
      const id = String(el?.id || '');
      const lm = id.match(/^qcanvas_pair_left_(\d+)$/);
      if (lm) {
        const idx = Number(lm[1]);
        const rawHtml = String(el?.html || el?.text || '');
        pairsByIdx.set(idx, {
          left: extractCanvasFormValueFromHtml(rawHtml, 'ghepnoi-left-value', String(stripHtmlTags(rawHtml) || '').trim()),
          right: extractCanvasFormValueFromHtml(rawHtml, 'ghepnoi-right-value', '')
        });
      }
    });
    const idxs = Array.from(pairsByIdx.keys()).sort((a, b) => a - b);
    if (!idxs.length) return false;
    const pairs = idxs.map((idx) => {
      const p = pairsByIdx.get(idx) || { left: '', right: '' };
      return `${String(p.left || '').trim()}_${String(p.right || '').trim()}`;
    });
    slide.answer = pairs.join('\n');
    return true;
  }

  if (type === 'ghephinh') {
    const pairsByIdx = new Map();
    elements.forEach((el) => {
      const id = String(el?.id || '');
      const lm = id.match(/^qcanvas_ghephinh_left_(\d+)$/);
      if (lm) {
        const idx = Number(lm[1]);
        const rawHtml = String(el?.html || el?.text || '');
        pairsByIdx.set(idx, {
          image: extractCanvasFormValueFromHtml(rawHtml, 'ghephinh-left-value', ''),
          label: extractCanvasFormValueFromHtml(rawHtml, 'ghephinh-right-value', '')
        });
      }
    });
    const idxs = Array.from(pairsByIdx.keys()).sort((a, b) => a - b);
    if (!idxs.length) return false;
    const pairs = idxs.map((idx) => {
      const p = pairsByIdx.get(idx) || { image: '', label: '' };
      return `${String(p.label || '').trim()}_${String(p.image || '').trim()}`;
    });
    slide.answer = pairs.join('\n');
    return true;
  }

  if (type === 'fillblank') {
    // Trích blanks từ prompt element HTML
    var promptEl = elements.find(el => el && el.style && el.style._qRole === 'prompt' && el.style._qType === 'fillblank');
    if (!promptEl) return false;
    var html = String(promptEl.html || '');
    var tmpDiv = document.createElement('div');
    tmpDiv.innerHTML = html;
    var blankSpans = tmpDiv.querySelectorAll('span.fb-blank[data-fb-answer]');
    if (!blankSpans.length) return false;
    var answers = [];
    blankSpans.forEach(function(s) { answers.push(s.getAttribute('data-fb-answer') || ''); });
    slide.answer = answers.join('\n');
    slide.options = undefined;
    return true;
  }

  const optionRows = [];
  elements.forEach((el) => {
    const id = String(el?.id || '');
    const m = id.match(/^qcanvas_opt_(\d+)$/);
    if (!m) return;
    const idx = Number(m[1]);
    const rawHtml = String(el?.html || el?.text || '');
    const div = document.createElement('div');
    div.innerHTML = rawHtml;
    const row = div.querySelector('.qcanvas-form-row[data-option-index]') || div.firstElementChild;
    const valEl = div.querySelector('[data-qcanvas-role="option-value"]');
    const text = extractCanvasFormValueFromHtml(rawHtml, 'option-value', String(stripHtmlTags(rawHtml) || '').trim());
    const rich = String(valEl?.innerHTML || '').trim();
    const correct = String(row?.getAttribute?.('data-correct') || '') === '1';
    optionRows.push({ idx, text, rich, correct });
  });

  if (!optionRows.length) return false;

  optionRows.sort((a, b) => a.idx - b.idx);
  const options = optionRows.map(r => String(r.text || '').trim()).filter(Boolean);
  if (options.length) slide.options = options.join('\n');

  const optionHtml = {};
  optionRows.forEach((r, i) => {
    const txt = String(options[i] || '').trim();
    const rich = String(r?.rich || '').trim();
    if (!rich) return;
    if (rich === escapeHtml(txt)) return;
    optionHtml[i] = rich;
  });
  slide.optionHtml = Object.keys(optionHtml).length ? optionHtml : undefined;

  if (type === 'choice' || type === 'multiple') {
    const picked = optionRows
      .filter(r => !!r.correct)
      .map(r => Number(r.idx))
      .filter(n => Number.isFinite(n))
      .sort((a, b) => a - b);
    if (type === 'choice') {
      if (picked.length) {
        slide.answer = picked[0];
      } else {
        const cur = Number.isFinite(Number(slide.answer)) ? Number(slide.answer) : 0;
        slide.answer = Math.max(0, Math.min(options.length - 1, cur));
      }
      return true;
    }
    if (type === 'multiple') {
      slide.answer = picked;
      return true;
    }
  }

  const keyEl = elements.find(el => String(el?.id || '') === 'qcanvas_answer_key');
  const keyText = extractCanvasFormValueFromHtml(keyEl?.html || keyEl?.text || '', 'answer-value', String(stripHtmlTags(keyEl?.html || keyEl?.text || '') || '').trim());
  const optionCount = Math.max(1, options.length);
  slide.answer = readCanvasAnswerFromKey(slide.type, keyText, optionCount, slide.answer);
  return true;
}

function ensureCanvasOnlyQuestionDesign(slide) {
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;
  const design = buildQuestionEditorDesignForSlide(slide);
  if (!design) return;

  const elements = getQuestionDesignElements(design);
  if (!Array.isArray(elements)) return;

  let stageW = Number(design?.stage?.width) || 1920;
  let stageH = Number(design?.stage?.height) || 1080;

  if (stageW !== 1920 || stageH !== 1080) {
    const sx = 1920 / Math.max(1, stageW);
    const sy = 1080 / Math.max(1, stageH);
    elements.forEach((el) => {
      if (!el || typeof el !== 'object') return;
      if (Number.isFinite(Number(el.x))) el.x = Number(el.x) * sx;
      if (Number.isFinite(Number(el.y))) el.y = Number(el.y) * sy;
      if (Number.isFinite(Number(el.w))) el.w = Number(el.w) * sx;
      if (Number.isFinite(Number(el.h))) el.h = Number(el.h) * sy;
    });
    design.stage = { width: 1920, height: 1080 };
    stageW = 1920;
    stageH = 1080;
  }

  const upsertTextElement = (id, defaults) => {
    let el = elements.find(e => String(e?.id || '') === id);
    if (!el) {
      el = {
        id,
        type: 'text',
        x: defaults.x,
        y: defaults.y,
        w: defaults.w,
        h: defaults.h,
        z: defaults.z,
        html: defaults.html,
        style: defaults.style
      };
      elements.push(el);
      return el;
    }
    if (!el.type) el.type = 'text';
    if (!el.style || typeof el.style !== 'object') el.style = { ...defaults.style };
    if (!Number.isFinite(Number(el.z))) el.z = defaults.z;
    return el;
  };

  const promptDefaults = {
    x: 120,
    y: 80,
    w: Math.max(600, stageW - 240),
    h: 120,
    z: 5,
    html: '<span>Nội dung câu hỏi</span>',
    style: { fontSize: 48, color: '#1e293b', align: 'left', bold: true }
  };
  const promptEl = upsertTextElement('qcanvas_prompt', promptDefaults);
  const promptText = String(stripHtmlTags(promptEl?.html || promptEl?.text || '') || '').trim();
  if (!promptText) promptEl.html = promptDefaults.html;

  const type = String(slide.type || '').trim().toLowerCase();
  const baseY = 250;
  const rowH = 96;

  if (type === 'sort') {
    const steps = String(slide.answer || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
    const rows = steps.length ? steps : ['Bước 1', 'Bước 2'];

    rows.forEach((step, i) => {
      const id = `qcanvas_sort_step_${i}`;
      const html = buildCanvasSortRowHtml(i, step);
      const el = upsertTextElement(id, {
        x: 140,
        y: baseY + (i * rowH),
        w: Math.max(560, stageW - 280),
        h: 60,
        z: 20 + i,
        html,
        style: { fontSize: 38, color: '#0f172a', align: 'left', bold: false }
      });
      el.html = html;
    });

    for (let i = elements.length - 1; i >= 0; i--) {
      const id = String(elements[i]?.id || '');
      const m = id.match(/^qcanvas_sort_step_(\d+)$/);
      if (!m) continue;
      if (Number(m[1]) >= rows.length) elements.splice(i, 1);
    }

    const ansEl = upsertTextElement('qcanvas_answer_key', {
      x: 140,
      y: baseY + (rows.length * rowH) + 20,
      w: Math.max(560, stageW - 280),
      h: 58,
      z: 60,
      html: buildCanvasAnswerKeyFormHtml('', type),
      style: { fontSize: 30, color: '#475569', align: 'left', bold: false }
    });
    ansEl.html = buildCanvasAnswerKeyFormHtml('', type);

    const stored = normalizeQuestionDesignForStorage(design);
    if (stored) slide.questionDesign = stored;
    return;
  }

  if (type === 'ghephinh') {
    const rows = String(slide.answer || '')
      .split(/\r?\n/)
      .map((line) => {
        const s = String(line || '');
        const idx = s.indexOf('_');
        if (idx === -1) return { text: s.trim(), image: '' };
        return { text: s.slice(0, idx).trim(), image: s.slice(idx + 1).trim() };
      })
      .filter((p) => p.text || p.image);
    const pairs = rows.length ? rows : [{ text: 'Đáp án 1', image: '' }];

    const leftX = 140;
    const rowW = Math.max(560, stageW - 280);

    pairs.forEach((pair, i) => {
      const leftId = `qcanvas_ghephinh_left_${i}`;
      const txt = String(pair.text || '').trim();
      const leftHtml = buildCanvasPairRowHtml(i, String(pair.image || '').trim(), txt || `Đáp án ${i + 1}`, 'ghephinh');

      const leftEl = upsertTextElement(leftId, {
        x: leftX,
        y: baseY + (i * rowH),
        w: rowW,
        h: 60,
        z: 20 + i,
        html: leftHtml,
        style: { fontSize: 28, color: '#0f172a', align: 'left', bold: false }
      });
      leftEl.html = leftHtml;
    });

    for (let i = elements.length - 1; i >= 0; i--) {
      const id = String(elements[i]?.id || '');
      if (/^qcanvas_ghephinh_right_\d+$/.test(id)) {
        elements.splice(i, 1);
        continue;
      }
      const m = id.match(/^qcanvas_ghephinh_left_(\d+)$/);
      if (m && Number(m[1]) >= pairs.length) {
        elements.splice(i, 1);
      }
    }

    const ansEl = upsertTextElement('qcanvas_answer_key', {
      x: 140,
      y: baseY + (pairs.length * rowH) + 20,
      w: Math.max(560, stageW - 280),
      h: 58,
      z: 60,
      html: buildCanvasAnswerKeyFormHtml('', type),
      style: { fontSize: 30, color: '#475569', align: 'left', bold: false }
    });
    ansEl.html = buildCanvasAnswerKeyFormHtml('', type);

    const stored = normalizeQuestionDesignForStorage(design);
    if (stored) slide.questionDesign = stored;
    return;
  }

  if (type === 'sapxepcau') {
    const sentence = String(slide.answer || '').trim();
    const tokens = sentence
      ? sentence.split(/\s+/g).map(s => String(s || '').trim()).filter(Boolean)
      : ['Em', 'yêu', 'trường', 'em'];

    tokens.forEach((token, i) => {
      const id = `qcanvas_sentence_step_${i}`;
      const html = buildCanvasSentenceRowHtml(i, token);
      const el = upsertTextElement(id, {
        x: 140,
        y: baseY + (i * rowH),
        w: Math.max(560, stageW - 280),
        h: 60,
        z: 20 + i,
        html,
        style: { fontSize: 38, color: '#0f172a', align: 'left', bold: false }
      });
      el.html = html;
    });

    for (let i = elements.length - 1; i >= 0; i--) {
      const id = String(elements[i]?.id || '');
      const m = id.match(/^qcanvas_sentence_step_(\d+)$/);
      if (!m) continue;
      if (Number(m[1]) >= tokens.length) elements.splice(i, 1);
    }

    const ansEl = upsertTextElement('qcanvas_answer_key', {
      x: 140,
      y: baseY + (tokens.length * rowH) + 20,
      w: Math.max(560, stageW - 280),
      h: 58,
      z: 60,
      html: buildCanvasAnswerKeyFormHtml('', type),
      style: { fontSize: 30, color: '#475569', align: 'left', bold: false }
    });
    ansEl.html = buildCanvasAnswerKeyFormHtml('', type);

    const stored = normalizeQuestionDesignForStorage(design);
    if (stored) slide.questionDesign = stored;
    return;
  }

  if (type === 'ghepnoi') {
    const rows = String(slide.answer || '')
      .split(/\r?\n/)
      .map((line) => {
        const s = String(line || '');
        const idx = s.indexOf('_');
        if (idx === -1) return { left: s.trim(), right: '' };
        return { left: s.slice(0, idx).trim(), right: s.slice(idx + 1).trim() };
      })
      .filter((p) => p.left || p.right);
    const pairs = rows.length ? rows : [{ left: 'Vế trái 1', right: 'Vế phải 1' }];

    const leftX = 140;
    const rowW = Math.max(560, stageW - 280);

    pairs.forEach((pair, i) => {
      const leftId = `qcanvas_pair_left_${i}`;
      const leftHtml = buildCanvasPairRowHtml(i, String(pair.left || '').trim() || `Trái ${i + 1}`, String(pair.right || '').trim() || `Phải ${i + 1}`, 'ghepnoi');

      const leftEl = upsertTextElement(leftId, {
        x: leftX,
        y: baseY + (i * rowH),
        w: rowW,
        h: 60,
        z: 20 + i,
        html: leftHtml,
        style: { fontSize: 34, color: '#0f172a', align: 'left', bold: false }
      });
      leftEl.html = leftHtml;
    });

    for (let i = elements.length - 1; i >= 0; i--) {
      const id = String(elements[i]?.id || '');
      if (/^qcanvas_pair_right_\d+$/.test(id)) {
        elements.splice(i, 1);
        continue;
      }
      const m = id.match(/^qcanvas_pair_left_(\d+)$/);
      if (m && Number(m[1]) >= pairs.length) {
        elements.splice(i, 1);
      }
    }

    const ansEl = upsertTextElement('qcanvas_answer_key', {
      x: 140,
      y: baseY + (pairs.length * rowH) + 20,
      w: Math.max(560, stageW - 280),
      h: 58,
      z: 60,
      html: buildCanvasAnswerKeyFormHtml('', type),
      style: { fontSize: 30, color: '#475569', align: 'left', bold: false }
    });
    ansEl.html = buildCanvasAnswerKeyFormHtml('', type);

    const stored = normalizeQuestionDesignForStorage(design);
    if (stored) slide.questionDesign = stored;
    return;
  }

  const options = parseCanvasOptionLines(slide);
  const optionHtmlMap = normalizeCanvasOptionHtmlMap(slide.optionHtml, options.length);

  options.forEach((opt, i) => {
    const id = `qcanvas_opt_${i}`;
    const optionText = String(opt || '').trim() || `Đáp án ${getCanvasOptionLabel(i)}`;
    const html = buildCanvasOptionFormHtml(
      type,
      i,
      optionText,
      isCanvasOptionCorrect(type, i, slide.answer),
      optionHtmlMap[i] || ''
    );
    const el = upsertTextElement(id, {
      x: 140,
      y: baseY + (i * rowH),
      w: Math.max(560, stageW - 280),
      h: 88,
      z: 20 + i,
      html,
      style: { fontSize: 46, color: '#0f172a', align: 'left', bold: true }
    });
    el.html = html;
  });

  for (let i = elements.length - 1; i >= 0; i--) {
    const id = String(elements[i]?.id || '');
    const m = id.match(/^qcanvas_opt_(\d+)$/);
    if (!m) continue;
    if (Number(m[1]) >= options.length) elements.splice(i, 1);
  }

  const answerText = formatCanvasAnswerKey(slide, options.length);
  if (type === 'choice' || type === 'multiple' || type === 'boolean') {
    for (let i = elements.length - 1; i >= 0; i--) {
      if (String(elements[i]?.id || '') === 'qcanvas_answer_key') {
        elements.splice(i, 1);
      }
    }
  } else {
    const ansEl = upsertTextElement('qcanvas_answer_key', {
      x: 140,
      y: baseY + (options.length * rowH) + 20,
      w: Math.max(560, stageW - 280),
      h: 58,
      z: 60,
      html: buildCanvasAnswerKeyFormHtml(answerText, type),
      style: { fontSize: 30, color: '#475569', align: 'left', bold: false }
    });
    ansEl.html = buildCanvasAnswerKeyFormHtml(answerText, type);
  }

  const stored = normalizeQuestionDesignForStorage(design);
  if (stored) slide.questionDesign = stored;
}

function addCanvasOptionRow() {
  addCanvasOptionRowAt(-1);
}

function addCanvasOptionRowAt(insertIndex) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;
  const type = String(slide.type || '').trim().toLowerCase();
  if (type !== 'choice' && type !== 'multiple' && type !== 'boolean' && type !== 'sort' && type !== 'sapxepcau' && type !== 'ghepnoi' && type !== 'ghephinh') return;

  if (type === 'boolean') {
    showToast('Câu hỏi Đúng/Sai có sẵn 2 dòng cố định');
    return;
  }

  if (type === 'sort') {
    const rows = String(slide.answer || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
    const at = (Number.isFinite(Number(insertIndex)) && Number(insertIndex) >= 0)
      ? Math.min(rows.length, Math.max(0, Number(insertIndex)))
      : rows.length;
    rows.splice(at, 0, `Bước ${at + 1}`);
    slide.answer = rows.join('\n');
    __qcanvasPendingFocusOptionIndex = at;
    ensureCanvasOnlyQuestionDesign(slide);
    isDirty = true;
    renderEditor();
    renderPreview();
    renderSlidesList();
    return;
  }

  if (type === 'sapxepcau') {
    const rows = String(slide.answer || '').split(/\s+/g).map(s => String(s || '').trim()).filter(Boolean);
    const at = (Number.isFinite(Number(insertIndex)) && Number(insertIndex) >= 0)
      ? Math.min(rows.length, Math.max(0, Number(insertIndex)))
      : rows.length;
    rows.splice(at, 0, `Từ${at + 1}`);
    slide.answer = rows.join(' ');
    __qcanvasPendingFocusOptionIndex = at;
    ensureCanvasOnlyQuestionDesign(slide);
    isDirty = true;
    renderEditor();
    renderPreview();
    renderSlidesList();
    return;
  }

  if (type === 'ghepnoi') {
    const rows = String(slide.answer || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
    const at = (Number.isFinite(Number(insertIndex)) && Number(insertIndex) >= 0)
      ? Math.min(rows.length, Math.max(0, Number(insertIndex)))
      : rows.length;
    rows.splice(at, 0, `Trái ${at + 1}_Phải ${at + 1}`);
    slide.answer = rows.join('\n');
    __qcanvasPendingFocusOptionIndex = at;
    ensureCanvasOnlyQuestionDesign(slide);
    isDirty = true;
    renderEditor();
    renderPreview();
    renderSlidesList();
    return;
  }

  if (type === 'ghephinh') {
    const rows = String(slide.answer || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
    const at = (Number.isFinite(Number(insertIndex)) && Number(insertIndex) >= 0)
      ? Math.min(rows.length, Math.max(0, Number(insertIndex)))
      : rows.length;
    rows.splice(at, 0, `Đáp án ${at + 1}_`);
    slide.answer = rows.join('\n');
    __qcanvasPendingFocusOptionIndex = at;
    ensureCanvasOnlyQuestionDesign(slide);
    isDirty = true;
    renderEditor();
    renderPreview();
    renderSlidesList();
    return;
  }

  const options = parseCanvasOptionLines(slide);
  const at = (Number.isFinite(Number(insertIndex)) && Number(insertIndex) >= 0)
    ? Math.min(options.length, Math.max(0, Number(insertIndex)))
    : options.length;
  const nextNo = options.length + 1;
  options.splice(at, 0, `Tùy chọn ${nextNo}`);
  slide.options = options.join('\n');

  const oldHtmlMap = normalizeCanvasOptionHtmlMap(slide.optionHtml, options.length - 1);
  const nextHtmlMap = {};
  Object.keys(oldHtmlMap).forEach((k) => {
    const i = Number(k);
    const j = i >= at ? i + 1 : i;
    nextHtmlMap[j] = oldHtmlMap[k];
  });
  slide.optionHtml = Object.keys(nextHtmlMap).length ? nextHtmlMap : undefined;

  if (type === 'choice') {
    const ans = Number.isFinite(Number(slide.answer)) ? Number(slide.answer) : 0;
    const nextAns = ans >= at ? ans + 1 : ans;
    slide.answer = Math.max(0, Math.min(options.length - 1, nextAns));
  } else if (type === 'multiple') {
    const arr = Array.isArray(slide.answer) ? slide.answer : [];
    slide.answer = arr
      .map(n => Number(n))
      .filter(n => Number.isFinite(n) && n >= 0)
      .map(n => (n >= at ? n + 1 : n))
      .filter(n => n < options.length)
      .sort((a, b) => a - b);
  }

  __qcanvasPendingFocusOptionIndex = at;
  ensureCanvasOnlyQuestionDesign(slide);
  isDirty = true;
  renderEditor();
  renderPreview();
  renderSlidesList();
}

function removeCanvasOptionRow() {
  removeCanvasOptionRowAt(-1);
}

function removeCanvasOptionRowAt(removeIndex) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;
  const type = String(slide.type || '').trim().toLowerCase();
  if (type !== 'choice' && type !== 'multiple' && type !== 'boolean' && type !== 'sort' && type !== 'sapxepcau' && type !== 'ghepnoi' && type !== 'ghephinh') return;

  if (type === 'boolean') {
    showToast('Câu hỏi Đúng/Sai có sẵn 2 dòng cố định');
    return;
  }

  if (type === 'sort' || type === 'ghepnoi' || type === 'ghephinh') {
    const rows = String(slide.answer || '').split(/\r?\n/).map(s => String(s || '').trim()).filter(Boolean);
    if (rows.length <= 1) {
      showToast('Cần tối thiểu 1 dòng');
      return;
    }
    const idx = (Number.isFinite(Number(removeIndex)) && Number(removeIndex) >= 0)
      ? Math.min(rows.length - 1, Math.max(0, Number(removeIndex)))
      : (rows.length - 1);
    rows.splice(idx, 1);
    slide.answer = rows.join('\n');
    __qcanvasPendingFocusOptionIndex = Math.max(0, Math.min(rows.length - 1, idx));
    ensureCanvasOnlyQuestionDesign(slide);
    isDirty = true;
    renderEditor();
    renderPreview();
    renderSlidesList();
    return;
  }

  if (type === 'sapxepcau') {
    const rows = String(slide.answer || '').split(/\s+/g).map(s => String(s || '').trim()).filter(Boolean);
    if (rows.length <= 1) {
      showToast('Cần tối thiểu 1 từ');
      return;
    }
    const idx = (Number.isFinite(Number(removeIndex)) && Number(removeIndex) >= 0)
      ? Math.min(rows.length - 1, Math.max(0, Number(removeIndex)))
      : (rows.length - 1);
    rows.splice(idx, 1);
    slide.answer = rows.join(' ');
    __qcanvasPendingFocusOptionIndex = Math.max(0, Math.min(rows.length - 1, idx));
    ensureCanvasOnlyQuestionDesign(slide);
    isDirty = true;
    renderEditor();
    renderPreview();
    renderSlidesList();
    return;
  }

  const options = parseCanvasOptionLines(slide);
  if (options.length <= 1) {
    showToast('Cần tối thiểu 1 đáp án');
    return;
  }

  const idx = (Number.isFinite(Number(removeIndex)) && Number(removeIndex) >= 0)
    ? Math.min(options.length - 1, Math.max(0, Number(removeIndex)))
    : (options.length - 1);
  options.splice(idx, 1);
  slide.options = options.join('\n');

  const oldHtmlMap = normalizeCanvasOptionHtmlMap(slide.optionHtml, options.length + 1);
  const nextHtmlMap = {};
  Object.keys(oldHtmlMap).forEach((k) => {
    const i = Number(k);
    if (i === idx) return;
    const j = i > idx ? i - 1 : i;
    if (j >= 0 && j < options.length) nextHtmlMap[j] = oldHtmlMap[k];
  });
  slide.optionHtml = Object.keys(nextHtmlMap).length ? nextHtmlMap : undefined;

  if (type === 'choice') {
    const ans = Number.isFinite(Number(slide.answer)) ? Number(slide.answer) : 0;
    let nextAns = ans;
    if (nextAns === idx) nextAns = Math.max(0, idx - 1);
    else if (nextAns > idx) nextAns -= 1;
    slide.answer = Math.max(0, Math.min(options.length - 1, nextAns));
  } else if (type === 'multiple') {
    const arr = Array.isArray(slide.answer) ? slide.answer : [];
    slide.answer = arr
      .map(n => Number(n))
      .filter(n => Number.isFinite(n) && n >= 0)
      .filter(n => n !== idx)
      .map(n => (n > idx ? n - 1 : n))
      .filter(n => n < options.length)
      .sort((a, b) => a - b);
  }

  __qcanvasPendingFocusOptionIndex = Math.max(0, Math.min(options.length - 1, idx));
  ensureCanvasOnlyQuestionDesign(slide);
  isDirty = true;
  renderEditor();
  renderPreview();
  renderSlidesList();
}

function moveCanvasOptionRow(fromIndex, toIndex) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;
  const type = String(slide.type || '').trim().toLowerCase();
  if (type !== 'choice' && type !== 'multiple') return;

  const options = parseCanvasOptionLines(slide);
  const from = Math.max(0, Math.min(options.length - 1, Number(fromIndex)));
  const to = Math.max(0, Math.min(options.length - 1, Number(toIndex)));
  if (from === to) return;

  const [moved] = options.splice(from, 1);
  options.splice(to, 0, moved);
  slide.options = options.join('\n');

  const oldHtmlMap = normalizeCanvasOptionHtmlMap(slide.optionHtml, options.length);
  const arrHtml = Array.from({ length: options.length }, (_, i) => String(oldHtmlMap[i] || ''));
  const [movedHtml] = arrHtml.splice(from, 1);
  arrHtml.splice(to, 0, movedHtml);
  const nextHtmlMap = {};
  arrHtml.forEach((v, i) => { if (String(v || '').trim()) nextHtmlMap[i] = v; });
  slide.optionHtml = Object.keys(nextHtmlMap).length ? nextHtmlMap : undefined;

  const remap = (n) => {
    const idx = Number(n);
    if (!Number.isFinite(idx)) return idx;
    if (idx === from) return to;
    if (from < to && idx > from && idx <= to) return idx - 1;
    if (from > to && idx >= to && idx < from) return idx + 1;
    return idx;
  };

  if (type === 'choice') {
    const ans = Number.isFinite(Number(slide.answer)) ? Number(slide.answer) : 0;
    slide.answer = Math.max(0, Math.min(options.length - 1, remap(ans)));
  } else {
    const arr = Array.isArray(slide.answer) ? slide.answer : [];
    slide.answer = arr
      .map(v => remap(v))
      .filter(v => Number.isFinite(v) && v >= 0 && v < options.length)
      .sort((a, b) => a - b);
  }

  __qcanvasPendingFocusOptionIndex = to;
  ensureCanvasOnlyQuestionDesign(slide);
  isDirty = true;
  renderEditor();
  renderPreview();
  renderSlidesList();
}

function toggleCanvasOptionCorrect(index) {
  if (currentSlideIndex < 0) return;
  const slide = slides[currentSlideIndex];
  if (!slide || !isCanvasOnlyInteractiveType(slide.type)) return;
  const type = String(slide.type || '').trim().toLowerCase();
  if (type !== 'choice' && type !== 'multiple') return;

  const options = parseCanvasOptionLines(slide);
  const idx = Math.max(0, Math.min(options.length - 1, Number(index)));
  if (type === 'choice') {
    slide.answer = idx;
  } else {
    const arr = Array.isArray(slide.answer) ? slide.answer.map(n => Number(n)).filter(Number.isFinite) : [];
    slide.answer = arr.includes(idx)
      ? arr.filter(n => n !== idx).sort((a, b) => a - b)
      : [...arr, idx].sort((a, b) => a - b);
  }

  __qcanvasPendingFocusOptionIndex = idx;
  ensureCanvasOnlyQuestionDesign(slide);
  isDirty = true;
  renderEditor();
  renderPreview();
  renderSlidesList();
}

function persistMountedEditorDesignForSlide(slideIndex) {
  const idx = Number(slideIndex);
  if (!Number.isFinite(idx) || idx < 0 || idx >= slides.length) return;
  if (!slideInforEditorApi || typeof slideInforEditorApi.getDesign !== 'function') return;
  if (Number(slideInforEditorSlideIndex) !== idx) return;

  const slide = slides[idx];
  if (!slide || typeof slide !== 'object') return;
  const mode = String(slideInforEditorMode || '');

  try {
    const nextDesign = slideInforEditorApi.getDesign();
    if (mode === 'slideinfor') {
      slide.design = nextDesign;
      return;
    }
    if (mode === 'question') {
      const stored = normalizeQuestionDesignForStorage(nextDesign);
      if (stored) {
        slide.questionDesign = stored;
        delete slide.text;
        delete slide.url;
      }
    }
  } catch (_) {
    // ignore
  }
}

function toggleSlideInforTopPanel(ev) {
  try {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
    }
  } catch (_) {
    // ignore
  }

  const slide = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
  if (!slide || (slide.type !== 'info' && slide.type !== 'masterinfor')) return;

  slideInforTopCollapsed = !slideInforTopCollapsed;

  const editorContent = document.getElementById('editorContent');
  if (editorContent) editorContent.classList.toggle('sli-top-collapsed', !!slideInforTopCollapsed);

  const btn = document.getElementById('slideInforTopToggleBtn');
  if (btn) {
    btn.textContent = slideInforTopCollapsed ? 'Hiện lại' : 'Thu lên';
    btn.setAttribute('aria-expanded', slideInforTopCollapsed ? 'false' : 'true');
    btn.setAttribute('title', slideInforTopCollapsed ? 'Hiện phần phía trên' : 'Thu gọn phần phía trên');
  }

  // Nudge SlideInfor editor to remeasure/fit after layout changes.
  try {
    scheduleSlideInforUiUpdate();
  } catch (_) {
    // ignore
  }
  try {
    window.dispatchEvent(new Event('resize'));
  } catch (_) {
    // ignore
  }
}

function scheduleSlideInforUiUpdate() {
  // Drag/resize can fire many change events; keep model updated but debounce heavy rerenders.
  if (slideInforUiUpdateTimer) clearTimeout(slideInforUiUpdateTimer);
  const slide = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
  slideInforUiUpdateLastSlideId = slide?.id ? String(slide.id) : '';
  slideInforUiUpdateTimer = setTimeout(() => {
    slideInforUiUpdateTimer = null;
    // Only rerender if still on the same slide.
    const cur = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
    const curId = cur?.id ? String(cur.id) : '';
    if (slideInforUiUpdateLastSlideId && curId && slideInforUiUpdateLastSlideId !== curId) return;
    renderSlidesList();
    renderPreview();
  }, 120);
}

// ===== PREVIEW POPUP (dock + detach) =====
let previewDockWasCollapsedBeforeDetach = false;
let previewFloatEl = null;
let previewDockPlaceholderEl = null;

// ===== PREVIEW AUTO-VISIBILITY (SlideInfor selection) =====
let slideInforPreviewAutoObserver = null;

function setPreviewSectionHidden(hidden) {
  const panel = document.getElementById('previewPanel');
  if (!panel) return;
  panel.classList.toggle('is-preview-hidden', !!hidden);
}

function clearSlideInforPreviewAutoObserver() {
  if (slideInforPreviewAutoObserver) {
    try { slideInforPreviewAutoObserver.disconnect(); } catch (_) {}
  }
  slideInforPreviewAutoObserver = null;
}

function dockSlideInforPropsIntoPreviewPanel(slideInforHostEl) {
  const propsDock = document.getElementById('previewPropertiesContent');
  if (!propsDock) return null;

  if (!slideInforHostEl) {
    propsDock.innerHTML = '';
    return null;
  }

  const propsEl = slideInforHostEl.querySelector('#sliProps');
  if (!propsEl) {
    propsDock.innerHTML = '';
    return null;
  }

  // Move the SlideInfor props UI into the right dock.
  while (propsDock.firstChild) propsDock.removeChild(propsDock.firstChild);
  propsDock.appendChild(propsEl);
  try { slideInforHostEl.classList.add('sli-external-props'); } catch (_) {}
  return propsEl;
}

function bindSlideInforAutoPreviewVisibility(propsEl) {
  clearSlideInforPreviewAutoObserver();
  if (!propsEl) return;

  const apply = () => {
    const panel = document.getElementById('previewPanel');
    if (!panel) return;
    if (panel.classList.contains('is-detached')) return; // locked/detached: never auto-hide

    const hasSel = propsEl.classList.contains('is-open') && String(propsEl.innerHTML || '').trim().length > 0;
    setPreviewSectionHidden(!hasSel);
    // Do not auto-expand. User opens via "<<".
  };

  // Initial state
  apply();

  slideInforPreviewAutoObserver = new MutationObserver(() => {
    apply();
  });
  try {
    slideInforPreviewAutoObserver.observe(propsEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
  } catch (_) {
    // ignore
  }
}

// ===== PREVIEW WIDGETS (detach individual sections) =====
let previewWidgetFloatSeq = 0;
const previewWidgetFloats = new Map(); // widgetId -> { win, placeholder, widgetEl }
let previewWidgetDetachBound = false;

function wirePreviewWidgetDetachButtons(rootEl) {
  const root = rootEl || document;
  const btns = root.querySelectorAll ? root.querySelectorAll('.preview-widget-detach-btn') : [];
  btns.forEach((btn) => {
    if (btn.dataset && btn.dataset.boundDetach === '1') return;
    if (btn.dataset) btn.dataset.boundDetach = '1';
    btn.addEventListener('click', (e) => {
      const widget = btn.closest ? btn.closest('.preview-widget') : null;
      if (!widget) return;
      e.preventDefault();
      e.stopPropagation();
      // Prevent any other click handlers on same phase
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      detachPreviewWidget(widget);
    }, true);
  });
}

function ensurePreviewWidgetId(el) {
  if (!el) return '';
  if (el.id) return el.id;
  previewWidgetFloatSeq += 1;
  el.id = `previewWidget_${Date.now()}_${previewWidgetFloatSeq}`;
  return el.id;
}

function attachPreviewWidgetBack(widgetId) {
  const rec = previewWidgetFloats.get(widgetId);
  if (!rec) return;
  const { win, placeholder, widgetEl } = rec;

  try {
    if (placeholder && placeholder.parentElement && widgetEl) {
      placeholder.parentElement.insertBefore(widgetEl, placeholder);
      placeholder.parentElement.removeChild(placeholder);
    }
  } catch {}

  try {
    if (win && win.parentElement) win.parentElement.removeChild(win);
  } catch {}

  previewWidgetFloats.delete(widgetId);
}

function closeAllPreviewWidgetFloats() {
  const ids = Array.from(previewWidgetFloats.keys());
  for (const id of ids) {
    attachPreviewWidgetBack(id);
  }
}

function detachPreviewWidget(widgetEl) {
  if (!widgetEl) return;
  const widgetId = ensurePreviewWidgetId(widgetEl);
  if (!widgetId) return;
  if (previewWidgetFloats.has(widgetId)) return;

  // Insert placeholder at original position
  const placeholder = document.createElement('div');
  placeholder.style.display = 'none';
  placeholder.dataset.previewWidgetPlaceholder = widgetId;
  widgetEl.parentElementinsertBefore(placeholder, widgetEl);

  const title = widgetEl.getAttribute('data-title') || 'Mục xem trước';

  // Create floating window
  const win = document.createElement('div');
  win.className = 'preview-float-window preview-widget-float-window';
  win.dataset.previewWidgetId = widgetId;

  const offset = previewWidgetFloats.size * 24;
  win.style.left = `${Math.max(12, Math.min(window.innerWidth - 360, 24 + offset))}px`;
  win.style.top = `${Math.max(12, Math.min(window.innerHeight - 240, 90 + offset))}px`;
  win.style.right = 'auto';
  win.style.zIndex = String(21000 + previewWidgetFloats.size);

  win.innerHTML = `
    <div class="preview-float-header" id="previewWidgetFloatHeader_${escapeHtml(widgetId)}">
      <div class="preview-float-title">${escapeHtml(title)}</div>
      <button type="button" class="preview-float-close" data-preview-widget-close="1" title="Đóng (về lại 📷 Xem Trước)">✕</button>
    </div>
    <div class="preview-float-body" style="flex:1; min-height:0; overflow:auto; background:#f8fafc;"></div>
  `;

  document.body.appendChild(win);
  const body = win.querySelector('.preview-float-body');
  if (body) body.appendChild(widgetEl);

  // Drag behavior
  const header = win.querySelector('.preview-float-header');
  let drag = null;
  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    win.style.left = `${Math.max(0, drag.left + dx)}px`;
    win.style.top = `${Math.max(0, drag.top + dy)}px`;
    win.style.right = 'auto';
  };
  const onUp = () => {
    drag = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
  };
  header?.addEventListener('pointerdown', (e) => {
    const isBtn = !!e.target.closest('button');
    if (isBtn) return;
    const r = win.getBoundingClientRect();
    drag = { sx: e.clientX, sy: e.clientY, left: r.left, top: r.top };
    win.setPointerCapture?.(e.pointerId);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    e.preventDefault();
  });

  // Close behavior
  win.querySelector('[data-preview-widget-close]')?.addEventListener('click', () => {
    attachPreviewWidgetBack(widgetId);
  });

  previewWidgetFloats.set(widgetId, { win, placeholder, widgetEl });
}

function bindPreviewWidgetDetacherOnce() {
  if (previewWidgetDetachBound) return;
  previewWidgetDetachBound = true;

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest && e.target.closest('.preview-widget-detach-btn');
    if (!btn) return;
    const widget = btn.closest('.preview-widget');
    if (!widget) return;
    e.preventDefault();
    e.stopPropagation();
    detachPreviewWidget(widget);
  }, true);
}

function updatePreviewToggleUi() {
  const panel = document.getElementById('previewPanel');
  const btn = document.getElementById('previewToggleBtn');
  const edgeBtn = document.getElementById('previewEdgeToggleBtn');
  if (!panel || !btn) return;
  const collapsed = panel.classList.contains('is-collapsed');

  // Requirement: only show "<<" when hidden.
  // - Edge button: appears only when hidden, always shows "<<" and opens the panel.
  // - Header button: appears only when shown, always shows ">>" and hides the panel.
  if (edgeBtn) {
    edgeBtn.textContent = '<<';
    edgeBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    edgeBtn.style.display = collapsed && !panel.classList.contains('is-detached') ? '' : 'none';
  }

  btn.textContent = '>>';
  btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  btn.style.display = !collapsed && !panel.classList.contains('is-detached') ? '' : 'none';
}

function setPreviewCollapsed(nextCollapsed) {
  const panel = document.getElementById('previewPanel');
  if (!panel) return;
  panel.classList.toggle('is-collapsed', !!nextCollapsed);
  updatePreviewToggleUi();
}

function detachPreviewToFloating() {
  const panel = document.getElementById('previewPanel');
  if (!panel) return;
  if (previewFloatEl) return;

  previewDockWasCollapsedBeforeDetach = !!panel.classList.contains('is-collapsed');

  // Remember original position in DOM
  const placeholder = document.createElement('div');
  placeholder.id = 'previewDockPlaceholder';
  placeholder.style.display = 'none';
  previewDockPlaceholderEl = placeholder;
  panel.parentElementinsertBefore(placeholder, panel);

  // While detached, keep it expanded for usability (but remember prior state)
  panel.classList.remove('is-collapsed');
  updatePreviewToggleUi();

  // Create floating window
  const win = document.createElement('div');
  win.className = 'preview-float-window';
  win.id = 'previewFloatWindow';
  win.style.left = '';
  win.style.top = '';

  win.innerHTML = `
    <div class="preview-float-header" id="previewFloatHeader">
      <div class="preview-float-title">📷 Xem Trước</div>
      <button type="button" class="preview-float-close" id="previewFloatCloseBtn" title="Đóng (về lại vị trí cũ)">✕</button>
    </div>
    <div class="preview-float-body" id="previewFloatBody" style="flex:1; min-height:0; overflow:hidden; background:#f8fafc;"></div>
  `;

  document.body.appendChild(win);
  previewFloatEl = win;

  // Move the whole preview panel into floating body
  const body = win.querySelector('#previewFloatBody');
  if (body) {
    panel.classList.add('is-detached');
    body.appendChild(panel);
  }

  updatePreviewToggleUi();

  // Drag behavior
  const header = win.querySelector('#previewFloatHeader');
  let drag = null;

  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    win.style.left = `${Math.max(0, drag.left + dx)}px`;
    win.style.top = `${Math.max(0, drag.top + dy)}px`;
    win.style.right = 'auto';
  };

  const onUp = () => {
    drag = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
  };

  if (header) {
    header.addEventListener('pointerdown', (e) => {
      const isBtn = !!e.target.closest('button');
      if (isBtn) return;
      const r = win.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, left: r.left, top: r.top };
      win.setPointerCapture?.(e.pointerId);
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      e.preventDefault();
    });
  }

  // Close behavior
  win.querySelector('#previewFloatCloseBtn')?.addEventListener('click', () => {
    attachPreviewBackToDock();
  });
}

function attachPreviewBackToDock() {
  const panel = document.getElementById('previewPanel');
  if (!panel) return;

  // Restore panel back to original DOM position
  const ph = previewDockPlaceholderEl || document.getElementById('previewDockPlaceholder');
  if (ph && ph.parentElement) {
    panel.classList.remove('is-detached');
    ph.parentElement.insertBefore(panel, ph);
    ph.parentElement.removeChild(ph);
  } else {
    // Fallback: just remove detached state
    panel.classList.remove('is-detached');
  }
  previewDockPlaceholderEl = null;

  // Remove floating window
  if (previewFloatEl && previewFloatEl.parentElement) {
    previewFloatEl.parentElement.removeChild(previewFloatEl);
  }
  previewFloatEl = null;

  // Restore dock collapsed state
  setPreviewCollapsed(previewDockWasCollapsedBeforeDetach);

  updatePreviewToggleUi();
}

function initPreviewPopupUi() {
  const panel = document.getElementById('previewPanel');
  const toggleBtn = document.getElementById('previewToggleBtn');
  const edgeBtn = document.getElementById('previewEdgeToggleBtn');
  const lockBtn = document.getElementById('previewLockBtn');
  if (!panel || !toggleBtn || !lockBtn || !edgeBtn) return;

  bindPreviewWidgetDetacherOnce();

  toggleBtn.addEventListener('click', () => {
    // Header toggle hides preview (gives back all space)
    setPreviewCollapsed(true);
  });

  edgeBtn.addEventListener('click', () => {
    setPreviewCollapsed(false);
  });

  lockBtn.addEventListener('click', () => {
    // Lock => detach; close floating window => auto dock back
    if (previewFloatEl) return;
    detachPreviewToFloating();
  });

  // Default: hidden/collapsed. User opens via "<<".
  setPreviewCollapsed(true);

  updatePreviewToggleUi();
}

function initPreviewDockResizeUi() {
  const panel = document.getElementById('previewPanel');
  const resizer = document.getElementById('previewResizer');
  if (!panel || !resizer) return;

  const minW = 280;
  const maxW = 920;

  let drag = null;
  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    // Resizer is on the left edge; dragging right should shrink width.
    const next = Math.max(minW, Math.min(maxW, drag.w - dx));
    panel.style.width = `${next}px`;
  };

  const onUp = () => {
    if (!drag) return;
    drag = null;
    panel.classList.remove('is-resizing');
    document.body.style.cursor = '';
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
  };

  resizer.addEventListener('pointerdown', (e) => {
    if (panel.classList.contains('is-collapsed')) return;
    if (panel.classList.contains('is-detached')) return;

    const r = panel.getBoundingClientRect();
    drag = { sx: e.clientX, w: r.width };
    panel.classList.add('is-resizing');
    document.body.style.cursor = 'col-resize';
    resizer.setPointerCapture?.(e.pointerId);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    e.preventDefault();
  });
}

// ===== SLIDES SIDEBAR TOGGLE (left) =====
function updateSlidesSidebarToggleUi() {
  const sidebar = document.getElementById('slidesSidebar');
  const toggleBtn = document.getElementById('slidesToggleBtn');
  const edgeBtn = document.getElementById('slidesEdgeToggleBtn');
  if (!sidebar || !toggleBtn || !edgeBtn) return;

  const collapsed = sidebar.classList.contains('is-collapsed');
  edgeBtn.textContent = '>>';
  edgeBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  edgeBtn.style.display = collapsed ? '' : 'none';

  toggleBtn.textContent = '<<';
  toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  toggleBtn.style.display = collapsed ? 'none' : '';
}

function setSlidesSidebarCollapsed(nextCollapsed) {
  const sidebar = document.getElementById('slidesSidebar');
  if (!sidebar) return;
  sidebar.classList.toggle('is-collapsed', !!nextCollapsed);
  updateSlidesSidebarToggleUi();
}

function initSlidesSidebarToggleUi() {
  const sidebar = document.getElementById('slidesSidebar');
  const toggleBtn = document.getElementById('slidesToggleBtn');
  const edgeBtn = document.getElementById('slidesEdgeToggleBtn');
  if (!sidebar || !toggleBtn || !edgeBtn) return;

  // Default: shown
  sidebar.classList.remove('is-collapsed');

  toggleBtn.addEventListener('click', () => setSlidesSidebarCollapsed(true));
  edgeBtn.addEventListener('click', () => setSlidesSidebarCollapsed(false));

  updateSlidesSidebarToggleUi();
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2000);
}

function showEditorPopup(title, message) {
  const existing = document.getElementById('editorPopupOverlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'editorPopupOverlay';
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'background:rgba(15, 23, 42, 0.55)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'z-index:25000',
    'padding:20px'
  ].join(';');

  const modal = document.createElement('div');
  modal.style.cssText = [
    'background:white',
    'border:1px solid #e5e7eb',
    'border-radius:12px',
    'box-shadow:0 10px 30px rgba(0,0,0,0.2)',
    'width:min(560px, 100%)',
    'padding:16px'
  ].join(';');

  const safeTitle = escapeHtml(title || 'Thông báo');
  const safeMsg = escapeHtml(message || '');

  modal.innerHTML = `
    <div style="display:flex; align-items:flex-start; gap:10px;">
      <div style="font-size:24px; line-height:1;">✅</div>
      <div style="flex:1; min-width:0;">
        <div style="font-weight:900; color:#0f172a; font-size:16px; margin-bottom:6px;">${safeTitle}</div>
        <div style="color:#334155; font-size:14px; line-height:1.6; white-space:pre-wrap;">${safeMsg}</div>
      </div>
    </div>
    <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:14px;">
      <button type="button" id="editorPopupOkBtn" class="btn" style="background:#3b82f6; color:white;">OK</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  modal.querySelector('#editorPopupOkBtn')?.addEventListener('click', close);
}

// ===== RICH TEXT (for long fields) =====
let richToolbarEl = null;
let activeRichEditorEl = null;

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function looksLikeHtml(text) {
  const s = String(text || '');
  return /<\s*\/?\s*(br|p|div|span|b|strong|i|em|u|ul|ol|li|h\d)\b/i.test(s);
}

function plainTextToHtml(text) {
  return escapeHtml(String(text || '')).replace(/\n/g, '<br>');
}

function formatRichForEditor(value) {
  const s = String(value || '');
  return looksLikeHtml(s) ? s : plainTextToHtml(s);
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
}

function insertImageToRichEditor(editorEl, url) {
  if (!editorEl || !url) return;
  editorEl.focus();
  const sel = window.getSelection();
  const range = (sel && sel.rangeCount > 0) ? sel.getRangeAt(0) : null;
  const img = document.createElement('img');
  img.src = url;
  img.style.maxWidth = '100%';
  img.style.maxHeight = '200px';
  img.style.display = 'block';
  img.style.margin = '8px 0';
  img.style.borderRadius = '6px';
  if (range) {
    range.deleteContents();
    range.insertNode(img);
    const r = document.createRange();
    r.setStartAfter(img);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
  } else {
    editorEl.appendChild(img);
  }
}

// ===== QUESTION CANVAS EDITOR =====
function openQuestionCanvasEditor() {
  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  
  // Parse current design
  let design = null;
  try {
    const qdInput = document.getElementById('questionDesignData');
    if (qdInput && qdInput.value) {
      design = JSON.parse(qdInput.value);
    }
  } catch (_) {}
  
  // Fallback: convert text sang design
  if (!design && slide.text) {
    design = {
      stage: { width: 800, height: 450 },
      background: { color: 'transparent' },
      elements: [{
        id: 'txt_1',
        type: 'text',
        x: 20, y: 20,
        w: 760, h: 410,
        z: 1,
        html: slide.text,
        style: { fontSize: 32, color: '#1e293b', align: 'left' }
      }]
    };
  }
  
  if (!design) {
    design = {
      stage: { width: 800, height: 450 },
      background: { color: 'transparent' },
      elements: []
    };
  }
  
  // mở SlideInfor editor với mini stage
  if (window.QuestionCanvas && typeof window.QuestionCanvas.openEditor === 'function') {
    window.QuestionCanvas.openEditor(design, (newDesign) => {
      // lưu design mới
      const qdInput = document.getElementById('questionDesignData');
      if (qdInput) {
        qdInput.value = JSON.stringify(newDesign);
      }
      // Update preview
      updateQuestionCanvasPreview(newDesign);
      // Trigger save
      updateSlideData();
    });
  } else {
    showToast('QuestionCanvas chưa được tải. Vui lòng reload trang.');
  }
}

function clearQuestionCanvas() {
  if (!confirm('Xóa nội dung đồ họa? Text đơn thuần sẽ được giữ lại.')) return;
  
  const qdInput = document.getElementById('questionDesignData');
  if (qdInput) {
    qdInput.value = '';
  }
  
  const preview = document.getElementById('questionCanvasPreview');
  if (preview) {
    preview.innerHTML = '';
    preview.style.display = 'none';
  }
  
  updateSlideData();
}

function updateQuestionCanvasPreview(design) {
  const preview = document.getElementById('questionCanvasPreview');
  if (!preview) return;
  
  if (!design || !design.elements || design.elements.length === 0) {
    preview.innerHTML = '';
    preview.style.display = 'none';
    return;
  }
  
  preview.style.display = 'block';
  
  if (window.QuestionCanvas && typeof window.QuestionCanvas.renderHtml === 'function') {
    preview.innerHTML = window.QuestionCanvas.renderHtml(design);
    requestAnimationFrame(() => {
      if (window.QuestionCanvas.autoScale) {
        window.QuestionCanvas.autoScale(preview);
      }
    });
  }
}

function getTextSnippet(value, maxLen = 70) {
  const text = stripHtmlToText(value);
  if (!text) return '';
  return text.length > maxLen ? text.slice(0, maxLen - 1) + '…' : text;
}

function normalizeRichHtmlFromEditor(html) {
  let s = String(html || '');
  s = s.replace(/\u00A0/g, ' ');

  // Strip zero-width spaces (caret artifacts)
  s = s.replace(/\u200b/g, '');

  // Normalize browser-specific block wrappers created by contenteditable (Enter often creates <div> or <p>).
  // Convert them to <br> so text persists predictably across re-renders.
  try {
    s = s.replace(/<\/(div|p)>\s*<\1\b[^>]*>/gi, '<br>');
    s = s.replace(/<\/?(div|p)\b[^>]*>/gi, '');
  } catch (_) {
    // ignore
  }

  // Remove trivial empty wrapper artifacts
  s = s.replace(/^\s*<br\s*\/?>\s*$/i, '');
  s = s.replace(/^\s*<br\s*\/?>\s*<br\s*\/?>\s*$/i, '');

  // Trim leading/trailing breaks
  s = s.trim();
  s = s.replace(/^(?:<br\s*\/?>\s*)+/i, '');
  s = s.replace(/(?:\s*<br\s*\/?>)+$/i, '');
  return s.trim();
}

function getFieldValue(id) {
  const el = document.getElementById(id);
  if (!el) return '';
  if (el.isContentEditable) return normalizeRichHtmlFromEditor(el.innerHTML);
  return el.value || '';
}

function renderRichDisplay(value) {
  const s = String(value || '');
  return looksLikeHtml(s) ? s : plainTextToHtml(s);
}

function showRichToolbarFor(editorEl) {
  if (!richToolbarEl || !editorEl) return;
  activeRichEditorEl = editorEl;
  if (editorEl.parentNode) {
    editorEl.parentNode.insertBefore(richToolbarEl, editorEl);
  }
  richToolbarEl.style.display = 'flex';
  richToolbarEl.setAttribute('aria-hidden', 'false');

  // Always show full text-format tools inline (no separate popup)
  if (window.TextFormatModule && typeof TextFormatModule.open === 'function') {
    TextFormatModule.open({ targetEl: activeRichEditorEl, containerEl: richToolbarEl, inline: true, onChange: updateSlideData });
  }
}

function hideRichToolbar() {
  if (!richToolbarEl) return;
  richToolbarEl.style.display = 'none';
  richToolbarEl.setAttribute('aria-hidden', 'true');
  activeRichEditorEl = null;

  if (window.TextFormatModule && typeof TextFormatModule.close === 'function') {
    TextFormatModule.close();
  }
}

function applyRichCommand(cmd, anchorBtnEl) {
  if (!activeRichEditorEl) return;
  activeRichEditorEl.focus();
  if (cmd === 'insertMath') {
    if (window.MathFormulaModule && typeof MathFormulaModule.open === 'function') {
      MathFormulaModule.open({ targetEl: activeRichEditorEl });
    } else {
      alert('Chưa tải module công thức');
    }
    return;
  }
  if (cmd === 'insertImage') {
    // Chèn ảnh vào vùng nội dung câu hỏi
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        // Thử upload lên server
        const formData = new FormData();
        const lessonPath = window.currentLessonPath || 'data/dataweb';
        formData.append('path', lessonPath);
        formData.append('oldUrl', '');
        formData.append('file', file, file.name);
        const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: formData });
        if (resp.ok) {
          const data = await resp.json();
          const url = data.url || data.path;
          if (url) {
            insertImageToRichEditor(activeRichEditorEl, url);
            updateSlideData();
            return;
          }
        }
        // Fallback: dùng data URL
        const reader = new FileReader();
        reader.onload = () => {
          insertImageToRichEditor(activeRichEditorEl, reader.result);
          updateSlideData();
        };
        reader.readAsDataURL(file);
      } catch (err) {
        console.error(err);
        alert('Không thể tải ảnh');
      }
    };
    input.click();
    return;
  }
  if (cmd === 'insertGeometry') {
    // mở Paint tool và chèn kết quả
    if (window.GeometryEditorModule && typeof GeometryEditorModule.open === 'function') {
      GeometryEditorModule.open((dataUrl) => {
        if (dataUrl && activeRichEditorEl) {
          insertImageToRichEditor(activeRichEditorEl, dataUrl);
          updateSlideData();
        }
      });
    } else {
      alert('Chưa tải module vẽ hình học');
    }
    return;
  }
  if (cmd === 'createLink') {
    const rawUrl = prompt('Nhập link (https://...)');
    if (!rawUrl) return;
    const url = (/^httpsẽ:\/\//i.test(String(rawUrl).trim())) ? String(rawUrl).trim() : `https://${String(rawUrl).trim()}`;

    const sel = window.getSelection ? window.getSelection() : null;
    const range = (sel && sel.rangeCount > 0) ? sel.getRangeAt(0) : null;
    const selectedText = String(sel?.toString?.() || '').trim();
    if (!range) return;

    const looksLikeUrlText = (s) => {
      const t = String(s || '').trim();
      if (!t) return false;
      return /^(httpsẽ:\/\/|www\.)/i.test(t) || /\.[a-z]{2,}(\/|\b)/i.test(t);
    };

    if (range.collapsed || !selectedText || looksLikeUrlText(selectedText)) {
      const label = prompt('Văn bản hiển thị (ngắn)', 'mở link');
      if (label === null) return;
      const displayText = String(label || '').trim() || 'mở link';
      range.deleteContents();
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = displayText;
      range.insertNode(a);

      const r = document.createRange();
      r.setStartAfter(a);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    } else {
      document.execCommand('createLink', false, url);
    }
  } else {
    document.execCommand(cmd, false, null);
  }
  updateSlideData();
}

// ===== QUESTION TYPES =====
const _veTimeLimitTypes = new Set(['choice','multiple','boolean','fill','fillkeotha','fillblank','sort','sapxepcau','ghepnoi','ghephinh','quantam','binhchonsao','essay','upload','peergrade','rubric']);
function _veIsTimeLimitType(t) { return _veTimeLimitTypes.has(String(t || '').toLowerCase()); }
// Kiểm tra slide info có câu hỏi canvas nhúng (_qRole: 'prompt')
function _veHasCanvasQuestion(slide) {
  if (!slide || !slide.design) return false;
  const pages = Array.isArray(slide.design.pages) ? slide.design.pages : [];
  return pages.some(p => Array.isArray(p.elements) && p.elements.some(e => e.style && e.style._qRole === 'prompt'));
}
function _veShouldShowTimeLimit(slide) {
  if (!slide) return false;
  if (_veIsTimeLimitType(slide.type)) return true;
  if ((slide.type === 'info' || slide.type === 'masterinfor') && _veHasCanvasQuestion(slide)) return true;
  return false;
}

function _veBuildTimeLimitOptionsHtml(sec) {
  return `
      <option value=""${!sec ? ' selected' : ''}>∞</option>
      <option value="5"${sec===5 ? ' selected' : ''}>0:05</option>
      <option value="10"${sec===10 ? ' selected' : ''}>0:10</option>
      <option value="15"${sec===15 ? ' selected' : ''}>0:15</option>
      <option value="20"${sec===20 ? ' selected' : ''}>0:20</option>
      <option value="30"${sec===30 ? ' selected' : ''}>0:30</option>
      <option value="50"${sec===50 ? ' selected' : ''}>0:50</option>
      <option value="60"${sec===60 ? ' selected' : ''}>1:00</option>`;
}

function _veTimeLimitCompactHtml(slide, opts = {}) {
  const sec = Number(slide?.timeLimitSec) || 0;
  const selectId = String(opts.selectId || 'veTimeLimitSec');
  const labelText = String(opts.label || 'Thời gian');
  const titleText = String(opts.title || 'Thời gian tự kết thúc câu hỏi');
  const wrapStyle = String(opts.wrapStyle || 'display:inline-flex;align-items:center;gap:4px;padding:2px 6px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:12px;font-weight:700;color:#1e40af;white-space:nowrap;cursor:pointer;');
  const selectStyle = String(opts.selectStyle || 'border:none;background:transparent;font-size:12px;font-weight:800;color:#1e40af;padding:0 2px;min-width:50px;cursor:pointer;appearance:none;-webkit-appearance:none;');
  return `<div style="${wrapStyle}" title="${escapeHtml(titleText)}">
    <span style="font-size:14px;">⏱</span>
    <span>${escapeHtml(labelText)}</span>
    <select class="form-select" id="${escapeHtml(selectId)}" onchange="updateSlideData()" style="${selectStyle}">
      ${_veBuildTimeLimitOptionsHtml(sec)}
    </select>
    <span style="font-size:10px;color:#60a5fa;">▾</span>
  </div>`;
}

const questionTypes = [
  { value: 'choice', label: 'Trắc nghiệm' },
  { value: 'multiple', label: 'Nhiều đáp án' },
  { value: 'boolean', label: 'Đúng/Sai' },
  { value: 'fill', label: 'Điền từ' },
  { value: 'fillkeotha', label: 'Điền từ (kéo thả)' },
  { value: 'sort', label: 'Sắp xếp' },
  { value: 'sapxepcau', label: 'Sắp xếp câu' },
  { value: 'ghepnoi', label: 'Ghép nối' },
  { value: 'quantam', label: 'Wordcloud' },
  { value: 'binhchonsao', label: 'Bình chọn sao' },
  { value: 'essay', label: 'Tự luận' },
  { value: 'upload', label: 'Nộp file' },
  { value: 'peergrade', label: 'Chấm điểm (Peer)' },
  { value: 'rubric', label: 'Chấm điểm (Tiêu chí)' },
  { value: 'mindmap', label: 'Bản đồ tư duy' },
  { value: 'info', label: 'Slide trình chiếu' },
  { value: 'masterinfor', label: 'Slide master infor' },
  { value: 'mastermedia', label: 'Master Media' },
  { value: 'master', label: 'Master trò chơi' }
];

const questionTypePlaceholders = {
  'choice': 'Trắc nghiệm: Chọn 1 đáp án đúng nhất',
  'multiple': 'Nhiều đáp án: Chọn tất cả các đáp án đúng',
  'boolean': 'Đúng/Sai: Xác định phát biểu đúng hay sai',
  'fill': 'Điền từ: Điền từ còn thiếu vào chỗ trống',
  'fillkeotha': 'Kéo thả: Kéo từ vào chỗ trống phù hợp',
  'sort': 'Sắp xếp: Kéo để sắp xếp theo thứ tự đúng',
  'sapxepcau': 'Sắp xếp câu: Kéo để sắp xếp các từ thành câu hoàn chỉnh',
  'ghepnoi': 'Ghép nối: Kéo thả để ghép các cặp tương ứng',
  'quantam': 'Quan tâm: Nhập từ khóa bạn quan tâm',
  'binhchonsao': 'Bình chọn: Chọn số sao để đánh giá',
  'essay': 'Tự luận: Viết câu trả lời của bạn',
  'upload': 'Nộp file: Tải lên bài làm của bạn',
  'mindmap': 'Bản đồ tư duy: Xây dựng sơ đồ tư duy',
  'master': 'Trò chơi: Nhóm các câu hỏi thành trò chơi',
  'mastermedia': 'Media: Video/nhạc kèm câu hỏi theo mốc thời gian'
};

function getQuestionTypePlaceholder(type) {
  return questionTypePlaceholders[type] || 'Nhập tiêu đề câu hỏi...';
}

function getQuestionTypesForSelect(currentType) {
  // Dropdown chỉ hiện các loại slide chính. Câu hỏi thêm qua popup "Chèn câu hỏi".
  const allowed = new Set(['info', 'mastermedia', 'master']);
  const cur = String(currentType || '');
  return questionTypes.filter(t => {
    const v = String(t.value || '');
    return allowed.has(v) || (cur && v === cur);
  });
}

function migratePeergradeCriteriaToRubric(slidesArr) {
  const arr = Array.isArray(slidesArr) ? slidesArr : [];
  arr.forEach((s) => {
    if (!s || typeof s !== 'object') return;
    if (String(s.type || '') !== 'peergrade') return;
    const criteria = s.criteria;
    if (Array.isArray(criteria) && criteria.map(x => String(x || '').trim()).filter(Boolean).length > 0) {
      s.type = 'rubric';
    }
  });
}

function normalizeMindmapSlide(slide) {
  if (!slide || typeof slide !== 'object') return { center: '', branches: [] };
  const mm0 = slide.mindmap && typeof slide.mindmap === 'object' ? slide.mindmap : {};
  const center = String(mm0.center || mm0.centerText || '').trim();
  const branches0 = Array.isArray(mm0.branches) ? mm0.branches : [];

  const layoutRaw = String(mm0.layout || '').toLowerCase();
  const layout = (layoutRaw === 'balanced' || layoutRaw === 'right' || layoutRaw === 'line') ? layoutRaw : undefined;
  const edgeBend = (mm0.edgeBend && typeof mm0.edgeBend === 'object') ? mm0.edgeBend : undefined;

  const normalizeBox = (box0) => {
    const b = box0 && typeof box0 === 'object' ? box0 : null;
    if (!b) return undefined;
    const w = Number(b.w);
    const h = Number(b.h);
    const out = {};
    if (Number.isFinite(w)) out.w = Math.max(60, Math.min(1200, Math.round(w)));
    if (Number.isFinite(h)) out.h = Math.max(24, Math.min(800, Math.round(h)));
    return Object.keys(out).length ? out : undefined;
  };

  const normalizeNode = (node) => {
    if (typeof node === 'string') {
      const t = String(node || '').trim();
      return { text: t, children: [] };
    }
    const n0 = node && typeof node === 'object' ? node : {};
    const text = String(n0.text || '').trim();
    const children0 = Array.isArray(n0.children) ? n0.children : [];
    const children = children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length));
    const manualDy = Number.isFinite(n0.manualDy) ? Number(n0.manualDy) : undefined;
    const box = normalizeBox(n0.box);
    const out = { text, children };
    if (manualDy != null) out.manualDy = manualDy;
    if (box) out.box = box;
    return out;
  };

  const branches = branches0
    .map((b) => {
      const side = String(b?.side || 'right').toLowerCase() === 'left' ? 'left' : 'right';
      const text = String(b?.text || '').trim();
      const children0 = Array.isArray(b?.children)
        ? b.children
        : String(b?.childrenText || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
      const children = Array.isArray(children0) ? children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length)) : [];
      const manualDy = Number.isFinite(b?.manualDy) ? Number(b.manualDy) : undefined;
      const box = normalizeBox(b?.box);
      const out = { side, text, children };
      if (manualDy != null) out.manualDy = manualDy;
      if (box) out.box = box;
      return out;
    })
    .filter((b) => b.text || (b.children && b.children.length));

  const rawList = typeof mm0.rawList === 'string' ? mm0.rawList : undefined;
  const out = rawList != null ? { center, branches, rawList } : { center, branches };
  if (layout) out.layout = layout;
  if (edgeBend) out.edgeBend = edgeBend;
  return out;
}

function postMindmapPreviewToIframe() {
  const frame = document.getElementById('mindmapPreviewFrame');
  if (!frame || !frame.contentWindow) return;
  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'mindmap') return;

  const mm = normalizeMindmapSlide(slide);
  try {
    frame.contentWindow.postMessage({
      type: 'mindmap:init',
      mindmap: mm,
      mode: 'student',
      interactive: false,
      step: 999999,
      slideNumber: currentSlideIndex
    }, '*');
  } catch {}
}

// ===== MINDMAP EDITOR (EXTERNAL PAGE) =====
let mindmapEditorListenerBound = false;

function bindMindmapEditorMessagingOnce() {
  if (mindmapEditorListenerBound) return;
  mindmapEditorListenerBound = true;

  window.addEventListener('message', (ev) => {
    const data = ev && ev.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'mindmap:update') {
      const slideIndex = (typeof data.slideIndex === 'number') ? data.slideIndex : currentSlideIndex;
      if (slideIndex == null || slideIndex < 0 || slideIndex >= slides.length) return;
      const slide = slides[slideIndex];
      if (!slide || typeof slide !== 'object') return;

      // Keep schema JSON-friendly: { center: string, branches: [...] }
      slide.mindmap = normalizeMindmapSlide({ mindmap: data.mindmap });

      // Mark dirty and rerender preview/list. Avoid forcing editor rerender to prevent iframe reload loops.
      isDirty = true;
      renderPreview();
      renderSlidesList();
      return;
    }

    if (data.type === 'mindmap:editorPing') {
      // No-op: just acknowledge connectivity.
      try {
        window.postMessage({ type: 'mindmap:editorPong' }, '*');
      } catch {}
      return;
    }

    if (data.type === 'mindmap:editorReady') {
      // Iframe can miss init if it loads slowly; resend init when it announces ready.
      try {
        postMindmapInitToIframe();
      } catch {}
      return;
    }
  });
}

function postMindmapInitToIframe() {
  const frame = document.getElementById('mindmapEditorFrame');
  if (!frame || !frame.contentWindow) return;
  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide) return;

  const mm = normalizeMindmapSlide(slide);
  try {
    frame.contentWindow.postMessage({
      type: 'mindmap:init',
      slideIndex: currentSlideIndex,
      mindmap: mm,
      mode: 'editor',
      step: 999,
      totalSteps: 999
    }, '*');
  } catch {}
}

function renderMindmapEditor(slide) {
  bindMindmapEditorMessagingOnce();
  const mm = normalizeMindmapSlide(slide);
  // Build outline text from mindmap data (rawList hoặc từ branches)
  let outlineText = '';
  if (mm.rawList) {
    outlineText = mm.rawList;
  } else {
    if (mm.center) outlineText += mm.center + '\n';
    if (Array.isArray(mm.branches)) {
      function walkBranch(br, depth) {
        const indent = '\t'.repeat(depth);
        let line = indent + (br.text || '');
        outlineText += line + '\n';
        if (Array.isArray(br.children)) {
          br.children.forEach(c => walkBranch(c, depth + 1));
        }
      }
      mm.branches.forEach(br => walkBranch(br, 1));
    }
  }
  return `
    <div class="form-group">
      <div id="mindmapEditorWrap" style="border:1px solid #e5e7eb; border-radius:12px; overflow:hidden; position:relative; height:calc(100vh - 120px); min-height:660px;">
        <!-- Popup outline panel sát lề trái, bật/ẩn khi click -->
        <div id="mindmapOutlinePanel" style="position:absolute; left:0; top:0; bottom:0; width:260px; max-width:50%; background:#f8fafc; border-right:1px solid #cbd5e1; display:flex; flex-direction:column; z-index:100; box-shadow:2px 0 12px rgba(15,23,42,0.10);">
          <div style="padding:10px 12px; font-weight:900; font-size:13px; border-bottom:1px solid #e5e7eb; background:#eef2f7; display:flex; align-items:center; justify-content:space-between;">
            <span>✅ Danh sách phân cấp</span>
            <button type="button" id="mindmapOutlineClose" style="border:none; background:transparent; font-size:18px; cursor:pointer; color:#64748b;" title="Đóng">×</button>
          </div>
          <textarea id="mindmapOutlineEdit" spellcheck="false" style="flex:1; width:100%; border:none; outline:none; resize:none; padding:10px 12px; font-size:13px; font-family:ui-monospace,monospace; background:transparent; white-space:pre; overflow:auto;" placeholder="Chỉ d&#10;&#9;Nhánh 1&#10;&#9;&#9;Ý 1&#10;&#9;&#9;Ý 2&#10;&#9;Nhánh 2">${escapeHtml(outlineText)}</textarea>
          <div style="padding:6px 12px; font-size:11px; color:#64748b; border-top:1px solid #e5e7eb;">Dòng 1: chữ đề. Thụt Tab = cấp con.</div>
        </div>
        <!-- Nút bật popup outline -->
        <button type="button" id="mindmapOutlineToggle" style="position:absolute; left:8px; top:8px; z-index:99; border:1px solid #cbd5e1; background:#fff; border-radius:8px; padding:6px 10px; font-size:12px; font-weight:800; cursor:pointer; box-shadow:0 2px 8px rgba(15,23,42,0.10);" title="Hiện/ẩn danh sách phân cấp">✅</button>
        <!-- Mindmap preview/editor -->
        <div id="mindmapPreviewArea" style="width:100%; height:100%; position:relative; background:#fff;">
          <iframe
            id="mindmapEditorFrame"
            title="Mindmap Editor"
            src="/modules/mindmap/mindmap-editor.html"
            style="width:100%; height:100%; border:0; display:block;"
          ></iframe>
        </div>
      </div>
    </div>
  `;
}

function renderQuanTamEditor(slide) {
  const placeholder = (slide && slide.placeholder) ? String(slide.placeholder) : 'Ví dụ: Em đang quan tâm điều gì...';
  return `
    <div class="form-group hint-group">
      <label class="form-label">Câu hỏi quan tâm (Wordcloud)</label>
      <div class="input-hint">
        <strong>📝 Cách dùng:</strong> Học sinh nhập 1 vấn đề đang quan tâm và bấm gửi. Giáo viên sẽ thấy tổng hợp vào wordcloud (cụm trùng nhiều sẽ to/đậm hơn).
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Gợi ý trong ô nhập (placeholder)</label>
        <input type="text" class="form-input" id="quantamPlaceholder" value="${escapeHtml(placeholder)}" oninput="updateSlideData()" />
      </div>
    </div>
  `;
}

function renderBinhChonSaoEditor(slide) {
  const maxStars = Number(slide?.maxStars) || 5;
  return `
    <div class="form-group hint-group">
      <label class="form-label">Bình chọn bằng sao</label>
      <div class="input-hint">
        <strong>✅ Cách dùng:</strong> Học sinh chọn mức sao (1-${maxStars}) và gửi. Giáo viên sẽ thấy tỉ lệ theo từng mức sao.
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Số sao tối đa</label>
        <select class="form-select" id="starMax" onchange="updateSlideData()">
          ${[3, 4, 5].map(n => `<option value="${n}" ${Number(maxStars) === n ? 'selected' : ''}>${n} sao</option>`).join('')}
        </select>
      </div>
    </div>
  `;
}

function renderPeergradeEditor_oldCriteriaBased(slide) {
  const criteria = Array.isArray(slide?.criteria)
    ? slide.criteria.map(x => String(x || '').trim()).filter(Boolean)
    : [];
  const hasCriteria = criteria.length > 0;
  const maxScore = hasCriteria ? 10 : (Number(slide?.maxScore) || 10);
  const criteriaText = criteria.join('\n');

  return `
    <div class="form-group hint-group">
      <label class="form-label">Chấm điểm bài làm (Peer)</label>
      <div class="input-hint">
        <strong>📝 Cách dùng:</strong> Chỉ nên đặt slide này ngay sau slide <strong>Nộp File</strong> hoặc <strong>Tự Luận</strong>. Học sinh sẽ chấm bài của bạn bè (không chấm bài của chính mình).
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Danh sách tiêu chí (Mỗi dòng 1 tiêu chí)</label>
        <textarea class="form-textarea" id="peerCriteria" rows="5" placeholder="Ví d:\nNội dung\nTrình bày\nSáng tạo" oninput="updateSlideData()">${escapeHtml(criteriaText)}</textarea>
        <div class="input-hint" style="margin-top:6px;">
          Nếu có tiêu chí, học sinh sẽ chấm bằng <strong>sao 1-5</strong> cho từng tiêu chí (quy đổi <strong>0-10 điểm</strong>). Điểm tổng hợp = <strong>trung bình</strong> các tiêu chí.
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Thang điểm tải da</label>
        <input type="number" class="form-input" id="peerMaxScore" min="1" max="100" value="${escapeHtml(maxScore)}" oninput="updateSlideData()" ${hasCriteria ? 'disabled' : ''} />
        ${hasCriteria ? '<div class="input-hint" style="margin-top:6px;">(Đang dùng tiêu chí: thang điểm cố định 10)</div>' : ''}
      </div>
    </div>
  `;
}

function generateSlideId() {
  return `s_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function ensureSlideIds() {
  slides.forEach((s) => {
    if (!s || typeof s !== 'object') return;
    if (!s.id) s.id = generateSlideId();
  });
}

function getSlideGroupKey(slide) {
  if (!slide || typeof slide !== 'object') return '__top__';
  if (String(slide.type || '') === 'master') return '__top__';
  if (String(slide.type || '') === 'mastermedia') return '__top__';
  return slide.parentMasterId ? String(slide.parentMasterId) : '__top__';
}

function isMasterSlide(slide) {
  return !!slide && typeof slide === 'object' && String(slide.type || '') === 'master';
}

function isAnyMasterLikeSlide(slide) {
  if (!slide || typeof slide !== 'object') return false;
  const t = String(slide.type || '');
  if (t === 'master') return true;
  if (t === 'mastermedia') return true;
  if (t === 'masterinfor') return true;
  return isSlideInforMasterSlide(slide);
}

function getChildIndicesForMasterId(masterId) {
  const mid = String(masterId || '');
  if (!mid) return [];
  const indices = [];
  slides.forEach((s, idx) => {
    if (!s || typeof s !== 'object') return;
    if (String(s.type || '') === 'master') return;
    if (s.parentMasterId && String(s.parentMasterId) === mid) indices.push(idx);
  });
  return indices;
}

function toggleMasterCollapse(masterId, event) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  const mid = String(masterId || '');
  if (!mid) return;
  if (collapsedMasterIds.has(mid)) collapsedMasterIds.delete(mid);
  else collapsedMasterIds.add(mid);
  renderSlidesList();
}

function getMasterSlides() {
  return slides.filter(s => s && typeof s === 'object' && (String(s.type || '') === 'master' || String(s.type || '') === 'mastermedia') && s.id);
}

function isSlideInforMasterSlide(slide) {
  if (!slide || typeof slide !== 'object') return false;
  const t = String(slide.type || '');
  if (t !== 'info' && t !== 'masterinfor') return false;
  const d = slide.design;
  if (!d) return false;
  if (typeof d === 'string') {
    const s = String(d).trim();
    if (!s) return false;
    try {
      const parsed = JSON.parse(s);
      return !!(parsed && typeof parsed === 'object' && parsed.sliMaster && typeof parsed.sliMaster === 'object');
    } catch {
      return false;
    }
  }
  return !!(d && typeof d === 'object' && d.sliMaster && typeof d.sliMaster === 'object');
}

function findSlideIndexById(slideId) {
  const id = String(slideId || '').trim();
  if (!id) return -1;
  for (let i = 0; i < slides.length; i += 1) {
    const s = slides[i];
    if (s && typeof s === 'object' && s.id && String(s.id) === id) return i;
  }
  return -1;
}

function isSlideInforType(slide) {
  const t = slide && typeof slide === 'object' ? String(slide.type || '') : '';
  return t === 'info' || t === 'masterinfor';
}

function rebuildSlideInforMasterChildrenById(parentId, { createIfMissing } = {}) {
  const pid = String(parentId || '').trim();
  if (!pid) return false;
  const pIdx = findSlideIndexById(pid);
  if (pIdx < 0) return false;
  const parent = slides[pIdx];
  if (!isSlideInforType(parent)) return false;

  const m = ensureSlideInforMasterConfig(parent, {
    createIfMissing: createIfMissing !== false,
    ensureFrame: true
  });
  if (!m || typeof m !== 'object') return false;

  const kids = [];
  for (let i = 0; i < slides.length; i += 1) {
    const s = slides[i];
    if (!s || typeof s !== 'object') continue;
    if (String(s.type || '') === 'master') continue;
    if (!s.id) continue;
    if (s.parentMasterId && String(s.parentMasterId) === pid) {
      kids.push(String(s.id));
    }
  }

  const seen = new Set();
  const uniqueKids = kids.filter((id) => {
    const sid = String(id || '').trim();
    if (!sid) return false;
    if (seen.has(sid)) return false;
    seen.add(sid);
    return true;
  });

  m.children = uniqueKids;
  if (m.activeChildId && !m.children.includes(String(m.activeChildId))) {
    m.activeChildId = '';
  }
  if (!m.activeChildId && m.children.length) {
    m.activeChildId = m.children[0];
  }
  return true;
}

function buildSlidesTreeViewItems() {
  const masters = getMasterSlides();
  const masterIdSet = new Set(masters.map(m => String(m.id)));

  // New hierarchy rules:
  // - Only master + masterinfor + mastermedia can contain children (depth 1)
  // - Only upload/essay can contain grading children (depth 2)
  // - info slides do NOT auto-nest based on adjacency

  const masterInforSlides = slides.filter(s => s && typeof s === 'object' && s.id && String(s.type || '') === 'masterinfor');
  const masterInforIdSet = new Set(masterInforSlides.map(m => String(m.id)));

  const clampDepth3 = (d) => Math.max(0, Math.min(2, Number(d) || 0));
  const items = [];

  const allIdSet = new Set(
    slides
      .filter(s => s && typeof s === 'object' && s.id)
      .map(s => String(s.id))
  );

  const childrenByParent = new Map();
  const childIndexSet = new Set();
  slides.forEach((s, idx) => {
    const pid = s.parentMasterId ? String(s.parentMasterId) : '';
    if (pid && allIdSet.has(pid) && String(s.type || '') !== 'master') {
      childIndexSet.add(idx);
      const arr = childrenByParent.get(pid) || [];
      arr.push(idx);
      childrenByParent.set(pid, arr);
    }
  });

  const ensureSlideInforDesignLocal = (slide) => {
    const s = (slide && typeof slide === 'object') ? slide : null;
    if (!s) return null;
    try {
      if (window.SlideInfor && typeof window.SlideInfor.ensureDesign === 'function') {
        return window.SlideInfor.ensureDesign(s.design);
      }
    } catch {}
    const d0 = (s.design && typeof s.design === 'object') ? s.design : null;
    return d0;
  };

  const getSlideInforPageCountLocal = (slide) => {
    const d = ensureSlideInforDesignLocal(slide);
    const pages = Array.isArray(d.pages) ? d.pages : null;
    return (pages && pages.length) ? pages.length : 1;
  };

  const pushInfoPages = (slideIndex, baseDepth) => {
    const slide = slides[slideIndex];
    if (!slide) return;
    const t = String(slide.type || '');
    if (t !== 'info' && t !== 'masterinfor') return;
    const count = getSlideInforPageCountLocal(slide);
    if (count <= 1) return;
    for (let p = 1; p < count; p += 1) {
      items.push({ index: slideIndex, depth: clampDepth3(baseDepth + 1), pageIndex: p });
    }
  };

  const isGradingType = (t) => t === 'peergrade' || t === 'rubric';
  const isUploadOrEssayType = (t) => t === 'upload' || t === 'essay';

  const pushBasicSlideItem = (slideIndex, depth) => {
    const d2 = clampDepth3(depth);
    items.push({ index: slideIndex, depth: d2 });
    pushInfoPages(slideIndex, d2);
  };

  const pushGradingChildrenForUploadEssay = (uploadEssayIndex, baseDepth) => {
    const parent = slides[uploadEssayIndex];
    if (!parent || !parent.id) return;
    const pid = String(parent.id);
    const grandKids = childrenByParent.get(pid) || [];
    grandKids.forEach((gIdx) => {
      const g = slides[gIdx];
      const gt = String(g?.type || '');
      if (!isGradingType(gt)) return;
      pushBasicSlideItem(gIdx, baseDepth + 1);
    });
  };

  slides.forEach((s, idx) => {
    if (!s) return;
    if (childIndexSet.has(idx)) return;

    const t = String(s.type || '');
    const isParent = ((t === 'master' || t === 'mastermedia') && s.id) || (t === 'masterinfor' && s.id);
    if (!isParent) {
      pushBasicSlideItem(idx, 0);
      if (isUploadOrEssayType(t)) {
        pushGradingChildrenForUploadEssay(idx, 0);
      }
      return;
    }

    pushBasicSlideItem(idx, 0);

    if (collapsedMasterIds.has(String(s.id))) {
      return;
    }

    const kids = childrenByParent.get(String(s.id)) || [];
    kids.forEach((kIdx) => {
      pushBasicSlideItem(kIdx, 1);
      const kt = String(slides[kIdx]?.type || '');
      if (isUploadOrEssayType(kt)) {
        pushGradingChildrenForUploadEssay(kIdx, 1);
      }
    });
  });

  return items;
}

// ===== SlideInfor Master: add question child slide =====
// Called from SlideInfor ribbon tools (runs inside visual editor context).
// Child slides are always type:'info' (SlideInfor) with embedded question via canvas design.
window.addSlideInforMasterChildQuestion = function addSlideInforMasterChildQuestion(questionTypeRaw) {
  const qt = String(questionTypeRaw || '').trim();
  if (!qt) return false;
  const forbidden = new Set(['content', 'master', 'masterinfor', 'mindmap', 'peergrade', 'rubric']);
  if (forbidden.has(qt)) return false;
  if (!Number.isFinite(Number(currentSlideIndex)) || currentSlideIndex < 0 || currentSlideIndex >= slides.length) return false;

  const parentIndex = Number(currentSlideIndex);
  const parent = slides[parentIndex];
  if (!parent) return false;
  const pt = String(parent.type || '');
  if (pt === 'info') {
    parent.type = 'masterinfor';
    dispatchVisualEditorSlideChangeEvent({ reason: 'auto-convert-info-to-masterinfor' });
  }
  if (String(parent.type || '') !== 'masterinfor') return false;
  if (parent.parentMasterId) return false;

  if (!parent.id) parent.id = generateSlideId();
  const parentId = String(parent.id);

  try { ensureSlideInforMasterConfig(parent, { createIfMissing: true, ensureFrame: true }); } catch (_) {}
  const d = ensureSlideInforDesign(parent);
  const m = d && typeof d === 'object' ? d.sliMaster : null;
  if (!m || typeof m !== 'object') return false;
  if (!Array.isArray(m.children)) m.children = [];

  const kids = getChildIndicesForMasterId(parentId);
  const last = kids.length ? Math.max(...kids) : parentIndex;
  const insertAt = Math.min(slides.length, last + 1);

  const childId = generateSlideId();
  const childSlide = {
    id: childId,
    type: 'info',
    text: '',
    parentMasterId: parentId,
    _embeddedQType: qt
  };

  slides.splice(insertAt, 0, childSlide);

  m.children = (m.children || []).map(x => String(x || '')).filter(Boolean);
  m.children = m.children.filter(x => x !== childId);
  m.children.push(childId);
  if (!m.activeChildId) m.activeChildId = childId;

  // Khởi tạo child dạng info, sau đó sẽ tự chèn question bundle qua SlideInfor editor
  try {
    const childIndex = insertAt;
    selectSlide(childIndex);
    tryChangeCurrentSlideType('info', { uiRevert: null });
    selectSlide(parentIndex);
  } catch (_) {
    try { selectSlide(parentIndex); } catch (_) {}
  }

  try { renderSlidesList(); } catch (_) {}
  try { renderPreview(); } catch (_) {}
  isDirty = true;
  return true;
};

function isSelectedSlideInforMasterFrame(slide, selectedId) {
  const sid = String(selectedId || '').trim();
  if (!sid) return false;
  const s = (slide && typeof slide === 'object') ? slide : null;
  if (!s) return false;
  if (String(s.type || '') !== 'masterinfor') return false;

  const d = ensureSlideInforDesign(s);
  const m = d && typeof d === 'object' ? d.sliMaster : null;
  const frameElId = (m && typeof m === 'object') ? String(m.frameElId || '') : '';
  if (frameElId && frameElId === sid) return true;

  const pages = Array.isArray(d.pages) ? d.pages : [];
  for (const p of pages) {
    const els = Array.isArray(p?.elements) ? p.elements : [];
    const hit = els.find(e => e && typeof e === 'object' && String(e.id || '') === sid);
    if (hit && hit.sliMasterFrame) return true;
  }
  return false;
}

let __inlineMasterFrameDeleteConfirmEl = null;
let __inlineMasterFrameDeleteConfirmOnConfirm = null;

function ensureInlineMasterFrameDeleteConfirm() {
  if (__inlineMasterFrameDeleteConfirmEl && __inlineMasterFrameDeleteConfirmEl.isConnected) return __inlineMasterFrameDeleteConfirmEl;
  const el = document.createElement('div');
  el.className = 'sap-confirm hidden';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');
  el.style.position = 'fixed';
  el.style.left = '50%';
  el.style.top = '18%';
  el.style.transform = 'translateX(-50%)';
  el.style.zIndex = '999999';
  el.innerHTML = `
    <div class="sap-confirm-title">Xóa khung trình chiếu?</div>
    <div class="sap-confirm-msg" style="font-size:12px; opacity:0.9; margin-top:6px;">
      Nếu xóa khung (shape), các câu hỏi con liên kết với slide này sẽ bị xóa và slide sẽ chuyển về Slide infor.
    </div>
    <div class="sap-confirm-actions" style="gap:8px; margin-top:10px;">
      <button type="button" class="sap-confirm-btn sap-confirm-btn-đanger" data-act="yes">Xóa</button>
      <button type="button" class="sap-confirm-btn" data-act="no">Hủy</button>
    </div>
  `;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const act = String(b.getAttribute('data-act') || '');
    hideInlineMasterFrameDeleteConfirm();
    if (act === 'yes') {
      try { if (typeof __inlineMasterFrameDeleteConfirmOnConfirm === 'function') __inlineMasterFrameDeleteConfirmOnConfirm(); } catch {}
    }
  });
  document.addEventListener('mousedown', (e) => {
    if (!__inlineMasterFrameDeleteConfirmEl || __inlineMasterFrameDeleteConfirmEl.classList.contains('hidden')) return;
    if (__inlineMasterFrameDeleteConfirmEl.contains(e.target)) return;
    hideInlineMasterFrameDeleteConfirm();
  });
  document.body.appendChild(el);
  __inlineMasterFrameDeleteConfirmEl = el;
  return el;
}

function openInlineMasterFrameDeleteConfirm(onConfirm) {
  const el = ensureInlineMasterFrameDeleteConfirm();
  __inlineMasterFrameDeleteConfirmOnConfirm = (typeof onConfirm === 'function') ? onConfirm : null;
  el.classList.remove('hidden');
}

function hideInlineMasterFrameDeleteConfirm() {
  if (!__inlineMasterFrameDeleteConfirmEl) return;
  __inlineMasterFrameDeleteConfirmEl.classList.add('hidden');
  __inlineMasterFrameDeleteConfirmOnConfirm = null;
}

function downgradeMasterInforToInfoAndDeleteLinkedChildren() {
  const idx = Number(currentSlideIndex);
  if (!Number.isFinite(idx) || idx < 0 || idx >= slides.length) return false;
  const parent = slides[idx];
  if (!parent || String(parent.type || '') !== 'masterinfor') return false;
  if (!parent.id) parent.id = generateSlideId();
  const parentId = String(parent.id);

  const d = ensureSlideInforDesign(parent);
  const frameElId = String(d.sliMaster?.frameElId || '');

  // Remove linked child slides (questions) anywhere in the deck.
  for (let i = slides.length - 1; i >= 0; i -= 1) {
    const s = slides[i];
    if (!s || typeof s !== 'object') continue;
    if (String(s.parentMasterId || '') !== parentId) continue;
    slides.splice(i, 1);
  }

  // Downgrade masterinfor -> info and remove master schema + frame markers.
  try { parent.type = 'info'; } catch {}
  try {
    if (d && typeof d === 'object') {
      delete d.sliMaster;
      const pages = Array.isArray(d.pages) ? d.pages : [];
      pages.forEach((p) => {
        if (!p || typeof p !== 'object') return;
        if (!Array.isArray(p.elements)) return;
        p.elements = p.elements.filter((e) => {
          if (!e || typeof e !== 'object') return false;
          const eid = String(e.id || '');
          if (eid && frameElId && eid === frameElId) return false;
          if (e.sliMasterFrame) return false;
          return true;
        });
      });
    }
  } catch {}

  // Restore selection on the parent by id.
  const newIdx = slides.findIndex(s => String(s.id || '') === parentId);
  currentSlideIndex = newIdx >= 0 ? newIdx : Math.max(0, Math.min(currentSlideIndex, slides.length - 1));

  // Sync editor if mounted.
  try { if (slideInforEditorApi && typeof slideInforEditorApi.setDesign === 'function') slideInforEditorApi.setDesign(d); } catch {}

  isDirty = true;
  try { renderSlidesList(); } catch (_) {}
  try { renderEditor(); } catch (_) {}
  try { renderPreview(); } catch (_) {}
  dispatchVisualEditorSlideChangeEvent({ reason: 'downgrade-masterinfor-to-info' });
  return true;
}

function ensureSlideInforDesign(slide) {
  const s = (slide && typeof slide === 'object') ? slide : null;
  if (!s) return null;
  try {
    if (window.SlideInfor && typeof window.SlideInfor.ensureDesign === 'function') {
      s.design = window.SlideInfor.ensureDesign(s.design);
    } else if (!s.design || typeof s.design !== 'object') {
      s.design = { version: 1, stage: { width: 1920, height: 1080 }, safeArea: { top: 60, bottom: 60 }, background: { color: '#f9f5f5' }, pages: [{ id: `page_${Date.now()}`, name: '', elements: [] }], activePage: 0 };
    }
  } catch {
    if (!s.design || typeof s.design !== 'object') {
      s.design = { version: 1, stage: { width: 1920, height: 1080 }, safeArea: { top: 60, bottom: 60 }, background: { color: '#f9f5f5' }, pages: [{ id: `page_${Date.now()}`, name: '', elements: [] }], activePage: 0 };
    }
  }
  if (!Array.isArray(s.design.pages) || !s.design.pages.length) {
    s.design.pages = [{ id: `page_${Date.now()}`, name: '', elements: [] }];
  }
  if (!Number.isFinite(Number(s.design.activePage))) s.design.activePage = 0;
  s.design.activePage = Math.max(0, Math.min(Number(s.design.activePage) || 0, s.design.pages.length - 1));
  return s.design;
}

// SlideInfor Master (sequence) schema lives inside design to ensure persistence without
// touching server-side serializers.
// IMPORTANT: Do NOT auto-enable master mode for every SlideInfor slide.
// The master config (and frame element) should only be created when explicitly enabled
// (e.g., via a toolbar action). If a slide already has `design.sliMaster`, we keep it
// normalized and ensure its editor-only frame exists.
function ensureSlideInforMasterConfig(slide, opts) {
  const s = (slide && typeof slide === 'object') ? slide : null;
  if (!s) return null;
  const t = String(s.type || '');
  if (t !== 'info' && t !== 'masterinfor') return null;
  const d = ensureSlideInforDesign(s);
  if (!d || typeof d !== 'object') return null;

  const createIfMissing = !!(opts && opts.createIfMissing);
  const ensureFrame = (opts && Object.prototype.hasOwnProperty.call(opts, 'ensureFrame')) ? !!opts.ensureFrame : true;

  if (!d.sliMaster || typeof d.sliMaster !== 'object') {
    if (!createIfMissing) return null;
    d.sliMaster = {
      version: 1,
      children: [],
      activeChildId: '',
      frameElId: '',
      frame: { x: 320, y: 190, w: 1280, h: 620 }
    };

    // UX: when a SlideInfor slide is explicitly turned into a master,
    // give it a clear label (shown in the slide list).
    try {
      const curLabel = stripHtmlToText(String(s.text || '')).trim();
      if (!curLabel) s.text = 'master infor';
    } catch (_) {
      if (!s.text) s.text = 'master infor';
    }
  }

  const m = d.sliMaster;
  if (!Array.isArray(m.children)) m.children = [];
  if (typeof m.activeChildId !== 'string') m.activeChildId = String(m.activeChildId || '');
  if (typeof m.frameElId !== 'string') m.frameElId = String(m.frameElId || '');
  if (!m.frame || typeof m.frame !== 'object') m.frame = { x: 320, y: 190, w: 1280, h: 620 };
  if (!Number.isFinite(Number(m.frame.x))) m.frame.x = 320;
  if (!Number.isFinite(Number(m.frame.y))) m.frame.y = 190;
  if (!Number.isFinite(Number(m.frame.w)) || Number(m.frame.w) < 50) m.frame.w = 1280;
  if (!Number.isFinite(Number(m.frame.h)) || Number(m.frame.h) < 50) m.frame.h = 620;

  // Ensure an editor-only frame element exists so user can drag/resize.
  // Presentation uses m.frame, not this element.
  if (!ensureFrame) return m;

  const p0 = (Array.isArray(d.pages) && d.pages[0] && typeof d.pages[0] === 'object') ? d.pages[0] : null;
  if (!p0) return m;
  if (!Array.isArray(p0.elements)) p0.elements = [];

  const findFrameEl = () => {
    const id = String(m.frameElId || '');
    if (id) {
      const hit = p0.elements.find(e => e && typeof e === 'object' && String(e.id || '') === id);
      if (hit) return hit;
    }
    // Fallback: find by marker
    return p0.elements.find(e => e && typeof e === 'object' && e.editorOnly && e.sliMasterFrame);
  };

  let frameEl = findFrameEl();
  if (!frameEl) {
    const elId = uid('el');
    frameEl = {
      id: elId,
      type: 'shape',
      shape: 'rect',
      x: Number(m.frame.x) || 320,
      y: Number(m.frame.y) || 190,
      w: Number(m.frame.w) || 1280,
      h: Number(m.frame.h) || 620,
      rotate: 0,
      z: 9999,
      locked: false,
      editorOnly: true,
      sliMasterFrame: true,
      style: {
        bg: 'transparent',
        borderW: 3,
        borderColor: 'rgba(37, 99, 235, 0.35)'
      }
    };
    p0.elements.push(frameEl);
    m.frameElId = elId;
  } else {
    // Normalize marker
    try { frameEl.editorOnly = true; } catch (_) {}
    try { frameEl.sliMasterFrame = true; } catch (_) {}
    if (!m.frameElId) m.frameElId = String(frameEl.id || '');
    if (!frameEl.style || typeof frameEl.style !== 'object') frameEl.style = {};
    if (frameEl.style.bg == null) frameEl.style.bg = 'transparent';
    if (frameEl.style.borderW == null) frameEl.style.borderW = 3;
    if (frameEl.style.borderColor == null) frameEl.style.borderColor = 'rgba(37, 99, 235, 0.35)';
  }

  // Sync frame coords back to schema (for presenter)
  try {
    m.frame = {
      x: Number(frameEl.x) || 0,
      y: Number(frameEl.y) || 0,
      w: Math.max(50, Number(frameEl.w) || 50),
      h: Math.max(50, Number(frameEl.h) || 50)
    };
  } catch (_) {}

  return m;
}

function setSlideInforActivePage(slideIndex, pageIndex) {
  const si = Number(slideIndex);
  const pi = Number(pageIndex);
  if (!Number.isFinite(si) || si < 0 || si >= slides.length) return false;
  const slide = slides[si];
  const t = slide ? String(slide.type || '') : '';
  if (!slide || (t !== 'info' && t !== 'masterinfor')) return false;
  const d = ensureSlideInforDesign(slide);
  const max = Math.max(0, (Array.isArray(d.pages) ? d.pages.length : 1) - 1);
  const next = Math.max(0, Math.min(Number.isFinite(pi) ? pi : 0, max));
  d.activePage = next;

  // If currently mounted, update without remounting whole editor.
  if (currentSlideIndex === si && slideInforEditorApi && typeof slideInforEditorApi.setDesign === 'function') {
    try { slideInforEditorApi.setDesign(d); } catch (_) {}
  }
  // Update list highlight + preview
  try { scheduleSlideInforUiUpdate(); } catch (_) { renderSlidesList(); renderPreview(); }
  isDirty = true;
  return true;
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

function cloneSlideInforPageWithNewIds(page) {
  const p0 = (page && typeof page === 'object') ? page : {};
  const els0 = Array.isArray(p0.elements) ? p0.elements : [];
  const els = els0.map((e) => {
    const c = deepClone(e);
    c.id = uid('el');
    return c;
  });
  return { id: uid('page'), name: String(p0.name || ''), elements: els };
}

function addSlideInforPageBelow(slideIndex, pageIndex) {
  const si = Number(slideIndex);
  const pi = Number(pageIndex);
  if (!Number.isFinite(si) || si < 0 || si >= slides.length) return false;
  const slide = slides[si];
  if (!slide || String(slide.type || '') !== 'info') return false;
  const d = ensureSlideInforDesign(slide);
  const at = Math.max(0, Math.min(Number.isFinite(pi) ? pi : Number(d.activePage) || 0, (d.pages.length || 1) - 1));
  const nextPage = { id: uid('page'), name: '', elements: [] };
  d.pages.splice(at + 1, 0, nextPage);
  d.activePage = at + 1;
  if (currentSlideIndex !== si) selectSlide(si);
  if (slideInforEditorApi && typeof slideInforEditorApi.setDesign === 'function') {
    try { slideInforEditorApi.setDesign(d); } catch (_) {}
  }
  try { scheduleSlideInforUiUpdate(); } catch (_) { renderSlidesList(); renderPreview(); }
  isDirty = true;
  return true;
}

function duplicateSlideInforPageBelow(slideIndex, pageIndex) {
  const si = Number(slideIndex);
  const pi = Number(pageIndex);
  if (!Number.isFinite(si) || si < 0 || si >= slides.length) return false;
  const slide = slides[si];
  if (!slide || String(slide.type || '') !== 'info') return false;
  const d = ensureSlideInforDesign(slide);
  const at = Math.max(0, Math.min(Number.isFinite(pi) ? pi : Number(d.activePage) || 0, (d.pages.length || 1) - 1));
  const cur = d.pages[at] || { id: uid('page'), name: '', elements: [] };
  const nextPage = cloneSlideInforPageWithNewIds(cur);
  d.pages.splice(at + 1, 0, nextPage);
  d.activePage = at + 1;
  if (currentSlideIndex !== si) selectSlide(si);
  if (slideInforEditorApi && typeof slideInforEditorApi.setDesign === 'function') {
    try { slideInforEditorApi.setDesign(d); } catch (_) {}
  }
  try { scheduleSlideInforUiUpdate(); } catch (_) { renderSlidesList(); renderPreview(); }
  isDirty = true;
  return true;
}

function deleteSlideInforPage(slideIndex, pageIndex) {
  return deleteSlideInforPageEx(slideIndex, pageIndex, null);
}

function deleteSlideInforPageEx(slideIndex, pageIndex, opts) {
  const si = Number(slideIndex);
  const pi = Number(pageIndex);
  if (!Number.isFinite(si) || si < 0 || si >= slides.length) return false;
  const slide = slides[si];
  if (!slide || String(slide.type || '') !== 'info') return false;
  const d = ensureSlideInforDesign(slide);
  if (!Array.isArray(d.pages) || d.pages.length <= 1) return false;
  const at = Math.max(0, Math.min(Number.isFinite(pi) ? pi : Number(d.activePage) || 0, d.pages.length - 1));
  d.pages.splice(at, 1);
  d.activePage = Math.max(0, Math.min(at, d.pages.length - 1));

  const preserveSelection = !!(opts && opts.preserveSelection);
  if (!preserveSelection && currentSlideIndex !== si) selectSlide(si);

  // Only push design to SlideInfor editor when this slide is the active slide.
  if (currentSlideIndex === si && slideInforEditorApi && typeof slideInforEditorApi.setDesign === 'function') {
    try { slideInforEditorApi.setDesign(d); } catch (_) {}
  }

  if (currentSlideIndex === si) {
    try { scheduleSlideInforUiUpdate(); } catch (_) { renderSlidesList(); renderPreview(); }
  } else {
    renderSlidesList();
  }
  isDirty = true;
  return true;
}

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', () => {
  richToolbarEl = document.getElementById('richToolbar');
  if (richToolbarEl) {
    // Prevent toolbar clicks from blurring the editor
    richToolbarEl.addEventListener('mousedown', (e) => e.preventDefault());
    richToolbarEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cmd]');
      if (!btn) return;
      applyRichCommand(btn.dataset.cmd, btn);
    });
  }

  // Keyboard shortcuts:
  // - Delete: if SlideInfor object selected -> delete object immediately; else delete slide immediately
  // - Enter (when standing on slide list): add new slide
  // - Arrow Up/Down (when standing on slide list): navigate slide selection
  document.addEventListener('keydown', (e) => {
    const key = String(e.key || '');
    const isDeleteKey = (key === 'Delete' || key === 'Backspace');
    const isEnter = (key === 'Enter');
    const isArrowUpDown = (key === 'ArrowUp' || key === 'ArrowDown');
    if (!isDeleteKey && !isEnter && !isArrowUpDown) return;

    // Respect handlers that already claimed the event (e.g., SlideInfor editor capture listener)
    if (e.defaultPrevented) return;

    const active = document.activeElement;
    const tag = active?.tagName ? String(active.tagName).toLowerCase() : '';
    const isTypingTarget = !!(active && (tag === 'input' || tag === 'textarea' || tag === 'select' || active.isContentEditable));
    if (isTypingTarget) return;

    // If SlideInfor has a selected object, route Delete to object deletion (no confirm)
    try {
      const sliHasSel = !!(slideInforEditorApi && (
        (typeof slideInforEditorApi.hasSelection === 'function' && slideInforEditorApi.hasSelection())
        || (typeof slideInforEditorApi.getSelectedId === 'function' && slideInforEditorApi.getSelectedId())
      ));
      if (sliHasSel && isDeleteKey && typeof slideInforEditorApi.deleteSelected === 'function') {
        const curSlide = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
        const selId = (typeof slideInforEditorApi.getSelectedId === 'function') ? slideInforEditorApi.getSelectedId() : '';
        if (isSelectedSlideInforMasterFrame(curSlide, selId)) {
          openInlineMasterFrameDeleteConfirm(() => {
            downgradeMasterInforToInfoAndDeleteLinkedChildren();
          });
          e.preventDefault();
          return;
        }
        slideInforEditorApi.deleteSelected();
        e.preventDefault();
        return;
      }
    } catch {}

    if (currentSlideIndex < 0) return;

    // Slide list focus context ("đúng tải slide")
    const slidesListEl = document.getElementById('slidesList');
    const focusInSlidesList = !!(slidesListEl && (slidesListEl === active || slidesListEl.contains(active)));

    if (isDeleteKey) {
      // Backspace chỉ xóa slide khi focus trong danh sách slide (tránh xóa nhầm khi mất focus từ input)
      if (key === 'Backspace' && !focusInSlidesList) return;
      deleteCurrentSlide();
      e.preventDefault();
      return;
    }

    if (isEnter) {
      if (!focusInSlidesList) return;
      addNewSlide();
      e.preventDefault();
      return;
    }

    if (isArrowUpDown) {
      if (!focusInSlidesList) return;
      moveSlideListSelection(key === 'ArrowUp' ? -1 : 1);
      e.preventDefault();
      return;
    }
  });

  // Ctrl shortcuts:
  // - Ctrl+S: Save
  // - Ctrl+O: Open lessons list
  // - Ctrl+Z / Ctrl+Y: Undo / Redo (slide/page level)
  // - Ctrl+C / Ctrl+X / Ctrl+P: Copy / Cut / Paste (slide/page level)
  document.addEventListener('keydown', (e) => {
    try {
      const isCtrl = !!(e.ctrlKey || e.metaKey);
      if (!isCtrl) return;

      const key = String(e.key || '').toLowerCase();
      if (!key) return;

      // Respect handlers that already claimed the event (e.g., SlideInfor capture)
      if (e.defaultPrevented) return;

      const active = document.activeElement;
      const tag = active?.tagName ? String(active.tagName).toLowerCase() : '';
      const isTypingTarget = !!(active && (tag === 'input' || tag === 'textarea' || tag === 'select' || active.isContentEditable));

      // Composing shortcuts inside rich contenteditable fields
      if (isTypingTarget && active && active.isContentEditable) {
        const k = String(e.key || '').toLowerCase();
        if (k === 'b' || k === 'i' || k === 'u' || k === 'e') {
          const rich = active.closest ? active.closest('.rich-editor') : null;
          if (rich) {
            e.preventDefault();
            try { activeRichEditorEl = rich; } catch (_) {}
            try {
              if (k === 'b') return applyRichCommand('bold');
              if (k === 'i') return applyRichCommand('italic');
              if (k === 'u') return applyRichCommand('underline');
              if (k === 'e') return applyRichCommand('justifyCenter');
            } catch (_) {}
            return;
          }
        }
      }

      // Ctrl+S / Ctrl+O should work even when typing.
      if (key === 's') {
        e.preventDefault();
        try { void saveLessonData(); } catch (_) {}
        return;
      }
      if (key === 'o') {
        e.preventDefault();
        try { openLesson(); } catch (_) {}
        return;
      }

      // For editing text fields, keep native copy/cut/undo/redo behavior.
      if (isTypingTarget) return;

      // Prefer slide/page shortcuts only when focus is on the slide list area or body.
      const slidesListEl = document.getElementById('slidesList');
      const focusInSlidesList = !!(slidesListEl && (slidesListEl === active || slidesListEl.contains(active)));
      const focusIsBody = !active || active === document.body;
      if (!focusInSlidesList && !focusIsBody) return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        editorUndo();
        return;
      }
      if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        editorRedo();
        return;
      }

      if (key === 'c') {
        e.preventDefault();
        copySelectionToEditorClipboard();
        return;
      }
      if (key === 'x') {
        e.preventDefault();
        cutSelectionToEditorClipboard();
        return;
      }
      if (key === 'p') {
        e.preventDefault();
        pasteEditorClipboardBelow();
        return;
      }
    } catch (_) {
      // ignore
    }
  });

  // Paste (Ctrl+V): if clipboard contains image/video, upload into current lesson assets
  // and insert into the most relevant place (SlideInfor selection, or slide URL field).
  document.addEventListener('paste', (e) => {
    try { handleGlobalPasteMedia(e); } catch (_) {}
  }, true);

  // Theo dõi trạng thái IME composition (gõ tiếng Việt) - toàn document
    document.addEventListener('compositionstart', () => { _veIsComposing = true; }, true);
    document.addEventListener('compositionend', () => {
      _veIsComposing = false;
      if (_veCompositionPending) {
        _veCompositionPending = false;
        setTimeout(() => { try { updateSlideData(); } catch (_) {} }, 0);
      }
    }, true);

  const editorRoot = document.getElementById('editorContent');
  if (editorRoot) {
    // Stabilize Enter behavior inside contenteditable rich editors.
    // Prevent browsers from creating nested <div>/<p> blocks that can lead to inconsistent saving.
    editorRoot.addEventListener('keydown', (e) => {
      try {
        if (!e || e.defaultPrevented) return;
        if (e.isComposing) return;
        if (String(e.key || '') !== 'Enter') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        const rich = (t && t.closest) ? t.closest('.rich-editor') : null;
        if (!rich || !rich.isContentEditable) return;
        e.preventDefault();
        try {
          document.execCommand('insertLineBreak');
        } catch (_) {
          try { document.execCommand('insertHTML', false, '<br>'); } catch (_) {}
        }
      } catch (_) {
        // ignore
      }
    }, true);

    editorRoot.addEventListener('focusin', (e) => {
      const rich = e.target.closest('.rich-editor');
      if (rich) showRichToolbarFor(rich);
    });
  }

  document.addEventListener('mousedown', (e) => {
    if (!richToolbarEl) return;
    if (richToolbarEl.contains(e.target)) return;
    const rich = e.target.closest('.rich-editor');
    if (rich) return;
    hideRichToolbar();
  });

  if (window.SlideActionsPopup?.init) {
    window.SlideActionsPopup.init();
  }

  // Preview popup controls (collapse + detach)
  initPreviewPopupUi();
  initPreviewDockResizeUi();

  // Slides list (left) controls (collapse + expand)
  initSlidesSidebarToggleUi();

  const urlParams = new URLSearchParams(window.location.search);
  lessonPath = normalizeLessonPathFromUrl(urlParams.get('path'));

  // New lesson flow: open editor even without a path
  if (!lessonPath) {
    initBlankLesson();
    return;
  }

  loadLessonData();

  // Auto-save khi user ngừng thao tác (idle 30s) — không cản trở soạn thảo
  let _autoSaveIdleTimer = null;
  const _resetAutoSaveIdle = () => {
    if (_autoSaveIdleTimer) clearTimeout(_autoSaveIdleTimer);
    _autoSaveIdleTimer = setTimeout(() => {
      if (!isDirty || !lessonPath) return;
      try {
        saveLessonDataInternal(lessonPath, false).then(ok => {
          if (ok) {
            isDirty = false;
            console.log('[AutoSave] Đã tự lưu');
          }
        }).catch(() => {});
      } catch (_) {}
    }, 30000);
  };
  ['mousemove', 'keydown', 'mousedown', 'scroll', 'touchstart'].forEach(evt => {
    document.addEventListener(evt, _resetAutoSaveIdle, { passive: true });
  });

  // Cảnh báo khi đóng tab nếu chưa lưu
  window.addEventListener('beforeunload', (e) => {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
});

function guessExtensionFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m === 'image/png') return '.png';
  if (m === 'image/jpeg') return '.jpg';
  if (m === 'image/webp') return '.webp';
  if (m === 'image/gif') return '.gif';
  if (m === 'image/svg+xml') return '.svg';
  if (m === 'video/mp4') return '.mp4';
  if (m === 'video/webm') return '.webm';
  if (m === 'video/ogg') return '.ogg';
  return '';
}

function normalizeUrlForFetch(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  // Stored URLs sometimes start with "data/...". Browser fetch typically expects "/data/...".
  if (u.startsWith('data/')) return '/' + u;
  return u;
}

function hasMediaExtension(url) {
  const u = String(url || '').trim();
  return /\.(jpg|jpeg|png|gif|bmp|webp|svg|mp4|webm|ogg|mp3|wav|m4a)(?:[?#].*)?$/i.test(u);
}

function normalizeLegacyAssetUrlForSave(value) {
  const u = String(value || '').trim();
  if (!u) return u;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('blob:') || u.startsWith('data:')) return u;
  if (u.startsWith('/data/')) return u;
  if (u.startsWith('data/')) return '/' + u;
  if (u.startsWith('/api/') || u.startsWith('/submissions/') || u.startsWith('/docs/')) return u;

  if (u.startsWith('/')) {
    if (hasMediaExtension(u) || /\/asset_[^\/]+$/i.test(u)) return '/data' + u;
    return u;
  }

  if (!/^[a-zA-Z]:[\\/]/.test(u) && (hasMediaExtension(u) || /\/asset_[^\/]+$/i.test(u))) {
    return '/data/' + u.replace(/^\/+/, '');
  }

  return u;
}

function normalizeUrlsDeepForSave(value, seen) {
  if (value == null) return false;
  const t = typeof value;
  if (t === 'string') return false;
  if (t !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);

  let changed = false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const v = value[i];
      if (typeof v === 'string') {
        const next = normalizeLegacyAssetUrlForSave(v);
        if (next !== v) {
          value[i] = next;
          changed = true;
        }
      } else if (v && typeof v === 'object') {
        if (normalizeUrlsDeepForSave(v, seen)) changed = true;
      }
    }
    return changed;
  }

  for (const k of Object.keys(value)) {
    const v = value[k];
    if (typeof v === 'string') {
      const next = normalizeLegacyAssetUrlForSave(v);
      if (next !== v) {
        value[k] = next;
        changed = true;
      }
      continue;
    }
    if (v && typeof v === 'object') {
      if (normalizeUrlsDeepForSave(v, seen)) changed = true;
    }
  }

  return changed;
}

function normalizeSlidesAssetUrlsBeforeSave() {
  if (!Array.isArray(slides) || !slides.length) return false;
  const seen = new WeakSet();
  let changed = false;
  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    if (!s || typeof s !== 'object') continue;
    if (normalizeUrlsDeepForSave(s, seen)) changed = true;
  }
  return changed;
}

async function uploadLessonAssetBlob({ blob, filename, kind, oldUrl, toast }) {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để dán/tải tệp');
    showSaveAsModal(false);
    return null;
  }

  const b = blob instanceof Blob ? blob : null;
  if (!b) return null;

  let name = String(filename || '').trim();
  if (!name) {
    const extFromMime = guessExtensionFromMime(b.type);
    const ext = extFromMime || ((String(kind || '') === 'video') ? '.webm' : '.png');
    name = `${String(kind || 'asset')}_${Date.now()}${ext}`;
  }
  if (!/\.[a-z0-9]{2,6}$/i.test(name)) {
    const ext = guessExtensionFromMime(b.type);
    if (ext) name += ext;
  }

  const assetsPrefix = getLessonAssetsUrlPrefix();
  const normalizedOld = String(oldUrl || '').trim();
  const normalizedOldForCheck = normalizedOld.startsWith('data/') ? '/' + normalizedOld : normalizedOld;
  const oldLooksLikeLessonAsset = !!(assetsPrefix && normalizedOldForCheck && normalizedOldForCheck.startsWith(String(assetsPrefix)));
  const oldForDelete = (oldLooksLikeLessonAsset && !isAssetUrlUsedByOtherSlides(normalizedOldForCheck, currentSlideIndex))
    ? normalizedOld
    : '';

  try {
    const form = new FormData();
    form.append('path', lessonPath);
    form.append('oldUrl', String(oldForDelete || ''));
    if (DEFER_ASSET_DELETION_UNTIL_SAVE) form.append('deferDelete', '1');
    form.append('file', b, name);
    const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: form });
    const data = await resp.json();
    if (!data || !data.success) {
      alert('? Lỗi: ' + (data?.message || 'Không thể tải tệp lên'));
      return null;
    }
    if (toast) showToast(String(toast));
    return String(data.url || '');
  } catch (err) {
    console.error(err);
    alert('? Không thể tải tệp lên.');
    return null;
  }
}

function isCurrentSlideSlideInfor() {
  if (currentSlideIndex < 0) return false;
  const s = slides[currentSlideIndex];
  const t = String(s.type || '');
  return t === 'info' || t === 'masterinfor';
}

async function handleGlobalPasteMedia(pasteEvent) {
  const e = pasteEvent;
  if (!e || e.defaultPrevented) return;
  if (currentSlideIndex < 0) return;

  const readFn = window.MediaClipboard.readClipboardMediaItems;
  if (typeof readFn !== 'function') return;

  const items = await readFn(e);
  if (!items || !items.length) return;

  // We handle media paste ourselves; avoid the browser inserting random content.
  try { e.preventDefault(); } catch {}

  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để dán ảnh/video');
    showSaveAsModal(false);
    return;
  }

  // Insert into SlideInfor if current slide is SlideInfor.
  if (isCurrentSlideSlideInfor() && slideInforEditorApi && typeof slideInforEditorApi.getDesign === 'function') {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const dims = await getMediaBlobDimensions({ blob: it.blob, kind: it.kind });
      const url = await uploadLessonAssetBlob({
        blob: it.blob,
        filename: it.filename,
        kind: it.kind,
        oldUrl: '',
        toast: (it.kind === 'video') ? 'Đã dán video' : 'Đã dán ảnh'
      });
      if (!url) continue;
      try { insertOrReplaceMediaInSlideInfor({ kind: it.kind, url, offsetIndex: i, dims }); } catch (_) {}
    }
    return;
  }

  // Otherwise, set slide.url with the first pasted media.
  const first = items[0];
  const url = await uploadLessonAssetBlob({
    blob: first.blob,
    filename: first.filename,
    kind: first.kind,
    oldUrl: String(slides[currentSlideIndex]?.url || '').trim(),
    toast: (first.kind === 'video') ? 'Đã dán video vào URL' : 'Đã dán ảnh vào URL'
  });
  if (!url) return;

  const urlEl = document.getElementById('slideUrl');
  if (urlEl) {
    urlEl.value = url;
    try { urlEl.dataset.prevUrl = url; } catch {}
  }
  try {
    slides[currentSlideIndex].url = url;
  } catch {}
  try { updateSlideData(); } catch (_) { isDirty = true; try { renderPreview(); } catch {} }
}

async function getMediaBlobDimensions({ blob, kind }) {
  const b = blob instanceof Blob ? blob : null;
  const k = String(kind || '').trim();
  if (!b || (k !== 'image' && k !== 'video')) return null;

  if (k === 'image') {
    try {
      const bmp = await createImageBitmap(b);
      const w = Number(bmp?.width) || 0;
      const h = Number(bmp?.height) || 0;
      if (w > 0 && h > 0) return { w, h };
    } catch (_) {
      // ignore
    }
    return null;
  }

  // video
  try {
    const url = URL.createObjectURL(b);
    const dims = await new Promise((resolve) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      const đơne = (x) => {
        try { URL.revokeObjectURL(url); } catch {}
        resolve(x);
      };
      v.onloadedmetadata = () => {
        const w = Number(v.videoWidth) || 0;
        const h = Number(v.videoHeight) || 0;
        if (w > 0 && h > 0) đơne({ w, h });
        else đơne(null);
      };
      v.onerror = () => đơne(null);
      v.src = url;
    });
    return dims;
  } catch (_) {
    return null;
  }
}

function insertOrReplaceMediaInSlideInfor({ kind, url, offsetIndex, dims }) {
  if (!isCurrentSlideSlideInfor()) return false;
  if (!slideInforEditorApi || typeof slideInforEditorApi.getDesign !== 'function' || typeof slideInforEditorApi.setDesign !== 'function') return false;

  const u = String(url || '').trim();
  if (!u) return false;
  const k = String(kind || '').trim();
  if (k !== 'image' && k !== 'video') return false;

  const curSelId = (typeof slideInforEditorApi.getSelectedId === 'function') ? slideInforEditorApi.getSelectedId() : null;

  const design = slideInforEditorApi.getDesign();
  const d = (design && typeof design === 'object') ? design : null;
  if (!d) return false;
  if (!Array.isArray(d.pages) || !d.pages.length) d.pages = [{ id: `page_${Date.now()}`, name: '', elements: [] }];
  const pi = Math.max(0, Math.min(Number(d.activePage) || 0, d.pages.length - 1));
  const page = d.pages[pi] || (d.pages[pi] = { id: `page_${Date.now()}`, name: '', elements: [] });
  if (!Array.isArray(page.elements)) page.elements = [];

  // Try replace selection if it's a compatible media element.
  if (curSelId) {
    const idx = page.elements.findIndex((el) => el && String(el.id) === String(curSelId));
    if (idx >= 0) {
      const el = page.elements[idx];
      if (el && (String(el.type) === 'image' || String(el.type) === 'video')) {
        el.url = u;
        if (String(el.type) === 'image' && !el.objectFit) el.objectFit = 'contain';
        if (String(el.type) === 'video' && !el.objectFit) el.objectFit = 'contain';
        slideInforEditorApi.setDesign(d);
        try {
          const s = slides[currentSlideIndex];
          if (s) s.design = d;
        } catch {}
        isDirty = true;
        try { scheduleSlideInforUiUpdate(); } catch (_) { try { renderPreview(); } catch {} }
        return true;
      }
    }
  }

  const stageW = Number(d.stage?.width) || 1920;
  const stageH = Number(d.stage?.height) || 1080;

  // Auto-size new element using media aspect ratio (if available).
  const dw = Number(dims.w) || 0;
  const dh = Number(dims.h) || 0;
  const aspect = (dw > 0 && dh > 0) ? (dw / dh) : ((k === 'video') ? (16 / 9) : (4 / 3));

  const maxW = stageW * 0.72;
  const maxH = stageH * 0.72;
  let baseW = stageW * 0.62;
  let baseH = baseW / (aspect || 1.3333);
  if (baseH > maxH) {
    baseH = maxH;
    baseW = baseH * (aspect || 1.3333);
  }
  if (baseW > maxW) {
    baseW = maxW;
    baseH = baseW / (aspect || 1.3333);
  }
  baseW = Math.max(240, Math.round(baseW));
  baseH = Math.max(160, Math.round(baseH));

  const dx = (Number(offsetIndex) || 0) * 36;
  const dy = (Number(offsetIndex) || 0) * 28;
  const x = Math.round((stageW - baseW) / 2 + dx);
  const y = Math.round((stageH - baseH) / 2 + dy);

  page.elements.push({
    id: `el_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
    type: k,
    x,
    y,
    w: baseW,
    h: baseH,
    rotate: 0,
    z: 0,
    locked: false,
    style: {},
    url: u,
    objectFit: 'contain'
  });

  slideInforEditorApi.setDesign(d);
  try {
    const s = slides[currentSlideIndex];
    if (s) s.design = d;
  } catch {}
  isDirty = true;
  try { scheduleSlideInforUiUpdate(); } catch (_) { try { renderPreview(); } catch {} }
  return true;
}

// ===== Inline delete confirm (small popup) for slide list trash button =====
let __inlineDeleteConfirmEl = null;
let __inlineDeleteConfirmAnchorEl = null;
let __inlineDeleteConfirmTarget = null; // { isPage, slideIndex, pageIndex }

function ensureInlineDeleteConfirm() {
  const container = document.getElementById('slidesList') || document.body;
  if (__inlineDeleteConfirmEl) {
    if (!__inlineDeleteConfirmEl.isConnected) {
      try { container.appendChild(__inlineDeleteConfirmEl); } catch {}
    }
    return __inlineDeleteConfirmEl;
  }
  const el = document.createElement('div');
  el.className = 'sap-confirm hidden';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');
  el.innerHTML = `
    <div class="sap-confirm-title">Xóa slide?</div>
    <div class="sap-confirm-actions">
      <button type="button" class="sap-confirm-btn sap-confirm-cancel" data-confirm="cancel">Hủy</button>
      <button type="button" class="sap-confirm-btn sap-confirm-delete" data-confirm="delete">Xóa</button>
    </div>
  `;

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-confirm]');
    if (!b) return;
    e.stopPropagation();
    const a = b.getAttribute('data-confirm');
    if (a === 'cancel') {
      hideInlineDeleteConfirm();
      return;
    }
    if (a === 'delete') {
      const t = __inlineDeleteConfirmTarget;
      hideInlineDeleteConfirm();
      const si = Number(t?.slideIndex);
      const pi = Number(t?.pageIndex);
      const isPage = !!t?.isPage && Number.isFinite(pi) && pi >= 0;
      if (!Number.isFinite(si) || si < 0 || si >= slides.length) return;
      try {
        if (isPage) {
          deleteSlideInforPageEx(si, pi, { preserveSelection: true });
        } else {
          deleteSlide(si);
        }
      } catch (err) {
        console.warn('inline delete failed', err);
      }
    }
  });

  // Dismiss on outside click
  document.addEventListener('mousedown', (e) => {
    if (!__inlineDeleteConfirmEl || __inlineDeleteConfirmEl.classList.contains('hidden')) return;
    if (__inlineDeleteConfirmEl.contains(e.target)) return;
    if (__inlineDeleteConfirmAnchorEl && __inlineDeleteConfirmAnchorEl.contains(e.target)) return;
    hideInlineDeleteConfirm();
  });

  // Dismiss on ESC
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!__inlineDeleteConfirmEl || __inlineDeleteConfirmEl.classList.contains('hidden')) return;
    hideInlineDeleteConfirm();
  });

  container.appendChild(el);
  __inlineDeleteConfirmEl = el;
  return el;
}

function hideInlineDeleteConfirm() {
  if (!__inlineDeleteConfirmEl) return;
  __inlineDeleteConfirmEl.classList.add('hidden');
  __inlineDeleteConfirmAnchorEl = null;
  __inlineDeleteConfirmTarget = null;
}

function clampInline(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function positionInlineDeleteConfirm(anchorButtonEl) {
  const el = __inlineDeleteConfirmEl;
  if (!el || el.classList.contains('hidden')) return;
  if (!anchorButtonEl) return;
  const container = document.getElementById('slidesList');
  if (!container || container === document.body) {
    const r = anchorButtonEl.getBoundingClientRect();
    const cr = el.getBoundingClientRect();
    let left = r.left + (r.width / 2) - (cr.width / 2);
    let top = r.top - cr.height;
    left = clampInline(left, 8, window.innerWidth - cr.width - 8);
    top = clampInline(top, 8, window.innerHeight - cr.height - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    return;
  }

  const listRect = container.getBoundingClientRect();
  const r = anchorButtonEl.getBoundingClientRect();
  const cr = el.getBoundingClientRect();

  let left = (r.left - listRect.left) + (r.width / 2) - (cr.width / 2);
  let top = (r.top - listRect.top) + container.scrollTop - cr.height;

  const minLeft = 8;
  const maxLeft = Math.max(8, container.clientWidth - cr.width - 8);
  const minTop = container.scrollTop + 8;
  const maxTop = container.scrollTop + container.clientHeight - cr.height - 8;

  left = clampInline(left, minLeft, maxLeft);
  top = clampInline(top, minTop, maxTop);

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function openInlineDeleteConfirm(anchorButtonEl, isPage, target) {
  const el = ensureInlineDeleteConfirm();
  __inlineDeleteConfirmAnchorEl = anchorButtonEl || null;
  __inlineDeleteConfirmTarget = (target && typeof target === 'object') ? target : null;
  try {
    const titleEl = el.querySelector('.sap-confirm-title');
    if (titleEl) titleEl.textContent = isPage ? 'Xóa trang?' : 'Xóa slide?';
  } catch {}
  el.classList.remove('hidden');
  positionInlineDeleteConfirm(anchorButtonEl);
}

// ===== Inline grading menu (Essay/Upload) =====
let __inlineGradeMenuEl = null;
let __inlineGradeMenuAnchorEl = null;
let __inlineGradeMenuTargetIndex = -1;

function ensureInlineGradeMenu() {
  const container = document.getElementById('slidesList') || document.body;
  if (__inlineGradeMenuEl) {
    if (!__inlineGradeMenuEl.isConnected) {
      try { container.appendChild(__inlineGradeMenuEl); } catch {}
    }
    return __inlineGradeMenuEl;
  }
  const el = document.createElement('div');
  el.className = 'sap-confirm hidden';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');
  el.innerHTML = `
    <div class="sap-confirm-title">Chấm điểm</div>
    <div class="sap-confirm-actions" style="gap:8px;">
      <button type="button" class="sap-confirm-btn" data-grade="peergrade">Chấm chéo</button>
      <button type="button" class="sap-confirm-btn" data-grade="rubric">Theo tiêu chí</button>
    </div>
  `;

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-grade]');
    if (!b) return;
    e.stopPropagation();
    const gt = String(b.getAttribute('data-grade') || '');
    const si = Number(__inlineGradeMenuTargetIndex);
    hideInlineGradeMenu();
    try { insertGradingSlideAfter(si, gt); } catch (err) { console.warn('insertGradingSlideAfter failed', err); }
  });

  document.addEventListener('mousedown', (e) => {
    if (!__inlineGradeMenuEl || __inlineGradeMenuEl.classList.contains('hidden')) return;
    if (__inlineGradeMenuEl.contains(e.target)) return;
    if (__inlineGradeMenuAnchorEl && __inlineGradeMenuAnchorEl.contains(e.target)) return;
    hideInlineGradeMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!__inlineGradeMenuEl || __inlineGradeMenuEl.classList.contains('hidden')) return;
    hideInlineGradeMenu();
  });

  container.appendChild(el);
  __inlineGradeMenuEl = el;
  return el;
}

function hideInlineGradeMenu() {
  if (!__inlineGradeMenuEl) return;
  __inlineGradeMenuEl.classList.add('hidden');
  __inlineGradeMenuAnchorEl = null;
  __inlineGradeMenuTargetIndex = -1;
}

function positionInlineGradeMenu(anchorButtonEl) {
  const el = __inlineGradeMenuEl;
  if (!el || el.classList.contains('hidden')) return;
  if (!anchorButtonEl) return;
  const container = document.getElementById('slidesList');
  if (!container || container === document.body) {
    const r = anchorButtonEl.getBoundingClientRect();
    const cr = el.getBoundingClientRect();
    let left = r.left + (r.width / 2) - (cr.width / 2);
    let top = r.top - cr.height;
    left = clampInline(left, 8, window.innerWidth - cr.width - 8);
    top = clampInline(top, 8, window.innerHeight - cr.height - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    return;
  }

  const listRect = container.getBoundingClientRect();
  const r = anchorButtonEl.getBoundingClientRect();
  const cr = el.getBoundingClientRect();

  let left = (r.left - listRect.left) + (r.width / 2) - (cr.width / 2);
  let top = (r.top - listRect.top) + container.scrollTop - cr.height;

  const minLeft = 8;
  const maxLeft = Math.max(8, container.clientWidth - cr.width - 8);
  const minTop = container.scrollTop + 8;
  const maxTop = container.scrollTop + container.clientHeight - cr.height - 8;

  left = clampInline(left, minLeft, maxLeft);
  top = clampInline(top, minTop, maxTop);

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function openInlineGradeMenu(anchorButtonEl, slideIndex) {
  const el = ensureInlineGradeMenu();
  __inlineGradeMenuAnchorEl = anchorButtonEl || null;
  __inlineGradeMenuTargetIndex = Number(slideIndex);
  el.classList.remove('hidden');
  positionInlineGradeMenu(anchorButtonEl);
}

// ===== Inline child-type menu (Master) =====
let __inlineChildTypeMenuEl = null;
let __inlineChildTypeMenuAnchorEl = null;
let __inlineChildTypeMenuTargetIndex = -1;
let __inlineChildTypeMenuMode = 'master'; // 'master' | 'masterinfor' | 'mastermedia'
let __inlineChildTypeMenuLastPoint = null; // { x, y }
let __inlineChildTypeMenuCloseTimer = null;
let __inlineChildTypeMenuPresetTimeSec = null;

function getChildTypeOptionsForMode(mode) {
  const mr = String(mode || '');
  const m = (mr === 'masterinfor') ? 'masterinfor' : (mr === 'mastermedia' ? 'mastermedia' : 'master');
  
  // Master trò chơi: chỉ cho phép các loại câu hỏi cơ bản
  if (m === 'master') {
    const allowed = new Set(['choice', 'multiple', 'boolean', 'fill', 'fillkeotha', 'ghepnoi', 'sort', 'sapxepcau']);
    return (Array.isArray(questionTypes) ? questionTypes : [])
      .map((t) => ({ value: String(t.value || ''), label: String(t.label || t.value || '') }))
      .filter((t) => t.value && allowed.has(t.value));
  }
  
  // masterinfor/mastermedia: chỉ cho phép question slides (không info/content/mindmap/master/masterinfor/grading)
  const forbidden = new Set(['info', 'content', 'master', 'masterinfor', 'mindmap', 'peergrade', 'rubric', 'mastermedia']);

  return (Array.isArray(questionTypes) ? questionTypes : [])
    .map((t) => ({ value: String(t.value || ''), label: String(t.label || t.value || '') }))
    .filter((t) => t.value && !forbidden.has(t.value));
}

function ensureInlineChildTypeMenu() {
  const container = document.body;
  if (__inlineChildTypeMenuEl) {
    if (!__inlineChildTypeMenuEl.isConnected) {
      try { container.appendChild(__inlineChildTypeMenuEl); } catch {}
    }
    return __inlineChildTypeMenuEl;
  }

  const el = document.createElement('div');
  el.className = 'sap-confirm hidden';
  el.style.position = 'fixed';
  el.style.zIndex = '99999';
  el.style.maxWidth = '320px';
  el.style.minWidth = '220px';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');
  el.innerHTML = `
    <div class="sap-confirm-title">Thêm slide con</div>
    <div class="sap-confirm-msg" style="font-size:11px; opacity:0.9; margin-top:6px;">
      Chọn loại slide con cần thêm.
    </div>
    <div class="sap-confirm-actions" style="gap:8px; margin-top:10px; align-items:stretch; justify-content:flex-start;">
      <div data-childtypes="1" style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; align-items:stretch; flex:1; min-width:220px; max-height:220px; overflow:auto;"></div>
    </div>
  `;

  const list = el.querySelector('[data-childtypes]');
  const rebuild = () => {
    if (!list) return;
    list.innerHTML = '';
    getChildTypeOptionsForMode(__inlineChildTypeMenuMode).forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sap-confirm-btn';
      b.setAttribute('data-childtype', it.value);
      b.style.padding = '8px 10px';
      b.style.textAlign = 'left';
      b.style.fontFamily = 'Arial, sans-serif';
      b.style.fontSize = '11px';
      b.style.lineHeight = '1.1';
      b.style.whiteSpace = 'nowrap';
      b.style.overflow = 'hidden';
      b.style.textOverflow = 'ellipsis';
      b.style.fontWeight = '700';
      b.textContent = it.label;
      list.appendChild(b);
    });
  };

  rebuild();

  const scheduleAutoClose = () => {
    try { if (__inlineChildTypeMenuCloseTimer) clearTimeout(__inlineChildTypeMenuCloseTimer); } catch {}
    __inlineChildTypeMenuCloseTimer = setTimeout(() => {
      try {
        if (!__inlineChildTypeMenuEl || __inlineChildTypeMenuEl.classList.contains('hidden')) return;
        if (__inlineChildTypeMenuEl.matches && __inlineChildTypeMenuEl.matches(':hover')) return;
        hideInlineChildTypeMenu();
      } catch {
        hideInlineChildTypeMenu();
      }
    }, 250);
  };

  el.addEventListener('mouseenter', () => {
    try { if (__inlineChildTypeMenuCloseTimer) clearTimeout(__inlineChildTypeMenuCloseTimer); } catch {}
  });

  el.addEventListener('mouseleave', () => {
    scheduleAutoClose();
  });

  el.addEventListener('click', (e) => {
    const bt = e.target.closest('button[data-childtype]');
    if (!bt) return;
    const v = String(bt.getAttribute('data-childtype') || '').trim();
    if (!v) return;
    const si = Number(__inlineChildTypeMenuTargetIndex);
    hideInlineChildTypeMenu();
    try {
      if (__inlineChildTypeMenuMode === 'masterinfor') {
        insertMasterInforChildSlideWithType(si, v);
      } else if (__inlineChildTypeMenuMode === 'mastermedia') {
        insertMasterMediaChildSlideWithType(si, v, { timeSec: __inlineChildTypeMenuPresetTimeSec });
        __inlineChildTypeMenuPresetTimeSec = null;
      } else {
        insertMasterChildSlideWithType(si, v);
      }
    } catch (err) {
      console.warn('insert child failed', err);
    }
  });

  document.addEventListener('mousedown', (e) => {
    if (!__inlineChildTypeMenuEl || __inlineChildTypeMenuEl.classList.contains('hidden')) return;
    if (__inlineChildTypeMenuEl.contains(e.target)) return;
    if (__inlineChildTypeMenuAnchorEl && __inlineChildTypeMenuAnchorEl.contains(e.target)) return;
    hideInlineChildTypeMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!__inlineChildTypeMenuEl || __inlineChildTypeMenuEl.classList.contains('hidden')) return;
    hideInlineChildTypeMenu();
  });

  container.appendChild(el);
  __inlineChildTypeMenuEl = el;
  return el;
}

function hideInlineChildTypeMenu() {
  if (!__inlineChildTypeMenuEl) return;
  __inlineChildTypeMenuEl.classList.add('hidden');
  __inlineChildTypeMenuAnchorEl = null;
  __inlineChildTypeMenuTargetIndex = -1;
  __inlineChildTypeMenuLastPoint = null;
  __inlineChildTypeMenuPresetTimeSec = null;
}

function positionInlineChildTypeMenu(anchorButtonEl, point) {
  const el = __inlineChildTypeMenuEl;
  if (!el || el.classList.contains('hidden')) return;

  const margin = 8;
  const vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
  const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);

  const p = point && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;

  // Initial placement: prefer right of cursor, slightly below.
  let left = margin;
  let top = margin;
  if (p) {
    left = p.x + 12;
    top = p.y + 12;
  } else if (anchorButtonEl && anchorButtonEl.getBoundingClientRect) {
    const r = anchorButtonEl.getBoundingClientRect();
    left = r.right + 8;
    top = r.top;
  }

  // Measure after temporarily setting coords.
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  const cr = el.getBoundingClientRect();

  // Flip when near edges.
  if (p) {
    const spaceRight = vw - (p.x + 12);
    const spaceLeft = (p.x - 12);
    if (spaceRight < cr.width + margin && spaceLeft >= cr.width + margin) {
      left = p.x - cr.width - 12;
    }

    const spaceDown = vh - (p.y + 12);
    const spaceUp = (p.y - 12);
    if (spaceDown < cr.height + margin && spaceUp >= cr.height + margin) {
      top = p.y - cr.height - 12;
    }
  }

  // Clamp to viewport.
  left = clampInline(left, margin, Math.max(margin, vw - cr.width - margin));
  top = clampInline(top, margin, Math.max(margin, vh - cr.height - margin));

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function openInlineChildTypeMenu(anchorButtonEl, slideIndex, ev) {
  const el = ensureInlineChildTypeMenu();
  __inlineChildTypeMenuAnchorEl = anchorButtonEl || null;
  __inlineChildTypeMenuTargetIndex = Number(slideIndex);
  __inlineChildTypeMenuLastPoint = null;
  try {
    if (ev && typeof ev.clientX === 'number' && typeof ev.clientY === 'number') {
      __inlineChildTypeMenuLastPoint = { x: ev.clientX, y: ev.clientY };
    }
  } catch {}
  try {
    const s = (Number.isFinite(Number(__inlineChildTypeMenuTargetIndex)) && slides[__inlineChildTypeMenuTargetIndex]) ? slides[__inlineChildTypeMenuTargetIndex] : null;
    const t = String(s.type || '');
    __inlineChildTypeMenuMode = (t === 'masterinfor') ? 'masterinfor' : (t === 'mastermedia' ? 'mastermedia' : 'master');
  } catch {
    __inlineChildTypeMenuMode = 'master';
  }
  // Rebuild in case options list has changed.
  try {
    const list = el.querySelector('[data-childtypes]');
    if (list) {
      list.innerHTML = '';
      getChildTypeOptionsForMode(__inlineChildTypeMenuMode).forEach((it) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sap-confirm-btn';
        b.setAttribute('data-childtype', it.value);
        b.style.padding = '8px 10px';
        b.style.textAlign = 'left';
        b.style.fontFamily = 'Arial, sans-serif';
        b.style.fontSize = '11px';
        b.style.lineHeight = '1.1';
        b.style.whiteSpace = 'nowrap';
        b.style.overflow = 'hidden';
        b.style.textOverflow = 'ellipsis';
        b.style.fontWeight = '700';
        b.textContent = it.label;
        list.appendChild(b);
      });
    }
  } catch {}
  el.classList.remove('hidden');
  positionInlineChildTypeMenu(anchorButtonEl, __inlineChildTypeMenuLastPoint);
}

function getPresenterSlideNumberByIndex(i) {
  const offset = (lessonTitle && String(lessonTitle).trim()) ? 2 : 1;
  return Number.isInteger(i) ? (i + offset) : null;
}

function findGradingSlideIndexByTargetSlideNumber(targetSlideNumber) {
  const ts = Number(targetSlideNumber);
  if (!Number.isFinite(ts) || ts <= 0) return -1;

  for (let idx = 0; idx < slides.length; idx++) {
    const s = slides[idx];
    const t = String(s.type || '');
    if (t !== 'peergrade' && t !== 'rubric') continue;
    const st = Number(s.peerTargetSlideNumber);
    if (Number.isFinite(st) && st === ts) return idx;
  }
  return -1;
}

function insertGradingSlideAfter(parentIndex, gradeType) {
  const i = Number(parentIndex);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return;
  const parent = slides[i];
  if (!parent) return;
  const pt = String(parent.type || '');
  if (pt !== 'essay' && pt !== 'upload') return;

  // Ensure parent has an id so grading slide can be attached as a direct child.
  if (!parent.id) parent.id = generateSlideId();
  const parentId = String(parent.id);

  const targetSlideNumber = getPresenterSlideNumberByIndex(i) || (i + 1);

  const gt = (String(gradeType || '') === 'rubric') ? 'rubric' : 'peergrade';

  // If a grading slide already targets this upload/essay (even if far away / different level), reuse it.
  const existingIdx = findGradingSlideIndexByTargetSlideNumber(targetSlideNumber);
  if (existingIdx >= 0) {
    const existing = slides[existingIdx];
    if (existing && typeof existing === 'object') {
      try { existing.parentMasterId = parentId; } catch {}
      try { existing.peerTargetSlideNumber = Number(targetSlideNumber); } catch {}
    }

    // Move the grading slide to be right after its parent.
    if (existingIdx !== i + 1) {
      const [moved] = slides.splice(existingIdx, 1);
      let insertAt = i + 1;
      if (existingIdx < insertAt) insertAt -= 1;
      insertAt = Math.max(0, Math.min(slides.length, insertAt));
      slides.splice(insertAt, 0, moved);
    }

    // Ensure correct grading type.
    const idxNow = slides.findIndex(s => String(s.id || '') === String(existing?.id || ''));
    if (idxNow >= 0) {
      selectSlide(idxNow);
      const exType = String(slides[idxNow]?.type || '');
      if (exType !== gt) {
        tryChangeCurrentSlideType(gt, { uiRevert: null, allowGradingAnywhere: true });
      }
    } else {
      selectSlide(i + 1);
    }
    isDirty = true;
    return;
  }

  const next = (i + 1 < slides.length) ? slides[i + 1] : null;
  const nextType = String(nexttype || '');
  const sameLevel = String(nextparentMasterId || '') === String(parentparentMasterId || '');
  const nextTarget = Number(nextpeerTargetSlideNumber);
  const nextTargetsThis = !Number.isFinite(nextTarget) || Number(nextTarget) === Number(targetSlideNumber);

  if (next && sameLevel && nextTargetsThis && (nextType === 'peergrade' || nextType === 'rubric')) {
    if (nextType === gt) {
      try { next.peerTargetSlideNumber = Number(targetSlideNumber); } catch {}
      selectSlide(i + 1);
      return;
    }
    selectSlide(i + 1);
    try { slides[i + 1].peerTargetSlideNumber = Number(targetSlideNumber); } catch {}
    tryChangeCurrentSlideType(gt, { uiRevert: null });
    return;
  }

  const newSlide = {
    id: generateSlideId(),
    type: gt,
    text: '',
    parentMasterId: parentId,
    peerTargetSlideNumber: Number(targetSlideNumber)
  };

  if (gt === 'peergrade') {
    newSlide.maxScore = 10;
    newSlide.inputMode = 'number';
  } else {
    newSlide.criteria = [''];
    newSlide.maxScore = 10;
    newSlide.inputMode = 'stars';
  }

  slides.splice(i + 1, 0, newSlide);
  selectSlide(i + 1);
  isDirty = true;
}

function focusSlidesList() {
  const el = document.getElementById('slidesList');
  if (!el) return;
  try { if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0'); } catch {}
  try { el.focus({ preventScroll: true }); } catch {}
}

function scrollSlideListItemIntoView(sel) {
  const slidesListEl = document.getElementById('slidesList');
  if (!slidesListEl) return;
  const si = Number(sel?.slideIndex);
  const pi = Number(sel?.pageIndex);
  if (!Number.isFinite(si) || si < 0) return;
  let q = `.slide-item[data-slide-index="${si}"]`;
  if (Number.isFinite(pi) && pi >= 0) q += `[data-page-index="${pi}"]`;
  else q += `:not([data-page-index])`;
  const itemEl = slidesListEl.querySelector(q);
  if (itemEl && typeof itemEl.scrollIntoView === 'function') {
    try { itemEl.scrollIntoView({ block: 'nearest' }); } catch {}
  }
}

function moveSlideListSelection(delta) {
  const d = Number(delta) || 0;
  if (!d) return;
  const items = buildSlidesTreeViewItems();
  if (!items || !items.length) return;

  const cur = currentSlideListSelection;
  const curSi = (cur && cur.kind === 'infoPage') ? Number(cur.slideIndex) : Number(currentSlideIndex);
  const curPi = (cur && cur.kind === 'infoPage') ? Number(cur.pageIndex) : -1;

  let pos = items.findIndex((it) => {
    const si = Number(itindex);
    const pi = Number(itpageIndex);
    if (!Number.isFinite(si)) return false;
    const isPage = Number.isFinite(pi);
    if (Number.isFinite(curPi) && curPi >= 0) return si === curSi && isPage && pi === curPi;
    return si === curSi && !isPage;
  });
  if (pos < 0) pos = 0;

  const nextPos = Math.max(0, Math.min(items.length - 1, pos + d));
  const next = items[nextPos];
  const nextSi = Number(nextindex);
  const nextPi = Number(nextpageIndex);
  if (!Number.isFinite(nextSi) || nextSi < 0) return;

  if (Number.isFinite(nextPi)) {
    selectSlideInforPageFromList(nextSi, nextPi);
    scrollSlideListItemIntoView({ slideIndex: nextSi, pageIndex: nextPi });
  } else {
    selectSlideFromList(nextSi);
    scrollSlideListItemIntoView({ slideIndex: nextSi, pageIndex: -1 });
  }
}

function initBlankLesson() {
  lessonPath = '';
  lessonTitle = '';
  slides = [];
  currentSlideIndex = -1;
  isDirty = false;

  ensureSlideIds();

  const titleEl = document.getElementById('lessonTitle');
  if (titleEl) titleEl.value = '';

  renderSlidesList();
  renderEditor();
  renderPreview();
}

function rememberNewLessonSaveContext(pathStr) {
  const rawPath = String(pathStr || '').trim();
  if (!rawPath.startsWith('data/')) return;

  const root = rawPath.startsWith('data/file/') ? 'data/file' : 'data';
  const rest = rawPath.startsWith(root + '/') ? rawPath.slice(root.length + 1) : '';
  const parts = rest.split('/').filter(Boolean);
  if (parts.length < 2) return;

  try {
    localStorage.setItem('visualEditorSaveContext', JSON.stringify({
      root,
      grade: parts[0],
      subject: parts[1]
    }));
  } catch (_) {
    // ignore
  }
}

// ===== FILE MENU (Header) =====
function closeFileMenu() {
  const fm = document.getElementById('fileMenu');
  const pop = document.getElementById('fileMenuPopup');
  if (fm) fm.classList.remove('is-open');
  if (pop) pop.setAttribute('aria-hidden', 'true');
}

function toggleFileMenu(ev) {
  try { if (ev) ev.stopPropagation(); } catch {}
  const fm = document.getElementById('fileMenu');
  const pop = document.getElementById('fileMenuPopup');
  if (!fm || !pop) return;
  const open = !fm.classList.contains('is-open');
  if (open) {
    fm.classList.add('is-open');
    pop.setAttribute('aria-hidden', 'false');
  } else {
    closeFileMenu();
  }
}

// Close on outside click / ESC
document.addEventListener('mousedown', (e) => {
  const fm = document.getElementById('fileMenu');
  if (!fm) return;
  if (fm.classList.contains('is-open') && !fm.contains(e.target)) closeFileMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const fm = document.getElementById('fileMenu');
  if (!fm) return;
  if (fm.classList.contains('is-open')) closeFileMenu();
});

async function fileNewLesson() {
  try { closeFileMenu(); } catch {}

  if (isDirty) {
    const ok = confirm('Bạn có thay đổi chưa lưu. Tạo bài giảng mới sẽ mất thay di. Tiếp tục?');
    if (!ok) return;
  }

  try {
    rememberNewLessonSaveContext(lessonPath);
  } catch (_) { /* ignore */ }

  try {
    // Remove path query so this behaves like a true new document.
    history.replaceState(null, '', '/visual-editor.html');
  } catch (_) { /* ignore */ }

  try {
    localStorage.removeItem('currentLesson');
    localStorage.removeItem('currentLessonTitle');
  } catch (_) { /* ignore */ }

  initBlankLesson();
  try { showToast('Đã tạo bài giảng mới'); } catch {}
}

function guessPptxFilenameFromTitle(title) {
  const t = String(title || '').trim() || 'baigiang';
  const safe = t
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF _\-\.]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (safe || 'baigiang') + '.pptx';
}

function parseContentDispositionFilename(headerValue) {
  try {
    const v = String(headerValue || '');
    // filename*=UTF-8''...
    const mStar = v.match(/filename\*=(?:UTF-8''|utf-8'')([^;]+)/);
    if (mStar && mStar[1]) return decodeURIComponent(mStar[1].trim().replace(/^"|"$/g, ''));
    const m = v.match(/filename=([^;]+)/);
    if (m && m[1]) return String(m[1]).trim().replace(/^"|"$/g, '');
  } catch {
    // ignore
  }
  return '';
}

async function exportLessonToPptx() {
  try { closeFileMenu(); } catch {}

  try {
    lessonTitle = document.getElementById('lessonTitle').value.trim();
  } catch {
    lessonTitle = String(lessonTitle || '').trim();
  }

  if (!lessonTitle) {
    alert('✅ Vui lòng nhập Tiêu đề bài giảng!');
    return;
  }

  // Capture latest edits before exporting
  try { updateSlideData(); } catch (_) { /* ignore */ }
  try {
    const slide = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
    if (slide && String(slide.type || '') === 'info' && slideInforEditorApi && typeof slideInforEditorApi.getDesign === 'function') {
      slide.design = slideInforEditorApi.getDesign();
    }
  } catch (_) { /* ignore */ }

  try {
    const resp = await fetch('/api/lesson/export-pptx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: lessonPath || '',
        title: lessonTitle,
        mode: 'structured',
        slides: slides
      })
    });

    if (!resp.ok) {
      let msg = 'Không thị export PPTX';
      try {
        const j = await resp.json();
        if (j && j.message) msg = String(j.message);
      } catch (_) {
        // ignore
      }
      alert('? ' + msg);
      return;
    }

    const blob = await resp.blob();
    const cd = resp.headers.get('content-disposition') || '';
    const nameFromHeader = parseContentDispositionFilename(cd);
    const filename = nameFromHeader || guessPptxFilenameFromTitle(lessonTitle);

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 1500);

    try { showToast('Đang tải PPTX...'); } catch (_) {}
  } catch (e) {
    console.warn('export-pptx failed', e);
    alert('? Không thị export PPTX!');
  }
}

// ===== LOAD LESSON DATA =====
async function loadLessonData() {
  try {
    const response = await fetch(`/api/lesson/parse?path=${encodeURIComponent(lessonPath)}`);
    const responseText = await response.text();
    let data = null;
    try {
      data = responseText ? JSON.parse(responseText) : null;
    } catch (_) {
      throw new Error(`Phản hồi không hợp lệ từ máy chủ (${response.status})`);
    }

    if (data.success) {
      lessonTitle = data.title;
      slides = data.slides;
      migratePeergradeCriteriaToRubric(slides);
      ensureSlideIds();
      isDirty = false;
      
      document.getElementById('lessonTitle').value = lessonTitle;
      renderSlidesList();
      
      if (slides.length > 0) {
        selectSlide(0);
      }
    } else {
      alert('? Lỗi: ' + (data?.message || 'Không thể đọc dữ liệu bài giảng'));
      window.location.href = '/lessons.html';
    }
  } catch (error) {
    console.error('Lỗi tải bài giảng:', error);
    alert('? Không thể tải bài giảng!\n' + (error?.message || ''));
    window.location.href = '/lessons.html';
  }
}

function normalizeLessonPathFromUrl(rawPath) {
  let p = String(rawPath || '').trim();
  if (!p) return '';
  for (let i = 0; i < 2; i++) {
    if (!/%[0-9a-f]{2}/i.test(p)) break;
    try {
      const dec = decodeURIComponent(p);
      if (!dec || dec === p) break;
      p = dec;
    } catch (_) {
      break;
    }
  }
  p = p.replace(/\\/g, '/').replace(/^\/+/, '');
  return p;
}

function renderPeergradeEditor(slide) {
  const maxScore = Number(slide?.maxScore) || 10;
  const inputMode = String(slide?.inputMode || 'number');
  return `
    <div class="form-group hint-group">
      <label class="form-label">Chấm điểm bài làm (Peer)</label>
      <div class="input-hint">
        <strong>📝 Cách dùng:</strong> Chỉ nên đặt slide này ngay sau slide <strong>Nộp File</strong> hoặc <strong>Tự Luận</strong>.
        Học sinh sẽ chấm <strong>1 điểm tổng</strong> (1-5 sao → 0-10 điểm) cho bài của bạn bè (không chấm bài của chính mình).
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Thang điểm tải da</label>
        <input type="number" class="form-input" id="peerMaxScore" min="1" max="100" value="${escapeHtml(maxScore)}" oninput="updateSlideData()" />
      </div>
      <div class="form-group">
        <label class="form-label">Cách nhập điểm (học sinh chấm)</label>
        <select class="form-select" id="peerInputMode" onchange="updateSlideData()">
          <option value="number" ${inputMode === 'number' ? 'selected' : ''}>Nhập điểm (sẽ)</option>
          <option value="stars" ${inputMode === 'stars' ? 'selected' : ''}>Chọn sao (1-5 sao → 0-10)</option>
          <option value="slider" ${inputMode === 'slider' ? 'selected' : ''}>Thanh kéo (0-10)</option>
          <option value="popup" ${inputMode === 'popup' ? 'selected' : ''}>Ô chọn nhanh (popup 0-10)</option>
        </select>
      </div>
    </div>
  `;
}

function renderRubricEditor(slide) {
  const criteria = Array.isArray(slide?.criteria)
    ? slide.criteria.map(x => String(x || '').trim()).filter(Boolean)
    : [];
  const criteriaText = criteria.join('\n');
  const inputMode = String(slide?.inputMode || 'stars');

  return `
    <div class="form-group hint-group">
      <label class="form-label">Phiếu chấm điểm (Tiêu chí)</label>
      <div class="input-hint">
        <strong>📝 Cách dùng:</strong> Đểt ngay sau slide <strong>Nộp File</strong> hoặc <strong>Tự Luận</strong>.
        Học sinh chấm theo <strong>nhiều tiêu chí</strong> bằng sao 1-5 (→ 0-10 điểm). Điểm tổng hợp = <strong>trung bình</strong> các tiêu chí.
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Danh sách tiêu chí (Mỗi dòng 1 tiêu chí)</label>
        <textarea class="form-textarea" id="rubricCriteria" rows="6" placeholder="Ví d:\nNội dung\nTrình bày\nSáng tạo" oninput="updateSlideData()">${escapeHtml(criteriaText)}</textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Cách nhập điểm (mới tiêu chí)</label>
        <select class="form-select" id="rubricInputMode" onchange="updateSlideData()">
          <option value="stars" ${inputMode === 'stars' ? 'selected' : ''}>Chọn sao (1-5 sao → 0-10)</option>
          <option value="number" ${inputMode === 'number' ? 'selected' : ''}>Nhập điểm (0-10)</option>
          <option value="slider" ${inputMode === 'slider' ? 'selected' : ''}>Thanh kéo (0-10)</option>
          <option value="popup" ${inputMode === 'popup' ? 'selected' : ''}>Ô chọn nhanh (popup 0-10)</option>
        </select>
      </div>
    </div>
  `;
}

// Tạo thumbnail HTML nhỏ cho slide (dùng trong slide list)
function generateSlideThumbnailHtml(slide) {
  if (!slide || typeof slide !== 'object') return '<div class="slide-thumb"></div>';
  const t = String(slide.type || '');
  const isInfo = t === 'info' || t === 'masterinfor';

  // Slide infor: render miniature of design elements (percentage-based positioning)
  if (isInfo && slide.design && typeof slide.design === 'object') {
    const d = slide.design;
    const sw = (d.stage?.width) || 1920, sh = (d.stage?.height) || 1080;
    const bg = d.background?.color || '#f9f5f5';
    const pages = Array.isArray(d.pages) ? d.pages : [];
    const ap = Math.max(0, Math.min(Number(d.activePage) || 0, pages.length - 1));
    const page = pages[ap];
    const els = (page && Array.isArray(page.elements)) ? page.elements : [];

    let inner = '';
    const pct = (v, base) => (v / base * 100).toFixed(2);
    els.forEach(el => {
      if (!el || typeof el !== 'object') return;
      const x = Number(el.x) || 0, y = Number(el.y) || 0, w = Number(el.w) || 0, h = Number(el.h) || 0;
      if (w <= 0 || h <= 0) return;
      const s = el.style || {};
      const elBg = s.bg || 'transparent';
      const stroke = s.stroke || 'transparent';
      const sw2 = Number(s.strokeWidth) || 0;
      const pos = `left:${pct(x, sw)}%;top:${pct(y, sh)}%;width:${pct(w, sw)}%;height:${pct(h, sh)}%;`;
      const border = sw2 > 0 ? `border:1px solid ${stroke};` : '';
      const br = Number(s.borderRadius) ? `border-radius:${Math.min(4, Number(s.borderRadius) / 10)}px;` : '';

      if (el.type === 'text') {
        const color = s.color || '#1e293b';
        const rawText = stripHtmlToText(el.html || '').trim();
        const shortText = rawText.length > 30 ? rawText.slice(0, 29) + '…' : rawText;
        const fs = Math.max(4, Math.min(7, Math.round(h / sh * 80)));
        const fw = (s.fontSize && s.fontSize >= 60) ? 'font-weight:700;' : '';
        inner += `<div class="slide-thumb-el thumb-text" style="${pos}font-size:${fs}px;color:${color};background:${elBg};${border}${br}${fw}overflow:hidden;">${escapeHtml(shortText)}</div>`;
      } else if (el.type === 'image') {
        const src = el.src || '';
        const imgHtml = src ? `<img src="${escapeHtml(src)}" loading="lazy">` : '🖼';
        inner += `<div class="slide-thumb-el thumb-image" style="${pos}background:${elBg === 'transparent' ? '#e2e8f0' : elBg};${border}${br}font-size:8px;color:#94a3b8;">${imgHtml}</div>`;
      } else if (el.type === 'shape') {
        inner += `<div class="slide-thumb-el" style="${pos}background:${elBg || '#e2e8f0'};${border}${br}"></div>`;
      } else if (el.type === 'question') {
        inner += `<div class="slide-thumb-el" style="${pos}background:#1e293b;border-radius:4px;${border}"></div>`;
      }
    });

    // Hiện icon loại câu hỏi nếu có bundle
    let qIcon = '';
    const hasQ = els.some(e => e.style && e.style._qRole === 'prompt');
    if (hasQ) {
      const qType = (els.find(e => e.style?._qRole === 'prompt')?.style?._qType) || '';
      const icons = { choice: '📋', multiple: '☑️', boolean: '✅', fillblank: '✏️', sort: '🔢', ghepnoi: '🔗', essay: '📝', upload: '📎' };
      qIcon = `<span class="slide-thumb-q-icon">${icons[qType] || '❓'}</span>`;
    }

    return `<div class="slide-thumb" style="background:${escapeHtml(bg)};">${inner}${qIcon}</div>`;
  }

  // Question slides: icon-based thumbnail
  const typeIcons = { choice: '📋', multiple: '☑️', boolean: '✅', fill: '✏️', fillkeotha: '✏️', sort: '🔢', sapxepcau: '🔢', ghepnoi: '🔗', essay: '📝', upload: '📎', mindmap: '🧠', master: '🎮', mastermedia: '🎬', peergrade: '⭐', rubric: '⭐', binhchonsao: '⭐', quantam: '📊' };
  const icon = typeIcons[t] || '📄';
  const text = getTextSnippet(slide.text || '', 50) || '';
  return `<div class="slide-thumb" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;"><span style="font-size:18px;">${icon}</span>${text ? `<span style="font-size:8px;color:#64748b;text-align:center;overflow:hidden;max-height:20px;padding:0 4px;">${escapeHtml(text)}</span>` : ''}</div>`;
}

// ===== RENDER SLIDES LIST =====
function renderSlidesList() {
  const slidesList = document.getElementById('slidesList');
  
  if (slides.length === 0) {
    slidesList.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">✅</div>
        <p>Chưa có slide nào</p>
        <div class="empty-state-actions">
          <button class="btn-add-slide" onclick="addNewSlide()">➕ Tạo slide đầu tiên</button>
        </div>
      </div>
    `;

    if (window.SlideActionsPopup?.hide) window.SlideActionsPopup.hide();
    return;
  }

  const offset = (lessonTitle && String(lessonTitle).trim()) ? 2 : 1;
  const getPresenterSlideNumber = (i) => Number.isInteger(i) ? (i + offset) : null;

  const items = buildSlidesTreeViewItems();
  slidesList.innerHTML = items.map(({ index, depth, pageIndex }) => {
    const slide = slides[index];
    const rawTypeLabel = questionTypes.find(t => t.value === slide.type)?.label || slide.type;
    const isPageItem = Number.isFinite(Number(pageIndex));
    const pi = isPageItem ? Number(pageIndex) : -1;

    let isActive = '';
    if (!isPageItem) {
      isActive = index === currentSlideIndex ? 'active' : '';
    } else {
      if (index === currentSlideIndex && (String(slide?.type || '') === 'info' || String(slide?.type || '') === 'masterinfor')) {
        const d = (slide && typeof slide === 'object') ? (slide.design && typeof slide.design === 'object' ? slide.design : null) : null;
        const ap = Number.isFinite(Number(d.activePage)) ? Number(d.activePage) : 0;
        isActive = (ap === pi) ? 'active' : '';
      }
    }
    let depthValue = Number(depth) || 0;
    // UX: only 2 levels (parent + child)
    depthValue = Math.max(0, Math.min(1, depthValue));
    let isChild = depthValue ? 'child' : '';
    const isMaster = isAnyMasterLikeSlide(slide) ? 'master' : '';
    const t0 = String(slide?.type || '');
    const masterTypeClass = (t0 === 'master')
      ? 'master-type-master'
      : (t0 === 'masterinfor')
        ? 'master-type-masterinfor'
        : (isSlideInforMasterSlide(slide) ? 'master-type-slimaster' : '');
    const slideSnippet = getTextSnippet(slide.text || 'Nội dung slide');
    const slideTooltip = (stripHtmlToText(slide.text || '') || '').trim() || 'Nội dung slide';
    const numLabel = String(index + 1);

    let typeLabel = rawTypeLabel;
    if (String(slide?.type || '') === 'peergrade' || String(slide?.type || '') === 'rubric') {
      const prev = (index > 0) ? slides[index - 1] : null;
      const prevType = String(prev.type || '');
      const prevPresenter = getPresenterSlideNumber(index - 1);
      const explicitTarget = Number(slide?.peerTargetSlideNumber);
      const targetPresenter = Number.isFinite(explicitTarget) ? explicitTarget : prevPresenter;
      typeLabel = `? ${rawTypeLabel}${Number.isFinite(targetPresenter) ? ` • Slide ${targetPresenter}` : ''}`;

      // Shrink/indent when it is placed right after an upload/essay slide
      const isUnderPrev = (prevType === 'upload' || prevType === 'essay')
        && Number.isFinite(Number(prevPresenter));
      if (isUnderPrev) {
        depthValue = Math.max(depthValue, 1);
        isChild = 'child';
      }
    }

    let masterToggleHtml = '';
    if (isAnyMasterLikeSlide(slide) && slide?.id) {
      const mid = String(slide.id);
      const childCount = getChildIndicesForMasterId(mid).length;
      if (childCount > 0) {
        const collapsed = collapsedMasterIds.has(mid);
        masterToggleHtml = `
          <div class="slide-toggle" title="${collapsed ? 'mở slide con' : 'Thu slide con'}" onclick="toggleMasterCollapse('${escapeHtml(mid)}', event)">
            ${collapsed ? '▶' : '▼'}
            <span class="slide-toggle-count">${childCount}</span>
          </div>
        `;
      }
    }

    if (isPageItem) {
      const pageLabel = `Trang ${pi + 1}`;
      const actions = `
        <div class="slide-item-actions" aria-label="Thao tác">
          <button type="button" class="sia-btn" title="Thêm trang dưới" onclick="onSlideItemAction(event, 'add', ${index}, ${pi})">➕</button>
          <button type="button" class="sia-btn" title="Sao chép trang" onclick="onSlideItemAction(event, 'copy', ${index}, ${pi})">📋</button>
          <button type="button" class="sia-btn sia-btn-danger" title="Xóa trang" onclick="onSlideItemAction(event, 'delete', ${index}, ${pi})">🗑️</button>
        </div>
      `;
      const pageThumb = generateSlideThumbnailHtml(slide);
      return `
        <div class="slide-item ${isActive} ${isChild} info-page" draggable="false" data-slide-index="${index}" data-page-index="${pi}" style="--child-indent:${depthValue};"
          onclick="selectSlideInforPageFromList(${index}, ${pi})">
          ${pageThumb}
          <div class="slide-header"><div class="slide-number">${numLabel}</div><div class="slide-type">${pageLabel}</div></div>
          ${actions}
        </div>
      `;
    }

    const t1 = String(slide?.type || '');
    const isInfo = t1 === 'info';
    const isMaster2 = t1 === 'master' || t1 === 'mastermedia';
    const isGrading = t1 === 'peergrade' || t1 === 'rubric';
    const canChild = isMaster2 || t1 === 'masterinfor';
    const canGrade = t1 === 'essay' || t1 === 'upload';
    const questionChildTypes = new Set(['choice', 'multiple', 'boolean', 'fill', 'fillkeotha', 'ghepnoi', 'sort', 'sapxepcau']);
    const canJoinMaster = questionChildTypes.has(t1) && !slide.parentMasterId && getMasterSlides().length > 0;
    const actions = `
      <div class="slide-item-actions" aria-label="Thao tác">
        ${canGrade ? `<button type="button" class="sia-btn" title="Chấm điểm" onclick="onSlideItemAction(event, 'grade', ${index}, -1)">✏️</button>` : ''}
        ${canJoinMaster ? `<button type="button" class="sia-btn sia-btn-join" title="Làm con slide Master trò chơi" onclick="onSlideItemAction(event, 'join-master', ${index}, -1)">🎮</button>` : ''}
        ${isGrading ? '' : `<button type="button" class="sia-btn" title="Thêm slide dưới" onclick="onSlideItemAction(event, 'add', ${index}, -1)">➕</button>`}
        ${canChild ? `<button type="button" class="sia-btn" title="Thêm slide con" onclick="onSlideItemAction(event, 'add-child', ${index}, -1)">➕</button>` : ''}
        ${isGrading ? '' : `<button type="button" class="sia-btn" title="Sao chép slide" onclick="onSlideItemAction(event, 'copy', ${index}, -1)">📋</button>`}
        <button type="button" class="sia-btn sia-btn-danger" title="Xóa slide" onclick="onSlideItemAction(event, 'delete', ${index}, -1)">🗑️</button>
      </div>
    `;

    // Nếu slide info có chứa câu hỏi → hiển thị tên loại câu hỏi thay vì "Slide infor"
    let displayTypeLabel = typeLabel;
    if ((t1 === 'info' || t1 === 'masterinfor') && slide.design && typeof slide.design === 'object') {
      const _d = slide.design;
      const _pages = Array.isArray(_d.pages) ? _d.pages : [];
      const _ap = Math.max(0, Math.min(Number(_d.activePage) || 0, _pages.length - 1));
      const _pg = _pages[_ap];
      const _els = (_pg && Array.isArray(_pg.elements)) ? _pg.elements : [];
      const _prompt = _els.find(e => e.style && e.style._qRole === 'prompt');
      if (_prompt && _prompt.style._qType) {
        const _qt = String(_prompt.style._qType);
        const _qLabel = questionTypes.find(qt => qt.value === _qt)?.label;
        if (_qLabel) displayTypeLabel = _qLabel;
      }
    }

    const slideThumb = generateSlideThumbnailHtml(slide);
    return `
      <div class="slide-item ${isActive} ${isChild} ${isMaster} ${masterTypeClass}" draggable="true" data-slide-index="${index}" style="--child-indent:${depthValue};"
        onclick="selectSlideFromList(${index})"
        ondragstart="slideDragStart(event, ${index})"
        ondragover="slideDragOver(event, ${index})"
        ondrop="slideDrop(event, ${index})"
        ondragend="slideDragEnd(event)">
        ${masterToggleHtml}
        ${slideThumb}
        <div class="slide-header"><div class="slide-number">${numLabel}</div><div class="slide-type">${escapeHtml(displayTypeLabel)}</div></div>
        ${actions}
      </div>
    `;
  }).join('');
}

// Inline actions (bottom-right icons) for slide items
function onSlideItemAction(ev, action, slideIndex, pageIndex) {
  try {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
    }
  } catch {}

  const si = Number(slideIndex);
  const pi = Number(pageIndex);
  if (!Number.isFinite(si) || si < 0 || si >= slides.length) return;

  const a = String(action || '');
  const isPage = Number.isFinite(pi) && pi >= 0;

  // IMPORTANT: For popups, do not change selection first (selection rerenders list and detaches the anchor).
  if (a === 'delete') {
    const anchorBtn = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
    openInlineDeleteConfirm(anchorBtn, !!isPage, { isPage: !!isPage, slideIndex: si, pageIndex: isPage ? pi : -1 });
    return;
  }

  if (a === 'grade') {
    const anchorBtn = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
    openInlineGradeMenu(anchorBtn, si);
    return;
  }

  if (isPage) {
    // Ensure selection and active page are correct
    if (currentSlideIndex !== si) selectSlide(si);
    setSlideListSelection({ kind: 'infoPage', slideIndex: si, pageIndex: pi });
    setSlideInforActivePage(si, pi);
  } else {
    selectSlideFromList(si);
    setSlideListSelection({ kind: 'slide', slideIndex: si, pageIndex: -1 });
  }

  if (a === 'add') {
    addNewSlide();
    return;
  }

  if (a === 'copy') {
    copyCurrentSlideBelow();
    return;
  }

  if (a === 'join-master') {
    const anchorBtn = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
    openJoinMasterMenu(anchorBtn, si, ev);
    return;
  }

  if (a === 'add-child') {
    const anchorBtn = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
    const s = (Number.isFinite(Number(si)) && slides[si]) ? slides[si] : null;
    if (String(s.type || '') === 'master' || String(s.type || '') === 'masterinfor' || String(s.type || '') === 'mastermedia') {
      openInlineChildTypeMenu(anchorBtn, si, ev);
      return;
    }
    addChildSlideForIndex(si);
    return;
  }
}

// Menu chọn Master trò chơi để gán slide làm con
let __joinMasterMenuEl = null;
function openJoinMasterMenu(anchorBtn, slideIndex, ev) {
  if (__joinMasterMenuEl) { __joinMasterMenuEl.remove(); __joinMasterMenuEl = null; }
  const masters = getMasterSlides();
  if (!masters.length) return;
  const si = Number(slideIndex);

  const el = document.createElement('div');
  el.className = 'sap-confirm';
  el.style.cssText = 'position:fixed;z-index:99999;max-width:300px;min-width:200px;';
  el.innerHTML = `<div class="sap-confirm-title">Chọn Master trò chơi</div>
    <div class="sap-confirm-msg" style="font-size:11px;opacity:0.9;margin-top:6px;">Gán slide này làm con của Master nào?</div>
    <div class="sap-confirm-actions" style="gap:6px;margin-top:10px;align-items:stretch;"></div>`;
  const actionsDiv = el.querySelector('.sap-confirm-actions');
  masters.forEach((m, idx) => {
    const masterIdx = slides.indexOf(m);
    const label = getTextSnippet(m.text || `Master #${masterIdx + 1}`, 40) || `Master #${masterIdx + 1}`;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sap-confirm-btn';
    b.style.cssText = 'padding:8px 10px;text-align:left;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    b.textContent = `🎮 ${label}`;
    b.onclick = () => {
      const slide = slides[si];
      if (slide && m.id) {
        slide.parentMasterId = String(m.id);
        isDirty = true;
        renderSlidesList();
      }
      el.remove();
      __joinMasterMenuEl = null;
    };
    actionsDiv.appendChild(b);
  });

  // Nút bỏ gán (nếu đã gán)
  const slide = slides[si];
  if (slide && slide.parentMasterId) {
    const bRemove = document.createElement('button');
    bRemove.type = 'button';
    bRemove.className = 'sap-confirm-btn';
    bRemove.style.cssText = 'padding:8px 10px;text-align:center;font-size:12px;font-weight:600;color:#dc2626;border-color:#fca5a5;';
    bRemove.textContent = '✕ Bỏ gán khỏi Master';
    bRemove.onclick = () => {
      slide.parentMasterId = undefined;
      isDirty = true;
      renderSlidesList();
      el.remove();
      __joinMasterMenuEl = null;
    };
    actionsDiv.appendChild(bRemove);
  }

  document.body.appendChild(el);
  __joinMasterMenuEl = el;

  // Position
  const point = ev && Number.isFinite(ev.clientX) ? { x: ev.clientX, y: ev.clientY } : null;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = 10, top = 10;
  if (point) { left = point.x + 12; top = point.y + 12; }
  else if (anchorBtn && anchorBtn.getBoundingClientRect) { const r = anchorBtn.getBoundingClientRect(); left = r.right + 8; top = r.top; }
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  requestAnimationFrame(() => {
    const cr = el.getBoundingClientRect();
    if (cr.right > vw - 10) el.style.left = Math.max(10, vw - cr.width - 10) + 'px';
    if (cr.bottom > vh - 10) el.style.top = Math.max(10, vh - cr.height - 10) + 'px';
  });

  const closeH = (e) => { if (el.parentNode && !el.contains(e.target)) { el.remove(); __joinMasterMenuEl = null; document.removeEventListener('mousedown', closeH); } };
  setTimeout(() => document.addEventListener('mousedown', closeH), 50);
}

function insertMasterChildSlideWithType(masterIndex, childTypeRaw) {
  const i = Number(masterIndex);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return false;
  const master = slides[i];
  if (!master || String(master.type || '') !== 'master') return false;
  const mid = master?.id ? String(master.id) : '';
  if (!mid) return false;

  const ct = String(childTypeRaw || '').trim();
  if (!ct) return false;
  if (ct === 'master' || ct === 'masterinfor' || ct === 'peergrade' || ct === 'rubric') return false;

  // Insert after the whole subtree to avoid splitting nested blocks.
  const desc = getDescendantIndicesForParentId(mid);
  const last = desc.length ? Math.max(...desc) : i;
  const insertAt = Math.min(slides.length, last + 1);

  const newSlide = {
    id: generateSlideId(),
    type: 'info',
    text: '',
    parentMasterId: mid
  };
  try { ensureSlideInforDesign(newSlide); } catch (_) {}

  slides.splice(insertAt, 0, newSlide);
  selectSlide(insertAt);

  // Chèn câu hỏi vào canvas slide infor (dùng cùng logic với "Chèn câu hỏi vào slide")
  try {
    const insertFns = window.SlideInfor?._questionInsert;
    if (insertFns) {
      const design = newSlide.design;
      const activePage = design.pages[design.activePage || 0];
      if (!Array.isArray(activePage.elements)) activePage.elements = [];
      design.elements = activePage.elements;
      const ctx = {
        design,
        add(type, opts) {
          const id = 'el_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
          const box = opts?.box || {};
          const el = { id, type, x: box.x || 0, y: box.y || 0, w: box.w || 100, h: box.h || 100, style: {} };
          if (type === 'text') el.html = '';
          if (type === 'image') el.src = '';
          if (type === 'question') { el.questionType = opts?.questionType || ''; }
          design.elements.push(el);
          return id;
        },
        notifyUiChanged() {}
      };
      if ((ct === 'choice' || ct === 'multiple') && insertFns.choice) insertFns.choice(ctx, ct);
      else if (ct === 'boolean' && insertFns.boolean) insertFns.boolean(ctx);
      else if ((ct === 'sort' || ct === 'sapxepcau') && insertFns.sort) insertFns.sort(ctx);
      else if ((ct === 'fill' || ct === 'fillkeotha' || ct === 'fillblank') && insertFns.fillblank) insertFns.fillblank(ctx);
      else if (insertFns.other) insertFns.other(ctx, ct);
      // Đồng bộ elements về page
      activePage.elements = design.elements;
      delete design.elements;
    } else {
      // Fallback: đổi type nếu không có insert functions
      tryChangeCurrentSlideType(ct, { uiRevert: null });
    }
  } catch {}

  // Ensure it remains attached to the master.
  try {
    const cur = slides[insertAt];
    if (cur && typeof cur === 'object') cur.parentMasterId = mid;
  } catch {}

  isDirty = true;
  return true;
}

function getPreviewMediaCurrentTimeSec() {
  try {
    const root = document.getElementById('previewContent') || document;
    const els = Array.from(root.querySelectorAll('video,audio'));
    if (!els.length) return 0;
    const playing = els.find((m) => {
      try { return !m.paused && !m.ended; } catch { return false; }
    });
    const m = playing || els[0];
    const t = Number(m?.currentTime || 0);
    return Number.isFinite(t) ? Math.max(0, t) : 0;
  } catch {
    return 0;
  }
}

function insertMasterMediaChildSlideWithType(masterMediaIndex, childTypeRaw) {
  const i = Number(masterMediaIndex);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return false;
  const master = slides[i];
  if (!master || String(master.type || '') !== 'mastermedia') return false;

  if (!master.id) master.id = generateSlideId();
  const mid = master?.id ? String(master.id) : '';
  if (!mid) return false;

  const ct = String(childTypeRaw || '').trim();
  if (!ct) return false;
  if (ct === 'master' || ct === 'masterinfor' || ct === 'mastermedia' || ct === 'peergrade' || ct === 'rubric' || ct === 'content' || ct === 'info' || ct === 'mindmap') return false;

  const timeSec = (arguments.length >= 3 && arguments[2] && Number.isFinite(Number(arguments[2].timeSec)))
    ? Number(arguments[2].timeSec)
    : getPreviewMediaCurrentTimeSec();

  // Insert after the whole subtree to avoid splitting nested blocks.
  const desc = getDescendantIndicesForParentId(mid);
  const last = desc.length ? Math.max(...desc) : i;
  const insertAt = Math.min(slides.length, last + 1);

  const newSlide = {
    id: generateSlideId(),
    type: ct,
    text: '',
    parentMasterId: mid,
    timeSec: Math.round(Math.max(0, timeSec) * 10) / 10,
    points: 1
  };

  slides.splice(insertAt, 0, newSlide);
  selectSlide(insertAt);

  // Initialize as requested type using existing template logic.
  try { tryChangeCurrentSlideType(ct, { uiRevert: null }); } catch {}

  // Ensure it remains attached to the master + keep timeSec.
  try {
    const cur = slides[insertAt];
    if (cur && typeof cur === 'object') {
      cur.parentMasterId = mid;
      if (!Number.isFinite(Number(cur.timeSec))) cur.timeSec = newSlide.timeSec;
    }
  } catch {}

  isDirty = true;
  return true;
}

// ===== Mastermedia preview timeline (Visual Editor) =====
let __veMastermediaTimelineTimer = 0;

function veDeepClone(obj) {
  try {
    if (typeof structuredClone === 'function') return structuredClone(obj);
  } catch {}
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    try { return { ...(obj || {}) }; } catch { return {}; }
  }
}

function veIsQuizQuestionType(t) {
  const type = String(t || '').trim().toLowerCase();
  return type === 'choice' || type === 'multiple' || type === 'boolean' || type === 'fill';
}

function vePickQuestionTemplates() {
  try {
    const out = [];
    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      if (!s || typeof s !== 'object') continue;
      if (!veIsQuizQuestionType(s.type)) continue;
      const text = String(s.text || '').trim();
      out.push({ index: i, slide: s, text });
    }
    return out;
  } catch {
    return [];
  }
}

function veInsertMastermediaChildFromTemplate(masterMediaIndex, templateIndex, opts) {
  const mi = Number(masterMediaIndex);
  const ti = Number(templateIndex);
  if (!Number.isFinite(mi) || mi < 0 || mi >= slides.length) return false;
  if (!Number.isFinite(ti) || ti < 0 || ti >= slides.length) return false;

  const master = slides[mi];
  const tmpl = slides[ti];
  if (!master || String(master.type || '') !== 'mastermedia') return false;
  if (!tmpl || typeof tmpl !== 'object' || !veIsQuizQuestionType(tmpl.type)) return false;

  if (!master.id) master.id = generateSlideId();
  const mid = master?.id ? String(master.id) : '';
  if (!mid) return false;

  const timeSec = (opts && Number.isFinite(Number(opts.timeSec)))
    ? Number(opts.timeSec)
    : getPreviewMediaCurrentTimeSec();

  // Insert after subtree (keep children grouped under master)
  const desc = getDescendantIndicesForParentId(mid);
  const last = desc.length ? Math.max(...desc) : mi;
  const insertAt = Math.min(slides.length, last + 1);

  const child = veDeepClone(tmpl);
  child.id = generateSlideId();
  child.parentMasterId = mid;
  child.timeSec = Math.round(Math.max(0, Number(timeSec)) * 10) / 10;
  if (!Number.isFinite(Number(child.points)) || Number(child.points) <= 0) child.points = 1;

  slides.splice(insertAt, 0, child);
  selectSlide(insertAt);
  isDirty = true;
  return true;
}

function openVeQuestionPickPopup(masterMediaIndex, timeSec) {
  try {
    // Build list
    const items = vePickQuestionTemplates();

    // Create overlay
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.zIndex = '10050';
    overlay.style.background = 'rgba(15, 23, 42, 0.35)';
    overlay.style.backdropFilter = 'blur(6px)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.padding = '14px';

    const dialog = document.createElement('div');
    dialog.style.width = 'min(720px, 94vw)';
    dialog.style.maxHeight = 'min(78vh, 720px)';
    dialog.style.overflow = 'hidden';
    dialog.style.background = '#fff';
    dialog.style.borderRadius = '14px';
    dialog.style.border = '1px solid rgba(226,232,240,0.9)';
    dialog.style.boxShadow = '0 18px 60px rgba(0,0,0,0.25)';

    dialog.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(226,232,240,0.9);background:rgba(15,23,42,0.04)">
        <div style="font-weight:900;color:#0f172a;">Chọn câu hỏi để chèn vào timeline</div>
        <button type="button" id="vePickQClose" style="border:0;border-radius:10px;padding:8px 10px;font-weight:900;background:#e2e8f0;cursor:pointer;">Đóng</button>
      </div>
      <div style="padding:12px 14px; overflow:auto; max-height:min(64vh, 620px);">
        <div style="font-weight:900;color:#0f172a;margin-bottom:10px;">Mục: ${veFmtTime(timeSec)} (${Number(timeSec).toFixed(1)}s)</div>
        <div style="font-size:12px;color:#475569;font-weight:700;margin-bottom:10px;">Chọn 1 câu hỏi có sẵn. Sau khi chọn, hệ thống sẽ tạo slide con của mastermedia với đúng mốc thời gian này.</div>
        <div id="vePickQList" style="display:flex;flex-direction:column;gap:8px;"></div>
      </div>
      <div style="display:flex;gap:10px;padding:12px 14px;border-top:1px solid rgba(226,232,240,0.9);">
        <button type="button" id="vePickQCancel" style="flex:1;border:0;border-radius:12px;padding:10px 12px;font-weight:900;background:#e2e8f0;cursor:pointer;">Hủy</button>
      </div>
    `;

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    const close = () => { try { overlay.remove(); } catch {} };
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    dialog.querySelector('#vePickQClose')?.addEventListener('click', close);
    dialog.querySelector('#vePickQCancel')?.addEventListener('click', close);

    const listHost = dialog.querySelector('#vePickQList');
    if (!listHost) return;

    if (!items.length) {
      listHost.innerHTML = '<div style="font-size:12px;color:#475569;font-weight:800;">Chưa có câu hỏi mẫu nào (choice/multiple/boolean/fill) để chọn.</div>';
      return;
    }

    items.forEach((it) => {
      const s = it.slide;
      const type = String(s.type || '');
      const text = String(s.text || '').trim() || '(Không có nội dung)';
      const shortText = text.length > 140 ? text.slice(0, 140) + '…' : text;
      const pts = Number(s.points);
      const ptsLabel = (Number.isFinite(pts) && pts > 0) ? `${pts}d` : '1d';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.textAlign = 'left';
      btn.style.border = '1px solid rgba(148,163,184,0.55)';
      btn.style.borderRadius = '12px';
      btn.style.padding = '10px 12px';
      btn.style.background = '#fff';
      btn.style.cursor = 'pointer';
      btn.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">
          <div style="min-width:0;">
            <div style="font-weight:900;color:#0f172a;">${escapeHtml(type)} <span style=\"font-size:12px;color:#64748b;font-weight:800;\">• #${it.index + 1}</span></div>
            <div style="font-size:12px;color:#475569;font-weight:700;margin-top:4px;">${escapeHtml(shortText)}</div>
          </div>
          <div style="font-weight:900;color:#0f172a;white-space:nowrap;">${escapeHtml(ptsLabel)}</div>
        </div>`;
      btn.addEventListener('click', () => {
        try {
          const ok = veInsertMastermediaChildFromTemplate(masterMediaIndex, it.index, { timeSec });
          if (!ok) {
            try { showToast('Không thđể chèn câu hỏi vào timeline'); } catch {}
            return;
          }
          try { updateSlideData(); } catch {}
          try { showToast('Đã chèn câu hỏi vào timeline'); } catch {}
          close();
        } catch {
          try { showToast('Không thđể chèn câu hỏi vào timeline'); } catch {}
        }
      });
      listHost.appendChild(btn);
    });
  } catch (e) {
    console.warn('openVeQuestionPickPopup failed', e);
  }
}

function ensureVeMastermediaTimelineStyles() {
  if (document.getElementById('veMastermediaTimelineStyles')) return;
  const style = document.createElement('style');
  style.id = 'veMastermediaTimelineStyles';
  style.textContent = `
    .ve-mq-timeline-wrap{margin-top:10px}
    .ve-mq-timeline{position:relative;height:10px;border-radius:999px;background:rgba(148,163,184,0.35);overflow:hidden;cursor:pointer}
    .ve-mq-timeline-progress{position:absolute;inset:0 auto 0 0;width:0%;background:rgba(16,185,129,0.75)}
    .ve-mq-timeline-markers{position:absolute;inset:0}
    .ve-mq-timeline-marker{position:absolute;top:0;width:2px;height:100%;background:rgba(15,23,42,0.8);opacity:.85}
    .ve-mq-timeline-label{margin-top:6px;font-size:12px;color:#475569;font-weight:800}

    .ve-mq-timeline-addbtn{position:absolute;top:50%;transform:translate(-50%,-50%);z-index:3;border:2px solid rgba(234,88,12,0.65);background:rgba(253,186,116,0.95);color:#0f172a;border-radius:999px;padding:8px 14px;font-weight:900;cursor:pointer;white-space:nowrap;box-shadow:0 10px 24px rgba(15,23,42,0.18)}
    .ve-mq-timeline-addbtn:active{transform:translate(-50%,-50%) scale(0.98)}
    .ve-mq-timeline-addbtn[disabled]{opacity:.65;cursor:not-allowed}
  `;
  document.head.appendChild(style);
}

function veFmtTime(t) {
  const s = Number(t);
  if (!Number.isFinite(s) || s < 0) return '00:00.0';
  const mm = Math.floor(s / 60);
  const ss = s - mm * 60;
  return `${String(mm).padStart(2, '0')}:${ss.toFixed(1).padStart(4, '0')}`;
}

function mountVeMastermediaTimeline(slide, previewRoot) {
  try {
    if (!previewRoot) return null;
    if (!slide || String(slide.type || '') !== 'mastermedia') return null;

    const media = previewRoot.querySelector('video,audio');
    if (!media) return null;

    const mediaBlock = (media && typeof media.closest === 'function') ? (media.closest('.preview-media') || null) : null;
    const insertAfterEl = mediaBlock || media;

    ensureVeMastermediaTimelineStyles();

    let wrap = previewRoot.querySelector('#veMastermediaTimelineWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'veMastermediaTimelineWrap';
      wrap.className = 've-mq-timeline-wrap';
      wrap.innerHTML = `
        <div class="ve-mq-timeline" id="veMastermediaTimelineBar" title="Click để thêm câu hỏi tải vị trí này">
          <div class="ve-mq-timeline-progress" id="veMastermediaTimelineProgress"></div>
          <div class="ve-mq-timeline-markers" id="veMastermediaTimelineMarkers"></div>
          <button type="button" id="veMastermediaAddQBtn" class="ve-mq-timeline-addbtn" title="Thêm câu hỏi tải thỏi điểm đang phát">+ Lảnh hỏi</button>
        </div>
        <div class="ve-mq-timeline-label" id="veMastermediaTimelineLabel"></div>
      `;
    }

    // Ensure it sits right below the media block so it's always visible.
    try {
      const p = insertAfterEl && insertAfterEl.parentElement ? insertAfterEl.parentElement : null;
      if (p) {
        if (wrap.parentElement !== p) {
          try { wrap.remove(); } catch {}
          p.insertBefore(wrap, insertAfterEl.nextSibling);
        } else {
          // Keep order: right after media
          if (wrap.previousSibling !== insertAfterEl) {
            try { wrap.remove(); } catch {}
            p.insertBefore(wrap, insertAfterEl.nextSibling);
          }
        }
      } else {
        if (!wrap.isConnected) previewRoot.appendChild(wrap);
      }
    } catch {
      try { if (!wrap.isConnected) previewRoot.appendChild(wrap); } catch {}
    }

    const bar = wrap.querySelector('#veMastermediaTimelineBar');
    if (bar && !bar.dataset.veBound) {
      bar.dataset.veBound = '1';
      bar.addEventListener('click', (ev) => {
        try {
          // If click is on the add button, let button handler run.
          try {
            const t = ev && ev.target && ev.target.closest ? ev.target.closest('#veMastermediaAddQBtn') : null;
            if (t) return;
          } catch {}

          const dur = Number(media.duration || 0);
          const cur = Number(media.currentTime || 0);
          const rect = bar.getBoundingClientRect();
          const x = Number(ev.clientX) - Number(rect.left);
          const ratio = (rect.width > 0) ? Math.max(0, Math.min(1, x / rect.width)) : 0;
          const t = (Number.isFinite(dur) && dur > 0) ? (ratio * dur) : cur;
          const timeSec = Math.round(Math.max(0, Number(t)) * 10) / 10;

          openVeQuestionPickPopup(Number(currentSlideIndex), timeSec);
        } catch (e) {
          console.warn('timeline click failed', e);
        }
      });
    }

    const addBtn = wrap.querySelector('#veMastermediaAddQBtn');
    if (addBtn && !addBtn.dataset.veBound) {
      addBtn.dataset.veBound = '1';
      addBtn.addEventListener('click', (ev) => {
        try {
          ev.preventDefault();
          ev.stopPropagation?.();
          const t = Math.round(Math.max(0, Number(media.currentTime || 0)) * 10) / 10;
          openVeQuestionPickPopup(Number(currentSlideIndex), t);
        } catch (e) {
          console.warn('add question (timeline button) failed', e);
        }
      });
    }

    return wrap;
  } catch {
    return null;
  }
}

function updateVeMastermediaTimeline(slide, previewRoot) {
  try {
    const wrap = previewRoot ? previewRoot.querySelector('#veMastermediaTimelineWrap') : null;
    if (!wrap) return;
    const progressEl = wrap.querySelector('#veMastermediaTimelineProgress');
    const markersEl = wrap.querySelector('#veMastermediaTimelineMarkers');
    const labelEl = wrap.querySelector('#veMastermediaTimelineLabel');
    const addBtn = wrap.querySelector('#veMastermediaAddQBtn');
    const bar = wrap.querySelector('#veMastermediaTimelineBar');

    const media = previewRoot.querySelector('video,audio');
    const cur = media ? Number(media.currentTime || 0) : 0;
    const dur = media ? Number(media.duration || 0) : 0;

    // Position the add button on the timeline according to current progress
    try {
      if (addBtn && bar) {
        addBtn.disabled = !media;
        const pct = (Number.isFinite(dur) && dur > 0)
          ? Math.max(0, Math.min(1, cur / dur)) * 100
          : 0;
        // keep within bar bounds
        const minPct = 0;
        const maxPct = 100;
        addBtn.style.left = `${Math.max(minPct, Math.min(maxPct, pct)).toFixed(2)}%`;
      }
    } catch {}

    const pct = (Number.isFinite(dur) && dur > 0) ? (Math.max(0, Math.min(1, cur / dur)) * 100) : 0;
    if (progressEl) progressEl.style.width = `${pct}%`;
    if (labelEl) {
      labelEl.textContent = (Number.isFinite(dur) && dur > 0)
        ? `Timeline: ${veFmtTime(cur)} / ${veFmtTime(dur)} (click hoặc bấm nút để thêm câu hỏi)`
        : `Timeline: ${veFmtTime(cur)} (click hoặc bấm nút để thêm câu hỏi)`;
    }

    // Markers from child slides
    if (markersEl) {
      markersEl.innerHTML = '';
      const mid = slide && slide.id ? String(slide.id) : '';
      if (mid) {
        const children = slides
          .filter(s => s && typeof s === 'object' && s.parentMasterId && String(s.parentMasterId) === mid)
          .filter(s => Number.isFinite(Number(s.timeSec)) && Number(s.timeSec) >= 0);
        children.forEach((c) => {
          const t = Number(c.timeSec);
          if (!Number.isFinite(dur) || dur <= 0) return;
          const x = Math.max(0, Math.min(1, t / dur));
          const m = document.createElement('div');
          m.className = 've-mq-timeline-marker';
          m.style.left = `${(x * 100).toFixed(4)}%`;
          m.title = `${veFmtTime(t)} • ${String(c.type || '')}`;
          markersEl.appendChild(m);
        });
      }
    }
  } catch {}
}

function stopVeMastermediaTimeline() {
  if (__veMastermediaTimelineTimer) {
    try { clearInterval(__veMastermediaTimelineTimer); } catch {}
    __veMastermediaTimelineTimer = 0;
  }

  // Stop the module UI (if present)
  try {
    if (window.VeMastermediaTimeline && typeof window.VeMastermediaTimeline.stop === 'function') {
      const previewRoot = document.getElementById('previewContent') || document;
      window.VeMastermediaTimeline.stop(previewRoot);
    }
  } catch {}

  // Also remove the timeline UI so it can't get stranded.
  try {
    const wrap = document.getElementById('veMastermediaTimelineWrap');
    if (wrap && wrap.parentElement) wrap.parentElement.removeChild(wrap);
  } catch {}
}

function insertMasterInforChildSlideWithType(masterInforIndex, childTypeRaw) {
  const i = Number(masterInforIndex);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return false;
  const s = slides[i];
  if (!s || String(s.type || '') !== 'masterinfor') return false;
  const ct = String(childTypeRaw || '').trim();
  if (!ct) return false;

  // Use the existing SlideInfor-master child insertion logic (keeps design.sliMaster.children in sync).
  if (currentSlideIndex !== i) selectSlide(i);
  setSlideListSelection({ kind: 'slide', slideIndex: i, pageIndex: -1 });
  if (typeof window.addSlideInforMasterChildQuestion === 'function') {
    return !!window.addSlideInforMasterChildQuestion(ct);
  }
  return false;
}

// ===== DRAG & DROP (Slides order) =====
let draggedSlideIndex = null;
let dragOverSlideIndex = null;

function slideDragStart(event, index) {
  try {
    const s = slides && Number.isFinite(Number(index)) ? slides[Number(index)] : null;
    const t = String(s.type || '');
    if (t === 'peergrade' || t === 'rubric') {
      // Grading slides must stick to their upload/essay parent.
      event.preventDefault();
      draggedSlideIndex = null;
      dragOverSlideIndex = null;
      return;
    }
  } catch {}
  draggedSlideIndex = index;
  dragOverSlideIndex = null;
  event.dataTransfer.effectAllowed = 'move';
  try {
    event.dataTransfer.setData('text/plain', String(index));
  } catch (_) {
    // ignore
  }
  const el = event.currentTarget;
  if (el) el.classList.add('slide-dragging');
}

function slideDragOver(event, index) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';

  if (dragOverSlideIndex === index) return;
  dragOverSlideIndex = index;

  // Visual hint
  document.querySelectorAll('.slide-item.slide-drag-over').forEach(el => el.classList.remove('slide-drag-over'));
  const target = event.currentTarget;
  if (target) target.classList.add('slide-drag-over');
}

function slideDrop(event, targetIndex) {
  event.preventDefault();

  const fromIndex = draggedSlideIndex;
  const toIndex = targetIndex;

  const selectedId = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? String(slides[currentSlideIndex].id || '') : '';

  // Cleanup visual hints
  document.querySelectorAll('.slide-item.slide-drag-over').forEach(el => el.classList.remove('slide-drag-over'));
  const draggingEl = document.querySelector('.slide-item.slide-dragging');
  if (draggingEl) draggingEl.classList.remove('slide-dragging');

  draggedSlideIndex = null;
  dragOverSlideIndex = null;

  if (fromIndex === null || fromIndex === undefined) return;
  if (fromIndex === toIndex) return;
  if (toIndex < 0 || toIndex >= slides.length) return;

  const fromSlide = slides[fromIndex];
  const toSlide = slides[toIndex];

  const isGradingSlide = (s) => {
    const t = String(s.type || '');
    return t === 'peergrade' || t === 'rubric';
  };
  const isUploadOrEssaySlide = (s) => {
    const t = String(s.type || '');
    return t === 'upload' || t === 'essay';
  };

  const isContainer = (s) => {
    const t = String(s.type || '');
    return t === 'masterinfor' || t === 'master' || isSlideInforMasterSlide(s);
  };

  // Disallow moving grading slides independently.
  if (isGradingSlide(fromSlide)) return;

  // Dragging an upload/essay => move together with its grading children, and keep them adjacent.
  if (isUploadOrEssaySlide(fromSlide) && fromSlide?.id) {
    const fromKey = getSlideGroupKey(fromSlide);

    // Dropping onto a grading slide targets its parent (so we move before the upload/essay parent).
    let effectiveToSlide = toSlide;
    if (isGradingSlide(toSlide) && toSlide?.parentMasterId) {
      const parentId = String(toSlide.parentMasterId);
      const pIdx = slides.findIndex(s => String(s.id || '') === parentId);
      if (pIdx >= 0) effectiveToSlide = slides[pIdx];
    }

    const toKey = getSlideGroupKey(effectiveToSlide);
    if (fromKey !== toKey) return;

    const pid = String(fromSlide.id);
    const childIdx = [];
    slides.forEach((s, idx) => {
      if (!s || typeof s !== 'object') return;
      if (String(s.parentMasterId || '') !== pid) return;
      if (!isGradingSlide(s)) return;
      childIdx.push(idx);
    });

    if (!childIdx.length) {
      // No grading children: fall through to normal move.
    } else {
      const blockIdx = [fromIndex, ...childIdx].filter((n) => Number.isInteger(n)).sort((a, b) => a - b);

      // Avoid dropping into itself.
      const effectiveTargetId = String(effectiveToSlide?.id || '');
      const targetIdxNow = slides.findIndex(s => String(s.id || '') === effectiveTargetId);
      if (blockIdx.includes(targetIdxNow)) return;

      // Remove block (descending indices to avoid shifting)
      const blockSlidesRaw = blockIdx.map(i2 => slides[i2]);
      [...blockIdx].sort((a, b) => b - a).forEach((i2) => slides.splice(i2, 1));

      // Insert block before target slide's current position
      let insertAt = slides.findIndex(s => String(s.id || '') === effectiveTargetId);
      if (insertAt < 0) insertAt = slides.length;

      // Ensure adjacency: parent first, then its grading children.
      const parentSlide = blockSlidesRaw.find(s => String(s.id || '') === pid) || fromSlide;
      const gradingSlides = blockSlidesRaw
        .filter(s => s && typeof s === 'object' && String(s.parentMasterId || '') === pid && isGradingSlide(s));
      slides.splice(insertAt, 0, parentSlide, ...gradingSlides);

      // Restore selection by id (robust)
      if (selectedId) {
        const newIdx = slides.findIndex(s => String(s.id || '') === selectedId);
        currentSlideIndex = newIdx >= 0 ? newIdx : currentSlideIndex;
      }

      // Update grading target slide number to match new parent position.
      try {
        const newParentIdx = slides.findIndex(s => String(s.id || '') === pid);
        const newTarget = getPresenterSlideNumberByIndex(newParentIdx) || (newParentIdx + 1);
        slides.forEach((s) => {
          if (!s || typeof s !== 'object') return;
          if (String(s.parentMasterId || '') !== pid) return;
          if (!isGradingSlide(s)) return;
          s.peerTargetSlideNumber = Number(newTarget);
        });
      } catch {}

      isDirty = true;
      renderSlidesList();
      renderEditor();
      renderPreview();
      return;
    }
  }

  // Dragging a master => move the whole block (master + its children) together
  if (isMasterSlide(fromSlide) && fromSlide?.id) {
    const fromKey = getSlideGroupKey(fromSlide);
    const toKey = getSlideGroupKey(toSlide);
    if (fromKey !== '__top__' || toKey !== '__top__') return;

    const mid = String(fromSlide.id);
    const childIdx = getChildIndicesForMasterId(mid);
    const blockIdx = [fromIndex, ...childIdx].filter((n) => Number.isInteger(n)).sort((a, b) => a - b);
    if (blockIdx.includes(toIndex)) return;

    const targetId = String(toSlide?.id || '');
    const blockSlides = blockIdx.map(i => slides[i]);

    // Remove block (descending indices to avoid shifting)
    [...blockIdx].sort((a, b) => b - a).forEach((i) => slides.splice(i, 1));

    // Insert block before target slide's current position
    let insertAt = slides.findIndex(s => String(s.id || '') === targetId);
    if (insertAt < 0) insertAt = slides.length;
    slides.splice(insertAt, 0, ...blockSlides);

    // Restore selection by id (robust)
    if (selectedId) {
      const newIdx = slides.findIndex(s => String(s.id || '') === selectedId);
      currentSlideIndex = newIdx >= 0 ? newIdx : currentSlideIndex;
    }

    isDirty = true;
    renderSlidesList();
    renderEditor();
    renderPreview();
    return;
  }

  // Dragging a masterinfor (or legacy SlideInfor master) => move the whole subtree together
  if (isContainer(fromSlide) && String(fromSlide?.type || '') !== 'master' && fromSlide?.id) {
    const fromKey = getSlideGroupKey(fromSlide);

    // Dropping onto a grading slide targets its parent.
    let effectiveToSlide = toSlide;
    if (isGradingSlide(toSlide) && toSlide?.parentMasterId) {
      const parentId = String(toSlide.parentMasterId);
      const pIdx = slides.findIndex(s => String(s.id || '') === parentId);
      if (pIdx >= 0) effectiveToSlide = slides[pIdx];
    }

    const toKey = getSlideGroupKey(effectiveToSlide);
    if (fromKey !== toKey) return;

    const mid = String(fromSlide.id);
    const descIdx = getDescendantIndicesForParentId(mid);
    if (!descIdx.length) {
      // No children: fall through to normal move.
    } else {
      const blockIdx = [fromIndex, ...descIdx].filter((n) => Number.isInteger(n)).sort((a, b) => a - b);
      const effectiveTargetId = String(effectiveToSlide?.id || '');
      const targetIdxNow = slides.findIndex(s => String(s.id || '') === effectiveTargetId);
      if (blockIdx.includes(targetIdxNow)) return;

      const blockSlides = blockIdx.map(i2 => slides[i2]);
      [...blockIdx].sort((a, b) => b - a).forEach((i2) => slides.splice(i2, 1));

      let insertAt = slides.findIndex(s => String(s.id || '') === effectiveTargetId);
      if (insertAt < 0) insertAt = slides.length;
      slides.splice(insertAt, 0, ...blockSlides);

      if (selectedId) {
        const newIdx = slides.findIndex(s => String(s.id || '') === selectedId);
        currentSlideIndex = newIdx >= 0 ? newIdx : currentSlideIndex;
      }

      isDirty = true;
      renderSlidesList();
      renderEditor();
      renderPreview();
      return;
    }
  }

  // Only allow reordering within the same group (top-level or same master)
  const fromKey = getSlideGroupKey(fromSlide);
  const toKey = getSlideGroupKey(toSlide);
  if (fromKey !== toKey) return;

  const [moved] = slides.splice(fromIndex, 1);
  slides.splice(toIndex, 0, moved);

  // Restore selection by id (robust)
  if (selectedId) {
    const newIdx = slides.findIndex(s => String(s.id || '') === selectedId);
    currentSlideIndex = newIdx >= 0 ? newIdx : currentSlideIndex;
  }

  isDirty = true;
  renderSlidesList();
  renderEditor();
  renderPreview();
}

function slideDragEnd() {
  document.querySelectorAll('.slide-item.slide-drag-over').forEach(el => el.classList.remove('slide-drag-over'));
  const draggingEl = document.querySelector('.slide-item.slide-dragging');
  if (draggingEl) draggingEl.classList.remove('slide-dragging');
  draggedSlideIndex = null;
  dragOverSlideIndex = null;
}

// ===== SELECT SLIDE =====
function selectSlide(index) {
  // Commit any pending edits before switching away.
  try {
    const prevIdx = Number(currentSlideIndex);
    if (Number.isFinite(prevIdx) && prevIdx >= 0 && prevIdx !== Number(index)) {
      const prev = slides[prevIdx];
      const prevType = String(prev.type || '');
      
      // Lưu thiết kế từ editor đang mở (SlideInfor hoặc Nội dung câu hỏi)
      persistMountedEditorDesignForSlide(prevIdx);
      
      // Lưu QuestionCanvasEditor design cho các loại câu hỏi
      if (window.QuestionCanvasEditor && typeof window.QuestionCanvasEditor.getDesign === 'function') {
        const qceSlideIdx = Number(window.QuestionCanvasEditor.currentSlideIdx);
        if (qceSlideIdx === prevIdx) {
          const design = window.QuestionCanvasEditor.getDesign();
          if (design && design.elements && design.elements.length > 0) {
            prev.questionDesign = JSON.parse(JSON.stringify(design));
            delete prev.text;
            delete prev.url;
          }
        }
      }
    }
  } catch (e) {
    console.warn('selectSlide save error:', e);
  }

  currentSlideIndex = index;
  setSlideListSelection({ kind: 'slide', slideIndex: currentSlideIndex, pageIndex: -1 });
  autoCollapseChildGroups();
  dispatchVisualEditorSlideChangeEvent({ reason: 'selectSlide' });
  renderSlidesList();
  renderEditor();
  renderPreview();

  if (!window.__inlineSlideActions && window.SlideActionsPopup?.syncToSelection) {
    window.SlideActionsPopup.syncToSelection({ slideIndex: currentSlideIndex });
  }
}

function selectSlideFromList(index) {
  // Clicking the parent SlideInfor item should land on page 1 (activePage = 0)
  const i = Number(index);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return;
  const slide = slides[i];
  if (slide && (String(slide.type || '') === 'info' || String(slide.type || '') === 'masterinfor')) {
    try {
      const d = ensureSlideInforDesign(slide);
      d.activePage = 0;
    } catch {}
  }
  selectSlide(i);
  try { focusSlidesList(); } catch {}
}

function selectSlideInforPageFromList(slideIndex, pageIndex) {
  const si = Number(slideIndex);
  const pi = Number(pageIndex);
  if (!Number.isFinite(si) || si < 0 || si >= slides.length) return;
  const slide = slides[si];
  if (!slide || String(slide.type || '') !== 'info') return;

  // Ensure slide is selected first (mount editor), then set page.
  if (currentSlideIndex !== si) {
    selectSlide(si);
  }
  setSlideListSelection({ kind: 'infoPage', slideIndex: si, pageIndex: pi });
  setSlideInforActivePage(si, pi);
  if (!window.__inlineSlideActions && window.SlideActionsPopup?.syncToSelection) {
    window.SlideActionsPopup.syncToSelection({ slideIndex: si, pageIndex: pi });
  }
  try { focusSlidesList(); } catch {}
}

// Helpers for slide action popup
function deleteCurrentSlide() {
  const sel = currentSlideListSelection;
  if (sel && sel.kind === 'infoPage' && sel.slideIndex >= 0 && sel.pageIndex >= 0) {
    deleteSlideInforPage(sel.slideIndex, sel.pageIndex);
    return;
  }
  if (typeof currentSlideIndex !== 'number' || currentSlideIndex < 0) return;
  deleteSlide(currentSlideIndex);
}

function copyCurrentSlideBelow() {
  const sel = currentSlideListSelection;
  if (sel && sel.kind === 'infoPage' && sel.slideIndex >= 0 && sel.pageIndex >= 0) {
    duplicateSlideInforPageBelow(sel.slideIndex, sel.pageIndex);
    return;
  }
  if (typeof currentSlideIndex !== 'number' || currentSlideIndex < 0 || currentSlideIndex >= slides.length) return;
  const src = slides[currentSlideIndex];
  if (!src) return;

  const srcType = String(src.type || '');
  // Grading slides must be attached to their upload/essay parent; do not copy standalone.
  if (srcType === 'peergrade' || srcType === 'rubric') return;

  // Ensure src has an id so we can find its linked grading children.
  if (!src.id) src.id = generateSlideId();
  const srcId = String(src.id);

  // Check if this is a master type slide (master, masterinfor, mastermedia)
  const isMasterType = srcType === 'master' || srcType === 'masterinfor' || srcType === 'mastermedia';

  // Deep clone slide data (avoid shared references)
  let cloned;
  try {
    cloned = (typeof structuredClone === 'function') ? structuredClone(src) : JSON.parse(JSON.stringify(src));
  } catch (_) {
    cloned = Object.assign({}, src);
  }

  cloned.id = generateSlideId();

  // Collect all children linked via parentMasterId (for master types and upload/essay)
  const allChildren = [];
  for (let i = 0; i < slides.length; i += 1) {
    const s = slides[i];
    if (!s || !s.parentMasterId) continue;
    if (String(s.parentMasterId) !== srcId) continue;
    allChildren.push({ index: i, slide: s });
  }

  // If copying a master type or upload/essay, find the insertion point after all children.
  let insertAt = currentSlideIndex + 1;
  if (isMasterType || srcType === 'upload' || srcType === 'essay') {
    // Find the last child's position to insert after all of them
    let lastChildIdx = currentSlideIndex;
    for (const child of allChildren) {
      if (child.index > lastChildIdx) {
        lastChildIdx = child.index;
      }
    }
    insertAt = lastChildIdx + 1;
  }

  // Clone all children and update their parentMasterId to point to the new cloned parent
  const clonedChildren = allChildren.map((childInfo) => {
    let k;
    try {
      k = (typeof structuredClone === 'function') ? structuredClone(childInfo.slide) : JSON.parse(JSON.stringify(childInfo.slide));
    } catch (_) {
      k = Object.assign({}, childInfo.slide);
    }
    k.id = generateSlideId();
    k.parentMasterId = String(cloned.id);
    return k;
  });

  // Insert cloned parent and all cloned children
  slides.splice(insertAt, 0, cloned, ...clonedChildren);

  // Update grading target slide number to match the copied parent's new position (for peergrade/rubric children).
  if (clonedChildren.length) {
    try {
      const parentIdx = insertAt;
      const targetSlideNumber = getPresenterSlideNumberByIndex(parentIdx) || (parentIdx + 1);
      clonedChildren.forEach((k) => {
        const kt = String(k.type || '');
        if (kt === 'peergrade' || kt === 'rubric') {
          k.peerTargetSlideNumber = Number(targetSlideNumber);
        }
      });
    } catch {}
  }

  selectSlide(insertAt);
  isDirty = true;
}

// ===== EDITOR CLIPBOARD + UNDO/REDO (Ctrl+C/X/P/Z/Y) =====
let __veClipboard = null;
let __veHistoryIsRestoring = false;
let __veHistoryLastCheckpointMs = 0;
const __veHistory = {
  undo: [],
  redo: [],
  max: 30
};

function captureActiveSlideInforDesignForHistory() {
  try {
    const slide = (typeof currentSlideIndex === 'number' && currentSlideIndex >= 0 && slides[currentSlideIndex])
      ? slides[currentSlideIndex]
      : null;
    if (slide && String(slide.type || '') === 'info' && slideInforEditorApi && typeof slideInforEditorApi.getDesign === 'function') {
      slide.design = slideInforEditorApi.getDesign();
    }
  } catch (_) {
    // ignore
  }
}

function deepCloneForHistory(v) {
  try {
    return (typeof structuredClone === 'function') ? structuredClone(v) : JSON.parse(JSON.stringify(v));
  } catch (_) {
    return JSON.parse(JSON.stringify(v || null));
  }
}

function snapshotEditorState() {
  captureActiveSlideInforDesignForHistory();
  return {
    slides: deepCloneForHistory(slides),
    currentSlideIndex: Number.isFinite(Number(currentSlideIndex)) ? Number(currentSlideIndex) : -1,
    currentSlideListSelection: deepCloneForHistory(currentSlideListSelection || null)
  };
}

function restoreEditorState(state) {
  const s = state && typeof state === 'object' ? state : null;
  if (!s || !Array.isArray(s.slides)) return;

  __veHistoryIsRestoring = true;
  try {
    slides = deepCloneForHistory(s.slides);

    const idx0 = Number.isFinite(Number(s.currentSlideIndex)) ? Number(s.currentSlideIndex) : -1;
    const idx = (idx0 >= 0 && idx0 < slides.length) ? idx0 : (slides.length ? 0 : -1);
    currentSlideIndex = idx;
    currentSlideListSelection = s.currentSlideListSelection || null;

    if (idx >= 0) {
      // Re-mount editor for selected slide
      try { selectSlide(idx); } catch (_) {}

      // Restore page selection if needed
      const sel = currentSlideListSelection;
      if (sel && sel.kind === 'infoPage' && Number.isFinite(Number(sel.slideIndex)) && Number.isFinite(Number(sel.pageIndex))) {
        const si = Number(sel.slideIndex);
        const pi = Number(sel.pageIndex);
        if (si >= 0 && si < slides.length) {
          try { selectSlideInforPageFromList(si, pi); } catch (_) {}
        }
      }
    } else {
      try { renderSlidesList(); } catch (_) {}
      try { renderEditor(); } catch (_) {}
      try { renderPreview(); } catch (_) {}
    }
  } finally {
    __veHistoryIsRestoring = false;
  }
}

function pushUndoSnapshot(reason) {
  if (__veHistoryIsRestoring) return;
  const snap = snapshotEditorState();
  __veHistory.undo.push(snap);
  if (__veHistory.undo.length > __veHistory.max) __veHistory.undo.shift();
  __veHistory.redo.length = 0;
}

function maybePushUndoCheckpoint(reason) {
  if (__veHistoryIsRestoring) return;
  const now = Date.now();
  if (now - __veHistoryLastCheckpointMs < 800) return;
  __veHistoryLastCheckpointMs = now;
  pushUndoSnapshot(reason);
}

function editorUndo() {
  if (!__veHistory.undo.length) return;
  const current = snapshotEditorState();
  const prev = __veHistory.undo.pop();
  __veHistory.redo.push(current);
  if (__veHistory.redo.length > __veHistory.max) __veHistory.redo.shift();
  restoreEditorState(prev);
  isDirty = true;
}

function editorRedo() {
  if (!__veHistory.redo.length) return;
  const current = snapshotEditorState();
  const next = __veHistory.redo.pop();
  __veHistory.undo.push(current);
  if (__veHistory.undo.length > __veHistory.max) __veHistory.undo.shift();
  restoreEditorState(next);
  isDirty = true;
}

function copySelectionToEditorClipboard() {
  const sel = currentSlideListSelection;
  if (sel && sel.kind === 'infoPage' && sel.slideIndex >= 0 && sel.pageIndex >= 0) {
    const slide = slides[sel.slideIndex];
    if (!slide || String(slide.type || '') !== 'info') return false;
    const d = ensureSlideInforDesign(slide);
    const page = Array.isArray(d.pages) ? d.pages[sel.pageIndex] : null;
    if (!page) return false;
    __veClipboard = {
      kind: 'infoPage',
      page: deepCloneForHistory(page)
    };
    showToast('Đã copy trang SlideInfor');
    return true;
  }

  if (typeof currentSlideIndex !== 'number' || currentSlideIndex < 0 || currentSlideIndex >= slides.length) return false;
  const slide = slides[currentSlideIndex];
  if (!slide) return false;
  captureActiveSlideInforDesignForHistory();
  __veClipboard = {
    kind: 'slide',
    slide: deepCloneForHistory(slide)
  };
  showToast('Đã copy slide');
  return true;
}

function pasteEditorClipboardBelow() {
  const clip = __veClipboard;
  if (!clip || typeof clip !== 'object') return false;

  if (clip.kind === 'infoPage') {
    const targetSel = currentSlideListSelection;
    let si = -1;
    let pi = -1;
    if (targetSel && targetSel.kind === 'infoPage' && targetSel.slideIndex >= 0 && targetSel.pageIndex >= 0) {
      si = targetSel.slideIndex;
      pi = targetSel.pageIndex;
    } else if (typeof currentSlideIndex === 'number' && currentSlideIndex >= 0 && slides[currentSlideIndex] && String(slides[currentSlideIndex].type || '') === 'info') {
      si = currentSlideIndex;
      try {
        const d0 = ensureSlideInforDesign(slides[si]);
        pi = Math.max(0, Math.min(Number(d0.activePage) || 0, (d0.pages.length || 1) - 1));
      } catch {
        pi = 0;
      }
    }

    if (si < 0 || pi < 0 || si >= slides.length) {
      showToast('Hãy chọn 1 trang SlideInfor để dán');
      return false;
    }
    const slide = slides[si];
    if (!slide || String(slide.type || '') !== 'info') {
      showToast('Chỉ dán trang vào SlideInfor');
      return false;
    }

    maybePushUndoCheckpoint('paste-infoPage');

    const d = ensureSlideInforDesign(slide);
    if (!Array.isArray(d.pages)) d.pages = [];
    const newPage = cloneSlideInforPageWithNewIds(clip.page);
    const at = Math.max(0, Math.min(pi + 1, d.pages.length));
    d.pages.splice(at, 0, newPage);
    d.activePage = at;
    slide.design = d;

    if (currentSlideIndex !== si) {
      selectSlide(si);
    }
    setSlideListSelection({ kind: 'infoPage', slideIndex: si, pageIndex: at });
    setSlideInforActivePage(si, at);
    try { scheduleSlideInforUiUpdate(); } catch (_) { renderSlidesList(); renderPreview(); }
    isDirty = true;
    showToast('Đã dán trang SlideInfor');
    return true;
  }

  if (clip.kind === 'slide') {
    if (typeof currentSlideIndex !== 'number' || currentSlideIndex < 0 || currentSlideIndex >= slides.length) return false;
    maybePushUndoCheckpoint('paste-slide');
    const cloned = deepCloneForHistory(clip.slide);
    cloned.id = generateSlideId();
    const insertAt = currentSlideIndex + 1;
    slides.splice(insertAt, 0, cloned);
    selectSlide(insertAt);
    isDirty = true;
    showToast('Đã dán slide');
    return true;
  }

  return false;
}

function cutSelectionToEditorClipboard() {
  const ok = copySelectionToEditorClipboard();
  if (!ok) return false;
  maybePushUndoCheckpoint('cut');
  deleteCurrentSlide();
  showToast('Đã Cắt');
  return true;
}

// ===== QCE TOOL BUTTONS - Bind events cho nút chèn hình, video, geometry, math =====
function bindQceToolButtons() {
  const toolbar = document.getElementById('qceToolbar');
  console.log('[QCE] bindQceToolButtons, toolbar=', toolbar);
  if (!toolbar) return;
  
  // Nếu QuestionCanvasEditor đã bind thì không bind lại
  if (window.QuestionCanvasEditor && window.QuestionCanvasEditor._toolbarBound) {
    console.log('[QCE] QuestionCanvasEditor already bound, skipping');
    return;
  }
  
  const canvas = document.getElementById('qceCanvas');
  
  toolbar.querySelectorAll('.qce-tool[data-tool]').forEach(btn => {
    // Remove old listener by cloning
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    
    newBtn.addEventListener('click', function() {
      const tool = this.dataset.tool;
      console.log('[QCE] Tool clicked:', tool);
      handleQceToolClick(tool, canvas);
    });
  });
}

function handleQceToolClick(tool, canvas) {
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  switch (tool) {
    case 'text':
      // Thêm văn bản - focus vào vùng text hiện có hoặc thêm mới
      const textArea = document.getElementById('slideText');
      if (textArea) textArea.focus();
      break;
      
    case 'image':
      // Chèn hình ảnh
      insertImageToQuestionContent();
      break;
      
    case 'video':
      // Chèn video
      insertVideoToQuestionContent();
      break;
      
    case 'geometry':
      // Vẽ hình học
      insertGeometryToQuestionContent();
      break;
      
    case 'math':
      // Công thức toán
      insertMathToQuestionContent();
      break;
      
    case 'icon':
      // Chèn icon
      insertIconToQuestionContent();
      break;
  }
}

function insertImageToQuestionContent() {
  console.log('[QCE] insertImageToQuestionContent called');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = async (e) => {
    console.log('[QCE] File selected:', e.target.files[0]);
    const file = e.target.files[0];
    if (!file) return;
    
    try {
      // Upload lên server
      const formData = new FormData();
      const path = window.lessonPath || 'data/dataweb';
      formData.append('path', path);
      formData.append('oldUrl', '');
      formData.append('file', file, file.name);
      
      const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: formData });
      if (resp.ok) {
        const data = await resp.json();
        const url = data.url || data.path;
        if (url) {
          const slide = slides[currentSlideIndex];
          if (slide) {
            maybePushUndoCheckpoint('insertImage');
            // Lưu vào questionImage array để có thể thêm nhiều hình
            if (!slide.questionImage) slide.questionImage = [];
            if (!Array.isArray(slide.questionImage)) slide.questionImage = [slide.questionImage];
            slide.questionImage.push(url);
            isDirty = true;
            renderEditor();
            showToast('Đã chèn hình ảnh');
            return;
          }
        }
      }
      
      // Fallback: data URL
      const reader = new FileReader();
      reader.onload = () => {
        const slide = slides[currentSlideIndex];
        if (slide) {
          maybePushUndoCheckpoint('insertImage');
          if (!slide.questionImage) slide.questionImage = [];
          if (!Array.isArray(slide.questionImage)) slide.questionImage = [slide.questionImage];
          slide.questionImage.push(reader.result);
          isDirty = true;
          renderEditor();
          showToast('Đã chèn hình ảnh');
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      alert('Không thể tải ảnh lên');
    }
  };
  input.click();
}

function insertVideoToQuestionContent() {
  const url = prompt('Nhập URL video (YouTube, file video...):');
  if (!url) return;
  
  const slide = slides[currentSlideIndex];
  if (slide) {
    maybePushUndoCheckpoint('insertVideo');
    // Lưu vào questionVideo riêng
    const videoUrl = url.trim();
    const ytMatch = videoUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      slide.questionVideo = {
        type: 'youtube',
        videoId: ytMatch[1],
        embedHtml: `<iframe width="560" height="315" src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen></iframe>`
      };
    } else {
      slide.questionVideo = videoUrl;
    }
    isDirty = true;
    renderEditor();
    showToast('Đã chèn video');
  }
}

function insertGeometryToQuestionContent() {
  openGeometryEditor((geoData) => {
    if (!geoData) return;
    
    const slide = slides[currentSlideIndex];
    if (!slide) return;
    
    // Lưu geometry data vào slide (dataUrl từ GeometryEditorModule)
    maybePushUndoCheckpoint('insertGeometry');
    if (geoData.dataUrl) {
      slide.questionGeometry = geoData.dataUrl;
    } else {
      slide.questionGeometry = JSON.stringify(geoData);
    }
    isDirty = true;
    renderEditor();
    showToast('Đã chèn hình học');
  });
}

function insertMathToQuestionContent() {
  if (window.MathFormulaModule && typeof MathFormulaModule.open === 'function') {
    const textArea = document.getElementById('slideText');
    MathFormulaModule.open({ 
      targetEl: textArea,
      onInsert: (latex) => {
        if (textArea && latex) {
          // Chèn công thức vào cuối text
          const katexHtml = `<span class="math-formula" data-latex="${escapeHtml(latex)}">\\(${escapeHtml(latex)}\\)</span>`;
          textArea.innerHTML = (textArea.innerHTML || '') + ' ' + katexHtml;
          updateSlideData();
          showToast('Đã chèn công thức');
        }
      }
    });
  } else {
    alert('Chưa tải module công thức toán học');
  }
}

function insertIconToQuestionContent() {
  // Danh sách icon/ký hiệu thường dùng theo nhóm
  const ICON_GROUPS = {
    'Đánh dấu': ['✓', '✗', '○', '●', '◯', '◉', '☐', '☑', '☒', '★', '☆', '❤', '💚', '💙', '🔴', '🟢', '🔵', '🟡'],
    'Mũi tên': ['→', '←', '↑', '↓', '↔', '↕', '⇒', '⇐', '⇔', '⬆', '⬇', '⬅', '➡', '↗', '↘', '↙', '↖'],
    'Số thứ tự': ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⓪', 'Ⓐ', 'Ⓑ', 'Ⓒ', 'Ⓓ', 'Ⓔ'],
    'Hình học': ['△', '▽', '◇', '□', '■', '▲', '▼', '◆', '⬡', '⬠', '⬢', '⭐', '✦', '✧', '⊙', '⊕'],
    'Dạy học': ['📚', '✏️', '📝', '📖', '🎓', '💡', '❓', '❗', '⚠️', '🔔', '📌', '📍', '🎯', '🏆', '🥇', '🥈', '🥉'],
    'Tay/Cử chỉ': ['👆', '👇', '👈', '👉', '✋', '👍', '👎', '👏', '🤔', '😀', '😊', '😢', '😃', '🙂', '🙁', '😡'],
    'Toán học': ['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '√', '∑', '∏', '∫', '∂', 'π', 'α', 'β', 'γ', 'θ'],
    'Khác': ['⚡', '🔥', '❄', '☀', '🌙', '⭕', '❌', '✔', '💯', '🎵', '🎶', '⏰', '📅', '📊', '📈', '📉']
  };
  
  // Nếu popup đã tồn tại thì bỏ qua
  if (document.querySelector('.qce-icon-popup')) return;
  
  // Tạo popup chọn icon
  const popup = document.createElement('div');
  popup.className = 'qce-icon-popup';
  popup.innerHTML = `
    <div class="qce-icon-backdrop"></div>
    <div class="qce-icon-modal">
      <div class="qce-icon-header">
        <span>⭐ Chọn icon/ký hiệu</span>
        <button type="button" class="qce-icon-close">✕</button>
      </div>
      <div class="qce-icon-tabs">
        ${Object.keys(ICON_GROUPS).map((g, i) => `<button type="button" class="qce-icon-tab ${i === 0 ? 'active' : ''}" data-group="${g}">${g}</button>`).join('')}
      </div>
      <div class="qce-icon-grid" id="qceIconGrid">
        ${ICON_GROUPS['Đánh dấu'].map(ic => `<button type="button" class="qce-icon-item" data-icon="${ic}">${ic}</button>`).join('')}
      </div>
    </div>
  `;
  
  // CSS cho popup
  const style = document.createElement('style');
  style.id = 'qce-icon-popup-style';
  if (!document.getElementById('qce-icon-popup-style')) {
    style.textContent = `
      .qce-icon-popup { position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; }
      .qce-icon-backdrop { position:absolute; inset:0; background:rgba(0,0,0,0.4); }
      .qce-icon-modal { position:relative; background:#fff; border-radius:12px; width:90%; max-width:520px; box-shadow:0 10px 40px rgba(0,0,0,0.3); overflow:hidden; }
      .qce-icon-header { display:flex; justify-content:space-between; align-items:center; padding:12px 16px; background:linear-gradient(135deg,#6366f1,#8b5cf6); color:#fff; font-weight:600; }
      .qce-icon-close { background:none; border:none; color:#fff; font-size:20px; cursor:pointer; padding:4px 8px; border-radius:4px; }
      .qce-icon-close:hover { background:rgba(255,255,255,0.2); }
      .qce-icon-tabs { display:flex; flex-wrap:wrap; gap:4px; padding:10px 12px; background:#f1f5f9; border-bottom:1px solid #e2e8f0; }
      .qce-icon-tab { background:#fff; border:1px solid #e2e8f0; border-radius:6px; padding:5px 10px; font-size:12px; cursor:pointer; white-space:nowrap; transition:all 0.2s; }
      .qce-icon-tab:hover { background:#e0e7ff; border-color:#6366f1; }
      .qce-icon-tab.active { background:#6366f1; color:#fff; border-color:#6366f1; }
      .qce-icon-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(44px, 1fr)); gap:6px; padding:12px; max-height:280px; overflow-y:auto; }
      .qce-icon-item { background:#fff; border:1px solid #e2e8f0; border-radius:8px; font-size:24px; width:44px; height:44px; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:all 0.15s; }
      .qce-icon-item:hover { background:#e0e7ff; border-color:#6366f1; transform:scale(1.1); }
    `;
    popup.appendChild(style);
  }
  document.body.appendChild(popup);
  
  // Tab switching
  popup.querySelectorAll('.qce-icon-tab').forEach(tab => {
    tab.addEventListener('click', function() {
      popup.querySelectorAll('.qce-icon-tab').forEach(t => t.classList.remove('active'));
      this.classList.add('active');
      const group = this.dataset.group;
      const grid = popup.querySelector('#qceIconGrid');
      grid.innerHTML = ICON_GROUPS[group].map(ic => `<button type="button" class="qce-icon-item" data-icon="${ic}">${ic}</button>`).join('');
    });
  });
  
  // Click icon
  popup.addEventListener('click', function(e) {
    const item = e.target.closest('.qce-icon-item');
    if (item) {
      const icon = item.dataset.icon;
      const textArea = document.getElementById('slideText');
      if (textArea) {
        textArea.innerHTML = (textArea.innerHTML || '') + icon;
        updateSlideData();
        showToast('Đã chèn icon');
      }
      popup.remove();
    }
  });
  
  // Close popup
  popup.querySelector('.qce-icon-backdrop').addEventListener('click', () => popup.remove());
  popup.querySelector('.qce-icon-close').addEventListener('click', () => popup.remove());
  document.addEventListener('keydown', function escHandler(e) {
    if (e.key === 'Escape') {
      popup.remove();
      document.removeEventListener('keydown', escHandler);
    }
  });
}

// Render nội dung trong qce-canvas (geometry, images, video, etc.)
function renderQceCanvasContent(slide) {
  if (!slide) return '<div class="qce-empty">Click các nút phía trên để thêm nội dung</div>';
  
  let html = '';
  
  // Render hình ảnh (questionImage array)
  if (slide.questionImage) {
    const images = Array.isArray(slide.questionImage) ? slide.questionImage : [slide.questionImage];
    images.forEach((imgUrl, idx) => {
      if (imgUrl && typeof imgUrl === 'string') {
        html += `
          <div class="qce-image-preview" style="position:relative; display:inline-block; margin:8px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; max-width:100%; overflow:hidden;">
            <img src="${imgUrl}" alt="Hình ${idx + 1}" style="max-width:200px; max-height:150px; width:auto; height:auto; display:block; object-fit:contain;" />
            <button type="button" onclick="deleteQuestionImage(${idx})" title="Xóa" style="position:absolute; top:4px; right:4px; background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer; font-size:12px;">✕</button>
          </div>
        `;
      }
    });
  }
  
  // Render video (questionVideo)
  if (slide.questionVideo) {
    let videoHtml = '';
    if (slide.questionVideo.embedHtml) {
      videoHtml = slide.questionVideo.embedHtml.replace(/width=["'][^"']*["']/gi, 'width="200"').replace(/height=["'][^"']*["']/gi, 'height="120"');
    } else if (typeof slide.questionVideo === 'string') {
      const ytMatch = slide.questionVideo.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (ytMatch) {
        videoHtml = `<iframe width="200" height="120" src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen></iframe>`;
      } else {
        videoHtml = `<video src="${slide.questionVideo}" controls style="max-width:200px; max-height:120px;"></video>`;
      }
    }
    if (videoHtml) {
      html += `
        <div class="qce-video-preview" style="position:relative; display:inline-block; margin:8px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; max-width:100%; overflow:hidden;">
          ${videoHtml}
          <button type="button" onclick="deleteQuestionVideo()" title="Xóa" style="position:absolute; top:4px; right:4px; background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer; font-size:12px;">✕</button>
        </div>
      `;
    }
  }
  
  // Render geometry nếu có
  if (slide.questionGeometry) {
    const geoStr = String(slide.questionGeometry || '');
    const isDataUrl = geoStr.startsWith('data:image/');
    
    if (isDataUrl) {
      // Render ảnh từ GeometryEditorModule
      html += `
        <div class="qce-geometry-preview" style="position:relative; display:inline-block; margin:8px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; max-width:100%; overflow:hidden;">
          <img src="${geoStr}" alt="Hình học" style="max-width:200px; max-height:150px; width:auto; height:auto; display:block; object-fit:contain;" />
          <button type="button" class="qce-geo-delete" onclick="deleteQuestionGeometry()" title="Xóa" style="position:absolute; top:4px; right:4px; background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer; font-size:12px;">✕</button>
        </div>
      `;
    } else {
      // Fallback: render SVG từ shapes array (legacy)
      try {
        const geoData = typeof slide.questionGeometry === 'string' 
          ? JSON.parse(slide.questionGeometry) 
          : slide.questionGeometry;
        
        html += `
          <div class="qce-geometry-preview" style="position:relative; display:inline-block; margin:8px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:8px;">
            <svg viewBox="0 0 300 200" style="width:300px; height:200px;">
              ${renderGeoPreviewSVG(geoData)}
            </svg>
            <button type="button" class="qce-geo-edit" onclick="editQuestionGeometry()" title="Sửa hình" style="position:absolute; top:4px; right:32px; background:#3b82f6; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer; font-size:12px;">✏️</button>
            <button type="button" class="qce-geo-delete" onclick="deleteQuestionGeometry()" title="Xóa" style="position:absolute; top:4px; right:4px; background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer; font-size:12px;">✕</button>
          </div>
        `;
      } catch (e) {
        console.warn('Lỗi parse questionGeometry:', e);
      }
    }
  }
  
  // Placeholder nếu trống
  if (!html) {
    html = '<div class="qce-empty" style="color:#94a3b8; padding:20px; text-align:center;">Click các nút phía trên để thêm nội dung (hình ảnh, hình học, công thức...)</div>';
  }
  
  return html;
}

// Sửa geometry trong câu hỏi
function editQuestionGeometry() {
  const slide = slides[currentSlideIndex];
  if (!slide || !slide.questionGeometry) return;
  
  let existingData = null;
  try {
    existingData = typeof slide.questionGeometry === 'string' 
      ? JSON.parse(slide.questionGeometry) 
      : slide.questionGeometry;
  } catch (e) {}
  
  openGeometryEditor((geoData) => {
    if (!geoData) return;
    maybePushUndoCheckpoint('editGeometry');
    slide.questionGeometry = JSON.stringify(geoData);
    isDirty = true;
    renderEditor();
    showToast('Đã cập nhật hình học');
  }, existingData);
}

// Xóa geometry trong câu hỏi
function deleteQuestionGeometry() {
  if (!confirm('Xóa hình học này?')) return;
  
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  maybePushUndoCheckpoint('deleteGeometry');
  delete slide.questionGeometry;
  isDirty = true;
  renderEditor();
  showToast('Đã xóa hình học');
}

// Xóa hình ảnh trong câu hỏi (theo index)
function deleteQuestionImage(idx) {
  if (!confirm('Xóa hình ảnh này?')) return;
  
  const slide = slides[currentSlideIndex];
  if (!slide || !slide.questionImage) return;
  
  maybePushUndoCheckpoint('deleteImage');
  if (Array.isArray(slide.questionImage)) {
    slide.questionImage.splice(idx, 1);
    if (slide.questionImage.length === 0) delete slide.questionImage;
  } else {
    delete slide.questionImage;
  }
  isDirty = true;
  renderEditor();
  showToast('Đã xóa hình ảnh');
}

// Xóa video trong câu hỏi
function deleteQuestionVideo() {
  if (!confirm('Xóa video này?')) return;
  
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  maybePushUndoCheckpoint('deleteVideo');
  delete slide.questionVideo;
  isDirty = true;
  renderEditor();
  showToast('Đã xóa video');
}

// ===== RENDER EDITOR =====
function renderEditor() {
  const editorContent = document.getElementById('editorContent');
  
  if (currentSlideIndex === -1 || !slides[currentSlideIndex]) {
    editorContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">✅</div>
        <p>Chọn hoặc tạo slide mới để bắt đầu</p>
      </div>
    `;
    return;
  }

  const slide = slides[currentSlideIndex];

  const masters = getMasterSlides();
  const masterInforSlides = slides.filter(s => s && typeof s === 'object' && s.id && String(s.type || '') === 'masterinfor');
  const parentMasterCandidates = [...masters, ...masterInforSlides];

  // Help disambiguate when there are many masters: show slide number + type.
  const masterIndexById = new Map();
  slides.forEach((s, idx) => {
    if (s && typeof s === 'object' && s.id) masterIndexById.set(String(s.id), idx);
  });

  const getMasterDisplayLabel = (m) => {
    const t = String(m?.type || '');
    const idx = masterIndexById.has(String(m?.id)) ? Number(masterIndexById.get(String(m.id))) : -1;
    const slideNo = (idx >= 0) ? (idx + 1) : null;
    const kind = (t === 'masterinfor') ? 'Master infor' : (t === 'mastermedia' ? 'Master media' : 'Master câu hỏi');
    const base = stripHtmlToText(m?.text || '').trim();
    const title = base || kind;
    const prefix = slideNo ? `Slide ${slideNo} • ${kind}` : kind;
    return base ? `${prefix} • ${title}` : prefix;
  };

  const masterOptionsHtml = parentMasterCandidates
    .map((m) => {
      const label = getMasterDisplayLabel(m);
      const tip = `${label} • id=${String(m?.id || '')}`;
      return `<option value="${escapeHtml(String(m.id))}" title="${escapeHtml(tip)}">${escapeHtml(label)}</option>`;
    })
    .join('');
  
  const isSlideInfor = (slide.type === 'info' || slide.type === 'masterinfor');
  const selectedTypeLabel = (questionTypes.find(t => t.value === slide.type)?.label) || String(slide.type || '');
  const masterLabelById = new Map(parentMasterCandidates.map((m) => {
    const label = getMasterDisplayLabel(m);
    return [String(m.id), label];
  }));
  const selectedMasterLabel = slide.parentMasterId ? (masterLabelById.get(String(slide.parentMasterId)) || 'Master') : '(Không thuộc master)';

  const parentObj = slide.parentMasterId ? slides[findSlideIndexById(String(slide.parentMasterId))] : null;
  const isChildOfMediaMaster = !!(parentObj && typeof parentObj === 'object' && String(parentObj.type || '') === 'mastermedia');

  // ẩn toàn bộ top panel khi là SlideInfor (đã có trong ribbon)
  const showTopPanel = !isSlideInfor;
  const hasCanvasEditor = (slide.type !== 'info' && slide.type !== 'masterinfor');
  const showMasterToolbarControls = String(slide.type || '') === 'master';
  const mazeDifficulty = Number(slide.mazeDifficulty || 0) || 3;
  const mazeDisabled = String(slide.gameType || '') !== 'web:maze-quest';
  const useCanvasOnlyInteractiveEditor = hasCanvasEditor && isCanvasOnlyInteractiveType(slide.type);
  const hasParentMasterSelect = (slide.type !== 'master' && slide.type !== 'mastermedia');
  const sideBySideTypes = new Set([
    'fill', 'fillkeotha',
    'essay', 'upload', 'quantam', 'binhchonsao',
    'peergrade', 'rubric'
  ]);
  const useTwoColsEditor = showTopPanel && hasCanvasEditor && !useCanvasOnlyInteractiveEditor && sideBySideTypes.has(String(slide.type || ''));

  // Nội dung câu hỏi: dùng lại SlideInfor editor
  const canvasEditorHTML = hasCanvasEditor ? `
      <div class="form-group">
        ${renderCanvasLayerToolbar(slide)}
        <div class="question-canvas-editor" id="questionCanvasEditor" style="border:1px solid #cbd5e1; border-radius:8px; background:#f1f5f9; padding:4px;">
          <div id="questionContentSlideInforHost"></div>
        </div>
        <div class="input-hint">${(slide.type === 'fill' || slide.type === 'fillkeotha') 
          ? '<strong>✅ Tạo khuyết:</strong> Bôi chọn từ/cụm từ → popup hiện → bấm "Tạo khuyết".'
          : ''}</div>
      </div>` : '';

  let editorHTML = `
    ${showTopPanel ? `
    <div class="compact-editor-block" id="slideInforTopPanel">
      ${(slide.type !== 'info' && slide.type !== 'masterinfor') ? `
      <div class="form-row" style="display:grid; grid-template-columns:${showMasterToolbarControls ? 'minmax(240px,1fr) minmax(220px,0.8fr) minmax(220px,0.8fr) minmax(320px,1.2fr)' : (hasParentMasterSelect ? 'minmax(240px,1fr) minmax(220px,0.85fr) minmax(320px,1.25fr)' : (_veShouldShowTimeLimit(slide) && !useCanvasOnlyInteractiveEditor ? 'minmax(220px,0.85fr) minmax(320px,1fr)' : 'minmax(320px,1fr)'))}; gap:10px; align-items:end; justify-content:start;">
        ${showMasterToolbarControls ? `
        <div class="form-group">
          <div class="ve-select-fixedlabel">
            <select class="form-select" id="masterGameTypeToolbar" onchange="handleMasterGameToolbarChange()" title="${escapeHtml(getMasterGameTypeLabel(slide.gameType || 'race'))}">
              ${getMasterGameTypeOptionsHtml(slide.gameType || 'race')}
            </select>
            <span class="ve-select-fixedlabel-text">Loại trò chơi</span>
          </div>
        </div>

        <div class="form-group">
          <div class="ve-select-fixedlabel">
            <select class="form-select" id="mazeDifficultyToolbar" onchange="handleMasterGameToolbarChange()" ${mazeDisabled ? 'disabled' : ''} title="${escapeHtml(getMazeDifficultyLabel(mazeDifficulty))}">
              <option value="1" ${mazeDifficulty === 1 ? 'selected' : ''}>1 - Dễ</option>
              <option value="2" ${mazeDifficulty === 2 ? 'selected' : ''}>2 - Vừa</option>
              <option value="3" ${mazeDifficulty === 3 ? 'selected' : ''}>3 - Chuẩn</option>
              <option value="4" ${mazeDifficulty === 4 ? 'selected' : ''}>4 - Khó</option>
              <option value="5" ${mazeDifficulty === 5 ? 'selected' : ''}>5 - Rất khó</option>
            </select>
            <span class="ve-select-fixedlabel-text">Độ khó mê cung</span>
          </div>
        </div>
        ` : ''}

        ${hasParentMasterSelect ? `
        <div class="form-group">
          <div class="ve-select-fixedlabel">
            <select class="form-select" id="parentMasterId" onchange="updateSlideData()" title="${escapeHtml(selectedMasterLabel)}">
              <option value="">(Không thuộc master)</option>
              ${masterOptionsHtml}
            </select>
            <span class="ve-select-fixedlabel-text">thuộc master (nếu có)</span>
          </div>
        </div>
        ` : ''}

        ${_veShouldShowTimeLimit(slide) && !useCanvasOnlyInteractiveEditor ? `
        <div class="form-group" style="margin-bottom:0; align-self:end;">
          ${_veTimeLimitCompactHtml(slide, {
            selectId: 'veTimeLimitSec',
            label: 'Tự kết thúc',
            title: 'Thời gian tự kết thúc và đếm ngược của câu hỏi',
            wrapStyle: 'display:inline-flex;align-items:center;gap:6px;padding:7px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;font-size:12px;font-weight:800;color:#1e40af;white-space:nowrap;cursor:pointer;height:42px;box-sizing:border-box;',
            selectStyle: 'border:none;background:transparent;font-size:12px;font-weight:900;color:#1e40af;padding:0 2px;min-width:58px;cursor:pointer;appearance:none;-webkit-appearance:none;'
          })}
        </div>
        ` : ''}

        <div class="form-group" style="margin-bottom:0;">
          <input type="text" class="form-input" id="slideTitle" value="${escapeHtml(slide.title || '')}" 
            oninput="updateSlideData()" placeholder="${escapeHtml(getQuestionTypePlaceholder(slide.type))}" title="Tiêu đề câu hỏi (${escapeHtml(selectedTypeLabel)})">
        </div>
      </div>
      <div class="input-hint" style="margin-top:6px;">
        ${showMasterToolbarControls
          ? '<strong>✅ Master trò chơi:</strong> Bố cục khi giáo viên chơi hiển thị ngay trên canvas. Các tham số game được đặt trực tiếp trên thanh công cụ này.'
          : '<strong>✅ Master:</strong> Nếu chọn, slide này sẽ là "slide con" và hiển thị đúng phân cấp dưới master đã chọn.'}
      </div>
      ` : ''}

        ${isChildOfMediaMaster ? `
        <div class="form-group" style="min-width: 220px;">
          <label class="form-label">Mục thời gian (giây)</label>
          <input type="number" class="form-input" id="mediaCueTimeSec" min="0" step="0.1" value="${escapeHtml(String(Number.isFinite(Number(slide.timeSec)) ? Number(slide.timeSec) : 0))}" oninput="updateSlideData()" />
          <div class="input-hint">
            Khi nhạc/video chữy tải mốc này, hệ thống sẽ bật popup câu hỏi.
          </div>
        </div>
        ` : ''}

      </div>

      ${(!useTwoColsEditor) ? canvasEditorHTML : ''}
    </div>
    ` : ''}
    ${(useTwoColsEditor) ? `
    <div class="editor-two-cols">
      <div class="editor-col-left">${canvasEditorHTML}</div>
      <div class="editor-col-right">
    ` : ''}
  `;

  // Render based on question type
  switch (slide.type) {
    case 'choice':
      editorHTML += useCanvasOnlyInteractiveEditor ? renderCanvasOnlyMetaEditor(slide) : renderChoiceEditor(slide);
      break;
    case 'multiple':
      editorHTML += useCanvasOnlyInteractiveEditor ? renderCanvasOnlyMetaEditor(slide) : renderMultipleEditor(slide);
      break;
    case 'boolean':
      editorHTML += useCanvasOnlyInteractiveEditor ? renderCanvasOnlyMetaEditor(slide) : renderBooleanEditor(slide);
      break;
    case 'fill':
    case 'fillkeotha':
      editorHTML += renderFillEditor(slide);
      break;
    case 'sort':
    case 'sapxepcau':
      editorHTML += useCanvasOnlyInteractiveEditor ? renderCanvasOnlyMetaEditor(slide) : renderSortEditor(slide);
      break;
    case 'ghepnoi':
      editorHTML += useCanvasOnlyInteractiveEditor ? renderCanvasOnlyMetaEditor(slide) : renderGhepNoiEditor(slide);
      break;
    case 'ghephinh':
      editorHTML += useCanvasOnlyInteractiveEditor ? renderCanvasOnlyMetaEditor(slide) : renderGhepHinhEditor(slide);
      break;
    case 'quantam':
      editorHTML += renderQuanTamEditor(slide);
      break;
    case 'binhchonsao':
      editorHTML += renderBinhChonSaoEditor(slide);
      break;
    case 'essay':
      editorHTML += renderEssayEditor(slide);
      break;
    case 'upload':
      editorHTML += renderUploadEditor(slide);
      break;
    case 'peergrade':
      editorHTML += renderPeergradeEditor(slide);
      break;
    case 'rubric':
      editorHTML += renderRubricEditor(slide);
      break;
    case 'mindmap':
      editorHTML += renderMindmapEditor(slide);
      break;
    case 'info':
      editorHTML += `
        <div class="form-group hint-group">
          <div class="input-hint">
            <strong>📝 Cách dùng:</strong> Thêm Text/Hình/Video/Shape/bằng/Biểu đồ và kéo thả tự do trên canvas.
            Khi lưu bài giảng, bố cục sẽ được lưu đúng JSON và khi trình chiếu sẽ hiển thị đúng y như thiết kế.
          </div>
        </div>
        <div class="form-group sli-infor-host-group">
          <div id="slideInforEditorHost" style="border:1px solid #cbd5e1; border-radius:8px; background:#f1f5f9; padding:4px;"></div>
        </div>
      `;
      break;
    case 'masterinfor':
      editorHTML += `
        <div class="form-group hint-group">
          <div class="input-hint">
            <strong>✅ Slide master infor:</strong> thiết kế bố cục như Slide infor, và dùng khung (shape) để trình chiếu lần lượt các câu hỏi con trong iframe.
          </div>
        </div>
        <div class="form-group sli-infor-host-group">
          <div id="slideInforEditorHost" style="border:1px solid #cbd5e1; border-radius:8px; background:#f1f5f9; padding:4px;"></div>
        </div>
      `;
      break;
    case 'content':
      editorHTML += renderContentEditor(slide);
      break;
    case 'mastermedia':
      editorHTML += renderMasterMediaEditor(slide);
      break;
    case 'master':
      editorHTML += renderMasterEditor(slide);
      break;
  }

  // Đóng wrapper 2 cột cho các loại câu hỏi dùng canvas + đáp án
  if (useTwoColsEditor) {
    editorHTML += `</div></div>`;
  }

  editorContent.innerHTML = editorHTML;

  // SlideInfor editor: remove extra top whitespace in the editor panel
  editorContent.classList.toggle('sli-infor-mode', !!isSlideInfor);
  editorContent.classList.toggle('qcanvas-focus-mode', !!(!isSlideInfor && useCanvasOnlyInteractiveEditor));

  // Apply SlideInfor top panel collapse state (only for type: info)
  editorContent.classList.toggle('sli-top-collapsed', !!(isSlideInfor && slideInforTopCollapsed));

  // SlideInfor editor mount
  slideInforEditorApi = null;
  slideInforEditorMode = '';
  slideInforEditorSlideIndex = -1;
  if (isSlideInfor) {
    const host = document.getElementById('slideInforEditorHost');
    if (host && window.SlideInfor && typeof window.SlideInfor.mountEditorForSlide === 'function') {
      slideInforSuppressFirstChange = true;

      // Initialize asset URL snapshot for this slide so we can auto-clean on design edits.
      try {
        if (slide?.id) __slideAssetUrlSnapshotBySlideId.set(String(slide.id), snapshotSlideAssetUrls(slide));
      } catch (_) {}

      // Keep master schema normalized while in the editor.
      // Do NOT create master config by default.
      try { ensureSlideInforMasterConfig(slide, { createIfMissing: false, ensureFrame: true }); } catch (_) {}

      slideInforEditorApi = window.SlideInfor.mountEditorForSlide(host, slide, {
        suppressFirstChange: true,
        onDesignChange: () => {
          // Avoid marking dirty just because the editor mounted.
          if (slideInforSuppressFirstChange) {
            slideInforSuppressFirstChange = false;
            return;
          }

          // Auto delete orphaned uploaded assets removed from SlideInfor design.
          try {
            const sid = slide?.id ? String(slide.id) : '';
            const before = sid ? (__slideAssetUrlSnapshotBySlideId.get(sid) || new Set()) : new Set();
            const after = snapshotSlideAssetUrls(slide);
            const removed = diffRemovedUrls(before, after);
            if (removed.length) {
              removed.forEach((u) => {
                try { void maybeDeleteOrphanLessonAssetUrl(u); } catch (_) {}
              });
            }
            if (sid) __slideAssetUrlSnapshotBySlideId.set(sid, after);
          } catch (_) {}

          // Sync SlideInfor master frame after any edit.
          // Do NOT create master config by default.
          try { ensureSlideInforMasterConfig(slide, { createIfMissing: false, ensureFrame: true }); } catch (_) {}

          isDirty = true;
          scheduleSlideInforUiUpdate();
        },
        // Integrations for SlideInfor ribbon tools
        getQuestionTypeOptions: () => getQuestionTypesForSelect().map(t => ({ value: t.value, label: t.label })),
        getQuestionType: () => String(slides[currentSlideIndex]?.type || ''),
        setQuestionType: (nextType) => {
          return tryChangeCurrentSlideType(String(nextType || ''), { uiRevert: null });
        },
        getTimeLimitSec: () => Number(slides[currentSlideIndex]?.timeLimitSec) || 0,
        setTimeLimitSec: (val) => {
          const s = slides[currentSlideIndex];
          if (!s) return;
          s.timeLimitSec = (Number.isFinite(val) && val > 0) ? val : undefined;
          isDirty = true;
        },

        // Parent master integration
        getParentMasterOptions: () => {
          const masters = getMasterSlides();
          const masterInfors = slides.filter(s => s && typeof s === 'object' && s.id && String(s.type || '') === 'masterinfor');
          return [...masters, ...masterInfors].map(m => {
            const idx = slides.findIndex(s => s && s.id === m.id);
            const slideNo = idx >= 0 ? (idx + 1) : null;
            const t = String(m.type || '');
            const kind = t === 'masterinfor' ? 'Master infor' : (t === 'mastermedia' ? 'Master media' : 'Master câu hỏi');
            const base = stripHtmlToText(m.text || '').trim();
            const label = slideNo ? `Slide ${slideNo} • ${kind}${base ? ' • ' + base : ''}` : kind;
            return { id: String(m.id), label };
          });
        },
        getParentMasterId: () => String(slides[currentSlideIndex]?.parentMasterId || ''),
        setParentMasterId: (nextId) => {
          const slide = slides[currentSlideIndex];
          if (!slide) return false;
          const prevId = String(slide.parentMasterId || '');
          const next = String(nextId || '');
          if (prevId === next) return true;
          maybePushUndoCheckpoint('parentMaster');
          slide.parentMasterId = next || undefined;
          isDirty = true;
          renderSlidesList();
          return true;
        },

        // Keep old callbacks for backward compatibility (unused by current tools)
        onToggleTopPanel: () => {
          try { toggleSlideInforTopPanel(); } catch (_) {}
        },
        getTopPanelCollapsed: () => !!slideInforTopCollapsed,
        onRequestUpload: async ({ oldUrl, kind }) => {
          return await requestSlideInforAssetUpload({ oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onRequestUploadBlob: async ({ blob, filename, oldUrl, kind }) => {
          return await requestSlideInforAssetUploadBlob({ blob, filename, oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onRequestImportUrl: async ({ url, oldUrl, kind }) => {
          return await requestSlideInforImportImageUrl({ url: String(url || ''), oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onRequestImportLocal: async ({ localPath, oldUrl, kind }) => {
          return await requestSlideInforImportLocalAsset({ localPath: String(localPath || ''), oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onDeleteAsset: (assetUrl) => {
          // Delete asset file when element is removed
          if (!assetUrl || !lessonPath) return;
          const normalized = assetUrl.startsWith('data/') ? '/' + assetUrl : assetUrl;
          const assetsPrefix = getLessonAssetsUrlPrefix();
          if (assetsPrefix && normalized.startsWith(String(assetsPrefix))) {
            fetch('/api/lesson/delete-asset', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path: lessonPath, url: normalized })
            }).then(r => r.json()).then(data => {
              if (data && data.success && data.deleted) {
                console.log('🗑️ Deleted asset:', normalized);
              }
            }).catch(e => console.warn('Delete asset failed:', e));
          }
        }
      });

      slideInforEditorMode = 'slideinfor';
      slideInforEditorSlideIndex = Number(currentSlideIndex);
    }

    // Dock SlideInfor properties above the preview, and auto show/hide preview based on selection.
    const dockedPropsEl = dockSlideInforPropsIntoPreviewPanel(host);
    bindSlideInforAutoPreviewVisibility(dockedPropsEl);
  } else {
    if (isCanvasOnlyInteractiveType(slide.type)) {
      ensureCanvasOnlyQuestionDesign(slide);
      syncCanvasOnlyQuestionDataFromDesign(slide);
    }
    const qHost = document.getElementById('questionContentSlideInforHost');
    if (qHost && window.SlideInfor && typeof window.SlideInfor.mountEditor === 'function') {
      const qDesign = buildQuestionEditorDesignForSlide(slide);
      const qStored = normalizeQuestionDesignForStorage(qDesign);
      if (qStored) slide.questionDesign = qStored;

      slideInforEditorApi = window.SlideInfor.mountEditor(qHost, {
        design: qDesign,
        onChange: (nextDesign) => {
          const stored = normalizeQuestionDesignForStorage(nextDesign);
          if (stored) {
            slide.questionDesign = stored;
            if (isCanvasOnlyInteractiveType(slide.type)) {
              syncCanvasOnlyQuestionDataFromDesign(slide);
            }
            delete slide.text;
            delete slide.url;
          }

          try {
            const sid = slide?.id ? String(slide.id) : '';
            const before = sid ? (__slideAssetUrlSnapshotBySlideId.get(sid) || new Set()) : new Set();
            const after = snapshotSlideAssetUrls(slide);
            const removed = diffRemovedUrls(before, after);
            if (removed.length) {
              removed.forEach((u) => {
                try { void maybeDeleteOrphanLessonAssetUrl(u); } catch (_) {}
              });
            }
            if (sid) __slideAssetUrlSnapshotBySlideId.set(sid, after);
          } catch (_) {}

          isDirty = true;
          scheduleSlideInforUiUpdate();
          try { setTimeout(() => mountQuestionLayerRibbonTool(qHost, slide), 0); } catch (_) {}
          try { setTimeout(() => mountQuestionLayerRibbonTool(qHost, slides[currentSlideIndex] || slide), 120); } catch (_) {}
          try { setTimeout(() => mountQuestionLayerRibbonTool(qHost, slides[currentSlideIndex] || slide), 320); } catch (_) {}
          try { setTimeout(() => lockQcanvasSpecialOptionControls(qHost), 0); } catch (_) {}
          try { setTimeout(() => reflowCanvasOptionRowsByDom(qHost), 0); } catch (_) {}
        },
        onRequestUpload: async ({ oldUrl, kind }) => {
          return await requestSlideInforAssetUpload({ oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onRequestUploadBlob: async ({ blob, filename, oldUrl, kind }) => {
          return await requestSlideInforAssetUploadBlob({ blob, filename, oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onRequestImportUrl: async ({ url, oldUrl, kind }) => {
          return await requestSlideInforImportImageUrl({ url: String(url || ''), oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        onRequestImportLocal: async ({ localPath, oldUrl, kind }) => {
          return await requestSlideInforImportLocalAsset({ localPath: String(localPath || ''), oldUrl: String(oldUrl || ''), kind: String(kind || '') });
        },
        getQuestionType: () => String(slides[currentSlideIndex]?.type || ''),
        getTimeLimitSec: () => Number(slides[currentSlideIndex]?.timeLimitSec) || 0,
        setTimeLimitSec: (val) => {
          const s = slides[currentSlideIndex];
          if (!s) return;
          s.timeLimitSec = (Number.isFinite(val) && val > 0) ? val : undefined;
          isDirty = true;
        }
      });

      slideInforEditorMode = 'question';
      slideInforEditorSlideIndex = Number(currentSlideIndex);

      try {
        if (slide?.id) __slideAssetUrlSnapshotBySlideId.set(String(slide.id), snapshotSlideAssetUrls(slide));
      } catch (_) {}

      try { mountQuestionLayerRibbonTool(qHost, slide); } catch (_) {}
      try { setTimeout(() => mountQuestionLayerRibbonTool(qHost, slides[currentSlideIndex] || slide), 120); } catch (_) {}
      try { setTimeout(() => mountQuestionLayerRibbonTool(qHost, slides[currentSlideIndex] || slide), 320); } catch (_) {}
      try { lockQcanvasSpecialOptionControls(qHost); } catch (_) {}
      try { setTimeout(() => reflowCanvasOptionRowsByDom(qHost), 0); } catch (_) {}

      try {
        if (!qHost.__qcanvasRowActionBound) {
          qHost.__qcanvasRowActionBound = true;
          qHost.addEventListener('click', (ev) => {
            const btn = ev?.target?.closest ? ev.target.closest('[data-qcanvas-action]') : null;
            if (!btn) return;
            const action = String(btn.getAttribute('data-qcanvas-action') || '').trim();
            if (!action) return;
            const row = btn.closest('[data-option-index]');
            const idx = Number(btn.getAttribute('data-option-index') || row?.getAttribute('data-option-index'));
            const addBelow = String(btn.getAttribute('data-qcanvas-add-below') || '').trim() === '1';
            ev.preventDefault();
            ev.stopPropagation();
            if (action === 'add-option') addCanvasOptionRow();
            if (action === 'add-option-at' && Number.isFinite(idx)) addCanvasOptionRowAt(idx + 1);
            if (addBelow && Number.isFinite(idx)) addCanvasOptionRowAt(idx + 1);
            if (action === 'remove-option') removeCanvasOptionRow();
            if (action === 'toggle-correct' && Number.isFinite(idx)) toggleCanvasOptionCorrect(idx);
            if (action === 'delete-row' && Number.isFinite(idx)) removeCanvasOptionRowAt(idx);
            if (action === 'move-up' && Number.isFinite(idx)) moveCanvasOptionRow(idx, idx - 1);
            if (action === 'move-down' && Number.isFinite(idx)) moveCanvasOptionRow(idx, idx + 1);
            try { lockQcanvasSpecialOptionControls(qHost); } catch (_) {}
          }, true);
        }
      } catch (_) {}

      try {
        if (!qHost.__qcanvasOptionKeyBound) {
          qHost.__qcanvasOptionKeyBound = true;
          qHost.addEventListener('keydown', (ev) => {
            if (ev.isComposing) return;
            const target = ev?.target;
            const inLocked = !!(target && target.closest && target.closest('[data-qcanvas-locked="1"]'));
            if (inLocked) {
              ev.preventDefault();
              ev.stopPropagation();
              return;
            }
            const isOptionValue = !!(target && target.closest && target.closest('[data-qcanvas-role="option-value"]'));
            if (!isOptionValue) return;
            const row = target.closest('[data-option-index]');
            const idx = Number(row?.getAttribute('data-option-index'));
            if (!Number.isFinite(idx)) return;

            if (ev.key === 'Enter' && ev.ctrlKey) {
              ev.preventDefault();
              ev.stopPropagation();
              addCanvasOptionRowAt(idx + 1);
              try { lockQcanvasSpecialOptionControls(qHost); } catch (_) {}
              return;
            }

            if (ev.key === 'Enter' && !ev.ctrlKey) {
              setTimeout(() => {
                try { reflowCanvasOptionRowsByDom(qHost); } catch (_) {}
              }, 0);
              return;
            }

            if (ev.key === 'Backspace') {
              const txt = String(target.textContent || '').replace(/\u00a0/g, ' ').trim();
              if (!txt) {
                ev.preventDefault();
                ev.stopPropagation();
                removeCanvasOptionRowAt(idx);
                try { lockQcanvasSpecialOptionControls(qHost); } catch (_) {}
              }
            }
          }, true);

          qHost.addEventListener('input', (ev) => {
            const target = ev?.target;
            const isOptionValue = !!(target && target.closest && target.closest('[data-qcanvas-role="option-value"]'));
            if (!isOptionValue) return;
            try { reflowCanvasOptionRowsByDom(qHost); } catch (_) {}
          }, true);
        }
      } catch (_) {}

      try {
        if (!qHost.__qcanvasOptionDragBound) {
          qHost.__qcanvasOptionDragBound = true;

          qHost.addEventListener('dragstart', (ev) => {
            const dragEl = ev?.target?.closest ? ev.target.closest('[data-qcanvas-drag="option"][data-option-index]') : null;
            if (!dragEl) return;
            const idx = Number(dragEl.getAttribute('data-option-index'));
            if (!Number.isFinite(idx)) return;
            __qcanvasDragOptionIndex = idx;
            try {
              if (ev.dataTransfer) {
                ev.dataTransfer.effectAllowed = 'move';
                ev.dataTransfer.setData('text/plain', String(idx));
              }
            } catch (_) {}
          }, true);

          qHost.addEventListener('dragover', (ev) => {
            const row = ev?.target?.closest ? ev.target.closest('[data-option-index]') : null;
            if (!row) return;
            ev.preventDefault();
            try { if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move'; } catch (_) {}
          }, true);

          qHost.addEventListener('drop', (ev) => {
            const row = ev?.target?.closest ? ev.target.closest('[data-option-index]') : null;
            if (!row) return;
            ev.preventDefault();
            const toIdx = Number(row.getAttribute('data-option-index'));
            let fromIdx = Number(__qcanvasDragOptionIndex);
            if (!Number.isFinite(fromIdx)) {
              try { fromIdx = Number(ev.dataTransfer?.getData('text/plain')); } catch (_) {}
            }
            __qcanvasDragOptionIndex = -1;
            if (!Number.isFinite(fromIdx) || !Number.isFinite(toIdx)) return;
            moveCanvasOptionRow(fromIdx, toIdx);
          }, true);

          qHost.addEventListener('dragend', () => {
            __qcanvasDragOptionIndex = -1;
          }, true);
        }
      } catch (_) {}

      if (Number.isFinite(__qcanvasPendingFocusOptionIndex) && __qcanvasPendingFocusOptionIndex >= 0) {
        try {
          const focusIdx = Number(__qcanvasPendingFocusOptionIndex);
          __qcanvasPendingFocusOptionIndex = -1;
          setTimeout(() => {
            const node = qHost.querySelector(`[data-option-index="${focusIdx}"] [data-qcanvas-role="option-value"]`);
            if (!node) return;
            try { node.focus({ preventScroll: true }); } catch { try { node.focus(); } catch (_) {} }
          }, 0);
        } catch (_) {
          __qcanvasPendingFocusOptionIndex = -1;
        }
      }
    }

    // Non-info slides: clear docked SlideInfor props and keep preview section visible.
    clearSlideInforPreviewAutoObserver();
    dockSlideInforPropsIntoPreviewPanel(null);
    setPreviewSectionHidden(false);
  }

  // Track URL changes to delete old uploaded asset when user replaces it
  const urlEl = document.getElementById('slideUrl');
  if (urlEl) {
    urlEl.dataset.prevUrl = slides[currentSlideIndex]?.url || '';
    urlEl.addEventListener('blur', handleSlideUrlBlur);

    // Live inline preview under the URL input
    try {
      if (!urlEl.__veInlinePreviewBound) {
        urlEl.__veInlinePreviewBound = true;
        urlEl.addEventListener('input', () => {
          try { updateSlideUrlInlinePreview(); } catch (_) {}
        });
      }
      updateSlideUrlInlinePreview();
    } catch (_) {}

    // Paste image link: auto import immediately (no blur required)
    try {
      if (!urlEl.__vePasteImportBound) {
        urlEl.__vePasteImportBound = true;
        urlEl.addEventListener('paste', (e) => {
          try { void maybeImportPastedImageUrlIntoSlideUrl(e); } catch (_) {}
        });
      }
    } catch (_) {}
  }

  // Track ghephinh image URL changes (auto import internet images into lesson assets)
  const imageUrlInputs = document.querySelectorAll('[data-image-url]');
  if (imageUrlInputs && imageUrlInputs.length) {
    imageUrlInputs.forEach((el) => {
      try {
        el.dataset.prevUrl = String(el.value || '');
      } catch (_) {
        // ignore
      }
    });
  }

  // Set current parentMasterId selection (after DOM insertion)
  const pmEl = document.getElementById('parentMasterId');
  if (pmEl) {
    pmEl.value = slide.parentMasterId ? String(slide.parentMasterId) : '';
  }

  // Mindmap: initialize external iframe editor with current data
  if (slide.type === 'mindmap') {
    const frame = document.getElementById('mindmapEditorFrame');
    if (frame) {
      frame.addEventListener('load', () => postMindmapInitToIframe(), { once: true });
      // If already loaded (fast cache), post on next tick
      setTimeout(() => postMindmapInitToIframe(), 0);
    }
    // Toggle outline panel
    const outlinePanel = document.getElementById('mindmapOutlinePanel');
    const outlineToggle = document.getElementById('mindmapOutlineToggle');
    const outlineClose = document.getElementById('mindmapOutlineClose');
    if (outlinePanel && outlineToggle) {
      outlineToggle.addEventListener('click', () => {
        const visible = outlinePanel.style.display !== 'none';
        outlinePanel.style.display = visible ? 'none' : 'flex';
        outlineToggle.style.display = visible ? 'block' : 'none';
      });
    }
    if (outlinePanel && outlineClose) {
      outlineClose.addEventListener('click', () => {
        outlinePanel.style.display = 'none';
        if (outlineToggle) outlineToggle.style.display = 'block';
      });
    }
  }

  // Bind qce-tool buttons (chèn text, hình, video, geometry, math, icon)
  bindQceToolButtons();

  // Choice/Multiple: allow reorder via handle without breaking text selection
  ensureOptionsSortable();
}

async function requestSlideInforAssetUpload({ oldUrl, kind }) {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return null;
  }

  const k = String(kind || '');
  const accept = (k === 'video') ? 'video/*' : (k === 'image') ? 'image/*' : (k === 'audio') ? 'audio/*' : '*/*';
  const file = await new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const f = input.files && input.files[0] ? input.files[0] : null;
      try { input.remove(); } catch (_) {}
      resolve(f);
    }, { once: true });
    input.click();
  });

  if (!file) return null;

  try {
    const form = new FormData();
    form.append('path', lessonPath);
    const assetsPrefix = getLessonAssetsUrlPrefix();
    const normalizedOld = String(oldUrl || '').trim();
    const normalizedOldForCheck = normalizedOld.startsWith('data/') ? '/' + normalizedOld : normalizedOld;
    const oldLooksLikeLessonAsset = !!(assetsPrefix && normalizedOldForCheck && normalizedOldForCheck.startsWith(String(assetsPrefix)));
    const oldForDelete = (oldLooksLikeLessonAsset && !isAssetUrlUsedByOtherSlides(normalizedOldForCheck, currentSlideIndex)) ? normalizedOld : '';
    form.append('oldUrl', String(oldForDelete || ''));
    if (DEFER_ASSET_DELETION_UNTIL_SAVE) form.append('deferDelete', '1');
    form.append('file', file);

    const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: form });

    let data = null;
    try {
      data = await resp.clone().json();
    } catch (_) {
      try {
        const t = await resp.text();
        data = JSON.parse(t);
      } catch (_) {
        data = null;
      }
    }

    if (!data || !data.success) {
      const msg = (data && data.message) ? String(data.message) : `Không thể tải tệp lên (HTTP ${resp.status || 0})`;
      alert('? Lỗi: ' + msg);
      return null;
    }
    showToast('Đã thêm tệp vào Slide infor');
    return String(data.url || '');
  } catch (err) {
    console.error(err);
    alert('? Không thể tải tệp lên.');
    return null;
  }
}

async function requestSlideInforAssetUploadBlob({ blob, filename, oldUrl, kind }) {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return null;
  }

  const b = blob instanceof Blob ? blob : null;
  if (!b) return null;

  let name = String(filename || '').trim();
  if (!name) {
    const ext = (String(kind || '') === 'video') ? '.webm' : '';
    name = `record_${Date.now()}${ext}`;
  }
  if (!/\.[a-z0-9]{2,6}$/i.test(name)) {
    if (String(kind || '') === 'video') name += '.webm';
  }

  try {
    const form = new FormData();
    form.append('path', lessonPath);
    const assetsPrefix = getLessonAssetsUrlPrefix();
    const normalizedOld = String(oldUrl || '').trim();
    const normalizedOldForCheck = normalizedOld.startsWith('data/') ? '/' + normalizedOld : normalizedOld;
    const oldLooksLikeLessonAsset = !!(assetsPrefix && normalizedOldForCheck && normalizedOldForCheck.startsWith(String(assetsPrefix)));
    const oldForDelete = (oldLooksLikeLessonAsset && !isAssetUrlUsedByOtherSlides(normalizedOldForCheck, currentSlideIndex)) ? normalizedOld : '';
    form.append('oldUrl', String(oldForDelete || ''));
    if (DEFER_ASSET_DELETION_UNTIL_SAVE) form.append('deferDelete', '1');
    form.append('file', b, name);

    const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: form });

    let data = null;
    try {
      data = await resp.clone().json();
    } catch (_) {
      try {
        const t = await resp.text();
        data = JSON.parse(t);
      } catch (_) {
        data = null;
      }
    }

    if (!data || !data.success) {
      const msg = (data && data.message) ? String(data.message) : `Không thể tải tệp lên (HTTP ${resp.status || 0})`;
      alert('? Lỗi: ' + msg);
      return null;
    }
    console.log('[Upload] Success, data:', data);
    showToast('Đã tải tệp lên');
    return String(data.url || '');
  } catch (err) {
    console.error(err);
    alert('? Không thể tải tệp lên.');
    return null;
  }
}

async function requestSlideInforImportLocalAsset({ localPath, oldUrl, kind }) {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return null;
  }

  const lp = String(localPath || '').trim();
  if (!lp) return null;

  try {
    const safeOld = getSafeOldLessonAssetForDelete(oldUrl, currentSlideIndex);
    const resp = await fetch('/api/lesson/import-local-asset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: lessonPath, localPath: lp, oldUrl: String(safeOld || ''), kind: String(kind || '') })
    });
    const data = await resp.json();
    if (data && data.success && data.url) {
      showToast('Đã nhập tệp từ máy');
      return String(data.url);
    }
    alert('? Lỗi: ' + String((data && data.message) || 'Không thị nhập tệp'));
    return null;
  } catch (err) {
    console.error(err);
    alert('? Không thị nhập tệp.');
    return null;
  }
}

async function requestSlideInforImportImageUrl({ url, oldUrl, kind }) {
  const u = String(url || '').trim();
  if (!u) return null;
  if (String(kind) !== 'image') return null;
  if (!lessonPath) return null;

  // Only import http(s) images. Videos stay as external links.
  if (!/^httpsẽ:\/\//i.test(u)) return null;
  if (/\.(mp4|webm|ogg|mov|avi)(\?|#|$)/i.test(u)) return null;

  try {
    const safeOld = getSafeOldLessonAssetForDelete(oldUrl, currentSlideIndex);
    const resp = await fetch('/api/lesson/import-image-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: lessonPath, url: u, oldUrl: String(safeOld || '') })
    });
    const data = await resp.json();
    if (data && data.success && data.url) {
      showToast('Đã tải ảnh vẽ thu mốc bài giảng');
      return String(data.url);
    }
  } catch (err) {
    console.warn('import-image-url failed', err);
  }
  return null;
}

function renderMasterEditor(slide) {
  const masterId = String(slide?.id || '');
  const childSlides = slides
    .map((s, index) => ({ slide: s, index }))
    .filter(({ slide: item }) => item && item.parentMasterId && masterId && String(item.parentMasterId) === masterId);
  const childrenCount = childSlides.length;

  const supportedTypes = new Set(['choice', 'multiple', 'boolean']);
  const candidateRows = slides
    .map((item, index) => ({ slide: item, index }))
    .filter(({ slide: item }) => {
      if (!item || typeof item !== 'object') return false;
      if (!item.id || String(item.id) === masterId) return false;
      const type = String(item.type || '').trim().toLowerCase();
      return supportedTypes.has(type);
    });

  const assignedIds = new Set(childSlides.map(({ slide: item }) => String(item?.id || '')));
  const assignedHtml = childSlides.length
    ? childSlides.map(({ slide: item, index }) => {
        const type = String(item.type || '').trim().toLowerCase();
        const label = String(item.title || item.text || getQuestionTypePlaceholder(type) || 'Câu hỏi').trim();
        const shortLabel = escapeHtml(label.length > 96 ? `${label.slice(0, 96)}...` : label);
        return `
          <div style="display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border:1px solid #dbeafe; border-radius:10px; background:#f8fbff; margin-top:8px;">
            <div style="flex:1; min-width:0;">
              <div style="font-weight:800; color:#0f172a;">Slide ${index + 1} • ${escapeHtml(String(type || 'choice').toUpperCase())}</div>
              <div style="color:#475569; margin-top:4px; line-height:1.5; word-break:break-word;">${shortLabel}</div>
            </div>
            <button type="button" class="btn btn-secondary" onclick="unassignQuestionFromMaster('${escapeHtml(String(item.id || ''))}')" style="white-space:nowrap;">Gỡ</button>
          </div>`;
      }).join('')
    : '<div style="padding:12px; border:1px dashed #cbd5e1; border-radius:10px; color:#64748b; background:#f8fafc;">Chưa có câu hỏi trắc nghiệm nào được gán cho mê cung này.</div>';

  const candidateHtml = candidateRows.length
    ? candidateRows.map(({ slide: item, index }) => {
        const id = String(item.id || '');
        const type = String(item.type || '').trim().toLowerCase();
        const checked = assignedIds.has(id);
        const otherMasterId = item.parentMasterId ? String(item.parentMasterId) : '';
        const isLockedToOtherMaster = !!(otherMasterId && otherMasterId !== masterId);
        const ownerLabel = isLockedToOtherMaster
          ? (() => {
              const owner = slides.find((x) => x && x.id && String(x.id) === otherMasterId);
              const ownerText = String(owner?.title || owner?.text || 'master khác').trim();
              return `Đang thuộc: ${escapeHtml(ownerText || 'master khác')}`;
            })()
          : 'Có thể gán vào mê cung này';
        const rawLabel = String(item.title || item.text || getQuestionTypePlaceholder(type) || 'Câu hỏi').trim();
        const label = escapeHtml(rawLabel.length > 90 ? `${rawLabel.slice(0, 90)}...` : rawLabel);
        return `
          <label style="display:flex; gap:10px; align-items:flex-start; padding:10px 12px; border:1px solid ${checked ? '#93c5fd' : '#e2e8f0'}; border-radius:10px; background:${checked ? '#eff6ff' : '#ffffff'}; margin-top:8px; ${isLockedToOtherMaster ? 'opacity:0.55;' : ''}">
            <input type="checkbox" ${checked ? 'checked' : ''} ${isLockedToOtherMaster ? 'disabled' : ''} onchange="toggleQuestionAssignmentForMaster('${escapeHtml(id)}', this.checked)">
            <div style="flex:1; min-width:0;">
              <div style="font-weight:800; color:#0f172a;">Slide ${index + 1} • ${escapeHtml(String(type || 'choice').toUpperCase())}</div>
              <div style="color:#475569; margin-top:4px; line-height:1.5; word-break:break-word;">${label}</div>
              <div style="color:${isLockedToOtherMaster ? '#b45309' : '#64748b'}; margin-top:4px; font-size:12px;">${ownerLabel}</div>
            </div>
          </label>`;
      }).join('')
    : '<div style="padding:12px; border:1px dashed #cbd5e1; border-radius:10px; color:#64748b; background:#f8fafc;">Chưa có slide trắc nghiệm 1 đáp án, nhiều đáp án hoặc đúng/sai để gán.</div>';

  return `
    <div class="form-group hint-group">
      <div class="input-hint">
        <strong>✅ Master trò chơi:</strong> Master này hiện có ${childrenCount} slide con. Phần xem trước khi giáo viên chơi nằm ngay trên canvas phía trên, còn các tham số game đã được đưa lên thanh công cụ.
      </div>
    </div>

    <div class="form-group hint-group">
      <div class="input-hint">
        <strong>🎯 Gán câu hỏi cho mê cung nhặt chìa:</strong> Đánh dấu các câu hỏi <strong>trắc nghiệm</strong> bên dưới để dùng làm chìa khóa trong game. Hệ thống sẽ tái dùng cơ chế <strong>slide con</strong> hiện có nên không đổi cấu trúc dữ liệu bài giảng.
      </div>
    </div>

    <div class="form-group" style="display:grid; grid-template-columns:minmax(280px,0.9fr) minmax(320px,1.1fr); gap:14px; align-items:start;">
      <div style="min-width:0;">
        <div style="font-weight:900; color:#0f172a; margin-bottom:8px;">🗝️ Câu hỏi đang gán (${childrenCount})</div>
        <div style="max-height:320px; overflow:auto; padding-right:4px;">${assignedHtml}</div>
      </div>
      <div style="min-width:0;">
        <div style="font-weight:900; color:#0f172a; margin-bottom:8px;">➕ Danh sách câu hỏi trắc nghiệm có thể gán</div>
        <div style="max-height:320px; overflow:auto; padding-right:4px;">${candidateHtml}</div>
      </div>
    </div>
  `;
}

function toggleQuestionAssignmentForMaster(questionSlideId, checked) {
  const masterSlide = slides[currentSlideIndex];
  if (!masterSlide || String(masterSlide.type || '') !== 'master') return;
  const targetId = String(questionSlideId || '').trim();
  if (!targetId) return;

  const target = slides.find((item) => item && item.id && String(item.id) === targetId);
  if (!target) return;

  if (checked) {
    target.parentMasterId = String(masterSlide.id || '');
  } else if (target.parentMasterId && String(target.parentMasterId) === String(masterSlide.id || '')) {
    target.parentMasterId = undefined;
  }

  markDirty();
  ensureMasterGamePreviewDesign(masterSlide, true);
  renderEditor();
  renderSlidesList();
  renderPreview();
}

function unassignQuestionFromMaster(questionSlideId) {
  toggleQuestionAssignmentForMaster(questionSlideId, false);
}

window.toggleQuestionAssignmentForMaster = toggleQuestionAssignmentForMaster;
window.unassignQuestionFromMaster = unassignQuestionFromMaster;

function renderMasterMediaEditor(slide) {
  const childrenCount = slides.filter(s => s && s.parentMasterId && slide?.id && String(s.parentMasterId) === String(slide.id)).length;
  const currentUrl = String(slide.url || '').trim();
  return `
    <div class="form-group hint-group">
      <div class="input-hint">
        <strong>✅ Master media:</strong> Dùng URL để chèn video/nhạc. Các slide con (câu hỏi) sẽ có <strong>Mục thời gian (giây)</strong>.
        Khi trình chiếu, dn đúng mốc thì câu hỏi sẽ bật lên đúng popup cho học sinh tr? lại.
      </div>
    </div>

    <!-- URL Video/Audio -->
    <div class="form-group">
      <label class="form-label">✅ URL Video / nhạc</label>
      <div style="display:flex; gap:8px; align-items:center;">
        <input type="text" class="form-input" id="masterMediaUrl" value="${escapeHtml(currentUrl)}" 
          oninput="updateMasterMediaUrl()" onblur="handleMasterMediaUrlBlur()"
          placeholder="Dán link YouTube, MP4, MP3... hoặc bấm nút chọn tệp">
        <button type="button" class="btn btn-secondary" onclick="uploadMasterMediaFile()" title="Tải video/nhạc lên" style="white-space:nowrap;">
          📁 Chọn tệp
        </button>
      </div>
      <div class="input-hint">hỗ trợ: YouTube, file MP4/WebM/MP3/OGG, hoặc URL trực tiếp</div>
      ${currentUrl ? `
      <div id="masterMediaPreview" style="margin-top:10px;">
        ${renderMasterMediaPreviewHtml(currentUrl)}
      </div>
      ` : ''}
    </div>

    <div class="form-group hint-group">
      <div class="input-hint" style="margin-top:8px;">
        <strong>✅ Hiện có:</strong> ${childrenCount} câu hỏi con. Thêm bằng nút <strong>✅</strong> ở danh sách slide bên trái.
      </div>
    </div>
  `;
}

function renderMasterMediaPreviewHtml(url) {
  if (!url) return '';
  const videoId = extractYouTubeId(url);
  if (videoId) {
    return `<iframe src="https://www.youtube.com/embed/${escapeHtml(videoId)}" style="width:100%;max-width:400px;height:225px;border-radius:8px;border:1px solid #cbd5e1;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
  }
  const ext = String(url.split('?')[0].split('.').pop() || '').toLowerCase();
  if (['mp4', 'webm', 'ogg', 'mov'].includes(ext) || url.includes('/video')) {
    return `<video src="${escapeHtml(url)}" controls style="width:100%;max-width:400px;border-radius:8px;"></video>`;
  }
  if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext) || url.includes('/audio')) {
    return `<audio src="${escapeHtml(url)}" controls style="width:100%;max-width:400px;"></audio>`;
  }
  // Fallback: try as video
  return `<video src="${escapeHtml(url)}" controls style="width:100%;max-width:400px;border-radius:8px;"></video>`;
}

function updateMasterMediaUrl() {
  if (_veIsComposing) { _veCompositionPending = true; return; }
  if (currentSlideIndex === -1 || !slides[currentSlideIndex]) return;
  const el = document.getElementById('masterMediaUrl');
  if (!el) return;
  slides[currentSlideIndex].url = String(el.value || '').trim();
  markDirty();
  _veDebouncedRender();
}

async function handleMasterMediaUrlBlur() {
  if (currentSlideIndex === -1 || !slides[currentSlideIndex]) return;
  const el = document.getElementById('masterMediaUrl');
  if (!el) return;
  const url = String(el.value || '').trim();
  slides[currentSlideIndex].url = url;
  markDirty();
  renderPreview();
  // Re-render preview inline
  const previewHost = document.getElementById('masterMediaPreview');
  if (previewHost) {
    previewHost.innerHTML = renderMasterMediaPreviewHtml(url);
  } else if (url) {
    // Add preview container if not exists
    const container = el.closest('.form-group');
    if (container && !container.querySelector('#masterMediaPreview')) {
      const div = document.createElement('div');
      div.id = 'masterMediaPreview';
      div.style.marginTop = '10px';
      div.innerHTML = renderMasterMediaPreviewHtml(url);
      container.appendChild(div);
    }
  }
}

async function uploadMasterMediaFile() {
  if (currentSlideIndex === -1 || !slides[currentSlideIndex]) return;
  const slide = slides[currentSlideIndex];
  
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'video/*,audio/*,.mp4,.webm,.mp3,.ogg,.wav,.m4a';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    
    if (!lessonPath) {
      showToast('Hãy lưu bài giảng trước khi tải tệp lên');
      return;
    }
    
    showToast('Đang tải lên...');
    
    try {
      const formData = new FormData();
      formData.append('path', lessonPath);
      formData.append('file', file);
      formData.append('oldUrl', String(slide.url || ''));
      
      const resp = await fetch('/api/lesson/upload-asset', {
        method: 'POST',
        body: formData
      });
      const data = await resp.json();
      if (data && data.success && data.url) {
        slide.url = data.url;
        markDirty();
        renderEditor();
        renderPreview();
        showToast('Đã tải lên thành công!');
      } else {
        showToast('Lỗi tải lên: ' + (data?.error || 'Không rõ'));
      }
    } catch (err) {
      console.error('Upload error:', err);
      showToast('Lỗi tải lên: ' + String(err.message || err));
    }
  };
  input.click();
}

async function handleSlideUrlBlur() {
  if (currentSlideIndex === -1) return;

  const urlEl = document.getElementById('slideUrl');
  if (!urlEl) return;

  const prevUrl = (urlEl.dataset.prevUrl || '').trim();
  const newUrl = (getFieldValue('slideUrl') || '').trim();

  if (prevUrl === newUrl) {
    urlEl.dataset.prevUrl = newUrl;
    return;
  }

  // If lesson isn't saved yet, we can't import internet images into lesson assets.
  // Keep prevUrl untouched so once the lesson is saved, blurring again can import.
  if (!lessonPath) {
    if (looksLikeHttpUrl(newUrl) && !looksLikeVideoUrl(newUrl)) {
      showToast('Hãy lưu bài giảng trước để tải ảnh vẽ');
    }
    return;
  }

  // 1) Delete old lesson asset if it belongs to this lesson AND not used by any other slide.
  const assetsPrefix = getLessonAssetsUrlPrefix();
  const normalizedPrev = prevUrl.startsWith('data/') ? '/' + prevUrl : prevUrl;
  if (assetsPrefix && normalizedPrev && normalizedPrev.startsWith(String(assetsPrefix)) && !isAssetUrlUsedByOtherSlides(normalizedPrev, currentSlideIndex)) {
    if (!DEFER_ASSET_DELETION_UNTIL_SAVE) {
      try {
        const resp = await fetch('/api/lesson/delete-asset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: lessonPath, url: normalizedPrev })
        });
        const data = await resp.json();
        if (data && data.success && data.deleted) {
          console.log('📷 Deleted old asset:', normalizedPrev);
        }
      } catch (err) {
        console.warn('✅ Không thđể xóa tệp cu:', err);
      }
    }
  }

  // 2) If new URL is an internet image, download into lesson assets and replace URL
  const normalizedNewUrl = newUrl.trim();
  if (looksLikeHttpUrl(normalizedNewUrl) && !looksLikeVideoUrl(normalizedNewUrl)) {
    try {
      const safeOld = getSafeOldLessonAssetForDelete(prevUrl, currentSlideIndex);
      const resp = await fetch('/api/lesson/import-image-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: lessonPath, url: normalizedNewUrl, oldUrl: String(safeOld || '') })
      });
      const data = await resp.json();
      if (data && data.success && data.url) {
        urlEl.value = data.url;
        updateSlideData();
        urlEl.dataset.prevUrl = data.url;
        showToast('Đã tải ảnh vẽ thu mốc bài giảng');
        return;
      }
    } catch (err) {
      console.warn('✅ Không thể tải ảnh từ link:', err);
    }
  }

  urlEl.dataset.prevUrl = newUrl;
}

function updateSlideUrlInlinePreview() {
  try {
    const urlEl = document.getElementById('slideUrl');
    const host = document.getElementById('slideUrlInlinePreview');
    if (!urlEl || !host) return;

    // Helper: mount the mastermedia cue timeline under the inline preview
    const mountInlineMastermediaTimeline = () => {
      try {
        const slide = (Number.isFinite(Number(currentSlideIndex)) && Number(currentSlideIndex) >= 0) ? slides[Number(currentSlideIndex)] : null;
        if (!slide || String(slide.type || '') !== 'mastermedia') {
          try { window.VeMastermediaTimeline?.disableAutoUpdate?.(); } catch {}
          try { window.VeMastermediaTimeline?.stop?.(host.parentElement || document.body || document); } catch {}
          return;
        }

        const media = host.querySelector('video,audio');
        if (!media) {
          try { window.VeMastermediaTimeline?.disableAutoUpdate?.(); } catch {}
          try { window.VeMastermediaTimeline?.stop?.(host.parentElement || document.body || document); } catch {}
          return;
        }

        const root = host.parentElement || document.body || document;
        if (!window.VeMastermediaTimeline || typeof window.VeMastermediaTimeline.mountOrUpdate !== 'function') return;

        const opts = {
          previewRoot: root,
          minIntervalMs: 140,
          getMarkers: () => {
            try {
              const mid = slide && slide.id ? String(slide.id) : '';
              if (!mid) return [];
              const children = slides
                .filter(s => s && typeof s === 'object' && s.parentMasterId && String(s.parentMasterId) === mid)
                .filter(s => Number.isFinite(Number(s.timeSec)) && Number(s.timeSec) >= 0);
              return children.map(c => ({
                timeSec: Number(c.timeSec),
                title: `${String(c.type || '')}`,
              }));
            } catch {
              return [];
            }
          },
          onPickAtCurrent: (timeSec) => {
            openVeQuestionPickPopup(Number(currentSlideIndex), Number(timeSec));
          },
          onPickAtTime: (timeSec) => {
            openVeQuestionPickPopup(Number(currentSlideIndex), Number(timeSec));
          },
        };

        // Initial mount, then keep it synced via RAF loop (smooth even while scrubbing).
        window.VeMastermediaTimeline.mountOrUpdate(opts);
        window.VeMastermediaTimeline.enableAutoUpdate?.(opts);
      } catch {}
    };

    const raw = String(urlEl.value || '').trim();
    if (!raw) {
      host.innerHTML = '';
      host.style.display = 'none';
      try { window.VeMastermediaTimeline?.disableAutoUpdate?.(); } catch {}
      try { window.VeMastermediaTimeline?.stop?.(host.parentElement || document.body || document); } catch {}
      return;
    }

    // Normalize local/runtime URLs for src usage (do not mutate input while typing)
    let src = raw;
    if (src && !looksLikeHttpUrl(src) && window.MediaUtils.normalizeRuntimeUrl) {
      const normalized = String(window.MediaUtils.normalizeRuntimeUrl(src) || '').trim();
      if (normalized) src = normalized;
    }

    const ytId = extractYouTubeId(raw);
    host.style.display = 'flex';

    if (ytId) {
      host.innerHTML = `
        <iframe
          src="https://www.youtube.com/embed/${escapeHtml(ytId)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
          title="YouTube"
        ></iframe>
      `;
      return;
    }

    const sLower = String(raw).toLowerCase();
    const isDoc = /\.(pdf|doc|docx|xls|xlsx|ppt|pptx)(\?|#|$)/i.test(sLower);
    const looksLikeImageExt = /\.(jpg|jpeg|png|gif|bmp|webp|svg)(\?|#|$)/i.test(sLower);
    const isDataImage = /^data:image\//i.test(raw);

    if (looksLikeVideoUrl(raw)) {
      host.innerHTML = `<video controls src="${escapeHtml(src)}"></video>`;
      try { mountInlineMastermediaTimeline(); } catch {}
      return;
    }

    // Mastermedia audio support (mp3/wav/m4a) so "nhạc" also works.
    if (/\.(mp3|wav|m4a|aac|flac)(\?|#|$)/i.test(sLower)) {
      host.innerHTML = `<audio controls src="${escapeHtml(src)}" style="width:100%"></audio>`;
      try { mountInlineMastermediaTimeline(); } catch {}
      return;
    }

    if (isDataImage || looksLikeImageExt || (looksLikeHttpUrl(raw) && !isDoc)) {
      host.innerHTML = `<img src="${escapeHtml(src)}" alt="Hình ảnh">`;
      try { window.VeMastermediaTimeline?.disableAutoUpdate?.(); } catch {}
      try { window.VeMastermediaTimeline?.stop?.(host.parentElement || document.body || document); } catch {}
      return;
    }

    host.innerHTML = `
      <div style="padding:12px; width:100%; text-align:center;">
        || <a href="${escapeHtml(src)}" target="_blank" rel="noopener noreferrer" style="font-weight:700; text-decoration:none;">${escapeHtml(raw)}</a>
      </div>
    `;
    try { window.VeMastermediaTimeline?.disableAutoUpdate?.(); } catch {}
    try { window.VeMastermediaTimeline?.stop?.(host.parentElement || document.body || document); } catch {}
  } catch (_) {
    // ignore
  }
}

function looksLikeHttpUrl(url) {
  if (window.MediaUtils.isHttpUrl) return window.MediaUtils.isHttpUrl(url);
  return /^httpsẽ:\/\//i.test(String(url || '').trim());
}

function extractFirstHttpUrlFromClipboardEvent(e) {
  try {
    const dt = e && e.clipboardData ? e.clipboardData : null;
    if (!dt) return '';

    const tryPickFromText = (txt) => {
      const s = String(txt || '');
      if (!s) return '';
      const m = s.match(/httpsẽ:\/\/[^\s"'<>]+/i);
      return m ? String(m[0]) : '';
    };

    const uriList = dt.getData ? String(dt.getData('text/uri-list') || '') : '';
    let u = tryPickFromText(uriList);
    if (u) return u;

    const plain = dt.getData ? String(dt.getData('text/plain') || '') : '';
    u = tryPickFromText(plain);
    if (u) return u;

    const html = dt.getData ? String(dt.getData('text/html') || '') : '';
    if (html) {
      const m1 = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (m1 && /^httpsẽ:\/\//i.test(String(m1[1] || ''))) return String(m1[1]);
      const m2 = html.match(/href=["']([^"']+)["']/i);
      if (m2 && /^httpsẽ:\/\//i.test(String(m2[1] || ''))) return String(m2[1]);
      u = tryPickFromText(html);
      if (u) return u;
    }
  } catch (_) {}
  return '';
}

function getSafeOldLessonAssetForDelete(oldUrl, excludingSlideIndex) {
  const assetsPrefix = getLessonAssetsUrlPrefix();
  const normalizedOld = String(oldUrl || '').trim();
  const normalizedOldForCheck = normalizedOld.startsWith('data/') ? '/' + normalizedOld : normalizedOld;
  const oldLooksLikeLessonAsset = !!(assetsPrefix && normalizedOldForCheck && normalizedOldForCheck.startsWith(String(assetsPrefix)));
  if (!oldLooksLikeLessonAsset) return '';
  const ex = Number.isFinite(Number(excludingSlideIndex)) ? Number(excludingSlideIndex) : -1;
  if (isAssetUrlUsedByOtherSlides(normalizedOldForCheck, ex)) return '';
  return normalizedOld;
}

async function maybeImportPastedImageUrlIntoSlideUrl(pasteEvent) {
  const e = pasteEvent;
  if (!e) return;
  if (currentSlideIndex === -1) return;

  const u0 = extractFirstHttpUrlFromClipboardEvent(e);
  if (!u0) return;

  if (!lessonPath) {
    if (looksLikeHttpUrl(u0) && !looksLikeVideoUrl(u0)) {
      showToast('Hãy lưu bài giảng trước để tải ảnh vẽ');
    }
    return;
  }

  // Let the paste populate the input first.
  setTimeout(async () => {
    try {
      const urlEl = document.getElementById('slideUrl');
      if (!urlEl) return;
      const raw = String(urlEl.value || '').trim();
      if (!looksLikeHttpUrl(raw) || looksLikeVideoUrl(raw)) return;

      const prev = String(urlEl.dataset.prevUrl || '').trim();
      const safeOld = getSafeOldLessonAssetForDelete(prev, currentSlideIndex);

      const resp = await fetch('/api/lesson/import-image-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: lessonPath, url: raw, oldUrl: String(safeOld || '') })
      });
      const data = await resp.json();
      if (data && data.success && data.url) {
        urlEl.value = String(data.url);
        urlEl.dataset.prevUrl = String(data.url);
        try { if (slides[currentSlideIndex]) slides[currentSlideIndex].url = String(data.url); } catch {}
        try { updateSlideData(); } catch (_) { isDirty = true; try { renderPreview(); } catch {} }
        showToast('Đã tải ảnh vẽ thu mốc bài giảng');
      }
    } catch (_) {}
  }, 0);
}

function isLocalOrProjectUrl(url) {
  const s = String(url || '').trim();
  if (!s) return false;
  if (looksLikeHttpUrl(s)) return false;
  return s.startsWith('/') || s.startsWith('data/') || s.startsWith('trash/');
}

async function removeBackgroundFromSlideUrlImage() {
  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  const t = String(slide.type || '');
  if (t === 'info' || t === 'masterinfor') {
    showToast('Dùng nút "Xóa nền" trong SlideInfor (chọn ảnh trước)');
    return;
  }

  const urlEl = document.getElementById('slideUrl');
  const rawUrl = String((urlEl ? urlEl.value : slide.url) || '').trim();
  if (!rawUrl) {
    showToast('Chưa có URL ảnh');
    return;
  }
  if (!window.MediaBackgroundRemove?.removeBackgroundFromImageBlob) {
    alert('? Chưa nạp module xóa nền ảnh');
    return;
  }

  try {
    showToast('Ðang xóa nền ảnh…');
    const fetchUrl = normalizeUrlForFetch(rawUrl);
    const resp = await fetch(fetchUrl);
    const blob = await resp.blob();
    if (!String(blob?.type || '').toLowerCase().startsWith('image/')) {
      showToast('URL hiện tại không phải ảnh');
      return;
    }

    const outBlob = await window.MediaBackgroundRemove.removeBackgroundFromImageBlob(blob, { maxDim: 1200, tolerance: 42, feather: 2, autoTolerance: true, edgeSample: 2 });
    const nextUrl = await uploadLessonAssetBlob({
      blob: outBlob,
      filename: `rm_bg_${Date.now()}.png`,
      kind: 'image',
      oldUrl: rawUrl,
      toast: 'Đã xóa nền và lưu ảnh mới'
    });
    if (!nextUrl) return;

    slide.url = nextUrl;
    if (urlEl) {
      urlEl.value = nextUrl;
      try { urlEl.dataset.prevUrl = nextUrl; } catch {}
    }
    try { updateSlideData(); } catch (_) { isDirty = true; try { renderPreview(); } catch {} }
  } catch (err) {
    console.error(err);
    alert('? Không thđể xóa nền ảnh');
  }
}

async function cropSlideUrlImage() {
  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide) return;

  const t = String(slide.type || '');
  if (t === 'info' || t === 'masterinfor') {
    showToast('Dùng nút "Cắt ảnh" trong SlideInfor (chọn ảnh trước)');
    return;
  }

  if (!window.MediaImageCrop?.cropImageBlobInteractive) {
    alert('? Chưa nạp module Cắt ảnh');
    return;
  }

  const urlEl = document.getElementById('slideUrl');
  let rawUrl = String((urlEl ? urlEl.value : slide.url) || '').trim();
  if (!rawUrl) {
    showToast('Chưa có URL ảnh');
    return;
  }
  if (looksLikeVideoUrl(rawUrl)) {
    showToast('URL hiện tại là video; chưa hỗ trợ Cắt');
    return;
  }

  try {
    // If remote image, import it into lesson assets first (avoid CORS and keep assets local)
    if (looksLikeHttpUrl(rawUrl)) {
      if (!lessonPath) {
        showToast('Hãy lưu bài giảng trước để tải ảnh về rồi Cắt');
        return;
      }
      showToast('Đang tải ảnh vẽ…');
      const prev = String((urlEl && urlEl.dataset && urlEl.dataset.prevUrl) ? urlEl.dataset.prevUrl : '').trim();
      const safeOld = getSafeOldLessonAssetForDelete(prev, currentSlideIndex);
      const resp = await fetch('/api/lesson/import-image-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: lessonPath, url: rawUrl, oldUrl: String(safeOld || '') })
      });
      const data = await resp.json();
      if (data && data.success && data.url) {
        rawUrl = String(data.url).trim();
        slide.url = rawUrl;
        if (urlEl) {
          urlEl.value = rawUrl;
          try { urlEl.dataset.prevUrl = rawUrl; } catch {}
        }
        try { updateSlideData(); } catch (_) { isDirty = true; try { renderPreview(); } catch {} }
      } else {
        showToast('Không thể tải ảnh vẽ để Cắt');
        return;
      }
    }

    const fetchUrl = normalizeUrlForFetch(rawUrl);
    const r = await fetch(fetchUrl);
    const blob = await r.blob();
    if (!String(blob?.type || '').toLowerCase().startsWith('image/')) {
      showToast('URL hiện tại không phải ảnh');
      return;
    }

    const outBlob = await window.MediaImageCrop.cropImageBlobInteractive(blob);
    if (!outBlob) return; // cancelled

    showToast('Ðang lưu ảnh đã Cắt…');
    const nextUrl = await uploadLessonAssetBlob({
      blob: outBlob,
      filename: `crop_${Date.now()}.png`,
      kind: 'image',
      oldUrl: rawUrl,
      toast: 'Đã Cắt ảnh và lưu ảnh mới'
    });
    if (!nextUrl) return;

    slide.url = nextUrl;
    if (urlEl) {
      urlEl.value = nextUrl;
      try { urlEl.dataset.prevUrl = nextUrl; } catch {}
    }
    try { updateSlideData(); } catch (_) { isDirty = true; try { renderPreview(); } catch {} }
  } catch (err) {
    console.error(err);
    alert('? Không thị Cắt ảnh');
  }
}

function toFetchableUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (looksLikeHttpUrl(s)) return s;
  if (s.startsWith('/')) return s;
  return `/${s}`;
}

async function checkUrlExists(url) {
  const u0 = String(url || '').trim();
  if (!u0) return true;
  if (looksLikeHttpUrl(u0)) return true; // đơn't validate remote

  const candidate = toFetchableUrl(u0);
  if (!candidate) return true;

  const safe = encodeURI(candidate);
  try {
    const head = await fetch(safe, { method: 'HEAD', cache: 'no-store' });
    if (head && head.ok) return true;
  } catch (_) {
    // ignore
  }

  try {
    const get = await fetch(safe, { method: 'GET', headers: { Range: 'bytes=0-0' }, cache: 'no-store' });
    return !!(get && get.ok);
  } catch (_) {
    return false;
  }
}

function parseGhepHinhPairsFromAnswer(answer) {
  const rawLines = String(answer || '').split(/\r?\n/);
  const pairs = rawLines.map((p) => {
    const s = String(p || '').trim();
    const idx = s.indexOf('_');
    if (idx === -1) return { text: s || '', image: '' };
    return { text: s.slice(0, idx) || '', image: s.slice(idx + 1) || '' };
  });
  return pairs.length ? pairs : [{ text: '', image: '' }];
}

function serializeGhepHinhPairsToAnswer(pairs) {
  const arr = Array.isArray(pairs) ? pairs : [];
  const lines = arr.map((p) => {
    const t = String(p?.text || '').trim();
    const img = String(p?.image || '').trim();
    return (t || img) ? `${t}_${img}` : '_';
  });
  return (lines.length ? lines : ['_']).join('\n');
}

async function preflightAssetsBeforeSave({ pathToSave }) {
  // Only run when we are saving the current lesson (assets folder is determined by lesson path/id).
  const canTouchAssets = !!lessonPath && !!pathToSave && String(pathToSave) === String(lessonPath);
  if (!canTouchAssets) return true;

  const missing = [];
  let changed = false;
  let importedCount = 0;

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    if (!slide || typeof slide !== 'object') continue;

    // 1) Main slide URL field
    if (slide.url) {
      let u = String(slide.url || '').trim();
      if (u && looksLikeHttpUrl(u) && !looksLikeVideoUrl(u)) {
        const local = await importImageUrlToLessonAssets(u);
        if (local && local !== u) {
          slide.url = local;
          u = local;
          changed = true;
          importedCount++;
        }
      }
      if (u && isLocalOrProjectUrl(u)) {
        const ok = await checkUrlExists(u);
        if (!ok) {
          missing.push({
            slideIndex: i,
            url: u,
            fix: () => { slide.url = ''; }
          });
        }
      }
    }

    // 2) Ghephinh: pairs contain image URLs in slide.answer
    if (String(slide.type || '') === 'ghephinh') {
      const pairs = parseGhepHinhPairsFromAnswer(slide.answer);
      let pairsChanged = false;

      for (let p = 0; p < pairs.length; p++) {
        const img0 = String(pairs[p]?.image || '').trim();
        if (!img0) continue;
        let img = img0;

        if (looksLikeHttpUrl(img) && !looksLikeVideoUrl(img)) {
          const local = await importImageUrlToLessonAssets(img);
          if (local && local !== img) {
            pairs[p].image = local;
            img = local;
            pairsChanged = true;
            importedCount++;
          }
        }

        if (isLocalOrProjectUrl(img)) {
          const ok = await checkUrlExists(img);
          if (!ok) {
            missing.push({
              slideIndex: i,
              url: img,
              fix: () => {
                pairs[p].image = '';
                pairsChanged = true;
              }
            });
          }
        }
      }

      if (pairsChanged) {
        slide.answer = serializeGhepHinhPairsToAnswer(pairs);
        changed = true;
      }
    }

    // 3) Content layout: media block URLs
    if (String(slide.type || '') === 'content' && slide.layoutData && typeof slide.layoutData === 'object') {
      const blocks = slide.layoutData.blocks;
      if (blocks && typeof blocks === 'object') {
        const ids = Object.keys(blocks);
        for (const bid of ids) {
          const blk = blocks[bid];
          if (!blk || typeof blk !== 'object') continue;
          const u0 = String(blk.url || '').trim();
          if (!u0) continue;
          let u = u0;

          if (looksLikeHttpUrl(u) && !looksLikeVideoUrl(u)) {
            const local = await importImageUrlToLessonAssets(u);
            if (local && local !== u) {
              blk.url = local;
              u = local;
              changed = true;
              importedCount++;
            }
          }

          if (isLocalOrProjectUrl(u)) {
            const ok = await checkUrlExists(u);
            if (!ok) {
              missing.push({
                slideIndex: i,
                url: u,
                fix: () => { blk.url = ''; }
              });
            }
          }
        }
      }
    }
  }

  if (missing.length) {
    const lines = missing.slice(0, 8).map((m) => `- Slide ${m.slideIndex + 1}: ${m.url}`);
    const more = missing.length > 8 ? `\n... và ${missing.length - 8} mốc khác` : '';
    const okClear = confirm(
      `✅ Phát hiện URL trỏ tới tệp đã bị xóa (không tồn tại):\n\n${lines.join('\n')}${more}\n\nOK: để xóa các URL bị lỗi và Tiếp từc lưu\nCancel: hủy lưu để Kiểm tra lại.`
    );
    if (!okClear) return false;
    missing.forEach(m => { try { m.fix(); } catch (_) {} });
    changed = true;
  }

  if (changed) {
    isDirty = true;
    try {
      renderEditor();
      renderPreview();
      renderSlidesList();
    } catch (_) {
      // ignore render issues
    }
  }

  if (importedCount > 0) {
    showToast(`Đã tải vẽ ${importedCount} ảnh từ internet`);
  }
  return true;
}

function looksLikeVideoUrl(url) {
  if (window.MediaUtils.isVideoUrl) return window.MediaUtils.isVideoUrl(url);
  const u = String(url || '').trim().toLowerCase();
  if (!u) return false;
  // YouTube (keep as link)
  if (u.includes('youtube.com/') || u.includes('youtu.be/')) return true;
  // Common video extensions/streams
  if (/\.(mp4|webm|ogg|mov|m3u8)(\?|#|$)/i.test(u)) return true;
  return false;
}

// ===== OPTION IMAGE HELPER =====
// Format: "text [img]url" hoặc "[img]url" (chỉ hình)
// Mỗi option chỉ có thể có 1 hình - lấy hình cuối cùng Nếu có nhiều
function parseOptionImage(opt) {
  const s = String(opt || '');
  // Tìm tất cả các [img]url trong chuỗi
  const imgMatches = s.match(/\[img\]\S+/g);
  if (imgMatches && imgMatches.length > 0) {
    // Lấy URL của hình cuối cùng
    const lastImg = imgMatches[imgMatches.length - 1];
    const image = lastImg.replace(/^\[img\]/, '');
    // Loại bỏ TẤT cả [img]url khỏi text
    const text = s.replace(/\s*\[img\]\S+/g, '').trim();
    return { text, image };
  }
  return { text: s.trim(), image: '' };
}

function serializeOptionImage(text, image) {
  const t = String(text || '').trim();
  // Đảm bảo text không chứa [img] (loại b? Nếu có)
  const cleanText = t.replace(/\s*\[img\]\S+/g, '').trim();
  const img = String(image || '').trim();
  if (!img) return cleanText;
  return cleanText ? `${cleanText} [img]${img}` : `[img]${img}`;
}

// Render ô hình ảnh: Nếu có hình thì hiển thị thumbnail + nút xóa, Nếu không thì hiển thị nút thêm
function renderOptionImageSlot(imgUrl, idx, kind) {
  const rawUrl = imgUrl || '';
  // Normalize URL: thêm /data/ prefix Nếu URL là đường dẫn tương đối
  let displayUrl = rawUrl;
  if (rawUrl && !rawUrl.startsWith('/') && !rawUrl.startsWith('http') && !rawUrl.startsWith('blob:')) {
    displayUrl = '/data/' + rawUrl;
  }
  const safeUrl = escapeHtml(displayUrl);
  if (imgUrl) {
    // Có hình: hiển thị thumbnail + zoom khi hover, click để thay di, double-click để xem phóng to
    return `
      <div class="opt-img-slot has-image" data-idx="${idx}" data-kind="${kind}"
        onmouseenter="showOptThumbZoom(this,event)" onmousemove="moveOptThumbZoom(event)" onmouseleave="hideOptThumbZoom()">
        <img src="${safeUrl}" class="opt-thumb" 
          onclick="insertOptionImage(${idx},'${kind}')" 
          ondblclick="event.stopPropagation();showOptionImagePopup('${safeUrl}',event)"
          title="Click: thay hình | Double-click: xem phóng to" 
          onerror="this.parentElement.classList.add('img-error')">
        <button type="button" class="opt-img-delete" onclick="event.stopPropagation();deleteOptionImage(${idx},'${kind}')" title="Xóa hình">✕</button>
      </div>
    `;
  } else {
    // Không có hình: hiển thị nút thêm
    return `
      <div class="opt-img-slot no-image" data-idx="${idx}" data-kind="${kind}">
        <button type="button" class="btn-img-option" onclick="insertOptionImage(${idx},'${kind}')" title="Chèn hình">📷</button>
      </div>
    `;
  }
}

// ===== OPTION RICH TEXT FORMAT TOOLBAR =====
function renderOptionFormatToolbar(idx) {
  return `
    <div class="option-format-toolbar" id="optToolbar${idx}">
      <button type="button" class="opt-fmt-btn" onclick="formatOptionText('bold',${idx})" title="Đậm (Ctrl+B)"><b>B</b></button>
      <button type="button" class="opt-fmt-btn" onclick="formatOptionText('italic',${idx})" title="Nghiêng (Ctrl+I)"><i>I</i></button>
      <button type="button" class="opt-fmt-btn" onclick="formatOptionText('underline',${idx})" title="Gạch chân (Ctrl+U)"><u>U</u></button>
      <span class="opt-fmt-sep"></span>
      <button type="button" class="opt-fmt-btn" onclick="changeOptionFontSize(-1,${idx})" title="Giảm cỡ chữ">A-</button>
      <input type="number" class="opt-fontsize-input" id="optFontSize${idx}" value="14" min="8" max="72" 
        onchange="setOptionFontSize(this.value,${idx})" title="Cỡ chữ (px)">
      <button type="button" class="opt-fmt-btn" onclick="changeOptionFontSize(1,${idx})" title="Tăng cỡ chữ">A+</button>
      <span class="opt-fmt-sep"></span>
      <button type="button" class="opt-fmt-btn" onclick="insertOptionEmoji(${idx})" title="Chèn icon/emoji">😀</button>
      <button type="button" class="opt-fmt-btn" onclick="insertInlineLatex(${idx})" title="Chèn công thức">∑</button>
      <button type="button" class="opt-fmt-btn" onclick="pickOptionColor(${idx})" title="Màu chữ">🎨</button>
      <input type="color" id="optColor${idx}" style="display:none" onchange="applyOptionColor(this.value,${idx})">
    </div>
  `;
}

function showOptionToolbar(idx) {
  // Delay để tránh mất focus
  setTimeout(() => {
    const toolbar = document.getElementById(`optToolbar${idx}`);
    if (toolbar) toolbar.classList.add('show');
  }, 50);
}

function hideOptionToolbar(idx) {
  // Delay để cho phép click vào toolbar
  setTimeout(() => {
    const toolbar = document.getElementById(`optToolbar${idx}`);
    const input = document.querySelector(`[data-option-index="${idx}"]`);
    if (toolbar && input && document.activeElement !== input && !toolbar.contains(document.activeElement)) {
      toolbar.classList.remove('show');
    }
  }, 200);
}

// Format text trong option (bold, italic, underline)
function formatOptionText(cmd, idx) {
  const input = document.querySelector(`[data-option-index="${idx}"]`);
  if (!input) return;
  input.focus();
  document.execCommand(cmd, false, null);
  updateSlideData();
}

// Thay đổi font size cho text đang chọn
function changeOptionFontSize(delta, idx) {
  const input = document.querySelector(`[data-option-index="${idx}"]`);
  const fontInput = document.getElementById(`optFontSize${idx}`);
  if (!input) return;
  
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) {
    showToast('Vui lòng quét chọn text cần thay đổi cỡ chữ');
    return;
  }
  
  // Lấy font size hiện tại từ selection
  let currentSize = 14;
  try {
    const parent = sel.anchorNode?.parentElement;
    if (parent) {
      const computed = window.getComputedStyle(parent);
      currentSize = parseInt(computed.fontSize) || 14;
    }
  } catch (e) {}
  
  const newSize = Math.max(8, Math.min(72, currentSize + delta * 2));
  if (fontInput) fontInput.value = newSize;
  
  // Wrap selection với span có font-size
  const range = sel.getRangeAt(0);
  const span = document.createElement('span');
  span.style.fontSize = newSize + 'px';
  range.surroundContents(span);
  
  updateSlideData();
}

// Set font size cụ thể
function setOptionFontSize(size, idx) {
  const input = document.querySelector(`[data-option-index="${idx}"]`);
  if (!input) return;
  
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) {
    showToast('Vui lòng quét chọn text cần thay đổi cỡ chữ');
    return;
  }
  
  const newSize = Math.max(8, Math.min(72, parseInt(size) || 14));
  const range = sel.getRangeAt(0);
  const span = document.createElement('span');
  span.style.fontSize = newSize + 'px';
  
  try {
    range.surroundContents(span);
  } catch (e) {
    // Nếu selection phức tạp, extract và wrap
    const contents = range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);
  }
  
  updateSlideData();
}

// Mở emoji picker hoặc chèn emoji
function insertOptionEmoji(idx) {
  const input = document.querySelector(`[data-option-index="${idx}"]`);
  if (!input) return;
  
  // Tạo emoji picker popup đơn giản
  const emojis = ['😀','😊','👍','❤️','⭐','✅','❌','🎉','🔥','💡','📌','✏️','📝','🎯','🏆','🥇','🥈','🥉','➕','➖','✖️','➗','⬆️','⬇️','⬅️','➡️','🔴','🟢','🔵','🟡','⚪','⚫','🟠','🟣'];
  
  const popup = document.createElement('div');
  popup.style.cssText = 'position:fixed;z-index:99999;background:#fff;border:1px solid #d1d5db;border-radius:8px;padding:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);display:flex;flex-wrap:wrap;gap:4px;max-width:240px;';
  
  emojis.forEach(e => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = e;
    btn.style.cssText = 'width:28px;height:28px;border:none;background:#f1f5f9;border-radius:4px;cursor:pointer;font-size:16px;';
    btn.onmouseenter = () => btn.style.background = '#e0f2fe';
    btn.onmouseleave = () => btn.style.background = '#f1f5f9';
    btn.onclick = () => {
      popup.remove();
      input.focus();
      // Chèn emoji tại vị trí cursor
      document.execCommand('insertText', false, e);
      updateSlideData();
    };
    popup.appendChild(btn);
  });
  
  // Đặt vị trí popup
  const rect = input.getBoundingClientRect();
  popup.style.left = rect.left + 'px';
  popup.style.top = (rect.bottom + 4) + 'px';
  
  document.body.appendChild(popup);
  
  // Close khi click outside
  const closePopup = (ev) => {
    if (!popup.contains(ev.target)) {
      popup.remove();
      document.removeEventListener('mousedown', closePopup);
    }
  };
  setTimeout(() => document.addEventListener('mousedown', closePopup), 10);
}

// Chèn công thức LaTeX inline tại vị trí cursor
function insertInlineLatex(idx) {
  const input = document.querySelector(`[data-option-index="${idx}"]`);
  if (!input) return;
  
  // Lưu selection trước khi mở modal
  const sel = window.getSelection();
  let savedRange = null;
  if (sel.rangeCount > 0) {
    savedRange = sel.getRangeAt(0).cloneRange();
  }
  
  openLatexEditor((latex) => {
    if (!latex) return;
    
    input.focus();
    
    // Restore selection
    if (savedRange) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
    
    // Tạo span chứa LaTeX (không nền)
    const span = document.createElement('span');
    span.className = 'opt-inline-latex';
    span.setAttribute('data-latex', latex);
    span.style.background = 'transparent';
    span.contentEditable = 'false';
    
    // Render bằng KaTeX nếu có
    if (window.katex) {
      try {
        span.innerHTML = window.katex.renderToString(latex, { throwOnError: false });
      } catch (e) {
        span.textContent = `$${latex}$`;
      }
    } else {
      span.textContent = `$${latex}$`;
    }
    
    // Chèn tại vị trí cursor
    document.execCommand('insertHTML', false, span.outerHTML);
    updateSlideData();
  });
}

// Mở color picker
function pickOptionColor(idx) {
  const colorInput = document.getElementById(`optColor${idx}`);
  if (colorInput) colorInput.click();
}

// Áp dụng màu chữ cho text đang chọn
function applyOptionColor(color, idx) {
  const input = document.querySelector(`[data-option-index="${idx}"]`);
  if (!input) return;
  
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) {
    showToast('Vui lòng quét chọn text cần đổi màu');
    return;
  }
  
  input.focus();
  document.execCommand('foreColor', false, color);
  updateSlideData();
}

// Xử lý paste trong rich text option
function handleRichPaste(event, idx) {
  event.preventDefault();
  const clipboard = event.clipboardData || window.clipboardData;
  const getPlain = () => {
    let text = String(clipboard?.getData('text/plain') || '');
    if (text) return text;
    const html = String(clipboard?.getData('text/html') || '');
    if (!html) return '';
    const div = document.createElement('div');
    div.innerHTML = html;
    return String(div.textContent || div.innerText || '');
  };
  
  // Luôn paste text thuần để giữ format sẵn có của textbox đích.
  let text = getPlain();
  if (text) {
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    document.execCommand('insertText', false, text);
    updateSlideData();
    return;
  }
}

// Render tất cả media slots cho option: image, geometry, latex
function renderOptionMediaSlots(idx, kind, mediaData) {
  const { image, geometry, latex } = mediaData || {};
  
  // Image slot
  let imageSlot = '';
  if (image) {
    let displayUrl = image;
    if (image && !image.startsWith('/') && !image.startsWith('http') && !image.startsWith('blob:')) {
      displayUrl = '/data/' + image;
    }
    const safeUrl = escapeHtml(displayUrl);
    imageSlot = `
      <div class="opt-media-item opt-img-slot has-image" data-idx="${idx}" data-kind="${kind}"
        onmouseenter="showOptThumbZoom(this,event)" onmousemove="moveOptThumbZoom(event)" onmouseleave="hideOptThumbZoom()">
        <img src="${safeUrl}" class="opt-thumb" 
          onclick="insertOptionImage(${idx},'${kind}')" 
          ondblclick="event.stopPropagation();showOptionImagePopup('${safeUrl}',event)"
          title="Click: thay hình" 
          onerror="this.parentElement.classList.add('img-error')">
        <button type="button" class="opt-img-delete" onclick="event.stopPropagation();deleteOptionImage(${idx},'${kind}')" title="Xóa">✕</button>
      </div>
    `;
  }
  
  // Geometry slot
  let geometrySlot = '';
  if (geometry) {
    geometrySlot = `
      <div class="opt-media-item opt-geo-slot has-geo" data-idx="${idx}" data-kind="${kind}"
        onmouseenter="showOptGeoZoom(this,event)" onmousemove="moveOptThumbZoom(event)" onmouseleave="hideOptGeoZoom()">
        <div class="opt-geo-thumb" onclick="editOptionGeometry(${idx},'${kind}')" title="Click: sẽa hình học">
          <svg viewBox="0 0 100 100" class="opt-geo-svg">${renderGeoPreviewSVG(geometry)}</svg>
        </div>
        <button type="button" class="opt-geo-delete" onclick="event.stopPropagation();deleteOptionGeometry(${idx},'${kind}')" title="Xóa">✕</button>
      </div>
    `;
  }
  
  // LaTeX slot
  let latexSlot = '';
  if (latex) {
    latexSlot = `
      <div class="opt-media-item opt-latex-slot has-latex" data-idx="${idx}" data-kind="${kind}"
        onmouseenter="showOptLatexZoom(this,event)" onmousemove="moveOptThumbZoom(event)" onmouseleave="hideOptLatexZoom()">
        <div class="opt-latex-thumb" onclick="editOptionLatex(${idx},'${kind}')" title="Click: sẽa công thức">
          <span class="opt-latex-preview" data-latex="${escapeHtml(latex)}">${escapeHtml(latex)}</span>
        </div>
        <button type="button" class="opt-latex-delete" onclick="event.stopPropagation();deleteOptionLatex(${idx},'${kind}')" title="Xóa">✕</button>
      </div>
    `;
  }
  
  // Add buttons cho media chưa có
  const addButtons = `
    <div class="opt-media-add-btns">
      ${!image ? `<button type="button" class="btn-opt-add" onclick="insertOptionImage(${idx},'${kind}')" title="Chèn hình">📷</button>` : ''}
      ${!geometry ? `<button type="button" class="btn-opt-add" onclick="insertOptionGeometry(${idx},'${kind}')" title="Chèn hình học">✅</button>` : ''}
      ${!latex ? `<button type="button" class="btn-opt-add" onclick="insertOptionLatex(${idx},'${kind}')" title="Chèn công thức">∑</button>` : ''}
    </div>
  `;
  
  return `<div class="opt-media-slots">${imageSlot}${geometrySlot}${latexSlot}${addButtons}</div>`;
}

// Helper: render geometry preview SVG (simplified)
function renderGeoPreviewSVG(geoData) {
  if (!geoData) return '';
  
  // Xử lý dataUrl (từ GeometryEditorModule)
  if (typeof geoData === 'string' && geoData.startsWith('data:image/')) {
    return `<image href="${geoData}" x="5" y="5" width="90" height="90" preserveAspectRatio="xMidYMid meet"/>`;
  }
  
  // Legacy: shapes JSON
  try {
    const data = typeof geoData === 'string' ? JSON.parse(geoData) : geoData;
    const shapes = data.shapes || [];
    let svg = '';
    shapes.forEach(s => {
      if (s.type === 'line') {
        svg += `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${s.color||'#333'}" stroke-width="2"/>`;
      } else if (s.type === 'circle') {
        svg += `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="none" stroke="${s.color||'#333'}" stroke-width="2"/>`;
      } else if (s.type === 'rect') {
        svg += `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="none" stroke="${s.color||'#333'}" stroke-width="2"/>`;
      } else if (s.type === 'triangle') {
        svg += `<polygon points="${s.points}" fill="none" stroke="${s.color||'#333'}" stroke-width="2"/>`;
      }
    });
    return svg;
  } catch (e) {
    return '<text x="50" y="50" font-size="12" text-anchor="middle">✅</text>';
  }
}

// ===== GEOMETRY OPTION FUNCTIONS =====
function insertOptionGeometry(optIdx, kind) {
  // Đồng bộ dữ liệu từ input hiện tại TRƯỚC khi mở modal
  updateSlideData();
  
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  openGeometryEditor((geoData) => {
    if (!geoData) return;
    
    // Extract dataUrl từ object hoặc string trực tiếp
    const geoValue = geoData.dataUrl || (typeof geoData === 'string' ? geoData : JSON.stringify(geoData));
    if (kind === 'option') {
      if (!slide.optionGeometry) slide.optionGeometry = {};
      slide.optionGeometry[optIdx] = geoValue;
    } else if (kind === 'ghep-left') {
      if (!slide.ghepLeftGeometry) slide.ghepLeftGeometry = {};
      slide.ghepLeftGeometry[optIdx] = geoValue;
    } else if (kind === 'ghep-right') {
      if (!slide.ghepRightGeometry) slide.ghepRightGeometry = {};
      slide.ghepRightGeometry[optIdx] = geoValue;
    }
    
    isDirty = true;
    renderEditor();
    showToast('Đã chèn hình học');
  });
}

function editOptionGeometry(optIdx, kind) {
  // Đồng bộ dữ liệu từ input hiện tại TRƯỚC khi mở modal
  updateSlideData();
  
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  let existingData = null;
  if (kind === 'option') existingData = slide.optionGeometry?.[optIdx];
  else if (kind === 'ghep-left') existingData = slide.ghepLeftGeometry?.[optIdx];
  else if (kind === 'ghep-right') existingData = slide.ghepRightGeometry?.[optIdx];
  
  openGeometryEditor((geoData) => {
    if (!geoData) return;
    
    // Extract dataUrl từ object hoặc string trực tiếp
    const geoValue = geoData.dataUrl || (typeof geoData === 'string' ? geoData : JSON.stringify(geoData));
    if (kind === 'option') {
      if (!slide.optionGeometry) slide.optionGeometry = {};
      slide.optionGeometry[optIdx] = geoValue;
    } else if (kind === 'ghep-left') {
      if (!slide.ghepLeftGeometry) slide.ghepLeftGeometry = {};
      slide.ghepLeftGeometry[optIdx] = geoValue;
    } else if (kind === 'ghep-right') {
      if (!slide.ghepRightGeometry) slide.ghepRightGeometry = {};
      slide.ghepRightGeometry[optIdx] = geoValue;
    }
    
    isDirty = true;
    renderEditor();
    showToast('Đã cập nhật hình học');
  }, existingData);
}

function deleteOptionGeometry(optIdx, kind) {
  updateSlideData();
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  if (kind === 'option' && slide.optionGeometry) {
    delete slide.optionGeometry[optIdx];
    if (Object.keys(slide.optionGeometry).length === 0) delete slide.optionGeometry;
  } else if (kind === 'ghep-left' && slide.ghepLeftGeometry) {
    delete slide.ghepLeftGeometry[optIdx];
    if (Object.keys(slide.ghepLeftGeometry).length === 0) delete slide.ghepLeftGeometry;
  } else if (kind === 'ghep-right' && slide.ghepRightGeometry) {
    delete slide.ghepRightGeometry[optIdx];
    if (Object.keys(slide.ghepRightGeometry).length === 0) delete slide.ghepRightGeometry;
  }
  
  isDirty = true;
  renderEditor();
  showToast('? Đã xóa hình học');
}

// Simple geometry editor modal - redirect to full GeometryEditorModule
function openGeometryEditor(callback, existingData) {
  // Sử dụng GeometryEditorModule đầy đủ từ add-geometry.js
  if (window.GeometryEditorModule && typeof GeometryEditorModule.open === 'function') {
    GeometryEditorModule.open((dataUrl, imgW, imgH, caption) => {
      if (dataUrl) {
        // Convert dataUrl thành object tương thích
        callback({ dataUrl, imgW, imgH, caption });
      }
    });
    return;
  }
  
  // Fallback: alert nếu chưa load module
  alert('Công cụ vẽ hình học chưa được tải. Vui lòng thử lại.');
}

// ===== LATEX OPTION FUNCTIONS =====
function insertOptionLatex(optIdx, kind) {
  // Đồng bộ dữ liệu từ input hiện tại TRƯỚC khi mở modal
  updateSlideData();
  
  openLatexEditor((latex) => {
    if (!latex) return;
    
    const slide = slides[currentSlideIndex];
    if (!slide) return;
    
    if (kind === 'option') {
      if (!slide.optionLatex) slide.optionLatex = {};
      slide.optionLatex[optIdx] = latex;
    } else if (kind === 'ghep-left') {
      if (!slide.ghepLeftLatex) slide.ghepLeftLatex = {};
      slide.ghepLeftLatex[optIdx] = latex;
    } else if (kind === 'ghep-right') {
      if (!slide.ghepRightLatex) slide.ghepRightLatex = {};
      slide.ghepRightLatex[optIdx] = latex;
    }
    
    isDirty = true;
    renderEditor();
    showToast('? Đã chèn công thức');
  });
}

function editOptionLatex(optIdx, kind) {
  // Đồng bộ dữ liệu từ input hiện tại TRƯỚC khi mở modal
  updateSlideData();
  
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  let existingLatex = '';
  if (kind === 'option') existingLatex = slide.optionLatex?.[optIdx] || '';
  else if (kind === 'ghep-left') existingLatex = slide.ghepLeftLatex?.[optIdx] || '';
  else if (kind === 'ghep-right') existingLatex = slide.ghepRightLatex?.[optIdx] || '';
  
  openLatexEditor((latex) => {
    if (!latex) return;
    
    if (kind === 'option') {
      if (!slide.optionLatex) slide.optionLatex = {};
      slide.optionLatex[optIdx] = latex;
    } else if (kind === 'ghep-left') {
      if (!slide.ghepLeftLatex) slide.ghepLeftLatex = {};
      slide.ghepLeftLatex[optIdx] = latex;
    } else if (kind === 'ghep-right') {
      if (!slide.ghepRightLatex) slide.ghepRightLatex = {};
      slide.ghepRightLatex[optIdx] = latex;
    }
    
    isDirty = true;
    renderEditor();
    showToast('? Đã cặp nhất công thức');
  }, existingLatex);
}

function deleteOptionLatex(optIdx, kind) {
  updateSlideData();
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  if (kind === 'option' && slide.optionLatex) {
    delete slide.optionLatex[optIdx];
    if (Object.keys(slide.optionLatex).length === 0) delete slide.optionLatex;
  } else if (kind === 'ghep-left' && slide.ghepLeftLatex) {
    delete slide.ghepLeftLatex[optIdx];
    if (Object.keys(slide.ghepLeftLatex).length === 0) delete slide.ghepLeftLatex;
  } else if (kind === 'ghep-right' && slide.ghepRightLatex) {
    delete slide.ghepRightLatex[optIdx];
    if (Object.keys(slide.ghepRightLatex).length === 0) delete slide.ghepRightLatex;
  }
  
  isDirty = true;
  renderEditor();
  showToast('? Đã xóa công thức');
}

// Simple LaTeX editor modal
function openLatexEditor(callback, existingLatex) {
  const modal = document.createElement('div');
  modal.className = 'latex-editor-modal';
  modal.innerHTML = `
    <div class="latex-editor-content">
      <div class="latex-editor-header">
        <h3>∑ Nhập công thức toán</h3>
        <button type="button" class="latex-close-btn" onclick="this.closest('.latex-editor-modal').remove()">✕</button>
      </div>
      <div class="latex-editor-body">
        <div class="latex-input-wrap">
          <label>Công thức LaTeX:</label>
          <input type="text" id="latexInput" class="form-input" value="${escapeHtml(existingLatex || '')}" placeholder="Ví dụ: x^2 + y^2 = z^2">
        </div>
        <div class="latex-preview-wrap">
          <label>Xem trước:</label>
          <div id="latexPreview" class="latex-preview"></div>
        </div>
        <div class="latex-examples">
          <strong>Ví dụ:</strong>
          <button type="button" onclick="document.getElementById('latexInput').value='x^2';updateLatexPreview()">x²</button>
          <button type="button" onclick="document.getElementById('latexInput').value='\\\\frac{a}{b}';updateLatexPreview()">a/b</button>
          <button type="button" onclick="document.getElementById('latexInput').value='\\\\sqrt{x}';updateLatexPreview()">√x</button>
          <button type="button" onclick="document.getElementById('latexInput').value='\\\\sum_{i=1}^n';updateLatexPreview()">∑</button>
          <button type="button" onclick="document.getElementById('latexInput').value='\\\\int_a^b';updateLatexPreview()">∫</button>
          <button type="button" onclick="document.getElementById('latexInput').value='\\\\alpha + \\\\beta';updateLatexPreview()">α+β</button>
        </div>
      </div>
      <div class="latex-editor-footer">
        <button type="button" class="btn-cancel" onclick="this.closest('.latex-editor-modal').remove()">Hủy</button>
        <button type="button" class="btn-save" id="latexSaveBtn">💾 Lưu</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  
  const input = modal.querySelector('#latexInput');
  const preview = modal.querySelector('#latexPreview');
  
  window.updateLatexPreview = () => {
    const latex = input.value;
    if (window.katex) {
      try {
        katex.render(latex, preview, { throwOnError: false });
      } catch (e) {
        preview.textContent = latex;
      }
    } else {
      preview.textContent = latex;
    }
  };
  
  input.oninput = () => updateLatexPreview();
  updateLatexPreview();
  
  modal.querySelector('#latexSaveBtn').onclick = () => {
    const latex = input.value.trim();
    modal.remove();
    callback(latex);
  };
  
  input.focus();
}

// Zoom preview for geometry
let __optGeoZoomEl = null;
function showOptGeoZoom(slot, ev) {
  const thumb = slot.querySelector('.opt-geo-svg');
  if (!thumb) return;
  if (!__optGeoZoomEl) {
    __optGeoZoomEl = document.createElement('div');
    __optGeoZoomEl.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:3px solid #10b981;background:#fff;width:200px;height:140px;padding:4px;';
    document.body.appendChild(__optGeoZoomEl);
  }
  __optGeoZoomEl.innerHTML = `<svg viewBox="0 0 300 200" style="width:100%;height:100%;">${thumb.innerHTML}</svg>`;
  __optGeoZoomEl.style.display = 'block';
  moveOptThumbZoom(ev);
}
function hideOptGeoZoom() {
  if (__optGeoZoomEl) __optGeoZoomEl.style.display = 'none';
}

// Zoom preview for latex
let __optLatexZoomEl = null;
function showOptLatexZoom(slot, ev) {
  const thumb = slot.querySelector('.opt-latex-preview');
  if (!thumb) return;
  if (!__optLatexZoomEl) {
    __optLatexZoomEl = document.createElement('div');
    __optLatexZoomEl.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:3px solid #8b5cf6;background:#fff;padding:12px 16px;font-size:18px;';
    document.body.appendChild(__optLatexZoomEl);
  }
  const latex = thumb.dataset.latex || thumb.textContent;
  if (window.katex) {
    try {
      katex.render(latex, __optLatexZoomEl, { throwOnError: false });
    } catch (e) {
      __optLatexZoomEl.textContent = latex;
    }
  } else {
    __optLatexZoomEl.textContent = latex;
  }
  __optLatexZoomEl.style.display = 'block';
  moveOptThumbZoom(ev);
}
function hideOptLatexZoom() {
  if (__optLatexZoomEl) __optLatexZoomEl.style.display = 'none';
}

// Kính lúp - phóng to ảnh khi hover
let __optThumbZoomEl = null;
function showOptThumbZoom(slot, ev) {
  const thumb = slot.querySelector('.opt-thumb');
  if (!thumb) return;
  if (!__optThumbZoomEl) {
    __optThumbZoomEl = document.createElement('img');
    __optThumbZoomEl.className = 'opt-thumb-zoom';
    __optThumbZoomEl.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:3px solid #3b82f6;background:#fff;max-width:200px;max-height:200px;object-fit:contain;';
    document.body.appendChild(__optThumbZoomEl);
  }
  __optThumbZoomEl.src = thumb.src;
  __optThumbZoomEl.style.display = 'block';
  moveOptThumbZoom(ev);
}
function moveOptThumbZoom(ev) {
  if (!__optThumbZoomEl) return;
  const x = ev.clientX + 15;
  const y = ev.clientY + 15;
  __optThumbZoomEl.style.left = x + 'px';
  __optThumbZoomEl.style.top = y + 'px';
}
function hideOptThumbZoom() {
  if (__optThumbZoomEl) __optThumbZoomEl.style.display = 'none';
}

function showOptionImagePopup(url, ev) {
  if (ev) ev.stopPropagation();
  const old = document.getElementById('optImgPopup');
  if (old) old.remove();
  const div = document.createElement('div');
  div.id = 'optImgPopup';
  div.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:99999;cursor:pointer;';
  div.innerHTML = `<img src="${escapeHtml(url)}" style="max-width:90vw;max-height:90vh;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,0.5);"><button style="position:absolute;top:20px;right:20px;background:#fff;border:none;border-radius:50%;width:36px;height:36px;font-size:20px;cursor:pointer;">✕</button>`;
  div.onclick = () => div.remove();
  document.body.appendChild(div);
}

async function insertOptionImage(optIdx, kind) {
  if (!lessonPath) {
    showToast('? Vui lòng m? hoặc lưu bài giảng trước khi chèn hình');
    return;
  }
  
  // Đồng bộ dữ liệu từ input hiện tại trước khi thao tác
  updateSlideData();
  
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    
    showToast('? Đang tải hình...');
    const url = await uploadFileToLessonAssets(file, '');
    if (!url) { 
      // Thông báo đã hiển thị trong uploadFileToLessonAssets Nếu có lại server
      return; 
    }
    
    const slide = slides[currentSlideIndex];
    if (!slide) return;
    
    if (kind === 'option') {
      // lưu URL vào optionImages riêng biệt
      if (!slide.optionImages) slide.optionImages = {};
      slide.optionImages[optIdx] = url;
    } else if (kind === 'ghep-left') {
      if (!slide.ghepLeftImages) slide.ghepLeftImages = {};
      slide.ghepLeftImages[optIdx] = url;
    } else if (kind === 'ghep-right') {
      if (!slide.ghepRightImages) slide.ghepRightImages = {};
      slide.ghepRightImages[optIdx] = url;
    }
    
    isDirty = true;
    renderEditor();
    showToast('? Đã chèn hình');
  };
  inp.click();
}

// Xóa hình khỏi đáp án
function deleteOptionImage(optIdx, kind) {
  // Đồng bộ dữ liệu từ input hiện tại trước khi thao tác
  updateSlideData();
  
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  if (kind === 'option') {
    // Xóa từ optionImages
    if (slide.optionImages && slide.optionImages[optIdx]) {
      delete slide.optionImages[optIdx];
      if (Object.keys(slide.optionImages).length === 0) {
        delete slide.optionImages;
      }
    }
  } else if (kind === 'ghep-left') {
    if (slide.ghepLeftImages && slide.ghepLeftImages[optIdx]) {
      delete slide.ghepLeftImages[optIdx];
      if (Object.keys(slide.ghepLeftImages).length === 0) {
        delete slide.ghepLeftImages;
      }
    }
  } else if (kind === 'ghep-right') {
    if (slide.ghepRightImages && slide.ghepRightImages[optIdx]) {
      delete slide.ghepRightImages[optIdx];
      if (Object.keys(slide.ghepRightImages).length === 0) {
        delete slide.ghepRightImages;
      }
    }
  }
  
  isDirty = true;
  renderEditor();
  showToast('? Đã xóa hình');
}

// ===== CHOICE EDITOR =====
function renderChoiceEditor(slide) {
  const options = slide.options ? slide.options.split('\n') : [''];
  const correctAnswer = slide.answer !== undefined ? slide.answer : 0;
  // Lấy media từ các trường riêng biệt
  const optionImages = slide.optionImages || {};
  const optionGeometry = slide.optionGeometry || {};
  const optionLatex = slide.optionLatex || {};
  // Lấy HTML format từ optionHtml (nếu có)
  const optionHtml = slide.optionHtml || {};
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Các đáp án</label>
      <div class="input-hint">
        <strong>📌 Hướng dẫn:</strong> Click radio để chọn đáp án đúng. Quét chọn text để định dạng. Dùng toolbar để chèn icon/công thức.
      </div>
      <div class="options-list" id="optionsList">
        ${options.map((opt, i) => {
          const text = opt.trim();
          const html = optionHtml[i] || escapeHtml(text);
          const mediaData = { image: optionImages[i], geometry: optionGeometry[i], latex: optionLatex[i] };
          return `
          <div class="option-item">
            <span class="drag-handle">☰</span>
            <input type="radio" name="correctAnswer" value="${i}" class="option-correct" 
              ${i === correctAnswer ? 'checked' : ''} onchange="updateSlideData()">
            <div class="option-editor-wrap">
              ${renderOptionFormatToolbar(i)}
              <div class="option-rich-input" contenteditable="true" 
                data-option-index="${i}" data-placeholder="Nhập đáp án..."
                oninput="updateSlideData()" onpaste="handleRichPaste(event, ${i})" 
                onkeydown="handleEnterKey(event, ${i})"
                onfocus="showOptionToolbar(${i})" onblur="hideOptionToolbar(${i})">${html}</div>
            </div>
            ${renderOptionMediaSlots(i, 'option', mediaData)}
            ${options.length > 1 ? `<button type="button" class="btn-remove-option" onclick="removeOption(${i})">✕</button>` : ''}
          </div>
        `}).join('')}
      </div>
      <button type="button" class="btn-add-option" onclick="addOption()">+ Thêm đáp án</button>
    </div>
  `;
}

// ===== MULTIPLE EDITOR =====
function renderMultipleEditor(slide) {
  const options = slide.options ? slide.options.split('\n') : [''];
  const correctAnswers = slide.answer || [];
  // Lấy media từ các trường riêng biệt
  const optionImages = slide.optionImages || {};
  const optionGeometry = slide.optionGeometry || {};
  const optionLatex = slide.optionLatex || {};
  // Lấy HTML format từ optionHtml (nếu có)
  const optionHtml = slide.optionHtml || {};
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Các đáp án (Chọn nhiều đáp án đúng)</label>
      <div class="input-hint">
        <strong>📌 Hướng dẫn:</strong> Tích checkbox để chọn đáp án đúng. Quét chọn text để định dạng. Dùng toolbar để chèn icon/công thức.
      </div>
      <div class="options-list" id="optionsList">
        ${options.map((opt, i) => {
          const text = opt.trim();
          const html = optionHtml[i] || escapeHtml(text);
          const mediaData = { image: optionImages[i], geometry: optionGeometry[i], latex: optionLatex[i] };
          return `
          <div class="option-item">
            <span class="drag-handle">☰</span>
            <input type="checkbox" class="option-correct" data-index="${i}"
              ${correctAnswers.includes(i) ? 'checked' : ''} onchange="updateSlideData()">
            <div class="option-editor-wrap">
              ${renderOptionFormatToolbar(i)}
              <div class="option-rich-input" contenteditable="true" 
                data-option-index="${i}" data-placeholder="Nhập đáp án..."
                oninput="updateSlideData()" onpaste="handleRichPaste(event, ${i})" 
                onkeydown="handleEnterKey(event, ${i})"
                onfocus="showOptionToolbar(${i})" onblur="hideOptionToolbar(${i})">${html}</div>
            </div>
            ${renderOptionMediaSlots(i, 'option', mediaData)}
            ${options.length > 1 ? `<button type="button" class="btn-remove-option" onclick="removeOption(${i})">✕</button>` : ''}
          </div>
        `}).join('')}
      </div>
      <button type="button" class="btn-add-option" onclick="addOption()">+ Thêm đáp án</button>
    </div>
  `;
}

// ===== OPTIONS SORTABLE (choice/multiple) =====
let optionsSortableInstance = null;

function remapIndexAfterMove(index, oldIndex, newIndex) {
  if (!Number.isFinite(index)) return index;
  const i = Number(index);

  if (i === oldIndex) return newIndex;
  if (oldIndex < newIndex) {
    // moved down: items between (oldIndex, newIndex] shift up by 1
    if (i > oldIndex && i <= newIndex) return i - 1;
  } else if (newIndex < oldIndex) {
    // moved up: items between [newIndex, oldIndex) shift down by 1
    if (i >= newIndex && i < oldIndex) return i + 1;
  }
  return i;
}

function moveItemInArray(arr, fromIndex, toIndex) {
  if (!Array.isArray(arr)) return arr;
  const a = arr.slice();
  if (fromIndex === toIndex) return a;
  if (fromIndex < 0 || fromIndex >= a.length) return a;
  if (toIndex < 0 || toIndex >= a.length) return a;
  const [item] = a.splice(fromIndex, 1);
  a.splice(toIndex, 0, item);
  return a;
}

function ensureOptionsSortable() {
  // Destroy old instance to avoid duplicates across re-renders
  if (optionsSortableInstance) {
    try { optionsSortableInstance.destroy(); } catch {}
    optionsSortableInstance = null;
  }

  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide || (slide.type !== 'choice' && slide.type !== 'multiple')) return;

  const listEl = document.getElementById('optionsList');
  if (!listEl) return;
  if (typeof Sortable === 'undefined') return;

  optionsSortableInstance = new Sortable(listEl, {
    animation: 150,
    handle: '.drag-handle',
    touchStartThreshold: 5,
    forceFallback: true,
    onEnd: (evt) => {
      const oldIndex = typeof evt.oldIndex === 'number' ? evt.oldIndex : -1;
      const newIndex = typeof evt.newIndex === 'number' ? evt.newIndex : -1;
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;

      const options = (slide.options ? String(slide.options).split('\n') : ['']).map((s) => String(s || ''));
      const moved = moveItemInArray(options, oldIndex, newIndex);
      slide.options = moved.join('\n');

      if (slide.type === 'choice') {
        const ans0 = Number.isFinite(slide.answer) ? Number(slide.answer) : 0;
        slide.answer = remapIndexAfterMove(ans0, oldIndex, newIndex);
      } else {
        const ansList = Array.isArray(slide.answer) ? slide.answer.slice() : [];
        const mapped = ansList
          .map((i) => remapIndexAfterMove(Number(i), oldIndex, newIndex))
          .filter((i) => Number.isFinite(i));
        // de-dup
        slide.answer = Array.from(new Set(mapped)).sort((a, b) => a - b);
      }

      isDirty = true;
      renderEditor();
      renderSlidesList();
      renderPreview();
    }
  });
}

// ===== BOOLEAN EDITOR =====
function renderBooleanEditor(slide) {
  const answer = slide.answer !== undefined ? slide.answer : true;
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Đáp án đúng</label>
      <div class="input-hint">
        <strong>📌 Hướng dẫn:</strong> Chọn "Đúng" hoặc "Sai" là câu trả lời đúng cho câu hỏi.
      </div>
      <select class="form-select" id="booleanAnswer" onchange="updateSlideData()">
        <option value="true" ${answer === true ? 'selected' : ''}>✓ Đúng</option>
        <option value="false" ${answer === false ? 'selected' : ''}>✗ Sai</option>
      </select>
    </div>
  `;
}

// ===== FILL EDITOR =====
function renderFillEditor(slide) {
  // Kiểm tra xem có blanks trong questionDesign không
  const hasBlanksInDesign = slide.questionDesign && hasBlanksInQuestionDesign(slide.questionDesign);
  
  if (hasBlanksInDesign) {
    // Nếu đã có blanks trong questionDesign, chữ hiển thị thông tin và distractors (cho fillkeotha)
    return renderFillFromDesignEditor(slide);
  }

  if (slide.type === 'fillkeotha') {
    return renderFillKeoThaEditor(slide);
  }

  return renderFillSelectEditor(slide);
}

// Kiểm tra questionDesign có blanks không
function hasBlanksInQuestionDesign(design) {
  const elements = getQuestionDesignElements(design);
  if (!elements.length) return false;
  for (const el of elements) {
    if ((el.type === 'text' || el.type === 'richtext') && el.html) {
      if (el.html.includes('qce-blank')) return true;
    }
  }
  return false;
}

// Lấy danh sách đáp án từ questionDesign
function getAnswersFromQuestionDesign(design) {
  const elements = getQuestionDesignElements(design);
  if (!elements.length) return [];
  const answers = [];
  const div = document.createElement('div');
  for (const el of elements) {
    if ((el.type === 'text' || el.type === 'richtext') && el.html) {
      div.innerHTML = el.html;
      div.querySelectorAll('.qce-blank').forEach(b => {
        const ans = b.dataset.answer || b.getAttribute('data-answer') || '';
        if (ans) answers.push(ans);
      });
    }
  }
  return answers;
}

// Render editor khi đã có blanks trong questionDesign
function renderFillFromDesignEditor(slide) {
  const answers = getAnswersFromQuestionDesign(slide.questionDesign);
  const isFillKeoTha = slide.type === 'fillkeotha';
  const distractors = String(slide.distractors || '');

  let html = `
    <div class="fillkeotha-author">
      <div class="form-group hint-group">
        <div class="input-hint" style="background: #dcfce7; border-color: #22c55e;">
          <strong>? Đã tạo khuyết trong nội dung câu hỏi!</strong>
          <br>Bạn đã tạo <b>${answers.length}</b> ô khuyết trong phần "Nội dung câu hỏi" ở trên.
          <br>• Để thêm/xóa khuyết: bôi chọn text hoặc click vào khuyết (màu tím) trong phần Nội dung câu hỏi.
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">📋 Danh sách đáp án (từ đúng)</label>
        <div style="background: #f5f3ff; padding: 12px; border-radius: 8px; border: 1px solid #e9d5ff;">
          ${answers.length > 0 
            ? answers.map((ans, i) => `<span style="display:inline-block; margin:4px; padding:4px 12px; background:#a855f7; color:#fff; border-radius:12px; font-size:13px;">✓ ${escapeHtml(ans)}</span>`).join('')
            : '<span style="color:#94a3b8;">Chưa có khuyết nào</span>'
          }
        </div>
      </div>`;

  if (isFillKeoTha) {
    html += `
      <div class="form-group hint-group">
        <label class="form-label">🎭 Đáp án nhiễu (Mỗi dòng 1 từ)</label>
        <div class="input-hint">
          <strong>💡 Gợi ý:</strong> Nhập các từ/cụm từ gây nhiễu. Không cần nhập lại đáp án đúng ở đây.
        </div>
        <textarea class="form-textarea" id="fillKeoThaDistractors" oninput="updateSlideData()" style="min-height: 100px;">${escapeHtml(distractors)}</textarea>
      </div>

      <div class="form-group">
        <div style="font-size: 13px; color: #64748b; line-height:1.7;">
          <b>Danh sách kéo thả (tự tạo):</b> ${escapeHtml([...answers, ...distractors.split('\\n').filter(Boolean)].join(', ') || '(chưa có)')}
        </div>
      </div>`;
  }

  html += `</div>`;
  return html;
}

// ===== FILL (typing) authoring: select -> blank =====
function parseFillAnswerToList(answerStr) {
  const raw = String(answerStr || '').trim();
  if (!raw) return [];
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

function ensureFillSelectState(slide) {
  if (!slide || slide.type !== 'fill') return;
  slide.text = String(slide.text || '');
  slide.answer = String(slide.answer || '');
  slide.options = undefined;
}

function renderFillSelectPreviewHtml(text, answers) {
  const t = String(text || '');
  const parts = t.split('_');
  const blankCount = Math.max(0, parts.length - 1);
  const ans = Array.isArray(answers) ? answers : [];
  let html = '';
  for (let i = 0; i < parts.length; i++) {
    html += escapeHtml(parts[i]);
    if (i < blankCount) {
      const label = String(ans[i] || '').trim();
      html += `<span class="fillkeotha-blank ${label ? '' : 'empty'}" data-blank-index="${i}" onclick="requestRemoveFillBlank(${i}, event)">${escapeHtml(label || 'Khuyết ' + (i + 1))}</span>`;
    }
  }
  return html;
}

function renderFillSelectEditor(slide) {
  ensureFillSelectState(slide);

  const question = String(slide.text || '');
  const answers = parseFillAnswerToList(slide.answer);

  return `
    <div class="fillkeotha-author">
      <div class="form-group hint-group question-wrap">
        <label class="form-label">✏️ Câu điền khuyết (viết đầy đủ, bôi chọn để tạo khuyết)</label>
        <div class="fill-editor-toolbar" id="fillSelectToolbar">
          <button type="button" class="qce-tool" title="Công thức Toán" onclick="openMathEditorForFill('fill')">∑</button>
          <span class="qce-fmt-sep">|</span>
          <button type="button" class="qce-fmt-btn" data-cmd="bold" title="In dm (Ctrl+B)" onclick="applyFillFormat('fill','bold')"><b>B</b></button>
          <button type="button" class="qce-fmt-btn" data-cmd="italic" title="In nghiêng (Ctrl+I)" onclick="applyFillFormat('fill','italic')"><i>I</i></button>
          <button type="button" class="qce-fmt-btn" data-cmd="underline" title="Gạch chân (Ctrl+U)" onclick="applyFillFormat('fill','underline')"><u>U</u></button>
          <span class="qce-fmt-sep">|</span>
          <button type="button" class="qce-fmt-btn" data-cmd="justifyLeft" title="Căn trái" onclick="applyFillFormat('fill','justifyLeft')">=<sub>Trái</sub></button>
          <button type="button" class="qce-fmt-btn" data-cmd="justifyCenter" title="Căn giữa" onclick="applyFillFormat('fill','justifyCenter')">=<sub>Giữa</sub></button>
          <button type="button" class="qce-fmt-btn" data-cmd="justifyRight" title="Căn phải" onclick="applyFillFormat('fill','justifyRight')">=<sub>Phải</sub></button>
          <span class="qce-fmt-sep">|</span>
          <label class="qce-fmt-input" title="Cỡ chữ">Cỡ<input type="number" id="fillSelectFontSize" value="18" min="10" max="72" style="width:40px;" onchange="applyFillFormat('fill','fontSize',this.value)"></label>
          <span class="qce-fmt-sep">|</span>
          <label class="qce-fmt-color" title="Màu chữ">Màu<input type="color" id="fillSelectForeColor" value="#1e293b" oninput="applyFillFormat('fill','foreColor',this.value)"></label>
          <label class="qce-fmt-color" title="Màu nền">Nền<input type="color" id="fillSelectBgColor" value="#ffffff" oninput="applyFillFormat('fill','bgColor',this.value)"></label>
        </div>
        <div class="input-hint">
          <strong>✅ Cách làm:</strong> Gõ câu đầy đủ → bôi chọn từ/cụm từ → popup hiện <b>“Tạo ô khuyết”</b> → bấm tạo.
          <br><b>Công thức Toán:</b> Click ∑ để chèn công thức LaTeX.
          <br><b>Xóa khuyết:</b> bấm vào vị trí khuyết (vòng tròn màu tím) để xóa.
        </div>

        <div
          class="fill-rich-editor"
          id="fillSelectQuestion"
          contenteditable="true"
          onmouseup="onFillSelectionChange(event)"
          onkeyup="onFillSelectionChange(event)"
          oninput="onFillRichEditorInput('fill')"
          style="min-height: 120px;"
          data-placeholder="VD: Hà Nội là thủ đô của Việt Nam"
        >${escapeHtml(question).replace(/\n/g, '<br>') || ''}</div>

        <div class="fillkeotha-popup" id="fillSelectAddPopup" style="display:none;">
          <div class="popup-title">Tạo ô khuyết</div>
          <div class="popup-text" id="fillSelectSelectedText"></div>
          <div class="popup-actions">
            <button type="button" class="popup-btn popup-btn-secondary" onclick="cancelFillAdd()">Hủy</button>
            <button type="button" class="popup-btn popup-btn-primary" onclick="confirmFillAdd()">Tạo khuyết</button>
          </div>
        </div>
      </div>

      <div class="form-group hint-group">
        <label class="form-label">Bạn xem khuyết (bấm vào khuyết để xóa)</label>
        <div class="fillkeotha-preview" id="fillSelectPreview">${renderFillSelectPreviewHtml(question, answers)}</div>

        <div class="fillkeotha-popup" id="fillSelectRemovePopup" style="display:none;">
          <div class="popup-title">Xóa ô khuyết</div>
          <div class="popup-text" id="fillSelectRemoveText"></div>
          <div class="popup-actions">
            <button type="button" class="popup-btn popup-btn-secondary" onclick="cancelFillRemove()">Hủy</button>
            <button type="button" class="popup-btn popup-btn-primary" onclick="confirmFillRemove()">Xóa</button>
          </div>
        </div>
      </div>

      <div class="form-group">
        <div style="font-size: 13px; color: #64748b; line-height:1.7;">
          <b>Chuỗi đáp án (từ tạo):</b> ${escapeHtml(answers.join(', ') || '(chưa có)')}
        </div>
      </div>
    </div>
  `;
}

function ensureFillKeoThaState(slide) {
  if (!slide || slide.type !== 'fillkeotha') return;

  // Normalize question text
  slide.text = String(slide.text || '');

  // Normalize answers: always array
  if (!Array.isArray(slide.answer)) {
    const raw = slide.answer;
    const list = previewNormalizeFillKeoThaAnswer(raw);
    slide.answer = Array.isArray(list) ? list : [];
  }

  if (slide.distractors === undefined || slide.distractors === null) {
    // best-effort: try infer from existing options minus answers
    const opts = previewSplitLines(slide.options || '');
    const ans = (Array.isArray(slide.answer) ? slide.answer : []).map(s => String(s || '').trim()).filter(Boolean);
    const ansSet = new Set(ans.map(s => s.toLowerCase()));
    const inferred = opts.filter(o => !ansSet.has(String(o || '').trim().toLowerCase()));
    slide.distractors = inferred.join('\n');
  }

  // Recompute slide.options as answers + distractors (dedup)
  slide.options = computeFillKeoThaOptions(slide.answer, slide.distractors);
}

function computeFillKeoThaOptions(answers, distractorsText) {
  const ans = (Array.isArray(answers) ? answers : [])
    .map(s => String(s || '').trim())
    .filter(Boolean);
  const dist = previewSplitLines(distractorsText || '');

  const seen = new Set();
  const all = [];
  [...ans, ...dist].forEach((it) => {
    const key = String(it || '').trim().toLowerCase();
    if (!key) return;
    if (seen.has(key)) return;
    seen.add(key);
    all.push(String(it).trim());
  });
  return all.join('\n');
}

function renderFillKeoThaPreviewHtml(text, answers) {
  const t = String(text || '');
  const parts = t.split('_');
  const blankCount = Math.max(0, parts.length - 1);
  const ans = Array.isArray(answers) ? answers : [];
  let html = '';
  for (let i = 0; i < parts.length; i++) {
    html += escapeHtml(parts[i]);
    if (i < blankCount) {
      const label = String(ans[i] || '').trim();
      html += `<span class="fillkeotha-blank ${label ? '' : 'empty'}" data-blank-index="${i}" onclick="requestRemoveFillKeoThaBlank(${i}, event)">${escapeHtml(label || 'Khuyết ' + (i + 1))}</span>`;
    }
  }
  return html;
}

function renderFillKeoThaEditor(slide) {
  ensureFillKeoThaState(slide);

  const question = String(slide.text || '');
  const distractors = String(slide.distractors || '');
  const answers = Array.isArray(slide.answer) ? slide.answer : [];

  return `
    <div class="fillkeotha-author">
      <div class="form-group hint-group question-wrap">
        <label class="form-label">✏️ Câu điền khuyết (viết đầy đủ, bôi chọn để tạo khuyết)</label>
        <div class="fill-editor-toolbar" id="fillKeoThaToolbar">
          <button type="button" class="qce-tool" title="Công thức Toán" onclick="openMathEditorForFill('fillkeotha')">∑</button>
          <span class="qce-fmt-sep">|</span>
          <button type="button" class="qce-fmt-btn" data-cmd="bold" title="In dm (Ctrl+B)" onclick="applyFillFormat('fillkeotha','bold')"><b>B</b></button>
          <button type="button" class="qce-fmt-btn" data-cmd="italic" title="In nghiêng (Ctrl+I)" onclick="applyFillFormat('fillkeotha','italic')"><i>I</i></button>
          <button type="button" class="qce-fmt-btn" data-cmd="underline" title="Gạch chân (Ctrl+U)" onclick="applyFillFormat('fillkeotha','underline')"><u>U</u></button>
          <span class="qce-fmt-sep">|</span>
          <button type="button" class="qce-fmt-btn" data-cmd="justifyLeft" title="Can trái" onclick="applyFillFormat('fillkeotha','justifyLeft')">=<sub>Trái</sub></button>
          <button type="button" class="qce-fmt-btn" data-cmd="justifyCenter" title="Can giữa" onclick="applyFillFormat('fillkeotha','justifyCenter')">=<sub>Giữa</sub></button>
          <button type="button" class="qce-fmt-btn" data-cmd="justifyRight" title="Can phải" onclick="applyFillFormat('fillkeotha','justifyRight')">=<sub>phải</sub></button>
          <span class="qce-fmt-sep">|</span>
          <label class="qce-fmt-input" title="cố chữ">cố<input type="number" id="fillKeoThaFontSize" value="18" min="10" max="72" style="width:40px;" onchange="applyFillFormat('fillkeotha','fontSize',this.value)"></label>
          <span class="qce-fmt-sep">|</span>
          <label class="qce-fmt-color" title="Màu chữ">Màu<input type="color" id="fillKeoThaForeColor" value="#1e293b" oninput="applyFillFormat('fillkeotha','foreColor',this.value)"></label>
          <label class="qce-fmt-color" title="Màu nền">Nền<input type="color" id="fillKeoThaBgColor" value="#ffffff" oninput="applyFillFormat('fillkeotha','bgColor',this.value)"></label>
        </div>
        <div class="input-hint">
          <strong>✅ Cách làm:</strong> Gõ câu đầy đủ → bôi chọn từ/cụm từ → popup hiện <b>“Tạo ô khuyết”</b> → bấm tạo.
          <br><b>Công thức Toán:</b> Click ∑ để chèn công thức LaTeX.
          <br><b>Xóa khuyết:</b> bấm vào vị trí khuyết (vòng tròn màu tím) để xóa.
        </div>

        <div
          class="fill-rich-editor"
          id="fillKeoThaQuestion"
          contenteditable="true"
          onmouseup="onFillKeoThaSelectionChange(event)"
          onkeyup="onFillKeoThaSelectionChange(event)"
          oninput="onFillRichEditorInput('fillkeotha')"
          style="min-height: 120px;"
          data-placeholder="VD: Máy tính có bàn phím và chuột"
        >${escapeHtml(question).replace(/\n/g, '<br>') || ''}</div>

        <div class="fillkeotha-popup" id="fillKeoThaAddPopup" style="display:none;">
          <div class="popup-title">Tạo ô khuyết</div>
          <div class="popup-text" id="fillKeoThaSelectedText"></div>
          <div class="popup-actions">
            <button type="button" class="popup-btn popup-btn-secondary" onclick="cancelFillKeoThaAdd()">Hủy</button>
            <button type="button" class="popup-btn popup-btn-primary" onclick="confirmFillKeoThaAdd()">Tạo khuyết</button>
          </div>
        </div>
      </div>

      <div class="form-group hint-group">
        <label class="form-label">Bạn xem khuyết (bấm vào khuyết để xóa)</label>
        <div class="input-hint">
          <strong>✅ Ghi nhớ:</strong> Các khuyết được lưu theo thứ tự bạn tạo. Danh sách kéo thả cho học sinh = <b>đáp án đúng</b> + <b>đáp án nhiễu</b>.
        </div>
        <div class="fillkeotha-preview" id="fillKeoThaPreview">${renderFillKeoThaPreviewHtml(question, answers)}</div>

        <div class="fillkeotha-popup" id="fillKeoThaRemovePopup" style="display:none; right: 10px; bottom: auto; top: 10px;">
          <div class="popup-title">Xóa ô khuyết</div>
          <div class="popup-text" id="fillKeoThaRemoveText"></div>
          <div class="popup-actions">
            <button type="button" class="popup-btn popup-btn-secondary" onclick="cancelFillKeoThaRemove()">Hủy</button>
            <button type="button" class="popup-btn popup-btn-primary" onclick="confirmFillKeoThaRemove()">Xóa</button>
          </div>
        </div>
      </div>

      <div class="form-group hint-group">
        <label class="form-label">Đáp án nhiễu (Mỗi dòng 1 từ)</label>
        <div class="input-hint">
          <strong>💡 Gợi ý:</strong> Nhập các từ/cụm từ gây nhiễu. Không cần nhập lại đáp án đúng ở đây.
          <br>Ví dụ:
          <br><code>màn hình</code>
          <br><code>loa</code>
        </div>
        <textarea class="form-textarea fill-distractor-input" id="fillKeoThaDistractors" oninput="updateSlideData()">${escapeHtml(distractors)}</textarea>
      </div>

      <div class="form-group">
        <div class="fill-summary-line">
          <b>Danh sách kéo thả (từ tạo):</b> ${escapeHtml(previewSplitLines(computeFillKeoThaOptions(answers, distractors)).join(', ') || '(chưa có)')}
        </div>
      </div>
    </div>
  `;
}

let _fillKeoThaSel = null; // { start, end, text }
let _fillKeoThaRemoveIndex = null;
let _fillKeoThaLastPointer = { x: 0, y: 0 };

function positionFillKeoThaPopupAtPointer(popupEl, pointer) {
  if (!popupEl) return;
  const p = pointer || _fillKeoThaLastPointer || { x: 0, y: 0 };
  const vx = Number.isFinite(p.x) ? p.x : 0;
  const vy = Number.isFinite(p.y) ? p.y : 0;
  const margin = 12;
  let left = vx + 12;
  let top = vy + 12;

  popupEl.style.position = 'fixed';
  popupEl.style.right = 'auto';
  popupEl.style.bottom = 'auto';
  popupEl.style.left = left + 'px';
  popupEl.style.top = top + 'px';
  popupEl.style.display = 'block';

  // Clamp to viewport
  try {
    const r = popupEl.getBoundingClientRect();
    const maxLeft = Math.max(margin, window.innerWidth - r.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - r.height - margin);
    left = Math.min(Math.max(margin, left), maxLeft);
    top = Math.min(Math.max(margin, top), maxTop);
    popupEl.style.left = left + 'px';
    popupEl.style.top = top + 'px';
  } catch (e) {
    // ignore
  }
}

function hideFillKeoThaPopups() {
  const add = document.getElementById('fillKeoThaAddPopup');
  const rem = document.getElementById('fillKeoThaRemovePopup');
  if (add) add.style.display = 'none';
  if (rem) rem.style.display = 'none';
}

function onFillKeoThaSelectionChange(evt) {
  hideFillKeoThaPopups();

  if (evt && Number.isFinite(evt.clientX) && Number.isFinite(evt.clientY)) {
    _fillKeoThaLastPointer = { x: evt.clientX, y: evt.clientY };
  }

  const el = document.getElementById('fillKeoThaQuestion');
  if (!el) return;
  
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  
  const range = sel.getRangeAt(0);
  if (range.collapsed) return;
  
  // Kiểm tra selection nằm trong editor
  if (!el.contains(range.commonAncestorContainer)) return;
  
  const text = sel.toString().trim();
  if (!text) return;
  if (/\r|\n/.test(text)) return;

  _fillKeoThaSel = { range: range.cloneRange(), text };

  const popup = document.getElementById('fillKeoThaAddPopup');
  const textEl = document.getElementById('fillKeoThaSelectedText');
  if (!popup) return;
  if (textEl) textEl.textContent = '"' + text + '"';
  positionFillKeoThaPopupAtPointer(popup, _fillKeoThaLastPointer);
}

function cancelFillKeoThaAdd() {
  _fillKeoThaSel = null;
  hideFillKeoThaPopups();
}

function confirmFillKeoThaAdd() {
  const el = document.getElementById('fillKeoThaQuestion');
  if (!el || !_fillKeoThaSel) return;
  const { range, text } = _fillKeoThaSel;

  // Xóa text đã chọn và thay bằng marker _
  range.deleteContents();
  const marker = document.createTextNode(' _ ');
  range.insertNode(marker);
  
  // Tính blankIndex từ text trước marker
  const newText = getFillEditorText('fillkeotha');
  const blankIndex = (newText.slice(0, newText.indexOf(' _ ')).match(/_/g) || []).length;

  el.setAttribute('data-pending-answer', text);
  el.setAttribute('data-pending-answer-index', String(blankIndex));
  cancelFillKeoThaAdd();
  updateSlideData();
  el.removeAttribute('data-pending-answer');
  el.removeAttribute('data-pending-answer-index');
}

function requestRemoveFillKeoThaBlank(idx, evt) {
  _fillKeoThaRemoveIndex = Number(idx);
  const rem = document.getElementById('fillKeoThaRemovePopup');
  const t = document.getElementById('fillKeoThaRemoveText');
  const slide = slides[currentSlideIndex];
  if (!rem || !slide) return;

  if (evt && Number.isFinite(evt.clientX) && Number.isFinite(evt.clientY)) {
    _fillKeoThaLastPointer = { x: evt.clientX, y: evt.clientY };
  }

  const ans = Array.isArray(slide.answer) ? slide.answer : [];
  const label = String(ans[_fillKeoThaRemoveIndex] || '').trim();
  if (t) t.textContent = label ? '"' + label + '"' : ('Khuyết ' + (_fillKeoThaRemoveIndex + 1));
  hideFillKeoThaPopups();
  positionFillKeoThaPopupAtPointer(rem, _fillKeoThaLastPointer);
}

function cancelFillKeoThaRemove() {
  _fillKeoThaRemoveIndex = null;
  hideFillKeoThaPopups();
}

function replaceNthUnderscore(text, n, replacement) {
  const s = String(text || '');
  let count = -1;
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '_') {
      count++;
      if (count === n) {
        out += String(replacement || '');
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function confirmFillKeoThaRemove() {
  const idx = _fillKeoThaRemoveIndex;
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'fillkeotha' || !Number.isFinite(idx) || idx < 0) {
    cancelFillKeoThaRemove();
    return;
  }
  ensureFillKeoThaState(slide);
  const answers = Array.isArray(slide.answer) ? slide.answer : [];
  const restored = String(answers[idx] || '').trim();

  // Restore the selected text into the question in place of the Nth underscore
  slide.text = replaceNthUnderscore(slide.text, idx, restored || '');
  slide.text = String(slide.text || '').replace(/\s{2,}/g, ' ').trim();

  // Remove that answer
  answers.splice(idx, 1);
  slide.answer = answers;

  // Recompute options
  slide.options = computeFillKeoThaOptions(slide.answer, slide.distractors);

  cancelFillKeoThaRemove();
  // Re-render editor + preview
  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;
}

// ===== SORT EDITOR =====
function renderSortEditor(slide) {
  const raw = (slide.answer || slide.options || '');
  const items = String(raw).split('\n').map(i => i.trim()).filter(i => i);
  if (!items.length) items.push('');

  const isSapXepCau = slide.type === 'sapxepcau';
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">${isSapXepCau ? 'Câu Ðúng (d học sinh sắp xếp)' : 'Các bước/Câu (Theo Thử Tự Ðúng - Mỗi dòng 1 mục)'}</label>
      <div class="input-hint">
        ${isSapXepCau ? `
          <strong>✅ Hướng dẫn:</strong> Nhập <b>câu đúng</b>. Học sinh sẽ kéo thả để sắp xếp lại.
          <br>• Cách 1 (mới từ là 1 thị): nhập câu bình thường.
          <br>Ví d: <code>Em yêu trường em</code>
          <br>• Cách 2 (chia theo cụm): dùng du <code>/</code> để tách cụm.
          <br>Ví d: <code>Em yêu / trường em</code>
        ` : `
          <strong>✅ Hướng dẫn:</strong> Việt các bước theo thứ tự đúng từ trên xuống (Mỗi dòng 1 mục). Học sinh sẽ phải sắp xếp lại.
          <br>Ví d:
          <br><code>bước 1: mở máy</code>
          <br><code>bước 2: Ðang nhập</code>
          <br><code>bước 3: mở phần mềm</code>
        `}
      </div>
      <textarea class="form-textarea" id="sortItems" oninput="updateSlideData()" style="min-height: ${isSapXepCau ? '120px' : '200px'};">${items.join('\n')}</textarea>
    </div>
  `;
}

// ===== GHEP NOI EDITOR =====
function renderGhepNoiEditor(slide) {
  const rawLines = String(slide.answer || '').split(/\r?\n/);
  const pairs = rawLines
    .filter((line) => line !== undefined && line !== null)
    .map((p) => {
      const s = String(p);
      const idx = s.indexOf('_');
      if (idx === -1) return { left: s || '', right: '' };
      return { left: s.slice(0, idx) || '', right: s.slice(idx + 1) || '' };
    });

  if (!pairs.length) pairs.push({ left: '', right: '' });
  
  // Lấy ảnh từ ghepLeftImages và ghepRightImages riêng biệt
  const leftImages = slide.ghepLeftImages || {};
  const rightImages = slide.ghepRightImages || {};
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Các cốp Ghép Nối</label>
      <div class="input-hint">
        <strong>✅ Hướng dẫn:</strong> Click 📷 hoặc hình để thêm/thay đổi hình bên trái hoặc bên phải.
      </div>
      <div id="pairsList" class="options-list pairs-list">
        ${pairs.map((pair, i) => {
          const leftText = pair.left.trim();
          const rightText = pair.right.trim();
          const leftImg = leftImages[i] || '';
          const rightImg = rightImages[i] || '';
          return `
          <div class="option-item pair-item" draggable="true" ondragstart="pairDragStart(event, ${i})" ondragover="pairDragOver(event)" ondrop="pairDrop(event, ${i})">
            <span class="drag-handle">☰</span>
            <input type="text" class="form-input" value="${escapeHtml(leftText)}" 
              placeholder="Bên trái" data-pair-left="${i}" oninput="updateSlideData()" onkeydown="handleEnterKeyPair(event, ${i})">
            ${renderOptionImageSlot(leftImg, i, 'ghep-left')}
            <span class="pair-arrow" aria-hidden="true">↔</span>
            <input type="text" class="form-input" value="${escapeHtml(rightText)}" 
              placeholder="Bên phải" data-pair-right="${i}" oninput="updateSlideData()" onkeydown="handleEnterKeyPair(event, ${i})">
            ${renderOptionImageSlot(rightImg, i, 'ghep-right')}
            ${pairs.length > 1 ? `<button class="btn-remove-option" onclick="removePair(${i})">✕</button>` : ''}
          </div>
        `}).join('')}
      </div>
      <button type="button" class="btn-add-option" onclick="addPair()">+ Thêm cặp</button>
    </div>
  `;
}

// ===== GHEP HINH EDITOR =====
function renderGhepHinhEditor(slide) {
  const rawLines = String(slide.answer || '').split(/\r?\n/);
  const pairs = rawLines
    .filter((line) => line !== undefined && line !== null)
    .map((p) => {
      const s = String(p).trim();
      const idx = s.indexOf('_');
      if (idx === -1) return { text: s || '', image: '' };
      return { text: s.slice(0, idx) || '', image: s.slice(idx + 1) || '' };
    });

  if (!pairs.length) pairs.push({ text: '', image: '' });
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Các cốp Tên - URL Hình</label>
      <div class="input-hint">
        <strong>📷 Hướng dẫn:</strong> Click || để chọn hình, hoặc nhập URL hình ảnh trực tiếp.
      </div>
      <div id="imagePairsList" class="options-list image-pairs-list">
        ${pairs.map((pair, i) => {
          const imgUrl = pair.image ? (pair.image.startsWith('/') || pair.image.startsWith('http') || pair.image.startsWith('blob:') ? pair.image : '/data/' + pair.image) : '';
          const hasImg = !!pair.image;
          return `
          <div class="option-item image-pair-item" draggable="true" ondragstart="imagePairDragStart(event, ${i})" ondragover="pairDragOver(event)" ondrop="imagePairDrop(event, ${i})">
            <span class="drag-handle">✅</span>
            <input type="text" class="form-input ghephinh-text-input" value="${escapeHtml(pair.text)}" 
              placeholder="Tên" data-image-text="${i}" oninput="updateSlideData()" onkeydown="handleEnterKeyImagePair(event, ${i})">
            <div class="ghephinh-img-section">
              ${hasImg ? `
              <div class="ghephinh-thumb-wrap" 
                onmouseenter="showOptThumbZoom(this,event)" onmousemove="moveOptThumbZoom(event)" onmouseleave="hideOptThumbZoom()">
                <img src="${escapeHtml(imgUrl)}" class="opt-thumb ghephinh-thumb" 
                  onclick="browseImagePairFile(${i})" 
                  ondblclick="event.stopPropagation();showOptionImagePopup('${escapeHtml(imgUrl)}',event)"
                  title="Click: thay hình | Double-click: xem phóng to" 
                  onerror="this.parentElement.classList.add('img-error')">
                <button type="button" class="opt-img-delete" onclick="event.stopPropagation();clearImagePairUrl(${i})" title="Xóa hình">✕</button>
              </div>
              ` : `
              <button type="button" class="btn-add-ghephinh-img" onclick="browseImagePairFile(${i})" title="Chọn hình">🖼️</button>
              `}
              <input type="text" class="form-input ghephinh-url-input" value="${escapeHtml(pair.image)}" 
                placeholder="URL hình" data-image-url="${i}" oninput="updateSlideData();renderGhepHinhThumb(${i})" onblur="handleImagePairUrlBlur(${i})" onkeydown="handleEnterKeyImagePair(event, ${i})">
              <button type="button" class="btn-url-browse" onclick="event.stopPropagation(); browseImagePairFile(${i})" title="Chọn tệp">📁</button>
            </div>
            ${pairs.length > 1 ? `<button class="btn-remove-option" onclick="removeImagePair(${i})">✕</button>` : ''}
          </div>
        `}).join('')}
      </div>
      <input type="file" id="imagePairFile" class="hidden" onchange="handleImagePairFileSelected(event)" accept="image/*" />
      <button type="button" class="btn-add-option" onclick="addImagePair()">+ Thêm cặp</button>
    </div>
  `;
}

// Xóa URL hình của ghephinh pair tải index
function clearImagePairUrl(index) {
  const input = document.querySelector(`[data-image-url="${index}"]`);
  if (input) {
    input.value = '';
    input.dataset.prevUrl = '';
    updateSlideData();
    renderSlideEditor();
  }
}

// Re-render thumbnail khi nhập URL - dùng debounce để tránh gửi quá nhiều
let _ghepHinhThumbTimer = null;
function renderGhepHinhThumb(index) {
  clearTimeout(_ghepHinhThumbTimer);
  _ghepHinhThumbTimer = setTimeout(() => {
    const input = document.querySelector(`[data-image-url="${index}"]`);
    if (!input) return;
    const url = String(input.value || '').trim();
    const wrap = input.closest('.ghephinh-img-section');
    if (!wrap) return;
    // Re-render editor khi URL thay đổi để hiển thị thumbnail
    renderSlideEditor();
  }, 500);
}

async function handleImagePairUrlBlur(index) {
  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide || String(slide.type || '') !== 'ghephinh') return;

  const idx = typeof index === 'number' ? index : parseInt(index, 10);
  if (Number.isNaN(idx)) return;

  const input = document.querySelector(`[data-image-url="${idx}"]`);
  if (!input) return;

  const prevUrl = String(input.dataset.prevUrl || '').trim();
  const rawNewUrl = String(input.value || '').trim();
  let newUrl = rawNewUrl;

  // Normalize local/runtime URLs (Windows path, data/... etc) to match the shared URL module behavior
  if (newUrl && !looksLikeHttpUrl(newUrl) && window.MediaUtils.normalizeRuntimeUrl) {
    const normalized = String(window.MediaUtils.normalizeRuntimeUrl(newUrl) || '').trim();
    if (normalized && normalized !== newUrl) {
      newUrl = normalized;
      input.value = normalized;
      updateSlideData();
    }
  }

  if (prevUrl === newUrl) {
    input.dataset.prevUrl = newUrl;
    return;
  }

  if (!lessonPath) {
    if (looksLikeHttpUrl(newUrl) && !looksLikeVideoUrl(newUrl)) {
      showToast('Hãy lưu bài giảng trước để tải ảnh vẽ');
    }
    return;
  }

  // Delete old uploaded asset if it was local
  if (prevUrl && (prevUrl.startsWith('/') || prevUrl.startsWith('data/'))) {
    try {
      await maybeDeleteOrphanLessonAssetUrl(prevUrl);
    } catch (_) {
      // ignore
    }
  }

  // Import internet image URLs into lesson assets
  if (looksLikeHttpUrl(newUrl) && !looksLikeVideoUrl(newUrl)) {
    const local = await importImageUrlToLessonAssets(newUrl);
    if (local) {
      input.value = local;
      input.dataset.prevUrl = local;
      updateSlideData();
      showToast('Đã tải ảnh vẽ thu mốc bài giảng');
      return;
    }
  }

  input.dataset.prevUrl = newUrl;
}

// ===== ESSAY EDITOR =====
function renderEssayEditor(slide) {
  const content = slide.content || '';
  const placeholder = slide.placeholder || 'Nhập câu trả lời...';
  const maxScore = Number(slide.maxScore) || 10;
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Hướng Dẫn</label>
      <div class="input-hint">
        <strong>✅ Hướng dẫn:</strong> Viết hướng dẫn để học sinh biết cần viết gì, bao nhiêu từ, kết cấu ra sao.
      </div>
      <div class="form-textarea rich-editor" id="essayContent" contenteditable="true" data-placeholder="Nhập Hướng dẫn..." oninput="updateSlideData()">${formatRichForEditor(content)}</div>
    </div>
    <div class="form-row">
      <div class="form-group hint-group">
        <label class="form-label">Placeholder (văn bản gợi ý)</label>
        <input type="text" class="form-input" id="essayPlaceholder" value="${placeholder}" oninput="updateSlideData()">
      </div>
      <div class="form-group">
        <label class="form-label">Thang điểm tối đa</label>
        <input type="number" class="form-input" id="essayMaxScore" min="1" max="100" value="${escapeHtml(maxScore)}" oninput="updateSlideData()">
      </div>
    </div>
  `;
}

// ===== UPLOAD EDITOR =====
function renderUploadEditor(slide) {
  const content = slide.content || '';
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Huứng Dẩn Nộp File</label>
      <div class="input-hint">
        <strong>✅ Hướng dẫn:</strong> Hướng dẫn loại file nào, dung luứng tải da, nội dung cần có trong file.
      </div>
      <div class="form-textarea rich-editor" id="uploadContent" contenteditable="true" data-placeholder="Nhập Hướng dẫn nạp file..." oninput="updateSlideData()">${formatRichForEditor(content)}</div>
    </div>
  `;
}

// ===== CONTENT EDITOR =====
// Layout templates for content/info slides (PowerPoint-like)
function getContentLayoutTemplates() {
  return [
    {
      id: 'twoCol',
      label: '✅ 2 Cắt: Nội dung + Media',
      blocks: [
        { id: 'text1', kind: 'rich', size: 'large', supportsMedia: false },
        { id: 'media1', kind: 'media' }
      ]
    },
    {
      id: 'textOnly',
      label: '✅ Chỉ nội dung',
      blocks: [{ id: 'text1', kind: 'rich', size: 'large', supportsMedia: false }]
    },
    {
      id: 'mediaOnly',
      label: '📷 Chỉ media (URL)',
      blocks: [{ id: 'media1', kind: 'media' }]
    },
    {
      id: 'mediaTop',
      label: '✅📷 Media trên - Nội dung dưới',
      blocks: [
        { id: 'media1', kind: 'media' },
        { id: 'text1', kind: 'rich', size: 'large', supportsMedia: false }
      ]
    },
    {
      id: 'mediaLeft',
      label: '✅📷 Media trái - Nội dung phải',
      blocks: [
        { id: 'media1', kind: 'media' },
        { id: 'text1', kind: 'rich', size: 'large', supportsMedia: false }
      ]
    },
    {
      id: 'pptGrid2x2',
      label: '✅ 4 ô (2×2) - nhập tự do',
      blocks: [
        { id: 'a', kind: 'rich', size: 'small', supportsMedia: true },
        { id: 'b', kind: 'rich', size: 'small', supportsMedia: true },
        { id: 'c', kind: 'rich', size: 'small', supportsMedia: true },
        { id: 'd', kind: 'rich', size: 'small', supportsMedia: true }
      ]
    },
    {
      id: 'pptText2Media',
      label: '✅ + ✅✅✅ 1 ô chữ + 2 media',
      blocks: [
        { id: 'text1', kind: 'rich', size: 'large', supportsMedia: false },
        { id: 'media1', kind: 'media' },
        { id: 'media2', kind: 'media' }
      ]
    }
  ];
}

function getContentLayoutTemplate(id) {
  const templates = getContentLayoutTemplates();
  return templates.find(t => t.id === id) || templates[0];
}

function ensureContentLayoutData(slide) {
  if (!slide || typeof slide !== 'object') return;

  const hasAnyMediaUrl = (() => {
    if (slide.url) return true;
    const blocks = slide.layoutData?.blocks;
    if (blocks && typeof blocks === 'object') {
      for (const k of Object.keys(blocks)) {
        const b = blocks[k];
        if (b && typeof b === 'object' && String(b.url || '').trim()) return true;
      }
    }
    return false;
  })();

  // Default layouts for content slides:
  // - With media: twoCol (text + media)
  // - Without media: textOnly
  const templateId = (slide.layout && String(slide.layout).trim())
    ? String(slide.layout).trim()
    : (hasAnyMediaUrl ? 'twoCol' : 'textOnly');

  slide.layout = templateId;
  if (!slide.layoutData || typeof slide.layoutData !== 'object') {
    slide.layoutData = { blocks: {} };
  }
  if (!slide.layoutData.blocks || typeof slide.layoutData.blocks !== 'object') {
    slide.layoutData.blocks = {};
  }

  // Backward-compatible migration from legacy fields
  if (slide.content && !slide.layoutData.blocks.text1) {
    slide.layoutData.blocks.text1 = { html: String(slide.content || '') };
  }
  if (slide.url && !slide.layoutData.blocks.media1) {
    slide.layoutData.blocks.media1 = { url: String(slide.url || '') };
  }

  // Ensure blocks exist for current template
  const tpl = getContentLayoutTemplate(templateId);
  (tpl.blocks || []).forEach((b) => {
    if (!slide.layoutData.blocks[b.id]) slide.layoutData.blocks[b.id] = {};
  });
}

let pendingLayoutBlockId = null;

function browseLayoutBlockFile(blockId) {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return;
  }
  pendingLayoutBlockId = String(blockId || '');
  const input = document.getElementById('layoutBlockFile');
  if (input) input.click();
}

function getCurrentSlideForLayoutEdit() {
  if (currentSlideIndex === -1) return null;
  const slide = slides[currentSlideIndex];
  if (!slide) return null;
  if (String(slide.type || '') !== 'content') return null;
  ensureContentLayoutData(slide);
  return slide;
}

function extractYouTubeId(url) {
  if (window.MediaUtils.extractYouTubeId) return window.MediaUtils.extractYouTubeId(url);
  const s = String(url || '');
  return s.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/)?.[1] || '';
}

async function importImageUrlToLessonAssets(url) {
  if (!lessonPath) return '';
  const normalized = String(url || '').trim();
  if (!looksLikeHttpUrl(normalized)) return '';
  try {
    const resp = await fetch('/api/lesson/import-image-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: lessonPath, url: normalized })
    });
    const data = await resp.json();
    if (data && data.success && data.url) return String(data.url);
  } catch (e) {
    console.warn('import-image-url failed', e);
  }
  return '';
}

async function uploadFileToLessonAssets(file, oldUrl = '') {
  if (!lessonPath) {
    console.warn('uploadFileToLessonAssets: lessonPath is empty');
    return '';
  }
  try {
    const form = new FormData();
    form.append('path', lessonPath);
    form.append('oldUrl', oldUrl || '');
    if (DEFER_ASSET_DELETION_UNTIL_SAVE) form.append('deferDelete', '1');
    form.append('file', file);
    const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: form });
    const data = await resp.json();
    if (data && data.success && data.url) return String(data.url);
    // Log server error message
    if (data && data.message) {
      console.warn('upload-asset server error:', data.message);
      showToast(data.message);
    }
  } catch (e) {
    console.warn('upload-asset failed', e);
  }
  return '';
}

async function handleLayoutBlockFileSelected(event) {
  const file = eventtargetfiles[0];
  if (!file) return;

  // Reset input so selecting the same file again still triggers change
  try { event.target.value = ''; } catch (_) { /* ignore */ }

  const slide = getCurrentSlideForLayoutEdit();
  if (!slide) return;

  const bid = String(pendingLayoutBlockId || '');
  if (!bid) return;
  const oldUrl = String(slide.layoutData?.blocks[bid]?.url || '');
  const url = await uploadFileToLessonAssets(file, oldUrl);
  if (!url) {
    alert('? Không thể tải tệp lên.');
    return;
  }

  const input = document.getElementById(`layoutBlockUrl_${bid}`);
  if (input) {
    input.value = url;
    input.dataset.prevUrl = url;
  }

  updateSlideData();
  showToast('Đã thêm tệp vào ô media');
  pendingLayoutBlockId = null;
}

async function handleLayoutBlockUrlBlur(blockId) {
  const slide = getCurrentSlideForLayoutEdit();
  if (!slide) return;

  const bid = String(blockId || '');
  const input = document.getElementById(`layoutBlockUrl_${bid}`);
  if (!input) return;

  const prevUrl = String(input.dataset.prevUrl || '').trim();
  const newUrl = String(input.value || '').trim();

  if (prevUrl === newUrl) {
    input.dataset.prevUrl = newUrl;
    return;
  }

  if (!lessonPath) {
    if (looksLikeHttpUrl(newUrl) && !looksLikeVideoUrl(newUrl)) {
      showToast('Hãy lưu bài giảng trước để tải ảnh vẽ');
    }
    return;
  }

  // Delete old uploaded asset if it was local.
  // Safety: defer deletion until Save so unsaved edits won't lose files.
  if (!DEFER_ASSET_DELETION_UNTIL_SAVE) {
    if (prevUrl && (prevUrl.startsWith('/') || prevUrl.startsWith('data/'))) {
      try {
        await fetch('/api/lesson/delete-asset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: lessonPath, url: prevUrl })
        });
      } catch (_) { /* ignore */ }
    }
  }

  // Import internet image URLs into lesson assets
  if (looksLikeHttpUrl(newUrl) && !looksLikeVideoUrl(newUrl)) {
    const local = await importImageUrlToLessonAssets(newUrl);
    if (local) {
      input.value = local;
      input.dataset.prevUrl = local;
      updateSlideData();
      showToast('Đã tải ảnh vẽ thu mốc bài giảng');
      return;
    }
  }

  input.dataset.prevUrl = newUrl;
}

async function handleLayoutRichPaste(event, blockId) {
  const slide = getCurrentSlideForLayoutEdit();
  if (!slide) return;
  const bid = String(blockId || '');
  if (!bid) return;

  // If clipboard has an image file -> upload and insert <img>
  const files = Array.from(eventclipboardData?.files || []);
  const imgFile = files.find(f => /^image\//i.test(f.type));
  if (imgFile) {
    event.preventDefault();
    const url = await uploadFileToLessonAssets(imgFile, '');
    if (!url) {
      showToast('Không thể tải ảnh từ clipboard');
      return;
    }
    document.execCommand('insertHTML', false, `<div><img src="${escapeHtml(url)}" alt="" style="max-width:100%; border-radius:8px;" /></div>`);
    updateSlideData();
    showToast('Đã dán ảnh (dã tải vẽ bài giảng)');
    return;
  }

  const text = String(eventclipboardData?.getData('text') || '').trim();
  if (!text) return;

  // Paste image link -> download and insert
  const looksLikeImageLink = looksLikeHttpUrl(text) && /\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|#|$)/i.test(text);
  if (looksLikeImageLink) {
    event.preventDefault();
    const local = await importImageUrlToLessonAssets(text);
    const finalUrl = local || text;
    document.execCommand('insertHTML', false, `<div><img src="${escapeHtml(finalUrl)}" alt="" style="max-width:100%; border-radius:8px;" /></div>`);
    updateSlideData();
    showToast(local ? 'Đã tải ảnh vẽ bài giảng' : 'Đã dán link ảnh');
    return;
  }

  // Paste YouTube link -> embed iframe
  const ytId = extractYouTubeId(text);
  if (ytId) {
    event.preventDefault();
    const embed = `https://www.youtube.com/embed/${ytId}`;
    document.execCommand('insertHTML', false, `<div style="position:relative; padding-top:56.25%;"><iframe src="${escapeHtml(embed)}" style="position:absolute; inset:0; width:100%; height:100%; border:0; border-radius:10px;" allowfullscreen></iframe></div>`);
    updateSlideData();
    showToast('Đã nhúng video YouTube');
    return;
  }

  event.preventDefault();
  const plain = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  document.execCommand('insertText', false, plain);
  updateSlideData();
}

function renderContentEditor(slide) {
  ensureContentLayoutData(slide);
  const layout = slide.layout || 'twoCol';
  const tpl = getContentLayoutTemplate(layout);
  const templates = getContentLayoutTemplates();
  const blocks = slide.layoutData?.blocks || {};

  const blocksEditorHtml = (tpl.blocks || []).map((b) => {
    const label = b.kind === 'media' ? 'Media (URL)' : 'Nội dung';
    const block = blocks[b.id] || {};
    const isLarge = b.size === 'large';
    const textHtml = formatRichForEditor(block.html || '');
    const mediaUrl = String(block.url || '');

    if (b.kind === 'media') {
      return `
        <div class="form-group hint-group" style="border:1px solid #e5e7eb; border-radius:10px; padding:12px;">
          <label class="form-label">📷 ${label} (${escapeHtml(b.id)})</label>
          <div class="url-input-row">
            <input type="text" class="form-input" id="layoutBlockUrl_${escapeHtml(b.id)}" value="${escapeHtml(mediaUrl)}"
              oninput="updateSlideData()" onblur="handleLayoutBlockUrlBlur('${escapeHtml(b.id)}')" placeholder="https://...">
            <button type="button" class="btn-url-browse" onclick="browseLayoutBlockFile('${escapeHtml(b.id)}')">✅ Chọn tệp</button>
          </div>
          <div class="url-hint">
            <strong>✅</strong> Có thị dán link ảnh/video hoặc chọn tệp từ máy.
          </div>
        </div>
      `;
    }

    // rich text block
    const mediaRow = b.supportsMedia ? `
      <div style="margin-top:10px;">
        <label class="form-label" style="margin-bottom:6px;">✅ Media (tùy chọn)</label>
        <div class="url-input-row">
          <input type="text" class="form-input" id="layoutBlockUrl_${escapeHtml(b.id)}" value="${escapeHtml(mediaUrl)}"
            oninput="updateSlideData()" onblur="handleLayoutBlockUrlBlur('${escapeHtml(b.id)}')" placeholder="https://...">
          <button type="button" class="btn-url-browse" onclick="browseLayoutBlockFile('${escapeHtml(b.id)}')">✅ Chọn tệp</button>
        </div>
      </div>
    ` : '';

    return `
      <div class="form-group hint-group" style="border:1px solid #e5e7eb; border-radius:10px; padding:12px;">
        <label class="form-label">✅ ${label} (${escapeHtml(b.id)})</label>
        <div class="form-textarea rich-editor" id="layoutBlockText_${escapeHtml(b.id)}" contenteditable="true"
          data-placeholder="Nhập nội dung..." oninput="updateSlideData()" onpaste="handleLayoutRichPaste(event, '${escapeHtml(b.id)}')"
          style="min-height:${isLarge ? '220px' : '120px'};">${textHtml}</div>
        ${mediaRow}
        <div class="input-hint">
          <strong>✅</strong> Có thị dán ảnh (clipboard), link ảnh hoặc link YouTube trực tiếp vào ô này.
        </div>
      </div>
    `;
  }).join('');
  
  return `
    <div class="form-group hint-group">
      <label class="form-label">Layout (bố cục trình chiếu)</label>
      <div class="input-hint">
        <strong>✅ gửi ý:</strong> Chọn bố cục kiểu PowerPoint (nhiều ô/khung). Mỗi ô có thị nhập tự do.
      </div>
      <select class="form-select" id="infoLayout" onchange="updateSlideData()">
        ${templates.map(t => `<option value="${escapeHtml(t.id)}" ${layout === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
      </select>
    </div>

    <input type="file" id="layoutBlockFile" class="hidden" onchange="handleLayoutBlockFileSelected(event)"
      accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" />

    ${blocksEditorHtml}
  `;
}

// ===== UPDATE SLIDE DATA =====
function updateSlideData() {
  if (_veIsComposing) { _veCompositionPending = true; return; }
  if (currentSlideIndex === -1) return;

  // Create undo checkpoints for typical editing (throttled)
  try {
    if (!__veHistoryIsRestoring) maybePushUndoCheckpoint('edit');
  } catch (_) {}
  
  const slide = slides[currentSlideIndex];
  if (!slide.id) slide.id = generateSlideId();

  // Snapshot asset URLs before mutating slide fields.
  // This enables auto deletion of uploaded files when they are removed from the slide.
  const __beforeUrls = snapshotSlideAssetUrls(slide);

  const prevParentMasterId = slide.parentMasterId ? String(slide.parentMasterId) : '';
  
  // lưu Tiêu đề câu hỏi (mới)
  const titleInput = document.getElementById('slideTitle');
  if (titleInput) {
    slide.title = titleInput.value.trim() || undefined;
  }

  const layerPresetSelect = getActiveQuestionLayerPresetSelect();
  if (layerPresetSelect) {
    const pid = String(layerPresetSelect.value || '').trim();
    slide.questionLayerPresetId = pid || undefined;
  }
  
  // Lưu trạng thái editor đang mở (SlideInfor / Nội dung câu hỏi)
  persistMountedEditorDesignForSlide(currentSlideIndex);
  
  // Fallback cho fill types
  if (slide.type === 'fillkeotha') {
    const q = document.getElementById('fillKeoThaQuestion');
    if (q) slide.text = getFillEditorText('fillkeotha');
  } else if (slide.type === 'fill') {
    const q = document.getElementById('fillSelectQuestion');
    if (q) slide.text = getFillEditorText('fill');
  }

  // Keep URL inline preview in sync while typing
  try { updateSlideUrlInlinePreview(); } catch (_) {}

  if (slide.type !== 'master' && slide.type !== 'mastermedia') {
    const pm = document.getElementById('parentMasterId')?.value || '';
    const nextParentMasterId = pm ? String(pm) : '';

    // Prevent self-parenting
    if (nextParentMasterId && slide.id && String(slide.id) === nextParentMasterId) {
      slide.parentMasterId = undefined;
      try {
        const el = document.getElementById('parentMasterId');
        if (el) el.value = '';
      } catch (_) {}
      try { showToast('Không thị chọn chính slide làm master cha'); } catch (_) {}
    } else {
      slide.parentMasterId = nextParentMasterId ? nextParentMasterId : undefined;
    }

    // Keep Slide master infor ordering in sync.
    try {
      const nextPid = slide.parentMasterId ? String(slide.parentMasterId) : '';
      if (prevParentMasterId !== nextPid) {
        if (prevParentMasterId) {
          const prevIdx = findSlideIndexById(prevParentMasterId);
          const prevParent = prevIdx >= 0 ? slides[prevIdx] : null;
          if (prevParent && isSlideInforType(prevParent)) {
            rebuildSlideInforMasterChildrenById(prevParentMasterId, { createIfMissing: false });
          }
        }

        if (nextPid) {
          const nextIdx = findSlideIndexById(nextPid);
          const nextParent = nextIdx >= 0 ? slides[nextIdx] : null;
          if (nextParent && isSlideInforType(nextParent)) {
            rebuildSlideInforMasterChildrenById(nextPid, { createIfMissing: true });
          }
        }
      }
    } catch (_) {}
  } else if (slide.type === 'master') {
    // Master slides cannot be children
    slide.parentMasterId = undefined;
    slide.gameType = document.getElementById('masterGameTypeToolbar')?.value
      || document.getElementById('masterGameType')?.value
      || slide.gameType
      || 'race';

    if (String(slide.gameType || '') === 'web:maze-quest') {
      const raw = document.getElementById('mazeDifficultyToolbar')?.value
        || document.getElementById('mazeDifficulty')?.value;
      const n = Number(raw);
      slide.mazeDifficulty = (Number.isFinite(n) && n >= 1 && n <= 5) ? n : (Number(slide.mazeDifficulty || 0) || 3);

      // Theme is locked to garden.
      slide.mazeVariant = 'garden';
    } else {
      slide.mazeDifficulty = undefined;
      slide.mazeVariant = undefined;
    }
  } else {
    // mastermedia: container slide, cannot be a child
    slide.parentMasterId = undefined;
  }

  // Master media child: cue time (seconds)
  try {
    const tEl = document.getElementById('mediaCueTimeSec');
    if (tEl) {
      const v = Number(tEl.value);
      if (Number.isFinite(v) && v >= 0) slide.timeSec = Math.round(v * 10) / 10;
      else slide.timeSec = 0;
    }
  } catch (_) {}

  // Thời gian trả lời (timeLimitSec)
  try {
    const tlEl = document.getElementById('veTimeLimitSec');
    if (tlEl) {
      const v = Number(tlEl.value);
      slide.timeLimitSec = (Number.isFinite(v) && v > 0) ? v : undefined;
    }
  } catch (_) {}
  
  switch (slide.type) {
    case 'choice':
      updateChoiceData(slide);
      break;
    case 'multiple':
      updateMultipleData(slide);
      break;
    case 'boolean':
      updateBooleanData(slide);
      break;
    case 'fill':
    case 'fillkeotha':
      updateFillData(slide);
      break;
    case 'sort':
    case 'sapxepcau':
      updateSortData(slide);
      break;
    case 'ghepnoi':
      updateGhepNoiData(slide);
      break;
    case 'ghephinh':
      updateGhepHinhData(slide);
      break;
    case 'quantam':
      slide.placeholder = document.getElementById('quantamPlaceholder')?.value || '';
      // quantam không dùng answer/options
      slide.answer = undefined;
      slide.options = undefined;
      break;
    case 'binhchonsao':
      slide.maxStars = Number(document.getElementById('starMax')?.value) || Number(slide.maxStars) || 5;
      // bình chọn sao không dùng answer/options
      slide.answer = undefined;
      slide.options = undefined;
      break;
    case 'essay':
      updateEssayData(slide);
      break;
    case 'upload':
      updateUploadData(slide);
      break;
    case 'peergrade': {
      // Simple peergrade: no criteria
      slide.criteria = undefined;
      slide.maxScore = Number(document.getElementById('peerMaxScore')?.value) || Number(slide.maxScore) || 10;

      const mode = String(document.getElementById('peerInputMode')?.value || '').trim();
      slide.inputMode = mode || 'number';

      // Keep peerTargetSlideNumber if present (used to link grading to essay/upload even when slides are far apart).

      // peergrade doesn't use answer/options
      slide.answer = undefined;
      slide.options = undefined;
      slide.placeholder = undefined;
      slide.content = undefined;
      slide.maxStars = undefined;
      break;
    }
    case 'rubric': {
      // Rubric (criteria-based): criteria comes from textarea (one line per criterion)
      const raw = String(document.getElementById('rubricCriteria')?.value || '');
      slide.criteria = raw
        .split(/\r?\n/)
        .map(s => String(s || '').trim())
        .filter(Boolean);
      slide.maxScore = 10;

      const mode = String(document.getElementById('rubricInputMode')?.value || '').trim();
      slide.inputMode = mode || 'stars';

      // Keep peerTargetSlideNumber if present (used to link grading to essay/upload even when slides are far apart).
      slide.answer = undefined;
      slide.options = undefined;
      slide.placeholder = undefined;
      slide.content = undefined;
      slide.maxStars = undefined;
      break;
    }
    case 'mindmap': {
      // mindmap không dùng answer/options
      slide.answer = undefined;
      slide.options = undefined;
      slide.content = undefined;
      slide.placeholder = undefined;
      slide.maxStars = undefined;

      // Mindmap is edited in a dedicated iframe page; keep whatever it has already written.
      // Normalize to ensure consistent shape.
      slide.mindmap = normalizeMindmapSlide(slide);
      break;
    }
    case 'content':
      updateContentData(slide);
      break;

    case 'master':
      // no-op (master config handled above)
      break;
  }

  // Auto delete orphaned lesson assets removed by this edit.
  // Safe: server validates path and only deletes inside the lesson's assets folder.
  try {
    const __afterUrls = snapshotSlideAssetUrls(slide);
    const removed = diffRemovedUrls(__beforeUrls, __afterUrls);
    if (removed.length) {
      removed.forEach((u) => {
        try { void maybeDeleteOrphanLessonAssetUrl(u); } catch (_) {}
      });
    }
    if (slide?.id) __slideAssetUrlSnapshotBySlideId.set(String(slide.id), __afterUrls);
  } catch (_) {
    // ignore
  }
  
  _veDebouncedRender();

  isDirty = true;
}

// Helper: lấy text thuần từ HTML (loại bỏ tags)
function stripHtmlTags(html) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div.textContent || div.innerText || '';
}

function updateChoiceData(slide) {
  const inputs = document.querySelectorAll('[data-option-index]');
  if (!inputs.length && syncCanvasOnlyQuestionDataFromDesign(slide)) return;
  // Lấy media hiện tại để kiểm tra option có media không
  const optionImages = slide.optionImages || {};
  const optionGeometry = slide.optionGeometry || {};
  const optionLatex = slide.optionLatex || {};
  
  // Đọc cả HTML và text thuần từ contenteditable
  const rawOptions = Array.from(inputs).map((input, i) => {
    // Nếu là contenteditable div, lấy innerHTML và textContent
    const isRichInput = input.classList.contains('option-rich-input');
    let html = '';
    let text = '';
    if (isRichInput) {
      html = input.innerHTML || '';
      text = stripHtmlTags(html).trim();
    } else {
      // Fallback cho input thường
      text = (input.value || '').trim();
      html = escapeHtml(text);
    }
    // Loại bỏ [img] cũ nếu có
    text = text.replace(/\s*\[img\]\S+/g, '').trim();
    return { text, html };
  });
  
  // Giữ lại option nếu có text HOẶC có media (image/geometry/latex)
  const optionsWithMedia = rawOptions.map((o, i) => {
    const hasMedia = optionImages[i] || optionGeometry[i] || optionLatex[i];
    return { text: o.text, html: o.html, hasMedia, originalIndex: i };
  });
  
  // Chỉ filter những option rỗng VÀ không có media
  const filteredOptions = optionsWithMedia.filter(o => o.text || o.hasMedia);
  
  // Cập nhật options (text thuần để tương thích)
  slide.options = filteredOptions.map(o => o.text).join('\n');
  
  // Lưu HTML format riêng
  const newHtml = {};
  filteredOptions.forEach((o, newIdx) => {
    if (o.html && o.html !== escapeHtml(o.text)) {
      newHtml[newIdx] = o.html;
    }
  });
  slide.optionHtml = Object.keys(newHtml).length > 0 ? newHtml : undefined;
  
  // Remap media data theo index mới
  ['optionImages', 'optionGeometry', 'optionLatex'].forEach(key => {
    const oldData = slide[key] || {};
    const newData = {};
    filteredOptions.forEach((o, newIdx) => {
      if (oldData[o.originalIndex]) {
        newData[newIdx] = oldData[o.originalIndex];
      }
    });
    slide[key] = Object.keys(newData).length > 0 ? newData : undefined;
  });
  
  // Remap answer nếu có option bị xóa
  const checked = document.querySelector('input[name="correctAnswer"]:checked');
  const oldAnswerIdx = checked ? parseInt(checked.value) : 0;
  // Tìm index mới của answer
  const newAnswerIdx = filteredOptions.findIndex(o => o.originalIndex === oldAnswerIdx);
  slide.answer = newAnswerIdx >= 0 ? newAnswerIdx : 0;
}

function updateMultipleData(slide) {
  const inputs = document.querySelectorAll('[data-option-index]');
  if (!inputs.length && syncCanvasOnlyQuestionDataFromDesign(slide)) return;
  // Lấy media hiện tại để kiểm tra option có media không
  const optionImages = slide.optionImages || {};
  const optionGeometry = slide.optionGeometry || {};
  const optionLatex = slide.optionLatex || {};
  
  // Đọc cả HTML và text thuần từ contenteditable
  const rawOptions = Array.from(inputs).map((input, i) => {
    const isRichInput = input.classList.contains('option-rich-input');
    let html = '';
    let text = '';
    if (isRichInput) {
      html = input.innerHTML || '';
      text = stripHtmlTags(html).trim();
    } else {
      text = (input.value || '').trim();
      html = escapeHtml(text);
    }
    text = text.replace(/\s*\[img\]\S+/g, '').trim();
    return { text, html };
  });
  
  // Giữ lại option nếu có text HOẶC có media (image/geometry/latex)
  const optionsWithMedia = rawOptions.map((o, i) => {
    const hasMedia = optionImages[i] || optionGeometry[i] || optionLatex[i];
    return { text: o.text, html: o.html, hasMedia, originalIndex: i };
  });
  
  // Chỉ filter những option rỗng VÀ không có media
  const filteredOptions = optionsWithMedia.filter(o => o.text || o.hasMedia);
  
  // Cập nhật options (text thuần)
  slide.options = filteredOptions.map(o => o.text).join('\n');
  
  // Lưu HTML format riêng
  const newHtml = {};
  filteredOptions.forEach((o, newIdx) => {
    if (o.html && o.html !== escapeHtml(o.text)) {
      newHtml[newIdx] = o.html;
    }
  });
  slide.optionHtml = Object.keys(newHtml).length > 0 ? newHtml : undefined;
  
  // Remap media data theo index mới
  ['optionImages', 'optionGeometry', 'optionLatex'].forEach(key => {
    const oldData = slide[key] || {};
    const newData = {};
    filteredOptions.forEach((o, newIdx) => {
      if (oldData[o.originalIndex]) {
        newData[newIdx] = oldData[o.originalIndex];
      }
    });
    slide[key] = Object.keys(newData).length > 0 ? newData : undefined;
  });
  
  // Remap answers nếu có option bị xóa
  const checkboxes = document.querySelectorAll('.option-correct:checked');
  const oldAnswerIdxs = Array.from(checkboxes).map(cb => parseInt(cb.dataset.index));
  // Map old indices to new indices
  const newAnswers = oldAnswerIdxs
    .map(oldIdx => filteredOptions.findIndex(o => o.originalIndex === oldIdx))
    .filter(idx => idx >= 0);
  slide.answer = newAnswers;
}

function updateBooleanData(slide) {
  if (syncCanvasOnlyQuestionDataFromDesign(slide)) return;
  const value = document.getElementById('booleanAnswer')?.value;
  slide.answer = value === 'true';
}

function renderCanvasOnlyMetaEditor(slide) {
  const type = String(slide?.type || '').trim().toLowerCase();
  let hint = (type === 'multiple')
    ? 'Sửa đáp án ngay trong canvas theo dạng form: mỗi phương án là 1 khung nhập. Click trực tiếp vào ô đáp án để bật/tắt đáp án đúng.'
    : (type === 'choice')
      ? 'Sửa đáp án ngay trong canvas theo dạng form: mỗi phương án là 1 khung nhập. Click trực tiếp vào ô đáp án để chọn đáp án đúng.'
      : 'Sửa đáp án ngay trong canvas theo dạng form với 2 lựa chọn Đúng/Sai. Khung "Đáp án đúng" nhập Đúng hoặc Sai.';
  if (type === 'sort') {
    hint = 'Sửa trực tiếp từng bước trong canvas theo thứ tự đúng (trên xuống dưới). Hệ thống chấm theo đúng thứ tự này.';
  } else if (type === 'sapxepcau') {
    hint = 'Sửa trực tiếp từng từ/cụm từ trong canvas theo câu đúng. Khi học sinh làm bài, hệ thống vẫn chấm như cũ.';
  } else if (type === 'ghepnoi') {
    hint = 'Sửa trực tiếp cặp trái-phải trên canvas. Học sinh ghép nối trực tiếp trên canvas, điểm số/hoạt động giữ nguyên.';
  } else if (type === 'ghephinh') {
    hint = 'Sửa trực tiếp cặp hình-phải trên canvas (cột trái là hình, cột phải là nhãn). Giữ nguyên cơ chế chấm điểm hiện có.';
  }
  return `
    <div class="form-group hint-group">
      <div class="input-hint">
        <strong>✅ Soạn trực tiếp trên canvas</strong><br>
        ${hint}
      </div>
    </div>
  `;
}

function updateFillData(slide) {
  const hasDesignBlanks = hasBlanksInQuestionDesign(slide.questionDesign);

  if (slide.type === 'fillkeotha') {
    ensureFillKeoThaState(slide);

    if (hasDesignBlanks) {
      const designAnswers = getAnswersFromQuestionDesign(slide.questionDesign)
        .map(s => String(s || '').trim())
        .filter(Boolean);
      slide.answer = designAnswers;
      slide.distractors = document.getElementById('fillKeoThaDistractors')?.value || slide.distractors || '';
      slide.options = computeFillKeoThaOptions(slide.answer, slide.distractors);
      return;
    }

    const qEl = document.getElementById('fillKeoThaQuestion');
    if (qEl) {
      // Đểc text từ contenteditable (b? HTML tags)
      slide.text = getFillEditorText('fillkeotha');
    } else {
      slide.text = String(slide.text || '');
    }

    // Keep answers as ordered array
    if (!Array.isArray(slide.answer)) {
      slide.answer = previewNormalizeFillKeoThaAnswer(slide.answer);
    }

    // Consume any pending answer insertion from selection-confirm popup
    const pending = qEl?.getAttribute('data-pending-answer');
    const pendingIdxRaw = qEl?.getAttribute('data-pending-answer-index');
    const pendingIdx = (pendingIdxRaw !== null && pendingIdxRaw !== '' && Number.isFinite(Number(pendingIdxRaw)))
      ? Number(pendingIdxRaw)
      : null;
    if (pending) {
      const list = Array.isArray(slide.answer) ? slide.answer : [];
      const idx = (pendingIdx !== null && pendingIdx >= 0) ? Math.min(pendingIdx, list.length) : list.length;
      list.splice(idx, 0, String(pending));
      slide.answer = list;
    }

    slide.distractors = document.getElementById('fillKeoThaDistractors')?.value || slide.distractors || '';
    slide.options = computeFillKeoThaOptions(slide.answer, slide.distractors);

    // If question has fewer blanks than answers, trim to match.
    const blankCount = Math.max(0, String(slide.text || '').split('_').length - 1);
    if (blankCount >= 0 && Array.isArray(slide.answer) && slide.answer.length > blankCount) {
      slide.answer = slide.answer.slice(0, blankCount);
      slide.options = computeFillKeoThaOptions(slide.answer, slide.distractors);
    }

    // Keep the in-editor blank preview in sync (without full re-render)
    const prev = document.getElementById('fillKeoThaPreview');
    if (prev) prev.innerHTML = renderFillKeoThaPreviewHtml(slide.text, slide.answer);
    return;
  }

  if (slide.type === 'fill') {
    ensureFillSelectState(slide);

    if (hasDesignBlanks) {
      const designAnswers = getAnswersFromQuestionDesign(slide.questionDesign)
        .map(s => String(s || '').trim())
        .filter(Boolean);
      slide.answer = designAnswers.join(', ');
      slide.options = undefined;
      return;
    }

    const qEl = document.getElementById('fillSelectQuestion');
    if (qEl) {
      // Đểc text từ contenteditable (b? HTML tags)
      slide.text = getFillEditorText('fill');
    } else {
      slide.text = String(slide.text || '');
    }

    const list = parseFillAnswerToList(slide.answer);

    const pending = qEl?.getAttribute('data-pending-fill-answer');
    const pendingIdxRaw = qEl?.getAttribute('data-pending-fill-answer-index');
    const pendingIdx = (pendingIdxRaw !== null && pendingIdxRaw !== '' && Number.isFinite(Number(pendingIdxRaw)))
      ? Number(pendingIdxRaw)
      : null;
    if (pending) {
      const idx = (pendingIdx !== null && pendingIdx >= 0) ? Math.min(pendingIdx, list.length) : list.length;
      list.splice(idx, 0, String(pending));
    }

    const blankCount = Math.max(0, String(slide.text || '').split('_').length - 1);
    const finalList = (blankCount >= 0) ? list.slice(0, blankCount) : list;
    slide.answer = finalList.join(', ');
    slide.options = undefined;

    const prev = document.getElementById('fillSelectPreview');
    if (prev) prev.innerHTML = renderFillSelectPreviewHtml(slide.text, finalList);
    return;
  }

  // Fallback legacy fill input (if any)
  slide.answer = document.getElementById('fillAnswer')?.value || '';
}

// ===== FILL (typing) selection handlers =====
let _fillSel = null; // { range, text } cho contenteditable
let _fillRemoveIndex = null;
let _fillLastPointer = { x: 0, y: 0 };

function hideFillPopups() {
  const add = document.getElementById('fillSelectAddPopup');
  const rem = document.getElementById('fillSelectRemovePopup');
  if (add) add.style.display = 'none';
  if (rem) rem.style.display = 'none';
}

// Lấy text thuần từ contenteditable (b? HTML tags)
function getFillEditorText(type) {
  const id = type === 'fillkeotha' ? 'fillKeoThaQuestion' : 'fillSelectQuestion';
  const el = document.getElementById(id);
  if (!el) return '';
  // Thay <br> và block elements bằng newline, rồi strip HTML
  let html = el.innerHTML || '';
  html = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(p|div)[^>]*>/gi, '\n');
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return (tmp.textContent || tmp.innerText || '').replace(/\n+/g, '\n').trim();
}

// Apply format cho fill rich editor
function applyFillFormat(type, cmd, value) {
  const id = type === 'fillkeotha' ? 'fillKeoThaQuestion' : 'fillSelectQuestion';
  const el = document.getElementById(id);
  if (!el) return;
  el.focus();
  
  if (cmd === 'fontSize') {
    document.execCommand('fontSize', false, '7');
    // Thay font size 7 bằng giá tr? thực
    el.querySelectorAll('font[size="7"]').forEach(f => {
      f.removeAttribute('size');
      f.style.fontSize = (value || 18) + 'px';
    });
  } else if (cmd === 'foreColor') {
    document.execCommand('foreColor', false, value);
  } else if (cmd === 'bgColor') {
    el.style.backgroundColor = value;
  } else {
    document.execCommand(cmd, false, null);
  }
}

// Adjust font size in fill editor when selection present
function changeFillFontSize(type, delta) {
  const id = type === 'fillkeotha' ? 'fillKeoThaQuestion' : 'fillSelectQuestion';
  const el = document.getElementById(id);
  if (!el) return;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return;
  if (!el.contains(sel.anchorNode)) return;
  let parent = sel.anchorNode.parentElement;
  while (parent && parent !== el) parent = parent.parentElement;
  const computed = window.getComputedStyle(parent || el);
  let currentSize = parseInt(computed.fontSize) || 18;
  let newSize = Math.max(10, Math.min(72, currentSize + delta * 2));
  applyFillFormat(type, 'fontSize', newSize);
}

// Keyboard shortcuts for fill editors (ctrl+[ / ctrl+])
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey && !e.altKey && !e.shiftKey)) return;
  if (e.key !== '[' && e.key !== ']') return;
  const active = document.activeElement;
  if (!active) return;
  const id = active.id;
  if (id === 'fillSelectQuestion' || id === 'fillKeoThaQuestion') {
    e.preventDefault();
    const type = id === 'fillKeoThaQuestion' ? 'fillkeotha' : 'fill';
    changeFillFontSize(type, e.key === ']' ? 1 : -1);
  }
});

// Chèn media vào fill editor (image, video, math)
// mở math editor cho fill
function openMathEditorForFill(type) {
  const id = type === 'fillkeotha' ? 'fillKeoThaQuestion' : 'fillSelectQuestion';
  const el = document.getElementById(id);
  if (!el) return;

  const latex = prompt('Nhập công thức LaTeX (VD: x^2 + y^2 = r^2):', '');
  if (!latex || !latex.trim()) return;

  // Chèn công thức như span với class math-formula
  const html = `<span class="math-formula" data-latex="${escapeHtml(latex.trim())}" contenteditable="false" style="background:#f0f9ff;padding:2px 6px;border-radius:4px;margin:0 2px;font-style:italic;">\\(${escapeHtml(latex.trim())}\\)</span>`;
  
  el.focus();
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      range.deleteContents();
      const frag = range.createContextualFragment(html);
      range.insertNode(frag);
      range.collapse(false);
    } else {
      el.insertAdjacentHTML('beforeend', html);
    }
  } else {
    el.insertAdjacentHTML('beforeend', html);
  }
  
  // Render MathJax Nếu có
  if (typeof MathJax !== 'undefined' && MathJax.typeset) {
    MathJax.typeset([el]);
  }
  
  updateSlideData();
}

// Input handler cho fill rich editor
function onFillRichEditorInput(type) {
  updateSlideData();
}

function onFillSelectionChange(evt) {
  hideFillPopups();
  if (evt && Number.isFinite(evt.clientX) && Number.isFinite(evt.clientY)) {
    _fillLastPointer = { x: evt.clientX, y: evt.clientY };
  }

  const el = document.getElementById('fillSelectQuestion');
  if (!el) return;

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  
  const range = sel.getRangeAt(0);
  if (range.collapsed) return;
  
  // Kiểm tra selection nằm trong editor
  if (!el.contains(range.commonAncestorContainer)) return;
  
  const text = sel.toString().trim();
  if (!text) return;
  if (/\r|\n/.test(text)) return;

  _fillSel = { range: range.cloneRange(), text };

  const popup = document.getElementById('fillSelectAddPopup');
  const textEl = document.getElementById('fillSelectSelectedText');
  if (!popup) return;
  if (textEl) textEl.textContent = '"' + text + '"';
  positionFillKeoThaPopupAtPointer(popup, _fillLastPointer);
}

function cancelFillAdd() {
  _fillSel = null;
  hideFillPopups();
}

function confirmFillAdd() {
  const el = document.getElementById('fillSelectQuestion');
  if (!el || !_fillSel) return;
  const { range, text } = _fillSel;

  // Đểm sẽ khuyết trước vị trí selection
  const fullText = getFillEditorText('fill');
  
  // Xóa text đã chọn và thay bằng marker _
  range.deleteContents();
  const marker = document.createTextNode(' _ ');
  range.insertNode(marker);
  
  // Tính blankIndex từ text trước marker
  const newText = getFillEditorText('fill');
  const parts = newText.split('_');
  let blankIndex = 0;
  let pos = 0;
  for (let i = 0; i < parts.length - 1; i++) {
    pos += parts[i].length + 1; // +1 for _
    // Tìm vị trí marker mới
  }
  blankIndex = (newText.slice(0, newText.indexOf(' _ ')).match(/_/g) || []).length;

  el.setAttribute('data-pending-fill-answer', text);
  el.setAttribute('data-pending-fill-answer-index', String(blankIndex));
  cancelFillAdd();
  updateSlideData();
  el.removeAttribute('data-pending-fill-answer');
  el.removeAttribute('data-pending-fill-answer-index');
}

function requestRemoveFillBlank(idx, evt) {
  _fillRemoveIndex = Number(idx);
  const rem = document.getElementById('fillSelectRemovePopup');
  const t = document.getElementById('fillSelectRemoveText');
  const slide = slides[currentSlideIndex];
  if (!rem || !slide) return;

  if (evt && Number.isFinite(evt.clientX) && Number.isFinite(evt.clientY)) {
    _fillLastPointer = { x: evt.clientX, y: evt.clientY };
  }

  const ans = parseFillAnswerToList(slide.answer);
  const label = String(ans[_fillRemoveIndex] || '').trim();
  if (t) t.textContent = label ? '"' + label + '"' : ('Khuyết ' + (_fillRemoveIndex + 1));
  hideFillPopups();
  positionFillKeoThaPopupAtPointer(rem, _fillLastPointer);
}

function cancelFillRemove() {
  _fillRemoveIndex = null;
  hideFillPopups();
}

function confirmFillRemove() {
  const idx = _fillRemoveIndex;
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'fill' || !Number.isFinite(idx) || idx < 0) {
    cancelFillRemove();
    return;
  }

  ensureFillSelectState(slide);
  const answers = parseFillAnswerToList(slide.answer);
  const restored = String(answers[idx] || '').trim();

  slide.text = replaceNthUnderscore(slide.text, idx, restored || '');
  slide.text = String(slide.text || '').replace(/\s{2,}/g, ' ').trim();

  answers.splice(idx, 1);
  slide.answer = answers.join(', ');
  slide.options = undefined;

  cancelFillRemove();
  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;
}

function updateSortData(slide) {
  if (syncCanvasOnlyQuestionDataFromDesign(slide)) return;
  // Backlog #4: keep `answer` as the source of truth for runtime (student/teacher).
  // Also clear `options` to avoid older data paths overriding preview/rendering.
  slide.answer = document.getElementById('sortItems')?.value || '';
  slide.options = undefined;
}

function updateGhepNoiData(slide) {
  if (syncCanvasOnlyQuestionDataFromDesign(slide)) return;
  const leftInputs = document.querySelectorAll('[data-pair-left]');
  const rightInputs = document.querySelectorAll('[data-pair-right]');
  
  // Lấy media hiện tại để kiểm tra pair có media không
  const ghepLeftImages = slide.ghepLeftImages || {};
  const ghepRightImages = slide.ghepRightImages || {};
  const ghepLeftGeometry = slide.ghepLeftGeometry || {};
  const ghepRightGeometry = slide.ghepRightGeometry || {};
  const ghepLeftLatex = slide.ghepLeftLatex || {};
  const ghepRightLatex = slide.ghepRightLatex || {};
  
  const rawPairs = [];
  leftInputs.forEach((left, i) => {
    const leftVal = left.value.trim().replace(/\s*\[img\]\S+/g, '').trim();
    const rightVal = (rightInputs[i]?.value.trim() || '').replace(/\s*\[img\]\S+/g, '').trim();
    // Kiểm tra pair có media không
    const hasLeftMedia = ghepLeftImages[i] || ghepLeftGeometry[i] || ghepLeftLatex[i];
    const hasRightMedia = ghepRightImages[i] || ghepRightGeometry[i] || ghepRightLatex[i];
    rawPairs.push({
      leftVal,
      rightVal,
      hasMedia: hasLeftMedia || hasRightMedia,
      originalIndex: i
    });
  });
  
  // Giữ lại pair nếu có text HOẶC có media
  const filteredPairs = rawPairs.filter(p => p.leftVal || p.rightVal || p.hasMedia);
  
  // Ensure there's always at least 1 row
  const pairs = filteredPairs.length > 0 ? filteredPairs : [{ leftVal: '', rightVal: '', hasMedia: false, originalIndex: 0 }];
  slide.answer = pairs.map(p => `${p.leftVal}_${p.rightVal}`).join('\n');
  
  // Remap media data theo index mới
  ['ghepLeftImages', 'ghepRightImages', 'ghepLeftGeometry', 'ghepRightGeometry', 'ghepLeftLatex', 'ghepRightLatex'].forEach(key => {
    const oldData = slide[key] || {};
    const newData = {};
    pairs.forEach((p, newIdx) => {
      if (oldData[p.originalIndex]) {
        newData[newIdx] = oldData[p.originalIndex];
      }
    });
    slide[key] = Object.keys(newData).length > 0 ? newData : undefined;
  });
}

function updateGhepHinhData(slide) {
  if (syncCanvasOnlyQuestionDataFromDesign(slide)) return;
  const textInputs = document.querySelectorAll('[data-image-text]');
  const urlInputs = document.querySelectorAll('[data-image-url]');
  const pairs = [];
  
  textInputs.forEach((text, i) => {
    const textVal = text.value.trim();
    const urlVal = urlInputs[i]?.value.trim() || '';
    // Preserve empty rows so newly-added blank pairs đơn't get dropped
    pairs.push((textVal || urlVal) ? `${textVal}_${urlVal}` : '_');
  });

  slide.answer = (pairs.length ? pairs : ['_']).join('\n');
}

function updateEssayData(slide) {
  slide.content = getFieldValue('essayContent');
  slide.placeholder = getFieldValue('essayPlaceholder');
  slide.maxScore = Number(document.getElementById('essayMaxScore')?.value) || Number(slide.maxScore) || 10;
  slide.minLength = Number(document.getElementById('essayMinLength')?.value) || 0;
  slide.maxLength = Number(document.getElementById('essayMaxLength')?.value) || 0;
  slide.modelAnswer = getFieldValue('essayModelAnswer');
  const posRadio = document.querySelector('input[name="essayPopupPosition"]:checked');
  if (posRadio) slide.essayPopupPosition = posRadio.value;
}

function updateUploadData(slide) {
  slide.content = getFieldValue('uploadContent');
}

function updateContentData(slide) {
  const layout = document.getElementById('infoLayout')?.value;
  slide.layout = layout || slide.layout || 'twoCol';
  ensureContentLayoutData(slide);

  const tpl = getContentLayoutTemplate(slide.layout);
  const blocks = slide.layoutData.blocks;

  (tpl.blocks || []).forEach((b) => {
    const bid = String(b.id);
    if (!blocks[bid]) blocks[bid] = {};
    if (b.kind === 'media') {
      const urlEl = document.getElementById(`layoutBlockUrl_${bid}`);
      blocks[bid].url = urlEl ? String(urlEl.value || '') : (blocks[bid].url || '');
    } else {
      const textEl = document.getElementById(`layoutBlockText_${bid}`);
      blocks[bid].html = textEl && textEl.isContentEditable ? normalizeRichHtmlFromEditor(textEl.innerHTML) : (blocks[bid].html || '');
      const urlEl = document.getElementById(`layoutBlockUrl_${bid}`);
      if (urlEl) blocks[bid].url = String(urlEl.value || '');
    }
  });

  // Backward-compatible primary fields
  slide.content = String(blocks.text1?.html || slide.content || '');
  slide.url = String(blocks.media1?.url || slide.url || '');
}

// ===== CHANGE SLIDE TYPE =====
function changeSlideType() {
  if (currentSlideIndex === -1) return;

  const newType = document.getElementById('slideType').value;
  tryChangeCurrentSlideType(newType, {
    uiRevert: (oldType) => {
      try { document.getElementById('slideType').value = String(oldType || ''); } catch {}
    }
  });
}

function tryChangeCurrentSlideType(newTypeRaw, opts) {
  if (currentSlideIndex === -1) return false;
  const newType = String(newTypeRaw || '').trim();
  if (!newType) return false;
  const uiRevert = (opts && typeof opts.uiRevert === 'function') ? opts.uiRevert : null;
  const allowGradingAnywhere = !!(opts && opts.allowGradingAnywhere);
  const slide = slides[currentSlideIndex];
  const oldType = String(slide.type || '');

  if (newType === 'peergrade' || newType === 'rubric') {
    const prev = (currentSlideIndex > 0) ? slides[currentSlideIndex - 1] : null;
    const prevType = String(prev.type || '');
    const ok = (prevType === 'upload' || prevType === 'essay') || allowGradingAnywhere;
    if (!ok) {
      showEditorPopup(
        'Không thị chọn loại slide này',
        'Slide "Chấm điểm" chỉ được đặt ngay sau slide "Nộp File" hoặc "Tự Luận".\n\nGợi ý: hãy tạo/chọn slide upload hoặc tự luận trước, rồi thêm slide chấm điểm ngay bên dưới.'
      );
      if (uiRevert) uiRevert(oldType);
      return false;
    }

    // Spec: grading slide must be a direct child of the upload/essay it grades.
    if (!allowGradingAnywhere && prev && (prevType === 'upload' || prevType === 'essay')) {
      try {
        if (!prev.id) prev.id = generateSlideId();
        slide.parentMasterId = String(prev.id);
      } catch (_) {}
      try {
        const ts = getPresenterSlideNumberByIndex(currentSlideIndex - 1) || (currentSlideIndex - 1 + 1);
        slide.peerTargetSlideNumber = Number(ts);
      } catch (_) {}
    }
  }

  slide.type = newType;
  if (!slide.id) slide.id = generateSlideId();

  // If converting to master: clear parent
  if (newType === 'master') {
    slide.parentMasterId = undefined;
    slide.gameType = slide.gameType || 'race';
    ensureMasterGamePreviewDesign(slide, true);
  }

  // If converting to mastermedia: clear parent
  if (newType === 'mastermedia') {
    slide.parentMasterId = undefined;
  }

  // If converting away from master/mastermedia: detach children
  if (newType !== 'master' && newType !== 'mastermedia') {
    if ((oldType === 'master' || oldType === 'mastermedia') && slide.id) {
      slides.forEach((s) => {
        if (s && s.parentMasterId && String(s.parentMasterId) === String(slide.id)) {
          s.parentMasterId = undefined;
        }
      });
    }
  }
  
  // Reset specific properties
  delete slide.options;
  delete slide.answer;
  delete slide.content;
  delete slide.placeholder;
  delete slide.maxStars;
  delete slide.maxScore;
  delete slide.peerTargetSlideNumber;
  delete slide.criteria;
  delete slide.url;
  delete slide.mindmap;
  // Slide infor (PowerPoint) design
  // Keep design for SlideInfor-like types.
  if (newType !== 'info' && newType !== 'masterinfor') {
    delete slide.design;
  }

  // #18: Mục dnh đáp án câu đúng/sai là "Ðúng"
  if (newType === 'boolean') {
    slide.answer = true;
  }

  // #25: Bình chọn sao
  if (newType === 'binhchonsao') {
    slide.maxStars = 5;
  }

  if (newType === 'mindmap') {
    slide.mindmap = { center: '', branches: [] };
  }

  if (newType === 'info') {
    // design will be created by SlideInfor editor when opening the slide
    slide.design = slide.design || undefined;
  }

  if (newType === 'masterinfor') {
    // Create SlideInfor design and enable master mode immediately.
    try {
      slide.design = slide.design || undefined;
      ensureSlideInforMasterConfig(slide, { createIfMissing: true, ensureFrame: true });
    } catch (_) {
      // ignore
    }
  }

  if (newType === 'peergrade') {
    slide.maxScore = 10;
    const ts = Number(slide.peerTargetSlideNumber);
    slide.peerTargetSlideNumber = Number.isFinite(ts) ? ts : undefined;
  }

  if (newType === 'rubric') {
    slide.criteria = [''];
    slide.maxScore = 10;
    const ts = Number(slide.peerTargetSlideNumber);
    slide.peerTargetSlideNumber = Number.isFinite(ts) ? ts : undefined;
  }
  
  renderEditor();
  renderPreview();
  renderSlidesList();

  isDirty = true;

  return true;
}

// ===== ADD/REMOVE OPTIONS =====
function addOption() {
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  // Sync dữ liệu trước khi thêm
  updateSlideData();
  
  // Lấy options hiện tại (không filter rứng để giữ nguyên vị trí)
  const currentOptions = slide.options ? slide.options.split('\n') : [''];
  
  // Thêm option mới
  currentOptions.push('');
  
  slide.options = currentOptions.join('\n');
  
  renderEditor();
  renderPreview();
  renderSlidesList();
  
  // Focus vào option mới
  setTimeout(() => {
    const newIdx = currentOptions.length - 1;
    const newInput = document.querySelector(`[data-option-index="${newIdx}"]`);
    if (newInput) newInput.focus();
  }, 50);

  isDirty = true;
}

function removeOption(index) {
  const slide = slides[currentSlideIndex];
  if (!slide) return;
  
  // Sync dữ liệu trước khi xóa
  updateSlideData();
  
  // Lấy options hiện tại
  const currentOptions = slide.options ? slide.options.split('\n') : [];
  
  // Xóa option tải index
  if (currentOptions.length > 1) {
    currentOptions.splice(index, 1);
    slide.options = currentOptions.join('\n');
    
    // Điều chọnh answer Nếu cần
    if (slide.type === 'choice') {
      if (slide.answer >= index) {
        slide.answer = Math.max(0, slide.answer - 1);
      }
    } else if (slide.type === 'multiple') {
      slide.answer = (slide.answer || [])
        .filter(a => a !== index)
        .map(a => a > index ? a - 1 : a);
    }
    
    // Remap optionHtml, optionImages, etc.
    ['optionHtml', 'optionImages', 'optionGeometry', 'optionLatex'].forEach(key => {
      if (slide[key]) {
        const newData = {};
        Object.keys(slide[key]).forEach(k => {
          const idx = parseInt(k);
          if (idx < index) {
            newData[idx] = slide[key][k];
          } else if (idx > index) {
            newData[idx - 1] = slide[key][k];
          }
          // idx === index: bỏ qua (đã xóa)
        });
        slide[key] = Object.keys(newData).length > 0 ? newData : undefined;
      }
    });
    
    renderEditor();
    renderPreview();
    renderSlidesList();

    isDirty = true;
  }
}

// ===== HANDLE PASTE (Auto-detect multiple lines) =====
function handlePaste(event, currentIndex) {
  event.preventDefault();
  
  const pastedText = (event.clipboardData || window.clipboardData).getData('text');
  const lines = pastedText.split('\n').map(line => line.trim()).filter(line => line);
  
  if (lines.length <= 1) {
    // Chỉ có 1 dòng, paste bình thường vào ô hiện tại
    event.target.value = pastedText.trim();
    updateSlideData();
    return;
  }
  
  // Nhiều dòng - từ đúng tạo các ô mới
  const slide = slides[currentSlideIndex];
  const currentOptions = slide.options ? slide.options.split('\n').map(o => o.trim()).filter(o => o) : [];
  
  // Thay thị ô hiện tại bằng dòng du tiên
  currentOptions[currentIndex] = lines[0];
  
  // Thêm các dòng còn lại
  for (let i = 1; i < lines.length; i++) {
    currentOptions.splice(currentIndex + i, 0, lines[i]);
  }
  
  slide.options = currentOptions.join('\n');
  
  renderEditor();
  renderPreview();
  renderSlidesList();
}

// ===== HANDLE ENTER KEY (Create new option below) =====
function handleEnterKey(event, currentIndex) {
  if (event.isComposing) return;
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    
    // Sync dữ liệu trước khi thêm option mới
    updateSlideData();
    
    const slide = slides[currentSlideIndex];
    const currentOptions = slide.options ? slide.options.split('\n') : [''];
    
    // Thêm option mới ngay sau index hiện tại
    currentOptions.splice(currentIndex + 1, 0, '');
    
    slide.options = currentOptions.join('\n');
    
    // Cũng cần shift optionHtml, optionImages, etc.
    ['optionHtml', 'optionImages', 'optionGeometry', 'optionLatex'].forEach(key => {
      if (slide[key]) {
        const newData = {};
        Object.keys(slide[key]).forEach(k => {
          const idx = parseInt(k);
          if (idx > currentIndex) {
            newData[idx + 1] = slide[key][k];
          } else {
            newData[idx] = slide[key][k];
          }
        });
        slide[key] = newData;
      }
    });
    
    renderEditor();
    renderPreview();
    renderSlidesList();
    
    // Focus vào input mới
    setTimeout(() => {
      const newInput = document.querySelector(`[data-option-index="${currentIndex + 1}"]`);
      if (newInput) newInput.focus();
    }, 50);
  }
}

// ===== DRAG & DROP =====
let draggedIndex = null;

function dragStart(event, index) {
  draggedIndex = index;
  event.dataTransfer.effectAllowed = 'move';
  event.target.style.opacity = '0.5';
}

function dragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
}

function drop(event, targetIndex) {
  event.preventDefault();
  
  if (draggedIndex === null || draggedIndex === targetIndex) {
    return;
  }
  
  const slide = slides[currentSlideIndex];
  const currentOptions = slide.options ? slide.options.split('\n') : [''];
  
  // lưu option đang kéo
  const draggedOption = currentOptions[draggedIndex];
  
  // Xóa option khỏi vị trí cu
  currentOptions.splice(draggedIndex, 1);
  
  // Thêm vào vị trí mới
  const newIndex = draggedIndex < targetIndex ? targetIndex - 1 : targetIndex;
  currentOptions.splice(newIndex, 0, draggedOption);
  
  // cốp nhất answer indices
  if (slide.type === 'choice') {
    if (slide.answer === draggedIndex) {
      slide.answer = newIndex;
    } else if (draggedIndex < slide.answer && newIndex >= slide.answer) {
      slide.answer--;
    } else if (draggedIndex > slide.answer && newIndex <= slide.answer) {
      slide.answer++;
    }
  } else if (slide.type === 'multiple') {
    slide.answer = (slide.answer || []).map(a => {
      if (a === draggedIndex) return newIndex;
      if (draggedIndex < a && newIndex >= a) return a - 1;
      if (draggedIndex > a && newIndex <= a) return a + 1;
      return a;
    });
  }
  
  slide.options = currentOptions.join('\n');
  
  draggedIndex = null;
  
  renderEditor();
  renderPreview();
  renderSlidesList();
}

// ===== GHEP NOI / GHEP HINH (Pairs) =====
let draggedPairIndex = null;
let draggedImagePairIndex = null;

function getGhepNoiPairLinesFromSlide(slide) {
  const raw = String(slide?.answer || '').split(/\r?\n/);
  const lines = raw.map((s) => String(s || ''));
  return lines.length ? lines : ['_'];
}

function getGhepHinhPairLinesFromSlide(slide) {
  const raw = String(slide?.answer || '').split(/\r?\n/);
  const lines = raw.map((s) => String(s || ''));
  return lines.length ? lines : ['_'];
}

function addPair() {
  if (currentSlideIndex === -1) return;
  updateSlideData();
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghepnoi') return;

  const lines = getGhepNoiPairLinesFromSlide(slide);
  lines.push('_');
  slide.answer = lines.join('\n');

  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;

  setTimeout(() => {
    const idx = lines.length - 1;
    const newInput = document.querySelector(`[data-pair-left="${idx}"]`);
    if (newInput) newInput.focus();
  }, 50);
}

function removePair(index) {
  if (currentSlideIndex === -1) return;
  updateSlideData();
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghepnoi') return;

  const lines = getGhepNoiPairLinesFromSlide(slide);
  if (lines.length <= 1) return;
  lines.splice(index, 1);
  slide.answer = (lines.length ? lines : ['_']).join('\n');

  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;
}

function addImagePair() {
  if (currentSlideIndex === -1) return;
  updateSlideData();
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghephinh') return;

  const lines = getGhepHinhPairLinesFromSlide(slide);
  lines.push('_');
  slide.answer = lines.join('\n');

  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;

  setTimeout(() => {
    const idx = lines.length - 1;
    const newInput = document.querySelector(`[data-image-text="${idx}"]`);
    if (newInput) newInput.focus();
  }, 50);
}

function removeImagePair(index) {
  if (currentSlideIndex === -1) return;
  updateSlideData();
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghephinh') return;

  const lines = getGhepHinhPairLinesFromSlide(slide);
  if (lines.length <= 1) return;
  lines.splice(index, 1);
  slide.answer = (lines.length ? lines : ['_']).join('\n');

  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;
}

function handleEnterKeyPair(event, currentIndex) {
  if (event.isComposing) return;
  if (event.key !== 'Enter') return;
  event.preventDefault();
  if (currentSlideIndex === -1) return;
  updateSlideData();

  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghepnoi') return;

  const lines = getGhepNoiPairLinesFromSlide(slide);
  lines.splice(currentIndex + 1, 0, '_');
  slide.answer = lines.join('\n');

  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;

  setTimeout(() => {
    const newInput = document.querySelector(`[data-pair-left="${currentIndex + 1}"]`);
    if (newInput) newInput.focus();
  }, 50);
}

function handleEnterKeyImagePair(event, currentIndex) {
  if (event.isComposing) return;
  if (event.key !== 'Enter') return;
  event.preventDefault();
  if (currentSlideIndex === -1) return;
  updateSlideData();

  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghephinh') return;

  const lines = getGhepHinhPairLinesFromSlide(slide);
  lines.splice(currentIndex + 1, 0, '_');
  slide.answer = lines.join('\n');

  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;

  setTimeout(() => {
    const newInput = document.querySelector(`[data-image-text="${currentIndex + 1}"]`);
    if (newInput) newInput.focus();
  }, 50);
}

function pairDragStart(event, index) {
  draggedPairIndex = index;
  try {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  } catch (_) {
    // ignore
  }
}

function imagePairDragStart(event, index) {
  draggedImagePairIndex = index;
  try {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  } catch (_) {
    // ignore
  }
}

function pairDragOver(event) {
  event.preventDefault();
  try {
    event.dataTransfer.dropEffect = 'move';
  } catch (_) {
    // ignore
  }
}

function pairDrop(event, targetIndex) {
  event.preventDefault();
  if (draggedPairIndex === null || draggedPairIndex === targetIndex) return;
  if (currentSlideIndex === -1) return;
  updateSlideData();

  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghepnoi') return;

  const lines = getGhepNoiPairLinesFromSlide(slide);
  const moved = lines[draggedPairIndex];
  lines.splice(draggedPairIndex, 1);
  const newIndex = draggedPairIndex < targetIndex ? targetIndex - 1 : targetIndex;
  lines.splice(newIndex, 0, moved);
  slide.answer = lines.join('\n');

  draggedPairIndex = null;
  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;
}

function imagePairDrop(event, targetIndex) {
  event.preventDefault();
  if (draggedImagePairIndex === null || draggedImagePairIndex === targetIndex) return;
  if (currentSlideIndex === -1) return;
  updateSlideData();

  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghephinh') return;

  const lines = getGhepHinhPairLinesFromSlide(slide);
  const moved = lines[draggedImagePairIndex];
  lines.splice(draggedImagePairIndex, 1);
  const newIndex = draggedImagePairIndex < targetIndex ? targetIndex - 1 : targetIndex;
  lines.splice(newIndex, 0, moved);
  slide.answer = lines.join('\n');

  draggedImagePairIndex = null;
  renderEditor();
  renderPreview();
  renderSlidesList();
  isDirty = true;
}

// ===== ADD NEW SLIDE =====
function addNewSlide() {
  const sel = currentSlideListSelection;
  if (sel && sel.kind === 'infoPage' && sel.slideIndex >= 0 && sel.pageIndex >= 0) {
    addSlideInforPageBelow(sel.slideIndex, sel.pageIndex);
    return;
  }
  const newSlide = {
    id: generateSlideId(),
    type: 'info',
    text: ''
  };

  // Ensure a valid SlideInfor design immediately.
  try { ensureSlideInforDesign(newSlide); } catch (_) {}

  // Insert right below the currently selected slide (if any)
  if (typeof currentSlideIndex === 'number' && currentSlideIndex >= 0 && currentSlideIndex < slides.length) {
    const cur = slides[currentSlideIndex];
    if (cur && cur.parentMasterId) newSlide.parentMasterId = String(cur.parentMasterId);

    let insertAt = currentSlideIndex + 1;
    // Special case: if inserting below Upload/Essay that already has grading slide(s) right after it,
    // keep that block together by inserting AFTER the grading slide(s).
    const ct = String(cur?.type || '');
    if (ct === 'upload' || ct === 'essay') {
      const curPid = String(cur?.parentMasterId || '');
      while (insertAt < slides.length) {
        const s = slides[insertAt];
        const st = String(s.type || '');
        if (st !== 'peergrade' && st !== 'rubric') break;
        const sameGroup = String(s.parentMasterId || '') === curPid;
        if (!sameGroup) break;
        insertAt += 1;
      }
    }
    slides.splice(insertAt, 0, newSlide);
    selectSlide(insertAt);
  } else {
    slides.push(newSlide);
    selectSlide(slides.length - 1);
  }

  isDirty = true;
}

// ===== ADD CHILD SLIDE (SlideInfor) =====
function addChildSlide() {
  const sel = currentSlideListSelection;
  if (!sel || sel.kind !== 'slide') return;
  if (!Number.isFinite(Number(currentSlideIndex)) || currentSlideIndex < 0 || currentSlideIndex >= slides.length) return;

  const parent = slides[currentSlideIndex];
  if (!parent || String(parent.type || '') !== 'info') return;

  const groupKey = (typeof getSlideGroupKey === 'function') ? getSlideGroupKey(parent) : '__top__';

  // Insert after the current SlideInfor run (consecutive info slides) within the same group.
  let insertAt = currentSlideIndex + 1;
  while (insertAt < slides.length) {
    const s = slides[insertAt];
    const sameGroup = (typeof getSlideGroupKey === 'function') ? (getSlideGroupKey(s) === groupKey) : true;
    if (!sameGroup) break;
    if (!s || String(s.type || '') !== 'info') break;
    insertAt += 1;
  }

  const newSlide = {
    id: generateSlideId(),
    type: 'info',
    text: ''
  };

  // Keep master-group relationship if the parent is a master child.
  if (parent.parentMasterId) newSlide.parentMasterId = String(parent.parentMasterId);

  // Ensure a valid SlideInfor design immediately.
  try { ensureSlideInforDesign(newSlide); } catch (_) {}

  slides.splice(insertAt, 0, newSlide);
  selectSlide(insertAt);
  isDirty = true;
}

function addChildSlideForIndex(index) {
  const i = Number(index);
  if (!Number.isFinite(i) || i < 0 || i >= slides.length) return;
  const slide = slides[i];
  const type = String(slide?.type || '');

  // Master: add a child slide under this master (parentMasterId)
  if (type === 'master') {
    const mid = slide?.id ? String(slide.id) : '';
    if (!mid) return;

    const kids = getChildIndicesForMasterId(mid);
    const last = kids.length ? Math.max(...kids) : i;
    const insertAt = Math.min(slides.length, last + 1);

    const newSlide = {
      id: generateSlideId(),
      type: 'info',
      text: '',
      parentMasterId: mid
    };

    // Ensure a valid SlideInfor design immediately.
    try { ensureSlideInforDesign(newSlide); } catch (_) {}

    slides.splice(insertAt, 0, newSlide);
    selectSlide(insertAt);
    isDirty = true;
    return;
  }

  // SlideInfor: add a consecutive info slide (child indent by rule)
  if (type === 'info') {
    if (currentSlideIndex !== i) selectSlide(i);
    setSlideListSelection({ kind: 'slide', slideIndex: i, pageIndex: -1 });
    addChildSlide();
  }
}

// ===== DELETE SLIDE =====
function getLessonAssetsUrlPrefix() {
  if (!lessonPath) return '';
  const lp = String(lessonPath || '').trim().replace(/^\/+/, '');
  if (!lp.startsWith('data/') || !lp.endsWith('.js')) return '';
  const dir = lp.split('/').slice(0, -1).join('/');
  const lessonId = lp.split('/').pop().replace(/\.js$/i, '');
  return `/${dir}/${lessonId}/`;
}

function extractAssetUrlsFromString(str, assetsPrefix) {
  const out = [];
  const s = String(str || '');
  if (!s) return out;
  if (!assetsPrefix) return out;
  const prefix = String(assetsPrefix);
  const prefixNoSlash = prefix.startsWith('/') ? prefix.slice(1) : prefix;

  // Fast path: direct contains
  if (s.includes(prefix)) {
    // Allow spaces/parentheses in filenames (e.g. ".../asset_..._1 (8).jpeg").
    // Stop only at hard delimiters typical for HTML/JSON boundaries.
    const re = new RegExp(prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "[^\"'<>`\\]\r\n]+", 'g');
    (s.match(re) || []).forEach((m) => out.push(m));
  }
  if (s.includes(prefixNoSlash)) {
    const re2 = new RegExp(prefixNoSlash.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "[^\"'<>`\\]\r\n]+", 'g');
    (s.match(re2) || []).forEach((m) => out.push('/' + m.replace(/^\/+/, '')));
  }
  return out;
}

function collectSlideAssetUrls(slide, assetsPrefix) {
  const urls = [];
  if (!slide || typeof slide !== 'object') return urls;

  // Common direct URL fields
  if (slide.url) urls.push(String(slide.url));

  // Layout blocks: url + rich html (may contain <img src="...">)
  if (slide.layoutData && slide.layoutData.blocks && typeof slide.layoutData.blocks === 'object') {
    Object.keys(slide.layoutData.blocks).forEach((k) => {
      const b = slide.layoutData.blocks[k];
      if (!b || typeof b !== 'object') return;
      if (b.url) urls.push(String(b.url));
      if (b.html) urls.push(...extractAssetUrlsFromString(String(b.html), assetsPrefix));
    });
  }

  // Other rich fields that might embed images
  if (slide.text) urls.push(...extractAssetUrlsFromString(String(slide.text), assetsPrefix));
  if (slide.content) urls.push(...extractAssetUrlsFromString(String(slide.content), assetsPrefix));
  if (slide.options) urls.push(...extractAssetUrlsFromString(String(slide.options), assetsPrefix));
  if (slide.answer) urls.push(...extractAssetUrlsFromString(String(slide.answer), assetsPrefix));

  // SlideInfor design JSON may contain image/video URLs.
  if (slide.design && (String(slide.type || '') === 'info' || String(slide.type || '') === 'masterinfor')) {
    try {
      urls.push(...extractAssetUrlsFromString(JSON.stringify(slide.design), assetsPrefix));
    } catch (_) {
      // ignore
    }
  }

  // Normalize + filter strictly to assets prefix
  const prefix = String(assetsPrefix || '');
  const cleaned = urls
    .map((u) => String(u || '').trim())
    .filter(Boolean)
    .map((u) => (u.startsWith('data/') ? '/' + u : u))
    .filter((u) => !!prefix && u.startsWith(prefix));

  return Array.from(new Set(cleaned));
}

function slideUsesAssetUrl(slide, url, assetsPrefix) {
  if (!slide || typeof slide !== 'object') return false;
  const u = String(url || '').trim();
  if (!u) return false;
  if (!assetsPrefix || !u.startsWith(String(assetsPrefix))) return false;

  if (String(slide.url || '').trim() === u) return true;

  if (slide.layoutData && slide.layoutData.blocks && typeof slide.layoutData.blocks === 'object') {
    for (const k of Object.keys(slide.layoutData.blocks)) {
      const b = slide.layoutData.blocks[k];
      if (!b || typeof b !== 'object') continue;
      if (String(b.url || '').trim() === u) return true;
      const html = String(b.html || '');
      if (html && extractAssetUrlsFromString(html, assetsPrefix).includes(u)) return true;
    }
  }

  const fields = [slide.text, slide.content, slide.options, slide.answer];
  for (const f of fields) {
    const s = String(f || '');
    if (s && extractAssetUrlsFromString(s, assetsPrefix).includes(u)) return true;
  }

  // SlideInfor design JSON may contain image/video URLs.
  if (slide.design && (String(slide.type || '') === 'info' || String(slide.type || '') === 'masterinfor')) {
    try {
      const s = JSON.stringify(slide.design);
      if (s && extractAssetUrlsFromString(s, assetsPrefix).includes(u)) return true;
    } catch (_) {
      // ignore
    }
  }
  return false;
}

function isAssetUrlUsedByOtherSlides(url, excludingSlideIndex) {
  const assetsPrefix = getLessonAssetsUrlPrefix();
  const u = String(url || '').trim();
  if (!u || !assetsPrefix || !u.startsWith(String(assetsPrefix))) return false;
  const ex = Number.isFinite(Number(excludingSlideIndex)) ? Number(excludingSlideIndex) : -1;
  for (let i = 0; i < slides.length; i++) {
    if (i === ex) continue;
    if (slideUsesAssetUrl(slides[i], u, assetsPrefix)) return true;
  }
  return false;
}

async function maybeDeleteOrphanLessonAssetUrl(url) {
  if (!lessonPath) return;
  const assetsPrefix = getLessonAssetsUrlPrefix();
  const u = String(url || '').trim();
  if (!u || !assetsPrefix) return;
  const normalized = u.startsWith('data/') ? '/' + u : u;
  if (!normalized.startsWith(String(assetsPrefix))) return;
  if (slides.some((s) => slideUsesAssetUrl(s, normalized, assetsPrefix))) return;
  if (DEFER_ASSET_DELETION_UNTIL_SAVE) return;
  try {
    await fetch('/api/lesson/delete-asset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: lessonPath, url: normalized })
    });
  } catch (e) {
    console.warn('delete-asset failed', normalized, e);
  }
}

// Expose for SlideInfor tools
window.maybeDeleteOrphanLessonAssetUrl = maybeDeleteOrphanLessonAssetUrl;

async function maybeDeleteOrphanLessonAssets(deletedSlide) {
  if (!lessonPath) return;
  const assetsPrefix = getLessonAssetsUrlPrefix();
  if (!assetsPrefix) return;

  const urls = collectSlideAssetUrls(deletedSlide, assetsPrefix);
  if (!urls.length) return;

  const toDelete = urls.filter((u) => {
    return !slides.some((s) => slideUsesAssetUrl(s, u, assetsPrefix));
  });

  if (!toDelete.length) return;

  if (DEFER_ASSET_DELETION_UNTIL_SAVE) return;

  await Promise.all(
    toDelete.map(async (u) => {
      try {
        await fetch('/api/lesson/delete-asset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: lessonPath, url: u })
        });
      } catch (e) {
        console.warn('delete-asset failed', u, e);
      }
    })
  );
}

function deleteSlide(index, event) {
  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  if (index < 0 || index >= slides.length) return;

  const oldCurrent = Number.isFinite(currentSlideIndex) ? Number(currentSlideIndex) : -1;
  const removing = slides[index];

  // If deleting a master-like slide, delete its children too.
  let indicesToRemove = [index];
  if (removing && isAnyMasterLikeSlide(removing)) {
    const masterId = removing.id ? String(removing.id) : '';
    if (masterId) {
      try { collapsedMasterIds.delete(masterId); } catch {}
      const kids = getChildIndicesForMasterId(masterId);
      if (kids && kids.length) indicesToRemove = indicesToRemove.concat(kids);
    }
  }

  // Unique + sort ascending
  indicesToRemove = Array.from(new Set(indicesToRemove.filter((n) => Number.isFinite(n)))).sort((a, b) => a - b);
  const removedSlides = indicesToRemove.map((i) => slides[i]).filter(Boolean);

  // Remove from end to avoid index shifts
  for (let k = indicesToRemove.length - 1; k >= 0; k--) {
    const rm = indicesToRemove[k];
    if (rm >= 0 && rm < slides.length) slides.splice(rm, 1);
  }

  // Keep selection stable
  if (slides.length === 0) {
    currentSlideIndex = -1;
  } else if (oldCurrent >= 0) {
    const isCurrentRemoved = indicesToRemove.includes(oldCurrent);
    const removedBefore = indicesToRemove.filter((i) => i < oldCurrent).length;
    if (!isCurrentRemoved) {
      currentSlideIndex = Math.max(0, Math.min(slides.length - 1, oldCurrent - removedBefore));
    } else {
      currentSlideIndex = Math.max(0, Math.min(slides.length - 1, Math.min(index, slides.length - 1)));
    }
  }

  // Delete orphaned lesson assets referenced only by the deleted slides
  // (safe: server validates path and only deletes inside the lesson's assets folder)
  try {
    removedSlides.forEach((s) => {
      try { void maybeDeleteOrphanLessonAssets(s); } catch (e) { console.warn('maybeDeleteOrphanLessonAssets failed', e); }
    });
  } catch (e) {
    console.warn('maybeDeleteOrphanLessonAssets failed', e);
  }

  if (currentSlideIndex >= slides.length) {
    currentSlideIndex = slides.length - 1;
  }

  if (currentSlideIndex === -1 && slides.length > 0) {
    currentSlideIndex = 0;
  }

  renderSlidesList();
  if (currentSlideIndex >= 0) {
    renderEditor();
    renderPreview();
    if (window.SlideActionsPopup?.syncToSelection) {
      window.SlideActionsPopup.syncToSelection(currentSlideIndex);
    }
  } else {
    document.getElementById('editorContent').innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">✅</div>
        <p>Chọn hoặc tạo slide mới để bắt đầu</p>
      </div>
    `;
    document.getElementById('previewContent').innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📷</div>
        <p>Chọn slide để xem trước</p>
      </div>
    `;

    if (window.SlideActionsPopup?.hide) window.SlideActionsPopup.hide();
  }

  isDirty = true;
}

// ===== MOVE SLIDE =====
function moveSlide(index, direction) {
  const newIndex = index + direction;
  
  if (newIndex < 0 || newIndex >= slides.length) return;

  // Only allow move within the same group (top-level or same master)
  const fromKey = getSlideGroupKey(slides[index]);
  const toKey = getSlideGroupKey(slides[newIndex]);
  if (fromKey !== toKey) return;
  
  const temp = slides[index];
  slides[index] = slides[newIndex];
  slides[newIndex] = temp;
  
  if (currentSlideIndex === index) {
    currentSlideIndex = newIndex;
  } else if (currentSlideIndex === newIndex) {
    currentSlideIndex = index;
  }
  
  renderSlidesList();

  isDirty = true;
}

// ===== RENDER PREVIEW =====
function renderPreview() {
  // If preview is re-rendered, ensure detached widgets return to preview
  closeAllPreviewWidgetFloats();
  const previewContent = document.getElementById('previewContent');
  const previewPanel = document.getElementById('previewPanel');
  
  if (currentSlideIndex === -1 || !slides[currentSlideIndex]) {
    stopVeMastermediaTimeline();
    if (previewPanel) previewPanel.classList.remove('is-slideinfor-preview');
    previewContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📷</div>
        <p>Chọn slide để xem trước</p>
      </div>
    `;
    return;
  }
  
  const slide = slides[currentSlideIndex];

  // SlideInfor preview: fit-to-panel and keep the preview content above properties.
  if (slide && (String(slide.type || '') === 'info' || String(slide.type || '') === 'masterinfor')) {
    stopVeMastermediaTimeline();
    if (previewPanel) previewPanel.classList.add('is-slideinfor-preview');
    previewContent.innerHTML = `
      <div class="preview-slide">
        <div class="preview-sli-box">
          <div id="slideInforPreviewHost" class="preview-sli-host"></div>
        </div>
      </div>
    `;
    const host = document.getElementById('slideInforPreviewHost');
    if (host && slide.design && window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
      try {
        window.SlideInfor.renderInto(host, slide.design, { showSafeGuides: false, mode: 'present' });
        if (typeof window.SlideInfor.mountAutoFit === 'function') {
          window.SlideInfor.mountAutoFit(host);
        }

        // Run animations in preview (same pipeline as presentation)
        try {
          if (window.SliAnimations && typeof window.SliAnimations.applyToHost === 'function') {
            window.SliAnimations.applyToHost(host, slide.design, { mode: 'present' });
          }
        } catch (_) {}
      } catch (e) {
        console.warn('SlideInfor preview render failed', e);
      }
    } else if (host) {
      host.innerHTML = `<div style="padding:12px; border:1px dashed #cbd5e1; border-radius:12px; color:#64748b; font-weight:700;">(Chưa có thiết kế Slide infor)</div>`;
    }
    return;
  }

  if (previewPanel) previewPanel.classList.remove('is-slideinfor-preview');
  
  const showDefaultQuestion = !(slide.type === 'fill' || slide.type === 'fillkeotha' || slide.type === 'info' || slide.type === 'masterinfor' || slide.type === 'htmlpage');
  let previewHTML = `
    <div class="preview-slide">
  `;

  if (showDefaultQuestion) {
    previewHTML += `
      <div class="preview-widget" data-title="Câu hỏi">
        <button type="button" class="preview-widget-detach-btn" title="Tách mốc này">↗</button>
        <div class="preview-question">${renderRichDisplay(slide.text) || 'Nội dung câu hỏi'}</div>
      </div>
    `;
  }
  
  // Hiện thị URL (hình ảnh, video, hoặc link)
  if (slide.url) {
    const url = slide.url.trim();

    let mediaBlock = '';
    
    // Kiểm tra xem có phải YouTube không
    const videoId = extractYouTubeId(url);
    if (videoId) {
      mediaBlock = `
        <div class="preview-media">
          <iframe
            src="https://www.youtube.com/embed/${videoId}"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
            title="YouTube"
          ></iframe>
        </div>
      `;
    }
    // Kiểm tra xem có phải hình ảnh không
    else if (/\.(jpg|jpeg|png|gif|bmp|webp|svg)$/i.test(url)) {
      mediaBlock = `
        <div class="preview-media">
          <img src="${url}" alt="Hình ảnh">
        </div>
      `;
    }
    // Kiểm tra xem có phải video trực tiếp không
    else if (/\.(mp4|webm|ogg)$/i.test(url)) {
      const videoType = (url.split('.').pop() || 'mp4').toLowerCase();
      mediaBlock = `
        <div class="preview-media">
          <video controls>
            <source src="${url}" type="video/${videoType}">
            Trình duyệt không hỗ trợ video.
          </video>
        </div>
      `;
    }
    // Link thông thường
    else {
      mediaBlock = `
        <div style="margin: 0; padding: 12px; background: #f0f9ff; border-left: 4px solid #667eea; border-radius: 4px;">
          || <a href="${url}" target="_blank" style="color: #667eea; text-decoration: none; font-weight: 600;">${url}</a>
        </div>
      `;
    }

    if (mediaBlock) {
      previewHTML += `
        <div class="preview-widget" data-title="Media / Link">
          <button type="button" class="preview-widget-detach-btn" title="Tách mốc này">↗</button>
          ${mediaBlock}
        </div>
      `;
    }
  }

  // Main body (type-specific preview)
  previewHTML += `
    <div class="preview-widget" data-title="Nội dung">
      <button type="button" class="preview-widget-detach-btn" title="Tách mốc này">↗</button>
  `;
  
  switch (slide.type) {
    case 'info':
    case 'masterinfor':
      // handled above
      break;
    case 'choice':
    case 'multiple':
      previewHTML += renderPreviewTryChoiceMultiple(slide);
      break;
      
    case 'boolean':
      previewHTML += renderPreviewTryBoolean(slide);
      break;
      
    case 'fill':
      previewHTML += renderPreviewTryFill(slide);
      break;
      
    case 'fillkeotha':
      previewHTML += renderPreviewTryFillKeoTha(slide);
      break;

    case 'sort': {
      previewHTML += renderPreviewTrySort(slide);
      break;
    }

    case 'sapxepcau': {
      previewHTML += renderPreviewTrySapXepCau(slide);
      break;
    }

    case 'ghepnoi': {
      const pairs = String(slide.answer || '')
        .split(/\r?\n/)
        .map((line) => String(line || ''))
        .map((s) => {
          const idx = s.indexOf('_');
          if (idx === -1) return { left: s.trim(), right: '' };
          return { left: s.slice(0, idx).trim(), right: s.slice(idx + 1).trim() };
        })
        .filter((p) => p.left || p.right);

      previewHTML += `
        <div style="margin-top: 12px; font-weight: 700; color:#334155;">Các cặp ghép:</div>
        ${pairs.length ? `
          <div style="margin-top: 10px; border:1px solid #e5e7eb; border-radius: 10px; overflow:hidden;">
            <div style="display:flex; background:#f8fafc; border-bottom:1px solid #e5e7eb; font-weight:700; color:#475569;">
              <div style="flex:1; padding:10px 12px;">Bên trái</div>
              <div style="width:40px; padding:10px 0; text-align:center;">↔</div>
              <div style="flex:1; padding:10px 12px;">Bên phải</div>
            </div>
            ${pairs.map(p => `
              <div style="display:flex; border-bottom:1px solid #f1f5f9;">
                <div style="flex:1; padding:10px 12px;">${escapeHtml(p.left || '')}</div>
                <div style="width:40px; padding:10px 0; text-align:center; color:#94a3b8;">↔</div>
                <div style="flex:1; padding:10px 12px;">${escapeHtml(p.right || '')}</div>
              </div>
            `).join('')}
          </div>
        ` : `<p style="color:#9ca3af; margin-top:10px;">(Chưa nhập cặp ghép)</p>`}
      `;
      break;
    }

    case 'ghephinh': {
      const pairs = String(slide.answer || '')
        .split(/\r?\n/)
        .map((line) => String(line || '').trim())
        .map((s) => {
          const idx = s.indexOf('_');
          if (idx === -1) return { text: s.trim(), image: '' };
          return { text: s.slice(0, idx).trim(), image: s.slice(idx + 1).trim() };
        })
        .filter((p) => p.text || p.image);

      previewHTML += `
        <div style="margin-top: 12px; font-weight: 700; color:#334155;">Các cặp ghép:</div>
        ${pairs.length ? `
          <div style="margin-top:10px; display:flex; flex-direction:column; gap:10px;">
            ${pairs.map(p => {
              const imgUrl = (window.MediaUtils.normalizeRuntimeUrl ? window.MediaUtils.normalizeRuntimeUrl(p.image || '') : (p.image || '')).trim();
              const isImg = /\.(jpg|jpeg|png|gif|bmp|webp|svg)(\?|#|$)/i.test(imgUrl || '');
              return `
                <div style="display:flex; gap:12px; align-items:center; border:1px solid #e5e7eb; border-radius:10px; padding:10px 12px; background:#fff;">
                  <div style="min-width:160px; font-weight:700; color:#334155;">${escapeHtml(p.text || '')}</div>
                  <div style="flex:1; color:#475569; overflow:hidden;">
                    ${imgUrl ? (isImg
                      ? `<img src="${escapeHtml(imgUrl)}" alt="" style="max-height:80px; max-width:100%; border-radius:8px; border:1px solid #e5e7eb;" />`
                      : `<a href="${escapeHtml(imgUrl)}" target="_blank" style="color:#667eea; font-weight:700; text-decoration:none;">${escapeHtml(imgUrl)}</a>`)
                    : `<span style="color:#9ca3af;">(chưa có URL hình)</span>`}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<p style="color:#9ca3af; margin-top:10px;">(Chưa nhập cặp ghép)</p>`}
      `;
      break;
    }

    case 'quantam': {
      const placeholder = (slide.placeholder || 'Ví d: Em đang quan tâm dn...');
      previewHTML += `
        <div style="margin-top: 12px; padding: 12px; background:#f3f4f6; border-radius: 10px;">
          <div style="font-weight:700; color:#334155; margin-bottom:8px;">✅ Câu hỏi quan tâm</div>
          <div style="color:#64748b; font-size: 13px; line-height:1.6; margin-bottom:10px;">
            Học sinh nhập vấn đề quan tâm, giáo viên xem tổng hợp vào wordcloud.
          </div>
          <input disabled value="" placeholder="${escapeHtml(String(placeholder))}" style="width:100%; padding:10px 12px; border:1px solid #e5e7eb; border-radius: 8px;" />
          <div style="margin-top: 10px; display:flex; flex-wrap:wrap; gap:10px; justify-content:center;">
            <span style="font-size:16px; font-weight:700; color:#0f172a;">Ví d</span>
            <span style="font-size:24px; font-weight:800; color:#0f172a;">Ví để (nhiều)</span>
            <span style="font-size:14px; font-weight:600; color:#0f172a;">Ví d</span>
          </div>
        </div>
      `;
      break;
    }

    case 'binhchonsao': {
      const maxStars = Number(slide.maxStars) || 5;
      previewHTML += `
        <div style="margin-top: 12px; padding: 12px; background:#f3f4f6; border-radius: 10px;">
          <div style="font-weight:700; color:#334155; margin-bottom:8px;">? Bình chọn bằng sao</div>
          <div style="color:#64748b; font-size: 13px; line-height:1.6; margin-bottom:10px;">
            Học sinh chọn mức sao và gửi, giáo viên xem tỉ lệ phần tram theo từng mốc.
          </div>
          <div style="display:flex; justify-content:center; gap:6px; font-size:24px;">
            ${Array.from({ length: maxStars }).map(() => '?').join('')}
          </div>
        </div>
      `;
      break;
    }

    case 'mindmap': {
      const mm = normalizeMindmapSlide(slide);
      previewHTML += `
        <div style="margin-top: 12px;">
          <div class="preview-media" style="height: 520px;">
            <iframe
              id="mindmapPreviewFrame"
              title="Mindmap Preview"
              src="/modules/mindmap/mindmap-presenter.html"
              style="width:100%; height:100%; border:0; display:block;"
            ></iframe>
          </div>
        </div>
      `;
      break;
    }
      
    case 'essay':
      previewHTML += `
        <div style="background: #f3f4f6; padding: 15px; border-radius: 8px;">
          <div>${renderRichDisplay(slide.content) || 'Hướng dẫn...'}</div>
          <textarea placeholder="${slide.placeholder || 'Nhập câu tr? lại...'}" 
            style="width: 100%; margin-top: 10px; padding: 10px; border: 1px solid #d1d5db; border-radius: 4px;" 
            rows="4" disabled></textarea>
        </div>
      `;
      break;
      
    case 'upload':
      previewHTML += `
        <div style="background: #f3f4f6; padding: 15px; border-radius: 8px;">
          <div>${renderRichDisplay(slide.content) || 'Hướng dẫn nạp file...'}</div>
          <button style="margin-top: 10px; padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 6px;" disabled>
            📁 Chọn File
          </button>
        </div>
      `;
      break;
      
    case 'content':
      ensureContentLayoutData(slide);
      {
        const tpl = getContentLayoutTemplate(slide.layout || 'twoCol');
        const blocks = slide.layoutData?.blocks || {};
        const renderMediaInline = (url) => {
          const u = String(url || '').trim();
          if (!u) return '';
          if (/youtube\.com|youtu\.be/i.test(u)) {
            const id = extractYouTubeId(u);
            if (id) {
              return `<div style="position:relative; padding-top:56.25%;"><iframe src="https://www.youtube.com/embed/${escapeHtml(id)}" style="position:absolute; inset:0; width:100%; height:100%; border:0; border-radius:10px;" allowfullscreen></iframe></div>`;
            }
          }
          if (/\.(mp4|webm|ogg|mov|avi)(\?|#|$)/i.test(u)) {
            return `<video controls style="width:100%; max-height:320px; border-radius:10px;"><source src="${escapeHtml(u)}" /></video>`;
          }
          if (/\.(pdf)(\?|#|$)/i.test(u)) {
            return `<iframe src="${escapeHtml(u)}" style="width:100%; height:320px; border:0; border-radius:10px;"></iframe>`;
          }
          if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|#|$)/i.test(u)) {
            return `<img src="${escapeHtml(u)}" alt="" style="max-width:100%; max-height:320px; object-fit:contain; border-radius:10px;" />`;
          }
          return `<a href="${escapeHtml(u)}" target="_blank" style="color:#667eea; font-weight:700; text-decoration:none;">mở media</a>`;
        };

        const gridStyle = `display:grid; gap:12px; align-items:stretch;`;
        const layoutId = String(tpl.id);
        let colsStyle = '';
        if (layoutId === 'twoCol') colsStyle = 'grid-template-columns: 1fr 1fr;';
        else if (layoutId === 'mediaLeft') colsStyle = 'grid-template-columns: 1fr 1fr;';
        else if (layoutId === 'pptText2Media') colsStyle = 'grid-template-columns: 1fr 1fr;';
        else if (layoutId === 'pptGrid2x2') colsStyle = 'grid-template-columns: 1fr 1fr;';
        else colsStyle = 'grid-template-columns: 1fr;';

        const blockHtml = (b) => {
          const data = blocks[b.id] || {};
          const frame = `border:1px solid #e5e7eb; border-radius:10px; padding:12px; background:#fff; min-width:0;`;
          if (b.kind === 'media') {
            return `<div style="${frame}">${renderMediaInline(data.url || '')}</div>`;
          }
          const html = renderRichDisplay(data.html || '');
          const media = data.url ? `<div style="margin-top:10px;">${renderMediaInline(data.url)}</div>` : '';
          return `<div style="${frame}">${html || '<div style="color:#9ca3af;">(trứng)</div>'}${media}</div>`;
        };

        previewHTML += `
          <div style="background:#f3f4f6; padding: 12px; border-radius: 10px;">
            <div style="font-size:12px; color:#64748b; font-weight:700; margin-bottom:10px;">Layout: ${escapeHtml(tpl.id)}</div>
            <div style="${gridStyle} ${colsStyle}">
              ${(tpl.blocks || []).map(blockHtml).join('')}
            </div>
          </div>
        `;
      }
      break;

    case 'master':
      previewHTML += `
        <div style="background:#fef3c7; border:1px solid #f59e0b; padding: 15px; border-radius: 8px;">
          <div style="font-weight:700; color:#92400e; margin-bottom:6px;">✅ Master câu hỏi</div>
          <div style="color:#92400e; font-size: 13px; line-height:1.6;">Slide này dùng cho giáo viên để chữy Trò Chơi. Học sinh sẽ tr? lại các slide con (được gán qua trường "thuộc Master câu hỏi").</div>
        </div>
      `;
      break;
      
    default:
      previewHTML += `<p style="color: #9ca3af;">Chưa có nội dung</p>`;
  }

  // Close body widget
  previewHTML += `</div>`;
  
  previewHTML += `</div>`;
  previewContent.innerHTML = previewHTML;

  // Mastermedia: show clickable timeline under preview video/audio
  try {
    if (slide && String(slide.type || '') === 'mastermedia') {
      if (!slide.id) slide.id = generateSlideId();
      mountVeMastermediaTimeline(slide, previewContent);
      if (!__veMastermediaTimelineTimer) {
        __veMastermediaTimelineTimer = setInterval(() => {
          try {
            const s = (Number.isFinite(Number(currentSlideIndex)) && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
            if (!s || String(s.type || '') !== 'mastermedia') {
              stopVeMastermediaTimeline();
              return;
            }
            updateVeMastermediaTimeline(s, previewContent);
          } catch (_) {}
        }, 250);
      }
      updateVeMastermediaTimeline(slide, previewContent);
    } else {
      stopVeMastermediaTimeline();
    }
  } catch (_) {
    stopVeMastermediaTimeline();
  }

  wirePreviewWidgetDetachButtons(previewContent);

  if (slide && slide.type === 'info' && slide.design && window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
    const host = document.getElementById('slideInforPreviewHost');
    if (host) {
      window.SlideInfor.renderInto(host, slide.design);
    }
  }

  if (slide && slide.type === 'mindmap') {
    const f = document.getElementById('mindmapPreviewFrame');
    if (f) {
      f.addEventListener('load', () => postMindmapPreviewToIframe(), { once: true });
      setTimeout(() => postMindmapPreviewToIframe(), 0);
    }
  }

  if (window.MathFormulaModule && typeof MathFormulaModule.renderAll === 'function') {
    try { MathFormulaModule.renderAll(previewContent); } catch (_) {}
  }
  initPreviewTry(slide);
}

function previewSplitLines(raw) {
  return String(raw || '')
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
}

function previewShuffle(arr) {
  const a = Array.isArray(arr) ? arr.slice() : [];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function previewNormalizeFillKeoThaAnswer(answer) {
  if (answer === undefined || answer === null) return [];
  if (Array.isArray(answer)) return answer.map(x => String(x));
  const s = String(answer).trim();
  if (!s) return [];
  if (s.includes('|')) return s.split('|').map(x => x.trim()).filter(Boolean);
  if (/\r?\n/.test(s)) return s.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (s.includes(',')) return s.split(',').map(x => x.trim()).filter(Boolean);
  return [s];
}

function previewParseFillAnswers(answerStr, blankCount) {
  const s = String(answerStr || '').trim();
  if (!s) return [];
  const parts = (blankCount > 1)
    ? s.split(',').map(x => x.trim())
    : [s];
  return parts.map(p => {
    return String(p || '')
      .split('|')
      .map(x => x.trim().toLowerCase())
      .filter(Boolean);
  });
}

function renderPreviewTryChoiceMultiple(slide) {
  const opts = slide.options ? slide.options.split('\n').map(s => s.trim()).filter(Boolean) : [];
  const name = 'preview_' + (slide.type || 'q');
  if (!opts.length) {
    return `<div class="empty-state" style="padding:18px 0 0 0;"><p>(Chưa nhập đáp án)</p></div>`;
  }
  const isMultiple = slide.type === 'multiple';
  return `
    <div class="preview-options" data-preview-kind="${isMultiple ? 'multiple' : 'choice'}">
      ${opts.map((opt, i) => `
        <label class="preview-option" style="display:flex; gap:10px; align-items:center; cursor:pointer;">
          <input type="${isMultiple ? 'checkbox' : 'radio'}" name="${name}" value="${i}" ${isMultiple ? '' : ''}>
          <span style="flex:1;">${escapeHtml(opt)}</span>
        </label>
      `).join('')}
    </div>
    <div class="preview-actions">
      <button class="btn-preview" type="button" id="btnPreviewCheck">Nộp thị</button>
      <button class="btn-preview btn-preview-secondary" type="button" id="btnPreviewReset">Làm lại</button>
      <div class="preview-feedback" id="previewFeedback"></div>
    </div>
  `;
}

function renderPreviewTryBoolean(slide) {
  const name = 'preview_bool';
  return `
    <div class="preview-options" data-preview-kind="boolean">
      <label class="preview-option" style="display:flex; gap:10px; align-items:center; cursor:pointer;">
        <input type="radio" name="${name}" value="true">
        <span style="flex:1;">Ðúng</span>
      </label>
      <label class="preview-option" style="display:flex; gap:10px; align-items:center; cursor:pointer;">
        <input type="radio" name="${name}" value="false">
        <span style="flex:1;">Sai</span>
      </label>
    </div>
    <div class="preview-actions">
      <button class="btn-preview" type="button" id="btnPreviewCheck">Nộp thị</button>
      <button class="btn-preview btn-preview-secondary" type="button" id="btnPreviewReset">Làm lại</button>
      <div class="preview-feedback" id="previewFeedback"></div>
    </div>
  `;
}

function renderPreviewTryFill(slide) {
  const text = String(slide.text || '').trim();
  const parts = text.split('_');
  const blankCount = Math.max(0, parts.length - 1);
  if (!blankCount) {
    return `<div style="margin-top:10px; color:#64748b; font-weight:700;">(Gợi ý: dùng du <b>_</b> để tạo ô trứng trong câu hỏi)</div>`;
  }
  const inputs = Array.from({ length: blankCount }).map((_, i) => `<input class="preview-fill-input" data-preview-blank="${i}" placeholder="...">`).join('');
  // Build sentence with inputs in between parts
  let sentenceHtml = '';
  for (let i = 0; i < parts.length; i++) {
    sentenceHtml += escapeHtml(parts[i]);
    if (i < blankCount) sentenceHtml += inputs.split('</input>')[i] ? inputs : '';
  }
  // The above is messy; render deterministically:
  sentenceHtml = '';
  for (let i = 0; i < parts.length; i++) {
    sentenceHtml += escapeHtml(parts[i]);
    if (i < blankCount) sentenceHtml += `<input class="preview-fill-input" data-preview-blank="${i}" placeholder="...">`;
  }
  return `
    <div class="preview-fill-wrap" data-preview-kind="fill" data-preview-blank-count="${blankCount}">
      <div>${sentenceHtml}</div>
      <div class="preview-actions">
        <button class="btn-preview" type="button" id="btnPreviewCheck">Nộp thị</button>
        <button class="btn-preview btn-preview-secondary" type="button" id="btnPreviewReset">Làm lại</button>
        <div class="preview-feedback" id="previewFeedback"></div>
      </div>
    </div>
  `;
}

function renderPreviewTryFillKeoTha(slide) {
  const text = String(slide.text || '').trim();
  const parts = text.split('_');
  const blankCount = Math.max(0, parts.length - 1);
  const opts = slide.options ? slide.options.split('\n').map(s => s.trim()).filter(Boolean) : [];
  let sentenceHtml = '';
  for (let i = 0; i < parts.length; i++) {
    sentenceHtml += escapeHtml(parts[i]);
    if (i < blankCount) sentenceHtml += `<span class="preview-fill-slot" data-blank-index="${i}"></span>`;
  }
  return `
    <div class="preview-fillkeotha-wrap" data-preview-kind="fillkeotha" data-preview-blank-count="${blankCount}">
      <div class="preview-fillkeotha-sentence">${sentenceHtml || '(chưa có câu hỏi)'}</div>
      <div class="preview-fill-options" id="previewFillOptions">
        ${previewShuffle(opts).map(o => `<div class="preview-fill-option">${escapeHtml(o)}</div>`).join('')}
      </div>
      <div class="preview-actions">
        <button class="btn-preview" type="button" id="btnPreviewCheck">Nộp thị</button>
        <button class="btn-preview btn-preview-secondary" type="button" id="btnPreviewReset">Làm lại</button>
        <div class="preview-feedback" id="previewFeedback"></div>
      </div>
      ${(!blankCount) ? `<div style="color:#64748b; font-weight:700; font-size:13px;">(Gợi ý: dùng du <b>_</b> trong câu để tạo ô trứng)</div>` : ''}
    </div>
  `;
}

function renderPreviewTrySort(slide) {
  const correct = previewSplitLines(slide.answer || slide.options || '');
  if (!correct.length) {
    return `<p style="color: #9ca3af; margin-top: 10px;">(Chưa nhập danh sách)</p>`;
  }
  const display = previewShuffle(correct);
  return `
    <div class="preview-sort-wrap" data-preview-kind="sort">
      <div style="font-weight:800; color:#334155;">Kéo để sắp xếp:</div>
      <ul class="preview-sort-list" id="previewSortList">
        ${display.map(it => `<li class="preview-sort-item">${escapeHtml(it)}</li>`).join('')}
      </ul>
      <div class="preview-actions">
        <button class="btn-preview" type="button" id="btnPreviewCheck">Nộp thị</button>
        <button class="btn-preview btn-preview-secondary" type="button" id="btnPreviewReset">Xáo trẩn lại</button>
        <div class="preview-feedback" id="previewFeedback"></div>
      </div>
    </div>
  `;
}

function renderPreviewTrySapXepCau(slide) {
  const sentence = String((slide.answer || slide.options || '') || '').trim();
  const parts = sentence
    ? (sentence.includes('/')
      ? sentence.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean)
      : sentence.replace(/\s+/g, ' ').split(' ').map(s => s.trim()).filter(Boolean))
    : [];
  if (!parts.length) {
    return `<p style="color: #9ca3af; margin-top: 10px;">(Chưa nhập câu)</p>`;
  }
  const display = previewShuffle(parts);
  return `
    <div class="preview-sort-wrap" data-preview-kind="sapxepcau">
      <div style="font-weight:800; color:#334155;">Kéo để sắp xếp câu:</div>
      <ul class="preview-sort-list" id="previewSortList">
        ${display.map(it => `<li class="preview-sort-item">${escapeHtml(it)}</li>`).join('')}
      </ul>
      <div class="preview-actions">
        <button class="btn-preview" type="button" id="btnPreviewCheck">Nộp thị</button>
        <button class="btn-preview btn-preview-secondary" type="button" id="btnPreviewReset">Xáo trẩn lại</button>
        <div class="preview-feedback" id="previewFeedback"></div>
      </div>
    </div>
  `;
}

function initPreviewTry(slide) {
  try {
    const root = document.querySelector('#previewContent .preview-slide');
    if (!root || !slide) return;

    const feedbackEl = root.querySelector('#previewFeedback');
    const btnCheck = root.querySelector('#btnPreviewCheck');
    const btnReset = root.querySelector('#btnPreviewReset');

    const setFeedback = (text, ok) => {
      if (!feedbackEl) return;
      feedbackEl.textContent = text || '';
      feedbackEl.classList.remove('ok', 'bad');
      if (ok === true) feedbackEl.classList.add('ok');
      if (ok === false) feedbackEl.classList.add('bad');
    };

    // Drag/drop init (Sortable)
    const kindWrap = root.querySelector('[data-preview-kind]');
    const kind = kindWrap ? kindWrap.getAttribute('data-preview-kind') : '';

    if ((kind === 'fillkeotha' || kind === 'sort' || kind === 'sapxepcau') && typeof Sortable !== 'undefined') {
      if (kind === 'fillkeotha') {
        const optionsEl = root.querySelector('#previewFillOptions');
        const slots = root.querySelectorAll('.preview-fill-slot');
        const groupName = 'preview-fillkeotha';

        const ensureSingle = (slotEl) => {
          if (!optionsEl || !slotEl) return;
          const items = Array.from(slotEl.querySelectorAll('.preview-fill-option'));
          if (items.length <= 1) return;
          const keep = items[items.length - 1];
          items.slice(0, -1).forEach(it => { if (it !== keep) optionsEl.appendChild(it); });
        };

        if (optionsEl && !optionsEl._sortableInited) {
          new Sortable(optionsEl, {
            group: { name: groupName, pull: true, put: true },
            animation: 150,
            sort: false,
            draggable: '.preview-fill-option'
          });
          optionsEl._sortableInited = true;
        }
        slots.forEach(slotEl => {
          if (slotEl._sortableInited) return;
          new Sortable(slotEl, {
            group: { name: groupName, pull: true, put: true },
            animation: 150,
            sort: false,
            draggable: '.preview-fill-option',
            onAdd: (evt) => ensureSingle(evt.to)
          });
          slotEl._sortableInited = true;
        });
      } else {
        const list = root.querySelector('#previewSortList');
        if (list && !list._sortableInited) {
          new Sortable(list, { animation: 150, touchStartThreshold: 5, forceFallback: true });
          list._sortableInited = true;
        }
      }
    }

    const resetAll = () => {
      setFeedback('', null);
      // Re-render preview to re-init shuffle and interactions
      renderPreview();
    };

    if (btnReset) btnReset.addEventListener('click', resetAll);

    if (btnCheck) {
      btnCheck.addEventListener('click', () => {
        try {
          if (kind === 'choice' || kind === 'multiple') {
            const inputs = Array.from(root.querySelectorAll('.preview-options input'));
            const selected = inputs.filter(i => i.checked).map(i => Number(i.value));

            const correct = slide.type === 'multiple'
              ? (Array.isArray(slide.answer) ? slide.answer.slice() : [])
              : [Number(slide.answer || 0)];

            const norm = (arr) => arr.map(n => Number(n)).filter(n => Number.isFinite(n)).sort((a, b) => a - b);
            const ok = JSON.stringify(norm(selected)) === JSON.stringify(norm(correct));
            setFeedback(ok ? '? Đúng rồi!' : '? Chưa đúng.', ok);
            return;
          }

          if (kind === 'boolean') {
            const val = root.querySelector('.preview-options input:checked')?.value;
            if (val !== 'true' && val !== 'false') {
              setFeedback('Chọn Ðúng hoặc Sai trước khi nạp.', false);
              return;
            }
            const correctBool = (slide.answer === true) ? true : (slide.answer === false) ? false : false;
            const ok = (val === 'true') === correctBool;
            setFeedback(ok ? '? Đúng rồi!' : '? Chưa đúng.', ok);
            return;
          }

          if (kind === 'fill') {
            const blankCount = Number(kindWrap?.getAttribute('data-preview-blank-count') || 0);
            const inputs = Array.from(root.querySelectorAll('.preview-fill-input'));
            const user = inputs.map(i => String(i.value || '').trim().toLowerCase());
            const correct = previewParseFillAnswers(slide.answer || '', blankCount);
            let ok = true;
            for (let i = 0; i < blankCount; i++) {
              const alts = correct[i] || [];
              if (!alts.length) { ok = false; break; }
              if (!alts.includes(user[i] || '')) { ok = false; break; }
            }
            const correctHint = correct.map(alts => (alts && alts.length ? alts[0] : '')).filter(Boolean).join(', ');
            setFeedback(ok ? '? Đúng rồi!' : `? Chưa đúng. đáp án: ${correctHint || '(chưa có)'}`, ok);
            return;
          }

          if (kind === 'fillkeotha') {
            const slots = Array.from(root.querySelectorAll('.preview-fill-slot'));
            const user = slots.map(s => String(s.textContent || '').trim().toLowerCase());
            const correctRaw = previewNormalizeFillKeoThaAnswer(slide.answer);
            const correct = correctRaw.map(x => String(x || '').trim());
            let ok = true;
            for (let i = 0; i < slots.length; i++) {
              const c = String(correct[i] || '').trim();
              const alts = c.split('|').map(t => t.trim().toLowerCase()).filter(Boolean);
              if (!alts.length) { ok = false; break; }
              if (!alts.includes(user[i] || '')) { ok = false; break; }
            }
            setFeedback(ok ? '? Đúng rồi!' : '? Chưa đúng.', ok);
            return;
          }

          if (kind === 'sort') {
            const correct = previewSplitLines(slide.answer || slide.options || '');
            const now = Array.from(root.querySelectorAll('#previewSortList .preview-sort-item')).map(li => li.textContent.trim());
            const ok = JSON.stringify(now) === JSON.stringify(correct);
            setFeedback(ok ? '? Ðúng thứ tự!' : '? Thử từ chưa đúng.', ok);
            return;
          }

          if (kind === 'sapxepcau') {
            const sentence = String((slide.answer || slide.options || '') || '').trim();
            const parts = sentence
              ? (sentence.includes('/')
                ? sentence.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean)
                : sentence.replace(/\s+/g, ' ').split(' ').map(s => s.trim()).filter(Boolean))
              : [];
            const now = Array.from(root.querySelectorAll('#previewSortList .preview-sort-item')).map(li => li.textContent.trim());
            const ok = JSON.stringify(now) === JSON.stringify(parts);
            setFeedback(ok ? '? Ðúng câu!' : '? Chưa đúng.', ok);
            return;
          }

          setFeedback('Chỉ để thị chưa hỗ trợ đúng này.', false);
        } catch (e) {
          console.warn('preview check error', e);
          setFeedback('Có lại khi Kiểm tra thị.', false);
        }
      });
    }
  } catch (e) {
    console.warn('initPreviewTry error', e);
  }
}

// ===== SAVE LESSON DATA =====
async function saveLessonData() {
  if (!lessonPath) {
    showSaveAsModal(false);
    return;
  }

  const ok = await saveLessonDataInternal(lessonPath, false);
  if (ok) isDirty = false;
}

// ===== SAVE AND CLOSE =====
async function saveAndClose() {
  if (!lessonPath) {
    showSaveAsModal(true);
    return;
  }

  const ok = await saveLessonDataInternal(lessonPath, false);
  if (ok) {
    isDirty = false;
    window.location.href = '/lessons.html';
  }
}

// ===== SAVE AS (EDIT MODE) =====
function saveLessonAs() {
  // Allows changing save location even when editing an existing lesson.
  showSaveAsModal(false, { mode: 'saveAs' });
}

async function saveLessonDataInternal(pathToSave, isFirstSave) {
  lessonTitle = document.getElementById('lessonTitle').value.trim();
  if (!lessonTitle) {
    alert('✅ Vui lòng nhập Tiêu đề bài giảng!');
    return false;
  }

  // Ensure latest DOM edits are captured (especially when saving without blurring URL inputs)
  try { updateSlideData(); } catch (_) { /* ignore */ }

  // Normalize legacy local asset URLs (e.g. "/Khối 1/...jpg") before sending to server.
  try { normalizeSlidesAssetUrlsBeforeSave(); } catch (_) { /* ignore */ }

  // Ensure latest SlideInfor state is captured even if it hasn't emitted a change yet
  // (e.g. mindmap drag/drop or outline typing just before clicking Save).
  try {
    const slide = (currentSlideIndex >= 0 && slides[currentSlideIndex]) ? slides[currentSlideIndex] : null;
    if (slide && slideInforEditorApi && typeof slideInforEditorApi.getDesign === 'function') {
      persistMountedEditorDesignForSlide(currentSlideIndex);
    }
  } catch (_) {
    // ignore
  }
  
  // Ensure QuestionCanvasEditor design is saved before file save
  try {
    if (window.QuestionCanvasEditor && typeof window.QuestionCanvasEditor.getDesign === 'function') {
      const qceIdx = Number(window.QuestionCanvasEditor.currentSlideIdx);
      if (qceIdx >= 0 && slides[qceIdx]) {
        const design = window.QuestionCanvasEditor.getDesign();
        if (design && design.elements && design.elements.length > 0) {
          slides[qceIdx].questionDesign = JSON.parse(JSON.stringify(design));
          delete slides[qceIdx].text;
          delete slides[qceIdx].url;
        }
      }
    }
  } catch (_) {
    // ignore
  }

  // Preflight: import remote images + prevent saving broken local URLs
  if (!isFirstSave) {
    const okPreflight = await preflightAssetsBeforeSave({ pathToSave });
    if (!okPreflight) return false;
  }

  const endpoint = isFirstSave ? '/api/lesson/save-visual-as' : '/api/lesson/save-visual';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: pathToSave,
        title: lessonTitle,
        slides: slides
      })
    });

    const data = await response.json();
    if (data.success) {
      showToast('Đã lưu thành công');
      return true;
    }
    alert('? Lỗi: ' + data.message);
    return false;
  } catch (error) {
    console.error('Lỗi lưu bài giảng:', error);
    alert('? Không thị lưu bài giảng!');
    return false;
  }
}

function openLessonHistory() {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để xem lềch sẽ');
    showSaveAsModal(false);
    return;
  }
  window.open(`/history.htmlềlessonPath=${encodeURIComponent(lessonPath)}`, '_self');
}

// ===== OPEN (GO TO LESSONS LIST) =====
function openLesson() {
  if (isDirty) {
    const ok = confirm('Bạn có thay đổi chưa lưu. mở bài khác sẽ mất thay di. Tiếp tục?');
    if (!ok) return;
  }
  window.location.href = '/lessons.html';
}

function slugifyForPath(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function makeAutoSaveVisualLessonPath(title) {
  const slug = slugifyForPath(title) || 'bai-giang';
  const d = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  return `data/_autosave/${slug}_${stamp}.js`;
}

// ===== TEACH (OPEN TEACHER SCREEN) =====
async function teachLesson() {
  const titleInput = document.getElementById('lessonTitle');
  const currentTitle = (titleInput.value || '').trim();

  // Requirement: always auto-save and do NOT prompt when teaching.
  // Ensure we always have a non-empty title so save does not block with alert.
  const ensuredTitle = currentTitle || lessonTitle || 'Bài giảng';
  if (titleInput && !currentTitle) titleInput.value = ensuredTitle;

  // First-time save (no lessonPath): auto-generate a safe path in data/ and save-as.
  if (!lessonPath) {
    pendingTeachAfterFirstSave = false;
    const autoPath = makeAutoSaveVisualLessonPath(ensuredTitle);
    const ok = await saveLessonDataInternal(autoPath, true);
    if (!ok) return;
    lessonPath = autoPath;
    try {
      history.replaceState(null, '', `/visual-editor.html?path=${encodeURIComponent(lessonPath)}`);
    } catch (_) { /* ignore */ }
    isDirty = false;
  } else if (isDirty) {
    const ok = await saveLessonDataInternal(lessonPath, false);
    if (!ok) return;
    isDirty = false;
  }

  try {
    localStorage.setItem('currentLesson', lessonPath);
    localStorage.setItem('currentLessonTitle', ensuredTitle);
  } catch (err) {
    console.error('Không thể ghi localStorage:', err);
  }

  showToast('Đang mở màn hình giảng...');
  // /teacher now redirects to lessons.html; open the live classroom explicitly.
  // Navigate in the current tab so the editor view is closed.
  window.location.href = '/teacher/live';
}

// ===== CANCEL EDITOR =====
function cancelLessonEditor() {
  if (isDirty) {
    const ok = confirm('Bạn có muốn hủy? Các thay đổi chưa lưu sẽ bị mất.');
    if (!ok) return;
  }
  window.location.href = '/lessons.html';
}

// ===== URL FILE BROWSE (copy into lesson folder) =====
function browseSlideUrlFile() {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return;
  }
  const input = document.getElementById('slideUrlFile');
  if (input) input.click();
}

let pendingImagePairBrowseIndex = null;

function browseImagePairFile(index) {
  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return;
  }
  pendingImagePairBrowseIndex = typeof index === 'number' ? index : parseInt(index, 10);
  const input = document.getElementById('imagePairFile');
  if (input) input.click();
}

// ===== Upload progress (timeline) for large media files =====
let __uploadProgressWrap = null;

function ensureUploadProgressStyles() {
  if (document.getElementById('veUploadProgressStyles')) return;
  const style = document.createElement('style');
  style.id = 'veUploadProgressStyles';
  style.textContent = `
    .ve-upload-progress{margin-top:10px; padding:10px 12px; border:1px solid #e5e7eb; border-radius:12px; background:#fff}
    .ve-upload-progress-title{font-size:12px; font-weight:800; color:#334155; margin-bottom:8px}
    .ve-upload-progress-bar{position:relative; height:10px; border-radius:999px; background:rgba(148,163,184,0.35); overflow:hidden}
    .ve-upload-progress-bar>div{position:absolute; inset:0 auto 0 0; width:0%; background:rgba(16,185,129,0.75)}
    .ve-upload-progress-meta{margin-top:6px; font-size:12px; color:#475569; font-weight:700}
  `;
  document.head.appendChild(style);
}

function getUploadProgressHost() {
  // Put progress right under the URL field when possible.
  const inline = document.getElementById('slideUrlInlinePreview');
  if (inline && inline.parentElement) return inline.parentElement;
  return document.getElementById('editorContent') || document.body;
}

function showUploadProgressUI(filename) {
  ensureUploadProgressStyles();
  const host = getUploadProgressHost();
  if (!host) return;

  if (!__uploadProgressWrap || !__uploadProgressWrap.isConnected) {
    __uploadProgressWrap = document.createElement('div');
    __uploadProgressWrap.className = 've-upload-progress';
    __uploadProgressWrap.id = 'veUploadProgress';
    __uploadProgressWrap.innerHTML = `
      <div class="ve-upload-progress-title" id="veUploadProgressTitle">Đang tải tệp lên...</div>
      <div class="ve-upload-progress-bar"><div id="veUploadProgressFill"></div></div>
      <div class="ve-upload-progress-meta" id="veUploadProgressMeta"></div>
    `;
  }

  try {
    // Insert after URL preview block if it exists.
    const inline = document.getElementById('slideUrlInlinePreview');
    if (inline && inline.parentElement) {
      inline.parentElement.insertBefore(__uploadProgressWrap, inline.nextSibling);
    } else {
      host.appendChild(__uploadProgressWrap);
    }
  } catch {
    try { document.body.appendChild(__uploadProgressWrap); } catch {}
  }

  const meta = __uploadProgressWrap.querySelector('#veUploadProgressMeta');
  if (meta) meta.textContent = filename ? `Tệp: ${String(filename)}` : '';
  __uploadProgressWrap.style.display = '';
  setUploadProgressUI(0, 0, 0);
}

function setUploadProgressUI(percent, loaded, total) {
  if (!__uploadProgressWrap) return;
  const fill = __uploadProgressWrap.querySelector('#veUploadProgressFill');
  const meta = __uploadProgressWrap.querySelector('#veUploadProgressMeta');
  const p = Number.isFinite(Number(percent)) ? Math.max(0, Math.min(100, Number(percent))) : 0;
  if (fill) fill.style.width = `${p}%`;
  if (meta) {
    const ld = Number(loaded);
    const tt = Number(total);
    const hasBytes = Number.isFinite(ld) && Number.isFinite(tt) && tt > 0;
    if (hasBytes) {
      const mb = (n) => (n / (1024 * 1024)).toFixed(1);
      meta.textContent = `${p.toFixed(0)}% • ${mb(ld)}MB / ${mb(tt)}MB`;
    } else {
      meta.textContent = `${p.toFixed(0)}%`;
    }
  }
}

function hideUploadProgressUI() {
  try { if (__uploadProgressWrap) __uploadProgressWrap.style.display = 'none'; } catch {}
}

function uploadLessonAssetWithProgress(formData) {
  return new Promise((resolve, reject) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/lesson/upload-asset', true);
      xhr.responseType = 'text';

      xhr.upload.onprogress = (ev) => {
        try {
          const total = Number(ev.total || 0);
          const loaded = Number(ev.loaded || 0);
          const percent = (Number.isFinite(total) && total > 0) ? (loaded / total * 100) : 0;
          setUploadProgressUI(percent, loaded, total);
        } catch {}
      };

      xhr.onload = () => {
        try {
          const txt = String(xhr.responseText || '');
          const data = txt ? JSON.parse(txt) : null;
          if (!data || data.success !== true) {
            return reject(new Error(data?.message || `Upload failed (HTTP ${xhr.status})`));
          }
          setUploadProgressUI(100, 1, 1);
          return resolve(data);
        } catch (e) {
          return reject(e);
        }
      };

      xhr.onerror = () => reject(new Error('Network error'));
      xhr.onabort = () => reject(new Error('Upload aborted'));
      xhr.send(formData);
    } catch (e) {
      reject(e);
    }
  });
}

async function handleSlideUrlFileSelected(event) {
  const file = eventtargetfiles[0];
  if (!file) return;

  // Reset input so selecting the same file again still triggers change
  try { event.target.value = ''; } catch (_) { /* ignore */ }

  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return;
  }

  try {
    const oldUrl = slides[currentSlideIndex]?.url || '';
    const form = new FormData();
    form.append('path', lessonPath);
    form.append('oldUrl', oldUrl);
    if (DEFER_ASSET_DELETION_UNTIL_SAVE) form.append('deferDelete', '1');
    form.append('file', file);

    showUploadProgressUI(file.name || '');
    const data = await uploadLessonAssetWithProgress(form);
    if (!data.success) {
      alert('? Lỗi: ' + data.message);
      return;
    }

    const url = data.url;
    const urlEl = document.getElementById('slideUrl');
    if (urlEl) {
      urlEl.value = url;
      urlEl.dataset.prevUrl = url;
    }

    updateSlideData();
    showToast('Đã thêm tệp vào URL');
    hideUploadProgressUI();
  } catch (err) {
    console.error(err);
    hideUploadProgressUI();
    alert('? Không thể tải tệp lên.');
  }
}

async function handleImagePairFileSelected(event) {
  const file = eventtargetfiles[0];
  if (!file) return;

  // Reset input so selecting the same file again still triggers change
  try { event.target.value = ''; } catch (_) { /* ignore */ }

  if (!lessonPath) {
    showToast('Hãy lưu bài giảng trước để thêm tệp');
    showSaveAsModal(false);
    return;
  }

  if (currentSlideIndex === -1) return;
  const slide = slides[currentSlideIndex];
  if (!slide || slide.type !== 'ghephinh') return;

  const idx = pendingImagePairBrowseIndex;
  if (idx === null || idx === undefined || Number.isNaN(idx)) return;

  const urlInput = document.querySelector(`[data-image-url="${idx}"]`);
  const oldUrl = urlInputvalue || '';

  try {
    const form = new FormData();
    form.append('path', lessonPath);
    form.append('oldUrl', oldUrl);
    if (DEFER_ASSET_DELETION_UNTIL_SAVE) form.append('deferDelete', '1');
    form.append('file', file);

    showUploadProgressUI(file.name || '');
    const data = await uploadLessonAssetWithProgress(form);
    if (!data.success) {
      alert('? Lỗi: ' + data.message);
      return;
    }

    const url = data.url;
    if (urlInput) {
      urlInput.value = url;
      urlInput.dataset.prevUrl = url;
    }

    updateSlideData();
    showToast('Đã thêm ảnh vào URL của cặp');
    hideUploadProgressUI();
  } catch (err) {
    console.error(err);
    hideUploadProgressUI();
    alert('? Không thể tải tệp lên.');
  } finally {
    pendingImagePairBrowseIndex = null;
  }
}
