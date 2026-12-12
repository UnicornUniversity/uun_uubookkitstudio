// Parses a uuBookKit address such as
//   https://uuapp.plus4u.net/uu-bookkit-maing01/<awid>/
//   https://uuapp.plus4u.net/uu-bookkit-maing01/<awid>/book/page?code=<pageCode>
// into { gateway, awid, baseUri, route, page }.
const PRODUCT_RE = /^uu-bookkit-maing\d+$/i;
// the awid may carry the territory before it: `78462435-a9265f297b4c4b17a18db8a4bdb26034`
const AWID_RE = /^(?:\d+-)?[0-9a-f]{32}$/i;
const PAGE_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function parseBookUri(input) {
  let url;
  try {
    url = new URL(String(input ?? "").trim());
  } catch {
    throw new Error("Not a valid URL.");
  }
  if (url.protocol !== "https:") throw new Error("The address must start with https://.");
  const parts = url.pathname.split("/").filter(Boolean);
  const i = parts.findIndex((p) => PRODUCT_RE.test(p));
  if (i < 0) throw new Error("The address is not a uuBookKit book (uu-bookkit-maing01).");
  const awid = parts[i + 1];
  if (!awid || !AWID_RE.test(awid)) throw new Error("The address has no valid book awid.");
  const route = parts.slice(i + 2).join("/") || null;
  const page = url.searchParams.get("code");
  return {
    gateway: url.origin,
    awid: awid.toLowerCase(),
    baseUri: `${url.origin}/${parts[i]}/${awid.toLowerCase()}`,
    route,
    page: page && PAGE_RE.test(page) ? page : null,
  };
}

/** The address of the book (its home) or of one of its pages. */
export function formatBookUri({ baseUri, page = null }) {
  if (!page) return `${baseUri}/`;
  const u = new URL(`${baseUri}/book/page`);
  u.searchParams.set("code", page);
  return u.toString();
}

/** The address of a binary of the book, as the uuBookKit editor writes it into Uu5ImagingBricks.Image src. */
export const binaryUri = (baseUri, code) => `${baseUri}/getBinaryData?code=${encodeURIComponent(code)}`;
