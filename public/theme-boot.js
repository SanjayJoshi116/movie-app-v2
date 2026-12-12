/*
 * First-paint theme (system-theme). Runs before the app's bundle, as a plain
 * same-origin script because the CSP forbids inline ones. Restates the rules
 * of src/utils/documentTheme.ts in ES5 (themeBoot.test.ts keeps them equal):
 * the stored "cinedb_theme" value (JSON) is "dark", "light" or "system";
 * anything else, or nothing, is "system", which follows the device.
 */
(function () {
  try {
    var pref = "system";
    try {
      var raw = window.localStorage.getItem("cinedb_theme");
      if (raw !== null) {
        var value = JSON.parse(raw);
        if (value === "dark" || value === "light" || value === "system") pref = value;
      }
    } catch (e) {
      pref = "system";
    }
    var light = false;
    if (pref === "light") {
      light = true;
    } else if (pref === "system" && typeof window.matchMedia === "function") {
      light = window.matchMedia("(prefers-color-scheme: light)").matches === true;
    }
    var theme = light ? "light" : "dark";
    var html = document.documentElement;
    html.className = (html.className.replace(/\btheme-(light|dark)\b/g, "") + " theme-" + theme).replace(/^\s+/, "");
    html.style.colorScheme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    // The light and dark configs' colorBgLayout (src/theme/antdTheme.ts).
    if (meta) meta.setAttribute("content", light ? "#f8f3e8" : "#0d0f1a");
  } catch (e) {
    // Never break the page: the app applies the theme again before it renders.
  }
})();
