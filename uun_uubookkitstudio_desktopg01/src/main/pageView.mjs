// A picture of a page of the book as uuBookKit shows it over the whole screen (page_view of the agent): the window of the app opened
// hidden with #shot (PageShot.jsx draws the page alone, its content at most 1152 px wide as .uu-bookkit-page of uuBookKit), left to
// settle (its pictures loaded, its height still), then captured screen by screen: one tall picture would be scaled down for the model
// until its text and the sizes of its pictures could not be read.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const timed = (p, ms, what) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(what)), ms); p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); }); });

/** The width of the screen the page is drawn on: a desktop window of uuBookKit without its menu, the page at its widest. */
export const SHOT_WIDTH = 1280;
/** One screen of the page (CSS px); the pictures go out at most `out` px wide. */
export const SHOT_HEIGHT = 900;

/** The tops of the screens of a page `height` px high, `screen` px each: the first `max` from `from`. → { tops, total } */
export function screensOf(height, { screen = SHOT_HEIGHT, from = 0, max = 4 } = {}) {
  const total = Math.max(1, Math.ceil(height / screen));
  const tops = [];
  for (let i = from; i < Math.min(total, from + max); i++) tops.push(Math.min(i * screen, Math.max(0, height - screen)));
  return { tops, total };
}

/**
 * Pictures of the page `page` of the book `dir`: → { screens: [{ index, top, jpeg: Buffer }], total, height, width }.
 * `from` = the first screen (0-based), `max` = how many screens at most.
 */
export async function capturePageView(BrowserWindow, { origin, preload, dir, page, lang = null, from = 0, max = 4, width = SHOT_WIDTH, screen = SHOT_HEIGHT, out = 1280 }) {
  const w = new BrowserWindow({ show: false, width, height: screen, useContentSize: true, paintWhenInitiallyHidden: true, webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, offscreen: false } });
  try {
    w.webContents.setAudioMuted(true);
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    await timed(w.loadURL(`${origin}/index.html#shot=${encodeURIComponent(JSON.stringify({ dir, page, lang }))}`), 30000, "the page did not load");
    const js = (code) => w.webContents.executeJavaScript(code, true);
    // drawn: the data of the page, then its components and pictures (the uu5 loader brings them one by one) until the height is still
    const start = Date.now();
    let state = "loading";
    while (Date.now() - start < 30000) {
      state = await js("document.body.dataset.shot || 'loading'");
      if (state !== "loading") break;
      await wait(200);
    }
    if (state === "error") throw new Error(await js("document.querySelector('.shot-err')?.textContent || 'the page could not be drawn'"));
    if (state !== "ready") throw new Error("the page was not drawn in 30 s");
    let last = -1, still = 0;
    while (Date.now() - start < 45000 && still < 3) {
      await wait(400);
      const h = await js("(() => { const busy = [...document.images].some((i) => !i.complete); return busy ? -1 : document.documentElement.scrollHeight; })()");
      still = h > 0 && h === last ? still + 1 : 0;
      last = h;
    }
    const height = Math.max(screen, await js("document.documentElement.scrollHeight"));
    const { tops, total } = screensOf(height, { screen, from, max });
    const screens = [];
    for (const [i, top] of tops.entries()) {
      await js(`window.scrollTo(0, ${top}); 0`);
      await wait(250);
      const img = await timed(w.webContents.capturePage(), 12000, "the page could not be captured");
      if (img.isEmpty()) continue;
      const { width: iw } = img.getSize();
      screens.push({ index: from + i, top, jpeg: (iw > out ? img.resize({ width: out }) : img).toJPEG(82) });
    }
    return { screens, total, height, width };
  } finally { if (!w.isDestroyed()) w.destroy(); }
}
