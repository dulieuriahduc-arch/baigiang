/**
 * Option Image Helper
 * Module xử lý chèn và hiển thị hình ảnh trong đáp án trắc nghiệm
 * Hỗ trợ:
 * - Chèn hình vào đáp án (format: {text: "...", image: "..."} hoặc "[img]url")
 * - Hiển thị thu nhỏ và phóng to
 * - Tái sử dụng hình đã có trong bài giảng
 */
(function() {
  'use strict';

  const OptionImageHelper = {
    /**
     * Parse option để tách text và image
     * @param {string|object} option 
     * @returns {{text: string, image: string}}
     */
    parseOption(option) {
      if (!option) return { text: '', image: '' };
      
      // Object format: { text: "...", image: "..." }
      if (typeof option === 'object') {
        return {
          text: String(option.text || option.label || '').trim(),
          image: String(option.image || option.img || option.url || '').trim()
        };
      }
      
      const str = String(option);
      
      // Format: "[img]url" - chỉ hình, không text
      const imgOnlyMatch = str.match(/^\[img\](.+)$/i);
      if (imgOnlyMatch) {
        return { text: '', image: imgOnlyMatch[1].trim() };
      }
      
      // Format: "text [img]url" hoặc "[img]url text"
      const imgWithTextMatch = str.match(/^(.+?)\s*\[img\](.+)$/i) || str.match(/^\[img\](.+?)\s+(.+)$/i);
      if (imgWithTextMatch) {
        return { 
          text: imgWithTextMatch[1].trim(), 
          image: imgWithTextMatch[2].trim() 
        };
      }
      
      // Plain text
      return { text: str.trim(), image: '' };
    },

    /**
     * Serialize option thành string để lưu
     * @param {string} text 
     * @param {string} image 
     * @returns {string}
     */
    serializeOption(text, image) {
      text = String(text || '').trim();
      image = String(image || '').trim();
      
      if (!image) return text;
      if (!text) return `[img]${image}`;
      return `${text} [img]${image}`;
    },

    /**
     * Convert local path thành URL
     */
    convertPath(path) {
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

    /**
     * Render hình ảnh thu nhỏ trong đáp án
     * @param {string} imageUrl 
     * @param {number} maxHeight - Chiều cao tối đa (px), mặc định 48
     * @returns {string} HTML
     */
    renderThumbnail(imageUrl, maxHeight = 48) {
      if (!imageUrl) return '';
      const src = this.convertPath(imageUrl);
      const escaped = this.escapeHtml(src);
      return `<img src="${escaped}" class="option-thumb" alt="" 
        style="max-height:${maxHeight}px; max-width:80px; border-radius:4px; 
        object-fit:contain; vertical-align:middle; cursor:pointer;"
        onclick="OptionImageHelper.showImagePopup(this.src, event)"
        onerror="this.style.display='none'">`;
    },

    /**
     * Render option với hình ảnh (dùng cho các đáp án)
     * @param {string|object} option 
     * @param {number} maxImgHeight 
     * @returns {string} HTML
     */
    renderOptionContent(option, maxImgHeight = 48) {
      const { text, image } = this.parseOption(option);
      const textHtml = text ? `<span class="option-label">${this.escapeHtml(text)}</span>` : '';
      const imgHtml = image ? this.renderThumbnail(image, maxImgHeight) : '';
      
      if (!imgHtml && !textHtml) return '';
      if (!imgHtml) return textHtml;
      if (!textHtml) return imgHtml;
      
      return `<span class="option-with-image" style="display:inline-flex; align-items:center; gap:8px;">${imgHtml}${textHtml}</span>`;
    },

    /**
     * Render hình ảnh trong câu hỏi (điền từ kéo thả, sắp xếp)
     * Hiển thị nhỏ, bấm để phóng to
     */
    renderQuestionImage(imageUrl, maxHeight = 60) {
      if (!imageUrl) return '';
      const src = this.convertPath(imageUrl);
      const escaped = this.escapeHtml(src);
      return `
        <div class="question-inline-image" style="display:inline-block; margin:4px; vertical-align:middle;">
          <img src="${escaped}" alt="" 
            style="max-height:${maxHeight}px; max-width:120px; border-radius:6px; 
            object-fit:contain; cursor:pointer; border:1px solid rgba(255,255,255,0.2);"
            onclick="OptionImageHelper.showImagePopup(this.src, event)"
            onerror="this.style.display='none'">
        </div>`;
    },

    /**
     * Hiển thị popup phóng to hình
     */
    showImagePopup(src, event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      
      // Tạo overlay
      let overlay = document.getElementById('optionImagePopupOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'optionImagePopupOverlay';
        overlay.innerHTML = `
          <style>
            #optionImagePopupOverlay {
              position: fixed; top: 0; left: 0; right: 0; bottom: 0;
              background: rgba(0,0,0,0.85); z-index: 100000;
              display: flex; align-items: center; justify-content: center;
              opacity: 0; pointer-events: none; transition: opacity 0.2s;
            }
            #optionImagePopupOverlay.show {
              opacity: 1; pointer-events: auto;
            }
            #optionImagePopupOverlay .popup-content {
              position: relative; max-width: 90vw; max-height: 85vh;
              display: flex; align-items: center; justify-content: center;
            }
            #optionImagePopupOverlay .popup-content img {
              max-width: 100%; max-height: 80vh;
              border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,0.5);
              object-fit: contain;
            }
            #optionImagePopupOverlay .close-btn {
              position: absolute; top: -16px; right: -16px;
              width: 36px; height: 36px; border-radius: 50%;
              background: #ef4444; border: none; color: #fff;
              font-size: 20px; cursor: pointer; display: flex;
              align-items: center; justify-content: center;
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
              transition: transform 0.15s, background 0.15s;
            }
            #optionImagePopupOverlay .close-btn:hover {
              background: #dc2626; transform: scale(1.1);
            }
          </style>
          <div class="popup-content">
            <button class="close-btn" onclick="OptionImageHelper.closeImagePopup()">×</button>
            <img src="" alt="">
          </div>
        `;
        document.body.appendChild(overlay);
        
        // Click ngoài để đóng
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) this.closeImagePopup();
        });
        
        // ESC để đóng
        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') this.closeImagePopup();
        });
      }
      
      const img = overlay.querySelector('.popup-content img');
      if (img) img.src = src;
      
      overlay.classList.add('show');
      document.body.style.overflow = 'hidden';
    },

    /**
     * Đóng popup phóng to
     */
    closeImagePopup() {
      const overlay = document.getElementById('optionImagePopupOverlay');
      if (overlay) {
        overlay.classList.remove('show');
        document.body.style.overflow = '';
      }
    },

    /**
     * Escape HTML
     */
    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /**
     * Tạo UI chọn hình cho đáp án
     * @param {function} onSelect - Callback khi chọn xong, nhận URL hình
     * @param {string} lessonPath - Đường dẫn bài giảng để upload
     */
    showImagePicker(onSelect, lessonPath) {
      // Tạo file input ẩn
      let input = document.getElementById('optionImageFileInput');
      if (!input) {
        input = document.createElement('input');
        input.type = 'file';
        input.id = 'optionImageFileInput';
        input.accept = 'image/*';
        input.style.display = 'none';
        document.body.appendChild(input);
      }
      
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        
        try {
          // Kiểm tra xem hình đã tồn tại chưa
          const existingUrl = await this.checkExistingImage(file, lessonPath);
          if (existingUrl) {
            onSelect(existingUrl);
            return;
          }
          
          // Upload hình mới
          const url = await this.uploadImage(file, lessonPath);
          if (url) onSelect(url);
        } catch (e) {
          console.error('Error picking image:', e);
          alert('Không thể tải hình: ' + (e.message || e));
        } finally {
          input.value = '';
        }
      };
      
      input.click();
    },

    /**
     * Kiểm tra xem hình đã tồn tại trong bài giảng chưa (dựa trên tên file)
     */
    async checkExistingImage(file, lessonPath) {
      // Tạo hash đơn giản từ tên và kích thước file
      const identifier = `${file.name}_${file.size}`;
      
      // Kiểm tra trong cache
      if (!this._imageCache) this._imageCache = new Map();
      if (this._imageCache.has(identifier)) {
        return this._imageCache.get(identifier);
      }
      
      return null;
    },

    /**
     * Upload hình lên server
     */
    async uploadImage(file, lessonPath) {
      const form = new FormData();
      form.append('path', String(lessonPath || ''));
      form.append('oldUrl', '');
      form.append('file', file, file.name || 'image.jpg');
      
      const resp = await fetch('/api/lesson/upload-asset', { 
        method: 'POST', 
        body: form 
      });
      const data = await resp.json();
      
      if (!data?.success || !data?.url) {
        throw new Error(data?.message || 'Upload failed');
      }
      
      // Lưu vào cache
      const identifier = `${file.name}_${file.size}`;
      if (!this._imageCache) this._imageCache = new Map();
      this._imageCache.set(identifier, data.url);
      
      return data.url;
    },

    /**
     * Lấy danh sách hình đã có trong bài giảng
     */
    getExistingImages(lessonData) {
      const images = new Set();
      
      if (!lessonData?.slides) return [];
      
      lessonData.slides.forEach(slide => {
        // Hình trong url/image/media
        ['url', 'image', 'media'].forEach(key => {
          const val = slide[key];
          if (val && typeof val === 'string' && /\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(val)) {
            images.add(val);
          }
        });
        
        // Hình trong options
        if (slide.options) {
          const opts = Array.isArray(slide.options) ? slide.options : String(slide.options).split('\n');
          opts.forEach(opt => {
            const parsed = this.parseOption(opt);
            if (parsed.image) images.add(parsed.image);
          });
        }
        
        // Hình trong design elements
        if (slide.design?.elements) {
          slide.design.elements.forEach(el => {
            if (el.type === 'image' && el.src) images.add(el.src);
          });
        }
      });
      
      return Array.from(images);
    }
  };

  // Export
  window.OptionImageHelper = OptionImageHelper;
})();
