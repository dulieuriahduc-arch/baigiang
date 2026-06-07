// ===== GLOBAL VARIABLES =====
let lessonsData = {};
let currentGrade = null;
let currentSubject = null;
let allLessons = [];
let teachModeState = { path: '', title: '' };
let teachRosterCache = null;
let teachGroupDraft = { names: [], map: {}, groupCount: 0 };
let activeTeachPopup = null; // Quick popup element

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', () => {
  loadLessons();
  initTeachModeModal();
  initServerBootWatcher();
  setupAdminManageButton();
});

async function setupAdminManageButton() {
  const btn = document.getElementById('adminManageBtn');
  if (!btn) return;

  btn.style.display = 'none';

  try {
    const res = await fetch('/api/teacher/me', { cache: 'no-store' });
    const data = await res.json();
    if (res.ok && data && data.success && data.teacher && data.teacher.isAdmin) {
      btn.style.display = 'flex';
      return;
    }
  } catch (_) {}

  try {
    const sessionRaw = sessionStorage.getItem('teacherLoggedIn');
    if (sessionRaw) {
      const sessionData = JSON.parse(sessionRaw);
      if (sessionData && sessionData.isAdmin) {
        btn.style.display = 'flex';
        return;
      }
    }
  } catch (_) {}

  try {
    const localRaw = localStorage.getItem('teacherLoginData');
    if (localRaw) {
      const localData = JSON.parse(localRaw);
      if (localData && localData.isAdmin) {
        btn.style.display = 'flex';
      }
    }
  } catch (_) {}
}

function initServerBootWatcher() {
  const key = 'serverBootTs';
  const poll = async () => {
    try {
      const res = await fetch('/api/server-boot', { cache: 'no-store' });
      const data = await res.json();
      if (!data || !data.success) return;
      const bootTs = String(data.bootTs || '');
      const prev = sessionStorage.getItem(key) || '';
      if (prev && bootTs && prev !== bootTs) {
        sessionStorage.setItem(key, bootTs);
        location.reload();
        return;
      }
      if (!prev && bootTs) sessionStorage.setItem(key, bootTs);
    } catch (_) {}
  };
  poll();
  setInterval(poll, 10000);
}

// ===== API FUNCTIONS =====
async function loadLessons() {
  try {
    const response = await fetch('/api/lessons');
    if (!response.ok) throw new Error('Failed to load lessons');
    
    const data = await response.json();
    lessonsData = data.success ? data.structure : data;
    renderMenu();

    // Landing dashboard (scores & ability)
    try {
      if (window.ScoreDashboard && typeof window.ScoreDashboard.mount === 'function') {
        const mountEl = document.getElementById('scoresDashboardMount');
        if (mountEl) {
          window.ScoreDashboard.mount(mountEl);
        }
      }
    } catch (e) {
      console.warn('ScoreDashboard mount failed:', e);
    }
  } catch (error) {
    console.error('Error loading lessons:', error);
    document.getElementById('sidebarMenu').innerHTML = `
      <div style="padding: 20px; color: #ef4444; text-align: center;">
        <p>❌ Không thể tải dữ liệu bài giảng</p>
        <p style="font-size: 12px; margin-top: 5px;">Vui lòng kiểm tra server</p>
      </div>
    `;
  }
}

async function apiPostJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.success !== true) {
    throw new Error(data?.message || 'Thao tác không thành công');
  }
  return data;
}

// ===== TEACH MODE MODAL =====
function initTeachModeModal() {
  const modal = document.getElementById('teachModeModal');
  if (!modal) return;

  const cancelBtn = document.getElementById('teachModeCancel');
  const startBtn = document.getElementById('teachModeStart');
  const rosterSection = document.getElementById('teachRosterSection');
  const rosterClass = document.getElementById('teachRosterClass');
  const rosterLoadBtn = document.getElementById('teachRosterLoad');
  const rosterList = document.getElementById('teachRosterList');
  const rosterSelectAll = document.getElementById('teachRosterSelectAll');
  const rosterClear = document.getElementById('teachRosterClear');
  const groupToggle = document.getElementById('teachGroupToggle');
  const groupCount = document.getElementById('teachGroupCount');
  const groupEditor = document.getElementById('teachGroupEditor');
  const groupEditorBody = document.getElementById('teachGroupEditorBody');

  const updateModeUi = () => {
    const mode = getSelectedTeachMode();
    if (!rosterSection) return;
    if (mode === 'no-device') {
      rosterSection.classList.remove('is-hidden');
      ensureTeachRosterData();
    } else {
      rosterSection.classList.add('is-hidden');
    }
    renderTeachGroupEditor();
  };

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeTeachModeModal();
  });

  document.querySelectorAll('input[name="teachMode"]').forEach(r => {
    r.addEventListener('change', updateModeUi);
  });

  if (cancelBtn) cancelBtn.addEventListener('click', closeTeachModeModal);
  if (startBtn) startBtn.addEventListener('click', handleTeachModeStart);

  if (rosterLoadBtn) {
    rosterLoadBtn.addEventListener('click', () => {
      const cls = rosterClass ? String(rosterClass.value || '').trim() : '';
      renderTeachRosterList(cls);
    });
  }

  if (rosterClass) {
    rosterClass.addEventListener('change', () => {
      const cls = String(rosterClass.value || '').trim();
      renderTeachRosterList(cls);
    });
  }

  if (rosterSelectAll) {
    rosterSelectAll.addEventListener('click', () => {
      if (!rosterList) return;
      rosterList.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = true; });
      renderTeachGroupEditor();
    });
  }
  if (rosterClear) {
    rosterClear.addEventListener('click', () => {
      if (!rosterList) return;
      rosterList.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = false; });
      renderTeachGroupEditor();
    });
  }

  if (groupToggle && groupCount) {
    groupCount.disabled = !groupToggle.checked;
    groupToggle.addEventListener('change', () => {
      groupCount.disabled = !groupToggle.checked;
      renderTeachGroupEditor();
    });
  }

  if (groupCount) {
    groupCount.addEventListener('change', () => {
      renderTeachGroupEditor();
    });
  }

  if (rosterList) {
    rosterList.addEventListener('change', (e) => {
      if (e && e.target && e.target.matches('input[type="checkbox"]')) {
        renderTeachGroupEditor();
      }
    });
  }

  if (groupEditor) {
    groupEditor.addEventListener('input', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.hasAttribute('data-group-name-index')) {
        const idx = Number(t.getAttribute('data-group-name-index'));
        if (Number.isFinite(idx) && idx >= 0) {
          teachGroupDraft.names[idx] = String(t.value || '').trim() || `Nhóm ${idx + 1}`;
        }
      }
    });
    groupEditor.addEventListener('change', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.hasAttribute('data-student-name')) {
        const name = String(t.getAttribute('data-student-name') || '').trim();
        const idx = Number(t.value);
        if (name && Number.isFinite(idx)) {
          teachGroupDraft.map[name] = idx;
          renderTeachGroupEditor();
        }
      }
    });
  }

  updateModeUi();
  renderTeachGroupEditor();
}

function openTeachModeModal(path, title) {
  console.log('[openTeachModeModal] Called with:', path, title);
  teachModeState = { path: String(path || ''), title: String(title || '') };
  
  // Try to get modal with multiple methods
  let modal = document.getElementById('teachModeModal');
  if (!modal) {
    modal = document.querySelector('.teach-mode-modal');
  }
  if (!modal) {
    modal = document.querySelector('#teachModeModal');
  }
  
  console.log('[openTeachModeModal] Modal element found:', !!modal, modal);
  
  if (!modal) {
    console.warn('[openTeachModeModal] Modal not found in DOM, proceeding directly');
    alert('Cảnh báo: Không tìm thấy popup chọn chế độ giảng. Sẽ chuyển trực tiếp.');
    return proceedLoadLesson(path, title);
  }
  
  // Force display with !important via cssText
  modal.style.cssText = 'display: flex !important;';
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
  console.log('[openTeachModeModal] Modal classList after add:', modal.classList.toString());
  console.log('[openTeachModeModal] Modal computed display:', getComputedStyle(modal).display);
  
  // reset mode to no-device
  const r = modal.querySelector('input[name="teachMode"][value="no-device"]');
  if (r) r.checked = true;
  const rosterSection = document.getElementById('teachRosterSection');
  if (rosterSection) rosterSection.classList.remove('is-hidden');
  ensureTeachRosterData().then(() => {
    // After data loaded, auto-select class based on lesson grade
    autoSelectClassByLessonGrade();
  });
  renderTeachGroupEditor();
}

