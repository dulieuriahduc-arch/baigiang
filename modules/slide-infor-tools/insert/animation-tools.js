(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  // Icons
  const ICON_ANIM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>';
  const ICON_ADD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>';
  const ICON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  const ICON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>';

  // Lấy animation của element
  function getEnterAnim(el) {
    const list = Array.isArray(el?.animations) ? el.animations : [];
    for (const a of list) {
      if (a && typeof a === 'object' && String(a.group || '').trim() === 'enter') {
        return a;
      }
    }
    return null;
  }

  // Danh sách hiệu ứng
  function getAnimEffects() {
    if (window.SliAnimations && typeof window.SliAnimations.listEffects === 'function') {
      return window.SliAnimations.listEffects({ group: 'enter' }) || [];
    }
    // Fallback list
    return [
      { id: 'fadeIn', label: 'Fade In' },
      { id: 'slideInLeft', label: 'Slide từ trái' },
      { id: 'slideInRight', label: 'Slide từ phải' },
      { id: 'slideInTop', label: 'Slide từ trên' },
      { id: 'slideInBottom', label: 'Slide từ dưới' },
      { id: 'zoomIn', label: 'Zoom In' },
      { id: 'bounceIn', label: 'Bounce In' }
    ];
  }

  // ===== Tool 1: Hiệu ứng Enter (dropdown) =====
  S.registerEditorTool({
    id: 'anim.enter',
    row: 1,
    group: 'Animation',
    order: 1,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = !!el;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.style.minWidth = '90px';
      sel.title = 'Hiệu ứng vào';
      sel.disabled = !ok;

      const effects = getAnimEffects();
      const curAnim = ok ? getEnterAnim(el) : null;
      const curType = curAnim ? String(curAnim.type || '').trim() : '';

      // Option không hiệu ứng
      const o0 = document.createElement('option');
      o0.value = '';
      o0.textContent = '(Không)';
      if (!curType) o0.selected = true;
      sel.appendChild(o0);

      effects.forEach((it) => {
        const v = String(it?.id || '').trim();
        const t = String(it?.label || v);
        if (!v) return;
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        if (v === curType) o.selected = true;
        sel.appendChild(o);
      });

      sel.addEventListener('change', () => {
        const cur = ctx.getSelected();
        if (!cur) return;
        const newType = String(sel.value || '').trim();
        
        if (!Array.isArray(cur.animations)) cur.animations = [];
        
        // Tìm và cập nhật hoặc thêm mới
        let found = false;
        for (const a of cur.animations) {
          if (a && typeof a === 'object' && String(a.group || '').trim() === 'enter') {
            if (newType) {
              a.type = newType;
            } else {
              // Xóa animation
              const idx = cur.animations.indexOf(a);
              if (idx >= 0) cur.animations.splice(idx, 1);
            }
            found = true;
            break;
          }
        }
        
        if (!found && newType) {
          cur.animations.push({
            type: newType,
            group: 'enter',
            params: { durationMs: 450, delayMs: 0, trigger: 'auto' }
          });
        }
        
        const elId = String(cur.id || '');
        ctx.notifyUiChanged(true);

        // Preview hiệu ứng ngay trên canvas (đợi sau khi render xong)
        if (newType && elId && window.SliAnimations && typeof window.SliAnimations.previewEffect === 'function') {
          requestAnimationFrame(() => {
            try {
              const canvasWrap = ctx.canvasWrap;
              if (canvasWrap) {
                const node = canvasWrap.querySelector(`[data-el="${CSS.escape(elId)}"]`);
                if (node) {
                  window.SliAnimations.previewEffect(newType, node, cur);
                }
              }
            } catch (_) {}
          });
        }
      });

      wrap.appendChild(sel);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 2: Kích hoạt (Start) =====
  S.registerEditorTool({
    id: 'anim.trigger',
    row: 1,
    group: 'Animation',
    order: 2,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const anim = el ? getEnterAnim(el) : null;
      const ok = !!anim;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.textContent = 'Start:';
      lab.style.cssText = 'font-size:11px; font-weight:700; color:#64748b; margin-right:4px;';

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.style.minWidth = '70px';
      sel.title = 'Kích hoạt';
      sel.disabled = !ok;

      const curTrigger = anim?.params?.trigger || 'auto';

      const opts = [
        { v: 'auto', t: 'Tự động' },
        { v: 'click', t: 'Bấm chuột' }
      ];

      opts.forEach(({ v, t }) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        if (v === curTrigger) o.selected = true;
        sel.appendChild(o);
      });

      sel.addEventListener('change', () => {
        const cur = ctx.getSelected();
        const a = cur ? getEnterAnim(cur) : null;
        if (!a) return;
        if (!a.params || typeof a.params !== 'object') a.params = {};
        a.params.trigger = String(sel.value || 'auto');
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(sel);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 3: Duration =====
  S.registerEditorTool({
    id: 'anim.duration',
    row: 1,
    group: 'Animation',
    order: 3,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const anim = el ? getEnterAnim(el) : null;
      const ok = !!anim;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.textContent = 'Dur:';
      lab.style.cssText = 'font-size:11px; font-weight:700; color:#64748b; margin-right:4px;';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'number';
      input.min = '0';
      input.max = '20000';
      input.style.width = '60px';
      input.title = 'Duration (ms)';
      input.disabled = !ok;
      input.value = String(anim?.params?.durationMs ?? 450);

      input.addEventListener('change', () => {
        const cur = ctx.getSelected();
        const a = cur ? getEnterAnim(cur) : null;
        if (!a) return;
        if (!a.params || typeof a.params !== 'object') a.params = {};
        a.params.durationMs = Math.max(0, Math.min(20000, parseInt(input.value, 10) || 450));
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 4: Delay =====
  S.registerEditorTool({
    id: 'anim.delay',
    row: 1,
    group: 'Animation',
    order: 4,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const anim = el ? getEnterAnim(el) : null;
      const ok = !!anim;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.textContent = 'Delay:';
      lab.style.cssText = 'font-size:11px; font-weight:700; color:#64748b; margin-right:4px;';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'number';
      input.min = '0';
      input.max = '20000';
      input.style.width = '60px';
      input.title = 'Delay (ms)';
      input.disabled = !ok;
      input.value = String(anim?.params?.delayMs ?? 0);

      input.addEventListener('change', () => {
        const cur = ctx.getSelected();
        const a = cur ? getEnterAnim(cur) : null;
        if (!a) return;
        if (!a.params || typeof a.params !== 'object') a.params = {};
        a.params.delayMs = Math.max(0, Math.min(20000, parseInt(input.value, 10) || 0));
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });

  // ===== Tool 5: Move Earlier =====
  S.registerEditorTool({
    id: 'anim.moveUp',
    row: 1,
    group: 'Animation',
    order: 5,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const anim = el ? getEnterAnim(el) : null;
      const ok = !!anim;

      const btn = ctx.createIconButton({
        title: 'Di chuyển lên (chạy sớm hơn)',
        label: '↑',
        iconSvg: ICON_UP
      });
      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur) return;
        const curOrder = Number(cur.animOrder);
        cur.animOrder = Number.isFinite(curOrder) ? curOrder - 1 : -1;
        ctx.notifyUiChanged(true);
      });

      host.appendChild(btn);
    }
  });

  // ===== Tool 6: Move Later =====
  S.registerEditorTool({
    id: 'anim.moveDown',
    row: 1,
    group: 'Animation',
    order: 6,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const anim = el ? getEnterAnim(el) : null;
      const ok = !!anim;

      const btn = ctx.createIconButton({
        title: 'Di chuyển xuống (chạy muộn hơn)',
        label: '↓',
        iconSvg: ICON_DOWN
      });
      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur) return;
        const curOrder = Number(cur.animOrder);
        cur.animOrder = Number.isFinite(curOrder) ? curOrder + 1 : 1;
        ctx.notifyUiChanged(true);
      });

      host.appendChild(btn);
    }
  });
})();
