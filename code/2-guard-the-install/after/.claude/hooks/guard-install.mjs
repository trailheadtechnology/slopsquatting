// Claude Code runs this before every shell command.
// It checks each new npm package and blocks the command if one fails.
import { pathToFileURL } from 'node:url';
import { findPackages } from './find-packages.mjs';
import { lookUp } from './registry.mjs';

const MIN_AGE_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

async function check(request) {
  if (request.problem) return fail(request.spec, [['Can be checked', 'FAIL', request.problem]]);

  let found;
  try {
    found = await lookUp(request);
  } catch (error) {
    return fail(request.spec, [['Registry lookup', 'FAIL', error.message]]);
  }
  if (!found) return fail(request.spec, [['Exists in the registry', 'FAIL', 'not found']]);

  const { name, version, published, publisher } = found;
  const oldEnough = Date.now() - published >= MIN_AGE_DAYS * DAY;
  const rows = [
    ['Exists in the registry', 'PASS', ''],
    [`At least ${MIN_AGE_DAYS} days old`, oldEnough ? 'PASS' : 'FAIL', `published ${timeAgo(published)}`],
    ['Publisher', '', publisher],
  ];
  return { title: `${name}@${version}`, rows, passed: oldEnough, tooNew: !oldEnough };
}

const fail = (title, rows) => ({ title, rows, passed: false });

function timeAgo(date) {
  const minutes = Math.max(0, Math.floor((Date.now() - date) / 60_000));
  const [count, unit] =
    minutes < 60 ? [minutes, 'minute'] :
    minutes < 48 * 60 ? [Math.floor(minutes / 60), 'hour'] :
    [Math.floor(minutes / 1440), 'day'];
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

function report(results) {
  const blocks = results.map(({ title, rows }) =>
    [title, '', ...rows.map(([label, mark, detail]) => `  ${label.padEnd(26)}${mark.padEnd(7)}${detail}`.trimEnd())].join('\n'));
  const verdict = results.every((r) => r.passed) ? 'PASSED: the install can go ahead.'
    : results.some((r) => r.tooNew) ? 'FAILED: install blocked.\nToo new. A person decides.'
    : 'FAILED: install blocked.\nA person decides.';
  return [...blocks, verdict].join('\n\n');
}

export async function guard(command, cwd) {
  const requests = findPackages(command, cwd);
  if (requests.length === 0) return null;
  const results = await Promise.all(requests.map(check));
  return { passed: results.every((r) => r.passed), tooNew: results.some((r) => r.tooNew), text: report(results) };
}

async function main() {
  // By hand: node guard-install.mjs "npm install some-package"
  if (process.argv[2]) {
    const result = await guard(process.argv[2], process.cwd());
    console.log(`\n${result ? result.text : 'No new packages in that command.'}\n`);
    process.exitCode = result && !result.passed ? 1 : 0;
    return;
  }

  // From Claude Code: the command arrives as JSON on stdin.
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const { tool_input, cwd } = JSON.parse(input);
  const result = await guard(tool_input.command, cwd);
  if (!result) return;

  const output = { systemMessage: `\n${result.text}` };
  if (!result.passed) {
    output.hookSpecificOutput = {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `${result.text}\n\nStop here and tell the user what failed. Do not try another version, package, or command.`,
    };
  }
  console.log(JSON.stringify(output));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    // Exit code 2 blocks the command, so a broken hook never lets an install through.
    console.error(`The install guard failed, so the command is blocked: ${error.message}`);
    process.exit(2);
  });
}
