(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const THEMES = [
    { id: 'blue', label: '🔵 Xanh dương', color: '#1e40af' },
    { id: 'green', label: '🟢 Xanh lá', color: '#166534' },
    { id: 'purple', label: '🟣 Tím', color: '#6b21a8' },
    { id: 'orange', label: '🟠 Cam', color: '#c2410c' },
    { id: 'red', label: '🔴 Đỏ', color: '#b91c1c' },
    { id: 'gray', label: '⚪ Xám', color: '#334155' },
    { id: 'teal', label: '🩵 Ngọc', color: '#0f766e' },
    { id: 'pink', label: '🩷 Hồng', color: '#be185d' }
  ];

  const ICONS = ['📌', '📖', '📝', '💡', '🎯', '✅', '❓', '💬', '📚', '👁️', '✏️', '🎓', '📋', '⚡', '🔥', '🌟', '🎉', '🔔', '📊', '🧩'];

  function getSelectedSection(ctx) {
    const el = ctx.getSelected ? ctx.getSelected() : null;
    if (!el || el.type !== 'section') return null;
    return el;
  }

  // Section Theme selector
  S.registerEditorTool({
    id: 'context.section.theme',
    row: 2,
    group: 'Section',
    order: 10,
    isVisible: ({ selection }) => selection && selection.type === 'section',
    render: ({ ctx, host }) => {
      const wrap = document.createElement('div');
      wrap.className = 'sli-ribbon-item';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

      const label = document.createElement('span');
      label.textContent = 'Màu:';
      label.style.cssText = 'font-size:12px; font-weight:600; color:#64748b;';
      wrap.appendChild(label);

      const select = document.createElement('select');
      select.style.cssText = 'padding:4px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:13px; background:#fff;';
      
      THEMES.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.label;
        select.appendChild(opt);
      });

      const el = getSelectedSection(ctx);
      if (el) select.value = el.theme || 'blue';

      select.addEventListener('change', () => {
        const el = getSelectedSection(ctx);
        if (!el) return;
        el.theme = select.value;
        ctx.notifyUiChanged(false);
      });

      wrap.appendChild(select);
      host.appendChild(wrap);
    }
  });

  // Section Icon selector
  S.registerEditorTool({
    id: 'context.section.icon',
    row: 2,
    group: 'Section',
    order: 20,
    isVisible: ({ selection }) => selection && selection.type === 'section',
    render: ({ ctx, host }) => {
      const wrap = document.createElement('div');
      wrap.className = 'sli-ribbon-item';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

      const label = document.createElement('span');
      label.textContent = 'Icon:';
      label.style.cssText = 'font-size:12px; font-weight:600; color:#64748b;';
      wrap.appendChild(label);

      const select = document.createElement('select');
      select.style.cssText = 'padding:4px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:16px; background:#fff;';
      
      ICONS.forEach(ic => {
        const opt = document.createElement('option');
        opt.value = ic;
        opt.textContent = ic;
        select.appendChild(opt);
      });

      const el = getSelectedSection(ctx);
      if (el) select.value = el.icon || '📌';

      select.addEventListener('change', () => {
        const el = getSelectedSection(ctx);
        if (!el) return;
        el.icon = select.value;
        ctx.notifyUiChanged(false);
      });

      wrap.appendChild(select);
      host.appendChild(wrap);
    }
  });

  // Section Title editor
  S.registerEditorTool({
    id: 'context.section.title',
    row: 2,
    group: 'Section',
    order: 30,
    isVisible: ({ selection }) => selection && selection.type === 'section',
    render: ({ ctx, host }) => {
      const wrap = document.createElement('div');
      wrap.className = 'sli-ribbon-item';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

      const label = document.createElement('span');
      label.textContent = 'Tiêu đề:';
      label.style.cssText = 'font-size:12px; font-weight:600; color:#64748b;';
      wrap.appendChild(label);

      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Tiêu đề mục';
      input.style.cssText = 'padding:4px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:13px; width:160px;';

      const el = getSelectedSection(ctx);
      if (el) input.value = el.title || '';

      input.addEventListener('input', () => {
        const el = getSelectedSection(ctx);
        if (!el) return;
        el.title = input.value;
        ctx.notifyUiChanged(false);
      });

      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });

  // Section Badge editor
  S.registerEditorTool({
    id: 'context.section.badge',
    row: 2,
    group: 'Section',
    order: 40,
    isVisible: ({ selection }) => selection && selection.type === 'section',
    render: ({ ctx, host }) => {
      const wrap = document.createElement('div');
      wrap.className = 'sli-ribbon-item';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

      const label = document.createElement('span');
      label.textContent = 'Badge:';
      label.style.cssText = 'font-size:12px; font-weight:600; color:#64748b;';
      wrap.appendChild(label);

      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'VD: 10 phút';
      input.style.cssText = 'padding:4px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:13px; width:100px;';

      const el = getSelectedSection(ctx);
      if (el) input.value = el.badge || '';

      input.addEventListener('input', () => {
        const el = getSelectedSection(ctx);
        if (!el) return;
        el.badge = input.value;
        ctx.notifyUiChanged(false);
      });

      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });

  // Section Collapsed toggle
  S.registerEditorTool({
    id: 'context.section.collapsed',
    row: 2,
    group: 'Section',
    order: 50,
    isVisible: ({ selection }) => selection && selection.type === 'section',
    render: ({ ctx, host }) => {
      const wrap = document.createElement('div');
      wrap.className = 'sli-ribbon-item';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

      const label = document.createElement('label');
      label.style.cssText = 'display:flex; align-items:center; gap:4px; font-size:12px; font-weight:600; color:#64748b; cursor:pointer;';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.style.cssText = 'width:16px; height:16px; cursor:pointer;';

      const el = getSelectedSection(ctx);
      if (el) checkbox.checked = !!el.collapsed;

      checkbox.addEventListener('change', () => {
        const el = getSelectedSection(ctx);
        if (!el) return;
        el.collapsed = checkbox.checked;
        ctx.notifyUiChanged(false);
      });

      label.appendChild(checkbox);
      label.appendChild(document.createTextNode('Mặc định thu gọn'));

      wrap.appendChild(label);
      host.appendChild(wrap);
    }
  });
})();
