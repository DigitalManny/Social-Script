# Browser acceptance checklist

These checks require an unpacked extension in a real Chrome profile. They have not been marked complete by automated unit tests. Record the video URL, Chrome version, result, and date when running each case; use videos whose caption availability you can independently verify in the platform UI.

## Install and UI

- [ ] Load the project folder at `chrome://extensions`; no manifest or worker errors appear.
- [ ] Refresh existing YouTube/TikTok tabs. Click the toolbar icon; the panel opens without a popup or user-gesture error.
- [ ] After reloading the extension, reload a YouTube playlist video and navigate between playlist entries. Confirm there is no “Unsafe attempt to load URL chrome-extension://…” error and that the content script answers the panel.
- [ ] On an unsupported page, see the instruction to open a supported video, with no previous transcript or enabled export buttons.
- [ ] Check system light/dark mode, a narrow panel, keyboard navigation, focus indicators, loading announcement, and timestamp toggle.
- [ ] Copy text and download TXT/SRT/VTT. Confirm UTF-8 text, timing, extension, filename and non-empty files. Open subtitles in a compatible viewer.

## Video cases

- [ ] **Normal YouTube video:** verify English human captions are preferred when both manual and automatic English tracks exist; compare a few segments with the video.
- [ ] **YouTube Short:** `/shorts/ID` is recognized and the transcript follows the visible Short.
- [ ] **Live stream:** an identified live stream reports unsupported, without stale text or repeated capture attempts.
- [ ] **Captions disabled:** see a clear no-transcript state; Retry remains available.
- [ ] **Auto-caption-only video:** rolling duplicate windows are removed, adjacent fragments merge, and export times do not overlap.
- [ ] **Non-English video:** original-language captions load when English is absent; Unicode survives copying and export.
- [ ] **Multiple languages:** selecting a language shows that language. A failed selection never silently returns a different language.
- [ ] **YouTube translation:** enter `es`, `ja`, or another supported target; compare with YouTube auto-translation. Clear the field to restore the source. Invalid codes produce a useful error.
- [ ] **Signed URL fallback:** use a video where direct timedtext is rejected; with debug enabled confirm fallback attempts. Check captions initially off and initially on, verifying the setting is restored after success, timeout, and error.
- [ ] **DOM fallback:** open YouTube’s transcript panel and Retry when network extraction fails. Confirm fallback text is shown and its language is labeled as the open panel.
- [ ] **TikTok with captions:** confirm its accessible VTT/SRT text appears and exports correctly.
- [ ] **TikTok without captions:** music-only, dance, or slideshow shows “No transcript available.”
- [ ] **TikTok short link:** paste a working `vm.tiktok.com` and `vt.tiktok.com` URL; resolve and open the canonical video. Also test direct browser navigation through the redirect.
- [ ] **Invalid/expired short link:** see an error; no unrelated site opens.

## Navigation and lifecycle

- [ ] Navigate YouTube A → B through recommendations without a full reload; A’s transcript clears immediately and B loads even if the initial player response is stale.
- [ ] Navigate TikTok A → B with its feed controls; no A captions appear for B. If the new video lacks JSON metadata, a clear failure appears; refresh to retry.
- [ ] Switch rapidly between supported tabs, an unsupported tab, and multiple windows; each panel follows its own window’s active video.
- [ ] Navigate away during a delayed caption fetch; the old response never repopulates the new video’s transcript.
- [ ] Change language twice rapidly; the latest selection wins.
- [ ] Close and reopen the panel; a cached transcript appears without a fresh caption download.
- [ ] Stop the extension worker through Chrome’s service-worker tooling, then reopen the panel; session data survives and the worker resumes correctly.
- [ ] Interrupt the worker while loading; reopen or Retry and confirm the panel recovers.
- [ ] Go offline and Retry; see an actionable error, then recover after reconnecting.
- [ ] Confirm debug is off by default, with no extension logs. Enable it and inspect method/timing diagnostics; no caption text or signed URLs are logged.
- [ ] Restart Chrome or reload the extension; session transcripts clear while local settings remain.

## Privacy and permissions

- [ ] Inspect network traffic: requests go only to supported platform endpoints/CDNs and the requested short-link redirect chain; no analytics or transcript upload occurs.
- [ ] Check the manifest includes only `sidePanel`, `scripting`, `storage` and the listed hosts.
- [ ] Caption text containing markup displays as text and cannot execute scripts.
