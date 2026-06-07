(function () {
  'use strict';

  let saveAsStructure = null;
  let saveAsHandlersBound = false;
  // Theo dõi xem user đã tự sửa filename thủ công chưa (để không ghi đè khi thay đổi title)
  let userEditedFilename = false;
  const SAVE_CONTEXT_KEY = 'visualEditorSaveContext';

  function normalizeUrlInput(url) {
    return String(url || '').trim();
  }

  // Chuyển tên bài giảng thành tên file an toàn
  function titleToFilename(title) {
    let s = String(title || '').trim();
    // Thay khoảng trắng bằng dấu gạch ngang
    s = s.replace(/\s+/g, '-');
    // Loại bỏ ký tự không an toàn cho tên file
    s = s.replace(/[<>:"/\\|?*]/g, '');
    return s;
  }

  function filenameToTitle(filename) {
    return String(filename || '')
      .trim()
      .replace(/\.js$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
  }

  function readSavedContext() {
    try {
      const raw = localStorage.getItem(SAVE_CONTEXT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        root: String(parsed.root || 'data').trim() || 'data',
        grade: String(parsed.grade || '').trim(),
        subject: String(parsed.subject || '').trim()
      };
    } catch (_) {
      return null;
    }
  }

  function saveContextFromPath(pathStr) {
    const parsed = parseLessonPath(pathStr);
    if (!parsed.grade || !parsed.subject) return;
    try {
      localStorage.setItem(SAVE_CONTEXT_KEY, JSON.stringify({
        root: parsed.root || 'data',
        grade: parsed.grade,
        subject: parsed.subject
      }));
    } catch (_) {
      // ignore
    }
  }

  function getPrefillSaveContext() {
    const fromPath = parseLessonPath((typeof lessonPath === 'string' ? lessonPath : '') || '');
    if (fromPath.grade && fromPath.subject) return fromPath;
    const saved = readSavedContext();
    if (!saved) return fromPath;
    return {
      root: saved.root || 'data',
      grade: saved.grade || '',
      subject: saved.subject || '',
      filename: ''
    };
  }

  function syncSaveAsTitleToFilename() {
    if (userEditedFilename) return;

    const overlay = document.getElementById('saveAsOverlay');
    if (!overlay || !overlay.classList.contains('show')) return;

    const modalTitleEl = document.getElementById('saveAsLessonTitle');
    const filenameEl = document.getElementById('saveAsFilename');
    if (!modalTitleEl || !filenameEl) return;

    const title = String(modalTitleEl.value || '').trim();
    if (!title) return;

    const filename = titleToFilename(title);
    if (!filename) return;

    filenameEl.value = filename + '.js';
    updateSaveAsFullPath();
  }

  // Đồng bộ từ filename sang tiêu đề bài giảng (nếu title trống)
  function syncFilenameToTitle() {
    const titleEl = document.getElementById('lessonTitle');
    const modalTitleEl = document.getElementById('saveAsLessonTitle');
    const filenameEl = document.getElementById('saveAsFilename');
    if (!filenameEl) return;
    
    const filename = String(filenameEl.value || '').trim();
    if (!filename) return;
    const derivedTitle = filenameToTitle(filename);
    if (!derivedTitle) return;
    
    if (modalTitleEl && !String(modalTitleEl.value || '').trim()) {
      modalTitleEl.value = derivedTitle;
    }

    if (titleEl && !String(titleEl.value || '').trim()) {
      titleEl.value = derivedTitle;
    }

    if (typeof lessonTitle !== 'undefined' && !String(window.lessonTitle || '').trim()) {
      window.lessonTitle = derivedTitle;
    }
  }

  // Đồng bộ từ tiêu đề sang filename (nếu user chưa tự sửa filename và bài giảng chưa lưu)
  function syncTitleToFilename() {
    syncSaveAsTitleToFilename();
  }

  function parseLessonPath(p) {
    const path0 = normalizeUrlInput(p);
    const root = path0.startsWith('data/file/') ? 'data/file' : 'data';
    const rest = path0.startsWith(root + '/') ? path0.slice(root.length + 1) : '';
    const parts = rest.split('/').filter(Boolean);
    const grade = parts[0] || '';
    const subject = parts[1] || '';
    const filename = parts.slice(2).join('/') || '';
    return { root, grade, subject, filename };
  }

  function ensureJsFilename(name) {
    const s = normalizeUrlInput(name);
    if (!s) return '';
    return s.toLowerCase().endsWith('.js') ? s : s + '.js';
  }

  function validateLessonPath(pathStr) {
    const p = normalizeUrlInput(pathStr);
    if (!p) return { ok: false, message: 'Vui lòng nhập đường dẫn lưu.' };
    if (p.includes('..')) return { ok: false, message: 'Đường dẫn không hợp lệ (..).' };
    if (p.startsWith('/') || /^[a-zA-Z]:\\/.test(p)) return { ok: false, message: 'Đường dẫn không hợp lệ.' };
    if (!p.startsWith('data/')) return { ok: false, message: 'Chỉ cho phép lưu trong thư mục data/.' };
    if (!p.toLowerCase().endsWith('.js')) return { ok: false, message: 'Tên file phải có đuôi .js.' };
    return { ok: true };
  }

  async function ensureSaveAsDataLoaded() {
    if (saveAsStructure) return;
    const response = await fetch('/api/lessons');
    const data = await response.json();
    if (!data.success) throw new Error(data.message || 'Không thể tải danh sách thư mục');
    saveAsStructure = data.structure || {};
  }

  function setElValue(el, value) {
    if (!el) return;
    el.value = value;
  }

  function setElText(el, value) {
    if (!el) return;
    el.textContent = value;
  }

  function setHiddenById(id, hidden) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('is-hidden', !!hidden);
  }

  function populateSaveAsSelects(prefill) {
    const gradeSelect = document.getElementById('saveAsGrade');
    const subjectSelect = document.getElementById('saveAsSubject');
    if (!gradeSelect || !subjectSelect) return;

    const grades = Object.keys(saveAsStructure || {});
    gradeSelect.innerHTML = '';
    grades.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      gradeSelect.appendChild(opt);
    });

    if (prefill?.grade && grades.includes(prefill.grade)) {
      gradeSelect.value = prefill.grade;
    } else if (!gradeSelect.value && grades.length) {
      gradeSelect.value = grades[0];
    }

    const renderSubjects = () => {
      const grade = gradeSelect.value;
      const subjects = Object.keys((saveAsStructure && saveAsStructure[grade]) || {});
      subjectSelect.innerHTML = '';
      subjects.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        subjectSelect.appendChild(opt);
      });

      if (prefill?.subject && subjects.includes(prefill.subject)) {
        subjectSelect.value = prefill.subject;
      } else if (!subjectSelect.value && subjects.length) {
        subjectSelect.value = subjects[0];
      }

      updateSaveAsFullPath();
    };

    if (!saveAsHandlersBound) {
      gradeSelect.addEventListener('change', renderSubjects);
      subjectSelect.addEventListener('change', updateSaveAsFullPath);

      const rootSelect = document.getElementById('saveAsRoot');
      if (rootSelect) rootSelect.addEventListener('change', updateSaveAsFullPath);

      const filenameEl = document.getElementById('saveAsFilename');
      if (filenameEl) {
        filenameEl.addEventListener('input', () => {
          userEditedFilename = true; // User đã tự sửa filename
          updateSaveAsFullPath();
          // Khi chưa có tiêu đề bài giảng, tự động cập nhật từ tên file
          syncFilenameToTitle();
        });
        filenameEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            confirmSaveAs();
          }
        });
      }

      const modalTitleEl = document.getElementById('saveAsLessonTitle');
      if (modalTitleEl) {
        modalTitleEl.addEventListener('input', () => {
          syncSaveAsTitleToFilename();
        });
        modalTitleEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            confirmSaveAs();
          }
        });
      }

      const customEnabled = document.getElementById('saveAsCustomEnabled');
      if (customEnabled) {
        customEnabled.addEventListener('change', () => {
          const on = !!customEnabled.checked;
          setHiddenById('saveAsCustomRow', !on);
          gradeSelect.disabled = on;
          subjectSelect.disabled = on;
          const rootSelect2 = document.getElementById('saveAsRoot');
          if (rootSelect2) rootSelect2.disabled = on;
          const filenameEl2 = document.getElementById('saveAsFilename');
          if (filenameEl2) filenameEl2.disabled = on;
          updateSaveAsFullPath();
        });
      }

      const customPathEl = document.getElementById('saveAsCustomPath');
      if (customPathEl) {
        customPathEl.addEventListener('input', updateSaveAsFullPath);
      }

      saveAsHandlersBound = true;
    }

    renderSubjects();
  }

  function updateSaveAsFullPath() {
    const grade = document.getElementById('saveAsGrade')?.value || '';
    const subject = document.getElementById('saveAsSubject')?.value || '';
    const root = document.getElementById('saveAsRoot')?.value || 'data';
    const filenameRaw = document.getElementById('saveAsFilename')?.value?.trim() || '';
    const filename = ensureJsFilename(filenameRaw);

    const customEnabled = !!document.getElementById('saveAsCustomEnabled')?.checked;
    const customPathRaw = document.getElementById('saveAsCustomPath')?.value?.trim() || '';

    let full = 'data/...';
    if (customEnabled) {
      full = customPathRaw || 'data/...';
    } else if (grade && subject && filename) {
      full = `${root}/${grade}/${subject}/${filename}`;
    }

    const pathEl = document.getElementById('saveAsFullPath');
    setElText(pathEl, full);
  }

  function showSaveAsModal(closeAfter, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const mode = options.mode === 'saveAs' ? 'saveAs' : 'firstSave';

    // use globals from visual-editor.js
    try {
      pendingSaveCloseAfter = !!closeAfter;
    } catch (_) {
      // ignore
    }

    const overlay = document.getElementById('saveAsOverlay');
    if (!overlay) return;

    const titleEl = document.getElementById('saveAsTitle');
    if (titleEl) {
      titleEl.textContent = mode === 'saveAs' ? '💾 Lưu thành... (đổi vị trí/tạo bản sao)' : '💾 Lưu bài giảng mới';
    }

    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');

    const prefillFromPath = getPrefillSaveContext();

    ensureSaveAsDataLoaded()
      .then(() => {
        populateSaveAsSelects(prefillFromPath);

        const rootSelect = document.getElementById('saveAsRoot');
        if (rootSelect) {
          setElValue(rootSelect, prefillFromPath.root || 'data');
        }

        const customEnabled = document.getElementById('saveAsCustomEnabled');
        const customPathEl = document.getElementById('saveAsCustomPath');

        // Default: not custom
        if (customEnabled) customEnabled.checked = false;
        setHiddenById('saveAsCustomRow', true);

        // Reset trạng thái user đã sửa filename khi mở dialog mới
        userEditedFilename = false;

        // Prefill filename
        const filenameEl = document.getElementById('saveAsFilename');
        const editorTitleEl = document.getElementById('lessonTitle');
        const modalLessonTitleEl = document.getElementById('saveAsLessonTitle');
        const currentTitle = editorTitleEl ? String(editorTitleEl.value || '').trim() : '';
        const suggestedTitle = currentTitle || filenameToTitle(prefillFromPath.filename || '');

        if (modalLessonTitleEl) {
          modalLessonTitleEl.value = suggestedTitle;
        }
        
        if (filenameEl) {
          const current = prefillFromPath.filename || '';
          let suggested = '';
          
          if (mode === 'saveAs' && current) {
            suggested = current.replace(/\.js$/i, '-copy.js');
            userEditedFilename = true; // Giữ nguyên filename khi Save-As
          } else if (current) {
            suggested = current;
            userEditedFilename = true;
          } else if (suggestedTitle) {
            // Nếu có tiêu đề bài giảng, tạo filename từ tiêu đề
            suggested = titleToFilename(suggestedTitle) + '.js';
          }
          
          filenameEl.value = suggested;
        }

        // If current path doesn't match the dropdowns, enable custom and fill full path for editing
        if (mode === 'saveAs' && prefillFromPath.grade && prefillFromPath.subject && prefillFromPath.filename) {
          // ok
        } else if (lessonPath) {
          // For odd paths (like data/file or deeper nesting), allow custom path edit easily
          if (customPathEl) customPathEl.value = String(lessonPath || '');
        }

        updateSaveAsFullPath();

        const focusEl = modalLessonTitleEl || filenameEl;
        if (focusEl) focusEl.focus();
      })
      .catch((err) => {
        console.error(err);
        alert('❌ Không thể tải danh sách thư mục để lưu: ' + err.message);
      });
  }

  function hideSaveAsModal() {
    const overlay = document.getElementById('saveAsOverlay');
    if (!overlay) return;
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    try {
      pendingSaveCloseAfter = false;
    } catch (_) {
      // ignore
    }
  }

  async function confirmSaveAs() {
    const customEnabled = !!document.getElementById('saveAsCustomEnabled')?.checked;
    const modalLessonTitle = document.getElementById('saveAsLessonTitle')?.value?.trim() || '';

    if (!modalLessonTitle) {
      alert('⚠️ Vui lòng nhập tiêu đề bài giảng!');
      return;
    }

    const editorTitleEl = document.getElementById('lessonTitle');
    if (editorTitleEl) editorTitleEl.value = modalLessonTitle;
    if (typeof lessonTitle !== 'undefined') {
      window.lessonTitle = modalLessonTitle;
    }

    let newPath = '';

    if (customEnabled) {
      const customPathRaw = document.getElementById('saveAsCustomPath')?.value?.trim() || '';
      newPath = customPathRaw;
    } else {
      const grade = document.getElementById('saveAsGrade')?.value || '';
      const subject = document.getElementById('saveAsSubject')?.value || '';
      const root = document.getElementById('saveAsRoot')?.value || 'data';
      const filenameEl = document.getElementById('saveAsFilename');
      const filenameRawInput = filenameEl?.value?.trim() || '';
      const filenameRaw = filenameRawInput || titleToFilename(modalLessonTitle);

      if (filenameEl && !filenameRawInput && filenameRaw) {
        filenameEl.value = ensureJsFilename(filenameRaw);
      }

      if (!grade || !subject || !filenameRaw) {
        alert('⚠️ Vui lòng nhập tiêu đề, chọn Khối, Môn và nhập tên file!');
        return;
      }

      const filename = ensureJsFilename(filenameRaw);
      newPath = `${root}/${grade}/${subject}/${filename}`;
    }

    const v = validateLessonPath(newPath);
    if (!v.ok) {
      alert('⚠️ ' + v.message);
      return;
    }

    const btn = document.getElementById('saveAsConfirmBtn');
    if (btn) btn.disabled = true;

    try {
      const ok = await saveLessonDataInternal(newPath, true);
      if (!ok) return;

      lessonPath = newPath;
      isDirty = false;
      saveContextFromPath(newPath);

      hideSaveAsModal();
      history.replaceState(null, '', `/visual-editor.html?path=${encodeURIComponent(lessonPath)}`);

      if (typeof pendingSaveCloseAfter !== 'undefined' && pendingSaveCloseAfter) {
        window.location.href = '/lessons.html';
      }

      if (typeof pendingTeachAfterFirstSave !== 'undefined' && pendingTeachAfterFirstSave) {
        pendingTeachAfterFirstSave = false;
        teachLesson();
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // expose globals used by existing HTML onclick
  window.updateSaveAsFullPath = updateSaveAsFullPath;
  window.showSaveAsModal = showSaveAsModal;
  window.hideSaveAsModal = hideSaveAsModal;
  window.confirmSaveAs = confirmSaveAs;
  window.syncTitleToFilename = syncTitleToFilename;
  window.titleToFilename = titleToFilename;
})();
