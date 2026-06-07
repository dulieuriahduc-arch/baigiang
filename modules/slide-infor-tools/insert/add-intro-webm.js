(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z"/><path d="M8 16V8l8 4-8 4z"/><path d="M6 20h12"/></svg>';

  function clamp(n, a, b) {
    n = Number(n);
    if (!Number.isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  S.registerEditorTool({
    id: 'insert.introWebm',
    row: 1,
    group: 'Insert',
    order: 28,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({
        title: 'Tạo Intro (WEBM) và chèn vào slide (mở trang riêng, không làm nặng trình chiếu)',
        label: 'Intro',
        iconSvg: ICON
      });

      btn.addEventListener('click', async () => {
        if (!ctx || !ctx.onRequestUploadBlob) {
          alert('❌ Không có cơ chế upload (hãy dùng trong visual-editor)');
          return;
        }

        const token = 'sliIntro_' + Date.now() + '_' + Math.random().toString(16).slice(2);

        const w = 980;
        const h = 720;
        const left = Math.max(10, Math.round((window.screenX || 0) + (window.outerWidth - w) / 2));
        const top = Math.max(10, Math.round((window.screenY || 0) + (window.outerHeight - h) / 2));
        const url = `/tools/intro.html?token=${encodeURIComponent(token)}`;

        let popup = null;
        try {
          popup = window.open(url, 'sli_intro_webm', `width=${w},height=${h},left=${left},top=${top}`);
        } catch (_) {
          popup = null;
        }

        if (!popup) {
          alert('❌ Không mở được cửa sổ Intro (trình duyệt đang chặn popup?)');
          return;
        }

        const onMsg = async (ev) => {
          try {
            const data = ev && ev.data;
            if (!data || typeof data !== 'object') return;
            if (data.type !== 'sli_intro.result') return;
            if (String(data.token || '') !== String(token)) return;

            const blob = data.blob;
            const width = Number(data.width) || 0;
            const height = Number(data.height) || 0;

            if (!blob || !(blob instanceof Blob) || !blob.size) {
              alert('❌ Dữ liệu video không hợp lệ');
              return;
            }

            try { popup.close(); } catch (_) {}

            const filename = `intro_${Date.now()}.webm`;

            btn.title = 'Đang lưu asset…';
            ctx.setDisabled(btn, true);

            const uploadedUrl = await ctx.onRequestUploadBlob({
              blob,
              filename,
              oldUrl: '',
              kind: 'video'
            });

            if (!uploadedUrl || typeof uploadedUrl !== 'string') {
              alert('❌ Upload thất bại');
              return;
            }

            // Insert video element
            const stageW = Number((ctx.design && ctx.design.stage && ctx.design.stage.width) || 1280);
            const stageH = Number((ctx.design && ctx.design.stage && ctx.design.stage.height) || 720);
            const aspect = (width > 0 && height > 0) ? (width / height) : (16 / 9);

            let boxW = clamp(stageW * 0.75, 240, stageW * 0.95);
            let boxH = boxW / Math.max(0.2, aspect);
            if (boxH > stageH * 0.75) {
              boxH = stageH * 0.75;
              boxW = boxH * Math.max(0.2, aspect);
            }

            const x = Math.round((stageW - boxW) / 2);
            const y = Math.round((stageH - boxH) / 2);

            ctx.add('video', { box: { x, y, w: boxW, h: boxH, rotate: 0 } });
            const v = ctx.getSelected && ctx.getSelected();
            if (v && v.type === 'video') {
              v.url = String(uploadedUrl).trim();
              v.objectFit = 'contain';
              try {
                if (!v.style || typeof v.style !== 'object') v.style = {};
                v.style.__generated = 'intro';
              } catch (_) {}
              ctx.notifyUiChanged(true);
            }
          } catch (e) {
            console.error(e);
            alert('❌ Không thể chèn Intro');
          } finally {
            try { window.removeEventListener('message', onMsg); } catch (_) {}
            try { ctx.setDisabled(btn, false); } catch (_) {}
          }
        };

        window.addEventListener('message', onMsg);
      });

      host.appendChild(btn);
    }
  });
})();
