// What Settings… sets up once for the whole app (as in uuCourseKit Studio): Claude Code and its plugins, Codex and its plugins, the
// access to uuCodebase where the plugins live. Picture generation is in api.mjs (imagegen:*). The logic is in the shared core.
import { claudeEnv, codexEnv, codexPlugins, codebaseAccess, loadPrerequisites, marketplaceGroups } from "@uun/uustudio-core";

/** `userDataDir`, `auth` (Plus4U, for storing the SSH key in uuCodebase), `emit(event, payload)`. */
export function createSetup({ userDataDir, auth = null, emit = () => {} }) {
  claudeEnv.configure({ userDataDir });
  const progress = (kind) => (s) => emit("setup:progress", { kind, ...s });
  return {
    "setup:claude": (refresh) => claudeEnv.getStatus({ refresh: Boolean(refresh) }),
    "setup:claudeInstallPlugins": async () => { await claudeEnv.findClaude({}); return claudeEnv.installPlugins({ onStep: progress("claude") }); },
    "setup:claudeCheckUpdates": async () => { await claudeEnv.findClaude({}); return claudeEnv.checkPluginUpdates({ refreshCatalog: true }); },
    "setup:claudeUpdatePlugins": async (ids) => { await claudeEnv.findClaude({}); return claudeEnv.updatePlugins(Array.isArray(ids) ? ids : [], { onStep: progress("claude") }); },
    "setup:claudeLogin": async () => { await claudeEnv.login({}); return claudeEnv.getStatus({ refresh: true }); },
    "setup:codex": async () => {
      const status = await codexEnv.codexStatus({ refresh: true });
      return { ...status, version: status.installed ? await codexEnv.codexVersion() : null, plugins: codexPlugins.codexPluginStates(loadPrerequisites({ userDataDir })) };
    },
    "setup:codexEnsurePlugins": async () => {
      const bin = await codexEnv.findCodex({ refresh: true });
      const r = await codexPlugins.ensureCodexPlugins({ bin, cfg: loadPrerequisites({ userDataDir }) });
      return { ...r, plugins: codexPlugins.codexPluginStates(loadPrerequisites({ userDataDir })) };
    },
    "setup:codebaseCheck": async () => {
      const sources = marketplaceGroups(loadPrerequisites({ userDataDir })).map((g) => g.marketplace.source);
      const { CODEBASE, gitInstallUrl } = codebaseAccess;
      return { ...(await codebaseAccess.checkCodebaseAccess({ sources })), platform: process.platform, links: { home: CODEBASE.home, guide: CODEBASE.guide, keyGuide: CODEBASE.keyGuide, gitGuide: CODEBASE.gitGuide, gitInstall: gitInstallUrl() }, fingerprint: CODEBASE.fingerprint };
    },
    "setup:codebaseTrust": () => codebaseAccess.trustCodebaseHost(),
    "setup:codebaseKey": ({ passphrase } = {}) => codebaseAccess.generateCodebaseKey({ passphrase }),
    "setup:codebaseStoreKey": async ({ publicKey } = {}) => {
      if (!auth) return { ok: false, message: "Plus4U sign-in is not available." };
      return codebaseAccess.storeCodebaseKey({ publicKey, token: async (base) => { const t = await auth.tokenFor(base, { interactive: true }); return typeof t === "string" ? t : t.access; } });
    },
  };
}
