// The catalogue of components Ecc offers to insert into a section (catalogue/load of uuAppLibraryRegistry) is given only to a signed-in
// user. The window has no Plus4U session of its own (the main process holds the tokens), so the main process adds its token to that
// one command of the registry; every other request of the window goes as it is.

const REGISTRY = /^https:\/\/uuapp\.plus4u\.net\/uu-applibraryregistry-maing01\/[0-9a-f]{32}/;
const CATALOGUE = new RegExp(`${REGISTRY.source}/catalogue/`);

/** The base URI of the registry when `url` is a command of its catalogue, else null. */
export function catalogueBase(url) {
  return CATALOGUE.test(String(url)) ? String(url).match(REGISTRY)[0] : null;
}

/**
 * Adds `Authorization: Bearer …` to the catalogue commands of the registry the window calls. `tokenFor(baseUri)` gives a token (or
 * { access }) and never opens a window; without one the request goes unchanged (the catalogue then stays empty, as before).
 */
export function authorizeRegistryCatalogue(session, tokenFor) {
  session.webRequest.onBeforeSendHeaders({ urls: ["https://uuapp.plus4u.net/uu-applibraryregistry-maing01/*"] }, (details, callback) => {
    const base = catalogueBase(details.url);
    const headers = details.requestHeaders ?? {};
    if (!base || Object.keys(headers).some((k) => k.toLowerCase() === "authorization")) return callback({});
    Promise.resolve(tokenFor(base)).then(
      (t) => { const token = typeof t === "string" ? t : t?.access; callback(token ? { requestHeaders: { ...headers, Authorization: `Bearer ${token}` } } : {}); },
      () => callback({}),
    );
  });
}
