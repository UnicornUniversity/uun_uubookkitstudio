import React from "react";
import { useState, useEffect, useCallback, useRef, BackgroundProvider, AppBackgroundProvider } from "uu5g05";
import { announceUiLang } from "@uun/uustudio-ui/i18n.js";
import { useTheme } from "@uun/uustudio-ui/useTheme.js";
import { ToastProvider } from "@uun/uustudio-ui/ui.jsx";
import SignInWait from "@uun/uustudio-ui/SignInWait.jsx";
import { call, on, useMenuAction } from "./api.js";
import Dashboard from "./Dashboard.jsx";
import BookScreen from "./BookScreen.jsx";

export default function App() {
  const theme = useTheme();
  const [account, setAccount] = useState(null);
  const [project, setProject] = useState(null); // { dir, name, autoPull? }
  useEffect(() => { announceUiLang(); }, []);
  useMenuAction((id) => { if (id === "project:close") setProject(null); }, useRef, useEffect);

  const loadAccount = useCallback(() => call("account:status").then(setAccount, () => setAccount({ signedIn: false })), []);
  useEffect(() => {
    loadAccount();
    const off = on("account:changed", loadAccount);
    addEventListener("focus", loadAccount);
    return () => { off(); removeEventListener("focus", loadAccount); };
  }, [loadAccount]);

  const shared = { account, onAccountChange: loadAccount };
  const bg = theme.theme === "dark" ? "dark" : "light";
  return (
    <AppBackgroundProvider background={bg}>
    <BackgroundProvider background={bg}>
      <ToastProvider>
        <SignInWait />
        {project ? <BookScreen key={project.dir} {...shared} project={project} onBack={() => setProject(null)} /> : <Dashboard {...shared} onOpen={setProject} />}
      </ToastProvider>
    </BackgroundProvider>
    </AppBackgroundProvider>
  );
}
