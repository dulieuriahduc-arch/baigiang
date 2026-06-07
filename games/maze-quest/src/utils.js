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

export function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

export function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

export function safeText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStringToSeed(str) {
  const s = String(str || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function fitCanvas(canvas, ctx, maxDpr = 2) {
  const dpr = Math.max(1, Math.min(maxDpr, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  return { w: rect.width, h: rect.height, dpr };
}

export function postToParent(msg) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(msg, window.location.origin);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}
