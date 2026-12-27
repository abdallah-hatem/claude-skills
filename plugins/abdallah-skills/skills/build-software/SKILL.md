---
name: build-software
description: Use when the user asks to build an app, a product, or named phases or milestones of one ("build Aesthetica phases 1–2", "build me a booking app", "continue the build"), to add a whole feature to an app through the full pipeline, to bring an existing app built without this skill into the pipeline, or runs /build-software — web, mobile, or both, on the NestJS + Next.js + Expo stack. Not for a bug fix, a small change, a refactor, or a question.
---

# Build Software

The pipeline from an idea to a deployed app, a shorter one for adding a feature to an app that
already exists, and an adopt step for an app that was built without it. This skill owns the **order**, the **gates**, and **which skill to load when** — not
the rules. Those live in the stack skills and in the reference files beside this one, loaded at the
stage that needs them.

**In an existing repo, read its `CLAUDE.md`, `docs/BUSINESS_LOGIC.md`, and `docs/DESIGN.md` first.**
The repo's branching, test commands, and verification steps override anything here.

## Not for this skill

This pipeline builds a product or adds a feature to one. Most changes are neither, and pushing them
through six or eight stages wastes hours and tokens.

| Change | Do this instead |
|---|---|
| **A bug** | `superpowers:systematic-debugging` — reproduce it, write a test that fails, fix it, then a `fix/<name>` PR into `dev` ([shipping.md](shipping.md)) |
| **A small change** — copy, a style tweak, a config value, a dependency bump | a `chore/<name>` branch, a visual check, the same PR into `dev` |
| **A refactor** that changes no behavior | the existing tests pass before and after; no spec, no plan |
| **A question or an investigation** | answer it — there is nothing to ship |

The test: **does it add or change what the product does for a user?** If not, it doesn't belong here.

## Ask first

Before anything else, ask one question with `AskUserQuestion`:

**Run mode**
- **Guided** — stops at every gate below that waits for the user.
- **Autonomous to preview** — decides every gate itself, ships to the `dev` preview, and ends at the
  release PR.
- **Fully autonomous** — decides every gate itself and doesn't stop until the app is live in
  production.

Skip the question when the invocation already answers it (`/build-software autonomous <goal>`), or
when `docs/BUILD_LOG.md` already records it — then resume from the log. Autonomous runs log every
decision in the build log (an index at `docs/BUILD_LOG.md` linking to small per-phase and per-task
files under `docs/build-log/` — [autonomous.md](autonomous.md)), and still stop for money, missing access, and irreversible data loss:
[autonomous.md](autonomous.md).

## Modes

| | New app | Adopt | Feature |
|---|---|---|---|
| **Use when** | the repo has no app code yet | the repo has a working app but no `docs/BUSINESS_LOGIC.md` — built without this skill | the repo has a business doc and a design system |
| **Stages** | all eight, below | Survey → Business + design docs → Confirm → Checks → then Feature | Context → Feature spec → Plan → Build → Verify → Ship |
| **Skips** | — | intake and the design direction — it writes down what exists | intake, the full contract, and the design system — it uses what exists |

Pick the mode from the repo, not from how the request is worded; if the two disagree, ask. **Code
without a business doc is never new-app mode** — running intake and a design stage over a finished app
redesigns it. Adopt it first: it describes the app as it is, confirms that with the user, adds the
checks, and hands over to feature mode: [adopt-mode.md](adopt-mode.md).

**Feature mode follows every rule below.** Its spec includes the exact edit to
`docs/BUSINESS_LOGIC.md` and **stops for approval only when the feature changes a business rule, a
role, money, or the data model**. Its Verify runs the whole suite and every smoke spec, not only the
new ones. A feature that needs a new design direction, a new kind of user, or a change to how tenants
are separated is architecture — use new-app mode. Its Context stage explores the code the feature touches before planning. Stage by stage: [feature-mode.md](feature-mode.md).

## The business doc

`docs/BUSINESS_LOGIC.md` is the living source of truth for what the business is and how it behaves.
A spec records one decision; this file is what is true **now**. It holds:

- **The business** — what it does, for whom, and how it earns money
- **Roles** — who can do what
- **Entities and their rules**, and **flows** step by step, including what happens when a step fails
- **Invariants** — rules that must never break ("a paid booking is refunded, never deleted")
- **Money** — pricing, discounts, rounding, refunds
- **Scope** — what is built, what is **Planned**, and what is deliberately left out

