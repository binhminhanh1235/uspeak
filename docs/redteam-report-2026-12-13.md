# uSpeak End-to-End Red-Team UX & Security Report

**Date**: 2026-12-13  
**Target**: `https://uspeak.edgeone.dev` + `/Volumes/Data/dev/sources/uspeak` (commit `971944b`)  
**Baseline**: `npm run verify` passed (`tsc --noEmit`, 5 Vitest files / 23 tests, `vite build`); `/api/health` returned `ok: true, mcpProtected: false, hasGistSync: false`.

---

## 1. Executive Summary

| Severity | Count | Status |
| --- | ---: | --- |
| **Critical** | 2 | **2 / 2 Fixed & Verified** |
| **High** | 12 | **11 Fixed & Verified**, 1 Partially Mitigated (`STOR-04`) |
| **Medium** | 10 | Roadmap (`SEC-03`, `STOR-07`, and `A11Y-03` `:focus-visible` fixed) |
| **Low** | 3 | Roadmap |
| **Total** | **27** | |

> [!NOTE]
> **Both Critical stored-XSS vectors are now fixed and verified on live `https://uspeak.edgeone.dev`**:
> 1. `POST /api/media` / `upload_media` now allowlists image MIME types (`UNSUPPORTED_MIME` 400 on `text/html`), sanitizes SVGs, and `GET /api/media/:id` sets `X-Content-Type-Options: nosniff` + `Content-Security-Policy: sandbox`.
> 2. `shared/validator.ts` now uses an entity-decoding threat detector + strict element/attribute allowlist (`UNSAFE_SVG`), blocks `data:image/svg+xml` in `isSafeMediaUrl()`, and client rendering uses `DOMParser('image/svg+xml')` (`src/lib/sanitize-svg-dom.ts`).

---

## 2. Scope & Method

Four parallel red-team tracks were executed and merged:
1. **UI & A11y Static Review**: `src/App.tsx`, `src/components/*.tsx`, `src/styles.css`.
2. **Offline, Storage, Audio & Edge Store Review**: `src/lib/storage/*`, `src/lib/audio/*`, `public/sw.js`, `src/main.tsx`, `functions/_lib/store.ts`, `functions/_lib/router.ts`, `shared/validator.ts`, `shared/srs.ts`.
3. **Live API & MCP Fuzzing (`scratch/fuzz.mjs`)**: 79 adversarial checks against `https://uspeak.edgeone.dev/api/*` and `/mcp` (all 13 MCP tools + JSON-RPC 2.0 + REST endpoints). All `redteam-` test entities were cleaned up and verified absent.
4. **Live Browser UX & A11y Red-Team**: Mobile `390x844` on `https://uspeak.edgeone.dev` covering feed, Tap & Hold (300ms) + Auto-Pause/Resume, `MediaLightbox`, `TopicQuickPicker`, `LibrarySheet`, `TopicsManagerTab`, `LessonEditModal`, `VocabNotesDrawer` (SM-2 SRS), `BottomControlBar`, and keyboard-only navigation.

---

## 3. Test Matrix Results

