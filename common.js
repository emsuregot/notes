/* ==========================================================================
   Helpers (used by every page)
   ========================================================================== */

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Blocks links that could run code, and allows everything else.
function safeUrl(url) {
  const cleaned = url.trim();
  const unsafe = /^(javascript|vbscript|data):/i.test(cleaned.replace(/[\u0000-\u0020]/g, ""));

  return unsafe ? "#" : cleaned;
}

// A date such as "29 November 2026". With a time like "14:32" it becomes "29 November 2026, 2:32 pm".
function formatDate(isoDate, time) {
  if (!isoDate) {
    return "";
  }

  const date = new Date(isoDate + "T00:00:00");

  if (isNaN(date.getTime())) {
    return isoDate;
  }

  const text = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  const clock = formatTime(isoDate, time);

  return clock ? text + ", " + clock : text;
}

function formatTime(isoDate, time) {
  if (!/^\d{1,2}:\d{2}$/.test(time || "")) {
    return "";
  }

  const stamp = new Date(isoDate + "T" + time.padStart(5, "0") + ":00");

  if (isNaN(stamp.getTime())) {
    return "";
  }

  return stamp.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

function todayLocal() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return now.getFullYear() + "-" + month + "-" + day;
}

// Optional settings from content.js. The site still works if they are missing.
function photoList() {
  const own = typeof photos === "undefined" ? [] : photos;

  // Pictures found in the photos folder of the repository come first (see "autoPhotos" in content.js).
  return autoPhotoItems.concat(own);
}

/* Photos that add themselves: any picture you put in the repository's photos folder
   shows up on the Photos page. The list is read from GitHub and kept for 10 minutes. */

let autoPhotoItems = [];

function autoPhotoSettings() {
  if (typeof autoPhotos === "undefined" || !autoPhotos) {
    return null;
  }

  return {
    folder: String(autoPhotos.folder || "images").replace(/^\/+|\/+$/g, ""),
    subfolders: autoPhotos.subfolders !== false
  };
}

function autoPhotoCaption(file) {
  const name = file.replace(/\.[^.]+$/, "").replace(/^\d{4}-\d{2}-\d{2}[-_ ]*/, "").replace(/[-_]+/g, " ").trim();

  // Camera names (IMG_2041), screenshots and random upload names (image-mx9zo5jj) say nothing, so they get no caption.
  const plain = /^(img|dsc|dscn|pxl|mvimg|image|photo|wa)?\s*[\d\s]+$/i.test(name) || /^(screenshot|image|photo)\b/i.test(name) && /[\d]/.test(name);

  return plain ? "" : name;
}

// "files" are the entries of the repository tree: { path: "images/2026-12/test.jpg", type: "blob" }.
function autoPhotoFromFiles(files, settings) {
  const prefix = settings.folder + "/";

  return files
    .filter(function (file) {
      if (!file || file.type !== "blob" || file.path.indexOf(prefix) !== 0 || !/\.(jpe?g|png|gif|webp|avif)$/i.test(file.path)) {
        return false;
      }

      return settings.subfolders || file.path.slice(prefix.length).indexOf("/") === -1;
    })
    .map(function (file) {
      return { path: file.path, name: file.path.split("/").pop() };
    })
    .sort(function (a, b) {
      // Files that start with a date come first, newest day first. The rest follow, newest folder first.
      const x = /^\d{4}-\d{2}-\d{2}/.test(a.name) ? "1" + a.name : "0" + a.path.toLowerCase();
      const y = /^\d{4}-\d{2}-\d{2}/.test(b.name) ? "1" + b.name : "0" + b.path.toLowerCase();

      return x < y ? 1 : -1;
    })
    .map(function (file) {
      const day = file.name.match(/^(\d{4}-\d{2}-\d{2})/);
      const photo = {
        url: siteRoot + file.path.split("/").map(encodeURIComponent).join("/"),
        caption: autoPhotoCaption(file.name)
      };

      if (day) {
        photo.date = day[1];
      }

      return photo;
    });
}

function readAutoPhotoCache() {
  try {
    const saved = JSON.parse(localStorage.getItem("autoPhotosCache") || "null");

    return saved && Array.isArray(saved.items) ? saved : null;
  } catch (error) {
    return null;
  }
}

// Fills the list from the saved copy straight away (no waiting). Returns true if there was one.
function useAutoPhotoCache() {
  const cached = autoPhotoSettings() && readAutoPhotoCache();

  if (cached) {
    autoPhotoItems = cached.items;
  }

  return Boolean(cached);
}

// Reads photos-auto.json, the list of pictures that a small GitHub job keeps up to date
// (see .github/workflows/site-data.yml). Resolves to true if the list changed.
async function loadAutoPhotos() {
  const settings = autoPhotoSettings();

  if (!settings) {
    return false;
  }

  try {
    const response = await fetch(siteRoot + "photos-auto.json?v=" + Math.floor(Date.now() / 60000), { cache: "no-cache" });
    const files = response.ok ? await response.json() : [];
    const items = autoPhotoFromFiles(Array.isArray(files) ? files.map(function (path) { return { path: String(path), type: "blob" }; }) : [], settings);
    const changed = JSON.stringify(items) !== JSON.stringify(autoPhotoItems);

    autoPhotoItems = items;

    try {
      localStorage.setItem("autoPhotosCache", JSON.stringify({ time: Date.now(), items: items }));
    } catch (error) {}

    return changed;
  } catch (error) {
    return false;
  }
}

function listPages() {
  const all = typeof lists === "undefined" ? [] : lists;

  // The Media page replaces a list called "books".
  return mediaSettings() ? all.filter(function (list) { return list.slug !== "books"; }) : all;
}

// Anime, movies and books (see add-media-to-content.js).
function mediaSettings() {
  if (typeof media === "undefined" || !media) {
    return null;
  }

  const items = Array.isArray(media.items) ? media.items : [];

  if (items.length === 0 && !media.anilist) {
    return null;
  }

  return {
    page: media.page || "media",
    title: media.title || "Media",
    intro: media.intro || "",
    anilist: media.anilist || "",
    tmdb: String(media.tmdb || "").trim(),
    items: items
  };
}

// The web address of the site, used for the RSS feed. Empty if it isn't set.
function feedUrl() {
  return typeof siteUrl === "undefined" || !siteUrl ? "" : siteUrl.replace(/\/+$/, "");
}

function feedLinks() {
  return feedUrl() ? [{ label: "RSS", url: siteRoot + "feed.xml" }] : [];
}

/* Newsletter, Contact and Art settings (see add-more-to-content.js) */

// The Bookmarks page (see the "bookmarks" block at the bottom of content.js).
function bookmarkSettings() {
  if (typeof bookmarks === "undefined" || !bookmarks) {
    return null;
  }

  const items = Array.isArray(bookmarks.items) ? bookmarks.items : [];

  if (items.length === 0) {
    return null;
  }

  return {
    page: bookmarks.page || "bookmarks",
    title: bookmarks.title || "Bookmarks",
    intro: bookmarks.intro || "",
    items: items
  };
}

// The Changelog page (see the "changelog" block in content.js).
function changelogSettings() {
  if (typeof changelog === "undefined" || !changelog) {
    return null;
  }

  const own = Array.isArray(changelog.entries) ? changelog.entries : [];

  // Days you wrote an entry for yourself don't also get an automatic one.
  const written = {};

  own.forEach(function (entry) {
    if (entry && entry.date) {
      written[entry.date] = true;
    }
  });

  const settings = autoChangelogSettings();
  const automatic = settings
    ? autoChangelogItems.filter(function (entry) { return !(settings.skipWrittenDays && written[entry.date]); })
    : [];

  if (own.length === 0 && automatic.length === 0) {
    return null;
  }

  return {
    page: changelog.page || "changelog",
    title: changelog.title || "Changelog",
    intro: changelog.intro || "",
    entries: newestFirst(own.concat(automatic))
  };
}

/* Changelog that writes itself: each day's commit messages in the repository become one entry.
   Switched on by "auto" inside the changelog block in content.js. The list is read from GitHub
   and kept for 10 minutes. */

let autoChangelogItems = [];

function autoChangelogSettings() {
  const auto = typeof changelog !== "undefined" && changelog ? changelog.auto : null;

  if (!auto) {
    return null;
  }

  const hidden = [/^merge\b/i, /^(publish|update (posts list|feed|sitemap|robots)|save drafts|add picture|initial commit|update site data)/i];
  const extra = Array.isArray(auto.ignore) ? auto.ignore : [];

  return {
    tag: auto.tag === undefined ? "Commits" : auto.tag,
    title: auto.title || "Updates",
    skipWrittenDays: auto.skipWrittenDays !== false,
    ignore: hidden.concat(extra.map(function (text) {
      try { return new RegExp(text, "i"); } catch (error) { return null; }
    }).filter(Boolean))
  };
}

function autoChangelogFromCommits(commits, settings) {
  const days = {};

  commits.forEach(function (item) {
    const stamp = item && item.commit && item.commit.committer ? new Date(item.commit.committer.date) : null;
    const message = item && item.commit ? String(item.commit.message || "").split("\n")[0].trim() : "";

    if (!stamp || isNaN(stamp.getTime()) || !message || settings.ignore.some(function (pattern) { return pattern.test(message); })) {
      return;
    }

    const month = String(stamp.getMonth() + 1).padStart(2, "0");
    const dayNumber = String(stamp.getDate()).padStart(2, "0");
    const day = stamp.getFullYear() + "-" + month + "-" + dayNumber;
    const time = String(stamp.getHours()).padStart(2, "0") + ":" + String(stamp.getMinutes()).padStart(2, "0");
    const line = message.charAt(0).toUpperCase() + message.slice(1);

    days[day] = days[day] || { time: time, lines: [] };

    if (time > days[day].time) {
      days[day].time = time;
    }

    if (days[day].lines.indexOf(line) === -1) {
      days[day].lines.push(line);
    }
  });

  return Object.keys(days).map(function (day) {
    // GitHub lists the newest commit first, so the oldest change of the day goes first.
    const entry = {
      date: day,
      time: days[day].time,
      id: "commits-" + day,
      title: settings.title,
      body: days[day].lines.slice().reverse().map(function (line) { return "- " + line; }).join("\n"),
      auto: true
    };

    if (settings.tag) {
      entry.tag = settings.tag;
    }

    return entry;
  });
}

