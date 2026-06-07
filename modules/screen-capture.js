/* Screen Capture Module v2
 * - Cho phép học sinh chụp/quay màn hình và gửi cho giáo viên
 * - Giáo viên điều khiển cho phép/không cho phép
 * - Tự dừng quay khi GV tắt quyền
 * - Đồng bộ slide number
 * - Countdown trước khi quay
 * - Giới hạn dung lượng file (50MB)
 */

(function() {
  'use strict';

  var ScreenCapture = {};
  var MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

  // State
  var state = {
    container: null,
    socket: null,
    role: 'student',
    slideNumber: 0,
    studentName: '',
    className: '',
    isAllowed: false,
    isRecording: false,
    isCountingDown: false,
    countdownValue: 0,
    mediaStream: null,
    mediaRecorder: null,
    recordedChunks: [],
    capturedImage: null,
    capturedVideo: null,
    capturedVideoBlob: null,
    mode: 'screenshot',
    maxVideoSeconds: 60,
    mounted: false,
    _timerInterval: null,
    _countdownInterval: null,
    _recordSeconds: 0
  };

  // ===== UTILITIES =====
  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function showToast(msg, duration) {
    duration = duration || 3000;
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:99999;padding:12px 24px;background:rgba(15,23,42,0.95);color:#fff;border-radius:10px;font-weight:800;font-size:14px;box-shadow:0 8px 30px rgba(0,0,0,0.4);transition:opacity .3s;';
    document.body.appendChild(t);
    setTimeout(function() { t.style.opacity = '0'; setTimeout(function() { t.remove(); }, 300); }, duration);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // ===== STYLES =====
  function ensureStyles() {
    if ($('screenCaptureStyles')) return;
    var style = document.createElement('style');
    style.id = 'screenCaptureStyles';
    style.textContent = [
      '.sc-panel{position:fixed;bottom:80px;right:20px;width:370px;max-height:80vh;background:rgba(15,23,42,0.97);border:1px solid rgba(148,163,184,0.3);border-radius:16px;box-shadow:0 15px 50px rgba(0,0,0,0.5);z-index:10000;display:none;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;}',
      '.sc-panel.visible{display:flex;animation:sc-slideUp .25s ease;}',
      '@keyframes sc-slideUp{from{opacity:0;transform:translateY(20px);}to{opacity:1;transform:translateY(0);}}',
      '.sc-header{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:linear-gradient(135deg,#3b82f6 0%,#6366f1 100%);border-radius:16px 16px 0 0;}',
      '.sc-header-title{font-weight:900;font-size:15px;color:#fff;display:flex;align-items:center;gap:8px;}',
      '.sc-close-btn{width:32px;height:32px;border:none;border-radius:50%;background:rgba(255,255,255,0.2);color:#fff;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s;}',
      '.sc-close-btn:hover{background:rgba(255,255,255,0.35);}',
      '.sc-body{flex:1;padding:16px;overflow-y:auto;color:#e5e7eb;}',
      '.sc-mode-tabs{display:flex;gap:8px;margin-bottom:16px;}',
      '.sc-mode-tab{flex:1;padding:10px 12px;border:2px solid rgba(148,163,184,0.25);border-radius:10px;background:rgba(148,163,184,0.08);color:#94a3b8;font-weight:800;font-size:13px;cursor:pointer;text-align:center;transition:all .15s;}',
      '.sc-mode-tab:hover{border-color:rgba(59,130,246,0.5);}',
      '.sc-mode-tab.active{border-color:#3b82f6;background:rgba(59,130,246,0.15);color:#3b82f6;}',
      '.sc-preview{width:100%;min-height:180px;background:rgba(2,6,23,0.6);border:2px dashed rgba(148,163,184,0.3);border-radius:12px;display:flex;align-items:center;justify-content:center;margin-bottom:16px;position:relative;overflow:hidden;}',
      '.sc-preview img,.sc-preview video{max-width:100%;max-height:250px;border-radius:8px;}',
      '.sc-preview-placeholder{text-align:center;color:#64748b;font-size:13px;padding:20px;}',
      '.sc-preview-placeholder .icon{font-size:40px;margin-bottom:10px;display:block;}',
      '.sc-recording-indicator{position:absolute;top:10px;left:10px;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#ef4444;border-radius:20px;color:#fff;font-weight:900;font-size:12px;animation:sc-pulse 1s infinite;}',
      '@keyframes sc-pulse{0%,100%{opacity:1;}50%{opacity:.6;}}',
      '.sc-recording-dot{width:10px;height:10px;background:#fff;border-radius:50%;}',
      '.sc-actions{display:flex;gap:10px;flex-wrap:wrap;}',
      '.sc-btn{flex:1;min-width:100px;padding:12px 16px;border:none;border-radius:10px;font-weight:900;font-size:13px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:all .15s;}',
      '.sc-btn.primary{background:linear-gradient(135deg,#3b82f6 0%,#6366f1 100%);color:#fff;}',
      '.sc-btn.primary:hover{opacity:.9;transform:translateY(-1px);}',
      '.sc-btn.danger{background:#ef4444;color:#fff;}',
      '.sc-btn.danger:hover{background:#dc2626;}',
      '.sc-btn.success{background:#22c55e;color:#fff;}',
      '.sc-btn.success:hover{background:#16a34a;}',
      '.sc-btn.ghost{background:rgba(148,163,184,0.15);color:#e5e7eb;}',
      '.sc-btn.ghost:hover{background:rgba(148,163,184,0.25);}',
      '.sc-btn:disabled{opacity:.5;cursor:not-allowed;}',
      '.sc-status{margin-top:12px;padding:10px;border-radius:8px;font-weight:800;font-size:12px;text-align:center;}',
      '.sc-status.info{background:rgba(59,130,246,0.15);color:#60a5fa;}',
      '.sc-status.success{background:rgba(34,197,94,0.15);color:#4ade80;}',
      '.sc-status.error{background:rgba(239,68,68,0.15);color:#f87171;}',
      '.sc-not-allowed{text-align:center;padding:30px 20px;color:#94a3b8;}',
      '.sc-not-allowed .icon{font-size:48px;margin-bottom:12px;display:block;}',
      '.sc-not-allowed .title{font-weight:900;font-size:15px;margin-bottom:8px;color:#e5e7eb;}',
      '.sc-not-allowed .desc{font-size:13px;line-height:1.5;}',
      '.sc-timer{position:absolute;bottom:10px;right:10px;padding:4px 10px;background:rgba(0,0,0,0.7);border-radius:6px;color:#fff;font-weight:900;font-size:12px;font-family:monospace;}',
      '.sc-countdown{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);z-index:1;}',
      '.sc-countdown-num{font-size:72px;font-weight:900;color:#fff;animation:sc-countPop .5s ease;}',
      '@keyframes sc-countPop{from{transform:scale(2);opacity:0;}to{transform:scale(1);opacity:1;}}',
      '.sc-slide-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:rgba(59,130,246,0.2);border-radius:6px;font-size:11px;color:#93c5fd;font-weight:700;margin-left:6px;}',
      '.sc-file-info{margin-top:8px;padding:8px;background:rgba(148,163,184,0.1);border-radius:6px;font-size:11px;color:#94a3b8;text-align:center;}'
    ].join('\n');
    document.head.appendChild(style);
  }

  // ===== RENDER =====
  function render() {
    if (!state.container) return;
    state.container.innerHTML =
      '<div class="sc-panel" id="scPanel">' +
        '<div class="sc-header">' +
          '<div class="sc-header-title">📸 Chụp / Quay màn hình' +
            '<span class="sc-slide-badge">Slide ' + escapeHtml(state.slideNumber) + '</span>' +
          '</div>' +
          '<button class="sc-close-btn" id="scCloseBtn">✕</button>' +
        '</div>' +
        '<div class="sc-body" id="scBody">' +
          (state.isAllowed ? renderAllowedContent() : renderNotAllowedContent()) +
        '</div>' +
      '</div>';
    bindEvents();
  }

  function renderNotAllowedContent() {
    return '<div class="sc-not-allowed">' +
      '<span class="icon">🔒</span>' +
      '<div class="title">Chưa được phép</div>' +
      '<div class="desc">Giáo viên chưa cho phép chụp/quay màn hình.<br>Vui lòng chờ GV mở tính năng này.</div>' +
    '</div>';
  }

  function renderAllowedContent() {
    var html = '';

    // Mode tabs (chỉ hiện khi chưa chụp/quay xong)
    if (!state.capturedImage && !state.capturedVideo && !state.isRecording && !state.isCountingDown) {
      html += '<div class="sc-mode-tabs">' +
        '<div class="sc-mode-tab ' + (state.mode === 'screenshot' ? 'active' : '') + '" data-mode="screenshot">📷 Chụp ảnh</div>' +
        '<div class="sc-mode-tab ' + (state.mode === 'video' ? 'active' : '') + '" data-mode="video">🎬 Quay video</div>' +
      '</div>';
    }

    // Preview area
    html += '<div class="sc-preview" id="scPreview">' + renderPreviewContent() + '</div>';

    // Actions
    html += '<div class="sc-actions" id="scActions">' + renderActionButtons() + '</div>';

    // Status
    html += '<div class="sc-status" id="scStatus" style="display:none;"></div>';

    // File info
    if (state.capturedImage || state.capturedVideoBlob) {
      var size = state.capturedVideoBlob ? state.capturedVideoBlob.size : 0;
      if (state.capturedImage) {
        // dataURL size estimate
        size = Math.round(state.capturedImage.length * 0.75);
      }
      html += '<div class="sc-file-info">';
      html += state.capturedImage ? '📷 Ảnh PNG' : '🎬 Video WebM (' + state._recordSeconds + 's)';
      html += ' · ' + formatSize(size);
      if (size > MAX_FILE_SIZE) {
        html += ' · <span style="color:#f87171;">⚠️ Quá lớn!</span>';
      }
      html += '</div>';
    }

    return html;
  }

  function renderPreviewContent() {
    if (state.capturedImage) {
      return '<img src="' + escapeHtml(state.capturedImage) + '" alt="Screenshot" />';
    }
    if (state.capturedVideo) {
      return '<video src="' + escapeHtml(state.capturedVideo) + '" controls></video>';
    }
    if (state.isCountingDown) {
      return '<div class="sc-countdown"><div class="sc-countdown-num" id="scCountdownNum">' + state.countdownValue + '</div></div>';
    }
    if (state.isRecording) {
      return '<div class="sc-recording-indicator"><span class="sc-recording-dot"></span>Đang quay...</div>' +
        '<video id="scLivePreview" autoplay muted style="max-width:100%;max-height:250px;"></video>' +
        '<div class="sc-timer" id="scTimer">00:00</div>';
    }

    var icon = state.mode === 'screenshot' ? '📷' : '🎬';
    var text = state.mode === 'screenshot'
      ? 'Bấm nút bên dưới để chọn cửa sổ cần chụp'
      : 'Bấm nút bên dưới để bắt đầu quay (tối đa ' + state.maxVideoSeconds + 's)';
    return '<div class="sc-preview-placeholder"><span class="icon">' + icon + '</span>' + text + '</div>';
  }

  function renderActionButtons() {
    if (state.capturedImage || state.capturedVideo) {
      var sizeOk = true;
      if (state.capturedVideoBlob && state.capturedVideoBlob.size > MAX_FILE_SIZE) sizeOk = false;
      return '<button class="sc-btn ghost" id="scRetakeBtn">🔄 Làm lại</button>' +
        '<button class="sc-btn success" id="scSubmitBtn"' + (sizeOk ? '' : ' disabled title="File quá lớn"') + '>📤 Gửi cho GV</button>';
    }
    if (state.isCountingDown) {
      return '<button class="sc-btn danger" id="scCancelCountdownBtn">✕ Huỷ</button>';
    }
    if (state.isRecording) {
      return '<button class="sc-btn danger" id="scStopBtn">⏹️ Dừng quay</button>';
    }
    if (state.mode === 'screenshot') {
      return '<button class="sc-btn primary" id="scSelectBtn">🖥️ Chọn màn hình & Chụp</button>';
    }
    return '<button class="sc-btn primary" id="scSelectBtn">🖥️ Chọn màn hình & Quay</button>';
  }

  // ===== EVENTS =====
  function bindEvents() {
    var closeBtn = $('scCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', function() { ScreenCapture.hide(); });

    // Mode tabs
    var tabs = document.querySelectorAll('.sc-mode-tab');
    tabs.forEach(function(tab) {
      tab.addEventListener('click', function() {
        var mode = tab.dataset.mode;
        if (mode && mode !== state.mode && !state.isRecording && !state.isCountingDown) {
          state.mode = mode;
          state.capturedImage = null;
          state.capturedVideo = null;
          state.capturedVideoBlob = null;
          updateContent();
        }
      });
    });

    bindActionButtons();
  }

  function bindActionButtons() {
    var selectBtn = $('scSelectBtn');
    var retakeBtn = $('scRetakeBtn');
    var submitBtn = $('scSubmitBtn');
    var stopBtn = $('scStopBtn');
    var cancelBtn = $('scCancelCountdownBtn');

    if (selectBtn) selectBtn.addEventListener('click', startCapture);
    if (retakeBtn) retakeBtn.addEventListener('click', function() {
      state.capturedImage = null;
      state.capturedVideo = null;
      state.capturedVideoBlob = null;
      state._recordSeconds = 0;
      updateContent();
    });
    if (submitBtn) submitBtn.addEventListener('click', submitCapture);
    if (stopBtn) stopBtn.addEventListener('click', stopRecording);
    if (cancelBtn) cancelBtn.addEventListener('click', cancelCountdown);
  }

  function updateContent() {
    var body = $('scBody');
    if (!body) return;
    body.innerHTML = state.isAllowed ? renderAllowedContent() : renderNotAllowedContent();
    bindEvents();

    // Attach live preview if recording
    if (state.isRecording && state.mediaStream) {
      var livePreview = $('scLivePreview');
      if (livePreview) livePreview.srcObject = state.mediaStream;
    }
  }

  function showStatus(msg, type) {
    var statusEl = $('scStatus');
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = 'sc-status ' + type;
    statusEl.style.display = '';
    if (type === 'success') {
      setTimeout(function() { if (statusEl) statusEl.style.display = 'none'; }, 3000);
    }
  }

  // ===== CAPTURE LOGIC =====
  async function startCapture() {
    try {
      var stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always', displaySurface: 'monitor' },
        audio: false
      });
      state.mediaStream = stream;

      if (state.mode === 'screenshot') {
        await captureScreenshot(stream);
      } else {
        // Countdown 3-2-1 trước khi quay
        startCountdown(stream);
      }
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
        showToast('❌ Đã huỷ chọn màn hình');
      } else {
        showToast('❌ Lỗi: ' + err.message, 4000);
      }
      cleanupStream();
    }
  }

  function startCountdown(stream) {
    state.isCountingDown = true;
    state.countdownValue = 3;
    updateContent();

    state._countdownInterval = setInterval(function() {
      state.countdownValue--;
      var numEl = $('scCountdownNum');
      if (numEl) {
        if (state.countdownValue > 0) {
          numEl.textContent = state.countdownValue;
          numEl.style.animation = 'none';
          // Force reflow
          void numEl.offsetWidth;
          numEl.style.animation = 'sc-countPop .5s ease';
        }
      }
      if (state.countdownValue <= 0) {
        clearInterval(state._countdownInterval);
        state._countdownInterval = null;
        state.isCountingDown = false;
        startVideoRecording(stream);
      }
    }, 1000);
  }

  function cancelCountdown() {
    clearInterval(state._countdownInterval);
    state._countdownInterval = null;
    state.isCountingDown = false;
    state.countdownValue = 0;
    cleanupStream();
    updateContent();
  }

  async function captureScreenshot(stream) {
    try {
      var track = stream.getVideoTracks()[0];
      var imageCapture = new ImageCapture(track);
      var bitmap = await imageCapture.grabFrame();

      var canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);

      state.capturedImage = canvas.toDataURL('image/png');

      stream.getTracks().forEach(function(t) { t.stop(); });
      state.mediaStream = null;
      updateContent();
      showToast('📷 Đã chụp xong! Xem lại và gửi cho GV.');
    } catch (err) {
      console.error('[ScreenCapture] Screenshot error:', err);
      showStatus('Lỗi chụp ảnh: ' + err.message, 'error');
      cleanupStream();
    }
  }

  function startVideoRecording(stream) {
    state.isRecording = true;
    state.recordedChunks = [];
    state._recordSeconds = 0;
    updateContent();

    // Attach live preview
    var livePreview = $('scLivePreview');
    if (livePreview) livePreview.srcObject = stream;

    // Timer
    var timerEl = $('scTimer');
    state._timerInterval = setInterval(function() {
      state._recordSeconds++;
      if (timerEl) {
        var m = Math.floor(state._recordSeconds / 60).toString().padStart(2, '0');
        var s = (state._recordSeconds % 60).toString().padStart(2, '0');
        timerEl.textContent = m + ':' + s;
        // Cảnh báo khi gần hết thời gian
        if (state._recordSeconds >= state.maxVideoSeconds - 5) {
          timerEl.style.background = '#ef4444';
        }
      }
      if (state._recordSeconds >= state.maxVideoSeconds) {
        showToast('⏰ Đã hết thời gian quay (' + state.maxVideoSeconds + 's)');
        stopRecording();
      }
    }, 1000);

    // MediaRecorder
    var mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : 'video/webm';

    var recorder = new MediaRecorder(stream, { mimeType: mimeType });
    state.mediaRecorder = recorder;

    recorder.ondataavailable = function(e) {
      if (e.data && e.data.size > 0) state.recordedChunks.push(e.data);
    };

    recorder.onstop = function() {
      clearInterval(state._timerInterval);
      state._timerInterval = null;
      var blob = new Blob(state.recordedChunks, { type: mimeType });
      state.capturedVideo = URL.createObjectURL(blob);
      state.capturedVideoBlob = blob;
      state.isRecording = false;
      cleanupStream();
      updateContent();
      if (blob.size > MAX_FILE_SIZE) {
        showToast('⚠️ Video quá lớn (' + formatSize(blob.size) + '). Hãy quay ngắn hơn.', 5000);
      } else {
        showToast('🎬 Đã quay xong! Xem lại và gửi cho GV.');
      }
    };

    // Auto stop when user stops sharing
    stream.getVideoTracks()[0].onended = function() {
      if (state.isRecording) stopRecording();
    };

    recorder.start(1000);
  }

  function stopRecording() {
    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
      state.mediaRecorder.stop();
    }
  }

  function cleanupStream() {
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach(function(t) { t.stop(); });
      state.mediaStream = null;
    }
  }

  // Dừng mọi thứ khi GV tắt quyền
  function forceStopAll() {
    // Dừng countdown
    if (state._countdownInterval) {
      clearInterval(state._countdownInterval);
      state._countdownInterval = null;
    }
    state.isCountingDown = false;
    state.countdownValue = 0;

    // Dừng recording
    if (state.isRecording) {
      // Bỏ qua kết quả recording khi GV tắt
      if (state.mediaRecorder) {
        state.mediaRecorder.ondataavailable = null;
        state.mediaRecorder.onstop = null;
        try { state.mediaRecorder.stop(); } catch (_) {}
      }
      clearInterval(state._timerInterval);
      state._timerInterval = null;
      state.isRecording = false;
      state.recordedChunks = [];
    }

    // Cleanup
    cleanupStream();
    state.capturedImage = null;
    state.capturedVideo = null;
    state.capturedVideoBlob = null;
    state._recordSeconds = 0;
  }

  // ===== SUBMIT =====
  async function submitCapture() {
    showStatus('Đang gửi...', 'info');

    try {
      var formData = new FormData();
      formData.append('studentName', state.studentName);
      formData.append('className', state.className);
      formData.append('slideNumber', state.slideNumber);

      if (state.capturedImage) {
        var resp = await fetch(state.capturedImage);
        var blob = await resp.blob();
        if (blob.size > MAX_FILE_SIZE) {
          showStatus('❌ Ảnh quá lớn (' + formatSize(blob.size) + ')', 'error');
          return;
        }
        formData.append('file', blob, 'screenshot_' + Date.now() + '.png');
        formData.append('type', 'screenshot');
      } else if (state.capturedVideoBlob) {
        if (state.capturedVideoBlob.size > MAX_FILE_SIZE) {
          showStatus('❌ Video quá lớn (' + formatSize(state.capturedVideoBlob.size) + '). Hãy quay ngắn hơn.', 'error');
          return;
        }
        formData.append('file', state.capturedVideoBlob, 'recording_' + Date.now() + '.webm');
        formData.append('type', 'video');
      } else {
        showStatus('Không có dữ liệu để gửi', 'error');
        return;
      }

      var res = await fetch('/api/submit-screen-capture', { method: 'POST', body: formData });
      var result = await res.json();

      if (result && result.success) {
        showStatus('✅ Đã gửi thành công!', 'success');
        showToast('📤 Đã gửi ảnh/video cho giáo viên!');

        // Emit socket event
        if (state.socket) {
          state.socket.emit('studentSubmitted', {
            studentName: state.studentName,
            slideNumber: state.slideNumber,
            type: 'screencapture'
          });
        }

        state.capturedImage = null;
        state.capturedVideo = null;
        state.capturedVideoBlob = null;
        state._recordSeconds = 0;

        setTimeout(function() { updateContent(); }, 2000);
      } else {
        showStatus('❌ ' + (result?.message || 'Lỗi gửi bài'), 'error');
      }
    } catch (err) {
      showStatus('❌ ' + err.message, 'error');
    }
  }

  // ===== SOCKET EVENTS =====
  function bindSocketEvents() {
    if (!state.socket) return;

    // GV cho phép/không cho phép
    state.socket.on('screenCaptureAllowed', function(data) {
      var allowed = !!data?.allowed;

      if (!allowed && state.isAllowed) {
        // GV vừa tắt quyền → dừng mọi thứ
        forceStopAll();
        showToast('🔒 Giáo viên đã tắt chụp/quay màn hình');
      }

      state.isAllowed = allowed;
      updateContent();

      // Update header slide badge if needed
      if (data?.slideNumber) {
        state.slideNumber = Number(data.slideNumber) || state.slideNumber;
      }
    });

    // Đồng bộ slide number khi GV chuyển slide
    state.socket.on('goToSlide', function(data) {
      state.slideNumber = Number(data?.slideNumber) || state.slideNumber;
      // Update badge nếu panel đang hiển thị
      var badge = document.querySelector('.sc-slide-badge');
      if (badge) badge.textContent = 'Slide ' + state.slideNumber;
    });
  }

  // ===== PUBLIC API =====
  ScreenCapture.init = function(opts) {
    ensureStyles();

    state.container = opts.container || null;
    state.socket = opts.socket || window.socket || null;
    state.role = opts.role || 'student';
    state.slideNumber = Number(opts.slideNumber) || 0;
    state.studentName = opts.studentName || '';
    state.className = opts.className || '';
    state.isAllowed = !!opts.isAllowed;
    state.mounted = true;

    if (!state.container) {
      var div = document.createElement('div');
      div.id = 'screenCaptureContainer';
      document.body.appendChild(div);
      state.container = div;
    }

    render();
    bindSocketEvents();
  };

  ScreenCapture.show = function() {
    var panel = $('scPanel');
    if (panel) panel.classList.add('visible');
  };

  ScreenCapture.hide = function() {
    var panel = $('scPanel');
    if (panel) panel.classList.remove('visible');

    // Không dừng recording khi đóng panel (HS vẫn có thể quay)
    // Chỉ dừng khi GV tắt quyền hoặc HS bấm dừng
  };

  ScreenCapture.toggle = function() {
    var panel = $('scPanel');
    if (panel && panel.classList.contains('visible')) {
      ScreenCapture.hide();
    } else {
      ScreenCapture.show();
    }
  };

  ScreenCapture.setAllowed = function(allowed) {
    if (!allowed && state.isAllowed) {
      forceStopAll();
    }
    state.isAllowed = !!allowed;
    updateContent();
  };

  ScreenCapture.setSlideNumber = function(sn) {
    state.slideNumber = Number(sn) || 0;
    var badge = document.querySelector('.sc-slide-badge');
    if (badge) badge.textContent = 'Slide ' + state.slideNumber;
  };

  ScreenCapture.updateStudentInfo = function(name, className) {
    state.studentName = name || '';
    state.className = className || '';
  };

  ScreenCapture.isVisible = function() {
    var panel = $('scPanel');
    return panel && panel.classList.contains('visible');
  };

  ScreenCapture.destroy = function() {
    forceStopAll();
    if (state.container) state.container.innerHTML = '';
    state.mounted = false;
  };

  window.ScreenCapture = ScreenCapture;
})();
