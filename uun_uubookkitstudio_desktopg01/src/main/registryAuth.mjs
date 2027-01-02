// The catalogue of components Ecc offers to insert into a section (catalogue/load of uuAppLibraryRegistry) is given only to a signed-in
// user. The window has no Plus4U session of its own (the main process holds the tokens), so the main process adds its token to that
// one command of the registry; every other request of the window goes as it is.

const REGISTRY = /^https:\/\/uuapp\.plus4u\.net\/uu-applibraryregistry-maing01\/[0-9a-f]{32}/;
const CATALOGUE = new RegExp(`${REGISTRY.source}/catalogue/`);

// The videos of the books (UuContentKit.Multimedia.Vimeo) are often allowed by Vimeo only on plus4u.net (domain-level privacy): the
// player in the window gets the Referer of plus4u, as in the book on uuapp.plus4u.net. Electron keeps one onBeforeSendHeaders listener
// per session, so both live here.
const VIDEO = /^https:\/\/player\.vimeo\.com\//;
export const PLUS4U_REFERER = "https://uuapp.plus4u.net/uu-bookkit-maing01/"; // the bare origin "https://uuapp.plus4u.net/" Vimeo refuses

/** The headers of a request of the Vimeo player with the Referer of plus4u, else null. */
export function videoHeaders(url, headers = {}) {
  if (!VIDEO.test(String(url))) return null;
  const out = Object.fromEntries(Object.entries(headers).filter(([k]) => k.toLowerCase() !== "referer"));
  return { ...out, Referer: PLUS4U_REFERER };
}

// The videos of uuMediaStreamingService (UuMss.Bricks.StreamDetail) are called by the window itself: the gateway of the service refuses
// the origin of the window ("Resource not accessible from app://studio") and its commands want a signed-in user. The requests go out
// with the origin of plus4u and, for the commands (stream/load, stream/createAccessKey), the token of the main process; the answers
// come back allowed for the origin of the window (allowStreamOrigin).
const STREAM = /^https:\/\/uuapp\.plus4u\.net\/uu-mediastreamingservice-[a-z0-9]+\/[0-9a-f]{32}(?=\/|$)/;
const STREAM_COMMAND = new RegExp(`${STREAM.source}/stream/`);
// the data of a video (playlist, segments) are in uuAppBinaryStore, opened by the access key in their address: no token there
const STREAM_DATA = /^https:\/\/uuapp\.plus4u\.net\/uu-appbinarystore-[a-z0-9]+\/[0-9a-f]{32}\/binary\/getData\?(?:[^#]*&)?accessKey=/;
export const PLUS4U_ORIGIN = "https://uuapp.plus4u.net";
export const STREAM_URLS = ["https://uuapp.plus4u.net/uu-mediastreamingservice-*/*", "https://uuapp.plus4u.net/uu-appbinarystore-*/*"];

/** The base URI of uuMediaStreamingService when `url` is a request to it, else null. */
export function streamBase(url) {
  return String(url).match(STREAM)?.[0] ?? null;
}
/** Whether `url` is a request of a video: to its service or for its data. */
const isStream = (url) => Boolean(streamBase(url)) || STREAM_DATA.test(String(url));
/** Whether `url` is a command of the service that needs the token (the data of a video go with their access key). */
export const isStreamCommand = (url) => STREAM_COMMAND.test(String(url));

/** The headers of a request of a video with the origin of plus4u (only a request that has an origin), else null. */
export function streamHeaders(url, headers = {}) {
  if (!isStream(url)) return null;
  return Object.fromEntries(Object.entries(headers).map(([k, v]) => (k.toLowerCase() === "origin" ? [k, PLUS4U_ORIGIN] : [k, v])));
}

/** The headers of an answer to a request of a video allowed for `origin` (the window), else null. */
export function streamResponseHeaders(url, headers = {}, origin) {
  if (!isStream(url) || !origin) return null;
  const out = Object.fromEntries(Object.entries(headers).filter(([k]) => !/^access-control-allow-(origin|credentials)$/i.test(k)));
  return { ...out, "access-control-allow-origin": [origin], "access-control-allow-credentials": ["true"] };
}

/** The answers of uuMediaStreamingService may be read by the window at `origin` (Electron keeps one onHeadersReceived listener per session). */
export function allowStreamOrigin(session, origin) {
  session.webRequest.onHeadersReceived({ urls: STREAM_URLS }, (details, callback) => {
    const responseHeaders = streamResponseHeaders(details.url, details.responseHeaders ?? {}, origin);
    callback(responseHeaders ? { responseHeaders } : {});
  });
}

/** The base URI of the registry when `url` is a command of its catalogue, else null. */
export function catalogueBase(url) {
  return CATALOGUE.test(String(url)) ? String(url).match(REGISTRY)[0] : null;
}

/**
 * Adds `Authorization: Bearer …` to the catalogue commands of the registry and to the commands of uuMediaStreamingService the window calls. `tokenFor(baseUri)` gives a token (or
 * { access }) and never opens a window; without one the request goes unchanged (the catalogue then stays empty, as before).
 */
export function authorizeRegistryCatalogue(session, tokenFor) {
  session.webRequest.onBeforeSendHeaders({ urls: ["https://uuapp.plus4u.net/uu-applibraryregistry-maing01/*", "https://player.vimeo.com/*", ...STREAM_URLS] }, (details, callback) => {
    const sent = details.requestHeaders ?? {};
    const video = videoHeaders(details.url, sent);
    if (video) return callback({ requestHeaders: video });
    const stream = streamHeaders(details.url, sent);
    const headers = stream ?? sent;
    const base = stream ? (isStreamCommand(details.url) ? streamBase(details.url) : null) : catalogueBase(details.url);
    const plain = () => callback(stream ? { requestHeaders: stream } : {});
    if (!base || Object.keys(headers).some((k) => k.toLowerCase() === "authorization")) return plain();
    Promise.resolve(tokenFor(base)).then(
      (t) => { const token = typeof t === "string" ? t : t?.access; if (token) callback({ requestHeaders: { ...headers, Authorization: `Bearer ${token}` } }); else plain(); },
      (e) => { if (process.env.STUDIO_DEBUG) console.warn(`[token] none for ${base}: ${e?.message}${e?.cause ? ` (${e.cause.message})` : ""}`); plain(); },
    );
  });
}