function readAutoChangelogCache() {
  try {
    const saved = JSON.parse(localStorage.getItem("autoChangelogCache") || "null");

    return saved && Array.isArray(saved.items) ? saved : null;
  } catch (error) {
    return null;
  }
}

function useAutoChangelogCache() {
  const cached = autoChangelogSettings() && readAutoChangelogCache();

  if (cached) {
    autoChangelogItems = cached.items;
  }

  return Boolean(cached);
}

// Reads changelog-auto.json, the list of commits that a small GitHub job keeps up to date
// (see .github/workflows/site-data.yml). Resolves to true if the entries changed.
async function loadAutoChangelog() {
  const settings = autoChangelogSettings();

  if (!settings) {
    return false;
  }

  try {
    const response = await fetch(siteRoot + "changelog-auto.json?v=" + Math.floor(Date.now() / 60000), { cache: "no-cache" });
    const commits = response.ok ? await response.json() : [];
    const wrapped = (Array.isArray(commits) ? commits : []).map(function (item) {
      return { commit: { message: item.message, committer: { date: item.date } } };
    });
    const items = autoChangelogFromCommits(wrapped, settings);
    const changed = JSON.stringify(items) !== JSON.stringify(autoChangelogItems);

    autoChangelogItems = items;

    try {
      localStorage.setItem("autoChangelogCache", JSON.stringify({ time: Date.now(), items: items }));
    } catch (error) {}

    return changed;
  } catch (error) {
    return false;
  }
}

// The Now page, with its history of snapshots (see the "nowFeed" block in content.js).
function nowSettings() {
  const url = typeof nowSite === "string" ? nowSite.trim() : "";
  const feed = typeof nowFeed === "undefined" || !nowFeed ? {} : nowFeed;
  const entries = Array.isArray(feed.entries) ? feed.entries : [];

  // Now lives on its own site (nowSite in content.js). Without one, the old built-in page is used.
  if (!url && entries.length === 0) {
    return null;
  }

  return {
    page: feed.page || "now",
    title: feed.title || "Now",
    url: url,
    entries: newestFirst(entries)
  };
}

// A sortable "2026-12-01 14:30" for an entry. Without a time it counts as the start of the day.
function entryStamp(entry) {
  const time = /^\d{1,2}:\d{2}$/.test(entry.time || "") ? entry.time.padStart(5, "0") : "00:00";

  return String(entry.date || "") + " " + time;
}

// The date and time right now, in the same shape as entryStamp, like "2026-12-04 21:30".
function nowStamp() {
  return todayLocal() + " " + nowTime();
}

// A post dated in the future is "scheduled": it stays hidden until its day (and time, if it has one).
function isScheduled(post) {
  return Boolean(post && post.date) && entryStamp(post) > nowStamp();
}

// The posts a visitor can see. The editor still sees all of them.
function livePosts() {
  return typeof posts === "undefined" ? [] : posts.filter(function (post) { return !isScheduled(post); });
}

// Newest entry first, whatever order they were written in. Entries from the same moment keep their order.
function newestFirst(list) {
  return list
    .filter(Boolean)
    .map(function (entry, index) { return { entry: entry, index: index }; })
    .sort(function (a, b) {
      const first = entryStamp(a.entry);
      const second = entryStamp(b.entry);

      if (first === second) {
        return a.index - b.index;
      }

      return second < first ? -1 : 1;
    })
    .map(function (item) { return item.entry; });
}


/* Update dots: a small dot in the sidebar when a page has something new since the visitor last looked.
   What each visitor has seen is kept in their own browser (localStorage), so no server is needed. */

const seenInMemory = {};

// Which pages get a dot (the "updateBadges" list in content.js). Default: the changelog and Now.
function badgeRoutes() {
  return typeof updateBadges !== "undefined" && Array.isArray(updateBadges) ? updateBadges : ["changelog", "now"];
}

// The time of the newest update for each page that can show a dot.
function updateStamps() {
  const found = {};
  const log = changelogSettings();
  const now = nowSettings();

  // The dot only follows entries you wrote yourself, not the automatic commit ones.
  const written = log ? log.entries.filter(function (entry) { return !entry.auto; }) : [];

  if (written.length > 0) {
    found[log.page] = entryStamp(written[0]);
  }

  if (now && now.entries.length > 0) {
    found[now.page] = entryStamp(now.entries[0]);
  }

  // Any other page with an "updated" date can show a dot too.
  pages.forEach(function (page) {
    if (page.updated && !found[page.slug]) {
      found[page.slug] = page.updated + " 00:00";
    }
  });

  // The Writing page: the newest post. (Post pages don't load the post list, so it's skipped there.)
  if (livePosts().length > 0) {
    found.writing = livePosts().map(entryStamp).sort().pop();
  }

  const stamps = {};

  badgeRoutes().forEach(function (route) {
    if (found[route]) {
      stamps[route] = found[route];
    }
  });

  return stamps;
}

function readSeen() {
  let saved = {};

  try {
    saved = JSON.parse(localStorage.getItem("seenUpdates") || "{}") || {};
  } catch (error) {
    saved = {};
  }

  // What was seen in this visit counts too, in case storage is blocked.
  return Object.assign({}, saved, seenInMemory);
}

function writeSeen(route, stamp) {
  seenInMemory[route] = stamp;

  try {
    const saved = JSON.parse(localStorage.getItem("seenUpdates") || "{}") || {};

    saved[route] = stamp;
    localStorage.setItem("seenUpdates", JSON.stringify(saved));
  } catch (error) {
    // Storage can be blocked, so dots simply won't be remembered between visits.
  }
}

// A page this visitor has never been counted for starts as "seen", so a new visitor
// isn't told that everything is new. Only updates made after that show a dot.
function startUpdateDots() {
  const stamps = updateStamps();
  const seen = readSeen();

  Object.keys(stamps).forEach(function (route) {
    if (seen[route] === undefined) {
      writeSeen(route, stamps[route]);
    }
  });
}

// Opening a page marks its updates as seen.
function markSeen(route) {
  const stamps = updateStamps();

  if (stamps[route]) {
    writeSeen(route, stamps[route]);
  }
}

function syncUpdateDots() {
  const stamps = updateStamps();
  const seen = readSeen();

  document.querySelectorAll(".side-nav a[data-route]").forEach(function (link) {
    const route = link.dataset.route;
    const fresh = Boolean(stamps[route]) && seen[route] !== undefined && stamps[route] > seen[route];

    link.classList.toggle("has-update", fresh);

    if (fresh) {
      link.setAttribute("aria-label", link.textContent + " (updated)");
    } else {
      link.removeAttribute("aria-label");
    }
  });

  // A closed folder shows a dot too, if a page inside it has something new.
  document.querySelectorAll(".nav-group").forEach(function (group) {
    group.querySelector(".nav-folder").classList.toggle("has-update", Boolean(group.querySelector("a.has-update")));
  });
}

// Comments on posts, kept as GitHub Discussions (see the "comments" block in content.js).
// Nothing is shown until all four of repo, repoId, category and categoryId are filled in.
function commentSettings() {
  if (typeof comments === "undefined" || !comments) {
    return null;
  }

  if (!comments.repo || !comments.repoId || !comments.category || !comments.categoryId) {
    return null;
  }

  return {
    repo: comments.repo,
    repoId: comments.repoId,
    category: comments.category,
    categoryId: comments.categoryId,
    reactions: comments.reactions !== false,
    lang: comments.lang || "en"
  };
}

// The banner picture under a page's title. Set in the "banners" block at the bottom of content.js.
// A page with its own line there uses it (an empty "" means no banner). Every other page uses "default".
//
// To switch banners off from content.js, add one of these lines:
//   const hideBanners = true;                    // every banner off (set false to bring them back)
//   const hideBanners = ["about", "music"];      // banners off on just these pages
function bannersHidden(page) {
  if (typeof hideBanners === "undefined" || !hideBanners) {
    return false;
  }

  if (hideBanners === true) {
    return true;
  }

  const parent = String(page).split("/")[0];

  return Array.isArray(hideBanners) && (hideBanners.indexOf(page) !== -1 || hideBanners.indexOf(parent) !== -1);
}

function pageBannerUrl(page) {
  if (typeof banners === "undefined" || !banners || !page || bannersHidden(page)) {
    return "";
  }

  // The media page also answers to #/books, #/anime and #/movies.
  let key = page;

  if (typeof mediaRoute === "function" && mediaSettings() && mediaRoute(page)) {
    key = mediaSettings().page;
  }

  const has = function (name) { return Object.prototype.hasOwnProperty.call(banners, name); };

  // A category page (writing/tech) uses its own banner, or else the Writing banner.
  const parent = key.indexOf("/") === -1 ? "" : key.split("/")[0];
  const wanted = has(key) ? banners[key] : parent && has(parent) ? banners[parent] : banners.default;

  return typeof wanted === "string" ? wanted.trim() : "";
}

// Decorative, so it has no alt text. If the picture can't load, it simply disappears.
function bannerHtml(url) {
  return '<img class="view-banner" src="' + escapeHtml(safeUrl(url)) + '" alt="" decoding="async" onerror="this.remove()">';
}

// The Guestbook page: one giscus thread for the whole site. It needs the "comments" block to be filled in.
function guestbookSettings() {
  if (typeof guestbook === "undefined" || !guestbook || !commentSettings()) {
    return null;
  }

  return {
    page: guestbook.page || "guestbook",
    title: guestbook.title || "Guestbook",
    intro: guestbook.intro || "",
    term: guestbook.term || "guestbook"
  };
}