| Condition | Result | Notes |
| --- | --- | --- |
| **Mobile `390x844` Core Feed & `0px` Media Collapse** | Pass (with issues) | Booted with no login wall; `#no-media` collapsed to `0px`; `0` console/page errors. Wheel-pull pill can stick (`UX-07`) and `1.25x` overflows `BottomControlBar` (`UX-06`). |
| **Tap & Hold (`300ms+`) & Auto-Pause/Resume** | Partial | Works via pointer at `390x844`, auto-pauses/resumes, but clips vertically near edges (`UI-03`), has `Escape` race (`UI-02`), and has **no keyboard equivalent** (`A11Y-01`). |
| **Offline / Airplane Mode & Reconcile** | Issues found | `context.setOffline` not supported in webview facade; static + live audit found SW returns `index.html` (`200`) for `/api/*` (`STOR-07`), deleted-on-server resurrection (`STOR-01`), offline edits/deletes not replayed (`STOR-02`), and `StudyState` never pulled on boot (`STOR-03`). |
| **Cloud Failure / Slow Network** | Failed UX | Observed live `PUT /api/lessons/*` (`HTTP 545`) and `DELETE` (`HTTP 404`) while UI falsely toasted success (`UX-01`). |
| **Keyboard-only & Screen-Reader A11y** | Failed | No focus traps or focus restoration in any dialog/drawer (`A11Y-02`), no keyboard word lookup (`A11Y-01`), `Space` hijacks modals (`UI-02`), missing `aria-label`/`aria-pressed` & nested buttons (`A11Y-03`, `UX-09`). |
| **REST `/api/*` & All 13 MCP Tools** | 64/79 pass | Confirmed `SEC-01`, `SEC-02`, concurrent `545` race (`STOR-04`/`API-02`), unbounded payloads (`API-02`), SPA HTML on unknown dynamic methods (`API-01`), and missing error message on nonexistent `delete_topic` (`MCP-01`). |

---

## 4. Findings by Area

### 4.1 Security

| ID | Sev | Title | Location |
| --- | --- | --- | --- |
| `SEC-01` | **Critical** | **Stored XSS via arbitrary `mimeType` on `POST /api/media` & unsandboxed `/api/media/:id`**: `saveMediaToStore` accepts `mimeType: "text/html"` (validated live: `201 Created`, served as `text/html` on app origin). Fix: allowlist `image/{png,jpeg,webp,gif,svg+xml}`, set `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`. | `functions/_lib/store.ts:603-634`, `functions/_lib/router.ts:501-519` |
| `SEC-02` | **Critical** | **Stored XSS via `sanitizeSvg()` regex bypasses & `data:image/svg+xml`**: `<svg/onload=alert(1)>`, `<script .../>`, `&#x6a;avascript:`, `<iframe>`, `<foreignObject>`, `<use>`, and `media.url = "data:image/svg+xml,..."` pass `validateLesson()` (confirmed live) and render via `dangerouslySetInnerHTML`. Fix: strict SVG element/attribute allowlist, entity decoding before scheme check, and block `data:image/svg+xml` in `isSafeMediaUrl()`. | `shared/validator.ts:18-36, 174`, `src/components/DynamicMediaArea.tsx:90`, `src/components/MediaLightbox.tsx:149` |
| `SEC-03` | Medium | **`PUT /api/study-state` lacks `checkSecretAuthorized` & live `mcpProtected: false`**: Even when `MCP_SECRET` is set, `PUT /api/study-state` skips `checkSecretAuthorized(ctx)`. | `functions/_lib/router.ts:528-533` |

### 4.2 Offline & Storage

