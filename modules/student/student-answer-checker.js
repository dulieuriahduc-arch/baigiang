/**
 * Student Answer Checker Module
 * Kiểm tra và chấm điểm câu trả lời
 * 
 * @module StudentAnswerChecker
 * @version 1.0.0
 * @requires SharedUtils
 * @requires StudentState
 */
(function() {
  'use strict';

  const AnswerChecker = {
    
    /**
     * Kiểm tra câu trả lời theo loại câu hỏi
     * @param {Object} params - Tham số kiểm tra
     * @returns {Object} Kết quả { isCorrect, userAnswer, correctAnswer, score, feedback }
     */
    check(params) {
      const { question, slideNumber, slideElement } = params;
      
      if (!question || !question.type) {
        return { isCorrect: null, error: 'Không có câu hỏi' };
      }
      
      var type = String(question.type).toLowerCase().trim();
      
      // Trích type thực từ questionDesign nếu type là info/masterinfor
      if (type === 'info' || type === 'masterinfor') {
        var dEls = question.questionDesign && question.questionDesign.elements;
        if (Array.isArray(dEls)) {
          for (var i = 0; i < dEls.length; i++) {
            var el = dEls[i];
            if (el && el.style && el.style._qRole === 'prompt' && el.style._qType) {
              type = String(el.style._qType);
              break;
            }
          }
        }
      }
      
      // Dispatch theo loại câu hỏi
      switch (type) {
        case 'choice':
          return this.checkChoice(question, slideNumber, slideElement);
          
        case 'multiple':
          return this.checkMultiple(question, slideNumber, slideElement);
          
        case 'boolean':
          return this.checkBoolean(question, slideNumber, slideElement);
          
        case 'fill':
          return this.checkFill(question, slideNumber, slideElement);
          
        case 'fillkeotha':
          return this.checkFillKeoTha(question, slideNumber, slideElement);
          
        case 'sort':
          return this.checkSort(question, slideNumber, slideElement);
          
        case 'fillblank':
          return this.checkFillBlank(question, slideNumber, slideElement);
          
        case 'sapxepcau':
          return this.checkSapXepCau(question, slideNumber, slideElement);
          
        case 'ghepnoi':
          return this.checkGhepNoi(question, slideNumber, slideElement);
          
        case 'ghephinh':
          return this.checkGhepHinh(question, slideNumber, slideElement);
          
        default:
          // Các loại không cần chấm: info, content, mindmap, upload, essay, etc.
          return { isCorrect: null, notGradable: true };
      }
    },
    
    /**
     * Kiểm tra câu trắc nghiệm đơn
     */
    checkChoice(q, slideNumber, slideEl) {
      const selected = slideEl?.querySelector('input[name="q' + slideNumber + '"]:checked');
      if (!selected) {
        return { isCorrect: null, error: 'Chưa chọn đáp án' };
      }
      
      const userAnswer = selected.value;
      const options = SharedUtils.normalizeOptions(q.options);
      const correctAnswers = SharedUtils.normalizeAnswer(q.answer);
      
      // So sánh: answer có thể là index (0,1,2...) hoặc text
      let isCorrect = false;
      const userIndex = parseInt(userAnswer, 10);
      
      for (const ans of correctAnswers) {
        const ansIndex = parseInt(ans, 10);
        if (!isNaN(ansIndex) && !isNaN(userIndex) && ansIndex === userIndex) {
          isCorrect = true;
          break;
        }
        // So sánh text
        if (options[userIndex] && this._normalizeText(options[userIndex]) === this._normalizeText(ans)) {
          isCorrect = true;
          break;
        }
      }
      
      return {
        isCorrect,
        userAnswer: options[userIndex] || userAnswer,
        correctAnswer: correctAnswers.map(a => {
          const idx = parseInt(a, 10);
          return !isNaN(idx) && options[idx] ? options[idx] : a;
        }).join(', '),
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu nhiều đáp án
     */
    checkMultiple(q, slideNumber, slideEl) {
      const checked = slideEl?.querySelectorAll('input[name="q' + slideNumber + '"]:checked') || [];
      if (checked.length === 0) {
        return { isCorrect: null, error: 'Chưa chọn đáp án' };
      }
      
      const options = SharedUtils.normalizeOptions(q.options);
      const correctAnswers = SharedUtils.normalizeAnswer(q.answer);
      
      // Lấy các index đã chọn
      const selectedIndices = Array.from(checked).map(cb => parseInt(cb.value, 10));
      
      // Chuyển correct answers thành indices
      const correctIndices = correctAnswers.map(a => {
        const idx = parseInt(a, 10);
        if (!isNaN(idx)) return idx;
        // Tìm index theo text
        return options.findIndex(opt => this._normalizeText(opt) === this._normalizeText(a));
      }).filter(i => i >= 0);
      
      // So sánh 2 mảng
      const isCorrect = this._arraysEqual(selectedIndices.sort(), correctIndices.sort());
      
      return {
        isCorrect,
        userAnswer: selectedIndices.map(i => options[i] || i).join(', '),
        correctAnswer: correctIndices.map(i => options[i] || i).join(', '),
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu Đúng/Sai
     */
    checkBoolean(q, slideNumber, slideEl) {
      // Hỗ trợ cả radio input và srs-boolean-btn (SlideRenderSimple)
      let selectedValue = null;
      const radioSelected = slideEl?.querySelector('input[name="q' + slideNumber + '"]:checked');
      if (radioSelected) {
        selectedValue = radioSelected.value;
      } else {
        const btnSelected = slideEl?.querySelector('.srs-boolean-btn.selected, .bool-btn.selected');
        if (btnSelected) selectedValue = btnSelected.dataset.value;
      }
      if (selectedValue === null) {
        return { isCorrect: null, error: 'Chưa chọn đáp án' };
      }
      
      const userAnswer = SharedUtils.normalizeBooleanAnswer(selectedValue);
      const correctAnswer = SharedUtils.normalizeBooleanAnswer(q.answer);
      
      if (userAnswer === null || correctAnswer === null) {
        return { isCorrect: null, error: 'Không thể xác định đáp án' };
      }
      
      const isCorrect = userAnswer === correctAnswer;
      
      return {
        isCorrect,
        userAnswer: userAnswer ? 'Đúng' : 'Sai',
        correctAnswer: correctAnswer ? 'Đúng' : 'Sai',
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu điền vào chỗ trống
     */
    checkFill(q, slideNumber, slideEl) {
      const inputs = slideEl?.querySelectorAll('input[type="text"].fill-blank-input, input.fill-input, input.srs-fill-input') || [];
      if (inputs.length === 0) {
        return { isCorrect: null, error: 'Không tìm thấy ô điền' };
      }
      
      const correctAnswers = SharedUtils.normalizeAnswer(q.answer);
      const userAnswers = Array.from(inputs).map(inp => inp.value.trim());
      
      // Kiểm tra từng ô
      let allCorrect = true;
      const results = [];
      
      for (let i = 0; i < userAnswers.length; i++) {
        const user = userAnswers[i];
        const correct = correctAnswers[i] || '';
        
        // Hỗ trợ nhiều đáp án đúng (phân tách bằng |)
        const acceptableAnswers = correct.split('|').map(a => this._normalizeText(a));
        const isMatch = acceptableAnswers.includes(this._normalizeText(user));
        
        if (!isMatch) allCorrect = false;
        results.push({ user, correct, isMatch });
      }
      
      return {
        isCorrect: allCorrect,
        userAnswer: userAnswers.join(', '),
        correctAnswer: correctAnswers.join(', '),
        details: results,
        score: allCorrect ? (q.score || 1) : 0
      };
    },

    /**
     * Kiểm tra câu điền khuyết (fillblank) - canvas native
     */
    checkFillBlank(q, slideNumber, slideEl) {
      var fbRoot = slideEl?.querySelector('.srs-fb-root');
      if (!fbRoot) return { isCorrect: null, error: 'Không tìm thấy vùng điền khuyết' };

      var fbMode = fbRoot.getAttribute('data-fb-mode') || 'select';
      var slots = fbRoot.querySelectorAll('.srs-fb-slot');
      if (slots.length === 0) return { isCorrect: null, error: 'Không tìm thấy ô trống' };

      var allCorrect = true;
      var userAnswers = [];
      var correctAnswers = [];

      slots.forEach(slot => {
        var correct = (slot.getAttribute('data-fb-answer') || '').trim();
        correctAnswers.push(correct);
        var userVal = '';
        if (fbMode === 'type') {
          var inp = slot.querySelector('.srs-fb-input');
          userVal = inp ? inp.value.trim() : '';
        } else {
          userVal = (slot.getAttribute('data-filled-word') || '').trim();
        }
        userAnswers.push(userVal);
        // Hỗ trợ nhiều đáp án bằng |
        var acceptables = correct.split('|').map(a => this._normalizeText(a));
        if (!acceptables.includes(this._normalizeText(userVal))) allCorrect = false;
      });

      return {
        isCorrect: allCorrect,
        userAnswer: userAnswers.join(', '),
        correctAnswer: correctAnswers.join(', '),
        score: allCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu điền kéo thả
     */
    checkFillKeoTha(q, slideNumber, slideEl) {
      const dropZones = slideEl?.querySelectorAll('.fill-drop-zone, .fillkeotha-drop') || [];
      if (dropZones.length === 0) {
        return { isCorrect: null, error: 'Không tìm thấy vùng thả' };
      }
      
      const correctAnswers = SharedUtils.normalizeAnswer(q.answer);
      const userAnswers = Array.from(dropZones).map(zone => {
        const item = zone.querySelector('.dragged-item, .fill-item');
        return item ? item.textContent.trim() : '';
      });
      
      let allCorrect = true;
      for (let i = 0; i < userAnswers.length; i++) {
        const correct = correctAnswers[i] || '';
        const acceptables = correct.split('|').map(a => this._normalizeText(a));
        if (!acceptables.includes(this._normalizeText(userAnswers[i]))) {
          allCorrect = false;
          break;
        }
      }
      
      return {
        isCorrect: allCorrect,
        userAnswer: userAnswers.join(', '),
        correctAnswer: correctAnswers.join(', '),
        score: allCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu sắp xếp thứ tự
     */
    checkSort(q, slideNumber, slideEl) {
      // Ưu tiên đọc từ drop zone (layout mới), fallback sang list cũ
      const dropZone = slideEl?.querySelector('.srs-sort-drop');
      const items = dropZone
        ? dropZone.querySelectorAll('.srs-sort-item')
        : (slideEl?.querySelectorAll('.sort-item, .sortable-item, .srs-sort-item') || []);
      if (items.length === 0) {
        return { isCorrect: null, error: 'Không tìm thấy items' };
      }

      const userOrder = Array.from(items).map(item => {
        const textEl = item.querySelector('.srs-sort-text');
        return String(item.dataset.value || (textEl ? textEl.textContent : item.textContent) || '').trim();
      });
      const correctOrder = SharedUtils.normalizeOptions(q.answer || q.options || '').map(s => String(s || '').trim()).filter(Boolean);

      const isCorrect = (correctOrder.length > 0)
        ? this._arraysEqual(
            userOrder.map(v => this._normalizeText(v)),
            correctOrder.map(v => this._normalizeText(v))
          )
        : false;
      
      return {
        isCorrect,
        userAnswer: userOrder.join(' → '),
        correctAnswer: (correctOrder.length ? correctOrder : Array.from({ length: items.length }, (_, i) => String(i))).join(' → '),
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu sắp xếp từ thành câu
     */
    checkSapXepCau(q, slideNumber, slideEl) {
      // Ưu tiên DOM mới (.srs-sort-drop)
      const dropZone = slideEl?.querySelector('.srs-sort-drop');
      if (dropZone) {
        const items = dropZone.querySelectorAll('.srs-sort-item');
        if (items.length === 0) {
          return { isCorrect: null, error: 'Chưa chọn từ nào' };
        }
        const userWords = Array.from(items).map(item => String(item.dataset.value || '').trim());
        const correctAns = String(q.answer || '').trim();
        const correctWords = correctAns.includes('/')
          ? correctAns.split('/').map(s => s.trim()).filter(Boolean)
          : correctAns.split(/\s+/).filter(Boolean);
        const isCorrect = userWords.length === correctWords.length &&
          userWords.every((w, i) => this._normalizeText(w) === this._normalizeText(correctWords[i]));
        return {
          isCorrect,
          userAnswer: userWords.join(' '),
          correctAnswer: correctWords.join(' '),
          score: isCorrect ? (q.score || 1) : 0
        };
      }
      // Fallback: DOM cũ
      const container = slideEl?.querySelector('.sapxepcau-answer, .sentence-builder') || slideEl;
      const items = container?.querySelectorAll('.word-item, .sapxepcau-word') || [];
      
      if (items.length === 0) {
        return { isCorrect: null, error: 'Không tìm thấy từ' };
      }
      
      const userSentence = Array.from(items).map(item => item.textContent.trim()).join(' ');
      const correctSentence = String(q.answer || '').trim();
      
      const isCorrect = this._normalizeText(userSentence) === this._normalizeText(correctSentence);
      
      return {
        isCorrect,
        userAnswer: userSentence,
        correctAnswer: correctSentence,
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu ghép nối
     */
    checkGhepNoi(q, slideNumber, slideEl) {
      const container = slideEl?.querySelector(`#matchContainer${slideNumber}`);
      const runtimeMatches = container && container._matches instanceof Map ? container._matches : null;
      if (runtimeMatches && runtimeMatches.size > 0) {
        const expectedPairs = SharedUtils.normalizeOptions(q.answer)
          .map((line) => {
            const s = String(line || '');
            const idx = s.indexOf('_');
            if (idx < 0) return null;
            return {
              left: this._normalizeText(s.slice(0, idx).trim()),
              right: this._normalizeText(s.slice(idx + 1).trim())
            };
          })
          .filter(Boolean);

        let allCorrect = true;
        runtimeMatches.forEach((rightText, leftIdx) => {
          const leftEl = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
          const leftText = this._normalizeText(String(leftEl?.dataset?.key || leftEl?.textContent || '').trim());
          const rightNorm = this._normalizeText(String(rightText || '').trim());
          const ok = expectedPairs.some((p) => p.left === leftText && p.right === rightNorm);
          if (!ok) allCorrect = false;
        });
        if (runtimeMatches.size !== expectedPairs.length) allCorrect = false;

        return {
          isCorrect: allCorrect,
          userAnswer: Array.from(runtimeMatches.entries()).map(([l, r]) => `${l}:${r}`).join(', '),
          correctAnswer: expectedPairs.map((p) => `${p.left}-${p.right}`).join(', '),
          score: allCorrect ? (q.score || 1) : 0
        };
      }

      const pairs = slideEl?.querySelectorAll('.match-pair, .ghepnoi-pair') || [];
      
      // Lấy thứ tự hiện tại của cột phải
      const rightItems = slideEl?.querySelectorAll('.right-column .match-item, .ghepnoi-right .sortable-item') || [];
      const currentOrder = Array.from(rightItems).map(item => 
        parseInt(item.dataset.index || item.dataset.originalIndex, 10)
      );
      
      // Thứ tự đúng: 0, 1, 2...
      const correctOrder = Array.from({ length: currentOrder.length }, (_, i) => i);
      
      const isCorrect = this._arraysEqual(currentOrder, correctOrder);
      
      return {
        isCorrect,
        userAnswer: currentOrder.join(', '),
        correctAnswer: correctOrder.join(', '),
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    /**
     * Kiểm tra câu ghép hình
     */
    checkGhepHinh(q, slideNumber, slideEl) {
      const container = slideEl?.querySelector(`#puzzleContainer${slideNumber}`);
      const runtimeMatches = container && container._matches instanceof Map ? container._matches : null;
      if (runtimeMatches && runtimeMatches.size > 0) {
        const expectedPairs = SharedUtils.normalizeOptions(q.answer)
          .map((line) => {
            const s = String(line || '');
            const idx = s.indexOf('_');
            if (idx < 0) return null;
            return {
              left: this._normalizeText(s.slice(0, idx).trim()),
              right: this._normalizeText(s.slice(idx + 1).trim())
            };
          })
          .filter(Boolean);

        let allCorrect = true;
        runtimeMatches.forEach((rightText, leftIdx) => {
          const leftEl = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
          const leftKey = this._normalizeText(String(leftEl?.dataset?.key || '').trim());
          const rightNorm = this._normalizeText(String(rightText || '').trim());
          const ok = expectedPairs.some((p) => p.left === leftKey && p.right === rightNorm);
          if (!ok) allCorrect = false;
        });
        if (runtimeMatches.size !== expectedPairs.length) allCorrect = false;

        return {
          isCorrect: allCorrect,
          userAnswer: Array.from(runtimeMatches.entries()).map(([l, r]) => `${l}:${r}`).join(', '),
          correctAnswer: expectedPairs.map((p) => `${p.left}-${p.right}`).join(', '),
          score: allCorrect ? (q.score || 1) : 0
        };
      }

      // Tương tự ghepnoi nhưng với hình ảnh
      const rightItems = slideEl?.querySelectorAll('.ghephinh-right .sortable-item, .image-match-right .match-item') || [];
      const currentOrder = Array.from(rightItems).map(item => 
        parseInt(item.dataset.index || item.dataset.originalIndex, 10)
      );
      
      const correctOrder = Array.from({ length: currentOrder.length }, (_, i) => i);
      const isCorrect = this._arraysEqual(currentOrder, correctOrder);
      
      return {
        isCorrect,
        userAnswer: currentOrder.join(', '),
        correctAnswer: correctOrder.join(', '),
        score: isCorrect ? (q.score || 1) : 0
      };
    },
    
    // ===== HELPER METHODS =====
    
    /**
     * Chuẩn hóa text để so sánh (giữ nguyên dấu tiếng Việt)
     */
    _normalizeText(text) {
      if (!text) return '';
      return String(text)
        .normalize('NFC')
        .toLowerCase()
        .trim()
        .replace(/\s+/g, ' ');
    },
    
    /**
     * So sánh 2 mảng
     */
    _arraysEqual(a, b) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (String(a[i]) !== String(b[i])) return false;
      }
      return true;
    },
    
    /**
     * Hiển thị feedback + highlight đáp án đúng/sai trên option
     * @param {Object} result - Kết quả từ check()
     * @param {HTMLElement} slideEl - Slide element
     * @param {Object} question - Dữ liệu câu hỏi (optional)
     */
    showFeedback(result, slideEl, question) {
      if (!slideEl || result.isCorrect === null) return;

      const submitBtn = slideEl.querySelector('.submit-btn, .srs-submit, button[onclick*="checkAnswer"], button[onclick*="submitChoice"], button[onclick*="submitAnswer"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.style.display = 'none';
      }
      
      // Thêm class kết quả
      slideEl.classList.add(result.isCorrect ? 'answered-correct' : 'answered-wrong');
      
      // Highlight từng option cho choice/multiple/boolean
      const q = question || {};
      const type = String(q.type || '').toLowerCase();
      if (type === 'choice' || type === 'multiple' || type === 'boolean') {
        this._highlightOptions(slideEl, q, type);
      }
      // Vẽ đường nối màu xanh/đỏ cho ghepnoi sau khi nộp
      if (type === 'ghepnoi' || type === 'noighep') {
        this._revealGhepNoiLines(slideEl, q);
      }
      
      // Tạo/cập nhật feedback element
      let feedback = slideEl.querySelector('.answer-feedback, .feedback, [id^="fb"], [id^="feedback"]');
      if (!feedback) {
        feedback = document.createElement('div');
        feedback.className = 'answer-feedback';
        // Thêm vào cuối question-footer nếu có, nếu không thêm cuối slide
        const footer = slideEl.querySelector('.question-footer');
        if (footer) {
          footer.insertBefore(feedback, footer.firstChild);
        } else {
          slideEl.appendChild(feedback);
        }
      }
      
      if (result.isCorrect) {
        feedback.innerHTML = '<div class="answer-feedback-box correct">🎉 Chính xác!</div>';
      } else {
        feedback.innerHTML = '<div class="answer-feedback-box wrong">❌ Chưa đúng</div>';
      }
    },
    
    /**
     * Vẽ đường nối màu xanh/đỏ sau khi học sinh nộp ghepnoi
     */
    _revealGhepNoiLines(slideEl, q) {
      if (!window.GhepNoiRenderer) return;
      // Tìm slideNumber từ id của slide element (dạng "slide{n}")
      const slideNumber = parseInt((slideEl.id || '').replace('slide', ''), 10);
      if (!slideNumber) return;
      const container = slideEl.querySelector(`#matchContainer${slideNumber}`);
      if (!container) return;
      const norm = (t) => String(t || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
      const ru = window.SlideRenderUtils || window.SharedUtils;
      const rawPairs = ru?.normalizeOptions?.(q.answer) || (Array.isArray(q.answer) ? q.answer : []);
      const expectedPairs = rawPairs.map(p => {
        const s = String(p || '');
        const idx = s.indexOf('_');
        if (idx < 0) return null;
        return { left: norm(s.slice(0, idx)), right: norm(s.slice(idx + 1)) };
      }).filter(Boolean);
      if (!expectedPairs.length) return;
      container.style.pointerEvents = 'none';
      container.classList.add('revealed');
      const matchesMap = container._matches instanceof Map ? container._matches : null;
      GhepNoiRenderer.revealLines(container, slideNumber, matchesMap, expectedPairs);
    },

    /**
     * Highlight option đúng/sai (xanh/đỏ) trên các option items
     */
    _highlightOptions(slideEl, q, type) {
      // Hỗ trợ cả .srs-option, .option-item, label, và .srs-boolean-btn
      let optionItems;
      if (type === 'boolean') {
        optionItems = slideEl.querySelectorAll('.srs-boolean-btn, .bool-btn, .option-item');
      } else {
        optionItems = slideEl.querySelectorAll('.option-item, .srs-option, label:has(input[type="radio"]), label:has(input[type="checkbox"])');
      }
      if (!optionItems.length) return;
      
      // Xác định correct indices
      let correctIndices = [];
      if (type === 'boolean') {
        const boolAns = q.answer;
        if (boolAns === true || boolAns === 'true' || boolAns === 1 || boolAns === '1' || String(boolAns).toLowerCase() === 'đúng') {
          correctIndices = [0];
        } else {
          correctIndices = [1];
        }
      } else if (type === 'choice') {
        const ans = q.answer;
        if (typeof ans === 'number') correctIndices = [ans];
        else if (Array.isArray(ans)) correctIndices = [parseInt(ans[0])];
        else if (!isNaN(parseInt(ans))) correctIndices = [parseInt(ans)];
      } else if (type === 'multiple') {
        if (Array.isArray(q.answer)) {
          correctIndices = q.answer.map(function(a) { return parseInt(a); }).filter(function(n) { return !isNaN(n); });
        }
      }
      
      // Highlight
      optionItems.forEach(function(el, i) {
        var isCorrect = correctIndices.includes(i);
        var isSelected = el.classList.contains('selected') || el.querySelector('input:checked');
        var icon = el.querySelector('.answer-mark');
        
        // Disable click
        el.style.pointerEvents = 'none';

        if (icon) icon.remove();

        if (isSelected) {
          el.style.background = 'linear-gradient(135deg, #e0f2fe, #bfdbfe)';
          el.style.border = '2px solid #3b82f6';
          el.style.boxShadow = '0 4px 16px rgba(59,130,246,0.22)';
          el.style.fontWeight = '700';
          el.style.opacity = '1';
          icon = document.createElement('span');
          icon.className = 'answer-mark';
          icon.style.cssText = 'margin-left:auto; font-weight:bold; font-size:18px; color:#1d4ed8; flex-shrink:0;';
          icon.textContent = ' •';
          el.appendChild(icon);
        } else {
          el.style.background = '';
          el.style.border = '';
          el.style.boxShadow = '';
          el.style.fontWeight = '';
          el.style.opacity = '0.55';
        }
      });
    }
  };

  // Export
  window.StudentAnswerChecker = AnswerChecker;
  
  console.log('✅ StudentAnswerChecker module loaded');
  
  // ==================== GLOBAL ADAPTER FUNCTIONS ====================
  // Các hàm này được gọi bởi SlideRenderers khi render với mode: 'student'
  
  // Trắc nghiệm đơn - chọn đáp án
  window.selectChoice = function(el, slideNumber, idx) {
    const slideEl = document.getElementById('slide' + slideNumber);
    if (!slideEl) return;
    
    // Bỏ chọn tất cả
    slideEl.querySelectorAll('.option-item').forEach(item => {
      item.classList.remove('selected');
      const input = item.querySelector('input');
      if (input) input.checked = false;
    });
    
    // Chọn option này
    el.classList.add('selected');
    const input = el.querySelector('input');
    if (input) input.checked = true;
  };
  
  // Trắc nghiệm nhiều đáp án - toggle chọn
  window.toggleMultiple = function(el, slideNumber, idx) {
    el.classList.toggle('selected');
    const input = el.querySelector('input');
    if (input) input.checked = el.classList.contains('selected');
  };
  
  // Boolean - nộp đáp án đúng/sai
  window.submitBoolean = function(slideNumber, value) {
    const slideEl = document.getElementById('slide' + slideNumber);
    if (!slideEl) return;
    
    // Đánh dấu nút được chọn
    slideEl.querySelectorAll('.bool-btn').forEach(btn => {
      btn.classList.remove('selected');
    });
    const selectedBtn = value ? slideEl.querySelector('.true-btn') : slideEl.querySelector('.false-btn');
    if (selectedBtn) selectedBtn.classList.add('selected');
    
    // Kiểm tra đáp án
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp đáp án nhiều đáp án
  window.submitMultiple = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp đáp án điền từ
  window.submitFill = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp đáp án điền kéo thả
  window.submitFillKeoTha = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp đáp án sắp xếp
  window.submitSort = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp đáp án sắp xếp câu
  window.submitSapXepCau = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Reset ghép nối
  window.resetGhepnoi = function(slideNumber) {
    const leftContainer = document.getElementById('ghep-left-' + slideNumber);
    const rightContainer = document.getElementById('ghep-right-' + slideNumber);
    
    if (!leftContainer || !rightContainer) return;
    
    // Di chuyển tất cả items từ slots về right container
    leftContainer.querySelectorAll('.slot-body .ghep-item').forEach(item => {
      rightContainer.appendChild(item);
    });
    
    // Xóa class filled
    leftContainer.querySelectorAll('.slot-body').forEach(slot => {
      slot.innerHTML = '';
    });
  };
  
  // Reset ghép hình
  window.resetGhephinh = function(slideNumber) {
    window.resetGhepnoi(slideNumber);
  };
  
  // Nộp đáp án ghép nối
  window.submitGhepNoi = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp đáp án ghép hình
  window.submitGhepHinh = function(slideNumber) {
    if (window.checkAnswer) {
      window.checkAnswer(slideNumber);
    }
  };
  
  // Nộp bài essay
  window.submitEssay = function(slideNumber) {
    const slideEl = document.getElementById('slide' + slideNumber);
    if (!slideEl) return;
    
    const textarea = slideEl.querySelector('.essay-input, textarea, [contenteditable]');
    const content = textarea?.value || textarea?.innerText || textarea?.innerHTML || '';
    
    if (!content.trim()) {
      alert('Vui lòng nhập nội dung bài viết!');
      return;
    }
    
    // Gọi StudentSubmission nếu có
    if (window.StudentSubmission?.submitEssay) {
      window.StudentSubmission.submitEssay({ slideNumber, content });
    }
  };
  
  // Nộp file upload
  window.submitUpload = function(slideNumber) {
    // Gọi StudentSubmission nếu có
    if (window.StudentSubmission?.submitUpload) {
      window.StudentSubmission.submitUpload({ slideNumber });
    }
  };
  
  // Quan tâm - gửi từ khóa
  window.submitQuantam = function(slideNumber) {
    const input = document.getElementById('quantam' + slideNumber) || 
                  document.querySelector('#slide' + slideNumber + ' .quantam-input');
    const keyword = input?.value?.trim();
    
    if (!keyword) {
      alert('Vui lòng nhập từ khóa!');
      return;
    }
    
    // Emit qua socket nếu có
    if (window.StudentSocket?.submitQuanTam) {
      window.StudentSocket.submitQuanTam(slideNumber, keyword);
    } else if (window.StudentSocket?.socket) {
      window.StudentSocket.socket.emit('submitQuanTam', { slideNumber, word: keyword, studentName: window.StudentState?.studentName });
    }
    
    if (input) input.value = '';
  };
  
  // Bình chọn sao - chọn số sao
  window.selectStar = function(slideNumber, starValue) {
    const slideEl = document.getElementById('slide' + slideNumber);
    if (!slideEl) return;
    
    slideEl.querySelectorAll('.star').forEach((star, i) => {
      star.textContent = (i < starValue) ? '★' : '☆';
      star.style.color = (i < starValue) ? '#fbbf24' : '#d1d5db';
    });
    
    slideEl.dataset.selectedStars = starValue;
  };
  
  // Bình chọn sao - gửi
  window.submitStarVote = function(slideNumber) {
    // Lấy giá trị từ container starRating (được set bởi binhchonsao renderer)
    const starRating = document.getElementById('starRating' + slideNumber);
    const slideEl = document.getElementById('slide' + slideNumber);
    const stars = parseInt(starRating?.dataset.value || slideEl?.dataset.selectedStars || '0', 10);
    
    if (!stars) {
      alert('Vui lòng chọn số sao!');
      return;
    }
    
    // Emit qua socket nếu có
    if (window.StudentSocket?.submitStarVote) {
      window.StudentSocket.submitStarVote(slideNumber, stars);
    } else if (window.StudentSocket?.socket) {
      window.StudentSocket.socket.emit('submitStarVote', { slideNumber, stars, studentName: window.StudentState?.studentName });
    }
  };
  
  // Handle file upload
  window.handleUpload = function(slideNumber, input) {
    const file = input?.files?.[0];
    if (!file) return;
    
    const preview = document.getElementById('uploadPreview' + slideNumber);
    if (preview) {
      preview.innerHTML = `<div style="padding:12px; background:#f0fdf4; border-radius:8px; color:#15803d;">📁 ${file.name} (${(file.size / 1024).toFixed(1)} KB)</div>`;
    }
  };
  
  // Drag-drop cho fillkeotha
  window.dragFillOption = function(event, text) {
    event.dataTransfer.setData('text/plain', text);
  };
  
  window.dropFill = function(event, slideNumber, blankIndex) {
    event.preventDefault();
    const text = event.dataTransfer.getData('text/plain');
    event.target.textContent = text;
    event.target.classList.add('filled');
  };
  
  // ==================== MAIN CHECK ANSWER FUNCTION ====================
  // Hàm global checkAnswer - được gọi bởi tất cả các nút "Nộp bài"
  window.checkAnswer = function(slideNumber) {
    const state = window.StudentState;
    
    if (!state) {
      console.warn('[checkAnswer] StudentState chưa sẵn sàng');
      return;
    }
    
    // Chống double submit
    state.answeredSlides = state.answeredSlides || new Set();
    if (state.answeredSlides.has(slideNumber)) {
      console.warn('[checkAnswer] Slide', slideNumber, 'đã trả lời rồi');
      return;
    }
    
    // Lấy question từ StudentState (thay vì StudentCore)
    const qIndex = state.hasTitleSlide ? slideNumber - 2 : slideNumber - 1;
    const question = (qIndex >= 0 && state.questions && qIndex < state.questions.length) ? state.questions[qIndex] : null;
    if (!question) {
      console.warn('[checkAnswer] Không tìm thấy câu hỏi cho slide:', slideNumber);
      return;
    }
    
    const slideEl = document.getElementById('slide' + slideNumber);
    if (!slideEl) {
      console.warn('[checkAnswer] Không tìm thấy slide element:', slideNumber);
      return;
    }
    
    // Kiểm tra đáp án
    const result = AnswerChecker.check({ question, slideNumber, slideElement: slideEl });
    
    // Nếu chưa chọn gì thì không submit
    if (result.isCorrect === null && result.error) {
      if (window.StudentUI?.toast) {
        window.StudentUI.toast(result.error, 'warning');
      } else {
        alert(result.error);
      }
      return;
    }
    
    // Đánh dấu đã trả lời TRƯỚC khi xử lý (chống race condition)
    state.answeredSlides.add(slideNumber);
    
    // Disable nút submit
    const submitBtn = slideEl.querySelector('.submit-btn, .srs-submit, button[onclick*="checkAnswer"], button[onclick*="submitChoice"], button[onclick*="submitAnswer"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.style.opacity = '0.4';
      submitBtn.style.cursor = 'not-allowed';
      submitBtn.style.pointerEvents = 'none';
      submitBtn.style.background = '#94a3b8';
      submitBtn.style.color = '#fff';
      submitBtn.textContent = '✓ Đã gửi';
    }
    
    // KHÔNG hiển thị feedback ngay - chờ GV bấm "Xem đáp án"
    // Lưu kết quả vào _pendingResults để hiển thị khi GV reveal
    if (!window._pendingResults) window._pendingResults = {};
    window._pendingResults[slideNumber] = { result, slideEl, question };
    
    // Hiển thị "Đã gửi bài - chờ GV"
    let feedback = slideEl.querySelector('.answer-feedback, .feedback, [id^="fb"], [id^="feedback"]');
    if (!feedback) {
      feedback = document.createElement('div');
      feedback.className = 'answer-feedback';
      const footer = slideEl.querySelector('.question-footer, .srs-footer');
      if (footer) {
        footer.insertBefore(feedback, footer.firstChild);
      } else {
        slideEl.appendChild(feedback);
      }
    }
    feedback.innerHTML = '<div class="answer-feedback-box" style="background:#f0f9ff;color:#0369a1;border:2px solid #7dd3fc;border-radius:10px;padding:12px 20px;text-align:center;font-weight:600;">✅ Đã gửi bài — chờ giáo viên công bố đáp án</div>';
    
    // Cập nhật điểm nội bộ (chưa hiện cho HS)
    if (result.isCorrect) {
      const points = question.points || 10;
      state.score = (state.score || 0) + points;
    }
    
    // Cập nhật state
    state.markAnswered(slideNumber, result.isCorrect);
    
    // Lưu kết quả
    state.results = state.results || {};
    state.results[slideNumber] = {
      isCorrect: result.isCorrect,
      userAnswer: result.userAnswer,
      correctAnswer: result.correctAnswer,
      timestamp: Date.now()
    };
    
    // Gửi lên server qua socket
    try {
      if (window.StudentSocket?.submitAnswer) {
        // Trích type thực từ questionDesign
        var effectiveType = String(question.type || '').toLowerCase();
        var _dEls = question.questionDesign && question.questionDesign.elements;
        if ((effectiveType === 'info' || effectiveType === 'masterinfor') && Array.isArray(_dEls)) {
          for (var k = 0; k < _dEls.length; k++) {
            if (_dEls[k] && _dEls[k].style && _dEls[k].style._qRole === 'prompt' && _dEls[k].style._qType) {
              effectiveType = String(_dEls[k].style._qType); break;
            }
          }
        }
        window.StudentSocket.submitAnswer({
          slideNumber,
          answer: result.userAnswer,
          questionType: effectiveType,
          isCorrect: result.isCorrect
        });
      } else {
        console.warn('[checkAnswer] StudentSocket chưa sẵn sàng, cho phép thử lại');
        state.answeredSlides.delete(slideNumber);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.style.opacity = '';
          submitBtn.style.cursor = '';
          submitBtn.style.pointerEvents = '';
          submitBtn.style.background = '';
          submitBtn.style.color = '';
          submitBtn.textContent = 'Gửi';
        }
        if (window.StudentUI?.toast) {
          window.StudentUI.toast('Chưa kết nối server. Vui lòng thử lại.', 'warning');
        }
        return;
      }
    } catch (err) {
      console.error('[checkAnswer] Lỗi gửi socket:', err);
      state.answeredSlides.delete(slideNumber);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.style.opacity = '';
        submitBtn.style.cursor = '';
        submitBtn.style.pointerEvents = '';
        submitBtn.style.background = '';
        submitBtn.style.color = '';
        submitBtn.textContent = 'Gửi';
      }
      if (window.StudentUI?.toast) {
        window.StudentUI.toast('Lỗi gửi bài. Vui lòng thử lại.', 'error');
      }
      return;
    }
    
    console.log('[checkAnswer] Slide', slideNumber, ':', result.isCorrect ? 'Đúng' : 'Sai');
  };
})();

