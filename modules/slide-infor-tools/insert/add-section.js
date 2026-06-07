(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>';

  S.registerEditorTool({
    id: 'insert.section',
    row: 1,
    group: 'Insert',
    order: 35, // After Note (30), before Mindmap (40)
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm mục thu gọn', label: 'Mục', iconSvg: ICON });
      btn.addEventListener('click', () => {
        ctx.add('section');
      });
      host.appendChild(btn);
    }
  });
})();
