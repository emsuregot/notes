---
title: "Firefox usercss readme."
date: 2026-12-18
folder: "guide"
time: "23:30"
---
## Setup Guide



https://notes.jeffnet.blog/img/mxtb1g01-firefox-project-user-theme-demo.png



### Requirements

- Mozilla Firefox
- AutoHotkey v2

### 01. Configure Firefox

Open `about:config` in Firefox and change the following preferences.

| Preference | Value |
| --- | --- |
| toolkit.legacyUserProfileCustomizations.stylesheets | true |
| sidebar.visibility | always-show |
| browser.urlbar.openintab | true |

Go to your Firefox sidebar settings and configure the following.

| Setting | Value |
| --- | --- |
| Vertical Tabs | Enabled |
| Expand Sidebar on Hover | Disabled |
| Sidebar Position | Left |

### 02. Install the CSS

- Open `about:support` in Firefox.
- Look for **Profile Folder** and click **Open Folder**.
- Create a folder named `chrome` if it doesn't already exist.
- Copy the downloaded `userChrome.css` into the folder.
- Open `about:profiles` and click **Restart normally**.

If you already have a custom CSS configuration, make sure to back it up before replacing it.

### 03. Install AutoHotkey

Download and install [AutoHotkey v2](https://www.autohotkey.com/).

- Extract the downloaded files.
- Double-click `Firefox-Spotlight.ahk`.
- Make sure the script is running in your system tray.

### 04. Run on Startup

- Press `Win + R`.
- Type `shell:startup` and press Enter.
- Create a shortcut of `Firefox-Spotlight.ahk` inside the startup folder.

The script will now automatically run whenever you log into Windows.

### 05. Keybinds

| Keybind | Function |
| --- | --- |
| Ctrl + T | Open Spotlight |
| Ctrl + Space | Open Spotlight |
| Ctrl + S | Toggle Compact Mode |
| Ctrl + Shift + T | Open New Tab |
| Ctrl + Alt + Shift + T | Reopen Closed Tab |
| Ctrl + Alt + Shift + S | Save Page |
| Ctrl + L | Edit Current URL |
| Esc | Dismiss Spotlight |

### 06. Optional Extensions

I personally use [Adaptive Tab Bar Color](https://addons.mozilla.org/en-US/firefox/addon/adaptive-tab-bar-colour/) to dynamically change the browser's colour according to the website I'm visiting.

That's pretty much it. Enjoy!

---

## userChrome.css

```userChrome.css
/* Hide Windows window controls */
.titlebar-buttonbox-container {
    display: none !important;
}

/* Remove unnecessary titlebar spacing */
.titlebar-spacer[type="post-tabs"] {
    display: none !important;
}

/* Firefox sidebar.visibility = always-show. The collapsed state is
   a zero-layout-width overlay. Hover never changes the pinned state. */
#browser:has(#tabbrowser-tabs[orient="vertical"]:not([expanded])) {
    --rail-width: min(260px, 72vw);
    --rail-edge: 6px;
    & :is(#sidebar-main,sidebar-main,#vertical-tabs):not(:is(#sidebar-main,sidebar-main,#vertical-tabs) *) {
        box-sizing: border-box !important;
        position: relative !important;
        flex: 0 0 var(--rail-width) !important;
        width: var(--rail-width) !important;
        min-width: var(--rail-width) !important;
        max-width: var(--rail-width) !important;
        margin-inline: 0 calc(-1 * var(--rail-width)) !important;
        z-index: 10 !important;
        pointer-events: auto !important;
        background-color: var(--sidebar-background-color, var(--toolbar-bgcolor, Canvas)) !important;
        border-radius: 0 13px 13px 0 !important;
        translate: calc(-100% + var(--rail-edge)) 0 !important;
        opacity: 0 !important;
        transition: translate 150ms ease, opacity 150ms steps(1,end) !important;

        &:is(:hover,:has(:focus-visible)) {
            translate: 0 0 !important;
            opacity: 1 !important;
            transition: translate 210ms cubic-bezier(.2,.76,.24,1) !important;
        }
        @media (prefers-reduced-motion: reduce) {
            transition: none !important;
            &:hover { transition: none !important; }
        }
    }
    & #sidebar-launcher-splitter { display: none !important; }
    & #tabbrowser-tabs[orient="vertical"]:not([expanded]) {
        & .tabbrowser-tab:not([pinned]) .tab-label-container {
            display: flex !important;
            min-width: 0 !important;
            margin-inline-start: 8px !important;
        }
        & .tabbrowser-tab:not([pinned]) .tab-background { width: auto !important; }
        & .tabbrowser-tab:not([pinned]) .tab-content { justify-content: flex-start !important; }
    }
}

#vertical-tabs .tab-label {
    font-family: "Fira Code", monospace !important;
    font-size: 12px !important;
}

#vertical-tabs .tab-background,
#vertical-tabs-newtab-button {
    border-radius: 9px !important;
}

#vertical-tabs .tab-close-button {
    border-radius: 6px !important;
}

#vertical-tabs {
    scrollbar-width: thin !important;
}

/* Zen-style search on any tab. Keep Firefox's own input and results.
   Both surfaces use the same viewport coordinates, including on zoom. */
/* A focused toolbar alone must not leave the overlay visible after Escape. */
:root:has(#urlbar:is([focused],:focus-within):is([open],[popover-open])) {
    --spot-w: min(640px, 90vw);
    --spot-x: calc((100vw - var(--spot-w)) / 2);
    --spot-y: clamp(62px, 19vh, 210px);
    --spot-h: 56px;
    --spot-r: 16px;
    --spot-line: #252525;

    & #navigator-toolbox {
        position: relative !important;
        z-index: 1000 !important;
    }
    & :is(#navigator-toolbox,#nav-bar,#nav-bar-customization-target,#urlbar-container) {
        overflow: visible !important;
    }
    /* Preserve native vertical metrics when the address bar floats.
       The real toolbar container keeps its Firefox flex sizing. */
    & #urlbar-container::before {
        content: "";
        display: block;
        box-sizing: border-box;
        flex: 1 1 auto;
        min-width: 1px;
        height: var(--urlbar-height, 32px);
        pointer-events: none;
        border-radius: var(--urlbar-border-radius, 10px);
        opacity: 0;
        background: var(--toolbar-field-background-color, transparent);
    }
    & #urlbar {
        --spot-bg: #000;
        color-scheme: dark;
        color: #fff !important;
        --urlbarView-highlight-background: #191919;
        --urlbarView-highlight-color: white;
        --urlbar-input-growth-open-inline: 0px;
        --urlbar-input-growth-open-block: 0px;
        position: fixed !important;
        inset: var(--spot-y) auto auto var(--spot-x) !important;
        box-sizing: border-box !important;
        width: var(--spot-w) !important;
        min-width: 0 !important;
        max-width: var(--spot-w) !important;
        height: var(--spot-h) !important;
        min-height: var(--spot-h) !important;
        max-height: var(--spot-h) !important;
        margin: 0 !important;
        padding: 0 !important;
        z-index: 10000 !important;
        overflow: visible !important;
        background: var(--spot-bg) !important;
        border-radius: var(--spot-r) !important;
        box-shadow: 0 0 0 1px var(--spot-line), 0 14px 44px #0003, 0 0 0 110vmax #0004 !important;
    }
    & #urlbar:is([open],[popover-open],:has(.urlbarView:popover-open)) {
        border-radius: var(--spot-r) var(--spot-r) 0 0 !important;
    }
    & #urlbar :is(.urlbar-background,#urlbar-background,.urlbarView-background) {
        background: transparent !important;
        box-shadow: none !important;
        border: none !important;
        outline: none !important;
    }
    & #urlbar :is(.urlbar-input-container,#urlbar-input-container) {
        position: relative !important;
        inset: auto !important;
        box-sizing: border-box !important;
        height: var(--spot-h) !important;
        margin: 0 !important;
        padding: 0 15px !important;
        outline: none !important;
        border: 0 !important;
        background: transparent !important;
    }
    & #urlbar :is(#urlbar-input,.urlbar-input) {
        font: 16px "Fira Code", monospace !important;
    }
    /* Firefox's top-layer results can otherwise use the toolbar's
       original coordinates. Disable anchoring only for this panel. */
    & #urlbar .urlbarView {
        position: fixed !important;
        position-anchor: auto !important;
        position-area: none !important;
        position-try-fallbacks: none !important;
        inset: calc(var(--spot-y) + var(--spot-h)) auto auto var(--spot-x) !important;
        translate: none !important;
        transform: none !important;
        box-sizing: border-box !important;
        width: var(--spot-w) !important;
        min-width: 0 !important;
        max-width: var(--spot-w) !important;
        max-height: min(400px, calc(100vh - var(--spot-y) - var(--spot-h) - 20px)) !important;
        margin: 0 !important;
        padding: 6px !important;
        border: 0 !important;
        border-top: 1px solid var(--spot-line) !important;
        border-radius: 0 0 var(--spot-r) var(--spot-r) !important;
        background: var(--spot-bg) !important;
        box-shadow: 0 18px 32px -12px #0005 !important;
        /* The popover must not scroll its oversized background. */
        overflow: hidden !important;
        scrollbar-width: none !important;
        font: 13px "Fira Code", monospace !important;
    }
    /* Keep exactly one scrolling surface, Firefox's listbox. */
    & #urlbar .urlbarView-background {
        inset: 0 !important;
        margin: 0 !important;
        box-shadow: none !important;
    }
    & #urlbar :is(.urlbarView-body-outer,.urlbarView-body-inner) {
        min-height: 0 !important;
        overflow: hidden !important;
        scrollbar-width: none !important;
    }
    & #urlbar .urlbarView-results {
        box-sizing: border-box !important;
        width: 100% !important;
        min-width: 0 !important;
        min-height: 0 !important;
        flex: 1 1 auto !important;
        max-height: min(386px, calc(100vh - var(--spot-y) - var(--spot-h) - 34px)) !important;
        overflow-x: hidden !important;
        overflow-y: auto !important;
        scrollbar-width: thin !important;
        overscroll-behavior: contain !important;
    }
    & #urlbar :is(.urlbarView-row, .urlbarView-row-inner, .urlbarView-row-content) {
        min-width: 0 !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
    }
    & #urlbar :is(.urlbarView-body-inner,.urlbarView-results) {
        padding: 0 !important;
        border: none !important;
    }
    & #urlbar :is(.urlbarView, .urlbarView-body-outer, .urlbarView-body-inner, .urlbarView-results, #urlbar-input, .urlbar-input, #searchmode-switcher-chicklet, #searchmode-switcher-button) {
        color: #fff !important;
        background-color: #000 !important;
        caret-color: white !important;
        scrollbar-color: #444 #000 !important;
    }
    & #urlbar :is(.urlbarView-title, .urlbarView-title strong) {
        color: white !important;
    }
    & #urlbar :is(.urlbarView-url, .urlbarView-action) {
        color: #bdbdbd !important;
    }
    & #urlbar .urlbarView-row {
        border-radius: 9px !important;
        background: #000 !important;
        color: white !important;
    }
    /* Firefox renders each group heading above its first result.
       Reserve a dedicated line outside the selectable row. */
    & #urlbar .urlbarView-row[label]:not([label=""]) {
        position: relative !important;
        margin-block-start: 32px !important;
        overflow: visible !important;
    }
    & #urlbar .urlbarView-row[label]:not([label=""])::before {
        position: absolute !important;
        inset: -26px 10px auto 10px !important;
        height: 20px !important;
        line-height: 20px !important;
        margin: 0 !important;
        padding: 0 !important;
        font-size: 11px !important;
        color: #aaa !important;
        pointer-events: none !important;
    }
    & #urlbar .urlbarView-row-inner {
        padding: 7px 10px !important;
        min-height: 36px !important;
        height: auto !important;
        box-sizing: border-box !important;
        border-radius: 9px !important;
        background-color: transparent !important;
    }
    & #urlbar .urlbarView-row:is([selected],:hover) .urlbarView-row-inner {
        background-color: #191919 !important;
    }
    & #urlbar .urlbarView-title strong { font-weight: 600 !important; }
}


/* Fade both layers. Avoid a transform on the address bar that would
   turn it into a new containing block for fixed-position children. */
@media (prefers-reduced-motion: no-preference) {
    :root:has(#urlbar:is([focused],:focus-within):is([open],[popover-open])) {
        & #urlbar, & #urlbar .urlbarView:popover-open {
            animation: spot-enter 165ms ease-out !important;
        }
        & #urlbar .urlbar-input-container {
            animation: spot-text 120ms ease-out 75ms backwards !important;
        }
        & #urlbar-container::before {
            animation: spot-vacate 125ms ease-out;
        }
    }
}
@keyframes spot-enter { from { opacity: 0; } to { opacity: 1; } }
@keyframes spot-text {
    from { opacity: 0; translate: 0 -5px; }
    to { opacity: 1; translate: 0 0; }
}
@keyframes spot-vacate { from { opacity: 1; } to { opacity: 0; } }
```


## Firefox-Spotlight.ahk
*For the shortcut keys.*

```Firefox-Spotlight.ahk
#Requires AutoHotkey v2.0
#SingleInstance Force
; Set browser.urlbar.openintab to true in about:config.
; Only Firefox handles Escape. Never send a second Escape.
global spotCancelled := false

OpenSpot(newTab := false) {
    global spotCancelled
    target := WinActive("ahk_class MozillaWindowClass ahk_exe firefox.exe")
    if !target
        return
    spotCancelled := false
    ; Observe only whether another key was pressed during focus transfer.
    ; Input passes through. Do not collect text or delete fast typing.
    guard := InputHook("V L0 I1")
    guard.KeyOpt("{All}", "E")
    guard.Start()
    try {
        if newTab {
            SendInput("^t")
            Sleep(100)
            if guard.InProgress && !spotCancelled && WinActive("ahk_id " target)
                SendInput("^l")
            return
        }
        SendInput("^l")
        ; Firefox completes URL selection asynchronously on some builds.
        Sleep(75)
        if guard.InProgress && !spotCancelled && WinActive("ahk_id " target)
            SendInput("{Delete}")
    } finally {
        guard.Stop()
    }
}

#HotIf WinActive("ahk_class MozillaWindowClass ahk_exe firefox.exe")
; Toggle Firefox's native pinned/collapsed state once per press.
$^s:: {
    SendInput("^!z")
    KeyWait("s")
}
; Save Page As is still available on Ctrl+Alt+Shift+S.
$^!+s:: {
    SendInput("^s")
    KeyWait("s")
}
$^t:: {
    OpenSpot()
    KeyWait("t")
}
$^Space:: {
    OpenSpot()
    KeyWait("Space")
}
$^+t:: {
    OpenSpot(true)
    KeyWait("t")
}
$^!+t:: {
    SendInput("^+t")
    KeyWait("t")
}
~*LButton:: {
    global spotCancelled := true
}
~*RButton:: {
    global spotCancelled := true
}
#HotIf
```
