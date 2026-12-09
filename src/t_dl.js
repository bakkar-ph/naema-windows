const { app, BrowserWindow } = require('electron');
const fs=require('fs'), path=require('path');
const UD='/tmp/naema-ud-dl'; fs.mkdirSync(UD,{recursive:true});
fs.writeFileSync(path.join(UD,'settings.json'), JSON.stringify({setupDone:true,autostart:false,masterOn:false,adhanOn:false,intervalOn:false}));
app.setPath('userData', UD);
require('/tmp/naema-windows/src/main.js');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
  await sleep(2500);
  const w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().includes('index.html'));
  const t0=Date.now();
  const r=await w.webContents.executeJavaScript("api.asrDownload()");
  console.log('download result', JSON.stringify(r), 'ms', Date.now()-t0);
  console.log('status', JSON.stringify(await w.webContents.executeJavaScript("api.asrStatus()")));
  const d=path.join(UD,'voice-whisper');
  if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) console.log(' ', f, fs.statSync(path.join(d,f)).size);
  app.exit(0);
});