Business terms only — no table names, endpoints, or components, or it goes stale with every refactor.

**It is split from the start.** `docs/BUSINESS_LOGIC.md` is a short index (keep it under ~10 KB): what
the markers mean (DECIDED, OPEN, GUESS…), then one line per section — number, title, link, what it
covers. Each section lives in its own file, `docs/business/NN-slug.md`; dated change notes are
**one file per change** in `docs/business/recent-changes/` (`YYYY-MM-DD-NNN-<slug>.md`), with
`00-recent-changes.md` only explaining the folder — never one shared file, because parallel PRs
all appending to it conflict. "§N" in a brief, commit or code
comment means the file the index lists for §N. One file holding the whole doc grows past what every
task can afford to read: every agent pays for all of it to use one section. When a section file passes
~40 KB, split it in two and add the index line. Adopting a repo whose business doc is one large file
starts by splitting it this way, content moved verbatim, and proving the pieces rebuild the original.

1. **Read the index before every task, then only the sections the task touches.** That is how a new
   session, or a subagent, recovers the business. A brief names the section files, never "read the
   business doc".
2. **Every behavior change updates its section file in the same commit**, adds its own file to
   `docs/business/recent-changes/`, and changes the index line only if the section's scope changed. Otherwise
   the task isn't done.
3. **When the business changes mid-build, the doc changes first.** Then the alignment review on the
   plan finds the tasks the change affects, then the code changes.

## The design gate

How much a visual change needs the user depends on its size and the run mode — one rule, used by
`building-frontends` and `designing-mobile` too:

| Change | Guided | Autonomous — to preview or fully |
|---|---|---|
| **Big** — a new app's look, a restyle, a new design direction, a new area or page type with its own look, anything that changes how the whole app or a whole area feels, **changing how an existing screen lays out its content (a table becoming cards, a list becoming a board) or the navigation structure (grouping or reordering the sidebar)** — even for one screen, even mid-build | Mock **three** clearly different, bold options (light and dark; phone screens for an app), show them, **stop for a pick** — or a mix | No mockups, no question. Choose the direction yourself, bold rather than quiet, record it and why in the build log, and build |
| **Small** — a screen, component or tweak built from the existing design system, a new variant, a layout that follows an existing pattern | Decide yourself and build; show a screenshot as it lands, don't wait for a reply | Decide yourself and build |

When unsure whether a change is big, it is big — in a guided run. Show the mockups **unasked**: a layout or navigation change is never built first and shown after. An autonomous run, to preview or
fully, never stops for design: it keeps going until the goal is done, and the screenshots of every
screen go in the build log for the user to look at afterwards.

## Test credentials

Every test login — local, preview, and production before launch — goes in `CREDENTIALS.local.md` at
the repo root, so the user can sign in to any environment. **The repo is public, so the file is
never committed.** Before writing any value:

```bash
grep -qxF '*.local.md' .gitignore || echo '*.local.md' >> .gitignore
git check-ignore -q CREDENTIALS.local.md && echo "ignored — safe to write"
```

If that doesn't print, stop. Layout and rules: [credentials.md](credentials.md).

The same file keeps the **integrations register** — every third-party account, resource, id,
region, endpoint, bucket and key the project uses, and where each secret's value lives
(`~/.config/<project>/`, mode 600, never the repo). It is written automatically, in the same step
an account is chosen, a resource is created, or the user hands over a key or a setting.

## Task classes

Not everything is worth testing, and not everything needs a business review. Every task in the plan
gets one class, and the class decides both:

| Class | Covers | Tests | Alignment review |
|---|---|---|---|
| **`logic`** | business rules, money, permissions, data writes, tenant isolation — anything the business doc names | unit, edge cases, full flow | after the task |
| **`ui`** | screens with behavior: forms, validation, conditional states, anything a user can get wrong | component tests for that behavior, plus a smoke spec | in the release review |
| **`surface`** | styling, copy, layout, static pages, config, dependency bumps | none — the smoke screenshots are the check | in the release review |

- **When unsure, go up a class.** A task is `logic` if breaking it would be wrong for the business,
  not merely ugly — so a form that blocks a refund larger than the amount paid is `logic`.
- **Tests prove behavior, never appearance.** No test that a button renders, a class is applied, or
  a heading reads some text.
- **The reviewer checks the classes on the plan**, so no task can be classed down to dodge its tests.

## Rules are enforced, not remembered

