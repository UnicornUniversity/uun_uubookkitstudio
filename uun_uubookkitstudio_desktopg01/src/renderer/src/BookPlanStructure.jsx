// The plan of a book for the shared plan canvas (PlanCanvas.jsx of @uun/uustudio-ui): the proposed tree of pages, each with what the
// plan does with it, its goal, the outline of its sections and its materials — for reading (with comments for a revision) or editing.
import React from "react";
import { useState } from "uu5g05";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { PLAN_CHANGE_LABEL, planAnchor as anchor, PlanComment, PlanCommentBtn as CommentBtn } from "@uun/uustudio-ui/PlanCanvas.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { updateNode, removeNode, moveNode, addChild, indentNode, planComments, countPlan } from "./bookPlan.js";

const CHANGE_LABEL = { ...PLAN_CHANGE_LABEL, move: t("přesunout", "move") };
const UNTITLED = t("(bez názvu)", "(untitled)");

function Page({ node, path, len, plan, edit, onChange, can }) {
  const [open, setOpen] = useState(false);
  const set = (patch) => onChange(updateNode(plan, path, patch));
  const i = path.at(-1);
  return (
    <div className={`pl-node bk-pl l${Math.min(path.length - 1, 2)}${node.change ? ` c-${node.change}` : ""}`} id={anchor(path)}>
      <div className="pl-row">
        {edit ? <input className="pl-name" value={node.name} onChange={(e) => set({ name: e.target.value })} aria-label={t("Název stránky", "Page name")} /> : <span className="pl-name">{node.name || UNTITLED}</span>}
        {edit ? (
          <select className={`pl-change c-${node.change ?? "keep"}`} value={node.change ?? "keep"} onChange={(e) => set({ change: e.target.value === "keep" ? undefined : e.target.value })} aria-label={t("Co plán udělá", "What the plan does")}>
            {Object.entries(CHANGE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : node.change ? <span className={`pl-chip c-${node.change}`}>{CHANGE_LABEL[node.change]}</span> : null}
        {node.sources?.length > 0 && <span className="pl-chip" title={node.sources.join(", ")}>{t(`podklady: ${node.sources.length}`, `materials: ${node.sources.length}`)}</span>}
        {!edit && can && <CommentBtn on={Boolean(node.comment)} onClick={() => setOpen(true)} />}
        {edit && (
          <span className="pl-tools">
            <button type="button" className="secondary sm pl-add" title={t("Přidat podstránku", "Add a subpage")} onClick={() => onChange(addChild(plan, path))}><Ico name="plus" />{t("podstránka", "subpage")}</button>
            <button type="button" className="icon" title={t("Odsadit pod předchozí", "Indent under the previous one")} disabled={i === 0} onClick={() => onChange(indentNode(plan, path, 1))}>→</button>
            <button type="button" className="icon" title={t("Vysunout o úroveň výš", "Outdent")} disabled={path.length < 2} onClick={() => onChange(indentNode(plan, path, -1))}>←</button>
            <button type="button" className="icon" title={t("Nahoru", "Move up")} disabled={i === 0} onClick={() => onChange(moveNode(plan, path, -1))}>↑</button>
            <button type="button" className="icon" title={t("Dolů", "Move down")} disabled={i >= len - 1} onClick={() => onChange(moveNode(plan, path, 1))}>↓</button>
            <button type="button" className="icon" title={t("Odebrat", "Remove")} onClick={() => onChange(removeNode(plan, path))}><Ico name="cross" /></button>
          </span>
        )}
      </div>
      {edit
        ? <input className="pl-goal" value={node.goal ?? ""} placeholder={t("Cíl stránky: co se čtenář dozví", "Goal of the page: what the reader learns")} onChange={(e) => set({ goal: e.target.value })} />
        : node.goal ? <div className="pl-goal mute">{node.goal}</div> : null}
      {edit
        ? <textarea className="field bk-pl-secs" rows={Math.max(2, node.sections.length + 1)} placeholder={t("Sekce, jedna na řádek (název — poznámka)", "Sections, one per line (title — note)")}
            value={node.sections.map((s) => (s.note ? `${s.title} — ${s.note}` : s.title)).join("\n")}
            onChange={(e) => set({ sections: e.target.value.split("\n").map((l) => { const [title, ...n] = l.split(" — "); return { title: title.trim(), ...(n.length ? { note: n.join(" — ").trim() } : {}) }; }).filter((s) => s.title || e.target.value.endsWith("\n")) })} />
        : node.sections.length > 0 && <ol className="bk-pl-secs">{node.sections.map((s, k) => <li key={k}>{s.title}{s.note && <span className="mute"> — {s.note}</span>}</li>)}</ol>}
      <PlanComment node={node} path={path} plan={plan} onChange={onChange} open={open} setOpen={setOpen} can={can && !edit} updateNode={updateNode} />
      {node.children.length > 0 && <div className="pl-kids">{node.children.map((c, k) => <Page key={k} node={c} path={[...path, k]} len={node.children.length} plan={plan} edit={edit} onChange={onChange} can={can} />)}</div>}
    </div>
  );
}

function Structure({ plan, edit, onChange, can }) {
  return (
    <div className="pl-tree bk-pl-tree">
      {plan.pages.length === 0 && <p className="mute">{t("Plán nemá žádné stránky.", "The plan has no pages.")}</p>}
      {plan.pages.map((p, i) => <Page key={i} node={p} path={[i]} len={plan.pages.length} plan={plan} edit={edit} onChange={onChange} can={can} />)}
      {edit && <button type="button" className="secondary sm pl-add" onClick={() => onChange(addChild(plan, []))}><Ico name="plus" />{t("Stránka", "Page")}</button>}
    </div>
  );
}

/** "5 stránek (3 nové, 1 upravená) · 14 sekcí". */
export const planCounts = (plan) => {
  if (!plan) return "";
  const c = countPlan(plan);
  const parts = [c.add && t(`${c.add} nových`, `${c.add} new`), c.modify && t(`${c.modify} upravených`, `${c.modify} modified`), c.remove && t(`${c.remove} k odebrání`, `${c.remove} to remove`)].filter(Boolean);
  return [t(`${c.pages} stránek`, `${c.pages} pages`) + (parts.length ? ` (${parts.join(", ")})` : ""), c.sections ? t(`${c.sections} sekcí`, `${c.sections} sections`) : null].filter(Boolean).join(" · ");
};

const toc = (plan) => plan.pages.map((p, i) => ({ path: [i], num: i + 1, label: p.name || UNTITLED, items: p.children.map((c, k) => ({ path: [i, k], label: c.name || UNTITLED, count: c.children.length || null })) }));

/** The `model` of PlanCanvas for a book. */
export const bookPlanModel = { Structure, counts: planCounts, comments: planComments, toc, texts: { editHint: ["Upravujete plán: názvy stránek, sekce, pořadí, odsazení. Změny se pošlou agentovi se schválením.", "You are editing the plan: page names, sections, order, depth. The changes go to the agent with the approval."] } };
