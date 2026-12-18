import "./studioUi.jsx"; // the settings of the shared window (@uun/uustudio-ui) before anything reads them
import React from "react";
import { Utils, AppBackgroundProvider, BackgroundProvider } from "uu5g05";
import App from "./App.jsx";
import { installHoverHints } from "./hoverHint.js";
import PageShot, { shotRequest } from "./PageShot.jsx";

// #shot={dir,page,lang}: a hidden window drawing one page for the picture of the agent (page_view), not the app
const shot = shotRequest();
if (!shot) installHoverHints();
Utils.Dom.render(shot
  ? <AppBackgroundProvider background="light"><BackgroundProvider background="light"><PageShot {...shot} /></BackgroundProvider></AppBackgroundProvider>
  : <App />, document.getElementById("uu5"));
