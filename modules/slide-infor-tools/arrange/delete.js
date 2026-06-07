(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 14h10l1-14"/><path d="M9 7V4h6v3"/></svg>';

  S.registerEditorTool({
    id: 'arrange.delete',
    row: 1,
    group: 'Arrange',
    order: 30,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Xóa đối tượng', label: 'Xóa', iconSvg: ICON, danger: true });
      const disabled = !ctx.selectedId;
      ctx.setDisabled(btn, disabled);
      btn.addEventListener('click', () => ctx.delSelected());
      host.appendChild(btn);
    }
  });
})();
