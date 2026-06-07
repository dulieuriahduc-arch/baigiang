(function () {
  'use strict';

  // Loads all SlideInfor ribbon tool modules (non-ESM, script injection)
  // Expected usage (after modules/slide-infor.js):
  //   <script src="modules/slide-infor-tools/load-all.js"></script>

  const FLAG = '__sli_tools_loaded_v1';
  if (window[FLAG]) return;
  window[FLAG] = true;

  const toolScripts = [
    // Shared
    'shared/grid-editor.js',

    // Row 1: Insert
    // 'insert/collapse-top-panel.js', // Đã ẩn: Thu gọn thanh ribbon
    'insert/parent-master.js',
    'insert/question-type.js',
    'insert/time-limit.js', // Thời gian trả lời (order 5 - sau question-type)
    'insert/add-master-child-question.js',
    'insert/slide-layout.js', // Slide Layout giống PowerPoint
    'insert/add-text.js',
    'insert/add-icon.js',
    'insert/add-3d-text.js',
    'insert/add-image.js',
    'insert/add-image-show.js',
    'insert/add-video.js',
    'insert/add-audio.js',
    'insert/add-bgm.js',
    'insert/add-embed.js', // Nhúng web / Embed (iframe)
    'insert/add-note.js',
    'insert/screen-record.js',
    'insert/add-table.js',
    'insert/add-chart.js',
    'insert/add-branch.js',
    'insert/add-mindmap.js',
    'insert/add-math.js',
    'insert/add-geometry.js',
    'insert/add-question-form.js', // Chèn câu hỏi vào Slide Infor + Mẫu bố cục TN
    // 'insert/add-section.js', // Đã ẩn: Thêm mục thu gọn
    // 'insert/add-section-templates.js', // Layout mẫu - Đã ẩn

    // Row 1: Animation group (giống PowerPoint)
    'insert/animation-tools.js',

    // Row 2: Text - text-box-style.js đã tích hợp tất cả
    'context/text-box-style.js',
    // 'context/text-rich-format.js', // Đã gộp vào text-box-style.js

    // Row 2: Media
    'context/media-url.js',
    'context/image-fit.js',
    'context/image-effects.js',
    'context/image-crop.js',
    'context/image-remove-background.js',

    // Row 2: Shape
    'context/shape-type.js',
    'context/shape-fill.js',
    'context/shape-stroke.js',
    'context/shape-stroke-width.js',

    // Row 2: Table / Chart
    'context/table-tools.js',
    'context/chart-tools.js',

    // Row 2: Embed
    'context/embed-tools.js',

    // Row 2: Section
    // 'context/section-tools.js' // Đã ẩn: Section tools
  ];

  const currentSrc = (document.currentScript && document.currentScript.src) ? document.currentScript.src : '';
  const currentUrl = new URL(currentSrc || document.baseURI);
  const baseUrl = new URL('./', currentUrl);
  const versionSuffix = currentUrl.search || '';

  function loadAt(i) {
    if (i >= toolScripts.length) return;

    const rel = toolScripts[i];
    const childUrl = new URL(rel, baseUrl);
    if (versionSuffix && !childUrl.search) childUrl.search = versionSuffix;
    const url = childUrl.toString();

    const s = document.createElement('script');
    s.src = url;
    s.async = false;
    s.onload = () => loadAt(i + 1);
    s.onerror = () => {
      console.warn('[SlideInfor] Failed to load tool:', url);
      loadAt(i + 1);
    };
    document.head.appendChild(s);
  }

  loadAt(0);
})();
