// Finds the npm packages a shell command would add or run.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { splitCommands } from './split-commands.mjs';

const INSTALL = new Set(['install', 'i', 'add', 'in', 'ins', 'inst', 'insta', 'instal', 'isnt', 'isnta', 'isntal', 'isntall', 'install-test', 'it']);
const RUN = new Set(['exec', 'x']);
const CREATE = new Set(['init', 'create', 'innit']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'cmd', 'powershell', 'pwsh', 'eval', 'iex', 'invoke-expression']);
const WRAPPERS = new Set(['sudo', 'command', 'env', 'time', 'nohup', 'exec', 'corepack', 'rtk', 'xargs', 'timeout', 'then', 'do', 'else', 'if', 'while', '!', '{', '&', 'call']);
const FLAGS_WITH_VALUES = new Set([
  '--prefix', '-C', '--registry', '--workspace', '-w', '--tag', '--omit', '--include', '--loglevel', '--cache',
  '--userconfig', '--globalconfig', '--before', '--min-release-age', '--save-prefix', '--install-strategy',
  '--os', '--cpu', '--libc', '--package', '-p', '--call', '-c',
]);

export function findPackages(command, cwd) {
  const requests = [];
  let dir = cwd;

  for (const words of splitCommands(command)) {
    let i = 0;
    let registry;
    let piped = false;
    while (i < words.length) {
      const word = words[i].text;
      const setting = /^(\w+)=(.*)$/s.exec(word);
      if (setting) {
        if (setting[1].toLowerCase() === 'npm_config_registry') registry = setting[2];
      } else if (WRAPPERS.has(word)) {
        piped ||= word === 'xargs';
      } else if (!(i > 0 && /^(-|\d+[smh]?$)/.test(word))) break;
      i++;
    }
    if (i === words.length) continue;

    const program = basename(words[i].text.replaceAll('\\', '/')).toLowerCase().replace(/\.(cmd|exe|ps1)$/, '');
    const rest = words.slice(i + 1);

    if (['cd', 'pushd', 'set-location'].includes(program)) {
      const target = rest.find((w) => !w.text.startsWith('-'))?.text;
      dir = target ? resolve(dir, target.replace(/^~(?=\/|$)/, homedir())) : homedir();
    } else if (SHELLS.has(program)) {
      for (const word of rest) if (/\bnp[mx]\b/.test(word.text)) requests.push(...findPackages(word.text, dir));
      if (/\bnp[mx]\b/.test(rest[0]?.text ?? '')) requests.push(...findPackages(rest.map((w) => w.text).join(' '), dir));
    } else if (program === 'npm' || program === 'npx') {
      requests.push(...fromNpm(program, rest, { dir, registry, piped }));
    }
  }
  return [...new Map(requests.map((r) => [JSON.stringify(r), r])).values()];
}

function fromNpm(program, words, { dir, registry, piped }) {
  const { positional, flags } = readArguments(words, program === 'npx');
  const action = program === 'npx' ? 'exec' : positional.shift()?.text;
  const where = resolve(dir, flags['--prefix'] ?? flags['-C'] ?? '.');
  const from = flags['--registry'] ?? registry;
  const request = (word) => ({ ...parseSpec(word), dir: where, registry: from });

  if (INSTALL.has(action)) {
    const named = positional.map(request);
    if (piped) named.push({ spec: 'npm install', problem: 'the package names come from another command' });
    const global = flags['-g'] || flags['--global'] || flags['--location'] === 'global';
    return global ? named : [...named, ...notInLockfile(where).map(request)];
  }
  if (RUN.has(action)) {
    const nested = flags['--call'] ?? flags['-c'];
    const inside = typeof nested === 'string' ? findPackages(nested, where) : [];
    const packages = [flags['--package'], flags['-p']].flat().filter((p) => typeof p === 'string');
    if (packages.length > 0) return [...packages.map((text) => request({ text })), ...inside];
    const first = positional[0];
    if (!first || isInstalled(first.text, where)) return inside;
    return [request(first), ...inside];
  }
  if (CREATE.has(action) && positional.length > 0) {
    return [request({ ...positional[0], text: createName(positional[0].text) })];
  }
  return [];
}

function readArguments(words, stopAtFirst) {
  const positional = [];
  const flags = {};
  const set = (key, value) => { flags[key] = key in flags ? [flags[key], value].flat() : value; };
  let onlyPackages = false;
  for (let i = 0; i < words.length; i++) {
    const { text } = words[i];
    if (onlyPackages || !text.startsWith('-') || text === '-') {
      positional.push(words[i]);
      if (stopAtFirst) break; // The rest belongs to the program npx runs.
    } else if (text === '--') onlyPackages = true;
    else if (text.includes('=')) set(text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1));
    else if (FLAGS_WITH_VALUES.has(text) && words[i + 1]) set(text, words[++i].text);
    else set(text, true);
  }
  return { positional, flags };
}

// Packages someone added to package.json that aren't in the lockfile yet.
function notInLockfile(dir) {
  const root = findProject(dir);
  if (!root) return [];
  const kinds = ['dependencies', 'devDependencies', 'optionalDependencies'];
  const manifest = readJson(join(root, 'package.json'));
  const lockPath = ['npm-shrinkwrap.json', 'package-lock.json'].map((f) => join(root, f)).find(existsSync);
  const locked = lockPath ? readJson(lockPath).packages?.[''] ?? {} : {};
  return kinds.flatMap((kind) => Object.entries(manifest[kind] ?? {})
    .filter(([name, range]) => !kinds.some((k) => locked[k]?.[name] === range))
    .map(([name, range]) => ({ text: `${name}@${range}` })));
}

function findProject(dir) {
  if (existsSync(join(dir, 'package.json'))) return dir;
  const parent = dirname(dir);
  return parent === dir ? null : findProject(parent);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function isInstalled(name, dir) {
  if (!/^[\w.-]+$/.test(name)) return false;
  const root = findProject(dir);
  return root !== null && existsSync(join(root, 'node_modules', '.bin', name));
}

// npm create foo runs the package create-foo.
function createName(spec) {
  const [, scope, name, version = ''] = /^(@[^/@]+)?\/?([^@]*)(@.*)?$/.exec(spec) ?? [];
  if (scope) return `${scope}/create${name ? `-${name}` : ''}${version}`;
  return name ? `create-${name}${version}` : spec;
}

const NOT_A_RANGE = /^((git|github|gitlab|bitbucket|gist|https?|ssh|file|link|workspace)[+:@])|\.(tgz|tar|tar\.gz)$/i;
const PATH = /^([./~]|[a-z]:[\\/])/i;

export function parseSpec({ text, unreadable }) {
  const spec = text;
  if (unreadable) return { spec: spec || 'npm install', problem: 'the package name is not written in the command' };
  const alias = /^(?:@[^/]+\/)?[^@/]+@npm:(.+)$/.exec(spec);
  if (alias) return parseSpec({ text: alias[1] });
  const match = /^((?:@[a-z0-9._~-]+\/)?[a-z0-9_~-][a-z0-9._~-]*)(?:@(.*))?$/i.exec(spec);
  if (!match || PATH.test(spec) || [spec, match[2] ?? ''].some((s) => NOT_A_RANGE.test(s)) || match[2]?.includes('/')) {
    return { spec, problem: 'not a registry package, so its age is unknown' };
  }
  return { spec, name: match[1], range: match[2] ?? 'latest' };
}
