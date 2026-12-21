/* ==========================================================================
   Writing format (a small, friendly Markdown)
   ========================================================================== */

function imageHtml(alt, url) {
  // ![button: name](address) is a tiny 88x31 web button, shown at its real size with sharp pixels.
  if (/^button:/i.test(alt)) {
    return '<img class="web-button" src="' + escapeHtml(safeUrl(url)) + '" alt="' + escapeHtml(alt.replace(/^button:\s*/i, "")) + '" width="88" height="31" loading="lazy">';
  }

  return '<img src="' + escapeHtml(safeUrl(url)) + '" alt="' + escapeHtml(alt) + '" loading="lazy">';
}

/* Links to notes. [[abc123|words]] links to notes.jeffnet.blog/abc123. In the editor, [[A title]] works too:
   window.noteResolver looks a note up by its link name or title (it is set while the editor has the notes). */
function notesAddress() {
  return typeof notesSite === "string" && notesSite.trim() ? notesSite.trim().replace(/\/*$/, "/") : "https://notes.jeffnet.blog/";
}

// [[post:address|words]] links to another post of this blog.
function postLinkHtml(target, label) {
  const slug = target.replace(/^post:/, "").replace(/[^a-z0-9-]/gi, "");
  const found = typeof window.postResolver === "function" ? window.postResolver(slug) : undefined;

  if (found === null) {
    return '<span class="wiki-missing" title="No post with this address">' + escapeHtml(label || slug) + "</span>";
  }

  return linkHtml(label || (found ? found.title : "") || slug, "/posts/" + slug + ".html", true);
}

function noteLinkHtml(target, label) {
  if (/^post:/i.test(target)) {
    return postLinkHtml(target, label);
  }

  const name = target.replace(/^note:/, "");
  const found = typeof window.noteResolver === "function" ? window.noteResolver(name) : undefined;

  if (found === null) {
    // A post with this title? Then it is a post link (it gets its address when you publish).
    const post = typeof window.postFinder === "function" ? window.postFinder(name, true) : null;

    if (post) {
      return postLinkHtml("post:" + post.slug, label || post.title);
    }

    return '<span class="wiki-missing" title="No note with this name">' + escapeHtml(label || name) + "</span>";
  }

  const id = found ? found.id : name.replace(/[^a-zA-Z0-9_-]/g, "");

  return linkHtml(label || (found ? found.title : "") || "note", notesAddress() + id, true);
}

// Handles links, images, bold, italic, code and bare web addresses inside a line.
function renderInline(text) {
  const saved = [];

  // Finished pieces of HTML are set aside, so later steps can't mangle them.
  function keep(html) {
    saved.push(html);
    return "\u0000" + (saved.length - 1) + "\u0000";
  }

  let result = text;

  // ![caption](link)
  result = result.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (match, alt, url) {
    return keep(imageHtml(alt, url));
  });

  // [[note]] or [[note|words]]: a link to one of your notes (see notes.jeffnet.blog).
  result = result.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g, function (match, target, label) {
    return keep(noteLinkHtml(target.trim(), (label || "").trim()));
  });

  // [text](link)
  result = result.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, url) {
    // A picture inside a link, like [![button: x](pic)](site).
    const picture = label.match(/^\u0000(\d+)\u0000$/);

    if (picture) {
      const href = safeUrl(url);
      const attributes = /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : "";

      return keep('<a href="' + escapeHtml(href) + '"' + attributes + ">" + saved[Number(picture[1])] + "</a>");
    }

    return keep(linkHtml(label, url, true));
  });

  // `code`
  result = result.replace(/`([^`]+)`/g, function (match, code) {
    return keep("<code>" + escapeHtml(code) + "</code>");
  });

  // https://bare-links.com
  result = result.replace(/https?:\/\/[^\s<\u0000]*[^\s<.,;:!?)\u0000]/g, function (url) {
    return keep(linkHtml(url, url, true));
  });

  result = escapeHtml(result);
  result = result.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  result = result.replace(/\*(.+?)\*/g, "<em>$1</em>");
  result = result.replace(/~~(.+?)~~/g, "<del>$1</del>");
  result = result.replace(/==(.+?)==/g, "<mark>$1</mark>");

  return result.replace(/\u0000(\d+)\u0000/g, function (match, index) {
    return saved[Number(index)];
  });
}

/* YouTube videos: a YouTube link on its own line becomes a video player. */

// The 11-character video code from any kind of YouTube link. Unlisted videos work too.
function youtubeId(url) {
  const match = String(url).trim().match(
    /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i
  );

  return match ? match[1] : "";
}

// A start time in the link, such as ?t=90, &t=1m30s or &start=90, as seconds.
function youtubeStart(url) {
  const match = String(url).match(/[?&#](?:t|start)=([0-9hms]+)/i);

  if (!match) {
    return 0;
  }

  const text = match[1].toLowerCase();

  if (/^\d+$/.test(text)) {
    return Number(text);
  }

  const parts = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);

  return parts ? Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0) : 0;
}

function youtubeHtml(url, caption) {
  const start = youtubeStart(url);
  const source = "https://www.youtube-nocookie.com/embed/" + youtubeId(url) + "?rel=0" + (start ? "&start=" + start : "");
  const label = caption || "YouTube video";

  return (
    '<figure class="video">' +
      '<div class="video-frame">' +
        '<iframe src="' + escapeHtml(source) + '" title="' + escapeHtml(label) + '" loading="lazy" ' +
          'referrerpolicy="strict-origin-when-cross-origin" ' +
          'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" ' +
          "allowfullscreen></iframe>" +
      "</div>" +
      (caption ? "<figcaption>" + escapeHtml(caption) + "</figcaption>" : "") +
    "</figure>"
  );
}

// A line that is only a YouTube link, or ![caption](YouTube link).
function parseVideoLine(line) {
  const captioned = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);

  if (captioned && youtubeId(captioned[2])) {
    return { caption: captioned[1], url: captioned[2] };
  }

  return /^https?:\/\/\S+$/.test(line) && youtubeId(line) ? { caption: "", url: line } : null;
}

function isImageLine(line) {
  const markdownImage = /^!\[[^\]]*\]\([^)\s]+\)$/;
  const bareImageLink = /^https?:\/\/\S+\.(jpe?g|png|gif|webp|avif|svg)(\?\S*)?$/i;

  return markdownImage.test(line) || bareImageLink.test(line);
}

function parseImageLine(line) {
  const match = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);

  if (match) {
    return { alt: match[1], url: match[2] };
  }

  return { alt: "", url: line };
}

// One image becomes a full-width picture, several become a grid.
function renderImages(lines) {
  const figures = lines.map(function (line) {
    const image = parseImageLine(line);
    const link = escapeHtml(safeUrl(image.url));
    const caption = image.alt ? "<figcaption>" + escapeHtml(image.alt) + "</figcaption>" : "";

    return (
      "<figure>" +
        '<a href="' + link + '" target="_blank" rel="noopener noreferrer">' +
          imageHtml(image.alt, image.url) +
        "</a>" +
        caption +
      "</figure>"
    );
  });

  const layout = figures.length > 1 ? "gallery" : "single";

  return '<div class="images ' + layout + '">' + figures.join("") + "</div>";
}

/* Lists, quotes and the rest, read line by line. Lists can sit inside lists (indent two spaces),
   and "- [ ] item" is a task. */
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function listHtml(lines, start, end) {
  const first = lines[start].match(LIST_ITEM);
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  let out = ordered ? "<ol>" : "<ul>";
  let i = start;

  while (i < end) {
    const item = lines[i].match(LIST_ITEM);

    if (!item || item[1].length !== indent) {
      break;
    }

    let j = i + 1;

    while (j < end) {
      const deeper = lines[j].match(LIST_ITEM);

      if (deeper && deeper[1].length > indent) {
        j += 1;
      } else {
        break;
      }
    }

    const inner = j > i + 1 ? listHtml(lines, i + 1, j) : "";
    const task = item[3].match(/^\[( |x|X)\]\s+(.*)$/);

    if (task) {
      const done = task[1] !== " ";

      out += '<li class="task' + (done ? " done" : "") + '"><input type="checkbox" disabled' + (done ? " checked" : "") + "> " + renderInline(task[2]) + inner + "</li>";
    } else {
      out += "<li>" + renderInline(item[3]) + inner + "</li>";
    }

    i = j;
  }

  return out + (ordered ? "</ol>" : "</ul>");
}

// A fenced code block: three backticks, the code, three backticks. Blank lines inside stay inside.
function codeBlockHtml(language, code) {
  const label = language ? '<span class="code-lang">' + escapeHtml(language) + "</span>" : "";

  return '<div class="code-block">' + label +
    '<button type="button" class="code-copy" aria-label="Copy the code">Copy</button>' +
    '<pre' + (language ? ' data-lang="' + escapeHtml(language) + '"' : "") + "><code>" + escapeHtml(code) + "</code></pre></div>";
}

// One row of a table: "| a | b |" becomes ["a", "b"]. A pipe written as \| stays in the cell.
function tableCells(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map(function (cell) { return cell.replace(/\\\|/g, "|").trim(); });
}

function isTableDivider(line) {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line) && line.indexOf("|") !== -1;
}

function renderTable(lines) {
  const head = tableCells(lines[0]);

  const aligns = tableCells(lines[1]).map(function (cell) {
    if (/^:-+:$/.test(cell)) { return "center"; }
    if (/-:$/.test(cell)) { return "right"; }
    return "";
  });

  const cell = function (tag, text, index) {
    const align = aligns[index] ? ' style="text-align:' + aligns[index] + '"' : "";

    return "<" + tag + align + ">" + renderInline(text || "") + "</" + tag + ">";
  };

  const rows = lines.slice(2).map(function (line) {
    const cells = tableCells(line);

    return "<tr>" + head.map(function (name, index) { return cell("td", cells[index], index); }).join("") + "</tr>";
  });

  return '<div class="table-wrap"><table><thead><tr>' +
    head.map(function (name, index) { return cell("th", name, index); }).join("") +
    "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
}

function renderMarkdown(source) {
  const lines = String(source).replace(/\r\n?/g, "\n").trim().split("\n");
  const out = [];
  let i = 0;

  function isBlank(line) { return !line.trim(); }

  function startsBlock(line) {
    const t = line.trim();

    return /^\s*```/.test(line) || /^#{1,4}\s/.test(t) || /^\s*>/.test(line) || /^(-{3,}|\*{3,})$/.test(t) ||
      LIST_ITEM.test(line) || isImageLine(t) || Boolean(parseVideoLine(t));
  }

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();

    if (isBlank(line)) {
      i += 1;
      continue;
    }

    const fence = line.match(/^(\s*)```\s*([\w+#.-]*)\s*$/);

    if (fence) {
      const code = [];

      i += 1;

      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        code.push(fence[1] && lines[i].indexOf(fence[1]) === 0 ? lines[i].slice(fence[1].length) : lines[i]);
        i += 1;
      }

      i += 1;
      out.push(codeBlockHtml(fence[2], code.join("\n")));
      continue;
    }

    const heading = t.match(/^(#{1,4})\s+(.+)$/);

    if (heading) {
      const level = Math.max(2, heading[1].length);

      out.push("<h" + level + ">" + renderInline(heading[2]) + "</h" + level + ">");
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(t)) {
      out.push("<hr>");
      i += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote = [];

      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }

      out.push("<blockquote>" + renderMarkdown(quote.join("\n")) + "</blockquote>");
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const from = i;

      while (i < lines.length && LIST_ITEM.test(lines[i])) {
        i += 1;
      }

      out.push(listHtml(lines, from, i));
      continue;
    }

    if (parseVideoLine(t)) {
      while (i < lines.length && parseVideoLine(lines[i].trim())) {
        const video = parseVideoLine(lines[i].trim());

        out.push(youtubeHtml(video.url, video.caption));
        i += 1;
      }

      continue;
    }

    if (isImageLine(t)) {
      const pictures = [];

      while (i < lines.length && isImageLine(lines[i].trim()) && !parseVideoLine(lines[i].trim())) {
        pictures.push(lines[i].trim());
        i += 1;
      }

      out.push(renderImages(pictures));
      continue;
    }

    if (t.indexOf("|") !== -1 && i + 1 < lines.length && isTableDivider(lines[i + 1].trim())) {
      const rows = [t, lines[i + 1].trim()];

      i += 2;

      while (i < lines.length && lines[i].trim() && lines[i].indexOf("|") !== -1) {
        rows.push(lines[i].trim());
        i += 1;
      }

      out.push(renderTable(rows));
      continue;
    }

    const paragraph = [];

    while (i < lines.length && !isBlank(lines[i]) && (paragraph.length === 0 || !startsBlock(lines[i]))) {
      paragraph.push(lines[i].trim());
      i += 1;
    }

    out.push("<p>" + paragraph.map(renderInline).join("<br>") + "</p>");
  }

  return out.join("\n");
}

// A short plain-text summary, used when a post has no excerpt of its own.
function makeExcerpt(body) {
  const plain = body
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^\|.*\|\s*$/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^[#>*\-\s]+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return plain.length > 140 ? plain.slice(0, 140).trim() + "…" : plain;
}

// Gives every post a web address, built from its title if none is set.
posts.forEach(function (post, index) {
  post.slug = post.slug || slugify(post.title) || "post-" + (index + 1);
});


/* ==========================================================================
   Post pages and files
   Every post becomes its own page: posts/<address>.html
   ========================================================================== */

// The small muted line under a title: the date, then any extra bits, joined by dots.
function metaHtml(date, extras, time) {
  const parts = [formatDate(date, time)].concat(extras || []).filter(Boolean);

  return parts.length > 0
    ? '<span class="meta">' + parts.map(escapeHtml).join(" · ") + "</span>"
    : "";
}

// A post's tags as a clean list. Works with a list or with "a, b, c" typed in the editor.
function tagList(post) {
  const tags = Array.isArray(post.tags) ? post.tags : String(post.tags || "").split(",");

  return tags
    .map(function (tag) { return String(tag).trim(); })
    .filter(Boolean);
}

// Very short posts (such as photo posts) get no reading time.
function readingTime(body) {
  const words = (body || "").trim().split(/\s+/).filter(Boolean).length;

  return words < 30 ? "" : Math.max(1, Math.round(words / 200)) + " min read";
}

function filterPosts(list, query, tag) {
  const text = query.trim().toLowerCase();

  return list.filter(function (post) {
    const tags = tagList(post);

    if (tag && tags.indexOf(tag) === -1) {
      return false;
    }

    if (!text) {
      return true;
    }

    const haystack = [post.title, post.excerpt, post.body, tags.join(" ")].join(" ").toLowerCase();

    return haystack.indexOf(text) !== -1;
  });
}

function articleHtml(post) {
  const cover = post.cover
    ? '<figure class="cover">' + imageHtml(post.title || "", post.cover) + "</figure>"
    : "";

  const inner = [
    "<h1>" + escapeHtml(post.title || "Untitled") + "</h1>",
    metaHtml(post.date, [readingTime(post.body), tagList(post).join(", ")], post.time),
    cover,
    renderMarkdown(post.body || "")
  ].filter(Boolean).join("\n");

  return '<article class="article">\n' + indent(inner, 2) + "\n</article>";
}

function indent(text, spaces) {
  const padding = " ".repeat(spaces);

  return text
    .split("\n")
    .map(function (line) { return padding + line; })
    .join("\n");
}

// The "seo" block in content.js (optional): who wrote the blog, and what it is about.
function seoSettings() {
  const given = typeof seo !== "undefined" && seo ? seo : {};

  return { author: String(given.author || "").trim(), description: String(given.description || "").trim() };
}

// Tags that help search engines and link previews (WhatsApp, Discord, X) understand a post.
function seoTags(post, title, description) {
  const base = feedUrl();
  const settings = seoSettings();
  const address = base && post.slug ? base + "/posts/" + encodeURIComponent(post.slug) + ".html" : "";
  const image = post.cover ? (/^https?:\/\//i.test(post.cover) ? post.cover : base ? base + "/" + post.cover.replace(/^\/+/, "") : "") : "";
  const tags = tagList(post);

  const lines = [
    '  <meta property="og:type" content="article">',
    '  <meta property="og:site_name" content="' + escapeHtml(siteName) + '">',
    '  <meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '">',
    '  <meta name="twitter:title" content="' + escapeHtml(title) + '">',
    '  <meta name="twitter:description" content="' + escapeHtml(description) + '">'
  ];

  if (address) {
    lines.push('  <link rel="canonical" href="' + escapeHtml(address) + '">');
    lines.push('  <meta property="og:url" content="' + escapeHtml(address) + '">');
  }

  if (image) {
    lines.push('  <meta property="og:image" content="' + escapeHtml(image) + '">');
    lines.push('  <meta name="twitter:image" content="' + escapeHtml(image) + '">');
  }

  if (post.date) {
    lines.push('  <meta property="article:published_time" content="' + escapeHtml(post.date) + '">');
  }

  tags.forEach(function (tag) {
    lines.push('  <meta property="article:tag" content="' + escapeHtml(tag) + '">');
  });

  // Structured data: tells Google "this is a blog post, by this person, on this date".
  const data = { "@context": "https://schema.org", "@type": "BlogPosting", headline: title, description: description };

  if (post.date) {
    data.datePublished = post.date;
    data.dateModified = post.date;
  }

  if (image) {
    data.image = [image];
  }

  if (address) {
    data.mainEntityOfPage = { "@type": "WebPage", "@id": address };
  }

  if (settings.author) {
    data.author = { "@type": "Person", name: settings.author };
  }

  if (tags.length > 0) {
    data.keywords = tags.join(", ");
  }

  lines.push('  <script type="application/ld+json">' + JSON.stringify(data).replace(/</g, "\\u003c") + "</script>");

  return lines;
}

// The complete HTML file for one post.
let graphPostList = [];

// The notes and posts this post connects to, for the small graph at the end of its page.
function postGraphNodes(post) {
  const nodes = [];
  const seen = {};
  const body = post.body || "";
  let match;

  function add(kind, label, url) {
    if (!seen[kind + url] && nodes.length < 14) {
      seen[kind + url] = true;
      nodes.push({ kind: kind, label: label, url: url });
    }
  }

  const links = /\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g;

  while ((match = links.exec(body))) {
    const target = match[1].trim();
    const label = (match[2] || "").trim();
    if (/^post:/i.test(target)) {
      const other = graphPostList.filter(function (item) { return item !== post && item.slug === target.slice(5); })[0];

      if (other) {
        add("post", other.title || "Untitled", other.slug + ".html");
      }

      continue;
    }

    const found = typeof noteResolve === "function" ? noteResolve(target) : null;

    if (found) {
      add("note", found.title, notesAddress() + found.id);
    } else if (label && /^[a-z0-9_-]{6,}$/i.test(target)) {
      add("note", label, notesAddress() + target);
    }
  }

  const pages = /posts\/([a-z0-9-]+)\.html/gi;

  while ((match = pages.exec(body))) {
    const other = graphPostList.filter(function (item) { return item !== post && item.slug === match[1]; })[0];

    if (other) {
      add("post", other.title || "Untitled", other.slug + ".html");
    }
  }

  graphPostList.forEach(function (item) {
    if (item !== post && post.slug && ((item.body || "").indexOf("posts/" + post.slug + ".html") !== -1 || (item.body || "").indexOf("[[post:" + post.slug + "|") !== -1)) {
      add("post", item.title || "Untitled", item.slug + ".html");
    }
  });

  return nodes;
}

// A post can have its own colours and fonts. They are written into its page, so the page looks right at once.
function postThemeHead(post) {
  if (!post.theme) {
    return "";
  }

  const css = siteThemeCss(post.theme).replace(/:root/g, "html:root").replace(/</g, "\\3c ");
  const fonts = themeFontHref(post.theme);

  return (fonts ? '  <link rel="stylesheet" href="' + escapeHtml(fonts) + '">\n' : "") + (css ? '  <style id="post-theme">' + css + "</style>" : "");
}

function buildPostPage(post) {
  const title = post.title || "Untitled";
  const description = post.excerpt || makeExcerpt(post.body || "");

  const head = [
    '  <meta charset="UTF-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <link rel="icon" type="image/png" href="../favicon.png">',
    "  <title>" + escapeHtml(title + " | " + siteName) + "</title>",
    '  <meta name="description" content="' + escapeHtml(description) + '">',
    '  <meta property="og:title" content="' + escapeHtml(title) + '">',
    '  <meta property="og:description" content="' + escapeHtml(description) + '">'
  ];

  seoTags(post, title, description).forEach(function (line) { head.push(line); });

  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    head.join("\n"),
    "",
    "  <!-- Sets the colour theme before the page paints, so it doesn't flash. -->",
    "  <script>",
    "    (function () {",
    "      try {",
    '        var saved = localStorage.getItem("theme");',
    '        document.documentElement.setAttribute("data-theme", saved || "light");',
    "      } catch (error) {}",
    "    })();",
    "  </script>",
    "",
    '  <link rel="preconnect" href="https://fonts.googleapis.com">',
    '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '  <link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=Dela+Gothic+One&display=swap" rel="stylesheet">',
    "",
    "  <!-- Loads the styles with a number that changes every minute, so updates show up by themselves. -->",
    "  <script>",
    "    document.write('<link rel=\"stylesheet\" href=\"../style.css?v=' + Math.floor(Date.now() / 600000) + '\">');",
    "  </script>",
    postThemeHead(post),
    "</head>",
    '<body data-root="../" data-page="post" data-publish="' + escapeHtml(entryStamp(post)) + '">',
    "",
    '  <main id="app">',
    '    <div class="view">',
    indent(articleHtml(post), 6),
    (function () {
      const nodes = postGraphNodes(post);

      return nodes.length
        ? '      <script type="application/json" id="post-graph">' + JSON.stringify({ title: post.title || "Untitled", nodes: nodes }).replace(/</g, "\\u003c") + "</script>"
        : "";
    })(),
    '      <a class="back-link" href="../index.html#/writing">Back to all posts</a>',
    "    </div>",
    "  </main>",
    "",
    "  <script>",
    "    (function () {",
    "      var version = Math.floor(Date.now() / 600000);",
    '      ["content.js", "common.js"].forEach(function (file) {',
    "        document.write('<script src=\"../' + file + '?v=' + version + '\"><\\/script>');",
    "      });",
    "    })();",
    "  </script>",
    "</body>",
    "</html>",
    ""
  ].join("\n");
}

function isUsed(post) {
  return Boolean(post.title.trim() || post.body.trim());
}

// Posts with no title and no text are left out of everything.
function usedPosts(list) {
  return list.filter(function (post) {
    return isUsed(post) && !post.draft;
  });
}

// Gives new posts a page address, made from the title and never repeated.
function assignSlugs(list) {
  const taken = new Set(list.map(function (post) { return post.slug; }).filter(Boolean));

  list.forEach(function (post) {
    if (post.slug || !isUsed(post) || post.draft) {
      return;
    }

    const base = slugify(post.title) || "post";
    let slug = base;
    let number = 2;

    while (taken.has(slug)) {
      slug = base + "-" + number;
      number += 1;
    }

    post.slug = slug;
    taken.add(slug);
  });
}

const POSTS_FILE_HEADER = [
  "/* ==========================================================================",
  "   Your blog posts",
  "   This file is written by the editor (open index.html#/write), so it is",
  "   best not to edit it by hand. Write and publish your posts in the editor.",
  "",
  "   Inside a post's body you can use:",
  "",
  "     Leave a blank line between paragraphs.",
  "",
  "     ## A heading",
  "     > A quote",
  "     - A bullet point (start each line with \"- \")",
  "     **bold**   *italic*   `code`",
  "",
  "     [link text](https://example.com)      a hyperlink",
  "     https://example.com                   a bare link also works",
  "     ![Caption](https://site.com/pic)      an image with a caption",
  "     https://site.com/photo.jpg            an image link on its own line",
  "",
  "     Several image lines together (no blank line between) become a photo grid.",
  "   ========================================================================== */",
  "",
  ""
].join("\n");

// Makes text safe to place between backticks in posts.js.
function escapeForTemplate(text) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/`/g, "\\`")
    .replace(/\$\{/g, "\\${");
}

function buildPostCode(post) {
  const lines = [
    "  {",
    "    slug: " + JSON.stringify(post.slug) + ",",
    "    title: " + JSON.stringify(post.title) + ",",
    "    date: " + JSON.stringify(post.date) + ","
  ];

  if (post.category) {
    lines.push("    category: " + JSON.stringify(post.category) + ",");
  }

  if (post.time) {
    lines.push("    time: " + JSON.stringify(post.time) + ",");
  }

  if (post.cover) {
    lines.push("    cover: " + JSON.stringify(post.cover) + ",");
  }

  if (post.excerpt) {
    lines.push("    excerpt: " + JSON.stringify(post.excerpt) + ",");
  }

  const tags = tagList(post);

  if (tags.length > 0) {
    lines.push("    tags: " + JSON.stringify(tags) + ",");
  }

  if (post.theme) {
    lines.push("    theme: " + JSON.stringify(post.theme) + ",");
  }

  lines.push("    body: `");
  lines.push(escapeForTemplate(post.body.trim()));
  lines.push("    `");
  lines.push("  }");

  return lines.join("\n");
}

function buildPostsFile(list) {
  return POSTS_FILE_HEADER + "const posts = [\n" + list.map(buildPostCode).join(",\n\n") + "\n];\n";
}

// sitemap.xml and robots.txt, for search engines. Only made when siteUrl is set in content.js.
function buildSitemap(list) {
  const base = feedUrl();
  const live = newestFirst(list.filter(function (post) { return !isScheduled(post); }));

  function entry(address, date) {
    const modified = /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? "<lastmod>" + date + "</lastmod>" : "";

    return "  <url><loc>" + escapeHtml(address) + "</loc>" + modified + "</url>";
  }

  const rows = [entry(base + "/", live[0] ? live[0].date : "")].concat(
    live.map(function (post) { return entry(base + "/posts/" + encodeURIComponent(post.slug) + ".html", post.date); })
  );

  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    .concat(rows, ["</urlset>", ""]).join("\n");
}

function buildRobots() {
  return "User-agent: *\nAllow: /\n\nSitemap: " + feedUrl() + "/sitemap.xml\n";
}

// The RSS feed (feed.xml). Only made when siteUrl is set in content.js.
function buildFeed(list) {
  const base = feedUrl();

  // A scheduled post is left out until its day.
  const items = newestFirst(list.filter(function (post) { return !isScheduled(post); })).slice(0, 20).map(function (post) {
    const link = base + "/posts/" + encodeURIComponent(post.slug) + ".html";
    const description = post.excerpt || makeExcerpt(post.body || "");
    // With a time, the date is read in your own time zone. Without one, it is midnight UTC.
    let published = post.time
      ? new Date(post.date + "T" + post.time.padStart(5, "0") + ":00")
      : new Date((post.date || "") + "T00:00:00Z");

    if (isNaN(published.getTime())) {
      published = new Date();
    }

    return [
      "    <item>",
      "      <title>" + escapeHtml(post.title) + "</title>",
      "      <link>" + escapeHtml(link) + "</link>",
      '      <guid isPermaLink="true">' + escapeHtml(link) + "</guid>",
      "      <pubDate>" + published.toUTCString() + "</pubDate>",
      "      <description>" + escapeHtml(description) + "</description>",
      "    </item>"
    ].join("\n");
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>" + escapeHtml(siteName) + "</title>",
    "    <link>" + escapeHtml(base + "/") + "</link>",
    "    <description>" + escapeHtml("Latest posts from " + siteName) + "</description>"
  ].concat(items, ["  </channel>", "</rss>", ""]).join("\n");
}


/* ==========================================================================
   Zip file (for the manual route)
   A small zip writer, so one download holds everything that changed.
   ========================================================================== */

const crcTable = (function () {
  const table = [];

  for (let n = 0; n < 256; n++) {
    let value = n;

    for (let k = 0; k < 8; k++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    table.push(value >>> 0);
  }

  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;

  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

// files: a list of { name, text }. Returns a Blob of the zip.
function buildZip(files) {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const body = [];
  const directory = [];
  let offset = 0;

  files.forEach(function (file) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.text);
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true);
    entry.setUint16(12, dosTime, true);
    entry.setUint16(14, dosDate, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);

    body.push(new Uint8Array(local.buffer), name, data);
    directory.push(new Uint8Array(entry.buffer), name);

    offset += 30 + name.length + data.length;
  });

  const directorySize = directory.reduce(function (total, part) {
    return total + part.length;
  }, 0);

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);

  return new Blob(body.concat(directory, [new Uint8Array(end.buffer)]), { type: "application/zip" });
}

function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}


/* ==========================================================================
   Publishing to GitHub (the automatic route)
   Your site's files live in a GitHub repository, and your host (GitHub Pages,
   Netlify or Cloudflare Pages) updates the site whenever the repository changes.
   ========================================================================== */

const STATE_KEY = "blog-editor-v2";
const GITHUB_KEY = "blog-github";

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Storage can be blocked. Downloading the zip still works.
  }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    // Nothing to remove.
  }
}

