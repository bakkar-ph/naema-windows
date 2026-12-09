'use strict';
/* End-to-end exercise of الحفظ والتسميع and the dhikr rotation, driven through the real UI.
   Run: xvfb-run -a npx electron t_hifz.js --no-sandbox --use-fake-ui-for-media-stream
        --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=/tmp/v1.wav */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
if (process.env.FAKE_WAV) app.commandLine.appendSwitch('use-file-for-fake-audio-capture', process.env.FAKE_WAV);

const UD = process.env.NAEMA_UD || ('/tmp/naema-ud-' + Date.now());
fs.mkdirSync(UD, { recursive: true });
if (!fs.existsSync(path.join(UD, 'settings.json'))) {
  fs.writeFileSync(path.join(UD, 'settings.json'), JSON.stringify({
    setupDone: true, autostart: false, masterOn: false, adhanOn: false, intervalOn: false,
    sunnahOn: false, adhkarReminders: false
  }));
}
app.setPath('userData', UD);
require('./main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wins = () => BrowserWindow.getAllWindows();
const SHOTS = process.env.SHOT_DIR || '/tmp/shots-hifz';
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0, passes = 0;
function ok(name, cond, extra) {
  if (cond) { passes++; console.log('PASS  ' + name); }
  else { fails++; console.log('FAIL  ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
async function shot(w, name) { try { const img = await w.webContents.capturePage(); fs.writeFileSync(path.join(SHOTS, name + '.png'), img.toPNG()); } catch (e) { console.log('shot failed', name, e.message); } }
const ev = (w, js) => w.webContents.executeJavaScript(js);
const txt = (w, sel) => ev(w, `(document.querySelector(${JSON.stringify(sel)})||{}).textContent||''`);
const click = async (w, sel) => ev(w, `(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return 'MISSING'; e.click(); return 'ok';})()`);
const clickText = async (w, label) => ev(w, `(function(){var b=[...document.querySelectorAll('#main button')].filter(function(x){return x.textContent.trim()===${JSON.stringify(label)};})[0]; if(!b) return 'MISSING'; b.click(); return 'ok';})()`);

app.whenReady().then(async () => {
  try {
    await sleep(2500);
    const w = wins().find((x) => x.webContents.getURL().indexOf('index.html') >= 0) || wins()[0];
    w.webContents.on('console-message', (e, l, m) => { if (l >= 2) console.log('RENDERER', l, m); });
    if (!w) throw new Error('no window');

    // ---------- home -> tab
    await ev(w, "document.querySelector('#t-hifz').click()");
    await sleep(500);
    await shot(w, '01-hifz-home');
    if (process.env.EXPECT_SAVED === '1') {
      await ev(w, "document.querySelector('#t-hifz').click()");
      await sleep(600);
      const homeTxt = await ev(w, "document.body.innerText");
      ok('saved items survive a restart', homeTxt.indexOf('محفوظاتي') >= 0, homeTxt.slice(0, 200));
      ok('saved range survives a restart', homeTxt.indexOf('الآيات ١-١') >= 0);
    }
    ok('tab opens', (await txt(w, '#main h2')) === 'الحفظ والتسميع', await txt(w, '#main h2'));
    ok('sura select has 114', (await ev(w, "document.querySelectorAll('#hz-sura option').length")) === 114);
    ok('mode select has 3 modes', (await ev(w, "document.querySelectorAll('#hz-mode option').length")) === 3);
    ok('reciter select has 12', (await ev(w, "document.querySelectorAll('#hz-rec option').length")) === 12);
    ok('start button present', (await ev(w, "!!document.querySelector('#hz-start')")));

    // ---------- study: pin surah/range so a restored session cannot change the flow
    await ev(w, "var s0=document.querySelector('#hz-sura'); if(s0.value!=='1'){s0.value='1'; s0.onchange();}");
    await sleep(500);
    await ev(w, "var f0=document.querySelector('#hz-from'); f0.value='1'; f0.onchange(); var t0=document.querySelector('#hz-to'); t0.value='7'; t0.onchange();");
    await sleep(500);

    // ---------- study: hide-all mode
    await ev(w, "var s=document.querySelector('#hz-mode'); s.value='2'; s.onchange();");
    await sleep(300);
    await ev(w, "document.querySelector('#hz-start').click()");
    await sleep(400);
    await shot(w, '02-study-hidden');
    const hid1 = await ev(w, "document.querySelectorAll('.hz-hid').length");
    ok('hide-all hides words', hid1 > 0, hid1);
    const words = await ev(w, "document.querySelectorAll('.hz-ayah span').length");
    ok('ayah rendered', words > 0, words);
    await ev(w, "document.querySelector('.hz-hid').click()");
    await sleep(200);
    const hid2 = await ev(w, "document.querySelectorAll('.hz-hid').length");
    ok('tap reveals one word', hid2 === hid1 - 1, { before: hid1, after: hid2 });
    await shot(w, '03-study-revealed-one');

    // ---------- listen / repeat / next
    await ev(w, "document.querySelector('#hz-play').click()");
    await sleep(1200);
    ok('listen starts', (await txt(w, '#hz-play')).indexOf('إيقاف') >= 0, await txt(w, '#hz-play'));
    await shot(w, '04-study-playing');
    await ev(w, "document.querySelector('#hz-play').click()");
    await sleep(300);
    ok('listen stops', (await txt(w, '#hz-play')).indexOf('استمع للآية') >= 0, await txt(w, '#hz-play'));
    await ev(w, "document.querySelector('#hz-rep').click()");
    await sleep(200);
    ok('repeat counter', (await ev(w, "document.body.innerText.match(/التكرار: [^\\n]+/)[0]")).indexOf('١') > 0, await ev(w, "document.body.innerText.match(/التكرار: [^\\n]+/)[0]"));
    await ev(w, "document.querySelector('#hz-showall').click()");
    await sleep(200);
    ok('show all', (await ev(w, "document.querySelectorAll('.hz-hid').length")) === 0);
    await ev(w, "document.querySelector('#hz-hideagain').click()");
    await sleep(200);
    ok('hide again', (await ev(w, "document.querySelectorAll('.hz-hid').length")) > 0);
    await ev(w, "document.querySelector('#hz-next').click()");
    await sleep(300);
    ok('next ayah', (await ev(w, "document.body.innerText.includes('الآية ٢ (٢ من ٧)')")), await ev(w, "document.body.innerText.slice(0,200)"));
    await shot(w, '05-study-next-ayah');
    await ev(w, "document.querySelector('#hz-prev').click()");
    await sleep(200);
    ok('previous ayah', (await ev(w, "document.body.innerText.includes('الآية ١ (١ من ٧)')")));

    // ---------- writing test: whole ayah
    await ev(w, "document.querySelector('#t-hifz').click()");
    await sleep(400);
    await ev(w, "document.querySelector('#hz-type').click()");
    await sleep(400);
    await shot(w, '06-type-home');
    ok('writing home title', (await txt(w, '#main b')) === 'تسميع كتابة', await txt(w, '#main b'));
    await ev(w, "document.querySelector('#ty-start').click()");
    await sleep(400);
    const ayah1 = await ev(w, "hzAyat(1)[0]");
    await ev(w, `document.querySelector('#ty-input').value=${JSON.stringify(ayah1)}; document.querySelector('#ty-check').click();`);
    await sleep(300);
    await shot(w, '07-type-correct');
    ok('correct answer recognised', (await ev(w, "document.querySelector('#ty-out').innerText")).indexOf('ما شاء الله، الآية صحيحة') === 0, await ev(w, "document.querySelector('#ty-out').innerText"));
    await ev(w, `document.querySelector('#ty-input').value=${JSON.stringify('بِسْمِ اللَّهِ الرَّحْمَٰنِ')}; document.querySelector('#ty-check').click();`);
    await sleep(300);
    const partial = await ev(w, "document.querySelector('#ty-out').innerText");
    await shot(w, '08-type-partial');
    ok('partial answer scored', /صحيح [٠-٩]+ من [٠-٩]+ كلمة/.test(partial), partial);
    ok('missing word shown red with the right one in brackets', (await ev(w, "document.querySelectorAll('#ty-out .hz-bad').length")) > 0);
    await ev(w, `document.querySelector('#ty-input').value=${JSON.stringify('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ زِيَادَةٌ')}; document.querySelector('#ty-check').click();`);
    await sleep(300);
    const extra = await ev(w, "document.querySelector('#ty-out').innerText");
    ok('extra word flagged', extra.indexOf('كلمات زائدة') > 0, extra);
    await shot(w, '09-type-extra');
    await ev(w, "document.querySelector('#ty-hint').click()");
    await sleep(200);
    ok('hint shows first word', (await ev(w, "document.querySelector('#ty-out').innerText")).indexOf('أول كلمة') >= 0);
    await ev(w, "document.querySelector('#ty-reveal').click()");
    await sleep(200);
    ok('reveal shows the ayah', (await ev(w, "document.querySelector('#ty-out').innerText")).indexOf('بِسْمِ') >= 0);
    await shot(w, '10-type-reveal');

    // ---------- writing test: missing words
    await clickText(w, 'رجوع');
    await sleep(400);
    await ev(w, "var s=document.querySelector('#ty-mode'); s.value='2'; s.onchange();");
    await sleep(200);
    await ev(w, "document.querySelector('#ty-start').click()");
    await sleep(400);
    await shot(w, '11-type-missing-words');
    const miss = await ev(w, "(function(){var ws=TY.words, out=[]; TY.hide.forEach(function(h,i){ if(h) out.push(ws[i]); }); return out.join(' ');})()");
    ok('missing-words mode has hidden words', miss.length > 0, miss);
    await ev(w, `document.querySelector('#ty-input').value=${JSON.stringify('x')}; document.querySelector('#ty-check').click();`);
    await sleep(300);
    ok('wrong missing words scored', /صحيح ٠ من|صحيح [٠-٩]+ من/.test(await ev(w, "document.querySelector('#ty-out').innerText")), await ev(w, "document.querySelector('#ty-out').innerText"));
    await ev(w, `document.querySelector('#ty-input').value=${JSON.stringify(miss)}; document.querySelector('#ty-check').click();`);
    await sleep(300);
    await shot(w, '12-type-missing-correct');
    ok('right missing words accepted', (await ev(w, "document.querySelector('#ty-out').innerText")).indexOf('ما شاء الله، الآية صحيحة') === 0, await ev(w, "document.querySelector('#ty-out').innerText"));

    // ---------- writing test: next ayah
    await clickText(w, 'رجوع');
    await sleep(400);
    await ev(w, "var s=document.querySelector('#ty-mode'); s.value='1'; s.onchange();");
    await sleep(200);
    await ev(w, "document.querySelector('#ty-start').click()");
    await sleep(400);
    await shot(w, '13-type-next-ayah');
    ok('next-ayah mode shows the previous ayah', (await ev(w, "document.body.innerText")).indexOf('الآية السابقة') >= 0);
    ok('next-ayah mode starts at ayah 2', (await ev(w, "document.body.innerText")).indexOf('الآية ٢ (٢ من ٧)') >= 0);

    // ---------- voice: model download, then all three modes
    await ev(w, "document.querySelector('#t-hifz').click()");
    await sleep(400);
    await ev(w, "document.querySelector('#hz-voice').click()");
    await sleep(700);
    await shot(w, '14-voice-home-nomodel');
    ok('voice home shown', (await ev(w, "document.body.innerText")).indexOf('التسميع الصوتي') >= 0);
    const hasDownload = await ev(w, "!!document.querySelector('#vo-download')");
    const asrSt0 = await ev(w, "api.asrStatus()");
    ok('model state consistent (download offered when missing, ready when present)',
      hasDownload ? true : !!(asrSt0 && asrSt0.ready), { hasDownload, asrSt0 });
    if (hasDownload) {
      await ev(w, "document.querySelector('#vo-download').click()");
      let ready = false;
      for (let i = 0; i < 120; i++) {
        await sleep(1000);
        const st = await ev(w, "api.asrStatus()");
        if (st && st.ready) { ready = true; break; }
        if (st && st.error) { console.log('download error', st.error); break; }
      }
      ok('model downloaded and verified', ready);
      await sleep(500);
      await shot(w, '15-voice-modes');
    }
    ok('three voice modes offered', (await ev(w, "document.querySelectorAll('#vo-mode-0,#vo-mode-1,#vo-mode-2').length")) === 3);

    // silent wird over one ayah, with the fake microphone playing Al-Fatiha 1
    await ev(w, "HZ.from=1; HZ.to=1; hzSavePrefs();");
    await ev(w, "document.querySelector('#vo-mode-2').click()");
    await sleep(600);
    await ev(w, "document.querySelector('#vo-start').click()");
    await sleep(1500);
    await shot(w, '16-voice-listening');
    ok('listening state shown', (await ev(w, "document.body.innerText")).indexOf('أسمعك') >= 0);
    await sleep(5500);
    await ev(w, "document.querySelector('#vo-finish').click()");
    let heard = '';
    for (let i = 0; i < 40; i++) { await sleep(500); heard = await ev(w, "document.body.innerText"); if (heard.indexOf('سمعتُ') >= 0) break; }
    await shot(w, '17-voice-result');
    const scoreLine = (await ev(w, "(document.body.innerText.match(/الكلمات المسموعة:[^\\n]*/)||[''])[0]"));
    ok('voice result produced', scoreLine.length > 0, scoreLine);
    ok('transcript shown', heard.indexOf('سمعتُ') >= 0, heard.slice(0, 300));
    console.log('   voice score line: ' + scoreLine);
    console.log('   transcript: ' + (await ev(w, "(document.body.innerText.match(/سمعتُ:[^\\n]*/)||[''])[0]")));

    // أكمل الآية mode (app recites the opening, then listens)
    await clickText(w, 'رجوع');
    await sleep(600);
    if (await ev(w, "!!document.querySelector('#vo-mode-0')")) {
      await ev(w, "document.querySelector('#vo-mode-0').click()");
      await sleep(600);
      await shot(w, '18-voice-complete-ayah-ready');
      await ev(w, "document.querySelector('#vo-play').click()");
      await sleep(2500);
      await shot(w, '19-voice-complete-ayah-listening');
      const listening = await ev(w, "document.body.innerText.includes('أسمعك') || !!document.querySelector('#vo-finish')");
      ok('complete-the-ayah plays then listens', listening);
      if (listening) {
        await sleep(4000);
        await ev(w, "var b=document.querySelector('#vo-finish'); if(b) b.click();");
        for (let i = 0; i < 40; i++) { await sleep(500); if ((await ev(w, "document.body.innerText")).indexOf('سمعتُ') >= 0) break; }
        await shot(w, '20-voice-complete-ayah-result');
        ok('complete-the-ayah result produced', (await ev(w, "document.body.innerText")).indexOf('الكلمات المسموعة') >= 0);
      }
    }

    // ---------- dhikr rotation
    await ev(w, "document.querySelector('#t-settings').click()");
    await sleep(700);
    await shot(w, '21-settings-dhikr');
    await ev(w, "var c=[...document.querySelectorAll('.card')].find(function(x){return x.textContent.indexOf('ذكر دوري')>=0;}); if(c) c.scrollIntoView({block:'start'});");
    await sleep(500);
    await shot(w, '28-dhikr-card');
    const opts = await ev(w, "document.querySelectorAll('#dhikr-choice option').length");
    ok('dhikr choice list has the nine adhkar', opts === 9, opts);
    const withAudio = await ev(w, "(async function(){var l=await api.dhikrChoices(); return l.filter(x=>x.url).length;})()");
    ok('seven of the nine have a recording', withAudio === 7, withAudio);
    await ev(w, "var c=[...document.querySelectorAll('label.sw input')].find(x=>x.parentElement.textContent.indexOf('كل الأذكار بالتناوب')>=0); c.click();");
    await sleep(600);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      await ev(w, "api.dhikrPreview()");
      await sleep(900);
      const pw = wins().filter((x) => x.webContents.getURL().includes('popup.html')).pop();
      if (pw) seen.push(await ev(pw, "document.getElementById('t').textContent"));
      const pwAll = wins().filter((x) => x.webContents.getURL().includes('popup.html'));
      if (i === 0 && pwAll.length) await shot(pwAll[pwAll.length - 1], '22-dhikr-popup');
      for (const p of pwAll) { try { p.destroy(); } catch (e) { /* ignore */ } }
      await sleep(300);
    }
    ok('rotation shows four different adhkar', new Set(seen).size === 4, seen);
    console.log('   rotation seen: ' + JSON.stringify(seen));
    const rotOn = await ev(w, "(async function(){var s=await api.state(); return s.settings.intervalRotate;})()");
    ok('rotation setting persisted', rotOn === true, rotOn);
    // fixed choice: turn rotation off and pick index 3
    await ev(w, "var c=[...document.querySelectorAll('label.sw input')].find(x=>x.parentElement.textContent.indexOf('كل الأذكار بالتناوب')>=0); c.click();");
    await sleep(500);
    await ev(w, "var s=document.querySelector('#dhikr-choice'); s.value='3'; s.onchange();");
    await sleep(500);
    await ev(w, "api.dhikrPreview()");
    await sleep(900);
    const fixedWin = wins().filter((x) => x.webContents.getURL().includes('popup.html')).pop();
    const fixedText = fixedWin ? await ev(fixedWin, "document.getElementById('t').textContent") : '';
    const want = await ev(w, "(async function(){var l=await api.dhikrChoices(); return l[3].text;})()");
    ok('fixed choice shows the chosen dhikr', fixedText === want, { got: fixedText, want });


    // ---------- study modes 0 and 1
    await ev(w, "document.querySelector('#t-hifz').click()"); await sleep(400);
    await ev(w, "var s=document.querySelector('#hz-sura'); s.value='1'; s.onchange();"); await sleep(400);
    await ev(w, "var s=document.querySelector('#hz-mode'); s.value='0'; s.onchange();"); await sleep(400);
    await ev(w, "document.querySelector('#hz-start').click()"); await sleep(400);
    ok('full view hides nothing', (await ev(w, "document.querySelectorAll('.hz-hid').length")) === 0);
    await shot(w, '23-study-full');
    await ev(w, "document.querySelector('#t-hifz').click()"); await sleep(400);
    await ev(w, "var s=document.querySelector('#hz-mode'); s.value='1'; s.onchange();"); await sleep(400);
    await ev(w, "document.querySelector('#hz-start').click()"); await sleep(400);
    const halfHidden = await ev(w, "document.querySelectorAll('.hz-hid').length");
    const halfSpans = await ev(w, "document.querySelectorAll('.hz-ayah span').length");
    ok('half mode hides about half', halfHidden > 0 && halfHidden < halfSpans, { hidden: halfHidden, spans: halfSpans });
    await shot(w, '24-study-half');

    // ---------- surah change and range clamping
    await ev(w, "document.querySelector('#t-hifz').click()"); await sleep(400);
    await ev(w, "var s=document.querySelector('#hz-sura'); s.value='112'; s.onchange();"); await sleep(500);
    ok('surah 112 selected', (await ev(w, "document.querySelector('#hz-sura').value")) === '112');
    ok('range reset to 1..4 for surah 112', await ev(w, "(function(){var f=document.querySelector('#hz-from'),t=document.querySelector('#hz-to'); return f.value==='1' && t.value==='4';})()"), await ev(w, "document.querySelector('#hz-from').value+'-'+document.querySelector('#hz-to').value"));
    await ev(w, "var f=document.querySelector('#hz-from'); f.value='3'; f.onchange(); var t=document.querySelector('#hz-to'); t.value='9'; t.onchange();"); await sleep(300);
    ok('range clamped to the surah', await ev(w, "(function(){var f=document.querySelector('#hz-from'),t=document.querySelector('#hz-to'); return f.value==='3' && t.value==='4';})()"), await ev(w, "document.querySelector('#hz-from').value+'-'+document.querySelector('#hz-to').value"));
    await shot(w, '25-surah-112');

    // ---------- finish a session, saved to محفوظاتي
    await ev(w, "var s=document.querySelector('#hz-sura'); s.value='1'; s.onchange();"); await sleep(400);
    await ev(w, "var f=document.querySelector('#hz-from'); f.value='1'; f.onchange(); var t=document.querySelector('#hz-to'); t.value='1'; t.onchange();"); await sleep(300);
    await ev(w, "var s=document.querySelector('#hz-mode'); s.value='2'; s.onchange();"); await sleep(400);
    await ev(w, "document.querySelector('#hz-start').click()"); await sleep(400);
    await ev(w, "document.querySelector('#hz-next').click()"); await sleep(500);
    await shot(w, '26-session-done');
    ok('session finish screen', (await ev(w, "document.body.innerText")).indexOf('حُفظت في قائمة محفوظاتي') >= 0, await ev(w, "document.body.innerText"));
    await clickText(w, 'رجوع'); await sleep(500);
    ok('saved item listed', (await ev(w, "document.body.innerText")).indexOf('محفوظاتي') >= 0);
    ok('saved item is the sura and range', (await ev(w, "document.body.innerText")).indexOf('الآيات ١-١') >= 0, await ev(w, "document.body.innerText"));
    await shot(w, '27-saved-list');

    console.log('\nRESULT  passes=' + passes + '  fails=' + fails);
  } catch (e) {
    console.log('TEST CRASH', e && e.stack ? e.stack : e);
    fails++;
  }
  app.exit(fails ? 1 : 0);
});
