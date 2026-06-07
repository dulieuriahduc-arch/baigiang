(function () {
  'use strict';

  // Inline action icons mode (visual-editor.js): do not show the floating popup.
  // Keep Delete-key behavior via requestDeleteConfirm.
  const INLINE_MODE = !!window.__inlineSlideActions;
  if (INLINE_MODE) {
    window.SlideActionsPopup = {
      init() {},
      showFor() {},
      hide() {},
      syncToSelection() {},
      requestDeleteConfirm() {
        const sel = (typeof window.getCurrentSlideActionsSelection === 'function')
          ? window.getCurrentSlideActionsSelection()
          : null;
        const isPage = Number.isFinite(Number(sel?.pageIndex)) && Number(sel.pageIndex) >= 0;
        const msg = isPage ? 'Xóa trang?' : 'Xóa slide?';
        if (!window.confirm(msg)) return;
        if (typeof window.deleteCurrentSlide === 'function') window.deleteCurrentSlide();
      }
    };
    return;
  }

  const POPUP_ID = 'slideActionsPopup';
  let popupEl = null;
  let currentIndex = -1;
  let currentPageIndex = -1;
  let anchorEl = null;
  let confirmEl = null;
  let confirmForIndex = -1;
  let confirmForPageIndex = -1;
  let inited = false;

  function getSelectionFromArg(arg) {
    if (arg && typeof arg === 'object') {
      const si = Number(arg.slideIndex);
      const pi = Number(arg.pageIndex);
      if (Number.isFinite(si) && si >= 0) {
        return {
          slideIndex: si,
          pageIndex: Number.isFinite(pi) && pi >= 0 ? pi : -1
        };
      }
      return { slideIndex: -1, pageIndex: -1 };
    }
    const i = typeof arg === 'number' ? arg : parseInt(arg, 10);
    if (!Number.isFinite(i) || i < 0) return { slideIndex: -1, pageIndex: -1 };
    return { slideIndex: i, pageIndex: -1 };
  }

  function getSlidesListContainer() {
    return document.getElementById('slidesList');
  }

  function ensurePopup() {
    if (popupEl) {
      const container = getSlidesListContainer() || document.body;
      if (!popupEl.isConnected) container.appendChild(popupEl);
      return popupEl;
    }

    const el = document.createElement('div');
    el.id = POPUP_ID;
    el.className = 'slide-actions-popup hidden';
    el.setAttribute('role', 'menu');
    el.innerHTML = `
      <button type="button" class="sap-btn" data-action="add" title="Thêm slide dưới">➕</button>
      <button type="button" class="sap-btn hidden" data-action="add-child" title="Thêm slide con (SlideInfor)">↳➕</button>
      <button type="button" class="sap-btn" data-action="copy" title="Sao chép slide">📄</button>
      <button type="button" class="sap-btn sap-btn-danger" data-action="delete" title="Xóa slide">🗑️</button>
    `;

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      e.stopPropagation();

      const action = btn.getAttribute('data-action');
      if (!action) return;

      if (action === 'add') {
        if (typeof window.addNewSlide === 'function') window.addNewSlide();
        return;
      }

      if (action === 'add-child') {
        if (typeof window.addChildSlide === 'function') window.addChildSlide();
        return;
      }

      if (action === 'copy') {
        if (typeof window.copyCurrentSlideBelow === 'function') window.copyCurrentSlideBelow();
        return;
      }

      if (action === 'delete') {
        showDeleteConfirm(btn);
        return;
      }
    });

    const container = getSlidesListContainer() || document.body;
    container.appendChild(el);
    popupEl = el;
    return popupEl;
  }

  function ensureConfirm() {
    if (confirmEl) {
      const container = getSlidesListContainer() || document.body;
      if (!confirmEl.isConnected) container.appendChild(confirmEl);
      return confirmEl;
    }
    const el = document.createElement('div');
    el.className = 'sap-confirm hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.innerHTML = `
      <div class="sap-confirm-title">Xóa slide?</div>
      <div class="sap-confirm-actions">
        <button type="button" class="sap-confirm-btn sap-confirm-cancel" data-confirm="cancel">Hủy</button>
        <button type="button" class="sap-confirm-btn sap-confirm-delete" data-confirm="delete">Xóa</button>
      </div>
    `;

    el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-confirm]');
      if (!b) return;
      e.stopPropagation();
      const a = b.getAttribute('data-confirm');
      if (a === 'cancel') {
        hideDeleteConfirm();
        return;
      }
      if (a === 'delete') {
        hideDeleteConfirm();
        if (typeof window.deleteCurrentSlide === 'function') window.deleteCurrentSlide();
      }
    });

    const container = getSlidesListContainer() || document.body;
    container.appendChild(el);
    confirmEl = el;
    return confirmEl;
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function positionConfirm(anchorButtonEl) {
    if (!confirmEl || confirmEl.classList.contains('hidden')) return;
    if (!anchorButtonEl) return;

    const container = getSlidesListContainer();
    if (!container || container === document.body) {
      // Fallback to old behavior if container missing
      const r = anchorButtonEl.getBoundingClientRect();
      const cr = confirmEl.getBoundingClientRect();
      let left = r.left + (r.width / 2) - (cr.width / 2);
      let top = r.top - cr.height - 8;
      left = clamp(left, 8, window.innerWidth - cr.width - 8);
      top = clamp(top, 8, window.innerHeight - cr.height - 8);
      confirmEl.style.left = `${Math.round(left)}px`;
      confirmEl.style.top = `${Math.round(top)}px`;
      return;
    }

    const listRect = container.getBoundingClientRect();
    const r = anchorButtonEl.getBoundingClientRect();
    const cr = confirmEl.getBoundingClientRect();

    let left = (r.left - listRect.left) + (r.width / 2) - (cr.width / 2);
    let top = (r.top - listRect.top) + container.scrollTop - cr.height - 8;

    const minLeft = 8;
    const maxLeft = Math.max(8, container.clientWidth - cr.width - 8);
    const minTop = container.scrollTop + 8;
    const maxTop = container.scrollTop + container.clientHeight - cr.height - 8;

    left = clamp(left, minLeft, maxLeft);
    top = clamp(top, minTop, maxTop);

    confirmEl.style.left = `${Math.round(left)}px`;
    confirmEl.style.top = `${Math.round(top)}px`;
  }

  function position() {
    if (!popupEl || popupEl.classList.contains('hidden')) return;
    if (!anchorEl) return;

    const container = getSlidesListContainer();
    if (!container || container === document.body) {
      // Fallback to old behavior
      const rect = anchorEl.getBoundingClientRect();
      const popupRect = popupEl.getBoundingClientRect();
      let left = rect.right + 8;
      let top = rect.top + 8;
      if (left + popupRect.width + 8 > window.innerWidth) {
        left = rect.left - popupRect.width - 8;
      }
      top = clamp(top, 8, window.innerHeight - popupRect.height - 8);
      popupEl.style.left = `${Math.round(left)}px`;
      popupEl.style.top = `${Math.round(top)}px`;
      return;
    }

    const listRect = container.getBoundingClientRect();
    const rect = anchorEl.getBoundingClientRect();
    const popupRect = popupEl.getBoundingClientRect();

    // Keep popup inside the slides list column (never overlay center editor).
    // Place at the right edge of the list, aligned to the selected slide.
    let left = container.clientWidth - popupRect.width - 8;
    let top = (rect.top - listRect.top) + container.scrollTop + 8;

    const minLeft = 8;
    const maxLeft = Math.max(8, container.clientWidth - popupRect.width - 8);
    const minTop = container.scrollTop + 8;
    const maxTop = container.scrollTop + container.clientHeight - popupRect.height - 8;

    left = clamp(left, minLeft, maxLeft);
    top = clamp(top, minTop, maxTop);

    popupEl.style.left = `${Math.round(left)}px`;
    popupEl.style.top = `${Math.round(top)}px`;
  }

  function showDeleteConfirm(deleteBtnEl) {
    ensureConfirm();
    confirmForIndex = currentIndex;
    confirmForPageIndex = currentPageIndex;

    // Update title based on selection
    try {
      const titleEl = confirmEl.querySelector('.sap-confirm-title');
      if (titleEl) titleEl.textContent = (currentPageIndex >= 0) ? 'Xóa trang?' : 'Xóa slide?';
    } catch {}

    confirmEl.classList.remove('hidden');
    // First position after making it visible so it has size
    positionConfirm(deleteBtnEl);
  }

  function hideDeleteConfirm() {
    if (!confirmEl) return;
    confirmEl.classList.add('hidden');
    confirmForIndex = -1;
    confirmForPageIndex = -1;
  }

  function requestDeleteConfirm() {
    // Ensure popup is shown for current selection, then open confirm near delete button
    const sel = (typeof window.getCurrentSlideActionsSelection === 'function')
      ? window.getCurrentSlideActionsSelection()
      : null;
    const slideIndex = Number(sel?.slideIndex);
    const pageIndex = Number(sel?.pageIndex);
    if (Number.isFinite(slideIndex) && slideIndex >= 0) {
      showFor({ slideIndex, pageIndex: Number.isFinite(pageIndex) ? pageIndex : -1 });
      const btn = popupEl?.querySelector('button[data-action="delete"]');
      if (btn) showDeleteConfirm(btn);
      return;
    }

    if (typeof window.currentSlideIndex === 'number' && window.currentSlideIndex >= 0) {
      showFor(window.currentSlideIndex);
      const btn = popupEl?.querySelector('button[data-action="delete"]');
      if (btn) showDeleteConfirm(btn);
    }
  }

  function showFor(index) {
    ensurePopup();

    const sel = getSelectionFromArg(index);
    const i = sel.slideIndex;
    const pi = sel.pageIndex;
    if (!Number.isFinite(i) || i < 0) {
      hide();
      return;
    }

    const slideEl = (pi >= 0)
      ? document.querySelector(`.slide-item[data-slide-index="${i}"][data-page-index="${pi}"]`)
      : document.querySelector(`.slide-item[data-slide-index="${i}"]`);
    if (!slideEl) {
      hide();
      return;
    }

    currentIndex = i;
    currentPageIndex = (pi >= 0) ? pi : -1;
    anchorEl = slideEl;

    // Toggle "add child" visibility based on current selection
    try {
      const btnChild = popupEl?.querySelector('button[data-action="add-child"]');
      if (btnChild) {
        const can = (currentPageIndex < 0)
          && (typeof window.canCreateChildSlideForSelection === 'function')
          && !!window.canCreateChildSlideForSelection({ slideIndex: currentIndex });
        btnChild.classList.toggle('hidden', !can);
      }
    } catch {}

    // Selection changed -> close any pending delete confirm
    if ((confirmForIndex !== -1 && confirmForIndex !== currentIndex) || (confirmForPageIndex !== -1 && confirmForPageIndex !== currentPageIndex)) {
      hideDeleteConfirm();
    }

    popupEl.classList.remove('hidden');
    position();
  }

  function hide() {
    ensurePopup();
    popupEl.classList.add('hidden');
    currentIndex = -1;
    currentPageIndex = -1;
    anchorEl = null;
    hideDeleteConfirm();
  }

  function syncToSelection(index) {
    const sel = getSelectionFromArg(index);
    if (!Number.isFinite(sel.slideIndex) || sel.slideIndex < 0) {
      hide();
      return;
    }
    showFor(sel);
  }

  function init() {
    if (inited) return;
    inited = true;
    ensurePopup();
    ensureConfirm();

    // Hide when clicking outside
    document.addEventListener('mousedown', (e) => {
      if (!popupEl || popupEl.classList.contains('hidden')) return;
      // If clicking inside confirm, keep it
      if (confirmEl && !confirmEl.classList.contains('hidden') && confirmEl.contains(e.target)) return;
      if (popupEl.contains(e.target)) return;
      const slideEl = e.target.closest('.slide-item');
      if (slideEl) return; // selection click will re-show
      hide();
    });

    // Reposition on scroll/resize
    window.addEventListener('resize', () => {
      position();
      // Reposition confirm if visible
      if (confirmEl && !confirmEl.classList.contains('hidden')) {
        const btn = popupEl?.querySelector('button[data-action="delete"]');
        if (btn) positionConfirm(btn);
      }
    });
    const list = document.getElementById('slidesList');
    if (list) {
      list.addEventListener('scroll', () => {
        position();
        if (confirmEl && !confirmEl.classList.contains('hidden')) {
          const btn = popupEl?.querySelector('button[data-action="delete"]');
          if (btn) positionConfirm(btn);
        }
      }, { passive: true });
    }

    // If we already have a selection (rare), sync
    if (typeof window.currentSlideIndex === 'number' && window.currentSlideIndex >= 0) {
      syncToSelection(window.currentSlideIndex);
    }
  }

  window.SlideActionsPopup = {
    init,
    showFor,
    hide,
    syncToSelection,
    requestDeleteConfirm
  };

  // Auto-init: visual-editor.html loads this script after visual-editor.js.
  // Make initialization order robust.
  try {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => init(), { once: true });
    } else {
      init();
    }
  } catch (_) { /* ignore */ }
})();
