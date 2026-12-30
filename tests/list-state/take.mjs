// The files under test are the skill's own, copied to where the skill says they go. Never edited here.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const here = import.meta.dirname;
const skill = join(here, '../../plugins/abdallah-skills/skills/building-frontends');
for (const [from, to] of [
  ['eslint.config.mjs', 'eslint.config.mjs'],
  ['address-state.ts', 'src/lib/address-state.ts'],
  ['expect-list-kept.ts', 'e2e/support/expect-list-kept.ts'],
]) {
  mkdirSync(dirname(join(here, to)), { recursive: true });
  copyFileSync(join(skill, from), join(here, to));
}
