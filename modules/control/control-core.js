(function () {
  const ControlCore = {};
  let socket = null;
  let token = '';
  let lessonPath = '';
  let lessonTitle = '';
  let lessonRev = 0;
  let slides = [];
  let currentSlide = 1;
  let roster = null;

  function getQueryToken() {
    const params = new URLSearchParams(window.location.search || '');
    return String(params.get('token') || params.get('t') || '').trim();
  }

  function injectLessonScript(path, rev) {
    return new Promise((resolve, reject) => {
      if (!path) return reject(new Error('missing lesson path'));
      const s = document.createElement('script');
      const v = rev ? `?v=${encodeURIComponent(String(rev))}` : '';
      s.src = `/${String(path).replace(/^\//, '')}${v}`;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('load lesson failed'));
      document.head.appendChild(s);
    });
  }

  function waitForSlides() {
    return new Promise((resolve) => {
      const start = Date.now();
      const tick = () => {
        const q = window.questionsData;
        if (Array.isArray(q) && q.length) {
          slides = q;
          return resolve(q);
        }
        if (Date.now() - start > 8000) return resolve([]);
        setTimeout(tick, 80);
      };
      tick();
    });
  }

  function getSlideMeta(index) {
    const s = slides[index - 1];
    if (!s || typeof s !== 'object') return {};
    return {
      slideId: s.id || undefined,
      slideType: s.type || undefined
    };
  }

  ControlCore.init = async function () {
    token = getQueryToken();
    if (!token) throw new Error('missing token');

    const res = await fetch(`/api/control/verify?token=${encodeURIComponent(token)}`);
    const data = await res.json();
    if (!res.ok || !data || !data.success) throw new Error(data?.message || 'verify failed');

    lessonPath = data.lessonPath || '';
    lessonTitle = data.lessonTitle || '';
    lessonRev = data.rev || 0;
    currentSlide = Number(data.slideIndex) || 1;
    roster = data.roster || null;

    await injectLessonScript(lessonPath, lessonRev);
    await waitForSlides();

    socket = window.io ? window.io() : null;
    if (socket) {
      socket.on('connect', () => {
        socket.emit('control:join', { token });
      });
      socket.on('control:state', (payload) => {
        const idx = Number(payload?.slideIndex);
        if (Number.isFinite(idx) && idx > 0) {
          currentSlide = idx;
          ControlCore.onSlideChange && ControlCore.onSlideChange(idx);
        }
      });
      socket.on('syncSlide', (payload) => {
        const idx = Number(payload?.slideIndex);
        if (Number.isFinite(idx) && idx > 0) {
          currentSlide = idx;
          ControlCore.onSlideChange && ControlCore.onSlideChange(idx);
        }
      });
      socket.on('control:error', (payload) => {
        ControlCore.onError && ControlCore.onError(String(payload?.message || 'Control error'));
      });
      
      // Khi bài giảng thay đổi, tự động lấy token mới và reload
      socket.on('broadcastLesson', async (payload) => {
        const newPath = payload?.lessonPath || '';
        // Nếu bài giảng khác với bài hiện tại, cần lấy token mới
        if (newPath && newPath !== lessonPath) {
          console.log('🎮 [CONTROL] Bài giảng thay đổi, đang lấy token mới...');
          ControlCore.onLessonChange && ControlCore.onLessonChange(payload);
          
          try {
            // Đợi 500ms để server cập nhật token
            await new Promise(r => setTimeout(r, 500));
            
            // Gọi API tạo token mới (sẽ tạo cho bài giảng hiện tại trên server)
            const res = await fetch('/api/control/create', { method: 'POST' });
            const data = await res.json();
            
            if (data && data.success && data.token) {
              console.log('🎮 [CONTROL] Nhận token mới:', data.token);
              // Reload trang với token mới
              window.location.href = `/control.html?token=${encodeURIComponent(data.token)}`;
            } else {
              ControlCore.onError && ControlCore.onError('Bài giảng đã thay đổi. Vui lòng quét QR mới.');
            }
          } catch (e) {
            ControlCore.onError && ControlCore.onError('Bài giảng đã thay đổi. Vui lòng quét QR mới.');
          }
        }
      });
      
      // Timer events
      socket.on('timerState', (payload) => {
        const running = !!(payload?.running);
        const remainingMs = Number(payload?.remainingMs) || 0;
        ControlCore.onTimerState && ControlCore.onTimerState(remainingMs, running);
      });
      socket.on('timerTick', (payload) => {
        const remainingMs = Number(payload?.remainingMs) || 0;
        ControlCore.onTimerTick && ControlCore.onTimerTick(remainingMs);
      });
      
      // Roster updated (khi giáo viên thêm/xóa học sinh)
      socket.on('rosterUpdated', (newRoster) => {
        console.log('📋 [ControlCore] Roster updated:', newRoster);
        roster = newRoster;
        ControlCore.onRosterUpdated && ControlCore.onRosterUpdated(newRoster);
      });
    }

    ControlCore.onReady && ControlCore.onReady({ lessonTitle, lessonPath, slideIndex: currentSlide, slides, roster });
  };

  ControlCore.getSlides = () => slides;
  ControlCore.getCurrentSlide = () => currentSlide;
  ControlCore.getLessonInfo = () => ({ lessonTitle, lessonPath, lessonRev });
  ControlCore.getRoster = () => roster;

  ControlCore.navigate = function (delta) {
    if (!slides || !slides.length) return;
    const next = Math.max(1, Math.min(slides.length, Number(currentSlide || 1) + delta));
    currentSlide = next;
    if (socket) {
      const meta = getSlideMeta(next);
      socket.emit('navigateSlide', { slideIndex: next, ...meta });
    }
    ControlCore.onSlideChange && ControlCore.onSlideChange(next);
  };

  ControlCore.revealAnswer = function () {
    const idx = Number(currentSlide) || 1;
    console.log('🎮 [CONTROL] revealAnswer called, slide:', idx, 'socket connected:', !!socket, 'socket.connected:', socket?.connected);
    if (socket) {
      socket.emit('revealAnswer', { slideNumber: idx });
      console.log('🎮 [CONTROL] revealAnswer emitted');
    } else {
      console.warn('🎮 [CONTROL] No socket available for revealAnswer');
    }
  };

  // Gửi ảnh/video chụp từ control - xử lý như paint nộp bài
  ControlCore.captureMedia = async function (file, target) {
    if (!file) return { ok: false, message: 'No file' };
    const info = ControlCore.getLessonInfo();
    const fd = new FormData();
    fd.append('file', file);
    fd.append('path', info.lessonPath || '');
    fd.append('slideIndex', String(currentSlide || 1));
    if (target && typeof target === 'object') {
      fd.append('targetType', String(target.type || ''));
      fd.append('targetName', String(target.name || ''));
    }
    const res = await fetch('/api/control/capture', { method: 'POST', body: fd });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) return { ok: false, message: data?.message || 'Upload failed' };
    return { ok: true, url: data.url };
  };

  // Gửi bài vẽ (dataUrl) như paint module - dùng API submit-paint
  ControlCore.submitPaintCapture = async function (dataUrl, target) {
    if (!dataUrl) return { ok: false, message: 'No image data' };
    
    const studentName = target?.name || 'Control';
    const className = target?.type === 'group' ? 'Nhóm' : '';
    const slideNumber = currentSlide || 1;
    
    try {
      const res = await fetch('/api/submit-paint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          studentName, 
          className, 
          slideNumber, 
          dataUrl,
          fromControl: true,
          targetType: target?.type || 'student',
          targetName: target?.name || ''
        })
      });
      
      if (!res.ok) {
        const text = await res.text();
        return { ok: false, message: text || `HTTP ${res.status}` };
      }
      
      return { ok: true, message: 'Đã nộp bài thành công!' };
    } catch (err) {
      return { ok: false, message: err.message || 'Lỗi khi nộp bài' };
    }
  };

  // Điều khiển timer (đúng format server expects: {minutes, seconds})
  ControlCore.startTimer = function (minutes, seconds) {
    if (socket) {
      socket.emit('timerStart', { minutes: minutes || 0, seconds: seconds || 0 });
    }
  };

  ControlCore.pauseTimer = function () {
    if (socket) {
      socket.emit('timerPause');
    }
  };

  ControlCore.resetTimer = function () {
    if (socket) {
      socket.emit('timerReset');
    }
  };

  // Hiển thị bảng xếp hạng
  ControlCore.showLeaderboard = function () {
    if (socket) {
      socket.emit('showLeaderboard', { slideNumber: currentSlide });
    }
  };

  window.ControlCore = ControlCore;
})();
