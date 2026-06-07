/**
 * Student Submission Module
 * Xử lý nộp bài: upload, essay, artwork
 * 
 * @module StudentSubmission
 * @version 1.0.0
 * @requires StudentState
 * @requires StudentSocket
 */
(function() {
  'use strict';

  const Submission = {
    
    /**
     * Nộp file upload
     * @param {Object} params - Tham số
     */
    async submitUpload(params) {
      const { slideNumber, file, link, type = 'file' } = params;
      const state = window.StudentState;
      
      if (!state) throw new Error('State chưa khởi tạo');
      
      let fileUrl = '';
      let fileName = '';

      const formData = new FormData();
      formData.append('studentName', state.studentName);
      formData.append('className', state.studentClass || '');
      formData.append('slideNumber', slideNumber);
      formData.append('lessonPath', state.loadedLessonPath || '');

      if (type === 'link') {
        fileUrl = String(link || '').trim();
        if (!fileUrl) throw new Error('Vui lòng nhập link');
        fileName = 'Link: ' + fileUrl;
        formData.append('link', fileUrl);
      } else if (file) {
        fileName = file.name;
        formData.append('file', file);
      } else {
        throw new Error('Không có file hoặc link');
      }

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Upload thất bại');
      }

      const result = await response.json();
      fileUrl = result.filePath || result.link || fileUrl;
      
      // Đánh dấu đã trả lời
      state.markAnswered(slideNumber, true);
      
      document.dispatchEvent(new CustomEvent('student:upload:submitted', {
        detail: { slideNumber, fileUrl, fileName }
      }));
      
      return { fileUrl, fileName };
    },
    
    /**
     * Nộp bài essay
     * @param {Object} params - Tham số
     */
    async submitEssay(params) {
      const { slideNumber, content } = params;
      const state = window.StudentState;
      
      if (!state) throw new Error('State chưa khởi tạo');
      
      const text = String(content || '').trim();
      if (!text) throw new Error('Vui lòng nhập nội dung');
      
      // Emit qua socket
      if (window.StudentSocket) {
        StudentSocket.submitAnswer({
          slideNumber,
          answer: text,
          questionType: 'essay',
          studentName: state.studentName
        });
      }
      
      // Đánh dấu đã trả lời
      state.markAnswered(slideNumber, true);
      
      document.dispatchEvent(new CustomEvent('student:essay:submitted', {
        detail: { slideNumber, content: text }
      }));
      
      return { content: text };
    },
    
    /**
     * Nộp artwork (vẽ)
     * @param {Object} params - Tham số
     */
    async submitArtwork(params) {
      const { slideNumber, imageData, canvas } = params;
      const state = window.StudentState;
      
      if (!state) throw new Error('State chưa khởi tạo');
      
      let dataUrl = imageData;
      
      // Nếu truyền canvas, convert sang data URL
      if (canvas && !dataUrl) {
        dataUrl = canvas.toDataURL('image/png');
      }
      
      if (!dataUrl) throw new Error('Không có dữ liệu hình ảnh');
      
      // Upload artwork
      const blob = await fetch(dataUrl).then(r => r.blob());
      const file = new File([blob], `artwork_${slideNumber}_${Date.now()}.png`, { type: 'image/png' });
      
      return this.submitUpload({
        slideNumber,
        file,
        type: 'file'
      });
    },
    
    /**
     * Chụp ảnh từ camera
     * @param {Object} params - Tham số
     */
    async captureFromCamera(params) {
      const { slideNumber } = params;
      
      return new Promise((resolve, reject) => {
        // Tạo modal camera
        const modal = document.createElement('div');
        modal.className = 'camera-modal';
        modal.innerHTML = `
          <div class="camera-content">
            <div class="camera-header">
              <h3>📷 Chụp ảnh</h3>
              <button class="camera-close-btn">&times;</button>
            </div>
            <video class="camera-video" autoplay playsinline></video>
            <canvas class="camera-canvas" style="display:none;"></canvas>
            <div class="camera-actions">
              <button class="camera-capture-btn">📸 Chụp</button>
              <button class="camera-retake-btn" style="display:none;">🔄 Chụp lại</button>
              <button class="camera-submit-btn" style="display:none;">✅ Nộp</button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        
        const video = modal.querySelector('.camera-video');
        const canvas = modal.querySelector('.camera-canvas');
        const captureBtn = modal.querySelector('.camera-capture-btn');
        const retakeBtn = modal.querySelector('.camera-retake-btn');
        const submitBtn = modal.querySelector('.camera-submit-btn');
        const closeBtn = modal.querySelector('.camera-close-btn');
        
        let stream = null;
        let capturedImage = null;
        
        const cleanup = () => {
          if (stream) {
            stream.getTracks().forEach(t => t.stop());
          }
          modal.remove();
        };
        
        closeBtn.onclick = () => {
          cleanup();
          reject(new Error('Đã hủy'));
        };
        
        captureBtn.onclick = () => {
          const ctx = canvas.getContext('2d');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          
          capturedImage = canvas.toDataURL('image/jpeg', 0.85);
          
          video.style.display = 'none';
          canvas.style.display = 'block';
          captureBtn.style.display = 'none';
          retakeBtn.style.display = 'inline-block';
          submitBtn.style.display = 'inline-block';
        };
        
        retakeBtn.onclick = () => {
          capturedImage = null;
          video.style.display = 'block';
          canvas.style.display = 'none';
          captureBtn.style.display = 'inline-block';
          retakeBtn.style.display = 'none';
          submitBtn.style.display = 'none';
        };
        
        submitBtn.onclick = async () => {
          try {
            const result = await this.submitArtwork({
              slideNumber,
              imageData: capturedImage
            });
            cleanup();
            resolve(result);
          } catch (e) {
            cleanup();
            reject(e);
          }
        };
        
        // Khởi động camera
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
          .then(s => {
            stream = s;
            video.srcObject = s;
          })
          .catch(err => {
            cleanup();
            reject(new Error('Không thể truy cập camera: ' + err.message));
          });
      });
    },
    
    /**
     * Preview file trước khi upload
     * @param {File} file - File cần preview
     * @returns {Promise<string>} Data URL
     */
    previewFile(file) {
      return new Promise((resolve, reject) => {
        if (!file) {
          reject(new Error('Không có file'));
          return;
        }
        
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        
        if (file.type.startsWith('image/')) {
          reader.readAsDataURL(file);
        } else {
          // Với file khác, trả về icon
          resolve(this._getFileIcon(file.type));
        }
      });
    },
    
    /**
     * Lấy icon theo loại file
     */
    _getFileIcon(mimeType) {
      if (mimeType.startsWith('image/')) return '🖼️';
      if (mimeType.startsWith('video/')) return '🎬';
      if (mimeType.startsWith('audio/')) return '🎵';
      if (mimeType.includes('pdf')) return '📄';
      if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
      if (mimeType.includes('excel') || mimeType.includes('spreadsheet')) return '📊';
      if (mimeType.includes('powerpoint') || mimeType.includes('presentation')) return '📽️';
      if (mimeType.includes('zip') || mimeType.includes('rar')) return '📦';
      return '📎';
    },
    
    /**
     * Lấy danh sách bài đã nộp
     * @param {number} slideNumber - Số slide
     */
    async getSubmissions(slideNumber) {
      const state = window.StudentState;
      if (!state) return [];
      
      try {
        const response = await fetch(`/api/lesson/submissions?slideNumber=${slideNumber}&studentName=${encodeURIComponent(state.studentName)}`);
        if (response.ok) {
          return await response.json();
        }
      } catch (e) {
        console.warn('Không thể lấy submissions:', e);
      }
      
      return [];
    }
  };

  // Export
  window.StudentSubmission = Submission;
  
  console.log('✅ StudentSubmission module loaded');
})();
