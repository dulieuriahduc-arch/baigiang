// Quantam (Quan tâm/Wordcloud) question module
(function(){
  'use strict';
  const QuantamForm = {
    label: 'Quan Tâm',
    renderStaticHtml(q, { utils }) {
      const placeholder = q.placeholder ? String(q.placeholder) : 'Học sinh nhập cụm từ…';
      return `<div style="margin:0; padding:14px; border-radius:12px; border:1px solid rgba(226,232,240,0.18); background:rgba(2,6,23,0.55); display:flex; flex-direction:column; min-height:420px;"><div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;"><div style="font-weight:900; color:#e2e8f0;">☁️ Quan tâm (Wordcloud)</div><div style="font-size:12px; color:#94a3b8;">Học sinh gửi 1 cụm từ • cập nhật realtime</div></div><div style="font-size:13px; color:#cbd5e1; margin-bottom:10px;">Placeholder: <span style="color:#e5e7eb; font-weight:700;">${utils.escapeHtml(placeholder)}</span></div><div style="flex:1; border-radius:12px; border:1px solid rgba(226,232,240,0.12); background:rgba(15,23,42,0.55);"></div></div>`;
    }
  };
  if (typeof window !== 'undefined') window.QuantamForm = QuantamForm;
})();