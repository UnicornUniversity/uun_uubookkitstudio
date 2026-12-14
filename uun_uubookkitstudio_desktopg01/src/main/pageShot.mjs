// A picture of how a web page looks (a link among the materials), so the agent sees its layout, not only its text: the page opened in a
// hidden window of its own (a separate session: no sign-in of the app), the first screen captured as JPEG. As in uu5Mock Studio.
const timed = (p, ms) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error("timeout")), ms); p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); }); });

/** → a JPEG Buffer of the page `url` (https/http only), or null when it cannot be captured. */
export async function capturePageShot(BrowserWindow, url, { width = 1280, height = 1400, out = 1000, wait = 1500 } = {}) {
  if (!/^https?:\/\//i.test(String(url))) return null;
  const w = new BrowserWindow({ show: false, width, height, webPreferences: { partition: "page-shots", sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  try {
    w.webContents.setAudioMuted(true);
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    await timed(w.loadURL(url), 25000).catch(() => null); // a page still loading something is captured as it is
    await new Promise((r) => setTimeout(r, wait));
    const img = await timed(w.webContents.capturePage(), 12000);
    if (!img || img.isEmpty()) return null;
    const { width: iw } = img.getSize();
    return (iw > out ? img.resize({ width: out }) : img).toJPEG(78);
  } catch { return null; } finally { if (!w.isDestroyed()) w.destroy(); }
}
