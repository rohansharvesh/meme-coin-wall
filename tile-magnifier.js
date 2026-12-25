/*  TILE MAGNIFIER  —  Windows 95 cover-flow viewer for a tile wall
    Zero dependencies. Plain JavaScript. Pair with tile-magnifier.css.

    const mag = createTileMagnifier({
      cols: 30, rows: 20,
      sales: SALES,                 // same shape as tiles.js: {at,name,ticker,image,link,about,color,hold}
      priceOf: (r, c) => 0.1,       // SOL price of one tile (0-based row, column)
      imageSrc: sale => "img/" + sale.image,
      wallElement: document.getElementById("wall"),   // for the open / close zoom animation
      getSelected: () => [],        // keys like ["F6","F7"] currently selected on the wall
      getSelectionText: () => "",   // e.g. "F6:G7, 4 tiles, 0.52 SOL"
      onSelect: (r, c) => "",       // toggle / extend selection; may return a status message
      onClear: () => {},
      onBuy: () => {},              // called after the viewer has closed
    });
    mag.open();          // start at the middle of the wall
    mag.open("F6");      // or at a given tile
    mag.close();
    mag.refresh();       // call after sales or selection change from outside

    Keyboard: ← → move · ↑ ↓ jump a wall row · PageUp/Down ±10 · Home/End · Enter action · Esc close
    Pointer:  drag / swipe (with momentum) · mouse wheel · click a side card · minimap · scrollbar
*/
(function () {
  "use strict";

  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const SIDE = 4; // cards rendered on each side of the centre one (600 tiles never all hit the DOM)

  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    node.append(...children.filter(Boolean));
    return node;
  }
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const money = (n) => n.toFixed(2);
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function createTileMagnifier(options) {
    const o = Object.assign(
      {
        cols: 30, rows: 20, sales: [], priceOf: () => 0.1,
        imageSrc: (s) => "img/" + s.image,
        wallElement: null, getSelected: () => [], getSelectionText: () => "",
        onSelect: null, onClear: null, onBuy: null, title: "Meme Coin Wall",
      },
      options
    );
    const tileId = (r, c) => LETTERS[r] + (c + 1);

    function parse(text) {
      const m = /^([A-Z])(\d\d?)$/.exec(String(text).trim().toUpperCase());
      if (!m) return null;
      const r = LETTERS.indexOf(m[1]), c = Number(m[2]) - 1;
      return r >= 0 && r < o.rows && c >= 0 && c < o.cols ? [r, c] : null;
    }

    /* ---------- data: one card per sold block, one per open tile ---------- */
    let all = [], items = [];
    function build() {
      const taken = new Set();
      all = [];
      for (const s of typeof o.sales === "function" ? o.sales() : o.sales) {
        const [a, b = a] = String(s.at || "").split(":").map(parse);
        if (!a || !b) continue;
        const r1 = Math.min(a[0], b[0]), r2 = Math.max(a[0], b[0]);
        const c1 = Math.min(a[1], b[1]), c2 = Math.max(a[1], b[1]);
        const cells = [];
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) cells.push(tileId(r, c));
        if (cells.some((k) => taken.has(k))) continue;
        cells.forEach((k) => taken.add(k));
        const key = tileId(r1, c1);
        all.push({
          type: s.hold ? "held" : "sold", sale: s, key, r1, c1, r2, c2,
          label: key + (cells.length > 1 ? ":" + tileId(r2, c2) : ""),
        });
      }
      for (let r = 0; r < o.rows; r++)
        for (let c = 0; c < o.cols; c++) {
          const key = tileId(r, c);
          if (!taken.has(key)) all.push({ type: "open", key, label: key, r1: r, c1: c, r2: r, c2: c });
        }
      all.sort((a, b) => a.r1 - b.r1 || a.c1 - b.c1);
      items = all;
    }
    const covers = (i, r, c) => r >= i.r1 && r <= i.r2 && c >= i.c1 && c <= i.c2;
    function indexNear(r, c) {
      let best = 0, bestD = Infinity;
      items.forEach((it, i) => {
        const d = covers(it, r, c) ? -1 : Math.hypot((it.r1 + it.r2) / 2 - r, (it.c1 + it.c2) / 2 - c);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    }

    /* ---------- shell ---------- */
    let pos = 0, target = 0, velocity = 0, raf = 0, current = -1, spread = 1;
    let size = { w: 300, h: 420, gap: 200 }, opener = null, closing = false, announceTimer = 0;
    const cards = new Map();

    const track = h("div", { class: "tm-track" });
    const empty = h("p", { class: "tm-empty", hidden: true, text: "No tiles to display." });
    const stage = h("div", {
      class: "tm-stage", tabindex: "0", role: "region",
      "aria-roledescription": "carousel",
      "aria-label": "Magnified tiles. Use left and right arrow keys to browse.",
    }, track, empty);

    const goInput = h("input", { class: "tm-input", type: "text", maxlength: "3", size: "4", placeholder: "F6", autocomplete: "off", "aria-label": "Go to tile, for example F6", enterkeyhint: "go" });
    const goForm = h("form", {
      class: "tm-go", novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const p = parse(goInput.value);
        if (!p) return say(`Enter a tile from A1 to ${tileId(o.rows - 1, o.cols - 1)}.`);
        go(indexNear(...p));
        goInput.value = "";
        stage.focus({ preventScroll: true });
      },
    }, goInput, h("button", { type: "submit", class: "tm-btn", text: "Go" }));

    const range = h("input", { class: "tm-range", type: "range", min: "0", step: "1", "aria-label": "Scroll through tiles", oninput: () => go(+range.value) });
    const prev = h("button", { type: "button", class: "tm-btn tm-arrow", "aria-label": "Previous tile", text: "◀", onclick: () => go(Math.round(target) - 1) });
    const next = h("button", { type: "button", class: "tm-btn tm-arrow", "aria-label": "Next tile", text: "▶", onclick: () => go(Math.round(target) + 1) });

    const map = h("div", { class: "tm-map", "aria-hidden": "true" });
    const mapCursor = h("i", { class: "tm-cursor" });
    let mapDown = false;
    const mapPick = (e) => {
      const b = map.getBoundingClientRect();
      const r = clamp(Math.floor(((e.clientY - b.top) / b.height) * o.rows), 0, o.rows - 1);
      const c = clamp(Math.floor(((e.clientX - b.left) / b.width) * o.cols), 0, o.cols - 1);
      if (items.length) go(indexNear(r, c));
    };
    map.addEventListener("pointerdown", (e) => { mapDown = true; map.setPointerCapture(e.pointerId); mapPick(e); });
    map.addEventListener("pointermove", (e) => mapDown && mapPick(e));
    map.addEventListener("pointerup", () => (mapDown = false));
    map.addEventListener("pointercancel", () => (mapDown = false));

    const counter = h("span", { class: "tm-field tm-counter" });
    const info = h("span", { class: "tm-field tm-info" });
    const clearBtn = h("button", { type: "button", class: "tm-btn", text: "Clear", onclick: () => { o.onClear && o.onClear(); refresh(); } });
    const buyBtn = h("button", {
      type: "button", class: "tm-btn tm-strong", text: "Buy tile",
      onclick: () => close(true).then(() => o.onBuy && o.onBuy()),
    });
    const live = h("div", { class: "tm-sr", "aria-live": "polite", "aria-atomic": "true" });

    const win = h("div", { class: "tm-win" },
      h("div", { class: "tm-title" },
        h("h2", { id: "tm-heading", text: "Tile Viewer — " + o.title }),
        h("button", { type: "button", class: "tm-x", "aria-label": "Close tile viewer", text: "✕", onclick: () => close() })),
      stage,
      h("div", { class: "tm-scroll" }, prev, range, next),
      h("div", { class: "tm-bottom" },
        h("div", { class: "tm-mapbox" }, map),
        h("div", { class: "tm-status" },
          h("div", { class: "tm-row" }, counter, h("span", { class: "tm-hint", text: "Drag, swipe, scroll or use arrow keys" }), goForm),
          h("div", { class: "tm-row" }, info, clearBtn, buyBtn))),
      live);
    const dialog = h("dialog", { class: "tm-dialog", "aria-labelledby": "tm-heading" }, win);
    document.body.append(dialog);

    const say = (text) => { live.textContent = ""; requestAnimationFrame(() => (live.textContent = text)); };

    /* ---------- cards ---------- */
    function describe(it) {
      if (it.type === "open") return `Tile ${it.label}, open, ${money(o.priceOf(it.r1, it.c1))} SOL`;
      if (it.type === "held") return `Tiles ${it.label}, on hold`;
      return `${it.sale.name || it.label}${it.sale.ticker ? ", " + it.sale.ticker : ""}, tiles ${it.label}`;
    }

    function makeCard(it, index) {
      const w = it.c2 - it.c1 + 1, ht = it.r2 - it.r1 + 1;
      const s = it.sale || {};
      const selected = it.type === "open" && o.getSelected().includes(it.key);
      const name = it.type === "open" ? "Open tile" : it.type === "held" ? "On hold" : s.name || it.label;
      const art = h("div", { class: "tm-art" });
      const details = h("div", { class: "tm-details" });
      const actions = h("div", { class: "tm-actions" });

      if (it.type === "sold") {
        const fallback = h("b", { class: "tm-word", text: s.ticker || name });
        if (s.color) art.style.background = s.color;
        if (s.image) {
          const img = h("img", { src: o.imageSrc(s), alt: name + " artwork", draggable: "false", loading: "lazy", decoding: "async" });
          img.style.aspectRatio = `${w} / ${ht}`;
          img.addEventListener("error", () => img.replaceWith(fallback));
          art.append(img);
        } else art.append(fallback);
        details.append(
          h("div", { class: "tm-name" }, h("b", { text: name }), s.ticker && h("span", { text: s.ticker })),
          s.about && h("p", { text: s.about }));
        if (/^https:\/\//i.test(s.link || ""))
          actions.append(h("a", { class: "tm-btn tm-strong tm-primary", href: s.link, target: "_blank", rel: "noopener noreferrer nofollow sponsored", text: "Visit site ↗" }));
      } else if (it.type === "open") {
        art.append(h("div", { class: "tm-blank" },
          h("b", { text: it.key }),
          h("span", { text: money(o.priceOf(it.r1, it.c1)) + " SOL" }),
          h("small", { text: selected ? "✓ Selected" : "Your coin here" })));
        details.append(h("p", { text: `Row ${LETTERS[it.r1]}, column ${it.c1 + 1} · 500 × 500 px WebP` }));
        if (o.onSelect)
          actions.append(h("button", {
            type: "button", class: "tm-btn tm-strong tm-primary", "aria-pressed": String(selected),
            text: selected ? "✓ Selected" : "Select this tile",
            onclick: () => {
              const message = o.onSelect(it.r1, it.c1);
              refresh();
              say(message || o.getSelectionText() || "Selection cleared");
              if (message) info.textContent = message;
            },
          }));
      } else {
        art.append(h("div", { class: "tm-held" }, h("b", { text: "HELD" })));
        details.append(h("p", { text: "This block is reserved." }));
      }

      const card = h("div", {
        class: `tm-card tm-${it.type}${selected ? " tm-selected" : ""}`,
        role: "group", "aria-roledescription": "slide",
        "aria-label": `${index + 1} of ${items.length}: ${describe(it)}`,
      },
        h("div", { class: "tm-cardbar" },
          h("span", { text: it.label }),
          h("span", { text: it.type === "open" ? "open" : w === 1 && ht === 1 ? it.type : `${w}×${ht} tiles` })),
        art, h("div", { class: "tm-meta" }, details, actions));
      return card;
    }

    function measure() {
      const sw = stage.clientWidth, sh = stage.clientHeight;
      const short = sh < 340;
      const height = Math.max(180, Math.min(sh - (short ? 16 : 36), 520));
      const width = short
        ? Math.min(sw * 0.74, height * 1.85)
        : Math.min(sw * (sw < 600 ? 0.76 : 0.5), Math.max(240, height * 0.76), 390);
      size = { w: width, h: height, gap: width * (sw < 600 ? 0.66 : 0.72) };
      stage.style.setProperty("--tm-w", width + "px");
      stage.style.setProperty("--tm-h", height + "px");
      stage.classList.toggle("tm-short", short);
    }

    /* place every rendered card from the (fractional) scroll position */
    function render() {
      empty.hidden = items.length > 0;
      const mid = Math.round(pos);
      const lo = Math.max(0, mid - SIDE), hi = Math.min(items.length - 1, mid + SIDE);
      for (const [i, card] of cards) if (i < lo || i > hi) { card.remove(); cards.delete(i); }
      const tilt = reduced() ? 0 : 1;
      for (let i = lo; i <= hi; i++) {
        let card = cards.get(i);
        if (!card) {
          card = makeCard(items[i], i);
          card.dataset.index = i;
          cards.set(i, card);
          track.append(card);
          setActive(card, i === current);
        }
        const d = i - pos, ad = Math.abs(d), near = clamp(d, -1, 1);
        const x = (near * size.gap + (d - near) * size.gap * 0.42) * spread;
        const scale = 1 - Math.min(ad, 1) * 0.24 - clamp(ad - 1, 0, 3) * 0.07;
        card.style.transform = `translate(-50%,-50%) translateX(${x}px) scale(${scale}) rotateY(${-near * 34 * tilt}deg)`;
        card.style.zIndex = String(100 - Math.round(ad * 10));
        card.style.opacity = String(clamp(3.6 - ad, 0, 1));
        card.style.setProperty("--tm-shade", String(Math.min(ad, 1) * 0.35 + clamp(ad - 1, 0, 3) * 0.1));
      }
      if (mid !== current) settle(mid);
    }

    function setActive(card, active) {
      card.classList.toggle("tm-active", active);
      card.setAttribute("aria-hidden", String(!active));
      card.querySelectorAll("a,button").forEach((n) => (n.tabIndex = active ? 0 : -1));
    }

    function settle(index) {
      const it = items[index];
      const hadFocus = track.contains(document.activeElement);
      current = it ? index : -1;
      if (hadFocus) stage.focus({ preventScroll: true });
      cards.forEach((card, i) => setActive(card, i === current));
      range.max = String(Math.max(0, items.length - 1));
      range.value = String(Math.max(0, current));
      prev.disabled = current <= 0;
      next.disabled = current < 0 || current >= items.length - 1;
      mapCursor.hidden = !it;
      counter.textContent = it ? `${it.label} · ${index + 1} of ${items.length}` : "0 tiles";
      if (!it) return;
      range.setAttribute("aria-valuetext", describe(it));
      place(mapCursor, it);
      clearTimeout(announceTimer);
      announceTimer = setTimeout(() => say(`${describe(it)}. ${index + 1} of ${items.length}.`), 350);
    }

    const place = (node, it) => {
      node.style.left = (it.c1 / o.cols) * 100 + "%";
      node.style.top = (it.r1 / o.rows) * 100 + "%";
      node.style.width = ((it.c2 - it.c1 + 1) / o.cols) * 100 + "%";
      node.style.height = ((it.r2 - it.r1 + 1) / o.rows) * 100 + "%";
    };

    function paintMap() {
      const selected = new Set(o.getSelected());
      const marks = all.filter((i) => i.type !== "open" || selected.has(i.key)).map((i) => {
        const mark = h("i", { class: i.type === "open" ? "tm-mark-sel" : i.type === "held" ? "tm-mark-held" : "tm-mark-sold" });
        place(mark, i);
        return mark;
      });
      map.style.aspectRatio = `${o.cols} / ${o.rows}`;
      map.style.backgroundSize = `${100 / o.cols}% ${100 / o.rows}%`;
      map.replaceChildren(...marks, mapCursor);
    }

    function paintStatus() {
      const has = o.getSelected().length > 0;
      info.textContent = has ? o.getSelectionText() : "No tiles selected.";
      clearBtn.hidden = !has || !o.onClear;
      buyBtn.hidden = !has || !o.onBuy;
    }

    function rerender() {
      const hadFocus = track.contains(document.activeElement);
      cards.forEach((c) => c.remove());
      cards.clear();
      current = -1;
      paintMap();
      paintStatus();
      render();
      if (!items.length) settle(0);
      if (hadFocus) (track.querySelector(".tm-active .tm-primary") || stage).focus({ preventScroll: true });
    }

    function refresh() {
      if (!dialog.open) return;
      const key = items[current] && items[current].key;
      build();
      const i = items.findIndex((it) => it.key === key);
      pos = target = i >= 0 ? i : clamp(Math.round(pos), 0, Math.max(0, items.length - 1));
      rerender();
    }

    /* ---------- motion ---------- */
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    function go(index) {
      if (!items.length) return;
      target = clamp(index, 0, items.length - 1);
      if (reduced()) { stop(); pos = target; render(); return; }
      // long jumps: skip most of the distance so it stays quick
      if (Math.abs(target - pos) > 8) pos = target - Math.sign(target - pos) * 5;
      if (raf) return;
      let last = performance.now();
      const tick = (now) => {
        const k = 1 - Math.exp(-(now - last) / 75);
        last = now;
        pos += (target - pos) * k;
        if (Math.abs(target - pos) < 0.002) { pos = target; raf = 0; }
        else raf = requestAnimationFrame(tick);
        render();
      };
      raf = requestAnimationFrame(tick);
    }

    let drag = null, suppressClick = false;
    stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !items.length) return;
      stop();
      suppressClick = false;
      drag = { id: e.pointerId, x: e.clientX, start: pos, lastX: e.clientX, lastT: e.timeStamp, moved: false };
      velocity = 0;
    });
    stage.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        drag.moved = true;
        stage.setPointerCapture(e.pointerId);
        stage.classList.add("tm-grabbing");
      }
      const dt = Math.max(1, e.timeStamp - drag.lastT);
      velocity = (e.clientX - drag.lastX) / dt;
      drag.lastX = e.clientX;
      drag.lastT = e.timeStamp;
      pos = clamp(drag.start - dx / size.gap, -0.3, items.length - 0.7);
      render();
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved, idle = e.timeStamp - drag.lastT > 90;
      drag = null;
      stage.classList.remove("tm-grabbing");
      if (moved) suppressClick = true;
      const fling = moved && !idle ? clamp((-velocity * 180) / size.gap, -6, 6) : 0;
      target = pos;
      go(Math.round(pos + fling));
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("click", (e) => {
      if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
      const card = e.target.closest(".tm-card");
      if (card && +card.dataset.index !== current) { e.preventDefault(); e.stopPropagation(); go(+card.dataset.index); }
    }, true);

    let wheelSum = 0;
    stage.addEventListener("wheel", (e) => {
      if (e.ctrlKey) return; // leave browser zoom alone
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      wheelSum += delta * (e.deltaMode === 1 ? 40 : 1);
      const steps = Math.trunc(wheelSum / 60);
      if (steps) { wheelSum -= steps * 60; go(Math.round(target) + clamp(steps, -3, 3)); }
    }, { passive: false });

    function rowJump(dir) {
      const it = items[Math.round(target)];
      if (!it) return;
      for (let r = dir > 0 ? it.r2 + 1 : it.r1 - 1; r >= 0 && r < o.rows; r += dir) {
        const i = items.findIndex((n) => covers(n, r, it.c1));
        if (i >= 0) return go(i);
      }
    }

    dialog.addEventListener("keydown", (e) => {
      e.stopPropagation(); // keep the page's own shortcuts quiet while the viewer is open
      if (e.key === "Escape") { e.preventDefault(); return close(); }
      if (e.target.matches("input")) return; // text box and slider keep native keys
      const at = Math.round(target);
      const moves = {
        ArrowLeft: () => go(at - 1), ArrowRight: () => go(at + 1),
        ArrowUp: () => rowJump(-1), ArrowDown: () => rowJump(1),
        PageUp: () => go(at - 10), PageDown: () => go(at + 10),
        Home: () => go(0), End: () => go(items.length - 1),
      };
      if (moves[e.key]) { e.preventDefault(); moves[e.key](); }
      else if (e.key === "Enter" && e.target === stage) {
        const primary = track.querySelector(".tm-active .tm-primary");
        if (primary) { e.preventDefault(); primary.click(); }
      }
    });
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });

    /* ---------- open / close: Win95 zoom rectangles + tile expanding ---------- */
    function tileRect(it) {
      const wall = typeof o.wallElement === "function" ? o.wallElement() : o.wallElement;
      if (!wall || !it) return null;
      const b = wall.getBoundingClientRect();
      const cw = b.width / o.cols, ch = b.height / o.rows;
      return { left: b.left + it.c1 * cw, top: b.top + it.r1 * ch, width: (it.c2 - it.c1 + 1) * cw, height: (it.r2 - it.r1 + 1) * ch };
    }
    const box = (r) => ({ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    function zoomRects(from, to) {
      if (!from || !to || reduced()) return Promise.resolve();
      const runs = [0, 1, 2, 3].map((n) => {
        const rect = h("i", { class: "tm-zoomrect", "aria-hidden": "true" });
        dialog.append(rect);
        const a = rect.animate([box(from), box(to)], { duration: 260, delay: n * 45, easing: "steps(9)", fill: "backwards" });
        return a.finished.catch(() => {}).then(() => rect.remove());
      });
      return Promise.all(runs);
    }

    function fanOut() {
      if (reduced()) return;
      const t0 = performance.now();
      spread = 0;
      const step = (now) => {
        const t = clamp((now - t0) / 480, 0, 1);
        spread = 1 - Math.pow(1 - t, 3);
        render();
        if (t < 1 && dialog.open) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      render();
    }

    async function open(key) {
      if (dialog.open) return;
      opener = document.activeElement;
      closing = false;
      stop();
      build();
      const p = (key && parse(key)) || [Math.floor(o.rows / 2), Math.floor(o.cols / 2)];
      pos = target = indexNear(...p);
      dialog.classList.add("tm-opening");
      dialog.showModal();
      document.documentElement.classList.add("tm-lock");
      measure();
      rerender();
      stage.focus({ preventScroll: true });
      const from = tileRect(items[current]);
      await zoomRects(from, win.getBoundingClientRect());
      if (!dialog.open || closing) return; // closed again mid-animation
      dialog.classList.remove("tm-opening");
      const card = cards.get(current);
      if (card && from && !reduced()) {
        const to = card.getBoundingClientRect();
        card.animate([
          { transform: `translate(-50%,-50%) translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${from.width / to.width}, ${from.height / to.height})` },
          { transform: card.style.transform },
        ], { duration: 420, easing: "cubic-bezier(.2,.9,.25,1.08)" });
      }
      fanOut();
    }

    async function close(instant) {
      if (!dialog.open || closing) return;
      closing = true;
      stop();
      const to = tileRect(items[current]);
      if (!instant) {
        const from = win.getBoundingClientRect();
        dialog.classList.add("tm-opening");
        await zoomRects(from, to);
      }
      dialog.close();
      dialog.classList.remove("tm-opening");
      document.documentElement.classList.remove("tm-lock");
      clearTimeout(announceTimer);
      closing = false;
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    }

    new ResizeObserver(() => { if (dialog.open) { measure(); render(); } }).observe(stage);

    return {
      open, close, refresh,
      destroy() { stop(); document.documentElement.classList.remove("tm-lock"); dialog.remove(); },
    };
  }

  window.createTileMagnifier = createTileMagnifier;
})();