// Auto-select class dropdown based on lesson grade
function autoSelectClassByLessonGrade() {
  if (!teachRosterCache || !teachRosterCache.classes) return;
  
  const rosterClass = document.getElementById('teachRosterClass');
  if (!rosterClass) return;
  
  const lessonPath = teachModeState?.path || '';
  const gradeMatch = lessonPath.match(/Khối\s*(\d+)/i);
  if (!gradeMatch) {
    console.log('[autoSelectClassByLessonGrade] No grade found in path:', lessonPath);
    return;
  }
  
  const targetGrade = gradeMatch[1];
  console.log('[autoSelectClassByLessonGrade] Target grade:', targetGrade, 'from path:', lessonPath);
  
  // Find a class that matches the target grade
  const bestClass = teachRosterCache.classes.find(c => {
    const classGrade = String(c).split('/')[0].trim();
    return classGrade === targetGrade;
  });
  
  if (bestClass) {
    rosterClass.value = bestClass;
    console.log('[autoSelectClassByLessonGrade] Selected class:', bestClass);
    renderTeachRosterList(bestClass);
    
    // Auto-select all students after render
    setTimeout(() => {
      const rosterList = document.getElementById('teachRosterList');
      if (rosterList) {
        const checkboxes = rosterList.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(cb => cb.checked = true);
        console.log('[autoSelectClassByLessonGrade] Auto-checked', checkboxes.length, 'students');
      }
    }, 100);
  } else {
    console.log('[autoSelectClassByLessonGrade] No matching class for grade:', targetGrade);
  }
}

function closeTeachModeModal() {
  const modal = document.getElementById('teachModeModal');
  if (!modal) return;
  modal.style.cssText = '';
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}

function getSelectedTeachMode() {
  const el = document.querySelector('input[name="teachMode"]:checked');
  return el ? el.value : 'no-device';
}

async function ensureTeachRosterData() {
  console.log('[ensureTeachRosterData] Called, cache:', !!teachRosterCache);
  if (teachRosterCache) return;
  try {
    const res = await fetch('/api/students-from-excel');
    const data = await res.json();
    console.log('[ensureTeachRosterData] API response:', data);
    if (!data || !data.success) throw new Error(data?.message || 'Không tải được danh sách');
    teachRosterCache = {
      students: Array.isArray(data.students) ? data.students : [],
      classes: Array.isArray(data.classes) ? data.classes : []
    };
    console.log('[ensureTeachRosterData] Classes:', teachRosterCache.classes);
    console.log('[ensureTeachRosterData] Students count:', teachRosterCache.students.length);
    const rosterClass = document.getElementById('teachRosterClass');
    if (rosterClass) {
      rosterClass.innerHTML = `<option value="">-- Chọn lớp --</option>` +
        teachRosterCache.classes.map(c => `<option value="${escapeHtml(String(c))}">${escapeHtml(String(c))}</option>`).join('');
      console.log('[ensureTeachRosterData] Populated class dropdown');
      
      // Extract grade level from lesson path (e.g., "data/Khối 9/..." -> "9")
      let targetGrade = '';
      const lessonPath = teachModeState?.path || '';
      const gradeMatch = lessonPath.match(/Khối\s*(\d+)/i);
      if (gradeMatch) {
        targetGrade = gradeMatch[1];
        console.log('[ensureTeachRosterData] Extracted target grade from lesson path:', targetGrade);
      }
      
      // Find a class that matches the target grade (e.g., "9/1", "9/2" for grade 9)
      let bestClass = '';
      if (targetGrade && teachRosterCache.classes.length > 0) {
        bestClass = teachRosterCache.classes.find(c => {
          const classGrade = String(c).split('/')[0].trim();
          return classGrade === targetGrade;
        }) || '';
        console.log('[ensureTeachRosterData] Found matching class for grade', targetGrade, ':', bestClass);
      }
      
      // Fallback to first class if no match found
      if (!bestClass && teachRosterCache.classes.length > 0) {
        bestClass = String(teachRosterCache.classes[0]);
        console.log('[ensureTeachRosterData] No grade match, using first class:', bestClass);
      }
      
      if (bestClass) {
        rosterClass.value = bestClass;
        console.log('[ensureTeachRosterData] Auto-selected class:', bestClass);
        renderTeachRosterList(bestClass);
        
        // Auto-select all students after render
        setTimeout(() => {
          const rosterList = document.getElementById('teachRosterList');
          if (rosterList) {
            const checkboxes = rosterList.querySelectorAll('input[type="checkbox"]');
            checkboxes.forEach(cb => cb.checked = true);
            console.log('[ensureTeachRosterData] Auto-checked', checkboxes.length, 'students');
          }
        }, 100);
      }
    } else {
      console.warn('[ensureTeachRosterData] rosterClass element not found');
    }
  } catch (e) {
    console.error('[ensureTeachRosterData] Error:', e);
    const rosterList = document.getElementById('teachRosterList');
    if (rosterList) {
      rosterList.innerHTML = `<div style="color:#ef4444; font-weight:700; font-size:12px;">❌ Không tải được danh sách học sinh.</div>`;
    }
  }
}

function renderTeachRosterList(className) {
  console.log('[renderTeachRosterList] Called with className:', className);
  const rosterList = document.getElementById('teachRosterList');
  console.log('[renderTeachRosterList] rosterList element:', !!rosterList);
  if (!rosterList) return;
  if (!teachRosterCache || !teachRosterCache.students) {
    console.log('[renderTeachRosterList] No cache, showing message');
    rosterList.innerHTML = `<div style="color:#94a3b8; font-weight:700; font-size:12px;">Chưa có dữ liệu.</div>`;
    return;
  }
  const cls = String(className || '').trim();
  const list = teachRosterCache.students.filter(s => String(s.lop || '') === cls);
  console.log('[renderTeachRosterList] Filtered students count:', list.length, 'for class:', cls);
  if (!cls) {
    rosterList.innerHTML = `<div style="color:#94a3b8; font-weight:700; font-size:12px;">Vui lòng chọn lớp.</div>`;
    return;
  }
  if (!list.length) {
    rosterList.innerHTML = `<div style="color:#94a3b8; font-weight:700; font-size:12px;">Không có học sinh trong lớp này.</div>`;
    return;
  }
  rosterList.innerHTML = list.map((s, idx) => {
    const name = String(s.ten || '').trim();
    return `<label class="teach-roster-item"><input type="checkbox" data-name="${escapeHtml(name)}"> <span>${escapeHtml(name)}</span></label>`;
  }).join('');
  
  // Thêm event listener để cập nhật stats khi checkbox thay đổi
  rosterList.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', updateTeachRosterStats);
  });
  updateTeachRosterStats();
  renderTeachGroupEditor();
}

// Cập nhật số học sinh đã chọn
function updateTeachRosterStats() {
  const rosterList = document.getElementById('teachRosterList');
  const statsEl = document.getElementById('teachRosterStats');
  if (!rosterList || !statsEl) return;
  
  const total = rosterList.querySelectorAll('input[type="checkbox"]').length;
  const selected = rosterList.querySelectorAll('input[type="checkbox"]:checked').length;
  statsEl.textContent = `Đã chọn: ${selected}/${total}`;
  statsEl.style.color = selected > 0 ? '#059669' : '#94a3b8';
}

