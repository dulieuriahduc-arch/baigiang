(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9l-3 3 3 3"/><path d="M15 9l3 3-3 3"/></svg>';

  // Modal để nhập URL hoặc embed code
  function showEmbedModal(onSubmit, opts) {
    const initial = (opts && typeof opts === 'object') ? opts : {};
    const existingBg = initial.backgroundEmbed && typeof initial.backgroundEmbed === 'object'
      ? initial.backgroundEmbed
      : null;
    // Remove existing modal
    const old = document.getElementById('sli-embed-modal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'sli-embed-modal';
    overlay.style.cssText = 'position:fixed; inset:0; z-index:99999; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center;';

    const modal = document.createElement('div');
    modal.style.cssText = 'background:#fff; border-radius:12px; padding:24px; width:90%; max-width:560px; box-shadow:0 8px 32px rgba(0,0,0,0.2);';
    modal.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
        <h3 style="margin:0; font-size:18px; font-weight:700; color:#1e40af;">🌐 Nhúng trang web / Embed</h3>
        <button type="button" id="sli-embed-close" style="background:none; border:none; font-size:24px; cursor:pointer; color:#64748b;">&times;</button>
      </div>
      
      <div style="margin-bottom:16px;">
        <label style="display:block; font-weight:600; margin-bottom:6px; color:#374151;">Chọn loại:</label>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="radio" name="embedType" value="url" checked> URL trang web
          </label>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="radio" name="embedType" value="code"> Mã nhúng (embed code)
          </label>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="radio" name="embedType" value="local"> File HTML offline
          </label>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="radio" name="embedType" value="office"> File Office / PDF
          </label>
        </div>
      </div>
      
      <div id="sli-embed-url-section">
        <label style="display:block; font-weight:600; margin-bottom:6px; color:#374151;">URL trang web:</label>
        <input type="text" id="sli-embed-url" placeholder="https://example.com hoặc /path/to/local.html" 
          style="width:100%; padding:10px 12px; border:1px solid #d1d5db; border-radius:8px; font-size:14px; box-sizing:border-box;">
        <div style="margin-top:8px; font-size:12px; color:#6b7280;">
          💡 Hỗ trợ: YouTube, Vimeo, Google Forms, Canva, Genially, Padlet, Mentimeter, Kahoot, Quizizz, ...
        </div>
      </div>
      
      <div id="sli-embed-code-section" style="display:none;">
        <label style="display:block; font-weight:600; margin-bottom:6px; color:#374151;">Mã nhúng:</label>
        <textarea id="sli-embed-code" rows="5" placeholder="<iframe src=&quot;...&quot;></iframe>" 
          style="width:100%; padding:10px 12px; border:1px solid #d1d5db; border-radius:8px; font-size:13px; font-family:monospace; resize:vertical; box-sizing:border-box;"></textarea>
      </div>
      
      <div id="sli-embed-local-section" style="display:none;">
        <label style="display:block; font-weight:600; margin-bottom:6px; color:#374151;">Chọn file HTML:</label>
        <input type="file" id="sli-embed-file" accept=".html,.htm" style="display:block; margin-bottom:8px;">
        <div style="font-size:12px; color:#6b7280;">
          📁 File HTML sẽ được upload và nhúng offline
        </div>
      </div>
      
      <div id="sli-embed-office-section" style="display:none;">
        <label style="display:block; font-weight:600; margin-bottom:6px; color:#374151;">Chọn file Office / PDF:</label>
        <input type="file" id="sli-embed-office-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" style="display:block; margin-bottom:8px;">
        <div style="font-size:12px; color:#6b7280;">
          📎 Hỗ trợ: PDF, Word (.doc, .docx), Excel (.xls, .xlsx), PowerPoint (.ppt, .pptx)<br>
          PDF sẽ mở trực tiếp trong trình duyệt. File Office sẽ mở bằng ứng dụng mặc định.
        </div>
      </div>
      
      <div style="margin-top:16px;">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; color:#374151; cursor:pointer; margin-bottom:8px;">
          <input type="checkbox" id="sli-embed-as-bg"> Đặt làm nền trang chiếu
        </label>
        <div id="sli-embed-bg-tools" style="display:${existingBg ? 'flex' : 'none'}; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
          <button type="button" id="sli-embed-load-bg" style="padding:6px 10px; background:#eef2ff; border:1px solid #c7d2fe; border-radius:6px; cursor:pointer; color:#3730a3; font-weight:600;">Nạp nền hiện tại để sửa</button>
          <button type="button" id="sli-embed-remove-bg" style="padding:6px 10px; background:#fef2f2; border:1px solid #fecaca; border-radius:6px; cursor:pointer; color:#b91c1c; font-weight:600;">Xóa nền embed khỏi trang</button>
        </div>
        <label style="display:block; font-weight:600; margin-bottom:6px; color:#374151;">Kích thước:</label>
        <div style="display:flex; gap:12px; align-items:center;">
          <input type="number" id="sli-embed-w" value="800" min="100" max="1920" style="width:80px; padding:8px; border:1px solid #d1d5db; border-radius:6px;"> × 
          <input type="number" id="sli-embed-h" value="500" min="100" max="1080" style="width:80px; padding:8px; border:1px solid #d1d5db; border-radius:6px;"> px
          <button type="button" id="sli-embed-fullscreen" style="padding:6px 12px; background:#f1f5f9; border:1px solid #d1d5db; border-radius:6px; cursor:pointer;">📐 Full HD</button>
        </div>
      </div>
      
      <div style="display:flex; gap:12px; justify-content:flex-end; margin-top:20px;">
        <button type="button" id="sli-embed-cancel" style="padding:10px 20px; background:#f1f5f9; border:1px solid #d1d5db; border-radius:8px; cursor:pointer; font-weight:500;">Hủy</button>
        <button type="button" id="sli-embed-submit" style="padding:10px 20px; background:#3b82f6; color:#fff; border:none; border-radius:8px; cursor:pointer; font-weight:600;">Nhúng</button>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    // Event handlers
    const closeModal = () => overlay.remove();
    overlay.querySelector('#sli-embed-close').onclick = closeModal;
    overlay.querySelector('#sli-embed-cancel').onclick = closeModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };

    // Toggle sections based on type
    const radios = overlay.querySelectorAll('input[name="embedType"]');
    const urlSection = overlay.querySelector('#sli-embed-url-section');
    const codeSection = overlay.querySelector('#sli-embed-code-section');
    const localSection = overlay.querySelector('#sli-embed-local-section');
    const officeSection = overlay.querySelector('#sli-embed-office-section');
    
    radios.forEach(r => {
      r.onchange = () => {
        const val = overlay.querySelector('input[name="embedType"]:checked').value;
        urlSection.style.display = val === 'url' ? 'block' : 'none';
        codeSection.style.display = val === 'code' ? 'block' : 'none';
        localSection.style.display = val === 'local' ? 'block' : 'none';
        officeSection.style.display = val === 'office' ? 'block' : 'none';
      };
    });

    function fillFormFromEmbed(embedEl) {
      if (!embedEl || typeof embedEl !== 'object') return;
      const src = String(embedEl.src || '').trim();
      const html = String(embedEl.html || '').trim();
      const isHtml = !!html;
      const type = isHtml ? 'code' : 'url';
      const radio = overlay.querySelector(`input[name="embedType"][value="${type}"]`);
      if (radio) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change'));
      }
      if (isHtml) {
        const codeInput = overlay.querySelector('#sli-embed-code');
        if (codeInput) codeInput.value = html;
      } else {
        const urlInput = overlay.querySelector('#sli-embed-url');
        if (urlInput) urlInput.value = src;
      }
      const wInput = overlay.querySelector('#sli-embed-w');
      const hInput = overlay.querySelector('#sli-embed-h');
      if (wInput) wInput.value = String(Number(embedEl.w) || 800);
      if (hInput) hInput.value = String(Number(embedEl.h) || 500);
      const bgInput = overlay.querySelector('#sli-embed-as-bg');
      if (bgInput) bgInput.checked = true;
    }

    if (existingBg) {
      const loadBgBtn = overlay.querySelector('#sli-embed-load-bg');
      const removeBgBtn = overlay.querySelector('#sli-embed-remove-bg');
      if (loadBgBtn) {
        loadBgBtn.onclick = () => {
          fillFormFromEmbed(existingBg);
        };
      }
      if (removeBgBtn) {
        removeBgBtn.onclick = () => {
          closeModal();
          if (typeof onSubmit === 'function') onSubmit({ action: 'removeBackgroundEmbed' });
        };
      }
    }

    // Full HD button
    overlay.querySelector('#sli-embed-fullscreen').onclick = () => {
      overlay.querySelector('#sli-embed-w').value = 1800;
      overlay.querySelector('#sli-embed-h').value = 980;
    };

    // Submit
    overlay.querySelector('#sli-embed-submit').onclick = () => {
      const type = overlay.querySelector('input[name="embedType"]:checked').value;
      const w = parseInt(overlay.querySelector('#sli-embed-w').value) || 800;
      const h = parseInt(overlay.querySelector('#sli-embed-h').value) || 500;
      const asBackground = !!(overlay.querySelector('#sli-embed-as-bg') && overlay.querySelector('#sli-embed-as-bg').checked);
      
      let result = null;
      
      if (type === 'url') {
        const url = overlay.querySelector('#sli-embed-url').value.trim();
        if (!url) {
          alert('Vui lòng nhập URL');
          return;
        }
        result = { type: 'url', url, w, h, asBackground };
      } else if (type === 'code') {
        const code = overlay.querySelector('#sli-embed-code').value.trim();
        if (!code) {
          alert('Vui lòng nhập mã nhúng hoặc HTML');
          return;
        }
        // Check if it's ONLY a simple iframe tag (no other HTML content)
        // If it has more content (like <html>, <body>, scripts, styles), treat as full HTML
        const isSimpleIframe = /^\s*<iframe[^>]+><\/iframe>\s*$/i.test(code);
        const srcMatch = code.match(/<iframe[^>]+src=["']([^"']+)["']/i);
        if (isSimpleIframe && srcMatch) {
          // Only single iframe tag - extract URL for embed
          result = { type: 'url', url: srcMatch[1], w, h, asBackground };
        } else {
          // Full HTML content or complex embed code - store as html
          result = { type: 'html', html: code, w, h, asBackground };
        }
      } else if (type === 'local') {
        const fileInput = overlay.querySelector('#sli-embed-file');
        const file = fileInput.files && fileInput.files[0];
        if (!file) {
          alert('Vui lòng chọn file HTML');
          return;
        }
        result = { type: 'file', file, w, h, asBackground };
      } else if (type === 'office') {
        const fileInput = overlay.querySelector('#sli-embed-office-file');
        const file = fileInput.files && fileInput.files[0];
        if (!file) {
          alert('Vui lòng chọn file Office / PDF');
          return;
        }
        result = { type: 'office', file, w, h, asBackground };
      }
      
      closeModal();
      if (result && typeof onSubmit === 'function') onSubmit(result);
    };

    // Focus first input
    setTimeout(() => {
      const urlInput = overlay.querySelector('#sli-embed-url');
      if (urlInput) urlInput.focus();
    }, 100);
  }

  // Parse embed code để lấy thông tin
  function parseEmbedUrl(url) {
    const u = String(url || '').trim();
    if (!u) return null;
    
    // YouTube
    if (/youtube\.com|youtu\.be/i.test(u)) {
      let videoId = '';
      const match1 = u.match(/[?&]v=([^&]+)/);
      const match2 = u.match(/youtu\.be\/([^?&]+)/);
      const match3 = u.match(/embed\/([^?&]+)/);
      videoId = (match1 && match1[1]) || (match2 && match2[1]) || (match3 && match3[1]) || '';
      if (videoId) {
        return { platform: 'youtube', embedUrl: `https://www.youtube.com/embed/${videoId}` };
      }
    }
    
    // Vimeo
    if (/vimeo\.com/i.test(u)) {
      const match = u.match(/vimeo\.com\/(\d+)/);
      if (match) {
        return { platform: 'vimeo', embedUrl: `https://player.vimeo.com/video/${match[1]}` };
      }
    }
    
    // Google Forms/Docs/Slides
    if (/docs\.google\.com|forms\.google\.com/i.test(u)) {
      return { platform: 'google', embedUrl: u.replace('/edit', '/preview').replace('/viewform', '/viewform?embedded=true') };
    }
    
    // Canva
    if (/canva\.com/i.test(u)) {
      return { platform: 'canva', embedUrl: u.includes('/embed') ? u : u.replace('/design/', '/design/embed/') };
    }
    
    // Genially
    if (/genial\.ly|genially/i.test(u)) {
      return { platform: 'genially', embedUrl: u };
    }
    
    // Padlet
    if (/padlet\.com/i.test(u)) {
      return { platform: 'padlet', embedUrl: u.includes('/embed') ? u : u + '/embed' };
    }
    
    // Default: use as-is
    return { platform: 'web', embedUrl: u };
  }

  S.registerEditorTool({
    id: 'insert.embed',
    row: 1,
    group: 'Insert',
    order: 45,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({ title: 'Nhúng web / Embed', label: 'Embed', iconSvg: ICON });
      
      btn.addEventListener('click', () => {
        if (!ctx || typeof ctx.add !== 'function') return;

        const getBackgroundEmbed = () => {
          const els = Array.isArray(ctx?.design?.elements) ? ctx.design.elements : [];
          return els.find((el) => el && el.type === 'embed' && el.style && el.style._pageBgMedia) || null;
        };

        const removeBackgroundEmbed = () => {
          if (!Array.isArray(ctx?.design?.elements)) return false;
          const before = ctx.design.elements.length;
          ctx.design.elements = ctx.design.elements.filter((el) => !(el && el.type === 'embed' && el.style && el.style._pageBgMedia));
          return ctx.design.elements.length !== before;
        };

        showEmbedModal(async (data) => {
          if (!data) return;
          if (data.action === 'removeBackgroundEmbed') {
            if (removeBackgroundEmbed() && typeof ctx.notifyUiChanged === 'function') {
              ctx.notifyUiChanged();
            }
            return;
          }
          
          const { w, h } = data;
          
          let embedOpts = { w, h, asPageBackground: !!data.asBackground };
          
          if (data.type === 'url') {
            const parsed = parseEmbedUrl(data.url);
            embedOpts.src = parsed ? parsed.embedUrl : data.url;
          } else if (data.type === 'html') {
            // Store HTML inline directly - simpler and more reliable
            embedOpts.html = data.html;
          } else if (data.type === 'file') {
            // Upload file
            if (typeof ctx.onRequestUploadBlob === 'function') {
              try {
                btn.title = 'Đang upload...';
                ctx.setDisabled(btn, true);
                
                const uploadedUrl = await ctx.onRequestUploadBlob({
                  blob: data.file,
                  filename: String(data.file.name || `embed_${Date.now()}.html`),
                  oldUrl: '',
                  kind: 'html'
                });
                
                if (uploadedUrl) {
                  embedOpts.src = uploadedUrl;
                } else {
                  alert('Upload thất bại');
                  return;
                }
              } catch (err) {
                console.error('Upload error:', err);
                alert('Upload thất bại: ' + (err.message || err));
                return;
              } finally {
                btn.title = 'Nhúng web / Embed';
                ctx.setDisabled(btn, false);
              }
            } else {
              // Fallback: read file content as HTML
              const reader = new FileReader();
              reader.onload = (e) => {
                embedOpts.html = e.target.result;
                if (embedOpts.asPageBackground) removeBackgroundEmbed();
                ctx.add('embed', embedOpts);
              };
              reader.readAsText(data.file);
              return;
            }
          } else if (data.type === 'office') {
            // Upload office file
            if (typeof ctx.onRequestUploadBlob === 'function') {
              try {
                btn.title = 'Đang upload...';
                ctx.setDisabled(btn, true);
                const fileName = String(data.file.name || `file_${Date.now()}`);
                const uploadedUrl = await ctx.onRequestUploadBlob({
                  blob: data.file,
                  filename: fileName,
                  oldUrl: '',
                  kind: 'office'
                });
                if (uploadedUrl) {
                  embedOpts.src = uploadedUrl;
                  embedOpts.officeFile = true;
                  embedOpts.fileName = fileName;
                } else {
                  alert('Upload thất bại');
                  return;
                }
              } catch (err) {
                console.error('Upload error:', err);
                alert('Upload thất bại: ' + (err.message || err));
                return;
              } finally {
                btn.title = 'Nhúng web / Embed';
                ctx.setDisabled(btn, false);
              }
            }
          }
          
          if (embedOpts.asPageBackground) removeBackgroundEmbed();
          // Add embed element
          ctx.add('embed', embedOpts);
        }, { backgroundEmbed: getBackgroundEmbed() });
      });
      
      host.appendChild(btn);
    }
  });
})();
