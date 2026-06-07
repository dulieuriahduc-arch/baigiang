(function () {
  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatIsoDate(iso) {
    const v = String(iso || '').trim();
    if (!v) return '';
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return v;
    try { return d.toLocaleString('vi-VN'); } catch { return v; }
  }

  function formatScore10(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    return n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  }

  function formatDuration(text, ms) {
    const raw = String(text || '').trim();
    if (raw) return raw;
    const totalMs = Number(ms);
    if (!Number.isFinite(totalMs) || totalMs < 0) return '';
    const totalSec = Math.round(totalMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const hours = Math.floor(mins / 60);
    const remainMins = mins % 60;
    if (hours > 0) return hours + 'g ' + remainMins + 'p';
    if (mins > 0) return mins + 'p ' + secs + 's';
    return secs + 's';
  }

  function compareText(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'vi', { numeric: true, sensitivity: 'base' });
  }

  function buildSelectOptions(values, selectedValue, includeAll) {
    const opts = [];
    if (includeAll !== false) opts.push({ value: 'all', label: 'Tất cả' });
    (values || []).forEach(function (v) {
      const vv = String(v || '').trim();
      if (!vv) return;
      opts.push({ value: vv, label: vv });
    });
    return opts.map(function (o) {
      const selected = String(selectedValue || 'all') === o.value ? 'selected' : '';
      return '<option value="' + escapeHtml(o.value) + '" ' + selected + '>' + escapeHtml(o.label) + '</option>';
    }).join('');
  }

  function getAbilityBand(percent) {
    const p = Number(percent) || 0;
    if (p < 50) return { label: 'Yếu', color: '#ef4444' };
    if (p < 70) return { label: 'Trung bình', color: '#f59e0b' };
    if (p < 85) return { label: 'Khá', color: '#2563eb' };
    return { label: 'Tốt', color: '#059669' };
  }

  function matchesSearch(fields, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    return (fields || []).some(function (field) {
      return String(field || '').toLowerCase().includes(q);
    });
  }

  function makeRunKey(lessonPath, run) {
    return [lessonPath || '', run?.filename || '', run?.runNumber || '', run?.endedAt || run?.startedAt || ''].join('::');
  }

  function sortRunStudents(rows, mode) {
    return (rows || []).slice().sort(function (a, b) {
      const scoreDiff = (Number(b?.score10) || 0) - (Number(a?.score10) || 0);
      const timeA = Number.isFinite(Number(a?.rankTimeMs)) ? Number(a.rankTimeMs) : Number.POSITIVE_INFINITY;
      const timeB = Number.isFinite(Number(b?.rankTimeMs)) ? Number(b.rankTimeMs) : Number.POSITIVE_INFINITY;
      const timeDiff = timeA - timeB;
      if (mode === 'time') {
        if (timeDiff !== 0) return timeDiff;
        if (scoreDiff !== 0) return scoreDiff;
        return compareText(a?.name, b?.name);
      }
      if (mode === 'score') {
        if (scoreDiff !== 0) return scoreDiff;
        if (timeDiff !== 0) return timeDiff;
        return compareText(a?.name, b?.name);
      }
      if (scoreDiff !== 0) return scoreDiff;
      if (timeDiff !== 0) return timeDiff;
      return compareText(a?.name, b?.name);
    });
  }

  function exportStudentListCSV(rows) {
    const items = Array.isArray(rows) ? rows : [];
    const header = ['STT', 'Lớp', 'Họ tên', 'Môn', 'Tham gia', 'Không tham gia', 'Năng lực (%)', 'Điểm TB', 'Lần gần nhất'];
    const body = rows.map(function (row, index) {
      return [
        index + 1,
        row.class || '',
        row.name || '',
        row.subject || '',
        row.participatedCount || 0,
        row.missedCount || 0,
        row.avgPercent || 0,
        formatScore10(row.avgScore10),
        row.lastAt || ''
      ]
        .map(function (value) {
          return '"' + String(value ?? '').replace(/"/g, '""') + '"';
        })
        .join(',');
    });
    const csv = '\uFEFF' + header.join(',') + '\n' + body.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'danh-sach-hoc-sinh_' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function fetchDashboard(params) {
    const sp = new URLSearchParams();
    sp.set('includeFilters', '1');
    if (params?.grade && params.grade !== 'all') sp.set('grade', params.grade);
    if (params?.subject && params.subject !== 'all') sp.set('subject', params.subject);
    if (params?.className && params.className !== 'all') sp.set('class', params.className);

    const res = await fetch('/api/scores/dashboard?' + sp.toString());
    if (!res.ok) throw new Error('Không tải được dashboard điểm');
    const data = await res.json();
    if (!data || data.success !== true) throw new Error(data?.message || 'Không tải được dashboard điểm');
    return data;
  }

  async function deleteLessonHistoryRun(lessonPath, filename, runMeta) {
    const payload = { lessonPath: lessonPath, filename: filename };
    if (runMeta && typeof runMeta === 'object') {
      if (runMeta.startedAt) payload.startedAt = runMeta.startedAt;
      if (runMeta.endedAt) payload.endedAt = runMeta.endedAt;
      if (runMeta.isActivityOnly) payload.isActivityOnly = true;
    }
    const res = await fetch('/api/lesson/history/delete', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(function () { return null; });
    if (!res.ok || !data || data.success !== true) {
      throw new Error(data?.message || 'Không thể xóa lần giảng');
    }
    return data;
  }

  function renderStudentDetails(details) {
    const rows = Array.isArray(details) ? details.slice() : [];
    if (!rows.length) return '<em>Không có dữ liệu chi tiết</em>';
    rows.sort(function (a, b) {
      return String(b?.date || '').localeCompare(String(a?.date || ''));
    });
    return '<table class="scores-table sd-detail-tbl">' +
      '<thead><tr>' +
      '<th>Bài giảng</th><th>Khối</th><th>Môn</th>' +
      '<th style="text-align:right;">Điểm 10</th>' +
      '<th style="text-align:right;">%</th>' +
      '<th style="text-align:right;">Đúng</th>' +
      '<th style="text-align:right;">Sai</th>' +
      '<th>Thời gian</th>' +
      '<th>Ngày</th>' +
      '</tr></thead><tbody>' +
      rows.map(function (d) {
        const band = getAbilityBand(d?.percent);
        return '<tr>' +
          '<td>' + escapeHtml(d.lesson) + '</td>' +
          '<td>' + escapeHtml(d.grade) + '</td>' +
          '<td>' + escapeHtml(d.subject) + '</td>' +
          '<td style="text-align:right;font-weight:800;">' + escapeHtml(formatScore10(d.score10)) + '</td>' +
          '<td style="text-align:right;font-weight:900;color:' + band.color + ';">' + escapeHtml(d.percent) + '%</td>' +
          '<td style="text-align:right;">' + escapeHtml(d.correct) + '</td>' +
          '<td style="text-align:right;">' + escapeHtml(d.wrong) + '</td>' +
          '<td>' + escapeHtml(formatDuration(d.timeSpentText, d.timeSpentMs) || '-') + '</td>' +
          '<td><span class="scores-muted">' + escapeHtml(formatIsoDate(d.date)) + '</span></td>' +
          '</tr>';
      }).join('') +
      '</tbody></table>';
  }

  function renderRunStudentsTable(lessonPath, run, sortMode) {
    const rows = sortRunStudents(run?.students || [], sortMode);
    if (!rows.length) return '<div class="scores-muted">Không có học sinh trong lần giảng này.</div>';
    const key = makeRunKey(lessonPath, run);
    return '<table class="scores-table sd-run-students">' +
      '<thead><tr>' +
      '<th style="width:40px;text-align:center;">#</th>' +
      '<th style="width:80px;">Lớp</th>' +
      '<th>Học sinh</th>' +
      '<th style="width:90px;text-align:right;">Điểm 10</th>' +
      '<th style="width:80px;text-align:right;">%</th>' +
      '<th style="width:60px;text-align:right;">Đúng</th>' +
      '<th style="width:60px;text-align:right;">Sai</th>' +
      '<th style="width:110px;">Thời gian</th>' +
      '<th style="width:150px;">Hoàn thành</th>' +
      '</tr></thead><tbody>' +
      rows.map(function (student, index) {
        const band = getAbilityBand(student?.percent);
        return '<tr data-run-key="' + escapeHtml(key) + '">' +
          '<td style="text-align:center;font-weight:800;">' + (index + 1) + '</td>' +
          '<td style="font-weight:800;">' + escapeHtml(student.class) + '</td>' +
          '<td>' + escapeHtml(student.name) + (student.groupName ? '<div class="scores-muted">Nhóm: ' + escapeHtml(student.groupName) + '</div>' : '') + '</td>' +
          '<td style="text-align:right;font-weight:900;">' + escapeHtml(formatScore10(student.score10)) + '</td>' +
          '<td style="text-align:right;font-weight:900;color:' + band.color + ';">' + escapeHtml(student.percent) + '%</td>' +
          '<td style="text-align:right;">' + escapeHtml(student.correct) + '</td>' +
          '<td style="text-align:right;">' + escapeHtml(student.wrong) + '</td>' +
          '<td>' + escapeHtml(formatDuration(student.timeSpentText, student.timeSpentMs) || '-') + '</td>' +
          '<td><span class="scores-muted">' + escapeHtml(formatIsoDate(student.endedAt || student.submittedAt)) + '</span></td>' +
          '</tr>';
      }).join('') +
      '</tbody></table>';
  }

  function renderLessonRuns(lesson, state) {
    const runs = Array.isArray(lesson?.runs) ? lesson.runs : [];
    if (!runs.length) return '<div class="scores-muted">Bài giảng này chưa có lịch sử lần giảng.</div>';

    let html = '<div class="sd-run-toolbar">';
    html += '<div class="scores-muted">Chi tiết từng lần giảng. Mặc định đang xếp theo điểm rồi tới thời gian làm bài.</div>';
    html += '<div class="sd-run-sort-group">';
    html += '<button type="button" class="sd-run-sort ' + (state.runSortMode === 'score_time' ? 'active' : '') + '" data-sort="score_time">Điểm + thời gian</button>';
    html += '<button type="button" class="sd-run-sort ' + (state.runSortMode === 'score' ? 'active' : '') + '" data-sort="score">Theo điểm</button>';
    html += '<button type="button" class="sd-run-sort ' + (state.runSortMode === 'time' ? 'active' : '') + '" data-sort="time">Theo thời gian</button>';
    html += '</div>';
    html += '</div>';

    html += '<div class="sd-run-list">';
    runs.forEach(function (run, index) {
      const runKey = makeRunKey(lesson.lessonPath, run);
      const open = state.expandedRunKey === runKey;
      const band = getAbilityBand(run.avgPercent);
      html += '<div class="sd-run-card">';
      html += '<button type="button" class="sd-run-head' + (open ? ' open' : '') + '" data-run-key="' + escapeHtml(runKey) + '">';
      html += '<span class="sd-run-title">Lần giảng ' + escapeHtml(run.runNumber || (index + 1)) + (run.isLiveRun ? ' · đang diễn ra' : '') + '</span>';
      html += '<span class="sd-run-meta">' + escapeHtml(run.studentCount) + ' HS</span>';
      if (run.isActivityOnly) {
        html += '<span class="sd-run-meta">chưa có điểm</span>';
      }
      html += '<span class="sd-run-meta" style="color:' + band.color + ';">TB ' + escapeHtml(formatScore10(run.avgScore10)) + ' · ' + escapeHtml(run.avgPercent) + '%</span>';
      html += '<span class="sd-run-meta">TG TB ' + escapeHtml(run.avgTimeText || '-') + '</span>';
      html += '<span class="sd-run-meta">' + escapeHtml(formatIsoDate(run.endedAt || run.startedAt)) + '</span>';
      html += '</button>';
      if (open) {
        html += '<div class="sd-run-body">';
        html += '<div class="sd-run-body-actions">';
        html += '<button type="button" class="sd-run-delete" data-run-key="' + escapeHtml(runKey) + '" data-lesson-path="' + escapeHtml(lesson.lessonPath) + '" data-filename="' + escapeHtml(run.filename || '') + '" data-started-at="' + escapeHtml(run.startedAt || '') + '" data-ended-at="' + escapeHtml(run.endedAt || '') + '" data-is-activity-only="' + (run.isActivityOnly ? '1' : '0') + '"' + (state.deletingRunKey === runKey ? ' disabled' : '') + '>' + escapeHtml(state.deletingRunKey === runKey ? 'Đang xóa...' : 'Xóa lần giảng này') + '</button>';
        html += '</div>';
        if (run.isActivityOnly && (!Array.isArray(run.students) || run.students.length === 0)) {
          const act = run.activitySummary || {};
          html += '<div class="scores-muted" style="margin-bottom:8px;">Lần giảng này đã ghi hoạt động nhưng chưa có dữ liệu điểm chi tiết.</div>';
          html += '<div class="scores-muted">Tham gia: <b>' + escapeHtml(act.studentCount || 0) + '</b> HS · Join: <b>' + escapeHtml(act.joinCount || 0) + '</b> · Nộp bài: <b>' + escapeHtml(act.submitCount || 0) + '</b> · Chấm: <b>' + escapeHtml(act.gradeCount || 0) + '</b> · Điều hướng: <b>' + escapeHtml(act.navigateCount || 0) + '</b>' + (Number.isFinite(Number(act.lastSlideIndex)) ? (' · Slide cuối: <b>' + escapeHtml(act.lastSlideIndex) + '</b>') : '') + '</div>';
        } else {
          html += renderRunStudentsTable(lesson.lessonPath, run, state.runSortMode);
        }
        html += '</div>';
      }
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  function renderSubjectMatrix(subjectMatrix, rows) {
    const subjects = Array.isArray(subjectMatrix?.subjects) ? subjectMatrix.subjects : [];
    if (!rows.length) return '<div class="welcome-message" style="padding:30px;"><h3>Chưa có dữ liệu tổng hợp theo môn</h3></div>';

    let html = '<div class="scores-muted" style="margin-bottom:8px;">Bảng này cho biết năng lực trung bình của từng học sinh theo từng môn dựa trên toàn bộ các lần làm bài đã lưu.</div>';
    html += '<div class="sd-table-wrap"><table class="scores-table sd-matrix-table"><thead><tr>';
    html += '<th style="width:40px;text-align:center;">#</th>';
    html += '<th style="width:80px;">Lớp</th>';
    html += '<th style="min-width:200px;">Họ tên</th>';
    subjects.forEach(function (subject) {
      html += '<th style="min-width:110px;text-align:center;">' + escapeHtml(subject) + '</th>';
    });
    html += '<th style="width:90px;text-align:right;">TB chung</th>';
    html += '<th style="width:70px;text-align:right;">Lần</th>';
    html += '<th style="width:150px;">Gần nhất</th>';
    html += '</tr></thead><tbody>';
    rows.forEach(function (row, index) {
      const band = getAbilityBand(row.overallPercent);
      html += '<tr>';
      html += '<td style="text-align:center;font-weight:800;">' + (index + 1) + '</td>';
      html += '<td style="font-weight:800;">' + escapeHtml(row.class) + '</td>';
      html += '<td>' + escapeHtml(row.name) + '</td>';
      subjects.forEach(function (subject) {
        const cell = row?.subjects?.[subject];
        if (!cell || cell.avgPercent == null) {
          html += '<td style="text-align:center;color:#94a3b8;">-</td>';
          return;
        }
        const subjectBand = getAbilityBand(cell.avgPercent);
        html += '<td style="text-align:center;">' +
          '<div style="font-weight:900;color:' + subjectBand.color + ';">' + escapeHtml(cell.avgPercent) + '%</div>' +
          '<div class="scores-muted">' + escapeHtml(cell.attempts) + ' lần</div>' +
          '</td>';
      });
      html += '<td style="text-align:right;font-weight:900;color:' + band.color + ';">' + escapeHtml(row.overallPercent) + '%</td>';
      html += '<td style="text-align:right;">' + escapeHtml(row.attempts) + '</td>';
      html += '<td><span class="scores-muted">' + escapeHtml(formatIsoDate(row.lastAt)) + '</span></td>';
      html += '</tr>';
    });
    html += '</tbody></table></div>';
    return html;
  }

  function renderStudentGroups(students, state) {
    if (!students.length) {
      return '<div class="welcome-message" style="padding:30px;"><h3>Không tìm thấy học sinh phù hợp</h3></div>';
    }

    const grouped = new Map();
    students.forEach(function (student, index) {
      const cls = String(student?.class || 'N/A').trim() || 'N/A';
      if (!grouped.has(cls)) grouped.set(cls, []);
      grouped.get(cls).push({ student: student, index: index, key: cls + '||' + String(student?.name || '') });
    });

    let html = '<div class="scores-muted" style="margin-bottom:8px;">Danh sách lấy đủ từ Excel và kết quả đã lưu. Bấm từng lớp để thu gọn hoặc mở rộng, bấm từng học sinh để xem chi tiết bài đã làm.</div>';
    Array.from(grouped.entries()).sort(function (a, b) {
      return compareText(a[0], b[0]);
    }).forEach(function (entry) {
      const className = entry[0];
      const rows = entry[1];
      const collapsed = !!state.collapsedStudentClasses[className];
      const participatedStudents = rows.filter(function (item) { return Number(item.student?.participatedCount) > 0; }).length;
      const missedStudents = rows.filter(function (item) { return Number(item.student?.missedCount) > 0; }).length;
      html += '<div class="sd-class-group">';
      html += '<button type="button" class="sd-class-head' + (collapsed ? '' : ' open') + '" data-class-name="' + escapeHtml(className) + '">';
      html += '<span class="sd-class-title">Lớp ' + escapeHtml(className) + '</span>';
      html += '<span class="sd-class-meta">' + rows.length + ' học sinh</span>';
      html += '<span class="sd-class-meta">Tham gia: ' + participatedStudents + '</span>';
      html += '<span class="sd-class-meta">Không tham gia: ' + missedStudents + '</span>';
      html += '</button>';
      if (!collapsed) {
        html += '<div class="sd-class-body">';
        html += '<table class="scores-table"><thead><tr>';
        html += '<th style="width:40px;text-align:center;">#</th>';
        html += '<th>Họ và tên</th>';
        html += '<th style="min-width:140px;">Môn</th>';
        html += '<th style="width:80px;text-align:right;">Tham gia</th>';
        html += '<th style="width:110px;text-align:right;">Không tham gia</th>';
        html += '<th style="width:90px;text-align:right;">Năng lực</th>';
        html += '<th style="width:90px;text-align:right;">Điểm TB</th>';
        html += '<th style="width:150px;">Gần nhất</th>';
        html += '</tr></thead><tbody>';
        rows.forEach(function (item, rowIndex) {
          const student = item.student;
          const band = getAbilityBand(student.avgPercent);
          html += '<tr class="sd-student-row" data-student-key="' + escapeHtml(item.key) + '" style="cursor:pointer;">';
          html += '<td style="text-align:center;font-weight:800;">' + (rowIndex + 1) + '</td>';
          html += '<td>' + escapeHtml(student.name) + (student.isExtra ? '<div class="scores-muted">Ngoài danh sách Excel</div>' : '') + '</td>';
          html += '<td>' + escapeHtml(student.subject || '-') + '</td>';
          html += '<td style="text-align:right;font-weight:800;">' + escapeHtml(student.participatedCount || 0) + '</td>';
          html += '<td style="text-align:right;font-weight:800;">' + escapeHtml(student.missedCount || 0) + '</td>';
          html += '<td style="text-align:right;font-weight:900;color:' + band.color + ';">' + escapeHtml(student.avgPercent) + '%</td>';
          html += '<td style="text-align:right;font-weight:900;">' + escapeHtml(formatScore10(student.avgScore10)) + '</td>';
          html += '<td><span class="scores-muted">' + escapeHtml(formatIsoDate(student.lastAt)) + '</span></td>';
          html += '</tr>';
          html += '<tr class="sd-detail-row" data-student-key="' + escapeHtml(item.key) + '" style="display:none;"><td colspan="8" class="sd-detail-cell"></td></tr>';
        });
        html += '</tbody></table>';
        html += '</div>';
      }
      html += '</div>';
    });
    return html;
  }

  function render(container, state) {
    const summary = state?.data?.summary || {};
    const filters = state?.data?.filters || { grades: [], subjects: [], classes: [] };
    const allStudents = Array.isArray(state?.data?.students) ? state.data.students : [];
    const recentAll = Array.isArray(state?.data?.recentAttempts) ? state.data.recentAttempts : [];
    const lessonHistoryAll = Array.isArray(state?.data?.lessonHistory) ? state.data.lessonHistory : [];
    const subjectMatrix = state?.data?.subjectMatrix || { subjects: [], rows: [] };
    const searchText = String(state.searchText || '').trim().toLowerCase();

    const normalizedActiveTab = state.activeTab === 'matrix' ? 'students' : state.activeTab;
    const students = searchText
      ? allStudents.filter(function (s) {
          return matchesSearch([s?.class, s?.name, s?.scoreHistory, s?.subject], searchText);
        })
      : allStudents;

    const recent = searchText
      ? recentAll.filter(function (r) {
          return matchesSearch([r?.class, r?.name, r?.lessonTitle, r?.subject, r?.grade], searchText);
        })
      : recentAll;

    const lessonHistory = searchText
      ? lessonHistoryAll.filter(function (lesson) {
          if (matchesSearch([lesson?.lessonTitle, lesson?.subject, lesson?.grade], searchText)) return true;
          return (lesson?.runs || []).some(function (run) {
            return (run?.students || []).some(function (student) {
              return matchesSearch([student?.class, student?.name, student?.groupName], searchText);
            });
          });
        })
      : lessonHistoryAll;

    const activeTab = normalizedActiveTab || 'history';
    const liveRuns = lessonHistoryAll.reduce(function (sum, lesson) {
      return sum + (lesson?.runs || []).filter(function (run) { return !!run?.isLiveRun; }).length;
    }, 0);
    let html = '<div class="scores-dashboard-card">';
    html += '<div class="scores-dashboard-header">';
    html += '<div><div class="scores-dashboard-title">Thống kê lịch sử bài giảng</div>';
    html += '<div class="scores-dashboard-sub">Tập trung theo lần giảng và kết quả bài làm đã lưu · Cập nhật: ' + escapeHtml(formatIsoDate(state?.data?.generatedAt || '')) + '</div></div>';
    html += '<div style="display:flex;gap:6px;align-items:center;"><button id="sdExportCSV" type="button" title="Xuất danh sách học sinh" style="font-size:13px;padding:4px 10px;cursor:pointer;">Xuất CSV</button></div>';
    html += '</div>';
    html += '<div class="scores-dashboard-body">';

    html += '<div class="scores-dashboard-controls">';
    html += '<div><label>Khối</label><select id="sdGrade">' + buildSelectOptions(filters.grades, state.filters.grade, true) + '</select></div>';
    html += '<div><label>Môn</label><select id="sdSubject">' + buildSelectOptions(filters.subjects, state.filters.subject, true) + '</select></div>';
    html += '<div><label>Lớp</label><select id="sdClass">' + buildSelectOptions(filters.classes, state.filters.className, true) + '</select></div>';
    html += '<div><label>Tìm nhanh</label><input id="sdSearch" type="text" placeholder="Tên HS, lớp hoặc bài giảng..." value="' + escapeHtml(state.searchText || '') + '" style="padding:5px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:13px;width:220px;"></div>';
    html += '<div><label>&nbsp;</label><button id="sdRefresh" type="button">Tải lại</button></div>';
    html += '</div>';

    html += '<div class="sd-inline-summary">';
    html += '<span class="sd-inline-item">Bài có điểm: <strong>' + escapeHtml(summary.lessonsWithScores || 0) + '</strong></span>';
    html += '<span class="sd-inline-item">Bài đã mở: <strong>' + escapeHtml(summary.lessonsOpened || 0) + '</strong></span>';
    html += '<span class="sd-inline-item">Lần mở bài: <strong>' + escapeHtml(summary.lessonOpens || 0) + '</strong></span>';
    html += '<span class="sd-inline-item">Lần làm bài: <strong>' + escapeHtml(summary.attempts || 0) + '</strong></span>';
    html += '<span class="sd-inline-item">HS tham gia: <strong>' + escapeHtml(summary.participants || 0) + '</strong></span>';
    html += '<span class="sd-inline-item">Học sinh: <strong>' + escapeHtml(summary.students || 0) + '</strong></span>';
    html += '<span class="sd-inline-item">Điểm TB: <strong style="color:' + getAbilityBand(summary.overallPercent).color + ';">' + escapeHtml(formatScore10(summary.overallScore10)) + '</strong></span>';
    html += '<span class="sd-inline-item">Năng lực TB: <strong style="color:' + getAbilityBand(summary.overallPercent).color + ';">' + escapeHtml(summary.overallPercent || 0) + '%</strong></span>';
    html += '<span class="sd-inline-item">Lần giảng đang mở: <strong>' + escapeHtml(liveRuns) + '</strong></span>';
    html += '</div>';

    html += '<div class="sd-tabs">';
    html += '<button class="sd-tab ' + (activeTab === 'history' ? 'active' : '') + '" data-tab="history">Lịch sử bài giảng (' + lessonHistory.length + ')</button>';
    html += '<button class="sd-tab ' + (activeTab === 'students' ? 'active' : '') + '" data-tab="students">Học sinh (' + students.length + ')</button>';
    html += '<button class="sd-tab ' + (activeTab === 'recent' ? 'active' : '') + '" data-tab="recent">Bài làm gần đây (' + recent.length + ')</button>';
    html += '</div>';

    html += '<div class="sd-tab-content">';

    if (activeTab === 'history') {
      if (!lessonHistory.length) {
        html += '<div class="welcome-message" style="padding:30px;"><h3>Chưa có lịch sử bài giảng phù hợp bộ lọc hiện tại</h3></div>';
      } else {
        html += '<div class="scores-muted" style="margin-bottom:8px;">Bấm vào từng bài giảng để xem các lần giảng đã lưu. Trong mỗi lần giảng có thể đổi cách xếp học sinh theo điểm hoặc theo thời gian làm bài.</div>';
        html += '<table class="scores-table"><thead><tr>';
        html += '<th style="width:40px;text-align:center;">#</th>';
        html += '<th>Bài giảng</th>';
        html += '<th style="width:70px;">Khối</th>';
        html += '<th style="width:110px;">Môn</th>';
        html += '<th style="width:70px;text-align:right;">Lần giảng</th>';
        html += '<th style="width:70px;text-align:right;">Lượt làm</th>';
        html += '<th style="width:90px;text-align:right;">Điểm TB</th>';
        html += '<th style="width:90px;text-align:right;">TG TB</th>';
        html += '<th style="width:150px;">Lần cuối</th>';
        html += '<th style="width:130px;text-align:right;">Thao tác</th>';
        html += '</tr></thead><tbody>';
        lessonHistory.forEach(function (lesson, index) {
          const open = state.expandedLessonPath === lesson.lessonPath;
          const band = getAbilityBand(lesson.avgPercent);
          const firstRunKey = lesson.runs && lesson.runs.length ? makeRunKey(lesson.lessonPath, lesson.runs[0]) : '';
          html += '<tr class="sd-lesson-row' + (open ? ' sd-expanded' : '') + '" data-lesson-path="' + escapeHtml(lesson.lessonPath) + '" data-first-run-key="' + escapeHtml(firstRunKey) + '" style="cursor:pointer;">';
          html += '<td style="text-align:center;font-weight:800;">' + (index + 1) + '</td>';
          html += '<td><div style="font-weight:800;">' + escapeHtml(lesson.lessonTitle) + '</div><div class="scores-muted">' + escapeHtml(lesson.studentCount) + ' HS khác nhau · ' + escapeHtml(lesson.attemptsCount) + ' lượt lưu</div></td>';
          html += '<td>' + escapeHtml(lesson.grade) + '</td>';
          html += '<td>' + escapeHtml(lesson.subject) + '</td>';
          html += '<td style="text-align:right;">' + escapeHtml(lesson.openedCount || lesson.runCount) + '</td>';
          html += '<td style="text-align:right;">' + escapeHtml(lesson.attemptsCount) + '</td>';
          html += '<td style="text-align:right;font-weight:900;color:' + band.color + ';">' + escapeHtml(formatScore10(lesson.avgScore10)) + ' · ' + escapeHtml(lesson.avgPercent) + '%</td>';
          html += '<td style="text-align:right;">' + escapeHtml(lesson.avgTimeText || '-') + '</td>';
          html += '<td><span class="scores-muted">' + escapeHtml(formatIsoDate(lesson.lastAt)) + '</span></td>';
          html += '<td style="text-align:right;">' +
            '<button type="button" class="sd-lesson-delete" data-lesson-path="' + escapeHtml(lesson.lessonPath) + '"' +
            (state.deletingLessonPath === lesson.lessonPath ? ' disabled' : '') + '>' +
            escapeHtml(state.deletingLessonPath === lesson.lessonPath ? 'Đang xóa...' : 'Xóa lịch sử') +
            '</button>' +
            '</td>';
          html += '</tr>';
          html += '<tr class="sd-lesson-detail-row" data-lesson-path="' + escapeHtml(lesson.lessonPath) + '" style="display:' + (open ? '' : 'none') + ';"><td colspan="10" class="sd-detail-cell">' + renderLessonRuns(lesson, state) + '</td></tr>';
        });
        html += '</tbody></table>';
      }
    }

    if (activeTab === 'students') {
      html += renderStudentGroups(students, state);
    }

    if (activeTab === 'recent') {
      if (!recent.length) {
        html += '<div class="welcome-message" style="padding:30px;"><h3>Chưa có bài làm gần đây</h3></div>';
      } else {
        html += '<table class="scores-table"><thead><tr>';
        html += '<th style="width:150px;">Thời điểm</th>';
        html += '<th style="width:70px;">Khối</th>';
        html += '<th style="width:110px;">Môn</th>';
        html += '<th>Bài giảng</th>';
        html += '<th style="width:80px;">Lớp</th>';
        html += '<th>Học sinh</th>';
        html += '<th style="width:90px;text-align:right;">Điểm 10</th>';
        html += '<th style="width:80px;text-align:right;">%</th>';
        html += '<th style="width:110px;">Thời gian</th>';
        html += '</tr></thead><tbody>';
        recent.slice(0, 80).forEach(function (row) {
          const band = getAbilityBand(row.percent);
          html += '<tr>';
          html += '<td><span class="scores-muted">' + escapeHtml(formatIsoDate(row.endedAt || row.startedAt)) + '</span></td>';
          html += '<td>' + escapeHtml(row.grade) + '</td>';
          html += '<td>' + escapeHtml(row.subject) + '</td>';
          html += '<td>' + escapeHtml(row.lessonTitle) + (row.isLiveRun ? '<div class="scores-muted">Đang diễn ra</div>' : '') + '</td>';
          html += '<td style="font-weight:800;">' + escapeHtml(row.class) + '</td>';
          html += '<td>' + escapeHtml(row.name) + '</td>';
          html += '<td style="text-align:right;font-weight:900;">' + escapeHtml(formatScore10(row.score10)) + '</td>';
          html += '<td style="text-align:right;font-weight:900;color:' + band.color + ';">' + escapeHtml(row.percent) + '%</td>';
          html += '<td>' + escapeHtml(formatDuration(row.timeSpentText, row.timeSpentMs) || '-') + '</td>';
          html += '</tr>';
        });
        html += '</tbody></table>';
      }
    }

    html += '</div>';
    html += '</div>';
    html += '</div>';
    container.innerHTML = html;

    const gradeSel = container.querySelector('#sdGrade');
    const subjectSel = container.querySelector('#sdSubject');
    const classSel = container.querySelector('#sdClass');
    const refreshBtn = container.querySelector('#sdRefresh');
    const searchInput = container.querySelector('#sdSearch');
    const exportBtn = container.querySelector('#sdExportCSV');

    const triggerReload = function () {
      state.filters = {
        grade: gradeSel ? gradeSel.value : 'all',
        subject: subjectSel ? subjectSel.value : 'all',
        className: classSel ? classSel.value : 'all'
      };
      state.expandedLessonPath = '';
      state.expandedRunKey = '';
      state.onChange(state.filters);
    };

    if (gradeSel) gradeSel.addEventListener('change', triggerReload);
    if (subjectSel) subjectSel.addEventListener('change', triggerReload);
    if (classSel) classSel.addEventListener('change', triggerReload);
    if (refreshBtn) refreshBtn.addEventListener('click', triggerReload);

    let searchTimer = null;
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.searchText = searchInput.value;
          render(container, state);
        }, 200);
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        exportStudentListCSV(students || []);
      });
    }

    container.querySelectorAll('.sd-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeTab = btn.dataset.tab || 'history';
        render(container, state);
      });
    });

    const studentByKey = new Map(students.map(function (student) {
      return [String(student.class || '') + '||' + String(student.name || ''), student];
    }));

    container.querySelectorAll('.sd-class-head').forEach(function (button) {
      button.addEventListener('click', function () {
        const className = button.dataset.className || '';
        state.collapsedStudentClasses[className] = !state.collapsedStudentClasses[className];
        render(container, state);
      });
    });

    container.querySelectorAll('.sd-student-row').forEach(function (row) {
      row.addEventListener('click', function () {
        const studentKey = row.dataset.studentKey || '';
        const detailRow = container.querySelector('.sd-detail-row[data-student-key="' + studentKey + '"]');
        if (!detailRow) return;
        const isOpen = detailRow.style.display !== 'none';
        container.querySelectorAll('.sd-detail-row').forEach(function (item) { item.style.display = 'none'; });
        container.querySelectorAll('.sd-student-row').forEach(function (item) { item.classList.remove('sd-expanded'); });
        if (!isOpen) {
          detailRow.style.display = '';
          row.classList.add('sd-expanded');
          const cell = detailRow.querySelector('.sd-detail-cell');
          const student = studentByKey.get(studentKey);
          if (cell && student) cell.innerHTML = renderStudentDetails(student.details);
        }
      });
    });

    container.querySelectorAll('.sd-lesson-row').forEach(function (row) {
      row.addEventListener('click', function () {
        const lessonPath = row.dataset.lessonPath || '';
        const firstRunKey = row.dataset.firstRunKey || '';
        if (state.expandedLessonPath === lessonPath) {
          state.expandedLessonPath = '';
          state.expandedRunKey = '';
        } else {
          state.expandedLessonPath = lessonPath;
          state.expandedRunKey = firstRunKey;
        }
        render(container, state);
      });
    });

    container.querySelectorAll('.sd-run-head').forEach(function (button) {
      button.addEventListener('click', function () {
        const runKey = button.dataset.runKey || '';
        state.expandedRunKey = state.expandedRunKey === runKey ? '' : runKey;
        render(container, state);
      });
    });

    container.querySelectorAll('.sd-run-sort').forEach(function (button) {
      button.addEventListener('click', function () {
        state.runSortMode = button.dataset.sort || 'score_time';
        render(container, state);
      });
    });

    container.querySelectorAll('.sd-run-delete').forEach(function (button) {
      button.addEventListener('click', async function (event) {
        event.preventDefault();
        event.stopPropagation();
        const runKey = button.dataset.runKey || '';
        const lessonPath = button.dataset.lessonPath || '';
        const filename = button.dataset.filename || '';
        const startedAt = button.dataset.startedAt || '';
        const endedAt = button.dataset.endedAt || '';
        const isActivityOnly = button.dataset.isActivityOnly === '1';
        if (!lessonPath || !filename) return;
        const ok = window.confirm('Xóa toàn bộ điểm của lần giảng này? Thao tác này sẽ xóa file điểm của run đã chọn.');
        if (!ok) return;
        try {
          state.deletingRunKey = runKey;
          render(container, state);
          await deleteLessonHistoryRun(lessonPath, filename, { startedAt: startedAt, endedAt: endedAt, isActivityOnly: isActivityOnly });
          if (state.expandedRunKey === runKey) state.expandedRunKey = '';
          await state.onChange(state.filters);
        } catch (error) {
          state.deletingRunKey = '';
          render(container, state);
          window.alert(error?.message || 'Không thể xóa lần giảng');
        }
      });
    });

    container.querySelectorAll('.sd-lesson-delete').forEach(function (button) {
      button.addEventListener('click', async function (event) {
        event.preventDefault();
        event.stopPropagation();
        const lessonPath = button.dataset.lessonPath || '';
        if (!lessonPath) return;
        const lesson = lessonHistoryAll.find(function (item) {
          return String(item?.lessonPath || '') === lessonPath;
        });
        const runs = Array.isArray(lesson?.runs) ? lesson.runs : [];
        if (!runs.length) {
          window.alert('Bài giảng này chưa có lịch sử để xóa.');
          return;
        }
        const ok = window.confirm('Xóa toàn bộ lịch sử của bài giảng này?\nThao tác sẽ xóa tất cả các lần giảng đã lưu.');
        if (!ok) return;
        try {
          state.deletingLessonPath = lessonPath;
          render(container, state);
          for (const run of runs) {
            if (!run?.filename) continue;
            await deleteLessonHistoryRun(lessonPath, run.filename, {
              startedAt: run.startedAt || '',
              endedAt: run.endedAt || '',
              isActivityOnly: !!run.isActivityOnly
            });
          }
          if (state.expandedLessonPath === lessonPath) {
            state.expandedLessonPath = '';
            state.expandedRunKey = '';
          }
          state.deletingLessonPath = '';
          await state.onChange(state.filters);
        } catch (error) {
          state.deletingLessonPath = '';
          render(container, state);
          window.alert(error?.message || 'Không thể xóa lịch sử bài giảng');
        }
      });
    });
  }

  async function mount(mountEl) {
    const container = mountEl;
    if (!container) return;

    if (!document.getElementById('sd-extra-styles')) {
      const style = document.createElement('style');
      style.id = 'sd-extra-styles';
      style.textContent =
        '.sd-tabs{display:flex;gap:4px;margin:10px 0 0;border-bottom:1px solid #dbe4ee;flex-wrap:wrap;}' +
        '.sd-tab{background:none;border:none;padding:8px 14px;font-size:13px;font-weight:700;cursor:pointer;border-bottom:3px solid transparent;color:#64748b;transition:all .15s;}' +
        '.sd-tab:hover{color:#0f172a;}' +
        '.sd-tab.active{color:#0f172a;border-bottom-color:#2563eb;}' +
        '.sd-tab-content{margin-top:12px;}' +
        '.sd-inline-summary{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:#475569;padding:6px 0 2px;border-top:1px dashed #e2e8f0;border-bottom:1px dashed #e2e8f0;}' +
        '.sd-inline-item strong{font-size:13px;color:#0f172a;}' +
        '.sd-student-row:hover,.sd-lesson-row:hover{background:#f8fbff!important;}' +
        '.sd-student-row.sd-expanded,.sd-lesson-row.sd-expanded{background:#eff6ff!important;}' +
        '.sd-detail-cell{padding:12px 14px!important;background:#f8fafc;border-left:3px solid #2563eb;}' +
        '.sd-detail-tbl,.sd-run-students{font-size:12px!important;margin:0!important;}' +
        '.sd-detail-tbl th,.sd-detail-tbl td,.sd-run-students th,.sd-run-students td{padding:5px 8px!important;}' +
        '.sd-run-toolbar{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap;}' +
        '.sd-run-sort-group{display:flex;gap:6px;flex-wrap:wrap;}' +
        '.sd-run-sort{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;}' +
        '.sd-run-sort.active{background:#dbeafe;border-color:#93c5fd;color:#1d4ed8;}' +
        '.sd-run-list{display:grid;gap:8px;}' +
        '.sd-run-card{border:1px solid #dbe4ee;border-radius:10px;overflow:hidden;background:#fff;}' +
        '.sd-run-head{width:100%;display:flex;gap:12px;align-items:center;flex-wrap:wrap;border:none;background:#fff;padding:10px 12px;cursor:pointer;text-align:left;}' +
        '.sd-run-head.open{background:#eff6ff;}' +
        '.sd-run-title{font-weight:900;color:#0f172a;}' +
        '.sd-run-meta{font-size:12px;color:#475569;}' +
        '.sd-run-body{padding:0 10px 10px;}' +
        '.sd-run-body-actions{display:flex;justify-content:flex-end;padding:8px 0;}' +
        '.sd-run-delete{border:1px solid #fecaca;background:#fff1f2;color:#b91c1c;border-radius:8px;padding:5px 10px;font-size:12px;font-weight:800;cursor:pointer;}' +
        '.sd-run-delete[disabled]{opacity:.65;cursor:wait;}' +
        '.sd-lesson-delete{border:1px solid #fecaca;background:#fff1f2;color:#b91c1c;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:800;cursor:pointer;}' +
        '.sd-lesson-delete[disabled]{opacity:.65;cursor:wait;}' +
        '.sd-class-group{border:1px solid #dbe4ee;border-radius:10px;overflow:hidden;background:#fff;margin-bottom:10px;}' +
        '.sd-class-head{width:100%;display:flex;gap:12px;align-items:center;flex-wrap:wrap;border:none;background:#f8fafc;padding:10px 12px;cursor:pointer;text-align:left;}' +
        '.sd-class-head.open{background:#eff6ff;}' +
        '.sd-class-title{font-weight:900;color:#0f172a;}' +
        '.sd-class-meta{font-size:12px;color:#475569;}' +
        '.sd-class-body{padding:0;}' +
        '.sd-table-wrap{overflow:auto;}' +
        '.sd-matrix-table td,.sd-matrix-table th{white-space:nowrap;}' +
        '@media (max-width: 900px){.sd-inline-summary{gap:8px;}.sd-run-head{align-items:flex-start;}.sd-run-meta{display:block;}.sd-class-head{align-items:flex-start;}}';
      document.head.appendChild(style);
    }

    const state = {
      filters: { grade: 'all', subject: 'all', className: 'all' },
      data: null,
      searchText: '',
      activeTab: 'history',
      expandedLessonPath: '',
      expandedRunKey: '',
      deletingRunKey: '',
      deletingLessonPath: '',
      collapsedStudentClasses: {},
      runSortMode: 'score_time',
      onChange: async function (nextFilters) {
        state.filters = nextFilters;
        await loadAndRender();
      }
    };

    async function loadAndRender() {
      container.innerHTML =
        '<div class="scores-dashboard-card">' +
        '<div class="scores-dashboard-header"><div>' +
        '<div class="scores-dashboard-title">Thống kê lịch sử bài giảng</div>' +
        '<div class="scores-dashboard-sub">Đang tải dữ liệu...</div>' +
        '</div></div>' +
        '<div class="scores-dashboard-body">' +
        '<div class="welcome-message" style="padding:36px 10px;"><h3 style="font-size:22px;">Đang tổng hợp kết quả...</h3></div>' +
        '</div></div>';

      try {
        state.data = await fetchDashboard(state.filters);
        render(container, state);
      } catch (e) {
        container.innerHTML =
          '<div class="scores-dashboard-card">' +
          '<div class="scores-dashboard-header"><div>' +
          '<div class="scores-dashboard-title">Thống kê lịch sử bài giảng</div>' +
          '<div class="scores-dashboard-sub">Không tải được dữ liệu</div>' +
          '</div></div>' +
          '<div class="scores-dashboard-body">' +
          '<div class="welcome-message" style="padding:36px 10px;">' +
          '<h3 style="font-size:22px;color:#ef4444;">Lỗi tải dashboard</h3>' +
          '<p class="scores-muted">' + escapeHtml(e?.message || String(e || '')) + '</p>' +
          '</div></div></div>';
      }
    }

    await loadAndRender();
  }

  window.ScoreDashboard = { mount: mount };
})();
