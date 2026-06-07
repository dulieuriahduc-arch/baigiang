/**
 * Slide Renderer - Mindmap (Bản đồ tư duy)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MindmapRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const text = q.text || q.title || '';
      const data = q.data || q.mindmap || q.nodes || null;

      host.innerHTML = `
        <div class="slide-content mindmap-slide">
          ${text ? `<h2 class="mindmap-title">${utils.renderRichText(text)}</h2>` : ''}
          <div class="mindmap-container" id="mindmap${slideNumber}" data-slide="${slideNumber}">
            <div class="mindmap-loading">
              <div class="spinner"></div>
              <p>Đang tải mindmap...</p>
            </div>
          </div>
          ${mode === 'student' ? `
            <div class="mindmap-tools student-tools" id="mindmapTools${slideNumber}">
              <button class="mm-tool" data-action="zoom-in" title="Phóng to">🔍+</button>
              <button class="mm-tool" data-action="zoom-out" title="Thu nhỏ">🔍-</button>
              <button class="mm-tool" data-action="fit" title="Vừa màn hình">⬜</button>
            </div>
          ` : `
            <div class="mindmap-tools teacher-tools" id="mindmapTools${slideNumber}">
              <button class="mm-tool" data-action="zoom-in" title="Phóng to">🔍+</button>
              <button class="mm-tool" data-action="zoom-out" title="Thu nhỏ">🔍-</button>
              <button class="mm-tool" data-action="fit" title="Vừa màn hình">⬜</button>
              <button class="mm-tool" data-action="reveal" title="Hiện từng node">👁️</button>
              <button class="mm-tool" data-action="reveal-all" title="Hiện tất cả">👀</button>
            </div>
          `}
        </div>
      `;

      // Load mindmap data
      this.loadMindmap(host, slideNumber, data, opts);

      // Bind tool events
      this.bindToolEvents(host, slideNumber);

      return true;
    },

    loadMindmap(host, slideNumber, data, opts) {
      const container = host.querySelector(`#mindmap${slideNumber}`);
      if (!container) return;

      // Thử dùng MindmapModule nếu có
      if (window.MindmapModule && typeof window.MindmapModule.render === 'function') {
        try {
          window.MindmapModule.render(container, data, opts);
          return;
        } catch (e) {
          console.warn('[MindmapRenderer] MindmapModule failed:', e);
        }
      }

      // Thử dùng MindmapInteractiveModule
      if (window.MindmapInteractiveModule && typeof window.MindmapInteractiveModule.renderIntoHost === 'function') {
        try {
          window.MindmapInteractiveModule.renderIntoHost(container, data, opts);
          return;
        } catch (e) {
          console.warn('[MindmapRenderer] MindmapInteractiveModule failed:', e);
        }
      }

      // Fallback: render simple tree
      if (data) {
        this.renderSimpleMindmap(container, data);
      } else {
        container.innerHTML = `
          <div class="empty-state">
            <span style="font-size:48px;">🧠</span>
            <p>Chưa có dữ liệu mindmap</p>
          </div>
        `;
      }
    },

    renderSimpleMindmap(container, data) {
      // Simple tree rendering
      const renderNode = (node, level = 0) => {
        if (!node) return '';
        
        const text = node.text || node.label || node.name || '';
        const children = node.children || node.nodes || [];
        const color = node.color || this.getLevelColor(level);

        let html = `
          <div class="mm-node" data-level="${level}" style="--node-color:${color}">
            <div class="mm-node-content">${utils.escapeHtml(text)}</div>
            ${children.length > 0 ? `
              <div class="mm-children">
                ${children.map(c => renderNode(c, level + 1)).join('')}
              </div>
            ` : ''}
          </div>
        `;
        return html;
      };

      // Data có thể là node đơn hoặc array
      const rootData = Array.isArray(data) ? { text: 'Mindmap', children: data } : data;
      
      container.innerHTML = `<div class="mm-tree">${renderNode(rootData)}</div>`;
    },

    getLevelColor(level) {
      const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
      return colors[level % colors.length];
    },

    bindToolEvents(host, slideNumber) {
      const tools = host.querySelector(`#mindmapTools${slideNumber}`);
      const container = host.querySelector(`#mindmap${slideNumber}`);
      if (!tools || !container) return;

      let scale = 1;

      tools.querySelectorAll('.mm-tool').forEach(btn => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;

          switch (action) {
            case 'zoom-in':
              scale = Math.min(2, scale + 0.1);
              container.style.transform = `scale(${scale})`;
              break;

            case 'zoom-out':
              scale = Math.max(0.5, scale - 0.1);
              container.style.transform = `scale(${scale})`;
              break;

            case 'fit':
              scale = 1;
              container.style.transform = 'scale(1)';
              break;

            case 'reveal':
              this.revealNextNode(slideNumber);
              break;

            case 'reveal-all':
              this.revealAllNodes(slideNumber);
              break;
          }
        });
      });
    },

    revealNextNode(slideNumber) {
      const container = document.querySelector(`#mindmap${slideNumber}`);
      if (!container) return;

      const hiddenNodes = container.querySelectorAll('.mm-node.hidden');
      if (hiddenNodes.length > 0) {
        hiddenNodes[0].classList.remove('hidden');
        
        // Emit to students
        if (window.socket) {
          window.socket.emit('mindmapReveal', { slideNumber, step: 1 });
        }
      }
    },

    revealAllNodes(slideNumber) {
      const container = document.querySelector(`#mindmap${slideNumber}`);
      if (!container) return;

      container.querySelectorAll('.mm-node.hidden').forEach(node => {
        node.classList.remove('hidden');
      });

      if (window.socket) {
        window.socket.emit('mindmapReveal', { slideNumber, step: 'all' });
      }
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('mindmap', MindmapRenderer);
  window.MindmapRenderer = MindmapRenderer;
})();
