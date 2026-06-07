/**
 * Slide Render Simple - Module render slide đơn giản, full màn hình
 * Bố cục: Tiêu đề > Nội dung câu hỏi (full width) > Đáp án > Nút gửi
 * Version: 1.0.0
 */
(function() {
  'use strict';

  // Inject CSS styles
  const STYLE_ID = 'slide-render-simple-styles';
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* ========== SLIDE SIMPLE - FULL FIT LAYOUT (NO SCROLL) ========== */
      .srs-slide {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        background: #fff;
        overflow: hidden;
      }

      /* Tiêu đề - to rõ cho trình chiếu */
      .srs-title {
        flex-shrink: 0;
        padding: 14px 24px;
        background: linear-gradient(135deg, #6366f1, #4f46e5);
        color: #fff;
        font-size: clamp(16px, 2.5vw, 22px);
        font-weight: 700;
        font-style: italic;
      }

      /* Teacher view - title lớn hơn */
      .srs-slide.teacher-view .srs-title {
        padding: 16px 28px;
        font-size: clamp(22px, 3vw, 36px);
      }

      /* Body - 2 cột ngang: content + options */
      .srs-body {
        flex: 1;
        display: flex;
        flex-direction: row;
        overflow: hidden;
        padding: 12px;
        gap: 16px;
        min-height: 0;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
      }

      /* Teacher view - body padding lớn hơn */
      .srs-slide.teacher-view .srs-body {
        padding: 16px 20px;
        gap: 20px;
      }

      /* Nội dung câu hỏi - cột trái */
      .srs-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        min-width: 200px;
        min-height: 0;
        max-height: 100%;
        overflow: hidden;
        border-radius: 8px;
        padding: 8px;
        background: #fafafa;
      }

      /* Teacher view: content chiếm full chiều cao, không cuộn */
      .srs-slide.teacher-view .srs-content {
        overflow: hidden;
        max-height: 100%;
      }
      .srs-slide.teacher-view .srs-body:not(.no-content) .srs-content {
        flex: 0 1 62%;
        min-width: 0;
      }
      .srs-slide.teacher-view .srs-body:not(.no-content) .srs-options,
      .srs-slide.teacher-view .srs-body:not(.no-content) .srs-options-boolean {
        flex: 0 1 38%;
        min-width: 0;
        max-width: 38%;
      }

      /* Fill/Fill kéo thả: bố cục dọc (nội dung trên, ô nhập dưới) */
      .srs-body.layout-fill {
        flex-direction: column;
        gap: 12px;
      }

      .srs-body.layout-fill .srs-content {
        width: 100%;
        max-height: none;
        min-height: 0;
        flex: 1;
      }

      .srs-body.layout-fill .srs-options {
        width: 100%;
        max-width: none;
        flex: 0 0 auto;
        justify-content: flex-start;
      }

      .srs-slide.teacher-view .srs-body.layout-fill .srs-content,
      .srs-slide.teacher-view .srs-body.layout-fill .srs-options {
        flex: 1;
      }

      /* Sort/Sapxepcau: bố cục dọc (nội dung trên, sort options dưới) */
      .srs-body.layout-sort {
        flex-direction: column;
        gap: 12px;
        overflow: auto;
      }
      .srs-body.layout-sort .srs-content {
        width: 100%;
        max-height: none;
        min-height: 0;
        flex: 0 0 auto;
      }
      .srs-body.layout-sort .srs-sort-root {
        width: 100%;
        flex: 1;
        min-height: 0;
      }

      .srs-slide.teacher-view .srs-content .srs-text {
        font-size: clamp(22px, 3vw, 36px);
        line-height: 1.5;
      }

      /* Canvas container - scale to fit */
      .srs-canvas {
        width: 100%;
        flex: 1;
        min-height: 100px;
        display: flex;
        justify-content: center;
        align-items: center;
        overflow: hidden;
      }

      .srs-canvas-inner {
        position: relative;
        transform-origin: center center;
        box-shadow: 0 1px 4px rgba(0,0,0,0.1);
        border-radius: 6px;
        background: #fff;
      }

      /* QuestionCanvas wrapper - khi dùng QuestionCanvas.renderHtml */
      .srs-canvas-wrap {
        width: 100%;
        height: 100%;
        flex: 1;
        min-height: 100px;
        display: flex;
        justify-content: center;
        align-items: center;
        overflow: hidden;
      }

      .srs-canvas-wrap .question-canvas-container {
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
      }

      .srs-canvas-wrap .question-canvas-inner {
        transform-origin: top left;
        background: #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,0.1);
        border-radius: 6px;
        overflow: visible;
      }

      /* Fix SlideInfor output: .sli-fit và .sli-stage cần height */
      .srs-canvas-wrap .question-canvas-inner .sli-fit {
        width: 100%;
        height: 100%;
        position: relative;
      }
      .srs-canvas-wrap .question-canvas-inner .sli-stage {
        position: relative !important;
        left: auto !important;
        top: auto !important;
      }

      /* Text content */
      .srs-text {
        width: 100%;
        font-size: clamp(14px, 2vw, 18px);
        line-height: 1.5;
        color: #1e293b;
        padding: 12px;
        background: #f8fafc;
        border-radius: 10px;
        border-left: 3px solid #6366f1;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .srs-slide.teacher-view .srs-text {
        font-size: clamp(22px, 3vw, 36px);
        padding: 16px 20px;
        border-left-width: 5px;
      }

      /* QCE Media elements (questionImage, questionVideo, etc.) */
      .srs-qce-media {
        display: flex;
        justify-content: center;
        align-items: center;
        padding: 8px;
        background: #fff;
        border-radius: 8px;
        margin: 4px 0;
      }
      
      .srs-qce-media img {
        max-width: 100%;
        max-height: 300px;
        object-fit: contain;
        border-radius: 6px;
      }
      
      .srs-qce-video {
        width: 100%;
      }
      
      .srs-qce-video iframe,
      .srs-qce-video video {
        max-width: 100%;
        border-radius: 6px;
      }
      
      .srs-qce-math {
        font-size: 24px;
        text-align: center;
        padding: 10px;
      }

      /* Danh sách đáp án - cột phải 50% */
      .srs-options {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        overflow: hidden;
        justify-content: center;
      }

      .srs-option {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 14px;
        background: #f8fafc;
        border: 2px solid #e2e8f0;
        border-radius: 10px;
        cursor: pointer;
        transition: all 0.15s;
        font-size: clamp(13px, 1.8vw, 16px);
        flex-shrink: 0;
      }

      .srs-option:hover {
        border-color: #6366f1;
        background: #eef2ff;
      }

      .srs-option.selected {
        border-color: #6366f1;
        background: #e0e7ff;
      }

      .srs-option.correct {
        border-color: #16a34a !important;
        background: #dcfce7 !important;
        box-shadow: 0 8px 24px rgba(22, 163, 74, 0.18);
      }

      .srs-option.wrong {
        border-color: #dc2626 !important;
        background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%) !important;
        box-shadow: 0 8px 24px rgba(220, 38, 38, 0.18);
      }

      .srs-option-letter {
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #e2e8f0;
        border-radius: 50%;
        font-weight: 700;
        color: #475569;
        flex-shrink: 0;
        font-size: 14px;
      }

      .srs-option.selected .srs-option-letter {
        background: #6366f1;
        color: #fff;
      }

      .srs-option-text {
        flex: 1;
        word-break: break-word;
        overflow: visible;
      }

      .srs-option-text img {
        max-height: 50px;
        border-radius: 6px;
        vertical-align: middle;
        margin-left: 6px;
      }

      /* ========== TEACHER VIEW - TO RÕ CHO TRÌNH CHIẾU ========== */
      .srs-slide.teacher-view .srs-options {
        gap: 14px;
      }

      .srs-slide.teacher-view .srs-option {
        padding: 18px 24px;
        font-size: clamp(20px, 2.8vw, 32px);
        border-width: 3px;
        border-radius: 16px;
        gap: 16px;
        min-height: 60px;
      }

      .srs-slide.teacher-view .srs-option-letter {
        width: clamp(44px, 5vw, 60px);
        height: clamp(44px, 5vw, 60px);
        font-size: clamp(20px, 2.5vw, 28px);
      }

      .srs-slide.teacher-view .srs-option-text {
        line-height: 1.5;
        font-size: clamp(20px, 2.8vw, 32px);
      }

      .srs-slide.teacher-view .srs-option-text img {
        max-height: 120px;
      }

      /* KaTeX trong options */
      .srs-option-text .katex { font-size: 1em; }
      .srs-slide.teacher-view .srs-option-text .katex { font-size: 1.1em; }
      .srs-option-latex { display: inline-block; margin-left: 6px; vertical-align: middle; }
      .srs-option-image { max-height: 60px; border-radius: 6px; vertical-align: middle; margin-left: 6px; }
      .srs-slide.teacher-view .srs-option-image { max-height: 100px; }

      /* Grid 2 cột cho choice/multiple khi có 4 options & không có content */
      .srs-slide.teacher-view .srs-options.srs-grid-2col {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
        align-content: center;
      }

      /* Màu nền tùy chọn kiểu Kahoot cho teacher grid */
      .srs-slide.teacher-view .srs-options.srs-grid-2col .srs-option {
        min-height: 0;
        justify-content: flex-start;
      }

      /* Footer - compact */
      .srs-footer {
        flex-shrink: 0;
        padding: 10px 16px;
        border-top: 1px solid #e2e8f0;
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 12px;
        background: #fff;
      }

      .srs-feedback {
        font-size: 14px;
        font-weight: 500;
      }

      .srs-feedback.correct { color: #16a34a; }
      .srs-feedback.wrong { color: #dc2626; }

      .srs-submit {
        padding: 10px 32px;
        font-size: 16px;
        font-weight: 600;
        background: linear-gradient(135deg, #6366f1, #4f46e5);
        color: #fff;
        border: none;
        border-radius: 10px;
        cursor: pointer;
        transition: transform 0.15s, box-shadow 0.15s;
        box-shadow: 0 3px 10px rgba(99, 102, 241, 0.3);
      }

      .srs-submit:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4);
      }

      /* Boolean options - 2 cột */
      .srs-boolean-options {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
        width: 100%;
        max-width: none;
        margin: 0 auto;
      }

      .srs-boolean-btn {
        padding: 16px;
        font-size: 18px;
        font-weight: 600;
        border: 2px solid #e2e8f0;
        border-radius: 12px;
        cursor: pointer;
        transition: all 0.15s;
        background: #fff;
      }

      /* Teacher view boolean - to rõ */
      .srs-slide.teacher-view .srs-boolean-options {
        max-width: 90%;
        gap: 20px;
      }

      .srs-slide.teacher-view .srs-boolean-btn {
        padding: clamp(20px, 4vh, 48px) clamp(16px, 3vw, 40px);
        font-size: clamp(24px, 4vw, 48px);
        font-weight: 800;
        border-width: 4px;
        border-radius: 18px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.08);
      }

      .srs-boolean-btn.true-btn:hover,
      .srs-boolean-btn.true-btn.selected {
        background: #dcfce7;
        border-color: #16a34a;
        color: #16a34a;
      }

      .srs-boolean-btn.false-btn:hover,
      .srs-boolean-btn.false-btn.selected {
        background: #fee2e2;
        border-color: #dc2626;
        color: #dc2626;
      }

      .srs-boolean-btn.correct {
        background: #dcfce7 !important;
        border-color: #16a34a !important;
        color: #16a34a !important;
        box-shadow: 0 8px 24px rgba(22, 163, 74, 0.18) !important;
      }

      .srs-boolean-btn.wrong {
        background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%) !important;
        border-color: #dc2626 !important;
        color: #dc2626 !important;
        box-shadow: 0 8px 24px rgba(220, 38, 38, 0.18) !important;
      }

      /* Fill input */
      .srs-fill-inputs {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .srs-fill-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .srs-fill-input {
        min-width: 100px;
        padding: 10px 14px;
        font-size: 15px;
        border: 2px solid #e2e8f0;
        border-radius: 8px;
        outline: none;
        transition: border-color 0.15s;
      }

      .srs-fill-input:focus {
        border-color: #6366f1;
      }

      /* Teacher fill - to rõ */
      .srs-slide.teacher-view .srs-fill-inputs {
        gap: 14px;
      }
      .srs-slide.teacher-view .srs-fill-row {
        gap: 14px;
        font-size: clamp(18px, 2.5vw, 28px);
      }
      .srs-slide.teacher-view .srs-fill-input {
        min-width: 150px;
        flex: 1;
        padding: 14px 20px;
        font-size: clamp(18px, 2.5vw, 26px);
        border-width: 3px;
        border-radius: 12px;
      }

      /* Fill kéo thả */
      .srs-fill-slot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 70px;
        min-height: 36px;
        padding: 6px 14px;
        background: #f1f5f9;
        border: 2px dashed #94a3b8;
        border-radius: 6px;
        margin: 3px;
      }

      .srs-fill-slot.filled {
        background: #dbeafe;
        border-style: solid;
        border-color: #3b82f6;
      }

      .srs-word-bank {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 12px;
        background: #f8fafc;
        border-radius: 10px;
        margin-top: 10px;
      }

      .srs-word-chip {
        padding: 6px 14px;
        background: #fff;
        border: 2px solid #6366f1;
        border-radius: 16px;
        cursor: grab;
        font-size: 13px;
        font-weight: 500;
        color: #6366f1;
        transition: all 0.15s;
      }

      .srs-word-chip:hover {
        background: #6366f1;
        color: #fff;
      }

      .srs-word-chip.used {
        opacity: 0.4;
        cursor: not-allowed;
      }

      /* Teacher kéo thả - to rõ */
      .srs-slide.teacher-view .srs-fill-slot {
        min-width: 100px;
        min-height: 44px;
        padding: 10px 18px;
        font-size: clamp(16px, 2vw, 24px);
        border-width: 3px;
        border-radius: 10px;
      }
      .srs-slide.teacher-view .srs-word-bank {
        padding: 16px;
        gap: 10px;
      }
      .srs-slide.teacher-view .srs-word-chip {
        padding: 10px 20px;
        font-size: clamp(16px, 2vw, 24px);
        border-width: 3px;
        border-radius: 20px;
      }

      /* ═══════ Fill Blank (Điền khuyết) ═══════ */
      .srs-fb-root {
        width: 100%; padding: 10px 0;
      }
      .srs-fb-text {
        font-size: clamp(16px, 2.2vw, 26px); line-height: 2.2;
        color: #1e293b; font-weight: 600;
      }
      .srs-fb-slot {
        display: inline-block; min-width: 80px; min-height: 36px;
        border: 2px dashed #6366f1; border-radius: 8px;
        background: #eef2ff; text-align: center; vertical-align: middle;
        margin: 2px 4px; padding: 4px 8px; cursor: pointer;
        transition: all .2s; position: relative;
      }
      .srs-fb-slot.filled {
        border-style: solid; border-color: #16a34a; background: #dcfce7;
      }
      .srs-fb-slot.wrong {
        border-color: #ef4444; background: #fef2f2;
      }
      .srs-fb-slot.correct {
        border-color: #16a34a; background: #dcfce7;
      }
      .srs-fb-placeholder {
        color: #6366f1; font-weight: 800; font-size: 0.85em;
      }
      .srs-fb-input {
        display: inline-block; width: 120px; min-height: 32px;
        border: 2px solid #6366f1; border-radius: 8px;
        padding: 4px 8px; font-size: inherit; font-weight: 700;
        text-align: center; outline: none; background: #fff;
      }
      .srs-fb-input:focus { border-color: #4338ca; box-shadow: 0 0 0 3px rgba(99,102,241,.2); }
      .srs-fb-input.correct { border-color: #16a34a; background: #dcfce7; }
      .srs-fb-input.wrong { border-color: #ef4444; background: #fef2f2; }
      .srs-fb-bank {
        display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px;
        padding: 12px; background: #f8fafc; border-radius: 12px;
        border: 1px solid #e2e8f0; justify-content: center;
      }
      .srs-fb-chip {
        padding: 8px 16px; border: 2px solid #6366f1; border-radius: 999px;
        background: #fff; color: #4338ca; font-weight: 800; cursor: pointer;
        font-size: clamp(14px, 1.8vw, 20px); transition: all .15s;
        user-select: none; -webkit-user-select: none;
      }
      .srs-fb-chip:hover { background: #eef2ff; transform: scale(1.05); }
      .srs-fb-chip.used { opacity: .35; pointer-events: none; text-decoration: line-through; }
      .srs-fb-chip.srs-fb-flying {
        position: fixed; z-index: 99999; pointer-events: none;
        transition: left .35s cubic-bezier(.4,0,.2,1), top .35s cubic-bezier(.4,0,.2,1);
      }
      .srs-fb-answers {
        margin-top: 12px; display: flex; flex-wrap: wrap; gap: 8px;
      }
      .srs-fb-ans-badge {
        padding: 4px 12px; border-radius: 8px;
        background: #dbeafe; color: #1e40af; font-weight: 800; font-size: 14px;
      }
      /* Teacher fillblank: lớn hơn */
      .srs-slide.teacher-view .srs-fb-text {
        font-size: clamp(20px, 2.8vw, 32px); line-height: 2.4;
      }
      .srs-slide.teacher-view .srs-fb-slot { min-width: 100px; min-height: 44px; padding: 6px 12px; }
      .srs-slide.teacher-view .srs-fb-chip { padding: 10px 20px; font-size: clamp(16px, 2vw, 24px); }
      .srs-slide.teacher-view .srs-fb-input { width: 160px; min-height: 40px; font-size: clamp(16px, 2vw, 22px); }

      /* Sort - root container */
      .srs-sort-root {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      /* Sort - drop zone (vùng chứa thứ tự) */
      .srs-sort-drop {
        border: 2px dashed #93c5fd;
        border-radius: 12px;
        min-height: 56px;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        transition: background 0.2s, border-color 0.2s;
        position: relative;
        background: rgba(239,246,255,0.5);
        flex: 1;
      }
      .srs-sort-drop-hint {
        color: #93c5fd;
        font-style: italic;
        text-align: center;
        padding: 14px 0;
        pointer-events: none;
        width: 100%;
      }
      .srs-sort-drop .srs-sort-item {
        cursor: pointer;
        border-color: #2563eb;
        background: #eff6ff;
      }
      .srs-sort-drop .srs-sort-item:hover {
        border-color: #ef4444;
        background: #fef2f2;
      }
      .srs-sort-drop .srs-sort-item.srs-sort-dragging {
        opacity: 0.4;
      }
      .srs-sort-drop .srs-sort-drop-bar {
        height: 4px;
        background: #3b82f6;
        border-radius: 2px;
        transition: all 0.15s;
      }

      /* Sort - kho đáp án */
      .srs-sort-source {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: center;
      }

      .srs-sort-item {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        background: #fff;
        border: 2px solid #cbd5e1;
        border-radius: 10px;
        cursor: pointer;
        transition: all 0.2s ease;
        user-select: none;
        position: relative;
      }
      .srs-sort-item:hover {
        border-color: #2563eb;
        box-shadow: 0 2px 8px rgba(37,99,235,0.15);
        transform: translateY(-1px);
      }
      .srs-sort-item:active {
        transform: scale(0.96);
      }
      .srs-sort-item.srs-sort-flying {
        position: fixed;
        z-index: 99999;
        pointer-events: none;
        transition: left 0.35s cubic-bezier(.4,0,.2,1), top 0.35s cubic-bezier(.4,0,.2,1), transform 0.35s;
      }
      .srs-sort-text { flex: 1; }

      /* Sort - arrow icon */
      .srs-sort-arrow {
        color: #fff;
        background: #2563eb;
        width: 32px; height: 32px;
        display: inline-flex; align-items: center; justify-content: center;
        border-radius: 6px;
        font-size: 14px;
        flex-shrink: 0;
        transition: background 0.2s;
      }
      .srs-sort-item:hover .srs-sort-arrow {
        background: #1d4ed8;
      }
      .srs-sort-drop .srs-sort-arrow {
        background: #ef4444;
      }

      /* Sort - order badge trong drop zone */
      .srs-sort-order {
        width: 24px; height: 24px;
        display: inline-flex; align-items: center; justify-content: center;
        background: #2563eb; color: #fff;
        border-radius: 50%; font-weight: 700; font-size: 13px; flex-shrink: 0;
      }

      /* Sort - correct highlight */
      .srs-sort-item.correct {
        border-color: #10b981;
        background: #dcfce7;
      }
      .srs-sort-item.correct .srs-sort-order {
        background: #10b981;
      }
      .srs-sort-item.wrong {
        border-color: #ef4444;
        background: #fef2f2;
      }

      /* Sort layout: horizontal - Ngang 2 cột: drop TRÊN, items 2 cột DƯỚI */
      .srs-sort-horizontal .srs-sort-source {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .srs-sort-horizontal .srs-sort-drop {
        min-height: 120px;
      }
      .srs-sort-horizontal .srs-sort-drop-hint {
        padding: 30px 20px;
      }

      /* Sort layout: vertical - Dọc: items TRÁI, drop PHẢI */
      .srs-sort-vertical {
        flex-direction: row;
        align-items: stretch;
        gap: 16px;
      }
      .srs-sort-vertical .srs-sort-source {
        flex-direction: column;
        flex: 0 0 48%;
        flex-wrap: nowrap;
        gap: 10px;
      }
      .srs-sort-vertical .srs-sort-drop {
        flex: 1;
        min-height: 200px;
      }
      .srs-sort-vertical .srs-sort-drop-hint {
        padding: 40px 20px;
      }
      .srs-sort-vertical .srs-sort-source > .srs-sort-item {
        width: 100%;
      }

      /* Sort layout: word (sapxepcau) - drop TRÊN, items flex-wrap ngang DƯỚI */
      .srs-sort-word .srs-sort-drop {
        min-height: 120px;
        flex-direction: row;
        flex-wrap: wrap;
      }
      .srs-sort-word .srs-sort-drop-hint {
        padding: 30px 20px;
      }

      /* Teacher sort - to rõ */
      .srs-slide.teacher-view .srs-sort-item {
        padding: 14px 20px;
        font-size: clamp(17px, 2.2vw, 26px);
        border-width: 3px;
        border-radius: 12px;
        gap: 14px;
      }

      /* Essay */
      .srs-textarea {
        width: 100%;
        min-height: 100px;
        max-height: 150px;
        padding: 12px;
        font-size: 15px;
        border: 2px solid #e2e8f0;
        border-radius: 10px;
        resize: none;
        outline: none;
      }

      .srs-textarea:focus {
        border-color: #6366f1;
      }

      /* Star rating */
      .srs-stars {
        display: flex;
        gap: 6px;
        justify-content: center;
      }

      .srs-star {
        font-size: 32px;
        cursor: pointer;
        color: #e2e8f0;
        transition: all 0.15s;
      }

      .srs-star:hover,
      .srs-star.active {
        color: #fbbf24;
        transform: scale(1.1);
      }

      /* Teacher star - to rõ */
      .srs-slide.teacher-view .srs-stars {
        gap: 12px;
      }
      .srs-slide.teacher-view .srs-star {
        font-size: clamp(40px, 6vw, 72px);
      }

      /* Upload */
      .srs-upload-zone {
        width: 100%;
        padding: 24px;
        border: 2px dashed #e2e8f0;
        border-radius: 12px;
        text-align: center;
        cursor: pointer;
        transition: all 0.15s;
      }

      .srs-upload-zone:hover {
        border-color: #6366f1;
        background: #f8fafc;
      }

      .srs-upload-icon { font-size: 36px; margin-bottom: 8px; }

      /* Teacher upload - to rõ */
      .srs-slide.teacher-view .srs-upload-zone {
        padding: clamp(24px, 4vh, 48px);
        border-width: 3px;
        border-radius: 16px;
        font-size: clamp(16px, 2vw, 24px);
      }
      .srs-slide.teacher-view .srs-upload-icon {
        font-size: clamp(40px, 6vw, 64px);
      }

      /* Wordcloud */
      .srs-wordcloud-input {
        width: 100%;
        max-width: 300px;
        padding: 12px 18px;
        font-size: 16px;
        border: 2px solid #e2e8f0;
        border-radius: 24px;
        text-align: center;
        outline: none;
      }

      .srs-wordcloud-input:focus {
        border-color: #6366f1;
      }

      /* Teacher wordcloud - to rõ */
      .srs-slide.teacher-view .srs-wordcloud-input {
        max-width: 80%;
        padding: 18px 28px;
        font-size: clamp(20px, 3vw, 32px);
        border-width: 3px;
        border-radius: 30px;
      }

      /* Ghép nối */
      .srs-match-container {
        display: flex;
        gap: 24px;
        justify-content: center;
        flex-wrap: wrap;
        width: 100%;
      }

      .srs-match-col {
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex: 1;
        min-width: 0;
      }

      .srs-match-item {
        padding: 10px 16px;
        background: #f8fafc;
        border: 2px solid #e2e8f0;
        border-radius: 8px;
        font-size: 14px;
        cursor: pointer;
        transition: all 0.15s;
      }

      .srs-match-item:hover,
      .srs-match-item.selected {
        border-color: #6366f1;
        background: #e0e7ff;
      }

      .srs-match-item.matched {
        background: #dcfce7;
        border-color: #16a34a;
      }

      /* Teacher ghép nối & ghép hình - to rõ */
      .srs-slide.teacher-view .srs-match-container {
        gap: clamp(16px, 3vw, 40px);
      }
      .srs-slide.teacher-view .srs-match-col {
        gap: 10px;
      }
      .srs-slide.teacher-view .srs-match-item {
        padding: 14px 20px;
        font-size: clamp(16px, 2.2vw, 26px);
        border-width: 3px;
        border-radius: 12px;
      }

      /* Ghép hình - hình ảnh cột trái */
      .srs-match-img-container {
        display: flex;
        gap: 24px;
        justify-content: center;
        flex-wrap: wrap;
        width: 100%;
        align-items: flex-start;
      }

      .srs-match-img-col {
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
        min-width: 0;
      }

      .srs-match-img-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 14px;
        background: #f8fafc;
        border: 2px solid #e2e8f0;
        border-radius: 10px;
        cursor: pointer;
        transition: all 0.15s;
        font-size: 14px;
      }

      .srs-match-img-item:hover,
      .srs-match-img-item.selected {
        border-color: #6366f1;
        background: #e0e7ff;
      }

      .srs-match-img-item.matched {
        background: #dcfce7;
        border-color: #16a34a;
      }

      .srs-match-img-item img {
        max-width: 80px;
        max-height: 60px;
        object-fit: contain;
        border-radius: 6px;
        flex-shrink: 0;
      }

      .srs-match-img-badge {
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #e2e8f0;
        border-radius: 50%;
        font-weight: 700;
        color: #475569;
        font-size: 13px;
        flex-shrink: 0;
      }

      .srs-match-img-text {
        flex: 1;
        word-break: break-word;
      }

      /* Teacher ghép hình - to rõ */
      .srs-slide.teacher-view .srs-match-img-container {
        gap: clamp(16px, 3vw, 40px);
      }
      .srs-slide.teacher-view .srs-match-img-col {
        gap: 12px;
      }
      .srs-slide.teacher-view .srs-match-img-item {
        padding: 14px 18px;
        font-size: clamp(16px, 2.2vw, 26px);
        border-width: 3px;
        border-radius: 14px;
        gap: 14px;
      }
      .srs-slide.teacher-view .srs-match-img-item img {
        max-width: 120px;
        max-height: 90px;
        border-radius: 8px;
      }
      .srs-slide.teacher-view .srs-match-img-badge {
        width: clamp(32px, 3.5vw, 46px);
        height: clamp(32px, 3.5vw, 46px);
        font-size: clamp(14px, 1.8vw, 22px);
      }

      /* Teacher essay - to rõ */
      .srs-slide.teacher-view .srs-textarea {
        font-size: clamp(18px, 2.5vw, 28px);
        padding: 18px;
        border-width: 3px;
        border-radius: 14px;
        min-height: 120px;
      }

      /* Media - fit trong content */
      .srs-media {
        max-width: 100%;
        max-height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        overflow: hidden;
      }

      .srs-media img {
        max-width: 100%;
        max-height: 200px;
        border-radius: 10px;
        object-fit: contain;
      }

      .srs-media video {
        max-width: 100%;
        max-height: 200px;
        border-radius: 10px;
      }

      .srs-media iframe {
        width: 100%;
        max-width: 400px;
        aspect-ratio: 16/9;
        border-radius: 10px;
        border: none;
      }

      /* Layout không có content - options full width */
      .srs-body.no-content .srs-options,
      .srs-body.no-content .srs-options-boolean {
        max-width: 600px;
        margin: 0 auto;
      }

      .srs-slide.teacher-view .srs-body.no-content .srs-options,
      .srs-slide.teacher-view .srs-body.no-content .srs-options-boolean {
        max-width: 90%;
      }

      /* Teacher footer */
      .srs-slide.teacher-view .srs-footer {
        padding: 12px 20px;
      }
      .srs-slide.teacher-view .srs-submit {
        padding: 12px 36px;
        font-size: clamp(16px, 2vw, 22px);
        border-radius: 12px;
      }

      /* Sort/sapxepcau teacher footer — compact, cùng hàng tools */
      .srs-slide.teacher-view .srs-sort-footer {
        padding: 6px 16px;
        border-top: none;
        background: transparent;
        justify-content: center;
      }
      .srs-slide.teacher-view .srs-sort-footer .srs-submit {
        padding: 6px 18px;
        font-size: clamp(12px, 1.4vw, 16px);
        border-radius: 8px;
        box-shadow: 0 2px 6px rgba(99, 102, 241, 0.2);
      }

      /* Teacher fill answer hiển thị */
      .srs-slide.teacher-view .srs-fill-answer {
        display: inline-block;
        padding: 6px 14px;
        background: #dcfce7;
        border: 2px solid #16a34a;
        border-radius: 8px;
        font-weight: 700;
        color: #16a34a;
        font-size: clamp(16px, 2vw, 24px);
        margin-left: 8px;
      }

      /* === Presentation mode: full width + cuộn dọc === */
      body.presentation-mode .srs-slide {
        height: auto;
        min-height: 100vh;
        overflow: visible;
      }
      body.presentation-mode .srs-body {
        overflow: visible;
        min-height: 0;
        height: auto;
        flex-wrap: wrap;
      }
      body.presentation-mode .srs-content {
        max-height: none;
        overflow: visible;
        height: auto;
      }
      body.presentation-mode .srs-options {
        overflow: visible;
      }
      body.presentation-mode .srs-text {
        overflow: visible;
        white-space: normal;
      }

      @media (max-width: 1024px) {
        .srs-slide,
        body.presentation-mode .srs-slide {
          height: auto;
          min-height: 100vh;
          overflow: visible;
        }

        .srs-body,
        body.presentation-mode .srs-body {
          flex-direction: column;
          overflow: auto;
          height: auto;
          padding: 10px;
          gap: 14px;
        }

        .srs-content,
        .srs-slide.teacher-view .srs-content,
        body.presentation-mode .srs-content {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          max-height: none;
          overflow: visible;
        }

        .srs-options,
        .srs-slide.teacher-view .srs-options,
        .srs-boolean-options,
        .srs-slide.teacher-view .srs-boolean-options,
        .srs-body.no-content .srs-options,
        .srs-body.no-content .srs-options-boolean,
        .srs-slide.teacher-view .srs-body.no-content .srs-options,
        .srs-slide.teacher-view .srs-body.no-content .srs-options-boolean,
        body.presentation-mode .srs-options,
        body.presentation-mode .srs-boolean-options {
          display: flex !important;
          flex-direction: column;
          gap: 14px;
          width: 100%;
          max-width: 100%;
          margin: 0;
          overflow: visible;
        }

        .srs-option,
        .srs-slide.teacher-view .srs-option {
          width: 100%;
          min-height: 132px;
          padding: 16px;
          align-items: flex-start;
          border-radius: 16px;
          gap: 14px;
        }

        .srs-option-text,
        .srs-slide.teacher-view .srs-option-text {
          font-size: clamp(18px, 3.6vw, 28px);
          line-height: 1.32;
        }

        .srs-option-letter,
        .srs-slide.teacher-view .srs-option-letter {
          width: clamp(36px, 8vw, 48px);
          height: clamp(36px, 8vw, 48px);
          font-size: clamp(16px, 3.4vw, 22px);
          margin-top: 2px;
        }

        .srs-boolean-btn,
        .srs-slide.teacher-view .srs-boolean-btn {
          width: 100%;
          min-height: 112px;
          padding: 16px 18px;
          font-size: clamp(18px, 3.8vw, 26px);
          border-radius: 16px;
        }

        .srs-footer,
        .srs-slide.teacher-view .srs-footer {
          padding: 12px 14px;
        }

        .srs-submit,
        .srs-slide.teacher-view .srs-submit {
          min-height: 54px;
          width: 100%;
          max-width: 420px;
          font-size: clamp(17px, 3.6vw, 22px);
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== UTILITIES ====================

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getOptionLetter(i) {
    return String.fromCharCode(65 + i);
  }

  function normalizeOptions(input) {
    if (Array.isArray(input)) {
      return input.map(x => String(x ?? '').trim()).filter(Boolean);
    }
    const s = String(input ?? '').trim();
    if (!s) return [];
    return s.split(/\r?\n|\s*;\s*/g).map(x => x.trim()).filter(Boolean);
  }

  // Render basic shapes
  function renderBasicShape(shapeType, w, h, style) {
    const stroke = style.stroke || style.borderColor || '#333';
    const fill = style.fill || style.background || 'none';
    const strokeWidth = style.strokeWidth || style.borderWidth || 2;
    
    let svg = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg">';
    
    switch (shapeType) {
      case 'rect':
      case 'rectangle':
        svg += '<rect x="1" y="1" width="' + (w-2) + '" height="' + (h-2) + '" stroke="' + stroke + '" fill="' + fill + '" stroke-width="' + strokeWidth + '"/>';
        break;
      case 'circle':
      case 'ellipse':
        svg += '<ellipse cx="' + (w/2) + '" cy="' + (h/2) + '" rx="' + (w/2-2) + '" ry="' + (h/2-2) + '" stroke="' + stroke + '" fill="' + fill + '" stroke-width="' + strokeWidth + '"/>';
        break;
      case 'triangle':
        svg += '<polygon points="' + (w/2) + ',2 2,' + (h-2) + ' ' + (w-2) + ',' + (h-2) + '" stroke="' + stroke + '" fill="' + fill + '" stroke-width="' + strokeWidth + '"/>';
        break;
      case 'line':
        svg += '<line x1="0" y1="' + (h/2) + '" x2="' + w + '" y2="' + (h/2) + '" stroke="' + stroke + '" stroke-width="' + strokeWidth + '"/>';
        break;
      case 'arrow':
        svg += '<line x1="5" y1="' + (h/2) + '" x2="' + (w-10) + '" y2="' + (h/2) + '" stroke="' + stroke + '" stroke-width="' + strokeWidth + '" marker-end="url(#arrowhead)"/>';
        svg += '<defs><marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="' + stroke + '"/></marker></defs>';
        break;
      default:
        svg += '<rect x="1" y="1" width="' + (w-2) + '" height="' + (h-2) + '" stroke="' + stroke + '" fill="' + fill + '" stroke-width="' + strokeWidth + '"/>';
    }
    
    svg += '</svg>';
    return svg;
  }

  // Render geometry path từ points
  function renderGeometryPath(points, w, h, style) {
    if (!points || points.length === 0) return '';
    
    const stroke = style.stroke || style.color || '#333';
    const fill = style.fill || 'none';
    const strokeWidth = style.strokeWidth || 2;
    
    // Build path data
    let d = 'M ' + (points[0].x || 0) + ' ' + (points[0].y || 0);
    for (let i = 1; i < points.length; i++) {
      d += ' L ' + (points[i].x || 0) + ' ' + (points[i].y || 0);
    }
    if (style.closed) d += ' Z';
    
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg">' +
           '<path d="' + d + '" stroke="' + stroke + '" fill="' + fill + '" stroke-width="' + strokeWidth + '"/>' +
           '</svg>';
  }

  function getDefaultTitle(type) {
    const titles = {
      'choice': 'Trắc nghiệm: Chọn 1 đáp án đúng',
      'multiple': 'Nhiều đáp án: Chọn tất cả đáp án đúng',
      'boolean': 'Đúng/Sai: Xác định phát biểu đúng hay sai',
      'fill': 'Điền từ: Điền vào chỗ trống',
      'fillblank': 'Điền khuyết: Điền từ vào chỗ trống',
      'fillkeotha': 'Kéo thả: Kéo từ vào chỗ trống',
      'sort': 'Sắp xếp: Kéo để sắp xếp thứ tự',
      'sapxepcau': 'Sắp xếp câu: Kéo để ghép thành câu hoàn chỉnh',
      'ghepnoi': 'Ghép nối: Nối các cặp tương ứng',
      'ghephinh': 'Ghép hình: Nối hình ảnh với nội dung tương ứng',
      'quantam': 'Quan tâm: Nhập từ khóa bạn quan tâm',
      'binhchonsao': 'Bình chọn: Đánh giá bằng số sao',
      'essay': 'Tự luận: Viết câu trả lời',
      'upload': 'Nộp file: Tải lên bài làm'
    };
    return titles[type] || 'Câu hỏi';
  }

  // ==================== RENDER QUESTION CONTENT ====================

  function hasRealContent(elements) {
    if (!elements || !Array.isArray(elements)) return false;
    return elements.some(function(el) {
      if (!el || !el.type) return false;
      // Bỏ qua elements thuộc cấu trúc câu hỏi (prompt, option, dropzone, media)
      if (el.style && el.style._qRole) return false;
      // Bỏ qua placeholder TEXT - nhưng KHÔNG bỏ qua media placeholder có URL thực
      if (el.id && el.id.includes('placeholder')) {
        // Nếu là image/video với URL thực -> vẫn tính là real content
        if ((el.type === 'image' || el.type === 'video') && el.url && el.url.trim()) {
          return true;
        }
        return false;
      }
      
      const type = el.type;
      
      // Text/richtext - kiểm tra có nội dung thực
      if (type === 'text' || type === 'richtext') {
        const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!content) return false;
        const lower = content.toLowerCase();
        if (/nhập.*nội.*dung/i.test(lower) || /nhập.*câu.*hỏi/i.test(lower) || /nội.*dung.*câu.*hỏi/i.test(lower)) return false;
        return true;
      }
      
      // Image - có url
      if (type === 'image') return el.url && !el.placeholder;
      
      // Video - có url hoặc embedHtml
      if (type === 'video') return (el.url && el.url.trim()) || (el.embedHtml && el.embedHtml.trim());
      
      // Math - có latex
      if (type === 'math') return el.latex && el.latex.trim();
      
      // Shape - có svgData hoặc shapeType
      if (type === 'shape') return el.svgData || el.shapeType || el.url;
      
      // Geometry - có points hoặc svgData
      if (type === 'geometry') return el.points || el.svgData || el.url;
      
      // Chart - có chartData
      if (type === 'chart') return el.chartData || el.url;
      
      // Audio
      if (type === 'audio') return el.url && el.url.trim();
      
      // Iframe/embed
      if (type === 'iframe' || type === 'embed') return el.src || el.html;
      
      return false;
    });
  }

  function renderQuestionContent(q) {
    let html = '';
    
    // Debug log các trường QCE
    console.log('[SlideRenderSimple] renderQuestionContent - full slide:', JSON.stringify(q, null, 2).substring(0, 2000));
    console.log('[SlideRenderSimple] renderQuestionContent:', {
      hasQuestionDesign: !!(q.questionDesign?.elements?.length),
      questionDesignElementsCount: q.questionDesign?.elements?.length || 0,
      hasQuestionImage: !!(q.questionImage),
      questionImageCount: Array.isArray(q.questionImage) ? q.questionImage.length : (q.questionImage ? 1 : 0),
      hasQuestionVideo: !!(q.questionVideo),
      hasQuestionGeometry: !!(q.questionGeometry),
      hasQuestionLatex: !!(q.questionLatex),
      hasUrl: !!(q.url),
      hasText: !!(q.text)
    });
    
    // Render từ questionDesign nếu có
    if (q.questionDesign && q.questionDesign.elements && q.questionDesign.elements.length > 0) {
      const design = q.questionDesign;
      
      console.log('[SlideRenderSimple] questionDesign elements:', design.elements.length, 
                  'types:', design.elements.map(e => e?.type).join(', '));
      
      // Kiểm tra có nội dung thực không
      const hasContent = hasRealContent(design.elements);
      console.log('[SlideRenderSimple] hasRealContent:', hasContent);
      
      if (!hasContent) {
        // Không có nội dung thực - render text/media thay thế
        if (q.text) html += '<div class="srs-text">' + q.text + '</div>';
        if (q.url || q.image || q.media) html += renderMedia(q.url || q.image || q.media);
        // Không return ở đây - tiếp tục kiểm tra questionImage/Video/...
      } else {
        // Lọc bỏ elements thuộc cấu trúc câu hỏi (prompt, option, dropzone, media)
        var filteredDesign = design;
        var filteredEls = design.elements.filter(function(el) {
          return !(el && el.style && el.style._qRole);
        });
        if (filteredEls.length < design.elements.length) {
          filteredDesign = Object.assign({}, design, { elements: filteredEls });
        }
        var filteredHasContent = filteredEls.length > 0 && hasRealContent(filteredEls);
        
        if (!filteredHasContent) {
          // Chỉ có elements cấu trúc câu hỏi, không cần render content
        } else if (window.QuestionCanvas && typeof window.QuestionCanvas.renderHtml === 'function') {
        // Thử dùng QuestionCanvas nếu có (render chính xác hơn)
          try {
            console.log('[SlideRenderSimple] Using QuestionCanvas.renderHtml');
            const qcHtml = window.QuestionCanvas.renderHtml(filteredDesign);
            console.log('[SlideRenderSimple] QuestionCanvas result length:', qcHtml?.length);
            if (qcHtml && qcHtml.trim()) {
              html += '<div class="srs-canvas-wrap">' + qcHtml + '</div>';
              // Không return - tiếp tục kiểm tra questionImage/Video/...
            }
          } catch (e) {
            console.warn('[SlideRenderSimple] QuestionCanvas error:', e);
          }
        }
        
        // Fallback render nếu chưa có html từ QuestionCanvas
        if (!html && filteredHasContent) {
          console.log('[SlideRenderSimple] Using fallback render');
          
          // Fallback: Render thủ công - collect elements trước
          const stageW = filteredDesign.stage?.width || 960;
          const stageH = filteredDesign.stage?.height || 280;
          const bg = filteredDesign.background?.color || 'transparent';
          
          let elementsHtml = '';
          
          filteredDesign.elements.forEach(function(el) {
            if (!el || !el.type) return;
            // Skip placeholder nhưng KHÔNG skip nếu là image/video có URL thực
            if (el.id && el.id.includes('placeholder')) {
              if ((el.type === 'image' || el.type === 'video') && el.url && el.url.trim()) {
                // Tiếp tục render media placeholder với URL thực
              } else {
                return;
              }
            }
            
            // Skip placeholder text
            if (el.type === 'text' || el.type === 'richtext') {
              const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
              if (!content) return;
              if (/nhập.*nội.*dung/i.test(content) || /nhập.*câu.*hỏi/i.test(content)) return;
            }
            
            console.log('[SlideRenderSimple] Rendering element:', el.type, el);
            
            const x = el.x || 0;
            const y = el.y || 0;
            const w = el.w || 100;
            const h = el.h || 50;
            const style = 'position:absolute; left:' + x + 'px; top:' + y + 'px; width:' + w + 'px; height:' + h + 'px;';
            
            if (el.type === 'text' || el.type === 'richtext') {
              const content = el.html || el.text || '';
              if (content.trim()) {
                const ts = el.style || {};
                const textStyle = style + 
                  'font-size:' + (ts.fontSize || 20) + 'px;' +
                  'color:' + (ts.color || '#1e293b') + ';' +
                  'text-align:' + (ts.align || 'left') + ';' +
                  'font-weight:' + (ts.fontWeight || 'normal') + ';' +
                  'font-style:' + (ts.fontStyle || 'normal') + ';' +
                  'line-height:1.4; overflow:visible; padding:2px;';
                elementsHtml += '<div style="' + textStyle + '">' + content + '</div>';
              }
            } else if (el.type === 'image' && el.url && !el.placeholder) {
              elementsHtml += '<img src="' + esc(el.url) + '" style="' + style + 'object-fit:contain;" />';
            } else if (el.type === 'video') {
              if (el.embedHtml) {
                let embedHtml = el.embedHtml;
                embedHtml = embedHtml.replace(/width=["'][^"']*["']/gi, 'width="100%"');
                embedHtml = embedHtml.replace(/height=["'][^"']*["']/gi, 'height="100%"');
                elementsHtml += '<div style="' + style + 'overflow:hidden;">' + embedHtml + '</div>';
              } else if (el.url) {
                elementsHtml += '<video src="' + esc(el.url) + '" controls style="' + style + 'object-fit:contain;"></video>';
              }
            } else if (el.type === 'math' && el.latex) {
              const latex = esc(el.latex);
              elementsHtml += '<div style="' + style + 'display:flex; align-items:center; justify-content:center; font-size:20px;" class="math-element" data-latex="' + latex + '">\\(' + latex + '\\)</div>';
            } else if (el.type === 'shape') {
              if (el.svgData) {
                elementsHtml += '<div style="' + style + 'overflow:hidden;">' + el.svgData + '</div>';
              } else if (el.url) {
                elementsHtml += '<img src="' + esc(el.url) + '" style="' + style + 'object-fit:contain;" />';
              } else if (el.shapeType) {
                const shapeHtml = renderBasicShape(el.shapeType, w, h, el.style || {});
                elementsHtml += '<div style="' + style + '">' + shapeHtml + '</div>';
              }
            } else if (el.type === 'geometry') {
              if (el.svgData) {
                elementsHtml += '<div style="' + style + 'overflow:hidden;">' + el.svgData + '</div>';
              } else if (el.url) {
                elementsHtml += '<img src="' + esc(el.url) + '" style="' + style + 'object-fit:contain;" />';
              } else if (el.points && el.points.length > 0) {
                const geoHtml = renderGeometryPath(el.points, w, h, el.style || {});
                elementsHtml += '<div style="' + style + '">' + geoHtml + '</div>';
              }
            } else if (el.type === 'chart') {
              if (el.url) {
                elementsHtml += '<img src="' + esc(el.url) + '" style="' + style + 'object-fit:contain;" />';
              }
            } else if (el.type === 'audio' && el.url) {
              elementsHtml += '<audio src="' + esc(el.url) + '" controls style="' + style + '"></audio>';
            } else if (el.type === 'embed') {
              if (el.officeFile && el.src) {
                var fName = esc(el.fileName || el.src.split('/').pop() || 'File');
                var ext2 = String(fName.split('.').pop() || '').toLowerCase();
                if (ext2 === 'pdf') {
                  elementsHtml += '<iframe src="' + esc(el.src) + '" style="' + style + 'border:0;" loading="lazy"></iframe>';
                } else {
                  var iconMap = { doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', ppt: '📙', pptx: '📙' };
                  var labelMap = { doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', ppt: 'PowerPoint', pptx: 'PowerPoint' };
                  var icon2 = iconMap[ext2] || '📄';
                  var label2 = labelMap[ext2] || 'Office';
                  elementsHtml += '<div style="' + style + 'display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">';
                  elementsHtml += '<span style="font-size:36px;">' + icon2 + '</span>';
                  elementsHtml += '<a href="' + esc(el.src) + '" target="_blank" rel="noopener" style="font-size:12px; font-weight:700; color:#2563eb; text-decoration:underline; max-width:90%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + fName + '</a>';
                  elementsHtml += '<span style="font-size:10px; color:#6b7280;">' + label2 + ' — Nhấn để mở</span>';
                  elementsHtml += '</div>';
                }
              } else if (el.src) {
                var embedSrc = el.src;
                if (/^https?:\/\//i.test(embedSrc) && !/youtube\.com\/embed\//i.test(embedSrc) && !/player\.vimeo\.com\//i.test(embedSrc) && !/docs\.google\.com\//i.test(embedSrc)) {
                  embedSrc = '/api/embed-proxy?url=' + encodeURIComponent(embedSrc);
                }
                elementsHtml += '<iframe src="' + esc(embedSrc) + '" style="' + style + 'border:0;" allowfullscreen loading="lazy"></iframe>';
              }
            }
          });
          
          // Chỉ thêm wrapper nếu có elements thực
          if (elementsHtml.trim()) {
            html += '<div class="srs-canvas" data-stage-w="' + stageW + '" data-stage-h="' + stageH + '">';
            html += '<div class="srs-canvas-inner" style="width:' + stageW + 'px; height:' + stageH + 'px; position:relative; background:' + bg + ';">';
            html += elementsHtml;
            html += '</div></div>';
          }
        }
      }
    }
    
    // Render text nếu có (và chưa có nội dung từ questionDesign)
    if (q.text && !html) {
      html += '<div class="srs-text">' + q.text + '</div>';
    }
    
    // Render media URL nếu có (LUÔN render, không check !html - để hiển thị đầy đủ)
    if (q.url || q.image || q.media) {
      const url = q.url || q.image || q.media;
      const mediaHtml = renderMedia(url);
      if (mediaHtml) {
        html += mediaHtml;
      }
    }
    
    // Render các trường media bổ sung từ Question Content Editor (QCE)
    // questionImage - có thể là array hoặc string
    if (q.questionImage) {
      const images = Array.isArray(q.questionImage) ? q.questionImage : [q.questionImage];
      images.forEach(function(imgUrl) {
        if (imgUrl && typeof imgUrl === 'string') {
          html += '<div class="srs-qce-media"><img src="' + esc(imgUrl) + '" style="max-width:100%; max-height:300px; object-fit:contain;" /></div>';
        }
      });
    }
    
    // questionVideo - YouTube embed hoặc video URL
    if (q.questionVideo) {
      if (q.questionVideo.embedHtml) {
        let embedHtml = q.questionVideo.embedHtml;
        embedHtml = embedHtml.replace(/width=["'][^"']*["']/gi, 'width="100%"');
        embedHtml = embedHtml.replace(/height=["'][^"']*["']/gi, 'height="315"');
        html += '<div class="srs-qce-media srs-qce-video">' + embedHtml + '</div>';
      } else if (typeof q.questionVideo === 'string') {
        // Check if YouTube URL
        const ytMatch = q.questionVideo.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
        if (ytMatch) {
          html += '<div class="srs-qce-media srs-qce-video"><iframe src="https://www.youtube.com/embed/' + ytMatch[1] + '" style="width:100%; height:315px; border:none;" allowfullscreen></iframe></div>';
        } else {
          html += '<div class="srs-qce-media"><video src="' + esc(q.questionVideo) + '" controls style="max-width:100%;"></video></div>';
        }
      }
    }
    
    // questionGeometry - dataUrl (PNG base64)
    if (q.questionGeometry) {
      const geoStr = String(q.questionGeometry);
      if (geoStr.startsWith('data:image/')) {
        html += '<div class="srs-qce-media srs-qce-geometry"><img src="' + geoStr + '" style="max-width:100%; max-height:250px; object-fit:contain;" /></div>';
      }
    }
    
    // questionLatex - công thức toán
    if (q.questionLatex) {
      const latex = esc(q.questionLatex);
      html += '<div class="srs-qce-math math-element" data-latex="' + latex + '" style="font-size:24px; text-align:center; padding:10px;">\\(' + latex + '\\)</div>';
    }
    
    return html;
  }

  function renderMedia(url) {
    if (!url) return '';
    const lower = url.toLowerCase();
    
    // YouTube
    const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      return '<div class="srs-media"><iframe src="https://www.youtube.com/embed/' + ytMatch[1] + '" allowfullscreen></iframe></div>';
    }
    
    // Video
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(lower)) {
      return '<div class="srs-media"><video src="' + esc(url) + '" controls></video></div>';
    }
    
    // Image
    if (/\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(lower)) {
      return '<div class="srs-media"><img src="' + esc(url) + '" /></div>';
    }
    
    return '';
  }

  // ==================== EFFECTIVE TYPE FROM QUESTION DESIGN ====================

  function getEffectiveType(q) {
    var type = String(q.type || 'choice').toLowerCase();
    if (type === 'info' || type === 'masterinfor') {
      var dEls = q.questionDesign && q.questionDesign.elements;
      if (Array.isArray(dEls)) {
        for (var i = 0; i < dEls.length; i++) {
          var el = dEls[i];
          if (el && el.style && el.style._qRole === 'prompt' && el.style._qType) {
            return String(el.style._qType);
          }
        }
      }
    }
    return type;
  }

  // ==================== RENDER OPTIONS BY TYPE ====================

  function renderOptions(q, slideNumber, mode) {
    const type = getEffectiveType(q);
    
    switch (type) {
      case 'choice':
      case 'tracnghiem':
        return renderChoiceOptions(q, slideNumber, mode, false);
      
      case 'multiple':
        return renderChoiceOptions(q, slideNumber, mode, true);
      
      case 'boolean':
      case 'truefalse':
        return renderBooleanOptions(q, slideNumber, mode);
      
      case 'fill':
      case 'nhaplieu':
        return renderFillOptions(q, slideNumber, mode);
      
      case 'fillblank':
        return renderFillBlankOptions(q, slideNumber, mode);
      
      case 'fillkeotha':
      case 'hoanvi':
        return renderFillDragOptions(q, slideNumber, mode);
      
      case 'sort':
      case 'sapxepcau':
        return renderSortOptions(q, slideNumber, mode);
      
      case 'ghepnoi':
      case 'noighep':
        return renderMatchOptions(q, slideNumber, mode);
      
      case 'ghephinh':
        return renderMatchImageOptions(q, slideNumber, mode);
      
      case 'essay':
      case 'tuluan':
        return renderEssayOptions(q, slideNumber, mode);
      
      case 'upload':
      case 'guifile':
        return renderUploadOptions(q, slideNumber, mode);
      
      case 'quantam':
      case 'wordcloud':
        return renderWordcloudOptions(q, slideNumber, mode);
      
      case 'binhchonsao':
      case 'starvote':
        return renderStarOptions(q, slideNumber, mode);
      
      default:
        return '';
    }
  }

  function renderChoiceOptions(q, slideNumber, mode, isMultiple) {
    const options = normalizeOptions(q.options);
    const inputType = isMultiple ? 'checkbox' : 'radio';
    
    // Lấy media bổ sung từ question data
    const optionLatex = q.optionLatex || {};
    const optionImages = q.optionImages || {};
    const optionHtml = q.optionHtml || {};
    
    // Xác định đáp án đúng từ q.answer
    let correctIndices = [];
    if (isMultiple) {
      if (Array.isArray(q.answer)) {
        correctIndices = q.answer.map(function(a) { return parseInt(a); }).filter(function(n) { return !isNaN(n); });
      }
    } else {
      var ans = q.answer;
      if (typeof ans === 'number') correctIndices = [ans];
      else if (!isNaN(parseInt(ans))) correctIndices = [parseInt(ans)];
    }
    
    // Teacher view: dùng grid 2 cột khi có 2-6 options
    const useGrid = (mode === 'teacher' && options.length >= 2 && options.length <= 6);
    const gridClass = useGrid ? ' srs-grid-2col' : '';
    
    let html = '<div class="srs-options' + gridClass + '">';
    options.forEach(function(opt, i) {
      const letter = getOptionLetter(i);
      const isCorrect = correctIndices.includes(i);
      
      // Ưu tiên optionHtml (đã format), rồi esc text
      let optHtml = optionHtml[i] || esc(opt);
      
      // Thêm ảnh option nếu có
      if (optionImages[i]) {
        optHtml += ' <img class="srs-option-image" src="' + esc(optionImages[i]) + '" />';
      } else if (/\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(opt)) {
        optHtml = '<img class="srs-option-image" src="' + esc(opt) + '" />';
      }
      
      // Thêm công thức toán (KaTeX) nếu có
      if (optionLatex[i]) {
        optHtml += ' <span class="srs-option-latex" data-latex="' + esc(optionLatex[i]) + '"></span>';
      }
      
      html += '<label class="srs-option" data-slide="' + slideNumber + '" data-idx="' + i + '">';
      html += '<input type="' + inputType + '" name="q' + slideNumber + '" value="' + i + '" style="display:none;">';
      html += '<span class="srs-option-letter">' + letter + '</span>';
      html += '<span class="srs-option-text">' + optHtml + '</span>';
      html += '</label>';
    });
    html += '</div>';
    
    return html;
  }

  function renderBooleanOptions(q, slideNumber, mode) {
    return '<div class="srs-options srs-options-boolean">' +
      '<div class="srs-boolean-options">' +
      '<button class="srs-boolean-btn true-btn" data-slide="' + slideNumber + '" data-value="true">✓ Đúng</button>' +
      '<button class="srs-boolean-btn false-btn" data-slide="' + slideNumber + '" data-value="false">✗ Sai</button>' +
      '</div>' +
      '</div>';
  }

  function renderFillOptions(q, slideNumber, mode) {
    const answers = q.answers || q.correctAnswers || [];
    const count = answers.length || 1;
    
    let html = '<div class="srs-fill-inputs">';
    for (let i = 0; i < count; i++) {
      html += '<div class="srs-fill-row">';
      html += '<span>(' + (i + 1) + ')</span>';
      if (mode === 'teacher' && answers[i]) {
        // Teacher: hiển thị đáp án đúng
        html += '<span class="srs-fill-answer">' + esc(answers[i]) + '</span>';
      } else {
        html += '<input type="text" class="srs-fill-input" data-slide="' + slideNumber + '" data-idx="' + i + '" placeholder="Nhập đáp án..." autocomplete="off">';
      }
      html += '</div>';
    }
    html += '</div>';
    
    return html;
  }

  function renderFillDragOptions(q, slideNumber, mode) {
    const answers = q.answers || q.correctAnswers || [];
    const shuffled = (mode === 'teacher') ? [...answers] : [...answers].sort(() => Math.random() - 0.5);
    
    let html = '<div class="srs-word-bank">';
    shuffled.forEach(function(word, i) {
      html += '<span class="srs-word-chip" data-word="' + esc(word) + '" draggable="true">' + esc(word) + '</span>';
    });
    html += '</div>';
    
    return html;
  }

  // ═══════════════════ FILL BLANK (Điền khuyết) ═══════════════════

  function sanitizeFillBlankPromptHtml(html) {
    var raw = String(html || '');
    if (!raw) return '';
    var plain = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    var legacy = plain.includes('nhập câu hỏi ở đây') && plain.includes('tạo khuyết') && plain.includes('trên thanh công cụ');
    if (legacy) return 'Nhập câu hỏi ở đây.';
    return raw;
  }

  function renderFillBlankOptions(q, slideNumber, mode) {
    // Trích blanks và text từ questionDesign
    var blanks = [];
    var promptHtml = '';
    var fbMode = 'select';
    var distractors = [];
    var dEls = q.questionDesign && q.questionDesign.elements;
    if (Array.isArray(dEls)) {
      for (var i = 0; i < dEls.length; i++) {
        var el = dEls[i];
        if (el && el.style && el.style._qRole === 'prompt' && el.style._qType === 'fillblank') {
          promptHtml = sanitizeFillBlankPromptHtml(el.html);
          var qData = el.style._qData || {};
          fbMode = qData.mode || 'select';
          distractors = Array.isArray(qData.distractors) ? qData.distractors : [];
          break;
        }
      }
    }

    // Parse blanks từ HTML
    var tmpDiv = document.createElement('div');
    tmpDiv.innerHTML = promptHtml;
    var blankSpans = tmpDiv.querySelectorAll('span.fb-blank[data-fb-answer]');
    blankSpans.forEach(function(s, idx) {
      blanks.push({ idx: idx, answer: s.getAttribute('data-fb-answer') || '' });
    });

    if (blanks.length === 0) return '';

    // Tạo display HTML: thay blank spans thành slots
    blankSpans.forEach(function(s, idx) {
      var slot = document.createElement('span');
      slot.className = 'srs-fb-slot';
      slot.setAttribute('data-fb-idx', String(idx));
      slot.setAttribute('data-fb-answer', blanks[idx].answer);
      slot.setAttribute('data-slide', String(slideNumber));
      if (fbMode === 'type') {
        // Mode nhập: tạo input inline
        var inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'srs-fb-input';
        inp.setAttribute('data-fb-idx', String(idx));
        inp.setAttribute('data-slide', String(slideNumber));
        inp.placeholder = '(' + (idx + 1) + ')';
        inp.autocomplete = 'off';
        slot.appendChild(inp);
      } else {
        // Mode chọn: tạo drop zone inline
        slot.innerHTML = '<span class="srs-fb-placeholder">(' + (idx + 1) + ')</span>';
      }
      s.parentNode.replaceChild(slot, s);
    });

    // Nội dung câu hỏi (hiển thị với slots)
    var sn = slideNumber;
    var html = '<div class="srs-fb-root" data-slide="' + sn + '" data-fb-mode="' + fbMode + '">';
    html += '<div class="srs-fb-text">' + tmpDiv.innerHTML + '</div>';

    if (fbMode === 'select') {
      // Word bank: trộn đáp án + từ nhiễu
      var words = blanks.map(function(b) { return b.answer; });
      distractors.forEach(function(d) { if (d) words.push(d); });
      // Trộn ngẫu nhiên (trừ mode teacher giữ nguyên)
      var shuffled = (mode === 'teacher') ? words.slice() : words.slice().sort(function() { return Math.random() - 0.5; });
      html += '<div class="srs-fb-bank" data-slide="' + sn + '">';
      shuffled.forEach(function(w) {
        html += '<span class="srs-fb-chip" data-fb-word="' + esc(w) + '" data-slide="' + sn + '">' + esc(w) + '</span>';
      });
      html += '</div>';
    }

    // Teacher: hiện đáp án
    if (mode === 'teacher' && blanks.length > 0) {
      html += '<div class="srs-fb-answers">';
      blanks.forEach(function(b) {
        html += '<span class="srs-fb-ans-badge">(' + (b.idx + 1) + ') ' + esc(b.answer) + '</span>';
      });
      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  function renderSortOptions(q, slideNumber, mode) {
    var isSapXepCau = q.type === 'sapxepcau';
    var options;
    if (isSapXepCau) {
      var ansStr = String(q.answer || '').trim();
      if (ansStr.indexOf('/') >= 0) {
        options = ansStr.split('/').map(function(w) { return w.trim(); }).filter(Boolean);
      } else {
        options = ansStr.split(/\s+/).filter(Boolean);
      }
    } else {
      options = normalizeOptions(q.options);
    }
    if (!options.length) return '';
    var items = shuffleArray([...options]);
    var sn = slideNumber;

    // Xác định layout
    var layout;
    if (isSapXepCau) {
      layout = 'word';
    } else {
      // Đọc layout từ q.layout hoặc từ _qLayout trong questionDesign
      var ql = String(q.layout || '').toLowerCase();
      if (!ql) {
        var dEls = q.questionDesign && q.questionDesign.elements;
        if (Array.isArray(dEls)) {
          for (var di = 0; di < dEls.length; di++) {
            if (dEls[di] && dEls[di].style && dEls[di].style._qLayout) {
              ql = String(dEls[di].style._qLayout).toLowerCase();
              break;
            }
          }
        }
      }
      if (ql.indexOf('vertical') >= 0) layout = 'vertical';
      else if (ql.indexOf('word') >= 0) layout = 'word';
      else layout = 'horizontal';
    }

    var rootStyle = 'width:100%;display:flex;gap:16px;';
    if (layout === 'vertical') {
      rootStyle += 'flex-direction:row;align-items:stretch;';
    } else {
      rootStyle += 'flex-direction:column;';
    }
    var html = '<div class="srs-sort-root srs-sort-' + layout + '" data-slide="' + sn + '" data-qtype="' + (q.type || 'sort') + '" style="' + rootStyle + '">';

    var itemsHtml = '';
    items.forEach(function(item) {
      var displayText = String(item).replace(/^\d+\.\s*/, '');
      itemsHtml += '<div class="srs-sort-item" data-value="' + esc(item) + '" data-slide="' + sn + '">';
      itemsHtml += '<span class="srs-sort-text">' + esc(displayText) + '</span>';
      itemsHtml += '<span class="srs-sort-arrow">&#9654;</span>';
      itemsHtml += '</div>';
    });

    var dropHtml = '<div class="srs-sort-drop" data-slide="' + sn + '">';
    dropHtml += '<span class="srs-sort-drop-hint">Bấm chọn đáp án để sắp xếp vào đây</span>';
    dropHtml += '</div>';
    var sourceStyle = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center;';
    if (layout === 'horizontal') {
      sourceStyle = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;';
    } else if (layout === 'vertical') {
      sourceStyle = 'display:flex;flex-direction:column;flex:0 0 48%;gap:10px;';
    }
    var sourceHtml = '<div class="srs-sort-source" data-slide="' + sn + '" style="' + sourceStyle + '">' + itemsHtml + '</div>';

    if (layout === 'vertical') {
      // Dọc: items TRÁI, drop PHẢI
      html += sourceHtml + dropHtml;
    } else {
      // Ngang 2 cột / Sắp xếp từ: drop TRÊN, items DƯỚI
      html += dropHtml + sourceHtml;
    }

    html += '</div>';
    return html;
  }

  function shuffleArray(arr) {
    for (var k = arr.length - 1; k > 0; k--) {
      var r = Math.floor(Math.random() * (k + 1));
      var tmp = arr[k]; arr[k] = arr[r]; arr[r] = tmp;
    }
    return arr;
  }

  function renderMatchOptions(q, slideNumber, mode) {
    const leftItems = normalizeOptions(q.leftItems || q.options);
    const rightItems = normalizeOptions(q.rightItems || q.answers);
    
    let html = '<div class="srs-match-container">';
    
    html += '<div class="srs-match-col">';
    leftItems.forEach(function(item, i) {
      const badge = (i + 1);
      html += '<div class="srs-match-item srs-match-left" data-idx="' + i + '">';
      html += '<strong>' + badge + '.</strong> ' + esc(item);
      html += '</div>';
    });
    html += '</div>';
    
    html += '<div class="srs-match-col">';
    const displayRight = (mode === 'teacher') ? [...rightItems] : [...rightItems].sort(() => Math.random() - 0.5);
    displayRight.forEach(function(item, i) {
      const letter = getOptionLetter(i);
      html += '<div class="srs-match-item srs-match-right" data-value="' + esc(item) + '">';
      html += '<strong>' + letter + '.</strong> ' + esc(item);
      html += '</div>';
    });
    html += '</div>';
    
    html += '</div>';
    
    return html;
  }

  function renderMatchImageOptions(q, slideNumber, mode) {
    // Ghép hình: hình ảnh bên trái, text bên phải
    const leftItems = q.leftItems || q.options || [];
    const rightItems = normalizeOptions(q.rightItems || q.answers);
    const leftArr = Array.isArray(leftItems) ? leftItems : normalizeOptions(leftItems);
    
    let html = '<div class="srs-match-img-container">';
    
    // Cột trái - hình ảnh
    html += '<div class="srs-match-img-col">';
    leftArr.forEach(function(item, i) {
      const badge = (i + 1);
      const isImage = typeof item === 'string' && /\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(item);
      const itemObj = typeof item === 'object' ? item : null;
      const imgUrl = itemObj ? (itemObj.image || itemObj.url) : (isImage ? item : '');
      const text = itemObj ? (itemObj.text || itemObj.label || '') : (isImage ? '' : String(item));
      
      html += '<div class="srs-match-img-item srs-match-left" data-idx="' + i + '">';
      html += '<span class="srs-match-img-badge">' + badge + '</span>';
      if (imgUrl) {
        html += '<img src="' + esc(imgUrl) + '" />';
      }
      if (text) {
        html += '<span class="srs-match-img-text">' + esc(text) + '</span>';
      }
      html += '</div>';
    });
    html += '</div>';
    
    // Cột phải - text
    html += '<div class="srs-match-img-col">';
    const displayRight = (mode === 'teacher') ? [...rightItems] : [...rightItems].sort(() => Math.random() - 0.5);
    displayRight.forEach(function(item, i) {
      const letter = getOptionLetter(i);
      html += '<div class="srs-match-img-item srs-match-right" data-value="' + esc(item) + '">';
      html += '<span class="srs-match-img-badge">' + letter + '</span>';
      html += '<span class="srs-match-img-text">' + esc(item) + '</span>';
      html += '</div>';
    });
    html += '</div>';
    
    html += '</div>';
    
    return html;
  }

  function renderEssayOptions(q, slideNumber, mode) {
    if (mode === 'teacher') {
      return '<div style="text-align:center; padding:20px; opacity:0.6;">' +
        '<div style="font-size:clamp(32px,5vw,56px); margin-bottom:12px;">✍️</div>' +
        '<div style="font-size:clamp(16px,2vw,24px); color:#64748b;">Học sinh sẽ viết câu trả lời tự luận</div>' +
        '</div>';
    }
    const maxLen = q.maxLength || 1000;
    return '<textarea class="srs-textarea" data-slide="' + slideNumber + '" maxlength="' + maxLen + '" placeholder="Nhập câu trả lời của bạn..."></textarea>';
  }

  function renderUploadOptions(q, slideNumber, mode) {
    if (mode === 'teacher') {
      return '<div style="text-align:center; padding:20px; opacity:0.6;">' +
        '<div style="font-size:clamp(32px,5vw,56px); margin-bottom:12px;">📤</div>' +
        '<div style="font-size:clamp(16px,2vw,24px); color:#64748b;">Học sinh sẽ nộp file bài làm</div>' +
        '</div>';
    }
    return '<div class="srs-upload-zone" data-slide="' + slideNumber + '">' +
      '<div class="srs-upload-icon">📤</div>' +
      '<p>Nhấn để chọn file hoặc kéo thả file vào đây</p>' +
      '<input type="file" style="display:none;" />' +
      '</div>';
  }

  function renderWordcloudOptions(q, slideNumber, mode) {
    if (mode === 'teacher') {
      return '<div style="text-align:center; padding:20px; opacity:0.6;">' +
        '<div style="font-size:clamp(32px,5vw,56px); margin-bottom:12px;">☁️</div>' +
        '<div style="font-size:clamp(16px,2vw,24px); color:#64748b;">Học sinh sẽ nhập từ khóa quan tâm</div>' +
        '</div>';
    }
    const maxLen = q.maxLength || 50;
    return '<input type="text" class="srs-wordcloud-input" data-slide="' + slideNumber + '" maxlength="' + maxLen + '" placeholder="Nhập từ khóa..." autocomplete="off">';
  }

  function renderStarOptions(q, slideNumber, mode) {
    if (mode === 'teacher') {
      const maxStars = q.maxStars || 5;
      return '<div style="text-align:center; padding:20px;">' +
        '<div class="srs-stars" data-slide="' + slideNumber + '" style="pointer-events:none;">' +
        Array.from({length: maxStars}, function(_, i) { return '<span class="srs-star active">★</span>'; }).join('') +
        '</div>' +
        '<div style="font-size:clamp(14px,1.8vw,20px); color:#64748b; margin-top:12px;">Học sinh sẽ đánh giá bằng sao</div>' +
        '</div>';
    }
    const maxStars = q.maxStars || 5;
    let html = '<div class="srs-stars" data-slide="' + slideNumber + '">';
    for (let i = 1; i <= maxStars; i++) {
      html += '<span class="srs-star" data-value="' + i + '">★</span>';
    }
    html += '</div>';
    return html;
  }

  // ==================== MAIN RENDER FUNCTION ====================

  const SlideRenderSimple = {
    version: '1.0.0',

    /**
     * Render slide vào container
     * @param {HTMLElement} container - Element chứa slide
     * @param {Object} slide - Dữ liệu slide
     * @param {Object} opts - { slideNumber, mode: 'teacher'|'student' }
     */
    render(container, slide, opts) {
      if (!container || !slide) return;
      
      opts = opts || {};
      const q = slide;
      const type = getEffectiveType(q);
      const num = opts.slideNumber || 1;
      const mode = opts.mode || 'student';
      const title = q.title || getDefaultTitle(type);
      const typeLower = String(type || '').toLowerCase();
      const isFillLayout = (typeLower === 'fill' || typeLower === 'nhaplieu' || typeLower === 'fillkeotha' || typeLower === 'hoanvi');
      const isSortLayout = (typeLower === 'sort' || typeLower === 'sapxepcau');
      
      // Build HTML
      let html = '<div class="srs-slide' + (mode === 'teacher' ? ' teacher-view' : '') + '">';
      
      // Title
      html += '<div class="srs-title">' + esc(title) + '</div>';
      
      // Content
      const contentHtml = renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim().length > 0;
      
      // Body - thêm class no-content nếu không có content
      var bodyStyle = '';
      if (isSortLayout) bodyStyle = ' style="flex-direction:column;overflow:auto;"';
      html += '<div class="srs-body' + (hasContent ? '' : ' no-content') + (isFillLayout ? ' layout-fill' : '') + (isSortLayout ? ' layout-sort' : '') + '"' + bodyStyle + '>';
      
      // Content (left side)
      if (hasContent) {
        html += '<div class="srs-content">' + contentHtml + '</div>';
      }
      
      // Options (right side)
      const optionsHtml = renderOptions(q, num, mode);
      if (optionsHtml) {
        html += optionsHtml;
      }
      
      html += '</div>'; // End body
      
      // Footer — compact cho sort/sapxepcau teacher view
      const isSortType = isSortLayout;
      html += '<div class="srs-footer' + (isSortType ? ' srs-sort-footer' : '') + '">';
      html += '<span class="srs-feedback" id="fb' + num + '"></span>';
      
      const noRevealTypes = ['quantam', 'wordcloud', 'binhchonsao', 'starvote', 'essay', 'upload', 'info', 'masterinfor'];
      if (mode === 'student') {
        if (!noRevealTypes.includes(String(q.type).toLowerCase()) || typeLower !== String(q.type || '').toLowerCase()) {
          html += '<button class="srs-submit" onclick="StudentApp.submitAnswer && StudentApp.submitAnswer(' + num + ')">Gửi</button>';
        }
      } else {
        if (!noRevealTypes.includes(String(q.type).toLowerCase()) || typeLower !== String(q.type || '').toLowerCase()) {
          const checkTypes = ['choice', 'tracnghiem', 'multiple', 'boolean', 'truefalse'];
          const btnText = checkTypes.includes(typeLower) ? 'Kiểm tra' : 'Xem đáp án';
          html += '<button class="srs-submit" data-slide="' + num + '">' + btnText + '</button>';
        }
      }
      
      html += '</div>'; // End footer
      
      html += '</div>'; // End slide
      
      container.innerHTML = html;
      
      // Scale canvas when visible - dùng IntersectionObserver
      const self = this;
      this.observeVisibility(container);
      
      // Bind events
      this.bindEvents(container, q, num, mode);
    },

    /**
     * Observe visibility và scale khi container hiển thị
     */
    observeVisibility(container) {
      if (!container) return;
      
      const self = this;
      
      // Thử scale ngay nếu visible
      if (container.offsetWidth > 0) {
        self.scaleCanvas(container);
        return;
      }
      
      // Dùng IntersectionObserver để scale khi visible
      if (window.IntersectionObserver) {
        const observer = new IntersectionObserver(function(entries) {
          entries.forEach(function(entry) {
            if (entry.isIntersecting && entry.target.offsetWidth > 0) {
              self.scaleCanvas(entry.target);
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.1 });
        
        observer.observe(container);
      } else {
        // Fallback: poll cho đến khi visible
        let attempts = 0;
        const poll = setInterval(function() {
          attempts++;
          if (container.offsetWidth > 0) {
            self.scaleCanvas(container);
            clearInterval(poll);
          } else if (attempts > 50) {
            clearInterval(poll);
          }
        }, 100);
      }
    },

    /**
     * Scale canvas to fit container (cả width và height)
     */
    scaleCanvas(container) {
      if (!container) return;
      
      // Skip nếu container chưa visible
      if (container.offsetWidth === 0) return;
      
      console.log('[SlideRenderSimple] scaleCanvas called, width:', container.offsetWidth);
      
      // Scale .srs-canvas (fallback render)
      container.querySelectorAll('.srs-canvas').forEach(function(canvas) {
        const inner = canvas.querySelector('.srs-canvas-inner');
        if (!inner) return;
        
        const stageW = parseInt(canvas.dataset.stageW) || 960;
        const stageH = parseInt(canvas.dataset.stageH) || 280;
        
        const containerW = canvas.offsetWidth || 400;
        const containerH = canvas.offsetHeight || 300;
        
        const scaleW = containerW / stageW;
        const scaleH = containerH / stageH;
        const scale = Math.min(scaleW, scaleH, 1);
        
        console.log('[SlideRenderSimple] .srs-canvas scale:', scale);
        inner.style.transform = 'scale(' + scale + ')';
      });
      
      // Scale .question-canvas-container (từ QuestionCanvas.renderHtml)
      const qcWraps = container.querySelectorAll('.srs-canvas-wrap');
      console.log('[SlideRenderSimple] Found .srs-canvas-wrap:', qcWraps.length);
      
      qcWraps.forEach(function(wrap) {
        const qc = wrap.querySelector('.question-canvas-container');
        const inner = wrap.querySelector('.question-canvas-inner');
        
        console.log('[SlideRenderSimple] wrap size:', wrap.offsetWidth, 'x', wrap.offsetHeight);
        console.log('[SlideRenderSimple] qc:', qc, 'inner:', inner);
        
        if (!inner) return;
        
        const stageW = parseInt(qc?.dataset?.stageW) || 960;
        const stageH = parseInt(qc?.dataset?.stageH) || 280;
        
        const containerW = wrap.offsetWidth || 400;
        const containerH = wrap.offsetHeight || 300;
        
        // Scale để fit container - ưu tiên width
        const scale = Math.min(containerW / stageW, containerH / stageH, 1);
        
        console.log('[SlideRenderSimple] QuestionCanvas scale:', scale, 
          'stage:', stageW + 'x' + stageH, 'container:', containerW + 'x' + containerH);
        
        wrap.style.overflow = 'hidden';
        if (qc) {
          qc.style.position = 'relative';
          qc.style.width = '100%';
          qc.style.overflow = 'hidden';
        }
        inner.style.position = 'absolute';
        inner.style.left = '0';
        inner.style.top = '0';
        inner.style.transform = 'scale(' + scale + ')';
        inner.style.transformOrigin = 'top left';
        
        // Set wrapper height để không bị collapse
        const scaledH = stageH * scale;
        wrap.style.height = scaledH + 'px';
        wrap.style.minHeight = scaledH + 'px';
        if (qc) {
          qc.style.height = scaledH + 'px';
        }
      });
      
      // Trigger MathJax/KaTeX render nếu có
      if (window.MathJax && window.MathJax.typeset) {
        try { window.MathJax.typeset(); } catch (e) {}
      }
      if (window.renderMathInElement) {
        container.querySelectorAll('.math-element').forEach(function(el) {
          try { window.renderMathInElement(el); } catch (e) {}
        });
      }
      // MathFormulaModule (KaTeX) - render tất cả elements có [data-latex]
      if (window.MathFormulaModule && typeof window.MathFormulaModule.renderAll === 'function') {
        try { window.MathFormulaModule.renderAll(container); } catch (e) {}
      }
    },

    /**
     * Bind event handlers
     */
    bindEvents(container, q, slideNumber, mode) {
      var _effectiveType = getEffectiveType(q);
      // Option click - dùng event param để bỏ qua synthetic click từ label→input bubble
      container.querySelectorAll('.srs-option').forEach(function(opt) {
        opt.addEventListener('click', function(e) {
          if (e.target.closest('input')) return;
          const input = opt.querySelector('input');
          if (input.type === 'radio') {
            container.querySelectorAll('.srs-option').forEach(o => o.classList.remove('selected'));
            opt.classList.add('selected');
            input.checked = true;
          } else {
            opt.classList.toggle('selected');
            input.checked = opt.classList.contains('selected');
          }
        });
      });
      
      // Boolean buttons
      container.querySelectorAll('.srs-boolean-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
          container.querySelectorAll('.srs-boolean-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });
      
      // Star rating
      container.querySelectorAll('.srs-star').forEach(function(star) {
        star.addEventListener('click', function() {
          const val = parseInt(star.dataset.value);
          container.querySelectorAll('.srs-star').forEach(function(s, i) {
            s.classList.toggle('active', i < val);
          });
        });
      });
      
      // Upload zone
      container.querySelectorAll('.srs-upload-zone').forEach(function(zone) {
        zone.addEventListener('click', function() {
          zone.querySelector('input[type="file"]').click();
        });
      });

      // Sort drag-drop interaction
      this._bindSortDragDrop(container, mode);
      // Fill-blank interaction
      this._bindFillBlankInteraction(container, mode);
      // Teacher view answer button
      if (mode === 'teacher') {
        container.querySelectorAll('.srs-submit').forEach(function(btn) {
          btn.addEventListener('click', function() {
            const qType = _effectiveType;
            const feedback = container.querySelector('#fb' + slideNumber);

            if (qType === 'choice' || qType === 'tracnghiem') {
              const selected = container.querySelector('.srs-option.selected');
              if (!selected) {
                if (feedback) {
                  feedback.textContent = 'Vui lòng chọn một đáp án';
                  feedback.className = 'srs-feedback wrong';
                }
                return;
              }
              const selectedIdx = parseInt(selected.dataset.idx, 10);
              const correctIdx = parseInt(q.answer, 10);
              const isCorrect = selectedIdx === correctIdx;
              container.querySelectorAll('.srs-option').forEach(function(opt) {
                const idx = parseInt(opt.dataset.idx, 10);
                if (idx === correctIdx) opt.classList.add('correct');
                else if (idx === selectedIdx && !isCorrect) opt.classList.add('wrong');
              });
              if (feedback) {
                feedback.textContent = isCorrect ? '✓ Chính xác!' : '✗ Sai rồi!';
                feedback.className = 'srs-feedback ' + (isCorrect ? 'correct' : 'wrong');
              }
              btn.disabled = true;
              btn.textContent = 'Đã kiểm tra';
              return;
            }

            if (qType === 'multiple') {
              const selectedOpts = Array.from(container.querySelectorAll('.srs-option.selected'));
              if (selectedOpts.length === 0) {
                if (feedback) {
                  feedback.textContent = 'Vui lòng chọn ít nhất một đáp án';
                  feedback.className = 'srs-feedback wrong';
                }
                return;
              }
              const selectedSet = new Set(selectedOpts.map(function(opt) { return parseInt(opt.dataset.idx, 10); }));
              const answerArr = Array.isArray(q.answer) ? q.answer : [q.answer];
              const correctSet = new Set(answerArr.map(function(a) { return parseInt(a, 10); }).filter(function(n) { return !isNaN(n); }));
              const isCorrect = selectedSet.size === correctSet.size && Array.from(selectedSet).every(function(idx) { return correctSet.has(idx); });
              container.querySelectorAll('.srs-option').forEach(function(opt) {
                const idx = parseInt(opt.dataset.idx, 10);
                if (correctSet.has(idx)) opt.classList.add('correct');
                else if (selectedSet.has(idx)) opt.classList.add('wrong');
              });
              if (feedback) {
                feedback.textContent = isCorrect ? '✓ Chính xác!' : '✗ Sai rồi!';
                feedback.className = 'srs-feedback ' + (isCorrect ? 'correct' : 'wrong');
              }
              btn.disabled = true;
              btn.textContent = 'Đã kiểm tra';
              return;
            }

            if (qType === 'boolean' || qType === 'truefalse') {
              const selectedBool = container.querySelector('.srs-boolean-btn.selected');
              if (!selectedBool) {
                if (feedback) {
                  feedback.textContent = 'Vui lòng chọn Đúng hoặc Sai';
                  feedback.className = 'srs-feedback wrong';
                }
                return;
              }
              const selectedValue = selectedBool.dataset.value === 'true';
              const ansRaw = q.correctAnswer !== undefined ? q.correctAnswer : q.answer;
              const correctValue = String(ansRaw).toLowerCase();
              const correctBool = (ansRaw === true || ansRaw === 1 || correctValue === '1' || correctValue === 'true' || correctValue === 'đúng' || correctValue === 'dung');
              const isCorrect = selectedValue === correctBool;
              container.querySelectorAll('.srs-boolean-btn').forEach(function(b) {
                const v = b.dataset.value === 'true';
                if (v === correctBool) b.classList.add('correct');
                else if (b.classList.contains('selected') && !isCorrect) b.classList.add('wrong');
              });
              if (feedback) {
                feedback.textContent = isCorrect ? '✓ Chính xác!' : '✗ Sai rồi!';
                feedback.className = 'srs-feedback ' + (isCorrect ? 'correct' : 'wrong');
              }
              btn.disabled = true;
              btn.textContent = 'Đã kiểm tra';
              return;
            }

            if (qType === 'fillblank') {
              var fbRoot = container.querySelector('.srs-fb-root');
              if (!fbRoot) return;
              var fbMode = fbRoot.getAttribute('data-fb-mode') || 'select';
              var slots = fbRoot.querySelectorAll('.srs-fb-slot');
              var normFB = function(s) { return String(s || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' '); };
              var allCorrect = true;
              var answered = 0;
              slots.forEach(function(slot) {
                var idx = parseInt(slot.getAttribute('data-fb-idx'), 10);
                var correctRaw = (slot.getAttribute('data-fb-answer') || '').trim();
                var acceptables = correctRaw.split('|').map(function(a) { return normFB(a); });
                var userVal = '';
                if (fbMode === 'type') {
                  var inp = slot.querySelector('.srs-fb-input');
                  userVal = inp ? normFB(inp.value) : '';
                } else {
                  userVal = normFB(slot.getAttribute('data-filled-word') || '');
                }
                if (userVal) answered++;
                var ok = acceptables.includes(userVal);
                if (!ok) allCorrect = false;
                slot.classList.remove('correct', 'wrong');
                slot.classList.add(ok ? 'correct' : 'wrong');
                if (fbMode === 'type') {
                  var inp2 = slot.querySelector('.srs-fb-input');
                  if (inp2) { inp2.classList.remove('correct', 'wrong'); inp2.classList.add(ok ? 'correct' : 'wrong'); }
                }
              });
              if (answered === 0) {
                if (feedback) { feedback.textContent = 'Vui lòng điền đáp án'; feedback.className = 'srs-feedback wrong'; }
                return;
              }
              if (feedback) {
                feedback.textContent = allCorrect ? '✓ Chính xác!' : '✗ Sai rồi!';
                feedback.className = 'srs-feedback ' + (allCorrect ? 'correct' : 'wrong');
              }
              btn.disabled = true; btn.textContent = 'Đã kiểm tra';
              return;
            }

            if (typeof window.revealPreviewAnswer === 'function') {
              window.revealPreviewAnswer(slideNumber);
            }
          });
        });
      }
    },

    /**
     * Bind sort: click item → bay vào drop zone / bay về kho
     */
    _bindSortDragDrop(container, mode) {
      var roots = container.querySelectorAll('.srs-sort-root');
      roots.forEach(function(root) {
        var source = root.querySelector('.srs-sort-source');
        var drop = root.querySelector('.srs-sort-drop');
        if (!source || !drop) return;

        function updateHint() {
          var hint = drop.querySelector('.srs-sort-drop-hint');
          if (hint) hint.style.display = drop.querySelectorAll('.srs-sort-item').length ? 'none' : '';
        }

        function updateOrderBadges() {
          drop.querySelectorAll('.srs-sort-item').forEach(function(el, i) {
            var badge = el.querySelector('.srs-sort-order');
            if (!badge) {
              badge = document.createElement('span');
              badge.className = 'srs-sort-order';
              el.insertBefore(badge, el.firstChild);
            }
            badge.textContent = i + 1;
          });
        }

        function flyItem(item, fromRect, toEl, callback) {
          var toRect = toEl.getBoundingClientRect();
          var clone = item.cloneNode(true);
          clone.classList.add('srs-sort-flying');
          clone.style.left = fromRect.left + 'px';
          clone.style.top = fromRect.top + 'px';
          clone.style.width = fromRect.width + 'px';
          document.body.appendChild(clone);
          item.style.visibility = 'hidden';
          clone.offsetHeight;
          clone.style.left = (toRect.left + toRect.width / 2 - fromRect.width / 2) + 'px';
          clone.style.top = (toRect.top + 10) + 'px';
          setTimeout(function() {
            clone.remove();
            item.style.visibility = '';
            callback();
          }, 370);
        }

        // Click item ở kho → bay vào drop zone
        source.addEventListener('click', function(e) {
          var item = e.target.closest('.srs-sort-item');
          if (!item || item.classList.contains('srs-sort-flying')) return;
          var rect = item.getBoundingClientRect();
          flyItem(item, rect, drop, function() {
            drop.appendChild(item);
            updateHint();
            updateOrderBadges();
          });
        });

        // Click item ở drop zone → bay về kho
        drop.addEventListener('click', function(e) {
          var item = e.target.closest('.srs-sort-item');
          if (!item || item.classList.contains('srs-sort-flying')) return;
          if (item._dragging) return;
          var rect = item.getBoundingClientRect();
          var badge = item.querySelector('.srs-sort-order');
          if (badge) badge.remove();
          flyItem(item, rect, source, function() {
            source.appendChild(item);
            updateHint();
            updateOrderBadges();
          });
        });

        // Drag-to-reorder trong drop zone
        var dragItem = null;
        var dragBar = document.createElement('div');
        dragBar.className = 'srs-sort-drop-bar';

        drop.addEventListener('mousedown', function(e) {
          var item = e.target.closest('.srs-sort-item');
          if (!item || !drop.contains(item)) return;
          e.preventDefault();
          dragItem = item;
          item._dragging = false;
          var startY = e.clientY;
          var startX = e.clientX;

          function onMove(ev) {
            var dx = ev.clientX - startX, dy = ev.clientY - startY;
            if (!dragItem._dragging && Math.abs(dy) + Math.abs(dx) < 8) return;
            dragItem._dragging = true;
            dragItem.classList.add('srs-sort-dragging');
            // Tìm vị trí chèn
            var items = Array.from(drop.querySelectorAll('.srs-sort-item:not(.srs-sort-dragging)'));
            var insertBefore = null;
            for (var k = 0; k < items.length; k++) {
              var r = items[k].getBoundingClientRect();
              if (ev.clientY < r.top + r.height / 2) { insertBefore = items[k]; break; }
            }
            if (dragBar.parentNode) dragBar.remove();
            if (insertBefore) {
              drop.insertBefore(dragBar, insertBefore);
            } else {
              drop.appendChild(dragBar);
            }
          }

          function onUp(ev) {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (dragBar.parentNode) {
              drop.insertBefore(dragItem, dragBar);
              dragBar.remove();
            }
            dragItem.classList.remove('srs-sort-dragging');
            updateOrderBadges();
            setTimeout(function() { dragItem._dragging = false; dragItem = null; }, 50);
          }

          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });

        // Touch support cho drag reorder
        drop.addEventListener('touchstart', function(e) {
          var item = e.target.closest('.srs-sort-item');
          if (!item || !drop.contains(item)) return;
          dragItem = item;
          item._dragging = false;
          var touch = e.touches[0];
          var startY = touch.clientY;
          var startX = touch.clientX;

          function onTouchMove(ev) {
            var t = ev.touches[0];
            var dx = t.clientX - startX, dy = t.clientY - startY;
            if (!dragItem._dragging && Math.abs(dy) + Math.abs(dx) < 8) return;
            ev.preventDefault();
            dragItem._dragging = true;
            dragItem.classList.add('srs-sort-dragging');
            var items = Array.from(drop.querySelectorAll('.srs-sort-item:not(.srs-sort-dragging)'));
            var insertBefore = null;
            for (var k = 0; k < items.length; k++) {
              var r = items[k].getBoundingClientRect();
              if (t.clientY < r.top + r.height / 2) { insertBefore = items[k]; break; }
            }
            if (dragBar.parentNode) dragBar.remove();
            if (insertBefore) {
              drop.insertBefore(dragBar, insertBefore);
            } else {
              drop.appendChild(dragBar);
            }
          }

          function onTouchEnd() {
            drop.removeEventListener('touchmove', onTouchMove);
            drop.removeEventListener('touchend', onTouchEnd);
            if (dragBar.parentNode) {
              drop.insertBefore(dragItem, dragBar);
              dragBar.remove();
            }
            dragItem.classList.remove('srs-sort-dragging');
            updateOrderBadges();
            setTimeout(function() { dragItem._dragging = false; dragItem = null; }, 50);
          }

          drop.addEventListener('touchmove', onTouchMove, { passive: false });
          drop.addEventListener('touchend', onTouchEnd);
        }, { passive: true });
      });
    },

    /**
     * Bind fill-blank: click chip → bay vào slot; click slot → trả chip về bank
     */
    _bindFillBlankInteraction(container, mode) {
      var roots = container.querySelectorAll('.srs-fb-root');
      roots.forEach(function(root) {
        var fbMode = root.getAttribute('data-fb-mode') || 'select';
        if (fbMode !== 'select') return; // type mode chỉ dùng input, không cần bind

        var bank = root.querySelector('.srs-fb-bank');
        if (!bank) return;

        function getNextEmptySlot() {
          var slots = root.querySelectorAll('.srs-fb-slot');
          for (var i = 0; i < slots.length; i++) {
            if (!slots[i].classList.contains('filled')) return slots[i];
          }
          return null;
        }

        function flyChip(chip, fromRect, toEl, cb) {
          var toRect = toEl.getBoundingClientRect();
          var clone = chip.cloneNode(true);
          clone.classList.add('srs-fb-flying');
          clone.style.left = fromRect.left + 'px';
          clone.style.top = fromRect.top + 'px';
          document.body.appendChild(clone);
          chip.style.visibility = 'hidden';
          clone.offsetHeight; // force reflow
          clone.style.left = (toRect.left + toRect.width / 2 - fromRect.width / 2) + 'px';
          clone.style.top = (toRect.top + toRect.height / 2 - fromRect.height / 2) + 'px';
          setTimeout(function() {
            clone.remove();
            chip.style.visibility = '';
            cb();
          }, 370);
        }

        // Click chip trong bank → bay vào slot trống tiếp theo
        bank.addEventListener('click', function(e) {
          var chip = e.target.closest('.srs-fb-chip');
          if (!chip || chip.classList.contains('used')) return;
          var slot = getNextEmptySlot();
          if (!slot) return;
          var rect = chip.getBoundingClientRect();
          flyChip(chip, rect, slot, function() {
            chip.classList.add('used');
            var word = chip.getAttribute('data-fb-word') || '';
            slot.setAttribute('data-filled-word', word);
            slot.classList.add('filled');
            slot.innerHTML = '<span style="font-weight:800;color:#1e293b">' + word + '</span>';
            slot._chipRef = chip;
          });
        });

        // Click slot đã filled → trả chip về bank
        root.addEventListener('click', function(e) {
          var slot = e.target.closest('.srs-fb-slot.filled');
          if (!slot) return;
          var chip = slot._chipRef;
          if (!chip) return;
          var rect = slot.getBoundingClientRect();
          flyChip(slot, rect, bank, function() {
            chip.classList.remove('used');
            slot.classList.remove('filled', 'correct', 'wrong');
            slot.removeAttribute('data-filled-word');
            var idx = slot.getAttribute('data-fb-idx') || '0';
            slot.innerHTML = '<span class="srs-fb-placeholder">(' + (parseInt(idx, 10) + 1) + ')</span>';
            slot._chipRef = null;
          });
        });
      });
    },

    /**
     * Scale all visible canvases - gọi từ bên ngoài khi cần
     */
    scaleAllVisible() {
      const self = this;
      document.querySelectorAll('.srs-slide').forEach(function(slide) {
        if (slide.offsetWidth > 0 && slide.closest('.active, [style*="display: block"], [style*="display:block"]')) {
          self.scaleCanvas(slide);
        }
      });
    }
  };

  // Export
  window.SlideRenderSimple = SlideRenderSimple;
  
  // Lắng nghe khi slide active thay đổi - để scale lại canvas
  document.addEventListener('DOMContentLoaded', function() {
    // MutationObserver để detect khi slide class thay đổi
    const observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(mutation) {
        if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
          const target = mutation.target;
          if (target.classList.contains('active') && target.querySelector('.srs-slide')) {
            SlideRenderSimple.scaleCanvas(target.querySelector('.srs-slide'));
          }
        }
      });
    });
    
    // Observe slides container
    const slidesContainer = document.getElementById('slides-container') || document.querySelector('.slides-container');
    if (slidesContainer) {
      observer.observe(slidesContainer, { 
        attributes: true, 
        subtree: true, 
        attributeFilter: ['class'] 
      });
    }
  });
  
  // Lắng nghe event slide changed từ StudentNavigation
  document.addEventListener('student:slide:changed', function(e) {
    const slideNumber = e.detail && e.detail.to;
    if (slideNumber) {
      const slideEl = document.getElementById('slide' + slideNumber);
      if (slideEl) {
        const srsSlide = slideEl.querySelector('.srs-slide');
        if (srsSlide) {
          // Delay nhỏ để DOM stable
          setTimeout(function() {
            SlideRenderSimple.scaleCanvas(srsSlide);
          }, 50);
        }
      }
    }
  });
  
  // Scale lại khi resize window
  window.addEventListener('resize', function() {
    if (window.SlideRenderSimple) {
      SlideRenderSimple.scaleAllVisible();
    }
  });
  
  console.log('[SlideRenderSimple] Module loaded v' + SlideRenderSimple.version);
})();
