export function qs() {
  const out = {};
  try {
    const u = new URL(window.location.href);
    u.searchParams.forEach((v, k) => (out[k] = v));
  } catch {
    // ignore
  }
  return out;
}

export function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

export function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

export function stripHtmlToText(html) {
  try {
    const d = document.createElement('div');
    d.innerHTML = String(html || '');
    return String(d.textContent || '').replace(/\s+/g, ' ').trim();
  } catch {
    return String(html || '').replace(/\s+/g, ' ').trim();
  }
}

export function splitOptions(raw) {
  if (Array.isArray(raw)) {
    return raw.map(x => String(x || '').trim()).filter(Boolean);
  }
  const s = String(raw || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return s.split('\n').map(x => String(x || '').trim()).filter(Boolean);
}

export function postToParent(msg) {
  try {
    if (window.parent && window.parent !== window && window.parent.postMessage) {
      window.parent.postMessage(msg, window.location.origin);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function shuffleInPlace(arr, seed) {
  const a = Array.isArray(arr) ? arr : [];
  let s = Number(seed) || 1;
  function rnd() {
    // xorshift32
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    // eslint-disable-next-line no-bitwise
    return ((s >>> 0) % 10000) / 10000;
  }
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}
