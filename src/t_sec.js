const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const ud = '/tmp/naema-ud-sec-' + Date.now();
fs.mkdirSync(ud, { recursive: true });
fs.writeFileSync(ud + '/settings.json', JSON.stringify({ setupDone: true }));
app.setPath('userData', ud);
require('/home/sandbox/winapp/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (w, js) => w.webContents.executeJavaScript(js, true);
let pass = 0, fail = 0;
const chk = (name, cond) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } };
app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  await sleep(3000);
  // picker
  await ev(w, "sessionStorage.removeItem('pp_sec'); sessionStorage.setItem('pp_idx_sunnah','0'); sessionStorage.setItem('pp_idx_masjid','0'); go('postprayer')"); await sleep(400);
  let btns = JSON.parse(await ev(w, "JSON.stringify([...document.querySelectorAll('#main .big')].map(b=>b.textContent))"));
  chk('picker shows both sections', btns.join('|').indexOf('أذكار السنة') > -1 && btns.join('|').indexOf('أدعية مستحبة') > -1);
  // section 1 at current time (isha)
  await ev(w, "[...document.querySelectorAll('#main .big')].find(b=>b.textContent==='أذكار السنة').click()"); await sleep(300);
  let r = JSON.parse(await ev(w, "JSON.stringify({h: document.querySelector('h2').textContent, total: document.querySelectorAll('.muted')[0].textContent, title: document.querySelector('#main .card b').textContent, dhikr: document.querySelector('#main .dhikr').textContent, daleel: (document.querySelector('#main .card .muted')||{}).textContent, cnt: document.querySelector('.n').textContent})"));
  console.log('S1 first:', JSON.stringify(r));
  chk('S1 header', r.h.indexOf('أذكار السنة') > -1);
  chk('S1 15 steps at isha', r.total.indexOf('١٥') > -1);
  chk('S1 first = istighfar short x3', r.title === 'الاستغفار' && r.dhikr === 'أَسْتَغْفِرُ اللَّهَ' && r.cnt.indexOf('٣') > -1);
  chk('S1 daleel shown', r.daleel.indexOf('مسلم') > -1);
  const press = async (n) => { for (let i = 0; i < n; i++) { await ev(w, "document.querySelector('#main .big').click()"); await sleep(45); } };
  await press(3); // istighfar done -> salam
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent, dhikr: document.querySelector('#main .dhikr').textContent, cnt: document.querySelector('.n').textContent})"));
  chk('S1 step2 salam x1', r.title.indexOf('السلام') > -1 && r.cnt.indexOf('/ ١') > -1);
  await press(1); // salam done -> tahlil
  await press(1); // tahlil done -> la mane3
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent, dhikr: document.querySelector('#main .dhikr').textContent})"));
  chk('S1 la-mane3 no leading comma', r.dhikr.indexOf('اللَّهُمَّ لاَ مَانِعَ') === 0);
  await press(1); await press(1); // long tahlil -> subhan
  await press(33); await press(33); await press(33); // 33s
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent})"));
  chk('S1 tamam al-mia after 33s', r.title.indexOf('تمام المائة') > -1);
  await press(1); await press(1); await press(1); // muawwidhat
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent, daleel: (document.querySelector('#main .card .muted')||{}).textContent})"));
  chk('S1 ayat alkursi after muawwidhat', r.title.indexOf('آية الكرسي') > -1 && r.daleel.indexOf('النسائي') > -1);
  await press(1);
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent, cnt: document.querySelector('.n').textContent})"));
  chk('S1 fm10 need=1 at isha', r.title.indexOf('١٠ مرات') > -1 && (r.cnt.indexOf('/ ١') > -1));
  await press(1);
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent})"));
  chk('S1 fajr dua skipped at isha, last is a3inni', r.title.indexOf('أعني') > -1);
  // fajr case
  await ev(w, "S.today=[Date.now()-300000, Date.now()+3600000, Date.now()+7200000, Date.now()+10800000, Date.now()+14400000, Date.now()+18000000]; sessionStorage.setItem('pp_idx_sunnah','13'); postprayerScreen(document.querySelector('#main'))"); await sleep(400);
  r = JSON.parse(await ev(w, "JSON.stringify({total: document.querySelectorAll('.muted')[0].textContent, cnt: document.querySelector('.n').textContent})"));
  chk('S1 fajr: 16 steps + fm10=10', r.total.indexOf('١٦') > -1 && r.cnt.indexOf('١٠') > -1);
  await press(10);
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent})"));
  chk('S1 fajr dua appears after fajr', r.title.indexOf('دعاء بعد الفجر') > -1);
  // back to picker
  await ev(w, "document.querySelector('#main .alt').click()"); await sleep(300);
  btns = JSON.parse(await ev(w, "JSON.stringify([...document.querySelectorAll('#main .big')].map(b=>b.textContent))"));
  chk('back returns to picker', btns.join('|').indexOf('أدعية مستحبة') > -1);
  // section 2: original 30 untouched
  await ev(w, "[...document.querySelectorAll('#main .big')].find(b=>b.textContent==='أدعية مستحبة').click()"); await sleep(300);
  r = JSON.parse(await ev(w, "JSON.stringify({h: document.querySelector('h2').textContent, thin: (document.querySelector('#main > .muted')||{}).textContent, total: document.querySelectorAll('.muted')[1].textContent, title: document.querySelector('#main .card b').textContent, cnt: document.querySelector('.n').textContent})"));
  console.log('S2 first:', JSON.stringify(r));
  chk('S2 header + thin label', r.h.indexOf('أدعية مستحبة') > -1 && r.thin.indexOf('أبو الحجاج') > -1);
  chk('S2 30 steps', r.total.indexOf('٣٠') > -1);
  chk('S2 first = original istighfar x3', r.title === 'الاستغفار' && r.cnt.indexOf('٣') > -1);
  const d2 = JSON.parse(await ev(w, "JSON.stringify(D.postprayer.map(i=>i.n))"));
  chk('S2 data untouched (n seq)', JSON.stringify(d2.slice(0,5)) === '[3,3,1,10,1]' && d2.length === 30);
  await press(3);
  r = JSON.parse(await ev(w, "JSON.stringify({cnt: document.querySelector('.n').textContent})"));
  chk('S2 counter works (item2 ١/٣)', r.cnt.indexOf('١ / ٣') > -1);
  // settings: speed control
  await ev(w, "go('settings')"); await sleep(400);
  const spd = JSON.parse(await ev(w, "JSON.stringify({opts: [...document.querySelectorAll('#playspeed option')].map(o=>o.textContent), sel: document.querySelector('#playspeed').value, note: [...document.querySelectorAll('#main .muted')].map(x=>x.textContent).join('|')})"));
  chk('speed control 4 options default 1.25', spd.opts.join(',') === '1.0x,1.25x,1.5x,1.75x' && spd.sel === '1.25');
  chk('speed note text matches Android', spd.note.indexOf('لا يعدّل ملفات التسجيل') > -1);
  await ev(w, "document.querySelector('#playspeed').value='1.5'; document.querySelector('#playspeed').onchange()"); await sleep(400);
  const v = await ev(w, "S.settings.playSpeed");
  chk('speed persisted 1.5', +v === 1.5);
  const rate = await ev(w, "go('adhkar'); void 0"); await sleep(400);
  // play a dhikr audio button and read playbackRate (offline: play fails but element exists)
  const pr2 = await ev(w, "(() => { const b = document.querySelector('#main button'); return 'ok'; })()");
  console.log('RESULT pass=' + pass + ' fail=' + fail);
  app.exit(fail ? 1 : 0);
});
