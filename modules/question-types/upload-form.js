// Upload (Nộp file) question module
(function(){
  'use strict';
  const UploadForm = {
    label: 'Nộp File',
    renderStaticHtml(q, { slideNumber }) {
      const idx = Number(slideNumber) || 0;
      const safeIdx = idx > 0 ? idx : 1;
      return `<div id="uploadSubmissions${safeIdx}" style="background:#0f172a; border:2px dashed #3b82f6; border-radius:12px; padding:16px; margin:0; display:flex; flex-direction:column; min-height:460px; max-height:80vh;"><div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid rgba(148,163,184,0.3);"><div style="display:flex; align-items:center; gap:10px;"><div style="font-size:32px;">📤</div><div><div style="font-weight:700; color:#60a5fa; font-size:16px;">Bài nộp từ học sinh</div><div style="font-size:12px; color:#94a3b8; margin-top:2px;">(Danh sách bài làm sẽ xuất hiện khi học sinh nộp)</div></div></div><button type="button" style="background:#1e293b; border:1px solid #475569; color:#94a3b8; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer;">Thu nhỏ / Phóng to</button></div><div style="flex:1 1 auto; min-height:0; overflow:auto; background:rgba(15,23,42,0.5); border:1px solid rgba(148,163,184,0.2); border-radius:8px; padding:12px;"><div style="text-align:center; color:#64748b; padding:40px 20px; font-size:14px; font-weight:600;">(Chưa có bài nộp)</div></div></div>`;
    }
  };
  if (typeof window !== 'undefined') window.UploadForm = UploadForm;
})();