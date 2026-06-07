(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'insert.masterChildQuestion',
    row: 1,
    group: 'Insert',
    // Place right after "Loại câu hỏi" and before layout presets.
    order: 4.6,
    render: ({ ctx, host }) => {
      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl';

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.style.minWidth = '230px';
      sel.title = 'Thêm câu hỏi con (SlideInfor master)';

      const build = () => {
        sel.innerHTML = '';
        const opt0 = document.createElement('option');
        opt0.value = '';
        opt0.textContent = 'Thêm câu hỏi con…';
        sel.appendChild(opt0);

        const QT = window.QuestionTypeModules;
        const opts = (QT && typeof QT.getOptions === 'function')
          ? QT.getOptions({ exclude: ['info', 'content', 'master', 'mindmap'] })
          : [];

        (Array.isArray(opts) ? opts : []).forEach((it) => {
          const v = String(it?.value ?? '');
          const t = String(it?.label ?? v);
          if (!v) return;
          const o = document.createElement('option');
          o.value = v;
          o.textContent = t;
          sel.appendChild(o);
        });

        if (sel.options.length <= 1) {
          const o = document.createElement('option');
          o.value = 'choice';
          o.textContent = 'Trắc nghiệm (1 đáp án)';
          sel.appendChild(o);
        }
      };

      build();

      sel.addEventListener('change', () => {
        const v = String(sel.value || '').trim();
        if (!v) return;
        try {
          if (typeof window.addSlideInforMasterChildQuestion === 'function') {
            window.addSlideInforMasterChildQuestion(v);
          }
        } finally {
          try { sel.value = ''; } catch {}
        }
      });

      wrap.appendChild(sel);

      const updateVisibility = () => {
        const inEditor = (typeof window.addSlideInforMasterChildQuestion === 'function');
        const canShow = inEditor && (typeof window.canAddSlideInforMasterChildQuestion === 'function')
          ? !!window.canAddSlideInforMasterChildQuestion()
          : false;
        try { wrap.style.display = canShow ? '' : 'none'; } catch {}
        try { ctx.setDisabled(wrap, !canShow); } catch {}
      };

      // Initial state + keep in sync with editor selection.
      updateVisibility();
      try {
        window.addEventListener('visual-editor:slide-change', updateVisibility);
      } catch {}
      // Fallback: in case type changes without selection change.
      try {
        let last = '';
        setInterval(() => {
          const cur = (typeof window.canAddSlideInforMasterChildQuestion === 'function') ? String(!!window.canAddSlideInforMasterChildQuestion()) : '0';
          if (cur === last) return;
          last = cur;
          updateVisibility();
        }, 300);
      } catch {}

      // Disable if not in visual-editor context.
      ctx.setDisabled(wrap, !(typeof window.addSlideInforMasterChildQuestion === 'function'));
      host.appendChild(wrap);
    }
  });
})();