async function handleTeachModeStart() {
  const mode = getSelectedTeachMode();
  const { path, title } = teachModeState;
  
  if (mode === 'no-device') {
    const rosterClass = document.getElementById('teachRosterClass');
    const rosterList = document.getElementById('teachRosterList');
    const groupToggle = document.getElementById('teachGroupToggle');
    const groupCount = document.getElementById('teachGroupCount');

    const className = rosterClass ? String(rosterClass.value || '') : '';
    const selected = rosterList ? Array.from(rosterList.querySelectorAll('input[type="checkbox"]:checked')).map(cb => cb.getAttribute('data-name')).filter(Boolean) : [];
    const groupEnabled = !!(groupToggle && groupToggle.checked);
    const groupNum = Math.max(2, Math.min(12, Number(groupCount?.value) || 2));
    const groups = groupEnabled ? buildGroupsFromEditor(selected, groupNum) : [];

    if (selected.length === 0 && !confirm('Bạn chưa chọn học sinh nào. Tiếp tục?')) {
      return;
    }

    // Tạo session và lưu vào file JSON - LUÔN tạo dù có phân nhóm hay không
    let sessionCreated = false;
    try {
      console.log('[handleTeachModeStart] Creating session for:', path);
      console.log('[handleTeachModeStart] Students:', selected.length, 'Groups:', groups.length, 'GroupEnabled:', groupEnabled);
      
      const requestBody = { 
        lessonPath: path, 
        lessonTitle: title, 
        className, 
        students: selected, 
        groups: groups, // Có thể là [] nếu không phân nhóm
        teachMode: 'no-device' 
      };
      console.log('[handleTeachModeStart] Request body:', JSON.stringify(requestBody));
      
      const resp = await fetch('/api/lesson/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      console.log('[handleTeachModeStart] Response status:', resp.status);
      const result = await resp.json();
      console.log('[handleTeachModeStart] API result:', result);
      
      if (result.success) {
        localStorage.setItem('currentSessionId', result.sessionId);
        console.log('[handleTeachModeStart] ✅ Session created:', result.sessionId);
        console.log('[handleTeachModeStart] Session file:', result.sessionFile);
        sessionCreated = true;
      } else {
        console.error('[handleTeachModeStart] ❌ Session creation failed:', result.message);
        alert('Không thể tạo session: ' + (result.message || 'Lỗi không xác định'));
      }
    } catch (e) {
      console.error('[handleTeachModeStart] ❌ Failed to create session:', e);
      alert('Lỗi khi tạo session: ' + e.message);
    }

    localStorage.setItem('teachMode', 'no-device');
    localStorage.setItem('teachRosterClass', className);
    
    // Log trạng thái cuối cùng
    console.log('[handleTeachModeStart] Final state - sessionCreated:', sessionCreated, 'mode: no-device');
  } else {
    // Chế độ có thiết bị - tạo session rỗng, sẽ thêm HS khi kết nối
    try {
      const resp = await fetch('/api/lesson/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          lessonPath: path, 
          lessonTitle: title, 
          className: '', 
          students: [], 
          groups: [], 
          teachMode: 'device' 
        })
      });
      const result = await resp.json();
      if (result.success) {
        localStorage.setItem('currentSessionId', result.sessionId);
      }
    } catch (e) {
      console.warn('Failed to create session:', e);
    }

    localStorage.setItem('teachMode', 'device');
  }

  closeTeachModeModal();
  proceedLoadLesson(path, title);
}

function buildGroups(students, groupCount) {
  const groups = Array.from({ length: groupCount }, (_, i) => ({ name: `Nhóm ${i + 1}`, members: [] }));
  students.forEach((name, idx) => {
    groups[idx % groupCount].members.push(name);
  });
  return groups.filter(g => g.members.length);
}

function getSelectedTeachStudents() {
  const rosterList = document.getElementById('teachRosterList');
  if (!rosterList) return [];
  return Array.from(rosterList.querySelectorAll('input[type="checkbox"]:checked'))
    .map(cb => String(cb.getAttribute('data-name') || '').trim())
    .filter(Boolean);
}

function normalizeTeachGroupDraft(selected, groupCount, forceReassign = false) {
  const safeCount = Math.max(2, Math.min(12, Number(groupCount) || 2));
  if (!Array.isArray(teachGroupDraft.names)) teachGroupDraft.names = [];
  if (!teachGroupDraft.map || typeof teachGroupDraft.map !== 'object') teachGroupDraft.map = {};

  if (!Number.isFinite(Number(teachGroupDraft.groupCount))) teachGroupDraft.groupCount = 0;
  const countChanged = Number(teachGroupDraft.groupCount) !== Number(safeCount);
  teachGroupDraft.groupCount = safeCount;

  // Ensure group names
  teachGroupDraft.names = Array.from({ length: safeCount }, (_, i) => {
    return String(teachGroupDraft.names[i] || `Nhóm ${i + 1}`).trim();
  });

  // Keep assignments, remove students not selected
  const nextMap = {};
  let cursor = 0;
  selected.forEach((name, i) => {
    const idxRaw = teachGroupDraft.map[name];
    const keep = Number.isFinite(Number(idxRaw)) && Number(idxRaw) >= 0 && Number(idxRaw) < safeCount;
    const idx = (!forceReassign && !countChanged && keep)
      ? Number(idxRaw)
      : (cursor++ % safeCount);
    nextMap[name] = idx;
  });
  teachGroupDraft.map = nextMap;
}

function renderTeachGroupEditor() {
  const groupToggle = document.getElementById('teachGroupToggle');
  const groupCount = document.getElementById('teachGroupCount');
  const editor = document.getElementById('teachGroupEditor');
  const body = document.getElementById('teachGroupEditorBody');
  const titleEl = document.getElementById('teachGroupEditorTitle');
  if (!editor || !body) return;

  const enabled = !!(groupToggle && groupToggle.checked);
  const selected = getSelectedTeachStudents();
  
  // Luôn hiển thị editor khi có học sinh được chọn (dù có phân nhóm hay không)
  const shouldShow = enabled || selected.length > 0;
  editor.classList.toggle('is-hidden', !shouldShow);
  
  // Cập nhật tiêu đề dựa vào chế độ
  if (titleEl) {
    titleEl.textContent = enabled ? '📌 Phân nhóm học sinh' : '👥 Học sinh tham gia';
  }
  
  if (!shouldShow) {
    body.innerHTML = '';
    return;
  }
  
  // Nếu không phân nhóm nhưng có học sinh được chọn - hiển thị danh sách học sinh tham gia
  if (!enabled) {
    if (!selected.length) {
      body.innerHTML = '<div style="color:#94a3b8; font-weight:700; font-size:12px;">Chọn học sinh để tham gia lớp.</div>';
      return;
    }
    // Hiển thị danh sách học sinh được chọn (không phân nhóm)
    const studentList = selected.map((name, idx) => 
      `<div class="teach-student-item" style="display:flex; align-items:center; gap:8px; padding:6px 10px; background:#f1f5f9; border-radius:6px; margin-bottom:4px;">
        <span style="background:#059669; color:#fff; border-radius:50%; width:22px; height:22px; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700;">${idx + 1}</span>
        <span style="font-weight:600; font-size:13px; color:#0f172a;">${escapeHtml(name)}</span>
      </div>`
    ).join('');
    
    body.innerHTML = `
      <div style="margin-bottom:8px; font-weight:700; color:#059669; font-size:13px;">👥 Học sinh tham gia (${selected.length} HS):</div>
      <div style="max-height:200px; overflow-y:auto;">${studentList}</div>
      <div style="margin-top:8px; padding:8px; background:#ecfdf5; border-radius:6px; font-size:12px; color:#047857;">
        ✓ Session sẽ được tạo với ${selected.length} học sinh tham gia (không phân nhóm)
      </div>
    `;
    return;
  }

  // Phân nhóm được bật - hiển thị giao diện chia nhóm
  if (!selected.length) {
    body.innerHTML = 'Chọn học sinh để chia nhóm.';
    return;
  }

  const count = Math.max(2, Math.min(12, Number(groupCount?.value) || 2));
  normalizeTeachGroupDraft(selected, count);

  const groupCards = teachGroupDraft.names.map((name, idx) => {
    return `
      <div class="teach-group-card">
        <label>Nhóm ${idx + 1}</label>
        <input type="text" value="${escapeHtml(name)}" data-group-name-index="${idx}" />
      </div>
    `;
  }).join('');

  const studentRows = selected.map((name) => {
    const idx = teachGroupDraft.map[name] ?? 0;
    const options = teachGroupDraft.names.map((gName, gi) => {
      const selectedAttr = Number(idx) === gi ? 'selected' : '';
      return `<option value="${gi}" ${selectedAttr}>${escapeHtml(gName)}</option>`;
    }).join('');
    return `
      <div class="row">
        <div style="font-weight:800; font-size:12px; color:#0f172a;">${escapeHtml(name)}</div>
        <select data-student-name="${escapeHtml(name)}">${options}</select>
      </div>
    `;
  }).join('');

  const groupSummary = teachGroupDraft.names.map((gName, gi) => {
    const members = selected.filter(n => Number(teachGroupDraft.map[n]) === gi);
    const memberText = members.length ? members.map(m => escapeHtml(m)).join(', ') : 'Chưa có học sinh';
    return `<div style="font-size:11px; color:#64748b;">${escapeHtml(gName)}: ${memberText}</div>`;
  }).join('');

  body.innerHTML = `
    <div class="teach-group-grid">${groupCards}</div>
    <div class="teach-group-students">${studentRows}</div>
    <div style="margin-top:10px; display:grid; gap:4px;">${groupSummary}</div>
  `;
}

