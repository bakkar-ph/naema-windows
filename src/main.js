'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, Notification, powerMonitor, session } = require('electron');
const path = require('path');
const fs = require('fs');
const Prayer = require('./src/prayer.js');
const Audio2 = require('./src/audio.js');
const MicGate = require('./src/micgate.js');
const RECITERS = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'reciters.json'), 'utf8'));

const APP_ID = 'org.naema.app';
app.setAppUserModelId(APP_ID);
if (!app.requestSingleInstanceLock()) { app.quit(); }

const DEFAULTS = {
  setupDone: false, masterOn: true, country: 'EG', city: 'الأقصر', lat: 25.6872, lng: 32.6396,
  methodAuto: true, method: 'EGYPT', hanafi: false, leadMinutes: 5,
  prayers: [true, false, true, true, true, true],   // index = Prayer.* (sunrise has no lock)
  intervalOn: true, intervalMin: 5, intervalFrom: 8, intervalTo: 22, intervalSound: true, intervalAnchor: 0,
  intervalChoice: 0, intervalRotate: false, intervalRotIdx: 0,
  adhkarReminders: true, autostart: true, trayHintShown: false,
  adhanOn: true, adhanFajrVoice: 0, sunnahOn: true, sunnahMin: 10, reciter: 'alafasy', reciterVerse: 0,
  playSpeed: 1.25,
  offsets: [0, 0, 0, 0, 0, 0]
};
let settings = null;
const countries = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'countries.json'), 'utf8'));
const HISN = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'hisn.json'), 'utf8'));
const hisn130 = HISN['130'][10];
const ADHKAR = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'adhkar.json'), 'utf8'));

// ---------------------------------------------------------------- periodic-dhikr rotation
// The Android app's INTERVAL_CHOICES, in the app's own vocalised wording. Each entry takes the
// OpenDua recording whose text matches it (same set the Android rotation draws from); the ones
// with no matching recording are shown as text only, exactly as on Android.
const INTERVAL_CHOICES = [
  'سُبْحَانَ اللَّهِ',
  'الْحَمْدُ لِلَّهِ',
  'اللَّهُ أَكْبَرُ',
  'لَا إِلَهَ إِلَّا اللَّهُ',
  'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
  'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ',
  'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
  'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
  'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ'
];
function normAr(s) {
  return String(s)
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0629/g, '\u0647').replace(/\u0649/g, '\u064A')
    .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
    .replace(/[^\u0621-\u063A\u0641-\u064A]/g, '').trim();
}
const ROTATION = (() => {
  const audio = new Map();
  for (const k of Object.keys(HISN)) {
    for (const it of HISN[k]) {
      if (!it || !it.u) continue;
      const n = normAr(it.t);
      if (n && !audio.has(n)) audio.set(n, it);
    }
  }
  return INTERVAL_CHOICES.map((t) => {
    const hit = audio.get(normAr(t));
    return { text: t, url: hit ? hit.u : null, secs: hit ? (hit.s || 0) : 0 };
  });
})();
function pickIntervalDhikr() {
  const list = ROTATION;
  if (!list.length) return { text: hisn130.t, url: hisn130.u, secs: hisn130.s || 0 };
  if (settings.intervalRotate) {
    const n = list.length;
    const i = ((settings.intervalRotIdx | 0) % n + n) % n;
    settings.intervalRotIdx = (i + 1) % n;
    saveSettings();
    return list[i];
  }
  const i = Math.max(0, Math.min(list.length - 1, settings.intervalChoice | 0));
  return list[i];
}

