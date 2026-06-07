(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10"/><path d="M7 11h10"/><path d="M7 15h6"/><path d="M5 3h14a2 2 0 0 1 2 2v12l-4 4H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>';

  S.registerEditorTool({
    id: 'insert.note',
    row: 1,
    group: 'Insert',
    order: 18,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm chú thích (popup)', label: 'Note', iconSvg: ICON });
      btn.addEventListener('click', () => ctx.add('note'));
      host.appendChild(btn);
    }
  });
})();
