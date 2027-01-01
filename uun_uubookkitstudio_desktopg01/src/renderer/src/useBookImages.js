// The pictures of the book as blob URLs: the image bricks of uu5 load a src that is not http(s) through the uuApp client (and fail),
// a blob URL they show as it is (as in uuCourseKit Studio). The data come from app://studio/book-binary/… (the main process, cached)
// and app://studio/project-asset/… (a new picture of the project).
import { useState, useEffect, useMemo } from "uu5g05";
import { imagesToApp, imagesBack, plainImages, plainImagesBack } from "./display.js";

// the pictures of the book in uuBookKit and the new pictures of the project (assets/, until published): both need a blob URL
const APP = /app:\/\/studio\/(?:book-binary\/[\w-]+|project-asset\/[^/"'\\\s]+)\/[\w.-]+/g;
const cache = new Map(); // app url → Promise<blob url | null>
const load = (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null), () => null));
  return cache.get(url);
};

/**
 * `text` with the pictures of the book shown → { shown, back(text) }: `shown` has blob URLs (while they load, app:// ones), `back`
 * turns what an editor gives out into the text of the book again (the addresses of uuBookKit, the thumbnail and the older pictures
 * given only by their code as they were).
 */
export function useBookImages(text, img) {
  const app = useMemo(() => imagesToApp(plainImages(text, { baseUri: img?.baseUri, keep: true }), img), [text, img?.baseUri, img?.awid]);
  const urls = useMemo(() => [...new Set(app.match(APP) ?? [])], [app]);
  const [map, setMap] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all(urls.map((u) => load(u).then((b) => [u, b]))).then((pairs) => { if (live) setMap(Object.fromEntries(pairs.filter(([, b]) => b))); });
    return () => { live = false; };
  }, [urls.join("\n")]);
  return useMemo(() => {
    const blobs = Object.fromEntries(Object.entries(map).map(([u, b]) => [b, u]));
    // a thumbnail of uuBookKit is the same picture "&contentDisposition=attachment": shown as the picture, written back as it was
    const shown = app.replace(new RegExp(`(${APP.source})(&(?:amp;)?contentDisposition=\\w+)`, "g"), (_, u, cd) => `${map[u] ?? u}#cd=${encodeURIComponent(cd)}`).replace(APP, (u) => map[u] ?? u);
    const back = (t) => plainImagesBack(imagesBack(String(t ?? "").replace(/blob:app:\/\/studio\/[\w-]+(?:#cd=([^"\\\s]*))?/g, (b, cd) => {
      const u = blobs[b.replace(/#cd=.*$/, "")];
      return u ? u + (cd ? decodeURIComponent(cd) : "") : b;
    }), img));
    return { shown, back };
  }, [app, map, img?.baseUri, img?.awid]);
}
