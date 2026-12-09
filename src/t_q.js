const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const ud = '/tmp/naema-ud-q-' + Date.now(); fs.mkdirSync(ud, { recursive: true });
fs.writeFileSync(ud + '/settings.json', JSON.stringify({ setupDone: true }));
app.setPath('userData', ud);
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);
app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(3000);
  await ev(w, "document.querySelector('#t-quran').click()"); await sleep(600);
  await ev(w, "window.__req=[]; const of=api.audioFile; 0; window.Audio=function(u){this.src=u;window.__req.push(u);this.play=()=>Promise.resolve();this.pause=()=>{};}; 0");
  for (const n of [1, 2, 77, 603, 604]) {
    const r = await ev(w, `(async()=>{page(${n}); await new Promise(r=>setTimeout(r,200)); const sh=[...document.querySelectorAll('.sh')].map(x=>x.firstChild.textContent.trim()); const txt=document.querySelector('.mushaf').textContent.slice(0,40); window.__req=[]; const bs=[...document.querySelectorAll('.sh button')]; for(const b of bs){ b.click(); await new Promise(r=>setTimeout(r,100)); b.classList.remove('playing'); } return JSON.stringify({sh, txt, playedSuras: window.__req, pageLabel: [...document.querySelectorAll('b')].map(b=>b.textContent).find(t=>t.startsWith('صفحة'))})})()`);
    console.log('PAGE', n, r);
  }
  app.exit(0);
});
