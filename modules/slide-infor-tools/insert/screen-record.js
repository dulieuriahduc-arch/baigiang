(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON_REC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/></svg>';
  const ICON_STOP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>';

  // Inject CSS for dialogs and recording state
  (function injectStyles() {
    if (document.getElementById('sli-screen-rec-styles')) return;
    const style = document.createElement('style');
    style.id = 'sli-screen-rec-styles';
    style.textContent = `
      .sli-screen-rec-dialog {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.5);
        backdrop-filter: blur(2px);
      }
      .sli-screen-rec-dialog-box {
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.3);
        max-width: 420px;
        width: 90%;
        padding: 20px 24px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      .sli-screen-rec-dialog h3 {
        margin: 0 0 16px;
        font-size: 18px;
        font-weight: 600;
        color: #333;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .sli-screen-rec-dialog h3 svg {
        width: 24px;
        height: 24px;
        color: #e53935;
      }
      .sli-screen-rec-dialog-options {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 20px;
      }
      .sli-screen-rec-dialog-options label {
        display: flex;
        align-items: center;
        gap: 10px;
        cursor: pointer;
        font-size: 14px;
        color: #444;
        padding: 10px 12px;
        background: #f5f5f5;
        border-radius: 8px;
        transition: background 0.15s;
      }
      .sli-screen-rec-dialog-options label:hover {
        background: #ebebeb;
      }
      .sli-screen-rec-dialog-options input[type="checkbox"] {
        width: 18px;
        height: 18px;
        accent-color: #1976d2;
      }
      .sli-screen-rec-dialog-hint {
        font-size: 12px;
        color: #888;
        margin-top: 4px;
        padding-left: 28px;
      }
      .sli-screen-rec-dialog-btns {
        display: flex;
        gap: 10px;
        justify-content: flex-end;
      }
      .sli-screen-rec-dialog-btns button {
        padding: 10px 20px;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: transform 0.1s, box-shadow 0.1s;
      }
      .sli-screen-rec-dialog-btns button:active {
        transform: scale(0.97);
      }
      .sli-screen-rec-dialog-btns .cancel-btn {
        background: #e0e0e0;
        color: #333;
      }
      .sli-screen-rec-dialog-btns .start-btn {
        background: linear-gradient(135deg, #e53935, #d32f2f);
        color: #fff;
        box-shadow: 0 2px 8px rgba(229,57,53,0.3);
      }
      .sli-screen-rec-dialog-btns .start-btn:hover {
        box-shadow: 0 4px 12px rgba(229,57,53,0.4);
      }

      /* Preview dialog */
      .sli-screen-rec-preview {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.7);
        backdrop-filter: blur(4px);
      }
      .sli-screen-rec-preview-box {
        background: #1a1a1a;
        border-radius: 12px;
        max-width: 800px;
        width: 95%;
        max-height: 90vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .sli-screen-rec-preview-header {
        padding: 16px 20px;
        background: #252525;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .sli-screen-rec-preview-header h4 {
        margin: 0;
        font-size: 16px;
        font-weight: 500;
        color: #fff;
      }
      .sli-screen-rec-preview-header span {
        font-size: 13px;
        color: #888;
      }
      .sli-screen-rec-preview video {
        width: 100%;
        max-height: 60vh;
        background: #000;
      }
      .sli-screen-rec-preview-btns {
        display: flex;
        gap: 12px;
        padding: 16px 20px;
        background: #252525;
        justify-content: center;
      }
      .sli-screen-rec-preview-btns button {
        padding: 12px 28px;
        border: none;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 8px;
        transition: transform 0.1s;
      }
      .sli-screen-rec-preview-btns button:active {
        transform: scale(0.97);
      }
      .sli-screen-rec-preview-btns .discard-btn {
        background: #424242;
        color: #fff;
      }
      .sli-screen-rec-preview-btns .download-btn {
        background: #1976d2;
        color: #fff;
      }
      .sli-screen-rec-preview-btns .insert-btn {
        background: linear-gradient(135deg, #43a047, #388e3c);
        color: #fff;
      }

      /* Recording indicator on button */
      .sli-btn.is-recording {
        animation: sli-rec-pulse 1s ease-in-out infinite;
      }
      @keyframes sli-rec-pulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(229,57,53,0.6); }
        50% { box-shadow: 0 0 0 8px rgba(229,57,53,0); }
      }
    `;
    document.head.appendChild(style);
  })();

  const state = {
    busy: false,
    recording: false,
    recorder: null,
    stream: null,
    captureStream: null,
    micStream: null,
    audioCtx: null,
    chunks: [],
    btn: null,
    timerEl: null,
    startedAt: 0,
    tickId: 0,
    lastCtx: null,
    pendingBlob: null
  };

  function stopAndClearAudioMix() {
    try { stopTracks(state.stream); } catch {}
    try { stopTracks(state.captureStream); } catch {}
    try { stopTracks(state.micStream); } catch {}
    try {
      const c = state.audioCtx;
      if (c && typeof c.close === 'function') c.close();
    } catch {}
    state.stream = null;
    state.captureStream = null;
    state.micStream = null;
    state.audioCtx = null;
  }

  function mixAudioTracks(streams) {
    // Returns { track, ctx } or null.
    try {
      const list = Array.isArray(streams) ? streams.filter(Boolean) : [];
      const withAudio = list.filter((s) => (s.getAudioTracks && s.getAudioTracks().length > 0));
      if (!withAudio.length) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();

      withAudio.forEach((s) => {
        try {
          const src = ctx.createMediaStreamSource(s);
          src.connect(dest);
        } catch {
          // ignore one bad source
        }
      });

      const track = dest.stream.getAudioTracks()[0] || null;
      if (!track) {
        try { ctx.close(); } catch {}
        return null;
      }
      return { track, ctx };
    } catch {
      return null;
    }
  }

  function chooseMimeType() {
    try {
      if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
      const prefer = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      for (const t of prefer) {
        if (MediaRecorder.isTypeSupported(t)) return t;
      }
    } catch {}
    return '';
  }

  function isSecureForCapture() {
    try {
      // Cho phép quay màn hình trên HTTPS hoặc localhost
      // getDisplayMedia yêu cầu secure context
      const isLocalhost = /^(localhost|127\.0\.0\.1)$/i.test(String(location.hostname || ''));
      return !!(window.isSecureContext || isLocalhost);
    } catch {
      return false;
    }
  }

  function stopTracks(stream) {
    try {
      if (!stream) return;
      const tracks = stream.getTracks ? stream.getTracks() : [];
      tracks.forEach((t) => {
        try { t.stop(); } catch {}
      });
    } catch {}
  }

  function pad2(n) {
    const x = Math.max(0, Number(n) || 0);
    return x < 10 ? '0' + x : String(x);
  }

  function formatDuration(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${pad2(r)}`;
  }

  function setTimerVisible(on) {
    const el = state.timerEl;
    if (!el) return;
    el.style.display = on ? 'block' : 'none';
  }

  function stopTicker() {
    try {
      if (state.tickId) clearInterval(state.tickId);
    } catch {}
    state.tickId = 0;
  }

  function startTicker() {
    stopTicker();
    state.startedAt = Date.now();
    setTimerVisible(true);
    const tick = () => {
      try {
        if (!state.timerEl) return;
        const ms = Date.now() - (Number(state.startedAt) || Date.now());
        state.timerEl.textContent = formatDuration(ms);
      } catch {}
    };
    tick();
    state.tickId = setInterval(tick, 1000);
  }

  async function getVideoAspectFromBlob(blob) {
    // Returns { w, h } or null
    try {
      const b = blob instanceof Blob ? blob : null;
      if (!b || !b.size) return null;

      const url = URL.createObjectURL(b);
      try {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.muted = true;
        v.src = url;

        const p = new Promise((resolve) => {
          const done = () => {
            const w = Number(v.videoWidth) || 0;
            const h = Number(v.videoHeight) || 0;
            resolve((w > 0 && h > 0) ? { w, h } : null);
          };
          v.addEventListener('loadedmetadata', done, { once: true });
          v.addEventListener('error', () => resolve(null), { once: true });
          setTimeout(() => resolve(null), 1200);
        });

        const res = await p;
        try { v.removeAttribute('src'); } catch {}
        try { v.load(); } catch {}
        return res;
      } finally {
        try { URL.revokeObjectURL(url); } catch {}
      }
    } catch {
      return null;
    }
  }

  async function showAudioOptionsDialog() {
    // Returns { systemAudio: boolean, micAudio: boolean } or null if cancelled
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'sli-screen-rec-dialog';
      
      overlay.innerHTML = `
        <div class="sli-screen-rec-dialog-box">
          <h3>
            ${ICON_REC}
            Quay màn hình
          </h3>
          <div class="sli-screen-rec-dialog-options">
            <label>
              <input type="checkbox" id="sli-rec-sys-audio" checked>
              <span>Thu âm thanh hệ thống</span>
            </label>
            <div class="sli-screen-rec-dialog-hint">
              Chỉ hoạt động khi chia sẻ TAB và bật "Chia sẻ âm thanh" (Chrome/Edge)
            </div>
            <label>
              <input type="checkbox" id="sli-rec-mic-audio">
              <span>Thu âm micro (giọng nói)</span>
            </label>
          </div>
          <div class="sli-screen-rec-dialog-btns">
            <button class="cancel-btn">Hủy</button>
            <button class="start-btn">🔴 Bắt đầu quay</button>
          </div>
        </div>
      `;

      const cleanup = () => {
        try { overlay.remove(); } catch {}
      };

      overlay.querySelector('.cancel-btn').addEventListener('click', () => {
        cleanup();
        resolve(null);
      });

      overlay.querySelector('.start-btn').addEventListener('click', () => {
        const sysAudio = overlay.querySelector('#sli-rec-sys-audio')?.checked ?? false;
        const micAudio = overlay.querySelector('#sli-rec-mic-audio')?.checked ?? false;
        cleanup();
        resolve({ systemAudio: sysAudio, micAudio: micAudio });
      });

      // Close on overlay click
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          cleanup();
          resolve(null);
        }
      });

      document.body.appendChild(overlay);
    });
  }

  // ============ VIDEO EDITOR ============
  const editorState = {
    blob: null,
    blobUrl: '',
    duration: 0,
    videoWidth: 0,
    videoHeight: 0,
    overlays: [], // { id, type: 'text'|'image'|'audio', ...props }
    selectedOverlayId: null,
    audioTracks: [], // { id, file, name, volume, startTime, endTime }
    playing: false,
    currentTime: 0,
    // Timeline
    zoom: 100, // pixels per second
    trimStart: 0,
    trimEnd: 0, // will be set to duration
    splitMode: false,
    selectedClipId: null,
    // Video segments for cutting
    videoSegments: [], // { id, startTime, endTime, sourceStart, sourceEnd }
    // Audio elements for playback
    audioElements: new Map()
  };

  function generateId() {
    return 'o' + Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
  }

  function injectEditorStyles() {
    if (document.getElementById('sli-video-editor-styles')) return;
    const style = document.createElement('style');
    style.id = 'sli-video-editor-styles';
    style.textContent = `
      .sli-video-editor {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        flex-direction: column;
        background: #1a1a1a;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      .sli-ve-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 20px;
        background: #252525;
        border-bottom: 1px solid #333;
      }
      .sli-ve-header h3 {
        margin: 0;
        font-size: 16px;
        color: #fff;
        font-weight: 500;
      }
      .sli-ve-header-btns {
        display: flex;
        gap: 10px;
      }
      .sli-ve-header-btns button {
        padding: 8px 16px;
        border: none;
        border-radius: 6px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
      }
      .sli-ve-btn-cancel { background: #424242; color: #fff; }
      .sli-ve-btn-download { background: #1976d2; color: #fff; }
      .sli-ve-btn-save { background: linear-gradient(135deg, #43a047, #388e3c); color: #fff; }
      
      .sli-ve-main {
        display: flex;
        flex: 1;
        overflow: hidden;
      }
      
      /* Left toolbar */
      .sli-ve-toolbar {
        width: 60px;
        background: #252525;
        border-right: 1px solid #333;
        display: flex;
        flex-direction: column;
        padding: 10px 0;
        gap: 4px;
      }
      .sli-ve-tool-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 10px 4px;
        border: none;
        background: transparent;
        color: #999;
        cursor: pointer;
        font-size: 10px;
        transition: all 0.15s;
      }
      .sli-ve-tool-btn:hover { background: #333; color: #fff; }
      .sli-ve-tool-btn.active { background: #1976d2; color: #fff; }
      .sli-ve-tool-btn svg { width: 22px; height: 22px; }
      
      /* Canvas area */
      .sli-ve-canvas-wrap {
        flex: 1;
        display: flex;
        flex-direction: column;
        background: #111;
        overflow: hidden;
      }
      .sli-ve-canvas-container {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        position: relative;
        overflow: hidden;
      }
      .sli-ve-canvas {
        position: relative;
        background: #000;
        box-shadow: 0 4px 20px rgba(0,0,0,0.5);
      }
      .sli-ve-canvas video {
        display: block;
        width: 100%;
        height: 100%;
      }
      
      /* Overlays on canvas */
      .sli-ve-overlay {
        position: absolute;
        cursor: move;
        user-select: none;
        border: 2px solid transparent;
        transition: border-color 0.15s;
        z-index: 100;
        pointer-events: auto;
      }
      .sli-ve-overlay:hover { border-color: rgba(255,255,255,0.5); }
      .sli-ve-overlay.selected { border-color: #1976d2; }
      .sli-ve-overlay-text {
        padding: 8px 12px;
        font-size: 24px;
        font-weight: bold;
        color: #fff;
        text-shadow: 2px 2px 4px rgba(0,0,0,0.8);
        white-space: nowrap;
        min-width: 50px;
        min-height: 30px;
      }
      .sli-ve-overlay-image img {
        max-width: 200px;
        max-height: 200px;
        pointer-events: none;
      }
      .sli-ve-overlay-delete {
        position: absolute;
        top: -12px;
        right: -12px;
        width: 24px;
        height: 24px;
        background: #e53935;
        color: #fff;
        border: none;
        border-radius: 50%;
        cursor: pointer;
        font-size: 14px;
        display: none;
      }
      .sli-ve-overlay.selected .sli-ve-overlay-delete { display: flex; align-items: center; justify-content: center; }
      
      /* Playback controls */
      .sli-ve-playback {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 20px;
        background: #1a1a1a;
        border-top: 1px solid #333;
      }
      .sli-ve-play-btn {
        width: 40px;
        height: 40px;
        border: none;
        border-radius: 50%;
        background: #1976d2;
        color: #fff;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .sli-ve-play-btn svg { width: 20px; height: 20px; }
      .sli-ve-time {
        font-size: 13px;
        color: #999;
        min-width: 100px;
      }
      .sli-ve-seek {
        flex: 1;
        height: 6px;
        -webkit-appearance: none;
        background: #333;
        border-radius: 3px;
        cursor: pointer;
      }
      .sli-ve-seek::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 14px;
        height: 14px;
        background: #1976d2;
        border-radius: 50%;
        cursor: pointer;
      }
      
      /* Right panel - properties */
      .sli-ve-panel {
        width: 280px;
        background: #252525;
        border-left: 1px solid #333;
        overflow-y: auto;
        padding: 16px;
      }
      .sli-ve-panel h4 {
        margin: 0 0 12px;
        font-size: 14px;
        color: #fff;
        font-weight: 500;
      }
      .sli-ve-panel-section {
        margin-bottom: 20px;
        padding-bottom: 16px;
        border-bottom: 1px solid #333;
      }
      .sli-ve-panel-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 10px;
      }
      .sli-ve-panel-row label {
        font-size: 12px;
        color: #999;
        min-width: 60px;
      }
      .sli-ve-panel-row input[type="text"],
      .sli-ve-panel-row input[type="number"],
      .sli-ve-panel-row select {
        flex: 1;
        padding: 6px 8px;
        border: 1px solid #444;
        border-radius: 4px;
        background: #1a1a1a;
        color: #fff;
        font-size: 12px;
      }
      .sli-ve-panel-row input[type="color"] {
        width: 32px;
        height: 28px;
        padding: 0;
        border: 1px solid #444;
        border-radius: 4px;
        background: #1a1a1a;
        cursor: pointer;
      }
      .sli-ve-panel-row input[type="range"] {
        flex: 1;
      }
      .sli-ve-add-btn {
        width: 100%;
        padding: 10px;
        border: 2px dashed #444;
        border-radius: 8px;
        background: transparent;
        color: #999;
        cursor: pointer;
        font-size: 13px;
        transition: all 0.15s;
      }
      .sli-ve-add-btn:hover { border-color: #1976d2; color: #1976d2; }
      
      /* Audio tracks list */
      .sli-ve-audio-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px;
        background: #1a1a1a;
        border-radius: 6px;
        margin-bottom: 8px;
      }
      .sli-ve-audio-item span {
        flex: 1;
        font-size: 12px;
        color: #ccc;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sli-ve-audio-item button {
        padding: 4px 8px;
        border: none;
        border-radius: 4px;
        background: #e53935;
        color: #fff;
        cursor: pointer;
        font-size: 11px;
      }
      
      /* Text animation select */
      .sli-ve-anim-select {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        margin-top: 8px;
      }
      .sli-ve-anim-option {
        padding: 6px 4px;
        border: 1px solid #444;
        border-radius: 4px;
        background: #1a1a1a;
        color: #999;
        cursor: pointer;
        font-size: 10px;
        text-align: center;
        transition: all 0.15s;
      }
      .sli-ve-anim-option:hover { border-color: #666; color: #fff; }
      .sli-ve-anim-option.active { border-color: #1976d2; background: #1976d2; color: #fff; }
      
      /* ============ TIMELINE STYLES ============ */
      .sli-ve-timeline-wrap {
        height: 200px;
        background: #1e1e1e;
        border-top: 1px solid #333;
        display: flex;
        flex-direction: column;
      }
      .sli-ve-timeline-toolbar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        background: #252525;
        border-bottom: 1px solid #333;
      }
      .sli-ve-timeline-toolbar button {
        padding: 6px 12px;
        border: none;
        border-radius: 4px;
        background: #333;
        color: #ccc;
        cursor: pointer;
        font-size: 12px;
        display: flex;
        align-items: center;
        gap: 4px;
        transition: all 0.15s;
      }
      .sli-ve-timeline-toolbar button:hover { background: #444; color: #fff; }
      .sli-ve-timeline-toolbar button.active { background: #1976d2; color: #fff; }
      .sli-ve-timeline-toolbar button svg { width: 14px; height: 14px; }
      .sli-ve-zoom-control {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
        font-size: 11px;
        color: #888;
      }
      .sli-ve-zoom-control input {
        width: 80px;
      }
      
      .sli-ve-timeline-container {
        flex: 1;
        display: flex;
        overflow: hidden;
      }
      .sli-ve-track-labels {
        width: 100px;
        background: #252525;
        border-right: 1px solid #333;
        flex-shrink: 0;
        padding-top: 24px; /* Align with ruler height */
      }
      .sli-ve-track-label {
        height: 36px;
        display: flex;
        align-items: center;
        padding: 0 10px;
        border-bottom: 1px solid #333;
        font-size: 11px;
        color: #999;
        gap: 6px;
        cursor: pointer;
        transition: background 0.15s;
      }
      .sli-ve-track-label:hover { background: #333; }
      .sli-ve-track-label svg { width: 14px; height: 14px; opacity: 0.7; }
      .sli-ve-track-label.video { color: #4fc3f7; }
      .sli-ve-track-label.text { color: #81c784; }
      .sli-ve-track-label.image { color: #ffb74d; }
      .sli-ve-track-label.audio { color: #ba68c8; }
      
      .sli-ve-timeline-scroll {
        flex: 1;
        overflow-x: auto;
        overflow-y: hidden;
        position: relative;
      }
      .sli-ve-timeline-inner {
        position: relative;
        min-width: 100%;
        height: 100%;
      }
      
      /* Time ruler */
      .sli-ve-ruler {
        height: 24px;
        background: #2a2a2a;
        border-bottom: 1px solid #444;
        position: relative;
      }
      .sli-ve-ruler-tick {
        position: absolute;
        top: 0;
        height: 100%;
        border-left: 1px solid #444;
        font-size: 9px;
        color: #888;
        padding-left: 4px;
        padding-top: 2px;
      }
      .sli-ve-ruler-tick.major { border-color: #666; }
      
      /* Playhead */
      .sli-ve-playhead {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 2px;
        background: #e53935;
        z-index: 100;
        pointer-events: none;
      }
      .sli-ve-playhead::before {
        content: '';
        position: absolute;
        top: 0;
        left: -6px;
        width: 14px;
        height: 14px;
        background: #e53935;
        clip-path: polygon(50% 100%, 0 0, 100% 0);
      }
      
      /* Tracks */
      .sli-ve-tracks {
        position: relative;
      }
      .sli-ve-track {
        height: 36px;
        border-bottom: 1px solid #333;
        position: relative;
      }
      .sli-ve-track.video { background: rgba(79, 195, 247, 0.1); }
      .sli-ve-track.text { background: rgba(129, 199, 132, 0.1); }
      .sli-ve-track.image { background: rgba(255, 183, 77, 0.1); }
      .sli-ve-track.audio { background: rgba(186, 104, 200, 0.1); }
      
      /* Clips on timeline */
      .sli-ve-clip {
        position: absolute;
        top: 4px;
        height: 28px;
        border-radius: 4px;
        cursor: pointer;
        display: flex;
        align-items: center;
        padding: 0 8px;
        font-size: 11px;
        color: #fff;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        user-select: none;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
        transition: box-shadow 0.15s;
      }
      .sli-ve-clip:hover { box-shadow: 0 2px 6px rgba(0,0,0,0.5); }
      .sli-ve-clip.selected { box-shadow: 0 0 0 2px #fff, 0 2px 8px rgba(0,0,0,0.5); }
      .sli-ve-clip.video-clip { background: linear-gradient(135deg, #0288d1, #01579b); }
      .sli-ve-clip.text-clip { background: linear-gradient(135deg, #43a047, #2e7d32); }
      .sli-ve-clip.image-clip { background: linear-gradient(135deg, #fb8c00, #ef6c00); }
      .sli-ve-clip.audio-clip { background: linear-gradient(135deg, #8e24aa, #6a1b9a); }
      
      /* Clip resize handles */
      .sli-ve-clip-handle {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 8px;
        cursor: ew-resize;
        background: rgba(255,255,255,0.2);
        opacity: 0;
        transition: opacity 0.15s;
      }
      .sli-ve-clip:hover .sli-ve-clip-handle { opacity: 1; }
      .sli-ve-clip-handle.left { left: 0; border-radius: 4px 0 0 4px; }
      .sli-ve-clip-handle.right { right: 0; border-radius: 0 4px 4px 0; }
      
      /* Trim markers for video */
      .sli-ve-trim-marker {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 4px;
        background: #ffeb3b;
        cursor: ew-resize;
        z-index: 50;
      }
      .sli-ve-trim-marker::before {
        content: '';
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        width: 12px;
        height: 20px;
        background: #ffeb3b;
        border-radius: 2px;
      }
      .sli-ve-trim-marker.start { left: 0; }
      .sli-ve-trim-marker.start::before { left: 0; }
      .sli-ve-trim-marker.end { right: 0; }
      .sli-ve-trim-marker.end::before { right: 0; }
      
      .sli-ve-trim-region {
        position: absolute;
        top: 0;
        bottom: 0;
        background: rgba(255, 235, 59, 0.1);
        border-left: 2px solid #ffeb3b;
        border-right: 2px solid #ffeb3b;
        pointer-events: none;
      }
      
      /* Split button */
      .sli-ve-split-line {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 2px;
        background: #ff5722;
        z-index: 90;
        cursor: pointer;
        display: none;
      }
      .sli-ve-timeline-scroll:hover .sli-ve-split-line.active { display: block; }
    `;
    document.head.appendChild(style);
  }

  const ICON_TEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3M9 20h6M12 4v16"/></svg>';
  const ICON_IMAGE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
  const ICON_AUDIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
  const ICON_SCISSORS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>';
  const ICON_TRIM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h4v16H4zM16 4h4v16h-4zM8 12h8"/></svg>';
  const ICON_DELETE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>';
  const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>';
  const ICON_VIDEO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/></svg>';

  async function showVideoEditorFromUrl(url) {
    // Show loading overlay
    const loadingOverlay = document.createElement('div');
    loadingOverlay.style.cssText = 'position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);backdrop-filter:blur(4px);';
    loadingOverlay.innerHTML = '<div style="background:#fff;padding:30px 50px;border-radius:16px;text-align:center;box-shadow:0 8px 32px rgba(0,0,0,0.3);"><div style="font-size:32px;margin-bottom:12px;">⏳</div><div style="font-size:16px;font-weight:600;color:#333;">Đang tải video...</div><div style="font-size:13px;color:#888;margin-top:8px;">Vui lòng chờ</div></div>';
    document.body.appendChild(loadingOverlay);

    try {
      // Fetch blob first
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('Không tải được video: ' + resp.status);
      const blob = await resp.blob();

      // Get duration using seek trick (webm doesn't have duration in header)
      const blobUrl = URL.createObjectURL(blob);
      const tempVideo = document.createElement('video');
      tempVideo.preload = 'auto';
      tempVideo.muted = true;
      tempVideo.src = blobUrl;

      const duration = await new Promise((res, rej) => {
        const timeout = setTimeout(() => {
          // If timeout, try to use whatever duration we have
          if (tempVideo.duration && Number.isFinite(tempVideo.duration) && tempVideo.duration > 0) {
            res(tempVideo.duration * 1000);
          } else {
            rej(new Error('Timeout khi tải metadata'));
          }
        }, 30000);
        
        tempVideo.onloadedmetadata = () => {
          // Webm from MediaRecorder has Infinity duration until seeked
          if (tempVideo.duration === Infinity || !Number.isFinite(tempVideo.duration)) {
            // Seek to a very large time to force duration calculation
            tempVideo.currentTime = Number.MAX_SAFE_INTEGER;
          } else if (tempVideo.duration > 0) {
            clearTimeout(timeout);
            res(tempVideo.duration * 1000);
          }
        };
        
        tempVideo.ontimeupdate = () => {
          if (tempVideo.duration && Number.isFinite(tempVideo.duration) && tempVideo.duration > 0) {
            clearTimeout(timeout);
            tempVideo.ontimeupdate = null;
            res(tempVideo.duration * 1000);
          }
        };
        
        tempVideo.onerror = (e) => {
          clearTimeout(timeout);
          rej(new Error('Không đọc được metadata video'));
        };
        
        tempVideo.load();
      });

      URL.revokeObjectURL(blobUrl);

      if (!duration || duration <= 0) {
        throw new Error('Video không có thời lượng hợp lệ');
      }

      loadingOverlay.remove();

      // Show the editor
      return await showVideoEditor(blob, duration);
    } catch (err) {
      loadingOverlay.remove();
      throw err;
    }
  }

  async function showVideoEditor(blob, duration) {
    // Returns { action: 'insert'|'download'|'discard', blob: Blob|null }
    injectEditorStyles();
    
    // Reset editor state
    editorState.blob = blob;
    editorState.blobUrl = URL.createObjectURL(blob);
    editorState.duration = duration;
    editorState.overlays = [];
    editorState.audioTracks = [];
    editorState.selectedOverlayId = null;
    editorState.playing = false;
    editorState.currentTime = 0;
    editorState.zoom = 100;
    editorState.trimStart = 0;
    editorState.trimEnd = duration;
    editorState.splitMode = false;
    editorState.selectedClipId = null;
    // Initialize with one video segment covering full duration
    editorState.videoSegments = [{
      id: 'seg_' + generateId(),
      startTime: 0,
      endTime: duration,
      sourceStart: 0,
      sourceEnd: duration
    }];
    editorState.audioElements = new Map();

    return new Promise((resolve) => {
      const editor = document.createElement('div');
      editor.className = 'sli-video-editor';
      
      editor.innerHTML = `
        <div class="sli-ve-header">
          <h3>✂️ Chỉnh sửa video</h3>
          <div class="sli-ve-header-btns">
            <button class="sli-ve-btn-cancel">Hủy bỏ</button>
            <button class="sli-ve-btn-download">⬇️ Tải về</button>
            <button class="sli-ve-btn-save">✅ Chèn vào slide</button>
          </div>
        </div>
        <div class="sli-ve-main">
          <div class="sli-ve-toolbar">
            <button class="sli-ve-tool-btn" data-tool="text" title="Thêm chữ">
              ${ICON_TEXT}
              <span>Chữ</span>
            </button>
            <button class="sli-ve-tool-btn" data-tool="image" title="Thêm hình">
              ${ICON_IMAGE}
              <span>Hình</span>
            </button>
            <button class="sli-ve-tool-btn" data-tool="audio" title="Thêm nhạc">
              ${ICON_AUDIO}
              <span>Nhạc</span>
            </button>
          </div>
          <div class="sli-ve-canvas-wrap">
            <div class="sli-ve-canvas-container">
              <div class="sli-ve-canvas">
                <video src="${editorState.blobUrl}" muted></video>
              </div>
            </div>
            <div class="sli-ve-playback">
              <button class="sli-ve-play-btn">${ICON_PLAY}</button>
              <span class="sli-ve-time">0:00 / ${formatDuration(duration)}</span>
              <input type="range" class="sli-ve-seek" min="0" max="${duration}" value="0" step="100">
            </div>
          </div>
          <div class="sli-ve-panel">
            <div class="sli-ve-panel-section" id="sli-ve-text-props" style="display:none;">
              <h4>📝 Thuộc tính chữ</h4>
              <div class="sli-ve-panel-row">
                <label>Nội dung</label>
                <input type="text" id="sli-ve-text-content" value="Văn bản" placeholder="Nhập chữ...">
              </div>
              <div class="sli-ve-panel-row">
                <label>Cỡ chữ</label>
                <input type="number" id="sli-ve-text-size" value="24" min="12" max="120">
              </div>
              <div class="sli-ve-panel-row">
                <label>Màu chữ</label>
                <input type="color" id="sli-ve-text-color" value="#ffffff">
              </div>
              <div class="sli-ve-panel-row">
                <label>Nền</label>
                <input type="color" id="sli-ve-text-bg" value="#000000">
                <input type="range" id="sli-ve-text-bg-alpha" min="0" max="100" value="50" title="Độ trong suốt">
              </div>
              <h4 style="margin-top:12px;">✨ Hiệu ứng chữ</h4>
              <div class="sli-ve-anim-select">
                <div class="sli-ve-anim-option active" data-anim="none">Không</div>
                <div class="sli-ve-anim-option" data-anim="fadeIn">Mờ dần</div>
                <div class="sli-ve-anim-option" data-anim="slideIn">Trượt vào</div>
                <div class="sli-ve-anim-option" data-anim="bounce">Nảy</div>
                <div class="sli-ve-anim-option" data-anim="pulse">Nhấp nháy</div>
                <div class="sli-ve-anim-option" data-anim="typewriter">Đánh máy</div>
              </div>
            </div>
            
            <div class="sli-ve-panel-section" id="sli-ve-image-props" style="display:none;">
              <h4>🖼️ Thuộc tính hình</h4>
              <div class="sli-ve-panel-row">
                <label>Kích thước</label>
                <input type="range" id="sli-ve-image-scale" min="20" max="200" value="100">
                <span id="sli-ve-image-scale-val">100%</span>
              </div>
              <div class="sli-ve-panel-row">
                <label>Độ mờ</label>
                <input type="range" id="sli-ve-image-opacity" min="0" max="100" value="100">
              </div>
            </div>
            
            <div class="sli-ve-panel-section" id="sli-ve-audio-props" style="display:none;">
              <h4>🎵 Thuộc tính âm thanh</h4>
              <div class="sli-ve-panel-row">
                <label>Tên</label>
                <span id="sli-ve-audio-name" style="font-size:12px;color:#aaa;overflow:hidden;text-overflow:ellipsis;">-</span>
              </div>
              <div class="sli-ve-panel-row">
                <label>Âm lượng</label>
                <input type="range" id="sli-ve-audio-volume" min="0" max="100" value="100">
                <span id="sli-ve-audio-volume-val">100%</span>
              </div>
              <div class="sli-ve-panel-row">
                <label>Bắt đầu</label>
                <span id="sli-ve-audio-start">0:00</span>
              </div>
              <div class="sli-ve-panel-row">
                <label>Kết thúc</label>
                <span id="sli-ve-audio-end">0:00</span>
              </div>
            </div>
            
            <div class="sli-ve-panel-section">
              <h4>🎵 Âm thanh thêm</h4>
              <div id="sli-ve-audio-list"></div>
              <button class="sli-ve-add-btn" id="sli-ve-add-audio">+ Thêm file âm thanh</button>
              <input type="file" id="sli-ve-audio-input" accept="audio/*" style="display:none;">
            </div>
            
            <div class="sli-ve-panel-section">
              <h4>📋 Các lớp overlay</h4>
              <div id="sli-ve-layers-list"></div>
            </div>
          </div>
        </div>
        
        <!-- TIMELINE -->
        <div class="sli-ve-timeline-wrap">
          <div class="sli-ve-timeline-toolbar">
            <button class="sli-ve-tl-btn" data-action="play" title="Phát/Dừng">
              ${ICON_PLAY}
            </button>
            <button class="sli-ve-tl-btn" data-action="split" title="Cắt tại vị trí">
              ${ICON_SCISSORS}
              <span>Cắt</span>
            </button>
            <button class="sli-ve-tl-btn" data-action="trim" title="Cắt bỏ đầu/cuối">
              ${ICON_TRIM}
              <span>Trim</span>
            </button>
            <button class="sli-ve-tl-btn" data-action="delete" title="Xóa clip đã chọn">
              ${ICON_DELETE}
              <span>Xóa</span>
            </button>
            <button class="sli-ve-tl-btn" data-action="duplicate" title="Nhân đôi clip">
              ${ICON_COPY}
              <span>Nhân đôi</span>
            </button>
            <div class="sli-ve-zoom-control">
              <span>Thu phóng:</span>
              <input type="range" id="sli-ve-zoom" min="20" max="300" value="100">
            </div>
          </div>
          <div class="sli-ve-timeline-container">
            <div class="sli-ve-track-labels">
              <div class="sli-ve-track-label video">${ICON_VIDEO} Video</div>
              <div class="sli-ve-track-label text">${ICON_TEXT} Chữ</div>
              <div class="sli-ve-track-label image">${ICON_IMAGE} Hình ảnh</div>
              <div class="sli-ve-track-label audio">${ICON_AUDIO} Âm thanh</div>
            </div>
            <div class="sli-ve-timeline-scroll">
              <div class="sli-ve-timeline-inner" id="sli-ve-timeline-inner">
                <div class="sli-ve-ruler" id="sli-ve-ruler"></div>
                <div class="sli-ve-tracks">
                  <div class="sli-ve-track video" data-track="video"></div>
                  <div class="sli-ve-track text" data-track="text"></div>
                  <div class="sli-ve-track image" data-track="image"></div>
                  <div class="sli-ve-track audio" data-track="audio"></div>
                </div>
                <div class="sli-ve-playhead" id="sli-ve-playhead"></div>
              </div>
            </div>
          </div>
        </div>
      `;

      const video = editor.querySelector('video');
      const canvas = editor.querySelector('.sli-ve-canvas');
      const playBtn = editor.querySelector('.sli-ve-play-btn');
      const seekBar = editor.querySelector('.sli-ve-seek');
      const timeDisplay = editor.querySelector('.sli-ve-time');

      // Set canvas size based on video
      video.addEventListener('loadedmetadata', () => {
        editorState.videoWidth = video.videoWidth;
        editorState.videoHeight = video.videoHeight;
        
        // Fit canvas into container
        const container = editor.querySelector('.sli-ve-canvas-container');
        const maxW = container.clientWidth - 40;
        const maxH = container.clientHeight - 40;
        const scale = Math.min(maxW / video.videoWidth, maxH / video.videoHeight, 1);
        
        canvas.style.width = Math.round(video.videoWidth * scale) + 'px';
        canvas.style.height = Math.round(video.videoHeight * scale) + 'px';
      });

      // Playback controls
      playBtn.addEventListener('click', () => {
        if (video.paused) {
          video.play();
          editorState.playing = true;
          playBtn.innerHTML = ICON_PAUSE;
        } else {
          video.pause();
          editorState.playing = false;
          playBtn.innerHTML = ICON_PLAY;
          pauseAllAudio();
        }
      });

      video.addEventListener('timeupdate', () => {
        const ms = video.currentTime * 1000;
        editorState.currentTime = ms;
        seekBar.value = ms;
        timeDisplay.textContent = `${formatDuration(ms)} / ${formatDuration(duration)}`;
        updateOverlayVisibility();
        updatePlayhead();
      });

      video.addEventListener('ended', () => {
        editorState.playing = false;
        playBtn.innerHTML = ICON_PLAY;
        pauseAllAudio();
      });

      seekBar.addEventListener('input', () => {
        video.currentTime = seekBar.value / 1000;
      });

      // ============ AUDIO PLAYBACK ============
      function initAudioElements() {
        // Create audio elements for each audio track
        editorState.audioTracks.forEach(track => {
          if (!editorState.audioElements.has(track.id)) {
            const audio = document.createElement('audio');
            audio.src = URL.createObjectURL(track.file);
            audio.volume = (track.volume || 100) / 100;
            audio.preload = 'auto';
            editorState.audioElements.set(track.id, audio);
          }
        });
        
        // Remove audio elements for deleted tracks
        for (const [id, audio] of editorState.audioElements.entries()) {
          if (!editorState.audioTracks.find(t => t.id === id)) {
            audio.pause();
            try { URL.revokeObjectURL(audio.src); } catch {}
            editorState.audioElements.delete(id);
          }
        }
      }

      function syncAudioPlayback() {
        const currentMs = editorState.currentTime;
        
        editorState.audioTracks.forEach(track => {
          const audio = editorState.audioElements.get(track.id);
          if (!audio) return;
          
          const trackStart = track.startTime || 0;
          const trackEnd = track.endTime || duration;
          const sourceOffset = track.sourceOffset || 0; // For split audio tracks
          
          if (currentMs >= trackStart && currentMs <= trackEnd) {
            // Audio should be playing
            // Calculate audio time with source offset for split tracks
            const audioTime = (sourceOffset + (currentMs - trackStart)) / 1000;
            if (Math.abs(audio.currentTime - audioTime) > 0.3) {
              audio.currentTime = audioTime;
            }
            if (editorState.playing && audio.paused) {
              audio.play().catch(() => {});
            }
          } else {
            // Audio should be paused
            if (!audio.paused) {
              audio.pause();
            }
          }
        });
      }

      function pauseAllAudio() {
        for (const audio of editorState.audioElements.values()) {
          audio.pause();
        }
      }

      // ============ TEXT ANIMATIONS ============
      const textAnimations = {
        none: (el) => {
          el.style.opacity = '1';
          el.style.transform = 'none';
        },
        fadeIn: (el, progress) => {
          el.style.opacity = String(Math.min(1, progress * 2));
          el.style.transform = 'none';
        },
        slideIn: (el, progress) => {
          const offset = Math.max(0, 50 * (1 - progress * 2));
          el.style.opacity = String(Math.min(1, progress * 2));
          el.style.transform = `translateX(-${offset}px)`;
        },
        bounce: (el, progress) => {
          const bounce = Math.sin(progress * Math.PI * 3) * (1 - progress) * 10;
          el.style.opacity = '1';
          el.style.transform = `translateY(${bounce}px)`;
        },
        pulse: (el, progress) => {
          const scale = 1 + Math.sin(progress * Math.PI * 4) * 0.1;
          el.style.opacity = '1';
          el.style.transform = `scale(${scale})`;
        },
        typewriter: (el, progress, overlay) => {
          const fullText = overlay.text || '';
          const chars = Math.floor(fullText.length * Math.min(1, progress * 2));
          el.textContent = fullText.substring(0, chars);
          el.style.opacity = '1';
          el.style.transform = 'none';
        }
      };

      function applyTextAnimation(el, overlay) {
        const anim = overlay.animation || 'none';
        const startTime = overlay.startTime || 0;
        const endTime = overlay.endTime || duration;
        const animDuration = Math.min(1000, (endTime - startTime) / 2);
        
        const currentMs = editorState.currentTime;
        const progress = Math.max(0, Math.min(1, (currentMs - startTime) / animDuration));
        
        if (textAnimations[anim]) {
          textAnimations[anim](el, progress, overlay);
        } else {
          textAnimations.none(el);
        }
      }

      // ============ TIMELINE FUNCTIONS ============
      const timelineInner = editor.querySelector('#sli-ve-timeline-inner');
      const rulerEl = editor.querySelector('#sli-ve-ruler');
      const playheadEl = editor.querySelector('#sli-ve-playhead');
      const timelineScroll = editor.querySelector('.sli-ve-timeline-scroll');

      function msToPixels(ms) {
        return (ms / 1000) * editorState.zoom;
      }

      function pixelsToMs(px) {
        return (px / editorState.zoom) * 1000;
      }

      function renderRuler() {
        const totalWidth = msToPixels(duration);
        timelineInner.style.width = Math.max(totalWidth + 100, timelineScroll.clientWidth) + 'px';
        
        rulerEl.innerHTML = '';
        const stepMs = editorState.zoom >= 100 ? 1000 : (editorState.zoom >= 50 ? 2000 : 5000);
        
        for (let ms = 0; ms <= duration; ms += stepMs) {
          const tick = document.createElement('div');
          tick.className = 'sli-ve-ruler-tick' + (ms % 5000 === 0 ? ' major' : '');
          tick.style.left = msToPixels(ms) + 'px';
          tick.textContent = formatDuration(ms);
          rulerEl.appendChild(tick);
        }
      }

      function updatePlayhead() {
        const left = msToPixels(editorState.currentTime);
        playheadEl.style.left = left + 'px';
      }

      // Click on ruler/timeline to seek
      rulerEl.addEventListener('click', (e) => {
        const rect = rulerEl.getBoundingClientRect();
        const x = e.clientX - rect.left + timelineScroll.scrollLeft;
        const ms = pixelsToMs(x);
        video.currentTime = Math.max(0, Math.min(duration, ms)) / 1000;
      });

      // Click on timeline inner area to seek (but not on clips)
      timelineInner.addEventListener('click', (e) => {
        if (e.target.closest('.sli-ve-clip')) return;
        const rect = timelineInner.getBoundingClientRect();
        const x = e.clientX - rect.left + timelineScroll.scrollLeft;
        const ms = pixelsToMs(x);
        video.currentTime = Math.max(0, Math.min(duration, ms)) / 1000;
      });

      function renderTimelineClips() {
        // Clear existing clips
        editor.querySelectorAll('.sli-ve-clip').forEach(el => el.remove());
        editor.querySelectorAll('.sli-ve-trim-region').forEach(el => el.remove());
        
        const videoTrack = editor.querySelector('.sli-ve-track[data-track="video"]');
        const textTrack = editor.querySelector('.sli-ve-track[data-track="text"]');
        const imageTrack = editor.querySelector('.sli-ve-track[data-track="image"]');
        const audioTrack = editor.querySelector('.sli-ve-track[data-track="audio"]');
        
        // Video segments (can be multiple after splitting)
        editorState.videoSegments.forEach(seg => {
          const videoClip = document.createElement('div');
          videoClip.className = 'sli-ve-clip video-clip' + (editorState.selectedClipId === seg.id ? ' selected' : '');
          videoClip.dataset.clipId = seg.id;
          videoClip.dataset.segmentId = seg.id;
          videoClip.style.left = msToPixels(seg.startTime) + 'px';
          videoClip.style.width = msToPixels(seg.endTime - seg.startTime) + 'px';
          videoClip.innerHTML = `
            <span>📹 ${formatDuration(seg.sourceStart)}-${formatDuration(seg.sourceEnd)}</span>
            <div class="sli-ve-clip-handle left" data-handle="start"></div>
            <div class="sli-ve-clip-handle right" data-handle="end"></div>
          `;
          videoClip.addEventListener('click', (e) => {
            if (!e.target.classList.contains('sli-ve-clip-handle')) {
              editorState.selectedClipId = seg.id;
              editorState.selectedOverlayId = null;
              renderTimelineClips();
              updatePropsPanel();
            }
          });
          
          // Video segment drag
          setupSegmentDrag(videoClip, seg);
          // Video segment resize
          setupSegmentResize(videoClip, seg);
          videoTrack.appendChild(videoClip);
        });
        
        // Text overlays
        editorState.overlays.filter(o => o.type === 'text').forEach(o => {
          const clip = createOverlayClip(o, 'text-clip');
          textTrack.appendChild(clip);
        });
        
        // Image overlays
        editorState.overlays.filter(o => o.type === 'image').forEach(o => {
          const clip = createOverlayClip(o, 'image-clip');
          imageTrack.appendChild(clip);
        });
        
        // Audio tracks
        editorState.audioTracks.forEach(a => {
          const clip = document.createElement('div');
          clip.className = 'sli-ve-clip audio-clip' + (editorState.selectedClipId === a.id ? ' selected' : '');
          clip.dataset.clipId = a.id;
          const startTime = a.startTime || 0;
          const endTime = a.endTime || duration;
          clip.style.left = msToPixels(startTime) + 'px';
          clip.style.width = msToPixels(endTime - startTime) + 'px';
          clip.innerHTML = `
            <span>🎵 ${a.name}</span>
            <div class="sli-ve-clip-handle left" data-handle="start"></div>
            <div class="sli-ve-clip-handle right" data-handle="end"></div>
          `;
          clip.addEventListener('click', (e) => {
            if (!e.target.classList.contains('sli-ve-clip-handle')) {
              editorState.selectedClipId = a.id;
              editorState.selectedOverlayId = null;
              renderTimelineClips();
              updatePropsPanel();
            }
          });
          setupClipDrag(clip, a);
          setupClipResize(clip, a);
          audioTrack.appendChild(clip);
        });
      }

      // Segment drag for video clips
      function setupSegmentDrag(clipEl, seg) {
        clipEl.addEventListener('mousedown', (e) => {
          if (e.target.classList.contains('sli-ve-clip-handle')) return;
          e.preventDefault();
          const startX = e.clientX;
          const origStart = seg.startTime;
          const segDuration = seg.endTime - seg.startTime;
          
          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const newStart = Math.max(0, origStart + pixelsToMs(dx));
            seg.startTime = newStart;
            seg.endTime = newStart + segDuration;
            renderTimelineClips();
          };
          
          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            // Reorder segments by startTime
            editorState.videoSegments.sort((a, b) => a.startTime - b.startTime);
            renderTimelineClips();
          };
          
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
      }

      // Segment resize for video clips
      function setupSegmentResize(clipEl, seg) {
        const handles = clipEl.querySelectorAll('.sli-ve-clip-handle');
        handles.forEach(handle => {
          handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            const isStart = handle.dataset.handle === 'start';
            const startX = e.clientX;
            const origStart = seg.startTime;
            const origEnd = seg.endTime;
            const origSourceStart = seg.sourceStart;
            const origSourceEnd = seg.sourceEnd;
            
            const onMove = (ev) => {
              const dx = ev.clientX - startX;
              const dMs = pixelsToMs(dx);
              
              if (isStart) {
                // Trim from start - also adjusts source start
                const newStart = Math.max(0, Math.min(origStart + dMs, seg.endTime - 200));
                const trimAmount = newStart - origStart;
                seg.startTime = newStart;
                seg.sourceStart = Math.max(0, Math.min(origSourceStart + trimAmount, seg.sourceEnd - 200));
              } else {
                // Trim from end - also adjusts source end
                const newEnd = Math.max(seg.startTime + 200, origEnd + dMs);
                const trimAmount = newEnd - origEnd;
                seg.endTime = newEnd;
                seg.sourceEnd = Math.max(seg.sourceStart + 200, Math.min(origSourceEnd + trimAmount, duration));
              }
              renderTimelineClips();
            };
            
            const onUp = () => {
              document.removeEventListener('mousemove', onMove);
              document.removeEventListener('mouseup', onUp);
            };
            
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
          });
        });
      }

      function createOverlayClip(overlay, clipClass) {
        const clip = document.createElement('div');
        clip.className = 'sli-ve-clip ' + clipClass + (editorState.selectedClipId === overlay.id ? ' selected' : '');
        clip.dataset.clipId = overlay.id;
        clip.style.left = msToPixels(overlay.startTime || 0) + 'px';
        clip.style.width = msToPixels((overlay.endTime || duration) - (overlay.startTime || 0)) + 'px';
        
        const label = overlay.type === 'text' ? ('📝 ' + overlay.text) : '🖼️ Hình ảnh';
        clip.innerHTML = `
          <span>${label}</span>
          <div class="sli-ve-clip-handle left" data-handle="start"></div>
          <div class="sli-ve-clip-handle right" data-handle="end"></div>
        `;
        
        clip.addEventListener('click', (e) => {
          if (!e.target.classList.contains('sli-ve-clip-handle')) {
            editorState.selectedClipId = overlay.id;
            editorState.selectedOverlayId = overlay.id;
            renderTimelineClips();
            renderOverlays();
            updatePropsPanel();
          }
        });
        
        setupClipDrag(clip, overlay);
        setupClipResize(clip, overlay);
        
        return clip;
      }

      function setupTrimHandles(clipEl, type) {
        const handles = clipEl.querySelectorAll('.sli-ve-clip-handle');
        handles.forEach(handle => {
          handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            const isStart = handle.dataset.handle === 'start';
            const startX = e.clientX;
            const origStart = editorState.trimStart;
            const origEnd = editorState.trimEnd;
            
            const onMove = (ev) => {
              const dx = ev.clientX - startX;
              const dMs = pixelsToMs(dx);
              
              if (isStart) {
                editorState.trimStart = Math.max(0, Math.min(origStart + dMs, editorState.trimEnd - 500));
              } else {
                editorState.trimEnd = Math.max(editorState.trimStart + 500, Math.min(origEnd + dMs, duration));
              }
              renderTimelineClips();
            };
            
            const onUp = () => {
              document.removeEventListener('mousemove', onMove);
              document.removeEventListener('mouseup', onUp);
            };
            
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
          });
        });
      }

      function setupClipDrag(clipEl, item) {
        let dragStart = false;
        clipEl.addEventListener('mousedown', (e) => {
          if (e.target.classList.contains('sli-ve-clip-handle')) return;
          e.preventDefault();
          const startX = e.clientX;
          const origStart = item.startTime || 0;
          const clipDuration = (item.endTime || duration) - origStart;
          
          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const newStart = Math.max(0, Math.min(origStart + pixelsToMs(dx), duration - clipDuration));
            item.startTime = newStart;
            item.endTime = newStart + clipDuration;
            renderTimelineClips();
          };
          
          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
          };
          
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
      }

      function setupClipResize(clipEl, item) {
        const handles = clipEl.querySelectorAll('.sli-ve-clip-handle');
        handles.forEach(handle => {
          handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            const isStart = handle.dataset.handle === 'start';
            const startX = e.clientX;
            const origStart = item.startTime || 0;
            const origEnd = item.endTime || duration;
            
            const onMove = (ev) => {
              const dx = ev.clientX - startX;
              const dMs = pixelsToMs(dx);
              
              if (isStart) {
                item.startTime = Math.max(0, Math.min(origStart + dMs, (item.endTime || duration) - 200));
              } else {
                item.endTime = Math.max((item.startTime || 0) + 200, Math.min(origEnd + dMs, duration));
              }
              renderTimelineClips();
            };
            
            const onUp = () => {
              document.removeEventListener('mousemove', onMove);
              document.removeEventListener('mouseup', onUp);
            };
            
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
          });
        });
      }

      // Timeline toolbar actions
      editor.querySelectorAll('.sli-ve-tl-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;
          if (action === 'play') {
            if (video.paused) {
              video.play();
              editorState.playing = true;
              btn.innerHTML = ICON_PAUSE;
              playBtn.innerHTML = ICON_PAUSE;
            } else {
              video.pause();
              editorState.playing = false;
              btn.innerHTML = ICON_PLAY;
              playBtn.innerHTML = ICON_PLAY;
              pauseAllAudio();
            }
          } else if (action === 'split') {
            splitAtPlayhead();
          } else if (action === 'trim') {
            trimAtPlayhead();
          } else if (action === 'delete') {
            deleteSelectedClip();
          } else if (action === 'duplicate') {
            duplicateSelectedClip();
          }
        });
      });

      function trimAtPlayhead() {
        // Trim the selected video segment at playhead
        // If playhead is at the left half, trim from start
        // If at right half, trim from end
        if (!editorState.selectedClipId) {
          alert('Chọn một clip video trên timeline trước');
          return;
        }
        
        const seg = editorState.videoSegments.find(s => s.id === editorState.selectedClipId);
        if (!seg) {
          alert('Chỉ có thể trim clip video');
          return;
        }
        
        const t = editorState.currentTime;
        if (t <= seg.startTime || t >= seg.endTime) {
          alert('Đặt playhead trong clip để trim');
          return;
        }
        
        // Determine trim direction based on playhead position
        const midpoint = (seg.startTime + seg.endTime) / 2;
        if (t < midpoint) {
          // Trim from start
          const trimAmount = t - seg.startTime;
          seg.sourceStart += trimAmount;
          seg.startTime = t;
        } else {
          // Trim from end
          const trimAmount = seg.endTime - t;
          seg.sourceEnd -= trimAmount;
          seg.endTime = t;
        }
        
        renderTimelineClips();
      }

      function splitAtPlayhead() {
        const t = editorState.currentTime;
        
        // First try to split video segment
        const videoSeg = editorState.videoSegments.find(seg => 
          t > seg.startTime + 200 && t < seg.endTime - 200
        );
        if (videoSeg) {
          const splitPoint = t - videoSeg.startTime;
          const sourcePoint = videoSeg.sourceStart + splitPoint;
          
          // Create new segment for second part
          const newSeg = {
            id: 'seg_' + generateId(),
            startTime: t,
            endTime: videoSeg.endTime,
            sourceStart: sourcePoint,
            sourceEnd: videoSeg.sourceEnd
          };
          
          // Trim original segment
          videoSeg.endTime = t;
          videoSeg.sourceEnd = sourcePoint;
          
          editorState.videoSegments.push(newSeg);
          editorState.videoSegments.sort((a, b) => a.startTime - b.startTime);
          renderTimelineClips();
          return;
        }
        
        // Try to split audio track
        const audioTrack = editorState.audioTracks.find(a => 
          t > (a.startTime || 0) + 100 && t < (a.endTime || duration) - 100
        );
        if (audioTrack) {
          const splitPoint = t - (audioTrack.startTime || 0);
          const newAudio = {
            ...audioTrack,
            id: generateId(),
            startTime: t,
            endTime: audioTrack.endTime || duration,
            // Track source offset for proper playback
            sourceOffset: (audioTrack.sourceOffset || 0) + splitPoint
          };
          audioTrack.endTime = t;
          editorState.audioTracks.push(newAudio);
          initAudioElements();
          renderTimelineClips();
          renderAudioList();
          return;
        }
        
        // Then try to split overlay
        const overlay = editorState.overlays.find(o => 
          t > (o.startTime || 0) + 100 && t < (o.endTime || duration) - 100
        );
        if (overlay) {
          const newOverlay = {
            ...overlay,
            id: generateId(),
            startTime: t,
            endTime: overlay.endTime || duration
          };
          overlay.endTime = t;
          editorState.overlays.push(newOverlay);
          renderTimelineClips();
          renderOverlays();
        }
      }

      function deleteSelectedClip() {
        // Check if it's a video segment
        const segIndex = editorState.videoSegments.findIndex(s => s.id === editorState.selectedClipId);
        if (segIndex >= 0) {
          editorState.videoSegments.splice(segIndex, 1);
          editorState.selectedClipId = null;
          renderTimelineClips();
          return;
        }
        
        // Check overlays and audio
        editorState.overlays = editorState.overlays.filter(o => o.id !== editorState.selectedClipId);
        editorState.audioTracks = editorState.audioTracks.filter(a => a.id !== editorState.selectedClipId);
        editorState.selectedClipId = null;
        editorState.selectedOverlayId = null;
        renderTimelineClips();
        renderOverlays();
        renderAudioList();
        updatePropsPanel();
      }

      function duplicateSelectedClip() {
        // Check if it's a video segment
        const seg = editorState.videoSegments.find(s => s.id === editorState.selectedClipId);
        if (seg) {
          const segDur = seg.endTime - seg.startTime;
          const newSeg = {
            ...seg,
            id: 'seg_' + generateId(),
            startTime: seg.endTime,
            endTime: seg.endTime + segDur
          };
          editorState.videoSegments.push(newSeg);
          editorState.videoSegments.sort((a, b) => a.startTime - b.startTime);
          editorState.selectedClipId = newSeg.id;
          renderTimelineClips();
          return;
        }
        
        // Check if it's an audio track
        const audio = editorState.audioTracks.find(a => a.id === editorState.selectedClipId);
        if (audio) {
          const dur = (audio.endTime || duration) - (audio.startTime || 0);
          const newAudio = {
            ...audio,
            id: generateId(),
            startTime: audio.endTime || duration,
            endTime: Math.min((audio.endTime || duration) + dur, duration)
          };
          editorState.audioTracks.push(newAudio);
          initAudioElements();
          editorState.selectedClipId = newAudio.id;
          renderTimelineClips();
          renderAudioList();
          return;
        }
        
        const overlay = editorState.overlays.find(o => o.id === editorState.selectedClipId);
        if (overlay) {
          const dur = (overlay.endTime || duration) - (overlay.startTime || 0);
          const newOverlay = {
            ...overlay,
            id: generateId(),
            startTime: (overlay.endTime || duration),
            endTime: Math.min((overlay.endTime || duration) + dur, duration),
            x: overlay.x + 20,
            y: overlay.y + 20
          };
          editorState.overlays.push(newOverlay);
          editorState.selectedClipId = newOverlay.id;
          editorState.selectedOverlayId = newOverlay.id;
          renderTimelineClips();
          renderOverlays();
        }
      }

      // Zoom control
      editor.querySelector('#sli-ve-zoom')?.addEventListener('input', (e) => {
        editorState.zoom = parseInt(e.target.value) || 100;
        renderRuler();
        renderTimelineClips();
        updatePlayhead();
      });

      // Click on timeline to seek
      timelineScroll.addEventListener('click', (e) => {
        if (e.target.closest('.sli-ve-clip')) return;
        const rect = timelineInner.getBoundingClientRect();
        const x = e.clientX - rect.left + timelineScroll.scrollLeft;
        const ms = pixelsToMs(x);
        video.currentTime = Math.max(0, Math.min(ms, duration)) / 1000;
      });

      // Initialize timeline
      setTimeout(() => {
        renderRuler();
        renderTimelineClips();
        updatePlayhead();
      }, 100);

      // Tool buttons
      editor.querySelectorAll('.sli-ve-tool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const tool = btn.dataset.tool;
          if (tool === 'text') addTextOverlay();
          else if (tool === 'image') triggerImageUpload();
          else if (tool === 'audio') editor.querySelector('#sli-ve-audio-input').click();
        });
      });

      // Add text overlay
      function addTextOverlay() {
        const id = generateId();
        const startTime = editorState.currentTime;
        // Position text in center of canvas
        const canvasRect = canvas.getBoundingClientRect();
        const centerX = Math.max(50, Math.round(canvasRect.width / 4));
        const centerY = Math.max(50, Math.round(canvasRect.height / 4));
        const overlay = {
          id,
          type: 'text',
          text: 'Văn bản',
          x: centerX,
          y: centerY,
          fontSize: 32,
          color: '#ffffff',
          bgColor: '#000000',
          bgAlpha: 60,
          animation: 'none',
          startTime: startTime,
          endTime: Math.min(startTime + 5000, duration) // 5 seconds default
        };
        editorState.overlays.push(overlay);
        renderOverlays();
        renderTimelineClips();
        selectOverlay(id);
      }

      // Image upload
      function triggerImageUpload() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          const url = URL.createObjectURL(file);
          const id = generateId();
          const startTime = editorState.currentTime;
          const overlay = {
            id,
            type: 'image',
            url,
            x: 100,
            y: 100,
            scale: 100,
            opacity: 100,
            startTime: startTime,
            endTime: Math.min(startTime + 5000, duration) // 5 seconds default
          };
          editorState.overlays.push(overlay);
          renderOverlays();
          renderTimelineClips();
          selectOverlay(id);
        };
        input.click();
      }

      // Audio upload
      editor.querySelector('#sli-ve-audio-input').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const id = generateId();
        const startTime = editorState.currentTime;
        editorState.audioTracks.push({
          id,
          file,
          name: file.name,
          volume: 100,
          startTime: startTime,
          endTime: Math.min(startTime + 10000, duration) // 10 seconds default
        });
        initAudioElements();
        renderAudioList();
        renderTimelineClips();
        e.target.value = '';
      });

      function renderAudioList() {
        const list = editor.querySelector('#sli-ve-audio-list');
        list.innerHTML = editorState.audioTracks.map(a => `
          <div class="sli-ve-audio-item" data-id="${a.id}">
            <span title="${a.name}">🎵 ${a.name}</span>
            <button data-remove="${a.id}">✕</button>
          </div>
        `).join('');
        
        list.querySelectorAll('button[data-remove]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.remove;
            editorState.audioTracks = editorState.audioTracks.filter(a => a.id !== id);
            initAudioElements(); // Clean up audio elements
            renderAudioList();
            renderTimelineClips();
          });
        });
      }

      function renderOverlays() {
        // Clear existing overlays from canvas
        canvas.querySelectorAll('.sli-ve-overlay').forEach(el => el.remove());
        
        const t = editorState.currentTime;
        
        editorState.overlays.forEach(o => {
          const div = document.createElement('div');
          div.className = 'sli-ve-overlay' + (o.id === editorState.selectedOverlayId ? ' selected' : '');
          div.dataset.id = o.id;
          div.style.left = o.x + 'px';
          div.style.top = o.y + 'px';
          
          // Check visibility based on time
          const visible = t >= (o.startTime || 0) && t <= (o.endTime || duration);
          div.style.display = visible ? 'block' : 'none';
          
          if (o.type === 'text') {
            div.classList.add('sli-ve-overlay-text');
            div.textContent = o.text;
            div.style.fontSize = o.fontSize + 'px';
            div.style.color = o.color;
            const r = parseInt(o.bgColor.slice(1,3), 16);
            const g = parseInt(o.bgColor.slice(3,5), 16);
            const b = parseInt(o.bgColor.slice(5,7), 16);
            div.style.backgroundColor = `rgba(${r},${g},${b},${o.bgAlpha/100})`;
            div.style.borderRadius = '4px';
          } else if (o.type === 'image') {
            div.classList.add('sli-ve-overlay-image');
            div.innerHTML = `<img src="${o.url}" style="transform:scale(${o.scale/100});opacity:${o.opacity/100};">`;
          }
          
          // Delete button
          const delBtn = document.createElement('button');
          delBtn.className = 'sli-ve-overlay-delete';
          delBtn.textContent = '✕';
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            editorState.overlays = editorState.overlays.filter(x => x.id !== o.id);
            if (editorState.selectedOverlayId === o.id) {
              editorState.selectedOverlayId = null;
              updatePropsPanel();
            }
            renderOverlays();
            renderTimelineClips();
          });
          div.appendChild(delBtn);
          
          // Drag
          makeDraggable(div, o);
          
          // Select on click
          div.addEventListener('click', (e) => {
            e.stopPropagation();
            selectOverlay(o.id);
          });
          
          canvas.appendChild(div);
        });
        
        renderLayersList();
      }

      function makeDraggable(el, overlay) {
        let startX, startY, origX, origY;
        el.addEventListener('mousedown', (e) => {
          if (e.target.classList.contains('sli-ve-overlay-delete')) return;
          e.preventDefault();
          startX = e.clientX;
          startY = e.clientY;
          origX = overlay.x;
          origY = overlay.y;
          
          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            overlay.x = Math.max(0, origX + dx);
            overlay.y = Math.max(0, origY + dy);
            el.style.left = overlay.x + 'px';
            el.style.top = overlay.y + 'px';
          };
          
          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
          };
          
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
      }

      function selectOverlay(id) {
        editorState.selectedOverlayId = id;
        renderOverlays();
        updatePropsPanel();
      }

      function updatePropsPanel() {
        const textProps = editor.querySelector('#sli-ve-text-props');
        const imageProps = editor.querySelector('#sli-ve-image-props');
        const audioProps = editor.querySelector('#sli-ve-audio-props');
        
        textProps.style.display = 'none';
        imageProps.style.display = 'none';
        audioProps.style.display = 'none';
        
        // Check if selected clip is an audio track
        const selAudio = editorState.audioTracks.find(a => a.id === editorState.selectedClipId);
        if (selAudio) {
          audioProps.style.display = 'block';
          editor.querySelector('#sli-ve-audio-name').textContent = selAudio.name || '-';
          editor.querySelector('#sli-ve-audio-volume').value = selAudio.volume || 100;
          editor.querySelector('#sli-ve-audio-volume-val').textContent = (selAudio.volume || 100) + '%';
          editor.querySelector('#sli-ve-audio-start').textContent = formatDuration(selAudio.startTime || 0);
          editor.querySelector('#sli-ve-audio-end').textContent = formatDuration(selAudio.endTime || duration);
          return;
        }
        
        const sel = editorState.overlays.find(o => o.id === editorState.selectedOverlayId);
        if (!sel) return;
        
        if (sel.type === 'text') {
          textProps.style.display = 'block';
          editor.querySelector('#sli-ve-text-content').value = sel.text;
          editor.querySelector('#sli-ve-text-size').value = sel.fontSize;
          editor.querySelector('#sli-ve-text-color').value = sel.color;
          editor.querySelector('#sli-ve-text-bg').value = sel.bgColor;
          editor.querySelector('#sli-ve-text-bg-alpha').value = sel.bgAlpha;
          
          editor.querySelectorAll('.sli-ve-anim-option').forEach(opt => {
            opt.classList.toggle('active', opt.dataset.anim === sel.animation);
          });
        } else if (sel.type === 'image') {
          imageProps.style.display = 'block';
          editor.querySelector('#sli-ve-image-scale').value = sel.scale;
          editor.querySelector('#sli-ve-image-scale-val').textContent = sel.scale + '%';
          editor.querySelector('#sli-ve-image-opacity').value = sel.opacity;
        }
      }

      // Audio volume handler
      editor.querySelector('#sli-ve-audio-volume')?.addEventListener('input', (e) => {
        const selAudio = editorState.audioTracks.find(a => a.id === editorState.selectedClipId);
        if (!selAudio) return;
        selAudio.volume = parseInt(e.target.value) || 100;
        editor.querySelector('#sli-ve-audio-volume-val').textContent = selAudio.volume + '%';
        
        // Update audio element volume
        const audioEl = editorState.audioElements.get(selAudio.id);
        if (audioEl) {
          audioEl.volume = selAudio.volume / 100;
        }
      });

      // Text props change handlers
      ['sli-ve-text-content', 'sli-ve-text-size', 'sli-ve-text-color', 'sli-ve-text-bg', 'sli-ve-text-bg-alpha'].forEach(id => {
        editor.querySelector('#' + id)?.addEventListener('input', () => {
          const sel = editorState.overlays.find(o => o.id === editorState.selectedOverlayId);
          if (!sel || sel.type !== 'text') return;
          sel.text = editor.querySelector('#sli-ve-text-content').value;
          sel.fontSize = parseInt(editor.querySelector('#sli-ve-text-size').value) || 24;
          sel.color = editor.querySelector('#sli-ve-text-color').value;
          sel.bgColor = editor.querySelector('#sli-ve-text-bg').value;
          sel.bgAlpha = parseInt(editor.querySelector('#sli-ve-text-bg-alpha').value) || 0;
          renderOverlays();
        });
      });

      // Animation select
      editor.querySelectorAll('.sli-ve-anim-option').forEach(opt => {
        opt.addEventListener('click', () => {
          const sel = editorState.overlays.find(o => o.id === editorState.selectedOverlayId);
          if (!sel || sel.type !== 'text') return;
          sel.animation = opt.dataset.anim;
          updatePropsPanel();
        });
      });

      // Image props
      editor.querySelector('#sli-ve-image-scale')?.addEventListener('input', (e) => {
        const sel = editorState.overlays.find(o => o.id === editorState.selectedOverlayId);
        if (!sel || sel.type !== 'image') return;
        sel.scale = parseInt(e.target.value) || 100;
        editor.querySelector('#sli-ve-image-scale-val').textContent = sel.scale + '%';
        renderOverlays();
      });

      editor.querySelector('#sli-ve-image-opacity')?.addEventListener('input', (e) => {
        const sel = editorState.overlays.find(o => o.id === editorState.selectedOverlayId);
        if (!sel || sel.type !== 'image') return;
        sel.opacity = parseInt(e.target.value) || 100;
        renderOverlays();
      });

      function renderLayersList() {
        const list = editor.querySelector('#sli-ve-layers-list');
        if (!editorState.overlays.length) {
          list.innerHTML = '<div style="color:#666;font-size:12px;text-align:center;padding:10px;">Chưa có overlay nào</div>';
          return;
        }
        list.innerHTML = editorState.overlays.map(o => `
          <div class="sli-ve-audio-item ${o.id === editorState.selectedOverlayId ? 'selected' : ''}" data-layer="${o.id}" style="cursor:pointer;${o.id === editorState.selectedOverlayId ? 'background:#1976d2;' : ''}">
            <span>${o.type === 'text' ? '📝' : '🖼️'} ${o.type === 'text' ? o.text : 'Hình ảnh'}</span>
          </div>
        `).join('');
        
        list.querySelectorAll('[data-layer]').forEach(el => {
          el.addEventListener('click', () => selectOverlay(el.dataset.layer));
        });
      }

      function updateOverlayVisibility() {
        // Show/hide overlays based on current time
        const t = editorState.currentTime;
        editorState.overlays.forEach(o => {
          const el = canvas.querySelector(`[data-id="${o.id}"]`);
          if (el) {
            const visible = t >= o.startTime && t <= o.endTime;
            el.style.display = visible ? 'block' : 'none';
            
            // Apply text animations
            if (visible && o.type === 'text') {
              applyTextAnimation(el, o);
            }
          }
        });
        
        // Sync audio playback
        syncAudioPlayback();
      }

      // Click on canvas to deselect
      canvas.addEventListener('click', () => {
        editorState.selectedOverlayId = null;
        renderOverlays();
        updatePropsPanel();
      });

      // Cleanup and resolve
      const cleanup = () => {
        try { URL.revokeObjectURL(editorState.blobUrl); } catch {}
        editorState.audioTracks.forEach(a => {
          try { URL.revokeObjectURL(URL.createObjectURL(a.file)); } catch {}
        });
        editorState.overlays.forEach(o => {
          if (o.type === 'image' && o.url) {
            try { URL.revokeObjectURL(o.url); } catch {}
          }
        });
        try { editor.remove(); } catch {}
      };

      async function exportVideo() {
        // If no overlays and only one segment covering full video, return original
        const hasOverlays = editorState.overlays.length > 0;
        const hasAudio = editorState.audioTracks.length > 0;
        const hasSegments = editorState.videoSegments.length > 1 || 
          (editorState.videoSegments.length === 1 && 
           (editorState.videoSegments[0].sourceStart > 100 || 
            editorState.videoSegments[0].sourceEnd < duration - 100));
        
        if (!hasOverlays && !hasAudio && !hasSegments) {
          // No edits, return original
          return {
            blob: editorState.blob,
            segments: [],
            overlays: [],
            audioTracks: []
          };
        }
        
        // Show progress
        const progressDiv = document.createElement('div');
        progressDiv.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#333;color:#fff;padding:30px 50px;border-radius:12px;z-index:100001;text-align:center;';
        progressDiv.innerHTML = '<div>⏳ Đang xuất video...</div><div id="export-progress" style="margin-top:10px;">0%</div>';
        document.body.appendChild(progressDiv);
        
        try {
          const exportedBlob = await renderVideoWithOverlays(progressDiv.querySelector('#export-progress'));
          progressDiv.remove();
          
          return {
            blob: exportedBlob,
            segments: editorState.videoSegments.map(s => ({
              startTime: s.startTime,
              endTime: s.endTime,
              sourceStart: s.sourceStart,
              sourceEnd: s.sourceEnd
            })),
            overlays: editorState.overlays.map(o => ({ ...o })),
            audioTracks: editorState.audioTracks.map(a => ({ 
              name: a.name, 
              volume: a.volume, 
              startTime: a.startTime,
              endTime: a.endTime
            }))
          };
        } catch (err) {
          console.error('Export error:', err);
          progressDiv.remove();
          alert('Lỗi khi xuất video. Sử dụng video gốc.');
          return {
            blob: editorState.blob,
            segments: [],
            overlays: [],
            audioTracks: []
          };
        }
      }
      
      async function renderVideoWithOverlays(progressEl) {
        return new Promise((resolve, reject) => {
          // Create offscreen video and canvas
          const offVideo = document.createElement('video');
          offVideo.src = editorState.blobUrl;
          offVideo.muted = false; // Keep unmuted for audio capture
          offVideo.volume = 1;
          offVideo.playsInline = true;
          
          const offCanvas = document.createElement('canvas');
          const ctx2d = offCanvas.getContext('2d');
          
          // Preload images
          const imageCache = new Map();
          const imagePromises = editorState.overlays
            .filter(o => o.type === 'image' && o.url)
            .map(o => new Promise(res => {
              const img = new Image();
              img.onload = () => { imageCache.set(o.id, img); res(); };
              img.onerror = () => res();
              img.src = o.url;
            }));
          
          // Preload additional audio files
          const audioElements = new Map();
          const audioPromises = editorState.audioTracks.map(track => new Promise(res => {
            const audio = document.createElement('audio');
            audio.src = URL.createObjectURL(track.file);
            audio.volume = (track.volume || 100) / 100;
            audio.onloadeddata = () => { audioElements.set(track.id, audio); res(); };
            audio.onerror = () => res();
          }));
          
          Promise.all([...imagePromises, ...audioPromises]).then(() => {
            offVideo.onloadedmetadata = () => {
              offCanvas.width = offVideo.videoWidth;
              offCanvas.height = offVideo.videoHeight;
              
              // Setup Audio Context for mixing
              const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
              const destination = audioCtx.createMediaStreamDestination();
              
              // Connect video audio to destination
              let videoSource = null;
              try {
                videoSource = audioCtx.createMediaElementSource(offVideo);
                videoSource.connect(destination);
                videoSource.connect(audioCtx.destination); // Also play locally for sync
              } catch (e) {
                console.warn('Could not capture video audio:', e);
              }
              
              // Connect additional audio tracks
              const audioSources = new Map();
              audioElements.forEach((audio, id) => {
                try {
                  const source = audioCtx.createMediaElementSource(audio);
                  source.connect(destination);
                  audioSources.set(id, { audio, source });
                } catch (e) {
                  console.warn('Could not connect audio:', e);
                }
              });
              
              // Setup recorder with video + mixed audio
              const videoStream = offCanvas.captureStream(30);
              const audioStream = destination.stream;
              
              // Combine video and audio streams
              const combinedStream = new MediaStream();
              videoStream.getVideoTracks().forEach(t => combinedStream.addTrack(t));
              audioStream.getAudioTracks().forEach(t => combinedStream.addTrack(t));
              
              const recorder = new MediaRecorder(combinedStream, { 
                mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') 
                  ? 'video/webm;codecs=vp9,opus' 
                  : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
                    ? 'video/webm;codecs=vp8,opus'
                    : 'video/webm' 
              });
              const chunks = [];
              recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
              recorder.onstop = () => {
                // Cleanup
                audioCtx.close();
                audioElements.forEach(a => {
                  try { URL.revokeObjectURL(a.src); } catch {}
                });
                
                const blob = new Blob(chunks, { type: 'video/webm' });
                resolve(blob);
              };
              recorder.onerror = reject;
              
              // Calculate total duration from segments
              let totalDuration = 0;
              editorState.videoSegments.forEach(seg => {
                totalDuration += (seg.sourceEnd - seg.sourceStart);
              });
              
              let currentSegIndex = 0;
              let segmentStartTime = 0;
              let rendering = false;
              
              // Sync additional audio tracks with video time
              const syncAudioTracks = (virtualTime) => {
                editorState.audioTracks.forEach(track => {
                  const audioEl = audioElements.get(track.id);
                  if (!audioEl) return;
                  
                  const trackStart = track.startTime || 0;
                  const trackEnd = track.endTime || duration;
                  const sourceOffset = track.sourceOffset || 0;
                  
                  if (virtualTime >= trackStart && virtualTime <= trackEnd) {
                    // Calculate audio time with source offset for split tracks
                    const audioTime = (sourceOffset + (virtualTime - trackStart)) / 1000;
                    if (Math.abs(audioEl.currentTime - audioTime) > 0.2) {
                      audioEl.currentTime = audioTime;
                    }
                    if (audioEl.paused) {
                      audioEl.play().catch(() => {});
                    }
                  } else {
                    if (!audioEl.paused) {
                      audioEl.pause();
                    }
                  }
                });
              };
              
              const drawFrame = () => {
                const seg = editorState.videoSegments[currentSegIndex];
                if (!seg) return;
                
                const videoTimeMs = offVideo.currentTime * 1000;
                const timeInSegment = videoTimeMs - seg.sourceStart;
                const virtualTime = segmentStartTime + timeInSegment;
                
                // Sync additional audio tracks
                syncAudioTracks(virtualTime);
                
                // Draw video frame
                ctx2d.drawImage(offVideo, 0, 0);
                
                // Draw overlays at virtual time
                editorState.overlays.forEach(o => {
                  const startT = o.startTime || 0;
                  const endT = o.endTime || duration;
                  
                  if (virtualTime >= startT && virtualTime <= endT) {
                    if (o.type === 'text') {
                      const fontSize = o.fontSize || 24;
                      ctx2d.font = `bold ${fontSize}px Arial, sans-serif`;
                      
                      if (o.bgAlpha > 0) {
                        const textMetrics = ctx2d.measureText(o.text);
                        const padding = 8;
                        const r = parseInt(o.bgColor.slice(1,3), 16);
                        const g = parseInt(o.bgColor.slice(3,5), 16);
                        const b = parseInt(o.bgColor.slice(5,7), 16);
                        ctx2d.fillStyle = `rgba(${r},${g},${b},${o.bgAlpha/100})`;
                        ctx2d.fillRect(
                          o.x - padding, 
                          o.y - fontSize, 
                          textMetrics.width + padding*2, 
                          fontSize + padding
                        );
                      }
                      
                      ctx2d.fillStyle = o.color || '#fff';
                      ctx2d.fillText(o.text, o.x, o.y);
                    } else if (o.type === 'image') {
                      const img = imageCache.get(o.id);
                      if (img) {
                        const scale = (o.scale || 100) / 100;
                        const w = img.width * scale;
                        const h = img.height * scale;
                        ctx2d.globalAlpha = (o.opacity || 100) / 100;
                        ctx2d.drawImage(img, o.x, o.y, w, h);
                        ctx2d.globalAlpha = 1;
                      }
                    }
                  }
                });
                
                // Update progress
                const elapsed = segmentStartTime + timeInSegment;
                const percent = Math.min(100, Math.round(elapsed / totalDuration * 100));
                if (progressEl) progressEl.textContent = percent + '%';
              };
              
              offVideo.ontimeupdate = () => {
                if (!rendering) return;
                
                const seg = editorState.videoSegments[currentSegIndex];
                if (!seg) return;
                
                drawFrame();
                
                const videoTimeMs = offVideo.currentTime * 1000;
                if (videoTimeMs >= seg.sourceEnd - 50) {
                  segmentStartTime += (seg.sourceEnd - seg.sourceStart);
                  currentSegIndex++;
                  
                  if (currentSegIndex < editorState.videoSegments.length) {
                    const nextSeg = editorState.videoSegments[currentSegIndex];
                    offVideo.currentTime = nextSeg.sourceStart / 1000;
                  } else {
                    rendering = false;
                    offVideo.pause();
                    // Pause all additional audio
                    audioElements.forEach(a => a.pause());
                    setTimeout(() => recorder.stop(), 100);
                  }
                }
              };
              
              offVideo.onended = () => {
                if (rendering) {
                  rendering = false;
                  // Pause all additional audio
                  audioElements.forEach(a => a.pause());
                  setTimeout(() => recorder.stop(), 100);
                }
              };
              
              // Start from first segment
              const firstSeg = editorState.videoSegments[0];
              offVideo.currentTime = firstSeg.sourceStart / 1000;
              
              offVideo.onseeked = () => {
                if (rendering) return;
                rendering = true;
                recorder.start(100);
                offVideo.play();
              };
            };
            
            offVideo.onerror = reject;
            offVideo.load();
          });
        });
      }

      editor.querySelector('.sli-ve-btn-cancel').addEventListener('click', () => {
        cleanup();
        resolve({ action: 'discard', blob: null });
      });

      editor.querySelector('.sli-ve-btn-download').addEventListener('click', async () => {
        try {
          const a = document.createElement('a');
          a.href = editorState.blobUrl;
          a.download = `screen_${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        } catch (e) {
          console.error('Download error', e);
        }
        cleanup();
        resolve({ action: 'download', blob: editorState.blob });
      });

      editor.querySelector('.sli-ve-btn-save').addEventListener('click', async () => {
        const result = await exportVideo();
        cleanup();
        resolve({ action: 'insert', blob: result.blob, metadata: result });
      });

      document.body.appendChild(editor);
    });
  }

  async function showPreviewDialog(blob, duration) {
    // Now redirects to full video editor
    return showVideoEditor(blob, duration);
  }

  async function startRecording(ctx) {
    if (state.busy || state.recording) return;
    
    // Store ctx for later use
    state.lastCtx = ctx;

    // Show audio options dialog
    const audioOptions = await showAudioOptionsDialog();
    if (!audioOptions) return; // cancelled

    state.busy = true;
    updateBtn();

    try {
      if (!isSecureForCapture()) {
        alert('Quay màn hình cần chạy trên HTTPS hoặc localhost.');
        return;
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        alert('Trình duyệt không hỗ trợ quay màn hình (getDisplayMedia).');
        return;
      }
      if (typeof MediaRecorder === 'undefined') {
        alert('Trình duyệt không hỗ trợ MediaRecorder.');
        return;
      }
      if (!ctx || typeof ctx.onRequestUploadBlob !== 'function') {
        alert('Chức năng upload blob chưa sẵn sàng.');
        return;
      }

      const wantSystemAudio = audioOptions.systemAudio;
      const wantMicAudio = audioOptions.micAudio;

      // Try with system audio first; some browsers may reject it.
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: !!wantSystemAudio });
      } catch {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      }

      state.captureStream = stream;

      if (wantSystemAudio && (!stream.getAudioTracks || stream.getAudioTracks().length === 0)) {
        alert('Không lấy được âm thanh hệ thống từ nguồn chia sẻ. Hãy thử chia sẻ TAB và bật “Chia sẻ âm thanh”.');
      }

      // Optionally add mic audio track.
      if (wantMicAudio) {
        try {
          const mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          state.micStream = mic;
        } catch {
          alert('Không lấy được micro (bị từ chối quyền hoặc không có thiết bị).');
        }
      }

      // Build final stream: keep video tracks, mix audio tracks into ONE.
      const finalStream = new MediaStream();
      try {
        (state.captureStream.getVideoTracks ? state.captureStream.getVideoTracks() : []).forEach((t) => finalStream.addTrack(t));
      } catch {}

      const audioMix = mixAudioTracks([
        (wantSystemAudio ? state.captureStream : null),
        (wantMicAudio ? state.micStream : null)
      ]);
      if (audioMix && audioMix.track) {
        try { finalStream.addTrack(audioMix.track); } catch {}
        state.audioCtx = audioMix.ctx;
      } else {
        // Fallback: add first available audio track (system first, then mic)
        const sys = (state.captureStream && state.captureStream.getAudioTracks) ? state.captureStream.getAudioTracks()[0] : null;
        const micT = (state.micStream && state.micStream.getAudioTracks) ? state.micStream.getAudioTracks()[0] : null;
        const t = sys || micT || null;
        if (t) {
          try { finalStream.addTrack(t); } catch {}
        }
      }

      state.stream = finalStream;
      state.chunks = [];

      const mimeType = chooseMimeType();
      const recStream = state.stream || finalStream || stream;
      const rec = mimeType ? new MediaRecorder(recStream, { mimeType }) : new MediaRecorder(recStream);
      state.recorder = rec;

      rec.ondataavailable = (ev) => {
        try {
          if (ev && ev.data && ev.data.size > 0) state.chunks.push(ev.data);
        } catch {}
      };

      rec.onstop = async () => {
        try {
          // Ensure the last buffered chunk is flushed.
          try { rec.requestData(); } catch {}

          const chunks = state.chunks.slice();
          const type = (chunks[0] && chunks[0].type) ? String(chunks[0].type) : (mimeType || 'video/webm');
          const blob = new Blob(chunks, { type });
          const duration = Date.now() - (Number(state.startedAt) || Date.now());

          // Stop timer as soon as we stop.
          stopTicker();
          setTimerVisible(false);

          // Cleanup share
          stopAndClearAudioMix();

          state.recorder = null;
          state.chunks = [];
          state.recording = false;
          state.busy = false;
          updateBtn();

          if (!blob || !blob.size) {
            return;
          }

          // Show video editor dialog
          const result = await showPreviewDialog(blob, duration);
          
          if (!result || result.action === 'discard') {
            // User discarded, nothing to do
            return;
          }

          if (result.action === 'download') {
            // Already downloaded in the editor
            return;
          }

          // action === 'insert' - upload and insert into slide
          const finalBlob = result.blob || blob;
          
          state.busy = true;
          updateBtn();

          const meta = await getVideoAspectFromBlob(finalBlob);

          const filename = `screen_${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
          const useCtx = state.lastCtx || ctx;
          
          if (!useCtx || typeof useCtx.onRequestUploadBlob !== 'function') {
            alert('❌ Không thể upload. Hãy lưu bài giảng trước rồi thử lại.');
            state.busy = false;
            updateBtn();
            return;
          }

          const url = await useCtx.onRequestUploadBlob({ blob: finalBlob, filename, oldUrl: '', kind: 'video' });
          if (!url) {
            try { alert('❌ Không tải được video lên. Hãy lưu bài giảng trước rồi thử lại.'); } catch {}
            state.busy = false;
            updateBtn();
            return;
          }

          // Insert as video element (prefer fitting into a selected text placeholder)
          const list = (typeof useCtx.getSelectedList === 'function') ? useCtx.getSelectedList() : [];
          const sel = (Array.isArray(list) && list.length === 1) ? list[0] : null;
          if (sel && sel.type === 'text') {
            useCtx.add('video', { box: { x: sel.x, y: sel.y, w: sel.w, h: sel.h, rotate: sel.rotate }, url: String(url) });
          } else {
            // Default box: centered ~62% stage width, keep real aspect ratio if available.
            const stageW = Number(useCtx?.design?.stage?.width) || 1920;
            const stageH = Number(useCtx?.design?.stage?.height) || 1080;
            const w = Math.round(stageW * 0.62);
            const aspect = meta && meta.w && meta.h ? (Number(meta.w) / Number(meta.h)) : (16 / 9);
            let h = Math.round(w / Math.max(0.01, aspect));

            // Fit within ~78% stage height.
            const maxH = Math.round(stageH * 0.78);
            if (h > maxH) {
              const s = maxH / Math.max(1, h);
              h = Math.round(h * s);
            }

            const x = Math.round((stageW - w) / 2);
            const y = Math.round((stageH - h) / 2);
            useCtx.add('video', { box: { x, y, w, h, rotate: 0 }, url: String(url) });
          }

          useCtx.notifyUiChanged(true);
        } catch (e) {
          console.error('[SlideInfor] screen record stop error', e);
        } finally {
          state.busy = false;
          updateBtn();
        }
      };

      // If user stops sharing from browser UI
      try {
        const vt = (state.captureStream && state.captureStream.getVideoTracks) ? state.captureStream.getVideoTracks()[0] : null;
        if (vt) {
          vt.addEventListener('ended', () => {
            try {
              if (state.recorder && state.recording) state.recorder.stop();
            } catch {}
          }, { once: true });
        }
      } catch {}

      rec.start(250);
      state.recording = true;
      startTicker();
    } catch (e) {
      console.error('[SlideInfor] screen record start error', e);
      try { stopAndClearAudioMix(); } catch {}
      state.recorder = null;
      state.chunks = [];
      state.recording = false;
      stopTicker();
      setTimerVisible(false);
    } finally {
      state.busy = false;
      updateBtn();
    }
  }

  function stopRecording() {
    if (state.busy) return;
    if (!state.recording || !state.recorder) return;
    state.busy = true;
    updateBtn();
    try {
      state.recorder.stop();
    } catch {
      state.busy = false;
      updateBtn();
    }
  }

  function updateBtn() {
    const btn = state.btn;
    if (!btn) return;

    const iconEl = btn.querySelector('.sli-ic');
    if (iconEl) iconEl.innerHTML = state.recording ? ICON_STOP : ICON_REC;

    if (state.recording) {
      btn.classList.add('is-danger');
      btn.classList.add('is-recording');
      btn.title = '🔴 Đang quay… bấm để dừng';
    } else {
      btn.classList.remove('is-danger');
      btn.classList.remove('is-recording');
      btn.title = 'Quay màn hình và chèn vào slide';
    }

    // Timer
    if (!state.recording) {
      stopTicker();
      if (state.timerEl) state.timerEl.textContent = '0:00';
      setTimerVisible(false);
    }

    if (state.busy) {
      btn.classList.add('is-disabled');
      btn.disabled = true;
    } else {
      btn.classList.remove('is-disabled');
      btn.disabled = false;
    }
  }

  S.registerEditorTool({
    id: 'insert.screenRecord',
    row: 1,
    group: 'Insert',
    order: 41,
    render: ({ ctx, host }) => {
      const btn = ctx.createIconButton({
        title: 'Quay màn hình và chèn vào slide',
        label: 'Quay',
        iconSvg: ICON_REC,
        danger: false
      });

      state.btn = btn;

      // Add a tiny timer overlay inside the button.
      if (!state.timerEl) {
        const t = document.createElement('div');
        t.textContent = '0:00';
        t.setAttribute('aria-hidden', 'true');
        t.style.display = 'none';
        t.style.marginTop = '2px';
        t.style.fontSize = '10px';
        t.style.fontWeight = '900';
        t.style.lineHeight = '1';
        state.timerEl = t;
        btn.appendChild(t);
      }

      updateBtn();

      btn.addEventListener('click', async () => {
        if (state.busy) return;
        if (state.recording) stopRecording();
        else await startRecording(ctx);
      });

      host.appendChild(btn);
    }
  });

  // Export video editor for external use (e.g. editing existing videos)
  window.SliVideoEditor = {
    showVideoEditor: showVideoEditor,
    showVideoEditorFromUrl: showVideoEditorFromUrl
  };
})();
