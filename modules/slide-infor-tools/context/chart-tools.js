(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  function parseSeriesText(text) {
    const out = [];
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    lines.forEach((raw) => {
      const line = String(raw || '').trim();
      if (!line) return;
      if (line.startsWith('#')) return;

      // Allow: label,value  OR  label\tvalue  OR  label: value
      let label = '';
      let value = 0;
      if (line.includes('\t')) {
        const parts = line.split('\t');
        label = String(parts[0] || '').trim();
        value = Number(String(parts[1] || '').trim());
      } else if (line.includes(',')) {
        const parts = line.split(',');
        label = String(parts[0] || '').trim();
        value = Number(String(parts[1] || '').trim());
      } else if (line.includes(':')) {
        const parts = line.split(':');
        label = String(parts[0] || '').trim();
        value = Number(String(parts.slice(1).join(':') || '').trim());
      } else {
        // Single value line -> auto label
        label = '';
        value = Number(line);
      }

      if (!Number.isFinite(value)) value = 0;
      if (!label) label = `Mục ${out.length + 1}`;
      out.push({ label, value });
    });
    return out;
  }

  function seriesToGrid(series) {
    const s = Array.isArray(series) ? series : [];
    const out = [];
    const rows = Math.max(6, Math.min(30, s.length || 6));
    for (let i = 0; i < rows; i += 1) {
      const p = s[i] || {};
      out.push([String(p.label ?? ''), String(p.value ?? '')]);
    }
    return out;
  }

  function gridToSeries(grid) {
    const a = Array.isArray(grid) ? grid : [];
    const out = [];
    a.forEach((row) => {
      const r = Array.isArray(row) ? row : [];
      const label = String(r[0] ?? '').trim();
      const valRaw = String(r[1] ?? '').trim();
      const value = Number(valRaw);
      const hasAny = label || valRaw;
      if (!hasAny) return;
      out.push({ label: label || `Mục ${out.length + 1}`, value: Number.isFinite(value) ? value : 0 });
    });
    return out.slice(0, 30);
  }

  function seriesToText(series) {
    const s = Array.isArray(series) ? series : [];
    if (!s.length) return 'A\t4\nB\t7\nC\t3';
    return s
      .slice(0, 30)
      .map((p) => `${String(p?.label ?? '').trim() || 'Mục'}\t${Number(p?.value ?? 0) || 0}`)
      .join('\n');
  }

  S.registerEditorTool({
    id: 'chart.tools',
    row: 2,
    group: 'Chart',
    order: 10,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'chart';
      const st = ok ? (el.style || (el.style = {})) : null;

      // Type
      {
        const wrap = document.createElement('div');
        wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

        const lab = document.createElement('span');
        lab.className = 'sli-ctrl-label';
        lab.textContent = 'Kiểu';

        const sel = document.createElement('select');
        sel.className = 'sli-ctrl-input';
        sel.disabled = !ok;

        const o1 = document.createElement('option');
        o1.value = 'bar';
        o1.textContent = 'Cột';
        const o2 = document.createElement('option');
        o2.value = 'pie';
        o2.textContent = 'Tròn';
        sel.appendChild(o1);
        sel.appendChild(o2);

        sel.value = ok ? String(el.chartType || 'bar') : 'bar';

        sel.addEventListener('change', () => {
          const cur = ctx.getSelected();
          if (!cur || cur.type !== 'chart') return;
          cur.chartType = (String(sel.value) === 'pie') ? 'pie' : 'bar';
          ctx.notifyUiChanged(true);
        });

        wrap.appendChild(lab);
        wrap.appendChild(sel);
        host.appendChild(wrap);
      }

      // Bg
      {
        const wrap = document.createElement('div');
        wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

        const lab = document.createElement('span');
        lab.className = 'sli-ctrl-label';
        lab.textContent = 'Nền';

        const input = document.createElement('input');
        input.className = 'sli-ctrl-input';
        input.type = 'color';
        input.value = ctx.safeCssColor(st?.bg, '#ffffff');
        input.disabled = !ok;

        input.addEventListener('input', () => {
          const cur = ctx.getSelected();
          if (!cur || cur.type !== 'chart') return;
          const s = cur.style || (cur.style = {});
          s.bg = String(input.value || '').trim();
          ctx.notifyUiChanged(true);
        });

        wrap.appendChild(lab);
        wrap.appendChild(input);
        host.appendChild(wrap);
      }

      // Series data (grid editor)
      {
        const wrap = document.createElement('div');
        wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

        const lab = document.createElement('span');
        lab.className = 'sli-ctrl-label';
        lab.textContent = 'Dữ liệu';

        const btnEdit = ctx.createIconButton({
          title: 'Nhập dữ liệu bằng bảng (kéo quét chọn, Ctrl+V TSV)',
          label: 'Dữ liệu',
          iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z"/><path d="M4 9h16"/><path d="M9 20V4"/></svg>'
        });
        ctx.setDisabled(btnEdit, !ok);

        btnEdit.addEventListener('click', () => {
          const cur = ctx.getSelected();
          if (!cur || cur.type !== 'chart') return;

          const GE = window.SlideInforGridEditor;
          if (!GE || typeof GE.openModal !== 'function') {
            // Fallback to old textarea-based prompt
            const text = window.prompt(
              'Nhập dữ liệu biểu đồ.\n- Mỗi dòng: Nhãn<TAB>Giá trị\nVí dụ:\nA\t4\nB\t7\nC\t3',
              seriesToText(cur.series)
            );
            if (text === null) return;
            const next = parseSeriesText(String(text || ''));
            if (!next.length) return;
            cur.series = next;
            ctx.notifyUiChanged(true);
            return;
          }

          GE.openModal({
            title: 'Dữ liệu biểu đồ (Nhãn | Giá trị)',
            rows: Math.max(6, Math.min(30, Array.isArray(cur.series) ? cur.series.length : 6)),
            cols: 2,
            maxRows: 30,
            maxCols: 2,
            data: seriesToGrid(cur.series),
            onApply: ({ data }) => {
              const cur2 = ctx.getSelected();
              if (!cur2 || cur2.type !== 'chart') return;
              const next = gridToSeries(data);
              if (!next.length) return;
              cur2.series = next;
              ctx.notifyUiChanged(true);
            }
          });
        });

        const btnSample = ctx.createIconButton({ title: 'Mẫu dữ liệu', label: 'Mẫu', iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18"/><path d="M12 3v18"/></svg>' });
        ctx.setDisabled(btnSample, !ok);
        btnSample.addEventListener('click', () => {
          const cur = ctx.getSelected();
          if (!cur || cur.type !== 'chart') return;
          cur.series = parseSeriesText('A\t4\nB\t7\nC\t3');
          ctx.notifyUiChanged(true);
        });

        wrap.appendChild(lab);
        wrap.appendChild(btnEdit);
        wrap.appendChild(btnSample);
        host.appendChild(wrap);
      }
    }
  });
})();
