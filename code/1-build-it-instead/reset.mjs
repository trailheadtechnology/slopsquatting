// Removes everything setup created.
import { rmSync } from 'node:fs';
import { join } from 'node:path';

for (const folder of ['before', 'after']) {
  rmSync(join(import.meta.dirname, folder, 'node_modules'), { recursive: true, force: true, maxRetries: 5 });
}
console.log('Demo 1 is reset. Run "node setup.mjs" before the next run.');
