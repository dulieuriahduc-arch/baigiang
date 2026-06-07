// Rubric (Phiếu chấm điểm) question module
(function(){
  'use strict';
  const RubricForm = {
    label: 'Phiếu chấm điểm (Tiêu chí)',
    renderStaticHtml(_q, { slideNumber }) {
      const idx = Number(slideNumber) || 0;
      const safeIdx = idx > 0 ? idx : 1;
      return `<div id="rubricHost${safeIdx}"></div>`;
    }
  };
  if (typeof window !== 'undefined') window.RubricForm = RubricForm;
})();