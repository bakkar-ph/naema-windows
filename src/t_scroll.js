'use strict';
/* End-to-end test of "come back to the same place": every screen keeps its scroll
 * position when you return to it, and a screen you have not visited yet opens at the top. */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');

const ud = '/tmp/naema-ud-scroll-' + Date.now();
fs.mkdirSync(ud, { recursive: true });
fs.writeFileSync(ud + '/settings.json', JSON.stringify({
  setupDone: true, masterOn: true, country: 'EG', city: 'الأقصر', lat: 25.6872, lng: 32.6396,
  methodAuto: true, method: 'EGYPT', hanafi: false, leadMinutes: 5,
  prayers: [false, false, false, false, false, false],
  intervalOn: false, adhkarReminders: false, sunnahOn: false, adhanOn: false, offsets: [0, 0, 0, 0, 0, 0]
}));
app.setPath('userData', ud);
require('./main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + extra : '')); if (!cond) fails++; };

app.whenReady().then(async () => {
  const w = BrowserWindow.getAllWindows()[0];
  const ev = (js) => w.webContents.executeJavaScript(js, true);
  const top = () => ev("document.querySelector('#main').scrollTop");
  const scrollTo = async (y) => { await ev("document.querySelector('#main').scrollTop = " + y + "; 1"); await sleep(250); };
  const click = async (js) => { await ev(js); await sleep(600); };
  try {
    await sleep(3000);

    // ---- adhkar tab -> a sub-list -> back
    await click("document.querySelector('#t-adhkar').click()");
    await scrollTo(250);
    const adhkarTop = await top();
    ok('the adhkar tab scrolled', adhkarTop > 200, adhkarTop);
    await click("[...document.querySelectorAll('#main button')].find((b)=>b.textContent.includes('أذكار الصباح')).click()");
    ok('a new sub-list opens at the top', (await top()) === 0, await top());
    await scrollTo(400);
    await click("[...document.querySelectorAll('#main button')].find((b)=>b.textContent.includes('رجوع')).click()");
    const backTop = await top();
    ok('back returns to the tab where you were', Math.abs(backTop - adhkarTop) <= 2, backTop + ' vs ' + adhkarTop);
    await click("[...document.querySelectorAll('#main button')].find((b)=>b.textContent.includes('أذكار الصباح')).click()");
    const againTop = await top();
    ok('the sub-list keeps its own place too', Math.abs(againTop - 400) <= 2, againTop);

    // ---- quran index -> a mushaf page -> back to the index
    await click("document.querySelector('#t-quran').click()");
    await scrollTo(600);
    const quranTop = await top();
    await click("page(5); 1");
    ok('a mushaf page opens at the top', (await top()) === 0, await top());
    await scrollTo(300);
    const pageScroll = await top();
    await click("[...document.querySelectorAll('#main button')].find((b)=>b.textContent === 'الفهرس').click()");
    const idxTop = await top();
    ok('the quran index returns where you were', Math.abs(idxTop - quranTop) <= 2, idxTop + ' vs ' + quranTop);
    await click("page(5); 1");
    ok('the same page returns to the same line', Math.abs((await top()) - pageScroll) <= 2, (await top()) + ' vs ' + pageScroll);
    await click("page(6); 1");
    ok('a different page still starts at the top', (await top()) === 0, await top());

    // ---- a tab you have not scrolled opens at the top
    await click("document.querySelector('#t-about').click()");
    ok('an untouched tab opens at the top', (await top()) === 0, await top());

    // ---- and the app still works normally afterwards
    await click("document.querySelector('#t-home').click()");
    ok('home still renders', (await ev("document.querySelectorAll('#main .times div').length")) === 6);
  } catch (e) { ok('run', false, e && e.message); }
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  app.exit(fails ? 1 : 0);
});
