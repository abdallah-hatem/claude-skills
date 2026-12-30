# claude-skills

My [Claude Code](https://claude.com/claude-code) skills — the conventions I'd otherwise
re-explain at the start of every project, written down so the agent reads them instead.

## Install

```bash
claude plugin marketplace add abdallah-hatem/claude-skills
claude plugin install abdallah-skills@abdallah-hatem
```

Restart the session afterwards; skills load at startup.

## What's in it

| Skill | Fires on |
|---|---|
| **building-frontends** | any UI work — design system, colour tokens and motion, components, forms, styling, loading states, i18n/RTL, data fetching |
| **building-backends** | any API work — controllers, services, DTOs, Prisma, auth, pagination, errors |
| **building-mobile** | any Expo / React Native work — screens, navigation, lists, sheets, forms, data fetching against a NestJS API or Supabase, RTL, EAS builds and OTA updates |
| **designing-mobile** | the look of a mobile app — direction, native-first with the brand on top, tokens, motion and haptics, the themed kit |
| **capturing-corrections** | a correction worth recording so it doesn't have to be given twice |
| **deploying-to-vercel** | deploying a Nest/Express/Next app, and the failures that look like nothing is wrong |
| **deploying-to-vps** | self-hosting a web app on a VPS with Coolify/Docker behind Cloudflare — hardening, panel lock, proxy-aware app code, DNS moves that keep email, edge caching and purge, R2, email, backups proven by restore, monitoring, launch order |
| **build-software** | `/build-software` only — a new app from idea to production, a feature added to an existing app, or an app built without it adopted first (its business and design docs written from the code as it is), run guided or fully autonomous, for web, mobile, or both. Business doc, edge-case tests, house lint rules, every checkable rule enforced by a guard in required CI (with a loose-guard checklist and a rules audit for adopted repos), a design approval, parallel subagent waves, git flow with PRs into `dev` and `production`, preview and production deploys on Vercel, a self-hosted VPS or EAS, and test logins kept in a gitignored file |

Each keeps `SKILL.md` as a scannable contract and pushes detail into sibling files that load
only when they're relevant.

**The rules are enforced, not remembered.** Every skill links a `guards.md` that says what catches each of its
rules: lint, a test, a CI script, a check after the release, or — for what the agent itself does — a lock, a
`PreToolUse` hook that refuses the command before it runs, in subagents too
([how to build one](plugins/abdallah-skills/skills/build-software/enforcement.md#rules-about-what-the-agent-does)).
`scripts/check-skills.mjs` fails this repo's own CI when a skill names nothing that enforces it, a row of a map is
unfinished, a link leads nowhere, or a new rule has no guard: `scripts/rules.json` says, for every rule, which guard
holds it or why only a person can judge it. `tests/list-state` runs one rule's guards against a small Next.js app, on a
screen that follows the rule and on one that breaks it.

**building-frontends** — Next.js · TypeScript · Tailwind · shadcn/ui · Zustand ·
react-hook-form + zod. Reusability contract, logical-property RTL, skeletons over spinners,
a CSS-only scrollbar, and the form rules (required asterisk, placeholder *and* label, the
16px iOS-Safari zoom fix). A verified ESLint config turns the mechanical rules into errors, and `guards.md` maps every
other checkable rule to the static test or runtime smoke check that fails CI.

**building-backends** — NestJS · Prisma · Passport-JWT · class-validator · Jest.
Controller → service → repository, a single response envelope with a matching exception
filter, DTO conventions, RLS multi-tenancy, Docker for local/test/prod, a two-tier
testing setup, and a verified ESLint config for the layering rules; `guards.md` maps the rest to
route-inventory tests, an isolation inventory, and migration checks in CI.

**building-mobile** — Expo · expo-router · NativeWind · React Native Reusables · React Query ·
react-hook-form + zod. The kit first and no raw React Native controls (lint-enforced), feature folders,
one data client for NestJS or Supabase, RTL on native, EAS channels and OTA-vs-store-build rules, and
Maestro smoke flows. Loads the official `expo` plugin's skills where they apply.

**designing-mobile** — the mobile counterpart of `frontend-design`: a committed direction,
platform-native navigation with the brand in colour, type, motion and a few signature moments, and
tokens shared with the web.

## Agents

| Agent | Used by | Does |
|---|---|---|
| `business-alignment-reviewer` | `/build-software` | Checks a plan, or a task's diff, against `docs/BUSINESS_LOGIC.md` — including whether every business rule has an edge-case test that tries to break it. Reports conflicts, missing coverage, or a doc that's out of date. Read-only. |
| `ui-auditor` | `/build-software` Verify, and before each release PR | Enumerates every screen, tab, modal, sheet, menu and empty/loading/error state from the code, drives the app to each (Maestro on the iOS simulator for Expo, Playwright for web) as the seeded accounts, and screenshots it in light/dark, LTR/RTL (Arabic), small and large device, plus the largest Dynamic Type. Then looks at every shot for overflow, overlap, misalignment, wrong arrow direction, cut-off sheets, safe-area bleed, untranslated text, Western digits in Arabic and anything out of place. Reports findings with severity and screenshot paths, and every screen it couldn't reach. Never edits app code; one simulator at a time, shut down when done. |

## Hooks

`hooks/` holds the pieces `capturing-corrections` needs — a skill alone can't guarantee
anything, because the model decides when to invoke it. Hooks are run by the harness.

| Hook | Event | Does |
|---|---|---|
| `capture-correction.sh` | `UserPromptSubmit` | notices correction-shaped messages and asks the model to record the rule |
| `load-learnings.sh` | `SessionStart` | **Superseded by the `learnings` mod** — use it only without mods. It sends the same files as hook context, which is cut to a 2KB preview once LEARNINGS passes ~10KB |
| `burn-warn.py` | `UserPromptSubmit` | warns when the 5-hour usage window is burning fast, compared with your own usual block — the median of your last 45 days, learned, not a fixed number |
| `statusline-burn.py` | `statusLine` | the 5-hour burn in the status line; also the engine `burn-warn.py` imports, so it must sit at `~/.claude/statusline-burn.py`. Run it once with `--rebuild-history` to learn from past transcripts; `--stats` shows what it has learned |
| `session-state.sh` | `SessionStart` | loads the work's state into every new, resumed, cleared, or compacted session: a `/build-software` run's `docs/BUILD_LOG.md` header, or the repo's handoff note from `~/.claude/handoffs/` |
| `pre-compact.sh` | `PreCompact` | tells the compaction summary what must survive — goal, finished work with hashes, work in progress, decisions, next step — and the build log's current stage |
| `stop-handoff.sh` | `Stop` | after a reply that made real progress (a commit, or files changed with the note 30+ min old), has the model write the why / in-progress / next step into the repo's handoff note — silent otherwise, skipped in a `/build-software` run, can't loop |
| `session-end-handoff.sh` | `SessionEnd` | writes the facts half of the handoff note when a session ends — branch, commits, uncommitted files, the user's last requests — keeping the model's summary above it |
| `subagent-sweep.sh` | `SubagentStop` | kills whatever a finished sub-agent left running, so nothing sits idle for hours: every process whose command line or working directory is inside that agent's worktree (`.claude/worktrees/agent-<id>/`, whole tree), orphaned worktree `jest`, and any node/npm `jest` whose whole tree has been idle 45+ min. Never touches Claude or MCP servers. Logs each kill to `~/.claude/logs/subagent-sweep.log` |

Copy them somewhere stable and wire them up in `~/.claude/settings.json`:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/capture-correction.sh", "timeout": 5 }] }
    ],
    "SessionStart": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/session-state.sh", "timeout": 5 }] }
    ],
    "PreCompact": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/pre-compact.sh", "timeout": 5 }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/stop-handoff.sh", "timeout": 10 }] }
    ],
    "SessionEnd": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/session-end-handoff.sh", "timeout": 10 }] }
    ],
    "SubagentStop": [
      { "hooks": [{ "type": "command", "command": "~/.claude/hooks/subagent-sweep.sh", "timeout": 30 }] }
    ]
  }
}
```

Use absolute paths if `~` doesn't expand in your shell. Every script exits 0 on unexpected
input, so a broken hook can never block a prompt or a compaction. `subagent-sweep.sh` needs `lsof`,
`pgrep` and `python3` (all stock on macOS). `session-state.sh` reads
`jq` and `git`; `SessionStart` also fires after a compaction (source `compact`), which is when
it asks for the build log or the handoff note to be brought up to date.


## Companion skills

`building-frontends` and `build-software` lean on five of Emil Kowalski's skills for web motion
craft and worst-case data — install them once:

```bash
npx skills add emilkowalski/skill -g -a claude-code -s emil-design-eng -s animate -s review-animations -s break-ui -s mobile-native
```

## Mods

Function-hook plugins that change Claude Code itself (bands above the prompt, commands, notifications).
They need a Claude Code build with function hooks (early access; written against 2.1.289), and each
installs on its own:

```bash
claude plugin install dev-watch@abdallah-hatem
```

| Mod | What it does | Tokens |
| --- | --- | --- |
| `dev-watch` | When a turn ends with Docker, simulators, the Android emulator or dev servers (Next, Nest, Vite, Metro, Playwright…) still running, a band lists them with **Stop all** / **Keep running**. `/stopdev` runs the full teardown, including force-closing terminal apps. In the desktop app, a **Background tasks** button toggles the tasks pane. | none |
| `burn-meter` | A band with your 5-hour usage: burned, projected by reset, easy/normal/heavy against your own learned history. Uses `~/.claude/statusline-burn.py` if you have one, else its bundled copy. Hidden in the terminal, where a statusline does the job. | none |
| `learnings` | Puts `~/.claude/LEARNINGS.md` and the project's `.claude/LEARNINGS.md` in full into the main session's system prompt (subagents skipped), so no recorded correction is cut off. | the file's size, cached |
| `agent-watch` | A band of running subagents with elapsed time and step progress from their to-do list ("step 3 of 7: Writing tests"), red when one has been quiet 5 min or sits on a background run 2 min. | none |
| `control-watch` | A band of what Claude is controlling right now or in the last minute — your Chrome, desktop apps, the built-in browser, Docker, simulators, terminals — and a macOS notification with sound when it takes over your Chrome or an app. | none |

The Code tab doesn't show a mod's toasts, which is why `control-watch` uses a macOS notification.
To run a mod from a working copy instead of installing it, list its folder in
`CLAUDE_CODE_PLUGIN_DIRS` (colon-separated) in the `env` block of `~/.claude/settings.json`.

## Editing these

Edit here, not in `~/.claude/skills/` — the plugin install is what your machines read.

**Bump `version` in `plugins/abdallah-skills/.claude-plugin/plugin.json` in the same commit.**
`claude plugin update` compares version strings, so without a bump it reports
"already at the latest version" and silently keeps serving the old files.

```bash
claude plugin marketplace update abdallah-hatem
claude plugin update abdallah-skills@abdallah-hatem
```

Then restart the session; skills load at startup.

## Adapting these

They encode *my* stack. The line that matters is in each skill:

> **The existing project's stack always wins.**

Fork it and swap the stack table for yours — the structure (a short contract, detail in
sibling files, a red-flag checklist) is the reusable part.

## License

MIT
