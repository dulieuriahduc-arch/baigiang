(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 14l5-5 5 5"/><path d="M7 19l5-5 5 5"/></svg>';
  const ICON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5"/><path d="M7 5l5 5 5-5"/></svg>';

  S.registerEditorTool({
    id: 'insert.collapseTopPanel',
    row: 1,
    group: 'Insert',
    // Put immediately before Layout (layoutPresets has order 5)
    order: 4,
    render: ({ ctx, host }) => {
      const canToggle = typeof ctx.onToggleRibbon === 'function';

      const btn = ctx.createIconButton({
        title: 'Thu/Hiện thanh ribbon',
        label: 'Thu lên',
        iconSvg: ICON_UP
      });

      const sync = () => {
        const collapsed = (typeof ctx.getRibbonCollapsed === 'function') ? !!ctx.getRibbonCollapsed() : false;
        const label = collapsed ? 'Hiện lại' : 'Thu lên';
        const title = collapsed ? 'Hiện thanh ribbon' : 'Thu gọn thanh ribbon';
        const icon = collapsed ? ICON_DOWN : ICON_UP;

        try { btn.title = title; } catch {}
        const lab = btn.querySelector('.sli-toollabel');
        if (lab) lab.textContent = label;
        const ic = btn.querySelector('.sli-ic');
        if (ic) ic.innerHTML = icon;
      };

      ctx.setDisabled(btn, !canToggle);
      sync();

      btn.addEventListener('click', () => {
        if (!canToggle) return;
        try { ctx.onToggleRibbon(); } catch (_) {}
        // Update button state without rerendering ribbon (avoid marking design dirty)
        setTimeout(sync, 0);
      });

      host.appendChild(btn);
    }
  });
})();
