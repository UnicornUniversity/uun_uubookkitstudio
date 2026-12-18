import React from "react";
import { useState, useEffect, useCallback, useRef, BackgroundProvider, AppBackgroundProvider } from "uu5g05";
import { announceUiLang } from "@uun/uustudio-ui/i18n.js";
import { refreshAgents } from "@uun/uustudio-ui/agentAvailability.js";
import { checkNow } from "@uun/uustudio-ui/UpdateStrips.jsx";
import SettingsDialog from "@uun/uustudio-ui/SettingsDialog.jsx";
import { appEvent } from "@uun/uustudio-ui/config.js";
import About from "./About.jsx";
import { useTheme } from "@uun/uustudio-ui/useTheme.js";
import { ToastProvider, useToast } from "@uun/uustudio-ui/ui.jsx";
import SignInWait from "@uun/uustudio-ui/SignInWait.jsx";
import { call, on, useMenuAction } from "./api.js";
import Dashboard from "./Dashboard.jsx";
import BookScreen from "./BookScreen.jsx";
import RulesDialog from "./RulesDialog.jsx";
import HelpDialog from "@uun/uustudio-ui/HelpDialog.jsx";
import Tour, { tourSeen } from "@uun/uustudio-ui/Tour.jsx";
import { TOUR_CARDS, TOUR_VERSION } from "./tourCards.jsx";

/** "Check for Updates…" of the menu: asks GitHub and tells the result (inside the toast provider). */
function MenuUpdateCheck() {
  const toast = useToast();
  useMenuAction(async (id) => { if (id === "update:check") await checkNow(toast); }, useRef, useEffect);
  return null;
}

export default function App() {
  const theme = useTheme();
  const [account, setAccount] = useState(null);
  const [project, setProject] = useState(null); // { dir, name, autoPull? }
  const [settings, setSettings] = useState(false);
  const [about, setAbout] = useState(false);
  const [globalRules, setGlobalRules] = useState(false); // the rules of all books, from the menu with no book open
  const [createRequest, setCreateRequest] = useState(0); // "Add a book from uuBookKit…" from the menu
  const [help, setHelp] = useState(null); // { at?, search? } — Help → User Guide…
  const [tour, setTour] = useState(false); // the welcome tour: by itself on the first run, then from Help → Welcome Tour…
  useEffect(() => { if (!tourSeen(TOUR_VERSION)) { const id = setTimeout(() => setTour(true), 600); return () => clearTimeout(id); } }, []);
  useEffect(() => { announceUiLang(); refreshAgents(); }, []);
  // "Settings…" from a note that an agent is missing (NoAgentNote in ui.jsx)
  useEffect(() => { const open = () => setSettings(true); const ev = appEvent("settings"); addEventListener(ev, open); return () => removeEventListener(ev, open); }, []);
  useEffect(() => { call("app:menuContext", project?.dir ?? null).catch(() => {}); }, [project?.dir]);
  useMenuAction(async (id) => {
    if (id === "settings:open") setSettings(true);
    else if (id === "app:about") setAbout(true);
    else if (id === "app:help") { setTour(false); setHelp({}); }
    else if (id === "app:tour") { setHelp(null); setTour(true); }
    // a Help Topic picked in the search field of the macOS Help menu (helpSearch of @uun/uustudio-core)
    else if (id.startsWith("help:open:")) { const [file, anchor = ""] = id.slice("help:open:".length).split("#"); setTour(false); setHelp({ at: { file, anchor }, n: Date.now() }); }
    else if (id.startsWith("help:search:")) { setTour(false); setHelp({ search: id.slice("help:search:".length), n: Date.now() }); }
    else if (id === "project:close") setProject(null);
    else if (id === "rules:global" && !project) setGlobalRules(true);
    else if (id === "project:new") { setProject(null); setCreateRequest((n) => n + 1); }
    else if (id.startsWith("project:open:")) {
      const dir = id.slice("project:open:".length);
      const p = (await call("projects:list").catch(() => [])).find((x) => x.dir === dir);
      if (p) setProject(p);
    }
  }, useRef, useEffect);

  const loadAccount = useCallback(() => call("account:status").then(setAccount, () => setAccount({ signedIn: false })), []);
  useEffect(() => {
    loadAccount();
    const off = on("account:changed", loadAccount);
    addEventListener("focus", loadAccount);
    return () => { off(); removeEventListener("focus", loadAccount); };
  }, [loadAccount]);

  const shared = { account, onAccountChange: loadAccount, onSettings: () => setSettings(true) };
  const bg = theme.theme === "dark" ? "dark" : "light";
  return (
    <AppBackgroundProvider background={bg}>
    <BackgroundProvider background={bg}>
      <ToastProvider>
        <MenuUpdateCheck />
        <SignInWait />
        {project ? <BookScreen key={project.dir} {...shared} project={project} onBack={() => setProject(null)} onOpenProject={(p) => setProject({ dir: p.dir, name: p.name })} onNewProject={() => { setProject(null); setCreateRequest((n) => n + 1); }} /> : <Dashboard {...shared} onOpen={setProject} createRequest={createRequest} />}
        {settings && <SettingsDialog theme={theme} onClose={() => { setSettings(false); refreshAgents(); }} />}
        {help && <HelpDialog key={help.n ?? 0} at={help.at} search={help.search} onClose={() => setHelp(null)} />}
        {tour && <Tour cards={TOUR_CARDS} version={TOUR_VERSION} onClose={() => setTour(false)} />}
        {about && <About onClose={() => setAbout(false)} />}
        {globalRules && !project && <RulesDialog dir={null} onClose={() => setGlobalRules(false)} />}
      </ToastProvider>
    </BackgroundProvider>
    </AppBackgroundProvider>
  );
}
