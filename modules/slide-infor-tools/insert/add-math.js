(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  // Math symbol icon: ∑ (sigma) with fraction bar
  const ICON = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <text x="12" y="17" text-anchor="middle" font-size="16" font-weight="bold" fill="currentColor" font-family="serif">∑</text>
  </svg>`;

  function escCssId(id) {
    const s = String(id ?? '');
    try {
      if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(s);
    } catch {}
    return s.replace(/[^a-zA-Z0-9_\-]/g, (m) => `\\${m}`);
  }

  function focusTextNode(node) {
    if (!node) return false;
    try {
      node.focus({ preventScroll: true });
    } catch {
      try { node.focus(); } catch { return false; }
    }

    // Place caret at end
    try {
      const sel = window.getSelection && window.getSelection();
      if (sel && typeof document.createRange === 'function') {
        const range = document.createRange();
        range.selectNodeContents(node);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch {}

    return true;
  }

  function openMathPopup({ ctx, host }) {
    const mm = window.MathFormulaModule;
    if (!mm || typeof mm.open !== 'function') {
      alert('Chưa tải module công thức toán học.');
      return;
    }

    const root = host && host.closest ? (host.closest('.sli-editor') || host.closest('.sli-topbar') || document) : document;
    const stage = root.querySelector ? root.querySelector('.sli-stage') : null;
    const cur = ctx.getSelected();
    const isText = cur && String(cur.type || '') === 'text';

    // Nếu đang chọn text element, mở popup với target là element đó
    if (isText && cur.id && stage) {
      const node = stage.querySelector(`.sli-el.sli-text[data-el="${escCssId(cur.id)}"]`);
      if (node) {
        focusTextNode(node);
        mm.open({ targetEl: node });
        return;
      }
    }

    // Nếu không có text element được chọn, mở popup với callback để tạo text element mới
    mm.open({
      targetEl: null,
      onInsert: (latex) => {
        // Tạo text element mới với công thức
        const html = `<span class="katex-formula" data-latex="${escapeHtml(latex)}">\\(${escapeHtml(latex)}\\)</span>`;
        try {
          ctx.add('text', { html: html });
        } catch (e) {
          console.warn('[Math tool] add text with formula failed', e);
        }
      }
    });
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  S.registerEditorTool({
    id: 'insert.math',
    row: 1,
    group: 'Insert',
    order: 85,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Chèn công thức Toán/Lý/Hóa (∑, √, ∫)', label: '∑', iconSvg: ICON });

      // Keep editor selection from being lost on click
      btn.addEventListener('pointerdown', (ev) => {
        try { ev.preventDefault(); } catch {}
      });

      btn.addEventListener('click', (ev) => {
        try {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
        } catch {}
        openMathPopup({ ctx, host });
      });

      host.appendChild(btn);
    }
  });
})();
