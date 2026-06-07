(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.3L20 9l-4 3.9.9 5.6L12 16.8 7.1 18.5 8 12.9 4 9l5.4-.7L12 3z"/></svg>';

  const ICONS = [
    '✓', '✗', '★', '☆', '❤', '💚', '💙', '🔴', '🟢', '🔵',
    '→', '←', '↑', '↓', '↔', '↕', '①', '②', '③', '④',
    '△', '□', '◇', '⭐', '📌', '🎯', '❓', '❗', '⚠️', '💡',
    '📚', '✏️', '📝', '🎓', '🏆', '🥇', '👍', '👏', '🙂', '😀',
    '±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '√', '∑'
  ];

  function closePopup(state) {
    try {
      if (state && state.popupEl) state.popupEl.remove();
    } catch (_) {}
    if (state) state.popupEl = null;
  }

  function appendIconToSelection(ctx, icon) {
    const v = String(icon || '').trim();
    if (!v) return;

    const selected = (typeof ctx.getSelected === 'function') ? ctx.getSelected() : null;
    const isText = selected && String(selected.type || '') === 'text';

    if (!isText) {
      ctx.add('text', { html: escapeHtml(v) });
      return;
    }

    const html = String(selected.html || '');
    selected.html = html ? `${html}${escapeHtml(v)}` : escapeHtml(v);
    try { ctx.notifyUiChanged(true); } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showPopup(ctx, anchorEl, state) {
    closePopup(state);

    const popup = document.createElement('div');
    popup.style.cssText = [
      'position:fixed',
      'z-index:100000',
      'background:#fff',
      'border:1px solid #e2e8f0',
      'border-radius:10px',
      'box-shadow:0 10px 30px rgba(15,23,42,0.22)',
      'padding:8px',
      'max-width:320px'
    ].join(';');

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(10,1fr);gap:4px;';

    ICONS.forEach((icon) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = icon;
      item.title = `Chèn ${icon}`;
      item.style.cssText = 'width:28px;height:28px;border:1px solid #e2e8f0;background:#fff;border-radius:6px;cursor:pointer;font-size:16px;line-height:1;';
      item.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        appendIconToSelection(ctx, icon);
        closePopup(state);
      });
      grid.appendChild(item);
    });

    const customRow = document.createElement('div');
    customRow.style.cssText = 'display:flex;gap:6px;align-items:center;margin-top:8px;';

    const customInput = document.createElement('input');
    customInput.type = 'text';
    customInput.placeholder = 'Ký hiệu...';
    customInput.maxLength = 8;
    customInput.style.cssText = 'flex:1;height:28px;border:1px solid #cbd5e1;border-radius:6px;padding:0 8px;font-size:13px;';

    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.textContent = 'Chèn';
    customBtn.style.cssText = 'height:28px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:0 10px;cursor:pointer;font-size:12px;font-weight:600;';

    const doInsertCustom = (ev) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      const val = String(customInput.value || '').trim();
      if (!val) return;
      appendIconToSelection(ctx, val);
      closePopup(state);
    };

    customBtn.addEventListener('click', doInsertCustom);
    customInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') doInsertCustom(ev);
    });

    customRow.appendChild(customInput);
    customRow.appendChild(customBtn);
    popup.appendChild(grid);
    popup.appendChild(customRow);

    document.body.appendChild(popup);
    state.popupEl = popup;

    const r = anchorEl.getBoundingClientRect();
    const pr = popup.getBoundingClientRect();
    const left = Math.max(10, Math.min(window.innerWidth - pr.width - 10, r.left));
    const top = Math.max(10, Math.min(window.innerHeight - pr.height - 10, r.bottom + 6));
    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(top)}px`;

    const onDocDown = (ev) => {
      const t = ev.target;
      if (popup.contains(t) || anchorEl.contains(t)) return;
      closePopup(state);
      document.removeEventListener('mousedown', onDocDown, true);
    };
    document.addEventListener('mousedown', onDocDown, true);
  }

  S.registerEditorTool({
    id: 'insert.icon',
    row: 1,
    group: 'Insert',
    order: 22,
    render: ({ ctx, host }) => {
      const state = { popupEl: null };
      const btn = ctx.createIconButton({ title: 'Chèn icon/ký hiệu', label: 'Icon', iconSvg: ICON });
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        showPopup(ctx, btn, state);
      });
      host.appendChild(btn);
    }
  });
})();
