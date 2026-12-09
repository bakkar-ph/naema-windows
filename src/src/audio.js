'use strict';
/* Audio, adhan files and offline chapter downloads for Naema on Windows.
 * Port of the Android AdhanFiles.java, AudioCache/DownloadService and ReciterSync:
 * adhan recordings download once and are verified against the owner's SHA-256;
 * chapter recitations follow the Quran Foundation Content Sync feed (via the relay,
 * which signs the calls server-side) because the developer terms require synced copies. */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

const UA = 'Mozilla/5.0 (Windows) Naema/0.2';
const RELAY = 'https://naema-audio.mohamedsayed11112222.workers.dev';
const KEY = '804715ee08df3004ee676f29a6518fd3cf8ca03a058c4fde';

const BASE = 'https://github.com/bakkar-ph/naema-app/releases/download/v3.84/';
const BASE_HARAM = 'https://github.com/bakkar-ph/naema-app/releases/download/v3.87/'; // do not delete that page
const ADHAN = {
  'fajr_adhan.mp3':    { size: 9402435,  sha: 'fbfd48234fe17902291b257afe3092a761da851319277072d350316f039e5739', url: BASE + 'fajr_adhan.mp3' },
  'adhan_prayers.mp3': { size: 7164714,  sha: 'a0cc2f571fadb99311de7d5194e222ef5c46e07ebc1aad9d57b136b8d1b1b36a', url: BASE + 'adhan_prayers.mp3' },
  'fajr_haram.mp3':    { size: 10179196, sha: '7be32b53de513087370aa5ec864ce9aa0e959ef9edb1a525857d97094b73c34a', url: BASE_HARAM + 'fajr_haram.mp3' }
};
const FAJR = 'fajr_adhan.mp3', OTHER = 'adhan_prayers.mp3', HARAM = 'fajr_haram.mp3';
const DUE_MS = 6 * 24 * 3600 * 1000; // sync at least weekly (we use 6 days), same as Android

let UD = null;                 // userData path
let emit = () => {};           // progress/events forwarder, set by main.js
function init(userData, emitter) { UD = userData; emit = emitter || emit; }

const adhanDir = () => path.join(UD, 'adhan');
const quranDir = (id) => path.join(UD, 'quran', id);
const n3 = (n) => String(n).padStart(3, '0');

// ------------------------------------------------------------------ net helpers
function getStream(url, headers, redirects, cb) {
  https.get(url, { headers: Object.assign({ 'User-Agent': UA }, headers || {}) }, (res) => {
    if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (redirects || 0) < 5) {
      res.resume();
      return getStream(new URL(res.headers.location, url).toString(), headers, (redirects || 0) + 1, cb);
    }
    cb(null, res);
  }).on('error', (e) => cb(e));
}
function getJson(url, headers) {
  return new Promise((resolve) => {
    getStream(url, headers, 0, (e, res) => {
      if (e || res.statusCode !== 200) { if (res) res.resume(); return resolve(null); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e2) { resolve(null); } });
      res.on('error', () => resolve(null));
    });
  });
}
function download(url, dest, expectedSize, expectedSha, onPct) {
  return new Promise((resolve) => {
    const tmp = dest + '.part';
    getStream(url, {}, 0, (e, res) => {
      if (e || res.statusCode !== 200) { if (res) res.resume(); return resolve(false); }
      const hash = expectedSha ? crypto.createHash('sha256') : null;
      let done = 0;
      let out;
      try { out = fs.createWriteStream(tmp); } catch (e2) { res.resume(); return resolve(false); }
      res.on('data', (c) => { done += c.length; if (hash) hash.update(c); if (expectedSize && onPct) onPct(Math.floor(done * 100 / expectedSize)); });
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          try {
            if (expectedSize && fs.statSync(tmp).size !== expectedSize) { fs.unlinkSync(tmp); return resolve(false); }
            if (hash && hash.digest('hex') !== expectedSha) { fs.unlinkSync(tmp); return resolve(false); }
            if (fs.existsSync(dest)) fs.unlinkSync(dest);
            fs.renameSync(tmp, dest);
            resolve(true);
          } catch (e2) { resolve(false); }
        });
      });
      res.on('error', () => { try { out.close(); fs.unlinkSync(tmp); } catch (e2) {} resolve(false); });
    });
  });
}

