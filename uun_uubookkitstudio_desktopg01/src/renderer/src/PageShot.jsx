// A page of the book as uuBookKit shows it over the whole screen, for a picture the agent looks at (page_view): the window of the
// app opened hidden with #shot={dir,page,lang}, the page drawn alone on white, its content at most as wide as in uuBookKit
// (.uu-bookkit-page { max-width: 1152px }), its name, perex and sections as the preview of the studio draws them. The main process
// waits until it settles (data-shot="ready" on the body, pictures loaded) and captures it screen by screen.
import React from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Shown } from "./PageView.jsx";
import { BookRefsProvider, BookRefsScope } from "./BookRefsUi.jsx";
import { hasText } from "./textBlocks.js";

/** The request in the address of the window: { dir, page, lang } or null. */
export function shotRequest(hash = location.hash) {
  const m = /^#shot=(.+)$/.exec(hash);
  if (!m) return null;
  try { const r = JSON.parse(decodeURIComponent(m[1])); return r?.dir && r?.page ? r : null; } catch { return null; }
}

export default function PageShot({ dir, page: code, lang: wanted }) {
  const [book, setBook] = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    document.documentElement.style.colorScheme = "light";
    document.body.dataset.shot = "loading";
    Promise.all([call("book:open", dir), call("book:page", dir, code)]).then(([b, d]) => { setBook(b); setData(d); }, (e) => setErr(String(e?.message ?? e)));
  }, [dir, code]);
  const lang = wanted || book?.book?.primaryLanguage || book?.book?.languages?.[0] || "cs";
  const fallback = book?.book?.primaryLanguage;
  const ref = book?.project?.book ?? {};
  const img = useMemo(() => ({ baseUri: ref.baseUri, awid: ref.awid }), [ref.baseUri, ref.awid]);
  useEffect(() => { if (err) document.body.dataset.shot = "error"; else if (data) document.body.dataset.shot = "ready"; }, [data, err]);

  if (err) return <div className="shot-err">{err}</div>;
  if (!book || !data) return null;
  const name = lsiText(data.page.name, lang) || lsiText(data.page.name, fallback) || code;
  return (
    <BookRefsProvider dir={dir} book={book} lang={lang} openPage={() => {}}>
      <BookRefsScope page={code}>
        <div className="shot-screen">
          <article className="shot-page bk-paper">
            <h1 className="shot-title">{name}</h1>
            {hasText(data.page.desc) && <div className="shot-perex"><Shown signIn={false} text={data.page.desc} img={img} lang={lang} fallback={fallback} /></div>}
            {data.sections.map((s) => <div key={s.code} className="shot-sec" data-section={s.code}><Shown signIn={false} text={s.content ?? ""} img={img} lang={lang} fallback={fallback} /></div>)}
          </article>
        </div>
      </BookRefsScope>
    </BookRefsProvider>
  );
}
