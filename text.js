"use strict";
// Display words for the player-facing text. The code only has placeholders such as {{counter}}; i18n.js fills them in on their way to the screen (page and canvas).
// To rename something on screen, change it here. Case/plural: m0 = "missile", m0T = "Missile", m0U = "MISSILE" (add "s" after the placeholder for the plural).
(function (root) {
  const TXT = {
    counter: "SAM", lrcounter: "LR SAM", h1: "ASM", m1: "SSM", c1: "CIWS",
    m0: "missile", m0T: "Missile", m0U: "MISSILE",
    hu: "helicopter", huT: "Helicopter", huU: "HELICOPTER"
  };
  const TX = s => (typeof s === "string" && s.indexOf("{{") >= 0) ? s.replace(/\{\{(\w+)\}\}/g, (a, k) => TXT.hasOwnProperty(k) ? TXT[k] : a) : s;
  const api = { TXT, TX };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GameText = api;
})(typeof self !== "undefined" ? self : this);
