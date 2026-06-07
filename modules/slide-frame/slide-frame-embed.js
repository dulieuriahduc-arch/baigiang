/**
 * Slide Frame Embed - Thay thế phần hiển thị slide bằng 1 iframe đơn giản
 * 
 * Cách dùng: Thêm vào teacher.html sau các script khác
 * <script src="modules/slide-frame/slide-frame-embed.js"></script>
 * 
 * Module này sẽ:
 * - Hook vào hàm setSlideDetailContent
 * - Thay vì tạo nhiều div wrapper, chỉ dùng 1 iframe
 * - Gửi slide data vào iframe để render
 */
(function() {
  'use strict';

  const IFRAME_SRC = 'modules/slide-frame/slide-frame.html';
  let iframe = null;
  let iframeReady = false;
  let pendingSlide = null;

  // Chờ DOM ready
  function init() {
    console.log('[SlideFrameEmbed] Initializing...');
    
    // Hook vào setSlideDetailContent nếu có
    if (typeof window.setSlideDetailContent === 'function') {
      const original = window.setSlideDetailContent;
      window.setSlideDetailContent = function(innerHtml) {
        // Gọi hàm mới để dùng iframe
        setSlideContentWithIframe(innerHtml);
      };
      console.log('[SlideFrameEmbed] Hooked setSlideDetailContent');
    }
    
    // Hook vào renderSlideDetail nếu có
    if (typeof window.renderSlideDetail === 'function') {
      const originalRender = window.renderSlideDetail;
      window.renderSlideDetail = function(idx) {
        // Lấy slide data
        const q = window.questions?.[idx - 1];
        if (q) {
          renderSlideInIframe(q, idx);
        } else {
          // Fallback về hàm cũ nếu không có data
          originalRender.call(this, idx);
        }
      };
      console.log('[SlideFrameEmbed] Hooked renderSlideDetail');
    }
  }

  // Tạo hoặc lấy iframe
  function getOrCreateIframe() {
    const detail = document.getElementById('slideDetail');
    if (!detail) return null;
    
    if (!iframe || !document.body.contains(iframe)) {
      // Tạo iframe mới
      detail.innerHTML = `
        <iframe 
          id="slideFrameEmbed" 
          src="${IFRAME_SRC}" 
          style="width:100%; height:100%; border:0; display:block; background:#fff;"
        ></iframe>
      `;
      iframe = document.getElementById('slideFrameEmbed');
      iframeReady = false;
      
      // Lắng nghe khi iframe ready
      window.addEventListener('message', onIframeMessage);
    }
    
    return iframe;
  }

  // Xử lý message từ iframe
  function onIframeMessage(e) {
    const { type, data } = e.data || {};
    
    if (type === 'slide-frame-ready') {
      iframeReady = true;
      console.log('[SlideFrameEmbed] Iframe ready');
      
      // Render pending slide nếu có
      if (pendingSlide) {
        sendSlideToIframe(pendingSlide);
        pendingSlide = null;
      }
    }
    
    if (type === 'slide-rendered') {
      console.log('[SlideFrameEmbed] Slide rendered:', data?.qtype);
    }
    
    // Forward các event từ slide (answer, interaction...)
    if (type === 'student-answer' || type === 'slide-interaction') {
      // Dispatch custom event để code khác có thể listen
      window.dispatchEvent(new CustomEvent('slideFrameEvent', { detail: e.data }));
    }
  }

  // Gửi slide đến iframe
  function sendSlideToIframe(slideData) {
    if (!iframe?.contentWindow) return;
    
    iframe.contentWindow.postMessage({
      type: 'render-slide',
      data: slideData
    }, '*');
  }

  // Thay thế setSlideDetailContent - dùng iframe
  function setSlideContentWithIframe(innerHtml) {
    getOrCreateIframe();
    
    // Chuyển HTML thành slide data (fallback)
    const slideData = {
      qtype: 'html',
      content: innerHtml
    };
    
    if (iframeReady) {
      sendSlideToIframe(slideData);
    } else {
      pendingSlide = slideData;
    }
  }

  // Render slide với data object
  function renderSlideInIframe(q, idx) {
    getOrCreateIframe();
    
    // Chuẩn hóa slide data
    let slideData;
    
    if (typeof q === 'string') {
      // Slide tiêu đề
      slideData = {
        qtype: 'title',
        title: q,
        slideIndex: idx
      };
    } else {
      slideData = {
        ...q,
        qtype: q.type || q.qtype || 'info',
        slideIndex: idx
      };
    }
    
    if (iframeReady) {
      sendSlideToIframe(slideData);
    } else {
      pendingSlide = slideData;
    }
    
    // Emit socket event nếu cần
    if (window.socket?.connected && window.currentRoom) {
      window.socket.emit('slideChange', {
        room: window.currentRoom,
        slide: slideData,
        index: idx
      });
    }
  }

  // API public
  window.SlideFrameEmbed = {
    render: renderSlideInIframe,
    sendMessage: (type, data) => {
      if (iframe?.contentWindow) {
        iframe.contentWindow.postMessage({ type, data }, '*');
      }
    },
    showAnswer: () => {
      if (iframe?.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'show-answer' }, '*');
      }
    },
    getIframe: () => iframe
  };

  // Init khi DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    // Delay để đảm bảo các hàm khác đã load
    setTimeout(init, 100);
  }

  console.log('[SlideFrameEmbed] Module loaded');
})();
