(function () {
  'use strict';

  function normalizeUrlInput(url) {
    return String(url || '').trim();
  }

  function isHttpUrl(url) {
    const s = normalizeUrlInput(url);
    return /^https?:\/\//i.test(s);
  }

  function isVideoUrl(url) {
    const u = normalizeUrlInput(url).toLowerCase();
    if (!u) return false;
    if (u.includes('youtube.com/') || u.includes('youtu.be/')) return true;
    if (/\.(mp4|webm|ogg|mov|m3u8)(\?|#|$)/i.test(u)) return true;
    return false;
  }

  function extractYouTubeId(url) {
    const s = normalizeUrlInput(url);
    return s.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/)?.[1] || '';
  }

  function isLocalAssetUrl(url) {
    const s = normalizeUrlInput(url);
    return s.startsWith('/') || s.startsWith('data/');
  }

  function normalizeRuntimeUrl(url) {
    const s0 = normalizeUrlInput(url);
    if (!s0) return '';

    if (isHttpUrl(s0)) return s0;

    // Normalize Windows paths to web paths
    const s = s0.replace(/\\/g, '/');

    // Already absolute (site-root)
    if (s.startsWith('/')) return s;

    // Common relative forms
    if (s.startsWith('./data/')) return '/' + s.slice(2);
    if (s.startsWith('data/')) return '/' + s;

    // Extract anything under a /data/ segment (works for E:/.../data/... too)
    const lower = s.toLowerCase();
    const idx = lower.indexOf('/data/');
    if (idx >= 0) return '/data/' + s.slice(idx + '/data/'.length);

    // Legacy path hint
    const match = s.match(/appcode\/data\/(.+)$/i);
    if (match) return '/data/' + match[1];

    // If it's just a filename, assume it lives under /data/
    if (!s.includes('/')) return '/data/' + s;

    return s;
  }

  function isPublicHttpUrl(url) {
    const s = normalizeUrlInput(url);
    if (!isHttpUrl(s)) return false;
    return !/^(https?:\/\/)(localhost|127\.0\.0\.1)(:|\/|$)/i.test(s);
  }

  window.MediaUtils = {
    normalizeUrlInput,
    isHttpUrl,
    isVideoUrl,
    extractYouTubeId,
    isLocalAssetUrl,
    normalizeRuntimeUrl,
    isPublicHttpUrl
  };
})();
