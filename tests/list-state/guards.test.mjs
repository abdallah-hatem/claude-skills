import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const RULE = 'local/list-state-in-address';
const eslint = new ESLint({
  cwd: import.meta.dirname,
  // These snippets are not files, so the type-aware rules have no project to read; the rule under test needs none.
  overrideConfig: { files: ['src/features/**', 'src/components/ui/combobox.tsx'], languageOptions: { parserOptions: { projectService: false } }, rules: {
    '@typescript-eslint/no-floating-promises': 'off', '@typescript-eslint/no-misused-promises': 'off',
  } },
});
/** What the house config says about a file, as the names of the state it refuses. */
async function refused(code, filePath = 'src/features/orders/list.tsx') {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  assert.deepEqual(messages.filter((m) => m.fatal), [], 'the snippet was read');
  return messages.filter((m) => m.ruleId === RULE).map((m) => m.message.match(/^'(.+?)'/)[1]);
}
const state = (name, hook = 'useState') => `export function L() { const [${name}, set] = ${hook}(''); return [${name}, set]; }`;

test('the house config: the right screen is clean, the wrong one is refused by name', async () => {
  const results = await eslint.lintFiles(['app', 'src']);
  const at = (end) => results.find((r) => r.filePath.endsWith(end)).messages.map((m) => `${m.ruleId} ${m.message}`);
  assert.deepEqual(at('app/kept/page.tsx'), []);
  assert.deepEqual(at('src/lib/address-state.ts'), []);
  assert.deepEqual(at('src/components/ui/list-controls.tsx'), []);
  const names = at('app/lost/page.tsx').filter((m) => m.startsWith(RULE)).map((m) => m.match(/'(.+?)'/)[1]);
  assert.deepEqual(names, ['search', 'statusFilter', 'sortBy']);
});

for (const name of [
  'search', 'searchTerm', 'productSearch', 'q', 'query', 'filter', 'filters', 'stockFilter', 'activeFilters', 'filterStatus',
  'sort', 'sortBy', 'sortOrder', 'period', 'dateRange', 'range', 'from', 'to', 'page', 'currentPage', 'pageSize', 'tab', 'activeTab',
]) {
  test(`${name} in useState is refused`, async () => assert.deepEqual(await refused(state(name)), [name]));
}
test('useReducer, React.useState and a typed useState are no way round it', async () => {
  for (const hook of ['useReducer', 'React.useState', 'useState<string>'])
    assert.deepEqual(await refused(state('filters', hook)), ['filters'], hook);
});
for (const name of ['open', 'order', 'product', 'draft', 'selected', 'webpage', 'tableRows', 'isSorting', 'searching', 'total', 'token']) {
  test(`${name} is left alone`, async () => assert.deepEqual(await refused(state(name)), []));
}
test('an overlay and a shared control may hold their own', async () => {
  for (const f of ['src/features/orders/OrderDialog.tsx', 'src/features/orders/customer-picker.tsx', 'src/components/ui/combobox.tsx'])
    assert.deepEqual(await refused(state('search'), f), [], f);
});
