/* AI Slide Generator (basic)
 * - Runs fully in browser (no external AI API)
 * - Creates content slides + multiple question types
 * - Supports explicit Q/A format, structured AI blocks, and auto-MCQ from bullet lines
 */

(function () {
  const Api = {};
  const AI_QUESTION_TYPE_OPTIONS = [
    { value: 'choice', label: 'Trắc nghiệm (1 đáp án)', help: 'Hợp nhất khi chỉ cần 1 đáp án đúng. Có thể chỉ nhập chủ đề ngắn, ví dụ: Tạo câu hỏi 1 đáp án về danh từ.' },
    { value: 'multiple', label: 'Trắc nghiệm (nhiều đáp án)', help: 'Dùng khi muốn chọn nhiều ý đúng. Ví dụ: Tạo câu hỏi chọn các phát biểu đúng về an toàn mạng.' },
    { value: 'boolean', label: 'Đúng / Sai', help: 'Hợp với mệnh đề ngắn. Ví dụ: Tạo 5 câu đúng sai từ nội dung dưới đây.' },
    { value: 'fill', label: 'Điền khuyết', help: 'Dùng cho từ khóa hoặc cụm từ còn thiếu. Ví dụ: Tạo câu điền khuyết về bộ phận của cây.' },
    { value: 'sort', label: 'Sắp xếp', help: 'Hợp với quy trình hoặc các bước. Ví dụ: Tạo câu sắp xếp thứ tự các bước trồng cây.' },
    { value: 'ghepnoi', label: 'Ghép nối', help: 'Nhập cặp khái niệm và nghĩa. Ví dụ: Tạo câu ghép nối tên bộ phận với chức năng.' },
    { value: 'essay', label: 'Tự luận', help: 'Dùng cho câu trả lời dài. Ví dụ: Hãy nêu lợi ích của việc tiết kiệm điện.' }
  ];
  const AI_SLIDE_MODE_OPTIONS = [
    { value: 'textOnly', label: 'Tiêu đề + nội dung', preview: 'textOnly' },
    { value: 'twoCol', label: 'Tiêu đề + nội dung trái, ảnh phải', preview: 'twoCol' },
    { value: 'mediaLeft', label: 'Ảnh trái, tiêu đề + nội dung phải', preview: 'mediaLeft' }
  ];
  const DEFAULT_AI_SLIDE_MODE = 'textOnly';
  const DEFAULT_AUTO_QUESTION_COUNT = 5;

  const DEFAULT_SELECTED_AI_QUESTION_TYPES = AI_QUESTION_TYPE_OPTIONS.map(item => item.value);
  const DEFAULT_QUESTION_TYPE_HELP = 'Tick loại nào thì mẫu nhập nhanh sẽ thêm cú pháp của loại đó.';
  const DEFAULT_GUIDE_TYPE = 'choice';
  const AI_BLOCK_TITLES = {
    choice: 'TRẮC NGHIỆM 1 ĐÁP ÁN',
    multiple: 'TRẮC NGHIỆM NHIỀU ĐÁP ÁN',
    boolean: 'ĐÚNG SAI',
    fill: 'ĐIỀN KHUYẾT',
    sort: 'SẮP XẾP',
    ghepnoi: 'GHÉP NỐI',
    essay: 'TỰ LUẬN'
  };
  const AI_INPUT_GUIDE_SNIPPETS = {
    choice: `Q: Câu hỏi?
A. ...
B. ...
C. ...
D. ...
Đáp án: B`,
    multiple: `Q: Câu hỏi?
A. ...
B. ...
C. ...
D. ...
Đáp án: A, C`,
    boolean: `Q: Trái Đất quay quanh Mặt Trời.
Đáp án: Đúng`,
    fill: `Q: Cây cần ____ để lớn lên.
Đáp án: nước`,
    sort: `Q: Sắp xếp đúng quy trình.
  Bước 1 ...
  Bước 2 ...
  Bước 3 ...`,
    ghepnoi: `Q: Ghép nội dung đúng.
  Rễ | hút nước
  Lá | quang hợp
  Hoa | tạo quả`,
    essay: `Q: Hãy nêu lợi ích của việc tiết kiệm điện.
Đáp án mẫu: ...`
  };
  const QUESTION_BUNDLE_TYPES = new Set(['choice', 'multiple', 'boolean']);
  const QUESTION_TEXT_IN_ELEMENT_TYPES = new Set(['fill', 'fillkeotha']);
  const DEFAULT_STAGE = { width: 1920, height: 1080 };
  const DEFAULT_SAFE_AREA = { top: 60, bottom: 60 };
  const PROMPT_FULL_STAGE_HEIGHT = 1200;
  const QUESTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const QUESTION_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];
  const AI_TEXT_SWATCHES = ['#0f172a', '#1d4ed8', '#b91c1c', '#047857', '#7c3aed', '#c2410c', '#be185d', '#111827'];
  const STYLE_NORMAL = { bg: '#f1f5f9', stroke: '#94a3b8', strokeWidth: 2 };
  const STYLE_CORRECT = { bg: '#dcfce7', stroke: '#16a34a', strokeWidth: 3 };

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeLines(text) {
    return String(text ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n');
  }

  function pickTitleAndBody(raw) {
    const lines = normalizeLines(raw);
    const nonEmpty = lines.map(l => String(l ?? '')).filter(l => l.trim().length > 0);
    if (!nonEmpty.length) return { title: 'Nội dung', bodyLines: [] };

    const first = nonEmpty[0].trim();
    let title = '';
    if (/^#\s+/.test(first)) title = first.replace(/^#+\s+/, '').trim();
    else if (/^tiêu\s*đề\s*:/i.test(first)) title = first.replace(/^tiêu\s*đề\s*:/i, '').trim();
    else title = first.length <= 80 ? first : 'Nội dung';

    // Body: keep original raw but drop leading title-like line if it was a heading
    const bodyLines = lines.slice(0);
    const firstIdx = bodyLines.findIndex(l => String(l ?? '').trim().length > 0);
    if (firstIdx >= 0) {
      const fl = String(bodyLines[firstIdx]).trim();
      if (/^#\s+/.test(fl) || /^tiêu\s*đề\s*:/i.test(fl)) bodyLines.splice(firstIdx, 1);
    }

    return { title: title || 'Nội dung', bodyLines };
  }

  function buildRichHtmlFromLines(lines) {
    const cleaned = (Array.isArray(lines) ? lines : [])
      .map(l => String(l ?? ''))
      .map(l => l.replace(/\s+$/g, ''));

    const out = [];
    let inList = false;

    const flushList = () => {
      if (!inList) return;
      out.push('</ul>');
      inList = false;
    };

    for (const line of cleaned) {
      const t = String(line).trim();
      if (!t) {
        flushList();
        continue;
      }

      const isBullet = /^(-|•)\s+/.test(t);
      if (isBullet) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        out.push(`<li>${escapeHtml(t.replace(/^(-|•)\s+/, '').trim())}</li>`);
        continue;
      }

      flushList();
      if (/^##+\s+/.test(t)) {
        out.push(`<div><strong>${escapeHtml(t.replace(/^##+\s+/, '').trim())}</strong></div>`);
      } else {
        out.push(`<div>${escapeHtml(t)}</div>`);
      }
    }

    flushList();
    return out.join('') || `<div style="color:#9ca3af;">(trống)</div>`;
  }

  function formatInputHtmlForEditor(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      if (typeof formatRichForEditor === 'function') return formatRichForEditor(raw);
    } catch (_) {}
    if (/<[a-z][\s\S]*>/i.test(raw)) return raw;
    return escapeHtml(raw).replace(/\n/g, '<br>');
  }

  function normalizeInputHtml(value) {
    const raw = String(value || '');
    try {
      if (typeof normalizeRichHtmlFromEditor === 'function') return normalizeRichHtmlFromEditor(raw);
    } catch (_) {}

    let s = raw.replace(/\u00A0/g, ' ');
    s = s.replace(/\u200b/g, '');
    try {
      s = s.replace(/<\/(div|p)>\s*<\1\b[^>]*>/gi, '<br>');
      s = s.replace(/<\/?(div|p)\b[^>]*>/gi, '');
    } catch (_) {}
    s = s.replace(/^\s*<br\s*\/?>\s*$/i, '');
    s = s.replace(/^\s*<br\s*\/?>\s*<br\s*\/?>\s*$/i, '');
    s = s.trim();
    s = s.replace(/^(?:<br\s*\/?>\s*)+/i, '');
    s = s.replace(/(?:\s*<br\s*\/?>)+$/i, '');
    return s.trim();
  }

  function getAiInputEditor(root) {
    const source = root && typeof root.querySelector === 'function' ? root : document;
    return source.querySelector('#aiSlideGenInput');
  }

  function getAiInputToolbar(root) {
    const source = root && typeof root.querySelector === 'function' ? root : document;
    return source.querySelector('#aiSlideGenInputToolbar');
  }

  function getAiSelectionState(root) {
    if (!root) return null;
    if (!root.__aiSelectionState) root.__aiSelectionState = { range: null };
    return root.__aiSelectionState;
  }

  function getAiInputText(root) {
    const editor = getAiInputEditor(root);
    if (!editor) return '';
    if (editor.isContentEditable) {
      return String(editor.innerText || editor.textContent || '')
        .replace(/\u00A0/g, ' ')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    return String(editor.value || '').trim();
  }

  function getAiInputHtml(root) {
    const editor = getAiInputEditor(root);
    if (!editor) return '';
    if (editor.isContentEditable) return normalizeInputHtml(editor.innerHTML);
    return formatInputHtmlForEditor(editor.value || '');
  }

  function syncInputEmptyState(root) {
    const editor = getAiInputEditor(root);
    if (!editor) return;
    editor.classList.toggle('is-empty', !getAiInputText(root));
  }

  function focusAiInput(root) {
    const editor = getAiInputEditor(root);
    try { editor?.focus(); } catch (_) {}
  }

  function saveAiInputSelection(root) {
    const editor = getAiInputEditor(root);
    if (!editor || !editor.isContentEditable) return;
    const selection = window.getSelection ? window.getSelection() : null;
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const container = range.commonAncestorContainer;
    const containerEl = container && container.nodeType === 1 ? container : container?.parentElement;
    if (!containerEl || !(containerEl === editor || editor.contains(containerEl))) return;
    getAiSelectionState(root).range = range.cloneRange();
  }

  function restoreAiInputSelection(root) {
    const editor = getAiInputEditor(root);
    const state = getAiSelectionState(root);
    if (!editor || !editor.isContentEditable || !state?.range) return false;
    focusAiInput(root);
    const selection = window.getSelection ? window.getSelection() : null;
    if (!selection) return false;
    try {
      const container = state.range.commonAncestorContainer;
      const containerEl = container && container.nodeType === 1 ? container : container?.parentElement;
      if (!containerEl || !(containerEl === editor || editor.contains(containerEl))) return false;
      selection.removeAllRanges();
      selection.addRange(state.range.cloneRange());
      return true;
    } catch (_) {
      return false;
    }
  }

  function hasAiInputSelection(root) {
    const selection = window.getSelection ? window.getSelection() : null;
    if (!selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    return !!range && !range.collapsed && String(selection.toString() || '').trim().length > 0;
  }

  function runAiInputFormat(root, cmd, value) {
    const editor = getAiInputEditor(root);
    if (!editor || !restoreAiInputSelection(root) || !hasAiInputSelection(root)) return;
    try {
      if (cmd === 'foreColor') {
        document.execCommand('styleWithCSS', false, true);
      }
      document.execCommand(cmd, false, value ?? null);
      saveAiInputSelection(root);
      syncInputEmptyState(root);
    } catch (_) {}
  }

  function openAiInputToolbar(root) {
    saveAiInputSelection(root);
  }

  function stripLeadingTitleFromHtml(html, title) {
    const normalizedHtml = normalizeInputHtml(html);
    const normalizedTitle = String(title || '').replace(/\s+/g, ' ').trim();
    if (!normalizedHtml || !normalizedTitle || typeof document === 'undefined') return normalizedHtml;
    try {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = normalizedHtml;
      const firstNode = Array.from(wrapper.childNodes).find((node) => {
        if (!node) return false;
        if (node.nodeType === 3) return String(node.textContent || '').trim().length > 0;
        if (node.nodeType === 1) {
          return String(node.textContent || '').trim().length > 0 || !!node.querySelector('img, video, iframe');
        }
        return false;
      });
      if (!firstNode) return normalizedHtml;
      const firstText = String(firstNode.textContent || '').replace(/\s+/g, ' ').trim();
      if (firstText === normalizedTitle || firstText === `Tiêu đề: ${normalizedTitle}`) {
        firstNode.remove();
        return normalizeInputHtml(wrapper.innerHTML);
      }
    } catch (_) {}
    return normalizedHtml;
  }

  function parseExplicitQaBlocks(raw, selectedTypes) {
    const lines = normalizeLines(raw);
    const slidesOut = [];
    const allowed = new Set(
      (Array.isArray(selectedTypes) ? selectedTypes : [])
        .map(item => String(item || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const allowMultiple = allowed.has('multiple');

    let cur = null;

    function pushCur() {
      if (!cur) return;
      const question = String(cur.q || '').trim();
      const options = cur.opts.filter(Boolean);
      const answerLetter = String(cur.answerLetter || '').trim().toUpperCase();
      if (!question || options.length < 2) {
        cur = null;
        return;
      }

      const answerRefs = parseAnswerRefs(answerLetter, options.length);
      if (allowMultiple && answerRefs.length > 1) {
        slidesOut.push({
          type: 'multiple',
          text: question,
          options: options.join('\n'),
          answer: answerRefs
        });
      } else {
        slidesOut.push({
          type: 'choice',
          text: question,
          options: options.join('\n'),
          answer: answerRefs[0] ?? 0
        });
      }
      cur = null;
    }

    for (const line0 of lines) {
      const line = String(line0 ?? '');
      const t = line.trim();
      if (!t) continue;

      const mQ = t.match(/^Q\s*:\s*(.+)$/i) || t.match(/^Câu\s*hỏi\s*:\s*(.+)$/i);
      if (mQ) {
        pushCur();
        cur = { q: mQ[1], opts: [], answerLetter: '' };
        continue;
      }

      if (!cur) continue;

      const mOpt = t.match(/^([A-F])\s*[\.|\)]\s*(.+)$/i);
      if (mOpt) {
        const letter = String(mOpt[1]).toUpperCase();
        const txt = String(mOpt[2] || '').trim();
        const idx = 'ABCDEF'.indexOf(letter);
        if (idx >= 0) cur.opts[idx] = txt;
        continue;
      }

      const mAns = t.match(/^(Đáp\s*án|Dap\s*an|Answer)\s*:\s*(.+)$/i);
      if (mAns) {
        cur.answerLetter = String(mAns[2] || '').trim();
        continue;
      }
    }

    pushCur();
    return slidesOut;
  }

  function normalizeLooseKey(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function detectStructuredBlockType(label) {
    const key = normalizeLooseKey(label);
    if (!key) return '';
    if (key === 'content' || key === 'noi dung' || key === 'slide noi dung') return 'content';
    if (key.includes('trac nghiem') && (key.includes('nhieu dap an') || key.includes('multiple'))) return 'multiple';
    if (key === 'choice' || key === 'single choice' || (key.includes('trac nghiem') && (key.includes('1 dap an') || key.includes('mot dap an')))) return 'choice';
    if (key === 'boolean' || key.includes('dung sai')) return 'boolean';
    if (key === 'fill' || key.includes('dien khuyet')) return 'fill';
    if (key === 'sort' || key.includes('sap xep')) return 'sort';
    if (key === 'ghepnoi' || key === 'matching' || key.includes('ghep noi')) return 'ghepnoi';
    if (key === 'essay' || key.includes('tu luan')) return 'essay';
    return '';
  }

  function splitStructuredBlocks(raw) {
    const lines = normalizeLines(raw);
    const blocks = [];
    let cur = null;

    function pushCur() {
      if (!cur || !cur.type || !cur.lines.length) {
        cur = null;
        return;
      }
      blocks.push(cur);
      cur = null;
    }

    for (const line0 of lines) {
      const line = String(line0 || '');
      const trimmed = line.trim();
      const headerMatch = trimmed.match(/^\[([^\]]+)\]$/);
      if (headerMatch) {
        pushCur();
        cur = {
          rawLabel: String(headerMatch[1] || '').trim(),
          type: detectStructuredBlockType(headerMatch[1]),
          lines: []
        };
        continue;
      }
      if (!cur) continue;
      cur.lines.push(line);
    }

    pushCur();
    return blocks;
  }

  function findFirstLabeledValue(lines, patterns) {
    const items = Array.isArray(lines) ? lines : [];
    const matchers = Array.isArray(patterns) ? patterns : [];
    for (const line0 of items) {
      const line = String(line0 || '').trim();
      if (!line) continue;
      for (const pattern of matchers) {
        const match = line.match(pattern);
        if (match && match[1]) return String(match[1] || '').trim();
      }
    }
    return '';
  }

  function parseAnswerRefs(answerText, optionCount) {
    const tokens = String(answerText || '')
      .split(/[\s,;]+/)
      .map(item => item.trim().replace(/[.)]+$/g, ''))
      .filter(Boolean);
    const out = [];
    for (const token0 of tokens) {
      const token = String(token0 || '').toUpperCase();
      let idx = -1;
      if (/^[A-H]$/.test(token)) {
        idx = 'ABCDEFGH'.indexOf(token);
      } else if (/^\d+$/.test(token)) {
        const n = Number(token);
        if (n >= 1 && n <= optionCount) idx = n - 1;
        else if (n >= 0 && n < optionCount) idx = n;
      }
      if (idx >= 0 && idx < optionCount) out.push(idx);
    }
    return Array.from(new Set(out));
  }

  function parseBooleanAnswerValue(answerText) {
    const key = normalizeLooseKey(answerText);
    if (!key) return true;
    if (key === 'false' || key === 'sai' || key === '0' || key === 'khong') return false;
    return true;
  }

  function pickFirstContentLine(lines, ignorePatterns) {
    const items = Array.isArray(lines) ? lines : [];
    const ignores = Array.isArray(ignorePatterns) ? ignorePatterns : [];
    for (const line0 of items) {
      const line = String(line0 || '').trim();
      if (!line) continue;
      if (ignores.some((pattern) => pattern.test(line))) continue;
      return line;
    }
    return '';
  }

  function extractStructuredOptionLines(lines) {
    const options = [];
    for (const line0 of Array.isArray(lines) ? lines : []) {
      const line = String(line0 || '').trim();
      if (!line) continue;
      const match = line.match(/^([A-H])\s*[.)]\s*(.+)$/i);
      if (!match) continue;
      const idx = 'ABCDEFGH'.indexOf(String(match[1] || '').toUpperCase());
      if (idx >= 0) options[idx] = String(match[2] || '').trim();
    }
    return options.filter(Boolean);
  }

  function extractStructuredOrderedItems(lines) {
    const items = [];
    for (const line0 of Array.isArray(lines) ? lines : []) {
      const line = String(line0 || '').trim();
      if (!line) continue;
      const match = line.match(/^(?:Bước\s*\d+|Mục\s*\d+|\d+)\s*[.)\-:]\s*(.+)$/i) || line.match(/^[-•]\s+(.+)$/);
      if (!match) continue;
      const text = String(match[1] || '').trim();
      if (text) items.push(text);
    }
    return items;
  }

  function extractStructuredSortItems(lines) {
    const source = Array.isArray(lines) ? lines : [];
    const ordered = extractStructuredOrderedItems(source);
    if (ordered.length >= 2) return ordered;

    const answerLine = findFirstLabeledValue(source, [/^Đáp\s*án\s*:\s*(.+)$/i, /^Dap\s*an\s*:\s*(.+)$/i, /^Answer\s*:\s*(.+)$/i]);
    if (answerLine) {
      const fromAnswer = String(answerLine)
        .split(/\s*[\/\|;,]\s*/)
        .map((item) => item.trim())
        .filter(Boolean);
      if (fromAnswer.length >= 2) return fromAnswer;
    }

    const out = [];
    for (const line0 of source) {
      const line = String(line0 || '').trim();
      if (!line) continue;
      if (/^Q\s*:/i.test(line) || /^Câu\s*hỏi\s*:/i.test(line) || /^Cau\s*hoi\s*:/i.test(line)) continue;
      if (/^Đáp\s*án\s*:/i.test(line) || /^Dap\s*an\s*:/i.test(line) || /^Answer\s*:/i.test(line)) continue;
      out.push(line.replace(/^[-•]\s+/, '').trim());
    }
    return out.filter(Boolean);
  }

  function extractStructuredPairs(lines) {
    const pairs = [];
    for (const line0 of Array.isArray(lines) ? lines : []) {
      const line = String(line0 || '').trim();
      if (!line || /^Q\s*:/i.test(line) || /^Câu\s*hỏi\s*:/i.test(line)) continue;
      const match = line.match(/^(.+?)\s*(?:\||=|->|=>|:)\s*(.+)$/);
      if (!match) continue;
      const left = String(match[1] || '').trim();
      const right = String(match[2] || '').trim();
      if (!left || !right) continue;
      if (/^(Đáp\s*án|Dap\s*an|Answer)$/i.test(left)) continue;
      if (!left || !right) continue;
      pairs.push({ left, right });
    }
    return pairs;
  }

  function parseStructuredContentBlock(lines, layoutId) {
    const title = findFirstLabeledValue(lines, [/^Tiêu\s*đề\s*:\s*(.+)$/i, /^Tieu\s*de\s*:\s*(.+)$/i, /^Title\s*:\s*(.+)$/i]) || 'Nội dung';
    const bodyLines = [];
    for (const line0 of Array.isArray(lines) ? lines : []) {
      const line = String(line0 || '');
      const trimmed = line.trim();
      if (!trimmed) {
        bodyLines.push('');
        continue;
      }
      if (/^Tiêu\s*đề\s*:/i.test(trimmed) || /^Tieu\s*de\s*:/i.test(trimmed) || /^Title\s*:/i.test(trimmed)) continue;
      if (/^Nội\s*dung\s*:/i.test(trimmed) || /^Noi\s*dung\s*:/i.test(trimmed) || /^Body\s*:/i.test(trimmed)) {
        bodyLines.push(trimmed.replace(/^[^:]+:\s*/i, ''));
        continue;
      }
      bodyLines.push(line);
    }
    const html = buildRichHtmlFromLines(bodyLines);
    return buildContentSlideFromParts(title, html, layoutId);
  }

  function parseStructuredQuestionBlock(block, allowedTypes) {
    const rawType = String(block?.type || '').trim().toLowerCase();
    if (!rawType || rawType === 'content') return null;
    if (allowedTypes && !allowedTypes.has(rawType)) return null;
    const type = rawType === 'fill' ? 'fillblank' : rawType;
    const lines = Array.isArray(block?.lines) ? block.lines : [];
    const questionPatterns = [/^Q\s*:\s*(.+)$/i, /^Câu\s*hỏi\s*:\s*(.+)$/i, /^Cau\s*hoi\s*:\s*(.+)$/i];
    const answerPatterns = [/^Đáp\s*án\s*:\s*(.+)$/i, /^Dap\s*an\s*:\s*(.+)$/i, /^Answer\s*:\s*(.+)$/i];

    if (type === 'choice' || type === 'multiple') {
      const question = findFirstLabeledValue(lines, questionPatterns);
      const options = extractStructuredOptionLines(lines);
      if (!question || options.length < 2) return null;
      const answerRaw = findFirstLabeledValue(lines, answerPatterns);
      const answerRefs = parseAnswerRefs(answerRaw, options.length);
      if (type === 'choice') {
        return {
          type: 'choice',
          text: question,
          options: options.join('\n'),
          answer: answerRefs[0] ?? 0
        };
      }
      return {
        type: 'multiple',
        text: question,
        options: options.join('\n'),
        answer: answerRefs.length ? answerRefs : [0]
      };
    }

    if (type === 'boolean') {
      const question = findFirstLabeledValue(lines, questionPatterns)
        || pickFirstContentLine(lines, [/^Đáp\s*án\s*:/i, /^Dap\s*an\s*:/i, /^Answer\s*:/i]);
      if (!question) return null;
      const answerRaw = findFirstLabeledValue(lines, answerPatterns);
      return {
        type: 'boolean',
        text: question,
        answer: parseBooleanAnswerValue(answerRaw)
      };
    }

    if (type === 'fillblank') {
      const question = findFirstLabeledValue(lines, questionPatterns)
        || pickFirstContentLine(lines, [/^Đáp\s*án\s*:/i, /^Dap\s*an\s*:/i, /^Answer\s*:/i]);
      const answer = findFirstLabeledValue(lines, answerPatterns);
      if (!question || !answer) return null;
      return {
        type: 'fillblank',
        text: question,
        content: question,
        answer
      };
    }

    if (type === 'sort') {
      const question = findFirstLabeledValue(lines, questionPatterns) || 'Sắp xếp theo thứ tự đúng';
      const items = extractStructuredSortItems(lines);
      if (items.length < 2) return null;
      const ordered = items.join('\n');
      return {
        type: 'sort',
        text: question,
        options: ordered,
        answer: ordered
      };
    }

    if (type === 'ghepnoi') {
      const question = findFirstLabeledValue(lines, questionPatterns) || 'Ghép nội dung đúng';
      const pairs = extractStructuredPairs(lines);
      if (pairs.length < 2) return null;
      return {
        type: 'ghepnoi',
        text: question,
        answer: pairs.map((pair) => `${pair.left}_${pair.right}`).join('\n'),
        left: pairs.map((pair) => pair.left),
        right: pairs.map((pair) => pair.right)
      };
    }

    if (type === 'essay') {
      const question = findFirstLabeledValue(lines, questionPatterns)
        || pickFirstContentLine(lines, [/^Đáp\s*án\s*mẫu\s*:/i, /^Dap\s*an\s*mau\s*:/i, /^Gợi\s*ý\s*:/i, /^Goi\s*y\s*:/i]);
      if (!question) return null;
      const modelAnswer = findFirstLabeledValue(lines, [/^Đáp\s*án\s*mẫu\s*:\s*(.+)$/i, /^Dap\s*an\s*mau\s*:\s*(.+)$/i, /^Gợi\s*ý\s*:\s*(.+)$/i, /^Goi\s*y\s*:\s*(.+)$/i]);
      return {
        type: 'essay',
        text: question,
        content: question,
        placeholder: 'Nhập câu trả lời...',
        modelAnswer: modelAnswer || ''
      };
    }

    return null;
  }

  function parseStructuredAiResponse(raw, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const layoutId = options.layoutId || DEFAULT_AI_SLIDE_MODE;
    const makeContent = options.makeContent !== false;
    const makeQuestions = options.makeQuestions !== false;
    const allowedTypes = new Set(
      (Array.isArray(options.questionTypes) ? options.questionTypes : [])
        .map((item) => String(item || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const blocks = splitStructuredBlocks(raw);
    if (!blocks.length) return [];

    const slidesOut = [];
    for (const block of blocks) {
      if (block.type === 'content') {
        if (!makeContent) continue;
        const contentSlide = parseStructuredContentBlock(block.lines, layoutId);
        if (contentSlide) slidesOut.push(contentSlide);
        continue;
      }
      if (!makeQuestions) continue;
      const questionSlide = parseStructuredQuestionBlock(block, allowedTypes);
      if (questionSlide) {
        questionSlide.__aiStructured = true;
        slidesOut.push(questionSlide);
      }
    }
    return slidesOut;
  }

  function splitIntoLooseBlocks(raw) {
    const lines = normalizeLines(raw);
    const blocks = [];
    let cur = [];
    const pushCur = () => {
      const cleaned = cur.map((line) => String(line || '').trimEnd());
      if (cleaned.some((line) => String(line || '').trim().length > 0)) blocks.push(cleaned);
      cur = [];
    };

    for (const line0 of lines) {
      const line = String(line0 || '');
      if (!line.trim()) {
        if (cur.length) pushCur();
        continue;
      }
      cur.push(line);
    }
    if (cur.length) pushCur();
    return blocks;
  }

  function parseLooseQuestionBlock(lines, allowedTypes) {
    const source = Array.isArray(lines) ? lines : [];
    if (!source.length) return null;

    const hasType = (t) => !allowedTypes || allowedTypes.has(t);
    const questionPatterns = [/^Q\s*:\s*(.+)$/i, /^Câu\s*hỏi\s*:\s*(.+)$/i, /^Cau\s*hoi\s*:\s*(.+)$/i];
    const answerPatterns = [/^Đáp\s*án\s*:\s*(.+)$/i, /^Dap\s*an\s*:\s*(.+)$/i, /^Answer\s*:\s*(.+)$/i];

    const question = findFirstLabeledValue(source, questionPatterns);
    const firstLine = pickFirstContentLine(source, [/^Đáp\s*án\s*:/i, /^Dap\s*an\s*:/i, /^Answer\s*:/i]);
    const effectiveQuestion = question || firstLine;
    const answerRaw = findFirstLabeledValue(source, answerPatterns);
    const optionLines = extractStructuredOptionLines(source);
    const pairs = extractStructuredPairs(source);
    const sortedItems = extractStructuredSortItems(source);
    const modelAnswer = findFirstLabeledValue(source, [/^Đáp\s*án\s*mẫu\s*:\s*(.+)$/i, /^Dap\s*an\s*mau\s*:\s*(.+)$/i, /^Gợi\s*ý\s*:\s*(.+)$/i, /^Goi\s*y\s*:\s*(.+)$/i]);

    const firstTrim = String(source[0] || '').trim();
    const hasQuestionPrefix = /^Q\s*:/i.test(firstTrim) || /^Câu\s*hỏi\s*:/i.test(firstTrim) || /^Cau\s*hoi\s*:/i.test(firstTrim);

    if (!hasQuestionPrefix && (/^tiêu\s*đề\s*:/i.test(firstTrim) || /^title\s*:/i.test(firstTrim))) {
      return { type: 'content' };
    }

    if ((hasType('choice') || hasType('multiple')) && effectiveQuestion && optionLines.length >= 2 && answerRaw) {
      const answerRefs = parseAnswerRefs(answerRaw, optionLines.length);
      const asMultiple = hasType('multiple') && answerRefs.length > 1;
      return {
        type: asMultiple ? 'multiple' : 'choice',
        text: effectiveQuestion,
        options: optionLines.join('\n'),
        answer: asMultiple ? (answerRefs.length ? answerRefs : [0]) : (answerRefs[0] ?? 0)
      };
    }

    if (hasType('ghepnoi') && effectiveQuestion && pairs.length >= 2) {
      return {
        type: 'ghepnoi',
        text: effectiveQuestion,
        answer: pairs.map((pair) => `${pair.left}_${pair.right}`).join('\n'),
        left: pairs.map((pair) => pair.left),
        right: pairs.map((pair) => pair.right)
      };
    }

    if (hasType('sort') && effectiveQuestion && sortedItems.length >= 2) {
      const ordered = sortedItems.join('\n');
      return {
        type: 'sort',
        text: effectiveQuestion,
        options: ordered,
        answer: ordered
      };
    }

    if (hasType('fill') && effectiveQuestion && /_{2,}/.test(effectiveQuestion) && answerRaw) {
      return {
        type: 'fillblank',
        text: effectiveQuestion,
        content: effectiveQuestion,
        answer: answerRaw
      };
    }

    if (hasType('boolean') && effectiveQuestion && answerRaw && optionLines.length === 0 && pairs.length === 0) {
      const key = normalizeLooseKey(answerRaw);
      if (['dung', 'đung', 'sai', 'true', 'false', 'khong', 'không', '0', '1'].some((token) => key.includes(token))) {
        return {
          type: 'boolean',
          text: effectiveQuestion,
          answer: parseBooleanAnswerValue(answerRaw)
        };
      }
    }

    if (hasType('essay') && effectiveQuestion && modelAnswer) {
      return {
        type: 'essay',
        text: effectiveQuestion,
        content: effectiveQuestion,
        placeholder: 'Nhập câu trả lời...',
        modelAnswer
      };
    }

    return null;
  }

  function parseUnlabeledAiResponse(raw, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const layoutId = options.layoutId || DEFAULT_AI_SLIDE_MODE;
    const makeContent = options.makeContent !== false;
    const makeQuestions = options.makeQuestions !== false;
    const allowedTypes = new Set(
      (Array.isArray(options.questionTypes) ? options.questionTypes : [])
        .map((item) => String(item || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const blocks = splitIntoLooseBlocks(raw);
    if (!blocks.length) return [];

    const slidesOut = [];
    for (const block of blocks) {
      const parsed = parseLooseQuestionBlock(block, allowedTypes);
      if (!parsed) continue;
      if (parsed.type === 'content') {
        if (!makeContent) continue;
        const contentSlide = parseStructuredContentBlock(block, layoutId);
        if (contentSlide) slidesOut.push(contentSlide);
        continue;
      }
      if (!makeQuestions) continue;
      parsed.__aiStructured = true;
      slidesOut.push(parsed);
    }
    return slidesOut;
  }

  function extractBulletStatements(raw) {
    const lines = normalizeLines(raw);
    return lines
      .map(l => String(l ?? '').trim())
      .filter(t => /^(-|•)\s+/.test(t))
      .map(t => t.replace(/^(-|•)\s+/, '').trim())
      .filter(t => t.length >= 8);
  }

  function isQuestionOnlyInput(raw) {
    const structuredBlocks = splitStructuredBlocks(raw);
    if (structuredBlocks.length) {
      const hasContent = structuredBlocks.some((block) => block.type === 'content');
      const hasQuestion = structuredBlocks.some((block) => block.type && block.type !== 'content');
      if (hasQuestion && !hasContent) return true;
    }
    const lines = normalizeLines(raw)
      .map(line => String(line || '').trim())
      .filter(Boolean);
    if (!lines.length) return false;
    if (!parseExplicitQaBlocks(raw, ['choice', 'multiple']).length) return false;
    return lines.every((line) => /^(Q\s*:|Câu\s*hỏi\s*:|[A-F]\s*[\.|\)]|Đáp\s*án\s*:|Dap\s*an\s*:|Answer\s*:)/i.test(line));
  }

  function shouldAutoCreateContentSlide(raw, questionTypes) {
    const text = String(raw || '').trim();
    if (!text) return false;
    const normalizedTypes = Array.isArray(questionTypes)
      ? questionTypes.map(item => String(item || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (!normalizedTypes.length) return true;
    return !isQuestionOnlyInput(text);
  }

  function buildAutoMcqFromStatements(statements, count) {
    const pool = Array.isArray(statements) ? statements.slice() : [];
    const uniq = Array.from(new Set(pool.map(s => String(s).trim()))).filter(Boolean);
    if (uniq.length < 4) return [];

    const n = Math.max(0, Math.min(Number(count) || 0, 50));
    const out = [];

    // deterministic-ish shuffle (stable enough)
    const shuffled = uniq.slice().sort((a, b) => String(a).localeCompare(String(b), 'vi'));

    for (let i = 0; i < Math.min(n, shuffled.length); i++) {
      const correct = shuffled[i];
      const distractors = [];
      for (let j = 0; j < shuffled.length && distractors.length < 3; j++) {
        const cand = shuffled[j];
        if (cand === correct) continue;
        distractors.push(cand);
      }
      if (distractors.length < 3) break;

      const options = [correct, ...distractors];
      out.push({
        type: 'choice',
        text: 'Chọn phát biểu đúng:',
        options: options.join('\n'),
        answer: 0
      });
    }

    return out;
  }

  function buildLayoutBlocksForContent(layoutId, title, html, opts) {
    const layout = getSlideModeOption(layoutId)?.value || DEFAULT_AI_SLIDE_MODE;
    const safeTitle = String(title || 'Nội dung').trim() || 'Nội dung';
    const safeHtml = String(html || '').trim() || '<div style="color:#9ca3af;">(trống)</div>';
    const includeTitleBlock = !(opts && opts.includeTitleBlock === false);
    const primaryHtml = `${includeTitleBlock ? `<div><strong>${escapeHtml(safeTitle)}</strong></div>` : ''}${safeHtml}` || `<div style="color:#9ca3af;">(trống)</div>`;
    const blocks = {};

    if (layout === 'mediaOnly') {
      blocks.media1 = { url: '' };
      return blocks;
    }

    if (layout === 'pptGrid2x2') {
      blocks.a = { html: primaryHtml };
      blocks.b = { html: '' };
      blocks.c = { html: '' };
      blocks.d = { html: '' };
      return blocks;
    }

    if (layout === 'pptText2Media') {
      blocks.text1 = { html: primaryHtml };
      blocks.media1 = { url: '' };
      blocks.media2 = { url: '' };
      return blocks;
    }

    blocks.text1 = { html: primaryHtml };
    if (layout === 'twoCol' || layout === 'mediaTop' || layout === 'mediaLeft') {
      blocks.media1 = { url: '' };
    }
    return blocks;
  }

  function buildContentSlideFromParts(title, html, layoutId, opts) {
    const selectedLayout = getSlideModeOption(layoutId)?.value || DEFAULT_AI_SLIDE_MODE;
    return {
      type: 'content',
      text: String(title || 'Nội dung').trim() || 'Nội dung',
      layout: selectedLayout,
      layoutData: {
        blocks: buildLayoutBlocksForContent(selectedLayout, title, html, opts)
      }
    };
  }

  function buildContentSlideFromRaw(raw, layoutId) {
    const { title, bodyLines } = pickTitleAndBody(raw);
    const html = buildRichHtmlFromLines(bodyLines);
    return buildContentSlideFromParts(title, html, layoutId);
  }

  function buildPrimarySlideFromRaw(raw, slideMode, inputHtml) {
    const { title, bodyLines } = pickTitleAndBody(raw);
    const richHtml = normalizeInputHtml(inputHtml);
    if (richHtml) {
      const bodyHtml = stripLeadingTitleFromHtml(richHtml, title) || richHtml;
      return buildContentSlideFromParts(title, bodyHtml, slideMode, { includeTitleBlock: false });
    }
    const html = buildRichHtmlFromLines(bodyLines);
    return buildContentSlideFromParts(title, html, slideMode);
  }

  function ensureSlideIdsForInsert(arr) {
    const a = Array.isArray(arr) ? arr : [];
    for (const s of a) {
      if (!s || typeof s !== 'object') continue;
      try {
        if (!s.id && typeof generateSlideId === 'function') s.id = generateSlideId();
      } catch (_) {}
    }
  }

  function getQuestionTypeOption(value) {
    const typeValue = String(value || '').trim().toLowerCase();
    return AI_QUESTION_TYPE_OPTIONS.find(item => item.value === typeValue) || null;
  }

  function getSlideModeOption(value) {
    const modeValue = String(value || '').trim().toLowerCase();
    return AI_SLIDE_MODE_OPTIONS.find(item => item.value === modeValue) || null;
  }

  function getQuestionGuideType(selectedTypes, preferredType) {
    const normalizedSelected = Array.isArray(selectedTypes)
      ? selectedTypes.map(item => String(item || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const preferred = String(preferredType || '').trim().toLowerCase();
    if (preferred && AI_INPUT_GUIDE_SNIPPETS[preferred]) return preferred;
    const firstKnown = normalizedSelected.find(type => AI_INPUT_GUIDE_SNIPPETS[type]);
    return firstKnown || DEFAULT_GUIDE_TYPE;
  }

  function getQuestionGuideText(type) {
    const normalizedType = String(type || '').trim().toLowerCase();
    return AI_INPUT_GUIDE_SNIPPETS[normalizedType] || AI_INPUT_GUIDE_SNIPPETS[DEFAULT_GUIDE_TYPE];
  }

  function getStructuredBlockTitle(type) {
    const normalizedType = String(type || '').trim().toLowerCase();
    return AI_BLOCK_TITLES[normalizedType] || String(type || '').trim().toUpperCase();
  }

  function buildGuideTextForSelectedTypes(selectedTypes) {
    const normalized = Array.isArray(selectedTypes)
      ? selectedTypes.map(item => String(item || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const orderedTypes = AI_QUESTION_TYPE_OPTIONS
      .map(item => item.value)
      .filter(value => normalized.includes(value));

    if (!orderedTypes.length) {
      return 'Chọn ít nhất 1 loại câu hỏi để hiện mẫu nhập nhanh.';
    }

    return orderedTypes.map((type) => {
      return `[${getStructuredBlockTitle(type)}]\n${getQuestionGuideText(type)}`;
    }).join('\n\n');
  }

  function buildContentGuideText(layoutId) {
    const layout = getSlideModeOption(layoutId);
    return [
      'Dán nguyên khối này vào phần mềm AI khác và yêu cầu AI trả về đúng định dạng bên dưới.',
      'Quy tắc bắt buộc:',
      '- Không thêm giải thích, không bọc trong dấu ```.',
      `- Bố cục slide nội dung cần tạo: ${layout?.label || 'Tiêu đề + nội dung'}.`,
      '- Giữ nguyên tên block trong ngoặc vuông và các nhãn Q:, A., Đáp án:, Đáp án mẫu:.',
      '- Mỗi block cách nhau đúng 1 dòng trống. Không dùng block nào thì bỏ hẳn block đó.',
      '',
      '[SLIDE NỘI DUNG]',
      'Tiêu đề: ...',
      '- Ý chính 1',
      '- Ý chính 2',
      '- Ví dụ hoặc ghi chú'
    ].join('\n');
  }

  function syncQuestionTypeChips(root, activeType) {
    if (!root) return;
    root.querySelectorAll('[data-aiq-type]').forEach((label) => {
      const input = label.querySelector('input[name="aiSlideGenQuestionType"]');
      const isChecked = !!input?.checked;
      const isActive = String(label.getAttribute('data-aiq-type') || '') === String(activeType || '');
      label.classList.toggle('is-checked', isChecked);
      label.classList.toggle('is-active', isActive);
    });
  }

  function syncSlideModeChips(root) {
    if (!root) return;
    const activeMode = getSelectedSlideMode(root);
    const activeLabel = getSlideModeOption(activeMode)?.label || AI_SLIDE_MODE_OPTIONS[0]?.label || 'Bố cục nội dung';
    root.querySelectorAll('[data-ais-mode]').forEach((label) => {
      const isActive = String(label.getAttribute('data-ais-mode') || '') === activeMode;
      label.classList.toggle('is-active', isActive);
    });
    const modeName = root.querySelector('#aiSlideGenSlideModeName');
    if (modeName) modeName.textContent = activeLabel;
  }

  function getSelectedSlideMode(root) {
    const mode = String(root?.dataset?.aiSlideMode || DEFAULT_AI_SLIDE_MODE).trim().toLowerCase();
    return getSlideModeOption(mode) ? mode : DEFAULT_AI_SLIDE_MODE;
  }

  function setSelectedSlideMode(root, mode) {
    if (!root) return;
    const nextMode = getSlideModeOption(mode)?.value || DEFAULT_AI_SLIDE_MODE;
    root.dataset.aiSlideMode = nextMode;
    syncSlideModeChips(root);
  }

  function syncGuidePreview(root, preferredType) {
    if (!root) return;
    const selectedTypes = getSelectedQuestionTypes(root);
    const makeContent = true;
    const selectedLayout = getSelectedSlideMode(root);
    const activeType = getQuestionGuideType(selectedTypes, preferredType || root.dataset.aiGuideType);
    root.dataset.aiGuideType = activeType;

    const activeOption = getQuestionTypeOption(activeType) || getQuestionTypeOption(DEFAULT_GUIDE_TYPE);
    const guideName = root.querySelector('#aiSlideGenGuideName');
    const guideBox = root.querySelector('#aiSlideGenGuideBox');
    const guideHint = root.querySelector('#aiSlideGenTypeHelp');

    if (guideName) {
      const parts = [];
      if (makeContent) parts.push('Slide nội dung');
      if (selectedTypes.length === 1) parts.push(activeOption?.label || 'Mẫu nhập');
      else if (selectedTypes.length) parts.push(`${selectedTypes.length} loại câu hỏi`);
      guideName.textContent = parts.join(' + ') || 'Chưa chọn loại';
    }
    if (guideBox) {
      const segments = [];
      segments.push(buildContentGuideText(selectedLayout));
      if (selectedTypes.length) {
        const qGuide = buildGuideTextForSelectedTypes(selectedTypes);
        if (qGuide) segments.push(qGuide);
      }
      guideBox.value = segments.join('\n\n');
    }
    if (guideHint) {
      guideHint.textContent = !selectedTypes.length
        ? 'Chọn bố cục ở trên, nội dung nhập vào sẽ được đưa vào đúng mẫu đó.'
        : (activeOption?.help || DEFAULT_QUESTION_TYPE_HELP);
    }

    syncQuestionTypeChips(root, activeType);
  }

  function ensureUiStyles() {
    if (document.getElementById('aiSlideGenInlineStyles')) return;
    const style = document.createElement('style');
    style.id = 'aiSlideGenInlineStyles';
    style.textContent = `
      #aiSlideGenOverlay .ai-slide-gen-modal {
        width: min(1480px, calc(100vw - 20px));
        max-width: min(1480px, calc(100vw - 20px));
        height: min(960px, calc(100vh - 12px));
        overflow: hidden;
        border-radius: 18px;
      }
      #aiSlideGenOverlay .saveas-body {
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
      }
      #aiSlideGenOverlay .saveas-foot {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
        flex-shrink: 0;
        position: relative;
        z-index: 2;
        background: #fff;
      }
      #aiSlideGenOverlay .ai-slide-gen-layout {
        display: grid;
        grid-template-columns: minmax(0, 4fr) minmax(250px, 1fr);
        gap: 14px;
        min-height: 0;
        height: 100%;
      }
      #aiSlideGenOverlay .ai-slide-gen-main,
      #aiSlideGenOverlay .ai-slide-gen-side {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 0;
      }
      #aiSlideGenOverlay .ai-slide-gen-side {
        gap: 8px;
        overflow: auto;
        padding-right: 2px;
      }
      #aiSlideGenOverlay .ai-slide-gen-side::-webkit-scrollbar {
        width: 10px;
      }
      #aiSlideGenOverlay .ai-slide-gen-side::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 999px;
        border: 2px solid transparent;
        background-clip: padding-box;
      }
      #aiSlideGenOverlay .ai-slide-gen-card {
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        background: #f8fafc;
        padding: 10px;
        min-width: 0;
        overflow: hidden;
      }
      #aiSlideGenOverlay .ai-slide-gen-section {
        border: 1px solid #d9e2ec;
        border-radius: 16px;
        background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%);
        overflow: hidden;
      }
      #aiSlideGenOverlay .ai-slide-gen-section[open] {
        box-shadow: 0 10px 26px rgba(15,23,42,0.08);
      }
      #aiSlideGenOverlay .ai-slide-gen-section-summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 14px 16px;
        cursor: pointer;
        list-style: none;
        user-select: none;
        background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
      }
      #aiSlideGenOverlay .ai-slide-gen-section-summary::-webkit-details-marker {
        display: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-section-summary::after {
        content: '▾';
        font-size: 14px;
        font-weight: 900;
        color: #64748b;
        transition: transform 0.18s ease;
      }
      #aiSlideGenOverlay .ai-slide-gen-section[open] .ai-slide-gen-section-summary::after {
        transform: rotate(180deg);
      }
      #aiSlideGenOverlay .ai-slide-gen-section-title {
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
      }
      #aiSlideGenOverlay .ai-slide-gen-section-meta {
        font-size: 12px;
        color: #64748b;
        font-weight: 700;
      }
      #aiSlideGenOverlay .ai-slide-gen-section-body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 0 12px 12px;
      }
      #aiSlideGenOverlay .ai-slide-gen-main .ai-slide-gen-card {
        height: 100%;
        background: linear-gradient(180deg, #f8fbff 0%, #eef5ff 100%);
        border-color: #d8e4f4;
      }
      #aiSlideGenOverlay .ai-slide-gen-editor-shell {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 0;
        border: 1px solid #d5e2f3;
        border-radius: 16px;
        background: linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.9), 0 18px 40px rgba(59,130,246,0.08);
        overflow: hidden;
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-host {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        min-height: 44px;
        padding: 8px 10px;
        border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(180deg, #f8fafc 0%, #eef2ff 100%);
        position: sticky;
        top: 0;
        z-index: 2;
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-btn {
        min-width: 34px;
        height: 34px;
        padding: 0 10px;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        background: #fff;
        color: #0f172a;
        cursor: pointer;
        font-size: 14px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-btn:hover {
        border-color: #60a5fa;
        background: #eff6ff;
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-btn[data-ai-format="italic"] {
        font-style: italic;
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-btn[data-ai-format="underline"] {
        text-decoration: underline;
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-color {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      #aiSlideGenOverlay .ai-slide-gen-swatch {
        width: 26px;
        height: 26px;
        border-radius: 999px;
        border: 2px solid #cbd5e1;
        cursor: pointer;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.65);
      }
      #aiSlideGenOverlay .ai-slide-gen-swatch:hover {
        transform: translateY(-1px);
      }
      #aiSlideGenOverlay .ai-slide-gen-swatch.is-active {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37,99,235,0.18), inset 0 0 0 1px rgba(255,255,255,0.85);
      }
      #aiSlideGenOverlay .ai-slide-gen-toolbar-label {
        font-size: 12px;
        font-weight: 700;
        color: #64748b;
        margin-right: 2px;
      }
      #aiSlideGenOverlay .ai-slide-gen-input {
        box-sizing: border-box;
        width: 100%;
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        max-width: 100%;
        overflow: auto;
        padding: 20px 24px;
        background:
          linear-gradient(180deg, rgba(248,250,252,0.9), rgba(255,255,255,0.95)),
          repeating-linear-gradient(180deg, transparent 0, transparent 31px, rgba(148,163,184,0.1) 32px);
        font-size: 18px;
        line-height: 1.7;
        color: #0f172a;
        outline: none;
        white-space: pre-wrap;
        word-break: break-word;
        overflow-wrap: anywhere;
      }
      #aiSlideGenOverlay .ai-slide-gen-input.is-empty::before {
        content: attr(data-placeholder);
        color: #94a3b8;
        white-space: pre-line;
        pointer-events: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-inline-note {
        font-size: 12px;
        color: #64748b;
        line-height: 1.45;
      }
      #aiSlideGenOverlay .ai-slide-gen-micro {
        font-size: 11px;
        color: #64748b;
        line-height: 1.4;
      }
      #aiSlideGenOverlay .ai-slide-gen-toggle-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      #aiSlideGenOverlay .ai-slide-gen-toggle {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 10px;
        border: 1px solid #d1d5db;
        border-radius: 999px;
        background: #fff;
        font-size: 12px;
        font-weight: 600;
        color: #334155;
      }
      #aiSlideGenOverlay .ai-slide-gen-toggle input,
      #aiSlideGenOverlay .ai-slide-gen-type input {
        margin: 0;
      }
      #aiSlideGenOverlay .ai-slide-gen-guide details {
        border: 1px dashed #cbd5e1;
        border-radius: 10px;
        background: #fff;
        padding: 8px 10px;
      }
      #aiSlideGenOverlay .ai-slide-gen-guide summary {
        cursor: pointer;
        font-size: 12px;
        font-weight: 700;
        color: #334155;
        list-style: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-guide summary::-webkit-details-marker {
        display: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-guide-body {
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex: 1 1 auto;
        min-height: 0;
      }
      #aiSlideGenOverlay .ai-slide-gen-guide-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      #aiSlideGenOverlay .ai-slide-gen-guide-box {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
        min-height: 0;
        height: 150px;
        border: 1px solid #dbe2ea;
        border-radius: 10px;
        background: #f8fafc;
        color: #334155;
        padding: 10px 12px;
        font: inherit;
        font-size: 11px;
        line-height: 1.5;
        resize: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-copy-btn {
        border: 1px solid #cbd5e1;
        border-radius: 999px;
        background: #fff;
        color: #334155;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      #aiSlideGenOverlay .ai-slide-gen-copy-btn.ai-slide-gen-primary {
        background: #2563eb;
        border-color: #2563eb;
        color: #fff;
      }
      #aiSlideGenOverlay .ai-slide-gen-side-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 8px;
      }
      #aiSlideGenOverlay .ai-slide-gen-types {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }
      #aiSlideGenOverlay .ai-slide-gen-modes {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      #aiSlideGenOverlay .ai-slide-gen-mode {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        width: 100%;
        min-height: 92px;
        padding: 8px;
        border: 1px solid #d1d5db;
        border-radius: 10px;
        background: #fff;
        color: #334155;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        text-align: center;
        appearance: none;
        pointer-events: auto;
        outline: none;
        position: relative;
      }
      #aiSlideGenOverlay .ai-slide-gen-mode.is-active {
        border-color: #3b82f6;
        background: #dbeafe;
        box-shadow: inset 0 0 0 1px #1d4ed8;
      }
      #aiSlideGenOverlay .ai-slide-gen-mode:focus-visible {
        border-color: #1d4ed8;
        box-shadow: 0 0 0 3px rgba(37,99,235,0.16);
      }
      #aiSlideGenOverlay .ai-slide-gen-mode.is-disabled {
        opacity: 0.5;
      }
      #aiSlideGenOverlay .ai-slide-gen-mode-preview {
        width: 100%;
        height: 48px;
        border: 1px solid #d1d5db;
        border-radius: 7px;
        background: #fff;
        position: relative;
        overflow: hidden;
        pointer-events: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-mode-box {
        position: absolute;
        border: 1px dashed #cbd5e1;
        border-radius: 4px;
        background: rgba(241,245,249,0.9);
      }
      #aiSlideGenOverlay .ai-slide-gen-mode-box.media {
        background: rgba(219,234,254,0.9);
      }
      #aiSlideGenOverlay .ai-slide-gen-mode-label {
        line-height: 1.2;
        font-size: 11px;
      }
      #aiSlideGenOverlay .ai-slide-gen-type {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        min-height: 44px;
        padding: 8px 10px;
        border: 1px solid #d1d5db;
        border-radius: 10px;
        background: #fff;
        font-size: 12px;
        color: #334155;
        cursor: pointer;
        user-select: none;
      }
      #aiSlideGenOverlay .ai-slide-gen-type.is-checked {
        border-color: #93c5fd;
        background: #eff6ff;
      }
      #aiSlideGenOverlay .ai-slide-gen-type.is-active {
        box-shadow: inset 0 0 0 1px #2563eb;
      }
      #aiSlideGenOverlay .ai-slide-gen-count-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      #aiSlideGenOverlay .ai-slide-gen-count-row .form-input {
        max-width: 92px;
      }
      @media (max-width: 980px) {
        #aiSlideGenOverlay .ai-slide-gen-modal {
          width: min(96vw, calc(100vw - 16px));
          max-width: min(96vw, calc(100vw - 16px));
          height: min(96vh, calc(100vh - 10px));
        }
        #aiSlideGenOverlay .ai-slide-gen-layout {
          grid-template-columns: 1fr;
        }
        #aiSlideGenOverlay .ai-slide-gen-modes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        #aiSlideGenOverlay .ai-slide-gen-types { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function buildQuestionTypesHtml() {
    return AI_QUESTION_TYPE_OPTIONS.map((item) => `
      <label class="ai-slide-gen-type" data-aiq-help="${escapeHtml(item.help || '')}" data-aiq-type="${item.value}" title="${escapeHtml(item.help || '')}">
        <input type="checkbox" name="aiSlideGenQuestionType" value="${item.value}" ${DEFAULT_SELECTED_AI_QUESTION_TYPES.includes(item.value) ? 'checked' : ''}>
        <span>${item.label}</span>
      </label>
    `).join('');
  }

  function buildSlideModesHtml() {
    return AI_SLIDE_MODE_OPTIONS.map((item) => `
      <button type="button" class="ai-slide-gen-mode" data-ais-mode="${item.value}" onclick="window.AiSlideGenerator && window.AiSlideGenerator.selectSlideMode && window.AiSlideGenerator.selectSlideMode('${item.value}')">
        <span class="ai-slide-gen-mode-preview">${buildSlideModePreviewHtml(item.preview || item.value)}</span>
        <span class="ai-slide-gen-mode-label">${item.label}</span>
      </button>
    `).join('');
  }

  function buildTextSwatchesHtml() {
    return AI_TEXT_SWATCHES.map((color, index) => `
      <button type="button" class="ai-slide-gen-swatch ${index === 0 ? 'is-active' : ''}" data-ai-color="${color}" title="${color}" style="background:${color};"></button>
    `).join('');
  }

  function buildSlideModePreviewHtml(layoutId) {
    const key = String(layoutId || '').trim();
    const boxes = {
      textOnly: [
        '<span class="ai-slide-gen-mode-box" style="left:8%;top:20%;width:84%;height:56%;"></span>'
      ],
      twoCol: [
        '<span class="ai-slide-gen-mode-box" style="left:6%;top:18%;width:42%;height:64%;"></span>',
        '<span class="ai-slide-gen-mode-box media" style="left:52%;top:18%;width:42%;height:64%;"></span>'
      ],
      mediaTop: [
        '<span class="ai-slide-gen-mode-box media" style="left:8%;top:12%;width:84%;height:30%;"></span>',
        '<span class="ai-slide-gen-mode-box" style="left:8%;top:48%;width:84%;height:34%;"></span>'
      ],
      mediaLeft: [
        '<span class="ai-slide-gen-mode-box media" style="left:6%;top:18%;width:36%;height:64%;"></span>',
        '<span class="ai-slide-gen-mode-box" style="left:48%;top:18%;width:46%;height:64%;"></span>'
      ],
      pptGrid2x2: [
        '<span class="ai-slide-gen-mode-box" style="left:8%;top:12%;width:38%;height:28%;"></span>',
        '<span class="ai-slide-gen-mode-box" style="left:54%;top:12%;width:38%;height:28%;"></span>',
        '<span class="ai-slide-gen-mode-box" style="left:8%;top:50%;width:38%;height:28%;"></span>',
        '<span class="ai-slide-gen-mode-box" style="left:54%;top:50%;width:38%;height:28%;"></span>'
      ],
      pptText2Media: [
        '<span class="ai-slide-gen-mode-box" style="left:6%;top:14%;width:42%;height:66%;"></span>',
        '<span class="ai-slide-gen-mode-box media" style="left:54%;top:14%;width:38%;height:28%;"></span>',
        '<span class="ai-slide-gen-mode-box media" style="left:54%;top:52%;width:38%;height:28%;"></span>'
      ],
      mediaOnly: [
        '<span class="ai-slide-gen-mode-box media" style="left:8%;top:16%;width:84%;height:62%;"></span>'
      ]
    };
    return (boxes[key] || boxes.textOnly).join('');
  }

  function getSelectedQuestionTypes(root) {
    const source = root && typeof root.querySelectorAll === 'function' ? root : document;
    const checked = Array.from(source.querySelectorAll('input[name="aiSlideGenQuestionType"]:checked'));
    const values = checked
      .map((el) => String(el.value || '').trim().toLowerCase())
      .filter(Boolean);
    return Array.from(new Set(values));
  }

  function createLocalId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function toHtmlText(text, makeBold) {
    const safe = escapeHtml(String(text ?? '')).replace(/[\r\n]+/g, ' ').trim();
    if (!safe) return makeBold ? '<b>Nội dung câu hỏi</b>' : 'Nội dung câu hỏi';
    return makeBold ? `<b>${safe}</b>` : safe;
  }

  function normalizeOptionLines(options) {
    if (Array.isArray(options)) {
      return options.map(item => String(item ?? '').trim()).filter(Boolean);
    }
    return String(options ?? '')
      .split(/\r?\n/)
      .map(item => item.trim())
      .filter(Boolean);
  }

  function clampIndex(value, maxExclusive) {
    const n = Math.trunc(Number(value));
    if (!Number.isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n >= maxExclusive) return Math.max(0, maxExclusive - 1);
    return n;
  }

  function normalizeAnswerIndices(answer, maxExclusive) {
    const arr = Array.isArray(answer)
      ? answer
      : (typeof answer === 'string' ? answer.split(/[\s,;]+/) : [answer]);
    const out = [];
    for (const item of arr) {
      const n = Math.trunc(Number(item));
      if (!Number.isFinite(n)) continue;
      if (n < 0 || n >= maxExclusive) continue;
      out.push(n);
    }
    return Array.from(new Set(out));
  }

  function getBooleanAnswerIndex(answer) {
    if (answer === false) return 1;
    if (answer === true) return 0;
    const raw = String(answer ?? '').trim().toLowerCase();
    if (!raw) return 0;
    if (raw === '1' || raw === 'false' || raw === 'sai') return 1;
    if (raw === '0' || raw === 'true' || raw === 'đúng' || raw === 'dung') return 0;
    return 0;
  }

  function pickPromptFontSize(text, fallback) {
    const len = String(text ?? '').trim().length;
    if (!len) return fallback;
    if (len > 260) return 44;
    if (len > 200) return 50;
    if (len > 150) return 58;
    if (len > 110) return 68;
    if (len > 80) return 80;
    return fallback;
  }

  function pickOptionFontSize(options, fallback, columns) {
    const longest = options.reduce((max, item) => Math.max(max, String(item ?? '').trim().length), 0);
    if ((columns || 2) === 1) {
      if (longest > 140) return 30;
      if (longest > 110) return 34;
      if (longest > 80) return 40;
      if (longest > 56) return 46;
      return Math.min(fallback, 54);
    }
    if (longest > 90) return 28;
    if (longest > 68) return 34;
    if (longest > 48) return 40;
    if (longest > 34) return 46;
    return Math.min(fallback, 54);
  }

  function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function estimateTextLines(text, width, fontSize) {
    const raw = String(text ?? '').replace(/<br\s*\/?>/gi, '\n');
    const lines = raw.split(/\n+/).map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!lines.length) return 1;
    const charsPerLine = Math.max(10, Math.floor((Number(width) || 0) / Math.max(10, (Number(fontSize) || 16) * 0.58)));
    return lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  }

  function pickOptionColumnCount(options, type) {
    if (type === 'boolean') return 2;
    const total = options.reduce((sum, item) => sum + String(item ?? '').trim().length, 0);
    const longest = options.reduce((max, item) => Math.max(max, String(item ?? '').trim().length), 0);
    if (options.length > 4) return 1;
    if (longest > 56) return 1;
    if (total > 180) return 1;
    return 2;
  }

  function buildPromptLayoutMetrics(text, fontSize, width, limits) {
    const lines = estimateTextLines(text, width, fontSize);
    const minHeight = limits?.minHeight || 220;
    const maxHeight = limits?.maxHeight || 640;
    const height = clampNumber(Math.ceil(lines * fontSize * 1.22) + 70, minHeight, maxHeight);
    return { lines, height };
  }

  function buildOptionLayoutMetrics(options, type, columns) {
    const gap = 24;
    const availableWidth = 1760;
    const colCount = Math.max(1, columns || 1);
    const optionWidth = Math.floor((availableWidth - gap * (colCount - 1)) / colCount);
    const fontSize = pickOptionFontSize(options, 54, colCount);
    const minThreeLineHeight = Math.ceil(3 * fontSize * 1.32) + 40;
    const heights = options.map((option) => {
      const textWidth = Math.max(200, optionWidth - (type === 'boolean' ? 40 : 100));
      const lines = estimateTextLines(option, textWidth, fontSize);
      return clampNumber(Math.ceil(lines * fontSize * 1.32) + 40, minThreeLineHeight, 260);
    });
    const rowHeights = [];
    for (let i = 0; i < heights.length; i += colCount) {
      rowHeights.push(Math.max(...heights.slice(i, i + colCount)));
    }
    return { gap, colCount, optionWidth, fontSize, heights, rowHeights };
  }

  function createBaseDesign(stageHeight) {
    return {
      version: 1,
      stage: { width: DEFAULT_STAGE.width, height: stageHeight || DEFAULT_STAGE.height },
      safeArea: { top: DEFAULT_SAFE_AREA.top, bottom: DEFAULT_SAFE_AREA.bottom },
      background: { color: '#ffffff' },
      pages: [{ id: createLocalId('page'), name: '', elements: [] }],
      activePage: 0
    };
  }

  function buildBundleQuestionSlide(slide) {
    const type = String(slide?.type || 'choice').trim().toLowerCase();
    const rawText = String(slide?.text || slide?.question || '').trim() || 'Nội dung câu hỏi';
    const options = type === 'boolean'
      ? ['Đúng', 'Sai']
      : normalizeOptionLines(slide?.options);

    if (options.length < 2) return slide;

    const optionColumns = pickOptionColumnCount(options, type);
    const promptFontSize = pickPromptFontSize(rawText, 92);
    const promptMetrics = buildPromptLayoutMetrics(rawText, promptFontSize, 1600, {
      minHeight: 220,
      maxHeight: 620
    });
    const optionMetrics = buildOptionLayoutMetrics(options, type, optionColumns);
    const optionTop = 80 + promptMetrics.height + 36;
    const optionAreaHeight = optionMetrics.rowHeights.reduce((sum, item) => sum + item, 0)
      + Math.max(0, optionMetrics.rowHeights.length - 1) * optionMetrics.gap;
    const stageHeight = Math.max(PROMPT_FULL_STAGE_HEIGHT, optionTop + optionAreaHeight + 100);

    const design = createBaseDesign(stageHeight);
    const page = design.pages[0];
    const bundleId = createLocalId('qb');
    const correctSet = type === 'multiple'
      ? new Set(normalizeAnswerIndices(slide?.answer, options.length))
      : new Set([type === 'boolean'
        ? getBooleanAnswerIndex(slide?.answer)
        : clampIndex(slide?.answer, options.length)]);

    page.elements.push({
      id: createLocalId('text'),
      type: 'text',
      x: 80,
      y: 80,
      w: 1760,
      h: promptMetrics.height,
      rotate: 0,
      z: 1,
      locked: false,
      style: {
        stroke: '#cbd5e1',
        strokeWidth: 0,
        fontSize: promptFontSize,
        color: '#0f172a',
        align: 'center',
        vAlign: 'center',
        bg: 'transparent',
        _qRole: 'prompt',
        _qType: type,
        _qLayout: 'prompt-full'
      },
      html: toHtmlText(rawText, true),
      animations: [],
      bundleId
    });

    page.elements.push({
      id: createLocalId('image'),
      type: 'image',
      x: 80,
      y: 80,
      w: 10,
      h: 10,
      rotate: 0,
      z: 2,
      locked: false,
      style: {
        stroke: '#cbd5e1',
        strokeWidth: 1,
        fontSize: 60,
        color: '#0f172a',
        bg: '#f1f5f9',
        _qRole: 'media'
      },
      url: String(slide?.url || ''),
      objectFit: 'contain',
      animations: [],
      bundleId
    });

    options.forEach((option, index) => {
      const isCorrect = correctSet.has(index);
      const isBoolean = type === 'boolean';
      const label = isBoolean ? option : (QUESTION_LABELS[index] || String(index + 1));
      const labelColor = isBoolean ? (index === 0 ? '#10b981' : '#ef4444') : (QUESTION_COLORS[index] || '#3b82f6');
      const row = Math.floor(index / optionMetrics.colCount);
      const col = index % optionMetrics.colCount;
      const rowOffset = optionMetrics.rowHeights.slice(0, row).reduce((sum, item) => sum + item, 0) + row * optionMetrics.gap;
      const optionHeight = optionMetrics.heights[index] || optionMetrics.rowHeights[row] || 120;
      page.elements.push({
        id: createLocalId('text'),
        type: 'text',
        x: 80 + col * (optionMetrics.optionWidth + optionMetrics.gap),
        y: optionTop + rowOffset,
        w: optionMetrics.optionWidth,
        h: optionHeight,
        rotate: 0,
        z: 3 + index,
        locked: false,
        style: Object.assign({
          fontSize: optionMetrics.fontSize,
          color: '#1e293b',
          align: isBoolean ? 'center' : 'left',
          vAlign: 'center',
          _qRole: 'option',
          _qIdx: index,
          _qLabel: label,
          _qCorrect: isCorrect
        }, isCorrect ? STYLE_CORRECT : STYLE_NORMAL),
        html: isBoolean
          ? `<div style="display:flex;align-items:center;justify-content:center;height:100%;font-weight:900;color:${labelColor};">${escapeHtml(label)}</div>`
          : `<div style="display:flex;align-items:flex-start;gap:12px;text-align:left;line-height:1.3;"><span style="font-weight:900;color:${labelColor};flex:0 0 auto;">${escapeHtml(label)}.</span><span style="flex:1 1 auto;min-width:0;">${toHtmlText(option, false)}</span></div>`,
        animations: [],
        bundleId
      });
    });

    return {
      type: 'info',
      id: slide?.id || (typeof generateSlideId === 'function' ? generateSlideId() : createLocalId('slide')),
      parentMasterId: slide?.parentMasterId,
      design
    };
  }

  function buildQuestionElementSlide(slide) {
    const type = String(slide?.type || '').trim().toLowerCase();
    const promptText = QUESTION_TEXT_IN_ELEMENT_TYPES.has(type)
      ? String(slide?.content || '').trim()
      : (String(slide?.text || slide?.question || '').trim() || 'Nội dung câu hỏi');
    const q = Object.assign({}, slide);

    const promptFontSize = pickPromptFontSize(promptText, 84);
    const promptMetrics = buildPromptLayoutMetrics(promptText, promptFontSize, 1600, {
      minHeight: 170,
      maxHeight: 320
    });
    const questionY = 80 + promptMetrics.height + 40;
    const stageHeight = Math.max(DEFAULT_STAGE.height, questionY + 700 + 80);

    const design = createBaseDesign(stageHeight);
    const page = design.pages[0];
    const bundleId = createLocalId('qb');

    page.elements.push({
      id: createLocalId('text'),
      type: 'text',
      x: 80,
      y: 80,
      w: 1760,
      h: promptMetrics.height,
      rotate: 0,
      z: 1,
      locked: false,
      style: {
        stroke: '#cbd5e1',
        strokeWidth: 0,
        fontSize: promptFontSize,
        color: '#0f172a',
        align: 'center',
        bg: 'transparent',
        _qRole: 'prompt',
        _qType: type
      },
      html: toHtmlText(promptText || 'Nội dung câu hỏi', true),
      animations: [],
      bundleId
    });

    page.elements.push({
      id: createLocalId('question'),
      type: 'question',
      x: 80,
      y: questionY,
      w: 1760,
      h: stageHeight - questionY - 80,
      rotate: 0,
      z: 2,
      locked: false,
      style: {
        stroke: '#334155',
        strokeWidth: 2,
        fontSize: 60,
        color: '#0f172a',
        bg: '#ffffff'
      },
      q,
      animations: [],
      bundleId
    });

    return {
      type: 'info',
      id: slide?.id || (typeof generateSlideId === 'function' ? generateSlideId() : createLocalId('slide')),
      parentMasterId: slide?.parentMasterId,
      design
    };
  }

  function splitOptionLines(value) {
    return String(value ?? '')
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function splitAnswerWords(value) {
    return String(value ?? '')
      .split(/\s*,\s*/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function splitPairLines(value) {
    // Chuyển đổi format `left_right` thành chuỗi ghép nối
    const lines = String(value ?? '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    return lines.map(line => {
      // Nếu chứa delimiter (|, =, ->, =>, :), giữ nguyên
      if (/\s*(?:\||=|->|=>|:)\s*/.test(line)) return line;
      // Nếu chứa underscore _xxx, giữ nguyên (left_right format)
      if (/_/.test(line)) return line;
      // Mặc định return nguyên
      return line;
    });
  }

  function buildFillBlankPromptHtml(question, answer) {
    const rawQuestion = String(question || '').trim();
    const rawAnswer = splitAnswerWords(answer);
    if (!rawQuestion) return '<b>Nội dung câu hỏi</b>';
    let idx = 0;
    const replaced = rawQuestion.replace(/_{2,}/g, () => {
      const ans = rawAnswer[idx] || '';
      const html = `<span class="fb-blank" data-fb-idx="${idx}" data-fb-answer="${escapeHtml(ans)}">____</span>`;
      idx += 1;
      return html;
    });
    return replaced;
  }

  function hasLatestQuestionInsertApi() {
    const si = (typeof window !== 'undefined') ? window.SlideInfor : null;
    const qi = si && si._questionInsert;
    return !!(qi && typeof qi.choice === 'function' && typeof qi.boolean === 'function' && typeof qi.sort === 'function' && typeof qi.fillblank === 'function' && typeof qi.other === 'function');
  }

  async function ensureLatestQuestionInsertApiLoaded() {
    if (hasLatestQuestionInsertApi()) return true;
    if (typeof document === 'undefined' || typeof window === 'undefined') return false;
    if (!window.SlideInfor) return false;

    const scriptId = 'aiSlideGenLatestQuestionInsert';
    const existing = document.getElementById(scriptId);
    if (existing) {
      await new Promise((resolve) => {
        if (hasLatestQuestionInsertApi()) return resolve();
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => resolve(), { once: true });
        setTimeout(resolve, 1500);
      });
      return hasLatestQuestionInsertApi();
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = '/modules/slide-infor-tools/insert/add-question-form.js';
    await new Promise((resolve) => {
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.appendChild(script);
      setTimeout(resolve, 2000);
    });
    return hasLatestQuestionInsertApi();
  }

  function createLatestInsertContext(page) {
    const design = page && typeof page === 'object' ? page : { elements: [] };
    if (!Array.isArray(design.elements)) design.elements = [];
    return {
      design,
      add(kind, opts) {
        const box = opts && opts.box ? opts.box : {};
        const el = {
          id: createLocalId(kind || 'el'),
          type: kind,
          x: Number(box.x) || 80,
          y: Number(box.y) || 80,
          w: Math.max(10, Number(box.w) || 420),
          h: Math.max(10, Number(box.h) || 220),
          rotate: Number(box.rotate) || 0,
          z: design.elements.length,
          locked: false,
          style: { stroke: '#cbd5e1', strokeWidth: 1, fontSize: 60, color: '#0f172a' },
          animations: []
        };
        if (kind === 'text') {
          el.style.strokeWidth = 0;
          el.html = '';
        } else if (kind === 'image') {
          el.url = String(opts?.url || '');
          el.objectFit = 'contain';
          el.style.bg = '#f1f5f9';
        } else if (kind === 'question') {
          const qtype = String(opts?.questionType || opts?.qtype || 'choice');
          const mk = (typeof window !== 'undefined' && window.SlideInfor && typeof window.SlideInfor.defaultQuestionForType === 'function')
            ? window.SlideInfor.defaultQuestionForType
            : ((t) => ({ type: t || 'choice', text: 'Nội dung câu hỏi' }));
          el.q = mk(qtype);
          el.questionType = qtype;
          el.style.bg = '#ffffff';
          el.style.stroke = '#334155';
          el.style.strokeWidth = 2;
        }
        design.elements.push(el);
        return el.id;
      },
      notifyUiChanged() {}
    };
  }

  function buildQuestionSlideWithLatestSystem(slide) {
    const type = String(slide?.type || '').trim().toLowerCase();
    if (!type || type === 'content' || type === 'info' || type === 'masterinfor') return slide;
    if (!hasLatestQuestionInsertApi()) return null;

    const design = createBaseDesign(DEFAULT_STAGE.height);
    const page = design.pages[0];
    const ctx = createLatestInsertContext(page);
    const insert = window.SlideInfor._questionInsert;

    try {
      if (type === 'choice' || type === 'multiple') insert.choice(ctx, type, true);
      else if (type === 'boolean') insert.boolean(ctx, true);
      else if (type === 'sort') insert.sort(ctx, true);
      else if (type === 'fillblank' || type === 'fill') insert.fillblank(ctx, true);
      else if (type === 'ghepnoi') insert.ghepnoi(ctx, true);
      else insert.other(ctx, type, true);
    } catch (_) {
      return null;
    }

    const promptEl = page.elements.find((el) => el && el.type === 'text' && el.style?._qRole === 'prompt') || null;
    const optionEls = page.elements
      .filter((el) => el && el.type === 'text' && el.style?._qRole === 'option')
      .sort((a, b) => (a.style?._qIdx || 0) - (b.style?._qIdx || 0));
    const questionEl = page.elements.find((el) => el && el.type === 'question') || null;

    const rawText = String(slide?.text || slide?.question || '').trim() || 'Nội dung câu hỏi';
    if (promptEl) {
      if (type === 'fillblank' || type === 'fill') {
        promptEl.html = buildFillBlankPromptHtml(rawText, slide?.answer);
        promptEl.style._qType = 'fillblank';
        promptEl.style._qData = Object.assign({}, promptEl.style._qData || {}, { mode: 'select', distractors: [] });
      } else {
        promptEl.html = toHtmlText(rawText, true);
      }
    }

    if (type === 'choice' || type === 'multiple') {
      const optionTexts = splitOptionLines(slide?.options);
      const correctSet = new Set(type === 'multiple'
        ? normalizeAnswerIndices(slide?.answer, optionEls.length)
        : [clampIndex(slide?.answer, optionEls.length)]);
      optionEls.forEach((el, idx) => {
        const lbl = QUESTION_LABELS[idx] || String(idx + 1);
        const clr = QUESTION_COLORS[idx] || '#3b82f6';
        const txt = optionTexts[idx] || `Đáp án ${lbl}`;
        el.html = `<div style="display:flex;align-items:center;gap:0;"><span style="font-weight:900;color:${clr};flex-shrink:0;">${escapeHtml(lbl)}.</span><span style="flex:1;"> ${escapeHtml(txt)}</span></div>`;
        el.style._qCorrect = correctSet.has(idx);
      });
      if (questionEl?.q) {
        questionEl.q.type = type;
        questionEl.q.text = rawText;
        questionEl.q.options = optionTexts;
        questionEl.q.answer = type === 'multiple' ? Array.from(correctSet) : (Array.from(correctSet)[0] ?? 0);
      }
    } else if (type === 'boolean') {
      const correctIdx = getBooleanAnswerIndex(slide?.answer);
      optionEls.forEach((el, idx) => {
        el.style._qCorrect = idx === correctIdx;
      });
      if (questionEl?.q) {
        questionEl.q.type = 'boolean';
        questionEl.q.text = rawText;
        questionEl.q.answer = correctIdx === 0;
      }
    } else if (type === 'sort') {
      const items = splitOptionLines(slide?.answer || slide?.options);
      optionEls.forEach((el, idx) => {
        const lbl = String(idx + 1);
        const clr = QUESTION_COLORS[idx] || '#3b82f6';
        const txt = items[idx] || `Mục ${lbl}`;
        el.html = `<div style="display:flex;align-items:center;gap:0;"><span style="font-weight:900;color:${clr};flex-shrink:0;">${escapeHtml(lbl)}.</span><span style="flex:1;"> ${escapeHtml(txt)}</span></div>`;
      });
      if (questionEl?.q) {
        questionEl.q.type = 'sort';
        questionEl.q.text = rawText;
        questionEl.q.options = items;
        questionEl.q.answer = items.join('\n');
      }
    } else if (type === 'ghepnoi') {
      const pairs = splitPairLines(slide?.answer);
      const leftItems = pairs.map(p => p.split(/[_=|→=>:]/).shift());
      const rightItems = pairs.map(p => p.split(/[_=|→=>:]/).pop());
      
      optionEls.forEach((el, idx) => {
        if (idx < leftItems.length) {
          el.html = `<div style="display:flex;align-items:center;gap:0;"><span style="font-weight:900;color:#3b82f6;flex-shrink:0;">${escapeHtml(String(idx + 1))}.</span><span style="flex:1;"> ${escapeHtml(leftItems[idx])}</span></div>`;
          el.style._qSide = 'left';
        } else if (idx - leftItems.length < rightItems.length) {
          const rIdx = idx - leftItems.length;
          const letter = String.fromCharCode(65 + rIdx);
          el.html = `<div style="display:flex;align-items:center;gap:0;"><span style="font-weight:900;color:#f59e0b;flex-shrink:0;">${escapeHtml(letter)}.</span><span style="flex:1;"> ${escapeHtml(rightItems[rIdx])}</span></div>`;
          el.style._qSide = 'right';
        }
      });
      
      if (questionEl?.q) {
        questionEl.q.type = 'ghepnoi';
        questionEl.q.text = rawText;
        questionEl.q.left = leftItems;
        questionEl.q.right = rightItems;
        questionEl.q.answer = pairs.join('\n');
      }
    } else {
      if (questionEl) {
        const mk = (typeof window !== 'undefined' && window.SlideInfor && typeof window.SlideInfor.defaultQuestionForType === 'function')
          ? window.SlideInfor.defaultQuestionForType
          : ((t) => ({ type: t || 'choice', text: '' }));
        const q = Object.assign({}, mk(type), slide || {}, { type });
        q.text = rawText;
        if (type === 'fill') q.type = 'fillblank';
        questionEl.q = q;
        questionEl.questionType = q.type;
      }
    }

    return {
      type: 'info',
      id: slide?.id || (typeof generateSlideId === 'function' ? generateSlideId() : createLocalId('slide')),
      parentMasterId: slide?.parentMasterId,
      design
    };
  }

  function convertQuestionSlideForModernEditor(slide) {
    if (!slide || typeof slide !== 'object') return slide;
    if (slide.__aiStructured) {
      const plain = Object.assign({}, slide);
      try { delete plain.__aiStructured; } catch (_) { plain.__aiStructured = undefined; }
      const viaLatestStructured = buildQuestionSlideWithLatestSystem(plain);
      return viaLatestStructured || plain;
    }
    const type = String(slide.type || '').trim().toLowerCase();
    if (!type || type === 'content' || type === 'info' || type === 'masterinfor') return slide;
    const viaLatest = buildQuestionSlideWithLatestSystem(slide);
    if (viaLatest) return viaLatest;
    if (QUESTION_BUNDLE_TYPES.has(type)) return buildBundleQuestionSlide(slide);
    return buildQuestionElementSlide(slide);
  }

  function normalizeSlidesForInsert(newSlides) {
    return (Array.isArray(newSlides) ? newSlides : []).map(convertQuestionSlideForModernEditor);
  }

  function insertSlidesAfterCurrent(newSlides) {
    const items = normalizeSlidesForInsert(newSlides).filter(x => x && typeof x === 'object');
    if (!items.length) return { inserted: 0, atIndex: -1 };

    ensureSlideIdsForInsert(items);

    let insertAt = -1;
    if (typeof currentSlideIndex === 'number' && currentSlideIndex >= 0 && currentSlideIndex < slides.length) {
      insertAt = currentSlideIndex + 1;
      slides.splice(insertAt, 0, ...items);
    } else {
      insertAt = slides.length;
      slides.push(...items);
    }

    try {
      if (typeof selectSlide === 'function') selectSlide(insertAt);
    } catch (_) {
      try { renderSlidesList(); } catch (_) {}
      try { renderEditor(); } catch (_) {}
      try { renderPreview(); } catch (_) {}
    }

    try { isDirty = true; } catch (_) {}

    return { inserted: items.length, atIndex: insertAt };
  }

  function ensureUi() {
    if (document.getElementById('aiSlideGenOverlay')) return;
    ensureUiStyles();

    const overlay = document.createElement('div');
    overlay.id = 'aiSlideGenOverlay';
    overlay.className = 'saveas-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `
      <div class="saveas-modal ai-slide-gen-modal" role="dialog" aria-modal="true" aria-labelledby="aiSlideGenTitle" style="display:flex;flex-direction:column;">
        <div class="saveas-header">
          <div class="saveas-title" id="aiSlideGenTitle">🤖 AI (cơ bản) - Tạo slide & câu hỏi</div>
        </div>
        <div class="saveas-body" style="overflow:hidden;min-height:0;">
          <div class="ai-slide-gen-layout">
            <div class="ai-slide-gen-main">
              <div class="ai-slide-gen-card" style="display:flex;flex-direction:column;gap:10px;min-height:0;">
                <div style="font-size:14px;font-weight:800;color:#334155;">Nhập</div>
                <div class="ai-slide-gen-editor-shell">
                  <div id="aiSlideGenInputToolbar" class="ai-slide-gen-toolbar-host" aria-label="Công cụ định dạng">
                    <span class="ai-slide-gen-toolbar-label">Định dạng</span>
                    <button type="button" class="ai-slide-gen-toolbar-btn" data-ai-format="bold" title="Đậm"><strong>B</strong></button>
                    <button type="button" class="ai-slide-gen-toolbar-btn" data-ai-format="italic" title="Nghiêng">I</button>
                    <button type="button" class="ai-slide-gen-toolbar-btn" data-ai-format="underline" title="Gạch chân">U</button>
                    <div class="ai-slide-gen-toolbar-color" id="aiSlideGenTextColor" aria-label="Màu chữ">${buildTextSwatchesHtml()}</div>
                  </div>
                  <div class="form-textarea ai-slide-gen-input is-empty" id="aiSlideGenInput" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true" data-placeholder="Dán bài hoặc nhập yêu cầu ngắn...\n\nQ: Câu hỏi?\nA. ...\nB. ...\nĐáp án: B"></div>
                </div>
                <div class="ai-slide-gen-inline-note">Bạn có thể thêm liên tiếp từng câu, từng slide mà không cần đóng popup.</div>
              </div>
            </div>

            <div class="ai-slide-gen-side">
              <details class="ai-slide-gen-section">
                <summary class="ai-slide-gen-section-summary">
                  <span class="ai-slide-gen-section-title">Loại slide</span>
                  <span class="ai-slide-gen-section-meta" id="aiSlideGenSlideModeName">Tiêu đề + nội dung</span>
                </summary>
                <div class="ai-slide-gen-section-body">
                  <div id="aiSlideGenSlideModes" class="ai-slide-gen-modes">
                    ${buildSlideModesHtml()}
                  </div>
                </div>
              </details>

              <details class="ai-slide-gen-section">
                <summary class="ai-slide-gen-section-summary">
                  <span class="ai-slide-gen-section-title">Loại câu hỏi</span>
                  <span class="ai-slide-gen-section-meta">7 loại câu hỏi</span>
                </summary>
                <div class="ai-slide-gen-section-body">
                  <div id="aiSlideGenTypeHelp" class="ai-slide-gen-inline-note">${DEFAULT_QUESTION_TYPE_HELP}</div>
                  <div id="aiSlideGenQuestionTypes" class="ai-slide-gen-types">
                    ${buildQuestionTypesHtml()}
                  </div>
                </div>
              </details>

              <details class="ai-slide-gen-section ai-slide-gen-guide">
                <summary class="ai-slide-gen-section-summary">
                  <span class="ai-slide-gen-section-title">Mẫu sao chép</span>
                  <span class="ai-slide-gen-section-meta" id="aiSlideGenGuideName">Trắc nghiệm (1 đáp án)</span>
                </summary>
                <div class="ai-slide-gen-section-body">
                  <div class="ai-slide-gen-guide-head">
                    <div class="ai-slide-gen-inline-note">Mẫu nhập nhanh cho phần đang chọn</div>
                    <button type="button" id="aiSlideGenCopyGuide" class="ai-slide-gen-copy-btn">Sao chép</button>
                  </div>
                  <div class="ai-slide-gen-guide-body">
                    <textarea id="aiSlideGenGuideBox" class="ai-slide-gen-guide-box" rows="10" readonly></textarea>
                  </div>
                </div>
              </details>
            </div>
          </div>
        </div>
        <div class="saveas-foot">
          <button class="btn btn-modal-cancel" type="button" id="aiSlideGenCancel">Đóng</button>
          <button class="btn btn-save" type="button" id="aiSlideGenInsert">Thêm vào slide</button>
          <button class="btn btn-save" type="button" id="aiSlideGenRun">Tạo & đóng</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const slideModes = overlay.querySelector('#aiSlideGenSlideModes');
    const typeList = overlay.querySelector('#aiSlideGenQuestionTypes');
    const copyGuideButton = overlay.querySelector('#aiSlideGenCopyGuide');
    const insertButton = overlay.querySelector('#aiSlideGenInsert');
    const inputEditor = overlay.querySelector('#aiSlideGenInput');
    const inputToolbar = overlay.querySelector('#aiSlideGenInputToolbar');
    const textColorInput = overlay.querySelector('#aiSlideGenTextColor');
    const sections = Array.from(overlay.querySelectorAll('.ai-slide-gen-section'));

    sections.forEach((section) => {
      section.addEventListener('toggle', () => {
        if (!section.open) return;
        sections.forEach((other) => {
          if (other !== section) other.open = false;
        });
      });
    });

    if (sections[0]) sections[0].open = true;

    setSelectedSlideMode(overlay, DEFAULT_AI_SLIDE_MODE);

    inputToolbar?.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('[data-ai-format]');
      if (btn) e.preventDefault();
      saveAiInputSelection(overlay);
    });
    inputToolbar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ai-format]');
      if (!btn) return;
      runAiInputFormat(overlay, btn.getAttribute('data-ai-format'));
    });
    textColorInput?.addEventListener('pointerdown', (e) => {
      const swatch = e.target.closest('[data-ai-color]');
      if (swatch) e.preventDefault();
      saveAiInputSelection(overlay);
    });
    textColorInput?.addEventListener('click', (e) => {
      const swatch = e.target.closest('[data-ai-color]');
      if (!swatch || !textColorInput.contains(swatch)) return;
      const color = String(swatch.getAttribute('data-ai-color') || '').trim();
      if (!color) return;
      textColorInput.querySelectorAll('[data-ai-color]').forEach((item) => item.classList.toggle('is-active', item === swatch));
      runAiInputFormat(overlay, 'foreColor', color);
    });
    inputEditor?.addEventListener('focus', () => openAiInputToolbar(overlay));
    inputEditor?.addEventListener('mouseup', () => openAiInputToolbar(overlay));
    inputEditor?.addEventListener('keyup', () => openAiInputToolbar(overlay));
    inputEditor?.addEventListener('input', () => syncInputEmptyState(overlay));
    inputEditor?.addEventListener('paste', () => {
      setTimeout(() => {
        syncInputEmptyState(overlay);
        openAiInputToolbar(overlay);
      }, 0);
    });

    typeList?.addEventListener('mouseover', (e) => {
      const label = e.target.closest('[data-aiq-type]');
      if (!label || !typeList.contains(label)) return;
      syncGuidePreview(overlay, label.getAttribute('data-aiq-type'));
    });

    typeList?.addEventListener('mouseout', (e) => {
      if (typeList.contains(e.relatedTarget)) return;
      syncGuidePreview(overlay);
    });

    typeList?.addEventListener('focusin', (e) => {
      const label = e.target.closest('[data-aiq-type]');
      if (!label || !typeList.contains(label)) return;
      syncGuidePreview(overlay, label.getAttribute('data-aiq-type'));
    });

    typeList?.addEventListener('focusout', (e) => {
      if (typeList.contains(e.relatedTarget)) return;
      syncGuidePreview(overlay);
    });

    typeList?.addEventListener('change', (e) => {
      const label = e.target.closest('[data-aiq-type]');
      syncGuidePreview(overlay, label?.getAttribute('data-aiq-type'));
    });

    typeList?.addEventListener('click', (e) => {
      const label = e.target.closest('[data-aiq-type]');
      if (!label || !typeList.contains(label)) return;
      syncGuidePreview(overlay, label.getAttribute('data-aiq-type'));
    });

    copyGuideButton?.addEventListener('click', async () => {
      const guideBox = overlay.querySelector('#aiSlideGenGuideBox');
      const text = String(guideBox?.value || '').trim();
      if (!text) return;
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (_) {}
      if (!copied && guideBox) {
        guideBox.focus();
        guideBox.select();
        try { copied = document.execCommand('copy'); } catch (_) {}
      }
      try {
        if (typeof showToast === 'function') showToast(copied ? 'Đã sao chép mẫu nhập' : 'Không sao chép được mẫu nhập');
      } catch (_) {}
    });

    syncGuidePreview(overlay, DEFAULT_GUIDE_TYPE);
    syncSlideModeChips(overlay);
    syncInputEmptyState(overlay);

    const close = () => Api.close();
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    overlay.querySelector('#aiSlideGenCancel')?.addEventListener('click', close);

    const runGenerate = async (closeOnSuccess) => {
      try { await ensureLatestQuestionInsertApiLoaded(); } catch (_) {}
      const input = getAiInputText(overlay);
      const inputHtml = getAiInputHtml(overlay);
      if (!input) {
        alert('Hãy nhập nội dung trước.');
        return;
      }

      const autoCount = DEFAULT_AUTO_QUESTION_COUNT;
      const questionTypes = getSelectedQuestionTypes(overlay);
      const makeContent = shouldAutoCreateContentSlide(input, questionTypes);
      const selectedSlideMode = getSelectedSlideMode(overlay);
      const makeQuestions = questionTypes.length > 0;

      if (!makeContent && !makeQuestions) {
        alert('Hãy chọn ít nhất 1 mục cần tạo.');
        return;
      }

      const structuredSlides = parseStructuredAiResponse(input, {
        layoutId: selectedSlideMode,
        questionTypes,
        makeContent,
        makeQuestions
      });
      if (structuredSlides.length) {
        const result = insertSlidesAfterCurrent(structuredSlides);
        try {
          if (typeof showToast === 'function') showToast(`Đã chèn ${result.inserted} slide từ mẫu AI`);
        } catch (_) {}
        if (closeOnSuccess) close();
        return;
      }

      const looseSlides = parseUnlabeledAiResponse(input, {
        layoutId: selectedSlideMode,
        questionTypes,
        makeContent,
        makeQuestions
      });
      if (looseSlides.length) {
        const result = insertSlidesAfterCurrent(looseSlides);
        try {
          if (typeof showToast === 'function') showToast(`Đã chèn ${result.inserted} slide từ nội dung AI`);
        } catch (_) {}
        if (closeOnSuccess) close();
        return;
      }

      const runLocal = () => {
        const slidesToInsert = [];
        const allowsChoice = questionTypes.includes('choice');
        const allowsMultiple = questionTypes.includes('multiple');
        let primarySlide = null;

        if (makeContent) {
          primarySlide = buildPrimarySlideFromRaw(input, selectedSlideMode, inputHtml);
          slidesToInsert.push(primarySlide);
        }

        if (makeQuestions) {
          if (allowsChoice || allowsMultiple) {
            // 1) Explicit Q/A blocks
            const explicit = parseExplicitQaBlocks(input, questionTypes);
            slidesToInsert.push(...explicit);

            // 2) Auto MCQ from bullet statements (if requested)
            if (allowsChoice && autoCount > 0) {
              const statements = extractBulletStatements(input);
              const autoQ = buildAutoMcqFromStatements(statements, autoCount);
              slidesToInsert.push(...autoQ);
            }
          }
        }

        if (!slidesToInsert.length) {
          if (makeQuestions && !allowsChoice && !allowsMultiple) {
            alert('Không tạo được slide cục bộ từ nội dung hiện tại. Hãy dùng "Mẫu sao chép" để lấy đúng block nhiều loại hoặc bật AI server.');
          } else {
            alert('Không tạo được slide nào. Hãy thử thêm gạch đầu dòng, viết theo mẫu Q:/A./Đáp án:, hoặc dùng đúng block trong "Mẫu sao chép".');
          }
          return { ok: false, inserted: 0 };
        }

        const result = insertSlidesAfterCurrent(slidesToInsert);
        try {
          if (typeof showToast === 'function') showToast(`Đã chèn ${result.inserted} slide (cơ bản)`);
        } catch (_) {}
        return { ok: true, inserted: result.inserted };
      };

      // Prefer server AI if available; fallback to local if server not configured.
      let usedServer = false;
      try {
        const resp = await fetch('/api/ai/generate-slides', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: input,
            questionCount: autoCount,
            makeContent,
            makeQuestions,
            questionTypes,
            contentLayout: selectedSlideMode
          })
        });

        if (resp && resp.ok) {
          const data = await resp.json();
          if (data && data.success && Array.isArray(data.slides) && data.slides.length) {
            usedServer = true;
            let preparedSlides = Array.isArray(data.slides) ? data.slides.slice() : [];
            if (makeContent) {
              const primarySlide = buildPrimarySlideFromRaw(input, selectedSlideMode, inputHtml);
              preparedSlides = preparedSlides
                .filter((slide) => !(slide && String(slide.type || '').trim().toLowerCase() === 'content'));
              preparedSlides.unshift(primarySlide);
            }
            const result = insertSlidesAfterCurrent(preparedSlides);
            try {
              const p = data.provider ? ` (${data.provider})` : '';
              if (typeof showToast === 'function') showToast(`Đã chèn ${result.inserted} slide${p}`);
            } catch (_) {}
            if (closeOnSuccess) {
              Api.close();
            } else {
              focusAiInput(overlay);
            }
            return;
          }
        }
      } catch (_) {
        // ignore and fallback
      }

      if (!usedServer) {
        const r = runLocal();
        if (r.ok) {
          if (closeOnSuccess) {
            Api.close();
          } else {
            focusAiInput(overlay);
          }
        }
      }
    };

    insertButton?.addEventListener('click', () => {
      runGenerate(false);
    });

    overlay.querySelector('#aiSlideGenRun')?.addEventListener('click', () => {
      runGenerate(true);
    });

    // ESC closes
    document.addEventListener('keydown', (e) => {
      const ov = document.getElementById('aiSlideGenOverlay');
      if (!ov || !ov.classList.contains('show')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        Api.close();
      }
    });
  }

  Api.open = function () {
    ensureUi();
    const overlay = document.getElementById('aiSlideGenOverlay');
    if (!overlay) return;
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');

    // Focus textarea
    setTimeout(() => {
      focusAiInput(overlay);
      openAiInputToolbar(overlay);
    }, 0);
  };

  Api.selectSlideMode = function (mode) {
    const overlay = document.getElementById('aiSlideGenOverlay');
    if (!overlay) return;
    setSelectedSlideMode(overlay, mode);
    const firstSection = overlay.querySelector('.ai-slide-gen-section');
    if (firstSection) firstSection.open = true;
    syncGuidePreview(overlay);
  };

  Api.close = function () {
    const overlay = document.getElementById('aiSlideGenOverlay');
    if (!overlay) return;
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
  };

  // Expose
  window.AiSlideGenerator = Api;
})();
