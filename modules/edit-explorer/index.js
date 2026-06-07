import { createExplorerStore } from "./store.js";
import { renderTree } from "./render.js?v=cmd-menu-2";
import { bindTreeEvents } from "./tree-events.js?v=cmd-menu-2";
import { bindAddMenuTool } from "./tools/add-menu.js?v=add-fallback-4";
import { bindRenameTool } from "./tools/rename-node.js";
import { bindDeleteTool } from "./tools/delete-node.js";
import { bindRefreshTool } from "./tools/refresh.js";

(function initExplorerModules() {
  const toolRail = document.querySelector(".tool-rail");
  const toolItems = Array.from(document.querySelectorAll(".tool-rail .tool"));
  const mediaTool = document.getElementById("tool-media");
  const voiceTool = document.getElementById("tool-voice");
  const libraryPanel = document.getElementById("left-library");

  const expTree = document.getElementById("explorer-tree");
  const expPath = document.getElementById("exp-path");
  const expImportPanel = document.getElementById("exp-import-panel");
  const expImportSummary = document.getElementById("exp-import-summary");
  const expImportList = document.getElementById("exp-import-list");
  const expEmpty = document.getElementById("exp-empty");
  const expEmptyAdd = document.getElementById("exp-empty-add");
  const btnAdd = document.getElementById("exp-add");
  const btnAddFolder = document.getElementById("exp-add-folder");
  const btnViewToggle = document.getElementById("exp-view-toggle");
  const btnRename = document.getElementById("exp-rename");
  const btnDelete = document.getElementById("exp-delete");
  const btnRefresh = document.getElementById("exp-refresh");
  const fileInput = document.getElementById("exp-file-input");
  const dirInput = document.getElementById("exp-dir-input");

  if (!expTree || !expPath) return;

  const store = createExplorerStore();
  let viewMode = "tree";
  let commandMenuNodeId = null;
  let importTotal = 0;
  const importState = new Map();
  let importBusy = false;

  const ctx = {
    expTree,
    expPath,
    btnAdd,
    btnAddFolder,
    btnViewToggle,
    btnRename,
    btnDelete,
    btnRefresh,
    fileInput,
    dirInput,
    render,
    setSelected,
    toggleCommandMenu,
    closeCommandMenu,
    onImportBatchStart,
    onImportProgress,
    onImportBatchEnd,
  };

  function renderImportPanel() {
    if (!expImportPanel || !expImportList || !expImportSummary) return;

    const rows = Array.from(importState.values());
    const doneCount = rows.filter((r) => r.status === "done").length;
    const activeCount = rows.filter((r) => r.status !== "done" && r.status !== "error").length;
    expImportSummary.textContent = importTotal > 0 ? `${doneCount}/${importTotal}` : `${doneCount}/${rows.length}`;
    expImportPanel.classList.toggle("show", rows.length > 0);
    expImportPanel.classList.toggle("is-busy", activeCount > 0);

    expImportList.innerHTML = "";
    rows.forEach((row) => {
      const item = document.createElement("div");
      item.className = `import-item ${row.status || "queued"}`;
      const rowStatus = String(row.status || "queued");

      const head = document.createElement("div");
      head.className = "import-item-head";

      const name = document.createElement("span");
      name.className = "import-item-name";
      if (rowStatus === "done" || rowStatus === "error") {
        name.textContent = row.name || "file";
      } else if (rowStatus === "queued") {
        name.textContent = "Đang chờ...";
      } else {
        name.textContent = "Đang tải...";
      }
      head.appendChild(name);

      const meta = document.createElement("span");
      meta.className = "import-item-meta";
      const pct = Number.isFinite(Number(row.progress)) ? `${Math.round(Number(row.progress))}%` : "";
      const speed = String(row.speedText || "").trim();
      meta.textContent = [pct, speed].filter(Boolean).join(" · ");
      head.appendChild(meta);

      const bar = document.createElement("div");
      bar.className = "import-item-bar";
      const fill = document.createElement("span");
      fill.className = "import-item-fill";
      fill.style.width = `${Math.max(0, Math.min(100, Number(row.progress) || 0))}%`;
      bar.appendChild(fill);

      item.appendChild(head);
      item.appendChild(bar);
      expImportList.appendChild(item);
    });
  }

  function setImportBusy(nextBusy) {
    importBusy = Boolean(nextBusy);
    document.documentElement.dataset.explorerImportBusy = importBusy ? "1" : "0";
    window.dispatchEvent(new CustomEvent("explorer-import-busy-change", {
      detail: { busy: importBusy }
    }));
  }

  setImportBusy(false);

  function onImportBatchStart(meta = {}) {
    importState.clear();
    importTotal = Number(meta.total) > 0 ? Number(meta.total) : 0;
    setImportBusy(true);
    renderImportPanel();
  }

  function onImportProgress(payload = {}) {
    const id = String(payload.id || "");
    if (!id) return;
    importState.set(id, {
      id,
      name: String(payload.name || "file"),
      status: String(payload.status || "queued"),
      progress: Number(payload.progress) || 0,
      speedText: String(payload.speedText || ""),
    });
    renderImportPanel();
  }

  function onImportBatchEnd() {
    setImportBusy(false);
    renderImportPanel();
    window.setTimeout(() => {
      const rows = Array.from(importState.values());
      const allDone = rows.length > 0 && rows.every((r) => r.status === "done");
      if (!allDone) return;
      importState.clear();
      importTotal = 0;
      renderImportPanel();
    }, 6000);
  }

  function render() {
    const hasItems = Array.isArray(store.root.children) && store.root.children.length > 0;
    renderTree(store, expTree, { mode: viewMode, menuNodeId: commandMenuNodeId });
    if (expEmpty) {
      expEmpty.classList.toggle("show", !hasItems);
    }
    if (expTree) {
      expTree.classList.toggle("is-hidden", !hasItems);
    }
    if (expPath) {
      const node = store.findNodeById(store.getSelectedId()) || store.root;
      expPath.textContent = hasItems ? store.nodePath(node) : "";
    }
    if (btnViewToggle) {
      btnViewToggle.textContent = viewMode === "tree" ? "Grid" : "List";
    }
  }

  function setSelected(id) {
    store.setSelected(id);
    const node = store.findNodeById(id) || store.root;
    expPath.textContent = store.nodePath(node);
    render();
  }

  function toggleCommandMenu(id) {
    commandMenuNodeId = commandMenuNodeId === id ? null : id;
    render();
  }

  function closeCommandMenu() {
    if (!commandMenuNodeId) return;
    commandMenuNodeId = null;
    render();
  }

  function ensureUniqueRootFileName(rawName) {
    const safeName = String(rawName || "media").trim() || "media";
    const dot = safeName.lastIndexOf(".");
    const hasExt = dot > 0 && dot < safeName.length - 1;
    const base = hasExt ? safeName.slice(0, dot) : safeName;
    const ext = hasExt ? safeName.slice(dot) : "";
    const children = Array.isArray(store.root.children) ? store.root.children : [];
    const used = new Set(children.map((n) => String(n && n.name ? n.name : "").toLowerCase()));
    if (!used.has(safeName.toLowerCase())) return safeName;
    let idx = 2;
    while (used.has(`${base} (${idx})${ext}`.toLowerCase())) {
      idx += 1;
    }
    return `${base} (${idx})${ext}`;
  }

  function addExternalFile(detail = {}) {
    const name = ensureUniqueRootFileName(detail.name);
    const durationSec = Number(detail.durationSec);
    const fileSizeBytes = Number(detail.fileSizeBytes);
    const node = store.makeFile(name, String(detail.sizeText || "").trim() || store.fileSizeText(fileSizeBytes), {
      sourceUrl: String(detail.sourceUrl || "").trim(),
      mediaUrl: String(detail.sourceUrl || "").trim(),
      durationSec: Number.isFinite(durationSec) && durationSec > 0 ? Math.max(1, Math.round(durationSec)) : undefined,
      mediaKind: String(detail.mediaKind || "").trim(),
      mediaNameKey: String((detail.mediaNameKey || name)).trim().toLowerCase(),
      voiceText: String(detail.voiceText || ""),
    });

    if (!Array.isArray(store.root.children)) {
      store.root.children = [];
    }
    if (detail.preferTop) {
      store.root.children.unshift(node);
    } else {
      store.root.children.push(node);
    }

    setSelected(node.id);
    return node;
  }

  bindTreeEvents(store, ctx);
  bindAddMenuTool(store, ctx);
  bindRenameTool(store, ctx);
  bindDeleteTool(store, ctx);
  bindRefreshTool(store, ctx);

  if (btnViewToggle) {
    btnViewToggle.addEventListener("click", () => {
      viewMode = viewMode === "tree" ? "grid" : "tree";
      render();
    });
  }

  if (expEmptyAdd && btnAdd) {
    expEmptyAdd.addEventListener("click", (e) => {
      btnAdd.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey
      }));
    });
  }

  window.addEventListener("explorer-add-external-file", (evt) => {
    const detail = evt && evt.detail && typeof evt.detail === "object" ? evt.detail : null;
    if (!detail) return;
    const added = addExternalFile(detail);
    if (!added) return;
    detail.addedNodeId = added.id;
    detail.addedName = added.name;
  });

  function setExplorerVisible(visible) {
    if (!libraryPanel) return;
    libraryPanel.style.display = visible ? "grid" : "none";
  }

  function toolUsesLeftPanel(tool) {
    return tool === mediaTool || tool === voiceTool;
  }

  if (toolRail && toolItems.length && mediaTool) {
    toolItems.forEach((tool) => {
      tool.addEventListener("click", () => {
        toolItems.forEach((it) => it.classList.remove("active"));
        tool.classList.add("active");
        setExplorerVisible(toolUsesLeftPanel(tool));
      });
    });
    const activeTool = toolItems.find((tool) => tool.classList.contains("active"));
    setExplorerVisible(toolUsesLeftPanel(activeTool));
  }

  render();
  setSelected("root");
})();
