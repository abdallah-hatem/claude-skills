# Enforcement — every checkable rule has a guard

A rule that only lives in a doc is followed until the first deadline, the first new contributor, or
the first agent that didn't read it. So every rule a machine can check gets a **guard**: something
that fails CI when the rule is broken. The skills' rules and the repo's own conventions alike.

## The rule

1. **A rule and its guard land in the same PR.** Adding a rule to `CLAUDE.md`, a conventions doc, or
   a skill's checklist adds the guard with it — never "after the first defect".
2. **The guard fixes what it finds.** The PR that adds it fixes every existing violation. Only an
   occurrence that can't be fixed now goes on an allow-list — per occurrence, with a reason (below).
   The one bulk exception is the house lint config added to an existing repo: its baseline is frozen
   per occurrence and only shrinks (each stack skill's `lint.md`).
3. **Guards never change app behaviour.** A guard reads code, config or the running app; it adds no
   runtime code path, flag or fallback to the product. Fixing a violation it found is a separate,
   visible fix in the same PR.
4. **Every rule has a status.** The repo's conventions doc says, next to each rule, the guard file that
   enforces it — or `review only: <why a machine can't judge it>`. "Nobody wrote one yet" is not a
   reason. Review-only rules are the reviewer's checklist.
5. **One rule, one bold line.** A rule tucked into another rule's sentence gets no guard, because
   nobody counts it: "filter state lives in the URL" sat inside a bullet about the API's paging, and an
   app that followed the skill shipped a list that forgot its filters. A script reads the bold rules from
   the conventions doc and fails on one with neither a guard nor a reason. Rules from before the script
   are frozen as they are, on a list that only shrinks.
6. **Guards run in required CI.** In the checks every protected branch requires, and in the local
   pre-push script that mirrors CI. A guard outside the required checks is a suggestion.
7. **What CI can't see gets a lock.** A rule about what the agent does — a command, a tool, an account, a
   database — is refused before it happens, by a hook. See
   [Rules about what the agent does](#rules-about-what-the-agent-does).

## Kinds of guard

Pick the cheapest one that sees the whole rule.

| Kind | Use for | Examples |
|---|---|---|
| **Lint rule** | anything visible in one file's syntax | restricted imports/syntax/properties, a small local rule for class strings, `eslint-comments/require-description`, dependency boundaries |
| **Type** | rules the compiler can carry | branded types (`ServerPage<T>`), exhaustive `Record<Key, …>` maps so a new key without a label fails `typecheck` |
| **Static guard test** | rules that need the whole repo or real metadata | route inventories from decorator metadata, DTO metadata, schema parsing, locale key sets, "every X has a Y" |
| **Dependency rules** | module walls | `dependency-cruiser`: allowed directions, no cycles, front-door-only imports |
| **Runtime smoke check** | what only the rendered app shows | computed cursor, raw translation keys on screen, horizontal overflow, tap targets, overlay shift |
| **E2E assertion** | behaviour behind the API | exact refusal status with a positive control, audit entries written, rate limits applied |
| **CI script** | rules about the diff or the PR | applied migrations untouched, schema vs migrations, PR title/branch/body rules, promotion source branch, files only certain branches may edit |
| **Agent lock** | what the agent runs or touches — nothing in the diff shows it | a `PreToolUse` hook that refuses the command, plus the tool itself refusing to start (a test config that throws outside CI) |
| **Repo settings** | rules about who merges what | branch protection required checks (every leg, on every protected branch), allowed merge methods, CODEOWNERS, no admin bypass on release branches |

Repo settings drift silently: a CI job or a periodic script reads them back (`gh api
repos/{o}/{r}/branches/{b}/protection`) and fails on a mismatch with the documented setup.

## Rules about what the agent does

"Browser tests run on CI only", "never commit as the old account", "never empty that database", "ask which
browser is mine first". A diff never shows these being broken, so no CI check can catch them, and a note in
memory or in a subagent's brief is missed sooner or later. They get a **lock**: a `PreToolUse` hook in the
user's `~/.claude/settings.json`, which the harness runs before every tool call, in the main session and in
every subagent.

```json
{ "hooks": { "PreToolUse": [{
  "matcher": "Bash|Monitor|Edit|Write|mcp__terminal__.*",
  "hooks": [{ "type": "command", "command": "/usr/bin/python3 ~/.claude/hooks/rules-lock.py", "timeout": 20, "onFailure": "block" }]
}] } }
```

The script reads `{tool_name, tool_input, cwd}` from stdin and prints nothing to let the step through, or:

```json
{ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny",
  "permissionDecisionReason": "Browser tests run on CI only. Push the branch and read the result there." } }
```

- **Only certainties.** A rule a script can decide without guessing. What needs judgement stays a note: a lock
  that refuses ordinary work gets switched off, and then it protects nothing.
- **Every refusal says what to do instead**, or the agent looks for another way to do the same thing.
- **Read the command, don't search the text.** Split it the way a shell does. `echo "playwright test"`, a commit
  message and a heredoc that mention the command go through; `bash -c "…"`, `$(…)`, a shell script, `npm run x`
  resolved from `package.json`, `nice`/`env`/`timeout` in front, a variable or a loop holding it do not.
- **Its test file tries to get past it**, one case per spelling, beside a list of ordinary commands that must go
  through. Every false refusal or bypass found later becomes a case.
- **Fails closed.** `"onFailure": "block"`, and an error inside the script refuses that one step with its reason.
- **It protects itself.** Edits to the script, its state and its line in the settings are refused. Only the user
  opens it: a phrase typed in chat, read by a `UserPromptSubmit` hook, for a few minutes in that session only.
- **Prove it fires**: run a harmless command that breaks the rule and see it refused, in the main session **and in
  a subagent**.
- **A second wall where the tool allows one.** The test config throws unless `CI` is set; the database's role may
  not drop; the branch is protected. A lock reads commands, and a new spelling can slip by. The tool can't.

What still can't be locked — tone, taste, when to ask, whether a design is good — is said out loud, not
presented as covered.

## This skill's own rules

One CI script (`scripts/check-pr-rules.mjs`, with its own tests) reads the PR event and the diff
against the base:

| Rule | Check |
|---|---|
| Branch names and conventional PR titles | regex on `head_ref` and the title |
| Promotion is one way | a PR into the release branch comes only from the branch below it |
| Only the merger edits `docs/BUILD_LOG.md` | fails when a feature/fix PR touches it |
| Change notes are one new file each | under `docs/business/recent-changes/` only added files; its index file untouched |
| A behaviour change updates the business doc | `review only` — whether a rule changed is a judgement; the alignment review checks it |
| Required PR body parts (Log entry, test result, whatever the repo's docs require) | regex on the body, skipped for the branches exempt from each |
| Secrets never committed | `*.local.md` and `.env*` ignored (`git check-ignore`), plus a secret scanner (gitleaks) |

Merge methods (squash into `dev`, a merge commit into `production`) and "the release merge waits for
the user" are repo settings: allowed merge methods per branch (a ruleset), a CODEOWNERS review, and
no admin bypass on the release branch.

## A guard must not be loose

A guard that passes when the rule is broken is worse than none — it reads as coverage. Before it
merges, every guard passes this list:

- **Proven to fail.** The guard has its own test: a violating sample is reported, a clean sample is
  not. Then add one real violation to the app and watch CI go red.
- **Fails closed.** What it can't resolve is a finding, not a pass: a dynamic value, a non-literal
  key, a computed class string, a file it can't parse.
- **Never checks nothing.** It asserts its inventory is non-empty (routes found, files scanned, keys
  loaded). A glob that matches nothing, or a scan that throws inside a `try`, must fail — a check
  never swallows its own errors.
- **Follows indirection.** Constants, variables, spreads, template strings, wrappers and re-exports —
  or it fails closed on them. Matching only the literal form is how the second spelling slips by.
- **Matches by import, type or AST — never by name.** "Classes named `*Repository`" misses the one
  named otherwise; "extends the base repository" or "imported from the ORM" does not.
- **Derives the inventory from the code.** Every route, controller, locale file, migration — read from
  the source or metadata, never a hand-kept list that a new entry silently skips.
- **Covers every app the rule covers.** A second frontend or package gets the same guard (shared, or a
  copy a test keeps in step).
- **Allow-lists per occurrence, with a reason.** Keyed to the file and the exact line text or symbol —
  never a whole file. An entry that no longer matches anything fails, so the list only shrinks. An
  `eslint-disable` is per line, names the rule, and has a `-- reason`.
- **Markers are tied to real assertions.** A comment or tag claiming "this is tested" counts only when
  the guard finds, next to it, the exact request and the exact assertion. A marker naming nothing
  fails.
- **Refusal tests check the real refusal.** Assert the exact status (a hidden row is `404`, not "any
  4xx" — a `403` from a mistyped role never reaches the row check) and pair it with a **positive
  control**: the same request as an allowed user succeeds. Without it, a wrong path or a broken
  fixture passes.
- **Runs green where it runs, on every event.** A check run on PRs also runs on the push that
  merges them; prove it on both. On CI, a script must not shallow-fetch the branch being tested — a
  `--depth=1` fetch of the pushed branch is HEAD itself and cuts it off from its parents, so the next
  check finds no base. On a push, the base is HEAD's first parent. Test the checks in the order CI
  runs them, in a checkout as shallow as CI's.
- **The base branch's own CI is watched.** After merges, read the CI run on the base branch itself,
  not only each PR's: a check that fails only on push stays red unseen while every PR is green.
- **Runtime checks run at every state.** Not only after `page.goto`: after client navigation and
  redirects, after a dialog, menu or popover opens, after rows arrive, and only once the page has
  hydrated and the stream settled. Wire the check into the shared navigation helper or fixture so
  every spec gets it without asking.

## Adopting a repo — the rules audit

Part of adopt mode's checks, and worth repeating on any repo whose rules grew faster than its guards.

1. **Inventory** every rule: `CLAUDE.md`, conventions and architecture docs, learnings files, memory, and the
   stack skills in use. One row each.
2. **Classify**: `enforced` (a file fails CI, or the lock refuses it — name it), `partial` (say exactly what slips through),
   `none`, or `review only` (say why). Read existing guards against the loose-guard list above — a
   loose guard is `partial`.
3. **Check the repo settings** the rules rely on: required checks per protected branch, merge methods,
   admin bypass, CODEOWNERS.
4. **Write the gaps as `chore/guards` tasks**, grouped by area, smallest first. Each closes its rows,
   fixes the violations it finds, and updates the rule's status.
5. **Record the audit** in `docs/specs/YYYY-MM-DD-rules-audit.md`; the conventions doc keeps the
   live status per rule.

## Red flags

- A rule added to a doc with no guard and no `review only: <why>`
- A rule about commands, accounts or data that lives only in a doc, a memory or a subagent's brief
- A lock that matches words anywhere in the command, was never seen refusing in a subagent, or that the agent can edit
- A guard added with existing violations allow-listed instead of fixed, or an allow-list keyed by file
- A guard with no test proving it fails, or one that passes on an empty inventory
- A refusal test that accepts any 4xx, or has no positive control
- A runtime check that runs only after `page.goto`
- A guard that matches identifier names or literals only, where an import, type or AST would do
- A guard that adds code to the app to make itself pass
- A guard that isn't in the required checks of every protected branch
- An `eslint-disable` covering a whole file, or without a `-- reason`
