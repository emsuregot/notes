/* Markdown shared by the note page and the editor preview.
  It understands what the blog editor does: ## headings, > quotes, bullet and numbered lists,
  **bold**, *italic*, ~~crossed out~~, `code`, fenced code blocks, [links](https://...) with an arrow,
  pictures (one alone, or several in a row as a grid, with captions), YouTube links, tables, and ---. */

function esc(text) {
return String(text).replace(/[&<>"']/g, function (c) {
return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
});
}

// Blocks addresses that could run code.
function fixLink(url) {
url = String(url).trim();

if (/^javascript:|^data:|^vbscript:/i.test(url.replace(/[\u0000- ]/g, ""))) { return "#"; }

return url;
}

/* ---------- Links and pictures ---------- */

// A link. One that leaves this site gets a north-east arrow and opens in a new tab.
// One that stays on this site gets a right arrow.
function linkHtml(label, url) {
var href = fixLink(url);

if (href === "#" || href.charAt(0) === "#") {
return '<a href="' + esc(href) + '">' + esc(label) + "</a>";
}

var web = /^https?:\/\//i.test(href);
var outside = web && href.split("/")[2] !== location.host;

return '<a href="' + esc(href) + '" class="' + (outside ? "link-out" : "link-in") + '"' +
(outside ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + esc(label) + "</a>";
}

// Obsidian and web editor share ![caption|480](url). Preserve the original link.
function pictureLabel(alt) {
  const label = String(alt || "");
  const size = label.match(/\|\s*([1-9]\d{0,3})(?:x[1-9]\d{0,3})?\s*$/i);
  return size ? { text: label.slice(0,size.index).trim(), width: Number(size[1]) } : { text:label, width:0 };
}
function imageHtml(alt, url) {
  const picture = pictureLabel(alt);
  alt = picture.text;
  const bounds = picture.width ? ' data-jn-width="' + picture.width +
    '" style="width:min(100%,' + picture.width + 'px);height:auto;max-width:100%"' : "";
// ![button: name](address) is a tiny 88x31 web button, shown at its real size.
if (/^button:/i.test(alt)) {
return '<img class="web-button" src="' + esc(fixLink(url)) + '" alt="' + esc(alt.replace(/^button:\s*/i, "")) + '" width="88" height="31" loading="lazy">';
}

return '<img' + bounds + (typeof window!=="undefined" && window.jeffnetImageAttrs ? window.jeffnetImageAttrs(fixLink(url)) : "") + ' src="' + esc(fixLink(url)) + '" alt="' + esc(alt) + '" loading="lazy">';
}

/* ---------- Links between notes ---------- */

var BLOG_SITE = "https://jeffnet.blog/";

function slugify(text) {
  return String(text || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// [[Title#Heading|words]]: target, heading and words apart.
function wikiParse(raw) {
  var target = String(raw), label = "", heading = "", bar = target.indexOf("|");

  if (bar !== -1) { label = target.slice(bar + 1).trim(); target = target.slice(0, bar); }

  var hash = target.indexOf("#");

  if (hash !== -1 && target.slice(hash + 1).trim()) { heading = target.slice(hash + 1).trim(); target = target.slice(0, hash); }

  return { target: target.trim(), heading: heading, label: label };
}

// The editor sets window.noteResolver(target) so it can look notes up by link name, title or alias.
// It returns { id, title } or null. The public page has none: it takes the target as a link name,
// and view.js fills in the title of each linked note afterwards.
// Forms: [[Note]] [[Note|words]] [[Note#Heading]] [[Note#Heading|words]] [[#Heading]] [[post:address#Heading|words]]
function wikiHtml(raw){
 const p=wikiParse(raw),html=wikiHtml41Base(raw);
 if(!p.target)return html;
 const attrs=' data-j41-target="'+esc(p.target)+'" data-j41-label="'+esc(p.label)+'"'+
  (p.heading?' data-j41-heading="'+esc(p.heading)+'" data-j41-hash="#'+esc(jnJump(p.heading))+'"':'');
 return html.replace(/^<(a|span) /,(_,tag)=>'<'+tag+attrs+' ');
}
function wikiHtml41Base(raw) {
  var part = wikiParse(raw);
  part.target=part.target.replace(/^note:/i,"").trim();

  // [[#Heading]]: a jump inside this note.
  if (!part.target && part.heading) {
    return '<a class="wikilink wiki-jump" href="#' + esc(jnJump(part.heading)) + '" data-jump="' + esc(jnJump(part.heading)) + '">' + esc(part.label || part.heading) + "</a>";
  }

  // [[post:address|words]] is a link to a post on the blog.
  if (/^post:/i.test(part.target)) {
    var slug = part.target.slice(5).trim();
    if(!/^[\p{L}\p{N}_.-]+$/u.test(slug))return '<span class="wiki-missing">'+esc(part.label||slug)+'</span>';

    return linkHtml(part.label || slug, BLOG_SITE + "posts/" + slug + ".html" + (part.heading ? "#" + jnJump(part.heading) : ""));
  }

  var found = typeof window.noteResolver === "function" ? window.noteResolver(part.target) : undefined;

  if (found === null) {
    return '<span class="wiki-missing" title="No note with this name">' + esc(part.label || part.target) + "</span>";
  }

  if(!found&&!/^[\w-]+$/.test(part.target))return '<span class="wiki-missing">'+esc(part.label||part.target)+'</span>';
  var id = found ? found.id : part.target;
  var words = part.label || (found ? found.title + (part.heading ? " \u203a " + part.heading : "") : "");
  var href = part.heading ? "/" + id + "#" + jnJump(part.heading) : "/" + id;

  return '<a class="wikilink link-in" href="' + esc(href) + '" data-note="' + esc(id) + '"' + (part.heading ? ' data-heading="' + esc(part.heading) + '"' : "") + (words ? "" : ' data-lazy="1"') + ">" + esc(words || id) + "</a>";
}

// A heading's address on the page. Two headings with the same words get -2, -3 ...
var mdIds = { used: {}, prefix: "" };

function headingId(markup) {
  var base = slugify(String(markup).replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`~=]/g, "")) || "section";
  var id = base, n = 2;

  while (mdIds.used[id]) { id = base + "-" + n; n += 1; }

  mdIds.used[id] = true;

  return mdIds.prefix + id;
}

// The part of a text under one heading, up to the next heading of the same or a higher level.
// JEFFNET Group 5. A block ID belongs to the preceding Markdown paragraph.
function jnJump(h){return /^\^[a-zA-Z0-9-]+$/.test(h)?"jn-block-"+h.slice(1).toLowerCase():slugify(h);}
function jnBlocks(lines) {
  const anchors = new Map(), blocks = new Map();
  let fenced=false, start=0;
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(/^\s*(```|~~~)/.test(line)){ fenced=!fenced;start=i+1;continue; }
    if(fenced)continue;
    const match=line.match(/(?:^|[ \t]+)\^([a-zA-Z0-9-]+)\s*$/);
    if(!match)continue;
    const id=match[1].toLowerCase();
    let end=i;
    const stripped=line.slice(0,match.index);
    if(!stripped.trim())while(end>=start && (end===i || !lines[end].trim()))end--;
    if(end<start || blocks.has(id))continue;
    let first=end;
    while(first>start && lines[first-1].trim() && !/^\s*#{1,6}\s/.test(lines[first-1]) && !/^\s*#{1,6}\s/.test(lines[first]))first--;
    lines[i]=stripped;
    anchors.set(first,id);blocks.set(id,lines.slice(first,end+1).join("\n").trim());
    start=i+1;
  }
  return {anchors,blocks};
}
function jnFile(line){
  const match=line.match(/^\[([^\]\n]*)\]\((https:\/\/jeffnet\.blog\/attachments\/[a-f0-9]{64}\.(pdf|mp3|wav|ogg|m4a|mp4|webm)(?:#page=\d+)?)\)$/i);
  if(!match)return "";
  const url=esc(match[2]), name=esc(match[1]||"Open attachment"), ext=match[3].toLowerCase();
  const tag=ext==="pdf"?"iframe":/^(mp4|webm)$/.test(ext)?"video":"audio";
  const attrs=tag==="iframe"?' loading="lazy" title="'+name+'"':' controls preload="metadata"';
  return '<figure class="jn-file"><'+tag+attrs+' src="'+url+'"></'+tag+'><figcaption><a href="'+url+'">'+name+'</a></figcaption></figure>';
}
function jnCallout(lines,i){
  const h=lines[i].match(/^\s*>\s*\[!([a-zA-Z0-9_-]+)\]([+-]?)[ \t]*(.*)$/);
  if(!h)return null;
  const type=h[1].toLowerCase(), title=h[3]||type[0].toUpperCase()+type.slice(1);
  const content=[];
  while(++i<lines.length && /^\s*>/.test(lines[i]))content.push(lines[i].replace(/^\s*> ?/,""));
  const tag=h[2]?"details":"aside",head=h[2]?"summary":"div";
  return {i,html:'<'+tag+' class="jn-callout jn-'+type+'"'+(h[2]==="+"?" open":"")+'><'+head+' class="jn-caption">'+inline(title)+'</'+head+'>'+blockMarkdown(content.join("\n"))+'</'+tag+'>'};
}

function markdownSection(body, heading) {
  if(/^\^[a-zA-Z0-9-]+$/.test(heading))return jnBlocks(String(body).replace(/\r/g,"").split("\n")).blocks.get(heading.slice(1).toLowerCase()) || null;
  var lines = String(body || "").replace(/\r\n?/g, "\n").split("\n"), wanted = jnJump(heading), start = -1, level = 0, fenced = false;

  for (var i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fenced = !fenced; continue; }
    if (fenced) { continue; }

    var m = lines[i].match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);

    if (!m) { continue; }

    if (start === -1 && slugify(m[2].replace(/[*_`~=]|\[|\]|\([^)]*\)/g, "")) === wanted) { start = i + 1; level = m[1].length; continue; }
    if (start !== -1 && m[1].length <= level) { return lines.slice(start, i).join("\n").trim(); }
  }

  return start === -1 ? null : lines.slice(start).join("\n").trim();
}

// ![[Note]] or ![[Note#Heading]] on a line of its own: view.js fetches the other article and draws it here.
function embedHtml(raw) {
  var part = wikiParse(raw), post = /^post:/i.test(part.target);

  if (!part.target) { return ""; }

  var id = post ? part.target.slice(5).replace(/[^a-zA-Z0-9-]/g, "") : part.target;
  var found = typeof window.noteResolver === "function" && !post ? window.noteResolver(part.target) : undefined;

  if (found === null) { return '<div class="embed embed-missing"><span class="wiki-missing">' + esc(part.target) + "</span></div>"; }

  if (found) { id = found.id; }

  id = id.replace(/[^a-zA-Z0-9_-]/g, "");

  var key = (post ? "post:" : "note:") + id;
  var url = post ? BLOG_SITE + "posts/" + id + ".html" : "/" + id;

  return '<div class="embed embed-pending" data-embed="' + esc(key) + '" data-heading="' + esc(part.heading) + '"><div class="embed-head"><a href="' + esc(url + (part.heading ? "#" + jnJump(part.heading) : "")) + '">' +
    esc((found ? found.title : id) + (part.heading ? " \u203a " + part.heading : "")) + "</a></div></div>";
}

// Links, pictures, bold, italic, code and bare web addresses inside a line.
function inline(text) {
var saved = [];

function keep(html) { saved.push(html); return "\u0000" + (saved.length - 1) + "\u0000"; }

var out = String(text).replace(/`([^`]+)`/g, function (m, code) { return keep("<code>" + esc(code) + "</code>"); });

out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, url) {
return keep(imageHtml(alt, url));
});

// [[note]] or [[note|words]]: a link to another note, like in Obsidian.
out = out.replace(/!?\[\[((?:(?!\[\[)[^\]\n])+)\]\]/g, function (m, inner) {
return keep(wikiHtml(inner));
});

out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
// A picture inside a link, like [![button: x](pic)](site).
var picture = label.match(/^\u0000(\d+)\u0000$/);

if (picture) {
var href = fixLink(url);
var web = /^https?:\/\//i.test(href);

return keep('<a href="' + esc(href) + '"' + (web ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + saved[Number(picture[1])] + "</a>");
}

return keep(linkHtml(label, url).replace('<a ', '<a data-j41-label="1" '));
});

out = out.replace(/https?:\/\/[^\s<\u0000]*[^\s<.,;:!?)\u0000]/g, function (url) {
return keep(linkHtml(url, url));
});

out=jwInline(out,keep);
if(mdIds.ref)out=out.replace(/\[\^([\w-]+)\]/g,(m,k)=>{const ref=mdIds.ref(k);return ref?keep(ref):m});
out = esc(out)
.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
.replace(/\*(.+?)\*/g, "<em>$1</em>")
.replace(/~~(.+?)~~/g, "<del>$1</del>")
.replace(/==(red|orange|yellow|green|cyan|blue|purple|pink|grey|gray):(.+?)==/g, function (x, color, text) { return '<mark class="hl-' + (color === "gray" ? "grey" : color) + '">' + text + "</mark>"; })
.replace(/==(.+?)==/g, "<mark>$1</mark>");

return out.replace(/\u0000(\d+)\u0000/g, function (m, i) { return saved[Number(i)]; });
}

/* ---------- YouTube ---------- */

function youtubeId(url) {
var match = String(url).trim().match(
/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i
);

return match ? match[1] : "";
}

// A start time in the link, such as ?t=90, &t=1m30s or &start=90, as seconds.
function youtubeStart(url) {
var match = String(url).match(/[?&#](?:t|start)=([0-9hms]+)/i);

if (!match) { return 0; }

var text = match[1].toLowerCase();

if (/^\d+$/.test(text)) { return Number(text); }

var parts = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);

return parts ? Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0) : 0;
}

// While writing, a video is shown as a plain box, so the preview doesn't reload it on every key.
var mdLite = false;

function videoHtml(url, caption) {
var label = caption || "YouTube video";

if (mdLite) {
return '<figure class="video"><div class="video-frame video-stub">YouTube video: ' + esc(url) + "</div>" +
(caption ? "<figcaption>" + esc(caption) + "</figcaption>" : "") + "</figure>";
}

var start = youtubeStart(url);
var source = "https://www.youtube-nocookie.com/embed/" + youtubeId(url) + "?rel=0" + (start ? "&start=" + start : "");

return '<figure class="video"><div class="video-frame">' +
'<iframe src="' + esc(source) + '" title="' + esc(label) + '" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" ' +
'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>' +
"</div>" + (caption ? "<figcaption>" + esc(caption) + "</figcaption>" : "") + "</figure>";
}

function parseVideoLine(line) {
var captioned = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);

if (captioned && youtubeId(captioned[2])) { return { caption: captioned[1], url: captioned[2] }; }

return /^https?:\/\/\S+$/.test(line) && youtubeId(line) ? { caption: "", url: line } : null;
}

/* ---------- Pictures on their own lines ---------- */

function isImageLine(line) {
return /^!\[[^\]]*\]\([^)\s]+\)$/.test(line) || /^https?:\/\/\S+\.(jpe?g|png|gif|webp|avif|svg)(\?\S*)?$/i.test(line);
}

function parseImageLine(line) {
var match = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);

return match ? { alt: match[1], url: match[2] } : { alt: "", url: line };
}

// One picture is shown full width. Several in a row become a grid.
function renderImages(lines) {
var figures = lines.map(function (line) {
var image = parseImageLine(line);

return "<figure>" +
'<a href="' + esc(fixLink(image.url)) + '" target="_blank" rel="noopener noreferrer">' + imageHtml(image.alt, image.url) + "</a>" +
(pictureLabel(image.alt).text ? "<figcaption>" + esc(pictureLabel(image.alt).text) + "</figcaption>" : "") +
"</figure>";
});

return '<div class="images ' + (figures.length > 1 ? "gallery" : "single") + '">' + figures.join("") + "</div>";
}

/* ---------- Tables and code ---------- */

function tableCells(line) {
return line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(function (cell) {
return cell.replace(/\\\|/g, "|").trim();
});
}

function isTableDivider(line) {
return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line) && line.indexOf("|") !== -1;
}

function renderTable(lines) {
var head = tableCells(lines[0]);

var aligns = tableCells(lines[1]).map(function (cell) {
if (/^:-+:$/.test(cell)) { return "center"; }
if (/-:$/.test(cell)) { return "right"; }
return "";
});

function cell(tag, text, index) {
return "<" + tag + (aligns[index] ? ' style="text-align:' + aligns[index] + '"' : "") + ">" + inline(text || "") + "</" + tag + ">";
}

var rows = lines.slice(2).map(function (line) {
var cells = tableCells(line);

return "<tr>" + head.map(function (name, index) { return cell("td", cells[index], index); }).join("") + "</tr>";
});

return '<div class="table-wrap"><table><thead><tr>' +
head.map(function (name, index) { return cell("th", name, index); }).join("") +
"</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
}

// Local MathML for common school-level TeX. Unknown expressions stay readable.
function jwEquation(raw,display){
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const source=raw.trim();
 const fallback='<code class="jw-tex">'+esc(raw)+'</code>';
 if(!source||source.length>1500)return fallback;
 const symbols={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'φ',omega:'ω',Delta:'Δ',Omega:'Ω',infty:'∞',times:'×',div:'÷',cdot:'⋅',pm:'±',to:'→',rightarrow:'→',le:'≤',ge:'≥',leq:'≤',geq:'≥',neq:'≠',approx:'≈',sum:'∑',prod:'∏',int:'∫',partial:'∂',nabla:'∇',in:'∈',forall:'∀',exists:'∃',sin:'sin',cos:'cos',tan:'tan',log:'log',ln:'ln',lim:'lim'};
 const tokens=source.replace(/\\(?:left|right)\b/g,'').replace(/\\[,;! ]/g,' ').match(/\\[a-zA-Z]+|\d+(?:\.\d+)?|[^\s]/gu)||[];
 let i=0;
 function atom(depth){
  if(depth>36||i>=tokens.length)throw Error();
  const t=tokens[i++];
  if(t==='{'){const v=row(depth+1);if(tokens[i++]!=='}')throw Error();return v}
  if(['}','^','_','\\','$'].includes(t))throw Error();
  if(t==='\\frac'||t==='\\dfrac')return '<mfrac>'+atom(depth+1)+atom(depth+1)+'</mfrac>';
  if(t==='\\sqrt')return '<msqrt>'+atom(depth+1)+'</msqrt>';
  const val=t.startsWith('\\')?Object.hasOwn(symbols,t.slice(1))?symbols[t.slice(1)]:null:t;
  if(val===null)throw Error();
  const tag=/^\d/.test(val)?'mn':/^\p{L}/u.test(val)?'mi':'mo';
  return '<'+tag+'>'+esc(val)+'</'+tag+'>';
 }
 function row(depth){
  let html='';
  while(i<tokens.length&&tokens[i]!=='}'){
   const base=atom(depth);let lo='',hi='';
   while(['_','^'].includes(tokens[i])){
    if(tokens[i++]==='_'){if(lo)throw Error();lo=atom(depth+1)}
    else{if(hi)throw Error();hi=atom(depth+1)}
   }
   const tag=lo&&hi?'msubsup':lo?'msub':hi?'msup':'';
   html+=tag?'<'+tag+'>'+base+lo+hi+'</'+tag+'>':base;
  }
  return '<mrow>'+html+'</mrow>';
 }
 try{
  const body=row(0);if(i!==tokens.length)return fallback;
  return '<math xmlns="http://www.w3.org/1998/Math/MathML" display="'+(display?'block':'inline')+'" aria-label="'+esc(source)+'">'+body+'</math>';
 }catch{return fallback}
}
function jwInline(text,keep){
 return text.replace(/`[^`\n]*`|\$\$([^$\n]+)\$\$|\$(?!\s)([^$\n]*?\S)\$(?!\d)/g,(all,block,inline)=>all[0]==='`'?all:keep(jwEquation(block||inline,!!block)));
}
function jwDisplay(lines,i){
 if(lines[i].trim()!=='$$')return null;
 for(let j=i+1;j<lines.length;j++){
  if(lines[j].trim()==='$$')return {html:jwEquation(lines.slice(i+1,j).join('\n'),true),next:j+1};
  if(/^\s*```/.test(lines[j]))break;
 }
 return null;
}

function codeBlockHtml(language, code) {
if(language==='math')return jwEquation(code,true);
return '<div class="code-block">' +
(language ? '<span class="code-lang">' + esc(language) + "</span>" : "") +
'<button type="button" class="code-copy" aria-label="Copy the code">Copy</button>' +
"<pre><code>" + esc(code) + "</code></pre></div>";
}

/* ---------- Lists, quotes and the rest, read line by line ---------- */

var LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

// A list. Lines indented further than their parent become a list inside it.
function listHtml(lines, start, end) {
var first = lines[start].match(LIST_ITEM), indent = first[1].length, ordered = /\d/.test(first[2]);
var out = ordered ? "<ol>" : "<ul>", i = start;

while (i < end) {
var m = lines[i].match(LIST_ITEM);

if (!m || m[1].length !== indent) { break; }

var j = i + 1;

while (j < end) {
var n = lines[j].match(LIST_ITEM);

if (n && n[1].length > indent) { j++; } else { break; }
}

var inner = j > i + 1 ? listHtml(lines, i + 1, j) : "";
var task = m[3].match(/^\[( |x|X)\]\s+(.*)$/);

if (task) {
var done = task[1] !== " ";

out += '<li class="task' + (done ? " done" : "") + '"><input type="checkbox" disabled' + (done ? " checked" : "") + "> " + inline(task[2]) + inner + "</li>";
} else {
out += "<li>" + inline(m[3]) + inner + "</li>";
}

i = j;
}

return out + (ordered ? "</ol>" : "</ul>");
}

function blockMarkdown(source) {
var lines = String(source).split("\n"), out = [], i = 0;

function blank(l) { return !l.trim(); }
const jnParts=jnBlocks(lines),jnMap=jnParts.anchors;
function special(l) {
var t = l.trim();

return t==='$$' || Boolean(jnFile(t)) || /^!\[\[.+\]\]$/.test(t) || /^\s*```/.test(l) || /^#{1,4}\s/.test(t) || /^\s*>/.test(l) || /^(-{3,}|\*{3,})$/.test(t) || LIST_ITEM.test(l) || isImageLine(t) || parseVideoLine(t) || /^!\[\[[^\]\n]+\]\]$/.test(t);
}

while (i < lines.length) {
var line = lines[i], t = line.trim();

if (blank(line)) { i++; continue; }

const displayMath=jwDisplay(lines,i);if(displayMath){out.push(displayMath.html);i=displayMath.next;continue;}
    if(jnMap.has(i))out.push('<span class="jn-anchor" id="'+mdIds.prefix+'jn-block-'+jnMap.get(i)+'"></span>');
    const callout=jnCallout(lines,i);
    if(callout){out.push(callout.html);i=callout.i;continue;}
    const media=jnFile(t);
    if(media){out.push(media);i++;continue;}
    const transclusion=t.match(/^!\[\[([^\]\n]+)\]\]$/);
    if(transclusion){
      const ref=wikiParse(transclusion[1]);
      if(!ref.target && ref.heading.startsWith("^")){
        const block=jnParts.blocks.get(ref.heading.slice(1).toLowerCase());
        out.push(block?'<div class="embed"><div class="embed-body">'+blockMarkdown(block)+'</div></div>':'<p class="embed-note">Block unavailable</p>');
      }else out.push(embedHtml(transclusion[1]));
      i++;continue;
    }
    var fence = line.match(/^(\s*)```\s*([\w+#.-]*)\s*$/);

if (fence) {
var code = [];

i++;
while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
code.push(fence[1] && lines[i].indexOf(fence[1]) === 0 ? lines[i].slice(fence[1].length) : lines[i]);
i++;
}
i++;
out.push(codeBlockHtml(fence[2], code.join("\n")));
continue;
}

var h = t.match(/^(#{1,4})\s+(.+)$/);

if (h) {
var level = Math.max(2, h[1].length);

out.push("<h" + level + ' id="' + esc(headingId(h[2])) + '">' + inline(h[2]) + "</h" + level + ">");
i++;
continue;
}

var embedLine = t.match(/^!\[\[((?:(?!\[\[)[^\]\n])+)\]\]$/);

if (embedLine) { out.push(embedHtml(embedLine[1])); i++; continue; }

if (/^(-{3,}|\*{3,})$/.test(t)) { out.push("<hr>"); i++; continue; }

if (/^\s*>/.test(line)) {
var quote = [];

while (i < lines.length && /^\s*>/.test(lines[i])) { quote.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
out.push("<blockquote>" + blockMarkdown(quote.join("\n")) + "</blockquote>");
continue;
}

if (LIST_ITEM.test(line)) {
var from = i;

while (i < lines.length && LIST_ITEM.test(lines[i])) { i++; }
out.push(listHtml(lines, from, i));
continue;
}

if (parseVideoLine(t)) {
while (i < lines.length && parseVideoLine(lines[i].trim())) {
var v = parseVideoLine(lines[i].trim());

out.push(videoHtml(v.url, v.caption));
i++;
}
continue;
}

if (isImageLine(t)) {
var pictures = [];

while (i < lines.length && isImageLine(lines[i].trim()) && !parseVideoLine(lines[i].trim())) { pictures.push(lines[i].trim()); i++; }
out.push(renderImages(pictures));
continue;
}

if (t.indexOf("|") !== -1 && i + 1 < lines.length && isTableDivider(lines[i + 1].trim())) {
var rows = [t, lines[i + 1].trim()];

i += 2;
while (i < lines.length && lines[i].trim() && lines[i].indexOf("|") !== -1) { rows.push(lines[i].trim()); i++; }
out.push(renderTable(rows));
continue;
}

var paragraph = [];

while (i < lines.length && !blank(lines[i]) && (paragraph.length === 0 || (!jnMap.has(i) && !special(lines[i])))) { paragraph.push(lines[i].trim()); i++; }
out.push("<p>" + paragraph.map(inline).join("<br>") + "</p>");
}

return out.join("\n");
}

// The text of a note, as HTML. Set lite to true while writing (see mdLite).
function markdown(source, lite, options) {
mdLite = Boolean(lite);
mdIds = { used: {}, prefix: options && options.prefix ? options.prefix : "" };


const defs=new Map(),used=new Map();
let fenced=false;
const lines=String(source||'').replace(/\r\n?/g,'\n').split('\n').map(line=>{
 if(/^\s*```/.test(line))fenced=!fenced;
 const def=!fenced&&line.match(/^\[\^([\w-]+)\]:\s*(.+)$/);
 if(!def)return line;
 defs.set(def[1],def[2]);return '';
});
const prefix=esc(mdIds.prefix);
mdIds.ref=name=>{
 if(!defs.has(name))return null;
 const first=!used.has(name);
 if(first)used.set(name,used.size+1);
 const n=used.get(name);
 return '<sup class="fn"><a class="fn-ref" '+(first?'id="'+prefix+'fnref-'+name+'" ':'')+'href="#'+prefix+'fn-'+name+'" aria-label="Note '+n+'">['+n+']</a></sup>';
};
const html=blockMarkdown(lines.join('\n'));
delete mdIds.ref;
if(!used.size)return html;
return html+'<section class="footnotes"><h2>References</h2><ol>'+Array.from(used.keys(),name=>
 '<li id="'+prefix+'fn-'+name+'">'+inline(defs.get(name))+' <a href="#'+prefix+'fnref-'+name+'" aria-label="Back to text">↩</a></li>'
).join('')+'</ol></section>';

}

