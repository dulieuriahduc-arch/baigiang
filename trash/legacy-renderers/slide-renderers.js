// ============================================================
// SLIDE RENDERERS - Các module render riêng biệt cho từng loại slide
// ============================================================
// Sử dụng: SlideRenderers.render(hostEl, slide, { mode: 'student'|'teacher' })
// Hoặc: SlideRenderers.choice.render(hostEl, slide, opts)

(function() {
  'use strict';

  const SlideRenderers = {};

  // ============ UTILITIES ============
  const utils = {
    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    normalizeOptions(input) {
      if (Array.isArray(input)) {
        return input.map(x => String(x ?? '').trim()).filter(Boolean);
      }
      const s = String(input ?? '').trim();
      if (!s) return [];
      return s.split(/\r?\n|\s*;\s*|\s*,\s*/g).map(x => x.trim()).filter(Boolean);
    },

    convertLocalPath(path) {
      if (!path) return '';
      let p = String(path);
      if (/^https?:\/\//i.test(p)) return p;
      if (/^data:/i.test(p)) return p;
      p = p.replace(/\\/g, '/');
      if (!p.startsWith('/') && !p.startsWith('data/')) {
        p = 'data/' + p;
      }
      return p;
    },

    renderMedia(url, maxWidth) {
      if (!url) return '';
      const src = utils.convertLocalPath(url);
      const lower = src.toLowerCase();
      const mw = maxWidth || 500;

      // YouTube
      const ytMatch = src.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (ytMatch) {
        return `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}" style="width:100%; max-width:${mw}px; aspect-ratio:16/9; border:0; border-radius:12px;" allowfullscreen></iframe>`;
      }

      // Video
      if (/\.(mp4|webm|ogg|mov)$/i.test(lower)) {
        return `<video src="${utils.escapeHtml(src)}" controls style="max-width:100%; max-height:400px; border-radius:12px;"></video>`;
      }

      // Audio
      if (/\.(mp3|wav|ogg|m4a)$/i.test(lower)) {
        return `<audio src="${utils.escapeHtml(src)}" controls style="width:100%; max-width:${mw}px;"></audio>`;
      }

      // Image
      if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(lower)) {
        return `<img src="${utils.escapeHtml(src)}" alt="" style="max-width:100%; max-height:500px; border-radius:12px; object-fit:contain;" onerror="this.style.display='none'">`;
      }

      // PDF
      if (/\.pdf$/i.test(lower)) {
        return `<iframe src="${utils.escapeHtml(src)}" style="width:100%; height:500px; border:none; border-radius:8px;"></iframe>`;
      }

      // Default: link
      return `<a href="${utils.escapeHtml(src)}" target="_blank" style="color:#60a5fa;">${utils.escapeHtml(src.substring(0, 50))}...</a>`;
    }
  };

  SlideRenderers.utils = utils;

  // ============ CHOICE (Trắc nghiệm 1 đáp án) ============
  SlideRenderers.choice = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const options = utils.normalizeOptions(q.options);
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${utils.renderMedia(url, 500)}</div>` : '';

      const optionsHtml = options.map((opt, i) => {
        const letter = String.fromCharCode(65 + i);
        const parsed = window.OptionImageHelper?.parseOption(opt) || { text: opt, image: '' };
        const hasImg = !!parsed.image;
        let optContent = utils.escapeHtml(parsed.text);
        if (hasImg) {
          optContent = `<span style="display:inline-flex;align-items:center;gap:8px;"><img src="${utils.escapeHtml(parsed.image)}" style="max-height:48px;max-width:80px;border-radius:6px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();" onerror="this.style.display='none'">${optContent ? `<span>${optContent}</span>` : ''}</span>`;
        }
        if (mode === 'student') {
          return `
            <label class="option-item${hasImg ? ' has-image' : ''}" data-idx="${i}" onclick="selectChoice(this, ${slideNumber}, ${i})">
              <input type="radio" name="q${slideNumber}" value="${i}" style="display:none;">
              <span class="option-letter">${letter}</span>
              <span class="option-text">${optContent}</span>
            </label>`;
        } else {
          return `
            <div class="option-item teacher-opt${hasImg ? ' has-image' : ''}" data-idx="${i}" data-type="choice" onclick="teacherSelectOption(this, ${slideNumber}, ${i})">
              <input type="radio" name="tq${slideNumber}" style="pointer-events:none;">
              <span class="option-letter">${letter}</span>
              <span class="option-text">${optContent}</span>
            </div>`;
        }
      }).join('');

      host.innerHTML = `
        <div class="slide-content choice-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="options-list">${optionsHtml}</div>
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ MULTIPLE (Nhiều đáp án) ============
  SlideRenderers.multiple = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const options = utils.normalizeOptions(q.options);
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${utils.renderMedia(url, 500)}</div>` : '';

      const optionsHtml = options.map((opt, i) => {
        const letter = String.fromCharCode(65 + i);
        const parsed = window.OptionImageHelper?.parseOption(opt) || { text: opt, image: '' };
        const hasImg = !!parsed.image;
        let optContent = utils.escapeHtml(parsed.text);
        if (hasImg) {
          optContent = `<span style="display:inline-flex;align-items:center;gap:8px;"><img src="${utils.escapeHtml(parsed.image)}" style="max-height:48px;max-width:80px;border-radius:6px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();" onerror="this.style.display='none'">${optContent ? `<span>${optContent}</span>` : ''}</span>`;
        }
        if (mode === 'student') {
          return `
            <label class="option-item multiple-opt${hasImg ? ' has-image' : ''}" data-idx="${i}" onclick="toggleMultiple(this, ${slideNumber}, ${i})">
              <input type="checkbox" name="q${slideNumber}_${i}" style="display:none;">
              <span class="option-letter">${letter}</span>
              <span class="option-text">${optContent}</span>
            </label>`;
        } else {
          return `
            <div class="option-item teacher-opt${hasImg ? ' has-image' : ''}" data-idx="${i}" data-type="multiple" onclick="teacherSelectOption(this, ${slideNumber}, ${i})">
              <input type="checkbox" name="tq${slideNumber}_${i}" style="pointer-events:none;">
              <span class="option-letter">${letter}</span>
              <span class="option-text">${optContent}</span>
            </div>`;
        }
      }).join('');

      host.innerHTML = `
        <div class="slide-content multiple-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="options-list multiple-list">${optionsHtml}</div>
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitMultiple(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ BOOLEAN (Đúng/Sai) ============
  SlideRenderers.boolean = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${utils.renderMedia(url, 500)}</div>` : '';

      let buttonsHtml;
      if (mode === 'student') {
        buttonsHtml = `
          <div class="boolean-buttons">
            <button class="bool-btn true-btn" onclick="submitBoolean(${slideNumber}, true)">✓ Đúng</button>
            <button class="bool-btn false-btn" onclick="submitBoolean(${slideNumber}, false)">✗ Sai</button>
          </div>`;
      } else {
        buttonsHtml = `
          <div class="boolean-buttons teacher-bool">
            <div class="bool-btn true-btn" data-type="boolean" onclick="teacherSelectOption(this, ${slideNumber}, 0)">
              <input type="radio" name="tq${slideNumber}" style="pointer-events:none;"> ✓ Đúng
            </div>
            <div class="bool-btn false-btn" data-type="boolean" onclick="teacherSelectOption(this, ${slideNumber}, 1)">
              <input type="radio" name="tq${slideNumber}" style="pointer-events:none;"> ✗ Sai
            </div>
          </div>`;
      }

      host.innerHTML = `
        <div class="slide-content boolean-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          ${buttonsHtml}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ FILL (Điền từ) ============
  SlideRenderers.fill = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${utils.renderMedia(url, 500)}</div>` : '';

      // Tách text theo dấu _
      const parts = text.split('_');
      let fillHtml = '<p class="fill-text">';
      parts.forEach((part, idx) => {
        fillHtml += utils.escapeHtml(part);
        if (idx < parts.length - 1) {
          if (mode === 'student') {
            fillHtml += `<input type="text" class="fill-input" name="q${slideNumber}_${idx}" placeholder="..." autocomplete="off">`;
          } else {
            fillHtml += `<span class="fill-blank">[___]</span>`;
          }
        }
      });
      fillHtml += '</p>';

      host.innerHTML = `
        <div class="slide-content fill-slide">
          <h3>Điền từ còn thiếu vào ô trống.</h3>
          ${fillHtml}
          ${mediaHtml}
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitFill(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ FILLKEOTHA (Điền từ kéo thả) ============
  SlideRenderers.fillkeotha = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      const parts = String(text || '').split('_');
      let slotsHtml = '<p class="fillkeotha-text">';
      parts.forEach((part, idx) => {
        slotsHtml += utils.escapeHtml(part);
        if (idx < parts.length - 1) {
          slotsHtml += `<span class="fill-slot" data-blank="${idx}" ondrop="dropFill(event, ${slideNumber}, ${idx})" ondragover="event.preventDefault()"></span>`;
        }
      });
      slotsHtml += '</p>';

      const optionsHtml = options.map((opt, i) => 
        `<div class="fill-option" draggable="true" ondragstart="dragFillOption(event, '${utils.escapeHtml(opt)}')">${utils.escapeHtml(opt)}</div>`
      ).join('');

      host.innerHTML = `
        <div class="slide-content fillkeotha-slide">
          <h3>Kéo thả từ vào ô trống phù hợp.</h3>
          ${slotsHtml}
          <div class="fill-options">${optionsHtml}</div>
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitFillKeoTha(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ SORT (Sắp xếp thứ tự) ============
  SlideRenderers.sort = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Shuffle options for student
      const shuffled = mode === 'student' ? [...options].sort(() => Math.random() - 0.5) : options;

      const itemsHtml = shuffled.map((opt, i) => 
        `<div class="sort-item" draggable="true" data-value="${utils.escapeHtml(opt)}">${utils.escapeHtml(opt)}</div>`
      ).join('');

      host.innerHTML = `
        <div class="slide-content sort-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Sắp xếp theo thứ tự đúng:</h3>'}
          <div class="sort-list" id="sortList${slideNumber}">${itemsHtml}</div>
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitSort(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;

      // Enable drag-drop sorting
      if (mode === 'student') {
        setTimeout(() => this.enableDragSort(slideNumber), 100);
      }
      return true;
    },

    enableDragSort(slideNumber) {
      const list = document.getElementById(`sortList${slideNumber}`);
      if (!list) return;
      let draggedItem = null;

      list.querySelectorAll('.sort-item').forEach(item => {
        item.addEventListener('dragstart', () => { draggedItem = item; item.classList.add('dragging'); });
        item.addEventListener('dragend', () => { draggedItem = null; item.classList.remove('dragging'); });
        item.addEventListener('dragover', (e) => { e.preventDefault(); });
        item.addEventListener('drop', (e) => {
          e.preventDefault();
          if (draggedItem && draggedItem !== item) {
            const items = [...list.children];
            const fromIdx = items.indexOf(draggedItem);
            const toIdx = items.indexOf(item);
            if (fromIdx < toIdx) {
              list.insertBefore(draggedItem, item.nextSibling);
            } else {
              list.insertBefore(draggedItem, item);
            }
          }
        });
      });
    }
  };

  // ============ SAPXEPCAU (Sắp xếp câu) ============
  SlideRenderers.sapxepcau = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      const shuffled = mode === 'student' ? [...options].sort(() => Math.random() - 0.5) : options;

      const itemsHtml = shuffled.map((opt, i) => 
        `<span class="sentence-word" draggable="true" data-word="${utils.escapeHtml(opt)}">${utils.escapeHtml(opt)}</span>`
      ).join('');

      host.innerHTML = `
        <div class="slide-content sapxepcau-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Sắp xếp thành câu hoàn chỉnh:</h3>'}
          <div class="sentence-words" id="sentenceWords${slideNumber}">${itemsHtml}</div>
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitSapXepCau(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ GHEPNOI (Ghép nối) ============
  SlideRenderers.ghepnoi = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const left = Array.isArray(q.left) ? q.left : [];
      const right = Array.isArray(q.right) ? q.right : [];
      const slideNumber = opts?.slideNumber || 1;

      const shuffledRight = mode === 'student' ? [...right].sort(() => Math.random() - 0.5) : right;

      const leftHtml = left.map((item, i) => {
        const parsed = window.OptionImageHelper?.parseOption(item) || { text: item, image: '' };
        const hasImg = !!parsed.image;
        let content = utils.escapeHtml(parsed.text);
        if (hasImg) {
          content = `<span style="display:inline-flex;align-items:center;gap:6px;"><img src="${utils.escapeHtml(parsed.image)}" style="max-height:40px;max-width:60px;border-radius:4px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();">${content ? `<span>${content}</span>` : ''}</span>`;
        }
        return `<div class="match-left-item${hasImg ? ' has-image' : ''}" data-idx="${i}">${content}</div>`;
      }).join('');

      const rightHtml = shuffledRight.map((item, i) => {
        const parsed = window.OptionImageHelper?.parseOption(item) || { text: item, image: '' };
        const hasImg = !!parsed.image;
        let content = utils.escapeHtml(parsed.text);
        if (hasImg) {
          content = `<span style="display:inline-flex;align-items:center;gap:6px;"><img src="${utils.escapeHtml(parsed.image)}" style="max-height:40px;max-width:60px;border-radius:4px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();">${content ? `<span>${content}</span>` : ''}</span>`;
        }
        return `<div class="match-right-item${hasImg ? ' has-image' : ''}" draggable="true" data-value="${utils.escapeHtml(item)}">${content}</div>`;
      }).join('');

      host.innerHTML = `
        <div class="slide-content ghepnoi-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Ghép nối các mục tương ứng:</h3>'}
          <div class="match-container">
            <div class="match-left">${leftHtml}</div>
            <div class="match-right">${rightHtml}</div>
          </div>
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitGhepNoi(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ GHEPHINH (Ghép hình) ============
  SlideRenderers.ghephinh = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      const shuffled = mode === 'student' ? [...options].sort(() => Math.random() - 0.5) : options;

      const piecesHtml = shuffled.map((opt, i) => 
        `<div class="puzzle-piece" draggable="true" data-value="${utils.escapeHtml(opt)}">${utils.escapeHtml(opt)}</div>`
      ).join('');

      host.innerHTML = `
        <div class="slide-content ghephinh-slide">
          ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Ghép hình đúng vị trí:</h3>'}
          <div class="puzzle-container" id="puzzle${slideNumber}">${piecesHtml}</div>
          ${mode === 'student' ? `<button class="submit-btn" onclick="submitGhepHinh(${slideNumber})">Nộp đáp án</button>` : ''}
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ ESSAY (Tự luận) ============
  SlideRenderers.essay = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const content = q.content || '';
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${utils.renderMedia(url, 500)}</div>` : '';

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content essay-slide">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
            ${content ? `<div class="question-hint">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <textarea class="essay-input" id="essay${slideNumber}" rows="8" placeholder="Viết câu trả lời của bạn..."></textarea>
            <button class="submit-btn" onclick="submitEssay(${slideNumber})">Nộp bài</button>
            <div class="feedback" id="fb${slideNumber}"></div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content essay-slide teacher-view">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
            ${content ? `<div class="question-hint">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="essay-submissions" id="essaySubmissions${slideNumber}">
              <div style="color:#94a3b8; text-align:center; padding:20px;">Chưa có bài nộp</div>
            </div>
          </div>
        `;
      }
      return true;
    }
  };

  // ============ UPLOAD (Nộp file) ============
  SlideRenderers.upload = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const content = q.content || '';
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${utils.renderMedia(url, 500)}</div>` : '';

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content upload-slide">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
            ${content ? `<div class="question-hint">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="upload-zone" id="uploadZone${slideNumber}">
              <input type="file" id="uploadFile${slideNumber}" style="display:none;" onchange="handleUpload(${slideNumber}, this)">
              <label for="uploadFile${slideNumber}" class="upload-label">
                <span style="font-size:48px;">📁</span>
                <span>Chọn hoặc kéo thả file vào đây</span>
              </label>
            </div>
            <div class="upload-preview" id="uploadPreview${slideNumber}"></div>
            <button class="submit-btn" onclick="submitUpload(${slideNumber})">Nộp file</button>
            <div class="feedback" id="fb${slideNumber}"></div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content upload-slide teacher-view">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : ''}
            ${content ? `<div class="question-hint">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="upload-submissions" id="uploadSubmissions${slideNumber}">
              <div style="color:#94a3b8; text-align:center; padding:20px;">Chưa có file nộp</div>
            </div>
          </div>
        `;
      }
      return true;
    }
  };

  // ============ QUANTAM (Quan tâm - Word cloud) ============
  SlideRenderers.quantam = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const slideNumber = opts?.slideNumber || 1;

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content quantam-slide">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Bạn quan tâm đến điều gì?</h3>'}
            <input type="text" class="quantam-input" id="quantam${slideNumber}" placeholder="Nhập từ khóa..." maxlength="50">
            <button class="submit-btn" onclick="submitQuantam(${slideNumber})">Gửi</button>
            <div class="quantam-cloud" id="quanTamCloud${slideNumber}"></div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content quantam-slide teacher-view">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Quan Tâm</h3>'}
            <div class="quantam-cloud" id="quanTamCloud${slideNumber}" style="min-height:300px; background:#0b1220; border-radius:12px; padding:20px;">
              <div style="color:#94a3b8; text-align:center;">Chờ học sinh gửi từ khóa...</div>
            </div>
          </div>
        `;
      }
      return true;
    }
  };

  // ============ BINHCHONSAO (Bình chọn sao) ============
  SlideRenderers.binhchonsao = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || '';
      const maxStars = q.maxStars || 5;
      const slideNumber = opts?.slideNumber || 1;

      const starsHtml = Array.from({ length: maxStars }, (_, i) => 
        `<span class="star" data-star="${i + 1}" onclick="selectStar(${slideNumber}, ${i + 1})">☆</span>`
      ).join('');

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content binhchonsao-slide">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Đánh giá của bạn:</h3>'}
            <div class="star-rating" id="starRating${slideNumber}">${starsHtml}</div>
            <button class="submit-btn" onclick="submitStarVote(${slideNumber})">Gửi đánh giá</button>
            <div class="feedback" id="fb${slideNumber}"></div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content binhchonsao-slide teacher-view">
            ${text ? `<div class="question-text">${utils.escapeHtml(text)}</div>` : '<h3>Bình Chọn Sao</h3>'}
            <div class="star-summary" id="starVoteSummary${slideNumber}">
              <div style="color:#94a3b8; text-align:center;">Chờ học sinh bình chọn...</div>
            </div>
          </div>
        `;
      }
      return true;
    }
  };

  // ============ INFO (Slide thông tin - SlideInfor) ============
  SlideRenderers.info = {
    render(host, slide, opts) {
      const q = slide || {};

      // Nếu có design, dùng SlideInfor
      if (q.design && window.SlideInfor) {
        let design = q.design;
        if (typeof design === 'string') {
          try { design = JSON.parse(design); } catch (_) { design = null; }
        }

        if (design && window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function') {
          window.SlideInforPresent.renderIntoHost(host, design, opts);
          return true;
        }

        if (design && typeof window.SlideInfor.renderInto === 'function') {
          window.SlideInfor.renderInto(host, design, opts);
          return true;
        }
      }

      // Fallback: render text/content
      const text = q.text || '';
      const content = q.content || '';
      const url = q.url || '';
      const mediaHtml = url ? `<div style="margin:20px 0; text-align:center;">${utils.renderMedia(url, 600)}</div>` : '';

      host.innerHTML = `
        <div class="slide-content info-slide">
          ${text ? `<h2>${utils.escapeHtml(text)}</h2>` : ''}
          ${content ? `<div class="info-content">${content}</div>` : ''}
          ${mediaHtml}
        </div>
      `;
      return true;
    }
  };

  // ============ MASTERINFOR (Master + SlideInfor) ============
  SlideRenderers.masterinfor = {
    render(host, slide, opts) {
      // Sử dụng cùng logic với info
      return SlideRenderers.info.render(host, slide, opts);
    }
  };

  // ============ CONTENT (Nội dung thuần) ============
  SlideRenderers.content = {
    render(host, slide, opts) {
      const q = slide || {};
      const text = q.text || '';
      const content = q.content || '';
      const url = q.url || '';
      const mediaHtml = url ? `<div style="margin:20px 0; text-align:center;">${utils.renderMedia(url, 600)}</div>` : '';

      host.innerHTML = `
        <div class="slide-content content-slide">
          ${text ? `<h2>${utils.escapeHtml(text)}</h2>` : ''}
          ${content ? `<div class="content-body">${content}</div>` : ''}
          ${mediaHtml}
        </div>
      `;
      return true;
    }
  };

  // ============ MASTER (Master câu hỏi - Game) ============
  SlideRenderers.master = {
    render(host, slide, opts) {
      const q = slide || {};
      const text = q.text || '';
      const content = q.content || '';
      const slideNumber = opts?.slideNumber || 1;

      host.innerHTML = `
        <div class="slide-content master-slide" style="text-align:center; padding:30px;">
          <div style="font-size:48px; margin-bottom:16px;">🎮</div>
          <h2>Master câu hỏi</h2>
          ${text ? `<div class="master-text">${utils.escapeHtml(text)}</div>` : ''}
          ${content ? `<div class="master-content">${utils.escapeHtml(content)}</div>` : ''}
          <div class="master-status" id="masterStatus${slideNumber}">
            <p style="color:#94a3b8;">Chờ giáo viên bắt đầu...</p>
          </div>
          <div id="masterResultsWrap${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ MASTERMEDIA (Video/Audio + câu hỏi) ============
  SlideRenderers.mastermedia = {
    render(host, slide, opts) {
      const q = slide || {};
      const text = q.text || '';
      const content = q.content || '';
      const url = q.url || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? utils.renderMedia(url, 800) : '<div style="color:#94a3b8;">Chưa có media</div>';

      host.innerHTML = `
        <div class="slide-content mastermedia-slide">
          ${text ? `<h2>${utils.escapeHtml(text)}</h2>` : ''}
          <div class="mastermedia-player" style="margin:20px 0; text-align:center;">
            ${mediaHtml}
          </div>
          ${content ? `<div class="mastermedia-content">${utils.escapeHtml(content)}</div>` : ''}
          <div class="mastermedia-cues" id="mastermediaCues${slideNumber}"></div>
        </div>
      `;
      return true;
    }
  };

  // ============ MINDMAP (Bản đồ tư duy) ============
  SlideRenderers.mindmap = {
    render(host, slide, opts) {
      const q = slide || {};
      const text = q.text || '';
      const slideNumber = opts?.slideNumber || 1;

      host.innerHTML = `
        <div class="slide-content mindmap-slide">
          ${text ? `<h2>${utils.escapeHtml(text)}</h2>` : ''}
          <div class="mindmap-container" id="mindmap${slideNumber}" style="min-height:400px; background:#0b1220; border-radius:12px;">
            <!-- Mindmap will be rendered here -->
          </div>
        </div>
      `;

      // Trigger mindmap render if module available
      if (window.MindmapModule && typeof window.MindmapModule.render === 'function') {
        setTimeout(() => window.MindmapModule.render(slideNumber, q), 100);
      }
      return true;
    }
  };

  // ============ PEERGRADE (Chấm điểm bạn) ============
  SlideRenderers.peergrade = {
    render(host, slide, opts) {
      const q = slide || {};
      const text = q.text || '';
      const slideNumber = opts?.slideNumber || 1;

      host.innerHTML = `
        <div class="slide-content peergrade-slide">
          ${text ? `<h2>${utils.escapeHtml(text)}</h2>` : '<h2>Chấm điểm bài làm</h2>'}
          <div class="peergrade-container" id="peergrade${slideNumber}">
            <div style="color:#94a3b8; text-align:center; padding:30px;">
              <p>Chờ giáo viên phát bài để chấm...</p>
            </div>
          </div>
        </div>
      `;
      return true;
    }
  };

  // ============ RUBRIC (Phiếu chấm tiêu chí) ============
  SlideRenderers.rubric = {
    render(host, slide, opts) {
      const q = slide || {};
      const text = q.text || '';
      const slideNumber = opts?.slideNumber || 1;

      host.innerHTML = `
        <div class="slide-content rubric-slide">
          ${text ? `<h2>${utils.escapeHtml(text)}</h2>` : '<h2>Phiếu chấm điểm</h2>'}
          <div class="rubric-container" id="rubric${slideNumber}">
            <div style="color:#94a3b8; text-align:center; padding:30px;">
              <p>Chờ tải phiếu chấm điểm...</p>
            </div>
          </div>
        </div>
      `;
      return true;
    }
  };

  // ============ MAIN RENDER FUNCTION ============
  SlideRenderers.render = function(host, slide, opts) {
    if (!host || !slide) {
      console.warn('[SlideRenderers] Missing host or slide');
      return false;
    }

    const type = String(slide.type || '').trim().toLowerCase();
    const renderer = SlideRenderers[type];

    if (renderer && typeof renderer.render === 'function') {
      try {
        console.log('[SlideRenderers] Rendering:', type);
        return renderer.render(host, slide, opts);
      } catch (e) {
        console.error('[SlideRenderers] Error rendering', type, e);
      }
    }

    // Fallback: unknown type
    console.warn('[SlideRenderers] Unknown type:', type);
    host.innerHTML = `
      <div class="slide-content unknown-slide" style="text-align:center; padding:30px;">
        <div style="font-size:48px;">❓</div>
        <p>Loại slide không xác định: ${utils.escapeHtml(type)}</p>
      </div>
    `;
    return false;
  };

  // ============ CHECK IF TYPE SUPPORTED ============
  SlideRenderers.hasRenderer = function(type) {
    const t = String(type || '').trim().toLowerCase();
    return !!(SlideRenderers[t] && typeof SlideRenderers[t].render === 'function');
  };

  // ============ LIST ALL SUPPORTED TYPES ============
  SlideRenderers.listTypes = function() {
    return Object.keys(SlideRenderers).filter(k => 
      SlideRenderers[k] && typeof SlideRenderers[k].render === 'function'
    );
  };

  // Export
  window.SlideRenderers = SlideRenderers;
  console.log('[SlideRenderers] Module loaded. Supported types:', SlideRenderers.listTypes().join(', '));
})();