function loadGithub() {
  const saved = readStorage(GITHUB_KEY) || {};

  return {
    owner: saved.owner || "",
    repo: saved.repo || "",
    branch: saved.branch || "main",
    folder: saved.folder || "",
    token: saved.token || "",
    // Drafts are backed up to GitHub by themselves, unless this is turned off.
    backup: saved.backup !== false
  };
}

function githubReady(settings) {
  return Boolean(settings.owner && settings.repo && settings.token);
}

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";

  bytes.forEach(function (byte) {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary);
}

function fromBase64(encoded) {
  const binary = atob(encoded.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, function (character) {
    return character.charCodeAt(0);
  });

  return new TextDecoder().decode(bytes);
}

async function githubRequest(settings, method, path, body) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  let url = "https://api.github.com/repos/" + settings.owner + "/" + settings.repo + "/contents/" + encodedPath;

  if (method === "GET") {
    url += "?ref=" + encodeURIComponent(settings.branch);
  }

  const headers = {
    "Accept": "application/vnd.github+json",
    "Authorization": "Bearer " + settings.token
  };

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store"
  });

  // A missing file is normal when something is being created for the first time.
  if (response.status === 404 && method === "GET") {
    return null;
  }

  if (!response.ok) {
    let detail = "";

    try {
      detail = (await response.json()).message;
    } catch (error) {
      detail = "";
    }

    throw new Error((detail || "GitHub answered " + response.status) + " (check the username, repository, branch and token)");
  }

  return response.json();
}

// Creates or updates one file. Skips the upload when nothing has changed.
async function putFile(settings, path, text, message, knownFile) {
  const existing = knownFile === undefined ? await githubRequest(settings, "GET", path) : knownFile;

  if (existing && existing.content && fromBase64(existing.content) === text) {
    return;
  }

  await githubRequest(settings, "PUT", path, {
    message: message,
    content: toBase64(text),
    branch: settings.branch,
    sha: existing ? existing.sha : undefined
  });
}

async function removeFile(settings, path, message) {
  const existing = await githubRequest(settings, "GET", path);

  if (!existing) {
    return;
  }

  await githubRequest(settings, "DELETE", path, {
    message: message,
    sha: existing.sha,
    branch: settings.branch
  });
}

// The page addresses listed inside a posts.js file.
function slugsIn(text) {
  const found = [];

  text.replace(/^\s*slug:\s*"([^"]+)"/gm, function (match, slug) {
    found.push(slug);
    return match;
  });

  return found;
}

// Sends the changed posts, the posts list and any removals to GitHub.
async function publishToGithub(settings, state, report) {
  const used = usedPosts(state.posts);
  const folder = settings.folder.replace(/^\/+|\/+$/g, "");
  const prefix = folder ? folder + "/" : "";

  const changed = used.filter(function (post) { return post.dirty; });

  graphPostList = used;

  // Deleted posts, and posts turned into drafts, are taken off the site.
  const draftSlugs = state.posts
    .filter(function (post) { return post.draft && post.slug; })
    .map(function (post) { return post.slug; });

  const removed = state.deleted.concat(draftSlugs).filter(function (slug, index, all) {
    const isLive = used.some(function (post) { return post.slug === slug; });

    return !isLive && all.indexOf(slug) === index;
  });

  report("Checking the live site…");

  const postsPath = prefix + "posts.js";
  const remote = await githubRequest(settings, "GET", postsPath);

  // Protects against publishing from an out-of-date browser and wiping posts.
  if (remote && remote.content) {
    const missing = slugsIn(fromBase64(remote.content)).filter(function (slug) {
      const known = used.some(function (post) { return post.slug === slug; });

      return !known && removed.indexOf(slug) === -1;
    });

    if (missing.length > 0) {
      const names = missing.join(", ");
      const proceed = confirm("The live site has posts that this editor doesn't have: " + names + ".\n\nPublishing will remove them. Continue?");

      if (!proceed) {
        throw new Error("Cancelled. Nothing was changed.");
      }
    }
  }

  // The posts go first, so the list never points at a page that doesn't exist.
  for (let i = 0; i < changed.length; i++) {
    const post = changed[i];

    report("Publishing " + (i + 1) + " of " + changed.length + "…");
    await putFile(settings, prefix + "posts/" + post.slug + ".html", buildPostPage(post), "Publish: " + post.title);
  }

  report("Updating the posts list…");
  await putFile(settings, postsPath, buildPostsFile(used), "Update posts list", remote);

  if (feedUrl()) {
    report("Updating the feed…");
    await putFile(settings, prefix + "feed.xml", buildFeed(used), "Update feed");

    report("Updating the sitemap…");
    await putFile(settings, prefix + "sitemap.xml", buildSitemap(used), "Update sitemap");
    await putFile(settings, prefix + "robots.txt", buildRobots(), "Update robots.txt");
  }

  for (let i = 0; i < removed.length; i++) {
    report("Removing deleted posts…");
    await removeFile(settings, prefix + "posts/" + removed[i] + ".html", "Delete post: " + removed[i]);
  }
}


/* ==========================================================================
   Picture uploads: a picture goes straight into the "images" folder of your repository
   ========================================================================== */

const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };
const IMAGE_LONGEST_SIDE = 2000;
const IMAGE_MAX_BYTES = 20 * 1024 * 1024;

function bytesToBase64(bytes) {
  let binary = "";

  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }

  return btoa(binary);
}

// Big photos are made smaller first (phone photos can be many megabytes). GIFs and SVGs are left alone.
async function prepareImage(file) {
  const extension = IMAGE_TYPES[file.type];

  if (!extension) {
    throw new Error("only JPG, PNG, WebP, GIF and SVG pictures work");
  }

  let blob = file;

  if (file.type !== "image/gif" && file.type !== "image/svg+xml") {
    try {
      const bitmap = await createImageBitmap(file);
      const longest = Math.max(bitmap.width, bitmap.height);

      if (longest > IMAGE_LONGEST_SIDE) {
        const scale = IMAGE_LONGEST_SIDE / longest;
        const canvas = document.createElement("canvas");

        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);

        const smaller = await new Promise(function (resolve) { canvas.toBlob(resolve, file.type, 0.88); });

        if (smaller && smaller.type === file.type && smaller.size < file.size) {
          blob = smaller;
        }
      }

      if (bitmap.close) {
        bitmap.close();
      }
    } catch (error) {
      // The browser couldn't read it to shrink it. The original is sent as it is.
    }
  }

  if (blob.size > IMAGE_MAX_BYTES) {
    throw new Error("it is bigger than 20 MB");
  }

  return { bytes: new Uint8Array(await blob.arrayBuffer()), extension: extension, blob: blob };
}

// Sends one picture to GitHub. Returns its web address, and a local copy for the preview.
async function uploadImage(settings, file) {
  const prepared = await prepareImage(file);
  const folder = settings.folder.replace(/^\/+|\/+$/g, "");
  const prefix = folder ? folder + "/" : "";

  let stem = slugify(String(file.name || "").replace(/\.[^.]+$/, ""));

  // A picture pasted from the clipboard is always called "image", so give it its own name.
  if (!stem || /^image\d*$/.test(stem)) {
    stem = "image-" + Date.now().toString(36);
  }

  const place = "images/" + todayLocal().slice(0, 7) + "/";
  let path = place + stem + "." + prepared.extension;
  let number = 2;

  while (await githubRequest(settings, "GET", prefix + path)) {
    path = place + stem + "-" + number + "." + prepared.extension;
    number += 1;

    if (number > 50) {
      throw new Error("too many pictures with that name");
    }
  }

  await githubRequest(settings, "PUT", prefix + path, {
    message: "Add picture: " + path,
    content: bytesToBase64(prepared.bytes),
    branch: settings.branch
  });

  const address = feedUrl()
    ? feedUrl() + "/" + path
    : "https://raw.githubusercontent.com/" + settings.owner + "/" + settings.repo + "/" + settings.branch + "/" + prefix + path;

  return { url: address, local: URL.createObjectURL(prepared.blob) };
}


/* ==========================================================================
   Views
   ========================================================================== */

const app = document.getElementById("app");

// The page the banner is for. The home page, the editor and "not found" have none.
let bannerPage = "";

// Puts a view on the page. The mode is "home", "wide" (for the editor) or empty.
function show(html, mode) {
  app.className = mode || "";
  app.innerHTML = '<div class="view">' + html + "</div>";

  addPageBanner();
}

// The banner goes right under the page's title.
function addPageBanner() {
  const url = pageBannerUrl(bannerPage);
  const title = app.querySelector("h1");

  if (url && title && !app.querySelector(".view-banner")) {
    title.insertAdjacentHTML("afterend", bannerHtml(url));
  }
}

function setTitle(part) {
  const author = seoSettings().author;

  document.title = part ? part + " | " + siteName : author ? siteName + " | " + author + "'s personal blog" : siteName;
}

// The picture, GIF or video at the top of the home page.
// A link ending in .mp4, .webm or .mov plays as a quiet looping video. Anything else is a picture.
function homeMediaHtml() {
  if (!homeImage) {
    return "";
  }

  const source = safeUrl(homeImage);

  if (!/\.(mp4|m4v|webm|mov|ogv)(\?|#|$)/i.test(source)) {
    return '<img class="home-image" src="' + escapeHtml(source) + '" alt="' + escapeHtml(siteName) + '">';
  }

  const poster = typeof homePoster !== "undefined" && homePoster
    ? ' poster="' + escapeHtml(safeUrl(homePoster)) + '"'
    : "";

  // People who asked their device for less motion get the still picture, not a moving one.
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return '<video class="home-image" src="' + escapeHtml(source) + '"' + poster +
    ' muted loop playsinline preload="' + (still ? "metadata" : "auto") + '"' + (still ? "" : " autoplay") +
    ' aria-label="' + escapeHtml(siteName) + '"></video>';
}

// Lines for the big text on the home page, from home-quotes.json (one is picked at random on every visit).
let homeQuoteFile = null;
let homeQuoteLoad = null;

function loadHomeQuotes() {
  if (!homeQuoteLoad) {
    homeQuoteLoad = fetch(siteRoot + "home-quotes.json?v=" + siteVersion)
      .then(function (response) { return response.ok ? response.json() : []; })
      .then(function (list) {
        homeQuoteFile = Array.isArray(list) ? list.filter(function (line) { return typeof line === "string" && line.trim(); }) : [];
      })
      .catch(function () { homeQuoteFile = []; });
  }

  return homeQuoteLoad;
}

loadHomeQuotes();

// A random line, never the same one twice in a row.
function pickQuote(list) {
  let last = -1;

  try { last = Number(localStorage.getItem("home-quote-last")); } catch (error) { last = -1; }

  let index = Math.floor(Math.random() * list.length);

  if (list.length > 1 && index === last) { index = (index + 1) % list.length; }

  try { localStorage.setItem("home-quote-last", String(index)); } catch (error) { /* ignore */ }

  return list[index];
}

let stopHomeWave = null;

function removeHomeBackground() {
  if (stopHomeWave) {
    stopHomeWave();
    stopHomeWave = null;
  }

  const old = document.querySelector(".home-bg");

  if (old) {
    old.remove();
  }

  const toggle = document.querySelector(".home-mode");

  if (toggle) {
    toggle.remove();
  }

  document.body.classList.remove("home-video", "home-color", "home-photo", "home-plain");
  ["--bg", "--text", "--muted", "--border", "--quote"].forEach(function (name) { document.body.style.removeProperty(name); });
}

// A colour written any way (name, hex, rgb) as #rrggbb.
function colorToHex(color) {
  const probe = document.createElement("canvas").getContext("2d");

  probe.fillStyle = "#000";
  probe.fillStyle = color;

  return probe.fillStyle;
}

// Water on one side of the page, with a living, wavy edge. Its colours are made from the page colour.
function startHomeWave(layer, base) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const deep = mixHex(base, "#000000", 0.2);
  const mid = mixHex(base, "#000000", 0.11);
  const foam = mixHex(base, "#ffffff", 0.28);
  const SCALE = 0.5;
  let running = true;
  let timer = 0;
  let last = 0;
  let w = 0;
  let h = 0;

  canvas.className = "home-wave";
  layer.appendChild(canvas);

  function size() {
    w = Math.max(2, Math.round(window.innerWidth * SCALE));
    h = Math.max(2, Math.round(window.innerHeight * SCALE));
    canvas.width = w;
    canvas.height = h;
  }

  // Where the water ends: a wavy line down the page (across the page on a phone).
  function edge(t, along, span, phase, depth) {
    const u = along / span;

    return depth +
      Math.sin(u * 6.2 + t * 0.9 + phase) * 0.022 * depth * 6 +
      Math.sin(u * 13.5 - t * 1.3 + phase * 2) * 0.009 * depth * 6 +
      Math.sin(u * 3.1 + t * 0.5) * 0.03 * depth * 4;
  }

  function draw(now) {
    const t = now / 1000;
    const phone = window.innerWidth < 760;

    ctx.clearRect(0, 0, w, h);

    [[mid, 1.7, 1.0, 0.36], [deep, 0.0, 0.9, 0.33]].forEach(function (layerInfo, index) {
      const colour = layerInfo[0];
      const phase = layerInfo[1];
      const reach = layerInfo[2];

      ctx.beginPath();

      if (phone) {
        const depth = h * layerInfo[3] * reach;

        ctx.moveTo(0, 0);

        for (let x = 0; x <= w; x += 4) { ctx.lineTo(x, edge(t, x, w, phase, depth)); }

        ctx.lineTo(w, 0);
      } else {
        const depth = w * layerInfo[3] * reach;

        ctx.moveTo(0, 0);

        for (let y = 0; y <= h; y += 4) { ctx.lineTo(edge(t, y, h, phase, depth), y); }

        ctx.lineTo(0, h);
      }

      ctx.closePath();
      ctx.fillStyle = colour;
      ctx.globalAlpha = index === 1 ? 0.85 : 1;
      ctx.fill();
    });

    // A thin bright line along the front wave.
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = foam;
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    if (phone) {
      const depth = h * 0.36;

      for (let x = 0; x <= w; x += 4) { const y = edge(t, x, w, 1.7, depth); if (x === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); } }
    } else {
      const depth = w * 0.36;

      for (let y = 0; y <= h; y += 4) { const x = edge(t, y, h, 1.7, depth); if (y === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); } }
    }

    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!running) { return; }

    timer = requestAnimationFrame(frame);

    if (document.hidden || now - last < 33) { return; }

    last = now;
    draw(now);
  }

  size();
  window.addEventListener("resize", size);
  draw(0);

  if (!calm) { timer = requestAnimationFrame(frame); }

  stopHomeWave = function () {
    running = false;
    cancelAnimationFrame(timer);
    window.removeEventListener("resize", size);
  };
}

// Black or white text, whichever reads better on a colour.
function readableOn(color) {
  const probe = document.createElement("canvas").getContext("2d");

  probe.fillStyle = "#000";
  probe.fillStyle = color;

  const hex = probe.fillStyle;
  const rgb = [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16) / 255; }).map(function (v) {
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];

  return (lum + 0.05) / 0.05 > 1.05 / (lum + 0.05) ? "#111111" : "#ffffff";
}

// Long lines get a smaller size so the big text always fits the screen.
function fitHomeQuote() {
  const quote = document.querySelector(".hs-quote");

  if (!quote) {
    return;
  }

  const phone = window.innerWidth < 760;
  let size = phone ? Math.min(48, window.innerWidth * 0.09) : Math.min(74, window.innerWidth * 0.052);
  const limit = window.innerHeight * (phone ? 0.28 : 0.68);

  quote.style.fontSize = size + "px";

  while (size > 18 && quote.scrollHeight > limit) {
    size -= 2;
    quote.style.fontSize = size + "px";
  }
}

// The links shrink together until they all fit their box, so the layout stays the same however many you add.
function fitHomeLinks() {
  const grid = document.querySelector(".hl-grid");

  if (!grid) {
    return;
  }

  const widest = Math.min(36, Math.max(22, window.innerWidth / 38));
  let size = widest;

  grid.style.height = "";
  grid.style.fontSize = size + "px";

  while (size > 9 && (grid.scrollHeight > grid.clientHeight + 1 || grid.scrollWidth > grid.clientWidth + 1)) {
    size -= 0.5;
    grid.style.fontSize = size + "px";
  }
}

window.addEventListener("resize", function () {
  if (document.body.classList.contains("is-home")) {
    fitHomeLinks();
    fitHomeQuote();
  }
});

function homeIsMinimal() {
  let saved = "";

  try {
    saved = localStorage.getItem("home-minimal") || "";
  } catch (error) {
    saved = "";
  }

  if (saved === "1") {
    return true;
  }

  if (saved === "0") {
    return false;
  }

  // People on data saver, or a slow connection, get the light page unless they chose otherwise.
  const link = navigator.connection;

  if (link && (link.saveData || /(^|-)2g$/.test(link.effectiveType || ""))) {
    return true;
  }

  return typeof homeStyle === "string" && homeStyle === "minimal";
}

