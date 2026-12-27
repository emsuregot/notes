/* The notes site.
  notes.jeffnet.blog/            the index: some writing, then folders, then the notes in them, and a graph.
  notes.jeffnet.blog/abc123      one note (also notes.jeffnet.blog/#abc123), with the notes it connects to.
  Only notes put in a folder are listed. A note with no folder is still reachable by its link. */
(function () {
var app = document.getElementById("app");
var BLOG = "https://jeffnet.blog/";

function noteId() {
var fromHash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));

if (/^folder-/.test(fromHash)) { fromHash = ""; }
var fromPath = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, ""));

if (fromPath === "index" || fromPath === "404" || fromPath === "edit") { fromPath = ""; }

    // On /abc123 the id comes from the address; a #something there is only a jump to a heading.
    return (fromPath || fromHash).replace(/[^a-zA-Z0-9_-]/g, "");
}

function message(text) {
app.innerHTML = '<p class="empty">' + esc(text) + "</p>";
document.title = "Notes";
}

function getText(url) {
return fetch(url, { cache: "no-cache" }).then(function (r) {
if (!r.ok) { throw new Error("missing"); }
return r.text();
});
}

function getIndex() {
return getText("/notes.json").then(function (text) {
var data = JSON.parse(text);

return Array.isArray(data.notes) ? data.notes : [];
}).catch(function () { return []; });
}

function slugOf(text) {
return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "folder";
}

function stamp(note) { return String(note.date || "") ; }

function openGraphLink(node) {
if (!node.url) { return; }

if (node.url.charAt(0) === "#") {
var box = document.getElementById(node.url.slice(1));

if (box) {
box.open = true;
box.scrollIntoView({ behavior: "smooth", block: "start" });
}

return;
}

if (/^https?:/i.test(node.url)) { window.open(node.url, "_blank", "noopener"); } else { location.href = node.url; }
}

function addGraph(holder, title, hint, nodes, edges, height) {
var section = document.createElement("section");

section.className = "note-graph";
section.innerHTML = "<h2>" + esc(title) + "</h2>" + (hint ? '<p class="pg-note">' + esc(hint) + "</p>" : "") + '<canvas class="pg-canvas"></canvas>';
holder.appendChild(section);

var canvas = section.querySelector("canvas");

if (height) { canvas.style.height = height + "px"; }

createGraph({ canvas: canvas, zoomWithKey: true, open: openGraphLink }).setData({ nodes: nodes, edges: edges });
}

/* ---------- The index ---------- */

