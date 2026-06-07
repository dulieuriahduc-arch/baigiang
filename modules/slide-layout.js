/* Slide Layout Tool (teacher)
 * Lightweight UI for controlling teacher slide viewport: scale + preset colors.
 * Used by teacher.html.
 */
(function () {
  const SlideLayout = {};

  const DEFAULT_STATE = {
    scale: 1.0,
    layout: 'default', // default | compact | spacious
    theme: 'neutral' // neutral | blue | green | amber
  };

  function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  }

  function getThemeVars(theme) {
    switch (String(theme || '').toLowerCase()) {
      case 'blue':
        return {
          bg: '#eff6ff',
          border: '#bfdbfe',
          chrome: '#ffffff'
        };
      case 'green':
        return {
          bg: '#ecfdf5',
          border: '#bbf7d0',
          chrome: '#ffffff'
        };
      case 'amber':
        return {
          bg: '#fffbeb',
          border: '#fde68a',
          chrome: '#ffffff'
        };
      case 'neutral':
      default:
        return {
          bg: '#ffffff',
          border: '#e2e8f0',
          chrome: '#ffffff'
        };
    }
  }

  function getLayoutVars(layout) {
    switch (String(layout || '').toLowerCase()) {
      case 'compact':
        return { padding: '14px', radius: '14px' };
      case 'spacious':
        return { padding: '30px', radius: '18px' };
      case 'default':
      default:
        return { padding: '22px', radius: '16px' };
    }
  }

  function applyToTeacher(state) {
    const s = Object.assign({}, DEFAULT_STATE, state || {});
    const scale = clamp(s.scale, 0.6, 1.4);
    const themeVars = getThemeVars(s.theme);
    const layoutVars = getLayoutVars(s.layout);

    try {
      if (typeof window.applyTeacherSlideLayout === 'function') {
        window.applyTeacherSlideLayout({
          scale,
          viewportBg: themeVars.bg,
          viewportBorder: themeVars.border,
          viewportRadius: layoutVars.radius,
          canvasPadding: layoutVars.padding
        });
      }
    } catch (_) {}

    return { scale, layout: s.layout, theme: s.theme };
  }

  SlideLayout.renderHtml = function (containerId, initialState) {
    const st = Object.assign({}, DEFAULT_STATE, initialState || {});

    return `
      <div style="padding: 14px; background: #f8f9fa; border-radius: 8px; border: 1px solid #e2e8f0;">
        <div style="font-size: 12px; color:#475569; font-weight:900; margin-bottom:10px;">🎛️ Slide layout</div>

        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end;">
          <div style="flex:1; min-width:180px;">
            <div style="font-size: 12px; color:#475569; font-weight:800; margin-bottom:6px;">Bố cục</div>
            <select id="${containerId}_layout" style="width:100%; padding:8px 10px; border-radius:8px; border:1px solid #cbd5e1; background:#fff; font-weight:800;">
              <option value="default" ${st.layout === 'default' ? 'selected' : ''}>Mặc định</option>
              <option value="compact" ${st.layout === 'compact' ? 'selected' : ''}>Gọn</option>
              <option value="spacious" ${st.layout === 'spacious' ? 'selected' : ''}>Thoáng</option>
            </select>
          </div>

          <div style="flex:1; min-width:180px;">
            <div style="font-size: 12px; color:#475569; font-weight:800; margin-bottom:6px;">Màu nền</div>
            <select id="${containerId}_theme" style="width:100%; padding:8px 10px; border-radius:8px; border:1px solid #cbd5e1; background:#fff; font-weight:800;">
              <option value="neutral" ${st.theme === 'neutral' ? 'selected' : ''}>Trắng (nhẹ)</option>
              <option value="blue" ${st.theme === 'blue' ? 'selected' : ''}>Xanh dương</option>
              <option value="green" ${st.theme === 'green' ? 'selected' : ''}>Xanh lá</option>
              <option value="amber" ${st.theme === 'amber' ? 'selected' : ''}>Vàng</option>
            </select>
          </div>

          <div style="flex:1; min-width:220px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:6px;">
              <div style="font-size: 12px; color:#475569; font-weight:800;">Thu phóng</div>
              <div id="${containerId}_scaleLabel" style="font-size: 12px; color:#334155; font-weight:900;">${Math.round(clamp(st.scale, 0.6, 1.4) * 100)}%</div>
            </div>
            <input id="${containerId}_scale" type="range" min="60" max="140" value="${Math.round(clamp(st.scale, 0.6, 1.4) * 100)}" style="width:100%;" />
          </div>
        </div>

        <div style="margin-top:10px; font-size:12px; color:#64748b; font-weight:700;">
          Áp dụng ngay khi thay đổi.
        </div>
      </div>
    `;
  };

  SlideLayout.mount = function (containerId, initialState) {
    const host = document.getElementById(containerId);
    if (!host) return;

    const state = Object.assign({}, DEFAULT_STATE, initialState || {});
    host.innerHTML = SlideLayout.renderHtml(containerId, state);

    const layoutEl = document.getElementById(`${containerId}_layout`);
    const themeEl = document.getElementById(`${containerId}_theme`);
    const scaleEl = document.getElementById(`${containerId}_scale`);
    const scaleLabel = document.getElementById(`${containerId}_scaleLabel`);

    const applyFromUi = () => {
      const next = {
        layout: layoutEl ? String(layoutEl.value || 'default') : 'default',
        theme: themeEl ? String(themeEl.value || 'neutral') : 'neutral',
        scale: clamp((Number(scaleEl ? scaleEl.value : 100) || 100) / 100, 0.6, 1.4)
      };

      if (scaleLabel) scaleLabel.textContent = `${Math.round(next.scale * 100)}%`;
      const applied = applyToTeacher(next);
      SlideLayout._state = applied;
    };

    if (layoutEl) layoutEl.addEventListener('change', applyFromUi);
    if (themeEl) themeEl.addEventListener('change', applyFromUi);
    if (scaleEl) scaleEl.addEventListener('input', applyFromUi);

    // Initial apply
    applyFromUi();
  };

  window.SlideLayout = SlideLayout;
})();
