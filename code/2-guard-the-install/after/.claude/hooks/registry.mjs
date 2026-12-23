// Looks up one package in the registry this project uses.
import { spawnSync } from 'node:child_process';

export async function lookUp({ name, range, dir, registry }) {
  const base = (registry ?? registryFor(name, dir)).replace(/\/+$/, '');
  let response;
  try {
    response = await fetch(`${base}/${name.replace('/', '%2f')}`, { signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Error(`could not reach ${base}`);
  }
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${base} answered ${response.status}`);

  const data = await response.json();
  const version = pickVersion(data, range);
  const published = Date.parse(data.time?.[version]);
  if (Number.isNaN(published)) throw new Error(`no publish date for ${name}@${version}`);

  const details = data.versions[version];
  const publisher = details._npmUser?.name ?? details.maintainers?.[0]?.name ?? 'unknown';
  return { name, version, published, publisher };
}

function registryFor(name, dir) {
  const scope = name.startsWith('@') ? name.split('/')[0] : null;
  return (scope && npmConfig(`${scope}:registry`, dir)) || npmConfig('registry', dir);
}

function npmConfig(key, dir) {
  const { status, stdout } = spawnSync(`npm config get ${key}`, { cwd: dir, shell: true, encoding: 'utf8' });
  const value = stdout?.trim();
  if (status !== 0) throw new Error('could not read the npm registry setting');
  return value === 'undefined' || value === 'null' ? '' : value;
}

// Finds the version npm would install for a tag, an exact version, or a simple range.
function pickVersion(data, range) {
  const versions = data.versions ?? {};
  const tags = data['dist-tags'] ?? {};
  const wanted = range.trim() || 'latest';
  if (Object.hasOwn(tags, wanted)) return tags[wanted];
  const exact = wanted.replace(/^[=v]+/, '');
  if (Object.hasOwn(versions, exact)) return exact;

  const tests = wanted.split('||').map((part) => rangeTest(part.trim()));
  if (tests.includes(null)) throw new Error(`could not work out which version "${wanted}" means`);
  const fits = (version) => {
    const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
    return parts !== undefined && tests.some((test) => test(parts));
  };
  if (tags.latest && fits(tags.latest)) return tags.latest;
  const best = Object.keys(versions).filter(fits).sort((a, b) => compare(a.split('.'), b.split('.'))).at(-1);
  if (!best) throw new Error(`no version matches "${wanted}"`);
  return best;
}

const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

// Supports ^1.2.3, ~1.2.3, 1.2, 1.x and *. Returns null for anything else.
function rangeTest(range) {
  const match = /^([~^]?)v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?$/.exec(range);
  if (!match) return null;
  const given = match.slice(2).filter((part) => /^\d+$/.test(part ?? '')).map(Number);
  if (given.length === 0) return () => true;

  let fixed = given.length;
  if (match[1] === '~') fixed = Math.min(2, given.length);
  if (match[1] === '^') {
    const firstNonZero = given.findIndex((n) => n > 0);
    fixed = firstNonZero === -1 ? given.length : firstNonZero + 1;
  }
  const low = [...given, 0, 0].slice(0, 3);
  return (version) => given.slice(0, fixed).every((n, i) => n === version[i]) && compare(version, low) >= 0;
}
