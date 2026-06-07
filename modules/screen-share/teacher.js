/* ScreenShareTeacher - teacher screen + mic broadcast via WebRTC
 * Depends on:
 *  - window.ScreenShareSignaling (modules/screen-share/signaling.js)
 *  - Socket.IO client instance
 */

(function () {
  const ScreenShareTeacher = {};

  const DEFAULTS = {
    buttonId: 'btnScreenShareToggle',
    statusId: 'screenShareStatus'
  };

  function $(id) {
    return document.getElementById(id);
  }

  function setText(el, text) {
    if (!el) return;
    el.textContent = String(text || '');
  }

  function setBusy(button, busy) {
    if (!button) return;
    button.disabled = !!busy;
    button.style.opacity = busy ? '0.75' : '';
    button.style.cursor = busy ? 'not-allowed' : '';
  }

  function stopTracks(stream) {
    try {
      if (!stream) return;
      const tracks = stream.getTracks ? stream.getTracks() : [];
      tracks.forEach((t) => {
        try { t.stop(); } catch (_) {}
      });
    } catch (_) {}
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
  }

  async function runWithConcurrency(items, limit, worker) {
    const list = Array.isArray(items) ? items.slice() : [];
    const n = Math.max(1, Math.min(8, Number(limit) || 4));
    let idx = 0;

    async function next() {
      while (idx < list.length) {
        const cur = list[idx++];
        try { await worker(cur); } catch (_) {}
        // Small yield to keep UI responsive.
        await sleep(0);
      }
    }

    const runners = new Array(Math.min(n, list.length)).fill(0).map(() => next());
    await Promise.all(runners);
  }

  function uniqueStudentIds(list) {
    const out = [];
    const seen = new Set();
    (Array.isArray(list) ? list : []).forEach((s) => {
      if (s && s.online === false) return;
      const id = String(s && s.id || '').trim();
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push(id);
    });
    return out;
  }

  function pickProfileByAudienceSize(nStudents) {
    const n = Math.max(0, Number(nStudents) || 0);
    // NOTE: With P2P (1 teacher -> N students), scaling to 100 viewers is bandwidth/CPU heavy.
    // These profiles reduce per-peer bitrate & encoding complexity to improve startup and latency.
    if (n <= 15) {
      return { label: 'HD (<=15)', width: 1280, height: 720, fps: 30, vMaxBitrate: 2500000, aMaxBitrate: 96000 };
    }
    if (n <= 30) {
      return { label: 'Balanced (<=30)', width: 1280, height: 720, fps: 20, vMaxBitrate: 1500000, aMaxBitrate: 80000 };
    }
    if (n <= 60) {
      return { label: 'SD (<=60)', width: 854, height: 480, fps: 15, vMaxBitrate: 900000, aMaxBitrate: 72000 };
    }
    if (n <= 90) {
      return { label: 'Low (61-90)', width: 640, height: 360, fps: 12, vMaxBitrate: 550000, aMaxBitrate: 64000 };
    }
    // ~100 viewers: reduce further to keep latency + CPU reasonable in P2P.
    return { label: 'Ultra (91+)', width: 480, height: 270, fps: 10, vMaxBitrate: 380000, aMaxBitrate: 56000 };
  }

  function getOptimizerRec(nStudents) {
    try {
      const so = window.SystemOptimizer;
      if (!so || typeof so.getRecommendations !== 'function') return null;
      const rec = so.getRecommendations();
      const ss = rec && rec.screenShare ? rec.screenShare : null;
      if (!ss || !ss.profile) return null;
      return ss;
    } catch (_) {
      return null;
    }
  }

  async function applyProfileToDisplayTrack(track, profile) {
    if (!track || !profile) return;
    try {
      if (track.applyConstraints) {
        await track.applyConstraints({
          width: { ideal: profile.width, max: Math.max(profile.width, 1920) },
          height: { ideal: profile.height, max: Math.max(profile.height, 1080) },
          frameRate: { ideal: profile.fps, max: profile.fps }
        });
      }
    } catch (_) {}

    try {
      // Helps some browsers tune encoder for screen content.
      track.contentHint = 'detail';
    } catch (_) {}
  }

  ScreenShareTeacher.mount = function mount(opts) {
    const socket = opts && opts.socket;
    if (!socket) return;

    const buttonId = (opts && opts.buttonId) || DEFAULTS.buttonId;
    const statusId = (opts && opts.statusId) || DEFAULTS.statusId;

    const btn = $(buttonId);
    const statusEl = $(statusId);

    if (!btn) {
      console.warn('[ScreenShareTeacher] Missing button:', buttonId);
      return;
    }

    const rtcConfig = (window.ScreenShareSignaling && window.ScreenShareSignaling.makeRtcConfig)
      ? window.ScreenShareSignaling.makeRtcConfig()
      : { iceServers: [] };

    let active = false;
    let starting = false;
    let displayStream = null;
    let micStream = null;

    let latestStudentIds = [];
    let currentProfile = pickProfileByAudienceSize(0);
    const pcs = new Map(); // studentId -> RTCPeerConnection

    function updateUi() {
      if (active) {
        btn.classList.remove('btn-primary');
        btn.classList.add('btn-secondary');
        setText(btn, '⏹️ Tắt chia sẻ màn hình');
        const p = currentProfile ? String(currentProfile.label || '') : '';
        const hint = p ? ` • Profile: ${p}` : '';
        setText(statusEl, `Đang chia sẻ màn hình + mic (nếu được cấp quyền).${hint}`);
      } else {
        btn.classList.remove('btn-secondary');
        btn.classList.add('btn-primary');
        setText(btn, '🖥️ Bật chia sẻ màn hình');
        setText(statusEl, 'Mic sẽ được gửi cùng khi cấp quyền.');
      }
      setBusy(btn, starting);
    }

    async function ensurePeerForStudent(studentId) {
      if (!active) return;
      const sid = String(studentId || '').trim();
      if (!sid) return;
      if (pcs.has(sid)) return;

      const pc = new RTCPeerConnection(rtcConfig);
      pcs.set(sid, pc);

      pc.onicecandidate = (ev) => {
        if (!ev || !ev.candidate) return;
        try {
          window.ScreenShareSignaling.safeEmitSignal(socket, {
            to: sid,
            type: 'candidate',
            candidate: ev.candidate
          });
        } catch (_) {}
      };

      pc.oniceconnectionstatechange = () => {
        const st = String(pc.iceConnectionState || '');
        if (st === 'failed' || st === 'closed' || st === 'disconnected') {
          // Best-effort cleanup; teacher can reconnect automatically on next studentList update.
          try { pc.close(); } catch (_) {}
          pcs.delete(sid);
        }
      };

      try {
        const videoTrack = displayStream && displayStream.getVideoTracks ? displayStream.getVideoTracks()[0] : null;
        const audioTrack = micStream && micStream.getAudioTracks ? micStream.getAudioTracks()[0] : null;
        if (videoTrack) pc.addTrack(videoTrack, displayStream);
        if (audioTrack) pc.addTrack(audioTrack, micStream);
      } catch (e) {
        console.warn('[ScreenShareTeacher] addTrack failed', e);
      }

      // Tune sender parameters to reduce latency & CPU spikes.
      try {
        const senders = pc.getSenders ? pc.getSenders() : [];
        const vSender = senders.find((s) => s && s.track && s.track.kind === 'video');
        if (vSender && vSender.getParameters && vSender.setParameters) {
          const p = vSender.getParameters() || {};
          if (!Array.isArray(p.encodings) || !p.encodings.length) p.encodings = [{}];
          const prof = currentProfile || pickProfileByAudienceSize(latestStudentIds.length);
          p.encodings[0].maxBitrate = Number(prof.vMaxBitrate) || 900000;
          p.encodings[0].maxFramerate = Number(prof.fps) || 15;
          p.degradationPreference = 'maintain-framerate';
          await vSender.setParameters(p);
        }

        const aSender = senders.find((s) => s && s.track && s.track.kind === 'audio');
        if (aSender && aSender.getParameters && aSender.setParameters) {
          const p = aSender.getParameters() || {};
          if (!Array.isArray(p.encodings) || !p.encodings.length) p.encodings = [{}];
          const prof = currentProfile || pickProfileByAudienceSize(latestStudentIds.length);
          p.encodings[0].maxBitrate = Number(prof.aMaxBitrate) || 72000;
          await aSender.setParameters(p);
        }
      } catch (_) {
        // Best-effort; some browsers restrict setParameters.
      }

      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: false,
          offerToReceiveVideo: false
        });
        await pc.setLocalDescription(offer);
        window.ScreenShareSignaling.safeEmitSignal(socket, {
          to: sid,
          type: 'offer',
          sdp: pc.localDescription
        });
      } catch (e) {
        console.warn('[ScreenShareTeacher] offer failed', e);
        try { pc.close(); } catch (_) {}
        pcs.delete(sid);
      }
    }

    async function connectAllStudents() {
      const ids = latestStudentIds.slice();
      const n = ids.length;
      const opt = getOptimizerRec(n);
      const conc = opt && Number.isFinite(Number(opt.concurrency)) ? Number(opt.concurrency) : ((n >= 60) ? 6 : 4);
      await runWithConcurrency(ids, conc, ensurePeerForStudent);
    }

    function closeAllPeers() {
      for (const pc of pcs.values()) {
        try { pc.close(); } catch (_) {}
      }
      pcs.clear();
    }

    async function startShare() {
      if (active || starting) return;
      starting = true;
      updateUi();

      try {
        if (!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)) {
          throw new Error('Trình duyệt không hỗ trợ getDisplayMedia');
        }

        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            // Will be refined by applyProfileToDisplayTrack() based on class size.
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 },
            frameRate: { ideal: 30, max: 30 }
          },
          audio: false
        });

        // Apply an adaptive profile based on the current online student count.
        try {
          const vt = displayStream.getVideoTracks ? displayStream.getVideoTracks()[0] : null;
          const opt = getOptimizerRec(latestStudentIds.length);
          currentProfile = opt && opt.profile ? opt.profile : pickProfileByAudienceSize(latestStudentIds.length);
          await applyProfileToDisplayTrack(vt, currentProfile);
        } catch (_) {}

        // Auto-stop when user clicks "Stop sharing" from browser UI.
        try {
          const vt = displayStream.getVideoTracks ? displayStream.getVideoTracks()[0] : null;
          if (vt) {
            vt.addEventListener('ended', () => {
              try { stopShare(); } catch (_) {}
            });
          }
        } catch (_) {}

        try {
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            micStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
              },
              video: false
            });
          }
        } catch (e) {
          // Mic permission denied -> continue video-only.
          micStream = null;
          console.warn('[ScreenShareTeacher] mic unavailable:', e);
        }

        active = true;
        try { socket.emit('screenShareStart', { ts: Date.now() }); } catch (_) {}

        await connectAllStudents();
      } catch (e) {
        console.warn('[ScreenShareTeacher] start failed', e);
        active = false;
        stopTracks(displayStream);
        stopTracks(micStream);
        displayStream = null;
        micStream = null;
        closeAllPeers();
      } finally {
        starting = false;
        updateUi();
      }
    }

    function stopShare() {
      if (!active && !starting) return;
      starting = false;
      active = false;
      try { socket.emit('screenShareStop', { ts: Date.now() }); } catch (_) {}
      closeAllPeers();
      stopTracks(displayStream);
      stopTracks(micStream);
      displayStream = null;
      micStream = null;
      updateUi();
    }

    btn.addEventListener('click', () => {
      if (active) stopShare();
      else startShare();
    });

    // Keep an up-to-date student socket-id list.
    socket.on('studentList', (list) => {
      try {
        latestStudentIds = uniqueStudentIds(list).filter((id) => id && id !== socket.id);

        // Update profile when class size changes meaningfully.
        const opt = getOptimizerRec(latestStudentIds.length);
        const nextProfile = opt && opt.profile ? opt.profile : pickProfileByAudienceSize(latestStudentIds.length);
        if (!currentProfile || nextProfile.label !== currentProfile.label) {
          currentProfile = nextProfile;
          if (active && displayStream) {
            const vt = displayStream.getVideoTracks ? displayStream.getVideoTracks()[0] : null;
            applyProfileToDisplayTrack(vt, currentProfile);
            updateUi();
          }
        }

        if (active) {
          // Connect to newly joined students.
          connectAllStudents();
        }
      } catch (_) {}
    });

    // React to manual tier changes (without waiting for studentList)
    try {
      const so = window.SystemOptimizer;
      if (so && typeof so.onChange === 'function') {
        so.onChange(() => {
          try {
            const opt = getOptimizerRec(latestStudentIds.length);
            const nextProfile = opt && opt.profile ? opt.profile : pickProfileByAudienceSize(latestStudentIds.length);
            if (!currentProfile || nextProfile.label !== currentProfile.label) {
              currentProfile = nextProfile;
              if (active && displayStream) {
                const vt = displayStream.getVideoTracks ? displayStream.getVideoTracks()[0] : null;
                applyProfileToDisplayTrack(vt, currentProfile);
              }
              updateUi();
            }
          } catch (_) {}
        });
      }
    } catch (_) {}

    // Handle signaling from students.
    socket.on('screenShareSignal', async (msg) => {
      try {
        const from = String(msg && msg.from || '').trim();
        const type = String(msg && msg.type || '').trim();
        if (!from || !type) return;
        const pc = pcs.get(from);
        if (!pc) return;

        if (type === 'answer' && msg.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          return;
        }
        if (type === 'candidate' && msg.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          return;
        }
      } catch (e) {
        console.warn('[ScreenShareTeacher] signal handling failed', e);
      }
    });

    // If server says sharing must stop (e.g. teacher disconnected elsewhere)
    socket.on('screenShareState', (st) => {
      try {
        if (st && st.active === false && active) stopShare();
      } catch (_) {}
    });

    // Stop on page unload.
    window.addEventListener('beforeunload', () => {
      try { stopShare(); } catch (_) {}
    });

    updateUi();
  };

  window.ScreenShareTeacher = ScreenShareTeacher;
})();
