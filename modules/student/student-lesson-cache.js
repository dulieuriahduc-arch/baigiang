/**
 * Student Lesson Cache
 * Cache bài giảng để render nhanh hơn và hoạt động offline
 */
(function() {
  'use strict';

  const CACHE_VERSION = 1;
  const CACHE_KEY = 'lesson_cache';
  const CACHE_META_KEY = 'lesson_cache_meta';
  const MAX_CACHED_LESSONS = 5; // Chỉ giữ 5 bài giảng gần nhất

  const StudentLessonCache = {
    // ============ KHỞI TẠO ============
    async init() {
      console.log('[LessonCache] Initializing...');
      this.cleanOldCache();
      return true;
    },

    // ============ CACHE OPERATIONS ============
    
    /**
     * Lưu bài giảng vào cache
     * @param {string} lessonPath - Đường dẫn bài giảng
     * @param {object} lessonData - Dữ liệu bài giảng (slides, metadata)
     */
    saveLesson(lessonPath, lessonData) {
      if (!lessonPath || !lessonData) return false;
      
      try {
        const key = this._getCacheKey(lessonPath);
        const cacheData = {
          version: CACHE_VERSION,
          path: lessonPath,
          timestamp: Date.now(),
          data: lessonData
        };
        
        localStorage.setItem(key, JSON.stringify(cacheData));
        this._updateMeta(lessonPath);
        console.log('[LessonCache] Saved:', lessonPath);
        return true;
      } catch (e) {
        console.warn('[LessonCache] Save failed:', e.message);
        // Có thể hết quota, thử xóa cache cũ
        this.cleanOldCache(true);
        return false;
      }
    },

    /**
     * Lấy bài giảng từ cache
     * @param {string} lessonPath - Đường dẫn bài giảng
     * @returns {object|null} Dữ liệu bài giảng hoặc null
     */
    getLesson(lessonPath) {
      if (!lessonPath) return null;
      
      try {
        const key = this._getCacheKey(lessonPath);
        const cached = localStorage.getItem(key);
        if (!cached) return null;
        
        const cacheData = JSON.parse(cached);
        if (cacheData.version !== CACHE_VERSION) {
          // Phiên bản cũ, xóa
          localStorage.removeItem(key);
          return null;
        }
        
        console.log('[LessonCache] Found:', lessonPath);
        return cacheData.data;
      } catch (e) {
        console.warn('[LessonCache] Get failed:', e.message);
        return null;
      }
    },

    /**
     * Lấy một slide từ bài giảng đã cache
     * @param {string} lessonPath - Đường dẫn bài giảng  
     * @param {number} slideIndex - Index của slide (0-based)
     * @returns {object|null} Dữ liệu slide hoặc null
     */
    getSlide(lessonPath, slideIndex) {
      const lesson = this.getLesson(lessonPath);
      if (!lesson) return null;
      
      const slides = lesson.slides || lesson.questions || [];
      return slides[slideIndex] || null;
    },

    /**
     * Kiểm tra bài giảng có trong cache không
     * @param {string} lessonPath
     * @returns {boolean}
     */
    hasLesson(lessonPath) {
      const key = this._getCacheKey(lessonPath);
      return !!localStorage.getItem(key);
    },

    /**
     * Xóa bài giảng khỏi cache
     * @param {string} lessonPath
     */
    removeLesson(lessonPath) {
      const key = this._getCacheKey(lessonPath);
      localStorage.removeItem(key);
      this._removeMeta(lessonPath);
      console.log('[LessonCache] Removed:', lessonPath);
    },

    /**
     * Xóa tất cả cache
     */
    clearAll() {
      const meta = this._getMeta();
      for (const path of meta.paths || []) {
        const key = this._getCacheKey(path);
        localStorage.removeItem(key);
      }
      localStorage.removeItem(CACHE_META_KEY);
      console.log('[LessonCache] Cleared all');
    },

    // ============ CACHE VALIDATION ============

    /**
     * Kiểm tra cache còn hợp lệ không (so với server)
     * @param {string} lessonPath
     * @param {string} serverHash - Hash hoặc lastModified từ server
     */
    isValid(lessonPath, serverHash) {
      const lesson = this.getLesson(lessonPath);
      if (!lesson) return false;
      
      // Nếu có hash từ server, so sánh
      if (serverHash && lesson._hash) {
        return lesson._hash === serverHash;
      }
      
      // Mặc định cache hợp lệ trong 1 giờ
      const meta = this._getMeta();
      const timestamp = meta.timestamps?.[lessonPath] || 0;
      const age = Date.now() - timestamp;
      return age < 60 * 60 * 1000; // 1 giờ
    },

    // ============ PRIVATE METHODS ============

    _getCacheKey(lessonPath) {
      // Normalize path
      const path = String(lessonPath).replace(/\\/g, '/').trim();
      return `${CACHE_KEY}_${this._hashPath(path)}`;
    },

    _hashPath(path) {
      // Simple hash for path
      let hash = 0;
      for (let i = 0; i < path.length; i++) {
        const char = path.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
      }
      return Math.abs(hash).toString(36);
    },

    _getMeta() {
      try {
        const meta = localStorage.getItem(CACHE_META_KEY);
        return meta ? JSON.parse(meta) : { paths: [], timestamps: {} };
      } catch {
        return { paths: [], timestamps: {} };
      }
    },

    _saveMeta(meta) {
      try {
        localStorage.setItem(CACHE_META_KEY, JSON.stringify(meta));
      } catch (e) {
        console.warn('[LessonCache] Meta save failed:', e.message);
      }
    },

    _updateMeta(lessonPath) {
      const meta = this._getMeta();
      
      // Thêm vào danh sách nếu chưa có
      if (!meta.paths.includes(lessonPath)) {
        meta.paths.push(lessonPath);
      }
      
      // Cập nhật timestamp
      meta.timestamps = meta.timestamps || {};
      meta.timestamps[lessonPath] = Date.now();
      
      // Giữ tối đa MAX_CACHED_LESSONS
      while (meta.paths.length > MAX_CACHED_LESSONS) {
        const oldest = meta.paths.shift();
        const key = this._getCacheKey(oldest);
        localStorage.removeItem(key);
        delete meta.timestamps[oldest];
      }
      
      this._saveMeta(meta);
    },

    _removeMeta(lessonPath) {
      const meta = this._getMeta();
      meta.paths = (meta.paths || []).filter(p => p !== lessonPath);
      if (meta.timestamps) {
        delete meta.timestamps[lessonPath];
      }
      this._saveMeta(meta);
    },

    cleanOldCache(aggressive = false) {
      const meta = this._getMeta();
      const now = Date.now();
      const maxAge = aggressive ? 30 * 60 * 1000 : 24 * 60 * 60 * 1000; // 30 phút hoặc 24 giờ
      
      for (const path of [...(meta.paths || [])]) {
        const timestamp = meta.timestamps?.[path] || 0;
        if (now - timestamp > maxAge) {
          this.removeLesson(path);
        }
      }
    },

    // ============ SYNC WITH SERVER ============

    /**
     * Load bài giảng (từ cache hoặc server)
     * @param {string} lessonPath
     * @param {boolean} forceRefresh - Bỏ qua cache
     * @returns {Promise<object|null>}
     */
    async loadLesson(lessonPath, forceRefresh = false) {
      // Thử cache trước
      if (!forceRefresh) {
        const cached = this.getLesson(lessonPath);
        if (cached) {
          console.log('[LessonCache] Using cached:', lessonPath);
          return cached;
        }
      }
      
      // Fetch từ server
      try {
        const response = await fetch('/api/lesson/data?path=' + encodeURIComponent(lessonPath));
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        
        const lessonData = await response.json();
        
        // Cache lại
        this.saveLesson(lessonPath, lessonData);
        
        return lessonData;
      } catch (e) {
        console.error('[LessonCache] Fetch failed:', e);
        
        // Fallback về cache cũ nếu có
        const cached = this.getLesson(lessonPath);
        if (cached) {
          console.log('[LessonCache] Using stale cache:', lessonPath);
          return cached;
        }
        
        return null;
      }
    },

    // ============ STATISTICS ============

    getStats() {
      const meta = this._getMeta();
      let totalSize = 0;
      
      for (const path of meta.paths || []) {
        const key = this._getCacheKey(path);
        const data = localStorage.getItem(key);
        if (data) {
          totalSize += data.length * 2; // UTF-16
        }
      }
      
      return {
        count: (meta.paths || []).length,
        paths: meta.paths || [],
        sizeBytes: totalSize,
        sizeKB: Math.round(totalSize / 1024)
      };
    }
  };

  // Export
  window.StudentLessonCache = StudentLessonCache;
  
  // Auto-init
  StudentLessonCache.init();
  
  console.log('[LessonCache] Module loaded');
})();
