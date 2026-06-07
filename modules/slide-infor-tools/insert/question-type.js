(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'insert.questionType',
    row: 1,
    group: 'Insert',
    // Before Layout (layoutPresets order: 5). Keep after the ribbon collapse button (order: 4).
    order: 4.5,
    // Với các loại canvas-only (vd: trắc nghiệm 1 đáp án), visual-editor đã có sẵn
    // control đổi loại ở ribbon header; ẩn control này để tránh trùng.
    isVisible: ({ ctx }) => {
      if (!ctx || typeof ctx.getQuestionType !== 'function') return true;
      const curType = String(ctx.getQuestionType() || '');
      if (!curType) return true;
      if (typeof window.isCanvasOnlyInteractiveType !== 'function') return true;
      return !window.isCanvasOnlyInteractiveType(curType);
    },
    render: ({ ctx, host }) => {
      const canGet = typeof ctx.getQuestionType === 'function';
      const canSet = typeof ctx.setQuestionType === 'function';
      const canOpts = typeof ctx.getQuestionTypeOptions === 'function';

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl';

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.style.cssText = 'width:auto; padding:2px 4px;';
      sel.title = 'Loại câu hỏi';

      function buildOptions() {
        const opts = canOpts ? (ctx.getQuestionTypeOptions() || []) : [];
        const cur = canGet ? String(ctx.getQuestionType() || '') : '';
        sel.innerHTML = '';

        if (!Array.isArray(opts) || !opts.length) {
          const o = document.createElement('option');
          o.value = cur || 'info';
          o.textContent = cur || 'Slide infor';
          sel.appendChild(o);
          return;
        }

        opts.forEach((it) => {
          const v = String(it?.value ?? it?.id ?? '');
          const t = String(it?.label ?? it?.name ?? v);
          if (!v) return;
          const o = document.createElement('option');
          o.value = v;
          o.textContent = t;
          if (v === cur) o.selected = true;
          sel.appendChild(o);
        });

        // Ensure current value exists
        if (cur && !Array.from(sel.options).some(o => String(o.value) === cur)) {
          const o = document.createElement('option');
          o.value = cur;
          o.textContent = cur;
          o.selected = true;
          sel.insertBefore(o, sel.firstChild);
        }
      }

      buildOptions();

      sel.addEventListener('change', () => {
        if (!canSet) return;
        const prev = canGet ? String(ctx.getQuestionType() || '') : '';
        const next = String(sel.value || '');
        let ok = false;
        try {
          ok = ctx.setQuestionType(next) !== false;
        } catch (_) {
          ok = false;
        }
        if (!ok) {
          // revert
          try { sel.value = prev; } catch {}
        }
      });

      wrap.appendChild(sel);

      // Disable if not connected to the host visual-editor.
      const disabled = !(canGet && canSet);
      ctx.setDisabled(wrap, disabled);
      host.appendChild(wrap);
    }
  });
})();
