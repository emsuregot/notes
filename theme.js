/* Light and dark mode for the notes. Defaults to Pergamon until you press the icon,
   then remembers your choice in this browser. Loaded in the head so the page doesn't flash. */
(function () {
  var root = document.documentElement;
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';

  function saved() {
    try { return localStorage.getItem("theme"); } catch (error) { return null; }
  }

  function isDark() {
    var set = root.getAttribute("data-theme");

    return set ? set === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  root.setAttribute("data-theme", saved() === "dark" ? "dark" : "light");

  document.addEventListener("DOMContentLoaded", function () {
    var button = document.createElement("button");

    button.type = "button";
    button.className = "theme-toggle";

    function paint() {
      button.innerHTML = isDark() ? SUN : MOON;
      button.setAttribute("aria-label", isDark() ? "Switch to light mode" : "Switch to dark mode");
      button.title = button.getAttribute("aria-label");
    }

    button.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";

      root.setAttribute("data-theme", next);

      try { localStorage.setItem("theme", next); } catch (error) {}

      paint();
    });

    paint();
    document.body.appendChild(button);
  });
})();
