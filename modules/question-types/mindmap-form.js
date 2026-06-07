// Mindmap (Sơ đồ tư duy) slide module
(function(){
  'use strict';
  const MindmapForm = {
    label: 'Mindmap',
    renderStaticHtml(q) {
      return `<div style="margin:0; padding:18px; border-radius:12px; border:1px solid rgba(226,232,240,0.18); background:rgba(2,6,23,0.55); min-height:420px; color:#e2e8f0; font-size:18px; font-weight:600;">${q.text ? q.text : ''}</div>`;
    }
  };
  if (typeof window !== 'undefined') window.MindmapForm = MindmapForm;
})();