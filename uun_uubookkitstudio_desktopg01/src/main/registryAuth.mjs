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

/** The base URI of the registry when `url` is a command of its catalogue, else null. */
export function catalogueBase(url) {
  return CATALOGUE.test(String(url)) ? String(url).match(REGISTRY)[0] : null;
}

/**
 * Adds `Authorization: Bearer …` to the catalogue commands of the registry the window calls. `tokenFor(baseUri)` gives a token (or
 * { access }) and never opens a window; without one the request goes unchanged (the catalogue then stays empty, as before).
 */
export function authorizeRegistryCatalogue(session, tokenFor) {
  session.webRequest.onBeforeSendHeaders({ urls: ["https://uuapp.plus4u.net/uu-applibraryregistry-maing01/*", "https://player.vimeo.com/*"] }, (details, callback) => {
    const headers = details.requestHeaders ?? {};
    const video = videoHeaders(details.url, headers);
    if (video) return callback({ requestHeaders: video });
    const base = catalogueBase(details.url);
    if (!base || Object.keys(headers).some((k) => k.toLowerCase() === "authorization")) return callback({});
    Promise.resolve(tokenFor(base)).then(
      (t) => { const token = typeof t === "string" ? t : t?.access; callback(token ? { requestHeaders: { ...headers, Authorization: `Bearer ${token}` } } : {}); },
      () => callback({}),
    );
  });
}
