import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkRules, checkSkills, rulesIn } from './check-skills.mjs';

const GOOD = '# Guards\n\n| Rule | Guard | How |\n|---|---|---|\n| No x | Lint | bans it |\n| Taste | **Review only** | a person judges it |\n';
function run(files, check = checkSkills) {
  const root = mkdtempSync(join(tmpdir(), 'skills-'));
  for (const [p, s] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), s);
  }
  try {
    return check(root).join('\n');
  } finally {
    rmSync(root, { recursive: true });
  }
}

test('a skill that links its guards passes', () => {
  assert.equal(run({ 'a/SKILL.md': 'See [guards](guards.md#guards).', 'a/guards.md': GOOD }), '');
});
test('a skill whose rules nothing enforces fails', () => {
  assert.match(run({ 'a/SKILL.md': '# A\nNever do x.' }), /names? nothing that enforces/);
});
test('mentioning guards.md without linking it is not enough', () => {
  assert.match(run({ 'a/SKILL.md': 'See guards.md.', 'a/guards.md': GOOD }), /nothing that enforces/);
});
test('a link to a guards file that does not exist fails', () => {
  assert.match(run({ 'a/SKILL.md': '[g](guards.md)' }), /leads nowhere/);
});
test('a link to a heading that is not there fails', () => {
  assert.match(run({ 'a/SKILL.md': '[g](guards.md#nope)', 'a/guards.md': GOOD }), /not there/);
});
test('links inside code are not links', () => {
  assert.equal(run({ 'a/SKILL.md': '[g](guards.md)\n```\n[x](gone.md)\n```\n`[y](gone.md)`', 'a/guards.md': GOOD }), '');
});
for (const [what, row, says] of [
  ['no guard', '| No y |  | how |', /unfinished/],
  ['no how', '| No y | Lint |  |', /unfinished/],
  ['a made-up guard', '| No y | We remember | carefully |', /no kind of guard/],
  ['review only without a reason', '| No y | Review only | taste |', /without a reason/],
]) {
  test(`a row with ${what} fails`, () => {
    assert.match(run({ 'a/SKILL.md': '[g](guards.md)', 'a/guards.md': GOOD + row + '\n' }), says);
  });
}
test('an empty map and an empty folder fail instead of passing on nothing', () => {
  assert.match(run({ 'a/SKILL.md': '[g](guards.md)', 'a/guards.md': '# Guards\n' }), /lists no rules/);
  assert.match(run({ 'x.txt': '' }), /no skill found/);
});

// Every rule says what enforces it (scripts/rules.json). A rule hidden in another rule's sentence sat unguarded for months.
const SKILL = 'Intro.\n\n**Never do x.** Because.\n\n- **Taste matters** a lot\n';
const said = (rules, before = null, skill = SKILL) =>
  run({ 'a/SKILL.md': skill, 'a/guards.md': GOOD }, (root) => checkRules(root, { 'a/SKILL.md': rules }, before));
const FINE = { 'Never do x.': 'guard: No x', 'Taste matters': 'review only: a person judges it' };

test('a rule is the bold opening of a paragraph or a list item, and nothing else', () => {
  const text = '---\nname: a\n---\n# A\n**Under a heading**\n\nIn **mid** sentence, wrapped onto\n**a new line** too.\n\n1. **In a\n   list** so.\n\n```\n\n**code**\n```\n\n| **cell** |\n';
  assert.deepEqual(rulesIn(text), ['Under a heading', 'In a list']);
});
test('rules with a guard or a reason pass', () => assert.equal(said(FINE), ''));
test('a rule nobody spoke for fails', () => {
  assert.match(said({ 'Never do x.': 'guard: No x' }), /"Taste matters" is a rule with nothing said/);
});
test('a guard that is no row of the map fails', () => {
  assert.match(said({ ...FINE, 'Never do x.': 'guard: No z' }), /not a row of its guards.md: No z/);
});
test('an empty reason, or an answer that is neither, fails', () => {
  assert.match(said({ ...FINE, 'Taste matters': 'review only: taste' }), /neither a guard nor a reason/);
  assert.match(said({ ...FINE, 'Taste matters': 'later' }), /neither a guard nor a reason/);
});
test('"no guard yet" and "not sorted yet" are only for rules already there: they shrink and never grow', () => {
  const none = { ...FINE, 'Taste matters': 'no guard yet' };
  assert.equal(said(none, { 'a/SKILL.md': none }), '');
  assert.match(said(none, { 'a/SKILL.md': FINE }), /new or reworded/);
  assert.match(said(none, { 'a/SKILL.md': { 'Taste mattered': 'no guard yet' } }), /new or reworded/);
  assert.match(said(none, {}), /new or reworded/);
  const unsorted = { ...FINE, 'Taste matters': 'not sorted yet' };
  assert.equal(said(none, { 'a/SKILL.md': unsorted }), '');
  assert.match(said(unsorted, { 'a/SKILL.md': FINE }), /new or reworded/);
});
test('a rule taken out of the skill leaves the list too', () => {
  assert.match(said({ ...FINE, 'Old rule': 'guard: No x' }), /no longer says "Old rule"/);
  assert.match(run({ 'a/SKILL.md': 'x', 'b/SKILL.md': SKILL, 'b/guards.md': GOOD }, (root) => checkRules(root, { 'a/SKILL.md': FINE, 'b/SKILL.md': FINE }, null)), /a\/SKILL.md/);
});
test('no rules at all is a failure, not a pass', () => {
  assert.match(run({ 'a/SKILL.md': 'x' }, (root) => checkRules(root, {}, null)), /no rule found/);
});
