// Puts before/ and after/ back to the last commit. Uncommitted changes in them are lost.
import { spawnSync } from 'node:child_process';

for (const args of [
  ['restore', '--source=HEAD', '--staged', '--worktree', '--', 'before', 'after'],
  ['clean', '-fdxq', '--', 'before', 'after'],
]) {
  const { status } = spawnSync('git', args, { cwd: import.meta.dirname, stdio: 'inherit' });
  if (status !== 0) process.exit(1);
}
console.log('Demo 2 is reset.');