// The Friends page (see the "friends" block in content.js).
function friendsSettings() {
  if (typeof friends === "undefined" || !friends) {
    return null;
  }

  const items = Array.isArray(friends.items) ? friends.items.filter(function (item) { return item && item.name; }) : [];

  if (items.length === 0) {
    return null;
  }

  return {
    page: friends.page || "friends",
    title: friends.title || "Friends",
    intro: friends.intro || "",
    items: items
  };
}

// The Buttons page (see the "buttons" block in content.js).
function buttonsSettings() {
  if (typeof buttons === "undefined" || !buttons) {
    return null;
  }

  const items = Array.isArray(buttons.items) ? buttons.items.filter(function (item) { return item && item.url && (item.image || item.name); }) : [];
  const mine = Array.isArray(buttons.mine) ? buttons.mine.filter(function (item) { return item && item.image; }) : [];

  if (items.length === 0 && mine.length === 0) {
    return null;
  }

  return {
    page: buttons.page || "buttons",
    title: buttons.title || "Buttons",
    intro: buttons.intro || "",
    mine: mine,
    items: items
  };
}

// The table of contents at the top of long posts (see "tableOfContents" in content.js).
function tocSettings() {
  if (typeof tableOfContents !== "undefined" && tableOfContents === false) {
    return null;
  }

  const custom = typeof tableOfContents === "object" && tableOfContents ? tableOfContents : {};
  const least = Number(custom.minHeadings);

  return {
    min: least >= 1 ? least : 2,
    title: custom.title || "Contents"
  };
}

// Builds the list from the post's "##" headings. Each heading gets its own address (#the-heading).
function addTableOfContents(article) {
  const settings = tocSettings();

  if (!settings || !article || article.querySelector(".toc")) {
    return;
  }

  const headings = Array.prototype.slice.call(article.querySelectorAll("h2"));

  if (headings.length < settings.min) {
    return;
  }

  const used = {};

  const items = headings.map(function (heading) {
    const base = slugify(heading.textContent) || "section";
    let id = base;
    let number = 2;

    while (used[id] || document.getElementById(id)) {
      id = base + "-" + number;
      number += 1;
    }

    used[id] = true;
    heading.id = id;

    return '<li><a href="#' + escapeHtml(id) + '">' + escapeHtml(heading.textContent) + "</a></li>";
  });

  const html = '<nav class="toc" aria-label="' + escapeHtml(settings.title) + '">' +
    '<p class="toc-title">' + escapeHtml(settings.title) + "</p>" +
    "<ol>" + items.join("") + "</ol>" +
  "</nav>";

  // After the title, the date line and the cover picture, before the first paragraph.
  const cover = article.querySelector(".cover");
  const meta = article.querySelector(".meta");
  const anchor = cover || meta || article.querySelector("h1");

  if (anchor) {
    anchor.insertAdjacentHTML("afterend", html);
  } else {
    article.insertAdjacentHTML("afterbegin", html);
  }
}

function newsletterSettings() {
  if (typeof newsletter === "undefined" || !newsletter || !newsletter.username) {
    return null;
  }

  return {
    username: newsletter.username,
    page: newsletter.page || "newsletter",
    title: newsletter.title || "Newsletter",
    text: newsletter.text || "",
    posts: newsletter.posts !== false,
    archive: newsletter.archive !== false
  };
}

function contactSettings() {
  if (typeof contact === "undefined" || !contact || !contact.endpoint) {
    return null;
  }

  return {
    endpoint: contact.endpoint,
    extra: contact.extra || {},
    page: contact.page || "contact",
    title: contact.title || "Contact"
  };
}

function artSettings() {
  if (typeof art === "undefined" || !art) {
    return null;
  }

  const items = Array.isArray(art.items) ? art.items : [];

  if (items.length === 0 && !art.behold) {
    return null;
  }

  return {
    page: art.page || "art",
    title: art.title || "Art",
    instagram: art.instagram || "",
    behold: art.behold || "",
    items: items
  };
}

// Your Buttondown sign-up form, styled to match the site.
function newsletterFormHtml(settings) {
  const action = "https://buttondown.com/api/emails/embed-subscribe/" + encodeURIComponent(settings.username);
  const referral = "https://buttondown.com/refer/" + encodeURIComponent(settings.username);

  return `
    <form class="signup" action="${escapeHtml(action)}" method="post" target="_blank" data-signup>
      <label class="signup-label" for="signup-email">Enter your email</label>

      <div class="signup-row">
        <input class="signup-input" id="signup-email" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>
        <button class="signup-button" type="submit">Subscribe</button>
      </div>

      <p class="signup-note" data-signup-note>Free, and you can unsubscribe any time. <a href="${escapeHtml(referral)}" target="_blank" rel="noopener noreferrer">Powered by Buttondown</a>.</p>
    </form>
  `;
}

// The small sign-up box shown at the end of every post.
function newsletterBlockHtml(settings) {
  const text = settings.text ? '<p class="signup-text">' + escapeHtml(settings.text) + "</p>" : "";

  return '<aside class="signup-block"><h2>' + escapeHtml(settings.title) + "</h2>" + text + newsletterFormHtml(settings) + "</aside>";
}


/* Music: what you're listening to, through ListenBrainz (free and open source).
   Reading a public profile needs no key or password, only the username. */

function musicSettings() {
  if (typeof music === "undefined" || !music || !music.username) {
    return null;
  }

  return {
    username: String(music.username).trim(),
    page: music.page || "music",
    sidebar: music.sidebar !== false
  };
}

function listenbrainzProfile() {
  return "https://listenbrainz.org/user/" + encodeURIComponent(musicSettings().username) + "/";
}

const listenbrainzCache = {};

// Asks ListenBrainz a question. "{user}" in the path becomes your username.
// Answers are kept for 20 seconds so pages don't ask twice. Returns null when there is no answer yet
// (ListenBrainz answers "204" for statistics it hasn't worked out).
async function listenbrainz(path, params) {
  const settings = musicSettings();
  const query = new URLSearchParams(params || {}).toString();
  const url = "https://api.listenbrainz.org/1" + path.replace("{user}", encodeURIComponent(settings.username)) + (query ? "?" + query : "");
  const saved = listenbrainzCache[url];

  if (saved && Date.now() - saved.time < 20000) {
    return saved.data;
  }

  const response = await fetch(url, { headers: { "Accept": "application/json" } });

  if (response.status === 204) {
    listenbrainzCache[url] = { time: Date.now(), data: null };
    return null;
  }

  if (!response.ok) {
    throw new Error("ListenBrainz answered " + response.status);
  }

  const data = await response.json();

  listenbrainzCache[url] = { time: Date.now(), data: data };

  return data;
}

// A cover picture from the Cover Art Archive. Empty if the release isn't known.
function listenbrainzCover(info) {
  if (info.caa_id && info.caa_release_mbid) {
    return "https://archive.org/download/mbid-" + info.caa_release_mbid + "/mbid-" + info.caa_release_mbid + "-" + info.caa_id + "_thumb250.jpg";
  }

  return info.release_mbid ? "https://coverartarchive.org/release/" + info.release_mbid + "/front-250" : "";
}

