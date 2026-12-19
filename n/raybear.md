---
title: "raybear"
date: 2026-12-19
folder: "guide"
time: "22:18"
---
A keyboard-first launcher for Windows, with a little bear in the chat window.

Press **Alt + Space** and start typing. Open an app, find a file, switch windows, set a reminder or ask a question. Press **Esc** and you're back where you were.



https://notes.jeffnet.blog/img/mxuplt7p-raybear-over-a-midnight-ocean.png



https://notes.jeffnet.blog/img/mxuplwod-raybear-launcher-and-local-ai-chat.png



## Why I built it

I kept reaching for the same few things while I was working. A link I'd copied five minutes ago. A screenshot. The window playing music behind everything else. A reminder to check an export before I forgot about it.

I wanted one place to reach for all of them. I liked the simplicity of Spotlight and the way Raycast puts commands within reach of the keyboard. Then I came across [Sylvan Franklin's Raymarch](https://github.com/SylvanFranklin/raymarch/releases/tag/v0.1.338) and started building my own version for Windows.

That's how Raybear started. It's an independent project written in C# with Windows Forms. The search bar came first. Clipboard history, reminders, custom themes and AI chat grew out of the things I wanted to do without leaving it.

My favourite detail is what happens when you press **Tab** halfway through a search. Your words come with you into chat. You can finish the thought, edit it or just close the window. Nothing gets sent until you press **Enter**.

## A minute with Raybear

| Type this                      | What happens                                                                        |
|--------------------------------|-------------------------------------------------------------------------------------|
| `firefx`                       | Find Firefox even if you missed a letter.                                           |
| `15%*750`                      | See the result, then press Enter to copy it.                                        |
| `!remind 15m Check the export` | Get a popup and a sound in 15 minutes.                                              |
| `:yt radiohead live`           | Search YouTube in your default browser.                                             |
| `play radiohead`               | Open Spotify search, ready for you to pick a track.                                 |
| `Pick Color`                   | Click a pixel on your screen to copy its HEX value.                                 |
| `!fix`                         | Review a grammar-correction prompt using your copied text.                          |
| `caffeine:toggle`              | Keep the PC and display awake while you work. Run it again to restore normal sleep. |

## Find things and get back to work

Raybear searches Start Menu and desktop shortcuts, along with supported Windows app entries. It groups duplicate shortcuts, tolerates common typos and learns from the commands you use. The original shortcuts stay on disk. You can reset the ranking whenever you like.

If a matching app is already open, **Enter** brings its window forward. If several windows match, you can choose one. **Ctrl + Enter** requests a fresh launch. Apps that allow only one instance may reuse their existing window.

Use **Ctrl + Tab** inside Raybear to search open and minimized windows by title or process. For a command you use every day, highlight it and press **Ctrl + B** to assign a global shortcut.

File search covers Desktop, Documents and Downloads. It looks up to four folders deep and scans up to 3,000 files per location. Recent files and Downloads each show up to 400 entries.

## The clipboard you can search

Turn on history with `clipboard:toggle`. Copy some text or take a screenshot, then press **Ctrl + Shift + H** from the app where you want to paste. Search the list, check the thumbnail and press **Enter**. Use **Ctrl + C** if you'd prefer to paste it yourself.

Raybear keeps up to 50 entries in memory and moves repeat copies to the top. You can turn image capture off separately. Copying an image in a browser or taking a snip gives Raybear image data. Copying a file in Explorer can give it a file path instead.

History starts off. Once enabled, it can contain private information. Raybear checks for clipboard privacy markers, but other apps may leave those markers out. Use `clipboard:clear` to empty the list. Turning history off or quitting Raybear clears it too. Windows clipboard history is managed separately.

## Reminders that stay out of the way

Type `!remind 15m` for a timer or add a message like `!remind 1h Send the rough cut`. Use one whole number followed by `s`, `m`, `h` or `d`, up to 365 days. Open `reminders:list` to see or cancel pending reminders.

When a reminder is due, Raybear shows a popup, requests a Windows notification and plays its chime. You'll hear the same sound when an AI reply finishes. Keep Raybear running and your PC awake for on-time alerts. If you miss one, it appears on resume or the next launch.

## AI, if you want it

AI starts **off**. The launcher, calculator, clipboard, reminders and window switcher work without an AI account.

Press **Tab** from search to open setup or jump into chat. A small animated bear rests in the empty window. Once you send your first message, it makes room for the conversation. Replies arrive as plain text, with Markdown characters left intact. Scroll up to read an earlier message and the view stops following the reply. Return to the bottom to follow it again.

**Local chat** uses Qwen2.5 0.5B through Ollama. Run `ai:setup`, install Ollama and choose **Download Qwen**, then **Use local AI**. The model is a separate download of about 398 MB. After setup, local chat can work offline without an API key. Raybear asks Ollama to unload the model after each reply. The small model is best suited to short requests and can make mistakes.

**Cloud chat** supports OpenAI, Gemini, Groq and OpenRouter. Open `ai:settings`, choose a provider and enter your own API key. Submitted prompts and recent conversation context go to that provider. Its pricing, limits and data policies apply. Raybear never sends a failed local request to a cloud provider automatically.

For a quick rewrite, copy a paragraph and run `!rewrite`. You'll see an editable draft before anything is sent. The same idea works for summaries, translations, code explanations and emails. Raybear won't send the email or run generated code for you.

## Make it yours

My default is **Sage**. Pure black, soft white text, Fira Code and a little sage green (`#87B094`). If you like everything in grayscale, import `Monochrome.css` from the samples folder and choose **Mono** under `appearance:icons`.

Open `appearance:themes` to switch between Sage, Classic, Ember and Iris, or bring in your own CSS file. Each row shows the palette before you select it. Raybear remembers your choice. To create a theme, duplicate a CSS file in **Open themes folder**, give it a new name and edit the colors. Choose **Reload themes** to pick up changes.

```css
:root {
  --background: #000000;
  --text: #EDEDEB;
  --muted: #ADB5B0;
  --accent: #87B094;
  --selection: #192B21;
  --border: #303A34;
  --scrollbar: #536D5C;
}
```

The theme reader supports these seven color variables in a single `:root` block. Use three- or six-digit HEX values on a dark background. Fonts, layout rules and CSS imports aren't supported.

Compact mode keeps only the search bar visible until you type or press **↓**. Choose Native, Mono or Tiles for icons, and toggle the small dots that mark running apps.

Version 0.13 adds optional transparency and experimental Acrylic and Mica effects. Acrylic aims to soften what's behind the window. Mica takes its tint from the wallpaper. Windows version, system settings and native controls affect the result. You may see plain transparency instead. The solid theme remains the default.

## Getting started

1.  Extract the ZIP into a folder you plan to keep. Quit any older copy from the system tray.
2.  Run `raybear.exe` on Windows 10 or 11 with .NET Framework 4.8. The executable is unsigned. The project includes the C# source and build scripts.
3.  Press **Alt + Space**. If another launcher already uses it, try **Ctrl + Alt + Space**. Hover over the tray bear to see the active shortcut.
4.  Open `raybear:settings` to enable launch at sign-in, change the appearance or adjust clipboard settings. **About Raybear** brings you back to this page.

## Keyboard shortcuts

### Launcher

| Shortcut                          | Action                                                 |
|-----------------------------------|--------------------------------------------------------|
| Alt + Space                       | Show or hide Raybear                                   |
| ↑ / ↓ or Page Up / Page Down      | Move through results                                   |
| Enter or click                    | Run the highlighted result                             |
| Ctrl + Enter                      | Request a new app instance                             |
| Tab                               | Carry your search into AI chat as a draft              |
| Ctrl + Tab                        | Switch windows                                         |
| Ctrl + Shift + H                  | Open clipboard history                                 |
| Ctrl + K or right-click           | Show actions for the selected result                   |
| Ctrl + B                          | Assign a global shortcut to a main catalog entry       |
| Delete while assigning a shortcut | Clear that shortcut                                    |
| Ctrl + C                          | Copy selected text or the highlighted result           |
| Ctrl + X on an app                | Open Windows installed-app settings for manual removal |
| Backspace in an empty search      | Return from a submenu                                  |
| Esc                               | Go back or hide Raybear                                |

### Chat

| Shortcut              | Action                                                          |
|-----------------------|-----------------------------------------------------------------|
| Enter or Ctrl + Enter | Send the draft                                                  |
| Shift + Enter         | Add a line break                                                |
| Ctrl + K              | Open chat actions                                               |
| Ctrl + 1 / 2 / 3      | Prepare a rewrite, summary or code explanation in an empty chat |
| Ctrl + Shift + C      | Copy the last completed answer                                  |
| Ctrl + N              | Clear the conversation and draft                                |
| Ctrl + ,              | Open AI settings and close the current conversation             |
| Esc                   | Stop a reply and restore the prompt, or close idle chat         |

## Command reference

### Search, files and media

| Command                                            | Action                                                                     |
|----------------------------------------------------|----------------------------------------------------------------------------|
| `files:search`, `files:recent`, `files:downloads`  | Search personal folders, recent files or Downloads                         |
| `windows:switch`                                   | Find open and minimized windows                                            |
| `:g`, `:yt`, `:gh`                                 | Search Google, YouTube or GitHub                                           |
| `:dict`, `:syn`                                    | Look up a definition or synonyms                                           |
| `:spotify`, `spotify`, `play` followed by a query  | Search the installed Spotify client first, with the web player as fallback |
| `media:play_pause`, `media:next`, `media:previous` | Send Windows media controls                                                |
| `screenshot:area`                                  | Open Windows snipping                                                      |
| `Pick Color`, `Color History`                      | Copy a HEX color or revisit picks from this session                        |
| `symbols:emoji`, `symbols:windows`                 | Browse symbols or open the Windows emoji picker                            |
| `transcribe:dictate`                               | Open Windows voice typing                                                  |

Try `U+1F680` inside the symbol picker, or type `(75+25)*1.18` in the launcher and press Enter to copy the answer. Browser searches send your query to the selected website.

### Clipboard, reminders and AI

| Command                                 | Action                                                            |
|-----------------------------------------|-------------------------------------------------------------------|
| `clipboard:history`, `clipboard:toggle` | Browse history or switch recording on and off                     |
| `clipboard:images`, `clipboard:clear`   | Toggle image capture or clear all entries                         |
| `!remind 10s`, `reminders:list`         | Test a reminder or manage pending alerts                          |
| `!ai`, `!ask`, `:ai`                    | Open chat or send a question entered after the command            |
| `!fix`, `!rewrite`                      | Prepare a correction or rewrite                                   |
| `!summarise`, `!summarize`              | Prepare a summary                                                 |
| `!translate`                            | Translate to English by default, with an editable target language |
| `!code`, `!email`                       | Explain code or draft an email                                    |
| `ai:setup`, `ai:local`                  | Set up Ollama or switch back to local AI                          |
| `ai:settings`, `ai:toggle`              | Manage the provider, model and keys or switch AI on and off       |

### Windows and system tools

| Command                                                 | Action                                                                            |
|---------------------------------------------------------|-----------------------------------------------------------------------------------|
| `caffeine:toggle`                                       | Request that the display and system stay awake until toggled off or Raybear quits |
| `sys:cpu`                                               | View live CPU usage and press Enter to copy the reading                           |
| `sys:lock`                                              | Lock the PC immediately                                                           |
| `sys:sleep`, `sys:shutdown`, `sys:restart`              | Ask for confirmation before requesting the power action                           |
| `windows:procs`, `windows:ports`                        | Browse processes or local TCP listeners                                           |
| `windows:explorer`, `windows:task manager`              | Open File Explorer or Task Manager                                                |
| `bluetooth:devices`, `wifi:join`, `audio:output`        | Open the corresponding Windows settings                                           |
| `windows:display`, `windows:battery`, `windows:updates` | Open display, battery or update settings                                          |
| `windows:settings`, `windows:startup`, `apps:uninstall` | Open Windows Settings, startup apps or installed apps                             |

### Appearance and maintenance

| Command                                  | Action                                                                  |
|------------------------------------------|-------------------------------------------------------------------------|
| `appearance:themes`                      | Choose, import or reload a CSS palette                                  |
| `appearance:effects`                     | Control transparency, Acrylic and Mica                                  |
| `appearance:compact`                     | Switch between the single bar and full results panel                    |
| `appearance:icons`, `appearance:running` | Change the icon pack or toggle running indicators                       |
| `raybear:settings`                       | Manage preferences, open the data folder, reset rankings or visit About |
| `raybear:refresh`                        | Refresh the application index after installing an app                   |
| `raybear:quit`                           | Exit the tray app                                                       |

## What stays on your PC

Raybear stores settings, usage rankings, pending reminders and themes under `%LOCALAPPDATA%\raybear`. You can edit shortcuts, aliases and web search links in `settings.json`. Restart from the tray after editing. Pending reminders are plain text, so keep sensitive information out of them.

Clipboard history and chat transcripts live in memory. Raybear doesn't save those histories to disk. Copying a reply can put it into another clipboard manager. Cloud API keys are stored separately in Windows Credential Manager. Turning AI off keeps the key. Deleting it locally removes Raybear's copy.

If Raybear won't open, run `Start.cmd` from the extracted folder. The startup log is at `%TEMP%\raybear-startup.log`. Review it for personal paths before sharing it.

## A note on the project

Raybear is an independent Windows project inspired by [Raymarch v0.1.338](https://github.com/SylvanFranklin/raymarch/releases/tag/v0.1.338). It doesn't include the original Swift app or its plug-ins. The Windows build uses C#, Windows Forms and .NET Framework 4.8.

I wanted the things I use most to be a few keystrokes away. If you only remember one shortcut from this page, make it **Alt + Space**.

https://notes.jeffnet.blog/img/mxunizj0-raybear.gif
