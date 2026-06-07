(function () {
  'use strict';

  /**
   * SlideLayoutSections - Collapsible content sections for SlideInfor & HtmlPage
   * 
   * Provides:
   * - Full-width layout sections that auto-expand height
   * - Collapsible/expandable content panels
   * - Pre-built layout templates for HTMLPage
   */

  const SlideLayoutSections = {};
  const SECTION_STYLE_ID = 'sli-layout-sections-styles';

  // Default stage dimensions
  const DEFAULT_STAGE_W = 1920;
  const MIN_SECTION_H = 100;

  function clamp(n, a, b) {
    const x = Number(n);
    if (!Number.isFinite(x)) return a;
    return Math.max(a, Math.min(b, x));
  }

  function escapeHtml(s) {
    const str = String(s ?? '');
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function generateId() {
    return 'sec_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function safeCssColor(c, fallback) {
    const s = String(c ?? '').trim();
    if (!s) return fallback || 'transparent';
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
    if (/^rgba?\(/.test(s) || /^hsla?\(/.test(s)) return s;
    if (/^[a-zA-Z]+$/.test(s)) return s;
    return fallback || 'transparent';
  }

  // Inject CSS styles for collapsible sections
  function ensureSectionStyles() {
    if (document.getElementById(SECTION_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = SECTION_STYLE_ID;
    style.textContent = `
      /* ========== Collapsible Section Styles ========== */
      .sli-section {
        width: 100%;
        box-sizing: border-box;
        border-radius: 16px;
        overflow: hidden;
        transition: all 0.3s ease;
      }

      .sli-section-header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px 20px;
        cursor: pointer;
        user-select: none;
        font-weight: 700;
        font-size: 20px;
        transition: background 0.2s ease;
      }

      .sli-section-header:hover {
        filter: brightness(0.96);
      }

      .sli-section-toggle {
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        background: rgba(0,0,0,0.08);
        font-size: 16px;
        transition: transform 0.3s ease;
        flex-shrink: 0;
      }

      .sli-section.collapsed .sli-section-toggle {
        transform: rotate(-90deg);
      }

      .sli-section-icon {
        font-size: 24px;
        flex-shrink: 0;
      }

      .sli-section-title {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .sli-section-badge {
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 13px;
        font-weight: 600;
        background: rgba(0,0,0,0.1);
      }

      .sli-section-body {
        overflow: hidden;
        transition: max-height 0.35s ease, padding 0.35s ease, opacity 0.25s ease;
        opacity: 1;
      }

      .sli-section.collapsed .sli-section-body {
        max-height: 0 !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        opacity: 0;
      }

      .sli-section-content {
        padding: 0 20px 20px 20px;
        font-size: 18px;
        line-height: 1.7;
      }

      /* Section color themes */
      .sli-section.theme-blue {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border: 1px solid #bfdbfe;
      }
      .sli-section.theme-blue .sli-section-header { color: #1e40af; }

      .sli-section.theme-green {
        background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
        border: 1px solid #bbf7d0;
      }
      .sli-section.theme-green .sli-section-header { color: #166534; }

      .sli-section.theme-purple {
        background: linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%);
        border: 1px solid #e9d5ff;
      }
      .sli-section.theme-purple .sli-section-header { color: #6b21a8; }

      .sli-section.theme-orange {
        background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%);
        border: 1px solid #fed7aa;
      }
      .sli-section.theme-orange .sli-section-header { color: #c2410c; }

      .sli-section.theme-red {
        background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
        border: 1px solid #fecaca;
      }
      .sli-section.theme-red .sli-section-header { color: #b91c1c; }

      .sli-section.theme-gray {
        background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
        border: 1px solid #e2e8f0;
      }
      .sli-section.theme-gray .sli-section-header { color: #334155; }

      .sli-section.theme-teal {
        background: linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%);
        border: 1px solid #99f6e4;
      }
      .sli-section.theme-teal .sli-section-header { color: #0f766e; }

      .sli-section.theme-pink {
        background: linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%);
        border: 1px solid #fbcfe8;
      }
      .sli-section.theme-pink .sli-section-header { color: #be185d; }

      /* ========== Full-width Layout Container ========== */
      .sli-layout-fullwidth {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding: 20px;
        box-sizing: border-box;
      }

      /* ========== Layout Grid Systems ========== */
      .sli-layout-grid {
        display: grid;
        gap: 20px;
        width: 100%;
      }

      .sli-layout-grid.cols-2 {
        grid-template-columns: repeat(2, 1fr);
      }

      .sli-layout-grid.cols-3 {
        grid-template-columns: repeat(3, 1fr);
      }

      .sli-layout-grid.cols-4 {
        grid-template-columns: repeat(4, 1fr);
      }

      .sli-layout-grid.cols-1-2 {
        grid-template-columns: 1fr 2fr;
      }

      .sli-layout-grid.cols-2-1 {
        grid-template-columns: 2fr 1fr;
      }

      @media (max-width: 900px) {
        .sli-layout-grid.cols-2,
        .sli-layout-grid.cols-3,
        .sli-layout-grid.cols-4,
        .sli-layout-grid.cols-1-2,
        .sli-layout-grid.cols-2-1 {
          grid-template-columns: 1fr;
        }
      }

      /* ========== Info Cards ========== */
      .sli-info-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 24px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.04);
      }

      .sli-info-card-icon {
        font-size: 48px;
        margin-bottom: 16px;
      }

      .sli-info-card-title {
        font-size: 22px;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 10px;
      }

      .sli-info-card-desc {
        font-size: 16px;
        color: #64748b;
        line-height: 1.6;
      }

      /* ========== Accordion Group ========== */
      .sli-accordion {
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: 100%;
      }

      /* ========== Timeline Layout ========== */
      .sli-timeline {
        position: relative;
        padding-left: 40px;
      }

      .sli-timeline::before {
        content: '';
        position: absolute;
        left: 15px;
        top: 0;
        bottom: 0;
        width: 4px;
        background: linear-gradient(180deg, #3b82f6 0%, #8b5cf6 50%, #ec4899 100%);
        border-radius: 2px;
      }

      .sli-timeline-item {
        position: relative;
        padding: 20px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        margin-bottom: 20px;
      }

      .sli-timeline-item::before {
        content: '';
        position: absolute;
        left: -33px;
        top: 28px;
        width: 16px;
        height: 16px;
        background: #3b82f6;
        border: 4px solid #ffffff;
        border-radius: 50%;
        box-shadow: 0 2px 8px rgba(59,130,246,0.3);
      }

      .sli-timeline-time {
        font-size: 14px;
        font-weight: 600;
        color: #3b82f6;
        margin-bottom: 8px;
      }

      .sli-timeline-title {
        font-size: 20px;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 8px;
      }

      .sli-timeline-desc {
        font-size: 16px;
        color: #64748b;
        line-height: 1.6;
      }

      /* ========== Step-by-step Layout ========== */
      .sli-steps {
        display: flex;
        flex-direction: column;
        gap: 0;
        counter-reset: step-counter;
      }

      .sli-step {
        display: flex;
        gap: 20px;
        padding: 24px 0;
        border-bottom: 1px solid #e2e8f0;
      }

      .sli-step:last-child {
        border-bottom: none;
      }

      .sli-step-number {
        width: 56px;
        height: 56px;
        background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
        color: #ffffff;
        font-size: 24px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        flex-shrink: 0;
        box-shadow: 0 4px 12px rgba(37,99,235,0.3);
      }

      .sli-step-content {
        flex: 1;
      }

      .sli-step-title {
        font-size: 22px;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 8px;
      }

      .sli-step-desc {
        font-size: 17px;
        color: #475569;
        line-height: 1.7;
      }

      /* ========== Tab Layout ========== */
      .sli-tabs {
        width: 100%;
      }

      .sli-tabs-header {
        display: flex;
        gap: 4px;
        background: #f1f5f9;
        padding: 6px;
        border-radius: 14px;
        margin-bottom: 16px;
        overflow-x: auto;
      }

      .sli-tab-btn {
        padding: 12px 24px;
        border: none;
        background: transparent;
        font-size: 16px;
        font-weight: 600;
        color: #64748b;
        border-radius: 10px;
        cursor: pointer;
        transition: all 0.2s ease;
        white-space: nowrap;
      }

      .sli-tab-btn:hover {
        color: #334155;
        background: rgba(255,255,255,0.5);
      }

      .sli-tab-btn.active {
        background: #ffffff;
        color: #1e40af;
        box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      }

      .sli-tab-content {
        display: none;
        padding: 20px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
      }

      .sli-tab-content.active {
        display: block;
      }

      /* ========== Quote/Callout Box ========== */
      .sli-callout {
        padding: 24px;
        border-radius: 16px;
        display: flex;
        gap: 16px;
        align-items: flex-start;
      }

      .sli-callout-icon {
        font-size: 32px;
        flex-shrink: 0;
      }

      .sli-callout-content {
        flex: 1;
      }

      .sli-callout.info {
        background: #eff6ff;
        border-left: 4px solid #3b82f6;
      }

      .sli-callout.success {
        background: #f0fdf4;
        border-left: 4px solid #22c55e;
      }

      .sli-callout.warning {
        background: #fffbeb;
        border-left: 4px solid #f59e0b;
      }

      .sli-callout.danger {
        background: #fef2f2;
        border-left: 4px solid #ef4444;
      }

      .sli-callout.tip {
        background: #faf5ff;
        border-left: 4px solid #a855f7;
      }

      /* ========== Feature List ========== */
      .sli-feature-list {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .sli-feature-item {
        display: flex;
        gap: 16px;
        align-items: flex-start;
        padding: 16px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
      }

      .sli-feature-check {
        width: 32px;
        height: 32px;
        background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        font-size: 18px;
        flex-shrink: 0;
      }

      .sli-feature-text {
        flex: 1;
        font-size: 18px;
        color: #334155;
        line-height: 1.6;
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== Section Element Type ====================

  /**
   * Create a new collapsible section element for SlideInfor
   */
  SlideLayoutSections.createSectionElement = function createSectionElement(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    return {
      id: o.id || generateId(),
      type: 'section',
      x: Number(o.x) || 0,
      y: Number(o.y) || 0,
      w: Number(o.w) || DEFAULT_STAGE_W - 120,
      h: Number(o.h) || MIN_SECTION_H,
      rotate: 0,
      z: Number(o.z) || 1,
      locked: false,
      // Section-specific properties
      title: String(o.title || 'Tiêu đề mục'),
      icon: String(o.icon || '📌'),
      theme: String(o.theme || 'blue'), // blue, green, purple, orange, red, gray, teal, pink
      collapsed: !!o.collapsed,
      badge: String(o.badge || ''),
      contentHtml: String(o.contentHtml || '<p>Nội dung phần này...</p>'),
      style: {
        fontSize: Number(o.style?.fontSize) || 18,
        ...(o.style || {})
      }
    };
  };

  /**
   * Render HTML for a section element
   */
  SlideLayoutSections.renderSectionHtml = function renderSectionHtml(el, isEditorMode) {
    if (!el || el.type !== 'section') return '';

    const x = Number(el.x) || 0;
    const y = Number(el.y) || 0;
    const w = Number(el.w) || 800;
    const z = Number(el.z) || 1;
    const theme = String(el.theme || 'blue');
    const collapsed = !!el.collapsed;
    const title = String(el.title || 'Tiêu đề');
    const icon = String(el.icon || '📌');
    const badge = String(el.badge || '');
    const contentHtml = String(el.contentHtml || '');

    const baseStyle = [
      `position: absolute`,
      `left: ${x}px`,
      `top: ${y}px`,
      `width: ${w}px`,
      `z-index: ${z}`
    ].join(';');

    const collapsedClass = collapsed ? 'collapsed' : '';
    const badgeHtml = badge ? `<span class="sli-section-badge">${escapeHtml(badge)}</span>` : '';

    // For editor mode, make content editable
    const contentEditable = isEditorMode ? 'contenteditable="true"' : '';

    return `
      <div class="sli-el sli-section theme-${escapeHtml(theme)} ${collapsedClass}" 
           data-el="${escapeHtml(el.id)}" 
           data-section-collapsed="${collapsed ? '1' : '0'}"
           style="${baseStyle}">
        <div class="sli-section-header" data-sli-section-toggle="1">
          <span class="sli-section-toggle">▼</span>
          <span class="sli-section-icon">${icon}</span>
          <span class="sli-section-title" ${isEditorMode ? 'contenteditable="true" data-sli-section-title="1"' : ''}>${escapeHtml(title)}</span>
          ${badgeHtml}
        </div>
        <div class="sli-section-body">
          <div class="sli-section-content" ${contentEditable} data-sli-section-content="1">
            ${contentHtml}
          </div>
        </div>
      </div>
    `;
  };

  /**
   * Mount section interactivity (toggle collapse)
   */
  SlideLayoutSections.mountSections = function mountSections(hostEl, opts) {
    if (!hostEl || hostEl.nodeType !== 1) return;
    ensureSectionStyles();

    const o = (opts && typeof opts === 'object') ? opts : {};
    const onToggle = (typeof o.onToggle === 'function') ? o.onToggle : null;

    // Handle toggle clicks
    hostEl.addEventListener('click', function (ev) {
      const toggle = ev.target.closest('[data-sli-section-toggle]');
      if (!toggle) return;

      const section = toggle.closest('.sli-section');
      if (!section) return;

      const elId = section.getAttribute('data-el');
      const isCollapsed = section.classList.contains('collapsed');

      // Toggle state
      section.classList.toggle('collapsed');
      section.setAttribute('data-section-collapsed', isCollapsed ? '0' : '1');

      // Callback
      if (onToggle) {
        onToggle({ elId, collapsed: !isCollapsed });
      }
    });

    // Auto-adjust height for section body (measure content)
    const sections = hostEl.querySelectorAll('.sli-section');
    sections.forEach((sec) => {
      const body = sec.querySelector('.sli-section-body');
      const content = sec.querySelector('.sli-section-content');
      if (body && content) {
        // Set max-height based on content for smooth animation
        const h = content.scrollHeight;
        if (!sec.classList.contains('collapsed')) {
          body.style.maxHeight = (h + 40) + 'px';
        }
      }
    });
  };

  // ==================== Layout Templates ====================

  const LAYOUT_TEMPLATES = [
    {
      id: 'article-basic',
      name: '📄 Bài viết cơ bản',
      desc: 'Tiêu đề + các mục nội dung thu gọn được',
      create: function (stageW) {
        const w = stageW - 120;
        const x = 60;
        let y = 60;
        const elements = [];

        // Title
        elements.push({
          id: generateId(),
          type: 'text',
          x, y, w,
          h: 80,
          rotate: 0, z: 1, locked: false,
          html: '<h1 style="text-align:center; font-size:48px; font-weight:900; color:#1e40af;">Tiêu đề bài viết</h1>',
          style: {}
        });
        y += 100;

        // Intro section
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Giới thiệu',
          icon: '📖',
          theme: 'blue',
          contentHtml: '<p>Phần giới thiệu tổng quan về nội dung bài viết. Mô tả ngắn gọn những gì sẽ được trình bày trong các phần tiếp theo.</p>',
          z: 2
        }));
        y += 180;

        // Main content sections
        const themes = ['green', 'purple', 'orange'];
        const titles = ['Nội dung chính 1', 'Nội dung chính 2', 'Nội dung chính 3'];
        const icons = ['📝', '💡', '🎯'];

        for (let i = 0; i < 3; i++) {
          elements.push(SlideLayoutSections.createSectionElement({
            x, y, w,
            title: titles[i],
            icon: icons[i],
            theme: themes[i],
            contentHtml: `<p>Nội dung chi tiết cho phần ${i + 1}. Có thể bao gồm văn bản, hình ảnh, bảng biểu...</p>`,
            collapsed: i > 0, // Collapse all except first
            z: 3 + i
          }));
          y += 180;
        }

        // Summary
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Tóm tắt',
          icon: '✅',
          theme: 'teal',
          contentHtml: '<p>Tổng kết những điểm chính đã trình bày trong bài viết.</p>',
          z: 6
        }));

        return elements;
      }
    },
    {
      id: 'lesson-steps',
      name: '🎓 Bài học từng bước',
      desc: 'Các bước học theo thứ tự với mục tiêu, nội dung, bài tập',
      create: function (stageW) {
        const w = stageW - 120;
        const x = 60;
        let y = 60;
        const elements = [];

        // Title
        elements.push({
          id: generateId(),
          type: 'text',
          x, y, w,
          h: 80,
          rotate: 0, z: 1, locked: false,
          html: '<h1 style="text-align:center; font-size:44px; font-weight:900; color:#0f766e;">🎓 Tên bài học</h1>',
          style: {}
        });
        y += 100;

        // Learning objectives
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Mục tiêu bài học',
          icon: '🎯',
          theme: 'blue',
          badge: 'Quan trọng',
          contentHtml: `
            <ul style="margin:0; padding-left:24px;">
              <li>Hiểu được khái niệm cơ bản</li>
              <li>Áp dụng được vào bài tập</li>
              <li>Phát triển kỹ năng tư duy</li>
            </ul>
          `,
          z: 2
        }));
        y += 200;

        // Steps
        const steps = [
          { title: 'Bước 1: Tìm hiểu lý thuyết', icon: '📚', theme: 'purple', badge: '10 phút' },
          { title: 'Bước 2: Xem ví dụ minh họa', icon: '👁️', theme: 'green', badge: '15 phút' },
          { title: 'Bước 3: Thực hành bài tập', icon: '✏️', theme: 'orange', badge: '20 phút' }
        ];

        for (let i = 0; i < steps.length; i++) {
          elements.push(SlideLayoutSections.createSectionElement({
            x, y, w,
            title: steps[i].title,
            icon: steps[i].icon,
            theme: steps[i].theme,
            badge: steps[i].badge,
            contentHtml: `<p>Nội dung chi tiết cho ${steps[i].title.toLowerCase()}...</p>`,
            collapsed: true,
            z: 3 + i
          }));
          y += 180;
        }

        // Summary & Quiz
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Kiểm tra nhanh',
          icon: '❓',
          theme: 'pink',
          contentHtml: '<p>Câu hỏi ôn tập để củng cố kiến thức...</p>',
          z: 7
        }));

        return elements;
      }
    },
    {
      id: 'faq',
      name: '❓ Câu hỏi thường gặp',
      desc: 'Danh sách FAQ với các câu trả lời thu gọn',
      create: function (stageW) {
        const w = stageW - 120;
        const x = 60;
        let y = 60;
        const elements = [];

        // Title
        elements.push({
          id: generateId(),
          type: 'text',
          x, y, w,
          h: 80,
          rotate: 0, z: 1, locked: false,
          html: '<h1 style="text-align:center; font-size:44px; font-weight:900; color:#6b21a8;">❓ Câu hỏi thường gặp</h1>',
          style: {}
        });
        y += 100;

        // FAQ items
        const faqs = [
          { q: 'Câu hỏi số 1?', a: 'Đây là câu trả lời chi tiết cho câu hỏi số 1...' },
          { q: 'Câu hỏi số 2?', a: 'Đây là câu trả lời chi tiết cho câu hỏi số 2...' },
          { q: 'Câu hỏi số 3?', a: 'Đây là câu trả lời chi tiết cho câu hỏi số 3...' },
          { q: 'Câu hỏi số 4?', a: 'Đây là câu trả lời chi tiết cho câu hỏi số 4...' },
          { q: 'Câu hỏi số 5?', a: 'Đây là câu trả lời chi tiết cho câu hỏi số 5...' }
        ];

        const themes = ['blue', 'green', 'purple', 'orange', 'teal'];

        for (let i = 0; i < faqs.length; i++) {
          elements.push(SlideLayoutSections.createSectionElement({
            x, y, w,
            title: faqs[i].q,
            icon: '💬',
            theme: themes[i % themes.length],
            contentHtml: `<p>${faqs[i].a}</p>`,
            collapsed: true,
            z: 2 + i
          }));
          y += 160;
        }

        return elements;
      }
    },
    {
      id: 'guide-howto',
      name: '📋 Hướng dẫn từng bước',
      desc: 'Các bước thực hiện với hình ảnh/video minh họa',
      create: function (stageW) {
        const w = stageW - 120;
        const x = 60;
        let y = 60;
        const elements = [];

        // Title
        elements.push({
          id: generateId(),
          type: 'text',
          x, y, w,
          h: 80,
          rotate: 0, z: 1, locked: false,
          html: '<h1 style="text-align:center; font-size:44px; font-weight:900; color:#c2410c;">📋 Hướng dẫn: [Tên hướng dẫn]</h1>',
          style: {}
        });
        y += 100;

        // Overview
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Tổng quan',
          icon: '📌',
          theme: 'gray',
          contentHtml: '<p>Mô tả tổng quan về những gì sẽ hướng dẫn và kết quả đạt được sau khi hoàn thành.</p>',
          z: 2
        }));
        y += 180;

        // Steps
        for (let i = 1; i <= 4; i++) {
          const themes = ['blue', 'green', 'purple', 'orange'];
          elements.push(SlideLayoutSections.createSectionElement({
            x, y, w,
            title: `Bước ${i}`,
            icon: `${i}️⃣`,
            theme: themes[(i - 1) % 4],
            badge: `Bước ${i}/4`,
            contentHtml: `
              <p><strong>Mô tả:</strong> Chi tiết thực hiện bước ${i}...</p>
              <p><em>💡 Mẹo: Thêm hình ảnh hoặc video minh họa vào đây</em></p>
            `,
            collapsed: i > 1,
            z: 2 + i
          }));
          y += 200;
        }

        // Done
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Hoàn thành!',
          icon: '🎉',
          theme: 'teal',
          contentHtml: '<p>Chúc mừng bạn đã hoàn thành hướng dẫn! Bạn có thể xem lại các bước ở trên nếu cần.</p>',
          z: 7
        }));

        return elements;
      }
    },
    {
      id: 'comparison',
      name: '⚖️ So sánh/Đối chiếu',
      desc: 'So sánh 2-3 phương án/khái niệm',
      create: function (stageW) {
        const w = stageW - 120;
        const x = 60;
        let y = 60;
        const elements = [];

        // Title
        elements.push({
          id: generateId(),
          type: 'text',
          x, y, w,
          h: 80,
          rotate: 0, z: 1, locked: false,
          html: '<h1 style="text-align:center; font-size:44px; font-weight:900; color:#1e40af;">⚖️ So sánh: [Chủ đề]</h1>',
          style: {}
        });
        y += 100;

        // Intro
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Giới thiệu',
          icon: '📖',
          theme: 'gray',
          contentHtml: '<p>Tổng quan về các phương án/khái niệm sẽ được so sánh.</p>',
          z: 2
        }));
        y += 160;

        // Option A
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Phương án A',
          icon: '🅰️',
          theme: 'blue',
          badge: 'Ưu điểm',
          contentHtml: `
            <p><strong>Đặc điểm:</strong></p>
            <ul style="margin:0; padding-left:24px;">
              <li>Ưu điểm 1</li>
              <li>Ưu điểm 2</li>
              <li>Nhược điểm: ...</li>
            </ul>
          `,
          z: 3
        }));
        y += 200;

        // Option B
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Phương án B',
          icon: '🅱️',
          theme: 'green',
          badge: 'Phổ biến',
          contentHtml: `
            <p><strong>Đặc điểm:</strong></p>
            <ul style="margin:0; padding-left:24px;">
              <li>Ưu điểm 1</li>
              <li>Ưu điểm 2</li>
              <li>Nhược điểm: ...</li>
            </ul>
          `,
          collapsed: true,
          z: 4
        }));
        y += 200;

        // Conclusion
        elements.push(SlideLayoutSections.createSectionElement({
          x, y, w,
          title: 'Kết luận & Khuyến nghị',
          icon: '✅',
          theme: 'purple',
          contentHtml: '<p>Tổng kết so sánh và đưa ra khuyến nghị phù hợp với từng trường hợp sử dụng.</p>',
          z: 5
        }));

        return elements;
      }
    }
  ];

  /**
   * Get all available layout templates
   */
  SlideLayoutSections.getTemplates = function getTemplates() {
    return LAYOUT_TEMPLATES.map(t => ({
      id: t.id,
      name: t.name,
      desc: t.desc
    }));
  };

  /**
   * Apply a layout template to a design
   */
  SlideLayoutSections.applyTemplate = function applyTemplate(design, templateId) {
    const tmpl = LAYOUT_TEMPLATES.find(t => t.id === templateId);
    if (!tmpl || typeof tmpl.create !== 'function') return false;

    const stageW = Number(design?.stage?.width) || DEFAULT_STAGE_W;
    const elements = tmpl.create(stageW);

    if (!Array.isArray(elements) || !elements.length) return false;

    // Calculate required height
    let maxY = 0;
    for (const el of elements) {
      const bottom = (Number(el.y) || 0) + (Number(el.h) || 100);
      if (bottom > maxY) maxY = bottom;
    }

    // Ensure design structure
    if (!design.pages || !Array.isArray(design.pages)) {
      design.pages = [{ id: 'page1', elements: [] }];
    }
    if (!design.pages[0]) {
      design.pages[0] = { id: 'page1', elements: [] };
    }

    // Clear existing elements and add new ones
    design.pages[0].elements = elements;

    // Expand stage height
    if (!design.stage) design.stage = { width: DEFAULT_STAGE_W, height: 1080 };
    design.stage.height = Math.max(Number(design.stage.height) || 1080, maxY + 100);

    return true;
  };

  // ==================== Integration with SlideInfor ====================

  /**
   * Register section element type with SlideInfor
   * Call this after SlideInfor is loaded
   */
  SlideLayoutSections.registerWithSlideInfor = function registerWithSlideInfor() {
    ensureSectionStyles();

    // Hook into SlideInfor's element rendering if available
    if (window.SlideInfor && !window.SlideInfor.__sectionRegistered) {
      const originalRenderHtml = window.SlideInfor.renderHtml;

      if (typeof originalRenderHtml === 'function') {
        window.SlideInfor.renderHtml = function (design, opts) {
          const result = originalRenderHtml.call(this, design, opts);
          // The actual section rendering is handled in the element loop
          return result;
        };
      }

      window.SlideInfor.__sectionRegistered = true;
    }
  };

  // Export
  window.SlideLayoutSections = SlideLayoutSections;
})();
