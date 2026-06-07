export function renderTree(store, expTree, options = {}) {
  const mode = options.mode === "grid" ? "grid" : "tree";
  const selectedId = store.getSelectedId();
  const menuNodeId = options.menuNodeId || "";

  function formatDuration(sec) {
    const n = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    const s = n % 60;
    const pad2 = (v) => String(v).padStart(2, "0");
    if (h > 0) return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
    return `${pad2(m)}:${pad2(s)}`;
  }

  function shortLabel(name) {
    const text = String(name || "").trim();
    if (!text) return "";
    if (text.length <= 12) return text;
    return `${text.slice(0, 11)}…`;
  }

  function resolveNodeMediaUrl(node) {
    if (!node || node.type !== "file") return "";
    const direct = String(node.sourceUrl || node.mediaUrl || node.url || node.fileUrl || "").trim();
    if (direct) return direct;
    const pathText = String(node.path || node.filePath || node.relativePath || "").trim();
    if (pathText) {
      if (/^https?:\/\//i.test(pathText) || pathText.startsWith("blob:") || pathText.startsWith("/")) {
        return pathText;
      }
      return "/" + pathText.replace(/^\/+/, "");
    }
    return "";
  }

  function renderNode(node, depth) {
    const li = document.createElement("li");
    const row = document.createElement("div");
    row.className = `explorer-node${node.id === selectedId ? " selected" : ""}`;
    row.dataset.nodeId = node.id;
    if (node.type === "file" && Number.isFinite(Number(node.durationSec))) {
      row.dataset.durationSec = String(Math.max(1, Math.round(Number(node.durationSec))));
    }
    if (node.type === "file") {
      const mediaUrl = resolveNodeMediaUrl(node);
      if (mediaUrl) {
        row.dataset.mediaUrl = mediaUrl;
      }
      const mediaKind = String(node.mediaKind || "").trim();
      if (mediaKind) {
        row.dataset.mediaKind = mediaKind;
      }
      const mediaNameKey = String(node.mediaNameKey || node.name || "").trim().toLowerCase();
      if (mediaNameKey) {
        row.dataset.mediaNameKey = mediaNameKey;
      }
      const voiceText = String(node.voiceText || "");
      if (voiceText) {
        row.dataset.voiceText = voiceText;
      }
    }

    for (let i = 0; i < depth; i += 1) {
      const indent = document.createElement("span");
      indent.className = "node-indent";
      row.appendChild(indent);
    }

    const toggle = document.createElement("span");
    toggle.className = "node-toggle";
    if (node.type === "folder") {
      toggle.textContent = node.open ? "▾" : "▸";
      toggle.dataset.toggleId = node.id;
    } else {
      toggle.textContent = "";
    }
    row.appendChild(toggle);

    const icon = document.createElement("span");
    icon.className = "node-icon";
    icon.textContent = node.type === "folder" ? "📁" : "📄";
    row.appendChild(icon);

    const label = document.createElement("span");
    label.className = "node-label";
    label.textContent = node.name;
    row.appendChild(label);

    const meta = document.createElement("span");
    meta.className = "node-meta";
    if (node.type === "file") {
      const sizeText = String(node.sizeText || "").trim();
      const durationSec = Number(node.durationSec);
      const durationText = Number.isFinite(durationSec) && durationSec > 0
        ? formatDuration(durationSec)
        : "";
      meta.textContent = [sizeText, durationText].filter(Boolean).join(" · ");
    } else {
      meta.textContent = "";
    }
    row.appendChild(meta);

    if (node.id === selectedId) {
      const more = document.createElement("button");
      more.className = "node-more-btn";
      more.dataset.menuTriggerId = node.id;
      more.type = "button";
      more.textContent = "...";
      row.appendChild(more);
    }

    if (node.id === menuNodeId) {
      row.classList.add("has-cmd-menu");
      const menu = document.createElement("div");
      menu.className = "node-cmd-menu";

      if (node.type === "file") {
        const addTrackBtn = document.createElement("button");
        addTrackBtn.className = "node-cmd-btn";
        addTrackBtn.type = "button";
        addTrackBtn.dataset.cmdAction = "add-track";
        addTrackBtn.dataset.cmdId = node.id;
        addTrackBtn.textContent = "Thêm vào track";
        menu.appendChild(addTrackBtn);
      }

      const renameBtn = document.createElement("button");
      renameBtn.className = "node-cmd-btn";
      renameBtn.type = "button";
      renameBtn.dataset.cmdAction = "rename";
      renameBtn.dataset.cmdId = node.id;
      renameBtn.textContent = "Rename";
      menu.appendChild(renameBtn);

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "node-cmd-btn";
      deleteBtn.type = "button";
      deleteBtn.dataset.cmdAction = "delete";
      deleteBtn.dataset.cmdId = node.id;
      deleteBtn.textContent = "Delete";
      menu.appendChild(deleteBtn);

      row.appendChild(menu);
    }

    li.appendChild(row);

    if (node.type === "folder" && node.open && Array.isArray(node.children) && node.children.length) {
      const ul = document.createElement("ul");
      ul.className = "explorer-children";
      node.children.forEach((child) => ul.appendChild(renderNode(child, depth + 1)));
      li.appendChild(ul);
    }

    return li;
  }

  function renderGridNode(node) {
    const li = document.createElement("li");
    li.className = "explorer-grid-item";

    const row = document.createElement("div");
    row.className = `explorer-node grid${node.id === selectedId ? " selected" : ""}`;
    row.dataset.nodeId = node.id;
    if (node.type === "file" && Number.isFinite(Number(node.durationSec))) {
      row.dataset.durationSec = String(Math.max(1, Math.round(Number(node.durationSec))));
    }
    if (node.type === "file") {
      const mediaUrl = resolveNodeMediaUrl(node);
      if (mediaUrl) {
        row.dataset.mediaUrl = mediaUrl;
      }
      const mediaKind = String(node.mediaKind || "").trim();
      if (mediaKind) {
        row.dataset.mediaKind = mediaKind;
      }
      const mediaNameKey = String(node.mediaNameKey || node.name || "").trim().toLowerCase();
      if (mediaNameKey) {
        row.dataset.mediaNameKey = mediaNameKey;
      }
      const voiceText = String(node.voiceText || "");
      if (voiceText) {
        row.dataset.voiceText = voiceText;
      }
    }

    const icon = document.createElement("span");
    icon.className = "node-icon";
    icon.textContent = node.type === "folder" ? "📁" : "📄";
    row.appendChild(icon);

    const label = document.createElement("span");
    label.className = "node-label";
    label.textContent = shortLabel(node.name);
    row.appendChild(label);

    if (node.id === selectedId) {
      const more = document.createElement("button");
      more.className = "node-more-btn";
      more.dataset.menuTriggerId = node.id;
      more.type = "button";
      more.textContent = "...";
      row.appendChild(more);
    }

    if (node.id === menuNodeId) {
      row.classList.add("has-cmd-menu");
      const menu = document.createElement("div");
      menu.className = "node-cmd-menu";

      if (node.type === "file") {
        const addTrackBtn = document.createElement("button");
        addTrackBtn.className = "node-cmd-btn";
        addTrackBtn.type = "button";
        addTrackBtn.dataset.cmdAction = "add-track";
        addTrackBtn.dataset.cmdId = node.id;
        addTrackBtn.textContent = "Thêm vào track";
        menu.appendChild(addTrackBtn);
      }

      const renameBtn = document.createElement("button");
      renameBtn.className = "node-cmd-btn";
      renameBtn.type = "button";
      renameBtn.dataset.cmdAction = "rename";
      renameBtn.dataset.cmdId = node.id;
      renameBtn.textContent = "Rename";
      menu.appendChild(renameBtn);

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "node-cmd-btn";
      deleteBtn.type = "button";
      deleteBtn.dataset.cmdAction = "delete";
      deleteBtn.dataset.cmdId = node.id;
      deleteBtn.textContent = "Delete";
      menu.appendChild(deleteBtn);

      row.appendChild(menu);
    }

    li.appendChild(row);
    return li;
  }

  expTree.innerHTML = "";
  if (mode === "grid") {
    expTree.classList.add("explorer-grid-mode");
    const selectedNode = store.findNodeById(selectedId) || store.root;
    const base = selectedNode.type === "folder"
      ? selectedNode
      : (store.findParentOf(selectedNode.id) || store.root);
    const items = Array.isArray(base.children) ? base.children : [];
    items.forEach((item) => expTree.appendChild(renderGridNode(item)));
    return;
  }

  expTree.classList.remove("explorer-grid-mode");
  const topItems = Array.isArray(store.root.children) ? store.root.children : [];
  topItems.forEach((item) => expTree.appendChild(renderNode(item, 0)));
}
