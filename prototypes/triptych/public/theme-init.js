/* global localStorage, matchMedia, document */
/* Sets the theme before first paint. Keep in sync with src/theme.ts. */
(function () {
  var preference = "system";
  try {
    var stored = localStorage.getItem("do-proto.triptych.theme");
    if (stored === "light" || stored === "dark" || stored === "system") preference = stored;
  } catch { /* Storage is optional. */ }
  var dark = false;
  try { dark = matchMedia("(prefers-color-scheme: dark)").matches; } catch { /* Light fallback. */ }
  document.documentElement.dataset.theme = preference === "system" ? (dark ? "dark" : "light") : preference;
})();