function settingsPath() { return path.join(app.getPath('userData'), 'settings.json'); }
function loadSettings() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch (e) { /* first run or unreadable file */ }
  settings = Object.assign({}, DEFAULTS, s);
  if (!Array.isArray(settings.prayers) || settings.prayers.length !== 6) settings.prayers = DEFAULTS.prayers.slice();
  if (!(+settings.intervalMin >= 1)) settings.intervalMin = DEFAULTS.intervalMin;
  if (!(+settings.leadMinutes >= 1)) settings.leadMinutes = DEFAULTS.leadMinutes;
  if (!(+settings.sunnahMin >= 1)) settings.sunnahMin = DEFAULTS.sunnahMin;
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(settingsPath()), { recursive: true }); fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 1)); } catch (e) { /* ignore */ }
}
function effectiveMethod() { return settings.methodAuto ? Prayer.methodFor(countries, settings.country) : settings.method; }
function timesFor(offsetDays) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  const pt = new Prayer.PrayerTimes(); pt.setMethod(effectiveMethod()); pt.asrFactor = settings.hanafi ? 2 : 1;
  const ms = Prayer.timesMillis(pt, d.getFullYear(), d.getMonth() + 1, d.getDate(), settings.lat, settings.lng);
  for (let i = 0; i < 6; i++) ms[i] += (settings.offsets[i] || 0) * 60000;
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), ms };
}
function tzMismatch() {
  const id = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (settings.country === 'EG') return !(id === 'Africa/Cairo' || id === 'Egypt');
  const dev = -new Date().getTimezoneOffset() / 60;
  return Math.abs(Math.round(settings.lng / 15) - dev) > 2;
}
function applyAutostart() {
  try { app.setLoginItemSettings({ openAtLogin: !!settings.autostart, args: ['--hidden'] }); } catch (e) { /* ignore */ }
}

// ------------------------------------------------------------------ windows
let mainWin = null, tray = null, quitting = false;
const iconPath = path.join(__dirname, 'build', 'icon.png');

function createMain(show) {
  if (mainWin && !mainWin.isDestroyed()) { if (show) { mainWin.show(); mainWin.focus(); } return mainWin; }
  mainWin = new BrowserWindow({
    width: 1000, height: 760, minWidth: 720, minHeight: 560, show: !!show, title: 'نعمه', backgroundColor: '#E6F2F3',
    icon: iconPath, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  mainWin.setMenu(null);
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); mainWin.hide();
    if (!settings.trayHintShown) {
      settings.trayHintShown = true; saveSettings();
      try { new Notification({ title: 'نعمه ما زال يعمل', body: 'التطبيق يعمل في الخلفية ليذكّرك بالصلاة. لإغلاقه تمامًا: انقر بزر الفأرة الأيمن على أيقونته قرب الساعة ثم "خروج".' }).show(); } catch (e2) { /* ignore */ }
    }
  });
  return mainWin;
}

