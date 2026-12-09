const { app, BrowserWindow } = require('electron');
const fs = require('fs');
app.setPath('userData', '/tmp/naema-ud-t-' + Date.now());
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js);
app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(2500);
  await ev(w, "document.querySelector('#start') && document.querySelector('#start').click()"); await sleep(800);
  await ev(w, "document.querySelector('#t-settings').click()"); await sleep(800);
  console.log('INPUTS', JSON.stringify(await ev(w, "[...document.querySelectorAll('#main input[type=number]')].map(i=>({v:i.value,w:i.getBoundingClientRect().width,min:i.min,max:i.max}))")));
  await ev(w, "[...document.querySelectorAll('#main input[type=number]')][3].scrollIntoView()"); await sleep(300);
  const img = await w.webContents.capturePage(); fs.writeFileSync('/tmp/t_set.png', img.toPNG());
  app.exit(0);
});
