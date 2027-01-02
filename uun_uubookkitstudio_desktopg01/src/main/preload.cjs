// The bridge of the window: window.studio.call(channel, ...args) → data (throws on { ok: false }), and events.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

const CHANNELS = new Set([
  "annotations:list", "annotations:add", "annotations:update", "annotations:reply", "annotations:editMessage", "annotations:remove", "annotations:reviewed", "annotations:pageStates", "annotations:setLabel", "annotations:accept",
  "app:info", "app:meta", "app:menuContext",
  "setup:claude", "setup:claudeInstallPlugins", "setup:claudeCheckUpdates", "setup:claudeUpdatePlugins", "setup:claudeLogin", "setup:codex", "setup:codexEnsurePlugins", "setup:codebaseCheck", "setup:codebaseTrust", "setup:codebaseKey", "setup:codebaseStoreKey",
  "help:docs", "help:openUrl", "update:check", "update:state", "update:install", "update:later", "update:open", "app:setLang", "theme:set",
  "account:status", "account:login", "account:logout", "account:cancelLogin", "account:reopenLogin", "account:photo", "video:access", "video:signIn", "people:find", "people:photo",
  "projects:list", "projects:order", "projects:reveal", "projects:peek", "projects:create", "projects:logo", "projects:removeInfo", "projects:remove", "logo:design", "logo:set", "logo:pickPicture", "logo:removePicture", "logo:generatePicture", "logo:import", "logo:save", "logo:upload",
  "book:open", "book:rights", "book:page", "book:refs", "book:dictionary", "book:pull", "publish:prepare", "publish:takeTheirs", "publish:replan", "publish:run", "publish:unpublish", "comments:plan", "comments:send", "translation:status", "translation:compare", "translation:markDone", "translation:copyToBook", "glossary:list", "glossary:set", "assets:pickFile", "assets:addPath", "assets:generate", "imagegen:status", "imagegen:save", "imagegen:clearKey", "book:mutate", "book:undo", "book:redo", "book:history", "book:entities", "book:pictures",
  "uu5:check", "journal:list", "journal:groupEntry", "journal:revert", "snapshots:list",
  "agent:models", "agent:available", "agent:limits", "agent:chats", "agent:newChat", "agent:switchChat", "agent:deleteChat", "agent:plans", "agent:saveEntries", "agent:send", "agent:stop",
  "chat:saveImages", "chat:readImage",
  "sources:list", "sources:addFiles", "sources:addPaths", "sources:read", "sources:refresh", "sources:addLink", "sources:preview", "sources:remove", "sources:open", "sources:figures", "notes:get", "notes:set", "notes:clear", "notes:import", "personas:get", "personas:set", "share:state", "share:upload", "share:download", "share:dismiss", "changes:packState", "changes:packUpload", "changes:packPlan", "changes:packTake", "changes:packDismiss", "theme:logoSource", "style:fromBook", "style:profile", "style:setRule", "style:setAllowed", "style:setPageModel", "style:setPageApart", "facts:list", "facts:remove", "consistency:report", "consistency:unifyLook", "look:list", "look:fromLink", "look:fromProject", "templates:list", "templates:get", "templates:fromLink", "templates:fromPage", "templates:rename", "templates:setNote", "logo:models", "logo:modelCourses", "logo:modelBooks", "logo:modelAddBook", "logo:modelAddPicture", "logo:modelPick", "logo:modelAddCourse", "logo:modelUpdate", "logo:modelRemove", "logo:modelApply", "templates:remove",
  "rules:get", "rules:set", "rules:add", "rules:update", "rules:export", "rules:importRead", "rules:importApply",
]);
const EVENTS = new Set(["auth:signing", "auth:browser", "account:changed", "pull:progress", "publish:progress", "book:changed", "menu:action", "agent:event", "agent:availability", "sources:changed", "sources:progress", "rules:changed", "journal:changed", "annotations:changed", "setup:progress", "update:event", "logo:changed", "notes:changed", "templates:changed", "logo:models", "style:changed", "facts:changed"]);

contextBridge.exposeInMainWorld("studio", {
  async call(channel, ...args) {
    if (!CHANNELS.has(channel)) throw new Error(`Unknown channel: ${channel}`);
    const r = await ipcRenderer.invoke(channel, ...args);
    if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
    return r.data;
  },
  /** The path of a file dropped into the window (Electron no longer puts it on File). */
  pathOf(file) { try { return webUtils.getPathForFile(file) || null; } catch { return null; } },
  on(event, fn) {
    if (!EVENTS.has(event)) throw new Error(`Unknown event: ${event}`);
    const h = (_e, payload) => fn(payload);
    ipcRenderer.on(event, h);
    return () => ipcRenderer.removeListener(event, h);
  },
});

// the page knows the platform (the reader leaves room for the window buttons of macOS)
window.addEventListener("DOMContentLoaded", () => { document.documentElement.dataset.platform = process.platform; });
