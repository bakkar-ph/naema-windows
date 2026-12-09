const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const ud = '/tmp/naema-ud-full-' + Date.now();
fs.mkdirSync(ud + '/adhan', { recursive: true });
for (const f of ['fajr_adhan.mp3', 'adhan_prayers.mp3', 'fajr_haram.mp3']) fs.copyFileSync('/tmp/ad/' + f, ud + '/adhan/' + f);
fs.writeFileSync(ud + '/settings.json', JSON.stringify({ setupDone: true }));
app.setPath('userData', ud);
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);

app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(3000);

  // ---------- Phase A: every sura heading button bound to its own sura ----------
  await ev(w, "document.querySelector('#t-quran').click()"); await sleep(800);
  const phaseA = await ev(w, `(async()=>{
    const btns = {}; const errs = [];
    for (let p = 1; p <= 604; p++) {
      page(p);
      for (const sh of document.querySelectorAll('.sh')) {
        const b = sh.querySelector('button');
        const name = sh.firstChild.textContent.trim().replace(/^سورة\\s*/, '');
        const n = +(b.dataset.sura || NaN);
        if (!Number.isInteger(n)) { errs.push('صفحة ' + p + ': زر بدون رقم'); continue; }
        const expect = D.suras[n - 1] && D.suras[n - 1].name;
        if (expect !== name) errs.push('صفحة ' + p + ': الزر رقم ' + n + ' لكن العنوان ' + name);
        if (btns[n]) errs.push('تكرار رقم ' + n); else btns[n] = b;
      }
    }
    for (let n = 1; n <= 114; n++) if (!btns[n]) errs.push('لا زر للسورة ' + n);
    window.__btns = btns;
    return JSON.stringify({ count: Object.keys(btns).length, errs });
  })()`);
  console.log('PHASE A (binding):', phaseA);

  // ---------- Phase B: 114 suras x every reciter, exact URL match ----------
  await ev(w, "window.__req=[]; window.__OrigAudio=window.Audio; window.Audio=function(u){this.src=u;window.__req.push(u);this.play=()=>Promise.resolve();this.pause=()=>{};this.error=null;}; window.__of=api.audioFile; api.audioFile=async()=>null; 0");
  const phaseB = await ev(w, `(async()=>{
    const fails = []; let checks = 0; const t0 = Date.now();
    for (const r of D.reciters.chapterReciters) {
      S = await api.setSettings({ reciter: r.id });
      for (let n = 1; n <= 114; n++) {
        const b = window.__btns[n];
        window.__req = [];
        b.click();
        await new Promise(r2 => setTimeout(r2, 0));
        checks++;
        const got = window.__req[0] || '(لا شيء)';
        const want = r.pattern.replace('{NNN}', String(n).padStart(3, '0'));
        if (got !== want) fails.push(r.id + '/' + n + ' → ' + got);
        stopSurah();
      }
    }
    return JSON.stringify({ reciters: D.reciters.chapterReciters.length, checks, failCount: fails.length, fails: fails.slice(0, 20), ms: Date.now() - t0 });
  })()`);
  console.log('PHASE B (114 x reciters):', phaseB);

  // ---------- Phase C: error messages say the real cause ----------
  const phaseC = await ev(w, `(async()=>{
    const res = [];
    S = await api.setSettings({ reciter: 'minshawi' });
    window.Audio = function(u){ this.src=u; this.play=()=>Promise.reject(new Error('DEMO-REFUSED')); this.pause=()=>{}; this.error=null; };
    let b = window.__btns[112];
    b.click(); await new Promise(r=>setTimeout(r,80));
    res.push({ case: 'play-rejects', txt: b.textContent });
    stopSurah();
    window.Audio = function(u){ const self=this; self.src=u; self.error={code:4}; self.play=()=>{ setTimeout(()=>{ if(self.onerror) self.onerror(); },0); return Promise.resolve(); }; self.pause=()=>{}; };
    b = window.__btns[113];
    b.click(); await new Promise(r=>setTimeout(r,80));
    res.push({ case: 'error-event', txt: b.textContent });
    stopSurah();
    const fb = document.createElement('button');
    playSurah(fb, 115); await new Promise(r=>setTimeout(r,30));
    res.push({ case: 'out-of-range-115', txt: fb.textContent });
    const fb0 = document.createElement('button');
    playSurah(fb0, 0); await new Promise(r=>setTimeout(r,30));
    res.push({ case: 'out-of-range-0', txt: fb0.textContent });
    return JSON.stringify(res);
  })()`);
  console.log('PHASE C (errors):', phaseC);

  // ---------- Phase D: adhan test buttons, correct file per voice, no early cut ----------
  await ev(w, "window.Audio = window.__OrigAudio; api.audioFile = window.__of; 0");
  await ev(w, "document.querySelector('#t-settings').click()"); await sleep(800);
  const adhanInfo = () => ev(w, "JSON.stringify({src: audio && decodeURIComponent(audio.src.split('/').pop()), t: audio && +audio.currentTime.toFixed(1), paused: audio && audio.paused, dur: audio && +((audio.duration||0).toFixed(1))})");
  const clickTestBtn = (idx) => ev(w, `[...document.querySelectorAll('#main button')].filter(b=>b.textContent.startsWith('تجربة أذان'))[${idx}].click()`);
  const clickRadio = (v) => ev(w, `[...document.querySelectorAll('input[name=fajrvoice]')][${v}].click()`);
  const D = {};
  await clickRadio(0); await sleep(500);
  await clickTestBtn(0); await sleep(1500);
  D.voice0_start = JSON.parse(await adhanInfo());
  await sleep(11000);
  D.voice0_after12s = JSON.parse(await adhanInfo());
  await ev(w, "[...document.querySelectorAll('#main button')].filter(b=>b.textContent==='إيقاف')[0].click()"); await sleep(400);
  await clickRadio(1); await sleep(500);
  await clickTestBtn(0); await sleep(1500);
  D.voice1 = JSON.parse(await adhanInfo());
  await ev(w, "[...document.querySelectorAll('#main button')].filter(b=>b.textContent==='إيقاف')[0].click()"); await sleep(400);
  await clickTestBtn(1); await sleep(1500);
  D.other = JSON.parse(await adhanInfo());
  await ev(w, "[...document.querySelectorAll('#main button')].filter(b=>b.textContent==='إيقاف')[0].click()"); await sleep(300);
  console.log('PHASE D (adhan):', JSON.stringify(D));

  // ---------- Phase E: periodic dhikr value chain (shown = saved = executed) ----------
  const E = {};
  await ev(w, "document.querySelector('#t-settings').click()"); await sleep(600);
  E.set7 = await ev(w, `(async()=>{
    const row = [...document.querySelectorAll('#main .row')].find(r=>r.textContent.includes('كل') && r.textContent.includes('دقيقة'));
    const i = row.querySelector('input');
    i.value = '7'; i.dispatchEvent(new Event('change'));
    await new Promise(r=>setTimeout(r,600));
    const st = await api.state();
    return JSON.stringify({ shown: i.value, memory: st.settings.intervalMin });
  })()`);
  E.disk7 = JSON.parse(fs.readFileSync(ud + '/settings.json', 'utf8')).intervalMin;
  E.set0 = await ev(w, `(async()=>{
    const row = [...document.querySelectorAll('#main .row')].find(r=>r.textContent.includes('كل') && r.textContent.includes('دقيقة'));
    const i = row.querySelector('input');
    i.value = '0'; i.dispatchEvent(new Event('change'));
    await new Promise(r=>setTimeout(r,600));
    const st = await api.state();
    return JSON.stringify({ shown: i.value, memory: st.settings.intervalMin });
  })()`);
  E.disk0 = JSON.parse(fs.readFileSync(ud + '/settings.json', 'utf8')).intervalMin;
  // execution: 1-minute interval, full-day window -> popup must fire ~60s after the patch
  const winsBefore = BrowserWindow.getAllWindows().length;
  await ev(w, "api.setSettings({ intervalOn: true, intervalMin: 1, intervalFrom: 0, intervalTo: 24 })");
  let firedText = null;
  for (let k = 0; k < 40 && !firedText; k++) {
    await sleep(2000);
    const wins = BrowserWindow.getAllWindows();
    if (wins.length > winsBefore) {
      for (const pw of wins) {
        if (pw === w) continue;
        try { const t = await ev(pw, "document.body.innerText.trim().slice(0,120)"); if (t && !firedText && !t.includes('الإعدادات')) firedText = t; } catch (e) {}
      }
    }
  }
  E.executionPopup = firedText;
  console.log('PHASE E (interval):', JSON.stringify(E));

  // ---------- Phase F: dedication line on home ----------
  await ev(w, "document.querySelector('#t-home').click()"); await sleep(700);
  const F = await ev(w, `JSON.stringify({
    dedText: (document.querySelector('.card .ded')||{}).innerText,
    dedAll: [...document.querySelectorAll('.ded-all')].map(x=>x.textContent),
    duaStillThere: !!document.querySelector('.card .dhikr'),
    duaStart: (document.querySelector('.card .dhikr')||{textContent:''}).textContent.slice(0,30)
  })`);
  console.log('PHASE F (dedication):', F);
  const img = await w.webContents.capturePage();
  fs.writeFileSync('/tmp/t_ded.png', img.toPNG());
  app.exit(0);
});
