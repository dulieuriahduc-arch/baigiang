/**
 * Slide Renderer - Essay (Tự luận) v2
 * 
 * Teacher: Slide hiển thị bình thường + popup floating ở cạnh được chọn
 *   - Nút bấm hiện số bài nộp, click mở popup danh sách bài
 *   - Chấm bằng cách chọn số (1-10) giống paint
 *   - Trả bài, hủy bài, giao chấm chéo
 * 
 * Student: Slide hiển thị bình thường + popup floating canvas editor
 *   - Popup nổi, kéo thả, phóng to/thu nhỏ, resize
 *   - Toolbar: Bold, Italic, Underline, chèn ảnh, đính kèm file
 *   - Nút nộp bài, nhận lại bài sửa
 */
(function() {
  'use strict';

  const utils = window.SlideRenderUtils;
  const getModeration = () => window.ContentModeration;

  // ===== CSS inject =====
  function ensureStyles() {
    if (document.getElementById('essayV2Css')) return;
    const s = document.createElement('style');
    s.id = 'essayV2Css';
    s.textContent = `
      .essay-trigger{position:absolute;z-index:100;cursor:pointer;user-select:none;background:rgba(245,158,11,.95);color:#fff;border:none;border-radius:8px;padding:6px 14px;font-weight:900;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.25);display:flex;align-items:center;gap:6px;transition:all .2s}
      .essay-trigger:hover{background:#d97706;transform:scale(1.05)}
      .essay-trigger .badge{background:#fff;color:#d97706;border-radius:999px;min-width:20px;height:20px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;padding:0 5px}
      .essay-trigger.pos-top{top:8px;left:50%;transform:translateX(-50%)}
      .essay-trigger.pos-bottom{bottom:8px;left:50%;transform:translateX(-50%)}
      .essay-trigger.pos-left{left:8px;top:50%;transform:translateY(-50%)}
      .essay-trigger.pos-right{right:8px;top:50%;transform:translateY(-50%)}

      .essay-t-popup{position:fixed;z-index:10000;background:rgba(15,23,42,.98);border:1px solid rgba(148,163,184,.3);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.5);display:none;flex-direction:column;overflow:hidden;backdrop-filter:blur(12px);min-width:360px;min-height:300px;resize:both}
      .essay-t-popup.sz-s{width:420px;height:440px;top:50%;left:50%;transform:translate(-50%,-50%)}
      .essay-t-popup.sz-l{width:90vw;height:85vh;top:5vh;left:5vw;transform:none}
      .essay-t-popup.vis{display:flex}
      .essay-t-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:rgba(15,23,42,.95);border-bottom:1px solid rgba(148,163,184,.2);cursor:move;user-select:none}
      .essay-t-hdr .tt{font-weight:900;font-size:14px;color:#fbbf24}
      .essay-t-hdr .acts{display:flex;gap:6px}
      .essay-t-hdr .acts button{border:1px solid rgba(148,163,184,.3);background:rgba(148,163,184,.1);color:#e5e7eb;border-radius:6px;padding:4px 10px;font-size:13px;cursor:pointer;font-weight:700}
      .essay-t-hdr .acts button:hover{background:rgba(148,163,184,.25)}
      .essay-t-body{flex:1;min-height:0;overflow-y:auto;padding:10px}

      .essay-sc{background:rgba(30,41,59,.8);border:1px solid rgba(148,163,184,.2);border-radius:10px;padding:10px;margin-bottom:8px;transition:border-color .2s}
      .essay-sc.graded{border-color:rgba(34,197,94,.4)}
      .essay-sc.flagged{border-color:rgba(239,68,68,.4)}
      .essay-sc.returned{border-color:rgba(245,158,11,.4);opacity:.7}
      .essay-sc-hdr{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
      .essay-sc-name{font-weight:900;font-size:13px;color:#e5e7eb}
      .essay-sc-time{font-size:11px;color:#94a3b8;font-weight:700}
      .essay-sc-acts{display:flex;gap:4px;margin-left:auto;flex-wrap:wrap}
      .essay-sc-acts button{border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;transition:all .15s}
      .essay-btn-view{background:#0f766e;color:#fff}
      .essay-btn-grade{background:#3b82f6;color:#fff}
      .essay-btn-return{background:#f59e0b;color:#fff}
      .essay-btn-reject{background:#ef4444;color:#fff}

      .essay-gi{display:none;margin-top:8px;padding:8px;background:rgba(15,23,42,.6);border-radius:8px;border:1px solid rgba(148,163,184,.15)}
      .essay-gi.open{display:block}
      .essay-gn-row{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px}
      .essay-gn{width:32px;height:32px;border:2px solid rgba(251,191,36,.3);background:rgba(251,191,36,.08);border-radius:8px;cursor:pointer;font-size:14px;font-weight:900;color:#fbbf24;display:flex;align-items:center;justify-content:center;transition:all .15s}
      .essay-gn:hover{background:rgba(251,191,36,.2);border-color:#fbbf24}
      .essay-gn.active{background:#fbbf24;color:#0f172a;border-color:#fbbf24}

      .essay-s-popup{position:fixed;z-index:10002;background:#fff;border:2px solid #3b82f6;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;min-width:320px;min-height:250px;resize:both}
      .essay-s-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:#1e40af;color:#fff;cursor:move;user-select:none}
      .essay-s-hdr .tt{font-weight:900;font-size:13px}
      .essay-s-hdr .acts{display:flex;gap:4px}
      .essay-s-hdr .acts button{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.15);color:#fff;border-radius:5px;padding:3px 8px;font-size:12px;cursor:pointer;font-weight:700}
      .essay-s-tb{display:flex;gap:3px;padding:6px 8px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;flex-wrap:wrap;align-items:center}
      .essay-s-tb button{padding:4px 8px;border:1px solid #cbd5e1;background:#fff;border-radius:4px;cursor:pointer;font-size:13px;transition:all .1s}
      .essay-s-tb button:hover{background:#e2e8f0}
      .essay-s-ed{flex:1;min-height:100px;padding:12px;overflow-y:auto;outline:none;line-height:1.65;font-size:14px;color:#1e293b}
      .essay-s-ed:empty::before{content:attr(data-placeholder);color:#94a3b8;font-style:italic}
      .essay-s-ft{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#f8fafc;border-top:1px solid #e2e8f0;gap:8px;flex-wrap:wrap}
      .essay-s-ft .cnt{font-size:11px;color:#64748b;font-weight:700}
      .essay-s-ft .sub-btn{background:#1e5a7e;color:#fff;border:none;border-radius:8px;padding:8px 20px;font-weight:900;font-size:13px;cursor:pointer}
      .essay-s-ft .sub-btn:disabled{opacity:.5;cursor:not-allowed}
      .essay-s-fb{padding:4px 12px;text-align:center;font-weight:800;font-size:12px}
      .essay-s-files{padding:4px 12px;display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid #e2e8f0;background:#f8fafc}
      .essay-s-fi{position:relative;border:1px solid #e2e8f0;border-radius:6px;padding:4px;background:#fff;max-width:120px}
      .essay-s-fi img{max-width:100%;max-height:80px;border-radius:4px}
      .essay-s-fi .rm{position:absolute;top:-4px;right:-4px;width:16px;height:16px;background:#ef4444;color:#fff;border:none;border-radius:50%;font-size:9px;cursor:pointer;display:flex;align-items:center;justify-content:center}
      .essay-ret-notice{background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:8px 12px;margin:0 12px;font-size:12px;font-weight:700;color:#92400e;display:none;align-items:center;gap:6px}
      .essay-ret-notice.vis{display:flex}
      .essay-overlay{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:9999;display:none}
      .essay-overlay.vis{display:block}
    `;
    document.head.appendChild(s);
  }

  // ===== DRAG =====
  function makeDraggable(el, handle) {
    let on = false, sx = 0, sy = 0, ox = 0, oy = 0;
    const md = (cx, cy) => { on = true; sx = cx; sy = cy; const r = el.getBoundingClientRect(); ox = r.left; oy = r.top; el.style.transition = 'none'; };
    const mm = (cx, cy) => { if (!on) return; el.style.left = (ox + cx - sx) + 'px'; el.style.top = (oy + cy - sy) + 'px'; el.style.transform = 'none'; el.style.right = 'auto'; el.style.bottom = 'auto'; };
    const mu = () => { on = false; };
    handle.addEventListener('mousedown', e => { if (e.target.tagName === 'BUTTON') return; md(e.clientX, e.clientY); e.preventDefault(); });
    document.addEventListener('mousemove', e => mm(e.clientX, e.clientY));
    document.addEventListener('mouseup', mu);
    handle.addEventListener('touchstart', e => { if (e.target.tagName === 'BUTTON') return; const t = e.touches[0]; md(t.clientX, t.clientY); }, { passive: true });
    document.addEventListener('touchmove', e => { const t = e.touches[0]; mm(t.clientX, t.clientY); }, { passive: true });
    document.addEventListener('touchend', mu);
  }

  function esc(s) { return utils?.escapeHtml?.(s) || String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fmtTime(ts) { try { return new Date(ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); } catch(_) { return ''; } }

  // ============================================================
  const EssayRenderer = {
    render(host, slide, opts) {
      ensureStyles();
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const sn = opts?.slideNumber || 1;
      return mode === 'student'
        ? this.renderStudent(host, q, sn, opts)
        : this.renderTeacher(host, q, sn, opts);
    },

    // ==================== TEACHER ====================
    renderTeacher(host, q, sn) {
      const contentHtml = utils?.renderQuestionContent?.(q) || '';
      const titleHtml = utils?.renderTitle?.(q) || '';
      const pos = q.essayPopupPosition || 'right';

      host.innerHTML = `
        <div class="slide-content essay-slide teacher-view" style="position:relative;height:100%;display:flex;flex-direction:column;">
          ${titleHtml}
          <div style="flex:1;min-height:0;overflow:auto;padding:12px;">
            ${contentHtml && contentHtml.trim() ? contentHtml : '<div style="color:#94a3b8;text-align:center;padding:40px;font-size:18px;">Nội dung câu hỏi tự luận</div>'}
          </div>
          <button class="essay-trigger pos-${pos}" id="eTrig${sn}">✍️ Bài nộp <span class="badge" id="eBadge${sn}">0</span></button>
        </div>
      `;
      try { utils?.mountQuestionCanvasScale?.(host); } catch(_) {}
      this._tPopup(sn, q);
      return true;
    },

    _tPopup(sn, q) {
      const pid = `eTPopup${sn}`;
      let popup = document.getElementById(pid);
      let overlay = document.getElementById(`eOv${sn}`);
      if (!popup) {
        overlay = document.createElement('div');
        overlay.id = `eOv${sn}`;
        overlay.className = 'essay-overlay';
        document.body.appendChild(overlay);

        popup = document.createElement('div');
        popup.id = pid;
        popup.className = 'essay-t-popup sz-s';
        popup.innerHTML = `
          <div class="essay-t-hdr" id="eTHdr${sn}">
            <span class="tt">✍️ Bài nộp - Slide ${sn}</span>
            <div class="acts">
              <button id="eTSz${sn}" title="Phóng to/Thu nhỏ">⛶</button>
              <button id="eTHist${sn}" title="Lịch sử">📋</button>
              <button id="eTCl${sn}" title="Đóng">✕</button>
            </div>
          </div>
          <div class="essay-t-body" id="eTBody${sn}">
            <div style="text-align:center;color:#94a3b8;padding:30px;">Đang tải...</div>
          </div>
        `;
        document.body.appendChild(popup);
        makeDraggable(popup, popup.querySelector(`#eTHdr${sn}`));
      }

      const trigger = document.getElementById(`eTrig${sn}`);
      const closeBtn = document.getElementById(`eTCl${sn}`);
      const sizeBtn = document.getElementById(`eTSz${sn}`);
      const histBtn = document.getElementById(`eTHist${sn}`);

      const show = () => { popup.classList.add('vis'); overlay.classList.add('vis'); this._tLoad(sn, q); };
      const hide = () => { popup.classList.remove('vis'); overlay.classList.remove('vis'); };

      trigger?.addEventListener('click', () => popup.classList.contains('vis') ? hide() : show());
      closeBtn?.addEventListener('click', hide);
      overlay?.addEventListener('click', hide);
      sizeBtn?.addEventListener('click', () => {
        const sm = popup.classList.contains('sz-s');
        popup.classList.toggle('sz-s', !sm);
        popup.classList.toggle('sz-l', sm);
        if (sm) { popup.style.left = ''; popup.style.top = ''; popup.style.transform = ''; }
      });
      histBtn?.addEventListener('click', () => this._tHist(sn, q));

      // Socket realtime
      if (window.socket) {
        window.socket.on('studentSubmitted', data => {
          if (Number(data.slideNumber) !== sn) return;
          const b = document.getElementById(`eBadge${sn}`);
          if (b) b.textContent = Number(b.textContent || 0) + 1;
          if (popup.classList.contains('vis')) this._tLoad(sn, q);
        });
      }
      this._tLoad(sn, q, true);
    },

    async _tLoad(sn, q, countOnly) {
      try {
        const res = await fetch(`/api/submissions/${sn}`);
        const data = await res.json();
        const badge = document.getElementById(`eBadge${sn}`);
        const body = document.getElementById(`eTBody${sn}`);
        const subs = (data.success && Array.isArray(data.submissions)) ? data.submissions : [];
        if (badge) badge.textContent = subs.length;
        if (countOnly || !body) return;

        const ms = Number(q?.maxScore) || 10;
        if (!subs.length) { body.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:30px;">Chưa có bài nộp</div>'; return; }

        body.innerHTML = `
          <div style="margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span style="font-size:12px;color:#94a3b8;font-weight:800;">${subs.length} bài, ${subs.filter(s=>s.graded).length} đã chấm</span>
            <button id="eAssign${sn}" style="border:none;background:#8b5cf6;color:#fff;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;">🔀 Giao chấm</button>
            <button id="eRefr${sn}" style="border:none;background:rgba(148,163,184,.15);color:#e5e7eb;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;">🔄</button>
          </div>
          ${subs.map((sub, i) => this._tCard(sub, i, sn, ms)).join('')}
        `;

        document.getElementById(`eRefr${sn}`)?.addEventListener('click', () => this._tLoad(sn, q));
        document.getElementById(`eAssign${sn}`)?.addEventListener('click', () => this._tAssign(sn));

        subs.forEach((sub, i) => {
          const p = `eS${sn}_${i}`;
          document.getElementById(`${p}_v`)?.addEventListener('click', () => this._tView(sub));
          document.getElementById(`${p}_g`)?.addEventListener('click', () => {
            document.getElementById(`${p}_gp`)?.classList.toggle('open');
          });
          document.querySelectorAll(`#${p}_gp .essay-gn`).forEach(btn => {
            btn.addEventListener('click', () => {
              const sc = Number(btn.dataset.score);
              document.querySelectorAll(`#${p}_gp .essay-gn`).forEach(b => b.classList.toggle('active', Number(b.dataset.score) <= sc));
              const inp = document.getElementById(`${p}_si`);
              if (inp) inp.value = sc;
            });
          });
          document.getElementById(`${p}_sg`)?.addEventListener('click', () => {
            const sc = parseFloat(document.getElementById(`${p}_si`)?.value);
            if (isNaN(sc)) { alert('Chọn điểm!'); return; }
            this._tGrade(sub.studentName, sn, sc, document.getElementById(`${p}_cm`)?.value || '', q);
          });
          document.getElementById(`${p}_r`)?.addEventListener('click', () => this._tReturn(sub.studentName, sn, q));
          document.getElementById(`${p}_x`)?.addEventListener('click', () => {
            if (confirm(`Hủy bài của ${sub.studentName}?`)) this._tReject(sub.studentName, sn, q);
          });
        });
      } catch(e) { console.error('Load subs:', e); }
    },

    _tCard(sub, i, sn, ms) {
      const p = `eS${sn}_${i}`;
      const graded = sub.graded || false;
      const returned = sub.returned || false;
      const mod = getModeration();
      const flagged = mod ? mod.check(sub.answer || '').flagged : false;
      const flagBadge = mod ? mod.checkAndBadge(sub.answer || '') : '';
      const preview = (sub.answer || '').replace(/<[^>]*>/g, ' ').trim();
      const short = preview.length > 80 ? preview.substring(0, 80) + '...' : preview;
      let cls = returned ? 'returned' : flagged ? 'flagged' : graded ? 'graded' : '';
      const nums = Array.from({ length: ms }, (_, n) => `<button class="essay-gn ${graded && sub.score >= n + 1 ? 'active' : ''}" data-score="${n + 1}">${n + 1}</button>`).join('');

      return `
        <div class="essay-sc ${cls}">
          <div class="essay-sc-hdr">
            <span class="essay-sc-name">${esc(sub.studentName)}</span>
            ${sub.className ? `<span style="font-size:11px;color:#64748b;font-weight:700;">${esc(sub.className)}</span>` : ''}
            <span class="essay-sc-time">${fmtTime(sub.timestamp)}</span>
            ${flagBadge}
            ${graded ? `<span style="font-size:12px;color:#10b981;font-weight:900;">✓ ${sub.score}/${ms}</span>` : ''}
            ${returned ? '<span style="font-size:11px;color:#f59e0b;font-weight:800;">↩ Đã trả</span>' : ''}
          </div>
          <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;line-height:1.4;">${esc(short)}</div>
          <div class="essay-sc-acts">
            <button class="essay-btn-view" id="${p}_v">👁️ Xem</button>
            ${!graded && !returned ? `<button class="essay-btn-grade" id="${p}_g">📝 Chấm</button>` : ''}
            ${!returned ? `<button class="essay-btn-return" id="${p}_r">↩ Trả</button>` : ''}
            <button class="essay-btn-reject" id="${p}_x">🗑️</button>
          </div>
          ${!graded && !returned ? `
            <div class="essay-gi" id="${p}_gp">
              <div class="essay-gn-row">${nums}</div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input type="number" id="${p}_si" placeholder="Điểm" min="0" max="${ms}" step="0.5" style="width:60px;padding:4px 6px;border:1px solid rgba(148,163,184,.3);border-radius:6px;background:rgba(255,255,255,.95);font-weight:900;font-size:13px;text-align:center;">
                <input type="text" id="${p}_cm" placeholder="Nhận xét..." style="flex:1;min-width:100px;padding:4px 8px;border:1px solid rgba(148,163,184,.3);border-radius:6px;background:rgba(255,255,255,.95);font-size:12px;">
                <button class="essay-btn-grade" id="${p}_sg">💾 Lưu</button>
              </div>
            </div>
          ` : ''}
        </div>`;
    },

    _tView(sub) {
      const m = document.createElement('div');
      m.style.cssText = 'position:fixed;inset:0;z-index:20000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);';
      const c = document.createElement('div');
      c.style.cssText = 'background:#fff;border-radius:14px;max-width:90vw;max-height:90vh;overflow:auto;padding:20px;min-width:400px;';
      c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><div style="font-weight:900;font-size:16px;">✍️ ${esc(sub.studentName)}</div><button id="evClose" style="background:none;border:none;font-size:22px;cursor:pointer;">✕</button></div><div style="line-height:1.7;font-size:14px;color:#1e293b;">${sub.answer || '<em>Không có nội dung</em>'}</div>`;
      m.appendChild(c);
      document.body.appendChild(m);
      m.addEventListener('click', e => { if (e.target === m) m.remove(); });
      c.querySelector('#evClose').addEventListener('click', () => m.remove());
    },

    async _tGrade(name, sn, score, comment, q) {
      try {
        const r = await fetch('/api/grade-submission', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: name, slideNumber: sn, score, comment }) });
        if ((await r.json()).success) this._tLoad(sn, q);
      } catch(e) { console.error(e); }
    },
    async _tReturn(name, sn, q) {
      try {
        const r = await fetch('/api/essay/return', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: name, slideNumber: sn }) });
        if ((await r.json()).success) this._tLoad(sn, q);
      } catch(e) { console.error(e); }
    },
    async _tReject(name, sn, q) {
      try {
        const r = await fetch('/api/essay/reject', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: name, slideNumber: sn }) });
        if ((await r.json()).success) this._tLoad(sn, q);
      } catch(e) { console.error(e); }
    },
    async _tAssign(sn) {
      try {
        const r = await fetch('/api/essay/assign-peer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slideNumber: sn }) });
        const d = await r.json();
        if (d.success) alert(`Đã giao chấm chéo cho ${d.assignedCount || 0} học sinh`);
      } catch(e) { console.error(e); }
    },

    async _tHist(sn, q) {
      try {
        const r = await fetch(`/api/essay/history/${sn}`);
        const d = await r.json();
        const body = document.getElementById(`eTBody${sn}`);
        if (!body || !d.success) return;
        const files = Array.isArray(d.files) ? d.files : [];

        body.innerHTML = `
          <div style="margin-bottom:8px;">
            <button id="eBack${sn}" style="border:none;background:#3b82f6;color:#fff;border-radius:6px;padding:4px 12px;font-size:12px;font-weight:800;cursor:pointer;">← Quay lại</button>
            <span style="font-size:12px;color:#94a3b8;font-weight:800;margin-left:8px;">📋 Lịch sử (${files.length})</span>
          </div>
          ${files.length ? files.map(f => `
            <div style="background:rgba(30,41,59,.6);border:1px solid rgba(148,163,184,.2);border-radius:8px;padding:8px;margin-bottom:6px;display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:#e5e7eb;font-weight:700;flex:1;">${esc(f.name)}</span>
              <span style="font-size:11px;color:#94a3b8;">${f.date || ''}</span>
              <button class="ehd" data-file="${esc(f.name)}" style="border:none;background:#ef4444;color:#fff;border-radius:4px;padding:3px 8px;font-size:11px;font-weight:800;cursor:pointer;">🗑️</button>
            </div>`).join('') : '<div style="text-align:center;color:#94a3b8;padding:20px;">Không có lịch sử</div>'}
        `;

        document.getElementById(`eBack${sn}`)?.addEventListener('click', () => this._tLoad(sn, q));
        body.querySelectorAll('.ehd').forEach(btn => {
          btn.addEventListener('click', async () => {
            if (!confirm(`Xóa ${btn.dataset.file}?`)) return;
            await fetch('/api/essay/history-delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slideNumber: sn, fileName: btn.dataset.file }) });
            this._tHist(sn, q);
          });
        });
      } catch(e) { console.error(e); }
    },

    // ==================== STUDENT ====================
    renderStudent(host, q, sn) {
      const contentHtml = utils?.renderQuestionContent?.(q) || '';
      const titleHtml = utils?.renderTitle?.(q) || '';

      host.innerHTML = `
        <div class="slide-content essay-slide student-view" style="position:relative;height:100%;display:flex;flex-direction:column;">
          ${titleHtml}
          <div style="flex:1;min-height:0;overflow:auto;padding:12px;">
            ${contentHtml && contentHtml.trim() ? contentHtml : '<div style="color:#94a3b8;text-align:center;padding:40px;font-size:18px;">Nội dung câu hỏi</div>'}
          </div>
          <div style="text-align:center;padding:8px 0;">
            <button id="eSOpen${sn}" style="background:linear-gradient(135deg,#3b82f6,#1d4ed8);color:#fff;border:none;border-radius:25px;padding:12px 32px;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(59,130,246,.4);">✍️ Trả lời</button>
          </div>
        </div>
      `;
      try { utils?.mountQuestionCanvasScale?.(host); } catch(_) {}
      try { this._sPopup(sn, q); } catch(e) { console.error('Essay _sPopup error:', e); }
      return true;
    },

    _sPopup(sn, q) {
      const pid = `eSPopup${sn}`;
      let popup = document.getElementById(pid);
      if (popup) popup.remove();

      const ph = q.placeholder || 'Viết câu trả lời của bạn tại đây...';
      const minL = q.minLength || 0;
      const maxL = q.maxLength || 5000;

      popup = document.createElement('div');
      popup.id = pid;
      popup.className = 'essay-s-popup';
      popup.style.cssText = 'position:fixed;z-index:10002;display:none;flex-direction:column;width:500px;height:400px;right:20px;bottom:20px;background:#fff;border:2px solid #3b82f6;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);overflow:hidden;resize:both;';
      popup.innerHTML = `
        <div class="essay-s-hdr" id="eSHdr${sn}">
          <span class="tt">✍️ Soạn câu trả lời</span>
          <div class="acts">
            <button id="eSMin${sn}" title="Thu nhỏ">_</button>
            <button id="eSMax${sn}" title="Phóng to">⛶</button>
            <button id="eSClose${sn}" title="Đóng">✕</button>
          </div>
        </div>
        <div class="essay-s-tb" id="eSTb${sn}">
          <button type="button" data-cmd="bold" title="In đậm" style="font-weight:bold;">B</button>
          <button type="button" data-cmd="italic" title="In nghiêng" style="font-style:italic;">I</button>
          <button type="button" data-cmd="underline" title="Gạch chân" style="text-decoration:underline;">U</button>
          <span style="width:1px;height:18px;background:#cbd5e1;margin:0 2px;"></span>
          <button type="button" data-cmd="insertUnorderedList" title="Danh sách">☰</button>
          <span style="width:1px;height:18px;background:#cbd5e1;margin:0 2px;"></span>
          <button type="button" id="eSImg${sn}" title="Chèn ảnh">🖼️</button>
          <button type="button" id="eSAtt${sn}" title="Đính kèm">📎</button>
        </div>
        <div class="essay-ret-notice" id="eSRet${sn}">↩ Giáo viên yêu cầu sửa bài. Hãy chỉnh sửa và nộp lại.</div>
        <div class="essay-s-ed" id="eSEd${sn}" contenteditable="true" data-placeholder="${esc(ph)}"></div>
        <div class="essay-s-files" id="eSFi${sn}" style="display:none;"></div>
        <div class="essay-s-ft">
          <span class="cnt"><span id="eSCnt${sn}">0</span>/${maxL}${minL > 0 ? ` (tối thiểu ${minL})` : ''}</span>
          <button class="sub-btn" id="eSSub${sn}">Nộp bài</button>
        </div>
        <div class="essay-s-fb" id="eSFb${sn}"></div>
      `;
      document.body.appendChild(popup);
      makeDraggable(popup, popup.querySelector(`#eSHdr${sn}`));

      const ed = popup.querySelector(`#eSEd${sn}`);
      const cnt = popup.querySelector(`#eSCnt${sn}`);
      const subBtn = popup.querySelector(`#eSSub${sn}`);
      const fb = popup.querySelector(`#eSFb${sn}`);
      const files = popup.querySelector(`#eSFi${sn}`);
      const tb = popup.querySelector(`#eSTb${sn}`);
      const ft = popup.querySelector('.essay-s-ft');
      const openBtn = document.getElementById(`eSOpen${sn}`);

      // Open popup
      const showPopup = () => { popup.style.display = 'flex'; };
      const hidePopup = () => { popup.style.display = 'none'; };
      openBtn?.addEventListener('click', showPopup);
      popup.querySelector(`#eSClose${sn}`)?.addEventListener('click', hidePopup);

      // Min/Max
      popup.querySelector(`#eSMin${sn}`)?.addEventListener('click', () => {
        popup.style.width = '280px'; popup.style.height = '50px';
        ed.style.display = 'none'; tb.style.display = 'none'; ft.style.display = 'none'; files.style.display = 'none';
        fb.style.display = 'none';
        popup.querySelector('.essay-ret-notice').style.display = 'none';
      });
      popup.querySelector(`#eSMax${sn}`)?.addEventListener('click', () => {
        popup.style.width = '85vw'; popup.style.height = '80vh';
        popup.style.left = '7.5vw'; popup.style.top = '10vh'; popup.style.right = 'auto'; popup.style.bottom = 'auto';
        ed.style.display = ''; tb.style.display = ''; ft.style.display = '';
        fb.style.display = '';
      });

      // Format buttons
      popup.querySelectorAll('.essay-s-tb button[data-cmd]').forEach(btn => {
        btn.addEventListener('click', e => { e.preventDefault(); document.execCommand(btn.dataset.cmd, false, null); ed.focus(); });
      });

      // Insert image
      popup.querySelector(`#eSImg${sn}`)?.addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = async () => {
          const f = inp.files?.[0]; if (!f) return;
          try {
            const fd = new FormData(); fd.append('file', f);
            fd.append('studentName', window.StudentState?.studentName || window.studentName || 'student');
            fd.append('slideNumber', sn);
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            ed.focus();
            document.execCommand('insertHTML', false, `<img src="${d?.filePath || URL.createObjectURL(f)}" style="max-width:100%;max-height:200px;border-radius:8px;margin:4px 0;">`);
          } catch(e) { console.error(e); }
        };
        inp.click();
      });

      // Attach file
      popup.querySelector(`#eSAtt${sn}`)?.addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file';
        inp.onchange = async () => {
          const f = inp.files?.[0]; if (!f) return;
          try {
            const fd = new FormData(); fd.append('file', f);
            fd.append('studentName', window.StudentState?.studentName || window.studentName || 'student');
            fd.append('slideNumber', sn);
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            if (!d?.filePath) throw new Error('Upload failed');
            const ext = (d.originalName || f.name).split('.').pop().toLowerCase();
            const isImg = /^(jpg|jpeg|png|gif|webp|svg|bmp)$/.test(ext);
            ed.focus();
            if (isImg) {
              document.execCommand('insertHTML', false, `<img src="${d.filePath}" style="max-width:100%;border-radius:8px;margin:4px 0;">`);
            } else {
              document.execCommand('insertHTML', false, `<a href="${d.filePath}" target="_blank">📎 ${esc(d.originalName || f.name)}</a> `);
            }
            files.style.display = 'flex';
            const item = document.createElement('div');
            item.className = 'essay-s-fi';
            item.innerHTML = isImg
              ? `<img src="${d.filePath}"><button class="rm">✕</button>`
              : `<span style="font-size:11px;">📎 ${esc(d.originalName || f.name)}</span><button class="rm">✕</button>`;
            item.querySelector('.rm').addEventListener('click', () => item.remove());
            files.appendChild(item);
          } catch(e) { console.error(e); }
        };
        inp.click();
      });

      // Counter
      ed?.addEventListener('input', () => {
        const len = (ed.textContent || '').length;
        if (cnt) cnt.textContent = len;
        if (cnt && minL > 0) cnt.style.color = len < minL ? '#ef4444' : '#10b981';
        if (maxL > 0 && len > maxL) ed.textContent = (ed.textContent || '').substring(0, maxL);
      });

      // Submit
      subBtn?.addEventListener('click', () => {
        const content = ed.innerHTML?.trim() || '';
        const text = ed.textContent?.trim() || '';
        if (!text && !/<\s*(img|a)\b/i.test(content)) {
          fb.innerHTML = '<span style="color:#ef4444;">⚠️ Nhập nội dung!</span>'; return;
        }
        if (minL > 0 && text.length < minL) {
          fb.innerHTML = `<span style="color:#ef4444;">⚠️ Tối thiểu ${minL} ký tự!</span>`; return;
        }
        // Content moderation
        const mod = getModeration();
        if (mod) {
          const result = mod.check(text);
          if (result.level === 'danger') {
            fb.innerHTML = `<span style="color:#ef4444;">⚠️ Nội dung không phù hợp (${result.warnings.map(w => w.label).join(', ')})</span>`; return;
          }
        }
        if (window.StudentApp?.submitEssay) window.StudentApp.submitEssay(sn, content);
        else if (window.submitAnswer) window.submitAnswer(sn, content, 'essay');
        fb.innerHTML = '<span style="color:#10b981;">✅ Đã nộp bài!</span>';
        subBtn.disabled = true; subBtn.textContent = 'Đã nộp';
        ed.contentEditable = 'false'; ed.style.opacity = '.7';
        if (openBtn) { openBtn.textContent = '✅ Đã nộp'; openBtn.style.background = 'linear-gradient(135deg,#10b981,#059669)'; }
      });

      // Socket: nhận bài trả lại + kết quả chấm
      if (window.socket) {
        window.socket.on('essayReturned', data => {
          if (Number(data.slideNumber) !== sn) return;
          popup.querySelector(`#eSRet${sn}`).classList.add('vis');
          ed.contentEditable = 'true'; ed.style.opacity = '1';
          subBtn.disabled = false; subBtn.textContent = 'Nộp lại';
          fb.innerHTML = '<span style="color:#f59e0b;">↩ Sửa và nộp lại</span>';
          if (openBtn) { openBtn.textContent = '✍️ Sửa và nộp lại'; openBtn.style.background = 'linear-gradient(135deg,#f59e0b,#d97706)'; }
          showPopup();
        });
        window.socket.on('gradingResult', data => {
          if (Number(data.slideNumber) !== sn) return;
          fb.innerHTML = `<span style="color:#10b981;">📝 Điểm: ${data.score} - ${data.comment || ''}</span>`;
        });
      }
    },

    getContent(sn) {
      const el = document.querySelector(`#eSEd${sn}`) || document.querySelector(`#essayInput${sn}`);
      return el ? (el.innerHTML?.trim() || '') : '';
    }
  };

  window.SlideRenderers?.register('essay', EssayRenderer);
  window.SlideRenderers?.register('tuluan', EssayRenderer);
  window.EssayRenderer = EssayRenderer;
})();