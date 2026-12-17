// Pure helpers of Struktura → Minimalisticky (BookStructureView.jsx): which rows the list shows and where a dropped page goes.
// Rows are outline() rows: { code, indent, i (index), n (size of the subtree) }.

/**
 * Where a drop in the compact list puts a page: `where` = before | after | into the row `overI`; `open` = that row shows its subpages
 * (then "after" means its first subpage). → the args of movePage { code, to: { index, indent } }, or null (into itself, no change).
 */
export function listDropTarget(rows, dragI, overI, where, open = false) {
  const m = rows[dragI], t = rows[overI];
  if (!m || !t || (t.i >= m.i && t.i < m.i + m.n)) return null;
  const ti = t.indent ?? 0;
  let index, indent;
  if (where === "before") [index, indent] = [t.i, ti];
  else if (where === "into") [index, indent] = [t.i + t.n, ti + 1];
  else if (open && t.n > 1) [index, indent] = [t.i + 1, ti + 1];
  else [index, indent] = [t.i + t.n, ti];
  if (indent > 5) return null;
  if (m.i < index) index -= m.n; // positions are counted without the moved subtree
  if (index === m.i && indent === (m.indent ?? 0)) return null;
  return { code: m.code, to: { index, indent } };
}

/** The rows the compact list shows: a row under a closed page is left out. */
export function shownRows(rows, open) {
  const out = [];
  let shutAt = null; // the indent of the closed page whose subpages are skipped
  for (const r of rows) {
    const d = r.indent ?? 0;
    if (shutAt != null && d > shutAt) continue;
    shutAt = r.n > 1 && !open.has(r.code) ? d : null;
    out.push(r);
  }
  return out;
}
