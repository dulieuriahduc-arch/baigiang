/* Peer grading (chấm điểm bài làm của bạn / nhóm)
 * Frontend-only module used by student.html and teacher.html.
 * Depends on existing endpoints:
 *  - GET /api/submissions/:slideNumber
 *  - New peergrade endpoints added in server.js (see below)
 */

(function () {
  const PeerGrade = {};

  // Teacher UI used to show a congrats overlay. It's been removed, but teacher.html
  // may still call PeerGrade.hideCongrats() on slide change, so keep a no-op.
  function hideCongrats() {}

  function computeTop3Groups(items, maxScore) {
    const list = Array.isArray(items) ? items.slice() : [];
    const scoreOf = (x) => {
      if (!x) return 0;
      if (x.overrideScore != null && Number.isFinite(Number(x.overrideScore))) return Number(x.overrideScore);
      return Number(x.avgScore) || 0;
    };
    list.sort((a, b) => scoreOf(b) - scoreOf(a));

    const groups = [];
    for (const item of list) {
      const s = scoreOf(item);
      const last = groups.length ? groups[groups.length - 1] : null;
      if (!last || Math.abs(last.score - s) > 1e-9) {
        groups.push({ score: s, names: [item.studentName] });
      } else {
        last.names.push(item.studentName);
      }
    }
    return groups.slice(0, 3);
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clampNumber(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return null;
    return Math.max(min, Math.min(max, x));
  }

  function toSlideNumber(n) {
    const x = Number(n);
    return Number.isFinite(x) ? x : null;
  }

  function normalizeName(s) {
    return String(s || '').trim();
  }

  function normalizeSubmissions(resp) {
    const subs = resp && resp.success && Array.isArray(resp.submissions) ? resp.submissions : [];
    return subs
      .map((x) => {
        const studentName = normalizeName(x.studentName);
        if (!studentName) return null;
        return {
          studentName,
          type: String(x.type || ''),
          answer: x.answer,
          filename: x.filename,
          filePath: x.filePath,
          timestamp: x.timestamp,
        };
      })
      .filter(Boolean);
  }

  function normalizeCriteriaList(q) {
    const raw = q?.criteria;
    if (Array.isArray(raw)) {
      return raw.map((x) => String(x || '').trim()).filter(Boolean);
    }
    if (typeof raw === 'string') {
      return String(raw)
        .split(/\r?\n/)
        .map((s) => String(s || '').trim())
        .filter(Boolean);
    }
    return [];
  }

  function starsToScore(stars) {
    const s = Math.max(0, Math.min(5, Number(stars) || 0));
    return s * 2; // 0..10
  }

  function scoreToStars(score) {
    const v = Number(score);
    if (!Number.isFinite(v) || v <= 0) return 0;
    return Math.max(0, Math.min(5, Math.round(v / 2)));
  }

  function normalizeInputMode(raw, fallback) {
    const m = String(raw || '').trim();
    if (m === 'number' || m === 'stars' || m === 'slider' || m === 'popup') return m;
    return fallback || 'number';
  }

  function buildSlideMediaHtml(q) {
    const url = q?.url ? String(q.url || '').trim() : '';
    if (!url) return '';

    const safeUrl = escapeHtml(url);
    const lower = url.toLowerCase();
    const isImg = /\.(png|jpg|jpeg|gif|webp|bmp|svg)(\?.*)?$/.test(lower);
    if (isImg) {
      return `
        <div style="margin-top:10px; border:1px solid rgba(226,232,240,0.9); background:#fff; border-radius:14px; padding:10px;">
          <img src="${safeUrl}" alt="" style="max-width:100%; max-height:320px; display:block; margin:0 auto; object-fit:contain; border-radius:10px;" />
        </div>
      `;
    }

    return `
      <div style="margin-top:10px; border:1px solid rgba(226,232,240,0.9); background:#fff; border-radius:14px; overflow:hidden;">
        <iframe src="${safeUrl}" style="width:100%; height:320px; border:none;"></iframe>
      </div>
    `;
  }

  function classifyLevel10(score10) {
    const s = Number(score10) || 0;
    // Simple fixed thresholds for 0..10
    if (s >= 8) return 'gioi';
    if (s >= 6.5) return 'kha';
    if (s >= 5) return 'trungbinh';
    if (s >= 3.5) return 'yeu';
    return 'kem';
  }

  async function fetchJson(url, opts) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => null);
    return data;
  }

  function buildViewerHtml(sub) {
    const isEssay = sub.type === 'essay';
    if (isEssay) {
      const essayText = String(sub.answer || '');
      const wordCount = essayText.trim() ? essayText.trim().split(/\s+/).length : 0;
      const charCount = essayText.length;
      return `
        <div style="margin-top:10px; padding:12px; border-radius:10px; border:1px solid #e5e7eb; background:#fff; text-align:left;">
          <div style="display:flex; justify-content:space-between; gap:10px; margin-bottom:8px; color:#64748b; font-size:12px; font-weight:700;">
            <div>📊 ${wordCount} từ</div>
            <div>📝 ${charCount} ký tự</div>
          </div>
          <div style="white-space:pre-wrap; line-height:1.8; color:#0f172a;">${escapeHtml(essayText)}</div>
        </div>
      `;
    }

    const href = sub.filePath ? String(sub.filePath) : '';
    const filename = String(sub.filename || sub.answer || '').trim();
    if (!href) {
      return `<div style="margin-top:6px; color:#64748b; font-weight:800;">(Không có đường dẫn file)</div>`;
    }

    const safeHref = escapeHtml(href);
    const ext = filename.toLowerCase().split('.').pop();
    const isImg = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext);
    const isPdf = ext === 'pdf';
    const isOffice = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext);

    let preview = '';
    if (isImg) {
      preview = `<div style="margin-top:8px; background:#fff; border:1px solid #e5e7eb; border-radius:10px; padding:10px;">
        <img src="${safeHref}" alt="${escapeHtml(filename)}" style="max-width:100%; max-height:360px; object-fit:contain; display:block; margin:0 auto; border-radius:8px;" />
      </div>`;
    } else if (isPdf) {
      preview = `<div style="margin-top:8px; background:#fff; border:1px solid #e5e7eb; border-radius:10px; overflow:hidden;">
        <iframe src="${safeHref}" style="width:100%; height:380px; border:none;"></iframe>
      </div>`;
    } else if (isOffice) {
      preview = `<div style="margin-top:8px; background:#fff; border:1px solid #e5e7eb; border-radius:10px; padding:10px; color:#64748b; font-weight:800;">
        (File Office: chưa xem trực tiếp — tải về để xem)
      </div>`;
    }

    return `
      <div style="margin-top:6px; padding:10px; border-radius:10px; border:1px solid #e5e7eb; background:#fff;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
          <div style="color:#0f172a; font-weight:900; font-size:12px;">${escapeHtml(filename || 'Bài nộp')}</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <a href="${safeHref}" target="_blank" style="display:inline-flex; align-items:center; gap:8px; padding:8px 10px; border-radius:10px; background:#0f172a; color:#e5e7eb; text-decoration:none; font-weight:900; font-size:12px;">👁️ Mở</a>
            <a href="${safeHref}" download style="display:inline-flex; align-items:center; gap:8px; padding:8px 10px; border-radius:10px; background:#334155; color:#e2e8f0; text-decoration:none; font-weight:900; font-size:12px;">📥 Tải về</a>
          </div>
        </div>
        ${preview}
      </div>
    `;
  }

  function renderStudentShell(containerId, kindTitle, title, targetSlideNumber, maxScore, mediaHtml) {
    return `
      <div style="width:100%; text-align:left;">
        <div style="background:#ffffff; border-radius:14px; padding:16px; border:1px solid rgba(226,232,240,0.9); box-shadow:0 8px 24px rgba(0,0,0,0.08);">
          <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:12px; flex-wrap:wrap;">
            <div>
              <div style="font-weight:1000; color:#0f172a; font-size:18px;">${escapeHtml(kindTitle || '🧑‍🤝‍🧑 Chấm điểm bài làm')}</div>
              <div style="margin-top:4px; color:#64748b; font-weight:800; font-size:13px;">Mục tiêu: Slide ${targetSlideNumber} • Thang điểm: ${maxScore}</div>
            </div>
            <button type="button" id="${containerId}_refresh" style="border:none; border-radius:12px; padding:10px 12px; font-weight:1000; cursor:pointer; background:#3b82f6; color:white;">🔄 Tải danh sách</button>
          </div>
          ${title ? `<div style="margin-top:10px; font-weight:800; color:#334155;">${escapeHtml(title)}</div>` : ''}
          ${mediaHtml || ''}

          <div id="${containerId}_status" style="margin-top:10px; color:#64748b; font-weight:800;">Đang tải…</div>
          <div id="${containerId}_results" style="display:none; margin-top:10px;">
            <div id="${containerId}_ranking" style="margin-top:6px;"></div>
            <div id="${containerId}_pie" style="margin-top:10px;"></div>
          </div>
          <div id="${containerId}_list" style="margin-top:12px; display:flex; flex-direction:column; gap:10px;"></div>
        </div>
      </div>
    `;
  }

  function renderTeacherShell(containerId, kindTitle, title, targetSlideNumber, maxScore, mediaHtml) {
    return `
      <div id="${containerId}_root" style="height:100%; display:flex; flex-direction:column; gap:10px; margin:0; padding:14px; border-radius:14px; border:1px solid #e2e8f0; background:#ffffff; box-shadow:0 16px 32px rgba(15,23,42,0.10); overflow:hidden;">
        <style>
          #${containerId}_root .pg-hide-scroll { scrollbar-width: none; -ms-overflow-style: none; }
          #${containerId}_root .pg-hide-scroll::-webkit-scrollbar { width: 0; height: 0; }
        </style>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:nowrap; min-width:0;">
          <div style="display:flex; align-items:baseline; gap:10px; min-width:0; overflow:hidden;">
            <div style="font-weight:1000; color:#0f172a; font-size:18px; white-space:nowrap;">${escapeHtml(kindTitle || '🧑‍🤝‍🧑 Tự chấm bài')}</div>
            <div style="color:#64748b; font-weight:800; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Mục tiêu: Slide ${targetSlideNumber} • Thang điểm: ${maxScore}</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:nowrap; align-items:center;">
            <label style="display:flex; align-items:center; gap:6px; font-weight:900; font-size:12px; color:#334155; white-space:nowrap;">
              Cách chấm:
              <select id="${containerId}_inputMode" style="padding:6px 8px; border:1px solid #e5e7eb; border-radius:10px; font-weight:900; font-size:12px;">
                <option value="number">Nhập điểm</option>
                <option value="stars">Sao</option>
                <option value="slider">Thanh kéo</option>
                <option value="popup">Popup</option>
              </select>
            </label>
            <button class="btn btn-secondary" type="button" id="${containerId}_refresh" style="white-space:nowrap;" onclick="window.PeerGrade && window.PeerGrade.teacherRefresh && window.PeerGrade.teacherRefresh('${containerId}')">🔄 Làm mới</button>
            <button class="btn btn-primary" type="button" id="${containerId}_apply" style="white-space:nowrap;" onclick="window.PeerGrade && window.PeerGrade.teacherApplyResults && window.PeerGrade.teacherApplyResults('${containerId}')">💾 Lưu điểm</button>
          </div>
        </div>
        ${title ? `<div style="margin-top:10px; font-weight:800; color:#334155;">${escapeHtml(title)}</div>` : ''}
        ${mediaHtml || ''}

        <div id="${containerId}_status" style="margin-top:10px; color:#64748b; font-weight:800;">Đang tải…</div>
        <div id="${containerId}_results" style="display:none; margin-top:6px;">
          <div id="${containerId}_ranking" style="margin-top:0;"></div>
          <div id="${containerId}_pie" style="margin-top:10px;"></div>
        </div>
        <div id="${containerId}_list" class="pg-hide-scroll" style="flex:1; min-height:0; overflow:auto; margin-top:6px; display:flex; flex-direction:column; gap:10px;"></div>
      </div>
    `;
  }

  function renderTeacherRanking(containerId, items, maxScore) {
    const list = Array.isArray(items) ? items.slice() : [];
    const scoreOf = (x) => {
      if (!x) return 0;
      if (x.overrideScore != null && Number.isFinite(Number(x.overrideScore))) return Number(x.overrideScore);
      return Number(x.avgScore) || 0;
    };
    list.sort((a, b) => scoreOf(b) - scoreOf(a));

    // Group ties (same score => same rank tier)
    const groups = [];
    for (const item of list) {
      const s = scoreOf(item);
      const last = groups.length ? groups[groups.length - 1] : null;
      if (!last || Math.abs(last.score - s) > 1e-9) {
        groups.push({ score: s, names: [item.studentName] });
      } else {
        last.names.push(item.studentName);
      }
    }

    const labels = ['🥇 Nhất', '🥈 Nhì', '🥉 Ba'];
    const top3 = groups.slice(0, 3);
    const barAreaHeight = 170;

    const buildCol = (label, g, idx) => {
      const score = Number(g?.score) || 0;
      const pct = maxScore > 0 ? Math.max(0, Math.min(100, (score / maxScore) * 100)) : 0;
      const barHeight = Math.round((pct / 100) * barAreaHeight);

      const fills = [
        'linear-gradient(180deg, rgba(251,191,36,0.95), rgba(245,158,11,0.75))',
        'linear-gradient(180deg, rgba(148,163,184,0.95), rgba(100,116,139,0.75))',
        'linear-gradient(180deg, rgba(251,113,133,0.95), rgba(244,63,94,0.75))'
      ];
      const fill = fills[idx] || 'linear-gradient(180deg, rgba(56,189,248,0.9), rgba(59,130,246,0.75))';

      const namesHtml = (g?.names || [])
        .map((n) => `<div style="font-weight:900; color:#0f172a; font-size:12px; line-height:1.2; margin:4px 0;">${escapeHtml(n)}</div>`)
        .join('');

      return `
        <div style="flex:1; min-width:220px; border:1px solid #e2e8f0; border-radius:14px; padding:12px; background:#f8fafc;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
            <div style="font-weight:1000; color:#0f172a;">${label}</div>
            <div style="color:#64748b; font-weight:900; font-size:12px; white-space:nowrap;">${score.toFixed(1)} / ${maxScore} (${Math.round(pct)}%)</div>
          </div>

          <div style="margin-top:10px; height:${barAreaHeight}px; display:flex; align-items:flex-end; justify-content:center; gap:12px;">
            <div style="flex:1; max-width:120px; height:100%; display:flex; align-items:flex-end;">
              <div style="width:100%; height:${barHeight}px; min-height:${score > 0 ? 10 : 2}px; border-radius:12px 12px 6px 6px; background:${fill}; border:1px solid rgba(226,232,240,0.18);"></div>
            </div>
            <div class="pg-hide-scroll" style="flex:2; min-width:0; max-height:${barAreaHeight}px; overflow:auto; padding-right:4px;">${namesHtml || `<div style=\"color:#64748b; font-weight:900;\">(Chưa có)</div>`}</div>
          </div>
        </div>
      `;
    };

    const html = top3.length
      ? `<div style="display:flex; flex-wrap:wrap; gap:10px;">${top3.map((g, i) => buildCol(labels[i], g, i)).join('')}</div>`
      : `<div style="color:#64748b; font-weight:900;">Chưa có dữ liệu xếp hạng.</div>`;

    const el = document.getElementById(`${containerId}_ranking`);
    if (el) el.innerHTML = html;
  }

  function renderLevelPie(containerId, items, maxScore, targetElId) {
    const list = Array.isArray(items) ? items.slice() : [];
    const scoreOf = (x) => {
      if (!x) return 0;
      if (x.overrideScore != null && Number.isFinite(Number(x.overrideScore))) return Number(x.overrideScore);
      return Number(x.avgScore) || 0;
    };

    const counts = { gioi: 0, kha: 0, trungbinh: 0, yeu: 0, kem: 0 };
    list.forEach((x) => {
      const lvl = classifyLevel10(scoreOf(x));
      counts[lvl] = (counts[lvl] || 0) + 1;
    });
    const total = list.length || 0;
    const pct = (n) => total ? Math.round((n / total) * 100) : 0;

    const slices = [
      { key: 'gioi', label: 'Giỏi', color: 'rgba(34,197,94,0.9)', n: counts.gioi },
      { key: 'kha', label: 'Khá', color: 'rgba(59,130,246,0.9)', n: counts.kha },
      { key: 'trungbinh', label: 'Trung bình', color: 'rgba(245,158,11,0.9)', n: counts.trungbinh },
      { key: 'yeu', label: 'Yếu', color: 'rgba(244,63,94,0.9)', n: counts.yeu },
      { key: 'kem', label: 'Kém', color: 'rgba(100,116,139,0.9)', n: counts.kem },
    ];

    // conic-gradient stops
    let acc = 0;
    const stops = slices.map((s) => {
      const start = acc;
      const p = total ? (s.n / total) * 100 : 0;
      acc += p;
      return `${s.color} ${start.toFixed(2)}% ${acc.toFixed(2)}%`;
    }).join(', ');

    const el = document.getElementById(targetElId || `${containerId}_pie`);
    if (!el) return;

    el.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between; border:1px solid #e2e8f0; border-radius:14px; padding:12px; background:#ffffff;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:110px; height:110px; border-radius:999px; background:conic-gradient(${stops || 'rgba(226,232,240,0.9) 0% 100%'}); position:relative; border:1px solid rgba(226,232,240,0.9);">
            <div style="position:absolute; inset:18px; border-radius:999px; background:#ffffff; border:1px solid rgba(226,232,240,0.9);"></div>
            <div style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-weight:1000; color:#0f172a; font-size:12px;">${total} mục</div>
          </div>
          <div style="min-width:220px;">
            <div style="font-weight:1000; color:#0f172a;">Xếp loại năng lực (TB)</div>
            <div style="margin-top:4px; color:#64748b; font-weight:800; font-size:12px;">Thang điểm: ${Number(maxScore || 10)} • Ngưỡng: Giỏi≥8, Khá≥6.5, TB≥5, Yếu≥3.5</div>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:flex-end;">
          ${slices.map(s => `
            <div style="display:flex; align-items:center; gap:8px; padding:6px 10px; border-radius:999px; border:1px solid #e2e8f0; background:#f8fafc;">
              <div style="width:10px; height:10px; border-radius:999px; background:${s.color};"></div>
              <div style="font-weight:900; color:#0f172a; font-size:12px;">${s.label}</div>
              <div style="color:#64748b; font-weight:900; font-size:12px;">${s.n} (${pct(s.n)}%)</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function buildBarHtml(pct, tone) {
    const color = tone === 'good' ? 'rgba(34,197,94,0.85)'
      : (tone === 'mid' ? 'rgba(59,130,246,0.85)'
      : 'rgba(245,158,11,0.85)');
    return `
      <div style="height:12px; border-radius:999px; background:rgba(148,163,184,0.15); border:1px solid rgba(226,232,240,0.12); overflow:hidden;">
        <div style="width:${Math.max(0, Math.min(100, pct))}%; height:100%; background:${color};"></div>
      </div>
    `;
  }

  function renderTeacherTable(containerId, merged, maxScore, ctx) {
    const listEl = document.getElementById(`${containerId}_list`);
    if (!listEl) return;

    const criteria = Array.isArray(ctx?.criteria) ? ctx.criteria : [];
    const criteriaCount = criteria.length;

    // Criteria mode (0..10 per criterion, total = avg across criteria)
    if (criteriaCount > 0) {
      const eff = (x) => (x.overrideScore != null && Number.isFinite(Number(x.overrideScore))) ? Number(x.overrideScore) : Number(x.avgScore) || 0;
      const colCount = 4 + criteriaCount;

      const rows = (Array.isArray(merged) ? merged : []).map((sub, idx) => {
        const viewBtnId = `${containerId}_tbl_view_${idx}`;
        const viewerRowId = `${containerId}_tbl_viewerrow_${idx}`;
        const viewerCellId = `${containerId}_tbl_viewercell_${idx}`;
        const scoreInputId = `${containerId}_tbl_score_${idx}`;

        return {
          sub,
          viewBtnId,
          viewerRowId,
          viewerCellId,
          scoreInputId,
          html: `
            <tr style="border-top:1px solid #e2e8f0;">
              <td style="padding:8px 6px; color:#64748b; font-weight:900; width:44px; white-space:nowrap;">${idx + 1}</td>
              <td style="padding:8px 6px; color:#0f172a; font-weight:1000; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(sub.studentName)}</td>
              <td style="padding:8px 6px; width:74px; white-space:nowrap;">
                <button type="button" id="${viewBtnId}" class="btn btn-secondary" style="padding:6px 8px; font-size:12px;">👁️ Xem</button>
              </td>
              <td style="padding:8px 6px; width:150px;">
                <input id="${scoreInputId}" type="number" min="0" max="${maxScore}" step="0.5" value="${sub.overrideScore != null ? escapeHtml(String(sub.overrideScore)) : ''}"
                  placeholder="Điểm" style="width:100%; padding:7px 8px; border:1px solid #cbd5e1; border-radius:10px; font-weight:1000; background:#ffffff; color:#0f172a;" />
                <div style="margin-top:4px; color:#64748b; font-size:11px; font-weight:800;">TB: ${Number(sub.avgScore || 0).toFixed(1)} • ${Number(sub.count || 0)} lượt</div>
                <div style="margin-top:4px; color:#0ea5e9; font-size:12px; font-weight:1000;">${eff(sub).toFixed(1)} / ${maxScore}</div>
              </td>
              ${criteria.map((c, i) => {
                const v = Number(sub.criterionAvgs?.[i] || 0);
                return `<td style="padding:8px 6px; width:110px; text-align:center;">
                  <div style="font-weight:1000; color:#0f172a;">${v.toFixed(1)}</div>
                </td>`;
              }).join('')}
            </tr>
            <tr id="${viewerRowId}" style="display:none;">
              <td colspan="${colCount}" id="${viewerCellId}" style="padding:0 8px 10px 8px;"></td>
            </tr>
          `
        };
      });

      listEl.innerHTML = `
        <div style="overflow:auto; border:1px solid #e2e8f0; border-radius:14px; background:#ffffff;">
          <table style="width:100%; border-collapse:collapse; min-width:${Math.max(860, 500 + criteriaCount * 110)}px;">
            <thead>
              <tr>
                <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:44px;">#</th>
                <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc;">Tên</th>
                <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:74px;">Xem</th>
                <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:150px;">Điểm tổng hợp</th>
                ${criteria.map((c) => `<th style="text-align:center; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:110px;">${escapeHtml(c)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => r.html).join('')}
            </tbody>
          </table>
        </div>
      `;

      rows.forEach((r) => {
        const sub = r.sub;
        const viewBtn = document.getElementById(r.viewBtnId);
        const viewerRow = document.getElementById(r.viewerRowId);
        const viewerCell = document.getElementById(r.viewerCellId);
        if (viewBtn && viewerRow && viewerCell) {
          viewBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const open = viewerRow.style.display !== 'none';
            if (open) {
              viewerRow.style.display = 'none';
              viewerCell.innerHTML = '';
            } else {
              viewerCell.innerHTML = buildViewerHtml(sub);
              viewerRow.style.display = '';
            }
          };
        }

        const inputEl = document.getElementById(r.scoreInputId);
        if (inputEl) {
          const saveOverride = async () => {
            const raw = String(inputEl.value || '').trim();
            const hasVal = raw !== '';
            const scoreNum = hasVal ? clampNumber(raw, 0, maxScore) : null;
            if (hasVal && scoreNum == null) {
              alert(`Điểm không hợp lệ (0 - ${maxScore}).`);
              return;
            }

            const payload = {
              targetStudentName: sub.studentName,
              targetSlideNumber: Number(ctx?.targetSlideNumber),
              peerSlideNumber: Number(ctx?.peerSlideNumber),
              overrideScore: scoreNum
            };

            const resp = await fetchJson('/api/peergrade/override', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });

            if (!resp || !resp.success) {
              alert(resp?.message || 'Không lưu được điểm.');
              return;
            }

            PeerGrade.teacherRefresh(containerId);
          };

          inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              saveOverride();
            }
          });
          inputEl.addEventListener('blur', () => saveOverride());
        }
      });

      return;
    }

    const eff = (x) => (x.overrideScore != null && Number.isFinite(Number(x.overrideScore))) ? Number(x.overrideScore) : Number(x.avgScore) || 0;

    const rows = (Array.isArray(merged) ? merged : []).map((sub, idx) => {
      const effective = eff(sub);
      const pct = maxScore > 0 ? Math.round((effective / maxScore) * 100) : 0;
      const tone = pct >= 80 ? 'good' : (pct >= 50 ? 'mid' : 'low');

      const viewBtnId = `${containerId}_tbl_view_${idx}`;
      const viewerRowId = `${containerId}_tbl_viewerrow_${idx}`;
      const viewerCellId = `${containerId}_tbl_viewercell_${idx}`;
      const scoreInputId = `${containerId}_tbl_score_${idx}`;

      return {
        sub,
        viewBtnId,
        viewerRowId,
        viewerCellId,
        scoreInputId,
        html: `
          <tr style="border-top:1px solid #e2e8f0;">
            <td style="padding:8px 6px; color:#64748b; font-weight:900; width:44px; white-space:nowrap;">${idx + 1}</td>
            <td style="padding:8px 6px; color:#0f172a; font-weight:1000; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(sub.studentName)}</td>
            <td style="padding:8px 6px; width:74px; white-space:nowrap;">
              <button type="button" id="${viewBtnId}" class="btn btn-secondary" style="padding:6px 8px; font-size:12px;">👁️ Xem</button>
            </td>
            <td style="padding:8px 6px; width:124px;">
              <input id="${scoreInputId}" type="number" min="0" max="${maxScore}" step="0.5" value="${sub.overrideScore != null ? escapeHtml(String(sub.overrideScore)) : ''}"
                placeholder="Điểm" style="width:100%; padding:7px 8px; border:1px solid #cbd5e1; border-radius:10px; font-weight:1000; background:#ffffff; color:#0f172a;" />
              <div style="margin-top:4px; color:#64748b; font-size:11px; font-weight:800;">TB: ${Number(sub.avgScore || 0).toFixed(1)} • ${Number(sub.count || 0)} lượt</div>
            </td>
            <td style="padding:8px 6px;">
              <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                <div style="flex:1; min-width:0;">${buildBarHtml(pct, tone)}</div>
                <div style="width:84px; text-align:right; color:#0ea5e9; font-weight:1000; white-space:nowrap; font-size:12px;">${effective.toFixed(1)} / ${maxScore}</div>
              </div>
            </td>
          </tr>
          <tr id="${viewerRowId}" style="display:none;">
            <td colspan="5" id="${viewerCellId}" style="padding:0 8px 10px 8px;"></td>
          </tr>
        `
      };
    });

    listEl.innerHTML = `
      <div style="overflow:hidden; border:1px solid #e2e8f0; border-radius:14px; background:#ffffff;">
        <table style="width:100%; border-collapse:collapse; table-layout:fixed;">
          <thead>
            <tr>
              <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:44px;">#</th>
              <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc;">Tên</th>
              <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:74px;">Xem</th>
              <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc; width:124px;">Điểm</th>
              <th style="text-align:left; padding:8px 6px; color:#334155; font-weight:1000; font-size:12px; background:#f8fafc;">Biểu đồ</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => r.html).join('')}
          </tbody>
        </table>
      </div>
    `;

    rows.forEach((r) => {
      const sub = r.sub;
      const viewBtn = document.getElementById(r.viewBtnId);
      const viewerRow = document.getElementById(r.viewerRowId);
      const viewerCell = document.getElementById(r.viewerCellId);
      if (viewBtn && viewerRow && viewerCell) {
        viewBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const open = viewerRow.style.display !== 'none';
          if (open) {
            viewerRow.style.display = 'none';
            viewerCell.innerHTML = '';
          } else {
            viewerCell.innerHTML = buildViewerHtml(sub);
            viewerRow.style.display = '';
          }
        };
      }

      const inputEl = document.getElementById(r.scoreInputId);
      if (inputEl) {
        const saveOverride = async () => {
          const raw = String(inputEl.value || '').trim();
          const hasVal = raw !== '';
          const scoreNum = hasVal ? clampNumber(raw, 0, maxScore) : null;
          if (hasVal && scoreNum == null) {
            alert(`Điểm không hợp lệ (0 - ${maxScore}).`);
            return;
          }

          const payload = {
            targetStudentName: sub.studentName,
            targetSlideNumber: Number(ctx?.targetSlideNumber),
            peerSlideNumber: Number(ctx?.peerSlideNumber),
            overrideScore: scoreNum
          };

          const resp = await fetchJson('/api/peergrade/override', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });

          if (!resp || !resp.success) {
            alert(resp?.message || 'Không lưu được điểm.');
            return;
          }

          PeerGrade.teacherRefresh(containerId);
        };

        inputEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            saveOverride();
          }
        });
        inputEl.addEventListener('blur', () => saveOverride());
      }
    });
  }

  function attachStudentHandlers(containerId, opts) {
    const refreshBtn = document.getElementById(`${containerId}_refresh`);
    if (refreshBtn) {
      refreshBtn.onclick = () => PeerGrade.studentRefresh(containerId);
    }

    // Store opts for refresh
    PeerGrade._state = PeerGrade._state || {};
    PeerGrade._state[containerId] = Object.assign({}, opts);
  }

  function attachTeacherState(containerId, opts) {
    PeerGrade._state = PeerGrade._state || {};
    PeerGrade._state[containerId] = Object.assign({}, opts);
  }

  PeerGrade.renderStudentHtml = function (containerId, slideNumber, q, ctx) {
    const currentStudentName = normalizeName(ctx?.studentName);
    const targetSlideNumber = toSlideNumber(q?.peerTargetSlideNumber) || toSlideNumber(slideNumber - 1) || 1;
    const criteria = normalizeCriteriaList(q);
    const criteriaMode = criteria.length > 0;
    const maxScore = criteriaMode ? 10 : (clampNumber(q?.maxScore, 1, 100) || 10);
    const title = q?.text ? String(q.text) : '';

    const mediaHtml = buildSlideMediaHtml(q);
    const defaultMode = criteriaMode ? 'stars' : 'number';
    const inputMode = normalizeInputMode(q?.inputMode, defaultMode);

    const kindTitle = (String(q?.type || '') === 'rubric') ? '📝 Phiếu chấm điểm' : '🧑‍🤝‍🧑 Chấm điểm bài làm';
    const html = renderStudentShell(containerId, kindTitle, title, targetSlideNumber, maxScore, mediaHtml);

    const opts = {
      mode: 'student',
      containerId,
      slideNumber: Number(slideNumber),
      targetSlideNumber: Number(targetSlideNumber),
      maxScore,
      studentName: currentStudentName,
      criteria,
      inputMode,
    };

    return { html, opts };
  };

  PeerGrade.renderTeacherHtml = function (containerId, slideNumber, q) {
    const targetSlideNumber = toSlideNumber(q?.peerTargetSlideNumber) || toSlideNumber(slideNumber - 1) || 1;
    const criteria = normalizeCriteriaList(q);
    const criteriaMode = criteria.length > 0;
    const maxScore = criteriaMode ? 10 : (clampNumber(q?.maxScore, 1, 100) || 10);
    const title = q?.text ? String(q.text) : '';

    const mediaHtml = buildSlideMediaHtml(q);
    const defaultMode = criteriaMode ? 'stars' : 'number';
    const inputMode = normalizeInputMode(q?.inputMode, defaultMode);

    const kindTitle = (String(q?.type || '') === 'rubric') ? '📝 Phiếu chấm điểm (Tiêu chí)' : '🧑‍🤝‍🧑 Tự chấm bài';
    const html = renderTeacherShell(containerId, kindTitle, title, targetSlideNumber, maxScore, mediaHtml);
    const opts = {
      mode: 'teacher',
      containerId,
      slideNumber: Number(slideNumber),
      targetSlideNumber: Number(targetSlideNumber),
      maxScore,
      criteria,
      inputMode,
    };
    return { html, opts };
  };

  PeerGrade.studentMount = function (containerId, opts) {
    attachStudentHandlers(containerId, opts);
    PeerGrade._studentContainers = PeerGrade._studentContainers || new Set();
    PeerGrade._studentContainers.add(containerId);

    // Auto-refresh when teacher clicks "Xem kết quả" (server emits peergradeShowResults)
    if (!PeerGrade._peergradeStudentSocketHooked) {
      try {
        if (window.socket && typeof window.socket.on === 'function') {
          window.socket.on('peergradeShowResults', (payload) => {
            const t = Number(payload?.targetSlideNumber);
            const p = Number(payload?.peerSlideNumber);
            if (!Number.isFinite(t) || !Number.isFinite(p)) return;
            const containers = PeerGrade._studentContainers ? Array.from(PeerGrade._studentContainers) : [];
            containers.forEach((cid) => {
              const st = PeerGrade._state && PeerGrade._state[cid];
              if (!st) return;
              if (Number(st.targetSlideNumber) === t && Number(st.slideNumber) === p) {
                PeerGrade.studentRefresh(cid);
              }
            });
          });
          PeerGrade._peergradeStudentSocketHooked = true;
        }
      } catch (_) {
        // ignore
      }
    }

    // Auto-refresh when teacher changes input mode (server emits peergradeInputModeChanged)
    if (!PeerGrade._peergradeStudentInputModeHooked) {
      try {
        if (window.socket && typeof window.socket.on === 'function') {
          window.socket.on('peergradeInputModeChanged', (payload) => {
            const t = Number(payload?.targetSlideNumber);
            const p = Number(payload?.peerSlideNumber);
            const m = normalizeInputMode(payload?.inputMode, null);
            if (!Number.isFinite(t) || !Number.isFinite(p) || !m) return;
            const containers = PeerGrade._studentContainers ? Array.from(PeerGrade._studentContainers) : [];
            containers.forEach((cid) => {
              const st = PeerGrade._state && PeerGrade._state[cid];
              if (!st) return;
              if (Number(st.targetSlideNumber) === t && Number(st.slideNumber) === p) {
                st.inputMode = m;
                PeerGrade.studentRefresh(cid);
              }
            });
          });
          PeerGrade._peergradeStudentInputModeHooked = true;
        }
      } catch (_) {
        // ignore
      }
    }
    PeerGrade.studentRefresh(containerId);
  };

  PeerGrade.teacherMount = function (containerId, opts) {
    attachTeacherState(containerId, opts);
    PeerGrade._teacherContainers = PeerGrade._teacherContainers || new Set();
    PeerGrade._teacherContainers.add(containerId);

    // Attach live-refresh listener once (requires window.socket exposed by teacher.html)
    if (!PeerGrade._peergradeSocketHooked) {
      try {
        if (window.socket && typeof window.socket.on === 'function') {
          window.socket.on('peergradeChanged', (payload) => {
            const t = Number(payload?.targetSlideNumber);
            const p = Number(payload?.peerSlideNumber);
            if (!Number.isFinite(t) || !Number.isFinite(p)) return;
            const containers = PeerGrade._teacherContainers ? Array.from(PeerGrade._teacherContainers) : [];
            containers.forEach((cid) => {
              const st = PeerGrade._state && PeerGrade._state[cid];
              if (!st) return;
              if (Number(st.targetSlideNumber) === t && Number(st.slideNumber) === p) {
                PeerGrade.teacherRefresh(cid);
              }
            });
          });
          PeerGrade._peergradeSocketHooked = true;
        }
      } catch (e) {
        // ignore
      }
    }
    PeerGrade.teacherRefresh(containerId);
  };

  PeerGrade.studentRefresh = async function (containerId) {
    const st = PeerGrade._state && PeerGrade._state[containerId];
    if (!st) return;

    const statusEl = document.getElementById(`${containerId}_status`);
    const listEl = document.getElementById(`${containerId}_list`);

    if (statusEl) statusEl.textContent = 'Đang tải…';
    if (listEl) listEl.innerHTML = '';

    const targetSlideNumber = Number(st.targetSlideNumber);
    const peerSlideNumber = Number(st.slideNumber);
    const graderName = normalizeName(st.studentName);
    const criteria = Array.isArray(st.criteria) ? st.criteria : [];
    const criteriaCount = criteria.length;

    if (!graderName) {
      if (statusEl) statusEl.textContent = 'Bạn chưa có tên (vui lòng tham gia trước).';
      return;
    }

    const state = await fetchJson(`/api/peergrade/state?targetSlideNumber=${encodeURIComponent(targetSlideNumber)}&peerSlideNumber=${encodeURIComponent(peerSlideNumber)}&graderName=${encodeURIComponent(graderName)}&criteriaCount=${encodeURIComponent(criteriaCount)}`);

    if (!state || !state.success) {
      if (statusEl) statusEl.textContent = state?.message || 'Không tải được dữ liệu.';
      return;
    }

    const submissions = normalizeSubmissions(state.submissionsResp);
    const myGradesByTarget = state.myGradesByTarget || {};
    const myDisplayNameForTarget = normalizeName(state.myDisplayNameForTarget) || graderName;
    const showResults = !!state.showResults;
    const resultItems = Array.isArray(state.items) ? state.items : [];
    const maxScore = Number(st.maxScore) || 10;
    const inputMode = normalizeInputMode(state.inputMode, normalizeInputMode(st.inputMode, (criteriaCount > 0 ? 'stars' : 'number')));
    st.inputMode = inputMode;

    if (!submissions.length) {
      if (statusEl) statusEl.textContent = 'Chưa có bài nộp nào.';
      return;
    }

    if (statusEl) statusEl.textContent = `Có ${submissions.length} bài nộp.`;

    // =====================
    // Criteria mode (stars)
    // =====================
    if (criteriaCount > 0) {
      // Show results (ranking + pie) only after teacher clicks "Xem kết quả"
      const resultsWrap = document.getElementById(`${containerId}_results`);
      if (resultsWrap) resultsWrap.style.display = showResults ? '' : 'none';
      if (showResults) {
        renderTeacherRanking(containerId, resultItems, maxScore);
        renderLevelPie(containerId, resultItems, maxScore);
      } else {
        const rk = document.getElementById(`${containerId}_ranking`);
        const pie = document.getElementById(`${containerId}_pie`);
        if (rk) rk.innerHTML = '';
        if (pie) pie.innerHTML = '';
      }

      // Prepare row meta for event handlers
      const rowMeta = submissions.map((sub, idx) => {
        const targetName = sub.studentName;
        const isSelf = normalizeName(targetName) === myDisplayNameForTarget;
        const my = myGradesByTarget[targetName] || null;
        const already = !!my;
        const prevScores = Array.isArray(my?.criteriaScores) ? my.criteriaScores : [];
        const scores = Array.from({ length: criteriaCount }, (_, i) => {
          const v = clampNumber(prevScores[i], 0, 10);
          return v == null ? 0 : v;
        });
        const stars = scores.map((s) => scoreToStars(s));
        return { idx, sub, targetName, isSelf, already, scores, stars };
      });

      const lockTag = (isSelf, already) => isSelf
        ? `<span style="margin-left:6px; font-size:11px; font-weight:1000; color:#475569; background:#e2e8f0; padding:2px 8px; border-radius:999px;">Bài của bạn</span>`
        : (already ? `<span style="margin-left:6px; font-size:11px; font-weight:1000; color:#065f46; background:#d1fae5; padding:2px 8px; border-radius:999px;">Đã chấm</span>` : '');

      const starBtnStyle = (on, disabled) => {
        const fg = on ? '#f59e0b' : '#94a3b8';
        const bg = 'transparent';
        const cur = disabled ? 'not-allowed' : 'pointer';
        return `border:none; background:${bg}; color:${fg}; font-size:16px; line-height:1; padding:2px 2px; cursor:${cur}; font-weight:1000;`;
      };

      const renderStarsCell = (rowIdx, critIdx, stars, disabled) => {
        const s = Number(stars) || 0;
        return `
          <td style="padding:6px 6px; width:120px; text-align:center;">
            <div style="display:flex; align-items:center; justify-content:center; gap:2px;">
              ${[1,2,3,4,5].map(k => {
                const on = k <= s;
                return `<button type="button" data-pg-star="${k}" data-pg-row="${rowIdx}" data-pg-crit="${critIdx}" ${disabled ? 'disabled' : ''} style="${starBtnStyle(on, disabled)}">${on ? '★' : '☆'}</button>`;
              }).join('')}
            </div>
          </td>
        `;
      };

      const renderNumberCell = (rowIdx, critIdx, score, disabled) => {
        const v = clampNumber(score, 0, 10);
        const val = v == null ? '' : String(v);
        return `
          <td style="padding:6px 6px; width:120px; text-align:center;">
            <input type="number" min="0" max="10" step="1" value="${escapeHtml(val)}" ${disabled ? 'disabled' : ''}
              data-pg-num="1" data-pg-row="${rowIdx}" data-pg-crit="${critIdx}"
              style="width:86px; padding:6px 8px; border:1px solid #e5e7eb; border-radius:10px; font-weight:1000; font-size:12px; text-align:center;" />
          </td>
        `;
      };

      const renderSliderCell = (rowIdx, critIdx, score, disabled) => {
        const v = clampNumber(score, 0, 10);
        const val = v == null ? 0 : v;
        const labelId = `${containerId}_pgsl_${rowIdx}_${critIdx}`;
        return `
          <td style="padding:6px 6px; width:160px; text-align:center;">
            <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
              <input type="range" min="0" max="10" step="1" value="${escapeHtml(String(val))}" ${disabled ? 'disabled' : ''}
                data-pg-slider="1" data-pg-row="${rowIdx}" data-pg-crit="${critIdx}" style="width:140px;" />
              <div id="${labelId}" style="font-size:12px; color:#334155; font-weight:1000;">${escapeHtml(String(val))}</div>
            </div>
          </td>
        `;
      };

      const renderPopupCell = (rowIdx, critIdx, score, disabled) => {
        const v = clampNumber(score, 0, 10);
        const val = v == null ? 0 : v;
        return `
          <td style="padding:6px 6px; width:120px; text-align:center;">
            <select ${disabled ? 'disabled' : ''} data-pg-sel="1" data-pg-row="${rowIdx}" data-pg-crit="${critIdx}"
              style="width:92px; padding:6px 8px; border:1px solid #e5e7eb; border-radius:10px; font-weight:1000; font-size:12px;">
              ${Array.from({ length: 11 }).map((_, i) => {
                const sel = (Number(i) === Number(val)) ? 'selected' : '';
                return `<option value="${i}" ${sel}>${i}</option>`;
              }).join('')}
            </select>
          </td>
        `;
      };

      const renderCriterionCell = (rowIdx, critIdx, r, disabled) => {
        if (inputMode === 'number') return renderNumberCell(rowIdx, critIdx, r.scores[critIdx], disabled);
        if (inputMode === 'slider') return renderSliderCell(rowIdx, critIdx, r.scores[critIdx], disabled);
        if (inputMode === 'popup') return renderPopupCell(rowIdx, critIdx, r.scores[critIdx], disabled);
        return renderStarsCell(rowIdx, critIdx, r.stars[critIdx], disabled);
      };

      const colCount = 4 + criteriaCount;
      const rowsHtml = rowMeta.map((r) => {
        const viewBtnId = `${containerId}_st_view_${r.idx}`;
        const viewerRowId = `${containerId}_st_viewerrow_${r.idx}`;
        const viewerCellId = `${containerId}_st_viewercell_${r.idx}`;
        const gradeBtnId = `${containerId}_st_grade_${r.idx}`;
        const disabled = r.isSelf || r.already;

        return `
          <tr style="border-top:1px solid rgba(226,232,240,0.9);">
            <td style="padding:6px 6px; color:#64748b; font-weight:900; width:44px; font-size:12px;">${r.idx + 1}</td>
            <td style="padding:6px 6px; color:#0f172a; font-weight:1000; font-size:13px;">👤 ${escapeHtml(r.targetName)}${lockTag(r.isSelf, r.already)}</td>
            <td style="padding:6px 6px; width:84px;">
              <button type="button" id="${viewBtnId}" style="border:none; border-radius:10px; padding:6px 8px; font-weight:1000; cursor:pointer; background:#0f766e; color:white; font-size:12px;">👁️ Xem</button>
            </td>
            ${criteria.map((_, cIdx) => renderCriterionCell(r.idx, cIdx, r, disabled)).join('')}
            <td style="padding:6px 6px; width:92px;">
              <button type="button" id="${gradeBtnId}" ${disabled ? 'disabled' : ''}
                style="border:none; border-radius:10px; padding:6px 8px; font-weight:1000; cursor:pointer; background:${disabled ? '#cbd5e1' : '#10b981'}; color:${disabled ? '#334155' : 'white'}; width:100%; font-size:12px;">
                ✓ Chấm
              </button>
            </td>
          </tr>
          <tr id="${viewerRowId}" style="display:none;">
            <td colspan="${colCount}" id="${viewerCellId}" style="padding:0 6px 8px 6px;"></td>
          </tr>
        `;
      }).join('');

      if (listEl) {
        listEl.innerHTML = `
          <div style="overflow:auto; border:1px solid rgba(226,232,240,0.9); border-radius:14px; background:#ffffff;">
            <table style="width:100%; border-collapse:collapse; min-width:${Math.max(860, 420 + criteriaCount * 120)}px;">
              <thead>
                <tr>
                  <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">#</th>
                  <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Tên</th>
                  <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Xem</th>
                  ${criteria.map((c) => `<th style="text-align:center; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">${escapeHtml(c)}</th>`).join('')}
                  <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Chấm</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        `;
      }

      // Attach handlers
      rowMeta.forEach((r) => {
        const viewBtn = document.getElementById(`${containerId}_st_view_${r.idx}`);
        const viewerRow = document.getElementById(`${containerId}_st_viewerrow_${r.idx}`);
        const viewerCell = document.getElementById(`${containerId}_st_viewercell_${r.idx}`);
        if (viewBtn && viewerRow && viewerCell) {
          viewBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const open = viewerRow.style.display !== 'none';
            if (open) {
              viewerRow.style.display = 'none';
              viewerCell.innerHTML = '';
            } else {
              viewerCell.innerHTML = buildViewerHtml(r.sub);
              viewerRow.style.display = '';
            }
          };
        }

        const gradeBtn = document.getElementById(`${containerId}_st_grade_${r.idx}`);
        if (gradeBtn) {
          gradeBtn.onclick = async (e) => {
            e.preventDefault();
            e.stopPropagation();

            const scores = (inputMode === 'stars')
              ? r.stars.map((s) => starsToScore(s))
              : r.scores.map((v) => {
                const n = clampNumber(v, 0, 10);
                return n == null ? 0 : n;
              });
            const payload = {
              targetStudentName: r.targetName,
              targetSlideNumber: targetSlideNumber,
              peerSlideNumber: peerSlideNumber,
              graderName: graderName,
              criteriaScores: scores
            };

            const resp = await fetchJson('/api/peergrade/grade', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });

            if (!resp || !resp.success) {
              alert(resp?.message || 'Không lưu được điểm.');
              return;
            }

            try {
              if (window.socket && typeof window.socket.emit === 'function') {
                window.socket.emit('peergradeChanged', { targetSlideNumber, peerSlideNumber });
              }
            } catch (e2) {}

            PeerGrade.studentRefresh(containerId);
          };
        }
      });

      // Star click handler (event delegation)
      if (listEl) {
        listEl.querySelectorAll('button[data-pg-star]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            const rowIdx = Number(btn.getAttribute('data-pg-row'));
            const critIdx = Number(btn.getAttribute('data-pg-crit'));
            const star = Number(btn.getAttribute('data-pg-star'));
            const r = rowMeta[rowIdx];
            if (!r || r.isSelf || r.already) return;
            if (!Number.isFinite(critIdx) || critIdx < 0 || critIdx >= criteriaCount) return;
            if (!Number.isFinite(star) || star < 1 || star > 5) return;

            const cur = Number(r.stars[critIdx] || 0);
            r.stars[critIdx] = (cur === star) ? 0 : star;
            r.scores[critIdx] = starsToScore(r.stars[critIdx]);

            // Update visuals for this cell
            listEl.querySelectorAll(`button[data-pg-row="${rowIdx}"][data-pg-crit="${critIdx}"]`).forEach((b) => {
              const k = Number(b.getAttribute('data-pg-star'));
              const on = k <= r.stars[critIdx];
              b.textContent = on ? '★' : '☆';
              b.style.color = on ? '#f59e0b' : '#94a3b8';
            });
          });
        });

        // Number input for criteria
        listEl.querySelectorAll('input[data-pg-num]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const rowIdx = Number(inp.getAttribute('data-pg-row'));
            const critIdx = Number(inp.getAttribute('data-pg-crit'));
            const r = rowMeta[rowIdx];
            if (!r || r.isSelf || r.already) return;
            if (!Number.isFinite(critIdx) || critIdx < 0 || critIdx >= criteriaCount) return;
            const v = clampNumber(inp.value, 0, 10);
            r.scores[critIdx] = v == null ? 0 : v;
            r.stars[critIdx] = scoreToStars(r.scores[critIdx]);
          });
        });

        // Slider input for criteria
        listEl.querySelectorAll('input[data-pg-slider]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const rowIdx = Number(inp.getAttribute('data-pg-row'));
            const critIdx = Number(inp.getAttribute('data-pg-crit'));
            const r = rowMeta[rowIdx];
            if (!r || r.isSelf || r.already) return;
            if (!Number.isFinite(critIdx) || critIdx < 0 || critIdx >= criteriaCount) return;
            const v = clampNumber(inp.value, 0, 10);
            r.scores[critIdx] = v == null ? 0 : v;
            r.stars[critIdx] = scoreToStars(r.scores[critIdx]);
            const lbl = document.getElementById(`${containerId}_pgsl_${rowIdx}_${critIdx}`);
            if (lbl) lbl.textContent = String(r.scores[critIdx]);
          });
        });

        // Popup(select) for criteria
        listEl.querySelectorAll('select[data-pg-sel]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const rowIdx = Number(sel.getAttribute('data-pg-row'));
            const critIdx = Number(sel.getAttribute('data-pg-crit'));
            const r = rowMeta[rowIdx];
            if (!r || r.isSelf || r.already) return;
            if (!Number.isFinite(critIdx) || critIdx < 0 || critIdx >= criteriaCount) return;
            const v = clampNumber(sel.value, 0, 10);
            r.scores[critIdx] = v == null ? 0 : v;
            r.stars[critIdx] = scoreToStars(r.scores[critIdx]);
          });
        });
      }

      return;
    }

    const rows = submissions.map((sub, idx) => {
      const targetName = sub.studentName;
      const isSelf = normalizeName(targetName) === myDisplayNameForTarget;
      const my = myGradesByTarget[targetName] || null;
      const already = !!my;
      const scoreVal = already ? String(my.score ?? '') : '';
      const commentVal = already ? String(my.comment ?? '') : '';

      const viewBtnId = `${containerId}_st_view_${idx}`;
      const viewerRowId = `${containerId}_st_viewerrow_${idx}`;
      const viewerCellId = `${containerId}_st_viewercell_${idx}`;
      const scoreId = `${containerId}_st_score_${idx}`;
      const commentId = `${containerId}_st_comment_${idx}`;
      const gradeBtnId = `${containerId}_st_grade_${idx}`;

      const lockTag = isSelf
        ? `<span style="margin-left:6px; font-size:11px; font-weight:1000; color:#475569; background:#e2e8f0; padding:2px 8px; border-radius:999px;">Bài của bạn</span>`
        : (already ? `<span style="margin-left:6px; font-size:11px; font-weight:1000; color:#065f46; background:#d1fae5; padding:2px 8px; border-radius:999px;">Đã chấm</span>` : '');

      const disabled = isSelf || already;
      const scoreNum0 = clampNumber(scoreVal, 0, maxScore);
      const scoreStored = scoreNum0 == null ? '' : String(scoreNum0);
      const hiddenScoreInput = `<input id="${scoreId}" type="number" value="${escapeHtml(scoreStored || '0')}" ${disabled ? 'disabled' : ''} style="display:none;" />`;

      const scoreToStarsMax = (score, max) => {
        const s = clampNumber(score, 0, max);
        if (s == null || !max) return 0;
        return Math.max(0, Math.min(5, Math.round((Number(s) / Number(max)) * 5)));
      };

      const starBtnStyle2 = (on, disabled0) => {
        const fg = on ? '#f59e0b' : '#94a3b8';
        const cur = disabled0 ? 'not-allowed' : 'pointer';
        return `border:none; background:transparent; color:${fg}; font-size:18px; line-height:1; padding:2px 2px; cursor:${cur}; font-weight:1000;`;
      };

      let scoreCellHtml = '';
      if (inputMode === 'stars') {
        const stars = scoreToStarsMax(scoreNum0, maxScore);
        scoreCellHtml = `
          <td style="padding:6px 6px; width:140px;">
            ${hiddenScoreInput}
            <div style="display:flex; align-items:center; justify-content:center; gap:2px;">
              ${[1,2,3,4,5].map(k => {
                const on = k <= stars;
                return `<button type="button" data-pg-scorestar="${k}" data-pg-row="${idx}" ${disabled ? 'disabled' : ''} style="${starBtnStyle2(on, disabled)}">${on ? '★' : '☆'}</button>`;
              }).join('')}
            </div>
          </td>
        `;
      } else if (inputMode === 'slider') {
        const val = scoreNum0 == null ? 0 : scoreNum0;
        scoreCellHtml = `
          <td style="padding:6px 6px; width:170px;">
            ${hiddenScoreInput}
            <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
              <input type="range" min="0" max="${escapeHtml(String(maxScore))}" step="0.5" value="${escapeHtml(String(val))}" ${disabled ? 'disabled' : ''}
                data-pg-score-slider="1" data-pg-row="${idx}" style="width:150px;" />
              <div id="${containerId}_pgsl_score_${idx}" style="font-size:12px; color:#334155; font-weight:1000;">${escapeHtml(String(val))}</div>
            </div>
          </td>
        `;
      } else if (inputMode === 'popup' && Number.isFinite(maxScore) && maxScore > 0 && maxScore <= 20) {
        const val = scoreNum0 == null ? 0 : Math.round(scoreNum0);
        scoreCellHtml = `
          <td style="padding:6px 6px; width:140px;">
            ${hiddenScoreInput}
            <select data-pg-score-sel="1" data-pg-row="${idx}" ${disabled ? 'disabled' : ''}
              style="width:100%; padding:6px 8px; border:1px solid #e5e7eb; border-radius:10px; font-weight:1000; font-size:12px;">
              ${Array.from({ length: Math.floor(maxScore) + 1 }).map((_, i) => {
                const sel = (Number(i) === Number(val)) ? 'selected' : '';
                return `<option value="${i}" ${sel}>${i}</option>`;
              }).join('')}
            </select>
          </td>
        `;
      } else {
        scoreCellHtml = `
          <td style="padding:6px 6px; width:104px;">
            <input id="${scoreId}" type="number" min="0" max="${maxScore}" step="0.5" value="${escapeHtml(scoreVal)}" ${disabled ? 'disabled' : ''}
              placeholder="Điểm" style="width:100%; padding:6px 8px; border:1px solid #e5e7eb; border-radius:10px; font-weight:1000; font-size:12px;" />
          </td>
        `;
      }

      return {
        sub,
        isSelf,
        already,
        ids: { viewBtnId, viewerRowId, viewerCellId, scoreId, commentId, gradeBtnId },
        html: `
          <tr style="border-top:1px solid rgba(226,232,240,0.9);">
            <td style="padding:6px 6px; color:#64748b; font-weight:900; width:44px; font-size:12px;">${idx + 1}</td>
            <td style="padding:6px 6px; color:#0f172a; font-weight:1000; font-size:13px;">👤 ${escapeHtml(targetName)}${lockTag}</td>
            <td style="padding:6px 6px; width:84px;">
              <button type="button" id="${viewBtnId}" style="border:none; border-radius:10px; padding:6px 8px; font-weight:1000; cursor:pointer; background:#0f766e; color:white; font-size:12px;">👁️ Xem</button>
            </td>
            ${scoreCellHtml}
            <td style="padding:6px 6px;">
              <input id="${commentId}" type="text" value="${escapeHtml(commentVal)}" ${isSelf || already ? 'disabled' : ''}
                placeholder="Nhận xét" style="width:100%; padding:6px 8px; border:1px solid #e5e7eb; border-radius:10px; font-weight:900; font-size:12px;" />
            </td>
            <td style="padding:6px 6px; width:84px;">
              <button type="button" id="${gradeBtnId}" ${isSelf || already ? 'disabled' : ''}
                style="border:none; border-radius:10px; padding:6px 8px; font-weight:1000; cursor:pointer; background:${isSelf || already ? '#cbd5e1' : '#10b981'}; color:${isSelf || already ? '#334155' : 'white'}; width:100%; font-size:12px;">
                ✓ Chấm
              </button>
            </td>
          </tr>
          <tr id="${viewerRowId}" style="display:none;">
            <td colspan="6" id="${viewerCellId}" style="padding:0 6px 8px 6px;"></td>
          </tr>
        `
      };
    });

    // Show results (ranking + pie) only after teacher clicks "Xem kết quả"
    const resultsWrap = document.getElementById(`${containerId}_results`);
    if (resultsWrap) resultsWrap.style.display = showResults ? '' : 'none';
    if (showResults) {
      renderTeacherRanking(containerId, resultItems, maxScore);
      renderLevelPie(containerId, resultItems, maxScore);
    } else {
      const rk = document.getElementById(`${containerId}_ranking`);
      const pie = document.getElementById(`${containerId}_pie`);
      if (rk) rk.innerHTML = '';
      if (pie) pie.innerHTML = '';
    }

    if (listEl) {
      listEl.innerHTML = `
        <div style="overflow:auto; border:1px solid rgba(226,232,240,0.9); border-radius:14px; background:#ffffff;">
          <table style="width:100%; border-collapse:collapse; min-width:860px;">
            <thead>
              <tr>
                <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">#</th>
                <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Tên</th>
                <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Xem</th>
                <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Điểm</th>
                <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Nhận xét</th>
                <th style="text-align:left; padding:10px 8px; color:#334155; font-weight:1000; font-size:12px;">Chấm</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => r.html).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    rows.forEach((r) => {
      const sub = r.sub;
      const { viewBtnId, viewerRowId, viewerCellId, scoreId, commentId, gradeBtnId } = r.ids;

      const viewBtn = document.getElementById(viewBtnId);
      const viewerRow = document.getElementById(viewerRowId);
      const viewerCell = document.getElementById(viewerCellId);
      if (viewBtn && viewerRow && viewerCell) {
        viewBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const open = viewerRow.style.display !== 'none';
          if (open) {
            viewerRow.style.display = 'none';
            viewerCell.innerHTML = '';
          } else {
            viewerCell.innerHTML = buildViewerHtml(sub);
            viewerRow.style.display = '';
          }
        };
      }

      const gradeBtn = document.getElementById(gradeBtnId);
      if (gradeBtn) {
        gradeBtn.onclick = async (e) => {
          e.preventDefault();
          e.stopPropagation();

          const scoreEl = document.getElementById(scoreId);
          const commentEl = document.getElementById(commentId);

          const score = scoreEl ? scoreEl.value : '';
          const scoreNum = clampNumber(score, 0, maxScore);
          if (scoreNum == null) {
            alert(`Điểm không hợp lệ (0 - ${maxScore}).`);
            return;
          }

          const payload = {
            targetStudentName: sub.studentName,
            targetSlideNumber: targetSlideNumber,
            peerSlideNumber: peerSlideNumber,
            graderName: graderName,
            score: scoreNum,
            comment: commentEl ? String(commentEl.value || '').trim() : ''
          };

          const resp = await fetchJson('/api/peergrade/grade', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });

          if (!resp || !resp.success) {
            alert(resp?.message || 'Không lưu được điểm.');
            return;
          }

          // Notify teacher for live refresh (best-effort)
          try {
            if (window.socket && typeof window.socket.emit === 'function') {
              window.socket.emit('peergradeChanged', { targetSlideNumber, peerSlideNumber });
            }
          } catch (e2) {}

          // Refresh to lock the row
          PeerGrade.studentRefresh(containerId);
        };
      }
    });

    // Extra handlers for alternative input modes (non-criteria)
    if (listEl) {
      // Stars => writes numeric into hidden #scoreId
      listEl.querySelectorAll('button[data-pg-scorestar]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();

          const rowIdx = Number(btn.getAttribute('data-pg-row'));
          const star = Number(btn.getAttribute('data-pg-scorestar'));
          const r = rows[rowIdx];
          if (!r || r.isSelf || r.already) return;
          if (!Number.isFinite(star) || star < 1 || star > 5) return;

          const scoreEl = document.getElementById(r.ids.scoreId);
          if (!scoreEl) return;

          const max0 = Number(maxScore) || 10;
          const curScore = clampNumber(scoreEl.value, 0, max0) || 0;
          const curStars = max0 ? Math.max(0, Math.min(5, Math.round((curScore / max0) * 5))) : 0;
          const nextStars = (curStars === star) ? 0 : star;
          const nextScore = max0 ? (Math.round(((nextStars / 5) * max0) * 2) / 2) : 0;
          scoreEl.value = String(nextScore);

          listEl.querySelectorAll(`button[data-pg-row="${rowIdx}"][data-pg-scorestar]`).forEach((b) => {
            const k = Number(b.getAttribute('data-pg-scorestar'));
            const on = k <= nextStars;
            b.textContent = on ? '★' : '☆';
            b.style.color = on ? '#f59e0b' : '#94a3b8';
          });
        });
      });

      // Slider => writes numeric into hidden #scoreId + updates label
      listEl.querySelectorAll('input[data-pg-score-slider]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const rowIdx = Number(inp.getAttribute('data-pg-row'));
          const r = rows[rowIdx];
          if (!r || r.isSelf || r.already) return;
          const scoreEl = document.getElementById(r.ids.scoreId);
          if (scoreEl) scoreEl.value = String(inp.value);
          const lbl = document.getElementById(`${containerId}_pgsl_score_${rowIdx}`);
          if (lbl) lbl.textContent = String(inp.value);
        });
      });

      // Popup(select) => writes numeric into hidden #scoreId
      listEl.querySelectorAll('select[data-pg-score-sel]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const rowIdx = Number(sel.getAttribute('data-pg-row'));
          const r = rows[rowIdx];
          if (!r || r.isSelf || r.already) return;
          const scoreEl = document.getElementById(r.ids.scoreId);
          if (scoreEl) scoreEl.value = String(sel.value);
        });
      });
    }
  };

  PeerGrade.teacherSetInputMode = async function (containerId, inputMode) {
    const st = PeerGrade._state && PeerGrade._state[containerId];
    if (!st) return;

    const targetSlideNumber = Number(st.targetSlideNumber);
    const peerSlideNumber = Number(st.slideNumber);
    const mode = normalizeInputMode(inputMode, null);
    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber) || !mode) return;

    const resp = await fetchJson('/api/peergrade/input-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetSlideNumber, peerSlideNumber, inputMode: mode })
    });

    if (!resp || !resp.success) {
      alert(resp?.message || 'Không đổi được cách chấm.');
      return;
    }

    st.inputMode = normalizeInputMode(resp.inputMode, mode);
    PeerGrade.teacherRefresh(containerId);
  };

  PeerGrade.teacherRefresh = async function (containerId) {
    const st = PeerGrade._state && PeerGrade._state[containerId];
    if (!st) return;

    const statusEl = document.getElementById(`${containerId}_status`);
    const listEl = document.getElementById(`${containerId}_list`);

    if (statusEl) statusEl.textContent = 'Đang tải…';
    if (listEl) listEl.innerHTML = '';

    const targetSlideNumber = Number(st.targetSlideNumber);
    const peerSlideNumber = Number(st.slideNumber);
    const criteria = Array.isArray(st.criteria) ? st.criteria : [];
    const criteriaCount = criteria.length;

    const state = await fetchJson(`/api/peergrade/teacher-state?targetSlideNumber=${encodeURIComponent(targetSlideNumber)}&peerSlideNumber=${encodeURIComponent(peerSlideNumber)}&criteriaCount=${encodeURIComponent(criteriaCount)}`);

    if (!state || !state.success) {
      if (statusEl) statusEl.textContent = state?.message || 'Không tải được dữ liệu.';
      return;
    }

    const submissions = normalizeSubmissions(state.submissionsResp);
    const stats = Array.isArray(state.items) ? state.items : [];
    const showResults = !!state.showResults;
    const maxScore = Number(st.maxScore) || 10;

    const inputMode = normalizeInputMode(state.inputMode, normalizeInputMode(st.inputMode, (criteriaCount > 0 ? 'stars' : 'number')));
    st.inputMode = inputMode;

    const modeSel = document.getElementById(`${containerId}_inputMode`);
    if (modeSel) {
      modeSel.value = inputMode;
      if (!modeSel._pgHooked) {
        modeSel.addEventListener('change', () => {
          PeerGrade.teacherSetInputMode(containerId, modeSel.value);
        });
        modeSel._pgHooked = true;
      }
    }

    if (!submissions.length) {
      if (statusEl) statusEl.textContent = 'Chưa có bài nộp nào.';
      return;
    }

    // Join stats by studentName; ensure all submissions appear
    const byName = {};
    stats.forEach((it) => {
      if (!it || !it.studentName) return;
      byName[String(it.studentName)] = it;
    });

    const merged = submissions.map((sub) => {
      const it = byName[sub.studentName] || {};
      return {
        studentName: sub.studentName,
        type: sub.type,
        filePath: sub.filePath,
        answer: sub.answer,
        filename: sub.filename,
        avgScore: Number(it.avgScore) || 0,
        count: Number(it.count) || 0,
        overrideScore: (it.overrideScore != null && it.overrideScore !== '') ? Number(it.overrideScore) : null,
        criterionAvgs: Array.isArray(it.criterionAvgs) ? it.criterionAvgs : null,
        criterionCounts: Array.isArray(it.criterionCounts) ? it.criterionCounts : null,
      };
    });

    // Sort by effective score desc
    const eff = (x) => (x.overrideScore != null && Number.isFinite(Number(x.overrideScore))) ? Number(x.overrideScore) : Number(x.avgScore) || 0;
    merged.sort((a, b) => eff(b) - eff(a));

    if (statusEl) statusEl.textContent = `Có ${merged.length} bài nộp.`;
    
    // Always show ranking/results (realtime leaderboard)
    const resultsWrap = document.getElementById(`${containerId}_results`);
    if (resultsWrap) resultsWrap.style.display = '';
    renderTeacherRanking(containerId, merged, maxScore);
    renderLevelPie(containerId, merged, maxScore);

    renderTeacherTable(containerId, merged, maxScore, {
      targetSlideNumber,
      peerSlideNumber,
      criteria
    });
  };

  PeerGrade.teacherApplyResults = async function (containerId) {
    const st = PeerGrade._state && PeerGrade._state[containerId];
    if (!st) return;

    const btn = document.getElementById(`${containerId}_apply`);
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Đang lưu điểm…';
    }

    const payload = {
      targetSlideNumber: Number(st.targetSlideNumber),
      peerSlideNumber: Number(st.slideNumber),
      criteriaCount: Array.isArray(st.criteria) ? st.criteria.length : 0
    };

    const resp = await fetchJson('/api/peergrade/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (btn) {
      btn.disabled = false;
      btn.textContent = '💾 Lưu điểm';
    }

    if (!resp || !resp.success) {
      alert(resp?.message || 'Không lưu được điểm.');
      return;
    }

    // Show confirmation
    const appliedCount = resp.appliedCount || 0;
    if (appliedCount > 0) {
      alert(`✅ Đã lưu điểm cho ${appliedCount} học sinh!`);
    } else {
      alert('Tất cả học sinh đã được chấm điểm trước đó.');
    }

    // Refresh list after applying
    PeerGrade.teacherRefresh(containerId);
  };

  // Convenience for teacher.html inline onclick
  PeerGrade.teacherRefresh = PeerGrade.teacherRefresh;
  PeerGrade.teacherApplyResults = PeerGrade.teacherApplyResults;

  PeerGrade.hideCongrats = hideCongrats;

  window.PeerGrade = PeerGrade;
})();
