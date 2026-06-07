(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  // URL input tool
  S.registerEditorTool({
    id: 'context.embed-url',
    row: 2,
    group: 'Embed',
    order: 10,
    visible: ({ selection }) => {
      return selection && selection.normType === 'embed';
    },
    render: ({ ctx, host }) => {
      const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
      const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
      if (!sel || sel.type !== 'embed') return;

      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

      // Show URL input if using src (non-office)
      if (!sel.html && !sel.officeFile) {
        const label = document.createElement('span');
        label.textContent = '🌐 URL:';
        label.style.cssText = 'font-size:12px; font-weight:600; color:#374151;';

        const input = document.createElement('input');
        input.type = 'text';
        input.placeholder = 'https://...';
        input.style.cssText = 'width:280px; padding:6px 10px; border:1px solid #d1d5db; border-radius:6px; font-size:13px;';
        input.value = sel.src || '';

        input.addEventListener('change', () => {
          sel.src = input.value.trim();
          sel.html = ''; // Clear html when setting URL
          if (typeof ctx.notifyUiChanged === 'function') ctx.notifyUiChanged();
        });

        wrap.appendChild(label);
        wrap.appendChild(input);
      } else if (sel.officeFile) {
        const ext = String((sel.fileName || sel.src || '').split('.').pop() || '').toLowerCase();
        const iconMap = { pdf: '📕', doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', ppt: '📙', pptx: '📙' };
        const icon = iconMap[ext] || '📄';
        const label = document.createElement('span');
        label.textContent = icon + ' ' + (sel.fileName || sel.src.split('/').pop() || 'Office file');
        label.style.cssText = 'font-size:12px; font-weight:600; color:#1e40af; padding:4px 8px; background:#dbeafe; border-radius:4px; max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        wrap.appendChild(label);
      } else {
        // Show HTML indicator
        const label = document.createElement('span');
        label.textContent = '📄 HTML nhúng';
        label.style.cssText = 'font-size:12px; font-weight:600; color:#059669; padding:4px 8px; background:#d1fae5; border-radius:4px;';
        wrap.appendChild(label);
      }

      host.appendChild(wrap);
    }
  });

  // Edit HTML button
  S.registerEditorTool({
    id: 'context.embed-edit-html',
    row: 2,
    group: 'Embed',
    order: 15,
    visible: ({ selection }) => {
      return selection && selection.normType === 'embed';
    },
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Sửa HTML', label: '✏️ HTML', iconSvg: '' });
      
      btn.addEventListener('click', async () => {
        const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
        const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
        if (!sel || sel.type !== 'embed') return;

        // Load current HTML from file if needed
        let currentHtml = sel.html || '';
        if (!currentHtml && sel.src && sel.src.endsWith('.html')) {
          try {
            const resp = await fetch(sel.src);
            if (resp.ok) currentHtml = await resp.text();
          } catch (e) { console.warn('Could not load HTML from src'); }
        }

        // Show HTML edit modal
        const overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed; inset:0; z-index:99999; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center;';
        overlay.innerHTML = `
          <div style="background:#fff; border-radius:12px; padding:24px; width:90%; max-width:700px; max-height:80vh; display:flex; flex-direction:column;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
              <h3 style="margin:0; font-size:18px; font-weight:700;">📝 Sửa HTML nhúng</h3>
              <button type="button" class="close-btn" style="background:none; border:none; font-size:24px; cursor:pointer;">&times;</button>
            </div>
            <div style="margin-bottom:8px; font-size:12px; color:#6b7280;">
              ${sel.src ? '📁 File: ' + sel.src : '📝 HTML inline'}
            </div>
            <textarea class="html-input" style="flex:1; min-height:300px; padding:12px; border:1px solid #d1d5db; border-radius:8px; font-family:monospace; font-size:13px; resize:vertical;">${currentHtml.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</textarea>
            <div style="display:flex; gap:12px; justify-content:flex-end; margin-top:16px;">
              <button type="button" class="cancel-btn" style="padding:10px 20px; background:#f1f5f9; border:1px solid #d1d5db; border-radius:8px; cursor:pointer;">Hủy</button>
              <button type="button" class="save-btn" style="padding:10px 20px; background:#3b82f6; color:#fff; border:none; border-radius:8px; cursor:pointer; font-weight:600;">💾 Lưu file</button>
            </div>
          </div>
        `;
        document.body.appendChild(overlay);

        const close = () => overlay.remove();
        overlay.querySelector('.close-btn').onclick = close;
        overlay.querySelector('.cancel-btn').onclick = close;
        overlay.onclick = (e) => { if (e.target === overlay) close(); };

        overlay.querySelector('.save-btn').onclick = async () => {
          const textarea = overlay.querySelector('.html-input');
          const newHtml = textarea.value;
          
          if (!newHtml.trim()) {
            alert('HTML không được để trống');
            return;
          }

          // Upload HTML as file
          if (typeof ctx.onRequestUploadBlob === 'function') {
            try {
              const saveBtn = overlay.querySelector('.save-btn');
              saveBtn.textContent = '⏳ Đang lưu...';
              saveBtn.disabled = true;
              
              const htmlBlob = new Blob([newHtml], { type: 'text/html' });
              const oldUrl = sel.src && sel.src.endsWith('.html') ? sel.src : '';
              const uploadedUrl = await ctx.onRequestUploadBlob({
                blob: htmlBlob,
                filename: `embed_${Date.now()}.html`,
                oldUrl: oldUrl,
                kind: 'html'
              });
              
              if (uploadedUrl) {
                sel.src = uploadedUrl;
                sel.html = ''; // Clear inline HTML, use file
                if (typeof ctx.notifyUiChanged === 'function') ctx.notifyUiChanged();
                close();
              } else {
                alert('Lưu thất bại');
                saveBtn.textContent = '💾 Lưu file';
                saveBtn.disabled = false;
              }
            } catch (err) {
              console.error('Save error:', err);
              alert('Lưu thất bại: ' + (err.message || err));
            }
          } else {
            // Fallback: save inline
            sel.html = newHtml;
            sel.src = '';
            if (typeof ctx.notifyUiChanged === 'function') ctx.notifyUiChanged();
            close();
          }
        };
      });
      
      host.appendChild(btn);
    }
  });

  // Refresh button
  S.registerEditorTool({
    id: 'context.embed-refresh',
    row: 2,
    group: 'Embed',
    order: 20,
    visible: ({ selection }) => {
      return selection && selection.normType === 'embed';
    },
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Tải lại', label: '🔄', iconSvg: '' });
      btn.style.minWidth = '36px';
      
      btn.addEventListener('click', () => {
        const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
        const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
        if (sel && sel.type === 'embed') {
          if (sel.src) {
            // Add cache buster for URL
            const sep = sel.src.includes('?') ? '&' : '?';
            sel.src = sel.src.split('&_t=')[0].split('?_t=')[0] + sep + '_t=' + Date.now();
          }
          // Force re-render
          if (typeof ctx.notifyUiChanged === 'function') ctx.notifyUiChanged();
        }
      });
      
      host.appendChild(btn);
    }
  });

  // Open office file button
  S.registerEditorTool({
    id: 'context.embed-open-office',
    row: 2,
    group: 'Embed',
    order: 25,
    visible: ({ selection }) => {
      if (!selection || selection.normType !== 'embed') return false;
      const list = selection.list || [];
      const sel = list.length === 1 ? list[0] : null;
      return sel && sel.officeFile && sel.src;
    },
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Mở file', label: '🔗 Mở file', iconSvg: '' });
      btn.addEventListener('click', () => {
        const list = (typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [];
        const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
        if (sel && sel.src) {
          window.open(sel.src, '_blank');
        }
      });
      host.appendChild(btn);
    }
  });
})();
