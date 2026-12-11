/* Tiny markdown renderer shared by the note page and the editor preview. */
    function esc(text) {
      return String(text).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }

    function fixLink(url) {
      url = url.trim();

      if (/^javascript:|^data:|^vbscript:/i.test(url.replace(/[\u0000- ]/g, ""))) { return "#"; }

      return url;
    }

    function inline(text) {
      var saved = [];

      function keep(html) { saved.push(html); return "\u0000" + (saved.length - 1) + "\u0000"; }

      var out = text.replace(/`([^`]+)`/g, function (m, code) { return keep("<code>" + esc(code) + "</code>"); });

      out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, url) {
        return keep('<img src="' + esc(fixLink(url)) + '" alt="' + esc(alt) + '" loading="lazy">');
      });
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
        var href = fixLink(url);
        var outside = /^https?:/i.test(href) && location.host !== (href.split("/")[2] || "");

        return keep('<a href="' + esc(href) + '"' + (outside ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + esc(label) + "</a>");
      });
      out = out.replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, function (url) {
        return keep('<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + "</a>");
      });

      out = esc(out).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");

      return out.replace(/\u0000(\d+)\u0000/g, function (m, i) { return saved[Number(i)]; });
    }

    function markdown(text) {
      var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
      var out = [];
      var i = 0;
      var startOfBlock = /^(```|#{1,3}\s|>|---+\s*$|\s*[-*]\s+|\s*\d+[.)]\s+)/;

      while (i < lines.length) {
        var line = lines[i];

        if (!line.trim()) { i++; continue; }

        if (/^```/.test(line)) {
          var code = [];

          i++;
          while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
          i++;
          out.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>");
          continue;
        }

        var heading = line.match(/^(#{1,3})\s+(.*)$/);

        if (heading) {
          var level = Math.max(2, heading[1].length + 1);

          out.push("<h" + level + ">" + inline(heading[2]) + "</h" + level + ">");
          i++;
          continue;
        }

        if (/^---+\s*$/.test(line)) { out.push("<hr>"); i++; continue; }

        // A line that is only a picture address shows the picture.
        if (/^\s*https?:\/\/\S+\.(png|jpe?g|gif|webp|avif)(\?\S*)?\s*$/i.test(line)) {
          out.push('<p><img src="' + esc(line.trim()) + '" alt="" loading="lazy"></p>');
          i++;
          continue;
        }

        if (/^>\s?/.test(line)) {
          var quote = [];

          while (i < lines.length && /^>\s?/.test(lines[i])) { quote.push(lines[i].replace(/^>\s?/, "")); i++; }
          out.push("<blockquote><p>" + quote.map(inline).join("<br>") + "</p></blockquote>");
          continue;
        }

        if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
          var ordered = /^\s*\d+[.)]\s+/.test(line);
          var marker = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/;
          var items = [];

          while (i < lines.length && marker.test(lines[i])) { items.push("<li>" + inline(lines[i].replace(marker, "")) + "</li>"); i++; }
          out.push((ordered ? "<ol>" : "<ul>") + items.join("") + (ordered ? "</ol>" : "</ul>"));
          continue;
        }

        var paragraph = [];

        while (i < lines.length && lines[i].trim() && !startOfBlock.test(lines[i]) && !/^\s*https?:\/\/\S+\.(png|jpe?g|gif|webp|avif)(\?\S*)?\s*$/i.test(lines[i])) {
          paragraph.push(lines[i]);
          i++;
        }

        out.push("<p>" + paragraph.map(inline).join("<br>") + "</p>");
      }

      return out.join("\n");
    }
