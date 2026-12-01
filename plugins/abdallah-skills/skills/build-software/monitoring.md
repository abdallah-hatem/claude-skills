# Monitoring: errors reach us, the app never notices

Error tracking is part of a web app the way audit, i18n and permissions are: set up once, then every
feature respects a few rules and every review checks them. Use a **self-hosted GlitchTip** (it speaks
the Sentry SDK protocol), so error data stays on our server. Mobile apps keep their own route
(`building-mobile`).

## The one hard rule: no effect on the app

Monitoring must not change how the app behaves — with it off, on, or its server down or hung. No
status, response body, header, layout, DOM or bundle change, no crash-behaviour change, no existing
test's expectations edited to fit. **Prove it, don't assert it:**

- **Off (no DSN):** no SDK module loads (dynamic import/require behind the DSN check); every route's
  first-load JS is byte-identical to the main branch's build (pin the server-actions key to compare);
  start-up time measured equal.
- **On, tracker down:** the full e2e and smoke suites run a second time in CI with the DSN pointed at
  a dead address (`http://key@127.0.0.1:9/1`). Check in the job log that tracking actually started —
  turbo's strict env drops variables not in `passThroughEnv`, so the leg silently runs with it off.
  Add these legs to branch protection once they exist on the main branch (not before: a required
  check that never runs blocks every PR).
- **On, tracker hung:** an e2e test against a server that accepts and never answers: a 500 still
  answers at once, shutdown stays fast.
- **Guards in CI:** identical response headers with tracking on and off; no `sentry-trace`/`baggage`
  on outgoing requests (local fetch target); a failed bootstrap still exits non-zero.

## SDK setup: opt in, never opt out

Sentry SDK v11 defaults change apps. Observed, and the fix for each:

| Default | What it does | Fix |
|---|---|---|
| `sendDefaultPii` | **Gone in v11** — setting it does nothing | `dataCollection: { userInfo: false, cookies: false, httpHeaders: { allow: ['user-agent'] }, httpBodies: [], urlQueryParams: false, stackFrameVariables: false, databaseQueryData: false }` |
| Browser `userInfo` | Sends `infer_ip: "auto"`, the server stores the visitor's IP | the `dataCollection` above (`infer_ip: "never"`); verify on a real event |
| `@sentry/node` OnUnhandledRejection (`mode: "warn"`) | An unhandled rejection no longer crashes the process — a failed bootstrap stays alive, never listening | no process-handler integrations; observe with `process.on('uncaughtExceptionMonitor')`, which never changes the exit |
| `@sentry/nextjs` server `init` | Adds `Server-Timing: sentry-trace…, baggage…` to every page, no off switch | don't use it: `@sentry/node` on the web server, capture from `onRequestError` yourself |
| Trace propagation | `sentry-trace`/`baggage` on every outgoing fetch — incl. third parties (leaks env, release, DSN key) | `tracePropagationTargets: []`, `tracesSampleRate: 0`, no Http/fetch integrations |
| Browser defaults | BrowserTracing, breadcrumbs, sessions, router instrumentation | `@sentry/browser` with `defaultIntegrations: false` + GlobalHandlers, LinkedErrors, Dedupe, HttpContext |
| `SENTRY_TRACES_SAMPLE_RATE` env | Turns tracing on from the environment | pin the options; `traceLifecycle: 'static'` |
| `withSentryConfig` + Turbopack | A second debug-ID line per chunk: browser frames map one line off | upload maps with `sentry-cli` and Turbopack's own debug IDs; delete maps from the output after upload |

`defaultIntegrations: false` everywhere, then add back only integrations that patch nothing. A test
asserts the integration list is exactly the opt-in one, and a guard refuses to init without the
scrubber and those options.

## Privacy: one shared scrubber

A pure `beforeSend` (and `beforeBreadcrumb`) shared by every runtime, unit-tested rule by rule:

- drop request bodies, cookies, every header but user-agent, query values (keep keys), local
  variables, `extra`, breadcrumb data and console breadcrumb messages;
- keep only a context allowlist (os, runtime, browser, device, culture, app, trace, response status) —
  framework contexts carry raw paths with query strings;
- user = `{ id }` plus a roles tag, never name, email or IP;
- mask national-ID-length digit runs, IBANs (any case), emails and phones in messages and in source
  context lines;
- cut ORM error messages to their first line (query values, "Failing row contains (…)" rows) inside
  the scrubber, so every capture path is covered — the request filter, jobs, the outbox, uncaught
  errors.

Prove it with **real-SDK tests**: init each SDK exactly as the app does with a capturing transport and
assert on the envelope (no IP, no query values anywhere, no cookie or auth header, ORM message cut).
Tests that feed hand-built events to the scrubber miss SDK defaults.

## What gets reported

- **Unexpected failures only:** 5xx and unhandled errors, failed jobs, dead outbox deliveries, browser
  crashes (error boundaries, unhandled rejections), server-component and server-action errors.
- **Never expected refusals** (4xx coded exceptions) — and never change a response's status to get
  something reported; report it explicitly instead.
- Report **after the response is sent**, never awaited on the request path; every capture wrapped so a
  failure is swallowed (logged once); small transport and shutdown timeouts. Any lookup for tags (the
  user's roles) is skipped on database errors and capped to one in flight.
- Tags: environment, release, error code, route template (never the raw URL).

## Break it on purpose

A debug route and page (`/__debug/errors`) that throw each kind — server error, database error, failing
job, browser crash, unhandled rejection, server-component throw, a message with fake personal data,
and an expected 4xx that must **not** arrive. Built only with a flag, local and dev only; the app
refuses to start with the flag in any other environment; System admin only. Run it locally against a
throwaway GlitchTip (docker compose, pinned versions, bound to localhost) before deploying, then on the
dev server.

## Every feature after that

Rules for the conventions doc, checked in every review:

1. A refusal is a coded 4xx; a bug is left to fail as a 5xx. Never a 500 for user input, never a 4xx
   hiding a bug.
2. No swallowed errors: a `catch` that carries on reports or re-throws.
3. Background work runs through the job runner or the outbox, never a bare timer or a fire-and-forget
   promise.
4. Error messages carry ids and codes, never names or values — masking is by pattern only.
5. A new outside integration (device, bank file, email, SMS) wraps its failures with an error code.
6. No new SDK integrations, tracing or replay without the no-effect proof above.
7. A new runtime (worker, separate process) starts tracking the same way and gets a debug kind.

## Red flags

- "`sendDefaultPii: false`, so no IP" — check the SDK version
- A test that asserts an option is set, not what the SDK sends
- A "tracker down" CI leg whose log never says tracking started
- A response status changed so an error gets reported
- `@sentry/nextjs` server init, or any SDK left on its default integrations
- An existing test's expectation edited to make the monitoring PR pass
