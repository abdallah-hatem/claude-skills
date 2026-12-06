# Guards — each rule and what fails CI when it's broken

Every rule in `SKILL.md` a machine can check has a guard; the rest say why they are review only.
What makes a guard trustworthy (proven to fail, fails closed, per-line allow-lists, exact refusal
status with a positive control): `build-software` → [enforcement.md](../build-software/enforcement.md).
The house lint config ([lint.md](lint.md)) is the first layer; this file covers what it doesn't.

**Lint** = ESLint. **Static** = a unit test over source, schema or decorator metadata. **E2E** = an
assertion against the running API and a real test database. **CI** = a script over the PR's diff.

## Map

| Rule | Guard | How |
|---|---|---|
| Layering — no ORM or `@Res()` in controllers, ORM values only in repositories, `process.env` only in config, no unsafe raw SQL, no `console` | Lint | house config |
| Services never query through the database client | Lint | `no-restricted-imports` of `database/**` in `*.service.ts` (type imports allowed) |
| Module walls — another domain only through its exported service; no cycles; allowed directions only | Lint + deps | `boundaries/dependencies`, and `dependency-cruiser` with the ordered layer list encoded once (each module imports only lower ones) and `no-circular` |
| A module never exports a repository | Static | read each module's `exports` metadata and every barrel file; fail on a class that extends the base repository — by type, not by `*Repository` name |
| Only the owning module writes its tables | Static | map each model to its module (schema sections or a table), then scan repositories' write calls (`create`/`update`/`upsert`/`delete*` on a delegate) through the TypeScript AST |
| Every route is guarded or explicitly public | Static | route inventory (snippet below): each handler has exactly one access declaration; the public list is a fixed set the test spells out, so adding one changes a test |
| Every body, query and param is a decorated DTO class | Static | for each handler's `design:paramtypes`, the type is a class and every property has `class-validator` metadata (`getMetadataStorage()`); no `userId`/`tenantId` in create DTOs |
| Every list endpoint is paginated | Static | route inventory: a collection `GET` takes the pagination query DTO (or one extending it); exceptions per route with a reason |
| Every write is audited (when the app has an audit log) | Static + E2E | each `POST/PUT/PATCH/DELETE` declares audited or not-audited with a reason; each audited action appears in an e2e that asserts the entry through the shared assertion helper — not merely the action string in a spec |
| Rate limits on sign-in, password, upload and export routes | Static | route inventory by kind — a file-upload parameter, an auth handler, a streamed or file response — from metadata, not a path regex alone; each must carry the rate-limit metadata |
| Errors are never swallowed | Lint | a local rule: a `catch` that neither rethrows, reports to the error tracker, nor returns an error value is flagged; an intended one gets an inline disable with `-- reason` |
| No hand-built `{ success: false }` | Lint | `no-restricted-syntax` on that object literal outside the exception filter and interceptor |
| Background work only through the job runner | Lint | in `src/` outside the runner, ban timers and `process.nextTick` in every spelling (global, `globalThis.x`, `globalThis['x']`, destructured, imported or re-exported from `timers`, TS `import = require`), scheduler and queue libraries, `void promise()`, and — type-aware — any statement whose promise is discarded even when a `.catch` makes `no-floating-promises` call it handled; exceptions per line with a reason |
| Pure domain folders stay pure | Lint + Static | the `domain/` folders may not import the framework, the ORM or another module; a test fails a `domain/` folder in a module not on the allowed list |
| Cross-user isolation on every id route | Static + E2E | the isolation inventory below: every route whose access depends on the row has a marked e2e asserting the exact hidden status and a positive control |
| Ownership from the token, never from body or param ids | **Review only** | semantic — the isolation inventory catches the leaks it causes |
| `select` explicitly on what reaches a response | E2E (partial) | snapshot the response keys per endpoint; a new column showing up fails. Choosing the fields stays review |
| User-supplied file names and paths are safe before any lookup | Unit + E2E | the name validator's tests (traversal, separators, control characters, reserved names), and e2e that an unsafe name answers the exact refusal status with no read, write or audit entry made |
| Applied migrations are never edited | CI | `git diff --diff-filter=MDR --name-only "$BASE"...HEAD -- prisma/migrations` is empty |
| Schema and migrations agree | CI | `prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url "$SHADOW_URL" --exit-code` |
| New migrations sort after the base's newest and never collide | CI | compare the added folders' timestamps with the base branch's latest; duplicates fail |
| Money is never `Float`; every foreign key and filtered column indexed | Static | parse `schema.prisma`: no `Float` on money fields; each relation's scalar fields appear in an `@@index`, `@@unique` or `@id` |
| Tenant tables: policy, `force row level security`, index, isolation test | E2E | query `pg_class` for every table with the tenant column: `relrowsecurity` and `relforcerowsecurity` true, a policy present |
| e2e never touches the dev database | Static | the test setup refuses a `DATABASE_URL` whose database name isn't the test pattern |
| No secrets in code | CI | a secret scanner (gitleaks) on every PR |
| Production image ships no source and runs as non-root | CI | build the image; assert no `src/**/*.ts` inside and `USER` is not root |
| `eslint-disable` has a reason | Lint | `@eslint-community/eslint-comments/require-description`, `no-unlimited-disable` |
| Edge-case tests per endpoint; a fix comes with the test that reproduces it | **Review only** | judgement — the alignment review and the independent review check it |

