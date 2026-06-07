/* ScreenShareSignaling - shared helper (Socket.IO relay + RTC config)
 * Loaded in both teacher.html and student.html.
 */

(function () {
  const ScreenShareSignaling = {};

  function makeRtcConfig() {
    // Works well in LAN; STUN helps in some NAT cases.
    return {
      iceServers: [
        { urls: ['stun:stun.l.google.com:19302'] }
      ],
      // Speeds up initial connection establishment (best-effort, browser may ignore)
      iceCandidatePoolSize: 4
    };
  }

  function clampType(t) {
    const s = String(t || '').trim();
    if (s === 'offer' || s === 'answer' || s === 'candidate') return s;
    return '';
  }

  function safeEmitSignal(socket, payload) {
    if (!socket || typeof socket.emit !== 'function') return;
    const type = clampType(payload && payload.type);
    if (!type) return;
    const out = {
      to: payload && payload.to ? String(payload.to) : undefined,
      type
    };
    if (type === 'offer' || type === 'answer') out.sdp = payload && payload.sdp ? payload.sdp : null;
    if (type === 'candidate') out.candidate = payload && payload.candidate ? payload.candidate : null;
    try { socket.emit('screenShareSignal', out); } catch (_) {}
  }

  ScreenShareSignaling.makeRtcConfig = makeRtcConfig;
  ScreenShareSignaling.safeEmitSignal = safeEmitSignal;

  window.ScreenShareSignaling = ScreenShareSignaling;
})();
