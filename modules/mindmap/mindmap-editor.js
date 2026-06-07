(function () {
  const ZWS = '\u200b';

  let didReceiveInit = false;
  let readyTimer = 0;

  function setOutlineOpen(open) {
    // Outline is always visible in the new top/bottom layout.
    void open;
  }

  // Keep outline visible by default.
  try { setOutlineOpen(true); } catch {}
  function clamp(n, a, b) {
    const x = Number(n);
    if (!Number.isFinite(x)) return a;
    return Math.max(a, Math.min(b, x));
  }

  function stripBulletPrefix(lineText) {
    const s = String(lineText || '');
    // Remove common list markers: -, *, •, 1., 1)
    return s.replace(/^\s*(?:[-*•]+\s+|\d+[\.)]\s+)/, '');
  }

  function detectIndentLevel(rawLine) {
    const line = String(rawLine || '');
    let i = 0;
    let tabs = 0;
    let spaces = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '\t') {
        tabs += 1;
        i += 1;
        continue;
      }
      if (ch === ' ') {
        spaces += 1;
        i += 1;
        continue;
      }
      break;
    }
    // Each tab is 1 level; spaces are grouped by 4 (common editor convention)
    return tabs + Math.floor(spaces / 4);
  }

  function trimIndent(rawLine) {
    const line = String(rawLine || '');
    return line.replace(/^[\t ]+/, '');
  }

  function normalizeNode(node) {
    if (typeof node === 'string') {
      const raw = String(node || '');
      const noZws = raw.replace(/\u200b/g, '');
      const trimmed = noZws.trim();
      const text = trimmed || (raw.includes(ZWS) ? ZWS : '');
      return { text, children: [] };
    }
    const n0 = node && typeof node === 'object' ? node : {};
    const raw = String(n0.text || '');
    const noZws = raw.replace(/\u200b/g, '');
    const trimmed = noZws.trim();
    const text = trimmed || (raw.includes(ZWS) ? ZWS : '');
    const children0 = Array.isArray(n0.children) ? n0.children : [];
    const children = children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length));
    const manualDy = Number.isFinite(n0.manualDy) ? Number(n0.manualDy) : undefined;
    const box0 = (n0.box && typeof n0.box === 'object') ? n0.box : null;
    const bw = box0 && Number.isFinite(box0.w) ? Number(box0.w) : undefined;
    const bh = box0 && Number.isFinite(box0.h) ? Number(box0.h) : undefined;
    const box = (bw != null || bh != null) ? { ...(bw != null ? { w: bw } : {}), ...(bh != null ? { h: bh } : {}) } : undefined;

    const out = { text, children };
    if (manualDy != null) out.manualDy = manualDy;
    if (box) out.box = box;
    return out;
  }

  function normalizeMindmap(mindmap) {
    const mm0 = mindmap && typeof mindmap === 'object' ? mindmap : {};
    const center = String(mm0.center ?? mm0.centerText ?? '').trim();
    const lm = String(mm0.layout || '').toLowerCase();
    const layout = (lm === 'right' || lm === 'line') ? lm : 'balanced';
    const edgeBend = (mm0.edgeBend && typeof mm0.edgeBend === 'object') ? mm0.edgeBend : undefined;
    const view0 = (mm0.view && typeof mm0.view === 'object') ? mm0.view : null;
    const panX = view0 && Number.isFinite(Number(view0.panX)) ? Number(view0.panX) : undefined;
    const panY = view0 && Number.isFinite(Number(view0.panY)) ? Number(view0.panY) : undefined;
    const zoom = view0 && Number.isFinite(Number(view0.zoom)) ? Math.max(0.35, Math.min(3.0, Number(view0.zoom))) : undefined;
    const branches0 = Array.isArray(mm0.branches) ? mm0.branches : [];
    const branches = branches0
      .map((b) => {
        const side = String((b && b.side) || 'right').toLowerCase() === 'left' ? 'left' : 'right';
        const text = String((b && b.text) || '').trim();
        const children0 = Array.isArray(b && b.children) ? b.children : [];
        const children = children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length));
        const manualDy = Number.isFinite(b && b.manualDy) ? Number(b.manualDy) : undefined;
        return manualDy != null ? { side, text, children, manualDy } : { side, text, children };
      })
      .filter((b) => b.text || (b.children && b.children.length));

    const rawList = typeof mm0.rawList === 'string' ? mm0.rawList : undefined;
    const base = rawList != null ? { center, branches, rawList, layout } : { center, branches, layout };
    if (edgeBend) base.edgeBend = edgeBend;
    if (panX != null || panY != null || zoom != null) {
      base.view = {
        ...(panX != null ? { panX } : {}),
        ...(panY != null ? { panY } : {}),
        ...(zoom != null ? { zoom } : {})
      };
    }
    return base;
  }

  function parseOutlineToMindmap(outlineText) {
    const text = String(outlineText || '').replace(/\r\n/g, '\n');
    const lines = text.split('\n');

    const items = [];
    for (const rawLine of lines) {
      const trimmed = trimIndent(rawLine);
      const content0 = stripBulletPrefix(trimmed).trimEnd();
      // Support multiline: users type \n to represent a newline within a node.
      const raw = String(content0 || '').replace(/\\n/g, '\n');
      const rawNoZws = raw.replace(/\u200b/g, '');
      const content = rawNoZws.trim() || (raw.includes(ZWS) ? ZWS : '');
      if (!content) continue;
      // Ignore a common caret marker users sometimes type
      if (/^\|+$/.test(content)) continue;
      const level = detectIndentLevel(rawLine);
      items.push({ level: clamp(level, 0, 50), text: content });
    }

    if (items.length === 0) return { center: '', branches: [], rawList: text };

    const centerItem = items[0];
    const center = centerItem.text;

    // Build a tree from remaining items
    const root = { level: -1, node: { text: '__root__', children: [] } };
    const stack = [root];

    const remaining = items.slice(1);
    for (const it of remaining) {
      // Ensure stack top has level < current
      while (stack.length > 1 && stack[stack.length - 1].level >= it.level) stack.pop();
      const parent = stack[stack.length - 1];

      const node = { text: it.text, children: [] };
      parent.node.children.push(node);
      stack.push({ level: it.level, node });
    }

    // Root's children are top-level branches (depth 0 relative to outline after center)
    const topLevel = root.node.children || [];
    const branches = topLevel.map((n, idx) => {
      let side = (idx % 2 === 0) ? 'right' : 'left';
      let text0 = String(n.text || '').trim();
      const m = text0.match(/^\s*([RrLl])\s*:\s*(.+)$/);
      if (m) {
        side = (m[1].toLowerCase() === 'l') ? 'left' : 'right';
        text0 = String(m[2] || '').trim();
      }
      return {
        side,
        text: text0,
        children: (n.children || []).map(normalizeNode)
      };
    }).filter((b) => b.text || (b.children && b.children.length));

    return normalizeMindmap({ center, branches, rawList: text });
  }

  function mindmapToOutline(mm) {
    const safe = normalizeMindmap(mm);
    const lines = [];
    if (safe.center) lines.push(safe.center);
    const branches = Array.isArray(safe.branches) ? safe.branches : [];

    const toSingleLine = (s) => String(s || '').replace(/\n/g, '\\n').trim();

    const walk = (node, depth) => {
      const indent = '\t'.repeat(depth);
      lines.push(indent + toSingleLine(node.text || ''));
      const children = Array.isArray(node.children) ? node.children : [];
      children.forEach((c) => walk(c, depth + 1));
    };

    branches.forEach((b) => {
      const prefix = b.side === 'left' ? 'L: ' : 'R: ';
      const bNode = { text: prefix + toSingleLine(b.text || ''), children: Array.isArray(b.children) ? b.children : [] };
      walk(bNode, 1);
    });

    // Avoid trimming away invisible placeholder lines (ZWS)
    const joined = lines.join('\n');
    const cleaned = joined.replace(/^\n+|\n+$/g, '');
    return cleaned + (lines.length ? '\n' : '');
  }

  function isPrefixPath(prefix, full) {
    if (!Array.isArray(prefix) || !Array.isArray(full)) return false;
    if (prefix.length === 0 || prefix.length > full.length) return false;
    for (let i = 0; i < prefix.length; i++) {
      if (prefix[i] !== full[i]) return false;
    }
    return true;
  }

  function moveSubtreeInMindmap(mm, srcPath, dstPath) {
    // Move node at srcPath to become the last child of dstPath.
    // Restriction: keep within the same top-level branch (same side).
    const safe = normalizeMindmap(mm);
    if (!Array.isArray(srcPath) || srcPath.length < 2) return null;
    if (!Array.isArray(dstPath) || dstPath.length < 1) return null;
    const sb = srcPath[0];
    const db = dstPath[0];
    if (!Number.isFinite(sb) || !Number.isFinite(db)) return null;
    if (!safe.branches || sb < 0 || sb >= safe.branches.length) return null;
    if (db < 0 || db >= safe.branches.length) return null;
    if (sb !== db) return null;
    if (isPrefixPath(srcPath, dstPath)) return null;

    // Source container
    let srcContainer = safe.branches[sb].children;
    if (!Array.isArray(srcContainer)) srcContainer = safe.branches[sb].children = [];
    for (let i = 1; i < srcPath.length - 1; i++) {
      const idx = srcPath[i];
      if (!Number.isFinite(idx) || idx < 0 || idx >= srcContainer.length) return null;
      const n = srcContainer[idx];
      if (!n || typeof n !== 'object') return null;
      if (!Array.isArray(n.children)) n.children = [];
      srcContainer = n.children;
    }
    const srcIndex = srcPath[srcPath.length - 1];
    if (!Number.isFinite(srcIndex) || srcIndex < 0 || srcIndex >= srcContainer.length) return null;
    const [moved] = srcContainer.splice(srcIndex, 1);
    if (!moved) return null;

    // Destination container
    let dstContainer;
    if (dstPath.length === 1) {
      dstContainer = safe.branches[db].children;
      if (!Array.isArray(dstContainer)) dstContainer = safe.branches[db].children = [];
    } else {
      dstContainer = safe.branches[db].children;
      if (!Array.isArray(dstContainer)) dstContainer = safe.branches[db].children = [];
      let node = null;
      for (let i = 1; i < dstPath.length; i++) {
        const idx = dstPath[i];
        if (!Number.isFinite(idx) || idx < 0 || idx >= dstContainer.length) return null;
        node = dstContainer[idx];
        if (!node || typeof node !== 'object') return null;
        if (!Array.isArray(node.children)) node.children = [];
        dstContainer = node.children;
      }
    }

    dstContainer.push(moved);
    return safe;
  }

  function setStatus(text) {
    const el = document.getElementById('status');
    if (el) el.textContent = text;
  }

  let currentSlideIndex = null;
  let mmState = { center: '', branches: [], rawList: '' };
  let layoutState = { branchDy: {}, nodeBox: {}, nodeDy: {}, edgeBend: {}, view: {}, layout: 'right' };

  function applyLayoutToMindmap(mm) {
    const safe = normalizeMindmap(mm);
    const lm = String((layoutState && layoutState.layout) || '').toLowerCase();
    safe.layout = (lm === 'right' || lm === 'line') ? lm : 'balanced';
    const branches = Array.isArray(safe.branches) ? safe.branches : [];
    for (let i = 0; i < branches.length; i++) {
      const dy = layoutState && layoutState.branchDy ? layoutState.branchDy[String(i)] : undefined;
      if (Number.isFinite(dy)) branches[i].manualDy = Number(dy);
    }

    // Apply per-node box sizes by path string
    const map = layoutState && layoutState.nodeBox ? layoutState.nodeBox : {};
    const dyMap = layoutState && layoutState.nodeDy ? layoutState.nodeDy : {};
    const walk = (node, path) => {
      const key = path.join(',');
      const bx = map[key];
      if (bx && typeof bx === 'object') {
        const w = Number(bx.w);
        const h = Number(bx.h);
        const out = {};
        if (Number.isFinite(w)) out.w = w;
        if (Number.isFinite(h)) out.h = h;
        node.box = out;
      }

      const ndy = dyMap[key];
      if (Number.isFinite(ndy)) node.manualDy = Number(ndy);

      const children = Array.isArray(node.children) ? node.children : [];
      for (let i = 0; i < children.length; i++) {
        walk(children[i], path.concat([i]));
      }
    };

    for (let bi = 0; bi < branches.length; bi++) {
      const ch = Array.isArray(branches[bi].children) ? branches[bi].children : [];
      for (let ci = 0; ci < ch.length; ci++) walk(ch[ci], [bi, ci]);
    }

    // Edge bending control points
    if (layoutState && layoutState.edgeBend && typeof layoutState.edgeBend === 'object') {
      const keys = Object.keys(layoutState.edgeBend);
      if (keys.length) safe.edgeBend = layoutState.edgeBend;
    }

    // Persisted viewport (pan/zoom)
    if (layoutState && layoutState.view && typeof layoutState.view === 'object') {
      const v0 = layoutState.view;
      const panX = Number.isFinite(Number(v0.panX)) ? Number(v0.panX) : undefined;
      const panY = Number.isFinite(Number(v0.panY)) ? Number(v0.panY) : undefined;
      const zoom = Number.isFinite(Number(v0.zoom)) ? Math.max(0.35, Math.min(3.0, Number(v0.zoom))) : undefined;
      if (panX != null || panY != null || zoom != null) {
        safe.view = {
          ...(panX != null ? { panX } : {}),
          ...(panY != null ? { panY } : {}),
          ...(zoom != null ? { zoom } : {})
        };
      }
    }

    safe.branches = branches;
    return safe;
  }

  function updateNodeTextAtPath(rawText, path, nextText) {
    const idx = buildTreeIndexFromLines(rawText);
    if (!idx) return { text: rawText, caret: null };
    const safePath = (path || []).map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0);
    if (!safePath.length) return { text: rawText, caret: null };
    const node = getNodeByPath(idx, safePath);
    if (!node) return { text: rawText, caret: null };

    const lines = idx.lines.slice();
    const line = String(lines[node.lineIndex] || '');
    const indentPrefix = (line.match(/^[\t ]+/) || [''])[0];
    const content = String(line.slice(indentPrefix.length) || '').trimEnd();

    const escaped = String(nextText || '').trim().replace(/\n/g, '\\n');
    if (!escaped) return { text: rawText, caret: null };

    // Preserve L:/R: prefix for branch root lines
    let nextLine;
    if (safePath.length === 1) {
      const m = content.match(/^\s*([RrLl])\s*:\s*(.*)$/);
      if (m) {
        const prefix = (m[1].toLowerCase() === 'l') ? 'L: ' : 'R: ';
        nextLine = indentPrefix + prefix + escaped;
      } else {
        nextLine = indentPrefix + escaped;
      }
    } else {
      nextLine = indentPrefix + escaped;
    }

    lines[node.lineIndex] = nextLine;
    const nextAll = lines.join('\n');
    let caret = 0;
    for (let i = 0; i < node.lineIndex; i++) caret += lines[i].length + 1;
    caret += nextLine.length;
    return { text: nextAll, caret };
  }

  function updateCenterTextInOutline(rawText, nextText) {
    const escaped = String(nextText || '').trim().replace(/\n/g, '\\n');
    if (!escaped) return { text: rawText, caret: null };

    const lines = String(rawText || '').split(/\r?\n/);
    let lineIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (String(lines[i] || '').trim().length) {
        lineIndex = i;
        break;
      }
    }

    if (lineIndex === -1) {
      // No existing content: insert title as first line.
      const outLines = [escaped];
      if (lines.length) outLines.push(...lines);
      const nextAll = outLines.join('\n');
      return { text: nextAll, caret: escaped.length };
    }

    const line = String(lines[lineIndex] || '');
    const indentPrefix = (line.match(/^[\t ]+/) || [''])[0];
    const nextLine = indentPrefix + escaped;
    lines[lineIndex] = nextLine;
    const nextAll = lines.join('\n');
    let caret = 0;
    for (let i = 0; i < lineIndex; i++) caret += lines[i].length + 1;
    caret += nextLine.length;
    return { text: nextAll, caret };
  }

  function deleteNodeAtPath(rawText, path) {
    const idx = buildTreeIndexFromLines(rawText);
    if (!idx) return { text: rawText, caret: null };
    const safePath = (path || []).map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0);
    if (!safePath.length) return { text: rawText, caret: null };
    const node = getNodeByPath(idx, safePath);
    if (!node) return { text: rawText, caret: null };

    const lines = idx.lines.slice();
    const start = node.lineIndex;
    if (!Number.isFinite(start) || start < 0 || start >= lines.length) return { text: rawText, caret: null };

    const parentLevel = node.level;
    let end = start;
    for (let j = start + 1; j < lines.length; j++) {
      const ln = String(lines[j] || '');
      if (!ln.trim().length) { end = j; continue; }
      const lvl = clamp(detectIndentLevel(ln), 0, 50);
      if (lvl <= parentLevel) break;
      end = j;
    }

    lines.splice(start, end - start + 1);

    // Cleanup: remove leading blank lines after center if any.
    const nextAll = lines.join('\n');
    let caret = 0;
    for (let i = 0; i < Math.min(start, lines.length); i++) caret += lines[i].length + 1;
    caret = Math.max(0, Math.min(nextAll.length, caret));
    return { text: nextAll, caret };
  }

  function getOutlineEl() {
    return document.getElementById('outline');
  }

  function getPreviewFrame() {
    return document.getElementById('previewFrame');
  }

  function computeTotalSteps(mm) {
    const branches = Array.isArray(mm && mm.branches) ? mm.branches : [];
    return branches.length;
  }

  function pushToParent() {
    try {
      window.parent && window.parent.postMessage(
        { type: 'mindmap:update', slideIndex: currentSlideIndex, mindmap: mmState },
        '*'
      );
      setStatus('Đã gửi dữ liệu');
    } catch {
      setStatus('Gửi thất bại');
    }
  }

  function renderPreview() {
    const frame = getPreviewFrame();
    if (!frame || !frame.contentWindow) return;
    const total = computeTotalSteps(mmState);
    try {
      frame.contentWindow.postMessage(
        { type: 'mindmap:present', mindmap: mmState, step: total, mode: 'editor', rootAlign: 'left' },
        '*'
      );
    } catch {}
  }

  function refreshFromOutline({ push } = { push: true }) {
    const outlineEl = getOutlineEl();
    const raw = outlineEl ? String(outlineEl.value || '') : '';
    const parsed = parseOutlineToMindmap(raw);
    if (layoutState && layoutState.layout) parsed.layout = layoutState.layout;
    mmState = applyLayoutToMindmap(parsed);
    renderPreview();
    if (push) pushToParent();
  }

  let inputTimer = null;
  function scheduleRefresh() {
    if (inputTimer) window.clearTimeout(inputTimer);
    inputTimer = window.setTimeout(() => {
      refreshFromOutline({ push: true });
    }, 180);
  }

  function wrapSelectionWith(textarea, left, right) {
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;
    if (start == null || end == null) return;

    const selected = value.slice(start, end);
    const next = value.slice(0, start) + left + selected + right + value.slice(end);
    textarea.value = next;
    textarea.focus();
    textarea.selectionStart = start + left.length;
    textarea.selectionEnd = end + left.length;
    scheduleRefresh();
  }

  function getSelectedLineRange(textarea) {
    const value = String(textarea.value || '');
    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;

    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    return { lineStart, lineEnd };
  }

  function setTopLevelBranchSide(textarea, side) {
    const ta = textarea || getOutlineEl();
    if (!ta) return;

    const value = String(ta.value || '');
    const pos = ta.selectionStart ?? 0;
    const lineStart = value.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
    const nextNl = value.indexOf('\n', pos);
    const lineEnd = nextNl === -1 ? value.length : nextNl;
    const line = value.slice(lineStart, lineEnd);

    const indentMatch = line.match(/^[\t ]+/);
    const indent = indentMatch ? indentMatch[0] : '';
    const lvl = clamp(detectIndentLevel(line), 0, 50);

    // Only apply to top-level branches (indent level 1 under center)
    if (lvl !== 1) {
      setStatus('Chọn dòng nhánh cấp 1 để đặt Trái/Phải');
      return;
    }

    const prefix = (String(side || '').toLowerCase() === 'left') ? 'L: ' : 'R: ';
    const rawContent = String(line.slice(indent.length) || '');
    const cleaned = rawContent.replace(/^\s*([RrLl])\s*:\s*/, '');
    const nextLine = indent + prefix + cleaned.trimStart();

    const nextValue = value.slice(0, lineStart) + nextLine + value.slice(lineEnd);
    const delta = nextLine.length - line.length;
    const nextPos = clamp((pos + delta), lineStart, lineStart + nextLine.length);
    ta.value = nextValue;
    ta.focus();
    ta.selectionStart = nextPos;
    ta.selectionEnd = nextPos;
    scheduleRefresh();
  }

  function indentSelection(textarea) {
    if (!textarea) return;
    const value = String(textarea.value || '');
    const { lineStart, lineEnd } = getSelectedLineRange(textarea);
    const before = value.slice(0, lineStart);
    const block = value.slice(lineStart, lineEnd);
    const after = value.slice(lineEnd);
    const indented = block.split('\n').map((ln) => ('\t' + ln)).join('\n');
    textarea.value = before + indented + after;
    // keep selection roughly
    textarea.selectionStart = (textarea.selectionStart || 0) + 1;
    textarea.selectionEnd = (textarea.selectionEnd || 0) + 1;
    scheduleRefresh();
  }

  function outdentSelection(textarea) {
    if (!textarea) return;
    const value = String(textarea.value || '');
    const { lineStart, lineEnd } = getSelectedLineRange(textarea);
    const before = value.slice(0, lineStart);
    const block = value.slice(lineStart, lineEnd);
    const after = value.slice(lineEnd);

    const lines = block.split('\n');
    let removed = 0;
    const outdented = lines.map((ln) => {
      if (ln.startsWith('\t')) { removed += 1; return ln.slice(1); }
      if (ln.startsWith('    ')) { removed += 1; return ln.slice(4); }
      if (ln.startsWith('  ')) { removed += 1; return ln.slice(2); }
      if (ln.startsWith(' ')) { removed += 1; return ln.slice(1); }
      return ln;
    }).join('\n');

    textarea.value = before + outdented + after;
    textarea.selectionStart = Math.max(lineStart, (textarea.selectionStart || 0) - removed);
    textarea.selectionEnd = Math.max(lineStart, (textarea.selectionEnd || 0) - removed);
    scheduleRefresh();
  }

  function reduceIndentPrefix(prefix) {
    const s = String(prefix || '');
    if (!s) return '';
    if (s.endsWith('\t')) return s.slice(0, -1);
    if (s.endsWith('    ')) return s.slice(0, -4);
    if (s.endsWith('  ')) return s.slice(0, -2);
    if (s.endsWith(' ')) return s.slice(0, -1);
    // Fallback: remove one char
    return s.slice(0, -1);
  }

  function handleEnterIndent(textarea) {
    if (!textarea) return;
    const value = String(textarea.value || '');
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? start;

    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nextNl = value.indexOf('\n', start);
    const lineEnd = nextNl === -1 ? value.length : nextNl;
    const line = value.slice(lineStart, lineEnd);

    const m = line.match(/^[\t ]+/);
    const indent = m ? m[0] : '';
    const content = String(line.slice(indent.length) || '').trim();

    // If line is empty (only indentation), Enter should act like Backspace:
    // remove one indent level on the same line (no newline).
    if (!content && indent) {
      const reduced = reduceIndentPrefix(indent);
      const newLine = reduced + line.slice(indent.length);
      const nextValue = value.slice(0, lineStart) + newLine + value.slice(lineEnd);
      textarea.value = nextValue;
      const pos = lineStart + reduced.length;
      textarea.selectionStart = pos;
      textarea.selectionEnd = pos;
      scheduleRefresh();
      return;
    }

    const nextIndent = indent;
    const insert = `\n${nextIndent}`;

    textarea.value = value.slice(0, start) + insert + value.slice(end);
    const pos = start + insert.length;
    textarea.selectionStart = pos;
    textarea.selectionEnd = pos;
    scheduleRefresh();
  }
  document.getElementById('btnPing')?.addEventListener('click', () => {
    try {
      window.parent && window.parent.postMessage({ type: 'mindmap:editorPing' }, '*');
      setStatus('Đã ping trang cha');
    } catch {
      setStatus('Ping thất bại');
    }
  });

  document.getElementById('btnIndent')?.addEventListener('click', () => indentSelection(getOutlineEl()));
  document.getElementById('btnOutdent')?.addEventListener('click', () => outdentSelection(getOutlineEl()));
  document.getElementById('btnSideRight')?.addEventListener('click', () => setTopLevelBranchSide(getOutlineEl(), 'right'));
  document.getElementById('btnSideLeft')?.addEventListener('click', () => setTopLevelBranchSide(getOutlineEl(), 'left'));

  // Keyboard: Tab / Shift+Tab like Word
  getOutlineEl()?.addEventListener('keydown', (e) => {
    if (!e) return;

    // Basic editing shortcuts
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = String(e.key || '').toLowerCase();
      // Let native undo/redo/cut/copy/paste/select-all work.
      if (k === 'b') {
        e.preventDefault();
        wrapSelectionWith(getOutlineEl(), '**', '**');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        wrapSelectionWith(getOutlineEl(), '*', '*');
        return;
      }
      if (k === 'u') {
        e.preventDefault();
        wrapSelectionWith(getOutlineEl(), '__', '__');
        return;
      }
      // Do not block other shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+A, ...)
    }

    if (e.key === 'Tab') {
      e.preventDefault();

      const ta = getOutlineEl();
      if (!ta) return;

      if (e.shiftKey) {
        outdentSelection(ta);
        return;
      }

      // If cursor is on an empty line, allow creating a child indent relative to the previous non-empty line.
      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? start;
      const collapsed = start === end;
      if (collapsed) {
        const value = String(ta.value || '');
        const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
        const nextNl = value.indexOf('\n', start);
        const lineEnd = nextNl === -1 ? value.length : nextNl;
        const line = value.slice(lineStart, lineEnd);
        const isWhitespaceOnly = /^\s*$/.test(line);
        if (isWhitespaceOnly) {
          const currentIndentMatch = line.match(/^[\t ]+/);
          const currentIndent = currentIndentMatch ? currentIndentMatch[0] : '';

          // Find previous non-empty line's indent
          let prevIndent = '';
          let scanPos = Math.max(0, lineStart - 2);
          while (scanPos >= 0) {
            const prevLineStart = value.lastIndexOf('\n', scanPos) + 1;
            const prevLineEndIdx = value.indexOf('\n', prevLineStart);
            const prevLineEnd = prevLineEndIdx === -1 ? value.length : prevLineEndIdx;
            const prevLine = value.slice(prevLineStart, prevLineEnd);
            if (prevLine.trim().length) {
              const m = prevLine.match(/^[\t ]+/);
              prevIndent = m ? m[0] : '';
              break;
            }
            if (prevLineStart <= 0) break;
            scanPos = prevLineStart - 2;
          }

          const base = currentIndent.length ? currentIndent : prevIndent;
          const nextIndent = base + '\t';
          const nextLine = nextIndent + line.slice(currentIndent.length);
          ta.value = value.slice(0, lineStart) + nextLine + value.slice(lineEnd);
          const pos = lineStart + nextIndent.length;
          ta.selectionStart = pos;
          ta.selectionEnd = pos;
          scheduleRefresh();
          return;
        }
      }

      // Default: indent current line/selection
      indentSelection(ta);
    }

    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      handleEnterIndent(getOutlineEl());
    }
  });

  getOutlineEl()?.addEventListener('input', () => {
    scheduleRefresh();
  });

  window.addEventListener('message', (ev) => {
    const data = ev && ev.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'mindmap:layout') {
      const lm = String(data.layout || '').toLowerCase();
      const v = (lm === 'right' || lm === 'line') ? lm : 'balanced';
      layoutState.layout = v;
      mmState = applyLayoutToMindmap(mmState);
      renderPreview();
      pushToParent();
      return;
    }

    if (data.type === 'mindmap:edit') {
      const op = String(data.op || '');
      const text = String(data.text || '').trim();
      const path = Array.isArray(data.path) ? data.path : [];
      if (op === 'addChild' && text && path.length) {
        const outlineEl = getOutlineEl();
        if (!outlineEl) return;

        const rawText = String(outlineEl.value || '');
        const updated = insertChildAtPath(rawText, path, text);
        if (updated && typeof updated.text === 'string' && updated.text !== rawText) {
          outlineEl.value = updated.text;
          if (Number.isFinite(updated.caret)) {
            outlineEl.selectionStart = updated.caret;
            outlineEl.selectionEnd = updated.caret;
          }
          refreshFromOutline({ push: true });
        }
      }
      if (op === 'moveSubtree') {
        const srcPath = Array.isArray(data.srcPath) ? data.srcPath : [];
        const dstPath = Array.isArray(data.dstPath) ? data.dstPath : [];
        const outlineEl = getOutlineEl();
        if (!outlineEl) return;

        const rawText = String(outlineEl.value || '');
        const base = applyLayoutToMindmap(parseOutlineToMindmap(rawText));
        const moved = moveSubtreeInMindmap(base, srcPath, dstPath);
        if (moved) {
          outlineEl.value = mindmapToOutline(moved);
          refreshFromOutline({ push: true });
        }
      }
      if (op === 'setNodeText') {
        const outlineEl = getOutlineEl();
        if (!outlineEl) return;
        const rawText = String(outlineEl.value || '');
        const updated = updateNodeTextAtPath(rawText, path, text);
        if (updated && typeof updated.text === 'string' && updated.text !== rawText) {
          outlineEl.value = updated.text;
          if (Number.isFinite(updated.caret)) {
            outlineEl.selectionStart = updated.caret;
            outlineEl.selectionEnd = updated.caret;
          }
          refreshFromOutline({ push: true });
        }
      }
      if (op === 'setCenterText') {
        const outlineEl = getOutlineEl();
        if (!outlineEl) return;
        const rawText = String(outlineEl.value || '');
        const updated = updateCenterTextInOutline(rawText, text);
        if (updated && typeof updated.text === 'string' && updated.text !== rawText) {
          outlineEl.value = updated.text;
          if (Number.isFinite(updated.caret)) {
            outlineEl.selectionStart = updated.caret;
            outlineEl.selectionEnd = updated.caret;
          }
          refreshFromOutline({ push: true });
        }
      }
      if (op === 'deleteNode') {
        const outlineEl = getOutlineEl();
        if (!outlineEl) return;
        const rawText = String(outlineEl.value || '');
        const updated = deleteNodeAtPath(rawText, path);
        if (updated && typeof updated.text === 'string' && updated.text !== rawText) {
          outlineEl.value = updated.text;
          if (Number.isFinite(updated.caret)) {
            outlineEl.selectionStart = updated.caret;
            outlineEl.selectionEnd = updated.caret;
          }
          refreshFromOutline({ push: true });
        }
      }
      if (op === 'setNodeBox') {
        const p = Array.isArray(data.path) ? data.path : [];
        const key = p.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0).join(',');
        const box = data.box && typeof data.box === 'object' ? data.box : {};
        const w = Number(box.w);
        const h = Number(box.h);
        const next = {};
        if (Number.isFinite(w)) next.w = Math.max(90, Math.min(820, Math.round(w)));
        if (Number.isFinite(h)) next.h = Math.max(24, Math.min(420, Math.round(h)));
        if (key) {
          layoutState.nodeBox[key] = next;
          mmState = applyLayoutToMindmap(mmState);
          renderPreview();
          pushToParent();
        }
      }
      if (op === 'setNodeDy') {
        const p = Array.isArray(data.path) ? data.path : [];
        const key = p.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0).join(',');
        const dy = Number(data.manualDy);
        if (key && Number.isFinite(dy)) {
          layoutState.nodeDy[key] = dy;
          mmState = applyLayoutToMindmap(mmState);
          renderPreview();
          pushToParent();
        }
      }
      if (op === 'setEdgeBend') {
        const key = String((data && data.key) || '').trim();
        const bend = (data && data.bend && typeof data.bend === 'object') ? data.bend : null;
        if (key && bend) {
          layoutState.edgeBend[key] = bend;
          mmState = applyLayoutToMindmap(mmState);
          renderPreview();
          pushToParent();
        }
      }
      if (op === 'setBranchDy') {
        const bi = Number(data.branchIndex);
        const dy = Number(data.manualDy);
        if (Number.isFinite(bi) && bi >= 0 && Number.isFinite(dy)) {
          layoutState.branchDy[String(bi)] = dy;
          // Apply without touching outline text
          mmState = applyLayoutToMindmap(mmState);
          renderPreview();
          pushToParent();
        }
      }

      if (op === 'setView') {
        const v0 = (data.view && typeof data.view === 'object') ? data.view : {};
        const panX = Number(v0.panX);
        const panY = Number(v0.panY);
        const zoom = Number(v0.zoom);
        layoutState.view = {
          ...(Number.isFinite(panX) ? { panX } : {}),
          ...(Number.isFinite(panY) ? { panY } : {}),
          ...(Number.isFinite(zoom) ? { zoom: Math.max(0.35, Math.min(3.0, zoom)) } : {})
        };
        mmState = applyLayoutToMindmap(mmState);
        renderPreview();
        pushToParent();
      }
      return;
    }

    if (data.type === 'mindmap:init') {
      didReceiveInit = true;
      if (readyTimer) {
        try { clearInterval(readyTimer); } catch {}
        readyTimer = 0;
      }
      currentSlideIndex = data.slideIndex != null ? data.slideIndex : null;
      const incoming = normalizeMindmap(data.mindmap);

      // Ensure the outline text is persisted (rawList) even if the slide was created
      // from an older schema that didn't store rawList.
      if (!(typeof incoming.rawList === 'string' && incoming.rawList.trim())) {
        try {
          incoming.rawList = mindmapToOutline(incoming);
        } catch {
          incoming.rawList = '';
        }
      }
      // Capture existing layout metadata
      layoutState = { branchDy: {}, nodeBox: {}, nodeDy: {}, edgeBend: {}, view: {}, layout: incoming.layout || 'right' };
      if (incoming && incoming.edgeBend && typeof incoming.edgeBend === 'object') {
        layoutState.edgeBend = incoming.edgeBend;
      }
      if (incoming && incoming.view && typeof incoming.view === 'object') {
        layoutState.view = incoming.view;
      }
      if (incoming && Array.isArray(incoming.branches)) {
        incoming.branches.forEach((b, i) => {
          if (Number.isFinite(b && b.manualDy)) layoutState.branchDy[String(i)] = Number(b.manualDy);
        });

        // capture existing node box sizes + node manualDy
        const walk = (node, path) => {
          if (node && node.box && typeof node.box === 'object') {
            const bw = Number(node.box.w);
            const bh = Number(node.box.h);
            const out = {};
            if (Number.isFinite(bw)) out.w = bw;
            if (Number.isFinite(bh)) out.h = bh;
            if (Object.keys(out).length) layoutState.nodeBox[path.join(',')] = out;
          }
          if (node && Number.isFinite(node.manualDy)) {
            layoutState.nodeDy[path.join(',')] = Number(node.manualDy);
          }
          const children = Array.isArray(node.children) ? node.children : [];
          for (let i = 0; i < children.length; i++) walk(children[i], path.concat([i]));
        };
        incoming.branches.forEach((b, bi) => {
          const ch = Array.isArray(b.children) ? b.children : [];
          for (let ci = 0; ci < ch.length; ci++) walk(ch[ci], [bi, ci]);
        });
      }
      mmState = applyLayoutToMindmap(incoming);
      const outlineEl = getOutlineEl();
      if (outlineEl) {
        const rawList = typeof incoming.rawList === 'string' ? incoming.rawList : '';
        outlineEl.value = rawList && rawList.trim() ? rawList : mindmapToOutline(incoming);
      }
      renderPreview();
      setStatus('Đã nhận dữ liệu');

      // Push once so parent saves rawList without requiring the user to edit text.
      try { pushToParent(); } catch {}
      return;
    }

    if (data.type === 'mindmap:requestState') {
      refreshFromOutline({ push: true });
      pushToParent();
    }
  });

  // boot
  setStatus('Chờ trang cha gửi dữ liệu...');
  // Render empty preview quickly
  renderPreview();

  // Handshake: keep announcing readiness until we receive init.
  try {
    window.parent && window.parent.postMessage({ type: 'mindmap:editorReady' }, '*');
  } catch {}
  try {
    readyTimer = setInterval(() => {
      if (didReceiveInit) return;
      try {
        window.parent && window.parent.postMessage({ type: 'mindmap:editorReady' }, '*');
      } catch {}
    }, 600);
  } catch {}

  // Throttle handshake when tab is hidden (save CPU), restore when visible.
  try {
    document.addEventListener('visibilitychange', () => {
      if (didReceiveInit) return;
      try {
        if (readyTimer) clearInterval(readyTimer);
      } catch {}
      const hidden = String(document.visibilityState || '') !== 'visible';
      const ms = hidden ? 2000 : 600;
      try {
        readyTimer = setInterval(() => {
          if (didReceiveInit) return;
          try {
            window.parent && window.parent.postMessage({ type: 'mindmap:editorReady' }, '*');
          } catch {}
        }, ms);
      } catch {}
    });
  } catch {}

  function buildTreeIndexFromLines(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    let centerLineIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (String(lines[i] || '').trim().length) { centerLineIndex = i; break; }
    }
    if (centerLineIndex === -1) return null;

    const root = { lineIndex: -1, level: -1, children: [] };
    const stack = [root];

    for (let i = centerLineIndex + 1; i < lines.length; i++) {
      const rawLine = String(lines[i] || '');
      const trimmed = trimIndent(rawLine);
      const content0 = stripBulletPrefix(trimmed).trimEnd();
      const content = String(content0 || '').trim();
      if (!content) continue;
      if (/^\|+$/.test(content)) continue;
      const level = clamp(detectIndentLevel(rawLine), 0, 50);
      const node = { lineIndex: i, level, children: [] };
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    }

    return { lines, centerLineIndex, root };
  }

  function getNodeByPath(index, path) {
    if (!index || !index.root || !Array.isArray(path) || !path.length) return null;
    let node = index.root.children[path[0]];
    if (!node) return null;
    for (let i = 1; i < path.length; i++) {
      const idx = path[i];
      if (!node.children || idx < 0 || idx >= node.children.length) return null;
      node = node.children[idx];
      if (!node) return null;
    }
    return node;
  }

  function detectIndentUnit(prefix) {
    const s = String(prefix || '');
    if (s.includes('\t')) return '\t';
    // default to 1 tab for consistent authoring
    return '\t';
  }

  function insertChildAtPath(rawText, path, childText) {
    const idx = buildTreeIndexFromLines(rawText);
    if (!idx) return { text: rawText, caret: null };

    const safePath = path.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0);
    if (!safePath.length) return { text: rawText, caret: null };

    const node = getNodeByPath(idx, safePath);
    if (!node) return { text: rawText, caret: null };

    const lines = idx.lines.slice();
    const parentLine = String(lines[node.lineIndex] || '');
    const indentPrefix = (parentLine.match(/^[\t ]+/) || [''])[0];
    const unit = detectIndentUnit(indentPrefix);
    const childIndent = indentPrefix + unit;
    const newLine = childIndent + String(childText || '').trim();

    // Find end of parent's subtree in the raw lines.
    const parentLevel = node.level;
    let last = node.lineIndex;
    for (let j = node.lineIndex + 1; j < lines.length; j++) {
      const ln = String(lines[j] || '');
      if (!ln.trim().length) { last = j; continue; }
      const lvl = clamp(detectIndentLevel(ln), 0, 50);
      if (lvl <= parentLevel) break;
      last = j;
    }

    const insertAt = last + 1;
    lines.splice(insertAt, 0, newLine);
    const nextText = lines.join('\n');

    // Caret at end of inserted line
    let caret = 0;
    for (let i = 0; i < insertAt; i++) caret += lines[i].length + 1;
    caret += newLine.length;
    return { text: nextText, caret };
  }
})();
