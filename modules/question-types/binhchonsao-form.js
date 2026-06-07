// Binhchonsao (Bình chọn sao) question module
(function(){
  'use strict';
  const BinhChonSaoForm = {
    label: 'Bình Chọn',
    renderStaticHtml(q) {
      const maxStars = Number(q.maxStars) || 5;
      return `<div style="margin:0; padding:14px; border-radius:12px; border:1px solid rgba(226,232,240,0.18); background:rgba(2,6,23,0.55); display:flex; flex-direction:column; min-height:420px;"><div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;"><div style="font-weight:900; color:#e2e8f0;">⭐ Bình chọn sao</div><div style="font-size:12px; color:#94a3b8;">Tối đa: ${maxStars} sao • cập nhật realtime</div></div><div style="flex:1; min-height:0; border-radius:12px; border:1px solid rgba(226,232,240,0.12); background:rgba(15,23,42,0.55); padding:12px;"></div></div>`;
    }
  };
  if (typeof window !== 'undefined') window.BinhChonSaoForm = BinhChonSaoForm;
})();