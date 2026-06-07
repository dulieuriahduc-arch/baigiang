(function () {
  const MODAL_ID = 'mathFormulaModal';
  const STYLE_ID = 'mathFormulaStyles';

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .mf-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:999999;display:none;align-items:center;justify-content:center;padding:14px}
      .mf-modal{width:min(720px,96vw);max-height:90vh;background:#0f172a;border:1px solid #334155;border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
      .mf-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:#111827;border-bottom:1px solid #334155}
      .mf-title{font-weight:900;color:#e5e7eb;font-size:14px}
      .mf-close{background:transparent;border:none;color:#e5e7eb;font-size:18px;cursor:pointer}
      .mf-body{padding:10px 14px;display:grid;grid-template-columns:1fr 200px;gap:12px;flex:1;overflow:hidden}
      .mf-left{display:flex;flex-direction:column;overflow:hidden}
      .mf-tabs{display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap}
      .mf-tab{padding:5px 10px;background:#1f2937;color:#94a3b8;border:none;border-radius:5px;cursor:pointer;font-size:12px;font-weight:600}
      .mf-tab.active{background:#6366f1;color:#fff}
      .mf-tab:hover:not(.active){background:#334155}
      .mf-templates{display:flex;gap:6px;flex-wrap:wrap;max-height:160px;overflow-y:auto;padding:4px 0}
      .mf-tpl{padding:4px 8px;background:#1f2937;color:#e5e7eb;border:1px solid #334155;border-radius:4px;cursor:pointer;font-size:12px;min-width:36px;text-align:center}
      .mf-tpl:hover{background:#334155;border-color:#6366f1}
      .mf-tpl.physics{background:#0d9488;border-color:#0d9488}
      .mf-tpl.chemistry{background:#7c3aed;border-color:#7c3aed}
      .mf-tpl.symbol{background:#ea580c;border-color:#ea580c}
      .mf-label{font-size:11px;color:#94a3b8;margin:6px 0 4px}
      .mf-textarea{width:100%;height:60px;resize:none;padding:8px;border:1px solid #334155;border-radius:6px;background:#0b1220;color:#e5e7eb;font-family:monospace;font-size:12px}
      .mf-right{display:flex;flex-direction:column}
      .mf-preview{background:white;border:1px solid #cbd5e1;border-radius:8px;padding:10px;flex:1;min-height:80px;overflow:auto}
      .mf-hint{font-size:11px;color:#64748b;margin-top:4px}
      .mf-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;background:#111827;border-top:1px solid #334155}
      .mf-btn{border:none;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:13px}
      .mf-btn-insert{background:#10b981;color:white}
      .mf-btn-cancel{background:#334155;color:white}
      @media(max-width:600px){.mf-body{grid-template-columns:1fr}.mf-right{min-height:100px}}
    `;
    document.head.appendChild(style);
  }

  // Template categories
  const TEMPLATES = {
    math: [
      { label: 'x+y', tpl: '{x}+{y}' },
      { label: 'a=b', tpl: '{a}={b}' },
      { label: '±', tpl: '{a}\\pm{b}' },
      { label: 'a/b', tpl: '\\frac{{a}}{{b}}' },
      { label: 'x²', tpl: '{x}^{2}' },
      { label: 'aᵦ', tpl: '{a}_{b}' },
      { label: '( )', tpl: '\\left({x}\\right)' },
      { label: '[ ]', tpl: '\\left[{x}\\right]' },
      { label: '|x|', tpl: '\\left|{x}\\right|' },
      { label: '√x', tpl: '\\sqrt{{x}}' },
      { label: '√[n]', tpl: '\\sqrt[{n}]{{x}}' },
      { label: 'log', tpl: '\\log_{a}({x})' },
      { label: 'ln', tpl: '\\ln({x})' },
      { label: 'sin', tpl: '\\sin({x})' },
      { label: 'cos', tpl: '\\cos({x})' },
      { label: 'tan', tpl: '\\tan({x})' },
      { label: 'lim', tpl: '\\lim_{{x}\\to {0}} {f(x)}' },
      { label: '∑', tpl: '\\sum_{i=1}^{n} {i}' },
      { label: '∫', tpl: '\\int_{a}^{b} {f(x)}\\,dx' },
      { label: 'dy/dx', tpl: '\\frac{d{y}}{d{x}}' },
      { label: '∂', tpl: '\\frac{\\partial {f}}{\\partial {x}}' },
      { label: 'vec', tpl: '\\vec{{v}}' },
      { label: 'overline', tpl: '\\overline{{AB}}' },
      { label: '2×2', tpl: '\\begin{bmatrix}{a}&{b}\\\\{c}&{d}\\end{bmatrix}' },
      { label: 'cases', tpl: '\\begin{cases}{a} & {x}>{0}\\\\{b} & {x}\\le {0}\\end{cases}' },
      { label: 'C(n,k)', tpl: '\\binom{{n}}{{k}}' },
      { label: '≤', tpl: '{a}\\le {b}' },
      { label: '≥', tpl: '{a}\\ge {b}' },
      { label: '≈', tpl: '{a}\\approx {b}' },
      { label: '≠', tpl: '{a}\\neq {b}' },
      { label: '∈', tpl: '{a}\\in {A}' },
      { label: '⊆', tpl: '{A}\\subseteq {B}' }
    ],
    physics: [
      { label: 'F=ma', tpl: 'F=ma' },
      { label: 'E=mc²', tpl: 'E=mc^2' },
      { label: 'v=s/t', tpl: 'v=\\frac{s}{t}' },
      { label: 'a=(v-v₀)/t', tpl: 'a=\\frac{v-v_0}{t}' },
      { label: 's=v₀t+½at²', tpl: 's=v_0 t+\\frac{1}{2}at^2' },
      { label: 'P=A/t', tpl: 'P=\\frac{A}{t}' },
      { label: 'W=F·s', tpl: 'W=F \\cdot s' },
      { label: 'Eđ=½mv²', tpl: 'E_k=\\frac{1}{2}mv^2' },
      { label: 'Et=mgh', tpl: 'E_p=mgh' },
      { label: 'Q=mcΔt', tpl: 'Q=mc\\Delta t' },
      { label: 'I=U/R', tpl: 'I=\\frac{U}{R}' },
      { label: 'P=UI', tpl: 'P=UI' },
      { label: 'λ=v/f', tpl: '\\lambda=\\frac{v}{f}' },
      { label: 'F=kq₁q₂/r²', tpl: 'F=k\\frac{|q_1 q_2|}{r^2}' },
      { label: 'ρ=m/V', tpl: '\\rho=\\frac{m}{V}' },
      { label: 'p=F/S', tpl: 'p=\\frac{F}{S}' }
    ],
    chemistry: [
      { label: 'H₂O', tpl: '\\text{H}_2\\text{O}' },
      { label: 'CO₂', tpl: '\\text{CO}_2' },
      { label: 'H₂SO₄', tpl: '\\text{H}_2\\text{SO}_4' },
      { label: 'NaOH', tpl: '\\text{NaOH}' },
      { label: 'HCl', tpl: '\\text{HCl}' },
      { label: 'CaCO₃', tpl: '\\text{CaCO}_3' },
      { label: 'NaCl', tpl: '\\text{NaCl}' },
      { label: 'Fe₂O₃', tpl: '\\text{Fe}_2\\text{O}_3' },
      { label: '→', tpl: '\\rightarrow' },
      { label: '⇌', tpl: '\\rightleftharpoons' },
      { label: '↑', tpl: '\\uparrow' },
      { label: '↓', tpl: '\\downarrow' },
      { label: 'n=m/M', tpl: 'n=\\frac{m}{M}' },
      { label: 'C=n/V', tpl: 'C=\\frac{n}{V}' },
      { label: 'pH', tpl: '\\text{pH}=-\\log[\\text{H}^+]' }
    ],
    symbols: [
      { label: '✓', tpl: '\\checkmark' },
      { label: '✗', tpl: '\\times' },
      { label: '→', tpl: '\\rightarrow' },
      { label: '←', tpl: '\\leftarrow' },
      { label: '↔', tpl: '\\leftrightarrow' },
      { label: '⇒', tpl: '\\Rightarrow' },
      { label: '⇔', tpl: '\\Leftrightarrow' },
      { label: '∞', tpl: '\\infty' },
      { label: '°', tpl: '^{\\circ}' },
      { label: 'α', tpl: '\\alpha' },
      { label: 'β', tpl: '\\beta' },
      { label: 'γ', tpl: '\\gamma' },
      { label: 'δ', tpl: '\\delta' },
      { label: 'θ', tpl: '\\theta' },
      { label: 'λ', tpl: '\\lambda' },
      { label: 'μ', tpl: '\\mu' },
      { label: 'π', tpl: '\\pi' },
      { label: 'σ', tpl: '\\sigma' },
      { label: 'Ω', tpl: '\\Omega' },
      { label: 'Δ', tpl: '\\Delta' },
      { label: '∠', tpl: '\\angle' },
      { label: '⊥', tpl: '\\perp' },
      { label: '∥', tpl: '\\parallel' },
      { label: '△', tpl: '\\triangle' },
      { label: '□', tpl: '\\square' },
      { label: '○', tpl: '\\circ' },
      { label: '±', tpl: '\\pm' },
      { label: '·', tpl: '\\cdot' },
      { label: '÷', tpl: '\\div' },
      { label: '∴', tpl: '\\therefore' },
      { label: '∵', tpl: '\\because' }
    ]
  };

  function renderTemplates(category) {
    const items = TEMPLATES[category] || [];
    const clsMap = { physics: 'physics', chemistry: 'chemistry', symbols: 'symbol' };
    const cls = clsMap[category] || '';
    return items.map(t => `<button type="button" class="mf-tpl ${cls}" data-mf-template="${t.tpl.replace(/"/g, '&quot;')}">${t.label}</button>`).join('');
  }

  function ensureModal() {
    ensureStyles();
    if (document.getElementById(MODAL_ID)) return;

    const overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'mf-overlay';
    overlay.innerHTML = `
      <div class="mf-modal" role="dialog" aria-modal="true" aria-label="Nhập công thức">
        <div class="mf-head">
          <div class="mf-title">∑ Công thức & Ký hiệu</div>
          <button type="button" class="mf-close" aria-label="Đóng" data-mf-close>✕</button>
        </div>
        <div class="mf-body">
          <div class="mf-left">
            <div class="mf-tabs">
              <button type="button" class="mf-tab active" data-cat="math">📐 Toán</button>
              <button type="button" class="mf-tab" data-cat="physics">⚡ Lý</button>
              <button type="button" class="mf-tab" data-cat="chemistry">🧪 Hóa</button>
              <button type="button" class="mf-tab" data-cat="symbols">✏️ Ký hiệu</button>
            </div>
            <div class="mf-templates" id="mfTemplates">
              ${renderTemplates('math')}
            </div>
            <div class="mf-label">Công thức (LaTeX)</div>
            <textarea class="mf-textarea" id="mfLatexInput" placeholder="VD: \\frac{a}{b} + \\sqrt{x}"></textarea>
            <div class="mf-hint">Ctrl+Enter để chèn nhanh</div>
          </div>
          <div class="mf-right">
            <div class="mf-label">Xem trước</div>
            <div class="mf-preview" id="mfPreview"></div>
            <div class="mf-hint" id="mfStatus"></div>
          </div>
        </div>
        <div class="mf-foot">
          <button type="button" class="mf-btn mf-btn-cancel" data-mf-cancel>Hủy</button>
          <button type="button" class="mf-btn mf-btn-insert" data-mf-insert>Chèn</button>
        </div>
      </div>
    `;

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    overlay.querySelector('[data-mf-close]').addEventListener('click', () => close());
    overlay.querySelector('[data-mf-cancel]').addEventListener('click', () => close());

    overlay.querySelector('[data-mf-insert]').addEventListener('click', () => {
      const latex = (document.getElementById('mfLatexInput')?.value || '').trim();
      if (!latex) return;
      insertLatex(latex);
      close();
    });

    // Tab switching
    overlay.querySelectorAll('.mf-tab').forEach(tab => {
      tab.addEventListener('click', function() {
        overlay.querySelectorAll('.mf-tab').forEach(t => t.classList.remove('active'));
        this.classList.add('active');
        const cat = this.dataset.cat;
        document.getElementById('mfTemplates').innerHTML = renderTemplates(cat);
      });
    });

    document.body.appendChild(overlay);

    const input = document.getElementById('mfLatexInput');
    const templatesWrap = document.getElementById('mfTemplates');

    if (templatesWrap) {
      templatesWrap.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-mf-template]');
        if (!btn) return;
        const tpl = btn.getAttribute('data-mf-template') || '';
        insertTemplateIntoLatexInput(tpl);
      });
    }

    input.addEventListener('input', () => updatePreview());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        const latex = (input.value || '').trim();
        if (!latex) return;
        insertLatex(latex);
        close();
      }
    });
  }

  const state = {
    targetEl: null,
    range: null,
    selectionStart: null,
    selectionEnd: null,
    onInsert: null
  };

  function saveSelection(targetEl) {
    state.targetEl = targetEl;
    state.range = null;
    state.selectionStart = null;
    state.selectionEnd = null;

    if (!targetEl) return;

    if (targetEl.isContentEditable) {
      const sel = window.getSelection ? window.getSelection() : null;
      if (sel && sel.rangeCount > 0) {
        state.range = sel.getRangeAt(0).cloneRange();
      }
      return;
    }

    const tag = (targetEl.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') {
      try {
        state.selectionStart = targetEl.selectionStart;
        state.selectionEnd = targetEl.selectionEnd;
      } catch (_) {}
    }
  }

  function restoreSelection() {
    const targetEl = state.targetEl;
    if (!targetEl) return;

    try { targetEl.focus(); } catch (_) {}

    if (targetEl.isContentEditable) {
      const sel = window.getSelection ? window.getSelection() : null;
      if (sel && state.range) {
        sel.removeAllRanges();
        sel.addRange(state.range);
      }
      return;
    }

    const tag = (targetEl.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') {
      try {
        if (typeof state.selectionStart === 'number' && typeof state.selectionEnd === 'number') {
          targetEl.setSelectionRange(state.selectionStart, state.selectionEnd);
        }
      } catch (_) {}
    }
  }

  function escapeAttr(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function ensureKatexAvailable() {
    return !!window.katex;
  }

  function updatePreview() {
    const latex = (document.getElementById('mfLatexInput')?.value || '').trim();
    const preview = document.getElementById('mfPreview');
    const status = document.getElementById('mfStatus');
    if (!preview || !status) return;

    if (!latex) {
      preview.innerHTML = '';
      status.textContent = '';
      return;
    }

    if (!ensureKatexAvailable()) {
      preview.textContent = latex;
      status.textContent = '⚠️ Chưa tải KaTeX (katex.min.js).';
      return;
    }

    try {
      preview.innerHTML = '';
      window.katex.render(latex, preview, { throwOnError: false, displayMode: false });
      status.textContent = 'Ctrl+Enter để chèn nhanh.';
    } catch (e) {
      preview.textContent = latex;
      status.textContent = '⚠️ Lỗi công thức, hãy kiểm tra LaTeX.';
    }
  }

  function findFirstPlaceholderRange(template, insertedStartIndex) {
    // Very small heuristic: prefer selecting the first single-letter placeholder a/x/b/n/i/f inside braces/after underscore/caret
    // This keeps UX simple: user clicks template then just types.
    const t = String(template || '');
    const idx = t.search(/\{[a-zA-Z]\}|\^[a-zA-Z0-9]|_[a-zA-Z0-9]/);
    if (idx < 0) return null;

    // Map to position in the full textarea value
    let localStart = idx;
    let localEnd = idx + 1;
    const m = t.slice(idx).match(/^\{([a-zA-Z])\}/);
    if (m) {
      localStart = idx + 1;
      localEnd = idx + 2;
    } else if (/^[\^_]/.test(t.slice(idx))) {
      localStart = idx + 1;
      localEnd = idx + 2;
    }
    return { start: insertedStartIndex + localStart, end: insertedStartIndex + localEnd };
  }

  function insertTemplateIntoLatexInput(template) {
    const input = document.getElementById('mfLatexInput');
    if (!input) return;
    const tpl = String(template || '');
    if (!tpl) return;

    const start = typeof input.selectionStart === 'number' ? input.selectionStart : (input.value || '').length;
    const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : start;
    const before = String(input.value || '').slice(0, start);
    const after = String(input.value || '').slice(end);
    const insertedStartIndex = before.length;

    const spacerLeft = (before && !/\s$/.test(before)) ? ' ' : '';
    const spacerRight = (after && !/^\s/.test(after)) ? ' ' : '';
    const finalTpl = spacerLeft + tpl + spacerRight;

    input.value = before + finalTpl + after;

    // Select first placeholder so user can just type
    const range = findFirstPlaceholderRange(tpl, insertedStartIndex + spacerLeft.length);
    if (range) {
      try {
        input.focus();
        input.setSelectionRange(range.start, range.end);
      } catch (_) {}
    } else {
      const caret = insertedStartIndex + finalTpl.length;
      try {
        input.focus();
        input.setSelectionRange(caret, caret);
      } catch (_) {}
    }

    updatePreview();
  }

  function insertIntoContentEditable(latex) {
    const el = state.targetEl;
    if (!el) return;

    // Focus element first
    try { el.focus(); } catch (_) {}

    const span = document.createElement('span');
    span.className = 'math-inline';
    span.setAttribute('data-latex', latex);
    span.setAttribute('contenteditable', 'false');

    if (ensureKatexAvailable()) {
      try {
        window.katex.render(latex, span, { throwOnError: false, displayMode: false });
      } catch (e) {
        span.textContent = `\\(${latex}\\)`;
      }
    } else {
      span.textContent = `\\(${latex}\\)`;
    }

    // Try to restore saved selection
    const sel = window.getSelection ? window.getSelection() : null;
    let insertedViaRange = false;
    
    if (sel && state.range) {
      try {
        // Check if the saved range is still valid (its container is still in the document)
        const rangeContainer = state.range.startContainer;
        if (rangeContainer && document.body.contains(rangeContainer.nodeType === 3 ? rangeContainer.parentNode : rangeContainer)) {
          sel.removeAllRanges();
          sel.addRange(state.range);
          
          if (sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            range.insertNode(span);

            // Move caret after inserted node
            range.setStartAfter(span);
            range.setEndAfter(span);
            sel.removeAllRanges();
            sel.addRange(range);

            // Save updated range so repeated inserts work
            state.range = range.cloneRange();
            insertedViaRange = true;
          }
        }
      } catch (_) {}
    }
    
    // Fallback: if range insertion failed, append to end of element
    if (!insertedViaRange) {
      el.appendChild(span);
      // Move caret to end
      if (sel) {
        try {
          const range = document.createRange();
          range.setStartAfter(span);
          range.setEndAfter(span);
          sel.removeAllRanges();
          sel.addRange(range);
          state.range = range.cloneRange();
        } catch (_) {}
      }
    }

    // Add a trailing space for nicer typing
    try { document.execCommand('insertText', false, ' '); } catch (_) {}

    // Notify editors (e.g., SlideInfor) to persist immediately.
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
  }

  function insertIntoTextInput(latex) {
    const el = state.targetEl;
    if (!el) return;

    const tag = (el.tagName || '').toLowerCase();
    if (!(tag === 'textarea' || tag === 'input')) return;

    // Focus element first
    try { el.focus(); } catch (_) {}

    // Restore selection if we have saved positions
    if (typeof state.selectionStart === 'number' && typeof state.selectionEnd === 'number') {
      try { el.setSelectionRange(state.selectionStart, state.selectionEnd); } catch (_) {}
    }

    // Get current selection positions (may have been restored or user's current position)
    let start = 0;
    let end = 0;
    try {
      start = typeof el.selectionStart === 'number' ? el.selectionStart : 0;
      end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
    } catch (_) {
      // Fallback to saved positions
      start = state.selectionStart || 0;
      end = state.selectionEnd || start;
    }

    const before = String(el.value || '').slice(0, start);
    const after = String(el.value || '').slice(end);
    const insertText = `\\(${latex}\\)`;
    el.value = before + insertText + after;

    const caret = before.length + insertText.length;
    try { el.setSelectionRange(caret, caret); } catch (_) {}

    // Update saved selection for next insert
    state.selectionStart = caret;
    state.selectionEnd = caret;

    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
  }

  function insertLatex(latex) {
    // Nếu có callback onInsert (từ SlideInfor), gọi nó thay vì chèn trực tiếp
    if (state.onInsert && typeof state.onInsert === 'function') {
      state.onInsert(latex);
      return;
    }

    if (!state.targetEl) return;
    if (!latex) return;

    if (state.targetEl.isContentEditable) {
      insertIntoContentEditable(latex);
      return;
    }

    insertIntoTextInput(latex);
  }

  function open(options) {
    const targetEl = options && options.targetEl ? options.targetEl : (options && options.onInsert ? null : document.activeElement);
    
    // IMPORTANT: Save selection BEFORE creating modal (ensureModal may cause focus loss)
    saveSelection(targetEl);
    
    ensureModal();
    
    // Lưu callback onInsert nếu có
    state.onInsert = (options && typeof options.onInsert === 'function') ? options.onInsert : null;

    const overlay = document.getElementById(MODAL_ID);
    const input = document.getElementById('mfLatexInput');
    const preview = document.getElementById('mfPreview');
    const status = document.getElementById('mfStatus');

    if (preview) preview.innerHTML = '';
    if (status) status.textContent = '';

    if (input) {
      input.value = '';
      setTimeout(() => {
        try { input.focus(); } catch (_) {}
        updatePreview();
      }, 0);
    }

    if (overlay) overlay.style.display = 'flex';
  }

  function close() {
    const overlay = document.getElementById(MODAL_ID);
    if (overlay) overlay.style.display = 'none';
  }

  function renderAll(root, retryCount) {
    const count = retryCount || 0;
    if (!ensureKatexAvailable()) {
      // Retry up to 10 times (1 second total) if KaTeX not loaded yet
      if (count < 10) {
        setTimeout(function() { renderAll(root, count + 1); }, 100);
      }
      return;
    }
    const base = root || document;
    const nodes = base.querySelectorAll ? base.querySelectorAll('[data-latex]') : [];
    nodes.forEach((node) => {
      const latex = node.getAttribute('data-latex');
      if (!latex) return;
      // Skip if already rendered (KaTeX replaces innerHTML)
      if (node.querySelector('.katex') || node.classList.contains('katex-rendered')) return;
      try {
        window.katex.render(latex, node, { throwOnError: false, displayMode: false });
        node.classList.add('katex-rendered');
      } catch (_) {
        // leave as-is
      }
    });
  }

  // Expose
  window.MathFormulaModule = {
    open,
    close,
    renderAll
  };
})();
