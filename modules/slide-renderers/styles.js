/**
 * Slide Renderers - CSS Styles
 * Styles cho tất cả các slide renderers
 */
(function() {
  'use strict';

  const STYLE_ID = 'slide-renderers-styles';
  
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* ========== RESET & BOX-SIZING ========== */
    .slide-content *,
    .slide-content *::before,
    .slide-content *::after {
      box-sizing: border-box;
    }

    /* ========== COMMON STYLES - FULL HD 1920x1080 ========== */
    .slide-content {
      padding: 0;
      min-height: 100%;
      height: 100%;
      width: 100%;
      display: flex;
      flex-direction: column;
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      gap: 0;
    }

    /* ========== LAYOUT 2 CỘT - ẢNH TRÁI, NỘI DUNG PHẢI ========== */
    .slide-question-layout {
      display: flex;
      flex-direction: row;
      gap: 0;
      flex: 1;
      min-height: 0;
      width: 100%;
    }

    /* Cột trái - Ảnh */
    .slide-media-col {
      flex: 0 0 auto;
      width: clamp(200px, 40%, 600px);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 0;
    }

    .slide-media-col .media-wrapper {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f8fafc;
      border-radius: 12px;
      overflow: hidden;
      cursor: pointer;
      transition: box-shadow 0.2s;
    }

    .slide-media-col .media-wrapper:hover {
      box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    }

    .slide-media-col .media-wrapper img,
    .slide-media-col .media-wrapper video {
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      border-radius: 10px;
    }

    .slide-media-col .zoom-hint {
      position: absolute;
      bottom: 8px;
      right: 8px;
      background: rgba(0,0,0,0.6);
      color: #fff;
      font-size: 11px;
      padding: 4px 8px;
      border-radius: 6px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s;
    }

    .slide-media-col .media-wrapper:hover .zoom-hint {
      opacity: 1;
    }

    /* Cột phải - Nội dung */
    .slide-content-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      min-width: 0;
      overflow: hidden;
    }

    .slide-content-col .content-scroll {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding-right: 4px;
      -webkit-overflow-scrolling: touch;
    }

    /* Custom scrollbar cho content */
    .slide-content-col .content-scroll::-webkit-scrollbar {
      width: 5px;
    }
    .slide-content-col .content-scroll::-webkit-scrollbar-track {
      background: #f1f5f9;
      border-radius: 4px;
    }
    .slide-content-col .content-scroll::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 4px;
    }
    .slide-content-col .content-scroll::-webkit-scrollbar-thumb:hover {
      background: #94a3b8;
    }

    /* Responsive: màn hình nhỏ -> chuyển dọc */
    @media (max-width: 600px), (max-aspect-ratio: 4/5) {
      .slide-question-layout {
        flex-direction: column;
        gap: clamp(8px, 2vw, 14px);
      }
      .slide-media-col {
        width: 100%;
        max-height: 35vh;
        flex: 0 0 auto;
      }
      .slide-content-col {
        flex: 1;
        min-height: 120px;
      }
    }

    /* Layout không có ảnh - chỉ 1 cột */
    .slide-question-layout.no-media {
      flex-direction: column;
    }
    .slide-question-layout.no-media .slide-content-col {
      width: 100%;
    }

    /* ========== POPUP ẢNH PHÓNG TO ========== */
    .media-popup-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.85);
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.25s, visibility 0.25s;
    }
    .media-popup-overlay.show {
      opacity: 1;
      visibility: visible;
    }
    .media-popup-overlay .popup-content {
      position: relative;
      max-width: 85vw;
      max-height: 85vh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .media-popup-overlay .popup-content img,
    .media-popup-overlay .popup-content video {
      max-width: 100%;
      max-height: 85vh;
      object-fit: contain;
      border-radius: 12px;
      box-shadow: 0 12px 48px rgba(0,0,0,0.4);
    }
    .media-popup-overlay .close-popup {
      position: absolute;
      top: -40px;
      right: -10px;
      width: 36px;
      height: 36px;
      background: rgba(255,255,255,0.15);
      border: none;
      border-radius: 50%;
      color: #fff;
      font-size: 22px;
      cursor: pointer;
      transition: background 0.2s;
    }
    .media-popup-overlay .close-popup:hover {
      background: rgba(255,255,255,0.3);
    }

    /* Auto-fit layout */
    .slide-content.auto-fit {
      justify-content: space-between;
    }

    .slide-content .slide-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .slide-content .slide-footer {
      margin-top: auto;
      padding-top: 10px;
      flex-shrink: 0;
    }

    /* ========== TIÊU ĐỀ CÂU HỎI - NHÃN NHỎ GỌN ========== */
    .question-header {
      flex-shrink: 0;
      margin-bottom: clamp(6px, 1.5vw, 12px);
    }

    .question-text {
      font-size: clamp(15px, 3vw, 20px);
      font-weight: 600;
      color: #1e293b;
      line-height: 1.45;
      word-wrap: break-word;
      overflow-wrap: break-word;
      margin: 0;
    }

    /* Question Canvas - nội dung scaled và căn giữa */
    .question-canvas-container {
      position: relative;
      overflow: visible;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .question-canvas-inner {
      transform-origin: center center;
      position: relative;
    }
    .question-canvas-inner .sli-stage {
      background: transparent !important;
    }
    /* Zoomable media trong question */
    .qd-zoomable {
      cursor: zoom-in !important;
      transition: transform 0.15s;
    }
    .qd-zoomable:hover {
      transform: scale(1.02);
    }
    .qd-video-wrap {
      cursor: pointer;
    }
    .qd-video-wrap iframe {
      pointer-events: none;
    }
    /* Lightbox cho phóng to ảnh/video */
    .qd-lightbox {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: qdLbFadeIn 0.2s ease;
    }
    @keyframes qdLbFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .qd-lightbox-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,0.85);
    }
    .qd-lightbox-content {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qd-lightbox-close {
      position: absolute;
      top: -40px;
      right: -40px;
      width: 36px;
      height: 36px;
      background: rgba(255,255,255,0.9);
      border: none;
      border-radius: 50%;
      font-size: 18px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    }
    .qd-lightbox-close:hover {
      background: #fff;
    }

    /* ========== TIÊU ĐỀ CÂU HỎI MỚI - NHÃN GỌN, NỀN MỜ - FULL HD ========== */
    .question-title {
      display: inline-block;
      font-size: clamp(18px, 2.8vw, 28px);
      font-weight: 700;
      color: #f8fafc;
      padding: 14px 28px;
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.9), rgba(79, 70, 229, 0.85));
      border-radius: 12px;
      margin-bottom: 20px;
      text-shadow: 0 1px 3px rgba(0,0,0,0.2);
      box-shadow: 0 4px 16px rgba(99, 102, 241, 0.4);
      letter-spacing: 0.4px;
    }

    /* Tiêu đề mặc định (hướng dẫn) - nền mờ, ít nổi bật hơn */
    .question-title.default-hint {
      font-weight: 500;
      font-style: italic;
      background: linear-gradient(135deg, rgba(100, 116, 139, 0.5), rgba(71, 85, 105, 0.45));
      box-shadow: 0 2px 8px rgba(0,0,0,0.12);
      opacity: 0.85;
    }

    /* ========== LAYOUT MỚI: 2 CỘT (NỘI DUNG | TÙY CHỌN) - TỈ LỆ 60-40 ========== */
    .question-layout-2col {
      display: flex;
      flex-direction: row;
      gap: 0;
      flex: 1;
      min-height: 0;
      height: 100%;
      width: 100%;
    }

    /* Cột trái - Nội dung câu hỏi - 60% */
    .question-content-col {
      flex: 6;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      min-width: 0;
      min-height: 0;
      height: 100%;
      background: #f8fafc;
      border-radius: 0;
      padding: 16px;
      border: 0;
      box-shadow: none;
      overflow: hidden;
    }

    /* Khi cột nội dung trống - ẩn đi */
    .question-content-col:empty {
      display: none;
    }
    /* Khi cột nội dung không có visible content - ẩn đi */
    .question-content-col:not(:has(img, video, iframe, svg, canvas, .question-text, .question-canvas-container > *, .simple-canvas-stage > *, .ssr-el)) {
      display: none;
    }
    /* Khi cột trái ẩn, cột phải chiếm 100% */
    .question-layout-2col:has(.question-content-col:empty) .question-options-col,
    .question-layout-2col:has(.question-content-col[style*="display: none"]) .question-options-col,
    .question-layout-2col > .question-options-col:only-child {
      flex: 1;
      max-width: none;
    }

    .question-content-col .question-canvas-container,
    .question-content-col .question-text-content {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      width: 100%;
      height: 100%;
    }

    /* Question Canvas - căn giữa và fit đầy màn hình */
    .question-canvas-container {
      display: flex;
      justify-content: center;
      align-items: center;
      max-width: 100%;
      max-height: 100%;
    }
    .question-canvas-inner {
      display: block;
    }

    .question-text-content {
      font-size: clamp(20px, 3.5vw, 36px);
      line-height: 1.6;
      color: #1e293b;
      word-wrap: break-word;
    }

    /* Cột phải - Các tùy chọn/đáp án - 40% */
    .question-options-col {
      flex: 4;
      display: flex;
      flex-direction: column;
      min-width: 0;
      background: #fff;
      border-radius: 0;
      padding: 16px;
      border: 0;
    }

    /* Khi chỉ có 1 cột (không có content) - chiếm full width */
    .slide-content > .question-options-col {
      max-width: none;
      margin: 0;
      width: 100%;
    }

    .question-options-col .options-scroll {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding-right: 6px;
      -webkit-overflow-scrolling: touch;
    }

    .question-options-col .options-scroll::-webkit-scrollbar {
      width: 4px;
    }
    .question-options-col .options-scroll::-webkit-scrollbar-track {
      background: transparent;
    }
    .question-options-col .options-scroll::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 4px;
    }

    /* Footer với nút gửi - góc dưới phải */
    .question-footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid rgba(226, 232, 240, 0.6);
      flex-shrink: 0;
    }

    /* Responsive: màn hình nhỏ -> chuyển dọc */
    @media (max-width: 650px), (max-aspect-ratio: 3/4) {
      .question-layout-2col {
        flex-direction: column;
        gap: clamp(12px, 2vw, 16px);
      }
      .question-content-col {
        flex: 0 0 auto;
        max-height: 40vh;
        overflow-y: auto;
        width: 100%;
      }
      .question-options-col {
        flex: 1;
        min-height: 0;
        width: 100%;
      }
    }

    /* ========== TEACHER VIEW: Bố cục 60-40 ========== */
    .slide-present-wrapper .question-layout-2col {
      width: 100%;
    }
    .slide-present-wrapper .question-content-col {
      flex: 6;
    }
    .slide-present-wrapper .question-options-col {
      flex: 4;
    }

    /* Khu vực nội dung câu hỏi (canvas) - deprecated nhưng giữ backward compat */
    .question-content-area {
      margin-bottom: 16px;
      min-height: 60px;
    }
    .question-content-area:empty {
      display: none;
    }

    /* Khu vực các tùy chọn - deprecated */
    .options-area {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    /* Khi không có tiêu đề, hiển thị loại câu hỏi */
    .question-type-label {
      font-size: 13px;
      color: #64748b;
      font-weight: 500;
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .question-content {
      background: #f8fafc;
      padding: clamp(10px, 2vw, 16px);
      border-radius: 10px;
      border-left: 3px solid #3b82f6;
      margin-bottom: clamp(8px, 1.5vw, 14px);
      line-height: 1.55;
      word-wrap: break-word;
      overflow-wrap: break-word;
      font-size: clamp(14px, 2.5vw, 16px);
    }

    /* ========== MEDIA CŨ (fallback) ========== */
    .question-media {
      text-align: center;
      margin: clamp(6px, 1.5vw, 12px) 0;
      overflow: hidden;
      flex-shrink: 0;
    }

    .question-media img,
    .question-media video {
      max-width: 100%;
      max-height: clamp(140px, 35vh, 350px);
      width: auto;
      height: auto;
      border-radius: 10px;
      object-fit: contain;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
      background: #f1f5f9;
      cursor: pointer;
    }

    .question-media.large-media img,
    .question-media.large-media video {
      max-height: clamp(180px, 50vh, 450px);
    }

    .question-media.small-media img,
    .question-media.small-media video {
      max-height: clamp(90px, 22vh, 180px);
    }

    .question-media iframe {
      max-width: 100%;
      border-radius: 10px;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
    }

    .question-media audio {
      width: 100%;
      max-width: 400px;
    }

    .submit-btn {
      background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
      color: white;
      border: none;
      padding: clamp(16px, 3.5vw, 28px) clamp(32px, 7vw, 60px);
      border-radius: 16px;
      font-size: clamp(18px, 3vw, 28px);
      font-weight: 700;
      cursor: pointer;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      flex-shrink: 0;
      box-shadow: 0 6px 24px rgba(37, 99, 235, 0.45);
      text-shadow: 0 1px 3px rgba(0,0,0,0.15);
    }

    .submit-btn:hover {
      transform: translateY(-4px);
      box-shadow: 0 12px 36px rgba(37, 99, 235, 0.55);
      background: linear-gradient(135deg, #2563eb 0%, #1e40af 100%);
    }

    .submit-btn:active {
      transform: translateY(-2px);
      box-shadow: 0 6px 18px rgba(37, 99, 235, 0.4);
    }

    .submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }

    .feedback {
      margin-top: 18px;
      padding: 18px 28px;
      border-radius: 14px;
      display: none;
      font-size: clamp(18px, 2.8vw, 24px);
      font-weight: 500;
      animation: feedbackSlideIn 0.3s ease;
    }

    @keyframes feedbackSlideIn {
      from {
        opacity: 0;
        transform: translateY(-8px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .feedback.correct {
      display: flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);
      color: #166534;
      border: 1px solid #86efac;
    }

    .feedback.wrong {
      display: flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
      color: #991b1b;
      border: 1px solid #fca5a5;
    }

    .feedback.partial {
      display: flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
      color: #92400e;
      border: 1px solid #fbbf24;
    }

    .question-hint {
      color: #64748b;
      font-size: clamp(12px, 2vw, 14px);
      margin-bottom: 10px;
      font-style: italic;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 30px;
      color: #94a3b8;
      text-align: center;
    }

    .hint-text {
      color: #64748b;
      font-size: clamp(12px, 2vw, 14px);
      margin-bottom: 10px;
    }

    /* ========== CHOICE / MULTIPLE ========== */
    .options-list {
      display: flex;
      flex-direction: column;
      gap: clamp(16px, 2.5vw, 28px);
    }

    .option-item {
      display: flex;
      align-items: center;
      gap: clamp(16px, 3vw, 28px);
      padding: clamp(20px, 3.5vw, 36px);
      background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
      border: 3px solid #e2e8f0;
      border-radius: clamp(16px, 3vw, 28px);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
      min-height: clamp(70px, 10vw, 100px);
    }

    .option-item:hover {
      border-color: #60a5fa;
      background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
      transform: translateY(-4px);
      box-shadow: 0 10px 28px rgba(59, 130, 246, 0.25);
    }

    .option-item.selected {
      border-color: #2563eb;
      background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
      box-shadow: 0 10px 32px rgba(37, 99, 235, 0.35);
      transform: translateY(-2px);
    }

    .option-item input {
      display: none;
    }

    .option-letter {
      width: clamp(48px, 7vw, 72px);
      height: clamp(48px, 7vw, 72px);
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #e2e8f0, #cbd5e1);
      border-radius: 50%;
      font-weight: 800;
      font-size: clamp(22px, 3.5vw, 34px);
      color: #475569;
      flex-shrink: 0;
      transition: all 0.2s;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }

    .option-item.selected .option-letter {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
      color: white;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4);
    }

    .option-item.correct {
      border-color: #22c55e !important;
      background: linear-gradient(135deg, #dcfce7, #bbf7d0) !important;
      box-shadow: 0 8px 24px rgba(34, 197, 94, 0.35);
    }

    .option-item.correct .option-letter {
      background: linear-gradient(135deg, #22c55e, #16a34a) !important;
      color: white !important;
    }

    .option-item.wrong {
      border-color: #ef4444 !important;
      background: linear-gradient(135deg, #fee2e2, #fecaca) !important;
      box-shadow: 0 8px 24px rgba(239, 68, 68, 0.35);
    }

    .option-item.wrong .option-letter {
      background: linear-gradient(135deg, #ef4444, #dc2626) !important;
      color: white !important;
    }

    .option-text {
      flex: 1;
      font-size: clamp(22px, 3.8vw, 38px);
      line-height: 1.5;
      word-break: break-word;
      font-weight: 500;
    }

    /* Option có ảnh */
    .option-item.has-image {
      flex-wrap: wrap;
      min-height: 80px;
    }

    .option-item.has-image .option-text {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .option-with-image {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .option-with-image img {
      max-height: 70px;
      border-radius: 8px;
      box-shadow: 0 3px 10px rgba(0,0,0,0.12);
    }

    .option-label {
      font-size: 18px;
    }

    /* Thumbnail hình trong đáp án */
    .option-thumb {
      max-height: 48px;
      max-width: 80px;
      border-radius: 6px;
      object-fit: contain;
      cursor: pointer;
      transition: transform 0.15s, box-shadow 0.15s;
      box-shadow: 0 2px 6px rgba(0,0,0,0.1);
      flex-shrink: 0;
    }

    .option-thumb:hover {
      transform: scale(1.05);
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }

    /* Hình ảnh inline trong câu hỏi */
    .question-inline-img {
      display: inline-block;
      margin: 8px 0;
      vertical-align: middle;
    }

    .question-inline-img img {
      max-height: 80px;
      max-width: 150px;
      border-radius: 8px;
      cursor: pointer;
      border: 1px solid rgba(255,255,255,0.2);
      transition: transform 0.15s, box-shadow 0.15s;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }

    .question-inline-img img:hover {
      transform: scale(1.05);
      box-shadow: 0 4px 16px rgba(0,0,0,0.2);
    }

    /* Grid options cho nhiều ảnh */
    .options-list.grid-options {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 12px;
    }

    .options-list.grid-options .option-item {
      flex-direction: column;
      text-align: center;
      padding: 12px;
    }

    .options-list.grid-options .option-item .option-text img {
      max-height: 80px;
      max-width: 100%;
    }

    /* ========== BOOLEAN ========== */
    .boolean-buttons {
      display: flex;
      gap: clamp(16px, 4vw, 32px);
      justify-content: center;
      flex-wrap: wrap;
      padding: clamp(24px, 5vw, 48px) 0;
    }

    .bool-btn {
      padding: clamp(24px, 4.5vw, 40px) clamp(48px, 10vw, 80px);
      font-size: clamp(24px, 4vw, 36px);
      font-weight: 800;
      border: 4px solid #e2e8f0;
      border-radius: clamp(18px, 3vw, 28px);
      cursor: pointer;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
      min-width: clamp(160px, 25vw, 220px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
    }

    .bool-btn:hover {
      transform: translateY(-5px);
      box-shadow: 0 12px 28px rgba(0,0,0,0.15);
    }

    .bool-btn.true-btn:hover {
      background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);
      border-color: #22c55e;
      color: #15803d;
      box-shadow: 0 12px 28px rgba(34, 197, 94, 0.3);
    }

    .bool-btn.true-btn.selected {
      background: linear-gradient(135deg, #bbf7d0 0%, #86efac 100%);
      border-color: #16a34a;
      color: #166534;
      box-shadow: 0 6px 16px rgba(22, 163, 74, 0.3);
      transform: translateY(-2px);
    }

    .bool-btn.false-btn:hover {
      background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
      border-color: #ef4444;
      color: #b91c1c;
      box-shadow: 0 8px 20px rgba(239, 68, 68, 0.25);
    }

    .bool-btn.false-btn.selected {
      background: linear-gradient(135deg, #fecaca 0%, #fca5a5 100%);
      border-color: #dc2626;
      color: #991b1b;
      box-shadow: 0 6px 16px rgba(220, 38, 38, 0.3);
      transform: translateY(-2px);
    }

    .bool-btn.correct {
      background: linear-gradient(135deg, #bbf7d0 0%, #86efac 100%) !important;
      border-color: #16a34a !important;
      color: #166534 !important;
      box-shadow: 0 8px 24px rgba(22, 163, 74, 0.35) !important;
    }

    .bool-btn.wrong {
      background: linear-gradient(135deg, #fecaca 0%, #fca5a5 100%) !important;
      border-color: #dc2626 !important;
      color: #991b1b !important;
      box-shadow: 0 8px 24px rgba(220, 38, 38, 0.35) !important;
    }

    @media (max-width: 400px) {
      .boolean-buttons {
        flex-direction: column;
        align-items: stretch;
      }
      .bool-btn {
        width: 100%;
      }
    }

    /* ========== FILL ========== */
    .fill-text {
      font-size: clamp(15px, 2.5vw, 18px);
      line-height: 2.2;
    }

    .fill-input {
      border: none;
      border-bottom: 3px solid #3b82f6;
      background: #eff6ff;
      padding: 10px 18px;
      font-size: clamp(20px, 3vw, 28px);
      min-width: clamp(100px, 25vw, 180px);
      text-align: center;
      border-radius: 8px 8px 0 0;
      transition: border-color 0.2s, background 0.2s;
      font-weight: 500;
    }

    .fill-input:focus {
      outline: none;
      border-color: #2563eb;
      background: #dbeafe;
    }

    .fill-input.large {
      width: 100%;
      padding: clamp(18px, 3.5vw, 28px);
      font-size: clamp(22px, 3.5vw, 32px);
      border-radius: 16px;
      border: 3px solid #e2e8f0;
      background: #f8fafc;
      font-weight: 500;
    }

    .fill-input.large:focus {
      border-color: #3b82f6;
      background: #f0f9ff;
    }

    /* Fill input inline (trong content) */
    .fill-input-inline {
      display: inline-block;
      min-width: 100px;
      max-width: 250px;
      padding: 8px 16px;
      border: none;
      border-bottom: 3px solid #7c3aed;
      background: #f5f3ff;
      font-size: inherit;
      text-align: center;
      border-radius: 8px 8px 0 0;
      margin: 0 6px;
      vertical-align: baseline;
      transition: all 0.2s;
      font-weight: 500;
    }

    .fill-input-inline:focus {
      outline: none;
      border-color: #a855f7;
      background: #ede9fe;
      box-shadow: 0 4px 12px rgba(139, 92, 246, 0.2);
    }

    .fill-input-inline::placeholder {
      color: #a78bfa;
    }

    /* Question content full (khi có inline blanks) */
    .question-content-full {
      flex: 1;
      padding: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .question-content-full .question-text-blanks {
      font-size: clamp(24px, 4vw, 36px);
      line-height: 2.2;
      text-align: center;
    }

    .question-footer.centered {
      text-align: center;
      padding: 16px;
    }

    .fill-blank {
      display: inline-block;
      min-width: clamp(60px, 15vw, 100px);
      border-bottom: 2px dashed #3b82f6;
      margin: 0 4px;
      text-align: center;
      color: #3b82f6;
    }

    /* ========== FILLKEOTHA ========== */
    .fillkeotha-text {
      font-size: clamp(15px, 2.5vw, 18px);
      line-height: 2.4;
    }

    .fill-slot {
      display: inline-block;
      min-width: clamp(70px, 18vw, 100px);
      padding: 4px 14px;
      border: 2px dashed #94a3b8;
      border-radius: 8px;
      margin: 0 4px;
      text-align: center;
      vertical-align: middle;
      transition: all 0.15s;
    }

    .fill-slot.preview {
      border-color: #a855f7;
      background: linear-gradient(135deg, #f5f3ff, #ede9fe);
      color: #7c3aed;
      font-weight: 600;
      border-style: solid;
    }

    .fill-slot.drag-over {
      border-color: #3b82f6;
      background: #eff6ff;
    }

    .fill-slot.filled {
      border-style: solid;
      border-color: #22c55e;
      background: #dcfce7;
    }

    .fill-options {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 20px;
      justify-content: center;
    }

    .fill-option {
      padding: 10px 20px;
      background: #dbeafe;
      border: 2px solid #3b82f6;
      border-radius: 8px;
      cursor: grab;
      font-weight: 500;
      transition: transform 0.2s;
    }

    .fill-option.dragging {
      opacity: 0.5;
      transform: scale(0.95);
    }

    /* ========== SORT ========== */
    .sort-list {
      display: flex;
      flex-direction: column;
      gap: clamp(12px, 2vw, 20px);
    }

    .sort-item {
      display: flex;
      align-items: center;
      gap: clamp(14px, 2.5vw, 24px);
      padding: clamp(18px, 3vw, 28px) clamp(20px, 3.5vw, 32px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border: 3px solid #e2e8f0;
      border-radius: clamp(12px, 2vw, 18px);
      cursor: grab;
      transition: all 0.2s;
      font-size: clamp(20px, 3vw, 28px);
      font-weight: 500;
      min-height: clamp(60px, 9vw, 80px);
    }

    .sort-item:hover {
      border-color: #3b82f6;
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.15);
    }

    .sort-item.dragging {
      opacity: 0.5;
      background: #dbeafe;
    }

    .sort-item.drag-over {
      border-color: #3b82f6;
      transform: translateY(4px);
    }

    .sort-handle {
      color: #64748b;
      font-size: clamp(18px, 2.5vw, 24px);
    }

    .sort-number {
      width: clamp(36px, 5vw, 52px);
      height: clamp(36px, 5vw, 52px);
      border-radius: 50%;
      background: linear-gradient(135deg, #e2e8f0, #cbd5e1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: clamp(16px, 2.5vw, 24px);
      flex-shrink: 0;
    }

    /* ========== SAPXEPCAU ========== */
    .sentence-container {
      display: flex;
      flex-direction: column;
      gap: clamp(24px, 4vw, 40px);
    }

    .sentence-result {
      min-height: clamp(80px, 12vw, 120px);
      padding: clamp(18px, 3vw, 28px);
      border: 3px dashed #94a3b8;
      border-radius: clamp(14px, 2.5vw, 22px);
      display: flex;
      flex-wrap: wrap;
      gap: clamp(10px, 2vw, 16px);
      align-items: center;
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
    }

    .sentence-result.drag-over {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #eff6ff, #dbeafe);
    }

    .sentence-words {
      display: flex;
      flex-wrap: wrap;
      gap: clamp(10px, 2vw, 16px);
      justify-content: center;
    }

    .sentence-word {
      padding: clamp(14px, 2.5vw, 22px) clamp(20px, 3.5vw, 32px);
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      border: 3px solid #3b82f6;
      border-radius: clamp(10px, 2vw, 16px);
      cursor: grab;
      font-weight: 600;
      font-size: clamp(18px, 3vw, 28px);
      transition: all 0.2s;
      box-shadow: 0 3px 10px rgba(59, 130, 246, 0.2);
    }

    .sentence-word:hover {
      transform: translateY(-3px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.3);
    }

    .sentence-word.dragging {
      opacity: 0.5;
      transform: scale(0.95);
    }

    .placeholder-text {
      color: #94a3b8;
      font-style: italic;
      font-size: clamp(16px, 2.5vw, 22px);
    }

    /* ========== GHEPNOI ========== */
    .match-container {
      display: flex;
      gap: clamp(32px, 6vw, 60px);
      justify-content: center;
      position: relative;
      padding: clamp(16px, 3vw, 32px);
    }

    .match-left,
    .match-right {
      display: flex;
      flex-direction: column;
      gap: clamp(14px, 2.5vw, 24px);
    }

    .match-left-item,
    .match-right-item {
      padding: clamp(16px, 3vw, 28px) clamp(20px, 4vw, 36px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border: 3px solid #e2e8f0;
      border-radius: clamp(12px, 2vw, 20px);
      cursor: pointer;
      transition: all 0.2s;
      font-size: clamp(18px, 3vw, 28px);
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: clamp(10px, 2vw, 18px);
      min-height: clamp(60px, 10vw, 90px);
    }

    .match-left-item:hover,
    .match-right-item:hover {
      border-color: #3b82f6;
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.2);
    }

    .match-left-item.selected {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      box-shadow: 0 6px 20px rgba(59, 130, 246, 0.25);
    }

    .match-left-item.matched,
    .match-right-item.matched {
      border-color: #22c55e;
      background: linear-gradient(135deg, #dcfce7, #bbf7d0);
      box-shadow: 0 4px 12px rgba(34, 197, 94, 0.2);
    }

    .ghep-badge {
      width: clamp(36px, 5vw, 52px);
      height: clamp(36px, 5vw, 52px);
      border-radius: 50%;
      background: linear-gradient(135deg, #e2e8f0, #cbd5e1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: clamp(16px, 2.5vw, 24px);
      flex-shrink: 0;
    }

    .match-left-item.selected .ghep-badge,
    .match-right-item.matched .ghep-badge {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
      color: white;
    }

    .match-left-item.matched .ghep-badge {
      background: linear-gradient(135deg, #22c55e, #16a34a);
      color: white;
    }

    .ghep-text {
      flex: 1;
    }

    .match-lines {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    /* ========== GHEPHINH (Ghép hình ảnh với text) ========== */
    .ghephinh-slide .match-container {
      gap: clamp(16px, 3vw, 28px);
    }

    .ghephinh-slide .match-left,
    .ghephinh-slide .match-right {
      gap: clamp(12px, 2.5vw, 20px);
    }

    .ghephinh-slide .match-left-item.ghep-image {
      min-height: clamp(80px, 15vw, 140px);
      padding: clamp(10px, 2vw, 16px);
    }

    .ghephinh-slide .match-left-item.ghep-image img {
      max-width: clamp(80px, 18vw, 160px);
      max-height: clamp(70px, 12vw, 120px);
      width: auto;
      height: auto;
      object-fit: contain;
      border-radius: clamp(8px, 1.5vw, 12px);
    }

    .ghephinh-slide .match-right-item {
      min-height: clamp(60px, 10vw, 90px);
      font-size: clamp(18px, 3vw, 26px);
    }

    .ghephinh-slide .ghep-badge {
      min-width: clamp(36px, 6vw, 52px);
      height: clamp(36px, 6vw, 52px);
      font-size: clamp(16px, 2.5vw, 22px);
    }

    /* ========== GHEPHINH MEMORY CARDS ========== */
    .ghephinh-container {
      display: flex;
      flex-direction: column;
      gap: clamp(20px, 4vw, 36px);
    }

    .ghephinh-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(clamp(120px, 20vw, 180px), 1fr));
      gap: clamp(14px, 2.5vw, 24px);
    }

    .ghephinh-card {
      aspect-ratio: 1;
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border: 3px solid #e2e8f0;
      border-radius: clamp(14px, 2.5vw, 20px);
      overflow: hidden;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }

    .ghephinh-card:hover {
      border-color: #3b82f6;
      transform: scale(1.03);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.2);
    }

    .ghephinh-card.flipped {
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      border-color: #3b82f6;
    }

    .ghephinh-card.matched {
      background: linear-gradient(135deg, #dcfce7, #bbf7d0);
      border-color: #22c55e;
      pointer-events: none;
    }

    .ghephinh-card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .ghephinh-card .card-text {
      font-size: clamp(16px, 2.5vw, 22px);
      font-weight: 600;
      text-align: center;
      padding: clamp(10px, 2vw, 16px);
      word-break: break-word;
    }

    .ghephinh-card .card-back {
      font-size: clamp(36px, 7vw, 56px);
    }

    .ghephinh-score {
      text-align: center;
      padding: clamp(14px, 2.5vw, 20px);
      background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
      border-radius: clamp(10px, 2vw, 16px);
      font-weight: 600;
      font-size: clamp(18px, 3vw, 26px);
      color: #0369a1;
    }

    /* ========== PUZZLE (alias for ghephinh) ========== */
    .puzzle-container {
      display: flex;
      flex-direction: column;
      gap: clamp(20px, 4vw, 36px);
    }

    .puzzle-slots {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
      gap: clamp(14px, 2.5vw, 24px);
    }

    .puzzle-slot {
      min-height: clamp(70px, 10vw, 100px);
      padding: clamp(12px, 2vw, 20px);
      border: 3px dashed #94a3b8;
      border-radius: clamp(12px, 2vw, 18px);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
      font-size: clamp(18px, 3vw, 26px);
    }

    .puzzle-slot.drag-over {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #eff6ff, #dbeafe);
    }

    .puzzle-slot.filled {
      border-style: solid;
      border-color: #22c55e;
      background: linear-gradient(135deg, #dcfce7, #bbf7d0);
    }

    .puzzle-pieces {
      display: flex;
      flex-wrap: wrap;
      gap: clamp(14px, 2.5vw, 22px);
      justify-content: center;
      min-height: clamp(70px, 10vw, 100px);
      padding: clamp(18px, 3vw, 28px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border-radius: clamp(14px, 2.5vw, 20px);
    }

    .puzzle-piece {
      padding: clamp(14px, 2.5vw, 22px) clamp(20px, 3.5vw, 32px);
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      border: 3px solid #3b82f6;
      border-radius: clamp(12px, 2vw, 16px);
      cursor: grab;
      font-size: clamp(18px, 3vw, 26px);
      font-weight: 600;
      transition: all 0.2s;
      user-select: none;
      -webkit-user-select: none;
    }

    .puzzle-piece:hover {
      transform: translateY(-3px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.35);
    }

    .puzzle-piece.dragging {
      opacity: 0.5;
      transform: scale(0.95);
    }

    /* ========== ESSAY ========== */
    .essay-input {
      width: 100%;
      box-sizing: border-box;
      padding: clamp(18px, 3vw, 28px);
      border: 3px solid #e2e8f0;
      border-radius: clamp(14px, 2.5vw, 20px);
      font-size: clamp(18px, 3vw, 26px);
      line-height: 1.7;
      resize: vertical;
      min-height: clamp(180px, 30vh, 300px);
      font-family: inherit;
    }

    .essay-input:focus {
      border-color: #3b82f6;
      outline: none;
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.15);
    }

    .essay-counter {
      text-align: right;
      font-size: clamp(14px, 2vw, 18px);
      color: #64748b;
      margin-top: 12px;
      font-weight: 500;
    }

    .essay-editable:empty:before {
      content: attr(data-placeholder);
      color: #94a3b8;
      pointer-events: none;
      font-style: italic;
    }

    .essay-editable:focus {
      outline: none;
      border-color: #3b82f6 !important;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
    }

    /* ========== UPLOAD ========== */
    .upload-zone {
      border: 3px dashed #94a3b8;
      border-radius: clamp(18px, 3vw, 28px);
      padding: clamp(36px, 6vw, 64px);
      text-align: center;
      transition: all 0.2s;
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
    }

    .upload-zone.drag-over {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #eff6ff, #dbeafe);
    }

    .upload-label {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: clamp(14px, 2.5vw, 24px);
      cursor: pointer;
    }

    .upload-icon {
      font-size: clamp(48px, 8vw, 72px);
    }

    .upload-text {
      font-size: clamp(20px, 3vw, 28px);
      font-weight: 600;
      color: #3b82f6;
    }

    .upload-hint {
      font-size: clamp(16px, 2.5vw, 20px);
      color: #64748b;
      margin-top: 8px;
    }

    .file-preview {
      display: flex;
      align-items: center;
      gap: clamp(16px, 3vw, 28px);
      padding: clamp(18px, 3vw, 28px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border-radius: clamp(12px, 2vw, 18px);
      margin-top: 20px;
      font-size: clamp(16px, 2.5vw, 22px);
    }

    .file-preview.oversize {
      background: linear-gradient(135deg, #fee2e2, #fecaca);
    }

    /* ========== QUANTAM / WORDCLOUD ========== */
    .quantam-input-container {
      display: flex;
      gap: clamp(14px, 2.5vw, 20px);
      margin-bottom: clamp(20px, 4vw, 32px);
    }

    .quantam-input {
      flex: 1;
      padding: clamp(16px, 3vw, 26px);
      border: 3px solid #e2e8f0;
      border-radius: clamp(12px, 2vw, 18px);
      font-size: clamp(18px, 3vw, 26px);
      font-family: inherit;
    }

    .quantam-input:focus {
      border-color: #3b82f6;
      outline: none;
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.15);
    }

    .quantam-cloud {
      min-height: clamp(250px, 40vh, 400px);
      background: linear-gradient(135deg, #0b1220, #1e293b);
      border-radius: clamp(16px, 3vw, 24px);
      padding: clamp(20px, 4vw, 36px);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .cloud-words {
      text-align: center;
      line-height: 2.2;
    }

    .cloud-word {
      display: inline-block;
      margin: clamp(4px, 1vw, 8px) clamp(8px, 1.5vw, 14px);
      transition: transform 0.2s;
    }

    .cloud-word:hover {
      transform: scale(1.15);
    }

    /* ========== BINHCHONSAO ========== */
    .star-rating-container {
      text-align: center;
      padding: clamp(24px, 5vw, 48px) 0;
    }

    .star-rating {
      font-size: clamp(48px, 10vw, 80px);
      cursor: pointer;
      display: inline-flex;
      gap: clamp(6px, 1.5vw, 14px);
    }

    .star-rating .star {
      color: #e2e8f0;
      transition: color 0.15s, transform 0.15s;
    }

    .star-rating .star:hover {
      transform: scale(1.2);
    }

    .star-rating .star.active {
      color: #fbbf24;
    }

    .star-rating .star.selected {
      color: #f59e0b;
      filter: drop-shadow(0 2px 6px rgba(245, 158, 11, 0.5));
    }

    .star-label {
      margin-top: clamp(14px, 2.5vw, 24px);
      font-size: clamp(18px, 3vw, 26px);
      color: #64748b;
      font-weight: 500;
    }

    /* ========== MASTER ========== */
    .master-slide {
      text-align: center;
    }

    .master-header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin-bottom: 24px;
    }

    .master-icon {
      font-size: 48px;
    }

    .master-controls {
      display: flex;
      gap: 16px;
      justify-content: center;
      margin: 24px 0;
    }

    .master-leaderboard {
      background: #f8fafc;
      border-radius: 16px;
      padding: 20px;
      margin-top: 24px;
    }

    .leaderboard-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      border-bottom: 1px solid #e2e8f0;
    }

    .leaderboard-item.top-1 { background: #fef3c7; }
    .leaderboard-item.top-2 { background: #f3f4f6; }
    .leaderboard-item.top-3 { background: #fed7aa; }

    /* ========== MASTERMEDIA ========== */
    .mastermedia-slide {
      position: relative;
    }

    .mastermedia-title {
      font-size: clamp(18px, 4vw, 24px);
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 12px;
      text-align: center;
    }

    .mastermedia-desc {
      text-align: center;
      color: #64748b;
      margin-bottom: 16px;
    }

    .mastermedia-player {
      position: relative;
      width: 100%;
      border-radius: 12px;
      overflow: hidden;
      background: #000;
    }

    .mastermedia-player video,
    .mastermedia-player audio,
    .mastermedia-player iframe {
      width: 100%;
      max-height: 60vh;
      display: block;
    }

    .mastermedia-player audio {
      height: 60px;
    }

    .mastermedia-cue-overlay {
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 10;
    }

    .mastermedia-progress {
      position: relative;
      height: 8px;
      background: #e2e8f0;
      border-radius: 4px;
      margin-top: 12px;
    }

    .cue-markers {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .cue-marker {
      position: absolute;
      width: 12px;
      height: 12px;
      background: #f59e0b;
      border-radius: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      cursor: pointer;
    }

    .mastermedia-timeline {
      margin-top: 20px;
      background: #f8fafc;
      border-radius: 12px;
      padding: 16px;
    }

    .mastermedia-timeline h4 {
      margin-bottom: 12px;
      color: #1e293b;
    }

    .cue-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .cue-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 14px;
      background: white;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
    }

    .cue-time {
      font-weight: 700;
      color: #3b82f6;
      font-size: 13px;
      min-width: 50px;
    }

    .cue-text {
      flex: 1;
      font-size: 14px;
    }

    .mastermedia-controls {
      display: flex;
      gap: 12px;
      justify-content: center;
      margin-top: 16px;
    }

    .mastermedia-controls button {
      padding: 10px 20px;
      background: #3b82f6;
      color: white;
      border: none;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 600;
    }

    /* ========== MINDMAP ========== */
    .mindmap-container {
      min-height: 400px;
      background: #0b1220;
      border-radius: 16px;
      overflow: hidden;
      position: relative;
    }

    .mindmap-tools {
      display: flex;
      gap: 8px;
      margin-top: 12px;
      justify-content: center;
    }

    .mm-tool {
      padding: 8px 16px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: white;
      cursor: pointer;
    }

    .mm-tree {
      padding: 24px;
    }

    .mm-node {
      margin-left: 24px;
      padding-left: 16px;
      border-left: 2px solid var(--node-color, #3b82f6);
    }

    .mm-node-content {
      padding: 8px 16px;
      background: var(--node-color, #3b82f6);
      color: white;
      border-radius: 8px;
      display: inline-block;
      margin: 4px 0;
    }

    /* ========== SPINNER ========== */
    .spinner {
      width: 40px;
      height: 40px;
      border: 3px solid #e2e8f0;
      border-top-color: #3b82f6;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    /* ========== TITLE SLIDE ========== */
    .title-slide .title-slide-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: calc(100vh - 100px);
      height: 100%;
      width: 100%;
      text-align: center;
      padding: 40px 20px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 20px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.25);
    }
    .title-slide .title-icon {
      font-size: clamp(48px, 10vw, 72px);
      margin-bottom: 20px;
      filter: drop-shadow(0 4px 8px rgba(0,0,0,0.2));
    }
    .title-slide .title-text {
      font-size: clamp(24px, 5vw, 42px);
      font-weight: 800;
      color: white;
      line-height: 1.3;
      margin: 0 0 16px 0;
      text-shadow: 2px 2px 8px rgba(0,0,0,0.25);
      max-width: 90%;
    }
    .title-slide .title-subtitle {
      font-size: clamp(14px, 2.5vw, 20px);
      color: rgba(255,255,255,0.9);
      font-weight: 500;
      margin: 0;
    }

    /* ========== SMOOTH TRANSITIONS ========== */
    .slide {
      transition: opacity 0.3s ease, transform 0.3s ease;
    }
    .slide.active {
      opacity: 1;
      transform: translateX(0);
    }
    .slide:not(.active) {
      opacity: 0;
      position: absolute;
      pointer-events: none;
    }

    /* ========== RESPONSIVE - Mobile First ========== */
    
    /* === Extra Small (< 360px) - Điện thoại nhỏ === */
    @media (max-width: 359px) {
      .slide-content {
        padding: 12px;
        min-height: auto;
      }
      .question-text {
        font-size: 18px;
        margin-bottom: 12px;
      }
      .question-content {
        padding: 12px;
        font-size: 16px;
      }
      .option-item {
        padding: 14px 12px;
        gap: 10px;
      }
      .option-letter {
        width: 36px;
        height: 36px;
        font-size: 16px;
      }
      .option-text {
        font-size: 18px;
        line-height: 1.35;
      }
      .submit-btn {
        width: 100%;
        padding: 14px 16px;
        font-size: 18px;
      }
      .bool-btn {
        padding: 16px 18px;
        font-size: 18px;
      }
      .boolean-buttons {
        flex-direction: column;
        gap: 8px;
      }
      .fill-input {
        min-width: 80px;
        font-size: 18px;
      }
      .essay-input {
        min-height: 120px;
        font-size: 16px;
      }
      .upload-zone {
        padding: 20px;
      }
      .upload-icon {
        font-size: 32px;
      }
      .star-rating {
        font-size: 32px;
      }
      .master-icon {
        font-size: 32px;
      }
      .quantam-input-container {
        flex-direction: column;
      }
      .match-container {
        flex-direction: column;
        gap: 16px;
      }
      .match-column {
        width: 100%;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 8px !important;
      }
      /* Ghephinh matching mode - mobile */
      .ghephinh-slide .match-container {
        flex-direction: column;
        gap: 12px;
      }
      .ghephinh-slide .match-left-item.ghep-image {
        min-height: 60px;
        padding: 8px;
      }
      .ghephinh-slide .match-left-item.ghep-image img {
        max-width: 60px;
        max-height: 50px;
      }
      .ghephinh-slide .ghep-badge {
        min-width: 28px;
        height: 28px;
        font-size: 13px;
      }
      .sort-item {
        padding: 10px 12px;
        font-size: 14px;
      }
    }

    /* === Small (360-480px) - Điện thoại thường === */
    @media (min-width: 360px) and (max-width: 479px) {
      .slide-content {
        padding: 14px;
      }
      .question-text {
        font-size: 20px;
      }
      .option-item {
        padding: 16px 14px;
      }
      .option-letter {
        width: 38px;
        height: 38px;
        font-size: 17px;
      }
      .option-text {
        font-size: 19px;
        line-height: 1.38;
      }
      .submit-btn {
        width: 100%;
        padding: 15px 20px;
        font-size: 19px;
      }
      .boolean-buttons {
        flex-direction: column;
        gap: 10px;
      }
      .bool-btn {
        padding: 16px 20px;
        font-size: 19px;
      }
      .fill-slot {
        min-width: 80px;
        padding: 3px 10px;
      }
      .match-container {
        flex-direction: column;
        gap: 20px;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 10px !important;
      }
      /* Ghephinh matching mode - small */
      .ghephinh-slide .match-left-item.ghep-image {
        min-height: 70px;
        padding: 10px;
      }
      .ghephinh-slide .match-left-item.ghep-image img {
        max-width: 70px;
        max-height: 60px;
      }
      .ghephinh-slide .ghep-badge {
        min-width: 32px;
        height: 32px;
        font-size: 14px;
      }
    }

    /* === Medium (480-768px) - Điện thoại ngang / Tablet nhỏ === */
    @media (min-width: 480px) and (max-width: 767px) {
      .slide-content {
        padding: 16px;
      }
      .question-text {
        font-size: 21px;
      }
      .option-item {
        padding: 16px 16px;
      }
      .option-letter {
        width: 42px;
        height: 42px;
        font-size: 18px;
      }
      .option-text {
        font-size: 20px;
        line-height: 1.4;
      }
      .submit-btn {
        width: auto;
        min-width: 200px;
        font-size: 20px;
      }
      .boolean-buttons {
        flex-direction: row;
        gap: 12px;
      }
      .bool-btn {
        flex: 1;
        max-width: 200px;
        font-size: 20px;
      }
      .match-container {
        flex-direction: row;
        flex-wrap: wrap;
        gap: 16px;
      }
      .match-column {
        flex: 1;
        min-width: 180px;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(3, 1fr) !important;
      }
    }

    /* === Large (768-1024px) - Tablet === */
    @media (min-width: 768px) and (max-width: 1023px) {
      .slide-content {
        padding: 20px;
      }
      .question-text {
        font-size: 22px;
      }
      .option-item {
        padding: 18px 18px;
      }
      .option-letter {
        width: 44px;
        height: 44px;
        font-size: 20px;
      }
      .option-text {
        font-size: 21px;
        line-height: 1.42;
      }
      .bool-btn {
        padding: 18px 40px;
        font-size: 20px;
      }
      .essay-input {
        min-height: 180px;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(4, 1fr) !important;
      }
      .quantam-cloud {
        min-height: 350px;
      }
      .master-controls {
        flex-wrap: wrap;
      }
    }

    /* === Extra Large (1024px+) - Desktop === */
    @media (min-width: 1024px) {
      .slide-content {
        padding: 24px;
        max-width: 900px;
        margin: 0 auto;
      }
      .question-text {
        font-size: 20px;
      }
      .option-item {
        padding: 16px;
      }
      .option-letter {
        width: 40px;
        height: 40px;
      }
      .option-text {
        font-size: 17px;
      }
      .bool-btn {
        padding: 20px 48px;
        font-size: 18px;
      }
      .essay-input {
        min-height: 220px;
        font-size: 17px;
      }
      .upload-zone {
        padding: 48px;
      }
      .star-rating {
        font-size: 56px;
      }
      .quantam-cloud {
        min-height: 400px;
      }
      .mindmap-container {
        min-height: 500px;
      }
    }

    /* === Wide Screen (1440px+) - Màn hình lớn === */
    @media (min-width: 1440px) {
      .slide-content {
        max-width: 1000px;
        padding: 32px;
      }
      .question-text {
        font-size: 22px;
      }
    }

    /* === Touch Device Optimizations === */
    @media (hover: none) and (pointer: coarse) {
      .option-item {
        min-height: 48px;
      }
      .submit-btn {
        min-height: 48px;
      }
      .bool-btn {
        min-height: 48px;
      }
      .fill-option {
        min-height: 44px;
        padding: 12px 20px;
      }
      .sort-item {
        min-height: 48px;
      }
      .match-item {
        min-height: 44px;
      }
      .mm-tool {
        min-height: 44px;
        padding: 10px 18px;
      }
      /* Larger tap targets */
      .option-item:active,
      .bool-btn:active,
      .sort-item:active {
        transform: scale(0.98);
      }
    }

    /* === Landscape Phone === */
    @media (max-height: 500px) and (orientation: landscape) {
      .slide-content {
        padding: 10px 16px;
        min-height: auto;
      }
      .question-text {
        font-size: 15px;
        margin-bottom: 8px;
      }
      .question-media img,
      .question-media video {
        max-height: 180px;
      }
      .options-list {
        gap: 6px;
      }
      .option-item {
        padding: 8px 12px;
      }
      .boolean-buttons {
        flex-direction: row;
        margin: 12px 0;
      }
      .bool-btn {
        padding: 10px 24px;
        font-size: 14px;
      }
      .essay-input {
        min-height: 80px;
      }
      .upload-zone {
        padding: 16px;
      }
      .star-rating {
        font-size: 36px;
      }
      .quantam-cloud,
      .mindmap-container {
        min-height: 200px;
      }
      .submit-btn {
        padding: 10px 24px;
        margin-top: 10px;
      }
    }

    /* === Safe Area (Notch, Rounded Corners) === */
    @supports (padding: env(safe-area-inset-bottom)) {
      .slide-content {
        padding-left: max(16px, env(safe-area-inset-left));
        padding-right: max(16px, env(safe-area-inset-right));
        padding-bottom: max(16px, env(safe-area-inset-bottom));
      }
      .submit-btn {
        margin-bottom: env(safe-area-inset-bottom);
      }
    }

    /* === High Contrast Mode === */
    @media (prefers-contrast: high) {
      .option-item {
        border-width: 3px;
      }
      .option-item.selected {
        border-color: #1d4ed8;
        background: #bfdbfe;
      }
      .fill-slot {
        border-width: 3px;
      }
      .submit-btn {
        border: 3px solid #1e40af;
      }
    }

    /* === Reduced Motion === */
    @media (prefers-reduced-motion: reduce) {
      .option-item,
      .bool-btn,
      .submit-btn,
      .sort-item,
      .fill-option,
      .cloud-word,
      .spinner {
        transition: none !important;
        animation: none !important;
      }
    }

    /* === Print Styles === */
    @media print {
      .slide-content {
        padding: 0;
        min-height: auto;
      }
      .submit-btn,
      .mm-tool,
      .master-controls {
        display: none !important;
      }
      .question-media img {
        max-height: 300px;
      }
    }

    /* === Dark Mode Support === */
    @media (prefers-color-scheme: dark) {
      .slide-content:not(.light-mode) {
        background: #0f172a;
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .question-title {
        background: linear-gradient(135deg, rgba(99, 102, 241, 0.95), rgba(79, 70, 229, 0.9));
        color: #fff;
      }
      .slide-content:not(.light-mode) .question-text {
        color: #f1f5f9;
      }
      .slide-content:not(.light-mode) .question-content-col {
        background: rgba(30, 41, 59, 0.95);
        border-color: rgba(71, 85, 105, 0.5);
      }
      .slide-content:not(.light-mode) .question-options-col {
        background: rgba(15, 23, 42, 0.8);
        border-color: rgba(51, 65, 85, 0.5);
      }
      .slide-content:not(.light-mode) .question-text-content {
        color: #f1f5f9;
      }
      .slide-content:not(.light-mode) .question-content {
        background: #334155;
        border-left-color: #60a5fa;
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .option-item {
        background: rgba(51, 65, 85, 0.8);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .option-item:hover {
        background: rgba(59, 130, 246, 0.2);
        border-color: #60a5fa;
      }
      .slide-content:not(.light-mode) .option-item.selected {
        background: rgba(37, 99, 235, 0.3);
        border-color: #3b82f6;
        box-shadow: 0 0 12px rgba(59, 130, 246, 0.25);
      }
      .slide-content:not(.light-mode) .bool-btn {
        background: rgba(51, 65, 85, 0.8);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .bool-btn:hover {
        background: rgba(59, 130, 246, 0.2);
        border-color: #60a5fa;
      }
      .slide-content:not(.light-mode) .bool-btn.selected {
        background: rgba(37, 99, 235, 0.4);
        border-color: #3b82f6;
      }
      .slide-content:not(.light-mode) .essay-input,
      .slide-content:not(.light-mode) .essay-editable {
        background: rgba(30, 41, 59, 0.9);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .fill-input {
        background: rgba(30, 41, 59, 0.9);
        border-color: #60a5fa;
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .sort-item {
        background: rgba(51, 65, 85, 0.8);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .upload-zone {
        border-color: rgba(71, 85, 105, 0.6);
        background: rgba(30, 41, 59, 0.6);
        color: #94a3b8;
      }
      .slide-content:not(.light-mode) .hint-text,
      .slide-content:not(.light-mode) .empty-state {
        color: #94a3b8;
      }
      .slide-content:not(.light-mode) .question-footer {
        border-top-color: rgba(71, 85, 105, 0.4);
      }
      .slide-content:not(.light-mode) .star-rating .star {
        color: #64748b;
      }
      .slide-content:not(.light-mode) .star-rating .star.active,
      .slide-content:not(.light-mode) .star-rating .star:hover {
        color: #fbbf24;
      }
    }

    /* Dark mode mặc định cho teacher.html */
    body.dark .slide-content,
    .slide-content.dark-mode {
      background: #0f172a;
      color: #e2e8f0;
    }
    body.dark .question-title,
    .slide-content.dark-mode .question-title {
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.95), rgba(79, 70, 229, 0.9));
      color: #fff;
    }
    body.dark .question-content-col,
    .slide-content.dark-mode .question-content-col {
      background: rgba(30, 41, 59, 0.95);
      border-color: rgba(71, 85, 105, 0.5);
    }
    body.dark .question-options-col,
    .slide-content.dark-mode .question-options-col {
      background: rgba(15, 23, 42, 0.8);
      border-color: rgba(51, 65, 85, 0.5);
    }
    body.dark .question-text-content,
    .slide-content.dark-mode .question-text-content {
      color: #f1f5f9;
    }
    body.dark .option-item,
    .slide-content.dark-mode .option-item {
      background: rgba(51, 65, 85, 0.8);
      border-color: rgba(71, 85, 105, 0.6);
      color: #e2e8f0;
    }
    body.dark .option-item:hover,
    .slide-content.dark-mode .option-item:hover {
      background: rgba(59, 130, 246, 0.2);
      border-color: #60a5fa;
    }
    body.dark .option-item.selected,
    .slide-content.dark-mode .option-item.selected {
      background: rgba(37, 99, 235, 0.3);
      border-color: #3b82f6;
      box-shadow: 0 0 12px rgba(59, 130, 246, 0.25);
    }

    /* === Webkit/Safari Specific === */
    @supports (-webkit-touch-callout: none) {
      .option-item,
      .bool-btn,
      .sort-item,
      .fill-option {
        -webkit-tap-highlight-color: transparent;
      }
      .essay-input {
        -webkit-appearance: none;
      }
    }

    /* === Firefox Scrollbar === */
    @supports (scrollbar-width: thin) {
      .options-list,
      .sort-list,
      .match-column {
        scrollbar-width: thin;
        scrollbar-color: #94a3b8 transparent;
      }
    }

    /* === IE11 Fallback (just in case) === */
    @media all and (-ms-high-contrast: none) {
      .slide-content {
        display: block;
      }
      .options-list,
      .boolean-buttons,
      .match-container {
        display: block;
      }
      .option-item {
        display: block;
        margin-bottom: 10px;
      }
    }

    /* === FULLSCREEN MODE - Bỏ hết padding/margin cho slide câu hỏi === */
    body.teacher-slide-fullscreen .slide-content,
    body.presentation-mode .slide-content {
      padding: 0;
    }
  `;

  document.head.appendChild(style);
  console.log('[SlideRenderers] Styles loaded');
})();
