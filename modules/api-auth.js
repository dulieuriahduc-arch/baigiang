/* API Authentication Helper
 * Tự động thêm teacher token vào các API request
 */
(function() {
  'use strict';
  
  // Lấy token từ localStorage hoặc sessionStorage
  function getTeacherToken() {
    try {
      // Thử sessionStorage trước (phiên hiện tại)
      const session = sessionStorage.getItem('teacherLoggedIn');
      if (session) {
        const data = JSON.parse(session);
        if (data && data.token) return data.token;
      }
    } catch {}
    
    try {
      // Sau đó thử localStorage (ghi nhớ đăng nhập)
      const stored = localStorage.getItem('teacherLoginData');
      if (stored) {
        const data = JSON.parse(stored);
        if (data && data.token) return data.token;
      }
    } catch {}
    return null;
  }
  
  // Override fetch để tự động thêm token
  const originalFetch = window.fetch;
  window.fetch = function(url, options = {}) {
    // Chỉ thêm token cho các API nội bộ
    if (typeof url === 'string' && url.startsWith('/api/')) {
      const token = getTeacherToken();
      if (token) {
        options = options || {};
        options.headers = options.headers || {};
        // Nếu headers là Headers object, chuyển thành object thường
        if (options.headers instanceof Headers) {
          const newHeaders = {};
          options.headers.forEach((value, key) => {
            newHeaders[key] = value;
          });
          options.headers = newHeaders;
        }
        // Thêm token nếu chưa có
        if (!options.headers['X-Teacher-Token'] && !options.headers['x-teacher-token']) {
          options.headers['X-Teacher-Token'] = token;
        }
      }
    }
    return originalFetch.call(this, url, options);
  };
  
  // Export cho các module khác sử dụng nếu cần
  window.ApiAuth = {
    getTeacherToken,
    // Helper để tạo headers với token
    getAuthHeaders: function(extraHeaders = {}) {
      const token = getTeacherToken();
      const headers = { ...extraHeaders };
      if (token) {
        headers['X-Teacher-Token'] = token;
      }
      return headers;
    }
  };
  
  console.log('✅ API Auth module loaded - auto-attach teacher token to API requests');
})();
