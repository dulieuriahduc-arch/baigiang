/**
 * Visual Editor - Option Media Tools
 * Công cụ chèn hình ảnh, geometry, latex vào các đáp án
 */
(function() {
  'use strict';

  const { escapeHtml } = window.VE_Utils || { escapeHtml: s => s };

  // Zoom preview elements
  let __optThumbZoomEl = null;
  let __optGeoZoomEl = null;
  let __optLatexZoomEl = null;

  function showOptThumbZoom(slot, ev) {
    const thumb = slot.querySelector('.opt-thumb');
    if (!thumb) return;
    if (!__optThumbZoomEl) {
      __optThumbZoomEl = document.createElement('img');
      __optThumbZoomEl.className = 'opt-thumb-zoom';
      __optThumbZoomEl.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:3px solid #3b82f6;background:#fff;max-width:200px;max-height:200px;object-fit:contain;';
      document.body.appendChild(__optThumbZoomEl);
    }
    __optThumbZoomEl.src = thumb.src;
    __optThumbZoomEl.style.display = 'block';
    moveOptThumbZoom(ev);
  }

  function hideOptThumbZoom() {
    if (__optThumbZoomEl) __optThumbZoomEl.style.display = 'none';
  }

  function showOptGeoZoom(slot, ev) {
    const thumb = slot.querySelector('.opt-geo-svg');
    if (!thumb) return;
    if (!__optGeoZoomEl) {
      __optGeoZoomEl = document.createElement('div');
      __optGeoZoomEl.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:3px solid #10b981;background:#fff;width:200px;height:140px;padding:4px;';
      document.body.appendChild(__optGeoZoomEl);
    }
    __optGeoZoomEl.innerHTML = `<svg viewBox="0 0 300 200" style="width:100%;height:100%;">${thumb.innerHTML}</svg>`;
    __optGeoZoomEl.style.display = 'block';
    moveOptThumbZoom(ev);
  }

  function hideOptGeoZoom() {
    if (__optGeoZoomEl) __optGeoZoomEl.style.display = 'none';
  }

  function showOptLatexZoom(slot, ev) {
    const thumb = slot.querySelector('.opt-latex-preview');
    if (!thumb) return;
    if (!__optLatexZoomEl) {
      __optLatexZoomEl = document.createElement('div');
      __optLatexZoomEl.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);border:3px solid #8b5cf6;background:#fff;padding:12px 16px;font-size:18px;';
      document.body.appendChild(__optLatexZoomEl);
    }
    const latex = thumb.dataset.latex || thumb.textContent;
    if (window.katex) {
      try {
        katex.render(latex, __optLatexZoomEl, { throwOnError: false });
      } catch (e) {
        __optLatexZoomEl.textContent = latex;
      }
    } else {
      __optLatexZoomEl.textContent = latex;
    }
    __optLatexZoomEl.style.display = 'block';
    moveOptThumbZoom(ev);
  }

  function hideOptLatexZoom() {
    if (__optLatexZoomEl) __optLatexZoomEl.style.display = 'none';
  }

  function moveOptThumbZoom(ev) {
    const zoomEls = [__optThumbZoomEl, __optGeoZoomEl, __optLatexZoomEl].filter(Boolean);
    zoomEls.forEach(el => {
      if (el.style.display !== 'none') {
        el.style.left = (ev.clientX + 16) + 'px';
        el.style.top = (ev.clientY + 16) + 'px';
      }
    });
  }

  /**
   * Render media slots (image, geometry, latex) for options
   */
  function renderOptionMediaSlots(optIdx, kind, mediaData) {
    const { image, geometry, latex } = mediaData || {};
    
    let imageSlot = '';
    if (image) {
      imageSlot = `
        <div class="opt-media-slot opt-image-slot" onmouseenter="VE_OptionMedia.showOptThumbZoom(this,event)" onmouseleave="VE_OptionMedia.hideOptThumbZoom()" onmousemove="VE_OptionMedia.moveOptThumbZoom(event)">
          <img src="${escapeHtml(image)}" class="opt-thumb" alt="">
          <button type="button" class="opt-media-remove" onclick="VE_OptionMedia.removeOptionImage(${optIdx},'${kind}')">✕</button>
        </div>`;
    }

    let geoSlot = '';
    if (geometry && geometry.shapes && geometry.shapes.length) {
      const svgContent = renderGeoShapesToSvg(geometry.shapes);
      geoSlot = `
        <div class="opt-media-slot opt-geo-slot" onmouseenter="VE_OptionMedia.showOptGeoZoom(this,event)" onmouseleave="VE_OptionMedia.hideOptGeoZoom()" onmousemove="VE_OptionMedia.moveOptThumbZoom(event)">
          <svg viewBox="0 0 300 200" class="opt-geo-svg">${svgContent}</svg>
          <button type="button" class="opt-media-edit" onclick="VE_OptionMedia.editOptionGeometry(${optIdx},'${kind}')">✏️</button>
          <button type="button" class="opt-media-remove" onclick="VE_OptionMedia.removeOptionGeometry(${optIdx},'${kind}')">✕</button>
        </div>`;
    }

    let latexSlot = '';
    if (latex) {
      latexSlot = `
        <div class="opt-media-slot opt-latex-slot" onmouseenter="VE_OptionMedia.showOptLatexZoom(this,event)" onmouseleave="VE_OptionMedia.hideOptLatexZoom()" onmousemove="VE_OptionMedia.moveOptThumbZoom(event)">
          <span class="opt-latex-preview" data-latex="${escapeHtml(latex)}">${escapeHtml(latex)}</span>
          <button type="button" class="opt-media-edit" onclick="VE_OptionMedia.editOptionLatex(${optIdx},'${kind}')">✏️</button>
          <button type="button" class="opt-media-remove" onclick="VE_OptionMedia.removeOptionLatex(${optIdx},'${kind}')">✕</button>
        </div>`;
    }

    return `
      <div class="opt-media-group">
        ${imageSlot}
        ${geoSlot}
        ${latexSlot}
        <div class="opt-media-btns">
          ${!image ? `<button type="button" class="opt-media-btn" title="Chèn ảnh" onclick="VE_OptionMedia.insertOptionImage(${optIdx},'${kind}')">🖼️</button>` : ''}
          ${!geometry ? `<button type="button" class="opt-media-btn" title="Vẽ hình học" onclick="VE_OptionMedia.insertOptionGeometry(${optIdx},'${kind}')">📐</button>` : ''}
          ${!latex ? `<button type="button" class="opt-media-btn" title="Công thức toán" onclick="VE_OptionMedia.insertOptionLatex(${optIdx},'${kind}')">∑</button>` : ''}
        </div>
      </div>`;
  }

  function renderGeoShapesToSvg(shapes) {
    if (!shapes || !shapes.length) return '';
    return shapes.map(s => {
      if (s.type === 'line') {
        return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${s.color || '#333'}" stroke-width="2"/>`;
      } else if (s.type === 'circle') {
        return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="none" stroke="${s.color || '#333'}" stroke-width="2"/>`;
      } else if (s.type === 'rect') {
        return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="none" stroke="${s.color || '#333'}" stroke-width="2"/>`;
      } else if (s.type === 'triangle') {
        return `<polygon points="${s.points}" fill="none" stroke="${s.color || '#333'}" stroke-width="2"/>`;
      }
      return '';
    }).join('');
  }

  // Placeholder functions - will be connected to main editor
  function insertOptionImage(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.insertOptionImage) {
      window.VE_Editor.insertOptionImage(optIdx, kind);
    }
  }

  function removeOptionImage(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.removeOptionImage) {
      window.VE_Editor.removeOptionImage(optIdx, kind);
    }
  }

  function insertOptionGeometry(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.insertOptionGeometry) {
      window.VE_Editor.insertOptionGeometry(optIdx, kind);
    }
  }

  function editOptionGeometry(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.editOptionGeometry) {
      window.VE_Editor.editOptionGeometry(optIdx, kind);
    }
  }

  function removeOptionGeometry(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.removeOptionGeometry) {
      window.VE_Editor.removeOptionGeometry(optIdx, kind);
    }
  }

  function insertOptionLatex(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.insertOptionLatex) {
      window.VE_Editor.insertOptionLatex(optIdx, kind);
    }
  }

  function editOptionLatex(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.editOptionLatex) {
      window.VE_Editor.editOptionLatex(optIdx, kind);
    }
  }

  function removeOptionLatex(optIdx, kind) {
    if (window.VE_Editor && window.VE_Editor.removeOptionLatex) {
      window.VE_Editor.removeOptionLatex(optIdx, kind);
    }
  }

  // Export
  window.VE_OptionMedia = {
    renderOptionMediaSlots,
    renderGeoShapesToSvg,
    showOptThumbZoom,
    hideOptThumbZoom,
    showOptGeoZoom,
    hideOptGeoZoom,
    showOptLatexZoom,
    hideOptLatexZoom,
    moveOptThumbZoom,
    insertOptionImage,
    removeOptionImage,
    insertOptionGeometry,
    editOptionGeometry,
    removeOptionGeometry,
    insertOptionLatex,
    editOptionLatex,
    removeOptionLatex
  };
})();
