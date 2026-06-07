(function () {
  'use strict';

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function safeInt(n, fallback) {
    const v = Number(n);
    return Number.isFinite(v) ? Math.round(v) : fallback;
  }

  async function decodeToImageBitmap(blob) {
    const b = blob instanceof Blob ? blob : null;
    if (!b) throw new Error('Invalid blob');
    try {
      return await createImageBitmap(b);
    } catch (_) {
      // Fallback via <img>
      const url = URL.createObjectURL(b);
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => reject(new Error('Cannot decode image'));
          im.src = url;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return await createImageBitmap(c);
      } finally {
        try { URL.revokeObjectURL(url); } catch {}
      }
    }
  }

  function makeOverlay() {
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.zIndex = '99999';
    overlay.style.background = 'rgba(0,0,0,0.75)';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'column';
    overlay.style.gap = '10px';
    overlay.style.padding = '12px';

    const top = document.createElement('div');
    top.style.display = 'flex';
    top.style.alignItems = 'center';
    top.style.justifyContent = 'space-between';
    top.style.gap = '10px';

    const left = document.createElement('div');
    left.style.display = 'flex';
    left.style.alignItems = 'center';
    left.style.gap = '10px';

    const title = document.createElement('div');
    title.textContent = 'Cắt ảnh';
    title.style.color = '#fff';
    title.style.fontWeight = '800';
    title.style.fontSize = '14px';

    const modeWrap = document.createElement('div');
    modeWrap.style.display = 'flex';
    modeWrap.style.gap = '6px';

    function mkChip(label) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.height = '30px';
      b.style.padding = '0 10px';
      b.style.borderRadius = '999px';
      b.style.border = '1px solid rgba(255,255,255,0.20)';
      b.style.background = 'rgba(255,255,255,0.10)';
      b.style.color = '#fff';
      b.style.fontWeight = '700';
      b.style.cursor = 'pointer';
      return b;
    }

    const rectChip = mkChip('Cắt khung');
    const lassoChip = mkChip('Cắt tự do');
    const polyChip = mkChip('Cắt đa giác');
    modeWrap.appendChild(rectChip);
    modeWrap.appendChild(lassoChip);
    modeWrap.appendChild(polyChip);

    left.appendChild(title);
    left.appendChild(modeWrap);

    const btns = document.createElement('div');
    btns.style.display = 'flex';
    btns.style.gap = '8px';

    function mkBtn(label) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.height = '34px';
      b.style.padding = '0 12px';
      b.style.borderRadius = '10px';
      b.style.border = '1px solid rgba(255,255,255,0.25)';
      b.style.background = 'rgba(255,255,255,0.12)';
      b.style.color = '#fff';
      b.style.fontWeight = '700';
      b.style.cursor = 'pointer';
      return b;
    }

    const resetBtn = mkBtn('Vẽ lại');
    const cancelBtn = mkBtn('Hủy');
    const okBtn = mkBtn('Cắt');
    okBtn.style.background = 'rgba(34,197,94,0.22)';
    okBtn.style.borderColor = 'rgba(34,197,94,0.35)';

    btns.appendChild(resetBtn);
    btns.appendChild(cancelBtn);
    btns.appendChild(okBtn);

    top.appendChild(left);
    top.appendChild(btns);

    const center = document.createElement('div');
    center.style.flex = '1 1 auto';
    center.style.minHeight = '0';
    center.style.display = 'flex';
    center.style.alignItems = 'center';
    center.style.justifyContent = 'center';

    const canvas = document.createElement('canvas');
    canvas.style.maxWidth = '100%';
    canvas.style.maxHeight = '100%';
    canvas.style.background = 'rgba(255,255,255,0.04)';
    canvas.style.borderRadius = '12px';

    center.appendChild(canvas);
    overlay.appendChild(top);
    overlay.appendChild(center);

    return { overlay, canvas, okBtn, cancelBtn, resetBtn, rectChip, lassoChip, polyChip };
  }

  function getCanvasFit(imageW, imageH, canvasW, canvasH) {
    const scale = Math.min(canvasW / imageW, canvasH / imageH);
    const dw = imageW * scale;
    const dh = imageH * scale;
    const dx = (canvasW - dw) / 2;
    const dy = (canvasH - dh) / 2;
    return { scale, dx, dy, dw, dh };
  }

  function drawCropUI(ctx2d, bmp, canvas, crop, hoverHandle) {
    const cw = canvas.width;
    const ch = canvas.height;
    ctx2d.clearRect(0, 0, cw, ch);

    const fit = getCanvasFit(bmp.width, bmp.height, cw, ch);
    ctx2d.drawImage(bmp, fit.dx, fit.dy, fit.dw, fit.dh);

    // Convert crop rect (image space) -> canvas space
    const rx = fit.dx + crop.x * fit.scale;
    const ry = fit.dy + crop.y * fit.scale;
    const rw = crop.w * fit.scale;
    const rh = crop.h * fit.scale;

    // Dark overlay outside crop
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(0,0,0,0.55)';
    ctx2d.beginPath();
    ctx2d.rect(0, 0, cw, ch);
    ctx2d.rect(rx, ry, rw, rh);
    ctx2d.fill('evenodd');
    ctx2d.restore();

    // Crop border
    ctx2d.save();
    ctx2d.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    ctx2d.restore();

    // Handles
    const hs = 10;
    const handles = [
      { id: 'nw', x: rx, y: ry },
      { id: 'ne', x: rx + rw, y: ry },
      { id: 'sw', x: rx, y: ry + rh },
      { id: 'se', x: rx + rw, y: ry + rh }
    ];

    ctx2d.save();
    handles.forEach((h) => {
      const active = hoverHandle && hoverHandle === h.id;
      ctx2d.fillStyle = active ? 'rgba(34,197,94,0.95)' : 'rgba(255,255,255,0.95)';
      ctx2d.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.rect(h.x - hs / 2, h.y - hs / 2, hs, hs);
      ctx2d.fill();
      ctx2d.stroke();
    });
    ctx2d.restore();

    // Guide text
    ctx2d.save();
    ctx2d.fillStyle = 'rgba(255,255,255,0.9)';
    ctx2d.font = '12px Segoe UI, Arial, sans-serif';
    ctx2d.fillText('Kéo để di chuyển; kéo góc để thay đổi khung cắt', 12, 18);
    ctx2d.restore();
  }

  function hitTestHandle(canvasX, canvasY, bmp, canvas, crop) {
    const fit = getCanvasFit(bmp.width, bmp.height, canvas.width, canvas.height);
    const rx = fit.dx + crop.x * fit.scale;
    const ry = fit.dy + crop.y * fit.scale;
    const rw = crop.w * fit.scale;
    const rh = crop.h * fit.scale;

    const hs = 14;
    const pts = [
      { id: 'nw', x: rx, y: ry },
      { id: 'ne', x: rx + rw, y: ry },
      { id: 'sw', x: rx, y: ry + rh },
      { id: 'se', x: rx + rw, y: ry + rh }
    ];
    for (const p of pts) {
      if (Math.abs(canvasX - p.x) <= hs && Math.abs(canvasY - p.y) <= hs) return p.id;
    }

    // inside rect?
    if (canvasX >= rx && canvasX <= rx + rw && canvasY >= ry && canvasY <= ry + rh) return 'move';
    return '';
  }

  function canvasToImageSpace(canvasX, canvasY, bmp, canvas) {
    const fit = getCanvasFit(bmp.width, bmp.height, canvas.width, canvas.height);
    const x = (canvasX - fit.dx) / fit.scale;
    const y = (canvasY - fit.dy) / fit.scale;
    return { x, y, fit };
  }

  function drawLassoUI(ctx2d, bmp, canvas, points, isDrawing) {
    const cw = canvas.width;
    const ch = canvas.height;
    ctx2d.clearRect(0, 0, cw, ch);

    const fit = getCanvasFit(bmp.width, bmp.height, cw, ch);
    ctx2d.drawImage(bmp, fit.dx, fit.dy, fit.dw, fit.dh);

    ctx2d.save();
    ctx2d.fillStyle = 'rgba(0,0,0,0.55)';
    ctx2d.fillRect(0, 0, cw, ch);

    if (points.length >= 2) {
      ctx2d.globalCompositeOperation = 'destination-out';
      ctx2d.beginPath();
      ctx2d.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx2d.lineTo(points[i].x, points[i].y);
      if (!isDrawing) ctx2d.closePath();
      ctx2d.fill();
      ctx2d.globalCompositeOperation = 'source-over';

      ctx2d.strokeStyle = 'rgba(34,197,94,0.95)';
      ctx2d.lineWidth = 3;
      ctx2d.beginPath();
      ctx2d.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx2d.lineTo(points[i].x, points[i].y);
      if (!isDrawing) ctx2d.closePath();
      ctx2d.stroke();
    }
    ctx2d.restore();

    ctx2d.save();
    ctx2d.fillStyle = 'rgba(255,255,255,0.9)';
    ctx2d.font = '12px Segoe UI, Arial, sans-serif';
    ctx2d.fillText('Cắt tự do: giữ chuột và vẽ đường bao quanh vùng cần giữ', 12, 18);
    ctx2d.restore();
  }

  function drawPolyUI(ctx2d, bmp, canvas, points, hover) {
    const cw = canvas.width;
    const ch = canvas.height;
    ctx2d.clearRect(0, 0, cw, ch);

    const fit = getCanvasFit(bmp.width, bmp.height, cw, ch);
    ctx2d.drawImage(bmp, fit.dx, fit.dy, fit.dw, fit.dh);

    ctx2d.save();
    ctx2d.fillStyle = 'rgba(0,0,0,0.55)';
    ctx2d.fillRect(0, 0, cw, ch);

    if (points.length >= 2) {
      ctx2d.globalCompositeOperation = 'destination-out';
      ctx2d.beginPath();
      ctx2d.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx2d.lineTo(points[i].x, points[i].y);
      if (hover && Number.isFinite(hover.x) && Number.isFinite(hover.y)) ctx2d.lineTo(hover.x, hover.y);
      ctx2d.closePath();
      ctx2d.fill();
      ctx2d.globalCompositeOperation = 'source-over';
    }

    // Stroke + points
    ctx2d.strokeStyle = 'rgba(34,197,94,0.95)';
    ctx2d.lineWidth = 3;
    if (points.length) {
      ctx2d.beginPath();
      ctx2d.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx2d.lineTo(points[i].x, points[i].y);
      if (hover && Number.isFinite(hover.x) && Number.isFinite(hover.y)) ctx2d.lineTo(hover.x, hover.y);
      ctx2d.stroke();

      for (const p of points) {
        ctx2d.fillStyle = 'rgba(255,255,255,0.95)';
        ctx2d.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
      }
    }

    ctx2d.restore();

    ctx2d.save();
    ctx2d.fillStyle = 'rgba(255,255,255,0.9)';
    ctx2d.font = '12px Segoe UI, Arial, sans-serif';
    ctx2d.fillText('Cắt đa giác: click để thêm điểm, Enter để đóng đường', 12, 18);
    ctx2d.restore();
  }

  async function cutoutByPath(bmp, canvasPoints, canvas, options) {
    if (!canvasPoints || canvasPoints.length < 3) return null;

    const opts = (options && typeof options === 'object') ? options : {};

    const fit = getCanvasFit(bmp.width, bmp.height, canvas.width, canvas.height);
    const pts = canvasPoints
      .map((p) => ({
        x: clamp((p.x - fit.dx) / fit.scale, 0, bmp.width),
        y: clamp((p.y - fit.dy) / fit.scale, 0, bmp.height)
      }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

    if (pts.length < 3) return null;

    let minX = pts[0].x, minY = pts[0].y, maxX = pts[0].x, maxY = pts[0].y;
    for (let i = 1; i < pts.length; i++) {
      minX = Math.min(minX, pts[i].x);
      minY = Math.min(minY, pts[i].y);
      maxX = Math.max(maxX, pts[i].x);
      maxY = Math.max(maxY, pts[i].y);
    }

    const pad = clamp(safeInt(opts.padding, 2), 0, 200);
    const feather = clamp(safeInt(opts.feather, 2), 0, 16);
    const bx = Math.floor(clamp(minX - pad, 0, bmp.width - 1));
    const by = Math.floor(clamp(minY - pad, 0, bmp.height - 1));
    const bw = Math.ceil(clamp(maxX - minX + pad * 2, 1, bmp.width - bx));
    const bh = Math.ceil(clamp(maxY - minY + pad * 2, 1, bmp.height - by));

    const out = document.createElement('canvas');
    out.width = bw;
    out.height = bh;
    const octx = out.getContext('2d');
    octx.clearRect(0, 0, bw, bh);
    octx.drawImage(bmp, bx, by, bw, bh, 0, 0, bw, bh);

    const mask = document.createElement('canvas');
    mask.width = bw;
    mask.height = bh;
    const mctx = mask.getContext('2d');
    mctx.clearRect(0, 0, bw, bh);
    mctx.fillStyle = '#fff';
    mctx.beginPath();
    mctx.moveTo(pts[0].x - bx, pts[0].y - by);
    for (let i = 1; i < pts.length; i++) mctx.lineTo(pts[i].x - bx, pts[i].y - by);
    mctx.closePath();
    mctx.fill();

    let maskToUse = mask;
    if (feather > 0) {
      const blur = document.createElement('canvas');
      blur.width = bw;
      blur.height = bh;
      const bctx = blur.getContext('2d');
      bctx.clearRect(0, 0, bw, bh);
      bctx.filter = `blur(${feather}px)`;
      bctx.drawImage(mask, 0, 0);
      bctx.filter = 'none';
      maskToUse = blur;
    }

    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(maskToUse, 0, 0);
    octx.globalCompositeOperation = 'source-over';

    const outBlob = await new Promise((resolve) => out.toBlob((bb) => resolve(bb), 'image/png'));
    return outBlob || null;
  }

  async function cropImageBlobInteractive(blob, options) {
    const bmp = await decodeToImageBitmap(blob);

    const { overlay, canvas, okBtn, cancelBtn, resetBtn, rectChip, lassoChip, polyChip } = makeOverlay();
    document.body.appendChild(overlay);

    // size canvas to viewport (with some padding already in overlay)
    const resizeCanvas = () => {
      const r = canvas.getBoundingClientRect();
      const w = Math.max(320, Math.floor(r.width));
      const h = Math.max(240, Math.floor(r.height));
      canvas.width = w;
      canvas.height = h;
    };

    // Initial crop (image space)
    const pad = 0.08;
    let crop = {
      x: Math.round(bmp.width * pad),
      y: Math.round(bmp.height * pad),
      w: Math.round(bmp.width * (1 - pad * 2)),
      h: Math.round(bmp.height * (1 - pad * 2))
    };

    let mode = 'rect';
    let lassoPoints = [];
    let lassoDrawing = false;
    let polyPoints = [];
    let polyHover = null;

    const opts = (options && typeof options === 'object') ? options : {};
    if (Number.isFinite(Number(opts.x)) && Number.isFinite(Number(opts.y)) && Number.isFinite(Number(opts.w)) && Number.isFinite(Number(opts.h))) {
      crop = {
        x: clamp(Number(opts.x) || 0, 0, bmp.width - 1),
        y: clamp(Number(opts.y) || 0, 0, bmp.height - 1),
        w: clamp(Number(opts.w) || bmp.width, 1, bmp.width),
        h: clamp(Number(opts.h) || bmp.height, 1, bmp.height)
      };
    }

    let dragging = false;
    let dragMode = '';
    let hover = '';
    let start = { x: 0, y: 0 };
    let startCrop = { x: crop.x, y: crop.y, w: crop.w, h: crop.h };

    const ctx2d = canvas.getContext('2d');

    function setMode(nextMode) {
      const nm = String(nextMode || 'rect');
      mode = (nm === 'lasso' || nm === 'poly') ? nm : 'rect';
      const activeBg = 'rgba(34,197,94,0.22)';
      const inactiveBg = 'rgba(255,255,255,0.10)';
      rectChip.style.background = (mode === 'rect') ? activeBg : inactiveBg;
      lassoChip.style.background = (mode === 'lasso') ? ('' + activeBg) : inactiveBg;
      polyChip.style.background = (mode === 'poly') ? ('' + activeBg) : inactiveBg;
      rectChip.style.borderColor = (mode === 'rect') ? 'rgba(34,197,94,0.35)' : 'rgba(255,255,255,0.20)';
      lassoChip.style.borderColor = (mode === 'lasso') ? 'rgba(34,197,94,0.35)' : 'rgba(255,255,255,0.20)';
      polyChip.style.borderColor = (mode === 'poly') ? 'rgba(34,197,94,0.35)' : 'rgba(255,255,255,0.20)';
      rectChip.style.opacity = (mode === 'rect') ? '1' : '0.9';
      lassoChip.style.opacity = (mode === 'lasso') ? '1' : '0.9';
      polyChip.style.opacity = (mode === 'poly') ? '1' : '0.9';

      // Reset transient state when switching mode
      lassoDrawing = false;
      polyHover = null;
      render();
    }

    const render = () => {
      resizeCanvas();
      if (mode === 'lasso') {
        drawLassoUI(ctx2d, bmp, canvas, lassoPoints, lassoDrawing);
      } else if (mode === 'poly') {
        drawPolyUI(ctx2d, bmp, canvas, polyPoints, polyHover);
      } else {
        drawCropUI(ctx2d, bmp, canvas, crop, hover);
      }
    };

    const onPointerMove = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const cx = (ev.clientX - rect.left) * (canvas.width / rect.width);
      const cy = (ev.clientY - rect.top) * (canvas.height / rect.height);

      if (mode === 'lasso') {
        if (lassoDrawing) {
          const last = lassoPoints[lassoPoints.length - 1];
          const dx = last ? (cx - last.x) : 999;
          const dy = last ? (cy - last.y) : 999;
          if (!last || (dx * dx + dy * dy) >= 16) {
            lassoPoints.push({ x: cx, y: cy });
          }
          drawLassoUI(ctx2d, bmp, canvas, lassoPoints, true);
        }
        return;
      }

      if (mode === 'poly') {
        polyHover = { x: cx, y: cy };
        drawPolyUI(ctx2d, bmp, canvas, polyPoints, polyHover);
        return;
      }

      if (!dragging) {
        hover = hitTestHandle(cx, cy, bmp, canvas, crop);
        canvas.style.cursor = (hover === 'move') ? 'move' : (hover ? 'nwse-resize' : 'default');
        drawCropUI(ctx2d, bmp, canvas, crop, hover);
        return;
      }

      const imgPos = canvasToImageSpace(cx, cy, bmp, canvas);
      const ix = clamp(imgPos.x, 0, bmp.width);
      const iy = clamp(imgPos.y, 0, bmp.height);

      const dx = ix - start.x;
      const dy = iy - start.y;

      const minSize = 16;

      if (dragMode === 'move') {
        crop.x = clamp(startCrop.x + dx, 0, bmp.width - crop.w);
        crop.y = clamp(startCrop.y + dy, 0, bmp.height - crop.h);
      } else {
        const c = { ...startCrop };
        if (dragMode === 'nw') {
          const nx = clamp(c.x + dx, 0, c.x + c.w - minSize);
          const ny = clamp(c.y + dy, 0, c.y + c.h - minSize);
          crop.w = clamp(c.w + (c.x - nx), minSize, bmp.width);
          crop.h = clamp(c.h + (c.y - ny), minSize, bmp.height);
          crop.x = nx;
          crop.y = ny;
        } else if (dragMode === 'ne') {
          const ny = clamp(c.y + dy, 0, c.y + c.h - minSize);
          const nw = clamp(c.w + dx, minSize, bmp.width - c.x);
          crop.w = nw;
          crop.h = clamp(c.h + (c.y - ny), minSize, bmp.height);
          crop.y = ny;
          crop.x = c.x;
        } else if (dragMode === 'sw') {
          const nx = clamp(c.x + dx, 0, c.x + c.w - minSize);
          const nh = clamp(c.h + dy, minSize, bmp.height - c.y);
          crop.w = clamp(c.w + (c.x - nx), minSize, bmp.width);
          crop.h = nh;
          crop.x = nx;
          crop.y = c.y;
        } else if (dragMode === 'se') {
          crop.w = clamp(c.w + dx, minSize, bmp.width - c.x);
          crop.h = clamp(c.h + dy, minSize, bmp.height - c.y);
          crop.x = c.x;
          crop.y = c.y;
        }

        // Clamp inside bounds
        crop.x = clamp(crop.x, 0, bmp.width - crop.w);
        crop.y = clamp(crop.y, 0, bmp.height - crop.h);
      }

      drawCropUI(ctx2d, bmp, canvas, crop, dragMode);
    };

    const onPointerDown = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const cx = (ev.clientX - rect.left) * (canvas.width / rect.width);
      const cy = (ev.clientY - rect.top) * (canvas.height / rect.height);

      if (mode === 'lasso') {
        lassoDrawing = true;
        lassoPoints = [{ x: cx, y: cy }];
        try { canvas.setPointerCapture(ev.pointerId); } catch {}
        ev.preventDefault();
        return;
      }

      if (mode === 'poly') {
        // Click to add points; close when clicking near the first point.
        const p = { x: cx, y: cy };
        if (polyPoints.length >= 3) {
          const f = polyPoints[0];
          const dx = p.x - f.x;
          const dy = p.y - f.y;
          if ((dx * dx + dy * dy) <= 144) {
            // close: just redraw without hover
            polyHover = null;
            drawPolyUI(ctx2d, bmp, canvas, polyPoints, null);
            ev.preventDefault();
            return;
          }
        }
        polyPoints.push(p);
        polyHover = p;
        drawPolyUI(ctx2d, bmp, canvas, polyPoints, polyHover);
        ev.preventDefault();
        return;
      }

      const hit = hitTestHandle(cx, cy, bmp, canvas, crop);
      if (!hit) return;
      dragging = true;
      dragMode = hit;
      const imgPos = canvasToImageSpace(cx, cy, bmp, canvas);
      start = { x: clamp(imgPos.x, 0, bmp.width), y: clamp(imgPos.y, 0, bmp.height) };
      startCrop = { x: crop.x, y: crop.y, w: crop.w, h: crop.h };
      try { canvas.setPointerCapture(ev.pointerId); } catch {}
      ev.preventDefault();
    };

    const onPointerUp = (ev) => {
      if (mode === 'lasso') {
        lassoDrawing = false;
        try { canvas.releasePointerCapture(ev.pointerId); } catch {}
        drawLassoUI(ctx2d, bmp, canvas, lassoPoints, false);
        return;
      }
      dragging = false;
      dragMode = '';
      try { canvas.releasePointerCapture(ev.pointerId); } catch {}
    };

    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        cleanup(null);
      } else if (mode === 'poly') {
        if (ev.key === 'Enter') {
          polyHover = null;
          drawPolyUI(ctx2d, bmp, canvas, polyPoints, null);
        } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
          if (polyPoints.length) {
            polyPoints.pop();
            polyHover = null;
            drawPolyUI(ctx2d, bmp, canvas, polyPoints, null);
            try { ev.preventDefault(); } catch {}
          }
        }
      }
    };

    let finished = false;
    const cleanup = (result) => {
      if (finished) return;
      finished = true;
      try { window.removeEventListener('resize', render); } catch {}
      try { document.removeEventListener('keydown', onKey, true); } catch {}
      try { overlay.remove(); } catch {}
      resolver(result);
    };

    let resolver;
    const p = new Promise((resolve) => { resolver = resolve; });

    okBtn.addEventListener('click', async () => {
      try {
        if (mode === 'lasso') {
          const outBlob = await cutoutByPath(bmp, lassoPoints, canvas, { padding: 2, feather: 2 });
          cleanup(outBlob);
          return;
        }

        if (mode === 'poly') {
          const outBlob = await cutoutByPath(bmp, polyPoints, canvas, { padding: 2, feather: 0 });
          cleanup(outBlob);
          return;
        }

        const x = Math.round(clamp(crop.x, 0, bmp.width - 1));
        const y = Math.round(clamp(crop.y, 0, bmp.height - 1));
        const w = Math.round(clamp(crop.w, 1, bmp.width - x));
        const h = Math.round(clamp(crop.h, 1, bmp.height - y));

        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        const octx = out.getContext('2d');
        octx.drawImage(bmp, x, y, w, h, 0, 0, w, h);

        const outBlob = await new Promise((resolve) => out.toBlob((bb) => resolve(bb), 'image/png'));
        if (!outBlob) throw new Error('Cannot encode PNG');
        cleanup(outBlob);
      } catch (e) {
        console.error(e);
        cleanup(null);
      }
    });

    cancelBtn.addEventListener('click', () => cleanup(null));

    resetBtn.addEventListener('click', () => {
      if (mode === 'lasso') {
        lassoPoints = [];
        lassoDrawing = false;
      } else if (mode === 'poly') {
        polyPoints = [];
        polyHover = null;
      } else {
        crop = {
          x: Math.round(bmp.width * pad),
          y: Math.round(bmp.height * pad),
          w: Math.round(bmp.width * (1 - pad * 2)),
          h: Math.round(bmp.height * (1 - pad * 2))
        };
      }
      render();
    });

    rectChip.addEventListener('click', () => setMode('rect'));
    lassoChip.addEventListener('click', () => setMode('lasso'));
    polyChip.addEventListener('click', () => setMode('poly'));

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', render);
    document.addEventListener('keydown', onKey, true);

    setMode('rect');
    return await p;
  }

  window.MediaImageCrop = {
    cropImageBlobInteractive
  };
})();
