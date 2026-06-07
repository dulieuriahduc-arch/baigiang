/**
 * Shared Mindmap Utilities Module
 * Các hàm xử lý mindmap dùng chung giữa teacher.html và student.html
 * 
 * Sử dụng: window.SharedMindmap.normalizeMindmapData(q)
 */
(function () {
  'use strict';

  const SharedMindmap = {};

  /**
   * Chuẩn hóa dữ liệu mindmap từ question object
   * @param {Object} q - Question object chứa mindmap data
   * @returns {Object} - Normalized mindmap data
   */
  SharedMindmap.normalizeMindmapData = function normalizeMindmapData(q) {
    const mm0 = (q && typeof q === 'object' && q.mindmap && typeof q.mindmap === 'object') ? q.mindmap : {};
    const center = String(mm0.center ?? mm0.centerText ?? '').trim();
    const layout = String(mm0.layout || '').toLowerCase() === 'balanced' ? 'balanced' : 'right';
    const edgeBend = (mm0.edgeBend && typeof mm0.edgeBend === 'object') ? mm0.edgeBend : undefined;
    const branches0 = Array.isArray(mm0.branches) ? mm0.branches : [];

    const normalizeNode = (node) => {
      if (typeof node === 'string') {
        const t = String(node || '').trim();
        return { text: t, children: [] };
      }
      const n0 = node && typeof node === 'object' ? node : {};
      const text = String(n0.text || '').trim();
      const children0 = Array.isArray(n0.children) ? n0.children : [];
      const children = children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length));
      const manualDy = Number.isFinite(n0.manualDy) ? Number(n0.manualDy) : undefined;
      return manualDy != null ? { text, children, manualDy } : { text, children };
    };

    const branches = branches0.map((b) => {
      const side = String(b?.side || 'right').toLowerCase() === 'left' ? 'left' : 'right';
      const text = String(b?.text || '').trim();
      const children0 = Array.isArray(b?.children)
        ? b.children
        : String(b?.childrenText || '')
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean);
      const children = Array.isArray(children0) ? children0.map(normalizeNode).filter((x) => x.text || (x.children && x.children.length)) : [];
      const manualDy = Number.isFinite(b?.manualDy) ? Number(b.manualDy) : undefined;
      return manualDy != null ? { side, text, children, manualDy } : { side, text, children };
    }).filter(b => b.text || (b.children && b.children.length));

    const rawList = typeof mm0.rawList === 'string' ? mm0.rawList : undefined;
    const base = rawList != null ? { center, branches, rawList, layout } : { center, branches, layout };
    if (edgeBend) base.edgeBend = edgeBend;
    return base;
  };

  /**
   * Lấy thứ tự reveal các branch (right trước, left sau)
   * @param {Array} branches - Array of branches
   * @returns {Array<number>} - Array of branch indices
   */
  SharedMindmap.getMindmapRevealOrder = function getMindmapRevealOrder(branches) {
    const right = [];
    const left = [];
    (branches || []).forEach((b, idx) => {
      if (b.side === 'left') left.push(idx);
      else right.push(idx);
    });
    return [...right, ...left];
  };

  /**
   * Đếm tổng số steps để reveal toàn bộ mindmap
   * @param {Object} mm - Mindmap data
   * @returns {number} - Total steps
   */
  SharedMindmap.countMindmapNodeSteps = function countMindmapNodeSteps(mm) {
    const safe = SharedMindmap.normalizeMindmapData({ mindmap: mm });
    const branches = Array.isArray(safe && safe.branches) ? safe.branches : [];
    const order = SharedMindmap.getMindmapRevealOrder(branches);
    let total = 0;

    const walk = (node) => {
      const children = Array.isArray(node && node.children) ? node.children : [];
      for (const c of children) {
        total += 1;
        walk(c);
      }
    };

    for (const branchIdx of order) {
      const b = branches[branchIdx];
      if (!b) continue;
      total += 1;
      walk(b);
    }
    return Math.max(0, total);
  };

  // ===== EXPORT =====
  window.SharedMindmap = SharedMindmap;

  // Backward compatibility
  if (typeof window.normalizeMindmapData === 'undefined') {
    window.normalizeMindmapData = SharedMindmap.normalizeMindmapData;
  }
  if (typeof window.getMindmapRevealOrder === 'undefined') {
    window.getMindmapRevealOrder = SharedMindmap.getMindmapRevealOrder;
  }
  if (typeof window.countMindmapNodeSteps === 'undefined') {
    window.countMindmapNodeSteps = SharedMindmap.countMindmapNodeSteps;
  }

  // ===== PANEL STATE HELPERS =====
  
  /**
   * Tạo state management cho mindmap panel
   * @returns {Object} State object với các hàm helper
   */
  SharedMindmap.createPanelState = function createPanelState() {
    const sizeBySlide = {};
    const pinnedBySlide = {};
    
    return {
      sizeBySlide,
      pinnedBySlide,
      
      getPinned(slideNumber) {
        const v = pinnedBySlide[String(slideNumber)];
        return v == null ? true : !!v;
      },
      
      setPinned(slideNumber, value) {
        pinnedBySlide[String(slideNumber)] = !!value;
      },
      
      getDesiredSize(slideNumber) {
        const s = sizeBySlide[String(slideNumber)];
        if (!s) return null;
        const w = Number(s.width);
        const h = Number(s.height);
        if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
        return { w: Math.max(0, w), h: Math.max(0, h) };
      },
      
      setSize(slideNumber, width, height) {
        sizeBySlide[String(slideNumber)] = { width, height };
      }
    };
  };

})();
