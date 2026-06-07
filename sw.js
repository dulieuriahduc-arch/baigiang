/**
 * Service Worker - Cache assets để tăng tốc cho học sinh VÀ giáo viên
 * Version: 2.2.0 - Network-first for modules to prevent stale code
 */

const CACHE_NAME = 'baigiang-v2.2';
const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 ngày

// Danh sách assets cần cache ngay khi install
const PRECACHE_ASSETS = [
  // Student modules
  '/modules/student/student-core.js',
  '/modules/student/student-quiz-renderer.js',
  '/modules/student/student-ui-components.js',
  '/modules/student/student-critical.css',
  
  // Teacher modules
  '/modules/teacher/teacher-core.js',
  '/modules/teacher/teacher-quiz-controller.js',
  '/modules/teacher/teacher-ui-components.js',
  
  // Essential shared modules
  '/modules/media-utils.js',
  '/modules/slide-layout.js',
  '/modules/auto-slide-layout.js',
  '/modules/math-formula.js',
  '/modules/text-format.js',
  '/modules/slide-transition.js',
  '/modules/slide-text-style.js',
  '/modules/slide-infor.js',
  '/modules/slide-layout-sections.js',
  '/modules/slide-infor-present.js',
  '/modules/question-type-modules.js',
  '/modules/truefalse-form.js',
  
  // CSS
  '/countdown.css',
  
  // External CDN (sẽ cache khi fetch)
  'https://cdn.socket.io/4.5.4/socket.io.min.js',
  'https://code.jquery.com/jquery-3.6.0.min.js',
  'https://code.jquery.com/ui/1.13.2/jquery-ui.min.js'
];

// Assets lazy load (cache khi cần)
const LAZY_CACHE_PATTERNS = [
  /\/modules\/.+\.js$/,
  /\/games\/.+\.(html|js|css)$/,
  /\/data\/.+\.(js|json)$/,
  /\.(png|jpg|jpeg|gif|webp|svg)$/,
  /\.(mp4|webm|mp3|wav|ogg)$/
];

// Install event - precache essential assets
self.addEventListener('install', (event) => {
  console.log('[SW] Installing Service Worker...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Precaching essential assets...');
        // Cache từng file riêng để tránh lỗi nếu 1 file không tồn tại
        return Promise.allSettled(
          PRECACHE_ASSETS.map(url => 
            cache.add(url).catch(err => {
              console.warn('[SW] Failed to cache:', url, err.message);
            })
          )
        );
      })
      .then(() => {
        console.log('[SW] Precache complete');
        return self.skipWaiting();
      })
  );
});

// Activate event - cleanup old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating Service Worker...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter(name => name !== CACHE_NAME)
            .map(name => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => {
        console.log('[SW] Claiming clients...');
        return self.clients.claim();
      })
  );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  // Skip non-GET requests
  if (event.request.method !== 'GET') return;
  
  // Skip non-http(s) requests (chrome-extension://, etc.)
  if (!url.protocol.startsWith('http')) return;
  
  // Skip API calls and socket.io
  if (url.pathname.startsWith('/api/') || 
      url.pathname.startsWith('/socket.io/')) {
    return;
  }
  
  // For media files under /data, use network-only to avoid caching issues with special chars
  if (url.pathname.startsWith('/data/') && 
      /\.(mp4|webm|mp3|wav|ogg|m4a)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(event.request).catch(err => {
        console.warn('[SW] Media fetch failed, skipping:', url.pathname);
        return new Response('', { status: 404, statusText: 'Not Found' });
      })
    );
    return;
  }
  
  // Check if should cache this request
  const shouldCache = shouldCacheRequest(url);
  
  if (shouldCache) {
    event.respondWith(cacheFirstStrategy(event.request));
  } else {
    event.respondWith(networkFirstStrategy(event.request));
  }
});

// Cache-first strategy (for static assets)
async function cacheFirstStrategy(request) {
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(request);
  
  if (cachedResponse) {
    // Check if cache is still valid
    const cacheDate = cachedResponse.headers.get('sw-cache-date');
    if (cacheDate) {
      const age = Date.now() - parseInt(cacheDate);
      if (age > CACHE_DURATION) {
        // Cache expired, fetch new version in background
        fetchAndCache(request, cache);
      }
    }
    return cachedResponse;
  }
  
  return fetchAndCache(request, cache);
}

// Network-first strategy (for dynamic content)
async function networkFirstStrategy(request) {
  try {
    const response = await fetch(request);
    return response;
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    throw error;
  }
}

// Fetch and cache response
async function fetchAndCache(request, cache) {
  try {
    const response = await fetch(request);
    
    if (response.ok) {
      // Clone response and add cache date header
      const responseToCache = response.clone();
      const headers = new Headers(responseToCache.headers);
      headers.set('sw-cache-date', Date.now().toString());
      
      const body = await responseToCache.blob();
      const cachedResponse = new Response(body, {
        status: responseToCache.status,
        statusText: responseToCache.statusText,
        headers: headers
      });
      
      cache.put(request, cachedResponse);
    }
    
    return response;
  } catch (error) {
    console.warn('[SW] Fetch failed:', request.url, error.message);
    throw error;
  }
}

// Check if request should be cached with cache-first strategy
function shouldCacheRequest(url) {
  // NEVER cache-first for module JS/CSS - always use network-first to get latest code
  // This prevents stale code issues during development
  if (url.pathname.startsWith('/modules/') && 
      (url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.html'))) {
    return false; // Use network-first for modules
  }
  
  // Cache-first for static assets (images, media, CDN)
  for (const pattern of LAZY_CACHE_PATTERNS) {
    if (pattern.test(url.pathname) || pattern.test(url.href)) {
      // Only cache media files, not JS/CSS
      if (/\.(png|jpg|jpeg|gif|webp|svg|mp4|webm|mp3|wav|ogg)$/.test(url.pathname)) {
        return true;
      }
    }
  }
  
  // Cache CDN assets
  if (url.hostname !== self.location.hostname) {
    return true;
  }
  
  return false;
}

// Message handler for manual cache control
self.addEventListener('message', (event) => {
  if (event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
  
  if (event.data.action === 'clearCache') {
    caches.delete(CACHE_NAME).then(() => {
      console.log('[SW] Cache cleared');
      event.ports[0].postMessage({ success: true });
    });
  }
  
  if (event.data.action === 'getCacheSize') {
    getCacheSize().then(size => {
      event.ports[0].postMessage({ size });
    });
  }
});

// Get total cache size
async function getCacheSize() {
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  let totalSize = 0;
  
  for (const request of keys) {
    const response = await cache.match(request);
    if (response) {
      const blob = await response.blob();
      totalSize += blob.size;
    }
  }
  
  return totalSize;
}
