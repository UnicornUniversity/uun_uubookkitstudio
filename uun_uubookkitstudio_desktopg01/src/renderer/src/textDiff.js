// Differences of two versions of a text (a conflict when publishing, a change pack of a colleague). Pure: the main tests use it too.

const WORDS = /(\s+)/;
// the source of uu5string: tags, attribute names and values and JSON keys become tokens of their own
const SOURCE = /(\s+|[<>{}[\]"'=,:;/\\]+)/;

/** A token diff (LCS) of two texts: [{ op: "=" | "-" | "+", text }]; "-" only in a, "+" only in b. The same start and end are not diffed. */
export function wordDiff(a, b, split = WORDS) {
  const A = a.split(split).filter(Boolean), B = b.split(split).filter(Boolean);
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let e = 0;
  while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
  const out = [];
  const add = (op, text) => { if (!text) return; const last = out.at(-1); if (last?.op === op) last.text += text; else out.push({ op, text }); };
  add("=", A.slice(0, s).join(""));
  const MA = A.slice(s, A.length - e), MB = B.slice(s, B.length - e), n = MA.length, m = MB.length;
  if (n * m > 4e6) { add("-", MA.join("")); add("+", MB.join("")); }
  else {
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = MA[i] === MB[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) { if (MA[i] === MB[j]) { add("=", MA[i]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) add("-", MA[i++]); else add("+", MB[j++]); }
    while (i < n) add("-", MA[i++]);
    while (j < m) add("+", MB[j++]);
  }
  add("=", A.slice(A.length - e).join(""));
  return out;
}

/** Long unchanged runs shortened to their ends around "…", so that a change in a long source is seen. */
export function compactDiff(parts, ctx = 80) {
  return parts.map((p, k) => {
    if (p.op !== "=" || p.text.length <= ctx * 2 + 20) return p;
    const head = k > 0 ? p.text.slice(0, ctx) : "", tail = k < parts.length - 1 ? p.text.slice(-ctx) : "";
    return { op: "=", text: `${head}${head ? " " : ""}…${tail ? " " : ""}${tail}` };
  });
}

/**
 * What to show of a conflict of a section: the words of the text when they differ; when the text is the same and only the uu5string
 * differs (an attribute of a component, a diagram, a picture), the changed places of the source.
 * @returns {{ mode: "text" | "source" | "same", parts: Array<{ op: string, text: string }> }}
 */
export function sectionDiff(textA, textB, sourceA, sourceB) {
  const text = wordDiff(textA ?? "", textB ?? "");
  if (text.some((p) => p.op !== "=")) return { mode: "text", parts: text };
  if ((sourceA ?? "") === (sourceB ?? "")) return { mode: "same", parts: [] };
  return { mode: "source", parts: compactDiff(wordDiff(sourceA ?? "", sourceB ?? "", SOURCE)) };
}
