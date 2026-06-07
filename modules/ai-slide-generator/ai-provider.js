const axios = require('axios');

const VALID_AI_QUESTION_TYPES = Object.freeze([
  'choice',
  'multiple',
  'boolean',
  'fill',
  'fillkeotha',
  'sort',
  'sapxepcau',
  'ghepnoi',
  'ghephinh',
  'quantam',
  'binhchonsao',
  'essay',
  'upload'
]);

function env(name, fallback = '') {
  const v = process.env[name];
  return (v == null ? fallback : String(v));
}

function clampInt(n, min, max, fallback) {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(x)));
}

function safeJsonParse(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: e };
  }
}

function extractFirstJsonObject(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return s.slice(start, end + 1);
  }
  return '';
}

function toCleanString(v) {
  return String(v == null ? '' : v).trim();
}

function clampNumber(n, min, max, fallback) {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(min, Math.min(max, x));
}

function sanitizeBasicHtml(html) {
  const s = String(html ?? '');
  // Minimal safety: strip script tags (best-effort)
  return s.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
}

function normalizeOptionsToText(v) {
  if (Array.isArray(v)) {
    return v.map(x => toCleanString(x)).filter(Boolean).join('\n');
  }
  return toCleanString(v);
}

function normalizeLinesToText(v) {
  if (Array.isArray(v)) {
    return v.map(x => toCleanString(x)).filter(Boolean).join('\n');
  }
  return toCleanString(v);
}

function normalizeBooleanAnswer(v, fallback = true) {
  if (typeof v === 'boolean') return v;
  const s = toCleanString(v).toLowerCase();
  if (!s) return fallback;
  if (s === 'true' || s === '1' || s === 'yes' || s === 'y' || s === 'dung' || s === 'đúng') return true;
  if (s === 'false' || s === '0' || s === 'no' || s === 'n' || s === 'sai') return false;
  return fallback;
}

function normalizeAnswerIndices(v, maxExclusive) {
  const max = Number.isFinite(maxExclusive) ? Math.max(0, Math.trunc(maxExclusive)) : 0;

  const arr = Array.isArray(v)
    ? v
    : (typeof v === 'string' ? v.split(/[\s,;]+/) : [v]);

  const out = [];
  for (const it of arr) {
    const n = Math.trunc(Number(it));
    if (!Number.isFinite(n)) continue;
    if (n < 0) continue;
    if (max > 0 && n >= max) continue;
    out.push(n);
  }
  // de-dup + sort
  return Array.from(new Set(out)).sort((a, b) => a - b);
}

function normalizeFillAnswerToString(v) {
  if (Array.isArray(v)) {
    return v.map(x => toCleanString(x)).filter(Boolean).join(', ');
  }
  return toCleanString(v);
}

function normalizeFillKeoThaAnswers(v) {
  if (Array.isArray(v)) {
    return v.map(x => toCleanString(x)).filter(Boolean);
  }
  const s = toCleanString(v);
  if (!s) return [];
  if (/\r?\n/.test(s)) return s.split(/\r?\n/).map(x => toCleanString(x)).filter(Boolean);
  if (s.includes('|')) return s.split('|').map(x => toCleanString(x)).filter(Boolean);
  if (s.includes(';')) return s.split(';').map(x => toCleanString(x)).filter(Boolean);
  if (s.includes(',')) return s.split(',').map(x => toCleanString(x)).filter(Boolean);
  return [s];
}

function normalizeGhepPairsToAnswerLines(v, kind) {
  // kind: 'ghepnoi' => {left,right}, 'ghephinh' => {text,image}
  if (typeof v === 'string') return v;
  const arr = Array.isArray(v) ? v : [];
  const lines = [];
  for (const p of arr) {
    if (!p || typeof p !== 'object') continue;
    if (kind === 'ghephinh') {
      const a = toCleanString(p.text ?? p.left ?? '');
      const b = toCleanString(p.image ?? p.right ?? '');
      if (!a && !b) continue;
      lines.push(`${a}_${b}`);
    } else {
      const a = toCleanString(p.left ?? p.text ?? '');
      const b = toCleanString(p.right ?? p.value ?? '');
      if (!a && !b) continue;
      lines.push(`${a}_${b}`);
    }
  }
  return lines.join('\n');
}

function normalizeRequestedQuestionTypes(v) {
  const arr = Array.isArray(v)
    ? v
    : (typeof v === 'string' ? v.split(/[\s,;]+/) : []);

  return Array.from(new Set(
    arr
      .map(x => toCleanString(x).toLowerCase())
      .filter(x => VALID_AI_QUESTION_TYPES.includes(x))
  ));
}

