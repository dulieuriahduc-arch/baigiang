// Htmlpage (Trang HTML) slide module
(function(){
  'use strict';
  const HtmlpageForm = {
    label: 'HTML Page',
    renderStaticHtml(q) {
      // Trả về nội dung HTML không bọc lề, không padding, không border/background, giữ nguyên kích thước full width
      return q.text ? String(q.text) : '';
    }
  };
  if (typeof window !== 'undefined') window.HtmlpageForm = HtmlpageForm;
})();