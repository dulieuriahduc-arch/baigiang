(function () {
  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function rgbToHex(rgb) {
    const m = String(rgb || '').match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) return null;
    const r = clamp(parseInt(m[1], 10) || 0, 0, 255);
    const g = clamp(parseInt(m[2], 10) || 0, 0, 255);
    const b = clamp(parseInt(m[3], 10) || 0, 0, 255);
    const to2 = (x) => x.toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }

  function normalizeHexColor(value) {
    const s = String(value || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      const r = s[1];
      const g = s[2];
      const b = s[3];
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    const hex = rgbToHex(s);
    if (hex) return hex.toLowerCase();
    return null;
  }

  function createToolbar() {
    const bar = document.createElement('div');
    bar.id = 'mmInlineToolbar';
    bar.style.position = 'fixed';
    bar.style.zIndex = '99999';
    bar.style.display = 'none';
    bar.style.gap = '6px';
    bar.style.alignItems = 'center';
    bar.style.padding = '6px 8px';
    bar.style.borderRadius = '10px';
    bar.style.border = '1px solid rgba(148,163,184,0.35)';
    bar.style.background = 'rgba(255,255,255,0.94)';
    bar.style.color = '#0f172a';
    bar.style.boxShadow = '0 8px 24px rgba(15,23,42,0.12)';
    bar.style.backdropFilter = 'blur(6px)';
    bar.style.fontFamily = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

    const mkBtn = (label, cmd, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.cmd = cmd;
      b.title = title;
      b.style.fontSize = '12px';
      b.style.fontWeight = '800';
      b.style.padding = '6px 8px';
      b.style.borderRadius = '8px';
      b.style.border = '1px solid rgba(148,163,184,0.45)';
      b.style.background = 'rgba(255,255,255,0.92)';
      b.style.cursor = 'pointer';
      b.style.userSelect = 'none';
      return b;
    };

    const bBold = mkBtn('B', 'bold', 'Đậm (Ctrl+B)');
    const bItalic = mkBtn('I', 'italic', 'Nghiêng (Ctrl+I)');
    const bUnderline = mkBtn('U', 'underline', 'Gạch chân (Ctrl+U)');

    const color = document.createElement('input');
    color.type = 'color';
    color.value = '#0f172a';
    color.title = 'Màu chữ';
    color.style.width = '34px';
    color.style.height = '30px';
    color.style.padding = '0';
    color.style.border = '0';
    color.style.background = 'transparent';
    color.style.cursor = 'pointer';

    bar.appendChild(bBold);
    bar.appendChild(bItalic);
    bar.appendChild(bUnderline);
    bar.appendChild(color);

    // Prevent blur of editor when clicking toolbar
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    return { bar, color };
  }

  function positionToolbar(bar, labelEl) {
    const r = labelEl.getBoundingClientRect();
    const x = clamp(r.left, 8, window.innerWidth - 200);
    const y = clamp(r.top - 42, 8, window.innerHeight - 80);
    bar.style.left = `${Math.round(x)}px`;
    bar.style.top = `${Math.round(y)}px`;
  }

  function enable() {
    if (enable.__enabled) return;
    enable.__enabled = true;

    const { bar, color } = createToolbar();
    document.body.appendChild(bar);

    let active = null;

    const showFor = (labelEl) => {
      active = labelEl;
      positionToolbar(bar, labelEl);
      bar.style.display = 'flex';
      // try to reflect current color
      try {
        const c = document.queryCommandValue && document.queryCommandValue('foreColor');
        const hex = normalizeHexColor(c);
        if (hex) color.value = hex;
      } catch {}
    };

    const hide = () => {
      active = null;
      bar.style.display = 'none';
    };

    document.addEventListener('scroll', () => {
      if (!active) return;
      positionToolbar(bar, active);
    }, true);

    window.addEventListener('resize', () => {
      if (!active) return;
      positionToolbar(bar, active);
    });

    document.addEventListener('focusin', (e) => {
      const t = e && e.target;
      if (!t || !(t instanceof Element)) return;
      if (!t.classList || !t.classList.contains('mm-label')) return;
      if (!t.isContentEditable) return;
      showFor(t);
    }, true);

    document.addEventListener('focusout', (e) => {
      const t = e && e.target;
      if (!t || !(t instanceof Element)) return;
      if (active && t === active) {
        // Delay hide to allow click into toolbar to keep focus
        window.setTimeout(() => {
          const ae = document.activeElement;
          if (ae && bar.contains(ae)) return;
          hide();
        }, 0);
      }
    }, true);

    document.addEventListener('selectionchange', () => {
      if (!active) return;
      positionToolbar(bar, active);
    });

    bar.addEventListener('click', (e) => {
      const btn = e && e.target && e.target.closest ? e.target.closest('button[data-cmd]') : null;
      if (!btn) return;
      const cmd = btn.getAttribute('data-cmd');
      if (!cmd) return;
      try {
        document.execCommand(cmd, false, null);
      } catch {}
      if (active && active.focus) active.focus();
    });

    color.addEventListener('input', () => {
      const v = normalizeHexColor(color.value);
      if (!v) return;
      try {
        document.execCommand('foreColor', false, v);
      } catch {}
      if (active && active.focus) active.focus();
    });
  }

  window.MindmapInlineToolbar = { enable };
})();
