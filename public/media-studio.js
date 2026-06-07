(function () {
  'use strict';

  var ui = {};
  var state = {
    videoUrl: '',
    videoIsAsset: false,
    musicUrl: '',
    musicIsAsset: false,
    videoDuration: 0,
    musicDuration: 0,
    mediaAssets: [],
    expandedFolders: {},
    assetTrackSlots: [],
    previewCompact: true,
    segments: [],
    overlayClips: [],
    audioClips: [],
    selectedOverlayId: '',
    playing: false,
    playheadOutput: 0,
    lastTickTs: 0,
    rafId: 0,
    exportRaf: 0,
    dragSegmentIndex: -1,
    dragStripVideoIndex: -1,
    pointerAction: null,
    uid: 1,
    timelineZoom: 1,
    trackHeightScale: 1,
    snapEnabled: true,
    selectedClip: null,
    history: [],
    future: []
  };

  var previewVideo = document.createElement('video');
  previewVideo.crossOrigin = 'anonymous';
  previewVideo.preload = 'auto';

  var previewMusic = document.createElement('audio');
  previewMusic.crossOrigin = 'anonymous';
  previewMusic.preload = 'auto';

  var audioViz = {
    ctx: null,
    sourceNode: null,
    analyser: null,
    fftData: null,
    rafId: 0,
    meydaAnalyzer: null,
    spectralCentroidHz: 0,
    wave: null,
    currentWaveUrl: ''
  };

  function $(id) { return document.getElementById(id); }

  function createId(prefix) {
    state.uid += 1;
    return prefix + state.uid;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function fmt(sec) {
    var s = Number(sec) || 0;
    var m = Math.floor(s / 60);
    var r = s - m * 60;
    var mm = String(m).padStart(2, '0');
    var ss = (r < 10 ? '0' : '') + r.toFixed(1);
    return mm + ':' + ss;
  }

  function setStatus(msg, isErr) {
    ui.statusBox.textContent = msg;
    ui.statusBox.style.background = isErr ? '#fef2f2' : '#f8fafc';
    ui.statusBox.style.color = isErr ? '#b91c1c' : '#475569';
    ui.statusBox.style.borderColor = isErr ? '#fecaca' : '#e2e8f0';
  }

  function setElementVisible(el, visible) {
    if (!el) return;
    el.classList.toggle('is-hidden', !visible);
  }

  function cloneData(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function getMediaType(fileLike) {
    var mime = String((fileLike && fileLike.type) || '').toLowerCase();
    if (mime.indexOf('video/') === 0) return 'video';
    if (mime.indexOf('audio/') === 0) return 'audio';
    if (mime.indexOf('image/') === 0) return 'image';
    var name = String((fileLike && fileLike.name) || '').toLowerCase();
    if (/\.(mp4|mov|mkv|avi|webm|m4v)$/i.test(name)) return 'video';
    if (/\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(name)) return 'audio';
    if (/\.(png|jpg|jpeg|gif|webp|bmp|svg)$/i.test(name)) return 'image';
    return '';
  }

  function fmtShort(sec) {
    var s = Math.max(0, Number(sec) || 0);
    if (s <= 0) return '0.0s';
    if (s < 60) return s.toFixed(1) + 's';
    var m = Math.floor(s / 60);
    return m + 'm ' + (s - m * 60).toFixed(1) + 's';
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readAssetDragId(e) {
    if (!e || !e.dataTransfer) return '';
    var id = String(e.dataTransfer.getData('application/x-media-asset') || '').trim();
    if (id) return id;
    var txt = String(e.dataTransfer.getData('text/plain') || '').trim();
    if (txt.indexOf('asset:') === 0) return txt.slice(6);
    return '';
  }

  function findAssetById(id) {
    return state.mediaAssets.find(function (a) { return a.id === id; }) || null;
  }

  function getAssetRelPath(asset) {
    return String((asset && asset.relPath) || (asset && asset.name) || '').replace(/\\/g, '/');
  }

  function sortByName(a, b) {
    return String(a.name || '').localeCompare(String(b.name || ''), 'vi', { sensitivity: 'base' });
  }

  function findAssetSlotById(id) {
    return state.assetTrackSlots.find(function (s) { return s.id === id; }) || null;
  }

  function getSlotLabel(idx) {
    return 'Track ' + (idx + 4);
  }

  function clearAssetAssignment(assetId) {
    state.assetTrackSlots.forEach(function (slot) {
      if (slot.videoAssetId === assetId) {
        slot.videoAssetId = '';
        slot.videoStartOut = 0;
      }
      if (slot.audioAssetId === assetId) {
        slot.audioAssetId = '';
        slot.audioStartOut = 0;
      }
      if (slot.imageAssetId === assetId) {
        slot.imageAssetId = '';
        slot.imageStartOut = 0;
      }
    });
  }

  function createEmptyAssetTrackSlot() {
    return {
      id: createId('trk'),
      videoAssetId: '',
      audioAssetId: '',
      imageAssetId: '',
      videoStartOut: 0,
      audioStartOut: 0,
      imageStartOut: 0,
      muted: false,
      solo: false,
      locked: false
    };
  }

  function getTrackAssetSlotKey(type) {
    if (type === 'video') return 'videoAssetId';
    if (type === 'audio') return 'audioAssetId';
    if (type === 'image') return 'imageAssetId';
    return '';
  }

  function getTrackAssetStartKey(type) {
    if (type === 'video') return 'videoStartOut';
    if (type === 'audio') return 'audioStartOut';
    if (type === 'image') return 'imageStartOut';
    return '';
  }

  function assignAssetToSlot(assetId, slotId) {
    var asset = findAssetById(assetId);
    if (!asset) return false;

    var currentSlot = state.assetTrackSlots.find(function (s) {
      return s.videoAssetId === assetId || s.audioAssetId === assetId || s.imageAssetId === assetId;
    }) || null;
    if (currentSlot && currentSlot.locked) return false;

    var slot = slotId ? findAssetSlotById(slotId) : null;
    if (!slot) {
      slot = createEmptyAssetTrackSlot();
      state.assetTrackSlots.push(slot);
    }
    if (slot.locked) return false;

    var startOut = 0;
    if (currentSlot) {
      if (asset.type === 'video') startOut = Number(currentSlot.videoStartOut) || 0;
      if (asset.type === 'audio') startOut = Number(currentSlot.audioStartOut) || 0;
      if (asset.type === 'image') startOut = Number(currentSlot.imageStartOut) || 0;
    }

    clearAssetAssignment(assetId);
    if (asset.type === 'video') slot.videoAssetId = assetId;
    if (asset.type === 'audio') slot.audioAssetId = assetId;
    if (asset.type === 'image') slot.imageAssetId = assetId;
    if (asset.type === 'video') slot.videoStartOut = startOut;
    if (asset.type === 'audio') slot.audioStartOut = startOut;
    if (asset.type === 'image') slot.imageStartOut = startOut;
    return true;
  }

  function normalizeAssetTrackSlots() {
    state.assetTrackSlots.forEach(function (slot) {
      if (typeof slot.muted !== 'boolean') slot.muted = false;
      if (typeof slot.solo !== 'boolean') slot.solo = false;
      if (typeof slot.locked !== 'boolean') slot.locked = false;
      if (!slot.videoAssetId) slot.videoAssetId = '';
      if (!slot.audioAssetId) slot.audioAssetId = '';
      if (!slot.imageAssetId) slot.imageAssetId = '';
      if (!Number.isFinite(Number(slot.videoStartOut))) slot.videoStartOut = 0;
      if (!Number.isFinite(Number(slot.audioStartOut))) slot.audioStartOut = 0;
      if (!Number.isFinite(Number(slot.imageStartOut))) slot.imageStartOut = 0;
    });
  }

  function moveAssetTrack(slotId, delta) {
    var idx = state.assetTrackSlots.findIndex(function (s) { return s.id === slotId; });
    if (idx < 0) return;
    var next = clamp(idx + delta, 0, state.assetTrackSlots.length - 1);
    if (next === idx) return;
    var item = state.assetTrackSlots.splice(idx, 1)[0];
    state.assetTrackSlots.splice(next, 0, item);
    renderAssetTracks();
    renderAssetTable();
  }

  function hasSoloTrack() {
    return state.assetTrackSlots.some(function (s) { return !!s.solo; });
  }

  function isTrackAudible(slot) {
    if (!slot) return false;
    if (slot.muted) return false;
    if (hasSoloTrack() && !slot.solo) return false;
    return true;
  }

  async function applyTrackPairToPreview(slotId) {
    var slot = findAssetSlotById(slotId);
    if (!slot) return;
    var idx = state.assetTrackSlots.findIndex(function (s) { return s.id === slotId; });
    var label = idx >= 0 ? getSlotLabel(idx) : 'track';

    var v = slot.videoAssetId ? findAssetById(slot.videoAssetId) : null;
    var a = slot.audioAssetId ? findAssetById(slot.audioAssetId) : null;

    releaseCurrentVideoUrl();
    releaseCurrentMusicUrl();

    if (v) {
      await loadVideoSource(v.url, v.name + ' (' + getAssetTrackName(v.id) + ')', true);
    } else {
      await loadVideoSource('', '', false);
    }

    if (a && isTrackAudible(slot)) {
      await loadMusicSource(a.url, a.name + ' (' + getAssetTrackName(a.id) + ')', true);
    } else {
      await loadMusicSource('', '', false);
    }

    setStatus('Da ap dung cap media cua ' + label + '.', false);
  }

  function getAssetTrackName(assetId) {
    for (var i = 0; i < state.assetTrackSlots.length; i += 1) {
      var s = state.assetTrackSlots[i];
      if (s.videoAssetId === assetId || s.audioAssetId === assetId || s.imageAssetId === assetId) return getSlotLabel(i);
    }
    return '-';
  }

  function probeAssetMetadata(url, kind) {
    return new Promise(function (resolve) {
      var el = document.createElement(kind === 'video' ? 'video' : (kind === 'audio' ? 'audio' : 'img'));
      if (kind !== 'image') el.preload = 'metadata';
      var done = function () {
        el.removeEventListener(kind === 'image' ? 'load' : 'loadedmetadata', done);
        el.removeEventListener('error', done);
        resolve({
          duration: kind === 'image' ? 3 : (Number(el.duration) || 0),
          width: Number(el.videoWidth || el.naturalWidth) || 0,
          height: Number(el.videoHeight || el.naturalHeight) || 0
        });
      };
      el.addEventListener(kind === 'image' ? 'load' : 'loadedmetadata', done);
      el.addEventListener('error', done);
      el.src = url;
    });
  }

  function captureTracksState() {
    return {
      segments: cloneData(state.segments),
      overlayClips: cloneData(state.overlayClips),
      audioClips: cloneData(state.audioClips),
      selectedOverlayId: state.selectedOverlayId || '',
      selectedClip: state.selectedClip ? cloneData(state.selectedClip) : null
    };
  }

  function restoreTracksState(snapshot) {
    if (!snapshot) return;
    state.segments = Array.isArray(snapshot.segments) ? cloneData(snapshot.segments) : [];
    state.overlayClips = Array.isArray(snapshot.overlayClips) ? cloneData(snapshot.overlayClips) : [];
    state.audioClips = Array.isArray(snapshot.audioClips) ? cloneData(snapshot.audioClips) : [];
    state.selectedOverlayId = String(snapshot.selectedOverlayId || '');
    state.selectedClip = snapshot.selectedClip ? cloneData(snapshot.selectedClip) : null;
  }

  function pushHistory() {
    state.history.push(captureTracksState());
    if (state.history.length > 80) state.history.shift();
    state.future = [];
  }

  function undoHistory() {
    if (!state.history.length) {
      setStatus('Khong con thao tac de Undo.', true);
      return;
    }
    state.future.push(captureTracksState());
    var prev = state.history.pop();
    restoreTracksState(prev);
    renderAll();
    setStatus('Da Undo.', false);
  }

  function redoHistory() {
    if (!state.future.length) {
      setStatus('Khong con thao tac de Redo.', true);
      return;
    }
    state.history.push(captureTracksState());
    var next = state.future.pop();
    restoreTracksState(next);
    renderAll();
    setStatus('Da Redo.', false);
  }

  function setSelectedClip(track, id) {
    if (!track || !id) {
      state.selectedClip = null;
      state.selectedOverlayId = '';
      return;
    }
    state.selectedClip = { track: track, id: id };
    if (track === 'overlay') state.selectedOverlayId = id;
  }

  function clearSelectedClip() {
    state.selectedClip = null;
    state.selectedOverlayId = '';
  }

  function getZoom() {
    return clamp(Number(state.timelineZoom) || 1, 0.5, 4);
  }

  function setZoom(next) {
    state.timelineZoom = clamp(Number(next) || 1, 0.5, 4);
    if (ui.zoomValue) {
      ui.zoomValue.textContent = Math.round(state.timelineZoom * 100) + '%';
    }
    if (ui.timelineZoomRange) {
      ui.timelineZoomRange.value = String(Math.round(state.timelineZoom * 100));
    }
    updateTimelineGeometry();
    renderAssetTracks();
    syncTimeUi();
  }

  function setTrackHeightScale(next) {
    state.trackHeightScale = clamp(Number(next) || 0.2, 0.2, 1.2);
    var px = 24 * state.trackHeightScale;
    document.documentElement.style.setProperty('--asset-line-height', px.toFixed(2) + 'px');

    if (ui.trackHeightRange) {
      ui.trackHeightRange.value = String(Math.round(state.trackHeightScale * 100));
    }

    var compact = state.trackHeightScale <= 0.7;
    var mini = state.trackHeightScale <= 0.45;
    document.body.classList.toggle('is-track-compact', compact);
    document.body.classList.toggle('is-track-mini', mini);

    if (ui.btnToggleTrackCompact) {
      ui.btnToggleTrackCompact.textContent = compact ? '▣' : '▥';
      ui.btnToggleTrackCompact.title = compact ? 'Mo rong do cao clip' : 'Co gon do cao clip';
    }
  }

  function toggleTrackHeightCompact() {
    setTrackHeightScale(state.trackHeightScale <= 0.35 ? 1 : 0.2);
  }

  function formatRulerLabel(sec) {
    return formatTimelineCode(sec);
  }

  function formatTimelineCode(sec) {
    var s = Math.max(0, Number(sec) || 0);
    var h = Math.floor(s / 3600);
    var rem = s - h * 3600;
    var m = Math.floor(rem / 60);
    var whole = Math.floor(rem - m * 60);
    var ff = Math.floor((s - Math.floor(s)) * 30);
    return String(h) + ':' + String(m).padStart(2, '0') + ':' + String(whole).padStart(2, '0') + ',' + String(ff).padStart(2, '0');
  }

  function getRulerStepSec(totalSec, widthPx) {
    var total = Math.max(0, Number(totalSec) || 0);
    var w = Math.max(1, Number(widthPx) || 1);
    if (total <= 0) return 1;

    var pxPerSec = w / total;
    var steps = [5, 10, 15, 20, 30, 60, 120, 300, 600];
    for (var i = 0; i < steps.length; i += 1) {
      if (steps[i] * pxPerSec >= 160) return steps[i];
    }
    return steps[steps.length - 1];
  }

  function renderTimelineRuler() {
    if (!ui.timelineRuler || !ui.timelineGrid) return;
    var total = getOutputDuration();
    if (total <= 0) {
      ui.timelineRuler.innerHTML = '';
      return;
    }

    var zoom = getZoom();
    var minorAlpha = clamp(0.18 + (zoom - 0.5) * 0.12, 0.12, 0.55);
    var midAlpha = clamp(0.38 + (zoom - 0.5) * 0.16, 0.25, 0.78);
    var majorAlpha = clamp(0.68 + (zoom - 0.5) * 0.16, 0.5, 1);
    var minorHeight = Math.round(clamp(5 + zoom * 2, 5, 13));
    var midHeight = Math.round(clamp(9 + zoom * 3, 8, 18));
    var majorHeight = Math.round(clamp(15 + zoom * 4, 12, 24));

    ui.timelineRuler.style.setProperty('--ruler-minor-alpha', minorAlpha.toFixed(3));
    ui.timelineRuler.style.setProperty('--ruler-mid-alpha', midAlpha.toFixed(3));
    ui.timelineRuler.style.setProperty('--ruler-major-alpha', majorAlpha.toFixed(3));
    ui.timelineRuler.style.setProperty('--ruler-minor-height', minorHeight + 'px');
    ui.timelineRuler.style.setProperty('--ruler-mid-height', midHeight + 'px');
    ui.timelineRuler.style.setProperty('--ruler-major-height', majorHeight + 'px');

    var width = Math.max(1, ui.timelineGrid.clientWidth || ui.timelineRuler.clientWidth || 1);
    var majorStep = getRulerStepSec(total, width);
    var minorStep = Math.max(1, majorStep / 10);
    var midStep = Math.max(minorStep, majorStep / 2);
    var html = '';

    for (var t = 0; t <= total + 0.0001; t += minorStep) {
      var left = clamp((t / total) * 100, 0, 100);
      var isMajor = Math.abs((t / majorStep) - Math.round(t / majorStep)) < 0.001;
      var isMid = !isMajor && Math.abs((t / midStep) - Math.round(t / midStep)) < 0.001;
      html += '<div class="timeline-ruler-tick ' + (isMajor ? 'is-major' : (isMid ? 'is-mid' : '')) + '" style="left:' + left.toFixed(3) + '%;">' + (isMajor ? ('<span>' + formatRulerLabel(t) + '</span>') : '') + '</div>';
    }

    if (Math.abs(Math.round(total / majorStep) * majorStep - total) > 0.01) {
      html += '<div class="timeline-ruler-tick is-major" style="left:100%;"><span>' + formatRulerLabel(total) + '</span></div>';
    }

    ui.timelineRuler.innerHTML = html;
  }

  function renderSnapButton() {
    if (!ui.btnToggleSnap) return;
    ui.btnToggleSnap.textContent = '🧲';
    ui.btnToggleSnap.title = state.snapEnabled ? 'Snap: ON' : 'Snap: OFF';
    ui.btnToggleSnap.classList.toggle('btn-danger', !state.snapEnabled);
    ui.btnToggleSnap.classList.toggle('btn-soft', state.snapEnabled);
  }

  function toggleSnapEnabled() {
    state.snapEnabled = !state.snapEnabled;
    renderSnapButton();
    setStatus(state.snapEnabled ? 'Da bat Snap.' : 'Da tat Snap.', false);
  }

  function getSnapThresholdSec(pxPerSec) {
    if (!pxPerSec || !Number.isFinite(pxPerSec)) return 0;
    return 8 / pxPerSec;
  }

  function snapScalar(value, points, thresholdSec) {
    var best = value;
    var bestDist = Infinity;
    for (var i = 0; i < points.length; i += 1) {
      var p = points[i];
      var d = Math.abs(value - p);
      if (d <= thresholdSec && d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function snapRange(start, end, points, thresholdSec) {
    var bestDelta = 0;
    var bestDist = Infinity;

    for (var i = 0; i < points.length; i += 1) {
      var p = points[i];
      var dStart = p - start;
      var aStart = Math.abs(dStart);
      if (aStart <= thresholdSec && aStart < bestDist) {
        bestDist = aStart;
        bestDelta = dStart;
      }

      var dEnd = p - end;
      var aEnd = Math.abs(dEnd);
      if (aEnd <= thresholdSec && aEnd < bestDist) {
        bestDist = aEnd;
        bestDelta = dEnd;
      }
    }

    return { start: start + bestDelta, end: end + bestDelta };
  }

  function collectSnapPoints(trackType, excludeId, excludeVideoIndex) {
    var pts = [state.playheadOutput];

    if (trackType === 'video') {
      for (var vi = 0; vi < state.segments.length; vi += 1) {
        if (vi === excludeVideoIndex) continue;
        var os = getSegmentOutputStart(vi);
        var len = (state.segments[vi].end - state.segments[vi].start) / getSpeed();
        pts.push(os);
        pts.push(os + len);
      }
    }

    if (trackType === 'overlay') {
      state.overlayClips.forEach(function (c) {
        if (c.id === excludeId) return;
        pts.push(c.startOut, c.endOut);
      });
    }

    if (trackType === 'audio') {
      state.audioClips.forEach(function (c) {
        if (c.id === excludeId) return;
        pts.push(c.startOut, c.endOut);
      });
    }

    return pts;
  }

  function isExportSupported() {
    return typeof MediaRecorder !== 'undefined' && !!(ui.previewCanvas && ui.previewCanvas.captureStream);
  }

  function revokeUrl(url) {
    if (!url) return;
    try { URL.revokeObjectURL(url); } catch (_) {}
  }

  function getSpeed() {
    return clamp(Number(ui.videoSpeed.value) || 1, 0.25, 3);
  }

  function getVideoVolume() {
    return clamp(Number(ui.videoVolume.value) || 1, 0, 2);
  }

  function getMusicVolume() {
    return clamp(Number(ui.musicVolume.value) || 0.8, 0, 2);
  }

  function getTrimRange() {
    var dur = Number(state.videoDuration) || 0;
    var st = clamp(Number(ui.trimIn.value) || 0, 0, dur);
    var en = clamp(Number(ui.trimOut.value) || 0, 0, dur);
    if (en < st) {
      var t = st;
      st = en;
      en = t;
    }
    return { start: st, end: en };
  }

  function getOverlayForm() {
    return {
      text: String(ui.overlayText.value || '').trim(),
      startOut: Math.max(0, Number(ui.overlayStart.value) || 0),
      endOut: Math.max(0, Number(ui.overlayEnd.value) || 0),
      x: clamp(Number(ui.overlayX.value) || 10, 0, 100),
      y: clamp(Number(ui.overlayY.value) || 15, 0, 100),
      size: clamp(Number(ui.overlaySize.value) || 44, 14, 120),
      color: String(ui.overlayColor.value || '#ffffff').trim() || '#ffffff'
    };
  }

  function setOverlayForm(clip) {
    if (!clip) return;
    ui.overlayText.value = clip.text || '';
    ui.overlayStart.value = Number(clip.startOut || 0).toFixed(2);
    ui.overlayEnd.value = Number(clip.endOut || 0).toFixed(2);
    ui.overlayX.value = String(Math.round(clip.x || 10));
    ui.overlayY.value = String(Math.round(clip.y || 15));
    ui.overlaySize.value = String(Math.round(clip.size || 44));
    ui.overlayColor.value = clip.color || '#ffffff';
  }

  function getOutputDuration() {
    var speed = getSpeed();
    var sum = 0;
    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      sum += Math.max(0, seg.end - seg.start) / speed;
    }

    var maxTimed = sum;
    state.overlayClips.forEach(function (c) { maxTimed = Math.max(maxTimed, Number(c.endOut) || 0); });
    state.audioClips.forEach(function (c) { maxTimed = Math.max(maxTimed, Number(c.endOut) || 0); });
    if (!state.segments.length && state.musicDuration > 0) {
      maxTimed = Math.max(maxTimed, state.musicDuration);
    }
    return maxTimed;
  }

  function setAudioWaveEmpty(text) {
    if (!ui.audioWaveEmpty) return;
    if (text) {
      ui.audioWaveEmpty.textContent = text;
      ui.audioWaveEmpty.style.display = 'flex';
      return;
    }
    ui.audioWaveEmpty.style.display = 'none';
  }

  function updateAudioBandUi(low, mid, high, hint) {
    function fill(bar, valueBox, value) {
      if (bar) bar.style.width = value.toFixed(1) + '%';
      if (valueBox) valueBox.textContent = Math.round(value) + '%';
    }

    fill(ui.audioBandLow, ui.audioBandLowValue, low);
    fill(ui.audioBandMid, ui.audioBandMidValue, mid);
    fill(ui.audioBandHigh, ui.audioBandHighValue, high);

    if (ui.audioFreqHint) {
      ui.audioFreqHint.textContent = hint || 'Dang cho du lieu tan so...';
    }
  }

  function resetAudioBandUi() {
    updateAudioBandUi(0, 0, 0, 'Dang cho du lieu tan so...');
  }

  function destroyWaveform() {
    if (audioViz.wave && typeof audioViz.wave.destroy === 'function') {
      try { audioViz.wave.destroy(); } catch (_) {}
    }
    audioViz.wave = null;
    audioViz.currentWaveUrl = '';
  }

  function renderMusicWaveform(url) {
    if (!ui.audioWaveform) return;
    destroyWaveform();

    if (!url) {
      setAudioWaveEmpty('Nap nhac de hien thi waveform');
      return;
    }

    var WaveSurferRef = window.WaveSurfer;
    if (!WaveSurferRef || typeof WaveSurferRef.create !== 'function') {
      setAudioWaveEmpty('WaveSurfer chua san sang');
      return;
    }

    try {
      audioViz.wave = WaveSurferRef.create({
        container: ui.audioWaveform,
        waveColor: '#38bdf8',
        progressColor: '#22c55e',
        cursorColor: '#f59e0b',
        barWidth: 3,
        barGap: 1,
        barRadius: 3,
        height: 82,
        normalize: true,
        interact: false,
        peaks: undefined,
        fillParent: true,
        minPxPerSec: 1
      });
      audioViz.currentWaveUrl = url;
      audioViz.wave.load(url);
      setAudioWaveEmpty('');
      audioViz.wave.on('error', function () {
        setAudioWaveEmpty('Khong tai duoc waveform');
      });
    } catch (_) {
      setAudioWaveEmpty('Khong khoi tao duoc waveform');
    }
  }

  function ensureAudioAnalyser() {
    if (audioViz.analyser) return true;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;

    try {
      audioViz.ctx = new Ctx();
      audioViz.sourceNode = audioViz.ctx.createMediaElementSource(previewMusic);
      audioViz.analyser = audioViz.ctx.createAnalyser();
      audioViz.analyser.fftSize = 4096;
      audioViz.analyser.smoothingTimeConstant = 0.38;
      audioViz.analyser.minDecibels = -90;
      audioViz.analyser.maxDecibels = -10;
      audioViz.fftData = new Uint8Array(audioViz.analyser.frequencyBinCount);

      audioViz.sourceNode.connect(audioViz.analyser);
      audioViz.analyser.connect(audioViz.ctx.destination);

      if (window.Meyda && typeof window.Meyda.createMeydaAnalyzer === 'function') {
        audioViz.meydaAnalyzer = window.Meyda.createMeydaAnalyzer({
          audioContext: audioViz.ctx,
          source: audioViz.sourceNode,
          bufferSize: 512,
          featureExtractors: ['spectralCentroid'],
          callback: function (features) {
            audioViz.spectralCentroidHz = Number(features && features.spectralCentroid) || 0;
          }
        });
      }

      return true;
    } catch (_) {
      return false;
    }
  }

  function getBandLevelPct(freqData, sampleRate, minHz, maxHz) {
    if (!freqData || !freqData.length || !sampleRate) return 0;
    var nyquist = sampleRate / 2;
    if (nyquist <= 0) return 0;

    var startIdx = Math.max(0, Math.floor((minHz / nyquist) * (freqData.length - 1)));
    var endIdx = Math.min(freqData.length - 1, Math.ceil((maxHz / nyquist) * (freqData.length - 1)));
    if (endIdx <= startIdx) return 0;

    var sum = 0;
    var count = 0;
    for (var i = startIdx; i <= endIdx; i += 1) {
      sum += freqData[i];
      count += 1;
    }

    if (!count) return 0;
    // boost sensitivity: raw avg scaled with 2.5x multiplier, capped at 100
    return clamp((sum / count) / 255 * 100 * 2.5, 0, 100);
  }

  function renderAudioMetersFrame() {
    if (!audioViz.analyser || !audioViz.fftData || !audioViz.ctx) return;
    audioViz.analyser.getByteFrequencyData(audioViz.fftData);

    var low = getBandLevelPct(audioViz.fftData, audioViz.ctx.sampleRate, 20, 250);
    var mid = getBandLevelPct(audioViz.fftData, audioViz.ctx.sampleRate, 250, 4000);
    var high = getBandLevelPct(audioViz.fftData, audioViz.ctx.sampleRate, 4000, 16000);
    var centroid = Math.round(audioViz.spectralCentroidHz || 0);
    var hint = 'Low 20-250Hz | Mid 250Hz-4kHz | High 4kHz-16kHz';
    if (centroid > 0) hint += ' | Centroid: ' + centroid + 'Hz';
    updateAudioBandUi(low, mid, high, hint);
  }

  function stopAudioMeters(resetUi) {
    if (audioViz.rafId) {
      cancelAnimationFrame(audioViz.rafId);
      audioViz.rafId = 0;
    }
    if (audioViz.meydaAnalyzer && typeof audioViz.meydaAnalyzer.stop === 'function') {
      try { audioViz.meydaAnalyzer.stop(); } catch (_) {}
    }
    if (resetUi) resetAudioBandUi();
  }

  function startAudioMeters() {
    if (!state.musicUrl) {
      stopAudioMeters(true);
      return;
    }
    if (!ensureAudioAnalyser()) {
      updateAudioBandUi(0, 0, 0, 'Trinh duyet khong ho tro phan tich audio realtime');
      return;
    }
    if (audioViz.ctx && audioViz.ctx.state === 'suspended') {
      audioViz.ctx.resume().catch(function () {});
    }
    if (audioViz.meydaAnalyzer && typeof audioViz.meydaAnalyzer.start === 'function') {
      try { audioViz.meydaAnalyzer.start(); } catch (_) {}
    }

    stopAudioMeters(false);
    var tick = function () {
      renderAudioMetersFrame();
      if (!state.playing) {
        audioViz.rafId = 0;
        return;
      }
      audioViz.rafId = requestAnimationFrame(tick);
    };
    tick();
  }

  function cleanupAudioViz() {
    stopAudioMeters(false);
    destroyWaveform();
    if (audioViz.ctx && typeof audioViz.ctx.close === 'function') {
      try { audioViz.ctx.close(); } catch (_) {}
    }
    audioViz.ctx = null;
    audioViz.sourceNode = null;
    audioViz.analyser = null;
    audioViz.fftData = null;
    audioViz.meydaAnalyzer = null;
  }

  function getSegmentOutputStart(index) {
    var speed = getSpeed();
    var sum = 0;
    for (var i = 0; i < index; i += 1) {
      var seg = state.segments[i];
      sum += Math.max(0, seg.end - seg.start) / speed;
    }
    return sum;
  }

  function outputToSource(outputSec) {
    var speed = getSpeed();
    var t = Math.max(0, Number(outputSec) || 0);

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      var segOutLen = Math.max(0, seg.end - seg.start) / speed;
      if (t <= segOutLen || i === state.segments.length - 1) {
        return {
          segIndex: i,
          sourceTime: clamp(seg.start + t * speed, seg.start, seg.end)
        };
      }
      t -= segOutLen;
    }

    return { segIndex: 0, sourceTime: 0 };
  }

  function sourceToOutput(sourceSec) {
    var speed = getSpeed();
    var src = Math.max(0, Number(sourceSec) || 0);
    var total = 0;

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      if (src < seg.start) return total;
      if (src >= seg.start && src <= seg.end) {
        return total + (src - seg.start) / speed;
      }
      total += (seg.end - seg.start) / speed;
    }

    return total;
  }

  function syncVolumes() {
    previewVideo.volume = clamp(getVideoVolume() / 2, 0, 1);
  }

  function ensureDefaultSegments() {
    if (!state.videoDuration) {
      state.segments = [];
      renderAll();
      return;
    }
    if (state.segments.length > 0) return;

    var range = getTrimRange();
    if (range.end > range.start) {
      state.segments = [{ id: createId('v'), start: range.start, end: range.end }];
      renderAll();
    }
  }

  function ensureAudioClipForMusic() {
    if (!state.musicUrl || !state.musicDuration) {
      state.audioClips = [];
      return;
    }
    if (state.audioClips.length > 0) return;

    var out = getOutputDuration();
    var len = Math.min(out || state.musicDuration, state.musicDuration);
    if (len <= 0) return;

    state.audioClips.push({
      id: createId('a'),
      startOut: 0,
      endOut: len,
      sourceStart: 0,
      sourceEnd: len,
      volume: 1
    });
  }

  function normalizeTrackClips() {
    var out = getOutputDuration();

    state.overlayClips = state.overlayClips.filter(function (c) {
      c.startOut = clamp(c.startOut, 0, out);
      c.endOut = clamp(c.endOut, 0, out);
      return c.endOut > c.startOut + 0.05;
    });

    state.audioClips = state.audioClips.filter(function (c) {
      c.startOut = clamp(c.startOut, 0, out);
      c.endOut = clamp(c.endOut, 0, out);
      c.sourceStart = clamp(c.sourceStart, 0, state.musicDuration || 0);
      c.sourceEnd = clamp(c.sourceEnd, 0, state.musicDuration || 0);
      if (c.sourceEnd < c.sourceStart) {
        var t = c.sourceEnd;
        c.sourceEnd = c.sourceStart;
        c.sourceStart = t;
      }
      return c.endOut > c.startOut + 0.05 && c.sourceEnd > c.sourceStart + 0.05;
    });

    if (state.selectedOverlayId && !findOverlayById(state.selectedOverlayId)) {
      state.selectedOverlayId = '';
    }

    if (state.selectedClip) {
      var t = state.selectedClip.track;
      var id = state.selectedClip.id;
      var ok = false;
      if (t === 'video') ok = state.segments.some(function (s) { return s.id === id; });
      if (t === 'overlay') ok = state.overlayClips.some(function (c) { return c.id === id; });
      if (t === 'audio') ok = state.audioClips.some(function (c) { return c.id === id; });
      if (!ok) state.selectedClip = null;
    }
  }

  function drawFrame() {
    var c = ui.previewCanvas;
    var ctx = c.getContext('2d');
    var w = c.width;
    var h = c.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);

    if (previewVideo.readyState >= 2 && previewVideo.videoWidth > 0) {
      var vw = previewVideo.videoWidth;
      var vh = previewVideo.videoHeight;
      var scale = Math.min(w / vw, h / vh);
      var dw = vw * scale;
      var dh = vh * scale;
      var dx = (w - dw) / 2;
      var dy = (h - dh) / 2;
      ctx.drawImage(previewVideo, dx, dy, dw, dh);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 30px Segoe UI';
      ctx.fillText('Nap video de bat dau edit', 40, 70);
    }

    drawOverlayClips(ctx, w, h);
  }

  function drawOverlayClips(ctx, w, h) {
    var outTime = Number(state.playheadOutput) || 0;
    var clips = state.overlayClips.filter(function (c) {
      return outTime >= c.startOut && outTime <= c.endOut;
    });

    clips.forEach(function (c) {
      var x = (c.x / 100) * w;
      var y = (c.y / 100) * h;
      var lines = String(c.text || '').split('\n');

      ctx.font = '700 ' + c.size + 'px Segoe UI';
      ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, c.size * 0.08);

      for (var i = 0; i < lines.length; i += 1) {
        var line = lines[i];
        var ly = y + i * (c.size * 1.25);
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.82)';
        ctx.strokeText(line, x, ly);
        ctx.fillStyle = c.color || '#ffffff';
        ctx.fillText(line, x, ly);
      }
    });
  }

  async function seekSource(sec) {
    if (!Number.isFinite(sec)) return;
    var s = clamp(sec, 0, state.videoDuration || 0);

    if (Math.abs((previewVideo.currentTime || 0) - s) < 0.03) {
      drawFrame();
      return;
    }

    await new Promise(function (resolve) {
      var done = function () {
        previewVideo.removeEventListener('seeked', done);
        resolve();
      };
      previewVideo.addEventListener('seeked', done);
      previewVideo.currentTime = s;
    });
    drawFrame();
  }

  function syncMusicAtOutput(forceSeek) {
    if (!previewMusic.src || !state.audioClips.length) {
      try { previewMusic.pause(); } catch (_) {}
      return;
    }

    var t = state.playheadOutput;
    var clip = state.audioClips.find(function (c) {
      return t >= c.startOut && t <= c.endOut;
    });

    if (!clip) {
      try { previewMusic.pause(); } catch (_) {}
      return;
    }

    var rel = t - clip.startOut;
    var wanted = clip.sourceStart + rel;
    if (wanted > clip.sourceEnd) {
      try { previewMusic.pause(); } catch (_) {}
      return;
    }

    previewMusic.volume = clamp((getMusicVolume() * (clip.volume || 1)) / 2, 0, 1);

    if (forceSeek || Math.abs((previewMusic.currentTime || 0) - wanted) > 0.12) {
      try { previewMusic.currentTime = wanted; } catch (_) {}
    }

    if (state.playing) {
      try {
        if (previewMusic.paused) previewMusic.play().catch(function () {});
      } catch (_) {}
    }
  }

  function keepPlayheadInView() {
    if (!state.playing || !ui.timelineLane || !ui.timelinePlayhead || !ui.timelineGrid) return;
    var lane = ui.timelineLane;
    var laneWidth = lane.clientWidth || 0;
    if (!laneWidth) return;

    var leftBound = lane.scrollLeft + 40;
    var rightBound = lane.scrollLeft + laneWidth - 80;
    var playheadX = ui.timelinePlayhead.offsetLeft;

    if (playheadX < leftBound || playheadX > rightBound) {
      lane.scrollLeft = Math.max(0, playheadX - laneWidth * 0.35);
    }
  }

  function syncTimeUi() {
    var total = getOutputDuration();
    ui.timelineSeek.max = String(total || 1);
    ui.timelineSeek.value = String(clamp(state.playheadOutput, 0, total || 1));
    ui.timeInfo.textContent = fmt(state.playheadOutput) + ' / ' + fmt(total);
    if (ui.timelinePlayhead) {
      var ratio = total > 0 ? clamp(state.playheadOutput / total, 0, 1) : 0;
      ui.timelinePlayhead.style.left = (ratio * 100).toFixed(3) + '%';
      ui.timelinePlayhead.setAttribute('data-timecode', formatTimelineCode(state.playheadOutput));
      if (ui.audioWaveCursor) {
        ui.audioWaveCursor.style.left = (ratio * 100).toFixed(3) + '%';
      }
    }
    keepPlayheadInView();
  }

  function showTimelineSnapGuide(outSec, totalOut) {
    if (!ui.timelineSnapGuide) return;
    var total = Number(totalOut);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(outSec)) {
      ui.timelineSnapGuide.classList.remove('is-active');
      return;
    }
    var ratio = clamp(outSec / total, 0, 1);
    ui.timelineSnapGuide.style.left = (ratio * 100).toFixed(3) + '%';
    ui.timelineSnapGuide.classList.add('is-active');
  }

  function clearTimelineSnapGuide() {
    if (!ui.timelineSnapGuide) return;
    ui.timelineSnapGuide.classList.remove('is-active');
  }

  async function jumpToOutput(sec) {
    var total = getOutputDuration();
    var target = clamp(Number(sec) || 0, 0, total);
    state.playheadOutput = target;
    syncTimeUi();

    if (!state.segments.length) {
      drawFrame();
      return;
    }

    var map = outputToSource(target);
    await seekSource(map.sourceTime);
    syncMusicAtOutput(true);
  }

  function stopPlayback() {
    state.playing = false;
    state.lastTickTs = 0;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    try { previewVideo.pause(); } catch (_) {}
    try { previewMusic.pause(); } catch (_) {}
    stopAudioMeters(false);
  }

  async function playbackLoop(ts) {
    if (!state.playing) return;

    if (!state.lastTickTs) state.lastTickTs = ts;
    var delta = Math.max(0, (ts - state.lastTickTs) / 1000);
    state.lastTickTs = ts;

    var total = getOutputDuration();
    state.playheadOutput = clamp(state.playheadOutput + delta, 0, total);
    syncTimeUi();
    syncMusicAtOutput(false);

    var map = outputToSource(state.playheadOutput);
    var currentSeg = state.segments[map.segIndex];

    if (currentSeg && previewVideo.currentTime >= currentSeg.end - 0.02) {
      var nextSeg = state.segments[map.segIndex + 1];
      if (nextSeg) {
        try {
          previewVideo.pause();
          previewVideo.currentTime = nextSeg.start;
          await previewVideo.play();
        } catch (_) {}
      }
    }

    if (state.playheadOutput >= total - 0.01) {
      stopPlayback();
      await jumpToOutput(total);
      return;
    }

    drawFrame();
    state.rafId = requestAnimationFrame(playbackLoop);
  }

  async function startPlayback() {
    if (!state.videoDuration) {
      setStatus('Vui long nap video truoc khi Play.', true);
      return;
    }
    if (!state.segments.length) {
      setStatus('Timeline chua co segment.', true);
      return;
    }

    var total = getOutputDuration();
    if (state.playheadOutput >= total - 0.01) state.playheadOutput = 0;

    var map = outputToSource(state.playheadOutput);
    var speed = getSpeed();

    try {
      stopPlayback();
      state.playing = true;
      state.lastTickTs = 0;
      previewVideo.playbackRate = speed;
      syncVolumes();

      await seekSource(map.sourceTime);
      await previewVideo.play();
      syncMusicAtOutput(true);
      startAudioMeters();
      state.rafId = requestAnimationFrame(playbackLoop);
      setStatus('Dang preview timeline NLE...', false);
    } catch (err) {
      stopPlayback();
      setStatus('Khong the play: ' + (err && err.message ? err.message : String(err)), true);
    }
  }

  function findOverlayById(id) {
    return state.overlayClips.find(function (c) { return c.id === id; }) || null;
  }

  function renderOverlaySelect() {
    var html = '<option value="">-- Chon clip --</option>';
    state.overlayClips.forEach(function (c, i) {
      var label = 'Clip ' + (i + 1) + ' (' + c.startOut.toFixed(1) + 's -> ' + c.endOut.toFixed(1) + 's)';
      html += '<option value="' + c.id + '">' + label + '</option>';
    });
    ui.overlayClipSelect.innerHTML = html;
    if (state.selectedOverlayId) {
      ui.overlayClipSelect.value = state.selectedOverlayId;
    }
  }

  function saveSelectedOverlayClip() {
    var clip = findOverlayById(state.selectedOverlayId);
    if (!clip) {
      setStatus('Chua chon overlay clip de luu.', true);
      return;
    }

    var f = getOverlayForm();
    if (f.endOut <= f.startOut + 0.05) {
      setStatus('Overlay clip can end > start.', true);
      return;
    }

    pushHistory();

    clip.text = f.text;
    clip.startOut = f.startOut;
    clip.endOut = f.endOut;
    clip.x = f.x;
    clip.y = f.y;
    clip.size = f.size;
    clip.color = f.color;

    normalizeTrackClips();
    renderAll();
    setStatus('Da luu overlay clip.', false);
  }

  function addOverlayClipFromForm() {
    var f = getOverlayForm();
    var out = getOutputDuration();
    if (!out) {
      setStatus('Can timeline video truoc khi them overlay.', true);
      return;
    }
    if (f.endOut <= f.startOut + 0.05) {
      setStatus('Overlay clip can end > start.', true);
      return;
    }

    pushHistory();

    var clip = {
      id: createId('o'),
      text: f.text || 'Overlay',
      startOut: clamp(f.startOut, 0, out),
      endOut: clamp(f.endOut, 0, out),
      x: f.x,
      y: f.y,
      size: f.size,
      color: f.color
    };

    if (clip.endOut <= clip.startOut + 0.05) {
      clip.endOut = clamp(clip.startOut + 1, 0, out);
    }

    state.overlayClips.push(clip);
    state.selectedOverlayId = clip.id;
    renderAll();
    setStatus('Da them overlay clip moi.', false);
  }

  function deleteSelectedOverlayClip() {
    if (!state.selectedOverlayId) {
      setStatus('Chua chon overlay clip de xoa.', true);
      return;
    }
    pushHistory();
    state.overlayClips = state.overlayClips.filter(function (c) {
      return c.id !== state.selectedOverlayId;
    });
    state.selectedOverlayId = '';
    renderAll();
    setStatus('Da xoa overlay clip.', false);
  }

  function snapOverlayByPlayhead() {
    var start = Math.max(0, state.playheadOutput);
    var total = getOutputDuration();
    var end = clamp(start + 2, 0, total || 0);
    ui.overlayStart.value = start.toFixed(2);
    ui.overlayEnd.value = end.toFixed(2);
  }

  function moveVideoSegment(fromIndex, toIndex) {
    if (!Number.isFinite(fromIndex) || !Number.isFinite(toIndex)) return false;
    if (fromIndex < 0 || fromIndex >= state.segments.length) return false;
    if (toIndex < 0 || toIndex > state.segments.length) return false;
    if (fromIndex === toIndex || fromIndex + 1 === toIndex) return false;

    var moved = state.segments.splice(fromIndex, 1)[0];
    var target = toIndex;
    if (toIndex > fromIndex) target -= 1;
    state.segments.splice(target, 0, moved);
    return true;
  }

  function mergeAdjacentSegments() {
    if (state.segments.length < 2) {
      setStatus('Can it nhat 2 segment de ghep.', true);
      return;
    }

    pushHistory();

    var merged = [];
    var threshold = 0.06;

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      if (!merged.length) {
        merged.push({ id: seg.id, start: seg.start, end: seg.end });
        continue;
      }

      var prev = merged[merged.length - 1];
      var canMerge = seg.start >= prev.start && seg.start <= prev.end + threshold;
      if (canMerge) {
        prev.end = Math.max(prev.end, seg.end);
      } else {
        merged.push({ id: seg.id, start: seg.start, end: seg.end });
      }
    }

    var removed = state.segments.length - merged.length;
    state.segments = merged;
    normalizeTrackClips();
    renderAll();
    setStatus(removed > 0 ? ('Da ghep ' + removed + ' segment lien nhau.') : 'Khong co segment lien nhau de ghep.', removed <= 0);
  }

  function pushSegment(start, end) {
    var st = Number(start);
    var en = Number(end);
    if (!Number.isFinite(st) || !Number.isFinite(en)) return false;
    st = clamp(st, 0, state.videoDuration || 0);
    en = clamp(en, 0, state.videoDuration || 0);
    if (en <= st + 0.02) return false;

    pushHistory();
    state.segments.push({ id: createId('v'), start: st, end: en });
    normalizeTrackClips();
    renderAll();
    return true;
  }

  function splitAtCurrent() {
    if (!state.segments.length) return;
    var src = outputToSource(state.playheadOutput).sourceTime;

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      if (src > seg.start + 0.05 && src < seg.end - 0.05) {
        pushHistory();
        var left = { id: createId('v'), start: seg.start, end: src };
        var right = { id: createId('v'), start: src, end: seg.end };
        state.segments.splice(i, 1, left, right);
        normalizeTrackClips();
        renderAll();
        setStatus('Da split segment tai ' + src.toFixed(2) + 's.', false);
        return;
      }
    }

    setStatus('Vi tri hien tai khong nam trong segment de split.', true);
  }

  function addAudioClip() {
    if (!state.musicUrl || !state.musicDuration) {
      setStatus('Can nap nhac nen truoc khi them audio clip.', true);
      return;
    }
    var total = getOutputDuration();
    if (total <= 0 && state.musicDuration > 0) total = state.musicDuration;
    if (!total) {
      setStatus('Can co timeline video truoc.', true);
      return;
    }

    var start = clamp(state.playheadOutput, 0, total);
    var len = Math.min(4, total - start, state.musicDuration);
    if (len <= 0.05) {
      setStatus('Khong con khoang trong de them audio clip.', true);
      return;
    }

    pushHistory();
    var sourceStart = clamp(previewMusic.currentTime || 0, 0, Math.max(0, state.musicDuration - len));
    var clip = {
      id: createId('a'),
      startOut: start,
      endOut: start + len,
      sourceStart: sourceStart,
      sourceEnd: sourceStart + len,
      volume: 1
    };

    state.audioClips.push(clip);
    renderAll();
    setStatus('Da them audio clip moi.', false);
  }

  function renderSegmentTable() {
    var body = ui.segmentBody;
    if (!state.segments.length) {
      body.innerHTML = '<tr><td colspan="5">Chua co segment.</td></tr>';
      ui.segmentSummary.textContent = 'Tong do dai output: 0.0s';
      syncTimeUi();
      return;
    }

    var speed = getSpeed();
    var html = '';

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      var len = (seg.end - seg.start) / speed;
      html += '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + seg.start.toFixed(2) + 's</td>' +
        '<td>' + seg.end.toFixed(2) + 's</td>' +
        '<td>' + len.toFixed(2) + 's</td>' +
        '<td><button class="btn btn-danger" data-remove-seg="' + i + '">Xoa</button></td>' +
      '</tr>';
    }

    body.innerHTML = html;
    ui.segmentSummary.textContent = 'Tong do dai output: ' + getOutputDuration().toFixed(2) + 's';
    syncTimeUi();

    body.querySelectorAll('[data-remove-seg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-remove-seg'));
        if (!Number.isFinite(idx)) return;
        pushHistory();
        state.segments.splice(idx, 1);
        normalizeTrackClips();
        renderAll();
      });
    });
  }

  function renderAssetTable() {
    var body = ui.assetTableBody;
    if (!body) return;
    renderMediaBinView();
    if (!state.mediaAssets.length) {
      body.innerHTML = '<tr><td colspan="5">Chua co media trong thu vien.</td></tr>';
      return;
    }

    var root = { folders: {}, files: [] };
    state.mediaAssets.forEach(function (asset) {
      var rel = getAssetRelPath(asset);
      var parts = rel.split('/').filter(function (x) { return !!x; });
      if (!parts.length) {
        root.files.push(asset);
        return;
      }

      var current = root;
      var folderPath = '';
      for (var pi = 0; pi < parts.length - 1; pi += 1) {
        var seg = parts[pi];
        folderPath = folderPath ? (folderPath + '/' + seg) : seg;
        if (!current.folders[seg]) {
          current.folders[seg] = {
            name: seg,
            path: folderPath,
            folders: {},
            files: []
          };
          if (typeof state.expandedFolders[folderPath] !== 'boolean') state.expandedFolders[folderPath] = true;
        }
        current = current.folders[seg];
      }
      current.files.push(asset);
    });

    var html = '';

    function renderFileRow(a, depth) {
      var trackName = getAssetTrackName(a.id);
      var usedCls = trackName !== '-' ? ' is-used' : '';
      var useAsVideo = a.type === 'video' ? '<button class="btn btn-soft btn-mini" data-use-asset-video="' + a.id + '">Video</button>' : '';
      var useAsAudio = a.type === 'audio' ? '<button class="btn btn-soft btn-mini" data-use-asset-audio="' + a.id + '">Audio</button>' : '';
      var useAsImage = a.type === 'image' ? '<button class="btn btn-soft btn-mini" data-use-asset-image="' + a.id + '">Image</button>' : '';
      html += '<tr class="asset-item' + usedCls + '" draggable="true" data-asset-id="' + a.id + '">' +
        '<td title="' + escHtml(getAssetRelPath(a)) + '"><div class="asset-name-cell"><span class="asset-indent" style="width:' + (depth * 14) + 'px"></span><span class="asset-name-text">' + escHtml(a.name) + '</span></div></td>' +
        '<td><span class="asset-pill type-' + a.type + '">' + a.type.toUpperCase() + '</span></td>' +
        '<td>' + fmtShort(a.duration) + '</td>' +
        '<td>' + trackName + '</td>' +
        '<td style="display:flex; gap:4px;">' + useAsVideo + useAsAudio + useAsImage + '</td>' +
      '</tr>';
    }

    function countFolderItems(node) {
      var count = node.files.length;
      Object.keys(node.folders).forEach(function (k) {
        count += countFolderItems(node.folders[k]);
      });
      return count;
    }

    function renderFolderNode(node, depth) {
      var expanded = state.expandedFolders[node.path] !== false;
      var caret = expanded ? '▾' : '▸';
      html += '<tr class="asset-item folder-row" data-folder-row="' + escHtml(node.path) + '">' +
        '<td title="' + escHtml(node.path) + '"><div class="asset-name-cell"><span class="asset-indent" style="width:' + (depth * 14) + 'px"></span><button type="button" class="folder-toggle" data-toggle-folder="' + escHtml(node.path) + '">' + caret + '</button><span class="asset-name-text">' + escHtml(node.name) + '</span></div></td>' +
        '<td><span class="asset-pill">FOLDER</span></td>' +
        '<td>' + countFolderItems(node) + ' file</td>' +
        '<td>-</td>' +
        '<td></td>' +
      '</tr>';

      if (!expanded) return;

      Object.keys(node.folders).sort(function (a, b) { return a.localeCompare(b, 'vi', { sensitivity: 'base' }); }).forEach(function (name) {
        renderFolderNode(node.folders[name], depth + 1);
      });
      node.files.sort(sortByName).forEach(function (asset) {
        renderFileRow(asset, depth + 1);
      });
    }

    Object.keys(root.folders).sort(function (a, b) { return a.localeCompare(b, 'vi', { sensitivity: 'base' }); }).forEach(function (name) {
      renderFolderNode(root.folders[name], 0);
    });
    root.files.sort(sortByName).forEach(function (asset) {
      renderFileRow(asset, 0);
    });

    body.innerHTML = html;

    body.querySelectorAll('[data-toggle-folder]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var path = btn.getAttribute('data-toggle-folder') || '';
        state.expandedFolders[path] = state.expandedFolders[path] === false;
        renderAssetTable();
      });
    });

    body.querySelectorAll('.asset-item').forEach(function (row) {
      var id = row.getAttribute('data-asset-id') || '';
      if (!id) return;
      row.addEventListener('dragstart', function (e) {
        if (!e.dataTransfer) return;
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setData('application/x-media-asset', id);
        e.dataTransfer.setData('text/plain', 'asset:' + id);
      });
    });

    body.querySelectorAll('[data-use-asset-video]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-use-asset-video') || '';
        useAssetAsVideoSource(id);
      });
    });

    body.querySelectorAll('[data-use-asset-audio]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-use-asset-audio') || '';
        useAssetAsAudioSource(id);
      });
    });

    body.querySelectorAll('[data-use-asset-image]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-use-asset-image') || '';
        assignAssetToSlot(id, '');
        renderAssetTracks();
        renderAssetTable();
        setStatus('Da them image vao track trung tinh.', false);
      });
    });
  }

  function renderMediaBinView() {
    var hasAssets = state.mediaAssets.length > 0;
    setElementVisible(ui.mediaBinEmpty, !hasAssets);
    setElementVisible(ui.mediaBinList, hasAssets);
  }

  function seededRng(seed) {
    var n = 0;
    var s = String(seed || '0');
    for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0;
    return function () {
      n = (n ^ (n >>> 16)) >>> 0;
      n = (n * 0x45d9f3b) >>> 0;
      n = (n ^ (n >>> 16)) >>> 0;
      return n / 0xffffffff;
    };
  }

  function makeAudioWaveSvg(clipId, clipLenSec) {
    var rng = seededRng(clipId);
    var barCount = Math.min(100, Math.max(12, Math.round(Number(clipLenSec) * 5)));
    var svgH = 64;
    var barW = 3;
    var barGap = 1;
    var totalW = barCount * (barW + barGap);
    var bars = [];
    for (var i = 0; i < barCount; i++) {
      var env = Math.sin(Math.PI * i / barCount);
      var amp = 0.25 + rng() * 0.75;
      var h = Math.max(4, Math.round((amp * 0.55 + env * 0.45) * svgH * 0.85));
      var y = Math.round((svgH - h) / 2);
      bars.push('<rect x="' + (i * (barW + barGap)) + '" y="' + y + '" width="' + barW + '" height="' + h + '" rx="1.5" fill="rgba(74,222,128,0.65)"/>');
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" class="tl-wave-svg" viewBox="0 0 ' + totalW + ' ' + svgH + '" preserveAspectRatio="none">' + bars.join('') + '</svg>';
  }

  function buildSysTrackRow(type, label, innerHtml) {
    return '<div class="timeline-row asset-track-row tl-sys-row" data-sys-track="' + type + '">' +
      '<div class="asset-track-meta">' +
        '<div class="asset-track-name">' + label + '</div>' +
      '</div>' +
      '<div class="asset-track tl-sys-track" data-sys-drop="' + type + '">' +
        '<div class="asset-track-lines">' +
          '<div class="asset-track-line tl-sys-line" data-sys-line="' + type + '">' +
            innerHtml +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function buildTimeClipsHtml(clips, type, totalOut, zoom, titleFn, metaFn) {
    var html = '';
    var cls = type === 'overlay' ? 'tl-ovl-block' : 'tl-aud-block';
    for (var i = 0; i < clips.length; i++) {
      var c = clips[i];
      var len = Math.max(0.05, c.endOut - c.startOut);
      var leftPct = totalOut > 0 ? (c.startOut / totalOut) * 100 * zoom : 0;
      var widthPct = totalOut > 0 ? (len / totalOut) * 100 * zoom : 0;
      var selectedCls = (state.selectedClip && state.selectedClip.track === type && state.selectedClip.id === c.id) ? ' is-selected' : '';
      var waveSvg = type === 'audio' ? makeAudioWaveSvg(c.id, len) : '';
      html += '<div class="' + cls + selectedCls + '" data-track="' + type + '" data-id="' + c.id + '" style="left:' + leftPct.toFixed(3) + '%;width:' + Math.max(1, widthPct).toFixed(3) + '%;">' +
        '<div class="trim-handle left" data-track="' + type + '" data-side="left" data-id="' + c.id + '"></div>' +
        waveSvg +
        '<div class="tl-clip-title">' + titleFn(c, i) + '</div>' +
        '<div class="tl-clip-meta">' + metaFn(c) + '</div>' +
        '<div class="trim-handle right" data-track="' + type + '" data-side="right" data-id="' + c.id + '"></div>' +
      '</div>';
    }
    return html;
  }

  function renderAssetTracks() {
    var host = ui.assetTracksHost;
    if (!host) return;
    normalizeAssetTrackSlots();

    var hasSysVideo = state.segments.length > 0;
    var hasSysOverlay = state.overlayClips.length > 0;
    var hasSysAudio = state.audioClips.length > 0;
    var hasSlots = state.assetTrackSlots.length > 0;

    if (!hasSysVideo && !hasSysOverlay && !hasSysAudio && !hasSlots) {
      host.innerHTML = '';
      return;
    }

    var totalOut = Math.max(getOutputDuration(), 1);
    var speed = getSpeed();
    var zoom = getZoom();
    var durationBase = totalOut;

    function getAssetClipStart(slot, type) {
      var k = getTrackAssetStartKey(type);
      return k ? Math.max(0, Number(slot[k]) || 0) : 0;
    }

    function getAssetClipEnd(slot, type, asset) {
      return getAssetClipStart(slot, type) + (Number((asset && asset.duration) || 0) || 0);
    }

    state.assetTrackSlots.forEach(function (slot) {
      var va = slot.videoAssetId ? findAssetById(slot.videoAssetId) : null;
      var aa = slot.audioAssetId ? findAssetById(slot.audioAssetId) : null;
      var ia = slot.imageAssetId ? findAssetById(slot.imageAssetId) : null;
      if (va) durationBase = Math.max(durationBase, getAssetClipEnd(slot, 'video', va));
      if (aa) durationBase = Math.max(durationBase, getAssetClipEnd(slot, 'audio', aa));
      if (ia) durationBase = Math.max(durationBase, getAssetClipEnd(slot, 'image', ia));
    });

    function getClipStyle(slot, type, asset) {
      if (!asset || !asset.duration) return '';
      var leftPct = clamp((getAssetClipStart(slot, type) / durationBase) * 100, 0, 100);
      var widthPct = clamp((asset.duration / durationBase) * 100, 6, 100);
      if (leftPct + widthPct > 100) widthPct = Math.max(4, 100 - leftPct);
      return 'left:' + leftPct.toFixed(3) + '%;width:' + widthPct.toFixed(3) + '%;';
    }

    function buildAssetLine(slot, type, asset) {
      if (!asset) {
        return '<div class="asset-track-line" data-slot-line="' + type + ':' + slot.id + '"><div class="asset-slot placeholder">Drop ' + type + '</div></div>';
      }
      var style = getClipStyle(slot, type, asset);
      var cls = type === 'audio' ? 'has-audio type-audio' : (type === 'image' ? 'has-image type-image' : 'has-video type-video');
      var title = (type === 'video' ? 'Video: ' : (type === 'audio' ? 'Audio: ' : 'Image: ')) + escHtml(asset.name) + ' (' + fmtShort(asset.duration) + ')';
      return '<div class="asset-track-line" data-slot-line="' + type + ':' + slot.id + '">' +
        '<div class="asset-slot ' + cls + '" draggable="true" data-asset-clip="' + type + ':' + slot.id + '" style="' + style + '">' +
          '<div class="asset-slot-main"><div class="asset-slot-visual"></div><span class="asset-slot-title">' + title + '</span></div>' +
          '<button type="button" data-clear-slot="' + type + ':' + slot.id + '">x</button>' +
        '</div>' +
      '</div>';
    }

    // ===== SYSTEM TRACKS (video segments, overlay, audio) =====
    var html = '';

    if (hasSysVideo) {
      var vidBlocksHtml = '';
      for (var si = 0; si < state.segments.length; si++) {
        var seg = state.segments[si];
        var lenOut = Math.max(0, seg.end - seg.start) / speed;
        var segStart = getSegmentOutputStart(si);
        var leftPct = totalOut > 0 ? (segStart / totalOut) * 100 * zoom : 0;
        var widthPct = totalOut > 0 ? (lenOut / totalOut) * 100 * zoom : 0;
        var selCls = (state.selectedClip && state.selectedClip.track === 'video' && state.selectedClip.id === seg.id) ? ' is-selected' : '';
        vidBlocksHtml += '<div class="tl-vid-block' + selCls + '" draggable="true" data-video-index="' + si + '" data-video-id="' + seg.id + '" style="left:' + leftPct.toFixed(3) + '%;width:' + Math.max(1, widthPct).toFixed(3) + '%;">' +
          '<div class="tl-film-bg"></div>' +
          '<div class="trim-handle left" data-track="video" data-side="left" data-index="' + si + '"></div>' +
          '<div class="trim-handle right" data-track="video" data-side="right" data-index="' + si + '"></div>' +
          '<div class="tl-clip-title">SEG ' + (si + 1) + '</div>' +
          '<div class="tl-clip-meta">' + seg.start.toFixed(1) + '\u2192' + seg.end.toFixed(1) + 's</div>' +
        '</div>';
      }
      html += buildSysTrackRow('video', 'Track 1', vidBlocksHtml);
    }

    if (hasSysOverlay) {
      html += buildSysTrackRow('overlay', 'Track 2', buildTimeClipsHtml(
        state.overlayClips, 'overlay', totalOut, zoom,
        function(c, i) { return 'OVL ' + (i + 1); },
        function(c) { return c.startOut.toFixed(1) + '\u2192' + c.endOut.toFixed(1) + 's'; }
      ));
    }

    if (hasSysAudio) {
      html += buildSysTrackRow('audio', 'Track 3', buildTimeClipsHtml(
        state.audioClips, 'audio', totalOut, zoom,
        function(c, i) { return 'AUD ' + (i + 1); },
        function(c) { return c.startOut.toFixed(1) + '\u2192' + c.endOut.toFixed(1) + 's'; }
      ));
    }

    // ===== ASSET SLOT TRACKS =====
    for (var i = 0; i < state.assetTrackSlots.length; i += 1) {
      var slot = state.assetTrackSlots[i];
      var v = slot.videoAssetId ? findAssetById(slot.videoAssetId) : null;
      var a = slot.audioAssetId ? findAssetById(slot.audioAssetId) : null;
      var im = slot.imageAssetId ? findAssetById(slot.imageAssetId) : null;
      var lines = [];
      if (v) lines.push(buildAssetLine(slot, 'video', v));
      if (a) lines.push(buildAssetLine(slot, 'audio', a));
      if (im) lines.push(buildAssetLine(slot, 'image', im));
      if (!lines.length) lines.push('<div class="asset-track-line" data-slot-line="any:' + slot.id + '"><div class="asset-slot placeholder">Drop media vao track</div></div>');
      html += '<div class="timeline-row asset-track-row" data-slot-id="' + slot.id + '">' +
        '<div class="asset-track-meta">' +
          '<div class="asset-track-icons"><span class="ico ico-eye">\u25C9</span><span class="ico ico-lock">\u2302</span></div>' +
          '<div class="asset-track-name">' + getSlotLabel(i) + '</div>' +
          '<div class="asset-track-controls">' +
            '<button type="button" title="Ap dung track" data-apply-slot="' + slot.id + '">\u25B6</button>' +
            '<button type="button" title="Mute" data-toggle-slot="mute:' + slot.id + '" class="' + (slot.muted ? 'is-active' : '') + '">M</button>' +
            '<button type="button" title="Solo" data-toggle-slot="solo:' + slot.id + '" class="' + (slot.solo ? 'is-active' : '') + '">S</button>' +
            '<button type="button" title="Lock" data-toggle-slot="locked:' + slot.id + '" class="' + (slot.locked ? 'is-active is-danger' : '') + '">L</button>' +
            '<button type="button" title="Len tren" data-move-slot="up:' + slot.id + '">\u2191</button>' +
            '<button type="button" title="Xuong duoi" data-move-slot="down:' + slot.id + '">\u2193</button>' +
          '</div>' +
        '</div>' +
        '<div class="asset-track ' + (slot.locked ? 'is-locked' : '') + '" data-slot-drop="' + slot.id + '">' +
          '<div class="asset-track-lines">' + lines.join('') + '</div>' +
        '</div>' +
      '</div>';
    }
    host.innerHTML = html;

    // ===== WIRE SYSTEM TRACK EVENTS =====
    var sysVideoLine = host.querySelector('[data-sys-line="video"]');
    if (sysVideoLine) {
      var sysVideoPxPerSec = sysVideoLine.clientWidth > 0 ? sysVideoLine.clientWidth / Math.max(totalOut, 1) : 0;
      host.querySelectorAll('.tl-vid-block').forEach(function (block) {
        var idx = Number(block.getAttribute('data-video-index'));
        var segId = block.getAttribute('data-video-id') || '';
        block.addEventListener('click', function (e) {
          if (e.target && e.target.classList.contains('trim-handle')) return;
          setSelectedClip('video', segId);
          renderSelectedClipInfo();
          updateFeatureVisibility();
          stopPlayback();
          jumpToOutput(getSegmentOutputStart(idx));
        });
        block.addEventListener('dragstart', function (e) {
          state.dragSegmentIndex = idx;
          block.classList.add('is-dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(idx));
          }
        });
        block.addEventListener('dragend', function () {
          state.dragSegmentIndex = -1;
          host.querySelectorAll('.tl-vid-block').forEach(function (x) {
            x.classList.remove('is-dragging');
            x.classList.remove('is-drop-target');
          });
        });
        block.addEventListener('dragover', function (e) {
          e.preventDefault();
          block.classList.add('is-drop-target');
        });
        block.addEventListener('dragleave', function () {
          block.classList.remove('is-drop-target');
        });
        block.addEventListener('drop', function (e) {
          e.preventDefault();
          block.classList.remove('is-drop-target');
          var dropAssetId = readAssetDragId(e);
          if (dropAssetId) { useAssetAsVideoSource(dropAssetId); return; }
          var from = state.dragSegmentIndex;
          var to = idx;
          if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || from >= state.segments.length) return;
          if (from === to || from + 1 === to) return;
          pushHistory();
          moveVideoSegment(from, to);
          renderAll();
          setStatus('Da sap xep lai segment.', false);
        });
      });
      if (sysVideoLine) {
        sysVideoLine.addEventListener('dragover', function (e) { e.preventDefault(); });
        sysVideoLine.addEventListener('drop', function (e) {
          e.preventDefault();
          var dropAssetId = readAssetDragId(e);
          if (dropAssetId) { useAssetAsVideoSource(dropAssetId); return; }
          var from = state.dragSegmentIndex;
          var to = state.segments.length;
          if (!Number.isFinite(from) || from < 0 || from >= state.segments.length || from === to) return;
          pushHistory();
          moveVideoSegment(from, to);
          renderAll();
        });
      }
      host.querySelectorAll('.tl-vid-block .trim-handle').forEach(function (h) {
        h.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var side = h.getAttribute('data-side');
          var index = Number(h.getAttribute('data-index'));
          startPointerAction({
            kind: 'resize-video', side: side, index: index, startX: e.clientX,
            pxPerSec: sysVideoPxPerSec,
            original: { start: state.segments[index].start, end: state.segments[index].end, outStart: getSegmentOutputStart(index) }
          });
        });
      });
    }

    function wireSysClipTrack(trackType, clips) {
      var sysLine = host.querySelector('[data-sys-line="' + trackType + '"]');
      if (!sysLine) return;
      var pxPerSec = sysLine.clientWidth > 0 ? sysLine.clientWidth / Math.max(totalOut, 1) : 0;
      var selector = trackType === 'overlay' ? '.tl-ovl-block' : '.tl-aud-block';
      host.querySelectorAll(selector).forEach(function (block) {
        var id = block.getAttribute('data-id');
        block.addEventListener('mousedown', function (e) {
          if (e.target && e.target.classList.contains('trim-handle')) return;
          var clip = clips.find(function (x) { return x.id === id; });
          if (!clip) return;
          startPointerAction({
            kind: 'move-' + trackType, id: id, startX: e.clientX, pxPerSec: pxPerSec,
            original: { startOut: clip.startOut, endOut: clip.endOut, sourceStart: clip.sourceStart, sourceEnd: clip.sourceEnd }
          });
        });
        block.addEventListener('click', function () {
          var clip = clips.find(function (x) { return x.id === id; });
          if (!clip) return;
          setSelectedClip(trackType, clip.id);
          renderSelectedClipInfo();
          updateFeatureVisibility();
          stopPlayback();
          jumpToOutput(clip.startOut);
          if (trackType === 'overlay') {
            state.selectedOverlayId = clip.id;
            setOverlayForm(clip);
            renderOverlaySelect();
          }
        });
      });
      host.querySelectorAll(selector + ' .trim-handle').forEach(function (h) {
        h.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var id = h.getAttribute('data-id');
          var side = h.getAttribute('data-side');
          var clip = clips.find(function (x) { return x.id === id; });
          if (!clip) return;
          startPointerAction({
            kind: 'resize-' + trackType, id: id, side: side, startX: e.clientX, pxPerSec: pxPerSec,
            original: { startOut: clip.startOut, endOut: clip.endOut, sourceStart: clip.sourceStart, sourceEnd: clip.sourceEnd }
          });
        });
      });
      if (trackType === 'audio') {
        sysLine.addEventListener('dragover', function (e) { if (readAssetDragId(e)) e.preventDefault(); });
        sysLine.addEventListener('drop', function (e) {
          var dropAssetId = readAssetDragId(e);
          if (!dropAssetId) return;
          e.preventDefault();
          useAssetAsAudioSource(dropAssetId);
        });
      }
    }

    if (hasSysOverlay) wireSysClipTrack('overlay', state.overlayClips);
    if (hasSysAudio) wireSysClipTrack('audio', state.audioClips);

    function resolveDropTime(lineEl, e) {
      var rect = lineEl.getBoundingClientRect();
      var x = clamp(e.clientX - rect.left, 0, rect.width || 1);
      var ratio = rect.width > 0 ? x / rect.width : 0;
      return clamp(durationBase * ratio, 0, durationBase);
    }

    function moveAssetClipBetweenSlots(fromSlotId, toSlotId, type, dropStartOut) {
      var fromSlot = findAssetSlotById(fromSlotId);
      var toSlot = findAssetSlotById(toSlotId);
      if (!fromSlot || !toSlot) return false;
      if (fromSlot.locked || toSlot.locked) {
        setStatus('Track dang lock, khong the di chuyen clip.', true);
        return false;
      }
      var key = getTrackAssetSlotKey(type);
      var startKey = getTrackAssetStartKey(type);
      if (!key || !startKey) return false;
      var movingId = fromSlot[key] || '';
      if (!movingId) return false;
      if (toSlot[key] && toSlot[key] !== movingId) {
        setStatus('Track dich da co clip cung loai.', true);
        return false;
      }
      fromSlot[key] = '';
      fromSlot[startKey] = 0;
      toSlot[key] = movingId;
      toSlot[startKey] = Math.max(0, Number(dropStartOut) || 0);
      return true;
    }

    host.querySelectorAll('[data-slot-line]').forEach(function (lineEl) {
      var lineRaw = lineEl.getAttribute('data-slot-line') || '';
      var linePart = lineRaw.split(':');
      var lineType = linePart[0] || 'any';
      var slotId = linePart[1] || '';

      lineEl.addEventListener('dragover', function (e) {
        var clipRaw = e.dataTransfer ? (e.dataTransfer.getData('application/x-media-asset-clip') || '') : '';
        var aid = readAssetDragId(e);
        if (!clipRaw && !aid) return;
        e.preventDefault();
        lineEl.classList.add('is-drop-target');
      });

      lineEl.addEventListener('dragleave', function () {
        lineEl.classList.remove('is-drop-target');
      });

      lineEl.addEventListener('drop', function (e) {
        lineEl.classList.remove('is-drop-target');
        var slot = findAssetSlotById(slotId);
        if (!slot) return;
        var dropStart = resolveDropTime(lineEl, e);
        var clipRaw = e.dataTransfer ? (e.dataTransfer.getData('application/x-media-asset-clip') || '') : '';
        if (clipRaw) {
          e.preventDefault();
          var cp = clipRaw.split(':');
          var clipType = cp[0] || '';
          var fromSlotId = cp[1] || '';
          if (!clipType || !fromSlotId) return;
          if (lineType !== 'any' && lineType !== clipType) return;
          pushHistory();
          if (moveAssetClipBetweenSlots(fromSlotId, slotId, clipType, dropStart)) {
            renderAssetTracks();
            renderAssetTable();
          }
          return;
        }

        var aid = readAssetDragId(e);
        if (!aid) return;
        var asset = findAssetById(aid);
        if (!asset) return;
        if (lineType !== 'any' && lineType !== asset.type) return;
        e.preventDefault();
        if (slot.locked) {
          setStatus('Track dang lock, khong the thay doi media.', true);
          return;
        }
        if (assignAssetToSlot(aid, slotId)) {
          var startKey = getTrackAssetStartKey(asset.type);
          if (startKey) slot[startKey] = dropStart;
          renderAssetTracks();
          renderAssetTable();
          setStatus('Da dat media vao ' + getAssetTrackName(aid) + '.', false);
        }
      });
    });

    host.querySelectorAll('[data-slot-drop]').forEach(function (el) {
      var slotId = el.getAttribute('data-slot-drop') || '';
      el.addEventListener('dragover', function (e) {
        var hasAsset = !!readAssetDragId(e);
        var hasClip = !!(e.dataTransfer && e.dataTransfer.getData('application/x-media-asset-clip'));
        if (!hasAsset && !hasClip) return;
        e.preventDefault();
        el.classList.add('is-drop-target');
      });
      el.addEventListener('dragleave', function () {
        el.classList.remove('is-drop-target');
      });
      el.addEventListener('drop', function (e) {
        el.classList.remove('is-drop-target');
        var aid = readAssetDragId(e);
        if (!aid) return;
        e.preventDefault();
        var slot = findAssetSlotById(slotId);
        if (slot && slot.locked) {
          setStatus('Track dang lock, khong the thay doi media.', true);
          return;
        }
        if (assignAssetToSlot(aid, slotId)) {
          renderAssetTracks();
          renderAssetTable();
          setStatus('Da dat media vao ' + getAssetTrackName(aid) + '.', false);
        }
      });
    });

    host.querySelectorAll('[data-clear-slot]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var raw = btn.getAttribute('data-clear-slot') || '';
        var p = raw.split(':');
        var type = p[0] || '';
        var id = p[1] || '';
        var slot = findAssetSlotById(id);
        if (!slot) return;
        if (slot.locked) {
          setStatus('Track dang lock, khong the xoa media.', true);
          return;
        }
        if (type === 'video') slot.videoAssetId = '';
        if (type === 'audio') slot.audioAssetId = '';
        if (type === 'image') slot.imageAssetId = '';
        if (type === 'video') slot.videoStartOut = 0;
        if (type === 'audio') slot.audioStartOut = 0;
        if (type === 'image') slot.imageStartOut = 0;
        renderAssetTracks();
        renderAssetTable();
      });
    });

    host.querySelectorAll('[data-asset-clip]').forEach(function (clipEl) {
      var raw = clipEl.getAttribute('data-asset-clip') || '';
      var p = raw.split(':');
      var type = p[0] || '';
      var slotId = p[1] || '';

      clipEl.addEventListener('dragstart', function (e) {
        if (!e.dataTransfer) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('application/x-media-asset-clip', type + ':' + slotId);
        clipEl.classList.add('is-dragging');
      });

      clipEl.addEventListener('dragend', function () {
        clipEl.classList.remove('is-dragging');
      });

      clipEl.addEventListener('mousedown', function (e) {
        if (e.target && e.target.tagName === 'BUTTON') return;
        var slot = findAssetSlotById(slotId);
        if (!slot || slot.locked) return;
        var assetIdKey = getTrackAssetSlotKey(type);
        var startKey = getTrackAssetStartKey(type);
        if (!assetIdKey || !startKey || !slot[assetIdKey]) return;
        var asset = findAssetById(slot[assetIdKey]);
        if (!asset) return;
        var parentLine = clipEl.parentElement;
        var pxPerSec = parentLine ? ((parentLine.clientWidth || 1) / Math.max(durationBase, 1)) : 0;
        startPointerAction({
          kind: 'move-asset',
          slotId: slotId,
          type: type,
          startX: e.clientX,
          pxPerSec: pxPerSec,
          durationBase: durationBase,
          assetDuration: Number(asset.duration) || 0,
          original: {
            startOut: Number(slot[startKey]) || 0
          }
        });
      });
    });

    host.querySelectorAll('[data-apply-slot]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-apply-slot') || '';
        applyTrackPairToPreview(id);
      });
    });

    host.querySelectorAll('[data-toggle-slot]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var raw = btn.getAttribute('data-toggle-slot') || '';
        var p = raw.split(':');
        var mode = p[0] || '';
        var id = p[1] || '';
        var slot = findAssetSlotById(id);
        if (!slot) return;
        if (mode === 'mute') slot.muted = !slot.muted;
        if (mode === 'solo') slot.solo = !slot.solo;
        if (mode === 'locked') slot.locked = !slot.locked;
        renderAssetTracks();
      });
    });

    host.querySelectorAll('[data-move-slot]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var raw = btn.getAttribute('data-move-slot') || '';
        var p = raw.split(':');
        var mode = p[0] || '';
        var id = p[1] || '';
        moveAssetTrack(id, mode === 'up' ? -1 : 1);
      });
    });
  }

  function getPxPerSecond(host) {
    var total = getOutputDuration();
    var width = host ? host.scrollWidth : 1;
    return total > 0 ? width / total : 0;
  }

  function updateTimelineGeometry() {
    var lane = ui.timelineLane;
    var grid = ui.timelineGrid;
    if (!lane || !grid) return;

    var total = getOutputDuration();
    var zoom = getZoom();
    var basePxPerSec = 110;
    var target = Math.max(380, total * basePxPerSec * zoom);
    var width = Math.max(target, lane.clientWidth - 16);
    grid.style.width = width + 'px';
    lane.style.backgroundSize = (36 * zoom).toFixed(2) + 'px 100%';
    renderTimelineRuler();
  }

  function makeTrackPlaceholder(host, text) {
    host.innerHTML = '<div class="timeline-placeholder">' + text + '</div>';
  }

  function renderVideoTrack() {
    var host = ui.timelineTrackVideo;
    if (!host) return;

    if (!state.segments.length) {
      makeTrackPlaceholder(host, 'Chua co segment de sap xep.');
      host.ondragover = function (e) {
        if (readAssetDragId(e)) e.preventDefault();
      };
      host.ondrop = function (e) {
        var dropAssetId = readAssetDragId(e);
        if (!dropAssetId) return;
        e.preventDefault();
        useAssetAsVideoSource(dropAssetId);
      };
      return;
    }

    var totalOut = getOutputDuration();
    var speed = getSpeed();
    var zoom = getZoom();
    var html = '';

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      var lenOut = Math.max(0, seg.end - seg.start) / speed;
      var widthPct = totalOut > 0 ? (lenOut / totalOut) * 100 * zoom : 0;
      var widthCss = 'width:' + Math.max(8, widthPct).toFixed(3) + '%;';
      var selectedCls = (state.selectedClip && state.selectedClip.track === 'video' && state.selectedClip.id === seg.id) ? ' is-selected' : '';

      html += '<div class="timeline-block track-video' + selectedCls + '" draggable="true" data-video-index="' + i + '" data-video-id="' + seg.id + '" style="' + widthCss + '">' +
        '<div class="trim-handle left" data-track="video" data-side="left" data-index="' + i + '"></div>' +
        '<div class="trim-handle right" data-track="video" data-side="right" data-index="' + i + '"></div>' +
        '<div class="t-title">SEG ' + (i + 1) + '</div>' +
        '<div class="t-meta">' + seg.start.toFixed(2) + 's -> ' + seg.end.toFixed(2) + 's</div>' +
        '<div class="t-meta">Len: ' + lenOut.toFixed(2) + 's</div>' +
      '</div>';
    }

    host.innerHTML = html;

    host.querySelectorAll('.timeline-block').forEach(function (block) {
      var idx = Number(block.getAttribute('data-video-index'));
      var segId = block.getAttribute('data-video-id') || '';

      block.addEventListener('click', function (e) {
        if (e.target && e.target.classList && e.target.classList.contains('trim-handle')) return;
        setSelectedClip('video', segId);
        renderSelectedClipInfo();
        updateFeatureVisibility();
        stopPlayback();
        jumpToOutput(getSegmentOutputStart(idx));
      });

      block.addEventListener('dragstart', function (e) {
        state.dragSegmentIndex = idx;
        block.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
        }
      });

      block.addEventListener('dragend', function () {
        state.dragSegmentIndex = -1;
        host.querySelectorAll('.timeline-block').forEach(function (x) {
          x.classList.remove('is-dragging');
          x.classList.remove('is-drop-target');
        });
      });

      block.addEventListener('dragover', function (e) {
        e.preventDefault();
        block.classList.add('is-drop-target');
      });

      block.addEventListener('dragleave', function () {
        block.classList.remove('is-drop-target');
      });

      block.addEventListener('drop', function (e) {
        e.preventDefault();
        block.classList.remove('is-drop-target');
        var dropAssetId = readAssetDragId(e);
        if (dropAssetId) {
          useAssetAsVideoSource(dropAssetId);
          return;
        }
        var from = state.dragSegmentIndex;
        var to = idx;
        if (!Number.isFinite(from) || !Number.isFinite(to)) return;
        if (from < 0 || from >= state.segments.length) return;
        if (to < 0 || to > state.segments.length) return;
        if (from === to || from + 1 === to) return;
        pushHistory();
        moveVideoSegment(from, to);
        renderAll();
        setStatus('Da sap xep lai segment tren Video track.', false);
      });
    });

    host.ondragover = function (e) { e.preventDefault(); };
    host.ondrop = function (e) {
      e.preventDefault();
      var dropAssetId = readAssetDragId(e);
      if (dropAssetId) {
        useAssetAsVideoSource(dropAssetId);
        return;
      }
      if (e.target !== host) return;
      var from = state.dragSegmentIndex;
      var to = state.segments.length;
      if (!Number.isFinite(from)) return;
      if (from < 0 || from >= state.segments.length) return;
      if (from === to || from + 1 === to) return;
      pushHistory();
      moveVideoSegment(from, to);
      renderAll();
      setStatus('Da dua segment xuong cuoi track.', false);
    };

    host.querySelectorAll('.trim-handle').forEach(function (h) {
      h.addEventListener('mousedown', function (e) {
        e.preventDefault();
        var side = h.getAttribute('data-side');
        var index = Number(h.getAttribute('data-index'));
        startPointerAction({
          kind: 'resize-video',
          side: side,
          index: index,
          startX: e.clientX,
          pxPerSec: getPxPerSecond(host),
          original: {
            start: state.segments[index].start,
            end: state.segments[index].end,
            outStart: getSegmentOutputStart(index)
          }
        });
      });
    });
  }

  function renderTimeTrack(host, clips, trackType, placeholderText, titleBuilder, metaBuilder) {
    if (!host) return;
    if (!clips.length) {
      makeTrackPlaceholder(host, placeholderText);
      if (trackType === 'audio') {
        host.ondragover = function (e) {
          if (readAssetDragId(e)) e.preventDefault();
        };
        host.ondrop = function (e) {
          var dropAssetId = readAssetDragId(e);
          if (!dropAssetId) return;
          e.preventDefault();
          useAssetAsAudioSource(dropAssetId);
        };
      }
      return;
    }

    var totalOut = getOutputDuration();
    var zoom = getZoom();
    var html = '';

    for (var i = 0; i < clips.length; i += 1) {
      var c = clips[i];
      var len = Math.max(0.05, c.endOut - c.startOut);
      var leftPct = totalOut > 0 ? (c.startOut / totalOut) * 100 * zoom : 0;
      var widthPct = totalOut > 0 ? (len / totalOut) * 100 * zoom : 0;
      var cls = trackType === 'overlay' ? 'track-overlay' : 'track-audio';
      var selectedCls = (state.selectedClip && state.selectedClip.track === trackType && state.selectedClip.id === c.id) ? ' is-selected' : '';
      var style = 'position:absolute; left:' + leftPct.toFixed(4) + '%; width:' + Math.max(4, widthPct).toFixed(4) + '%;';

      html += '<div class="timeline-block ' + cls + selectedCls + '" data-track="' + trackType + '" data-id="' + c.id + '" style="' + style + '">' +
        '<div class="trim-handle left" data-track="' + trackType + '" data-side="left" data-id="' + c.id + '"></div>' +
        '<div class="trim-handle right" data-track="' + trackType + '" data-side="right" data-id="' + c.id + '"></div>' +
        '<div class="t-title">' + titleBuilder(c, i) + '</div>' +
        '<div class="t-meta">' + metaBuilder(c) + '</div>' +
      '</div>';
    }

    host.innerHTML = html;

    host.querySelectorAll('.timeline-block').forEach(function (block) {
      var id = block.getAttribute('data-id');
      block.addEventListener('mousedown', function (e) {
        if (e.target && e.target.classList && e.target.classList.contains('trim-handle')) return;
        var clip = clips.find(function (x) { return x.id === id; });
        if (!clip) return;
        startPointerAction({
          kind: 'move-' + trackType,
          id: id,
          startX: e.clientX,
          pxPerSec: getPxPerSecond(host),
          original: {
            startOut: clip.startOut,
            endOut: clip.endOut,
            sourceStart: clip.sourceStart,
            sourceEnd: clip.sourceEnd
          }
        });
      });

      block.addEventListener('click', function () {
        var clip = clips.find(function (x) { return x.id === id; });
        if (!clip) return;
        setSelectedClip(trackType, clip.id);
        renderSelectedClipInfo();
        updateFeatureVisibility();
        stopPlayback();
        jumpToOutput(clip.startOut);
        if (trackType === 'overlay') {
          state.selectedOverlayId = clip.id;
          setOverlayForm(clip);
          renderOverlaySelect();
        }
      });
    });

    host.querySelectorAll('.trim-handle').forEach(function (h) {
      h.addEventListener('mousedown', function (e) {
        e.preventDefault();
        var id = h.getAttribute('data-id');
        var side = h.getAttribute('data-side');
        var clip = clips.find(function (x) { return x.id === id; });
        if (!clip) return;
        startPointerAction({
          kind: 'resize-' + trackType,
          id: id,
          side: side,
          startX: e.clientX,
          pxPerSec: getPxPerSecond(host),
          original: {
            startOut: clip.startOut,
            endOut: clip.endOut,
            sourceStart: clip.sourceStart,
            sourceEnd: clip.sourceEnd
          }
        });
      });
    });

    if (trackType === 'audio') {
      host.ondragover = function (e) {
        if (readAssetDragId(e)) e.preventDefault();
      };
      host.ondrop = function (e) {
        var dropAssetId = readAssetDragId(e);
        if (!dropAssetId) return;
        e.preventDefault();
        useAssetAsAudioSource(dropAssetId);
      };
    }
  }

  function renderTimelineTracks() {
    renderVideoTrack();

    renderTimeTrack(
      ui.timelineTrackOverlay,
      state.overlayClips,
      'overlay',
      'Chua co overlay clip.',
      function (_, i) { return 'OVL ' + (i + 1); },
      function (c) { return c.startOut.toFixed(2) + 's -> ' + c.endOut.toFixed(2) + 's'; }
    );

    renderTimeTrack(
      ui.timelineTrackAudio,
      state.audioClips,
      'audio',
      'Chua co audio clip.',
      function (_, i) { return 'AUD ' + (i + 1); },
      function (c) { return c.startOut.toFixed(2) + 's -> ' + c.endOut.toFixed(2) + 's'; }
    );
  }

  function startPointerAction(action) {
    if (action && /^resize-|^move-/.test(action.kind || '')) {
      pushHistory();
    }
    state.pointerAction = action;
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', stopPointerAction);
  }

  function splitSelectedClip() {
    if (!state.selectedClip) {
      setStatus('Vui long chon clip de split.', true);
      return;
    }

    if (state.selectedClip.track === 'video') {
      var idx = state.segments.findIndex(function (s) { return s.id === state.selectedClip.id; });
      if (idx < 0) return;
      var src = outputToSource(state.playheadOutput).sourceTime;
      var seg = state.segments[idx];
      if (!(src > seg.start + 0.05 && src < seg.end - 0.05)) {
        setStatus('Playhead khong nam trong clip video dang chon.', true);
        return;
      }
      pushHistory();
      var left = { id: createId('v'), start: seg.start, end: src };
      var right = { id: createId('v'), start: src, end: seg.end };
      state.segments.splice(idx, 1, left, right);
      setSelectedClip('video', right.id);
      renderAll();
      setStatus('Da split clip video dang chon.', false);
      return;
    }

    if (state.selectedClip.track === 'overlay') {
      var ov = findOverlayById(state.selectedClip.id);
      if (!ov) return;
      var tOut = state.playheadOutput;
      if (!(tOut > ov.startOut + 0.05 && tOut < ov.endOut - 0.05)) {
        setStatus('Playhead khong nam trong overlay clip dang chon.', true);
        return;
      }
      pushHistory();
      var ov2 = cloneData(ov);
      ov2.id = createId('o');
      ov2.startOut = tOut;
      ov.endOut = tOut;
      var idxOv = state.overlayClips.findIndex(function (c) { return c.id === ov.id; });
      state.overlayClips.splice(idxOv + 1, 0, ov2);
      setSelectedClip('overlay', ov2.id);
      renderAll();
      setStatus('Da split overlay clip.', false);
      return;
    }

    if (state.selectedClip.track === 'audio') {
      var aud = state.audioClips.find(function (c) { return c.id === state.selectedClip.id; });
      if (!aud) return;
      var t = state.playheadOutput;
      if (!(t > aud.startOut + 0.05 && t < aud.endOut - 0.05)) {
        setStatus('Playhead khong nam trong audio clip dang chon.', true);
        return;
      }
      pushHistory();
      var rel = t - aud.startOut;
      var sourceSplit = aud.sourceStart + rel;
      var aud2 = cloneData(aud);
      aud2.id = createId('a');
      aud2.startOut = t;
      aud2.sourceStart = sourceSplit;
      aud.endOut = t;
      aud.sourceEnd = sourceSplit;
      var idxAud = state.audioClips.findIndex(function (c) { return c.id === aud.id; });
      state.audioClips.splice(idxAud + 1, 0, aud2);
      setSelectedClip('audio', aud2.id);
      renderAll();
      setStatus('Da split audio clip.', false);
    }
  }

  function duplicateSelectedClip() {
    if (!state.selectedClip) {
      setStatus('Vui long chon clip de duplicate.', true);
      return;
    }

    pushHistory();
    if (state.selectedClip.track === 'video') {
      var idx = state.segments.findIndex(function (s) { return s.id === state.selectedClip.id; });
      if (idx < 0) return;
      var seg = cloneData(state.segments[idx]);
      seg.id = createId('v');
      state.segments.splice(idx + 1, 0, seg);
      setSelectedClip('video', seg.id);
    } else if (state.selectedClip.track === 'overlay') {
      var ov = findOverlayById(state.selectedClip.id);
      if (!ov) return;
      var ov2 = cloneData(ov);
      ov2.id = createId('o');
      var shiftO = Math.max(0.25, ov.endOut - ov.startOut);
      ov2.startOut = ov.startOut + shiftO;
      ov2.endOut = ov.endOut + shiftO;
      state.overlayClips.push(ov2);
      setSelectedClip('overlay', ov2.id);
    } else if (state.selectedClip.track === 'audio') {
      var aud = state.audioClips.find(function (c) { return c.id === state.selectedClip.id; });
      if (!aud) return;
      var aud2 = cloneData(aud);
      aud2.id = createId('a');
      var shiftA = Math.max(0.25, aud.endOut - aud.startOut);
      aud2.startOut = aud.startOut + shiftA;
      aud2.endOut = aud.endOut + shiftA;
      state.audioClips.push(aud2);
      setSelectedClip('audio', aud2.id);
    }

    normalizeTrackClips();
    renderAll();
    setStatus('Da duplicate clip dang chon.', false);
  }

  function deleteSelectedClip(options) {
    if (!state.selectedClip) {
      setStatus('Vui long chon clip de xoa.', true);
      return;
    }

    var ripple = !!(options && options.ripple);
    var rangeStart = null;
    var rangeEnd = null;

    pushHistory();
    if (state.selectedClip.track === 'video') {
      var vr = getVideoSegmentOutputRangeById(state.selectedClip.id);
      if (vr) {
        rangeStart = vr.startOut;
        rangeEnd = vr.endOut;
      }
      state.segments = state.segments.filter(function (s) { return s.id !== state.selectedClip.id; });
    } else if (state.selectedClip.track === 'overlay') {
      var ov = findOverlayById(state.selectedClip.id);
      if (ov) {
        rangeStart = ov.startOut;
        rangeEnd = ov.endOut;
      }
      state.overlayClips = state.overlayClips.filter(function (c) { return c.id !== state.selectedClip.id; });
    } else if (state.selectedClip.track === 'audio') {
      var aud = state.audioClips.find(function (c) { return c.id === state.selectedClip.id; });
      if (aud) {
        rangeStart = aud.startOut;
        rangeEnd = aud.endOut;
      }
      state.audioClips = state.audioClips.filter(function (c) { return c.id !== state.selectedClip.id; });
    }

    if (ripple) rippleDeleteRange(rangeStart, rangeEnd);

    clearSelectedClip();
    normalizeTrackClips();
    renderAll();
    setStatus(ripple ? 'Da ripple delete clip va don timeline.' : 'Da xoa clip dang chon.', false);
  }

  function getVideoSegmentOutputRangeById(segId) {
    var out = 0;
    var speed = getSpeed();
    for (var i = 0; i < state.segments.length; i++) {
      var s = state.segments[i];
      var d = Math.max(0, s.end - s.start) / speed;
      if (s.id === segId) return { startOut: out, endOut: out + d };
      out += d;
    }
    return null;
  }

  function applyRippleOnTimedTrack(clips, rangeStart, rangeEnd) {
    var shift = Math.max(0, rangeEnd - rangeStart);
    if (shift <= 0) return clips;
    var next = [];
    clips.forEach(function (clip) {
      var c = cloneData(clip);
      if (c.endOut <= rangeStart) {
        next.push(c);
        return;
      }
      if (c.startOut >= rangeEnd) {
        c.startOut -= shift;
        c.endOut -= shift;
        next.push(c);
        return;
      }

      if (c.startOut < rangeStart && c.endOut > rangeEnd) {
        c.endOut -= shift;
        if (Number.isFinite(c.sourceEnd)) c.sourceEnd -= shift;
        next.push(c);
        return;
      }

      if (c.startOut < rangeStart && c.endOut > rangeStart && c.endOut <= rangeEnd) {
        var keepDurLeft = Math.max(0, rangeStart - c.startOut);
        c.endOut = rangeStart;
        if (Number.isFinite(c.sourceStart)) c.sourceEnd = c.sourceStart + keepDurLeft;
        next.push(c);
        return;
      }

      if (c.startOut >= rangeStart && c.endOut <= rangeEnd) {
        return;
      }

      if (c.startOut >= rangeStart && c.startOut < rangeEnd && c.endOut > rangeEnd) {
        var headCut = rangeEnd - c.startOut;
        c.startOut = rangeStart;
        c.endOut -= shift;
        if (Number.isFinite(c.sourceStart)) c.sourceStart += headCut;
        next.push(c);
        return;
      }
    });
    return next.filter(function (c) { return c.endOut > c.startOut; });
  }

  function rippleDeleteRange(rangeStart, rangeEnd) {
    if (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart) return;
    state.overlayClips = applyRippleOnTimedTrack(state.overlayClips, rangeStart, rangeEnd);
    state.audioClips = applyRippleOnTimedTrack(state.audioClips, rangeStart, rangeEnd);
  }

  function stopPointerAction() {
    if (!state.pointerAction) return;
    state.pointerAction = null;
    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', stopPointerAction);
    clearTimelineSnapGuide();
    normalizeTrackClips();
    renderAll();
  }

  function onPointerMove(e) {
    var act = state.pointerAction;
    if (!act) return;
    var dx = e.clientX - act.startX;
    var deltaSec = act.pxPerSec > 0 ? dx / act.pxPerSec : 0;
    var totalOut = getOutputDuration();
    var speed = getSpeed();
    var snapSec = state.snapEnabled ? getSnapThresholdSec(act.pxPerSec) : 0;
    var snapGuideOut = null;

    if (act.kind === 'move-asset') {
      var slotA = findAssetSlotById(act.slotId);
      if (!slotA) return;
      if (slotA.locked) return;
      var startKeyA = getTrackAssetStartKey(act.type);
      if (!startKeyA) return;
      var maxStart = Math.max(0, (Number(act.durationBase) || 0) - (Number(act.assetDuration) || 0));
      var nsA = clamp((Number(act.original.startOut) || 0) + deltaSec, 0, maxStart);
      slotA[startKeyA] = nsA;
      clearTimelineSnapGuide();
      renderAssetTracks();
      return;
    }

    if (act.kind === 'resize-video') {
      var seg = state.segments[act.index];
      if (!seg) return;
      if (act.side === 'left') {
        var newStart = clamp(act.original.start + deltaSec * speed, 0, seg.end - 0.05);
        if (snapSec > 0) {
          var outStart = act.original.outStart;
          var lenOutL = (seg.end - newStart) / speed;
          var outEndCandidate = outStart + lenOutL;
          var pointsL = collectSnapPoints('video', '', act.index);
          var snappedEndL = snapScalar(outEndCandidate, pointsL, snapSec);
          if (Math.abs(snappedEndL - outEndCandidate) <= snapSec) {
            var newLenL = Math.max(0.05, snappedEndL - outStart);
            newStart = clamp(seg.end - newLenL * speed, 0, seg.end - 0.05);
            snapGuideOut = snappedEndL;
          }
        }
        seg.start = newStart;
      } else {
        var newEnd = clamp(act.original.end + deltaSec * speed, seg.start + 0.05, state.videoDuration || 0);
        if (snapSec > 0) {
          var outStartR = act.original.outStart;
          var outEndR = outStartR + (newEnd - seg.start) / speed;
          var pointsR = collectSnapPoints('video', '', act.index);
          var snappedOutEnd = snapScalar(outEndR, pointsR, snapSec);
          if (Math.abs(snappedOutEnd - outEndR) <= snapSec) {
            var newLenR = Math.max(0.05, snappedOutEnd - outStartR);
            newEnd = clamp(seg.start + newLenR * speed, seg.start + 0.05, state.videoDuration || 0);
            snapGuideOut = snappedOutEnd;
          }
        }
        seg.end = newEnd;
      }
      renderAll();
      if (snapGuideOut != null) showTimelineSnapGuide(snapGuideOut, totalOut); else clearTimelineSnapGuide();
      return;
    }

    if (act.kind === 'move-overlay' || act.kind === 'resize-overlay') {
      var ov = findOverlayById(act.id);
      if (!ov) return;

      if (act.kind === 'move-overlay') {
        var len = act.original.endOut - act.original.startOut;
        var ns = clamp(act.original.startOut + deltaSec, 0, Math.max(0, totalOut - len));
        var ne = ns + len;
        if (snapSec > 0) {
          var pointsOm = collectSnapPoints('overlay', ov.id, -1);
          var snapped = snapRange(ns, ne, pointsOm, snapSec);
          if (Math.abs(snapped.start - ns) <= snapSec) snapGuideOut = snapped.start;
          else if (Math.abs(snapped.end - ne) <= snapSec) snapGuideOut = snapped.end;
          ns = clamp(snapped.start, 0, Math.max(0, totalOut - len));
          ne = ns + len;
        }
        ov.startOut = ns;
        ov.endOut = ne;
      } else if (act.side === 'left') {
        var newOvStart = clamp(act.original.startOut + deltaSec, 0, ov.endOut - 0.05);
        if (snapSec > 0) {
          var pointsOl = collectSnapPoints('overlay', ov.id, -1);
          newOvStart = snapScalar(newOvStart, pointsOl, snapSec);
          newOvStart = clamp(newOvStart, 0, ov.endOut - 0.05);
          if (Math.abs(newOvStart - (act.original.startOut + deltaSec)) <= snapSec) snapGuideOut = newOvStart;
        }
        ov.startOut = newOvStart;
      } else {
        var newOvEnd = clamp(act.original.endOut + deltaSec, ov.startOut + 0.05, totalOut);
        if (snapSec > 0) {
          var pointsOr = collectSnapPoints('overlay', ov.id, -1);
          newOvEnd = snapScalar(newOvEnd, pointsOr, snapSec);
          newOvEnd = clamp(newOvEnd, ov.startOut + 0.05, totalOut);
          if (Math.abs(newOvEnd - (act.original.endOut + deltaSec)) <= snapSec) snapGuideOut = newOvEnd;
        }
        ov.endOut = newOvEnd;
      }

      if (state.selectedOverlayId === ov.id) setOverlayForm(ov);
      renderAll();
      if (snapGuideOut != null) showTimelineSnapGuide(snapGuideOut, totalOut); else clearTimelineSnapGuide();
      return;
    }

    if (act.kind === 'move-audio' || act.kind === 'resize-audio') {
      var aud = state.audioClips.find(function (c) { return c.id === act.id; });
      if (!aud) return;

      if (act.kind === 'move-audio') {
        var clipLen = act.original.endOut - act.original.startOut;
        var ns2 = clamp(act.original.startOut + deltaSec, 0, Math.max(0, totalOut - clipLen));
        var ne2 = ns2 + clipLen;
        if (snapSec > 0) {
          var pointsAm = collectSnapPoints('audio', aud.id, -1);
          var snappedA = snapRange(ns2, ne2, pointsAm, snapSec);
          if (Math.abs(snappedA.start - ns2) <= snapSec) snapGuideOut = snappedA.start;
          else if (Math.abs(snappedA.end - ne2) <= snapSec) snapGuideOut = snappedA.end;
          ns2 = clamp(snappedA.start, 0, Math.max(0, totalOut - clipLen));
          ne2 = ns2 + clipLen;
        }
        aud.startOut = ns2;
        aud.endOut = ne2;
      } else if (act.side === 'left') {
        var newStartOut = clamp(act.original.startOut + deltaSec, 0, aud.endOut - 0.05);
        if (snapSec > 0) {
          var pointsAl = collectSnapPoints('audio', aud.id, -1);
          newStartOut = snapScalar(newStartOut, pointsAl, snapSec);
          newStartOut = clamp(newStartOut, 0, aud.endOut - 0.05);
          if (Math.abs(newStartOut - (act.original.startOut + deltaSec)) <= snapSec) snapGuideOut = newStartOut;
        }
        var shift = newStartOut - act.original.startOut;
        var newSourceStart = clamp((act.original.sourceStart || 0) + shift, 0, (act.original.sourceEnd || state.musicDuration || 0) - 0.05);
        aud.startOut = newStartOut;
        aud.sourceStart = newSourceStart;
      } else {
        var newEndOut = clamp(act.original.endOut + deltaSec, aud.startOut + 0.05, totalOut);
        if (snapSec > 0) {
          var pointsAr = collectSnapPoints('audio', aud.id, -1);
          newEndOut = snapScalar(newEndOut, pointsAr, snapSec);
          newEndOut = clamp(newEndOut, aud.startOut + 0.05, totalOut);
          if (Math.abs(newEndOut - (act.original.endOut + deltaSec)) <= snapSec) snapGuideOut = newEndOut;
        }
        var shiftEnd = newEndOut - act.original.endOut;
        var maxEnd = state.musicDuration || (act.original.sourceEnd || 0);
        aud.endOut = newEndOut;
        aud.sourceEnd = clamp((act.original.sourceEnd || 0) + shiftEnd, (aud.sourceStart || 0) + 0.05, maxEnd);
      }

      renderAll();
      if (snapGuideOut != null) showTimelineSnapGuide(snapGuideOut, totalOut); else clearTimelineSnapGuide();
    }
  }

  function renderAll() {
    normalizeTrackClips();
    updateTimelineGeometry();
    renderSegmentTable();
    renderAssetTracks();
    renderAssetTable();
    renderOverlaySelect();
    renderSelectedClipInfo();
    updateFeatureVisibility();
    syncTimeUi();
    drawFrame();
  }

  function renderTimelineClipStrip() {
    var host = ui.timelineClipStrip;
    if (!host) return;

    var total = Math.max(0.1, getOutputDuration());
    var items = [];

    for (var i = 0; i < state.segments.length; i += 1) {
      var seg = state.segments[i];
      var startOut = getSegmentOutputStart(i);
      var endOut = startOut + Math.max(0, seg.end - seg.start) / getSpeed();
      items.push({
        track: 'video',
        videoIndex: i,
        id: seg.id,
        label: 'Video SEG ' + (i + 1),
        startOut: startOut,
        endOut: endOut,
        meta: seg.start.toFixed(2) + 's -> ' + seg.end.toFixed(2) + 's'
      });
    }

    state.overlayClips.forEach(function (c, idx) {
      items.push({
        track: 'overlay',
        id: c.id,
        label: 'Overlay ' + (idx + 1),
        startOut: c.startOut,
        endOut: c.endOut,
        meta: c.startOut.toFixed(2) + 's -> ' + c.endOut.toFixed(2) + 's'
      });
    });

    state.audioClips.forEach(function (c, idx) {
      items.push({
        track: 'audio',
        id: c.id,
        label: 'Audio ' + (idx + 1),
        startOut: c.startOut,
        endOut: c.endOut,
        meta: c.startOut.toFixed(2) + 's -> ' + c.endOut.toFixed(2) + 's'
      });
    });

    if (!items.length) {
      host.innerHTML = '<div class="timeline-placeholder">Chua co doi tuong tren timeline.</div>';
      return;
    }

    items.sort(function (a, b) {
      if (a.startOut !== b.startOut) return a.startOut - b.startOut;
      return a.endOut - b.endOut;
    });

    var html = '';
    items.forEach(function (item) {
      var len = Math.max(0.05, item.endOut - item.startOut);
      var w = Math.max(110, Math.min(320, (len / total) * 820));
      var selected = state.selectedClip && state.selectedClip.track === item.track && state.selectedClip.id === item.id;
      var draggable = item.track === 'video' ? 'true' : 'false';
      var idxAttr = item.track === 'video' ? (' data-strip-video-index="' + item.videoIndex + '"') : '';
      html += '<div class="clip-strip-item type-' + item.track + (selected ? ' is-selected' : '') + '" draggable="' + draggable + '" data-strip-track="' + item.track + '" data-strip-id="' + item.id + '"' + idxAttr + ' style="width:' + w.toFixed(0) + 'px">' +
        '<div class="title">' + escHtml(item.label) + '</div>' +
        '<div class="meta">' + escHtml(item.meta) + '</div>' +
      '</div>';
    });
    host.innerHTML = html;

    host.querySelectorAll('[data-strip-track]').forEach(function (el) {
      el.addEventListener('click', function () {
        var track = el.getAttribute('data-strip-track') || '';
        var id = el.getAttribute('data-strip-id') || '';
        if (!track || !id) return;
        setSelectedClip(track, id);
        renderSelectedClipInfo();
        updateFeatureVisibility();

        if (track === 'video') {
          var idx = state.segments.findIndex(function (s) { return s.id === id; });
          if (idx >= 0) jumpToOutput(getSegmentOutputStart(idx));
        } else if (track === 'overlay') {
          var ov = state.overlayClips.find(function (c) { return c.id === id; });
          if (ov) jumpToOutput(ov.startOut);
        } else if (track === 'audio') {
          var aud = state.audioClips.find(function (c) { return c.id === id; });
          if (aud) jumpToOutput(aud.startOut);
        }
      });

      el.addEventListener('dragstart', function (e) {
        var track = el.getAttribute('data-strip-track') || '';
        if (track !== 'video') {
          e.preventDefault();
          return;
        }
        var idx = Number(el.getAttribute('data-strip-video-index'));
        if (!Number.isFinite(idx)) {
          e.preventDefault();
          return;
        }
        state.dragStripVideoIndex = idx;
        el.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', 'strip-video:' + String(idx));
        }
      });

      el.addEventListener('dragend', function () {
        state.dragStripVideoIndex = -1;
        host.querySelectorAll('.clip-strip-item').forEach(function (x) {
          x.classList.remove('is-dragging');
          x.classList.remove('is-drop-target');
        });
      });

      el.addEventListener('dragover', function (e) {
        if (state.dragStripVideoIndex < 0) return;
        var track = el.getAttribute('data-strip-track') || '';
        if (track !== 'video') return;
        e.preventDefault();
        el.classList.add('is-drop-target');
      });

      el.addEventListener('dragleave', function () {
        el.classList.remove('is-drop-target');
      });

      el.addEventListener('drop', function (e) {
        if (state.dragStripVideoIndex < 0) return;
        var track = el.getAttribute('data-strip-track') || '';
        if (track !== 'video') return;
        var toIdx = Number(el.getAttribute('data-strip-video-index'));
        el.classList.remove('is-drop-target');
        if (!Number.isFinite(toIdx)) return;
        e.preventDefault();
        var fromIdx = state.dragStripVideoIndex;
        if (!Number.isFinite(fromIdx) || fromIdx < 0 || fromIdx >= state.segments.length) return;
        if (toIdx < 0 || toIdx > state.segments.length) return;
        if (fromIdx === toIdx || fromIdx + 1 === toIdx) return;
        pushHistory();
        moveVideoSegment(fromIdx, toIdx);
        renderAll();
        setStatus('Da sap xep lai thu tu segment tu thanh ngang.', false);
      });
    });

    host.ondragover = function (e) {
      if (state.dragStripVideoIndex < 0) return;
      e.preventDefault();
    };
    host.ondrop = function (e) {
      if (state.dragStripVideoIndex < 0) return;
      if (e.target !== host) return;
      e.preventDefault();
      var toIdx = state.segments.length;
      var fromIdx = state.dragStripVideoIndex;
      if (!Number.isFinite(fromIdx) || fromIdx < 0 || fromIdx >= state.segments.length) return;
      if (fromIdx === toIdx || fromIdx + 1 === toIdx) return;
      pushHistory();
      moveVideoSegment(fromIdx, toIdx);
      renderAll();
      setStatus('Da dua segment xuong cuoi danh sach ngang.', false);
    };
  }

  function updateFeatureVisibility() {
    var hasVideo = state.segments.length > 0;
    var hasMusic = !!state.musicUrl && state.musicDuration > 0;
    var hasOverlay = state.overlayClips.length > 0;
    var hasSelectedOverlay = !!state.selectedOverlayId;
    var hasSelectedClip = !!state.selectedClip;

    setElementVisible(ui.btnSplitHere, hasVideo);
    setElementVisible(ui.btnResetSegments, hasVideo);
    setElementVisible(ui.btnMergeAdjacent, state.segments.length > 1);
    setElementVisible(ui.btnExport, hasVideo && isExportSupported());
    setElementVisible(ui.timelineZoomWrap, hasVideo);
    setElementVisible(ui.btnToggleSnap, hasVideo);
    setElementVisible(ui.btnAddAssetTrack, true);
    setElementVisible(ui.btnSplitSelected, hasSelectedClip);
    setElementVisible(ui.btnDuplicateSelected, hasSelectedClip);
    setElementVisible(ui.btnDeleteSelected, hasSelectedClip);
    setElementVisible(ui.btnRippleDeleteSelected, hasSelectedClip);

    setElementVisible(ui.btnAddAudioClip, hasMusic);
    setElementVisible(ui.timelineRowAudio, true);

    setElementVisible(ui.overlayClipSelectWrap, hasOverlay);
    setElementVisible(ui.btnSaveOverlayClip, hasSelectedOverlay);
    setElementVisible(ui.btnDeleteOverlayClip, hasSelectedOverlay);
    setElementVisible(ui.btnSnapOverlayNow, hasVideo);
    if (ui.btnUndo) ui.btnUndo.disabled = state.history.length === 0;
    if (ui.btnRedo) ui.btnRedo.disabled = state.future.length === 0;
  }

  function renderSelectedClipInfo() {
    if (!ui.selectedClipInfo) return;
    if (!state.selectedClip) {
      ui.selectedClipInfo.textContent = 'Chua chon clip';
      return;
    }

    var track = state.selectedClip.track;
    var id = state.selectedClip.id;

    if (track === 'video') {
      var idx = state.segments.findIndex(function (s) { return s.id === id; });
      if (idx >= 0) {
        var seg = state.segments[idx];
        ui.selectedClipInfo.textContent = 'Video SEG ' + (idx + 1) + ' | ' + seg.start.toFixed(2) + 's -> ' + seg.end.toFixed(2) + 's';
        return;
      }
    }

    if (track === 'overlay') {
      var ov = state.overlayClips.find(function (c) { return c.id === id; });
      if (ov) {
        ui.selectedClipInfo.textContent = 'Overlay | ' + ov.startOut.toFixed(2) + 's -> ' + ov.endOut.toFixed(2) + 's';
        return;
      }
    }

    if (track === 'audio') {
      var aud = state.audioClips.find(function (c) { return c.id === id; });
      if (aud) {
        ui.selectedClipInfo.textContent = 'Audio | ' + aud.startOut.toFixed(2) + 's -> ' + aud.endOut.toFixed(2) + 's';
        return;
      }
    }

    ui.selectedClipInfo.textContent = 'Chua chon clip';
  }

  async function exportVideo() {
    if (!state.videoDuration) {
      setStatus('Can nap video truoc khi export.', true);
      return;
    }
    if (!state.segments.length) {
      setStatus('Timeline khong co segment de export.', true);
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setStatus('Trinh duyet khong ho tro MediaRecorder.', true);
      return;
    }

    stopPlayback();

    var speed = getSpeed();
    var totalOut = getOutputDuration();
    if (totalOut <= 0) {
      setStatus('Tong do dai output khong hop le.', true);
      return;
    }

    setStatus('Dang export video NLE, vui long doi...', false);

    var canvasStream = ui.previewCanvas.captureStream(30);
    var ac = new (window.AudioContext || window.webkitAudioContext)();
    var dest = ac.createMediaStreamDestination();

    var videoGain = ac.createGain();
    videoGain.gain.value = getVideoVolume();

    var musicGain = ac.createGain();
    musicGain.gain.value = getMusicVolume();

    var videoStream;
    var videoSource;
    var musicStream;
    var musicSource;

    try {
      videoStream = previewVideo.captureStream();
      videoSource = ac.createMediaStreamSource(videoStream);
      videoSource.connect(videoGain).connect(dest);
    } catch (_) {}

    if (previewMusic.src) {
      try {
        musicStream = previewMusic.captureStream();
        musicSource = ac.createMediaStreamSource(musicStream);
        musicSource.connect(musicGain).connect(dest);
      } catch (_) {}
    }

    var outStream = new MediaStream();
    canvasStream.getVideoTracks().forEach(function (t) { outStream.addTrack(t); });
    dest.stream.getAudioTracks().forEach(function (t) { outStream.addTrack(t); });

    var mime = '';
    var cands = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (var i = 0; i < cands.length; i += 1) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(cands[i])) {
        mime = cands[i];
        break;
      }
    }

    var rec = mime ? new MediaRecorder(outStream, { mimeType: mime }) : new MediaRecorder(outStream);
    var chunks = [];

    rec.ondataavailable = function (e) {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    var recDone = new Promise(function (resolve) {
      rec.onstop = function () { resolve(); };
    });

    var running = true;
    var exportTick = function () {
      if (!running) return;
      state.playheadOutput = sourceToOutput(previewVideo.currentTime || 0);
      syncTimeUi();
      syncMusicAtOutput(false);
      drawFrame();
      state.exportRaf = requestAnimationFrame(exportTick);
    };

    rec.start(250);
    state.playheadOutput = 0;
    syncTimeUi();

    try {
      await seekSource(state.segments[0].start);
      previewVideo.playbackRate = speed;
      syncVolumes();
      await previewVideo.play();
      syncMusicAtOutput(true);

      exportTick();

      for (var s = 0; s < state.segments.length; s += 1) {
        var seg = state.segments[s];
        if (s > 0) {
          await seekSource(seg.start);
          previewVideo.playbackRate = speed;
          await previewVideo.play();
          state.playheadOutput = getSegmentOutputStart(s);
          syncMusicAtOutput(true);
        }

        await waitSegmentEnd(seg.end);
      }

      running = false;
      cancelAnimationFrame(state.exportRaf);
      state.exportRaf = 0;

      try { previewVideo.pause(); } catch (_) {}
      try { previewMusic.pause(); } catch (_) {}

      rec.stop();
      await recDone;

      var blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'media-studio-export.webm';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { revokeUrl(url); }, 1000);
      setStatus('Export thanh cong. Da tai media-studio-export.webm', false);

      await jumpToOutput(totalOut);
    } catch (err) {
      running = false;
      cancelAnimationFrame(state.exportRaf);
      state.exportRaf = 0;
      try { previewVideo.pause(); } catch (_) {}
      try { previewMusic.pause(); } catch (_) {}
      setStatus('Export that bai: ' + (err && err.message ? err.message : String(err)), true);
    } finally {
      try { ac.close(); } catch (_) {}
      canvasStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      dest.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
    }
  }

  function waitSegmentEnd(endSec) {
    return new Promise(function (resolve) {
      var check = function () {
        if (previewVideo.currentTime >= endSec - 0.01 || previewVideo.ended) {
          resolve();
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  }

  async function exportVideoMp4() {
    if (!state.videoDuration) {
      setStatus('Can nap video truoc khi export MP4.', true);
      return;
    }
    if (!state.segments.length) {
      setStatus('Timeline khong co segment de export MP4.', true);
      return;
    }

    var FFmpegLib = window.FFmpegWASM || (window['@ffmpeg/ffmpeg'] && window['@ffmpeg/ffmpeg'].FFmpeg);
    var fetchFileLib = window.FFmpegUtil && window.FFmpegUtil.fetchFile;
    if (!FFmpegLib) {
      setStatus('ffmpeg.wasm chua san sang — thu dung export WebM truoc.', true);
      return;
    }

    setStatus('Export MP4: buoc 1/3 — ghi WebM tam...', false);

    // Step 1: get WebM blob via existing recorder
    var webmBlob = await (async function collectWebm() {
      var speed = getSpeed();
      var totalOut = getOutputDuration();
      if (totalOut <= 0) return null;

      var canvasStream = ui.previewCanvas.captureStream(30);
      var ac = new (window.AudioContext || window.webkitAudioContext)();
      var dest = ac.createMediaStreamDestination();
      var videoGain = ac.createGain();
      videoGain.gain.value = getVideoVolume();
      var musicGain = ac.createGain();
      musicGain.gain.value = getMusicVolume();

      try {
        var vs = previewVideo.captureStream();
        ac.createMediaStreamSource(vs).connect(videoGain).connect(dest);
      } catch (_) {}
      if (previewMusic.src) {
        try {
          var ms = previewMusic.captureStream();
          ac.createMediaStreamSource(ms).connect(musicGain).connect(dest);
        } catch (_) {}
      }

      var outStream = new MediaStream();
      canvasStream.getVideoTracks().forEach(function (t) { outStream.addTrack(t); });
      dest.stream.getAudioTracks().forEach(function (t) { outStream.addTrack(t); });

      var mime = '';
      var cands = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      for (var i = 0; i < cands.length; i += 1) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(cands[i])) { mime = cands[i]; break; }
      }

      var rec = mime ? new MediaRecorder(outStream, { mimeType: mime }) : new MediaRecorder(outStream);
      var chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size > 0) chunks.push(e.data); };
      var recDone = new Promise(function (resolve) { rec.onstop = function () { resolve(); }; });

      var running = true;
      var exportTick = function () {
        if (!running) return;
        state.playheadOutput = sourceToOutput(previewVideo.currentTime || 0);
        syncTimeUi();
        syncMusicAtOutput(false);
        drawFrame();
        state.exportRaf = requestAnimationFrame(exportTick);
      };

      rec.start(250);
      state.playheadOutput = 0;
      syncTimeUi();

      try {
        await seekSource(state.segments[0].start);
        previewVideo.playbackRate = speed;
        syncVolumes();
        await previewVideo.play();
        syncMusicAtOutput(true);
        exportTick();

        for (var s = 0; s < state.segments.length; s += 1) {
          var seg = state.segments[s];
          if (s > 0) {
            await seekSource(seg.start);
            previewVideo.playbackRate = speed;
            await previewVideo.play();
            state.playheadOutput = getSegmentOutputStart(s);
            syncMusicAtOutput(true);
          }
          await waitSegmentEnd(seg.end);
        }
      } catch (_) {}

      running = false;
      cancelAnimationFrame(state.exportRaf);
      state.exportRaf = 0;
      try { previewVideo.pause(); } catch (_) {}
      try { previewMusic.pause(); } catch (_) {}
      rec.stop();
      await recDone;
      try { ac.close(); } catch (_) {}
      canvasStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      dest.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });

      return new Blob(chunks, { type: rec.mimeType || 'video/webm' });
    })();

    if (!webmBlob) {
      setStatus('Export MP4: khong tao duoc WebM trung gian.', true);
      return;
    }

    setStatus('Export MP4: buoc 2/3 — khoi dong ffmpeg.wasm...', false);

    try {
      var ffmpeg = new FFmpegLib();
      await ffmpeg.load({
        coreURL: '/node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.js'
      });

      setStatus('Export MP4: buoc 3/3 — chuyen doi sang MP4...', false);

      var webmArr = new Uint8Array(await webmBlob.arrayBuffer());
      await ffmpeg.writeFile('input.webm', webmArr);
      await ffmpeg.exec(['-i', 'input.webm', '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-c:a', 'aac', '-movflags', '+faststart', 'output.mp4']);

      var mp4Data = await ffmpeg.readFile('output.mp4');
      var mp4Blob = new Blob([mp4Data], { type: 'video/mp4' });
      var url = URL.createObjectURL(mp4Blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'media-studio-export.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { revokeUrl(url); }, 1000);
      setStatus('Export MP4 thanh cong! Da tai media-studio-export.mp4', false);
    } catch (err) {
      setStatus('Export MP4 that bai: ' + (err && err.message ? err.message : String(err)), true);
    }
  }

  function releaseCurrentVideoUrl() {
    if (state.videoUrl && !state.videoIsAsset) revokeUrl(state.videoUrl);
  }

  function releaseCurrentMusicUrl() {
    if (state.musicUrl && !state.musicIsAsset) revokeUrl(state.musicUrl);
  }

  async function loadVideoSource(url, label, isAsset) {
    stopPlayback();
    state.videoUrl = url || '';
    state.videoIsAsset = !!isAsset;
    state.videoDuration = 0;
    state.segments = [];
    state.overlayClips = [];
    state.audioClips = [];
    clearSelectedClip();
    state.history = [];
    state.future = [];

    if (!url) {
      previewVideo.removeAttribute('src');
      drawFrame();
      ui.videoMeta.textContent = 'Chua co video.';
      renderAll();
      setStatus('Chua chon file video.', true);
      return;
    }

    previewVideo.src = url;
    await new Promise(function (resolve) {
      var done = function () {
        previewVideo.removeEventListener('loadedmetadata', done);
        resolve();
      };
      previewVideo.addEventListener('loadedmetadata', done);
    });

    state.videoDuration = Number(previewVideo.duration) || 0;
    ui.trimIn.value = '0';
    ui.trimOut.value = state.videoDuration.toFixed(2);
    ui.overlayEnd.value = (state.videoDuration / getSpeed()).toFixed(2);
    ui.videoMeta.textContent = label + ' | ' + state.videoDuration.toFixed(2) + 's | ' + (previewVideo.videoWidth || 0) + 'x' + (previewVideo.videoHeight || 0);
    ensureDefaultSegments();
    normalizeTrackClips();
    await jumpToOutput(0);
    renderAll();
    setStatus('Da nap video: ' + label, false);
  }

  async function loadMusicSource(url, label, isAsset) {
    state.musicUrl = url || '';
    state.musicIsAsset = !!isAsset;
    state.musicDuration = 0;
    state.audioClips = [];
    if (state.selectedClip && state.selectedClip.track === 'audio') clearSelectedClip();

    if (!url) {
      previewMusic.removeAttribute('src');
      ui.musicMeta.textContent = 'Chua co nhac nen.';
      renderMusicWaveform('');
      stopAudioMeters(true);
      renderAll();
      setStatus('Da go nhac nen.', false);
      return;
    }

    previewMusic.src = url;
    await new Promise(function (resolve) {
      var done = function () {
        previewMusic.removeEventListener('loadedmetadata', done);
        resolve();
      };
      previewMusic.addEventListener('loadedmetadata', done);
    });

    state.musicDuration = Number(previewMusic.duration) || 0;
    ui.musicMeta.textContent = label + ' | ' + state.musicDuration.toFixed(2) + 's';
    renderMusicWaveform(url);
    ensureAudioClipForMusic();
    renderAudioMetersFrame();
    renderAll();
    setStatus('Da nap nhac nen: ' + label, false);
  }

  async function useAssetAsVideoSource(assetId) {
    var a = findAssetById(assetId);
    if (!a || a.type !== 'video') {
      setStatus('Asset khong phai video.', true);
      return;
    }
    releaseCurrentVideoUrl();
    assignAssetToSlot(assetId, null);
    renderAssetTracks();
    renderAssetTable();
    await loadVideoSource(a.url, a.name, true);
  }

  async function useAssetAsAudioSource(assetId) {
    var a = findAssetById(assetId);
    if (!a || a.type !== 'audio') {
      setStatus('Asset khong phai audio.', true);
      return;
    }
    releaseCurrentMusicUrl();
    assignAssetToSlot(assetId, null);
    renderAssetTracks();
    renderAssetTable();
    await loadMusicSource(a.url, a.name, true);
  }

  async function importAssetFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;

    var added = 0;
    var firstVideoId = '';
    var firstAudioId = '';
    for (var i = 0; i < files.length; i += 1) {
      var file = files[i];
      var type = getMediaType(file);
      if (!type) continue;

      var url = URL.createObjectURL(file);
      var meta = await probeAssetMetadata(url, type);
      var asset = {
        id: createId('m'),
        name: file.name,
        relPath: String(file.webkitRelativePath || file.name || '').replace(/\\/g, '/'),
        type: type,
        duration: type === 'image' ? 3 : meta.duration,
        width: meta.width,
        height: meta.height,
        url: url
      };
      state.mediaAssets.push(asset);
      if (type === 'video' && !firstVideoId) firstVideoId = asset.id;
      if (type === 'audio' && !firstAudioId) firstAudioId = asset.id;
      added += 1;
    }

    renderAssetTracks();
    renderAssetTable();
    if (added > 0) {
      var hadVideo = !!state.videoUrl;
      var hadAudio = !!state.musicUrl;
      if (!hadVideo && firstVideoId) {
        await useAssetAsVideoSource(firstVideoId);
      }
      if (!hadAudio && firstAudioId) {
        await useAssetAsAudioSource(firstAudioId);
      }
      setStatus('Da them ' + added + ' media vao thu vien.', false);
    } else {
      setStatus('Khong co file media hop le (video/audio/image).', true);
    }
  }

  function addAssetTrackSlot() {
    state.assetTrackSlots.push(createEmptyAssetTrackSlot());
    renderAssetTracks();
    renderAssetTable();
  }

  function renderPreviewModeButton() {
    if (!ui.btnTogglePreviewSize) return;
    ui.btnTogglePreviewSize.textContent = state.previewCompact ? '⤢' : '⤡';
    ui.btnTogglePreviewSize.title = state.previewCompact ? 'Phong to preview' : 'Thu nho preview';
  }

  function togglePreviewCompact() {
    state.previewCompact = !state.previewCompact;
    if (ui.previewPanel) ui.previewPanel.classList.toggle('is-compact', state.previewCompact);
    document.body.classList.toggle('is-preview-wide', !state.previewCompact);
    syncPreviewTransportWidth();
    renderPreviewModeButton();
  }

  function syncPreviewTransportWidth() {
    var bar = ui.previewTransportBar || null;
    var wrap = null;
    if (ui.previewPanel) wrap = ui.previewPanel.querySelector('.canvas-wrap');
    if (!bar || !wrap) return;
    var w = Math.max(220, Math.floor(wrap.getBoundingClientRect().width || 0));
    bar.style.width = w + 'px';
  }

  function bindInputs() {
    if (ui.btnImportMediaEmpty) {
      ui.btnImportMediaEmpty.addEventListener('click', function () {
        if (ui.assetFiles) ui.assetFiles.click();
      });
    }

    ui.btnAddFiles.addEventListener('click', function () {
      if (ui.assetFiles) ui.assetFiles.click();
    });

    ui.btnAddFolders.addEventListener('click', function () {
      if (ui.assetFolderFiles) ui.assetFolderFiles.click();
    });

    ui.videoFile.addEventListener('change', async function () {
      var file = ui.videoFile.files && ui.videoFile.files[0];
      releaseCurrentVideoUrl();
      if (!file) {
        await loadVideoSource('', '', false);
        return;
      }
      var url = URL.createObjectURL(file);
      await loadVideoSource(url, file.name, false);
    });

    ui.musicFile.addEventListener('change', async function () {
      var file = ui.musicFile.files && ui.musicFile.files[0];
      releaseCurrentMusicUrl();
      if (!file) {
        await loadMusicSource('', '', false);
        return;
      }
      var url = URL.createObjectURL(file);
      await loadMusicSource(url, file.name, false);
    });

    ui.assetFiles.addEventListener('change', async function () {
      await importAssetFiles(ui.assetFiles.files || []);
      ui.assetFiles.value = '';
    });

    ui.assetFolderFiles.addEventListener('change', async function () {
      await importAssetFiles(ui.assetFolderFiles.files || []);
      ui.assetFolderFiles.value = '';
    });

    ui.videoSpeed.addEventListener('input', function () {
      previewVideo.playbackRate = getSpeed();
      normalizeTrackClips();
      renderAll();
    });

    ui.videoVolume.addEventListener('input', syncVolumes);
    ui.musicVolume.addEventListener('input', function () {
      syncMusicAtOutput(false);
    });

    ui.trimIn.addEventListener('change', function () {
      if (!state.segments.length) ensureDefaultSegments();
      renderAll();
    });

    ui.trimOut.addEventListener('change', function () {
      if (!state.segments.length) ensureDefaultSegments();
      renderAll();
    });

    ['overlayText', 'overlayStart', 'overlayEnd', 'overlayX', 'overlayY', 'overlaySize', 'overlayColor'].forEach(function (id) {
      ui[id].addEventListener('input', drawFrame);
    });

    ui.timelineSeek.addEventListener('input', async function () {
      stopPlayback();
      await jumpToOutput(Number(ui.timelineSeek.value) || 0);
      drawFrame();
    });

    if (ui.audioWaveform) {
      ui.audioWaveform.addEventListener('click', async function (e) {
        var total = getOutputDuration();
        if (total <= 0) return;
        var rect = ui.audioWaveform.getBoundingClientRect();
        if (!rect.width) return;
        var ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        stopPlayback();
        await jumpToOutput(total * ratio);
      });
    }

    ui.overlayClipSelect.addEventListener('change', function () {      var id = String(ui.overlayClipSelect.value || '');
      state.selectedOverlayId = id;
      var clip = findOverlayById(id);
      if (clip) {
        setOverlayForm(clip);
        setSelectedClip('overlay', clip.id);
      } else {
        if (state.selectedClip && state.selectedClip.track === 'overlay') clearSelectedClip();
      }
      renderSelectedClipInfo();
      updateFeatureVisibility();
      drawFrame();
    });
  }

  function outputFromTimelineClientX(clientX) {
    if (!ui.timelineLane || !ui.timelineGrid) return 0;
    var total = Math.max(0, getOutputDuration());
    if (total <= 0) return 0;
    var rect = ui.timelineLane.getBoundingClientRect();
    if (!rect.width) return 0;
    var localX = clamp(clientX - rect.left, 0, rect.width);
    var gridX = ui.timelineLane.scrollLeft + localX;
    var ratio = clamp(gridX / Math.max(1, ui.timelineGrid.clientWidth), 0, 1);
    return total * ratio;
  }

  function bindTimelineInteractions() {
    if (!ui.timelineLane || !ui.timelineRuler || !ui.timelinePlayhead) return;

    var isScrubbing = false;
    var scrubBusy = false;
    var pendingSec = null;

    async function flushScrub() {
      if (scrubBusy || pendingSec == null) return;
      scrubBusy = true;
      var sec = pendingSec;
      pendingSec = null;
      await jumpToOutput(sec);
      scrubBusy = false;
      if (pendingSec != null) flushScrub();
    }

    function queueScrubByClientX(clientX) {
      pendingSec = outputFromTimelineClientX(clientX);
      flushScrub();
    }

    function shouldIgnoreTimelineSeekTarget(target) {
      if (!target || !target.closest) return false;
      return !!target.closest('.asset-slot, .trim-handle, .tl-vid-block, .tl-aud-block, .tl-ovl-block, button, input, select, textarea, a');
    }

    function stopScrub() {
      if (!isScrubbing) return;
      isScrubbing = false;
      document.body.classList.remove('is-timeline-scrubbing');
      window.removeEventListener('mousemove', onScrubMove);
      window.removeEventListener('mouseup', stopScrub);
    }

    function onScrubMove(e) {
      if (!isScrubbing) return;
      queueScrubByClientX(e.clientX);
    }

    function startScrub(e, force) {
      if (e.button !== 0) return;
      if (!force && shouldIgnoreTimelineSeekTarget(e.target)) return;
      e.preventDefault();
      stopPlayback();
      isScrubbing = true;
      document.body.classList.add('is-timeline-scrubbing');
      queueScrubByClientX(e.clientX);
      window.addEventListener('mousemove', onScrubMove);
      window.addEventListener('mouseup', stopScrub);
    }

    ui.timelineRuler.addEventListener('mousedown', function (e) { startScrub(e, true); });
    ui.timelineLane.addEventListener('mousedown', function (e) { startScrub(e, false); });
    ui.timelinePlayhead.addEventListener('mousedown', function (e) { startScrub(e, true); });

    ui.timelineLane.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      var delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom(getZoom() + delta);
    }, { passive: false });
  }

  function bindButtons() {
    function onClick(el, handler) {
      if (el) el.addEventListener('click', handler);
    }

    onClick(ui.btnPlay, startPlayback);

    onClick(ui.btnPause, function () {
      stopPlayback();
      setStatus('Da tam dung.', false);
    });

    onClick(ui.btnStop, async function () {
      stopPlayback();
      await jumpToOutput(0);
      setStatus('Da dung preview.', false);
    });

    onClick(ui.btnTogglePreviewSize, togglePreviewCompact);

    onClick(ui.btnSetIn, function () {
      ui.trimIn.value = (outputToSource(state.playheadOutput).sourceTime || 0).toFixed(2);
    });

    onClick(ui.btnSetOut, function () {
      ui.trimOut.value = (outputToSource(state.playheadOutput).sourceTime || 0).toFixed(2);
    });

    onClick(ui.btnAddSegment, function () {
      var r = getTrimRange();
      if (!pushSegment(r.start, r.end)) {
        setStatus('Segment khong hop le.', true);
        return;
      }
      setStatus('Da them segment ' + r.start.toFixed(2) + 's -> ' + r.end.toFixed(2) + 's', false);
    });

    onClick(ui.btnAddAudioClip, addAudioClip);
    onClick(ui.btnSplitHere, splitAtCurrent);
    onClick(ui.btnMergeAdjacent, mergeAdjacentSegments);

    onClick(ui.btnResetSegments, function () {
      var r = getTrimRange();
      pushHistory();
      state.segments = [];
      if (r.end > r.start) state.segments.push({ id: createId('v'), start: r.start, end: r.end });
      normalizeTrackClips();
      renderAll();
      setStatus('Da reset segment theo Trim In/Out.', false);
    });

    onClick(ui.btnExport, exportVideo);

    onClick(ui.btnUndo, undoHistory);
    onClick(ui.btnRedo, redoHistory);
    onClick(ui.btnSplitSelected, splitSelectedClip);
    onClick(ui.btnDuplicateSelected, duplicateSelectedClip);
    onClick(ui.btnDeleteSelected, function () { deleteSelectedClip({ ripple: false }); });
    onClick(ui.btnRippleDeleteSelected, function () { deleteSelectedClip({ ripple: true }); });

    onClick(ui.btnZoomIn, function () {
      setZoom(getZoom() + 0.25);
    });

    onClick(ui.btnZoomOut, function () {
      setZoom(getZoom() - 0.25);
    });

    onClick(ui.btnZoomReset, function () {
      setZoom(1);
    });

    onClick(ui.btnToggleTrackCompact, function () {
      toggleTrackHeightCompact();
    });

    if (ui.trackHeightRange) {
      ui.trackHeightRange.addEventListener('input', function () {
        var v = clamp((Number(ui.trackHeightRange.value) || 20) / 100, 0.2, 1.2);
        setTrackHeightScale(v);
      });
    }

    if (ui.timelineZoomRange) {
      ui.timelineZoomRange.addEventListener('input', function () {
        var v = clamp((Number(ui.timelineZoomRange.value) || 100) / 100, 0.5, 4);
        setZoom(v);
      });
    }

    onClick(ui.btnToggleSnap, toggleSnapEnabled);
    onClick(ui.btnAddAssetTrack, addAssetTrackSlot);

    onClick(ui.btnAddOverlayClip, addOverlayClipFromForm);
    onClick(ui.btnSaveOverlayClip, saveSelectedOverlayClip);
    onClick(ui.btnDeleteOverlayClip, deleteSelectedOverlayClip);
    onClick(ui.btnSnapOverlayNow, snapOverlayByPlayhead);
  }

  function bindShortcuts() {
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      var tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;

      var key = String(e.key || '').toLowerCase();
      var ctrlOrMeta = !!(e.ctrlKey || e.metaKey);

      if (ctrlOrMeta && !e.shiftKey && key === 'z') {
        e.preventDefault();
        undoHistory();
        return;
      }

      if ((ctrlOrMeta && key === 'y') || (ctrlOrMeta && e.shiftKey && key === 'z')) {
        e.preventDefault();
        redoHistory();
        return;
      }

      if (key === 'delete') {
        e.preventDefault();
        deleteSelectedClip({ ripple: !!e.shiftKey });
        return;
      }

      if (!ctrlOrMeta && key === 'm') {
        e.preventDefault();
        toggleSnapEnabled();
        return;
      }

      if (!ctrlOrMeta && key === 's') {
        e.preventDefault();
        splitSelectedClip();
        return;
      }

      if (!ctrlOrMeta && key === ' ') {
        e.preventDefault();
        if (state.playing) {
          stopPlayback();
        } else {
          startPlayback();
        }
        return;
      }

      if (!ctrlOrMeta && (key === 'arrowleft' || key === 'arrowright')) {
        e.preventDefault();
        stopPlayback();
        var step = e.shiftKey ? 1 : (1 / 30);
        var dir = key === 'arrowleft' ? -1 : 1;
        jumpToOutput((Number(state.playheadOutput) || 0) + dir * step);
      }
    });
  }

  function bindAssetTrackDropHint() {
    if (!ui.assetTrackDropHint) return;
    ui.assetTrackDropHint.addEventListener('dragover', function (e) {
      var aid = readAssetDragId(e);
      if (!aid) return;
      e.preventDefault();
      ui.assetTrackDropHint.classList.add('is-drop-target');
    });
    ui.assetTrackDropHint.addEventListener('dragleave', function () {
      ui.assetTrackDropHint.classList.remove('is-drop-target');
    });
    ui.assetTrackDropHint.addEventListener('drop', function (e) {
      var aid = readAssetDragId(e);
      ui.assetTrackDropHint.classList.remove('is-drop-target');
      if (!aid) return;
      e.preventDefault();
      if (assignAssetToSlot(aid, '')) {
        renderAssetTracks();
        renderAssetTable();
        setStatus('Da tu sinh track cho media vua drop.', false);
      }
    });
  }

  function mapUi() {
    [
      'videoFile', 'musicFile', 'assetFiles', 'videoMeta', 'musicMeta', 'assetTableBody',
      'mediaBinEmpty', 'mediaBinList', 'btnImportMediaEmpty',
      'btnAddFiles', 'btnAddFolders', 'assetFolderFiles',
      'trimIn', 'trimOut', 'videoSpeed', 'videoVolume', 'musicVolume',
      'btnSetIn', 'btnSetOut', 'statusBox', 'previewCanvas',
      'btnPlay', 'btnPause', 'btnStop', 'btnTogglePreviewSize', 'timelineSeek', 'timeInfo',
      'btnToggleSnap', 'btnAddAssetTrack',
      'btnUndo', 'btnRedo', 'btnSplitSelected', 'btnDuplicateSelected', 'btnDeleteSelected', 'btnRippleDeleteSelected', 'selectedClipInfo',
      'btnZoomIn', 'btnZoomOut', 'timelineZoomWrap', 'timelineZoomRange',
      'segmentBody', 'segmentSummary', 'clipStripWrap', 'timelineClipStrip',
      'timelineTrackVideo', 'timelineTrackOverlay', 'timelineTrackAudio', 'timelinePlayhead', 'timelineSnapGuide', 'timelineRowAudio', 'timelineLane', 'timelineGrid', 'timelineRuler', 'assetTracksHost', 'assetTrackDropHint',
      'overlayText', 'overlayClipSelect', 'overlayStart', 'overlayEnd', 'overlayX', 'overlayY', 'overlaySize', 'overlayColor',
      'btnAddOverlayClip', 'btnSaveOverlayClip', 'btnDeleteOverlayClip', 'btnSnapOverlayNow',
      'overlayClipSelectWrap', 'previewTransportBar',
      'audioWaveform', 'audioWaveEmpty', 'audioWaveCursor',
      'audioBandLow', 'audioBandMid', 'audioBandHigh',
      'audioBandLowValue', 'audioBandMidValue', 'audioBandHighValue', 'audioFreqHint',

    ].forEach(function (id) { ui[id] = $(id); });

    ui.previewPanel = document.querySelector('.preview-panel');
  }

  function cleanupBeforeUnload() {
    stopPlayback();
    cleanupAudioViz();
    revokeUrl(state.videoUrl);
    revokeUrl(state.musicUrl);
    state.mediaAssets.forEach(function (a) { revokeUrl(a.url); });
  }

  function init() {
    mapUi();
    bindInputs();
    bindTimelineInteractions();
    bindButtons();
    bindShortcuts();
    bindAssetTrackDropHint();
    if (ui.previewPanel) ui.previewPanel.classList.toggle('is-compact', state.previewCompact);
    document.body.classList.toggle('is-preview-wide', !state.previewCompact);
    syncPreviewTransportWidth();
    renderPreviewModeButton();
    renderSnapButton();
    setAudioWaveEmpty('Nap nhac de hien thi waveform');
    resetAudioBandUi();
    setTrackHeightScale(state.trackHeightScale);
    syncVolumes();
    renderAll();
    window.addEventListener('resize', syncPreviewTransportWidth);
    window.addEventListener('beforeunload', cleanupBeforeUnload);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