function renderHome() {
  removeHomeBackground();

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const minimal = homeIsMinimal();

  // The background: red unless you set homeBackground to another colour, or to a picture or video link.
  // homeBackground = "none" (or "") gives the plain page colour (white, or matt black in dark mode) with
  // the picture from homeImage in the middle and the links below it.
  const plain = typeof homeBackground === "string" && /^(|none|plain)$/i.test(homeBackground.trim());
  const wanted = plain ? "" : String(typeof homeBackground === "string" && homeBackground.trim() ? homeBackground : "#ff0000").trim();
  const isColor = wanted !== "" && !/[\/.]/.test(wanted.replace(/^(rgba?|hsla?)\(.*\)$/i, "")) ;
  const source = wanted && !isColor ? safeUrl(wanted) : "";
  const isVideo = /\.(mp4|m4v|webm|mov|ogv)(\?|#|$)/i.test(source);
  const kind = isColor ? "color" : isVideo ? "video" : source ? "photo" : "none";
  const effects = kind === "video" && !minimal && !reduced;

  // The quote: your own homeQuotes if you wrote some, else a random line from home-quotes.json, else your greeting.
  const own = typeof homeQuotes !== "undefined" && Array.isArray(homeQuotes) ? homeQuotes.filter(Boolean) : [];
  const waiting = !own.length && homeQuoteFile === null;

  function quoteLines() {
    if (own.length) { return String(pickQuote(own)).split("\n"); }

    if (homeQuoteFile && homeQuoteFile.length) { return String(pickQuote(homeQuoteFile)).split("\n"); }

    return homeLines;
  }

  const quoteHtml = waiting ? "" : quoteLines().map(function (line) { return "<span>" + escapeHtml(String(line)) + "</span>"; }).join("");

  const pageItems = siteNav().map(function (entry) {
    return { label: entry.label, url: entry.url || "#/" + entry.route };
  });
  const more = sideLinks().concat(feedLinks());

  function big(entry) {
    const href = safeUrl(entry.url);
    const out = /^https?:\/\//i.test(href);

    return '<li><a href="' + escapeHtml(href) + '" data-t="' + escapeHtml(entry.label) + '"' + (out ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + escapeHtml(entry.label) + "</a></li>";
  }

  function small(entry) {
    return "<li>" + linkHtml(entry.label, entry.url) + "</li>";
  }

  if (plain) {
    document.body.classList.add("home-plain");

    const recent = newestFirst(livePosts()).slice(0, 5);
    const zone = typeof homeTimeZone === "string" && homeTimeZone ? homeTimeZone : "";

    function shortDate(post) {
      const day = post.date ? new Date(post.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

      return (day === "Invalid Date" ? post.date : day).toLowerCase();
    }

    const postsHtml = recent.map(function (post) {
      return '<li><a class="hp-post" href="posts/' + encodeURIComponent(post.slug) + '.html"><span class="hp-post-title">' + escapeHtml(post.title || "Untitled") +
        '</span><span class="hp-post-date">' + escapeHtml(shortDate(post)) + "</span></a>" +
        '<p class="hp-post-excerpt">' + escapeHtml(post.excerpt || makeExcerpt(post.body || "")) + "</p></li>";
    }).join("");

    show(`
      <div class="home-view home-plain-view">
        <div class="hp-wrap">
          <aside class="hp-side">
            ${homeImage ? '<div class="hp-media">' + homeMediaHtml() + "</div>" : ""}
            <h2 class="hp-h">elsewhere</h2>
            <ul class="hp-small">${more.map(small).join("")}</ul>
            ${zone ? '<p class="hp-clock" data-zone="' + escapeHtml(zone) + '"></p>' : ""}
          </aside>
          <section class="hp-main">
            <h1 class="hp-title">${escapeHtml(siteName)}</h1>
            <nav class="hp-nav" aria-label="Site links">${pageItems.map(function (entry) {
              const href = safeUrl(entry.url);
              const out = /^https?:\/\//i.test(href);

              return '<a href="' + escapeHtml(href) + '"' + (out ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + escapeHtml(entry.label.toLowerCase()) + "</a>";
            }).join("")}</nav>
            <hr class="hp-rule">
            <p class="hp-quote">${quoteHtml}</p>
            ${postsHtml ? '<h2 class="hp-h">latest posts</h2><ul class="hp-posts">' + postsHtml + "</ul>" : ""}
          </section>
        </div>
      </div>
    `, "home");

    // An optional local-time line (set homeTimeZone, such as "Asia/Kolkata", in content.js).
    const clock = document.querySelector(".hp-clock");

    if (clock) {
      const tick = function () {
        if (!clock.isConnected) { return; }

        try {
          clock.textContent = "time here: " + new Date().toLocaleTimeString("en-GB", { timeZone: clock.dataset.zone, hour: "2-digit", minute: "2-digit", second: "2-digit" });
        } catch (error) { clock.textContent = ""; return; }

        setTimeout(tick, 1000);
      };

      tick();
    }

    if (waiting) {
      loadHomeQuotes().then(function () {
        const box = document.querySelector(".hp-quote");

        if (box && !box.children.length) {
          box.innerHTML = quoteLines().map(function (line) { return "<span>" + escapeHtml(String(line)) + "</span>"; }).join("");
        }
      });
    }

    setTitle("");
    return;
  }

  show(`
    <div class="home-view home-split">
      <h1 class="hs-quote">${quoteHtml}</h1>
      <nav class="hs-links" aria-label="Site links">
        <ul class="hl-grid" style="--rows:${Math.ceil(pageItems.length / 2)}">${pageItems.map(big).join("")}</ul>
        <ul class="hl-more">${more.map(small).join("")}</ul>
      </nav>
    </div>
  `, "home");

  const layer = document.createElement("div");

  layer.className = "home-bg";
  layer.setAttribute("aria-hidden", "true");

  if (kind === "color") {
    layer.style.background = wanted;
    document.body.appendChild(layer);
    document.body.classList.add("home-color");
    startHomeWave(layer, colorToHex(wanted));

    const ink = readableOn(wanted);

    document.body.style.setProperty("--bg", wanted);
    document.body.style.setProperty("--quote", ink === "#ffffff" ? "#ffffff" : "#000000");
    document.body.style.setProperty("--text", ink);
    document.body.style.setProperty("--muted", ink);
    document.body.style.setProperty("--border", ink);
  } else if (kind === "photo") {
    layer.innerHTML = '<img class="home-bg-photo" src="' + escapeHtml(source) + '" alt="">';
    document.body.appendChild(layer);
    document.body.classList.add("home-photo");
  } else if (effects) {
    const poster = typeof homePoster !== "undefined" && homePoster
      ? ' poster="' + escapeHtml(safeUrl(homePoster)) + '"'
      : "";

    layer.innerHTML = '<video class="home-bg-video" src="' + escapeHtml(source) + '"' + poster +
      ' muted loop playsinline autoplay disablepictureinpicture preload="auto"></video><div class="home-bg-grid"></div>';
    document.body.appendChild(layer);
    document.body.classList.add("home-video");
  }

  if (kind === "video" && !reduced) {
    const toggle = document.createElement("button");

    toggle.type = "button";
    toggle.className = "home-mode";
    toggle.textContent = minimal ? "Effects" : "Minimal";
    toggle.title = minimal ? "Show the video background" : "Switch to the minimal page";
    toggle.addEventListener("click", function () {
      try {
        localStorage.setItem("home-minimal", minimal ? "0" : "1");
      } catch (error) {
        // The choice just won't be remembered.
      }

      renderHome();
    });
    document.body.appendChild(toggle);
  }

  const video = document.querySelector(".home-bg-video");

  if (video) {
    // A background video that nobody can see shouldn't keep playing.
    document.addEventListener("visibilitychange", function () {
      if (!video.isConnected) { return; }

      if (document.hidden) {
        video.pause();
      } else {
        const resumed = video.play();

        if (resumed && resumed.catch) { resumed.catch(function () {}); }
      }
    });

    video.muted = true;

    const started = video.play();

    if (started && started.catch) {
      started.catch(function () {
        // The browser refused to autoplay. The picture stays on its first frame.
      });
    }
  }

  if (waiting) {
    loadHomeQuotes().then(function () {
      const box = document.querySelector(".hs-quote");

      if (box && !box.children.length) {
        box.innerHTML = quoteLines().map(function (line) { return "<span>" + escapeHtml(String(line)) + "</span>"; }).join("");
        fitHomeQuote();
      }
    });
  }

  fitHomeLinks();
  fitHomeQuote();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { fitHomeLinks(); fitHomeQuote(); });
  }

  setTitle("");
}

function postItemHtml(post) {
  const address = "posts/" + encodeURIComponent(post.slug) + ".html";
  const day = post.date
    ? new Date(post.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "";
  const clock = formatTime(post.date, post.time);
  const minutes = readingTime(post.body);
  const excerpt = post.excerpt || makeExcerpt(post.body || "");

  return `
    <li class="post-item">
      <a class="post-row" href="${address}">
        <span class="pr-title">${escapeHtml(post.title)}</span>
        <span class="pr-date">${escapeHtml((day === "Invalid Date" ? post.date : day).toLowerCase())}</span>
        <span class="pr-excerpt">${escapeHtml(excerpt)}</span>
        <span class="pr-meta">${escapeHtml([clock, minutes].filter(Boolean).join(" · "))}</span>
      </a>
    </li>
  `;
}

// A page title, or your own picture in its place: set  const titleArt = { writing: "link-to-picture" };  in content.js.
function viewTitleHtml(key, text) {
  const art = typeof titleArt !== "undefined" && titleArt && typeof titleArt[key] === "string" ? titleArt[key].trim() : "";

  return art
    ? '<h1 class="view-title view-title-art"><img src="' + escapeHtml(safeUrl(art)) + '" alt="' + escapeHtml(text) + '"></h1>'
    : '<h1 class="view-title">' + escapeHtml(text) + "</h1>";
}

// Every post on one page, newest first, grouped by year.
function renderArchive() {
  const sorted = newestFirst(livePosts());

  const years = {};

  sorted.forEach(function (post) {
    const year = (post.date || "").slice(0, 4) || "Undated";
    (years[year] = years[year] || []).push(post);
  });

  const yearNames = Object.keys(years).sort().reverse();
  const first = sorted.length ? sorted[sorted.length - 1] : null;
  const since = first && first.date ? " since " + first.date.slice(0, 4) : "";

  const groups = yearNames.map(function (year) {
    const rows = years[year].map(function (post) {
      const category = post.category && categoryFor(post.category);
      const day = post.date ? new Date(post.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
      const search = [post.title, post.excerpt, post.body, tagList(post).join(" ")].join(" ").toLowerCase();

      return '<li class="archive-row" data-search="' + escapeHtml(search) + '">' +
        '<time class="archive-date" datetime="' + escapeHtml(post.date || "") + '">' + escapeHtml(day) + "</time>" +
        '<a href="posts/' + encodeURIComponent(post.slug) + '.html">' + escapeHtml(post.title) + "</a>" +
        (category ? '<span class="archive-cat">' + escapeHtml(category.title) + "</span>" : "") +
        "</li>";
    }).join("");

    return '<section class="archive-year"><h2>' + escapeHtml(year) + ' <span class="meta">' + years[year].length + "</span></h2>" +
      '<ul class="archive-list">' + rows + "</ul></section>";
  }).join("");

  show(`
    <h1 class="view-title">Archive</h1>
    <div class="list-intro"><p>${sorted.length} ${sorted.length === 1 ? "post" : "posts"}${since}. Every post, newest first.</p></div>
    <div class="filter">
      <input id="a-search" class="search-field" type="search" placeholder="Search the archive" aria-label="Search the archive" autocomplete="off">
    </div>
    <div id="a-groups">${groups}</div>
    <p class="not-found" id="a-empty" hidden>No posts match.</p>
  `);

  const box = document.getElementById("a-search");

  box.addEventListener("input", function () {
    const query = box.value.trim().toLowerCase();
    let shown = 0;

    document.querySelectorAll("#a-groups .archive-year").forEach(function (section) {
      let inside = 0;

      section.querySelectorAll(".archive-row").forEach(function (row) {
        const match = !query || row.getAttribute("data-search").indexOf(query) !== -1;
        row.hidden = !match;
        inside += match ? 1 : 0;
      });

      section.hidden = inside === 0;
      shown += inside;
    });

    document.getElementById("a-empty").hidden = shown > 0;
  });

  setTitle("Archive");
}

function renderWriting(category) {
  // Inside a category, only its own posts.
  // Newest first by the date you gave each post, however they were saved or imported.
  const everything = newestFirst(livePosts());
  const source = category ? everything.filter(function (post) { return post.category === category.slug; }) : everything;

  // Every tag used by a post, with how many posts use it. And the years, with how many posts each.
  const tagCounts = {};
  const yearCounts = {};

  source.forEach(function (post) {
    tagList(post).forEach(function (tag) {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    });

    const year = String(post.date || "").slice(0, 4);

    if (/^\d{4}$/.test(year)) { yearCounts[year] = (yearCounts[year] || 0) + 1; }
  });

  const tagNames = Object.keys(tagCounts).sort();
  const yearNames = Object.keys(yearCounts).sort().reverse();

  const tagBar = tagNames.length > 0
    ? '<h2 class="w-label">tags</h2><div class="tag-filter" id="w-tags">' +
        '<button type="button" data-tag="" class="is-active">all</button>' +
        tagNames.map(function (name) {
          return '<button type="button" data-tag="' + escapeHtml(name) + '">' + escapeHtml(name) + ' <i>' + tagCounts[name] + "</i></button>";
        }).join("") +
      "</div>"
    : "";

  const yearBar = yearNames.length > 1
    ? '<h2 class="w-label">archives</h2><div class="tag-filter" id="w-years">' +
        '<button type="button" data-year="" class="is-active">all</button>' +
        yearNames.map(function (name) {
          return '<button type="button" data-year="' + name + '">' + name + " <i>" + yearCounts[name] + "</i></button>";
        }).join("") +
      "</div>"
    : "";

  const heading = category ? category.title : "Writing";
  const intro = category && category.intro ? '<div class="list-intro"><p>' + renderInline(category.intro) + "</p></div>" : "";

  show(`
    ${viewTitleHtml(category ? "writing-" + category.slug : "writing", heading)}
    ${intro}

    <div class="w-layout">
      <div class="w-main">
        <div class="filter">
          <input id="w-search" class="search-field" type="search" placeholder="Search posts" aria-label="Search posts" autocomplete="off">
        </div>

        <ul class="post-list" id="w-list"></ul>
        <p class="not-found" id="w-empty" hidden>No posts match.</p>
      </div>
      <aside class="w-side" aria-label="Filters">
        ${tagBar}
        ${yearBar}
        ${source.length > 2 ? '<h2 class="w-label">neighbourhood</h2><canvas id="w-graph" class="w-graph"></canvas>' : ""}
      </aside>
    </div>
  `);

  const search = document.getElementById("w-search");
  const list = document.getElementById("w-list");
  const empty = document.getElementById("w-empty");
  const tags = document.getElementById("w-tags");
  const years = document.getElementById("w-years");

  let query = "";
  let activeTag = "";
  let activeYear = "";

  function update() {
    const matches = filterPosts(source, query, activeTag).filter(function (post) {
      return !activeYear || String(post.date || "").slice(0, 4) === activeYear;
    });

    list.innerHTML = matches.map(postItemHtml).join("");
    empty.textContent = source.length === 0 ? "Nothing in here yet." : "No posts match.";
    empty.hidden = matches.length > 0;
  }

  search.addEventListener("input", function () {
    query = search.value;
    update();
  });

  function choose(box, attribute, set) {
    if (!box) { return; }

    box.addEventListener("click", function (event) {
      const button = event.target.closest("button");

      if (!button || button.dataset[attribute] === undefined) { return; }

      set(button.dataset[attribute]);
      box.querySelectorAll("button").forEach(function (other) { other.classList.toggle("is-active", other === button); });
      update();
    });
  }

  choose(tags, "tag", function (value) { activeTag = value; });
  choose(years, "year", function (value) { activeYear = value; });

  update();

  // A small map of how the posts link to each other.
  const canvas = document.getElementById("w-graph");

  if (canvas) {
    const nodes = source.map(function (post) {
      return { key: post.slug, kind: "post", label: post.title || "Untitled", url: "posts/" + encodeURIComponent(post.slug) + ".html", degree: 1, post: post };
    });
    const byKey = {};
    const edges = [];
    const seen = {};

    nodes.forEach(function (node) { byKey[node.key] = node; });
    nodes.forEach(function (node) {
      const body = node.post.body || "";
      const pattern = /(?:posts\/([a-z0-9-]+)\.html|\[\[post:([a-z0-9-]+))/gi;
      let match;

      while ((match = pattern.exec(body))) {
        const other = byKey[match[1] || match[2]];
        const id = other ? [node.key, other.key].sort().join("|") : "";

        if (other && other !== node && !seen[id]) {
          seen[id] = true;
          edges.push({ a: node, b: other });
          node.degree += 1;
          other.degree += 1;
        }
      }
    });

    createGraph({
      canvas: canvas,
      zoomWithKey: true,
      open: function (node) { if (node.url) { window.location.href = node.url; } }
    }).setData({ nodes: nodes, edges: edges });
  }

  setTitle(heading);
}

function renderAbout() {
  show(`
    <section class="page">
      <h1>About</h1>
      ${renderMarkdown(about)}
    </section>
  `);

  setTitle("About");
}

/* A public graph of the whole blog: every post, and the notes that are in a folder on the notes site.
   Turn it off with  const graphPage = false;  in content.js. */
function graphPageOn() {
  return !(typeof graphPage !== "undefined" && graphPage === false);
}

function renderGraphPage() {
  show('<h1 class="view-title">Graph</h1>' +
    '<p class="pg-note">Posts are squares, notes are dots, lines are links between them. Drag a dot, click one to open it. Hold Ctrl and scroll to zoom.</p>' +
    '<canvas id="site-graph" class="pg-canvas site-graph"></canvas>');

  setTitle("Graph");

  const posts = livePosts();
  const nodes = [];
  const byKey = {};
  const edges = [];
  const seen = {};

  function connect(a, b) {
    const id = a < b ? a + "|" + b : b + "|" + a;

    if (a !== b && byKey[a] && byKey[b] && !seen[id]) {
      seen[id] = true;
      edges.push({ a: byKey[a], b: byKey[b] });
      byKey[a].degree += 1;
      byKey[b].degree += 1;
    }
  }

  posts.forEach(function (post) {
    const node = { key: "p:" + post.slug, kind: "post", label: (post.title || "").trim() || "Untitled", url: "posts/" + encodeURIComponent(post.slug) + ".html", degree: 1, body: post.body || "" };

    nodes.push(node);
    byKey[node.key] = node;
  });

  function link(from, target) {
    if (/^post:/i.test(target)) {
      connect(from.key, "p:" + target.slice(5));
    } else {
      connect(from.key, "n:" + target);
    }
  }

  function links(node) {
    const pattern = /\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g;
    let match;

    while ((match = pattern.exec(node.body || ""))) {
      link(node, match[1].trim());
    }

    const pages = /posts\/([a-z0-9-]+)\.html/gi;

    while ((match = pages.exec(node.body || ""))) {
      connect(node.key, "p:" + match[1]);
    }
  }

  function draw() {
    nodes.forEach(links);

    const canvas = document.getElementById("site-graph");

    if (!canvas) { return; }

    createGraph({
      canvas: canvas,
      zoomWithKey: true,
      open: function (node) {
        if (node.url) {
          if (/^https?:/i.test(node.url)) { window.open(node.url, "_blank", "noopener"); } else { window.location.href = node.url; }
        }
      }
    }).setData({ nodes: nodes, edges: edges });
  }

  // Notes that sit in a folder (the notes site lists them in notes.json).
  fetch(notesAddress() + "notes.json", { cache: "no-cache" })
    .then(function (response) { return response.ok ? response.json() : { notes: [] }; })
    .catch(function () { return { notes: [] }; })
    .then(function (data) {
      (Array.isArray(data.notes) ? data.notes : []).forEach(function (note) {
        const node = { key: "n:" + note.id, kind: "note", label: note.title || "Untitled", url: notesAddress() + note.id, degree: 1, body: "" };

        nodes.push(node);
        byKey[node.key] = node;
      });

      (data.notes || []).forEach(function (note) {
        (note.links || []).forEach(function (id) { connect("n:" + note.id, "n:" + id); });
        (note.posts || []).forEach(function (slug) { connect("n:" + note.id, "p:" + slug); });
      });

      draw();
    });
}

function renderProjects() {
  const items = projects.map(function (project) {
    const name = project.url ? linkHtml(project.name, project.url) : escapeHtml(project.name);

    const image = project.image
      ? '<div class="post-cover">' + imageHtml(project.name, project.image) + "</div>"
      : "";

    const tag = project.tag ? '<span class="meta">' + escapeHtml(project.tag) + "</span>" : "";
    const description = project.description ? "<p>" + renderInline(project.description) + "</p>" : "";

    return `
      <li class="post-item proj">
        <div class="proj-head"><h2>${name}</h2>${tag}</div>
        ${description}
        ${image}
      </li>
    `;
  });

  show('<h1 class="view-title">Projects</h1><h2 class="w-label">all projects</h2><ul class="post-list project-list">' + items.join("") + "</ul>");

  setTitle("Projects");
}

// One of the extra pages from content.js.
function renderPage(page) {
  const updated = page.updated ? '<span class="meta">Updated ' + formatDate(page.updated) + "</span>" : "";

  show(`
    <section class="page">
      <h1>${escapeHtml(page.title)}</h1>
      ${updated}
      ${renderMarkdown(page.body || "")}
    </section>
  `);

  setTitle(page.title);
}

/* Photos page and its viewer */

let lightboxIndex = 0;
let lightboxItems = [];
let lightboxBase = "";      // "photos" when the open picture has its own web address
let lightboxPushed = false; // true when opening it added a step to the browser history

// Every photo gets a short, steady address like #/photos/1k3f9a. It comes from the picture's
// link, so it doesn't change when you add or reorder photos. Give a photo an "id" in content.js
// if you'd rather choose the address yourself.
function photoKeys() {
  const used = {};

  return photoList().map(function (photo) {
    let key = "";

    if (photo.id) {
      key = String(photo.id).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    }

    if (!key) {
      let hash = 5381;
      const text = String(photo.url);

      for (let i = 0; i < text.length; i++) {
        hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
      }

      key = hash.toString(36);
    }

    // Two photos should never share an address.
    const base = key;
    let number = 2;

    while (used[key]) {
      key = base + "-" + number;
      number += 1;
    }

    used[key] = true;

    return key;
  });
}

function photoHash(index) {
  return "#/photos/" + encodeURIComponent(photoKeys()[index]);
}

function ensureLightbox() {
  let box = document.getElementById("lightbox");

  if (box) {
    return box;
  }

  document.body.insertAdjacentHTML("beforeend", `
    <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer" hidden>
      <button type="button" class="lightbox-close" data-close>Close</button>
      <button type="button" class="lightbox-share" data-share hidden>Share</button>
      <button type="button" class="lightbox-step prev" data-step="-1" aria-label="Previous photo">Prev</button>

      <figure class="lightbox-figure">
        <img id="lightbox-image" alt="">
        <figcaption id="lightbox-caption"></figcaption>
      </figure>

      <button type="button" class="lightbox-step next" data-step="1" aria-label="Next photo">Next</button>
    </div>
  `);

  box = document.getElementById("lightbox");

  box.addEventListener("click", function (event) {
    if (event.target === box || event.target.hasAttribute("data-close")) {
      dismissLightbox();
    } else if (event.target.hasAttribute("data-share")) {
      shareLightboxPhoto(event.target);
    } else if (event.target.dataset.step) {
      stepLightbox(Number(event.target.dataset.step));
    }
  });

  return box;
}

function showLightboxPhoto() {
  const photo = lightboxItems[lightboxIndex];
  const image = document.getElementById("lightbox-image");
  const caption = document.getElementById("lightbox-caption");

  const text = [photo.caption, formatDate(photo.date)].filter(Boolean).join(" · ");
  const label = /instagram\.com/i.test(photo.link || "") ? "View on Instagram" : "Open link";
  const link = photo.link ? linkHtml(label, photo.link) : "";

  image.src = safeUrl(photo.url);
  image.alt = photo.caption || "";
  caption.innerHTML = escapeHtml(text) + (text && link ? " · " : "") + link;

  // Only pictures with their own address can be shared.
  const share = document.querySelector("#lightbox [data-share]");

  share.hidden = lightboxBase !== "photos";
  share.textContent = "Share";
}

function openLightbox(index, items, base) {
  const box = ensureLightbox();

  lightboxItems = items || photoList();
  lightboxIndex = index;
  lightboxBase = base || "";
  showLightboxPhoto();

  box.hidden = false;
  document.body.classList.add("lightbox-open");
  box.querySelector(".lightbox-close").focus();
}

function closeLightbox() {
  const box = document.getElementById("lightbox");

  if (box) {
    box.hidden = true;
  }

  document.body.classList.remove("lightbox-open");
  lightboxPushed = false;
}

// Closing by hand (button, backdrop, Esc) also puts the address back to the photo grid.
function dismissLightbox() {
  const box = document.getElementById("lightbox");

  if (box && !box.hidden && lightboxBase === "photos") {
    if (lightboxPushed) {
      // Opening the photo added a step to the history, so go back over it. The router closes the viewer.
      lightboxPushed = false;
      history.back();
      return;
    }

    history.replaceState(null, "", "#/photos");
  }

  closeLightbox();
}

function stepLightbox(step) {
  const total = lightboxItems.length;

  lightboxIndex = (lightboxIndex + step + total) % total;
  showLightboxPhoto();

  if (lightboxBase === "photos") {
    history.replaceState(null, "", photoHash(lightboxIndex));
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    // Older browsers, or a page that isn't secure: fall back to a hidden text box.
  }

  const area = document.createElement("textarea");
  let copied = false;

  area.value = text;
  area.setAttribute("readonly", "");
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.appendChild(area);
  area.select();

  try {
    copied = document.execCommand("copy");
  } catch (error) {
    copied = false;
  }

  area.remove();

  return copied;
}

// Share sheet on phones, copied link on computers.
async function shareLightboxPhoto(button) {
  const photo = lightboxItems[lightboxIndex];
  const url = window.location.href.split("#")[0] + photoHash(lightboxIndex);
  const title = (photo.caption || "Photo") + " | " + siteName;

  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: title, url: url });
      return;
    } catch (error) {
      if (error && error.name === "AbortError") {
        return;
      }
    }
  }

  const copied = await copyText(url);

  if (!copied) {
    window.prompt("Copy this link", url);
    return;
  }

  button.textContent = "Link copied";

  setTimeout(function () {
    if (button.textContent === "Link copied") {
      button.textContent = "Share";
    }
  }, 1800);
}

// Called by the router when the address is #/photos/<id>.
function openPhotoFromHash(raw) {
  if (!raw) {
    return;
  }

  let id = raw;

  try {
    id = decodeURIComponent(raw);
  } catch (error) {
    // A broken address just won't match any photo.
  }

  const index = photoKeys().indexOf(id);

  if (index === -1) {
    history.replaceState(null, "", "#/photos");
    return;
  }

  openLightbox(index, photoList(), "photos");
}

function openPhotoFromGrid(index) {
  history.pushState(null, "", photoHash(index));
  openLightbox(index, photoList(), "photos");
  lightboxPushed = true;
}

document.addEventListener("keydown", function (event) {
  const box = document.getElementById("lightbox");

  if (!box || box.hidden) {
    return;
  }

  if (event.key === "Escape") {
    dismissLightbox();
  } else if (event.key === "ArrowLeft") {
    stepLightbox(-1);
  } else if (event.key === "ArrowRight") {
    stepLightbox(1);
  }
});

function renderPhotos() {
  const figures = photoList().map(function (photo, index) {
    return (
      '<figure class="photo">' +
        '<a href="' + photoHash(index) + '" data-index="' + index + '" aria-label="Open photo ' + (index + 1) + '">' +
          imageHtml(photo.caption || "", photo.url) +
        "</a>" +
      "</figure>"
    );
  });

  show('<h1 class="view-title">Photos</h1><div class="photo-grid" id="photo-grid">' + figures.join("") + "</div>", "wide");

  document.getElementById("photo-grid").addEventListener("click", function (event) {
    const link = event.target.closest("a");

    // A click with Ctrl, Cmd or Shift is left alone, so "open in a new tab" still works.
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    openPhotoFromGrid(Number(link.dataset.index));
  });

  setTitle("Photos");
}


/* Lists (wishlist, books, music and so on) */

function listPage(slug) {
  return listPages().find(function (list) {
    return list.slug === slug;
  });
}

function renderList(list) {
  // Wishlist, books and gears have their own layouts (see pages.js).
  const layout = typeof listLayouts === "undefined"
    ? null
    : listLayouts[String(list.type || list.slug || "").toLowerCase()];

  if (layout) {
    layout(list);
    setTitle(list.title);
    return;
  }

  const intro = list.intro ? '<div class="list-intro">' + renderMarkdown(list.intro) + "</div>" : "";

  const items = (list.items || []).map(function (item) {
    const name = item.url ? linkHtml(item.title, item.url) : escapeHtml(item.title);
    const note = item.note ? "<p>" + renderInline(item.note) + "</p>" : "";
    const label = [item.tag, formatDate(item.date)].filter(Boolean).join(" · ");

    const image = item.image
      ? '<div class="list-image">' + imageHtml(item.title, item.image) + "</div>"
      : "";

    return `
      <li class="list-item">
        ${image}
        <div class="list-body">
          <h2>${name}</h2>
          ${note}
        </div>
        ${label ? '<span class="meta list-label">' + escapeHtml(label) + "</span>" : ""}
      </li>
    `;
  });

  show(`
    <h1 class="view-title">${escapeHtml(list.title)}</h1>
    ${intro}
    <ul class="list-items">${items.join("")}</ul>
  `);

  setTitle(list.title);
}


/* Music page (needs the ListenBrainz username from content.js) */

// ListenBrainz works out its statistics by week, month, year and all time.
const MUSIC_PERIODS = [
  { value: "this_week", label: "This week" },
  { value: "this_month", label: "This month" },
  { value: "this_year", label: "This year" },
  { value: "all_time", label: "All time" }
];

let musicTimer = null;

function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = null;
}

