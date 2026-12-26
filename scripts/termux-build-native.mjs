#!/usr/bin/env node
/**
 * Build only the native addons that do not ship a usable binary for this runtime.
 * Dependency install hooks stay disabled; this audited project script owns the build.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const checkOnly = args.has('--check');
const forcedTermux = args.has('--termux');
const PREFIX = process.env.PREFIX || '';
const IS_TERMUX = forcedTermux || (Boolean(PREFIX) && existsSync(join(PREFIX, 'bin', 'pkg')));
const PYTHON = process.env.PYTHON || process.env.NODE_GYP_FORCE_PYTHON || 'python3';
const NODE_GYP = join(ROOT, 'node_modules', 'node-gyp', 'bin', 'node-gyp.js');

function nativeProbe(name) {
  try {
    if (name === 'better-sqlite3') {
      const loaded = spawnSync(process.execPath, ['--input-type=module', '-e',
        "import Database from 'better-sqlite3';const db=new Database(':memory:');const row=db.prepare('SELECT 1 AS ok').get();db.close();if(row.ok!==1)process.exit(1)"
      ], { cwd: ROOT, encoding: 'utf8' });
      if (loaded.status !== 0) throw new Error((loaded.stderr || loaded.stdout || 'SQLite native smoke test failed').trim());
    } else {
      const loaded = spawnSync(process.execPath, ['--input-type=module', '-e',
        "import argon2 from 'argon2';const hash=await argon2.hash('THIEN-MENH native smoke test',{type:argon2.argon2id,timeCost:1,memoryCost:8192,parallelism:1});if(!await argon2.verify(hash,'THIEN-MENH native smoke test'))process.exit(1)"
      ], { cwd: ROOT, encoding: 'utf8' });
      if (loaded.status !== 0) throw new Error((loaded.stderr || loaded.stdout || 'Argon2 native smoke test failed').trim());
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error.message || error) };
  }
}

function buildPlan(name) {
  const addonDir = join(ROOT, 'node_modules', name);
  const command = [
    'rebuild',
    '--release',
    '--jobs=2',
    '--python=' + PYTHON,
    '--directory=' + addonDir
  ];
  if (IS_TERMUX) command.push('--nodedir=' + PREFIX);
  return command;
}

function getGypDefines(name) {
  const values = [process.env.GYP_DEFINES || ''];
  if (IS_TERMUX) values.push("android_ndk_path=''");
  // better-sqlite3 13 uses this GYP variable to force a local N-API build.
  if (name === 'better-sqlite3') values.push('force_build=1');
  // argon2@0.45.3 publishes a Node-API 8 target in package metadata.
  if (name === 'argon2') values.push('napi_build_version=8');
  return values.filter(Boolean).join(' ');
}

function runBuild(name) {
  const command = buildPlan(name);
  if (dryRun) {
    console.log('[DRY RUN] node-gyp ' + command.join(' '));
    return;
  }
  const env = { ...process.env };
  if (IS_TERMUX) {
    env.CC = env.CC || 'clang';
    env.CXX = env.CXX || 'clang++';
    env.AR = env.AR || (existsSync(join(PREFIX, 'bin', 'llvm-ar')) ? join(PREFIX, 'bin', 'llvm-ar') : 'ar');
    const gypDefines = [env.GYP_DEFINES || '', "android_ndk_path=''", ...(name === 'argon2' ? ['napi_build_version=8'] : [])];
    env.GYP_DEFINES = gypDefines.filter(Boolean).join(' ');
    const gypHome = join(homedir(), '.gyp');
    const includeGyp = join(gypHome, 'include.gypi');
    mkdirSync(gypHome, { recursive: true });
    if (!existsSync(includeGyp)) {
      writeFileSync(includeGyp, '{"variables":{"android_ndk_path":""}}\n', { mode: 0o600 });
    }
    if (!existsSync(join(PREFIX, 'include', 'node', 'node.h'))) {
      throw new Error('Termux Node headers are missing at $PREFIX/include/node/node.h. Run pkg reinstall nodejs-lts.');
    }
  }
  env.GYP_DEFINES = getGypDefines(name);
  const result = spawnSync(process.execPath, [NODE_GYP, ...command], {
    cwd: ROOT,
    env,
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(name + ' native compilation failed (exit ' + result.status + ').');
}

async function main() {
  if (!existsSync(NODE_GYP)) {
    throw new Error('Local node-gyp is missing. Reinstall project dependencies with npm install --include=dev.');
  }
  if (IS_TERMUX && !PREFIX) throw new Error('PREFIX is not set. Run this script inside the official Termux app.');
  if (dryRun) {
    for (const name of ['better-sqlite3', 'argon2']) {
      console.log('[DRY RUN] ' + name + ': node-gyp ' + buildPlan(name).join(' '));
      console.log('[DRY RUN] GYP_DEFINES=' + getGypDefines(name));
    }
    return;
  }
  const results = [];
  for (const name of ['better-sqlite3', 'argon2']) {
    const probe = nativeProbe(name);
    if (probe.ok) {
      console.log('[ OK ] ' + name + ' native runtime already loads.');
      results.push({ name, built: false });
      continue;
    }
    console.log('[BUILD] ' + name + ' needs a local binary: ' + probe.error.split('\n')[0]);
    if (checkOnly) throw new Error(name + ' native runtime is unavailable.');
    runBuild(name);
    const after = nativeProbe(name);
    if (!after.ok) throw new Error(name + ' still fails its native smoke test after compilation: ' + after.error);
    console.log('[ OK ] ' + name + ' native compilation and smoke test passed.');
    results.push({ name, built: true });
  }
  console.log(JSON.stringify({ nativeAddons: results, runtime: process.version, platform: process.platform, arch: process.arch }));
}

main().catch(error => {
  console.error('[NATIVE BUILD FAILED] ' + error.message);
  process.exitCode = 1;
});
