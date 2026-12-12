/* global localStorage, matchMedia, document */
/* Parser-blocking, same-origin theme initialisation before the first painted frame. Keep in sync with src/theme.ts. */
(function () {
  var preference = "system";
  try {
    var stored = localStorage.getItem("do-proto.folio.theme");
    if (stored === "light" || stored === "dark" || stored === "system") preference = stored;
  } catch { /* Storage is optional. */ }
  var systemDark = false;
  try { systemDark = matchMedia("(prefers-color-scheme: dark)").matches; } catch { /* Light fallback. */ }
  document.documentElement.dataset.theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
})();
