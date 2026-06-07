(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  // ===== Helper functions cho inline formatting =====
  function ensureSliTextFormatStyles() {
    if (document.getElementById('sli-text-format-inline-v2')) return;
    const style = document.createElement('style');
    style.id = 'sli-text-format-inline-v2';
    style.textContent = `
      .sli-tf{display:flex;gap:4px;align-items:center;flex-wrap:wrap}
      .sli-tf .sli-tf-btn{border:1px solid rgba(15,23,42,0.16);background:#ffffff;color:#0f172a;border-radius:6px;cursor:pointer;
        font-size:12px;font-weight:700;line-height:1;padding:4px 6px;display:inline-flex;align-items:center;justify-content:center;user-select:none;min-width:24px}
      .sli-tf .sli-tf-btn:hover{background:#f1f5f9}
      .sli-tf .sli-tf-btn:active{transform:scale(0.96)}
      .sli-tf .sli-tf-dropdown{position:relative;display:inline-block}
      .sli-tf .sli-tf-dropdown-menu{display:none;position:absolute;top:100%;left:0;z-index:99;background:#fff;border:1px solid rgba(15,23,42,0.12);border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:4px;min-width:120px;margin-top:2px}
      .sli-tf .sli-tf-dropdown-menu.show{display:block}
      .sli-tf .sli-tf-dropdown-item{display:flex;align-items:center;gap:6px;padding:6px 8px;cursor:pointer;border-radius:4px;font-size:12px;white-space:nowrap}
      .sli-tf .sli-tf-dropdown-item:hover{background:#f1f5f9}
    `;
    document.head.appendChild(style);
  }

  function getSelectionRangeInside(targetEl) {
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    const container = r.commonAncestorContainer;
    const containerEl = container && container.nodeType === 1 ? container : container?.parentElement;
    if (!containerEl) return null;
    if (containerEl === targetEl || (targetEl && targetEl.contains && targetEl.contains(containerEl))) return r;
    return null;
  }

  function restoreRange(targetEl, savedRange) {
    if (!targetEl) return false;
    try { targetEl.focus(); } catch {}
    if (!savedRange) return true;
    try {
      const c = savedRange.commonAncestorContainer;
      const cEl = c && c.nodeType === 1 ? c : c?.parentElement;
      if (!cEl || !(cEl === targetEl || targetEl.contains(cEl))) return true;
    } catch {}
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel) return true;
    try { sel.removeAllRanges(); sel.addRange(savedRange); } catch {}
    return true;
  }

  function ensureSelectionWatch(targetEl) {
    if (!targetEl || !targetEl.isContentEditable) return;
    if (targetEl.__sliTfWatchBound) return;
    targetEl.__sliTfWatchBound = true;
    const handler = () => {
      try {
        const r = getSelectionRangeInside(targetEl);
        if (r) targetEl.__sliTfRange = r.cloneRange();
      } catch {}
    };
    targetEl.addEventListener('mouseup', handler);
    targetEl.addEventListener('keyup', handler);
    document.addEventListener('selectionchange', handler);
  }

  function hasNonCollapsedSelection(targetEl) {
    const r = getSelectionRangeInside(targetEl);
    if (!r) return false;
    if (r.collapsed) return false;
    const sel = window.getSelection ? window.getSelection() : null;
    const txt = sel ? String(sel.toString() || '') : '';
    return txt.trim().length > 0;
  }

  function execCmd(targetEl, cmd, value) {
    if (!targetEl || !targetEl.isContentEditable) return false;
    ensureSelectionWatch(targetEl);
    restoreRange(targetEl, targetEl.__sliTfRange || null);
    try {
      document.execCommand(cmd, false, value ?? null);
      const r = getSelectionRangeInside(targetEl);
      if (r) targetEl.__sliTfRange = r.cloneRange();
      return true;
    } catch { return false; }
  }

  function applyForeColor(targetEl, hex) {
    if (!hasNonCollapsedSelection(targetEl)) return { ok: false, msg: 'Bôi đen chữ cần đổi màu.' };
    try { document.execCommand('styleWithCSS', false, true); } catch {}
    const ok = execCmd(targetEl, 'foreColor', hex);
    return ok ? { ok: true } : { ok: false, msg: 'Không đổi được màu.' };
  }

  function applyHighlight(targetEl, hex) {
    if (!hasNonCollapsedSelection(targetEl)) return { ok: false, msg: 'Bôi đen chữ cần tô nền.' };
    try { document.execCommand('styleWithCSS', false, true); } catch {}
    const ok = execCmd(targetEl, 'hiliteColor', hex) || execCmd(targetEl, 'backColor', hex);
    return ok ? { ok: true } : { ok: false, msg: 'Không tô được nền.' };
  }

  function applyInlineFontSize(targetEl, fontSize) {
    if (!hasNonCollapsedSelection(targetEl)) return { ok: false, msg: 'Bôi đen chữ cần đổi cỡ.' };
    ensureSelectionWatch(targetEl);
    restoreRange(targetEl, targetEl.__sliTfRange || null);
    
    try {
      const sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.rangeCount === 0) return { ok: false, msg: 'Không có vùng chọn.' };
      
      const range = sel.getRangeAt(0);
      if (range.collapsed) return { ok: false, msg: 'Bôi đen chữ cần đổi cỡ.' };
      
      // Tạo span với font-size
      const span = document.createElement('span');
      span.style.fontSize = `${fontSize}px`;
      
      // Wrap nội dung được chọn
      try {
        range.surroundContents(span);
      } catch {
        // Nếu surroundContents thất bại (do selection spans multiple nodes), dùng cách khác
        const fragment = range.extractContents();
        span.appendChild(fragment);
        range.insertNode(span);
      }
      
      // Cập nhật selection và range
      try {
        sel.removeAllRanges();
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        sel.addRange(newRange);
        targetEl.__sliTfRange = newRange.cloneRange();
      } catch {}
      
      return { ok: true };
    } catch (err) {
      return { ok: false, msg: 'Không đổi được cỡ chữ.' };
    }
  }

  // Danh sách font phổ biến
  const FONTS = [
    'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Verdana',
    'Tahoma', 'Trebuchet MS', 'Courier New', 'Comic Sans MS',
    'Impact', 'Lucida Console', 'Palatino Linotype', 'Segoe UI',
    'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Nunito', 'Be Vietnam Pro'
  ];

  // Danh sách cỡ chữ phổ biến
  const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96, 100, 120, 150, 200];

  const COLOR_PRESETS = [
    '#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#94a3b8',
    '#f8fafc', '#ffffff', '#fef2f2', '#fff7ed', '#fefce8', '#f0fdf4',
    '#ecfeff', '#eff6ff', '#eef2ff', '#faf5ff', '#fdf2f8', '#111827',
    '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb',
    '#4f46e5', '#9333ea', '#db2777', '#000000'
  ];

  let activeColorPalette = null;

  function ensureColorPaletteStyles() {
    if (document.getElementById('sli-color-palette-v1')) return;
    const style = document.createElement('style');
    style.id = 'sli-color-palette-v1';
    style.textContent = `
      .sli-color-pop{position:fixed; z-index:100050; width:240px; background:#fff; border:1px solid rgba(15,23,42,0.14); border-radius:12px; box-shadow:0 18px 40px rgba(15,23,42,0.22); padding:10px}
      .sli-color-pop-head{display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px}
      .sli-color-pop-title{font-size:12px; font-weight:800; color:#0f172a}
      .sli-color-pop-preview{display:flex; align-items:center; gap:8px; font-size:11px; color:#475569}
      .sli-color-pop-chip{width:18px; height:18px; border-radius:999px; border:1px solid rgba(15,23,42,0.16)}
      .sli-color-pop-group{margin-top:8px}
      .sli-color-pop-label{font-size:11px; font-weight:800; color:#64748b; margin-bottom:6px; text-transform:uppercase; letter-spacing:.04em}
      .sli-color-pop-grid{display:grid; grid-template-columns:repeat(7, 1fr); gap:6px}
      .sli-color-pop-swatch{position:relative; width:100%; aspect-ratio:1/1; border-radius:8px; border:1px solid rgba(15,23,42,0.12); cursor:pointer; background:var(--sw)}
      .sli-color-pop-swatch.is-active::after{content:''; position:absolute; inset:3px; border:2px solid rgba(255,255,255,0.95); border-radius:6px; box-shadow:0 0 0 1px rgba(15,23,42,0.4)}
      .sli-color-pop-footer{display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:10px}
      .sli-color-pop-native{width:34px; height:28px; border:none; background:transparent; padding:0; cursor:pointer}
      .sli-color-pop-code{font-size:12px; font-weight:700; color:#334155; min-width:72px}
    `;
    document.head.appendChild(style);
  }

  function normalizeHex(value, fallback) {
    const raw = String(value || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(raw)) {
      const v = raw.slice(1).toLowerCase();
      return `#${v[0]}${v[0]}${v[1]}${v[1]}${v[2]}${v[2]}`;
    }
    return String(fallback || '#111827').trim().toLowerCase();
  }

  function hexToRgb(hex) {
    const v = normalizeHex(hex, '#000000').slice(1);
    return {
      r: parseInt(v.slice(0, 2), 16),
      g: parseInt(v.slice(2, 4), 16),
      b: parseInt(v.slice(4, 6), 16)
    };
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const convert = (channel) => {
      const v = channel / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return (0.2126 * convert(r)) + (0.7152 * convert(g)) + (0.0722 * convert(b));
  }

  function getContrastRatio(a, b) {
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function getContrastPalette(baseHex, limit) {
    const base = normalizeHex(baseHex, '#ffffff');
    return COLOR_PRESETS
      .map((hex) => ({ hex, ratio: getContrastRatio(base, hex) }))
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, Math.max(1, Number(limit) || 7))
      .map((item) => item.hex);
  }

  function closeColorPalette() {
    if (!activeColorPalette) return;
    try { activeColorPalette.cleanup && activeColorPalette.cleanup(); } catch {}
    try { activeColorPalette.node && activeColorPalette.node.remove(); } catch {}
    activeColorPalette = null;
  }

  function openColorPalette(opts) {
    closeColorPalette();
    ensureColorPaletteStyles();
    const anchor = opts?.anchor;
    if (!anchor || !anchor.getBoundingClientRect) return;

    const current = normalizeHex(opts?.current, '#111827');
    let value = current;
    const pop = document.createElement('div');
    pop.className = 'sli-color-pop';

    const previewText = document.createElement('div');
    previewText.className = 'sli-color-pop-code';
    previewText.textContent = value.toUpperCase();

    const previewChip = document.createElement('span');
    previewChip.className = 'sli-color-pop-chip';
    previewChip.style.background = value;

    const renderSwatches = (colors, label) => {
      const group = document.createElement('div');
      group.className = 'sli-color-pop-group';
      const lab = document.createElement('div');
      lab.className = 'sli-color-pop-label';
      lab.textContent = label;
      const grid = document.createElement('div');
      grid.className = 'sli-color-pop-grid';
      colors.forEach((hex) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sli-color-pop-swatch';
        btn.style.setProperty('--sw', hex);
        btn.title = `${hex.toUpperCase()} • contrast ${getContrastRatio(hex, normalizeHex(opts?.contrastBase, '#ffffff')).toFixed(1)}`;
        if (normalizeHex(hex, '#111827') === value) btn.classList.add('is-active');
        btn.addEventListener('click', () => {
          value = normalizeHex(hex, '#111827');
          sync();
          if (typeof opts?.onChange === 'function') opts.onChange(value);
        });
        grid.appendChild(btn);
      });
      group.appendChild(lab);
      group.appendChild(grid);
      return group;
    };

    const sync = () => {
      previewChip.style.background = value;
      previewText.textContent = value.toUpperCase();
      pop.querySelectorAll('.sli-color-pop-swatch').forEach((node) => {
        const sw = normalizeHex(node.style.getPropertyValue('--sw'), '#000000');
        node.classList.toggle('is-active', sw === value);
      });
      const nativeInput = pop.querySelector('.sli-color-pop-native');
      if (nativeInput) nativeInput.value = value;
    };

    const head = document.createElement('div');
    head.className = 'sli-color-pop-head';
    head.innerHTML = `<div class="sli-color-pop-title">${String(opts?.title || 'Chọn màu')}</div>`;
    const preview = document.createElement('div');
    preview.className = 'sli-color-pop-preview';
    preview.appendChild(previewChip);
    preview.appendChild(previewText);
    head.appendChild(preview);
    pop.appendChild(head);

    pop.appendChild(renderSwatches(COLOR_PRESETS, 'Dựng sẵn'));
    pop.appendChild(renderSwatches(getContrastPalette(opts?.contrastBase, 7), 'Tương phản'));

    const footer = document.createElement('div');
    footer.className = 'sli-color-pop-footer';
    const note = document.createElement('div');
    note.style.cssText = 'font-size:11px;color:#64748b;line-height:1.35;';
    note.textContent = 'Có thể chọn nhanh hoặc dùng bộ chọn màu tự do.';
    const nativeInput = document.createElement('input');
    nativeInput.type = 'color';
    nativeInput.className = 'sli-color-pop-native';
    nativeInput.value = value;
    nativeInput.addEventListener('input', () => {
      value = normalizeHex(nativeInput.value, value);
      sync();
      if (typeof opts?.onChange === 'function') opts.onChange(value);
    });
    footer.appendChild(note);
    footer.appendChild(nativeInput);
    pop.appendChild(footer);

    document.body.appendChild(pop);
    const rect = anchor.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - popRect.width - 8, rect.left));
    const top = Math.max(8, Math.min(window.innerHeight - popRect.height - 8, rect.bottom + 8));
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    sync();

    const onDocDown = (ev) => {
      if (pop.contains(ev.target) || anchor.contains(ev.target)) return;
      closeColorPalette();
    };
    const onEsc = (ev) => {
      if (ev.key === 'Escape') closeColorPalette();
    };
    document.addEventListener('mousedown', onDocDown, true);
    window.addEventListener('keydown', onEsc, true);
    activeColorPalette = {
      node: pop,
      cleanup: () => {
        document.removeEventListener('mousedown', onDocDown, true);
        window.removeEventListener('keydown', onEsc, true);
      }
    };
  }

  function getSelectedTextElements(ctx) {
    const list = (ctx && typeof ctx.getSelectedList === 'function')
      ? ctx.getSelectedList()
      : [ctx && typeof ctx.getSelected === 'function' ? ctx.getSelected() : null];
    return (Array.isArray(list) ? list : []).filter((el) => el && el.type === 'text');
  }

  function ensureElementStyle(el) {
    if (!el.style || typeof el.style !== 'object') el.style = {};
    return el.style;
  }

  function getSharedStyleValue(elements, key, fallback) {
    if (!Array.isArray(elements) || !elements.length) return fallback;
    let hasValue = false;
    let shared = fallback;
    for (const el of elements) {
      const style = ensureElementStyle(el);
      const value = style[key];
      if (!hasValue) {
        shared = value == null || value === '' ? fallback : value;
        hasValue = true;
        continue;
      }
      const normalized = value == null || value === '' ? fallback : value;
      if (String(normalized ?? '') !== String(shared ?? '')) return fallback;
    }
    return shared;
  }

  function applyToSelectedTextElements(ctx, applyFn) {
    const elements = getSelectedTextElements(ctx);
    if (!elements.length) return [];
    elements.forEach((el, index) => applyFn(el, ensureElementStyle(el), index));
    return elements;
  }

  function resolveEditableTarget(ctx, el) {
    if (!ctx || !el) return null;
    try {
      const id = String(el.id || '').trim();
      if (!id) return null;
      const root = ctx.canvasWrap || ctx.hostEl || document;
      const found = root.querySelector(`[data-el="${CSS.escape(id)}"]`);
      return found && found.isContentEditable ? found : null;
    } catch {
      try {
        const id = String(el.id || '').trim();
        const root = ctx.canvasWrap || ctx.hostEl || document;
        const found = id ? root.querySelector(`[data-el="${id.replace(/"/g, '\\"')}"]`) : null;
        return found && found.isContentEditable ? found : null;
      } catch {
        return null;
      }
    }
  }

  function toggleBoxStyle(ctx, key) {
    const elements = getSelectedTextElements(ctx);
    if (!elements.length) return;
    const shouldEnable = !elements.every((el) => !!ensureElementStyle(el)[key]);
    elements.forEach((el) => {
      ensureElementStyle(el)[key] = shouldEnable;
    });
    ctx.notifyUiChanged(true);
  }

  // ===== Tool 1: Font Family (giống PowerPoint) =====
  S.registerEditorTool({
    id: 'text.fontFamily',
    row: 1,
    group: 'Text',
    order: 49,
    render: ({ ctx, host }) => {
      const elements = getSelectedTextElements(ctx);
      const ok = elements.length > 0;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.style.minWidth = '130px';
      sel.style.fontWeight = '600';
      sel.title = 'Font chữ';
      sel.disabled = !ok;

      // Lấy giá trị hiện tại
      let curFont = 'Arial';
      if (ok) {
        curFont = String(getSharedStyleValue(elements, 'fontFamily', 'Arial') || 'Arial');
      }

      FONTS.forEach((f) => {
        const o = document.createElement('option');
        o.value = f;
        o.textContent = f;
        o.style.fontFamily = f;
        if (f === curFont) o.selected = true;
        sel.appendChild(o);
      });

      // Phản hồi nhanh: cập nhật font ngay khi chọn
      sel.addEventListener('input', () => {
        const applied = applyToSelectedTextElements(ctx, (_el, style) => {
          style.fontFamily = String(sel.value || 'Arial');
        });
        if (applied.length) ctx.notifyUiChanged(true);
      });
      sel.addEventListener('change', () => {
        const applied = applyToSelectedTextElements(ctx, (_el, style) => {
          style.fontFamily = String(sel.value || 'Arial');
        });
        if (applied.length) ctx.notifyUiChanged(true);
      });

      wrap.appendChild(sel);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 2: Font Size (combobox dropdown + input) =====
  // Hỗ trợ cả inline formatting (chọn text) và box-level formatting (chọn cả box)
  S.registerEditorTool({
    id: 'text.boxFontSize',
    row: 1,
    group: 'Text',
    order: 50,
    render: ({ ctx, host }) => {
      const elements = getSelectedTextElements(ctx);
      const ok = elements.length > 0;
      const activeEl = ok ? (ctx.getSelected() || elements[0]) : null;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');
      wrap.style.cssText = 'display:flex; gap:4px; align-items:center;';

      // Tìm contenteditable element để kiểm tra text selection
      const targetEl = elements.length === 1 ? resolveEditableTarget(ctx, activeEl) : null;
      if (targetEl) ensureSelectionWatch(targetEl);

      // Function apply size
      const applySize = (val) => {
        const selectedTexts = getSelectedTextElements(ctx);
        if (!selectedTexts.length) return;
        
        const fontSize = parseInt(val, 10);
        if (!Number.isFinite(fontSize) || fontSize < 8 || fontSize > 200) return;
        
        // Kiểm tra xem có text được chọn không
        const t = targetEl && targetEl.isContentEditable ? targetEl : null;
        if (selectedTexts.length === 1 && t && hasNonCollapsedSelection(t)) {
          // Áp dụng cho text được chọn (inline formatting)
          const result = applyInlineFontSize(t, fontSize);
          if (result.ok) {
            try { t.dispatchEvent(new Event('input', { bubbles: true })); } catch {}
          }
        } else {
          applyToSelectedTextElements(ctx, (_el, style) => {
            style.fontSize = fontSize;
          });
          ctx.notifyUiChanged(true);
        }
        
        // Cập nhật input field
        input.value = String(fontSize);
      };

      // Dropdown wrapper
      const dropdownWrap = document.createElement('div');
      dropdownWrap.style.cssText = 'position:relative; display:inline-block;';

      // Dropdown button
      const dropBtn = document.createElement('button');
      dropBtn.type = 'button';
      dropBtn.className = 'sli-ctrl-btn';
      dropBtn.style.cssText = 'min-width:28px; height:24px; padding:0 4px; border:1px solid #d1d5db; border-radius:4px 0 0 4px; background:#fff; cursor:pointer; font-size:10px; color:#374151; display:flex; align-items:center; justify-content:center;';
      dropBtn.disabled = !ok;
      dropBtn.textContent = '▼';

      // Dropdown menu
      const menu = document.createElement('div');
      menu.style.cssText = 'display:none; position:absolute; top:100%; left:0; z-index:99; background:#fff; border:1px solid #d1d5db; border-radius:4px; box-shadow:0 4px 12px rgba(0,0,0,0.15); max-height:240px; overflow-y:auto; min-width:50px; margin-top:2px;';

      FONT_SIZES.forEach((size) => {
        const item = document.createElement('div');
        item.style.cssText = 'padding:6px 8px; cursor:pointer; font-size:11px; user-select:none; border-radius:0; text-align:center;';
        item.textContent = String(size);
        item.addEventListener('mouseenter', () => { item.style.background = '#f1f5f9'; });
        item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
        item.addEventListener('click', () => {
          applySize(size);
          menu.style.display = 'none';
        });
        menu.appendChild(item);
      });

      // Toggle menu khi click dropdown
      dropBtn.addEventListener('click', () => {
        menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
      });

      // Đóng menu khi click ngoài
      document.addEventListener('click', (ev) => {
        if (!dropdownWrap.contains(ev.target) && !menu.contains(ev.target)) {
          menu.style.display = 'none';
        }
      });

      dropdownWrap.appendChild(dropBtn);
      dropdownWrap.appendChild(menu);

      // Input field (custom size)
      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'number';
      input.min = '8';
      input.max = '200';
      input.step = '1';
      input.style.cssText = 'width:45px; height:24px; text-align:center; border:1px solid #d1d5db; border-radius:0 4px 4px 0; padding:2px 4px; font-size:11px;';
      input.disabled = !ok;

      // Lấy giá trị hiện tại
      if (ok) {
        input.value = String(getSharedStyleValue(elements, 'fontSize', ensureElementStyle(activeEl).fontSize ?? 30) ?? 30);
      } else {
        input.value = '30';
      }

      input.title = 'Cỡ chữ (8-200)\nBôi đen chữ để đổi cỡ riêng\nKhông bôi đen → đổi cỡ cả box';

      // Apply khi nhấn Enter hoặc rời khỏi input
      input.addEventListener('change', () => {
        const val = input.value.trim();
        if (val) applySize(val);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = input.value.trim();
          if (val) applySize(val);
        }
      });

      wrap.appendChild(dropdownWrap);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 3: Căn lề (4 nút riêng) =====
  S.registerEditorTool({
    id: 'text.boxAlign',
    row: 1,
    group: 'Text',
    order: 53,
    render: ({ ctx, host }) => {
      const elements = getSelectedTextElements(ctx);
      const ok = elements.length > 0;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl sli-align-btns' + (ok ? '' : ' is-disabled');
      wrap.style.cssText = 'display:flex; gap:2px;';

      const curAlign = String(getSharedStyleValue(elements, 'align', 'left') || 'left');
      const opts = [
        { v: 'left', icon: '☰', title: 'Căn trái' },
        { v: 'center', icon: '☱', title: 'Căn giữa' },
        { v: 'right', icon: '☲', title: 'Căn phải' },
        { v: 'justify', icon: '☷', title: 'Căn đều' }
      ];

      opts.forEach(({ v, icon, title }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sli-ctrl-btn' + (v === curAlign ? ' is-active' : '');
        btn.style.cssText = 'min-width:24px; height:24px; padding:0 4px; border:1px solid #d1d5db; border-radius:4px; background:' + (v === curAlign ? '#e0e7ff' : '#fff') + '; cursor:pointer; font-size:12px; display:flex; align-items:center; justify-content:center;';
        btn.textContent = icon;
        btn.title = title;
        btn.disabled = !ok;

        btn.addEventListener('click', () => {
          const applied = applyToSelectedTextElements(ctx, (_el, style) => {
            style.align = v;
          });
          if (applied.length) ctx.notifyUiChanged(true);
        });

        wrap.appendChild(btn);
      });

      host.appendChild(wrap);
    }
  });

  // ===== Tool 4: Căn dọc nhỏ kiểu trình chiếu =====
  S.registerEditorTool({
    id: 'text.boxVAlign',
    row: 1,
    group: 'Text',
    order: 53.1,
    render: ({ ctx, host }) => {
      const elements = getSelectedTextElements(ctx);
      const ok = elements.length > 0;
      const curVAlign = String(getSharedStyleValue(elements, 'vAlign', 'top') || 'top');

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl sli-valign-btns' + (ok ? '' : ' is-disabled');
      wrap.style.cssText = 'display:flex; gap:2px; margin-left:2px;';

      const makeIcon = (mode) => {
        const lineY = mode === 'top' ? 5 : (mode === 'center' ? 11 : 17);
        return `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="12" height="12" rx="2" stroke="#64748b" stroke-width="1"/>
          <path d="M3 ${lineY}H11" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round"/>
        </svg>`;
      };

      [
        { v: 'top', title: 'Căn trên' },
        { v: 'center', title: 'Căn giữa dọc' },
        { v: 'bottom', title: 'Căn dưới' }
      ].forEach(({ v, title }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sli-ctrl-btn' + (v === curVAlign ? ' is-active' : '');
        btn.style.cssText = 'min-width:20px; width:20px; height:20px; padding:0; border:1px solid #d1d5db; border-radius:4px; background:' + (v === curVAlign ? '#e0e7ff' : '#fff') + '; cursor:pointer; display:flex; align-items:center; justify-content:center;';
        btn.innerHTML = makeIcon(v);
        btn.title = title;
        btn.disabled = !ok;
        btn.addEventListener('click', () => {
          const applied = applyToSelectedTextElements(ctx, (_el, style) => {
            style.vAlign = v;
          });
          if (applied.length) ctx.notifyUiChanged(true);
        });
        wrap.appendChild(btn);
      });

      host.appendChild(wrap);
    }
  });

  // ===== Tool 6: Shapes (thêm hình) =====
  S.registerEditorTool({
    id: 'text.shapes',
    row: 1,
    group: 'Text',
    order: 54,
    render: ({ ctx, host }) => {
      // Shape categories (giống PowerPoint)
      const SHAPE_CATEGORIES = [
        {
          name: 'Rectangles',
          shapes: [
            { id: 'rect', icon: '▢', label: 'Hình chữ nhật' },
            { id: 'roundRect', icon: '▢', label: 'Bo góc' },
            { id: 'square', icon: '◻', label: 'Hình vuông' }
          ]
        },
        {
          name: 'Basic Shapes',
          shapes: [
            { id: 'circle', icon: '○', label: 'Hình tròn' },
            { id: 'oval', icon: '⬭', label: 'Hình elip' },
            { id: 'triangle', icon: '△', label: 'Tam giác' },
            { id: 'diamond', icon: '◇', label: 'Hình thoi' },
            { id: 'pentagon', icon: '⬠', label: 'Ngũ giác' },
            { id: 'hexagon', icon: '⬡', label: 'Lục giác' },
            { id: 'star', icon: '☆', label: 'Ngôi sao' },
            { id: 'heart', icon: '♡', label: 'Trái tim' }
          ]
        },
        {
          name: 'Block Arrows',
          shapes: [
            { id: 'arrowRight', icon: '→', label: 'Mũi tên phải' },
            { id: 'arrowLeft', icon: '←', label: 'Mũi tên trái' },
            { id: 'arrowUp', icon: '↑', label: 'Mũi tên lên' },
            { id: 'arrowDown', icon: '↓', label: 'Mũi tên xuống' },
            { id: 'arrowDouble', icon: '↔', label: 'Mũi tên đôi' }
          ]
        },
        {
          name: 'Lines',
          shapes: [
            { id: 'line', icon: '─', label: 'Đường thẳng' },
            { id: 'lineArrow', icon: '→', label: 'Đường có mũi tên' }
          ]
        },
        {
          name: 'Callouts',
          shapes: [
            { id: 'callout', icon: '💬', label: 'Ô gọi' },
            { id: 'cloudCallout', icon: '☁', label: 'Đám mây' }
          ]
        }
      ];

      function showShapeMenu(anchorBtn) {
        const existingMenu = document.getElementById('sli-shape-menu-ctx');
        if (existingMenu) existingMenu.remove();

        const menu = document.createElement('div');
        menu.id = 'sli-shape-menu-ctx';
        menu.style.cssText = 'position:fixed; z-index:100000; background:#fff; border:1px solid #d1d5db; border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,0.18); padding:8px 0; min-width:180px; max-height:350px; overflow-y:auto;';

        SHAPE_CATEGORIES.forEach(cat => {
          const header = document.createElement('div');
          header.textContent = cat.name;
          header.style.cssText = 'padding:5px 10px; font-size:10px; font-weight:700; color:#6b7280; text-transform:uppercase; border-bottom:1px solid #e5e7eb;';
          menu.appendChild(header);

          const grid = document.createElement('div');
          grid.style.cssText = 'display:flex; flex-wrap:wrap; gap:2px; padding:4px 6px;';

          cat.shapes.forEach(shape => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.title = shape.label;
            btn.style.cssText = 'width:28px; height:28px; border:1px solid #e5e7eb; border-radius:4px; background:#fff; cursor:pointer; font-size:14px; display:flex; align-items:center; justify-content:center;';
            btn.textContent = shape.icon;
            btn.onmouseenter = () => { btn.style.background = '#e0e7ff'; btn.style.borderColor = '#6366f1'; };
            btn.onmouseleave = () => { btn.style.background = '#fff'; btn.style.borderColor = '#e5e7eb'; };
            btn.onclick = () => {
              menu.remove();
              if (ctx.add) ctx.add('shape', { shapeType: shape.id });
            };
            grid.appendChild(btn);
          });
          menu.appendChild(grid);
        });

        const rect = anchorBtn.getBoundingClientRect();
        menu.style.left = rect.left + 'px';
        menu.style.top = (rect.bottom + 4) + 'px';
        document.body.appendChild(menu);

        const closeHandler = (e) => {
          if (!menu.contains(e.target) && e.target !== anchorBtn) {
            menu.remove();
            document.removeEventListener('click', closeHandler);
          }
        };
        setTimeout(() => document.addEventListener('click', closeHandler), 10);
      }

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sli-ctrl-btn';
      btn.style.cssText = 'width:28px; height:26px; padding:2px; display:flex; align-items:center; justify-content:center; cursor:pointer; border:1px solid rgba(15,23,42,0.16); background:#fff; border-radius:4px;';
      btn.title = 'Shapes - Thêm hình';
      btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="10" height="10" fill="#4a90d9" stroke="#2563eb" stroke-width="1.5"/>
        <circle cx="16" cy="16" r="5" fill="none" stroke="#2563eb" stroke-width="1.5"/>
      </svg>`;

      btn.addEventListener('click', () => showShapeMenu(btn));

      wrap.appendChild(btn);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 7: Arrange (sắp xếp layers) =====
  S.registerEditorTool({
    id: 'text.arrange',
    row: 1,
    group: 'Text',
    order: 55,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = !!el;

      function showArrangeMenu(anchorBtn) {
        const existingMenu = document.getElementById('sli-arrange-menu');
        if (existingMenu) existingMenu.remove();

        const menu = document.createElement('div');
        menu.id = 'sli-arrange-menu';
        menu.style.cssText = 'position:fixed; z-index:100000; background:#fff; border:1px solid #d1d5db; border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,0.18); padding:4px 0; min-width:160px;';

        const header = document.createElement('div');
        header.textContent = 'Order Objects';
        header.style.cssText = 'padding:6px 12px; font-size:11px; font-weight:700; color:#6b7280; border-bottom:1px solid #e5e7eb;';
        menu.appendChild(header);

        const items = [
          { icon: '⬆', label: 'Bring to Front', action: 'bringFront' },
          { icon: '⬇', label: 'Send to Back', action: 'sendBack' },
          { icon: '↑', label: 'Bring Forward', action: 'bringForward' },
          { icon: '↓', label: 'Send Backward', action: 'sendBackward' }
        ];

        items.forEach(item => {
          const row = document.createElement('div');
          row.style.cssText = 'display:flex; align-items:center; gap:8px; padding:8px 12px; cursor:pointer; font-size:13px; color:#374151;';
          row.innerHTML = `<span style="width:16px; text-align:center;">${item.icon}</span><span>${item.label}</span>`;
          row.onmouseenter = () => row.style.background = '#f3f4f6';
          row.onmouseleave = () => row.style.background = '';
          row.onclick = () => {
            menu.remove();
            if (item.action === 'bringFront' && ctx.bringFront) ctx.bringFront();
            else if (item.action === 'sendBack' && ctx.sendBack) ctx.sendBack();
            else if (item.action === 'bringForward' && ctx.bringForward) ctx.bringForward();
            else if (item.action === 'sendBackward' && ctx.sendBackward) ctx.sendBackward();
          };
          menu.appendChild(row);
        });

        const rect = anchorBtn.getBoundingClientRect();
        menu.style.left = rect.left + 'px';
        menu.style.top = (rect.bottom + 4) + 'px';
        document.body.appendChild(menu);

        const closeHandler = (e) => {
          if (!menu.contains(e.target) && e.target !== anchorBtn) {
            menu.remove();
            document.removeEventListener('click', closeHandler);
          }
        };
        setTimeout(() => document.addEventListener('click', closeHandler), 10);
      }

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sli-ctrl-btn';
      btn.style.cssText = 'width:28px; height:26px; padding:2px; display:flex; align-items:center; justify-content:center; cursor:pointer; border:1px solid rgba(15,23,42,0.16); background:#fff; border-radius:4px;';
      btn.title = 'Arrange - Sắp xếp layers';
      btn.disabled = !ok;
      btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <rect x="4" y="4" width="9" height="9" fill="#fbbf24" stroke="#d97706" stroke-width="1.5"/>
        <rect x="11" y="11" width="9" height="9" fill="#fb923c" stroke="#ea580c" stroke-width="1.5"/>
      </svg>`;

      btn.addEventListener('click', () => {
        if (ok) showArrangeMenu(btn);
      });

      wrap.appendChild(btn);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 8: Shape Fill (màu nền shape) =====
  S.registerEditorTool({
    id: 'text.shapeFill',
    row: 1,
    group: 'Text',
    order: 56,
    render: ({ ctx, host }) => {
      const selected = (ctx && typeof ctx.getSelectedList === 'function') ? ctx.getSelectedList() : [ctx.getSelected()];
      const targets = (Array.isArray(selected) ? selected : []).filter((el) => el && (el.type === 'shape' || el.type === 'text' || el.type === 'image' || el.type === 'video'));
      const ok = targets.length > 0;
      const st = ok ? ensureElementStyle(targets[targets.length - 1]) : null;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');
      wrap.style.position = 'relative';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sli-ctrl-btn';
      btn.style.cssText = 'width:28px; height:26px; padding:2px; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:pointer; border:1px solid rgba(15,23,42,0.16); background:#fff; border-radius:4px;';
      btn.title = 'Nền đối tượng';
      btn.disabled = !ok;
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none">
        <path d="M19.5 12c0 .88-.42 1.65-1.09 2.17l-6.17 6.17a.996.996 0 01-1.41 0l-6.17-6.17A2.498 2.498 0 013.5 12c0-.88.42-1.65 1.09-2.17L12 2.5l7.41 7.33c.67.52 1.09 1.29 1.09 2.17z" fill="#fb923c" stroke="#ea580c" stroke-width="1.5"/>
      </svg>`;

      const colorBar = document.createElement('div');
      colorBar.style.cssText = 'width:18px; height:4px; border-radius:1px; margin-top:1px;';
      colorBar.style.background = ctx.safeCssColor(st?.fill || st?.bg, '#fb923c');
      btn.appendChild(colorBar);

      btn.addEventListener('click', () => {
        if (!ok) return;
        openColorPalette({
          anchor: btn,
          title: 'Màu nền đối tượng',
          current: ctx.safeCssColor(st?.fill || st?.bg, '#fb923c'),
          contrastBase: getSharedStyleValue(targets, 'color', '#0f172a'),
          onChange: (nextColor) => {
            targets.forEach((cur) => {
              const style = ensureElementStyle(cur);
              if (cur.type === 'shape') style.fill = nextColor;
              style.bg = nextColor;
            });
            colorBar.style.background = nextColor;
            if (targets.length) ctx.notifyUiChanged(true);
          }
        });
      });

      wrap.appendChild(btn);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 9: Inline Formatting (B/I/U + dropdown) =====
  S.registerEditorTool({
    id: 'text.inlineFormat',
    row: 1,
    group: 'Text',
    order: 57,
    render: ({ ctx, host }) => {
      ensureSliTextFormatStyles();
      const textElements = getSelectedTextElements(ctx);
      const el = textElements.length ? (ctx.getSelected() || textElements[0]) : null;
      const ok = !!(el && el.type === 'text');
      if (!ok) return;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl';

      const bar = document.createElement('div');
      bar.className = 'sli-tf';
      wrap.appendChild(bar);

      const makeBtn = (label, title, onRun) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sli-tf-btn';
        b.title = title;
        b.textContent = label;
        b.addEventListener('pointerdown', (ev) => { try { ev.preventDefault(); } catch {} });
        b.addEventListener('click', (ev) => {
          try { ev.preventDefault(); ev.stopPropagation(); } catch {}
          onRun && onRun();
        });
        return b;
      };

      const makeDropdown = (triggerLabel, items) => {
        const ddWrap = document.createElement('div');
        ddWrap.className = 'sli-tf-dropdown';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sli-tf-btn';
        btn.title = 'Thêm';
        btn.textContent = triggerLabel;
        btn.addEventListener('pointerdown', (ev) => { try { ev.preventDefault(); } catch {} });
        btn.addEventListener('click', (ev) => {
          try { ev.preventDefault(); ev.stopPropagation(); } catch {}
          menu.classList.toggle('show');
        });
        ddWrap.appendChild(btn);

        const menu = document.createElement('div');
        menu.className = 'sli-tf-dropdown-menu';
        items.forEach(({ label, icon, action }) => {
          const it = document.createElement('div');
          it.className = 'sli-tf-dropdown-item';
          it.innerHTML = `<span>${icon || ''}</span><span>${label}</span>`;
          it.addEventListener('click', () => {
            menu.classList.remove('show');
            action && action();
          });
          menu.appendChild(it);
        });
        ddWrap.appendChild(menu);

        document.addEventListener('click', (ev) => {
          if (!ddWrap.contains(ev.target)) menu.classList.remove('show');
        });
        return ddWrap;
      };

      // Find contenteditable node
      const targetEl = textElements.length === 1 ? resolveEditableTarget(ctx, el) : null;
      if (targetEl) ensureSelectionWatch(targetEl);

      const getT = () => (targetEl && targetEl.isContentEditable) ? targetEl : null;
      const emitInput = () => {
        try { const t = getT(); if (t) t.dispatchEvent(new Event('input', { bubbles: true })); } catch {}
      };
      const toggleInlineOrBox = (cmd, key) => {
        const t = getT();
        if (textElements.length === 1 && t && hasNonCollapsedSelection(t)) {
          execCmd(t, cmd);
          emitInput();
          return;
        }
        toggleBoxStyle(ctx, key);
      };

      // B, I, U
      bar.appendChild(makeBtn('B', 'Đậm', () => toggleInlineOrBox('bold', 'bold')));
      bar.appendChild(makeBtn('I', 'Nghiêng', () => toggleInlineOrBox('italic', 'italic')));
      bar.appendChild(makeBtn('U', 'Gạch chân', () => toggleInlineOrBox('underline', 'underline')));

      // Inline color
      const colorBtn = document.createElement('button');
      colorBtn.type = 'button';
      colorBtn.className = 'sli-tf-btn';
      colorBtn.title = 'Màu chữ';
      const colorBar = document.createElement('span');
      colorBar.style.cssText = 'display:inline-block;width:14px;height:14px;border-radius:999px;border:1px solid rgba(15,23,42,0.18);background:'
        + ctx.safeCssColor(getSharedStyleValue(textElements, 'color', '#111827'), '#111827');
      colorBtn.appendChild(colorBar);
      colorBtn.addEventListener('pointerdown', () => {
        const t = getT();
        if (t) {
          const r = getSelectionRangeInside(t);
          if (r) t.__sliTfRange = r.cloneRange();
        }
      });
      colorBtn.addEventListener('click', (ev) => {
        try { ev.preventDefault(); ev.stopPropagation(); } catch {}
        openColorPalette({
          anchor: colorBtn,
          title: 'Màu chữ',
          current: ctx.safeCssColor(getSharedStyleValue(textElements, 'color', '#111827'), '#111827'),
          contrastBase: getSharedStyleValue(textElements, 'bg', '#ffffff'),
          onChange: (nextColor) => {
            colorBar.style.background = nextColor;
            const t = getT();
            if (textElements.length === 1 && t && hasNonCollapsedSelection(t)) {
              applyForeColor(t, nextColor);
              emitInput();
              return;
            }
            applyToSelectedTextElements(ctx, (_el, style) => {
              style.color = nextColor;
            });
            ctx.notifyUiChanged(true);
          }
        });
      });
      bar.appendChild(colorBtn);

      // Dropdown
      bar.appendChild(makeDropdown('⋯', [
        { icon: 'S', label: 'Gạch ngang', action: () => { const t = getT(); if (t) { execCmd(t, 'strikeThrough'); emitInput(); } } },
        { icon: '•', label: 'Danh sách', action: () => { const t = getT(); if (t) { execCmd(t, 'insertUnorderedList'); emitInput(); } } },
        { icon: '1.', label: 'Đánh số', action: () => { const t = getT(); if (t) { execCmd(t, 'insertOrderedList'); emitInput(); } } },
        { icon: '🔗', label: 'Chèn link', action: () => {
          const t = getT();
          if (!t || !hasNonCollapsedSelection(t)) return;
          const url = prompt('Nhập link (https://...)');
          if (!url) return;
          const norm = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
          execCmd(t, 'createLink', norm);
          emitInput();
        }},
        { icon: '⛓', label: 'Bỏ link', action: () => { const t = getT(); if (t) { execCmd(t, 'unlink'); emitInput(); } } },
        { icon: 'Tx', label: 'Bỏ định dạng', action: () => { const t = getT(); if (t) { execCmd(t, 'removeFormat'); emitInput(); } } }
      ]));

      host.appendChild(wrap);
    }
  });
})();