/* ---------- A whole note ---------- */

// A note file: a few "name: value" lines between --- lines, then the text.
function parseNote(text) {
var meta = {};
var body = String(text).replace(/\r\n?/g, "\n");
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

function noteStamp(date, time) {
var d = new Date(date + "T00:00:00");

if (!date || isNaN(d.getTime())) { return ""; }

var text = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

if (/^\d{1,2}:\d{2}$/.test(time || "")) {
var t = new Date(date + "T" + time.padStart(5, "0") + ":00");

if (!isNaN(t.getTime())) { text += ", " + t.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }); }
}

return text;
}

// The properties of a templated note, as a small table under its date.
function propsTable(props) {
var rows = Object.keys(props || {}).map(function (key) {
var value = props[key];

if (value === "" || value === null || value === undefined || (value && value.raw)) { return ""; }

var text = Array.isArray(value) ? value.join(", ") : value === true ? "yes" : value === false ? "no" : String(value);
var html = /^\[\[[^\]]+\]\]$/.test(text) ? inline(text) : /^https?:\/\/\S+$/.test(text) ? linkHtml(text.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), text) : esc(text);

return "<div><dt>" + esc(key.replace(/_/g, " ")) + "</dt><dd>" + html + "</dd></div>";
}).join("");

return rows ? '<dl class="props">' + rows + "</dl>" : "";
}

