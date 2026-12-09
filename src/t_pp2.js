const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const ud = '/tmp/naema-ud-pp2-' + Date.now();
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
  // Case A: now (1am Cairo) -> last prayer = isha
  await ev(w, "sessionStorage.setItem('pp_idx','0'); go('postprayer')"); await sleep(400);
  let r = JSON.parse(await ev(w, "JSON.stringify({total: document.querySelectorAll('.muted')[0].textContent, title: document.querySelector('#main .card b').textContent, dhikr: document.querySelector('#main .dhikr').textContent, cnt: document.querySelector('.n').textContent})"));
  console.log('A start:', JSON.stringify(r));
  chk('A: first step is الاستغفار', r.title === 'الاستغفار');
  chk('A: istighfar x3', r.cnt.indexOf('٣') > -1);
  chk('A: total steps 35 (fajr-only hidden)', r.total.indexOf('٣٥') > -1);
  // walk to fm10 step (index 15): press through steps 0..14 needs
  const needs = await ev(w, "JSON.stringify(D.postprayer.map(it=>it.n||1))");
  const press = async (n) => { for (let i = 0; i < n; i++) { await ev(w, "document.querySelector('#main .big').click()"); await sleep(50); } };
  await press(3); // item0 done
  await press(1); // item1 done
  await press(1); // item2
  await press(1); // item3
  await press(1); await press(1); await press(1); // 4,5,6
  await press(33); await press(33); await press(33); // 7,8,9
  await press(1); // 10 tamam
  await press(1); await press(1); await press(1); // muawwidhat
  await press(1); // ayat alkursi
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent, cnt: document.querySelector('.n').textContent, step: document.querySelectorAll('.muted')[0].textContent})"));
  console.log('A at fm10:', JSON.stringify(r));
  chk('A: fm10 step title', r.title.indexOf('١٠ مرات') > -1);
  chk('A: fm10 need=1 after isha', r.cnt.indexOf('/ ١') > -1 || r.cnt.indexOf('/١') > -1);
  await press(1); // advance past fm10
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent})"));
  chk('A: fajr dua skipped, next is اللهم أعني', r.title.indexOf('أعني') > -1);
  // Case B: fake lastP = fajr
  await ev(w, "S.today=[Date.now()-300000, Date.now()+3600000, Date.now()+7200000, Date.now()+10800000, Date.now()+14400000, Date.now()+18000000]; sessionStorage.setItem('pp_idx','15'); go('postprayer')"); await sleep(400);
  r = JSON.parse(await ev(w, "JSON.stringify({total: document.querySelectorAll('.muted')[0].textContent, title: document.querySelector('#main .card b').textContent, cnt: document.querySelector('.n').textContent})"));
  console.log('B at idx15:', JSON.stringify(r));
  chk('B: fm10 need=10 after fajr', r.cnt.indexOf('١٠') > -1);
  chk('B: total steps 36 (fajr dua visible)', r.total.indexOf('٣٦') > -1);
  await press(10);
  r = JSON.parse(await ev(w, "JSON.stringify({title: document.querySelector('#main .card b').textContent, dhikr: document.querySelector('#main .dhikr').textContent})"));
  chk('B: fajr dua shows after fajr', r.title.indexOf('دعاء بعد الفجر') > -1);
  chk('B: fajr dua text', r.dhikr.indexOf('عِلْماً نافِعاً') > -1);
  // Case C: fake lastP = maghrib (idx 4)
  await ev(w, "S.today=[Date.now()-43200000, Date.now()-39600000, Date.now()-36000000, Date.now()-32400000, Date.now()-600000, Date.now()+3600000]; sessionStorage.setItem('pp_idx','15'); go('postprayer')"); await sleep(400);
  r = JSON.parse(await ev(w, "JSON.stringify({cnt: document.querySelector('.n').textContent, total: document.querySelectorAll('.muted')[0].textContent})"));
  console.log('C at idx15:', JSON.stringify(r));
  chk('C: fm10 need=10 after maghrib', r.cnt.indexOf('١٠') > -1);
  chk('C: fajr dua hidden after maghrib (35 steps)', r.total.indexOf('٣٥') > -1);
  // Case D: dhuhr -> fm10 need=1
  await ev(w, "S.today=[Date.now()-28800000, Date.now()-25200000, Date.now()-600000, Date.now()+3600000, Date.now()+7200000, Date.now()+10800000]; sessionStorage.setItem('pp_idx','15'); go('postprayer')"); await sleep(400);
  r = JSON.parse(await ev(w, "JSON.stringify({cnt: document.querySelector('.n').textContent})"));
  chk('D: fm10 need=1 after dhuhr', r.cnt.indexOf('/ ١') > -1 || r.cnt.indexOf('/١') > -1);
  console.log('RESULT pass=' + pass + ' fail=' + fail);
  app.exit(fail ? 1 : 0);
});
