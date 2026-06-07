(function () {
  function ensureStyles() {
    try {
      if (document.getElementById('leaderboardModalStyles')) return;
      const style = document.createElement('style');
      style.id = 'leaderboardModalStyles';
      style.textContent = `
        .lesson-summary-overlay{position:fixed;inset:0;z-index:9999;display:none;background:rgba(15,23,42,0.55);backdrop-filter:blur(6px)}
        .lesson-summary-dialog{width:min(980px,calc(100vw - 24px));max-height:min(88vh,calc(100vh - 24px));margin:12px auto;background:#fff;border-radius:16px;box-shadow:0 20px 70px rgba(0,0,0,0.25);overflow:hidden;display:flex;flex-direction:column}
        .lesson-summary-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid rgba(226,232,240,0.9)}
        .lesson-summary-title{font-weight:900;color:#0f172a}
        .lesson-summary-body{padding:14px 16px;overflow:auto}
        .lesson-summary-overlay.locked #leaderboardOverlayCloseBtn{display:none !important}
      `;
      document.head.appendChild(style);
    } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTimeVi(iso) {
    try {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return '';
    }
  }

  function normalizeSortMode(mode) {
    const raw = String(mode || '').trim().toLowerCase();
    if (raw === 'score' || raw === 'time' || raw === 'score_time') return raw;
    return 'score_time';
  }

  function getScoreValue(item) {
    const score = Number(item?.score);
    if (Number.isFinite(score)) return score;
    const score10 = Number(item?.score10);
    return Number.isFinite(score10) ? score10 : 0;
  }

  function getTimeValue(item) {
    const raw = Number(item?.timeSpentMs ?? item?.rankTimeMs);
    return Number.isFinite(raw) && raw >= 0 ? raw : Number.POSITIVE_INFINITY;
  }

  function compareRankingByMode(a, b, sortMode) {
    const mode = normalizeSortMode(sortMode);
    const ds = getScoreValue(b) - getScoreValue(a);
    const dt = getTimeValue(a) - getTimeValue(b);
    const dc = (Number(b?.correct) || 0) - (Number(a?.correct) || 0);

    if (mode === 'time') {
      if (dt !== 0) return dt;
      if (ds !== 0) return ds;
      if (dc !== 0) return dc;
      return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
    }

    if (mode === 'score') {
      if (ds !== 0) return ds;
      if (dc !== 0) return dc;
      return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
    }

    if (ds !== 0) return ds;
    if (dt !== 0) return dt;
    if (dc !== 0) return dc;
    return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
  }

  function ensureOverlayDom() {
    ensureStyles();
    let overlay = document.getElementById('leaderboardOverlay');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.id = 'leaderboardOverlay';
    overlay.className = 'lesson-summary-overlay';
    overlay.style.display = 'none';

    overlay.innerHTML = `
      <div class="lesson-summary-dialog">
        <div class="lesson-summary-header">
          <div class="lesson-summary-title">🏆 Bảng xếp hạng hiện tại</div>
          <button class="btn btn-secondary" type="button" id="leaderboardOverlayCloseBtn">Đóng</button>
        </div>
        <div id="leaderboardOverlayBody" class="lesson-summary-body"></div>
      </div>
    `;

    document.body.appendChild(overlay);

    const btn = overlay.querySelector('#leaderboardOverlayCloseBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        try { api.close(); } catch (_) {}
      });
    }

    overlay.addEventListener('click', (e) => {
      // click on backdrop closes
      if (e.target === overlay) {
        try { api.close(); } catch (_) {}
      }
    });

    return overlay;
  }

  function normalizeRanking(list, sortMode) {
    const arr = Array.isArray(list) ? list.slice() : [];
    const mode = normalizeSortMode(sortMode);
    arr.sort((a, b) => compareRankingByMode(a, b, mode));
    return arr.map((item, index) => ({
      ...item,
      rankPosition: Number(item?.rankPosition) || (index + 1)
    }));
  }

  function render(bodyEl, payload) {
    const el = bodyEl;
    if (!el) return;

    const title = String(payload?.lessonTitle || payload?.title || '').trim();
    const sortMode = normalizeSortMode(payload?.sortMode);
    const ranking = normalizeRanking(payload?.ranking, sortMode);

    const top3 = ranking.slice(0, 3);

    const topHtml = (() => {
      if (!top3.length) {
        return `<div style="padding:10px; text-align:center; color:#64748b; font-weight:800;">(Chưa có dữ liệu xếp hạng)</div>`;
      }

      // Podium layout: center = Nhất (highest), left = Nhì, right = Ba
      const podiumOrder = [
        { idx: 1, label: 'Nhì', medal: '🥈', height: 132 },
        { idx: 0, label: 'Nhất', medal: '🥇', height: 168 },
        { idx: 2, label: 'Ba', medal: '🥉', height: 112 }
      ];

      return `
        <div style="display:flex; align-items:flex-end; justify-content:center; gap:12px; flex-wrap:wrap; margin-bottom: 14px;">
          ${podiumOrder.map((p) => {
            const s = top3[p.idx];
            if (!s) {
              return `
                <div style="flex:1; min-width: 200px; max-width: 320px;">
                  <div style="height: 22px;"></div>
                  <div style="height:${p.height}px; border-radius: 12px; border: 1px solid rgba(226,232,240,0.9); background: rgba(255,255,255,0.55);"></div>
                </div>
              `;
            }

            const groupText = s?.groupName ? ` • Nhóm: ${escapeHtml(s.groupName)}` : '';
            const cls = escapeHtml(s?.class || '');
            const name = escapeHtml(s?.name || '');
            const score = Number(s?.score10 ?? s?.score ?? 0);
            const timeText = String(s?.timeSpentText || '') || formatTimeVi(s?.submittedAt || s?.finishedAt);

            return `
              <div style="flex:1; min-width: 200px; max-width: 320px;">
                <div style="text-align:center; margin-bottom: 8px;">
                  <div style="font-weight: 900; color:#0f172a; font-size: 14px; line-height: 1.2;">${name}</div>
                  <div style="font-size: 12px; color:#64748b; font-weight: 700;">${escapeHtml(p.label)} • ${cls}${groupText}</div>
                  <div style="font-weight: 900; color:#334155; font-size: 13px; margin-top: 2px;">${score.toFixed(2)} / 10</div>
                  ${timeText ? `<div style="font-size: 12px; color:#64748b; font-weight: 700;">⏱ ${escapeHtml(timeText)}</div>` : ''}
                </div>

                <div style="height:${p.height}px; border-radius: 12px; border: 1px solid rgba(226,232,240,0.9); background: rgba(255,255,255,0.92); display:flex; align-items:center; justify-content:center;">
                  <div style="font-size: 46px; line-height: 1;">${p.medal}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    })();

    const listHtml = (() => {
      if (!ranking.length) return '';
      return `
        <div style="margin-top: 8px;">
          <div style="font-weight: 900; margin-bottom: 8px; color:#0f172a;">Danh sách xếp hạng</div>
          <div>
            ${ranking.map((s, idx) => {
              const groupText = s?.groupName ? ` • Nhóm: ${escapeHtml(s.groupName)}` : '';
              const timeText = String(s?.timeSpentText || '') || formatTimeVi(s?.submittedAt || s?.finishedAt);
              return `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px; border-radius: 10px; border: 1px solid rgba(226,232,240,0.9); background: rgba(255,255,255,0.92); margin-bottom: 8px;">
                  <div style="min-width:0; text-align:left;">
                    <div style="font-weight:900; color:#0f172a; display:flex; gap:8px; align-items:baseline;">
                      <span style="min-width:36px; color:#94a3b8;">#${Number(s?.rankPosition) || idx + 1}</span>
                      <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(s?.name || '')}</span>
                    </div>
                    <div style="font-size:12px; color:#64748b; font-weight:700;">${escapeHtml(s?.class || '')}${groupText}${timeText ? ' • ⏱ ' + escapeHtml(timeText) : ''}</div>
                  </div>
                  <div style="text-align:right; font-size:12px; font-weight:800; color:#334155; white-space:nowrap;">
                    <div style="font-weight:900; color:#0f172a;">${Number(s?.score10 ?? s?.score ?? 0).toFixed(2)} / 10</div>
                    <div style="color:#10b981;">✓ ${Number(s?.correct || 0)}</div>
                    <div style="color:#ef4444;">✗ ${Number(s?.wrong || 0)}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    })();

    el.innerHTML = `
      <div style="width:100%;">
        <div style="display:flex; align-items:flex-end; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:12px;">
          <div>
            <div style="font-weight:900; font-size:18px; line-height:1.2;">🏆 Bảng xếp hạng hiện tại</div>
            ${title ? `<div style="font-size:12px; opacity:0.8;">${escapeHtml(title)}</div>` : ''}
            <div style="font-size:12px; color:#475569; font-weight:700; margin-top:4px;">Sắp xếp: ${escapeHtml(sortMode === 'score' ? 'Điểm cao -> thấp' : (sortMode === 'time' ? 'Thời gian ít -> nhiều' : 'Điểm cao, TG ít'))}</div>
          </div>
        </div>
        ${topHtml}
        ${listHtml}
      </div>
    `;
  }

  const api = {
    open(payload, opts) {
      const overlay = ensureOverlayDom();
      const body = document.getElementById('leaderboardOverlayBody');
      const locked = !!(opts && typeof opts === 'object' && opts.locked);
      try {
        if (overlay) {
          overlay.style.display = 'block';
          overlay.classList.toggle('locked', locked);
          overlay.dataset.locked = locked ? '1' : '0';
        }
      } catch (_) {}
      render(body, payload || {});

      try {
        window.dispatchEvent(new CustomEvent('leaderboard:opened', { detail: { locked } }));
      } catch (_) {}
    },
    close(opts) {
      const overlay = document.getElementById('leaderboardOverlay');
      const force = !!(opts && typeof opts === 'object' && opts.force);
      try {
        const locked = overlay && overlay.dataset && overlay.dataset.locked === '1';
        if (locked && !force) return;
      } catch (_) {}

      if (overlay) overlay.style.display = 'none';
      try {
        if (overlay) {
          overlay.classList.remove('locked');
          overlay.dataset.locked = '0';
        }
      } catch (_) {}

      try {
        window.dispatchEvent(new CustomEvent('leaderboard:closed', { detail: { force } }));
      } catch (_) {}
    },
    forceClose() {
      try { api.close({ force: true }); } catch (_) {}
    },
    buildPayloadFromList(list, lessonTitle, sortMode) {
      return {
        lessonTitle: String(lessonTitle || '').trim(),
        ts: Date.now(),
        sortMode: normalizeSortMode(sortMode),
        ranking: normalizeRanking(list || [], sortMode)
      };
    }
  };

  window.LeaderboardModalModule = api;
})();
