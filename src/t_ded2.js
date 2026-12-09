const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const ud = '/tmp/naema-ud-ded-' + Date.now();
fs.mkdirSync(ud, { recursive: true });
fs.writeFileSync(ud + '/settings.json', JSON.stringify({ setupDone: true }));
app.setPath('userData', ud);
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);
app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(3000);
  await ev(w, "document.querySelector('#t-home').click()"); await sleep(700);
  const F = await ev(w, "JSON.stringify({ded: (document.querySelector('.hero .ded')||{innerText:'(none)'}).innerText, all: [...document.querySelectorAll('.ded-all')].map(x=>x.textContent)})");
  console.log('DED:', F);
  const img = await w.webContents.capturePage();
  fs.writeFileSync('/tmp/t_ded2.png', img.toPNG());
  app.exit(0);
});
