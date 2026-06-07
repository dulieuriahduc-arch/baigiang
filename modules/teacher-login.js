/* Teacher Login Module
 * Áp dụng đăng nhập giáo viên cho các trang quản lý
 * Sử dụng: <script src="/modules/teacher-login.js"></script> ngay sau <body>
 */
(function() {
  const LS_KEY = 'teacherLoginData';
  
  // CSS cho overlay đăng nhập
  const css = `
    #teacherLoginOverlay {
      position: fixed; z-index: 99999; inset: 0; 
      background: rgba(15,23,42,0.98); 
      display: flex; align-items: center; justify-content: center;
    }
    #teacherLoginBox {
      background: #fff; border-radius: 16px; 
      box-shadow: 0 8px 32px rgba(0,0,0,0.18); 
      padding: 32px 28px; min-width: 340px; max-width: 96vw;
      display: flex; flex-direction: column; gap: 18px; align-items: stretch;
    }
    #teacherLoginBox h2 { 
      margin: 0 0 8px 0; font-size: 22px; color: #0f172a; 
      font-weight: 900; text-align: center; 
    }
    #teacherLoginBox label { 
      font-weight: 700; color: #334155; margin-bottom: 4px; 
    }
    #teacherLoginBox input, #teacherLoginBox select {
      padding: 8px 10px; border-radius: 8px; 
      border: 1px solid #cbd5e1; font-size: 15px; 
      margin-bottom: 8px; width: 100%;
    }
    #teacherLoginBox button { 
      padding: 10px 0; border-radius: 8px; border: none; 
      background: #3b82f6; color: #fff; 
      font-weight: 900; font-size: 16px; cursor: pointer; 
    }
    #teacherLoginBox button:disabled { opacity: 0.6; cursor: not-allowed; }
    #teacherLoginBox .remember-row { 
      display: flex; align-items: center; gap: 8px; margin-bottom: 8px; 
    }
    #teacherLoginError { 
      color: #ef4444; font-weight: 800; text-align: center; min-height: 20px; 
    }
    /* Thanh thông tin tài khoản */
    #teacherAccountBar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 99998;
      background: linear-gradient(90deg, #3b82f6, #8b5cf6);
      color: #fff; padding: 8px 16px;
      display: none; align-items: center; justify-content: space-between;
      font-size: 13px; box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    #teacherAccountBar .account-info { display: flex; align-items: center; gap: 12px; }
    #teacherAccountBar .account-name { font-weight: 700; }
    #teacherAccountBar .account-school { opacity: 0.85; font-size: 12px; }
    #teacherAccountBar .room-code {
      background: rgba(255,255,255,0.25); padding: 4px 10px; border-radius: 6px;
      font-weight: 800; font-size: 14px; letter-spacing: 1px;
      cursor: pointer; transition: background 0.2s;
    }
    #teacherAccountBar .room-code:hover { background: rgba(255,255,255,0.4); }
    #teacherAccountBar .logout-btn {
      background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.3);
      color: #fff; padding: 4px 12px; border-radius: 6px; cursor: pointer;
      font-size: 12px; font-weight: 600;
    }
    #teacherAccountBar .logout-btn:hover { background: rgba(255,255,255,0.3); }
    body.logged-in { padding-top: 40px !important; }
  `;

  // HTML cho form đăng nhập
  const html = `
    <div id="teacherLoginOverlay">
      <form id="teacherLoginBox" autocomplete="off" onsubmit="return false;">
        <h2>🔐 Đăng nhập Giáo viên</h2>
        <div>
          <label for="teacherSchool">Trường</label>
          <select id="teacherSchool" required><option value="">Đang tải...</option></select>
        </div>
        <div>
          <label for="teacherEmail">Email</label>
          <input type="email" id="teacherEmail" required autocomplete="username" placeholder="Nhập email..." />
        </div>
        <div>
          <label for="teacherPassword">Mật khẩu</label>
          <input type="password" id="teacherPassword" required autocomplete="current-password" placeholder="Nhập mật khẩu..." />
        </div>
        <div class="remember-row">
          <input type="checkbox" id="teacherRemember" style="width:18px;height:18px;" />
          <label for="teacherRemember" style="margin:0;">Ghi nhớ đăng nhập</label>
        </div>
        <div id="teacherLoginError"></div>
        <button type="submit" id="teacherLoginBtn">Đăng nhập</button>
      </form>
    </div>
  `;

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function injectOverlay() {
    const div = document.createElement('div');
    div.innerHTML = html;
    document.body.insertBefore(div.firstElementChild, document.body.firstChild);
  }

  async function fetchSchools() {
    try {
      const res = await fetch('/api/teacher-schools');
      const data = await res.json();
      const sel = document.getElementById('teacherSchool');
      if (!sel) return;
      sel.innerHTML = '';
      if (data.success && Array.isArray(data.schools) && data.schools.length > 0) {
        sel.innerHTML = '<option value="">-- Chọn trường --</option>' + 
          data.schools.map(s => `<option value="${s}">${s}</option>`).join('');
      } else {
        sel.innerHTML = '<option value="">Không có dữ liệu trường</option>';
      }
    } catch (e) {
      const sel = document.getElementById('teacherSchool');
      if (sel) sel.innerHTML = '<option value="">Lỗi tải danh sách trường</option>';
    }
  }

  function saveLogin(email, school, token, hoten, roomCode) {
    if (document.getElementById('teacherRemember')?.checked) {
      localStorage.setItem(LS_KEY, JSON.stringify({ email, school, token, hoten, roomCode, ts: Date.now() }));
    } else {
      // Vẫn lưu token để api-auth.js có thể sử dụng cho phiên hiện tại
      localStorage.setItem(LS_KEY, JSON.stringify({ email, school, token, hoten, roomCode, ts: Date.now(), temporary: true }));
    }
    // Lưu vào session để các trang khác biết đã đăng nhập
    sessionStorage.setItem('teacherLoggedIn', JSON.stringify({ email, school, hoten, roomCode, token, ts: Date.now() }));
  }

  function hideOverlay() {
    const overlay = document.getElementById('teacherLoginOverlay');
    if (overlay) overlay.style.display = 'none';
  }

  function showAccountBar(hoten, school, roomCode) {
    let bar = document.getElementById('teacherAccountBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'teacherAccountBar';
      bar.innerHTML = `
        <div class="account-info">
          <span>👤</span>
          <span class="account-name" id="accountName">--</span>
          <span class="account-school" id="accountSchool">--</span>
          <span class="room-code" id="roomCode" title="Click để sao chép mã phòng">--</span>
        </div>
        <button class="logout-btn" id="logoutBtn">🚪 Đăng xuất</button>
      `;
      document.body.insertBefore(bar, document.body.firstChild);
      bar.querySelector('#logoutBtn').onclick = function() {
        localStorage.removeItem(LS_KEY);
        sessionStorage.removeItem('teacherLoggedIn');
        location.reload();
      };
      // Click để copy room code
      bar.querySelector('#roomCode').onclick = function() {
        const code = this.textContent;
        if (code && code !== '--') {
          navigator.clipboard.writeText(code).then(() => {
            const original = this.textContent;
            this.textContent = '✓ Đã sao chép!';
            setTimeout(() => { this.textContent = original; }, 1500);
          }).catch(() => {
            // Fallback for older browsers
            const input = document.createElement('input');
            input.value = code;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            const original = this.textContent;
            this.textContent = '✓ Đã sao chép!';
            setTimeout(() => { this.textContent = original; }, 1500);
          });
        }
      };
    }
    bar.querySelector('.account-name').textContent = hoten || 'Giáo viên';
    bar.querySelector('.account-school').textContent = school || '';
    bar.querySelector('.room-code').textContent = roomCode ? `🏠 Mã phòng: ${roomCode}` : '';
    if (!roomCode) bar.querySelector('.room-code').style.display = 'none';
    bar.style.display = 'flex';
    document.body.classList.add('logged-in');
  }

  function isLoggedIn() {
    // Kiểm tra session trước
    try {
      const session = sessionStorage.getItem('teacherLoggedIn');
      if (session) {
        const d = JSON.parse(session);
        if (d && d.email && d.school) return true;
      }
    } catch {}
    // Kiểm tra localStorage (ghi nhớ)
    try {
      const stored = localStorage.getItem(LS_KEY);
      if (stored) {
        const d = JSON.parse(stored);
        if (d && d.email && d.school && d.token) {
          // Tự động đăng nhập từ localStorage -> lưu vào session
          sessionStorage.setItem('teacherLoggedIn', JSON.stringify({ 
            email: d.email, school: d.school, hoten: d.hoten || '', ts: Date.now() 
          }));
          return true;
        }
      }
    } catch {}
    return false;
  }

  function setupLoginForm() {
    const form = document.getElementById('teacherLoginBox');
    if (!form) return;

    form.onsubmit = async function(e) {
      e.preventDefault();
      const school = document.getElementById('teacherSchool')?.value?.trim() || '';
      const email = document.getElementById('teacherEmail')?.value?.trim() || '';
      const password = document.getElementById('teacherPassword')?.value || '';
      const errorEl = document.getElementById('teacherLoginError');
      
      if (errorEl) errorEl.textContent = '';
      
      if (!school || !email || !password) {
        if (errorEl) errorEl.textContent = 'Vui lòng nhập đầy đủ thông tin.';
        return false;
      }
      
      const btn = document.getElementById('teacherLoginBtn');
      if (btn) btn.disabled = true;
      
      try {
        const res = await fetch('/api/teacher-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ school, email, password })
        });
        const data = await res.json();
        
        if (data.success && data.token) {
          saveLogin(email, school, data.token, data.hoten || '', data.roomCode || '');
          hideOverlay();
          showAccountBar(data.hoten || '', school, data.roomCode || '');
        } else {
          if (errorEl) errorEl.textContent = data.message || 'Đăng nhập thất bại.';
        }
      } catch (err) {
        if (errorEl) errorEl.textContent = 'Lỗi kết nối máy chủ.';
      }
      
      if (btn) btn.disabled = false;
      return false;
    };
  }

  function init() {
    // Nếu đã đăng nhập thì hiển thị account bar và không hiện overlay
    if (isLoggedIn()) {
      // Lấy thông tin từ session hoặc localStorage
      let info = null;
      try {
        const session = sessionStorage.getItem('teacherLoggedIn');
        if (session) info = JSON.parse(session);
      } catch {}
      if (!info) {
        try {
          const stored = localStorage.getItem(LS_KEY);
          if (stored) info = JSON.parse(stored);
        } catch {}
      }
      // Inject styles trước để có CSS cho account bar
      injectStyles();
      if (info && info.school) {
        showAccountBar(info.hoten || info.email || 'Giáo viên', info.school, info.roomCode || '');
      }
      return;
    }
    
    // Inject CSS và HTML
    injectStyles();
    injectOverlay();
    
    // Tải danh sách trường
    fetchSchools();
    
    // Setup form submit
    setupLoginForm();
  }

  // Chờ DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Export để các trang khác có thể sử dụng
  window.TeacherLogin = {
    isLoggedIn,
    getLoginInfo: function() {
      try {
        const session = sessionStorage.getItem('teacherLoggedIn');
        if (session) return JSON.parse(session);
      } catch {}
      return null;
    },
    logout: function() {
      localStorage.removeItem(LS_KEY);
      sessionStorage.removeItem('teacherLoggedIn');
      location.reload();
    }
  };
})();
