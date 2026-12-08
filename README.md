# Social Script

A local Manifest V3 Chrome extension for reading, copying, and downloading available YouTube and TikTok captions. Vanilla JavaScript, ES modules, no dependencies, no build step.

## Load in Chrome

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select this `Social Script` folder (the folder containing `manifest.json`).
3. Refresh any YouTube or TikTok tabs that were open before installation.
4. Open a YouTube watch video, Short, or TikTok video, then click the Social Script toolbar icon. Pin the icon in Chrome’s Extensions menu if needed.
5. Choose a caption language, optionally enter a YouTube translation language code, and copy or download the result.

For TikTok short links, expand **TikTok short link** in the panel. The worker resolves the redirect and opens the canonical video page. Opening a short link normally in Chrome also works after it redirects to `www.tiktok.com`.

## Architecture

- `background.js`: all extension fetches, short-link resolution, message routing, bounded session caching, per-tab state, and MAIN-world injection. Event listeners register synchronously. No mutable worker-global state. Per-tab Web Locks serialize state changes; token and request-ID checks reject obsolete work. A restarted worker reads storage again. An interrupted loading request resumes when the panel reopens or Retry is clicked.
- `content/index.js` is injected directly as a classic script in Chrome’s isolated world, with no dynamic imports or web-accessible resources. This small browser entry point is the exception to the ES-module architecture: the worker, panel, extractors, and parsers remain ES modules. Its local validation helpers are checked against the shared modules by regression tests.
- `content/index.js`: detects video identity, observes YouTube navigation and polls the URL every 500 ms for TikTok history changes, cancels pending bridge listeners, reads TikTok JSON and an already-open YouTube transcript panel. A change of video resets tracks, transcript, selected language, and request identity.
- `content/main.js`: injected via `chrome.scripting.executeScript({world: 'MAIN'})`. Reads `ytInitialPlayerResponse` only if its video ID matches. During signed-URL fallback, observes resource timing while briefly toggling the player’s caption control, then restores its original on/off state in `finally`. It avoids toggling a different video after navigation.
- `extractors/`: independent modules with `extract(context) -> {ok, tracks, error?}`; successful downloaded results also carry `segments`. The orchestrator isolates errors and stops on the first usable transcript. Track discovery alone does not count as success if downloading the track fails.
- `parsers/`: pure JSON3, VTT and SRT parsing, rolling auto-caption cleanup, and TXT/SRT/VTT formatting. No DOM or Chrome APIs.
- `sidepanel/`: responsive, system-theme UI; DOM nodes use `textContent`, not HTML from captions. Large transcripts render in batches. Clipboard and Blob downloads require no extra permissions.

### Extraction order

YouTube: matching player response → Android InnerTube response → player-observed signed timedtext URL → segments in the user’s expanded transcript panel. Timedtext requests use `fmt=json3`. Manual captions are preferred within the chosen language. English is the default; absent English, the first offered track’s language is used as the original-language fallback. An explicit language selection is never silently replaced by another language. Translation uses `tlang` only on translatable YouTube tracks.

TikTok: inspect `SIGI_STATE`, `__UNIVERSAL_DATA_FOR_REHYDRATION__`, `__NEXT_DATA__`, and JSON script blobs; scope traversal to the current video ID; extract `subtitleInfos` / `captionInfos` URLs; download and parse VTT or SRT. Videos without accessible subtitle files show “No transcript available.” This extension does not transcribe audio or read burned-in text.

### Storage and privacy

The extension has no analytics, remote code, external backend, or transcript upload. Processing happens locally. Network requests necessarily send the requested video ID, language, and caption URL to YouTube/TikTok or their caption CDNs. Downloads omit credentials. “Local” does not mean offline: it needs the platforms to supply caption files. YouTube performs requested auto-translation.

Settings live in `chrome.storage.local`, without sync. Transcripts and current tab state live in `chrome.storage.session` and clear on browser close, extension reload, or disable. Cache keys include platform, video ID and language; translated entries also verify the selected source language. Cache entries expire after 30 minutes, with an approximately 4 MB cache budget and oldest-first eviction. Signed URLs stay in session state, never in logs. Debug mode defaults off; enabling it logs only method, success, elapsed time, and a failure flag in the extension service-worker console.

Page-originated bridge data is untrusted. The isolated script checks `event.source`, origin, namespace, request ID, video ID, platform, and track schema. Caption URLs must match the permission allowlist; YouTube caption requests are restricted to `/api/timedtext`. Caption fetch redirects are rejected, and responses are limited to 4 MB. Only the bundled panel may request extraction or short-link resolution. No arbitrary fetch proxy is exposed to content scripts.

## Privacy policy

Last updated: December 8, 2026

Social Script (“the extension”) is a Chrome extension that displays, copies, and exports captions that YouTube and TikTok make available for the video you are viewing.

**Summary.** The extension has no backend, no accounts, and no analytics. The developer does not collect, receive, sell, or share your data. All processing happens locally in your browser.

### What the extension reads

When you open the side panel on a supported YouTube or TikTok page, the extension reads the information needed to show captions: the page address (to identify the video), the video’s caption track list and caption files, and, if you have opened it, the text of YouTube’s transcript panel.

It does not read other tabs, your browsing history, account information, cookies, or form data.

### Network requests

