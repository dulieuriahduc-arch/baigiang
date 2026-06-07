export function bindDeleteTool(store, ctx) {
  ctx.btnDelete.addEventListener("click", () => {
    const node = store.findNodeById(store.getSelectedId());
    if (!node || node.id === "root") return;
    const parent = store.findParentOf(node.id);
    if (!parent || !Array.isArray(parent.children)) return;
    parent.children = parent.children.filter((child) => child.id !== node.id);
    ctx.setSelected(parent.id);
  });
}