function createTray() {
  let img = nativeImage.createFromPath(iconPath);
  if (!img.isEmpty()) img = img.resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('نعمه');
  const menu = Menu.buildFromTemplate([
    { label: 'فتح نعمه', click: () => createMain(true) },
    { label: 'تجربة شاشة الصلاة', click: () => openLock({ test: true }) },
    { type: 'separator' },
    { label: 'خروج', click: () => { quitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => createMain(true));
}

// ------------------------------------------------------------------ prayer lock (full screen, soft lock)
let lockWins = [], lockState = null, focusTimer = null;
const doneKeys = new Set();      // "YYYY-M-D:idx" the user confirmed
let snoozeUntil = 0;

function lockPayload() {
  const s = lockState; if (!s) return null;
  return { name: Prayer.NAMES_AR[s.idx], adhanAt: s.adhanAt, test: !!s.test };
}
function openLock(opts) {
  if (lockWins.length) return;
  let idx, adhanAt;
  if (opts && opts.test) { idx = Prayer.DHUHR; adhanAt = Date.now() + 60000; }
  else { idx = opts.idx; adhanAt = opts.adhanAt; }
  lockState = { idx, adhanAt, key: opts.key || '', test: !!opts.test, openedAt: Date.now() };
  for (const d of screen.getAllDisplays()) {
    const w = new BrowserWindow({
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      frame: false, fullscreen: true, alwaysOnTop: true, skipTaskbar: true, resizable: false, minimizable: false,
      backgroundColor: '#062f2c', show: false, title: 'نعمه',
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, autoplayPolicy: 'no-user-gesture-required' }
    });
    w.setAlwaysOnTop(true, 'screen-saver');
    w.setMenu(null);
    w.loadFile(path.join(__dirname, 'renderer', 'lock.html'));
    w.once('ready-to-show', () => { w.show(); w.focus(); });
    w.webContents.on('render-process-gone', () => closeLock());   // never trap the user behind a crashed page
    w.on('unresponsive', () => closeLock());
    lockWins.push(w);
  }
  // keep it in front (soft lock only: no keyboard hooks, the user can always postpone or close)
  focusTimer = setInterval(() => {
    if (!lockWins.length) return;
    lockWins.forEach((w, i) => { if (!w.isDestroyed()) { w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); if (i === 0) w.focus(); } });
  }, 3000);
}
function closeLock() {
  if (focusTimer) { clearInterval(focusTimer); focusTimer = null; }
  const ws = lockWins; lockWins = []; lockState = null;
  ws.forEach((w) => { try { if (!w.isDestroyed()) w.destroy(); } catch (e) { /* ignore */ } });
}

// ------------------------------------------------------------------ dhikr popup (bottom-right card)
let popupWin = null, popupTimer = null;
function showPopup(payload) {
  if (popupWin && !popupWin.isDestroyed()) { popupWin.destroy(); }
  const wa = screen.getPrimaryDisplay().workArea, W = 420, H = 230;
  popupWin = new BrowserWindow({
    x: wa.x + wa.width - W - 16, y: wa.y + wa.height - H - 16, width: W, height: H, frame: false, alwaysOnTop: true, skipTaskbar: true,
    resizable: false, minimizable: false, maximizable: false, focusable: true, show: false, backgroundColor: '#0B4F4A', title: 'نعمه',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  popupWin.setMenu(null);
  popupWin.loadFile(path.join(__dirname, 'renderer', 'popup.html'));
  popupWin.once('ready-to-show', () => popupWin.showInactive());
  popupWin.webContents.on('did-finish-load', () => popupWin.webContents.send('popup:data', payload));
  clearTimeout(popupTimer);
  popupTimer = setTimeout(() => { if (popupWin && !popupWin.isDestroyed()) popupWin.destroy(); }, payload && payload.keep ? 6 * 60000 : 45000);
}

// ------------------------------------------------------------------ scheduler
let nextIntervalAt = 0;
function inWindow(ms) {
  const d = new Date(ms), h = d.getHours() + d.getMinutes() / 60, f = settings.intervalFrom, t = settings.intervalTo;
  return f === t || (f < t ? (h >= f && h < t) : (h >= f || h < t));
}
function computeNextInterval() {
  if (!settings.masterOn || !settings.intervalOn) return 0;
  const step = Math.max(1, settings.intervalMin) * 60000, now = Date.now();
  if (!settings.intervalAnchor) { settings.intervalAnchor = now; saveSettings(); }
  let t = settings.intervalAnchor + (Math.floor((now - settings.intervalAnchor) / step) + 1) * step;
  for (let k = 0; k < (24 * 60) / Math.max(1, settings.intervalMin) + 2; k++, t += step) if (inWindow(t)) return t;
  return 0;
}
// a call, a video call or a recorder has the microphone: keep the text, drop the sound
function micUrgent(now, day) {
  if (popupWin || lockWins.length) return true;                       // something may be playing right now
  if (settings.intervalOn && nextIntervalAt && nextIntervalAt - now < 120000) return true;
  if (settings.adhanOn && day) {
    for (const i of [Prayer.FAJR, Prayer.DHUHR, Prayer.ASR, Prayer.MAGHRIB, Prayer.ISHA]) {
      if (day.ms[i] - now < 180000 && day.ms[i] - now > -120000) return true;
    }
  }
  return false;
}
function stopAlertAudio() {
  if (popupWin && !popupWin.isDestroyed()) { try { popupWin.webContents.send('audio:stop'); } catch (e) { /* ignore */ } }
  lockWins.forEach((w) => { try { if (!w.isDestroyed()) w.webContents.send('audio:stop'); } catch (e) { /* ignore */ } });
}
const notified = new Set();
function tick() {
  const now = Date.now();
  if (!settings.masterOn) { if (lockWins.length && !(lockState && lockState.test)) closeLock(); return; }
  // lock auto-close: 60 minutes after it opened (as on Android) or 60 min after the adhan
  if (lockWins.length && lockState && now - lockState.openedAt > 60 * 60000) closeLock();
  const days = [timesFor(0), timesFor(1)];
  MicGate.poll(now, micUrgent(now, days[0]));
  const micBusy = MicGate.busy();   // a call, a video call, or another app recording from the mic
  if (!lockWins.length && now >= snoozeUntil) {
    outer: for (const day of days) {
      for (const idx of [Prayer.FAJR, Prayer.DHUHR, Prayer.ASR, Prayer.MAGHRIB, Prayer.ISHA]) {
        if (!settings.prayers[idx]) continue;
        const adhan = day.ms[idx], key = `${day.y}-${day.m}-${day.d}:${idx}`;
        const showAt = adhan - settings.leadMinutes * 60000;
        if (now >= showAt && now < adhan + 60 * 60000 && !doneKeys.has(key)) { openLock({ idx, adhanAt: adhan, key }); break outer; }
      }
    }
  }
  // adhan sound at the exact prayer time: plays through the open lock screen, or in a small card when
  // this prayer's lock is disabled. Local recording once downloaded; the bundled CC0 file is the fallback.
  if (settings.adhanOn) {
    for (const day of days) {
      for (const idx of [Prayer.FAJR, Prayer.DHUHR, Prayer.ASR, Prayer.MAGHRIB, Prayer.ISHA]) {
        const adhan = day.ms[idx], key = `${day.y}-${day.m}-${day.d}:a${idx}`;
        if (now >= adhan && now < adhan + 2 * 60000 && !notified.has(key)) {
          notified.add(key);
          const name = idx === Prayer.FAJR ? (settings.adhanFajrVoice === 1 ? Audio2.HARAM : Audio2.FAJR) : Audio2.OTHER;
          const local = Audio2.adhanPath(name);
          const src = local ? require('url').pathToFileURL(local).toString() : null;
          const lockOpen = lockWins.length && lockState && lockState.idx === idx;
          if (lockOpen) { if (!micBusy) lockWins.forEach((w) => { try { w.webContents.send('adhan:play', { src }); } catch (e) {} }); }
          else showPopup({ text: 'حان الآن وقت صلاة ' + Prayer.NAMES_AR[idx], url: micBusy ? null : (src || 'adhan_fallback.ogg'), keep: true });
        }
      }
    }
  }
  // sunnah rawatib reminder before the adhan (per Jami` at-Tirmidhi 415)
  if (settings.sunnahOn) {
    const RAWATIB = { 0: 'ركعتان قبل الفجر', 2: '٤ ركعات قبل الظهر وركعتان بعدها', 4: 'ركعتان بعد المغرب', 5: 'ركعتان بعد العشاء' };
    for (const day of days) {
      for (const idx of [Prayer.FAJR, Prayer.DHUHR, Prayer.MAGHRIB, Prayer.ISHA]) {
        const at = day.ms[idx] - settings.sunnahMin * 60000, key = `${day.y}-${day.m}-${day.d}:s${idx}`;
        if (now >= at && now < at + 60000 && !notified.has(key)) {
          notified.add(key);
          try { const n = new Notification({ title: 'السنن الراتبة', body: 'قبل أذان ' + Prayer.NAMES_AR[idx] + ' بـ' + settings.sunnahMin + ' دقيقة. ' + RAWATIB[idx] + ' (رواه الترمذي، حديث ٤١٥).' }); n.show(); } catch (e) { /* ignore */ }
        }
      }
    }
  }
  // morning / evening adhkar reminders: 20 minutes after Fajr and Asr
  if (settings.adhkarReminders) {
    for (const day of days) for (const [idx, label] of [[Prayer.FAJR, 'أذكار الصباح'], [Prayer.ASR, 'أذكار المساء']]) {
      const at = day.ms[idx] + 20 * 60000, key = `${day.y}-${day.m}-${day.d}:n${idx}`;
      if (now >= at && now < at + 10 * 60000 && !notified.has(key)) {
        notified.add(key);
        try { const n = new Notification({ title: label, body: 'حان وقت ' + label + '. اضغط لفتح الأذكار.' }); n.on('click', () => { createMain(true); if (mainWin) mainWin.webContents.send('nav', 'adhkar'); }); n.show(); } catch (e) { /* ignore */ }
      }
    }
  }
  // periodic dhikr
  if (settings.intervalOn) {
    if (!nextIntervalAt) nextIntervalAt = computeNextInterval();
    if (nextIntervalAt && now >= nextIntervalAt) {
      if (!lockWins.length && now - nextIntervalAt < 120000 && inWindow(now)) {
        const d = pickIntervalDhikr();
        showPopup({ text: d.text, url: (settings.intervalSound && !micBusy) ? d.url : null, speed: settings.playSpeed });
      }
      nextIntervalAt = computeNextInterval();
    }
  }
}

// ------------------------------------------------------------------ IPC
function stateSnapshot() {
  const now = Date.now(), t0 = timesFor(0), t1 = timesFor(1);
  const names = [Prayer.FAJR, Prayer.DHUHR, Prayer.ASR, Prayer.MAGHRIB, Prayer.ISHA]; // next-prayer countdown: sunrise is not a prayer
  let next = -1, nextAt = 0;
  for (const i of names) if (t0.ms[i] > now) { next = i; nextAt = t0.ms[i]; break; }
  if (next < 0) { next = Prayer.FAJR; nextAt = t1.ms[Prayer.FAJR]; }
  const d = new Date();
  return { settings, effectiveMethod: effectiveMethod(), today: t0.ms, tomorrow: t1.ms, next, nextAt, tzMismatch: tzMismatch(),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone, hijri: Prayer.hijriText(Prayer.hijriFromGregorian(d.getFullYear(), d.getMonth() + 1, d.getDate())) };
}
ipcMain.handle('state', () => stateSnapshot());
ipcMain.handle('settings:set', (e, patch) => {
  const allowed = Object.keys(DEFAULTS);
  for (const k of Object.keys(patch || {})) if (allowed.includes(k)) settings[k] = patch[k];
  settings.leadMinutes = Math.max(1, Math.min(60, Math.round(+settings.leadMinutes || 5)));
  settings.intervalMin = Math.max(1, Math.min(1440, Math.round(+settings.intervalMin || 5)));
  if (patch && ('intervalOn' in patch || 'intervalMin' in patch || 'intervalFrom' in patch || 'intervalTo' in patch)) { settings.intervalAnchor = Date.now(); nextIntervalAt = 0; }
  if ('autostart' in patch) applyAutostart();
  settings.sunnahMin = Math.max(1, Math.min(60, Math.round(+settings.sunnahMin || 10)));
  settings.intervalFrom = Math.max(0, Math.min(23, Math.round(+settings.intervalFrom || 0)));
  settings.intervalTo = Math.max(0, Math.min(24, Math.round(Number.isFinite(+settings.intervalTo) ? +settings.intervalTo : 22)));
  settings.adhanFajrVoice = settings.adhanFajrVoice === 1 ? 1 : 0;
  settings.playSpeed = [1, 1.25, 1.5, 1.75].indexOf(+settings.playSpeed) >= 0 ? +settings.playSpeed : DEFAULTS.playSpeed;
  settings.intervalChoice = Math.max(0, Math.min(ROTATION.length - 1, Math.round(+settings.intervalChoice || 0)));
  settings.intervalRotIdx = Math.max(0, Math.round(+settings.intervalRotIdx || 0)) % Math.max(1, ROTATION.length);
  if (!Array.isArray(settings.offsets) || settings.offsets.length !== 6) settings.offsets = DEFAULTS.offsets.slice();
  settings.offsets = settings.offsets.map((v) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(-240, Math.min(240, n)) : 0; });
  if ('adhanFajrVoice' in patch || 'adhanOn' in patch) Audio2.adhanEnsure(settings.adhanFajrVoice);
  saveSettings();
  return stateSnapshot();
});
ipcMain.handle('countries', () => countries);
ipcMain.handle('lock:payload', () => lockPayload());
ipcMain.on('lock:done', () => {
  if (lockState && lockState.key) doneKeys.add(lockState.key);
  const wasTest = !!(lockState && lockState.test);
  closeLock();
  if (!wasTest) {
    try { const n = new Notification({ title: 'أذكار بعد الصلاة', body: 'الاستغفار والتسبيح ٣٣ والدعاء — اضغط لفتحها.' }); n.on('click', () => { createMain(true); if (mainWin) mainWin.webContents.send('nav', 'postprayer'); }); n.show(); } catch (e) { /* ignore */ }
  }
});
ipcMain.on('lock:snooze', () => { snoozeUntil = Date.now() + 5 * 60000; closeLock(); });
ipcMain.on('lock:close', () => closeLock());
ipcMain.on('popup:close', () => { if (popupWin && !popupWin.isDestroyed()) popupWin.destroy(); });
ipcMain.on('app:test-lock', () => openLock({ test: true }));
ipcMain.on('app:test-popup', () => {
  const d = pickIntervalDhikr();
  showPopup({ text: d.text, url: settings.intervalSound ? d.url : null, speed: settings.playSpeed });
});
ipcMain.handle('dhikr:choices', () => ROTATION.map((d, i) => ({ i, text: d.text, url: d.url, secs: d.secs })));
ipcMain.on('dhikr:preview', () => {
  const d = pickIntervalDhikr();
  showPopup({ text: d.text, url: settings.intervalSound ? d.url : null, speed: settings.playSpeed });
});
ipcMain.on('app:quit', () => { quitting = true; app.quit(); });
ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, loginItem: app.getLoginItemSettings().openAtLogin }));

