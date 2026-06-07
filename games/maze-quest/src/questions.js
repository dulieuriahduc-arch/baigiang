import { safeText } from './utils.js';
import { CONFIG } from './config.js';

function plainTextFromMaybeHtml(input) {
  if (input == null) return '';
  if (typeof input !== 'string') return safeText(input);
  const s = String(input).trim();
  if (!s) return '';

  // If the prompt is stored as HTML (common in the editor), strip tags so we
  // don't show raw markup in the modal header.
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(s);
  if (looksLikeHtml && typeof document !== 'undefined') {
    try {
      const normalized = s
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/\s*(p|div|li|h\d)\s*>/gi, '\n');
      const tmp = document.createElement('div');
      tmp.innerHTML = normalized;
      const t = tmp.textContent || tmp.innerText || '';
      return safeText(t);
    } catch {
      // Fall back to basic collapsing.
      return safeText(s);
    }
  }

  return safeText(s);
}

function normalizeQuestionType(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'choice';

  // Single-choice aliases
  if (['choice', 'single', 'one', 'mcq', 'radio', 'tracnghiem', 'trắcnghiệm'].includes(s)) return 'choice';

  // Multi-choice aliases
  if (['multiple', 'multi', 'checkbox', 'checkboxes', 'many', 'multi_choice', 'multichoice'].includes(s)) return 'multiple';

  // True/False aliases
  if (['boolean', 'truefalse', 'true-false', 'yesno', 'dungsai', 'đúngsai', 'dung-sai', 'đúng-sai'].includes(s)) return 'boolean';

  // Fill aliases
  if (['fill', 'text', 'short', 'shorttext', 'input', 'dien', 'điền', 'dienvao', 'điềnvào'].includes(s)) return 'fill';

  return s;
}

function normalizeOptions(raw) {
  if (raw == null) return [];
  if (Array.isArray(raw)) return raw.map(x => safeText(x)).filter(Boolean);
  const s = String(raw);
  if (s.includes('|')) return s.split('|').map(x => safeText(x)).filter(Boolean);
  if (/\r?\n/.test(s)) return s.split(/\r?\n/).map(x => safeText(x)).filter(Boolean);
  if (s.includes(',')) return s.split(',').map(x => safeText(x)).filter(Boolean);
  const t = safeText(s);
  return t ? [t] : [];
}

export function getQuestionPromptText(q) {
  const qq = q && typeof q === 'object' ? q : {};

  // Prefer explicit prompt fields first; then fall back to text/content.
  // All candidates are sanitized to avoid rendering raw HTML tags.
  const candidates = [
    qq.prompt,
    qq.question,
    qq.stem,
    qq.title,
    qq.text,
    qq.statement,
    qq.questionText,
    qq.content
  ];

  for (const c of candidates) {
    const t = plainTextFromMaybeHtml(c);
    if (t) return t;
  }
  return '';
}

export function formatCorrectAnswerText(q) {
  const qq = q && typeof q === 'object' ? q : {};
  const type = normalizeQuestionType(qq.type || 'choice');
  const opts = normalizeOptions(qq.options || qq.opts || []);
  const ans = normalizeAnswer(qq.answer);

  if (type === 'boolean') {
    const b = normalizeBoolAnswer(Array.isArray(ans) ? ans[0] : ans);
    if (b === true) return 'Đúng';
    if (b === false) return 'Sai';
    return safeText(ans);
  }

  if (type === 'multiple') {
    const arr = Array.isArray(qq.answer) ? qq.answer : (Array.isArray(ans) ? ans : normalizeOptions(ans));
    const resolved = (Array.isArray(arr) ? arr : [arr])
      .map((a) => {
        const byIdx = normalizeIndexAnswerToOption(a, opts);
        return byIdx != null ? byIdx : safeText(a);
      })
      .filter(Boolean);
    return resolved.join(', ');
  }

  if (type === 'fill') {
    if (Array.isArray(ans)) return ans.map((a) => safeText(a)).filter(Boolean).join(' / ');
    return safeText(ans);
  }

  // choice
  const byIdx = normalizeIndexAnswerToOption(ans, opts);
  if (byIdx != null) return byIdx;
  return safeText(ans);
}

