# notes.jeffnet.blog

Unlisted notes. Each note is one file, `n/<link-name>.md`, shown at `notes.jeffnet.blog/<link-name>`.
There is no page that lists the notes, and nothing on jeffnet.blog mentions them. Share a note by sending its link, or link it from a blog post like any other link.

Write notes at https://notes.jeffnet.blog/edit.html (needs your GitHub token, same as the blog editor).

## Setup
1. Create a public repo `notes` under emsuregot and upload everything here (index.html, 404.html, edit.html, md.js, view.js, style.css, CNAME, README.md, n/hello.md).
2. Settings > Pages > Deploy from branch `main` / root. Custom domain `notes.jeffnet.blog`.
3. DNS: CNAME record, name `notes`, value `emsuregot.github.io`. Then tick Enforce HTTPS.
4. Make sure your token can access the `notes` repo (fine-grained token: add the repo, Contents read & write).