function parseListen(listen) {
  const meta = listen.track_metadata || {};
  const info = meta.additional_info || {};
  const mapped = meta.mbid_mapping || {};
  const recording = mapped.recording_mbid || info.recording_mbid || "";
  const release = mapped.release_mbid || info.release_mbid || "";
  const origin = [info.origin_url, info.spotify_id].filter(function (link) { return /^https?:\/\//i.test(link || ""); })[0] || "";

  return {
    title: meta.track_name || "Unknown track",
    artist: meta.artist_name || "",
    album: meta.release_name || "",
    url: recording ? "https://musicbrainz.org/recording/" + recording : origin || listenbrainzProfile(),
    image: listenbrainzCover({ caa_id: mapped.caa_id, caa_release_mbid: mapped.caa_release_mbid, release_mbid: release }),
    playing: Boolean(listen.playing_now),
    time: listen.listened_at ? Number(listen.listened_at) * 1000 : 0
  };
}

// What is playing right now (if anything), followed by the latest listens.
async function recentTracks(limit) {
  const answers = await Promise.all([
    listenbrainz("/user/{user}/playing-now").catch(function () { return null; }),
    listenbrainz("/user/{user}/listens", { count: limit })
  ]);

  const playing = answers[0] && answers[0].payload && Array.isArray(answers[0].payload.listens) ? answers[0].payload.listens : [];
  const recent = answers[1] && answers[1].payload && Array.isArray(answers[1].payload.listens) ? answers[1].payload.listens : [];

  return playing.slice(0, 1)
    .map(function (listen) { return parseListen(Object.assign({}, listen, { playing_now: true })); })
    .concat(recent.map(parseListen));
}

function timeAgo(time) {
  const minutes = Math.round((Date.now() - time) / 60000);

  if (minutes < 1) {
    return "just now";
  }

  if (minutes < 60) {
    return minutes + " min ago";
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return hours + (hours === 1 ? " hour ago" : " hours ago");
  }

  const days = Math.floor(hours / 24);

  return days + (days === 1 ? " day ago" : " days ago");
}

// The categories inside Writing (the "writingCategories" list in content.js).
function categoryList() {
  if (typeof writingCategories === "undefined" || !Array.isArray(writingCategories)) {
    return [];
  }

  return writingCategories
    .filter(function (category) { return category && category.slug && category.title; })
    .map(function (category) {
      return { slug: slugify(String(category.slug)), title: category.title, intro: category.intro || "" };
    });
}

function categoryFor(slug) {
  let wanted = slug;

  try {
    wanted = decodeURIComponent(slug);
  } catch (error) {
    // Keep it as it is.
  }

  return categoryList().filter(function (category) { return category.slug === wanted; })[0] || null;
}

// In the sidebar, Writing becomes a folder: All, then one page for each category.
function writingNode(item) {
  const categories = categoryList();

  return {
    label: item.label,
    children: [{ label: "All", route: item.route }]
      .concat(categories.map(function (category) {
        return { label: category.title, route: item.route + "/" + category.slug };
      }))
      .concat([{ label: "Archive", route: "archive" }])
  };
}

// The pages shown in the sidebar and on the home page, in order.
function siteNav() {
  const items = [{ label: "Writing", route: "writing" }];

  if (projects.length > 0) {
    items.push({ label: "Projects", route: "projects" });
  }

  if (photoList().length > 0 || autoPhotoSettings()) {
    items.push({ label: "Photos", route: "photos" });
  }

  const library = mediaSettings();

  if (library && !pages.some(function (page) { return page.slug === library.page; })) {
    items.push({ label: library.title, route: library.page });
  }

  listPages().forEach(function (list) {
    items.push({ label: list.title, route: list.slug });
  });

  const listening = musicSettings();

  if (listening && !pages.some(function (page) { return page.slug === listening.page; })) {
    items.push({ label: "Music", route: listening.page });
  }

  [artSettings(), newsletterSettings(), contactSettings(), bookmarkSettings(), changelogSettings(), nowSettings(), friendsSettings(), buttonsSettings(), guestbookSettings()].forEach(function (settings) {
    if (settings && !pages.some(function (page) { return page.slug === settings.page; })) {
      items.push({ label: settings.title, route: settings.page, url: settings.url || "" });
    }
  });

  pages.forEach(function (page) {
    items.push({ label: page.title, route: page.slug });
  });

  if (!(typeof graphPage !== "undefined" && graphPage === false)) {
    items.push({ label: "Graph", route: "graph" });
  }

  items.push({ label: "About", route: "about" });

  return items;
}

// The sidebar as a tree. Pages that share a folder in "navGroups" (content.js) are tucked
// into it. Everything else stays a plain link. The home page still lists every page flat.
const DEFAULT_NAV_GROUPS = [
  { label: "Gallery", routes: ["art", "photos"] },
  { label: "Library", routes: ["media", "music", "bookmarks", "graph"] },
  { label: "Stuff", routes: ["wishlist", "gears"] },
  { label: "Me", routes: ["now", "changelog", "about", "friends", "guestbook", "contact", "newsletter"] }
];

function navGroupList() {
  return typeof navGroups !== "undefined" && Array.isArray(navGroups) ? navGroups : DEFAULT_NAV_GROUPS;
}

// A list of plain links and folders: { label, route } or { label, children: [...] }.
function navTree() {
  const items = siteNav();
  const groups = navGroupList();
  const byRoute = {};
  const groupOf = {};
  const placed = {};
  const tree = [];

  items.forEach(function (item) {
    byRoute[item.route] = item;
  });

  groups.forEach(function (group, index) {
    (group.routes || []).forEach(function (route) {
      if (byRoute[route] && groupOf[route] === undefined) {
        groupOf[route] = index;
      }
    });
  });

  items.forEach(function (item) {
    const index = groupOf[item.route];

    if (index === undefined) {
      tree.push(item.route === "writing" ? writingNode(item) : item);
      return;
    }

    // The folder sits where its first page used to be.
    if (placed[index]) {
      return;
    }

    placed[index] = true;

    const children = groups[index].routes
      .filter(function (route, position, all) {
        return byRoute[route] && groupOf[route] === index && all.indexOf(route) === position;
      })
      .map(function (route) { return byRoute[route]; });

    // A folder with a single page is just that page.
    tree.push(children.length === 1 ? children[0] : { label: groups[index].label, children: children });
  });

  return tree;
}

function navLinkHtml(item) {
  // A page that lives on its own site (like Now) links straight there.
  if (item.url) {
    return '<a href="' + escapeHtml(item.url) + '" data-route="' + escapeHtml(item.route) + '">' + escapeHtml(item.label) + "</a>";
  }

  return '<a href="' + pageUrl("#/" + item.route) + '" data-route="' + escapeHtml(item.route) + '">' + escapeHtml(item.label) + "</a>";
}

function navNodeHtml(node, index) {
  if (!node.children) {
    return navLinkHtml(node);
  }

  const id = "nav-group-" + index;

  return '<div class="nav-group" data-group="' + escapeHtml(node.label) + '">' +
    '<button type="button" class="nav-folder" aria-expanded="false" aria-controls="' + id + '">' +
      '<span class="nav-caret" aria-hidden="true"></span>' + escapeHtml(node.label) +
    "</button>" +
    '<div class="nav-children" id="' + id + '" hidden>' + node.children.map(navLinkHtml).join("") + "</div>" +
  "</div>";
}

// Which folders you left open, remembered between visits.
function readNavOpen() {
  try {
    const saved = JSON.parse(localStorage.getItem("navOpen") || "[]");

    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    return [];
  }
}

function rememberNavFolder(label, open) {
  const list = readNavOpen().filter(function (name) { return name !== label; });

  if (open) {
    list.push(label);
  }

  try {
    localStorage.setItem("navOpen", JSON.stringify(list));
  } catch (error) {
    // Storage can be blocked, so folders simply won't be remembered.
  }
}

function setNavFolder(group, open) {
  group.classList.toggle("is-open", open);
  group.querySelector(".nav-folder").setAttribute("aria-expanded", String(open));
  group.querySelector(".nav-children").hidden = !open;
}

// The time right now, written like "14:32".
function nowTime() {
  const now = new Date();

  return String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
}

// With "arrow" set, the link gets a small arrow after it (link-out for other sites, link-in for this one).
function linkHtml(label, url, arrow) {
  const href = safeUrl(url);
  const isExternal = /^https?:\/\//i.test(href);
  const attributes = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
  const mark = arrow && href !== "#" ? ' class="' + (isExternal ? "link-out" : "link-in") + '"' : "";

  return '<a href="' + escapeHtml(href) + '"' + mark + attributes + ">" + escapeHtml(label) + "</a>";
}


/* ==========================================================================
   Chrome (sidebar, top bar and theme)
   ========================================================================== */

// Pages inside the posts folder set data-root="../" so links still find the site.
const siteRoot = document.body.dataset.root || "";

// Changes every minute. It is added to file names, so a file you update is picked up
// without anyone having to clear their cache.
// Changes every ten minutes, so a visitor's browser keeps its copy of the scripts and styles in between.
const siteVersion = Math.floor(Date.now() / 600000);

function pageUrl(hash) {
  return siteRoot + "index.html" + hash;
}

// Your links plus one to the notes site. Turn the notes link off with:  const notesLink = false;
function sideLinks() {
  const list = socialLinks.slice();
  const url = typeof notesSite === "string" && notesSite.trim() ? notesSite.trim() : "https://notes.jeffnet.blog/";
  const off = typeof notesLink !== "undefined" && notesLink === false;
  const has = list.some(function (item) { return /notes/i.test(item.label) || String(item.url).indexOf("notes.") !== -1; });

  if (!off && !has) { list.unshift({ label: "Notes", url: url }); }

  return list;
}

function chromeHtml() {
  const links = sideLinks().concat(feedLinks()).map(function (item) {
    return "<li>" + linkHtml(item.label, item.url) + "</li>";
  });

  const linksBlock = links.length > 0
    ? `
      <div class="side-links">
        <p class="side-label">Links</p>
        <ul class="social-links">${links.join("")}</ul>
      </div>
    `
    : "";

  const navLinks = navTree().map(navNodeHtml);

  const listening = musicSettings();

  const musicBlock = listening && listening.sidebar
    ? `
      <div class="side-music" id="side-music" hidden>
        <p class="side-label" id="side-music-label">Now playing</p>
        <p class="side-track" id="side-music-track"></p>
      </div>
    `
    : "";

  // The editor can have its own address (writeSite in content.js), like write.jeffnet.blog.
  const editorAddress = typeof writeSite === "string" && writeSite.trim() ? writeSite.trim() : pageUrl("#/write");
  const editorLink = showEditorLink
    ? '<a href="' + escapeHtml(editorAddress) + '" data-route="write">Editor</a>'
    : "";

  return `
    <header class="topbar">
      <a class="site-name" href="${pageUrl("#/")}">${escapeHtml(siteName)}</a>
      <button id="menu-toggle" type="button" aria-expanded="false" aria-controls="sidebar">Menu</button>
    </header>

    <div class="backdrop"></div>

    <button id="side-open" class="side-handle" type="button" aria-label="Show the sidebar" title="Show the sidebar ( [ )">&#9776;</button>

    <aside class="sidebar" id="sidebar">
      <button id="side-close" class="side-handle" type="button" aria-label="Hide the sidebar" title="Hide the sidebar ( [ )">&#8249;</button>
      <a class="site-name" href="${pageUrl("#/")}">${escapeHtml(siteName)}</a>

      <nav class="side-nav">
        <a href="${pageUrl("#/")}" data-route="home">Home</a>
        ${navLinks.join("\n        ")}
        ${editorLink}
      </nav>

      ${musicBlock}

      ${linksBlock}

      <div class="side-footer">
        <button id="theme-toggle" type="button" aria-label="Switch colour theme">Dark</button>
        <p>&copy; ${new Date().getFullYear()} ${escapeHtml(siteName)}</p>
      </div>
    </aside>
  `;
}

useAutoChangelogCache();

document.body.insertAdjacentHTML("afterbegin", chromeHtml());

// The little panda in the browser tab. The file is favicon.png, next to index.html.
if (!document.querySelector('link[rel~="icon"]')) {
  document.head.insertAdjacentHTML("beforeend", '<link rel="icon" type="image/png" href="' + siteRoot + 'favicon.png">');
}

// Styles for the newer features (music, photos, lists, newsletter and more), on every page.
["extras.css", "pages.css", "media.css"].forEach(function (name) {
  if (!document.querySelector('link[href*="' + name + '"]')) {
    document.head.insertAdjacentHTML("beforeend", '<link rel="stylesheet" href="' + siteRoot + name + "?v=" + siteVersion + '">');
  }
});

// Lets feed readers find the RSS feed.
if (feedUrl()) {
  document.head.insertAdjacentHTML(
    "beforeend",
    '<link rel="alternate" type="application/rss+xml" title="' + escapeHtml(siteName) + '" href="' + siteRoot + 'feed.xml">'
  );
}

const menuToggle = document.getElementById("menu-toggle");
const themeToggle = document.getElementById("theme-toggle");


/* Hide or show the sidebar (wide screens). It remembers your choice in this browser. */

function setSidebarHidden(hidden) {
  document.body.classList.toggle("side-collapsed", hidden);

  try {
    localStorage.setItem("sidebar-hidden", hidden ? "1" : "0");
  } catch (error) {}
}

try {
  if (localStorage.getItem("sidebar-hidden") === "1") {
    document.body.classList.add("side-collapsed");
  }
} catch (error) {}

document.getElementById("side-close").addEventListener("click", function () {
  setSidebarHidden(true);
});

document.getElementById("side-open").addEventListener("click", function () {
  setSidebarHidden(false);
});

// Press [ to hide or show the sidebar (not while typing, and not on small screens).
document.addEventListener("keydown", function (event) {
  const target = event.target;
  const typing = target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);

  if (event.key !== "[" || event.ctrlKey || event.metaKey || event.altKey || typing) {
    return;
  }

  if (window.innerWidth <= 860 || document.body.classList.contains("is-home")) {
    return;
  }

  setSidebarHidden(!document.body.classList.contains("side-collapsed"));
});


/* Sidebar menu (small screens) */

function closeMenu() {
  document.body.classList.remove("menu-open");
  menuToggle.setAttribute("aria-expanded", "false");
}

menuToggle.addEventListener("click", function () {
  const isOpen = document.body.classList.toggle("menu-open");

  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

document.querySelector(".backdrop").addEventListener("click", closeMenu);

document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    closeMenu();
  }
});

