#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const testsDir = path.join(rootDir, 'tests');
const outDir = path.join(rootDir, 'node_modules', '.cache', 'tek17-tests');

const args = process.argv.slice(2);
const filterArg = args.find((a) => !a.startsWith('--'));
const deepCollisions = args.includes('--deep-collisions');

function collectTestFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      files.push(...collectTestFiles(full));
    } else if (e.isFile() && e.name.endsWith('.test.ts')) {
      if (!filterArg || full.toLowerCase().includes(filterArg.toLowerCase())) {
        files.push(full);
      }
    }
  }
  return files.sort();
}

const testFiles = collectTestFiles(testsDir);
if (testFiles.length === 0) {
  console.error('No matching *.test.ts files found in tests/.');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const esbuildBin =
  process.platform === 'win32'
    ? path.join(rootDir, 'node_modules', '@esbuild', 'win32-x64', 'esbuild.exe')
    : path.join(rootDir, 'node_modules', '.bin', 'esbuild');

const compiledFiles = [];
const t0 = performance.now();

for (const file of testFiles) {
  const rel = path.relative(testsDir, file).replace(/\.ts$/, '.cjs');
  const outFile = path.join(outDir, rel);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  execFileSync(
    esbuildBin,
    [
      file,
      '--bundle',
      '--platform=node',
      '--format=cjs',
      '--external:node:*',
      `--outfile=${outFile}`,
    ],
    { stdio: 'inherit', cwd: rootDir }
  );
  compiledFiles.push(outFile);
}

const compileMs = Math.round(performance.now() - t0);
console.log(`\x1b[36m✓ Compiled ${compiledFiles.length} test suites with esbuild in ${compileMs} ms\x1b[0m\n`);

const result = spawnSync(
  process.execPath,
  ['--test', '--test-reporter=spec', ...compiledFiles],
  {
    stdio: 'inherit',
    cwd: rootDir,
    env: {
      ...process.env,
      TEK17_DEEP_COLLISIONS: deepCollisions ? '1' : process.env.TEK17_DEEP_COLLISIONS ?? '0',
    },
  }
);

process.exit(result.status ?? 1);
