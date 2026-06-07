import { qs, nowMs, clamp, stripHtmlToText, splitOptions, postToParent, shuffleInPlace } from './utils.js';

function main() {
  const params = qs();
  const role = String(params.role || 'student');
  const masterSlideNumber = Number(params.master || 0) || 0;

  const hudName = document.getElementById('hudName');
  const hudScore = document.getElementById('hudScore');
  const hudProg = document.getElementById('hudProg');
  const hudTime = document.getElementById('hudTime');

  const overlay = document.getElementById('overlay');
  const btnStart = document.getElementById('btnStart');
  const btnReset = document.getElementById('btnReset');
  const statusText = document.getElementById('statusText');
  const packText = document.getElementById('packText');

  const qtitle = document.getElementById('qtitle');
  const qbody = document.getElementById('qbody');
  const opts = document.getElementById('opts');
  const btnSkip = document.getElementById('btnSkip');
  const note = document.getElementById('note');

  const roleBadge = document.getElementById('roleBadge');
  if (roleBadge) roleBadge.textContent = role === 'teacher' ? 'Teacher' : 'Student';

  let studentName = role === 'teacher' ? 'Teacher' : '';

  const state = {
    running: false,
    startedAt: 0,
    durationMs: 60000,
    sentDone: false,
    score: 0,
    answered: 0,
    total: 0,
    idx: 0,
    locked: false,
    questions: []
  };

  function setHud() {
    if (hudName) hudName.textContent = studentName || '(chưa có)';
    if (hudScore) hudScore.textContent = String(state.score);
    if (hudProg) hudProg.textContent = `${Math.min(state.answered, state.total)}/${state.total}`;

    const leftMs = state.running ? Math.max(0, state.durationMs - (nowMs() - state.startedAt)) : state.durationMs;
    const leftS = Math.ceil(leftMs / 1000);
    if (hudTime) hudTime.textContent = `${leftS}s`;
  }

  function normalizeQuestion(q) {
    const type = String(q?.type || '').trim();
    const text = stripHtmlToText(q?.text || q?.content || '').trim();

    if (type === 'choice' || type === 'multiple') {
      const options = splitOptions(q?.options);
      if (!text || options.length < 2) return null;
      const ans = q?.answer;
      let answerIndex = 0;
      if (Number.isFinite(Number(ans))) {
        answerIndex = clamp(Math.trunc(Number(ans)), 0, options.length - 1);
      } else {
        const ansText = stripHtmlToText(String(ans || '')).trim();
        const idx = options.findIndex(o => stripHtmlToText(o).trim() === ansText);
        if (idx >= 0) answerIndex = idx;
      }
      return { type: 'choice', text, options, answerIndex };
    }

    if (type === 'boolean') {
      const options = ['Đúng', 'Sai'];
      const ans = q?.answer;
      let answerIndex = 0;
      if (typeof ans === 'boolean') answerIndex = ans ? 0 : 1;
      else {
        const s = String(ans ?? '').trim().toLowerCase();
        if (s === '1' || s === 'true' || s === 'đúng' || s === 'dung') answerIndex = 0;
        else if (s === '0' || s === 'false' || s === 'sai') answerIndex = 1;
      }
      if (!text) return null;
      return { type: 'choice', text, options, answerIndex };
    }

    return null;
  }

  function loadQuestionsFromPack(pack) {
    const qs0 = Array.isArray(pack?.questions) ? pack.questions : [];
    const normalized = qs0.map(normalizeQuestion).filter(Boolean);

    // If nothing usable, create a tiny demo set
    const finalQs = normalized.length
      ? normalized
      : [
          { type: 'choice', text: 'Câu demo: 2 + 2 = ?', options: ['3', '4', '5', '6'], answerIndex: 1 },
          { type: 'choice', text: 'Câu demo: Thủ đô Việt Nam là?', options: ['Hà Nội', 'Huế', 'Đà Nẵng', 'TP.HCM'], answerIndex: 0 }
        ];

    // Shuffle to avoid everyone seeing same order
    const seed = (String(studentName || 's') + '|' + String(masterSlideNumber || 0) + '|' + String(finalQs.length)).length;
    shuffleInPlace(finalQs, seed);

    state.questions = finalQs;
    state.total = finalQs.length;
    state.idx = 0;
    state.answered = 0;

    if (packText) {
      const t = (pack && pack.success && Number(pack.totalQuestions) >= 0)
        ? `Nhận ${Number(pack.totalQuestions)} slide con từ Master (dùng được: ${finalQs.length}).`
        : `Chạy thử (không có dữ liệu master thật).`;
      packText.textContent = t;
    }
  }

  function renderQuestion() {
    const q = state.questions[state.idx] || null;
    if (!q) {
      qtitle.textContent = 'Hết câu hỏi';
      qbody.textContent = 'Chờ kết thúc…';
      opts.innerHTML = '';
      return;
    }

    qtitle.textContent = `Câu ${state.answered + 1}`;
    qbody.textContent = q.text;
    note.textContent = '';

    const letters = ['A', 'B', 'C', 'D'];
    opts.innerHTML = q.options.slice(0, 4).map((opt, i) => {
      const safe = String(opt || '');
      return `
        <button class="opt" type="button" data-idx="${i}">
          <div class="tag">${letters[i] || ''}</div>
          <div style="flex:1; min-width:0;">${safe.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
        </button>
      `;
    }).join('');

    Array.from(opts.querySelectorAll('.opt')).forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-idx'));
        answer(idx);
      });
    });
  }

  function answer(idx) {
    if (!state.running || state.locked) return;
    const q = state.questions[state.idx];
    if (!q) return;

    state.locked = true;

    const correct = (Number(idx) === Number(q.answerIndex));
    if (correct) state.score += 1;

    // Mark UI
    const btns = Array.from(opts.querySelectorAll('.opt'));
    btns.forEach((b) => {
      const bi = Number(b.getAttribute('data-idx'));
      if (bi === q.answerIndex) b.classList.add('correct');
      if (bi === idx && !correct) b.classList.add('wrong');
      b.disabled = true;
    });

    note.textContent = correct ? '✅ Đúng (+1)' : '❌ Sai';
    state.answered += 1;
    setHud();

    // Next after short delay
    setTimeout(() => {
      state.idx += 1;
      state.locked = false;

      if (state.idx >= state.questions.length) {
        finish();
        return;
      }
      renderQuestion();
    }, 550);
  }

  function skip() {
    if (!state.running || state.locked) return;
    state.answered += 1;
    state.idx += 1;
    if (state.idx >= state.questions.length) {
      finish();
      return;
    }
    setHud();
    renderQuestion();
  }

  function start() {
    if (state.running) return;
    state.running = true;
    state.startedAt = nowMs();
    state.sentDone = false;
    state.score = 0;
    state.answered = 0;
    state.idx = 0;
    state.locked = false;

    overlay.style.display = 'none';
    if (statusText) statusText.textContent = 'Đang chạy…';

    setHud();
    renderQuestion();
  }

  function reset() {
    state.running = false;
    state.sentDone = false;
    state.score = 0;
    state.answered = 0;
    state.idx = 0;
    state.locked = false;

    overlay.style.display = 'flex';
    if (statusText) statusText.textContent = (role === 'teacher') ? 'Sẵn sàng' : 'Đang chờ giáo viên…';

    setHud();
    renderQuestion();
  }

  function submitScore(done) {
    if (state.sentDone) return;
    const ok = postToParent({
      type: 'masterWebGameSubmitScore',
      masterSlideNumber,
      score: state.score,
      done: !!done
    });
    if (ok) state.sentDone = true;
  }

  function finish() {
    if (!state.running) return;
    state.running = false;
    overlay.style.display = 'flex';
    if (statusText) statusText.textContent = 'Kết thúc! Đang gửi điểm…';
    setHud();

    // Send score to parent (student.html will forward to server)
    submitScore(true);

    if (statusText) {
      statusText.textContent = state.sentDone
        ? `Kết thúc! Đã gửi điểm: ${state.score}`
        : `Kết thúc! (Chưa gửi được điểm)`;
    }
  }

  function loop() {
    if (state.running) {
      const leftMs = Math.max(0, state.durationMs - (nowMs() - state.startedAt));
      if (leftMs <= 0) {
        finish();
      }
      setHud();
    }
    requestAnimationFrame(loop);
  }

  // Listen for parent controls + pack
  window.addEventListener('message', (ev) => {
    try {
      if (!ev || ev.origin !== window.location.origin) return;
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'game:start') start();
      if (msg.type === 'game:reset') reset();

      if (msg.type === 'masterWebGameQuestionPack') {
        if (String(msg.game || '') !== 'quiz-sprint') return;
        if (Number(msg.masterSlideNumber || 0) !== Number(masterSlideNumber || 0)) return;
        if (msg.studentName) studentName = String(msg.studentName || '').trim();
        if (hudName) hudName.textContent = studentName || '(chưa có)';
        loadQuestionsFromPack(msg);
        renderQuestion();
        return;
      }
    } catch {
      // ignore
    }
  });

  // Ask parent for question pack (real play)
  const requested = postToParent({
    type: 'masterWebGameRequestQuestionPack',
    game: 'quiz-sprint',
    masterSlideNumber
  });

  if (!requested) {
    // standalone preview fallback
    studentName = role === 'teacher' ? 'Teacher' : 'Student';
    loadQuestionsFromPack({ success: false });
    if (statusText) statusText.textContent = 'Chạy thử (không có dữ liệu master thật).';
  }

  if (btnStart) btnStart.addEventListener('click', start);
  if (btnReset) btnReset.addEventListener('click', reset);
  if (btnSkip) btnSkip.addEventListener('click', skip);

  reset();
  requestAnimationFrame(loop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
