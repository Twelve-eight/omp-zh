// Shared transactions for install-local and install-pending. Never hold the target lock while sleeping.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parseArgs } = require('util');
const { spawnSync } = require('child_process');
const work = path.join(__dirname, '..', 'work');
const day = 24 * 3600 * 1000;
const timer = new Int32Array(new SharedArrayBuffer(4));
const sleep = ms => Atomics.wait(timer, 0, 0, ms);

function options(pending) {
  const text = { type: 'string' };
  const { values: v, positionals, tokens } = parseArgs({ tokens: true, allowPositionals: pending, options: {
    'expect-sha256': text, 'interval-ms': text,
    ...(pending ? { job: text } : { src: text, target: text, version: text, retries: text, 'no-watch': { type: 'boolean' } }),
  } });
  const seen = new Set();
  for (const t of tokens) {
    if (t.kind !== 'option') continue;
    if (seen.has(t.name) || t.value === '') throw Error('duplicate or empty --' + t.name);
    seen.add(t.name);
  }
  const [src, target] = pending ? positionals : [v.src, v.target];
  if (!src || !target || (pending && positionals.length !== 2)) throw Error('source and target are required');
  const staged = path.resolve(target) + '.new';
  if (pending && path.relative(staged, path.resolve(src))) throw Error('staged file must be <target>.new');
  const expect = v['expect-sha256']?.toLowerCase();
  if (expect && !/^[a-f0-9]{64}$/.test(expect)) throw Error('invalid --expect-sha256');
  if (v.version && !/^\d+\.\d+\.\d+$/.test(v.version)) throw Error('invalid --version');
  if (v.job && (!expect || !/^[a-f0-9]{32}$/.test(v.job))) throw Error('invalid --job or missing --expect-sha256');
  const retries = v.retries ?? '10';
  const interval = v['interval-ms'] ?? (pending ? '30000' : '3000');
  if (![retries, interval].every(n => /^[1-9]\d*$/.test(n) && Number(n) <= day) || (!pending && retries * interval > day)) {
    throw Error('expected positive integer retries and interval within 24 hours');
  }
  return { src: path.resolve(src), target: path.resolve(target), staged, version: v.version ?? null, expect,
    retries: Number(retries), interval: pending ? Math.max(1000, Number(interval)) : Number(interval),
    noWatch: v['no-watch'], id: v.job };
}

function sha256(file) {
  const hash = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(file, 'r');
  try {
    let n;
    while ((n = fs.readSync(fd, buf)) > 0) hash.update(buf.subarray(0, n));
    return hash.digest('hex');
  } finally { fs.closeSync(fd); }
}

// Identity detects replacement (including another build with identical bytes). It never substitutes for SHA-256.
function identity(file) {
  const st = fs.lstatSync(file, { bigint: true, throwIfNoEntry: false });
  if (!st) return null;
  if (!st.isFile()) throw Error('expected a regular file: ' + file);
  return [st.dev, st.ino, st.birthtimeNs, st.ctimeNs, st.mtimeNs, st.size].join(':');
}

function locked(staged, fn) {
  const lock = staged + '.lock';
  const until = Date.now() + 15000;
  for (;;) {
    try { fs.mkdirSync(lock); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (Date.now() >= until) throw Error(`install lock still present: ${lock}; check the active job before manual recovery`);
      sleep(100);
    }
  }
  try { return fn(); } finally { fs.rmdirSync(lock); }
}

const recordPath = id => path.join(work, `install-${id}.json`);
function record(job, mode, error, latest = true) {
  fs.mkdirSync(work, { recursive: true });
  const data = JSON.stringify({ ...job, mode, error, at: new Date().toISOString() }, null, 2);
  const files = [recordPath(job.id)];
  if (latest) files.push(path.join(work, 'last-install.json'));
  for (const file of files) {
    const tmp = file + '.' + crypto.randomUUID();
    fs.writeFileSync(tmp, data, { flag: 'wx' });
    try { fs.renameSync(tmp, file); } finally { fs.rmSync(tmp, { force: true }); }
  }
}

function newJob({ src, target, staged, version }, digest) {
  const job = { id: crypto.randomBytes(16).toString('hex'), src, target, staged, version, sha256: digest,
    original: identity(target), generation: identity(staged) };
  if (!job.generation) throw Error('missing staged file: ' + staged);
  record(job, 'staged');
  return job;
}

