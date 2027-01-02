/* The notes site.
  notes.jeffnet.blog/            the index: some writing, then folders, then the notes in them, and a graph.
  notes.jeffnet.blog/abc123      one note (also notes.jeffnet.blog/#abc123), with the notes it connects to.
  Only notes put in a folder are listed. A note with no folder is still reachable by its link. */
(function () {
var app = document.getElementById("app");
var BLOG = "https://jeffnet.blog/";

function noteId() {
  // A heading is independent of the note ID. Never repair a bad URL into another ID.
  try {
    const path = decodeURIComponent(location.pathname.replace(/^\/|\/$/g, "")).replace(/\.html$/, "");
    const valid = /^[a-zA-Z0-9_-]+$/;
    if (path && !["index", "404", "edit"].includes(path)) return valid.test(path) ? path : null;
    const hash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    if (!hash || hash.startsWith("folder-")) return "";
    return valid.test(hash) ? hash : null;
  } catch { return null; }
}

function message(text) {
app.innerHTML = '<p class="empty">' + esc(text) + "</p>";
if(text==='This note does not exist, or the link is wrong.')app.querySelector('.empty')?.classList.add('pg-lost');
document.title = "Notes";
}

function getText(url) {
return fetch(url, { cache: "no-cache" }).then(function (r) {
if (!r.ok) { throw new Error("missing"); }
return r.text();
});
}

let j6Notes, j6Until=0;
function getIndex() {
if(j6Notes&&Date.now()<j6Until)return j6Notes;
j6Until=Date.now()+60000;
return j6Notes=getText("/notes.json").then(function (text) {
var data = JSON.parse(text);

return Array.isArray(data.notes) ? data.notes : [];
}).catch(function () { j6Notes=null;return []; });
}

function slugOf(text) {
return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "folder";
}

function stamp(note) { return String(note.date || "") ; }

/* ---------- Folder tree ----------
   One builder for the index, the note sidebar, breadcrumbs and the folder pages. A note's folder is the
   slash-separated string in notes.json ("Studies/Physics"). Only the index decides what is public. */
var MAX_FOLDER_DEPTH = 12;

function flagged(value) { return value === true || /^(true|yes|1)$/i.test(String(value == null ? "" : value).trim()); }

// "Studies/Physics" becomes ["Studies", "Physics"]. Empty, dot, traversal and control-character segments make the whole value invalid.
function folderParts(value) {
if (typeof value !== "string" || !value || value.length > 400) { return null; }

var parts = value.split("/");

if (parts.length > MAX_FOLDER_DEPTH) { return null; }

for (var i = 0; i < parts.length; i++) {
var bare = parts[i].trim();

if (!bare || bare === "." || bare === ".." || /[\\\u0000-\u001f\u007f]/.test(parts[i])) { return null; }
}

return parts;
}

// The notes that may be listed: valid id, not draft, private, unlisted or disabled, a valid folder, each id once.
// If any record of an id is marked draft or private, that id is not listed at all.
function listedNotes(index) {
var records = publicRows(Array.isArray(index) ? index : [], "id");
var blocked = new Set();
var seen = new Set();
var out = [];

records.forEach(function (n) {
if (n && typeof n === "object" && typeof n.id === "string" && (flagged(n.draft) || flagged(n.private))) { blocked.add(n.id); }
});

records.forEach(function (n) {
if (!n || typeof n !== "object" || typeof n.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(n.id) || blocked.has(n.id) || seen.has(n.id)) { return; }
if (flagged(n.unlisted) || flagged(n.disabled) || n.enabled === false || !folderParts(n.folder)) { return; }

seen.add(n.id);
out.push(n);
});

return out;
}

function byName(a, b) {
var x = a.name.toLowerCase();
var y = b.name.toLowerCase();

return x < y ? -1 : x > y ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

function hashOf(text) {
var h = 5381;

for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) | 0; }

return (h >>> 0).toString(36);
}

// A Map per level, keyed by the exact (case-sensitive) segment. Counts are unique notes, ancestors included.
function buildTree(notes) {
var root = { name: "", path: "", notes: [], kids: [], map: new Map(), parent: null, count: 0, slug: "" };
var where = new Map();
var all = [];

notes.forEach(function (note) {
var node = root;

folderParts(note.folder).forEach(function (name) {
var next = node.map.get(name);

if (!next) {
next = { name: name, path: node.path ? node.path + "/" + name : name, notes: [], kids: [], map: new Map(), parent: node, count: 0, slug: "" };
node.map.set(name, next);
all.push(next);
}

node = next;
});

node.notes.push(note);
where.set(note.id, node);
});

(function finish(node) {
node.notes = node.notes.slice().sort(function (a, b) { return stamp(b) < stamp(a) ? -1 : stamp(b) > stamp(a) ? 1 : 0; });
node.kids = Array.from(node.map.values()).sort(byName);
node.count = node.notes.length;
node.kids.forEach(function (kid) { finish(kid); node.count += kid.count; });
})(root);

// Anchor ids: the old "folder-" + slug of the full path where that is unique, a path hash where two folders collide.
var groups = Object.create(null);
var used = Object.create(null);
var legacy = Object.create(null);

all.forEach(function (node) { var base = slugOf(node.path); (groups[base] = groups[base] || []).push(node); });

Object.keys(groups).forEach(function (base) {
groups[base].forEach(function (node) {
var slug = groups[base].length === 1 ? base : base + "-" + hashOf(node.path);

while (used[slug]) { slug += "-x"; }

used[slug] = true;
node.slug = slug;
});

if (groups[base].length === 1) { legacy[base] = groups[base][0]; }
});

return {
root: root,
where: where,
legacy: legacy,
find: function (parts) {
var node = root;

for (var i = 0; i < parts.length; i++) {
node = node.map.get(parts[i]);

if (!node) { return null; }
}

return node === root ? null : node;
}
};
}

function folderUrl(node) { return "/?folder=" + encodeURIComponent(node.path); }

function folderLink(node, label) { return '<a data-folder href="' + esc(folderUrl(node)) + '">' + esc(label === undefined ? node.name : label) + "</a>"; }

// The folders above a node, outermost first, the node last.
function trail(node) {
var out = [];

for (var n = node; n && n.parent; n = n.parent) { out.unshift(n); }

return out;
}

function noteCount(n) { return n + (n === 1 ? " note" : " notes"); }

// Opens a folder on the index with every folder around it.
function openFolder(box) {
for (var el = box; el; el = el.parentElement ? el.parentElement.closest("details") : null) { el.open = true; }
}

function folderQuery() {
try {
var params = new URLSearchParams(location.search);

return params.has("folder") ? params.get("folder") : null;
} catch (error) { return null; }
}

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

/* ---------- Local graph: this note in the middle, 1 to 3 steps out ---------- */

function graphPrefs(change) {
var prefs = { depth: 1, collapsed: false };

try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem("local-graph") || "{}")); } catch (error) { /* private mode */ }

if (change) {
Object.assign(prefs, change);
try { localStorage.setItem("local-graph", JSON.stringify(prefs)); } catch (error) { /* ignore */ }
}

return prefs;
}

function localGraph(side, id, title, base, index) {
var prefs = graphPrefs();
var section = document.createElement("section");

section.className = "note-graph local-graph" + (prefs.collapsed ? " is-collapsed" : "");
section.innerHTML = '<div class="lg-head"><h2>Connections</h2><div class="lg-tools">' +
[1, 2, 3].map(function (d) { return '<button type="button" class="lg-depth' + (d === prefs.depth ? " is-on" : "") + '" data-depth="' + d + '" aria-label="Show links ' + d + (d === 1 ? " step" : " steps") + ' away" title="' + d + (d === 1 ? " step" : " steps") + '">' + d + "</button>"; }).join("") +
'<button type="button" class="lg-btn lg-fit" aria-label="Reset view" title="Reset view">\u21ba</button>' +
'<button type="button" class="lg-btn lg-full" aria-label="Fullscreen" title="Fullscreen">\u2922</button>' +
'<button type="button" class="lg-btn lg-fold" aria-label="Collapse" aria-expanded="' + (prefs.collapsed ? "false" : "true") + '" title="Collapse">' + (prefs.collapsed ? "+" : "\u2013") + "</button></div></div>" +
'<div class="lg-body"><canvas class="pg-canvas lg-canvas"></canvas><p class="lg-info"></p>' +
'<p class="lg-key"><span><i class="lg-sq"></i>post</span><span><i class="lg-dot"></i>note</span><span>\u2192 links to</span></p></div>';
side.appendChild(section);

var canvas = section.querySelector(".lg-canvas");
var info = section.querySelector(".lg-info");
var graph = createGraph({ canvas: canvas, zoomWithKey: true, arrows: true, open: function (node) { if (!node.current) { openGraphLink(node); } } });
var key = "n:" + id;

function model(posts) {
var out = {}, inn = {}, label = {}, kind = {}, url = {};

function reg(k, kd, lab, u) { if (!label[k]) { label[k] = lab; kind[k] = kd; url[k] = u; } }
function link(a, b) { if (a !== b) { (out[a] = out[a] || {})[b] = 1; (inn[b] = inn[b] || {})[a] = 1; } }

reg(key, "note", title || "This note", "");
base.nodes.slice(1).forEach(function (n) { reg(n.key, n.kind, n.label, n.url); link(n.incoming ? n.key : key, n.incoming ? key : n.key); });

index.forEach(function (n) {
reg("n:" + n.id, "note", n.title || "Untitled", "/" + n.id);
(n.links || []).forEach(function (t) { link("n:" + n.id, "n:" + t); });
(n.posts || []).forEach(function (sl) { reg("p:" + sl, "post", sl, BLOG + "posts/" + sl + ".html"); link("n:" + n.id, "p:" + sl); });
});

(posts || []).forEach(function (p) {
if (!p.slug || p.draft) { return; }

var from = "p:" + p.slug, body = p.body || "", m;
var wiki = /!?\[\[((?:(?!\[\[)[^\]\n])+)\]\]/g, pages = /posts\/([a-z0-9-]+)\.html/gi, notes = /notes\.jeffnet\.blog\/(?:n\/)?([A-Za-z0-9_-]+)/g;

reg(from, "post", p.title || p.slug, BLOG + "posts/" + p.slug + ".html");
label[from] = p.title || label[from];

while ((m = wiki.exec(body))) {
var t = m[1].split("|")[0].split("#")[0].trim().replace(/^note:/i,"");

if (/^post:/i.test(t)) { link(from, "p:" + t.slice(5).trim()); } else if (/^[A-Za-z0-9_-]+$/.test(t)) { link(from, "n:" + t); }
}
while ((m = pages.exec(body))) { link(from, "p:" + m[1]); }
while ((m = notes.exec(body))) { link(from, "n:" + m[1]); }
});

return { out: out, inn: inn, label: label, kind: kind, url: url };
}

function data(md, depth) {
var dist = {}, ring = [key], count = 1;

dist[key] = 0;

for (var d = 1; d <= depth; d += 1) {
var next = [];

ring.forEach(function (from) {
Object.keys(md.out[from] || {}).concat(Object.keys(md.inn[from] || {})).forEach(function (to) {
if (dist[to] === undefined && count < 80) { dist[to] = d; count += 1; next.push(to); }
});
});
ring = next;
}

var byKey = {}, nodes = [], edges = [];

Object.keys(dist).forEach(function (k) {
var lab = md.label[k] || (k.slice(2));
var node = { key: k, kind: (md.kind[k] || (k.charAt(0) === "p" ? "post" : "note")) === "post" ? "post" : "note", label: lab, url: md.url[k] || (k.charAt(0) === "p" ? BLOG + "posts/" + k.slice(2) + ".html" : "/" + k.slice(2)), degree: 0, dist: dist[k], current: k === key };

byKey[k] = node;
nodes.push(node);
});
Object.keys(dist).forEach(function (from) {
Object.keys(md.out[from] || {}).forEach(function (to) {
if (!byKey[to]) { return; }

var back = md.out[to] && md.out[to][from];

if (back && from > to) { return; }

edges.push({ a: byKey[from], b: byKey[to], dir: back ? "both" : "ab" });
byKey[from].degree += 1;
byKey[to].degree += 1;
});
});

return { nodes: nodes, edges: edges };
}

function render() {
var depth = graphPrefs().depth;

(depth > 1 ? loadPosts() : Promise.resolve([])).then(function (posts) {
var d = data(model(posts), depth);

graph.setData(d);
graph.refit();
info.textContent = (d.nodes.length - 1) + (d.nodes.length === 2 ? " connection" : " connections") + " within " + depth + (depth === 1 ? " step" : " steps");
});
}

function setFull(on) {
section.classList.toggle("is-full", on);
document.body.classList.toggle("lg-open", on);
section.querySelector(".lg-full").setAttribute("aria-label", on ? "Exit fullscreen" : "Fullscreen");
graph.refit();
}

section.addEventListener("click", function (event) {
var button = event.target.closest && event.target.closest("button");

if (!button) { return; }

if (button.classList.contains("lg-depth")) {
graphPrefs({ depth: Number(button.dataset.depth) });
Array.prototype.forEach.call(section.querySelectorAll(".lg-depth"), function (b) { b.classList.toggle("is-on", b === button); });
render();
} else if (button.classList.contains("lg-fit")) {
graph.refit();
} else if (button.classList.contains("lg-full")) {
setFull(!section.classList.contains("is-full"));
} else if (button.classList.contains("lg-fold")) {
var folded = !section.classList.contains("is-collapsed");

section.classList.toggle("is-collapsed", folded);
button.textContent = folded ? "+" : "\u2013";
button.setAttribute("aria-expanded", folded ? "false" : "true");
graphPrefs({ collapsed: folded });
if (!folded) { graph.refit(); }
}
});

document.addEventListener("keydown", function (event) { if (event.key === "Escape" && section.classList.contains("is-full")) { setFull(false); } });
render();
}


/* ---------- Filtering the index ---------- */

function noteMatches(note, query) {
var said = function (v) { return (v === true ? "yes true" : v === false ? "no false" : Array.isArray(v) ? v.join(" ") : String(v)).toLowerCase(); };
var props = note.props || {};
var hay = [note.title, (note.aliases || []).join(" "), (note.tags || []).join(" "), note.folder, note.text, Object.keys(props).map(function (k) { return said(props[k]); }).join(" ")].join("\n").toLowerCase();

return (query.toLowerCase().match(/-?(?:[a-z][a-z0-9_]*:)?(?:"[^"]*"|[^\s"]+)/g) || []).every(function (piece) {
var negative = piece.charAt(0) === "-";
var parts = piece.replace(/^-/, "").match(/^(?:([a-z][a-z0-9_]*):)?([\s\S]*)$/);
var field = parts[1] || "";
var value = parts[2].replace(/"/g, "");
var ok;

if (!value) { return true; }

if (field === "tag") { ok = (note.tags || []).some(function (t) { t = String(t).toLowerCase(); return t === value || t.indexOf(value + "/") === 0; }); }
else if (field === "template") { ok = note.template === value; }
else if (field === "maturity") { ok = note.maturity === value; }
else if (field === "folder") { ok = String(note.folder || "").toLowerCase().indexOf(value) !== -1; }
else if (field && props[field] !== undefined) { ok = typeof props[field] === "number" ? String(props[field]) === value : said(props[field]).indexOf(value) !== -1; }
else { ok = hay.indexOf(field ? field + ":" + value : value) !== -1; }

return ok !== negative;
});
}

function wireFilter(notes) {
var box = app.querySelector(".note-filter");

if (!box) { return; }

var byId = Object.create(null);
notes.forEach(function (n) { byId[n.id] = n; });
var order=document.createElement("select");
order.setAttribute("aria-label","Sort notes within folders");
order.innerHTML='<option value="date">Newest first</option><option value="updated">Recently updated</option><option value="title">Title A–Z</option><option value="old">Oldest first</option>';
box.insertBefore(order,box.querySelector(".nf-count"));
order.onchange=function(){
 for(const ul of app.querySelectorAll(".folders ul")){
  const rows=Array.from(ul.children).filter(x=>byId[x.dataset.id]);
  rows.sort((x,y)=>{
    const a=byId[x.dataset.id],b=byId[y.dataset.id];
    const stamp=n=>String((order.value==="updated"&&n.updated)||n.date||"")+" "+(n.time||"");
    return order.value==="title"?String(a.title).localeCompare(b.title):stamp(b).localeCompare(stamp(a))*(order.value==="old"?-1:1);
  });
  ul.append(...rows);
 }
};
order.onchange();

var apply = function () {
var select = box.querySelector(".nf-template");
var query = box.querySelector(".nf-text").value + (select && select.value ? " template:" + select.value : "");
var active = query.trim() !== "";
var counted = Object.create(null);
var total = 0;

Array.prototype.forEach.call(app.querySelectorAll(".folders li[data-id]"), function (li) {
var id = li.getAttribute("data-id");
var ok = !active || noteMatches(byId[id] || {}, query);

li.hidden = !ok;
if (ok && !counted[id]) { counted[id] = true; total += 1; }
});

// Inner folders first, so a folder shows when anything inside it does and opens to reveal the match.
var folders = app.querySelectorAll(".folder");

for (var i = folders.length - 1; i >= 0; i--) {
if(!folders[i].querySelector("li[data-id]"))continue;
var shown = folders[i].querySelector("li[data-id]:not([hidden])") !== null;

folders[i].hidden = !shown;
if (active && shown) { folders[i].open = true; }
}

box.querySelector(".nf-count").textContent = active ? total + (total === 1 ? " note" : " notes") : "";
};

box.addEventListener("input", apply);
box.addEventListener("change", apply);
}

/* ---------- The index ---------- */

