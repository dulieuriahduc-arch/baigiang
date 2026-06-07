(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 14l3-3 3 3 2-2 2 2"/><circle cx="9" cy="9" r="1"/><path d="M5 3h14"/></svg>';

  function escapeAttr(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function uniqUrls(urls) {
    const out = [];
    const seen = new Set();
    (Array.isArray(urls) ? urls : []).forEach((u) => {
      const s = String(u || '').trim();
      if (!s) return;
      if (seen.has(s)) return;
      seen.add(s);
      out.push(s);
    });
    return out;
  }

  function looksLikeLocalPath(s) {
    const v = String(s || '').trim();
    if (!v) return false;
    if (/^[a-zA-Z]:[\\/]/.test(v)) return true;
    if (/^\\\\/.test(v)) return true;
    if (/^\.\.?[\\/]/.test(v)) return true;
    return false;
  }

  function normalizeUrls(urls) {
    const list = uniqUrls(urls);
    return list.map((u) => {
      const s = String(u || '').trim();
      try {
        if (window.MediaUtils && typeof window.MediaUtils.normalizeRuntimeUrl === 'function') {
          let n = String(window.MediaUtils.normalizeRuntimeUrl(s) || s).trim();
          // Guard: old lessons sometimes store paths like "/Khối 1/..." (missing "/data").
          // Those paths will break static serving and may be cleaned as orphaned assets.
          if (n && n.startsWith('/') && !n.startsWith('/data/') && !n.startsWith('/api/') && !n.startsWith('/submissions/') && !n.startsWith('/docs/')) {
            n = `/data${n}`;
          }
          return n;
        }
      } catch (_) {}
      if (s && s.startsWith('/') && !s.startsWith('/data/') && !s.startsWith('/api/') && !s.startsWith('/submissions/') && !s.startsWith('/docs/')) {
        return `/data${s}`;
      }
      return s;
    }).filter(Boolean);
  }

  function buildShowImageHtml(urls, effect, seconds, twinkleStars) {
    const safeUrls = normalizeUrls(urls);
    const safeEffect = ['fade', 'slide', 'zoom', 'circle'].includes(String(effect)) ? String(effect) : 'fade';
    const dur = Math.max(1.2, Number(seconds) || 3);
    const starEnabled = !!twinkleStars;

    const imagesHtml = safeUrls
      .map((url, i) => `<img class="sli-show-img" data-idx="${i}" src="${escapeAttr(url)}" alt="slide-${i + 1}"/>`)
      .join('');

    const total = Math.max(1, safeUrls.length);

    return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <style>
    :root {
      --dur: ${dur}s;
      --star-opacity: ${starEnabled ? '0.42' : '0'};
      --star-glow: ${starEnabled ? '0 0 8px rgba(255,255,255,.72), 0 0 20px rgba(251,191,36,.28)' : 'none'};
    }
    html, body {
      margin: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: radial-gradient(circle at 20% 20%, #0f172a 0%, #020617 75%);
      font-family: Arial, sans-serif;
    }
    .show-wrap {
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
      isolation: isolate;
    }
    .sli-show-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
      opacity: 0;
      transform: translateX(0) scale(1);
      transition: opacity .72s ease, transform .72s ease;
      will-change: opacity, transform;
    }
    .sli-show-img.is-active {
      opacity: 1;
      z-index: 2;
    }
    .effect-fade .sli-show-img.is-active {
      transform: scale(1);
    }
    .effect-slide .sli-show-img {
      transform: translateX(8%) scale(1.02);
    }
    .effect-slide .sli-show-img.is-active {
      transform: translateX(0) scale(1);
    }
    .effect-zoom .sli-show-img {
      transform: scale(1.09);
    }
    .effect-zoom .sli-show-img.is-active {
      animation: kenburn var(--dur) ease-in-out both;
    }
    .effect-circle .sli-show-img {
      transform: scale(.84) rotate(-10deg);
      filter: brightness(.88) saturate(.95);
    }
    .effect-circle .sli-show-img.is-active {
      animation: circleIn var(--dur) cubic-bezier(.22,.7,.17,1) both;
      filter: brightness(1) saturate(1.08);
    }
    .show-overlay {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 4;
      background: linear-gradient(180deg, rgba(2,6,23,.2), rgba(2,6,23,.08) 25%, rgba(2,6,23,.25));
    }
    .glow-layer {
      position: absolute;
      inset: -8% -12%;
      pointer-events: none;
      z-index: 5;
      mix-blend-mode: screen;
      background:
        radial-gradient(circle at 20% 30%, rgba(255,255,255,.24), transparent 40%),
        radial-gradient(circle at 78% 72%, rgba(254,240,138,.22), transparent 38%),
        linear-gradient(110deg, transparent 0%, rgba(255,255,255,.2) 45%, transparent 60%);
      opacity: ${starEnabled ? '0.72' : '0'};
      animation: shimmerSweep 5.6s ease-in-out infinite;
    }
    .stars {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 6;
      overflow: hidden;
    }
    .star {
      position: absolute;
      width: 2px;
      height: 2px;
      border-radius: 50%;
      background: #fff;
      opacity: var(--star-opacity);
      box-shadow: var(--star-glow);
      animation: twinkle 4.6s ease-in-out infinite;
    }
    @keyframes kenburn {
      0% { transform: scale(1.12); }
      100% { transform: scale(1); }
    }
    @keyframes circleIn {
      0% {
        opacity: 0;
        clip-path: circle(0% at 50% 50%);
        transform: scale(1.16) rotate(16deg);
      }
      70% {
        opacity: 1;
        clip-path: circle(88% at 50% 50%);
      }
      100% {
        opacity: 1;
        clip-path: circle(160% at 50% 50%);
        transform: scale(1) rotate(0deg);
      }
    }
    @keyframes shimmerSweep {
      0%, 100% { transform: translateX(-8%) translateY(0); opacity: ${starEnabled ? '0.55' : '0'}; }
      50% { transform: translateX(8%) translateY(-2%); opacity: ${starEnabled ? '0.9' : '0'}; }
    }
    @keyframes twinkle {
      0%, 100% { opacity: calc(var(--star-opacity) * .35); transform: scale(.9); }
      50% { opacity: var(--star-opacity); transform: scale(1.45); }
    }
  </style>
</head>
<body>
  <div id="showWrap" class="show-wrap effect-${safeEffect}" data-total="${total}">
    ${imagesHtml}
    <div class="show-overlay"></div>
    <div class="glow-layer"></div>
    <div id="stars" class="stars"></div>
  </div>

  <script>
    (function () {
      var root = document.getElementById('showWrap');
      if (!root) return;
      var imgs = Array.prototype.slice.call(root.querySelectorAll('.sli-show-img'));
      if (!imgs.length) return;

      // Auto-fix legacy paths missing "/data" to reduce "file not found" issues.
      imgs.forEach(function (img) {
        try {
          var raw = String(img.getAttribute('src') || '').trim();
          if (raw && raw.charAt(0) === '/' && raw.indexOf('/data/') !== 0 && raw.indexOf('/api/') !== 0 && raw.indexOf('/submissions/') !== 0 && raw.indexOf('/docs/') !== 0) {
            img.setAttribute('src', '/data' + raw);
          }
        } catch (_) {}
      });

      var alive = imgs.slice();
      imgs.forEach(function (img) {
        try { img.setAttribute('data-load-failed', '0'); } catch (_) {}
        var retries = 0;
        var maxRetries = 2;
        img.addEventListener('error', function () {
          try {
            if (retries < maxRetries) {
              retries += 1;
              var rawSrc = String(img.getAttribute('src') || '').trim();
              if (rawSrc) {
                var base = rawSrc.replace(/[?&]_retry=\d+$/i, '');
                var sep = base.indexOf('?') >= 0 ? '&' : '?';
                img.setAttribute('src', base + sep + '_retry=' + retries);
                return;
              }
            }
            img.setAttribute('data-load-failed', '1');
            img.classList.remove('is-active');
            alive = imgs.filter(function (it) {
              return String(it.getAttribute('data-load-failed') || '0') !== '1';
            });
            if (!alive.length) {
              var m = document.createElement('div');
              m.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#e2e8f0;font:700 18px Arial,sans-serif;z-index:3;';
              m.textContent = 'Khong tai duoc anh trong danh sach show';
              root.appendChild(m);
            }
          } catch (_) {}
        });
      });

      var idx = 0;
      if (alive.length) alive[0].classList.add('is-active');

      var switchEvery = Math.max(1200, (${dur} * 1000) | 0);
      setInterval(function () {
        if (!alive.length) return;
        var prev = idx;
        idx = (idx + 1) % alive.length;
        alive[prev].classList.remove('is-active');
        alive[idx].classList.add('is-active');
      }, switchEvery);

      var starsWrap = document.getElementById('stars');
      if (!starsWrap) return;
      if (${starEnabled ? 'true' : 'false'} !== true) return;

      var starCount = 42;
      for (var i = 0; i < starCount; i += 1) {
        var s = document.createElement('span');
        s.className = 'star';
        s.style.left = (Math.random() * 100).toFixed(2) + '%';
        s.style.top = (Math.random() * 100).toFixed(2) + '%';
        s.style.animationDelay = (Math.random() * 4.2).toFixed(2) + 's';
        s.style.animationDuration = (3.4 + Math.random() * 3.8).toFixed(2) + 's';
        var size = 1 + Math.random() * 2.4;
        s.style.width = size.toFixed(2) + 'px';
        s.style.height = size.toFixed(2) + 'px';
        starsWrap.appendChild(s);
      }
    })();
  </script>
</body>
</html>`;
  }

  function openShowImageDialog() {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.style.cssText = [
        'position:fixed',
        'inset:0',
        'background:rgba(2,6,23,.55)',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'z-index:99999',
        'padding:16px'
      ].join(';');

      const panel = document.createElement('div');
      panel.style.cssText = [
        'width:min(680px, 96vw)',
        'max-height:86vh',
        'overflow:auto',
        'background:#fff',
        'border:1px solid #cbd5e1',
        'border-radius:14px',
        'box-shadow:0 20px 40px rgba(2,6,23,.22)',
        'padding:14px'
      ].join(';');

      panel.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
          <div style="font-size:16px; font-weight:800; color:#0f172a;">Công cụ show ảnh</div>
          <button type="button" data-close="1" style="border:1px solid #cbd5e1; background:#fff; border-radius:8px; min-width:30px; height:30px; cursor:pointer;">✕</button>
        </div>

        <div style="display:grid; gap:10px;">
          <label style="display:grid; gap:6px;">
            <span style="font-weight:700; color:#334155;">Thêm ảnh từ máy</span>
            <input type="file" id="sliShowImageFiles" accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.svg" multiple />
          </label>

          <label style="display:grid; gap:6px;">
            <span style="font-weight:700; color:#334155;">Hoặc dán URL ảnh (mỗi dòng 1 URL)</span>
            <textarea id="sliShowImageUrls" rows="4" placeholder="https://.../anh1.jpg\nhttps://.../anh2.png" style="width:100%; border:1px solid #cbd5e1; border-radius:10px; padding:8px; box-sizing:border-box;"></textarea>
          </label>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <label style="display:grid; gap:6px;">
              <span style="font-weight:700; color:#334155;">Hiệu ứng chuyển ảnh</span>
              <select id="sliShowImageEffect" style="height:36px; border:1px solid #cbd5e1; border-radius:8px; padding:0 8px;">
                <option value="fade">Mờ dần (fade)</option>
                <option value="slide">Trượt nhẹ (slide)</option>
                <option value="zoom">Phóng nhẹ (zoom)</option>
                <option value="circle">Vòng tròn (circle)</option>
              </select>
            </label>
            <label style="display:grid; gap:6px;">
              <span style="font-weight:700; color:#334155;">Thời gian mỗi ảnh (giây)</span>
              <input id="sliShowImageDur" type="number" min="1" max="20" step="0.5" value="3" style="height:36px; border:1px solid #cbd5e1; border-radius:8px; padding:0 8px;" />
            </label>
          </div>

          <label style="display:flex; align-items:center; gap:8px; color:#334155;">
            <input type="checkbox" id="sliShowImageStars" checked />
            Thêm sao lấp lánh mức vừa phải
          </label>

          <div id="sliShowImageStatus" style="min-height:20px; color:#64748b; font-size:13px;"></div>

          <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:4px;">
            <button type="button" id="sliShowImageCancel" style="height:36px; min-width:84px; border:1px solid #cbd5e1; background:#fff; border-radius:9px; cursor:pointer;">Hủy</button>
            <button type="button" id="sliShowImageInsert" style="height:36px; min-width:120px; border:0; background:#2563eb; color:#fff; border-radius:9px; cursor:pointer; font-weight:700;">Chèn vào canvas</button>
          </div>
        </div>
      `;

      overlay.appendChild(panel);
      document.body.appendChild(overlay);

      const fileInput = panel.querySelector('#sliShowImageFiles');
      const urlInput = panel.querySelector('#sliShowImageUrls');
      const effectInput = panel.querySelector('#sliShowImageEffect');
      const durInput = panel.querySelector('#sliShowImageDur');
      const starsInput = panel.querySelector('#sliShowImageStars');
      const statusEl = panel.querySelector('#sliShowImageStatus');
      const btnInsert = panel.querySelector('#sliShowImageInsert');
      const btnCancel = panel.querySelector('#sliShowImageCancel');
      const btnClose = panel.querySelector('[data-close="1"]');

      function close(result) {
        try { overlay.remove(); } catch (_) {}
        resolve(result || null);
      }

      function updateStatus() {
        const fileCount = (fileInput && fileInput.files) ? fileInput.files.length : 0;
        const urlCount = String(urlInput && urlInput.value || '')
          .split(/\r?\n/g)
          .map((s) => s.trim())
          .filter(Boolean).length;
        if (statusEl) {
          statusEl.textContent = `Danh sách hiện có: ${fileCount} ảnh từ máy, ${urlCount} URL.`;
        }
      }

      if (fileInput) fileInput.addEventListener('change', updateStatus);
      if (urlInput) urlInput.addEventListener('input', updateStatus);
      updateStatus();

      if (btnCancel) btnCancel.addEventListener('click', () => close(null));
      if (btnClose) btnClose.addEventListener('click', () => close(null));

      overlay.addEventListener('click', (ev) => {
        if (ev.target === overlay) close(null);
      });

      if (btnInsert) {
        btnInsert.addEventListener('click', () => {
          const files = fileInput && fileInput.files ? Array.from(fileInput.files) : [];
          const urls = String(urlInput && urlInput.value || '')
            .split(/\r?\n/g)
            .map((s) => s.trim())
            .filter(Boolean);
          if (!files.length && !urls.length) {
            alert('Vui lòng thêm ít nhất 1 ảnh.');
            return;
          }

          close({
            files,
            urls,
            effect: effectInput ? String(effectInput.value || 'fade') : 'fade',
            seconds: Number(durInput && durInput.value || 3),
            stars: !!(starsInput && starsInput.checked)
          });
        });
      }
    });
  }

  S.registerEditorTool({
    id: 'insert.image.show',
    row: 1,
    group: 'Insert',
    order: 31,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Show ảnh', label: 'Show ảnh', iconSvg: ICON });
      btn.addEventListener('click', async () => {
        if (!ctx || typeof ctx.add !== 'function') return;

        const conf = await openShowImageDialog();
        if (!conf) return;

        const canUpload = (typeof ctx.onRequestUploadBlob === 'function');
        if (!canUpload && conf.files.length) {
          alert('Trình này chưa hỗ trợ upload file ảnh hàng loạt. Vui lòng dán URL ảnh để dùng show ảnh.');
          return;
        }

        try { ctx.setDisabled(btn, true); } catch (_) {}
        try { btn.title = 'Đang tạo show ảnh…'; } catch (_) {}

        try {
          const uploadedUrls = [];
          for (let i = 0; i < conf.files.length; i += 1) {
            const f = conf.files[i];
            if (!f) continue;
            const uploaded = await ctx.onRequestUploadBlob({
              blob: f,
              filename: String(f.name || `show_image_${Date.now()}_${i}.png`),
              oldUrl: '',
              kind: 'image'
            });
            if (uploaded && typeof uploaded === 'string') {
              uploadedUrls.push(String(uploaded).trim());
            }
          }

          const importedLocalUrls = [];
          if (typeof ctx.onRequestImportLocal === 'function') {
            for (let i = 0; i < (conf.urls || []).length; i += 1) {
              const raw = String(conf.urls[i] || '').trim();
              if (!raw) continue;
              if (!looksLikeLocalPath(raw)) continue;
              try {
                const imported = await ctx.onRequestImportLocal({ localPath: raw, oldUrl: '', kind: 'image' });
                if (imported && typeof imported === 'string') importedLocalUrls.push(String(imported).trim());
              } catch (_) {}
            }
          }

          const directUrls = (conf.urls || []).map((u) => String(u || '').trim()).filter((u) => !!u && !looksLikeLocalPath(u));

          const allUrls = normalizeUrls([].concat(uploadedUrls, importedLocalUrls, directUrls));
          if (!allUrls.length) {
            alert('Không có ảnh hợp lệ để tạo show ảnh.');
            return;
          }

          const html = buildShowImageHtml(allUrls, conf.effect, conf.seconds, conf.stars);
          const id = ctx.add('embed', {
            w: 1200,
            h: 675,
            html
          });

          if (id) {
            try { ctx.notifyUiChanged(true); } catch (_) {}
          }
        } catch (e) {
          console.error(e);
          alert('Không thể tạo show ảnh.');
        } finally {
          try { ctx.setDisabled(btn, false); } catch (_) {}
          try { btn.title = 'Show ảnh'; } catch (_) {}
        }
      });
      host.appendChild(btn);
    }
  });
})();