// ------------------------------------------------------------------ adhan
const adhanStatus = { percent: -1, status: '', running: false };
function adhanFile(name) { return path.join(adhanDir(), name); }
function adhanReady(name) { try { return fs.statSync(adhanFile(name)).size === ADHAN[name].size; } catch (e) { return false; } }
function adhanAllReady(voice) { return adhanReady(FAJR) && adhanReady(OTHER) && (voice !== 1 || adhanReady(HARAM)); }
function adhanPath(name) { return adhanReady(name) ? adhanFile(name) : null; }
async function adhanEnsure(voice) {
  if (adhanAllReady(voice) || adhanStatus.running) return;
  adhanStatus.running = true;
  try {
    for (let attempt = 1; attempt <= 5; attempt++) {
      if (adhanAllReady(voice)) break;
      adhanStatus.status = attempt === 1 ? 'جارٍ تنزيل صوت الأذان' : 'إعادة محاولة تنزيل الأذان';
      adhanStatus.percent = 0; emit('adhan', adhanStatus);
      fs.mkdirSync(adhanDir(), { recursive: true });
      let ok = true;
      for (const name of (voice === 1 ? [FAJR, OTHER, HARAM] : [FAJR, OTHER])) {
        if (adhanReady(name)) continue;
        ok = await download(ADHAN[name].url, adhanFile(name), ADHAN[name].size, ADHAN[name].sha,
          (p) => { adhanStatus.percent = p; emit('adhan', adhanStatus); });
        if (!ok) break;
      }
      if (ok && adhanAllReady(voice)) break;
      await new Promise((r) => setTimeout(r, Math.min(20000 * attempt, 90000)));
    }
  } finally {
    adhanStatus.running = false;
    adhanStatus.percent = -1;
    adhanStatus.status = adhanAllReady(voice) ? '' : 'تعذّر تنزيل صوت الأذان، وسيُعاد تلقائيًا';
    emit('adhan', adhanStatus);
  }
}

// ------------------------------------------------------------------ sync state (ReciterSync port)
function syncPath() { return path.join(UD, 'reciter_sync.json'); }
function syncLoad() { try { return JSON.parse(fs.readFileSync(syncPath(), 'utf8')); } catch (e) { return {}; } }
function syncSave(s) { try { fs.writeFileSync(syncPath(), JSON.stringify(s)); } catch (e) {} }
function synced(rec) { return rec.syncId >= 0; }
function sourceUrl(rec, sura) {
  const s = syncLoad();
  return s[rec.id + '.u.' + sura] || rec.pattern.replace('{NNN}', n3(sura));
}
async function performSync(rec) {
  if (!synced(rec)) return true;
  const s = syncLoad();
  let token = s[rec.id + '.token'] || null;
  let res = await getJson(RELAY + '/sync?r=' + rec.syncId + (token ? '&token=' + encodeURIComponent(token) : ''), { 'x-naema-key': KEY });
  if (res === null && token) { res = await getJson(RELAY + '/sync?r=' + rec.syncId, { 'x-naema-key': KEY }); token = null; }
  if (res === null) return false;
  try {
    const muts = res.mutations || [];
    let snapshotNeeded = !token;
    for (const m of muts) {
      const type = m.type || '';
      if (type === 'RESOURCE_DELETE') { deleteAllFiles(rec); syncClear(rec.id); return true; }
      if (type === 'RESOURCE_CREATE' || type === 'RESOURCE_INVALIDATE') { snapshotNeeded = true; }
      else if (type === 'ROW_CREATE' || type === 'ROW_UPDATE') {
        const d = m.data;
        if (d && d.chapter_id && d.audio_url) {
          const ch = d.chapter_id, nu = d.audio_url, old = s[rec.id + '.u.' + ch];
          s[rec.id + '.rid.' + ch] = d.id || -1;
          if (nu !== old) { s[rec.id + '.u.' + ch] = nu; syncSave(s); redownloadIfCached(rec, ch, nu); }
        }
      } else if (type === 'ROW_DELETE') {
        const ch = chapterOf(s, rec, m);
        if (ch > 0) {
          delete s[rec.id + '.u.' + ch]; delete s[rec.id + '.rid.' + ch]; syncSave(s);
          rm(qFile(rec, ch));
        }
      }
    }
    if (snapshotNeeded) {
      const snap = await getJson(RELAY + '/snapshot?r=' + rec.syncId + '&slim=1', { 'x-naema-key': KEY });
      if (!snap) return false;
      for (const r of (snap.records || [])) {
        const ch = r.chapter_id, nu = r.audio_url, old = s[rec.id + '.u.' + ch];
        s[rec.id + '.rid.' + ch] = r.id || -1;
        if (nu !== old) { s[rec.id + '.u.' + ch] = nu; redownloadIfCached(rec, ch, nu); }
      }
    }
    if (res.next_sync_token) s[rec.id + '.token'] = res.next_sync_token;
    s[rec.id + '.last'] = Date.now();
    syncSave(s);
    return true;
  } catch (e) { return false; }
}
function chapterOf(s, rec, m) {
  if (m.data && m.data.chapter_id) return m.data.chapter_id | 0;
  let rid = -1;
  const rk = m.record_key || '';
  const colon = rk.lastIndexOf(':');
  if (colon >= 0) rid = parseInt(rk.substring(colon + 1), 10);
  if (!(rid >= 0)) rid = m.source_record_id || -1;
  if (!(rid >= 0)) return 0;
  for (let x = 1; x <= 114; x++) if (s[rec.id + '.rid.' + x] === rid) return x;
  return 0;
}
function rm(f) { try { fs.unlinkSync(f); } catch (e) {} try { fs.unlinkSync(f + '.part'); } catch (e) {} }
function deleteAllFiles(rec) { for (let x = 1; x <= 114; x++) rm(qFile(rec, x)); }
function syncClear(id) { const s = syncLoad(); for (const k of Object.keys(s)) if (k.startsWith(id + '.')) delete s[k]; syncSave(s); }
function redownloadIfCached(rec, sura, source) {
  const f = qFile(rec, sura);
  if (!fs.existsSync(f) && !fs.existsSync(f + '.part')) return;
  rm(f);
  queueDownload(rec, sura, source);
}
async function ensureFresh(rec) {
  if (!synced(rec)) return;
  const s = syncLoad();
  const last = s[rec.id + '.last'] || 0;
  if (!last || Date.now() - last > DUE_MS) await performSync(rec);
}
async function syncDueInBackground(reciters) {
  for (const r of reciters) {
    if (!synced(r)) continue;
    try { if (downloadedSurahs(r.id).length > 0) await ensureFresh(r); } catch (e) {}
  }
}

