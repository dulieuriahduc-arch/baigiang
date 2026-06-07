(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="7" cy="18" r="3"/><circle cx="19" cy="16" r="3"/></svg>';

  let _fileInput = null;
  let _fileCb = null;
  function pickAudioFile(cb) {
    if (!_fileInput) {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac';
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

  function deepClone(obj) {
    try {
      if (typeof structuredClone === 'function') return structuredClone(obj);
    } catch (_) {}
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return null; }
  }

  function normalizeBgmObject(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const url = String(raw.url || '').trim();
    if (!url) return null;
    const loop = (raw.loop === undefined || raw.loop === null) ? true : !!raw.loop;
    const volumeRaw = (raw.volume === undefined || raw.volume === null) ? 0.7 : Number(raw.volume);
    const volume = Number.isFinite(volumeRaw) ? Math.max(0, Math.min(1, volumeRaw)) : 0.7;
    return { url, loop, volume };
  }

  function setDesignBgm(ctx, bgmOrNull) {
    if (!ctx || !ctx.design || typeof ctx.design !== 'object') return;

    if (!bgmOrNull) {
      try { delete ctx.design.bgm; } catch (_) { ctx.design.bgm = null; }
    } else {
      const bgm = normalizeBgmObject(bgmOrNull) || null;
      if (!bgm) {
        try { delete ctx.design.bgm; } catch (_) { ctx.design.bgm = null; }
      } else {
        ctx.design.bgm = bgm;
      }
    }

    try { ctx.notifyUiChanged(true); } catch (_) {}

    // Let visual-editor propagate to other slides (lesson-wide BGM).
    try {
      window.dispatchEvent(new CustomEvent('sli:bgmChanged', {
        detail: { bgm: deepClone(ctx.design.bgm) || null, source: 'slide-infor-tools' }
      }));
    } catch (_) {}
  }

  function openMediaEditorForUrl({ ctx, btn, srcUrl }) {
    const src = String(srcUrl || '').trim();
    if (!src) return;
    if (!ctx || typeof ctx.onRequestUploadBlob !== 'function') return;

    const token = 'sliBgmEdit_' + Date.now() + '_' + Math.random().toString(16).slice(2);
    const w = 1100;
    const h = 760;
    const left = Math.max(10, Math.round((window.screenX || 0) + (window.outerWidth - w) / 2));
    const top = Math.max(10, Math.round((window.screenY || 0) + (window.outerHeight - h) / 2));
    const url = `/tools/media-editor.html?token=${encodeURIComponent(token)}&src=${encodeURIComponent(src)}`;

    let popup = null;
    try {
      popup = window.open(url, 'sli_media_editor_bgm', `width=${w},height=${h},left=${left},top=${top}`);
    } catch (_) {
      popup = null;
    }

    if (!popup) {
      alert('❌ Không mở được Media Editor (trình duyệt đang chặn popup?)');
      return;
    }

    if (btn) {
      try { btn.title = 'Đang chờ editor…'; } catch (_) {}
      try { ctx.setDisabled(btn, true); } catch (_) {}
    }

    const onMsg = async (ev) => {
      try {
        const data = ev && ev.data;
        if (!data || typeof data !== 'object') return;
        if (String(data.type || '') !== 'sli_mediaedit.result') return;
        if (String(data.token || '') !== String(token)) return;

        const blob = data.blob;
        const filename = String(data.filename || '').trim() || `bgm_${Date.now()}.webm`;
        if (!blob || !(blob instanceof Blob) || !blob.size) {
          alert('❌ Dữ liệu render không hợp lệ');
          return;
        }

        try { popup.close(); } catch (_) {}

        if (btn) {
          try { btn.title = 'Đang lưu asset…'; } catch (_) {}
        }

        const oldUrl = String(ctx.design?.bgm?.url || '').trim();
        const uploadedUrl = await ctx.onRequestUploadBlob({
          blob,
          filename,
          oldUrl,
          kind: 'audio'
        });

        if (!uploadedUrl || typeof uploadedUrl !== 'string') {
          alert('❌ Upload thất bại');
          return;
        }

        // Keep existing loop/volume if any
        const cur = normalizeBgmObject(ctx.design?.bgm) || { url: '', loop: true, volume: 0.7 };
        setDesignBgm(ctx, { url: String(uploadedUrl).trim(), loop: !!cur.loop, volume: Number.isFinite(cur.volume) ? cur.volume : 0.7 });
      } catch (e) {
        console.error(e);
        alert('❌ Không thể cập nhật nhạc');
      } finally {
        try { window.removeEventListener('message', onMsg); } catch (_) {}
        if (btn) {
          try { ctx.setDisabled(btn, false); } catch (_) {}
          try { btn.title = 'Thêm nhạc nền cho trình chiếu SlideInfor'; } catch (_) {}
        }
      }
    };

    window.addEventListener('message', onMsg);
  }

  S.registerEditorTool({
    id: 'insert.bgm',
    row: 1,
    group: 'Insert',
    order: 45,
    render: ({ ctx, host }) => {
      const ok = !!ctx && typeof ctx.onRequestUploadBlob === 'function';

      const curUrl = String(ctx?.design?.bgm?.url || '').trim();
      const hasBgm = !!curUrl;
      const fileLabel = (() => {
        if (!hasBgm) return '';
        try {
          const u = curUrl.split('#')[0].split('?')[0];
          const name = u.split('/').pop() || '';
          return decodeURIComponent(name).trim();
        } catch (_) {
          return '';
        }
      })();

      const title = hasBgm
        ? `Đã có nhạc nền: ${fileLabel || curUrl}\n(Lưu ý: nhạc nền không hiển thị trên slide; chỉ chạy khi trình chiếu)\nClick: thay nhạc\nAlt+Click: cắt/ghép (Media Editor)\nCtrl+Click: nhập từ đường dẫn máy\nChuột phải: xóa`
        : 'Thêm nhạc nền cho trình chiếu SlideInfor\n(Lưu ý: nhạc nền không hiển thị trên slide; chỉ chạy khi trình chiếu)\nClick: chọn file nhạc\nCtrl+Click: nhập từ đường dẫn máy\nChuột phải: xóa';

      const btn = ctx.createIconButton({
        title,
        label: hasBgm ? 'Nhạc nền ✓' : 'Nhạc nền',
        iconSvg: ICON
      });

      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', (ev) => {
        if (!ok) {
          alert('❌ Không có cơ chế upload (hãy dùng trong visual-editor)');
          return;
        }

        const ctrl = !!(ev && (ev.ctrlKey || ev.metaKey));
        const alt = !!(ev && ev.altKey);
        const curUrl = String(ctx.design?.bgm?.url || '').trim();

        // Ctrl+Click: import local file path (server-side copy). Fastest for large audio when teacher runs on the server machine.
        if (ctrl) {
          if (typeof ctx.onRequestImportLocal !== 'function') {
            alert('❌ Chưa hỗ trợ nhập từ đường dẫn máy trong trang này');
            return;
          }
          const lp = prompt('Dán đường dẫn file nhạc trên máy (VD: C:\\Music\\bgm.mp3)');
          const localPath = String(lp || '').trim();
          if (!localPath) return;

          btn.title = 'Đang nhập tệp từ máy…';
          ctx.setDisabled(btn, true);
          (async () => {
            try {
              const oldUrl = String(ctx.design?.bgm?.url || '').trim();
              const importedUrl = await ctx.onRequestImportLocal({ localPath, oldUrl, kind: 'audio' });
              if (!importedUrl || typeof importedUrl !== 'string') {
                alert('❌ Không thể nhập tệp');
                return;
              }
              setDesignBgm(ctx, { url: String(importedUrl).trim(), loop: true, volume: 0.7 });
            } catch (e) {
              console.error(e);
              alert('❌ Không thể nhập nhạc');
            } finally {
              try { ctx.setDisabled(btn, false); } catch (_) {}
              btn.title = 'Thêm nhạc nền cho trình chiếu SlideInfor';
            }
          })();
          return;
        }

        // Alt+Click: open editor to cut/merge (only when already has BGM).
        if (alt && curUrl) {
          openMediaEditorForUrl({ ctx, btn, srcUrl: curUrl });
          return;
        }

        pickAudioFile(async (file) => {
          if (!file) return;

          btn.title = 'Đang upload nhạc…';
          ctx.setDisabled(btn, true);

          try {
            const oldUrl = String(ctx.design?.bgm?.url || '').trim();
            const uploadedUrl = await ctx.onRequestUploadBlob({
              blob: file,
              filename: String(file.name || `bgm_${Date.now()}.mp3`),
              oldUrl,
              kind: 'audio'
            });

            if (!uploadedUrl || typeof uploadedUrl !== 'string') {
              alert('❌ Upload nhạc thất bại');
              return;
            }

            setDesignBgm(ctx, { url: String(uploadedUrl).trim(), loop: true, volume: 0.7 });
          } catch (e) {
            console.error(e);
            alert('❌ Không thể thêm nhạc');
          } finally {
            try { ctx.setDisabled(btn, false); } catch (_) {}
            btn.title = 'Thêm nhạc nền cho trình chiếu SlideInfor';
          }
        });
      });

      // Right-click to remove
      btn.addEventListener('contextmenu', (e) => {
        try {
          e.preventDefault();
          e.stopPropagation();
        } catch (_) {}
        if (!ctx || !ctx.design) return;
        const cur = String(ctx.design?.bgm?.url || '').trim();
        if (!cur) return;
        const okDel = confirm('Xóa nhạc nền của SlideInfor?');
        if (!okDel) return;
        setDesignBgm(ctx, null);
      });

      host.appendChild(btn);
    }
  });
})();