function buildGroupsFromEditor(selected, groupCount) {
  const count = Math.max(2, Math.min(12, Number(groupCount) || 2));
  normalizeTeachGroupDraft(selected, count, true);

  const groups = teachGroupDraft.names.map((name, idx) => ({
    name: String(name || `Nhóm ${idx + 1}`).trim(),
    members: []
  }));

  selected.forEach((name) => {
    const idx = Number(teachGroupDraft.map[name]);
    const gi = Number.isFinite(idx) && idx >= 0 && idx < groups.length ? idx : 0;
    groups[gi].members.push(name);
  });

  return groups.filter(g => g.members.length);
}

async function promptAddSubject(grade) {
  const name = prompt(`Thêm môn học mới cho ${grade}:\nNhập tên môn (VD: Toán, Khoa học...)`);
  if (!name) return;
  await apiPostJson('/api/subjects/add', { grade, subject: name });
  await loadLessons();
}

async function promptRenameSubject(grade, oldSubject) {
  const name = prompt(`Đổi tên môn học:\n${grade} / ${oldSubject}\nNhập tên mới:`, oldSubject);
  if (!name) return;
  if (String(name).trim() === String(oldSubject).trim()) return;
  await apiPostJson('/api/subjects/rename', { grade, oldSubject, newSubject: name });
  await loadLessons();
}

async function confirmDeleteSubject(grade, subject) {
  const ok = confirm(`Xóa môn học (sẽ chuyển vào thư mục trash):\n${grade} / ${subject}\n\nBạn có chắc không?`);
  if (!ok) return;
  await apiPostJson('/api/subjects/delete', { grade, subject });
  await loadLessons();
}

// ===== UI RENDERING =====
function renderMenu() {
  const menuContainer = document.getElementById('sidebarMenu');
  menuContainer.innerHTML = '';

  const grades = Object.keys(lessonsData).sort((a, b) => {
    const numA = parseInt(a.match(/\d+/)?.[0] || 0);
    const numB = parseInt(b.match(/\d+/)?.[0] || 0);
    return numA - numB;
  });

  grades.forEach(grade => {
    const subjects = lessonsData[grade];
    const gradeDiv = document.createElement('div');
    gradeDiv.className = 'grade-item';

    // Grade header
    const gradeHeader = document.createElement('div');
    gradeHeader.className = 'grade-header';
    gradeHeader.innerHTML = `
      <div class="grade-title">
        <span class="grade-icon">📖</span>
        <span>${grade}</span>
      </div>
      <div class="grade-actions">
        <button class="grade-action-btn" type="button" title="Thêm môn" aria-label="Thêm môn">➕</button>
        <span class="grade-arrow">▶</span>
      </div>
    `;
    gradeHeader.onclick = () => toggleMenu(grade);

    // Add subject button
    {
      const addBtn = gradeHeader.querySelector('.grade-action-btn');
      if (addBtn) {
        addBtn.onclick = async (e) => {
          e.stopPropagation();
          try {
            await promptAddSubject(grade);
          } catch (err) {
            alert(`❌ ${err?.message || err}`);
          }
        };
      }
    }

    // Subject list
    const subjectList = document.createElement('div');
    subjectList.className = 'subject-list';
    subjectList.id = `subjects-${grade}`;

    Object.keys(subjects).sort((a, b) => String(a).localeCompare(String(b), 'vi')).forEach(subject => {
      const lessons = subjects[subject];
      const subjectItem = document.createElement('div');
      subjectItem.className = 'subject-item';
      subjectItem.innerHTML = `
        <div class="subject-name">
          <span>📚</span>
          <span class="subject-label">${subject}</span>
        </div>
        <div class="subject-right">
          <span class="subject-badge">${lessons.length}</span>
          <button class="subject-action-btn" type="button" title="Đổi tên môn" aria-label="Đổi tên">✏️</button>
          <button class="subject-action-btn danger" type="button" title="Xóa môn" aria-label="Xóa">🗑️</button>
        </div>
      `;
      subjectItem.onclick = (e) => {
        e.stopPropagation();
        showLessons(grade, subject, subjectItem);
      };

      // Action buttons (rename/delete)
      {
        const btns = subjectItem.querySelectorAll('.subject-action-btn');
        const renameBtn = btns && btns[0];
        const deleteBtn = btns && btns[1];
        if (renameBtn) {
          renameBtn.onclick = async (e) => {
            e.stopPropagation();
            try {
              await promptRenameSubject(grade, subject);
            } catch (err) {
              alert(`❌ ${err?.message || err}`);
            }
          };
        }
        if (deleteBtn) {
          deleteBtn.onclick = async (e) => {
            e.stopPropagation();
            try {
              await confirmDeleteSubject(grade, subject);
            } catch (err) {
              alert(`❌ ${err?.message || err}`);
            }
          };
        }
      }
      subjectList.appendChild(subjectItem);
    });

    gradeDiv.appendChild(gradeHeader);
    gradeDiv.appendChild(subjectList);
    menuContainer.appendChild(gradeDiv);
  });
}

function toggleMenu(grade) {
  const subjectList = document.getElementById(`subjects-${grade}`);
  const gradeHeader = subjectList.previousElementSibling;
  const arrow = gradeHeader.querySelector('.grade-arrow');

  // Close all other menus
  document.querySelectorAll('.subject-list').forEach(list => {
    if (list.id !== `subjects-${grade}`) {
      list.classList.remove('open');
      const otherArrow = list.previousElementSibling.querySelector('.grade-arrow');
      otherArrow.classList.remove('open');
      list.previousElementSibling.classList.remove('active');
    }
  });

  // Toggle current menu
  const isOpen = subjectList.classList.toggle('open');
  arrow.classList.toggle('open', isOpen);
  gradeHeader.classList.toggle('active', isOpen);
}

function showLessons(grade, subject, subjectElement) {
  currentGrade = grade;
  currentSubject = subject;

  // Update selected state in menu
  document.querySelectorAll('.subject-item').forEach(item => {
    item.classList.remove('selected');
  });
  subjectElement.classList.add('selected');

  // Update current path
  document.getElementById('currentPath').textContent = `${grade} - ${subject}`;

  // Get lessons
  allLessons = lessonsData[grade][subject] || [];

  // Render lessons table
  renderLessonsTable(allLessons);
}

