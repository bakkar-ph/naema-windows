'use strict';
/* Unit tests for the microphone gate (src/micgate.js) - no Electron, no Windows needed.
 * Fixtures are real `reg query ... /s` output shapes for the ConsentStore microphone key. */
const fs = require('fs');
const path = require('path');
let fails = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + extra : '')); if (!cond) fails++; };

const KEY = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
const ACTIVE = [
  KEY,
  '    Value    REG_SZ    Allow',
  '',
  KEY + '\\NonPackaged',
  '    Value    REG_SZ    Allow',
  '',
  KEY + '\\NonPackaged\\C:#Program Files#Zoom#bin#Zoom.exe',
  '    LastUsedTimeStart    REG_QWORD    0x1dc4f0a1b2c3d4e',
  '    LastUsedTimeStop    REG_QWORD    0x0',
  ''
].join('\r\n');

const STOPPED = [
  KEY + '\\NonPackaged\\C:#Program Files#Zoom#bin#Zoom.exe',
  '    LastUsedTimeStart    REG_QWORD    0x1dc4f0a1b2c3d4e',
  '    LastUsedTimeStop    REG_QWORD    0x1dc4f0a1b2c3d9a',
  ''
].join('\r\n');

const SELF = [
  KEY + '\\NonPackaged\\C:#Users#m#AppData#Local#Programs#Naema#Naema.exe',
  '    LastUsedTimeStart    REG_QWORD    0x1dc4f0a1b2c3d4e',
  '    LastUsedTimeStop    REG_QWORD    0x0',
  ''
].join('\r\n');

const PACKAGED = [
  KEY + '\\Microsoft.Teams_8wekyb3d8bbwe',
  '    LastUsedTimeStart    REG_QWORD    0x1dc4f0a1b2c3d4e',
  '    LastUsedTimeStop    REG_QWORD    0x0',
  ''
].join('\r\n');

const NEVER_USED = [
  KEY + '\\NonPackaged\\C:#Program Files#App#app.exe',
  '    LastUsedTimeStart    REG_QWORD    0x0',
  '    LastUsedTimeStop    REG_QWORD    0x0',
  ''
].join('\r\n');

// start the module with a fixture file so it never touches Windows
const fixture = '/tmp/naema-mic-fixture-' + Date.now() + '.txt';
const micFile = '/tmp/naema-mic-flag-' + Date.now() + '.txt';
fs.writeFileSync(fixture, ACTIVE);
process.env.NAEMA_MIC_REG = fixture;
delete process.env.NAEMA_MIC_FILE;
const g = require('./src/micgate.js');

const rows = g.parseRegQuery(ACTIVE);
ok('parser splits the tree into per-app records', rows.length === 3, rows.length);
ok('parser reads the timestamps', rows[2].start === '0x1dc4f0a1b2c3d4e' && rows[2].stop === '0x0', JSON.stringify(rows[2]));
ok('Zoom capturing counts as busy', g.busyFromRegQuery(ACTIVE) === true);
ok('a finished capture is not busy', g.busyFromRegQuery(STOPPED) === false);
ok('our own process is ignored', g.busyFromRegQuery(SELF) === false);
ok('a Store app (Teams) counts as busy', g.busyFromRegQuery(PACKAGED) === true);
ok('never-used entries are not busy', g.busyFromRegQuery(NEVER_USED) === false);
ok('empty output is not busy', g.busyFromRegQuery('') === false && g.busyFromRegQuery(null) === false);

// gate state machine through the file hook
fs.writeFileSync(micFile, '1');
delete process.env.NAEMA_MIC_REG;
process.env.NAEMA_MIC_FILE = micFile;
const seen = [];
g.onChange((b) => seen.push(b));
g.start();
setTimeout(() => {
  ok('busy flag reaches the gate', g.busy() === true, JSON.stringify(g.status()));
  fs.writeFileSync(micFile, '0');
  g.poll(Date.now() + 5000, true);
  setTimeout(() => {
    ok('gate clears when the call ends', g.busy() === false, JSON.stringify(g.status()));
    ok('listeners fire once per change', seen.length === 2 && seen[0] === true && seen[1] === false, JSON.stringify(seen));
    // a missing probe file must not change the answer (fail-safe)
    fs.unlinkSync(micFile);
    g.poll(Date.now() + 60000, true);
    setTimeout(() => {
      ok('a failed probe keeps the last answer', g.busy() === false, JSON.stringify(g.status()));
      console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
      process.exit(fails ? 1 : 0);
    }, 100);
  }, 100);
}, 100);
