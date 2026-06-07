(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>';

  let popupEl = null;

  function hidePopup() {
    if (popupEl) {
      popupEl.remove();
      popupEl = null;
    }
  }

  function showPopup(ctx, anchorRect) {
    hidePopup();

    const SLS = window.SlideLayoutSections;
    if (!SLS || typeof SLS.getTemplates !== 'function') {
      alert('Module SlideLayoutSections chưa được tải.');
      return;
    }

    const templates = SLS.getTemplates();
    if (!templates || !templates.length) {
      alert('Chưa có layout templates nào.');
      return;
    }

    popupEl = document.createElement('div');
    popupEl.className = 'sli-layout-template-popup';
    popupEl.style.cssText = `
      position: fixed;
      z-index: 100000;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.18);
      padding: 16px;
      min-width: 320px;
      max-width: 420px;
      max-height: 80vh;
      overflow-y: auto;
    `;

    const title = document.createElement('div');
    title.style.cssText = 'font-size:16px; font-weight:800; color:#1e293b; margin-bottom:12px; display:flex; align-items:center; gap:8px;';
    title.innerHTML = '📐 Chọn layout mẫu';
    popupEl.appendChild(title);

    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:13px; color:#64748b; margin-bottom:16px; line-height:1.5;';
    hint.textContent = 'Các layout này thêm các mục thu gọn (section) phù hợp cho HTMLPage hoặc SlideInfor dài.';
    popupEl.appendChild(hint);

    const list = document.createElement('div');
    list.style.cssText = 'display:flex; flex-direction:column; gap:8px;';

    templates.forEach(tmpl => {
      const item = document.createElement('button');
      item.type = 'button';
      item.style.cssText = `
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        padding: 14px 16px;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        background: #f8fafc;
        cursor: pointer;
        text-align: left;
        transition: all 0.2s ease;
        width: 100%;
      `;
      item.addEventListener('mouseenter', () => {
        item.style.background = '#eff6ff';
        item.style.borderColor = '#3b82f6';
      });
      item.addEventListener('mouseleave', () => {
        item.style.background = '#f8fafc';
        item.style.borderColor = '#e2e8f0';
      });

      const nameEl = document.createElement('div');
      nameEl.style.cssText = 'font-size:15px; font-weight:700; color:#1e293b;';
      nameEl.textContent = tmpl.name;
      item.appendChild(nameEl);

      const descEl = document.createElement('div');
      descEl.style.cssText = 'font-size:13px; color:#64748b;';
      descEl.textContent = tmpl.desc;
      item.appendChild(descEl);

      item.addEventListener('click', () => {
        if (!confirm(`Áp dụng layout "${tmpl.name}"?\n\nLưu ý: Các element hiện tại sẽ bị thay thế.`)) return;
        
        try {
          const design = ctx.design;
          if (!design) {
            alert('Không tìm thấy design.');
            return;
          }

          const ok = SLS.applyTemplate(design, tmpl.id);
          if (ok) {
            ctx.notifyUiChanged(false);
            hidePopup();
          } else {
            alert('Không thể áp dụng layout.');
          }
        } catch (e) {
          console.error(e);
          alert('Lỗi khi áp dụng layout: ' + e.message);
        }
      });

      list.appendChild(item);
    });

    popupEl.appendChild(list);

    // Close button
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
      position: absolute;
      top: 12px;
      right: 12px;
      width: 28px;
      height: 28px;
      border: none;
      background: #f1f5f9;
      border-radius: 8px;
      cursor: pointer;
      font-size: 14px;
      color: #64748b;
    `;
    closeBtn.addEventListener('click', hidePopup);
    popupEl.appendChild(closeBtn);

    document.body.appendChild(popupEl);

    // Position popup - always show ABOVE the ribbon button
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = popupEl.getBoundingClientRect();
    
    let left = anchorRect ? (anchorRect.left + anchorRect.width / 2) : vw / 2;
    // Always position above the anchor button
    let top = anchorRect ? (anchorRect.top - rect.height - 8) : vh / 3;

    // Keep within viewport bounds
    if (left + rect.width / 2 > vw - 20) left = vw - rect.width / 2 - 20;
    if (left - rect.width / 2 < 20) left = rect.width / 2 + 20;
    if (top < 20) top = 20; // If too high, keep at top

    popupEl.style.left = Math.round(left - rect.width / 2) + 'px';
    popupEl.style.top = Math.round(top) + 'px';

    // Click outside to close
    setTimeout(() => {
      document.addEventListener('mousedown', function onClickOut(ev) {
        if (popupEl && !popupEl.contains(ev.target)) {
          hidePopup();
          document.removeEventListener('mousedown', onClickOut);
        }
      });
    }, 100);
  }

  S.registerEditorTool({
    id: 'insert.section-templates',
    row: 1,
    group: 'Insert',
    order: 36, // Right after section
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Chèn layout mẫu', label: 'Layout', iconSvg: ICON });
      btn.addEventListener('click', (ev) => {
        const rect = btn.getBoundingClientRect();
        showPopup(ctx, rect);
      });
      host.appendChild(btn);
    }
  });
})();
