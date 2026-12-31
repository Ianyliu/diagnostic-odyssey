
      (function () {
        var preference = "system";
        try {
          var stored = localStorage.getItem("diagnostic-odyssey.theme");
          if (stored === "light" || stored === "dark" || stored === "system") preference = stored;
        } catch (_) { /* Storage is optional. */ }
        var systemDark = false;
        try { systemDark = matchMedia("(prefers-color-scheme: dark)").matches; } catch (_) { /* Light fallback. */ }
        document.documentElement.dataset.theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
        document.documentElement.dataset.themePreference = preference;
      })();
    