function normalizeSlidesPayload(payload, opts = {}) {
  const out = [];
  const arr = payload && typeof payload === 'object' ? payload.slides : null;
  const allowedQuestionTypes = new Set(normalizeRequestedQuestionTypes(opts.questionTypes));
  const restrictQuestionTypes = allowedQuestionTypes.size > 0;
  if (!Array.isArray(arr)) return out;

  for (const it of arr) {
    if (!it || typeof it !== 'object') continue;
    const type = String(it.type || '').trim().toLowerCase();

    if (type !== 'content' && restrictQuestionTypes && !allowedQuestionTypes.has(type)) {
      continue;
    }

    if (type === 'content') {
      const title = toCleanString(it.title || it.text || 'Nội dung') || 'Nội dung';
      const body0 = toCleanString(it.body || it.html || it.content || '');
      const body = sanitizeBasicHtml(body0);
      out.push({
        type: 'content',
        text: title,
        layout: 'textOnly',
        layoutData: { blocks: { text1: { html: body ? body : '<div style="color:#9ca3af;">(trống)</div>' } } }
      });
      continue;
    }

    if (type === 'choice') {
      const text = toCleanString(it.text || it.question || '');
      const optionsText = normalizeOptionsToText(it.optionsText ?? it.options ?? it.choices ?? it.answers);
      const optionsCount = optionsText ? optionsText.split('\n').map(s => s.trim()).filter(Boolean).length : 0;
      const answer = clampInt(it.answer, 0, Math.max(0, optionsCount - 1), 0);
      if (!text || !optionsText) continue;
      out.push({ type: 'choice', text, options: optionsText, answer });
      continue;
    }

    if (type === 'multiple') {
      const text = toCleanString(it.text || it.question || '');
      const optionsText = normalizeOptionsToText(it.optionsText ?? it.options ?? it.choices);
      const options = optionsText
        ? optionsText.split('\n').map(s => s.trim()).filter(Boolean)
        : [];
      if (!text || options.length < 2) continue;
      const answer = normalizeAnswerIndices(it.answer ?? it.answers ?? it.correct, options.length);
      out.push({ type: 'multiple', text, options: options.join('\n'), answer: answer.length ? answer : [0] });
      continue;
    }

    if (type === 'boolean') {
      const text = toCleanString(it.text || it.question || '');
      if (!text) continue;
      const answer = normalizeBooleanAnswer(it.answer ?? it.correct ?? it.value, true);
      out.push({ type: 'boolean', text, answer });
      continue;
    }

    if (type === 'fill') {
      const text = toCleanString(it.text || it.question || '');
      const answer = normalizeFillAnswerToString(it.answer ?? it.answers ?? it.correct);
      if (!text) continue;
      // Ensure at least one blank underscore if answer is present but no '_' marker.
      const hasBlank = text.includes('_');
      const safeText = (!hasBlank && answer) ? `${text} _` : text;
      out.push({ type: 'fill', text: safeText, answer });
      continue;
    }

    if (type === 'fillkeotha') {
      const text = toCleanString(it.text || it.question || '');
      const answer = normalizeFillKeoThaAnswers(it.answer ?? it.answers ?? it.correct);
      const optionsText = normalizeOptionsToText(it.optionsText ?? it.options ?? it.words ?? it.pool ?? answer);
      if (!text || !answer.length || !optionsText) continue;
      const hasBlank = /_{2,}|\[\.{2,}\]/.test(text);
      const safeText = hasBlank ? text : `${text} ___`;
      out.push({ type: 'fillkeotha', text: safeText, options: optionsText, answer });
      continue;
    }

    if (type === 'sort' || type === 'sapxepcau') {
      const text = toCleanString(it.text || it.question || (type === 'sapxepcau' ? 'Sắp xếp câu' : 'Sắp xếp thứ tự'));
      const itemsText = normalizeLinesToText(it.answer ?? it.items ?? it.options ?? it.correctOrder);
      if (!itemsText) continue;
      out.push({ type, text, answer: itemsText });
      continue;
    }

    if (type === 'ghepnoi') {
      const text = toCleanString(it.text || it.question || 'Ghép nối');
      const answerLines = normalizeGhepPairsToAnswerLines(it.pairs ?? it.answer ?? it.items, 'ghepnoi');
      const pairsCount = String(answerLines || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).length;
      if (!answerLines || pairsCount < 2) continue;
      out.push({ type: 'ghepnoi', text, answer: answerLines });
      continue;
    }

    if (type === 'ghephinh') {
      const text = toCleanString(it.text || it.question || 'Ghép hình');
      const answerLines = normalizeGhepPairsToAnswerLines(it.pairs ?? it.answer ?? it.items, 'ghephinh');
      const pairsCount = String(answerLines || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).length;
      if (!answerLines || pairsCount < 1) continue;
      out.push({ type: 'ghephinh', text, answer: answerLines });
      continue;
    }

    if (type === 'quantam') {
      const text = toCleanString(it.text || it.question || 'Bạn đang quan tâm điều gì?');
      const placeholder = toCleanString(it.placeholder || 'Ví dụ: Em đang quan tâm đến...') || 'Ví dụ: Em đang quan tâm đến...';
      out.push({ type: 'quantam', text, placeholder });
      continue;
    }

    if (type === 'binhchonsao') {
      const text = toCleanString(it.text || it.question || 'Hãy đánh giá bằng sao');
      const maxStars = Math.trunc(clampNumber(it.maxStars ?? it.stars ?? 5, 3, 5, 5));
      out.push({ type: 'binhchonsao', text, maxStars });
      continue;
    }

    if (type === 'essay') {
      const text = toCleanString(it.text || it.question || 'Tự luận');
      const content0 = toCleanString(it.content ?? it.body ?? it.html ?? '');
      const content = sanitizeBasicHtml(content0);
      const placeholder = toCleanString(it.placeholder || 'Nhập câu trả lời...') || 'Nhập câu trả lời...';
      out.push({ type: 'essay', text, content, placeholder });
      continue;
    }

    if (type === 'upload') {
      const text = toCleanString(it.text || it.question || 'Nộp file');
      const content0 = toCleanString(it.content ?? it.body ?? it.html ?? '');
      const content = sanitizeBasicHtml(content0);
      out.push({ type: 'upload', text, content });
      continue;
    }
  }

  return out;
}

