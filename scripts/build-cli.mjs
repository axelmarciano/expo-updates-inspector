/**
 * Assembles what `npx expo-updates-inspector` runs.
 *
 * Next's standalone output traces its own dependencies but leaves the static
 * assets and public files behind, so they are copied into the same tree here.
 */
import { cp, rm, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run('next', ['build']);

const standalone = path.join(root, '.next', 'standalone');
if (!existsSync(standalone)) {
  process.stderr.write('No standalone build. Is `output: "standalone"` still set in next.config.ts?\n');
  process.exit(1);
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(standalone, dist, { recursive: true });
await cp(path.join(root, '.next', 'static'), path.join(dist, '.next', 'static'), { recursive: true });
if (existsSync(path.join(root, 'public'))) {
  await cp(path.join(root, 'public'), path.join(dist, 'public'), { recursive: true });
}

process.stdout.write('\nBuilt dist/ for the CLI.\n');
