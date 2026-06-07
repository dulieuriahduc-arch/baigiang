export function bindAddFileTool(store, ctx) {
  ctx.btnAddFile.addEventListener("click", () => {
    ctx.fileInput.value = "";
    ctx.fileInput.click();
  });

  ctx.fileInput.addEventListener("change", () => {
    const base = store.ensureFolderSelection();
    Array.from(ctx.fileInput.files || []).forEach((file) => {
      store.addChild(base, store.makeFile(file.name, store.fileSizeText(file.size)));
    });
    ctx.render();
  });
}