// Folders open the way you left them.
document.querySelectorAll(".nav-group").forEach(function (group) {
  setNavFolder(group, readNavOpen().indexOf(group.dataset.group) !== -1);
});

document.querySelector(".side-nav").addEventListener("click", function (event) {
  const button = event.target.closest(".nav-folder");

  if (!button) {
    return;
  }

  const group = button.parentElement;
  const open = button.getAttribute("aria-expanded") !== "true";

  setNavFolder(group, open);
  rememberNavFolder(group.dataset.group, open);
});

function setActiveLink(route) {
  markSeen(route);

  document.querySelectorAll(".side-nav a").forEach(function (link) {
    link.classList.toggle("is-active", link.dataset.route === route);
  });

  // The folder that holds the current page opens by itself.
  document.querySelectorAll(".nav-group").forEach(function (group) {
    const holdsPage = Boolean(group.querySelector("a.is-active"));

    group.classList.toggle("has-active", holdsPage);

    // Open if it holds this page or you left it open. Other folders close again.
    setNavFolder(group, holdsPage || readNavOpen().indexOf(group.dataset.group) !== -1);
  });

  syncUpdateDots();
}

startUpdateDots();
syncUpdateDots();


/* Site theme (chosen in the editor, published as theme.json) */

const SITE_THEMES = {
  default: { name: "Classic", light: {}, dark: {} },
  paper: {
    name: "Paper",
    light: { bg: "#f6f1e7", text: "#2b2620", muted: "#7a6f60", border: "#ddd2bd" },
    dark: { bg: "#1c1915", text: "#e9e1d2", muted: "#a09684", border: "#37322a" }
  },
  ink: {
    name: "Ink",
    light: { bg: "#f4f6fa", text: "#1b2333", muted: "#667089", border: "#d9deea" },
    dark: { bg: "#0f1420", text: "#dfe6f5", muted: "#8f9bb8", border: "#232b40" }
  },
  forest: {
    name: "Forest",
    light: { bg: "#f2f5ee", text: "#1f2a1f", muted: "#66765f", border: "#d6dfcf" },
    dark: { bg: "#121a14", text: "#dbe8d9", muted: "#8fa48c", border: "#26352a" }
  },
  rose: {
    name: "Rose",
    light: { bg: "#fbf3f4", text: "#3a2327", muted: "#8a6b70", border: "#ecd6d9" },
    dark: { bg: "#1d1416", text: "#f0dcdf", muted: "#b2959a", border: "#3a2a2d" }
  },
  raybear: {
    name: "Black and green",
    light: { bg: "#fbfbf9", text: "#1f2421", muted: "#6f7a72", border: "#dfe4df" },
    dark: { bg: "#000000", text: "#dedfdd", muted: "#adb5b0", border: "#303a34" }
  },
  mono: {
    name: "Black and white",
    light: { bg: "#ffffff", text: "#000000", muted: "#5c5c5c", border: "#d0d0d0" },
    dark: { bg: "#000000", text: "#ffffff", muted: "#a0a0a0", border: "#2e2e2e" }
  },
  terminal: {
    name: "Terminal",
    font: "mono",
    light: { bg: "#f1f3ef", text: "#14281a", muted: "#4d6a54", border: "#c8d4c9" },
    dark: { bg: "#080b09", text: "#7dffa0", muted: "#4fb86c", border: "#1b3523" }
  }
};

const SITE_FONTS = {
  serif: "",
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  georgia: 'Georgia, "Times New Roman", serif',
  special: '"Special Elite", "Courier New", Courier, monospace'
};

// Headings can have their own font. These are rough, ink-bled sans faces from Google Fonts.
const SITE_HEADINGS = {
  distressed: { name: "Rubik Distressed (ink-bled)", family: '"Rubik Distressed", "Rubik", sans-serif' },
  dirt: { name: "Rubik Dirt (rough)", family: '"Rubik Dirt", "Rubik", sans-serif' },
  wet: { name: "Rubik Wet Paint (dripping)", family: '"Rubik Wet Paint", "Rubik", sans-serif' },
  plain: { name: "Rubik (clean sans)", family: '"Rubik", sans-serif' }
};

const SITE_FONT_FILES = {
  special: "Special+Elite",
  distressed: "Rubik+Distressed",
  dirt: "Rubik+Dirt",
  wet: "Rubik+Wet+Paint",
  plain: "Rubik:wght@500;700"
};

function mixHex(a, b, amount) {
  function parts(hex) {
    const h = String(hex).replace("#", "");

    return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16) || 0; });
  }

  const x = parts(a);
  const y = parts(b);

  return "#" + x.map(function (v, i) {
    return Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, "0");
  }).join("");
}

function customColors(page, text) {
  return { bg: page, text: text, muted: mixHex(page, text, 0.55), border: mixHex(page, text, 0.14) };
}


// "Project page" layout: a big tight title, a monospace contents bar, accent headings, code chips,
// plain tables and accordions, and a small picture beside the intro. Chosen per post in the theme panel.
function docLayoutCss(area) {
  const A = area;
  const MONO = "var(--font-mono, ui-monospace, Menlo, Consolas, monospace)";

  return [
    A + " h1{letter-spacing:-.055em;font-size:clamp(2.2rem,6vw,3.6rem);line-height:1.07;margin:6px 0 16px}",
    A + " h2{color:var(--accent);font-size:1.6rem;letter-spacing:-.025em;line-height:1.25;margin:50px 0 14px}",
    A + " h3{letter-spacing:-.02em}",
    A + " strong{color:var(--text)}",
    A + " .meta{font:14px/1.65 " + MONO + ";color:var(--muted);padding:0 0 12px;border-bottom:1px solid var(--border);margin-bottom:6px}",
    A + " .cover{float:right;width:26%;margin:26px 0 12px 16px}",
    A + " .cover img{width:100%;display:block;border-radius:0}",
    A + " .toc{clear:both;border:0;border-block:1px solid var(--border);border-radius:0;padding:14px 0;margin:28px 0 8px;background:none}",
    A + " .toc-title{display:none}",
    A + " .toc ol{display:flex;flex-wrap:wrap;gap:8px 22px;margin:0;padding:0;list-style:none}",
    A + " .toc li{margin:0}",
    A + " .toc a{font:14px/1.65 " + MONO + ";text-decoration:none}",
    A + " code{font:.88em/1.6 " + MONO + ";color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);padding:2px 5px;border-radius:4px;overflow-wrap:anywhere}",
    A + " pre{border:1px solid var(--border);background:color-mix(in srgb,var(--accent) 7%,transparent);border-radius:10px;padding:16px;overflow:auto}",
    A + " pre code{background:none;padding:0;color:inherit}",
    A + " table{width:100%;border-collapse:collapse;font-size:.93rem;table-layout:fixed}",
    A + " th,td{padding:12px 7px;text-align:left;vertical-align:top;border-bottom:1px solid var(--border);overflow-wrap:anywhere}",
    A + " th{font:13px " + MONO + ";color:var(--muted);font-weight:400}",
    A + " details{border-top:1px solid var(--border)}",
    A + " details:last-of-type{border-bottom:1px solid var(--border)}",
    A + " summary{font:15px " + MONO + ";color:var(--accent);cursor:pointer;padding:15px 0}",
    A + " summary:hover{color:var(--text)}",
    "@media(max-width:570px){" + A + " .cover{float:none;width:140px;margin:24px auto 10px}" + A + " td," + A + " th{padding:10px 3px}}"
  ].join("\n");
}

function siteThemeCss(theme, scope) {
  let preset = SITE_THEMES[theme && theme.preset] || SITE_THEMES.default;

  if (theme && theme.preset === "custom" && theme.colors) {
    const k = theme.colors;

    preset = { light: customColors(k.lightBg, k.lightText), dark: customColors(k.darkBg, k.darkText) };
  }

  const fontKey = theme && theme.font && theme.font !== "auto" ? theme.font : preset.font || "serif";
  const font = SITE_FONTS[fontKey] || "";
  const target = scope || ":root";
  const darkTarget = scope ? ':root[data-theme="dark"] ' + scope : ':root[data-theme="dark"]';
  const paint = scope ? "background:var(--bg);color:var(--text);" : "";

  function block(selector, colors) {
    const rules = Object.keys(colors).map(function (key) { return "--" + key + ":" + colors[key] + ";"; }).join("");

    return rules ? selector + "{" + rules + paint + "}" : "";
  }

  const head = SITE_HEADINGS[theme && theme.heading];
  const headScope = scope || "main, article, .view";
  const headRule = head
    ? headScope.split(",").map(function (part) {
      return ["h1", "h2", "h3", "h4"].map(function (tag) { return part.trim() + " " + tag; }).join(",");
    }).join(",") + "{font-family:" + head.family + ";font-weight:400;letter-spacing:.01em;}"
    : "";

  const doc = theme && theme.layout === "doc" ? docLayoutCss(scope || "main") : "";

  return block(target, preset.light) + block(darkTarget, preset.dark) + doc +
    (font ? target + "{--font-serif:" + font + ";" + (scope ? "font-family:" + font + ";" : "") + "}" : "") + headRule;
}

