export function bindAddMenuTool(store, ctx) {
  const btnAdd = ctx.btnAdd;
  const btnAddFolder = ctx.btnAddFolder;
  let autoFolderSeq = 1;
  let metadataParserPromise = null;
  let importSeq = 0;

  function emitBatchStart(meta) {
    if (typeof ctx.onImportBatchStart === "function") {
      ctx.onImportBatchStart(meta || {});
    }
  }

  function emitBatchEnd(meta) {
    if (typeof ctx.onImportBatchEnd === "function") {
      ctx.onImportBatchEnd(meta || {});
    }
  }

  function emitProgress(payload) {
    if (typeof ctx.onImportProgress === "function") {
      ctx.onImportProgress(payload || {});
    }
  }

  function rememberSessionMediaSource(fileName, sourceUrl, durationSec) {
    if (!sourceUrl) return;
    const key = String(fileName || "").trim().toLowerCase();
    if (!key) return;
    const root = window;
    if (!root.__explorerMediaSourceByName || typeof root.__explorerMediaSourceByName !== "object") {
      root.__explorerMediaSourceByName = {};
    }
    root.__explorerMediaSourceByName[key] = {
      url: String(sourceUrl),
      durationSec: Number.isFinite(Number(durationSec)) && Number(durationSec) > 0
        ? Math.max(1, Math.round(Number(durationSec)))
        : null,
      updatedAt: Date.now(),
    };
  }

  function nextImportId(fileName) {
    importSeq += 1;
    return `import-${Date.now()}-${importSeq}-${String(fileName || "file")}`;
  }

  function queueImportItem(file, fileNameOverride) {
    const importId = nextImportId(fileNameOverride || file.name);
    emitProgress({
      id: importId,
      name: fileNameOverride || file.name,
      size: Number(file && file.size) || 0,
      status: "queued",
      progress: 2,
      speedText: "",
      durationSec: null,
    });
    return importId;
  }

  function formatRate(bytesPerSec) {
    const n = Number(bytesPerSec) || 0;
    if (n <= 0) return "";
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB/s`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB/s`;
  }

  function isMediaFile(file, fileNameOverride) {
    if (!file && !fileNameOverride) return false;
    const type = String(file && file.type || "").toLowerCase();
    if (type.startsWith("audio/") || type.startsWith("video/")) return true;
    const name = String(fileNameOverride || (file && file.name) || "");
    return /\.(mp3|wav|m4a|ogg|aac|flac|wma|opus|webm|mp4|mov|mkv|avi|wmv|m4v)$/i.test(name);
  }

  function getExt(name) {
    const text = String(name || "").toLowerCase();
    const idx = text.lastIndexOf(".");
    return idx >= 0 ? text.slice(idx + 1) : "";
  }

  function estimateAudioDurationSec(file) {
    const ext = getExt(file && file.name);
    const kbpsByExt = {
      mp3: 192,
      m4a: 160,
      aac: 192,
      ogg: 160,
      opus: 128,
      wma: 160,
      flac: 900,
      wav: 1411,
      webm: 160,
    };
    const kbps = kbpsByExt[ext] || 192;
    const bytes = Math.max(1, Number(file && file.size) || 0);
    return Math.max(1, Math.round((bytes * 8) / (kbps * 1000)));
  }

  function estimateVideoDurationSec(file) {
    const ext = getExt(file && file.name);
    const kbpsByExt = {
      mp4: 3500,
      mov: 4500,
      mkv: 3500,
      avi: 3000,
      wmv: 2500,
      webm: 2200,
      m4v: 3500,
    };
    const kbps = kbpsByExt[ext] || 3200;
    const bytes = Math.max(1, Number(file && file.size) || 0);
    return Math.max(1, Math.round((bytes * 8) / (kbps * 1000)));
  }

  function inferMediaKind(file, fileNameOverride) {
    const typeText = String(file && file.type || "").toLowerCase();
    if (typeText.startsWith("video/")) return "video";
    if (typeText.startsWith("audio/")) return "audio";

    const ext = getExt(fileNameOverride || (file && file.name));
    if (/^(mp4|mov|mkv|avi|wmv|m4v)$/.test(ext)) return "video";
    if (/^(mp3|wav|m4a|ogg|aac|flac|wma|opus|webm)$/.test(ext)) return "audio";
    return "unknown";
  }

  function estimateMediaDurationSec(file, fileNameOverride) {
    const kind = inferMediaKind(file, fileNameOverride);
    if (kind === "audio") return estimateAudioDurationSec(file);
    if (kind === "video") return estimateVideoDurationSec(file);
    return null;
  }

  async function getMetadataParser() {
    if (!metadataParserPromise) {
      metadataParserPromise = import("https://cdn.jsdelivr.net/npm/music-metadata-browser@2.5.11/+esm")
        .catch(() => null);
    }
    return metadataParserPromise;
  }

  async function readDurationByMetadataLib(file) {
    const mod = await getMetadataParser();
    if (!mod || typeof mod.parseBlob !== "function") return null;
    try {
      const parsed = await mod.parseBlob(file, { duration: true, skipCovers: true });
      const seconds = Number(parsed && parsed.format && parsed.format.duration);
      if (!Number.isFinite(seconds) || seconds <= 0) return null;
      return Math.max(1, Math.round(seconds));
    } catch (_) {
      return null;
    }
  }

  function readMediaDurationSec(file, fileNameOverride) {
    if (!isMediaFile(file, fileNameOverride)) return Promise.resolve(null);

    const kind = inferMediaKind(file, fileNameOverride);
    const isVideo = kind === "video";
    const isAudio = kind === "audio";

    function readByMediaElement() {
      return new Promise((resolve) => {
        const media = document.createElement(isVideo ? "video" : "audio");
        let done = false;
        const url = URL.createObjectURL(file);
        media.style.position = "fixed";
        media.style.left = "-99999px";
        media.style.width = "1px";
        media.style.height = "1px";
        media.muted = true;
        media.playsInline = true;
        document.body.appendChild(media);

        function finish(value) {
          if (done) return;
          done = true;
          try {
            media.removeAttribute("src");
            media.load();
          } catch (_) {
            // Best effort cleanup.
          }
          if (media.parentNode) {
            media.parentNode.removeChild(media);
          }
          URL.revokeObjectURL(url);
          resolve(value);
        }

        const timeoutId = window.setTimeout(() => finish(null), 7000);

        function finalizeFromMediaDuration() {
          const duration = Number(media.duration);
          if (!Number.isFinite(duration) || duration <= 0) {
            return false;
          }
          finish(Math.max(1, Math.round(duration)));
          return true;
        }

        media.preload = "metadata";
        media.onloadedmetadata = () => {
          if (finalizeFromMediaDuration()) {
            window.clearTimeout(timeoutId);
            return;
          }

          try {
            media.currentTime = 1e7;
          } catch (_) {
            window.clearTimeout(timeoutId);
            finish(null);
          }
        };

        media.onseeked = () => {
          if (!done && finalizeFromMediaDuration()) {
            window.clearTimeout(timeoutId);
          }
        };

        media.onerror = () => {
          window.clearTimeout(timeoutId);
          finish(null);
        };
        media.src = url;
      });
    }

    return readDurationByMetadataLib(file).then((seconds) => {
      if (Number.isFinite(seconds) && seconds > 0) return seconds;
      return readByMediaElement().then((seconds2) => {
        if (Number.isFinite(seconds2) && seconds2 > 0) return seconds2;
        const estimated = estimateMediaDurationSec(file, fileNameOverride);
        if (Number.isFinite(estimated) && estimated > 0) return estimated;
        return null;
      });
    });
  }

  async function makeFileNode(file, fileNameOverride, importIdFromQueue) {
    const importId = importIdFromQueue || nextImportId(fileNameOverride || file.name);
    const startedAt = Date.now();
    const fileSize = Number(file && file.size) || 0;
    const estimatedDurationSec = estimateMediaDurationSec(file, fileNameOverride);

    let pulseTimer = 0;
    pulseTimer = window.setInterval(() => {
      const elapsedSec = Math.max(0.05, (Date.now() - startedAt) / 1000);
      const speedText = formatRate(fileSize / elapsedSec);
      emitProgress({
        id: importId,
        name: fileNameOverride || file.name,
        size: fileSize,
        status: "reading",
        progress: 45,
        speedText,
        durationSec: null,
      });
    }, 160);

    const durationSec = await readMediaDurationSec(file, fileNameOverride);

    window.clearInterval(pulseTimer);
    const finalDurationSec = Number.isFinite(Number(durationSec)) && Number(durationSec) > 0
      ? Math.max(1, Math.round(Number(durationSec)))
      : (Number.isFinite(Number(estimatedDurationSec)) && Number(estimatedDurationSec) > 0
        ? Math.max(1, Math.round(Number(estimatedDurationSec)))
        : null);
    const sourceUrl = isMediaFile(file, fileNameOverride) ? URL.createObjectURL(file) : "";
    const extra = {
      ...(finalDurationSec ? { durationSec: finalDurationSec } : {}),
      ...(sourceUrl ? { sourceUrl } : {}),
    };
    rememberSessionMediaSource(fileNameOverride || file.name, sourceUrl, finalDurationSec);
    const elapsedSec = Math.max(0.05, (Date.now() - startedAt) / 1000);
    const speedText = formatRate(fileSize / elapsedSec);
    emitProgress({
      id: importId,
      name: fileNameOverride || file.name,
      size: fileSize,
      status: "done",
      progress: 100,
      speedText,
      durationSec: finalDurationSec || null,
    });

    return store.makeFile(fileNameOverride || file.name, store.fileSizeText(file.size), extra);
  }

  async function addFilesToFolder(base, files, pathPrefixParts) {
    const safePrefix = Array.isArray(pathPrefixParts) ? pathPrefixParts.filter(Boolean) : [];
    const target = safePrefix.length ? store.ensurePathFolder(base, safePrefix) : base;
    const list = Array.from(files || []);
    const queued = list.map((file) => ({
      file,
      fileNameOverride: file && file.name,
      importId: queueImportItem(file, file && file.name),
    }));
    const nodes = await Promise.all(queued.map((item) => makeFileNode(item.file, item.fileNameOverride, item.importId)));
    nodes.forEach((fileNode) => {
      store.addChild(target, fileNode);
    });
    return list.length > 0;
  }

  async function addDirectoryHandle(base, dirHandle, prefixParts) {
    let changed = false;
    const prefix = Array.isArray(prefixParts) ? prefixParts : [];
    for await (const entry of dirHandle.values()) {
      if (entry.kind === "file") {
        const file = await entry.getFile();
        await addFilesToFolder(base, [file], prefix);
        changed = true;
        continue;
      }
      if (entry.kind === "directory") {
        const subChanged = await addDirectoryHandle(base, entry, prefix.concat(entry.name));
        changed = changed || subChanged;
      }
    }
    return changed;
  }

  async function openFilePickerOnce() {
    const base = store.ensureFolderSelection();
    let shouldFallbackToInput = true;

    if (typeof window.showOpenFilePicker === "function") {
      let changed = false;

      try {
        const fileHandles = await window.showOpenFilePicker({ multiple: true });
        shouldFallbackToInput = false;
        const files = [];
        for (const handle of fileHandles) {
          files.push(await handle.getFile());
        }
        if (files.length > 0) {
          emitBatchStart({ total: files.length, source: "file-picker" });
          try {
            await addFilesToFolder(base, files);
            changed = true;
          } finally {
            emitBatchEnd({ source: "file-picker" });
          }
        }
      } catch (err) {
        // User cancel should not trigger fallback; blocked picker should fallback.
        const name = String(err && err.name || "");
        shouldFallbackToInput = !(name === "AbortError");
      }

      if (changed) {
        ctx.render();
        return;
      }
      if (!shouldFallbackToInput) {
        return;
      }
    }

    ctx.fileInput.value = "";
    ctx.fileInput.click();
  }

  async function openDirectoryPickerOnce() {
    const base = store.ensureFolderSelection();
    let shouldFallbackToInput = true;

    if (typeof window.showDirectoryPicker === "function") {
      let changed = false;

      try {
        const dirHandle = await window.showDirectoryPicker();
        shouldFallbackToInput = false;
        emitBatchStart({ total: null, source: "directory-picker", name: dirHandle.name });
        try {
          const dirChanged = await addDirectoryHandle(base, dirHandle, [dirHandle.name]);
          changed = changed || dirChanged;
        } finally {
          emitBatchEnd({ source: "directory-picker", name: dirHandle.name });
        }
      } catch (err) {
        // User cancel should not trigger fallback; blocked picker should fallback.
        const name = String(err && err.name || "");
        shouldFallbackToInput = !(name === "AbortError");
      }

      if (changed) {
        ctx.render();
        return;
      }
      if (!shouldFallbackToInput) {
        return;
      }
    }

    ctx.dirInput.value = "";
    ctx.dirInput.click();
  }

  function addAutoFolder() {
    const base = store.ensureFolderSelection();
    let candidate = `New Folder ${autoFolderSeq}`;
    const existing = new Set((base.children || []).map((child) => String(child.name || "").toLowerCase()));
    while (existing.has(candidate.toLowerCase())) {
      autoFolderSeq += 1;
      candidate = `New Folder ${autoFolderSeq}`;
    }
    autoFolderSeq += 1;

    const folder = store.makeFolder(candidate);
    store.addChild(base, folder);
    ctx.setSelected(folder.id);
  }

  btnAdd.addEventListener("click", (e) => {
    // One action per click: file OR folder OR new folder.
    if (e.ctrlKey || e.metaKey) {
      addAutoFolder();
      return;
    }
    if (e.shiftKey) {
      openDirectoryPickerOnce();
      return;
    }
    openFilePickerOnce();
  });

  if (btnAddFolder) {
    btnAddFolder.addEventListener("click", () => {
      addAutoFolder();
    });
  }

  ctx.fileInput.addEventListener("change", async () => {
    const base = store.ensureFolderSelection();
    const files = Array.from(ctx.fileInput.files || []);
    if (files.length > 0) {
      emitBatchStart({ total: files.length, source: "file-input" });
      try {
        const queued = files.map((file) => ({
          file,
          importId: queueImportItem(file, file.name),
        }));
        const nodes = await Promise.all(queued.map((item) => makeFileNode(item.file, item.file.name, item.importId)));
        nodes.forEach((fileNode) => {
          store.addChild(base, fileNode);
        });
      } finally {
        emitBatchEnd({ source: "file-input" });
      }
    }
    ctx.render();
  });

  ctx.dirInput.addEventListener("change", async () => {
    const base = store.ensureFolderSelection();
    const files = Array.from(ctx.dirInput.files || []);
    if (files.length > 0) {
      emitBatchStart({ total: files.length, source: "directory-input" });
      try {
        const entries = await Promise.all(files.map(async (file) => {
          const rel = String(file.webkitRelativePath || file.name || "");
          const parts = rel.split("/").filter(Boolean);
          const fileName = parts.pop() || file.name;
          const importId = queueImportItem(file, fileName);
          const fileNode = await makeFileNode(file, fileName, importId);
          return { parts, fileNode };
        }));

        entries.forEach(({ parts, fileNode }) => {
          const folder = store.ensurePathFolder(base, parts);
          store.addChild(folder, fileNode);
        });
      } finally {
        emitBatchEnd({ source: "directory-input" });
      }
    }
    ctx.render();
  });

}