function nowPlayingHtml(track) {
  const label = track.playing
    ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>Now playing'
    : "Last played" + (track.time ? " " + escapeHtml(timeAgo(track.time)) : "");

  const meta = [track.artist, track.album].filter(Boolean).map(escapeHtml).join(" · ");

  const cover = track.image
    ? '<div class="np-cover">' + imageHtml(track.title, track.image) + "</div>"
    : '<div class="np-cover is-empty">' + escapeHtml(track.title.slice(0, 2)) + "</div>";

  return `
    ${cover}
    <div class="np-text">
      <span class="np-label">${label}</span>
      <span class="np-title">${linkHtml(track.title, track.url)}</span>
      <span class="np-meta">${meta}</span>
    </div>
  `;
}

// The tracks after the first one (the first is shown above as now playing or last played).
function recentHtml(tracks) {
  return tracks.slice(1, 9).map(function (track) {
    const artist = track.artist ? ' <span class="recent-artist">' + escapeHtml(track.artist) + "</span>" : "";
    const when = track.time ? '<span class="meta">' + escapeHtml(timeAgo(track.time)) + "</span>" : "";

    return `
      <li class="recent-item">
        <span class="recent-main">${linkHtml(track.title, track.url)}${artist}</span>
        ${when}
      </li>
    `;
  }).join("");
}

function albumHtml(release) {
  const name = release.release_name || "Unknown album";
  const link = release.release_mbid ? "https://musicbrainz.org/release/" + release.release_mbid : listenbrainzProfile();
  const image = listenbrainzCover(release);

  const cover = image
    ? imageHtml(name, image)
    : '<span class="album-empty">' + escapeHtml(name.slice(0, 2)) + "</span>";

  return (
    '<a class="album" href="' + escapeHtml(safeUrl(link)) + '" target="_blank" rel="noopener noreferrer">' +
      cover +
      '<span class="album-name">' + escapeHtml(name) + "</span>" +
      '<span class="album-artist">' + escapeHtml(release.artist_name || "") + "</span>" +
    "</a>"
  );
}

function artistHtml(artist) {
  const plays = Number(artist.listen_count) || 0;
  const name = artist.artist_name || "Unknown artist";
  const label = artist.artist_mbid ? linkHtml(name, "https://musicbrainz.org/artist/" + artist.artist_mbid) : escapeHtml(name);

  return `
    <li class="recent-item">
      <span class="recent-main">${label}</span>
      <span class="meta">${plays} ${plays === 1 ? "play" : "plays"}</span>
    </li>
  `;
}

function renderMusic() {
  const settings = musicSettings();
  const page = customPage(settings.page);
  const heading = page ? page.title : "Music";
  const intro = page && page.body ? '<div class="list-intro">' + renderMarkdown(page.body) + "</div>" : "";
  const profile = listenbrainzProfile();

  const periodButtons = MUSIC_PERIODS.map(function (period) {
    const active = period.value === "this_month" ? ' class="is-active"' : "";

    return '<button type="button" data-period="' + period.value + '"' + active + ">" + period.label + "</button>";
  }).join("");

  show(`
    <h1 class="view-title">${escapeHtml(heading)}</h1>
    ${intro}

    <section class="music">
      <div class="now-playing" id="m-now">Loading…</div>

      <h2 class="music-heading">Recently played</h2>
      <ul class="recent-list" id="m-recent"></ul>

      <div class="music-top">
        <h2 class="music-heading">Top albums</h2>
        <div class="period" id="m-period">${periodButtons}</div>
      </div>
      <div class="album-grid" id="m-albums"></div>

      <h2 class="music-heading">Top artists</h2>
      <ul class="recent-list" id="m-artists"></ul>

      <p class="music-credit">Listening data from <a href="${profile}" target="_blank" rel="noopener noreferrer">ListenBrainz</a></p>
    </section>
  `);

  const now = document.getElementById("m-now");
  const recent = document.getElementById("m-recent");
  const period = document.getElementById("m-period");
  const albums = document.getElementById("m-albums");
  const artists = document.getElementById("m-artists");

  // If a cover can't load, show the first letters of the title instead.
  document.querySelector(".music").addEventListener("error", function (event) {
    const image = event.target;

    if (image.tagName !== "IMG") {
      return;
    }

    const cover = image.closest(".np-cover");
    const album = image.closest(".album");
    const label = album ? (album.querySelector(".album-name") || {}).textContent || "" : (document.querySelector(".np-title") || {}).textContent || "";

    if (cover) {
      cover.classList.add("is-empty");
      cover.textContent = label.slice(0, 2);
    } else if (album) {
      image.outerHTML = '<span class="album-empty">' + escapeHtml(label.slice(0, 2)) + "</span>";
    }
  }, true);

  let topRequest = 0;

  async function loadListening() {
    try {
      const tracks = await recentTracks(10);

      if (tracks.length === 0) {
        now.textContent = "Nothing played yet.";
        recent.innerHTML = "";
        return;
      }

      now.innerHTML = nowPlayingHtml(tracks[0]);
      recent.innerHTML = recentHtml(tracks);
    } catch (error) {
      now.textContent = "Couldn't reach ListenBrainz. Check the username in content.js. Your ListenBrainz profile must be public.";
    }
  }

  async function loadTop(value) {
    const request = ++topRequest;

    albums.innerHTML = "";
    artists.innerHTML = "";

    try {
      const answers = await Promise.all([
        listenbrainz("/stats/user/{user}/releases", { range: value, count: 9 }),
        listenbrainz("/stats/user/{user}/artists", { range: value, count: 8 })
      ]);

      // A newer choice was made while waiting, so this answer is out of date.
      if (request !== topRequest) {
        return;
      }

      const albumList = answers[0] && answers[0].payload ? answers[0].payload.releases || [] : [];
      const artistList = answers[1] && answers[1].payload ? answers[1].payload.artists || [] : [];
      const empty = '<p class="not-found">Nothing here yet. ListenBrainz fills these in once it has worked out your listens.</p>';

      albums.innerHTML = albumList.length > 0 ? albumList.map(albumHtml).join("") : empty;
      artists.innerHTML = artistList.length > 0 ? artistList.map(artistHtml).join("") : empty;
    } catch (error) {
      albums.innerHTML = '<p class="not-found">Couldn\'t load this right now.</p>';
    }
  }

  period.addEventListener("click", function (event) {
    const value = event.target.dataset.period;

    if (!value) {
      return;
    }

    period.querySelectorAll("button").forEach(function (button) {
      button.classList.toggle("is-active", button === event.target);
    });

    loadTop(value);
  });

  loadListening();
  loadTop("this_month");

  // Refreshes now playing every 30 seconds while the page is open.
  stopMusic();
  musicTimer = setInterval(function () {
    if (!document.hidden) {
      loadListening();
    }
  }, 30000);

  setTitle(heading);
}

function renderNotFound() {
  show(notFoundHtml());

  setTitle("Not found");
}


/* ==========================================================================
   Editor (index.html#/write)
   Write, edit and delete posts. Then either publish straight to your site
   (needs the publishing settings) or download a zip and upload it yourself.
   ========================================================================== */

// A short random name that stays with a post for good, so a draft backed up from one
// device finds the same post on another.
function newUid() {
  return "d-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function blankPost() {
  return { uid: newUid(), edited: new Date().toISOString(), slug: "", title: "", date: todayLocal(), time: nowTime(), cover: "", excerpt: "", tags: "", category: "", theme: null, draft: false, body: "", dirty: true };
}

function freshState() {
  return {
    deleted: [],
    posts: posts.map(function (post) {
      return {
        uid: post.slug || newUid(),
        edited: "",
        slug: post.slug || "",
        title: post.title || "",
        date: post.date || "",
        time: post.time || "",
        cover: post.cover || "",
        excerpt: post.excerpt || "",
        tags: tagList(post).join(", "),
        category: post.category || "",
        theme: post.theme || null,
        draft: false,
        body: (post.body || "").trim(),
        dirty: false
      };
    })
  };
}

function loadState() {
  const saved = readStorage(STATE_KEY);

  if (saved && Array.isArray(saved.posts) && saved.posts.length > 0) {
    saved.posts.forEach(function (post) {
      post.uid = post.uid || post.slug || newUid();
      post.edited = post.edited || "";
    });

    return { posts: saved.posts, deleted: saved.deleted || [] };
  }

  return freshState();
}

function postLabel(post) {
  const name = (post.title.trim() || "Untitled") + (post.draft ? " [draft]" : isScheduled(post) ? " [scheduled]" : "");

  return post.date ? name + " (" + post.date + ")" : name;
}

function insertText(textarea, text) {
  textarea.setRangeText(text, textarea.selectionStart, textarea.selectionEnd, "end");
  textarea.focus();
}

// Set by the editor while it is open. Sends a waiting draft backup right away.
let editorBackupNow = null;

document.addEventListener("visibilitychange", function () {
  if (document.hidden && editorBackupNow) {
    editorBackupNow();
  }
});


/* ==========================================================================
   Editor login. The password is never stored: content.js keeps only a salted hash,
   and the sign-in is remembered for this browser tab (or this device, if asked).
   ========================================================================== */

const EDITOR_AUTH_KEY = "editorSignedIn";

function editorLoginConfig() {
  return typeof editorLogin !== "undefined" && editorLogin && editorLogin.hash && editorLogin.salt ? editorLogin : null;
}

function editorSignedIn() {
  const config = editorLoginConfig();

  if (!config) {
    return true;
  }

  try {
    return sessionStorage.getItem(EDITOR_AUTH_KEY) === config.hash || localStorage.getItem(EDITOR_AUTH_KEY) === config.hash;
  } catch (error) {
    return false;
  }
}

function editorSignOut() {
  try {
    sessionStorage.removeItem(EDITOR_AUTH_KEY);
    localStorage.removeItem(EDITOR_AUTH_KEY);
  } catch (error) {}
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);

  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }

  return bytes;
}

async function editorHash(user, password, config) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(user.trim() + "\n" + password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: hexToBytes(config.salt), iterations: config.iterations || 200000, hash: "SHA-256" }, key, 256);

  return Array.prototype.map.call(new Uint8Array(bits), function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
}

function renderEditorGate() {
  const config = editorLoginConfig();

  if (!config || editorSignedIn()) {
    renderEditor();
    return;
  }

  show(`
    <section class="editor-login editor">
      <h1>Editor</h1>
      <form id="login-form" autocomplete="on">
        <label>Username <input id="login-user" type="text" autocomplete="username" required></label>
        <label>Password <input id="login-pass" type="password" autocomplete="current-password" required></label>
        <label class="check"><input id="login-keep" type="checkbox"> Keep me signed in on this device</label>
        <button type="submit" class="primary">Sign in</button>
        <p id="login-note" class="status" role="status"></p>
      </form>
    </section>
  `);
  setTitle("Editor");

  const form = document.getElementById("login-form");
  const note = document.getElementById("login-note");

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    note.textContent = "Checking…";

    try {
      const attempt = await editorHash(document.getElementById("login-user").value, document.getElementById("login-pass").value, config);

      if (attempt !== config.hash) {
        note.textContent = "That username or password is not right.";
        return;
      }

      try {
        (document.getElementById("login-keep").checked ? localStorage : sessionStorage).setItem(EDITOR_AUTH_KEY, config.hash);
      } catch (error) {}

      renderEditor();
    } catch (error) {
      note.textContent = "Sign-in needs a secure page (https) and a recent browser.";
    }
  });

  document.getElementById("login-user").focus();
}


/* ==========================================================================
   Analytics tab: visit counts from GoatCounter's public counters (no key needed).
   Needs "Allow adding visitor counts on your website" turned on in GoatCounter's settings.
   ========================================================================== */

function isoDay(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}

async function goatCount(code, path, range) {
  const query = range ? "?start=" + range.start + "&end=" + range.end : "";

  try {
    const response = await fetch("https://" + code + ".goatcounter.com/counter/" + encodeURIComponent(path) + ".json" + query, { headers: { "Accept": "application/json" } });

    if (response.status === 404) {
      return 0;
    }

    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    return Number(String(data.count || "0").replace(/[^0-9]/g, ""));
  } catch (error) {
    return null;
  }
}

async function loadEditorStats(box, editorPosts) {
  const code = analyticsCode();

  if (!code) {
    box.innerHTML = '<p class="hint">Visit counts are off. Put your GoatCounter code in "analytics" in content.js.</p>';
    return;
  }

  const dashboard = "https://" + code + ".goatcounter.com/";
  const today = new Date();
  const ago = function (days) { const d = new Date(today); d.setDate(d.getDate() - days); return isoDay(d); };
  const periods = [
    { label: "Today", range: { start: isoDay(today), end: isoDay(today) } },
    { label: "Last 7 days", range: { start: ago(6), end: isoDay(today) } },
    { label: "Last 30 days", range: { start: ago(29), end: isoDay(today) } },
    { label: "All time", range: null }
  ];

  box.innerHTML = '<p class="hint">Loading visit counts…</p>';

  const totals = await Promise.all(periods.map(function (period) { return goatCount(code, "TOTAL", period.range); }));

  if (totals.every(function (value) { return value === null; })) {
    box.innerHTML = '<p class="hint">Could not read the counters. In GoatCounter open <strong>Settings &gt; Site</strong> and turn on <strong>Allow adding visitor counts on your website</strong>, then reopen this tab.</p>' +
      '<p><a href="' + dashboard + '" target="_blank" rel="noopener noreferrer">Open the full GoatCounter dashboard</a></p>';
    return;
  }

  const cards = periods.map(function (period, index) {
    return '<div class="stat-card"><span class="stat-number">' + (totals[index] === null ? "–" : totals[index].toLocaleString("en-IN")) + '</span><span class="stat-label">' + escapeHtml(period.label) + "</span></div>";
  }).join("");

  const published = (editorPosts || []).filter(function (post) { return post.slug && isUsed(post) && !post.draft; });

  box.innerHTML = '<div class="stat-cards">' + cards + "</div>" +
    '<h2 class="stat-title">Posts</h2><div id="stat-posts"><p class="hint">Counting each post…</p></div>' +
    '<p class="hint">Views are page loads counted by <a href="' + dashboard + '" target="_blank" rel="noopener noreferrer">GoatCounter</a>. Referrers, countries and devices are on the full dashboard.</p>';

  const month = periods[2].range;
  const rows = await Promise.all(published.map(async function (post) {
    const path = "/posts/" + post.slug + ".html";
    const counts = await Promise.all([goatCount(code, path, null), goatCount(code, path, month)]);

    return { post: post, all: counts[0], month: counts[1] };
  }));

  rows.sort(function (a, b) { return (b.all || 0) - (a.all || 0); });

  const table = rows.length === 0
    ? '<p class="hint">No published posts yet.</p>'
    : '<table class="stat-table"><thead><tr><th>Post</th><th>30 days</th><th>All time</th></tr></thead><tbody>' +
      rows.map(function (row) {
        return "<tr><td>" + escapeHtml(row.post.title || row.post.slug) + "</td><td>" + (row.month === null ? "–" : row.month) + "</td><td>" + (row.all === null ? "–" : row.all) + "</td></tr>";
      }).join("") + "</tbody></table>";

  const target = document.getElementById("stat-posts");

  if (target) {
    target.innerHTML = table;
  }
}

/* ==========================================================================
   Notes (notes.jeffnet.blog) inside the editor. Same token as the blog, another repository.
   Each note is one file, n/<link name>.md, in the notes repository.
   ========================================================================== */

let editorNotes = [];
let editorNotesLoaded = false;

// The notes repository (the "notesRepo" line in content.js), with the same token as the blog.
function notesSettings() {
  const base = loadGithub();
  const wanted = typeof notesRepo === "string" && notesRepo.trim() ? notesRepo.trim() : (base.owner ? base.owner + "/notes" : "");
  const parts = wanted.split("/");

  return Object.assign({}, base, { owner: parts[0] || "", repo: parts[1] || "", branch: "main", folder: "" });
}

function notesReady() {
  return githubReady(notesSettings());
}

function noteParse(text) {
  const meta = {};
  let body = String(text).replace(/\r\n?/g, "\n");
  const head = body.match(/^---\n([\s\S]*?)\n---\n?/);

  if (head) {
    head[1].split("\n").forEach(function (line) {
      const pair = line.match(/^(\w+):\s*(.*)$/);

      if (pair) {
        meta[pair[1]] = pair[2].replace(/^"(.*)"$/, "$1");
      }
    });

    body = body.slice(head[0].length);
  }

  return { meta: meta, body: body.replace(/^\n/, "") };
}

