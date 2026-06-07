/**
 * Slide Renderer - MasterMedia (Video/Audio với câu hỏi theo timeline)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MasterMediaRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const text = q.text || q.title || '';
      const content = q.content || '';
      const url = q.url || q.video || q.audio || '';
      const cues = q.cues || q.questions || []; // Các câu hỏi theo timeline

      // Xác định loại media
      const mediaType = this.detectMediaType(url);

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content mastermedia-slide student-view">
            ${text ? `<h2 class="mastermedia-title">${utils.renderRichText(text)}</h2>` : ''}
            ${content ? `<div class="mastermedia-desc">${utils.escapeHtml(content)}</div>` : ''}
            <div class="mastermedia-player" id="mmPlayer${slideNumber}">
              ${this.renderMedia(url, mediaType, slideNumber)}
            </div>
            <div class="mastermedia-cue-overlay" id="mmCueOverlay${slideNumber}" style="display:none;">
              <!-- Câu hỏi sẽ hiện ở đây -->
            </div>
            <div class="mastermedia-progress" id="mmProgress${slideNumber}">
              <div class="cue-markers">
                ${cues.map((c, i) => `<span class="cue-marker" data-time="${c.time || 0}" style="left:${(c.time || 0) / (q.duration || 100) * 100}%"></span>`).join('')}
              </div>
            </div>
          </div>
        `;
      } else {
        // Teacher view
        host.innerHTML = `
          <div class="slide-content mastermedia-slide teacher-view">
            ${text ? `<h2 class="mastermedia-title">${utils.renderRichText(text)}</h2>` : ''}
            ${content ? `<div class="mastermedia-desc">${utils.escapeHtml(content)}</div>` : ''}
            <div class="mastermedia-player" id="mmPlayer${slideNumber}">
              ${this.renderMedia(url, mediaType, slideNumber)}
            </div>
            <div class="mastermedia-timeline" id="mmTimeline${slideNumber}">
              <h4>📍 Câu hỏi theo timeline (${cues.length})</h4>
              <div class="cue-list">
                ${cues.length > 0 ? cues.map((c, i) => `
                  <div class="cue-item" data-index="${i}">
                    <span class="cue-time">${this.formatTime(c.time || 0)}</span>
                    <span class="cue-text">${utils.escapeHtml(c.text || c.question || `Câu ${i + 1}`)}</span>
                  </div>
                `).join('') : '<div class="empty-state"><p>Chưa có câu hỏi</p></div>'}
              </div>
            </div>
            <div class="mastermedia-controls">
              <button onclick="MasterMediaRenderer.syncToStudents(${slideNumber})">📡 Đồng bộ cho học sinh</button>
            </div>
          </div>
        `;
      }

      // Bind events
      if (mode === 'student') {
        this.bindMediaEvents(host, slideNumber, cues);
      }

      return true;
    },

    detectMediaType(url) {
      if (!url) return 'unknown';
      const lower = String(url).toLowerCase();
      
      if (/youtube\.com|youtu\.be/.test(lower)) return 'youtube';
      if (/\.(mp4|webm|ogg|mov)$/i.test(lower)) return 'video';
      if (/\.(mp3|wav|ogg|m4a)$/i.test(lower)) return 'audio';
      
      return 'video'; // Default
    },

    renderMedia(url, type, slideNumber) {
      if (!url) return '<div class="empty-state"><p>Chưa có media</p></div>';

      const src = utils.convertLocalPath(url);

      switch (type) {
        case 'youtube':
          const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
          if (ytMatch) {
            return `<iframe id="mmVideo${slideNumber}" src="https://www.youtube.com/embed/${ytMatch[1]}?enablejsapi=1" style="width:100%; aspect-ratio:16/9; border:0; border-radius:12px;" allowfullscreen></iframe>`;
          }
          break;

        case 'video':
          return `<video id="mmVideo${slideNumber}" src="${utils.escapeHtml(src)}" controls style="width:100%; max-height:500px; border-radius:12px;"></video>`;

        case 'audio':
          return `
            <div class="audio-player-container" style="text-align:center; padding:40px;">
              <span style="font-size:64px;">🎵</span>
              <audio id="mmVideo${slideNumber}" src="${utils.escapeHtml(src)}" controls style="width:100%; max-width:500px; margin-top:20px;"></audio>
            </div>
          `;
      }

      return '<div class="empty-state"><p>Không thể phát media</p></div>';
    },

    formatTime(seconds) {
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      return `${m}:${s.toString().padStart(2, '0')}`;
    },

    bindMediaEvents(host, slideNumber, cues) {
      const video = host.querySelector(`#mmVideo${slideNumber}`);
      const overlay = host.querySelector(`#mmCueOverlay${slideNumber}`);
      if (!video || !overlay || !cues.length) return;

      let lastCueIndex = -1;

      video.addEventListener('timeupdate', () => {
        const currentTime = video.currentTime;
        
        // Tìm cue đang active
        const activeIdx = cues.findIndex((c, i) => {
          const nextCue = cues[i + 1];
          const start = c.time || 0;
          const end = nextCue ? (nextCue.time || 0) : Infinity;
          return currentTime >= start && currentTime < end;
        });

        if (activeIdx !== lastCueIndex && activeIdx >= 0) {
          lastCueIndex = activeIdx;
          const cue = cues[activeIdx];
          
          // Pause video and show question
          video.pause();
          this.showCueQuestion(overlay, cue, slideNumber, activeIdx, () => {
            // Resume after answering
            overlay.style.display = 'none';
            video.play();
          });
        }
      });
    },

    showCueQuestion(overlay, cue, slideNumber, cueIndex, onComplete) {
      overlay.style.display = 'flex';
      overlay.innerHTML = `
        <div class="cue-question-box">
          <h3>${utils.escapeHtml(cue.text || cue.question || 'Câu hỏi')}</h3>
          ${cue.options ? `
            <div class="cue-options">
              ${utils.normalizeOptions(cue.options).map((opt, i) => `
                <button class="cue-option" data-idx="${i}">${utils.escapeHtml(opt)}</button>
              `).join('')}
            </div>
          ` : `
            <input type="text" class="cue-input" placeholder="Nhập câu trả lời...">
            <button class="cue-submit">Trả lời</button>
          `}
        </div>
      `;

      // Bind answer events
      overlay.querySelectorAll('.cue-option').forEach(btn => {
        btn.addEventListener('click', () => {
          // Handle answer
          if (onComplete) onComplete();
        });
      });

      const submitBtn = overlay.querySelector('.cue-submit');
      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          if (onComplete) onComplete();
        });
      }
    },

    syncToStudents(slideNumber) {
      const video = document.querySelector(`#mmVideo${slideNumber}`);
      if (video && window.socket) {
        window.socket.emit('masterMediaSync', {
          slideNumber,
          currentTime: video.currentTime,
          playing: !video.paused
        });
      }
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('mastermedia', MasterMediaRenderer);
  window.SlideRenderers?.register('videocue', MasterMediaRenderer); // Alias
  window.MasterMediaRenderer = MasterMediaRenderer;
})();