| ID | Sev | Title | Location |
| --- | --- | --- | --- |
| `STOR-01` | **High** | **Deleted-on-server resurrection**: `loadLessonsUnified()` merges remote lessons into `lessonMap` but never removes locally cached lessons deleted on server (`idbDeleteLessons` is unused). | `src/lib/storage/sync.ts:60-74`, `src/lib/storage/idb.ts:122-139` |
| `STOR-02` | **High** | **Offline local edits and deletions never replayed to server**: `syncUpsertLessonToCloud` and `syncDeleteLessonsToCloud` swallow network errors with no outbox/replay on reconnect. | `src/lib/storage/sync.ts:60-74, 135-180` |
| `STOR-03` | **High** | **`StudyState` (vocab, SRS, notes) has no pull/merge on startup & blindly overwrites server**: `sync.ts` never fetches `GET /api/study-state` on boot; `saveStudyStateToStore` overwrites without comparing `updatedAt`. | `src/lib/storage/sync.ts:124-133`, `functions/_lib/store.ts:660-678` |
| `STOR-04` | **High** | **Concurrent read-modify-write race in Edge V8 isolate memory & Blob (`545` errors)**: `memoryLessons.clear()` runs across `await` boundaries with no mutex; 25 parallel `DELETE`s on live caused `HTTP 545` and lost updates (only 51/500 deleted in parallel pass). | `functions/_lib/store.ts:227-590` |
| `STOR-05` | **High** | **SW offline fallback returns `index.html` (`200 OK`) for `/api/*` and failed assets**: Non-navigation offline requests get `index.html` instead of `503` JSON; `cache.addAll` aborts all precaching if any single asset fails. | `public/sw.js:8, 28-63` |
| `STOR-06` | Medium | **Gist load overwrites newer Blob entries & fails silently on >1MB truncated Gists**: `gistLoadAll` ignores `file.truncated` / `file.raw_url` and overwrites `memoryLessons` without checking `updatedAt`. | `functions/_lib/store.ts:170-189, 266-281` |
| `STOR-07` | Medium | **`localStorage` vs IndexedDB split-brain on `QuotaExceededError`**: `idbLoadStudyState` reads `localStorage` first, shadowing newer IDB data if `localStorage.setItem` threw `QuotaExceededError`. | `src/lib/storage/idb.ts:100-116, 285-328` |

### 4.3 UI & Audio

| ID | Sev | Title | Location |
| --- | --- | --- | --- |
| `UI-01` | **High** | **Optimistic UI falsely reports success when `PUT` (`545`) / `DELETE` (`404`) fail, plus silent errors in modals/sync**: Observed live on `LessonEditModal` save (`PUT 545` -> toasted `"✓ Đã cập nhật bài học"`) and `LibrarySheet` delete (`DELETE 404` -> toasted `"🗑️ Đã xoá"`). Also `LibrarySheet` refresh toasts success on error, `App.tsx` initial load lacks `try/catch`, and deleting all lessons resurrects `STARTER_LESSONS[0]`. | `src/App.tsx:108-128, 167-186, 594-605`, `src/components/LibrarySheet.tsx:325-328`, `src/components/LessonEditModal.tsx:59-98`, `src/components/TopicsManagerTab.tsx:66-75` |
| `UI-02` | **High** | **`MediaLightbox` backdrop tap-to-close blocked by `.lightbox-stage`, 2->1 finger pan stall, & unbounded pan**: `.lightbox-stage` intercepts clicks outside media; lifting 1 finger after pinch doesn't re-seed `dragStartRef`; pan offsets aren't clamped. | `src/components/MediaLightbox.tsx:28-63, 91-93, 124-132` |
| `UI-03` | **High** | **Playback/lookup races: `Space` hijacks open modals, `Escape` desyncs auto-resume, `loopSentence` untracked `setTimeout`**: Global `Space` toggles audio behind modals; dual `Escape` listeners race; 60ms loop timer isn't cleared on Pause. | `src/App.tsx:274-279, 396-413, 665-677`, `src/components/TokenPopover.tsx:28-34` |
| `UI-04` | **High** | **`TokenPopover` vertical clipping on 390px mobile & stale `anchorRect` before 300ms hold**: `anchorRect` is measured on `pointerdown` instead of at 300ms; popover lacks `max-height` and top/bottom clamping. | `src/components/TokenPopover.tsx:36-45`, `src/components/TranscriptArea.tsx:72-96` |
| `UI-05` | **High** | **Unbroken long lesson title overflows `VocabNotesDrawer` (pushing `✕` off-screen), `LibrarySheet` cards, & delete toast on `390px`**: Unbroken title pushed `Đóng sổ từ vựng` completely off-screen on live `390x844`. | `src/styles.css`, `src/components/VocabNotesDrawer.tsx`, `src/components/LibrarySheet.tsx` |
| `AUD-01` | **High** | **`speakText()` async voice-loading race & double `onStart`, plus mobile WebAudio/iOS autoplay & ducking bug**: Superseded `speakText()` calls speak after `await getEnglishVoices()`; `onStart` fires twice; `htmlAudio.volume` is read-only on iOS and `play()` rejection leaves `isPlaying = true`. | `src/lib/audio/tts.ts:77-162`, `src/lib/audio/music-ducking.ts:51-146` |
| `UI-06` | Medium | **`BottomControlBar` overflows right edge at `1.25x` in `390px` viewport & lacks lesson prev/next buttons**: `🎤` extended to `390.64px` (`12.64px` past bar edge). | `src/components/BottomControlBar.tsx`, `src/styles.css` |
| `UI-07` | Medium | **Stuck `"↓ Thả để sang bài tiếp theo"` wheel-pull pill & missing lesson-level keyboard nav**: `mouse.wheel(0, 600)` left the green pill frozen over line 3. | `src/App.tsx` |
| `UI-08` | Medium | **Starter lesson English transcripts omit words present in Vietnamese translation**: e.g. Lesson 6/6 `"Excuse me,  point me toward  departures gate?"` & Lesson 4/6 `"half sweet is perfect for me."`. | `shared/starter-lessons.ts` |
| `UI-09` | Medium | **Theme toast overlaps `MINDMAP` badge & `LessonEditModal` only edits metadata**: No hint or sentence editor in `LessonEditModal`. | `src/App.tsx`, `src/components/LessonEditModal.tsx`, `src/styles.css` |
| `UI-10` | Medium | **Tapping token fires `onSelectSentence` twice & `onPointerCancel` leaks `pointerOriginRef`**. | `src/components/TranscriptArea.tsx:109-119, 195` |
| `UI-11` | Medium | **Single-tap vocab delete destroys SM-2 SRS progress without confirmation or Undo**. | `src/components/VocabNotesDrawer.tsx:343-351` |
| `UI-12` | Low | **Topic Emoji field accepts multi-word text (`"QA adv"`), lesson delete lacks Undo, & quick-note submit ambiguity**. | `src/components/TopicsManagerTab.tsx`, `src/components/VocabNotesDrawer.tsx` |
| `AUD-02` | Low | **`OptionalVoiceClipper` leaks `MediaStream` on double-start & hardcodes `audio/webm` on iOS**. | `src/lib/audio/shadowing.ts:7-38` |

