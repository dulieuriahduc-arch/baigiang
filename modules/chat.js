/* Teacher ↔ Student chat (Socket.IO)
 * Usage:
 *   ChatModule.mount({ socket, role: 'teacher'|'student', getDisplayName?: ()=>string })
 */

(function () {
  const ChatModule = {};

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clampText(text) {
    const t = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > 1000 ? t.slice(0, 1000) : t;
  }

  function ensureStyles() {
    if (document.getElementById('chatModuleStyles')) return;
    const style = document.createElement('style');
    style.id = 'chatModuleStyles';
    style.textContent = `
      .chat-fab{position:fixed; left:16px; bottom:16px; right:auto; z-index:999999; width:54px; height:54px; aspect-ratio:1/1; border-radius:999px;
        padding:0; line-height:1; overflow:hidden; box-sizing:border-box;
        border:none; cursor:pointer; color:#fff;
        background:linear-gradient(135deg,#667eea 0%,#764ba2 100%); box-shadow:0 10px 26px rgba(15,23,42,0.28);
        display:none; align-items:center; justify-content:center; font-weight:900; font-size:22px; user-select:none; -webkit-user-select:none;}
      .chat-fab.visible{display:flex;}
      .chat-fab.idle{opacity:0.55; filter:saturate(0.85);}
      .chat-fab.idle:hover{opacity:0.9;}
      .chat-fab:active{transform:scale(0.98)}
      .chat-fab.locked{opacity:0.55;}
      .chat-badge{position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); min-width:20px; height:20px; padding:0 6px; border-radius:999px;
        display:none; align-items:center; justify-content:center; font-size:12px; font-weight:900; color:#fff;
        background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);
        border:2px solid rgba(255,255,255,0.95); box-shadow:0 10px 26px rgba(15,23,42,0.22);}
      .chat-panel{position:fixed; left:16px; bottom:80px; right:auto; z-index:999999; width:min(420px, calc(100vw - 32px)); height:min(520px, calc(100vh - 120px));
        background:rgba(255,255,255,0.98); border-radius:14px; border:1px solid rgba(226,232,240,0.9); box-shadow:0 18px 60px rgba(15,23,42,0.28);
        display:none; overflow:hidden; resize:both; min-width:280px; min-height:260px;}
      .chat-panel.open{display:flex; flex-direction:column;}
      .chat-panel.student-locked{opacity:0.70;}
      .chat-head{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:12px 12px;
        background:rgba(15,23,42,0.92); color:#e2e8f0;}
      .chat-title{font-weight:900; font-size:13px; letter-spacing:0.2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
      .chat-close{border:none; background:rgba(255,255,255,0.12); color:#e2e8f0; padding:8px 10px; border-radius:10px; cursor:pointer; font-weight:900;}
      .chat-close:hover{background:rgba(255,255,255,0.18)}
      .chat-body{flex:1; overflow:auto; padding:12px; background:linear-gradient(180deg,#f8fafc 0%, #ffffff 70%);} 
      .chat-row{display:flex; margin:8px 0;}
      .chat-row.me{justify-content:flex-end;}
      .chat-bubble{max-width:85%; border-radius:14px; padding:10px 12px; border:1px solid #e2e8f0; background:#fff; text-align:left;}
      .chat-bubble.selected{border-color:rgba(102,126,234,0.65); box-shadow:0 0 0 3px rgba(102,126,234,0.12)}
      .chat-row.me .chat-bubble{border-color:rgba(102,126,234,0.35); background:rgba(102,126,234,0.10);} 
      .chat-meta{display:flex; gap:8px; align-items:baseline; margin-bottom:4px;}
      .chat-name{font-weight:900; font-size:12px; color:#0f172a;}
      .chat-time{font-size:11px; color:#64748b; font-weight:700;}
      .chat-replyline{margin:2px 0 8px; padding:8px 10px; border-radius:12px; border:1px solid rgba(226,232,240,0.95); background:#f8fafc; color:#334155;
        font-size:12px; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      .chat-likecount{margin-top:8px; font-size:12px; font-weight:900; color:#334155;}
      .chat-msg-actions{margin-top:10px; display:flex; gap:8px; align-items:center; justify-content:flex-end;}
      .chat-msg-btn{border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:12px; padding:6px 10px; cursor:pointer; font-weight:900; font-size:12px;}
      .chat-msg-btn:active{transform:scale(0.98)}

      .chat-poll{margin-top:8px; padding:10px; border-radius:14px; border:1px solid rgba(226,232,240,0.95); background:#f8fafc;}
      .chat-poll-title{font-weight:900; font-size:13px; color:#0f172a; margin-bottom:8px;}
      .chat-poll-answers{display:flex; gap:8px; align-items:center; justify-content:flex-start; flex-wrap:wrap;}
      .chat-poll-btn{border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:12px; padding:8px 12px; cursor:pointer; font-weight:900; font-size:12px;}
      .chat-poll-btn:disabled{opacity:0.6; cursor:not-allowed}
      .chat-poll-note{margin-top:8px; font-size:12px; font-weight:800; color:#64748b;}

      .chat-menu{position:fixed; z-index:1000001; background:rgba(255,255,255,0.98); border:1px solid rgba(226,232,240,0.95);
        border-radius:12px; box-shadow:0 18px 60px rgba(15,23,42,0.18); overflow:hidden; display:none; min-width:220px;}
      .chat-menu.open{display:block;}
      .chat-menu-item{width:100%; text-align:left; border:none; background:transparent; padding:10px 12px; cursor:pointer;
        font-weight:900; color:#0f172a;}
      .chat-menu-item:hover{background:#f8fafc;}

      .chat-emoji-popup{position:fixed; z-index:1000001; background:rgba(255,255,255,0.98); border:1px solid rgba(226,232,240,0.95);
        border-radius:12px; box-shadow:0 18px 60px rgba(15,23,42,0.18); overflow:hidden; display:none; padding:8px;}
      .chat-emoji-popup.open{display:block;}
      .chat-emoji-grid{display:flex; gap:6px; flex-wrap:wrap; max-width:220px;}
      .chat-emoji-btn{border:1px solid #e2e8f0; background:#fff; border-radius:12px; width:34px; height:34px; cursor:pointer;
        font-size:16px; display:flex; align-items:center; justify-content:center;}
      .chat-emoji-btn:active{transform:scale(0.98)}

      .chat-stats{position:fixed; left:50%; top:50%; transform:translate(-50%,-50%);
        z-index:1000002; width:min(760px, calc(100vw - 24px)); height:min(560px, calc(100vh - 24px));
        background:rgba(255,255,255,0.98); border-radius:14px; border:1px solid rgba(226,232,240,0.9);
        box-shadow:0 18px 60px rgba(15,23,42,0.35); overflow:hidden; display:none;}
      .chat-stats.open{display:flex; flex-direction:column;}
      .chat-stats-head{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px;
        background:rgba(15,23,42,0.92); color:#e2e8f0;}
      .chat-stats-title{font-weight:900; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      .chat-stats-body{flex:1; overflow:auto; background:#fff; padding:12px;}
      .chat-stats-grid{display:flex; gap:14px; align-items:flex-start; flex-wrap:wrap;}
      .chat-pie{width:160px; height:160px; border-radius:50%; border:1px solid rgba(226,232,240,0.95);}
      .chat-stats-kpis{display:flex; flex-direction:column; gap:6px; min-width:240px;}
      .chat-kpi{font-weight:900; color:#0f172a;}
      .chat-stats-table{margin-top:14px; border:1px solid rgba(226,232,240,0.95); border-radius:12px; overflow:hidden;}
      .chat-stats-row{display:grid; grid-template-columns: 50px 1fr 90px 110px; gap:8px; padding:10px 12px; border-top:1px solid rgba(226,232,240,0.95);}
      .chat-stats-row.head{background:#f8fafc; border-top:none; font-weight:900; color:#0f172a;}
      .chat-stats-cell{font-size:12px; font-weight:800; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      .chat-stats-cell.muted{color:#64748b;}
      .chat-stats-foot{display:flex; gap:8px; padding:10px; background:#ffffff; border-top:1px solid #e2e8f0; justify-content:flex-end;}
      .chat-primary{border:none; border-radius:12px; padding:10px 14px; cursor:pointer; font-weight:900; color:#fff;
        background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);} 
      .chat-primary:disabled{opacity:0.55; cursor:not-allowed}

      .chat-modal-backdrop{position:fixed; inset:0; z-index:1000003; background:rgba(15,23,42,0.35); display:none;}
      .chat-modal-backdrop.open{display:block;}
      .chat-modal{position:fixed; left:50%; top:50%; transform:translate(-50%,-50%);
        z-index:1000004; width:min(560px, calc(100vw - 24px));
        background:rgba(255,255,255,0.98); border-radius:14px; border:1px solid rgba(226,232,240,0.9);
        box-shadow:0 18px 60px rgba(15,23,42,0.35); overflow:hidden; display:none;}
      .chat-modal.open{display:flex; flex-direction:column;}
      .chat-modal-head{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px;
        background:rgba(15,23,42,0.92); color:#e2e8f0;}
      .chat-modal-title{font-weight:900; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      .chat-modal-body{padding:12px; background:#fff; display:flex; flex-direction:column; gap:10px;}
      .chat-field-label{font-weight:900; font-size:12px; color:#0f172a;}
      .chat-field{border:1px solid #cbd5e1; border-radius:12px; padding:10px 12px; font-size:14px; outline:none;}
      .chat-field:focus{border-color:#667eea; box-shadow:0 0 0 3px rgba(102,126,234,0.15)}
      .chat-radio-row{display:flex; gap:10px; flex-wrap:wrap;}
      .chat-radio{display:flex; gap:8px; align-items:center; border:1px solid #e2e8f0; border-radius:12px; padding:8px 10px; background:#f8fafc;
        font-weight:900; color:#0f172a; cursor:pointer; user-select:none;}
      .chat-modal-foot{display:flex; gap:8px; padding:10px; background:#ffffff; border-top:1px solid #e2e8f0; justify-content:flex-end;}
      .chat-secondary{border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:12px; padding:10px 14px; cursor:pointer; font-weight:900;}
      .chat-text{white-space:pre-wrap; line-height:1.5; color:#0f172a; font-size:13px; overflow-wrap:anywhere; word-break:break-word;}
      .chat-text a{color:#4f46e5; font-weight:800; text-decoration:underline;}
      .chat-text a:hover{text-decoration:none;}
      .chat-attach{margin-top:8px; padding-top:8px; border-top:1px dashed rgba(226,232,240,0.9); display:flex; align-items:center; justify-content:space-between; gap:10px;}
      .chat-attach a{color:#4f46e5; font-weight:900; text-decoration:underline; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      .chat-dl{border:none; border-radius:10px; padding:6px 10px; cursor:pointer; font-weight:900; color:#fff;
        background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);} 
      .chat-dl:disabled{opacity:0.55; cursor:not-allowed}
      .chat-preview{margin-top:8px; border-radius:12px; overflow:hidden; border:1px solid rgba(226,232,240,0.95); background:#fff;}
      .chat-preview img{display:block; width:100%; height:auto;}
      .chat-preview video{display:block; width:100%; max-height:280px; background:#0f172a;}
      .chat-reply{display:none; align-items:center; justify-content:space-between; gap:10px; padding:10px; background:#ffffff; border-top:1px solid #e2e8f0;}
      .chat-pending{display:none; align-items:center; justify-content:space-between; gap:10px; padding:10px; background:#ffffff; border-top:1px solid #e2e8f0;}
      .chat-chip{display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:12px; border:1px solid #e2e8f0; background:#f8fafc;
        max-width:100%; overflow:hidden;}
      .chat-chip-name{font-weight:900; font-size:12px; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:260px;}
      .chat-chip-x{border:none; background:rgba(15,23,42,0.08); color:#0f172a; border-radius:10px; width:32px; height:32px; cursor:pointer; font-weight:900;}
      .chat-chip-x:active{transform:scale(0.98)}

      .chat-viewer{position:fixed; left:80px; top:80px; width:min(920px, calc(100vw - 120px)); height:min(640px, calc(100vh - 140px));
        z-index:1000000; background:rgba(255,255,255,0.98); border-radius:14px; border:1px solid rgba(226,232,240,0.9);
        box-shadow:0 18px 60px rgba(15,23,42,0.35); overflow:hidden; display:none; resize:both;}
      .chat-viewer.open{display:flex; flex-direction:column;}
      .chat-viewer-head{display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px;
        background:rgba(15,23,42,0.92); color:#e2e8f0; cursor:move; user-select:none;}
      .chat-viewer-title{font-weight:900; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
      .chat-viewer-actions{display:flex; gap:8px; align-items:center;}
      .chat-viewer-btn{border:none; background:rgba(255,255,255,0.12); color:#e2e8f0; padding:8px 10px; border-radius:10px; cursor:pointer; font-weight:900;}
      .chat-viewer-btn:hover{background:rgba(255,255,255,0.18)}
      .chat-viewer-body{flex:1; overflow:auto; background:#fff;}
      .chat-viewer-inner{transform-origin:0 0;}
      .chat-foot{display:flex; flex-direction:column; gap:4px; padding:6px 8px; background:#ffffff; border-top:1px solid #e2e8f0;}
      .chat-actions{display:flex; flex-direction:row; gap:4px; align-items:center; justify-content:flex-end; flex-wrap:nowrap;}
      .chat-actions > *{flex:0 0 auto;}
      .chat-iconbtn{border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:10px; width:30px; height:30px;
        cursor:pointer; font-weight:900; display:flex; align-items:center; justify-content:center; font-size:12px;}
      .chat-iconbtn:active{transform:scale(0.98)}
      .chat-emojis{display:flex; gap:6px; padding:0 10px 10px; background:#ffffff; border-top:1px solid #e2e8f0;}
      .chat-emoji{border:1px solid #e2e8f0; background:#fff; border-radius:12px; width:36px; height:36px; cursor:pointer;
        font-size:16px; display:flex; align-items:center; justify-content:center;}
      .chat-input{width:100%; border:1px solid #cbd5e1; border-radius:12px; padding:7px 10px; font-size:13px; outline:none;}
      .chat-input:focus{border-color:#667eea; box-shadow:0 0 0 3px rgba(102,126,234,0.15)}
      .chat-send{border:none; border-radius:10px; padding:6px 10px; height:30px; cursor:pointer; font-weight:900; color:#fff; font-size:12px;
        background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);} 
      .chat-send:disabled{opacity:0.55; cursor:not-allowed}
    `;
    document.head.appendChild(style);
  }

  function ensureScriptOnce(src, id) {
    try {
      if (id && document.getElementById(id)) return;
      const s = document.createElement('script');
      if (id) s.id = id;
      s.src = src;
      s.defer = true;
      document.head.appendChild(s);
    } catch (_) {}
  }

  function formatTime(ts) {
    try {
      const d = new Date(Number(ts) || Date.now());
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    } catch {
      return '';
    }
  }

  function ensureUi() {
    ensureStyles();
    ensureScriptOnce('/modules/truefalse-poll.js', 'tfPollModule');
    // Ưu tiên dùng nút chatBtn có sẵn trong #fullscreenToggle
    let fab = document.getElementById('chatBtn') || document.getElementById('chatFab');
    let panel = document.getElementById('chatPanel');

    // Chỉ tạo FAB mới nếu không có nút chatBtn sẵn (cho student)
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'chatFab';
      fab.className = 'chat-fab';
      fab.type = 'button';
      fab.title = 'Chat';
      fab.setAttribute('aria-label', 'Chat');
      fab.innerHTML = `<span aria-hidden="true">💬</span><span class="chat-badge" id="chatBadge">0</span>`;
      document.body.appendChild(fab);
    }

    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'chatPanel';
      panel.className = 'chat-panel';
      panel.innerHTML = `
        <div class="chat-head">
          <div class="chat-title" id="chatTitle">💬 Chat</div>
          <button class="chat-close" type="button" id="chatClose">✕</button>
        </div>
        <div class="chat-body" id="chatBody"></div>
        <div class="chat-reply" id="chatReply">
          <div class="chat-chip">
            <div class="chat-chip-name" id="chatReplyName">↩</div>
          </div>
          <button class="chat-chip-x" id="chatReplyRemove" type="button" title="Bỏ trả lời">✕</button>
        </div>
        <div class="chat-pending" id="chatPending">
          <div class="chat-chip">
            <div class="chat-chip-name" id="chatPendingName">📎</div>
          </div>
          <button class="chat-chip-x" id="chatPendingRemove" type="button" title="Bỏ đính kèm">✕</button>
        </div>
        <div class="chat-foot">
          <input class="chat-input" id="chatInput" type="text" placeholder="Nhập tin nhắn..." autocomplete="off" />
          <div class="chat-actions">
            <button class="chat-iconbtn" id="chatAdd" type="button" title="Thêm">＋</button>
            <button class="chat-iconbtn" id="chatLock" type="button" title="Khóa/Mở chat cho HS" style="display:none;">🔓</button>
            <button class="chat-iconbtn" id="chatQuickLike" type="button" title="👍">👍</button>
            <button class="chat-iconbtn" id="chatEmojiToggle" type="button" title="Cảm xúc">🙂</button>
            <button class="chat-iconbtn" id="chatAttach" type="button" title="Đính kèm liên kết">📎</button>
            <button class="chat-send" id="chatSend" type="button">Gửi</button>
          </div>
        </div>
      `;
      document.body.appendChild(panel);
    }

    let emojiPopup = document.getElementById('chatEmojiPopup');
    if (!emojiPopup) {
      emojiPopup = document.createElement('div');
      emojiPopup.id = 'chatEmojiPopup';
      emojiPopup.className = 'chat-emoji-popup';
      emojiPopup.innerHTML = `
        <div class="chat-emoji-grid">
          <button class="chat-emoji-btn" type="button" data-emo="❤️">❤️</button>
          <button class="chat-emoji-btn" type="button" data-emo="😊">😊</button>
          <button class="chat-emoji-btn" type="button" data-emo="🎉">🎉</button>
          <button class="chat-emoji-btn" type="button" data-emo="❓">❓</button>
        </div>
      `;
      document.body.appendChild(emojiPopup);
    }

    let viewer = document.getElementById('chatViewer');
    if (!viewer) {
      viewer = document.createElement('div');
      viewer.id = 'chatViewer';
      viewer.className = 'chat-viewer';
      viewer.innerHTML = `
        <div class="chat-viewer-head" id="chatViewerHead">
          <div class="chat-viewer-title" id="chatViewerTitle">Tệp</div>
          <div class="chat-viewer-actions">
            <button class="chat-viewer-btn" id="chatViewerZoomOut" type="button" title="Thu nhỏ">−</button>
            <button class="chat-viewer-btn" id="chatViewerZoomIn" type="button" title="Phóng to">＋</button>
            <a class="chat-viewer-btn" id="chatViewerDownload" href="#" target="_blank" rel="noopener noreferrer" style="text-decoration:none; display:inline-flex; align-items:center;">Tải</a>
            <button class="chat-viewer-btn" id="chatViewerClose" type="button">✕</button>
          </div>
        </div>
        <div class="chat-viewer-body" id="chatViewerBody"></div>
      `;
      document.body.appendChild(viewer);
    }

    const closeBtn = panel.querySelector('#chatClose');
    const titleEl = panel.querySelector('#chatTitle');
    const bodyEl = panel.querySelector('#chatBody');
    const inputEl = panel.querySelector('#chatInput');
    const sendBtn = panel.querySelector('#chatSend');
    const badgeEl = document.getElementById('chatBadge');
    const addBtn = panel.querySelector('#chatAdd');
    const lockBtn = panel.querySelector('#chatLock');
    const quickLikeBtn = panel.querySelector('#chatQuickLike');
    const emojiToggleBtn = panel.querySelector('#chatEmojiToggle');
    const attachBtn = panel.querySelector('#chatAttach');
    const emojiBar = panel.querySelector('#chatEmojis');

    const pendingEl = panel.querySelector('#chatPending');
    const pendingNameEl = panel.querySelector('#chatPendingName');
    const pendingRemoveBtn = panel.querySelector('#chatPendingRemove');

    const replyEl = panel.querySelector('#chatReply');
    const replyNameEl = panel.querySelector('#chatReplyName');
    const replyRemoveBtn = panel.querySelector('#chatReplyRemove');

    const viewerEl = viewer;
    const viewerHead = viewer.querySelector('#chatViewerHead');
    const viewerTitle = viewer.querySelector('#chatViewerTitle');
    const viewerBody = viewer.querySelector('#chatViewerBody');
    const viewerClose = viewer.querySelector('#chatViewerClose');
    const viewerZoomIn = viewer.querySelector('#chatViewerZoomIn');
    const viewerZoomOut = viewer.querySelector('#chatViewerZoomOut');
    const viewerDownload = viewer.querySelector('#chatViewerDownload');

    let stats = document.getElementById('chatStats');
    if (!stats) {
      stats = document.createElement('div');
      stats.id = 'chatStats';
      stats.className = 'chat-stats';
      stats.innerHTML = `
        <div class="chat-stats-head">
          <div class="chat-stats-title" id="chatStatsTitle">Thống kê</div>
          <button class="chat-viewer-btn" id="chatStatsClose" type="button">✕</button>
        </div>
        <div class="chat-stats-body" id="chatStatsBody"></div>
        <div class="chat-stats-foot">
          <button class="chat-secondary" id="chatStatsShare" type="button">Gửi kết quả vào chat</button>
          <button class="chat-primary" id="chatStatsSave" type="button">Lưu điểm</button>
        </div>
      `;
      document.body.appendChild(stats);
    }

    const statsEl = stats;
    const statsTitle = stats.querySelector('#chatStatsTitle');
    const statsBody = stats.querySelector('#chatStatsBody');
    const statsClose = stats.querySelector('#chatStatsClose');
    const statsShare = stats.querySelector('#chatStatsShare');
    const statsSave = stats.querySelector('#chatStatsSave');

    // True/False create popup
    let tfBackdrop = document.getElementById('chatTfBackdrop');
    if (!tfBackdrop) {
      tfBackdrop = document.createElement('div');
      tfBackdrop.id = 'chatTfBackdrop';
      tfBackdrop.className = 'chat-modal-backdrop';
      document.body.appendChild(tfBackdrop);
    }

    let tfModal = document.getElementById('chatTfModal');
    if (!tfModal) {
      tfModal = document.createElement('div');
      tfModal.id = 'chatTfModal';
      tfModal.className = 'chat-modal';
      tfModal.innerHTML = `
        <div class="chat-modal-head">
          <div class="chat-modal-title">📋 Câu hỏi Đúng/Sai</div>
          <button class="chat-viewer-btn" id="chatTfClose" type="button">✕</button>
        </div>
        <div class="chat-modal-body">
          <div class="chat-field-label">Câu hỏi</div>
          <input class="chat-field" id="chatTfTitle" type="text" placeholder="Nhập câu hỏi..." autocomplete="off" />
          <div class="chat-field-label">Đáp án đúng</div>
          <div class="chat-radio-row">
            <label class="chat-radio"><input type="radio" name="chatTfCorrect" value="1" checked /> Đúng</label>
            <label class="chat-radio"><input type="radio" name="chatTfCorrect" value="0" /> Sai</label>
          </div>
        </div>
        <div class="chat-modal-foot">
          <button class="chat-secondary" id="chatTfCancel" type="button">Hủy</button>
          <button class="chat-primary" id="chatTfSend" type="button">Gửi</button>
        </div>
      `;
      document.body.appendChild(tfModal);
    }

    const tfBackdropEl = tfBackdrop;
    const tfModalEl = tfModal;
    const tfClose = tfModal.querySelector('#chatTfClose');
    const tfCancel = tfModal.querySelector('#chatTfCancel');
    const tfSend = tfModal.querySelector('#chatTfSend');
    const tfTitle = tfModal.querySelector('#chatTfTitle');

    return {
      fab, panel, closeBtn, titleEl, bodyEl, inputEl, sendBtn, badgeEl, addBtn, attachBtn, emojiBar,
      lockBtn,
      quickLikeBtn, emojiToggleBtn, emojiPopup,
      pendingEl, pendingNameEl, pendingRemoveBtn,
      replyEl, replyNameEl, replyRemoveBtn,
      viewerEl, viewerHead, viewerTitle, viewerBody, viewerClose, viewerZoomIn, viewerZoomOut, viewerDownload,
      statsEl, statsTitle, statsBody, statsClose, statsShare, statsSave,
      tfBackdropEl, tfModalEl, tfClose, tfCancel, tfSend, tfTitle
    };
  }

  const state = {
    mounted: false,
    socket: null,
    role: 'student',
    getDisplayName: null,
    messages: [],
    lessonPath: '',
    unread: 0,
    pendingAttachment: null,
    replyTo: null,
    locked: false
  };

  const pollUiState = {
    openPollId: null,
    pendingSave: false,
    lastStats: null
  };

  function getActiveLessonPathForUpload() {
    // Prefer the real lesson path saved by UI.
    try {
      const ls = String(localStorage.getItem('currentLesson') || '').trim();
      if (isSafeLessonPathClient(ls)) return ls;
    } catch (_) {}
    const p = String(state.lessonPath || '').trim();
    return isSafeLessonPathClient(p) ? p : '';
  }

  function isSafeLessonPathClient(lessonPath) {
    const p = String(lessonPath || '');
    if (!p) return false;
    if (p.includes('..')) return false;
    if (!p.startsWith('data/')) return false;
    if (!p.endsWith('.js')) return false;
    return true;
  }

  function isImageUrl(u) {
    const s = String(u || '').trim().toLowerCase();
    if (!s) return false;
    const clean = s.split('?')[0].split('#')[0];
    return /\.(png|jpg|jpeg|gif|webp|svg|bmp)$/i.test(clean);
  }

  function isVideoUrl(u) {
    const s = String(u || '').trim().toLowerCase();
    if (!s) return false;
    const clean = s.split('?')[0].split('#')[0];
    return /\.(mp4|webm|ogg|mov)$/i.test(clean);
  }

  function buildPreviewHtml(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    if (!isLikelyHttpUrl(u)) return '';
    const href = normalizeHttpUrl(u);
    if (isImageUrl(href)) {
      return `<div class="chat-preview"><img src="${escapeHtml(href)}" alt="Ảnh" loading="lazy" /></div>`;
    }
    if (isVideoUrl(href)) {
      return `<div class="chat-preview"><video src="${escapeHtml(href)}" controls preload="metadata"></video></div>`;
    }
    return '';
  }

  function isLikelyHttpUrl(s) {
    return /^https?:\/\//i.test(String(s || '').trim()) || /^www\./i.test(String(s || '').trim());
  }

  function normalizeHttpUrl(s) {
    const t = String(s || '').trim();
    if (!t) return '';
    if (/^https?:\/\//i.test(t)) return t;
    if (/^www\./i.test(t)) return `https://${t}`;
    return t;
  }

  function isLikelyWindowsPath(s) {
    const t = String(s || '').trim();
    if (!t) return false;
    if (/^file:\/\//i.test(t)) return true;
    if (/^[a-zA-Z]:\\/.test(t)) return true;
    if (/^\\\\[^\\]+\\[^\\]+/.test(t)) return true;
    return false;
  }

  function normalizeLocalPathFromText(s) {
    const t = String(s || '').trim();
    if (!t) return '';
    if (/^file:\/\//i.test(t)) {
      // file:///E:/x/y -> E:\x\y
      const u = t.replace(/^file:\/\//i, '');
      const decoded = decodeURI(u);
      // Remove leading slash from file:///C:/...
      const noLead = decoded.replace(/^\/+/, '');
      return noLead.replace(/\//g, '\\');
    }
    return t;
  }

  function linkifyTextToHtml(text) {
    const raw = String(text ?? '');
    if (!raw) return '';

    // Simple URL matcher (http(s), www., file:///..., Windows absolute path like E:\\...)
    const re = /(https?:\/\/[^\s<]+|www\.[^\s<]+|file:\/\/\/[^\s<]+|[a-zA-Z]:\\[^\s<]+)/gi;
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      out += escapeHtml(raw.slice(last, start));
      const token = m[0];

      // http(s)/www
      if (isLikelyHttpUrl(token)) {
        const href = normalizeHttpUrl(token);
        const safeHref = escapeHtml(href);
        const label = escapeHtml(token);
        out += `<a href=\"${safeHref}\" target=\"_blank\" rel=\"noopener noreferrer\">${label}</a>`;
        last = end;
        continue;
      }

      // file:///...
      if (/^file:\/\//i.test(token)) {
        const safeHref = escapeHtml(token);
        const label = escapeHtml(token);
        out += `<a href=\"${safeHref}\">${label}</a>`;
        last = end;
        continue;
      }

      // Windows path like E:\\...
      if (/^[a-zA-Z]:\\/.test(token)) {
        const asUrl = 'file:///' + encodeURI(token.replace(/\\/g, '/'));
        const safeHref = escapeHtml(asUrl);
        const label = escapeHtml(token);
        out += `<a href=\"${safeHref}\">${label}</a>`;
        last = end;
        continue;
      }

      // Fallback: escape
      out += escapeHtml(token);
      last = end;
    }
    out += escapeHtml(raw.slice(last));
    return out;
  }

  function updateBadge(ui) {
    if (!ui || !ui.badgeEl) return;
    const n = Number(state.unread) || 0;

    // Fade button when there's nothing new and chat is closed
    try {
      const open = !!(ui.panel && ui.panel.classList && ui.panel.classList.contains('open'));
      if (ui.fab && ui.fab.classList) {
        if (!open && n <= 0) ui.fab.classList.add('idle');
        else ui.fab.classList.remove('idle');
      }
    } catch (_) {}

    if (n > 0) {
      ui.badgeEl.style.display = 'flex';
      ui.badgeEl.textContent = String(Math.min(99, n));
    } else {
      ui.badgeEl.style.display = 'none';
      ui.badgeEl.textContent = '0';
    }
  }

  function getDisplayNameForRoleAndViewer(role, realName) {
    const r = String(role || 'student');
    const nm = String(realName || '').trim();
    if (r === 'teacher') return nm || 'Giáo viên';
    // Hiển thị tên thực cho cả GV và HS
    return nm || 'Học sinh';
  }

  function renderMessageRow(msg) {
    const mid = String(msg?.id || '');
    const role = String(msg?.role || 'student');
    const name = String(msg?.name || '');
    const text = String(msg?.text || '');
    const ts = Number(msg?.ts) || Date.now();

    const isMe = (state.role === 'teacher' && role === 'teacher') || (state.role === 'student' && role !== 'teacher' && name && typeof state.getDisplayName === 'function' && name === state.getDisplayName());

    const baseName = getDisplayNameForRoleAndViewer(role, name);

    // Hiển thị thành viên nhóm cho tất cả người xem
    let extra = '';
    if (role !== 'teacher' && Array.isArray(msg?.groupMembers) && msg.groupMembers.length) {
      const members = msg.groupMembers
        .map((mi) => String(mi || '').replace(/\s*\(.*\)\s*$/, '').trim())
        .filter(Boolean);
      if (members.length) {
        const joined = members.join(', ');
        extra = joined.length > 120 ? ` (${joined.slice(0, 117)}...)` : ` (${joined})`;
      }
    }

    const safeName = escapeHtml(baseName + extra);
    const safeText = linkifyTextToHtml(text);
    const safeTime = escapeHtml(formatTime(ts));

    // Reply preview (stored with real names; apply privacy rules on render)
    let replyHtml = '';
    if (msg && msg.reply && typeof msg.reply === 'object' && msg.reply.id) {
      const rRole = String(msg.reply.role || 'student');
      const rName = String(msg.reply.name || '');
      const rText = String(msg.reply.text || '').replace(/\s+/g, ' ').trim();
      const rDisplay = getDisplayNameForRoleAndViewer(rRole, rName);
      const rLine = `${rDisplay}: ${rText || ''}`.trim();
      replyHtml = `<div class="chat-replyline">↩ ${escapeHtml(rLine)}</div>`;
    }

    const likes = Math.max(0, Number(msg?.likes) || 0);
    const likeCountHtml = likes > 0 ? `<div class="chat-likecount">👍 ${escapeHtml(String(likes))}</div>` : '';

    // Poll (True/False)
    let pollHtml = '';
    if (msg && msg.poll && typeof msg.poll === 'object' && String(msg.poll.type || '') === 'tf') {
      const pollId = String(msg.poll.id || '').trim();
      const pollTitle = String(msg.poll.title || '').trim();
      if (state.role === 'teacher') {
        pollHtml = `
          <div class="chat-poll">
            <div class="chat-poll-title">📋 ${escapeHtml(pollTitle || 'Câu hỏi Đúng/Sai')}</div>
            <div class="chat-poll-answers">
              <button class="chat-poll-btn" type="button" data-poll-stats="${escapeHtml(pollId)}">Xem thống kê</button>
            </div>
          </div>
        `;
      } else {
        const answered = msg._pollAnswered === true || msg._pollAnswered === false;
        const draft = msg._pollDraft === true || msg._pollDraft === false ? msg._pollDraft : null;
        const ans = answered ? (msg._pollAnswered === true ? 'Đúng' : 'Sai') : '';
        // Poll vote không bị ảnh hưởng bởi lock chat - học sinh luôn có thể trả lời câu hỏi GV
        pollHtml = `
          <div class="chat-poll">
            <div class="chat-poll-title">📋 ${escapeHtml(pollTitle || 'Câu hỏi Đúng/Sai')}</div>
            <div class="chat-poll-answers">
              <button class="chat-poll-btn" type="button" data-poll-select="1" data-poll-id="${escapeHtml(pollId)}" ${answered ? 'disabled' : ''}>${draft === true ? '✅ ' : ''}Đúng</button>
              <button class="chat-poll-btn" type="button" data-poll-select="0" data-poll-id="${escapeHtml(pollId)}" ${answered ? 'disabled' : ''}>${draft === false ? '✅ ' : ''}Sai</button>
              <button class="chat-poll-btn" type="button" data-poll-send="1" data-poll-id="${escapeHtml(pollId)}" ${(answered || draft === null) ? 'disabled' : ''}>Gửi</button>
            </div>
            ${answered ? `<div class="chat-poll-note">Đã trả lời: ${escapeHtml(ans)}</div>` : ''}
          </div>
        `;
      }
    }

    const disabledAll = (state.role !== 'teacher' && state.locked);

    const actionsHtml = mid ? `
      <div class="chat-msg-actions">
        <button class="chat-msg-btn" type="button" data-chat-reply="${escapeHtml(mid)}" ${disabledAll ? 'disabled' : ''}>Trả lời</button>
        <button class="chat-msg-btn" type="button" data-chat-like="${escapeHtml(mid)}" ${disabledAll ? 'disabled' : ''}>👍 Like</button>
      </div>
    ` : '';

    const attachmentUrl = msg?.attachment && typeof msg.attachment === 'object' ? String(msg.attachment.url || '') : '';
    const attachmentLabel = msg?.attachment && typeof msg.attachment === 'object' ? String(msg.attachment.label || '') : '';
    const isLocalAttachment = !!attachmentUrl && isLikelyWindowsPath(attachmentUrl);
    const attachHref = isLikelyHttpUrl(attachmentUrl)
      ? normalizeHttpUrl(attachmentUrl)
      : (attachmentUrl || '');

    const attachHtml = attachmentUrl ? `
      <div class="chat-attach">
        <a href="${escapeHtml(attachHref)}" data-chat-open="1" data-chat-url="${escapeHtml(attachHref)}" data-chat-label="${escapeHtml(attachmentLabel || attachmentUrl)}" ${isLikelyHttpUrl(attachmentUrl) ? 'target="_blank" rel="noopener noreferrer"' : ''}>
          📎 ${escapeHtml(attachmentLabel || attachmentUrl)}
        </a>
        ${state.role === 'teacher' && isLocalAttachment ? `<button class="chat-dl" type="button" data-chat-dl="1" data-local="${escapeHtml(attachmentUrl)}">Tải</button>` : ''}
      </div>
    ` : '';

    // If message is a single URL (no attachment), preview it.
    const trimmedText = String(text || '').trim();
    const singleUrlPreview = (!attachmentUrl && trimmedText && /^\S+$/.test(trimmedText)) ? buildPreviewHtml(trimmedText) : '';
    const attachmentPreview = attachmentUrl ? buildPreviewHtml(attachmentUrl) : '';

    return `
      <div class="chat-row ${isMe ? 'me' : ''}" id="chatRow_${escapeHtml(mid)}" data-chat-mid="${escapeHtml(mid)}">
        <div class="chat-bubble" data-chat-mid="${escapeHtml(mid)}">
          <div class="chat-meta">
            <div class="chat-name">${safeName}</div>
            <div class="chat-time">${safeTime}</div>
          </div>
          ${replyHtml}
          <div class="chat-text">${safeText}</div>
          ${pollHtml}
          ${attachHtml}
          ${attachmentPreview || singleUrlPreview}
          ${likeCountHtml}
          ${actionsHtml}
        </div>
      </div>
    `;
  }

  function findMessageById(messageId) {
    const id = String(messageId || '');
    if (!id) return null;
    return state.messages.find(m => m && String(m.id || '') === id) || null;
  }

  function rerenderMessageRowInDom(ui, messageId) {
    const id = String(messageId || '');
    if (!id) return;
    const msg = findMessageById(id);
    if (!msg) return;
    const row = document.getElementById(`chatRow_${id}`);
    if (!row) return;
    row.outerHTML = renderMessageRow(msg);
  }

  function renderAll(ui) {
    ui.bodyEl.innerHTML = state.messages.map(renderMessageRow).join('');
    ui.bodyEl.scrollTop = ui.bodyEl.scrollHeight;
  }

  function addMessage(ui, msg) {
    state.messages.push(msg);
    if (state.messages.length > 200) state.messages.splice(0, state.messages.length - 200);
    ui.bodyEl.insertAdjacentHTML('beforeend', renderMessageRow(msg));
    ui.bodyEl.scrollTop = ui.bodyEl.scrollHeight;
  }

  ChatModule.mount = function mount(opts) {
    try {
      if (state.mounted) return;
      const socket = opts && opts.socket;
      if (!socket || typeof socket.on !== 'function' || typeof socket.emit !== 'function') return;

      state.socket = socket;
      state.role = (opts && opts.role === 'teacher') ? 'teacher' : 'student';
      state.getDisplayName = (opts && typeof opts.getDisplayName === 'function') ? opts.getDisplayName : null;

      const ui = ensureUi();

      function applyLockState(locked) {
        state.locked = !!locked;

        if (state.role === 'teacher') {
          if (ui.lockBtn) {
            ui.lockBtn.style.display = 'inline-flex';
            ui.lockBtn.textContent = state.locked ? '🔒' : '🔓';
            ui.lockBtn.title = state.locked ? 'Mở khóa chat' : 'Khóa chat';
            // Red when locked, green when unlocked
            ui.lockBtn.style.border = 'none';
            ui.lockBtn.style.color = '#ffffff';
            ui.lockBtn.style.background = state.locked ? '#ef4444' : '#22c55e';
          }
          return;
        }

        // Student: ẩn/hiện FAB + panel dựa vào lock state
        if (ui.fab) {
          if (state.locked) {
            ui.fab.classList.remove('visible');
          } else {
            ui.fab.classList.add('visible');
          }
        }
        if (ui.panel) {
          ui.panel.classList.toggle('student-locked', state.locked);
          // Đóng panel nếu đang mở khi bị khóa
          if (state.locked) ui.panel.classList.remove('open');
        }

        // Disable interactive controls while locked
        try { if (ui.inputEl) ui.inputEl.disabled = !!state.locked; } catch (_) {}
        try { if (ui.sendBtn) ui.sendBtn.disabled = !!state.locked; } catch (_) {}
        try { if (ui.attachBtn) ui.attachBtn.disabled = !!state.locked; } catch (_) {}
        try { if (ui.quickLikeBtn) ui.quickLikeBtn.disabled = !!state.locked; } catch (_) {}
        try { if (ui.emojiToggleBtn) ui.emojiToggleBtn.disabled = !!state.locked; } catch (_) {}
      }

      // ===== Quick questions (teacher only): TF creation popup =====
      function closeTfModal() {
        if (ui.tfBackdropEl) ui.tfBackdropEl.classList.remove('open');
        if (ui.tfModalEl) ui.tfModalEl.classList.remove('open');
        if (ui.tfSend) ui.tfSend.disabled = false;
      }

      function openTfModal() {
        if (state.role !== 'teacher') return;
        if (ui.tfBackdropEl) ui.tfBackdropEl.classList.add('open');
        if (ui.tfModalEl) ui.tfModalEl.classList.add('open');
        if (ui.tfTitle) {
          ui.tfTitle.value = '';
          setTimeout(() => { try { ui.tfTitle.focus(); } catch (_) {} }, 0);
        }
        try {
          const r = ui.tfModalEl.querySelector('input[name="chatTfCorrect"][value="1"]');
          if (r) r.checked = true;
        } catch (_) {}
      }

      if (ui.addBtn) {
        if (state.role !== 'teacher') ui.addBtn.style.display = 'none';
        else ui.addBtn.addEventListener('click', (e) => { e.preventDefault(); openTfModal(); });
      }

      if (ui.lockBtn) {
        if (state.role !== 'teacher') {
          ui.lockBtn.style.display = 'none';
        } else {
          ui.lockBtn.style.display = 'inline-flex';
          ui.lockBtn.addEventListener('click', () => {
            try { socket.emit('chatLockSet', { locked: !state.locked }); } catch (_) {}
          });
        }
      }

      // GV mặc định hiển thị FAB, student mặc định ẩn (chờ server gửi trạng thái unlock)
      if (state.role === 'teacher') {
        if (ui.fab) ui.fab.classList.add('visible');
        state.locked = false;
        applyLockState(false);
      } else {
        // Student mặc định khóa, chờ server gửi chatInit với trạng thái thực
        state.locked = true;
        applyLockState(true);
      }

      if (ui.tfBackdropEl) ui.tfBackdropEl.addEventListener('click', closeTfModal);
      if (ui.tfClose) ui.tfClose.addEventListener('click', closeTfModal);
      if (ui.tfCancel) ui.tfCancel.addEventListener('click', closeTfModal);

      if (ui.tfTitle) {
        ui.tfTitle.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (ui.tfSend) ui.tfSend.click();
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            closeTfModal();
          }
        });
      }

      if (ui.tfSend) {
        ui.tfSend.addEventListener('click', () => {
          if (state.role !== 'teacher') return;

          const title = String(ui.tfTitle ? ui.tfTitle.value : '').replace(/\s+/g, ' ').trim();
          if (!title) return;

          let correct = true;
          try {
            const v = ui.tfModalEl.querySelector('input[name="chatTfCorrect"]:checked');
            correct = v ? (String(v.value || '1') === '1') : true;
          } catch (_) {}

          let clientName = '';
          try {
            if (typeof state.getDisplayName === 'function') clientName = String(state.getDisplayName() || '');
          } catch (_) {}

          ui.tfSend.disabled = true;
          try {
            socket.emit('chatSend', {
              text: '',
              clientName,
              pollCreate: { type: 'tf', title, correct }
            });
          } catch (_) {
            ui.tfSend.disabled = false;
            return;
          }

          closeTfModal();
        });
      }

      // ===== Stats popup close/save =====
      if (ui.statsClose) ui.statsClose.addEventListener('click', () => { ui.statsEl.classList.remove('open'); pollUiState.openPollId = null; });
      if (ui.statsSave) {
        ui.statsSave.addEventListener('click', () => {
          if (state.role !== 'teacher') return;
          const pollId = String(pollUiState.openPollId || '').trim();
          if (!pollId) return;
          if (pollUiState.pendingSave) return;
          pollUiState.pendingSave = true;
          ui.statsSave.disabled = true;
          try { socket.emit('chatPollSaveScore', { pollId }); } catch (_) {}
        });
      }

      if (ui.statsShare) {
        ui.statsShare.addEventListener('click', async () => {
          if (state.role !== 'teacher') return;
          const s = pollUiState.lastStats;
          if (!s || typeof s !== 'object') return;
          if (!s.title && !s.pollId) return;

          function drawCellText(ctx, text, x, y, w, h, align, bold) {
            const padX = 8;
            ctx.textBaseline = 'middle';
            ctx.textAlign = align === 'left' ? 'left' : align;
            const safe = String(text || '');
            let tx = x + padX;
            if (align === 'center') tx = x + w / 2;
            if (align === 'right') tx = x + w - padX;
            ctx.font = `${bold ? 700 : 400} 14px system-ui, -apple-system, Segoe UI, Roboto, Arial`;
            ctx.fillStyle = '#111827';
            ctx.fillText(safe, tx, y + h / 2);
          }

          function ellipsize(ctx, text, maxWidth) {
            const s = String(text || '');
            if (ctx.measureText(s).width <= maxWidth) return s;
            const ell = '…';
            let lo = 0;
            let hi = s.length;
            while (lo < hi) {
              const mid = Math.floor((lo + hi) / 2);
              const candidate = s.slice(0, mid) + ell;
              if (ctx.measureText(candidate).width <= maxWidth) lo = mid + 1;
              else hi = mid;
            }
            const cut = Math.max(0, lo - 1);
            return s.slice(0, cut) + ell;
          }

          async function renderStatsTableToPng({ title, rows }) {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas không hỗ trợ');

            const pad = 16;
            const rowH = 34;
            const headerH = 36;
            const titleH = 38;

            const columns = [
              { key: 'rankText', label: 'Vị thứ', w: 80, align: 'center' },
              { key: 'nameText', label: 'Tên (nhóm)', w: 430, align: 'left' },
              { key: 'ansText', label: 'Đúng/Sai', w: 120, align: 'center' },
              { key: 'timeText', label: 'Thời gian', w: 160, align: 'right' }
            ];

            const tableW = columns.reduce((a, c) => a + c.w, 0);
            const tableH = headerH + rows.length * rowH;
            const fullW = tableW + pad * 2;
            const fullH = pad + titleH + tableH + pad;

            canvas.width = fullW;
            canvas.height = fullH;

            // Background
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Title
            ctx.fillStyle = '#111827';
            ctx.font = '700 16px system-ui, -apple-system, Segoe UI, Roboto, Arial';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';
            ctx.fillText(`Kết quả: ${String(title || '')}`, pad, pad + titleH / 2);

            const tableX = pad;
            const tableY = pad + titleH;

            // Header background
            ctx.fillStyle = '#f3f4f6';
            ctx.fillRect(tableX, tableY, tableW, headerH);

            // Header text
            let x = tableX;
            for (const col of columns) {
              drawCellText(ctx, col.label, x, tableY, col.w, headerH, col.align, true);
              x += col.w;
            }

            // Body rows
            for (let i = 0; i < rows.length; i++) {
              const y = tableY + headerH + i * rowH;
              ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#fafafa';
              ctx.fillRect(tableX, y, tableW, rowH);

              const r = rows[i] || {};
              let cx = tableX;
              for (const col of columns) {
                const raw = String(r[col.key] ?? '');
                const txt = col.key === 'nameText' ? ellipsize(ctx, raw, col.w - 16) : raw;
                drawCellText(ctx, txt, cx, y, col.w, rowH, col.align, false);
                cx += col.w;
              }
            }

            // Grid
            ctx.strokeStyle = '#e5e7eb';
            ctx.lineWidth = 1;
            ctx.strokeRect(tableX, tableY, tableW, tableH);
            // Vertical lines
            x = tableX;
            for (const col of columns.slice(0, -1)) {
              x += col.w;
              ctx.beginPath();
              ctx.moveTo(x, tableY);
              ctx.lineTo(x, tableY + tableH);
              ctx.stroke();
            }
            // Horizontal lines
            for (let i = 0; i <= rows.length; i++) {
              const y = tableY + headerH + i * rowH;
              ctx.beginPath();
              ctx.moveTo(tableX, y);
              ctx.lineTo(tableX + tableW, y);
              ctx.stroke();
            }

            const blob = await new Promise((resolve, reject) => {
              canvas.toBlob((b) => {
                if (!b) return reject(new Error('Không tạo được ảnh'));
                resolve(b);
              }, 'image/png');
            });
            return blob;
          }

          const fmtMs = (ms) => {
            try {
              if (window.TrueFalsePollModule && typeof window.TrueFalsePollModule.formatMs === 'function') {
                return window.TrueFalsePollModule.formatMs(ms);
              }
            } catch (_) {}
            return `${Math.max(0, Number(ms) || 0)} ms`;
          };

          // Build a table snapshot (plain text) of the currently visible popup.
          const title = String(s.title || '').trim();
          const totalAnswers = Math.max(0, Number(s.totalAnswers) || 0);
          const totalStudents = Math.max(0, Number(s.totalStudents) || 0);
          const correct = Math.max(0, Number(s.correct) || 0);
          const wrong = Math.max(0, Number(s.wrong) || 0);
          const saved = !!s.saved;
          const ranking = Array.isArray(s.ranking) ? s.ranking : [];

          // Sort by: correct first, then fastest time, then name
          const sorted = ranking.slice().sort((a, b) => {
            const ac = a && a.isCorrect ? 1 : 0;
            const bc = b && b.isCorrect ? 1 : 0;
            if (bc !== ac) return bc - ac;
            const dt = (Number(a?.deltaMs) || 0) - (Number(b?.deltaMs) || 0);
            if (dt !== 0) return dt;
            const an = String(a?.name || '');
            const bn = String(b?.name || '');
            return an.localeCompare(bn, 'vi');
          });

          // Build image rows (rank only among correct)
          let pos = 0;
          const rows = [];
          for (const r of sorted) {
            const isCorrect = !!r?.isCorrect;
            const ansText = (r && typeof r.answer === 'boolean') ? (r.answer ? 'Đúng' : 'Sai') : '';
            const timeText = fmtMs(Number(r?.deltaMs) || 0);

            let rankText = '-';
            if (isCorrect) {
              pos += 1;
              rankText = String(pos);
            }

            const nm = String(r?.name || '').trim() || 'Học sinh';
            const cls = String(r?.class || '').trim();
            const label = cls ? `${nm} (${cls})` : nm;

            rows.push({ rankText, nameText: label, ansText, timeText, isCorrect });
          }

          // If no answers, still send a small image with just header.
          const rowsForImage = rows.length ? rows : [{ rankText: '-', nameText: '(Chưa có câu trả lời)', ansText: '', timeText: '', isCorrect: false }];

          const btn = ui.statsShare;
          const oldText = btn.textContent;
          btn.disabled = true;
          btn.textContent = 'Đang tạo ảnh...';

          let clientName = '';
          try {
            if (typeof state.getDisplayName === 'function') clientName = String(state.getDisplayName() || '');
          } catch (_) {}

          try {
            const pngBlob = await renderStatsTableToPng({ title: title || 'Phiếu đúng/sai', rows: rowsForImage });
            btn.textContent = 'Đang tải lên...';

            const form = new FormData();
            form.append('file', pngBlob, 'ketqua.png');
            const resp = await fetch('/api/chat/upload-result-image', { method: 'POST', body: form });
            const data = await resp.json();
            if (!data || !data.success || !data.url) throw new Error((data && data.message) || 'Upload thất bại');

            const caption = title ? `📊 Kết quả: ${title}` : '📊 Kết quả phiếu';
            socket.emit('chatSend', {
              text: caption,
              clientName,
              attachmentUrl: String(data.url),
              attachmentLabel: 'Kết quả.png'
            });
          } catch (e) {
            console.error(e);
            alert(`Không gửi được ảnh kết quả: ${e.message || e}`);
          } finally {
            btn.disabled = false;
            btn.textContent = oldText;
          }
        });
      }

      // ===== Viewer popup (teacher): move/resize/zoom/download =====
      let viewerScale = 1;
      function setViewerScale(next) {
        viewerScale = Math.max(0.5, Math.min(2, Number(next) || 1));
        const inner = ui.viewerBody.querySelector('.chat-viewer-inner');
        if (inner) inner.style.transform = `scale(${viewerScale})`;
      }

      function openViewer(url, label) {
        const u = String(url || '').trim();
        if (!u) return;
        ui.viewerTitle.textContent = String(label || u);
        ui.viewerDownload.href = u;
        try {
          // Hint browser to download when possible (same-origin).
          ui.viewerDownload.setAttribute('download', String(label || 'file'));
        } catch (_) {}
        ui.viewerEl.classList.add('open');
        ui.viewerBody.innerHTML = '';
        viewerScale = 1;

        const href = isLikelyHttpUrl(u) ? normalizeHttpUrl(u) : u;
        const ext = href.split('?')[0].split('#')[0].toLowerCase().split('.').pop();

        if (isImageUrl(href)) {
          ui.viewerBody.innerHTML = `<div class="chat-viewer-inner"><img src="${escapeHtml(href)}" alt="Ảnh" style="max-width:100%; height:auto; display:block;" /></div>`;
          setViewerScale(1);
          return;
        }

        if (isVideoUrl(href)) {
          ui.viewerBody.innerHTML = `<div class="chat-viewer-inner"><video src="${escapeHtml(href)}" controls style="width:100%; height:auto; display:block; background:#0f172a;"></video></div>`;
          setViewerScale(1);
          return;
        }

        if (ext === 'pdf') {
          ui.viewerBody.innerHTML = `<iframe src="${escapeHtml(href)}" style="width:100%; height:100%; border:none;"></iframe>`;
          return;
        }

        if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext) && window.OfficeRenderers && typeof window.OfficeRenderers.renderFromUrl === 'function') {
          ui.viewerBody.innerHTML = `<div style="padding:16px; color:#64748b; font-weight:800;">⏳ Đang tải file...</div>`;
          Promise.resolve()
            .then(() => window.OfficeRenderers.renderFromUrl(href, String(label || 'file')))
            .then((html) => {
              if (!html) throw new Error('Không hỗ trợ');
              ui.viewerBody.innerHTML = `<div class="chat-viewer-inner" style="padding:12px;"><div>${html}</div></div>`;
              setViewerScale(1);
            })
            .catch(() => {
              ui.viewerBody.innerHTML = `<div style="padding:18px; color:#64748b; font-weight:800;">Không xem được trực tiếp. Dùng nút “Tải”.</div>`;
            });
          return;
        }

        ui.viewerBody.innerHTML = `<iframe src="${escapeHtml(href)}" style="width:100%; height:100%; border:none;"></iframe>`;
      }

      ui.viewerClose.addEventListener('click', () => ui.viewerEl.classList.remove('open'));
      ui.viewerZoomIn.addEventListener('click', () => setViewerScale(viewerScale + 0.1));
      ui.viewerZoomOut.addEventListener('click', () => setViewerScale(viewerScale - 0.1));

      // Drag-to-move
      (function enableViewerDrag() {
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let startLeft = 0;
        let startTop = 0;
        ui.viewerHead.addEventListener('mousedown', (e) => {
          dragging = true;
          startX = e.clientX;
          startY = e.clientY;
          const rect = ui.viewerEl.getBoundingClientRect();
          startLeft = rect.left;
          startTop = rect.top;
          e.preventDefault();
        });
        window.addEventListener('mousemove', (e) => {
          if (!dragging) return;
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          ui.viewerEl.style.left = `${Math.max(8, startLeft + dx)}px`;
          ui.viewerEl.style.top = `${Math.max(8, startTop + dy)}px`;
        });
        window.addEventListener('mouseup', () => { dragging = false; });
      })();

      // Open viewer when teacher clicks attachment
      ui.bodyEl.addEventListener('click', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[data-chat-open="1"]') : null;
        if (!a) return;
        if (state.role !== 'teacher') return;
        const url = String(a.getAttribute('data-chat-url') || '').trim();
        const label = String(a.getAttribute('data-chat-label') || '').trim();
        if (!url) return;
        e.preventDefault();
        openViewer(url, label);
      });

      // Hidden file picker for attachment
      let fileInput = document.getElementById('chatFilePicker');
      if (!fileInput) {
        fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'chatFilePicker';
        fileInput.style.display = 'none';
        document.body.appendChild(fileInput);
      }

      async function uploadSelectedFileAndSend(file) {
        if (!file) return;
        const lessonPathForUpload = getActiveLessonPathForUpload();
        if (!lessonPathForUpload) {
          alert('Chưa có bài giảng hiện tại nên chưa thể đính kèm file. Hãy mở bài giảng trước.');
          return;
        }

        const form = new FormData();
        form.append('path', String(lessonPathForUpload));
        form.append('oldUrl', '');
        form.append('file', file, file.name || 'file');

        ui.attachBtn && (ui.attachBtn.disabled = true);
        try {
          const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: form });
          const data = await resp.json();
          if (!data || !data.success || !data.url) {
            alert('Không thể đính kèm: ' + String((data && data.message) || 'Lỗi'));
            return;
          }

          // Show in chat input area for review, then send.
          state.pendingAttachment = { url: String(data.url), label: String(file.name || 'file') };
          if (ui.pendingNameEl) ui.pendingNameEl.textContent = `📎 ${String(file.name || 'file')}`;
          if (ui.pendingEl) ui.pendingEl.style.display = 'flex';
        } catch (e) {
          alert('Không thể đính kèm: ' + String(e && e.message ? e.message : e));
        } finally {
          ui.attachBtn && (ui.attachBtn.disabled = false);
        }
      }

      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
        // reset input so selecting same file again still triggers change
        try { fileInput.value = ''; } catch (_) {}
        await uploadSelectedFileAndSend(file);
      });

      if (ui.pendingRemoveBtn) {
        ui.pendingRemoveBtn.addEventListener('click', () => {
          state.pendingAttachment = null;
          if (ui.pendingEl) ui.pendingEl.style.display = 'none';
        });
      }

      // Update badge on first mount
      updateBadge(ui);

      // Delegate download button clicks (teacher only)
      ui.bodyEl.addEventListener('click', async (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('button[data-chat-dl="1"]') : null;
        if (!btn) return;
        if (state.role !== 'teacher') return;

        const raw = String(btn.getAttribute('data-local') || '').trim();
        const localPath = normalizeLocalPathFromText(raw);
        if (!localPath) return;

        btn.disabled = true;
        const prev = btn.textContent;
        btn.textContent = '...';
        try {
          const resp = await fetch('/api/chat/import-local', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ localPath })
          });
          const data = await resp.json();
          if (data && data.success && data.url) {
            window.open(String(data.url), '_blank', 'noopener');
            btn.textContent = '✓';
            return;
          }
          btn.textContent = prev;
          alert('Không thể tải file: ' + String((data && data.message) || 'Lỗi'));
        } catch (err) {
          btn.textContent = prev;
          alert('Không thể tải file: ' + String(err && err.message ? err.message : err));
        } finally {
          btn.disabled = false;
        }
      });

      const setOpen = (open) => {
        if (open) ui.panel.classList.add('open');
        else ui.panel.classList.remove('open');

        // Reset unread when opening + scroll to newest message
        if (open) {
          state.unread = 0;
          updateBadge(ui);
          // Scroll xuống tin nhắn mới nhất
          setTimeout(() => {
            if (ui.bodyEl) ui.bodyEl.scrollTop = ui.bodyEl.scrollHeight;
          }, 50);
        }
      };

      ui.fab.addEventListener('click', () => {
        const open = !ui.panel.classList.contains('open');
        
        // Định vị panel ngay trên nút khi mở
        if (open && ui.fab && ui.panel) {
          const btnRect = ui.fab.getBoundingClientRect();
          const panelWidth = 420;
          const panelHeight = 520;
          let left = btnRect.right - panelWidth;
          let top = btnRect.top - panelHeight - 10;
          if (left < 10) left = 10;
          if (top < 10) top = 10;
          ui.panel.style.left = `${Math.round(left)}px`;
          ui.panel.style.top = `${Math.round(top)}px`;
          ui.panel.style.bottom = 'auto';
          ui.panel.style.right = 'auto';
        }
        
        setOpen(open);
        if (open) {
          setTimeout(() => ui.inputEl && ui.inputEl.focus(), 50);
          try { socket.emit('chatRequestInit'); } catch (_) {}
        }
      });

      ui.closeBtn.addEventListener('click', () => setOpen(false));

      ui.sendBtn.addEventListener('click', () => {
        if (state.role !== 'teacher' && state.locked) return;
        const text = clampText(ui.inputEl.value);
        const pending = state.pendingAttachment;
        if (!text && !(pending && pending.url)) return;
        ui.inputEl.value = '';
        let clientName = '';
        try {
          if (typeof state.getDisplayName === 'function') clientName = String(state.getDisplayName() || '');
        } catch (_) {}

        const payload = { text, clientName };
        if (pending && pending.url) {
          payload.attachmentUrl = String(pending.url);
          payload.attachmentLabel = String(pending.label || 'file');
        }

        if (state.replyTo) payload.replyTo = String(state.replyTo);

        state.pendingAttachment = null;
        if (ui.pendingEl) ui.pendingEl.style.display = 'none';

        state.replyTo = null;
        if (ui.replyEl) ui.replyEl.style.display = 'none';

        try { socket.emit('chatSend', payload); } catch (_) {}
      });

      // Select message (show actions), reply, like
      ui.bodyEl.addEventListener('click', (e) => {
        const pollStatsBtn = e.target && e.target.closest ? e.target.closest('button[data-poll-stats]') : null;
        if (pollStatsBtn) {
          if (state.role !== 'teacher') return;
          const pollId = String(pollStatsBtn.getAttribute('data-poll-stats') || '').trim();
          if (!pollId) return;
          pollUiState.openPollId = pollId;
          pollUiState.pendingSave = false;
          ui.statsTitle.textContent = 'Thống kê';
          ui.statsBody.innerHTML = `<div style="padding:12px; font-weight:900; color:#64748b;">⏳ Đang tải thống kê...</div>`;
            ui.statsSave.textContent = 'Lưu điểm';
            ui.statsSave.disabled = false;
          ui.statsEl.classList.add('open');
          try { socket.emit('chatPollStats', { pollId }); } catch (_) {}
          return;
        }

        const pollSelectBtn = e.target && e.target.closest ? e.target.closest('button[data-poll-select]') : null;
        if (pollSelectBtn) {
          if (state.role !== 'student') return;
          const pollId = String(pollSelectBtn.getAttribute('data-poll-id') || '').trim();
          const v = String(pollSelectBtn.getAttribute('data-poll-select') || '').trim();
          if (!pollId) return;
          const ans = (v === '1');
          const row = pollSelectBtn.closest('.chat-row');
          const mid = row ? String(row.getAttribute('data-chat-mid') || '') : '';
          const m = findMessageById(mid);
          if (m && !(m._pollAnswered === true || m._pollAnswered === false)) {
            m._pollDraft = ans;
            if (mid) rerenderMessageRowInDom(ui, mid);
          }
          return;
        }

        const pollSendBtn = e.target && e.target.closest ? e.target.closest('button[data-poll-send]') : null;
        if (pollSendBtn) {
          if (state.role !== 'student') return;
          const pollId = String(pollSendBtn.getAttribute('data-poll-id') || '').trim();
          if (!pollId) return;
          const row = pollSendBtn.closest('.chat-row');
          const mid = row ? String(row.getAttribute('data-chat-mid') || '') : '';
          const m = findMessageById(mid);
          const draft = m ? m._pollDraft : null;
          if (draft !== true && draft !== false) return;

          // Optimistic lock: disable UI by marking answered locally, will be reconciled by ack
          if (m) {
            m._pollAnswered = draft;
            delete m._pollDraft;
          }
          if (mid) rerenderMessageRowInDom(ui, mid);
          try { socket.emit('chatPollAnswer', { pollId, answer: draft }); } catch (_) {}
          return;
        }

        const replyBtn = e.target && e.target.closest ? e.target.closest('button[data-chat-reply]') : null;
        if (replyBtn) {
          const id = String(replyBtn.getAttribute('data-chat-reply') || '').trim();
          if (!id) return;
          const ref = findMessageById(id);
          const refRole = String(ref?.role || 'student');
          const refName = String(ref?.name || '');
          const refText = String(ref?.text || '').replace(/\s+/g, ' ').trim();
          const labelBase = refText || (ref?.attachment && ref.attachment.label ? String(ref.attachment.label) : '');
          const snippet = labelBase.length > 60 ? (labelBase.slice(0, 57) + '...') : labelBase;
          const dname = getDisplayNameForRoleAndViewer(refRole, refName);
          state.replyTo = id;
          if (ui.replyNameEl) ui.replyNameEl.textContent = `↩ ${dname}: ${snippet}`.trim();
          if (ui.replyEl) ui.replyEl.style.display = 'flex';
          return;
        }

        const likeBtn = e.target && e.target.closest ? e.target.closest('button[data-chat-like]') : null;
        if (likeBtn) {
          const id = String(likeBtn.getAttribute('data-chat-like') || '').trim();
          if (!id) return;
          try { socket.emit('chatLikeToggle', { messageId: id }); } catch (_) {}
          return;
        }

        // No-op: actions are always visible now
      });

      if (ui.replyRemoveBtn) {
        ui.replyRemoveBtn.addEventListener('click', () => {
          state.replyTo = null;
          if (ui.replyEl) ui.replyEl.style.display = 'none';
        });
      }

      // Attach link (no upload): sends an attachment URL along with optional text
      if (ui.attachBtn) {
        ui.attachBtn.addEventListener('click', () => {
          // Prefer file picker (attach from device)
          if (fileInput) {
            fileInput.click();
            return;
          }
        });

        // Right click: attach a link/path (no upload)
        ui.attachBtn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          const link = prompt('Dán liên kết (http/https) hoặc đường dẫn (E:\\file.pdf hoặc file:///E:/file.pdf):');
          const url = String(link || '').trim();
          if (!url) return;
          const label = url.split(/[\\/]/).pop() || url;
          state.pendingAttachment = { url, label };
          if (ui.pendingNameEl) ui.pendingNameEl.textContent = `📎 ${label}`;
          if (ui.pendingEl) ui.pendingEl.style.display = 'flex';
        });

      }

      // Emoji quick insert
      // Emojis are now in a popup (single toggle button) + a quick-like button.
      function insertEmoji(emo) {
        const e = String(emo || '').trim();
        if (!e) return;
        const cur = String(ui.inputEl.value || '');
        ui.inputEl.value = cur ? (cur + e) : e;
        try { ui.inputEl.focus(); } catch (_) {}
      }

      function closeEmojiPopup() {
        if (ui.emojiPopup) ui.emojiPopup.classList.remove('open');
      }

      function openEmojiPopup() {
        if (!ui.emojiPopup || !ui.emojiToggleBtn) return;
        const r = ui.emojiToggleBtn.getBoundingClientRect();
        const w = Math.max(180, Math.min(240, window.innerWidth - 16));
        ui.emojiPopup.style.width = w + 'px';

        // Position above the button
        const left = Math.max(8, Math.min(window.innerWidth - w - 8, Math.floor(r.left + (r.width / 2) - (w / 2))));
        const top = Math.max(8, Math.floor(r.top - 10));
        ui.emojiPopup.style.left = left + 'px';
        ui.emojiPopup.style.top = Math.max(8, top - 70) + 'px';
        ui.emojiPopup.classList.add('open');
      }

      if (ui.quickLikeBtn) {
        ui.quickLikeBtn.addEventListener('click', () => {
          if (state.role !== 'teacher' && state.locked) return;
          insertEmoji('👍');
        });
      }

      if (ui.emojiToggleBtn) {
        ui.emojiToggleBtn.addEventListener('click', () => {
          if (state.role !== 'teacher' && state.locked) return;
          if (!ui.emojiPopup) return;
          const open = ui.emojiPopup.classList.contains('open');
          if (open) closeEmojiPopup();
          else openEmojiPopup();
        });
      }

      if (ui.emojiPopup) {
        ui.emojiPopup.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest ? e.target.closest('button[data-emo]') : null;
          if (!btn) return;
          if (state.role !== 'teacher' && state.locked) return;
          const emo = String(btn.getAttribute('data-emo') || '').trim();
          if (!emo) return;
          insertEmoji(emo);
          closeEmojiPopup();
        });
      }

      document.addEventListener('click', (e) => {
        if (!ui.emojiPopup || !ui.emojiToggleBtn) return;
        if (!ui.emojiPopup.classList.contains('open')) return;
        const t = e.target;
        if (ui.emojiPopup.contains(t) || ui.emojiToggleBtn.contains(t)) return;
        closeEmojiPopup();
      }, true);

      ui.inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          ui.sendBtn.click();
        }
      });

      socket.on('chatInit', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        const msgs = Array.isArray(payload?.messages) ? payload.messages : [];
        const locked = !!payload?.locked;
        state.lessonPath = lessonPath;
        state.messages = msgs;
        state.replyTo = null;
        if (ui.replyEl) ui.replyEl.style.display = 'none';
        ui.titleEl.textContent = lessonPath ? `💬 Chat (${lessonPath})` : '💬 Chat';
        renderAll(ui);

        applyLockState(locked);
      });

      socket.on('chatLockState', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        if (state.lessonPath && lessonPath && state.lessonPath !== lessonPath) return;
        applyLockState(!!payload?.locked);
      });

      socket.on('chatMessage', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        if (state.lessonPath && lessonPath && state.lessonPath !== lessonPath) return;
        const msg = payload?.message;
        if (!msg || typeof msg !== 'object') return;

        // Increment unread if panel is closed and message isn't mine
        try {
          const role = String(msg?.role || 'student');
          const name = String(msg?.name || '');
          const isMe = (state.role === 'teacher' && role === 'teacher') || (state.role === 'student' && role !== 'teacher' && name && typeof state.getDisplayName === 'function' && name === state.getDisplayName());
          const open = ui.panel.classList.contains('open');
          if (!open && !isMe) {
            state.unread = (Number(state.unread) || 0) + 1;
            updateBadge(ui);
          }
        } catch (_) {}

        addMessage(ui, msg);

        // Auto-open chat for students when teacher sends a message (locked or unlocked)
        try {
          if (state.role !== 'teacher') {
            const r = String(msg?.role || 'student');
            if (r === 'teacher') {
              const wasOpen = ui.panel.classList.contains('open');
              ui.panel.classList.add('open');
              if (!wasOpen) {
                state.unread = 0;
                updateBadge(ui);
              }
            }
          }
        } catch (_) {}
      });

      socket.on('chatMessageUpdate', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        if (state.lessonPath && lessonPath && state.lessonPath !== lessonPath) return;
        const messageId = String(payload?.messageId || '').trim();
        if (!messageId) return;
        const likes = Math.max(0, Number(payload?.likes) || 0);
        const m = findMessageById(messageId);
        if (!m) return;
        m.likes = likes;
        rerenderMessageRowInDom(ui, messageId);
      });

      function findMessageIdByPollId(pollId) {
        const pid = String(pollId || '').trim();
        if (!pid) return '';
        const msg = state.messages.find(m => m && m.poll && String(m.poll.id || '') === pid);
        return msg ? String(msg.id || '') : '';
      }

      socket.on('chatPollAnswerAck', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        if (state.lessonPath && lessonPath && state.lessonPath !== lessonPath) return;
        if (state.role !== 'student') return;
        const pollId = String(payload?.pollId || '').trim();
        if (!pollId) return;
        if (typeof payload?.answer !== 'boolean') return;
        const mid = findMessageIdByPollId(pollId);
        if (!mid) return;
        const m = findMessageById(mid);
        if (!m) return;
        m._pollAnswered = payload.answer;
        rerenderMessageRowInDom(ui, mid);
      });

      socket.on('chatPollStatsResult', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        if (state.lessonPath && lessonPath && state.lessonPath !== lessonPath) return;
        if (state.role !== 'teacher') return;
        const pollId = String(payload?.pollId || '').trim();
        if (!pollId) return;
        if (pollUiState.openPollId && pollId !== pollUiState.openPollId) return;

        const title = String(payload?.title || '').trim();
        const totalAnswers = Math.max(0, Number(payload?.totalAnswers) || 0);
        const correct = Math.max(0, Number(payload?.correct) || 0);
        const wrong = Math.max(0, Number(payload?.wrong) || 0);
        const totalStudents = Math.max(0, Number(payload?.totalStudents) || 0);
        const percentCorrect = Math.max(0, Math.min(100, Number(payload?.percentCorrect) || 0));
        const ranking = Array.isArray(payload?.ranking) ? payload.ranking : [];
        const saved = !!payload?.saved;

        pollUiState.lastStats = {
          pollId,
          title,
          totalAnswers,
          totalStudents,
          correct,
          wrong,
          percentCorrect,
          ranking,
          saved
        };

        ui.statsTitle.textContent = title ? `📋 ${title}` : 'Thống kê';

        let pie = { background: '', text: '' };
        try {
          if (window.TrueFalsePollModule && typeof window.TrueFalsePollModule.renderPie === 'function') {
            pie = window.TrueFalsePollModule.renderPie(percentCorrect) || pie;
          }
        } catch (_) {}

        const fmtMs = (ms) => {
          try {
            if (window.TrueFalsePollModule && typeof window.TrueFalsePollModule.formatMs === 'function') {
              return window.TrueFalsePollModule.formatMs(ms);
            }
          } catch (_) {}
          return `${Math.max(0, Number(ms) || 0)} ms`;
        };

        let correctRank = 0;
        const rowsHtml = ranking.map((r) => {
          const isCorrect = !!r?.isCorrect;
          const ansText = (r && typeof r.answer === 'boolean') ? (r.answer ? 'Đúng' : 'Sai') : '';
          const timeText = fmtMs(Number(r?.deltaMs) || 0);
          let rankText = '-';
          if (isCorrect) {
            correctRank += 1;
            if (correctRank === 1) rankText = '🥇';
            else if (correctRank === 2) rankText = '🥈';
            else if (correctRank === 3) rankText = '🥉';
            else rankText = String(correctRank);
          }
          const nm = String(r?.name || '').trim();
          const cls = String(r?.class || '').trim();
          const label = cls ? `${nm} (${cls})` : nm;
          return `
            <div class="chat-stats-row">
              <div class="chat-stats-cell">${escapeHtml(rankText)}</div>
              <div class="chat-stats-cell">${escapeHtml(label || 'Học sinh')}</div>
              <div class="chat-stats-cell ${isCorrect ? '' : 'muted'}">${escapeHtml(ansText)}${isCorrect ? ' ✓' : ''}</div>
              <div class="chat-stats-cell muted">${escapeHtml(timeText)}</div>
            </div>
          `;
        }).join('');

        ui.statsBody.innerHTML = `
          <div class="chat-stats-grid">
            <div>
              <div class="chat-pie" style="background:${escapeHtml(String(pie.background || ''))};"></div>
              <div style="margin-top:8px; font-weight:900; color:#64748b; font-size:12px;">${escapeHtml(String(pie.text || ''))}</div>
            </div>
            <div class="chat-stats-kpis">
              <div class="chat-kpi">Tổng trả lời: ${escapeHtml(String(totalAnswers))}${totalStudents ? ` / ${escapeHtml(String(totalStudents))}` : ''}</div>
              <div class="chat-kpi">Đúng: ${escapeHtml(String(correct))}</div>
              <div class="chat-kpi">Sai: ${escapeHtml(String(wrong))}</div>
            </div>
          </div>
          <div class="chat-stats-table">
            <div class="chat-stats-row head">
              <div class="chat-stats-cell">Hạng</div>
              <div class="chat-stats-cell">Học sinh</div>
              <div class="chat-stats-cell">Đáp án</div>
              <div class="chat-stats-cell">Thời gian</div>
            </div>
            ${rowsHtml || `<div style="padding:12px; font-weight:900; color:#64748b;">Chưa có câu trả lời.</div>`}
          </div>
        `;

        ui.statsSave.disabled = saved || correct <= 0;
        ui.statsSave.textContent = saved ? '✓ Đã lưu' : 'Lưu điểm';
        pollUiState.pendingSave = false;
      });

      socket.on('chatPollSaveScoreResult', (payload) => {
        const lessonPath = String(payload?.lessonPath || '');
        if (state.lessonPath && lessonPath && state.lessonPath !== lessonPath) return;
        if (state.role !== 'teacher') return;
        const pollId = String(payload?.pollId || '').trim();
        if (!pollId) return;
        if (pollUiState.openPollId && pollId !== pollUiState.openPollId) return;

        pollUiState.pendingSave = false;

        const ok = !!payload?.success;
        if (!ok) {
          ui.statsSave.disabled = false;
          ui.statsSave.textContent = 'Lưu điểm';
          const msg = String(payload?.message || 'Không lưu được điểm');
          try {
            const note = `<div style="margin:0 0 10px; padding:10px 12px; border:1px solid rgba(226,232,240,0.95); border-radius:12px; background:#f8fafc; font-weight:900; color:#64748b;">${escapeHtml(msg)}</div>`;
            ui.statsBody.innerHTML = note + String(ui.statsBody.innerHTML || '');
          } catch (_) {}
          return;
        }

        ui.statsSave.disabled = true;
        ui.statsSave.textContent = '✓ Đã lưu';

        // Refresh stats view for updated "saved" state
        try { socket.emit('chatPollStats', { pollId }); } catch (_) {}
      });

      // Initial pull
      try { socket.emit('chatRequestInit'); } catch (_) {}

      state.mounted = true;
    } catch (e) {
      console.warn('[chat] mount failed', e);
    }
  };

  window.ChatModule = ChatModule;
})();
