const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
app.setPath('userData', '/tmp/naema-ud-' + Date.now());
require('./main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wins = () => BrowserWindow.getAllWindows();
const shot = async (w, name) => { const img = await w.webContents.capturePage(); fs.writeFileSync('/tmp/shots/' + name + '.png', img.toPNG()); };
const ev = (w, js) => w.webContents.executeJavaScript(js);
app.whenReady().then(async () => {
  try {
    await sleep(2500);
    const w = wins()[0];
    w.webContents.on('console-message', (e, l, m) => { if (l >= 2) console.log('RENDERER ERR', m); });
    await shot(w, '01-setup');
    console.log('setup visible:', await ev(w, "!!document.querySelector('#start')"));
    await ev(w, "document.querySelector('#start').click()"); await sleep(600);
    console.log('after start tab:', await ev(w, "document.querySelector('nav .on').textContent"));
    for (const t of ['home', 'quran', 'adhkar', 'postprayer', 'madhahib', 'tasbeeh', 'qibla', 'settings', 'about']) { await ev(w, `document.querySelector('#t-${t}').click()`); await sleep(600); await shot(w, '02-' + t); }
    // post-prayer counter: click through first step
    await ev(w, "document.querySelector('#t-postprayer').click()"); await sleep(400);
    await ev(w, "var b=document.querySelector('button.big'); if(b) b.click()"); await sleep(300); await shot(w, '04b-postprayer-step');
    // morning adhkar list
    await ev(w, "document.querySelector('#t-adhkar').click()"); await sleep(400);
    await ev(w, "var bs=[...document.querySelectorAll('#main button')].filter(x=>x.textContent.includes('الصباح')); if(bs[0]) bs[0].click()"); await sleep(400); await shot(w, '04c-morning');
    console.log('morning dhikr count:', await ev(w, "document.querySelectorAll('#main .card .dhikr').length"));
    // dua screen reached from the adhkar tab
    await ev(w, "document.querySelector('#t-adhkar').click()"); await sleep(300);
    await ev(w, "var bs=[...document.querySelectorAll('#main button')].filter(x=>x.textContent.includes('دعاء جميل')); if(bs[0]) bs[0].click()"); await sleep(500); await shot(w, '04e-dua');
    console.log('dua audio:', await ev(w, "var a=document.querySelector('#main audio'); a ? a.src : 'MISSING'"));
    // settings: new adhan/sunnah cards exist
    await ev(w, "document.querySelector('#t-settings').click()"); await sleep(500); await shot(w, '04d-settings');
    console.log('fajr radios:', await ev(w, "document.querySelectorAll('input[name=fajrvoice]').length"));
    await ev(w, "document.querySelector('#t-quran').click()"); await sleep(300);
    await ev(w, "document.querySelector('#pgin').value=2;document.querySelector('#pgin').nextSibling.click()"); await sleep(600); await shot(w, '03-page2');
    await ev(w, "document.querySelector('.ay').click()"); await sleep(300); await shot(w, '03b-tafsir');
    await ev(w, "document.querySelector('#t-adhkar').click()"); await sleep(300);
    await ev(w, "document.querySelectorAll('.list a')[0].click()"); await sleep(400); await shot(w, '04-hisn');
    // lock
    ipcMain.emit('app:test-lock'); 
    await ev(w, "api.testLock()"); await sleep(2500);
    const lw = wins().filter((x) => x !== w && x.webContents.getURL().includes('lock.html'));
    console.log('lock windows:', lw.length, 'fullscreen:', lw[0] && lw[0].isFullScreen(), 'ontop:', lw[0] && lw[0].isAlwaysOnTop());
    if (lw[0]) { await shot(lw[0], '05-lock'); console.log('lock text:', await ev(lw[0], "document.querySelector('#h').textContent+' | '+document.querySelector('#cd').textContent")); await ev(lw[0], "document.querySelector('#sn').click()"); await sleep(800); console.log('lock windows after snooze:', wins().filter((x) => x.webContents.getURL().includes('lock.html')).length); }
    await ev(w, "api.testPopup()"); await sleep(2000);
    const pw = wins().filter((x) => x.webContents.getURL().includes('popup.html'));
    console.log('popup windows:', pw.length); if (pw[0]) { await shot(pw[0], '06-popup'); await ev(pw[0], "document.getElementById('x').click()"); await sleep(500); console.log('popup after close:', wins().filter((x) => x.webContents.getURL().includes('popup.html')).length); }
    console.log('settings file:', fs.existsSync(app.getPath('userData') + '/settings.json'));
  } catch (e) { console.log('TEST FAIL', e); }
  app.exit(0);
});
