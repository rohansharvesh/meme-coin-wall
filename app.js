const $ = id => document.getElementById(id);
const ROWS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, GRID.rows), wall = $("wall"), card = $("card");
const el = (tag, text = "", cls = "") => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const pos = s => { const m = /^([A-Z])(\d\d?)$/.exec(s.trim().toUpperCase()); return m && ROWS.includes(m[1]) && m[2] >= 1 && m[2] <= GRID.cols && [ROWS.indexOf(m[1]), m[2] - 1]; };
const id = (r, c) => ROWS[r] + (c + 1);
const box = text => { const [a, b = a] = text.split(":").map(pos); return a && b && [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
const cells = ([r1, c1, r2, c2]) => { const out = []; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) out.push(id(r, c)); return out; };
const label = ([r1, c1, r2, c2]) => id(r1, c1) + (r1 === r2 && c1 === c2 ? "" : ":" + id(r2, c2));
const tilePrice = (r, c) => {
  const dr = Math.abs(r - (GRID.rows - 1) / 2) / Math.max(1, (GRID.rows - 1) / 2);
  const dc = Math.abs(c - (GRID.cols - 1) / 2) / Math.max(1, (GRID.cols - 1) / 2);
  return +(PRICE + (CENTER_PRICE - PRICE) * (1 - Math.max(dr, dc))).toFixed(2);
};
const boxCost = ([r1, c1, r2, c2]) => {
  let sum = 0;
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) sum += tilePrice(r, c);
  return +sum.toFixed(2);
};
const money = n => n.toFixed(2);
const taken = new Set(), opens = {}, nodes = [], problems = [];
let sel = null, off = false;

function add(node, [r1, c1, r2, c2]) {
  node.style.gridArea = `${r1 + 1} / ${c1 + 1} / ${r2 + 2} / ${c2 + 2}`;
  nodes.push([r1 * 100 + c1, node]);
}
function link(text, href) {
  const a = el("a", text, "btn"); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer nofollow sponsored"; return a;
}
function show(title, items) {
  $("cardTitle").textContent = title; $("cardBody").replaceChildren(...items);
  if (!card.open) card.showModal();
}

