// Essay question module - Design mode (không hiện "Bài viết từ học sinh")
(function(){
  'use strict';
  const POSITION_LABELS = { top: 'Trên', right: 'Phải', bottom: 'Dưới', left: 'Trái' };
  const EssayForm = {
    label: 'Tự luận',
    renderStaticHtml(_q, { slideNumber }) {
      const q = _q || {};
      const pos = q.essayPopupPosition || 'right';
      const posLabel = POSITION_LABELS[pos] || pos;
      return `<div style="position:absolute;${pos === 'top' ? 'top:4px;left:50%;transform:translateX(-50%)' : pos === 'bottom' ? 'bottom:4px;left:50%;transform:translateX(-50%)' : pos === 'left' ? 'left:4px;top:50%;transform:translateY(-50%)' : 'right:4px;top:50%;transform:translateY(-50%)'};background:rgba(245,158,11,0.9);color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;font-weight:800;z-index:5;pointer-events:none;">✍️ Bài HS: ${posLabel}</div>`;
    }
  };
  if (typeof window !== 'undefined') window.EssayForm = EssayForm;
})();