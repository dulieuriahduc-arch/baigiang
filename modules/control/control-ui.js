(function () {
  // Escape HTML helper
  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Normalize options from various formats
  function normalizeOptions(opts) {
    if (!opts) return [];
    if (Array.isArray(opts)) return opts.map(o => (typeof o === 'object' && o !== null) ? (o.text || o.label || '') : String(o));
    if (typeof opts === 'string') return opts.split('\n').map(s => s.trim()).filter(Boolean);
    return [];
  }

  // Render media from URL
  function renderMediaHtml(url, maxWidth) {
    if (!url) return '';
    const u = String(url).trim();
    const w = maxWidth || 400;
    if (/\.(mp4|webm|mov)(\?|$)/i.test(u)) {
      return `<video src="${u}" controls style="max-width:${w}px; max-height:300px; border-radius:8px;"></video>`;
    }
    if (/\.(mp3|wav|ogg)(\?|$)/i.test(u)) {
      return `<audio src="${u}" controls style="max-width:${w}px;"></audio>`;
    }
    if (/youtube\.com|youtu\.be/i.test(u)) {
      const vid = u.match(/(?:v=|youtu\.be\/)([^&?]+)/)?.[1];
      if (vid) return `<iframe width="${w}" height="${Math.round(w*9/16)}" src="https://www.youtube.com/embed/${vid}" frameborder="0" allowfullscreen style="border-radius:8px;"></iframe>`;
    }
    return `<img src="${u}" style="max-width:${w}px; max-height:300px; border-radius:8px; object-fit:contain;">`;
  }

  function renderSlidePreview(host, slide, index, total) {
    if (!host || !slide) return;
    const counter = document.getElementById('controlSlideCounter');
    if (counter) counter.textContent = `${index} / ${total}`;

    // Default styling
    host.style.cssText = 'position:absolute; inset:0; background:#fff; border-radius:12px; overflow:auto; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px;';

    // Title slide (string)
    if (typeof slide === 'string') {
      host.innerHTML = `
        <div style="font-size:clamp(20px,4vw,32px); font-weight:800; color:#0f172a; text-align:center;">${escapeHtml(slide)}</div>
        <div style="margin-top:16px; font-size:14px; color:#64748b;">📍 Slide tiêu đề</div>
      `;
      return;
    }

    // Parse design if it's a string
    let design = slide.design;
    if (design && typeof design === 'string') {
      try { design = JSON.parse(design); } catch (_) { design = null; }
    }
    
    console.log('[control-ui] renderSlidePreview:', { type: slide.type, hasDesign: !!design, slideInfor: !!window.SlideInfor, slideInforPresent: !!window.SlideInforPresent });

    // SlideInfor / MasterInfor
    if ((slide.type === 'info' || slide.type === 'masterinfor') && design) {
      host.style.cssText = 'position:absolute; inset:0; background:#0b1220; border-radius:12px; overflow:hidden;';
      const hostId = `controlSliHost`;
      host.innerHTML = `<div id="${hostId}" style="position:absolute; inset:0;"></div>`;
      // Use requestAnimationFrame + setTimeout to ensure DOM is ready and modules are loaded
      requestAnimationFrame(() => {
        setTimeout(() => {
          const h = document.getElementById(hostId);
          if (!h) {
            console.warn('[control-ui] Host element not found:', hostId);
            return;
          }
          console.log('[control-ui] Rendering SlideInfor into host:', { hostId, designType: typeof design, SlideInfor: !!window.SlideInfor, SlideInforPresent: !!window.SlideInforPresent });
          try {
            if (window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function') {
              window.SlideInforPresent.renderIntoHost(h, design, { mode: 'teacher', slideNumber: index });
              console.log('[control-ui] Rendered with SlideInforPresent, host innerHTML length:', h.innerHTML.length, 'stage:', !!h.querySelector('.sli-stage'), 'hostSize:', h.offsetWidth + 'x' + h.offsetHeight);
            } else if (window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
              window.SlideInfor.renderInto(h, design, { mode: 'preview', slideNumber: index });
              console.log('[control-ui] Rendered with SlideInfor');
            } else {
              console.warn('[control-ui] No SlideInfor module available');
              h.innerHTML = '<div style="color:#94a3b8; padding:16px;">Chưa tải SlideInfor</div>';
            }
          } catch (e) {
            console.error('[control-ui] SlideInfor render error:', e);
            h.innerHTML = '<div style="color:#94a3b8; padding:16px;">Không thể render SlideInfor</div>';
          }
        }, 100);
      });
      return;
    }

    // Build content for question types
    let mediaBlock = slide.url ? renderMediaHtml(slide.url, 320) : '';
    let contentBlock = '';
    const typeLabel = {
      'choice': '🔘 Chọn 1 đáp án',
      'multiple': '☑️ Chọn nhiều đáp án',
      'boolean': '✅ Đúng/Sai',
      'fill': '✏️ Điền từ',
      'fillkeotha': '✏️ Kéo thả điền từ',
      'sort': '🔢 Sắp xếp',
      'sapxepcau': '📝 Sắp xếp câu',
      'ghepnoi': '🔗 Ghép nối',
      'ghephinh': '🖼️ Ghép hình',
      'master': '🏆 Master',
      'quantam': '💬 Quan tâm',
      'binhchonsao': '⭐ Bình chọn sao',
      'mindmap': '🗺️ Mindmap',
      'peergrade': '👥 Peer Grade',
      'mastermedia': '🎬 Master Media',
      'essay': '✍️ Bài viết',
      'upload': '📤 Nộp bài'
    };

    // Choice question
    if (slide.type === 'choice') {
      const opts = normalizeOptions(slide.options);
      contentBlock = `<div style="display:flex; flex-direction:column; gap:8px; width:100%; max-width:400px;">
        ${opts.map((o, i) => `<div style="background:#f1f5f9; color:#0f172a; padding:10px 14px; border-radius:8px; font-size:14px;">
          <span style="font-weight:700; color:#0f172a; margin-right:8px;">${String.fromCharCode(65+i)}.</span>${escapeHtml(o)}
        </div>`).join('')}
      </div>`;
    }
    // Multiple choice
    else if (slide.type === 'multiple') {
      const opts = normalizeOptions(slide.options);
      contentBlock = `<div style="display:flex; flex-direction:column; gap:8px; width:100%; max-width:400px;">
        ${opts.map((o, i) => `<div style="background:#f1f5f9; color:#0f172a; padding:10px 14px; border-radius:8px; font-size:14px;">
          <span style="font-weight:700; color:#0f172a; margin-right:8px;">☐</span>${escapeHtml(o)}
        </div>`).join('')}
      </div>`;
    }
    // Boolean
    else if (slide.type === 'boolean') {
      contentBlock = `<div style="display:flex; gap:16px; justify-content:center;">
        <div style="background:#dcfce7; padding:16px 32px; border-radius:12px; font-weight:700; color:#16a34a;">✅ Đúng</div>
        <div style="background:#fef2f2; padding:16px 32px; border-radius:12px; font-weight:700; color:#dc2626;">❌ Sai</div>
      </div>`;
    }
    // Fill
    else if (slide.type === 'fill') {
      const text = String(slide.text || '');
      const displayed = text.replace(/_/g, '<span style="display:inline-block; width:80px; border-bottom:2px solid #3b82f6; margin:0 4px;"></span>');
      contentBlock = `<div style="font-size:16px; line-height:1.8; color:#0f172a;">${displayed}</div>`;
    }
    // Fill kéo thả
    else if (slide.type === 'fillkeotha') {
      const text = String(slide.text || '');
      const displayed = text.replace(/_/g, '<span style="display:inline-block; width:80px; border-bottom:2px dashed #f59e0b; margin:0 4px;"></span>');
      const opts = normalizeOptions(slide.options);
      contentBlock = `
        <div style="font-size:16px; line-height:1.8; margin-bottom:12px; color:#0f172a;">${displayed}</div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center;">
          ${opts.map(o => `<div style="background:#fef3c7; padding:8px 14px; border-radius:8px; font-size:13px; color:#92400e;">${escapeHtml(o)}</div>`).join('')}
        </div>`;
    }
    // Sort
    else if (slide.type === 'sort') {
      const opts = normalizeOptions(slide.options || slide.answer);
      contentBlock = `<div style="display:flex; flex-direction:column; gap:6px; width:100%; max-width:400px;">
        ${opts.map((o, i) => `<div style="background:#fef3c7; color:#92400e; padding:10px 14px; border-radius:8px; font-size:14px; display:flex; align-items:center; gap:8px;">
          <span style="font-weight:700; color:#d97706;">${i+1}.</span>${escapeHtml(o)}
        </div>`).join('')}
      </div>`;
    }
    // Sắp xếp câu
    else if (slide.type === 'sapxepcau') {
      let sentence = '';
      if (typeof slide.answer === 'string') sentence = slide.answer.trim();
      else if (Array.isArray(slide.answer)) sentence = slide.answer.join(' ').trim();
      const words = sentence.includes('/') ? sentence.split(/\s*\/\s*/).filter(Boolean) : sentence.split(/\s+/).filter(Boolean);
      contentBlock = `<div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center;">
        ${words.map(w => `<div style="background:#e0e7ff; padding:8px 14px; border-radius:8px; font-size:14px; color:#4338ca;">${escapeHtml(w)}</div>`).join('')}
      </div>`;
    }
    // Ghép nối
    else if (slide.type === 'ghepnoi') {
      let leftArr = Array.isArray(slide.left) ? slide.left : [];
      let rightArr = Array.isArray(slide.right) ? slide.right : [];
      if (!leftArr.length && Array.isArray(slide.answer)) {
        leftArr = slide.answer.map(p => String(p).split('_')[0].trim()).filter(Boolean);
        rightArr = slide.answer.map(p => String(p).split('_').slice(1).join('_').trim()).filter(Boolean);
      }
      contentBlock = `<div style="display:flex; gap:20px; justify-content:center; width:100%;">
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${leftArr.map((l, i) => `<div style="background:#dbeafe; color:#1e40af; padding:8px 14px; border-radius:8px; font-size:13px;"><strong>${i+1}.</strong> ${escapeHtml(l)}</div>`).join('')}
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${rightArr.map((r, i) => `<div style="background:#fce7f3; color:#9d174d; padding:8px 14px; border-radius:8px; font-size:13px;"><strong>${String.fromCharCode(65+i)}.</strong> ${escapeHtml(r)}</div>`).join('')}
        </div>
      </div>`;
    }
    // Ghép hình
    else if (slide.type === 'ghephinh') {
      const pairs = normalizeOptions(slide.answer);
      const images = [];
      const texts = [];
      pairs.forEach(p => {
        const idx = String(p).indexOf('_');
        if (idx > 0) {
          texts.push(String(p).substring(0, idx).trim());
          images.push(String(p).substring(idx + 1).trim());
        }
      });
      contentBlock = `<div style="display:flex; gap:20px; justify-content:center; width:100%;">
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${images.map((url, i) => `<div style="background:#f0fdf4; padding:6px; border-radius:8px;"><img src="${escapeHtml(url)}" style="max-width:80px; max-height:60px; border-radius:6px;"></div>`).join('')}
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${texts.map((t, i) => `<div style="background:#fce7f3; color:#9d174d; padding:8px 14px; border-radius:8px; font-size:13px;">${escapeHtml(t)}</div>`).join('')}
        </div>
      </div>`;
    }
    // Master
    else if (slide.type === 'master') {
      const childCount = Array.isArray(slide.children) ? slide.children.length : 0;
      const gameType = slide.gameType || 'race';
      const gameLabel = gameType === 'race' ? '🏃 Đua tranh' : (gameType === 'climb' ? '🧗 Leo núi' : gameType);
      contentBlock = `<div style="background:linear-gradient(135deg,#8b5cf6,#6366f1); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">🏆 MASTER</div>
        <div style="margin-top:8px; font-size:14px;">${childCount} câu hỏi con</div>
        <div style="margin-top:4px; font-size:12px; opacity:0.85;">${gameLabel}</div>
      </div>`;
    }
    // Master Media
    else if (slide.type === 'mastermedia') {
      contentBlock = `<div style="background:linear-gradient(135deg,#ec4899,#8b5cf6); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">🎬 MASTER MEDIA</div>
        <div style="margin-top:8px; font-size:13px;">Điểm dừng trong video</div>
      </div>`;
    }
    // Quan tâm (wordcloud)
    else if (slide.type === 'quantam') {
      contentBlock = `<div style="background:linear-gradient(135deg,#06b6d4,#3b82f6); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">☁️ QUAN TÂM</div>
        <div style="margin-top:8px; font-size:13px;">Học sinh gửi từ khóa</div>
      </div>`;
    }
    // Bình chọn sao
    else if (slide.type === 'binhchonsao') {
      const maxStars = Number(slide.maxStars) || 5;
      contentBlock = `<div style="background:linear-gradient(135deg,#f59e0b,#eab308); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">⭐ BÌNH CHỌN SAO</div>
        <div style="margin-top:8px; font-size:13px;">Tối đa: ${maxStars} sao</div>
      </div>`;
    }
    // Essay
    else if (slide.type === 'essay') {
      contentBlock = `<div style="background:linear-gradient(135deg,#f59e0b,#d97706); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">✍️ BÀI VIẾT</div>
        <div style="margin-top:8px; font-size:13px;">Học sinh viết bài</div>
      </div>`;
    }
    // Upload
    else if (slide.type === 'upload') {
      contentBlock = `<div style="background:linear-gradient(135deg,#3b82f6,#1d4ed8); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">📤 NỘP BÀI</div>
        <div style="margin-top:8px; font-size:13px;">Học sinh tải file</div>
      </div>`;
    }
    // Mindmap - try to render actual mindmap
    else if (slide.type === 'mindmap') {
      // Check if mindmap data exists
      const mindmapData = slide.mindmap || slide.mindmapData;
      if (mindmapData && window.MindmapInteractive && typeof window.MindmapInteractive.renderPreview === 'function') {
        const hostId = 'controlMindmapHost';
        host.style.cssText = 'width:100%; height:100%; background:#fff; border-radius:12px; overflow:hidden;';
        host.innerHTML = `<div id="${hostId}" style="width:100%; height:100%;"></div>`;
        setTimeout(() => {
          const h = document.getElementById(hostId);
          if (h) {
            try {
              window.MindmapInteractive.renderPreview(h, mindmapData);
            } catch (e) {
              console.error('[control-ui] Mindmap render error:', e);
              h.innerHTML = '<div style="padding:16px; text-align:center;"><div style="font-size:32px;">🗺️</div><div style="color:#64748b;">Mindmap</div></div>';
            }
          }
        }, 50);
        return;
      }
      // Fallback to placeholder
      contentBlock = `<div style="background:linear-gradient(135deg,#10b981,#059669); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">🗺️ MINDMAP</div>
        <div style="margin-top:8px; font-size:13px;">Bản đồ tư duy</div>
      </div>`;
    }
    // Peergrade
    else if (slide.type === 'peergrade') {
      contentBlock = `<div style="background:linear-gradient(135deg,#6366f1,#4f46e5); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">👥 PEER GRADE</div>
        <div style="margin-top:8px; font-size:13px;">Học sinh chấm điểm lẫn nhau</div>
      </div>`;
    }
    // Rubric
    else if (slide.type === 'rubric') {
      contentBlock = `<div style="background:linear-gradient(135deg,#8b5cf6,#7c3aed); color:#fff; padding:20px 30px; border-radius:14px; text-align:center;">
        <div style="font-size:24px; font-weight:800;">📋 RUBRIC</div>
        <div style="margin-top:8px; font-size:13px;">Tiêu chí đánh giá</div>
      </div>`;
    }

    // Render final layout
    const title = escapeHtml(slide.text || slide.title || '');
    const label = typeLabel[slide.type] || slide.type || 'Slide';

    host.innerHTML = `
      <div style="font-size:12px; color:#94a3b8; margin-bottom:8px;">${label}</div>
      ${title ? `<div style="font-size:18px; font-weight:700; color:#0f172a; text-align:center; margin-bottom:12px;">${title}</div>` : ''}
      ${mediaBlock ? `<div style="margin-bottom:12px;">${mediaBlock}</div>` : ''}
      ${contentBlock}
    `;
  }

  function showStatus(msg) {
    const el = document.getElementById('controlStatus');
    if (el) el.textContent = msg || '';
  }

  function initUI() {
    const prevBtn = document.getElementById('controlPrev');
    const nextBtn = document.getElementById('controlNext');
    const revealBtn = document.getElementById('controlReveal');
    const camBtn = document.getElementById('controlCamera');
    const previewHost = document.getElementById('controlPreview');
    const camModal = document.getElementById('controlCameraModal');
    const camCancel = document.getElementById('controlCameraCancel');
    const camPick = document.getElementById('controlCameraPick');
    const targetType = document.getElementById('controlTargetType');
    const targetSelect = document.getElementById('controlTargetSelect');

    if (prevBtn) prevBtn.addEventListener('click', () => window.ControlCore.navigate(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => window.ControlCore.navigate(1));
    if (revealBtn) revealBtn.addEventListener('click', () => window.ControlCore.revealAnswer());

    const updateTargetOptions = () => {
      if (!targetSelect) return;
      const roster = window.ControlCore.getRoster();
      const hasGroups = !!(roster && Array.isArray(roster.groups) && roster.groups.length);
      if (targetType) {
        const groupOpt = targetType.querySelector('option[value="group"]');
        if (groupOpt) groupOpt.disabled = !hasGroups;
        if (!hasGroups && targetType.value === 'group') targetType.value = 'student';
      }
      const type = targetType ? targetType.value : 'student';
      const items = [];

      if (type === 'group' && roster && Array.isArray(roster.groups) && roster.groups.length) {
        roster.groups.forEach(g => items.push({ value: g.name, label: g.name }));
      } else if (roster && Array.isArray(roster.roster)) {
        roster.roster.forEach(r => items.push({ value: r.name, label: r.name }));
      }

      if (!items.length) {
        targetSelect.innerHTML = '<option value="">Không có danh sách</option>';
      } else {
        targetSelect.innerHTML = items.map(i => `<option value="${i.value}">${i.label}</option>`).join('');
      }
    };

    if (targetType) targetType.addEventListener('change', updateTargetOptions);

    if (camBtn) {
      camBtn.addEventListener('click', async () => {
        updateTargetOptions();
        if (camModal) camModal.classList.add('show');
      });
    }
    if (camCancel && camModal) {
      camCancel.addEventListener('click', () => camModal.classList.remove('show'));
    }
    if (camPick) {
      camPick.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*,video/*';
        input.capture = 'environment';
        input.onchange = async () => {
          const file = input.files && input.files[0];
          if (!file) return;
          const type = targetType ? targetType.value : 'student';
          const name = targetSelect ? String(targetSelect.value || '') : '';
          showStatus('Đang tải lên...');
          const res = await window.ControlCore.captureMedia(file, { type, name });
          showStatus(res.ok ? '✅ Đã gửi ảnh/video' : `❌ ${res.message || 'Lỗi upload'}`);
          if (camModal) camModal.classList.remove('show');
        };
        input.click();
      });
    }

    window.ControlCore.onReady = ({ lessonTitle, slideIndex, slides }) => {
      const titleEl = document.getElementById('controlLessonTitle');
      if (titleEl) titleEl.textContent = lessonTitle || 'Bài giảng';
      renderSlidePreview(previewHost, slides[slideIndex - 1], slideIndex, slides.length);
      updateTargetOptions();
    };

    window.ControlCore.onSlideChange = (idx) => {
      const slides = window.ControlCore.getSlides() || [];
      renderSlidePreview(previewHost, slides[idx - 1], idx, slides.length);
    };

    window.ControlCore.onError = (msg) => {
      showStatus(`❌ ${msg}`);
      // Hiển thị lỗi trong preview area
      if (previewHost) {
        previewHost.style.cssText = 'width:100%; height:100%; background:#fef2f2; border-radius:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px;';
        previewHost.innerHTML = `
          <div style="font-size:48px; margin-bottom:16px;">❌</div>
          <div style="font-size:18px; font-weight:700; color:#dc2626; text-align:center; margin-bottom:12px;">${msg}</div>
          <div style="font-size:14px; color:#64748b; text-align:center;">Vui lòng tạo mã QR điều khiển mới từ trang giáo viên</div>
          <button onclick="window.location.reload()" style="margin-top:16px; padding:10px 20px; background:#3b82f6; color:#fff; border:none; border-radius:8px; font-weight:700; cursor:pointer;">🔄 Thử lại</button>
        `;
      }
    };

    window.ControlCore.onLessonChange = (payload) => {
      showStatus('🔄 Đang chuyển bài giảng...');
      // Hiển thị trạng thái chuyển bài trong preview area
      if (previewHost) {
        previewHost.style.cssText = 'width:100%; height:100%; background:#eff6ff; border-radius:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px;';
        previewHost.innerHTML = `
          <div style="font-size:48px; margin-bottom:16px;">🔄</div>
          <div style="font-size:18px; font-weight:700; color:#1e40af; text-align:center; margin-bottom:12px;">Đang chuyển bài giảng...</div>
          <div style="font-size:14px; color:#64748b; text-align:center;">Bài mới: ${payload?.lessonTitle || 'Đang tải...'}</div>
          <div style="margin-top:16px; font-size:13px; color:#94a3b8;">Tự động cập nhật trong giây lát...</div>
        `;
      }
    };

    window.ControlCore.init().catch((e) => {
      showStatus(`❌ ${e.message || 'Không thể khởi tạo'}`);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUI);
  } else {
    initUI();
  }
})();
