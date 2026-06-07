(function () {
  function ensureUI() {
    let root = document.getElementById('mmTextBoxOverlay');
    if (root) {
      const ta = root.querySelector('textarea');
      const btnOk = root.querySelector('[data-action="ok"]');
      const btnCancel = root.querySelector('[data-action="cancel"]');
      const titleEl = root.querySelector('[data-role="title"]');
      return { root, ta, btnOk, btnCancel, titleEl };
    }

    root = document.createElement('div');
    root.id = 'mmTextBoxOverlay';
    root.style.position = 'fixed';
    root.style.inset = '0';
    root.style.zIndex = '9999';
    root.style.display = 'none';
    root.style.alignItems = 'center';
    root.style.justifyContent = 'center';
    root.style.background = 'rgba(2, 6, 23, 0.45)';

    const panel = document.createElement('div');
    panel.style.width = 'min(720px, calc(100vw - 24px))';
    panel.style.maxHeight = 'min(520px, calc(100vh - 24px))';
    panel.style.background = '#ffffff';
    panel.style.border = '1px solid #e2e8f0';
    panel.style.borderRadius = '12px';
    panel.style.boxShadow = '0 10px 30px rgba(2,6,23,0.25)';
    panel.style.display = 'flex';
    panel.style.flexDirection = 'column';
    panel.style.overflow = 'hidden';

    const head = document.createElement('div');
    head.style.padding = '10px 12px';
    head.style.borderBottom = '1px solid #e2e8f0';
    head.style.display = 'flex';
    head.style.alignItems = 'center';
    head.style.justifyContent = 'space-between';
    head.style.gap = '10px';

    const titleEl = document.createElement('div');
    titleEl.setAttribute('data-role', 'title');
    titleEl.textContent = 'Chỉnh sửa nội dung';
    titleEl.style.fontWeight = '900';
    titleEl.style.fontSize = '13px';
    titleEl.style.color = '#0f172a';

    const hint = document.createElement('div');
    hint.textContent = 'Ctrl+Enter để lưu, Esc để hủy';
    hint.style.fontSize = '12px';
    hint.style.color = '#64748b';

    head.appendChild(titleEl);
    head.appendChild(hint);

    const body = document.createElement('div');
    body.style.padding = '12px';
    body.style.display = 'flex';
    body.style.flex = '1';
    body.style.minHeight = '0';

    const ta = document.createElement('textarea');
    ta.spellcheck = false;
    ta.style.width = '100%';
    ta.style.height = '100%';
    ta.style.minHeight = '220px';
    ta.style.resize = 'none';
    ta.style.border = '1px solid #cbd5e1';
    ta.style.borderRadius = '10px';
    ta.style.padding = '10px 12px';
    ta.style.fontSize = '14px';
    ta.style.lineHeight = '1.35';
    ta.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ta.style.outline = 'none';

    body.appendChild(ta);

    const foot = document.createElement('div');
    foot.style.padding = '10px 12px';
    foot.style.borderTop = '1px solid #e2e8f0';
    foot.style.display = 'flex';
    foot.style.justifyContent = 'flex-end';
    foot.style.gap = '8px';

    const mkBtn = (label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.border = '1px solid #cbd5e1';
      b.style.background = '#f8fafc';
      b.style.color = '#0f172a';
      b.style.borderRadius = '10px';
      b.style.padding = '8px 10px';
      b.style.cursor = 'pointer';
      b.style.fontWeight = '800';
      b.style.fontSize = '13px';
      return b;
    };

    const btnCancel = mkBtn('Hủy');
    btnCancel.setAttribute('data-action', 'cancel');
    const btnOk = mkBtn('Lưu');
    btnOk.setAttribute('data-action', 'ok');
    btnOk.style.background = '#dbeafe';
    btnOk.style.borderColor = '#bfdbfe';

    foot.appendChild(btnCancel);
    foot.appendChild(btnOk);

    panel.appendChild(head);
    panel.appendChild(body);
    panel.appendChild(foot);
    root.appendChild(panel);
    document.body.appendChild(root);

    return { root, ta, btnOk, btnCancel, titleEl };
  }

  function open(opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const title = String(options.title || 'Chỉnh sửa nội dung');
    const initialText = String(options.initialText || '');
    const onSave = typeof options.onSave === 'function' ? options.onSave : null;

    const ui = ensureUI();
    ui.titleEl.textContent = title;
    ui.ta.value = initialText;
    ui.root.style.display = 'flex';

    const close = () => {
      ui.root.style.display = 'none';
      ui.btnOk.onclick = null;
      ui.btnCancel.onclick = null;
      ui.root.onmousedown = null;
      ui.ta.onkeydown = null;
    };

    ui.btnCancel.onclick = () => close();
    ui.btnOk.onclick = () => {
      const value = ui.ta.value;
      close();
      try { onSave && onSave(value); } catch {}
    };

    // Click outside closes
    ui.root.onmousedown = (e) => {
      if (e && e.target === ui.root) close();
    };

    ui.ta.onkeydown = (e) => {
      if (!e) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        ui.btnOk && ui.btnOk.click();
      }
    };

    window.setTimeout(() => {
      try { ui.ta.focus(); ui.ta.selectionStart = ui.ta.value.length; ui.ta.selectionEnd = ui.ta.value.length; } catch {}
    }, 0);
  }

  window.MindmapTextBox = {
    version: '0.2.0',
    open
  };
})();
