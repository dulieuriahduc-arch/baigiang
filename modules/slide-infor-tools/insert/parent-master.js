(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'insert.parentMaster',
    row: 1,
    group: 'Insert',
    // Trước question-type (order 4.5)
    order: 4.3,
    // Chỉ hiển thị khi có master candidates
    isVisible: ({ ctx }) => {
      if (typeof ctx.getParentMasterOptions !== 'function') return false;
      const opts = ctx.getParentMasterOptions() || [];
      return Array.isArray(opts) && opts.length > 0;
    },
    render: ({ ctx, host }) => {
      const canGet = typeof ctx.getParentMasterId === 'function';
      const canSet = typeof ctx.setParentMasterId === 'function';
      const canOpts = typeof ctx.getParentMasterOptions === 'function';

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl sli-parent-master-picker';

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.style.minWidth = '100px';
      sel.title = 'Thuộc master';

      function buildOptions() {
        const opts = canOpts ? (ctx.getParentMasterOptions() || []) : [];
        const cur = canGet ? String(ctx.getParentMasterId() || '') : '';
        sel.innerHTML = '';

        // Option không thuộc master
        const o0 = document.createElement('option');
        o0.value = '';
        o0.textContent = '(Không thuộc master)';
        if (!cur) o0.selected = true;
        sel.appendChild(o0);

        if (Array.isArray(opts)) {
          opts.forEach((it) => {
            const v = String(it?.id ?? it?.value ?? '');
            const t = String(it?.label ?? it?.name ?? v);
            if (!v) return;
            const o = document.createElement('option');
            o.value = v;
            o.textContent = t;
            if (v === cur) o.selected = true;
            sel.appendChild(o);
          });
        }
      }

      buildOptions();

      sel.addEventListener('change', () => {
        if (!canSet) return;
        const prev = canGet ? String(ctx.getParentMasterId() || '') : '';
        const next = String(sel.value || '');
        let ok = false;
        try {
          ok = ctx.setParentMasterId(next) !== false;
        } catch (_) {
          ok = false;
        }
        if (!ok) {
          try { sel.value = prev; } catch {}
        }
      });

      wrap.appendChild(sel);

      const disabled = !(canGet && canSet);
      ctx.setDisabled(wrap, disabled);
      host.appendChild(wrap);
    }
  });
})();
