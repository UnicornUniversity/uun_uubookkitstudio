# 1. Začínáme

## Co potřebujete

- **Mac** (podporované sestavení je pro macOS; verze pro Windows a Linux vznikají také, ale nejsou ověřené).
- **Claude Code** a účet Claude, případně **Codex** a účet ChatGPT. Aplikace nemá vlastního agenta: řídí *váš* Claude Code nebo Codex a spotřebovává vaše předplatné. Bez agenta aplikace funguje dál, jen se skryje, co agenta potřebuje.
- **Pluginy** pro agenta: `uu5bricks` (povinný; obsah knihy je uu5string s uu5 Bricks) a z marketplace `uu-business-products-mp` plugin `uubookkit` (povinný; obsah a přílohy knih uuBookKit). Doporučené jsou `uu5-development` a z téhož marketplace `uu-uubml-diagram` a `uumanagementkit` (diagramy uuBml a čtení dokumentů uuManagementKit). Instalace pluginů potřebuje přístup k uuCodebase přes SSH.
- **Účet Plus4U** s přístupem ke knize v uuBookKit (stažení a publikace knihy, materiály z Plus4U). Co v knize smíte, určují vaše role v uuBookKit (viz [Obrazovka knihy](03-book-screen.md)).
- Volitelně **API klíč OpenAI nebo Google (Gemini)** pro generování obrázků (viz [Nastavení a aktualizace](12-settings-and-updates.md)).

## Instalace

1. Stáhněte `uuBookKit-Studio-<verze>-arm64.dmg` z [posledního vydání](https://github.com/UnicornUniversity/uun_uubookkitstudio/releases/latest) a přetáhněte **uuBookKit Studio** do složky **Aplikace**.
2. Sestavení **nejsou notarizovaná Applem**, proto macOS staženou kopii zablokuje. Jednou otevřete **Terminál** a spusťte:

   ```bash
   xattr -dr com.apple.quarantine "/Applications/uuBookKit Studio.app"
   ```

3. Spusťte aplikaci ze složky Aplikace.

Další aktualizace se instalují z aplikace samy (viz [Nastavení a aktualizace](12-settings-and-updates.md)) a tento krok už nepotřebují.

## První spuštění

Po spuštění uvidíte přehled **Knihy** (zatím prázdný). Než začnete, zkontrolujte agenta:

1. Otevřete **Nastavení…** (⌘,) a v části **AI agenti** u **Claude Code a pluginy** klikněte na **Otevřít**.
2. Dialog ukáže, zda je Claude Code nainstalovaný a přihlášený a které pluginy chybějí:
   - není nainstalovaný: dialog ukáže příkaz pro instalaci (`curl -fsSL https://claude.ai/install.sh | bash`); po instalaci aplikaci spusťte znovu,
   - není přihlášený: **Přihlásit** otevře přihlášení v prohlížeči,
   - chybějí pluginy: **Nainstalovat pluginy**.
3. **Zkontrolovat aktualizace** zjistí novější verze pluginů a **Aktualizovat** je nainstaluje. Pluginy se nikdy neaktualizují potichu.

Používáte-li i Codex, stejný dialog najdete u **Codex a pluginy**; **Nainstalovat / aktualizovat pluginy** nainstaluje stejné pluginy do Codexu. Codex se přihlašuje příkazem `codex login` v Terminálu.

## Přihlášení do Plus4U

Vpravo nahoře je **tlačítko účtu**. Bez přihlášení ukazuje ikonu osoby; kliknutím (**Přihlásit do Plus4U**) se přihlásíte. Přihlášený účet ukazuje fotografii nebo iniciály a v nabídce jméno, uuIdentity a **Odhlásit se z Plus4U**. Když přihlášení vyprší (např. po spánku počítače), tlačítko to ukáže a jedním kliknutím se přihlásíte znovu.

Přihlášení se otevře ve vašem **webovém prohlížeči**. Pokud jste v něm do Plus4U už přihlášení, projde bez psaní a prohlížeč jen ukáže *Přihlášeno do Plus4U*; záložku můžete zavřít. Jinak se přihlaste v prohlížeči (máte-li zapnuté MFA, potvrďte ho), aplikace pak pokračuje sama. Mezitím nahoře v aplikaci svítí lišta, že přihlášení čeká v prohlížeči: **Otevřít znovu** otevře stránku znovu (když jste záložku zavřeli), **Zrušit** přihlášení ukončí. Po přihlášení si aplikace přihlášení obnovuje sama. Odhlášení v aplikaci vás neodhlásí z Plus4U v prohlížeči.

Bez přihlášení můžete s už staženou knihou pracovat offline; pro stažení a publikaci se přihlásit musíte.

Videa ze služby uuMediaStreaming potřebují vlastní přihlášení. Aplikace si o něj řekne sama při prvním zobrazení videa (v prohlížeči většinou projde bez psaní). Když ho zrušíte, zůstane nad videem tlačítko **Přihlásit a zobrazit video**.

## Další kroky

1. [Přidejte knihu](02-linking-books.md) z uuBookKit, rovnou se stáhne.
2. Rozhlédněte se po [obrazovce knihy](03-book-screen.md).
3. Napište agentovi, co má udělat ([Agent](05-agent.md)), nebo upravujte sami ([Úpravy obsahu](04-editing-content.md)).

Při prvním spuštění se sama otevře **úvodní prohlídka**: několik karet o tom, co aplikace umí (kniha v počítači, strom a obsah, agent, vzhled, revize, překlad, spolupráce). Šipkami → a ← listujete, **Přeskočit** nebo Esc ji zavře. Kdykoli ji znovu spustíte v menu **Nápověda → Úvodní prohlídka…**. Když nová verze aplikace přidá do prohlídky nové karty, otevře se sama ještě jednou.

## Příručka v aplikaci

Tuto příručku otevřete z **Nápověda → Uživatelská příručka…** (⇧⌘/). Vlevo jsou kapitoly (otevřená ukazuje své oddíly) a pole **Hledat v nápovědě** (⌘F do něj skočí): napište několik slov a zobrazí se oddíly, které je obsahují; Enter otevře první z nich a hledaná slova jsou zvýrazněná. Odkazy mezi kapitolami se otevírají ve stejném okně a **←** vrací zpět. **Esc** v poli hledání ho vymaže, jinak příručku zavře.

Na Macu příručku prohledáte i z pole hledání v menu **Nápověda**: vybraný oddíl se otevře přímo v příručce.
