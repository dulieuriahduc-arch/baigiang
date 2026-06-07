export function bindRefreshTool(_store, ctx) {
  ctx.btnRefresh.addEventListener("click", () => {
    ctx.render();
  });
}
