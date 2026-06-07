/**
 * Slide Renderer - Master (Master Game Slide)
 * Hỗ trợ tương tác cho cả học sinh và giáo viên
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MasterRenderer = {
    // Lưu trạng thái game
    gameState: {},
    
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const text = q.text || q.title || '';
      const content = q.content || '';
      const url = q.url || q.image || q.media || '';
      const childSlides = q.childSlides || q.children || [];

      const mediaHtml = url ? `<div class="master-media">${utils.renderMedia(url, 600)}</div>` : '';

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content master-slide student-view" data-slide="${slideNumber}">
            <div class="master-header">
              <span class="master-icon">🎮</span>
              <h2 class="master-title">${utils.renderRichText(text) || 'Master Game'}</h2>
            </div>
            ${content ? `<div class="master-desc">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="master-status" id="masterStatus${slideNumber}">
              <div class="waiting-indicator">
                <div class="spinner"></div>
                <p>Chờ giáo viên bắt đầu...</p>
              </div>
            </div>
            <div class="master-question-area" id="masterQuestionArea${slideNumber}" style="display:none;"></div>
            <div class="master-progress" id="masterProgress${slideNumber}"></div>
            <div class="master-results" id="masterResults${slideNumber}"></div>
          </div>
        `;
        
        // Bind socket events cho student
        this.bindStudentEvents(host, slideNumber);
      } else {
        // Teacher view - render child slides để có thể chọn và phát
        const childListHtml = childSlides.length > 0 ? childSlides.map((c, i) => {
          const childType = c.type || 'choice';
          const childText = utils.escapeHtml(c.text || c.title || `Câu ${i + 1}`).substring(0, 50);
          return `<div class="child-card" data-index="${i}" data-slide="${slideNumber}" style="padding:8px 12px;background:#f1f5f9;border-radius:8px;margin:4px 0;cursor:pointer;display:flex;align-items:center;gap:8px;">
            <span style="background:#3b82f6;color:#fff;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">${i + 1}</span>
            <span style="flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${childText}</span>
            <span style="font-size:11px;color:#64748b;">${childType}</span>
          </div>`;
        }).join('') : '<div style="text-align:center;color:#94a3b8;padding:16px;">Chưa có câu hỏi con</div>';

        host.innerHTML = `
          <div class="slide-content master-slide teacher-view" data-slide="${slideNumber}">
            <div class="master-header">
              <span class="master-icon">🎮</span>
              <h2 class="master-title">${utils.renderRichText(text) || 'Master Game'}</h2>
            </div>
            ${content ? `<div class="master-desc">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="master-controls" id="masterControls${slideNumber}" style="display:flex;gap:8px;margin:12px 0;flex-wrap:wrap;">
              <button class="btn-start-master" id="btnStartMaster${slideNumber}" style="background:#10b981;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;">▶️ Bắt đầu Game</button>
              <button class="btn-next-question" id="btnNextQuestion${slideNumber}" style="background:#3b82f6;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;display:none;">➡️ Câu tiếp</button>
              <button class="btn-end-master" id="btnEndMaster${slideNumber}" style="background:#ef4444;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;display:none;">⏹️ Kết thúc</button>
            </div>
            <div class="master-current-question" id="masterCurrentQuestion${slideNumber}" style="display:none;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:12px;margin:12px 0;">
              <div class="current-question-content"></div>
            </div>
            <div class="master-children-list" style="max-height:200px;overflow-y:auto;margin:12px 0;">
              <h4 style="margin:0 0 8px;font-size:14px;color:#475569;">📋 Danh sách câu hỏi (${childSlides.length})</h4>
              ${childListHtml}
            </div>
            <div class="master-leaderboard" id="masterLeaderboard${slideNumber}">
              <h4 style="margin:12px 0 8px;font-size:14px;color:#475569;">🏆 Bảng xếp hạng</h4>
              <div class="leaderboard-list" style="background:#f8fafc;border-radius:8px;padding:12px;">
                <div class="empty-state" style="text-align:center;color:#94a3b8;">Chưa có điểm</div>
              </div>
            </div>
          </div>
        `;
        
        // Bind teacher controls
        this.bindTeacherEvents(host, slideNumber, childSlides);
      }

      return true;
    },
    
    /**
     * Bind events cho student để nhận và trả lời câu hỏi Master
     */
    bindStudentEvents(host, slideNumber) {
      const self = this;
      
      // Lắng nghe events từ StudentSocket
      document.addEventListener('student:master:start', function handler(e) {
        const data = e.detail;
        if (data.slideNumber != slideNumber && data.masterSlideNumber != slideNumber) return;
        self.showStudentQuestion(slideNumber, data);
      });
      
      document.addEventListener('student:master:next', function handler(e) {
        const data = e.detail;
        self.showStudentQuestion(slideNumber, data);
      });
      
      document.addEventListener('student:master:finished', function handler(e) {
        self.showStudentFinished(slideNumber, e.detail);
      });
      
      document.addEventListener('student:master:results', function handler(e) {
        self.showStudentResults(slideNumber, e.detail);
      });
      
      document.addEventListener('student:master:ended', function handler(e) {
        self.resetStudentView(slideNumber);
      });
    },
    
    /**
     * Lấy dữ liệu slide con từ questionsData theo slideNumber
     */
    _getChildSlideData(childSlideNumber) {
      const qd = window.questionsData;
      if (!Array.isArray(qd) || !childSlideNumber) return null;
      const idx = Number(childSlideNumber) - 1;
      if (idx < 0 || idx >= qd.length) return null;
      const obj = qd[idx];
      return (obj && typeof obj === 'object') ? obj : null;
    },

    /**
     * Hiển thị câu hỏi cho student
     */
    showStudentQuestion(slideNumber, data) {
      const statusEl = document.querySelector(`#masterStatus${slideNumber}`);
      const questionArea = document.querySelector(`#masterQuestionArea${slideNumber}`);
      
      if (statusEl) statusEl.style.display = 'none';
      if (!questionArea) return;
      
      questionArea.style.display = 'block';

      // Lấy dữ liệu slide con từ questionsData
      const childSlideNum = data.nextSlideNumber || data.slideNumber;
      const slideData = this._getChildSlideData(childSlideNum);
      const q = slideData || data.question || data;
      const qType = String(q.type || 'choice').toLowerCase();
      const qText = q.text || q.question || q.title || 'Câu hỏi';
      const options = utils.normalizeOptions(q.options);
      const currentQ = data.currentQuestion || 1;
      const totalQ = data.totalQuestions || '?';

      // Render nội dung câu hỏi (hình, video, questionDesign...)
      let contentHtml = '';
      try { contentHtml = utils.renderQuestionContent(q, { mode: 'student', slideNumber: childSlideNum }) || ''; } catch (_) {}

      // Media từ url/image/media
      const mediaUrl = q.url || q.image || q.media || '';
      let mediaHtml = '';
      if (mediaUrl) {
        try { mediaHtml = `<div class="master-child-media" style="margin-bottom:12px;">${utils.renderMedia(mediaUrl, 500)}</div>`; } catch (_) {}
      }

      // Render options theo loại
      let optionsHtml = '';
      if (qType === 'choice' || qType === 'tracnghiem') {
        optionsHtml = options.map((opt, i) => {
          const letter = utils.getOptionLetter(i);
          const hasImage = utils.isImageOption ? utils.isImageOption(opt) : false;
          const optContent = hasImage && utils.renderOptionWithImage ? utils.renderOptionWithImage(opt, 48) : utils.escapeHtml(opt);
          return `<button class="master-option-btn" data-index="${i}" style="display:block;width:100%;padding:12px;margin:6px 0;background:#f1f5f9;border:2px solid #e2e8f0;border-radius:8px;text-align:left;cursor:pointer;font-size:14px;">
            <span style="font-weight:700;margin-right:8px;">${letter}.</span> <span>${optContent}</span>
          </button>`;
        }).join('');
      } else if (qType === 'multiple') {
        optionsHtml = options.map((opt, i) => {
          const letter = utils.getOptionLetter(i);
          const hasImage = utils.isImageOption ? utils.isImageOption(opt) : false;
          const optContent = hasImage && utils.renderOptionWithImage ? utils.renderOptionWithImage(opt, 48) : utils.escapeHtml(opt);
          return `<button class="master-option-btn master-multi-btn" data-index="${i}" data-selected="false" style="display:block;width:100%;padding:12px;margin:6px 0;background:#f1f5f9;border:2px solid #e2e8f0;border-radius:8px;text-align:left;cursor:pointer;font-size:14px;">
            <span style="font-weight:700;margin-right:8px;">☐ ${letter}.</span> <span>${optContent}</span>
          </button>`;
        }).join('');
        optionsHtml += `<button class="master-submit-btn" style="width:100%;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px;">Gửi đáp án</button>`;
      } else if (qType === 'boolean' || qType === 'truefalse') {
        optionsHtml = `
          <button class="master-option-btn" data-value="true" style="display:inline-block;width:45%;padding:16px;margin:8px 2%;background:#10b981;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:16px;font-weight:700;">✓ Đúng</button>
          <button class="master-option-btn" data-value="false" style="display:inline-block;width:45%;padding:16px;margin:8px 2%;background:#ef4444;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:16px;font-weight:700;">✗ Sai</button>
        `;
      } else if (qType === 'fill' || qType === 'nhaplieu') {
        optionsHtml = `
          <input type="text" class="master-fill-input" placeholder="Nhập đáp án..." style="width:100%;padding:12px;border:2px solid #e2e8f0;border-radius:8px;font-size:16px;margin:8px 0;">
          <button class="master-submit-btn" style="width:100%;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px;">Gửi đáp án</button>
        `;
      } else if (qType === 'sort' || qType === 'sapxepcau') {
        optionsHtml = options.map((opt, i) => {
          return `<div class="master-sort-item" data-index="${i}" draggable="true" style="padding:12px;margin:6px 0;background:#f1f5f9;border:2px solid #e2e8f0;border-radius:8px;cursor:grab;font-size:14px;display:flex;align-items:center;gap:8px;">
            <span style="color:#94a3b8;">☰</span> <span>${utils.escapeHtml(opt)}</span>
          </div>`;
        }).join('');
        optionsHtml += `<button class="master-submit-btn" style="width:100%;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px;">Gửi đáp án</button>`;
      }

      // Kiểm tra nếu là slide info có design -> render bằng SlideInfor
      const isDesignSlide = (qType === 'info' || qType === 'masterinfor') && q.design;

      questionArea.innerHTML = `
        <div class="master-question-box" style="background:#fff;border-radius:12px;padding:16px;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <span style="font-size:12px;color:#64748b;">Câu ${currentQ}/${totalQ}</span>
            <span class="master-timer" id="masterTimer${slideNumber}" style="font-size:14px;font-weight:700;color:#f59e0b;"></span>
          </div>
          <div style="font-size:16px;font-weight:600;margin-bottom:12px;line-height:1.5;">${utils.renderRichText(qText)}</div>
          ${mediaHtml}
          ${contentHtml ? `<div class="master-child-content" style="margin-bottom:12px;">${contentHtml}</div>` : ''}
          ${isDesignSlide ? `<div class="master-child-design" id="masterDesignHost${slideNumber}" style="margin-bottom:12px;min-height:200px;"></div>` : ''}
          <div class="master-options">${optionsHtml}</div>
          <div class="master-feedback" id="masterFeedback${slideNumber}" style="margin-top:12px;"></div>
        </div>
      `;

      // Render SlideInfor design nếu có
      if (isDesignSlide) {
        const designHost = questionArea.querySelector(`#masterDesignHost${slideNumber}`);
        if (designHost) {
          const renderDesign = () => {
            if (window.SlideInforPresent?.renderIntoHost) {
              try { window.SlideInforPresent.renderIntoHost(designHost, q.design, { mode: 'student', slideNumber: childSlideNum }); return true; } catch (_) {}
            }
            if (window.SlideInfor?.renderInto) {
              try { window.SlideInfor.renderInto(designHost, q.design, { mode: 'student', slideNumber: childSlideNum }); return true; } catch (_) {}
            }
            return false;
          };
          if (!renderDesign()) { setTimeout(renderDesign, 300); }
        }
      }

      // Math formulas
      if (window.MathFormulaModule) {
        try { MathFormulaModule.renderAll(questionArea); } catch (_) {}
      }

      // Lưu childSlideNumber để submit đúng
      this.gameState[slideNumber] = this.gameState[slideNumber] || {};
      this.gameState[slideNumber].childSlideNumber = childSlideNum;
      this.gameState[slideNumber].startTime = Date.now();
      
      // Bind click events
      this.bindQuestionEvents(questionArea, slideNumber, data);
    },
    
    /**
     * Bind events cho các nút trả lời
     */
    bindQuestionEvents(container, slideNumber, data) {
      const self = this;
      const childSlideNum = data.nextSlideNumber || data.slideNumber;
      const slideData = this._getChildSlideData(childSlideNum);
      const qType = String((slideData || data)?.type || 'choice').toLowerCase();
      
      if (qType === 'multiple') {
        // Multiple: toggle chọn nhiều đáp án
        container.querySelectorAll('.master-multi-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const sel = btn.dataset.selected === 'true';
            btn.dataset.selected = sel ? 'false' : 'true';
            btn.style.borderColor = sel ? '#e2e8f0' : '#3b82f6';
            btn.style.background = sel ? '#f1f5f9' : '#dbeafe';
            const letterSpan = btn.querySelector('span');
            if (letterSpan) {
              const letter = utils.getOptionLetter(parseInt(btn.dataset.index));
              letterSpan.textContent = (sel ? '☐' : '☑') + ' ' + letter + '.';
            }
          });
        });
        const submitBtn = container.querySelector('.master-submit-btn');
        if (submitBtn) {
          submitBtn.addEventListener('click', () => {
            const selected = [];
            container.querySelectorAll('.master-multi-btn[data-selected="true"]').forEach(b => {
              selected.push(parseInt(b.dataset.index));
            });
            if (selected.length > 0) {
              self.submitMasterAnswer(slideNumber, selected, data);
              container.querySelectorAll('.master-multi-btn').forEach(b => { b.style.pointerEvents = 'none'; b.style.opacity = '0.7'; });
              submitBtn.style.display = 'none';
            }
          });
        }
      } else if (qType === 'sort' || qType === 'sapxepcau') {
        // Sort: drag-drop đơn giản
        const items = container.querySelectorAll('.master-sort-item');
        let dragItem = null;
        items.forEach(item => {
          item.addEventListener('dragstart', () => { dragItem = item; item.style.opacity = '0.5'; });
          item.addEventListener('dragend', () => { item.style.opacity = '1'; dragItem = null; });
          item.addEventListener('dragover', (e) => { e.preventDefault(); });
          item.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragItem && dragItem !== item) {
              const parent = item.parentNode;
              const allItems = [...parent.querySelectorAll('.master-sort-item')];
              const dragIdx = allItems.indexOf(dragItem);
              const dropIdx = allItems.indexOf(item);
              if (dragIdx < dropIdx) { parent.insertBefore(dragItem, item.nextSibling); }
              else { parent.insertBefore(dragItem, item); }
            }
          });
        });
        const submitBtn = container.querySelector('.master-submit-btn');
        if (submitBtn) {
          submitBtn.addEventListener('click', () => {
            const sortedItems = container.querySelectorAll('.master-sort-item');
            const order = [...sortedItems].map(el => parseInt(el.dataset.index));
            self.submitMasterAnswer(slideNumber, order, data);
            sortedItems.forEach(el => { el.style.pointerEvents = 'none'; el.style.opacity = '0.7'; el.draggable = false; });
            submitBtn.style.display = 'none';
          });
        }
      } else {
        // Choice / Boolean: chọn 1
        container.querySelectorAll('.master-option-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            container.querySelectorAll('.master-option-btn').forEach(b => {
              b.style.borderColor = '#e2e8f0';
              b.style.background = '#f1f5f9';
              b.style.color = '#0f172a';
            });
            btn.style.borderColor = '#3b82f6';
            btn.style.background = '#dbeafe';
            
            const answer = btn.dataset.index !== undefined ? parseInt(btn.dataset.index) : btn.dataset.value;
            self.submitMasterAnswer(slideNumber, answer, data);
          });
        });
      }
      
      // Submit cho câu hỏi điền (fill)
      const fillSubmit = container.querySelector('.master-submit-btn:not([style*="display"])');
      if ((qType === 'fill' || qType === 'nhaplieu') && fillSubmit) {
        // Đã có submit btn riêng cho fill
      }
      const fillInput = container.querySelector('.master-fill-input');
      const fillBtn = container.querySelector('.master-submit-btn');
      if (fillInput && fillBtn && (qType === 'fill' || qType === 'nhaplieu')) {
        fillBtn.addEventListener('click', () => {
          const answer = fillInput.value?.trim();
          if (answer) {
            self.submitMasterAnswer(slideNumber, answer, data);
            fillInput.disabled = true;
            fillBtn.style.display = 'none';
          }
        });
      }
    },
    
    /**
     * Gửi câu trả lời Master
     */
    submitMasterAnswer(slideNumber, answer, data) {
      const feedback = document.querySelector(`#masterFeedback${slideNumber}`);
      
      if (window.StudentSocket?.submitMasterAnswer) {
        window.StudentSocket.submitMasterAnswer({
          slideNumber: data.childSlideNumber || slideNumber,
          answer,
          responseTime: Date.now() - (this.gameState[slideNumber]?.startTime || Date.now()),
          studentName: window.StudentState?.studentName
        });
      }
      
      if (feedback) {
        feedback.innerHTML = '<div style="text-align:center;color:#10b981;font-weight:600;">✓ Đã gửi đáp án</div>';
      }
      
      // Disable các nút sau khi gửi
      document.querySelectorAll(`#masterQuestionArea${slideNumber} .master-option-btn`).forEach(btn => {
        btn.style.pointerEvents = 'none';
        btn.style.opacity = '0.7';
      });
    },
    
    /**
     * Hiển thị kết quả hoàn thành
     */
    showStudentFinished(slideNumber, data) {
      const questionArea = document.querySelector(`#masterQuestionArea${slideNumber}`);
      if (!questionArea) return;
      
      questionArea.innerHTML = `
        <div style="text-align:center;padding:24px;">
          <div style="font-size:48px;margin-bottom:12px;">🏆</div>
          <div style="font-size:18px;font-weight:700;color:#10b981;">Hoàn thành!</div>
          <div style="font-size:24px;font-weight:900;margin:12px 0;">${data.score || 0} điểm</div>
          <div style="color:#64748b;">Đúng ${data.correct || 0}/${data.total || 0} câu</div>
        </div>
      `;
    },
    
    /**
     * Hiển thị bảng xếp hạng cho student
     */
    showStudentResults(slideNumber, data) {
      const resultsEl = document.querySelector(`#masterResults${slideNumber}`);
      if (!resultsEl || !Array.isArray(data.players)) return;
      
      const sorted = [...data.players].sort((a, b) => (b.score || 0) - (a.score || 0));
      
      resultsEl.innerHTML = `
        <div style="background:#f8fafc;border-radius:8px;padding:12px;margin-top:12px;">
          <h4 style="margin:0 0 8px;font-size:14px;">🏆 Bảng xếp hạng</h4>
          ${sorted.slice(0, 10).map((p, i) => `
            <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #e2e8f0;">
              <span style="width:24px;text-align:center;font-weight:700;">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1)}</span>
              <span style="flex:1;">${utils.escapeHtml(p.name || 'Học sinh')}</span>
              <span style="font-weight:700;color:#3b82f6;">${p.score || 0}</span>
            </div>
          `).join('')}
        </div>
      `;
    },
    
    /**
     * Reset về trạng thái chờ
     */
    resetStudentView(slideNumber) {
      const statusEl = document.querySelector(`#masterStatus${slideNumber}`);
      const questionArea = document.querySelector(`#masterQuestionArea${slideNumber}`);
      
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = `
          <div class="waiting-indicator">
            <div class="spinner"></div>
            <p>Chờ giáo viên bắt đầu...</p>
          </div>
        `;
      }
      if (questionArea) {
        questionArea.style.display = 'none';
        questionArea.innerHTML = '';
      }
    },
    
    /**
     * Bind events cho teacher controls
     */
    bindTeacherEvents(host, slideNumber, childSlides) {
      const self = this;
      const startBtn = host.querySelector(`#btnStartMaster${slideNumber}`);
      const nextBtn = host.querySelector(`#btnNextQuestion${slideNumber}`);
      const endBtn = host.querySelector(`#btnEndMaster${slideNumber}`);
      
      // State cho game
      this.gameState[slideNumber] = {
        currentIndex: 0,
        started: false,
        childSlides
      };
      
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          // Gọi startMaster global function nếu có
          if (typeof window.startMaster === 'function') {
            window.startMaster({ slideNumber });
          } else if (typeof window.startSlideMasterGame === 'function') {
            window.startSlideMasterGame();
          }
          
          self.gameState[slideNumber].started = true;
          self.gameState[slideNumber].currentIndex = 0;
          
          startBtn.style.display = 'none';
          nextBtn.style.display = 'inline-block';
          endBtn.style.display = 'inline-block';
          
          // Hiển thị câu hỏi đầu tiên
          self.showTeacherCurrentQuestion(slideNumber, 0);
        });
      }
      
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          const state = self.gameState[slideNumber];
          if (state.currentIndex < childSlides.length - 1) {
            state.currentIndex++;
            self.showTeacherCurrentQuestion(slideNumber, state.currentIndex);
            
            // Emit next question event
            if (window.socket) {
              window.socket.emit('masterNextQuestion', {
                slideNumber,
                childIndex: state.currentIndex,
                question: childSlides[state.currentIndex]
              });
            }
          }
        });
      }
      
      if (endBtn) {
        endBtn.addEventListener('click', () => {
          self.gameState[slideNumber].started = false;
          
          startBtn.style.display = 'inline-block';
          nextBtn.style.display = 'none';
          endBtn.style.display = 'none';
          
          const currentQ = host.querySelector(`#masterCurrentQuestion${slideNumber}`);
          if (currentQ) currentQ.style.display = 'none';
          
          // Emit end event
          if (window.socket) {
            window.socket.emit('masterEnded', { slideNumber });
          }
        });
      }
      
      // Click on child cards
      host.querySelectorAll('.child-card').forEach(card => {
        card.addEventListener('click', () => {
          const index = parseInt(card.dataset.index);
          if (self.gameState[slideNumber].started) {
            self.gameState[slideNumber].currentIndex = index;
            self.showTeacherCurrentQuestion(slideNumber, index);
          }
        });
      });
    },
    
    /**
     * Hiển thị câu hỏi hiện tại cho teacher
     */
    showTeacherCurrentQuestion(slideNumber, index) {
      const state = this.gameState[slideNumber];
      if (!state || !state.childSlides) return;
      
      const q = state.childSlides[index];
      if (!q) return;
      
      const container = document.querySelector(`#masterCurrentQuestion${slideNumber}`);
      if (!container) return;
      
      container.style.display = 'block';
      const contentEl = container.querySelector('.current-question-content');
      if (contentEl) {
        contentEl.innerHTML = `
          <div style="font-size:12px;color:#0369a1;margin-bottom:8px;">Câu ${index + 1}/${state.childSlides.length} • ${q.type || 'choice'}</div>
          <div style="font-size:15px;font-weight:600;">${utils.renderRichText(q.text || q.title || 'Câu hỏi')}</div>
          ${q.options ? `<div style="margin-top:8px;font-size:13px;color:#475569;">${utils.normalizeOptions(q.options).map((o, i) => `${utils.getOptionLetter(i)}. ${utils.escapeHtml(o)}`).join(' | ')}</div>` : ''}
        `;
      }
      
      // Highlight card đang active
      document.querySelectorAll(`[data-slide="${slideNumber}"].child-card`).forEach((card, i) => {
        card.style.background = i === index ? '#dbeafe' : '#f1f5f9';
        card.style.borderLeft = i === index ? '3px solid #3b82f6' : 'none';
      });
    },

    // Cập nhật trạng thái cho student
    updateStudentStatus(slideNumber, status) {
      const statusEl = document.querySelector(`#masterStatus${slideNumber}`);
      if (!statusEl) return;

      switch (status.state) {
        case 'waiting':
          statusEl.innerHTML = `
            <div class="waiting-indicator">
              <div class="spinner"></div>
              <p>Chờ giáo viên bắt đầu...</p>
            </div>
          `;
          break;

        case 'playing':
          statusEl.innerHTML = `
            <div class="playing-indicator">
              <p>🎯 Đang chơi - Câu ${status.current || 1}/${status.total || '?'}</p>
            </div>
          `;
          break;

        case 'finished':
          statusEl.innerHTML = `
            <div class="finished-indicator">
              <span class="trophy">🏆</span>
              <p>Hoàn thành!</p>
              <p class="score">Điểm: ${status.score || 0}</p>
            </div>
          `;
          break;
      }
    },

    // Cập nhật progress
    updateProgress(slideNumber, current, total) {
      const progressEl = document.querySelector(`#masterProgress${slideNumber}`);
      if (!progressEl) return;

      const percent = total > 0 ? (current / total * 100) : 0;
      progressEl.innerHTML = `
        <div class="progress-bar">
          <div class="progress-fill" style="width:${percent}%"></div>
        </div>
        <div class="progress-text">${current}/${total}</div>
      `;
    },

    // Cập nhật leaderboard cho teacher
    updateLeaderboard(slideNumber, players) {
      const leaderboardEl = document.querySelector(`#masterLeaderboard${slideNumber} .leaderboard-list`);
      if (!leaderboardEl || !Array.isArray(players)) return;

      if (players.length === 0) {
        leaderboardEl.innerHTML = '<div class="empty-state"><p>Chưa có điểm</p></div>';
        return;
      }

      // Sort by score descending
      const sorted = [...players].sort((a, b) => (b.score || 0) - (a.score || 0));

      leaderboardEl.innerHTML = sorted.map((p, i) => `
        <div class="leaderboard-item ${i < 3 ? 'top-' + (i + 1) : ''}">
          <span class="rank">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1)}</span>
          <span class="name">${utils.escapeHtml(p.name || 'Học sinh')}</span>
          <span class="score">${p.score || 0} điểm</span>
        </div>
      `).join('');
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('master', MasterRenderer);
  window.SlideRenderers?.register('game', MasterRenderer); // Alias
  window.MasterRenderer = MasterRenderer;
})();