function buildPrompt({ inputText, questionCount, questionTypes }) {
  const n = clampInt(questionCount, 0, 30, 5);
  const effectiveQuestionTypes = normalizeRequestedQuestionTypes(questionTypes);
  const allowedTypes = effectiveQuestionTypes.length ? effectiveQuestionTypes : VALID_AI_QUESTION_TYPES.slice();
  const schemaEntries = [];

  if (allowedTypes.includes('choice')) schemaEntries.push('    { "type": "choice", "text": "...", "options": ["...","...","...","..."], "answer": 0 }');
  if (allowedTypes.includes('multiple')) schemaEntries.push('    { "type": "multiple", "text": "...", "options": ["...","...","...","..."], "answer": [0,2] }');
  if (allowedTypes.includes('boolean')) schemaEntries.push('    { "type": "boolean", "text": "...", "answer": true }');
  if (allowedTypes.includes('fill')) schemaEntries.push('    { "type": "fill", "text": "... _ ... _ ...", "answer": "đáp án 1, đáp án 2" }');
  if (allowedTypes.includes('fillkeotha')) schemaEntries.push('    { "type": "fillkeotha", "text": "... ___ ... ___ ...", "options": ["...","...","..."], "answer": ["đáp án 1","đáp án 2"] }');
  if (allowedTypes.includes('sort')) schemaEntries.push('    { "type": "sort", "text": "...", "answer": ["mục 1","mục 2","mục 3"] }');
  if (allowedTypes.includes('sapxepcau')) schemaEntries.push('    { "type": "sapxepcau", "text": "...", "answer": "Em yêu / trường em" }');
  if (allowedTypes.includes('ghepnoi')) schemaEntries.push('    { "type": "ghepnoi", "text": "...", "pairs": [ {"left":"...","right":"..."} ] }');
  if (allowedTypes.includes('ghephinh')) schemaEntries.push('    { "type": "ghephinh", "text": "...", "pairs": [ {"text":"...","image":"/data/...png"} ] }');
  if (allowedTypes.includes('quantam')) schemaEntries.push('    { "type": "quantam", "text": "...", "placeholder": "..." }');
  if (allowedTypes.includes('binhchonsao')) schemaEntries.push('    { "type": "binhchonsao", "text": "...", "maxStars": 5 }');
  if (allowedTypes.includes('essay')) schemaEntries.push('    { "type": "essay", "text": "...", "content": "<div>...</div>", "placeholder": "..." }');
  if (allowedTypes.includes('upload')) schemaEntries.push('    { "type": "upload", "text": "...", "content": "<div>...</div>" }');

  const schemaLines = schemaEntries.map((line, index) => {
    return index < schemaEntries.length - 1 ? `${line},` : line;
  });

  return [
    'Bạn là trợ lý giáo viên. Hãy tạo slide bài giảng và nhiều loại câu hỏi học tập từ nội dung người dùng cung cấp.',
    '',
    'YÊU CẦU ĐẦU RA: Trả về CHỈ MỘT JSON object (không markdown, không giải thích) có dạng:',
    '{',
    '  "slides": [',
    '    { "type": "content", "title": "...", "body": "<div>...</div>" },',
    ...schemaLines,
    '  ]',
    '}',
    '',
    `SỐ CÂU HỎI MONG MUỐN: ${n} (nếu n=0 thì chỉ tạo slide content).`,
    `CÁC LOẠI CÂU HỎI ĐƯỢC PHÉP: ${allowedTypes.join(', ')}.`,
    '',
    'QUY TẮC:',
    '- Câu hỏi phải bám sát nội dung, rõ ràng, phù hợp lứa tuổi.',
    '- Chỉ dùng các type nằm trong danh sách được phép. Không tạo type khác.',
    '- Nếu tạo nhiều câu, hãy phân bổ đa dạng giữa các loại được phép khi phù hợp nội dung.',
    '- Với choice/multiple: options nên có 4 lựa chọn (ngắn gọn, không trùng lặp).',
    '- choice.answer là chỉ số 0-3. multiple.answer là mảng chỉ số đúng.',
    '- fill: dùng ký tự "_" để đánh dấu chỗ trống. Nếu có nhiều chỗ trống thì nhiều "_". answer là chuỗi "đáp1, đáp2" theo thứ tự.',
    '- fillkeotha: text phải có chỗ trống bằng "___" hoặc "[...]"; options là các từ/cụm từ để kéo; answer là mảng đáp án đúng theo thứ tự từng chỗ trống.',
    '- (Có thể dùng nhiều đáp án cho 1 chỗ trống bằng dấu |, ví dụ: "Hà Nội|Ha Noi".)',
    '- sort: answer là danh sách theo thứ tự đúng (mảng hoặc chuỗi).',
    '- ghepnoi: pairs là danh sách cặp left/right.',
    '- ghephinh: pairs là danh sách cặp text/image, trong đó image là URL hoặc đường dẫn ảnh.',
    '- content.body / essay.content / upload.content dùng HTML đơn giản: <div>, <ul><li>...; KHÔNG dùng <script>.',
    '- Không tạo loại slide khác ngoài danh sách mẫu bên trên.',
    '',
    'NỘI DUNG NGƯỜI DÙNG:',
    inputText
  ].join('\n');
}

