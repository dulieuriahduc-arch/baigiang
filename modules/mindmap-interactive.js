/* Mindmap Interactive Module
 * Cho phép học sinh và giáo viên tạo biểu đồ tư duy riêng
 * GV có thể bật/tắt nút biểu đồ tư duy của học sinh
 */

(function () {
  const MindmapInteractiveModule = {};

  const state = {
    mounted: false,
    socket: null,
    role: 'student', // 'student' | 'teacher'
    visible: false, // student: visible if teacher enabled
    enabled: false, // teacher: whether student mindmap button is enabled
    getSlideNumber: null, // function to get current slide number
    getStudentIdentity: null, // function to get student name and class
    mindmapData: {
      center: '',
      branches: [],
      rawList: ''
    }
  };

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ensureStyles() {
    if (document.getElementById('mindmapInteractiveStyles')) return;
    const style = document.createElement('style');
    style.id = 'mindmapInteractiveStyles';
    style.textContent = `
      /* Mindmap Interactive FAB Button - Student */
      .mindmap-int-fab {
        position: fixed;
        left: 78px;
        bottom: 16px;
        z-index: 999998;
        width: 54px;
        height: 54px;
        aspect-ratio: 1/1;
        border-radius: 999px;
        padding: 0;
        line-height: 1;
        overflow: hidden;
        box-sizing: border-box;
        border: none;
        cursor: pointer;
        color: #fff;
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        box-shadow: 0 10px 26px rgba(15,23,42,0.28);
        display: none;
        align-items: center;
        justify-content: center;
        font-weight: 900;
        font-size: 22px;
        user-select: none;
        -webkit-user-select: none;
      }
      .mindmap-int-fab.visible {
        display: flex;
      }
      .mindmap-int-fab:hover {
        filter: brightness(1.08);
      }
      .mindmap-int-fab:active {
        transform: scale(0.96);
      }

      /* Teacher button in fullscreenToggle area */
      #mindmapIntTeacherBtn {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: rgba(16, 185, 129, 0.15);
        -webkit-backdrop-filter: blur(10px);
        backdrop-filter: blur(10px);
        border: 2px solid rgba(255, 255, 255, 0.5);
        box-shadow: 0 6px 16px rgba(15,23,42,0.12);
        font-size: 22px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
        transition: filter 0.12s ease, transform 0.08s ease, background 0.12s ease;
      }
      #mindmapIntTeacherBtn:hover {
        background: rgba(16, 185, 129, 0.25);
      }
      #mindmapIntTeacherBtn:active {
        transform: scale(0.96);
        filter: brightness(1.08);
      }

      /* Mindmap Interactive Panel */
      .mindmap-int-panel {
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        z-index: 1000000;
        width: min(1200px, calc(100vw - 40px));
        height: min(700px, calc(100vh - 80px));
        background: rgba(255, 255, 255, 0.98);
        border-radius: 16px;
        border: 1px solid rgba(226, 232, 240, 0.9);
        box-shadow: 0 20px 70px rgba(15, 23, 42, 0.35);
        display: none;
        flex-direction: column;
        overflow: hidden;
      }
      .mindmap-int-panel.open {
        display: flex;
      }

      .mindmap-int-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        color: #fff;
      }
      .mindmap-int-title {
        font-weight: 900;
        font-size: 15px;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .mindmap-int-close {
        border: none;
        background: rgba(255, 255, 255, 0.18);
        color: #fff;
        padding: 10px 14px;
        border-radius: 10px;
        cursor: pointer;
        font-weight: 900;
        font-size: 14px;
      }
      .mindmap-int-close:hover {
        background: rgba(255, 255, 255, 0.28);
      }

      .mindmap-int-body {
        flex: 1;
        display: grid;
        grid-template-columns: 320px 1fr;
        gap: 0;
        overflow: hidden;
        min-height: 0;
      }

      .mindmap-int-editor {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px;
        background: #f8fafc;
        border-right: 1px solid #e2e8f0;
        overflow-y: auto;
      }

      .mindmap-int-editor-label {
        font-weight: 900;
        font-size: 12px;
        color: #0f172a;
        margin-bottom: 6px;
      }

      .mindmap-int-textarea {
        flex: 1;
        min-height: 200px;
        width: 100%;
        border: 1px solid #cbd5e1;
        border-radius: 12px;
        padding: 12px;
        font-size: 14px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        line-height: 1.4;
        outline: none;
        resize: none;
        white-space: pre;
        overflow: auto;
      }
      .mindmap-int-textarea:focus {
        border-color: #10b981;
        box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15);
      }

      .mindmap-int-toolbar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .mindmap-int-toolbar-btn {
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #0f172a;
        border-radius: 10px;
        padding: 8px 12px;
        cursor: pointer;
        font-weight: 800;
        font-size: 12px;
      }
      .mindmap-int-toolbar-btn:hover {
        background: #f1f5f9;
      }
      .mindmap-int-toolbar-btn:active {
        transform: scale(0.98);
      }

      .mindmap-int-preview {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        min-height: 0;
        background: #fff;
      }

      .mindmap-int-preview-frame {
        flex: 1;
        min-height: 0;
        border: 0;
        display: block;
        background: transparent;
      }

      /* Teacher popup menu */
      .mindmap-int-menu {
        position: fixed;
        z-index: 1000002;
        background: rgba(255, 255, 255, 0.98);
        border: 1px solid rgba(226, 232, 240, 0.95);
        border-radius: 12px;
        box-shadow: 0 18px 60px rgba(15, 23, 42, 0.22);
        overflow: hidden;
        display: none;
        min-width: 220px;
      }
      .mindmap-int-menu.open {
        display: block;
      }
      .mindmap-int-menu-item {
        width: 100%;
        text-align: left;
        border: none;
        background: transparent;
        padding: 12px 14px;
        cursor: pointer;
        font-weight: 800;
        font-size: 13px;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .mindmap-int-menu-item:hover {
        background: #f8fafc;
      }
      .mindmap-int-menu-item.danger {
        color: #dc2626;
      }
      .mindmap-int-menu-sep {
        height: 1px;
        background: #e2e8f0;
        margin: 4px 0;
      }

      /* Submit area */
      .mindmap-int-submit-area {
        display: flex;
        gap: 10px;
        align-items: center;
        justify-content: flex-end;
        padding-top: 12px;
        margin-top: auto;
        border-top: 1px solid #e2e8f0;
      }
      .mindmap-int-submit-status {
        font-size: 12px;
        font-weight: 800;
        color: #64748b;
        flex: 1;
      }
      .mindmap-int-submit-btn {
        border: none;
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        color: #fff;
        border-radius: 10px;
        padding: 10px 18px;
        cursor: pointer;
        font-weight: 900;
        font-size: 13px;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .mindmap-int-submit-btn:hover {
        filter: brightness(1.08);
      }
      .mindmap-int-submit-btn:active {
        transform: scale(0.98);
      }
      .mindmap-int-submit-btn:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }

      @media (max-width: 768px) {
        .mindmap-int-body {
          grid-template-columns: 1fr;
          grid-template-rows: 40% 60%;
        }
        .mindmap-int-editor {
          border-right: none;
          border-bottom: 1px solid #e2e8f0;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function stripBulletPrefix(lineText) {
    const s = String(lineText || '');
    return s.replace(/^\s*(?:[-*•]+\s+|\d+[\.)]\s+)/, '');
  }

  function detectIndentLevel(rawLine) {
    const line = String(rawLine || '');
    let i = 0;
    let tabs = 0;
    let spaces = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '\t') { tabs += 1; i += 1; continue; }
      if (ch === ' ') { spaces += 1; i += 1; continue; }
      break;
    }
    return tabs + Math.floor(spaces / 4);
  }

  function trimIndent(rawLine) {
    return String(rawLine || '').replace(/^[\t ]+/, '');
  }

  function parseOutlineToMindmap(outlineText) {
    const text = String(outlineText || '').replace(/\r\n/g, '\n');
    const lines = text.split('\n');

    const items = [];
    for (const rawLine of lines) {
      const trimmed = trimIndent(rawLine);
      const content0 = stripBulletPrefix(trimmed).trimEnd();
      const raw = String(content0 || '').replace(/\\n/g, '\n');
      const content = raw.trim();
      if (!content) continue;
      if (/^\|+$/.test(content)) continue;
      const level = detectIndentLevel(rawLine);
      items.push({ level: Math.max(0, Math.min(50, level)), text: content });
    }

    if (items.length === 0) return { center: '', branches: [], rawList: text };

    const centerItem = items[0];
    const center = centerItem.text;

    const root = { level: -1, node: { text: '__root__', children: [] } };
    const stack = [root];

    const remaining = items.slice(1);
    for (const it of remaining) {
      while (stack.length > 1 && stack[stack.length - 1].level >= it.level) stack.pop();
      const parent = stack[stack.length - 1];
      const node = { text: it.text, children: [] };
      parent.node.children.push(node);
      stack.push({ level: it.level, node });
    }

    const branches = root.node.children.map((ch) => {
      let txt = String(ch.text || '');
      let side = 'right';
      if (/^L:/i.test(txt)) {
        side = 'left';
        txt = txt.replace(/^L:\s*/i, '');
      } else if (/^R:/i.test(txt)) {
        txt = txt.replace(/^R:\s*/i, '');
      }
      return { side, text: txt, children: ch.children || [] };
    });

    return { center, branches, rawList: text };
  }

  function ensureUi(role) {
    ensureStyles();

    let fab = document.getElementById('mindmapIntFab');
    let teacherBtn = document.getElementById('mindmapIntTeacherBtn');
    let panel = document.getElementById('mindmapIntPanel');
    let menu = document.getElementById('mindmapIntMenu');

    // Student FAB button (floating)
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'mindmapIntFab';
      fab.className = 'mindmap-int-fab';
      fab.type = 'button';
      fab.title = 'Biểu đồ tư duy';
      fab.setAttribute('aria-label', 'Biểu đồ tư duy');
      fab.innerHTML = `<span aria-hidden="true">🧠</span>`;
      document.body.appendChild(fab);
    }

    // Teacher button: ưu tiên dùng #mindmapBtn có sẵn trong fullscreenToggle
    if (role === 'teacher' && !teacherBtn) {
      teacherBtn = document.getElementById('mindmapBtn');
      if (!teacherBtn) {
        const fullscreenToggle = document.getElementById('fullscreenToggle');
        const fullscreenBtn = document.getElementById('fullscreenBtn');
        if (fullscreenToggle && fullscreenBtn) {
          teacherBtn = document.createElement('button');
          teacherBtn.id = 'mindmapIntTeacherBtn';
          teacherBtn.type = 'button';
          teacherBtn.title = 'Biểu đồ tư duy';
          teacherBtn.innerHTML = '🧠';
          // Insert before fullscreenBtn
          fullscreenToggle.insertBefore(teacherBtn, fullscreenBtn);
        }
      }
    }

    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'mindmapIntPanel';
      panel.className = 'mindmap-int-panel';
      panel.innerHTML = `
        <div class="mindmap-int-header">
          <div class="mindmap-int-title">
            <span>🧠</span>
            <span>Biểu đồ tư duy</span>
          </div>
          <button class="mindmap-int-close" type="button" id="mindmapIntClose">✕ Đóng</button>
        </div>
        <div class="mindmap-int-body">
          <div class="mindmap-int-editor">
            <div class="mindmap-int-editor-label">Nhập các nhánh (Tab để thụt lề):</div>
            <div class="mindmap-int-toolbar">
              <button class="mindmap-int-toolbar-btn" type="button" id="mindmapIntIndent">Tab vào</button>
              <button class="mindmap-int-toolbar-btn" type="button" id="mindmapIntOutdent">Tab ra</button>
              <button class="mindmap-int-toolbar-btn" type="button" id="mindmapIntRight">Phải (R:)</button>
              <button class="mindmap-int-toolbar-btn" type="button" id="mindmapIntLeft">Trái (L:)</button>
              <button class="mindmap-int-toolbar-btn" type="button" id="mindmapIntClear" style="margin-left:auto;">🗑️ Xóa</button>
            </div>
            <textarea id="mindmapIntTextarea" class="mindmap-int-textarea" spellcheck="false" placeholder="Ví dụ:
Chủ đề trung tâm
	R: Nhánh bên phải 1
		Ý con 1
		Ý con 2
	L: Nhánh bên trái 1
		Ý con 1"></textarea>
            <div class="mindmap-int-submit-area" id="mindmapIntSubmitArea">
              <div class="mindmap-int-submit-status" id="mindmapIntSubmitStatus"></div>
              <button class="mindmap-int-submit-btn" type="button" id="mindmapIntSubmitBtn">📤 Nộp bài</button>
            </div>
          </div>
          <div class="mindmap-int-preview">
            <iframe id="mindmapIntPreviewFrame" class="mindmap-int-preview-frame" title="Mindmap Preview" src="/modules/mindmap/mindmap-presenter.html"></iframe>
          </div>
        </div>
      `;
      document.body.appendChild(panel);
    }

    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'mindmapIntMenu';
      menu.className = 'mindmap-int-menu';
      // Example submenu for demonstration (add more as needed)
      menu.innerHTML = `
        <div class="mindmap-int-menu-item" id="mindmapIntMenuNewWrap" style="position:relative;">
          <span>🆕</span>
          <span>Tạo mới biểu đồ tư duy</span>
          <div class="mindmap-int-submenu" id="mindmapIntSubmenuNew" style="display:none; position:absolute; left:100%; top:0; min-width:180px; background:#fff; border:1px solid #e2e8f0; border-radius:10px; box-shadow:0 4px 16px rgba(0,0,0,0.08); z-index:1000003;">
            <button class="mindmap-int-menu-item" type="button" id="mindmapIntMenuNewBlank">Trống</button>
            <button class="mindmap-int-menu-item" type="button" id="mindmapIntMenuNewSample">Mẫu ví dụ</button>
          </div>
        </div>
        <div class="mindmap-int-menu-sep"></div>
        <button class="mindmap-int-menu-item" type="button" id="mindmapIntMenuToggleStudent">
          <span id="mindmapIntMenuToggleIcon">🔓</span>
          <span id="mindmapIntMenuToggleText">Bật nút biểu đồ cho học sinh</span>
        </button>
      `;
      document.body.appendChild(menu);

      // Hover logic for submenu
      const newWrap = menu.querySelector('#mindmapIntMenuNewWrap');
      const submenu = menu.querySelector('#mindmapIntSubmenuNew');
      if (newWrap && submenu) {
        newWrap.addEventListener('mouseenter', () => {
          submenu.style.display = 'block';
        });
        newWrap.addEventListener('mouseleave', () => {
          submenu.style.display = 'none';
        });
      }
    }

    return {
      fab,
      teacherBtn,
      panel,
      menu,
      closeBtn: panel.querySelector('#mindmapIntClose'),
      textarea: panel.querySelector('#mindmapIntTextarea'),
      indentBtn: panel.querySelector('#mindmapIntIndent'),
      outdentBtn: panel.querySelector('#mindmapIntOutdent'),
      rightBtn: panel.querySelector('#mindmapIntRight'),
      leftBtn: panel.querySelector('#mindmapIntLeft'),
      clearBtn: panel.querySelector('#mindmapIntClear'),
      previewFrame: panel.querySelector('#mindmapIntPreviewFrame'),
      menuNew: menu.querySelector('#mindmapIntMenuNew'), // legacy, not used for submenu
      menuNewBlank: menu.querySelector('#mindmapIntMenuNewBlank'),
      menuNewSample: menu.querySelector('#mindmapIntMenuNewSample'),
      menuToggleStudent: menu.querySelector('#mindmapIntMenuToggleStudent'),
      menuToggleIcon: menu.querySelector('#mindmapIntMenuToggleIcon'),
      menuToggleText: menu.querySelector('#mindmapIntMenuToggleText'),
      submitArea: panel.querySelector('#mindmapIntSubmitArea'),
      submitStatus: panel.querySelector('#mindmapIntSubmitStatus'),
      submitBtn: panel.querySelector('#mindmapIntSubmitBtn')
    };
  }

  async function captureMindmapAsPng(ui) {
    // Request PNG from the mindmap preview iframe via postMessage
    return new Promise((resolve, reject) => {
      const frame = ui.previewFrame;
      if (!frame || !frame.contentWindow) {
        reject(new Error('Preview frame không tồn tại'));
        return;
      }

      const timeout = setTimeout(() => {
        window.removeEventListener('message', handler);
        reject(new Error('Timeout khi chụp hình'));
      }, 5000);

      const handler = (event) => {
        if (event.data && event.data.type === 'mindmap:export-png-result') {
          clearTimeout(timeout);
          window.removeEventListener('message', handler);
          if (event.data.dataUrl) {
            resolve(event.data.dataUrl);
          } else {
            reject(new Error(event.data.error || 'Không thể chụp hình'));
          }
        }
      };

      window.addEventListener('message', handler);

      frame.contentWindow.postMessage({
        type: 'mindmap:export-png',
        format: 'png',
        scale: 2
      }, '*');
    });
  }

  async function submitMindmap(ui) {
    const btn = ui.submitBtn;
    const statusEl = ui.submitStatus;
    
    // Get student identity from config (like paint-tool)
    let studentName = 'Unknown';
    let className = '';
    if (state.getStudentIdentity && typeof state.getStudentIdentity === 'function') {
      const identity = state.getStudentIdentity();
      studentName = String(identity?.studentName || '').trim() || 'Unknown';
      className = String(identity?.className || '').trim();
    } else {
      studentName = window.localStorage.getItem('myName') || 'Unknown';
      className = window.localStorage.getItem('myClass') || '';
    }
    
    // Get current slide from config (like paint-tool)
    let slideNumber = 1;
    if (state.getSlideNumber && typeof state.getSlideNumber === 'function') {
      slideNumber = Number(state.getSlideNumber()) || 1;
    } else {
      slideNumber = (typeof window.currentSlide === 'number' && window.currentSlide > 0) 
        ? window.currentSlide 
        : ((typeof currentSlide === 'number' && currentSlide > 0) ? currentSlide : 1);
    }

    btn.disabled = true;
    statusEl.textContent = 'Đang chụp biểu đồ...';
    statusEl.style.color = '#64748b';

    try {
      const dataUrl = await captureMindmapAsPng(ui);
      statusEl.textContent = 'Đang nộp bài...';

      const res = await fetch('/api/submit-mindmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName,
          className,
          slideNumber,
          dataUrl
        })
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `HTTP ${res.status}`);
      }

      const data = await res.json();
      statusEl.textContent = '✅ Đã nộp bài thành công!';
      statusEl.style.color = '#10b981';

      // Emit socket event to notify teacher
      if (state.socket) {
        state.socket.emit('mindmapSubmitted', {
          studentName,
          className,
          slideNumber,
          timestamp: new Date().toISOString()
        });
      }

      setTimeout(() => {
        statusEl.textContent = '';
        btn.disabled = false;
      }, 3000);

    } catch (err) {
      console.error('Submit mindmap error:', err);
      statusEl.textContent = '❌ ' + (err.message || 'Lỗi khi nộp bài');
      statusEl.style.color = '#ef4444';
      btn.disabled = false;
    }
  }

  function updatePreview(ui) {
    const text = ui.textarea.value || '';
    const mm = parseOutlineToMindmap(text);
    state.mindmapData = mm;

    const frame = ui.previewFrame;
    if (!frame || !frame.contentWindow) return;

    try {
      frame.contentWindow.postMessage({
        type: 'mindmap:present',
        mindmap: mm,
        step: 999,
        mode: 'preview',
        slideNumber: 0,
        totalSteps: 999,
        transparent: false,
        rootAlign: 'center'
      }, '*');
    } catch (e) {
      console.warn('mindmap preview postMessage error:', e);
    }
  }

  function openPanel(ui) {
    ui.panel.classList.add('open');
    state.visible = true;
    setTimeout(() => updatePreview(ui), 100);
  }

  function closePanel(ui) {
    ui.panel.classList.remove('open');
    state.visible = false;
  }

  function closeMenu(ui) {
    ui.menu.classList.remove('open');
  }

  function toggleMenu(ui, anchorRect) {
    const isOpen = ui.menu.classList.contains('open');
    if (isOpen) {
      closeMenu(ui);
      return;
    }
    // Position menu above the FAB
    const menuW = 240;
    const menuH = 120;
    let left = anchorRect.left;
    let top = anchorRect.top - menuH - 10;
    if (top < 10) top = anchorRect.bottom + 10;
    if (left + menuW > window.innerWidth - 10) left = window.innerWidth - menuW - 10;
    ui.menu.style.left = `${Math.max(10, left)}px`;
    ui.menu.style.top = `${Math.max(10, top)}px`;
    ui.menu.classList.add('open');
  }

  function updateStudentFabVisibility(ui, enabled) {
    state.enabled = enabled;
    if (state.role === 'student') {
      if (enabled) {
        ui.fab.classList.add('visible');
      } else {
        ui.fab.classList.remove('visible');
        // Don't close panel when teacher disables - let student continue working
        // closePanel(ui);
      }
    }
  }

  function updateMenuToggleState(ui) {
    if (state.enabled) {
      ui.menuToggleIcon.textContent = '🔒';
      ui.menuToggleText.textContent = 'Tắt nút biểu đồ cho học sinh';
    } else {
      ui.menuToggleIcon.textContent = '🔓';
      ui.menuToggleText.textContent = 'Bật nút biểu đồ cho học sinh';
    }
  }

  function indentSelection(textarea) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;

    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = value.indexOf('\n', end);
    const actualEnd = lineEnd === -1 ? value.length : lineEnd;

    const selectedLines = value.substring(lineStart, actualEnd);
    const indentedLines = selectedLines.split('\n').map(line => '\t' + line).join('\n');

    textarea.value = value.substring(0, lineStart) + indentedLines + value.substring(actualEnd);
    textarea.selectionStart = start + 1;
    textarea.selectionEnd = end + (indentedLines.length - selectedLines.length);
    textarea.focus();
  }

  function outdentSelection(textarea) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;

    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = value.indexOf('\n', end);
    const actualEnd = lineEnd === -1 ? value.length : lineEnd;

    const selectedLines = value.substring(lineStart, actualEnd);
    const outdentedLines = selectedLines.split('\n').map(line => {
      if (line.startsWith('\t')) return line.substring(1);
      if (line.startsWith('    ')) return line.substring(4);
      return line;
    }).join('\n');

    textarea.value = value.substring(0, lineStart) + outdentedLines + value.substring(actualEnd);
    const diff = selectedLines.length - outdentedLines.length;
    textarea.selectionStart = Math.max(lineStart, start - (start > lineStart ? 1 : 0));
    textarea.selectionEnd = Math.max(textarea.selectionStart, end - diff);
    textarea.focus();
  }

  function setSidePrefix(textarea, prefix) {
    const start = textarea.selectionStart;
    const value = textarea.value;

    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = value.indexOf('\n', start);
    const actualEnd = lineEnd === -1 ? value.length : lineEnd;

    let line = value.substring(lineStart, actualEnd);
    // Remove existing L: or R: prefix
    line = line.replace(/^(\t*)(?:L:|R:)\s*/i, '$1');
    // Find indent
    const match = line.match(/^(\t*)/);
    const indent = match ? match[1] : '';
    const content = line.substring(indent.length);
    const newLine = indent + prefix + content;

    textarea.value = value.substring(0, lineStart) + newLine + value.substring(actualEnd);
    textarea.selectionStart = lineStart + newLine.length;
    textarea.selectionEnd = textarea.selectionStart;
    textarea.focus();
  }

  function mount(options) {
    if (state.mounted) return;
    state.mounted = true;

    const socket = options.socket;
    const role = String(options.role || 'student').toLowerCase();
    const getSlideNumber = (typeof options.getSlideNumber === 'function') ? options.getSlideNumber : null;
    const getStudentIdentity = (typeof options.getStudentIdentity === 'function') ? options.getStudentIdentity : null;
    
    state.socket = socket;
    state.role = role;
    state.getSlideNumber = getSlideNumber;
    state.getStudentIdentity = getStudentIdentity;

    const ui = ensureUi(role);

    // Teacher uses the button in fullscreenToggle, student uses FAB
    const triggerBtn = role === 'teacher' ? (ui.teacherBtn || ui.fab) : ui.fab;

    // Teacher: button is always visible (added to fullscreenToggle)
    // Student: FAB is hidden by default, shown when teacher enables

    // Button click (teacher or student)
    if (triggerBtn) {
      triggerBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent document click from closing menu immediately
        if (role === 'teacher') {
          // Show popup menu
          toggleMenu(ui, triggerBtn.getBoundingClientRect());
        } else {
          // Student: open panel directly
          if (state.enabled) {
            openPanel(ui);
          }
        }
      });
    }

    // Close panel
    ui.closeBtn.addEventListener('click', () => closePanel(ui));

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
      if (!ui.menu.contains(e.target) && !triggerBtn?.contains(e.target)) {
        closeMenu(ui);
      }
    });

    // Toolbar buttons
    ui.indentBtn.addEventListener('click', () => {
      indentSelection(ui.textarea);
      updatePreview(ui);
    });

    ui.outdentBtn.addEventListener('click', () => {
      outdentSelection(ui.textarea);
      updatePreview(ui);
    });

    ui.rightBtn.addEventListener('click', () => {
      setSidePrefix(ui.textarea, 'R: ');
      updatePreview(ui);
    });

    ui.leftBtn.addEventListener('click', () => {
      setSidePrefix(ui.textarea, 'L: ');
      updatePreview(ui);
    });

    ui.clearBtn.addEventListener('click', () => {
      if (confirm('Bạn có chắc muốn xóa toàn bộ nội dung?')) {
        ui.textarea.value = '';
        updatePreview(ui);
      }
    });

    // Textarea input
    let updateTimer = null;
    ui.textarea.addEventListener('input', () => {
      clearTimeout(updateTimer);
      updateTimer = setTimeout(() => updatePreview(ui), 150);
    });

    // Tab key in textarea
    ui.textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) {
          outdentSelection(ui.textarea);
        } else {
          indentSelection(ui.textarea);
        }
        updatePreview(ui);
      }
    });

    // Submit button (student only visible, but works for both)
    ui.submitBtn.addEventListener('click', () => {
      if (window.SubmitArtwork && typeof window.SubmitArtwork.submitArtwork === 'function') {
        window.SubmitArtwork.submitArtwork({
          type: 'mindmap',
          getDataUrl: async () => await captureMindmapAsPng(ui),
          getStudentInfo: () => {
            let studentName = 'Unknown';
            let className = '';
            if (state.getStudentIdentity && typeof state.getStudentIdentity === 'function') {
              const identity = state.getStudentIdentity();
              studentName = String(identity?.studentName || '').trim() || 'Unknown';
              className = String(identity?.className || '').trim();
            } else {
              studentName = window.localStorage.getItem('myName') || 'Unknown';
              className = window.localStorage.getItem('myClass') || '';
            }
            return { studentName, className };
          },
          getSlideNumber: () => {
            if (state.getSlideNumber && typeof state.getSlideNumber === 'function') {
              return Number(state.getSlideNumber()) || 1;
            } else {
              return (typeof window.currentSlide === 'number' && window.currentSlide > 0)
                ? window.currentSlide
                : ((typeof currentSlide === 'number' && currentSlide > 0) ? currentSlide : 1);
            }
          },
          onStatus: (msg, ok) => {
            ui.submitStatus.textContent = msg;
            ui.submitStatus.style.color = ok ? '#10b981' : '#ef4444';
            ui.submitBtn.disabled = !ok && msg.startsWith('Đang');
          }
        });
      }
    });


    // Menu: New mindmap (submenu blank)
    if (ui.menuNewBlank) {
      ui.menuNewBlank.addEventListener('click', () => {
        closeMenu(ui);
        ui.textarea.value = '';
        state.mindmapData = { center: '', branches: [], rawList: '' };
        openPanel(ui);
      });
    }
    // Menu: New mindmap (submenu sample)
    if (ui.menuNewSample) {
      ui.menuNewSample.addEventListener('click', () => {
        closeMenu(ui);
        ui.textarea.value = 'Chủ đề trung tâm\n\tR: Nhánh bên phải 1\n\t\tÝ con 1\n\t\tÝ con 2\n\tL: Nhánh bên trái 1\n\t\tÝ con 1';
        state.mindmapData = { center: '', branches: [], rawList: '' };
        openPanel(ui);
      });
    }

    // Menu: Toggle student
    ui.menuToggleStudent.addEventListener('click', () => {
      closeMenu(ui);
      const newEnabled = !state.enabled;
      state.enabled = newEnabled;
      updateMenuToggleState(ui);
      // Emit to server
      if (socket) {
        socket.emit('mindmapInteractiveToggle', { enabled: newEnabled });
      }
    });

    // Update toggle text
    updateMenuToggleState(ui);

    // Socket: receive enable/disable from teacher (student side)
    if (socket) {
      socket.on('mindmapInteractiveState', (data) => {
        const enabled = !!data?.enabled;
        updateStudentFabVisibility(ui, enabled);
        if (role === 'teacher') {
          state.enabled = enabled;
          updateMenuToggleState(ui);
        }
      });
    }

    // Preview frame load
    ui.previewFrame.addEventListener('load', () => {
      setTimeout(() => updatePreview(ui), 50);
    });
  }

  MindmapInteractiveModule.mount = mount;
  MindmapInteractiveModule.getState = () => ({ ...state });

  window.MindmapInteractiveModule = MindmapInteractiveModule;
})();
