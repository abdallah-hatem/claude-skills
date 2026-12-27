import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkSkills } from './check-skills.mjs';

const GOOD = '# Guards\n\n| Rule | Guard | How |\n|---|---|---|\n| No x | Lint | bans it |\n| Taste | **Review only** | a person judges it |\n';
function run(files) {
  const root = mkdtempSync(join(tmpdir(), 'skills-'));
  for (const [p, s] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), s);
  }
  try {
    return checkSkills(root).join('\n');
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
