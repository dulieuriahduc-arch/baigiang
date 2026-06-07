(function () {
  'use strict';

  // True/False (Đúng/Sai) UI helper for SlideInfor embedded questions.
  // Goals:
  // - Same markup & CSS across editor / presentation / teacher / student.
  // - Avoid clipping: force wrapper styles (overflow visible, no padding/border) for TF layout.
  // - Student: enable Submit only after picking; submit uses existing pipeline.
  // - Teacher: show Reveal button (runtime-only) using existing reveal pipeline.

  const MOD = {};
  const STYLE_ID = 'sli-tf-form-styles';

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  MOD.ensureStyles = function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .sli-tf-wrap{width:100%;height:100%;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;min-height:0;}
      .sli-tf-prompt{white-space:pre-wrap;line-height:1.55;font-weight:900;color:#0f172a;padding:12px 18px 0 18px;box-sizing:border-box;}

      .sli-tf-layout{pointer-events:auto;width:100%;flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:14px;padding:8px 18px;box-sizing:border-box;min-height:0;}
      .sli-tf-opt{pointer-events:auto;min-width:180px;height:64px;border-radius:16px;border:2px solid rgba(15,23,42,0.18);background:rgba(255,255,255,0.70);display:flex;align-items:center;justify-content:center;font-weight:1000;font-size:24px;cursor:pointer;user-select:none;}
      .sli-tf-opt[data-picked="1"]{border:3px solid rgba(15,23,42,0.55);background:rgba(15,23,42,0.06);}

      .sli-tf-actions{width:100%;display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:auto;padding:10px 18px 12px 18px;box-sizing:border-box;}
      .sli-tf-actions .sli-tf-feedback{width:100%;text-align:center;}
      .sli-tf-actions .sli-tf-btnrow{display:flex;gap:10px;justify-content:center;}

      /* Shared button sizing across student + teacher */
      .sli-tf-btn{padding:12px 18px;font-weight:900;font-size:16px;border-radius:999px;border:2px solid rgba(15,23,42,0.18);background:rgba(255,255,255,0.70);color:#0f172a;box-shadow:0 8px 18px rgba(15,23,42,0.08);}

      .sli-tf-btn[disabled]{opacity:0.55;cursor:not-allowed;}

      /* Compact when the element is short */
      .sli-tf-compact1 .sli-tf-opt{min-width:150px;height:56px;font-size:22px;border-radius:16px;}
      .sli-tf-compact2 .sli-tf-opt{min-width:128px;height:50px;font-size:20px;border-radius:14px;}
      .sli-tf-compact1 .sli-tf-layout{padding:10px 16px;gap:12px;}
      .sli-tf-compact2 .sli-tf-layout{padding:8px 12px;gap:10px;}

      /* Hide scrollbars (still scrollable) if a host forces overflow */
      .sli-hide-scrollbar{scrollbar-width:none;-ms-overflow-style:none;}
      .sli-hide-scrollbar::-webkit-scrollbar{width:0;height:0;}
    `;
    document.head.appendChild(style);
  };

  MOD.applyWrapperFixes = function applyWrapperFixes(wrapper) {
    if (!wrapper || wrapper.nodeType !== 1) return;
    try {
      wrapper.style.overflow = 'visible';
      wrapper.style.padding = '0';
      wrapper.style.border = '0';
      wrapper.style.background = 'transparent';
    } catch (_) {}
  };

  MOD.renderStaticInner = function renderStaticInner(q, opts) {
    MOD.ensureStyles();
    const qq = (q && typeof q === 'object') ? q : {};
    const prompt = String(qq.text || '').trim();
    const isEditorMode = !!(opts && opts.isEditorMode);
    const slideNumber = Number(opts && opts.slideNumber);
    const hasSlide = Number.isFinite(slideNumber);
    const isTrueCorrect = isEditorMode && (qq.answer === true || String(qq.answer) === 'true');
    const isFalseCorrect = isEditorMode && (qq.answer === false || String(qq.answer) === 'false');

    const inner = `
      <div class="sli-tf-wrap">
        ${prompt ? `<div class="sli-tf-prompt">${escapeHtml(prompt)}</div>` : ''}
        <div class="sli-tf-layout">
          <div class="sli-tf-opt" data-val="true" data-picked="${isTrueCorrect ? '1' : '0'}">✅ Đúng</div>
          <div class="sli-tf-opt" data-val="false" data-picked="${isFalseCorrect ? '1' : '0'}">❌ Sai</div>
        </div>
        <div class="sli-tf-actions"></div>
      </div>
    `;

    // Optional wrapper used by student scoring pipeline (scope query).
    if (hasSlide) {
      return `
        <div class="sli-embedded-q sli-hide-scrollbar" data-parent-slide="${slideNumber}" style="width:100%;height:100%;">
          ${inner}
        </div>
      `;
    }
    return inner;
  };

  MOD.renderStudentInner = function renderStudentInner(q, slideNumber) {
    MOD.ensureStyles();
    const qq = (q && typeof q === 'object') ? q : {};
    const prompt = String(qq.text || '').trim();
    const n = Number(slideNumber);
    const name = `sli_q${n}`;

    return `
      <div class="sli-embedded-q sli-hide-scrollbar" data-parent-slide="${n}" style="width:100%;height:100%;overflow:auto;">
        <div class="sli-tf-wrap">
          ${prompt ? `<div class="sli-tf-prompt">${escapeHtml(prompt)}</div>` : ''}
          <div class="sli-tf-layout">
            <label class="sli-tf-opt" data-val="true" data-picked="0" style="position:relative;">
              <input type="radio" name="${name}" value="true" style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px;" />
              <span>✅ Đúng</span>
            </label>
            <label class="sli-tf-opt" data-val="false" data-picked="0" style="position:relative;">
              <input type="radio" name="${name}" value="false" style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px;" />
              <span>❌ Sai</span>
            </label>
          </div>

          <div class="sli-tf-actions">
            <div id="sliEmbedFeedback${n}" class="sli-tf-feedback"></div>
            <div class="sli-tf-btnrow">
              <button id="sliEmbedSubmit${n}" class="sli-tf-btn" type="button">Nộp bài</button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  MOD.mountStudent = function mountStudent(wrapper, opts) {
    MOD.ensureStyles();
    const slideNumber = Number(opts && opts.slideNumber);
    if (!Number.isFinite(slideNumber)) return;

    const root = (opts && opts.root && opts.root.nodeType === 1) ? opts.root : wrapper;
    if (!root) return;

    const main = wrapper || root;
    const tfWrap = root.querySelector('.sli-tf-wrap') || root;
    const tfLayout = root.querySelector('.sli-tf-layout');
    const tfOpts = Array.from(root.querySelectorAll('.sli-tf-opt'));
    const btn = root.querySelector(`#sliEmbedSubmit${slideNumber}`);

    MOD.applyWrapperFixes(wrapper);

    // Disable submit until picked
    if (btn) {
      btn.disabled = true;
      btn.addEventListener('click', () => {
        try {
          if (typeof opts.onSubmit === 'function') opts.onSubmit(slideNumber);
        } catch (_) {}
      });
    }

    // Ensure the hidden radio inputs exist for the student scoring pipeline.
    try {
      const name = `sli_q${slideNumber}`;
      tfOpts.forEach((node) => {
        const v = String(node.getAttribute('data-val') || '');
        if (v !== 'true' && v !== 'false') return;
        let inp = node.querySelector('input[type="radio"]');
        if (!inp) {
          inp = document.createElement('input');
          inp.type = 'radio';
          inp.name = name;
          inp.value = v;
          inp.style.position = 'absolute';
          inp.style.opacity = '0';
          inp.style.pointerEvents = 'none';
          inp.style.width = '1px';
          inp.style.height = '1px';
          try {
            node.style.position = node.style.position || 'relative';
          } catch (_) {}
          node.appendChild(inp);
        } else {
          inp.name = name;
          inp.value = v;
        }
      });
    } catch (_) {}

    const setPickedUi = (pickedVal) => {
      tfOpts.forEach((node) => {
        try { node.setAttribute('data-picked', '0'); } catch (_) {}
      });
      const picked = tfOpts.find((n) => String(n.getAttribute('data-val') || '') === String(pickedVal));
      if (picked) {
        try { picked.setAttribute('data-picked', '1'); } catch (_) {}
      }
      if (btn) btn.disabled = false;
    };

    tfOpts.forEach((node) => {
      node.addEventListener('click', () => {
        const v = String(node.getAttribute('data-val') || '');
        if (v !== 'true' && v !== 'false') return;
        const inp = node.querySelector('input[type="radio"]');
        if (inp) {
          inp.checked = true;
          try { inp.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
        }
        setPickedUi(v);
      });
    });

    // Compact/fit heuristic (based on wrapper height)
    const applyCompact = () => {
      let h = 0;
      try { h = Math.round(wrapper.getBoundingClientRect().height || 0); } catch (_) {}
      try { tfWrap.classList.remove('sli-tf-compact1', 'sli-tf-compact2'); } catch (_) {}
      if (h > 0 && h < 170) {
        try { tfWrap.classList.add('sli-tf-compact2'); } catch (_) {}
      } else if (h > 0 && h < 220) {
        try { tfWrap.classList.add('sli-tf-compact1'); } catch (_) {}
      }

      // Avoid inner scrollbars when not needed.
      try {
        const hasOverflow = (main.scrollHeight - main.clientHeight) > 2;
        main.style.overflow = hasOverflow ? 'auto' : 'hidden';
      } catch (_) {}

      // If the host is too tight, let it scroll rather than overlap.
      try {
        if (tfLayout && btn) {
          const boxH = Math.round(wrapper.getBoundingClientRect().height || 0);
          const tfH = Math.round(tfLayout.getBoundingClientRect().height || 0);
          const actions = root.querySelector('.sli-tf-actions');
          const actH = actions ? Math.round(actions.getBoundingClientRect().height || 0) : 0;
          if (boxH > 0 && tfH > 0 && actH > 0 && boxH < (tfH + actH + 24)) {
            main.style.overflow = 'auto';
          }
        }
      } catch (_) {}
    };

    requestAnimationFrame(() => requestAnimationFrame(applyCompact));
  };

  MOD.mountTeacher = function mountTeacher(wrapper, opts) {
    MOD.ensureStyles();
    const slideNumber = Number(opts && opts.slideNumber);
    if (!Number.isFinite(slideNumber)) return;
    MOD.applyWrapperFixes(wrapper);

    const root = (opts && opts.root && opts.root.nodeType === 1) ? opts.root : wrapper;
    if (!root) return;

    const tfWrap = wrapper.querySelector('.sli-tf-wrap') || wrapper;
    const old = (tfWrap && tfWrap.querySelector) ? tfWrap.querySelector('.sli-tf-teacher-reveal') : null;
    if (old) old.remove();

    const actions = document.createElement('div');
    actions.className = 'sli-tf-actions sli-tf-teacher-reveal';

    const btnRow = document.createElement('div');
    btnRow.className = 'sli-tf-btnrow';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Xem đáp án';
    btn.className = 'sli-tf-btn';

    btn.addEventListener('click', () => {
      try {
        if (typeof opts.onReveal === 'function') opts.onReveal(slideNumber);
      } catch (_) {}
    });

    btnRow.appendChild(btn);
    actions.appendChild(btnRow);
    tfWrap.appendChild(actions);

    // Optional visual-only click highlight for teacher.
    try {
      const nodes = Array.from(wrapper.querySelectorAll('.sli-tf-opt'));
      nodes.forEach(n => {
        try { n.style.cursor = 'pointer'; } catch (_) {}
        n.addEventListener('click', (e) => {
          try { e.preventDefault(); } catch (_) {}
          try { e.stopPropagation(); } catch (_) {}
          nodes.forEach(x => {
            try {
              x.style.border = '2px solid rgba(15,23,42,0.18)';
              x.style.background = 'rgba(255,255,255,0.70)';
            } catch (_) {}
          });
          try {
            n.style.border = '2px solid rgba(15,23,42,0.18)';
            n.style.background = 'rgba(15,23,42,0.06)';
          } catch (_) {}
        });
      });
    } catch (_) {}
  };

  window.TrueFalseForm = MOD;
})();
