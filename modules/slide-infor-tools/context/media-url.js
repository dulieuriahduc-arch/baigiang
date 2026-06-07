(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  function isMedia(el) {
    return !!el && (el.type === 'image' || el.type === 'video');
  }

  function extractFirstHttpUrlFromClipboardEvent(e) {
    try {
      const dt = e && e.clipboardData ? e.clipboardData : null;
      if (!dt || !dt.getData) return '';
      const pick = (txt) => {
        const s = String(txt || '');
        if (!s) return '';
        const m = s.match(/https?:\/\/[^\s"'<>]+/i);
        return m ? String(m[0]) : '';
      };
      let u = pick(dt.getData('text/uri-list'));
      if (u) return u;
      u = pick(dt.getData('text/plain'));
      if (u) return u;
      const html = String(dt.getData('text/html') || '');
      if (html) {
        const m1 = html.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (m1 && /^https?:\/\//i.test(String(m1[1] || ''))) return String(m1[1]);
        const m2 = html.match(/href=["']([^"']+)["']/i);
        if (m2 && /^https?:\/\//i.test(String(m2[1] || ''))) return String(m2[1]);
        u = pick(html);
        if (u) return u;
      }
    } catch (_) {}
    return '';
  }

  S.registerEditorTool({
    id: 'media.url',
    row: 2,
    group: 'Media',
    order: 10,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = isMedia(el);

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'URL';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input sli-url';
      input.type = 'text';
      input.placeholder = 'Dán link /data/... hoặc https://...';
      input.value = ok ? String(el.url || '') : '';
      input.disabled = !ok;

      try { input.dataset.prevUrl = ok ? String(el.url || '').trim() : ''; } catch {}

      input.addEventListener('change', () => {
        const cur = ctx.getSelected();
        if (!isMedia(cur)) return;
        try { input.dataset.prevUrl = String(cur.url || '').trim(); } catch {}
        cur.url = String(input.value || '').trim();
        ctx.notifyUiChanged(true);
      });

      input.addEventListener('blur', async () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'image') return;
        if (!ctx.onRequestImportUrl) return;
        const prev = String(input.dataset.prevUrl || '').trim();
        const next = await ctx.onRequestImportUrl({
          url: String(cur.url || ''),
          oldUrl: prev,
          kind: cur.type,
          selectedElId: cur.id
        });
        if (next && typeof next === 'string' && String(next).trim() && String(next).trim() !== String(cur.url || '').trim()) {
          cur.url = String(next).trim();
          try { input.dataset.prevUrl = String(cur.url || '').trim(); } catch {}
          input.value = String(cur.url || '');
          ctx.notifyUiChanged(true);
        }
      });

      // Paste URL: auto import right away (beta)
      input.addEventListener('paste', async (e) => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'image') return;
        if (!ctx.onRequestImportUrl) return;

        const pasted = extractFirstHttpUrlFromClipboardEvent(e);
        if (!pasted) return;

        // Prevent messy rich paste; we want just the URL.
        try { e.preventDefault(); } catch {}
        input.value = String(pasted);
        cur.url = String(pasted).trim();
        ctx.notifyUiChanged(true);

        try {
          const prev = String(input.dataset.prevUrl || '').trim();
          const next = await ctx.onRequestImportUrl({
            url: String(cur.url || ''),
            oldUrl: prev,
            kind: cur.type,
            selectedElId: cur.id
          });
          if (next && typeof next === 'string' && String(next).trim() && String(next).trim() !== String(cur.url || '').trim()) {
            cur.url = String(next).trim();
            input.value = String(cur.url || '');
            try { input.dataset.prevUrl = String(cur.url || '').trim(); } catch {}
            ctx.notifyUiChanged(true);
          }
        } catch (_) {}
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });
})();