To retrieve captions, the extension sends requests directly from your browser to YouTube, TikTok, and TikTok’s caption servers. These requests include the video ID, caption language, and caption URL. They omit cookies and credentials.

If you paste a TikTok short link, the extension requests that link to follow its redirect to the video page.

These requests go to the platforms, not to the developer, and are subject to the platforms’ own privacy policies. If you request a translation, YouTube performs it.

### What is stored, and where

- **Settings** (such as your timestamp preference) are kept in Chrome’s local extension storage on your device. They are not synced.

- **Transcripts and tab state** are kept temporarily in Chrome’s session storage, along with a cache that expires after 30 minutes. This clears when you close Chrome, reload the extension, or disable it.

- **Debug logging** is off by default. If you turn it on, the extension logs only technical details (method name, success or failure, and elapsed time) to your local browser console. It never logs caption text, page titles, URLs, or signed tokens.

### Copying and downloading

When you choose Copy or Download, the transcript goes to your clipboard or to a file on your device. The extension does not send it anywhere.

### What the developer does not do

The developer does not collect or have access to your data, does not sell or transfer user data to third parties, does not use data for advertising or unrelated purposes, and does not run remote code.

### Children

The extension does not knowingly collect data from anyone, including children.

### Changes to this policy

If this policy changes, the updated version and date will be posted at this URL.

### Contact

If you have any questions or concerns about this policy, please contact us via the Issues tab of this project’s GitHub repository, or by email at [digitalmanny850@gmail.com](mailto:digitalmanny850@gmail.com).

## Permissions

| Permission | Reason |
| --- | --- |
| `sidePanel` | Display the transcript beside the video; toolbar behavior uses `openPanelOnActionClick: true`. |
| `scripting` | Execute the bundled player reader in YouTube’s MAIN world. |
| `storage` | Store local settings, session state, and caption cache. |
| `https://www.youtube.com/*` | Run the YouTube content script, inspect the player, fetch InnerTube and timedtext. |
| `https://www.tiktok.com/*` | Read current-video subtitle metadata and retrieve caption files hosted on the main site. |
| `https://vm.tiktok.com/*`, `https://vt.tiktok.com/*` | Resolve TikTok shared short links. |
| `https://*.tiktokcdn.com/*`, `https://*.tiktokv.com/*` | Retrieve TikTok caption files from its CDNs. |

No `tabs`, `activeTab`, `downloads`, clipboard, cookies, webRequest, or broad all-sites permission is requested. The panel queries tab IDs only; it never reads `tab.url` or `tab.title`. The content script supplies its own location. Host permissions authorize injection on the two supported sites. Toolbar opening follows the [Chrome sidePanel guidance](https://developer.chrome.com/docs/extensions/reference/api/sidePanel); direct isolated-world injection follows the [content script guidance](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts).

## Verification

Run with Node.js 22+ (the extension itself needs no Node runtime):

```powershell
node --test
node scripts/check.js
```

Tests cover parsing, timing, rolling deduplication, safe URLs, bridge validation, language preferences, TikTok video scoping, extractor fallbacks, translation, live rejection, worker reinitialization, session cache reuse, sender restrictions, and late responses after navigation. The checker validates the manifest’s file references, exact permissions, and JavaScript syntax. See [MANUAL_TESTS.md](MANUAL_TESTS.md) for actual browser verification.

## Platform limitations

YouTube and TikTok’s caption metadata and undocumented player endpoints can change. Android InnerTube and signed URL capture are best-effort fallbacks, not guarantees of access. This extension does not generate PoT tokens or bypass login, geographic restrictions, consent, or bot checks. Some signed caption URLs may reject downloads from an extension or use unsupported CDN hosts; the extension reports failure rather than requesting more permissions. TikTok’s server-rendered data may not update for every SPA navigation; reload the video if its metadata is absent.

Live streams are deliberately unsupported when identified by the player. A DOM fallback requires an already-open YouTube transcript panel, cannot guarantee a selected/translated language, and approximates the final cue’s end as three seconds after its start. Track metadata does not always identify TikTok auto captions reliably. Auto-caption cleanup is conservative and may still preserve repetition in complex speech.

## File tree

```text
Social Script/
├── manifest.json
├── background.js
├── package.json
├── README.md
├── MANUAL_TESTS.md
├── content/
│   ├── index.js
│   └── main.js
├── shared/
│   ├── video.js
│   └── validation.js
├── extractors/
│   ├── orchestrator.js
│   ├── youtube/
│   │   ├── playerResponse.js
│   │   ├── innertube.js
│   │   ├── timedtext.js
│   │   └── domScrape.js
│   └── tiktok/
│       ├── pageJson.js
│       └── subtitleFetch.js
├── parsers/
│   ├── text.js
│   ├── json3.js
│   ├── vtt.js
│   ├── srt.js
│   ├── cleanup.js
│   └── formatters.js
├── sidepanel/
│   ├── index.html
│   ├── panel.js
│   └── style.css
├── scripts/
│   └── check.js
└── tests/
    ├── content.test.js
    ├── parsers.test.js
    ├── extractors.test.js
    ├── main.test.js
    └── worker.test.js
```

The installed `.agents/skills/chrome-extensions/` guidance and `skills-lock.json` are development resources, not extension runtime files.