// The Google Fonts address for the fonts a theme uses ("" if it uses none).
function themeFontHref(theme) {
  const preset = SITE_THEMES[theme && theme.preset];
  const bodyKey = theme && theme.font && theme.font !== "auto" ? theme.font : preset && preset.font;
  const wanted = [bodyKey, theme && theme.heading].filter(function (key) { return key && SITE_FONT_FILES[key]; });

  return wanted.length ? "https://fonts.googleapis.com/css2?" + wanted.map(function (key) { return "family=" + SITE_FONT_FILES[key]; }).join("&") + "&display=swap" : "";
}

// Loads the Google fonts a theme asks for (used by the editor's preview).
function loadThemeFonts(theme) {
  const href = themeFontHref(theme);
  const id = "site-theme-fonts";
  const old = document.getElementById(id);

  if (!href) {
    if (old) { old.remove(); }

    return;
  }

  if (old && old.href === href) { return; }

  if (old) { old.remove(); }

  const link = document.createElement("link");

  link.id = id;
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

// The theme belongs to blog posts only. On a post page it covers the page; in the editor it covers the preview.
function applySiteTheme(theme, scope) {
  let tag = document.getElementById("site-theme");

  if (!tag) {
    tag = document.createElement("style");
    tag.id = "site-theme";
    document.head.appendChild(tag);
  }

  tag.textContent = siteThemeCss(theme, scope);
  loadThemeFonts(theme);
}




/* Theme */

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeToggle.textContent = theme === "dark" ? "Light" : "Dark";
  syncCommentsTheme(theme);
}

function getSavedTheme() {
  try {
    return localStorage.getItem("theme");
  } catch (error) {
    return null;
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem("theme", theme);
  } catch (error) {
    // Storage can be blocked, so the theme simply won't be remembered.
  }
}

themeToggle.addEventListener("click", function () {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";

  applyTheme(next);
  saveTheme(next);
});

// The site opens in light mode until you switch it.
applyTheme(getSavedTheme() || "light");


/* Now playing line in the sidebar */

async function updateSidebarMusic() {
  const box = document.getElementById("side-music");

  if (!box) {
    return;
  }

  try {
    const tracks = await recentTracks(1);
    const track = tracks[0];

    if (!track) {
      box.hidden = true;
      return;
    }

    const label = document.getElementById("side-music-label");
    const line = document.getElementById("side-music-track");

    label.innerHTML = track.playing
      ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>Now playing'
      : "Last played" + (track.time ? " " + timeAgo(track.time) : "");

    line.innerHTML = linkHtml(track.artist ? track.title + " – " + track.artist : track.title, track.url);
    box.hidden = false;
  } catch (error) {
    // If Last.fm can't be reached, the line simply stays hidden.
    box.hidden = true;
  }
}

if (document.getElementById("side-music")) {
  updateSidebarMusic();

  setInterval(function () {
    if (!document.hidden) {
      updateSidebarMusic();
    }
  }, 60000);
}


/* Visit counts (GoatCounter: free, no cookies, no tracking of people).
   Turned on by "analytics" in content.js. Nothing loads until you fill in your code. */

function analyticsCode() {
  const code = typeof analytics !== "undefined" && analytics ? String(analytics.goatcounter || "").trim() : "";

  return /^[a-z0-9-]+$/i.test(code) ? code : "";
}

let analyticsLoaded = false;
let analyticsPending = "";

// Opening your site once with ?nocount at the end stops this browser from counting your own visits.
function startAnalytics() {
  const code = analyticsCode();

  if (!code) {
    return;
  }

  try {
    if (/[?&]nocount\b/.test(window.location.search)) {
      localStorage.setItem("skipgc", "t");
    }
  } catch (error) {
    // Storage can be blocked. Counting then simply carries on.
  }

  // Post pages are real pages, so they are counted when they load. The rest of the site is
  // one page that changes, so the router tells the counter about each page by hand.
  window.goatcounter = { no_onload: document.body.dataset.page !== "post" };

  const script = document.createElement("script");

  script.async = true;
  script.src = "https://gc.zgo.at/count.js";
  script.setAttribute("data-goatcounter", "https://" + code + ".goatcounter.com/count");

  script.addEventListener("load", function () {
    analyticsLoaded = true;

    if (analyticsPending) {
      trackPage(analyticsPending);
    }
  });

  document.head.appendChild(script);
}

function trackPage(path) {
  if (!analyticsCode()) {
    return;
  }

  if (!analyticsLoaded || !window.goatcounter || typeof window.goatcounter.count !== "function") {
    analyticsPending = path;
    return;
  }

  analyticsPending = "";
  window.goatcounter.count({ path: path, title: document.title });
}

startAnalytics();


/* "Page not found": the doodle and the words. Used by the 404 page and by unknown addresses inside the site. */

function notFoundHtml() {
  return '<section class="page notfound">' +
    "<h1>Page not found</h1>" +
    '<svg class="notfound-art" role="img" aria-label="A confused doodle person with a magnifying glass, looking for a page that is not there" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 300" width="900" height="300"><defs><filter id="nfw" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="2" seed="14" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="8"/></filter></defs><g filter="url(#nfw)" fill="none" stroke="#7d7d7d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><circle cx="250" cy="112" r="26"/><circle cx="241" cy="112" r="7" stroke-width="3"/><circle cx="261" cy="113" r="7" stroke-width="3"/><path d="M248,112 L254,113" stroke-width="3"/><path d="M240,130 Q250,122 262,131" stroke-width="3"/><path d="M224,106 L228,80 L240,92 L246,76 L256,91 L266,78 L276,108" stroke-width="3.5"/><path d="M250,138 L246,214 M247,158 L306,182 M247,160 L212,196 M246,214 L222,280 M246,214 L280,280"/><path d="M222,280 L204,282 M280,280 L300,282"/><circle cx="356" cy="146" r="36" fill="#e6333f" fill-opacity=".22"/><circle cx="356" cy="146" r="36"/><path d="M306,182 L330,170" stroke-width="7"/><path d="M340,128 Q350,118 364,122" stroke-width="3"/><path d="M196,52 Q210,36 226,46 Q236,56 224,64 Q214,68 212,58" stroke-width="3.5"/><path d="M286,60 L300,44 M296,72 L316,62" stroke-width="3.5"/><path d="M540,58 L672,54 L712,96 L710,262 L542,268Z" stroke-dasharray="3 12" stroke-width="5"/><path d="M672,54 L674,98 L712,96" stroke-dasharray="3 10" stroke-width="4"/><path d="M590,122 Q588,92 622,94 Q656,96 650,126 Q646,144 624,154 Q620,162 622,174" stroke="#e6333f" stroke-width="8"/><circle cx="622" cy="206" r="7" fill="#e6333f" stroke="#e6333f"/><path d="M572,236 L600,235 M616,236 L660,234" stroke-dasharray="2 9" stroke-width="4"/><path d="M426,268 Q412,252 426,240 Q442,230 456,242 Q468,256 452,270 Q440,276 426,268Z M430,252 L444,258 M440,242 L448,252"/><path d="M770,226 Q750,218 752,240 Q756,258 776,252 L792,246" /><path d="M826,262 L842,256 Q864,252 862,232 Q858,214 836,222" /><path d="M800,230 L808,222 M812,246 L822,252 M806,238 L818,236" stroke="#e6333f" stroke-width="4"/><path d="M760,60 L772,48 M776,80 L796,76 M752,86 L764,100" stroke-width="3.5"/></g></svg>' +
    "<p>That page doesn't exist, or it has moved. Try the " + '<a href="' + pageUrl("#/") + '">home page</a>' + " or the " + '<a href="' + pageUrl("#/writing") + '">writing</a>' + ".</p>" +
  "</section>";
}


/* Copy text to the clipboard. Returns true if it worked. */

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    // Fall back to a hidden text box.
  }

  const area = document.createElement("textarea");
  let ok = false;

  area.value = text;
  area.setAttribute("readonly", "");
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.appendChild(area);
  area.select();

  try {
    ok = document.execCommand("copy");
  } catch (error) {
    ok = false;
  }

  area.remove();

  return ok;
}


/* Post pages: share buttons and a reading progress bar */

function shareUrl() {
  const base = feedUrl();

  return base ? base + window.location.pathname : window.location.href.split("#")[0].split("?")[0];
}

function shareHtml(title) {
  const url = shareUrl();
  const x = "https://x.com/intent/post?text=" + encodeURIComponent(title) + "&url=" + encodeURIComponent(url);
  const whatsapp = "https://wa.me/?text=" + encodeURIComponent(title + " " + url);
  const more = navigator.share ? '<button type="button" class="share-more">More…</button>' : "";

  return '<div class="share" role="group" aria-label="Share this post">' +
    '<span class="share-label">Share</span>' +
    '<button type="button" class="share-copy">Copy link</button>' +
    '<a href="' + escapeHtml(x) + '" target="_blank" rel="noopener noreferrer">X</a>' +
    '<a href="' + escapeHtml(whatsapp) + '" target="_blank" rel="noopener noreferrer">WhatsApp</a>' +
    more +
  "</div>";
}

