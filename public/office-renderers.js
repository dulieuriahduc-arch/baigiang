(function () {
  function ensureStyles() {
    if (document.getElementById('officeViewerStyles')) return;
    const style = document.createElement('style');
    style.id = 'officeViewerStyles';
    style.textContent = `
      .office-docx-wrap{background:#ffffff;color:#0f172a;padding:24px;max-width:1000px;margin:0 auto;font-size:16px;line-height:1.75;}
      .office-docx-wrap img{max-width:100%;height:auto;}
      .office-docx-wrap table{border-collapse:collapse;width:100%;margin:12px 0;font-size:15px;}
      .office-docx-wrap th,.office-docx-wrap td{border:1px solid #cbd5e1;padding:10px 12px;vertical-align:top;}
      .office-docx-wrap th{background:#f1f5f9;font-weight:700;}

      .office-xlsx-wrap{background:#ffffff;color:#0f172a;padding:16px;}
      .office-xlsx-sheet{margin-bottom:22px;}
      .office-xlsx-sheet-title{display:inline-block;margin:0 0 10px 0;padding:8px 12px;background:#f1f5f9;border-radius:8px;font-size:16px;font-weight:800;color:#0f172a;}
      .office-xlsx-table-wrap{overflow:auto;border:1px solid #e2e8f0;border-radius:10px;}
      .office-xlsx-table{border-collapse:separate;border-spacing:0;width:max-content;min-width:100%;font-size:15px;line-height:1.5;}
      .office-xlsx-table td,.office-xlsx-table th{border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:10px 12px;vertical-align:top;white-space:pre-wrap;word-break:break-word;}
      .office-xlsx-table tr:first-child td,.office-xlsx-table tr:first-child th{border-top:0;}
      .office-xlsx-table td:first-child,.office-xlsx-table th:first-child{border-left:0;}
      .office-xlsx-table tr:nth-child(even) td{background:#f8fafc;}
      .office-xlsx-table tr:hover td{background:#e0f2fe;}

      .office-pptx-wrap{color:#e5e7eb;text-align:center;padding:28px;}
      .office-pptx-wrap .box{background:rgba(59,130,246,0.1);border:1px solid #3b82f6;border-radius:10px;padding:16px;max-width:520px;margin:0 auto;}
    `;
    document.head.appendChild(style);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function renderDocx(arrayBuffer) {
    ensureStyles();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    return `<div class="office-docx-wrap">${result.value}</div>`;
  }

  function sheetToTableHtml(sheet) {
    // Build a readable table from sheet_to_json (header:1)
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });
    const maxCols = rows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0);

    if (!rows.length || maxCols === 0) {
      return `<div style="padding:16px;color:#64748b;">(Sheet trống)</div>`;
    }

    let html = '<div class="office-xlsx-table-wrap"><table class="office-xlsx-table">';

    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      html += '<tr>';
      for (let ci = 0; ci < maxCols; ci++) {
        const cell = row && row[ci] !== undefined ? row[ci] : '';
        html += `<td>${escapeHtml(cell)}</td>`;
      }
      html += '</tr>';
    }

    html += '</table></div>';
    return html;
  }

  async function renderXlsx(arrayBuffer) {
    ensureStyles();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });

    let html = '<div class="office-xlsx-wrap">';
    workbook.SheetNames.forEach((name, idx) => {
      const sheet = workbook.Sheets[name];
      if (idx > 0) html += '<div style="height:1px;background:#e2e8f0;margin:18px 0;"></div>';
      html += `<div class="office-xlsx-sheet">`;
      html += `<div class="office-xlsx-sheet-title">📊 ${escapeHtml(name)}</div>`;
      html += sheetToTableHtml(sheet);
      html += `</div>`;
    });
    html += '</div>';

    // Note: embedded images in XLSX are not supported by SheetJS HTML/table rendering.
    html += '<div style="padding:0 16px 16px;color:#64748b;font-size:13px;">Ghi chú: Excel có thể chứa hình ảnh/định dạng phức tạp; phần xem trước này ưu tiên đọc rõ dữ liệu dạng bảng.</div>';

    return html;
  }

  function renderPptx(filePath, filename) {
    ensureStyles();
    const safeName = escapeHtml(filename || 'PowerPoint');
    const safeHref = escapeHtml(filePath || '#');
    return `
      <div class="office-pptx-wrap">
        <div style="font-size:56px;margin-bottom:14px;">📊</div>
        <div style="font-size:18px;font-weight:700;margin-bottom:8px;">${safeName}</div>
        <div style="font-size:14px;color:#94a3b8;line-height:1.6;margin-bottom:18px;">Trình duyệt hiện chưa hỗ trợ xem rõ PPTX trực tiếp trong hệ thống này.</div>
        <div class="box">
          <div style="font-size:14px;color:#94a3b8;line-height:1.6;margin-bottom:12px;">Vui lòng tải về để xem bằng PowerPoint / WPS / Google Slides.</div>
          <a href="${safeHref}" download style="display:inline-block;background:#3b82f6;color:white;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700;">📥 Tải về</a>
        </div>
      </div>
    `;
  }

  async function renderFromUrl(filePath, filename) {
    const ext = (filename || '').toLowerCase().split('.').pop();
    if (['ppt', 'pptx'].includes(ext)) {
      return renderPptx(filePath, filename);
    }

    const response = await fetch(filePath);
    const arrayBuffer = await response.arrayBuffer();

    if (['doc', 'docx'].includes(ext)) return await renderDocx(arrayBuffer);
    if (['xls', 'xlsx'].includes(ext)) return await renderXlsx(arrayBuffer);

    return null;
  }

  // Render from File object (for preview before upload)
  async function renderFromFile(file) {
    if (!file || !file.name) return null;

    const ext = (file.name || '').toLowerCase().split('.').pop();
    
    // PowerPoint cannot be previewed inline
    if (['ppt', 'pptx'].includes(ext)) {
      return renderPptxPreview(file.name);
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      if (['doc', 'docx'].includes(ext)) return await renderDocx(arrayBuffer);
      if (['xls', 'xlsx'].includes(ext)) return await renderXlsx(arrayBuffer);
    } catch (e) {
      console.error('Error rendering Office file:', e);
      return null;
    }

    return null;
  }

  // Simplified PowerPoint preview (no download button)
  function renderPptxPreview(filename) {
    ensureStyles();
    const safeName = escapeHtml(filename || 'PowerPoint');
    return `
      <div class="office-pptx-wrap" style="background:#1e293b; padding:20px;">
        <div style="font-size:42px; margin-bottom:10px;">📊</div>
        <div style="font-size:16px; font-weight:700; color:#e2e8f0; margin-bottom:6px;">${safeName}</div>
        <div style="font-size:13px; color:#94a3b8; line-height:1.5;">PowerPoint không thể xem trước trực tiếp.<br>Nộp bài để giáo viên xem.</div>
      </div>
    `;
  }

  // Check if file extension is Office format
  function isOfficeFile(filename) {
    const ext = (filename || '').toLowerCase().split('.').pop();
    return ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext);
  }

  // Get file type label
  function getOfficeFileLabel(filename) {
    const ext = (filename || '').toLowerCase().split('.').pop();
    const labels = {
      'doc': 'Word',
      'docx': 'Word',
      'xls': 'Excel',
      'xlsx': 'Excel',
      'ppt': 'PowerPoint',
      'pptx': 'PowerPoint'
    };
    return labels[ext] || 'Office';
  }

  // Get file type icon
  function getOfficeFileIcon(filename) {
    const ext = (filename || '').toLowerCase().split('.').pop();
    const icons = {
      'doc': '📝',
      'docx': '📝',
      'xls': '📊',
      'xlsx': '📊',
      'ppt': '📑',
      'pptx': '📑'
    };
    return icons[ext] || '📄';
  }

  window.OfficeRenderers = {
    renderDocx,
    renderXlsx,
    renderPptx,
    renderFromUrl,
    renderFromFile,
    isOfficeFile,
    getOfficeFileLabel,
    getOfficeFileIcon
  };
})();
