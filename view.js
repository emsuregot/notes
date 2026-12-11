/* Shows one note, picked by the address: notes.jeffnet.blog/abc123 or notes.jeffnet.blog/#abc123.
   There is no list of notes anywhere on this site. */
(function () {
  var app = document.getElementById("app");

  function noteId() {
    var fromHash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    var fromPath = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, ""));

    if (fromPath === "index" || fromPath === "404" || fromPath === "edit") { fromPath = ""; }

    return (fromHash || fromPath).replace(/[^a-zA-Z0-9_-]/g, "");
  }

  function parse(text) {
    var meta = {};
    var body = text.replace(/\r\n?/g, "\n");
    var m = body.match(/^---\n([\s\S]*?)\n---\n?/);

    if (m) {
      m[1].split("\n").forEach(function (line) {
        var kv = line.match(/^(\w+):\s*(.*)$/);

        if (kv) { meta[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1"); }
      });
      body = body.slice(m[0].length);
    }

    return { meta: meta, body: body };
  }

  function when(date, time) {
    var d = new Date(date + "T00:00:00");

    if (!date || isNaN(d.getTime())) { return ""; }

    var text = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

    if (/^\d{1,2}:\d{2}$/.test(time || "")) {
      var t = new Date(date + "T" + time.padStart(5, "0") + ":00");

      if (!isNaN(t.getTime())) { text += ", " + t.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }); }
    }

    return text;
  }

  function message(text) {
    app.innerHTML = '<p class="empty">' + esc(text) + "</p>";
    document.title = "Notes";
  }

  function show() {
    var id = noteId();

    if (!id) { message("Notes here are shared by link."); return; }

    fetch("/n/" + id + ".md", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) { throw new Error("missing"); }
      return r.text();
    }).then(function (text) {
      var note = parse(text);
      var title = note.meta.title || "Untitled";
      var stamp = when(note.meta.date, note.meta.time);

      document.title = title;
      app.innerHTML = "<h1>" + esc(title) + "</h1>" + (stamp ? '<p class="meta">' + esc(stamp) + "</p>" : '<p class="meta"></p>') + markdown(note.body);
    }).catch(function () { message("This note does not exist, or the link is wrong."); });
  }

  window.addEventListener("hashchange", show);
  show();
})();
