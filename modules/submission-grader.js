/* Submission Grader Module
 * - Xem và chấm bài từ học sinh (paint, mindmap, camera, ...)
 * - Click ảnh → phóng to + hiện panel chấm điểm
 * - Click lần 2 → thu nhỏ lại
 * - Hỗ trợ teacher grading và peer grading
 * - Có ô đáp án mẫu để đối chiếu
 * 
 * Usage:
 *   SubmissionGrader.init({ container, socket, role, kind, slideNumber, ... })
 */

(function () {
  const SubmissionGrader = {};

  // ===== UTILITIES =====
  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function $(id, ctx) {
    return (ctx || document).getElementById(id);
  }

  function normalizeName(s) {
    return String(s || '').trim().toLowerCase();
  }

  async function fetchJson(url, opts) {
    try {
      const res = await fetch(url, opts);
      return await res.json();
    } catch (e) {
      return null;
    }
  }

  function formatTime(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function formatScoreBadge(item) {
    const cnt = Number(item?.count || 0);
    const ov = item?.overrideScore;
    const avg = Number(item?.avgScore || 0);
    const score = (ov === null || ov === undefined || ov === '') ? avg : Number(ov);
    const hasScore = Number.isFinite(score) && (cnt > 0 || (ov !== null && ov !== undefined && ov !== ''));
    if (!hasScore) return { text: 'Chưa chấm', score: null };
    const pretty = Number.isFinite(score) ? (Math.round(score * 10) / 10) : 0;
    return { text: `${pretty}${cnt > 0 ? ` (${cnt})` : ''}`, score: pretty };
  }

  // ===== STYLES =====
  function ensureStyles() {
    if ($('submissionGraderStyles')) return;
    const style = document.createElement('style');
    style.id = 'submissionGraderStyles';
    style.textContent = `
      .sg-container { font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
      
      /* Header */
      .sg-header { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; padding: 12px; background: rgba(15,23,42,0.92); border-radius: 12px 12px 0 0; border-bottom: 1px solid rgba(148,163,184,0.25); }
      .sg-title { font-weight: 1000; font-size: 14px; color: #e5e7eb; }
      .sg-subtitle { font-weight: 800; font-size: 12px; color: #94a3b8; }
      .sg-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .sg-btn { border: 0; border-radius: 10px; padding: 8px 12px; font-weight: 900; font-size: 12px; cursor: pointer; transition: all 0.12s ease; }
      .sg-btn.primary { background: #3b82f6; color: white; }
      .sg-btn.primary:hover { background: #2563eb; }
      .sg-btn.ghost { background: rgba(148,163,184,0.14); color: #e5e7eb; }
      .sg-btn.ghost:hover { background: rgba(148,163,184,0.25); }
      .sg-btn.danger { background: #ef4444; color: white; }
      .sg-btn.success { background: #22c55e; color: white; }
      
      /* Answer Key */
      .sg-answer-key { padding: 12px; background: rgba(34,197,94,0.08); border: 1px solid rgba(34,197,94,0.25); border-radius: 12px; margin: 12px; }
      .sg-answer-key-header { display: flex; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 10px; }
      .sg-answer-key-title { font-weight: 1000; font-size: 13px; color: #22c55e; }
      .sg-answer-key-content { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
      .sg-answer-key-text { flex: 1; min-width: 200px; }
      .sg-answer-key-text textarea { width: 100%; min-height: 80px; border: 1px solid rgba(148,163,184,0.25); border-radius: 8px; padding: 10px; font-size: 13px; resize: vertical; background: rgba(255,255,255,0.95); color: #0f172a; }
      .sg-answer-key-image { flex: 0 0 auto; }
      .sg-answer-key-image img { max-width: 200px; max-height: 150px; border-radius: 8px; border: 2px solid rgba(34,197,94,0.5); cursor: pointer; }
      .sg-answer-key-upload { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
      
      /* Grid */
      .sg-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; padding: 12px; }
      
      /* Card */
      .sg-card { background: rgba(15,23,42,0.7); border: 1px solid rgba(148,163,184,0.25); border-radius: 12px; overflow: hidden; transition: all 0.2s ease; cursor: pointer; position: relative; }
      .sg-card:hover { border-color: rgba(59,130,246,0.5); transform: translateY(-2px); }
      .sg-card.expanded { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(95vw, 900px); max-height: 95vh; z-index: 10000; cursor: default; border-color: #3b82f6; box-shadow: 0 25px 80px rgba(0,0,0,0.5); overflow-y: auto; }
      .sg-card.expanded .sg-card-image img, .sg-card.expanded .sg-card-image video { max-height: 50vh; max-width: 100%; }

      /* Preview image/pdf */
      .sg-preview-img-wrap, .sg-preview-pdf-wrap { display: flex; justify-content: center; align-items: center; margin: 8px 0; }
      .sg-preview-img { max-width: 100%; max-height: 220px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.12); cursor: zoom-in; transition: all 0.2s; }
      .sg-preview-img[data-zoom="1"] { cursor: zoom-out; z-index: 10001; }
      .sg-preview-pdf { width: 320px; height: 220px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.12); cursor: zoom-in; transition: all 0.2s; }
      .sg-preview-pdf[data-zoom="1"] { cursor: zoom-out; z-index: 10001; }

      .sg-attach-list { margin: 8px 0 0 0; padding: 0 8px; }
      .sg-attach-text, .sg-attach-file { font-size: 13px; color: #e5e7eb; margin-bottom: 4px; }
      .sg-attach-text b, .sg-attach-file b { color: #38bdf8; }
      .sg-text-preview-link { color: #3b82f6; text-decoration: underline; cursor: pointer; }
      
      .sg-card-image { background: rgba(2,6,23,0.55); display: grid; place-items: center; padding: 8px; min-height: 120px; }
      .sg-card-image img, .sg-card-image video { max-width: 100%; max-height: 180px; display: block; border-radius: 8px; background: rgba(255,255,255,0.04); transition: all 0.2s ease; }

      
      .sg-card-meta { padding: 10px; display: flex; flex-direction: column; gap: 6px; }
      .sg-card-name { font-weight: 1000; font-size: 13px; color: #e5e7eb; display: flex; align-items: center; gap: 6px; }
      .sg-card-members { font-weight: 700; font-size: 11px; color: #94a3b8; word-break: break-word; }
      .sg-card-time { font-weight: 800; font-size: 11px; color: #94a3b8; }
      .sg-card-score { display: inline-flex; align-items: center; gap: 4px; font-weight: 1000; font-size: 11px; color: #fbbf24; background: rgba(251,191,36,0.15); border: 1px solid rgba(251,191,36,0.3); padding: 3px 8px; border-radius: 999px; }
      
      /* Video badge */
      .sg-video-badge { position: absolute; top: 8px; right: 8px; background: rgba(239,68,68,0.9); color: white; padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; }
      
      /* Grading Panel (trong card expanded) */
      .sg-grade-panel { padding: 12px; background: rgba(15,23,42,0.95); border-top: 1px solid rgba(148,163,184,0.25); display: none; }
      .sg-card.expanded .sg-grade-panel { display: block; }
      .sg-grade-panel-row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 10px; }
      .sg-grade-label { font-weight: 900; font-size: 12px; color: #94a3b8; min-width: 80px; }
      .sg-grade-stars { display: flex; gap: 4px; }
      .sg-grade-star { width: 32px; height: 32px; border: 2px solid rgba(251,191,36,0.4); background: rgba(251,191,36,0.1); border-radius: 8px; cursor: pointer; font-size: 18px; display: flex; align-items: center; justify-content: center; transition: all 0.15s ease; }
      .sg-grade-star:hover { border-color: #fbbf24; background: rgba(251,191,36,0.25); }
      .sg-grade-star.active { border-color: #fbbf24; background: #fbbf24; color: #0f172a; }
      .sg-grade-input { width: 80px; border: 1px solid rgba(148,163,184,0.25); border-radius: 8px; padding: 8px 10px; font-size: 14px; font-weight: 900; text-align: center; background: rgba(255,255,255,0.95); color: #0f172a; }
      .sg-grade-comment { flex: 1; min-width: 200px; border: 1px solid rgba(148,163,184,0.25); border-radius: 8px; padding: 8px 10px; font-size: 13px; background: rgba(255,255,255,0.95); color: #0f172a; }
      .sg-grade-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }
      
      /* Overlay */
      .sg-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.7); z-index: 9999; display: none; }
      .sg-overlay.active { display: block; }
      
      /* Status */
      .sg-status { padding: 10px 12px; font-weight: 800; font-size: 12px; color: #94a3b8; }
      .sg-status.success { color: #22c55e; }
      .sg-status.error { color: #ef4444; }
      
      /* Answer Key Modal for viewing */
      .sg-answer-modal { position: fixed; inset: 0; z-index: 10001; display: none; align-items: center; justify-content: center; background: rgba(0,0,0,0.8); }
      .sg-answer-modal.active { display: flex; }
      .sg-answer-modal-content { background: #fff; border-radius: 16px; max-width: 90vw; max-height: 90vh; overflow: auto; padding: 20px; }
      .sg-answer-modal-content img { max-width: 100%; max-height: 70vh; display: block; margin: 0 auto; }
      .sg-answer-modal-text { font-size: 15px; line-height: 1.6; color: #0f172a; white-space: pre-wrap; margin-top: 12px; }
      .sg-answer-modal-close { position: absolute; top: 20px; right: 20px; width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.9); border: none; font-size: 22px; cursor: pointer; }
    `;
    document.head.appendChild(style);
  }

  // ===== STATE =====
  let state = {
    container: null,
    socket: null,
    role: 'teacher', // 'teacher' | 'student'
    kind: 'paint', // 'paint' | 'mindmap' | 'camera' | 'screencapture'
    slideNumber: 0,
    studentName: '', // for student peer grading
    submissions: [],
    teacherScores: new Map(),
    answerKey: { text: '', imageUrl: '' },
    expandedCardId: null,
    gradeMode: 'teacher', // 'teacher' | 'peer'
    maxScore: 10
  };

  // ===== RENDER =====
  function render() {
    const container = state.container;
    if (!container) return;

    const kindLabels = {
      paint: '🎨 Bài vẽ',
      mindmap: '🧠 Sơ đồ tư duy',
      camera: '📷 Ảnh chụp',
      screencapture: '📸 Chụp/Quay màn hình'
    };
    const kindLabel = kindLabels[state.kind] || '📷 Ảnh chụp';

    container.innerHTML = `
      <div class="sg-container" id="sgContainer">
        <div class="sg-header">
          <div>
            <div class="sg-title">${kindLabel} - Slide ${state.slideNumber}</div>
            <div class="sg-subtitle" id="sgSubtitle">Đang tải...</div>
          </div>
          <div class="sg-actions">
            ${state.role === 'teacher' ? `
              <button class="sg-btn ghost" id="sgRefreshBtn" title="Tải lại">🔄</button>
              <button class="sg-btn ${state.gradeMode === 'teacher' ? 'primary' : 'ghost'}" id="sgTeacherGradeBtn">👨‍🏫 GV chấm</button>
              <button class="sg-btn ${state.gradeMode === 'peer' ? 'success' : 'ghost'}" id="sgPeerGradeBtn">🧑‍🤝‍🧑 HS chấm</button>
            ` : `
              <button class="sg-btn ghost" id="sgRefreshBtn" title="Tải lại">🔄</button>
              <button class="sg-btn primary" id="sgViewAnswerBtn">📋 Xem đáp án</button>
            `}
          </div>
        </div>
        
        ${state.role === 'teacher' ? `
          <div class="sg-answer-key" id="sgAnswerKey">
            <div class="sg-answer-key-header">
              <div class="sg-answer-key-title">📋 Đáp án mẫu (HS sẽ thấy khi chấm bài)</div>
              <button class="sg-btn ghost" id="sgSaveAnswerBtn">💾 Lưu</button>
            </div>
            <div class="sg-answer-key-content">
              <div class="sg-answer-key-text">
                <textarea id="sgAnswerText" placeholder="Nhập đáp án văn bản...">${escapeHtml(state.answerKey.text)}</textarea>
              </div>
              <div class="sg-answer-key-image">
                ${state.answerKey.imageUrl ? `<img src="${escapeHtml(state.answerKey.imageUrl)}" alt="Đáp án" id="sgAnswerImage" />` : ''}
                <div class="sg-answer-key-upload">
                  <input type="file" id="sgAnswerImageInput" accept="image/*" style="display:none;" />
                  <button class="sg-btn ghost" id="sgUploadAnswerBtn">📷 Upload ảnh</button>
                  ${state.answerKey.imageUrl ? '<button class="sg-btn danger" id="sgRemoveAnswerImgBtn">🗑️</button>' : ''}
                </div>
              </div>
            </div>
          </div>
        ` : ''}
        
        <div class="sg-status" id="sgStatus"></div>
        <div class="sg-grid" id="sgGrid"></div>
        <div class="sg-overlay" id="sgOverlay"></div>
      </div>
      
      <!-- Answer Modal for students -->
      <div class="sg-answer-modal" id="sgAnswerModal">
        <button class="sg-answer-modal-close" id="sgAnswerModalClose">✕</button>
        <div class="sg-answer-modal-content" id="sgAnswerModalContent"></div>
      </div>
    `;

    bindEvents();
    renderGrid();
  }

  function renderGrid() {
    const grid = $('sgGrid');
    const status = $('sgStatus');
    const subtitle = $('sgSubtitle');
    if (!grid) return;

    const subs = state.submissions;
    if (subs.length === 0) {
      grid.innerHTML = '<div class="sg-status">Chưa có bài nộp.</div>';
      if (subtitle) subtitle.textContent = '0 bài';
      return;
    }

    if (subtitle) subtitle.textContent = `${subs.length} bài`;

    grid.innerHTML = subs.map((sub, idx) => {
      const cardId = `sg-card-${idx}`;
      const name = escapeHtml(sub.studentName || 'Không tên');
      const time = formatTime(sub.timestamp);
      const isGroup = !!sub.isGroup;
      const groupMembers = Array.isArray(sub.groupMembers) ? sub.groupMembers : [];
      const membersHtml = isGroup && groupMembers.length > 0
        ? `<div class="sg-card-members">👥 ${groupMembers.map(m => escapeHtml(m)).join(', ')}</div>`
        : '';

      const scoreItem = state.teacherScores.get(normalizeName(sub.studentName)) || null;
      const { text: scoreText } = formatScoreBadge(scoreItem);
      const isExpanded = state.expandedCardId === cardId;

      // Multi-file support: sub.files = [{name, url, type}] or fallback to filePath
      let files = Array.isArray(sub.files) ? sub.files : [];
      if (!files.length && sub.filePath) {
        files = [{ name: sub.fileName || 'Bài nộp', url: sub.filePath, type: sub.fileType || '' }];
      }

      // Render preview area
      let previewHtml = '';
      let attachHtml = '';
      if (files.length) {
        // Ưu tiên render ảnh/pdf đầu tiên
        const mainFile = files.find(f => /\.(jpg|jpeg|png|gif|bmp|webp|pdf)$/i.test(f.url || f.name)) || files[0];
        if (mainFile) {
          if (/\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(mainFile.url || mainFile.name)) {
            previewHtml = `<div class="sg-preview-img-wrap"><img src="${escapeHtml(mainFile.url)}" alt="Ảnh bài làm" class="sg-preview-img" data-zoom="0" /></div>`;
          } else if (/\.pdf$/i.test(mainFile.url || mainFile.name)) {
            previewHtml = `<div class="sg-preview-pdf-wrap"><embed src="${escapeHtml(mainFile.url)}" type="application/pdf" class="sg-preview-pdf" /></div>`;
          }
        }
        // Danh sách file đính kèm
        attachHtml = '<div class="sg-attach-list">' + files.map(f => {
          if (/\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(f.url || f.name)) {
            return '';
          } else if (/\.pdf$/i.test(f.url || f.name)) {
            return '';
          } else if (/\.txt$/i.test(f.url || f.name)) {
            // Hiển thị nội dung text ngắn gọn
            return `<div class="sg-attach-text"><b>${escapeHtml(f.name)}:</b> <span data-url="${escapeHtml(f.url)}" class="sg-text-preview-link">Xem nội dung</span></div>`;
          } else {
            return `<div class="sg-attach-file"><b>${escapeHtml(f.name)}:</b> <a href="${escapeHtml(f.url)}" target="_blank">Tải về</a></div>`;
          }
        }).join('') + '</div>';
      }

      return `
        <div class="sg-card ${isExpanded ? 'expanded' : ''}" id="${cardId}" data-idx="${idx}">
          <div class="sg-card-image">
            ${previewHtml}
          </div>
          ${attachHtml}
          <div class="sg-card-meta">
            <div class="sg-card-name">${isGroup ? '👥 ' : ''}${name}</div>
            ${membersHtml}
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <div class="sg-card-score">⭐ ${scoreText}</div>
              <div class="sg-card-time">${time}</div>
            </div>
          </div>
          <div class="sg-grade-panel" id="${cardId}-grade">
            ${renderGradePanel(sub, cardId)}
          </div>
        </div>
      `;
    }).join('');

    // Sự kiện phóng to/thu nhỏ ảnh/pdf
    setTimeout(() => {
      document.querySelectorAll('.sg-preview-img').forEach(img => {
        img.addEventListener('click', function(e) {
          e.stopPropagation();
          if (img.dataset.zoom === '1') {
            img.style.maxWidth = '';
            img.style.maxHeight = '';
            img.dataset.zoom = '0';
          } else {
            img.style.maxWidth = '90vw';
            img.style.maxHeight = '90vh';
            img.dataset.zoom = '1';
          }
        });
      });
      document.querySelectorAll('.sg-preview-pdf').forEach(pdf => {
        pdf.addEventListener('click', function(e) {
          e.stopPropagation();
          if (pdf.dataset.zoom === '1') {
            pdf.style.width = '';
            pdf.style.height = '';
            pdf.dataset.zoom = '0';
          } else {
            pdf.style.width = '90vw';
            pdf.style.height = '90vh';
            pdf.dataset.zoom = '1';
          }
        });
      });
      // Xem nội dung file text
      document.querySelectorAll('.sg-text-preview-link').forEach(link => {
        link.addEventListener('click', function(e) {
          e.stopPropagation();
          const url = link.getAttribute('data-url');
          fetch(url).then(r => r.text()).then(txt => {
            alert(txt.length > 1000 ? txt.slice(0, 1000) + '\n... (cắt bớt)' : txt);
          });
        });
      });
    }, 100);

    bindCardEvents();
  }

  function renderGradePanel(sub, cardId) {
    const stars = [];
    for (let i = 1; i <= 10; i++) {
      stars.push(`<button class="sg-grade-star" data-score="${i}" data-card="${cardId}">${i}</button>`);
    }

    return `
      <div class="sg-grade-panel-row">
        <div class="sg-grade-label">Điểm:</div>
        <div class="sg-grade-stars">${stars.join('')}</div>
        <input type="number" class="sg-grade-input" id="${cardId}-score" min="0" max="${state.maxScore}" step="0.5" placeholder="0-${state.maxScore}" />
      </div>
      <div class="sg-grade-panel-row">
        <div class="sg-grade-label">Nhận xét:</div>
        <input type="text" class="sg-grade-comment" id="${cardId}-comment" placeholder="Nhận xét (tùy chọn)..." />
      </div>
      <div class="sg-grade-actions">
        <button class="sg-btn ghost" id="${cardId}-close">Đóng</button>
        <button class="sg-btn success" id="${cardId}-save">💾 Lưu điểm</button>
      </div>
    `;
  }

  // ===== EVENTS =====
  function bindEvents() {
    // Refresh
    const refreshBtn = $('sgRefreshBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => loadSubmissions());
    }

    // Grade mode toggle (teacher)
    const teacherGradeBtn = $('sgTeacherGradeBtn');
    const peerGradeBtn = $('sgPeerGradeBtn');
    if (teacherGradeBtn) {
      teacherGradeBtn.addEventListener('click', () => {
        state.gradeMode = 'teacher';
        render();
      });
    }
    if (peerGradeBtn) {
      peerGradeBtn.addEventListener('click', () => {
        state.gradeMode = 'peer';
        openPeerGrade();
      });
    }

    // Answer key (teacher)
    const saveAnswerBtn = $('sgSaveAnswerBtn');
    if (saveAnswerBtn) {
      saveAnswerBtn.addEventListener('click', saveAnswerKey);
    }
    const uploadAnswerBtn = $('sgUploadAnswerBtn');
    const answerImageInput = $('sgAnswerImageInput');
    if (uploadAnswerBtn && answerImageInput) {
      uploadAnswerBtn.addEventListener('click', () => answerImageInput.click());
      answerImageInput.addEventListener('change', handleAnswerImageUpload);
    }
    const removeAnswerImgBtn = $('sgRemoveAnswerImgBtn');
    if (removeAnswerImgBtn) {
      removeAnswerImgBtn.addEventListener('click', () => {
        state.answerKey.imageUrl = '';
        render();
      });
    }

    // View answer (student)
    const viewAnswerBtn = $('sgViewAnswerBtn');
    if (viewAnswerBtn) {
      viewAnswerBtn.addEventListener('click', showAnswerModal);
    }
    const answerModalClose = $('sgAnswerModalClose');
    if (answerModalClose) {
      answerModalClose.addEventListener('click', hideAnswerModal);
    }
    const answerModal = $('sgAnswerModal');
    if (answerModal) {
      answerModal.addEventListener('click', (e) => {
        if (e.target === answerModal) hideAnswerModal();
      });
    }

    // Overlay click to close expanded card
    const overlay = $('sgOverlay');
    if (overlay) {
      overlay.addEventListener('click', collapseCard);
    }
  }

  function bindCardEvents() {
    const cards = document.querySelectorAll('.sg-card');
    cards.forEach((card) => {
      const idx = Number(card.dataset.idx);
      const cardId = card.id;

      // Click to expand/collapse
      card.addEventListener('click', (e) => {
        // Ignore if clicking on buttons/inputs inside grade panel
        if (e.target.closest('.sg-grade-panel') && !e.target.closest('.sg-card-image')) {
          return;
        }
        toggleCard(cardId);
      });

      // Star buttons
      const stars = card.querySelectorAll('.sg-grade-star');
      stars.forEach((star) => {
        star.addEventListener('click', (e) => {
          e.stopPropagation();
          const score = Number(star.dataset.score);
          const scoreInput = $(`${cardId}-score`);
          if (scoreInput) scoreInput.value = score;
          highlightStars(cardId, score);
        });
      });

      // Close button
      const closeBtn = $(`${cardId}-close`);
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          collapseCard();
        });
      }

      // Save button
      const saveBtn = $(`${cardId}-save`);
      if (saveBtn) {
        saveBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          saveGrade(idx, cardId);
        });
      }
    });
  }

  function highlightStars(cardId, score) {
    const card = $(cardId);
    if (!card) return;
    const stars = card.querySelectorAll('.sg-grade-star');
    stars.forEach((star) => {
      const s = Number(star.dataset.score);
      if (s <= score) {
        star.classList.add('active');
      } else {
        star.classList.remove('active');
      }
    });
  }

  function toggleCard(cardId) {
    const overlay = $('sgOverlay');
    if (state.expandedCardId === cardId) {
      // Collapse
      collapseCard();
    } else {
      // Expand this card
      collapseCard(); // Close any other
      state.expandedCardId = cardId;
      const card = $(cardId);
      if (card) {
        card.classList.add('expanded');
      }
      if (overlay) overlay.classList.add('active');
    }
  }

  function collapseCard() {
    if (state.expandedCardId) {
      const card = $(state.expandedCardId);
      if (card) card.classList.remove('expanded');
    }
    state.expandedCardId = null;
    const overlay = $('sgOverlay');
    if (overlay) overlay.classList.remove('active');
  }

  // ===== API CALLS =====
  async function loadSubmissions() {
    const status = $('sgStatus');
    if (status) {
      status.textContent = 'Đang tải...';
      status.className = 'sg-status';
    }

    try {
      const [data, teacherItems, answerData] = await Promise.all([
        fetchJson(`/api/submissions/${encodeURIComponent(state.slideNumber)}`),
        fetchPeergradeTeacherItems(),
        fetchAnswerKey()
      ]);

      const subs = (data && data.success && Array.isArray(data.submissions)) ? data.submissions : [];
      
      // Filter by kind
      state.submissions = subs.filter(s => {
        const type = String(s.type || '').toLowerCase();
        if (state.kind === 'paint') return type === 'paint';
        if (state.kind === 'mindmap') return type === 'mindmap';
        if (state.kind === 'camera') return type === 'camera' || type === 'image';
        if (state.kind === 'screencapture') return type === 'screencapture';
        return true;
      });

      // Build score map
      state.teacherScores.clear();
      (teacherItems || []).forEach((it) => {
        const key = normalizeName(it?.studentName);
        if (key) state.teacherScores.set(key, it);
      });

      // Load answer key
      if (answerData && answerData.success) {
        state.answerKey = {
          text: answerData.text || '',
          imageUrl: answerData.imageUrl || ''
        };
      }

      if (status) {
        status.textContent = state.submissions.length > 0 ? '' : 'Chưa có bài nộp.';
        status.className = 'sg-status';
      }

      renderGrid();
    } catch (e) {
      if (status) {
        status.textContent = `Lỗi: ${e.message}`;
        status.className = 'sg-status error';
      }
    }
  }

  async function fetchPeergradeTeacherItems() {
    if (!state.slideNumber) return [];
    const peerSlideNumber = 900000 + state.slideNumber;
    const resp = await fetchJson(`/api/peergrade/teacher-state?targetSlideNumber=${encodeURIComponent(state.slideNumber)}&peerSlideNumber=${encodeURIComponent(peerSlideNumber)}&criteriaCount=0`);
    if (!resp || !resp.success) return [];
    return Array.isArray(resp.items) ? resp.items : [];
  }

  async function fetchAnswerKey() {
    const resp = await fetchJson(`/api/submission-answer-key/${encodeURIComponent(state.kind)}/${encodeURIComponent(state.slideNumber)}`);
    return resp;
  }

  async function saveAnswerKey() {
    const textInput = $('sgAnswerText');
    const status = $('sgStatus');
    
    const text = textInput ? textInput.value : '';
    state.answerKey.text = text;

    try {
      const resp = await fetchJson('/api/submission-answer-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: state.kind,
          slideNumber: state.slideNumber,
          text: state.answerKey.text,
          imageUrl: state.answerKey.imageUrl
        })
      });

      if (status) {
        if (resp && resp.success) {
          status.textContent = '✅ Đã lưu đáp án';
          status.className = 'sg-status success';
        } else {
          status.textContent = '❌ Lỗi lưu đáp án';
          status.className = 'sg-status error';
        }
      }

      // Broadcast to students
      if (state.socket) {
        state.socket.emit('answerKeyUpdated', {
          kind: state.kind,
          slideNumber: state.slideNumber
        });
      }
    } catch (e) {
      if (status) {
        status.textContent = `❌ ${e.message}`;
        status.className = 'sg-status error';
      }
    }
  }

  async function handleAnswerImageUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', state.kind);
    formData.append('slideNumber', state.slideNumber);

    try {
      const resp = await fetch('/api/submission-answer-key/upload-image', {
        method: 'POST',
        body: formData
      });
      const data = await resp.json();
      if (data && data.success && data.imageUrl) {
        state.answerKey.imageUrl = data.imageUrl;
        render();
      }
    } catch (e) {
      console.warn('Upload answer image failed:', e);
    }
  }

  async function saveGrade(idx, cardId) {
    const sub = state.submissions[idx];
    if (!sub) return;

    const scoreInput = $(`${cardId}-score`);
    const commentInput = $(`${cardId}-comment`);
    const score = scoreInput ? Number(scoreInput.value) : null;
    const comment = commentInput ? commentInput.value : '';

    if (!Number.isFinite(score) || score < 0 || score > state.maxScore) {
      alert(`Điểm phải từ 0 đến ${state.maxScore}`);
      return;
    }

    const peerSlideNumber = 900000 + state.slideNumber;

    try {
      const resp = await fetchJson('/api/peergrade/override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetSlideNumber: state.slideNumber,
          peerSlideNumber: peerSlideNumber,
          targetStudentName: sub.studentName,
          overrideScore: score,
          comment: comment
        })
      });

      if (resp && resp.success) {
        // Update local state
        state.teacherScores.set(normalizeName(sub.studentName), {
          overrideScore: score,
          avgScore: score,
          count: 1
        });
        collapseCard();
        renderGrid();

        // Broadcast update
        if (state.socket) {
          state.socket.emit('peergradeChanged', {
            targetSlideNumber: state.slideNumber,
            peerSlideNumber: peerSlideNumber
          });
        }
      } else {
        alert('Lỗi lưu điểm');
      }
    } catch (e) {
      alert(`Lỗi: ${e.message}`);
    }
  }

  function openPeerGrade() {
    if (!state.slideNumber) return;
    const peerSlideNumber = 900000 + state.slideNumber;
    
    // Broadcast to students to open their grading popup
    if (state.socket) {
      state.socket.emit('peergradePopupOpen', {
        kind: state.kind,
        targetSlideNumber: state.slideNumber,
        peerSlideNumber: peerSlideNumber
      });
    }

    render();
  }

  function showAnswerModal() {
    const modal = $('sgAnswerModal');
    const content = $('sgAnswerModalContent');
    if (!modal || !content) return;

    let html = '';
    if (state.answerKey.imageUrl) {
      html += `<img src="${escapeHtml(state.answerKey.imageUrl)}" alt="Đáp án mẫu" />`;
    }
    if (state.answerKey.text) {
      html += `<div class="sg-answer-modal-text">${escapeHtml(state.answerKey.text)}</div>`;
    }
    if (!html) {
      html = '<div style="text-align:center; color:#64748b; padding:40px;">Chưa có đáp án mẫu.</div>';
    }

    content.innerHTML = html;
    modal.classList.add('active');
  }

  function hideAnswerModal() {
    const modal = $('sgAnswerModal');
    if (modal) modal.classList.remove('active');
  }

  // ===== SOCKET EVENTS =====
  function bindSocketEvents() {
    if (!state.socket) return;

    state.socket.on('studentSubmitted', (data) => {
      // Reload when new submission arrives
      if (Number(data?.slideNumber) === state.slideNumber) {
        loadSubmissions();
      }
    });

    state.socket.on('peergradeChanged', (payload) => {
      const ts = Number(payload?.targetSlideNumber);
      if (ts === state.slideNumber) {
        loadSubmissions();
      }
    });

    state.socket.on('answerKeyUpdated', (payload) => {
      if (payload?.kind === state.kind && Number(payload?.slideNumber) === state.slideNumber) {
        loadSubmissions();
      }
    });
  }

  // ===== PUBLIC API =====
  SubmissionGrader.init = function init(opts) {
    ensureStyles();

    state.container = opts.container || null;
    state.socket = opts.socket || window.socket || null;
    state.role = opts.role || 'teacher';
    state.kind = opts.kind || 'paint';
    state.slideNumber = Number(opts.slideNumber) || 0;
    state.studentName = opts.studentName || '';
    state.maxScore = opts.maxScore || 10;
    state.gradeMode = opts.gradeMode || 'teacher';
    state.submissions = [];
    state.teacherScores.clear();
    state.answerKey = { text: '', imageUrl: '' };
    state.expandedCardId = null;

    if (!state.container) {
      console.warn('[SubmissionGrader] Missing container');
      return;
    }

    render();
    loadSubmissions();
    bindSocketEvents();
  };

  SubmissionGrader.refresh = function refresh() {
    loadSubmissions();
  };

  SubmissionGrader.destroy = function destroy() {
    if (state.container) {
      state.container.innerHTML = '';
    }
    state.container = null;
  };

  window.SubmissionGrader = SubmissionGrader;
})();
