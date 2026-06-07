(function () {
  const POPUP_ID = 'textFormatPopup';
  const INLINE_ID = 'textFormatInlineToolbar';
  const STYLE_ID = 'textFormatStyles';

  const state = {
    targetEl: null,
    anchorEl: null,
    containerEl: null,
    range: null,
    selectionStart: null,
    selectionEnd: null,
    isOpen: false,
    mode: 'popup',
    onChange: null,
    unbindSelectionWatch: null
  };

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .tf-pop{position:fixed;z-index:999999;display:none;min-width:320px;max-width:min(560px,92vw);background:#0f172a;border:1px solid #334155;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);overflow:hidden}
      .tf-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:#111827;border-bottom:1px solid #334155}
      .tf-title{font-weight:900;color:#e5e7eb}
      .tf-close{background:transparent;border:none;color:#e5e7eb;font-size:18px;cursor:pointer}
      .tf-body{padding:10px 12px}
      .tf-label{font-size:12px;color:#94a3b8;margin:8px 0 6px;text-align:left}
      .tf-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      .tf-btn{border:none;border-radius:10px;padding:9px 12px;font-weight:900;cursor:pointer;background:#1f2937;color:#e5e7eb}
      .tf-btn:hover{filter:brightness(1.05)}
      .tf-sep{width:1px;height:34px;background:#334155;margin:0 2px}
      .tf-hint{margin-top:8px;font-size:12px;color:#94a3b8;text-align:left}
      .tf-select{border:1px solid #334155;border-radius:10px;padding:8px 10px;background:#0b1220;color:#e5e7eb}

      /* Inline toolbar - compact */
      .tf-inline{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
      .tf-inline .tf-sep{height:20px;background:#d1d5db}
      .tf-inline .tf-hint{margin:0;font-size:11px}
      .tf-inline .rich-btn{border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:5px;cursor:pointer;font-size:12px;font-weight:700;line-height:1;user-select:none;padding:4px 6px;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:24px;height:24px}
      .tf-inline .rich-btn:hover{border-color:#667eea;color:#4f46e5}
      .tf-inline .rich-btn:active{transform:scale(0.96)}
      .tf-inline .rich-btn svg{width:14px;height:14px;display:block}
      .tf-inline .tf-icon-btn{padding:2px;min-width:28px;height:28px}
      .tf-inline .tf-icon-btn svg{width:20px;height:20px}
      .tf-inline input[type="color"]{width:24px;height:20px;border:none;background:transparent;cursor:pointer;padding:0}
      .tf-inline input[type="number"]{width:48px;height:24px;font-size:11px;padding:2px 4px;border-radius:5px;border:1px solid #d1d5db;text-align:center}
      .tf-inline select{height:24px;font-size:11px;padding:2px 4px;border-radius:5px;border:1px solid #d1d5db;min-width:60px;max-width:90px}
      .tf-inline #tfStatus:empty{display:none}
      
    `;
    document.head.appendChild(style);
  }

  function getActiveHost() {
    if (state.mode === 'inline') return document.getElementById(INLINE_ID);
    return document.getElementById(POPUP_ID);
  }

  function getHostElById(id) {
    const host = getActiveHost();
    if (!host) return null;
    try {
      return host.querySelector(`#${CSS.escape(id)}`);
    } catch (_) {
      // CSS.escape might be missing in older browsers
      return host.querySelector(`#${id}`);
    }
  }

  function ensureInlineToolbar(containerEl) {
    ensureStyles();

    let host = document.getElementById(INLINE_ID);
    // Force rebuild để cập nhật nút mới
    if (host) {
      host.remove();
      host = null;
    }
    if (!host) {
      host = document.createElement('div');
      host.id = INLINE_ID;
      host.className = 'tf-inline';
      host.innerHTML = `
        <button type="button" class="rich-btn" data-tf-cmd="bold" title="Đậm (Ctrl+B)"><b>B</b></button>
        <button type="button" class="rich-btn" data-tf-cmd="italic" title="Nghiêng (Ctrl+I)"><i>I</i></button>
        <button type="button" class="rich-btn" data-tf-cmd="underline" title="Gạch chân (Ctrl+U)"><u>U</u></button>
        <span class="tf-sep"></span>
        <button type="button" class="rich-btn" data-tf-cmd="justifyLeft" title="Căn trái">☰</button>
        <button type="button" class="rich-btn" data-tf-cmd="justifyCenter" title="Căn giữa">☱</button>
        <button type="button" class="rich-btn" data-tf-cmd="justifyRight" title="Căn phải">☲</button>
        <button type="button" class="rich-btn" data-tf-cmd="justifyFull" title="Căn đều">☷</button>
        <span class="tf-sep"></span>
        <input id="tfColor" type="color" value="#111827" title="Màu chữ" />
        <input id="tfHighlight" type="color" value="#fde68a" title="Tô nền" />
        <button type="button" class="rich-btn" data-tf-action="decreaseFontSize" title="Giảm cỡ chữ (Ctrl+Shift+<)">A-</button>
        <input id="tfFontSize" type="number" min="8" max="200" placeholder="Cỡ" title="Cỡ chữ (px)" style="width:48px;" />
        <button type="button" class="rich-btn" data-tf-action="increaseFontSize" title="Tăng cỡ chữ (Ctrl+Shift+>)">A+</button>
        <span class="tf-sep"></span>
        <button type="button" class="rich-btn tf-icon-btn" data-tf-action="shapes" title="Shapes">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="10" height="10" fill="#4a90d9" stroke="#2563eb" stroke-width="1.5"/>
            <circle cx="16" cy="16" r="5" fill="none" stroke="#2563eb" stroke-width="1.5"/>
          </svg>
        </button>
        <button type="button" class="rich-btn tf-icon-btn" data-tf-action="arrange" title="Arrange">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="4" width="9" height="9" fill="#fbbf24" stroke="#d97706" stroke-width="1.5"/>
            <rect x="11" y="11" width="9" height="9" fill="#fb923c" stroke="#ea580c" stroke-width="1.5"/>
          </svg>
        </button>
        <button type="button" class="rich-btn tf-icon-btn" data-tf-action="shapeFill" title="Shape Fill">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M19.5 12c0 .88-.42 1.65-1.09 2.17l-6.17 6.17a.996.996 0 01-1.41 0l-6.17-6.17A2.498 2.498 0 013.5 12c0-.88.42-1.65 1.09-2.17L12 2.5l7.41 7.33c.67.52 1.09 1.29 1.09 2.17z" fill="#fb923c" stroke="#ea580c" stroke-width="1.5"/>
            <rect x="2" y="20" width="20" height="3" rx="1" fill="#fb923c"/>
          </svg>
        </button>
        <span class="tf-hint" id="tfStatus"></span>
      `;

      // Xử lý các action mới
      host.addEventListener('click', (e) => {
        const actionBtn = e.target.closest('[data-tf-action]');
        if (actionBtn) {
          const action = actionBtn.dataset.tfAction;
          switch (action) {
            case 'increaseFontSize':
              changeFontSizeRelative(2);
              break;
            case 'decreaseFontSize':
              changeFontSizeRelative(-2);
              break;
            case 'shapeFill':
              // Mở color picker cho shape fill
              const fillInput = document.createElement('input');
              fillInput.type = 'color';
              fillInput.value = '#e2e8f0';
              fillInput.click();
              fillInput.addEventListener('input', () => {
                document.execCommand('backColor', false, fillInput.value);
              });
              break;
            case 'shapes':
              // Trigger SlideInfor add shape nếu có
              if (window.SlideInfor?.ctx?.add) {
                window.SlideInfor.ctx.add('shape');
              }
              break;
            case 'arrange':
              // Hiện menu arrange (sắp xếp layers)
              if (window.SlideInfor?.ctx?.arrange) {
                window.SlideInfor.ctx.arrange();
              }
              break;
          }
          return;
        }



        const cmdBtn = e.target.closest('button[data-tf-cmd]');
        if (cmdBtn) {
          const cmd = cmdBtn.getAttribute('data-tf-cmd');
          if (cmd) runCommand(cmd);
          return;
        }
      });

      // Auto-apply color when changed
      const colorInput = host.querySelector('#tfColor');
      if (colorInput) {
        colorInput.addEventListener('input', () => {
          const c = colorInput.value;
          if (c) applyForeColor(c);
        });
      }

      const highlightInput = host.querySelector('#tfHighlight');
      if (highlightInput) {
        highlightInput.addEventListener('input', () => {
          const c = highlightInput.value;
          if (c) applyHighlight(c);
        });
      }

      // Auto-apply font size when changed
      const fontSizeInput = host.querySelector('#tfFontSize');
      if (fontSizeInput) {
        let fsTimer = null;
        fontSizeInput.addEventListener('input', () => {
          clearTimeout(fsTimer);
          fsTimer = setTimeout(() => {
            const px = parseInt(fontSizeInput.value, 10);
            if (px && px >= 8) applyFontSizePx(px);
          }, 250);
        });
        fontSizeInput.addEventListener('change', () => {
          clearTimeout(fsTimer);
          const px = parseInt(fontSizeInput.value, 10);
          if (px && px >= 8) applyFontSizePx(px);
        });
      }

      // Keep focus/selection in editor when clicking toolbar
      host.addEventListener('mousedown', (e) => {
        // Only prevent default for buttons; allow inputs/selects (color picker).
        const t = e.target;
        const tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
        if (tag === 'button' || (t && t.closest && t.closest('button'))) {
          e.preventDefault();
        }
        // Save selection before focus moves to input/select
        if (tag === 'input' || tag === 'select') {
          syncRangeFromLiveSelection();
        }
      });

      // Save selection when color/select inputs receive focus
      host.addEventListener('focusin', (e) => {
        const t = e.target;
        const tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
        if (tag === 'input' || tag === 'select') {
          syncRangeFromLiveSelection();
        }
      });
    }

    if (containerEl && host.parentNode !== containerEl) {
      containerEl.appendChild(host);
    }

    host.style.display = 'flex';
    return host;
  }

  function ensurePopup() {
    ensureStyles();
    if (document.getElementById(POPUP_ID)) return;

    const pop = document.createElement('div');
    pop.id = POPUP_ID;
    pop.className = 'tf-pop';
    pop.innerHTML = `
      <div class="tf-head">
        <div class="tf-title">Aa Định dạng</div>
        <button type="button" class="tf-close" aria-label="Đóng" data-tf-close>✕</button>
      </div>
      <div class="tf-body">
        <div class="tf-label">Cơ bản (Phím tắt: Ctrl+B/I/U)</div>
        <div class="tf-row">
          <button type="button" class="tf-btn" data-tf-cmd="bold" title="Đậm (Ctrl+B)">B</button>
          <button type="button" class="tf-btn" data-tf-cmd="italic" title="Nghiêng (Ctrl+I)">I</button>
          <button type="button" class="tf-btn" data-tf-cmd="underline" title="Gạch chân (Ctrl+U)">U</button>
          <button type="button" class="tf-btn" data-tf-cmd="strikeThrough" title="Gạch ngang (Ctrl+Shift+S)">S</button>
          <span class="tf-sep"></span>
          <button type="button" class="tf-btn" data-tf-cmd="subscript" title="Chỉ số dưới">x₂</button>
          <button type="button" class="tf-btn" data-tf-cmd="superscript" title="Chỉ số trên">x²</button>
        </div>

        <div class="tf-label">Danh sách & căn lề (Ctrl+L/E/R/J)</div>
        <div class="tf-row">
          <button type="button" class="tf-btn" data-tf-cmd="insertUnorderedList" title="Danh sách">•</button>
          <button type="button" class="tf-btn" data-tf-cmd="insertOrderedList" title="Đánh số">1.</button>
          <span class="tf-sep"></span>
          <button type="button" class="tf-btn" data-tf-cmd="justifyLeft" title="Căn trái (Ctrl+L)">L</button>
          <button type="button" class="tf-btn" data-tf-cmd="justifyCenter" title="Căn giữa (Ctrl+E)">C</button>
          <button type="button" class="tf-btn" data-tf-cmd="justifyRight" title="Căn phải (Ctrl+R)">R</button>
          <button type="button" class="tf-btn" data-tf-cmd="justifyFull" title="Căn đều (Ctrl+J)">J</button>
        </div>

        <div class="tf-label">Link (Ctrl+K)</div>
        <div class="tf-row">
          <button type="button" class="tf-btn" data-tf-action="createLink" title="Chèn link (Ctrl+K)">🔗</button>
          <button type="button" class="tf-btn" data-tf-cmd="unlink" title="Bỏ link">⛓️</button>
          <button type="button" class="tf-btn" data-tf-cmd="removeFormat" title="Bỏ định dạng (Ctrl+\\)">Tx</button>
        </div>

        <div class="tf-label">Font chữ</div>
        <div class="tf-row">
          <select id="tfFontFamily" class="tf-select" title="Font chữ" style="min-width:140px;">
            <option value="">Font chữ…</option>
            <option value="Arial, sans-serif">Arial</option>
            <option value="'Times New Roman', serif">Times New Roman</option>
            <option value="Georgia, serif">Georgia</option>
            <option value="Verdana, sans-serif">Verdana</option>
            <option value="'Courier New', monospace">Courier New</option>
            <option value="'Comic Sans MS', cursive">Comic Sans</option>
            <option value="Impact, sans-serif">Impact</option>
            <option value="'Trebuchet MS', sans-serif">Trebuchet MS</option>
            <option value="'Roboto', sans-serif">Roboto</option>
            <option value="'Open Sans', sans-serif">Open Sans</option>
          </select>
          <button type="button" class="tf-btn" data-tf-action="applyFontFamily">Đổi font</button>
        </div>

        <div class="tf-label">Màu & cỡ chữ (Ctrl+Shift+&gt;/&lt; để tăng/giảm)</div>
        <div class="tf-row">
          <label style="display:flex;align-items:center;gap:6px;color:#e5e7eb;font-weight:800;">
            Chữ
            <input id="tfColor" type="color" value="#111827" style="width:44px;height:34px;border:none;background:transparent;cursor:pointer;" />
          </label>
          <button type="button" class="tf-btn" data-tf-action="applyColor">Áp dụng</button>
          <span class="tf-sep"></span>
          <label style="display:flex;align-items:center;gap:6px;color:#e5e7eb;font-weight:800;">
            Nền
            <input id="tfHighlight" type="color" value="#fde68a" style="width:44px;height:34px;border:none;background:transparent;cursor:pointer;" />
          </label>
          <button type="button" class="tf-btn" data-tf-action="applyHighlight">Tô</button>
          <span class="tf-sep"></span>
          <select id="tfFontSize" class="tf-select" title="Cỡ chữ">
            <option value="">Cỡ chữ…</option>
            <option value="10">10px</option>
            <option value="12">12px</option>
            <option value="14">14px</option>
            <option value="16">16px</option>
            <option value="18">18px</option>
            <option value="20">20px</option>
            <option value="22">22px</option>
            <option value="24">24px</option>
            <option value="28">28px</option>
            <option value="32">32px</option>
            <option value="36">36px</option>
            <option value="48">48px</option>
          </select>
          <button type="button" class="tf-btn" data-tf-action="applyFontSize">Đổi cỡ</button>
          <button type="button" class="tf-btn" data-tf-action="increaseFontSize" title="Tăng cỡ (Ctrl+Shift+>)">A+</button>
          <button type="button" class="tf-btn" data-tf-action="decreaseFontSize" title="Giảm cỡ (Ctrl+Shift+<)">A-</button>
        </div>

        <div class="tf-hint" id="tfStatus">Chọn chữ trong editor rồi bấm nút định dạng.</div>
      </div>
    `;

    pop.querySelector('[data-tf-close]').addEventListener('click', () => close());

    pop.addEventListener('mousedown', (e) => {
      // Keep focus/selection in editor
      e.preventDefault();
    });

    pop.addEventListener('click', (e) => {
      const cmdBtn = e.target.closest('button[data-tf-cmd]');
      if (cmdBtn) {
        const cmd = cmdBtn.getAttribute('data-tf-cmd');
        if (cmd) runCommand(cmd);
        return;
      }

      const actionBtn = e.target.closest('button[data-tf-action]');
      if (!actionBtn) return;
      const action = actionBtn.getAttribute('data-tf-action');
      if (!action) return;

      if (action === 'createLink') {
        createLink();
        return;
      }

      if (action === 'applyColor') {
        const c = document.getElementById('tfColor')?.value;
        if (c) applyForeColor(c);
        return;
      }

      if (action === 'applyHighlight') {
        const c = document.getElementById('tfHighlight')?.value;
        if (c) applyHighlight(c);
        return;
      }

      if (action === 'applyFontSize') {
        const px = document.getElementById('tfFontSize')?.value;
        if (px) applyFontSizePx(px);
        return;
      }

      if (action === 'increaseFontSize') {
        changeFontSizeRelative(2);
        return;
      }

      if (action === 'decreaseFontSize') {
        changeFontSizeRelative(-2);
        return;
      }

      if (action === 'applyFontFamily') {
        const font = document.getElementById('tfFontFamily')?.value;
        if (font) applyFontFamily(font);
        return;
      }
    });

    document.body.appendChild(pop);
  }

  function notifyChange() {
    try {
      if (typeof state.onChange === 'function') state.onChange();
    } catch (_) {}
  }

  function setStatus(msg) {
    const el = getHostElById('tfStatus');
    if (!el) return;
    el.textContent = msg || '';
  }

  function saveSelection(targetEl) {
    const prevTarget = state.targetEl;
    const sameTarget = prevTarget === targetEl;

    state.targetEl = targetEl;
    // Only clear saved selection when switching target editors.
    // When user clicks the toolbar, the document selection may move outside
    // the editor; we want to preserve the last valid in-editor range.
    if (!sameTarget) {
      state.range = null;
      state.selectionStart = null;
      state.selectionEnd = null;
    }

    if (!targetEl) return;

    if (targetEl.isContentEditable) {
      const sel = window.getSelection ? window.getSelection() : null;
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0);
        const container = r.commonAncestorContainer;
        const containerEl = container && container.nodeType === 1 ? container : container?.parentElement;
        if (containerEl && (containerEl === targetEl || targetEl.contains(containerEl))) {
          state.range = r.cloneRange();
        }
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
        // Guard against stale ranges after DOM changes.
        try {
          const c = state.range.commonAncestorContainer;
          const cEl = c && c.nodeType === 1 ? c : c?.parentElement;
          if (!cEl || !(cEl === targetEl || targetEl.contains(cEl))) {
            return;
          }
        } catch (_) {}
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

  function watchSelectionWhileOpen(targetEl) {
    if (!targetEl || !targetEl.isContentEditable) return () => {};

    const handler = () => {
      if (!state.isOpen) return;
      if (state.targetEl !== targetEl) return;
      const sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.rangeCount === 0) return;
      const r = sel.getRangeAt(0);
      const container = r.commonAncestorContainer;
      const containerEl = container && container.nodeType === 1 ? container : container?.parentElement;
      if (containerEl && (containerEl === targetEl || targetEl.contains(containerEl))) {
        state.range = r.cloneRange();
      }
    };

    // Listen globally so mouseup outside the editor (e.g., on toolbar)
    // still captures the final selection.
    document.addEventListener('selectionchange', handler);
    window.addEventListener('mouseup', handler, true);
    window.addEventListener('keyup', handler, true);

    return () => {
      document.removeEventListener('selectionchange', handler);
      window.removeEventListener('mouseup', handler, true);
      window.removeEventListener('keyup', handler, true);
    };
  }

  function isEditableSupported() {
    const t = state.targetEl;
    return !!(t && t.isContentEditable);
  }

  function syncRangeFromLiveSelection() {
    const t = state.targetEl;
    if (!t || !t.isContentEditable) return;
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return;
    const r = sel.getRangeAt(0);
    const container = r.commonAncestorContainer;
    const containerEl = container && container.nodeType === 1 ? container : container?.parentElement;
    if (containerEl && (containerEl === t || t.contains(containerEl))) {
      state.range = r.cloneRange();
    }
  }

  function hasNonCollapsedSelection() {
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return false;
    const r = sel.getRangeAt(0);
    return !!(r && !r.collapsed && String(sel.toString() || '').length > 0);
  }

  function runCommand(cmd) {
    if (!isEditableSupported()) {
      setStatus('⚠️ Định dạng chỉ hỗ trợ ô soạn thảo (contenteditable).');
      return;
    }

    // Prefer the live selection if it is still inside the editor.
    syncRangeFromLiveSelection();
    restoreSelection();

    try {
      document.execCommand(cmd, false, null);
      saveSelection(state.targetEl);
      notifyChange();
      setStatus('');
    } catch (_) {
      setStatus('⚠️ Không áp dụng được định dạng.');
    }
  }

  function createLink() {
    if (!isEditableSupported()) {
      setStatus('⚠️ Chèn link chỉ hỗ trợ ô soạn thảo.');
      return;
    }

    const rawUrl = prompt('Nhập link (https://...)');
    if (!rawUrl) return;

    const normalizeUrl = (s) => {
      const u = String(s || '').trim();
      if (!u) return '';
      if (/^https?:\/\//i.test(u)) return u;
      return `https://${u}`;
    };

    const looksLikeUrlText = (s) => {
      const t = String(s || '').trim();
      if (!t) return false;
      return /^(https?:\/\/|www\.)/i.test(t) || /\.[a-z]{2,}(\/|\b)/i.test(t);
    };

    const url = normalizeUrl(rawUrl);
    if (!url) return;

    syncRangeFromLiveSelection();
    restoreSelection();

    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const selectedText = String(sel.toString() || '').trim();

    const makeAnchor = () => {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    };

    try {
      // If user didn't select text (or selected an URL), ask for a short label to display.
      if (range.collapsed || !selectedText || looksLikeUrlText(selectedText)) {
        const defaultLabel = (!selectedText || looksLikeUrlText(selectedText)) ? 'Mở link' : selectedText;
        const label = prompt('Văn bản hiển thị (ngắn)', defaultLabel);
        if (label === null) return;
        const displayText = String(label || '').trim() || 'Mở link';

        // Replace current selection with a labeled anchor
        range.deleteContents();
        const a = makeAnchor();
        a.textContent = displayText;
        range.insertNode(a);

        // Place caret after the inserted link
        const r = document.createRange();
        r.setStartAfter(a);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      } else {
        // Wrap selected content (keeps formatting); display is whatever was selected (typically short text)
        const a = makeAnchor();
        const contents = range.extractContents();
        a.appendChild(contents);
        range.insertNode(a);

        const r = document.createRange();
        r.selectNodeContents(a);
        sel.removeAllRanges();
        sel.addRange(r);
      }

      saveSelection(state.targetEl);
      notifyChange();
      setStatus('');
    } catch (_) {
      setStatus('⚠️ Không chèn được link.');
    }
  }

  function applyForeColor(hex) {
    if (!isEditableSupported()) {
      setStatus('⚠️ Đổi màu chỉ hỗ trợ ô soạn thảo.');
      return;
    }

    syncRangeFromLiveSelection();
    restoreSelection();

    // Force apply to selection only (avoid applying to the whole box or caret state).
    if (!hasNonCollapsedSelection()) {
      setStatus('⚠️ Hãy bôi đen chữ cần đổi màu.');
      return;
    }
    try {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('foreColor', false, hex);
      saveSelection(state.targetEl);
      notifyChange();
      setStatus('');
    } catch (_) {
      setStatus('⚠️ Không đổi được màu chữ.');
    }
  }

  function applyHighlight(hex) {
    if (!isEditableSupported()) {
      setStatus('⚠️ Tô nền chỉ hỗ trợ ô soạn thảo.');
      return;
    }

    syncRangeFromLiveSelection();
    restoreSelection();

    if (!hasNonCollapsedSelection()) {
      setStatus('⚠️ Hãy bôi đen chữ cần tô nền.');
      return;
    }
    try {
      document.execCommand('styleWithCSS', false, true);
      const ok = document.execCommand('hiliteColor', false, hex);
      if (!ok) document.execCommand('backColor', false, hex);
      saveSelection(state.targetEl);
      notifyChange();
      setStatus('');
    } catch (_) {
      setStatus('⚠️ Không tô được nền.');
    }
  }

  function applyFontSizePx(px) {
    if (!isEditableSupported()) {
      setStatus('⚠️ Đổi cỡ chữ chỉ hỗ trợ ô soạn thảo.');
      return;
    }

    syncRangeFromLiveSelection();
    restoreSelection();
    const size = String(px || '').trim();
    if (!size) return;

    if (!hasNonCollapsedSelection()) {
      setStatus('⚠️ Hãy bôi đen chữ cần đổi cỡ.');
      return;
    }

    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    const pxValue = `${size}px`;

    // Prefer execCommand fontSize hack for stability across nested nodes
    try {
      document.execCommand('styleWithCSS', false, true);

      if (!range.collapsed) {
        const ok = document.execCommand('fontSize', false, '7');
        if (ok) {
          const root = state.targetEl;
          if (root) {
            const fonts = root.querySelectorAll('font[size="7"]');
            fonts.forEach((fontEl) => {
              const span = document.createElement('span');
              span.style.fontSize = pxValue;
              while (fontEl.firstChild) span.appendChild(fontEl.firstChild);
              fontEl.parentNode && fontEl.parentNode.replaceChild(span, fontEl);
            });
          }

          saveSelection(state.targetEl);
          notifyChange();
          setStatus('');
          return;
        }
      }
    } catch (_) {
      // fall through to range wrapping
    }

    // Fallback: wrap current selection/caret with a styled span
    try {
      wrapRangeWithSpan(range, { fontSize: pxValue });
      saveSelection(state.targetEl);
      notifyChange();
      setStatus('');
    } catch (_) {
      setStatus('⚠️ Không đổi được cỡ chữ.');
    }
  }

  // Tăng/giảm cỡ chữ tương đối
  function changeFontSizeRelative(delta) {
    if (!isEditableSupported()) {
      setStatus('⚠️ Đổi cỡ chữ chỉ hỗ trợ ô soạn thảo.');
      return;
    }

    syncRangeFromLiveSelection();
    restoreSelection();

    // Nếu chưa bôi đen → select all text trong editor
    if (!hasNonCollapsedSelection()) {
      const t = state.targetEl;
      if (t && t.isContentEditable) {
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(t);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      if (!hasNonCollapsedSelection()) {
        setStatus('⚠️ Không có nội dung để đổi cỡ.');
        return;
      }
    }

    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return;

    // Lấy cỡ chữ hiện tại từ node thực tế
    let currentSize = 16;
    try {
      const node = sel.anchorNode;
      const el = node && node.nodeType === 1 ? node : node?.parentElement;
      if (el) {
        const computed = window.getComputedStyle(el);
        currentSize = parseFloat(computed.fontSize) || 16;
      }
    } catch (_) {}

    const newSize = Math.max(8, Math.min(200, currentSize + delta));
    applyFontSizePx(Math.round(newSize));
  }

  // Áp dụng font chữ
  function applyFontFamily(fontFamily) {
    if (!isEditableSupported()) {
      setStatus('⚠️ Đổi font chỉ hỗ trợ ô soạn thảo.');
      return;
    }

    syncRangeFromLiveSelection();
    restoreSelection();

    if (!hasNonCollapsedSelection()) {
      setStatus('⚠️ Hãy bôi đen chữ cần đổi font.');
      return;
    }

    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    try {
      document.execCommand('styleWithCSS', false, true);
      // Dùng execCommand fontName
      const ok = document.execCommand('fontName', false, fontFamily);
      if (ok) {
        saveSelection(state.targetEl);
        notifyChange();
        setStatus('');
        return;
      }
    } catch (_) {}

    // Fallback: wrap với span
    try {
      wrapRangeWithSpan(range, { fontFamily: fontFamily });
      saveSelection(state.targetEl);
      notifyChange();
      setStatus('');
    } catch (_) {
      setStatus('⚠️ Không đổi được font chữ.');
    }
  }

  function wrapRangeWithSpan(range, styleObj) {
    if (!range) return;
    const span = document.createElement('span');
    if (styleObj && typeof styleObj === 'object') {
      Object.keys(styleObj).forEach((k) => {
        span.style[k] = styleObj[k];
      });
    }

    if (range.collapsed) {
      span.appendChild(document.createTextNode('\u200B'));
      range.insertNode(span);

      const sel = window.getSelection();
      const r = document.createRange();
      r.setStart(span.firstChild, 1);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      return;
    }

    const contents = range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);

    const sel = window.getSelection();
    const r = document.createRange();
    r.selectNodeContents(span);
    sel.removeAllRanges();
    sel.addRange(r);
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function positionPopup(anchorEl, targetEl) {
    const pop = document.getElementById(POPUP_ID);
    if (!pop) return;
    pop.style.display = 'block';
    pop.style.visibility = 'hidden';

    const rect = (anchorEl && anchorEl.getBoundingClientRect)
      ? anchorEl.getBoundingClientRect()
      : (targetEl && targetEl.getBoundingClientRect ? targetEl.getBoundingClientRect() : { left: 20, top: 20, bottom: 20, width: 0, height: 0 });

    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 0;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;

    let left = rect.left;
    let top = rect.bottom + 8;

    if (top + popRect.height > vh - 8) {
      top = rect.top - popRect.height - 8;
    }

    left = clamp(left, 8, Math.max(8, vw - popRect.width - 8));
    top = clamp(top, 8, Math.max(8, vh - popRect.height - 8));

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.visibility = 'visible';
  }

  function open(opts) {
    const targetEl = opts && opts.targetEl ? opts.targetEl : null;
    const anchorEl = opts && opts.anchorEl ? opts.anchorEl : null;
    const containerEl = opts && opts.containerEl ? opts.containerEl : null;
    const inline = !!(opts && (opts.inline || containerEl));

    state.onChange = (opts && typeof opts.onChange === 'function') ? opts.onChange : null;
    state.anchorEl = anchorEl;
    state.containerEl = containerEl;
    state.mode = inline ? 'inline' : 'popup';

    saveSelection(targetEl);

    state.isOpen = true;
    if (typeof state.unbindSelectionWatch === 'function') {
      state.unbindSelectionWatch();
    }
    state.unbindSelectionWatch = watchSelectionWhileOpen(targetEl);

    if (state.mode === 'inline') {
      ensureInlineToolbar(containerEl);
      if (!targetEl) {
        setStatus('⚠️ Không tìm thấy editor để định dạng.');
      } else if (!targetEl.isContentEditable) {
        setStatus('⚠️ Định dạng chỉ hỗ trợ ô soạn thảo (contenteditable).');
      } else {
        setStatus('');
      }
      return;
    }

    ensurePopup();

    const pop = document.getElementById(POPUP_ID);
    pop.style.display = 'block';
    positionPopup(anchorEl, targetEl);

    if (!targetEl) {
      setStatus('⚠️ Không tìm thấy editor để định dạng.');
    } else if (!targetEl.isContentEditable) {
      setStatus('⚠️ Định dạng chỉ hỗ trợ ô soạn thảo (contenteditable).');
    } else {
      setStatus('Chọn chữ trong editor rồi bấm nút định dạng.');
    }
  }

  function close() {
    const pop = document.getElementById(POPUP_ID);
    if (pop) pop.style.display = 'none';
    const inline = document.getElementById(INLINE_ID);
    if (inline) inline.style.display = 'none';
    state.isOpen = false;
    if (typeof state.unbindSelectionWatch === 'function') {
      state.unbindSelectionWatch();
      state.unbindSelectionWatch = null;
    }
  }

  function toggle(opts) {
    if (state.isOpen) {
      close();
      return;
    }
    open(opts);
  }

  document.addEventListener('keydown', (e) => {
    if (!state.isOpen) return;
    if (state.mode !== 'popup') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  // ===== KEYBOARD SHORTCUTS =====
  // Xử lý phím tắt định dạng văn bản thông dụng
  function handleFormatShortcut(e) {
    // Chỉ xử lý khi đang focus vào contenteditable
    const target = e.target;
    if (!target || !target.isContentEditable) return;

    const ctrl = e.ctrlKey || e.metaKey;
    const shift = e.shiftKey;
    const key = e.key?.toLowerCase();

    // Ctrl+B: Bold
    if (ctrl && !shift && key === 'b') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('bold');
      return;
    }

    // Ctrl+I: Italic
    if (ctrl && !shift && key === 'i') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('italic');
      return;
    }

    // Ctrl+U: Underline
    if (ctrl && !shift && key === 'u') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('underline');
      return;
    }

    // Ctrl+Shift+S: Strikethrough
    if (ctrl && shift && key === 's') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('strikeThrough');
      return;
    }

    // Ctrl+Shift+> hoặc Ctrl+.: Tăng cỡ chữ
    if (ctrl && (key === '>' || key === '.' || (shift && key === '.'))) {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      changeFontSizeRelative(2);
      return;
    }

    // Ctrl+Shift+< hoặc Ctrl+,: Giảm cỡ chữ
    if (ctrl && (key === '<' || key === ',' || (shift && key === ','))) {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      changeFontSizeRelative(-2);
      return;
    }

    // Ctrl+L: Căn trái
    if (ctrl && !shift && key === 'l') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('justifyLeft');
      return;
    }

    // Ctrl+E: Căn giữa
    if (ctrl && !shift && key === 'e') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('justifyCenter');
      return;
    }

    // Ctrl+R: Căn phải (cẩn thận với refresh)
    if (ctrl && !shift && key === 'r') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('justifyRight');
      return;
    }

    // Ctrl+J: Căn đều
    if (ctrl && !shift && key === 'j') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('justifyFull');
      return;
    }

    // Ctrl+K: Chèn link
    if (ctrl && !shift && key === 'k') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      createLink();
      return;
    }

    // Ctrl+\: Xóa định dạng
    if (ctrl && !shift && key === '\\') {
      e.preventDefault();
      state.targetEl = target;
      syncRangeFromLiveSelection();
      runCommand('removeFormat');
      return;
    }
  }

  // Đăng ký event listener cho phím tắt
  document.addEventListener('keydown', handleFormatShortcut, true);

  document.addEventListener('mousedown', (e) => {
    if (!state.isOpen) return;
    if (state.mode !== 'popup') return;
    const pop = document.getElementById(POPUP_ID);
    if (!pop) return;
    if (pop.contains(e.target)) return;
    if (state.anchorEl && state.anchorEl.contains && state.anchorEl.contains(e.target)) return;
    const t = state.targetEl;
    if (t && (t === e.target || (t.contains && t.contains(e.target)))) return;
    close();
  });

  window.TextFormatModule = {
    open,
    close,
    toggle
  };
})();