**Every rule in these skills is followed, and followed because something stops the work when it is
broken** — not because the agent read it. A rule that depends on being remembered will be broken: by a
long session, a new session, or a subagent whose brief left it out.

Every rule a machine can check — from the stack skills and from the repo's own docs — has a **guard**
that fails required CI: a lint rule, a type, a static guard test, a runtime smoke check, an e2e
assertion, a CI script, or a repo setting. Set up from the first commit, not after the first defect.

**Rules about what the agent does get a lock.** CI sees the code, never the commands that made it: where
tests may run, which accounts and databases may be touched, what is never deleted. Those are refused
before they run by a `PreToolUse` hook, which binds subagents too:
[enforcement.md](enforcement.md#rules-about-what-the-agent-does).

- **A correction from the user is a rule.** Its guard or lock is built in the same turn. "I saved it as a
  rule" is not an answer to a rule that was broken.
- **A rule and its guard land in the same PR.** A rule no machine can judge is marked
  `review only: <why>` in the conventions doc, beside the others' guard files.
- **A new guard fixes the violations it finds.** What can't be fixed now is allow-listed per
  occurrence with a reason, and the list only shrinks.
- **Guards never change app behaviour** — they read code, config, or the running app.
- **A guard must not be loose**: proven to fail, fails closed, never passes on an empty inventory,
  matches by import or type rather than name, exact refusal status plus a positive control, runtime
  checks at every state rather than only after `page.goto`.

Kinds of guard, the loose-guard checklist, and the rules audit for an existing repo:
[enforcement.md](enforcement.md). Each stack skill maps its rules to guards: `building-frontends` →
[guards.md](../building-frontends/guards.md), `building-backends` →
[guards.md](../building-backends/guards.md), `building-mobile` and `designing-mobile` →
[guards.md](../building-mobile/guards.md), `deploying-to-vps` and `deploying-to-vercel` →
[guards.md](../deploying-to-vps/guards.md).

## Staying light

A long run gets expensive because the conversation keeps growing and every turn re-sends it. Four
rules keep it small — commands and examples in [efficiency.md](efficiency.md):

1. **State lives in files, not in the conversation.** Every run — guided or autonomous — keeps
   `docs/BUILD_LOG.md`, the plan's checkboxes, and the business doc current, so a compaction or a new
   session loses nothing. **Update the log the moment each step lands** — a merge, a fix, a review
   verdict, a push, a PR, a hold lifted, a request queued. Never batch it for later: a log that lags
   even one step is how the user finds it stale. **The log has one writer: the main thread (whoever
   merges).** Feature and fix PRs — subagents' included — never edit `docs/BUILD_LOG.md`; their PR
   body ends with a short "Log entry", and the merger writes it into the log right after the merge
   (a small docs PR when the branch is protected). Parallel PRs all appending to the same spot of the
   log is what makes them conflict. At session start, compare the log with the PRs merged since and
   add any missing entry. A repo whose docs say otherwise wins.
   **Every queued request lives in the log's `## Next up` section** — whatever the user calls it
   ("add to todo", "later", "next up", "queue it"). Never a separate TODO file, issue list or note.
   Each item keeps the user's decisions and open points under it, and is **removed from Next up only
   when it is fully done** (built, verified and shipped or merged); a half-done item stays, marked
   with where it stands.
2. **The main thread coordinates; subagents do the heavy work.** Build tasks run in fresh subagents,
   whose file reads, test output, and debugging are discarded when they report back. This happens on
   its own in every run — no one has to clear anything.
3. **Output is short.** One line per finished task; specs, plans, and reports go to files and the chat
   points to them; nothing already written gets restated.
4. **Tests are quiet.** The full log goes to a file; the conversation gets the summary line and the
   failures.

In a guided run, each approval gate ends with a one-line suggestion to `/clear` and run
`/build-software` again — the user is there anyway, and the run resumes from the build log.

## Stages — new app

| # | Stage | Load | Gate |
|---|---|---|---|
| 1 | Intake | `grilling` (or `superpowers:brainstorming`) | — |
| 2 | Spec + business doc | — | **user approves both** |
| 3 | Contract | `abdallah-skills:building-backends` (or the existing backend) | — |
| 4 | Design system | `frontend-design` (or `epic-design` for a marketing site); `designing-mobile` for an app | **user picks one of three mockups** — guided only ([the design gate](#the-design-gate)) |
| 5 | Plan | `superpowers:writing-plans` | **classes, edge cases, alignment review** |
| 6 | Build | `abdallah-skills:building-backends` / `building-frontends` / `building-mobile`, per task | **tests by class · review for `logic`** |
| 7 | Verify | `superpowers:verification-before-completion` | **all green + smoke check + UI audit** |
| 8 | Ship | the hosting target's skill: `abdallah-skills:deploying-to-vercel` (Vercel) or `abdallah-skills:deploying-to-vps` (self-hosted VPS: Coolify/Docker, Cloudflare); `building-mobile` → `release.md` for an app | **dev: automatic · production: user says go · rollback on failure · a store build always waits for the user** |

In an autonomous run, every gate that waits for the user is decided with the recommended default and
logged in `docs/BUILD_LOG.md` instead — **design included: no autonomous run stops for mockups**
(see the design gate below and [autonomous.md](autonomous.md)).

### 1. Intake

Ask only what changes the architecture: who it's for, what the first version includes, where it runs,
whether it's multi-tenant, **which platforms** (web, mobile, or both — and for mobile, iOS, Android, or
both), and **which backend** (a NestJS API this run builds, or an existing NestJS API or Supabase
project the app connects to). Decide everything smaller yourself with the recommended default and
record each choice in the spec.

### 2. Spec and business doc

Write `docs/specs/YYYY-MM-DD-<topic>.md`: users and roles, entities, flows, what is out of scope, and
the defaults chosen at intake, including the platforms and the backend. Then create or update
`docs/BUSINESS_LOGIC.md` from it.

**Layout follows the platforms:** web + mobile → `apps/api`, `apps/web`, `apps/mobile`, and
`packages/shared` for the zod schemas, API types, locale files, tokens, and pure logic both use.
Mobile only → `apps/mobile` (plus `apps/api` when this run builds the backend). **Stop for
approval of both.** No code before they are agreed.

### 3. Contract

Before splitting work, fix the seam between backend and frontend — every endpoint, its DTO, and its
response shape inside the envelope — and write it into the spec. When the app connects to a backend
that already exists, the contract records what that backend offers instead of designing it. It is what lets the two sides be
built independently without disagreeing when they meet.

### 4. Design system

Skip this only when the project already has one. Load `frontend-design` — or `epic-design` for a
marketing site — set the direction from the spec, and put it in code before any screen exists,
following `building-frontends` → `design-system.md`: colour tokens for light and dark mapped into
Tailwind, fonts through `next/font` covering Arabic, motion tokens, and `docs/DESIGN.md` with the
feel, colour roles, type, motion, and what to avoid — no values.

A new app's look is a big design change, so it follows [the design gate](#the-design-gate): mock
**three** clearly different, bold directions — each with its palette, type scale and one
representative screen in light and dark, on one preview page or through the `design` skill — and
**stop for the user's pick** (or a mix). A look agreed now is cheap; a look changed after twenty
screens is a rewrite. In an autonomous run (to preview or fully), choose the direction yourself,
log it with the reason, and build — no mockups, no stop.

**For a mobile app, load `designing-mobile`** instead: native-first with the brand on top, tokens in
NativeWind (shared with the web through `packages/shared` when both exist), and the React Native
Reusables kit themed from them. The preview is the themed kit on a phone, in light and dark. With
both platforms, one direction covers both and the preview shows a screen on each.

### 5. Plan

Break the spec into tasks, each with a **class**, an area (`backend` / `frontend` / `infra`), and what
it depends on — the dependencies decide what can run in parallel. Apps add the area `mobile`, which is
independent of `frontend` once the contract is fixed.

**Every `logic` task lists its edge cases before any code**, drawn from the business doc first, then
the contract, then the stack checklist — each written with its expected outcome and its source. `ui`
tasks list only their interaction cases; `surface` tasks list none. Show the lists with the plan, then
run the alignment review. How to derive and write them: [planning.md](planning.md).

### 6. Build

Before the first task, set up what every later check depends on:

1. **Repository** — the repo, and its `production` and `dev` branches: [shipping.md](shipping.md).
2. **Seed data** — one test account per role and realistic data for every flow, with the logins in
   `CREDENTIALS.local.md`: [verification.md](verification.md).
3. **Smoke specs** — the Playwright setup that signs in as the seeded accounts:
   [verification.md](verification.md).
4. **Isolated e2e** — the e2e harness takes its database URL and app ports from the environment, and a script
   creates one database and one port block per parallel agent, so agents run e2e side by side instead of
   queuing on one database: [subagents.md](subagents.md).
5. **Lint and typecheck** — every app gets its stack's house config and `lint` / `typecheck` scripts:
   `building-backends` → [lint.md](../building-backends/lint.md), `building-frontends` →
   [lint.md](../building-frontends/lint.md), `building-mobile` → [lint.md](../building-mobile/lint.md). A repo that already exists gets it too, with its current
   violations frozen — lint is a check, not a stack change.
6. **For a mobile app** — the official `expo` plugin installed (`claude plugin install
   expo@claude-plugins-official`; `building-mobile` loads its skills), EAS project and channels set up
   per `building-mobile` → [release.md](../building-mobile/release.md), and Maestro smoke flows that
   sign in as the seeded accounts ([testing.md](../building-mobile/testing.md)).
7. **Error tracking (web apps)** — self-hosted GlitchTip through the Sentry SDKs, opt-in integrations
   only, one shared privacy scrubber, a break-it-on-purpose debug page, and proof that it changes
   nothing in the app (off, on, and with the tracker down). Every feature then follows its rules and
   every review checks them: [monitoring.md](monitoring.md).
8. **Guards** — the stack skills' guards beyond lint (`guards.md` in each), the PR-rule CI script, and
   branch protection requiring every check on every protected branch: [enforcement.md](enforcement.md).
   The user's rules about commands, accounts and data go in the lock before the first agent is dispatched.

Every task then happens on a `feature/<name>` branch cut from `dev` — or, when it depends on a task
that isn't merged yet, from that task's branch. Backend tasks load
`building-backends`; frontend tasks load `building-frontends`. Tests follow the class:

- **`logic`** — unit tests branch by branch, one test per planned edge case named after it, and a
  full-flow test. A case discovered while building is added to the plan *and* tested.
- **`ui`** — component tests for the behavior, and the screen added to a smoke spec.
- **`surface`** — no new tests; the screen's smoke screenshots are the check.

A task that adds a rule adds its guard. One task, one commit. A `logic` task then gets the alignment review on its diff. Tasks run in
subagents, in parallel waves wherever the plan's dependencies allow — see Staying light and Subagents.

### 7. Verify

1. **The full test suite, `lint`, and `typecheck` are green**, each with its real summary line shown —
   and any failures in full, never the whole log.
2. **Each planned edge case is ticked off** against its test, by name. A case with no matching test
   fails verification, however green the suite is.
3. **For a mobile app, the Maestro flows pass** ([testing.md](../building-mobile/testing.md)).
4. **The smoke check passes locally** — the specs sign in as the seeded accounts and walk the main
   flows.
5. **For any app with a UI, the UI audit runs over every changed screen** — see UI audit below.
6. **Every changed web screen that renders user data gets a `break-ui` pass** — worst-case data
   through the seed or fixture, at 320px, 200% zoom, dark and RTL. Its findings become fix tasks like
   the UI audit's; the ones it lists as decisions are the user's in a guided run, the recommended
   default (logged) in an autonomous one. The worst-case toggle stays dev-only.
7. **Changed motion gets a `review-animations` pass** before it ships; its blocks are fixed, not
   argued.
8. **Every rule the change adds or touches is enforced** — its guard is in required CI and its own
   test shows it failing on a violation — or is marked `review only: <why>` ([enforcement.md](enforcement.md)).

Sign-in always happens inside the specs. Verification never waits on anyone typing a password into a
login page.

### 8. Ship

Everything reaches users by one path — details in [shipping.md](shipping.md). **Choose the hosting
target first** and load its skill: Vercel → `deploying-to-vercel`; a self-hosted VPS (Coolify/Docker
behind Cloudflare) → `deploying-to-vps`. The branch flow below is the same for both.

1. **feature → `dev`, by default.** Once Verify passes, open a PR into `dev` and merge it, then run the
   smoke specs against the preview URL.
2. **`dev` → `production`, on the user's go-ahead.** Run the alignment review over everything since
   the last release, open a release PR, then **stop** — merging it is the production deploy.
3. **Smoke-check production after every deploy.** If the read-only specs fail, roll back first, then
   fix forward through `dev`.

**A mobile app ships through EAS** — [release.md](../building-mobile/release.md): `feature → dev` is an
OTA update to the `preview` channel; `dev → production` is an OTA update to `production` for JS-only
changes, checked with `expo:eas-update-insights`, or a store build for native changes. **A store build
or submission always waits for the user's go-ahead, in every run mode** — it spends EAS credits and
starts a store review.

Migrations run deliberately against each environment's database before its merge, and
`CREDENTIALS.local.md` gets every new URL or test account.

## Alignment review

The `business-alignment-reviewer` agent — subagent type
`abdallah-skills:business-alignment-reviewer` — reads the business doc against a plan, a task's commit
range, or a release's range. It reports; it never edits. Run it:

- **after the plan** — the classes, and edge cases covering every rule in the doc
- **after each `logic` task** — its diff, and a test for each of its planned edge cases
- **once before each release PR** — everything since the last release, covering the `ui` and
  `surface` tasks it skipped
- **after a business change** — on the plan, to find the tasks the change invalidated

| Verdict | Then |
|---|---|
| `ALIGNED` | continue |
| `CONFLICTS` | stop the task; fix the code — or, if the code is right and the doc is wrong, ask the user |
| `DOC OUT OF DATE` | update the doc in the same commit and review again |
| `NO BUSINESS DOC` | go back to stage 2 — or, in a repo that already has an app, adopt it ([adopt-mode.md](adopt-mode.md)) |

It finds disagreements; it doesn't decide who is right. When code and doc disagree because the
business moved, the user decides.

## UI audit

The `ui-auditor` agent — subagent type `abdallah-skills:ui-auditor` — drives the app to every
screen, overlay and state in scope, screenshots each in light and dark, LTR and RTL, on a small and a
large device (and the largest Dynamic Type on mobile), and looks at every screenshot. It reports; it
never edits. Run it from the main thread, after the wave, never beside another simulator user:

- **at Verify** — scope: the changed screens
- **once before each release PR** — scope: the whole app

`FINDINGS`: every `blocker`, `major` and `minor` becomes a fix task in the plan (class `surface`, or
`ui` when behavior changes), then the audit runs again on those screens. `nit`s go in the build log.
A re-audit judges each fixed screen as a whole, in the fixed state (error shown, dialog open), against
its neighbours — not just "is finding #N fixed" — and measures alignment with bounding boxes, not by
eye: a fix once moved the `+` beside a field out of line while its own finding was marked fixed.
Unreached screens in its coverage list are logged, and seeded when the gap is missing data.

## Subagents

Build tasks run in subagents so each one's reading and test output is discarded when it reports:
related small tasks batched into one, dependent tasks one after another, independent tasks in
parallel in separate worktrees. **Before every dispatch, run the parallel check** — which tasks are
ready, which collide — send every ready, non-colliding task in one message, and log the wave. Stages
that need the user stay in the main thread. Every brief stands alone, and every report is checked
rather than trusted: [subagents.md](subagents.md).

## Red flags

Each reference file ends with the red flags for its own stage. These cut across all of them:

- A bug fix, small change, or refactor run through the full pipeline
- An existing app without a business doc run through new-app mode instead of adopt
- Code written before the spec and business doc are approved, in a guided run
- A behavior change without a `docs/BUSINESS_LOGIC.md` update in the same PR
- A business change made in code before it is made in the doc
- Backend and frontend built in parallel before the API contract exists
- An app built or changed without the house lint config, or a task committed with `lint` or `typecheck` failing
- A checkable rule with no guard in required CI, or a guard that passes when the rule is broken
- A rule the user stated twice, or a broken rule answered with a note, a memory or a longer brief instead of a lock
- Independent tasks built one at a time because no parallel check was run
- Parallel tasks queuing for one shared test database, or a full e2e run per task instead of once per deploy
- Frontend screens built before the design system exists — or, in a guided run, before the user picked it from three mockups
- An autonomous run that stops to ask about design or waits on a mockup
- A task with no class, or one classed down to avoid its tests
- A test that checks appearance instead of behavior
- A `CONFLICTS` verdict overridden without asking the user
- The alignment review run on `ui` or `surface` tasks, or skipped before a release PR
- A UI change shipped without a `ui-auditor` pass, or its findings left out of the plan
- `CREDENTIALS.local.md` written before `git check-ignore` confirms it is ignored
- A third-party account, key, bucket or endpoint that exists only in the conversation, not in the register
- A merge into `production` without the user's go-ahead, in a run that isn't fully autonomous
- A production deploy with no smoke check afterwards, or a failed one left live
- Run state that exists only in the conversation, or Build tasks run inline on a long run
