(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 13l2-2 3 3 2-2 3 3"/><circle cx="9" cy="9" r="1"/></svg>';

  let _fileInput = null;
  let _fileCb = null;
  function pickImageFile(cb) {
    if (!_fileInput) {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*,.png,.jpg,.jpeg,.webp,.gif,.svg';
      inp.style.display = 'none';
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0] ? inp.files[0] : null;
        try { inp.value = ''; } catch (_) {}
        const fn = _fileCb;
        _fileCb = null;
        if (typeof fn === 'function') fn(f);
      });
      document.body.appendChild(inp);
      _fileInput = inp;
    }
    _fileCb = cb;
    try { _fileInput.click(); } catch (_) {}
  }

  S.registerEditorTool({
    id: 'insert.image',
    row: 1,
    group: 'Insert',
    order: 30,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm ảnh', label: 'Ảnh', iconSvg: ICON });
      btn.addEventListener('click', () => {
        if (!ctx || typeof ctx.add !== 'function') return;

        // If no upload capability, fallback to legacy behavior (add element, then set URL in props).
        const canUpload = (typeof ctx.onRequestUploadBlob === 'function');
        if (!canUpload) {
          ctx.add('image', { asPageBackground: true });
          return;
        }

        pickImageFile(async (file) => {
          if (!file) return;

          try { btn.title = 'Đang upload ảnh…'; } catch (_) {}
          try { ctx.setDisabled(btn, true); } catch (_) {}

          try {
            const uploadedUrl = await ctx.onRequestUploadBlob({
              blob: file,
              filename: String(file.name || `image_${Date.now()}.png`),
              oldUrl: '',
              kind: 'image'
            });

            if (!uploadedUrl || typeof uploadedUrl !== 'string') {
              alert('❌ Upload ảnh thất bại');
              return;
            }

            ctx.add('image', { url: String(uploadedUrl).trim(), asPageBackground: true });
            try { ctx.notifyUiChanged(true); } catch (_) {}
          } catch (e) {
            console.error(e);
            alert('❌ Không thể thêm ảnh');
          } finally {
            try { ctx.setDisabled(btn, false); } catch (_) {}
            try { btn.title = 'Thêm ảnh'; } catch (_) {}
          }
        });
      });
      host.appendChild(btn);
    }
  });
})();
