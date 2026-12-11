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

function imageHtml(alt, url) {
  // ![button: name](address) is a tiny 88x31 web button, shown at its real size.
  if (/^button:/i.test(alt)) {
    return '<img class="web-button" src="' + esc(fixLink(url)) + '" alt="' + esc(alt.replace(/^button:\s*/i, "")) + '" width="88" height="31" loading="lazy">';
  }

  return '<img src="' + esc(fixLink(url)) + '" alt="' + esc(alt) + '" loading="lazy">';
}

// Links, pictures, bold, italic, code and bare web addresses inside a line.
function inline(text) {
  var saved = [];

  function keep(html) { saved.push(html); return "\u0000" + (saved.length - 1) + "\u0000"; }

  var out = text.replace(/`([^`]+)`/g, function (m, code) { return keep("<code>" + esc(code) + "</code>"); });

  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, url) {
    return keep(imageHtml(alt, url));
  });

  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
    // A picture inside a link, like [![button: x](pic)](site).
    var picture = label.match(/^\u0000(\d+)\u0000$/);

    if (picture) {
      var href = fixLink(url);
      var web = /^https?:\/\//i.test(href);

      return keep('<a href="' + esc(href) + '"' + (web ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + saved[Number(picture[1])] + "</a>");
    }

    return keep(linkHtml(label, url));
  });

  out = out.replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, function (url) {
    return keep(linkHtml(url, url));
  });

  out = esc(out)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/~~(.+?)~~/g, "<del>$1</del>");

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
      (image.alt ? "<figcaption>" + esc(image.alt) + "</figcaption>" : "") +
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

function codeBlockHtml(language, code) {
  return '<div class="code-block">' +
    (language ? '<span class="code-lang">' + esc(language) + "</span>" : "") +
    '<button type="button" class="code-copy" aria-label="Copy the code">Copy</button>' +
    "<pre><code>" + esc(code) + "</code></pre></div>";
}

/* ---------- Blocks ---------- */

function renderBlock(block) {
  var lines = block.split("\n").map(function (line) { return line.trim(); }).filter(Boolean);

  if (lines.length === 0) { return ""; }

  var first = lines[0];

  if (/^(-{3,}|\*{3,})$/.test(first)) { return "<hr>"; }

  // Headings. Any lines underneath are treated as their own block.
  var heading = first.match(/^(#{1,3})\s+(.+)$/);

  if (heading) {
    var level = Math.max(2, heading[1].length);
    var rest = lines.slice(1).join("\n");
    var title = "<h" + level + ">" + inline(heading[2]) + "</h" + level + ">";

    return rest ? title + "\n" + renderBlock(rest) : title;
  }

  if (lines.every(function (line) { return line.charAt(0) === ">"; })) {
    return "<blockquote><p>" + lines.map(function (line) { return inline(line.replace(/^>\s?/, "")); }).join("<br>") + "</p></blockquote>";
  }

  if (lines.every(function (line) { return /^[-*]\s+/.test(line); })) {
    return "<ul>" + lines.map(function (line) { return "<li>" + inline(line.replace(/^[-*]\s+/, "")) + "</li>"; }).join("") + "</ul>";
  }

  if (lines.every(function (line) { return /^\d+[.)]\s+/.test(line); })) {
    return "<ol>" + lines.map(function (line) { return "<li>" + inline(line.replace(/^\d+[.)]\s+/, "")) + "</li>"; }).join("") + "</ol>";
  }

  if (lines.every(parseVideoLine)) {
    return lines.map(function (line) {
      var video = parseVideoLine(line);

      return videoHtml(video.url, video.caption);
    }).join("\n");
  }

  if (lines.every(isImageLine)) { return renderImages(lines); }

  if (lines.length >= 2 && lines[0].indexOf("|") !== -1 && isTableDivider(lines[1])) { return renderTable(lines); }

  return "<p>" + lines.map(inline).join("<br>") + "</p>";
}

// The text of a note, as HTML. Set lite to true while writing (see mdLite).
function markdown(source, lite) {
  var codes = [];

  mdLite = Boolean(lite);

  // Code blocks are lifted out first, so their blank lines and symbols aren't read as writing.
  var text = String(source || "").replace(/\r\n?/g, "\n").trim().replace(/^([ \t]*)```[ \t]*([\w+#.-]*)[ \t]*\n([\s\S]*?)\n[ \t]*```[ \t]*$/gm, function (match, indent, language, code) {
    var kept = code.split("\n").map(function (line) {
      return indent && line.indexOf(indent) === 0 ? line.slice(indent.length) : line;
    });

    codes.push({ language: language, code: kept.join("\n") });

    return "\n\n\u0001" + (codes.length - 1) + "\u0001\n\n";
  });

  return text.split(/\n\s*\n/).map(function (block) {
    var found = block.trim().match(/^\u0001(\d+)\u0001$/);

    return found ? codeBlockHtml(codes[Number(found[1])].language, codes[Number(found[1])].code) : renderBlock(block);
  }).filter(Boolean).join("\n");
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

function noteHtml(note, lite) {
  return "<h1>" + esc(note.title || "Untitled") + "</h1>" +
    '<p class="meta">' + esc(noteStamp(note.date, note.time)) + "</p>" +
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