for (const s of SALES) {
  const b = box(String(s.at || ""));
  if (!b) { problems.push(`"${s.at}" is not a position`); continue; }
  const list = cells(b);
  if (list.some(x => taken.has(x))) { problems.push(`${s.at} overlaps an earlier sale`); continue; }
  list.forEach(x => taken.add(x));
  const name = s.hold ? "On hold" : s.name || label(b);
  const url = !s.hold && /^https:\/\//i.test(s.link || "") ? s.link : "";
  const node = el(url ? "a" : "button", "", s.hold ? "tile held" : "tile sold");
  const text = el("b", s.hold ? "Held" : s.ticker || name);
  const tooltipText = [
    `${label(b)}: ${name}`,
    s.ticker && s.ticker !== name ? `Ticker: ${s.ticker}` : "",
    s.about || "",
    url ? `Click to visit: ${url}` : "",
  ].filter(Boolean).join("\n");
  node.title = tooltipText;
  node.setAttribute("aria-label", tooltipText);
  if (url) {
    node.href = url;
    node.target = "_blank";
    node.rel = "noopener noreferrer nofollow sponsored";
  }
  if (s.color) node.style.background = s.color;
  if (s.image && !s.hold) {
    const img = el("img"); img.alt = ""; img.src = "img/" + s.image;
    img.onerror = () => { img.replaceWith(text); console.warn("Missing image: img/" + s.image); };
    node.append(img);
  } else node.append(text);
  node.onclick = e => {
    if (off) { e.preventDefault(); return; }
    if (url) return;
    const items = [el("p", `Position ${label(b)}`)];
    if (s.about && !s.hold) items.push(el("p", s.about));
    if (!s.hold && /^https:\/\//i.test(s.link || "")) items.push(link("Visit site", s.link));
    show(name, items);
  };
  add(node, b);
}

for (let r = 0; r < GRID.rows; r++) for (let c = 0; c < GRID.cols; c++) {
  const key = id(r, c);
  if (taken.has(key)) continue;
  const node = opens[key] = el("button", key, "tile");
  const tooltipText = `${key} · ${money(tilePrice(r, c))} SOL`;
  node.title = tooltipText;
  node.setAttribute("aria-label", tooltipText);
  node.setAttribute("aria-pressed", "false");
  node.onclick = () => choose(r, c);
  add(node, [r, c, r, c]);
}
nodes.sort((a, b) => a[0] - b[0]).forEach(n => wall.append(n[1]));

function select(b) {
  if (off) b = null;
  sel = b;
  const on = new Set(b ? cells(b) : []);
  for (const [key, node] of Object.entries(opens)) {
    node.classList.toggle("on", on.has(key)); node.setAttribute("aria-pressed", on.has(key));
  }
  $("buy").hidden = $("clear").hidden = !b;
  $("power").hidden = !off;
  $("info").textContent = off ? "Wall is off. Press Power on to restart."
    : b ? `${label(b)}, ${on.size} tile${on.size > 1 ? "s" : ""}, ${money(boxCost(b))} SOL`
    : `${Object.keys(opens).length} of ${GRID.rows * GRID.cols} tiles open. Tap one to start.`;
}
function choose(r, c) {
  if (off) return;
  let next = [r, c, r, c];
  if (sel) {
    const [r1, c1, r2, c2] = sel;
    if (r >= r1 && r <= r2 && c >= c1 && c <= c2) return select(null);
    next = [Math.min(r1, r), Math.min(c1, c), Math.max(r2, r), Math.max(c2, c)];
  }
  if (cells(next).some(x => taken.has(x))) return $("info").textContent = "That block covers a taken tile. Try another corner.";
  select(next);
}
select(null);
$("clear").onclick = () => select(null);
$("buy").onclick = () => {
  if (!sel || off) return;
  const block = [...sel], [r1, c1, r2, c2] = block;
  order(label(block), cells(block).length, money(boxCost(block)), c2 - c1 + 1, r2 - r1 + 1);
};
function order(at, count, price, blockWidth, blockHeight) {
  const pixelWidth = blockWidth * 200, pixelHeight = blockHeight * 200;
  const form = document.createElement("form");
  form.className = "order-form";
  const summary = el("p", `${at} · ${blockWidth} × ${blockHeight} tiles · ${count} tiles · ${price} SOL`, "order-summary");
  const projectInput = el("input");
  projectInput.id = "orderProject"; projectInput.type = "text"; projectInput.required = true;
  projectInput.maxLength = 80; projectInput.autocomplete = "organization";
  projectInput.placeholder = "Project or token name";
  const projectField = el("label", "1. Project / token name", "order-field");
  projectField.append(projectInput);

  const coinInput = el("input");
  coinInput.id = "orderCoinId"; coinInput.type = "text"; coinInput.maxLength = 80;
  coinInput.placeholder = "Ticker or token / coin ID";
  const coinField = el("label", "2. Ticker / coin ID (optional)", "order-field");
  coinField.append(coinInput);

  const imageInput = el("input");
  imageInput.id = "orderImage"; imageInput.type = "file"; imageInput.accept = "image/webp,.webp";
  imageInput.hidden = true;
  imageInput.setAttribute("aria-label", "Advertisement image to check");
  const imageTitle = el("span", "3. Check advertisement image", "order-label");
  const chooseFile = el("button", "Choose file", "btn choose-file");
  chooseFile.type = "button";
  chooseFile.setAttribute("aria-controls", imageInput.id);
  const imageName = el("span", "No file chosen", "file-name");
  const imagePicker = el("div", "", "image-picker");
  imagePicker.append(chooseFile, imageName);
  const imageHelp = el("small", `WebP only · Required: ${pixelWidth} × ${pixelHeight} px.`, "field-hint");
  const imageStatus = el("small", "", "field-status");
  imageStatus.setAttribute("role", "status");
  const resizeLink = el("a", "Resize with Photopea", "resize-link");
  resizeLink.href = "https://www.photopea.com/";
  resizeLink.target = "_blank";
  resizeLink.rel = "noopener noreferrer";
  resizeLink.hidden = true;
  const imageFeedback = el("div", "", "image-feedback");
  imageFeedback.append(imageStatus, resizeLink);
  const imageField = el("div", "", "order-field");
  imageField.append(imageTitle, imagePicker, imageInput, imageHelp, imageFeedback);
  chooseFile.onclick = () => imageInput.click();

  const linkInput = el("input");
  linkInput.id = "orderLink"; linkInput.type = "url"; linkInput.required = true;
  linkInput.maxLength = 2048; linkInput.autocomplete = "url"; linkInput.placeholder = "https://...";
  const linkField = el("label", "4. Website link (HTTPS)", "order-field");
  linkField.append(linkInput);

  const priorityNote = "Priority by time received; device timestamp is for reference.";
  const note = el("p", priorityNote, "priority-note");
  const submit = el("button", "Create message", "btn");
  submit.type = "submit";
  form.append(summary, projectField, coinField, imageField, linkField, note, submit);

  let imageValid = false, imageCheck = 0, previewUrl = "";
  const setImageStatus = (text, state = "") => {
    imageStatus.textContent = text;
    imageStatus.classList.toggle("is-valid", state === "valid");
    imageStatus.classList.toggle("is-invalid", state === "invalid");
    resizeLink.hidden = state !== "invalid";
  };
  imageInput.addEventListener("change", async () => {
    const check = ++imageCheck, file = imageInput.files && imageInput.files[0];
    imageValid = false;
    imageName.textContent = file ? file.name : "No file chosen";
    setImageStatus("");
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = ""; }
    if (!file) return;
    if (!/\.webp$/i.test(file.name)) {
      setImageStatus("Not allowed: choose a .webp file.", "invalid");
      return;
    }

    setImageStatus("Checking…");
    let signature;
    try { signature = new Uint8Array(await file.slice(0, 12).arrayBuffer()); }
    catch {
      if (check === imageCheck) setImageStatus("Not allowed: image could not be read.", "invalid");
      return;
    }
    if (check !== imageCheck) return;
    const header = String.fromCharCode(...signature);
    if (header.slice(0, 4) !== "RIFF" || header.slice(8, 12) !== "WEBP") {
      setImageStatus("Not allowed: invalid WebP image.", "invalid");
      return;
    }

    const image = new Image();
    let url;
    try { url = URL.createObjectURL(file); }
    catch {
      setImageStatus("Not allowed: image could not be opened.", "invalid");
      return;
    }
    previewUrl = url;
    const release = () => {
      URL.revokeObjectURL(url);
      if (previewUrl === url) previewUrl = "";
    };
    image.onload = () => {
      const { naturalWidth, naturalHeight } = image;
      release();
      if (check !== imageCheck) return;
      imageValid = naturalWidth === pixelWidth && naturalHeight === pixelHeight;
      setImageStatus(imageValid
        ? `Allowed: ${pixelWidth} × ${pixelHeight} px.`
        : `Not allowed: ${naturalWidth} × ${naturalHeight} px. Resize to ${pixelWidth} × ${pixelHeight} px.`,
      imageValid ? "valid" : "invalid");
    };
    image.onerror = () => {
      release();
      if (check === imageCheck) setImageStatus("Not allowed: invalid WebP image.", "invalid");
    };
    image.src = url;
  });

  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    if (!projectInput.value.trim()) {
      projectInput.setCustomValidity("Enter the project or token name.");
      projectInput.reportValidity();
      projectInput.setCustomValidity("");
      return;
    }
    if (!imageValid || !imageInput.files || !imageInput.files.length) {
      setImageStatus(`Not allowed: choose a ${pixelWidth} × ${pixelHeight} px WebP.`, "invalid");
      chooseFile.focus();
      return;
    }

    let destination;
    try { destination = new URL(linkInput.value.trim()); }
    catch {
      linkInput.setCustomValidity("Enter a valid HTTPS website link.");
      linkInput.reportValidity();
      linkInput.setCustomValidity("");
      return;
    }
    if (destination.protocol !== "https:") {
      linkInput.setCustomValidity("Use an HTTPS website link.");
      linkInput.reportValidity();
      linkInput.setCustomValidity("");
      return;
    }

    const now = new Date(), pad = n => String(n).padStart(2, "0");
    const offsetMinutes = -now.getTimezoneOffset(), sign = offsetMinutes >= 0 ? "+" : "-";
    const offset = `${sign}${pad(Math.floor(Math.abs(offsetMinutes) / 60))}:${pad(Math.abs(offsetMinutes) % 60)}`;
    const localTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${offset}`;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
    const timestamp = `${localTime} (${zone})`;
    const file = imageInput.files[0];
    const message = [
      `Request for ${at} on Meme Coin Wall (memecoin.top).`,
      `Project / token name: ${projectInput.value.trim()}`,
      `Ticker / coin ID: ${coinInput.value.trim() || "Not provided"}`,
      `Block: ${blockWidth} × ${blockHeight} tiles (${count} total)`,
      `Price: ${price} SOL`,
      `Image: ${file.name} (WebP, ${pixelWidth} × ${pixelHeight} px; attach separately)`,
      `Website: ${destination.href}`,
      `Request timestamp: ${timestamp}`,
      "Priority: based on time received.",
    ].join("\n");

    const area = el("textarea");
    area.value = message; area.rows = 8; area.readOnly = true;
    area.setAttribute("aria-label", "Copyable order message");
    const copy = el("button", "Copy message", "btn");
    copy.type = "button";
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(area.value); copy.textContent = "Copied"; }
      catch { area.focus(); area.select(); copy.textContent = "Selected, now copy it"; }
    };
    const email = link("Email", `mailto:rohansharvesh@gmail.com?subject=${encodeURIComponent("Tiles " + at)}&body=${encodeURIComponent(message)}`);
    const finalNote = el("p", "", "priority-note");
    finalNote.append(el("strong", "Important: attach the image yourself when sending."));
    finalNote.append(document.createElement("br"), el("small", "Priority by time received."));
    show(`Message for ${at}`, [finalNote, area, copy,
      link("Open Discord", "https://discord.com/users/1105137628937994332"), email]);
  });

  show(`Request ${at}`, [form]);
}
card.onclick = e => { if (e.target === card) card.close(); };

for (const [name, w, h] of [["Single", 1, 1], ["Square", 2, 2], ["Banner", 4, 2], ["Big block", 5, 5]]) {
  const tr = el("tr");
  const lo = w * h * PRICE, hi = w * h * CENTER_PRICE;
  [name, `${w} × ${h}`, `${money(lo)}–${money(hi)} SOL`, `${w * 200} × ${h * 200}`].forEach(v => tr.append(el("td", v)));
  $("priceRows").append(tr);
}

/* sale mistakes show on screen only while you test locally */
problems.forEach(p => console.warn(p));
if (problems.length && ["", "localhost", "127.0.0.1"].includes(location.hostname)) {
  $("problems").textContent = "Fix in tiles.js:\n" + problems.join("\n"); $("problems").hidden = false;
}

document.documentElement.style.setProperty("--ratio", GRID.cols / GRID.rows);
wall.style.gridTemplate = `repeat(${GRID.rows},minmax(0,1fr))/repeat(${GRID.cols},minmax(0,1fr))`;
wall.style.aspectRatio = `${GRID.cols}/${GRID.rows}`;
const totalTiles = GRID.cols * GRID.rows;
$("splashSub").textContent = `${totalTiles} tiles · one wall`;
$("menuSub").textContent = `${totalTiles} tiles · ${money(PRICE)}–${money(CENTER_PRICE)} SOL each`;

/* taskbar and start menu */
const menu = $("menu"), clock = $("clock"), start = $("start"), taskbar = document.querySelector(".taskbar");
const syncTaskbar = () => document.documentElement.style.setProperty("--taskbar-h", taskbar.getBoundingClientRect().height.toFixed(2) + "px");
syncTaskbar();
addEventListener("resize", syncTaskbar);
if ("ResizeObserver" in window) new ResizeObserver(syncTaskbar).observe(taskbar);
function setMenu(open) {
  menu.hidden = !open;
  start.setAttribute("aria-expanded", String(open));
}
start.onclick = () => setMenu(menu.hidden);
document.addEventListener("click", e => { if (!e.target.closest("#menu") && !e.target.closest("#start")) setMenu(false); });
menu.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
addEventListener("keydown", e => { if (e.key === "Escape") { setMenu(false); location.hash = ""; } });
const tick = () => clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
tick(); setInterval(tick, 10000);

/* tiles switch on and off one by one */
function power(mode, delay = 0) {
  const list = [...document.querySelectorAll(".tile")];
  const step = mode === "off" ? 1 : 2;
  list.forEach(t => { t.classList.remove("boot", "off"); t.style.animationDelay = ""; });
  void wall.offsetWidth;
  list.forEach((t, i) => { t.style.animationDelay = `${delay + i * step}ms`; t.classList.add(mode); });
}
function setPower(on) {
  off = !on;
  location.hash = ""; setMenu(false);
  wall.classList.toggle("wall-off", off);
  $("view").classList.toggle("wall-off", off);
  $("shutLabel").textContent = on ? "Shut down" : "Turn wall on";
  $("shutSub").textContent = on ? "Power off the wall" : "Bring the wall back";
  select(null);
  power(on ? "boot" : "off");
}
$("shut").onclick = () => setPower(off);
$("power").onclick = () => setPower(true);
$("splash").onclick = e => { e.currentTarget.remove(); if (!off) power("boot", 0); };
power("boot", 1200);

/* zoom: phones open zoomed in; desktop gets buttons, Ctrl+wheel and drag-to-pan */
const view = $("view"), sheet = $("sheet"), hint = $("hint"), lens = document.querySelector(".lens");
const narrow = matchMedia("(max-width: 900px)"), phone = matchMedia("(max-width: 600px)");
const MIN_ZOOM = 1, MAX_ZOOM = 3, PHONE_ZOOM = 2.2, ZOOM_STEPS = [1, 1.25, 1.5, 1.8, 2.2, 2.6, 3];
let zoom = 1, pinch = null, lastPinch = 0, drag = null, lastDrag = 0;
function setZoom(z, fx = .5, fy = .5) {
  zoom = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 1000) / 1000;
  sheet.style.width = zoom * 100 + "%";
  view.scrollLeft = fx * sheet.offsetWidth - view.clientWidth / 2;
  view.scrollTop = fy * sheet.offsetHeight - view.clientHeight / 2;
  const fit = zoom <= 1.001;
  $("wide").setAttribute("aria-pressed", String(fit));
  $("near").setAttribute("aria-pressed", String(!fit));
  $("near").disabled = zoom >= MAX_ZOOM - .001;
  $("far").disabled = fit;
  $("zoomPct").textContent = Math.round(zoom * 100) + "%";
  lens.classList.toggle("zoomed", !fit);
  hint.textContent = narrow.matches
    ? (fit ? "Tap the wall to zoom" : "Drag to pan · pinch to zoom")
    : (fit ? "Ctrl + scroll to zoom" : "Drag to pan · Ctrl + scroll to zoom");
}
const defaultZoom = () => phone.matches ? PHONE_ZOOM : 1;
const center = () => {
  const w = sheet.offsetWidth || 1, h = sheet.offsetHeight || 1;
  return [(view.scrollLeft + view.clientWidth / 2) / w, (view.scrollTop + view.clientHeight / 2) / h];
};
$("wide").onclick = () => setZoom(1, .5, .5);
$("near").onclick = () => { const [fx, fy] = center(); setZoom(ZOOM_STEPS.find(s => s > zoom + .01) ?? MAX_ZOOM, fx, fy); };
$("far").onclick = () => { const [fx, fy] = center(); setZoom([...ZOOM_STEPS].reverse().find(s => s < zoom - .01) ?? MIN_ZOOM, fx, fy); };
narrow.addEventListener("change", () => setZoom(defaultZoom()));
phone.addEventListener("change", () => { if (narrow.matches) setZoom(defaultZoom()); });

const touchDist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
view.addEventListener("touchstart", e => {
  if (off || !narrow.matches || e.touches.length !== 2) return;
  const [a, b] = e.touches, r = sheet.getBoundingClientRect();
  const midX = (a.clientX + b.clientX) / 2, midY = (a.clientY + b.clientY) / 2;
  pinch = { d: touchDist(a, b), z: zoom, fx: (midX - r.left) / r.width, fy: (midY - r.top) / r.height };
  e.preventDefault();
}, { passive: false });
view.addEventListener("touchmove", e => {
  if (!pinch || e.touches.length !== 2) return;
  e.preventDefault();
  const [a, b] = e.touches;
  setZoom(pinch.z * touchDist(a, b) / pinch.d, pinch.fx, pinch.fy);
}, { passive: false });
const endPinch = e => {
  if (!pinch || e.touches.length >= 2) return;
  pinch = null; lastPinch = performance.now();
};
view.addEventListener("touchend", endPinch);
view.addEventListener("touchcancel", endPinch);

/* mouse drag pans while zoomed; a real drag does not click a tile */
view.addEventListener("pointerdown", e => {
  if (e.pointerType !== "mouse" || e.button !== 0 || zoom <= 1.001) return;
  drag = { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop, id: e.pointerId, moved: false };
});
view.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) <= 4) return;
    drag.moved = true; view.setPointerCapture(e.pointerId); view.classList.add("grabbing");
  }
  view.scrollLeft = drag.left - dx; view.scrollTop = drag.top - dy;
  e.preventDefault();
});
const endDrag = e => {
  if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
  if (drag.moved) { lastDrag = performance.now(); view.classList.remove("grabbing"); }
  drag = null;
};
view.addEventListener("pointerup", endDrag);
view.addEventListener("pointercancel", endDrag);

/* Ctrl + wheel (or trackpad pinch) zooms on desktop */
view.addEventListener("wheel", e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  if (off) return;
  const r = sheet.getBoundingClientRect();
  const fx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const fy = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  setZoom(zoom * Math.exp(-e.deltaY * .0015), fx, fy);
}, { passive: false });

view.addEventListener("click", e => {
  if (performance.now() - lastPinch < 350 || performance.now() - lastDrag < 150) { e.stopPropagation(); e.preventDefault(); return; }
  if (!off && (!narrow.matches || zoom > 1.001)) return;
  e.stopPropagation(); setMenu(false);
  if (off) return setPower(true);
  const r = sheet.getBoundingClientRect();
  setZoom(3, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
}, true);

setZoom(defaultZoom());
