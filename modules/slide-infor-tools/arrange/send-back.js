(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h12v9H8z"/><path d="M4 11h12v9H4z"/></svg>';

  S.registerEditorTool({
    id: 'arrange.back',
    row: 1,
    group: 'Arrange',
    order: 20,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Đưa xuống dưới', label: 'Xuống', iconSvg: ICON });
      const disabled = !ctx.selectedId;
      ctx.setDisabled(btn, disabled);
      btn.addEventListener('click', () => ctx.sendBack());
      host.appendChild(btn);
    }
  });
})();
