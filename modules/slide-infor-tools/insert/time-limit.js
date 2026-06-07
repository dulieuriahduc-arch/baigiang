(function () {
  'use strict';

  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 've.timeLimit',
    row: 1,
    group: 'Insert',
    order: 5, // Ngay sau questionType (4.5), trước slideLayout (8)
    isVisible: ({ ctx }) => {
      if (typeof ctx.getTimeLimitSec !== 'function') return false;
      if (typeof ctx.getQuestionType !== 'function') return false;
      const t = String(ctx.getQuestionType() || '');
      const VALID = new Set(['choice','multiple','boolean','fill','fillkeotha','fillblank','sort','sapxepcau','ghepnoi','ghephinh','quantam','binhchonsao','essay','upload','peergrade','rubric']);
      return VALID.has(t);
    },
    render: ({ ctx, host }) => {
      const getSec = ctx.getTimeLimitSec;
      const setSec = ctx.setTimeLimitSec;
      if (typeof getSec !== 'function') return;

      const sec = Number(getSec()) || 0;

      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:3px;padding:2px 8px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:12px;font-weight:700;color:#1e40af;white-space:nowrap;cursor:pointer;height:28px;';
      wrap.title = 'Thời gian trả lời câu hỏi';

      const icon = document.createElement('span');
      icon.style.cssText = 'font-size:13px;line-height:1;';
      icon.textContent = '⏱';

      const label = document.createElement('span');
      label.textContent = 'TG';

      const sel = document.createElement('select');
      sel.style.cssText = 'border:none;background:transparent;font-size:12px;font-weight:800;color:#1e40af;padding:0 1px;cursor:pointer;appearance:none;-webkit-appearance:none;max-width:48px;outline:none;';

      [
        { v: '', label: '∞' },
        { v: '5', label: '0:05' },
        { v: '10', label: '0:10' },
        { v: '15', label: '0:15' },
        { v: '20', label: '0:20' },
        { v: '30', label: '0:30' },
        { v: '50', label: '0:50' },
        { v: '60', label: '1:00' },
      ].forEach(({ v, label }) => {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = label;
        if ((!v && !sec) || (v && Number(v) === sec)) opt.selected = true;
        sel.appendChild(opt);
      });

      sel.onchange = (e) => {
        e.stopPropagation();
        if (typeof setSec === 'function') setSec(Number(sel.value) || 0);
      };

      const arrow = document.createElement('span');
      arrow.style.cssText = 'font-size:9px;color:#60a5fa;pointer-events:none;';
      arrow.textContent = '▾';

      wrap.appendChild(icon);
      wrap.appendChild(label);
      wrap.appendChild(sel);
      wrap.appendChild(arrow);
      host.appendChild(wrap);
    }
  });
})();