function stage(opt) {
  const { src, target, staged, version, expect } = opt;
  if (!identity(src)) throw Error('source not found: ' + src);
  const digest = sha256(src);
  if (expect && digest !== expect) throw Error(`source sha256 ${digest} != expected ${expect}`);
  const tmp = staged + '.' + crypto.randomUUID() + '.exe';
  fs.copyFileSync(src, tmp, fs.constants.COPYFILE_EXCL);
  try {
    if (sha256(tmp) !== digest) throw Error('staged copy does not match the source');
    if (version) {
      const r = spawnSync(tmp, ['--version'], { encoding: 'utf8', timeout: 120000, windowsHide: true });
      const out = (r.stdout || '').trim();
      if (r.error) throw r.error;
      if (r.status !== 0 || out !== 'omp/' + version) throw Error(`source --version = ${JSON.stringify(out)}, want omp/${version}`);
    }
    return locked(staged, () => {
      identity(target); // Reject a directory or link before publishing anything.
      if (opt.noWatch && identity(staged)) throw Error('a staged install already exists; --no-watch will not cancel it');
      fs.renameSync(tmp, staged);
      return newJob(opt, digest);
    });
  } finally { fs.rmSync(tmp, { force: true }); }
}

function resume(opt) {
  const { id, staged, target, expect } = opt;
  if (id) {
    const job = JSON.parse(fs.readFileSync(recordPath(id), 'utf8'));
    if (job.id !== id || job.staged !== staged || job.target !== target || job.sha256 !== expect) throw Error('wrong install job');
    return job;
  }
  // Manual invocation: pin the initial bytes even when no digest was supplied.
  return locked(staged, () => {
    if (!identity(staged)) throw Error('missing staged file: ' + staged);
    const digest = sha256(staged);
    if (expect && digest !== expect) throw Error(`staged sha256 ${digest} != expected ${expect}`);
    return newJob(opt, digest);
  });
}

const busy = e => e.code === 'EBUSY' || e.code === 'ETXTBSY';
function inUse(target) {
  // A Windows sharing violation can be detected without reading or modifying the executable.
  if (process.platform !== 'win32') return false;
  let fd;
  try { fd = fs.openSync(target, 'r+'); } catch (e) {
    if (busy(e)) return true;
    throw e;
  }
  fs.closeSync(fd);
  return false;
}

function attempt(job, mode, onBusy) {
  const { staged, target, generation, original } = job;
  return locked(staged, () => {
    function current() {
      if (identity(staged) !== generation) throw Error('staged file changed or superseded; leaving it untouched');
      if (identity(target) !== original) throw Error('target changed since staging; refusing to overwrite it');
    }
    try { current(); } catch (e) {
      // A stale watcher can close its own active record, never the newer job's or a completed one.
      const saved = JSON.parse(fs.readFileSync(recordPath(job.id), 'utf8'));
      if (['staged', 'replacing', 'deferred'].includes(saved.mode)) record(job, 'aborted', e.message, false);
      throw e;
    }
    let failure = 'failed';
    try {
      if (original && inUse(target)) return onBusy();
      if (original && !job.backup) {
        const backup = target + '.bak-' + job.id;
        fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
        job.backup = backup;
        job.backupSha256 = sha256(backup);
      }
      record(job, 'replacing');
      if (sha256(staged) !== job.sha256) throw Error('staged sha256 mismatch');
      current();
      try { fs.renameSync(staged, target); } catch (e) {
        if (original && (busy(e) || (['EPERM', 'EACCES'].includes(e.code) && inUse(target)))) return onBusy();
        throw e;
      }
      failure = 'installed-unverified';
      if (sha256(target) !== job.sha256) throw Error('target sha256 mismatch after rename');
      failure = 'installed-verified';
      record(job, mode);
      return true;
    } catch (e) {
      try { record(job, failure, e.message); } catch (recordError) {
        throw Error(`${failure}: ${e.message}; unable to record status: ${recordError.message}`);
      }
      if (failure !== 'failed') throw Error(`${failure}: ${target}: ${e.message}`);
      throw e;
    }
  });
}

module.exports = { work, day, options, stage, resume, attempt, record, sleep };
