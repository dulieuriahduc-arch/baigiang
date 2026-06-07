/**
 * Paper Grader Module
 * Chấm điểm bài kiểm tra trên giấy bằng camera
 * 
 * Luồng:
 * 1. Chụp bài mẫu (đáp án) → đánh dấu vị trí đáp án đúng
 * 2. Chụp bài làm học sinh → so khớp vị trí → tính điểm
 */
(function () {
  'use strict';

  // ============ STATE ============
  let _overlay = null;
  let _stream = null;
  let _masterImg = null;       // base64 ảnh mẫu
  let _masterMarks = [];       // [{x,y,w,h}] vị trí đáp án đúng (tỉ lệ 0-1)
  let _pointPerMark = 1;       // điểm mỗi đáp án
  let _totalPoints = 10;       // thang điểm
  let _step = 'idle';          // idle | master-capture | master-mark | student-capture | result | manage
  let _currentSession = null;  // {id, scanToken, testName, className}
  let _testName = 'Kiểm tra';
  let _className = '';
  let _studentImageFile = null; // tên file ảnh bài HS đã upload

  // ============ CSS ============
  const CSS = `
  .pg-overlay{position:fixed;inset:0;z-index:10500;background:#0f172a;display:flex;flex-direction:column;color:#e5e7eb;font-family:system-ui,-apple-system,sans-serif;}
  .pg-header{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:rgba(15,23,42,0.95);border-bottom:1px solid rgba(148,163,184,0.2);flex-shrink:0;}
  .pg-header h3{margin:0;font-size:15px;font-weight:900;}
  .pg-close{background:none;border:0;color:#94a3b8;font-size:22px;cursor:pointer;padding:4px 8px;border-radius:8px;}
  .pg-close:hover{background:rgba(148,163,184,0.2);color:#e5e7eb;}
  .pg-body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:auto;position:relative;}
  .pg-video-wrap{position:relative;width:100%;max-width:720px;flex:1;display:flex;align-items:center;justify-content:center;}
  .pg-video-wrap video{width:100%;max-height:80vh;border-radius:12px;background:#000;}
  .pg-canvas-wrap{position:relative;width:100%;max-width:720px;display:flex;align-items:center;justify-content:center;}
  .pg-canvas-wrap canvas{max-width:100%;max-height:75vh;border-radius:12px;cursor:crosshair;}
  .pg-footer{display:flex;gap:10px;padding:12px 16px;justify-content:center;align-items:center;flex-shrink:0;flex-wrap:wrap;}
  .pg-btn{border:0;border-radius:10px;padding:10px 20px;font-weight:800;font-size:14px;cursor:pointer;transition:all 0.12s;}
  .pg-btn-primary{background:#3b82f6;color:#fff;}
  .pg-btn-primary:hover{background:#2563eb;}
  .pg-btn-success{background:#22c55e;color:#fff;}
  .pg-btn-success:hover{background:#16a34a;}
  .pg-btn-warning{background:#f59e0b;color:#0f172a;}
  .pg-btn-warning:hover{background:#d97706;}
  .pg-btn-danger{background:#ef4444;color:#fff;}
  .pg-btn-danger:hover{background:#dc2626;}
  .pg-btn-secondary{background:rgba(148,163,184,0.15);color:#e5e7eb;}
  .pg-btn-secondary:hover{background:rgba(148,163,184,0.25);}
  .pg-info{font-size:13px;color:#94a3b8;text-align:center;padding:8px;}
  .pg-mark{position:absolute;border:2px solid #22c55e;background:rgba(34,197,94,0.2);border-radius:4px;pointer-events:none;}
  .pg-mark-idx{position:absolute;top:-2px;left:-2px;background:#22c55e;color:#fff;font-size:10px;font-weight:900;width:16px;height:16px;border-radius:50%;display:flex;align-items:center;justify-content:center;}
  .pg-settings{display:flex;gap:12px;align-items:center;padding:8px 16px;background:rgba(30,41,59,0.8);border-radius:10px;}
  .pg-settings label{font-size:12px;font-weight:700;color:#94a3b8;}
  .pg-settings input{width:60px;padding:4px 8px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:rgba(255,255,255,0.9);color:#0f172a;font-size:13px;font-weight:700;text-align:center;}
  .pg-result-card{background:rgba(30,41,59,0.95);border:1px solid rgba(148,163,184,0.3);border-radius:16px;padding:24px;text-align:center;max-width:400px;width:90%;}
  .pg-result-score{font-size:48px;font-weight:900;margin:12px 0;}
  .pg-result-detail{font-size:14px;color:#94a3b8;margin:8px 0;}
  .pg-result-pass{color:#22c55e;}
  .pg-result-fail{color:#ef4444;}
  .pg-step-indicator{display:flex;gap:8px;padding:8px 16px;}
  .pg-step{padding:4px 12px;border-radius:999px;font-size:11px;font-weight:800;background:rgba(148,163,184,0.12);color:#64748b;}
  .pg-step.active{background:rgba(59,130,246,0.2);color:#3b82f6;}
  .pg-step.done{background:rgba(34,197,94,0.2);color:#22c55e;}
  .pg-compare-wrap{display:flex;gap:12px;width:100%;max-width:900px;padding:8px;overflow:auto;align-items:flex-start;justify-content:center;flex-wrap:wrap;}
  .pg-compare-img{position:relative;border-radius:12px;overflow:hidden;background:#000;flex:1;min-width:280px;max-width:440px;}
  .pg-compare-img img{width:100%;display:block;}
  .pg-compare-label{position:absolute;top:8px;left:8px;padding:4px 10px;border-radius:8px;font-size:11px;font-weight:900;z-index:1;}
  .pg-mark-correct{border-color:#22c55e;background:rgba(34,197,94,0.25);}
  .pg-mark-wrong{border-color:#ef4444;background:rgba(239,68,68,0.25);}
  .pg-qr-wrap{display:flex;flex-direction:column;align-items:center;gap:8px;margin:12px 0;}
  .pg-qr-wrap img{border-radius:12px;background:#fff;padding:8px;}
  .pg-qr-url{font-size:11px;color:#64748b;word-break:break-all;max-width:300px;text-align:center;}
  .pg-manage-table{width:100%;border-collapse:collapse;font-size:13px;}
  .pg-manage-table th,.pg-manage-table td{padding:8px 10px;border-bottom:1px solid rgba(148,163,184,0.15);text-align:left;}
  .pg-manage-table th{color:#94a3b8;font-weight:700;font-size:11px;text-transform:uppercase;}
  .pg-manage-table tr:hover td{background:rgba(59,130,246,0.08);}
  .pg-manage-wrap{width:100%;max-width:900px;overflow:auto;padding:8px 16px;}
  .pg-session-card{background:rgba(30,41,59,0.95);border:1px solid rgba(148,163,184,0.2);border-radius:12px;padding:16px;margin:8px 0;cursor:pointer;transition:border-color 0.15s;}
  .pg-session-card:hover{border-color:#3b82f6;}
  .pg-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;}
  .pg-tabs{display:flex;gap:4px;padding:0 16px;}
  .pg-tab{padding:6px 16px;border-radius:8px 8px 0 0;font-size:13px;font-weight:700;cursor:pointer;background:rgba(148,163,184,0.1);color:#94a3b8;border:none;}
  .pg-tab.active{background:rgba(59,130,246,0.2);color:#3b82f6;}
  `;


  // ============ UTILITY ============
  function _el(tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => {
      if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v);
    });
    return e;
  }

  function _injectCSS() {
    if (document.getElementById('pg-style')) return;
    const s = document.createElement('style');
    s.id = 'pg-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ============ CAMERA ============
  let _currentFacing = 'environment';
  let _currentDeviceId = null;
  let _cameraDevices = [];

  async function _enumerateDevices() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      _cameraDevices = devices.filter(d => d.kind === 'videoinput');
    } catch (_) { _cameraDevices = []; }
  }

  async function _startCamera(videoEl, switcherContainer) {
    _stopCamera();
    videoEl.muted = true;
    try {
      const constraints = { video: _currentDeviceId
        ? { deviceId: { exact: _currentDeviceId }, width: { ideal: 1280 }, height: { ideal: 960 } }
        : { facingMode: _currentFacing, width: { ideal: 1280 }, height: { ideal: 960 } }
      };
      _stream = await navigator.mediaDevices.getUserMedia(constraints);
      videoEl.srcObject = _stream;
      await videoEl.play();
      await _enumerateDevices();
      if (switcherContainer) _renderCameraSwitcher(switcherContainer, videoEl);
    } catch (e) {
      // Dọn stream cũ nếu có
      _stopCamera();
      try {
        _stream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoEl.srcObject = _stream;
        await videoEl.play();
        await _enumerateDevices();
        if (switcherContainer) _renderCameraSwitcher(switcherContainer, videoEl);
      } catch (e2) {
        console.error('[PaperGrader] Camera error:', e2);
        alert('Không thể mở camera. Vui lòng cho phép truy cập camera.');
      }
    }
  }

  function _renderCameraSwitcher(container, videoEl) {
    const old = container.querySelector('.pg-cam-switcher');
    if (old) old.remove();
    if (_cameraDevices.length <= 1) return;
    const wrap = _el('div', { class: 'pg-cam-switcher', style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } });
    _cameraDevices.forEach((dev, i) => {
      const label = dev.label || ('Camera ' + (i + 1));
      const active = _stream && _stream.getVideoTracks()[0]?.getSettings().deviceId === dev.deviceId;
      const btn = _el('button', {
        class: 'pg-btn ' + (active ? 'pg-btn-primary' : 'pg-btn-secondary'),
        text: '📷 ' + label,
        style: { fontSize: '11px', padding: '4px 10px' }
      });
      btn.onclick = () => {
        _currentDeviceId = dev.deviceId;
        _startCamera(videoEl, container);
      };
      wrap.appendChild(btn);
    });
    container.appendChild(wrap);
  }

  function _stopCamera() {
    if (_stream) {
      _stream.getTracks().forEach(t => t.stop());
      _stream = null;
    }
  }

  function _captureFrame(videoEl) {
    const c = document.createElement('canvas');
    c.width = videoEl.videoWidth || 640;
    c.height = videoEl.videoHeight || 480;
    c.getContext('2d').drawImage(videoEl, 0, 0, c.width, c.height);
    return _autoCropPaper(c);
  }

  // ============ AUTO-CROP PAPER ============
  // Tự động phát hiện vùng giấy và cắt bỏ nền
  function _autoCropPaper(sourceCanvas) {
    const w = sourceCanvas.width, h = sourceCanvas.height;
    const ctx = sourceCanvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, w, h).data;
    // Tính luminance mỗi pixel
    const lum = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      lum[i] = Math.round(0.299 * imgData[i * 4] + 0.587 * imgData[i * 4 + 1] + 0.114 * imgData[i * 4 + 2]);
    }
    // Tìm ngưỡng Otsu
    let hist = new Int32Array(256);
    for (let i = 0; i < lum.length; i++) hist[lum[i]]++;
    let total = lum.length, sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, maxVar = 0, thresh = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (wB === 0) continue;
      const wF = total - wB; if (wF === 0) break;
      sumB += t * hist[t];
      const mDiff = sumB / wB - (sum - sumB) / wF;
      const v = wB * wF * mDiff * mDiff;
      if (v > maxVar) { maxVar = v; thresh = t; }
    }
    // Quét biên: tìm vùng sáng (giấy) liên tục
    const minPct = 0.25;
    let top = 0, bottom = h - 1, left = 0, right = w - 1;
    for (let y = 0; y < h; y++) {
      let cnt = 0;
      for (let x = 0; x < w; x++) if (lum[y * w + x] > thresh) cnt++;
      if (cnt > w * minPct) { top = y; break; }
    }
    for (let y = h - 1; y >= top; y--) {
      let cnt = 0;
      for (let x = 0; x < w; x++) if (lum[y * w + x] > thresh) cnt++;
      if (cnt > w * minPct) { bottom = y; break; }
    }
    for (let x = 0; x < w; x++) {
      let cnt = 0;
      for (let y = top; y <= bottom; y++) if (lum[y * w + x] > thresh) cnt++;
      if (cnt > (bottom - top) * minPct) { left = x; break; }
    }
    for (let x = w - 1; x >= left; x--) {
      let cnt = 0;
      for (let y = top; y <= bottom; y++) if (lum[y * w + x] > thresh) cnt++;
      if (cnt > (bottom - top) * minPct) { right = x; break; }
    }
    // Nếu crop quá nhỏ → giữ nguyên
    const cw = right - left + 1, ch = bottom - top + 1;
    if (cw < w * 0.3 || ch < h * 0.3) return sourceCanvas.toDataURL('image/jpeg', 0.92);
    const cropped = document.createElement('canvas');
    cropped.width = cw; cropped.height = ch;
    cropped.getContext('2d').drawImage(sourceCanvas, left, top, cw, ch, 0, 0, cw, ch);
    return cropped.toDataURL('image/jpeg', 0.92);
  }

  // Auto-crop ảnh từ file chọn
  function _autoCropFromFile(file, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        callback(_autoCropPaper(c));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Upload ảnh bài HS lên server
  async function _uploadStudentImage(dataUrl) {
    if (!_currentSession) return null;
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const form = new FormData();
      form.append('token', _currentSession.scanToken);
      form.append('image', blob, 'student.jpg');
      const resp = await fetch('/api/paper-grader/session/' + _currentSession.id + '/upload-image', { method: 'POST', body: form });
      const data = await resp.json();
      return data.success ? data.filename : null;
    } catch { return null; }
  }

  // ============ RENDER STEPS ============
  function _renderOverlay() {
    _injectCSS();
    if (_overlay) _overlay.remove();

    _overlay = _el('div', { class: 'pg-overlay' });

    // Header
    const header = _el('div', { class: 'pg-header' });
    const title = _el('h3', { text: '📝 Chấm bài kiểm tra giấy' });
    const closeBtn = _el('button', { class: 'pg-close', text: '✕' });
    closeBtn.onclick = close;
    header.append(title, closeBtn);

    // Step indicator
    const steps = _el('div', { class: 'pg-step-indicator' });
    const stepData = [
      { id: 'master-capture', label: '1. Chụp đáp án' },
      { id: 'master-mark', label: '2. Đánh dấu' },
      { id: 'student-capture', label: '3. Chấm bài' },
    ];
    if (_step !== 'manage') {
      stepData.forEach(sd => {
        const cls = _step === sd.id ? 'pg-step active'
          : (_stepOrder(sd.id) < _stepOrder(_step) ? 'pg-step done' : 'pg-step');
        const sp = _el('span', { class: cls, text: sd.label });
        steps.appendChild(sp);
      });
    }
    header.appendChild(steps);

    // Body
    const body = _el('div', { class: 'pg-body' });

    // Footer
    const footer = _el('div', { class: 'pg-footer' });

    // Render step content
    switch (_step) {
      case 'master-capture': _renderMasterCapture(body, footer); break;
      case 'master-mark': _renderMasterMark(body, footer); break;
      case 'student-capture': _renderStudentCapture(body, footer); break;
      case 'result': _renderResult(body, footer); break;
      case 'manage': _renderManage(body, footer); break;
      default: _renderStart(body, footer); break;
    }

    _overlay.append(header, body, footer);
    document.body.appendChild(_overlay);
  }

  function _stepOrder(s) {
    const order = { 'idle': 0, 'master-capture': 1, 'master-mark': 2, 'student-capture': 3, 'result': 4 };
    return order[s] || 0;
  }

  // --- Step: Start ---
  function _renderStart(body, footer) {
    const card = _el('div', { class: 'pg-result-card' });
    card.innerHTML = `
      <div style="font-size:64px;margin-bottom:16px;">📝</div>
      <h3 style="margin:0 0 8px;font-size:18px;">Chấm bài kiểm tra giấy</h3>
      <p style="color:#94a3b8;font-size:13px;margin:0 0 16px;">
        Bước 1: Chụp bài mẫu (đáp án)<br>
        Bước 2: Đánh dấu vị trí đáp án đúng<br>
        Bước 3: Chụp bài học sinh để chấm điểm
      </p>
    `;
    // Nhập tên bài kiểm tra + lớp
    const formWrap = _el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', margin: '12px 0', textAlign: 'left' } });
    formWrap.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;">
        <label style="font-size:12px;font-weight:700;color:#94a3b8;min-width:80px;">Tên bài:</label>
        <input type="text" id="pgTestName" value="${_escHtml(_testName)}" placeholder="VD: Kiểm tra Toán HK1" style="flex:1;padding:6px 10px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:rgba(255,255,255,0.9);color:#0f172a;font-size:13px;">
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <label style="font-size:12px;font-weight:700;color:#94a3b8;min-width:80px;">Lớp:</label>
        <input type="text" id="pgClassName" value="${_escHtml(_className)}" placeholder="VD: 6A1" style="flex:1;padding:6px 10px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:rgba(255,255,255,0.9);color:#0f172a;font-size:13px;">
      </div>
    `;
    card.appendChild(formWrap);

    // Cài đặt thang điểm
    const settings = _el('div', { class: 'pg-settings', style: { margin: '12px 0' } });
    settings.innerHTML = `
      <label>Thang điểm:</label>
      <input type="number" id="pgTotalPoints" value="${_totalPoints}" min="1" max="100">
    `;
    card.appendChild(settings);

    // QR Code hiển thị ngay khi đã tạo session
    const qrArea = _el('div', { id: 'pgIdleQR' });
    card.appendChild(qrArea);

    body.appendChild(card);

    // Nếu chưa có session → tạo session + QR tự động
    if (!_currentSession) {
      _createSessionEarly(qrArea);
    } else {
      // Đã có session → hiện QR ngay
      setTimeout(() => _generateSessionQR('pgIdleQR'), 50);
    }

    const startBtn = _el('button', { class: 'pg-btn pg-btn-primary', text: '📸 Bắt đầu chụp bài mẫu' });
    startBtn.onclick = () => {
      const inp = document.getElementById('pgTotalPoints');
      if (inp) _totalPoints = Math.max(1, parseInt(inp.value) || 10);
      const tn = document.getElementById('pgTestName');
      if (tn) _testName = tn.value.trim() || 'Kiểm tra';
      const cn = document.getElementById('pgClassName');
      if (cn) _className = cn.value.trim();
      _step = 'master-capture';
      _renderOverlay();
    };

    const manageBtn = _el('button', { class: 'pg-btn pg-btn-secondary', text: '📊 Quản lý bài đã chấm' });
    manageBtn.onclick = () => { _step = 'manage'; _renderOverlay(); };

    footer.append(startBtn, manageBtn);
  }

  async function _createSessionEarly(qrArea) {
    qrArea.innerHTML = '<div style="text-align:center;color:#94a3b8;font-size:12px;padding:8px;">⏳ Đang tạo QR...</div>';
    try {
      const token = localStorage.getItem('teacherToken') || sessionStorage.getItem('teacherToken') || '';
      const resp = await fetch('/api/paper-grader/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Teacher-Token': token },
        body: JSON.stringify({ testName: _testName, className: _className, totalPoints: _totalPoints })
      });
      const data = await resp.json();
      if (data.success) {
        _currentSession = data.session;
        _generateSessionQR('pgIdleQR');
        _listenResults();
      } else {
        qrArea.innerHTML = '<div style="color:#ef4444;font-size:12px;">Lỗi tạo QR: ' + (data.message || '') + '</div>';
      }
    } catch (e) {
      qrArea.innerHTML = '<div style="color:#ef4444;font-size:12px;">Lỗi kết nối: ' + e.message + '</div>';
    }
  }

  function _escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  // --- Step: Master Capture ---
  function _renderMasterCapture(body, footer) {
    const wrap = _el('div', { class: 'pg-video-wrap' });
    const video = _el('video', { playsinline: '', autoplay: '', muted: '' });
    video.muted = true;
    wrap.appendChild(video);
    body.appendChild(wrap);

    const info = _el('div', { class: 'pg-info', text: '📷 Chụp bài kiểm tra mẫu có đánh dấu đáp án đúng' });
    body.appendChild(info);

    // Nút chụp + chọn file
    const captureBtn = _el('button', { class: 'pg-btn pg-btn-success', text: '📸 Chụp ảnh' });
    captureBtn.onclick = () => {
      _masterImg = _captureFrame(video);
      _stopCamera();
      _masterMarks = [];
      _step = 'master-mark';
      _renderOverlay();
    };

    const fileBtn = _el('button', { class: 'pg-btn pg-btn-secondary', text: '📁 Chọn ảnh từ file' });
    const fileInput = _el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      _autoCropFromFile(file, (cropped) => {
        _masterImg = cropped;
        _stopCamera();
        _masterMarks = [];
        _step = 'master-mark';
        _renderOverlay();
      });
    };
    fileBtn.onclick = () => fileInput.click();

    footer.append(captureBtn, fileBtn, fileInput);

    // Start camera
    _startCamera(video, footer);
  }

  // --- Step: Master Mark ---
  function _renderMasterMark(body, footer) {
    const wrap = _el('div', { class: 'pg-canvas-wrap' });
    const canvas = _el('canvas');
    wrap.appendChild(canvas);
    body.appendChild(wrap);

    // Marks overlay (absolute trên canvas)
    const marksLayer = _el('div', { style: { position: 'absolute', inset: '0', pointerEvents: 'none' } });
    wrap.appendChild(marksLayer);

    const info = _el('div', { class: 'pg-info' });
    info.innerHTML = `🖱️ Kéo chuột để khoanh vùng đáp án đúng. Đã đánh dấu: <strong id="pgMarkCount">${_masterMarks.length}</strong> vị trí`;
    body.appendChild(info);

    // Load ảnh vào canvas
    const img = new Image();
    img.onload = () => {
      // Fit canvas trong container
      const maxW = Math.min(720, window.innerWidth - 32);
      const maxH = window.innerHeight * 0.7;
      let w = img.width, h = img.height;
      const ratio = Math.min(maxW / w, maxH / h, 1);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);

      // Render existing marks
      _drawMarksOnLayer(marksLayer, w, h);

      // Drawing logic
      let drawing = false, sx = 0, sy = 0;
      const selBox = _el('div', { style: { position: 'absolute', border: '2px dashed #3b82f6', background: 'rgba(59,130,246,0.15)', display: 'none', pointerEvents: 'none' } });
      wrap.appendChild(selBox);

      const getPos = (e) => {
        const r = canvas.getBoundingClientRect();
        const touch = e.touches ? e.touches[0] : e;
        return { x: touch.clientX - r.left, y: touch.clientY - r.top };
      };

      const onStart = (e) => {
        e.preventDefault();
        const p = getPos(e);
        sx = p.x; sy = p.y;
        drawing = true;
        selBox.style.display = 'block';
        selBox.style.left = sx + 'px';
        selBox.style.top = sy + 'px';
        selBox.style.width = '0';
        selBox.style.height = '0';
      };
      const onMove = (e) => {
        if (!drawing) return;
        e.preventDefault();
        const p = getPos(e);
        const x = Math.min(sx, p.x), y = Math.min(sy, p.y);
        selBox.style.left = x + 'px';
        selBox.style.top = y + 'px';
        selBox.style.width = Math.abs(p.x - sx) + 'px';
        selBox.style.height = Math.abs(p.y - sy) + 'px';
      };
      const onEnd = (e) => {
        if (!drawing) return;
        drawing = false;
        selBox.style.display = 'none';
        const p = e.changedTouches ? { x: parseFloat(selBox.style.left) + parseFloat(selBox.style.width), y: parseFloat(selBox.style.top) + parseFloat(selBox.style.height) } : getPos(e);
        const x1 = Math.min(sx, p.x), y1 = Math.min(sy, p.y);
        const bw = Math.abs(p.x - sx), bh = Math.abs(p.y - sy);
        if (bw < 8 || bh < 8) return; // quá nhỏ
        // Lưu tỉ lệ 0-1
        _masterMarks.push({
          x: x1 / canvas.width,
          y: y1 / canvas.height,
          w: bw / canvas.width,
          h: bh / canvas.height
        });
        _drawMarksOnLayer(marksLayer, canvas.width, canvas.height);
        const mc = document.getElementById('pgMarkCount');
        if (mc) mc.textContent = _masterMarks.length;
      };

      canvas.style.pointerEvents = 'auto';
      canvas.addEventListener('mousedown', onStart);
      canvas.addEventListener('mousemove', onMove);
      canvas.addEventListener('mouseup', onEnd);
      canvas.addEventListener('touchstart', onStart, { passive: false });
      canvas.addEventListener('touchmove', onMove, { passive: false });
      canvas.addEventListener('touchend', onEnd);
    };
    img.src = _masterImg;

    // Nút xóa đánh dấu cuối
    const undoBtn = _el('button', { class: 'pg-btn pg-btn-warning', text: '↩️ Xóa dấu cuối' });
    undoBtn.onclick = () => {
      _masterMarks.pop();
      _drawMarksOnLayer(marksLayer, canvas.width, canvas.height);
      const mc = document.getElementById('pgMarkCount');
      if (mc) mc.textContent = _masterMarks.length;
    };

    const clearBtn = _el('button', { class: 'pg-btn pg-btn-danger', text: '🗑️ Xóa tất cả' });
    clearBtn.onclick = () => {
      _masterMarks = [];
      _drawMarksOnLayer(marksLayer, canvas.width, canvas.height);
      const mc = document.getElementById('pgMarkCount');
      if (mc) mc.textContent = 0;
    };

    // Cài đặt thang điểm
    const settings = _el('div', { class: 'pg-settings' });
    settings.innerHTML = `<label>Thang điểm:</label><input type="number" id="pgTotalPts2" value="${_totalPoints}" min="1" max="100">`;
    
    const nextBtn = _el('button', { class: 'pg-btn pg-btn-primary', text: '✅ Xong → Chấm bài' });
    nextBtn.onclick = async () => {
      if (_masterMarks.length === 0) { alert('Cần đánh dấu ít nhất 1 vị trí đáp án!'); return; }
      const inp = document.getElementById('pgTotalPts2');
      if (inp) _totalPoints = Math.max(1, parseInt(inp.value) || 10);
      _pointPerMark = _totalPoints / _masterMarks.length;
      // Cập nhật đáp án lên server
      if (_currentSession) {
        nextBtn.disabled = true;
        nextBtn.textContent = '⏳ Đang lưu...';
        try {
          const token = localStorage.getItem('teacherToken') || sessionStorage.getItem('teacherToken') || '';
          const resp = await fetch('/api/paper-grader/session/' + _currentSession.id, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'X-Teacher-Token': token },
            body: JSON.stringify({
              masterMarks: _masterMarks, totalPoints: _totalPoints,
              masterImage: _masterImg
            })
          });
          const data = await resp.json();
          if (!data.success) {
            alert('Lỗi lưu đáp án: ' + (data.message || ''));
            nextBtn.disabled = false;
            nextBtn.textContent = '✅ Xong → Chấm bài';
            return;
          }
        } catch (e) {
          alert('Lỗi kết nối: ' + e.message);
          nextBtn.disabled = false;
          nextBtn.textContent = '✅ Xong → Chấm bài';
          return;
        }
      }
      _step = 'student-capture';
      _renderOverlay();
    };

    footer.append(undoBtn, clearBtn, settings, nextBtn);
  }

  function _drawMarksOnLayer(layer, cw, ch) {
    layer.innerHTML = '';
    _masterMarks.forEach((m, i) => {
      const box = _el('div', { class: 'pg-mark', style: {
        left: (m.x * cw) + 'px', top: (m.y * ch) + 'px',
        width: (m.w * cw) + 'px', height: (m.h * ch) + 'px'
      }});
      const idx = _el('span', { class: 'pg-mark-idx', text: String(i + 1) });
      box.appendChild(idx);
      layer.appendChild(box);
    });
  }

  // --- Step: Student Capture ---
  let _studentImg = null;
  let _studentResults = [];

  function _renderStudentCapture(body, footer) {
    const wrap = _el('div', { class: 'pg-video-wrap' });
    const video = _el('video', { playsinline: '', autoplay: '', muted: '' });
    video.muted = true;
    wrap.appendChild(video);

    // QR code panel bên phải
    if (_currentSession) {
      const qrPanel = _el('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '12px', minWidth: '180px' } });
      qrPanel.innerHTML = `
        <div style="font-size:13px;font-weight:800;color:#3b82f6;">📱 Quét bằng điện thoại</div>
        <div id="pgQrCode" class="pg-qr-wrap"></div>
        <div style="font-size:11px;color:#64748b;text-align:center;">Quét QR để mở trang chấm bài trên điện thoại</div>
        <div id="pgLiveResults" style="font-size:12px;color:#22c55e;font-weight:700;margin-top:4px;"></div>
      `;
      const mainWrap = _el('div', { style: { display: 'flex', gap: '16px', alignItems: 'flex-start', justifyContent: 'center', width: '100%', maxWidth: '900px', flex: '1' } });
      mainWrap.append(wrap, qrPanel);
      body.appendChild(mainWrap);
      // Tạo QR code
      setTimeout(() => _generateSessionQR('pgQrCode'), 100);
      // Lắng nghe kết quả realtime
      _listenResults();
    } else {
      body.appendChild(wrap);
    }

    const info = _el('div', { class: 'pg-info', text: '📷 Chụp bài kiểm tra của học sinh để chấm điểm' });
    body.appendChild(info);

    const captureBtn = _el('button', { class: 'pg-btn pg-btn-success', text: '📸 Chụp bài HS' });
    captureBtn.onclick = async () => {
      _studentImg = _captureFrame(video);
      _stopCamera();
      _studentImageFile = await _uploadStudentImage(_studentImg);
      _gradeStudentPaper();
    };

    const fileBtn = _el('button', { class: 'pg-btn pg-btn-secondary', text: '📁 Chọn ảnh từ file' });
    const fileInput = _el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      _autoCropFromFile(file, async (cropped) => {
        _studentImg = cropped;
        _stopCamera();
        _studentImageFile = await _uploadStudentImage(_studentImg);
        _gradeStudentPaper();
      });
    };
    fileBtn.onclick = () => fileInput.click();

    const backBtn = _el('button', { class: 'pg-btn pg-btn-secondary', text: '← Quay lại sửa đáp án' });
    backBtn.onclick = () => {
      _stopCamera();
      _step = 'master-mark';
      _renderOverlay();
    };

    footer.append(captureBtn, fileBtn, fileInput, backBtn);
    _startCamera(video, footer);
  }

  // ============ GRADING LOGIC ============
  function _gradeStudentPaper() {
    // So sánh pixel trong vùng đáp án mẫu vs bài HS
    const masterCanvas = document.createElement('canvas');
    const studentCanvas = document.createElement('canvas');
    const masterImg = new Image();
    const studentImg = new Image();

    let loaded = 0;
    const onBothLoaded = () => {
      loaded++;
      if (loaded < 2) return;

      const w = 800, h = Math.round(800 * masterImg.height / masterImg.width);
      masterCanvas.width = w; masterCanvas.height = h;
      studentCanvas.width = w; studentCanvas.height = h;

      const mCtx = masterCanvas.getContext('2d');
      const sCtx = studentCanvas.getContext('2d');
      mCtx.drawImage(masterImg, 0, 0, w, h);
      sCtx.drawImage(studentImg, 0, 0, w, h);

      _studentResults = [];
      let correctCount = 0;

      _masterMarks.forEach((mark, i) => {
        const rx = Math.round(mark.x * w);
        const ry = Math.round(mark.y * h);
        const rw = Math.max(4, Math.round(mark.w * w));
        const rh = Math.max(4, Math.round(mark.h * h));

        const mData = mCtx.getImageData(rx, ry, rw, rh).data;
        const sData = sCtx.getImageData(rx, ry, rw, rh).data;

        // Đếm pixel "có đánh dấu" (pixel tối / có ink) trong master vs student
        const masterInk = _countInkPixels(mData);
        const studentInk = _countInkPixels(sData);

        // So sánh tương đối: nếu student có đánh dấu tương tự master → đúng
        const masterRatio = masterInk / (rw * rh);
        const studentRatio = studentInk / (rw * rh);

        // Ngưỡng: nếu master có ink > 5% và student cũng có ink >= 40% mức master → đúng
        const isCorrect = masterRatio > 0.03 && studentRatio >= masterRatio * 0.35;

        if (isCorrect) correctCount++;
        _studentResults.push({ mark, index: i, correct: isCorrect, masterRatio, studentRatio });
      });

      const score = Math.round((correctCount / _masterMarks.length) * _totalPoints * 10) / 10;
      _lastScore = score;
      _lastCorrect = correctCount;
      _step = 'result';
      _renderOverlay();
    };

    masterImg.onload = onBothLoaded;
    studentImg.onload = onBothLoaded;
    masterImg.src = _masterImg;
    studentImg.src = _studentImg;
  }

  let _lastScore = 0;
  let _lastCorrect = 0;

  function _countInkPixels(data) {
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // Pixel tối (có ink/bút) nếu luminance thấp hoặc bão hòa cao
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 128) count++;
    }
    return count;
  }

  // --- Step: Result ---
  function _renderResult(body, footer) {
    const wrap = _el('div', { class: 'pg-compare-wrap' });

    // Ảnh mẫu
    const masterWrap = _el('div', { class: 'pg-compare-img' });
    const masterLabel = _el('div', { class: 'pg-compare-label', style: { background: '#3b82f6', color: '#fff' }, text: 'Đáp án mẫu' });
    const masterImgEl = _el('img', { src: _masterImg });
    masterWrap.append(masterLabel, masterImgEl);

    // Ảnh bài HS
    const studentWrap = _el('div', { class: 'pg-compare-img' });
    const studentLabel = _el('div', { class: 'pg-compare-label', style: { background: '#f59e0b', color: '#0f172a' }, text: 'Bài học sinh' });
    const studentImgEl = _el('img', { src: _studentImg });
    studentWrap.append(studentLabel, studentImgEl);

    wrap.append(masterWrap, studentWrap);

    // Vẽ marks trên ảnh HS sau khi img load
    studentImgEl.onload = () => {
      const iw = studentImgEl.clientWidth;
      const ih = studentImgEl.clientHeight;
      _studentResults.forEach(r => {
        const box = _el('div', {
          class: 'pg-mark ' + (r.correct ? 'pg-mark-correct' : 'pg-mark-wrong'),
          style: {
            position: 'absolute',
            left: (r.mark.x * iw) + 'px',
            top: (r.mark.y * ih) + 'px',
            width: (r.mark.w * iw) + 'px',
            height: (r.mark.h * ih) + 'px'
          }
        });
        const idx = _el('span', {
          class: 'pg-mark-idx',
          style: { background: r.correct ? '#22c55e' : '#ef4444' },
          text: r.correct ? '✓' : '✗'
        });
        box.appendChild(idx);
        studentWrap.appendChild(box);
      });
    };

    body.appendChild(wrap);

    // Kết quả
    const card = _el('div', { class: 'pg-result-card', style: { margin: '12px auto' } });
    const passClass = _lastScore >= _totalPoints * 0.5 ? 'pg-result-pass' : 'pg-result-fail';
    card.innerHTML = `
      <div class="pg-result-score ${passClass}">${_lastScore} / ${_totalPoints}</div>
      <div class="pg-result-detail">Đúng ${_lastCorrect} / ${_masterMarks.length} câu</div>
      <div class="pg-result-detail">(${Math.round(_lastCorrect / _masterMarks.length * 100)}%)</div>
    `;
    // Nhập tên học sinh + lưu kết quả
    if (_currentSession) {
      const saveWrap = _el('div', { style: { margin: '12px 0', display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'center' } });
      saveWrap.innerHTML = `
        <input type="text" id="pgStudentName" placeholder="Tên học sinh" style="padding:6px 10px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:rgba(255,255,255,0.9);color:#0f172a;font-size:13px;width:160px;">
      `;
      const saveBtn = _el('button', { class: 'pg-btn pg-btn-success', text: '💾 Lưu điểm', style: { fontSize: '12px', padding: '6px 14px' } });
      saveBtn.onclick = async () => {
        const nameInp = document.getElementById('pgStudentName');
        const name = nameInp ? nameInp.value.trim() : '';
        if (!name) { alert('Vui lòng nhập tên học sinh'); return; }
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳...';
        try {
          const resp = await fetch('/api/paper-grader/session/' + _currentSession.id + '/result', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: _currentSession.scanToken,
              studentName: name, score: _lastScore,
              correctCount: _lastCorrect, totalMarks: _masterMarks.length,
              details: _studentResults.map(r => ({ index: r.index, correct: r.correct })),
              imageFile: _studentImageFile || null
            })
          });
          const data = await resp.json();
          if (data.success) {
            saveBtn.textContent = '✅ Đã lưu';
            saveBtn.style.background = '#16a34a';
          } else {
            alert('Lỗi: ' + (data.message || ''));
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Lưu điểm';
          }
        } catch (e) {
          alert('Lỗi kết nối: ' + e.message);
          saveBtn.disabled = false;
          saveBtn.textContent = '💾 Lưu điểm';
        }
      };
      saveWrap.appendChild(saveBtn);
      card.appendChild(saveWrap);
    }
    body.appendChild(card);

    // Nút
    const nextBtn = _el('button', { class: 'pg-btn pg-btn-primary', text: '📸 Chấm bài tiếp theo' });
    nextBtn.onclick = () => {
      _studentImg = null;
      _studentResults = [];
      _studentImageFile = null;
      _step = 'student-capture';
      _renderOverlay();
    };

    const editBtn = _el('button', { class: 'pg-btn pg-btn-warning', text: '✏️ Sửa đáp án mẫu' });
    editBtn.onclick = () => {
      _step = 'master-mark';
      _renderOverlay();
    };

    const resetBtn = _el('button', { class: 'pg-btn pg-btn-secondary', text: '🔄 Làm mới hoàn toàn' });
    resetBtn.onclick = () => {
      _masterImg = null;
      _masterMarks = [];
      _studentImg = null;
      _studentResults = [];
      _currentSession = null;
      _step = 'idle';
      _renderOverlay();
    };

    footer.append(nextBtn, editBtn, resetBtn);
  }

  // ============ QR CODE GENERATION ============
  async function _generateSessionQR(containerId) {
    if (!_currentSession) return;
    const container = document.getElementById(containerId);
    if (!container) return;
    try {
      let origin = window.location.origin;
      const port = window.location.port ? ':' + window.location.port : '';
      try {
        const ipRes = await fetch('/api/server-info');
        const ipData = await ipRes.json();
        if (ipData.success && ipData.lanIp && ipData.lanIp !== 'localhost') {
          if (ipData.httpsPort) {
            const hp = ipData.httpsPort == 443 ? '' : ':' + ipData.httpsPort;
            origin = 'https://' + ipData.lanIp + hp;
          } else {
            origin = 'http://' + ipData.lanIp + port;
          }
        }
      } catch (_) {}
      const url = origin + '/pages/paper-grader-mobile.html?s=' + _currentSession.id + '&t=' + _currentSession.scanToken;
      if (typeof qrcode === 'function') {
        const qr = qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        container.innerHTML = qr.createImgTag(3, 3);
        const img = container.querySelector('img');
        if (img) { img.style.width = '140px'; img.style.height = '140px'; img.style.imageRendering = 'pixelated'; img.style.borderRadius = '8px'; img.style.background = '#fff'; img.style.padding = '6px'; }
      } else {
        container.innerHTML = `<div style="font-size:11px;color:#f59e0b;word-break:break-all;max-width:200px;">📎 <a href="${url}" target="_blank" style="color:#3b82f6;">${url}</a></div>`;
      }
    } catch (e) { container.innerHTML = '<div style="color:#ef4444;font-size:11px;">Lỗi tạo QR</div>'; }
  }

  // ============ REALTIME RESULTS LISTENER ============
  let _socketListenerBound = false;
  function _listenResults() {
    if (_socketListenerBound || typeof io === 'undefined') return;
    _socketListenerBound = true;
    const socket = io();
    socket.on('paperGradeResult', (data) => {
      if (!_currentSession || data.sessionId !== _currentSession.id) return;
      const el = document.getElementById('pgLiveResults');
      if (el) {
        const r = data.result;
        el.innerHTML += `<div>✅ ${_escHtml(r.studentName)}: ${r.score}/${_totalPoints}</div>`;
      }
    });
  }

  // ============ MANAGEMENT VIEW ============
  let _manageTab = 'sessions'; // sessions | detail
  let _manageSessionId = null;

  async function _renderManage(body, footer) {
    const wrap = _el('div', { class: 'pg-manage-wrap' });

    if (_manageTab === 'detail' && _manageSessionId) {
      await _renderManageDetail(wrap);
    } else {
      await _renderManageSessions(wrap);
    }

    body.appendChild(wrap);

    const backBtn = _el('button', { class: 'pg-btn pg-btn-secondary', text: '← Quay lại' });
    backBtn.onclick = () => {
      if (_manageTab === 'detail') { _manageTab = 'sessions'; _renderOverlay(); }
      else { _step = 'idle'; _renderOverlay(); }
    };
    footer.appendChild(backBtn);
  }

  async function _renderManageSessions(wrap) {
    wrap.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:20px;">⏳ Đang tải...</div>';
    try {
      const token = localStorage.getItem('teacherToken') || sessionStorage.getItem('teacherToken') || '';
      const resp = await fetch('/api/paper-grader/sessions', { headers: { 'X-Teacher-Token': token } });
      const data = await resp.json();
      if (!data.success || !data.sessions.length) {
        wrap.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:40px;"><div style="font-size:48px;margin-bottom:12px;">📋</div><p>Chưa có bài kiểm tra nào</p></div>';
        return;
      }
      wrap.innerHTML = '<h3 style="margin:0 0 12px;font-size:16px;font-weight:800;">📊 Quản lý bài kiểm tra đã chấm</h3>';
      const table = _el('table', { class: 'pg-manage-table' });
      table.innerHTML = `<thead><tr><th>Tên bài</th><th>Lớp</th><th>Câu hỏi</th><th>Đã chấm</th><th>Ngày tạo</th><th></th></tr></thead>`;
      const tbody = _el('tbody');
      data.sessions.forEach(s => {
        const tr = _el('tr');
        const date = s.createdAt ? new Date(s.createdAt).toLocaleDateString('vi-VN') : '';
        tr.innerHTML = `
          <td style="font-weight:700;color:#e5e7eb;">${_escHtml(s.testName)}</td>
          <td><span class="pg-badge" style="background:rgba(59,130,246,0.2);color:#3b82f6;">${_escHtml(s.className || '—')}</span></td>
          <td>${s.marksCount}</td>
          <td><span class="pg-badge" style="background:rgba(34,197,94,0.2);color:#22c55e;">${s.resultsCount} bài</span></td>
          <td style="color:#94a3b8;font-size:12px;">${date}</td>
          <td>
            <button class="pg-btn pg-btn-primary" style="font-size:11px;padding:4px 10px;" data-view="${s.id}">Xem</button>
            <button class="pg-btn pg-btn-danger" style="font-size:11px;padding:4px 10px;" data-del="${s.id}">Xóa</button>
          </td>
        `;
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      // Event delegation
      wrap.addEventListener('click', async (e) => {
        const viewId = e.target.dataset.view;
        const delId = e.target.dataset.del;
        if (viewId) { _manageSessionId = viewId; _manageTab = 'detail'; _renderOverlay(); }
        if (delId) {
          if (!confirm('Xóa bài kiểm tra này?')) return;
          const r = await fetch('/api/paper-grader/session/' + delId, { method: 'DELETE', headers: { 'X-Teacher-Token': token } });
          const d = await r.json();
          if (d.success) _renderOverlay();
          else alert('Lỗi: ' + (d.message || ''));
        }
      });
    } catch (e) {
      wrap.innerHTML = '<div style="color:#ef4444;padding:20px;">Lỗi tải dữ liệu: ' + e.message + '</div>';
    }
  }

  async function _renderManageDetail(wrap) {
    wrap.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:20px;">⏳ Đang tải...</div>';
    try {
      const token = localStorage.getItem('teacherToken') || sessionStorage.getItem('teacherToken') || '';
      const resp = await fetch('/api/paper-grader/session/' + _manageSessionId + '/results', { headers: { 'X-Teacher-Token': token } });
      const data = await resp.json();
      if (!data.success) { wrap.innerHTML = '<div style="color:#ef4444;">Lỗi: ' + (data.message || '') + '</div>'; return; }
      const s = data.session;
      const results = data.results || [];
      wrap.innerHTML = '';

      // Header thông tin phiên
      const header = _el('div', { style: { marginBottom: '16px' } });
      header.innerHTML = `
        <h3 style="margin:0 0 4px;font-size:18px;font-weight:800;">${_escHtml(s.testName)}</h3>
        <div style="display:flex;gap:12px;font-size:13px;color:#94a3b8;">
          <span>📚 Lớp: <strong style="color:#3b82f6;">${_escHtml(s.className || '—')}</strong></span>
          <span>📝 Thang điểm: <strong>${s.totalPoints}</strong></span>
          <span>❓ Số câu: <strong>${(s.masterMarks || []).length}</strong></span>
          <span>📅 ${s.createdAt ? new Date(s.createdAt).toLocaleDateString('vi-VN') : ''}</span>
        </div>
      `;
      wrap.appendChild(header);

      if (!results.length) {
        wrap.innerHTML += '<div style="text-align:center;color:#94a3b8;padding:20px;">Chưa có kết quả chấm bài nào</div>';
        return;
      }

      // Thống kê
      const scores = results.map(r => r.score);
      const avg = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
      const max = Math.max(...scores);
      const min = Math.min(...scores);
      const passCount = scores.filter(sc => sc >= s.totalPoints * 0.5).length;

      const stats = _el('div', { style: { display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' } });
      stats.innerHTML = `
        <div style="flex:1;min-width:100px;background:rgba(59,130,246,0.1);border-radius:10px;padding:12px;text-align:center;">
          <div style="font-size:24px;font-weight:900;color:#3b82f6;">${avg}</div>
          <div style="font-size:11px;color:#94a3b8;">Trung bình</div>
        </div>
        <div style="flex:1;min-width:100px;background:rgba(34,197,94,0.1);border-radius:10px;padding:12px;text-align:center;">
          <div style="font-size:24px;font-weight:900;color:#22c55e;">${max}</div>
          <div style="font-size:11px;color:#94a3b8;">Cao nhất</div>
        </div>
        <div style="flex:1;min-width:100px;background:rgba(239,68,68,0.1);border-radius:10px;padding:12px;text-align:center;">
          <div style="font-size:24px;font-weight:900;color:#ef4444;">${min}</div>
          <div style="font-size:11px;color:#94a3b8;">Thấp nhất</div>
        </div>
        <div style="flex:1;min-width:100px;background:rgba(245,158,11,0.1);border-radius:10px;padding:12px;text-align:center;">
          <div style="font-size:24px;font-weight:900;color:#f59e0b;">${passCount}/${results.length}</div>
          <div style="font-size:11px;color:#94a3b8;">Đạt (≥50%)</div>
        </div>
      `;
      wrap.appendChild(stats);

      // Bảng kết quả
      const table = _el('table', { class: 'pg-manage-table' });
      table.innerHTML = '<thead><tr><th>STT</th><th>Họ tên</th><th>Điểm</th><th>Đúng</th><th>Thời gian</th><th></th></tr></thead>';
      const tbody = _el('tbody');
      results.forEach((r, i) => {
        const tr = _el('tr');
        const scoreColor = r.score >= s.totalPoints * 0.5 ? '#22c55e' : '#ef4444';
        const time = r.timestamp ? new Date(r.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
        tr.innerHTML = `
          <td>${i + 1}</td>
          <td style="font-weight:700;">${_escHtml(r.studentName)}</td>
          <td style="font-weight:900;color:${scoreColor};">${r.score} / ${s.totalPoints}</td>
          <td>${r.correctCount} / ${r.totalMarks}</td>
          <td style="color:#94a3b8;font-size:12px;">${time}</td>
          <td><button class="pg-btn pg-btn-danger" style="font-size:10px;padding:2px 8px;" data-delidx="${i}">✕</button></td>
        `;
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      // Xóa kết quả
      wrap.addEventListener('click', async (e) => {
        const idx = e.target.dataset.delidx;
        if (idx !== undefined) {
          if (!confirm('Xóa kết quả này?')) return;
          const r = await fetch('/api/paper-grader/session/' + _manageSessionId + '/result/' + idx, { method: 'DELETE', headers: { 'X-Teacher-Token': token } });
          const d = await r.json();
          if (d.success) _renderOverlay();
        }
      });
    } catch (e) {
      wrap.innerHTML = '<div style="color:#ef4444;">Lỗi: ' + e.message + '</div>';
    }
  }

  // ============ PUBLIC API ============
  function open() {
    _step = 'idle';
    _renderOverlay();
  }

  function close() {
    _stopCamera();
    if (_overlay) {
      _overlay.remove();
      _overlay = null;
    }
  }

  window.PaperGrader = { open, close };
})();