// For notes that are not in the index: the custom "name: value" lines of the file itself.
function fileProps(meta) {
var known = ["title", "date", "updated", "tags", "aliases", "folder", "time", "maturity", "type", "cover", "excerpt", "template", "category", "theme"];
var out = {};

Object.keys(meta).forEach(function (key) {
var value = meta[key];

if (known.indexOf(key) !== -1 || !value) { return; }

if (/^\[".*"\]$|^\[\]$/.test(value)) { try { value = JSON.parse(value); } catch (error) { /* shown as written */ } }

out[key] = value === "true" ? true : value === "false" ? false : value;
});

return out;
}

// Tags are written as ["a", "b"] or a, b.
function noteTagList(value) {
if (Array.isArray(value)) { return value; }

var text = String(value || "").trim();

if (/^\[.*\]$/.test(text)) { try { return JSON.parse(text); } catch (error) { text = text.slice(1, -1); } }

return text.split(",").map(function (tag) { return tag.trim().replace(/^"|"$/g, ""); }).filter(Boolean);
}

// The same header a blog post has: date, reading time, tags, then the cover picture.
function noteHtml(note, lite) {
var words = String(note.body || "").trim().split(/\s+/).filter(Boolean).length;
var line = [noteStamp(note.date, note.time), words < 30 ? "" : Math.max(1, Math.round(words / 200)) + " min read", noteTagList(note.tags).join(", ")].filter(Boolean).join(" \u00b7 ");

return "<h1>" + esc(note.title || "Untitled") + "</h1>" +
'<p class="meta">' + esc(line) + "</p>" +
(note.cover ? '<figure class="cover">' + imageHtml(note.title || "", note.cover) + "</figure>" : "") +
propsTable(note.props) +
markdown(note.body, lite);
}