function noteSerialize(note) {
  const head = ["title: " + JSON.stringify(note.title || "Untitled"), "date: " + note.date];

  if (note.folder) {
    head.push("folder: " + JSON.stringify(note.folder));
  }

  if (note.time) {
    head.push('time: "' + note.time + '"');
  }

  return "---\n" + head.join("\n") + "\n---\n" + String(note.body).replace(/\s+$/, "") + "\n";
}

function noteRandomId() {
  const letters = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));

  return Array.prototype.map.call(bytes, function (byte) { return letters[byte % letters.length]; }).join("");
}

// A note by its link name or its title (capitals don't matter).
function noteResolve(target) {
  const wanted = String(target).trim();
  const lower = wanted.toLowerCase();

  return editorNotes.filter(function (note) { return note.id === wanted; })[0] ||
    editorNotes.filter(function (note) { return note.title.trim().toLowerCase() === lower; })[0] || null;
}

// Used by the writing format: null means "there is no such note", undefined means "can't tell".
window.noteResolver = function (target) {
  const found = noteResolve(target);

  if (found) {
    return found;
  }

  return editorNotesLoaded || !/^[a-z0-9_-]{4,}$/i.test(String(target).trim()) ? null : undefined;
};

const NOTE_LINK = /\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g;

// [[Some title]] becomes [[linkname|Some title]], so the public page doesn't need a list of notes.
function normalizeNoteLinks(text) {
  return String(text).replace(NOTE_LINK, function (match, target, label) {
    const note = noteResolve(target);

    if (!note) {
      const post = !/^post:/i.test(target.trim()) && typeof window.postFinder === "function" ? window.postFinder(target) : null;

      return post ? "[[post:" + post.slug + "|" + ((label || "").trim() || post.title) + "]]" : match;
    }

    return "[[" + note.id + "|" + ((label || "").trim() || (target.trim() === note.id ? note.title : target.trim())) + "]]";
  });
}

function noteTargets(text) {
  const found = [];
  const pattern = new RegExp(NOTE_LINK.source, "g");
  let match;

  while ((match = pattern.exec(text))) {
    found.push(match[1].trim());
  }

  return found;
}

/* The notes index: notes.json lists the notes that are in a folder (with what they link to), so the
   public index page and its graph can be drawn without GitHub. Notes with no folder stay unlisted. */
function cleanFolder(text) {
  return String(text || "").replace(/[\r\n"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

function notesIndexJson() {
  const listed = editorNotes.filter(function (note) { return note.folder; });

  return JSON.stringify({
    notes: listed.map(function (note) {
      const links = [];
      const posts = [];

      noteTargets(note.body).forEach(function (target) {
        if (/^post:/i.test(target)) {
          posts.push(target.slice(5).replace(/\|.*$/, ""));
          return;
        }

        const found = noteResolve(target);

        if (found && found.id !== note.id && links.indexOf(found.id) === -1) {
          links.push(found.id);
        }
      });

      return { id: note.id, title: note.title, folder: note.folder, date: note.date, links: links, posts: posts };
    })
  }, null, 1) + "\n";
}

async function syncNotesIndex() {
  const settings = notesSettings();

  if (!githubReady(settings)) { return false; }

  await putFile(settings, "notes.json", notesIndexJson(), "Notes index");

  return true;
}

async function fetchNotes() {
  const settings = notesSettings();

  if (!githubReady(settings)) {
    throw new Error("Fill in the publishing settings first.");
  }

  const files = await githubRequest(settings, "GET", "n");
  const names = Array.isArray(files) ? files.filter(function (file) { return /\.md$/.test(file.name); }) : [];

  const list = await Promise.all(names.map(async function (file) {
    const full = await githubRequest(settings, "GET", file.path);
    const note = noteParse(fromBase64(full.content));

    return { id: file.name.replace(/\.md$/, ""), sha: full.sha, title: note.meta.title || "Untitled", folder: note.meta.folder || "", date: note.meta.date || "", time: note.meta.time || "", body: note.body };
  }));

  list.sort(function (a, b) { return entryStamp(b) < entryStamp(a) ? -1 : entryStamp(b) > entryStamp(a) ? 1 : 0; });
  editorNotes = list;
  editorNotesLoaded = true;

  return list;
}

// Replaces text inside a box the way typing would, so Undo (Ctrl+Z) keeps working.
function boxReplace(box, start, end, text) {
  box.focus();
  box.setSelectionRange(start, end);

  if (!document.execCommand || !document.execCommand("insertText", false, text)) {
    box.setRangeText(text, start, end, "end");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

/* Suggestions while typing [[ in a writing box: pick a note and it becomes [[linkname|Title]]. */

let notePopup = null;

function attachNoteSuggest(box, options) {
  options = options || {};

  if (!notePopup) {
    notePopup = document.createElement("div");
    notePopup.className = "pop";
    notePopup.hidden = true;
    document.body.appendChild(notePopup);
  }

  let items = [];
  let index = 0;

  function context() {
    const at = box.selectionStart;

    if (at !== box.selectionEnd) {
      return null;
    }

    const before = box.value.slice(0, at);
    const open = before.lastIndexOf("[[");

    if (open < 0) {
      return null;
    }

    const typed = before.slice(open + 2);

    return /[\]\n|]/.test(typed) ? null : { start: open, query: typed, at: at };
  }

  function caretPoint(position) {
    const mirror = document.createElement("div");
    const style = getComputedStyle(box);

    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "boxSizing", "tabSize"].forEach(function (name) {
      mirror.style[name] = style[name];
    });

    mirror.style.cssText += ";-webkit-text-size-adjust:100%;text-size-adjust:100%;position:absolute;visibility:hidden;top:0;left:0;white-space:pre-wrap;overflow-wrap:break-word;width:" + box.offsetWidth + "px";
    mirror.textContent = box.value.slice(0, position);

    const marker = document.createElement("span");

    marker.textContent = "​";
    mirror.appendChild(marker);
    document.body.appendChild(mirror);

    const rect = box.getBoundingClientRect();
    const line = parseFloat(style.lineHeight) || 22;
    const point = { x: rect.left + marker.offsetLeft - box.scrollLeft, y: rect.top + marker.offsetTop - box.scrollTop + line };

    mirror.remove();

    return point;
  }

  function hide() {
    notePopup.hidden = true;
    items = [];
  }

  function show() {
    const place = context();

    if (!place) {
      hide();
      return;
    }

    const query = place.query.trim().toLowerCase();
    const skip = options.exclude ? options.exclude() : "";

    items = editorNotes
      .filter(function (note) { return note.id !== skip && (!query || note.title.toLowerCase().indexOf(query) !== -1); })
      .slice(0, 5)
      .map(function (note) { return { id: note.id, title: note.title, date: note.date }; });

    // Posts can be linked too, in posts and in notes.
    (options.posts ? options.posts() : [])
      .filter(function (post) { return !query || post.title.toLowerCase().indexOf(query) !== -1; })
      .slice(0, 4)
      .forEach(function (post) { items.push({ post: post, title: post.title.trim() || "Untitled", date: "post" }); });

    if (options.create && query && !noteResolve(place.query) && !items.some(function (item) { return item.title.toLowerCase() === query; })) {
      items.push({ create: true, title: place.query.trim() });
    }

    if (!items.length) {
      hide();
      return;
    }

    index = Math.min(index, items.length - 1);
    notePopup.innerHTML = "";

    items.forEach(function (item, position) {
      const button = document.createElement("button");

      button.type = "button";
      button.className = position === index ? "on" : "";

      if (item.create) {
        button.appendChild(document.createTextNode("Link to a new note: "));
        const strong = document.createElement("b");

        strong.textContent = item.title;
        button.appendChild(strong);
      } else {
        button.appendChild(document.createTextNode(item.title + " "));
        const small = document.createElement("small");

        small.textContent = item.date;
        button.appendChild(small);
      }

      button.addEventListener("mousedown", function (event) {
        event.preventDefault();
        accept(position);
      });

      notePopup.appendChild(button);
    });

    const point = caretPoint(place.at);

    notePopup.hidden = false;
    notePopup.style.left = Math.max(8, Math.min(point.x, window.innerWidth - notePopup.offsetWidth - 8)) + "px";

    // Under the line being written, or above it when there is no room below (small screens).
    const height = notePopup.offsetHeight;
    const line = parseFloat(getComputedStyle(box).lineHeight) || 22;
    const below = point.y + 4;

    const wanted = below + height > window.innerHeight - 8 ? point.y - line - height - 4 : below;

    notePopup.style.top = Math.min(Math.max(8, wanted), Math.max(8, window.innerHeight - height - 8)) + "px";
  }

  function accept(position) {
    const place = context();
    const item = items[position];

    if (!place || !item) {
      return;
    }

    let end = place.at;

    if (box.value.slice(end, end + 2) === "]]") {
      end += 2;
    }

    if (item.post && options.choosePost) {
      options.choosePost(item.post);
    }

    const text = item.create ? "[[" + item.title + "]]" : item.post ? "[[post:" + item.post.slug + "|" + item.title + "]]" : "[[" + item.id + "|" + item.title + "]]";

    boxReplace(box, place.start, end, text);
    box.setSelectionRange(place.start + text.length, place.start + text.length);
    hide();
  }

  box.addEventListener("input", function () { index = 0; show(); });
  box.addEventListener("click", show);
  box.addEventListener("blur", function () { setTimeout(hide, 120); });

  box.addEventListener("keydown", function (event) {
    if (notePopup.hidden || !items.length) {
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      index = (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
      show();
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      event.stopImmediatePropagation();
      accept(index);
    } else if (event.key === "Escape") {
      event.preventDefault();
      hide();
    }
  }, true);

  return { show: show, hide: hide };
}

// Enter keeps a list, a task list or a quote going. Enter on an empty item ends it.
function continueListOnEnter(box) {
  box.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing || box.selectionStart !== box.selectionEnd) {
      return;
    }

    const at = box.selectionStart;
    const start = box.value.lastIndexOf("\n", at - 1) + 1;
    const line = box.value.slice(start, at);
    const found = line.match(/^(\s*)(?:([-*+])\s+(\[[ xX]\]\s+)?|(\d+)[.)]\s+|(>)\s?)(.*)$/);

    if (!found) {
      return;
    }

    event.preventDefault();

    if (!found[6].trim()) {
      boxReplace(box, start, at, "");
      box.setSelectionRange(start, start);
      return;
    }

    const next = found[1] + (found[2] ? found[2] + " " + (found[3] ? "[ ] " : "") : found[4] ? (Number(found[4]) + 1) + ". " : "> ");

    boxReplace(box, at, at, "\n" + next);
  });
}





/* Obsidian-style editing for a writing box:
   - brackets, quotes and backticks close themselves; with text selected they wrap it; typing the closing one steps over it
   - Backspace between an empty pair removes both
   - Tab / Shift+Tab indent and un-indent the line (or every selected line)
   - Ctrl+Enter ticks a task ("- [ ]" / "- [x]"), or turns the line into a task
   - Alt+Up / Alt+Down move the line (or selected lines) up and down
   - Alt+1, Alt+2, Alt+3 make the line a heading (again to take it off)
   - Ctrl+E switches between writing with the preview and writing alone (notes) */
function obsidianKeys(box, options) {
  const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "`": "`", "*": "*", "_": "_", "~": "~" };
  const WRAP_ONLY = { "*": true, "_": true, "~": true };

  function lineRange() {
    const start = box.value.lastIndexOf("\n", box.selectionStart - 1) + 1;
    let end = box.value.indexOf("\n", box.selectionEnd);

    if (end === -1) { end = box.value.length; }

    return { start: start, end: end };
  }

  function replaceLines(transform, keepSelection) {
    const range = lineRange();
    const before = box.value.slice(range.start, range.end);
    const after = transform(before);
    const from = box.selectionStart;
    const to = box.selectionEnd;
    const shift = after.length - before.length;

    boxReplace(box, range.start, range.end, after);

    if (keepSelection) {
      const lines = before.split("\n").length;

      box.setSelectionRange(from + (lines === 1 ? shift : 0), to + shift);
    }
  }

  box.addEventListener("keydown", function (event) {
    if (event.isComposing) { return; }

    const key = event.key;
    const mod = event.ctrlKey || event.metaKey;

    // Ctrl+E: writing with the preview, or writing alone.
    if (mod && !event.altKey && key.toLowerCase() === "e" && options && options.togglePreview) {
      event.preventDefault();
      options.togglePreview();
      return;
    }

    // Ctrl+Enter: tick or untick a task.
    if (mod && key === "Enter") {
      event.preventDefault();
      replaceLines(function (text) {
        return text.split("\n").map(function (line) {
          if (/^\s*[-*+]\s+\[ \]\s/.test(line)) { return line.replace("[ ]", "[x]"); }
          if (/^\s*[-*+]\s+\[[xX]\]\s/.test(line)) { return line.replace(/\[[xX]\]/, "[ ]"); }
          if (/^\s*[-*+]\s+/.test(line)) { return line.replace(/^(\s*[-*+]\s+)/, "$1[ ] "); }

          return line.replace(/^(\s*)/, "$1- [ ] ");
        }).join("\n");
      }, true);
      return;
    }

    // Alt+Up / Alt+Down: move lines.
    if (event.altKey && !mod && (key === "ArrowUp" || key === "ArrowDown")) {
      const range = lineRange();
      const lines = box.value.split("\n");
      const first = box.value.slice(0, range.start).split("\n").length - 1;
      const count = box.value.slice(range.start, range.end).split("\n").length;
      const target = key === "ArrowUp" ? first - 1 : first + 1;

      if (target < 0 || target + count > lines.length) { return; }

      event.preventDefault();

      const moved = lines.splice(first, count);

      lines.splice(target, 0, ...moved);

      const offset = lines.slice(0, target).join("\n").length + (target > 0 ? 1 : 0);
      const length = moved.join("\n").length;
      const from = box.selectionStart - range.start;
      const to = box.selectionEnd - range.start;

      box.value = lines.join("\n");
      box.setSelectionRange(offset + Math.min(from, length), offset + Math.min(to, length));
      box.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    // Alt+1..3: headings.
    if (event.altKey && !mod && /^[1-3]$/.test(key)) {
      event.preventDefault();

      const marks = "#".repeat(Number(key)) + " ";

      replaceLines(function (text) {
        return text.split("\n").map(function (line) {
          const plain = line.replace(/^#{1,6}\s+/, "");

          return line.indexOf(marks) === 0 ? plain : marks + plain;
        }).join("\n");
      }, false);
      return;
    }

    // Tab and Shift+Tab: indent. (A suggestion popup that is open handles Tab first.)
    if (key === "Tab" && !mod && !event.altKey) {
      event.preventDefault();

      const range = lineRange();
      const multi = box.selectionStart !== box.selectionEnd || event.shiftKey;

      const here = box.value.slice(range.start, range.end);

      // In a list item, Tab indents the whole item; elsewhere it types two spaces.
      if (!event.shiftKey && !multi && !/^\s*(?:[-*+]|\d+[.)])\s/.test(here)) {
        boxReplace(box, box.selectionStart, box.selectionEnd, "  ");
        return;
      }

      replaceLines(function (text) {
        return text.split("\n").map(function (line) {
          return event.shiftKey ? line.replace(/^( {1,2}|\t)/, "") : "  " + line;
        }).join("\n");
      }, true);

      return;
    }

    // Brackets, quotes, backticks.
    if (!mod && !event.altKey && PAIRS[key] !== undefined) {
      const from = box.selectionStart;
      const to = box.selectionEnd;
      const selected = box.value.slice(from, to);
      const close = PAIRS[key];
      const next = box.value.charAt(to);

      if (selected) {
        event.preventDefault();
        boxReplace(box, from, to, key + selected + close);
        box.setSelectionRange(from + 1, to + 1);
        return;
      }

      if (WRAP_ONLY[key]) { return; }

      // Typing the closing character right in front of the same one steps over it.
      if (next === close && (key === close)) {
        event.preventDefault();
        box.setSelectionRange(from + 1, from + 1);
        return;
      }

      // No pair after a letter (it is an apostrophe or a quote mark in a word).
      if (key === '"' && /[\w]/.test(box.value.charAt(from - 1))) { return; }
      if (key === "`" && box.value.slice(from - 2, from) === "``") { return; }

      event.preventDefault();
      boxReplace(box, from, to, key + close);
      box.setSelectionRange(from + 1, from + 1);
      return;
    }

    if (!mod && !event.altKey && (key === "]" || key === ")" || key === "}") && box.selectionStart === box.selectionEnd && box.value.charAt(box.selectionStart) === key) {
      event.preventDefault();
      box.setSelectionRange(box.selectionStart + 1, box.selectionStart + 1);
      return;
    }

    // Backspace inside an empty pair removes both.
    if (key === "Backspace" && !mod && box.selectionStart === box.selectionEnd) {
      const at = box.selectionStart;
      const left = box.value.charAt(at - 1);
      const right = box.value.charAt(at);

      if (left && PAIRS[left] === right && !WRAP_ONLY[left]) {
        event.preventDefault();
        boxReplace(box, at - 1, at + 1, "");
      }
    }
  });
}

