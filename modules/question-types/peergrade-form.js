// Peergrade (Chấm điểm bài làm) question module
(function(){
  'use strict';
  const PeergradeForm = {
    label: 'Chấm điểm bài làm',
    renderStaticHtml(_q, { slideNumber }) {
      const idx = Number(slideNumber) || 0;
      const safeIdx = idx > 0 ? idx : 1;
      return `<div id="peergradeHost${safeIdx}"></div>`;
    }
  };
  if (typeof window !== 'undefined') window.PeergradeForm = PeergradeForm;
})();