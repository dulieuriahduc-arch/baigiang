(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16"/><path d="M10 5v14"/><path d="M14 5v14"/></svg>';

  S.registerEditorTool({
    id: 'insert.table',
    row: 1,
    group: 'Insert',
    order: 50,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm bảng', label: 'Bảng', iconSvg: ICON });

      function getFitBox() {
        const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
        const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
        if (sel && sel.type === 'text') {
          return { x: sel.x, y: sel.y, w: sel.w, h: sel.h, rotate: sel.rotate };
        }
        return null;
      }

      function ensurePickerStyles() {
        if (document.getElementById('sli-table-picker-styles')) return;
        const style = document.createElement('style');
        style.id = 'sli-table-picker-styles';
        style.textContent = `
          .sli-table-picker{position:fixed; z-index:10080; width:260px; background:#ffffff; border:1px solid #cbd5e1; border-radius:12px; box-shadow:0 18px 48px rgba(15,23,42,0.22); padding:10px;}
          .sli-table-picker .tp-title{font-weight:900; color:#0f172a; font-size:13px; margin-bottom:8px;}
          .sli-table-picker .tp-grid{display:grid; gap:4px;}
          .sli-table-picker .tp-cell{width:18px; height:18px; border-radius:4px; border:1px solid rgba(15,23,42,0.18); background:#ffffff;}
          .sli-table-picker .tp-cell.is-on{background:rgba(59,130,246,0.14); border-color:rgba(59,130,246,0.55);}
          .sli-table-picker .tp-hint{margin-top:8px; font-size:12px; font-weight:800; color:#64748b;}
        `;
        document.head.appendChild(style);
      }

      function openPicker() {
        ensurePickerStyles();

        // Close any existing picker
        try { document.querySelectorAll('.sli-table-picker').forEach((n) => n.remove()); } catch {}

        const picker = document.createElement('div');
        picker.className = 'sli-table-picker';

        const title = document.createElement('div');
        title.className = 'tp-title';
        title.textContent = 'Chèn bảng: 3 x 3';

        const grid = document.createElement('div');
        grid.className = 'tp-grid';

        const maxCols = 12;
        const maxRows = 10;
        grid.style.gridTemplateColumns = `repeat(${maxCols}, 18px)`;

        let curR = 3;
        let curC = 3;

        const cells = [];
        for (let r = 1; r <= maxRows; r += 1) {
          for (let c = 1; c <= maxCols; c += 1) {
            const cell = document.createElement('div');
            cell.className = 'tp-cell';
            cell.setAttribute('data-r', String(r));
            cell.setAttribute('data-c', String(c));
            cell.addEventListener('pointerenter', () => {
              curR = r;
              curC = c;
              title.textContent = `Chèn bảng: ${curR} x ${curC}`;
              cells.forEach((n) => {
                const rr = Number(n.getAttribute('data-r')) || 0;
                const cc = Number(n.getAttribute('data-c')) || 0;
                n.classList.toggle('is-on', rr <= curR && cc <= curC);
              });
            });
            cell.addEventListener('click', (ev) => {
              try { ev.preventDefault(); } catch {}
              try { ev.stopPropagation(); } catch {}

              const fitBox = getFitBox();
              if (fitBox) ctx.add('table', { box: fitBox, rows: curR, cols: curC });
              else ctx.add('table', { rows: curR, cols: curC });
              close();
            });
            cells.push(cell);
            grid.appendChild(cell);
          }
        }

        const hint = document.createElement('div');
        hint.className = 'tp-hint';
        hint.textContent = 'Di chuột để chọn kích thước, click để chèn.';

        picker.appendChild(title);
        picker.appendChild(grid);
        picker.appendChild(hint);

        const r0 = btn.getBoundingClientRect();
        const left = Math.min(window.innerWidth - 270, Math.max(10, Math.round(r0.left)));
        const top = Math.min(window.innerHeight - 220, Math.max(10, Math.round(r0.bottom + 8)));
        picker.style.left = left + 'px';
        picker.style.top = top + 'px';

        function close() {
          try { document.removeEventListener('pointerdown', onDocDown, true); } catch {}
          try { document.removeEventListener('keydown', onKeyDown, true); } catch {}
          try { picker.remove(); } catch {}
        }

        function onDocDown(ev) {
          const t = ev && ev.target;
          if (!t) return;
          if (picker.contains(t) || t === btn) return;
          close();
        }

        function onKeyDown(ev) {
          if (!ev) return;
          if (ev.key === 'Escape') {
            try { ev.preventDefault(); } catch {}
            close();
          }
        }

        // Initial highlight 3x3
        cells.forEach((n) => {
          const rr = Number(n.getAttribute('data-r')) || 0;
          const cc = Number(n.getAttribute('data-c')) || 0;
          n.classList.toggle('is-on', rr <= curR && cc <= curC);
        });

        document.body.appendChild(picker);
        document.addEventListener('pointerdown', onDocDown, true);
        document.addEventListener('keydown', onKeyDown, true);
      }

      btn.addEventListener('click', (ev) => {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
        openPicker();
      });
      host.appendChild(btn);
    }
  });
})();
