(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="7" cy="18" r="3"/><circle cx="19" cy="16" r="3"/><path d="M3 10v4"/></svg>';

  let _fileInput = null;
  let _fileCb = null;
  function pickAudioFile(cb) {
    if (!_fileInput) {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.weba';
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
    id: 'insert.audio',
    row: 1,
    group: 'Insert',
    order: 41,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm âm thanh', label: 'Âm thanh', iconSvg: ICON });
      btn.addEventListener('click', () => {
        if (!ctx || typeof ctx.add !== 'function') return;
        if (typeof ctx.onRequestUploadBlob !== 'function') {
          alert('❌ Không có cơ chế upload (hãy dùng trong visual-editor)');
          return;
        }

        const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
        const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
        const box = (sel && sel.type === 'text') ? { x: sel.x, y: sel.y, w: sel.w, h: sel.h, rotate: sel.rotate } : null;

        pickAudioFile(async (file) => {
          if (!file) return;

          try { btn.title = 'Đang upload âm thanh…'; } catch (_) {}
          try { ctx.setDisabled(btn, true); } catch (_) {}

          try {
            const uploadedUrl = await ctx.onRequestUploadBlob({
              blob: file,
              filename: String(file.name || `audio_${Date.now()}.mp3`),
              oldUrl: '',
              kind: 'audio'
            });

            if (!uploadedUrl || typeof uploadedUrl !== 'string') {
              alert('❌ Upload âm thanh thất bại');
              return;
            }

            const id = box ? ctx.add('audio', { box }) : ctx.add('audio');

            try {
              const d = ctx.design;
              const pages = Array.isArray(d?.pages) ? d.pages : [];
              const pi = Number.isFinite(Number(d?.activePage)) ? Number(d.activePage) : 0;
              const els = Array.isArray(pages[pi]?.elements) ? pages[pi].elements : (Array.isArray(d?.elements) ? d.elements : []);
              const el = els.find((e) => String(e?.id) === String(id));
              if (el && typeof el === 'object') {
                el.url = String(uploadedUrl).trim();
                el.autoplay = false;
                el.loop = false;
                el.volume = 1;
              }
            } catch (_) {}

            try { ctx.notifyUiChanged(true); } catch (_) {}
          } catch (e) {
            console.error(e);
            alert('❌ Không thể thêm âm thanh');
          } finally {
            try { ctx.setDisabled(btn, false); } catch (_) {}
            try { btn.title = 'Thêm âm thanh'; } catch (_) {}
          }
        });
      });
      host.appendChild(btn);
    }
  });
})();
