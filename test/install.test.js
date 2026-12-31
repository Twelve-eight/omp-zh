// node test/install.test.js — foreground only. Both executable paths and the installer's work/ are private.
'use strict';
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omp-zh install-'));
const file = name => path.join(tmp, name);
const read = name => fs.readFileSync(name, 'utf8');
const digest = name => crypto.createHash('sha256').update(fs.readFileSync(name)).digest('hex');
const last = () => JSON.parse(read(file('work/last-install.json')));
const install = file('scripts/install-local.js');
const pending = file('scripts/install-pending.js');
const src = file('build.bin');
const target = file('target.exe');
const staged = target + '.new';
const local = [install, '--src', src, '--target', target, '--no-watch'];
const watch = job => [pending, job.staged, job.target, '--expect-sha256', job.sha256, '--job', job.id];
function run(args, status) {
  const r = spawnSync(process.execPath, args, { cwd: tmp, encoding: 'utf8', timeout: 10000, windowsHide: true });
  assert.ifError(r.error);
  assert.equal(r.status, status, `${JSON.stringify(args)}\n${r.stderr}\n${r.stdout}`);
}

try {
  for (const name of ['scripts/install-local.js', 'scripts/install-pending.js', 'lib/install.js']) {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', name), file(name));
  }
  const { stage } = require(file('lib/install.js'));
  fs.writeFileSync(src, 'verified candidate');
  fs.writeFileSync(target, 'old');
  const good = digest(src);
  const request = { src, target, staged, expect: good, version: null };

  for (const bad of [['--version', '19.9'], ['--interval-ms', 'Infinity'], ['--retries', '0'], ['--retries', '1.5'],
    ['--expect-sha256'], ['--expect-sha256', 'oops'], ['--target', file('other.exe')], ['--no-watch'], ['--typo']]) {
    run([...local, ...bad], 2);
  }
  run([pending, staged, target, '--interval-ms', 'NaN'], 2);
  run([pending, staged, target, 'extra'], 2);
  run([pending, src, target, '--expect-sha256', good], 2);
  run([...local, '--expect-sha256', '0'.repeat(64)], 1);
  assert.equal(read(target), 'old');
  assert.equal(fs.existsSync(staged), false);
  assert.equal(digest(src), good);

  run([...local, '--expect-sha256', good.toUpperCase()], 0);
  assert.equal(digest(target), good);
  assert.equal(fs.existsSync(staged), false);
  assert.equal(last().mode, 'immediate');
  assert.equal(read(last().backup), 'old');
  assert.equal(last().backupSha256, digest(last().backup));

  // A non-file target isn't an occupied executable and must not enter the retry path.
  const dir = file('directory');
  fs.mkdirSync(dir);
  run([install, '--src', src, '--target', dir, '--no-watch'], 1);
  assert.equal(fs.existsSync(dir + '.new'), false);
  assert.ok(fs.statSync(dir).isDirectory());

  fs.writeFileSync(target, 'waiting');
  const first = stage(request);
  const other = file('other.exe');
  fs.writeFileSync(other, 'other install');
  const independent = stage({ ...request, target: other, staged: other + '.new' });
  const next = stage(request); // Even identical bytes have a new owner.
  run(watch(first), 1);
  assert.equal(last().id, next.id);
  assert.equal(read(target), 'waiting');
  assert.equal(digest(staged), good);
  assert.equal(read(other), 'other install');
  assert.equal(digest(independent.staged), good);
  run(watch(independent), 0);
  assert.equal(digest(other), good);
  assert.equal(last().mode, 'watcher');
  assert.equal(read(last().backup), 'other install');

  // Simulate a change between two attempts, preserving the file size and modification time.
  const mtime = fs.statSync(staged).mtime;
  fs.writeFileSync(staged, 'x'.repeat(fs.statSync(staged).size));
  fs.utimesSync(staged, mtime, mtime);
  run(watch(next), 1);
  run([pending, staged, target, '--expect-sha256', good], 1);
  assert.notEqual(digest(staged), good);
  assert.equal(read(target), 'waiting');
  const fresh = stage(request);
  fs.writeFileSync(target, 'manual upgrade');
  run(watch(fresh), 1);
  assert.equal(read(target), 'manual upgrade');
  assert.equal(digest(staged), good);
  run([pending, staged, target, '--expect-sha256', good], 0);
  assert.equal(digest(target), good);
  assert.equal(read(last().backup), 'manual upgrade');
  assert.equal(fs.existsSync(staged), false);

  if (process.platform === 'win32') {
    // PowerShell holds the lock only for synchronous child calls. No timers, background watchers or kills.
    fs.writeFileSync(target, 'busy');
    const powershell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
    const r = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', `
      $ErrorActionPreference = 'Stop'
      $f = [IO.File]::Open($env:BUSY_TARGET, 'Open', 'Read', 'None')
      try {
        & $env:NODE_EXE scripts/install-local.js --src build.bin --target target.exe --no-watch --retries 1
        if ($LASTEXITCODE -ne 1 -or (Test-Path target.exe.new)) { exit 2 }
        & $env:NODE_EXE -e $env:ATTEMPT
        if ($LASTEXITCODE -ne 0) { exit 3 }
        & $env:NODE_EXE scripts/install-local.js --src build.bin --target target.exe --no-watch --retries 1
        if ($LASTEXITCODE -ne 1 -or !(Test-Path target.exe.new)) { exit 4 }
        exit 0
      } finally { $f.Dispose() }
    `], { cwd: tmp, encoding: 'utf8', timeout: 15000, windowsHide: true, env: { ...process.env,
      BUSY_TARGET: target, NODE_EXE: process.execPath, ATTEMPT: `
        const { stage, attempt } = require('./lib/install.js');
        const target = process.env.BUSY_TARGET;
        const job = stage({ src: 'build.bin', target, staged: target + '.new' });
        if (attempt(job, 'watcher', () => false) !== false) process.exitCode = 3;
      ` } });
    assert.ifError(r.error);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(target), 'busy');
    assert.equal(digest(staged), good);
    run(watch(last()), 0);
    assert.equal(digest(target), good);
    assert.equal(read(last().backup), 'busy');
  } else {
    fs.writeFileSync(src, '#!/bin/sh\necho omp/19.9.10\n');
    fs.chmodSync(src, 0o755);
    run([...local, '--version', '19.9.1'], 1);
    assert.equal(digest(target), good);
    run([...local, '--version', '19.9.10'], 0);
    assert.equal(digest(target), digest(src));
  }
  console.log('PASS: isolated install, backup, stale jobs, digest and failure handling');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