// The Copy button on code blocks.
document.addEventListener("click", function (event) {
var button = event.target.closest ? event.target.closest(".code-copy") : null;

if (!button) { return; }

var code = button.parentElement.querySelector("code");

if (!code) { return; }

function done() {
button.textContent = "Copied";
setTimeout(function () { button.textContent = "Copy"; }, 1500);
}

// If the browser won't copy straight away, a hidden text box does the job.
function fallback() {
var area = document.createElement("textarea");

area.value = code.textContent;
area.setAttribute("readonly", "");
area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
document.body.appendChild(area);
area.select();

try { if (document.execCommand("copy")) { done(); } } catch (error) { /* nothing more to try */ }

area.remove();
}

if (navigator.clipboard) {
navigator.clipboard.writeText(code.textContent).then(done, fallback);
} else {
fallback();
}
});


/* ==========================================================================
   Picture viewer for pictures inside writing: click one to see it large.
   Esc, the cross or a click outside closes it; the arrow keys step through a grid.
   ========================================================================== */
(function () {
  let box = null;
  let group = [];
  let index = 0;

  function build() {
    if (box) { return box; }

    document.body.insertAdjacentHTML("beforeend",
      '<div class="imgview" id="imgview" role="dialog" aria-modal="true" aria-label="Picture" hidden>' +
        '<button type="button" class="imgview-close" aria-label="Close">&times;</button>' +
        '<button type="button" class="imgview-step prev" aria-label="Previous picture">&lsaquo;</button>' +
        '<figure><img alt=""><figcaption></figcaption></figure>' +
        '<button type="button" class="imgview-step next" aria-label="Next picture">&rsaquo;</button>' +
      "</div>");
    box = document.getElementById("imgview");

    box.addEventListener("click", function (event) {
      const t = event.target;

      if (t === box || t.closest(".imgview-close")) { close(); }
      else if (t.closest(".imgview-step.prev")) { step(-1); }
      else if (t.closest(".imgview-step.next")) { step(1); }
    });

    return box;
  }

  function paint() {
    const img = group[index];
    const view = build();
    const big = view.querySelector("img");

    big.src = img.src || img.currentSrc;
    big.alt = img.alt || "";
    view.querySelector("figcaption").textContent = img.alt || "";
    view.classList.toggle("single", group.length < 2);
  }

  function open(images, at) {
    group = images;
    index = at;
    build().hidden = false;
    document.body.classList.add("imgview-open");
    paint();
    box.querySelector(".imgview-close").focus();
  }

  function close() {
    if (box) { box.hidden = true; }
    document.body.classList.remove("imgview-open");
  }

  function step(by) {
    if (group.length < 2) { return; }
    index = (index + by + group.length) % group.length;
    paint();
  }

  document.addEventListener("click", function (event) {
    const img = event.target.closest && event.target.closest(".images img, .note img:not(.web-button), article img:not(.web-button)");

    if (!img || img.classList.contains("web-button") || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) { return; }

    event.preventDefault();

    const holder = img.closest(".images");
    const list = holder ? Array.prototype.slice.call(holder.querySelectorAll("img")) : [img];

    open(list, Math.max(0, list.indexOf(img)));
  });

  document.addEventListener("keydown", function (event) {
    if (!box || box.hidden) { return; }

    if (event.key === "Escape") { event.stopPropagation(); close(); }
    else if (event.key === "ArrowLeft") { step(-1); }
    else if (event.key === "ArrowRight") { step(1); }
  }, true);

  window.addEventListener("hashchange", close);
})();

