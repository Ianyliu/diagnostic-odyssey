/* Working Plan prototype: parser-blocking, same-origin theme initialisation before first paint.
 * External (not inline) so it runs under the production Content-Security-Policy (script-src 'self'). */
(function () {
  var stored = null;
  try { stored = localStorage.getItem("working-plan.theme"); } catch (error) { /* storage is optional */ }
  var dark = false;
  try { dark = matchMedia("(prefers-color-scheme: dark)").matches; } catch (error) { /* light fallback */ }
  var theme = stored === "light" || stored === "dark" ? stored : (dark ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
})();
