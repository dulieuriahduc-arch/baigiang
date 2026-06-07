(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a7.8 7.8 0 0 0 .1-6l2-1.2-2-3.5-2.3 1a8 8 0 0 0-5.2-3L11.5 0h-4L7 2.3a8 8 0 0 0-5.2 3l-2.3-1-2 3.5L-.4 9a7.8 7.8 0 0 0 .1 6L-2.3 16.2l2 3.5 2.3-1a8 8 0 0 0 5.2 3L7.5 24h4l.5-2.3a8 8 0 0 0 5.2-3l2.3 1 2-3.5z"/></svg>';

  S.registerEditorTool({
    id: 'more.advanced',
    row: 1,
    group: 'More',
    order: 10,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thuộc tính nâng cao', label: ctx.showAdvanced ? 'Ẩn' : '⚙', iconSvg: ICON });
      btn.addEventListener('click', () => ctx.toggleAdvanced());
      host.appendChild(btn);
    }
  });
})();