function showHome() {
document.title = "Notes";
document.body.classList.remove("has-side");

Promise.all([getText("/index.md").catch(function () { return ""; }), getIndex()]).then(function (got) {
var intro = got[0].trim();
var notes = got[1];
var html = "";

if (intro) {
html += (/^#\s/.test(intro) ? "" : "<h1>Notes</h1>") + markdown(intro);
} else if (notes.length) {
html += "<h1>Notes</h1>";
}

if (!intro && !notes.length) { message("Notes here are shared by link."); return; }

var folders = {};

notes.forEach(function (note) { (folders[note.folder] = folders[note.folder] || []).push(note); });

var names = Object.keys(folders).sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });

html += '<div class="folders">' + names.map(function (name) {
var list = folders[name].slice().sort(function (a, b) { return stamp(b) < stamp(a) ? -1 : stamp(b) > stamp(a) ? 1 : 0; });

return '<details class="folder" id="folder-' + esc(slugOf(name)) + '" open><summary><span class="folder-name">' + esc(name) +
'</span><span class="folder-count">' + list.length + "</span></summary><ul>" +
list.map(function (note) {
return '<li><a href="/' + esc(note.id) + '">' + esc(note.title || "Untitled") + "</a>" +
(note.date ? '<span class="note-date">' + esc(noteStamp(note.date, "")) + "</span>" : "") + "</li>";
}).join("") + "</ul></details>";
}).join("") + "</div>";

app.innerHTML = html;

var wanted = document.getElementById(location.hash.replace(/^#/, ""));

if (wanted && /^folder-/.test(wanted.id)) { wanted.open = true; setTimeout(function () { wanted.scrollIntoView(); }, 50); }

if (notes.length > 1) {
var nodes = [];
var byId = {};
var edges = [];

names.forEach(function (name) {
var folderNode = { key: "f:" + name, kind: "here", label: name, url: "#folder-" + slugOf(name), degree: folders[name].length + 2 };

nodes.push(folderNode);
folders[name].forEach(function (note) {
var node = { key: "n:" + note.id, kind: "note", label: note.title || "Untitled", url: "/" + note.id, degree: 1 };

byId[note.id] = node;
nodes.push(node);
edges.push({ a: folderNode, b: node });
});
});

notes.forEach(function (note) {
(note.links || []).forEach(function (id) {
if (byId[id] && byId[note.id]) { edges.push({ a: byId[note.id], b: byId[id] }); byId[id].degree += 1; byId[note.id].degree += 1; }
});
});

addGraph(app, "Graph", "Big dots are folders, small ones are notes, lines are links. Drag a dot, click one to open it. Hold Ctrl and scroll to zoom.", nodes, edges, 420);
}
});
}

/* ---------- One note ---------- */

function connectionsOf(id, title, body, index) {
var nodes = [{ key: "here", kind: "here", label: title || "This note", url: "", degree: 1 }];
var edges = [];
var seen = {};
var titles = {};
var jobs = [];

index.forEach(function (note) { titles[note.id] = note.title; });

function add(key, kind, label, url) {
if (seen[key]) { return; }

seen[key] = true;

var node = { key: key, kind: kind, label: label, url: url, degree: 1 };

nodes.push(node);
edges.push({ a: nodes[0], b: node });
nodes[0].degree += 1;

return node;
}

var pattern = /!?\[\[([^\]|\n]+(?:#[^\]|\n]*)?)(?:\|([^\]\n]*))?\]\]/g;
var match;

while ((match = pattern.exec(body))) {
var part = wikiParse(match[1] + (match[2] !== undefined ? "|" + match[2] : ""));
var target = part.target;
var label = part.label;

if (!target) { continue; }

if (/^post:/i.test(target)) {
add("p:" + target.slice(5), "post", label || target.slice(5), BLOG + "posts/" + encodeURIComponent(target.slice(5)) + ".html");
} else if (/^[a-zA-Z0-9_-]+$/.test(target) && target !== id) {
var node = add("n:" + target, "note", label || titles[target] || target, "/" + target);

if (node && !titles[target]) {
jobs.push(fetchTitle(target, node));
}
}
}

// Notes in the index that link here.
index.forEach(function (note) {
if (note.id !== id && (note.links || []).indexOf(id) !== -1) { add("n:" + note.id, "note", note.title || "Untitled", "/" + note.id); }
});

return { nodes: nodes, edges: edges, jobs: jobs };
}

function fetchTitle(id, node) {
return getText("/n/" + id + ".md").then(function (text) {
node.label = parseNote(text).meta.title || node.label;
}).catch(function () { /* the note is missing: keep its name */ });
}

// Links to other notes ([[...]]) that do not exist are marked.
function markMissing() {
Array.prototype.forEach.call(app.querySelectorAll("a[data-note]"), function (link) {
var id = link.getAttribute("data-note");

getText("/n/" + id + ".md").then(function (text) {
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

// The headings of a note, as a short list to jump around the page.
function contentsHtml(main) {
var heads = Array.prototype.slice.call(main.querySelectorAll("h2, h3"));
var used = {};

if (heads.length < 2) { return ""; }

return '<nav class="note-contents" aria-label="Contents"><h2>Contents</h2><ol>' + heads.map(function (h) {
// Headings already have their address (md.js), so a [[Note#Heading]] link keeps working.
if (h.id) { used[h.id] = true; return '<li class="' + (h.tagName === "H3" ? "sub" : "") + '"><a href="#' + esc(h.id) + '">' + esc(h.textContent) + "</a></li>"; }

var base = slugOf(h.textContent), id = base, n = 2;

while (used[id] || document.getElementById(id)) { id = base + "-" + n; n += 1; }

used[id] = true;
h.id = id;

return '<li class="' + (h.tagName === "H3" ? "sub" : "") + '"><a href="#' + esc(id) + '">' + esc(h.textContent) + "</a></li>";
}).join("") + "</ol></nav>";
}

/* ---------- ![[Note]] and ![[Note#Heading]]: other articles drawn inside this one ---------- */

var blogPosts = null;

// The blog's posts, for ![[post:address]].
function loadPosts() {
if (!blogPosts) {
blogPosts = fetch(BLOG + "posts.js").then(function (r) { return r.ok ? r.text() : ""; }).then(function (text) {
try { return text ? (new Function(text + "\n;return posts;"))() : []; } catch (error) { return []; }
}).catch(function () { return []; });
}

return blogPosts;
}

// An article is never drawn inside itself, and nesting stops after three levels.
function hydrateEmbeds(root, chain) {
Array.prototype.forEach.call(root.querySelectorAll(".embed-pending"), function (box) {
var key = box.getAttribute("data-embed"), heading = box.getAttribute("data-heading") || "";
var kind = key.split(":")[0], eid = key.slice(kind.length + 1);
var path = box.getAttribute("data-chain") ? box.getAttribute("data-chain").split(",") : chain;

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
inner.innerHTML = markdown(text, false, { prefix: "e" + path.length + "-" + eid + "-" });
box.appendChild(inner);

Array.prototype.forEach.call(inner.querySelectorAll(".embed-pending"), function (nested) { nested.setAttribute("data-chain", path.concat(key).join(",")); });
hydrateEmbeds(inner, path.concat(key));
}

if (kind === "post") {
loadPosts().then(function (list) {
var post = list.filter(function (p) { return p.slug === eid; })[0];

if (post) { draw(post.title, post.body || ""); } else { box.insertAdjacentHTML("beforeend", '<p class="embed-note">This post could not be found.</p>'); }
});
return;
}

getText("/n/" + eid + ".md").then(function (text) {
var other = parseNote(text);

draw(other.meta.title || "Untitled", other.body);
}).catch(function () { box.insertAdjacentHTML("beforeend", '<p class="embed-note">This note could not be loaded.</p>'); });
});
}

// [[#Heading]] scrolls inside the note without touching the address.
document.addEventListener("click", function (event) {
var link = event.target.closest ? event.target.closest("a[data-jump]") : null;

if (!link) { return; }

var target = document.getElementById(link.getAttribute("data-jump"));

if (target) { event.preventDefault(); target.scrollIntoView({ block: "start", behavior: "smooth" }); }
});

// Opened as notes.jeffnet.blog/abc123#heading: go to that heading once the note is drawn.
function jumpToHeading() {
var hash = decodeURIComponent(location.hash.replace(/^#/, ""));

if (hash && !/^folder-/.test(hash) && location.pathname.replace(/^\/+|\/+$/g, "") && document.getElementById(hash)) {
document.getElementById(hash).scrollIntoView({ block: "start" });
}
}

function showNote(id) {
Promise.all([getText("/n/" + id + ".md"), getIndex()]).then(function (got) {
var note = parseNote(got[0]);
var index = got[1];
var folder = note.meta.folder || "";

document.title = note.meta.title || "Untitled";
document.body.classList.add("has-side");
app.innerHTML = '<div class="note-layout"><div class="note-main"><p class="crumbs"><a href="/">Notes</a>' +
(folder ? ' <span>/</span> <a href="/#folder-' + esc(slugOf(folder)) + '">' + esc(folder) + "</a>" : "") + "</p>" +
noteHtml({ title: note.meta.title, date: note.meta.date, time: note.meta.time, body: note.body }) +
'</div><aside class="note-side"></aside></div>';
markMissing();
hydrateEmbeds(app.querySelector(".note-main"), ["note:" + id]);
setTimeout(jumpToHeading, 350);

var side = app.querySelector(".note-side");

side.innerHTML = contentsHtml(app.querySelector(".note-main"));

var graph = connectionsOf(id, note.meta.title, note.body, index);

Promise.all(graph.jobs).then(function () {
if (graph.nodes.length > 1) {
addGraph(side, "Connections", "", graph.nodes, graph.edges, 260);
}

if (!side.children.length) { side.remove(); document.body.classList.remove("has-side"); }
});
}).catch(function () { message("This note does not exist, or the link is wrong."); });
}

function show() {
var id = noteId();

if (id) { showNote(id); } else { showHome(); }
}

  var lastId = noteId();

window.addEventListener("hashchange", function () {
    // Same note, only the #heading changed: the browser scrolls there by itself, nothing to redraw.
    if (noteId() === lastId && lastId !== "" && location.pathname.replace(/\/+$/, "") !== "") { return; }

    lastId = noteId();
var raw = location.hash.replace(/^#\/?/, "");

// "#f-folder" only jumps to a folder on the index.
if (/^folder-/.test(raw) && document.getElementById(raw)) {
var box = document.getElementById(raw);

box.open = true;
box.scrollIntoView({ behavior: "smooth", block: "start" });

return;
}

show();
});

  // The page scrollbar only shows while you scroll.
  var scrollTimer = 0;

  window.addEventListener("scroll", function () {
    document.documentElement.classList.add("is-scrolling");
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { document.documentElement.classList.remove("is-scrolling"); }, 700);
  }, { passive: true });

show();
})();
