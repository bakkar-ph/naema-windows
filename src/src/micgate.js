'use strict';
/* Mute the adhan and the periodic dhikr while another app is on the microphone:
 * a phone call, a video call, or any recorder. His request, Dec 18 2026, matching the
 * Android app (v103).
 *
 * Windows keeps a per-app record of microphone use in the CapabilityAccessManager
 * ConsentStore. For each app: LastUsedTimeStart is set when it starts capturing and
 * LastUsedTimeStop stays 0 while it is still capturing, then becomes a timestamp when it
 * stops. `reg query ... /s` prints that tree as plain text, so the parsing below is
 * testable off Windows; only the query itself is Windows-only.
 *
 * Fail-safe: if the probe cannot run or errors, the state does not change, so the adhan
 * is never muted on a guess. Our own process (voice recitation) is ignored.
 */
const { execFile } = require('child_process');
const fs = require('fs');

const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
const SELF = 'naema';

function isZero(v) { return /^(0x)?0+$/i.test(String(v == null ? '0' : v)); }

function parseRegQuery(text) {
  const out = [];
  if (!text) return out;
  let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const t = raw.trim();
    if (!t) continue;
    if (/^HKEY_/i.test(t)) { cur = { key: t, start: '0', stop: '0' }; out.push(cur); continue; }
    const m = /^(LastUsedTimeStart|LastUsedTimeStop)\s+REG_[A-Z_]+\s+(\S+)/i.exec(t);
    if (!m || !cur) continue;
    if (m[1].toLowerCase() === 'lastusedtimestart') cur.start = m[2];
    else cur.stop = m[2];
  }
  return out;
}

// true when at least one app other than us is capturing right now
function busyFromRegQuery(text) {
  return parseRegQuery(text).some((r) => !isZero(r.start) && isZero(r.stop) && r.key.toLowerCase().indexOf(SELF) < 0);
}

let busyNow = false;
let inFlight = false;
let lastPoll = 0;
const listeners = [];

function emit() { for (const fn of listeners) { try { fn(busyNow); } catch (e) { /* a listener must never break the gate */ } } }
function setBusy(v) { v = !!v; if (v === busyNow) return; busyNow = v; emit(); }

function probe(cb) {
  // test hooks: a file that says whether the mic is in use, or a captured `reg query` output
  if (process.env.NAEMA_MIC_FILE) {
    try { const t = fs.readFileSync(process.env.NAEMA_MIC_FILE, 'utf8').trim(); return cb(t === '1'); } catch (e) { return cb(null); }
  }
  if (process.env.NAEMA_MIC_REG) {
    try { return cb(busyFromRegQuery(fs.readFileSync(process.env.NAEMA_MIC_REG, 'utf8'))); } catch (e) { return cb(null); }
  }
  if (process.platform !== 'win32') return cb(false);
  execFile('reg.exe', ['query', REG_KEY, '/s'], { windowsHide: true, timeout: 5000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
    if (err && !stdout) return cb(null); // unknown: keep the last answer instead of guessing
    return cb(busyFromRegQuery(stdout));
  });
}

// urgent = something could be playing or is about to play, so look every 2s instead of every 20s
function poll(now, urgent) {
  const t = now || Date.now();
  if (inFlight || t - lastPoll < (urgent ? 2000 : 20000)) return;
  lastPoll = t;
  inFlight = true;
  probe((v) => { inFlight = false; if (v !== null) setBusy(v); });
}

function start() { lastPoll = 0; poll(Date.now(), true); }
function busy() { return busyNow; }
function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
function status() { return { busy: busyNow, inFlight: inFlight }; }

module.exports = { start, poll, busy, onChange, status, setBusy, parseRegQuery, busyFromRegQuery };
