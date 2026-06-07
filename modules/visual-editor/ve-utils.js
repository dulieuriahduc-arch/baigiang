/**
 * Visual Editor - Utility Functions
 * Các hàm tiện ích chung
 */
(function() {
  'use strict';

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function looksLikeHtml(text) {
    const s = String(text || '');
    return /<\s*\/?\s*(br|p|div|span|b|strong|i|em|u|ul|ol|li|h\d)\b/i.test(s);
  }

  function plainTextToHtml(text) {
    return escapeHtml(String(text || '')).replace(/\n/g, '<br>');
  }

  function formatRichForEditor(value) {
    const s = String(value || '');
    return looksLikeHtml(s) ? s : plainTextToHtml(s);
  }

  function stripHtmlToText(value) {
    const s = String(value || '');
    return s
      .replace(/<br\s*\/?\s*>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  function getTextSnippet(value, maxLen = 70) {
    const text = stripHtmlToText(value).replace(/\s+/g, ' ').trim();
    return text.length > maxLen ? text.slice(0, maxLen) + '...' : text;
  }

  function generateSlideId() {
    return 'slide_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function uid(prefix) {
    return (prefix || 'u') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function deepClone(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      console.warn('deepClone failed:', e);
      return obj;
    }
  }

  function showToast(message) {
    let toast = document.getElementById('veToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'veToast';
      toast.className = 've-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  // Export
  window.VE_Utils = {
    escapeHtml,
    looksLikeHtml,
    plainTextToHtml,
    formatRichForEditor,
    stripHtmlToText,
    getTextSnippet,
    generateSlideId,
    uid,
    deepClone,
    showToast
  };
})();
