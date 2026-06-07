// Module xử lý nộp bài vẽ (paint) và mindmap cho học sinh
(function(){
  'use strict';
  // Hàm chung xử lý nộp bài (dạng ảnh PNG)
  function submitArtwork({ type, getDataUrl, getStudentInfo, getSlideNumber, onStatus }) {
    // type: 'paint' | 'mindmap'
    // getDataUrl: () => Promise<string> (trả về dataUrl PNG)
    // getStudentInfo: () => { studentName, className }
    // getSlideNumber: () => number
    // onStatus: (msg, ok) => void
    (async function() {
      if (typeof getDataUrl !== 'function' || typeof getStudentInfo !== 'function' || typeof getSlideNumber !== 'function') {
        onStatus && onStatus('Thiếu thông tin đầu vào', false);
        return;
      }
      const { studentName, className } = getStudentInfo();
      const slideNumber = getSlideNumber();
      onStatus && onStatus('Đang lấy dữ liệu...', true);
      let dataUrl = '';
      try {
        dataUrl = await getDataUrl();
      } catch (e) {
        onStatus && onStatus('Lỗi lấy dữ liệu: ' + (e.message || e), false);
        return;
      }
      onStatus && onStatus('Đang nộp bài...', true);
      try {
        const api = type === 'paint' ? '/api/submit-paint' : '/api/submit-mindmap';
        const res = await fetch(api, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentName, className, slideNumber, dataUrl })
        });
        if (!res.ok) throw new Error(await res.text() || `HTTP ${res.status}`);
        onStatus && onStatus('✅ Đã nộp bài thành công!', true);
      } catch (err) {
        onStatus && onStatus('❌ ' + (err.message || 'Lỗi khi nộp bài'), false);
      }
    })();
  }
  if (typeof window !== 'undefined') window.SubmitArtwork = { submitArtwork };
})();