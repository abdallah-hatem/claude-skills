# Guards — each rule and what catches it when it's broken

A server has no pull request, so most of these can't fail CI. They are caught by one of four things. What
makes a check trustworthy (proven to fail, fails closed, never checks nothing): `build-software` →
[enforcement.md](../build-software/enforcement.md).

**CI** = before the deploy. **Release check** = one script run after every deploy, against the public address;
a failure rolls back. **Nightly** = the server's daily report ([templates/daily-report.sh](templates/daily-report.sh)),
which messages the owner. **Lock** = the agent's `PreToolUse` hook, which refuses the command.

## VPS

| Rule | Caught by | How |
|---|---|---|
| SSH takes keys only | Nightly | `sshd -T` prints `passwordauthentication no` and `permitrootlogin` as documented — never read from the config file |
| The panel and databases are not reachable from outside | Release check + Nightly | connect to each closed port on the public IPv4 **and** IPv6 from another machine; an answer fails |
| Only the web ports are published | Nightly | `docker ps` ports against the fixed list |
| A deploy really started and really landed | Release check | the running version, served by the app itself, equals the commit that was pushed |
| Changed settings are live | Release check | the container is newer than the settings change |
| Origins and redirects are built from the forwarded headers | CI + Release check | a test with the proxy's headers; every redirect's `Location` is the public address |
| No stray cookie on cached pages | Release check | the response has no `Set-Cookie`, and the second request is a cache hit |
| A purge really clears | Release check | change, purge, and read the new content back |
| `noindex` on staging, none on production | Release check | read the header and the page on both |
| Secrets never reach the repo, a log or the chat | CI + Lock | the secret scanner; a commit holding a key pattern is refused |
| A backup can be restored | Nightly or weekly | restore the newest into a throwaway database and compare row counts; an old or small file is a failure too |
| The database is never reset, seeded or restored over | Lock | refused by the database's name, together with a second wall: the app's role may not drop |
| Migrations run before the release that needs them | Release check | the applied list equals the repository's; the release script stops when it doesn't |
| Uptime is watched past the cache | Release check | the monitored address answers from the app (`no-store`) and turns red when the app is stopped once on purpose |
| Disk, memory and certificates have room | Nightly | thresholds in the daily report |
| DNS records and backups are deleted only by the owner | Lock | deletion is refused; the owner does it in the panel |
| Every problem and its fix is written down | **Review only** | judgement — read at the end of the task |

## Vercel

| Rule | Caught by | How |
|---|---|---|
| No ESM-only dependency in the API | CI | `require()` each production dependency in a script; a throw fails |
| One connection, short pool timeout, `tx` passed everywhere | CI | the e2e run uses `connection_limit=1`; the bootstrap test checks the URL built when `VERCEL` is set |
| Ready is not proof | Release check | a real endpoint that reads the database answers 200 |
| `.env.example` stays tracked | CI | `git ls-files` finds it |
| Uploads are private | Release check | an anonymous fetch of an uploaded file is refused |
| Cron schedules fit the plan, and the endpoint refuses without the secret | CI | read `vercel.json`; tests for a missing, wrong and right secret |
| Every variable exists in every environment | CI | names used in code against `vercel env ls`, names only |
| No writes to the local disk | CI | lint: `fs` writes banned outside the storage adapter |
| The API's address is set before the site is built | CI | the build fails when `NEXT_PUBLIC_API_URL` is missing or points at localhost |
| `vercel redeploy` never used to pick up a variable | Lock | refused, with `vercel deploy --prod` as the answer |
