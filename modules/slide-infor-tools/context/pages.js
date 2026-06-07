(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON_PREV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
  const ICON_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
  const ICON_ADD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
  const ICON_DUP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><rect x="2" y="2" width="13" height="13" rx="2"/></svg>';
  const ICON_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';

  S.registerEditorTool({
    id: 'context.pages',
    row: 1,
    group: 'Context',
    order: 1,
    render: ({ ctx, host }) => {
      const count = (typeof ctx.getPageCount === 'function') ? Number(ctx.getPageCount() || 1) : 1;
      const idx0 = (typeof ctx.getActivePageIndex === 'function') ? Number(ctx.getActivePageIndex() || 0) : 0;
      const idx = Number.isFinite(idx0) ? idx0 : 0;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl';
      wrap.title = 'Trang (nhiều trang trong 1 slide Info)';

      const label = document.createElement('div');
      label.className = 'sli-ctrl-label';
      label.textContent = `Trang ${Math.min(count, idx + 1)}/${Math.max(1, count)}`;
      wrap.appendChild(label);

      const btnPrev = ctx.createIconButton({ title: 'Trang trước', iconSvg: ICON_PREV });
      const btnNext = ctx.createIconButton({ title: 'Trang sau', iconSvg: ICON_NEXT });
      const btnAdd = ctx.createIconButton({ title: 'Thêm trang', iconSvg: ICON_ADD });
      const btnDup = ctx.createIconButton({ title: 'Nhân bản trang', iconSvg: ICON_DUP });
      const btnDel = ctx.createIconButton({ title: 'Xóa trang', iconSvg: ICON_TRASH, danger: true });

      btnPrev.addEventListener('click', () => {
        if (typeof ctx.setActivePageIndex !== 'function') return;
        ctx.setActivePageIndex(idx - 1);
      });
      btnNext.addEventListener('click', () => {
        if (typeof ctx.setActivePageIndex !== 'function') return;
        ctx.setActivePageIndex(idx + 1);
      });
      btnAdd.addEventListener('click', () => {
        if (typeof ctx.addPage !== 'function') return;
        ctx.addPage();
      });
      btnDup.addEventListener('click', () => {
        if (typeof ctx.duplicatePage !== 'function') return;
        ctx.duplicatePage();
      });
      btnDel.addEventListener('click', () => {
        if (typeof ctx.deletePage !== 'function') return;
        ctx.deletePage();
      });

      ctx.setDisabled(btnPrev, idx <= 0);
      ctx.setDisabled(btnNext, idx >= count - 1);
      ctx.setDisabled(btnDel, count <= 1);

      wrap.appendChild(btnPrev);
      wrap.appendChild(btnNext);
      wrap.appendChild(btnAdd);
      wrap.appendChild(btnDup);
      wrap.appendChild(btnDel);

      host.appendChild(wrap);
    }
  });
})();
