'use strict';
/* End-to-end test of the adhan under the microphone gate, on the real app.
 * The adhan is triggered by moving the prayer-time offset so it falls due a few seconds
 * after launch (same code path the real prayer time uses).
 *
 * NAEMA_TEST_MODE:
 *   free  - nobody on the mic: the adhan card plays sound
 *   busy  - a call is already on: the adhan card shows with no sound at all
 *   stop  - the adhan starts playing, then a call begins: the sound stops, the card stays
 */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const Prayer = require('./src/prayer.js');

const MODE = process.env.NAEMA_TEST_MODE || 'free';
const micFile = '/tmp/naema-mic-e2e-' + MODE + '-' + Date.now() + '.txt';
fs.writeFileSync(micFile, MODE === 'busy' ? '1' : '0');
process.env.NAEMA_MIC_FILE = micFile;

const ud = '/tmp/naema-ud-mic-' + MODE + '-' + Date.now();
fs.mkdirSync(ud, { recursive: true });
const now = Date.now();
const d = new Date();
const pt = new Prayer.PrayerTimes(); pt.setMethod('EGYPT'); pt.asrFactor = 1;
const base = Prayer.timesMillis(pt, d.getFullYear(), d.getMonth() + 1, d.getDate(), 25.6872, 32.6396);
const offsets = [0, 0, 0, 0, 0, 0];
offsets[Prayer.DHUHR] = Math.round((now + 12000 - base[Prayer.DHUHR]) / 60000);
fs.writeFileSync(ud + '/settings.json', JSON.stringify({
  setupDone: true, masterOn: true, country: 'EG', city: 'الأقصر', lat: 25.6872, lng: 32.6396,
  methodAuto: true, method: 'EGYPT', hanafi: false, leadMinutes: 5,
  prayers: [false, false, false, false, false, false],
  intervalOn: false, adhkarReminders: false, sunnahOn: false, adhanOn: true,
  adhanFajrVoice: 0, offsets
}));
app.setPath('userData', ud);
require('./main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + extra : '')); if (!cond) fails++; };
const popup = () => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('popup.html'));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);

app.whenReady().then(async () => {
  try {
    await sleep(1500);
    // wait for the adhan card (offset puts it ~12s out, the window stays open 2 minutes)
    let pw = null;
    for (let i = 0; i < 40 && !pw; i++) { await sleep(1000); pw = popup(); }
    ok('adhan card appeared', !!pw);
    if (!pw) throw new Error('no adhan card');
    const text = await ev(pw, "document.getElementById('t').textContent");
    ok('adhan card says the prayer time', /حان الآن وقت صلاة/.test(text), text);
    await sleep(800);
    const hasAudio = await ev(pw, "typeof a !== 'undefined' && a !== null");
    if (MODE === 'busy') {
      ok('no sound while the mic is in use', hasAudio === false, 'a=' + hasAudio);
      ok('the card still shows the text', (await ev(pw, "document.getElementById('t').textContent")).length > 5);
    } else {
      ok('sound plays when the mic is free', hasAudio === true, 'a=' + hasAudio);
      if (MODE === 'stop') {
        fs.writeFileSync(micFile, '1');
        let stopped = false;
        for (let i = 0; i < 12 && !stopped; i++) { await sleep(1000); stopped = (await ev(pw, "typeof a !== 'undefined' && a === null")) === true; }
        ok('sound stops when a call starts', stopped);
        ok('the card stays after the sound stops', (await ev(pw, "document.getElementById('t').textContent")).length > 5);
      }
    }
  } catch (e) { ok('run', false, e && e.message); }
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  app.exit(fails ? 1 : 0);
});
