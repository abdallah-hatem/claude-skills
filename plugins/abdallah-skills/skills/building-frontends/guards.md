# Guards — each rule and what fails CI when it's broken

Every rule in `SKILL.md` a machine can check has a guard; the rest say why they are review only.
What makes a guard trustworthy (proven to fail, fails closed, per-line allow-lists, runtime checks at
every state): `build-software` → [enforcement.md](../build-software/enforcement.md). The house lint
config ([lint.md](lint.md)) is the first layer; this file covers what it doesn't.

**Lint** = ESLint (house config or a small local rule). **Static** = a unit test that scans the
source. **Runtime** = a check in the shared Playwright helper, so every smoke spec runs it.

## Map

| Rule | Guard | How |
|---|---|---|
| Token colours only | Lint | `local/no-raw-colors`, extended to `rgb()`/`hsl()`/`oklch()` and named colours in `style`, and SVG `fill`/`stroke` attributes |
| Every token defined for every theme the app has | Static | parse `globals.css`: the custom-property sets of each theme block are equal; a single-theme app instead bans `.dark`, `dark:` classes and a theme library |
| Logical direction only | Lint + Static | `local/no-physical-direction` on class strings; extend to style objects (`marginLeft`, `left`, `textAlign: 'left'`); a scan or stylelint over `*.css` |
| Transforms flip in RTL | Lint | a `translate-x-*` / `slide-in-from-left/right` class string without an `rtl:` counterpart; chevrons are review |
| No hardcoded user-facing text | Lint | `i18next/no-literal-string` in `jsx-only` mode with `jsx-attributes` including `placeholder`, `aria-label`, `title`, `alt` and string label props, and `callees` for toast and error helpers |
| Locales have identical key sets | Static | flatten every locale; each key set equals the default's |
| Every translation key used exists | Static + Runtime | scan `t('…')` keys against the default locale (snippet below); on screen, no text shaped like a raw key |
| No native controls | Lint | `no-restricted-syntax` outside `components/ui/` (house config) |
| Shared components only — table, search box, toast, dialog, icons | Lint | `no-restricted-syntax` for JSX `table` / search `input` outside their shared component; `no-restricted-imports` for the toast and icon libraries outside their one wrapper |
| Toasts only from `handleResponse` | Lint | `no-restricted-imports` of the toast module outside the API layer |
| Spinner only in a submitting button | Lint | ban `animate-spin` and the spinner import outside the button primitive |
| Every scroll container has `scrollbar-clean` | Lint | a class string with `overflow-(auto\|scroll\|x-auto\|y-auto)` must contain `scrollbar-clean` |
| Overlay caps use `dvh` | Lint | ban `\d+vh` and `h-screen` in class strings |
| Motion: no `transition-all`, no `ease-in`, ≤ 300ms | Lint | class strings; reduced motion stays review |
| Pointer cursor on everything clickable, nowhere else | Static + Runtime | a base CSS rule (a test keeps it in `globals.css`), and the computed-cursor check below |
| List controls never move the viewport | Lint | `router.push/replace` or `<Link>` with a `?…` href must pass `scroll: false` |
| What narrows a screen lives in its address | Type + Lint + Runtime | the shared search, filter, sort, date, tab and page controls take an `AddressField`, which only [address-state.ts](address-state.ts) can make; `local/list-state-in-address` refuses `useState`/`useReducer` holding a `search`, `…Filter`, `sort…`, `period`, `…Range`, `page`, `tab`; [expect-list-kept.ts](expect-list-kept.ts) on every list screen (below) |
| No client-side paging, search, sort or totals | Type + Lint | fetched lists typed as a branded `ServerPage<T>`; lint bans `.filter`/`.slice`/`.sort`/`.toSorted`/`.reduce`/`localeCompare` on that type (typed lint), not on variable names |
| Pickers over records search the server | Type + Lint | the shared picker takes exactly one source — a server search or a fixed list — as a discriminated prop (both or neither is a type error); a typed lint rule fails a fixed list built from API record types, following consts, `.map`, `useMemo` (block bodies too), helpers, `Pick`/`Omit`, `Object.values/entries`. Opening it with an empty search shows the first page, so short lists need no typing. It can't see options built in state, a hook or a server page and passed down already typed as options — review checks those |
| `fetch` only in the API layer; no feature imports another | Lint | house config |
| Every input has a translated placeholder | Lint | the field components require a `placeholder` prop, and it must be an expression |
| Required asterisk, 16px inputs, always-visible pagination, dialog size cap | Shared component + Lint | the primitive owns the rule; lint bans bypassing it (the raw element outside `ui/`) |
| Times and dates through the shared formatter | Lint | ban `toLocaleTimeString`, `toLocaleDateString` and hand-written format strings outside it |
| E2E opens fixed dates, never "today" | Lint | in `e2e/**`, ban `new Date()` / `Date.now()` outside the dates helper |
| Opening an overlay never moves the page | Runtime | element boxes before and after opening a dialog, select and sheet |
| No horizontal overflow; tap targets ≥ 44px | Runtime | on every screen of the screen inventory, in the phone run — not a hand-picked few |
| Skeleton has its screen's shape | Runtime | compare skeleton and loaded boxes within a tolerance, for every route with a loading state; a static test that every loading file is in that list |
| Signed-in UI at first paint; auth routing | E2E + unit | scripts blocked, reload, assert the account card and role controls; one middleware test per routing rule |
| Every rule names its guard, or why it has none | CI | [one bold line per rule](../build-software/enforcement.md#the-rule); a script reads them from the conventions doc and fails on one nobody spoke for |
| `eslint-disable` has a reason | Lint | `@eslint-community/eslint-comments/require-description`, `no-unlimited-disable` |
| Prose fields are a textarea; money columns sized for the largest figure; the icon set looks right | **Review only** | judgement — `break-ui` and the `ui-auditor` cover what they can |

## Snippets

### Translation keys exist (static)

```ts
// src/test/translation-keys.guard.test.ts
import { readFileSync } from 'node:fs';
import { globSync } from 'glob';
import en from '@/locales/en.json';

const flat = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const keys = new Set(flat(en));
const files = globSync('src/**/*.{ts,tsx}', { ignore: ['**/*.test.*'] });

it('scans something', () => expect(files.length).toBeGreaterThan(0));

it('every t() key exists', () => {
  const missing: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const [, key] of src.matchAll(/\bt\(\s*['"]([^'"]+)['"]/g)) if (!keys.has(key)) missing.push(`${f}: ${key}`);
    // A template key must start with a literal prefix that exists — otherwise it is a finding.
    for (const [, prefix] of src.matchAll(/\bt\(\s*`([^`$]*)\$\{/g))
      if (![...keys].some((k) => k.startsWith(prefix)) || !prefix) missing.push(`${f}: \`${prefix}\${…}\``);
    // A key in a variable can't be checked: a finding, unless allow-listed for that line with a reason.
    for (const [, v] of src.matchAll(/\bt\(\s*([A-Za-z_$][\w$.]*)\s*[,)]/g)) missing.push(`${f}: t(${v})`);
  }
  expect(missing).toEqual([]);
});
```

Adjust the call pattern to the repo's translation helper (namespaced `t`, `useTranslations('ns')`).

### No raw key on screen (runtime)

```ts
// e2e/support/raw-keys.ts — call from the shared settle helper
export async function expectNoRawKeys(page: Page) {
  const raw = await page.evaluate(() => {
    const out: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const t = walk.currentNode.textContent!.trim();
      if (/^[a-z][\w-]*(\.[a-zA-Z_][\w-]*){2,}$/.test(t)) out.push(t);
    }
    for (const el of document.querySelectorAll('[placeholder],[aria-label],[title]'))
      for (const a of ['placeholder', 'aria-label', 'title'])
        if (/^[a-z][\w-]*(\.[a-zA-Z_][\w-]*){2,}$/.test(el.getAttribute(a) ?? '')) out.push(el.getAttribute(a)!);
    return out;
  });
  expect(raw, 'untranslated keys on screen').toEqual([]);
}
```

The pattern also matches a host name like `www.example.com`; skip text inside `a[href]` or allow-list
it by exact text.

### Computed cursor (runtime)

Checks the cursor the browser actually shows, so a missing class, a reset in a library, or a
`<div onClick>` are all caught.

```ts
// Runs in the page; returns the offenders.
export function scanCursors(): string[] {
  const INTERACTIVE = 'button, a[href], summary, select, input:is([type=checkbox],[type=radio],[type=file],[type=submit]), ' +
    '[role=button], [role=link], [role=tab], [role=menuitem], [role=option], [role=switch], [role=checkbox]';
  const shown = (el: Element) => !el.closest('[inert],[aria-hidden="true"]') && el.checkVisibility() &&
    el.getBoundingClientRect().width > 0;
  const disabled = (el: Element) => el.matches(':disabled, [aria-disabled="true"], [data-disabled]');
  const out: string[] = [];
  for (const el of document.querySelectorAll(INTERACTIVE)) {
    if (!shown(el)) continue;
    const { cursor, pointerEvents } = getComputedStyle(el);
    if (pointerEvents === 'none' || cursor === 'progress' || cursor === 'wait') continue;
    const want = disabled(el) ? 'not-allowed' : 'pointer';
    if (cursor !== want) out.push(`${el.outerHTML.slice(0, 80)} — ${cursor}, want ${want}`);
  }
  return out;
}
```

Extend it the way the real one must: also flag elements with a framework click handler (React
keeps props on a `__reactProps$…` key), and the reverse — a `pointer` that starts on something with
no clickable ancestor.

### A list keeps what narrows it (runtime)

Copy [expect-list-kept.ts](expect-list-kept.ts) to `e2e/support/`. It narrows the list, then expects the
same address and the same rows after a refresh and after opening a record and coming back, by the
browser's Back and by the page's own. A filter that changes nothing fails too: any screen "keeps" that.

```ts
// e2e/lists.spec.ts — every screen that shows a list control has an entry
const LISTS: Record<string, (page: Page) => ListScreen> = {
  'app/orders/page.tsx': (page) => ({
    rows: page.getByTestId('order-row'),
    narrow: async () => {
      await page.getByRole('searchbox').fill('cairo');
      await page.getByRole('button', { name: 'Unpaid' }).click();
    },
    back: page.getByTestId('back-link'),
  }),
};
```

A static test keeps the inventory whole: every page that renders a shared list control, itself or
through a feature component, is a key of `LISTS`, and finding no page at all fails.

### Run runtime checks at every state

```ts
// e2e/support/settle.ts — the one place every spec navigates through
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  // hydrated and streamed: wait on the app's own marker (a skeleton gone, a data attribute set on hydration)
  await page.waitForFunction(() => document.readyState === 'complete' && !document.querySelector('[data-loading]'));
  expect(await page.evaluate(scanCursors)).toEqual([]);
  await expectNoRawKeys(page);
}
```

Then, for states reached without a `goto` — client navigation, redirects, dialogs and menus opening,
rows arriving — install the scan in the page with `context.addInitScript` and a debounced
`MutationObserver` that reports offenders through `page.exposeFunction`; an `afterEach` fails the
test with every page's findings. A check that runs only after `goto` never sees an open dialog.
