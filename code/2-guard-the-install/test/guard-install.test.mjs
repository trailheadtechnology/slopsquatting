import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const HOOK = join(import.meta.dirname, '..', 'after', '.claude', 'hooks', 'guard-install.mjs');
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

// A stand-in registry, so the tests don't depend on public npm.
const registry = {
  'old-package': { latest: '1.2.0', time: { '1.0.0': 400, '1.2.0': 100 } },
  'new-package': { latest: '1.0.0', time: { '1.0.0': 3 } },
  'fresh-release': { latest: '2.1.0', time: { '1.5.0': 300, '2.0.0': 60, '2.1.0': 1 } },
  'almost-old': { latest: '1.0.0', time: { '1.0.0': 6.9 } },
  'just-old': { latest: '1.0.0', time: { '1.0.0': 7.1 } },
  'no-date': { latest: '1.0.0', time: {} , versions: ['1.0.0'] },
  '@team/old': { latest: '1.0.0', time: { '1.0.0': 90 } },
  '@team/new': { latest: '1.0.0', time: { '1.0.0': 2 } },
  'create-old': { latest: '1.0.0', time: { '1.0.0': 90 } },
};

let server;
let project;

before(async () => {
  server = createServer((req, res) => {
    const name = decodeURIComponent(req.url.slice(1));
    if (name === 'broken') return res.writeHead(500).end();
    const entry = registry[name];
    if (!entry) return res.writeHead(404).end('{}');
    const versions = entry.versions ?? Object.keys(entry.time);
    res.end(JSON.stringify({
      name,
      'dist-tags': { latest: entry.latest },
      versions: Object.fromEntries(versions.map((v) => [v, { version: v, _npmUser: { name: 'sam' } }])),
      time: Object.fromEntries(Object.entries(entry.time).map(([v, days]) => [v, daysAgo(days)])),
    }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  project = makeProject();
});

after(() => {
  server.close();
  rmSync(project, { recursive: true, force: true });
});

function makeProject({ dependencies, locked } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'guard-'));
  writeFileSync(join(dir, '.npmrc'), `registry=http://127.0.0.1:${server.address().port}/\n`);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', dependencies }));
  if (locked) writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ packages: { '': { dependencies: locked } } }));
  mkdirSync(join(dir, 'sub'));
  return dir;
}

function runHook(stdin) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [HOOK]);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => done({ code, stdout, stderr }));
    child.stdin.end(stdin);
  });
}

async function ask(command, cwd = project) {
  const { code, stdout, stderr } = await runHook(JSON.stringify({
    hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd, tool_input: { command },
  }));
  assert.equal(code, 0, stderr);
  const output = stdout ? JSON.parse(stdout) : {};
  return {
    blocked: output.hookSpecificOutput?.permissionDecision === 'deny',
    reason: output.hookSpecificOutput?.permissionDecisionReason ?? '',
    message: output.systemMessage ?? '',
  };
}

const blocked = [
  ['npm install new-package', 'Too new. A person decides.'],
  ['npm i new-package', 'published 3 days ago'],
  ['npm add new-package', 'Too new'],
  ['npm install --save-dev new-package', 'Too new'],
  ['npm --loglevel silent install new-package', 'Too new'],
  ['npm install old-package new-package', 'Too new'],
  ['npm install @team/new', 'Too new'],
  ['npm install @team/new@1.0.0', 'Too new'],
  ['npm install fresh-release', 'fresh-release@2.1.0'],
  ['npm install fresh-release@^2.0.0', 'fresh-release@2.1.0'],
  ['npm install almost-old', 'Too new'],
  ['npm install missing-package', 'not found'],
  ['npm install broken', 'answered 500'],
  ['npm install no-date', 'no publish date'],
  ['npm install fresh-release@">=1 <3"', 'could not work out'],
  ['npm install nice@npm:new-package', 'Too new'],
  ['npm install github:someone/thing', 'not a registry package'],
  ['npm install someone/thing', 'not a registry package'],
  ['npm install https://example.com/thing.tgz', 'not a registry package'],
  ['npm install ./thing.tgz', 'not a registry package'],
  ['npm install $NAME', 'not written in the command'],
  ['npm install $(cat list.txt)', 'not written in the command'],
  ['cat list.txt | xargs npm install', 'come from another command'],
  ['cd sub && npm install new-package', 'Too new'],
  ['npm test; npm install new-package 2>&1 | tail -5', 'Too new'],
  ['npm install \\\n  new-package', 'Too new'],
  ['timeout 60 npm install new-package', 'Too new'],
  ['bash -c "npm install new-package"', 'Too new'],
  ['bash <<EOF\nnpm install new-package\nEOF', 'Too new'],
  ['echo "$(npm install new-package)"', 'Too new'],
  ['npm install -g new-package', 'Too new'],
  ['npm.cmd install new-package', 'Too new'],
  ['npx new-package', 'Too new'],
  ['npx --yes new-package --help', 'Too new'],
  ['npm exec --package=new-package -- thing', 'Too new'],
  ['npm create missing', 'create-missing'],
  ['npm install new-package --registry http://127.0.0.1:1', 'could not reach'],
];

for (const [command, expected] of blocked) {
  test(`blocks: ${command.replaceAll('\n', ' ')}`, async () => {
    const result = await ask(command);
    assert.equal(result.blocked, true);
    assert.match(result.reason, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(result.message, /FAILED: install blocked/);
  });
}

const allowed = [
  'npm install old-package',
  'npm i old-package@1.0.0',
  'npm install old-package@latest just-old',
  'npm install @team/old @team/old@^1.0.0',
  'npm install fresh-release@2.0.0',
  'npm install fresh-release@1.x',
  'npm install fresh-release@~2.0.0',
  'npx old-package',
  'npm create old',
];

for (const command of allowed) {
  test(`allows: ${command}`, async () => {
    const result = await ask(command);
    assert.equal(result.blocked, false, result.reason);
    assert.match(result.message, /PASSED/);
  });
}

const ignored = [
  'npm install',
  'npm ci',
  'npm test',
  'npm run install-things',
  'npm uninstall new-package',
  'npm view new-package',
  'ls -la',
  'git commit -m "npm install new-package"',
  'echo "run npm install new-package"',
  "cat > README.md <<'EOF'\nnpm install new-package\nEOF",
  'ls # npm install new-package',
];

for (const command of ignored) {
  test(`ignores: ${command.replaceAll('\n', ' ')}`, async () => {
    const result = await ask(command);
    assert.equal(result.blocked, false, result.reason);
    assert.equal(result.message, '');
  });
}

test('npm install checks a package that is in package.json but not the lockfile', async () => {
  const dir = makeProject({ dependencies: { 'new-package': '^1.0.0' }, locked: {} });
  try {
    assert.equal((await ask('npm install', dir)).blocked, true);
    assert.equal((await ask('npm install old-package', dir)).blocked, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('npm install ignores a package that is already in the lockfile', async () => {
  const dir = makeProject({ dependencies: { 'new-package': '^1.0.0' }, locked: { 'new-package': '^1.0.0' } });
  try {
    assert.equal((await ask('npm install', dir)).message, '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('input it cannot read blocks the command', async () => {
  const { code, stderr } = await runHook('not json');
  assert.equal(code, 2);
  assert.match(stderr, /command is blocked/);
});
