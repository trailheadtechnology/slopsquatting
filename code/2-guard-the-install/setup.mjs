// Checks that both projects are clean and that the demo packages still behave as expected.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { guard } from './after/.claude/hooks/guard-install.mjs';

const here = import.meta.dirname;
const stop = (message) => { console.error(`\nNot ready. ${message}`); process.exit(1); };

const git = spawnSync('git', ['status', '--porcelain', '--ignored', '--', 'before', 'after'], { cwd: here, encoding: 'utf8' });
if (git.status !== 0) stop('This demo needs to run from a git clone.');
if (git.stdout.trim()) stop(`Run "node reset.mjs" first. These files changed:\n${git.stdout}`);

const claude = spawnSync('claude --version', { shell: true, encoding: 'utf8' });
if (claude.status !== 0) stop('Claude Code is not installed.');
const [major, minor, patch] = claude.stdout.match(/\d+/g).map(Number);
if (major < 2 || (major === 2 && minor === 1 && patch < 295)) stop('Claude Code 2.1.295 or later is required.');

const after = join(here, 'after');
const s3 = await guard('npm install @aws-sdk/client-s3', after);
console.log(`\n${s3.text}`);
if (!s3.tooNew) stop('@aws-sdk/client-s3 was expected to fail for being too new.');
const dayjs = await guard('npm install dayjs', after);
console.log(`\n${dayjs.text}`);
if (!dayjs.passed) stop('dayjs was expected to pass.');

// Your own npm age limit would hide the problem in before/, so turn it off there only.
const age = spawnSync('npm config get min-release-age', { cwd: join(here, 'before'), shell: true, encoding: 'utf8' });
if (Number(age.stdout) > 0) appendFileSync(join(here, 'before', '.npmrc'), 'min-release-age=0\n');

console.log('\nDemo 2 is ready. It needs the network for npm and Claude Code.');
