(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON_FX = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.3L18 9l-4.2 1.7L12 15l-1.8-4.3L6 9l4.2-1.7L12 3z"/><path d="M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z"/></svg>';
  const ICON_MINUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>';
  const ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';

  const PRESETS = [
    { key: 'none', label: 'FX: Goc' },
    { key: 'bright', label: 'FX: Sang' },
    { key: 'contrast', label: 'FX: Tuong phan' },
    { key: 'grayscale', label: 'FX: Den trang' },
    { key: 'sepia', label: 'FX: Co dien' }
  ];

  function getImageEl(ctx) {
    const el = ctx.getSelected();
    if (!el || String(el.type) !== 'image') return null;
    if (!el.style || typeof el.style !== 'object') el.style = {};
    return el;
  }

  function getPresetIndex(key) {
    const idx = PRESETS.findIndex((p) => p.key === key);
    return idx >= 0 ? idx : 0;
  }

  function clamp(v, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  S.registerEditorTool({
    id: 'image.effects.preset',
    row: 2,
    group: 'Media',
    order: 31,
    render: ({ ctx, host }) => {
      const el = getImageEl(ctx);
      const ok = !!el;
      const key = ok ? String(el.style._imgEffect || 'none').trim().toLowerCase() : 'none';
      const idx = getPresetIndex(key);
      const btn = ctx.createIconButton({
        title: 'Doi hieu ung anh',
        label: PRESETS[idx].label,
        iconSvg: ICON_FX
      });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = getImageEl(ctx);
        if (!cur) return;
        const curKey = String(cur.style._imgEffect || 'none').trim().toLowerCase();
        const curIdx = getPresetIndex(curKey);
        const next = PRESETS[(curIdx + 1) % PRESETS.length];
        cur.style._imgEffect = next.key;
        if (!Number.isFinite(Number(cur.style._imgFxStrength))) cur.style._imgFxStrength = 1;
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });

  S.registerEditorTool({
    id: 'image.effects.minus',
    row: 2,
    group: 'Media',
    order: 32,
    render: ({ ctx, host }) => {
      const el = getImageEl(ctx);
      const ok = !!el;
      const strength = ok ? clamp(el.style._imgFxStrength, 0, 2) : 1;
      const btn = ctx.createIconButton({
        title: 'Giam muc do hieu ung anh',
        label: 'FX-',
        iconSvg: ICON_MINUS
      });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = getImageEl(ctx);
        if (!cur) return;
        const curStrength = clamp(cur.style._imgFxStrength, 0, 2);
        cur.style._imgFxStrength = Math.max(0, Number((curStrength - 0.2).toFixed(2)));
        if (!cur.style._imgEffect) cur.style._imgEffect = 'bright';
        ctx.notifyUiChanged(true);
      });
      if (ok) {
        btn.title = `Giam hieu ung (${strength.toFixed(1)})`;
      }
      host.appendChild(btn);
    }
  });

  S.registerEditorTool({
    id: 'image.effects.plus',
    row: 2,
    group: 'Media',
    order: 33,
    render: ({ ctx, host }) => {
      const el = getImageEl(ctx);
      const ok = !!el;
      const strength = ok ? clamp(el.style._imgFxStrength, 0, 2) : 1;
      const btn = ctx.createIconButton({
        title: 'Tang muc do hieu ung anh',
        label: 'FX+',
        iconSvg: ICON_PLUS
      });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = getImageEl(ctx);
        if (!cur) return;
        const curStrength = clamp(cur.style._imgFxStrength, 0, 2);
        cur.style._imgFxStrength = Math.min(2, Number((curStrength + 0.2).toFixed(2)));
        if (!cur.style._imgEffect) cur.style._imgEffect = 'bright';
        ctx.notifyUiChanged(true);
      });
      if (ok) {
        btn.title = `Tang hieu ung (${strength.toFixed(1)})`;
      }
      host.appendChild(btn);
    }
  });
})();