function renderLessonsTable(lessons) {
  const contentBody = document.getElementById('contentBody');

  if (!lessons || lessons.length === 0) {
    contentBody.innerHTML = `
      <div class="empty-state">
        <p style="font-size: 48px;">📭</p>
        <p>Không có bài giảng nào trong môn học này</p>
      </div>
    `;
    return;
  }

  contentBody.innerHTML = `
    <div class="lessons-container">
      <div class="lessons-header">
        📚 Tổng số: ${lessons.length} bài giảng
      </div>
      <table class="lessons-table">
        <thead>
          <tr>
            <th>STT</th>
            <th>Tên Bài Giảng</th>
            <th>Thao Tác</th>
          </tr>
        </thead>
        <tbody id="lessonsTableBody">
          ${lessons.map((lesson, index) => `
            <tr data-lesson-index="${index}">
              <td>${index + 1}</td>
              <td class="lesson-title">${lesson.title || lesson.filename}</td>
              <td>
                <div class="action-buttons">
                  <button class="btn btn-view" onclick='viewLesson("${lesson.path}", ${index})'>
                    👁️ Xem
                  </button>
                  <button class="btn btn-edit" onclick='editLesson("${lesson.path}")'>
                    ✏️ Sửa
                  </button>
                  <button class="btn btn-teach js-teach-btn" data-path="${escapeHtml(lesson.path)}" data-title="${escapeHtml(lesson.title || lesson.filename)}" type="button" onclick="onTeachBtnClick(event, this)">
                    🎓 Giảng
                  </button>
                  <button class="btn btn-delete" onclick='deleteLesson("${lesson.path}", "${lesson.title || lesson.filename}", event)'>
                    🗑️ Xóa
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// Handler onclick cho nút Giảng - tách ra để tránh lỗi escape
function onTeachBtnClick(e, btn) {
  try {
    e.preventDefault();
    e.stopPropagation();
    const path = btn.getAttribute('data-path') || '';
    const title = btn.getAttribute('data-title') || '';
    console.log('[onTeachBtnClick] path:', path, 'title:', title);
    showTeachQuickPopup(btn, path, title);
  } catch (err) {
    console.error('[onTeachBtnClick] Error:', err);
    alert('Lỗi: ' + err.message);
  }
}

// ===== TEACH QUICK POPUP =====
function showTeachQuickPopup(anchorBtn, path, title) {
  console.log('[showTeachQuickPopup] Called with:', path, title);
  
  // Đóng popup cũ nếu có
  hideTeachQuickPopup();
  
  teachModeState = { path: String(path || ''), title: String(title || '') };
  
  // Tạo popup với inline style để đảm bảo hiển thị
  const popup = document.createElement('div');
  popup.className = 'teach-quick-popup';
  popup.setAttribute('data-popup-id', Date.now());
  
  // Thêm inline style quan trọng
  popup.style.cssText = 'position: fixed; z-index: 999999; background: #fff; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,0.3); padding: 8px; min-width: 200px;';
  
  popup.innerHTML = `
    <div class="teach-quick-option" data-mode="device" style="display: flex; flex-direction: column; padding: 12px 14px; border-radius: 10px; cursor: pointer; background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1px solid #a7f3d0; margin-bottom: 6px;">
      <span style="font-size: 20px; margin-bottom: 2px;">📱</span>
      <span style="font-weight: 700; font-size: 13px; color: #1e293b;">HS có thiết bị</span>
      <span style="font-size: 11px; color: #64748b; margin-top: 2px;">Học sinh tự đăng nhập</span>
    </div>
    <div class="teach-quick-option" data-mode="no-device" style="display: flex; flex-direction: column; padding: 12px 14px; border-radius: 10px; cursor: pointer; background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border: 1px solid #fcd34d;">
      <span style="font-size: 20px; margin-bottom: 2px;">📋</span>
      <span style="font-weight: 700; font-size: 13px; color: #1e293b;">HS không có thiết bị</span>
      <span style="font-size: 11px; color: #64748b; margin-top: 2px;">Chọn danh sách lớp</span>
    </div>
  `;
  
  document.body.appendChild(popup);
  activeTeachPopup = popup;
  console.log('[showTeachQuickPopup] Popup created and appended to body');
  
  // Định vị popup ngay dưới nút
  const rect = anchorBtn.getBoundingClientRect();
  const popupWidth = 220;
  let left = rect.left + (rect.width / 2) - (popupWidth / 2);
  let top = rect.bottom + 8;
  
  // Đảm bảo không tràn màn hình
  if (left < 10) left = 10;
  if (left + popupWidth > window.innerWidth - 10) left = window.innerWidth - popupWidth - 10;
  if (top + 150 > window.innerHeight) top = rect.top - 150;
  
  popup.style.left = left + 'px';
  popup.style.top = top + 'px';
  console.log('[showTeachQuickPopup] Popup positioned at:', left, top);
  
  // Xử lý click vào option
  popup.querySelectorAll('.teach-quick-option').forEach(opt => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      const mode = opt.getAttribute('data-mode');
      console.log('[teach-quick-option click] mode:', mode);
      hideTeachQuickPopup();
      handleTeachQuickOption(mode, path, title);
    });
  });
  
  // Đóng popup khi click ra ngoài - delay lâu hơn để tránh close ngay
  setTimeout(() => {
    document.addEventListener('click', closePopupOnOutsideClick);
  }, 100);
}

function closePopupOnOutsideClick(e) {
  // Không đóng nếu click vào button giảng hoặc popup
  if (!activeTeachPopup) return;
  if (activeTeachPopup.contains(e.target)) return;
  if (e.target.closest('.js-teach-btn')) return;
  
  console.log('[closePopupOnOutsideClick] Closing popup');
  hideTeachQuickPopup();
}

function hideTeachQuickPopup() {
  if (activeTeachPopup) {
    activeTeachPopup.remove();
    activeTeachPopup = null;
  }
  document.removeEventListener('click', closePopupOnOutsideClick);
}

function handleTeachQuickOption(mode, path, title) {
  console.log('[handleTeachQuickOption] mode:', mode, 'path:', path);
  
  if (mode === 'device') {
    // HS có thiết bị: Chạy trực tiếp, không cần chọn danh sách
    localStorage.setItem('teachMode', 'device');
    localStorage.removeItem('teachRosterClass');
    localStorage.removeItem('teachRosterStudents');
    localStorage.removeItem('teachRosterGroups');
    proceedLoadLesson(path, title);
  } else {
    // HS không có thiết bị: Mở modal chọn lớp/học sinh
    openTeachModeModalNoDevice(path, title);
  }
}

// Mở modal chỉ cho chế độ no-device
function openTeachModeModalNoDevice(path, title) {
  console.log('[openTeachModeModalNoDevice] Called with:', path, title);
  teachModeState = { path: String(path || ''), title: String(title || '') };
  
  let modal = document.getElementById('teachModeModal');
  if (!modal) {
    console.warn('[openTeachModeModalNoDevice] Modal not found');
    alert('Không tìm thấy popup cài đặt. Sẽ chạy ở chế độ có thiết bị.');
    localStorage.setItem('teachMode', 'device');
    return proceedLoadLesson(path, title);
  }
  
  // Ẩn phần chọn mode (vì đã chọn no-device từ popup nhỏ)
  const modeOptions = modal.querySelector('.teach-mode-options');
  if (modeOptions) modeOptions.style.display = 'none';
  
  // Đảm bảo radio no-device được chọn
  const r = modal.querySelector('input[name="teachMode"][value="no-device"]');
  if (r) r.checked = true;
  
  // Hiện roster section
  const rosterSection = document.getElementById('teachRosterSection');
  if (rosterSection) rosterSection.classList.remove('is-hidden');
  
  // Hiện modal
  modal.style.cssText = 'display: flex !important;';
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
  
  // Load dữ liệu
  ensureTeachRosterData().then(() => {
    autoSelectClassByLessonGrade();
  });
  renderTeachGroupEditor();
}

// ===== SEARCH & FILTER =====
function filterLessons() {
  const searchTerm = document.getElementById('searchInput').value.toLowerCase();
  
  if (!currentGrade || !currentSubject) {
    return;
  }

  const filteredLessons = allLessons.filter(lesson => {
    const title = (lesson.title || lesson.filename).toLowerCase();
    return title.includes(searchTerm);
  });

  renderLessonsTable(filteredLessons);
}

// ===== LESSON ACTIONS =====
// loadLesson giờ chỉ dùng cho backward compatibility
async function loadLesson(path, title) {
  // Mặc định mở quick popup thay vì modal cũ
  const btn = document.querySelector(`.js-teach-btn[data-path="${path}"]`);
  if (btn) {
    showTeachQuickPopup(btn, path, title);
  } else {
    // Fallback: mở modal no-device
    openTeachModeModalNoDevice(path, title);
  }
}

async function proceedLoadLesson(path, title) {
  try {
    localStorage.setItem('currentLesson', path);
    localStorage.setItem('currentLessonTitle', title);
    localStorage.setItem('currentGrade', currentGrade);
    localStorage.setItem('currentSubject', currentSubject);
    
    // Thông báo server để broadcast cho học sinh trước khi chuyển trang
    try {
      const res = await fetch('/api/broadcast-lesson-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonPath: path, lessonTitle: title })
      });
      const data = await res.json();
      
      // Lưu mã bài giảng để hiển thị trong trang live
      if (data.success && data.lessonCode) {
        localStorage.setItem('currentLessonCode', data.lessonCode);
      }
    } catch (e) {
      console.warn('Không thể thông báo server về thay đổi bài giảng:', e);
    }
    
    // Chuyển trang ngay lập tức (mã sẽ hiển thị trong Bảng điều khiển và slide đầu tiên)
    window.location.href = '/teacher/live';
  } catch (error) {
    console.error('Error loading lesson:', error);
    alert('Không thể tải bài giảng. Vui lòng thử lại!');
  }
}

function editLesson(path) {
  window.location.href = `/visual-editor.html?path=${encodeURIComponent(path)}`;
}

