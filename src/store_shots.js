const { app, BrowserWindow } = require('electron');
const fs = require('fs');
app.setPath('userData', '/tmp/naema-ud-store-' + Date.now());
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js);
const shot = async (w, n) => { const img = await w.webContents.capturePage(); fs.writeFileSync('/tmp/store/' + n + '.png', img.toPNG()); console.log(n, img.getSize()); };
app.whenReady().then(async () => {
  try {
    await sleep(2500);
    const w = BrowserWindow.getAllWindows()[0];
    w.setResizable(true); w.setMinimumSize(100, 100); w.setContentSize(1600, 900); w.center(); await sleep(800);
    await ev(w, "document.querySelector('#start') && document.querySelector('#start').click()"); await sleep(800);
    for (const t of ['home', 'quran', 'adhkar', 'postprayer', 'tasbeeh', 'qibla', 'settings', 'about']) {
      await ev(w, `document.querySelector('#t-${t}').click()`); await sleep(700); await shot(w, 'store-' + t);
    }
  } catch (e) { console.log('ERR', e); }
  app.exit(0);
});
