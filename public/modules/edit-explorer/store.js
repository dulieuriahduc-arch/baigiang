export function createExplorerStore() {
  let uid = 0;
  let selectedId = "root";

  function nextId(prefix) {
    uid += 1;
    return prefix + uid;
  }

  const root = {
    id: "root",
    type: "folder",
    name: "Assets",
    open: true,
    children: [
      { id: nextId("folder-"), type: "folder", name: "video", open: true, children: [] },
      { id: nextId("folder-"), type: "folder", name: "audio", open: true, children: [] },
      { id: nextId("folder-"), type: "folder", name: "image", open: true, children: [] }
    ]
  };

  function walk(node, fn, parent) {
    fn(node, parent || null);
    if (!node.children) return;
    node.children.forEach((child) => walk(child, fn, node));
  }

  function findNodeById(id) {
    let found = null;
    walk(root, (node) => {
      if (node.id === id) found = node;
    });
    return found;
  }

  function findParentOf(id) {
    let out = null;
    walk(root, (node, parent) => {
      if (node.id === id) out = parent;
    });
    return out;
  }

  function ensureFolderSelection() {
    const node = findNodeById(selectedId) || root;
    if (node.type === "folder") return node;
    return findParentOf(node.id) || root;
  }

  function setSelected(id) {
    selectedId = id;
  }

  function getSelectedId() {
    return selectedId;
  }

  function addChild(folder, child) {
    if (!Array.isArray(folder.children)) folder.children = [];
    folder.children.push(child);
    folder.open = true;
  }

  function makeFolder(name) {
    return {
      id: nextId("folder-"),
      type: "folder",
      name: String(name || "New Folder").trim() || "New Folder",
      open: true,
      children: []
    };
  }

  function makeFile(name, sizeText, extra) {
    const out = {
      id: nextId("file-"),
      type: "file",
      name: String(name || "new-file"),
      sizeText: String(sizeText || "")
    };
    if (extra && typeof extra === "object") {
      Object.assign(out, extra);
    }
    return out;
  }

  function fileSizeText(size) {
    const n = Number(size) || 0;
    if (n <= 0) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function ensurePathFolder(baseFolder, pathParts) {
    let cur = baseFolder;
    pathParts.forEach((part) => {
      if (!part) return;
      const existing = (cur.children || []).find((n) => n.type === "folder" && n.name === part);
      if (existing) {
        cur = existing;
        return;
      }
      const folder = makeFolder(part);
      addChild(cur, folder);
      cur = folder;
    });
    return cur;
  }

  function nodePath(node) {
    const parts = [];
    let cur = node;
    while (cur) {
      parts.unshift(cur.name);
      cur = findParentOf(cur.id);
    }
    return parts.join("/");
  }

  return {
    root,
    walk,
    findNodeById,
    findParentOf,
    ensureFolderSelection,
    setSelected,
    getSelectedId,
    addChild,
    makeFolder,
    makeFile,
    fileSizeText,
    ensurePathFolder,
    nodePath
  };
}
