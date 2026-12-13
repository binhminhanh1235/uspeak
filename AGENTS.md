# uSpeak — L5 Autonomous Orchestrator Guide

## Repo Map
- `shared/`: Domain schema, 6 WCAG themes (`themes.ts`), lesson validator + SVG sanitizer (`validator.ts`), 6 starter lessons (`starter-lessons.ts`).
- `functions/`: EdgeOne Pages Functions (`_lib/store.ts`, `_lib/router.ts`, `api/*`, `mcp/*`). Zero-dependency JSON-RPC 2.0 MCP server (11 tools) + REST API.
- `src/`: Preact mobile-first PWA (`App.tsx`, `components/*`, `lib/audio/*`, `lib/storage/*`, `lib/device/*`).
- `tests/`: Vitest unit & integration tests (`themes`, `validator`, `mcp-and-api`).

## Non-Negotiable Invariants
1. **Edge V8 Isolate Safety**: Never import Node built-ins (`fs`, `stream`, `buffer`, `ws`, `child_process`) inside `functions/`. Always send `User-Agent` on GitHub Gist requests. Decode base64 with Web `atob`/`Uint8Array`.
2. **3-Tier Offline-First Storage**: Client reads/writes IndexedDB + `localStorage` first, reconciles with `/api/lessons?full=1`, backed by EdgeOne Blob (`@edgeone/pages-blob`) and optional GitHub Gist. Never block on missing cloud credentials.
3. **Zero-Config UX**: App boots directly into learning feed. No login wall, no forced mic permissions, no noisy config screens.
4. **6 WCAG Themes & Dynamic Media**: Preserve exact hex palettes in `shared/themes.ts` and `0px` collapse when `media === null`.

## L5 Autonomous Execution Gate
- Run `npm run verify` (`tsc --noEmit && vitest run && vite build`) after every change.
- Delegate complex multi-file implementation to `.agents/agents/dev-agent.md` (`claude-sonnet`) and browser UI/console QA to `.agents/agents/browser-tester.md` (`flash`).
- **Token Hygiene**: Keep this file as the single source of truth. Never duplicate rules into `.cursorrules`, `CLAUDE.md`, or bloated generic skills.
