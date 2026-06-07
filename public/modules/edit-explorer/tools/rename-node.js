export function bindRenameTool(store, ctx) {
  ctx.btnRename.addEventListener("click", () => {
    const node = store.findNodeById(store.getSelectedId());
    if (!node || node.id === "root") return;
    const next = prompt("Đổi tên:", node.name);
    if (!next) return;
    node.name = String(next).trim() || node.name;
    ctx.setSelected(node.id);
  });
}
