/* ScreenShareStudent - receive teacher screen + mic via WebRTC
 * Depends on:
 *  - window.ScreenShareSignaling (modules/screen-share/signaling.js)
 *  - Socket.IO client instance
 */

(function () {
  const ScreenShareStudent = {};

  function getActiveSlideHost() {
    return document.querySelector('.slide.active') || null;
  }

  function ensureInSlide() {
    let wrap = document.getElementById('screenShareInSlide');
    let video = document.getElementById('screenShareVideo');

    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'screenShareInSlide';
      wrap.style.position = 'absolute';
      wrap.style.inset = '0';
      wrap.style.zIndex = '9999';
      wrap.style.display = 'none';
      wrap.style.background = 'rgba(0,0,0,0.92)';

      const inner = document.createElement('div');
      inner.style.position = 'absolute';
      inner.style.inset = '0';
      inner.style.display = 'flex';
      inner.style.alignItems = 'center';
      inner.style.justifyContent = 'center';

      video = document.createElement('video');
      video.id = 'screenShareVideo';
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.objectFit = 'contain';
      video.style.background = 'transparent';

      inner.appendChild(video);
      wrap.appendChild(inner);
    }

    const host = getActiveSlideHost();
    if (host) {
      try {
        const cs = window.getComputedStyle ? window.getComputedStyle(host) : null;
        const pos = cs ? String(cs.position || '') : '';
        if (!pos || pos === 'static') host.style.position = 'relative';
      } catch (_) {}

      if (wrap.parentNode !== host) {
        try { host.appendChild(wrap); } catch (_) {}
      }
    } else {
      if (wrap.parentNode !== document.body) {
        try { document.body.appendChild(wrap); } catch (_) {}
      }
    }

    return { wrap, video };
  }

  function relocateIntoActiveSlide() {
    try {
      const wrap = document.getElementById('screenShareInSlide');
      if (!wrap) return;
      const host = getActiveSlideHost();
      if (host && wrap.parentNode !== host) {
        try {
          const cs = window.getComputedStyle ? window.getComputedStyle(host) : null;
          const pos = cs ? String(cs.position || '') : '';
          if (!pos || pos === 'static') host.style.position = 'relative';
        } catch (_) {}
        host.appendChild(wrap);
      }
    } catch (_) {}
  }

  function hideInSlide() {
    const wrap = document.getElementById('screenShareInSlide');
    const video = document.getElementById('screenShareVideo');
    if (video) {
      try { video.srcObject = null; } catch (_) {}
    }
    if (wrap) wrap.style.display = 'none';
  }

  function showInSlide() {
    const { wrap } = ensureInSlide();
    wrap.style.display = 'block';
  }

  ScreenShareStudent.mount = function mount(opts) {
    const socket = opts && opts.socket;
    if (!socket) return;

    const rtcConfig = (window.ScreenShareSignaling && window.ScreenShareSignaling.makeRtcConfig)
      ? window.ScreenShareSignaling.makeRtcConfig()
      : { iceServers: [] };

    let pc = null;
    let active = false;
    let remoteStream = null;

    function closePeer() {
      if (pc) {
        try { pc.ontrack = null; pc.onicecandidate = null; } catch (_) {}
        try { pc.close(); } catch (_) {}
      }
      pc = null;
      remoteStream = null;
    }

    function ensurePeer(fromTeacherId) {
      if (pc) return pc;
      pc = new RTCPeerConnection(rtcConfig);

      pc.ontrack = (ev) => {
        try {
          const { video } = ensureInSlide();

          // Teacher may send screen video and mic audio as separate streams.
          // Aggregate tracks so we don't overwrite srcObject with an audio-only stream.
          if (!remoteStream) {
            try { remoteStream = new MediaStream(); } catch (_) { remoteStream = null; }
          }

          const track = ev && ev.track ? ev.track : null;
          if (remoteStream && track) {
            const existing = (remoteStream.getTracks ? remoteStream.getTracks() : []).some((t) => t && t.id === track.id);
            if (!existing) {
              try { remoteStream.addTrack(track); } catch (_) {}
            }
          }

          const fallbackStream = ev && ev.streams && ev.streams[0] ? ev.streams[0] : null;
          const finalStream = remoteStream || fallbackStream;
          if (!finalStream) return;

          // Autoplay with sound may be blocked; start muted, then unmute on first user gesture.
          video.muted = true;
          video.srcObject = finalStream;
          showInSlide();

          try { video.play && video.play(); } catch (_) {}

          const tryUnmute = async () => {
            try {
              video.muted = false;
              if (video.play) await video.play();
            } catch (_) {
              // Keep muted until next gesture.
              try { video.muted = true; } catch (_) {}
            }
          };

          // One-time: unlock audio on first click/tap anywhere.
          try {
            const handler = () => {
              tryUnmute();
              document.removeEventListener('click', handler, true);
              document.removeEventListener('touchstart', handler, true);
            };
            document.addEventListener('click', handler, true);
            document.addEventListener('touchstart', handler, true);
          } catch (_) {}
        } catch (e) {
          console.warn('[ScreenShareStudent] ontrack failed', e);
        }
      };

      pc.onicecandidate = (ev) => {
        if (!ev || !ev.candidate) return;
        try {
          window.ScreenShareSignaling.safeEmitSignal(socket, {
            to: String(fromTeacherId || ''),
            type: 'candidate',
            candidate: ev.candidate
          });
        } catch (_) {}
      };

      pc.onconnectionstatechange = () => {
        const st = String(pc.connectionState || '');
        if (st === 'failed' || st === 'closed' || st === 'disconnected') {
          // Keep overlay on until server announces stop; but release RTC resources.
          closePeer();
        }
      };

      return pc;
    }

    socket.on('screenShareState', (st) => {
      try {
        const isActive = !!(st && st.active);
        active = isActive;
        if (!isActive) {
          closePeer();
          hideInSlide();
        } else {
          // Show container even before stream arrives.
          showInSlide();
        }
      } catch (_) {}
    });

    socket.on('screenShareSignal', async (msg) => {
      try {
        const from = String(msg && msg.from || '').trim();
        const type = String(msg && msg.type || '').trim();
        if (!from || !type) return;

        if (!active && type === 'offer') {
          // Teacher started share; allow auto-enable.
          active = true;
          showInSlide();
        }

        const p = ensurePeer(from);

        if (type === 'offer' && msg.sdp) {
          await p.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await p.createAnswer();
          await p.setLocalDescription(answer);
          window.ScreenShareSignaling.safeEmitSignal(socket, {
            to: from,
            type: 'answer',
            sdp: p.localDescription
          });
          return;
        }

        if (type === 'candidate' && msg.candidate) {
          await p.addIceCandidate(new RTCIceCandidate(msg.candidate));
          return;
        }
      } catch (e) {
        console.warn('[ScreenShareStudent] signal handling failed', e);
      }
    });

    // Keep the container inside the currently active slide.
    try {
      const mo = new MutationObserver(() => relocateIntoActiveSlide());
      mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    } catch (_) {}

    // Ensure container nodes exist early (optional)
    ensureInSlide();
  };

  window.ScreenShareStudent = ScreenShareStudent;
})();
