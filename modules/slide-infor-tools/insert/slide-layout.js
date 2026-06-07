(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  // Slide Layout presets giống PowerPoint
  // Tọa độ tính theo % của stage (1920x1080)
  // Textbox có viền dashed mờ, không hiện khi trình chiếu
  const LAYOUTS = [
    {
      id: 'title',
      name: 'Title Slide',
      elements: [
        { type: 'text', x: 8, y: 25, w: 84, h: 25, style: { fontSize: 100, fontWeight: 'bold', align: 'center', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 15, y: 52, w: 70, h: 18, style: { fontSize: 70, align: 'center', color: '#64748b', placeholder: true }, content: 'Click to add subtitle' }
      ]
    },
    {
      id: 'titleContent',
      name: 'Title and Content',
      elements: [
        { type: 'text', x: 5, y: 5, w: 90, h: 12, style: { fontSize: 100, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 5, y: 20, w: 90, h: 75, style: { fontSize: 70, placeholder: true }, content: '• Click to add text' }
      ]
    },
    {
      id: 'sectionHeader',
      name: 'Section Header',
      elements: [
        { type: 'text', x: 8, y: 35, w: 84, h: 18, style: { fontSize: 100, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 8, y: 55, w: 84, h: 10, style: { fontSize: 70, color: '#64748b', placeholder: true }, content: 'Click to add text' }
      ]
    },
    {
      id: 'twoContent',
      name: 'Two Content',
      elements: [
        { type: 'text', x: 5, y: 5, w: 90, h: 12, style: { fontSize: 100, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 5, y: 20, w: 43, h: 75, style: { fontSize: 70, placeholder: true }, content: '• Click to add text' },
        { type: 'text', x: 52, y: 20, w: 43, h: 75, style: { fontSize: 70, placeholder: true }, content: '• Click to add text' }
      ]
    },
    {
      id: 'comparison',
      name: 'Comparison',
      elements: [
        { type: 'text', x: 5, y: 5, w: 90, h: 10, style: { fontSize: 100, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 5, y: 18, w: 43, h: 8, style: { fontSize: 70, fontWeight: 'bold', placeholder: true }, content: 'Click to add text' },
        { type: 'text', x: 5, y: 28, w: 43, h: 67, style: { fontSize: 50, placeholder: true }, content: '• Click to add text' },
        { type: 'text', x: 52, y: 18, w: 43, h: 8, style: { fontSize: 70, fontWeight: 'bold', placeholder: true }, content: 'Click to add text' },
        { type: 'text', x: 52, y: 28, w: 43, h: 67, style: { fontSize: 50, placeholder: true }, content: '• Click to add text' }
      ]
    },
    {
      id: 'titleOnly',
      name: 'Title Only',
      elements: [
        { type: 'text', x: 5, y: 5, w: 90, h: 12, style: { fontSize: 100, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' }
      ]
    },
    {
      id: 'blank',
      name: 'Blank',
      elements: []
    },
    {
      id: 'contentCaption',
      name: 'Content with Caption',
      elements: [
        { type: 'text', x: 5, y: 5, w: 40, h: 45, style: { fontSize: 70, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 5, y: 52, w: 40, h: 43, style: { fontSize: 50, color: '#64748b', placeholder: true }, content: 'Click to add text' },
        { type: 'text', x: 50, y: 5, w: 45, h: 90, style: { fontSize: 50, placeholder: true }, content: '• Click to add text' }
      ]
    },
    {
      id: 'pictureCaption',
      name: 'Picture with Caption',
      elements: [
        { type: 'image', x: 5, y: 5, w: 45, h: 90, src: '', style: { placeholder: true } },
        { type: 'text', x: 55, y: 5, w: 40, h: 15, style: { fontSize: 70, fontWeight: 'bold', placeholder: true }, content: 'Click to add title' },
        { type: 'text', x: 55, y: 22, w: 40, h: 73, style: { fontSize: 50, color: '#64748b', placeholder: true }, content: 'Click to add text' }
      ]
    },
    {
      id: 'twoPictures',
      name: 'Two Pictures',
      elements: [
        { type: 'image', x: 5, y: 5, w: 43, h: 55, src: '', style: { placeholder: true } },
        { type: 'text', x: 5, y: 63, w: 43, h: 8, style: { fontSize: 50, fontWeight: 'bold', align: 'center', placeholder: true }, content: 'Caption' },
        { type: 'text', x: 5, y: 73, w: 43, h: 22, style: { fontSize: 40, align: 'center', placeholder: true }, content: 'Description' },
        { type: 'image', x: 52, y: 5, w: 43, h: 55, src: '', style: { placeholder: true } },
        { type: 'text', x: 52, y: 63, w: 43, h: 8, style: { fontSize: 50, fontWeight: 'bold', align: 'center', placeholder: true }, content: 'Caption' },
        { type: 'text', x: 52, y: 73, w: 43, h: 22, style: { fontSize: 40, align: 'center', placeholder: true }, content: 'Description' }
      ]
    },
    {
      id: 'threePictures',
      name: 'Three Pictures',
      elements: [
        { type: 'image', x: 5, y: 8, w: 28, h: 50, src: '', style: { placeholder: true } },
        { type: 'text', x: 5, y: 60, w: 28, h: 35, style: { fontSize: 40, align: 'center', placeholder: true }, content: 'Text' },
        { type: 'image', x: 36, y: 8, w: 28, h: 50, src: '', style: { placeholder: true } },
        { type: 'text', x: 36, y: 60, w: 28, h: 35, style: { fontSize: 40, align: 'center', placeholder: true }, content: 'Text' },
        { type: 'image', x: 67, y: 8, w: 28, h: 50, src: '', style: { placeholder: true } },
        { type: 'text', x: 67, y: 60, w: 28, h: 35, style: { fontSize: 40, align: 'center', placeholder: true }, content: 'Text' }
      ]
    },
    {
      id: 'fourPictures',
      name: 'Four Pictures',
      elements: [
        { type: 'image', x: 5, y: 8, w: 20, h: 45, src: '', style: { placeholder: true } },
        { type: 'text', x: 5, y: 55, w: 20, h: 40, style: { fontSize: 36, align: 'center', placeholder: true }, content: 'Text' },
        { type: 'image', x: 28, y: 8, w: 20, h: 45, src: '', style: { placeholder: true } },
        { type: 'text', x: 28, y: 55, w: 20, h: 40, style: { fontSize: 36, align: 'center', placeholder: true }, content: 'Text' },
        { type: 'image', x: 52, y: 8, w: 20, h: 45, src: '', style: { placeholder: true } },
        { type: 'text', x: 52, y: 55, w: 20, h: 40, style: { fontSize: 36, align: 'center', placeholder: true }, content: 'Text' },
        { type: 'image', x: 75, y: 8, w: 20, h: 45, src: '', style: { placeholder: true } },
        { type: 'text', x: 75, y: 55, w: 20, h: 40, style: { fontSize: 36, align: 'center', placeholder: true }, content: 'Text' }
      ]
    },
    {
      id: 'pictureGrid',
      name: 'Picture Grid',
      elements: [
        { type: 'image', x: 5, y: 5, w: 25, h: 40, src: '', style: { placeholder: true } },
        { type: 'image', x: 5, y: 50, w: 25, h: 40, src: '', style: { placeholder: true } },
        { type: 'image', x: 35, y: 5, w: 60, h: 85, src: '', style: { placeholder: true } }
      ]
    },
    {
      id: 'collapsible',
      name: 'Collapsible',
      elements: [
        { type: 'section', x: 3, y: 5, w: 94, h: 90 }
      ]
    }
  ];

  const ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
    <rect x="3" y="3" width="7" height="7" rx="1"/>
    <rect x="14" y="3" width="7" height="7" rx="1"/>
    <rect x="3" y="14" width="7" height="7" rx="1"/>
    <rect x="14" y="14" width="7" height="7" rx="1"/>
  </svg>`;

  let popupEl = null;

  function hidePopup() {
    if (popupEl) { popupEl.remove(); popupEl = null; }
  }

  function renderLayoutPreview(layout) {
    const preview = document.createElement('div');
    preview.style.cssText = 'width:90px; height:56px; border:1px solid #d1d5db; border-radius:4px; position:relative; background:#fff; overflow:hidden;';
    
    layout.elements.forEach(el => {
      const box = document.createElement('div');
      const isImage = el.type === 'image';
      const isSection = el.type === 'section';
      
      if (isSection) {
        // Section preview - collapsible box with header
        box.style.cssText = `position:absolute; left:${el.x}%; top:${el.y}%; width:${el.w}%; height:${el.h}%; background:linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border:1px solid #bfdbfe; border-radius:3px; box-sizing:border-box; overflow:hidden;`;
        box.innerHTML = `
          <div style="display:flex; align-items:center; gap:2px; padding:2px 3px; background:rgba(30,64,175,0.1); font-size:5px; color:#1e40af;">
            <span style="font-size:4px;">▼</span>
            <span style="font-size:5px;">📌</span>
            <div style="flex:1; height:2px; background:#93c5fd; border-radius:1px;"></div>
          </div>
          <div style="padding:2px 3px;">
            <div style="height:1px; background:#bfdbfe; margin:1px 0; width:80%;"></div>
            <div style="height:1px; background:#bfdbfe; margin:1px 0; width:60%;"></div>
          </div>
        `;
      } else {
        box.style.cssText = `position:absolute; left:${el.x}%; top:${el.y}%; width:${el.w}%; height:${el.h}%; border:1px dashed ${isImage ? '#94a3b8' : '#c0c0c0'}; background:${isImage ? '#f1f5f9' : 'transparent'}; border-radius:2px; box-sizing:border-box;`;
        if (isImage) {
          box.innerHTML = '<span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:8px;color:#94a3b8;">🖼️</span>';
        } else {
          // Text placeholder với dấu gạch ngang
          const lines = document.createElement('div');
          lines.style.cssText = 'position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:70%;';
          const lineCount = el.h > 20 ? 2 : 1;
          for (let i = 0; i < lineCount; i++) {
            const line = document.createElement('div');
            line.style.cssText = `height:2px; background:#d1d5db; margin:2px 0; border-radius:1px; width:${i === 0 ? '100%' : '60%'};`;
            lines.appendChild(line);
          }
          box.appendChild(lines);
        }
      }
      preview.appendChild(box);
    });
    return preview;
  }

  function showPopup(ctx, anchorRect) {
    hidePopup();

    popupEl = document.createElement('div');
    popupEl.style.cssText = `
      position: fixed;
      z-index: 100000;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.18);
      padding: 12px;
      max-width: 420px;
      max-height: 80vh;
      overflow-y: auto;
    `;

    const title = document.createElement('div');
    title.style.cssText = 'font-size:14px; font-weight:700; color:#1e293b; margin-bottom:10px; display:flex; align-items:center; gap:6px;';
    title.innerHTML = '📐 Slide Layout';
    popupEl.appendChild(title);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid; grid-template-columns:repeat(3,1fr); gap:8px;';

    LAYOUTS.forEach(layout => {
      const item = document.createElement('button');
      item.type = 'button';
      item.style.cssText = `
        display:flex; flex-direction:column; align-items:center; gap:4px;
        padding:6px; border:1px solid #e2e8f0; border-radius:8px;
        background:#f8fafc; cursor:pointer; transition:all 0.15s;
      `;
      item.title = layout.name;
      item.onmouseenter = () => { item.style.borderColor = '#3b82f6'; item.style.background = '#eff6ff'; };
      item.onmouseleave = () => { item.style.borderColor = '#e2e8f0'; item.style.background = '#f8fafc'; };

      item.appendChild(renderLayoutPreview(layout));

      const label = document.createElement('div');
      label.style.cssText = 'font-size:10px; color:#475569; text-align:center; line-height:1.2; max-width:80px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
      label.textContent = layout.name;
      item.appendChild(label);

      item.onclick = (e) => {
        e.stopPropagation();
        applyLayout(ctx, layout);
        hidePopup();
      };

      grid.appendChild(item);
    });

    popupEl.appendChild(grid);

    // Position popup
    popupEl.style.left = anchorRect.left + 'px';
    popupEl.style.top = (anchorRect.bottom + 4) + 'px';
    document.body.appendChild(popupEl);

    // Adjust if overflow
    requestAnimationFrame(() => {
      if (!popupEl) return;
      const rect = popupEl.getBoundingClientRect();
      if (rect.right > window.innerWidth - 10) {
        popupEl.style.left = Math.max(10, window.innerWidth - rect.width - 10) + 'px';
      }
      if (rect.bottom > window.innerHeight - 10) {
        popupEl.style.top = Math.max(10, anchorRect.top - rect.height - 4) + 'px';
      }
    });

    // Close on outside click
    let closeHandler = null;
    closeHandler = (e) => {
      if (popupEl && !popupEl.contains(e.target)) {
        hidePopup();
        document.removeEventListener('click', closeHandler, true);
      }
    };
    setTimeout(() => document.addEventListener('click', closeHandler, true), 50);
  }

  function applyLayout(ctx, layout) {
    // Lấy design từ ctx
    const design = ctx.design || ctx.getDesign?.() || null;
    if (!design) {
      console.warn('SlideLayout: Không tìm thấy design');
      return;
    }

    // Clear current elements
    if (Array.isArray(design.elements)) {
      design.elements.length = 0;
    } else {
      design.elements = [];
    }

    // Lấy stage size (Full HD 1920x1080)
    const stageW = design.stage?.width || 1920;
    const stageH = design.stage?.height || 1080;

    // Add new elements
    layout.elements.forEach(el => {
      // Chuyển đổi % sang pixel
      const x = Math.round((el.x / 100) * stageW);
      const y = Math.round((el.y / 100) * stageH);
      const w = Math.round((el.w / 100) * stageW);
      const h = Math.round((el.h / 100) * stageH);

      if (ctx.add && typeof ctx.add === 'function') {
        const opts = { box: { x, y, w, h } };
        ctx.add(el.type, opts);
        
        // Cập nhật content sau khi thêm
        const lastEl = design.elements[design.elements.length - 1];
        if (lastEl && el.type === 'text' && el.content) {
          lastEl.html = el.content;
        }
        if (lastEl && el.style) {
          // Copy style properties
          if (!lastEl.style) lastEl.style = {};
          Object.assign(lastEl.style, el.style);
          
          // Thêm viền dashed mờ cho placeholder textbox
          if (el.style.placeholder) {
            lastEl.style.border = '1px dashed #c0c0c0';
            lastEl.style.borderRadius = '4px';
            lastEl.style.placeholderMode = true; // Không hiện viền khi trình chiếu
          }
        }
      }
    });

    ctx.notifyUiChanged && ctx.notifyUiChanged(true);
  }

  S.registerEditorTool({
    id: 'insert.slideLayout',
    row: 1,
    group: 'Insert',
    order: 8,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ 
        title: 'Slide Layout - Bố cục slide', 
        label: 'Layout', 
        iconSvg: ICON 
      });

      btn.addEventListener('click', () => {
        const rect = btn.getBoundingClientRect();
        showPopup(ctx, rect);
      });

      host.appendChild(btn);
    }
  });
})();
