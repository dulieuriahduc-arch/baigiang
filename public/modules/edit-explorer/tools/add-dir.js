export function bindAddDirTool(store, ctx) {
  ctx.btnAddDir.addEventListener("click", () => {
    ctx.dirInput.value = "";
    ctx.dirInput.click();
  });

  ctx.dirInput.addEventListener("change", () => {
    const base = store.ensureFolderSelection();
    Array.from(ctx.dirInput.files || []).forEach((file) => {
      const rel = String(file.webkitRelativePath || file.name || "");
      const parts = rel.split("/").filter(Boolean);
      const fileName = parts.pop() || file.name;
      const folder = store.ensurePathFolder(base, parts);
      store.addChild(folder, store.makeFile(fileName, store.fileSizeText(file.size)));
    });
    ctx.render();
  });
}
