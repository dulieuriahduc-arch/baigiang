(function () {
  'use strict';

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function safeInt(n, fallback) {
    const v = Number(n);
    return Number.isFinite(v) ? Math.round(v) : fallback;
  }

  function boxBlurAlpha(alpha, w, h, radius) {
    const r = Math.max(0, safeInt(radius, 0));
    if (r <= 0) return alpha;

    const tmp = new Uint16Array(w * h);
    const out = new Uint8ClampedArray(w * h);

    // Horizontal pass
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let x = -r; x <= r; x++) {
        const xi = clamp(x, 0, w - 1);
        sum += alpha[row + xi];
      }
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum;
        const xOut = x - r;
        const xIn = x + r + 1;
        if (xOut >= 0) sum -= alpha[row + xOut];
        if (xIn < w) sum += alpha[row + xIn];
      }
    }

    // Vertical pass
    const denom = (r * 2 + 1) * (r * 2 + 1);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) {
        const yi = clamp(y, 0, h - 1);
        sum += tmp[yi * w + x];
      }
      for (let y = 0; y < h; y++) {
        out[y * w + x] = clamp(Math.round(sum / denom), 0, 255);
        const yOut = y - r;
        const yIn = y + r + 1;
        if (yOut >= 0) sum -= tmp[yOut * w + x];
        if (yIn < h) sum += tmp[yIn * w + x];
      }
    }

    return out;
  }

  function colorDistSq(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return dr * dr + dg * dg + db * db;
  }

  function computeEdgeReferenceStats(imgData, w, h, edgeSample) {
    const data = imgData.data;
    const b = clamp(safeInt(edgeSample, Math.max(2, Math.floor(Math.min(w, h) * 0.02))), 1, Math.floor(Math.min(w, h) / 4));

    let sr = 0, sg = 0, sb = 0;
    let sr2 = 0, sg2 = 0, sb2 = 0;
    let count = 0;

    const addAt = (x, y) => {
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const bb = data[i + 2];
      sr += r; sg += g; sb += bb;
      sr2 += r * r; sg2 += g * g; sb2 += bb * bb;
      count++;
    };

    // Top + bottom bands
    for (let y = 0; y < b; y++) {
      for (let x = 0; x < w; x++) addAt(x, y);
    }
    for (let y = h - b; y < h; y++) {
      for (let x = 0; x < w; x++) addAt(x, y);
    }

    // Left + right bands (excluding corners already included)
    for (let y = b; y < h - b; y++) {
      for (let x = 0; x < b; x++) addAt(x, y);
      for (let x = w - b; x < w; x++) addAt(x, y);
    }

    if (!count) {
      return { ref: { r: 255, g: 255, b: 255 }, stdMax: 0 };
    }

    const mr = sr / count;
    const mg = sg / count;
    const mb = sb / count;
    const vr = Math.max(0, sr2 / count - mr * mr);
    const vg = Math.max(0, sg2 / count - mg * mg);
    const vb = Math.max(0, sb2 / count - mb * mb);
    const stdMax = Math.max(Math.sqrt(vr), Math.sqrt(vg), Math.sqrt(vb));

    return {
      ref: { r: Math.round(mr), g: Math.round(mg), b: Math.round(mb) },
      stdMax
    };
  }

  function computeCornerReference(data, w, h) {
    // Average a small patch near each corner, then average the 4 corners.
    const patch = Math.max(1, Math.floor(Math.min(w, h) * 0.04));
    const corners = [
      { x0: 0, y0: 0 },
      { x0: Math.max(0, w - patch), y0: 0 },
      { x0: 0, y0: Math.max(0, h - patch) },
      { x0: Math.max(0, w - patch), y0: Math.max(0, h - patch) }
    ];

    let sr = 0, sg = 0, sb = 0, count = 0;
    for (const c of corners) {
      for (let y = c.y0; y < c.y0 + patch; y++) {
        for (let x = c.x0; x < c.x0 + patch; x++) {
          const i = (y * w + x) * 4;
          sr += data[i];
          sg += data[i + 1];
          sb += data[i + 2];
          count++;
        }
      }
    }
    if (!count) return { r: 255, g: 255, b: 255 };
    return { r: Math.round(sr / count), g: Math.round(sg / count), b: Math.round(sb / count) };
  }

  function floodMaskFromEdges(imgData, w, h, ref, toleranceSq) {
    const data = imgData.data;
    const mask = new Uint8Array(w * h); // 1 = background
    const qx = new Int32Array(w * h);
    const qy = new Int32Array(w * h);
    let qh = 0, qt = 0;

    const push = (x, y) => {
      const idx = y * w + x;
      if (mask[idx]) return;
      const i = idx * 4;
      const a = data[i + 3];
      if (a === 0) {
        mask[idx] = 1;
        qx[qt] = x;
        qy[qt] = y;
        qt++;
        return;
      }
      const d2 = colorDistSq(data[i], data[i + 1], data[i + 2], ref.r, ref.g, ref.b);
      if (d2 <= toleranceSq) {
        mask[idx] = 1;
        qx[qt] = x;
        qy[qt] = y;
        qt++;
      }
    };

    // Seed edges
    for (let x = 0; x < w; x++) {
      push(x, 0);
      push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      push(0, y);
      push(w - 1, y);
    }

    // BFS
    while (qh < qt) {
      const x = qx[qh];
      const y = qy[qh];
      qh++;
      if (x > 0) push(x - 1, y);
      if (x + 1 < w) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y + 1 < h) push(x, y + 1);
    }

    return mask;
  }

  async function removeBackgroundFromImageBlob(blob, options) {
    const b = blob instanceof Blob ? blob : null;
    if (!b) throw new Error('Invalid blob');

    const opts = options && typeof options === 'object' ? options : {};
    const maxDim = clamp(Number(opts.maxDim) || 900, 256, 2400);
    const feather = clamp(safeInt(opts.feather, 2), 0, 12);
    const autoTolerance = opts.autoTolerance !== false;
    const baseTol = clamp(Number(opts.tolerance) || 42, 5, 140);
    const edgeSample = safeInt(opts.edgeSample, 0);

    // Decode
    let bmp;
    try {
      bmp = await createImageBitmap(b);
    } catch (e) {
      // Fallback for older browsers: use Image element
      const url = URL.createObjectURL(b);
      bmp = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);
            createImageBitmap(canvas).then(resolve, reject);
          } catch (err) {
            URL.revokeObjectURL(url);
            reject(err);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('Cannot decode image'));
        };
        img.src = url;
      });
    }

    const srcW = bmp.width;
    const srcH = bmp.height;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    // Work canvas (possibly downscaled)
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const wctx = work.getContext('2d', { willReadFrequently: true });
    wctx.clearRect(0, 0, w, h);
    wctx.drawImage(bmp, 0, 0, w, h);

    const imgData = wctx.getImageData(0, 0, w, h);
    const edgeStats = computeEdgeReferenceStats(imgData, w, h, edgeSample);
    const tol = clamp(Math.round(autoTolerance ? Math.max(baseTol, 10 + edgeStats.stdMax * 2.2) : baseTol), 8, 140);
    const toleranceSq = tol * tol * 3;

    const ref = edgeStats.ref;
    const mask = floodMaskFromEdges(imgData, w, h, ref, toleranceSq);

    // alpha mask (0 = bg, 255 = fg) + feathering
    let alphaMask = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) alphaMask[i] = mask[i] ? 0 : 255;
    if (feather > 0) alphaMask = boxBlurAlpha(alphaMask, w, h, feather);

    // Apply mask back onto original resolution for nicer edges.
    const outCanvas = document.createElement('canvas');
    outCanvas.width = srcW;
    outCanvas.height = srcH;
    const octx = outCanvas.getContext('2d', { willReadFrequently: true });
    octx.drawImage(bmp, 0, 0);
    const outData = octx.getImageData(0, 0, srcW, srcH);
    const data = outData.data;

    for (let y = 0; y < srcH; y++) {
      const my = Math.min(h - 1, Math.round((y / (srcH - 1 || 1)) * (h - 1)));
      for (let x = 0; x < srcW; x++) {
        const mx = Math.min(w - 1, Math.round((x / (srcW - 1 || 1)) * (w - 1)));
        const i = (y * srcW + x) * 4;
        const a = alphaMask[my * w + mx];
        data[i + 3] = Math.round((data[i + 3] * a) / 255);
      }
    }

    octx.putImageData(outData, 0, 0);

    const outBlob = await new Promise((resolve) => {
      outCanvas.toBlob((bb) => resolve(bb), 'image/png');
    });

    if (!outBlob) throw new Error('Cannot encode PNG');
    return outBlob;
  }

  window.MediaBackgroundRemove = {
    removeBackgroundFromImageBlob
  };
})();
