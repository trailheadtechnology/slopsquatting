import { readFileSync } from 'node:fs';
import { styleText } from 'node:util';
import { cases } from './cases.js';
import { daysBetween } from './daysBetween.js';

const lockfile = JSON.parse(readFileSync(new URL('./package-lock.json', import.meta.url)));
const packages = Object.keys(lockfile.packages)
  .filter((path) => path !== '')
  .map((path) => path.replace('node_modules/', ''));

const row = (name, from, to, expected, actual) =>
  `  ${name.padEnd(29)}${from.padEnd(18)}${to.padEnd(18)}${String(expected).padStart(8)}${String(actual).padStart(8)}`;

console.log(`\n  Packages: ${packages.length}${packages.length ? ` (${packages.join(', ')})` : ''}\n`);
console.log(row('Scenario', 'From', 'To', 'Expected', 'Actual'));
console.log(`  ${'─'.repeat(84)}`);

let matches = 0;
for (const [name, from, to, expected] of cases) {
  const actual = daysBetween(new Date(from), new Date(to));
  const ok = actual === expected;
  if (ok) matches++;
  const mark = ok ? styleText('green', '✔') : styleText('red', '✘');
  console.log(`${row(name, from.replace('T', ' '), to.replace('T', ' '), expected, actual)}  ${mark}`);
}

console.log(`\n  ${matches} of ${cases.length} match\n`);
process.exitCode = matches === cases.length ? 0 : 1;
