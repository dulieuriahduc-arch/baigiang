(function () {
  'use strict';

  const FLAG = '__sli_grid_editor_v1';
  if (window[FLAG]) return;
  window[FLAG] = true;

  function clamp(n, a, b) {
    const x = Number(n);
    if (!Number.isFinite(x)) return a;
    return Math.max(a, Math.min(b, x));
  }

  function parseGridText(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const rows = [];
    lines.forEach((raw) => {
      const line = String(raw ?? '').trimEnd();
      if (!line.trim()) return;
      if (line.trim().startsWith('#')) return;
      const parts = line.includes('\t') ? line.split('\t') : line.split(',');
      rows.push(parts.map((x) => String(x ?? '')));
    });
    return rows;
  }

  function gridToTsv(grid, r0, c0, r1, c1) {
    const out = [];
    for (let r = r0; r <= r1; r += 1) {
      const row = [];
      for (let c = c0; c <= c1; c += 1) {
        row.push(String(grid[r]?.[c] ?? ''));
      }
      out.push(row.join('\t'));
    }
    return out.join('\n');
  }

  function ensureStyles() {
    if (document.getElementById('sli-grid-editor-styles')) return;
    const style = document.createElement('style');
    style.id = 'sli-grid-editor-styles';
    style.textContent = `
      .sge-backdrop{position:fixed; inset:0; background:rgba(15,23,42,0.45); z-index:99999; display:flex; align-items:center; justify-content:center;}
      .sge-modal{width:min(920px, calc(100vw - 24px)); max-height:min(90vh, 820px); background:#fff; border-radius:14px; border:1px solid rgba(15,23,42,0.12); box-shadow:0 24px 60px rgba(15,23,42,0.30); overflow:hidden; display:flex; flex-direction:column;}
      .sge-head{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-bottom:1px solid #e5e7eb; background:#f8fafc;}
      .sge-title{font-weight:1000; color:#0f172a; font-size:14px;}
      .sge-actions{display:flex; align-items:center; gap:8px; flex-wrap:wrap;}
      .sge-actions input{height:28px; width:76px; padding:4px 8px; border-radius:10px; border:1px solid #cbd5e1; background:#fff; font-weight:900;}
      .sge-btn{height:30px; padding:4px 10px; border-radius:10px; border:1px solid #cbd5e1; background:#fff; cursor:pointer; font-weight:900; color:#0f172a;}
      .sge-btn:active{transform:scale(0.98);}
      .sge-btn.primary{background:#3b82f6; border-color:#3b82f6; color:#fff;}
      .sge-btn.danger{background:#ef4444; border-color:#ef4444; color:#fff;}
      .sge-body{padding:10px 12px; overflow:auto; background:#fff;}
      .sge-grid{display:grid; gap:0; border:1px solid rgba(15,23,42,0.18); border-radius:12px; overflow:hidden; background:#fff; user-select:none;}
      .sge-cell{min-height:32px; padding:6px 8px; border-right:1px solid rgba(15,23,42,0.12); border-bottom:1px solid rgba(15,23,42,0.12);
        font-weight:800; font-size:13px; color:#0f172a; outline:none; background:#fff; white-space:pre-wrap; word-break:break-word; overflow-wrap:anywhere;}
      .sge-cell:last-child{border-right:none;}
      .sge-cell.is-selected{background:rgba(59,130,246,0.10); box-shadow: inset 0 0 0 2px rgba(59,130,246,0.55);}
      .sge-foot{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-top:1px solid #e5e7eb; background:#fff;}
      .sge-hint{font-size:12px; color:#64748b; font-weight:800;}
    `;
    document.head.appendChild(style);
  }

  function writeClipboardText(text) {
    const s = String(text ?? '');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(s);
    }
    // Fallback
    return new Promise((resolve) => {
      const ta = document.createElement('textarea');
      ta.value = s;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
      resolve();
    });
  }

  function openModal(opts) {
    ensureStyles();

    const title = String(opts?.title || 'Dữ liệu');
    const maxRows = clamp(opts?.maxRows ?? 30, 1, 200);
    const maxCols = clamp(opts?.maxCols ?? 12, 1, 50);

    let rows = clamp(opts?.rows ?? 8, 1, maxRows);
    let cols = clamp(opts?.cols ?? 3, 1, maxCols);

    const init = Array.isArray(opts?.data) ? opts.data : [];
    const grid = [];
    for (let r = 0; r < rows; r += 1) {
      const rr = [];
      const src = Array.isArray(init[r]) ? init[r] : [];
      for (let c = 0; c < cols; c += 1) rr.push(String(src[c] ?? ''));
      grid.push(rr);
    }

    let anchor = { r: 0, c: 0 };
    let active = { r: 0, c: 0 };
    let selecting = false;

    const backdrop = document.createElement('div');
    backdrop.className = 'sge-backdrop';

    const modal = document.createElement('div');
    modal.className = 'sge-modal';

    const head = document.createElement('div');
    head.className = 'sge-head';

    const hTitle = document.createElement('div');
    hTitle.className = 'sge-title';
    hTitle.textContent = title;

    const actions = document.createElement('div');
    actions.className = 'sge-actions';

    const rowsInput = document.createElement('input');
    rowsInput.type = 'number';
    rowsInput.min = '1';
    rowsInput.max = String(maxRows);
    rowsInput.value = String(rows);

    const colsInput = document.createElement('input');
    colsInput.type = 'number';
    colsInput.min = '1';
    colsInput.max = String(maxCols);
    colsInput.value = String(cols);

    const btnCopy = document.createElement('button');
    btnCopy.className = 'sge-btn';
    btnCopy.type = 'button';
    btnCopy.textContent = 'Copy';

    const btnClear = document.createElement('button');
    btnClear.className = 'sge-btn danger';
    btnClear.type = 'button';
    btnClear.textContent = 'Xóa';

    const btnClose = document.createElement('button');
    btnClose.className = 'sge-btn';
    btnClose.type = 'button';
    btnClose.textContent = 'Đóng';

    actions.appendChild(rowsInput);
    actions.appendChild(colsInput);
    actions.appendChild(btnCopy);
    actions.appendChild(btnClear);
    actions.appendChild(btnClose);

    head.appendChild(hTitle);
    head.appendChild(actions);

    const body = document.createElement('div');
    body.className = 'sge-body';

    const gridEl = document.createElement('div');
    gridEl.className = 'sge-grid';
    body.appendChild(gridEl);

    const foot = document.createElement('div');
    foot.className = 'sge-foot';

    const hint = document.createElement('div');
    hint.className = 'sge-hint';
    hint.textContent = 'Kéo chuột để quét chọn; Ctrl+C/Ctrl+V hỗ trợ TSV; Delete để xóa ô.';

    const footBtns = document.createElement('div');
    footBtns.className = 'sge-actions';

    const btnCancel = document.createElement('button');
    btnCancel.className = 'sge-btn';
    btnCancel.type = 'button';
    btnCancel.textContent = 'Hủy';

    const btnApply = document.createElement('button');
    btnApply.className = 'sge-btn primary';
    btnApply.type = 'button';
    btnApply.textContent = 'Áp dụng';

    footBtns.appendChild(btnCancel);
    footBtns.appendChild(btnApply);

    foot.appendChild(hint);
    foot.appendChild(footBtns);

    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(foot);
    backdrop.appendChild(modal);

    const cellNodes = [];

    function normalizeSize(nextR, nextC) {
      const r = clamp(nextR, 1, maxRows);
      const c = clamp(nextC, 1, maxCols);

      while (grid.length < r) grid.push(Array.from({ length: cols }, () => ''));
      while (grid.length > r) grid.pop();

      grid.forEach((row) => {
        while (row.length < c) row.push('');
        while (row.length > c) row.pop();
      });

      rows = r;
      cols = c;

      anchor.r = clamp(anchor.r, 0, rows - 1);
      anchor.c = clamp(anchor.c, 0, cols - 1);
      active.r = clamp(active.r, 0, rows - 1);
      active.c = clamp(active.c, 0, cols - 1);
    }

    function getRange() {
      const r0 = Math.min(anchor.r, active.r);
      const r1 = Math.max(anchor.r, active.r);
      const c0 = Math.min(anchor.c, active.c);
      const c1 = Math.max(anchor.c, active.c);
      return { r0, r1, c0, c1 };
    }

    function updateSelectionClass() {
      const { r0, r1, c0, c1 } = getRange();
      cellNodes.forEach((node) => {
        const r = Number(node.getAttribute('data-r'));
        const c = Number(node.getAttribute('data-c'));
        const sel = r >= r0 && r <= r1 && c >= c0 && c <= c1;
        node.classList.toggle('is-selected', !!sel);
      });
    }

    function focusCell(r, c) {
      const idx = r * cols + c;
      const node = cellNodes[idx];
      if (!node) return;
      try {
        node.focus({ preventScroll: true });
      } catch {
        try { node.focus(); } catch {}
      }
    }

    function rebuildGridDom() {
      gridEl.innerHTML = '';
      cellNodes.length = 0;

      gridEl.style.gridTemplateColumns = `repeat(${cols}, minmax(90px, 1fr))`;

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = document.createElement('div');
          cell.className = 'sge-cell';
          cell.setAttribute('data-r', String(r));
          cell.setAttribute('data-c', String(c));
          cell.contentEditable = 'true';
          cell.spellcheck = false;
          cell.textContent = String(grid[r]?.[c] ?? '');

          cell.addEventListener('input', () => {
            grid[r][c] = String(cell.textContent ?? '');
          });

          cell.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0) return;
            try { ev.preventDefault(); } catch {}
            selecting = true;
            anchor = { r, c };
            active = { r, c };
            updateSelectionClass();
            focusCell(r, c);
          });

          cell.addEventListener('pointerenter', () => {
            if (!selecting) return;
            active = { r, c };
            updateSelectionClass();
          });

          cell.addEventListener('focus', () => {
            active = { r, c };
            updateSelectionClass();
          });

          cell.addEventListener('paste', (ev) => {
            const text = ev.clipboardData ? ev.clipboardData.getData('text/plain') : '';
            if (!text) return;
            const parsed = parseGridText(text);
            if (!parsed.length) return;
            try { ev.preventDefault(); } catch {}

            const startR = r;
            const startC = c;
            parsed.forEach((pr, dr) => {
              pr.forEach((val, dc) => {
                const rr = startR + dr;
                const cc = startC + dc;
                if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) return;
                grid[rr][cc] = String(val ?? '');
                const idx2 = rr * cols + cc;
                const node2 = cellNodes[idx2];
                if (node2) node2.textContent = String(val ?? '');
              });
            });

            anchor = { r: startR, c: startC };
            active = { r: Math.min(rows - 1, startR + parsed.length - 1), c: Math.min(cols - 1, startC + Math.max(0, ...parsed.map(x => x.length)) - 1) };
            updateSelectionClass();
          });

          cellNodes.push(cell);
          gridEl.appendChild(cell);
        }
      }

      updateSelectionClass();
      setTimeout(() => focusCell(active.r, active.c), 0);
    }

    function clearSelectionCells() {
      const { r0, r1, c0, c1 } = getRange();
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          grid[r][c] = '';
          const idx = r * cols + c;
          if (cellNodes[idx]) cellNodes[idx].textContent = '';
        }
      }
    }

    function close() {
      try { document.removeEventListener('pointerup', onUp, true); } catch {}
      try { document.removeEventListener('keydown', onKeyDown, true); } catch {}
      try { backdrop.remove(); } catch {}
    }

    function onUp() {
      selecting = false;
    }

    function onKeyDown(ev) {
      if (!ev) return;
      if (ev.key === 'Escape') {
        try { ev.preventDefault(); } catch {}
        close();
        return;
      }

      const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || '');
      const mod = isMac ? ev.metaKey : ev.ctrlKey;

      if (mod && (ev.key === 'c' || ev.key === 'C')) {
        try { ev.preventDefault(); } catch {}
        const { r0, r1, c0, c1 } = getRange();
        writeClipboardText(gridToTsv(grid, r0, c0, r1, c1));
        return;
      }

      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        try { ev.preventDefault(); } catch {}
        clearSelectionCells();
        updateSelectionClass();
        return;
      }
    }

    rowsInput.addEventListener('change', () => {
      normalizeSize(Number(rowsInput.value), cols);
      rowsInput.value = String(rows);
      colsInput.value = String(cols);
      rebuildGridDom();
    });

    colsInput.addEventListener('change', () => {
      normalizeSize(rows, Number(colsInput.value));
      rowsInput.value = String(rows);
      colsInput.value = String(cols);
      rebuildGridDom();
    });

    btnCopy.addEventListener('click', () => {
      const { r0, r1, c0, c1 } = getRange();
      writeClipboardText(gridToTsv(grid, r0, c0, r1, c1));
    });

    btnClear.addEventListener('click', () => {
      clearSelectionCells();
      updateSelectionClass();
    });

    btnClose.addEventListener('click', close);
    btnCancel.addEventListener('click', close);

    btnApply.addEventListener('click', () => {
      try {
        if (typeof opts?.onApply === 'function') {
          opts.onApply({ rows, cols, data: grid.map(r => r.slice()) });
        }
      } catch (e) {
        console.warn('[GridEditor] onApply failed', e);
      }
      close();
    });

    backdrop.addEventListener('pointerdown', (ev) => {
      if (ev.target === backdrop) close();
    });

    normalizeSize(rows, cols);
    rebuildGridDom();

    document.body.appendChild(backdrop);

    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('keydown', onKeyDown, true);

    return { close };
  }

  window.SlideInforGridEditor = {
    openModal,
    parseGridText
  };
})();