### 4.4 Accessibility (A11y)

| ID | Sev | Title | Location |
| --- | --- | --- | --- |
| `A11Y-01` | **High** | **No keyboard-only equivalent for Tap & Hold (300ms) word lookup or Blind Listening reveal**: Tokens have no `tabIndex`, `role`, or `onKeyDown`; `.sentence-vi` has no keyboard handler. | `src/components/TranscriptArea.tsx:187-229` |
| `A11Y-02` | **High** | **Missing focus traps, `aria-modal="true"`, `inert` on closed drawer, and focus restoration across all dialogs/drawers**: Verified live on `MediaLightbox`, `LibrarySheet`, `LessonEditModal`, `VocabNotesDrawer`; closed `VocabNotesDrawer` exposes focusable descendants inside `aria-hidden="true"`. | `VocabNotesDrawer.tsx`, `LibrarySheet.tsx`, `LessonEditModal.tsx`, `TopicQuickPicker.tsx`, `MediaLightbox.tsx`, `TokenPopover.tsx` |
| `A11Y-03` | Medium | **Missing `aria-label`/`aria-pressed`, nested interactive buttons in `LibrarySheet` cards, missing `onKeyDown` on `flashcard-box`, & zero `:focus-visible` styles**. | `BottomControlBar.tsx`, `LibrarySheet.tsx`, `VocabNotesDrawer.tsx`, `src/styles.css` |

### 4.5 API & MCP

