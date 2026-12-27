#!/usr/bin/env node
// Fails when a skill states rules and names nothing that enforces them, when a row of a guards.md is unfinished,
// or when a link inside a skill leads nowhere. Run: node scripts/check-skills.mjs   Tests: node --test scripts/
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
    const rows = text.replace(/```[\s\S]*?```/g, '').split('\n').filter((l) => /^\|/.test(l) && !/^\|[\s|:-]+\|$/.test(l));
    const rules = rows.filter((l) => !/^\|\s*Rule\s*\|/.test(l));
    if (!rules.length) bad.push(`${at}: lists no rules`);
    for (const row of rules) {
      const [rule, guard, how] = row.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim());
      if (!rule || !guard || !how) bad.push(`${at}: an unfinished row: ${row.slice(0, 90)}`);
      else if (!KINDS.test(guard)) bad.push(`${at}: "${rule.slice(0, 60)}" is enforced by "${guard}", which is no kind of guard`);
      else if (/review only/i.test(guard) && how.length < 10) bad.push(`${at}: "${rule.slice(0, 60)}" is review only without a reason`);
    }
  }
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../plugins/abdallah-skills/skills');
  const bad = checkSkills(root);
  for (const b of bad) console.error(`✗ ${b}`);
  console.log(bad.length ? `${bad.length} problem(s)` : 'every skill names what enforces its rules, and every link leads somewhere');
  process.exit(bad.length ? 1 : 0);
}