function deleteLesson(path, title, event) {
  // Đóng tất cả popup confirm đang mở
  document.querySelectorAll('.delete-confirm-popup').forEach(popup => popup.remove());
  
  // Tạo popup xác nhận
  const popup = document.createElement('div');
  popup.className = 'delete-confirm-popup';
  popup.innerHTML = `
    <div class="delete-confirm-header">
      <span>⚠️</span>
      <span>Xác nhận xóa</span>
    </div>
    <div class="delete-confirm-text">
      <strong>${title}</strong><br>
      <small style="color: #64748b;">${path}</small>
    </div>
    <div class="delete-confirm-actions">
      <button class="delete-confirm-btn delete-confirm-btn-cancel">Hủy</button>
      <button class="delete-confirm-btn delete-confirm-btn-delete">Xóa</button>
    </div>
  `;
  
  // Tìm button và tính toán vị trí
  const button = event.target.closest('button');
  const rect = button.getBoundingClientRect();
  
  // Append vào body để tránh bị clip
  document.body.appendChild(popup);
  
  // Đặt vị trí popup ngay trên button
  popup.style.position = 'fixed';
  popup.style.top = (rect.top - popup.offsetHeight - 10) + 'px';
  popup.style.left = (rect.right - popup.offsetWidth) + 'px';
  
  // Xử lý nút Hủy
  popup.querySelector('.delete-confirm-btn-cancel').onclick = () => {
    popup.remove();
  };
  
  // Xử lý nút Xóa
  popup.querySelector('.delete-confirm-btn-delete').onclick = async () => {
    popup.remove();
    
    // Tìm và ẩn row ngay lập tức
    const row = button.closest('tr');
    if (row) {
      row.classList.add('lesson-row-deleting');
    }
    
    try {
      const response = await fetch('/api/lesson/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: path })
      });
      
      const data = await response.json();
      
      if (data.success) {
        // Xóa row khỏi DOM
        if (row) {
          row.style.display = 'none';
        }
        
        // Đóng preview nếu đang mở
        const previewModal = document.getElementById('previewModal');
        if (previewModal && previewModal.style.display === 'block') {
          previewModal.style.display = 'none';
        }
        
        // Cập nhật trash count
        updateTrashCount();
        
        // Tải lại danh sách bài giảng ở background
        setTimeout(async () => {
          try {
            await loadLessons();
            if (currentGrade && currentSubject) {
              showLessons(currentGrade, currentSubject);
            }
          } catch (reloadError) {
            console.error('Lỗi tải lại danh sách:', reloadError);
          }
        }, 300);
      } else {
        // Khôi phục row nếu xóa thất bại
        if (row) {
          row.classList.remove('lesson-row-deleting');
        }
        alert('❌ Lỗi: ' + data.message);
      }
    } catch (error) {
      // Khôi phục row nếu có lỗi
      if (row) {
        row.classList.remove('lesson-row-deleting');
      }
      console.error('Lỗi xóa bài giảng:', error);
      alert('❌ Không thể xóa bài giảng. Vui lòng thử lại!');
    }
  };
  
  // Đóng popup khi click bên ngoài
  setTimeout(() => {
    const closeOnClickOutside = (e) => {
      if (!popup.contains(e.target) && !button.contains(e.target)) {
        popup.remove();
        document.removeEventListener('click', closeOnClickOutside);
      }
    };
    document.addEventListener('click', closeOnClickOutside);
  }, 0);
}

function goToClassroom() {
  window.location.href = '/teacher/live';
}

// ===== PREVIEW FUNCTIONALITY =====
async function viewLesson(path, index) {
  const row = document.querySelector(`tr[data-lesson-index="${index}"]`);
  const existingPreview = row.nextElementSibling;
  
  // Nếu đã có preview, đóng lại
  if (existingPreview && existingPreview.classList.contains('preview-row')) {
    existingPreview.remove();
    return;
  }
  
  // Xóa các preview khác
  document.querySelectorAll('.preview-row').forEach(el => el.remove());
  
  try {
    // Load file bài giảng
    const response = await fetch(path);
    const code = await response.text();
    
    // Parse questionsData từ code
    const match = code.match(/window\.questionsData\s*=\s*(\[[\s\S]*?\]);/);
    if (!match) {
      alert('Không thể đọc dữ liệu bài giảng!');
      return;
    }
    
    // Evaluate để lấy data
    const questionsData = eval(match[1]);
    const title = questionsData[0] || 'Bài giảng';
    const slides = questionsData.slice(1);
    
    // Tạo preview row
    const previewRow = document.createElement('tr');
    previewRow.classList.add('preview-row');
    previewRow.innerHTML = `
      <td colspan="3">
        <div class="slide-preview-container">
          <div class="preview-header">
            <h3>📖 ${title}</h3>
            <button class="btn-close-preview" onclick="this.closest('.preview-row').remove()">✕ Đóng</button>
          </div>
          <div class="slide-viewer">
            <div class="slide-navigation">
              <button onclick="prevPreviewSlide()" id="prevSlideBtn">⬅️ Trước</button>
              <span id="slideCounter">1 / ${slides.length}</span>
              <button onclick="nextPreviewSlide()" id="nextSlideBtn">Tiếp ➡️</button>
            </div>
            <div class="slide-content" id="slideContent"></div>
          </div>
        </div>
      </td>
    `;
    
    // Insert preview sau row hiện tại
    row.after(previewRow);
    
    // Lưu slides data
    window.currentPreviewSlides = slides;
    window.currentPreviewIndex = 0;
    
    // Render slide đầu tiên
    renderPreviewSlide(0);
    
  } catch (error) {
    console.error('Lỗi load bài giảng:', error);
    alert('Không thể tải bài giảng: ' + error.message);
  }
}

