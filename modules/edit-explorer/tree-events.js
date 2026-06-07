export function bindTreeEvents(store, ctx) {
  ctx.expTree.addEventListener("click", (e) => {
    const menuTriggerId = e.target && e.target.dataset ? e.target.dataset.menuTriggerId : "";
    if (menuTriggerId) {
      e.stopPropagation();
      ctx.setSelected(String(menuTriggerId));
      ctx.toggleCommandMenu(String(menuTriggerId));
      return;
    }

    const cmdAction = e.target && e.target.dataset ? e.target.dataset.cmdAction : "";
    const cmdNodeId = e.target && e.target.dataset ? e.target.dataset.cmdId : "";
    if (cmdAction && cmdNodeId) {
      e.stopPropagation();
      ctx.setSelected(String(cmdNodeId));
      if (cmdAction === "add-track") {
        window.dispatchEvent(new CustomEvent("explorer-add-to-track", {
          detail: { nodeId: String(cmdNodeId) }
        }));
      }
      if (cmdAction === "rename" && ctx.btnRename) {
        ctx.btnRename.click();
      }
      if (cmdAction === "delete" && ctx.btnDelete) {
        ctx.btnDelete.click();
      }
      ctx.closeCommandMenu();
      return;
    }

    const toggleId = e.target && e.target.dataset ? e.target.dataset.toggleId : "";
    if (toggleId) {
      const node = store.findNodeById(toggleId);
      if (node && node.type === "folder") {
        node.open = !node.open;
        ctx.render();
      }
      return;
    }

    const row = e.target.closest(".explorer-node");
    if (!row) return;
    const rowId = String(row.dataset.nodeId || "root");
    if (!store.findNodeById(rowId)) return;
    ctx.closeCommandMenu();
    ctx.setSelected(rowId);
  });

  document.addEventListener("click", (e) => {
    if (!ctx.expTree.contains(e.target)) {
      ctx.closeCommandMenu();
    }
  });
}