// ------------------------------------------------------------------ audio / adhan / downloads
ipcMain.handle('adhan:testSrc', (e, kind) => {
  const haram = settings.adhanFajrVoice === 1;
  const name = kind === 'fajr' ? (haram ? Audio2.HARAM : Audio2.FAJR) : Audio2.OTHER;
  const label = kind === 'fajr' ? (haram ? 'أذان الفجر بصوت الشيخ علي ملا' : 'أذان الفجر بصوت مشاري راشد العفاسي') : 'أذان باقي الصلوات بصوت عمر هشام العربي';
  const local = Audio2.adhanPath(name);
  if (!local) { Audio2.adhanEnsure(settings.adhanFajrVoice); return { src: null, label }; }
  return { src: require('url').pathToFileURL(local).toString(), label };
});
ipcMain.handle('adhan:status', () => Object.assign({ ready: Audio2.adhanAllReady(settings.adhanFajrVoice), fajrReady: Audio2.adhanReady(Audio2.FAJR), otherReady: Audio2.adhanReady(Audio2.OTHER), haramReady: Audio2.adhanReady(Audio2.HARAM) }, Audio2.adhanStatus));
ipcMain.handle('audio:downloaded', (e, id) => ({ surahs: Audio2.downloadedSurahs(String(id)), bytes: Audio2.diskUsage(String(id)), queued: Audio2.queueLength() }));
ipcMain.handle('audio:file', (e, id, sura) => Audio2.localFileUrl(String(id), sura | 0));
ipcMain.handle('audio:dl', (e, id, sura) => {
  const r = RECITERS.chapterReciters.find((x) => x.id === id); if (!r) return false;
  Audio2.queueDownload(r, Math.max(1, Math.min(114, sura | 0))); return true;
});
ipcMain.handle('audio:dlAll', (e, id) => {
  const r = RECITERS.chapterReciters.find((x) => x.id === id); if (!r) return false;
  for (let s = 1; s <= 114; s++) Audio2.queueDownload(r, s); return true;
});
ipcMain.handle('audio:cancel', (e, id) => { Audio2.cancelDownloads(String(id)); return true; });
ipcMain.handle('audio:rm', (e, id, sura) => {
  const r = RECITERS.chapterReciters.find((x) => x.id === id); if (!r) return false;
  if (sura) Audio2.removeSurah(r, Math.max(1, Math.min(114, sura | 0))); else Audio2.removeReciter(r);
  return true;
});

