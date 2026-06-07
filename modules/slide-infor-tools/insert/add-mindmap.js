(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4"/><path d="M12 17v4"/><path d="M7 7l3 3"/><path d="M14 10l3-3"/><path d="M7 17l3-3"/><path d="M14 14l3 3"/><circle cx="12" cy="12" r="3"/></svg>';

  S.registerEditorTool({
    id: 'insert.mindmap',
    row: 1,
    group: 'Insert',
    order: 56,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Thêm bản đồ tư duy', label: 'Mindmap', iconSvg: ICON });
      btn.addEventListener('click', () => {
        const id = ctx.add('mindmap');
        // Optional: open editor immediately if available.
        try {
          if (ctx && typeof ctx.openMindmapEditor === 'function') ctx.openMindmapEditor(String(id || ''));
        } catch {}
      });
      host.appendChild(btn);
    }
  });
})();
