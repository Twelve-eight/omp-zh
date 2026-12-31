// Deferred replacement. A watcher started by install-local is bound to one staging generation.
'use strict';
const fs = require('fs');
const path = require('path');
const { work, day, options, resume, attempt, sleep } = require('../lib/install.js');

let opt;
try { opt = options(true); } catch (e) {
  console.error(e.message);
  console.error('usage: node scripts/install-pending.js <target.exe.new> <target.exe> [--expect-sha256 <64 hex>] [--interval-ms ms]');
  process.exit(2);
}

function log(message) {
  fs.mkdirSync(work, { recursive: true });
  fs.appendFileSync(path.join(work, 'install-pending.log'), new Date().toISOString() + ' ' + message + '\n');
}

try {
  const job = resume(opt);
  log(`watching ${job.id}: ${job.staged} -> ${job.target} (sha256 ${job.sha256})`);
  const deadline = Date.now() + day;
  let interval = opt.interval;
  for (;;) {
    if (attempt(job, 'watcher', () => {
      if (Date.now() >= deadline) throw Error('gave up after 24h; staged copy retained');
      return false;
    })) break;
    sleep(Math.min(interval, Math.max(0, deadline - Date.now())));
    // Some locks only deny rename, not open. Bound the cost of repeated full-file verification.
    if (job.backup) interval = Math.max(opt.interval, Math.min(interval * 2, 300000));
  }
  log(`installed ${job.id}: ${job.target} (sha256 ${job.sha256} verified)`);
} catch (e) {
  const reason = `watcher FAILED: ${opt.target}: ${e.message}`;
  console.error(reason);
  process.exitCode = 1;
  log(reason);
}