function normalizeAnswer(raw) {
  if (raw == null) return '';
  if (Array.isArray(raw)) return raw.map(x => safeText(x)).filter(Boolean);
  // Keep booleans/numbers as-is for special handling in submitAnswer
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return safeText(raw);
}

function normalizeIndexAnswerToOption(answerRaw, options) {
  const opts = Array.isArray(options) ? options : [];
  const n = Number(answerRaw);
  if (Number.isFinite(n) && n >= 0 && n < opts.length) return opts[n];

  // Support A/B/C/D
  const s = String(answerRaw ?? '').trim().toUpperCase();
  if (s && s.length === 1) {
    const code = s.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      const idx = code - 65;
      if (idx >= 0 && idx < opts.length) return opts[idx];
    }
  }
  return null;
}

function normalizeBoolAnswer(raw) {
  if (raw === true || raw === false) return raw;
  const n = Number(raw);
  if (Number.isFinite(n)) return n !== 0;
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'true' || s === 'đúng' || s === 'dung' || s === '1') return true;
  if (s === 'false' || s === 'sai' || s === '0') return false;
  return null;
}

function normalizeStringSet(arr) {
  const out = new Set();
  (Array.isArray(arr) ? arr : [arr]).forEach((v) => {
    const t = safeText(v).toLowerCase();
    if (t) out.add(t);
  });
  return out;
}

export function computeAttemptPoints(attemptIndexZeroBased) {
  const p = CONFIG.attemptPoints[attemptIndexZeroBased];
  return Number.isFinite(p) ? p : 0;
}

export class QuestionEngine {
  constructor({ questions }) {
    this.questions = Array.isArray(questions) ? questions : [];
    // attemptCountById: id -> number of attempts so far (wrong tries only)
    this.attempts = new Map();
    this.cleared = new Set();
    this.correctFirstTry = new Set();

    // resultById: id -> { attemptsWrong, attemptsTotal, points, firstTryCorrect }
    this.results = new Map();
  }

  total() {
    return this.questions.length;
  }

  isCleared(qid) {
    return this.cleared.has(String(qid));
  }

  getAttempts(qid) {
    return Number(this.attempts.get(String(qid)) || 0);
  }

  getResult(qid) {
    return this.results.get(String(qid)) || null;
  }

  // Returns { ok, points, firstTryCorrect }
  submitAnswer(q, userAnswer) {
    const qid = String(q.id || q.slideNumber || '');
    const type = normalizeQuestionType(q.type || 'choice');

    const attempts = this.getAttempts(qid);
    const normalized = (v) => safeText(v).toLowerCase();

    let correct = false;
    const opts = normalizeOptions(q.options || q.opts || []);
    const answer = normalizeAnswer(q.answer);

    if (type === 'boolean') {
      const ua = normalizeBoolAnswer(userAnswer);
      const ca = normalizeBoolAnswer(Array.isArray(answer) ? answer[0] : answer);
      correct = (ua != null && ca != null) ? (ua === ca) : false;
    } else if (type === 'fill') {
      const ua = normalized(userAnswer);
      if (Array.isArray(answer)) {
        correct = answer.some(a => normalized(a) === ua);
      } else {
        correct = ua === normalized(answer);
      }
    } else if (type === 'multiple') {
      // System convention: answer is array of indices. Compare order-insensitive.
      const expectedIdx = Array.isArray(q.answer) && q.answer.every((x) => Number.isFinite(Number(x)))
        ? q.answer.map((x) => Number(x)).filter((x) => Number.isFinite(x))
        : null;

      const gotIdx = Array.isArray(userAnswer) && userAnswer.every((x) => Number.isFinite(Number(x)))
        ? userAnswer.map((x) => Number(x)).filter((x) => Number.isFinite(x))
        : null;

      if (expectedIdx && gotIdx) {
        const a = expectedIdx.slice().sort((x, y) => x - y);
        const b = gotIdx.slice().sort((x, y) => x - y);
        correct = (a.length === b.length) && a.every((v, i) => v === b[i]);
      } else {
        // Fallback: compare by resolved option text set
        let expected = answer;
        if (!Array.isArray(expected)) expected = normalizeOptions(expected);
        const expectedResolved = expected
          .map((a) => {
            const byIdx = normalizeIndexAnswerToOption(a, opts);
            return byIdx != null ? byIdx : a;
          })
          .filter((x) => safeText(x));

        const got = Array.isArray(userAnswer) ? userAnswer : normalizeOptions(userAnswer);
        const gotResolved = got
          .map((a) => {
            const byIdx = normalizeIndexAnswerToOption(a, opts);
            return byIdx != null ? byIdx : a;
          })
          .filter((x) => safeText(x));

        const aSet = normalizeStringSet(expectedResolved);
        const uSet = normalizeStringSet(gotResolved);
        if (aSet.size && aSet.size === uSet.size) {
          correct = true;
          for (const v of aSet.values()) {
            if (!uSet.has(v)) {
              correct = false;
              break;
            }
          }
        } else {
          correct = false;
        }
      }
    } else {
      // choice: system convention answer is index
      if (Number.isFinite(Number(q.answer)) && Number.isFinite(Number(userAnswer))) {
        correct = Number(userAnswer) === Number(q.answer);
      } else {
        // fallback: compare by resolved text
        let expected = answer;
        const byIdx = normalizeIndexAnswerToOption(expected, opts);
        if (byIdx != null) expected = byIdx;
        const ua = normalized(userAnswer);
        correct = ua === normalized(expected);
      }
    }

    if (correct) {
      const points = computeAttemptPoints(attempts);
      this.cleared.add(qid);
      if (attempts === 0) this.correctFirstTry.add(qid);

      if (!this.results.has(qid)) {
        this.results.set(qid, {
          attemptsWrong: attempts,
          attemptsTotal: attempts + 1,
          points,
          firstTryCorrect: attempts === 0
        });
      }
      return { ok: true, points, firstTryCorrect: attempts === 0 };
    }

    this.attempts.set(qid, attempts + 1);
    return { ok: false, points: 0, firstTryCorrect: false };
  }
}

