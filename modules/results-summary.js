(function () {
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

  function computeStatsFromRanking(ranking) {
    const total = Array.isArray(ranking) ? ranking.length : 0;
    const finished = (ranking || []).filter(s => !!(s.finishedAt || s.submittedAt)).length;
    const unfinished = Math.max(0, total - finished);
    const totalScore = (ranking || []).reduce((sum, s) => sum + (Number(s?.score10 ?? s?.score ?? 0) || 0), 0);
    const avgScore = total ? (totalScore / total) : 0;
    const passCount = (ranking || []).filter(s => (Number(s?.score10 ?? s?.score ?? 0) || 0) >= 5).length;
    const passRate = total ? Math.round((passCount * 100) / total) : 0;
    return { totalStudents: total, finishedStudents: finished, unfinishedStudents: unfinished, avgScore, passRate };
  }

  function render(containerEl, payload, options) {
    const el = containerEl;
    if (!el) return;

    const opts = options || {};
    const title = String(payload?.lessonTitle || payload?.title || 'Tổng kết').trim() || 'Tổng kết';
    const ts = payload?.ts || payload?.timestamp || Date.now();
    const when = (() => {
      try {
        const d = new Date(ts);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleString('vi-VN');
      } catch {
        return '';
      }
    })();

    const ranking = Array.isArray(payload?.ranking) ? payload.ranking : [];
    const stats = payload?.stats && typeof payload.stats === 'object'
      ? payload.stats
      : computeStatsFromRanking(ranking);

    const top3 = ranking.slice(0, 3);

    const headingHtml = `
      <div style="display:flex; align-items:flex-end; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:12px;">
        <div>
          <div style="font-weight:900; font-size:18px; line-height:1.2;">🏁 ${escapeHtml(opts.heading || 'Tổng kết toàn lớp')}</div>
          <div style="font-size:12px; opacity:0.8;">${escapeHtml(title)}${when ? ' • ' + escapeHtml(when) : ''}</div>
        </div>
      </div>
    `;

    const statsHtml = `
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin: 10px 0 14px 0;">
        <div style="background: rgba(255,255,255,0.92); border: 1px solid rgba(226,232,240,0.9); border-radius: 10px; padding: 10px 12px; min-width: 160px; flex: 1;">
          <div style="font-size:12px; color:#64748b; font-weight:800;">👥 Tổng</div>
          <div style="font-size:18px; font-weight:900; color:#0f172a;">${Number(stats.totalStudents || 0)}</div>
        </div>
        <div style="background: rgba(255,255,255,0.92); border: 1px solid rgba(226,232,240,0.9); border-radius: 10px; padding: 10px 12px; min-width: 160px; flex: 1;">
          <div style="font-size:12px; color:#64748b; font-weight:800;">🏁 Đã nộp</div>
          <div style="font-size:18px; font-weight:900; color:#0f172a;">${Number(stats.finishedStudents || 0)}</div>
        </div>
        <div style="background: rgba(255,255,255,0.92); border: 1px solid rgba(226,232,240,0.9); border-radius: 10px; padding: 10px 12px; min-width: 160px; flex: 1;">
          <div style="font-size:12px; color:#64748b; font-weight:800;">📈 Điểm TB</div>
          <div style="font-size:18px; font-weight:900; color:#0f172a;">${(Number(stats.avgScore || 0)).toFixed(1)}</div>
        </div>
        <div style="background: rgba(255,255,255,0.92); border: 1px solid rgba(226,232,240,0.9); border-radius: 10px; padding: 10px 12px; min-width: 160px; flex: 1;">
          <div style="font-size:12px; color:#64748b; font-weight:800;">✅ Tỷ lệ đạt</div>
          <div style="font-size:18px; font-weight:900; color:#0f172a;">${Number(stats.passRate || 0)}%</div>
        </div>
      </div>
    `;

    const podiumHtml = (() => {
      if (!top3.length) {
        return `<div style="padding:10px; text-align:center; color:#64748b; font-weight:700;">(Chưa có dữ liệu xếp hạng)</div>`;
      }
      const renderItem = (s, idx) => {
        const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : '🥉');
        const groupText = s?.groupName ? ` • Nhóm: ${escapeHtml(s.groupName)}` : '';
        const cls = escapeHtml(s?.class || '');
        const name = escapeHtml(s?.name || '');
        const score = Number(s?.score10 ?? s?.score ?? 0);
        const timeText = String(s?.timeSpentText || '') || formatTimeVi(s?.submittedAt || s?.finishedAt);
        return `
          <div style="background: rgba(255,255,255,0.92); border: 1px solid rgba(226,232,240,0.9); border-radius: 12px; padding: 12px; flex: 1; min-width: 220px;">
            <div style="font-size: 14px; font-weight: 900; color:#0f172a; margin-bottom: 4px;">${medal} #${idx + 1} • ${name}</div>
            <div style="font-size: 12px; color:#64748b; font-weight: 700;">${cls}${groupText}</div>
            <div style="margin-top: 8px; font-weight: 900; font-size: 16px; color:#334155;">${score.toFixed(2)} / 10</div>
            ${timeText ? `<div style="font-size: 12px; color:#64748b; font-weight: 700; margin-top: 4px;">⏱ ${escapeHtml(timeText)}</div>` : ''}
          </div>
        `;
      };
      return `
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom: 12px;">
          ${top3.map(renderItem).join('')}
        </div>
      `;
    })();

    const listHtml = (() => {
      if (!ranking.length) return '';
      const rows = ranking.map((s, idx) => {
        const groupText = s?.groupName ? ` • Nhóm: ${escapeHtml(s.groupName)}` : '';
        const timeText = String(s?.timeSpentText || '') || formatTimeVi(s?.submittedAt || s?.finishedAt);
        return `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px; border-radius: 10px; border: 1px solid rgba(226,232,240,0.9); background: rgba(255,255,255,0.92); margin-bottom: 8px;">
            <div style="min-width:0; text-align:left;">
              <div style="font-weight:900; color:#0f172a; display:flex; gap:8px; align-items:baseline;">
                <span style="min-width:36px; color:#94a3b8;">#${idx + 1}</span>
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
      }).join('');

      return `
        <div style="margin-top: 12px;">
          <div style="font-weight: 900; margin-bottom: 8px; color:#0f172a;">🏆 Bảng xếp hạng</div>
          <div>${rows}</div>
        </div>
      `;
    })();

    el.innerHTML = `
      <div style="width: 100%;">
        ${headingHtml}
        ${statsHtml}
        ${podiumHtml}
        ${listHtml}
      </div>
    `;
  }

  window.ResultsSummaryModule = {
    render,
    escapeHtml
  };
})();