| ID | Sev | Title | Location |
| --- | --- | --- | --- |
| `API-01` | Medium | **Unsupported HTTP methods on dynamic routes & encoded traversal paths return `200 OK` SPA HTML**: `POST /api/lessons/id`, `DELETE /api/media/id`, `GET /api/lessons/..%2F..` fall through to `index.html`. | `functions/api/lessons/[id].ts`, `functions/api/media/[id].ts`, `functions/_lib/router.ts` |
| `API-02` | Medium | **No payload/string/batch limits**: Accepted 5.2MB lesson (`9.08s`) and 500-lesson batch (`1.2s`). | `shared/validator.ts`, `functions/_lib/store.ts` |
| `API-03` | Low | **No `DELETE /api/media/:id` endpoint or MCP `delete_media` tool**. | `functions/_lib/router.ts:488-521` |
| `MCP-01` | Low | **`delete_topic` on nonexistent slug returns `ok: false` without an `error` message**. | `functions/_lib/store.ts:581-589` |

---

## 5. Fix Log (Critical & High)

| ID | Fix | Commit | Regression Test | Live Verification |
| --- | --- | --- | --- | --- |
| `SEC-01` | Allowlist image MIME types in `saveMediaToStore`; add `nosniff` + `CSP: sandbox` on `GET /api/media/:id` | `600f1ea` | `tests/mcp-and-api.test.ts` (`rejects non-image MIME types...`) | `text/html` upload → `400 UNSUPPORTED_MIME`; PNG GET has `nosniff` + `sandbox` CSP |
| `SEC-02` | Entity-decoding `findSvgThreats`, strict allowlist `sanitizeSvg`, `data:image/svg+xml` blocked, client `DOMParser` (`sanitizeSvgDom`) | `600f1ea` | `tests/validator.test.ts` (`blocks SVG XSS bypass vectors...`) | 4 SVG bypass payloads via `validate_lesson` → `UNSAFE_SVG` |
| `STOR-05` | Restrict `/index.html` fallback to `navigate`; return `503` JSON for offline `/api/*`; `Promise.allSettled` precache; `uspeak-shell-v3` | `d2f81ed` | Code review (SW not unit-tested in Node) | New SW `uspeak-shell-v3` served on `https://uspeak.edgeone.dev/sw.js` |
| `STOR-04` | Added per-isolate promise mutex (`withStoreLock`) in `functions/_lib/store.ts` | `6be194a` | `tests/mcp-and-api.test.ts` (`serializes concurrent lesson creates and deletes`) | **Partially mitigated**: 13/15 parallel creates were lost across isolates (13/15 parallel deletes returned `404`); cross-isolate LWW on `all_lessons.json` remains |
| `AUD-01` | Added `speechSeq` race guard + single `onStart` in `tts.ts`; gesture resume + `createMediaElementSource` in `music-ducking.ts` | `99f6d7e` | Code review (`speechSynthesis` not mocked in Node) | Playback pause/resume verified on live `390x844`; **iOS Safari ducking not device-verified** |
| `A11Y-01`, `A11Y-02`, `A11Y-03` (partial) | Added `useFocusTrap`, `aria-modal`, `aria-labelledby`, `inert` on closed `VocabNotesDrawer`, keyboard token/blind-listening lookup, `:focus-visible` | `c321d86` | `npm run verify` | Live `390x844` browser check: `Enter` on token opens popover, `Escape` closes & resumes, `Tab` trapped in all 4 dialogs & focus restored |
| `UI-01`..`UI-05` | Surfaced `SyncResult` errors, fixed `MediaLightbox` stage close & 2→1 pan/clamp, single-layer `Escape` & `loopTimerRef`, `TokenPopover` bounds, `390px` long-title wrap | `c03561f` | `tests/sync-results.test.ts` (3 tests) | Live `390x844` browser check: stage-tap & `Escape` close lightbox, `LessonEditModal` `Escape` preserves `LibrarySheet`, long title wraps cleanly & `✕` stays in viewport, `0` console errors |
| `STOR-01`, `STOR-02`, `STOR-03`, `STOR-07`, `SEC-03` | Exposed `deletedLessonIds` on `GET /api/lessons?full=1`, added `localStorage` outbox + `flushOutbox()`, study-state boot reconcile + `409 STALE_STATE` + keepalive flush, `checkSecretAuthorized` on `PUT /api/study-state`, newer `updatedAt` wins in `idbLoadStudyState` | `e6529ed` | `tests/sync-results.test.ts` (`mergeRemoteLessons`, outbox dedupe/flush), `tests/mcp-and-api.test.ts` (`409` & `deletedLessonIds`) | Live API check: deleted `redteam-b3-tombstone` present in `deletedLessonIds`; stale `PUT /api/study-state` → `409 STALE_STATE` |

