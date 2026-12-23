// Installs the packages for before/. The after/ folder has none to install.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const before = join(import.meta.dirname, 'before');
const { status } = spawnSync('npm ci --prefer-offline', { cwd: before, stdio: 'inherit', shell: true });

if (status !== 0) {
  console.error('\nSetup failed. The first run needs the network to download d3-time.');
  process.exit(1);
}
console.log('\nDemo 1 is ready. It no longer needs the network.');
