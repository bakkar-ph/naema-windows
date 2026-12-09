const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const ud = '/tmp/naema-ud-b-' + Date.now();
fs.mkdirSync(ud, { recursive: true });
fs.writeFileSync(ud + '/settings.json', JSON.stringify({ setupDone: true }));
app.setPath('userData', ud);
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);

app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(3000);
  await ev(w, "document.querySelector('#t-quran').click()"); await sleep(800);
  const collect = await ev(w, `(async()=>{
    const btns = {};
    for (let p = 1; p <= 604; p++) {
      page(p);
      for (const sh of document.querySelectorAll('.sh')) {
        const b = sh.querySelector('button');
        const n = +(b.dataset.sura || NaN);
        if (Number.isInteger(n) && !btns[n]) btns[n] = b;
      }
    }
    window.__btns = btns;
    return Object.keys(btns).length;
  })()`);
  console.log('COLLECTED', collect);
  await ev(w, "window.__req=[]; window.Audio=function(u){this.src=u;window.__req.push(u);this.play=()=>Promise.resolve();this.pause=()=>{};this.error=null;}; 0");
  const phaseB = await ev(w, `(async()=>{
    const fails = []; let checks = 0; const t0 = Date.now();
    for (const r of D.reciters.chapterReciters) {
      S = await api.setSettings({ reciter: r.id });
      for (let n = 1; n <= 114; n++) {
        const b = window.__btns[n];
        window.__req = [];
        b.classList.remove('playing');
        b.click();
        let got = null;
        for (let k = 0; k < 100 && !got; k++) { await new Promise(r2 => setTimeout(r2, 5)); got = window.__req[0]; }
        checks++;
        const want = r.pattern.replace('{NNN}', String(n).padStart(3, '0'));
        if (got !== want) fails.push(r.id + '/' + n + ' → ' + (got || '(لا شيء)'));
        stopSurah();
        b.classList.remove('playing'); b.textContent = '▶ استماع';
      }
    }
    return JSON.stringify({ reciters: D.reciters.chapterReciters.length, checks, failCount: fails.length, fails: fails.slice(0, 30), ms: Date.now() - t0 });
  })()`);
  console.log('PHASE B:', phaseB);
  app.exit(0);
});
