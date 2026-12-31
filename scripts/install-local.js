// Exit 0: installed or handed to a watcher. Exit 1: failed. Exit 2: invalid options.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { options, stage, attempt, record, sleep } = require('../lib/install.js');

let opt;
try { opt = options(false); } catch (e) {
  console.error(e.message);
  console.error('usage: node scripts/install-local.js --src <built.exe> --target <installed.exe> [--version <x.y.z>] [--expect-sha256 <64 hex>] [--retries n] [--interval-ms ms] [--no-watch]');
  process.exit(2);
}

function defer(job) {
  // Called only while holding the target lock and after checking ownership.
  if (opt.noWatch) {
    fs.unlinkSync(job.staged);
    throw Error('target locked and --no-watch given; staged copy removed');
  }
  record(job, 'deferred');
  const child = spawn(process.execPath, [path.join(__dirname, 'install-pending.js'), job.staged, job.target,
    '--expect-sha256', job.sha256, '--job', job.id], { detached: true, stdio: 'ignore', windowsHide: true });
  child.once('error', e => { console.error('watcher failed: ' + e.message); process.exitCode = 1; });
  if (!child.pid) throw Error('watcher did not start; staged copy retained');
  child.unref();
  console.log(`install DEFERRED: ${job.target} is in use. Staged ${job.staged}; watcher pid ${child.pid} (log: work/install-pending.log)`);
  return 'deferred';
}

try {
  const job = stage(opt);
  for (let i = 1; i <= opt.retries; i++) {
    const done = attempt(job, 'immediate', () => i === opt.retries && defer(job));
    if (done) {
      if (done === true) console.log(`installed: ${job.target} (sha256 ${job.sha256} verified)`);
      break;
    }
    sleep(opt.interval);
  }
} catch (e) {
  console.error('install FAILED: ' + e.message);
  process.exitCode = 1;
}