/* While a picture or a YouTube video is still on its way, show that something is coming. */
(function () {
  if (typeof MutationObserver === "undefined") { return; }

  function done(box, timer) {
    clearTimeout(timer);
    box.classList.remove("is-loading");
  }

  function picture(img) {
    if (img.dataset.watched || img.complete || img.hasAttribute("width") || img.classList.contains("web-button") || !img.getAttribute("src") || !img.closest("main, .preview, .article")) { return; }

    img.dataset.watched = "1";
    img.classList.add("is-loading");

    const end = function () { done(img); };

    img.addEventListener("load", end, { once: true });
    img.addEventListener("error", end, { once: true });
  }

  function video(frame) {
    const holder = frame.parentElement;
    const id = (frame.getAttribute("src") || "").match(/\/embed\/([A-Za-z0-9_-]{11})/);

    if (frame.dataset.watched || !holder) { return; }

    frame.dataset.watched = "1";

    // The video's own thumbnail stands in until the player has arrived.
    if (id) { holder.style.backgroundImage = 'url("https://i.ytimg.com/vi/' + id[1] + '/hqdefault.jpg")'; }

    holder.classList.add("is-loading");

    const timer = setTimeout(function () { done(holder); }, 15000);

    frame.addEventListener("load", function () { done(holder, timer); }, { once: true });
  }

  function look(node) {
    if (node.nodeType !== 1) { return; }
    if (node.matches("img")) { picture(node); }
    if (node.matches(".video-frame iframe")) { video(node); }

    Array.prototype.forEach.call(node.querySelectorAll("img"), picture);
    Array.prototype.forEach.call(node.querySelectorAll(".video-frame iframe"), video);
  }

  new MutationObserver(function (changes) {
    changes.forEach(function (change) { Array.prototype.forEach.call(change.addedNodes, look); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  look(document.documentElement);
})();
