// The application menu as a plain template (Electron's Menu.buildFromTemplate input), as in uuCourseKit Studio, so it can be tested
// without Electron. Custom items only send an action id to the window, which owns the dialogs and the state; Edit cut/copy/paste
// and Window are standard roles.

/** `agents` false: no Claude Code or Codex can be used; `lang` "cs" | "en"; `projects` [{ dir, name }], `current` the dir of the open book or null, `send(actionId)`. */
export function buildMenuTemplate({ platform = process.platform, appName = "uuBookKit Studio", projects = [], current = null, isDev = false, lang = "cs", agents = true, send = () => {} }) {
  const L = (cs, en) => (lang === "en" ? en : cs);
  const mac = platform === "darwin";
  const has = Boolean(current);
  const item = (label, id, extra = {}) => ({ label, click: () => send(id), ...extra });
  const sep = { type: "separator" };
  const fileManager = mac ? "Finderu" : platform === "win32" ? "Průzkumníku" : "správci souborů";
  const fileManagerEn = mac ? "Finder" : platform === "win32" ? "Explorer" : "File Manager";

  const appMenu = {
    label: appName,
    submenu: [
      item(L(`O aplikaci ${appName}`, `About ${appName}`), "app:about"), item(L("Zkontrolovat aktualizace…", "Check for Updates…"), "update:check"), sep,
      item(L("Nastavení…", "Settings…"), "settings:open", { accelerator: "CmdOrCtrl+," }), sep,
      { role: "services", label: L("Služby", "Services") }, sep, { role: "hide", label: L(`Skrýt ${appName}`, `Hide ${appName}`) }, { role: "hideOthers", label: L("Skrýt ostatní", "Hide Others") }, { role: "unhide", label: L("Zobrazit vše", "Show All") }, sep,
      { role: "quit", label: L(`Ukončit ${appName}`, `Quit ${appName}`) },
    ],
  };

  const file = {
    label: L("Soubor", "File"),
    submenu: [
      item(L("Přidat knihu z uuBookKit…", "Add a Book from uuBookKit…"), "project:new", { accelerator: "CmdOrCtrl+N" }),
      {
        label: L("Otevřít knihu", "Open Book"),
        submenu: projects.length
          ? projects.map((p) => ({ label: p.name, type: "radio", checked: p.dir === current, click: () => send(`project:open:${p.dir}`) }))
          : [{ label: L("(zatím žádné knihy)", "(no books yet)"), enabled: false }],
      },
      item(L("Dashboard (všechny knihy)", "Dashboard"), "project:close", { accelerator: "Shift+CmdOrCtrl+D", enabled: has }),
      item(L("Zavřít knihu", "Close Book"), "project:close", { accelerator: "Shift+CmdOrCtrl+W", enabled: has }),
      sep,
      item(L(`Zobrazit knihu ve ${fileManager}`, `Show the Book in ${fileManagerEn}`), "project:reveal", { enabled: has }),
      item(L(`Zobrazit složku knih ve ${fileManager}`, `Show the Books Folder in ${fileManagerEn}`), "folder:reveal"),
      sep,
      ...(mac ? [] : [item(L("Nastavení…", "Settings…"), "settings:open", { accelerator: "CmdOrCtrl+," }), sep]),
      mac ? { role: "close", label: L("Zavřít okno", "Close Window") } : { role: "quit", label: L("Konec", "Quit") },
    ],
  };

  const edit = {
    label: L("Úpravy", "Edit"),
    // Undo / Redo: in a text field they undo the typing, elsewhere the last change of the book (the window decides); the shortcuts
    // are shown but not registered, so the editors still get ⌘Z themselves
    submenu: [item(L("Zpět", "Undo"), "edit:undo", { accelerator: "CmdOrCtrl+Z", registerAccelerator: false }), item(L("Znovu", "Redo"), "edit:redo", { accelerator: "Shift+CmdOrCtrl+Z", registerAccelerator: false }), sep, { role: "cut", label: L("Vyjmout", "Cut") }, { role: "copy", label: L("Kopírovat", "Copy") }, { role: "paste", label: L("Vložit", "Paste") }, { role: "pasteAndMatchStyle", label: L("Vložit bez formátování", "Paste and Match Style") }, { role: "selectAll", label: L("Vybrat vše", "Select All") }],
  };

  const book = {
    label: L("Kniha", "Book"),
    submenu: [
      item(L("Náhled a revize", "Preview and Review"), "book:preview", { accelerator: "Alt+CmdOrCtrl+V", enabled: has }),
      item(L("Přehled", "Overview"), "book:view:overview", { accelerator: "CmdOrCtrl+1", enabled: has }),
      item(L("Struktura", "Structure"), "book:view:structure", { accelerator: "CmdOrCtrl+2", enabled: has }),
      item(L("Materiály", "Materials"), "book:view:sources", { accelerator: "CmdOrCtrl+3", enabled: has }),
      item(L("Vzhled", "Look"), "book:view:graphics", { accelerator: "CmdOrCtrl+4", enabled: has }),
      item(L("Revize", "Review"), "book:view:review", { accelerator: "CmdOrCtrl+5", enabled: has }),
      item(L("Překlad", "Translation"), "book:view:translation", { accelerator: "CmdOrCtrl+6", enabled: has }),
      item(L("Stavy", "States"), "book:view:states", { accelerator: "CmdOrCtrl+7", enabled: has }),
      item(L("Historie", "History"), "book:view:history", { accelerator: "CmdOrCtrl+8", enabled: has }),
      sep,
      item(L("Stáhnout z uuBookKit", "Pull from uuBookKit"), "book:pull", { accelerator: "Shift+CmdOrCtrl+R", enabled: has }),
      item(L("Publikovat do uuBookKit…", "Publish to uuBookKit…"), "book:publish", { accelerator: "Shift+CmdOrCtrl+P", enabled: has }),
      item(L("Otevřít v uuBookKit", "Open in uuBookKit"), "book:openRemote", { enabled: has }),
      sep,
      item(L("Pravidla knihy…", "Book Rules…"), "book:view:rules", { accelerator: "Alt+CmdOrCtrl+R", enabled: has }),
      item(L("Pravidla pro všechny knihy…", "Rules for All Books…"), "rules:global"),
    ],
  };

  const chat = {
    label: "Agent",
    submenu: [
      item(L("Nová konverzace", "New Chat"), "chat:new", { accelerator: "Shift+CmdOrCtrl+N", enabled: has && agents }),
      item(L("Zobrazit / skrýt agenta", "Show / Hide Agent"), "chat:toggle", { accelerator: "Shift+CmdOrCtrl+L", enabled: has && agents }),
      item(L("Plány agenta…", "Agent Plans…"), "agent:plans", { accelerator: "Alt+CmdOrCtrl+P", enabled: has }),
    ],
  };

  const view = {
    label: L("Zobrazení", "View"),
    submenu: [
      { role: "resetZoom", label: L("Skutečná velikost", "Actual Size") }, { role: "zoomIn", label: L("Zvětšit", "Zoom In") }, { role: "zoomOut", label: L("Zmenšit", "Zoom Out") },
      ...(mac ? [] : [sep, { role: "togglefullscreen", label: L("Celá obrazovka", "Full Screen") }]),
      ...(isDev ? [sep, { role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }] : []),
    ],
  };

  const windowMenu = { label: L("Okno", "Window"), submenu: [{ role: "minimize", label: L("Minimalizovat", "Minimize") }, ...(mac ? [{ role: "zoom", label: L("Zvětšit okno", "Zoom") }, sep, { role: "front", label: L("Vše do popředí", "Bring All to Front") }] : [{ role: "close", label: L("Zavřít", "Close") }])] };
  const help = { label: L("Nápověda", "Help"), role: "help", submenu: [item(L("Uživatelská příručka…", "User Guide…"), "app:help", { accelerator: "CmdOrCtrl+Shift+/" }), item(L("Úvodní prohlídka…", "Welcome Tour…"), "app:tour"), sep, item(L("Zkontrolovat aktualizace…", "Check for Updates…"), "update:check"), ...(mac ? [] : [sep, item(L(`O aplikaci ${appName}`, `About ${appName}`), "app:about")])] };

  return [...(mac ? [appMenu] : []), file, edit, book, chat, view, windowMenu, help];
}