/* The notes writing pane: list of notes on the left (see renderEditor), writing and live preview here. */
function setupNotesPane(env) {
  const $ = function (id) { return document.getElementById(id); };
  const title = $("n-title");
  const date = $("n-date");
  const time = $("n-time");
  const slug = $("n-slug");
  const folder = $("n-folder");
  const body = $("n-body");
  const preview = $("n-preview");
  const split = $("n-split");
  const status = $("n-status");
  const count = $("n-count");
  const saveButton = $("n-save");
  let current = null;     // { id, sha } for a saved note, or null for a new one
  let dirty = false;
  let timer = null;
  const uploaded = {};

  function say(text, bad) {
    status.textContent = text;
    status.classList.toggle("is-error", Boolean(bad));
  }

  /* ---------- Live preview ---------- */

  function renderPreview() {
    updatePanels();

    if (split.classList.contains("no-preview")) {
      return;
    }

    const stamp = formatDate(date.value, time.value);
    let html = '<article class="article"><h1>' + escapeHtml(title.value.trim() || "Untitled") + "</h1>" +
      (stamp ? '<span class="meta">' + escapeHtml(stamp) + "</span>" : "") + renderMarkdown(body.value) + "</article>";

    Object.keys(uploaded).forEach(function (address) {
      html = html.split(escapeHtml(address)).join(uploaded[address]);
    });

    const top = preview.scrollTop;

    preview.innerHTML = html;
    preview.scrollTop = top;

    const words = body.value.trim().split(/\s+/).filter(Boolean).length;

    count.textContent = words + (words === 1 ? " word" : " words");
  }

  function changed() {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(renderPreview, 100);
  }

  /* ---------- The list on the left, and what links to this note ---------- */

  function drawList() {
    const box = $("n-list");
    const query = $("n-filter").value.trim().toLowerCase();
    const shown = editorNotes.filter(function (note) { return !query || (note.title + " " + note.body).toLowerCase().indexOf(query) !== -1; });

    box.innerHTML = "";

    const folders = {};

    editorNotes.forEach(function (note) { if (note.folder) { folders[note.folder] = true; } });
    $("n-folders").innerHTML = Object.keys(folders).sort().map(function (name) { return '<option value="' + escapeHtml(name) + '"></option>'; }).join("");

    shown.forEach(function (note) {
      const button = document.createElement("button");
      const name = document.createElement("span");
      const meta = document.createElement("span");

      button.type = "button";
      button.className = "ed-post" + (current && current.id === note.id ? " is-current" : "");
      name.className = "ed-post-title";
      name.textContent = note.title;
      meta.className = "ed-post-meta";
      meta.textContent = (note.folder ? note.folder + " · " : "") + (note.date ? formatDate(note.date) : "");
      button.appendChild(name);
      button.appendChild(meta);
      button.addEventListener("click", function () { openNote(note); });
      box.appendChild(button);
    });

    if (!shown.length) {
      box.innerHTML = '<p class="ed-empty">' + (editorNotes.length ? "No notes match." : "No notes yet.") + "</p>";
    }
  }

  function updatePanels() {
    const box = $("n-panels");
    const mine = current ? editorNotes.filter(function (note) { return note.id === current.id; })[0] : null;

    box.innerHTML = "";

    if (mine) {
      const back = editorNotes.filter(function (note) {
        return note.id !== mine.id && noteTargets(note.body).some(function (target) {
          const found = noteResolve(target);

          return found && found.id === mine.id;
        });
      });

      if (back.length) {
        const panel = document.createElement("div");

        panel.className = "ed-panel";
        panel.innerHTML = "<h3>Linked from</h3>";

        back.forEach(function (note) {
          const button = document.createElement("button");

          button.type = "button";
          button.className = "ed-post";
          button.textContent = note.title;
          button.addEventListener("click", function () { openNote(note); });
          panel.appendChild(button);
        });

        box.appendChild(panel);
      }
    }

    const seen = {};
    const missing = noteTargets(body.value).filter(function (target) {
      const key = target.toLowerCase();

      if (seen[key] || /^post:/i.test(target) || noteResolve(target) || (typeof window.postFinder === "function" && window.postFinder(target, true))) {
        return false;
      }

      seen[key] = true;
      return true;
    });

    if (missing.length) {
      const panel = document.createElement("div");

      panel.className = "ed-panel";
      panel.innerHTML = "<h3>Links to notes that do not exist</h3>";

      missing.forEach(function (target) {
        const row = document.createElement("div");
        const name = document.createElement("span");
        const make = document.createElement("button");

        row.className = "ed-miss";
        name.textContent = target;
        make.type = "button";
        make.textContent = "Create";
        make.addEventListener("click", function () { createStub(target); });
        row.appendChild(name);
        row.appendChild(make);
        panel.appendChild(row);
      });

      box.appendChild(panel);
    }
  }

  function showLink() {
    $("n-copy").hidden = !current;
    $("n-delete").hidden = !current;
    $("n-address").textContent = current ? "Link: " + notesAddress() + current.id : "";
  }

  /* ---------- Opening, saving, deleting ---------- */

  function leaveOk() {
    return !dirty || confirm("You have changes that are not saved. Leave them behind?");
  }

  function blank() {
    if (!leaveOk()) {
      return;
    }

    current = null;
    title.value = "";
    body.value = "";
    slug.value = "";
    folder.value = "";
    slug.disabled = false;
    date.value = todayLocal();
    time.value = nowTime();
    dirty = false;
    say("");
    showLink();
    drawList();
    renderPreview();
    title.focus();
  }

  function openNote(note) {
    if (current && current.id === note.id) {
      return;
    }

    if (!leaveOk()) {
      return;
    }

    current = { id: note.id, sha: note.sha };
    title.value = note.title;
    date.value = note.date;
    time.value = note.time;
    body.value = note.body;
    slug.value = note.id;
    slug.disabled = true;
    folder.value = note.folder || "";
    dirty = false;
    say("");
    showLink();
    drawList();
    renderPreview();
    env.showWrite();
  }

  async function save() {
    const name = title.value.trim();

    if (!name) {
      say("Give it a title.", true);
      return;
    }

    const fixed = normalizeNoteLinks(body.value);

    if (fixed !== body.value) {
      body.value = fixed;
    }

    if (!fixed.trim()) {
      say("Write something first.", true);
      return;
    }

    const settings = notesSettings();

    if (!githubReady(settings)) {
      document.getElementById("e-settings").open = true;
      say("Fill in the publishing settings below first (GitHub name and token).", true);
      return;
    }

    const id = current ? current.id : (slugify(slug.value) || noteRandomId());

    if (!current && editorNotes.some(function (note) { return note.id === id; })) {
      say("That link name is already used.", true);
      return;
    }

    saveButton.disabled = true;
    say("Saving…");

    try {
      const result = await githubRequest(settings, "PUT", "n/" + id + ".md", {
        message: (current ? "Note (edit): " : "Note: ") + name,
        content: toBase64(noteSerialize({ title: name, folder: cleanFolder(folder.value), date: date.value || todayLocal(), time: time.value, body: fixed })),
        branch: settings.branch,
        sha: current ? current.sha : undefined
      });

      const entry = { id: id, sha: result.content.sha, title: name, folder: cleanFolder(folder.value), date: date.value || todayLocal(), time: time.value, body: fixed };
      const at = editorNotes.findIndex(function (note) { return note.id === id; });

      if (at === -1) {
        editorNotes.unshift(entry);
      } else {
        editorNotes[at] = entry;
      }

      editorNotes.sort(function (a, b) { return entryStamp(b) < entryStamp(a) ? -1 : entryStamp(b) > entryStamp(a) ? 1 : 0; });
      current = { id: id, sha: entry.sha };
      slug.value = id;
      slug.disabled = true;
      dirty = false;
      showLink();
      drawList();
      renderPreview();
      env.notesChanged();
      say("Saved. The link works in about a minute.");
      syncNotesIndex().catch(function () { say("Saved, but the index could not be updated. Press Rebuild index.", true); });
    } catch (error) {
      say("Couldn't save: " + error.message, true);
    } finally {
      saveButton.disabled = false;
    }
  }

  async function remove() {
    if (!current || !confirm("Delete this note? Its link stops working.")) {
      return;
    }

    const settings = notesSettings();

    try {
      await githubRequest(settings, "DELETE", "n/" + current.id + ".md", { message: "Note: delete " + current.id, sha: current.sha, branch: settings.branch });
      editorNotes = editorNotes.filter(function (note) { return note.id !== current.id; });
      dirty = false;
      current = null;
      env.notesChanged();
      blank();
      say("Deleted.");
      syncNotesIndex().catch(function () { say("Deleted, but the index could not be updated. Press Rebuild index.", true); });
    } catch (error) {
      say("Couldn't delete: " + error.message, true);
    }
  }

  // A link to a note that doesn't exist yet: make an empty note with that title, and point the link at it.
  async function createStub(name) {
    const settings = notesSettings();
    const id = noteRandomId();
    const day = todayLocal();

    say("Creating " + name + "…");

    try {
      const result = await githubRequest(settings, "PUT", "n/" + id + ".md", {
        message: "Note: " + name,
        content: toBase64(noteSerialize({ title: name, date: day, time: "", body: "" })),
        branch: settings.branch
      });

      editorNotes.unshift({ id: id, sha: result.content.sha, title: name, folder: "", date: day, time: "", body: "" });

      const fixed = normalizeNoteLinks(body.value);

      if (fixed !== body.value) {
        body.value = fixed;
        dirty = true;
      }

      drawList();
      renderPreview();
      env.notesChanged();
      say("Created. Open it from the list to write in it.");
    } catch (error) {
      say("Couldn't create it: " + error.message, true);
    }
  }

  /* ---------- Pictures ---------- */

  async function uploadPictures(files) {
    const pictures = Array.prototype.slice.call(files).filter(function (file) { return /^image\//.test(file.type); });
    const settings = notesSettings();

    if (!pictures.length) {
      say("That isn't a picture.", true);
      return;
    }

    if (!githubReady(settings)) {
      document.getElementById("e-settings").open = true;
      say("Fill in the publishing settings below first.", true);
      return;
    }

    for (let i = 0; i < pictures.length; i++) {
      say("Uploading " + (i + 1) + " of " + pictures.length + "…");

      try {
        const file = pictures[i];
        const name = Date.now().toString(36) + "-" + file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
        const data = await new Promise(function (resolve, reject) {
          const reader = new FileReader();

          reader.onload = function () { resolve(String(reader.result).split(",")[1]); };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        await githubRequest(settings, "PUT", "img/" + name, { message: "Note picture: " + name, content: data, branch: settings.branch });

        const address = notesAddress() + "img/" + name;

        uploaded[address] = URL.createObjectURL(file);
        block(address);
      } catch (error) {
        say("Couldn't upload: " + error.message, true);
        return;
      }
    }

    say("Added. Save the note, and the pictures show a minute later.");
  }

  /* ---------- Formatting buttons ---------- */

  function wrap(before, after, placeholder) {
    const start = body.selectionStart;
    const end = body.selectionEnd;
    const chosen = body.value.slice(start, end) || placeholder;

    boxReplace(body, start, end, before + chosen + after);
    body.setSelectionRange(start + before.length, start + before.length + chosen.length);
  }

  // Adds or removes a mark at the front of each selected line.
  function lines(toggle) {
    const value = body.value;
    const start = value.lastIndexOf("\n", body.selectionStart - 1) + 1;
    let end = value.indexOf("\n", body.selectionEnd);

    if (end === -1) {
      end = value.length;
    }

    let number = 0;
    const out = value.slice(start, end).split("\n").map(function (line) { number += 1; return toggle(line, number); }).join("\n");

    boxReplace(body, start, end, out);
    body.setSelectionRange(start, start + out.length);
  }

  function block(text) {
    boxReplace(body, body.selectionStart, body.selectionEnd, "\n\n" + text + "\n\n");
  }

  const suggest = attachNoteSuggest(body, { create: true, exclude: function () { return current ? current.id : ""; }, posts: env.linkablePosts, choosePost: env.choosePost });
  continueListOnEnter(body);
  obsidianKeys(body, { togglePreview: function () { $("n-preview-toggle").click(); } });

  const actions = {
    h: function () { lines(function (line) { return /^#{1,4}\s/.test(line) ? line.replace(/^#{1,4}\s/, "") : "## " + line; }); },
    bold: function () { wrap("**", "**", "bold text"); },
    italic: function () { wrap("*", "*", "italic text"); },
    strike: function () { wrap("~~", "~~", "crossed out"); },
    mark: function () { wrap("==", "==", "highlighted"); },
    code: function () { wrap("`", "`", "code"); },
    wiki: function () {
      const start = body.selectionStart;
      const end = body.selectionEnd;
      const chosen = body.value.slice(start, end);

      boxReplace(body, start, end, "[[" + chosen);
      body.setSelectionRange(start + 2 + chosen.length, start + 2 + chosen.length);
      suggest.show();
    },
    link: function () {
      const url = prompt("Paste the link:");

      if (url) {
        wrap("[", "](" + url.trim() + ")", "link text");
      }
    },
    quote: function () { lines(function (line) { return /^>\s?/.test(line) ? line.replace(/^>\s?/, "") : "> " + line; }); },
    ul: function () { lines(function (line) { return /^[-*]\s/.test(line) ? line.replace(/^[-*]\s/, "") : "- " + line; }); },
    ol: function () { lines(function (line, n) { return /^\d+\.\s/.test(line) ? line.replace(/^\d+\.\s/, "") : n + ". " + line; }); },
    task: function () { lines(function (line) { return /^- \[[ xX]\]\s/.test(line) ? line.replace(/^- \[[ xX]\]\s/, "") : "- [ ] " + line; }); },
    codeblock: function () {
      const chosen = body.value.slice(body.selectionStart, body.selectionEnd);
      const language = chosen ? "" : (prompt("Language (optional, like js, python or bash):") || "").replace(/[^\w+#.-]/g, "");

      block("```" + language + "\n" + (chosen || "your code here") + "\n```");
    },
    table: function () { block("| Name | Detail |\n| --- | --- |\n| First | Something |\n| Second | Something else |"); },
    hr: function () { block("---"); },
    image: function () {
      const url = prompt("Paste the image link:");

      if (!url) {
        return;
      }

      const caption = (prompt("Caption (optional):") || "").replace(/[\[\]]/g, "");

      block(caption ? "![" + caption + "](" + url.trim() + ")" : url.trim());
    },
    video: function () {
      const url = prompt("Paste the YouTube link:");

      if (!url) {
        return;
      }

      if (!youtubeId(url)) {
        alert("That doesn't look like a YouTube link.");
        return;
      }

      block(url.trim());
    },
    upload: function () { $("n-pick").click(); }
  };

  $("n-tools").addEventListener("click", function (event) {
    const button = event.target.closest("[data-act]");

    if (button && actions[button.dataset.act]) {
      actions[button.dataset.act]();
    }
  });

  $("n-pick").addEventListener("change", function () { uploadPictures(this.files); this.value = ""; });

  body.addEventListener("paste", function (event) {
    const files = event.clipboardData ? Array.prototype.slice.call(event.clipboardData.files).filter(function (file) { return /^image\//.test(file.type); }) : [];

    if (files.length) {
      event.preventDefault();
      uploadPictures(files);
    }
  });

  body.addEventListener("dragover", function (event) {
    if (event.dataTransfer && Array.prototype.indexOf.call(event.dataTransfer.types, "Files") !== -1) {
      event.preventDefault();
    }
  });

  body.addEventListener("drop", function (event) {
    if (event.dataTransfer && event.dataTransfer.files.length) {
      event.preventDefault();
      uploadPictures(event.dataTransfer.files);
    }
  });

  body.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      const map = { b: "bold", i: "italic", k: "link" };

      if (map[key]) {
        event.preventDefault();
        actions[map[key]]();
      }
    }
  });

  document.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && !$("pane-notes").hidden) {
      event.preventDefault();
      save();
    }
  });

  /* ---------- Wiring ---------- */

  [title, date, time, body, slug, folder].forEach(function (field) { field.addEventListener("input", changed); });
  saveButton.addEventListener("click", save);
  $("n-delete").addEventListener("click", remove);
  $("n-new").addEventListener("click", blank);
  $("n-filter").addEventListener("input", drawList);

  // The writing at the top of the notes index (index.md in the notes repository).
  let indexLoaded = false;

  async function loadIndexText() {
    const settings = notesSettings();

    if (indexLoaded || !githubReady(settings)) { return; }

    try {
      const file = await githubRequest(settings, "GET", "index.md");

      $("n-index").value = file && file.content ? fromBase64(file.content) : "";
      indexLoaded = true;
    } catch (error) { /* shown when saving */ }
  }

  function indexSay(text, bad) {
    const line = $("n-index-status");

    line.textContent = text;
    line.classList.toggle("is-error", Boolean(bad));
  }

  $("n-index-save").addEventListener("click", async function () {
    const settings = notesSettings();

    if (!githubReady(settings)) { indexSay("Fill in the publishing settings first.", true); return; }

    indexSay("Saving…");

    try {
      await putFile(settings, "index.md", $("n-index").value.replace(/\s+$/, "") + "\n", "Notes index text");
      await syncNotesIndex();
      indexSay("Saved. It shows on the index in about a minute.");
    } catch (error) { indexSay("Couldn't save: " + error.message, true); }
  });

  $("n-index-rebuild").addEventListener("click", async function () {
    indexSay("Rebuilding…");

    try {
      await syncNotesIndex();
      indexSay("Index rebuilt.");
    } catch (error) { indexSay("Couldn't rebuild: " + error.message, true); }
  });
  $("n-copy").addEventListener("click", function () {
    if (current) {
      copyToClipboard(notesAddress() + current.id).then(function (ok) { say(ok ? "Link copied." : "Press Ctrl+C to copy: " + notesAddress() + current.id, !ok); });
    }
  });

  $("n-preview-toggle").addEventListener("click", function () {
    const off = split.classList.toggle("no-preview");

    this.textContent = off ? "Show preview" : "Hide preview";

    try { localStorage.setItem("notesPreviewOff", off ? "1" : ""); } catch (error) {}

    renderPreview();
  });

  try {
    if (localStorage.getItem("notesPreviewOff")) {
      split.classList.add("no-preview");
      $("n-preview-toggle").textContent = "Show preview";
    }
  } catch (error) {}

  window.onbeforeunload = function (event) {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  };

  return {
    // Called when the Notes side is opened: loads the notes from GitHub.
    open: async function () {
      if (!editorNotesLoaded) {
        say("Loading notes…");

        try {
          await fetchNotes();
          env.notesChanged();
          say("");
        } catch (error) {
          say("Couldn't load notes: " + error.message, true);
        }
      }

      drawList();
      loadIndexText();

      if (!current && !title.value && !body.value) {
        blank();
      } else {
        renderPreview();
      }
    },
    openId: function (id) {
      const note = editorNotes.filter(function (item) { return item.id === id; })[0];

      if (note) {
        openNote(note);
      }
    },
    refresh: function () { drawList(); renderPreview(); }
  };
}



/* ==========================================================================
   Graph: every post and note as a dot, with a line for each link between them.
   Private to the editor. Drag a dot, drag the background to move, scroll to zoom, click to open.
   ========================================================================== */

function buildGraphData(posts, notes) {
  const nodes = [];
  const byKey = {};
  const edges = [];
  const seen = {};

  posts.forEach(function (post, index) {
    if (isUsed(post)) {
      const node = { key: "p" + index, kind: "post", label: post.title.trim() || "Untitled", ref: index, body: post.body || "", slug: post.slug || "" };

      nodes.push(node);
      byKey[node.key] = node;
    }
  });

  notes.forEach(function (note) {
    const node = { key: "n" + note.id, kind: "note", label: note.title, ref: note.id, body: note.body || "", slug: "" };

    nodes.push(node);
    byKey[node.key] = node;
  });

  function connect(a, b) {
    const id = a < b ? a + "|" + b : b + "|" + a;

    if (a !== b && byKey[a] && byKey[b] && !seen[id]) {
      seen[id] = true;
      edges.push({ a: byKey[a], b: byKey[b] });
    }
  }

  nodes.forEach(function (node) {
    noteTargets(node.body).forEach(function (target) {
      if (/^post:/i.test(target)) {
        const slug = target.slice(5);
        const other = nodes.filter(function (item) { return item.kind === "post" && item.slug === slug; })[0];

        if (other) {
          connect(node.key, other.key);
        }

        return;
      }

      const found = noteResolve(target);

      if (found) {
        connect(node.key, "n" + found.id);
      }
    });

    if (node.kind === "post") {
      const pattern = /posts\/([a-z0-9-]+)\.html/gi;
      let match;

      while ((match = pattern.exec(node.body))) {
        const other = nodes.filter(function (item) { return item.kind === "post" && item.slug === match[1]; })[0];

        if (other) {
          connect(node.key, other.key);
        }
      }
    }
  });

  edges.forEach(function (edge) {
    edge.a.degree = (edge.a.degree || 0) + 1;
    edge.b.degree = (edge.b.degree || 0) + 1;
  });

  nodes.forEach(function (node) { node.degree = node.degree || 0; });

  return { nodes: nodes, edges: edges };
}

function renderEditor() {
  // Lets the editor be installed on a phone ("Add to Home Screen") and open like an app.
  if (!document.querySelector('link[rel="manifest"]')) {
    document.head.insertAdjacentHTML("beforeend",
      '<link rel="manifest" href="' + siteRoot + 'manifest.webmanifest">' +
      '<link rel="apple-touch-icon" href="' + siteRoot + 'apple-touch-icon.png">' +
      '<meta name="mobile-web-app-capable" content="yes">' +
      '<meta name="apple-mobile-web-app-capable" content="yes">' +
      '<meta name="apple-mobile-web-app-title" content="writer">' +
      '<meta name="theme-color" content="#fcfcfb">');
  }

  const github = loadGithub();

  show(`
    <section class="editor">
      <div class="ed-head">
        <h1>Editor</h1>
        <div class="ed-tabs" role="tablist">
          <button type="button" class="is-on" data-tab="write" role="tab">Write</button>
          <button type="button" data-tab="graph" role="tab">Graph</button>
          <button type="button" data-tab="stats" role="tab">Analytics</button>
          ${editorLoginConfig() ? '<button type="button" id="e-logout" class="ghost">Log out</button>' : ""}
        </div>
      </div>

      <div class="ed-layout">
        <aside class="ed-list">
          <a class="ed-back" href="${pageUrl("#/")}">&larr; Back to the site</a>
          <div class="ed-mode" role="tablist">
            <button type="button" class="is-on" data-mode="posts" role="tab">Posts</button>
            <button type="button" data-mode="notes" role="tab">Notes</button>
          </div>
          <div id="side-posts">
            <button type="button" id="e-new" class="primary">+ New post</button>
            <ul id="e-list" class="ed-posts"></ul>
            <select id="e-select" hidden></select>
          </div>
          <div id="side-notes" hidden>
            <button type="button" id="n-new" class="primary">+ New note</button>
            <input id="n-filter" class="ed-filter" type="search" placeholder="Search notes" autocomplete="off">
            <div id="n-list" class="ed-notes"></div>
            <details class="ed-details" id="n-index-box">
              <summary>Index page text</summary>
              <p class="hint">The writing at the top of notes.jeffnet.blog. Under it come your folders and the notes in them.</p>
              <textarea id="n-index" rows="7"></textarea>
              <button type="button" id="n-index-save">Save index text</button>
              <button type="button" id="n-index-rebuild">Rebuild index</button>
              <p class="slug-hint" id="n-index-status"></p>
            </details>
            <div id="n-panels"></div>
          </div>
        </aside>

        <div class="ed-main">
      <div class="ed-pane" id="pane-write">
      <p class="hint">Write a post, then press <strong>Publish</strong> to put it on your site, or <strong>Download zip</strong> to upload it yourself. Your work is kept in this browser as you type. Use one browser for writing.</p>

      <div class="editor-form">
          <label class="ed-title">Title <input id="e-title" type="text"></label>
          <p class="slug-hint" id="e-slug"></p>
          <details class="ed-details">
          <summary>Post details: category, tags, date, cover image, summary, draft</summary>
          <div class="ed-fields">
          <label>Category <select id="e-category"></select></label>
          <label>Tags (separated by commas) <input id="e-tags" type="text" autocomplete="off"></label>
          <div class="tag-picker" id="e-tag-picker" aria-label="Your tags. Click one to add or remove it."></div>
          <div class="field-row">
            <label>Date <input id="e-date" type="date"></label>
            <label>Time (optional) <input id="e-time" type="time"></label>
          </div>
          <label>Cover image link (optional) <input id="e-cover" type="url" placeholder="https://"></label>
          <div class="upload-row"><button type="button" id="e-cover-upload">Upload a picture instead</button></div>
          <label>Short summary (optional) <input id="e-excerpt" type="text"></label>
          <label class="check"><input id="e-draft" type="checkbox"> Keep as a draft (not published)</label>
          </div>
          </details>

          <div class="editor-grid">
          <div class="ed-write">
          <p class="field-label">Post</p>
          <div class="toolbar" role="toolbar" aria-label="Formatting">
            <button type="button" data-action="image">Image</button>
            <button type="button" data-action="upload">Upload image</button>
            <button type="button" data-action="video">Video</button>
            <button type="button" data-action="link">Link</button>
            <button type="button" data-action="heading">Heading</button>
            <button type="button" data-action="quote">Quote</button>
            <button type="button" data-action="bold">Bold</button>
            <button type="button" data-action="mark">Mark</button>
            <button type="button" data-action="task">Tasks</button>
            <button type="button" data-action="wiki">[[ ]]</button>
            <button type="button" data-action="code">Code</button>
            <button type="button" data-action="table">Table</button>
          </div>
          <textarea id="e-body" rows="18" placeholder="Start writing here. Paste an image link on its own line to add a photo, or drop or paste a picture to upload it."></textarea>
          <input id="e-pick" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" multiple style="display:none">
          </div>

          <div class="editor-preview">
            <p class="field-label">Preview</p>
            <div id="e-preview" class="preview"></div>
          </div>
          </div>
      </div>

      <div class="editor-footer">
        <button type="button" id="e-publish" class="primary">Publish</button>
        <button type="button" id="e-rebuild">Rebuild all pages</button>
        <button type="button" id="e-download">Download zip</button>
        <button type="button" id="e-reset">Discard changes</button>
        <button type="button" id="e-delete">Delete post</button>
        <span id="e-status" class="status" role="status"></span>
        <span id="e-autosave" class="status" role="status"></span>
      </div>


      </div>

      <div class="ed-pane" id="pane-notes" hidden>
      <p class="hint">Notes are shared only by their link. Link notes together with <strong>[[</strong>, and link a word in a post to a note the same way. Saving a note puts it straight on GitHub.</p>
      <div class="editor-form note-form">
        <label class="ed-title">Title <input id="n-title" type="text"></label>
        <details class="ed-details">
          <summary>Note details: date, time, link name</summary>
          <div class="ed-fields">
            <label>Date <input id="n-date" type="date"></label>
            <label>Time <input id="n-time" type="time"></label>
            <label>Link name (optional, set once) <input id="n-slug" type="text" autocomplete="off" placeholder="random if empty"></label>
          </div>
          <label class="ed-folder">Folder (shows on the notes index; leave empty to keep this note unlisted) <input id="n-folder" type="text" list="n-folders" autocomplete="off" placeholder="e.g. Cameras"></label>
          <datalist id="n-folders"></datalist>
        </details>
        <p class="slug-hint" id="n-address"></p>
        <div class="editor-grid" id="n-split">
          <div class="ed-write">
            <p class="field-label">Note</p>
            <div class="toolbar" id="n-tools" role="toolbar" aria-label="Formatting">
              <button type="button" data-act="bold">Bold</button>
              <button type="button" data-act="italic">Italic</button>
              <button type="button" data-act="strike">Strike</button>
              <button type="button" data-act="mark">Mark</button>
              <button type="button" data-act="code">Code</button>
              <button type="button" data-act="codeblock">Code block</button>
              <button type="button" data-act="link">Link</button>
              <button type="button" data-act="wiki">[[ ]]</button>
              <button type="button" data-act="h">Heading</button>
              <button type="button" data-act="quote">Quote</button>
              <button type="button" data-act="ul">List</button>
              <button type="button" data-act="ol">1. List</button>
              <button type="button" data-act="task">Tasks</button>
              <button type="button" data-act="table">Table</button>
              <button type="button" data-act="hr">Divider</button>
              <button type="button" data-act="image">Image</button>
              <button type="button" data-act="upload">Upload image</button>
              <button type="button" data-act="video">Video</button>
            </div>
            <textarea id="n-body" rows="18" placeholder="Write here. Type [[ to link another note."></textarea>
            <input id="n-pick" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" multiple style="display:none">
          </div>
          <div class="editor-preview">
            <p class="field-label">Preview</p>
            <div id="n-preview" class="preview"></div>
          </div>
        </div>
      </div>
      <div class="editor-footer">
        <button type="button" id="n-save" class="primary">Save note</button>
        <button type="button" id="n-copy" hidden>Copy link</button>
        <button type="button" id="n-preview-toggle">Hide preview</button>
        <button type="button" id="n-delete" hidden>Delete note</button>
        <span id="n-status" class="status" role="status"></span>
        <span id="n-count" class="status"></span>
      </div>
      </div>

      <div id="settings-wrap">
      <details class="settings" id="e-theme-box">
        <summary>Theme for this post</summary>
        <p class="note">This changes only the post you have open: its colours and fonts. Posts you don't change keep the default look. It's saved with the post, so press Publish on the post to put it on the live page. The preview on the right shows it.</p>
        <div class="settings-grid">
          <label>Colours <select id="t-preset"></select></label>
          <label>Font <select id="t-font">
            <option value="auto">Match the colours</option>
            <option value="serif">Serif (default)</option>
            <option value="georgia">Georgia</option>
            <option value="sans">Sans-serif</option>
            <option value="mono">Monospace</option>
            <option value="special">Special Elite (typewriter)</option>
          </select></label>
          <label>Layout <select id="t-layout">
            <option value="">Standard</option>
            <option value="doc">Project page (contents bar, accent headings, tables)</option>
          </select></label>
          <label>Heading font <select id="t-heading">
            <option value="">Same as the text</option>
            <option value="distressed">Rubik Distressed (ink-bled)</option>
            <option value="dirt">Rubik Dirt (rough)</option>
            <option value="wet">Rubik Wet Paint (dripping)</option>
            <option value="plain">Rubik (clean sans)</option>
          </select></label>
        </div>
        <div id="t-swatches" class="theme-swatches"></div>
        <p class="note">Make your own: click a colour box for the colour wheel, or type a hex code (like #ffd6e0). Then press Save as new theme and it joins the Colours list.</p>
        <div class="theme-wheels">
          <div class="wheel"><span>Page colour (light)</span><input type="color" id="t-lbg"><input type="text" class="hex" id="t-lbg-hex" maxlength="7" spellcheck="false"></div>
          <div class="wheel"><span>Text colour (light)</span><input type="color" id="t-ltx"><input type="text" class="hex" id="t-ltx-hex" maxlength="7" spellcheck="false"></div>
          <div class="wheel"><span>Page colour (dark)</span><input type="color" id="t-dbg"><input type="text" class="hex" id="t-dbg-hex" maxlength="7" spellcheck="false"></div>
          <div class="wheel"><span>Text colour (dark)</span><input type="color" id="t-dtx"><input type="text" class="hex" id="t-dtx-hex" maxlength="7" spellcheck="false"></div>
        </div>
        <button type="button" id="t-save-new">Save as new theme</button>
        <button type="button" id="t-delete" hidden>Delete this theme</button>
        <button type="button" id="t-reset">Use the default look</button>
        <span id="t-status" class="status" role="status"></span>
      </details>

      <details class="settings" id="e-settings">
        <summary>Publishing settings</summary>

        <p class="note">Needed once, for the Publish button. Your site's files must be in a GitHub repository. The token is stored only in this browser, so don't enter it on a shared computer. Use a fine-grained token limited to this one repository, with Contents set to read and write.</p>

        <div class="settings-grid">
          <label>GitHub username <input id="g-owner" type="text" autocomplete="off"></label>
          <label>Repository name <input id="g-repo" type="text" autocomplete="off"></label>
          <label>Branch <input id="g-branch" type="text" placeholder="main" autocomplete="off"></label>
          <label>Folder in the repository (empty if the site is at the top) <input id="g-folder" type="text" autocomplete="off"></label>
        </div>

        <label>Access token <input id="g-token" type="password" autocomplete="off"></label>

        <label class="check"><input id="g-backup" type="checkbox"> Back up my drafts to GitHub by themselves (as drafts.json, a few seconds after you stop typing)</label>
        <p class="note">Your site's repository is public, so a backed-up draft can be read by anyone who knows its address. Turn this off for anything private. Drafts are always kept in this browser either way.</p>

        <button type="button" id="g-save">Save settings</button>
        <button type="button" id="g-forget">Forget settings</button>
        <span id="g-status" class="status" role="status"></span>
      </details>
      </div>

      <div class="ed-pane" id="pane-graph" hidden>
        <div class="graph-bar">
          <input id="g-search" type="search" placeholder="Find a post or note" autocomplete="off">
          <label class="check"><input id="g-loose" type="checkbox" checked> Show ones with no links</label>
          <button type="button" id="g-fit">Fit to screen</button>
          <span class="graph-legend"><i class="dot-post"></i> post <i class="dot-note"></i> note</span>
          <span id="g-info" class="status"></span>
        </div>
        <canvas id="g-canvas" class="graph-canvas"></canvas>
        <p class="hint">Scroll to zoom, drag the background to move, drag a dot to pull it, click a dot to open it.</p>
      </div>

      <div class="ed-pane" id="pane-stats" hidden>
        <div id="e-stats"></div>
      </div>
        </div>
      </div>
    </section>
  `, "wide");

  const select = document.getElementById("e-select");
  const title = document.getElementById("e-title");
  const slugHint = document.getElementById("e-slug");
  const date = document.getElementById("e-date");
  const time = document.getElementById("e-time");
  const cover = document.getElementById("e-cover");
  const excerpt = document.getElementById("e-excerpt");
  const tags = document.getElementById("e-tags");
  const tagPicker = document.getElementById("e-tag-picker");
  const categorySelect = document.getElementById("e-category");

  categorySelect.innerHTML = '<option value="">None</option>' + categoryList().map(function (item) {
    return '<option value="' + escapeHtml(item.slug) + '">' + escapeHtml(item.title) + "</option>";
  }).join("");
  const draftBox = document.getElementById("e-draft");
  const body = document.getElementById("e-body");
  const preview = document.getElementById("e-preview");
  const status = document.getElementById("e-status");
  const publishButton = document.getElementById("e-publish");

  const autosave = document.getElementById("e-autosave");

  let state = loadState();
  let current = 0;
  let editorMode = "posts";
  let themePanel = null;
  let notesPane = null;

  function saveState() {
    writeStorage(STATE_KEY, state);
  }

  function clock() {
    return new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  }

  function noteAutosave(text) {
    autosave.textContent = text;
  }

  // Drafts: every post that is a draft or has changes that aren't published yet.
  function draftPosts() {
    return state.posts.filter(function (post) {
      return isUsed(post) && (post.draft || post.dirty);
    });
  }

  function backupOn() {
    const settings = loadGithub();

    return githubReady(settings) && settings.backup;
  }

  let backupTimer = null;
  let backupRunning = false;

  async function backupDrafts() {
    const settings = loadGithub();

    if (!githubReady(settings) || !settings.backup) {
      return;
    }

    if (backupRunning) {
      scheduleBackup(5000);
      return;
    }

    backupRunning = true;
    noteAutosave("Backing up drafts…");

    try {
      const folder = settings.folder.replace(/^\/+|\/+$/g, "");
      const text = JSON.stringify({ posts: draftPosts() }, null, 2) + "\n";

      await putFile(settings, (folder ? folder + "/" : "") + "drafts.json", text, "Save drafts");
      noteAutosave("Drafts backed up to GitHub, " + clock() + ".");
    } catch (error) {
      noteAutosave("Saved in this browser. Couldn't back up to GitHub: " + error.message);
    } finally {
      backupRunning = false;
    }
  }

  // Waits until you stop typing, so GitHub isn't sent a new version on every key.
  function scheduleBackup(delay) {
    clearTimeout(backupTimer);

    if (backupOn()) {
      backupTimer = setTimeout(backupDrafts, delay || 15000);
    }
  }

  // Leaving the tab or the page sends any waiting draft at once.
  editorBackupNow = function () {
    if (backupTimer) {
      clearTimeout(backupTimer);
      backupTimer = null;
      backupDrafts();
    }
  };

  // Brings back drafts saved from another browser or device, or from before this browser was cleared.
  async function restoreDrafts() {
    const settings = loadGithub();

    if (!githubReady(settings) || !settings.backup) {
      return;
    }

    const folder = settings.folder.replace(/^\/+|\/+$/g, "");
    const file = await githubRequest(settings, "GET", (folder ? folder + "/" : "") + "drafts.json");

    if (!file || !file.content) {
      return;
    }

    let remote = [];

    try {
      remote = JSON.parse(fromBase64(file.content)).posts || [];
    } catch (error) {
      return;
    }

    const wanted = state.posts[current] ? state.posts[current].uid : "";
    let restored = 0;

    remote.forEach(function (post) {
      if (!post || !post.uid || typeof post.body !== "string") {
        return;
      }

      const local = state.posts.filter(function (item) { return item.uid === post.uid; })[0];

      if (!local) {
        state.posts.unshift(Object.assign({}, post));
        restored += 1;
      } else if ((post.edited || "") > (local.edited || "")) {
        Object.assign(local, post);
        restored += 1;
      }
    });

    if (restored === 0) {
      return;
    }

    // A restored blank post shouldn't leave the editor showing nothing.
    current = Math.max(0, state.posts.findIndex(function (item) { return item.uid === wanted; }));

    saveState();
    fillSelect();
    loadFields();
    noteAutosave("Brought back " + restored + (restored === 1 ? " draft" : " drafts") + " from GitHub.");
  }

  function fillSelect() {
    select.innerHTML = state.posts
      .map(function (post, index) {
        return '<option value="' + index + '">' + escapeHtml(postLabel(post)) + "</option>";
      })
      .join("");

    select.value = String(current);
    drawPostList();
  }

  // The list of posts on the left. Click one to open it.
  function drawPostList() {
    const list = document.getElementById("e-list");

    list.innerHTML = state.posts.map(function (post, index) {
      // An empty post is only a blank page to write on. It joins the list once it has something in it.
      if (!isUsed(post) && !post.draft && index !== -1) { return ""; }

      const note = post.draft ? "Draft" : isScheduled(post) ? "Scheduled" : isUsed(post) ? "" : "New";
      const meta = [post.date ? formatDate(post.date) : "", note].filter(Boolean).join(" · ");

      return '<li><button type="button" class="ed-post' + (index === current ? " is-current" : "") + '" data-index="' + index + '">' +
        '<span class="ed-post-title">' + escapeHtml(post.title.trim() || "Untitled") + "</span>" +
        '<span class="ed-post-meta">' + escapeHtml(meta) + "</span></button></li>";
    }).join("");
  }

  // Pictures just uploaded show from this browser at once, because the site needs a minute to have them.
  const uploaded = {};

  function showPreview() {
    let html = articleHtml(state.posts[current]);

    Object.keys(uploaded).forEach(function (address) {
      html = html.split(escapeHtml(address)).join(uploaded[address]);
    });

    preview.innerHTML = html;
  }

  const picker = document.getElementById("e-pick");
  let pickTarget = "body";

  async function uploadPictures(files, target) {
    const pictures = Array.prototype.slice.call(files).filter(function (file) {
      return /^image\//.test(file.type);
    });

    if (pictures.length === 0) {
      status.textContent = "That isn't a picture.";
      return;
    }

    const settings = loadGithub();

    if (!githubReady(settings)) {
      document.getElementById("e-settings").open = true;
      status.textContent = "Fill in the publishing settings below first. Pictures are sent to your GitHub.";
      return;
    }

    const wanted = target === "cover" ? pictures.slice(0, 1) : pictures;
    let sent = 0;

    for (let i = 0; i < wanted.length; i++) {
      status.textContent = "Uploading " + (i + 1) + " of " + wanted.length + "…";

      try {
        const result = await uploadImage(settings, wanted[i]);

        uploaded[result.url] = result.local;

        if (target === "cover") {
          cover.value = result.url;
        } else {
          // The caption is also the picture's description for screen readers and Google Images.
          const caption = (prompt("Caption for " + (wanted[i].name || "this picture") + " (also its description for screen readers and Google. Optional):") || "").replace(/[\[\]]/g, "").trim();

          insertText(body, "\n\n![" + caption + "](" + result.url + ")\n\n");
        }

        sent += 1;
      } catch (error) {
        status.textContent = "Couldn't upload " + (wanted[i].name || "the picture") + ": " + error.message;
        break;
      }
    }

    if (sent > 0) {
      readFields();
      status.textContent = "Uploaded " + sent + (sent === 1 ? " picture" : " pictures") + ". It is on your site in about a minute.";
    }
  }

  function showAddress() {
    const post = state.posts[current];
    const slug = post.slug || slugify(post.title) || "post";

    slugHint.textContent = "Page address: posts/" + slug + ".html";
  }

  // Every tag already used in a post (published or in the editor), so you can click one
  // instead of typing it. Type a new name in the box to add a new tag.
  function knownTags() {
    const found = {};
    const all = (typeof posts === "undefined" ? [] : posts).concat(state.posts || []);

    all.forEach(function (item) {
      tagList(item).forEach(function (name) { found[name] = true; });
    });

    return Object.keys(found).sort();
  }

  function drawTagPicker() {
    const chosen = tagList({ tags: tags.value });

    tagPicker.innerHTML = knownTags().map(function (name) {
      const on = chosen.indexOf(name) !== -1;

      return '<button type="button" class="tag-chip' + (on ? " is-on" : "") + '" data-tag="' + escapeHtml(name) + '" aria-pressed="' + on + '">' + escapeHtml(name) + "</button>";
    }).join("");
  }

  tagPicker.addEventListener("click", function (event) {
    const chip = event.target.closest(".tag-chip");

    if (!chip) {
      return;
    }

    const name = chip.dataset.tag;
    const chosen = tagList({ tags: tags.value });
    const at = chosen.indexOf(name);

    if (at === -1) {
      chosen.push(name);
    } else {
      chosen.splice(at, 1);
    }

    tags.value = chosen.join(", ");
    readFields();
  });

  // Puts the chosen post into the form.
  function loadFields() {
    const post = state.posts[current];

    title.value = post.title;
    date.value = post.date;
    time.value = post.time || "";
    cover.value = post.cover;
    excerpt.value = post.excerpt;
    tags.value = post.tags || "";
    drawTagPicker();
    categorySelect.value = post.category || "";
    draftBox.checked = Boolean(post.draft);
    body.value = post.body;

    if (themePanel) { themePanel.load(post); }

    showPreview();
    showAddress();
  }

  // Copies what you typed into the chosen post and saves it.
  function readFields() {
    const post = state.posts[current];

    post.title = title.value.trim();
    post.date = date.value;
    post.time = time.value;
    post.cover = cover.value.trim();
    post.excerpt = excerpt.value.trim();
    post.tags = tags.value.trim();
    drawTagPicker();
    post.category = categorySelect.value;
    post.draft = draftBox.checked;
    post.body = body.value;
    post.dirty = true;
    post.edited = new Date().toISOString();

    select.options[current].textContent = postLabel(post);
    drawPostList();

    saveState();
    showPreview();
    showAddress();

    status.textContent = "";
    noteAutosave("Saved in this browser, " + clock() + (backupOn() ? ". Backing up soon…" : "."));
    scheduleBackup();
  }

  function runAction(action) {
    const selected = body.value.slice(body.selectionStart, body.selectionEnd);

    if (action === "image") {
      const url = prompt("Paste the image link:");

      if (!url) {
        return;
      }

      const caption = (prompt("Caption (optional):") || "").replace(/[\[\]]/g, "");

      insertText(body, "\n\n![" + caption + "](" + url.trim() + ")\n\n");
    }

    if (action === "upload") {
      pickTarget = "body";
      picker.click();
    }

    if (action === "video") {
      const url = prompt("Paste the YouTube link (unlisted videos work too):");

      if (!url) {
        return;
      }

      if (!youtubeId(url)) {
        alert("That doesn't look like a YouTube link.");
        return;
      }

      const caption = (prompt("Caption (optional):") || "").replace(/[\[\]]/g, "");

      insertText(body, "\n\n" + (caption ? "![" + caption + "](" + url.trim() + ")" : url.trim()) + "\n\n");
    }

    if (action === "link") {
      const url = prompt("Paste the link:");

      if (!url) {
        return;
      }

      const label = selected || prompt("Link text:") || url;

      insertText(body, "[" + label + "](" + url.trim() + ")");
    }

    if (action === "heading") {
      insertText(body, "\n\n## ");
    }

    if (action === "quote") {
      insertText(body, "\n\n> ");
    }

    if (action === "bold") {
      insertText(body, "**" + (selected || "bold text") + "**");
    }

    if (action === "code") {
      const language = selected ? "" : (prompt("Language (optional, like js, python or bash):") || "").replace(/[^\w+#.-]/g, "");

      insertText(body, "\n\n```" + language + "\n" + (selected || "your code here") + "\n```\n\n");
    }

    if (action === "table") {
      insertText(body, "\n\n| Name | Detail |\n| --- | --- |\n| First | Something |\n| Second | Something else |\n\n");
    }

    if (action === "mark") {
      insertText(body, "==" + (selected || "highlighted") + "==");
    }

    if (action === "task") {
      insertText(body, "\n\n- [ ] ");
    }

    if (action === "wiki") {
      insertText(body, "[[" + selected);
      postSuggest.show();
    }
  }

  async function publish() {
    const settings = loadGithub();

    if (!githubReady(settings)) {
      document.getElementById("e-settings").open = true;
      status.textContent = "Fill in the publishing settings below first, or use Download zip.";
      return;
    }

    publishButton.disabled = true;

    try {
      if (editorNotesLoaded) {
        state.posts.forEach(function (post) {
          const fixed = normalizeNoteLinks(post.body || "");

          if (fixed !== post.body) {
            post.body = fixed;
            post.dirty = true;
          }
        });

        loadFields();
      }

      assignSlugs(state.posts);
      saveState();
      showAddress();

      await publishToGithub(settings, state, function (message) {
        status.textContent = message;
      });

      state.posts.forEach(function (post) { post.dirty = false; });
      state.deleted = [];
      saveState();

      const waiting = usedPosts(state.posts).filter(isScheduled).length;

      status.textContent = "Published. Your site updates in about a minute." +
        (waiting > 0 ? " " + waiting + (waiting === 1 ? " post is" : " posts are") + " scheduled, and will show on " + (waiting === 1 ? "its" : "their") + " day." : "");
      scheduleBackup(1000);
    } catch (error) {
      status.textContent = "Couldn't publish: " + error.message;
    } finally {
      publishButton.disabled = false;
    }
  }

  function downloadZip() {
    assignSlugs(state.posts);
    saveState();
    showAddress();

    const used = usedPosts(state.posts);

    graphPostList = used;

    const files = [{ name: "posts.js", text: buildPostsFile(used) }].concat(
      used.map(function (post) {
        return { name: "posts/" + post.slug + ".html", text: buildPostPage(post) };
      })
    );

    if (feedUrl()) {
      files.push({ name: "feed.xml", text: buildFeed(used) });
      files.push({ name: "sitemap.xml", text: buildSitemap(used) });
      files.push({ name: "robots.txt", text: buildRobots() });
    }

    downloadBlob("blog-update.zip", buildZip(files));

    status.textContent = "Downloaded. Delete your old posts folder, then unzip this into your site folder and upload.";
  }

  select.addEventListener("change", function () {
    current = Number(select.value);
    loadFields();
    drawPostList();
  });

  document.getElementById("e-list").addEventListener("click", function (event) {
    const row = event.target.closest(".ed-post");

    if (!row) {
      return;
    }

    select.value = row.dataset.index;
    select.dispatchEvent(new Event("change"));
    showEditorTab("write");
  });

  document.getElementById("e-new").addEventListener("click", function () {
    const blank = state.posts.findIndex(function (post) { return !isUsed(post) && !post.slug && !post.draft; });

    if (blank === -1) {
      state.posts.unshift(blankPost());
      current = 0;
    } else {
      current = blank;
    }

    fillSelect();
    loadFields();
    saveState();
    scheduleBackup();

    title.focus();
  });

  document.getElementById("e-delete").addEventListener("click", function () {
    const post = state.posts[current];

    if (!confirm("Delete \"" + postLabel(post) + "\"? It is removed from your site when you publish.")) {
      return;
    }

    if (post.slug) {
      state.deleted.push(post.slug);
    }

    state.posts.splice(current, 1);

    if (state.posts.length === 0) {
      state.posts.push(blankPost());
    }

    current = Math.min(current, state.posts.length - 1);

    fillSelect();
    loadFields();
    saveState();
    scheduleBackup();
  });

  document.querySelector(".editor-form").addEventListener("input", readFields);

  document.querySelector(".toolbar").addEventListener("click", function (event) {
    const action = event.target.dataset.action;

    if (action) {
      runAction(action);
      readFields();
    }
  });

  publishButton.addEventListener("click", publish);

  // Pictures: the Upload image button, dropping a file on the box, or pasting one.
  document.getElementById("e-cover-upload").addEventListener("click", function () {
    pickTarget = "cover";
    picker.click();
  });

  picker.addEventListener("change", function () {
    uploadPictures(picker.files, pickTarget);
    picker.value = "";
  });

  body.addEventListener("dragover", function (event) {
    if (event.dataTransfer && Array.prototype.indexOf.call(event.dataTransfer.types, "Files") !== -1) {
      event.preventDefault();
      body.classList.add("is-drop");
    }
  });

  body.addEventListener("dragleave", function () {
    body.classList.remove("is-drop");
  });

  body.addEventListener("drop", function (event) {
    body.classList.remove("is-drop");

    if (event.dataTransfer && event.dataTransfer.files.length > 0) {
      event.preventDefault();
      uploadPictures(event.dataTransfer.files, "body");
    }
  });

  body.addEventListener("paste", function (event) {
    const files = event.clipboardData ? Array.prototype.slice.call(event.clipboardData.files).filter(function (file) { return /^image\//.test(file.type); }) : [];

    if (files.length > 0) {
      event.preventDefault();
      uploadPictures(files, "body");
    }
  });

  // Sends every post page again, for example after the site's design has changed.
  document.getElementById("e-rebuild").addEventListener("click", function () {
    if (!confirm("Send every post page to your site again? This can take a little while.")) {
      return;
    }

    state.posts.forEach(function (post) { post.dirty = true; });
    saveState();
    publish();
  });
  document.getElementById("e-download").addEventListener("click", downloadZip);

  document.getElementById("e-reset").addEventListener("click", function () {
    if (!confirm("Discard the changes kept in this browser and start again from the posts on your site?")) {
      return;
    }

    removeStorage(STATE_KEY);
    state = freshState();
    current = 0;

    fillSelect();
    loadFields();

    status.textContent = "Changes discarded.";
  });

  // Publishing settings
  const owner = document.getElementById("g-owner");
  const repo = document.getElementById("g-repo");
  const branch = document.getElementById("g-branch");
  const folder = document.getElementById("g-folder");
  const token = document.getElementById("g-token");
  const backupBox = document.getElementById("g-backup");
  const settingsStatus = document.getElementById("g-status");

  owner.value = github.owner;
  repo.value = github.repo;
  branch.value = github.branch;
  folder.value = github.folder;
  token.value = github.token;
  backupBox.checked = github.backup;

  function storeSettings() {
    writeStorage(GITHUB_KEY, {
      owner: owner.value.trim(),
      repo: repo.value.trim(),
      branch: branch.value.trim() || "main",
      folder: folder.value.trim(),
      token: token.value.trim(),
      backup: backupBox.checked
    });
  }

  // The settings are kept as you type, so a token you pasted is never lost, and posts and notes share it.
  document.getElementById("e-settings").addEventListener("input", function () {
    storeSettings();
    settingsStatus.textContent = "Saved in this browser.";
  });

  // Asks the browser not to clear this site's saved data by itself.
  try { if (navigator.storage && navigator.storage.persist) { navigator.storage.persist(); } } catch (error) {}


  // Theme for the open post. It's saved on the post itself and written into its page when you publish.
  (function setupThemePicker() {
    const box = document.getElementById("e-theme-box");
    const presetBox = document.getElementById("t-preset");
    const fontBox = document.getElementById("t-font");
    const headingBox = document.getElementById("t-heading");
    const layoutBox = document.getElementById("t-layout");
    const swatches = document.getElementById("t-swatches");
    const status = document.getElementById("t-status");
    const deleteButton = document.getElementById("t-delete");
    const wheels = { lightBg: "t-lbg", lightText: "t-ltx", darkBg: "t-dbg", darkText: "t-dtx" };
    const pickers = {};
    const hexes = {};
    const LIBRARY_KEY = "site-theme-library";
    let library = [];
    let loading = false;

    Object.keys(wheels).forEach(function (key) {
      pickers[key] = document.getElementById(wheels[key]);
      hexes[key] = document.getElementById(wheels[key] + "-hex");
    });

    function readLibrary() {
      try { return JSON.parse(localStorage.getItem(LIBRARY_KEY) || "[]"); } catch (error) { return []; }
    }

    function writeLibrary() {
      try { localStorage.setItem(LIBRARY_KEY, JSON.stringify(library)); } catch (error) { /* ignore */ }
    }

    library = readLibrary();

    // Your saved themes are also kept in theme.json on the site, so they follow you to other browsers.
    async function syncLibrary() {
      const settings = readStorage(GITHUB_KEY) || {};

      if (!settings.owner || !settings.repo || !settings.token) { return; }

      const folderName = String(settings.folder || "").replace(/^\/+|\/+$/g, "");

      try {
        await putFile(settings, (folderName ? folderName + "/" : "") + "theme.json", JSON.stringify({ saved: library }, null, 2) + "\n", "Update saved themes");
      } catch (error) { /* the list is still kept in this browser */ }
    }

    function colorsNow() {
      const colors = {};

      Object.keys(pickers).forEach(function (key) { colors[key] = pickers[key].value; });

      return colors;
    }

    function setColors(colors) {
      Object.keys(pickers).forEach(function (key) {
        pickers[key].value = colors[key];
        hexes[key].value = colors[key];
      });
    }

    function presetColors(key) {
      const t = SITE_THEMES[key] || SITE_THEMES.default;
      const l = t.light.bg ? t.light : { bg: "#fcfcfb", text: "#222222" };
      const d = t.dark.bg ? t.dark : { bg: "#1b1b1a", text: "#e8e8e5" };

      return { lightBg: l.bg, lightText: l.text, darkBg: d.bg, darkText: d.text };
    }

    function chosen() {
      const value = presetBox.value;
      const theme = { preset: value, font: fontBox.value, heading: headingBox.value, layout: layoutBox.value };

      if (value === "custom" || value.indexOf("saved:") === 0) {
        theme.preset = "custom";
        theme.colors = colorsNow();

        if (value.indexOf("saved:") === 0) { theme.customId = value.slice(6); }
      }

      return theme;
    }

    function isDefault(theme) {
      return theme.preset === "default" && theme.font === "auto" && !theme.heading && !theme.layout;
    }

    function fillList(selected) {
      let html = Object.keys(SITE_THEMES).map(function (key) {
        return '<option value="' + key + '">' + escapeHtml(SITE_THEMES[key].name) + "</option>";
      }).join("");

      if (library.length) {
        html += '<optgroup label="Your themes">' + library.map(function (item) {
          return '<option value="saved:' + escapeHtml(item.id) + '">' + escapeHtml(item.name) + "</option>";
        }).join("") + "</optgroup>";
      }

      if (selected === "custom") { html += '<option value="custom">Unsaved colours</option>'; }

      presetBox.innerHTML = html;
      presetBox.value = selected;
    }

    function paintSwatches() {
      const all = Object.keys(SITE_THEMES).map(function (key) {
        return { key: key, name: SITE_THEMES[key].name, c: presetColors(key) };
      }).concat(library.map(function (item) {
        return { key: "saved:" + item.id, name: item.name, c: item.colors };
      }));

      swatches.innerHTML = all.map(function (t) {
        return '<button type="button" class="theme-swatch' + (presetBox.value === t.key ? " is-on" : "") + '" data-key="' + escapeHtml(t.key) + '" title="' + escapeHtml(t.name) + '">' +
          '<i style="background:' + t.c.lightBg + ";color:" + t.c.lightText + '">Aa</i><i style="background:' + t.c.darkBg + ";color:" + t.c.darkText + '">Aa</i></button>';
      }).join("");
    }

    function updateButtons() {
      deleteButton.hidden = presetBox.value.indexOf("saved:") !== 0;
    }

    // Shows the theme in the preview, and keeps it on the open post.
    function apply(message) {
      const theme = chosen();

      applySiteTheme(theme, "#e-preview");
      paintSwatches();
      updateButtons();

      if (loading) { return; }

      const post = state.posts[current];

      post.theme = isDefault(theme) ? null : theme;
      post.dirty = true;
      post.edited = new Date().toISOString();

      saveState();
      scheduleBackup();
      status.textContent = message || (post.theme ? "Saved on this post. Publish the post to put it live." : "This post uses the default look.");
    }

    function choose(value) {
      if (value.indexOf("saved:") === 0) {
        const item = library.filter(function (entry) { return "saved:" + entry.id === value; })[0];

        if (item) {
          setColors(item.colors);
          fontBox.value = item.font || "auto";
          headingBox.value = item.heading || "";
        }
      } else if (value !== "custom") {
        setColors(presetColors(value));
      }

      presetBox.value = value;
      apply();
    }

    // Fill the panel from a post (called whenever you open one).
    function loadPost(post) {
      const theme = post.theme;

      loading = true;

      let start = "default";

      if (theme && theme.preset === "custom" && theme.colors) {
        start = theme.customId && library.some(function (item) { return item.id === theme.customId; }) ? "saved:" + theme.customId : "custom";
        setColors(theme.colors);
      } else if (theme && SITE_THEMES[theme.preset]) {
        start = theme.preset;
        setColors(presetColors(start));
      } else {
        setColors(presetColors("default"));
      }

      fontBox.value = (theme && theme.font) || "auto";
      headingBox.value = (theme && theme.heading) || "";
      layoutBox.value = (theme && theme.layout) || "";
      fillList(start);
      apply();
      loading = false;
      status.textContent = theme ? "This post has its own theme." : "This post uses the default look.";
    }

    themePanel = { load: loadPost };
    loadPost(state.posts[current] || blankPost());

    fetch(siteRoot + "theme.json?v=" + Date.now(), { cache: "no-cache" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (remote) {
        if (!remote || !Array.isArray(remote.saved)) { return; }

        let added = false;

        remote.saved.forEach(function (item) {
          if (item && item.id && !library.some(function (entry) { return entry.id === item.id; })) {
            library.push(item);
            added = true;
          }
        });

        if (added) {
          writeLibrary();
          loadPost(state.posts[current]);
        }
      })
      .catch(function () { /* no saved list on the site yet */ });

    swatches.addEventListener("click", function (event) {
      const button = event.target.closest(".theme-swatch");

      if (button) { choose(button.dataset.key); }
    });

    presetBox.addEventListener("change", function () { choose(presetBox.value); });
    fontBox.addEventListener("change", function () { apply(); });
    headingBox.addEventListener("change", function () { apply(); });
    layoutBox.addEventListener("change", function () { apply(); });

    function normalHex(text) {
      let t = String(text).trim().replace(/^#/, "");

      if (/^[0-9a-f]{3}$/i.test(t)) { t = t.replace(/(.)/g, "$1$1"); }

      return /^[0-9a-f]{6}$/i.test(t) ? "#" + t.toLowerCase() : "";
    }

    function becameCustom() {
      if (presetBox.value !== "custom") { fillList("custom"); }

      apply();
    }

    Object.keys(pickers).forEach(function (key) {
      pickers[key].addEventListener("input", function () {
        hexes[key].value = pickers[key].value;
        becameCustom();
      });

      hexes[key].addEventListener("input", function () {
        const value = normalHex(hexes[key].value);

        if (value) {
          pickers[key].value = value;
          becameCustom();
        }
      });

      hexes[key].addEventListener("blur", function () { hexes[key].value = pickers[key].value; });
    });

    document.getElementById("t-save-new").addEventListener("click", function () {
      const name = (prompt("Name this theme:", "Custom " + (library.length + 1)) || "").trim();

      if (!name) { return; }

      const item = { id: "t" + Date.now().toString(36), name: name.slice(0, 40), colors: colorsNow(), font: fontBox.value, heading: headingBox.value };

      library.push(item);
      writeLibrary();
      syncLibrary();
      fillList("saved:" + item.id);
      apply("Saved as \"" + item.name + "\". You can pick it for any post from the Colours list.");
    });

    deleteButton.addEventListener("click", function () {
      const id = presetBox.value.slice(6);
      const item = library.filter(function (entry) { return entry.id === id; })[0];

      if (!item || !confirm("Delete the theme \"" + item.name + "\" from your list? Posts that already use it keep their colours.")) { return; }

      library = library.filter(function (entry) { return entry.id !== id; });
      writeLibrary();
      syncLibrary();
      fillList("custom");
      apply("Deleted \"" + item.name + "\" from your list. This post keeps the colours as they are now.");
    });

    document.getElementById("t-reset").addEventListener("click", function () {
      fontBox.value = "auto";
      headingBox.value = "";
      choose("default");
    });
  })();

  document.getElementById("g-save").addEventListener("click", function () {
    storeSettings();

    settingsStatus.textContent = "Saved in this browser.";

    if (backupOn()) {
      restoreDrafts().catch(function () {});
    }
  });

  document.getElementById("g-forget").addEventListener("click", function () {
    removeStorage(GITHUB_KEY);

    owner.value = "";
    repo.value = "";
    branch.value = "main";
    folder.value = "";
    token.value = "";
    backupBox.checked = true;

    settingsStatus.textContent = "Settings removed from this browser.";
  });

  // The editor opens on an empty new post. A blank one that is already there is reused.
  state.posts = state.posts.filter(function (post) { return isUsed(post) || post.draft || post.slug; });
  state.posts.unshift(blankPost());

  current = 0;

  function showEditorTab(name) {
    document.querySelectorAll(".ed-tabs [data-tab]").forEach(function (button) {
      button.classList.toggle("is-on", button.dataset.tab === name);
    });

    document.getElementById("pane-write").hidden = !(name === "write" && editorMode === "posts");
    document.getElementById("pane-notes").hidden = !(name === "write" && editorMode === "notes");
    document.getElementById("pane-stats").hidden = name !== "stats";
    document.getElementById("pane-graph").hidden = name !== "graph";
    document.getElementById("settings-wrap").hidden = name !== "write";
    document.querySelector(".ed-layout").classList.toggle("tab-wide", name !== "write");

    if (name === "graph") {
      showGraph();
    }

    if (name === "stats") {
      loadEditorStats(document.getElementById("e-stats"), state.posts);
    }
  }

  async function showGraph() {
    if (notesReady() && !editorNotesLoaded) {
      try { await fetchNotes(); } catch (error) { /* the graph then shows posts only */ }
    }

    graph.setData(buildGraphData(state.posts, editorNotes));
  }

  const graph = createGraph({
    canvas: document.getElementById("g-canvas"),
    search: document.getElementById("g-search"),
    loose: document.getElementById("g-loose"),
    fit: document.getElementById("g-fit"),
    info: document.getElementById("g-info"),
    open: function (node) {
      if (node.kind === "post") {
        setEditorMode("posts");
        select.value = String(node.ref);
        select.dispatchEvent(new Event("change"));
      } else {
        setEditorMode("notes");
        notesPane.openId(node.ref);
      }

      showEditorTab("write");
    }
  });

  function setEditorMode(mode) {
    editorMode = mode;
    document.getElementById("e-theme-box").hidden = mode !== "posts";

    document.querySelectorAll(".ed-mode [data-mode]").forEach(function (button) {
      button.classList.toggle("is-on", button.dataset.mode === mode);
    });

    document.getElementById("side-posts").hidden = mode !== "posts";
    document.getElementById("side-notes").hidden = mode !== "notes";
    showEditorTab("write");

    if (mode === "notes") {
      notesPane.open();
    }
  }

  document.querySelector(".ed-mode").addEventListener("click", function (event) {
    const button = event.target.closest("[data-mode]");

    if (button && button.dataset.mode !== editorMode) {
      setEditorMode(button.dataset.mode);
    }
  });

  document.querySelector(".ed-tabs").addEventListener("click", function (event) {
    const button = event.target.closest("[data-tab]");

    if (button) {
      showEditorTab(button.dataset.tab);
    }
  });

  const logout = document.getElementById("e-logout");

  if (logout) {
    logout.addEventListener("click", function () {
      editorSignOut();
      renderEditorGate();
    });
  }

  fillSelect();
  loadFields();
  setTitle("Editor");

  // Posts a [[ link can point to: the ones with a page (not drafts), except the one being written.
  function linkablePosts() {
    return state.posts.filter(function (post, index) {
      return isUsed(post) && !post.draft && !(editorMode === "posts" && index === current);
    });
  }

  // A post that gets linked needs its page address now, so the link can be written.
  function choosePost(post) {
    assignSlugs(state.posts);
    saveState();
  }

  window.postResolver = function (slug) {
    const found = state.posts.filter(function (post) { return post.slug === slug && isUsed(post) && !post.draft; })[0];

    return found ? { slug: slug, title: found.title.trim() || "Untitled" } : null;
  };

  // With "peek" nothing is changed: the post's address may not exist yet.
  window.postFinder = function (target, peek) {
    const lower = String(target).trim().toLowerCase();
    const found = linkablePosts().filter(function (post) { return post.title.trim().toLowerCase() === lower; })[0];

    if (!found) {
      return null;
    }

    if (!peek) {
      choosePost(found);
    }

    return { slug: found.slug || slugify(found.title), title: found.title.trim() };
  };

  const postSuggest = attachNoteSuggest(body, { posts: linkablePosts, choosePost: choosePost });
  continueListOnEnter(body);
  obsidianKeys(body, {});

  notesPane = setupNotesPane({
    linkablePosts: linkablePosts,
    choosePost: choosePost,
    showWrite: function () { showEditorTab("write"); },
    notesChanged: function () { showPreview(); }
  });

  // With the notes loaded, [[Title]] in a post preview shows as a link, not as a missing note.
  if (notesReady()) {
    fetchNotes().then(function () { showPreview(); if (editorMode === "notes") { notesPane.refresh(); } }).catch(function () {});
  }

  if (/^#\/write\/notes/.test(window.location.hash)) {
    setEditorMode("notes");
  }

  noteAutosave(backupOn() ? "Drafts save themselves here and on GitHub." : "Drafts save themselves in this browser.");

  // Drafts from another device or an earlier visit, if the backup is on.
  restoreDrafts().catch(function () {
    // No backup yet, or GitHub can't be reached. The drafts in this browser are still here.
  });
}


/* ==========================================================================
   Router
   ========================================================================== */

function customPage(slug) {
  return pages.find(function (page) {
    return page.slug === slug;
  });
}

/* The Buttons page: a wall of 88x31 web buttons, and your own button with code to copy. */

function buttonWallItemHtml(item) {
  const name = escapeHtml(item.name || item.alt || "");
  const href = escapeHtml(safeUrl(item.url || "#"));
  const inner = item.image
    ? '<img class="web-button" src="' + escapeHtml(safeUrl(item.image)) + '" alt="' + name + '" width="88" height="31" loading="lazy">'
    : '<span class="web-button is-text">' + name + "</span>";

  return '<li><a href="' + href + '" target="_blank" rel="noopener noreferrer" title="' + name + '">' + inner + "</a></li>";
}

function buttonSnippet(settings, mine) {
  const base = feedUrl() + "/";

  return '<a href="' + base + '"><img src="' + base + mine.image + '" alt="' + escapeHtml(siteName) + '" width="88" height="31" style="image-rendering: pixelated;"></a>';
}

function renderButtons() {
  const settings = buttonsSettings();

  if (!settings) {
    renderNotFound();
    return;
  }

  const mine = settings.mine.map(function (item) {
    return '<li><a href="' + escapeHtml(feedUrl() + "/") + '">' +
      '<img class="web-button" src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(siteName) + '" width="88" height="31"></a></li>';
  }).join("");

  const snippet = settings.mine.length > 0 && feedUrl()
    ? '<h2 class="media-heading">Link to me</h2>' +
      "<p>Want to put jeffnet on your own site? Copy the code under the button you like.</p>" +
      settings.mine.map(function (item) {
        return '<ul class="button-wall">' + '<li><img class="web-button" src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(siteName) + '" width="88" height="31"></li></ul>' +
          codeBlockHtml("html", buttonSnippet(settings, item));
      }).join("")
    : "";

  const wall = settings.items.length > 0
    ? '<h2 class="media-heading">The wall <span class="count">' + settings.items.length + "</span></h2>" +
      '<ul class="button-wall">' + settings.items.map(buttonWallItemHtml).join("") + "</ul>"
    : "";

  const intro = settings.intro ? '<div class="list-intro"><p>' + renderInline(settings.intro) + "</p></div>" : "";

  show('<h1 class="view-title">' + escapeHtml(settings.title) + "</h1>" + intro + wall + snippet, "wide");
  setTitle(settings.title);
}


function handleRoute() {
  const hash = window.location.hash || "#/";
  const parts = hash.replace("#/", "").split("/");
  const page = parts[0];

  closeMenu();
  closeLightbox();
  stopMusic();

  bannerPage = page === "write" ? "" : page;

  // The home page has no sidebar.
  document.body.classList.toggle("is-home", page === "");

  if (page !== "") {
    removeHomeBackground();
  }
  document.body.classList.toggle("is-editor", page === "write");

  if (page === "") {
    renderHome();
    setActiveLink("home");
  } else if (page === "writing") {
    const category = parts[1] ? categoryFor(parts[1]) : null;

    if (parts[1] && !category) {
      bannerPage = "";
      renderNotFound();
      setActiveLink("");
    } else {
      if (category) {
        bannerPage = "writing/" + category.slug;
      }

      renderWriting(category);
      setActiveLink(category ? "writing/" + category.slug : "writing");
    }
  } else if (page === "archive") {
    renderArchive();
    setActiveLink("archive");
  } else if (page === "about") {
    renderAbout();
    setActiveLink("about");
  } else if (page === "write") {
    renderEditorGate();
    setActiveLink("write");
  } else if (page === "graph" && graphPageOn()) {
    renderGraphPage();
    setActiveLink("graph");
  } else if (page === "projects" && projects.length > 0) {
    renderProjects();
    setActiveLink("projects");
  } else if (page === "photos" && (photoList().length > 0 || autoPhotoSettings())) {
    // Going between a photo and the grid leaves the grid where it is.
    const gridShown = Boolean(document.getElementById("photo-grid"));

    if (!gridShown) {
      renderPhotos();
    }

    setActiveLink("photos");
    openPhotoFromHash(parts[1]);

    if (gridShown) {
      return;
    }
  } else if (mediaSettings() && mediaRoute(page)) {
    renderMedia(mediaStartTab(page, parts[1]));
    setActiveLink(mediaSettings().page);
  } else if (listPage(page)) {
    renderList(listPage(page));
    setActiveLink(page);
  } else if (musicSettings() && page === musicSettings().page) {
    renderMusic();
    setActiveLink(page);
  } else if (artSettings() && page === artSettings().page) {
    renderArt();
    setActiveLink(page);
  } else if (newsletterSettings() && page === newsletterSettings().page) {
    renderNewsletter();
    setActiveLink(page);
  } else if (contactSettings() && page === contactSettings().page) {
    renderContact();
    setActiveLink(page);
  } else if (bookmarkSettings() && page === bookmarkSettings().page) {
    renderBookmarks();
    setActiveLink(page);
  } else if (changelogSettings() && page === changelogSettings().page) {
    const shown = Boolean(document.getElementById("thread-changelog"));

    if (!shown) {
      renderChangelog();
    }

    setActiveLink(page);

    // A link to one entry scrolls to it. Moving between entries leaves the page where it is.
    if (focusThreadEntry(parts[1]) && shown) {
      return;
    }
  } else if (nowSettings() && nowSettings().url && page === nowSettings().page) {
    // Now has its own site. Old links like #/now/exam-season go to the same entry there.
    location.replace(nowSettings().url + (parts[1] ? "#" + parts[1] : ""));
    return;
  } else if (nowSettings() && page === nowSettings().page) {
    const shown = Boolean(document.getElementById("thread-now"));

    if (!shown) {
      renderNow();
    }

    setActiveLink(page);

    if (focusThreadEntry(parts[1]) && shown) {
      return;
    }
  } else if (friendsSettings() && page === friendsSettings().page) {
    renderFriends();
    setActiveLink(page);
  } else if (buttonsSettings() && page === buttonsSettings().page) {
    renderButtons();
    setActiveLink(page);
  } else if (guestbookSettings() && page === guestbookSettings().page) {
    renderGuestbook();
    setActiveLink(page);
  } else if (customPage(page)) {
    renderPage(customPage(page));
    setActiveLink(page);
  } else {
    bannerPage = "";
    renderNotFound();
    setActiveLink("");
  }

  // Jump straight to the top. Smooth scrolling would make every page slide up slowly.
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });

  // One visit counted for the page that opened. The editor is never counted.
  if (page !== "write") {
    trackPage("/" + parts.join("/"));
  }
}

window.addEventListener("hashchange", handleRoute);

// Photos from the repository's photos folder. A saved copy is used at once, then the list is
// refreshed in the background and the Photos page redraws if something new turned up.
const hadPhotoCache = useAutoPhotoCache();

function refreshAutoPhotos() {
  loadAutoPhotos().then(function (changed) {
    if (!changed || window.location.hash.indexOf("#/photos") !== 0) {
      return;
    }

    const grid = document.getElementById("photo-grid");

    if (grid) {
      grid.removeAttribute("id");
    }

    handleRoute();
  });
}

// The changelog's automatic entries (commit messages): saved copy now, fresh copy in the background.
function refreshAutoChangelog() {
  loadAutoChangelog().then(function (changed) {
    const log = changelogSettings();

    if (changed && log && window.location.hash === "#/" + log.page) {
      handleRoute();
    }
  });
}

// A link straight to one photo needs the list first, if this browser has never seen it.
if (autoPhotoSettings() && !hadPhotoCache && window.location.hash.indexOf("#/photos/") === 0) {
  loadAutoPhotos().then(handleRoute);
} else {
  handleRoute();
  refreshAutoPhotos();
}

refreshAutoChangelog();