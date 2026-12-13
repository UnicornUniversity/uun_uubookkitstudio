// What the author may do with a book: the profiles of uuBookKit (sys/uuAppWorkspace/load › sysData.profileData.uuIdentityProfileList).
// Authorities / Executives edit (and use the agent), Reviewers review (comments, marks; no edits of the content), Readers / TestReaders
// only read (the preview). Not known yet (never asked, offline before the first answer): as before, everything allowed.

/** → "author" | "reviewer" | "reader" | "none" | "unknown" */
export function roleOf(profiles) {
  if (!Array.isArray(profiles)) return "unknown";
  const p = new Set(profiles);
  if (p.has("Authorities") || p.has("Executives")) return "author";
  if (p.has("Reviewers")) return "reviewer";
  if (p.has("Readers") || p.has("TestReaders")) return "reader";
  return "none";
}

/** What a role allows: edit the content and publish it, review (comments, marks, send comments), the agent, only the preview. */
export function rightsOf(role) {
  const author = role === "author" || role === "unknown";
  const reviewer = author || role === "reviewer";
  return { role, edit: author, publish: author, agent: author, review: reviewer, readOnly: !reviewer };
}
