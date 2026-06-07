/**
 * Magic Wheel - Chiếc nón kỳ diệu
 * Trò chơi chọn ngẫu nhiên học sinh/nhóm
 */
(function() {
  const MagicWheel = {};
  
  let overlay = null;
  let items = [];
  let itemDetails = [];
  let spinning = false;
  let spinTimer = null;
  let spinCycleTimer = null;
  let currentMode = 'student';
  let selectedWinner = null;
  let selectedScore = null;
  let overlayResizeHandler = null;
  
  const DISPLAY_NAME_KEY = 'magicWheelDisplayNames';
  let displayNameMap = {};
  
  function normalizeNameKey(value) {
    return String(value || '').trim().toLowerCase();
  }

  function getDisplayNameKey(mode, rawName) {
    return `${mode}:${normalizeNameKey(rawName)}`;
  }

  function loadDisplayNameMap() {
    try {
      const raw = localStorage.getItem(DISPLAY_NAME_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') displayNameMap = parsed;
    } catch (_) {
      displayNameMap = {};
    }
  }

  function saveDisplayNameMap() {
    try {
      localStorage.setItem(DISPLAY_NAME_KEY, JSON.stringify(displayNameMap));
    } catch (_) {}
  }

  function getDisplayName(mode, rawName) {
    const key = getDisplayNameKey(mode, rawName);
    return String(displayNameMap[key] || rawName || '').trim();
  }

  function setDisplayName(mode, rawName, nextValue) {
    const key = getDisplayNameKey(mode, rawName);
    const safeValue = String(nextValue || '').trim();
    const fallback = String(rawName || '').trim();
    if (!safeValue || safeValue === fallback) {
      delete displayNameMap[key];
    } else {
      displayNameMap[key] = safeValue;
    }
    saveDisplayNameMap();
  }

  function getMemberNamesFromGroup(groupObj) {
    if (!groupObj) return [];
    if (Array.isArray(groupObj.groupMembers)) {
      return groupObj.groupMembers
        .map((memberInfo) => String(memberInfo || '').replace(/\s*\(.*\)/, '').trim())
        .filter(Boolean);
    }
    if (Array.isArray(groupObj.members)) {
      return groupObj.members.map((name) => String(name || '').trim()).filter(Boolean);
    }
    return [];
  }

    function getAvatarInitials(label, type) {
      const s = String(label || '').trim();
      if (!s) return '?';
      const parts = s.split(/\s+/);
      // Lấy chữ đầu họ và chữ đầu tên
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return s.slice(0, 2).toUpperCase();
    }

    function setSlotContent(nameEl, iconEl, label, type, avatarUrl) {
      if (nameEl) nameEl.textContent = label || '- - -';
      if (iconEl) {
        const safeAvatarUrl = String(avatarUrl || '').trim();
        if (safeAvatarUrl) {
          iconEl.innerHTML = `<img src="${escapeHtml(safeAvatarUrl)}" alt="${escapeHtml(label || 'Avatar')}">`;
          iconEl.style.fontSize = '';
          iconEl.style.background = 'linear-gradient(135deg, #334155, #475569)';
          iconEl.style.boxShadow = '0 0 0 3px rgba(148,163,184,0.35), 0 0 14px rgba(15,23,42,0.45)';
          return;
        }

        iconEl.innerHTML = '';
        if (type === 'group') {
          iconEl.textContent = getAvatarInitials(label, type);
          iconEl.style.fontSize = '26px';
          iconEl.style.background = 'linear-gradient(135deg, #0369a1, #38bdf8)';
          iconEl.style.boxShadow = '0 0 0 3px rgba(56,189,248,0.5), 0 0 16px rgba(56,189,248,0.4)';
        } else {
          iconEl.textContent = getAvatarInitials(label, type);
          iconEl.style.fontSize = '20px';
          iconEl.style.background = '';
          iconEl.style.boxShadow = '';
        }
      }
    }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function applyGroupRename(oldName, newName) {
    const prev = String(oldName || '').trim();
    const next = String(newName || '').trim();
    if (!prev || !next || prev === next) return;

    if (window.students && typeof window.students === 'object') {
      const target = window.students[prev];
      if (target && target.isGroup) {
        delete window.students[prev];
        target.name = next;
        window.students[next] = target;
      }
    }

    if (window.rosterState && Array.isArray(window.rosterState.groups)) {
      window.rosterState.groups.forEach((g) => {
        if (String(g?.name || '').trim() === prev) g.name = next;
      });
    }

    if (typeof window.updateStudentsList === 'function') {
      try { window.updateStudentsList(); } catch (_) {}
    }
  }

  function renderRandomList() {
    if (!overlay) return;
    const selectEl = overlay.querySelector('#wheelRandomList');
    const metaEl = overlay.querySelector('#wheelPickerMeta');
    if (!selectEl || !metaEl) return;

    if (!itemDetails.length) {
      selectEl.innerHTML = '<option value="">Chưa có dữ liệu</option>';
      selectEl.disabled = true;
      metaEl.textContent = 'Tổng: 0';
      return;
    }

    selectEl.disabled = false;
    selectEl.innerHTML = itemDetails.map((detail, idx) => {
      const selected = selectedWinner && selectedWinner.name === detail.name ? ' selected' : '';
      const label = escapeHtml(detail.label);
      return `<option value="${idx}"${selected}>${label}</option>`;
    }).join('');

    const groupCount = itemDetails.filter((x) => x.type === 'group').length;
    metaEl.textContent = currentMode === 'group'
      ? `Tổng nhóm: ${groupCount || itemDetails.length}`
      : `Tổng học sinh: ${itemDetails.length}`;
  }

  function renderScoreButtons() {
    const btnHost = overlay ? overlay.querySelector('#scoreButtons') : null;
    if (!btnHost) return;

    let html = '';
    for (let score = 1; score <= 10; score += 1) {
      const cls = selectedScore === score ? 'score-btn active' : 'score-btn';
      html += `<button class="${cls}" data-score="${score}" type="button">${score}</button>`;
    }
    btnHost.innerHTML = html;
  }

  function updateScorePanelState() {
    const titleEl = overlay ? overlay.querySelector('#scoreTargetTitle') : null;
    const saveBtn = overlay ? overlay.querySelector('#btnSaveScoreIcon') : null;
    if (!titleEl || !saveBtn) return;

    if (!selectedWinner) {
      titleEl.textContent = 'Chọn điểm để lưu';
      saveBtn.disabled = true;
      saveBtn.classList.add('is-dim');
      return;
    }

    const typeLabel = selectedWinner.type === 'group'
      ? `Nhóm (${selectedWinner.members.length} TV)`
      : 'Học sinh';
    titleEl.textContent = `${typeLabel}: ${selectedWinner.label}`;
    const canSave = selectedWinner && Number.isFinite(selectedScore);
    saveBtn.disabled = !canSave;
    saveBtn.classList.toggle('is-dim', !!selectedScore);
  }

  function updateWinnerCardState() {
    if (!overlay) return;
    const nameEl = overlay.querySelector('#slotName');
    const iconEl = overlay.querySelector('#slotIcon');
    const display = overlay.querySelector('#pickerDisplay');

    if (!selectedWinner) {
      if (nameEl) nameEl.textContent = '- - -';
      if (iconEl) {
        iconEl.innerHTML = '';
        iconEl.textContent = currentMode === 'group' ? 'NH' : '?';
        iconEl.style.background = '';
        iconEl.style.boxShadow = '';
      }
      if (display) display.classList.remove('winner');
      return;
    }

    setSlotContent(nameEl, iconEl, selectedWinner.label, selectedWinner.type, selectedWinner.avatarUrl);
    if (display) display.classList.add('winner');
  }

  function placeOverlayNearTrigger() {
    if (!overlay) return;
    const trigger = document.getElementById('magicWheelToolbarBtn');
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const panelW = overlay.offsetWidth;
    const panelH = overlay.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    let left = rect.left;
    let top = rect.top - panelH - margin;

    if (top < margin) {
      top = Math.min(margin, Math.max(margin, vh - panelH - margin));
    }
    if (left + panelW > vw - margin) left = vw - panelW - margin;
    if (left < margin) left = margin;

    overlay.style.left = `${Math.round(left)}px`;
    overlay.style.top = `${Math.round(top)}px`;
  }

  function setSelectedScore(scoreValue) {
    const score = Number(scoreValue);
    if (!Number.isFinite(score) || score < 1 || score > 10) return;
    selectedScore = score;
    renderScoreButtons();
    updateScorePanelState();
  }

  function resolveRosterIdByName(name) {
    const safeName = String(name || '').trim();
    if (!safeName || !window.rosterState || !Array.isArray(window.rosterState.roster)) return null;

    for (const row of window.rosterState.roster) {
      if (row && typeof row === 'object') {
        if (String(row.name || '').trim() === safeName) {
          const id = Number(row.id);
          return Number.isFinite(id) ? id : null;
        }
      } else if (String(row || '').trim() === safeName) {
        return null;
      }
    }
    return null;
  }

  function addScoreForStudent(detail, scoreToAdd) {
    const score = Number(scoreToAdd);
    if (!detail || !Number.isFinite(score)) return false;

    if (typeof window.adjustDeviceStudentScore === 'function' && window.students && window.students[detail.name]) {
      window.adjustDeviceStudentScore(detail.name, score);
      return true;
    }

    if (typeof window.adjustNoDeviceScore === 'function') {
      const rosterId = Number.isFinite(Number(detail.rosterId))
        ? Number(detail.rosterId)
        : resolveRosterIdByName(detail.name);
      if (Number.isFinite(rosterId)) {
        window.adjustNoDeviceScore(rosterId, score);
        return true;
      }
    }

    return false;
  }

  function addScoreForGroup(detail, scoreToAdd) {
    if (!detail) return { success: 0, total: 0 };
    const score = Number(scoreToAdd);
    if (!Number.isFinite(score)) return { success: 0, total: 0 };

    // Ưu tiên cộng điểm trực tiếp cho entity nhóm khi có ở mode device.
    if (typeof window.adjustDeviceStudentScore === 'function' && window.students && window.students[detail.name]) {
      window.adjustDeviceStudentScore(detail.name, score);
      return { success: 1, total: 1 };
    }

    const members = Array.isArray(detail.members) ? detail.members : [];
    let success = 0;
    members.forEach((memberName) => {
      const memberDetail = { name: memberName };
      if (addScoreForStudent(memberDetail, score)) success += 1;
    });
    return { success, total: members.length };
  }

  function saveSelectedScore() {
    if (!selectedWinner || !Number.isFinite(selectedScore)) return;

    if (selectedWinner.type === 'group') {
      const result = addScoreForGroup(selectedWinner, selectedScore);
      if (result.success > 0) {
        if (typeof window.showToast === 'function') {
          window.showToast(`✅ +${selectedScore} điểm cho ${selectedWinner.label}${result.total > 1 ? ` (${result.success}/${result.total} thành viên)` : ''}`);
        }
      } else if (typeof window.showToast === 'function') {
        window.showToast('⚠️ Không lưu được điểm cho nhóm này');
      }
    } else {
      const ok = addScoreForStudent(selectedWinner, selectedScore);
      if (ok) {
        if (typeof window.showToast === 'function') {
          window.showToast(`✅ +${selectedScore} điểm cho ${selectedWinner.label}`);
        }
      } else if (typeof window.showToast === 'function') {
        window.showToast('⚠️ Không lưu được điểm cho học sinh này');
      }
    }

    if (typeof window.updateStudentsList === 'function') {
      try { window.updateStudentsList(); } catch (_) {}
    }
  }

  function createOverlay() {
    if (overlay) return;
    loadDisplayNameMap();
    
    overlay = document.createElement('div');
    overlay.id = 'magicWheelOverlay';
    overlay.innerHTML = `
      <style>
        #magicWheelOverlay {
          position: fixed;
          top: 8px;
          left: 8px;
          z-index: 99999;
          width: min(20vw, 420px);
          min-width: 280px;
          height: 50vh;
          max-height: calc(100vh - 16px);
          background: rgba(15, 23, 42, 0.9);
          border: 1px solid rgba(148, 163, 184, 0.45);
          border-radius: 14px;
          box-shadow: 0 14px 40px rgba(2, 6, 23, 0.5);
          -webkit-backdrop-filter: blur(6px);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: stretch;
          justify-content: flex-start;
          flex-direction: column;
          gap: 8px;
          padding: 10px;
          overflow: hidden;
          box-sizing: border-box;
        }
        #magicWheelOverlay .picker-panel {
          width: 100%;
          border: 1px solid rgba(148, 163, 184, 0.28);
          border-radius: 10px;
          background: rgba(15, 23, 42, 0.52);
          padding: 7px 8px;
          box-sizing: border-box;
          flex-shrink: 0;
        }
        #magicWheelOverlay .picker-title {
          color: #94a3b8;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          margin-bottom: 5px;
        }
        #magicWheelOverlay .picker-select {
          width: 100%;
          height: 28px;
          border-radius: 7px;
          border: 1px solid rgba(148, 163, 184, 0.4);
          background: rgba(30, 41, 59, 0.9);
          color: #f8fafc;
          font-size: 12px;
          font-weight: 700;
          padding: 0 8px;
          outline: none;
          cursor: pointer;
        }
        #magicWheelOverlay .picker-meta {
          margin-top: 4px;
          color: #64748b;
          font-size: 10px;
          font-weight: 700;
        }
        #magicWheelOverlay .controls {
          display: flex;
          gap: 8px;
          flex-wrap: nowrap;
          justify-content: center;
        }
        #magicWheelOverlay .bottom-controls {
          width: 100%;
          margin-top: auto;
        }
        #magicWheelOverlay .bottom-controls .mode-tabs {
          display: flex;
          gap: 4px;
          flex-wrap: wrap;
          align-items: center;
        }
        #magicWheelOverlay .score-panel {
          width: 100%;
          background: rgba(15, 23, 42, 0.55);
          border: 1px solid rgba(148, 163, 184, 0.34);
          border-radius: 10px;
          padding: 8px;
          box-sizing: border-box;
        }
        #magicWheelOverlay .score-title {
          color: #f8fafc;
          font-size: 12px;
          font-weight: 800;
          margin-bottom: 6px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        #magicWheelOverlay .score-buttons {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 4px;
        }
        #magicWheelOverlay .score-btn {
          height: 26px;
          border: 1px solid rgba(148, 163, 184, 0.42);
          background: rgba(30, 41, 59, 0.8);
          color: #f8fafc;
          font-size: 12px;
          font-weight: 800;
          border-radius: 6px;
          cursor: pointer;
        }
        #magicWheelOverlay .score-btn.active {
          background: #2563eb;
          border-color: #60a5fa;
          color: #fff;
        }
        #magicWheelOverlay .mode-tabs {
          display: flex;
          gap: 6px;
          margin-bottom: 0;
          width: 100%;
        }
        #magicWheelOverlay .mode-tab {
          height: 32px;
          padding: 0 12px;
          background: rgba(255,255,255,0.1);
          border: 1px solid rgba(255,255,255,0.2);
          border-radius: 10px;
          color: #e5e7eb;
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
        }
        #magicWheelOverlay .mode-tab:hover {
          transform: translateY(-1px);
        }
        #magicWheelOverlay .mode-tab.active {
          background: #3b82f6; border-color: #3b82f6; color: #fff;
        }
        #magicWheelOverlay .mode-tab--action {
          flex: 1;
          background: linear-gradient(135deg, #3b82f6, #8b5cf6);
          border-color: rgba(255,255,255,0.25);
          color: #fff;
        }
        #magicWheelOverlay .mode-tab--action:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }
        #magicWheelOverlay .mode-tab--close {
          width: 36px;
          min-width: 36px;
          padding: 0;
          background: rgba(148, 163, 184, 0.35);
          border-color: rgba(148, 163, 184, 0.45);
          color: #f8fafc;
          font-size: 16px;
          line-height: 1;
        }
        #magicWheelOverlay .picker-display {
          width: 100%;
          box-sizing: border-box;
          background: linear-gradient(160deg, #0f172a 0%, #1e1b4b 60%, #0f172a 100%);
          border: 2px solid rgba(139, 92, 246, 0.55);
          border-radius: 12px;
          padding: 14px 12px;
          text-align: center;
          position: relative;
          overflow: hidden;
          box-shadow: 0 0 20px rgba(139, 92, 246, 0.2), 0 8px 22px rgba(0,0,0,0.5);
          min-height: 88px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: border-color 0.4s, box-shadow 0.4s, background 0.4s;
        }
        #magicWheelOverlay .picker-display::before {
          content: '';
          position: absolute;
          top: 0; left: -150%;
          width: 300%; height: 100%;
          background: linear-gradient(90deg, transparent 30%, rgba(255,255,255,0.06) 50%, transparent 70%);
          animation: mwShimmer 2.8s ease-in-out infinite;
        }
        @keyframes mwShimmer {
          0% { transform: translateX(-30%); }
          100% { transform: translateX(30%); }
        }
        #magicWheelOverlay .picker-slot {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 5px;
          position: relative;
          z-index: 1;
        }
        #magicWheelOverlay .picker-slot-icon {
          width: 52px;
          height: 52px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 22px;
          font-weight: 900;
          color: #fff;
          background: linear-gradient(135deg, #7c3aed, #3b82f6);
          box-shadow: 0 0 0 3px rgba(139,92,246,0.5), 0 0 16px rgba(139,92,246,0.5);
          letter-spacing: 0;
          flex-shrink: 0;
          transition: background 0.3s, box-shadow 0.3s;
        }
        #magicWheelOverlay .picker-slot-icon img {
          width: 100%;
          height: 100%;
          border-radius: 50%;
          object-fit: cover;
          display: block;
        }
        #magicWheelOverlay .picker-slot-name {
          font-size: 16px;
          font-weight: 900;
          color: #e2e8f0;
          text-shadow: 0 0 10px rgba(139, 92, 246, 0.7), 0 2px 6px rgba(0,0,0,0.9);
          letter-spacing: 0.01em;
          line-height: 1.2;
          max-width: 100%;
          word-break: break-word;
          transition: color 0.3s, text-shadow 0.3s;
        }
        #magicWheelOverlay .picker-display.spinning {
          border-color: rgba(139, 92, 246, 0.9);
          box-shadow: 0 0 30px rgba(139, 92, 246, 0.4), 0 8px 22px rgba(0,0,0,0.5);
        }
        #magicWheelOverlay .picker-display.spinning .picker-slot-name {
          animation: mwFlicker 0.1s steps(1) infinite;
          color: #c4b5fd;
        }
        @keyframes mwFlicker {
          0% { opacity: 1; }
          50% { opacity: 0.6; }
          100% { opacity: 1; }
        }
        #magicWheelOverlay .picker-display.winner {
          border-color: #fbbf24;
          background: linear-gradient(160deg, #1c1917 0%, #292524 60%, #1c1917 100%);
          box-shadow: 0 0 28px rgba(251, 191, 36, 0.55), 0 0 60px rgba(251, 191, 36, 0.2), 0 8px 22px rgba(0,0,0,0.5);
        }
        #magicWheelOverlay .picker-display.winner .picker-slot {
          animation: mwWinnerPop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }
        @keyframes mwWinnerPop {
          0% { transform: scale(0.75); opacity: 0.4; }
          100% { transform: scale(1); opacity: 1; }
        }
        #magicWheelOverlay .picker-display.winner .picker-slot-name {
          color: #fde68a;
          text-shadow: 0 0 14px rgba(251, 191, 36, 1), 0 0 30px rgba(251, 191, 36, 0.5), 0 2px 6px rgba(0,0,0,0.9);
        }
        #magicWheelOverlay .picker-display.winner .picker-slot-icon {
          background: linear-gradient(135deg, #d97706, #fbbf24);
          box-shadow: 0 0 0 3px rgba(251,191,36,0.6), 0 0 20px rgba(251,191,36,0.6);
        }
        #magicWheelOverlay .empty-msg {
          color: #94a3b8; font-size: 18px; text-align: center; padding: 40px;
        }
        #magicWheelOverlay .btn-save-icon {
          width: 28px;
          height: 28px;
          border: 1px solid rgba(148,163,184,0.42);
          border-radius: 8px;
          background: rgba(59,130,246,0.28);
          color: #bfdbfe;
          font-size: 14px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s;
          flex-shrink: 0;
        }
        #magicWheelOverlay .btn-save-icon:hover {
          background: rgba(59,130,246,0.4);
          color: #dbeafe;
        }
        #magicWheelOverlay .btn-save-icon:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        #magicWheelOverlay .btn-save-icon.is-dim {
          opacity: 0.55;
        }
        @media (max-width: 960px) {
          #magicWheelOverlay {
            width: min(92vw, 360px);
            min-width: 0;
            left: 8px;
            top: 8px;
            height: 50vh;
            max-height: calc(100vh - 16px);
          }
        }
        @media (max-width: 680px) {
          #magicWheelOverlay .score-buttons {
            grid-template-columns: repeat(5, minmax(0, 1fr));
          }
        }
      </style>
      <div class="picker-display" id="pickerDisplay">
        <div class="picker-slot" id="pickerSlot">
          <div class="picker-slot-icon" id="slotIcon">👤</div>
          <div class="picker-slot-name" id="slotName">- - -</div>
        </div>
      </div>
      <div class="picker-panel">
        <div class="picker-title">Danh sách chọn ngẫu nhiên</div>
        <select id="wheelRandomList" class="picker-select"></select>
        <div id="wheelPickerMeta" class="picker-meta">Tổng: 0</div>
      </div>
      <div class="score-panel" id="scorePanel">
        <div class="score-title">
          <button type="button" class="btn-save-icon" id="btnSaveScoreIcon" title="Lưu điểm">💾</button>
          <span id="scoreTargetTitle">Hãy quay để chọn học sinh/nhóm</span>
        </div>
        <div class="score-buttons" id="scoreButtons"></div>
      </div>
      <div class="bottom-controls">
        <div class="mode-tabs">
          <button class="mode-tab active" data-mode="student">Học sinh</button>
          <button class="mode-tab" data-mode="group">Nhóm</button>
          <button class="mode-tab mode-tab--action" id="btnSpinWheel">Chọn ngẫu nhiên</button>
          <button class="mode-tab mode-tab--close" id="btnCloseWheel" title="Đóng">×</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    
    // Events
    overlay.querySelector('#btnSpinWheel').addEventListener('click', spin);
    overlay.querySelector('#btnCloseWheel').addEventListener('click', close);
    overlay.querySelector('#btnSaveScoreIcon').addEventListener('click', saveSelectedScore);
    overlay.querySelector('#wheelRandomList').addEventListener('change', (e) => {
      const idx = Number(e.target.value);
      if (!Number.isFinite(idx) || !itemDetails[idx]) return;
      selectedWinner = itemDetails[idx];
      updateWinnerCardState();
      updateScorePanelState();
    });
    overlay.querySelector('#scoreButtons').addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.score-btn') : null;
      if (!btn) return;
      setSelectedScore(Number(btn.dataset.score));
    });
    overlay.querySelectorAll('.mode-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        if (spinning) return;
        overlay.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        loadItems(tab.dataset.mode);
      });
    });
    
    updateWinnerCardState();
    placeOverlayNearTrigger();

    overlayResizeHandler = () => placeOverlayNearTrigger();
    window.addEventListener('resize', overlayResizeHandler);
  }
  
  function loadItems(mode) {
    currentMode = mode;
    items = [];
    itemDetails = [];
    selectedWinner = null;
    selectedScore = null;
    
    // Lấy từ students object (hỗn hợp cá nhân + nhóm)
    if (window.students && typeof window.students === 'object') {
      const list = Object.values(window.students);
      const findAvatarByName = (rawName) => {
        const safeName = String(rawName || '').trim();
        if (!safeName) return '';
        const hit = list.find((x) => x && !x.isGroup && String(x.name || '').trim() === safeName);
        return String(hit?.avatarUrl || '').trim();
      };
      if (mode === 'group') {
        // Chỉ lấy nhóm
        itemDetails = list
          .filter(s => s && s.isGroup && s.name)
          .map((s) => {
            const rawName = String(s.name || '').trim();
            const members = getMemberNamesFromGroup(s);
            return {
              name: rawName,
              label: getDisplayName('group', rawName),
              type: 'group',
              members,
              rosterId: null,
              avatarUrl: String(s.avatarUrl || findAvatarByName(members[0]) || '').trim()
            };
          });
      } else {
        // Chỉ lấy cá nhân
        itemDetails = list
          .filter(s => s && !s.isGroup && s.name)
          .map((s) => {
            const rawName = String(s.name || '').trim();
            const rosterId = Number.isFinite(Number(s.rosterId)) ? Number(s.rosterId) : null;
            return {
              name: rawName,
              label: getDisplayName('student', rawName),
              type: 'student',
              members: [],
              rosterId,
              avatarUrl: String(s.avatarUrl || '').trim()
            };
          });
      }
    }
    
    // Fallback: rosterState (no-device mode)
    if (itemDetails.length === 0 && window.rosterState) {
      if (mode === 'group' && Array.isArray(window.rosterState.groups)) {
        itemDetails = window.rosterState.groups
          .map((g) => {
            const rawName = String(g?.name || '').trim();
            return {
              name: rawName,
              label: getDisplayName('group', rawName),
              type: 'group',
              members: getMemberNamesFromGroup(g),
              rosterId: null,
              avatarUrl: String(g?.avatarUrl || '').trim()
            };
          })
          .filter((x) => !!x.name);
      } else if (Array.isArray(window.rosterState.roster)) {
        itemDetails = window.rosterState.roster
          .map((r) => {
            if (r && typeof r === 'object') {
              const rawName = String(r.name || r.ten || '').trim();
              const rosterId = Number.isFinite(Number(r.id)) ? Number(r.id) : null;
              return {
                name: rawName,
                label: getDisplayName('student', rawName),
                type: 'student',
                members: [],
                rosterId,
                avatarUrl: String(r.avatarUrl || '').trim()
              };
            }
            const rawName = String(r || '').trim();
            return {
              name: rawName,
              label: getDisplayName('student', rawName),
              type: 'student',
              members: [],
              rosterId: null,
              avatarUrl: ''
            };
          })
          .filter((x) => !!x.name);
      }
    }
    
    items = itemDetails.map((x) => x.label).filter(Boolean);
    renderRandomList();
    renderScoreButtons();
    updateWinnerCardState();
    updateScorePanelState();
  }
  
  function spin() {
    if (spinning || items.length === 0) return;
    spinning = true;
    selectedWinner = null;
    selectedScore = null;

    const spinBtn = overlay.querySelector('#btnSpinWheel');
    if (spinBtn) spinBtn.disabled = true;

    const display = overlay.querySelector('#pickerDisplay');
    const nameEl = overlay.querySelector('#slotName');
    const iconEl = overlay.querySelector('#slotIcon');

    if (display) {
      display.classList.remove('winner');
      display.classList.add('spinning');
    }

    // Quét qua danh sách ngẫu nhiên với tốc độ nhanh
    if (spinCycleTimer) clearInterval(spinCycleTimer);
    spinCycleTimer = setInterval(() => {
      if (!overlay) { clearInterval(spinCycleTimer); return; }
      const d = itemDetails[Math.floor(Math.random() * itemDetails.length)];
      setSlotContent(nameEl, iconEl, d ? d.label : '- - -', d ? d.type : 'student', d ? d.avatarUrl : '');
    }, 85);

    if (spinTimer) clearTimeout(spinTimer);
    spinTimer = setTimeout(() => {
      clearInterval(spinCycleTimer);
      spinCycleTimer = null;
      spinTimer = null;
      spinning = false;
      if (spinBtn) spinBtn.disabled = false;
      if (display) display.classList.remove('spinning');
      showResult();
    }, 1800);
  }
  
  function showResult() {
    if (items.length === 0) return;
    const winnerIndex = Math.floor(Math.random() * items.length);
    const winner = itemDetails[winnerIndex] || null;
    selectedWinner = winner;
    if (winner && !winner.label) winner.label = items[winnerIndex];

    const display = overlay ? overlay.querySelector('#pickerDisplay') : null;
    const nameEl = overlay ? overlay.querySelector('#slotName') : null;
    const iconEl = overlay ? overlay.querySelector('#slotIcon') : null;

    if (nameEl) nameEl.textContent = winner ? winner.label : '- - -';
    setSlotContent(nameEl, iconEl, winner ? winner.label : '- - -', winner ? winner.type : 'student', winner ? winner.avatarUrl : '');
    if (display) display.classList.add('winner');

    renderRandomList();
    updateScorePanelState();
  }
  
  function close() {
    if (spinCycleTimer) {
      clearInterval(spinCycleTimer);
      spinCycleTimer = null;
    }
    if (spinTimer) {
      clearTimeout(spinTimer);
      spinTimer = null;
    }
    spinning = false;
    if (overlayResizeHandler) {
      window.removeEventListener('resize', overlayResizeHandler);
      overlayResizeHandler = null;
    }
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
  }
  
  MagicWheel.open = function() {
    createOverlay();
    loadItems('student');
    placeOverlayNearTrigger();
  };
  
  MagicWheel.close = close;
  
  window.MagicWheel = MagicWheel;
})();