export function renderQuestionModal({ modalEl, titleEl, bodyEl, cancelBtn, question, onSubmit, onCancel }) {
  const q = question || {};
  const type = normalizeQuestionType(q.type || 'choice');
  const promptText = getQuestionPromptText(q);
  const QT = (typeof window !== 'undefined') ? window.QuestionTypeModules : null;
  const canUseQT = QT && typeof QT.renderInteractiveInto === 'function' && (type === 'choice' || type === 'multiple' || type === 'boolean');

  // Show the actual prompt in the header area.
  // If prompt is missing, fall back to explicit title, otherwise default label.
  const headerText = safeText(promptText) || safeText(q.title || '') || 'Câu hỏi';
  titleEl.textContent = headerText;
  bodyEl.innerHTML = '';

  const msg = document.createElement('div');
  msg.className = 'msg';
  msg.textContent = '';

  const submitValue = (v) => {
    try {
      const res = onSubmit ? onSubmit(v) : null;
      if (res && res.ok) {
        modalEl.classList.remove('active');
        modalEl.setAttribute('aria-hidden', 'true');
      } else {
        msg.textContent = 'Sai rồi. Chìa sẽ đổi vị trí, thử lại nhé!';
      }
    } catch {
      msg.textContent = 'Không thể nộp đáp án.';
    }
  };

  if (type === 'fill') {
    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.gap = '10px';
    wrap.style.flexWrap = 'wrap';

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Nhập đáp án…';
    inp.style.flex = '1';
    inp.style.minWidth = '220px';
    inp.style.padding = '10px 12px';
    inp.style.borderRadius = '12px';
    inp.style.border = '1px solid rgba(226,232,240,0.16)';
    inp.style.background = 'rgba(255,255,255,0.08)';
    inp.style.color = '#e5e7eb';

    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.type = 'button';
    btn.textContent = 'Nộp';

    btn.addEventListener('click', () => submitValue(inp.value));
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitValue(inp.value);
      }
    });

    wrap.appendChild(inp);
    wrap.appendChild(btn);
    bodyEl.appendChild(wrap);
    bodyEl.appendChild(msg);
  } else {
    if (canUseQT) {
      const box = document.createElement('div');
      box.className = 'opts';
      bodyEl.appendChild(box);

      const utils = {
        normalizeOptions: (x) => normalizeOptions(x),
        escapeHtml: (x) => {
          return String(x ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        }
      };

      // QT typically renders prompt from q.text/q.content.
      // Since we place the prompt in the header, strip it from QT input to avoid duplicate prompt text.
      const qForRender = { ...q, type, text: '', content: '' };
      const ctrl = QT.renderInteractiveInto(box, qForRender, {
        utils,
        name: 'mq_qt',
        onChange: (val) => {
          if (type === 'choice' || type === 'boolean') {
            if (val === null || val === undefined) return;
            submitValue(val);
          }
        }
      });

      if (type === 'multiple') {
        const actions = document.createElement('div');
        actions.className = 'qactions';
        actions.style.justifyContent = 'center';

        const btn = document.createElement('button');
        btn.className = 'btn btn-primary';
        btn.type = 'button';
        btn.textContent = 'Nộp đáp án';

        btn.addEventListener('click', () => {
          const picked = (ctrl && typeof ctrl.getAnswer === 'function') ? ctrl.getAnswer() : null;
          if (!Array.isArray(picked) || !picked.length) {
            msg.textContent = 'Chọn ít nhất 1 đáp án.';
            return;
          }
          submitValue(picked);
        });

        actions.appendChild(btn);
        bodyEl.appendChild(actions);
      }

      bodyEl.appendChild(msg);
    } else {
      // Fallback internal UI (still using system answer conventions)
      let opts = normalizeOptions(q.options || q.opts || []);
      const box = document.createElement('div');
      box.className = 'opts';

      if (type === 'boolean' && !opts.length) {
        opts = ['Đúng', 'Sai'];
      }

      if (!opts.length) {
        const no = document.createElement('div');
        no.className = 'msg';
        no.textContent = 'Câu hỏi này chưa có lựa chọn (options).';
        box.appendChild(no);
        bodyEl.appendChild(box);
        bodyEl.appendChild(msg);
      } else if (type === 'multiple') {
        const name = 'mq_opt_multi';
        opts.forEach((opt, idx) => {
          const row = document.createElement('label');
          row.className = 'opt';

          const input = document.createElement('input');
          input.type = 'checkbox';
          input.name = name;
          input.value = String(idx);
          input.id = `mq_opt_${idx}`;

          const span = document.createElement('div');
          span.textContent = opt;

          row.appendChild(input);
          row.appendChild(span);

          row.addEventListener('click', (ev) => {
            if (ev.target && ev.target.tagName && String(ev.target.tagName).toLowerCase() === 'input') return;
            input.checked = !input.checked;
          });

          box.appendChild(row);
        });

        const actions = document.createElement('div');
        actions.className = 'qactions';
        actions.style.justifyContent = 'center';

        const btn = document.createElement('button');
        btn.className = 'btn btn-primary';
        btn.type = 'button';
        btn.textContent = 'Nộp đáp án';

        btn.addEventListener('click', () => {
          const picked = [];
          box.querySelectorAll('input[type="checkbox"]:checked').forEach((el) => {
            const v = Number(el.value);
            if (Number.isFinite(v)) picked.push(v);
          });
          if (!picked.length) {
            msg.textContent = 'Chọn ít nhất 1 đáp án.';
            return;
          }
          submitValue(picked);
        });

        actions.appendChild(btn);
        bodyEl.appendChild(box);
        bodyEl.appendChild(actions);
        bodyEl.appendChild(msg);
      } else {
        opts.forEach((opt, idx) => {
          const row = document.createElement('label');
          row.className = 'opt';

          const input = document.createElement('input');
          input.type = 'radio';
          input.name = 'mq_opt';
          input.value = String(idx);
          input.id = `mq_opt_${idx}`;

          const span = document.createElement('div');
          span.textContent = opt;

          row.appendChild(input);
          row.appendChild(span);

          row.addEventListener('click', () => {
            input.checked = true;
            if (type === 'boolean') submitValue(idx === 0);
            else submitValue(idx);
          });
          box.appendChild(row);
        });

        bodyEl.appendChild(box);
        bodyEl.appendChild(msg);
      }
    }
  }

  cancelBtn.onclick = () => {
    try {
      if (typeof onCancel === 'function') onCancel();
    } catch (_) {}
    modalEl.classList.remove('active');
    modalEl.setAttribute('aria-hidden', 'true');
  };

  modalEl.classList.add('active');
  modalEl.setAttribute('aria-hidden', 'false');
}
