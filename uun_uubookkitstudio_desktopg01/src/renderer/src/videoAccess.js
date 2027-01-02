// The access to the services of videos (uuMediaStreamingService): each wants a token of its own. When the user is signed in, the app asks
// for it by itself, as for a book (the sign-in passes in the browser); once per service and run, so a cancelled one never comes back alone.
const asked = new Map(); // base -> the sign-in the app started by itself: resolves to null, or to the message why it failed

/**
 * The first service of `bases` without a token, or null: { base, error }. `auto`: try the sign-in (never in the hidden windows that
 * draw pages for the agent). `onWait(base)` is called when a sign-in starts or is waited for.
 */
export async function videoAccess(bases, call, { auto = true, onWait = () => {}, memory = asked } = {}) {
  const has = (base) => call("video:access", base).catch(() => false);
  for (const base of bases) {
    if (await has(base)) continue;
    let error = null;
    if (auto && (memory.has(base) || (await call("account:status").catch(() => null))?.signedIn)) {
      if (!memory.has(base)) memory.set(base, call("video:signIn", base).then(() => null, (e) => e?.message ?? String(e)));
      onWait(base);
      error = await memory.get(base);
      if (await has(base)) continue;
    }
    return { base, error };
  }
  return null;
}
