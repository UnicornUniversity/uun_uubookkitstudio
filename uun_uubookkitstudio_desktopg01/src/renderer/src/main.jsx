import "./studioUi.jsx"; // the settings of the shared window (@uun/uustudio-ui) before anything reads them
import React from "react";
import { Utils } from "uu5g05";
import App from "./App.jsx";

Utils.Dom.render(<App />, document.getElementById("uu5"));
