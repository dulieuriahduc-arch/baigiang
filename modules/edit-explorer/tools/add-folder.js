export function bindAddFolderTool(store, ctx) {
  ctx.btnAddFolder.addEventListener("click", () => {
    const base = store.ensureFolderSelection();
    const name = prompt("Tên thư mục mới:", "New Folder");
    if (!name) return;
    const folder = store.makeFolder(name);
    store.addChild(base, folder);
    ctx.setSelected(folder.id);
  });
}
