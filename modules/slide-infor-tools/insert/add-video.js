(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="6" width="12" height="12" rx="2"/><path d="M16 10l4-2v8l-4-2z"/></svg>';

  let _fileInput = null;
  let _fileCb = null;
  function pickVideoFile(cb) {
    if (!_fileInput) {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'video/*,.mp4,.webm,.mov,.mkv,.avi';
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
    id: 'insert.video',
    row: 1,
    group: 'Insert',
    order: 40,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm video', label: 'Video', iconSvg: ICON });
      btn.addEventListener('click', () => {
        if (!ctx || typeof ctx.add !== 'function') return;

        // If no upload capability, fallback to legacy behavior (add element, then set URL in props).
        const canUpload = (typeof ctx.onRequestUploadBlob === 'function');
        if (!canUpload) {
          ctx.add('video', { asPageBackground: true });
          return;
        }

        pickVideoFile(async (file) => {
          if (!file) return;

          try { btn.title = 'Đang upload video…'; } catch (_) {}
          try { ctx.setDisabled(btn, true); } catch (_) {}

          try {
            const uploadedUrl = await ctx.onRequestUploadBlob({
              blob: file,
              filename: String(file.name || `video_${Date.now()}.mp4`),
              oldUrl: '',
              kind: 'video'
            });

            if (!uploadedUrl || typeof uploadedUrl !== 'string') {
              alert('❌ Upload video thất bại');
              return;
            }

            ctx.add('video', { url: String(uploadedUrl).trim(), asPageBackground: true });
            try { ctx.notifyUiChanged(true); } catch (_) {}
          } catch (e) {
            console.error(e);
            alert('❌ Không thể thêm video');
          } finally {
            try { ctx.setDisabled(btn, false); } catch (_) {}
            try { btn.title = 'Thêm video'; } catch (_) {}
          }
        });
      });
      host.appendChild(btn);
    }
  });
})();