document.addEventListener("click", async function (event) {
  const target = event.target.closest ? event.target.closest(".share-copy, .share-more") : null;

  if (!target) {
    return;
  }

  const heading = document.querySelector(".article h1");
  const title = heading ? heading.textContent : document.title;

  if (target.classList.contains("share-more")) {
    try {
      await navigator.share({ title: title, url: shareUrl() });
    } catch (error) {
      // The visitor closed the share sheet.
    }

    return;
  }

  const ok = await copyToClipboard(shareUrl());

  target.textContent = ok ? "Link copied" : "Press Ctrl+C";

  setTimeout(function () {
    target.textContent = "Copy link";
  }, 1800);
});

// A thin line at the top of the screen that fills as you read down the post.
function startReadProgress(article) {
  const bar = document.createElement("div");

  bar.className = "read-progress";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = "<i></i>";
  document.body.appendChild(bar);

  const fill = bar.firstChild;
  let waiting = false;

  function update() {
    waiting = false;

    const box = article.getBoundingClientRect();
    const length = box.height - window.innerHeight;
    const done = length > 0 ? Math.min(1, Math.max(0, -box.top / length)) : 0;

    fill.style.transform = "scaleX(" + done + ")";
  }

  function ask() {
    if (!waiting) {
      waiting = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  window.addEventListener("load", ask);
  update();
}


/* The "Copy" button on code blocks (posts and pages) */

document.addEventListener("click", function (event) {
  const button = event.target.closest ? event.target.closest(".code-copy") : null;

  if (!button) {
    return;
  }

  const code = button.parentElement.querySelector("code");
  const text = code ? code.textContent : "";

  function done(ok) {
    button.textContent = ok ? "Copied" : "Press Ctrl+C";

    setTimeout(function () {
      button.textContent = "Copy";
    }, 1600);
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    return;
  }

  const area = document.createElement("textarea");

  area.value = text;
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.appendChild(area);
  area.select();

  let ok = false;

  try {
    ok = document.execCommand("copy");
  } catch (error) {
    ok = false;
  }

  area.remove();
  done(ok);
});


/* A drawing of dots and lines that you can drag, zoom and click. Used by the editor's Graph tab
   and by the Connections box at the end of a post. */

function createGraph(options) {
  const canvas = options.canvas;
  const ctx = canvas.getContext("2d");
  let nodes = [];
  let edges = [];
  let shown = [];
  let shownEdges = [];
  let view = { x: 0, y: 0, k: 1 };
  let hover = null;
  let drag = null;
  let pan = null;
  let heat = 1;
  let fitted = false;
  let width = 0;
  let height = 0;

  function radius(node) {
    return 5 + 2.2 * Math.sqrt(node.degree);
  }

  function query() {
    return options.search ? options.search.value.trim().toLowerCase() : "";
  }

  function refilter() {
    const keepLoose = options.loose ? options.loose.checked : true;

    shown = nodes.filter(function (node) { return keepLoose || node.degree > 0; });

    const keys = {};

    shown.forEach(function (node) { keys[node.key] = true; });
    shownEdges = edges.filter(function (edge) { return keys[edge.a.key] && keys[edge.b.key]; });
    heat = Math.max(heat, 0.5);

    const loose = nodes.filter(function (node) { return node.degree === 0; }).length;

    if (options.info) options.info.textContent = shown.length + " shown, " + shownEdges.length + (shownEdges.length === 1 ? " link" : " links") + (keepLoose || !loose ? "" : ", " + loose + " with no links hidden");
  }

  function setData(data) {
    const old = {};

    nodes.forEach(function (node) { old[node.key] = node; });

    nodes = data.nodes.map(function (node, index) {
      const before = old[node.key];
      const angle = index * 2.399963;
      const spread = 40 + 18 * Math.sqrt(index);

      node.x = before ? before.x : Math.cos(angle) * spread;
      node.y = before ? before.y : Math.sin(angle) * spread;
      node.vx = 0;
      node.vy = 0;
      return node;
    });

    edges = data.edges;
    fitted = Boolean(Object.keys(old).length);
    heat = 1;
    refilter();
  }

  function tick() {
    if (heat < 0.01 && !drag) {
      return;
    }

    for (let i = 0; i < shown.length; i++) {
      const a = shown[i];

      for (let j = i + 1; j < shown.length; j++) {
        const b = shown[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;

        if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
        if (d2 > 90000) { continue; }

        const force = 1400 / d2;
        const d = Math.sqrt(d2);

        a.vx += dx / d * force; a.vy += dy / d * force;
        b.vx -= dx / d * force; b.vy -= dy / d * force;
      }
    }

    shownEdges.forEach(function (edge) {
      const dx = edge.b.x - edge.a.x;
      const dy = edge.b.y - edge.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const pull = (d - 80) * 0.02;

      edge.a.vx += dx / d * pull; edge.a.vy += dy / d * pull;
      edge.b.vx -= dx / d * pull; edge.b.vy -= dy / d * pull;
    });

    shown.forEach(function (node) {
      node.vx -= node.x * 0.004;
      node.vy -= node.y * 0.004;

      if (drag && drag.node === node) {
        node.vx = 0; node.vy = 0;
        return;
      }

      node.x += node.vx * heat;
      node.y += node.vy * heat;
      node.vx *= 0.8;
      node.vy *= 0.8;
    });

    heat *= 0.992;
  }

  function fit() {
    if (!shown.length || !width) {
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    shown.forEach(function (node) {
      minX = Math.min(minX, node.x); maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y); maxY = Math.max(maxY, node.y);
    });

    const k = Math.min(1.6, Math.max(0.2, Math.min((width - 120) / Math.max(1, maxX - minX), (height - 120) / Math.max(1, maxY - minY))));

    view = { k: k, x: width / 2 - (minX + maxX) / 2 * k, y: height / 2 - (minY + maxY) / 2 * k };
  }

  function colors() {
    const css = getComputedStyle(document.documentElement);
    const dark = document.documentElement.getAttribute("data-theme") === "dark";

    return {
      text: css.getPropertyValue("--text").trim() || "#222",
      muted: css.getPropertyValue("--muted").trim() || "#777",
      line: css.getPropertyValue("--border").trim() || "#ddd",
      bg: css.getPropertyValue("--bg").trim() || "#fff",
      note: dark ? "#8fa8ff" : "#4f6df0",
      post: css.getPropertyValue("--text").trim() || "#222"
    };
  }

  function neighbours(node) {
    const set = {};

    set[node.key] = true;
    shownEdges.forEach(function (edge) {
      if (edge.a === node) { set[edge.b.key] = true; }
      if (edge.b === node) { set[edge.a.key] = true; }
    });

    return set;
  }

  function draw() {
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    if (!w || !h) {
      return;
    }

    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }

    width = w;
    height = h;

    if (!fitted && shown.length) {
      for (let i = 0; i < 120; i++) { tick(); }
      fit();
      fitted = true;
    }

    const c = colors();
    const q = query();
    const focus = hover ? neighbours(hover) : null;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(view.x, view.y);
    ctx.scale(view.k, view.k);

    shownEdges.forEach(function (edge) {
      const lit = focus && focus[edge.a.key] && focus[edge.b.key] && (edge.a === hover || edge.b === hover);

      ctx.globalAlpha = focus ? (lit ? 1 : 0.08) : 0.5;
      ctx.strokeStyle = lit ? c.text : c.muted;
      ctx.lineWidth = (lit ? 1.6 : 1) / view.k;
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);
      ctx.stroke();
    });

    ctx.font = (12 / view.k) + "px Georgia, serif";
    ctx.textAlign = "center";

    shown.forEach(function (node) {
      const match = q && node.label.toLowerCase().indexOf(q) !== -1;
      const dim = (focus && !focus[node.key]) || (q && !match);
      const r = radius(node);

      ctx.globalAlpha = dim ? 0.15 : 1;
      ctx.fillStyle = node.kind === "post" ? c.post : node.kind === "here" ? c.text : c.note;
      ctx.beginPath();

      if (node.kind === "post") {
        ctx.rect(node.x - r, node.y - r, r * 2, r * 2);
      } else {
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      }

      ctx.fill();

      if (match || node === hover || (focus && focus[node.key]) || (view.k > 0.7 && !dim)) {
        ctx.fillStyle = c.text;
        ctx.fillText(node.label.length > 28 ? node.label.slice(0, 27) + "…" : node.label, node.x, node.y + r + 14 / view.k);
      }
    });

    ctx.globalAlpha = 1;
  }

  function point(event) {
    const box = canvas.getBoundingClientRect();

    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function nodeAt(p) {
    const x = (p.x - view.x) / view.k;
    const y = (p.y - view.y) / view.k;
    let best = null;

    shown.forEach(function (node) {
      const r = radius(node) + 4 / view.k;

      if ((node.x - x) * (node.x - x) + (node.y - y) * (node.y - y) <= r * r) {
        best = node;
      }
    });

    return best;
  }

  canvas.addEventListener("pointerdown", function (event) {
    const p = point(event);
    const node = nodeAt(p);

    canvas.setPointerCapture(event.pointerId);

    if (node) {
      drag = { node: node, moved: 0, start: p };
    } else {
      pan = { x: p.x, y: p.y, vx: view.x, vy: view.y };
    }
  });

  canvas.addEventListener("pointermove", function (event) {
    const p = point(event);

    if (drag) {
      drag.moved = Math.max(drag.moved, Math.abs(p.x - drag.start.x) + Math.abs(p.y - drag.start.y));
      drag.node.x = (p.x - view.x) / view.k;
      drag.node.y = (p.y - view.y) / view.k;
      heat = Math.max(heat, 0.4);
    } else if (pan) {
      view.x = pan.vx + p.x - pan.x;
      view.y = pan.vy + p.y - pan.y;
    } else {
      hover = nodeAt(p);
      canvas.style.cursor = hover ? "pointer" : "grab";
    }
  });

  canvas.addEventListener("pointerup", function () {
    if (drag && drag.moved < 5) {
      options.open(drag.node);
    }

    drag = null;
    pan = null;
  });

  canvas.addEventListener("pointerleave", function () { hover = null; });

  // A finger that starts scrolling the page takes the pointer away: let go of whatever was held.
  canvas.addEventListener("pointercancel", function () { drag = null; pan = null; hover = null; });

  canvas.addEventListener("wheel", function (event) {
    // On a post page the wheel keeps scrolling the page. Hold Ctrl (or ⌘) to zoom.
    if (options.zoomWithKey && !(event.ctrlKey || event.metaKey)) {
      return;
    }

    event.preventDefault();

    const p = point(event);
    const next = Math.min(4, Math.max(0.15, view.k * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));

    view.x = p.x - (p.x - view.x) * next / view.k;
    view.y = p.y - (p.y - view.y) * next / view.k;
    view.k = next;
  }, { passive: false });

  if (options.search) options.search.addEventListener("input", function () { heat = Math.max(heat, 0.1); });
  if (options.loose) options.loose.addEventListener("change", function () { refilter(); });
  if (options.fit) options.fit.addEventListener("click", function () { fit(); });

  function frame() {
    if (!canvas.isConnected) {
      return;
    }

    if (canvas.offsetParent !== null) {
      tick();
      draw();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  return { setData: setData, refit: function () { fitted = false; } };
}


/* The small graph at the end of a post: the notes and posts it connects to. */

function ensurePostSide(article) {
  let side = article.querySelector(".post-side");

  if (!side) {
    side = document.createElement("aside");
    side.className = "post-side";
    article.appendChild(side);

    const top = article.querySelector(".cover") || article.querySelector(".meta") || article.querySelector("h1");

    if (top) {
      side.style.setProperty("--links-top", top.offsetTop + top.offsetHeight + 24 + "px");
    }
  }

  return side;
}

function showPostGraph(article) {
  const holder = document.getElementById("post-graph");
  let data = null;

  try {
    data = holder ? JSON.parse(holder.textContent) : null;
  } catch (error) {
    data = null;
  }

  if (!data || !Array.isArray(data.nodes) || data.nodes.length === 0) {
    return;
  }

  ensurePostSide(article).insertAdjacentHTML("beforeend",
    '<section class="post-graph" aria-label="Connections"><h2 class="side-label">neighbourhood</h2>' +
    '<canvas id="pg-canvas" class="pg-canvas"></canvas></section>');

  const nodes = [{ key: "here", kind: "here", label: String(data.title || "This post"), url: "", degree: data.nodes.length }];
  const edges = [];

  data.nodes.forEach(function (item, index) {
    const node = { key: "x" + index, kind: item.kind === "post" ? "post" : "note", label: String(item.label || ""), url: String(item.url || ""), degree: 1 };

    nodes.push(node);
    edges.push({ a: nodes[0], b: node });
  });

  const graph = createGraph({
    canvas: document.getElementById("pg-canvas"),
    zoomWithKey: true,
    open: function (node) {
      if (!node.url) {
        return;
      }

      if (/^https?:/i.test(node.url)) {
        window.open(safeUrl(node.url), "_blank", "noopener");
      } else {
        window.location.href = node.url;
      }
    }
  });

  graph.setData({ nodes: nodes, edges: edges });
}



// A small list of the links used in a post. On wide screens it sits beside the writing; on phones and
// narrow windows it comes after the writing. Turn it off with:  const postLinks = false;
function addPostLinks(article) {
  if (typeof postLinks !== "undefined" && postLinks === false) { return; }
  if (!article || article.querySelector(".post-links")) { return; }

  const seen = {};
  const items = [];

  article.querySelectorAll("a[href]").forEach(function (link) {
    if (link.closest(".toc, .meta, h1, .post-links, .cover")) { return; }

    const href = link.getAttribute("href") || "";

    if (!href || href.charAt(0) === "#" || /^javascript:/i.test(href) || seen[href]) { return; }

    seen[href] = true;

    let host = "";

    try { host = new URL(link.href, location.href).hostname.replace(/^www\./, ""); } catch (error) { host = ""; }

    if (host === location.hostname) { host = ""; }

    const label = (link.textContent || "").trim() || host || href;

    items.push('<li><a href="' + escapeHtml(href) + '"' + (link.target ? ' target="' + escapeHtml(link.target) + '" rel="noopener"' : "") + ">" + escapeHtml(label) + "</a>" +
      (host ? "<span>" + escapeHtml(host) + "</span>" : "") + "</li>");
  });

  if (items.length === 0) { return; }

  const box = document.createElement("aside");

  box.className = "post-links";
  box.setAttribute("aria-label", "Links in this post");
  box.innerHTML = '<h2 class="side-label">sources</h2><ol>' + items.join("") + "</ol>";
  ensurePostSide(article).insertBefore(box, ensurePostSide(article).firstChild);
}

/* Blog post pages */

if (document.body.dataset.page === "post") {
  setActiveLink("writing");

  const signup = newsletterSettings();
  const article = document.querySelector(".article");

  // A post that is scheduled for later says so, until its time comes.
  const publishAt = document.body.dataset.publish || "";
  const notYet = Boolean(publishAt) && publishAt > nowStamp();

  if (notYet && article) {
    article.innerHTML = "<h1>Not published yet</h1>" +
      '<span class="meta">This post is scheduled for ' + escapeHtml(formatDate(publishAt.slice(0, 10), publishAt.slice(11))) + ".</span>" +
      "<p>Come back then.</p>";
    document.title = "Not published yet | " + siteName;
  }

  if (signup && signup.posts && article && !notYet) {
    article.insertAdjacentHTML("afterend", newsletterBlockHtml(signup));
  }

  if (article && !notYet) {
    const heading = article.querySelector("h1");

    article.insertAdjacentHTML("afterend", shareHtml(heading ? heading.textContent : document.title));
    startReadProgress(article);
  }

  if (article && !notYet) {
    showPostGraph(article);
  }

  if (!notYet) {
    addTableOfContents(article);
    addPostLinks(article);
  }

  // Posts have their own cover picture, so a banner is only added if "post" is set in "banners".
  const postBanner = !bannersHidden("post") && typeof banners !== "undefined" && banners && typeof banners.post === "string" ? banners.post.trim() : "";

  if (postBanner && article && !notYet) {
    const title = article.querySelector("h1");
    const after = title && title.nextElementSibling && title.nextElementSibling.classList.contains("meta")
      ? title.nextElementSibling
      : title;

    if (after) {
      after.insertAdjacentHTML("afterend", bannerHtml(postBanner));
    }
  }

  // Comments go under the post (and its sign-up form), above "Back to all posts".
  const commentConfig = commentSettings();

  if (commentConfig && article && !notYet) {
    const backLink = document.querySelector(".back-link");
    const commentsHtml =
      '<section class="comments" id="comments">' +
        '<h2 class="comments-title">Comments</h2>' +
        '<p class="comments-note">You can comment with a GitHub account.</p>' +
        '<div id="comments-box"></div>' +
      "</section>";

    if (backLink) {
      backLink.insertAdjacentHTML("beforebegin", commentsHtml);
    } else {
      article.insertAdjacentHTML("afterend", commentsHtml);
    }

    loadComments(commentConfig);
  }
}

// The comment box follows the site's light and dark theme.
function commentsThemeName(theme) {
  return theme === "dark" ? "noborder_dark" : "noborder_light";
}

function syncCommentsTheme(theme) {
  const frame = document.querySelector("iframe.giscus-frame");

  if (frame && frame.contentWindow) {
    frame.contentWindow.postMessage({ giscus: { setConfig: { theme: commentsThemeName(theme) } } }, "https://giscus.app");
  }
}

// Every post gets its own discussion, named after the post's address (posts/<this part>.html).
// The Guestbook passes its own name instead ("term"), so it has one discussion of its own.
function loadComments(settings, term) {
  let slug = term || (window.location.pathname.split("/").pop() || "").replace(/\.html?$/i, "");

  if (!term) {
    try {
      slug = decodeURIComponent(slug);
    } catch (error) {
      // Keep the address as it is.
    }
  }

  const box = document.getElementById("comments-box");

  if (!slug || !box) {
    return;
  }

  const attributes = {
    "data-repo": settings.repo,
    "data-repo-id": settings.repoId,
    "data-category": settings.category,
    "data-category-id": settings.categoryId,
    "data-mapping": "specific",
    "data-term": slug,
    "data-strict": "0",
    "data-reactions-enabled": settings.reactions ? "1" : "0",
    "data-emit-metadata": "0",
    "data-input-position": "top",
    "data-theme": commentsThemeName(document.documentElement.getAttribute("data-theme")),
    "data-lang": settings.lang,
    "data-loading": "lazy"
  };

  const script = document.createElement("script");

  script.src = "https://giscus.app/client.js";
  script.async = true;
  script.crossOrigin = "anonymous";

  Object.keys(attributes).forEach(function (name) {
    script.setAttribute(name, attributes[name]);
  });

  box.appendChild(script);
}


/* Newsletter sign-up: the form opens Buttondown in a new tab, so say what to do next. */

document.addEventListener("submit", function (event) {
  const form = event.target;

  if (!form.matches || !form.matches("[data-signup]")) {
    return;
  }

  const note = form.querySelector("[data-signup-note]");

  setTimeout(function () {
    form.reset();

    if (note) {
      note.textContent = "Almost there. Check your inbox to confirm your email.";
    }
  }, 300);
});

/* The little pond: fish that swim behind the page and eat the bubbles you click. Turn it off with
   const pond = false;  in content.js, or change the number of fish with  const pond = { fish: 3 }; */

if (typeof pond === "undefined" || pond !== false) {
  window.pondOptions = typeof pond === "object" && pond ? pond : {};

  const pondScript = document.createElement("script");

  pondScript.src = siteRoot + "pond.js?v=" + siteVersion;
  pondScript.defer = true;
  document.head.appendChild(pondScript);
}

// The sidebar's scrollbar only shows while it is being scrolled.
(function () {
  const side = document.querySelector(".sidebar");
  let timer = 0;

  if (!side) { return; }

  side.addEventListener("scroll", function () {
    side.classList.add("is-scrolling");
    clearTimeout(timer);
    timer = setTimeout(function () { side.classList.remove("is-scrolling"); }, 700);
  }, { passive: true });
})();
