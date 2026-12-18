// A hint on hover for small marks inside a row that has its own title (the tree of pages): `data-hint="…"` on the mark.
// Native tooltips of an element inside a draggable button of the tree do not show reliably; this one is drawn by the window,
// fixed to the viewport, so the scrolling tree does not clip it. One element for the whole window, delegated listeners.
let tip = null, on = null;

function place(el) {
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  let left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  let top = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = r.top - h - 6;
  tip.style.left = `${Math.round(left)}px`; tip.style.top = `${Math.round(top)}px`;
}
function show(el) {
  const text = el.getAttribute("data-hint");
  if (!text) return hide();
  on = el; tip.textContent = text; tip.hidden = false; place(el);
}
function hide() { on = null; if (tip) tip.hidden = true; }

/** Starts the hints once (main.jsx). */
export function installHoverHints(doc = globalThis.document) {
  if (!doc || tip) return;
  tip = doc.createElement("div");
  tip.id = "hoverhint"; tip.setAttribute("role", "tooltip"); tip.hidden = true;
  doc.body.appendChild(tip);
  doc.addEventListener("mouseover", (e) => { const el = e.target?.closest?.("[data-hint]"); if (el !== on) (el ? show(el) : hide()); }, true);
  for (const ev of ["scroll", "mousedown", "dragstart", "keydown"]) doc.addEventListener(ev, hide, true);
  doc.addEventListener("mouseleave", hide);
}