function renderPreviewSlide(index) {
  const slides = window.currentPreviewSlides;
  if (!slides || index < 0 || index >= slides.length) return;
  
  window.currentPreviewIndex = index;
  const slide = slides[index];
  const slideContent = document.getElementById('slideContent');
  const counter = document.getElementById('slideCounter');
  
  counter.textContent = `${index + 1} / ${slides.length}`;
  
  // Reset container style for normal slides
  slideContent.style.cssText = 'flex: 1; background: white; border-radius: 8px; padding: 30px; display: flex; align-items: center; justify-content: center; min-height: 300px;';
  
  // Xử lý nhiều định dạng slide khác nhau
  if (typeof slide === 'string') {
    // Slide dạng text thuần
    slideContent.innerHTML = `<div class="slide-text">${slide}</div>`;
  } 
  // === SlideInfor (PowerPoint-like) ===
  else if ((slide.type === 'info' || slide.type === 'masterinfor') && slide.design) {
    // Adjust container for slideinfor
    slideContent.style.cssText = 'flex: 1; background: #0b1220; border-radius: 8px; overflow: hidden; min-height: 400px; padding: 0;';
    const hostId = `lessonPreviewSliHost${index}`;
    slideContent.innerHTML = `<div id="${hostId}" style="width:100%; height:100%; min-height:400px;"></div>`;
    
    // Render using SlideInforPresent or SlideInfor
    setTimeout(() => {
      const host = document.getElementById(hostId);
      if (!host) return;
      try {
        if (window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function') {
          window.SlideInforPresent.renderIntoHost(host, slide.design, { mode: 'preview', slideNumber: index });
        } else if (window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
          window.SlideInfor.renderInto(host, slide.design, { mode: 'preview', slideNumber: index });
        }
      } catch (e) { console.warn('SlideInfor render error:', e); }
    }, 50);
  }
  // === HtmlPage (Long scrollable page) ===
  // === MasterMedia (video/audio presentation) ===
  else if (slide.type === 'mastermedia') {
    const mediaUrl = slide.url || slide.mediaUrl || '';
    const title = slide.text || slide.title || 'Video/Audio';
    let mediaHtml = '';
    
    // YouTube check
    const videoId = window.MediaUtils?.extractYouTubeId
      ? window.MediaUtils.extractYouTubeId(mediaUrl)
      : (mediaUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/)?.[1] || '');
    
    if (videoId) {
      mediaHtml = `<iframe width="100%" height="360" src="https://www.youtube.com/embed/${videoId}" frameborder="0" allowfullscreen style="border-radius: 8px;"></iframe>`;
    } else if (/\.(mp4|webm|ogg)$/i.test(mediaUrl)) {
      mediaHtml = `<video width="100%" height="360" controls style="border-radius: 8px;"><source src="${mediaUrl}"></video>`;
    } else if (/\.(mp3|wav|ogg)$/i.test(mediaUrl)) {
      mediaHtml = `<audio controls style="width:100%;"><source src="${mediaUrl}"></audio>`;
    } else {
      mediaHtml = `<div style="color:#64748b; text-align:center; padding:40px;">🎬 Không có media</div>`;
    }
    
    slideContent.innerHTML = `
      <div style="width:100%; max-width:800px;">
        <h3 style="color:#1e293b; margin-bottom:16px; text-align:center;">${title}</h3>
        ${mediaHtml}
      </div>
    `;
  }
  // === Mindmap ===
  else if (slide.type === 'mindmap') {
    const title = slide.text || 'Sơ đồ tư duy';
    slideContent.innerHTML = `
      <div style="text-align:center; color:#1e293b;">
        <div style="font-size:64px; margin-bottom:16px;">🧠</div>
        <h3 style="margin-bottom:8px;">${title}</h3>
        <p style="color:#64748b;">Mindmap sẽ hiển thị khi trình chiếu</p>
      </div>
    `;
  }
  // === Essay/Self-writing ===
  else if (slide.type === 'essay') {
    const title = slide.text || 'Câu hỏi tự luận';
    const content = slide.content || '';
    slideContent.innerHTML = `
      <div style="width:100%; max-width:700px;">
        <div style="display:flex; align-items:center; gap:12px; margin-bottom:16px;">
          <span style="font-size:32px;">✍️</span>
          <h3 style="color:#1e293b; margin:0;">${title}</h3>
        </div>
        <div style="background:#f1f5f9; padding:16px; border-radius:8px; color:#334155; line-height:1.6;">${content || 'Học sinh sẽ viết câu trả lời tự do'}</div>
        ${renderPreviewMedia(slide)}
      </div>
    `;
  }
  // === Upload ===
  else if (slide.type === 'upload') {
    const title = slide.text || 'Tải file lên';
    const content = slide.content || '';
    slideContent.innerHTML = `
      <div style="width:100%; max-width:700px;">
        <div style="display:flex; align-items:center; gap:12px; margin-bottom:16px;">
          <span style="font-size:32px;">📤</span>
          <h3 style="color:#1e293b; margin:0;">${title}</h3>
        </div>
        <div style="background:#f1f5f9; padding:16px; border-radius:8px; color:#334155; line-height:1.6;">${content || 'Học sinh sẽ tải file bài làm'}</div>
        ${renderPreviewMedia(slide)}
      </div>
    `;
  }
  // === PeerGrade / Rubric ===
  else if (slide.type === 'peergrade' || slide.type === 'rubric') {
    const title = slide.text || (slide.type === 'rubric' ? 'Đánh giá theo rubric' : 'Đánh giá đồng đẳng');
    const icon = slide.type === 'rubric' ? '📋' : '👥';
    slideContent.innerHTML = `
      <div style="text-align:center; color:#1e293b;">
        <div style="font-size:64px; margin-bottom:16px;">${icon}</div>
        <h3 style="margin-bottom:8px;">${title}</h3>
        <p style="color:#64748b;">Học sinh sẽ đánh giá bài của nhau</p>
      </div>
    `;
  }
  // === Quantam / Star voting ===
  else if (slide.type === 'quantam' || slide.type === 'binhchonsao') {
    const title = slide.text || 'Bình chọn';
    const icon = slide.type === 'binhchonsao' ? '⭐' : '🎯';
    slideContent.innerHTML = `
      <div style="text-align:center; color:#1e293b;">
        <div style="font-size:64px; margin-bottom:16px;">${icon}</div>
        <h3 style="margin-bottom:8px;">${title}</h3>
        <p style="color:#64748b;">Slide tương tác bình chọn</p>
      </div>
    `;
  }
  // === Question slides (choice, multiple, boolean, fill, etc.) ===
  else if (slide.text || slide.question) {
    const questionText = slide.text || slide.question;
    const choices = slide.options || slide.choices;
    const type = slide.type || 'choice';
    
    let html = `<div class="slide-question">
      <h2>${questionText}</h2>`;
    
    // Hiển thị choices nếu có
    if (choices) {
      html += '<div class="slide-choices">';
      
      // Xử lý cả string có xuống dòng và array
      const choiceList = Array.isArray(choices) 
        ? choices 
        : choices.split('\n').filter(c => c.trim());
      
      choiceList.forEach((choice, i) => {
        html += `<div class="choice-item">
          <span class="choice-label">${String.fromCharCode(65 + i)}</span>
          ${choice.trim()}
        </div>`;
      });
      html += '</div>';
    }
    
    // Hiển thị URL (hình ảnh, video, link) nếu có
    html += renderPreviewMedia(slide);
    
    // Hiển thị type của câu hỏi
    const typeLabel = {
      'choice': '(Chọn 1 đáp án)',
      'boolean': '(Đúng/Sai)',
      'multiple': '(Chọn nhiều đáp án)',
      'fill': '(Điền câu trả lời)',
      'order': '(Sắp xếp thứ tự)',
      'match': '(Nối cặp)',
      'drag': '(Kéo thả)'
    }[type] || '';
    
    if (typeLabel) {
      html += `<div style="margin-top: 20px; color: #667eea; font-weight: 600; text-align: center;">${typeLabel}</div>`;
    }
    
    // Hiển thị hình ảnh cũ (slide.image) nếu có - để tương thích ngược
    if (slide.image) {
      html += `<img src="${slide.image}" alt="Hình ảnh" style="max-width: 100%; margin-top: 20px; border-radius: 8px;">`;
    }
    
    html += '</div>';
    slideContent.innerHTML = html;
  } else {
    // Fallback: Try to show any useful info
    const slideType = slide.type || 'unknown';
    const slideText = slide.text || slide.title || slide.content || '';
    slideContent.innerHTML = `
      <div style="text-align:center; color:#1e293b;">
        <div style="font-size:48px; margin-bottom:16px;">📄</div>
        <h3 style="margin-bottom:8px;">${slideText || `Slide loại: ${slideType}`}</h3>
        <p style="color:#64748b; font-size:13px;">Loại: ${slideType}</p>
      </div>
    `;
  }
  
  // Update buttons
  document.getElementById('prevSlideBtn').disabled = index === 0;
  document.getElementById('nextSlideBtn').disabled = index === slides.length - 1;
}

// Helper function to render media in preview
function renderPreviewMedia(slide) {
  let html = '';
  const url = slide.url || '';
  
  if (!url) return html;
  
  // Kiểm tra YouTube
  const videoId = window.MediaUtils?.extractYouTubeId
    ? window.MediaUtils.extractYouTubeId(url)
    : (url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/)?.[1] || '');
    
  if (videoId) {
    html += `<div style="margin: 20px 0; text-align: center;">
      <iframe width="100%" height="300" 
        src="https://www.youtube.com/embed/${videoId}" 
        frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
        allowfullscreen style="border-radius: 8px; max-width: 600px;"></iframe>
    </div>`;
  }
  // Kiểm tra hình ảnh
  else if (/\.(jpg|jpeg|png|gif|bmp|webp|svg)$/i.test(url)) {
    html += `<div style="margin: 20px 0; text-align: center;">
      <img src="${url}" alt="Hình ảnh" style="max-width: 100%; max-height: 400px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
    </div>`;
  }
  // Kiểm tra video
  else if (/\.(mp4|webm|ogg)$/i.test(url)) {
    html += `<div style="margin: 20px 0; text-align: center;">
      <video width="100%" controls style="border-radius: 8px; max-width: 600px; max-height: 400px;">
        <source src="${url}" type="video/${url.split('.').pop()}">
        Trình duyệt không hỗ trợ video.
      </video>
    </div>`;
  }
  // Kiểm tra audio
  else if (/\.(mp3|wav|ogg)$/i.test(url)) {
    html += `<div style="margin: 20px 0; text-align: center;">
      <audio controls style="width:100%; max-width:500px;"><source src="${url}"></audio>
    </div>`;
  }
  // Link thông thường
  else if (url.trim()) {
    html += `<div style="margin: 20px 0; padding: 12px; background: #f0f9ff; border-left: 4px solid #667eea; border-radius: 4px;">
      🔗 <a href="${url}" target="_blank" style="color: #667eea; text-decoration: none; font-weight: 600;">${url}</a>
    </div>`;
  }
  
  return html;
}

function prevPreviewSlide() {
  if (window.currentPreviewIndex > 0) {
    renderPreviewSlide(window.currentPreviewIndex - 1);
  }
}

function nextPreviewSlide() {
  if (window.currentPreviewIndex < window.currentPreviewSlides.length - 1) {
    renderPreviewSlide(window.currentPreviewIndex + 1);
  }
}

// ===== TẠO BÀI GIẢNG MỚI =====
function rememberNewLessonContext() {
  try {
    if (!currentGrade || !currentSubject) return;
    localStorage.setItem('visualEditorSaveContext', JSON.stringify({
      root: 'data',
      grade: currentGrade,
      subject: currentSubject
    }));
  } catch (_) {
    // ignore
  }
}

