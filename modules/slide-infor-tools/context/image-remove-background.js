(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M7 7v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7"/><path d="M9 7l1-2h4l1 2"/><path d="M9 11h6"/><path d="M9 15h6"/></svg>';

  S.registerEditorTool({
    id: 'image.removeBackground',
    row: 2,
    group: 'Media',
    order: 40,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = !!(el && el.type === 'image' && String(el.url || '').trim());

      const btn = ctx.createIconButton({
        title: 'Xóa nền ảnh đang chọn (beta)\n- Cần lưu bài giảng trước\n- Ảnh sẽ được lưu thành PNG trong thư mục bài giảng',
        label: 'Xóa nền',
        iconSvg: ICON
      });
      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', async () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'image') return;
        const url = String(cur.url || '').trim();
        if (!url) return;

        if (!window.MediaBackgroundRemove?.removeBackgroundFromImageBlob) {
          alert('❌ Chưa nạp module xóa nền ảnh');
          return;
        }
        if (!ctx.onRequestUploadBlob) {
          alert('❌ Không có cơ chế upload ảnh (hãy dùng trong visual-editor)');
          return;
        }

        try {
          ctx.setDisabled(btn, true);
          btn.title = 'Đang xóa nền…';

          const fetchUrl = url.startsWith('data/') ? '/' + url : url;
          const resp = await fetch(fetchUrl);
          const blob = await resp.blob();
          if (!String(blob?.type || '').toLowerCase().startsWith('image/')) {
            alert('URL hiện tại không phải ảnh');
            return;
          }

          const outBlob = await window.MediaBackgroundRemove.removeBackgroundFromImageBlob(blob, { maxDim: 1200, tolerance: 42, feather: 2, autoTolerance: true, edgeSample: 2 });
          const next = await ctx.onRequestUploadBlob({
            blob: outBlob,
            filename: `rm_bg_${Date.now()}.png`,
            oldUrl: url,
            kind: 'image',
            selectedElId: cur.id
          });

          if (next && typeof next === 'string' && String(next).trim()) {
            cur.url = String(next).trim();
            ctx.notifyUiChanged(true);
          }
        } catch (e) {
          console.error(e);
          alert('❌ Không thể xóa nền ảnh');
        } finally {
          // Ribbon rerender will refresh disabled state; still try to restore quickly.
          try { ctx.setDisabled(btn, false); } catch {}
        }
      });

      host.appendChild(btn);
    }
  });
})();
