// QuestionTypeModules: registry + shared helpers for rendering question types
// Purpose: allow any host (teacher/student/SlideInfor) to call into per-type renderers
// without having to duplicate large switch/if-else chains.
//
// This module is intentionally conservative:
// - It does NOT alter existing presenter/editor behavior unless those callers opt-in.
// - It provides best-effort fallbacks if host utilities are missing.
//
// 2026-01-20: Refactored để sử dụng external modules từ /modules/question-types/
// Load /modules/question-types/load-all.js TRƯỚC file này để các module riêng biệt hoạt động

(function () {
  'use strict';

  const MODULE_VERSION = '20260120_1';

  // Allow reloading/updating this module without requiring a hard refresh.
  // Some environments (iframes/srcdoc, aggressive caches) may keep an older version alive.
  // Overwrite the global with the newest definitions.
  try {
    if (window.QuestionTypeModules && typeof window.QuestionTypeModules === 'object') {
      // Intentionally overwrite below.
    }
  } catch (_) {}

  const _registry = Object.create(null);
  const _labels = Object.create(null);

  const DEFAULT_LABELS = {
    choice: 'Trắc Nghiệm (1 đáp án)',
    multiple: 'Nhiều Đáp Án',
    boolean: 'Đúng/Sai',
    fill: 'Điền Từ',
    fillkeotha: 'Điền Từ (Kéo Thả)',
    fillblank: 'Điền Khuyết',
    sort: 'Sắp Xếp Thứ Tự',
    sapxepcau: 'Sắp Xếp Câu',
    ghepnoi: 'Ghép Nối',
    ghephinh: 'Ghép Hình',
    quantam: 'Quan Tâm',
    binhchonsao: 'Bình Chọn',
    essay: 'Tự Luận',
    upload: 'Nộp File',
    peergrade: 'Chấm điểm bài làm',
    rubric: 'Phiếu chấm điểm (Tiêu chí)',
    mindmap: 'Bản Đồ Tư Duy',
    info: 'Slide infor',
    content: 'Nội Dung (Không có câu hỏi)',
    master: 'Master câu hỏi (Trò chơi)'
  };

  function _fallbackEscapeHtml(input) {
    return String(input ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _fallbackNormalizeOptions(input) {
    if (Array.isArray(input)) {
      return input
        .map((x) => String(x ?? '').trim())
        .filter(Boolean);
    }
    const s = String(input ?? '').trim();
    if (!s) return [];
    // Support common legacy: newline-separated or comma-separated.
    const lines = s
      .split(/\r?\n|\s*;\s*|\s*,\s*/g)
      .map((x) => String(x).trim())
      .filter(Boolean);
    return lines;
  }

  function _getUtils(utils) {
    const u = utils && typeof utils === 'object' ? utils : {};
    return {
      escapeHtml: u.escapeHtml || window.escapeHtml || _fallbackEscapeHtml,
      normalizeOptions: u.normalizeOptions || window.normalizeOptions || _fallbackNormalizeOptions,
      renderMediaHtmlFromUrl: u.renderMediaHtmlFromUrl || window.renderMediaHtmlFromUrl || null
    };
  }

  function register(type, mod, opts) {
    const t = String(type || '').trim();
    if (!t) throw new Error('QuestionTypeModules.register: missing type');
    if (!mod || typeof mod !== 'object') throw new Error('QuestionTypeModules.register: invalid module');
    
    // Nếu đã có module đăng ký và không force override, skip
    const skipIfExists = opts && opts.skipIfExists;
    if (_registry[t] && skipIfExists) {
      return; // Không ghi đè external module
    }
    
    _registry[t] = mod;

    const label = String(mod.label || DEFAULT_LABELS[t] || t).trim();
    if (label) _labels[t] = label;
  }

  function get(type) {
    const t = String(type || '').trim();
    return _registry[t] || null;
  }

  function list() {
    return Object.keys(_registry);
  }

  function getOptions(opts) {
    const exclude = (opts && Array.isArray(opts.exclude)) ? new Set(opts.exclude.map(String)) : null;
    return list()
      .filter((t) => !exclude || !exclude.has(String(t)))
      .map((t) => ({ value: t, label: String(_labels[t] || DEFAULT_LABELS[t] || t) }))
      .sort((a, b) => String(a.label).localeCompare(String(b.label), 'vi'));
  }

  // Render a *static* HTML preview of a question's main interactive area.
  // Intended for embedding inside SlideInfor or any host that wants a read-only preview.
  function renderStaticHtml(question, opts) {
    const q = question || {};
    const type = String(q.type || '').trim();
    const mod = get(type);
    const utils = _getUtils(opts && opts.utils);

    if (mod && typeof mod.renderStaticHtml === 'function') {
      try {
        return String(mod.renderStaticHtml(q, { ...opts, utils }) || '');
      } catch (e) {
        // fall through to generic
      }
    }

    // Generic fallback
    const options = utils.normalizeOptions(q.options);
    if (options.length) {
      return `
        <div class="options-list">
          ${options
            .map(
              (o, i) => `
            <div class="opt-item" data-idx="${i}" style="cursor:default;">
              <input type="radio" disabled style="pointer-events:none;">
              <span>${utils.escapeHtml(o)}</span>
            </div>`
            )
            .join('')}
        </div>`;
    }

    return '';
  }

  function renderStaticInto(hostEl, question, opts) {
    const host = hostEl;
    if (!host) return;
    host.innerHTML = renderStaticHtml(question, opts);
  }

  // Render an *interactive* question UI into a host element.
  // This is opt-in and does not affect existing callers unless they call it.
  // Returns a controller: { getAnswer(): any, destroy?: () => void }
  function renderInteractiveInto(hostEl, question, opts) {
    const host = hostEl;
    if (!host) return { getAnswer() { return null; } };

    const q = question || {};
    const type = String(q.type || '').trim();
    const mod = get(type);
    const utils = _getUtils(opts && opts.utils);

    if (mod && typeof mod.renderInteractiveInto === 'function') {
      try {
        const ctrl = mod.renderInteractiveInto(host, q, { ...opts, utils });
        if (ctrl && typeof ctrl.getAnswer === 'function') return ctrl;
      } catch (e) {
        // fall through
      }
    }

    // Fallback: static preview
    renderStaticInto(host, q, { ...opts, utils });
    return { getAnswer() { return null; } };
  }

  // ============ Built-in type modules (static preview) ============
  // Các module đã được tách riêng vào thư mục /modules/question-types/
  // Load thông qua /modules/question-types/load-all.js TRƯỚC file này

  // Đăng ký các module đã load từ external files
  if (window.ChoiceForm) register('choice', window.ChoiceForm);
  if (window.MultipleForm) register('multiple', window.MultipleForm);
  if (window.BooleanForm) register('boolean', window.BooleanForm);
  if (window.FillForm) register('fill', window.FillForm);
  if (window.FillKeoThaForm) register('fillkeotha', window.FillKeoThaForm);
  if (window.SortForm) register('sort', window.SortForm);
  if (window.SapXepCauForm) register('sapxepcau', window.SapXepCauForm);
  if (window.GhepNoiForm) register('ghepnoi', window.GhepNoiForm);
  if (window.GhepHinhForm) register('ghephinh', window.GhepHinhForm);
  if (window.EssayForm) register('essay', window.EssayForm);
  if (window.UploadForm) register('upload', window.UploadForm);
  if (window.PeergradeForm) register('peergrade', window.PeergradeForm);
  if (window.RubricForm) register('rubric', window.RubricForm);
  if (window.QuantamForm) register('quantam', window.QuantamForm);
  if (window.BinhChonSaoForm) register('binhchonsao', window.BinhChonSaoForm);
  if (window.InfoForm) register('info', window.InfoForm);
  if (window.MasterInforForm) register('masterinfor', window.MasterInforForm);
  if (window.ContentForm) register('content', window.ContentForm);
  if (window.MasterForm) register('master', window.MasterForm);
  if (window.MasterMediaForm) register('mastermedia', window.MasterMediaForm);
  if (window.MindmapForm) register('mindmap', window.MindmapForm);
  if (window.HtmlpageForm) register('htmlpage', window.HtmlpageForm);

  // ============ Fallback inline modules (nếu external chưa load) ============
  // Chỉ đăng ký nếu chưa có module external

  if (!get('fillkeotha')) {
    register('fillkeotha', {
      label: DEFAULT_LABELS.fillkeotha,
      renderStaticHtml(q, { utils }) {
        const text = String(q.text ?? '');
        const parts = text.split('_');
        const numBlanks = parts.length - 1;
        let out = '<p style="margin:15px 0; line-height:1.8;">';
        parts.forEach((part, i) => {
          out += utils.escapeHtml(part);
          if (i < numBlanks) {
            out += '<span class="fill-slot" data-blank-index="' + i + '" style="cursor:default;"></span>';
          }
        });
        out += '</p>';

        const opts = utils.normalizeOptions(q.options);
        out += '<div class="fill-options" style="display:flex; flex-wrap:wrap; margin-top:15px;">'
          + opts.map((opt) => '<div class="fill-option" style="cursor:default;">' + utils.escapeHtml(opt) + '</div>').join('')
          + '</div>';
        return out;
      }
    });
  }

  if (!get('fillblank')) {
    register('fillblank', {
      label: DEFAULT_LABELS.fillblank,
      renderStaticHtml(q, { utils }) {
        // Trích prompt HTML từ questionDesign
        let promptHtml = '';
        let fbMode = 'select';
        let distractors = [];
        const dEls = q.questionDesign && q.questionDesign.elements;
        if (Array.isArray(dEls)) {
          for (let i = 0; i < dEls.length; i++) {
            const el = dEls[i];
            if (el && el.style && el.style._qRole === 'prompt' && el.style._qType === 'fillblank') {
              promptHtml = String(el.html || '');
              const qData = el.style._qData || {};
              fbMode = qData.mode || 'select';
              distractors = Array.isArray(qData.distractors) ? qData.distractors : [];
              break;
            }
          }
        }
        if (!promptHtml) return '<p style="color:#94a3b8;">(Điền khuyết)</p>';

        // Parse blanks
        const tmpDiv = document.createElement('div');
        tmpDiv.innerHTML = promptHtml;
        const blankSpans = tmpDiv.querySelectorAll('span.fb-blank[data-fb-answer]');
        const blanks = [];
        blankSpans.forEach((s, idx) => {
          blanks.push({ idx: idx, answer: s.getAttribute('data-fb-answer') || '' });
        });
        if (blanks.length === 0) return '<p style="color:#94a3b8;">(Chưa có ô khuyết)</p>';

        // Thay blank spans thành slots hiển thị
        blankSpans.forEach((s, idx) => {
          const slot = document.createElement('span');
          slot.className = 'fill-slot';
          slot.setAttribute('data-blank-index', String(idx));
          slot.style.cssText = 'display:inline-block;min-width:60px;padding:2px 12px;border-bottom:2px dashed #6366f1;color:#6366f1;font-weight:700;text-align:center;cursor:default;';
          if (fbMode === 'type') {
            slot.textContent = '(' + (idx + 1) + ')____';
          } else {
            slot.textContent = '(' + (idx + 1) + ')____';
          }
          s.parentNode.replaceChild(slot, s);
        });

        let out = '<div style="margin:10px 0;line-height:2;">' + tmpDiv.innerHTML + '</div>';

        if (fbMode === 'select') {
          // Word bank
          const words = blanks.map(b => b.answer);
          distractors.forEach(d => { if (d) words.push(d); });
          const shuffled = words.slice().sort(() => Math.random() - 0.5);
          out += '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">';
          shuffled.forEach(w => {
            out += '<span style="display:inline-block;padding:6px 14px;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;border-radius:20px;font-size:13px;font-weight:600;cursor:default;">' + utils.escapeHtml(w) + '</span>';
          });
          out += '</div>';
        }

        return out;
      }
    });
  }

  if (!get('ghepnoi')) {
    register('ghepnoi', {
      label: DEFAULT_LABELS.ghepnoi,
      renderStaticHtml(q, { utils }) {
        let leftArr = Array.isArray(q.left) ? q.left.slice() : [];
        let rightArr = Array.isArray(q.right) ? q.right.slice() : [];

      if (!leftArr.length || !rightArr.length) {
        const parsed = utils.normalizeOptions(q.answer).map((p) => String(p));
        if (parsed.length) {
          const leftKeys = Array.from(new Set(parsed.map((x) => String(x).split('_')[0].trim()).filter(Boolean)));
          const rightKeys = Array.from(
            new Set(parsed.map((x) => String(x).split('_').slice(1).join('_').trim()).filter(Boolean))
          );
          if (!leftArr.length) leftArr = leftKeys;
          if (!rightArr.length) rightArr = rightKeys;
        }
      }

      const rightShuffled = rightArr.slice();
      for (let k = rightShuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = rightShuffled[k];
        rightShuffled[k] = rightShuffled[r];
        rightShuffled[r] = tmp;
      }
      if (rightShuffled.length > 1) {
        const sameOrder = rightShuffled.every((v, i) => String(v) === String(rightArr[i]));
        if (sameOrder) rightShuffled.push(rightShuffled.shift());
      }

      const leftHtml = leftArr
        .map((lbl, i) => {
          const key = String(lbl ?? '').trim();
          return '<li class="ghep-pair" data-side="left" data-key="' + utils.escapeHtml(key)
            + '" style="cursor:default;"><span class="ghep-badge">' + (i + 1)
            + '</span><span class="ghep-text">' + utils.escapeHtml(lbl) + '</span></li>';
        })
        .join('');

      const rightHtml = rightShuffled
        .map((rt, i) => {
          const key = String(rt ?? '').trim();
          const badge = String.fromCharCode(65 + (i % 26));
          return '<li class="ghep-pair" data-side="right" data-key="' + utils.escapeHtml(key)
            + '" style="cursor:default;"><span class="ghep-badge">' + utils.escapeHtml(badge)
            + '</span><span class="ghep-text">' + utils.escapeHtml(rt) + '</span></li>';
        })
        .join('');

      return '<div class="ghepnoi-wrap" style="display:flex; gap:16px; align-items:flex-start;">'
        + '<ul class="ghep-left" style="list-style:none; padding:0; width:48%;">' + leftHtml + '</ul>'
        + '<div style="width:4%;"></div>'
        + '<ul class="ghep-right" style="list-style:none; padding:0; width:48%;">' + rightHtml + '</ul>'
        + '</div>';
    }
    });
  }

  if (!get('ghephinh')) {
    register('ghephinh', {
      label: DEFAULT_LABELS.ghephinh,
      renderStaticHtml(q, { utils }) {
      const leftImages = [];
      const rightTexts = [];

      const pairs = utils.normalizeOptions(q.answer);
      pairs.forEach((pair) => {
        const p = String(pair);
        const firstUnderscore = p.indexOf('_');
        if (firstUnderscore > 0) {
          const text = p.substring(0, firstUnderscore).trim();
          const url = p.substring(firstUnderscore + 1).trim();
          if (url) leftImages.push(url);
          if (text) rightTexts.push(text);
        }
      });

      const rightShuffled = rightTexts.slice();
      for (let k = rightShuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = rightShuffled[k];
        rightShuffled[k] = rightShuffled[r];
        rightShuffled[r] = tmp;
      }
      if (rightShuffled.length > 1) {
        const sameOrder = rightShuffled.every((v, i) => String(v) === String(rightTexts[i]));
        if (sameOrder) rightShuffled.push(rightShuffled.shift());
      }

      const leftHtml = leftImages
        .map((url, i) => {
          const expectedText = String(rightTexts[i] ?? '').trim();
          return '<li class="ghep-pair ghep-image" data-side="left" data-key="' + utils.escapeHtml(expectedText)
            + '" style="cursor:default;"><span class="ghep-badge">' + (i + 1)
            + '</span><span class="ghep-text"><img src="' + utils.escapeHtml(url)
            + '" alt="Hình ' + (i + 1) + '" onerror="this.style.display=\'none\';"></span></li>';
        })
        .join('');

      const rightHtml = rightShuffled
        .map((txt, i) => {
          const key = String(txt ?? '').trim();
          const badge = String.fromCharCode(65 + (i % 26));
          return '<li class="ghep-pair" data-side="right" data-key="' + utils.escapeHtml(key)
            + '" style="cursor:default;"><span class="ghep-badge">' + utils.escapeHtml(badge)
            + '</span><span class="ghep-text">' + utils.escapeHtml(txt) + '</span></li>';
        })
        .join('');

      return '<div class="ghepnoi-wrap" style="display:flex; gap:16px; align-items:flex-start;">'
        + '<ul class="ghep-left" style="list-style:none; padding:0; width:48%;">' + leftHtml + '</ul>'
        + '<div style="width:4%;"></div>'
        + '<ul class="ghep-right" style="list-style:none; padding:0; width:48%;">' + rightHtml + '</ul>'
        + '</div>';
    }
    });
  }

  if (!get('essay')) {
    register('essay', {
      label: DEFAULT_LABELS.essay,
      renderStaticHtml(_q, { slideNumber }) {
        const idx = Number(slideNumber) || 0;
        const safeIdx = idx > 0 ? idx : 1;
        return `
          <div id="uploadSubmissions${safeIdx}" style="background:#1a1a0f; border:2px solid #f59e0b; border-radius:8px; padding:20px; margin:0; display:flex; flex-direction:column; min-height:420px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="font-size:32px;">✍️</div>
                <div>
                  <div style="font-weight:600; color:#fbbf24; font-size:16px;">Bài viết từ học sinh</div>
                  <div style="font-size:13px; color:#a8a29e; margin-top:2px;">(preview)</div>
                </div>
              </div>
            </div>
          </div>
          <div style="flex:1; min-height:0; overflow:auto;">
            <div style="text-align:center; color:#94a3b8; padding:20px;">(Danh sách bài làm sẽ hiển thị khi trình chiếu)</div>
          </div>
        </div>`;
      },
    renderInteractiveInto(host, q, opts) {
      const o = (opts && typeof opts === 'object') ? opts : {};
      const utils = _getUtils(o.utils);
      const role = String(o.role || '').toLowerCase();
      const slideNumber = Number(o.slideNumber || o.childSlideNumber || 0) || 0;
      const studentName = String(
        o.studentName
        || window.studentName
        || document.getElementById('infoName')?.textContent
        || ''
      ).trim();
      const className = String(
        o.className
        || window.className
        || document.getElementById('infoClass')?.textContent
        || ''
      ).trim();

      const qq = (q && typeof q === 'object') ? q : {};
      const instructionHtml = (qq.content != null && String(qq.content).trim())
        ? String(qq.content)
        : '';

      // Teacher/preview contexts: keep static preview.
      if (role !== 'student') {
        host.innerHTML = renderStaticHtml({ type: 'essay' }, { slideNumber });
        return { getAnswer() { return null; } };
      }

      const maxScore = Number(qq.maxScore) || 10;
      // Hàm tạo preview cho file đính kèm
      function _buildFilePreviewHtml(filePath, fileName, mimeType) {
        const ext = String(fileName || '').split('.').pop().toLowerCase();
        const isImage = /^image\//i.test(mimeType) || /^(jpg|jpeg|png|gif|webp|svg|bmp)$/.test(ext);
        const isPdf = ext === 'pdf' || mimeType === 'application/pdf';
        const isVideo = /^video\//i.test(mimeType) || /^(mp4|webm|ogg|mov)$/.test(ext);
        const isAudio = /^audio\//i.test(mimeType) || /^(mp3|wav|ogg|m4a)$/.test(ext);
        const safePath = utils.escapeHtml(filePath);
        const safeName = utils.escapeHtml(fileName);
        if (isImage) return '<img src="' + safePath + '" style="max-width:100%;max-height:180px;border-radius:8px;margin:4px 0;cursor:pointer;" onclick="window.open(this.src)">';
        if (isPdf) return '<iframe src="' + safePath + '" style="width:100%;height:180px;border:1px solid #e2e8f0;border-radius:8px;margin:4px 0;"></iframe>';
        if (isVideo) return '<video controls style="max-width:100%;max-height:180px;border-radius:8px;margin:4px 0;"><source src="' + safePath + '">Video</video>';
        if (isAudio) return '<audio controls style="width:100%;margin:4px 0;"><source src="' + safePath + '">Audio</audio>';
        return '<a href="' + safePath + '" target="_blank" style="display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:8px 12px;font-size:13px;font-weight:700;color:#1e40af;text-decoration:none;margin:4px 0;">📎 ' + safeName + '</a>';
      }

      host.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:8px; background:#fff7ed; border:1px solid #fdba74; border-radius:12px; padding:12px; box-sizing:border-box;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <div style="font-weight:900; color:#7c2d12; font-size:14px;">✍️ Tự luận <span style="font-size:11px; color:#9a3412; font-weight:700;">(${maxScore} điểm)</span></div>
          </div>

          ${instructionHtml ? `
            <div style="background:#ffffff; border:1px solid rgba(148,163,184,0.7); border-radius:10px; padding:10px;">
              <div style="font-weight:900; color:#0f172a; margin-bottom:6px; font-size:12px;">📌 Hướng dẫn</div>
              <div style="font-size:12px; color:#334155; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere; word-break:break-word;">${instructionHtml}</div>
            </div>
          ` : ''}

          <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:4px 6px;">
            <button id="qtEssayBold" type="button" title="In đậm (Ctrl+B)" style="background:none; border:1px solid transparent; border-radius:4px; padding:4px 7px; cursor:pointer; font-size:13px; font-weight:bold;">B</button>
            <button id="qtEssayItalic" type="button" title="In nghiêng (Ctrl+I)" style="background:none; border:1px solid transparent; border-radius:4px; padding:4px 7px; cursor:pointer; font-size:13px; font-style:italic;">I</button>
            <button id="qtEssayUnderline" type="button" title="Gạch chân (Ctrl+U)" style="background:none; border:1px solid transparent; border-radius:4px; padding:4px 7px; cursor:pointer; font-size:13px; text-decoration:underline;">U</button>
            <span style="width:1px; height:18px; background:#cbd5e1; margin:0 2px;"></span>
            <button id="qtEssayInsertImg" type="button" title="Chèn ảnh" style="background:none; border:1px solid transparent; border-radius:4px; padding:4px 7px; cursor:pointer; font-size:13px;">🖼️</button>
            <button id="qtEssayAttachFile" type="button" title="Đính kèm tệp" style="background:none; border:1px solid transparent; border-radius:4px; padding:4px 7px; cursor:pointer; font-size:13px;">📎</button>
            <input id="qtEssayFileInput" type="file" accept="image/*" style="display:none;">
            <input id="qtEssayAttachInput" type="file" style="display:none;">
          </div>
          <div id="qtEssayEditor" contenteditable="true"
            style="min-height:180px; max-height:45vh; padding:12px; border-radius:10px; border:1px solid rgba(148,163,184,0.9); background:#ffffff; text-align:left; outline:none; line-height:1.65; font-weight:500; overflow:auto; box-sizing:border-box; font-size:14px;"></div>
          <div id="qtEssayAttachments" style="display:none; flex-direction:column; gap:6px;"></div>
          <div style="display:flex; justify-content:space-between; gap:10px; align-items:center; flex-wrap:wrap;">
            <div id="qtEssayStatus" style="font-size:12px; color:#475569; font-weight:800;"></div>
            <button id="qtEssaySubmitBtn" type="button" style="background:#ea580c; color:#fff; border:0; border-radius:10px; padding:10px 14px; font-weight:900; cursor:pointer;">Nộp bài</button>
          </div>
        </div>
      `;

      const editor = host.querySelector('#qtEssayEditor');
      const statusEl = host.querySelector('#qtEssayStatus');
      const btn = host.querySelector('#qtEssaySubmitBtn');
      const attachmentsEl = host.querySelector('#qtEssayAttachments');

      // Toolbar: định dạng
      const boldBtn = host.querySelector('#qtEssayBold');
      const italicBtn = host.querySelector('#qtEssayItalic');
      const underlineBtn = host.querySelector('#qtEssayUnderline');
      if (boldBtn) boldBtn.addEventListener('click', () => { document.execCommand('bold', false, null); editor?.focus(); });
      if (italicBtn) italicBtn.addEventListener('click', () => { document.execCommand('italic', false, null); editor?.focus(); });
      if (underlineBtn) underlineBtn.addEventListener('click', () => { document.execCommand('underline', false, null); editor?.focus(); });

      // Chèn ảnh
      const imgBtn = host.querySelector('#qtEssayInsertImg');
      const imgInput = host.querySelector('#qtEssayFileInput');
      if (imgBtn && imgInput) {
        imgBtn.addEventListener('click', () => imgInput.click());
        imgInput.addEventListener('change', async () => {
          const file = imgInput.files[0];
          if (!file) return;
          imgBtn.disabled = true;
          const fd = new FormData();
          fd.append('file', file);
          fd.append('slideNumber', slideNumber);
          fd.append('studentName', studentName || '');
          try {
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            if (d && d.filePath && editor) {
              editor.focus();
              document.execCommand('insertHTML', false, '<img src="' + utils.escapeHtml(d.filePath) + '" style="max-width:100%;border-radius:8px;margin:4px 0;">');
            }
          } catch(e) { console.error(e); }
          imgBtn.disabled = false;
          imgInput.value = '';
        });
      }
      // Đính kèm file
      const attachBtn = host.querySelector('#qtEssayAttachFile');
      const attachInput = host.querySelector('#qtEssayAttachInput');
      if (attachBtn && attachInput) {
        attachBtn.addEventListener('click', () => attachInput.click());
        attachInput.addEventListener('change', async () => {
          const file = attachInput.files[0];
          if (!file) return;
          attachBtn.disabled = true;
          const fd = new FormData();
          fd.append('file', file);
          fd.append('slideNumber', slideNumber);
          fd.append('studentName', studentName || '');
          try {
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            if (d && d.filePath) {
              const previewHtml = _buildFilePreviewHtml(d.filePath, d.originalName || file.name, d.mimeType || file.type);
              if (attachmentsEl) {
                attachmentsEl.style.display = 'flex';
                const wrap = document.createElement('div');
                wrap.style.cssText = 'position:relative; border:1px solid #e2e8f0; border-radius:8px; padding:8px; background:#f8fafc;';
                wrap.innerHTML = previewHtml;
                // Nút xóa preview
                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.textContent = '✕';
                removeBtn.style.cssText = 'position:absolute; top:4px; right:4px; background:#ef4444; color:#fff; border:0; border-radius:50%; width:20px; height:20px; font-size:11px; cursor:pointer; line-height:1;';
                removeBtn.addEventListener('click', () => { wrap.remove(); if (!attachmentsEl.children.length) attachmentsEl.style.display = 'none'; });
                wrap.appendChild(removeBtn);
                attachmentsEl.appendChild(wrap);
              }
              // Chèn link vào editor cho submit
              if (editor) {
                editor.focus();
                if (file.type.startsWith('image/')) {
                  document.execCommand('insertHTML', false, '<img src="' + utils.escapeHtml(d.filePath) + '" style="max-width:100%;border-radius:8px;margin:4px 0;">');
                } else {
                  document.execCommand('insertHTML', false, '<a href="' + utils.escapeHtml(d.filePath) + '" target="_blank">📎 ' + utils.escapeHtml(d.originalName || file.name) + '</a> ');
                }
              }
            }
          } catch(e) { console.error(e); }
          attachBtn.disabled = false;
          attachInput.value = '';
        });
      }

      function setStatus(html) {
        if (!statusEl) return;
        statusEl.innerHTML = html || '';
      }

      async function submit() {
        const html = editor ? String(editor.innerHTML || '').trim() : '';
        const text = editor ? String(editor.textContent || '').trim() : '';
        if (!text && !/<\s*img\b/i.test(html) && !/<\s*a\b/i.test(html)) {
          setStatus('<span style="color:#dc2626;">❌ Vui lòng viết bài trước khi nộp</span>');
          return;
        }
        if (!studentName || !className || !slideNumber) {
          setStatus('<span style="color:#dc2626;">❌ Thiếu thông tin học sinh/lớp</span>');
          return;
        }

        if (btn) {
          btn.disabled = true;
          btn.textContent = '⏳ Đang nộp...';
        }
        setStatus('<span style="color:#f59e0b;">⏳ Đang gửi bài...</span>');

        try {
          const res = await fetch('/api/submit-essay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentName, className, slideNumber, essayText: html })
          });
          const data = await res.json().catch(() => null);
          if (!data || !data.success) {
            throw new Error((data && data.message) ? data.message : ('Nộp bài thất bại (' + res.status + ')'));
          }

          setStatus('<span style="color:#10b981; font-weight:900;">✅ Đã nộp</span>');
          if (btn) {
            btn.textContent = '✓ Đã nộp';
            btn.style.background = '#10b981';
            btn.disabled = true;
          }
          if (editor) {
            editor.setAttribute('contenteditable', 'false');
            editor.style.opacity = '0.7';
          }

          try {
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({
                type: 'sliMasterChild:markAnswered',
                parentSlideNumber: Number(o.parentSlideNumber || 0),
                childSlideNumber: Number(o.childSlideNumber || slideNumber || 0)
              }, window.location.origin);
            }
          } catch (_) {}
        } catch (e) {
          setStatus('<span style="color:#dc2626;">❌ ' + utils.escapeHtml(String(e && e.message ? e.message : 'Lỗi nộp bài')) + '</span>');
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Nộp bài';
          }
        }
      }

      if (btn) btn.addEventListener('click', submit);

      return {
        getAnswer() {
          const text = editor ? String(editor.textContent || '').trim() : '';
          return text || null;
        }
      };
    }
  });
  }

  if (!get('upload')) {
  register('upload', {
    label: DEFAULT_LABELS.upload,
    renderStaticHtml(q, { slideNumber }) {
      const idx = Number(slideNumber) || 0;
      const safeIdx = idx > 0 ? idx : 1;
      
      // Detect if has media for 2-column layout
      const promptUrl = (q && q.url !== undefined && q.url !== null) ? String(q.url).trim() : '';
      let mediaHtml = '';
      if (promptUrl) {
        const isArray = Array.isArray(q.url);
        if (isArray) {
          const mediaList = q.url.filter(Boolean);
          mediaHtml = mediaList.map(u => `<img src="${u}" style="max-width:100%; max-height:100%; object-fit:contain; display:block; margin:0 auto; border-radius:8px;" loading="lazy" />`).join('');
        } else {
          const url = String(promptUrl).toLowerCase();
          if (/\.(mp4|webm|ogg|mov|avi)$/i.test(url)) {
            mediaHtml = `<video controls style="max-width:100%; max-height:100%; border-radius:8px;"><source src="${promptUrl}">Video</video>`;
          } else if (/\.(pdf)$/i.test(url)) {
            mediaHtml = `<iframe src="${promptUrl}" style="width:100%; height:100%; border:none; border-radius:8px;"></iframe>`;
          } else {
            mediaHtml = `<img src="${promptUrl}" style="max-width:100%; max-height:100%; object-fit:contain; border-radius:8px;" alt="Media" />`;
          }
        }
      }
      const hasMedia = !!(mediaHtml && String(mediaHtml).trim());
      const instructionHtml = (q && q.content != null && String(q.content).trim())
        ? String(q.content)
        : '<div style="color:#64748b; font-weight:700;">(Không có chỉ dẫn)</div>';

      if (hasMedia) {
        // 2-column: media left, submissions right
        return `
          <div id="uploadSubmissions${safeIdx}" style="display:flex; gap:12px; height:100%; min-height:500px; max-height:80vh; box-sizing:border-box;">
            <div style="background:white; border:1px solid #e2e8f0; border-radius:10px; padding:12px; flex:6 6 0; display:flex; flex-direction:column; min-height:0; box-sizing:border-box;">
              <div style="font-weight:900; color:#0f172a; font-size:14px; margin-bottom:8px;">🖼️ Media</div>
              <div style="flex:1 1 auto; min-height:0; overflow:auto; display:flex; align-items:center; justify-content:center;">
                <div style="width:100%; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:10px;">
                  ${mediaHtml}
                </div>
              </div>
            </div>

            <div style="flex:4 4 0; display:flex; flex-direction:column; gap:12px; min-height:0; box-sizing:border-box;">
              <div style="background:white; border:1px solid #e2e8f0; border-radius:10px; padding:12px; max-height:30%; overflow:auto; box-sizing:border-box;">
                <div style="font-weight:900; color:#0f172a; margin-bottom:8px;">📌 Chỉ dẫn</div>
                <div style="font-size:13px; color:#334155; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere;">${instructionHtml}</div>
              </div>

              <div style="background:#0f172a; border:2px dashed #3b82f6; border-radius:10px; padding:16px; flex:1 1 auto; min-height:0; display:flex; flex-direction:column; box-sizing:border-box;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid rgba(148,163,184,0.3);">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <div style="font-size:28px;">📤</div>
                    <div>
                      <div style="font-weight:700; color:#60a5fa; font-size:15px;">Bài nộp từ học sinh</div>
                      <div style="font-size:11px; color:#94a3b8; margin-top:2px;">(Cập nhật realtime)</div>
                    </div>
                  </div>
                  <button type="button" onclick="this.closest('[id^=uploadSubmissions]').classList.toggle('collapsed')" style="background:#1e293b; border:1px solid #475569; color:#94a3b8; border-radius:6px; padding:5px 10px; font-size:11px; font-weight:700; cursor:pointer;">Thu nhỏ</button>
                </div>
                <div style="flex:1 1 auto; min-height:0; overflow:auto; background:rgba(15,23,42,0.5); border:1px solid rgba(148,163,184,0.2); border-radius:8px; padding:12px;">
                  <div style="text-align:center; color:#64748b; padding:30px 20px; font-size:13px; font-weight:600;">(Chưa có bài nộp)</div>
                </div>
              </div>
            </div>
          </div>
          <style>
            [id^=uploadSubmissions].collapsed > div:last-child { display:none !important; }
            [id^=uploadSubmissions] img, [id^=uploadSubmissions] video, [id^=uploadSubmissions] iframe {
              max-width: 100% !important;
              max-height: 100% !important;
              object-fit: contain;
            }
          </style>`;
      } else {
        // No media: single column submission list
        return `
          <div id="uploadSubmissions${safeIdx}" style="background:#0f172a; border:2px dashed #3b82f6; border-radius:12px; padding:16px; margin:0; display:flex; flex-direction:column; min-height:460px; max-height:80vh;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid rgba(148,163,184,0.3);">
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="font-size:32px;">📤</div>
                <div>
                  <div style="font-weight:700; color:#60a5fa; font-size:16px;">Bài nộp từ học sinh</div>
                  <div style="font-size:12px; color:#94a3b8; margin-top:2px;">(Danh sách bài làm sẽ xuất hiện khi học sinh nộp)</div>
                </div>
              </div>
              <button type="button" onclick="this.closest('[id^=uploadSubmissions]').classList.toggle('collapsed')" style="background:#1e293b; border:1px solid #475569; color:#94a3b8; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer;">Thu nhỏ / Phóng to</button>
            </div>
            <div style="flex:1 1 auto; min-height:0; overflow:auto; background:rgba(15,23,42,0.5); border:1px solid rgba(148,163,184,0.2); border-radius:8px; padding:12px;">
              <div style="text-align:center; color:#64748b; padding:40px 20px; font-size:14px; font-weight:600;">(Chưa có bài nộp)</div>
            </div>
          </div>
          <style>
            [id^=uploadSubmissions].collapsed { min-height:80px !important; max-height:80px !important; }
            [id^=uploadSubmissions].collapsed > div:last-child { display:none !important; }
          </style>`;
      }
    }
    ,
    renderInteractiveInto(host, _q, opts) {

      const o = (opts && typeof opts === 'object') ? opts : {};
      const utils = _getUtils(o.utils);
      const role = String(o.role || '').toLowerCase();
      const slideNumber = Number(o.slideNumber || o.childSlideNumber || 0) || 0;
      // Fallback: if caller didn't pass studentName/className, try global scope or DOM
      let studentName = String(o.studentName || '').trim();
      let className = String(o.className || '').trim();
      if (!studentName && typeof window !== 'undefined' && window.studentName) {
        studentName = String(window.studentName || '').trim();
      }
      if (!className && typeof document !== 'undefined') {
        const classEl = document.getElementById('infoClass');
        if (classEl) className = String(classEl.textContent || '').trim();
      }
      const q = _q || {};

      // Teacher/preview contexts: keep static preview.
      if (role !== 'student') {
        const idx = Number(slideNumber) || 0;
        const safeIdx = idx > 0 ? idx : 1;
        
        // Detect if has media for 2-column layout
        const promptUrl = (q.url !== undefined && q.url !== null) ? String(q.url).trim() : '';
        let mediaHtml = '';
        if (promptUrl) {
          const isArray = Array.isArray(q.url);
          if (isArray) {
            const mediaList = q.url.filter(Boolean);
            mediaHtml = mediaList.map(u => `<img src="${u}" style="max-width:100%; max-height:100%; object-fit:contain; display:block; margin:0 auto; border-radius:8px;" loading="lazy" />`).join('');
          } else {
            const url = String(promptUrl).toLowerCase();
            if (/\.(mp4|webm|ogg|mov|avi)$/i.test(url)) {
              mediaHtml = `<video controls style="max-width:100%; max-height:100%; border-radius:8px;"><source src="${promptUrl}">Video</video>`;
            } else if (/\.(pdf)$/i.test(url)) {
              mediaHtml = `<iframe src="${promptUrl}" style="width:100%; height:100%; border:none; border-radius:8px;"></iframe>`;
            } else {
              mediaHtml = `<img src="${promptUrl}" style="max-width:100%; max-height:100%; object-fit:contain; border-radius:8px;" alt="Media" />`;
            }
          }
        }
        const hasMedia = !!(mediaHtml && String(mediaHtml).trim());
        const instructionHtml = (q.content != null && String(q.content).trim())
          ? String(q.content)
          : '<div style="color:#64748b; font-weight:700;">(Không có chỉ dẫn)</div>';

        if (hasMedia) {
          // 2-column: media left, submissions right
          host.innerHTML = `
            <div id="uploadSubmissions${safeIdx}" style="display:flex; gap:12px; height:100%; min-height:500px; max-height:80vh; box-sizing:border-box;">
              <div style="background:white; border:1px solid #e2e8f0; border-radius:10px; padding:12px; flex:6 6 0; display:flex; flex-direction:column; min-height:0; box-sizing:border-box;">
                <div style="font-weight:900; color:#0f172a; font-size:14px; margin-bottom:8px;">🖼️ Media</div>
                <div style="flex:1 1 auto; min-height:0; overflow:auto; display:flex; align-items:center; justify-content:center;">
                  <div style="width:100%; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:10px;">
                    ${mediaHtml}
                  </div>
                </div>
              </div>

              <div style="flex:4 4 0; display:flex; flex-direction:column; gap:12px; min-height:0; box-sizing:border-box;">
                <div style="background:white; border:1px solid #e2e8f0; border-radius:10px; padding:12px; max-height:30%; overflow:auto; box-sizing:border-box;">
                  <div style="font-weight:900; color:#0f172a; margin-bottom:8px;">📌 Chỉ dẫn</div>
                  <div style="font-size:13px; color:#334155; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere;">${instructionHtml}</div>
                </div>

                <div style="background:#0f172a; border:2px dashed #3b82f6; border-radius:10px; padding:16px; flex:1 1 auto; min-height:0; display:flex; flex-direction:column; box-sizing:border-box;">
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid rgba(148,163,184,0.3);">
                    <div style="display:flex; align-items:center; gap:10px;">
                      <div style="font-size:28px;">📤</div>
                      <div>
                        <div style="font-weight:700; color:#60a5fa; font-size:15px;">Bài nộp từ học sinh</div>
                        <div style="font-size:11px; color:#94a3b8; margin-top:2px;">(Cập nhật realtime)</div>
                      </div>
                    </div>
                    <button type="button" onclick="this.closest('[id^=uploadSubmissions]').classList.toggle('collapsed')" style="background:#1e293b; border:1px solid #475569; color:#94a3b8; border-radius:6px; padding:5px 10px; font-size:11px; font-weight:700; cursor:pointer;">Thu nhỏ</button>
                  </div>
                  <div style="flex:1 1 auto; min-height:0; overflow:auto; background:rgba(15,23,42,0.5); border:1px solid rgba(148,163,184,0.2); border-radius:8px; padding:12px;">
                    <div style="text-align:center; color:#64748b; padding:30px 20px; font-size:13px; font-weight:600;">(Chưa có bài nộp — danh sách sẽ cập nhật realtime khi học sinh nộp bài)</div>
                  </div>
                </div>
              </div>
            </div>
            <style>
              [id^=uploadSubmissions].collapsed > div:last-child { display:none !important; }
              [id^=uploadSubmissions] img, [id^=uploadSubmissions] video, [id^=uploadSubmissions] iframe {
                max-width: 100% !important;
                max-height: 100% !important;
                object-fit: contain;
              }
            </style>`;
        } else {
          // No media: single column submission list
          host.innerHTML = `
            <div id="uploadSubmissions${safeIdx}" style="background:#0f172a; border:2px dashed #3b82f6; border-radius:12px; padding:16px; margin:0; display:flex; flex-direction:column; min-height:460px; max-height:80vh;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid rgba(148,163,184,0.3);">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="font-size:32px;">📤</div>
                  <div>
                    <div style="font-weight:700; color:#60a5fa; font-size:16px;">Bài nộp từ học sinh</div>
                    <div style="font-size:12px; color:#94a3b8; margin-top:2px;">(Danh sách bài làm sẽ xuất hiện khi học sinh nộp)</div>
                  </div>
                </div>
                <button type="button" onclick="this.closest('[id^=uploadSubmissions]').classList.toggle('collapsed')" style="background:#1e293b; border:1px solid #475569; color:#94a3b8; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer;">Thu nhỏ / Phóng to</button>
              </div>
              <div style="flex:1 1 auto; min-height:0; overflow:auto; background:rgba(15,23,42,0.5); border:1px solid rgba(148,163,184,0.2); border-radius:8px; padding:12px;">
                <div style="text-align:center; color:#64748b; padding:40px 20px; font-size:14px; font-weight:600;">(Chưa có bài nộp — danh sách sẽ cập nhật realtime khi học sinh nộp bài)</div>
              </div>
            </div>
            <style>
              [id^=uploadSubmissions].collapsed { min-height:80px !important; max-height:80px !important; }
              [id^=uploadSubmissions].collapsed > div:last-child { display:none !important; }
            </style>`;
        }
        return { getAnswer() { return null; } };
      }

      // Detect media (image, video, pdf, office, youtube...)
      const promptUrl = (q.url !== undefined && q.url !== null) ? String(q.url).trim() : '';
      let promptMediaHtml = '';
      if (promptUrl) {
        const fileUrl = (window.convertLocalPath ? window.convertLocalPath(promptUrl) : promptUrl);
        const url = String(fileUrl || '').toLowerCase();
        const isPublicUrl = window.MediaUtils?.isPublicHttpUrl
          ? window.MediaUtils.isPublicHttpUrl(fileUrl)
          : (/^https?:\/\//i.test(fileUrl) && !/localhost|127\.0\.0\.1/i.test(fileUrl));

        if (/\.(mp4|webm|ogg|mov|avi)$/i.test(url)) {
          promptMediaHtml = `<video controls style="max-width:100%; max-height:400px; border-radius:8px;"><source src="${fileUrl}">Trình duyệt không hỗ trợ video.</video>`;
        } else {
          const ytId = window.MediaUtils?.extractYouTubeId
            ? window.MediaUtils.extractYouTubeId(fileUrl)
            : (fileUrl.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/)?.[1] || '');
          if (ytId) {
            promptMediaHtml = `<iframe width="100%" height="315" src="https://www.youtube.com/embed/${ytId}" frameborder="0" allowfullscreen style="border-radius:8px;"></iframe>`;
          } else if (/\.(pdf)$/i.test(url)) {
            promptMediaHtml = `<iframe src="${fileUrl}" style="width:100%; height:500px; border:none; border-radius:8px;"></iframe>`;
          } else if (/\.(docx?|xlsx?|pptx?|doc|xls|ppt)$/i.test(url)) {
            if (isPublicUrl) {
              const viewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
              promptMediaHtml = `<iframe src="${viewerUrl}" style="width:100%; height:600px; border:none; border-radius:8px;"></iframe>`;
            } else {
              promptMediaHtml = `<div style="color:#64748b; font-weight:700;">(File Office: chưa xem trực tiếp — tải về để xem)</div>`;
            }
          } else {
            promptMediaHtml = `<img src="${fileUrl}" style="max-width:100%; max-height:420px; border-radius:8px; object-fit:contain;" alt="Đề bài" onerror="this.style.display='none';">`;
          }
        }
      }
      const hasPromptMedia = !!(
        (promptMediaHtml && String(promptMediaHtml).trim())
        || ((q.content !== undefined && q.content !== null) && /<\s*(img|video|iframe|audio)\b/i.test(String(q.content)))
      );

      if (hasPromptMedia) {
        // Luôn hiện 2 cột khi có media (dù có nhiều ảnh hay 1 ảnh/media)
        let mediaHtml = '';
        if (Array.isArray(q.url)) {
          const mediaList = q.url.filter(Boolean).map(u => (window.convertLocalPath ? window.convertLocalPath(u) : u));
          mediaHtml = mediaList.map(u => `<img src="${u}" style="max-width:100%; max-height:340px; object-fit:contain; display:block; margin:0 auto; border-radius:8px;" loading="lazy" />`).join('');
        } else {
          mediaHtml = promptMediaHtml;
        }
        const instructionHtml = (q.content != null && String(q.content).trim())
          ? String(q.content)
          : '<div style="color:#64748b; font-weight:700;">(Không có chỉ dẫn)</div>';

        host.innerHTML = `
          <div class="qa-media-op is-two-col" data-slide="${slideNumber}" style="display:flex; flex:1 1 0; min-height:0; gap:10px; align-items:stretch; width:100%; box-sizing:border-box;">
            <div class="qa-left" style="background:white; border:2px solid #e2e8f0; border-radius:10px; padding:10px; min-width:0; flex:6 6 0; display:flex; flex-direction:column; box-sizing:border-box;">
              <div style="font-weight:900; color:#0f172a; font-size:14px; margin-bottom:6px;">🖼️ Media</div>
              <div style="flex:1 1 0; min-height:0; overflow:auto; display:flex; align-items:center; justify-content:center;">
                <div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:8px;">
                  ${mediaHtml}
                </div>
              </div>
            </div>

            <div class="qa-right" style="min-width:0; flex:4 4 0; display:flex; flex-direction:column; gap:10px; box-sizing:border-box;">
              <div style="background:white; border:2px solid #e2e8f0; border-radius:10px; padding:10px; flex:0 0 auto; max-height:22%; overflow:auto; box-sizing:border-box;">
                <div style="font-weight:900; color:#0f172a; margin-bottom:6px; font-size:13px;">📌 Chễ dẫn</div>
                <div style="font-size:12px; color:#334155; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere;">${instructionHtml}</div>
              </div>

              <div style="background:white; border:2px solid #cbd5e1; border-radius:10px; padding:10px; flex:1 1 0; min-height:0; display:flex; flex-direction:column; overflow:hidden; box-sizing:border-box;">
                <div style="font-weight:900; color:#0f172a; margin-bottom:8px; font-size:13px;">📤 Nộp file</div>
                <div style="display:flex; flex-direction:column; gap:8px; flex:1 1 0; min-height:0; overflow:auto;">
                  <div style="text-align:left; font-weight:800; color:#334155;">Chọn file</div>
                  <input id="qtUploadFile" type="file" style="width:100%;" />
                  <div id="qtUploadPreview" style="display:none; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:8px; padding:10px; margin-top:6px;">
                    <div style="display:flex; align-items:center; gap:10px;">
                      <div id="qtUploadPreviewThumb" style="width:60px; height:60px; background:#e2e8f0; border-radius:6px; overflow:hidden; flex-shrink:0; display:flex; align-items:center; justify-content:center; font-size:28px; color:#64748b;"></div>
                      <div style="flex:1; min-width:0;">
                        <div id="qtUploadPreviewName" style="font-weight:700; font-size:13px; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></div>
                        <div id="qtUploadPreviewSize" style="font-size:12px; color:#64748b; margin-top:2px;"></div>
                      </div>
                      <button id="qtUploadPreviewClear" type="button" style="background:#ef4444; color:#fff; border:0; border-radius:6px; padding:6px 10px; font-weight:700; cursor:pointer; font-size:12px;">Xóa</button>
                    </div>
                  </div>
                  <div style="text-align:left; font-weight:700; color:#334155; margin-top:2px; font-size:12px;">Hoặc dán link</div>
                  <input id="qtUploadLink" type="text" placeholder="https://..." style="width:100%; padding:8px 10px; border-radius:8px; border:1px solid rgba(148,163,184,0.9); font-weight:600; font-size:12px; box-sizing:border-box;" />
                  <div id="qtUploadStatus" style="font-size:11px; color:#475569; font-weight:700;"></div>
                  <div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
                    <button id="qtUploadSubmitBtn" type="button" style="background:#2563eb; color:#fff; border:0; border-radius:8px; padding:8px 12px; font-weight:900; cursor:pointer; font-size:12px;">Nộp bài</button>
                  </div>
                  <div id="qtUploadAfter" style="margin-top:4px; font-size:11px;"></div>
                </div>
              </div>
            </div>
          </div>
          <style>
            #uploadQuestionHost${slideNumber} {
              display: flex !important;
              flex-direction: column !important;
              flex: 1 1 0 !important;
              min-height: 0 !important;
              width: 100% !important;
              box-sizing: border-box !important;
            }
            .qa-media-op .qa-left img,
            .qa-media-op .qa-left video,
            .qa-media-op .qa-left iframe {
              max-width: 100% !important;
              max-height: 100% !important;
              object-fit: contain;
              display: block;
              margin: 0 auto;
            }
          </style>
        `;

        try {
          if (window.layoutUploadUI) window.layoutUploadUI(slideNumber);
        } catch (_) {}
      } else {
        const instructionHtml = (q.content != null && String(q.content).trim())
          ? String(q.content)
          : '';
        host.innerHTML = `
          <div style="display:flex; flex-direction:column; gap:10px; background:#eff6ff; border:2px solid #93c5fd; border-radius:12px; padding:12px; flex:1 1 0; min-height:0; box-sizing:border-box;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
              <div style="font-weight:900; color:#0f172a; font-size:14px;">📤 Nộp bài (File/Link)</div>
              <div style="font-size:12px; color:#334155; font-weight:800;">Không có media • bố cục 1 cột</div>
            </div>

            ${instructionHtml ? `
              <div style="background:#ffffff; border:1px solid rgba(148,163,184,0.7); border-radius:10px; padding:10px;">
                <div style="font-weight:900; color:#0f172a; margin-bottom:6px; font-size:12px;">📌 Chỉ dẫn</div>
                <div style="font-size:12px; color:#334155; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere; word-break:break-word;">${instructionHtml}</div>
              </div>
            ` : ''}

            <div style="background:#ffffff; border:1px solid rgba(148,163,184,0.9); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:8px; flex:1 1 0; min-height:0; overflow:auto; box-sizing:border-box;">
              <div style="text-align:left; font-weight:900; color:#0f172a;">Chọn file</div>
              <input id="qtUploadFile" type="file" style="width:100%;" />
              <div id="qtUploadPreview" style="display:none; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:8px; padding:10px;">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div id="qtUploadPreviewThumb" style="width:60px; height:60px; background:#e2e8f0; border-radius:6px; overflow:hidden; flex-shrink:0; display:flex; align-items:center; justify-content:center; font-size:28px; color:#64748b;"></div>
                  <div style="flex:1; min-width:0;">
                    <div id="qtUploadPreviewName" style="font-weight:800; font-size:13px; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></div>
                    <div id="qtUploadPreviewSize" style="font-size:12px; color:#64748b; margin-top:2px;"></div>
                  </div>
                  <button id="qtUploadPreviewClear" type="button" style="background:#ef4444; color:#fff; border:0; border-radius:6px; padding:6px 10px; font-weight:800; cursor:pointer; font-size:12px;">Xóa</button>
                </div>
              </div>

              <div style="text-align:left; font-weight:900; color:#0f172a; margin-top:2px;">Hoặc dán link</div>
              <input id="qtUploadLink" type="text" placeholder="https://..." style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid rgba(148,163,184,0.9); font-weight:800; box-sizing:border-box;" />
              <div id="qtUploadStatus" style="font-size:12px; color:#475569; font-weight:800;"></div>
              <div style="display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
                <button id="qtUploadSubmitBtn" type="button" style="background:#2563eb; color:#fff; border:0; border-radius:10px; padding:10px 14px; font-weight:900; cursor:pointer;">Nộp bài</button>
              </div>
              <div id="qtUploadAfter" style="margin-top:4px; font-size:12px;"></div>
            </div>
          </div>
        `;
      }

      const fileEl = host.querySelector('#qtUploadFile');
      const linkEl = host.querySelector('#qtUploadLink');
      const statusEl = host.querySelector('#qtUploadStatus');
      const btn = host.querySelector('#qtUploadSubmitBtn');
      const afterEl = host.querySelector('#qtUploadAfter');
      const previewBox = host.querySelector('#qtUploadPreview');
      const previewThumb = host.querySelector('#qtUploadPreviewThumb');
      const previewName = host.querySelector('#qtUploadPreviewName');
      const previewSize = host.querySelector('#qtUploadPreviewSize');
      const previewClear = host.querySelector('#qtUploadPreviewClear');

      function showPreview(file) {
        if (!file || !previewBox) return;
        previewBox.style.display = 'block';
        if (previewName) previewName.textContent = file.name || 'file';
        if (previewSize) {
          const kb = ((Number(file.size) || 0) / 1024).toFixed(1);
          previewSize.textContent = kb + ' KB';
        }
        if (previewThumb) {
          const isImage = /\.(jpg|jpeg|png|gif|bmp|webp|svg)$/i.test(String(file.name));
          if (isImage && file.size < 2 * 1024 * 1024) {
            const reader = new FileReader();
            reader.onload = (ev) => {
              previewThumb.innerHTML = `<img src="${ev.target.result}" style="width:100%; height:100%; object-fit:cover;" />`;
            };
            reader.readAsDataURL(file);
          } else {
            const ext = String(file.name || '').split('.').pop().toUpperCase();
            previewThumb.textContent = ext || '📄';
          }
        }
      }
      function hidePreview() {
        if (!previewBox) return;
        previewBox.style.display = 'none';
        if (previewThumb) previewThumb.innerHTML = '';
        if (previewName) previewName.textContent = '';
        if (previewSize) previewSize.textContent = '';
      }

      if (fileEl) {
        fileEl.addEventListener('change', () => {
          const f = (fileEl.files && fileEl.files[0]) ? fileEl.files[0] : null;
          if (f) showPreview(f);
          else hidePreview();
        });
      }
      if (previewClear) {
        previewClear.addEventListener('click', () => {
          if (fileEl) fileEl.value = '';
          hidePreview();
        });
      }

      function setStatus(html) {
        if (!statusEl) return;
        statusEl.innerHTML = html || '';
      }

      async function submit() {
        const link = linkEl ? String(linkEl.value || '').trim() : '';
        const file = (fileEl && fileEl.files && fileEl.files[0]) ? fileEl.files[0] : null;

        if (!link && !file) {
          setStatus('<span style="color:#dc2626;">❌ Vui lòng chọn file hoặc dán link</span>');
          return;
        }
        if (link && !/^https?:\/\//i.test(link)) {
          setStatus('<span style="color:#dc2626;">❌ Link phải bắt đầu bằng http:// hoặc https://</span>');
          return;
        }
        if (!studentName || !className || !slideNumber) {
          setStatus('<span style="color:#dc2626;">❌ Thiếu thông tin học sinh/lớp</span>');
          return;
        }
        if (file && (Number(file.size) || 0) > 10 * 1024 * 1024) {
          setStatus('<span style="color:#dc2626;">❌ File quá lớn! Giới hạn 10MB</span>');
          return;
        }

        const formData = new FormData();
        if (file) formData.append('file', file);
        if (link) formData.append('link', link);
        formData.append('studentName', studentName);
        formData.append('className', className);
        formData.append('slideNumber', String(slideNumber));

        if (btn) {
          btn.disabled = true;
          btn.textContent = '⏳ Đang nộp...';
        }
        setStatus('<span style="color:#3b82f6;">⏳ Đang tải lên...</span>');
        if (afterEl) afterEl.innerHTML = '';

        try {
          const res = await fetch('/api/upload', {
            method: 'POST',
            body: formData
          });

          let data = null;
          try {
            data = await res.json();
          } catch (_) {
            // If server returned non-JSON, surface it as error.
            const t = await res.text().catch(() => '');
            throw new Error(t || `HTTP ${res.status}`);
          }

          if (!res.ok || !data || data.success === false) {
            throw new Error((data && data.message) ? data.message : `HTTP ${res.status}`);
          }

          setStatus('<span style="color:#16a34a;">✅ ' + utils.escapeHtml(String(data.message || 'Nộp bài thành công')) + '</span>');
          if (fileEl) fileEl.disabled = true;
          if (linkEl) linkEl.disabled = true;
          if (btn) {
            btn.disabled = true;
            btn.textContent = 'Đã nộp';
          }

          const filePath = (data.filePath != null ? String(data.filePath) : '') || (data.link != null ? String(data.link) : '');
          const displayName = (data.displayName != null ? String(data.displayName) : '')
            || (data.filename != null ? String(data.filename) : '')
            || (file ? String(file.name || 'file') : (link ? 'Link bài làm' : 'Bài làm'));

          if (afterEl && filePath) {
            const safeUrl = String(filePath).replace(/"/g, '&quot;');
            afterEl.innerHTML = `
              <a href="${safeUrl}" target="_blank" rel="noopener noreferrer"
                style="display:inline-block; background:#0ea5e9; color:white; padding:8px 14px; border-radius:8px; text-decoration:none; font-weight:900; font-size:13px;">
                👁️ Xem lại bài
              </a>
              <div style="margin-top:6px; font-size:12px; color:#475569; font-weight:700;">${utils.escapeHtml(displayName)}</div>
            `;
          }

          try {
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({
                type: 'sliMasterChild:markAnswered',
                parentSlideNumber: Number(o.parentSlideNumber || 0),
                childSlideNumber: Number(o.childSlideNumber || slideNumber || 0)
              }, window.location.origin);
            }
          } catch (_) {}
        } catch (e) {
          setStatus('<span style="color:#dc2626;">❌ ' + utils.escapeHtml(String(e && e.message ? e.message : 'Lỗi upload')) + '</span>');
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Nộp bài';
          }
        }
      }

      if (btn) btn.addEventListener('click', submit);

      return {
        getAnswer() {
          const link = linkEl ? String(linkEl.value || '').trim() : '';
          const file = (fileEl && fileEl.files && fileEl.files[0]) ? fileEl.files[0] : null;
          if (link) return link;
          if (file) return file.name || 'file';
          return null;
        }
      };
    }
  });
  }

  // Đăng ký peergrade và rubric nếu chưa có
  if (!get('peergrade')) {
    register('peergrade', {
      label: DEFAULT_LABELS.peergrade,
      renderStaticHtml(_q, { slideNumber }) {
        const idx = Number(slideNumber) || 0;
        const safeIdx = idx > 0 ? idx : 1;
        return `<div id="peergradeHost${safeIdx}"></div>`;
      }
    });
  }

  if (!get('rubric')) {
    register('rubric', {
      label: DEFAULT_LABELS.rubric,
      renderStaticHtml(_q, { slideNumber }) {
        const idx = Number(slideNumber) || 0;
        const safeIdx = idx > 0 ? idx : 1;
        return `<div id="rubricHost${safeIdx}"></div>`;
      }
    });
  }

  // Module version và export
  window.QuestionTypeModules = {
    version: MODULE_VERSION,
    register,
    get,
    list,
    getOptions,
    renderStaticHtml,
    renderStaticInto,
    renderInteractiveInto,
    __build: '2026-01-20'
  };

  try {
    if (!window.__QuestionTypeModulesLogged) {
      window.__QuestionTypeModulesLogged = true;
      console.log('[QuestionTypeModules] loaded', MODULE_VERSION);
    }
  } catch (_) {}
})();