// ------------------------------------------------------------------ chapter downloads (AudioCache/DownloadService port)
const queue = [];            // [{rec, sura, src}]
let queueRunning = false;
function qFile(rec, sura) { return path.join(quranDir(rec.id), n3(sura) + '.mp3'); }
function qFileById(id, sura) { return path.join(quranDir(id), n3(sura) + '.mp3'); }
function isDownloaded(id, sura) { try { return fs.statSync(qFileById(id, sura)).size > 0; } catch (e) { return false; } }
function downloadedSurahs(id) {
  try {
    return fs.readdirSync(quranDir(id)).filter((f) => /^\d{3}\.mp3$/.test(f)).map((f) => parseInt(f, 10)).sort((a, b) => a - b);
  } catch (e) { return []; }
}
function localFileUrl(id, sura) {
  return isDownloaded(id, sura) ? pathToFileURL(qFileById(id, sura)).toString() : null;
}
function queueDownload(rec, sura, src) {
  if (isDownloaded(rec.id, sura)) return;
  if (queue.some((q) => q.rec.id === rec.id && q.sura === sura)) return;
  queue.push({ rec, sura, src: src || null });
  runQueue();
}
async function runQueue() {
  if (queueRunning) return;
  queueRunning = true;
  while (queue.length) {
    const { rec, sura, src } = queue.shift();
    emit('dl', { id: rec.id, sura, pct: 0, state: 'start' });
    try { fs.mkdirSync(quranDir(rec.id), { recursive: true }); } catch (e) {}
    if (synced(rec)) await ensureFresh(rec);
    const url = src || sourceUrl(rec, sura);
    const ok = await download(url, qFile(rec, sura), 0, null, (p) => emit('dl', { id: rec.id, sura, pct: p, state: 'progress' }));
    emit('dl', { id: rec.id, sura, pct: ok ? 100 : -1, state: ok ? 'done' : 'error' });
  }
  queueRunning = false;
  emit('dl', { state: 'idle' });
}
function cancelDownloads(id) {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].rec.id === id) queue.splice(i, 1);
}
function removeSurah(rec, sura) { rm(qFile(rec, sura)); }
function removeReciter(rec) { deleteAllFiles(rec); syncClear(rec.id); }
function diskUsage(id) {
  let total = 0;
  for (const s of downloadedSurahs(id)) { try { total += fs.statSync(qFileById(id, s)).size; } catch (e) {} }
  return total;
}

module.exports = {
  init, ADHAN, FAJR, OTHER, HARAM,
  adhanStatus, adhanReady, adhanAllReady, adhanEnsure, adhanPath,
  queueDownload, cancelDownloads, isDownloaded, downloadedSurahs, localFileUrl,
  removeSurah, removeReciter, diskUsage, sourceUrl, performSync, ensureFresh, syncDueInBackground,
  queueLength: () => queue.length
};
