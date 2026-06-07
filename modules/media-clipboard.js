(function () {
  'use strict';

  function guessExtensionFromMime(mime) {
    const m = String(mime || '').toLowerCase();
    if (!m) return '';
    if (m === 'image/png') return 'png';
    if (m === 'image/jpeg') return 'jpg';
    if (m === 'image/webp') return 'webp';
    if (m === 'image/gif') return 'gif';
    if (m === 'image/svg+xml') return 'svg';
    if (m === 'video/mp4') return 'mp4';
    if (m === 'video/webm') return 'webm';
    if (m === 'video/ogg') return 'ogg';
    return '';
  }

  function guessKindFromMime(mime) {
    const m = String(mime || '').toLowerCase();
    if (m.startsWith('image/')) return 'image';
    if (m.startsWith('video/')) return 'video';
    return '';
  }

  function normalizeBlobFilename(filename, kind, mime) {
    const base = String(filename || '').trim();
    const ext = guessExtensionFromMime(mime);
    const safeBase = base || `${kind || 'asset'}_${Date.now()}`;
    if (!ext) return safeBase;
    if (safeBase.toLowerCase().endsWith('.' + ext)) return safeBase;
    // If already has an extension, keep it.
    if (/\.[a-z0-9]{2,6}$/i.test(safeBase)) return safeBase;
    return `${safeBase}.${ext}`;
  }

  async function readClipboardMediaItems(pasteEvent) {
    const e = pasteEvent;
    const out = [];
    const dt = e && e.clipboardData ? e.clipboardData : null;
    if (!dt) return out;

    // Prefer ClipboardItem (modern). Some browsers also populate dt.files with the same
    // payload, which can cause duplicates if we read both.
    const items = dt.items ? Array.from(dt.items) : [];
    for (const it of items) {
      try {
        if (!it) continue;
        const mime = String(it.type || '').toLowerCase();
        const kind = guessKindFromMime(mime);
        if (!kind) continue;
        const blob = it.getAsFile ? it.getAsFile() : null;
        if (!blob) continue;
        out.push({ kind, mime, blob, filename: normalizeBlobFilename(blob.name, kind, mime) });
      } catch (_) {
        // ignore
      }
    }

    // Fallback: some browsers expose files directly.
    if (!out.length) {
      const files = dt.files ? Array.from(dt.files) : [];
      for (const f of files) {
        try {
          if (!f) continue;
          const mime = String(f.type || '').toLowerCase();
          const kind = guessKindFromMime(mime);
          if (!kind) continue;
          out.push({ kind, mime, blob: f, filename: normalizeBlobFilename(f.name, kind, mime) });
        } catch (_) {
          // ignore
        }
      }
    }

    // De-dup by stable signature (works even when browser returns distinct File objects).
    const seen = new Set();
    return out.filter((x) => {
      if (!x || !x.blob) return false;
      const b = x.blob;
      const sig = [
        String(x.kind || ''),
        String(x.mime || ''),
        String(b.type || ''),
        String(b.size || 0),
        String(b.name || ''),
        String(b.lastModified || '')
      ].join('|');
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
  }

  window.MediaClipboard = {
    readClipboardMediaItems
  };
})();