## Snippets

### Route inventory from metadata

The inventories above read the app's real routes, so a new controller is checked without anyone
adding it to a list.

```ts
// src/common/testing/routes.ts
import { RequestMethod, type Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module';

export interface Route { method: string; path: string; controller: Type; handler: Function; key: string }

export async function routes(): Promise<Route[]> {
  const app = await Test.createTestingModule({ imports: [AppModule] })
    // override the database and anything that connects out; metadata is all we read
    .compile();
  const discovery = app.get(DiscoveryService);
  const scanner = new MetadataScanner();
  const out: Route[] = [];
  for (const { metatype, instance } of discovery.getControllers()) {
    const base = String(Reflect.getMetadata(PATH_METADATA, metatype) ?? '');
    const proto = Object.getPrototypeOf(instance);
    for (const name of scanner.getAllMethodNames(proto)) {
      const handler = proto[name];
      const m = Reflect.getMetadata(METHOD_METADATA, handler);
      if (m === undefined) continue;
      const path = `/${[base, Reflect.getMetadata(PATH_METADATA, handler)].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
      out.push({ method: RequestMethod[m], path, controller: metatype as Type, handler, key: `${metatype.name}.${name}` });
    }
  }
  if (out.length === 0) throw new Error('no routes found — the inventory checks nothing');
  return out;
}
```

`DiscoveryModule` must be imported by the testing module (or the app). Read decorators with
`Reflect.getMetadata(<key>, handler) ?? Reflect.getMetadata(<key>, controller)` so class-level
declarations count.

### Isolation inventory

Every route that takes an id — in the path, or a scoped id in the body or query — and whose access
depends on the row needs a test proving another user can't reach it.

1. **List** those routes from the inventory: path segments like `:id` / `:<x>Id`, plus body or query
   DTO fields that name a scoped record; keep those whose permission is row-scoped or per-user.
2. **Mark** the test in the e2e spec, naming routes exactly as the scan prints them:
   ```ts
   // isolation: GET /orders/:id, PATCH /orders/:id
   ```
3. **Tie the marker to a real assertion.** The guard finds, in that spec, a request with the same
   method and whole path (each parameter filled) in a statement asserting the exact status — `404`
   for an id in the path (hidden exactly as if missing; a `403` could be the guard refusing a
   mistyped role before the row is ever read) — and a **positive control**: the same request as the
   owner, succeeding.
4. **Fail on drift both ways:** a route that needs a marker and has none, a marker naming no route,
   a marker on a route that needs none, a marker with no matching asserted request. No allow-list —
   write the test.

```ts
const asserted = (spec: string, method: string, path: string, status: number) => {
  const seg = path.split('/').filter(Boolean)
    .map((s) => (s.startsWith(':') ? '(?:\\$\\{[^}]+\\}|[\\w.-]+)' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const call = new RegExp(`\\.${method.toLowerCase()}\\(\\s*[\`'"]/${seg.join('/')}[\`'"?]`, 'g');
  return [...spec.matchAll(call)].some((m) => {
    const end = spec.indexOf(';', m.index);
    return new RegExp(`\\.expect\\(\\s*${status}\\s*\\)`).test(spec.slice(m.index, end));
  });
};
```

### Migration checks (CI)

```bash
BASE=origin/${GITHUB_BASE_REF:-dev}
DIR=prisma/migrations
# applied migrations are never edited, renamed or deleted
test -z "$(git diff --diff-filter=MDR --name-only "$BASE"...HEAD -- "$DIR")" || { echo "applied migration changed"; exit 1; }
# new folders sort after the base's newest, and never collide
latest=$(git ls-tree --name-only "$BASE":"$DIR" | grep -E '^[0-9]{14}_' | sort | tail -1)
for m in $(git diff --diff-filter=A --name-only "$BASE"...HEAD -- "$DIR" | sed "s#^$DIR/##; s#/.*##" | grep -E '^[0-9]{14}_' | sort -u); do
  [[ "$m" > "$latest" ]] || { echo "$m is not after $latest"; exit 1; }
done
dups=$(ls "$DIR" | grep -E '^[0-9]{14}_' | cut -c1-14 | sort | uniq -d)
test -z "$dups" || { echo "timestamp collision: $dups"; exit 1; }
```

The schema-vs-migrations diff runs in the job that already has a database, against a throwaway
shadow database.
