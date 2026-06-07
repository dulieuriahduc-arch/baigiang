(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M10 6v14"/><path d="M14 6v14"/><path d="M7 20h10"/></svg>';

  S.registerEditorTool({
    id: 'insert.text',
    row: 1,
    group: 'Insert',
    order: 10,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm văn bản', label: 'Text', iconSvg: ICON });
      btn.addEventListener('click', () => ctx.add('text'));
      host.appendChild(btn);
    }
  });
})();
