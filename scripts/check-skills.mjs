#!/usr/bin/env node
// Fails when a skill states rules and names nothing that enforces them, when a row of a guards.md is unfinished,
// when a link inside a skill leads nowhere, or when a rule has no guard and nobody said why (scripts/rules.json).
// Run: node scripts/check-skills.mjs [--base <git ref>]   Tests: node --test scripts/
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KINDS = /\b(lint|static|unit|component|e2e|ci|smoke|deps|lock|release check|nightly|weekly|runtime|type|repo setting|review only)\b/i;
const ENFORCED = /\]\(([^)#]*(?:guards|enforcement)\.md)(#[^)]*)?\)/g;

const files = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.md') ? [p] : [];
  });
const withoutCode = (s) => s.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
/** GitHub's anchor for a heading: lower case, punctuation dropped, each space a dash. */
const anchor = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const anchors = (path) =>
  new Set([...readFileSync(path, 'utf8').replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => anchor(m[1])));

/** The guards.md rows as [rule, guard, how]. */
const guardRows = (text) =>
  text
    .replace(/```[\s\S]*?```/g, '')
    .split('\n')
    .filter((l) => /^\|/.test(l) && !/^\|[\s|:-]+\|$/.test(l) && !/^\|\s*Rule\s*\|/.test(l))
    .map((l) => l.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim()));

/** A file's rules: the bold words that open a paragraph or a list item. One rule, one bold line (enforcement.md). */
export function rulesIn(text) {
  const plain = `\n\n${text.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/```[\s\S]*?```/g, '')}`;
  const found = plain.matchAll(/(?:\n[ \t]*\n[ \t]*|\n#[^\n]*\n|\n[ \t]*(?:[-*]|\d+\.)[ \t]+)\*\*((?:(?!\n[ \t]*\n)[\s\S])+?)\*\*/g);
  return [...new Set([...found].map((m) => m[1].replace(/\s+/g, ' ').trim()))];
}

const NONE = 'no guard yet';
const UNSORTED = 'not sorted yet';
const OPEN = [NONE, UNSORTED];
/**
 * Every rule says what enforces it, in scripts/rules.json: `guard: <its row in the skill's guards.md>`,
 * `review only: <why a machine can't judge it>`, or, for a rule older than this check, `no guard yet` (looked at) or
 * `not sorted yet` (not looked at). A new or reworded rule may say neither, so those two only shrink. `before` is
 * rules.json as it was: null when there was none.
 */
export function checkRules(root, ledger, before) {
  const bad = [];
  const seen = new Set();
  for (const path of files(root).filter((p) => !p.endsWith('guards.md'))) {
    const at = relative(root, path);
    const rules = rulesIn(readFileSync(path, 'utf8'));
    if (rules.length) seen.add(at);
    const map = join(root, at.split(/[\\/]/)[0], 'guards.md');
    const rows = existsSync(map) ? guardRows(readFileSync(map, 'utf8')).map(([rule]) => rule) : [];
    for (const rule of rules) {
      const says = ledger[at]?.[rule];
      const what = `${at}: "${rule.slice(0, 80)}"`;
      if (says === undefined) bad.push(`${what} is a rule with nothing said about its guard. Say it in scripts/rules.json.`);
      else if (OPEN.includes(says)) {
        if (before && !OPEN.includes(before[at]?.[rule])) bad.push(`${what} is new or reworded, so "${says}" will not do: give it a guard, or say why it is review only`);
      } else if (says.startsWith('guard: ')) {
        if (!rows.includes(says.slice(7))) bad.push(`${what} names a guard that is not a row of its guards.md: ${says.slice(7)}`);
      } else if (!/^review only: .{10,}/.test(says)) bad.push(`${what}: "${says}" is neither a guard nor a reason`);
    }
    for (const rule of Object.keys(ledger[at] ?? {})) if (!rules.includes(rule)) bad.push(`scripts/rules.json: ${at} no longer says "${rule.slice(0, 80)}"`);
  }
  for (const at of Object.keys(ledger)) if (!seen.has(at)) bad.push(`scripts/rules.json: ${at} holds no rules`);
  if (!seen.size) bad.push(`${root}: no rule found, so nothing was checked`);
  return bad;
}

/** rules.json at a commit: null when that commit has none. An unknown commit throws, so the check cannot pass blind. */
function rulesAt(ref, cwd) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('rev-parse', '--verify', `${ref}^{commit}`);
  return git('ls-tree', '--name-only', '--full-tree', ref, 'scripts/rules.json').trim() ? JSON.parse(git('show', `${ref}:scripts/rules.json`)) : null;
}

export function checkSkills(root) {
  const bad = [];
  const skills = readdirSync(root).filter((n) => existsSync(join(root, n, 'SKILL.md')));
  if (!skills.length) bad.push(`${root}: no skill found, so nothing was checked`);

  for (const name of skills) {
    const path = join(root, name, 'SKILL.md');
    const named = [...readFileSync(path, 'utf8').matchAll(ENFORCED)].map((m) => resolve(dirname(path), m[1]));
    if (!named.some(existsSync)) {
      bad.push(`${name}: its rules name nothing that enforces them. Link a guards.md that says what catches each rule.`);
    }
  }

  for (const path of files(root)) {
    const at = relative(root, path);
    const text = readFileSync(path, 'utf8');
    for (const [, link] of withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(link)) continue;
      const [file, hash] = link.split('#');
      const target = file ? resolve(dirname(path), file) : path;
      if (!existsSync(target)) bad.push(`${at}: the link ${link} leads nowhere`);
      else if (hash && target.endsWith('.md') && !anchors(target).has(hash)) bad.push(`${at}: ${link} names a heading that is not there`);
    }
    if (!path.endsWith('guards.md')) continue;
    const rows = guardRows(text);
    if (!rows.length) bad.push(`${at}: lists no rules`);
    for (const [rule, guard, how] of rows) {
      if (!rule || !guard || !how) bad.push(`${at}: an unfinished row: ${[rule, guard, how].join(' | ').slice(0, 90)}`);
      else if (!KINDS.test(guard)) bad.push(`${at}: "${rule.slice(0, 60)}" is enforced by "${guard}", which is no kind of guard`);
      else if (/review only/i.test(guard) && how.length < 10) bad.push(`${at}: "${rule.slice(0, 60)}" is review only without a reason`);
    }
  }
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(here, '../plugins/abdallah-skills/skills');
  const asked = process.argv.indexOf('--base');
  const ledger = JSON.parse(readFileSync(join(here, 'rules.json'), 'utf8'));
  const bad = [...checkSkills(root), ...checkRules(root, ledger, rulesAt(asked > 0 ? process.argv[asked + 1] : 'origin/main', here))];
  for (const b of bad) console.error(`✗ ${b}`);
  const said = Object.values(ledger).flatMap((rules) => Object.values(rules));
  const count = (start) => said.filter((s) => s.startsWith(start)).length;
  console.log(`${said.length} rules: ${count('guard: ')} guarded, ${count('review only: ')} review only, ${count(NONE)} ${NONE}, ${count(UNSORTED)} ${UNSORTED}`);
  console.log(bad.length ? `${bad.length} problem(s)` : 'every skill names what enforces its rules, and every link leads somewhere');
  process.exit(bad.length ? 1 : 0);
}
