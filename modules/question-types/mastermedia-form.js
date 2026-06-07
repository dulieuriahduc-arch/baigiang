// Master Media slide module
// Video/Audio với các điểm dừng câu hỏi theo mốc thời gian
(function(){
  'use strict';
  const MasterMediaForm = {
    label: 'Master Media',
    renderStaticHtml(q, { utils }) {
      const text = q.text ? String(q.text) : '';
      const content = q.content ? String(q.content) : '';
      const url = q.url ? String(q.url) : '';
      
      // Detect media type from URL
      let mediaIcon = '🎬';
      let mediaLabel = 'Media';
      if (url) {
        const lowerUrl = url.toLowerCase();
        if (/\.(mp4|webm|ogg|mov|avi)$/i.test(lowerUrl) || /youtube|youtu\.be/i.test(lowerUrl)) {
          mediaIcon = '📹';
          mediaLabel = 'Video';
        } else if (/\.(mp3|wav|ogg|m4a)$/i.test(lowerUrl)) {
          mediaIcon = '🎵';
          mediaLabel = 'Audio';
        }
      }
      
      return `
        <div style="margin:0; padding:18px; border-radius:12px; border:2px solid #ec4899; background:linear-gradient(135deg,rgba(236,72,153,0.1),rgba(139,92,246,0.05)); min-height:200px; color:#e2e8f0;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:12px;">
            <span style="font-size:24px;">${mediaIcon}</span>
            <span style="font-weight:700; color:#ec4899;">Master ${mediaLabel}</span>
          </div>
          ${text ? `<div style="font-size:16px; line-height:1.6; white-space:pre-wrap; margin-bottom:8px;">${utils ? utils.escapeHtml(text) : text}</div>` : ''}
          ${content ? `<div style="font-size:14px; line-height:1.5; color:#cbd5e1; white-space:pre-wrap;">${utils ? utils.escapeHtml(content) : content}</div>` : ''}
          ${url ? `<div style="margin-top:12px; font-size:13px; color:#94a3b8;">📎 ${utils ? utils.escapeHtml(url.substring(0, 60)) : url.substring(0, 60)}${url.length > 60 ? '...' : ''}</div>` : ''}
          <div style="margin-top:12px; padding-top:12px; border-top:1px solid rgba(226,232,240,0.1); font-size:12px; color:#64748b;">
            Điểm dừng trong video/audio để hiển thị câu hỏi
          </div>
        </div>
      `;
    }
  };
  if (typeof window !== 'undefined') window.MasterMediaForm = MasterMediaForm;
})();
