/* Shows one note, picked by the address: notes.jeffnet.blog/abc123 or notes.jeffnet.blog/#abc123.
   There is no list of notes anywhere on this site. The writing is turned into a page by md.js. */
(function () {
  var app = document.getElementById("app");

  function noteId() {
    var fromHash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    var fromPath = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, ""));

    if (fromPath === "index" || fromPath === "404" || fromPath === "edit") { fromPath = ""; }

    return (fromHash || fromPath).replace(/[^a-zA-Z0-9_-]/g, "");
  }

  function message(text) {
    app.innerHTML = '<p class="empty">' + esc(text) + "</p>";
    document.title = "Notes";
  }

  // Links to other notes ([[...]]): fill in the title of each one, and mark the ones that do not exist.
  function linkedNotes() {
    Array.prototype.forEach.call(app.querySelectorAll("a[data-note]"), function (link) {
      var id = link.getAttribute("data-note");

      fetch("/n/" + id + ".md").then(function (r) {
        if (!r.ok) { throw new Error("missing"); }
        return r.text();
      }).then(function (text) {
        if (link.hasAttribute("data-lazy")) { link.textContent = parseNote(text).meta.title || "Untitled"; }
      }).catch(function () {
        var span = document.createElement("span");

        span.className = "wiki-missing";
        span.title = "This note does not exist";
        span.textContent = link.textContent;
        link.replaceWith(span);
      });
    });
  }

  function show() {
    var id = noteId();

    if (!id) { message("Notes here are shared by link."); return; }

    fetch("/n/" + id + ".md", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) { throw new Error("missing"); }
      return r.text();
    }).then(function (text) {
      var note = parseNote(text);

      document.title = note.meta.title || "Untitled";
      app.innerHTML = noteHtml({ title: note.meta.title, date: note.meta.date, time: note.meta.time, body: note.body });
      linkedNotes();
    }).catch(function () { message("This note does not exist, or the link is wrong."); });
  }

  window.addEventListener("hashchange", show);
  show();
})();
