import { build } from 'esbuild';
import { mkdir, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

await mkdir(resolve('scratch'), { recursive: true });
const output = resolve('scratch', `.zalo-tests-${process.pid}.cjs`);
try {
  await build({ entryPoints: ['src/lib/zalo.test.ts'], outfile: output, bundle: true,
    platform: 'node', format: 'cjs', packages: 'external' });
  const result = spawnSync(process.execPath, [output], { stdio: 'inherit', env: {
    ...process.env, JWT_SECRET: 'zalo-tests-only-not-for-production',
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test', NEXT_PUBLIC_APP_URL: 'https://example.test',
  } });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally { await unlink(output).catch(() => {}); }
