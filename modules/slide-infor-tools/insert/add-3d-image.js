(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2" ry="2"/><path d="M3 14l4-4a2 2 0 0 1 3 0l2 2a2 2 0 0 0 3 0l2-2a2 2 0 0 1 3 0l3 3"/><path d="M8 20h8"/></svg>';

  function dataUrlToBlob(dataUrl) {
    const s = String(dataUrl || '');
    const m = s.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) return null;
    const mime = m[1] || 'application/octet-stream';
    const b64 = m[2] || '';
    const bin = atob(b64);
    const len = bin.length;
    const u8 = new Uint8Array(len);
    for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: mime });
  }

  function clamp(n, a, b) {
    n = Number(n);
    if (!Number.isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  S.registerEditorTool({
    id: 'insert.image3d',
    row: 1,
    group: 'Insert',
    order: 27,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({
        title: 'Tạo Ảnh 3D / GIF 3D và chèn vào slide (mở trang riêng, không làm nặng trình chiếu)',
        label: 'Image 3D',
        iconSvg: ICON
      });

      btn.addEventListener('click', async () => {
        if (!ctx || !ctx.onRequestUploadBlob) {
          alert('❌ Không có cơ chế upload (hãy dùng trong visual-editor)');
          return;
        }

        const token = 'sli3d_' + Date.now() + '_' + Math.random().toString(16).slice(2);

        const w = 980;
        const h = 720;
        const left = Math.max(10, Math.round((window.screenX || 0) + (window.outerWidth - w) / 2));
        const top = Math.max(10, Math.round((window.screenY || 0) + (window.outerHeight - h) / 2));
        const url = `/tools/text3d.html?token=${encodeURIComponent(token)}&mode=image`;

        let popup = null;
        try {
          popup = window.open(url, 'sli_image3d', `width=${w},height=${h},left=${left},top=${top}`);
        } catch (_) {
          popup = null;
        }

        if (!popup) {
          alert('❌ Không mở được cửa sổ tạo Image 3D (trình duyệt đang chặn popup?)');
          return;
        }

        const onMsg = async (ev) => {
          try {
            const data = ev && ev.data;
            if (!data || typeof data !== 'object') return;
            if (data.type !== 'sli3d.result') return;
            if (String(data.token || '') !== String(token)) return;

            const dataUrl = String(data.dataUrl || '');
            const width = Number(data.width) || 0;
            const height = Number(data.height) || 0;
            const kind = String(data.kind || '').toLowerCase();
            const asBg = !!data.asBackground;

            const blob = dataUrlToBlob(dataUrl);
            if (!blob) {
              alert('❌ Dữ liệu ảnh không hợp lệ');
              return;
            }

            try { popup.close(); } catch (_) {}

            const ext = (blob.type === 'image/gif') ? 'gif' : 'png';
            const filename = `image3d_${Date.now()}.${ext}`;

            btn.title = 'Đang lưu asset…';
            ctx.setDisabled(btn, true);

            const uploadedUrl = await ctx.onRequestUploadBlob({
              blob,
              filename,
              oldUrl: null,
              kind: 'image',
              selectedElId: null
            });

            if (!uploadedUrl || typeof uploadedUrl !== 'string') {
              alert('❌ Upload thất bại');
              return;
            }

            const stageW = Number((ctx.design && ctx.design.stage && ctx.design.stage.width) || 1280);
            const stageH = Number((ctx.design && ctx.design.stage && ctx.design.stage.height) || 720);

            let boxX, boxY, boxW, boxH, fit;
            if (asBg) {
              boxX = 0; boxY = 0; boxW = stageW; boxH = stageH;
              fit = 'cover';
            } else {
              const aspect = (width > 0 && height > 0) ? (width / height) : 2.5;
              boxW = clamp(stageW * 0.62, 240, stageW * 0.92);
              boxH = boxW / Math.max(0.2, aspect);
              if (boxH > stageH * 0.55) { boxH = stageH * 0.55; boxW = boxH * Math.max(0.2, aspect); }
              boxW = clamp(boxW, 160, stageW * 0.95);
              boxH = clamp(boxH, 80, stageH * 0.80);
              boxX = Math.round((stageW - boxW) / 2);
              boxY = Math.round((stageH - boxH) / 2);
              fit = 'contain';
            }

            const newId = ctx.add('image', { box: { x: boxX, y: boxY, w: boxW, h: boxH, rotate: 0 } });
            const el = ctx.getSelected ? ctx.getSelected() : null;
            if (el && String(el.id) === String(newId) && el.type === 'image') {
              el.url = String(uploadedUrl).trim();
              el.objectFit = fit;
              if (asBg) { el.strokeWidth = 0; el.autoplay = true; }
              try {
                if (!el.style || typeof el.style !== 'object') el.style = {};
                el.style.__generated = 'image3d';
                if (kind === 'gif') el.style.__animated = '1';
              } catch (_) {}
              ctx.notifyUiChanged(true);
            }
          } catch (e) {
            console.error(e);
            alert('❌ Không thể chèn Image 3D');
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
