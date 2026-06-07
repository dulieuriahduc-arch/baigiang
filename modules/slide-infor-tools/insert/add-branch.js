(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18c5-6 11-6 16 0"/><path d="M4 6c5 6 11 6 16 0"/></svg>';

  S.registerEditorTool({
    id: 'insert.branch',
    row: 1,
    group: 'Insert',
    order: 55,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm nhánh', label: 'Branch', iconSvg: ICON });
      btn.addEventListener('click', () => ctx.add('branch'));
      host.appendChild(btn);
    }
  });
})();