async function callOpenAI({ prompt }) {
  const apiKey = env('OPENAI_API_KEY');
  if (!apiKey) {
    const err = new Error('Missing OPENAI_API_KEY');
    err.code = 'NO_OPENAI_KEY';
    throw err;
  }

  const model = env('OPENAI_MODEL', 'gpt-4o-mini');
  const baseUrl = env('OPENAI_BASE_URL', 'https://api.openai.com/v1');

  const resp = await axios.post(
    `${baseUrl.replace(/\/$/, '')}/chat/completions`,
    {
      model,
      messages: [
        { role: 'system', content: 'Bạn chỉ trả về JSON hợp lệ.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    }
  );

  const content = resp?.data?.choices?.[0]?.message?.content;
  return String(content || '').trim();
}

async function callOllama({ prompt }) {
  const base = env('OLLAMA_URL', 'http://127.0.0.1:11434');
  const model = env('OLLAMA_MODEL', 'llama3.1');

  const resp = await axios.post(
    `${base.replace(/\/$/, '')}/api/chat`,
    {
      model,
      messages: [
        { role: 'system', content: 'Bạn chỉ trả về JSON hợp lệ.' },
        { role: 'user', content: prompt }
      ],
      stream: false
    },
    { timeout: 120000 }
  );

  const content = resp?.data?.message?.content;
  return String(content || '').trim();
}

function getAiMode() {
  // Priority: explicit provider, then auto
  const p = env('AI_PROVIDER', '').toLowerCase().trim();
  if (p === 'openai' || p === 'ollama') return p;

  if (env('OPENAI_API_KEY')) return 'openai';
  if (env('OLLAMA_URL') || env('OLLAMA_MODEL')) return 'ollama';
  return '';
}

async function generateSlidesViaAI({ inputText, questionCount, questionTypes }) {
  const mode = getAiMode();
  if (!mode) {
    const err = new Error('AI not configured');
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  const prompt = buildPrompt({ inputText, questionCount, questionTypes });
  const raw = mode === 'ollama'
    ? await callOllama({ prompt })
    : await callOpenAI({ prompt });

  const jsonText = extractFirstJsonObject(raw) || raw;
  const parsed = safeJsonParse(jsonText);
  if (!parsed.ok) {
    const err = new Error('AI returned invalid JSON');
    err.code = 'AI_BAD_JSON';
    err.raw = raw;
    throw err;
  }

  const slides = normalizeSlidesPayload(parsed.value, { questionTypes });
  if (!slides.length) {
    const err = new Error('AI returned empty slides');
    err.code = 'AI_EMPTY';
    err.raw = raw;
    throw err;
  }

  return { provider: mode, slides };
}

module.exports = {
  getAiMode,
  generateSlidesViaAI
};
