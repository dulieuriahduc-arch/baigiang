(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 17v-6"/><path d="M12 17v-9"/><path d="M16 17v-4"/></svg>';

  S.registerEditorTool({
    id: 'insert.chart',
    row: 1,
    group: 'Insert',
    order: 60,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm biểu đồ', label: 'Chart', iconSvg: ICON });
      btn.addEventListener('click', () => {
        const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
        const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
        if (sel && sel.type === 'text') {
          ctx.add('chart', { box: { x: sel.x, y: sel.y, w: sel.w, h: sel.h, rotate: sel.rotate } });
        } else {
          ctx.add('chart');
        }
      });
      host.appendChild(btn);
    }
  });
})();
