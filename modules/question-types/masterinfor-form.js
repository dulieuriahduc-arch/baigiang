// Master Infor slide module
// Kết hợp Master câu hỏi + SlideInfor (slide PowerPoint có câu hỏi con)
(function(){
  'use strict';
  const MasterInforForm = {
    label: 'Master infor',
    renderStaticHtml(q) {
      const text = q.text ? String(q.text) : '';
      const hasDesign = !!(q.design && typeof q.design === 'object');
      
      return `
        <div style="margin:0; padding:18px; border-radius:12px; border:2px solid #8b5cf6; background:linear-gradient(135deg,rgba(139,92,246,0.1),rgba(99,102,241,0.05)); min-height:200px; color:#e2e8f0;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:12px;">
            <span style="font-size:24px;">📊</span>
            <span style="font-weight:700; color:#8b5cf6;">Master Infor</span>
          </div>
          ${text ? `<div style="font-size:16px; line-height:1.6; white-space:pre-wrap;">${text}</div>` : ''}
          ${hasDesign ? '<div style="margin-top:12px; font-size:13px; color:#94a3b8;">✓ Có thiết kế SlideInfor</div>' : '<div style="margin-top:12px; font-size:13px; color:#64748b;">Slide infor kết hợp master câu hỏi</div>'}
        </div>
      `;
    }
  };
  if (typeof window !== 'undefined') window.MasterInforForm = MasterInforForm;
})();
