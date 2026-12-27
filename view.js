/* Shows one note, picked by the address: notes.jeffnet.blog/abc123 or notes.jeffnet.blog/#abc123.
   There is no list of notes anywhere on this site. The writing is turned into a page by md.js. */
(function () {
  var app = document.getElementById("app");

  function noteId() {
    var fromHash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    var fromPath = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, ""));

    if (fromPath === "index" || fromPath === "404" || fromPath === "edit") { fromPath = ""; }

    // notes.jeffnet.blog/abc123#heading: the address is the path, and the part after # is a heading.
    return (fromPath || fromHash).replace(/[^a-zA-Z0-9_-]/g, "");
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
        if (link.hasAttribute("data-lazy")) { link.textContent = (parseNote(text).meta.title || "Untitled") + (link.getAttribute("data-heading") ? " \u203a " + link.getAttribute("data-heading") : ""); }
      }).catch(function () {
        var span = document.createElement("span");

        span.className = "wiki-missing";
        span.title = "This note does not exist";
        span.textContent = link.textContent;
        link.replaceWith(span);
      });
    });
  }

  var blogPosts = null;

  // The blog's posts, for ![[post:address]] and titles of post links.
  function loadPosts() {
    if (!blogPosts) {
      blogPosts = fetch(BLOG_SITE + "posts.js").then(function (r) { return r.ok ? r.text() : ""; }).then(function (text) {
        try { return text ? (new Function(text + "\n;return posts;"))() : []; } catch (error) { return []; }
      }).catch(function () { return []; });
    }

    return blogPosts;
  }

  function lazyPostTitles() {
    var links = app.querySelectorAll("a[data-lazy-post]");

    if (!links.length) { return; }

    loadPosts().then(function (list) {
      Array.prototype.forEach.call(links, function (link) {
        var post = list.filter(function (p) { return p.slug === link.getAttribute("data-lazy-post"); })[0];

        if (post && post.title) { link.textContent = post.title; }
      });
    });
  }

  // ![[...]]: fetch the other note (or the blog post), take the heading's part if asked, and draw it here.
  // An article is never drawn inside itself, and nesting stops after three levels.
  function hydrateEmbeds(root, chain) {
    Array.prototype.forEach.call(root.querySelectorAll(".embed-pending"), function (box) {
      var key = box.getAttribute("data-embed"), heading = box.getAttribute("data-heading") || "";
      var kind = key.split(":")[0], id = key.slice(kind.length + 1);
      var path = (box.getAttribute("data-chain") || "") ? box.getAttribute("data-chain").split(",") : chain;

      box.classList.remove("embed-pending");
      box.removeAttribute("data-chain");

      if (path.indexOf(key) !== -1 || path.length > 3) {
        box.classList.add("embed-loop");
        box.insertAdjacentHTML("beforeend", '<p class="embed-note">Already shown above, so it isn\'t repeated here.</p>');
        return;
      }

      function draw(title, text) {
        var head = box.querySelector(".embed-head a");

        if (head && title) { head.textContent = title + (heading ? " \u203a " + heading : ""); }

        if (heading) { text = markdownSection(text, heading); }

        if (text === null) { box.insertAdjacentHTML("beforeend", '<p class="embed-note">There is no heading called \u201c' + esc(heading) + "\u201d.</p>"); return; }

        var inner = document.createElement("div");

        inner.className = "embed-body";
        inner.innerHTML = markdown(text, false, { prefix: "e" + path.length + "-" + id + "-" });
        box.appendChild(inner);

        Array.prototype.forEach.call(inner.querySelectorAll(".embed-pending"), function (nested) { nested.setAttribute("data-chain", path.concat(key).join(",")); });
        hydrateEmbeds(inner, path.concat(key));
      }

      if (kind === "post") {
        loadPosts().then(function (list) {
          var post = list.filter(function (p) { return p.slug === id; })[0];

          if (post) { draw(post.title, post.body || ""); } else { box.insertAdjacentHTML("beforeend", '<p class="embed-note">This post could not be found.</p>'); }
        });
        return;
      }

      fetch("/n/" + id + ".md").then(function (r) {
        if (!r.ok) { throw new Error("missing"); }

        return r.text();
      }).then(function (text) {
        var note = parseNote(text);

        draw(note.meta.title || "Untitled", note.body);
      }).catch(function () { box.insertAdjacentHTML("beforeend", '<p class="embed-note">This note could not be loaded.</p>'); });
    });
  }

  function jumpToHeading() {
    var hash = decodeURIComponent(location.hash.replace(/^#/, ""));

    if (hash && location.pathname.replace(/^\/+|\/+$/g, "") && document.getElementById(hash)) {
      document.getElementById(hash).scrollIntoView({ block: "start" });
    }
  }

  var shown = "";

  function show() {
    var id = noteId();

    // Same note, only the #heading changed: just scroll.
    if (id && id === shown) { jumpToHeading(); return; }

    shown = id;

    if (!id) { message("Notes here are shared by link."); return; }

    fetch("/n/" + id + ".md", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) { throw new Error("missing"); }
      return r.text();
    }).then(function (text) {
      var note = parseNote(text);

      document.title = note.meta.title || "Untitled";
      app.innerHTML = noteHtml({ title: note.meta.title, date: note.meta.date, time: note.meta.time, body: note.body });
      linkedNotes();
      lazyPostTitles();
      hydrateEmbeds(app, ["note:" + id]);
      setTimeout(jumpToHeading, 300);
    }).catch(function () { message("This note does not exist, or the link is wrong."); });
  }

  // [[#Heading]]: scroll inside the note without changing the address.
  document.addEventListener("click", function (event) {
    var link = event.target.closest ? event.target.closest("a[data-jump]") : null;

    if (!link) { return; }

    var target = document.getElementById(link.getAttribute("data-jump"));

    if (target) { event.preventDefault(); target.scrollIntoView({ block: "start", behavior: "smooth" }); }
  });

  window.addEventListener("hashchange", show);
  show();
})();
