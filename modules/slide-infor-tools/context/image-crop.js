(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>';

  S.registerEditorTool({
    id: 'image.crop',
    row: 2,
    group: 'Media',
    order: 30,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = !!(el && el.type === 'image' && String(el.url || '').trim());

      const btn = ctx.createIconButton({
        title: 'Cắt ảnh đang chọn\n- Cần lưu bài giảng trước\n- Ảnh sẽ được lưu thành PNG trong thư mục bài giảng',
        label: 'Cắt ảnh',
        iconSvg: ICON
      });
      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', async () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'image') return;
        let url = String(cur.url || '').trim();
        if (!url) return;

        if (!window.MediaImageCrop?.cropImageBlobInteractive) {
          alert('❌ Chưa nạp module cắt ảnh');
          return;
        }
        if (!ctx.onRequestUploadBlob) {
          alert('❌ Không có cơ chế upload ảnh (hãy dùng trong visual-editor)');
          return;
        }

        try {
          ctx.setDisabled(btn, true);
          btn.title = 'Đang mở công cụ cắt ảnh…';

          // If remote URL, try to import it into lesson assets first (more reliable fetch/CORS)
          if (/^https?:\/\//i.test(url) && ctx.onRequestImportUrl) {
            try {
              const imported = await ctx.onRequestImportUrl({
                url,
                oldUrl: url,
                kind: 'image',
                selectedElId: cur.id
              });
              if (imported && typeof imported === 'string' && String(imported).trim()) {
                url = String(imported).trim();
                cur.url = url;
                ctx.notifyUiChanged(true);
              }
            } catch (_) {}
          }

          const fetchUrl = url.startsWith('data/') ? '/' + url : url;
          const resp = await fetch(fetchUrl);
          const blob = await resp.blob();
          if (!String(blob?.type || '').toLowerCase().startsWith('image/')) {
            alert('URL hiện tại không phải ảnh');
            return;
          }

          const outBlob = await window.MediaImageCrop.cropImageBlobInteractive(blob);
          if (!outBlob) return; // cancelled

          btn.title = 'Đang lưu ảnh…';
          const next = await ctx.onRequestUploadBlob({
            blob: outBlob,
            filename: `crop_${Date.now()}.png`,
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
          alert('❌ Không thể cắt ảnh');
        } finally {
          try { ctx.setDisabled(btn, false); } catch {}
        }
      });

      host.appendChild(btn);
    }
  });
})();