function showCreateLessonModal() {
  // New flow: open visual editor immediately with a blank lesson
  rememberNewLessonContext();
  window.location.href = '/visual-editor.html';
}

function hideCreateLessonModal() {
  document.getElementById('createLessonModal').classList.remove('show');
  document.getElementById('newLessonGrade').value = '';
  document.getElementById('newLessonSubject').value = '';
  document.getElementById('newLessonFilename').value = '';
  document.getElementById('newLessonFullPath').value = '';
  document.getElementById('createLessonBtn').disabled = true;
}

function updateNewLessonPath() {
  const grade = document.getElementById('newLessonGrade').value;
  const subject = document.getElementById('newLessonSubject').value;
  const filename = document.getElementById('newLessonFilename').value.trim();
  
  const createBtn = document.getElementById('createLessonBtn');
  
  if (grade && subject && filename) {
    const fullPath = `data/${grade}/${subject}/${filename}`;
    document.getElementById('newLessonFullPath').value = fullPath;
    createBtn.disabled = false;
  } else {
    document.getElementById('newLessonFullPath').value = '';
    createBtn.disabled = true;
  }
}

async function createNewLesson() {
  // Backward-compat: if user still triggers this button, follow the new flow.
  hideCreateLessonModal();
  rememberNewLessonContext();
  window.location.href = '/visual-editor.html';
}

// ===== SỌT RÁC =====
async function updateTrashCount() {
  try {
    const response = await fetch('/api/trash/list');
    const data = await response.json();
    if (data.success) {
      const count = data.items.length;
      document.getElementById('trashCount').textContent = count;
    }
  } catch (error) {
    console.error('Lỗi đếm sọt rác:', error);
  }
}

async function openTrash() {
  document.getElementById('trashModal').classList.add('show');
  
  try {
    const response = await fetch('/api/trash/list');
    const data = await response.json();
    
    if (data.success) {
      const trashBody = document.getElementById('trashModalBody');
      
      if (data.items.length === 0) {
        trashBody.innerHTML = `
          <div class="trash-empty">
            <div class="trash-empty-icon">🗑️</div>
            <p>Sọt rác trống</p>
          </div>
        `;
      } else {
        trashBody.innerHTML = data.items.map(item => `
          <div class="trash-item">
            <div class="trash-item-icon">📄</div>
            <div class="trash-item-info">
              <div class="trash-item-title">${item.filename}</div>
              <div class="trash-item-path">${item.originalPath}</div>
              <div class="trash-item-date">Đã xóa: ${new Date(item.deletedAt).toLocaleString('vi-VN')}</div>
            </div>
            <div class="trash-item-actions">
              <button class="trash-btn trash-btn-restore" onclick='restoreFromTrash("${item.id}", "${item.filename}", event)'>
                ↺ Khôi phục
              </button>
              <button class="trash-btn trash-btn-permanent" onclick='deletePermanently("${item.id}", "${item.filename}", event)'>
                ❌ Xóa vĩnh viễn
              </button>
            </div>
          </div>
        `).join('');
      }
    }
  } catch (error) {
    console.error('Lỗi tải sọt rác:', error);
    alert('❌ Không thể tải sọt rác!');
  }
}

function closeTrash() {
  document.getElementById('trashModal').classList.remove('show');
}

async function restoreFromTrash(trashId, filename, event) {
  // Đóng tất cả popup đang mở
  document.querySelectorAll('.trash-confirm-popup').forEach(popup => popup.remove());
  
  // Tạo popup xác nhận
  const popup = document.createElement('div');
  popup.className = 'trash-confirm-popup';
  popup.innerHTML = `
    <div class="trash-confirm-header restore">
      <span>↺</span>
      <span>Xác nhận khôi phục</span>
    </div>
    <div class="trash-confirm-text">
      Khôi phục <strong>${filename}</strong> về vị trí cũ?
    </div>
    <div class="trash-confirm-actions">
      <button class="trash-confirm-btn trash-confirm-btn-cancel">Hủy</button>
      <button class="trash-confirm-btn trash-confirm-btn-restore">Khôi phục</button>
    </div>
  `;
  
  // Tìm button và tính toán vị trí
  const button = event.target.closest('button');
  const rect = button.getBoundingClientRect();
  
  // Append vào body để tránh bị clip
  document.body.appendChild(popup);
  
  // Đặt vị trí popup ngay trên button
  popup.style.position = 'fixed';
  popup.style.top = (rect.top - popup.offsetHeight - 10) + 'px';
  popup.style.left = (rect.right - popup.offsetWidth) + 'px';
  
  // Xử lý nút Hủy
  popup.querySelector('.trash-confirm-btn-cancel').onclick = () => {
    popup.remove();
  };
  
  // Xử lý nút Khôi phục
  popup.querySelector('.trash-confirm-btn-restore').onclick = async () => {
    popup.remove();
    
    try {
      const response = await fetch('/api/trash/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: trashId })
      });
      
      const data = await response.json();
      
      if (data.success) {
        // Thực hiện các thao tác refresh trong try-catch riêng
        try {
          await loadLessons();
          await openTrash();
          await updateTrashCount();
          
          if (currentGrade && currentSubject) {
            showLessons(currentGrade, currentSubject);
          }
        } catch (refreshError) {
          console.error('Lỗi refresh sau khôi phục:', refreshError);
          // Không hiển thị alert vì khôi phục đã thành công
        }
      } else {
        alert('❌ Lỗi: ' + data.message);
      }
    } catch (error) {
      console.error('Lỗi khôi phục:', error);
      alert('❌ Không thể khôi phục bài giảng!');
    }
  };
  
  // Đóng popup khi click bên ngoài
  setTimeout(() => {
    const closeOnClickOutside = (e) => {
      if (!popup.contains(e.target) && !button.contains(e.target)) {
        popup.remove();
        document.removeEventListener('click', closeOnClickOutside);
      }
    };
    document.addEventListener('click', closeOnClickOutside);
  }, 0);
}

async function deletePermanently(trashId, filename, event) {
  // Đóng tất cả popup đang mở
  document.querySelectorAll('.trash-confirm-popup').forEach(popup => popup.remove());
  
  // Tạo popup xác nhận
  const popup = document.createElement('div');
  popup.className = 'trash-confirm-popup danger';
  popup.innerHTML = `
    <div class="trash-confirm-header danger">
      <span>⚠️</span>
      <span>Xóa vĩnh viễn</span>
    </div>
    <div class="trash-confirm-text">
      Xóa vĩnh viễn <strong>${filename}</strong>?<br>
      <small style="color: #ef4444;">❌ Thao tác này KHÔNG THỂ hoàn tác!</small>
    </div>
    <div class="trash-confirm-actions">
      <button class="trash-confirm-btn trash-confirm-btn-cancel">Hủy</button>
      <button class="trash-confirm-btn trash-confirm-btn-danger">Xóa</button>
    </div>
  `;
  
  // Tìm button và tính toán vị trí
  const button = event.target.closest('button');
  const rect = button.getBoundingClientRect();
  
  // Append vào body để tránh bị clip
  document.body.appendChild(popup);
  
  // Đặt vị trí popup ngay trên button
  popup.style.position = 'fixed';
  popup.style.top = (rect.top - popup.offsetHeight - 10) + 'px';
  popup.style.left = (rect.right - popup.offsetWidth) + 'px';
  
  // Xử lý nút Hủy
  popup.querySelector('.trash-confirm-btn-cancel').onclick = () => {
    popup.remove();
  };
  
  // Xử lý nút Xóa
  popup.querySelector('.trash-confirm-btn-danger').onclick = async () => {
    popup.remove();
    
    try {
      const response = await fetch('/api/trash/delete-permanent', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: trashId })
      });
      
      const data = await response.json();
      
      if (data.success) {
        await openTrash();
        await updateTrashCount();
      } else {
        alert('❌ Lỗi: ' + data.message);
      }
    } catch (error) {
      console.error('Lỗi xóa vĩnh viễn:', error);
      alert('❌ Không thể xóa bài giảng!');
    }
  };
  
  // Đóng popup khi click bên ngoài
  setTimeout(() => {
    const closeOnClickOutside = (e) => {
      if (!popup.contains(e.target) && !button.contains(e.target)) {
        popup.remove();
        document.removeEventListener('click', closeOnClickOutside);
      }
    };
    document.addEventListener('click', closeOnClickOutside);
  }, 0);
}

// Cập nhật trash count khi tải trang
updateTrashCount();

