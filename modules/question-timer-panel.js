/**
 * QuestionTimerPanel - Nhóm nút câu hỏi trong toolbar + popup chi tiết
 * Hiện cùng nhóm với toolbar #fullscreenToggle, chỉ trên slide câu hỏi
 * Bấm nút → mở popup modal chi tiết
 */
(function() {
  'use strict';

  const QTP = {
    currentSlide: 0,
    timerState: {},
    _groupEl: null,
    _overlayEl: null,
    _popupEl: null,
    _openPopup: null,
    _popupAnchorEl: null,
    _popupFixedPos: null,

    init() {
      this._injectCSS();
      this._createElements();
    },

    show(slideNum) {
      this.currentSlide = slideNum;
      if (!this._groupEl) this._createElements();
      this._groupEl.style.display = 'flex';
      // Ẩn nút timer dock cũ khi QTP hiện
      const dockBtn = document.getElementById('timerDockBtn');
      if (dockBtn) dockBtn.style.display = 'none';
      this._autoSetTimer(slideNum);
      this._updateButtons();
    },

    setSlide(slideNum) {
      const next = Number(slideNum) || 0;
      if (next <= 0) return;
      this.currentSlide = next;
      if (!this._groupEl) this._createElements();
      this._autoSetTimer(next);
      this._updateButtons();
    },

    hide() {
      if (this._groupEl) this._groupEl.style.display = 'none';
      if (this._widgetEl) this._widgetEl.style.display = 'none';
      this.closePopup();
      const dockBtn = document.getElementById('timerDockBtn');
      if (dockBtn) dockBtn.style.display = '';
    },

    isVisible() { return this._groupEl && this._groupEl.style.display !== 'none'; },

    _autoSetTimer(slideNum) {
      const q = window.questions?.[slideNum - 1];
      if (!q) return;
      const st = this._getTimerState(slideNum);
      if (st.running || st.expired) return;
      if (q.timeLimitSec && Number(q.timeLimitSec) > 0 && st.totalSec === 0) {
        st.totalSec = Number(q.timeLimitSec);
        st.remainingSec = Number(q.timeLimitSec);
        st.expired = false;
        st.allowLate = false;
        this._updateButtons();
      }
    },

    _getTimerState(slideNum) {
      if (!this.timerState[slideNum]) {
        this.timerState[slideNum] = { totalSec: 0, remainingSec: 0, running: false, intervalId: null, expired: false, allowLate: false };
      }
      return this.timerState[slideNum];
    },

    _canRevealAnswer(slideNum) {
      const num = Number(slideNum) || 0;
      if (num < 1) return false;
      try {
        if (typeof window.isQuestionSlide === 'function' && window.isQuestionSlide(num)) return true;
      } catch (_) {}
      const q = window.questions?.[num - 1];
      if (!q || typeof q !== 'object') return false;
      const type = String(q.type || '').toLowerCase();
      if ([
        'tracnghiem', 'nhaplieu', 'hoanvi', 'noighep', 'truefalse', 'quiz', 'poll', 'ranking', 'wordcloud', 'paint', 'starvote',
        'choice', 'multiple', 'boolean', 'fill', 'fillkeotha', 'sort', 'sapxepcau', 'ghepnoi', 'ghephinh'
      ].includes(type)) return true;
      if ((type === 'info' || type === 'masterinfor') && q.design) {
        const pages = Array.isArray(q.design.pages) ? q.design.pages : [];
        if (pages.some(p => Array.isArray(p.elements) && p.elements.some(e => e && e.style && e.style._qRole === 'prompt'))) {
          return true;
        }
      }
      return type === 'essay' && String(q.modelAnswer || '').trim().length > 0;
    },

    setTimer(seconds) {
      const st = this._getTimerState(this.currentSlide);
      if (st.running) return;
      st.totalSec = seconds; st.remainingSec = seconds; st.expired = false; st.allowLate = false;
      this._updateButtons();
      if (this._openPopup === 'timer') this._renderTimerPopup();
    },

    startTimer() {
      const slideNum = this.currentSlide;
      const st = this._getTimerState(slideNum);
      if (st.running) return;
      if (st.totalSec <= 0) st.totalSec = st.remainingSec = 60;
      st.running = true; st.expired = false; st.allowLate = false;
      if (window.socket) {
        window.socket.emit('timerStart', { minutes: 0, seconds: st.remainingSec });
        window.socket.emit('questionTimerStart', { slideNumber: slideNum, durationSec: st.totalSec });
      }
      st.intervalId = setInterval(() => {
        st.remainingSec = Math.max(0, st.remainingSec - 1);
        this._updateButtons();
        if (this._openPopup === 'timer') this._renderTimerPopup();
        if (st.remainingSec <= 0) {
          clearInterval(st.intervalId); st.intervalId = null;
          st.running = false; st.expired = true;
          this._onTimerExpired(slideNum);
        }
      }, 1000);
      this._updateButtons();
      if (this._openPopup === 'timer') this._renderTimerPopup();
    },

    pauseTimer() {
      const st = this._getTimerState(this.currentSlide);
      if (!st.running) return;
      st.running = false;
      if (st.intervalId) { clearInterval(st.intervalId); st.intervalId = null; }
      if (window.socket) window.socket.emit('timerPause');
      this._updateButtons();
      if (this._openPopup === 'timer') this._renderTimerPopup();
    },

    extendTimer(extraSec) {
      const slideNum = this.currentSlide;
      const st = this._getTimerState(slideNum);
      st.remainingSec += extraSec; st.totalSec += extraSec; st.expired = false;
      if (!st.running) {
        st.running = true;
        if (window.socket) window.socket.emit('questionTimerExtend', { slideNumber: slideNum, extraSec });
        st.intervalId = setInterval(() => {
          st.remainingSec = Math.max(0, st.remainingSec - 1);
          this._updateButtons();
          if (this._openPopup === 'timer') this._renderTimerPopup();
          if (st.remainingSec <= 0) {
            clearInterval(st.intervalId); st.intervalId = null;
            st.running = false; st.expired = true;
            this._onTimerExpired(slideNum);
          }
        }, 1000);
      } else {
        if (window.socket) window.socket.emit('questionTimerExtend', { slideNumber: slideNum, extraSec });
      }
      this._updateButtons();
      if (this._openPopup === 'timer') this._renderTimerPopup();
    },

    toggleAllowLate() {
      const st = this._getTimerState(this.currentSlide);
      st.allowLate = !st.allowLate;
      if (window.socket) window.socket.emit('questionTimerAllowLate', { slideNumber: this.currentSlide, allow: st.allowLate });
      this._updateButtons();
      if (this._openPopup === 'timer') this._renderTimerPopup();
    },

    applyCustomTimer(value) {
      const raw = String(value || '').trim();
      const match = raw.match(/^(\d{1,3})\s*[:.]\s*(\d{1,2})$/);
      if (!match) return false;
      const minutes = Math.max(0, Number(match[1]) || 0);
      const seconds = Math.max(0, Math.min(59, Number(match[2]) || 0));
      const total = (minutes * 60) + seconds;
      if (total <= 0) return false;
      this.setTimer(total);
      return true;
    },

    _onTimerExpired(slideNum) {
      if (window.socket) window.socket.emit('questionTimerExpired', { slideNumber: slideNum });
      // Tự động khoá trả lời
      const st = this._getTimerState(slideNum);
      st.allowLate = false;
      if (window.socket) window.socket.emit('questionTimerAllowLate', { slideNumber: slideNum, allow: false });
      // Tự động xem đáp án + hiện kết quả
      setTimeout(() => {
        if (typeof window.revealPreviewAnswer === 'function') window.revealPreviewAnswer(slideNum);
      }, 500);
      this._updateButtons();
      if (this._openPopup === 'timer') this._renderTimerPopup();
    },

    // ===== UI =====
    _createElements() {
      if (this._groupEl) return;
      const toolbar = document.getElementById('fullscreenToggle');
      if (!toolbar) return;

      const group = document.createElement('div');
      group.id = 'qtpGroup';
      group.className = 'tb-group tb-compact-hide';
      group.style.display = 'none';
      const chatBtn = toolbar.querySelector('#chatBtn');
      const chatGroup = chatBtn ? chatBtn.closest('.tb-group') : null;

      // Nhóm nút học sinh luôn hiện (không phụ thuộc vào loại slide)
      const studentsGroup = document.createElement('div');
      studentsGroup.id = 'qtpStudentsGroup';
      studentsGroup.className = 'tb-group';
      if (chatGroup && chatGroup.parentElement === toolbar) {
        toolbar.insertBefore(studentsGroup, chatGroup.nextSibling);
        toolbar.insertBefore(group, studentsGroup.nextSibling);
      } else {
        toolbar.insertBefore(studentsGroup, toolbar.firstChild);
        toolbar.insertBefore(group, studentsGroup.nextSibling);
      }
      this._studentsBtnGroupEl = studentsGroup;
      this._groupEl = group;

      // Overlay
      const overlay = document.createElement('div');
      overlay.id = 'qtpOverlay';
      overlay.className = 'qtp-overlay';
      overlay.onclick = () => this.closePopup();
      document.body.appendChild(overlay);
      this._overlayEl = overlay;

      // Popup
      const popup = document.createElement('div');
      popup.id = 'qtpPopup';
      popup.className = 'qtp-popup';
      popup.addEventListener('pointerenter', () => {
        popup.dataset.hovering = '1';
      });
      popup.addEventListener('pointerleave', () => {
        popup.dataset.hovering = '';
        this._scheduleTimerAutoHide();
      });
      document.body.appendChild(popup);
      this._popupEl = popup;

      // Timer widget (nhỏ 5%, trong suốt, kéo thả được)
      const widget = document.createElement('div');
      widget.id = 'qtpTimerWidget';
      widget.className = 'qtp-timer-widget';
      widget.style.display = 'none';
      widget.title = 'Đồng hồ đếm ngược';
      widget.innerHTML = '<div class="qtp-tw-time">--:--</div><div class="qtp-tw-bar"><div class="qtp-tw-bar-fill"></div></div><div class="qtp-tw-resize" title="Phóng to/Thu nhỏ">⤡</div>';
      document.body.appendChild(widget);
      this._widgetEl = widget;
      this._widgetScale = 1;
      // Drag
      this._initWidgetDrag(widget);
      widget.addEventListener('click', (e) => {
        if (widget.dataset.dragMoved === '1') {
          widget.dataset.dragMoved = '';
          return;
        }
        if (e.target.closest('.qtp-tw-resize')) return;
        this.openTimerPopoverFromButton(widget);
      });
      widget.addEventListener('mouseenter', () => {
        this.openTimerPopoverFromButton(widget, { hover: true, source: 'widget' });
      });
      // Resize click
      widget.querySelector('.qtp-tw-resize').onclick = (e) => {
        e.stopPropagation();
        this._widgetScale = this._widgetScale >= 2 ? 0.7 : this._widgetScale + 0.3;
        widget.style.transform = `scale(${this._widgetScale})`;
      };
    },

    _initWidgetDrag(el) {
      let startX, startY, startLeft, startTop;
      let moved = false;
      const onMove = (e) => {
        const cx = e.touches ? e.touches[0].clientX : e.clientX;
        const cy = e.touches ? e.touches[0].clientY : e.clientY;
        if (Math.abs(cx - startX) > 3 || Math.abs(cy - startY) > 3) moved = true;
        el.style.left = (startLeft + cx - startX) + 'px';
        el.style.top = (startTop + cy - startY) + 'px';
        el.style.right = 'auto';
      };
      const onUp = () => {
        el.dataset.dragMoved = moved ? '1' : '';
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onUp);
      };
      el.addEventListener('mousedown', (e) => {
        if (e.target.closest('.qtp-tw-resize')) return;
        moved = false;
        startX = e.clientX; startY = e.clientY;
        const r = el.getBoundingClientRect();
        startLeft = r.left; startTop = r.top;
        el.style.right = 'auto'; el.style.left = startLeft + 'px'; el.style.top = startTop + 'px';
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        e.preventDefault();
      });
      el.addEventListener('touchstart', (e) => {
        if (e.target.closest('.qtp-tw-resize')) return;
        moved = false;
        startX = e.touches[0].clientX; startY = e.touches[0].clientY;
        const r = el.getBoundingClientRect();
        startLeft = r.left; startTop = r.top;
        el.style.right = 'auto'; el.style.left = startLeft + 'px'; el.style.top = startTop + 'px';
        document.addEventListener('touchmove', onMove, {passive: false});
        document.addEventListener('touchend', onUp);
      }, {passive: false});
    },

    _updateTimerWidget() {
      if (!this._widgetEl) return;
      const st = this._getTimerState(this.currentSlide);
      if (!this.isVisible() || !st.running) {
        this._widgetEl.style.display = 'none';
        return;
      }
      this._widgetEl.style.display = 'flex';
      const m = Math.floor(st.remainingSec / 60);
      const s = st.remainingSec % 60;
      const timeEl = this._widgetEl.querySelector('.qtp-tw-time');
      const fillEl = this._widgetEl.querySelector('.qtp-tw-bar-fill');
      if (st.expired) {
        timeEl.textContent = 'HẾT GIỜ';
        timeEl.className = 'qtp-tw-time danger';
        if (fillEl) { fillEl.style.width = '0%'; fillEl.className = 'qtp-tw-bar-fill danger'; }
      } else if (!st.running) {
        const idleSec = st.remainingSec > 0 ? st.remainingSec : st.totalSec;
        timeEl.textContent = idleSec > 0 ? `${String(Math.floor(idleSec / 60)).padStart(2,'0')}:${String(idleSec % 60).padStart(2,'0')}` : '--:--';
        timeEl.className = 'qtp-tw-time';
        if (fillEl) {
          fillEl.style.width = idleSec > 0 ? '100%' : '0%';
          fillEl.className = 'qtp-tw-bar-fill';
        }
      } else {
        timeEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
        const pct = st.totalSec > 0 ? (st.remainingSec / st.totalSec * 100) : 100;
        const cls = st.remainingSec <= 5 ? 'danger' : st.remainingSec <= 15 ? 'warning' : '';
        timeEl.className = 'qtp-tw-time ' + cls;
        if (fillEl) { fillEl.style.width = pct + '%'; fillEl.className = 'qtp-tw-bar-fill ' + cls; }
      }
    },

    _updateButtons() {
      if (!this._groupEl) return;
      const slideNum = this.currentSlide;
      const st = this._getTimerState(slideNum);
      const studentPanelOpen = !!(document.getElementById('questionStudentsPanel') && document.getElementById('questionStudentsPanel').classList.contains('active'));

      // Đếm học sinh
      const individualList = (typeof getIndividualStudentsListFromState === 'function') ? getIndividualStudentsListFromState() : Object.values(window.students || {});
      const pending = (window.pendingAnswers && window.pendingAnswers[slideNum]) ? window.pendingAnswers[slideNum] : [];
      const revealed = (window.revealedAnswersBySlide && window.revealedAnswersBySlide[slideNum]) ? window.revealedAnswersBySlide[slideNum] : {};
      const answeredNames = new Set();
      pending.forEach(p => answeredNames.add(String(p.name || '').trim().toLowerCase()));
      Object.keys(revealed).forEach(n => answeredNames.add(String(n || '').trim().toLowerCase()));
      const answeredCount = answeredNames.size;
      const totalCount = individualList.length;
      const canReveal = this._canRevealAnswer(slideNum);

      // Timer display
      const m = Math.floor(st.remainingSec / 60);
      const s = st.remainingSec % 60;
      let timerLabel = '⏱️';
      let timerClass = 'qtp-toolbar-btn';
      if (st.expired) { timerLabel = '⏰'; timerClass += ' qtp-tb-danger'; }
      else if (st.running) { timerLabel = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`; timerClass += st.remainingSec <= 10 ? ' qtp-tb-warning' : ' qtp-tb-active'; }

      this._groupEl.innerHTML = `
        <button id="qtpTimerBtn" class="${timerClass}" onmouseenter="QTP.openTimerPopoverFromButton(this, { hover: true, source: 'toolbar' })" onclick="QTP.openTimerPopoverFromButton(this); return false;" title="Đếm ngược">${timerLabel}</button>
        <button class="qtp-reveal-btn${canReveal ? '' : ' qtp-reveal-disabled'}" ${canReveal ? '' : 'disabled'} onclick="if(window.revealPreviewAnswer)window.revealPreviewAnswer(${slideNum})" title="Xem đáp án">👁 Xem đáp án</button>
      `;
      // Cập nhật nút học sinh luôn hiện
      if (this._studentsBtnGroupEl) {
        this._studentsBtnGroupEl.innerHTML = `<button class="qtp-students-toggle${studentPanelOpen ? ' active' : ''}" onclick="QTP.toggleStudentsPanel()" title="${studentPanelOpen ? 'Ẩn danh sách học sinh trả lời' : 'Hiện danh sách học sinh trả lời'}" style="position:relative">👨‍🎓${totalCount > 0 ? `<span class="qtp-tb-badge">${totalCount}</span>` : ''}</button>`;
      }
      // Cập nhật widget countdown
      this._updateTimerWidget();
    },

    toggleStudentsPanel(show) {
      try {
        if (typeof window.toggleQuestionStudentsPanel === 'function') {
          window.toggleQuestionStudentsPanel(show);
          return;
        }
      } catch (_) {}

      const panel = document.getElementById('questionStudentsPanel');
      const container = document.getElementById('mainContainer');
      if (!panel) return;

      const shouldShow = typeof show === 'boolean'
        ? show
        : !panel.classList.contains('active');

      panel.classList.toggle('active', shouldShow);
      document.body.classList.toggle('question-panel-open', shouldShow);
      if (container) container.classList.toggle('qs-panel-open', shouldShow);

      if (shouldShow && typeof window.updateQuestionStudentsPanel === 'function') {
        try { window.updateQuestionStudentsPanel(); } catch (_) {}
      }
      this._updateButtons();
    },

    // ===== POPUP =====
    togglePopup(type, anchorEl) {
      if (this._openPopup === type && (!anchorEl || this._popupAnchorEl === anchorEl)) { this.closePopup(); return; }
      this._openPopup = type;
      this._popupAnchorEl = anchorEl || null;
      if (type === 'timer') {
        this._overlayEl.classList.remove('active');
        this._popupEl.classList.add('active', 'anchor');
      } else {
        this._overlayEl.classList.add('active');
        this._popupEl.classList.add('active');
        this._popupEl.classList.remove('anchor');
      }
      switch (type) {
        case 'timer': this._renderTimerPopup(anchorEl); break;
        case 'students': this._renderStudentsPopup(); break;
      }
    },

    openTimerPopoverFromButton(anchorEl, opts) {
      if (!anchorEl) return;
      if (this._openPopup === 'timer') {
        return;
      }
      this.togglePopup('timer', anchorEl);
      anchorEl.addEventListener('mouseleave', () => {
        this._scheduleTimerAutoHide();
      }, { once: true });
    },

    _scheduleTimerAutoHide() {
      if (this._openPopup !== 'timer') return;
      const anchorEl = this._popupAnchorEl;
      setTimeout(() => {
        if (this._openPopup !== 'timer') return;
        const popupHovered = !!(this._popupEl && this._popupEl.dataset.hovering === '1');
        const anchorHovered = !!(anchorEl && typeof anchorEl.matches === 'function' && anchorEl.matches(':hover'));
        if (!popupHovered && !anchorHovered) this.closePopup();
      }, 120);
    },

    _positionPopupNear(anchorEl) {
      if (!this._popupEl || !anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      const popupRect = this._popupEl.getBoundingClientRect();
      const gap = 10;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let left = rect.right - popupRect.width;
      let top = rect.bottom + gap;
      if (left < 12) left = 12;
      if (left + popupRect.width > vw - 12) left = vw - popupRect.width - 12;
      if (top + popupRect.height > vh - 12) {
        top = rect.top - popupRect.height - gap;
      }
      if (top < 12) top = 12;
      this._popupFixedPos = { left: Math.round(left), top: Math.round(top) };
      this._popupEl.style.left = `${this._popupFixedPos.left}px`;
      this._popupEl.style.top = `${this._popupFixedPos.top}px`;
      this._popupEl.style.width = '';
      this._popupEl.style.height = '';
    },

    _keepPopupPosition() {
      if (!this._popupEl || !this._popupFixedPos) return false;
      this._popupEl.style.left = `${this._popupFixedPos.left}px`;
      this._popupEl.style.top = `${this._popupFixedPos.top}px`;
      return true;
    },

    closePopup() {
      this._openPopup = null;
      this._popupAnchorEl = null;
      this._popupFixedPos = null;
      if (this._overlayEl) this._overlayEl.classList.remove('active');
      if (this._popupEl) {
        this._popupEl.classList.remove('active', 'anchor');
        this._popupEl.dataset.hovering = '';
      }
    },

    _renderTimerPopup(anchorEl) {
      if (!this._popupEl) return;
      const slideNum = this.currentSlide;
      const st = this._getTimerState(slideNum);
      const q = window.questions?.[slideNum - 1];
      const hasDesignedTime = q && q.timeLimitSec && Number(q.timeLimitSec) > 0;
      const m = Math.floor(st.remainingSec / 60);
      const s = st.remainingSec % 60;
      const timeText = st.expired ? 'HẾT GIỜ' : (st.totalSec > 0 ? `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : '--:--');
      const pct = st.totalSec > 0 ? (st.remainingSec / st.totalSec * 100) : 100;
      const colorClass = st.expired ? 'danger' : (st.remainingSec <= 5 && st.remainingSec > 0 ? 'danger' : (st.remainingSec <= 15 && st.remainingSec > 0 ? 'warning' : ''));
      const currentValue = st.totalSec > 0 ? st.totalSec : (hasDesignedTime ? Number(q.timeLimitSec) : 0);
      const mm = currentValue > 0 ? String(Math.floor(currentValue / 60)).padStart(2, '0') : '00';
      const ss = currentValue > 0 ? String(currentValue % 60).padStart(2, '0') : '00';
      const presets = [{v:15,l:'15s'},{v:30,l:'30s'},{v:45,l:'45s'},{v:60,l:'1p'},{v:120,l:'2p'},{v:300,l:'5p'}];
      const canReveal = this._canRevealAnswer(slideNum);

      this._popupEl.innerHTML = `
        <div class="qtp-popup-body qtp-popup-body-timer">
          <div class="qtp-timer-panel">
            <div class="qtp-timer-big ${colorClass}">${timeText}</div>
            <div class="qtp-progress-bar"><div class="qtp-progress-fill ${colorClass}" style="width:${pct}%"></div></div>
            ${hasDesignedTime ? `<div class="qtp-timer-meta">⏱ Thiết kế: ${Number(q.timeLimitSec)} giây</div>` : ''}
            <div class="qtp-presets">
              ${presets.map(p =>
                `<button class="qtp-preset${st.totalSec===p.v?' active':''}" onclick="QTP.setTimer(${p.v})">${p.l}</button>`
              ).join('')}
            </div>
            <div class="qtp-custom-time-row">
              <label class="qtp-custom-time-label" for="qtpCustomTime">Phút:Giây</label>
              <button class="qtp-btn qtp-btn-ghost" id="qtpApplyCustomBtn" type="button">Đặt</button>
              <input id="qtpCustomTime" class="qtp-custom-time-input" type="text" value="${mm}:${ss}" inputmode="numeric" placeholder="00:00" aria-label="Nhập phút giây 00:00">
            </div>
          </div>
          <div class="qtp-actions${canReveal ? '' : ' single'}">
            ${st.running
              ? `<button class="qtp-btn qtp-btn-pause" onclick="QTP.pauseTimer()">⏸ Tạm dừng</button>`
              : `<button class="qtp-btn qtp-btn-start" onclick="QTP.startTimer()">${st.remainingSec > 0 && st.remainingSec < st.totalSec ? '▶ Tiếp tục' : '▶ Bắt đầu'}</button>`
            }
            ${canReveal ? `<button class="qtp-btn qtp-btn-reveal" onclick="if(window.revealPreviewAnswer)window.revealPreviewAnswer(${slideNum});QTP.closePopup();">👁 Xem đáp án</button>` : ''}
          </div>
          ${st.expired ? `
          <div class="qtp-expired-section">
            <div style="font-weight:700;color:#ef4444;margin-bottom:8px;">⏰ Đã hết giờ!</div>
            <button class="qtp-btn ${st.allowLate ? 'qtp-btn-lock' : 'qtp-btn-allow'}" onclick="QTP.toggleAllowLate()">
              ${st.allowLate ? '🔒 Khoá trả lời' : '🔓 Cho phép trả lời thêm'}
            </button>
            <div class="qtp-extend-btns">
              <button class="qtp-btn qtp-btn-extend" onclick="QTP.extendTimer(30)">+30s</button>
              <button class="qtp-btn qtp-btn-extend" onclick="QTP.extendTimer(60)">+1p</button>
              <button class="qtp-btn qtp-btn-extend" onclick="QTP.extendTimer(120)">+2p</button>
            </div>
          </div>` : ''}
        </div>`;
      this._popupEl.classList.add('anchor');
      this._popupEl.style.width = '268px';
      this._popupEl.style.height = 'auto';
      this._popupEl.style.maxHeight = 'min(300px, calc(100vh - 20px))';
      if (!this._keepPopupPosition()) {
        this._positionPopupNear(anchorEl || this._popupAnchorEl);
      }
      const customInput = this._popupEl.querySelector('#qtpCustomTime');
      const applyBtn = this._popupEl.querySelector('#qtpApplyCustomBtn');
      customInput?.addEventListener('input', () => {
        customInput.value = String(customInput.value || '').replace(/[^\d:]/g, '').slice(0, 5);
      });
      const applyCustom = () => {
        const ok = this.applyCustomTimer(customInput?.value || '');
        if (ok) this._renderTimerPopup(anchorEl || this._popupAnchorEl);
      };
      applyBtn?.addEventListener('click', applyCustom);
      customInput?.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        applyCustom();
      });
    },

    _renderStudentsPopup() {
      if (!this._popupEl) return;
      const slideNum = this.currentSlide;
      const individualList = (typeof getIndividualStudentsListFromState === 'function') ? getIndividualStudentsListFromState() : Object.values(window.students || {});
      const rankedList = (typeof buildRankedStudentsList === 'function') ? buildRankedStudentsList() : individualList;
      const pending = (window.pendingAnswers && window.pendingAnswers[slideNum]) ? window.pendingAnswers[slideNum] : [];
      const revealed = (window.revealedAnswersBySlide && window.revealedAnswersBySlide[slideNum]) ? window.revealedAnswersBySlide[slideNum] : {};
      const st = this._getTimerState(slideNum);
      const answeredNames = new Set();
      pending.forEach(p => answeredNames.add(String(p.name || '').trim().toLowerCase()));
      Object.keys(revealed).forEach(n => answeredNames.add(String(n || '').trim().toLowerCase()));
      const answeredCount = answeredNames.size;
      const totalCount = individualList.length;
      const notAnsweredCount = Math.max(0, totalCount - answeredCount);
      let correctCount = 0;
      let wrongCount = 0;
      let pendingCount = 0;
      individualList.forEach((s) => {
        const nameKey = String(s?.name || '').trim().toLowerCase();
        if (!answeredNames.has(nameKey)) return;
        const revInfo = revealed[s.name] || revealed[String(s.name || '').trim()];
        if (!revInfo) {
          pendingCount++;
          return;
        }
        if (revInfo.isCorrect) correctCount++;
        else wrongCount++;
      });

      const statsCards = [
        { color: '#3b82f6', value: totalCount, label: 'Tổng HS' },
        { color: '#10b981', value: answeredCount, label: 'Đã trả lời' },
        { color: '#94a3b8', value: notAnsweredCount, label: 'Chưa trả lời' },
        Object.keys(revealed).length > 0
          ? { color: '#10b981', value: correctCount, label: 'Đúng' }
          : { color: '#f59e0b', value: pendingCount, label: 'Chờ đáp án' },
        Object.keys(revealed).length > 0
          ? { color: '#ef4444', value: wrongCount, label: 'Sai' }
          : { color: '#6366f1', value: `${totalCount > 0 ? Math.round(answeredCount / totalCount * 100) : 0}%`, label: 'Tiến độ' }
      ];

      let distHtml = '';
      const q = window.questions?.[slideNum - 1];
      if (q && (q.type === 'choice' || q.type === 'multiple') && Object.keys(revealed).length > 0) {
        const opts = q.options || [];
        const dist = {};
        opts.forEach((_, i) => { dist[i] = 0; });
        Object.values(revealed).forEach((info) => {
          const ans = info.answer;
          if (typeof ans === 'number') dist[ans] = (dist[ans] || 0) + 1;
          else if (Array.isArray(ans)) ans.forEach((value) => { dist[value] = (dist[value] || 0) + 1; });
        });
        const maxVal = Math.max(1, ...Object.values(dist));
        distHtml = `<div class="qtp-students-section"><div class="qtp-section-title">📊 Phân bố đáp án</div>
          ${opts.map((opt, i) => {
            const count = dist[i] || 0;
            const pct = Math.round(count / maxVal * 100);
            const isCorrect = (q.type === 'choice') ? (Number(q.answer) === i) : (Array.isArray(q.answer) && q.answer.includes(i));
            return `<div class="qtp-dist-row">
              <span class="qtp-dist-label${isCorrect ? ' correct' : ''}">${String.fromCharCode(65 + i)}. ${this._escHtml(String(typeof opt === 'object' ? opt.text || '' : opt || '').slice(0, 30))}</span>
              <div class="qtp-dist-bar-wrap"><div class="qtp-dist-bar${isCorrect ? ' correct' : ''}" style="width:${pct}%"></div></div>
              <span class="qtp-dist-count">${count}</span>
            </div>`;
          }).join('')}
        </div>`;
      }

      const listHtml = rankedList.map((student, index) => {
        const name = String(student?.name || '').trim();
        const nameKey = name.toLowerCase();
        const revInfo = revealed[name] || revealed[String(name).trim()];
        let statusClass = 'none';
        let statusIcon = '⬜';
        let statusText = 'Chưa trả lời';
        if (answeredNames.has(nameKey)) {
          if (revInfo) {
            statusClass = revInfo.isCorrect ? 'correct' : 'wrong';
            statusIcon = revInfo.isCorrect ? '✅' : '❌';
            statusText = revInfo.isCorrect ? 'Đúng' : 'Sai';
          } else {
            statusClass = 'pending';
            statusIcon = '⏳';
            statusText = 'Đã gửi';
          }
        }
        const avatarHtml = (typeof getStudentAvatarThumbHtml === 'function')
          ? getStudentAvatarThumbHtml(student, 44)
          : `<span class="qtp-rank-avatar-fallback">${this._escHtml((name.slice(0, 1) || 'H').toUpperCase())}</span>`;
        const scoreText = (typeof formatDisplayScore === 'function')
          ? formatDisplayScore(student?.score)
          : String(Number(student?.score) || 0);
        const timeText = student?.timeSpentText || '--:--';
        const classText = String(student?.class || student?.className || '').trim();
        return `<div class="qtp-rank-row ${statusClass}">
          <div class="qtp-rank-order">#${index + 1}</div>
          <div class="qtp-rank-student">
            <div class="qtp-rank-avatar">${avatarHtml}</div>
            <div class="qtp-rank-meta">
              <div class="qtp-rank-name-row">
                <span class="qtp-rank-name">${this._escHtml(name)}</span>
                <span class="qtp-rank-status ${statusClass}">${statusIcon} ${statusText}</span>
              </div>
              <div class="qtp-rank-sub">${this._escHtml(classText || 'Đang tham gia')}</div>
            </div>
          </div>
          <div class="qtp-rank-score">
            <div class="qtp-rank-score-main">${scoreText} điểm</div>
            <div class="qtp-rank-score-sub">⏱ ${this._escHtml(timeText)}</div>
          </div>
        </div>`;
      }).join('');

      this._popupEl.innerHTML = `
        <div class="qtp-popup-header"><span>👨‍🎓 Học sinh</span><button class="qtp-popup-close" onclick="QTP.closePopup()">✕</button></div>
        <div class="qtp-popup-body">
          <div class="qtp-stu-summary">
            <span class="qtp-stu-count">${answeredCount}/${totalCount} đã trả lời</span>
            <div class="qtp-stu-bar"><div class="qtp-stu-bar-fill" style="width:${totalCount > 0 ? Math.round(answeredCount/totalCount*100) : 0}%"></div></div>
            ${st.expired ? `<span style="font-size:11px;font-weight:700;color:${st.allowLate?'#10b981':'#ef4444'}">${st.allowLate ? '🔓 Cho trả lời' : '🔒 Đã khoá'}</span>` : ''}
          </div>
          <div class="qtp-stats-grid qtp-stats-grid-compact">
            ${statsCards.map((card) => `<div class="qtp-stat-card"><div class="qtp-stat-num" style="color:${card.color}">${card.value}</div><div class="qtp-stat-lbl">${card.label}</div></div>`).join('')}
          </div>
          ${distHtml}
          <div class="qtp-students-section">
            <div class="qtp-section-title">📋 Danh sách xếp theo điểm rồi thời gian</div>
            ${totalCount > 0 ? `<div class="qtp-rank-list">${listHtml}</div>` : '<div class="qtp-empty">Chờ học sinh kết nối...</div>'}
          </div>
        </div>`;
    },

    _renderStatsPopup() {
      if (!this._popupEl) return;
      const slideNum = this.currentSlide;
      const individualList = (typeof getIndividualStudentsListFromState === 'function') ? getIndividualStudentsListFromState() : Object.values(window.students || {});
      const pending = (window.pendingAnswers && window.pendingAnswers[slideNum]) ? window.pendingAnswers[slideNum] : [];
      const revealed = (window.revealedAnswersBySlide && window.revealedAnswersBySlide[slideNum]) ? window.revealedAnswersBySlide[slideNum] : {};
      const q = window.questions?.[slideNum - 1];
      const answeredNames = new Set();
      pending.forEach(p => answeredNames.add(String(p.name || '').trim().toLowerCase()));
      Object.keys(revealed).forEach(n => answeredNames.add(String(n || '').trim().toLowerCase()));
      const total = individualList.length;
      const answeredCount = answeredNames.size;
      const notAnsweredCount = Math.max(0, total - answeredCount);
      let correctCount = 0, wrongCount = 0, pendingCount = 0;
      individualList.forEach(s => {
        const nameL = String(s.name || '').trim().toLowerCase();
        if (!answeredNames.has(nameL)) return;
        const revInfo = revealed[s.name] || revealed[String(s.name || '').trim()];
        if (revInfo) { if (revInfo.isCorrect) correctCount++; else wrongCount++; }
        else pendingCount++;
      });

      let distHtml = '';
      if (q && (q.type === 'choice' || q.type === 'multiple') && Object.keys(revealed).length > 0) {
        const opts = q.options || [];
        const dist = {};
        opts.forEach((_, i) => dist[i] = 0);
        Object.values(revealed).forEach(info => {
          const ans = info.answer;
          if (typeof ans === 'number') dist[ans] = (dist[ans] || 0) + 1;
          else if (Array.isArray(ans)) ans.forEach(a => dist[a] = (dist[a] || 0) + 1);
        });
        const maxVal = Math.max(1, ...Object.values(dist));
        distHtml = `<div style="margin-top:12px;"><div style="font-weight:700;margin-bottom:8px;">📊 Phân bố đáp án</div>
          ${opts.map((opt, i) => {
            const count = dist[i] || 0;
            const pct = Math.round(count / maxVal * 100);
            const isCorrect = (q.type === 'choice') ? (Number(q.answer) === i) : (Array.isArray(q.answer) && q.answer.includes(i));
            return `<div class="qtp-dist-row">
              <span class="qtp-dist-label${isCorrect ? ' correct' : ''}">${String.fromCharCode(65 + i)}. ${this._escHtml(String(typeof opt === 'object' ? opt.text || '' : opt || '').slice(0, 30))}</span>
              <div class="qtp-dist-bar-wrap"><div class="qtp-dist-bar${isCorrect ? ' correct' : ''}" style="width:${pct}%"></div></div>
              <span class="qtp-dist-count">${count}</span>
            </div>`;
          }).join('')}
        </div>`;
      }

      this._popupEl.innerHTML = `
        <div class="qtp-popup-header"><span>📊 Thống kê</span><button class="qtp-popup-close" onclick="QTP.closePopup()">✕</button></div>
        <div class="qtp-popup-body">
          <div class="qtp-stats-grid">
            <div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#3b82f6">${total}</div><div class="qtp-stat-lbl">Tổng HS</div></div>
            <div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#10b981">${answeredCount}</div><div class="qtp-stat-lbl">Đã TL</div></div>
            <div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#94a3b8">${notAnsweredCount}</div><div class="qtp-stat-lbl">Chưa TL</div></div>
            ${Object.keys(revealed).length > 0 ? `
            <div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#10b981">${correctCount}</div><div class="qtp-stat-lbl">Đúng</div></div>
            <div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#ef4444">${wrongCount}</div><div class="qtp-stat-lbl">Sai</div></div>
            <div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#6366f1">${answeredCount > 0 ? Math.round(correctCount/answeredCount*100) : 0}%</div><div class="qtp-stat-lbl">Tỷ lệ</div></div>
            ` : `<div class="qtp-stat-card"><div class="qtp-stat-num" style="color:#f59e0b">${pendingCount}</div><div class="qtp-stat-lbl">Chờ ĐA</div></div>`}
          </div>
          ${distHtml}
        </div>`;
    },

    refresh() {
      if (!this.isVisible()) return;
      this._updateButtons();
      if (this._openPopup === 'students') this._renderStudentsPopup();
    },

    _escHtml(str) { const d = document.createElement('div'); d.textContent = str; return d.innerHTML; },

    _injectCSS() {
      if (document.getElementById('qtpStyles')) return;
      const style = document.createElement('style');
      style.id = 'qtpStyles';
      style.textContent = `
        /* Nút trong toolbar - kế thừa style từ #fullscreenToggle button */
        #fullscreenToggle #qtpGroup { margin-left: -2px; }
        #fullscreenToggle #qtpStudentsGroup { margin-left: -2px; }
        #qtpGroup button, #qtpStudentsGroup button { font-family: inherit; }
        #qtpGroup .qtp-reveal-btn { width: auto !important; padding: 0 12px !important; font-size: 13px !important; font-weight: 800; background: rgba(99,102,241,0.7) !important; color: #fff !important; white-space: nowrap; gap: 4px; letter-spacing: 0.3px; }
        #qtpGroup .qtp-reveal-btn:hover { background: rgba(99,102,241,0.95) !important; }
        #qtpGroup .qtp-reveal-disabled { opacity: 0.45; cursor: not-allowed; }
        #qtpGroup .qtp-students-toggle.active, #qtpStudentsGroup .qtp-students-toggle.active { background: rgba(59,130,246,0.35) !important; box-shadow: 0 0 8px rgba(59,130,246,0.45); }
        #qtpTimerBtn { font-variant-numeric: tabular-nums; }
        #qtpTimerBtn.qtp-tb-active,
        #qtpTimerBtn.qtp-tb-warning,
        #qtpTimerBtn.qtp-tb-danger {
          background: rgba(15,23,42,0.52) !important;
          color: rgba(255,255,255,0.92) !important;
          border: 1px solid rgba(255,255,255,0.14) !important;
          box-shadow: 0 2px 10px rgba(0,0,0,0.2) !important;
          font-size: inherit !important;
          font-weight: 700 !important;
          letter-spacing: 0 !important;
          animation: none !important;
        }
        #fullscreenToggle.is-minimal #qtpGroup { margin-left: -1px; }
        #fullscreenToggle.is-minimal #qtpStudentsGroup { margin-left: -1px; }
        #fullscreenToggle.is-minimal #qtpGroup > button {
          width: 32px;
          height: 32px;
          border-radius: 10px;
          background: rgba(15,23,42,0.52) !important;
          color: rgba(255,255,255,0.92) !important;
          border: 1px solid rgba(255,255,255,0.14);
          box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        }
        #fullscreenToggle.is-minimal #qtpGroup .qtp-reveal-btn {
          width: auto !important;
          min-width: 98px;
          padding: 0 10px !important;
          font-size: 12px !important;
          background: rgba(99,102,241,0.82) !important;
          color: #fff !important;
        }
        body.presentation-mode #fullscreenToggle #qtpGroup > button {
          width: 32px;
          height: 32px;
          border-radius: 10px;
          background: rgba(15,23,42,0.52) !important;
          color: rgba(255,255,255,0.92) !important;
          border: 1px solid rgba(255,255,255,0.14);
        }
        body.presentation-mode #fullscreenToggle #qtpGroup .qtp-reveal-btn {
          width: auto !important;
          min-width: 98px;
          padding: 0 10px !important;
          font-size: 12px !important;
          background: rgba(99,102,241,0.82) !important;
          color: #fff !important;
        }
        @keyframes qtpPulse { from { opacity: 1; } to { opacity: 0.6; } }
        .qtp-tb-badge {
          position: absolute; top: -3px; right: -3px;
          min-width: 15px; height: 15px; border-radius: 999px;
          background: #3b82f6; color: #fff;
          font-size: 9px; font-weight: 900;
          display: flex; align-items: center; justify-content: center;
          padding: 0 3px; line-height: 15px;
          pointer-events: none;
        }

        /* Overlay */
        .qtp-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.35); z-index: 200001; display: none; }
        .qtp-overlay.active { display: block; }

        /* Popup */
        .qtp-popup {
          position: fixed; top: 5vh; left: 5vw;
          width: 90vw; height: 90vh;
          background: #fff; border-radius: 16px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.25);
          z-index: 200002; display: none; flex-direction: column; overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        .qtp-popup.active { display: flex; }
        .qtp-popup.anchor {
          top: auto; left: auto;
          width: 268px; height: auto; max-width: min(268px, calc(100vw - 12px));
          max-height: min(300px, calc(100vh - 20px));
          border-radius: 14px;
          overflow: hidden;
        }
        .qtp-popup-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 11px 14px;
          background: linear-gradient(135deg, #1e293b, #0f172a);
          color: #f8fafc; font-weight: 900; font-size: 15px;
        }
        .qtp-popup-close { background: none; border: none; color: #94a3b8; font-size: 18px; cursor: pointer; padding: 4px 8px; border-radius: 8px; }
        .qtp-popup-close:hover { color: #ef4444; background: rgba(239,68,68,0.1); }
        .qtp-popup-body { padding: 8px; overflow-y: auto; overflow-x: hidden; flex: 1; scrollbar-width: none; -ms-overflow-style: none; }
        .qtp-popup-body::-webkit-scrollbar { width: 0; height: 0; display: none; }
        .qtp-popup-body-timer { display: flex; flex-direction: column; gap: 8px; }

        /* Timer popup */
        .qtp-timer-panel {
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 9px;
          background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.85);
        }
        .qtp-timer-big { font-size: 34px; font-weight: 900; text-align: center; color: #0f172a; font-variant-numeric: tabular-nums; letter-spacing: -1px; margin-bottom: 6px; }
        .qtp-timer-big.warning { color: #f59e0b; }
        .qtp-timer-big.danger { color: #ef4444; animation: qtpPulse 0.5s infinite alternate; }
        .qtp-progress-bar { height: 4px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-bottom: 6px; }
        .qtp-progress-fill { height: 100%; background: linear-gradient(90deg, #3b82f6, #60a5fa); border-radius: 5px; transition: width 1s linear; }
        .qtp-progress-fill.warning { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
        .qtp-progress-fill.danger { background: #ef4444; }
        .qtp-timer-meta { text-align: center; font-size: 10px; font-weight: 700; color: #64748b; margin-bottom: 8px; }
        .qtp-presets {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 5px;
          margin-bottom: 8px;
        }
        .qtp-custom-time-row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 5px;
          align-items: center;
          margin-bottom: 0;
        }
        .qtp-custom-time-label { grid-column: 1; font-size: 10px; font-weight: 800; color: #475569; white-space: nowrap; }
        .qtp-custom-time-input {
          grid-column: 1 / -1;
          width: 100%;
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
          height: 34px;
          border: 1px solid #cbd5e1;
          border-radius: 9px;
          padding: 0 8px;
          background: #fff;
          font-size: 16px;
          font-weight: 900;
          font-variant-numeric: tabular-nums;
          text-align: center;
          color: #0f172a;
        }
        .qtp-preset { min-width: 0; padding: 7px 4px; border-radius: 9px; border: 1px solid #d7e0eb; background: #f8fafc; color: #334155; font-size: 11px; font-weight: 800; cursor: pointer; transition: all 0.15s; }
        .qtp-preset:hover { background: #eff6ff; border-color: #3b82f6; color: #3b82f6; }
        .qtp-preset.active { background: #3b82f6; color: #fff; border-color: #3b82f6; }
        .qtp-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
        .qtp-actions.single { grid-template-columns: 1fr; }
        .qtp-expired-section { margin-top: 8px; padding: 10px; background: rgba(239,68,68,0.06); border-radius: 10px; border: 1px solid rgba(239,68,68,0.15); text-align: center; }
        .qtp-extend-btns { display: flex; justify-content: center; gap: 5px; margin-top: 6px; }
        .qtp-btn { min-width: 0; width: 100%; padding: 8px 8px; border-radius: 10px; border: none; font-weight: 800; font-size: 11px; white-space: nowrap; cursor: pointer; transition: all 0.15s; }
        .qtp-btn:active { transform: scale(0.95); }
        .qtp-btn-start { background: #10b981; color: #fff; } .qtp-btn-start:hover { background: #059669; }
        .qtp-btn-pause { background: #f59e0b; color: #fff; } .qtp-btn-pause:hover { background: #d97706; }
        .qtp-btn-reveal { background: #6366f1; color: #fff; } .qtp-btn-reveal:hover { background: #4f46e5; }
        .qtp-btn-ghost { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
        .qtp-custom-time-row .qtp-btn-ghost { grid-column: 2; width: auto; min-width: 44px; padding: 7px 8px; justify-self: end; }
        .qtp-btn-ghost:hover { background: #dbeafe; }
        .qtp-btn-allow { background: #10b981; color: #fff; } .qtp-btn-allow:hover { background: #059669; }
        .qtp-btn-lock { background: #ef4444; color: #fff; } .qtp-btn-lock:hover { background: #dc2626; }
        .qtp-btn-extend { background: #eff6ff; color: #3b82f6; border: 1px solid #bfdbfe; } .qtp-btn-extend:hover { background: #dbeafe; }

        /* Students popup */
        .qtp-stu-summary { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
        .qtp-stu-count { font-size: 14px; font-weight: 800; color: #1e293b; white-space: nowrap; }
        .qtp-stu-bar { flex: 1; height: 5px; background: #e2e8f0; border-radius: 5px; overflow: hidden; }
        .qtp-stu-bar-fill { height: 100%; background: linear-gradient(90deg, #3b82f6, #10b981); border-radius: 5px; transition: width 0.5s; }
        .qtp-stu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 10px; }
        .qtp-stu {
          display: flex; flex-direction: column; align-items: center; gap: 3px;
          padding: 8px 4px; border-radius: 10px; border: 2px solid #e2e8f0;
          text-align: center; position: relative; transition: all 0.2s;
        }
        .qtp-stu:hover { transform: translateY(-1px); box-shadow: 0 3px 10px rgba(0,0,0,0.08); }
        .qtp-stu-avatar { width: 42px; height: 42px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 800; color: #fff; }
        .qtp-stu-name { font-size: 12px; font-weight: 600; color: #334155; line-height: 1.3; word-break: break-word; }
        .qtp-stu-badge { position: absolute; top: 2px; right: 2px; font-size: 11px; }
        .qtp-students-section { margin-top: 14px; }
        .qtp-section-title { font-size: 14px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
        .qtp-stats-grid-compact { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); margin-bottom: 12px; }
        .qtp-rank-list { display: flex; flex-direction: column; gap: 10px; }
        .qtp-rank-row {
          display: grid; grid-template-columns: 48px minmax(0, 1fr) 130px;
          align-items: center; gap: 12px;
          padding: 12px 14px; border-radius: 16px; border: 1px solid #e2e8f0; background: #fff;
        }
        .qtp-rank-row.correct { border-color: rgba(16,185,129,0.3); background: rgba(16,185,129,0.05); }
        .qtp-rank-row.wrong { border-color: rgba(239,68,68,0.25); background: rgba(239,68,68,0.04); }
        .qtp-rank-row.pending { border-color: rgba(245,158,11,0.3); background: rgba(245,158,11,0.05); }
        .qtp-rank-order {
          width: 40px; height: 40px; border-radius: 999px; background: #e2e8f0; color: #0f172a;
          display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 900;
        }
        .qtp-rank-student { display: flex; align-items: center; gap: 12px; min-width: 0; }
        .qtp-rank-avatar { width: 44px; min-width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; }
        .qtp-rank-avatar .student-avatar-thumb,
        .qtp-rank-avatar .student-avatar-thumb img,
        .qtp-rank-avatar .student-avatar-thumb.fallback { width: 44px !important; height: 44px !important; }
        .qtp-rank-avatar-fallback {
          width: 44px; height: 44px; border-radius: 999px; background: #cbd5e1; color: #0f172a;
          display: flex; align-items: center; justify-content: center; font-weight: 800;
        }
        .qtp-rank-meta { min-width: 0; }
        .qtp-rank-name-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
        .qtp-rank-name { font-size: 15px; font-weight: 800; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qtp-rank-status {
          font-size: 11px; font-weight: 800; border-radius: 999px; padding: 4px 8px; white-space: nowrap;
          background: rgba(148,163,184,0.12); color: #64748b;
        }
        .qtp-rank-status.correct { background: rgba(16,185,129,0.12); color: #047857; }
        .qtp-rank-status.wrong { background: rgba(239,68,68,0.12); color: #b91c1c; }
        .qtp-rank-status.pending { background: rgba(245,158,11,0.12); color: #b45309; }
        .qtp-rank-sub { margin-top: 4px; font-size: 12px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qtp-rank-score { text-align: right; }
        .qtp-rank-score-main { font-size: 16px; font-weight: 900; color: #1e40af; }
        .qtp-rank-score-sub { margin-top: 4px; font-size: 12px; color: #64748b; font-variant-numeric: tabular-nums; }

        /* Stats popup */
        .qtp-stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        .qtp-stat-card { background: #f8fafc; border-radius: 14px; padding: 20px 10px; text-align: center; border: 1px solid #e2e8f0; }
        .qtp-stat-num { font-size: 36px; font-weight: 900; line-height: 1; margin-bottom: 6px; }
        .qtp-stat-lbl { font-size: 14px; font-weight: 600; color: #64748b; }
        .qtp-dist-row { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
        .qtp-dist-label { font-size: 14px; font-weight: 600; color: #475569; min-width: 130px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qtp-dist-label.correct { color: #10b981; font-weight: 800; }
        .qtp-dist-bar-wrap { flex: 1; height: 20px; background: #e2e8f0; border-radius: 10px; overflow: hidden; }
        .qtp-dist-bar { height: 100%; background: #3b82f6; border-radius: 10px; transition: width 0.5s; }
        .qtp-dist-bar.correct { background: #10b981; }
        .qtp-dist-count { font-size: 14px; font-weight: 800; color: #1e293b; min-width: 24px; text-align: right; }
        .qtp-empty { padding: 24px; text-align: center; color: #94a3b8; font-size: 13px; }

        /* Timer widget - nh\u1ecf 5% m\u00e0n h\u00ecnh, trong su\u1ed1t, k\u00e9o th\u1ea3 */
        .qtp-timer-widget {
          position: fixed; top: 12px; right: 12px;
          display: none; flex-direction: column; align-items: center;
          min-width: 108px; padding: 10px 14px 12px;
          background: rgba(15,23,42,0.45); backdrop-filter: blur(10px);
          border-radius: 14px; border: 1px solid rgba(255,255,255,0.15);
          z-index: 200003; cursor: grab; user-select: none;
          transform-origin: top right;
          box-shadow: 0 4px 20px rgba(0,0,0,0.15);
          transition: transform 0.15s;
        }
        .qtp-timer-widget:active { cursor: grabbing; }
        .qtp-tw-preset {
          border: 1px solid rgba(191,219,254,0.28);
          border-radius: 999px;
          background: rgba(255,255,255,0.08);
          color: #e2e8f0;
          font-size: 11px;
          font-weight: 800;
          padding: 5px 10px;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .qtp-tw-preset:hover {
          background: rgba(59,130,246,0.2);
          border-color: rgba(96,165,250,0.65);
          color: #bfdbfe;
        }
        .qtp-tw-preset.active {
          background: rgba(59,130,246,0.9);
          border-color: rgba(191,219,254,0.8);
          color: #fff;
        }
        .qtp-tw-time {
          font-size: 32px; font-weight: 900; color: #fff;
          font-variant-numeric: tabular-nums; letter-spacing: -1px; line-height: 1;
        }
        .qtp-tw-time.warning { color: #fbbf24; }
        .qtp-tw-time.danger { color: #ef4444; animation: qtpPulse 0.5s infinite alternate; }
        .qtp-tw-bar { width: 100%; height: 4px; background: rgba(255,255,255,0.2); border-radius: 999px; margin-top: 8px; overflow: hidden; }
        .qtp-tw-bar-fill { height: 100%; background: #60a5fa; border-radius: 3px; transition: width 1s linear; }
        .qtp-tw-bar-fill.warning { background: #fbbf24; }
        .qtp-tw-bar-fill.danger { background: #ef4444; }
        .qtp-tw-resize {
          position: absolute; bottom: 2px; right: 4px;
          font-size: 12px; color: rgba(255,255,255,0.4); cursor: pointer;
          line-height: 1; padding: 2px;
        }
        .qtp-tw-resize:hover { color: rgba(255,255,255,0.8); }

        @media (max-width: 600px) {
          .qtp-popup { width: 96vw; height: 94vh; top: 3vh; left: 2vw; }
          .qtp-popup.anchor { width: min(268px, calc(100vw - 8px)); max-width: calc(100vw - 8px); }
          .qtp-popup-body { padding: 6px; }
          .qtp-timer-big { font-size: 32px; }
          .qtp-custom-time-row { grid-template-columns: 1fr; }
          .qtp-custom-time-label { text-align: left; }
          .qtp-stu-grid { grid-template-columns: repeat(auto-fill, minmax(70px, 1fr)); gap: 6px; }
          .qtp-rank-row { grid-template-columns: 40px minmax(0, 1fr); }
          .qtp-rank-score { grid-column: 2; text-align: left; padding-left: 56px; }
          .qtp-rank-name-row { flex-wrap: wrap; }
        }
      `;
      document.head.appendChild(style);
    }
  };

  window.QTP = QTP;
  window.QuestionTimerPanel = QTP;

  // Tạo nút học sinh ngay khi DOM sẵn sàng (không chờ slide câu hỏi)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { QTP._injectCSS(); QTP._createElements(); QTP._updateButtons(); });
  } else {
    QTP._injectCSS(); QTP._createElements(); QTP._updateButtons();
  }
})();
