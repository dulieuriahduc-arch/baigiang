(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14"/><path d="M5 12h14"/><path d="M5 17h14"/></svg>';
  const ICON_DATA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z"/><path d="M4 9h16"/><path d="M9 20V4"/></svg>';

  function parseTableText(text) {
    const GE = window.SlideInforGridEditor;
    if (GE && typeof GE.parseGridText === 'function') return GE.parseGridText(text);
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const rows = [];
    lines.forEach((raw) => {
      const line = String(raw || '').trimEnd();
      if (!line.trim()) return;
      if (line.trim().startsWith('#')) return;
      const parts = line.includes('\t') ? line.split('\t') : line.split(',');
      rows.push(parts.map((x) => String(x ?? '').trim()));
    });
    return rows;
  }

  function normalizeColWidths(cols, raw) {
    const c = Math.max(1, Math.min(12, Number(cols) || 1));
    let arr = Array.isArray(raw) ? raw.map((x) => Number(x)).filter((x) => Number.isFinite(x)) : [];
    arr = arr.slice(0, c);
    while (arr.length < c) arr.push(1);
    const minW = c <= 1 ? 1 : 0.05;
    const maxW = c <= 1 ? 1 : 0.95;
    arr = arr.map((x) => Math.max(minW, Math.min(maxW, x)));
    let sum = arr.reduce((s, x) => s + x, 0);
    if (!Number.isFinite(sum) || sum <= 0) {
      const eq = 1 / c;
      return Array.from({ length: c }, () => eq);
    }
    arr = arr.map((x) => x / sum);
    arr = arr.map((x) => Math.max(minW, Math.min(maxW, x)));
    sum = arr.reduce((s, x) => s + x, 0) || 1;
    return arr.map((x) => x / sum);
  }

  function normalizeRowHeightsPx(rows, raw) {
    const r = Math.max(1, Math.min(20, Number(rows) || 1));
    let arr = Array.isArray(raw) ? raw.map((x) => Number(x)).filter((x) => Number.isFinite(x)) : [];
    arr = arr.slice(0, r);
    while (arr.length < r) arr.push(44);
    const minPx = 28;
    return arr.map((x) => Math.max(minPx, Math.min(2000, x)));
  }

  function tableToText(cells) {
    const a = Array.isArray(cells) ? cells : [];
    if (!a.length) return 'A\tB\tC\n1\t2\t3';
    return a
      .slice(0, 20)
      .map((r) => (Array.isArray(r) ? r.slice(0, 12) : []).map((c) => String(c ?? '')).join('\t'))
      .join('\n');
  }

  S.registerEditorTool({
    id: 'table.tools',
    row: 2,
    group: 'Table',
    order: 10,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'table';

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'Bảng';

      const rows = document.createElement('input');
      rows.className = 'sli-ctrl-input';
      rows.type = 'number';
      rows.min = '1';
      rows.max = '20';
      rows.value = ok ? String(ctx.clamp(el.rows || 3, 1, 20)) : '3';
      rows.disabled = !ok;

      const cols = document.createElement('input');
      cols.className = 'sli-ctrl-input';
      cols.type = 'number';
      cols.min = '1';
      cols.max = '12';
      cols.value = ok ? String(ctx.clamp(el.cols || 3, 1, 12)) : '3';
      cols.disabled = !ok;

      const btn = ctx.createIconButton({ title: 'Áp dụng số hàng/cột', label: 'Áp', iconSvg: ICON });
      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'table') return;
        const r = ctx.clamp(rows.value, 1, 20);
        const c = ctx.clamp(cols.value, 1, 12);
        cur.rows = r;
        cur.cols = c;
        const cells = Array.isArray(cur.cells) ? cur.cells : [];
        const out = [];
        for (let i = 0; i < r; i++) {
          const row = Array.isArray(cells[i]) ? cells[i] : [];
          const nr = [];
          for (let j = 0; j < c; j++) nr.push(String(row[j] ?? ''));
          out.push(nr);
        }
        cur.cells = out;

        // Keep column widths consistent with new column count.
        cur.colWidths = normalizeColWidths(c, cur.colWidths);

        // Keep row heights consistent with new row count.
        cur.rowHeightsPx = normalizeRowHeightsPx(r, cur.rowHeightsPx);

        ctx.notifyUiChanged(true);
      });

      const btnData = ctx.createIconButton({ title: 'Nhập dữ liệu bảng (TSV/CSV)', label: 'Dữ liệu', iconSvg: ICON_DATA });
      ctx.setDisabled(btnData, !ok);
      btnData.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'table') return;
        const GE = window.SlideInforGridEditor;
        if (!GE || typeof GE.openModal !== 'function') {
          // Fallback: keep old prompt behavior if shared module wasn't loaded.
          const text0 = tableToText(cur.cells);
          const text = window.prompt(
            'Nhập dữ liệu bảng.\n- Mỗi dòng là 1 hàng\n- Cột phân tách bằng TAB (khuyến nghị) hoặc dấu phẩy\nVí dụ (TAB):\nA\tB\tC\n1\t2\t3',
            text0
          );
          if (text === null) return;
          const grid = parseTableText(text);
          if (!grid.length) return;

          const r = ctx.clamp(grid.length, 1, 20);
          const c = ctx.clamp(Math.max(1, ...grid.map(row => Array.isArray(row) ? row.length : 0)), 1, 12);
          cur.rows = r;
          cur.cols = c;
          const out = [];
          for (let i = 0; i < r; i++) {
            const row = Array.isArray(grid[i]) ? grid[i] : [];
            const nr = [];
            for (let j = 0; j < c; j++) nr.push(String(row[j] ?? ''));
            out.push(nr);
          }
          cur.cells = out;

          cur.colWidths = normalizeColWidths(c, cur.colWidths);
          cur.rowHeightsPx = normalizeRowHeightsPx(r, cur.rowHeightsPx);
          ctx.notifyUiChanged(true);
          return;
        }

        const data0 = Array.isArray(cur.cells) ? cur.cells : [];
        GE.openModal({
          title: 'Dữ liệu bảng (kéo để quét chọn, Ctrl+V TSV)',
          rows: ctx.clamp(cur.rows || data0.length || 3, 1, 20),
          cols: ctx.clamp(cur.cols || (data0[0] ? data0[0].length : 3) || 3, 1, 12),
          maxRows: 20,
          maxCols: 12,
          data: data0,
          onApply: ({ rows, cols, data }) => {
            const cur2 = ctx.getSelected();
            if (!cur2 || cur2.type !== 'table') return;
            const r = ctx.clamp(rows, 1, 20);
            const c = ctx.clamp(cols, 1, 12);
            cur2.rows = r;
            cur2.cols = c;
            const out = [];
            for (let i = 0; i < r; i++) {
              const row = Array.isArray(data[i]) ? data[i] : [];
              const nr = [];
              for (let j = 0; j < c; j++) nr.push(String(row[j] ?? ''));
              out.push(nr);
            }
            cur2.cells = out;
            cur2.colWidths = normalizeColWidths(c, cur2.colWidths);
            cur2.rowHeightsPx = normalizeRowHeightsPx(r, cur2.rowHeightsPx);
            ctx.notifyUiChanged(true);
          }
        });
      });

      wrap.appendChild(lab);
      wrap.appendChild(rows);
      wrap.appendChild(cols);
      wrap.appendChild(btn);
      wrap.appendChild(btnData);
      host.appendChild(wrap);
    }
  });
})();