// ------------------------------------------------------------------ الحفظ والتسميع: on-device speech recognition
// Same model and same pinned hashes as the Android app (whisper-base-ar-quran, Apache 2.0), run by
// sherpa-onnx on this machine. Downloaded once, verified by SHA-256, deletable from the app.
const https = require('https');
const crypto = require('crypto');
const ASR_BASE = 'https://huggingface.co/rifartboy/mutqin-asr/resolve/44f2827425e257cf39447be31c26d91f715edcdb/models/quran-base/';
const ASR_FILES = [
  { name: 'encoder.int8.onnx', bytes: 29104812, sha: '1720b8f229f6838c62c09668380d2c97e23daa37a526ff5ebfd49245eac366bd' },
  { name: 'decoder.int8.onnx', bytes: 130659024, sha: '1b19292bee6eb2bd1514aa80793b580303b2868f8596ccf1bce79c46f3128c2b' },
  { name: 'tokens.txt', bytes: 866987, sha: 'febeed8e568f92d9ca984580bc2e6b605b867dc5ba4486f9646de381b44a8226' }
];
let asrState = { downloading: false, percent: 0, status: '', error: '' };
let asrEngine = null, asrEngineErr = '';
function asrDir() { return path.join(app.getPath('userData'), 'voice-whisper'); }
function asrReady() {
  try {
    if (!fs.existsSync(path.join(asrDir(), '.ok'))) return false;
    return ASR_FILES.every((f) => { try { return fs.statSync(path.join(asrDir(), f.name)).size === f.bytes; } catch (e) { return false; } });
  } catch (e) { return false; }
}
function asrSend() {
  if (mainWin && !mainWin.isDestroyed()) { try { mainWin.webContents.send('asr:progress', Object.assign({}, asrState)); } catch (e) { /* ignore */ } }
}
function httpsGet(url, redirects, cb) {
  https.get(url, { headers: { 'User-Agent': 'Naema', Accept: '*/*' } }, (res) => {
    const code = res.statusCode || 0;
    if ([301, 302, 303, 307, 308].includes(code) && res.headers.location && redirects > 0) {
      res.resume();
      let next;
      try { next = new URL(res.headers.location, url).toString(); } catch (e) { return cb(e); }
      return httpsGet(next, redirects - 1, cb);
    }
    if (code !== 200) { res.resume(); return cb(new Error('HTTP ' + code)); }
    return cb(null, res);
  }).on('error', (e) => cb(e));
}
function asrDownloadFile(url, dest, sha, onBytes) {
  return new Promise((resolve, reject) => {
    httpsGet(url, 6, (err, res) => {
      if (err) return reject(err);
      const part = dest + '.part';
      const hash = crypto.createHash('sha256');
      const out = fs.createWriteStream(part);
      let done = false;
      const fail = (e) => { if (done) return; done = true; try { out.destroy(); } catch (x) { /* ignore */ } try { fs.unlinkSync(part); } catch (x) { /* ignore */ } reject(e); };
      res.on('data', (chunk) => { hash.update(chunk); onBytes(chunk.length); });
      res.on('error', fail);
      res.pipe(out);
      out.on('error', fail);
      out.on('finish', () => {
        if (done) return;
        done = true;
        const got = hash.digest('hex');
        if (got !== sha) {
          console.log('[asr] hash mismatch', path.basename(dest), 'got', got, 'want', sha, 'bytes', fs.existsSync(part) ? fs.statSync(part).size : -1);
          try { fs.unlinkSync(part); } catch (x) { /* ignore */ }
          return reject(new Error('بصمة الملف لا تطابق المتوقع'));
        }
        try { fs.renameSync(part, dest); } catch (x) { return reject(x); }
        return resolve();
      });
    });
  });
}
async function asrDownloadAll() {
  if (asrState.downloading) return { ok: false, error: 'busy' };
  asrState = { downloading: true, percent: 0, status: 'جارٍ التنزيل', error: '' };
  asrSend();
  const dir = asrDir();
  try {
    fs.mkdirSync(dir, { recursive: true });
    try { fs.unlinkSync(path.join(dir, '.ok')); } catch (e) { /* ignore */ }
    const total = ASR_FILES.reduce((a, f) => a + f.bytes, 0);
    let got = 0;
    for (const f of ASR_FILES) {
      await asrDownloadFile(ASR_BASE + f.name, path.join(dir, f.name), f.sha, (n) => {
        got += n;
        const pct = Math.min(100, Math.floor((got * 100) / total));
        if (pct !== asrState.percent) { asrState.percent = pct; asrSend(); }
      });
    }
    fs.writeFileSync(path.join(dir, '.ok'), new Date().toISOString());
    asrState = { downloading: false, percent: 100, status: '', error: '' };
    asrSend();
    return { ok: true };
  } catch (e) {
    console.log('[asr] download failed', e && e.message ? e.message : e);
    asrState = { downloading: false, percent: 0, status: '', error: 'تعذّر تنزيل النموذج: ' + (e && e.message ? e.message : '') };
    asrSend();
    return { ok: false, error: asrState.error };
  }
}
function asrGetEngine() {
  if (asrEngine) return asrEngine;
  if (asrEngineErr) throw new Error(asrEngineErr);
  let sherpa;
  try { sherpa = require('sherpa-onnx-node'); } catch (e) { asrEngineErr = String(e && e.message ? e.message : e); throw e; }
  const d = asrDir();
  asrEngine = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      whisper: { encoder: path.join(d, 'encoder.int8.onnx'), decoder: path.join(d, 'decoder.int8.onnx'), language: 'ar', task: 'transcribe', tailPaddings: -1 },
      tokens: path.join(d, 'tokens.txt'), numThreads: 2, provider: 'cpu', debug: 0, modelType: 'whisper'
    }
  });
  return asrEngine;
}
ipcMain.handle('asr:status', () => ({ ready: asrReady(), downloading: asrState.downloading, percent: asrState.percent, error: asrState.error }));
ipcMain.handle('asr:download', () => asrDownloadAll());
ipcMain.handle('asr:delete', () => {
  try {
    asrEngine = null; asrEngineErr = '';
    const dir = asrDir();
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) { try { fs.unlinkSync(path.join(dir, f)); } catch (e) { /* ignore */ } }
    asrState = { downloading: false, percent: 0, status: '', error: '' };
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('asr:recognize', (e, samples) => {
  try {
    if (!asrReady()) return { ok: false, error: 'model' };
    const arr = samples instanceof Float32Array ? samples : new Float32Array(samples);
    if (arr.length <= 1600) return { ok: true, text: '' };
    const rec = asrGetEngine();
    const stream = rec.createStream();
    try { stream.setOption('max_tokens_per_second', '20'); } catch (x) { /* older builds */ }
    stream.acceptWaveform({ sampleRate: 16000, samples: arr });
    rec.decode(stream);
    const res = rec.getResult(stream);
    return { ok: true, text: (res && res.text) || '' };
  } catch (err) {
    return { ok: false, error: 'engine', message: String(err && err.message ? err.message : err) };
  }
});

// ------------------------------------------------------------------ lifecycle
app.on('second-instance', () => createMain(true));
app.whenReady().then(() => {
  loadSettings();
  Audio2.init(app.getPath('userData'), (kind, payload) => {
    if (mainWin && !mainWin.isDestroyed()) { try { mainWin.webContents.send('audio:progress', { kind, payload }); } catch (e) {} }
  });
  MicGate.start();
  MicGate.onChange((b) => { if (b) stopAlertAudio(); });
  Audio2.adhanEnsure(settings.adhanFajrVoice);
  Audio2.syncDueInBackground(RECITERS.chapterReciters);
  try {
    // the microphone is used only while the user is reciting (الحفظ والتسميع), never in the background
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media'));
    session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media');
  } catch (e) { /* ignore */ }
  const hidden = process.argv.includes('--hidden') || (app.getLoginItemSettings().wasOpenedAtLogin === true);
  if (!settings.setupDone) { /* first run: the setup screen decides autostart */ }
  else applyAutostart();
  createTray();
  createMain(!hidden || !settings.setupDone);
  setInterval(tick, 1000);
  try { powerMonitor.on('resume', () => { nextIntervalAt = 0; tick(); }); } catch (e) { /* ignore */ }
});
app.on('window-all-closed', () => { /* keep running in the tray */ });
app.on('before-quit', () => { quitting = true; });
