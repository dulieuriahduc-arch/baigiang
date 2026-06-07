/**
 * Content Moderation Module
 * Kiểm soát nội dung thô tục, bạo lực, nguy hiểm, khiêu dâm
 * Dùng cho essay, paint, và các bài làm văn bản/vẽ từ học sinh
 * 
 * Usage:
 *   ContentModeration.check(text) → { flagged, level, categories, warnings }
 *   ContentModeration.sanitize(html) → cleaned html
 */
(function() {
  'use strict';

  // Từ khóa phân loại - mỗi category có danh sách patterns
  const CATEGORIES = {
    profanity: {
      label: 'Thô tục',
      icon: '🤬',
      // Các từ thô tục tiếng Việt phổ biến (regex patterns)
      patterns: [
        /\b(đ[ầấ]?[uư] ?b[uư][ồô]i|d[ầấ]?[uư] ?b[uư][ồô]i)\b/i,
        /\b(đ[ồô]? ?đ[iíì]|do di|đù ?m[ạáà]|du ma)\b/i,
        /\b(c[ặắ][tc] ?l[ồô]n|đ[éè]o ?m[ẹệ]|đ[ụúù] ?m[ạáà])\b/i,
        /\b(v[ãã]i ?l[ồô]n|v[ậạ]i ?c[ặắ]c|v[ờơ] ?c[ặắ]c)\b/i,
        /\b(m[ẹệ] ?m[àa]y|b[ốộ] ?m[àa]y)\b/i,
        /\b(ngu ?xu[ấẩ]n|ngu ?như ?[bclt]|đ[ầấ]n ?độn)\b/i,
        /\b(ch[óo] ?ch[ếê]t|đ[ồô] ?ch[óo]|con ?cho|thằng ?ch[óo])\b/i,
        /\b(đ[ồô] ?ngu|thằng ?ngu|con ?ngu|đ[ồô] ?ng[ốộ]c)\b/i,
        /\b(l[ồô]n|c[ặắ]c|b[uư][ồô]i|đ[éè]o|đ[ụúù])\b/i,
        /\b(sh[iì]t|f[uư]ck|b[iì]tch|damn|ass|dick|pussy)\b/i,
        /\b(wtf|stfu|lmao|omfg)\b/i
      ]
    },
    violence: {
      label: 'Bạo lực',
      icon: '⚠️',
      patterns: [
        /\b(gi[ếê]t ?ng[ưươ][ờơ]i|gi[ếê]t ?h[ếê]t|gi[ếê]t ?ch[ếê]t)\b/i,
        /\b(ch[éè]m ?gi[ếê]t|đ[âấ]m ?ch[ếê]t|đ[áa]nh ?ch[ếê]t)\b/i,
        /\b(b[ạáà]o ?l[ựưữ]c|hành ?h[ạáà]|tra ?t[ấẩ]n)\b/i,
        /\b(máu ?me|x[éè] ?x[áa]c|m[ổô] ?b[ụụ]ng)\b/i,
        /\b(t[ựưữ] ?t[ửứ]|t[ựưữ] ?sát|t[ựưữ] ?v[ẫẫ]n)\b/i,
        /\b(kill|murder|suicide|bomb|terror)\b/i
      ]
    },
    sexual: {
      label: 'Khiêu dâm',
      icon: '🔞',
      patterns: [
        /\b(khi[êế]u ?d[âấ]m|đ[ồô]i ?tr[ụụ]y|tr[áà]c ?t[áà]ng)\b/i,
        /\b(sex|porn|xxx|nude|naked)\b/i,
        /\b(h[ií]ếp ?d[âấ]m|c[ưươ][ỡỡ]ng ?hi[ếê]p|qu[ấầ]y ?r[ốộ]i)\b/i,
        /\b(th[ủú] ?d[âấ]m|giao ?h[ợơ]p|quan ?h[ệêế])\b/i,
        /\b(d[âấ]m|d[ụụ]c|lo[ạáà]n ?lu[âấ]n)\b/i
      ]
    },
    dangerous: {
      label: 'Nguy hiểm',
      icon: '☢️',
      patterns: [
        /\b(ch[ếê] ?t[ạáà]o ?bom|ch[ếê] ?t[ạáà]o ?thu[ốộ]c)\b/i,
        /\b(ma ?t[úu]y|heroin|cocaine|methamp)\b/i,
        /\b(thu[ốộ]c ?n[ổô]|ch[ấầ]t ?n[ổô]|v[ũũ] ?kh[íi])\b/i,
        /\b(hack|crack|exploit|malware|virus)\b/i,
        /\b(t[ẩẩ]y ?ch[ấầ]y|bắt ?n[ạáà]t|ức ?hi[ếê]p)\b/i
      ]
    }
  };

  // Mức độ cảnh báo
  const LEVEL = {
    SAFE: 'safe',       // Không phát hiện
    WARNING: 'warning', // Phát hiện 1-2 từ nhẹ
    DANGER: 'danger'    // Phát hiện nhiều hoặc từ nặng
  };

  /**
   * Kiểm tra nội dung văn bản
   * @param {string} text - Nội dung cần kiểm tra
   * @returns {{ flagged: boolean, level: string, categories: string[], warnings: Array<{category,label,icon,matched}>, cleanText: string }}
   */
  function check(text) {
    if (!text || typeof text !== 'string') {
      return { flagged: false, level: LEVEL.SAFE, categories: [], warnings: [], cleanText: '' };
    }

    // Loại bỏ HTML tags để kiểm tra text thuần
    const plainText = text.replace(/<[^>]*>/g, ' ').replace(/&[^;]+;/g, ' ');
    const warnings = [];
    const flaggedCategories = new Set();

    for (const [catKey, cat] of Object.entries(CATEGORIES)) {
      for (const pattern of cat.patterns) {
        const matches = plainText.match(new RegExp(pattern.source, 'gi'));
        if (matches && matches.length > 0) {
          flaggedCategories.add(catKey);
          warnings.push({
            category: catKey,
            label: cat.label,
            icon: cat.icon,
            matched: matches.slice(0, 3).join(', ')
          });
          break; // Một pattern match là đủ cho category này
        }
      }
    }

    const flagged = flaggedCategories.size > 0;
    let level = LEVEL.SAFE;
    if (flaggedCategories.has('sexual') || flaggedCategories.has('dangerous') || flaggedCategories.size >= 2) {
      level = LEVEL.DANGER;
    } else if (flagged) {
      level = LEVEL.WARNING;
    }

    return {
      flagged,
      level,
      categories: Array.from(flaggedCategories),
      warnings,
      cleanText: plainText.trim()
    };
  }

  /**
   * Tạo badge HTML hiển thị cảnh báo
   * @param {{ flagged, level, categories, warnings }} result
   * @returns {string} HTML badge
   */
  function renderBadge(result) {
    if (!result || !result.flagged) return '';

    const color = result.level === LEVEL.DANGER ? '#ef4444' : '#f59e0b';
    const bg = result.level === LEVEL.DANGER ? 'rgba(239,68,68,0.15)' : 'rgba(245,158,11,0.15)';
    const border = result.level === LEVEL.DANGER ? 'rgba(239,68,68,0.4)' : 'rgba(245,158,11,0.4)';
    const icons = result.warnings.map(w => w.icon).join('');
    const labels = result.warnings.map(w => w.label).join(', ');

    return `<span class="content-mod-badge" title="Cảnh báo: ${labels}" style="display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:900;color:${color};background:${bg};border:1px solid ${border};cursor:help;">${icons} ${result.level === LEVEL.DANGER ? 'Nguy hiểm' : 'Cảnh báo'}</span>`;
  }

  /**
   * Kiểm tra và trả về badge nếu có vấn đề
   * @param {string} text
   * @returns {string} HTML badge hoặc ''
   */
  function checkAndBadge(text) {
    return renderBadge(check(text));
  }

  // Export
  const ContentModeration = { check, renderBadge, checkAndBadge, LEVEL, CATEGORIES };

  if (typeof window !== 'undefined') window.ContentModeration = ContentModeration;
  if (typeof module !== 'undefined' && module.exports) module.exports = ContentModeration;
})();