function showHome() {
noteTheme("");
document.title = "Notes";
document.body.classList.remove("has-side");

Promise.all([getText("/index.md").catch(function () { return ""; }), getIndex()]).then(function (got) {
var intro = got[0].trim();
var notes = listedNotes(got[1]);
var tree = buildTree(notes);
var html = "";

if (intro) {
html += (/^#\s/.test(intro) ? "" : "<h1>Notes</h1>") + markdown(intro);
} else if (notes.length) {
html += "<h1>Notes</h1>";
}

if (!intro && !notes.length) { message("Notes here are shared by link."); return; }

if (notes.length > 1) {
var templates = notes.map(function (n) { return n.template; }).filter(function (t, i, all) { return t && all.indexOf(t) === i; }).sort();

html += '<div class="note-filter"><input type="search" class="nf-text" placeholder="Filter notes: words, tag: template: author:" aria-label="Filter notes" autocomplete="off">' +
(templates.length ? '<select class="nf-template" aria-label="Template"><option value="">Any template</option>' + templates.map(function (t) { return '<option value="' + esc(t) + '">' + esc(/^t-/.test(t) ? "custom " + t.slice(-4) : t) + "</option>"; }).join("") + "</select>" : "") +
'<p class="nf-count" aria-live="polite"></p></div>';
}

function noteRow(note) {
return '<li data-id="' + esc(note.id) + '"><a href="/' + esc(note.id) + '">' + esc(note.title || "Untitled") + "</a>" +
(note.date ? '<span class="note-date">' + esc(noteStamp(note.date, "")) + "</span>" : "") + "</li>";
}

function folderHtml(node) {
return '<details class="folder" id="folder-' + esc(node.slug) + '" open><summary><span class="folder-name">' + esc(node.name) +
'</span><span class="folder-count">' + node.count + "</span></summary>" +
(node.notes.length ? "<ul>" + node.notes.map(noteRow).join("") + "</ul>" : "") + node.kids.map(folderHtml).join("") + "</details>";
}

html += '<div class="folders">' + tree.root.kids.map(folderHtml).join("") + "</div>";

app.innerHTML = html;
wireFilter(notes);

var wanted = document.getElementById(location.hash.replace(/^#/, ""));

if (wanted && /^folder-/.test(wanted.id)) { openFolder(wanted); setTimeout(function () { wanted.scrollIntoView(); }, 50); }

if (notes.length > 1) {
var nodes = [];
var byId = Object.create(null);
var edges = [];

(function addFolders(node, above) {
node.kids.forEach(function (kid) {
var folderNode = { key: "f:" + kid.path, kind: "here", label: kid.path, url: folderUrl(kid), degree: kid.notes.length + kid.kids.length + 2 };

nodes.push(folderNode);
if (above) { edges.push({ a: above, b: folderNode }); }

kid.notes.forEach(function (note) {
var item = { key: "n:" + note.id, kind: "note", label: note.title || "Untitled", url: "/" + note.id, degree: 1 };

byId[note.id] = item;
nodes.push(item);
edges.push({ a: folderNode, b: item });
});

addFolders(kid, folderNode);
});
})(tree.root, null);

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
var seen = Object.create(null);
var titles = Object.create(null);
var jobs = [];

index.forEach(function (note) { titles[note.id] = note.title; });

function add(key, kind, label, url, incoming) {
if (seen[key]) { return; }

seen[key] = true;

var node = { key: key, kind: kind, label: label, url: url, degree: 1, incoming: !!incoming };

nodes.push(node);
edges.push({ a: nodes[0], b: node });
nodes[0].degree += 1;

return node;
}

var pattern = /!?\[\[([^\]|\n]+(?:#[^\]|\n]*)?)(?:\|([^\]\n]*))?\]\]/g;
var match;

while ((match = pattern.exec(body))) {
var part = wikiParse(match[1] + (match[2] !== undefined ? "|" + match[2] : ""));
var target = part.target.replace(/^note:/i,"");
var label = part.label;
if(target&&!/^post:/i.test(target)){
 const hit=j41Find(index,target);
 if(hit)target=hit.id;
}

if (!target) { continue; }

if (/^post:/i.test(target)) {
const slug=target.slice(5).trim();
const postNode=add("p:"+slug,"post",label||slug,BLOG+"posts/"+encodeURIComponent(slug)+".html");
if(postNode)jobs.push(loadPosts().then(rows=>{
 const hit=j41Find(publicRows(rows,'slug').map(p=>({...p,id:p.slug})),slug);
 if(hit){postNode.label=label||hit.title||hit.id;postNode.url=BLOG+"posts/"+encodeURIComponent(hit.id)+".html";postNode.key="p:"+hit.id}
}));
} else if (/^[a-zA-Z0-9_-]+$/.test(target) && target !== id) {
var node = add("n:" + target, "note", label || titles[target] || target, "/" + target);

if (node && !titles[target]) {
jobs.push(fetchTitle(target, node));
}
}
}

// Notes in the index that link here.
index.forEach(function (note) {
if (note.id !== id && (note.links || []).indexOf(id) !== -1) { add("n:" + note.id, "note", note.title || "Untitled", "/" + note.id, true); }
});

return { nodes: nodes, edges: edges, jobs: jobs };
}

function fetchTitle(id, node) {
return getText("/n/" + id + ".md").then(function (text) {
node.label = parseNote(text).meta.title || node.label;
}).catch(function () { /* the note is missing: keep its name */ });
}

// Links to other notes ([[...]]) that do not exist are marked.
function markMissing(index,originId) {
 const root=app.querySelector('.note-main');
 const notes=index.map(n=>({...n,kind:'note'}));
 j41Links(root,notes,false);
 loadPosts().then(rows=>{
  if(!root.isConnected)return;
  const posts=publicRows(rows,'slug').map(p=>({...p,kind:'post',id:p.slug}));
  jdOffer(root,'n:'+originId,notes.concat(posts));
  j41Links(root,notes.concat(posts));
  // Only a confirmed missing file is a broken link. Offline reads keep their destination.
  const checks=new Map();
  for(const link of root.querySelectorAll('a[data-note]')){
   const id=link.dataset.note;
   if(!/^[a-zA-Z0-9_-]+$/.test(id)||notes.some(n=>n.id===id)||link.href.startsWith(BLOG))continue;
   if(!checks.has(id))checks.set(id,fetch('/n/'+id+'.md',{cache:'no-cache'}).then(r=>r.status===404).catch(()=>false));
   checks.get(id).then(missing=>{
    if(!missing||!link.isConnected||link.dataset.note!==id)return;
    const span=document.createElement('span');
    span.className='wiki-missing';span.title='This note does not exist';span.textContent=link.textContent;link.replaceWith(span);
   });
  }
 });
}

// The headings of a note, as a short list to jump around the page.
function contentsHtml(main) {
var heads = Array.prototype.slice.call(main.querySelectorAll("h2:not(.comments-title), h3"));
var used = Object.create(null);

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
blogPosts = fetch(BLOG+'public-posts.json',{cache:'no-cache'}).then(async r=>{
 if(!r.ok)throw Error('Posts unavailable');
 const data=await r.json();
 if(data.version!==1||!Array.isArray(data.posts))throw Error('Invalid posts index');
 return publicRows(data.posts,'slug');
}).catch(()=>{blogPosts=null;return []});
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
let hash;
try { hash = decodeURIComponent(location.hash.slice(1)); } catch { return; }

if (hash && !/^folder-/.test(hash) && location.pathname.replace(/^\/+|\/+$/g, "") && document.getElementById(hash)) {
document.getElementById(hash).scrollIntoView({ block: "start" });
}
}

// A note can have its own colours and fonts, like a post. Call with nothing to go back to the usual look.
function noteTheme(packed) {
var style = document.getElementById("note-theme");
var fonts = document.getElementById("note-theme-fonts");
var data = null;

if (style) { style.remove(); }
if (fonts) { fonts.remove(); }

try { data = packed ? JSON.parse(decodeURIComponent(packed)) : null; } catch (error) { data = null; }

if (!data || !data.css) { return; }

var css = String(data.css).replace(/<|@import[^;]*;?/g, "");
var dark = css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/);

css = css.replace(/:root/g, "html:root");
if (dark) { css += '@media (prefers-color-scheme: dark){html:root:not([data-theme="light"]){' + dark[1] + "}}"; }

style = document.createElement("style");
style.id = "note-theme";
// The sheet behind the text takes the theme's background too.
style.textContent = css + "body{--card-tint:transparent}";
document.head.appendChild(style);

if (/^https:\/\/fonts\.googleapis\.com\//.test(data.fonts || "")) {
fonts = document.createElement("link");
fonts.id = "note-theme-fonts";
fonts.rel = "stylesheet";
fonts.href = data.fonts;
document.head.appendChild(fonts);
}
}

/* ---------- Under a note: share and comments. Beside it: links and the other notes. ---------- */

// The same discussions as the blog (these values are public). Only listed notes get comments:
// a thread is visible on GitHub, so one for an unlisted note would give its address away.
var COMMENTS = { repo: "emsuregot/blogs", repoId: "R_kgDOV_Un6w", category: "Announcements", categoryId: "DIC_kwDOV_Un684DMXQv", reactions: true };

function shareHtml(id, title) {
var url = location.origin + "/" + id;
var x = "https://x.com/intent/post?text=" + encodeURIComponent(title) + "&url=" + encodeURIComponent(url);
var whatsapp = "https://wa.me/?text=" + encodeURIComponent(title + " " + url);

return '<div class="share" role="group" aria-label="Share this note" data-url="' + esc(url) + '" data-title="' + esc(title) + '">' +
'<span class="share-label">Share</span><button type="button" class="share-copy">Copy link</button>' +
'<a href="' + esc(x) + '" target="_blank" rel="noopener noreferrer">X</a>' +
'<a href="' + esc(whatsapp) + '" target="_blank" rel="noopener noreferrer">WhatsApp</a>' +
(navigator.share ? '<button type="button" class="share-more">More\u2026</button>' : "") + "</div>";
}

function copyText(text) {
if (navigator.clipboard && navigator.clipboard.writeText) {
return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
}

return Promise.resolve(false);
}

document.addEventListener("click", function (event) {
var button = event.target.closest ? event.target.closest(".share-copy, .share-more") : null;

if (!button) { return; }

var box = button.parentElement;
var url = box.getAttribute("data-url");

if (button.classList.contains("share-more")) {
navigator.share({ title: box.getAttribute("data-title"), url: url }).catch(function () { /* the share sheet was closed */ });
return;
}

copyText(url).then(function (ok) {
button.textContent = ok ? "Link copied" : "Copy failed";
setTimeout(function () { button.textContent = "Copy link"; }, 1800);
});
});

function commentsTheme() {
var set = document.documentElement.getAttribute("data-theme");
var dark = set ? set === "dark" : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);

return dark ? "noborder_dark" : "noborder_light";
}

function syncCommentsTheme() {
var frame = document.querySelector("iframe.giscus-frame");

if (frame && frame.contentWindow) {
frame.contentWindow.postMessage({ giscus: { setConfig: { theme: commentsTheme() } } }, "https://giscus.app");
}
}

new MutationObserver(syncCommentsTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

if (window.matchMedia) {
var darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

if (darkQuery.addEventListener) { darkQuery.addEventListener("change", syncCommentsTheme); }
}

function loadComments(box, id) {
var script = document.createElement("script");
var attributes = {
"data-repo": COMMENTS.repo, "data-repo-id": COMMENTS.repoId, "data-category": COMMENTS.category, "data-category-id": COMMENTS.categoryId,
"data-mapping": "specific", "data-term": "notes/" + id, "data-strict": "1", "data-reactions-enabled": COMMENTS.reactions ? "1" : "0",
"data-emit-metadata": "0", "data-input-position": "top", "data-theme": commentsTheme(), "data-lang": "en", "data-loading": "lazy"
};

script.src = "https://giscus.app/client.js";
script.async = true;
script.crossOrigin = "anonymous";
Object.keys(attributes).forEach(function (name) { script.setAttribute(name, attributes[name]); });
box.appendChild(script);
}

function sideList(label, className, notes, targetTitle) {
if (!notes.length) { return ""; }

return '<nav class="side-block ' + className + '" aria-label="' + label + '"><h2>' + label + "</h2><ul>" + notes.map(function (n) {
var plain=String(n.text||n.excerpt||"").replace(/\s+/g," ");
var at=plain.toLowerCase().indexOf(String(targetTitle||"").toLowerCase());
var start=Math.max(0,at-85);
var context=(start?"…":"")+plain.slice(start,start+230)+(plain.length>start+230?"…":"");
return '<li><a href="/'+esc(n.id)+'">'+esc(n.title||"Untitled")+'</a>'+(context?'<small class="jr-context">'+esc(context)+'</small>':'')+'</li>';
}).join("") + "</ul></nav>";
}

// Every listed note, by folder (nested), with this one marked.
function libraryHtml(notes, id) {
var tree = buildTree(notes);

if (!tree.root.kids.length) { return ""; }

var all = notes.length <= 40;
var here = Object.create(null);

for (var n = tree.where.get(id); n; n = n.parent) { here[n.path] = true; }

function branch(node) {
return "<details" + (all || here[node.path] ? " open" : "") + "><summary>" + esc(node.name) + "</summary>" +
(node.notes.length ? "<ul>" + node.notes.map(function (note) {
return "<li" + (note.id === id ? ' class="is-current"' : "") + '><a href="/' + esc(note.id) + '"' + (note.id === id ? ' aria-current="page"' : "") + ">" + esc(note.title || "Untitled") + "</a></li>";
}).join("") + "</ul>" : "") + node.kids.map(branch).join("") + "</details>";
}

return '<nav class="side-block side-library" aria-label="Library"><h2>library</h2>' + tree.root.kids.map(branch).join("") + '<p class="side-more"><a href="/">All notes</a> <a href="' + BLOG + '">Blog</a></p></nav>';
}

/* ---------- One folder: /?folder=Studies%2FPhysics ---------- */

function showFolder(wanted) {
noteTheme("");
document.body.classList.remove("has-side");

getIndex().then(function (list) {
var tree = buildTree(listedNotes(list));
var parts = folderParts(wanted);
var node = parts ? tree.find(parts) : null;

// Nothing is fetched for the path in the address; it is only looked up in the index that is already loaded.
if (!node) {
document.title = "Notes";
app.innerHTML = '<p class="crumbs"><a data-folder href="/">Notes</a></p><p class="empty">This folder is not available.</p><p><a data-folder href="/">Back to all notes</a></p>';
return;
}

var steps = trail(node);
var html = '<p class="crumbs"><a data-folder href="/">Notes</a>';

steps.forEach(function (step, i) {
html += " <span>/</span> " + (i === steps.length - 1 ? '<span aria-current="page">' + esc(step.name) + "</span>" : folderLink(step));
});

html += "</p><h1>" + esc(node.name) + '</h1><p class="folder-info">' + esc(noteCount(node.count)) + "</p>";

var url = location.origin + folderUrl(node);

if(node.notes.length>1)html+='<div class="note-filter"><input class="nf-text" type="search" aria-label="Filter this folder" placeholder="Filter notes in this folder"><p class="nf-count" role="status"></p></div>';
html += '<div class="folders">';

if (node.kids.length) {
html += '<details class="folder" open><summary><span class="folder-name">folders</span><span class="folder-count">' + node.kids.length + "</span></summary><ul>" +
node.kids.map(function (kid) { return "<li>" + folderLink(kid) + '<span class="note-date">' + esc(noteCount(kid.count)) + "</span></li>"; }).join("") + "</ul></details>";
}

if (node.notes.length) {
html += '<details class="folder" open><summary><span class="folder-name">notes</span><span class="folder-count">' + node.notes.length + "</span></summary><ul>" +
node.notes.map(function (note) {
return '<li data-id="' + esc(note.id) + '"><a href="/' + esc(note.id) + '">' + esc(note.title || "Untitled") + "</a>" +
(note.date ? '<span class="note-date">' + esc(noteStamp(note.date, "")) + "</span>" : "") + "</li>";
}).join("") + "</ul></details>";
}

html += "</div>" + '<div class="share" role="group" aria-label="Share this folder" data-url="' + esc(url) + '"><span class="share-label">Link</span><button type="button" class="share-copy">Copy link</button></div>';

document.title = node.name + " \u00b7 Notes";
app.innerHTML = html;
wireFilter(node.notes);
});
}

// Start the Notes manifest alongside the page data so the first paint can use WebP.
const j6Manifest=Promise.resolve().then(()=>readerIndex(location.origin));
j6Manifest.then(index=>{
 window.jeffnetImageAttrs=function(src){
  try{
   const u=new URL(src,location.href);
   if(u.origin!==location.origin)return '';
   const entry=index[decodeURIComponent(u.pathname)];
   if(!entry||!(Number.isInteger(entry.w)&&Number.isInteger(entry.h)))return '';
   const set=entry.variants.filter(([p,w])=>/^reader-images\/[a-f0-9]{20}-\d+\.webp$/.test(p)&&Number.isInteger(w)&&w>0).map(([p,w])=>'/'+p+' '+w+'w').join(', ');
   return set?' data-j6="early" width="'+entry.w+'" height="'+entry.h+'" decoding="async" sizes="auto, (max-width: 750px) 94vw, 740px" srcset="'+set+'"':'';
  }catch{return ''}
 };
});
document.addEventListener('error',event=>{
 const img=event.target;
 if(img?.dataset?.j6!=='early')return;
 img.dataset.j6='original';img.removeAttribute('srcset');img.removeAttribute('sizes');img.src=img.src;
},true);

function showNote(id) {
Promise.all([getText("/n/" + id + ".md"), getIndex()]).then(function (got) {
var note = parseNote(got[0]);
var records = got[1];
var listed = records.filter(function (n) { return n.id === id; })[0];
// Lists, sidebar and graphs only use notes that may be listed; the page itself still opens for any note.
var index = listedNotes(records);
var here = buildTree(index).where.get(id);

noteTheme(note.meta.theme);

document.title = note.meta.title || "Untitled";
document.body.classList.add("has-side");
app.innerHTML = '<div class="note-layout"><aside class="note-left"></aside><div class="note-main"><p class="crumbs"><a href="/">Notes</a>' +
trail(here).map(function (step) { return " <span>/</span> " + folderLink(step); }).join("") + ' / <span aria-current="page">'+esc(note.meta.title||"Untitled")+'</span></p>' +
noteHtml({ title: note.meta.title, date: note.meta.date, time: note.meta.time, body: note.body, tags: note.meta.tags, cover: note.meta.cover, props: (listed || {}).props || fileProps(note.meta) }) +
shareHtml(id, note.meta.title || "Untitled") +
(listed ? '<section class="comments" aria-label="Comments"><h2 class="comments-title">Comments</h2><div class="comments-box"></div></section>' : "") +
'</div><aside class="note-side"></aside></div>';
const headerNote={date:note.meta.date,time:note.meta.time,tags:noteTagList(note.meta.tags),updated:note.meta.updated||''};
app.querySelector('.note-main').jhItem={...headerNote,words:jwCount(note.body)};
markMissing(index,id);
hydrateEmbeds(app.querySelector(".note-main"), ["note:" + id]);
setTimeout(jumpToHeading, 350);

var side = app.querySelector(".note-side");
var left = app.querySelector(".note-left");
var box = app.querySelector(".comments-box");

left.innerHTML = contentsHtml(app.querySelector(".note-main"));
const real=index.find(n=>n.id===id);
if(real){
 const related=jwRelated(real,index);
 jwWriting(app.querySelector('.note-main'),{...real,...headerNote},note.body,'https://notes.jeffnet.blog/'+encodeURIComponent(id),related);
}


if (box) { loadComments(box, id); }

var graph = connectionsOf(id, note.meta.title, note.body, index);
var linking = index.filter(function (n) { return n.id !== id && (n.links || []).indexOf(id) !== -1; });

left.insertAdjacentHTML("beforeend", sideList("linked from", "side-linked", linking, note.meta.title));

Promise.all(graph.jobs).then(function () {
if (!side.isConnected) { return; }

if (graph.nodes.length > 1) {
localGraph(side, id, note.meta.title, graph, index);
}

side.insertAdjacentHTML("beforeend", libraryHtml(index, id));

if (!side.children.length && !left.children.length) {
side.remove();
left.remove();
document.body.classList.remove("has-side");
}
});
}).catch(function () { message("This note does not exist, or the link is wrong."); });
}

var lastView = "";

function viewKey() { return noteId() + "|" + location.search; }

function show() {
var id = noteId();
var folder = folderQuery();

lastView = viewKey();

if (id === null) { message("This note does not exist, or the link is wrong."); return; }
if (id) { showNote(id); } else if (folder !== null) { showFolder(folder); } else { showHome(); }
}

// On the index, folder links change the view without reloading; back, forward and refresh keep working.
document.addEventListener("click", function (event) {
var link = event.target.closest ? event.target.closest("a[data-folder]") : null;

if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || noteId() !== "") { return; }

event.preventDefault();

if (link.getAttribute("href") !== location.pathname + location.search) { history.pushState(null, "", link.getAttribute("href")); }

window.scrollTo(0, 0);
show();
});

window.addEventListener("popstate", function () { if (viewKey() !== lastView) { show(); } });

  var lastId = noteId();

window.addEventListener("hashchange", function () {
    // Same note, only the #heading changed: the browser scrolls there by itself, nothing to redraw.
    if (noteId() === lastId && lastId !== "" && location.pathname.replace(/\/+$/, "") !== "") { return; }

    lastId = noteId();
var raw = location.hash.replace(/^#\/?/, "");

// "#f-folder" only jumps to a folder on the index.
if (/^folder-/.test(raw) && document.getElementById(raw)) {
var box = document.getElementById(raw);

openFolder(box);
box.scrollIntoView({ behavior: "smooth", block: "start" });

return;
}

show();
});


// Link previews: hover (or focus, or press and hold) a link to a note or a blog post to see a small card.
var peek = (function () {
var card = null, current = null, showTimer = 0, hideTimer = 0, held = null, holdTimer = 0, cache = {};
var canHover = !!(window.matchMedia && window.matchMedia("(hover: hover)").matches);

function esc(text) { return String(text).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function clip(text, n) { text = String(text).replace(/\s+/g, " ").trim(); return text.length > n ? text.slice(0, n).replace(/\s+\S*$/, "") + "\u2026" : text; }
function plain(text) { return String(text).replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^#{1,6}\s*/gm, "").replace(/^>\s?/gm, "").replace(/[*_`=~]+/g, "").replace(/^\s*[-+]\s+/gm, "").replace(/\s+/g, " ").trim(); }

function target(a) {
var raw = a.getAttribute("href") || "";
var url;

if (!raw || raw.charAt(0) === "#" || /^(mailto|tel|javascript):/i.test(raw) || a.classList.contains("no-peek") || a.closest(".note-contents, .graph, .embed-head")) { return null; }

try { url = new URL(a.href, location.href); } catch (error) { return null; }

var heading = ""; try { heading = decodeURIComponent(url.hash.slice(1)); } catch (error) { heading = url.hash.slice(1); }
var blog = new URL(BLOG);

if (url.origin === location.origin) {
var id = url.pathname.replace(/^\/+|\/+$/g, "");

return /^[A-Za-z0-9_-]+$/.test(id) && id !== "index" && id !== noteId() ? { kind: "note", id: id, heading: heading } : (id === noteId() ? null : null);
}

var m = url.origin === blog.origin && url.pathname.match(/\/posts\/([^/]+)\.html$/);

return m ? { kind: "post", id: m[1], heading: heading } : null;
}

function section(body, slug) {
var lines = String(body || "").replace(/\r\n?/g, "\n").split("\n"), level = 0, title = "", out = [], fence = false;

for (var i = 0; i < lines.length; i += 1) {
var line = lines[i];
if (/^\s*```/.test(line)) { fence = !fence; if (level) { continue; } }
var h = !fence && line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
if (!level) { if (h && slugify(plain(h[2])) === slug) { level = h[1].length; title = plain(h[2]); } }
else if (h && h[1].length <= level) { break; }
else if (!fence) { out.push(line); }
}

return level ? { title: title, text: out.join("\n") } : null;
}

function slugify(text) { return String(text).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }

function build(item, t, body, kind) {
var words = item.words || plain(body).split(/\s+/).filter(Boolean).length;
var sec = t.heading ? section(body, slugify(t.heading)) : null;
var text = sec ? plain(sec.text) : "";
var part = [];

if (!text) { text = item.excerpt && item.excerpt.length > 40 ? item.excerpt : plain(body); }
if (kind === "post" && item.maturity) { part.push(item.maturity); }
if (item.date) { part.push(String(item.date).slice(0, 10)); }
if (words >= 30) { part.push(Math.max(1, Math.round(words / 200)) + " min read"); } if(item.updated && item.updated!==item.date)part.push("Updated "+item.updated); if(words)part.push(words+" words");

var tags = Array.isArray(item.tags) ? item.tags : String(item.tags || "").split(",");
var img = (String(body).match(/!\[[^\]]*\]\(([^)\s]+)/) || [])[1] || item.cover || "";

if (img && !/^https?:/.test(img)) { img = kind === "post" ? BLOG + String(img).replace(/^\/+/, "") : (img.charAt(0) === "/" ? img : ""); }

return { label: kind === "post" ? (item.type || "post") : "note" + (item.folder ? " \u00b7 " + item.folder : ""), title: item.title || "Untitled", meta: part.join(" \u00b7 "), heading: sec ? sec.title : "", tags: tags.map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 4), image: img, text: clip(text, sec ? 360 : 420) };
}

function load(t) {
var key = t.kind + ":" + t.id + "#" + (t.heading || "");

if (cache[key]) { return cache[key]; }

cache[key] = (t.kind === "note"
? getIndex().then(function (list) {
var item = list.filter(function (n) { return n.id === t.id; })[0];

// A record the index marks as draft, private, unlisted or without a valid folder gets no preview.
if (item) { return listedNotes(list).some(n=>n.id===t.id) ? build(item, t, item.text || "", "note") : null; }

// Not in the public index (unlisted note): read the file itself.
return getText("/n/" + t.id + ".md").then(function (text) {
var fm = text.match(/^---\n([\s\S]*?)\n---\n?/), meta = {};
if (fm) { fm[1].split("\n").forEach(function (l) { var kv = l.match(/^(\w+):\s*(.*)$/); if (kv) { meta[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1"); } }); text = text.slice(fm[0].length); }
return build({ title: meta.title, date: meta.date, folder: "" }, t, text, "note");
});
})
: loadPosts().then(function (list) {
var post = publicRows(list,"slug").find(p=>p.slug===t.id);

return post ? build(post, t, post.body || "", "post") : null;
})).catch(function () { delete cache[key]; return null; });

return cache[key];
}

function ensure() {
if (card) { return card; }
document.body.insertAdjacentHTML("beforeend", '<div class="linkpeek" role="tooltip" aria-hidden="true"></div>');
card = document.querySelector(".linkpeek");
card.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
card.addEventListener("mouseleave", hide);
return card;
}

function place(a) {
var box = a.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
var left = Math.max(12, Math.min(box.left, window.innerWidth - w - 12));
var top = box.bottom + 10;

if (top + h > window.innerHeight - 10 && box.top - h - 10 > 10) { top = box.top - h - 10; }
top = Math.max(10, Math.min(top, window.innerHeight - h - 10));
card.style.left = left + window.scrollX + "px";
card.style.top = top + window.scrollY + "px";
}

function show(a, t) {
load(t).then(function (data) {
if (!data || current !== a) { return; }
      const owner=a.closest('.article,.note-main');
      if(owner?.jdHint&&t.id)data={...data,meta:[data.meta,owner.jdHint(t.kind,t.id)].filter(Boolean).join(' · ')};

ensure().innerHTML = (data.image ? '<div class="linkpeek-img" style="background-image:url(\'' + esc(data.image).replace(/'/g, "%27") + '\')"></div>' : "") +
'<div class="linkpeek-body"><div class="linkpeek-label">' + esc(data.label) + (data.meta ? " \u00b7 " + esc(data.meta) : "") + "</div>" +
'<div class="linkpeek-title">' + esc(data.title) + "</div>" +
(data.heading ? '<div class="linkpeek-section">\u00a7 ' + esc(data.heading) + "</div>" : "") +
(data.text ? '<p class="linkpeek-text">' + esc(data.text) + "</p>" : "") +
(data.tags.length ? '<div class="linkpeek-tags">' + data.tags.map(function (x) { return "<span>#" + esc(x) + "</span>"; }).join("") + "</div>" : "") + "</div>";
card.style.visibility = "hidden";
card.classList.add("is-on");
place(a);
card.style.visibility = "";
card.setAttribute("aria-hidden", "false");
});
}

function hide() {
clearTimeout(showTimer);
clearTimeout(hideTimer);
hideTimer = setTimeout(function () { current = null; if (card) { card.classList.remove("is-on"); card.setAttribute("aria-hidden", "true"); } }, 160);
}

function close() { clearTimeout(showTimer); current = null; if (card) { card.classList.remove("is-on"); card.setAttribute("aria-hidden", "true"); } }

function begin(a, delay) {
var t = target(a);

if (!t) { return; }
if (a === current && card && card.classList.contains("is-on")) { clearTimeout(hideTimer); return; }
clearTimeout(hideTimer);
clearTimeout(showTimer);
current = a;
showTimer = setTimeout(function () { show(a, t); }, delay);
}

function link(event) { return event.target.closest && event.target.closest("a[href]"); }

if (canHover) {
document.addEventListener("mouseover", function (event) { var a = link(event); if (a) { begin(a, 320); } });
document.addEventListener("mouseout", function (event) { var a = link(event); if (a && a === current) { hide(); } });
}

document.addEventListener("focusin", function (event) { var a = link(event); if (a && a.matches(":focus-visible")) { begin(a, 250); } });
document.addEventListener("focusout", function (event) { var a = link(event); if (a && a === current) { hide(); } });
document.addEventListener("keydown", function (event) { if (event.key === "Escape") { close(); } });

document.addEventListener("touchstart", function (event) {
var a = link(event);

clearTimeout(holdTimer);
if (!a || !target(a)) { if (!(card && card.contains(event.target))) { close(); } return; }
holdTimer = setTimeout(function () { held = a; begin(a, 0); }, 480);
}, { passive: true });
document.addEventListener("touchmove", function () { clearTimeout(holdTimer); }, { passive: true });
document.addEventListener("touchend", function () { clearTimeout(holdTimer); }, { passive: true });
document.addEventListener("contextmenu", function (event) { var a = link(event); if (a && held === a) { event.preventDefault(); } });
document.addEventListener("click", function (event) {
var a = link(event);

if (held && a === held) { event.preventDefault(); event.stopPropagation(); held = null; return; }
close();
}, true);
window.addEventListener("hashchange", close);
window.addEventListener("popstate", close);

return { close: close };
})();

  // The page scrollbar only shows while you scroll.
  var scrollTimer = 0;

  window.addEventListener("scroll", function () {
    document.documentElement.classList.add("is-scrolling");
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { document.documentElement.classList.remove("is-scrolling"); }, 700);
  }, { passive: true });

function jwWriting(article,item,source,url,related=[]){
 if(!article?.isConnected||article.dataset.jw)return;
 const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e};
 function btn(label,run){const b=el('button',label,'jw-button');b.type='button';b.onclick=run;return b}
 const p=item.props||{},title=item.title||'Untitled',author=String(p.byline||'Juman Deep Bharati');
 const layout=String(p.layout||item.type||'').toLowerCase();
 article.dataset.jw=['essay','poetry','academic','photography','technical'].includes(layout)?layout:'default';
 if(!document.getElementById('jw-styles')){
  const styles=el('style',jwCSS());styles.id='jw-styles';document.head.append(styles);
 }
 for(const field of article.querySelectorAll(':scope > .props > div')){
  if(['layout','signature','byline','dropcap','trail','trail order','trail_order','revisions'].includes(field.querySelector('dt')?.textContent.trim().toLowerCase()))field.hidden=true;
 }
 for(const box of article.querySelectorAll(':scope > .props'))if(!box.querySelector('div:not([hidden])'))box.hidden=true;
 const prose=[...article.querySelectorAll(':scope > p:not(.meta,.crumbs,.aside)')];
 const first=prose.find(x=>x.textContent.trim()&&!x.querySelector('img,iframe,video'));
 if(first&&(p.dropcap===true||String(p.dropcap)==='true'||(layout==='essay'&&p.dropcap==null)))first.classList.add('jw-initial');
 const walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT);
 const parts=[];let node;
 while((node=walker.nextNode()))if(node.data.includes('{{')&&!node.parentElement.closest('pre,code,a,button,math,.embed,.comments,.jb,.share,.props,.see-also'))parts.push(node);
 for(const part of parts){
  const frag=document.createDocumentFragment();let at=0;
  for(const m of part.data.matchAll(/\{\{([^{}|\n]+)\|([^{}\n]+)\}\}/g)){
   frag.append(part.data.slice(at,m.index));
   const b=btn(m[1],()=>{const open=b.getAttribute('aria-expanded')!=='true';b.textContent=m[open?2:1];b.setAttribute('aria-expanded',String(open))});
   b.classList.add('jw-expand');b.setAttribute('aria-expanded','false');frag.append(b);at=m.index+m[0].length;
  }
  if(at){frag.append(part.data.slice(at));part.replaceWith(frag)}
 }
 const end=el('div','','jw-end jr-end');
 if(p.signature&&p.signature!=='false')end.append(el('div',String(p.signature)==='true'?author:String(p.signature),'jw-sign'));
 if(related.length){
  const row=el('nav','','jw-related');row.setAttribute('aria-label','Related notes');row.append(el('strong','Related notes'));
  for(const n of related){const link=el('a',n.title);link.href='/'+encodeURIComponent(n.id);row.append(link)}
  end.append(row);
 }
 const last=article.querySelector(':scope > .footnotes,:scope > .share,:scope > .comments,:scope > .see-also');
 if(last)last.before(end);else article.append(end);
 const words=jwCount(source),date=item.date||'',updated=item.updated||'';
 article.jhItem={...item,words};
 const meta=article.querySelector(':scope > .meta');
 const summary=[!meta&&date?'Published '+date:'',updated&&updated!==date?'Updated '+updated:'',words.toLocaleString()+' words',meta?.textContent.includes('min read')?'':Math.max(1,Math.ceil(words/210))+' min read'].filter(Boolean).join(' · ');
 const tools=el('div','','jw-tools');
 tools.append(el('span',summary,'jw-info'));
 let selection='';
 function capture(e){
  if(e&&tools.contains(e.target))return;
  const sel=window.getSelection();
  if(sel&&!sel.isCollapsed&&article.contains(sel.anchorNode)&&article.contains(sel.focusNode))selection=sel.toString().trim().slice(0,1500);
  else if(!sel||sel.isCollapsed)selection='';
 }
 article.addEventListener('mouseup',capture);article.addEventListener('keyup',capture);article.addEventListener('touchend',e=>setTimeout(()=>capture(e),60));
 const open=(mode)=>jwDialog({title,author,source,url,date,selection,mode});
 tools.append(btn('Source',()=>open('source')),btn('Cite',()=>open('cite')),btn('Press',()=>open('press')));
 if(meta)meta.after(tools);
 else article.prepend(tools);
 article.dispatchEvent(new Event('jw-ready'));
}
function jwCount(s){
 const clean=String(s).replace(/```[\s\S]*?```/g,' ').replace(/!?\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\{\{([^{}|]+)\|[^{}]+\}\}/g,'$1').replace(/\[\^.*?\]/g,'');
 return (clean.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}’'-]*/gu)||[]).length;
}
function jwCite(info,format){
 const {author,title,url,date}=info;
 const clean=s=>String(s).replace(/[{}\\\r\n]/g,' ').replace(/([%&#_$])/g,'\\$1');
 if(format==='Markdown')return '['+title.replace(/[\[\]\\]/g,'\\$&')+']('+url+')';
 if(format==='BibTeX')return '@misc{jeffnet'+url.split('/').pop().replace(/[^a-zA-Z0-9]/g,'')+',\n  author = {'+clean(author)+'},\n  title = {'+clean(title)+'},\n'+(date?'  year = {'+clean(date.slice(0,4))+'},\n':'')+'  url = {'+clean(url)+'}\n}';
 return author+'. “'+title+'.” JEFFNET'+(date?', '+date:'')+'. '+url;
}
function jwCSS(){return `
.jw-tools,.jw-related{display:flex;align-items:center;flex-wrap:wrap;gap:5px 14px;font:13px/1.6 Inter,system-ui,sans-serif;color:var(--muted);letter-spacing:normal;margin:12px 0}
.jw-info{flex:1 1 245px;font:12px/1.7 ui-monospace,monospace}
[data-jw] .props[hidden],[data-jw] .props>div[hidden]{display:none!important}
[data-jw] .jw-button,.jw-dialog button{background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;padding:4px 0}
[data-jw] .jw-button:hover,.jw-dialog button:hover{color:var(--text);text-decoration:underline;text-underline-offset:4px}
[data-jw] .jw-expand{display:inline;border-bottom:1px dotted currentColor;color:var(--accent,#739577);padding:0;line-height:inherit;text-align:left}
[data-jw=essay]>p:not(.meta,.crumbs),[data-jw=poetry]>p:not(.meta,.crumbs){font-family:Georgia,'Noto Serif',serif;letter-spacing:normal;line-height:1.8}
[data-jw=poetry]>p:not(.meta,.crumbs){max-width:46ch;margin:1.8em auto;white-space:pre-wrap}
[data-jw=academic] :is(h2,h3){border-bottom:1px solid #8884;padding-bottom:7px}
[data-jw=technical] :is(h2,h3,code){font-family:ui-monospace,monospace;letter-spacing:-.025em}
[data-jw=technical] pre{overflow:auto;tab-size:2}
[data-jw=photography] figure{margin:2em 0}
[data-jw=photography] figure img{display:block;width:100%;height:auto;max-height:85vh;object-fit:contain}
[data-jw=photography] figcaption{font:12px/1.6 ui-monospace,monospace;margin-top:10px;color:var(--muted)}
.jw-initial:first-letter{float:left;font:4em/.84 Georgia,serif;color:var(--accent,#739577);padding:.08em .1em 0 0}
.jw-sign{font:italic 1.4rem Georgia,serif;color:var(--accent,#739577);text-align:right;margin:2em 0}
.jw-related{align-items:start;flex-direction:column;border-top:1px solid #8885;padding-top:16px}
[data-jw] math[display=block]{display:block;overflow-x:auto;margin:1.5em 0;text-align:center;font-size:1.25em}
.jw-dialog{color:var(--text,#eee);background:var(--bg,#191916);padding:20px;border:1px solid #8886;border-radius:8px;max-width:min(94vw,800px);width:100%;max-height:90dvh;font:14px/1.5 Inter,system-ui,sans-serif;letter-spacing:normal;overflow:auto}
.jw-dialog::backdrop{background:#10120fd0}
.jw-dialog,.jw-dialog *{box-sizing:border-box}
.jw-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0}
.jw-row strong{margin-right:auto;font:1.4rem Georgia,serif}
.jw-dialog :is(input,textarea,select,button){font:inherit;border-radius:4px;border:1px solid #8886;color:inherit;background:var(--bg,#191916);padding:7px;max-width:100%;min-width:0}
.jw-dialog textarea{width:100%;resize:vertical;line-height:1.55}
.jw-dialog textarea[readonly]{font:13px/1.6 ui-monospace,monospace}
.jw-dialog label{display:flex;flex-direction:column;gap:4px;flex:1 1 100px;font-size:13px}
.jw-dialog input[type=color]{width:100%;height:35px;padding:2px}
.jw-dialog .jw-main{background:#a3bda5;color:#18231a;font-weight:600}
.jw-editor{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px}
.jw-stage{display:grid;place-items:center;background:repeating-conic-gradient(#8882 0% 25%,#8881 0% 50%) 50% / 18px 18px;padding:14px;min-height:200px}
.jw-dialog canvas{display:block;max-width:100%;max-height:64vh;width:auto;height:auto;object-fit:contain}
.jw-dialog output{font-size:12px}
@media(max-width:640px){.jw-editor{grid-template-columns:1fr}.jw-dialog canvas{max-height:32vh}.jw-dialog{padding:12px}}
@media print{.jw-button,.jw-dialog{display:none!important}}
`}

function jwFit(ctx,text,w,h,font,start){
 for(let size=start;size>=24;size-=2){
  ctx.font=size+'px '+font;
  const lines=[];
  for(const para of text.split('\n')){
   let line='';
   for(const word of para.trim().split(/\s+/)){
    const next=line?line+' '+word:word;
    if(ctx.measureText(next).width<=w){line=next;continue}
    if(line)lines.push(line);
    line='';
    for(const c of word){
     if(ctx.measureText(line+c).width>w){lines.push(line);line=''}
     line+=c;
    }
   }
   lines.push(line);
  }
  if(lines.length*size*1.24<=h)return {lines,size};
 }
 return null;
}
function jwDialog(info){
 const d=document.createElement('dialog');d.className='jw-dialog';
 function add(parent,tag,text='',cls=''){
  const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e;
 }
 const row=p=>add(p,'div','','jw-row');
 function button(p,label,click,cls=''){const b=add(p,'button',label,cls);b.type='button';b.onclick=click;return b}
 const top=row(d),main=add(d,'div'),actions=row(d),status=add(d,'output');
 status.setAttribute('aria-live','polite');
 const title=({press:'JEFFNET Press',cite:'Cite this page',source:'Published Markdown'})[info.mode];
 d.setAttribute('aria-label',title);add(top,'strong',title);button(top,'Close',()=>d.close());
 let picture=null,revision=0;
 d.onclose=()=>{revision++;picture?.close();d.remove()};
 function field(p,label,type,value){
  const e=add(add(p,'label',label),Array.isArray(type)?'select':type==='textarea'?'textarea':'input');
  if(Array.isArray(type))for(const v of type)e.add(new Option(v,v));
  else if(type!=='textarea')e.type=type;
  if(value!=null)e.value=value;
  return e;
 }
 if(info.mode!=='press'){
  const format=info.mode==='cite'?field(main,'Format',['Plain text','Markdown','BibTeX']):null;
  const area=field(main,'','textarea',format?jwCite(info,format.value):info.source);
  area.setAttribute('aria-label',title);area.readOnly=true;area.rows=format?8:18;
  if(format)format.onchange=()=>{area.value=jwCite(info,format.value);status.textContent=''};
  button(actions,'Copy',async()=>{
   try{await navigator.clipboard.writeText(area.value);status.textContent='Copied'}
   catch{area.focus();area.select();status.textContent='Text selected. Use your browser’s Copy command.'}
  },'jw-main');
 }else{
  main.className='jw-editor';
  const pane=add(main,'div'),canvas=add(add(main,'div','','jw-stage'),'canvas');
  const ctx=canvas.getContext('2d');
  const sizes={'4:5':[1080,1350],'9:16':[1080,1920],'1:1':[1080,1080],'1.91:1':[1200,628]};
  const themes={Paper:['#f4f1e9','#28271f'],Hestia:['#1b1917','#eeeae0'],Sage:['#c4d2c1','#1d3025']};
  const body=field(pane,'Card text','textarea',info.selection||info.title);body.rows=4;body.maxLength=1500;
  const reset=row(pane);
  button(reset,'Use title',()=>{body.value=info.title;draw()});
  if(info.selection)button(reset,'Use selection',()=>{body.value=info.selection;draw()});
  const author=field(pane,'Credit','text',info.author),brand=field(pane,'Brand','text','JEFFNET  /  '+new URL(info.url).hostname);
  const a=row(pane),ratio=field(a,'Format',Object.keys(sizes)),font=field(a,'Typeface',['Georgia','Times New Roman','Arial','monospace','system-ui']);
  const custom=field(pane,'Custom font installed on this device','text','');
  const b=row(pane),theme=field(b,'Palette',Object.keys(themes)),bg=field(b,'Paper','color','#f4f1e9'),ink=field(b,'Ink','color','#28271f');
  const c=row(pane),clear=field(c,'Transparent','checkbox'),upload=field(pane,'Background image','file');upload.accept='image/png,image/jpeg,image/webp';
  button(c,'Remove image',()=>{revision++;picture?.close();picture=null;upload.value='';draw()});
  upload.onchange=async()=>{
   const f=upload.files[0];if(!f)return;
   const version=++revision;
   try{
    const img=await createImageBitmap(f);
    if(version!==revision){img.close();return}
    picture?.close();picture=img;clear.checked=false;draw();
   }catch{status.textContent='Unable to load this image.'}
  };
  const png=()=>new Promise((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(),'image/png'));
  const save=button(actions,'Save PNG',async()=>{
   try{const link=add(d,'a');link.href=URL.createObjectURL(await png());link.download='jeffnet-'+canvas.width+'x'+canvas.height+'.png';link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
   catch{status.textContent='PNG export failed. Try a smaller background.'}
  },'jw-main');
  const copy=button(actions,'Copy image',async()=>{
   try{await navigator.clipboard.write([new ClipboardItem({'image/png':png()})]);status.textContent='Image copied'}
   catch{status.textContent='Image copying is unavailable here. Use Save PNG.'}
  });
  function draw(){
   const [w,h]=sizes[ratio.value];canvas.width=w;canvas.height=h;
   const pad=Math.round(w*.083),width=w-2*pad;
   if(!clear.checked){
    ctx.fillStyle=bg.value;ctx.fillRect(0,0,w,h);
    if(picture){
     const scale=Math.max(w/picture.width,h/picture.height),x=picture.width*scale,y=picture.height*scale;
     ctx.drawImage(picture,(w-x)/2,(h-y)/2,x,y);ctx.globalAlpha=.46;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
    }
   }
   ctx.fillStyle=ink.value;ctx.textBaseline='middle';
   ctx.font='25px monospace';ctx.fillText(brand.value,pad,68,width);ctx.fillRect(pad,108,width,2);
   ctx.font='italic 34px Georgia';ctx.fillText(author.value,pad,h-74,width);
   const family=custom.value.trim()?JSON.stringify(custom.value.trim())+', '+font.value:font.value;
   const fit=jwFit(ctx,body.value.trim(),width,h-290,family,h<800?72:100);
   save.disabled=copy.disabled=!fit||!body.value.trim();
   status.textContent=save.disabled?'Enter a shorter, nonempty passage to export.':w+' × '+h+' px';
   if(fit)fit.lines.forEach((line,i)=>ctx.fillText(line,pad,h/2+10+(i-(fit.lines.length-1)/2)*fit.size*1.24,width));
  }
  pane.oninput=e=>{
   if(e.target===theme)[bg.value,ink.value]=themes[theme.value];
   if(e.target!==upload)draw();
  };
  draw();
 }
 document.body.append(d);d.showModal();
}

function jwRelated(real,index){
 const tags=n=>String(n.tags||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
 const mine=new Set(tags(real));
 return index.filter(n=>n.id!==real.id).map(n=>({n,score:
  ((real.links||[]).includes(n.id)?5:0)+((n.links||[]).includes(real.id)?5:0)+
  tags(n).filter(x=>mine.has(x)).length*2+(real.folder&&real.folder===n.folder?1:0)
 })).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,4).map(x=>x.n);
}
;(function jeffnetBoards(){
'use strict';
function boardValue(n,k){
 const meta={'file.name':n.title,'file.folder':n.folder,'file.tags':n.tags,'file.ext':'md','file.path':n.folder+'/'+n.title+'.md','file.mtime':n.updated,'file.ctime':n.date};
 if(Object.hasOwn(meta,k))return meta[k];
 if(['title','date','folder','tags','type','updated','maturity','category','template','cover'].includes(k))return n[k];
 if(Object.hasOwn(n.props||{},k))return n.props[k];
}
function boardMatch(n,rule){
 const [op,...args]=rule;
 if(op==='all')return true;
 if(op==='and')return args.every(r=>boardMatch(n,r));
 if(op==='or')return args.some(r=>boardMatch(n,r));
 if(op==='not')return !args.some(r=>boardMatch(n,r));
 const [a,b,c]=args;
 if(op==='tag')return (n.tags||[]).some(t=>t===a||t.startsWith(a+'/'));
 if(op==='folder')return n.folder===a||n.folder.startsWith(a+'/');
 const v=boardValue(n,a);
 if(op==='contains')return (typeof v==='string'||Array.isArray(v))&&v.includes(b);
 if(op!=='cmp')return false;
 if(b==='==')return (v??null)===c;
 if(b==='!=')return (v??null)!==c;
 if(v==null)return false;
 return b==='>'?v>c:b==='<'?v<c:b==='>='?v>=c:b==='<='&&v<=c;
}

const origin='https://notes.jeffnet.blog/';
const make=(tag,cls='',text='')=>{const x=document.createElement(tag);x.className=cls;x.textContent=text;return x};
const button=(title,run)=>{const b=make('button','',title);b.type='button';b.onclick=run;return b};
function select(title,values,initial,change){
 const s=make('select');s.setAttribute('aria-label',title);
 for(const [key,name] of values)s.add(new Option(name,key));
 s.value=initial;s.onchange=()=>change(s.value);return s;
}
const text=x=>Array.isArray(x)?x.join(', '):x==null?'':String(x);
const cmp=(a,b)=>text(a).localeCompare(text(b),undefined,{numeric:true,sensitivity:'base'});
function noteLink(n,anchor=''){
 const a=make('a','',n.title||'Untitled');a.href=origin+encodeURIComponent(n.id)+anchor;return a;
}
function arrange(rows,v,search,sort,group,tag){
 const terms=search.trim().toLowerCase().split(/\s+/);
 const out=rows.filter(n=>boardMatch(n,v.filter)&&(!tag||n.tags?.includes(tag))&&terms.every(q=>[n.title,n.folder,n.tags,...v.fields.map(k=>boardValue(n,k))].map(text).join(' ').toLowerCase().includes(q)));
 out.sort((a,b)=>{
  for(const [k,d] of sort){const order=cmp(boardValue(a,k),boardValue(b,k));if(order)return order*d}
  return cmp(a.title,b.title);
 });
 const groups=new Map();
 for(const n of out.slice(0,v.limit||out.length)){
  const k=group?(text(boardValue(n,group))||'Unassigned'):'';
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(n);
 }
 return [...groups].sort(([a],[b])=>cmp(a,b)*(v.desc?-1:1));
}
function collection(box,data,rows){
 const toolbar=make('div','jb-tools'),views=make('div','jb-tools'),results=make('div','jb-results'),count=make('output');
 box.append(views,toolbar,count,results);
 const search=make('input');search.type='search';search.placeholder='Filter collection';search.setAttribute('aria-label','Filter collection');
 let v,layout,sort,group,tag;
 function draw(){
  results.replaceChildren();results.className='jb-results jb-'+layout;
  const by=group||(layout==='kanban'?'folder':'');
  const groups=arrange(rows,v,search.value,sort,by,tag);
  const size=groups.reduce((s,g)=>s+g[1].length,0);count.textContent=size?size+' '+(size===1?'entry':'entries'):'No matching entries';
  for(const [label,items] of groups){
   const section=make('section');results.append(section);
   if(label)section.append(make('strong','jb-title',label+' · '+items.length));
   const keys=v.fields.filter(k=>!['file.name','title'].includes(k));
   const name=k=>v.labels[v.fields.indexOf(k)]||k;
   if(layout==='table'){
    const t=make('table'),head=t.createTHead().insertRow();
    for(const k of ['file.name',...keys]){
     const th=make('th');th.scope='col';th.textContent=k==='file.name'?'Title':name(k);head.append(th);
    }
    const tb=t.createTBody();
    for(const n of items){
     const tr=tb.insertRow();tr.insertCell().append(noteLink(n));
     for(const k of keys)tr.insertCell().textContent=text(boardValue(n,k))||'—';
    }
    section.append(t);continue;
   }
   const cards=make('div','jb-cards');section.append(cards);
   for(const n of items){
    const item=make('div','jb-item');cards.append(item);
    const cover=boardValue(n,v.image)||n.cover;
    if(cover&&layout!=='list'){
     try{
      const url=new URL(cover,origin);
      if(['https://notes.jeffnet.blog','https://jeffnet.blog'].includes(url.origin)&&/^\/(img|images)\//.test(url.pathname)){
       const image=make('img');image.alt='';image.loading='lazy';image.src=url.href;image.onerror=()=>image.remove();item.append(image);
      }
     }catch{}
    }
    item.append(noteLink(n));
    for(const k of keys){
     const val=text(boardValue(n,k));if(val&&k!==v.image)item.append(make('small','',name(k)+' · '+val));
    }
   }
  }
 }
 function switchView(i){
  v=data.views[i];layout=v.layout;sort=v.sort.slice();group=v.group;tag='';search.value='';
  [...views.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  const keys=[...new Set(['file.name','folder','date','updated','tags',...v.fields,...v.sort.map(s=>s[0]),v.group].filter(Boolean))];
  const options=keys.map(k=>[k,v.labels[v.fields.indexOf(k)]||k.replace('file.','')]);
  const tags=[...new Set(rows.filter(n=>boardMatch(n,v.filter)).flatMap(n=>n.tags||[]))].sort(cmp);
  const groupSelect=select('Group by',[['','No grouping'],...options],group,x=>{group=x;draw()});
  const dir=button(sort[0]?.[1]===-1?'↓':'↑',()=>{if(!sort.length)sort=[['file.name',1]];sort[0]=[sort[0][0],-sort[0][1]];dir.textContent=sort[0][1]===1?'↑':'↓';draw()});
  dir.setAttribute('aria-label','Reverse sort');
  toolbar.replaceChildren(search,select('Layout',[['table','Table'],['list','List'],['gallery','Gallery'],['kanban','Kanban']],layout,x=>{layout=x;draw()}),
   select('Sort by',options,sort[0]?.[0]||'file.name',x=>{sort=[[x,dir.textContent==='↓'?-1:1]];draw()}),dir,groupSelect);
  if(tags.length)toolbar.append(select('Tag',[['','All tags'],...tags.map(t=>[t,'#'+t])],'',x=>{tag=x;draw()}));
  draw();
 }
 search.oninput=draw;
 data.views.forEach((view,i)=>views.append(button(view.name,()=>switchView(i))));
 switchView(0);
}
function bounds(nodes){
 const x=Math.min(...nodes.map(n=>n.x)),y=Math.min(...nodes.map(n=>n.y));
 return {x,y,w:Math.max(...nodes.map(n=>n.x+n.w))-x,h:Math.max(...nodes.map(n=>n.y+n.h))-y};
}
function port(n,side){
 return [n.x+(side==='left'?0:side==='right'?n.w:n.w/2),n.y+(side==='top'?0:side==='bottom'?n.h:n.h/2)];
}
async function board(box,data,rows){
 const controls=make('div','jb-tools'),viewport=make('div','jb-viewport'),plane=make('div','jb-plane');
 viewport.tabIndex=0;viewport.setAttribute('aria-label','Pan with arrows, zoom with plus and minus, reset with 0');
 box.append(controls,viewport);viewport.append(plane);
 let rect;
 if(data.kind==='drawing'){
  const img=make('img');img.alt='Excalidraw drawing';img.draggable=false;img.src='data:image/png;base64,'+data.png;
  await img.decode();rect={x:0,y:0,w:img.naturalWidth,h:img.naturalHeight};plane.append(img);
 }else{
  const notes=new Map(rows.map(n=>[n.id,n])),nodes=data.nodes;
  rect=bounds(nodes);
  const svg=(tag,attrs)=>{
   const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
   for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;
  };
  const lines=svg('svg',{width:1,height:1,overflow:'visible'});plane.append(lines);
  const colors=['','#c76b62','#ca8c51','#b69c4d','#7ca583','#63a7b7','#a187bb'];
  for(const node of nodes){
   const card=make('div',node.type==='group'?'jb-group':'jb-node');
   Object.assign(card.style,{left:node.x+'px',top:node.y+'px',width:node.w+'px',height:node.h+'px',borderColor:colors[node.color]||node.color||''});
   if(node.type==='file'){
    const n=notes.get(node.note);
    if(n)card.append(noteLink(n,/^#[\w-]+$/.test(node.anchor)?node.anchor:''),make('small','',n.excerpt||n.folder));
    else card.textContent='Note unavailable';
   }else if(node.type==='text'){
    for(const part of node.parts){
     if(typeof part==='string'){card.append(document.createTextNode(part));continue}
     const n=notes.get(part.note);
     if(n){const link=noteLink(n,/^#[\w-]+$/.test(part.anchor)?part.anchor:'');if(part.label)link.textContent=part.label;card.append(link)}
     else card.append(document.createTextNode('Note unavailable'));
    }
   }else if(node.type==='link'&&/^https?:\/\//i.test(node.url)){
    const a=make('a','',node.url);a.href=node.url;a.target='_blank';a.rel='noopener noreferrer';card.append(a);
   }else card.textContent=node.text||'';
   plane.append(card);
  }
  for(const e of data.edges){
   const a=nodes[e.a],b=nodes[e.b],right=a.x<b.x;
   const [x,y]=port(a,e.from||(right?'right':'left')),[u,v]=port(b,e.to||(right?'left':'right'));
   const line=svg('line',{x1:x,y1:y,x2:u,y2:v,stroke:'currentColor','stroke-width':2});lines.append(line);
   function arrow(x,y,u,v){lines.append(svg('path',{d:'M0 0L-13 -6L-13 6Z',fill:'currentColor',transform:'translate('+u+' '+v+') rotate('+Math.atan2(v-y,u-x)*180/Math.PI+')'}))}
   if(e.arrow)arrow(x,y,u,v);if(e.back)arrow(u,v,x,y);
   if(e.label){const l=svg('text',{x:(x+u)/2,y:(y+v)/2-6,'text-anchor':'middle',fill:'currentColor'});l.textContent=e.label;lines.append(l)}
  }
 }
 let x=0,y=0,z=1,fitScale=1;
 const percent=make('output');
 function paint(){plane.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';percent.textContent=Math.round(z*100)+'%'}
 function fit(){
  const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;
  z=fitScale=Math.min((w-32)/rect.w,(h-32)/rect.h,1.5);
  x=w/2-(rect.x+rect.w/2)*z;y=h/2-(rect.y+rect.h/2)*z;paint();
 }
 function zoom(f,cx=viewport.clientWidth/2,cy=viewport.clientHeight/2){
  const next=Math.min(8,Math.max(fitScale/4,z*f));x=cx-(cx-x)*next/z;y=cy-(cy-y)*next/z;z=next;paint();
 }
 const full=button('Fullscreen',async()=>{
  if(document.fullscreenElement===box)await document.exitFullscreen();
  else if(box.classList.contains('jb-full'))box.classList.remove('jb-full');
  else try{await box.requestFullscreen()}catch{box.classList.add('jb-full')}
  full.textContent=box.classList.contains('jb-full')||document.fullscreenElement===box?'Exit':'Fullscreen';
 });
 box.onfullscreenchange=()=>full.textContent=document.fullscreenElement===box?'Exit':'Fullscreen';
 controls.append(button('−',()=>zoom(.8)),percent,button('+',()=>zoom(1.25)),button('Fit',fit),full);
 const observer=new ResizeObserver(fit);observer.observe(viewport);fit();
 viewport.onwheel=e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const r=viewport.getBoundingClientRect();zoom(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top)};
 viewport.onkeydown=e=>{
  if(e.target!==viewport)return;
  const keys={ArrowUp:()=>y+=40,ArrowDown:()=>y-=40,ArrowLeft:()=>x+=40,ArrowRight:()=>x-=40,'+':()=>zoom(1.2),'=':()=>zoom(1.2),'-':()=>zoom(.8),'0':fit};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]();paint()}
 };
 const pointers=new Map();
 viewport.onpointerdown=e=>{if(e.button!==0||e.target.closest('a'))return;viewport.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)};
 viewport.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);if(!prev)return;
  const other=[...pointers.values()].find(p=>p.pointerId!==e.pointerId);
  if(other){
   const dist=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);
   const r=viewport.getBoundingClientRect();zoom(dist(e)/Math.max(1,dist(prev)),other.clientX-r.left,other.clientY-r.top);
  }else{x+=e.clientX-prev.clientX;y+=e.clientY-prev.clientY;paint()}
  pointers.set(e.pointerId,e);
 };
 viewport.onlostpointercapture=viewport.onpointerup=viewport.onpointercancel=e=>pointers.delete(e.pointerId);
}
const css=make('style');
css.textContent=`
.jb{display:block;clear:both;box-sizing:border-box;background:var(--bg);color:var(--text);border:1px solid #8885;margin:22px 0;padding:12px;font:14px/1.55 Inter,system-ui,sans-serif;letter-spacing:normal;min-width:0;overflow:hidden}
.jb *{box-sizing:border-box}.jb .jb-tools{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:0 0 8px}
.jb :is(button,select,input){font:inherit;font-size:13px;letter-spacing:normal;padding:6px 9px;color:inherit;background:var(--bg);border:1px solid #8885;border-radius:4px;max-width:100%;min-height:34px;cursor:pointer}
.jb input{flex:1 1 150px;min-width:0;cursor:text}.jb :is(button:hover,button[aria-pressed=true]){background:#87b09430;border-color:#87b094}
.jb :is(small,output){display:block;color:var(--muted);font:12px/1.6 ui-monospace,monospace}
.jb-results{overflow:auto;max-height:68vh}.jb-results section{margin:8px 0;padding:0;border:0}.jb-title{display:block;margin:8px 0}
.jb .jb-results table{display:table;width:100%;font:inherit;border-collapse:collapse;margin:0}.jb .jb-results :is(td,th){min-width:100px;text-align:left;padding:9px;border-bottom:1px solid #8884}
.jb-gallery .jb-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:10px}
.jb-kanban{display:flex;gap:10px}.jb-kanban section{flex:0 0 min(220px,85%)}.jb-item{border:1px solid #8884;padding:10px;margin-bottom:8px;overflow-wrap:anywhere}
.jb-list .jb-item{border-width:0 0 1px}.jb-list small{display:inline;margin-left:12px}
.jb .jb-item img{width:100%;height:135px;object-fit:cover;margin:0 0 6px}
.jb-viewport{position:relative;overflow:hidden;touch-action:none;cursor:grab;user-select:none;height:clamp(300px,52vh,540px);background:radial-gradient(#8884 .8px,transparent 1px) 0 0/16px 16px}
.jb-viewport:active{cursor:grabbing}.jb-plane{position:absolute;inset:0 auto auto 0;transform-origin:0 0}
.jb .jb-plane>img{display:block;max-width:none!important;width:auto!important;height:auto!important;margin:0!important}
.jb-plane>svg{position:absolute;overflow:visible!important;z-index:1;pointer-events:none}
.jb-node,.jb-group{position:absolute;white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;border:2px solid #87b094;border-radius:7px;overflow:auto;background:var(--bg);z-index:2;font-size:16px}
.jb-group{background:#87b09412;z-index:0;padding:5px 10px}.jb-node a{cursor:pointer}
.jb:fullscreen,.jb.jb-full{position:fixed;inset:0;z-index:11000;max-width:none!important;width:100%!important;height:100dvh;margin:0;display:flex;flex-direction:column}
.jb:is(:fullscreen,.jb-full) .jb-viewport{flex:1;min-height:0}
`;
let publicIndex;
async function json(url){
 const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('Unavailable');return r.json();
}
async function mount(a){
 const box=make('div','jb','Loading…');
 const host=a.parentElement.tagName==='P'&&a.parentElement.textContent.trim()===a.textContent.trim()?a.parentElement:a;
 host.replaceWith(box);
 async function render(){
  box.textContent='Loading…';
  try{
   const data=await json(a.href);
   if(data.version!==1||!['canvas','base','drawing'].includes(data.kind))throw Error('Format');
   let rows=[];
   if(data.kind==='base'||data.nodes?.some(x=>x.type==='file'||x.parts?.some(p=>p.note))){
    publicIndex??=json(origin+'notes.json').then(d=>publicRows(d.notes,'id')).catch(err=>{publicIndex=null;throw err});
    rows=await publicIndex;
   }
   box.replaceChildren();
   if(data.kind==='base')collection(box,data,rows);else await board(box,data,rows);
  }catch{box.replaceChildren(make('span','','Unable to load this view. '),button('Retry',render))}
 }
 await render();
}
function scan(node){
 if(!node.querySelectorAll)return;
 for(const a of node.querySelectorAll('a[href$=".board.json"]')){
  if(!a.isConnected||!a.closest('article.article,.note-main')||a.closest('.jb,.comments,.preview')||!/^https:\/\/jeffnet\.blog\/attachments\/[a-f0-9]{64}\.board\.json$/.test(a.href))continue;
  if(!css.isConnected)document.head.append(css);
  mount(a);
 }
}
const root=document.getElementById('app');
if(root){
 scan(root);
 new MutationObserver(events=>{for(const e of events)for(const n of e.addedNodes)if(n.nodeType===1&&!n.closest('.jb'))scan(n)}).observe(root,{childList:true,subtree:true});
}
})();

function todayLocal() {
  return nowStamp().slice(0, 10);
}
function nowTime() {
  return nowStamp().slice(11);
}
function entryStamp(entry) {
  const time = /^\d{1,2}:\d{2}$/.test(entry.time || "") ? entry.time.padStart(5, "0") : "00:00";

  return String(entry.date || "") + " " + time;
}

// Format matches entryStamp, e.g. 2026-12-04 21:30.
// JEFFNET publication dates use India Standard Time, including on devices abroad.
function nowStamp() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16).replace("T", " ");
}

// A post dated in the future is "scheduled": it stays hidden until its day (and time, if it has one).
function isScheduled(post) {
  return Boolean(post && post.date) && entryStamp(post) > nowStamp();
}
function tagParts(tag) {
  return String(tag).replace(/^#/, "").split("/").map(function (part) { return part.trim(); }).filter(Boolean);
}

function tagKey(tag) {
  return tagParts(tag).join("/").toLowerCase();
}

// Does a tag sit on the wanted tag or inside it ("technology/linux" is inside "technology")?
function tagWithin(tag, wanted) {
  const key = tagKey(tag);
  const want = tagKey(wanted);

  return key === want || key.indexOf(want + "/") === 0;
}
function relPlain(text) {
  return String(text)
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[\^[^\]]+\]/g, "")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|==|~~|`|\*|_)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
function kbarProp(value) {
  if (value === true) { return "yes true"; }
  if (value === false) { return "no false"; }

  return (Array.isArray(value) ? value.join(" ") : String(value)).toLowerCase();
}

function kbarParse(text) {
  const query = { terms: [], not: [], filters: [] };
  const re = /(-?)(?:([a-z][a-z0-9_]*):)?(?:"([^"]*)"|(\S+))/gi;
  let m;

  while ((m = re.exec(text))) {
    const negative = m[1] === "-";
    const field = (m[2] || "").toLowerCase();
    const value = (m[3] !== undefined ? m[3] : m[4] || "").toLowerCase();

    if (!value) { continue; }

    if (field && ["tag", "folder", "type", "maturity", "kind", "in", "before", "after", "template"].indexOf(field) !== -1) {
      query.filters.push({ field: field, value: value, negative: negative });
    } else if (field && !/^(https?|mailto)$/.test(field) && !/^\/\//.test(value)) {
      // Any other "name:value" looks at the template property of that name.
      query.filters.push({ field: "prop", key: field, value: value, negative: negative });
    } else {
      const word = field ? field + ":" + value : value;

      (negative ? query.not : query.terms).push(word);
    }
  }

  return query;
}

function kbarPlain(item) {
  if (item._plain === undefined) { item._plain = relPlain(item.body || "") ; }

  return item._plain;
}

// Search rows are immutable for the life of the loaded index. Allow old rows to be collected.
const searchFields = new WeakMap();
function foldSearch(value) {
  return String(value || "").normalize("NFKD").replace(/\p{M}+/gu,"").toLowerCase();
}
function indexedFields(item) {
  if (searchFields.has(item)) return searchFields.get(item);
  const name = foldSearch(item.title);
  const aliases = (item.aliases || []).map(foldSearch);
  const title = [name,...aliases].join(" ");
  const tags = foldSearch((item.tags || []).join(" "));
  const path = foldSearch((item.path || []).join("/"));
  const body = foldSearch(kbarPlain(item));
  const extra = foldSearch(Object.values(item.props || {}).map(kbarProp).join("\n"));
  const fields = {name,aliases,title,tags,path,body,hay:[title,tags,path,body,extra].join("\n")};
  searchFields.set(item,fields);
  return fields;
}
function kbarRun(items, text) {
  const q = kbarParse(text);
  q.terms = q.terms.map(foldSearch).filter(Boolean);
  q.not = q.not.map(foldSearch).filter(Boolean);
  const phrase = q.terms.join(" ");
  const titleOnly = q.filters.some(function (f) { return f.field === "in" && f.value === "title"; });

  if (!q.terms.length && !q.not.length && !q.filters.length) { return null; }

  const out = [];

  items.forEach(function (item) {
    const fields = indexedFields(item);
    const {name,aliases,title,tags,path} = fields;
    const body = titleOnly ? "" : fields.body;
    const hay = titleOnly ? title : fields.hay;

    for (let i = 0; i < q.filters.length; i += 1) {
      const f = q.filters[i];
      let ok = true;

      if (f.field === "tag") { ok = (item.tags || []).some(function (tag) { return tagWithin(foldSearch(tag), foldSearch(f.value)); }); }
      else if (f.field === "folder") { ok = path.indexOf(foldSearch(f.value)) !== -1; }
      else if (f.field === "type") { ok = f.value === "unsorted" ? !item.type : item.type === f.value; }
      else if (f.field === "maturity") { ok = item.maturity === f.value; }
      else if (f.field === "kind") { ok = item.kind === f.value; }
      else if (f.field === "template") { ok = item.template === f.value; }
      else if (f.field === "prop") {
        const props = item.props || {};
        const name = Object.keys(props).filter(function (k) { return k.toLowerCase() === f.key; })[0];

        // With no such property anywhere on this item, "name:value" still matches as plain words.
        ok = name ? (typeof props[name] === "number" ? String(props[name]) === f.value : kbarProp(props[name]).indexOf(f.value) !== -1) : hay.indexOf(f.key + ":" + f.value) !== -1;
      }
      else if (f.field === "before") { ok = !!item.date && String(item.date) < f.value; }
      else if (f.field === "after") { ok = !!item.date && String(item.date) > f.value; }

      if (f.field !== "in" && ok === f.negative) { return; }
    }

    if (q.not.some(function (word) { return hay.indexOf(word) !== -1; })) { return; }

    let score = !phrase ? 1 : name === phrase ? 100 : aliases.includes(phrase) ? 75 :
      name.startsWith(phrase) ? 40 : name.includes(phrase) ? 25 : 1;

    for (let i = 0; i < q.terms.length; i += 1) {
      const term = q.terms[i];

      if (hay.indexOf(term) === -1) { return; }

      if (title.indexOf(term) !== -1) { score += title.indexOf(term) === 0 ? 15 : 10; }
      if (!titleOnly && tags.indexOf(term) !== -1) { score += 6; }
      if (!titleOnly && path.indexOf(term) !== -1) { score += 3; }

      if (body) {
        let offset = 0;
        for (let hits=0; hits<5; hits++) {
          const next = body.indexOf(term,offset);
          if (next < 0) break;
          score++;
          offset = next + term.length;
        }
      }
    }

    out.push({ item: item, score: score });
  });

  out.sort(function (a, b) { return b.score - a.score || String(b.item.date).localeCompare(String(a.item.date)); });

  return { results: out, terms: q.terms };
}


function publicRows(rows,key){
 const invalid=new Set(),unique=new Map();
 for(const row of rows){
  if(!row||typeof row[key]!=='string')continue;
  const id=row[key];
  if(!/^[\w-]+$/.test(id)&&!(key==='slug'&&/^[\p{L}\p{N}_.-]+$/u.test(id)))continue;
  const blocked=o=>o&&(['draft','private','unlisted','hidden','disabled'].some(k=>/^(1|true|yes)$/i.test(String(o[k]).trim()))||
   ['published','publish','public','enabled'].some(k=>/^(0|false|no)$/i.test(String(o[k]).trim()))||
   /^(private|draft|unlisted|hidden|scheduled|disabled)$/i.test(String(o.status||o.visibility).trim()));
  const path=String(row.folder||'').split('/');
  if(blocked(row)||blocked(row.props)||isScheduled(row)||path.some(x=>/^private$/i.test(x.trim()))||
    (key==='id'&&(typeof row.folder!=='string'||row.folder.length>400||path.length>12||path.some(x=>!x.trim()||/^\.{1,2}$/.test(x.trim())||/[\\\x00-\x1f\x7f]/.test(x)))))invalid.add(id);
  else if(!unique.has(id))unique.set(id,row);
 }
 return [...unique.values()].filter(row=>!invalid.has(row[key]));
}

async function getPosts(){const rows=await loadPosts();if(!rows.length)blogPosts=null;return rows.length?rows:null}
// JEFFNET navigation. Kept inside the existing page bundles for standalone post compatibility.
(function navigation(){
const onNotes = typeof BLOG !== 'undefined' && typeof getIndex === 'function';
const blog = onNotes ? BLOG : (/^https?:$/.test(location.protocol) ? new URL(siteRoot || './',location.href).href.split('#')[0] : 'https://jeffnet.blog/');
const notes = onNotes ? location.origin+'/' : libNotesBase();
const dialog=document.createElement('dialog');
dialog.id='jn-find';
dialog.setAttribute('aria-label','Search JEFFNET and run commands');
dialog.innerHTML=`<header><input type="search" role="combobox" aria-autocomplete="list" aria-controls="jn-hits" aria-expanded="true" aria-label="Search writings and notes" placeholder="Search JEFFNET or type a dot for commands" autocomplete="off" spellcheck="false"><button aria-label="Close search">Esc</button></header>
<div class="jn-scopes"></div><div id="jn-hits" role="listbox" aria-label="Results"></div><footer role="status"></footer>`;
const style=document.createElement('style');
style.textContent=`
#jn-find{font:14px/1.45 Inter,system-ui,sans-serif;letter-spacing:normal;color:var(--text);background:var(--bg);border:1px solid #8886}
#jn-find small,#jn-find footer{font:12px/1.5 ui-monospace,monospace;color:var(--muted);letter-spacing:0}
body:has(#jn-find[open]){overflow:hidden}
#jn-find{box-sizing:border-box;width:min(625px,94vw);max-width:none;max-height:80dvh;margin:10dvh auto auto;padding:0;border-radius:12px;box-shadow:0 22px 80px #0003;overflow:hidden}
#jn-find[open]{display:flex;flex-direction:column}
#jn-find::backdrop{background:#12151066}
#jn-find header,#jn-find .jn-scopes{display:flex;align-items:center;gap:6px;padding:10px 14px;position:static;border:0;background:none;flex-wrap:wrap}
#jn-find input{flex:1;min-width:0;padding:6px 0;font:16px/1.5 Inter,system-ui,sans-serif;background:none;border:0;outline:none;color:inherit}
#jn-find header:focus-within{box-shadow:inset 0 -2px #87b094}
#jn-find button{font:inherit;cursor:pointer;background:none;color:inherit;border:1px solid #8885;border-radius:5px;padding:4px 8px}
#jn-find button:hover,#jn-find button[aria-pressed=true],#jn-find [aria-selected=true]{background:#87b09430}
#jn-hits{overflow:auto;overscroll-behavior:contain;padding:0 8px}
#jn-hits [role=option]{cursor:pointer;padding:10px;border-radius:6px;overflow-wrap:anywhere}
#jn-hits [aria-selected=true]{box-shadow:inset 3px 0 #87b094}
#jn-hits small,#jn-hits span{display:block;margin-top:3px}
#jn-hits span{font-size:13px;opacity:.88}
#jn-find footer{padding:10px 16px;border-top:1px solid #8884;text-align:left;margin:6px 0 0}
@media(max-width:580px){#jn-find{margin-top:3dvh;max-height:90dvh}#jn-find button{min-height:38px}#jn-find .jn-scopes{font-size:12px;padding:7px}}
`;
document.head.append(style);
document.body.append(dialog);
const input=dialog.querySelector('input'),list=dialog.querySelector('#jn-hits'),status=dialog.querySelector('footer'),scopes=dialog.querySelector('.jn-scopes');
let items=[],active=0,actions=[],pending=false,loaded=false,warning='';
function setQuery(q){ input.value=q;input.focus();draw(); }
for(const [label,q] of [['All',''],['Writings','kind:post '],['Notes','kind:note '],['Commands','.'],['Help','.help']]){
 const b=document.createElement('button');b.textContent=label;b.dataset.q=q;
 b.onclick=()=>setQuery(q.startsWith('.')?q:q+(input.value.startsWith('.')?'':input.value.replace(/^kind:(post|note)\s*/i,'')));
 scopes.append(b);
}
const templates=document.createElement('select');
templates.setAttribute('aria-label','Search by template');
templates.hidden=true;
templates.style.cssText='max-width:140px;font:inherit;color:inherit;background:var(--bg);border:1px solid #8885;padding:5px';
templates.onchange=()=>setQuery((input.value.startsWith('.')?'':input.value.replace(/(^|\s)template:\S+/gi,'').trim())+(templates.value?' template:'+templates.value+' ':''));
scopes.append(templates);
function go(url){dialog.close();location.assign(url)}
function theme(){dialog.close();document.querySelector('#theme-toggle,.theme-toggle')?.click()}
function random(){
 const pool=items.filter(i=>i.kind==='note'&&new URL(i.url).pathname!==location.pathname);
 if(pool.length)go(pool[Math.floor(Math.random()*pool.length)].url);
 else status.textContent=pending?'Still loading notes…':'No other public notes available.';
}
const commands=[
 ['.w','Search writings',()=>setQuery('kind:post ')],['.n','Search notes',()=>setQuery('kind:note ')],
 ['.theme','Switch light or dark theme',theme],['.random','Read a random note',random],
 ['.home','Home',()=>go(blog)],['.writing','Writing directory',()=>go(blog+'#/writing')],
 ['.notes','Notes directory',()=>go(notes)],['.projects','Projects',()=>go(blog+'#/projects')],
 ['.archive','Archive',()=>go(blog+'#/archive')],['.help','Keyboard shortcuts and filters',()=>setQuery('.help')]
];
function select(index){
 active=index;
 Array.from(list.children).forEach((row,i)=>row.setAttribute('aria-selected',String(i===index)));
 const row=list.children[index];
 if(row){input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'})}
 else input.removeAttribute('aria-activedescendant');
}
function add(title,detail,run,snippet){
 const row=document.createElement('div'),i=actions.length;actions.push(run);
 row.id='jn-hit-'+i;row.setAttribute('role','option');
 for(const [tag,value] of [['strong',title],['small',detail],['span',snippet]]){
  if(value){const el=document.createElement(tag);el.textContent=value;row.append(el)}
 }
 row.onclick=run;row.onpointermove=e=>{if(e.pointerType==='mouse'&&active!==i)select(i)};list.append(row);
}
function draw(){
 list.replaceChildren();actions=[];
 const raw=input.value.trim(),q=raw.toLowerCase();
 templates.value=raw.match(/(?:^|\s)template:(\S+)/i)?.[1]||'';
 for(const b of scopes.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.q===(q==='.help'?'.help':q.startsWith('.')?'.':input.value.match(/^kind:(?:post|note) /)?.[0]||'')));
 let count=0;
 if(q==='.help'){
  add('Navigation','↑ ↓ select · Enter open · Esc close',()=>setQuery(''));
  add('D · theme   /   ? · shortcuts','Type a dot to browse commands',()=>setQuery('.'));
  for(const f of ['tag:','folder:','in:title ','template:','before:','after:'])add(f,'Insert filter',()=>setQuery(f));
 }else{
  if(!q||q.startsWith('.')){
   const matches=commands.filter(([key,label])=>!q||key.startsWith(q)||label.toLowerCase().includes(q.slice(1)));
   for(const [key,label,fn] of matches.slice(0,q?Infinity:2))add(label,key,fn);
  }
  if(!q.startsWith('.')){
   const found=kbarRun(items,raw.replace(/(^|\s)path:/gi,'$1folder:'));
   const rows=found?found.results:items.map(item=>({item}));
   count=rows.length;
   for(const {item} of rows.slice(0,q?50:6)){
    const body=kbarPlain(item)||item.excerpt||'';
    const pos=Math.max(0,indexedFields(item).body.indexOf(found?.terms[0]||'')-38);
    add(item.title,[item.kind,...item.path,item.date].filter(Boolean).join(' / '),()=>go(item.url),q?(pos?'…':'')+body.slice(pos,pos+135):'');
   }
  }
 }
 status.textContent=[pending?'Loading…':warning,!actions.length?'No matches':count>50?'First 50 of '+count:count?count+' results':'','↑ ↓ move · Enter open · ? help'].filter(Boolean).join('   ');
 select(0);
}
async function load(){
 if(pending||loaded)return;
 pending=true;warning='';draw();
 const results=await Promise.allSettled([getPosts(),getIndex().then(rows=>{if(!j6Notes)throw Error('Notes unavailable');return rows;})]);
 items=[];
 results.forEach((result,i)=>{
  if(result.status!=='fulfilled'||!Array.isArray(result.value)){warning+=(i?'Notes':'Writings')+' unavailable. ';return}
  const kind=i?'note':'post';
  for(const row of publicRows(result.value,i?'id':'slug')){
   const id=i?row.id:row.slug;
   const array=v=>Array.isArray(v)?v:String(v||'').split(',').filter(Boolean);
   items.push({kind,title:String(row.title||id),aliases:array(row.aliases),tags:array(row.tags),path:String(row.folder||row.category||'').split('/').filter(Boolean),date:row.date||'',type:row.type||(i?'note':'post'),maturity:row.maturity,props:row.props,template:row.template,body:row.text||row.body||row.excerpt||'',url:i?notes+id:blog+'posts/'+encodeURIComponent(id)+'.html'});
  }
 });
 items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const names=[...new Set(items.map(i=>i.template).filter(t=>t&&/^[\w-]+$/.test(t)))].sort();
 templates.replaceChildren(new Option('Any template',''),...names.map(t=>new Option(t,t)));templates.hidden=!names.length;
 pending=false;loaded=!warning;if(dialog.open)draw();
}
function open(q=''){if(!dialog.open)dialog.showModal();setQuery(q);load()}
dialog.querySelector('header button').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
input.oninput=draw;
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.altKey||document.body.classList.contains('is-editor')||/^#\/(write|edit)/.test(location.hash))return;
 const k=e.key.toLowerCase(),mod=e.metaKey||e.ctrlKey;
 if(!dialog.open&&(e.target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||document.querySelector('dialog[open]')))return;
 if(mod&&!e.shiftKey&&k==='k'){dialog.open?dialog.close():open()}
 else if(mod)return;
 else if(!dialog.open&&k==='d'){theme()}
 else if(dialog.open&&k==='escape')dialog.close();
 else if(dialog.open&&e.target===input){
  if(k==='enter')actions[active]?.();
  else if(k==='?'&&!input.value)setQuery('.help');
  else if(actions.length&&['arrowdown','arrowup'].includes(k))select((active+(k==='arrowdown'?1:-1)+actions.length)%actions.length);
  else return;
 }else return;
 e.preventDefault();e.stopImmediatePropagation();
},true);
})();

show();
})();

/* "##" headings in a note get a link button while the pointer is on them. Clicking copies that section's address. */
(function () {
var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
var HEADS = ".note-main h2, .note-main h3";

function wanted(h) { return h && h.id && !h.classList.contains("comments-title") && !h.closest(".embed, .comments"); }

document.addEventListener("mouseover", function (event) {
var h = event.target.closest ? event.target.closest(HEADS) : null;

if (!wanted(h) || h.querySelector(".h-link")) { return; }

h.insertAdjacentHTML("beforeend", '<button type="button" class="h-link" aria-label="Copy link to this section" title="Copy link to this section">' + ICON + "</button>");
});

document.addEventListener("click", function (event) {
var button = event.target.closest ? event.target.closest(".note-main .h-link") : null;

if (!button) { return; }

var id = location.pathname.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "") || location.hash.replace(/^#\/?/, "");
var address = location.origin + "/" + id + "#" + encodeURIComponent(button.parentElement.id);

if (!navigator.clipboard) { prompt("Copy this link:", address); return; }

navigator.clipboard.writeText(address).then(function () {
button.classList.add("is-done");
setTimeout(function () { button.classList.remove("is-done"); }, 1600);
}, function () { prompt("Copy this link:", address); });
});
})();

/* JEFFNET Pergamon · shared light palette */
;(() => {
 if(typeof document==='undefined'||!document.head||typeof window==='undefined'||!window.matchMedia||typeof MutationObserver==='undefined') return;
 if(document.getElementById('jn-pergamon'))return;
 const root=document.documentElement,body=document.body,system=window.matchMedia('(prefers-color-scheme: dark)');
 const sheet=document.createElement('style');
 sheet.id='jn-pergamon';
 sheet.textContent="/* Pergamon · light only. The reader and site retain their type and layout. */\n@media screen {\nhtml:root,html:root body,html:root body #app,html:root body #app :is(.view,.article,.note-main){\n --bg:#F1EBDA!important;--text:#372211!important;--muted:#694E34!important;--border:#BDA785!important;\n --accent:#98291F!important;--pg-ink:#372211;--pg-sepia:#604527;--pg-bronze:#85643C;\n --pg-red:#98291F;--pg-flame:#954317;--pg-green:#535D36;--pg-gold:#B28A52;\n --pg-ivory:#FAF6EC;--pg-bone:#E4DBC7;--pg-edge:#85643C80;--pg-rule:#85643C57;\n --gold:#B28A52;--rust:#98291F;--p1-focus:#98291F;--p1-rust:#98291F;\n --p2-ink:#372211;--p2-link:#535D36;--p2-rule:#85643C57;--p2-hover:#98291F10;--p2-paper:#FAF6EC;\n --card-tint:#faf6ec!important;--grain:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMTUiIGhlaWdodD0iMjE1IiB2aWV3Qm94PSIwIDAgMjE1IDIxNSI+PGZpbHRlciBpZD0ibiI+PGZlVHVyYnVsZW5jZSB0eXBlPSJmcmFjdGFsTm9pc2UiIGJhc2VGcmVxdWVuY3k9Ii44IiBudW1PY3RhdmVzPSIzIiBzdGl0Y2hUaWxlcz0ic3RpdGNoIiBzZWVkPSIxNyIvPjxmZUNvbG9yTWF0cml4IHR5cGU9InNhdHVyYXRlIiB2YWx1ZXM9IjAiLz48L2ZpbHRlcj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWx0ZXI9InVybCgjbikiIG9wYWNpdHk9Ii4wODIiLz48L3N2Zz4=\")!important;--pg-fibres:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0NzMiIGhlaWdodD0iMzk3IiB2aWV3Qm94PSIwIDAgNDczIDM5NyI+PHBhdGggZD0iTTExIDYycTEgMSA5IC0xTTIgMzA4cTQgMyAyIC00TTM1NSAyOTRxNSAzIDYgMU0zNzggMTQzcTQgMiAyIDJNNDYzIDM1N3ExIDEgMyAtM00yNzAgMTQ2cTUgMSA2IC00TTIyNyAyNzNxMyAwIDkgLTFNMjA5IDIzOXE1IC0zIDMgLTJNNDM2IDgycTMgLTEgMiAtMk0xOTkgMjM3cTQgLTEgOCAtM000NTAgNzBxNSAtMiAyIDNNNDYwIDMycTIgLTMgMyAzTTI5OCAyODJxMiAwIDIgLTNNMTcgMjc3cTEgLTMgOSAyTTMxIDI0OXEzIC0yIDQgME0xNzMgMjM1cTQgMSA4IC00TTE2MiAyMTBxMSAtMyA0IC0yTTQzIDIxMnExIC0yIDQgLTJNOTcgMzg1cTMgLTIgNyAyTTMzMyAyMzNxNSAzIDggLTJNMTkzIDIzNHE0IC0yIDYgLTFNMjg1IDIyNXEzIDMgNCAtNE0yMTAgMjY5cTIgMCA3IC00TTE0MyAxNTZxNCAzIDggMU00NTIgMTg2cTIgLTMgMyAtMk0zNTcgMzM2cTIgLTIgNSAzTTIxMiAzODVxNCAxIDcgMk0zNzAgNTBxMiAwIDIgMU0xMzEgMTEzcTMgMyA0IDFNMTQwIDM4N3EzIC0zIDMgLTNNNDAxIDE2M3E1IDMgMiAtMk0xMDcgMTFxNCAzIDMgLTJNNDM2IDE1N3E1IDEgNCAtM00xMTYgMjRxMSAtMSA4IC0zTTI2NiAyNzdxMSAtMyA2IDJNMzcwIDMwNnEzIC0zIDkgME0xMTYgMzczcTUgLTEgNyAwTTM2MyAyNjJxMyAtMiA1IDBNMzE4IDQzcTIgMCAyIC0xTTI1MSAyOTVxNSAxIDggLTRNMTE4IDE5M3EyIDMgMiAyTTIzNCAzODRxNSAwIDkgLTNNMjE3IDQ1cTEgMSAyIC0xTTk3IDdxMSAtMyA0IDFNMzUyIDM4NXEzIC0yIDkgLTJNNDQwIDEwNXE0IC0zIDIgLTFNMTQ3IDExNHE1IDIgNCAtMk0yMDUgNDdxNCAxIDQgM00zODUgMzEwcTMgLTIgMiAwTTM3OCAzODJxNCAtMyAzIC0zTTMwOSAxMjVxNCAtMiA4IC0xTTIyOSAyNzdxNCAyIDcgM000NDIgMjQ0cTIgLTEgNyAtNE0zNDkgMTZxMyAxIDIgMk00NjIgMTg4cTIgLTMgOSAyTTQyNSA2N3EzIC0zIDUgLTNNMTEwIDExM3E1IC0xIDIgME0yMjYgMzE3cTMgLTEgNCAwTTEyMiAyMTFxMyAtMSA3IDNNMTUxIDM1NnE0IC0yIDcgLTFNODYgMjM3cTUgMSAyIC0yTTExMiAzNTVxMiAtMiA1IDNNMjEzIDE1MHExIC0yIDIgLTRNNDUwIDE2MHExIDAgMyAyTTI4NiAyNTJxMyAzIDUgLTNNODEgMTQxcTUgLTIgOCAtMU00NTAgMTk3cTQgMyAyIDBNNjcgMjc2cTIgLTMgOCAtMk0yMzIgNTNxMyAyIDggLTNNNDA0IDg2cTMgLTMgNiAzTTIyNyAxMXE0IDEgNyAzTTI3MSAyNjVxMSAtMiA4IDFNMjYgMTAxcTEgMSA1IC0yTTg3IDM0OXE0IC0zIDcgLTNNMzExIDM1MnE0IC0yIDUgLTNNNzEgMzUycTIgLTEgNiAzTTI1MCA0NHE0IDAgMiAzTTc0IDEzOHE0IDMgNSAxTTMyOCAxOTNxNCAtMyAzIDNNMzQxIDMxNnExIDEgOCAxTTMzMiAxMzVxMiAyIDggLTJNOTMgMTEwcTEgLTIgOSAzTTIxOSAzMXExIDEgMiAtMk0xNjcgNjlxMyAwIDcgLTFNMjM1IDE1N3ExIDAgNyAtNE0zNTcgMzhxMiAzIDQgLTFNNTEgMzczcTIgLTEgNiAzTTE5NiAzMTlxMSAxIDcgM00yNyAzNzhxMSAxIDQgLTJNMzg0IDE0OXExIDIgNCAzTTI5NSAxNzFxNCAyIDcgLTRNMzcxIDE4cTUgMCAzIC0xTTQwMCAxOHEyIDEgNSAtMk0zNDkgMzhxMiAtMyA1IC0xTTU5IDY5cTMgMyA2IC00TTI1IDM4NnE1IC0yIDkgLTJNNjMgMjk2cTIgMCA2IC0yTTI1MyA5MXE0IC0zIDUgLTRNMjcwIDE2NXEzIDIgOSAzTTQ1IDgycTUgMiAyIDFNMTY3IDE1MnE0IDAgOCAtNE02MiAyODBxMSAtMiA4IDJNMzc5IDI2N3ExIC0zIDIgMk00NiAyOHE0IDIgOCAtM00yOTUgMzc2cTMgMSAyIC00TTM4IDE5cTEgMyA2IDFNMTU2IDI5OXE0IDEgOCAzTTEwNSAxNzBxMyAwIDMgLTFNMTg1IDI1NHEzIC0xIDMgLTFNMTM2IDIxN3EyIC0yIDcgLTRNMjM2IDE0NHE0IC0xIDUgMU0xNDkgMTY0cTMgLTMgMyAtMk0yMjIgMzgycTUgLTMgNyAtMk00MDcgMzI5cTMgMSA0IDBNMTg1IDM2OXEyIC0yIDQgM00xNTkgMjBxMiAzIDcgLTRNNDkgMzA1cTQgMCAzIC00TTQyMCAyNDZxNCAwIDMgLTNNNzggMjE1cTMgLTEgNCAwTTk1IDI5cTUgLTIgOCAtNCIgc3Ryb2tlPSIjNzA0MjE2IiBzdHJva2Utd2lkdGg9IjAuNiIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC4xMTUiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xNzIgNjBoLjE1TTQyNCA5MGguMTVNMTMxIDI3NmguMTVNMTg2IDMxOWguMTVNMTUxIDI1M2guMTVNMjIgMzdoLjE1TTM4IDMwMmguMTVNMTYzIDM0M2guMTVNMzEwIDI0OWguMTVNNDQwIDI1M2guMTVNMTA5IDc3aC4xNU0xOTIgMzUzaC4xNU02MyA3MWguMTVNMjA2IDM1NWguMTVNNDIzIDM5MWguMTVNMTM1IDMyOGguMTVNNDU1IDc2aC4xNU0zMDkgMjc0aC4xNU0xODEgMzMwaC4xNU0yODMgMzg2aC4xNU0zNTQgNTNoLjE1TTE5NyAxN2guMTVNMjI4IDRoLjE1TTM5OSAzMjRoLjE1TTIzMyAzMmguMTVNNDQ5IDExNGguMTVNMTQ0IDI3M2guMTVNNzAgMjA3aC4xNU05NCA1OGguMTVNNDcwIDE0MGguMTVNMzcwIDEwMGguMTVNMTAxIDExN2guMTVNMTY3IDMzNGguMTVNNDAyIDIyNWguMTVNMzU0IDE2MGguMTVNMjU3IDE4MGguMTVNNjEgMTk3aC4xNU0zOTkgNjdoLjE1TTIxMyAzNjBoLjE1TTE0NSAzNzdoLjE1TTQ2MCAyODVoLjE1TTQxOCAyOTloLjE1TTk5IDIyaC4xNU0xNDQgMzY5aC4xNU0zNjYgMjQyaC4xNU0xMDcgMzUzaC4xNU0xMjUgNzFoLjE1TTQ0NyAxNzZoLjE1TTEyIDI0M2guMTVNMTgxIDE2NmguMTVNMjA2IDMzN2guMTVNODYgMTM2aC4xNU0yMDEgNDloLjE1TTIzMCA4NGguMTVNMzkzIDEyNWguMTVNNDU5IDEwMGguMTVNMTI1IDMzNmguMTVNNjcgNzhoLjE1TTU4IDI3aC4xNU0yOTMgMjEyaC4xNU0zODggMTM2aC4xNU0zNzkgMzY1aC4xNU0yNDkgMjcwaC4xNU00MjUgMTE0aC4xNU0xNTkgMTgwaC4xNU00MDMgODhoLjE1TTQ5IDIyM2guMTVNMTc0IDhoLjE1TTEwNyAxMzBoLjE1TTEyMSAyMTZoLjE1TTE2NSA4MGguMTVNNDQ0IDM3OWguMTVNNDM3IDE3N2guMTVNMTU4IDExM2guMTVNMjEzIDE4OWguMTVNMTg5IDI5aC4xNU0yMiAzNDhoLjE1TTQyNiAyNDNoLjE1TTQzMyAyMDJoLjE1TTM4MyAyMzRoLjE1TTY4IDM0NmguMTVNNjAgNWguMTVNOTAgMjM3aC4xNU0yMzYgMjY0aC4xNU00MzIgNTBoLjE1TTM1OSAxOWguMTVNMzE2IDI5aC4xNU0zMzYgMjQ3aC4xNU0yNjYgMzA3aC4xNU0xMDYgMjExaC4xNU0xOTUgMjg1aC4xNU04OSAzNzBoLjE1TTk4IDUyaC4xNU0zMDMgMTg0aC4xNU00MzIgMjBoLjE1TTQ2NCAzNTdoLjE1TTI1NiAxNTNoLjE1TTY5IDI5NWguMTVNMzI1IDIxNWguMTVNMjIgMjdoLjE1TTk1IDI1MGguMTVNNDQ1IDloLjE1TTQ0MCAxNTdoLjE1TTMzMiAxNTRoLjE1TTMzMyAxOGguMTVNMTY1IDEyM2guMTVNMjE0IDM1MWguMTVNMzkgMjA4aC4xNU05NSAxMjloLjE1TTMzNiAyNzNoLjE1TTQ0NiAyNDZoLjE1TTIwNSA5NmguMTVNMzQ0IDE0aC4xNU00NTIgNGguMTVNMjg2IDE3OWguMTVNOTEgMTg5aC4xNU00MTkgMTM4aC4xNU01MCA3N2guMTVNMzc0IDczaC4xNU0yOSAzOTBoLjE1TTIyNSA5NGguMTVNMTk2IDM3OGguMTVNMTU1IDIxNGguMTVNMzQ1IDEyOGguMTVNMTQ3IDEzMmguMTVNMTU2IDM4NWguMTVNOTUgNDVoLjE1TTEzOCAxNzdoLjE1TTM3NiAyOTBoLjE1TTIxMiAyMTJoLjE1TTE2OSAyMDdoLjE1TTM1NSAyNzdoLjE1TTIwMyAxNDhoLjE1TTM3NCAzNTRoLjE1TTE5MiAzMzBoLjE1TTE4OSAzMjFoLjE1TTQzMiAzMzFoLjE1TTUgODRoLjE1TTQ2MyAzMTVoLjE1TTE0OSAyODJoLjE1TTE3MyA2MGguMTVNMiAzOTBoLjE1TTU2IDExNmguMTVNMTYxIDEyMWguMTVNMzc1IDIxMmguMTVNMjg0IDE5NGguMTVNNDcgODdoLjE1TTM5MiAxNzJoLjE1TTQxNSAxNzZoLjE1TTE2NCAxNTloLjE1TTIxOCAxMDVoLjE1TTU2IDMzNmguMTVNNDQ2IDE0OWguMTVNMjY1IDYzaC4xNU00MDEgNjZoLjE1TTM2MCAzMjFoLjE1TTI5MyAzNTZoLjE1TTE3NCAxNzVoLjE1TTQyOCAxODFoLjE1TTEwNSAzMjJoLjE1TTI1MCAyNjRoLjE1TTM5MCAzMDhoLjE1TTEgMTQ0aC4xNU03MCAxNTNoLjE1TTI5MyAyMDRoLjE1TTQzMiAzMTZoLjE1TTQ1MiAyMTZoLjE1TTEwMiAzODloLjE1TTM5OSAzNDJoLjE1TTM2NyAxMDBoLjE1TTg3IDExaC4xNU0yMjcgMTNoLjE1TTEzNSA4OWguMTVNMTE5IDM0NWguMTVNMTY0IDEyMGguMTVNMTkwIDE4OGguMTVNMjM3IDM4NGguMTVNNDIzIDMwOGguMTVNMTc4IDMzMmguMTVNMjU2IDYxaC4xNU0zNDQgMTA4aC4xNU0zNjMgMjc5aC4xNU0xNTYgNjVoLjE1TTEzNSAxOTRoLjE1TTQ2NiAxMjVoLjE1TTQxMSAyNTFoLjE1TTEyMiAzNzNoLjE1TTE4MiAyNjRoLjE1TTI3NyAyNDZoLjE1TTMwOCAxMDNoLjE1TTIxMCAxNWguMTVNNDMxIDM1OWguMTVNMTIyIDE5OWguMTVNMTQ0IDM1NmguMTVNNTYgMjc5aC4xNU00NDYgMzA2aC4xNU0zNzIgMzYwaC4xNU0zNTEgMjkyaC4xNU0yMjQgMjk4aC4xNU0zODIgMTY4aC4xNU0yNzQgMTc5aC4xNU00MTkgMTA3aC4xNU0xNzYgNzZoLjE1TTE4MSAyMzFoLjE1TTE0NSAzNzRoLjE1TTYzIDgxaC4xNU0xNDMgMTk0aC4xNU00IDI4N2guMTVNMzk2IDI3MGguMTVNMTMxIDM0MGguMTUiIHN0cm9rZT0iIzZjNDExZSIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuMTQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvc3ZnPg==\");\n --pg-corner:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgdmlld0JveD0iMCAwIDMyIDMyIj48Y2lyY2xlIGN4PSIxNiIgY3k9IjE2IiByPSIxMiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMjUiIGZpbGw9Im5vbmUiLz48cGF0aCBkPSJNMzEuMDAgMTYuMDBMMTkuMTkgMTcuMzJMMjIuODkgMjIuODlMMTcuMzIgMTkuMTlMMTYuMDAgMzEuMDBMMTQuNjggMTkuMTlMOS4xMSAyMi44OUwxMi44MSAxNy4zMkwxLjAwIDE2LjAwTDEyLjgxIDE0LjY4TDkuMTEgOS4xMUwxNC42OCAxMi44MUwxNi4wMCAxLjAwTDE3LjMyIDEyLjgxTDIyLjg5IDkuMTFMMTkuMTkgMTQuNjhaIiBzdHJva2U9IiM5NDUyMjgiIHN0cm9rZS13aWR0aD0iMC41IiBmaWxsPSIjOTQ1MjI4IiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48Y2lyY2xlIGN4PSIxNiIgY3k9IjE2IiByPSIyIiBzdHJva2U9IiNmMWViZGEiIHN0cm9rZS13aWR0aD0iMSIgZmlsbD0iIzk4MjkxZiIvPjwvc3ZnPg==\");--pg-mark:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIiB2aWV3Qm94PSIwIDAgMTAwIDEwMCI+PGNpcmNsZSBjeD0iNTAiIGN5PSI1MCIgcj0iNDciIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIxLjgiIGZpbGw9Im5vbmUiLz48Y2lyY2xlIGN4PSI1MCIgY3k9IjUwIiByPSI0MyIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAuOCIgZmlsbD0ibm9uZSIvPjxjaXJjbGUgY3g9IjUwIiBjeT0iNTAiIHI9IjM1IiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMS4yNSIgZmlsbD0ibm9uZSIvPjxjaXJjbGUgY3g9Ijg5LjAiIGN5PSI1MC4wIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijg4Ljc1IiBjeT0iNTQuMzciIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODguMDIiIGN5PSI1OC42OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4Ni44MSIgY3k9IjYyLjg4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijg1LjE0IiBjeT0iNjYuOTIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODMuMDIiIGN5PSI3MC43NSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4MC40OSIgY3k9Ijc0LjMyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijc3LjU4IiBjeT0iNzcuNTgiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNzQuMzIiIGN5PSI4MC40OSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI3MC43NSIgY3k9IjgzLjAyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjY2LjkyIiBjeT0iODUuMTQiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNjIuODgiIGN5PSI4Ni44MSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI1OC42OCIgY3k9Ijg4LjAyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjU0LjM3IiBjeT0iODguNzUiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNTAuMCIgY3k9Ijg5LjAiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNDUuNjMiIGN5PSI4OC43NSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI0MS4zMiIgY3k9Ijg4LjAyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjM3LjEyIiBjeT0iODYuODEiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMzMuMDgiIGN5PSI4NS4xNCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIyOS4yNSIgY3k9IjgzLjAyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjI1LjY4IiBjeT0iODAuNDkiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMjIuNDIiIGN5PSI3Ny41OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxOS41MSIgY3k9Ijc0LjMyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjE2Ljk4IiBjeT0iNzAuNzUiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTQuODYiIGN5PSI2Ni45MiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxMy4xOSIgY3k9IjYyLjg4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjExLjk4IiBjeT0iNTguNjgiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTEuMjUiIGN5PSI1NC4zNyIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxMS4wIiBjeT0iNTAuMCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxMS4yNSIgY3k9IjQ1LjYzIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjExLjk4IiBjeT0iNDEuMzIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTMuMTkiIGN5PSIzNy4xMiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxNC44NiIgY3k9IjMzLjA4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjE2Ljk4IiBjeT0iMjkuMjUiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTkuNTEiIGN5PSIyNS42OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIyMi40MiIgY3k9IjIyLjQyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjI1LjY4IiBjeT0iMTkuNTEiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMjkuMjUiIGN5PSIxNi45OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIzMy4wOCIgY3k9IjE0Ljg2IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjM3LjEyIiBjeT0iMTMuMTkiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNDEuMzIiIGN5PSIxMS45OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI0NS42MyIgY3k9IjExLjI1IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjUwLjAiIGN5PSIxMS4wIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjU0LjM3IiBjeT0iMTEuMjUiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNTguNjgiIGN5PSIxMS45OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI2Mi44OCIgY3k9IjEzLjE5IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjY2LjkyIiBjeT0iMTQuODYiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNzAuNzUiIGN5PSIxNi45OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI3NC4zMiIgY3k9IjE5LjUxIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijc3LjU4IiBjeT0iMjIuNDIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODAuNDkiIGN5PSIyNS42OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4My4wMiIgY3k9IjI5LjI1IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijg1LjE0IiBjeT0iMzMuMDgiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODYuODEiIGN5PSIzNy4xMiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4OC4wMiIgY3k9IjQxLjMyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijg4Ljc1IiBjeT0iNDUuNjMiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PHBhdGggZD0iTTM1IDM0SDYyTTQ5IDM0VjYyUTQ5IDc1IDM3IDcwUTMxIDY4IDM0IDYyTTQwIDU3VjQwTDYyIDY2VjM2TTU3IDM1SDY3TTY2IDY1SDU4IiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMy40IiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNTYuMDAgMjQuMDBMNTEuMjcgMjQuNTNMNTIuNzYgMjYuNzZMNTAuNTMgMjUuMjdMNTAuMDAgMzAuMDBMNDkuNDcgMjUuMjdMNDcuMjQgMjYuNzZMNDguNzMgMjQuNTNMNDQuMDAgMjQuMDBMNDguNzMgMjMuNDdMNDcuMjQgMjEuMjRMNDkuNDcgMjIuNzNMNTAuMDAgMTguMDBMNTAuNTMgMjIuNzNMNTIuNzYgMjEuMjRMNTEuMjcgMjMuNDdaIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMC41IiBmaWxsPSIjOTgyOTFmIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjguMDAgNzQuMDBMNjQuODUgNzQuMzVMNjUuODQgNzUuODRMNjQuMzUgNzQuODVMNjQuMDAgNzguMDBMNjMuNjUgNzQuODVMNjIuMTYgNzUuODRMNjMuMTUgNzQuMzVMNjAuMDAgNzQuMDBMNjMuMTUgNzMuNjVMNjIuMTYgNzIuMTZMNjMuNjUgNzMuMTVMNjQuMDAgNzAuMDBMNjQuMzUgNzMuMTVMNjUuODQgNzIuMTZMNjQuODUgNzMuNjVaIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMC41IiBmaWxsPSIjOTgyOTFmIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L3N2Zz4=\");\n --pg-paper:var(--pg-fibres) 0 0/473px 397px repeat,var(--grain) 0 0/215px 215px repeat,radial-gradient(ellipse at 50% 42%,#FAF6EC 12%,#F1EBDA 66%,#E4DBC7 109%) #F1EBDA;\n --pg-leaf:var(--pg-corner) left 8px top 8px/14px 14px no-repeat,var(--pg-corner) right 8px top 8px/14px 14px no-repeat,var(--pg-corner) left 8px bottom 8px/14px 14px no-repeat,var(--pg-corner) right 8px bottom 8px/14px 14px no-repeat,var(--pg-fibres) 67px 23px/473px 397px repeat,var(--grain) 0 0/215px 215px repeat,radial-gradient(ellipse at 50% 40%,#fdf9ef 0%,#FAF6EC 55%,#f2ead6 100%) #FAF6EC;\n}\nhtml:root{background:#F1EBDA;accent-color:var(--pg-red);color-scheme:light}\nhtml:root body:not(.home-video,.home-photo,.home-color){color:var(--text);background:var(--pg-paper)!important;background-attachment:fixed!important;min-height:100vh}\nhtml:root body *:not(.as-stage,.as-stage *)::selection,html:root body.jr-reading .jh-page ::selection{color:#372211;background:#e9ca8e}\nhtml:root,html:root body :is(main,.view,.sidebar,.pa-left,.pa-right,.note-left,.note-side,.jr-context,.linkpeek,pre,dialog){scrollbar-color:#987249 transparent}\nhtml:root body :is(a,button,summary,input,textarea,select,[tabindex]):focus-visible{outline-color:var(--pg-red)!important}\nhtml:root body :is(.sidebar,.topbar,.note-left,.note-side,.pa-left,.pa-right,.pa-library,.side-library,.post-graph,.note-graph,.hp-side):not(.is-full){border-color:var(--pg-rule);box-shadow:none}\nhtml:root body :is(.sidebar,.topbar){background:var(--pg-paper)}\nhtml:root body :is(.pa-left,.pa-right,.note-left,.note-side,.hp-side,.note-layout,.pa-library,.side-library,.pa-tl,.pa-explore,.local-graph:not(.is-full)){background:transparent!important}\nhtml:root body :is(.view,.note-main,.article,.page,.hp-main,.note-layout,.note-side,.sidebar,.pa-left,.pa-right){color:var(--pg-ink)}\nhtml:root body:not(.home-video,.home-photo,.home-color) #app>.view:not(:has(.jh-page)),html:root body:not(.jr-reading) main:not(.editor) {background:transparent!important}\nhtml:root body.jr-reading .note-layout>.note-main.jh-page,\nhtml:root body.jr-reading[data-page=post] main#app>.view:has(.article.jh-page){\n background:var(--pg-leaf)!important;border-color:#a88b60!important;border-radius:0!important;\n box-shadow:inset 0 0 0 3px #f8f1e1,inset 0 0 0 4px #ae8c587d,inset 0 0 34px #92622612,0 5px 19px #603b1712!important\n}\nhtml:root body.jr-reading main#app>.view>.article.jh-page,html:root body.jr-reading main:has(.note-layout>.jh-page){background:transparent!important}\nhtml:root body:not(.jr-reading) main#app>.view:not(:has(.jh-page)){border-color:transparent!important;box-shadow:none!important}\nhtml:root body :is(.jh-page,.article,.note-main,.page,.ah-text,.colo,.hp-main) :is(h1,h2,h3,h4,h5,h6,math,.katex){color:var(--pg-ink)}\nhtml:root body.jr-reading .jh-page>:is(p:not(.meta,.crumbs,.aside,.linkrow),ul,ol,blockquote){color:var(--pg-ink)}\nhtml:root body :is(.jh-page,.page,.ah-text,.colo,.hp-main,.note-main,.article,.fl-intro,.dn-book) :is(p,li,td,dd,blockquote) a:not(.tag,.fn-ref,.fn-back,.h-link,.jh-icon,.hp-post){\n color:var(--pg-green)!important;text-decoration-color:#65704396!important\n}\nhtml:root body :is(.jh-page,.page,.ah-text,.colo,.hp-main,.note-main,.article,.fl-intro,.dn-book) :is(p,li,td,dd,blockquote) a:not(.tag,.fn-ref,.fn-back,.h-link,.jh-icon,.hp-post):is(:hover,:focus-visible){color:var(--pg-red)!important;text-decoration-color:currentColor!important}\nhtml:root body :is(.jh-page,.article,.note-main) :is(.fn-ref,.fn-back,.fn a,.h-link,.j6-section.active,.jn-anchor:target,.tag,.jh-tags a),\nhtml:root body :is(.site-name,.hp-title,.ah-title,.jh-maturity,.jw-sign,.pg-icon,.pg-greek,.article .pg-icon,.pa-crumbs a:last-child){color:var(--pg-red)!important}\nhtml:root body :is(.hp-nav,.topbar,.sidebar,.pa-left,.pa-right,.note-left,.note-side,.pa-crumbs,.crumbs,.jh-trail,.jh-bar,.jh-meta,.jw-tools,.jr-controls,.lg-tools,.hp-small,.pa-tools) :is(a,button,summary){color:var(--pg-sepia)}\nhtml:root body :is(.hp-nav,.sidebar,.pa-left,.pa-right,.note-left,.note-side,.jh-page,.page,.ah-text,.hp-main,.topbar,.p1-calendar,.jr-controls,.jw-tools,.jd5,.dn-book,.pa-tools,.colo) :is(a,button,summary):is(:hover,:focus-visible,[aria-current=\"page\"],[aria-pressed=true],.active,.is-current,.is-on),\nhtml:root body :is(.pa-left,.pa-right,.note-left,.note-side,.sidebar) :is(.is-current,.active,.is-active) a{color:var(--pg-red)!important;text-decoration-color:var(--pg-flame)!important}\nhtml:root body :is(.side-label,.hp-h,.note-contents h2,.pa-left h2,.pa-right h2,.note-left h2,.note-side h2,.pa-library h2,.side-library h2,.w-label,.comments-title){color:var(--pg-sepia)!important;border-color:var(--pg-edge)!important}\nhtml:root body :is(.pa-tl,.pa-site,.sidebar,.note-side,.note-left,.side-library,.pa-library) :is(.is-current,.active,.is-active,[aria-current=page]){border-color:var(--pg-red)!important;color:var(--pg-red)!important}\nhtml:root body :is(.meta,.aside,.jh-meta,.jh-detail,.jh-trail,.jw-info,.footnotes,.jn-sidenote,figcaption,.hp-post-excerpt,.hp-post-date,.hp-clock,.linkpeek-label,.linkpeek-text,.gd-note){color:var(--muted)}\nhtml:root body.jr-reading .jh-page>.jh-meta{background:#d4b27617;border-color:var(--pg-bronze)!important}\nhtml:root body.jr-reading .jh-bar,html:root body :is(.pa-crumbs,.hp-rule,.jh-more,.jh-tags,.jw-related,.jw-end,.footnotes){border-color:var(--pg-edge)!important}\nhtml:root body .jh-page .jh-meta>*+*{border-color:var(--pg-rule)!important}\nhtml:root body .jh-page .jh-bar .jh-icon:is([aria-expanded=true],:hover),html:root body .jr-meter,\nhtml:root body :is(.pa-tl,.note-contents) .j6-section::before{color:var(--pg-red)!important}\nhtml:root body .jr-meter,html:root body :is(.pa-tl,.note-contents) .j6-section::before{background:var(--pg-red)!important}\nhtml:root body .jh-page .jw-initial::first-letter{color:var(--pg-red)!important}\nhtml:root body :is(.jh-page,.ah-text,.colo,.page) blockquote{color:var(--pg-sepia);border-inline-start-color:var(--pg-bronze)!important;background-color:#a0763010;box-shadow:inset 2px 0 var(--pg-bronze)}\nhtml:root body :is(.jh-page,.page,.note-main,.article,.ah-text,.colo) hr{--border:var(--pg-edge)}\nhtml:root body :is(.jh-page,.page,.note-main,.article,.ah-text,.colo) hr::after{background-color:var(--pg-red)!important;opacity:.83}\nhtml:root body h1 .pg-icon{opacity:.92}\nhtml:root body .pg-icon svg[fill=\"#000\"]{fill:var(--pg-red)}\nhtml:root body :is(.page,.article,.note-main,.view,.jh-page) :is(.images img,.photo img,figure>img):not(.emoji,.icon,.view-banner){outline:1px solid var(--pg-edge);outline-offset:2px;box-shadow:0 4px 9px #52280c14}\nhtml:root body :is(.imgview,.lightbox){background:rgba(38,22,13,.94)!important;color:#faf6ec!important}\nhtml:root body :is(.imgview,.lightbox) figcaption{color:#e7d9c1!important}\nhtml:root body :is(.imgview,.lightbox) button{background:#382214;color:#faf6ec;border-color:#b28a52}\nhtml:root body :is(.jh-page,.note-main,.article,.page,.colo) :is(pre,code,kbd,samp){color:#502715;background-color:#eae0c9!important;border-color:var(--pg-rule)}\nhtml:root body :is(.jh-page,.note-main,.article,.page,.colo) pre code{background-color:transparent!important}\nhtml:root body pre :is(.token.keyword,.hljs-keyword,.hljs-title,.token.function){color:#83281e}\nhtml:root body pre :is(.token.string,.hljs-string,.token.attr-value){color:#425125}\nhtml:root body pre :is(.token.comment,.hljs-comment){color:#695339}\nhtml:root body :is(.jh-page,.note-main,.article,.page,.colo) :is(table,tr,td,th){border-color:var(--pg-rule)}\nhtml:root body :is(.jh-page,.note-main,.article,.page,.colo) th{background:#dfccaa61;color:#563017}\nhtml:root body :is(.jh-page,.note-main,.article,.page,.colo) tbody tr:nth-child(even){background:#ae7f3910}\nhtml:root body.jr-reading .jh-page .jn-callout{border-color:var(--pg-rule)!important;border-inline-start-color:var(--pg-bronze)!important;background-color:#ad803308!important}\nhtml:root body.jr-reading .jh-page :is(.jn-tip,.jn-success,.jn-note){border-inline-start-color:var(--pg-green)!important}\nhtml:root body.jr-reading .jh-page :is(.jn-danger,.jn-error,.jn-warning,.jn-caution,.jn-bug){border-inline-start-color:#913e32!important;background-color:#98291f08!important}\nhtml:root body.jr-reading .jh-page .jn-caption{color:var(--pg-sepia)}\nhtml:root body.jr-reading .jh-page :is(.jn-danger,.jn-error,.jn-warning,.jn-caution) .jn-caption{color:#913e32}\nhtml:root body :is(.tag,.tag-chip,.tag-chips a,.jh-tags a){background-color:transparent;border-color:var(--pg-rule);color:var(--pg-red)}\nhtml:root body :is(.linkpeek,.jr-settings,.jr-outline,.jr-stack,.jw-dialog,.jd5,.p1-card,.jh-meta .p1-drawer,.jn-pop,.fn-pop,#jn-find,.dn-card,.local-graph.is-full){\n color:var(--pg-ink)!important;background:var(--pg-paper)!important;border-color:var(--pg-bronze)!important;box-shadow:0 7px 22px #42230a20\n}\nhtml:root body :is(.linkpeek-title,.p1-card a,.jd5 button,.jr-settings button,.jr-outline a,.jw-dialog button,#jn-find input){color:var(--pg-ink)}\nhtml:root body :is(#jn-find,.jd5,.jw-dialog,.jr-settings) :is(input,select,textarea){accent-color:var(--pg-red);background-color:var(--pg-ivory);color:var(--pg-ink);border-color:var(--pg-edge);caret-color:var(--pg-red)}\nhtml:root body #jn-find :is(button:hover,button[aria-pressed=true],[aria-selected=true]),html:root body :is(.jd5,.jw-dialog,.jr-outline) button:hover{background:#98291f15!important;color:var(--pg-red)!important}\nhtml:root body :is(.jd5,#jn-find,.jw-dialog)::backdrop{background:#37221166}\nhtml:root body.jr-reading .p1-drop{--gold:var(--pg-red);--rust:var(--pg-flame);--gray:var(--pg-bronze);--darkgray:var(--pg-sepia);--hair:var(--pg-rule)}\nhtml:root body .p1-calendar .p1-d[data-a]>.p1-n{background-color:var(--pg-red)}\nhtml:root body .p1-calendar .p1-cursor{background-color:#98291f42}\nhtml:root body .p1-calendar :is(.p1-k,.p1-card a:hover){color:var(--pg-red)}\nhtml:root body #jn-hybrid{color:#98291f!important}\nhtml:root body #jn-hybrid .jn-orbit{color:#79542a}\nhtml:root body canvas.pg-canvas{--text:#412817;--muted:#6a4b2c;--bg:#f8f2e3;--accent:#98291f;--border:#9b7847;--p1-focus:#954317}\nhtml:root body :is(.lg-dot,.pg-note-dot){background-color:var(--pg-red);fill:var(--pg-red)}\nhtml:root body :is(.dn-sky,.dn-book){--wood:#5b381c;--fine:#77512d;--grainInk:#f1d7a6;--leaf0:#4a582f;--leaf1:#717944;--leaf2:#435334;--leaf3:#676839;--sprig:#868b52;--mist:#998f5d;--amber:#ad661a;--vein:#f9eed2}\nhtml:root body .dn-sky,html:root body .as-stage.as-day{background:var(--pg-paper)}\nhtml:root body .as-stage.as-day .as-star:is(:hover,:focus-visible,.as-focus),html:root body .as-stage.as-day button:hover{color:var(--pg-red)}\nhtml:root body .as-stage:not(.as-day) :focus-visible{outline-color:#dec18b!important}\nhtml:root body .as-stage:not(.as-day) .as-controls a{color:inherit}\nhtml:root body .dn-book .dn-actions button{color:var(--pg-red)}\nhtml:root body :is(.jd5,.jh-page,.page,.view,.note-main,.sidebar,.pa-right,.pa-left,.note-side,.note-left) :is(button,a,summary):hover{border-color:var(--pg-edge)}\nhtml:root body :is(.ah-title,.hp-title,.colo,.jw-end,.notfound,.empty){--pg-seal:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MjAiIGhlaWdodD0iMjA0IiB2aWV3Qm94PSIwIDAgNTIwIDIwNCI+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMjA0IDApIHNjYWxlKDEuMTIpIj48Y2lyY2xlIGN4PSI1MCIgY3k9IjUwIiByPSI0NyIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjEuOCIgZmlsbD0ibm9uZSIvPjxjaXJjbGUgY3g9IjUwIiBjeT0iNTAiIHI9IjQzIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMC44IiBmaWxsPSJub25lIi8+PGNpcmNsZSBjeD0iNTAiIGN5PSI1MCIgcj0iMzUiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIxLjI1IiBmaWxsPSJub25lIi8+PGNpcmNsZSBjeD0iODkuMCIgY3k9IjUwLjAiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODguNzUiIGN5PSI1NC4zNyIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4OC4wMiIgY3k9IjU4LjY4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijg2LjgxIiBjeT0iNjIuODgiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODUuMTQiIGN5PSI2Ni45MiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4My4wMiIgY3k9IjcwLjc1IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjgwLjQ5IiBjeT0iNzQuMzIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNzcuNTgiIGN5PSI3Ny41OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI3NC4zMiIgY3k9IjgwLjQ5IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjcwLjc1IiBjeT0iODMuMDIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNjYuOTIiIGN5PSI4NS4xNCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI2Mi44OCIgY3k9Ijg2LjgxIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjU4LjY4IiBjeT0iODguMDIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNTQuMzciIGN5PSI4OC43NSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI1MC4wIiBjeT0iODkuMCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI0NS42MyIgY3k9Ijg4Ljc1IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjQxLjMyIiBjeT0iODguMDIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMzcuMTIiIGN5PSI4Ni44MSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIzMy4wOCIgY3k9Ijg1LjE0IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjI5LjI1IiBjeT0iODMuMDIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMjUuNjgiIGN5PSI4MC40OSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIyMi40MiIgY3k9Ijc3LjU4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjE5LjUxIiBjeT0iNzQuMzIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTYuOTgiIGN5PSI3MC43NSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxNC44NiIgY3k9IjY2LjkyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjEzLjE5IiBjeT0iNjIuODgiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTEuOTgiIGN5PSI1OC42OCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxMS4yNSIgY3k9IjU0LjM3IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjExLjAiIGN5PSI1MC4wIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjExLjI1IiBjeT0iNDUuNjMiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTEuOTgiIGN5PSI0MS4zMiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxMy4xOSIgY3k9IjM3LjEyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjE0Ljg2IiBjeT0iMzMuMDgiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMTYuOTgiIGN5PSIyOS4yNSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIxOS41MSIgY3k9IjI1LjY4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjIyLjQyIiBjeT0iMjIuNDIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMjUuNjgiIGN5PSIxOS41MSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSIyOS4yNSIgY3k9IjE2Ljk4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjMzLjA4IiBjeT0iMTQuODYiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iMzcuMTIiIGN5PSIxMy4xOSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI0MS4zMiIgY3k9IjExLjk4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjQ1LjYzIiBjeT0iMTEuMjUiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNTAuMCIgY3k9IjExLjAiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNTQuMzciIGN5PSIxMS4yNSIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI1OC42OCIgY3k9IjExLjk4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjYyLjg4IiBjeT0iMTMuMTkiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNjYuOTIiIGN5PSIxNC44NiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI3MC43NSIgY3k9IjE2Ljk4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijc0LjMyIiBjeT0iMTkuNTEiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iNzcuNTgiIGN5PSIyMi40MiIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4MC40OSIgY3k9IjI1LjY4IiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9IjgzLjAyIiBjeT0iMjkuMjUiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODUuMTQiIGN5PSIzMy4wOCIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48Y2lyY2xlIGN4PSI4Ni44MSIgY3k9IjM3LjEyIiByPSIxLjEyIiBzdHJva2U9IiM5ODI5MWYiIHN0cm9rZS13aWR0aD0iMCIgZmlsbD0iIzk4MjkxZiIvPjxjaXJjbGUgY3g9Ijg4LjAyIiBjeT0iNDEuMzIiIHI9IjEuMTIiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwIiBmaWxsPSIjOTgyOTFmIi8+PGNpcmNsZSBjeD0iODguNzUiIGN5PSI0NS42MyIgcj0iMS4xMiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjAiIGZpbGw9IiM5ODI5MWYiLz48cGF0aCBkPSJNMzUgMzRINjJNNDkgMzRWNjJRNDkgNzUgMzcgNzBRMzEgNjggMzQgNjJNNDAgNTdWNDBMNjIgNjZWMzZNNTcgMzVINjdNNjYgNjVINTgiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIzLjQiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01Ni4wMCAyNC4wMEw1MS4yNyAyNC41M0w1Mi43NiAyNi43Nkw1MC41MyAyNS4yN0w1MC4wMCAzMC4wMEw0OS40NyAyNS4yN0w0Ny4yNCAyNi43Nkw0OC43MyAyNC41M0w0NC4wMCAyNC4wMEw0OC43MyAyMy40N0w0Ny4yNCAyMS4yNEw0OS40NyAyMi43M0w1MC4wMCAxOC4wMEw1MC41MyAyMi43M0w1Mi43NiAyMS4yNEw1MS4yNyAyMy40N1oiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwLjUiIGZpbGw9IiM5ODI5MWYiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02OC4wMCA3NC4wMEw2NC44NSA3NC4zNUw2NS44NCA3NS44NEw2NC4zNSA3NC44NUw2NC4wMCA3OC4wMEw2My42NSA3NC44NUw2Mi4xNiA3NS44NEw2My4xNSA3NC4zNUw2MC4wMCA3NC4wMEw2My4xNSA3My42NUw2Mi4xNiA3Mi4xNkw2My42NSA3My4xNUw2NC4wMCA3MC4wMEw2NC4zNSA3My4xNUw2NS44NCA3Mi4xNkw2NC44NSA3My42NVoiIHN0cm9rZT0iIzk4MjkxZiIgc3Ryb2tlLXdpZHRoPSIwLjUiIGZpbGw9IiM5ODI5MWYiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48cGF0aCBkPSJNMjAgODRRMTE0IDEwOCAxODMgNTAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjYiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDM1LjQ5IDg3LjQzKSByb3RhdGUoLTUzLjI1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDM1LjQ5IDg3LjQzKSByb3RhdGUoNDguNzUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNTAuNjQgODkuNzIpIHJvdGF0ZSgtNTUuNTApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNTAuNjQgODkuNzIpIHJvdGF0ZSg0Ni41MCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg2NS40NCA5MC44OCkgcm90YXRlKC01Ny43NSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg2NS40NCA5MC44OCkgcm90YXRlKDQ0LjI1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDc5Ljg5IDkwLjg5KSByb3RhdGUoLTYwLjAwKSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDc5Ljg5IDkwLjg5KSByb3RhdGUoNDIuMDApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoOTMuOTkgODkuNzYpIHJvdGF0ZSgtNjIuMjUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoOTMuOTkgODkuNzYpIHJvdGF0ZSgzOS43NSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMDcuNzUgODcuNTApIHJvdGF0ZSgtNjQuNTApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTA3Ljc1IDg3LjUwKSByb3RhdGUoMzcuNTApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTIxLjE2IDg0LjEwKSByb3RhdGUoLTY2Ljc1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEyMS4xNiA4NC4xMCkgcm90YXRlKDM1LjI1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEzNC4yMiA3OS41Nikgcm90YXRlKC02OS4wMCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMzQuMjIgNzkuNTYpIHJvdGF0ZSgzMy4wMCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNDYuOTQgNzMuODgpIHJvdGF0ZSgtNzEuMjUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTQ2Ljk0IDczLjg4KSByb3RhdGUoMzAuNzUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTU5LjMxIDY3LjA2KSByb3RhdGUoLTczLjUwKSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE1OS4zMSA2Ny4wNikgcm90YXRlKDI4LjUwKSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE3MS4zMyA1OS4xMCkgcm90YXRlKC03NS43NSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNzEuMzMgNTkuMTApIHJvdGF0ZSgyNi4yNSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg1MjAgMCkgc2NhbGUoLTEgMSkiPjxwYXRoIGQ9Ik0yMCA4NFExMTQgMTA4IDE4MyA1MCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuNiIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzUuNDkgODcuNDMpIHJvdGF0ZSgtNTMuMjUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzUuNDkgODcuNDMpIHJvdGF0ZSg0OC43NSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg1MC42NCA4OS43Mikgcm90YXRlKC01NS41MCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg1MC42NCA4OS43Mikgcm90YXRlKDQ2LjUwKSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDY1LjQ0IDkwLjg4KSByb3RhdGUoLTU3Ljc1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDY1LjQ0IDkwLjg4KSByb3RhdGUoNDQuMjUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNzkuODkgOTAuODkpIHJvdGF0ZSgtNjAuMDApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNzkuODkgOTAuODkpIHJvdGF0ZSg0Mi4wMCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg5My45OSA4OS43Nikgcm90YXRlKC02Mi4yNSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg5My45OSA4OS43Nikgcm90YXRlKDM5Ljc1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEwNy43NSA4Ny41MCkgcm90YXRlKC02NC41MCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMDcuNzUgODcuNTApIHJvdGF0ZSgzNy41MCkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMjEuMTYgODQuMTApIHJvdGF0ZSgtNjYuNzUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTIxLjE2IDg0LjEwKSByb3RhdGUoMzUuMjUpIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTM0LjIyIDc5LjU2KSByb3RhdGUoLTY5LjAwKSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEzNC4yMiA3OS41Nikgcm90YXRlKDMzLjAwKSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE0Ni45NCA3My44OCkgcm90YXRlKC03MS4yNSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNDYuOTQgNzMuODgpIHJvdGF0ZSgzMC43NSkiPjxwYXRoIGQ9Ik0wIDBROSAtOCAyMyAtM1ExNCA1IDAgME0wIDBMMjAgLTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjEiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNTkuMzEgNjcuMDYpIHJvdGF0ZSgtNzMuNTApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTU5LjMxIDY3LjA2KSByb3RhdGUoMjguNTApIj48cGF0aCBkPSJNMCAwUTkgLTggMjMgLTNRMTQgNSAwIDBNMCAwTDIwIC0zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xIiBmaWxsPSJub25lIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTcxLjMzIDU5LjEwKSByb3RhdGUoLTc1Ljc1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE3MS4zMyA1OS4xMCkgcm90YXRlKDI2LjI1KSI+PHBhdGggZD0iTTAgMFE5IC04IDIzIC0zUTE0IDUgMCAwTTAgMEwyMCAtMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjwvZz48dGV4dCB4PSIyNjAiIHk9IjE0NSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNlcmlmIiBmb250LXNpemU9IjIyIiBmaWxsPSIjNjA0NTI3Ij5FIFggICBMIEkgQiBSIEkgUzwvdGV4dD48dGV4dCB4PSIyNjAiIHk9IjE4MyIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9InNlcmlmIiBmb250LXNpemU9IjI5IiBmaWxsPSIjNjA0NTI3Ij5KdW1hbiBEZWVwIEJoYXJhdGk8L3RleHQ+PC9zdmc+\")}\nhtml:root body :is(.ah-title,.hp-title)::after{content:\"\";display:inline-block;vertical-align:middle;width:.86em;height:.86em;margin-left:.34em;background:var(--pg-mark) center/contain no-repeat}\nhtml:root body .colo::before,html:root body [data-jw=essay] .jw-end::after{content:\"\";display:block;width:min(100%,260px);height:102px;margin:22px auto;background:var(--pg-seal) center/contain no-repeat}\nhtml:root body .colo .props>div,html:root body .colo-swatches{border-color:var(--pg-edge)}\nhtml:root body :is(.notfound,.pg-lost)::before{content:\"\";display:block;width:100%;aspect-ratio:3/1;background:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI5MDAiIGhlaWdodD0iMzAwIiB2aWV3Qm94PSIwIDAgOTAwIDMwMCI+PHBhdGggZD0iTTIyIDIxMEg4NzhNNDUwIDEyVjI2N00xMjIgODVINzc4TTEyMiAxNTRINzc4IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC43IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjQ1IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMTc3LjAwIDU3LjAwTDE3MS40OSA1Ny42MkwxNzMuMjIgNjAuMjJMMTcwLjYyIDU4LjQ5TDE3MC4wMCA2NC4wMEwxNjkuMzggNTguNDlMMTY2Ljc4IDYwLjIyTDE2OC41MSA1Ny42MkwxNjMuMDAgNTcuMDBMMTY4LjUxIDU2LjM4TDE2Ni43OCA1My43OEwxNjkuMzggNTUuNTFMMTcwLjAwIDUwLjAwTDE3MC42MiA1NS41MUwxNzMuMjIgNTMuNzhMMTcxLjQ5IDU2LjM4WiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuNSIgZmlsbD0iIzg1NjQzYyIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTcyNC4wMCAxMTAuMDBMNzIxLjY0IDExMC4yNkw3MjIuMzggMTExLjM4TDcyMS4yNiAxMTAuNjRMNzIxLjAwIDExMy4wMEw3MjAuNzQgMTEwLjY0TDcxOS42MiAxMTEuMzhMNzIwLjM2IDExMC4yNkw3MTguMDAgMTEwLjAwTDcyMC4zNiAxMDkuNzRMNzE5LjYyIDEwOC42Mkw3MjAuNzQgMTA5LjM2TDcyMS4wMCAxMDcuMDBMNzIxLjI2IDEwOS4zNkw3MjIuMzggMTA4LjYyTDcyMS42NCAxMDkuNzRaIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC41IiBmaWxsPSIjODU2NDNjIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMzY4LjAwIDQ4LjAwTDM2NS42NCA0OC4yNkwzNjYuMzggNDkuMzhMMzY1LjI2IDQ4LjY0TDM2NS4wMCA1MS4wMEwzNjQuNzQgNDguNjRMMzYzLjYyIDQ5LjM4TDM2NC4zNiA0OC4yNkwzNjIuMDAgNDguMDBMMzY0LjM2IDQ3Ljc0TDM2My42MiA0Ni42MkwzNjQuNzQgNDcuMzZMMzY1LjAwIDQ1LjAwTDM2NS4yNiA0Ny4zNkwzNjYuMzggNDYuNjJMMzY1LjY0IDQ3Ljc0WiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuNSIgZmlsbD0iIzg1NjQzYyIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUzNC4wMCA3MS4wMEw1MjguNDkgNzEuNjJMNTMwLjIyIDc0LjIyTDUyNy42MiA3Mi40OUw1MjcuMDAgNzguMDBMNTI2LjM4IDcyLjQ5TDUyMy43OCA3NC4yMkw1MjUuNTEgNzEuNjJMNTIwLjAwIDcxLjAwTDUyNS41MSA3MC4zOEw1MjMuNzggNjcuNzhMNTI2LjM4IDY5LjUxTDUyNy4wMCA2NC4wMEw1MjcuNjIgNjkuNTFMNTMwLjIyIDY3Ljc4TDUyOC40OSA3MC4zOFoiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjUiIGZpbGw9IiM4NTY0M2MiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02MjMuMDAgMjAuMDBMNjIwLjY0IDIwLjI2TDYyMS4zOCAyMS4zOEw2MjAuMjYgMjAuNjRMNjIwLjAwIDIzLjAwTDYxOS43NCAyMC42NEw2MTguNjIgMjEuMzhMNjE5LjM2IDIwLjI2TDYxNy4wMCAyMC4wMEw2MTkuMzYgMTkuNzRMNjE4LjYyIDE4LjYyTDYxOS43NCAxOS4zNkw2MjAuMDAgMTcuMDBMNjIwLjI2IDE5LjM2TDYyMS4zOCAxOC42Mkw2MjAuNjQgMTkuNzRaIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC41IiBmaWxsPSIjODU2NDNjIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjAxLjAwIDE0MC4wMEwxOTcuODUgMTQwLjM1TDE5OC44NCAxNDEuODRMMTk3LjM1IDE0MC44NUwxOTcuMDAgMTQ0LjAwTDE5Ni42NSAxNDAuODVMMTk1LjE2IDE0MS44NEwxOTYuMTUgMTQwLjM1TDE5My4wMCAxNDAuMDBMMTk2LjE1IDEzOS42NUwxOTUuMTYgMTM4LjE2TDE5Ni42NSAxMzkuMTVMMTk3LjAwIDEzNi4wMEwxOTcuMzUgMTM5LjE1TDE5OC44NCAxMzguMTZMMTk3Ljg1IDEzOS42NVoiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjUiIGZpbGw9IiM4NTY0M2MiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02NTUuMDAgMTMxLjAwTDY1MC4yNyAxMzEuNTNMNjUxLjc2IDEzMy43Nkw2NDkuNTMgMTMyLjI3TDY0OS4wMCAxMzcuMDBMNjQ4LjQ3IDEzMi4yN0w2NDYuMjQgMTMzLjc2TDY0Ny43MyAxMzEuNTNMNjQzLjAwIDEzMS4wMEw2NDcuNzMgMTMwLjQ3TDY0Ni4yNCAxMjguMjRMNjQ4LjQ3IDEyOS43M0w2NDkuMDAgMTI1LjAwTDY0OS41MyAxMjkuNzNMNjUxLjc2IDEyOC4yNEw2NTAuMjcgMTMwLjQ3WiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuNSIgZmlsbD0iIzg1NjQzYyIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc3Ni4wMCA2My4wMEw3NzEuMjcgNjMuNTNMNzcyLjc2IDY1Ljc2TDc3MC41MyA2NC4yN0w3NzAuMDAgNjkuMDBMNzY5LjQ3IDY0LjI3TDc2Ny4yNCA2NS43Nkw3NjguNzMgNjMuNTNMNzY0LjAwIDYzLjAwTDc2OC43MyA2Mi40N0w3NjcuMjQgNjAuMjRMNzY5LjQ3IDYxLjczTDc3MC4wMCA1Ny4wMEw3NzAuNTMgNjEuNzNMNzcyLjc2IDYwLjI0TDc3MS4yNyA2Mi40N1oiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjUiIGZpbGw9IiM4NTY0M2MiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxjaXJjbGUgY3g9IjY4OCIgY3k9IjgzIiByPSI0MiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOSIgZmlsbD0ibm9uZSIvPjxjaXJjbGUgY3g9IjY4OCIgY3k9IjgzIiByPSIzOCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuNyIgZmlsbD0ibm9uZSIvPjxwYXRoIGQ9Ik03NDQuMDAgODMuMDBMNjk5LjkwIDg3LjkzTDcxMy43NCAxMDguNzRMNjkyLjkzIDk0LjkwTDY4OC4wMCAxMzkuMDBMNjgzLjA3IDk0LjkwTDY2Mi4yNiAxMDguNzRMNjc2LjEwIDg3LjkzTDYzMi4wMCA4My4wMEw2NzYuMTAgNzguMDdMNjYyLjI2IDU3LjI2TDY4My4wNyA3MS4xMEw2ODguMDAgMjcuMDBMNjkyLjkzIDcxLjEwTDcxMy43NCA1Ny4yNkw2OTkuOTAgNzguMDdaIiBzdHJva2U9IiM5YTc1NDEiIHN0cm9rZS13aWR0aD0iMC41IiBmaWxsPSIjOWE3NTQxIiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48Y2lyY2xlIGN4PSI2ODgiIGN5PSI4MyIgcj0iNyIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjEiIGZpbGw9IiM5ODI5MWYiLz48cGF0aCBzdHJva2UtZGFzaGFycmF5PSI0IDciIGQ9Ik04NiAyMTVDLTIgNzEgMjQ5IDQyIDIxOSAxNjBTNDUzIDI4MCA1NjMgMTQwUzg4MCA1OSA4NDYgMjE2IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4zIiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zMTIgMTk4TDU5OCAxODRMNTYwIDIyMFE0NDIgMjQyIDM1MyAyMjJaTTM2MiAyMDNMNTY0IDE5NE0zODEgMjExTDU1NiAyMDNNNDIxIDE5OVYzOE01MDMgMTkyVjc0TTQyMSA0MkwzNDQgMTkzTDUwMyA3OUw1OTIgMTg5TDY1MiAxNjNNNDIyIDYyTDUwNyA5NE00MzggNDRMNTMwIDE5MSIgc3Ryb2tlPSIjNTYzODIwIiBzdHJva2Utd2lkdGg9IjIuMyIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNDE5IDYwKSBzY2FsZSgxKSI+PHBhdGggZD0iTTAgMFEtNzYgODUgLTE1IDEyMVEtNDggMTA5IC0xMDQgMTIwUS0xMTYgNzYgLTc2IDEyWiIgc3Ryb2tlPSIjNjg0NjIxIiBzdHJva2Utd2lkdGg9IjIiIGZpbGw9IiNmNGVjZDgiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNSAwLjhRLTc2IDg1IC0yMS42IDExOS45MyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMTAgMS42US03OCA4NSAtMjcuMiAxMTkuODYiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTE1IDIuNDAwMDAwMDAwMDAwMDAwNFEtODAgODUgLTMyLjggMTE5Ljc5IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS0yMCAzLjJRLTgyIDg1IC0zOC40IDExOS43MiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMjUgNC4wUS04NCA4NSAtNDQuMCAxMTkuNjUiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTMwIDQuODAwMDAwMDAwMDAwMDAxUS04NiA4NSAtNDkuNTk5OTk5OTk5OTk5OTk0IDExOS41OCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMzUgNS42MDAwMDAwMDAwMDAwMDA1US04OCA4NSAtNTUuMTk5OTk5OTk5OTk5OTk2IDExOS41MSIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNDAgNi40US05MCA4NSAtNjAuOCAxMTkuNDQiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTQ1IDcuMlEtOTIgODUgLTY2LjQgMTE5LjM3IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS01MCA4LjBRLTk0IDg1IC03Mi4wIDExOS4zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS01NSA4LjhRLTk2IDg1IC03Ny42IDExOS4yMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNjAgOS42MDAwMDAwMDAwMDAwMDFRLTk4IDg1IC04My4xOTk5OTk5OTk5OTk5OSAxMTkuMTYiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTY1IDEwLjRRLTEwMCA4NSAtODguOCAxMTkuMDkiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTcwIDExLjIwMDAwMDAwMDAwMDAwMVEtMTAyIDg1IC05NC4zOTk5OTk5OTk5OTk5OSAxMTkuMDIiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTc1IDEyLjBRLTEwNCA4NSAtMTAwLjAgMTE4Ljk1IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDUwMiA5MCkgc2NhbGUoMC43MikiPjxwYXRoIGQ9Ik0wIDBRLTc2IDg1IC0xNSAxMjFRLTQ4IDEwOSAtMTA0IDEyMFEtMTE2IDc2IC03NiAxMloiIHN0cm9rZT0iIzY4NDYyMSIgc3Ryb2tlLXdpZHRoPSIyIiBmaWxsPSIjZjRlY2Q4IiBvcGFjaXR5PSIxIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTUgMC44US03NiA4NSAtMjEuNiAxMTkuOTMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTEwIDEuNlEtNzggODUgLTI3LjIgMTE5Ljg2IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS0xNSAyLjQwMDAwMDAwMDAwMDAwMDRRLTgwIDg1IC0zMi44IDExOS43OSIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMjAgMy4yUS04MiA4NSAtMzguNCAxMTkuNzIiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTI1IDQuMFEtODQgODUgLTQ0LjAgMTE5LjY1IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS0zMCA0LjgwMDAwMDAwMDAwMDAwMVEtODYgODUgLTQ5LjU5OTk5OTk5OTk5OTk5NCAxMTkuNTgiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTM1IDUuNjAwMDAwMDAwMDAwMDAwNVEtODggODUgLTU1LjE5OTk5OTk5OTk5OTk5NiAxMTkuNTEiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTQwIDYuNFEtOTAgODUgLTYwLjggMTE5LjQ0IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS00NSA3LjJRLTkyIDg1IC02Ni40IDExOS4zNyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNTAgOC4wUS05NCA4NSAtNzIuMCAxMTkuMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNTUgOC44US05NiA4NSAtNzcuNiAxMTkuMjMiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTYwIDkuNjAwMDAwMDAwMDAwMDAxUS05OCA4NSAtODMuMTk5OTk5OTk5OTk5OTkgMTE5LjE2IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS02NSAxMC40US0xMDAgODUgLTg4LjggMTE5LjA5IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS03MCAxMS4yMDAwMDAwMDAwMDAwMDFRLTEwMiA4NSAtOTQuMzk5OTk5OTk5OTk5OTkgMTE5LjAyIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS03NSAxMi4wUS0xMDQgODUgLTEwMC4wIDExOC45NSIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzNjIgMTA0KSBzY2FsZSgwLjU4KSI+PHBhdGggZD0iTTAgMFEtNzYgODUgLTE1IDEyMVEtNDggMTA5IC0xMDQgMTIwUS0xMTYgNzYgLTc2IDEyWiIgc3Ryb2tlPSIjNjg0NjIxIiBzdHJva2Utd2lkdGg9IjIiIGZpbGw9IiNmNGVjZDgiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNSAwLjhRLTc2IDg1IC0yMS42IDExOS45MyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMTAgMS42US03OCA4NSAtMjcuMiAxMTkuODYiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTE1IDIuNDAwMDAwMDAwMDAwMDAwNFEtODAgODUgLTMyLjggMTE5Ljc5IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS0yMCAzLjJRLTgyIDg1IC0zOC40IDExOS43MiIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMjUgNC4wUS04NCA4NSAtNDQuMCAxMTkuNjUiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTMwIDQuODAwMDAwMDAwMDAwMDAxUS04NiA4NSAtNDkuNTk5OTk5OTk5OTk5OTk0IDExOS41OCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tMzUgNS42MDAwMDAwMDAwMDAwMDA1US04OCA4NSAtNTUuMTk5OTk5OTk5OTk5OTk2IDExOS41MSIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNDAgNi40US05MCA4NSAtNjAuOCAxMTkuNDQiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTQ1IDcuMlEtOTIgODUgLTY2LjQgMTE5LjM3IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS01MCA4LjBRLTk0IDg1IC03Mi4wIDExOS4zIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTS01NSA4LjhRLTk2IDg1IC03Ny42IDExOS4yMyIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjAuOTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0tNjAgOS42MDAwMDAwMDAwMDAwMDFRLTk4IDg1IC04My4xOTk5OTk5OTk5OTk5OSAxMTkuMTYiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTY1IDEwLjRRLTEwMCA4NSAtODguOCAxMTkuMDkiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTcwIDExLjIwMDAwMDAwMDAwMDAwMVEtMTAyIDg1IC05NC4zOTk5OTk5OTk5OTk5OSAxMTkuMDIiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIwLjk1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjY2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNLTc1IDEyLjBRLTEwNCA4NSAtMTAwLjAgMTE4Ljk1IiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMC45NSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC42NiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PC9nPjxwYXRoIGQ9Ik00MjIgMzlRNDY1IDEyIDQ4OSAzMVE0NjAgMjYgNDIyIDUxWiIgc3Ryb2tlPSIjOTgyOTFmIiBzdHJva2Utd2lkdGg9IjEiIGZpbGw9IiM5ODI5MWYiIG9wYWNpdHk9IjEiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01NCAyMjNxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xNDcgMjI0cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjM1IDIyMnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTMxMyAyMjFxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zNjEgMjIwcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDU4IDIyMnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUzOCAyMjNxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02MTQgMjIxcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjg4IDIyMnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc1MyAyMjNxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01MiAyMjlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xMzEgMjI3cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjEyIDIzMHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTMwOCAyMjdxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zODIgMjI4cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDU2IDIzMXExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUyMiAyMjdxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01OTAgMjMwcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjc5IDIzMXExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc0MiAyMzBxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02MiAyMzRxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xNDUgMjM4cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjE0IDIzNHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTI4OCAyMzVxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zNzkgMjM4cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDM1IDIzOHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUzNyAyMzhxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01OTcgMjM1cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjY0IDIzOHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc0NiAyMzZxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik03OCAyNDRxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xMzIgMjQxcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjMzIDI0NXExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTMxMyAyNDNxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zNjcgMjQzcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDU5IDI0NXExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUzMSAyNDVxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01ODkgMjQ0cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjkwIDI0MnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTczNiAyNDVxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik01NyAyNDlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xNTcgMjQ4cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjM0IDI1MnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTI4MSAyNTJxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zNjEgMjUxcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDU5IDI0OHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUxNiAyNDlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02MDEgMjUxcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjg4IDI1MnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc2MiAyNDlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02NCAyNTlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xNDYgMjU1cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjI5IDI1OHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTMwMSAyNTlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zNTYgMjU1cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDM3IDI1OXExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUzNyAyNTlxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02MDAgMjU5cTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjg1IDI1NnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc1MCAyNTVxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik03NyAyNjZxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0xNTMgMjYycTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjM2IDI2NnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTI4NCAyNjNxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zODEgMjYzcTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNDM4IDI2NHExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTUxNiAyNjNxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik02MDYgMjYycTE0IC02IDMzIC0xdDM1IDAiIHN0cm9rZT0iIzg1NjQzYyIgc3Ryb2tlLXdpZHRoPSIxLjE1IiBmaWxsPSJub25lIiBvcGFjaXR5PSIwLjc0IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNNjY4IDI2NnExNCAtNiAzMyAtMXQzNSAwIiBzdHJva2U9IiM4NTY0M2MiIHN0cm9rZS13aWR0aD0iMS4xNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC43NCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTc1MSAyNjVxMTQgLTYgMzMgLTF0MzUgMCIgc3Ryb2tlPSIjODU2NDNjIiBzdHJva2Utd2lkdGg9IjEuMTUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNzQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvc3ZnPg==\") center/contain no-repeat}\nhtml:root body .notfound .notfound-art{display:none}\nhtml:root body.jr-reading .jh-page>.jh-bar,html:root body.jr-reading .jh-bar{border-bottom-color:var(--pg-red)!important}\nhtml:root body .jh-page :is(.jh-icon,.jh-trail a,.jh-meta button):is(:hover,:focus-visible,[aria-expanded=true]){color:var(--pg-red)!important}\nhtml:root body .jh-page .jh-trail [aria-current=page],html:root body .jh-page .jh-trail :last-child{color:var(--pg-red)}\nhtml:root body :is(.pa-left,.pa-right,.sidebar,.note-side,.note-left,.topbar) :is(.is-current,.is-active,[aria-current=page]):not(:where(.side-library *,.pa-library *)){box-shadow:inset 2px 0 var(--pg-red)}\nhtml:root body .jh-page .footnotes :target,html:root body .jh-page :is(.fn-flash,mark:not([class])){background-color:#e5bb694f}\nhtml:root body :is(.sidebar,.topbar,.jd5,.linkpeek,.jw-dialog,.dn-book,.jr-settings,.jr-outline,.jn-callout) a:hover{color:var(--pg-red)}\nhtml:root body .note-main .jh-bar .jh-trail a:hover{color:var(--pg-red)!important}\nhtml:root body :is(.page,.view,.jh-page) :is(.images img,.photo img):focus-visible{outline:2px solid var(--pg-red)}\n@media(max-width:700px){\n html:root body:not(.home-video,.home-photo,.home-color){background-attachment:scroll!important}\n html:root body.jr-reading .note-layout>.note-main.jh-page,html:root body.jr-reading[data-page=post] main#app>.view:has(.article.jh-page){background:var(--grain) 0 0/215px 215px repeat,linear-gradient(90deg,#f6efdc,#faf6ec 30%,#faf6ec 70%,#f6efdc)!important;box-shadow:inset 0 0 0 2px #f8f1e1,inset 0 0 0 3px #85643c38!important}\n}\n@media(prefers-reduced-motion:no-preference){\n html:root body:not(.is-editor) :is(.jh-bar,.jw-tools,.jd5,.pa-tl,.sidebar,.hp-nav,.note-contents,.jr-settings,.jn-callout) :is(button,a,summary){transition-property:color,background-color,box-shadow,text-decoration-color;transition-duration:150ms}\n html:root body #app>.view:not(:has(.jh-page)),html:root body .note-layout>.note-main{animation:pg-fade .22s ease-out}\n}\n@keyframes pg-fade{from{opacity:.66}to{opacity:1}}\n}\n@media print{\n html:root body{background:white!important;color:#25180e!important;overflow:visible!important}\n html:root body :is(.pa-left,.pa-right,.sidebar,.note-left,.note-side,.jh-icons,.jw-tools,.jr-controls,.p1-drop,.theme-toggle,.share,.comments,#jn-hybrid){display:none!important}\n html:root body #app,html:root body #app>.view,html:root body .note-layout,html:root body .note-layout>.note-main{display:block!important;overflow:visible!important;height:auto!important;max-height:none!important;width:auto!important;margin:0!important;box-shadow:none!important;background:none!important}\n html:root body :is(pre,figure,blockquote,.jn-callout,tr){break-inside:avoid}\n html:root body :is(h1,h2,h3,h4){break-after:avoid}\n}\n";
 function sync(){
  const theme=root.getAttribute('data-theme');
  const dark=theme?theme==='dark':system.matches;
  const editor=body.classList.contains('is-editor')||body.dataset.page==='edit'||body.dataset.page==='editor';
  const media=dark||editor?'not all':'all';
  if(sheet.media!==media)sheet.media=media;
 }
 sync();document.head.append(sheet);
 const watcher=new MutationObserver(sync);
 watcher.observe(root,{attributes:true,attributeFilter:['data-theme']});
 watcher.observe(body,{attributes:true,attributeFilter:['class','data-page']});
 system.addEventListener('change',sync);
})();
// Group 4.1 — only pass public index entries into this resolver.
function j41URL(raw,base){
 if(!raw||raw.startsWith('#'))return;
 try{
  const u=new URL(raw,base);
  if(u.username||u.password||[...u.searchParams.keys()].some(k=>!/^utm_(source|medium|campaign|term|content)$/i.test(k))||!/^https?:$/.test(u.protocol)||u.port)return;
  const p=decodeURIComponent(u.pathname);
  if(u.hostname==='notes.jeffnet.blog'){
   const legacy=p==='/'&&u.hash.match(/^#\/?([\w-]+)$/);
   if(legacy&&!legacy[1].startsWith('folder-'))return {kind:'note',id:legacy[1],hash:''};
   const n=p.match(/^\/(?:n\/([\w-]+)\.md|([\w-]+)(?:\.html)?\/?)$/);
   if(n&&!/^(edit|private|index|404)$/i.test(n[1]||n[2]))return {kind:'note',id:n[1]||n[2],hash:u.hash};
  }
  if(u.hostname==='jeffnet.blog'||u.hostname==='www.jeffnet.blog'||u.hostname==='notes.jeffnet.blog'){
   const m=p.match(/^\/posts\/([\p{L}\p{N}_.-]+?)(?:\.html|\/)?$/u);
   if(m)return {kind:'post',id:m[1],hash:u.hash};
  }
 }catch{}
}
function j41Find(rows,raw,kind){
 const norm=s=>String(s||'').trim().normalize('NFC').toLowerCase();
 const name=norm(raw).replace(/\.md$/,'');
 const pool=rows.filter(x=>!kind||x.kind===kind);
 let hits=pool.filter(x=>x.id===raw);
 if(!hits.length)hits=pool.filter(x=>norm(x.id)===name);
 if(!hits.length){
  const parts=name.split('/'),title=parts.pop(),folder=parts.join('/');
  hits=pool.filter(x=>{
   const dir=norm(x.folder||(x.path||[]).join('/'));
   const aliases=Array.isArray(x.aliases)?x.aliases:String(x.aliases||'').split(',');
   return (!folder||dir===folder||dir.endsWith('/'+folder))&&[x.title,...aliases].some(n=>norm(n)===title);
  });
  // Prefer a complete path and current title. Never guess between equally good candidates.
  const exactFolder=folder&&hits.filter(x=>norm(x.folder||(x.path||[]).join('/'))===folder);
  if(exactFolder.length)hits=exactFolder;
  const current=hits.filter(x=>norm(x.title)===title);
  if(current.length)hits=current;
 }
 return hits.length===1?hits[0]:hits.length?false:null;
}
function j41Links(root,rows,complete=true){
 function apply(node){
  if(node.closest('pre,code,.comments,.share,.jb,.jr-controls,.jw-tools,.see-also,.post-links,.jw-related'))return;
  const d=node.dataset,raw=node.getAttribute('href')||'',label=node.textContent.trim();
  const wiki=d.j41Target,kind=wiki?.match(/^(note|post):/i)?.[1].toLowerCase();
  const value=wiki?.replace(/^(note|post):/i,'').trim();
  const route=wiki?(/^https?:\/\/|^\//i.test(value)?j41URL(value,location.href):null):j41URL(raw,location.href);
  let item=route?j41Find(rows,route.id,route.kind):wiki?j41Find(rows,value,kind):null;
  if(item===false){
   if(complete&&wiki&&node.tagName==='A'){
    const span=document.createElement('span');span.className='wiki-missing wiki-ambiguous';span.title='Ambiguous link. Specify a folder or ID.';span.textContent=d.j41Label||wiki;node.replaceWith(span);
   }
   return;
  }
  if(!item)return;
  if(!complete&&wiki&&kind!=='note'&&!route&&node.tagName!=='A')return;
  const hash=d.j41Hash||route?.hash||'';
  const href=(item.kind==='post'?'https://jeffnet.blog/posts/'+encodeURIComponent(item.id)+'.html':'https://notes.jeffnet.blog/'+encodeURIComponent(item.id))+hash;
  const a=node.tagName==='A'?node:document.createElement('a');
  if(a!==node){Object.assign(a.dataset,d);a.textContent=label;node.replaceWith(a)}
  a.href=href;a.classList.remove('link-out','wiki-missing');a.classList.add('link-in');
  if(a.target==='_blank')a.removeAttribute('target');
  if(item.kind==='note')a.dataset.note=item.id;
  const auto=wiki?!d.j41Label:!d.j41Label&&(d.lazy||label===raw||label===route?.id||(item.kind==='note'&&(label==='note'||label.startsWith('note › ')))||label===route?.id+' › '+d.heading);
  const heading=d.j41Heading||d.heading||(label.startsWith('note › ')?label.slice(7):'');
  if(auto&&!a.children.length)a.textContent=(item.title||item.id)+(heading?' › '+heading:'');
 }
 const scan=box=>box.querySelectorAll('a[href],[data-j41-target]').forEach(apply);
 scan(root);
 if(!complete)return;
 const observer=new MutationObserver(changes=>{
  for(const change of changes)for(const child of change.addedNodes){
   if(child.nodeType===1&&child.matches('.embed-body,.embed-body *')){if(child.matches('a[href],[data-j41-target]'))apply(child);scan(child)}
  }
 });
 observer.observe(root,{childList:true,subtree:true});
}
function jdOffer(a,key,items){
 if(!a?.isConnected)return;
 a.jdItems={key,items};a.dispatchEvent(new Event('jd-ready'));
}
// Share in-flight manifests across article changes without tying a fetch to an old article.
const readerIndexes = new Map();
function readerIndex(origin) {
 const cached=readerIndexes.get(origin);
 if(cached && cached.until>Date.now())return cached.promise;
 const entry={until:Date.now()+60000};
 entry.promise=fetch(origin+'/reader-images/index.json',{cache:'no-cache'}).then(r=>{
   if(!r.ok)throw Error('Image index unavailable');
   return r.json();
 }).catch(()=>{
   if(readerIndexes.get(origin)===entry)readerIndexes.delete(origin);
   return {};
 });
 readerIndexes.set(origin,entry);
 return entry.promise;
}
;(function jeffnetReading(){
'use strict';
const doc=document,body=doc.body,root=doc.documentElement;
const sites=['https://notes.jeffnet.blog','https://jeffnet.blog'];
const framed=window!==window.top;
const small=matchMedia('(max-width: 850px)');
const el=(tag,cls='',text='')=>{const node=doc.createElement(tag);node.className=cls;node.textContent=text;return node};
function button(label,fn){
 const b=el('button','jr-btn',label);b.type='button';b.onclick=fn;return b;
}
function read(key){try{return localStorage.getItem('jr2:'+key)}catch{return null}}
function save(key,val){try{localStorage.setItem('jr2:'+key,String(val))}catch{}}
function target(raw){
 try{
  const u=new URL(raw,location.href);
  if(u.username||u.password||u.search)return;
  if(u.origin===sites[0]){
   const legacy=u.pathname==='/'&&u.hash.match(/^#\/?([\w-]+)$/);
   if(legacy){u.pathname='/'+legacy[1];u.hash=''}
   if(!/^\/[\w-]+\/?$/.test(u.pathname)||/^\/(?:edit|private|index|404)\/?$/i.test(u.pathname))return;
  }else if(u.origin!==sites[1]||!/^\/posts\/[\w.-]+\.html$/.test(u.pathname))return;
  return u.href;
 }catch{}
}
function foldRange(head){
 const siblings=[];
 for(let n=head.nextElementSibling;n;n=n.nextElementSibling){
  if((/^H[1-6]$/.test(n.tagName)&&n.tagName<=head.tagName)||n.matches('.share,.comments,.footnotes,.relations,.jr-end'))break;
  siblings.push(n);
 }
 return siblings;
}
const style=el('style');
style.textContent=`
.jr-controls,.jr-btn,.jr-settings,.jr-outline,.jr-stack,.jr-context{font:13px/1.5 Inter,system-ui,sans-serif;letter-spacing:normal;color:var(--muted)}
.jr-controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:10px 0 22px}
.jr-btn{cursor:pointer;background:transparent;border:0;padding:4px 0;min-height:30px;text-align:left}
.jr-btn:is(:hover,:focus-visible,[aria-pressed=true],[aria-current=true]){color:var(--text);text-decoration:underline;text-decoration-color:#87b094;text-underline-offset:4px}
.jr-settings,.jr-outline{background:var(--bg);color:var(--text);border:1px solid #8885;padding:16px;border-radius:7px;box-shadow:0 8px 28px #0002;position:fixed;inset:12vh 4vw auto auto;margin:0;width:min(315px,92vw);box-sizing:border-box;max-height:72dvh;overflow:auto;z-index:9000}
.jr-settings[hidden],.jr-outline[hidden],.jr-settings button[hidden]{display:none!important}.jr-settings label{display:flex;justify-content:space-between;align-items:center;margin:14px 0;gap:8px}
.jr-settings input{accent-color:#71927b;max-width:45%;padding:0}
.jr-settings .jr-btn,.jr-outline .jr-btn{display:block;width:100%;padding:6px;overflow-wrap:anywhere}
.jr-outline [aria-current=true]{background:#87b09422;border-inline-start:2px solid #87b094}
.jr-fold{margin-right:8px!important;font:16px/1 system-ui!important;color:var(--muted)!important;vertical-align:middle;width:16px}
.jr-fold:before{content:'⌄'}.jr-fold[aria-expanded=false]:before{content:'›'}
.jr-meter{position:fixed;inset:0 0 auto;height:2px;background:#87b094;transform-origin:left;pointer-events:none;z-index:5000}
body.jr-reading .read-progress,.jr-folded{display:none!important}
body.jr-reading :is(.article,.note-main){max-width:var(--jr-width,100%);margin-inline:auto;min-width:0;overflow-wrap:anywhere}
body.jr-custom :is(.article,.note-main) :is(p:not(.meta,.crumbs),li,blockquote){font-size:var(--jr-size);line-height:var(--jr-spacing)}
.jr-context{display:block;margin:4px 0 14px;overflow-wrap:anywhere}
.jr-clean :is(.note-left,.note-side,.pa-left,.pa-right,.comments,.share,.pa-crumbs,.sidebar,.back-link,.theme-toggle,.post-graph,.post-links){display:none!important}
.jr-clean .note-layout,body.jr-clean.post-app main#app{display:block!important}
body.jr-clean.post-app main#app>.view{max-width:var(--jr-width,720px)!important;margin:0 auto!important;height:100dvh!important;padding:32px 20px!important;box-sizing:border-box}
body.jr-clean.has-side main{max-width:none!important}body.jr-clean .note-main{max-width:var(--jr-width,720px)!important}
body.jr-reading :is(.article,.note-main) .jn-sidenote{box-sizing:border-box;float:none;clear:none;width:auto;max-width:100%;min-width:0;position:static;margin:1.15rem 0;padding:.65rem .9rem;font:14px/1.55 Inter,system-ui,sans-serif;letter-spacing:normal;overflow-wrap:anywhere;border:0;border-left:2px solid #87b094}
body.jr-reading .jn-sidenote :is(p,li){font:inherit!important;letter-spacing:normal;margin:.45em 0!important}
body.jr-reading .jn-sidenote>:last-child{margin-bottom:0!important}
body.jr-reading .jn-sidenote summary{cursor:pointer;line-height:1.45;margin:0}
body.jr-reading .jn-sidenote :is(pre,table,img){max-width:100%;overflow:auto}
body.jr-reading .jn-sidenote table{display:block}
body.jr-reading .jn-sidenote .jw-initial:first-letter{float:none;font:inherit}
body.jr-reading :is(.article,.note-main)>.jr-end{clear:right}
@media(min-width:851px){
 body.jr-reading :is(.article,.note-main).jr-rail{display:flow-root}
 body.jr-reading :is(.article,.note-main).jr-rail>details.jn-sidenote{float:right;clear:right;width:var(--jr-rail-width);margin:0 calc(-1 * var(--jr-rail-width) - 24px) 1.25rem 24px}
}
@media(min-width:1300px){
 body.jr-clean.post-app main#app>.view{max-width:none!important;padding-inline:max(24px,calc((100% - var(--jr-width,720px)) / 2))!important}
}
body.jr-reading :is(.article,.note-main)>p:not(.meta,.crumbs,.aside,.linkrow){margin-block:1em}
body.jr-reading :is(.article,.note-main)[data-jw=poetry]>p:not(.meta,.crumbs){margin-block:1.65em}
body.jr-reading :is(.article,.note-main)>:is(h2,h3,h4){margin-block:1.65em .55em}
body.jr-reading :is(.article,.note-main)>:is(h2,h3,h4)+p{margin-top:0}
body.jr-reading .jn-sidenote :is(h2,h3,h4){font:600 1em/1.45 system-ui;margin:.65em 0}
@media print{body.jr-reading :is(.article,.note-main).jr-rail>details.jn-sidenote{float:none;width:auto;margin:1rem 0}}
.jd5{box-sizing:border-box;color:var(--text,#292922);background:var(--bg,#f6f3eb);width:min(740px,94vw);max-height:87dvh;padding:22px 26px;border:1px solid #8885;border-radius:10px;overflow:auto;overscroll-behavior:contain;font:15px/1.55 Inter,system-ui,sans-serif;letter-spacing:normal;overflow-wrap:anywhere}
.jd5::backdrop{background:#10120fc2}
.jd5 *{box-sizing:border-box}
.jd5 .jd-row{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;margin:5px 0}
.jd5 nav.jd-row{border-bottom:1px solid #8885;margin:12px 0 18px;padding-bottom:9px}
.jd5 strong,.jd5 .jd-card a{font:normal 1.28rem/1.32 Georgia,serif;margin-right:auto}
.jd5>.jd-row:first-child strong{font-size:1.7rem}
.jd5 button,.jd5 small{font:13px/1.5 system-ui,sans-serif;color:var(--muted,#73756b);letter-spacing:normal}
.jd5 button{background:none;cursor:pointer;padding:5px 0;border:0;text-align:left}
.jd5 a,.jd5 button:hover,.jd5 button[aria-pressed=true]{color:inherit;text-decoration:underline;text-underline-offset:4px;text-decoration-color:#87b094}
.jd5 :focus-visible{outline:2px solid #87b094;outline-offset:3px}
.jd5 .jd-card{display:flow-root;border-top:1px solid #8884;margin-top:15px;padding-top:15px}
.jd5 .jd-card img{width:92px;height:78px;float:right;object-fit:cover;border-radius:4px;margin:5px 0 8px 14px}
.jd5 p,.jd5 blockquote{font:15px/1.6 Georgia,serif;margin:6px 0;letter-spacing:normal}
.jd5 blockquote{border-left:2px solid #87b094;padding-left:12px}
.jd5 .jd-plot{position:relative;width:100%;aspect-ratio:600/320;background:#879b870b;margin:10px 0}
.jd5 svg{position:absolute;inset:0;width:100%;height:100%;opacity:.45}
.jd5 button.jd-node{position:absolute;transform:translate(-50%,-50%);width:29%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid #8886;text-align:center;padding:7px;background:var(--bg,#f6f3eb);color:inherit;border-radius:6px}
.jd5 button.jd-center{background:#abc6aa;color:#192a1b}
@media(max-width:600px){.jd5{padding:14px}.jd5 .jd-plot{aspect-ratio:auto;height:265px}.jd5 .jd-card img{width:65px;height:65px}.jd5 button.jd-node{font-size:12px;padding:6px 3px}.jd5 .jd-row{gap:4px 10px}}
/* Group 6 · article typography and compact reading tools */
body.jr-reading :is(.article,.note-main)>.jw-tools{
 display:flex;flex-wrap:wrap;align-items:center;gap:3px 14px;margin:7px 0 19px;font:13px/1.5 Inter,system-ui,sans-serif}
body.jr-reading .jw-tools>.jr-controls{display:contents}
body.jr-reading .jw-tools>.jr-controls+.jw-button{margin-inline-start:auto}
body.jr-reading .jw-tools>.jw-info[hidden]{display:none}
body.jr-reading .jw-tools :is(.jr-btn,.jw-button){min-height:34px;transition:color .14s ease;text-underline-offset:4px}
body.jr-reading :is(.article,.note-main)>:is(p,li):not(.meta,.crumbs,.aside,.linkrow){text-wrap:pretty}
body.jr-reading :is(.crumbs,.pa-crumbs){font:12px/1.6 var(--font-mono,monospace);margin:0 0 14px;letter-spacing:.01em}
body.jr-reading :is(.pa-tl,.note-contents) ol{border-inline-start:1px solid var(--border);padding-inline-start:12px}
body.jr-reading :is(.pa-tl,.note-contents) li:is(.is-active,:has(>a[aria-current="location"])){
 color:var(--text);position:relative}
body.jr-reading :is(.pa-tl,.note-contents) li:is(.is-active,:has(>a[aria-current="location"]))::before{
 content:"";position:absolute;left:-13px;top:3px;bottom:3px;width:2px;background:var(--accent,#87b094)}
body.jr-reading :is(.pa-tl,.note-contents,.side-library,.pa-library) a[aria-current]{color:var(--text);font-weight:500}
body.jr-reading .j6-section{display:flex;justify-content:space-between;align-items:center;width:100%;font:inherit;letter-spacing:inherit;color:inherit;text-transform:inherit;background:none;border:0;cursor:pointer;padding:2px 0}
.j6-section::after{content:"⌄";font:16px/1 system-ui}.j6-section[aria-expanded=false]::after{content:"›"}
body.jr-reading .j6-folded>h2~*{display:none!important}
body.jr-reading :is(.pa-library,.side-library) summary{cursor:pointer}
body.jr-reading :is(.pa-library,.side-library) li.is-current>a{color:var(--text);font-style:italic}
body.jr-reading :is(.article,.note-main) img[data-j6]{height:auto;max-width:100%}
@media(max-width:700px){
 body.jr-reading :is(.article,.note-main)>.jw-tools{gap:2px 14px}
 body.jr-reading .jw-tools>.jr-controls{display:flex;width:100%;margin:0;gap:0 14px}
 body.jr-reading .jw-tools>.jr-controls+.jw-button{margin-inline-start:0}
 body.jr-reading .jw-tools :is(.jr-btn,.jw-button){min-height:40px}
 body.jr-reading :is(.article,.note-main)>.meta[data-count]::after{margin-inline-start:0}
 body.jr-reading .j6-section{min-height:42px}
}
@media(prefers-reduced-motion:reduce){body.jr-reading *,body.jr-reading{scroll-behavior:auto!important;transition:none!important}}
@media print{.jr-reading .jw-tools>.jr-controls{display:none!important}}
html[data-pg] body.jr-reading article.article>.jw-tools:not(:has(+hr))::after{
 content:"";flex:0 0 100%;height:22px;margin:10px 0 4px;pointer-events:none;
 background:var(--muted,currentColor);opacity:.78;
 --j6-line:linear-gradient(#0006,#0006);
 --j6-divider:var(--j6-line) left center / calc(50% - 25px) 1px no-repeat,var(--pg-orn,none) center center / 22px 22px no-repeat,var(--j6-line) right center / calc(50% - 25px) 1px no-repeat;
 -webkit-mask:var(--j6-divider);mask:var(--j6-divider)}
body.jr-reading article.article>.jw-tools+:is(h2,h3,h4){margin-top:16px!important}

.j7-trail{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding:16px 0;border-block:1px solid var(--border);margin:32px 0;font:14px/1.5 system-ui}
.j7-stage{color:var(--accent,#779c80)}
.jd5 .j7-plot circle:focus,.jd5 .j7-plot circle:hover{stroke:currentColor;stroke-width:3}
.jd5 .j7-plot+small{display:block;margin:8px 0}
.jd5 .j7-plot svg{max-height:44vh}
.jr-stack{position:fixed;inset:0 0 0 auto;width:var(--jr-panel);background:var(--bg);border-left:1px solid #8886;display:flex;flex-direction:column;z-index:7000;box-shadow:-5px 0 20px #0001}
.jr-stack iframe{border:0;flex:1;width:100%;min-height:0;color-scheme:normal}
.jr-stack[hidden],.jr-stack iframe[hidden]{display:none!important}
.jr-bar,.jr-tabs{display:flex;align-items:center;gap:14px;padding:6px 16px;border-bottom:1px solid #8884;overflow-x:auto;white-space:nowrap;flex:none}
.jr-bar a{margin-right:auto;color:inherit}
.jr-tabs button{max-width:200px;text-overflow:ellipsis;overflow:hidden;flex:none}
.jr-grip{position:absolute;inset:0 auto 0 -6px;width:12px;cursor:ew-resize;touch-action:none}
body.jr-drag iframe{pointer-events:none}
@media(min-width:851px){body.jr-split{margin-right:var(--jr-panel)!important;width:auto!important}
.jr-split .note-layout,.jr-split.post-app main#app{display:block!important}
.jr-split :is(.pa-left,.pa-right,.note-left,.note-side){display:none!important}
.jr-split.post-app main#app>.view{margin-inline:auto!important;max-width:760px!important}}
@media(max-width:850px){.jr-stack{width:100%;top:6dvh;border-radius:14px 14px 0 0;box-shadow:0 -20px 100px #0004}.jr-grip{display:none}.jr-btn{min-height:38px}.jr-split{overflow:hidden!important}}
@media print{.jr-controls,.jr-stack,.jr-fold,.jr-meter,.jr-settings,.jr-outline{display:none!important}.jr-folded{display:revert!important}}
/* JEFFNET P0. The same sheet is embedded in each public reader. */
body.jr-reading {
 --p0-serif:"Newsreader",Georgia,"Noto Serif",serif;
 --p0-sans:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;
 --p0-mono:"IBM Plex Mono",ui-monospace,monospace;
 --p0-xs:4px;--p0-sm:8px;--p0-md:16px;--p0-lg:24px;--p0-xl:32px;
 --p0-fast:120ms;--p0-normal:200ms;--p0-slow:300ms;--p0-ease:cubic-bezier(.2,.8,.2,1);
 --p0-pad:var(--p0-xl);--p0-width:720px;--p0-title:48px;
 --p0-size:1.1rem;--p0-leading:1.7;--p0-stack:1.87rem;
 --p0-frame:var(--p0-width);
}
body.jr-reading.jr-custom{
 --p0-size:var(--jr-size,1.1rem);--p0-leading:var(--jr-spacing,1.7);
 --p0-frame:calc(var(--jr-width,654px) + 66px)
}
@media screen {
 body.jr-reading main:has(.note-layout>.jh-page){
  width:100%;max-width:none;margin:0 auto;padding:40px 0 64px;border:0;background:none;box-shadow:none
 }
 body.jr-reading .note-layout>.note-main.jh-page::before{content:none}
 body.jr-reading .note-layout>.note-main.jh-page,
 body.jr-reading[data-page=post] main#app>.view:has(.article.jh-page){
  box-sizing:border-box;width:100%;min-width:0;max-width:var(--p0-frame);padding:8px var(--p0-pad) 32px;
  margin-inline:auto;border:1px solid var(--border);border-radius:0;
  background:var(--grain,none),var(--card-tint,transparent);background-size:220px 220px,auto;box-shadow:none
 }
 body.jr-reading .note-layout>.note-main.jh-page{position:relative;isolation:isolate}
 body.jr-reading main#app>.view>.article.jh-page{width:100%;max-width:none;padding:0;margin:0}
 body.jr-reading .view:has(.jh-page){letter-spacing:normal;word-spacing:normal}
 body.jr-reading:not(.post-app)[data-page=post] main#app>.view:has(.jh-page){margin-block:0 40px}
 body.jr-reading.jr-split.post-app main#app>.view:has(.jh-page){max-width:var(--p0-frame)!important}
 body.jr-reading.jr-clean .note-layout>.note-main.jh-page{max-width:var(--p0-frame)!important}
 body.jr-reading.jr-clean.post-app main#app>.view:has(.jh-page){padding-inline:max(12px,calc((100% - var(--jr-width,654px)) / 2))!important}
}
@media screen and (min-width:1100px){
 body.jr-reading:not(.jr-clean,.jr-split) .note-layout:has(>.jh-page),
 body.jr-reading.post-app:not(.jr-clean,.jr-split) main#app:has(.jh-page){
  display:grid;grid-template-columns:minmax(0,320px) min(var(--p0-frame),calc(100% - 370px)) minmax(0,320px);
  column-gap:5px;justify-content:center;align-items:start;max-width:none;padding:0;margin:0 auto
 }
 body.jr-reading.post-app:not(.jr-clean) main#app>.view:has(.jh-page){margin-block:40px 16px;height:calc(100dvh - 56px)}
 body.jr-reading .note-layout>.jh-page{grid-area:1/2;align-self:start}
 body.jr-reading :is(.pa-left,.pa-right,.note-left,.note-side){
  box-sizing:border-box;width:100%;max-width:320px;min-width:0;padding-inline:clamp(12px,calc(10vw - 98px),32px);
  overflow-wrap:anywhere;background:none;border:none;box-shadow:none
 }
 body.jr-reading.post-app :is(.pa-left,.pa-right){padding-top:96px}
 body.jr-reading .note-layout>:is(.note-left,.note-side){position:sticky;top:56px;padding-top:56px;max-height:calc(100dvh - 72px)}
 body.jr-reading .note-layout>.note-left{grid-area:1/1}
 body.jr-reading .note-layout>.note-side{grid-area:1/3}
}
@media screen and (max-width:1099px){
 body.jr-reading[data-page=post] main#app:has(.article.jh-page){padding-inline:0;padding-top:40px}
 body.jr-reading .note-layout:has(>.jh-page){display:flex;flex-direction:column;align-items:center;gap:0}
 body.jr-reading .note-layout>:is(.note-left,.note-side){width:100%;max-width:var(--p0-frame);padding-inline:var(--p0-pad);position:static}
}
@media screen and (max-width:800px){
 body.jr-reading{--p0-pad:12px;--p0-title:clamp(32px,7vw,48px)}
 body.jr-reading main:has(.note-layout>.jh-page){padding-top:0}
 body.jr-reading .note-layout>.note-main.jh-page,
 body.jr-reading[data-page=post] main#app>.view:has(.article.jh-page){border:none;padding-top:4px}
}
body.jr-reading :is(.article,.note-main).jh-page{
 font:400 var(--p0-size)/var(--p0-leading) var(--p0-sans);font-stretch:normal;font-variation-settings:normal;
 letter-spacing:normal;word-spacing:normal;overflow-wrap:anywhere;--tracking:normal
}
body.jr-reading .jh-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0;padding:0 0 8px;border-bottom:1px solid var(--text);color:var(--text)}
body.jr-reading .jh-bar .jh-trail,body.jr-reading .jh-bar .jh-trail :is(a,span,i){
 font:small-caps 400 15px/1.3 var(--p0-serif);font-variation-settings:normal;letter-spacing:.03em;
 text-transform:none;white-space:normal;overflow-wrap:anywhere
}
body.jr-reading .jh-bar .jh-trail{min-width:0;display:block}
.jh-bar .jh-trail i{font-style:normal;margin:0 .35em}
.jh-bar .jh-trail a{color:var(--muted);text-decoration:none}
.jh-bar .jh-trail a:hover,.jh-meta a:hover{text-decoration:underline}
.jh-bar .jh-icons{display:flex;align-items:center;gap:8px;flex:none}
body.jr-reading .jh-bar .pa-tools,body.jr-reading:has(.note-main.jh-page .jh-icons button:nth-child(3)) .theme-toggle,body.jr-reading .jh-page>h1 .pg-icon{display:none!important}
body.jr-reading :is(.jh-bar,.jh-meta) button{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:transparent;border:0;color:inherit;cursor:pointer;padding:0;font:inherit;min-height:30px;min-width:32px;transition:background-color var(--p0-fast)}
body.jr-reading .jh-bar .jh-icon{height:32px;width:32px}
.jh-bar .jh-icon svg{width:20px;height:20px}
body.jr-reading :is(.jh-bar,.jh-meta) button:is(:hover,:focus-visible,[aria-expanded=true]){background:#8882;border-radius:4px}
body.jr-reading :is(.article,.note-main).jh-page>h1{
 font:400 var(--p0-title)/1.04 var(--p0-serif)!important;letter-spacing:0!important;margin:32px 0 8px!important;
 font-variation-settings:normal!important;font-stretch:normal!important;overflow-wrap:anywhere;text-wrap:pretty
}
body.jr-reading .jh-page>.meta.jh-meta{
 display:flex;align-items:stretch;flex-wrap:wrap;gap:0;padding:0;margin:0 0 var(--p0-stack);
 border-block:1px solid var(--text);color:var(--muted);font:11.5px/1.4 var(--p0-mono);letter-spacing:normal
}
body.jr-reading .jh-page>.jh-meta:has(+.jh-detail){margin-bottom:0}
body.jr-reading .jh-page>.jh-detail{margin:8px 0 var(--p0-stack);font:11.5px/1.4 var(--p0-mono);color:var(--muted);letter-spacing:normal}
body.jr-reading .jh-page>.jh-meta>*{display:flex;align-items:center;box-sizing:border-box;min-height:30px;padding:0 12px;white-space:nowrap}
body.jr-reading .jh-page>.jh-meta>:first-child{padding-left:2px}
body.jr-reading .jh-page>.jh-meta>*+*{border-left:1px solid var(--border)}
body.jr-reading .jh-page>.jh-meta>.jh-tags{display:block;flex:1 1 0;min-width:0;overflow-x:auto;overflow-y:hidden;font:italic 15px/1.5 var(--p0-serif);padding-block:3px;scrollbar-width:thin}
body.jr-reading .jh-meta .jh-tags a{font:inherit;letter-spacing:normal;color:var(--accent,var(--text));text-decoration:underline;text-decoration-color:#8887;text-underline-offset:3px}
body.jr-reading .jh-page>.jh-meta>.jh-map{margin-left:auto}
body.jr-reading .jh-page>.jh-meta::after,body.jr-reading .jh-page>.jw-tools::after,body.jr-reading .jh-page:not(.jh-open)>:is(.jw-tools,.jr-controls){display:none!important;content:none!important}
body.jr-reading .jh-page.jh-open>:is(.jh-meta:not(:has(+.jh-detail)),.jh-detail){margin-bottom:6px}
body.jr-reading .jh-page.jh-open>.jw-tools .jw-info{flex:1 0 100%;color:var(--muted)}
@media(max-width:800px){
 body.jr-reading .jh-bar .jh-trail{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 body.jr-reading .jh-bar .pa-trail a:not(:first-child),body.jr-reading .jh-bar .pa-trail i:not(:first-of-type){display:none}
 body.jr-reading .jh-bar .jh-trail:has([aria-current=page])>:not(:first-child,[aria-current=page]){display:none}
 body.jr-reading .jh-bar .jh-trail:has([aria-current=page])>a:first-child::after{content:" › ";white-space:pre}
 body.jr-reading .jh-bar .jh-trail :is(a,span,i){white-space:nowrap}
 body.jr-reading .jh-page>.jh-meta>.jh-tags{order:9;flex-basis:100%;border-left:0;border-top:1px solid var(--border);padding-left:2px}
 body.jr-reading .jh-page>.jh-meta>*{padding-inline:8px}
}
body.jr-reading.jr-clean .jh-bar{display:flex!important;border-bottom-color:transparent}
body.jr-reading.jr-clean .jh-bar .jh-trail{visibility:hidden}
@media print{body.jr-reading .jh-bar,body.jr-reading .jh-page>.jh-meta>.jh-map,body.jr-reading .jh-page>.jw-tools{display:none!important}}

/* Keep the user's line breaks, poetry layout, font-size slider and folding. */
body.jr-reading .jh-page>:is(p:not(.meta,.crumbs,.aside,.linkrow),ul,ol,blockquote),
body.jr-reading .jh-page>:is(ul,ol) li{
 font:400 var(--p0-size)/var(--p0-leading) var(--p0-sans);letter-spacing:var(--p2-track);word-spacing:normal
}
body.jr-reading .jh-page>:is(p:not(.meta,.crumbs,.aside,.linkrow),ul,ol){margin-block:var(--p0-md)}
body.jr-reading .jh-page>:is(ul,ol){padding-inline-start:1.65em}
body.jr-reading .jh-page li>:is(ol,ul){margin-block:var(--p0-xs);padding-inline-start:1.4em}
body.jr-reading .jh-page li+li{margin-top:var(--p0-xs)}
body.jr-reading .jh-page[data-jw=poetry]>p:not(.meta,.crumbs){font-family:var(--p0-sans);margin-block:1.65em;text-align:start}
@media(min-width:801px){
 body.jr-reading:not(.jr-split) .jh-page:not([data-jw=poetry])>p:not(.meta,.crumbs,.aside,.linkrow):not(:has(br,math[display=block],.katex-display,img,video,iframe)){
  text-align:justify;text-align-last:start;hyphens:auto;hyphenate-limit-chars:6 3 3;text-wrap:wrap
 }
}
body.jr-reading .jh-page :is(code,pre,kbd,samp,math,.katex){hyphens:none;letter-spacing:normal;word-spacing:normal}
body.jr-reading .jh-page>:is(h2,h3,h4,h5,h6){
 font-family:var(--p0-serif)!important;font-weight:400!important;font-stretch:normal!important;
 font-variation-settings:normal!important;letter-spacing:0!important;text-transform:none;overflow-wrap:anywhere
}
body.jr-reading .jh-page>h2{font-size:30px!important;line-height:1.12!important;margin:32px 0 12px!important}
body.jr-reading .jh-page>h3{font-size:23px!important;line-height:1.2!important;font-style:italic!important;margin:24px 0 8px!important}
body.jr-reading .jh-page>:is(h4,h5,h6){font-size:15px!important;line-height:1.4!important;font-variant-caps:small-caps;letter-spacing:.05em!important;margin:24px 0 8px!important}
body.jr-reading .jh-page>:is(h2,h3,h4,h5,h6)+:is(p,ul,ol){margin-top:0}
body.jr-reading .jh-page:not(.jh-open)>:is(.jw-tools,.jr-controls)+:is(p,ul,ol,figure,h2,h3,h4,.cover){margin-top:0!important}
body.jr-reading[data-page=post] .article.jh-page:not([data-jw=essay])>h1~p:first-of-type:not(.jw-initial)::first-letter{
 float:none;margin:0;font:inherit;color:inherit
}
body.jr-reading .jh-page>:is(p,ol,ul,blockquote,.jn-callout) a:not(.h-link,.footnote-ref):not(:has(img)){
 text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 35%,transparent);text-decoration-thickness:1px;
 text-underline-offset:.2em;transition:color var(--p0-normal),text-decoration-color var(--p0-normal)
}
body.jr-reading .jh-page a:is(:hover,:focus-visible){text-decoration-color:currentColor!important}
body.jr-reading .jh-page>blockquote{font-style:italic;border-inline-start:2px solid var(--accent,var(--muted));padding:0 0 0 16px;margin:24px 0}
body.jr-reading .jh-page>:is(.jn-callout,.jn-file,figure,.cover,.embed,.code-block,pre,table,.table-wrap,math[display=block],.katex-display){margin:var(--p0-lg) 0;max-width:100%}
body.jr-reading .jh-page>.jn-callout{border:1px solid var(--border);border-left:2px solid var(--accent,var(--muted));border-radius:0;padding:12px 16px}
body.jr-reading .jh-page .jn-caption{font:small-caps 500 15px/1.4 var(--p0-serif);letter-spacing:.05em}
body.jr-reading .jh-page>.jn-callout>:last-child{margin-bottom:0}
body.jr-reading .jh-page :is(pre,code,kbd,samp){font-family:var(--p0-mono)}
body.jr-reading .jh-page :is(pre,math[display=block],.katex-display,.table-wrap){overflow-x:auto;max-width:100%}
body.jr-reading .jh-page pre{font-size:13px;line-height:1.6}
body.jr-reading .jh-page>table{display:block;overflow-x:auto;border-collapse:collapse;font-size:.94em;line-height:1.5}
body.jr-reading .jh-page table :is(th,td){padding:8px 12px;border-bottom:1px solid var(--border);text-align:start;vertical-align:top}
body.jr-reading .jh-page :is(img,video,iframe){max-width:100%}
body.jr-reading .jh-page :is(figure,.cover)>img{display:block;height:auto;margin:0 auto}
body.jr-reading .jh-page>p:has(>img:only-child,>a:only-child>img:only-child){margin-block:24px}
body.jr-reading .jh-page>p>img:only-child{margin-block:0}
body.jr-reading .jh-page>p:has(+p.aside){margin-bottom:0}
body.jr-reading .jh-page :is(figcaption,p.aside){margin-top:8px;font:italic 12px/1.5 var(--p0-sans);color:var(--muted)}
body.jr-reading .jh-page :is(.footnotes,.jn-sidenote),body.jr-reading .jh-page :is(.footnotes,.jn-sidenote) :is(p,li){font:13px/1.5 var(--p0-sans);letter-spacing:normal}
html body.jr-reading .jh-page>hr,html[data-pg] body.jr-reading .jh-page>.jw-tools+hr{margin:32px auto!important}
body.jr-reading :is(.note-left,.note-side,.pa-left,.pa-right) :is(h2.side-label,.j6-section,.side-block>h2,.note-contents>h2){
 font:small-caps 400 13px/1.3 var(--p0-serif)!important;font-variation-settings:normal;letter-spacing:.06em;text-transform:none
}
body.jr-reading :is(.pa-library,.pa-tl,.side-library,.note-contents) :is(summary,li>a){
 font:400 15.5px/1.3 var(--p0-serif);letter-spacing:normal;word-spacing:normal
}
body.jr-reading :is(.pa-library,.pa-tl,.side-library,.note-contents) :is(.is-current>a,a[aria-current]){font-style:italic;color:var(--text)}
@media(prefers-reduced-motion:reduce){body.jr-reading :is(.jh-page,.jh-bar) :is(button,a){transition:none!important}}
/* Three lines of body text tall, the width of the text. One hairline per day;
   a day with notes stands taller, new notes in ink and updates in rust above. */
.p1-calendar {
  --p1-pitch: 6px;
  --p1-labels: 1.05rem;
  --p1-pad: 0px;
  position: relative;
  height: 4.8rem;
  margin: 1.4rem 0 0.6rem;
  user-select: none;
  -webkit-user-select: none;
}
.p1-calendar[data-state="error"] {
  display: none;
}

.p1-scroll {
  --fade-l: 0px;
  --fade-r: 0px;
  height: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
  outline: none;
  cursor: default;
  -webkit-mask-image: var(--p1-mask);
  mask-image: var(--p1-mask);
  --p1-mask: linear-gradient(
    to right,
    transparent 0,
    #000 var(--fade-l),
    #000 calc(100% - var(--fade-r)),
    transparent 100%
  );
}
.p1-scroll::-webkit-scrollbar {
  display: none;
}
.p1-scroll[data-start] {
  --fade-l: 2rem;
}
.p1-scroll[data-end] {
  --fade-r: 2rem;
}
.p1-scroll[data-dragging] {
  cursor: grabbing;
}
.p1-calendar:has(.p1-scroll:focus-visible) {
  box-shadow: 0 1px 0 var(--gold);
}

.p1-track {
  position: relative;
  height: 100%;
}

.p1-d {
  position: absolute;
  bottom: var(--p1-labels);
  left: calc(var(--p1-pad) + var(--i) * var(--p1-pitch));
  width: var(--p1-pitch);
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  gap: 2px;
  transform-origin: 50% 100%;
  transition: transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.p1-d > i {
  display: block;
  width: 2px;
  flex: none;
}
.p1-d > .p1-t {
  width: 1px;
  height: 5px;
  background: color-mix(in srgb, var(--gray) 50%, transparent);
}
.p1-d[data-m] > .p1-t {
  height: 9px;
  background: var(--gray);
}
.p1-d > .p1-n {
  background: var(--darkgray);
}
.p1-d > .p1-u {
  background: var(--rust);
}
.p1-d.on > .p1-t {
  background: var(--gold);
}
.p1-calendar[data-touch] .p1-d[data-a] {
  scroll-snap-align: center;
}
.p1-calendar[data-touch] .p1-scroll {
  scroll-snap-type: x proximity;
}

.p1-m {
  position: absolute;
  bottom: 0;
  left: calc(var(--p1-pad) + var(--i) * var(--p1-pitch) + 2px);
  font: 12.5px/1 var(--fell-sc);
  letter-spacing: 0.03em;
  color: var(--muted);
  white-space: nowrap;
}

.p1-cursor {
  position: absolute;
  top: 0;
  bottom: var(--p1-labels);
  left: var(--p1-pad);
  width: 4px;
  background: color-mix(in srgb, var(--gold) 28%, transparent);
  transform: translateX(calc(var(--c, 0) * var(--p1-pitch) + 1px));
  transition:
    transform 90ms cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 120ms;
  opacity: 0;
  pointer-events: none;
}
.p1-calendar[data-active] .p1-cursor {
  opacity: 1;
}
/* Under a finger the days move and the cursor stays at the centre. */
.p1-calendar[data-touch] .p1-cursor {
  display: none;
}
.p1-calendar[data-touch]::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: var(--p1-labels);
  left: calc(50% - 2px);
  width: 4px;
  background: color-mix(in srgb, var(--gold) 28%, transparent);
  opacity: 0;
  transition: opacity 120ms;
  pointer-events: none;
}
.p1-calendar[data-touch][data-active]::after {
  opacity: 1;
}

.p1-card {
  position: absolute;
  z-index: 20;
  bottom: calc(100% + 0.3rem);
  left: var(--x, 0px);
  width: max-content;
  max-width: min(24rem, 100%);
  max-height: 13rem;
  overflow-y: auto;
  box-sizing: border-box;
  padding: 0.4rem 0.65rem 0.45rem;
  background: var(--light);
  border: 1px solid var(--hair);
  font: 15px/1.35 var(--fell);
  color: var(--dark);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity 120ms,
    visibility 0s 120ms;
}
.p1-calendar[data-active] .p1-card {
  opacity: 1;
  visibility: visible;
  transition: opacity 120ms;
}
.p1-calendar[data-pinned] .p1-card,
.p1-calendar[data-touch] .p1-card {
  pointer-events: auto;
}
.p1-card time {
  display: block;
  font: 12.5px/1.3 var(--fell-sc);
  letter-spacing: 0.03em;
  color: var(--muted);
}
.p1-card ul {
  list-style: none;
  margin: 0.15rem 0 0;
  padding: 0;
}
.p1-card li {
  margin: 0;
  padding: 0;
}
.p1-card li + li {
  margin-top: 0.12rem;
}
.p1-card a {
  display: block;
  color: var(--dark);
  font-weight: 400;
  background: none;
  text-decoration: none;
}
.p1-card a:hover,
.p1-card a:focus-visible {
  color: var(--rust);
}
.p1-k {
  font: 12.5px/1 var(--fell-sc);
  letter-spacing: 0.04em;
  margin-right: 0.45em;
  color: var(--darkgray);
}
.p1-k[data-k="1"] {
  color: var(--rust);
}
.p1-sub {
  color: var(--muted);
  font-style: italic;
}

@media (prefers-reduced-motion: reduce) {
  .p1-d,
  .p1-cursor,
  .p1-card {
    transition: none !important;
  }
}

/* Upside down, as the toolbar drops it: months along the top, days hanging
   from them, the card below. */
.p1-calendar[data-dir="down"] {
  margin: 0;
}
.p1-calendar[data-dir="down"] .p1-d {
  top: var(--p1-labels);
  bottom: auto;
  flex-direction: column;
  transform-origin: 50% 0;
}
.p1-calendar[data-dir="down"] .p1-m {
  top: 0;
  bottom: auto;
}
.p1-calendar[data-dir="down"] .p1-cursor,
.p1-calendar[data-dir="down"][data-touch]::after {
  top: var(--p1-labels);
  bottom: 0;
}
.p1-calendar[data-dir="down"] .p1-card {
  top: calc(100% + 0.3rem);
  bottom: auto;
}

/* The drop opens below the header rule and pushes the page down: its row grows
   from nothing while the strip slides out from under the rule. No ground or
   rules of its own, so once open it reads as part of the page. */
.p1-drop {
  --p1-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 0fr;
  visibility: hidden;
  transition:
    grid-template-rows 300ms var(--p1-ease),
    visibility 0s 300ms;
}
.p1-drop[data-open] {
  grid-template-rows: 1fr;
  visibility: visible;
  transition: grid-template-rows 300ms var(--p1-ease);
}
.p1-panel {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
/* Clipped only while it moves, so the card can hang over the page once open. */
.p1-drop[data-settled] .p1-panel {
  overflow: visible;
}
.p1-panel > .p1-calendar {
  margin: 0.9rem 0 0.4rem;
  opacity: 0;
  transform: translateY(-100%);
  transition:
    transform 300ms var(--p1-ease),
    opacity 220ms;
}
.p1-drop[data-open] .p1-panel > .p1-calendar {
  opacity: 1;
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  .p1-drop,
  .p1-panel > .p1-calendar {
    transition: none !important;
  }
}

body.jr-reading{
 --p1-rust:var(--pg-rust,#98291f);--p1-focus:var(--pg-rust,#98291f);
}
html[data-theme=dark] body.jr-reading{--p1-rust:#e29d91;--p1-focus:#e3b56d}
@media(prefers-color-scheme:dark){html:not([data-theme=light]) body.jr-reading{--p1-rust:#e29d91;--p1-focus:#e3b56d}}
body.jr-reading .p1-drop{
 --light:var(--bg);--hair:var(--border);--darkgray:var(--text);--dark:var(--text);
 --gray:var(--muted);--gold:var(--p1-focus);--rust:var(--p1-rust);
 --fell:var(--p0-serif);--fell-sc:var(--p0-serif);
 position:relative;z-index:11;letter-spacing:normal;word-spacing:normal;min-width:0;
}
.jr-reading .p1-calendar{font:14px/1.5 var(--p0-serif);color:var(--muted)}
.jr-reading .p1-calendar :is(.p1-m,.p1-k,time){font-variant-caps:small-caps}
.jr-reading .p1-calendar .p1-m:last-child{transform:translateX(-75%)}
.jr-reading .p1-calendar .p1-card{border-radius:0;background:var(--bg);box-shadow:0 5px 14px #0001;overflow-wrap:anywhere}
.jr-reading .p1-card ul,.jr-reading .p1-card ul li{padding:0;list-style:none;font:15px/1.35 var(--p0-serif);letter-spacing:normal}
.jr-reading .p1-card li a{font:inherit;text-decoration:none;letter-spacing:normal;color:var(--text)}
.jr-reading .p1-card li a:is(:hover,:focus-visible){color:var(--p1-rust)}
body.jr-reading .jh-bar button.p1-toggle:is(:hover,[aria-expanded=true]){background:none;color:var(--p1-rust)}
body.jr-reading .jh-page>.meta.jh-meta{position:relative;overflow:visible;z-index:5}
body.jr-reading .jh-page>.jh-meta>button:is(:hover,[aria-expanded=true]){color:var(--text);background:#8881;border-radius:0}
body.jr-reading .jh-page>.jh-meta>.p1-drawer{
 position:absolute;inset:calc(100% + 1px) -1px auto;box-sizing:border-box;display:grid;gap:6px;
 padding:12px 14px;white-space:normal;text-align:left;max-height:min(42vh,320px);overflow:auto;
 background:var(--bg);border:1px solid var(--border);border-top:0;border-bottom-color:var(--text);
 box-shadow:0 5px 12px #0001;color:var(--text);font:13px/1.5 var(--p0-sans);animation:p1-show 160ms var(--p0-ease)
}
body.jr-reading .jh-page>.jh-meta>.p1-drawer[hidden]{display:none}
.p1-drawer .p1-row{display:grid;grid-template-columns:minmax(90px,25%) 1fr;gap:10px;overflow-wrap:anywhere}
.p1-row>span:first-child,.p1-drawer strong{font:12px/1.6 var(--p0-mono);color:var(--muted)}
body.jr-reading .jh-meta .p1-drawer a{font:17px/1.3 var(--p0-serif);color:var(--accent,var(--text));overflow-wrap:anywhere}
body.jr-reading .jh-meta .p1-drawer button{justify-self:start;font:12px/1.4 var(--p0-mono)}
@keyframes p1-show{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
body.jr-reading :is(.note-contents,.pa-tl) .j6-section{position:relative;padding-bottom:6px}
body.jr-reading :is(.note-contents,.pa-tl) .j6-section::before{content:"";position:absolute;bottom:0;left:0;width:100%;height:2px;background:var(--accent,#87b094);transform-origin:left;transform:scaleX(var(--p1-progress,0));transition:transform 120ms ease-out}
body.jr-reading :is(.note-contents,.pa-tl) li:has(>a[aria-current=location])::before{width:3px;background:var(--p1-focus)}
body.jr-reading :is(.note-contents,.pa-tl) a[aria-current=location]{font-style:italic;color:var(--text)}
body.jr-reading :is(.note-contents,.pa-tl,.pa-library,.side-library) a{transition:color 160ms ease}
/* Library links already reserve a 2px border on the folder guide. Keep the same inset as sibling links. */
body.jr-reading :is(.pa-library,.side-library) li.is-current>a{border-left-color:var(--p1-rust)}
body.jr-reading .j6-section::after{transition:transform 300ms var(--p0-ease)}
body.jr-reading .j6-section[aria-expanded=false]::after{content:"⌄";transform:rotate(-90deg)}
@media(prefers-reduced-motion:reduce){
 body.jr-reading .jh-meta .p1-drawer{animation:none!important}
 body.jr-reading .j6-section::before,body.jr-reading .j6-section::after,body.jr-reading :is(.pa-tl,.note-contents,.side-library,.pa-library) a{transition:none!important}
}
@media print{body.jr-reading .p1-drop,body.jr-reading .jh-meta .p1-drawer{display:none!important}}

/* P2. The home page quote and writing share the same text face and tracking. */
body.jr-reading{
 --p2-track:-.05em;
 --p2-link:color-mix(in srgb,var(--accent,#526d50) 84%,var(--text));
 --p2-rule:color-mix(in srgb,var(--text) 19%,var(--bg));
 --p2-raised:color-mix(in srgb,var(--bg) 96%,var(--text));
 --p2-ink:color-mix(in srgb,var(--text) 92%,var(--bg));
 --p2-paper:color-mix(in srgb,var(--card-tint,var(--bg)) 94%,transparent);
 --p2-hover:color-mix(in srgb,var(--accent,#526d50) 10%,transparent)
}
body.jr-reading .jh-page>:is(p:not(.meta,.crumbs,.aside,.linkrow),ul,ol,blockquote),
body.jr-reading .jh-page>:is(ul,ol) li,
body.jr-reading .jh-page>:is(blockquote,.jn-callout:not(.jn-sidenote),.embed) :is(p:not(.meta,.aside),li),
body.jr-reading .jh-page>:is(.jn-callout:not(.jn-sidenote),.embed){
 font-family:var(--p0-sans);font-size:var(--p0-size);font-weight:400;line-height:var(--p0-leading);
 letter-spacing:var(--p2-track);word-spacing:normal;color:var(--p2-ink);font-variation-settings:normal;font-stretch:normal
}
body.jr-reading .jh-page :is(table,figcaption,.footnotes,.jn-sidenote,p.aside,.linkrow){
 font-family:var(--p0-sans);letter-spacing:var(--p2-track)
}
body.jr-reading .jh-page :is(.footnotes,.jn-sidenote) :is(p,li){font-family:var(--p0-sans);letter-spacing:var(--p2-track)!important}
body.jr-reading .jh-page :is(.jn-caption,.jr-fold,.h-link,.code-lang,.fn-ref,.fn-back,.jw-info){letter-spacing:normal}
body.jr-reading .jh-page :is(blockquote,.jn-callout,.embed)>:is(h2,h3,h4){letter-spacing:normal}
body.jr-reading .jh-page :is(.jh-meta,.jh-detail,.jh-bar,.jw-tools,button,code,pre,samp,kbd,math,.katex){word-spacing:normal}
body.jr-reading .jh-page :is(.jw-expand,.wiki-jump){font-family:inherit;letter-spacing:inherit}
body.jr-reading .jh-page :is(p,li,blockquote,td)>a:not(.h-link,.fn-ref,.fn-back,.tag,.jh-icon):not(:has(img)){
 color:var(--p2-link);text-underline-offset:.2em;text-decoration-thickness:1px
}
body.jr-reading .jh-page :is(p,li,blockquote,td)>a:not(.h-link):is(:hover,:focus-visible){
 color:var(--text);text-decoration-color:var(--p1-focus)!important
}
body.jr-reading .jh-page ::selection{color:var(--text);background:color-mix(in srgb,var(--accent,#526d50) 26%,var(--bg))}
body.jr-reading .jh-page>.jh-meta{background:color-mix(in srgb,var(--text) 2%,transparent)}
body.jr-reading .jh-page>.jh-meta>*+*{border-left-color:var(--p2-rule)}
body.jr-reading .jh-page>.meta.jh-meta>.p1-drawer,
body.jr-reading .p1-calendar .p1-card{background:var(--bg);border-color:var(--p2-rule);border-bottom-color:var(--text);box-shadow:0 6px 12px #0000000a}
body.jr-reading .jh-page>.jn-callout:not(.jn-sidenote){background:color-mix(in srgb,var(--bg) 72%,transparent);border-color:var(--p2-rule);border-inline-start-color:var(--accent)}
body.jr-reading .jh-page>:is(.jn-warning,.jn-caution){border-inline-start-color:var(--p1-focus)}
body.jr-reading .jh-page>:is(.jn-danger,.jn-error,.jn-bug){border-inline-start-color:var(--p1-rust)}
body.jr-reading .jh-page .jn-sidenote{border-color:var(--p2-rule)}
body.jr-reading .jh-page>:is(.footnotes, .jw-end){border-color:var(--p2-rule)}
body.jr-reading .jh-page :is(pre,code:not(pre code)){background-color:color-mix(in srgb,var(--text) 4%,transparent)}
body.jr-reading .jh-page :is(.footnotes li,.jn-anchor):target{background:color-mix(in srgb,var(--p1-focus) 13%,transparent)}
@media screen {
 body.jr-reading .note-layout>.note-main.jh-page,
 body.jr-reading[data-page=post] main#app>.view:has(.article.jh-page){
  background-color:var(--p2-paper);background-image:var(--grain,none);background-size:220px 220px;
  background-repeat:repeat;border-color:var(--p2-rule);border-radius:0;box-shadow:none
 }
 body.jr-reading :is(.pa-left,.pa-right,.note-left,.note-side) :is(.side-library,.pa-library,.pa-tl,.note-contents,.post-graph,.note-graph):not(.is-full){
  background:transparent;border-radius:0;box-shadow:none
 }
}
/* The graph frame uses gradients, leaving the canvas hit area intact. */
body.jr-reading :is(.post-graph,.note-graph,.local-graph) canvas.pg-canvas{
 --mark:linear-gradient(var(--muted),var(--muted));
 border:0;border-radius:0;background:
 var(--mark) left top/12px 1px,var(--mark) left top/1px 12px,
 var(--mark) right top/12px 1px,var(--mark) right top/1px 12px,
 var(--mark) left bottom/12px 1px,var(--mark) left bottom/1px 12px,
 var(--mark) right bottom/12px 1px,var(--mark) right bottom/1px 12px;
 background-repeat:no-repeat;box-shadow:none;max-width:100%
}
body.jr-reading :is(.note-side,.note-left,.pa-left,.pa-right) .local-graph:not(.is-full) .lg-canvas,
body.jr-reading.post-app .pa-left .post-graph .pg-canvas{height:clamp(190px,18vw,252px)}
body.jr-reading .local-graph .lg-dot{background:var(--accent)}
body.jr-reading .local-graph .lg-sq{background:var(--text)}
body.jr-reading .local-graph :is(.lg-key,.lg-info){font:11px/1.55 var(--p0-mono);letter-spacing:normal;color:var(--muted)}
body.jr-reading .local-graph .lg-tools button{color:var(--muted);border-radius:2px}
body.jr-reading .local-graph .lg-tools button:is(.is-on,:hover){color:var(--text);background:var(--p2-hover)}
body.jr-reading .local-graph .lg-tools button.is-on{box-shadow:inset 0 -2px var(--p1-focus)}
body.jr-reading :is(.jh-page,.jh-bar,.pa-left,.pa-right,.note-left,.note-side) :is(a,button,summary):focus-visible{
 outline:2px solid var(--p1-focus);outline-offset:3px
}
body.jr-reading :is(.jh-bar,.jh-page>.jh-meta,.jw-tools,.lg-tools) button:hover{background-color:var(--p2-hover)}
body.jr-reading .jh-page>.jh-meta>.jh-tags a{transition:color 160ms ease,text-decoration-color 160ms ease}
body.jr-reading .jh-page>.jh-meta>.jh-tags a:is(:hover,:focus-visible){color:var(--text);text-decoration-color:var(--p1-focus)!important}
/* Reader controls should remain reachable at narrow widths and high zoom. */
@media screen and (max-width:800px), screen and (pointer:coarse){
 body.jr-reading .jh-bar .jh-icon,
 body.jr-reading .jh-page>.jh-meta>button,
 body.jr-reading .jh-page .jw-tools button{min-width:44px;min-height:44px}
 body.jr-reading .jh-page>.jh-meta,body.jr-reading .jh-page .jw-tools{flex-wrap:wrap}
 body.jr-reading .jh-bar .jh-trail{min-width:0}
 body.jr-reading .jh-page :is(pre,.katex-display){max-width:100%;overflow-x:auto}
 body.jr-reading .jh-page :is(img,video,iframe){max-width:100%}
}
@media(prefers-reduced-motion:reduce){
 body.jr-reading .jh-page .p1-drawer,body.jr-reading .jh-page .jh-tags a{animation:none;transition:none}
}
@media(prefers-reduced-motion:no-preference){
 body.jr-reading :is(.lg-tools,.jw-tools,.jh-bar,.jh-meta) button,
 body.jr-reading :is(.pa-library,.side-library) summary{
  transition:color var(--p0-fast) ease,background-color var(--p0-normal) ease,box-shadow var(--p0-normal) ease
 }
 body.jr-reading .jh-page.jh-open>.jw-tools{animation:p2-tools 160ms var(--p0-ease)}
 body.jr-reading :is(.jr-settings,.jr-outline):not([hidden]){animation:p2-tools 160ms var(--p0-ease)}
}
@keyframes p2-tools{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){
 body.jr-reading :is(.lg-tools,.jw-tools,.jh-bar,.jh-meta,.pa-library,.side-library) :is(button,a,summary){transition:none!important}
 body.jr-reading.post-app main#app>.view{scroll-behavior:auto}
}
@media print{body.jr-reading .jh-page{background:none!important;color:black}}
`;
doc.head.append(style);
let stack,bar,tabs,entries=[],current,originator,linksInPanel=false;
function resize(width){
 const size=Math.max(315,Math.min(innerWidth*.58,width||innerWidth*.4));
 root.style.setProperty('--jr-panel',size+'px');
 if(stack)stack.querySelector('.jr-grip').setAttribute('aria-valuenow',Math.round(size));
}
function activate(item){
 current=item;
 for(const entry of entries){
  entry.frame.hidden=entry!==item;
  entry.tab.setAttribute('aria-current',String(entry===item));
 }
 bar.replaceChildren();
 const full=el('a','','Open page ↗');full.href=item.url;full.target='_blank';full.rel='noopener';
 const pin=button(item.pinned?'Unpin':'Pin',()=>{item.pinned=!item.pinned;item.tab.textContent=(item.pinned?'• ':'')+item.title;activate(item)});
 pin.setAttribute('aria-pressed',item.pinned);
 bar.append(full,pin,button('Close',()=>remove(item)),button('Done',()=>{for(const x of [...entries])if(!x.pinned)remove(x);if(entries.length){stack.hidden=true;body.classList.remove('jr-split');originator?.focus({preventScroll:true})}}));
 item.tab.scrollIntoView({block:'nearest',inline:'nearest'});
}
function hideStack(){
 stack.remove();body.classList.remove('jr-split','jr-drag');

 for(const x of entries){x.frame.remove();x.tab.remove()}
 entries=[];current=null;stack=null;originator?.focus({preventScroll:true});
}
function remove(item){
 entries.splice(entries.indexOf(item),1);item.frame.remove();item.tab.remove();
 if(entries.length)activate(entries.at(-1));else hideStack();
}
function createStack(){
 stack=el('aside','jr-stack');stack.setAttribute('aria-label','Linked reading');
 tabs=el('div','jr-tabs');bar=el('div','jr-bar');
 const grip=el('div','jr-grip');grip.tabIndex=0;grip.role='separator';grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Resize reading panel');
 grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);body.classList.add('jr-drag')};
 grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))resize(innerWidth-e.clientX)};
 grip.onlostpointercapture=()=>{body.classList.remove('jr-drag');save('width',stack.offsetWidth)};
 grip.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();resize(stack.offsetWidth+(e.key==='ArrowLeft'?24:-24));save('width',stack.offsetWidth)}};
 stack.append(grip,tabs,bar);body.append(stack);body.classList.add('jr-split');resize(+read('width'));
}
function openPanel(url,title){
 if(!stack){originator=doc.activeElement;createStack()}
 let item=entries.find(x=>x.url===url);
 if(!item){
  item={url,title:title.slice(0,80)||'Linked page',pinned:false};
  item.tab=button(item.title,()=>activate(item));item.frame=el('iframe');item.frame.title=item.title;
  item.frame.name='jeffnet-reader';item.frame.src=url;entries.push(item);tabs.append(item.tab);stack.append(item.frame);
  if(entries.length>5){const first=entries.find(x=>!x.pinned&&x!==item);if(first)remove(first)}
 }
 stack.hidden=false;body.classList.add("jr-split");activate(item);item.tab.focus({preventScroll:true});
}
window.addEventListener('resize',()=>{if(stack)resize(+read('width'))});
window.addEventListener('message',e=>{
 if(!sites.includes(e.origin)||!entries.some(x=>x.frame.contentWindow===e.source)||e.data?.type!=='jr-open')return;
 const url=target(e.data.url);if(url)openPanel(url,String(e.data.title||''));
});
window.addEventListener('click',e=>{
 if(body.classList.contains('is-editor')||e.ctrlKey||e.metaKey||e.shiftKey||e.button!==0)return;
 const link=e.target.closest('a[href]');if(!link||link.closest('.jr-stack,.jd5')||link.getAttribute('href').startsWith('#')||link.hasAttribute('download'))return;
 if(!e.altKey&&!linksInPanel&&!framed)return;
 const url=target(link.href);if(!url||url.split('#')[0]===location.href.split('#')[0])return;
 const title=link.textContent.trim();
 if(framed){
  if(window.name!=='jeffnet-reader'||!doc.referrer)return;
  const site=new URL(doc.referrer).origin;if(!sites.includes(site))return;
  parent.postMessage({type:'jr-open',url,title},site);
 }else openPanel(url,title);
 e.preventDefault();e.stopImmediatePropagation();
},true);
function railSize(room){
 return room>=240?Math.min(264,Math.floor(room-48)):0;
}
function margins(a,signal){
 const notes=a.querySelectorAll(':scope > .jn-sidenote');
 if(!notes.length)return;
 let raf=0;
 function place(){
  raf=0;
  const r=a.getBoundingClientRect();
  let edge=root.clientWidth;
  for(let p=a.parentElement;p&&p!==body;p=p.parentElement){
   if(getComputedStyle(p).overflowX!=='visible')edge=Math.min(edge,p.getBoundingClientRect().left+p.clientWidth);
  }
  for(const side of doc.querySelectorAll('.pa-right,.note-side,.jr-stack,.sidebar')){
   const b=side.getBoundingClientRect();
   if(b.width&&b.left>=r.left&&getComputedStyle(side).visibility!=='hidden')edge=Math.min(edge,b.left);
  }
  const w=small.matches||body.classList.contains('jr-split')?0:railSize(edge-r.right);
  a.classList.toggle('jr-rail',!!w);
  a.style.setProperty('--jr-rail-width',w+'px');
 }
 function queue(){if(!raf)raf=requestAnimationFrame(place)}
 const ro=new ResizeObserver(queue);
 for(const node of [a,a.parentElement,...doc.querySelectorAll('.pa-right,.note-side,.sidebar')])ro.observe(node);
 const mo=new MutationObserver(queue);mo.observe(body,{attributes:true,attributeFilter:['class']});
 window.addEventListener('resize',queue,{signal});
 doc.addEventListener('transitionend',queue,{signal});
 signal.addEventListener('abort',()=>{ro.disconnect();mo.disconnect();cancelAnimationFrame(raf)},{once:true});
 place();
}
// JEFFNET Group 5. Input is the same filtered public index used by the reader.
function jdRows(rows){
 return rows.filter(r=>r.kind==='note'?/^[\w-]+$/.test(r.id):r.kind==='post'&&/^[\p{L}\p{N}_.-]+$/u.test(r.id)).map(r=>{
  const post=r.kind==='post',id=encodeURIComponent(r.id);
  return {...r,key:(post?'p:':'n:')+r.id,title:String(r.title||r.id),body:String(r.body||r.text||''),
   tags:[...new Set(String(r.tags||'').split(',').map(t=>t.trim().replace(/^#/,'').toLowerCase()).filter(Boolean))],
   url:post?'https://jeffnet.blog/posts/'+id+'.html':'https://notes.jeffnet.blog/'+id};
 });
}
function jdPlain(text){
 return String(text||'').replace(/!\[[^\]]*\]\([^)]+\)/g,'').replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[⟦⟧*_\x01\x02]/g,'').replace(/\s+/g,' ').trim();
}
function jdModel(rows){
 const by=new Map(rows.map(r=>[r.key,r])),out=new Map(),incoming=new Map(),topics=new Map();
 for(const r of rows){out.set(r.key,new Map());incoming.set(r.key,new Map());
  for(const t of r.tags){if(!topics.has(t))topics.set(t,[]);topics.get(t).push(r)}
 }
 for(const r of rows){
  function edge(key,quote){
   if(!by.has(key)||key===r.key||out.get(r.key).get(key))return;
   const context=jdPlain(quote);
   out.get(r.key).set(key,context);incoming.get(key).set(r.key,context);
  }
  for(const id of r.links||[])edge('n:'+id,'');
  for(const id of r.posts||[])edge('p:'+id,r.quotes?.[id]?.[0]);
  const source=r.body.replace(/^~~~[^\n]*[\s\S]*?^~~~\s*$/gm,'').replace(/^```[^\n]*[\s\S]*?^```\s*$/gm,'').replace(/`[^`\n]+`/g,'');
  for(const para of source.split(/\n\s*\n/)){
   for(const m of para.matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]|\[[^\]]*\]\(([^)\s]+)\)|https?:\/\/(?:notes\.)?jeffnet\.blog\/[^\s)\]]+/gi)){
    const raw=(m[1]||m[2]||m[0]).trim();
    if(m[1]&&!/^https?:/i.test(raw)){
     const kind=raw.match(/^(note|post):/i)?.[1].toLowerCase();
     const hit=j41Find(rows,raw.replace(/^(note|post):/i,'').trim(),kind);
     if(hit)edge(hit.key,para);
    }else{
     const route=j41URL(m[2]?raw:raw.replace(/[.,;:!?]+$/,''),r.url);
     if(route)edge((route.kind==='post'?'p:':'n:')+route.id,para);
    }
   }
  }
 }
 return {by,out,incoming,topics};
}
function jdShelf(storage,key){
 let data=[];
 try{const v=JSON.parse(storage.getItem(key));if(Array.isArray(v))data=v.filter(x=>typeof x==='string')}catch{}
 return {get:()=>data.slice(),put(next){
  data=[...new Set(next)];
  try{storage.setItem(key,JSON.stringify(data));return true}catch{return false}
 }};
}
// Group 7. Only the reader's existing public records participate.
function j7Stage(r){
 return new Map([['seedling','Seedling'],['budding','Growing'],['growing','Growing'],['evergreen','Evergreen'],['archived','Archived']]).get(String(r.maturity||'').toLowerCase())||'';
}
function j7Trails(rows){
 const groups=new Map();
 for(const r of rows){
  const name=String(r.props?.trail||'').trim();
  if(!name)continue;
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(r);
 }
 const order=r=>Number(r.props?.trail_order)>0?Number(r.props.trail_order):Infinity;
 for(const list of groups.values())list.sort((a,b)=>order(a)-order(b)||String(a.date||'').localeCompare(String(b.date||''))||a.title.localeCompare(b.title));
 return groups;
}
function j7Log(r){
 const changes=[];
 for(const value of [].concat(r.props?.revisions||[])){
  const m=String(value).match(/^(\d{4}-\d\d-\d\d)\s*\|\s*(.+)$/);
  if(m)changes.push([m[1],m[2]]);
 }
 if(r.updated&&r.updated!==r.date&&!changes.some(c=>c[0]===r.updated))changes.push([r.updated,'Last updated']);
 if(r.date)changes.push([r.date,'Published']);
 return changes.sort((a,b)=>String(b[0]).localeCompare(String(a[0])));
}
function j7Paths(rows,model,me){
 const seen=new Set([me.key]),path=[me];
 while(path.length<6){
  const current=path.at(-1);
  const score=r=>(model.out.get(current.key).has(r.key)?8:0)+(model.incoming.get(current.key).has(r.key)?4:0)+r.tags.filter(t=>current.tags.includes(t)).length;
  const next=rows.filter(r=>!seen.has(r.key)&&score(r)>0).sort((a,b)=>score(b)-score(a)||a.title.localeCompare(b.title))[0];
  if(!next)break;
  seen.add(next.key);path.push(next);
 }
 return path;
}
function j7Slice(rows,model,cutoff){
 const visible=rows.filter(r=>r.date&&r.date<=cutoff),keys=new Set(visible.map(r=>r.key));
 let edges=0;
 for(const k of keys)for(const to of model.out.get(k).keys())if(keys.has(to))edges++;
 return {visible,keys,edges};
}

function jdStart(a,controls,panel,signal){
 if(window!==window.top)return;
 function ready(){
  if(!a.jdItems||controls.dataset.jd)return;
  const {key,items}=a.jdItems,rows=jdRows(items),me=rows.find(x=>x.key===key);
  if(!me)return;
  controls.dataset.jd='1';
  let storage;try{storage=localStorage}catch{}
  const saved=jdShelf(storage,'jd5.saved'),recent=jdShelf(storage,'jd5.history'),off=jdShelf(storage,'jd5.pause');
  let persistent=true,model,dialog,tab='Map',focus=me,topic='',offset=0,filter='All';
  a.jdHint=(kind,id)=>{
   const hit=rows.find(r=>r.kind===kind&&r.id===id);
   if(!hit)return '';
   const shared=hit.tags.filter(t=>me.tags.includes(t)).length;
   return [saved.get().includes(hit.key)?'Saved':'',shared?shared+(shared===1?' shared topic':' shared topics'):''].filter(Boolean).join(' · ');
  };
  const paused=()=>off.get().includes('yes');
  if(!paused())persistent=recent.put([key,...recent.get()].slice(0,60));
  function el(tag,txt='',cls=''){const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n}
  function btn(text,fn,cls=''){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b}
  const launch=btn('Discover',()=>open('Map'),'jr-btn');
  const bookmark=btn('',()=>toggle(me),'jr-btn');
  controls.append(launch,bookmark);
  if(a.tagName){
   model=jdModel(rows);
   a.jhMap={rows,model,key,count:new Set([...model.out.get(key).keys(),...model.incoming.get(key).keys()]).size,open:()=>launch.click()};
  }
  if(a.querySelector){
   const meta=a.querySelector(':scope > .meta');
   if(meta&&!meta.classList?.contains('jh-meta')&&j7Stage(me)&&!meta.querySelector('.pa-mat')&&me.kind==='note'){
    const badge=el('span',j7Stage(me),'j7-stage');meta.append(badge);
   }
   const name=String(me.props?.trail||'').trim(),trail=j7Trails(rows).get(name);
   if(trail){
    const pos=trail.indexOf(me),bar=el('nav','','j7-trail');
    bar.setAttribute('aria-label','Reading trail');
    const link=(r,prefix)=>{if(r){const l=el('a',prefix+r.title);l.href=r.url;bar.append(l)}};
    link(trail[pos-1],'← ');bar.append(btn(name+' · '+(pos+1)+' / '+trail.length,()=>open('Trails',name),'jr-btn'));link(trail[pos+1],'Next → ');
    const end=a.querySelector('.jw-end,.footnotes,.share,.comments');if(end)end.before(bar);else a.append(bar);
   }
  }
  function sync(){
   const yes=saved.get().includes(key);bookmark.textContent=yes?'Saved':'Save';
   bookmark.setAttribute('aria-pressed',String(yes));
   bookmark.title=persistent?'Bookmark this page':'Storage unavailable. Changes are temporary.';
  }
  sync();
  function toggle(r){
   const x=saved.get();persistent=saved.put(x.includes(r.key)?x.filter(k=>k!==r.key):[r.key,...x]);sync();
   if(dialog?.open)draw();
  }
  function open(t,value=''){
   model??=jdModel(rows);
   if(!dialog){
    dialog=el('dialog','','jd5');dialog.setAttribute('aria-label','Discover JEFFNET');document.body.append(dialog);
    dialog.addEventListener('close',()=>{if(dialog?.open)return;dialog?.remove();dialog=null});
   }
   tab=t;topic=value;offset=0;filter='All';draw();if(!dialog.open)dialog.showModal();
  }
  signal.addEventListener('abort',()=>{dialog?.close();dialog?.remove();dialog=null},{once:true});
  function go(r){if(r.key===key){dialog.close();return}dialog.close();panel(r.url,r.title)}
  function card(r,why='',quote=''){
   const box=el('div','','jd-card'),head=el('div','','jd-row'),link=el('a',r.title);
   link.href=r.url;
   const yes=saved.get().includes(r.key);
   head.append(link,btn(yes?'Unsave':'Save',()=>toggle(r)));
   if(r.key!==key)head.append(btn('Panel',()=>go(r)));
   head.append(btn('Map',()=>{focus=r;open('Map')}));
   box.append(head,el('small',[why,r.kind,j7Stage(r),r.date,r.tags.slice(0,3).map(t=>'#'+t).join('  ')].filter(Boolean).join('  ·  ')));
   const text=quote||jdPlain(r.excerpt||r.body);
   if(text)box.append(el(quote?'blockquote':'p',text.length>330?text.slice(0,330)+'…':text));
   const image=r.cover||r.body.match(/!\[[^\]]*\]\(([^)\s]+)/)?.[1];
   if(why==='Excerpt'&&r.kind==='note'&&!quote){
    const context=btn('Show mention',async()=>{
     context.disabled=true;context.textContent='Loading…';
     try{
      const res=await fetch('https://notes.jeffnet.blog/n/'+encodeURIComponent(r.id)+'.md',{signal});
      if(!res.ok)throw Error();
      const source=(await res.text()).replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'');
      const copy=rows.map(x=>({...x,body:x===r?source:'',links:[],posts:[]}));
      const mention=jdModel(copy).incoming.get(key).get(r.key);
      if(!mention)throw Error();
      model.incoming.get(key).set(r.key,mention);
      box.replaceWith(card(r,'Mention',mention));
     }catch{context.textContent='Mention unavailable'}
    });box.append(context);
   }
   if(image)try{
    const u=new URL(image,new URL(r.url).origin+'/');
    if(['https://jeffnet.blog','https://notes.jeffnet.blog'].includes(u.origin)){
     const img=el('img');img.alt='';img.loading='lazy';img.src=u.href;img.onerror=()=>img.remove();box.prepend(img);
    }
   }catch{}
   return box;
  }
  function draw(){
   dialog.replaceChildren();
   const top=el('div','','jd-row'),tabs=el('nav','','jd-row'),main=el('div','','jd-body');
   top.append(el('strong','Discover'),btn('Random',()=>{
    const pool=rows.filter(r=>r.key!==key);if(pool.length)go(pool[Math.floor(Math.random()*pool.length)]);
   }),btn('Close',()=>dialog.close()));
   for(const t of ['Map','Backlinks','Trails','Timeline','Revisions','Topics','All pages','Saved','History']){
    const b=btn(t,()=>open(t));b.setAttribute('aria-pressed',String(t===tab));tabs.append(b);
   }
   dialog.append(top,tabs,main);
   if(!persistent)main.append(el('small','Browser storage unavailable. Changes are temporary.'));
   const {by,incoming,out,topics}=model;
   function list(records,why=()=>'',quote=()=>'',empty='No entries yet.'){
    if(!records.length){main.append(el('p',empty));return}
    if(offset>=records.length)offset=0;
    for(const r of records.slice(offset,offset+10))main.append(card(r,why(r),quote(r)));
    if(records.length>10){
     const nav=el('div','','jd-row');
     if(offset)nav.append(btn('Previous',()=>{offset-=10;draw()}));
     nav.append(el('small',(offset+1)+'–'+Math.min(records.length,offset+10)+' of '+records.length));
     if(offset+10<records.length)nav.append(btn('Next',()=>{offset+=10;draw()}));
     main.append(nav);
    }
   }
   if(tab==='Trails'){
    const groups=j7Trails(rows);
    const picks=el('div','','jd-row');
    picks.append(btn('From this page',()=>open('Trails')));
    for(const [name,trail] of groups)picks.append(btn(name+' · '+trail.length,()=>open('Trails',name)));
    main.append(picks,el('strong',topic||'Follow the connections'));
    const trail=groups.get(topic)||j7Paths(rows,model,me);
    if(topic){
     const url=new URL(me.url);url.searchParams.set('trail',topic);
     const share=el('a','Permalink');share.href=url.href;picks.append(share);
    }
    if(!topic&&trail.length===1)main.append(el('p','No linked pages or shared tags yet. Choose another starting point in All pages.'));
    list(trail,r=>(trail.indexOf(r)+1)+' / '+trail.length+(r===me?' · Current page':''));
   }else if(tab==='Revisions'){
    main.append(el('strong',me.title),el('p',j7Stage(me)||'No maturity selected'));
    const entries=j7Log(me);
    for(const [date,note] of entries){
     const line=el('div','','jd-card');line.append(el('small',date),el('p',note));main.append(line);
    }
    if(!entries.length)main.append(el('p','No dates recorded.'));
    const post=me.kind==='post';
    const path=(post?'blogs/commits/main/posts/':'notes/commits/main/n/')+encodeURIComponent(me.id)+(post?'.html':'.md');
    const log=el('a','Full file history on GitHub ↗');log.href='https://github.com/emsuregot/'+path;log.target='_blank';log.rel='noopener noreferrer';main.append(log);
   }else if(tab==='Timeline'){
    const dates=[...new Set(rows.map(r=>r.date).filter(Boolean))].sort();
    if(!dates.length){main.append(el('p','No dated pages yet.'));return}
    const bar=el('input'),summary=el('output'),plot=el('div','','j7-plot'),caption=el('small');
    bar.type='range';bar.min=0;bar.max=dates.length-1;bar.value=dates.length-1;bar.style.width='100%';bar.setAttribute('aria-label','Published through date');
    main.append(summary,bar,plot,caption,el('small','Current links between pages published by the selected date. Undated pages are excluded.'));
    function paint(){
     const date=dates[+bar.value],s=j7Slice(rows,model,date);
     summary.textContent=date+' · '+s.visible.length+' pages · '+s.edges+' directed links';
     bar.setAttribute('aria-valuetext',date);plot.replaceChildren();
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.setAttribute('viewBox','0 0 600 340');svg.style.cssText='position:static;display:block;width:100%;height:auto;opacity:1';
     const points=new Map(),ordered=rows.filter(r=>r.date).sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
     ordered.forEach((r,i)=>{if(s.keys.has(r.key)){const t=i*2.4,d=Math.sqrt((i+.3)/ordered.length);points.set(r.key,[300+270*d*Math.cos(t),170+150*d*Math.sin(t)])}});
     function shape(name,attrs){const n=document.createElementNS(svg.namespaceURI,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);svg.append(n);return n}
     for(const [k,[x,y]] of points)for(const to of out.get(k).keys())if(points.has(to)){
      const [x2,y2]=points.get(to);shape('line',{x1:x,y1:y,x2,y2,stroke:'currentColor',opacity:'.26'});
     }
     for(const [k,[cx,cy]] of points){
      const r=by.get(k),dot=shape('circle',{cx,cy,r:k===key?10:7,fill:r.kind==='post'?'#bd9257':'#779c80',tabindex:0,role:'button','aria-label':r.title});
      dot.style.cursor='pointer';dot.onfocus=dot.onmouseenter=()=>caption.textContent=r.title;
      dot.onclick=()=>{focus=r;open('Map')};dot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dot.onclick()}};
     }
     plot.append(svg);caption.textContent='Sage · notes    /    Ochre · posts    /    Select a dot to explore';
    }
    bar.oninput=paint;paint();
   }else if(tab==='Saved'||tab==='History'){

    const hist=tab==='History',shelf=hist?recent:saved;
    main.append(el('small','Stored in this browser on '+location.hostname+'.'));
    if(hist){
     const actions=el('div','','jd-row');
     actions.append(btn(paused()?'Resume history':'Pause history',()=>{persistent=off.put(paused()?[]:['yes']);draw()}),btn('Clear history',()=>{persistent=recent.put([]);draw()}));main.append(actions);
    }
    list(shelf.get().map(k=>by.get(k)).filter(Boolean),undefined,undefined,hist?'No reading history.':'Use Save on a page to keep it here.');
   }else if(tab==='Topics'){
    if(!topic){
     const tags=el('div','','jd-row');
     for(const [t,group] of [...topics].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])))tags.append(btn('#'+t+' · '+group.length,()=>open('Topics',t)));
     main.append(tags.childElementCount?tags:el('p','No public tags yet.'));
    }else{
     const url=new URL(me.url);url.searchParams.set('topic',topic);
     const share=el('a','Permalink');share.href=url.href;
     const row=el('div','','jd-row');row.append(el('strong','#'+topic),share);
     for(const f of ['All','Posts','Notes']){
      const b=btn(f,()=>{filter=f;offset=0;draw()});b.setAttribute('aria-pressed',String(filter===f));row.append(b);
     }
     main.append(row);list(topics.get(topic).filter(r=>filter==='All'||filter.toLowerCase()===r.kind+'s').sort((a,b)=>String(b.date).localeCompare(String(a.date))));
    }
   }else if(tab==='All pages'){
    list([...rows].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))));
   }else if(tab==='Backlinks'){
    const links=incoming.get(key);main.append(el('strong','Links to '+me.title));
    list([...links.keys()].map(k=>by.get(k)),r=>links.get(r.key)?'Mention':'Excerpt',r=>links.get(r.key),'No other indexed page links here yet.');
   }else{
    const ins=incoming.get(focus.key),outs=out.get(focus.key);
    const near=[...new Set([...ins.keys(),...outs.keys()])].map(k=>by.get(k));
    const similar=rows.filter(r=>r!==focus&&!near.includes(r)&&r.tags.some(t=>focus.tags.includes(t)));
    const group=[...near,...similar];
    const why=r=>ins.has(r.key)?outs.has(r.key)?'Mutual':'Links here':outs.has(r.key)?'Linked from here':'Shared tag';
    const title=el('div','','jd-row');title.append(el('strong',focus.title));
    if(focus!==me)title.append(btn('Read',()=>go(focus)),btn('Reset',()=>{focus=me;open('Map')}));
    main.append(title);
    if(group.length){
     const visible=group.slice(offset,offset+10);
     const plot=el('div','','jd-plot');
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.setAttribute('viewBox','0 0 600 320');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');plot.append(svg);
     function node(r,x,y,center){
      const n=btn(r.title,()=>{if(center)go(r);else{focus=r;open('Map')}},center?'jd-node jd-center':'jd-node');
      n.style.left=x/6+'%';n.style.top=y/3.2+'%';n.title=r.title+' · '+(center?'Read':why(r));plot.append(n);
     }
     visible.forEach((r,i)=>{
      const left=i%2===0,count=left?Math.ceil(visible.length/2):Math.floor(visible.length/2);
      const x=left?95:505,y=(Math.floor(i/2)+.5)*320/count;
      const line=document.createElementNS(svg.namespaceURI,'line');
      for(const [k,v] of Object.entries({x1:300,y1:160,x2:x,y2:y,stroke:'currentColor','stroke-dasharray':why(r)==='Shared tag'?'5 5':'none'}))line.setAttribute(k,v);
      svg.append(line);node(r,x,y,false);
     });
     node(focus,300,160,true);main.append(plot,el('small','Select a title to explore. Solid lines show links. Dashes show shared tags.'));
    }
    list(group,why,r=>ins.get(r.key),'No connections yet. Try Topics or Random.');
   }
   dialog.scrollTop=0;
   if(dialog.open)tabs.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  const trailName=new URLSearchParams(location.search).get('trail');
  if(trailName&&j7Trails(rows).has(trailName)){open('Trails',trailName);return}
  const topicName=new URLSearchParams(location.search).get('topic');
  if(topicName&&rows.some(r=>r.tags.includes(topicName)))open('Topics',topicName);
 }
 a.addEventListener('jd-ready',ready,{signal});ready();
}

/*
JEFFNET P1 adapts the ewan-timeline client and styles from Ewan Pedersen’s ewan.my, snapshot e2ee5ee3e4f7715095521ef6216335225c2fdec4. Source https://github.com/Gassandrid/ewan.my

MIT License

Copyright (c) 2021 jackyzha0

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Activity dates are civil dates, independent of the visitor's UTC offset.
function p1Calendar(rows,limit){
 const seen=new Set(),notes=[],events=[];
 const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d<=limit&&!!jhDate(d);
 for(const row of rows){
  if(!['post','note'].includes(row.kind)||!row.key||seen.has(row.key))continue;
  if([row,row.props].some(x=>x&&(['private','unlisted','hidden','draft','disabled'].some(k=>/^(true|1|yes)$/i.test(String(x[k]).trim()))||['publish','public','published','enabled'].some(k=>/^(false|0|no)$/i.test(String(x[k]).trim()))||/^(scheduled|private|draft|unlisted|hidden|disabled)$/i.test(String(x.status||x.visibility||'').trim()))))continue;
  if(String(row.folder||'').split('/').some(k=>k.trim().toLowerCase()==='private'))continue;
  const start=String(row.date||'').slice(0,10);
  if(start&&!valid(start))continue;
  seen.add(row.key);
  const edits=new Map();
  for(const [day,label] of j7Log(row)){
   if(valid(day)&&(!start||day>start)&&!edits.has(day))edits.set(day,label==='Last updated'?'':String(label).slice(0,100));
  }
  if(!start&&!edits.size)continue;
  const id=notes.push([row.url,row.title,row.kind])-1;
  if(start)events.push([start,0,id]);
  for(const [day,label] of edits)events.push([day,1,id,label]);
 }
 return {notes,events:events.sort((x,y)=>x[0].localeCompare(y[0])||x[1]-y[1])};
}
function p1Activity(a,bar,toggle,signal){
 const DAY=864e5,PITCH=6,MONTHS='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
 const today=()=>{const d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY};
 const dayIndex=s=>Date.parse(s+'T00:00:00Z')/DAY;
 const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const seg=(n,base,cap)=>Math.min(cap,Math.round(base*(.1+.9*Math.sqrt(n))));
 const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
 const on=(node,type,fn,opts={})=>node.addEventListener(type,fn,{...opts,signal});
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function go(url,e){
  const link=el('a');link.href=url;
  if(e.ctrlKey||e.metaKey){link.target='_blank';link.rel='noopener'}
  root.append(link);link.click();link.remove();
 }
 const drop=el('div','p1-drop'),panel=el('div','p1-panel'),root=el('div','p1-calendar');
 drop.id='p1-calendar-panel';root.dataset.dir='down';panel.append(root);drop.append(panel);bar.after(drop);
 toggle.classList.remove('jh-read');toggle.classList.add('p1-toggle');
 toggle.title='Writing timeline';toggle.setAttribute('aria-label',toggle.title);
 toggle.setAttribute('aria-controls',drop.id);toggle.setAttribute('aria-expanded','false');
 let built=false,settle=0,reset=()=>{};
 const isOpen=()=>drop.hasAttribute('data-open');
 function set(open){
  clearTimeout(settle);
  drop.removeAttribute('data-settled');
  drop.toggleAttribute('data-open',open);drop.inert=!open;
  toggle.setAttribute('aria-expanded',String(open));
  if(!open){reset();return}
  if(!built){
   const limit=new Date(today()*DAY).toISOString().slice(0,10);
   const data=p1Calendar(a.jhMap.rows,limit);
   if(!data.events.length)root.textContent='No dated writing available.';
   else build(root,data,on);
   built=true;
  }
  root.querySelector('.p1-scroll')?.focus({preventScroll:true});
  settle=setTimeout(()=>drop.setAttribute('data-settled',''),reduce.matches?0:320);
 }
 toggle.onclick=()=>set(!isOpen());
 on(doc,'keydown',e=>{
  if(!isOpen()||e.key!=='Escape'||doc.querySelector('dialog[open]')||e.target?.closest?.('.jh-meta,.jr-settings,.jr-outline'))return;
  e.preventDefault();e.stopPropagation();
  if(root.hasAttribute('data-active')){reset();root.querySelector('.p1-scroll')?.focus({preventScroll:true});return}
  set(false);toggle.focus({preventScroll:true});
 },{capture:true});
 signal.addEventListener('abort',()=>{clearTimeout(settle);drop.remove()},{once:true});
 // Adapted from Ewan Pedersen's ewan-timeline client, see NOTICE.txt.
 function build(root, json, on) {
    const { notes, events } = json
    if (!events.length) throw new Error("empty")
    const first = Math.min(dayIndex(events[0][0]),today()-Math.max(119,Math.ceil(root.clientWidth/PITCH)))
    if(today()-first>36525){
      root.style.overflow='auto'
      for(const [day,,id] of [...events].reverse()){
       const line=el('div'),l=el('a','',notes[id][1]);l.href=notes[id][0];line.append(day+' · ',l);root.append(line)
      }
      return
    }
    const n = Math.max(today(), dayIndex(events.at(-1)[0])) - first + 1
    const days = new Array(n).fill(null)
    for (const [iso, k, note, label, anchor] of events) {
      const i = dayIndex(iso) - first
      if (i >= 0 && i < n) (days[i] ??= []).push({ k, note, label, anchor })
    }

    let html = ""
    for (let i = 0; i < n; i++) {
      const date = new Date((first + i) * DAY)
      const month = date.getUTCDate() === 1
      const list = days[i]
      let inner = '<i class="p1-t"></i>'
      if (list) {
        const created = list.filter((e) => !e.k).length
        const updated = list.length - created
        inner =
          (created ? `<i class="p1-n" style="height:${seg(created, 11, 34)}px"></i>` : "") +
          (updated ? `<i class="p1-u" style="height:${seg(updated, 8, 12)}px"></i>` : "")
      }
      html += `<span class="p1-d" style="--i:${i}"${list ? " data-a" : ""}${month ? " data-m" : ""}>${inner}</span>`
      const m = date.getUTCMonth()
      const roomy = i === 0 && 32 - date.getUTCDate() > 10
      if (month || roomy) {
        const text =
          m === 0
            ? date.getUTCFullYear()
            : i === 0
              ? `${MONTHS[m]} ${date.getUTCFullYear()}`
              : MONTHS[m]
        html += `<span class="p1-m" style="--i:${i}">${text}</span>`
      }
    }

    root.innerHTML =
      `<div class="p1-scroll" tabindex="0" role="group" aria-label="Notes by day">` +
      `<div class="p1-track" style="width:calc(var(--p1-pad) * 2 + ${n} * var(--p1-pitch))">` +
      `<span class="p1-cursor"></span>${html}</div></div>` +
      `<div class="p1-card" aria-live="polite"></div>`
    const scroll = root.querySelector(".p1-scroll")
    const track = root.querySelector(".p1-track")
    const card = root.querySelector(".p1-card")
    const dayEls = track.querySelectorAll(".p1-d")
    const touch = matchMedia("(hover: none)").matches
    const active = days.flatMap((d, i) => (d ? [i] : []))
    let pad = 0
    let sel = -1
    let pinned = false
    let hoverX = null
    let lifted = []

    const href = (e) => notes[e.note][0]
    const dayAt = (x) =>
      clamp(Math.floor((x - track.getBoundingClientRect().left - pad) / PITCH), 0, n - 1)
    // Days with notes pull the cursor from two days away.
    const snap = (i) => {
      if (days[i]) return i
      for (let d = 1; d <= 2; d++) {
        if (days[i - d]) return i - d
        if (days[i + d]) return i + d
      }
      return i
    }

    function lift(c) {
      for (const el of lifted) el.style.transform = ""
      lifted = []
      if (c < 0) return
      for (let d = -4; d <= 4; d++) {
        const el = dayEls[c + d]
        if (!el) continue
        el.style.transform = `scaleY(${(1 + 0.25 * Math.exp(-(d * d) / 3)).toFixed(3)})`
        lifted.push(el)
      }
    }

    function place() {
      if (sel < 0) return
      const x = pad + sel * PITCH + PITCH / 2 - scroll.scrollLeft
      const width = card.offsetWidth
      root.style.setProperty("--x", `${clamp(x - width / 2, 0, root.clientWidth - width)}px`)
    }

    function render(i) {
      const date = new Date((first + i) * DAY)
      const list = days[i] ?? []
      card.innerHTML =
        `<time>${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}</time>` +
        (list.length
          ? `<ul>${list
              .map((e) => {
                const sub = e.k && e.label && !/^update$/i.test(e.label) ? e.label : ""
                return (
                  `<li><a href="${esc(href(e))}"><span class="p1-k" data-k="${e.k}">${e.k ? "update" : notes[e.note][2]==="note"?"new note":"new post"}</span>` +
                  `${esc(notes[e.note][1])}${sub ? `<span class="p1-sub"> — ${esc(sub)}</span>` : ""}</a></li>`
                )
              })
              .join("")}</ul>`
          : "")
      card.scrollTop = 0
    }

    function select(i) {
      if (i === sel) return false
      dayEls[sel]?.classList.remove("on")
      sel = i
      lift(i)
      if (i < 0) {
        delete root.dataset.active
        return true
      }
      dayEls[i].classList.add("on")
      root.style.setProperty("--c", String(i))
      render(i)
      root.dataset.active = ""
      place()
      return true
    }

    const unpin = () => {
      pinned = false
      delete root.dataset.pinned
    }

    reset=()=>{unpin();hoverX=null;select(-1);delete root.dataset.engaged}
    function activate(i, event) {
      const list = days[i]
      if (pinned && i === sel) return unpin()
      unpin()
      if (list?.length === 1) return go(href(list[0]), event)
      select(i)
      if (list) {
        pinned = true
        root.dataset.pinned = ""
      }
    }

    function reveal(i) {
      const x = pad + i * PITCH
      if (touch) scroll.scrollLeft = i * PITCH
      else if (x < scroll.scrollLeft + 24 || x > scroll.scrollLeft + scroll.clientWidth - 24)
        scroll.scrollLeft = x - scroll.clientWidth / 2
    }

    const edges = () => {
      const max = scroll.scrollWidth - scroll.clientWidth
      scroll.toggleAttribute("data-start", scroll.scrollLeft > 1)
      scroll.toggleAttribute("data-end", scroll.scrollLeft < max - 1)
    }

    const setPad = () => {
      pad = touch ? Math.max(0, scroll.clientWidth / 2 - PITCH / 2) : 0
      root.style.setProperty("--p1-pad", `${pad}px`)
    }

    if (touch) root.dataset.touch = ""
    setPad()
    scroll.scrollLeft = scroll.scrollWidth
    edges()
    root.dataset.state = "ready"

    on(window, "resize", () => {
      setPad()
      edges()
      place()
    })
    on(document, "pointerdown", (e) => {
      if (root.contains(e.target)) return
      unpin()
      select(-1)
    })

    let frame = 0
    signal.addEventListener("abort",()=>cancelAnimationFrame(frame),{once:true})
    on(
      scroll,
      "scroll",
      () => {
        if (frame) return
        frame = requestAnimationFrame(() => {
          frame = 0
          edges()
          if (touch) {
            if (!root.hasAttribute("data-engaged")) return
            const i = clamp(Math.round(scroll.scrollLeft / PITCH), 0, n - 1)
            select(i)
          } else if (hoverX !== null && !pinned) select(snap(dayAt(hoverX)))
          else place()
        })
      },
      { passive: true },
    )

    if (touch) {
      on(scroll, "touchstart", () => (root.dataset.engaged = ""), { passive: true })
      on(scroll, "click", (e) => {
        root.dataset.engaged = ""
        const i = snap(dayAt(e.clientX))
        if (i === sel && days[i]?.length === 1) return go(href(days[i][0]), e)
        scroll.scrollTo({ left: i * PITCH, behavior: reduce.matches?"auto":"smooth" })
        select(i)
      })
    } else {
      let drag = null
      on(scroll, "pointerdown", (e) => {
        if (e.pointerType === "touch" || e.button !== 0) return
        drag = { x: e.clientX, left: scroll.scrollLeft, moved: false }
      })
      on(scroll, "pointermove", (e) => {
        if (e.pointerType === "touch") return
        hoverX = e.clientX
        if (drag) {
          const dx = e.clientX - drag.x
          if (!drag.moved && Math.abs(dx) > 4) {
            drag.moved = true
            scroll.dataset.dragging = ""
            scroll.setPointerCapture(e.pointerId)
          }
          if (drag.moved) {
            scroll.scrollLeft = drag.left - dx
            return
          }
        }
        if (!pinned) select(snap(dayAt(e.clientX)))
      })
      on(scroll,"pointercancel",()=>{drag=null;delete scroll.dataset.dragging})
      on(scroll, "pointerup", (e) => {
        if (e.pointerType === "touch") return
        const d = drag
        drag = null
        delete scroll.dataset.dragging
        if (d && !d.moved) activate(snap(dayAt(e.clientX)), e)
      })
      on(scroll, "pointerleave", (e) => {
        if (e.pointerType === "touch" || drag?.moved) return
        hoverX = null
        if (!pinned) select(-1)
      })
    }

    on(scroll, "keydown", (e) => {
      let i = -1
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const dir = e.key === "ArrowRight" ? 1 : -1
        const from = sel >= 0 ? sel : dir > 0 ? -1 : n
        i =
          dir > 0 ? (active.find((a) => a > from) ?? -1) : (active.findLast((a) => a < from) ?? -1)
      } else if (e.key === "Home") i = active[0]
      else if (e.key === "End") i = active.at(-1)
      else if (e.key === "Enter" && sel >= 0) {
        e.preventDefault()
        activate(sel, e)
        if (pinned) card.querySelector("a")?.focus()
        return
      } else if (e.key === "Escape") {
        unpin()
        select(-1)
        return
      } else return
      e.preventDefault()
      if (i < 0) return
      unpin()
      reveal(i)
      select(i)
    })
    on(root, "keydown", (e) => {
      if (e.key !== "Escape" || !card.contains(e.target)) return
      unpin()
      scroll.focus()
    })
    on(root, "focusout", (e) => {
      if (root.contains(e.relatedTarget)) return
      unpin()
      if (hoverX === null) select(-1)
    })
  }


}
function p1Details(a,meta,item,signal){
 const drawer=el('span','p1-drawer');
 drawer.id='p1-article-info';drawer.setAttribute('role','region');drawer.hidden=true;
 let current=null,pinned=false,timer;
 const stop=()=>clearTimeout(timer);
 function close(){
  stop();current?.setAttribute('aria-expanded','false');current=null;pinned=false;
  drawer.hidden=true;
 }
 function delay(){stop();timer=setTimeout(()=>{if(!pinned)close()},150)}
 function trigger(b,label,fill){
  b.setAttribute('aria-controls',drawer.id);b.setAttribute('aria-label',label);b.setAttribute('aria-expanded','false');
  function open(){
   stop();if(current===b)return;
   close();current=b;b.setAttribute('aria-expanded','true');
   drawer.setAttribute('aria-label',label);drawer.replaceChildren();fill();drawer.hidden=false;
  }
  b.onpointerenter=e=>{if(e.pointerType==='mouse'&&!pinned)open()};
  b.onpointerleave=delay;
  b.onfocus=()=>{if(b.matches(':focus-visible'))open()};
  b.onclick=()=>{if(pinned&&current===b){close();return}open();pinned=true};
 }
 function line(label,value){
  const row=el('span','p1-row');row.append(el('span','',label),el('span','',value));drawer.append(row);
 }
 const date=meta.querySelector('time'),stats=meta.querySelector('.jh-stats'),graph=meta.querySelector('.jh-map');
 if(date){
  const b=button('',()=>{});b.className='p1-date';date.replaceWith(b);b.append(date);date.removeAttribute('title');
  trigger(b,'Publication history · '+date.textContent,()=>{
   line('Published',date.textContent+(item.time?' · '+item.time:''));
   if(jhDate(item.updated))line('Modified on',jhDate(item.updated));
   for(const [when,label] of j7Log(item)){
    if(jhDate(when)&&!['Published','Last updated'].includes(label))line(jhDate(when),label);
   }
  });
 }
 if(stats){
  const b=button(stats.textContent,()=>{});b.className='p1-stats';stats.replaceWith(b);
  trigger(b,'Reading details · '+b.textContent,()=>{
   line('Length',item.words.toLocaleString()+' words · '+b.textContent);
   if(j7Stage(item))line('Stage',j7Stage(item));
   if(item.category||item.folder)line('Filed under',String(item.category||item.folder));
   const sections=[...a.querySelectorAll(':scope > h2,:scope > h3')];
   if(sections.length)line('Headings',String(sections.length));
  });
 }
 if(graph){
  graph.removeAttribute('title');
  trigger(graph,'Connected pages · '+a.jhMap.count,()=>{
   const {model,key}=a.jhMap;
   for(const [label,edges] of [['Links here',model.incoming.get(key)],['Links from here',model.out.get(key)]]){
    if(!edges.size)continue;
    drawer.append(el('strong','',label+' · '+edges.size));
    for(const id of edges.keys()){
     const r=model.by.get(id);if(!r)continue;
     const link=el('a','',r.title);link.href=r.url;drawer.append(link);
    }
   }
   if(!a.jhMap.count)drawer.append(el('span','','No direct connections yet.'));
   drawer.append(button('Open Discover ↗',()=>{close();a.jhMap.open()}));
  });
 }
 meta.append(drawer);
 drawer.onpointerenter=stop;drawer.onpointerleave=delay;
 drawer.onfocusin=()=>{stop();pinned=true};
 meta.onfocusout=e=>{if(!meta.contains(e.relatedTarget)&&!pinned)close()};
 meta.onkeydown=e=>{if(e.key==='Escape'&&current){e.stopPropagation();e.preventDefault();const b=current;b.focus();close()}};
 const outside=e=>{if(!meta.contains(e.target))close()};
 doc.addEventListener('pointerdown',outside,{signal});doc.addEventListener('focusin',outside,{signal});
 signal.addEventListener('abort',close,{once:true});
}

function jhDate(value){
 const v=String(value||'').slice(0,10);
 if(!/^\d{4}-\d\d-\d\d$/.test(v))return '';
 const d=new Date(v+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().startsWith(v)?d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
}
function jhHeader(a,controls,signal){
 const title=a.querySelector(':scope > h1');
 if(!title?.tagName)return;
 a.classList.add('jh-page');
 if(doc.head&&!doc.getElementById('p0-fonts')){
  const faces=doc.createElement('link');
  faces.id='p0-fonts';faces.rel='stylesheet';
  faces.href='https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Newsreader:ital,wght@0,400;0,500;1,400&display=swap';
  doc.head.append(faces);
 }
 let bar=a.querySelector(':scope > .crumbs')||a.closest('.view')?.querySelector('.pa-crumbs');
 const anchor=(label,url)=>{const l=el('a','',label);l.href=url;return l};
 if(!bar){
  bar=el('nav','crumbs');
  const current=el('span','',title.textContent);current.setAttribute('aria-current','page');bar.append(anchor('Home','/'),el('i','','›'),anchor('Writing','/index.html#/writing'),el('i','','›'),current);
  title.before(bar);
 }
 bar.classList.add('jh-bar');bar.setAttribute('aria-label','Breadcrumb');
 let trail=bar.querySelector('.pa-trail');
 if(!trail){
  trail=el('span','jh-trail');
  if(a.classList.contains('note-main'))trail.append(anchor('Home','https://jeffnet.blog/'),el('i','','›'));
  for(const n of [...bar.childNodes]){
   if(n.nodeType===3&&n.textContent.trim()==='/'){const sep=el('i','','›');trail.append(sep);continue}else if(n.nodeType===3&&!n.textContent.trim())continue;
   else if(n.textContent.trim()==='/'){trail.append(el('i','','›'));continue}
   trail.append(n);
  }
  bar.append(trail);
 }
 trail.classList.add('jh-trail');
 const icons=el('span','jh-icons');
 bar.append(icons);
 function icon(label,path,fn){
  const b=button('',fn);b.className='jh-icon';b.title=label;b.setAttribute('aria-label',label);
  b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">'+path+'</svg>';
  icons.append(b);return b;
 }
 const read=icon('Reading settings','<path d="M3 5v9m5-9v15m5-15v6m5-6v11m4-11v5"/>',()=>controls.firstElementChild.click());
 read.classList.add('jh-read');
 const theme=doc.querySelector('#theme-toggle,.theme-toggle,#pa-theme');
 if(theme)icon('Switch colour theme','<circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',()=>theme.click());
 const more=icon('Article tools','<path stroke-width="3.6" d="M4 12h.01M12 12h.01M20 12h.01"/>',()=>expand(!a.classList.contains('jh-open')));
 function expand(open){a.classList.toggle('jh-open',open);more.setAttribute('aria-expanded',String(open))}
 expand(false);
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&a.classList.contains('jh-open')){expand(false);more.focus()}},{signal});
 doc.addEventListener('click',e=>{if(!more.contains(e.target)&&!e.target.closest('.jw-tools,.jr-controls'))expand(false)},{signal});
 let timeline=false,details;
 signal.addEventListener('abort',()=>details?.abort(),{once:true});
 function render(){
  if(!timeline&&a.jhMap?.rows){
   p1Activity(a,bar,read,signal);timeline=true;
  }
  const item=a.jhItem;if(!item)return;
  let meta=a.querySelector(':scope > .meta');
  if(!meta){meta=el('p','meta');title.after(meta)}
  meta.classList.add('jh-meta');meta.replaceChildren();
  function stamp(v,label){
   const date=jhDate(v);if(!date)return;
   const t=el('time','',label+date);t.dateTime=String(v).slice(0,10);
   t.title=label?label+date:'Published '+date+(item.time?' · '+item.time:'');meta.append(t);
  }
  stamp(item.date,'');
  let detail=a.querySelector(':scope > .jh-detail');
  const revised=jhDate(item.updated),stage=j7Stage(item);
  if(revised||stage){
   if(!detail){detail=el('div','jh-detail');meta.after(detail)}
   detail.replaceChildren();
   if(revised){
    const t=el('time','','Modified on '+revised);t.dateTime=String(item.updated).slice(0,10);detail.append(t);
   }
   if(stage)detail.append((revised?' · ':'')+stage);
  }else detail?.remove();
  const count=item.words.toLocaleString()+' words',min=Math.max(1,Math.ceil(item.words/210))+' min read';
  const stats=el('span','jh-stats',min);stats.title=count;meta.append(stats);
  const tags=el('span','jh-tags');tags.setAttribute('aria-label','Topics');
  for(const t of String(item.tags||'').split(',').map(t=>t.trim().replace(/^#/,'')).filter(Boolean)){
   if(tags.childNodes.length)tags.append(' · ');
   tags.append(anchor(t,'https://jeffnet.blog/index.html#/tag/'+t.split('/').map(encodeURIComponent).join('/')));
  }
  if(tags.childNodes.length)meta.append(tags);
  if(a.jhMap){
   const b=button('',a.jhMap.open);b.className='jh-map';
   b.innerHTML='<svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.5"><path d="M5 13l4-7m2 0 4 7"/><circle cx="10" cy="4" r="2.4"/><circle cx="4" cy="15" r="2.4"/><circle fill="currentColor" cx="16" cy="15" r="2.4"/></svg>';
   b.append(String(a.jhMap.count),'⌄');b.title='Discover · '+a.jhMap.count+' connected pages';b.setAttribute('aria-label',b.title);meta.append(b);
  }
  if(meta.nodeType===1){
   details?.abort();details=new AbortController();p1Details(a,meta,item,details.signal);
  }
  const info=a.querySelector(':scope > .jw-tools .jw-info');
  if(info){info.textContent=[count,item.category].filter(Boolean).join(' · ');info.hidden=false}
 }
 render();a.addEventListener('jw-ready',render,{signal});a.addEventListener('jd-ready',render,{signal});
 signal.addEventListener('abort',()=>{icons.remove();a.classList.remove('jh-page','jh-open');bar.classList.remove('jh-bar')},{once:true});
}
function j6UI(a,controls,signal){
 if(!a.parentElement)return;
 function combine(){
  const tools=a.querySelector(':scope > .jw-tools'),meta=a.querySelector(':scope > .meta');
  if(!tools)return;
  const info=tools.querySelector('.jw-info');
  if(info&&meta){meta.dataset.count=info.textContent;info.hidden=true}
  if(!tools.contains(controls))tools.prepend(controls);
 }
 combine();a.addEventListener('jw-ready',combine,{signal});
 if(typeof jhHeader==='function')jhHeader(a,controls,signal);
 const shell=a.closest('.note-layout,main')||a.parentElement;
 
 const headings=new Map();
 function wire(){
  for(const nav of shell.querySelectorAll('.note-left .note-contents,.note-side .side-library,.pa-left .pa-tl,.pa-right .pa-library,.note-left .side-linked')){
   if(nav.dataset.j6)continue;
   const h=nav.querySelector(':scope > h2');if(!h)continue;
   nav.dataset.j6='1';
   const key='section:'+nav.classList[0]+':'+h.textContent.trim();
   const b=button(h.textContent,()=>{const closed=!nav.classList.contains('j6-folded');save(key,String(closed));paint(closed)});
   b.className='j6-section';h.replaceChildren(b);
   function paint(closed=read(key)==='true'){nav.classList.toggle('j6-folded',closed);b.setAttribute('aria-expanded',String(!closed))}
   paint();
   for(const link of nav.querySelectorAll('a[href^="#"]')){
    const heading=doc.getElementById(link.hash.slice(1));
    if(heading&&a.contains(heading)){headings.set(heading,link)}
   }
   for(const folder of nav.querySelectorAll('details')){
    const parts=[];let node=folder;
    while(node&&node!==nav){if(node.tagName==='DETAILS')parts.unshift(node.querySelector('summary')?.textContent.trim());node=node.parentElement}
    const k='folder:'+JSON.stringify(parts);
    const current=folder.querySelector('li.is-current>a,[aria-current="page"]');
    if(current){folder.open=true;current.setAttribute('aria-current','page')}
    else if(read(k)!==null)folder.open=read(k)==='true';
    folder.addEventListener('toggle',()=>save(k,String(folder.open)),{signal});
   }
  }
 }
 wire();
 const observer=new MutationObserver(wire);
 for(const side of shell.querySelectorAll('.note-left,.note-side,.pa-left,.pa-right'))observer.observe(side,{childList:true,subtree:true});
 signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
 let last;
 return (top,progress)=>{
  shell.style?.setProperty('--p1-progress',String(progress||0));
  let active;
  for(const [h,link] of headings){
   if(!h.isConnected||!h.getClientRects().length)continue;
   if(!active||h.getBoundingClientRect().top<=top+105)active=link;
  }
  if(last!==active){
   last?.removeAttribute('aria-current');active?.setAttribute('aria-current','location');last=active;
   const side=active?.closest('.note-left,.pa-left');
   if(side&&side.scrollHeight>side.clientHeight&&getComputedStyle(side).position!=='static'){
    const box=side.getBoundingClientRect(),r=active.getBoundingClientRect();
    if(r.top<box.top||r.bottom>box.bottom)side.scrollTop+=r.top-box.top-side.clientHeight/3;
   }
  }
 };
}

// Responsive readers keep src intact for downloads and the original viewer.
function j6Sources(url,entry){
 if(!entry||!(entry.w>0&&entry.h>0)||!Array.isArray(entry.variants))return '';
 return entry.variants.filter(([p,w])=>/^reader-images\/[a-f0-9]{20}-\d+\.webp$/.test(p)&&Number.isInteger(w)&&w>0)
  .map(([p,w])=>url.origin+'/'+p+' '+w+'w').join(', ');
}
function j6Images(article,signal){
 if(!article.parentElement)return;
 function scan(root){
  const selector='img[src]:not([srcset]):not([data-j6]):not(.web-button)';
  for(const img of root.matches(selector)?[root]:root.querySelectorAll(selector)){
   let url,key;
   try{url=new URL(img.src);key=decodeURIComponent(url.pathname)}catch{continue}
   if(!['https://jeffnet.blog','https://notes.jeffnet.blog',location.origin].includes(url.origin)||!/^\/(images|img)\//.test(key)||img.closest('.comments,.jb,.imgview'))continue;
   img.dataset.j6='pending';
   readerIndex(url.origin).then(index=>{
    if(signal.aborted||!img.isConnected||img.src!==url.href)return;
    const data=index[key],set=j6Sources(url,data);
    if(!set){img.dataset.j6='original';return}
    if(!img.hasAttribute('width')&&!img.hasAttribute('height')){img.width=data.w;img.height=data.h}
    img.decoding='async';
    img.addEventListener('error',()=>{
     img.removeAttribute('srcset');img.removeAttribute('sizes');img.dataset.j6='original';img.src=url.href;
    },{once:true});
    img.dataset.j6='responsive';
    img.sizes='auto, (max-width: 750px) 94vw, 740px';img.srcset=set;
   });
  }
 }
 const watcher=new MutationObserver(changes=>{
  for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===1 && node.isConnected)scan(node);
 });
 watcher.observe(article,{subtree:true,childList:true});signal.addEventListener('abort',()=>watcher.disconnect(),{once:true});scan(article);
}

let article,cleanup=()=>{},settings,outline;
function setup(){
 const next=doc.querySelector('.note-main')||(body.dataset.page==='post'&&(!body.dataset.publish||body.dataset.publish<=nowStamp())?doc.querySelector('article.article'):null);
 if(next===article)return;
 cleanup();article=next;if(!next)return;
 const a=next,view=body.classList.contains('post-app')?a.closest('.view'):null;
 const path=location.pathname==='/'?location.hash:location.pathname;
 const key='read:'+path,old=+read(key);
 const ac=new AbortController(),opts={signal:ac.signal};
 body.classList.add('jr-reading');
 const controls=el('div','jr-controls'),meter=el('div','jr-meter');
 meter.setAttribute('aria-hidden','true');
 settings=el('div','jr-settings');outline=el('nav','jr-outline');
 outline.setAttribute('aria-label','On this page');
 settings.hidden=outline.hidden=true;body.append(settings,outline,meter);
 const meta=a.querySelector(':scope > .meta,:scope > h1');
 (a.querySelector(':scope > .meta')||meta)?.after(controls);
 const toggle=button('Reading',()=>{outline.hidden=true;settings.hidden=!settings.hidden;toggle.setAttribute('aria-expanded',String(!settings.hidden))});
 controls.append(toggle);
 jdStart(a,controls,openPanel,ac.signal);
 const spy6=j6UI(a,controls,ac.signal);
 j6Images(a,ac.signal);
 const focus=button('Hestia Focus',()=>setFocus(!body.classList.contains('jr-clean')));
 function setFocus(yes){body.classList.toggle('jr-clean',yes);focus.setAttribute('aria-pressed',yes);focus.textContent=yes?'Exit focus':'Hestia Focus';ask()}
 const side=button('Open links in panels',()=>{linksInPanel=!linksInPanel;side.setAttribute('aria-pressed',linksInPanel)});
 settings.append(focus);
 if(!framed){
  const restore=button('Show pinned pages',()=>{if(stack){stack.hidden=false;body.classList.add('jr-split');activate(current);settings.hidden=true}});
  restore.hidden=true;
  toggle.addEventListener('click',()=>restore.hidden=!stack?.hidden);
  settings.append(side,restore);
 }
 const ranges=[];
 for(const [name,label,min,max,step,initial,unit] of [['size','Text',14,26,.2,17.6,'px'],['spacing','Spacing',1.3,2.2,.1,1.7,''],['width','Width',440,940,2,654,'px']]){
  const row=el('label','',label),range=el('input'),out=el('output');
  range.type='range';range.min=min;range.max=max;range.step=step;range.value=read('pref-'+name)||initial;range.setAttribute('aria-label',label);
  function paint(){out.textContent=range.value+unit;if(read('pref-'+name))root.style.setProperty('--jr-'+name,range.value+unit);else root.style.removeProperty('--jr-'+name)}
  range.oninput=()=>{body.classList.add('jr-custom');save('pref-'+name,range.value);paint();ask()};
  if(read('pref-'+name))body.classList.add('jr-custom');
  paint();ranges.push(()=>{range.value=initial;save('pref-'+name,'');paint()});row.append(range,out);settings.append(row);
 }
 settings.append(button('Reset type',()=>{ranges.forEach(f=>f());body.classList.remove('jr-custom');ask()}),button('Done',()=>{settings.hidden=true;toggle.focus()}));
 const titles=Array.from(a.children).filter(x=>/^H[2-6]$/.test(x.tagName));
 const folded=new Set(),sections=new Map(),jumps=[];
 function refresh(){
  const hidden=new Set();
  for(const h of folded)for(const node of foldRange(h))hidden.add(node);
  for(const node of a.children)node.classList.toggle('jr-folded',hidden.has(node));
  for(const [h,b] of sections)b.setAttribute('aria-expanded',String(!folded.has(h)));
  ask();
 }
 function reveal(node){for(const h of folded)if(foldRange(h).some(n=>n.contains(node)))folded.delete(h);refresh()}
 for(const h of titles){
  const title=h.textContent.trim();
  const b=button('',()=>{if(folded.has(h))folded.delete(h);else folded.add(h);refresh()});
  b.classList.add('jr-fold');b.setAttribute('aria-label','Toggle '+title);b.setAttribute('aria-expanded','true');
  sections.set(h,b);h.prepend(b);
  const jump=button(title,()=>{reveal(h);h.scrollIntoView({block:'start'});if(small.matches)outline.hidden=true});
  jump.style.paddingLeft=(6+(+h.tagName[1]-2)*12)+'px';outline.append(jump);jumps.push(jump);
 }
 if(titles.length){
  controls.append(button('Contents',()=>{settings.hidden=true;outline.hidden=!outline.hidden;ask()}));
  outline.prepend(button('Close contents',()=>outline.hidden=true));
 }
 for(const note of a.querySelectorAll('aside.jn-sidenote')){
  const d=el('details','jn-callout jn-sidenote'),label=note.querySelector('.jn-caption');
  const summary=el('summary');if(label)summary.append(...label.childNodes);else summary.textContent='Sidenote';d.append(summary);label?.remove();d.append(...note.childNodes);d.open=!small.matches;note.replaceWith(d);
 }
 margins(a,ac.signal);
 a.addEventListener('click',e=>{
  const ref=e.target.closest('.fn-ref');if(!ref)return;
  const text=doc.getElementById(ref.hash.slice(1));if(!text)return;
  e.preventDefault();e.stopImmediatePropagation();
  const prev=ref.parentElement.nextElementSibling;
  if(prev?.classList.contains('jr-foot')){prev.remove();return}
  const box=el('span','jn-sidenote jr-foot',text.textContent.replace(/[↩↵↑]$/,''));
  box.style.display='block';ref.parentElement.after(box);
 },{capture:true,signal:ac.signal});
 doc.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#"]');
  if(link?.hash){const dest=doc.getElementById(link.hash.slice(1));if(dest&&a.contains(dest))reveal(dest)}
  if(!e.target.closest(".jh-read")&&!controls.contains(e.target)&&!settings.contains(e.target)&&!outline.contains(e.target)){settings.hidden=outline.hidden=true;toggle.setAttribute('aria-expanded','false')}
 },{capture:true,signal:ac.signal});
 let raf=0,timer,last=0,moved=false;
 function bounds(){
  const r=a.getBoundingClientRect(),top=view?view.getBoundingClientRect().top:0;
  const last=a.querySelector(':scope > .share,:scope > .comments');
  const bottom=last?last.getBoundingClientRect().top:r.bottom;
  return {top,offset:top-r.top,length:Math.max(0,bottom-r.top-(view?view.clientHeight:innerHeight))};
 }
 function update(){
  raf=0;const {top,offset,length}=bounds();
  last=length?Math.max(0,Math.min(1,offset/length)):0;
  spy6?.(top,last);meter.style.transform='scaleX('+last+')';
  if(!outline.hidden){
   let active=0;
   titles.forEach((h,i)=>{if(h.getClientRects().length&&h.getBoundingClientRect().top<=top+105)active=i});
   jumps.forEach((j,i)=>j.setAttribute('aria-current',String(i===active)));
  }
 }
 function ask(){if(!raf)raf=requestAnimationFrame(update)}
 function remember(){if(moved&&!framed)save(key,last)}
 (view||window).addEventListener('scroll',()=>{moved=true;ask();clearTimeout(timer);timer=setTimeout(remember,350)},opts);
 window.addEventListener('pagehide',remember,opts);window.addEventListener('resize',ask,opts);
 const observer=new ResizeObserver(ask);observer.observe(a);
 if(framed&&window.name==='jeffnet-reader')setFocus(true);
 if(old>.03&&old<.98&&!framed&&(!location.hash||location.pathname==='/')){
  const resume=button('Resume '+Math.round(old*100)+'%',()=>{
   const {length,offset}=bounds();(view||window).scrollBy({top:old*length-offset,behavior:'instant'});resume.remove();
  });controls.append(resume);
 }
 ask();
 cleanup=()=>{remember();clearTimeout(timer);cancelAnimationFrame(raf);ac.abort();observer.disconnect();for(const n of [settings,outline,meter,controls])n.remove();body.classList.remove('jr-reading','jr-clean','jr-custom');root.style.removeProperty('--jr-width');linksInPanel=false};
}
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.key!=='Escape'||doc.querySelector('dialog[open]'))return;
 if(settings&&!settings.hidden)settings.hidden=true;
 else if(outline&&!outline.hidden)outline.hidden=true;
 else if(stack&&!stack.hidden){if(current.pinned){stack.hidden=true;body.classList.remove('jr-split')}else remove(current)}
 else if(body.classList.contains('jr-clean'))settings?.querySelector('button')?.click();
});
setup();
const app=doc.getElementById('app');
if(app)new MutationObserver(setup).observe(app,{childList:true});
})();

/* JEFFNET P3 · Hybrid pointer */
;(() => {
  if (typeof window === 'undefined' || !window.matchMedia || !window.PointerEvent) return;
  const doc = document;
  function mount() {
    if (doc.getElementById('jn-hybrid')) return;
    const fine = matchMedia('(any-pointer: fine)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const contrast = matchMedia('(forced-colors: active)');
    const layer = doc.createElement('div');
    layer.id = 'jn-hybrid';
    layer.setAttribute('aria-hidden','true');
    const style = doc.createElement('style');
    style.textContent = `
      #jn-hybrid {display:none;pointer-events:none;position:fixed;inset:0 auto auto 0;
        width:0;height:0;z-index:2147483647;color:#38583c}
      :root[data-theme="dark"] #jn-hybrid {color:#d4f6c6}
      @media(prefers-color-scheme:dark){:root:not([data-theme="light"]) #jn-hybrid{color:#d4f6c6}}
      @media(any-pointer:fine) and (forced-colors:none){
        #jn-hybrid[data-icon]{display:block}
        html [data-jn-pointer],html[data-jn-pointer]{cursor:none!important}
      }
      #jn-hybrid *{pointer-events:none}
      #jn-hybrid>span{position:absolute;top:-14px;left:-14px;width:28px;height:28px;will-change:transform}
      #jn-hybrid svg{display:block;width:28px;height:28px;filter:drop-shadow(0 0 1px var(--bg,#fff))}
      #jn-hybrid .jn-orbit{display:none}
      #jn-hybrid[data-icon="dot"] .jn-orbit{display:block}
      #jn-hybrid .jn-orbit::before{display:block;content:"";margin:4px;width:20px;height:20px;
        box-sizing:border-box;border:1px solid;border-radius:50%;opacity:.8}
      @media(prefers-reduced-motion:no-preference){
        #jn-hybrid svg,#jn-hybrid .jn-orbit::before{transition:transform 140ms ease}
        #jn-hybrid[data-press] svg,#jn-hybrid[data-press] .jn-orbit::before{transform:scale(.75)}
      }`;
    const tip = doc.createElement('span'), ring = doc.createElement('span');
    ring.className = 'jn-orbit';
    layer.append(ring,tip);
    doc.head.append(style);
    doc.body.append(layer);
    const icons = {
      dot:'<circle r="3" fill="currentColor" stroke="none"/>',
      hollow:'<circle r="8"/>',
      external:'<path d="M-7 7L7 -7H-5M7 -7V5"/>',
      cross:'<path d="M0 -12V-4M0 4V12M-12 0H-4M4 0H12"/>',
      zoom:'<circle r="8"/><path d="M6 6L12 12M-3 0H3M0 -3V3"/>',
      time:'<path d="M0 -11V11M-3 -11H3M-3 11H3"/>'
    };
    function iconFor(t,pressed) {
      if (doc.fullscreenElement || !t?.closest || !t.isConnected || !layer.isConnected ||
          t.closest('dialog,[popover],iframe,video,audio,input,textarea,select,option,[contenteditable]:not([contenteditable=false]),[draggable=true],:disabled,[role=textbox],[role=slider],.jr-grip,.jb-viewport,.p1-scroll[data-dragging],.jb-full')) return '';
      if (t.closest('canvas')) return !pressed && t.matches('canvas.pg-canvas') && t.style.cursor==='pointer' ? 'cross' : '';
      if (t.closest('.images img,.photo button')) return 'zoom';
      const link = t.closest('a[href]');
      if (link) {
        try {
          const url = new URL(link.getAttribute('href'), doc.baseURI);
          if (url.origin!==location.origin && !/^(?:www\.|notes\.)?jeffnet\.blog$/i.test(url.hostname)) return 'external';
        } catch {}
        return 'hollow';
      }
      if (t.closest('.p1-calendar') && !t.closest('.p1-card')) return 'time';
      if (t.closest('button,summary,label,[role=button],[role=link]')) return 'hollow';
      if (t.closest('p,li,blockquote,code,pre,kbd,math,.katex,h1,h2,h3,h4,h5,h6,figcaption,td,th,dt,dd,time,.jn-sidenote,.hp-quote,.jh-meta,caption')) return '';
      return 'dot';
    }
    let target=null, icon='', x=0,y=0,rx=0,ry=0,frame=0,scrollFrame=0,mouse=false,held=false;
    function put(el,a,b){el.style.transform='translate3d('+a+'px,'+b+'px,0)'}
    function ease(){
      frame=0;
      rx+=(x-rx)*.32;ry+=(y-ry)*.32;
      if (Math.abs(x-rx)+Math.abs(y-ry)>.3) frame=requestAnimationFrame(ease);
      else {rx=x;ry=y}
      put(ring,rx,ry);
    }
    function clear(){
      target?.removeAttribute('data-jn-pointer');target=null;
      layer.removeAttribute('data-icon');layer.removeAttribute('data-press');icon='';
      cancelAnimationFrame(frame);frame=0;
    }
    function leave(){
      mouse=held=false;clear();cancelAnimationFrame(scrollFrame);scrollFrame=0;
    }
    function paint(t){
      if (!mouse || !fine.matches || contrast.matches || doc.hidden) return clear();
      const next=iconFor(t,held);
      if (!next || (held && next==='dot')) return clear();
      if (next!==icon) {
        clear();
        tip.innerHTML='<svg aria-hidden="true" viewBox="-14 -14 28 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">'+icons[next]+'</svg>';
        icon=next;layer.dataset.icon=icon;rx=x;ry=y;put(ring,x,y);
      }
      if (t!==target) {
        target?.removeAttribute('data-jn-pointer');target=t;
        target.setAttribute('data-jn-pointer','');
      }
      if (layer.hasAttribute('data-press')!==held) layer.toggleAttribute('data-press',held);
      put(tip,x,y);
      if (icon==='dot'){
        if (reduced.matches) {cancelAnimationFrame(frame);frame=0;put(ring,x,y)}
        else if (!frame) frame=requestAnimationFrame(ease);
      }
    }
    function move(e){
      if (e.pointerType!=='mouse' || (e.buttons & ~1)) return leave();
      mouse=true;held=!!(e.buttons&1);x=e.clientX;y=e.clientY;
      paint(e.target);
    }
    function refresh(){
      if (mouse && !scrollFrame) scrollFrame=requestAnimationFrame(()=>{
        scrollFrame=0;if(mouse)paint(doc.elementFromPoint(x,y));
      });
    }
    // Bubble after the graph has updated its hit test. Never intercept site shortcuts.
    doc.addEventListener('pointermove',move,{passive:true});
    doc.addEventListener('pointerdown',move,{capture:true,passive:true});
    doc.addEventListener('pointerup',e=>{move(e);refresh()},{capture:true,passive:true});
    doc.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave();else refresh()},true);
    for (const event of ['pointercancel','dragstart','visibilitychange','fullscreenchange','contextmenu','keydown']) doc.addEventListener(event,leave,true);
    for (const event of ['blur','pagehide']) window.addEventListener(event,leave);
    for (const event of ['scroll','resize','click']) window.addEventListener(event,refresh,{capture:true,passive:true});
    for (const media of [fine,reduced,contrast]) media.addEventListener('change',leave);
  }
  if(doc.body)mount();else doc.addEventListener('DOMContentLoaded',mount,{once:true});
})();
