const { app, BrowserWindow } = require('electron');
const fs = require('fs'); const path = require('path');
const UD = '/tmp/naema-ud-dbg'; fs.mkdirSync(UD, { recursive: true });
fs.writeFileSync(path.join(UD,'settings.json'), JSON.stringify({setupDone:true, autostart:false}));
app.setPath('userData', UD);
require('/tmp/naema-windows/src/main.js');
app.whenReady().then(async () => {
  await new Promise(r=>setTimeout(r,2500));
  const w = BrowserWindow.getAllWindows()[0];
  w.webContents.on('console-message', (e,l,m,line,src)=>{ console.log('CONSOLE', l, m, src||'', line||''); });
  await new Promise(r=>setTimeout(r,800));
  console.log('URL', w.webContents.getURL());
  console.log('NAV', await w.webContents.executeJavaScript("(document.querySelector('#nav')||{}).innerHTML || 'NO NAV'"));
  console.log('BODY', (await w.webContents.executeJavaScript("document.body.innerText")).slice(0,300));
  console.log('SCRIPTS', await w.webContents.executeJavaScript("[...document.scripts].map(s=>s.src).join(' | ')"));
  console.log('HAS hzStopAll', await w.webContents.executeJavaScript("typeof hzStopAll"));
  app.exit(0);
});
