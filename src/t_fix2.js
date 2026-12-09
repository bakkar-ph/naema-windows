const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const ud = '/tmp/naema-ud-fix-' + Date.now();
fs.mkdirSync(ud + '/adhan', { recursive: true });
for (const f of ['fajr_adhan.mp3', 'adhan_prayers.mp3', 'fajr_haram.mp3']) fs.copyFileSync('/tmp/ad/' + f, ud + '/adhan/' + f);
fs.writeFileSync(ud + '/settings.json', JSON.stringify({ setupDone: true, intervalMin: 0, adhanFajrVoice: 0 }));
app.setPath('userData', ud);
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);
app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(3000);
  await ev(w, "document.querySelector('#t-settings').click()"); await sleep(800);
  console.log('INTERVAL INPUT', await ev(w, "[...document.querySelectorAll('#main input[type=number]')][2].value"));
  // user types 0 / empty into interval field -> must show kept value
  console.log('AFTER TYPING 0', await ev(w, "(async()=>{const i=[...document.querySelectorAll('#main input[type=number]')][2]; i.value='0'; i.dispatchEvent(new Event('change')); await new Promise(r=>setTimeout(r,500)); return i.value})()"));
  const btns = "[...document.querySelectorAll('#main button')].filter(b=>b.textContent.startsWith('تجربة أذان'))";
  console.log('BTNS', await ev(w, btns + ".map(b=>b.textContent).join(' | ')"));
  await ev(w, btns + "[0].click()"); await sleep(1500);
  const info = async () => ev(w, "JSON.stringify({src: audio && audio.src.split('/').pop(), t: audio && audio.currentTime, paused: audio && audio.paused, dur: audio && audio.duration, msg: document.querySelector('#main .muted:last-of-type') && ''})");
  console.log('T+1.5s', await info());
  await sleep(3000);
  console.log('T+12.5s (old build cut at 8s)', await info());
  await ev(w, "[...document.querySelectorAll('#main button')].filter(b=>b.textContent==='إيقاف')[0].click()"); await sleep(300);
  console.log('after stop', await info());
  console.log('FILE', fs.statSync(ud + '/settings.json').size, JSON.parse(fs.readFileSync(ud + '/settings.json')).intervalMin);
  app.exit(0);
});