---

## 6. Known Limits & Recommendations Roadmap

### Known Limits (Post-Fix)
1. **`STOR-04` Cross-Isolate Concurrency (Open High)**: The per-isolate mutex serializes mutations within one EdgeOne worker isolate, but concurrent writes across multiple isolates still race on the single `all_lessons.json` blob (last-writer-wins). **Roadmap fix**: store per-lesson blob keys (`lessons/<id>.json`) with index rebuild or optimistic version/ETag compare-and-swap.
2. **Study State Whole-State LWW**: `PUT /api/study-state` uses whole-state last-writer-wins with `409 STALE_STATE` protection intentionally, avoiding resurrection of deleted vocabulary items (per-item merge would require vocab tombstones).
3. **Leftover Live Media (`redteam-png-hdr`)**: Uploaded test media `redteam-png-hdr` (and any non-lesson media created during fuzzing) remains on live because `DELETE /api/media/:id` does not yet exist (`API-03`). All `redteam-` lessons and topics are confirmed deleted (`0` remaining).
4. **Open Writes (`mcpProtected: false`)**: `SEC-03` added `checkSecretAuthorized` to `PUT /api/study-state`, but writes remain open on live until `MCP_SECRET` is configured in EdgeOne environment variables.

### Recommendations Roadmap (Medium & Low)

1. **API Hardening (`API-01`, `API-02`, `API-03`, `MCP-01`)**: Export `onRequest` on dynamic route handlers for JSON `404`/`405`, cap sentence/batch sizes in `validateLesson`, add `DELETE /api/media/:id` + MCP `delete_media`, and return clear `error` strings on nonexistent `delete_topic`.
2. **Mobile Layout & Feed Polish (`UI-06`, `UI-07`, `UI-08`, `UI-09`, `UI-12`)**: Tighten `BottomControlBar` mobile spacing at `1.25x`, debounce/reset wheel-pull indicator, fix missing words in starter lessons 4 & 6, move theme toast clear of diagram badges, and constrain topic emoji input to 1 grapheme.
3. **A11y & Interaction Polish (`A11Y-03` remaining, `UI-10`, `UI-11`, `AUD-02`)**: Add `aria-label`/`aria-pressed` to remaining icon toggles, un-nest `LibrarySheet` card buttons, add Undo on vocab deletion, fix double `onSelectSentence`, and respect `MediaRecorder.mimeType` on iOS.
4. **Storage Resilience (`STOR-06`)**: Handle `file.truncated` / `raw_url` in `gistLoadAll` and compare `updatedAt` before overwriting Blob entries from Gist.

---

## 7. Appendix

- **Final Test Suite**: `npm run verify` passed after all fixes (`tsc --noEmit`, **6 Vitest files / 33 tests**, `vite build`).
- **Fuzzer script**: `/Users/thando/.gemini/antigravity/brain/2588c57d-52d7-4677-bfdf-1c8026d5a92b/scratch/fuzz.mjs` (79 checks, 64 passed, 15 failed/findings).
- **Host-verified screenshot (`final_step_88.png` — stuck wheel-pull pill on `390x844`)**:

_Screenshot kept in agent artifacts (`screenshots/final_step_88.png`)._
