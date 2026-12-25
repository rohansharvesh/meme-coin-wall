(() => {
  const info = () => document.getElementById("info").textContent;
  const magnifier = window.createTileMagnifier({
    cols: GRID.cols,
    rows: GRID.rows,
    sales: SALES,
    priceOf: tilePrice,
    imageSrc: sale => "img/" + sale.image,
    wallElement: () => wall,
    getSelected: () => sel ? cells(sel) : [],
    getSelectionText: () => info().replace(", 1 tile", ""),
    onSelect: (r, c) => {
      choose(r, c);
      return "";
    },
    onClear: () => select(null),
    onBuy: () => document.getElementById("buy").click(),
  });

  const button = document.getElementById("magnify");
  if (!button) throw new Error("Magnifier button was not found.");

  button.addEventListener("click", () => {
    if (off) return;
    let start = sel && cells(sel)[0];
    if (!start) {
      const frame = document.getElementById("view").getBoundingClientRect();
      const bounds = wall.getBoundingClientRect();
      const col = Math.max(0, Math.min(GRID.cols - 1,
        Math.floor(((frame.left + frame.width / 2 - bounds.left) / bounds.width) * GRID.cols)));
      const row = Math.max(0, Math.min(GRID.rows - 1,
        Math.floor(((frame.top + frame.height / 2 - bounds.top) / bounds.height) * GRID.rows)));
      start = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[row] + (col + 1);
    }
    magnifier.open(start);
  });
})();
