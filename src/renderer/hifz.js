'use strict';
/* الحفظ والتسميع — ported from the Android app (HifzActivity, TypeActivity, VoiceActivity, VoiceMatch).
   Same wording, same behaviour. Uses the app's own mushaf text (D.quran via ayahText) and the
   verse-by-verse reciters already in data/reciters.json. */

const HZ_MODES = ['عرض كامل (للقراءة والتكرار)', 'إخفاء نصف الكلمات', 'إخفاء كل الكلمات (تسميع)'];
const TY_MODES = ['اكتب الآية كاملة من حفظك', 'اكتب الآية التالية (تظهر لك السابقة)', 'اكتب الكلمات الناقصة'];
const VO_MODES = ['أكمل الآية: يقرأ التطبيق أول الآية ويقف وأنت تكمل', 'آية بآية: يقرأ التطبيق آية وأنت تقرأ التي بعدها', 'ورد صامت: أنت تقرأ الآيات من حفظك والتطبيق يسمع ويتابع'];
const VO_DISCLAIMER = 'هذا مساعد مراجعة تجريبي على الجهاز وليس بديلاً عن شيخ أو مقرئ. قد يخطئ في فهم الصوت، ولا يفحص التشكيل ولا أحكام التجويد. الصوت يُعالَج على جهازك فقط ولا يُرسَل ولا يُحفَظ.';
const HZ_TARGET = 10;

// ------------------------------------------------------------------ saved preferences
const HZ = { sura: 1, from: 1, to: 7, mode: 0, rec: 0 };
try { Object.assign(HZ, JSON.parse(localStorage.getItem('hifz') || '{}')); } catch (e) { /* first run */ }
function hzSavePrefs() { try { localStorage.setItem('hifz', JSON.stringify(HZ)); } catch (e) { /* ignore */ } }
function hzItems() { try { const a = JSON.parse(localStorage.getItem('hifz_items') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function hzSaveItems(a) { try { localStorage.setItem('hifz_items', JSON.stringify(a)); } catch (e) { /* ignore */ } }

function hzSuraName(n) { return D.suras[n - 1] ? D.suras[n - 1].name : ''; }
function hzAyat(sura) { const a = D.quran[String(sura)] || []; return a.map((_, i) => ayahText(sura, i)); }
function hzAyatCount(sura) { return (D.quran[String(sura)] || []).length; }
function hzWords(t) { return String(t).trim().split(/\s+/).filter((w) => w.length > 0); }
function hzIsWord(w) { for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i); if (c >= 1569 && c <= 1610) return true; } return false; }
function hzReciters() { return D.reciters.verseReciters; }
function hzRecName() { const r = hzReciters()[HZ.rec] || hzReciters()[0]; return r ? r[0] : ''; }

// ------------------------------------------------------------------ audio / timers
let hzAudio = null, hzMarkTimer = null, hzStopTimer = null;
function hzStopAudio() {
  if (hzMarkTimer) { clearTimeout(hzMarkTimer); hzMarkTimer = null; }
  if (hzStopTimer) { clearTimeout(hzStopTimer); hzStopTimer = null; }
  if (hzAudio) { try { hzAudio.pause(); } catch (e) { /* ignore */ } hzAudio = null; }
}
function hzStopAll() { hzStopAudio(); hzMicStop(true); }

// ------------------------------------------------------------------ home screen
function hifzScreen(m) {
  hzStopAll();
  m.append(el('h2', { textContent: 'الحفظ والتسميع' }));
  m.append(el('div', { className: 'muted', textContent: 'اختر السورة والآيات، واستمع للشيخ آية آية، ثم اقرأ الآية وكررها، وبعدها أخفِ الكلمات وسمّع من حفظك، واضغط على أي كلمة مخفية لتظهر. نص القرآن هو نفسه نص المصحف في التطبيق بلا تغيير.' }));

  const card = el('div', { className: 'card' });
  card.append(el('b', { textContent: 'السورة: ' + hzSuraName(HZ.sura) }));
  const su = el('select', { id: 'hz-sura', title: 'اختيار السورة' });
  D.suras.forEach((s) => su.append(el('option', { value: s.n, textContent: AR(s.n) + '- ' + s.name, selected: s.n === HZ.sura })));
  su.onchange = () => {
    HZ.sura = +su.value; HZ.from = 1; HZ.to = Math.min(hzAyatCount(HZ.sura), 7); hzSavePrefs(); go('hifz');
  };
  card.append(el('div', { className: 'row' }, el('span', { className: 'muted', textContent: 'اختيار السورة:' }), su));

  const cnt = hzAyatCount(HZ.sura);
  const fi = el('input', { type: 'number', id: 'hz-from', min: 1, max: cnt, value: HZ.from, style: 'width:90px' });
  const ti = el('input', { type: 'number', id: 'hz-to', min: 1, max: cnt, value: HZ.to, style: 'width:90px' });
  const fixRange = () => {
    let a = Math.round(+fi.value), b = Math.round(+ti.value);
    if (!Number.isFinite(a)) a = 1; if (!Number.isFinite(b)) b = cnt;
    a = Math.max(1, Math.min(cnt, a)); b = Math.max(a, Math.min(cnt, b));
    HZ.from = a; HZ.to = b; hzSavePrefs(); fi.value = a; ti.value = b;
  };
  fi.onchange = fixRange; ti.onchange = fixRange;
  card.append(el('div', { className: 'row' },
    el('span', { className: 'muted', textContent: 'تحديد الآيات:' }), 'من الآية', fi, 'إلى الآية', ti,
    el('span', { className: 'muted', textContent: '(من ' + AR(cnt) + ')' })));

  const md = el('select', { id: 'hz-mode', title: 'تغيير الوضع' });
  HZ_MODES.forEach((t, i) => md.append(el('option', { value: i, textContent: t, selected: i === HZ.mode })));
  md.onchange = () => { HZ.mode = +md.value; hzSavePrefs(); go('hifz'); };
  card.append(el('div', { className: 'row' }, el('span', { className: 'muted', textContent: 'الوضع:' }), md));

  const rc = el('select', { id: 'hz-rec', title: 'تغيير القارئ' });
  hzReciters().forEach((r, i) => rc.append(el('option', { value: i, textContent: r[0], selected: i === HZ.rec })));
  rc.onchange = () => { HZ.rec = +rc.value; hzSavePrefs(); go('hifz'); };
  card.append(el('div', { className: 'row' }, el('span', { className: 'muted', textContent: 'القارئ:' }), rc));
  card.append(el('div', { className: 'muted', style: 'font-size:12px', textContent: 'القائمة دي هي القرّاء اللي عندهم تسجيل آية بآية من مؤسسة القرآن. باقي قرّاء المصحف مش عندهم ملفات آية بآية، فبيظهروا في شاشة المصحف بس.' }));
  card.append(el('div', { className: 'row' },
    el('button', { id: 'hz-start', textContent: 'ابدأ', onclick: () => hzStart() }),
    el('button', { className: 'alt', id: 'hz-type', textContent: '✍️ تسميع كتابة', onclick: () => tyHome() }),
    el('button', { className: 'alt', id: 'hz-voice', textContent: '🎙️ تسميع صوتي (تجريبي)', onclick: () => voiceHome() })));
  m.append(card);
  m.append(el('div', { className: 'muted', style: 'font-size:11px', textContent: D.reciters.AUDIO_CREDIT }));

  const items = hzItems();
  if (items.length) {
    m.append(el('h2', { textContent: 'محفوظاتي (اضغط للمراجعة)' }));
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const c = el('div', { className: 'card', style: 'cursor:pointer' },
        el('b', { textContent: 'سورة ' + hzSuraName(it.sura) + ' · الآيات ' + AR(it.from) + '-' + AR(it.to) }),
        el('div', { className: 'muted', style: 'font-size:12px', textContent: 'آخر مراجعة: ' + it.date }));
      c.onclick = () => { HZ.sura = it.sura; HZ.from = it.from; HZ.to = it.to; HZ.mode = 2; hzSavePrefs(); hzStart(); };
      m.append(c);
    }
  }
}

// ------------------------------------------------------------------ study flow (HifzActivity)
let ST = null;
function hzStart() {
  hzStopAll();
  ST = { cur: HZ.from, repeats: 0, revealed: {}, playing: false, loop: false, audioErr: false, done: false };
  hzRender();
}
function hzHidden(idx, words) {
  if (HZ.mode === 0) return false;
  if (ST.revealed[idx]) return false;
  if (!hzIsWord(words[idx])) return false;
  if (HZ.mode === 2) return true;
  let n = 0;
  for (let i = 0; i < idx; i++) if (hzIsWord(words[i])) n++;
  return n % 2 === 1;
}
function hzRender() {
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  if (!ST) return;
  if (ST.done) { hzFinishScreen(m); return; }
  m.append(el('button', { className: 'alt', textContent: '→ رجوع للقائمة', onclick: () => { hzStopAll(); go('hifz'); } }));
  m.append(el('b', { style: 'color:var(--p)', textContent: 'سورة ' + hzSuraName(HZ.sura) + ' · ' + HZ_MODES[HZ.mode] }));
  m.append(el('div', { className: 'muted', style: 'font-size:13px', textContent: 'الآية ' + AR(ST.cur) + ' (' + AR(ST.cur - HZ.from + 1) + ' من ' + AR(HZ.to - HZ.from + 1) + ')' }));

  const words = hzWords(hzAyat(HZ.sura)[ST.cur - 1] || '');
  const box = el('div', { className: 'hz-ayah' });
  words.forEach((w, i) => {
    if (hzHidden(i, words)) {
      const sp = el('span', { className: 'hz-hid', textContent: '◌◌◌', title: 'اضغط لإظهار الكلمة' });
      sp.onclick = () => { ST.revealed[i] = true; hzRender(); };
      box.append(sp, ' ');
    } else {
      box.append(el('span', { textContent: w }), ' ');
    }
  });
  box.append(el('span', { className: 'hz-no', textContent: '﴿' + AR(ST.cur) + '﴾' }));
  m.append(el('div', { className: 'card' }, box));

  const c = el('div', { className: 'card' });
  c.append(el('b', { style: 'color:var(--p)', textContent: 'التكرار: \u2066' + AR(ST.repeats) + ' / ' + AR(HZ_TARGET) + '\u2069' }));
  c.append(el('div', { className: 'row' },
    el('button', { id: 'hz-play', textContent: ST.playing ? '⏹ إيقاف الاستماع' : '▶ استمع للآية (' + hzRecName() + ')', onclick: () => { if (ST.playing) { hzStopAudio(); ST.playing = false; hzRender(); } else hzPlay(false); } })));
  if (!ST.playing) {
    c.append(el('div', { className: 'row' }, el('button', { className: 'alt', id: 'hz-loop', textContent: '🔁 استمع وكرر حتى ' + AR(HZ_TARGET) + ' مرات', onclick: () => { ST.repeats = 0; hzPlay(true); } })));
  }
  if (ST.audioErr) c.append(el('div', { style: 'color:#c62828', textContent: 'تعذّر تشغيل الصوت. تأكد من الإنترنت وحاول مرة أخرى.' }));
  c.append(el('div', { className: 'row' },
    el('button', { className: 'alt', id: 'hz-rep', textContent: 'كررتها (+١)', onclick: () => { ST.repeats++; hzRender(); } })));
  if (HZ.mode !== 0) {
    c.append(el('div', { className: 'row' },
      el('button', { className: 'alt', id: 'hz-showall', textContent: 'أظهر الآية كلها', onclick: () => { words.forEach((_, i) => { ST.revealed[i] = true; }); hzRender(); } }),
      el('button', { className: 'alt', id: 'hz-hideagain', textContent: 'أخفِ من جديد', onclick: () => { ST.revealed = {}; hzRender(); } })));
  }
  const prev = el('button', { className: 'alt', id: 'hz-prev', textContent: 'السابقة', disabled: ST.cur <= HZ.from });
  prev.onclick = () => { hzStopAudio(); ST.cur--; ST.repeats = 0; hzRender(); };
  const next = el('button', { id: 'hz-next', textContent: ST.cur >= HZ.to ? 'إنهاء' : 'التالية' });
  next.onclick = () => { hzStopAudio(); if (ST.cur >= HZ.to) { hzFinishSession(); return; } ST.cur++; ST.repeats = 0; hzRender(); };
  c.append(el('div', { className: 'row' }, next, prev));
  m.append(c);
  m.append(el('div', { className: 'muted', style: 'font-size:11px', textContent: D.reciters.AUDIO_CREDIT }));
  viewSet('hz:' + ST.cur);
}
function hzPlay(loop) {
  hzStopAudio();
  ST.loop = !!loop;
  ST.audioErr = false;
  if (loop) ST.repeats = 0;
  const r = hzReciters()[HZ.rec] || hzReciters()[0];
  const url = verseUrl(r, HZ.sura, ST.cur);
  const a = new Audio(url);
  hzAudio = a;
  ST.playing = true;
  a.onended = () => {
    if (hzAudio !== a) return;
    ST.repeats++;
    if (ST.loop && ST.repeats < HZ_TARGET) { hzPlay(true); return; }
    hzStopAudio(); ST.playing = false; hzRender();
  };
  a.onerror = () => { hzStopAudio(); ST.playing = false; ST.audioErr = true; hzRender(); };
  a.play().catch(() => { hzStopAudio(); ST.playing = false; ST.audioErr = true; hzRender(); });
  hzRender();
}
function hzFinishSession() {
  const d = new Date();
  const date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const items = hzItems().filter((x) => !(x.sura === HZ.sura && x.from === HZ.from && x.to === HZ.to));
  items.push({ sura: HZ.sura, from: HZ.from, to: HZ.to, date });
  hzSaveItems(items);
  ST.done = true;
  hzRender();
}
function hzFinishScreen(m) {
  m.append(el('div', { className: 'card', style: 'text-align:center' },
    el('div', { className: 'dhikr', style: 'font-size:20px;color:var(--p)', textContent: 'ما شاء الله، أتممت الآيات ' + AR(HZ.from) + ' إلى ' + AR(HZ.to) + ' من سورة ' + hzSuraName(HZ.sura) + '.\nحُفظت في قائمة محفوظاتي لتراجعها لاحقًا. تقبّل الله منك 🤍' }),
    el('div', { className: 'row', style: 'justify-content:center' }, el('button', { textContent: 'رجوع', onclick: () => { go('hifz'); } }))));
  viewSet('hzfin');
}

// ------------------------------------------------------------------ writing test (TypeActivity)
let TY = null;
function tyHome() {
  hzStopAll();
  TY = { mode: TY ? TY.mode : 0, idx: 0, hide: [], words: [] };
  tyRenderHome();
}
function tyRenderHome() {
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => go('hifz') }));
  const card = el('div', { className: 'card' });
  card.append(el('b', { style: 'color:var(--p);font-size:20px', textContent: 'تسميع كتابة' }));
  card.append(el('div', { textContent: 'سورة ' + hzSuraName(HZ.sura) + '، من الآية ' + AR(HZ.from) + ' إلى الآية ' + AR(HZ.to) }));
  const md = el('select', { id: 'ty-mode', title: 'تغيير الوضع' });
  TY_MODES.forEach((t, i) => md.append(el('option', { value: i, textContent: t, selected: i === TY.mode })));
  md.onchange = () => { TY.mode = +md.value; tyRenderHome(); };
  card.append(el('div', { className: 'row' }, el('span', { className: 'muted', textContent: 'الوضع:' }), md));
  card.append(el('div', { className: 'row' }, el('button', { id: 'ty-start', textContent: 'ابدأ', onclick: () => tyStart() })));
  card.append(el('div', { className: 'muted', style: 'font-size:12px', textContent: 'المقارنة بنص مصحف Tanzil وتتجاهل التشكيل واختلاف الهمزات والألف والياء. هذه أداة مراجعة وليست بديلاً عن شيخ ولا تغيّر نص القرآن.' }));
  m.append(card);
  m.append(el('div', { className: 'muted', style: 'font-size:11px', textContent: D.reciters.AUDIO_CREDIT }));
  viewSet('ty');
}
function tyStart() {
  TY.idx = (TY.mode === 1 ? Math.max(HZ.from, 2) : HZ.from) - 1;
  tyStep();
}
function tyStep() {
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  const ayat = hzAyat(HZ.sura);
  if (TY.idx < 0 || TY.idx >= ayat.length || TY.idx + 1 > HZ.to) { tyDone(); return; }
  const text = ayat[TY.idx];
  const words = hzWords(text);
  TY.words = words;
  const card = el('div', { className: 'card' });
  card.append(el('div', { className: 'muted', style: 'font-size:14px', textContent: 'الآية ' + AR(TY.idx + 1) + ' (' + AR(TY.idx + 2 - HZ.from) + ' من ' + AR(HZ.to - HZ.from + 1) + ')' }));
  if (TY.mode === 1) {
    card.append(el('div', { className: 'muted', style: 'font-size:13px', textContent: 'الآية السابقة (' + AR(TY.idx) + '):' }));
    card.append(el('div', { className: 'hz-ayah small-ayah', textContent: ayat[TY.idx - 1] }));
    card.append(el('b', { textContent: 'اكتب الآية ' + AR(TY.idx + 1) }));
  } else if (TY.mode === 2) {
    TY.hide = new Array(words.length).fill(false);
    const max = Math.max(1, Math.floor(words.length / 3));
    let c = 0;
    for (let i = 1; i < words.length && c < max; i += 3) { TY.hide[i] = true; c++; }
    if (c === 0 && words.length) TY.hide[0] = true;
    const box = el('div', { className: 'hz-ayah small-ayah' });
    words.forEach((w, i) => box.append(el('span', { textContent: TY.hide[i] ? '______' : w }), ' '));
    card.append(box);
    card.append(el('b', { textContent: 'اكتب الكلمات الناقصة بالترتيب، تفصل بينها مسافة' }));
  } else {
    card.append(el('b', { textContent: 'اكتب الآية ' + AR(TY.idx + 1) + ' من سورة ' + hzSuraName(HZ.sura) }));
  }
  const ta = el('textarea', { id: 'ty-input', rows: 3, placeholder: 'اكتب هنا', className: 'hz-input' });
  card.append(ta);
  const out = el('div', { id: 'ty-out' });
  card.append(el('div', { className: 'row' },
    el('button', { id: 'ty-check', textContent: 'تحقق', onclick: () => tyCheck(ta.value, out) }),
    el('button', { className: 'alt', id: 'ty-hint', textContent: 'تلميح: أول كلمة', onclick: () => { const i = TY.mode === 2 ? TY.hide.findIndex((h) => h) : 0; out.replaceChildren(el('div', { className: 'muted', textContent: 'أول كلمة: ' + (words[i < 0 ? 0 : i] || '') })); } }),
    el('button', { className: 'alt', id: 'ty-reveal', textContent: 'إظهار الآية', onclick: () => { out.replaceChildren(el('div', { className: 'hz-ayah small-ayah', textContent: text })); } }),
    el('button', { className: 'alt', id: 'ty-next', textContent: 'التالي', onclick: () => { TY.idx++; tyStep(); } }),
    el('button', { className: 'alt', textContent: 'رجوع', onclick: () => tyRenderHome() })));
  m.append(card, out);
  viewSet('tys:' + TY.idx);
}
function tyDone() {
  const m = $('#main'); m.replaceChildren();
  m.append(el('div', { className: 'card', style: 'text-align:center' },
    el('div', { className: 'dhikr', style: 'font-size:18px;color:var(--p)', textContent: 'أتممت الآيات المحددة. تقبّل الله منك.' }),
    el('button', { textContent: 'رجوع', onclick: () => tyRenderHome() })));
  viewSet('tydone');
}

// word comparison shared with the Android app: ignore tashkeel, hamza forms, alef/ya/ta-marbuta differences
function vmIsMark(c) { return (c >= 1611 && c <= 1631) || c === 1648 || c === 1600 || (c >= 1750 && c <= 1773) || c === 8204 || c === 8205 || c === 8207 || c === 8206; }
function vmNorm(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (vmIsMark(c)) continue;
    if (c === 1577) c = 1607;                        // ة -> ه
    else if (c === 1609) c = 1610;                   // ى -> ي
    else if (c === 1649) c = 1575;                   // ٱ -> ا
    else if (c === 1570 || c === 1571 || c === 1573) c = 1575; // آ أ إ -> ا
    else if (c === 1572) c = 1608;                   // ؤ -> و
    else if (c === 1574) c = 1610;                   // ئ -> ي
    if (c >= 1569 && c <= 1610) out += String.fromCharCode(c);
  }
  return out;
}
function vmSkel(s) { let o = ''; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c !== 1575 && c !== 1608 && c !== 1610 && c !== 1569) o += s[i]; } return o; }
function vmLev(a, b) {
  let prev = new Array(b.length + 1), cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    const t = prev; prev = cur; cur = t;
  }
  return prev[b.length];
}
function vmSame(a, b) {
  if (!a.length || !b.length) return false;
  if (a === b) return true;
  const sa = vmSkel(a), sb = vmSkel(b);
  if (!sa.length || !sb.length) return false;
  if (sa === sb) return true;
  const min = Math.min(sa.length, sb.length);
  return (min >= 3 && vmLev(sa, sb) <= 1) || (min >= 6 && vmLev(sa, sb) <= 2);
}
function vmSpoken(text) {
  return String(text).trim().split(/\s+/).map(vmNorm).filter((w) => w.length > 0);
}
function vmAlign(exp, spoken) {
  const n = exp.length, m = spoken.length;
  const dp = [];
  for (let i = 0; i <= n; i++) dp.push(new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    dp[i][j] = vmSame(exp[i], spoken[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const matched = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (vmSame(exp[i], spoken[j]) && dp[i][j] === dp[i + 1][j + 1] + 1) { matched[i] = true; i++; j++; continue; }
    if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return matched;
}

// LCS alignment of expected words against what the user typed (writing test)
function tyAlign(exp, typed) {
  const n = exp.length, m = typed.length;
  const dp = [];
  for (let i = 0; i <= n; i++) dp.push(new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    dp[i][j] = (exp[i].length === 0 || exp[i] !== typed[j]) ? Math.max(dp[i + 1][j], dp[i][j + 1]) : dp[i + 1][j + 1] + 1;
  }
  const matched = new Array(n).fill(false), pair = new Array(n).fill(-1), extras = [];
  let i = 0, j = 0, last = -1;
  while (i < n && j < m) {
    if (exp[i].length > 0 && exp[i] === typed[j]) { matched[i] = true; pair[i] = j; last = i; i++; j++; continue; }
    if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else { extras.push({ after: last, typed: j }); j++; }
  }
  while (j < m) { extras.push({ after: last, typed: j }); j++; }
  for (let k = 0; k < n; k++) if (exp[k].length === 0) matched[k] = true;
  return { matched, pair, extras };
}

function tyCheck(raw, out) {
  out.replaceChildren();
  const typedRaw = hzWords(raw);
  const typedWords = [], typedNorm = [];
  typedRaw.forEach((w) => { const nw = vmNorm(w); if (nw.length) { typedWords.push(w); typedNorm.push(nw); } });
  if (!typedRaw.length) { out.append(el('div', { className: 'muted', textContent: 'اكتب شيئاً أولاً' })); return; }
  const words = TY.words;
  const expIdx = [];
  if (TY.mode === 2) { TY.hide.forEach((h, i) => { if (h) expIdx.push(i); }); }
  else words.forEach((_, i) => expIdx.push(i));
  const expWords = expIdx.map((i) => words[i]);
  const expNorm = expWords.map(vmNorm);
  const al = tyAlign(expNorm, typedNorm);
  let ok = 0;
  al.matched.forEach((v) => { if (v) ok++; });

  const line = el('div', { className: 'hz-ayah small-ayah' });
  let e = 0;
  words.forEach((w, i) => {
    const graded = TY.mode !== 2 || TY.hide[i];
    if (!graded) { line.append(el('span', { textContent: w }), ' '); return; }
    const k = e++;
    if (al.matched[k]) {
      line.append(el('span', { className: 'hz-ok', textContent: w }), ' ');
    } else {
      const t = al.pair[k] >= 0 ? typedWords[al.pair[k]] : '؟';
      line.append(el('span', { className: 'hz-bad', textContent: t }));
      line.append(el('span', { className: 'hz-fix', textContent: ' (' + w + ')' }), ' ');
    }
    al.extras.forEach((x) => { if (x.after === k) line.append(el('span', { className: 'hz-extra', textContent: ' +' + typedWords[x.typed] }), ' '); });
  });
  const allOk = ok === expWords.length && al.extras.length === 0;
  out.append(el('b', { style: 'color:' + (allOk ? '#1b7f3b' : '#e67e00'), textContent: allOk ? 'ما شاء الله، الآية صحيحة' : ('صحيح ' + AR(ok) + ' من ' + AR(expWords.length) + ' كلمة' + (al.extras.length ? '، وكلمات زائدة (+)' : '')) }));
  out.append(el('div', { className: 'muted', style: 'font-size:12px', textContent: 'الأخضر: صحيحة. الأحمر: ما كتبتَه، والصواب بين قوسين. البرتقالي: كلمة زائدة.' }));
  out.append(line);
}

// ------------------------------------------------------------------ voice test (VoiceActivity)
let VO = null;
let MIC = null;
function voiceHome() {
  hzStopAll();
  VO = { mode: 0, cur: HZ.from, listening: false, finished: false, raw: '', maxLvl: 0, err: '', busy: false };
  voiceRenderHome();
}
async function voiceRenderHome() {
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  m.append(el('h2', { textContent: 'التسميع الصوتي (تجريبي، قيد المراجعة)' }));
  const card = el('div', { className: 'card' });
  card.append(el('b', { style: 'color:var(--p)', textContent: 'سورة ' + hzSuraName(HZ.sura) + ' · من الآية ' + AR(HZ.from) + ' إلى الآية ' + AR(HZ.to) }));
  card.append(el('div', { className: 'muted', style: 'font-size:12px', textContent: VO_DISCLAIMER }));
  const st = await api.asrStatus();
  if (!st || !st.ready) {
    card.append(el('div', { textContent: 'لتفعيل الميزة يلزم تنزيل نموذج التعرف على تلاوة القرآن مرة واحدة: حوالي ١٦٠ ميجا (تنزيل وعلى الجهاز). بعد التثبيت، وتقدر تحذفه بعدها. التنزيل من HuggingFace (نموذج mutqin-asr) ويُتحقَّق من بصمته SHA-256. يُفضَّل اتصال Wi-Fi.' }));
    if (st && st.downloading) {
      card.append(el('b', { id: 'vo-dl', style: 'color:var(--p)', textContent: 'جارٍ التنزيل… ' + AR(st.percent || 0) + '٪' }));
    } else {
      card.append(el('div', { className: 'row' }, el('button', { id: 'vo-download', textContent: 'تنزيل وتفعيل النموذج', onclick: () => voiceDownload() })));
    }
    if (st && st.error) card.append(el('div', { style: 'color:#c62828', textContent: st.error }));
  } else {
    VO_MODES.forEach((t, i) => card.append(el('div', { className: 'row' }, el('button', { id: 'vo-mode-' + i, textContent: t, onclick: () => voiceBegin(i) }))));
    card.append(el('div', { className: 'row' }, el('button', { className: 'alt', id: 'vo-del', textContent: 'حذف النموذج من الجهاز', onclick: () => voiceDelete() })));
  }
  m.append(card);
  m.append(el('div', { className: 'muted', style: 'font-size:11px', textContent: 'التعرف على التلاوة: نموذج whisper-base-ar-quran من Tarteel AI (Apache 2.0) بصيغة ONNX من rifartboy/mutqin-asr، ومحرك sherpa-onnx (Apache 2.0). يعمل بدون إنترنت بعد التنزيل.' }));
  viewSet('voice');
}
async function voiceDownload() {
  const b = $('#vo-download'); if (b) { b.disabled = true; b.textContent = 'جارٍ التنزيل…'; }
  const r = await api.asrDownload();
  if (!r || !r.ok) { if (b) { b.disabled = false; b.textContent = 'تنزيل وتفعيل النموذج'; } }
  voiceRenderHome();
}
async function voiceDelete() {
  await api.asrDelete();
  voiceRenderHome();
}
function voiceBegin(mode) {
  if (mode === 1 && HZ.from >= HZ.to) { VO.err = 'اختر آيتين على الأقل لهذا الوضع'; voiceRenderHome(); return; }
  VO.mode = mode; VO.cur = HZ.from; VO.finished = false; VO.raw = ''; VO.err = '';
  voicePrepare();
}
function voicePrepare() {
  hzStopAll();
  VO.finished = false; VO.listening = false; VO.raw = ''; VO.maxLvl = 0;
  const ayat = hzAyat(HZ.sura);
  let a = HZ.from, b = HZ.to;
  if (VO.mode === 0) { a = VO.cur; b = VO.cur; }
  else if (VO.mode === 1) { a = VO.cur + 1; b = VO.cur + 1; }
  const disp = [], isWord = [];
  for (let i = a; i <= b; i++) {
    const w = hzWords(ayat[i - 1] || '');
    w.forEach((x) => { disp.push(x); isWord.push(true); });
    disp.push('﴿' + AR(i) + '﴾'); isWord.push(false);
  }
  VO.disp = disp; VO.isWord = isWord;
  const expNorm = [], expTok = [];
  disp.forEach((t, i) => { if (isWord[i] && vmNorm(t).length) { expNorm.push(vmNorm(t)); expTok.push(i); } });
  VO.firstHidden = 0;
  if (VO.mode === 0) {
    const half = expNorm.length >= 2 ? Math.ceil(expNorm.length / 2) : 0;
    VO.firstHidden = half === 0 ? 0 : expTok[half - 1] + 1;
    VO.expNorm = expNorm.slice(half);
    VO.expTok = expTok.slice(half);
  } else { VO.expNorm = expNorm; VO.expTok = expTok; }
  VO.matched = new Array(VO.expNorm.length).fill(false);
  voiceRender();
}
function voiceBuildText(verified) {
  const map = new Array(VO.disp.length).fill(-1);
  VO.expTok.forEach((tok, k) => { map[tok] = k; });
  const box = el('div', { className: 'hz-ayah small-ayah' });
  VO.disp.forEach((w, i) => {
    const pre = VO.mode === 0 && i < VO.firstHidden;
    const k = map[i];
    if (pre) box.append(el('span', { className: 'hz-grey', textContent: w }), ' ');
    else if (k >= 0) {
      const show = verified || VO.matched[k];
      box.append(el('span', { className: VO.matched[k] ? 'hz-ok' : (verified ? 'hz-extra' : 'hz-grey'), textContent: show ? w : '……' }), ' ');
    } else box.append(el('span', { className: 'hz-grey', textContent: w }), ' ');
  });
  return box;
}
function voiceRender() {
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  const title = VO.mode === 0 ? 'أكمل الآية' : VO.mode === 1 ? 'آية بآية' : 'ورد صامت';
  m.append(el('b', { style: 'color:var(--p);font-size:20px', textContent: title + ' · سورة ' + hzSuraName(HZ.sura) }));
  const card = el('div', { className: 'card' });
  const line = VO.mode === 0 ? ('الآية ' + AR(VO.cur)) : VO.mode === 1 ? ('اسمع الآية ' + AR(VO.cur) + ' ثم اقرأ الآية ' + AR(VO.cur + 1)) : ('الآيات ' + AR(HZ.from) + ' إلى ' + AR(HZ.to));
  card.append(el('b', { style: 'color:var(--p);font-size:15px', textContent: line }));
  card.append(voiceBuildText(VO.finished));
  if (VO.finished) {
    let ok = 0;
    VO.matched.forEach((v) => { if (v) ok++; });
    const n = VO.matched.length;
    const verdict = n === 0 ? '' : ok === n ? 'ما شاء الله، سمعت كل الكلمات.' : (ok * 100 >= n * 85 ? 'قريب جداً من النص.' : 'لم أتأكد من بعض الكلمات (بالبرتقالي).');
    card.append(el('b', { id: 'vo-score', textContent: 'الكلمات المسموعة: ' + AR(ok) + ' من ' + AR(n) + '. ' + verdict }));
    card.append(el('div', { className: 'muted', style: 'font-size:13px', textContent: 'سمعتُ: ' + (VO.raw.length ? VO.raw : '(لا شيء)') }));
    if (VO.maxLvl < 400) card.append(el('div', { style: 'color:#b26a00', textContent: '⚠️ مستوى الصوت الملتقط ضعيف جداً (' + VO.maxLvl + '). تأكد أن الميكروفون غير مغطّى وأن الإذن مفعّل، وقرّب الجهاز.' }));
    card.append(el('div', { className: 'muted', style: 'font-size:12px', textContent: 'البرتقالي لا يعني أنك أخطأت: قد لا يكون التطبيق فهم الصوت جيداً، فالتعرّف على التلاوة المجوّدة ضعيف في النموذج الصغير. اعتمد على شيخك في الحكم النهائي.' }));
  } else if (VO.listening) {
    card.append(el('b', { style: 'color:#c62828', textContent: '🎙️ أسمعك… اقرأ الآن' }));
    card.append(el('div', { className: 'muted', id: 'vo-level', textContent: '🔈 مستوى الصوت: ٠' }));
  } else if (VO.busy) {
    card.append(el('div', { className: 'muted', textContent: 'جارٍ تجهيز النموذج…' }));
  }
  if (VO.err) card.append(el('div', { style: 'color:#c62828', textContent: VO.err }));
  m.append(card);

  const row = el('div', { className: 'row' });
  if (VO.finished) {
    if (VO.mode === 2) row.append(el('button', { id: 'vo-retry', textContent: 'إعادة المحاولة', onclick: () => voicePrepare() }));
    else {
      row.append(el('button', { id: 'vo-again', textContent: 'أعد هذه الآية', onclick: () => voicePrepare() }));
      if (VO.cur < (VO.mode === 0 ? HZ.to : HZ.to - 1)) row.append(el('button', { id: 'vo-next', textContent: 'التالية', onclick: () => { VO.cur++; voicePrepare(); } }));
    }
    row.append(el('button', { className: 'alt', textContent: 'رجوع', onclick: () => voiceHome() }));
  } else if (VO.listening) {
    row.append(el('button', { id: 'vo-finish', textContent: 'إنهاء وتحقق', onclick: () => voiceFinish() }));
  } else if (!VO.busy) {
    if (VO.mode === 2) row.append(el('button', { id: 'vo-start', textContent: '🎙️ ابدأ القراءة', onclick: () => voiceListen() }));
    else {
      row.append(el('button', { id: 'vo-play', textContent: '🔊 اسمع الشيخ ثم اقرأ', onclick: () => voicePlayThenListen() }));
      row.append(el('button', { className: 'alt', id: 'vo-direct', textContent: '🎙️ أقرأ مباشرة بدون سماع', onclick: () => voiceListen() }));
    }
    row.append(el('button', { className: 'alt', textContent: 'رجوع', onclick: () => voiceHome() }));
  }
  m.append(row);
  m.append(el('div', { className: 'muted', style: 'font-size:11px', textContent: VO_DISCLAIMER }));
  viewSet('vo:' + VO.mode + ':' + VO.cur + ':' + (VO.finished ? 'f' : 'l'));
}
function voicePlayThenListen() {
  hzStopAll();
  const r = hzReciters()[HZ.rec] || hzReciters()[0];
  const url = verseUrl(r, HZ.sura, VO.cur);
  const a = new Audio(url);
  hzAudio = a;
  let stopAt = 0;
  a.onloadedmetadata = () => {
    if (VO.mode !== 0) return;
    const w = hzWords(hzAyat(HZ.sura)[VO.cur - 1] || '');
    const nw = w.filter((x) => vmNorm(x).length > 0);
    const half = nw.length >= 2 ? Math.ceil(nw.length / 2) : 0;
    if (!half) return;
    let tot = 0, first = 0, seen = 0;
    w.forEach((x) => { const L = vmNorm(x).length; if (!L) return; tot += L; if (seen < half) { first += L; seen++; } });
    const f = tot ? first / tot : 1;
    stopAt = (a.duration || 0) * f;
    hzStopTimer = setTimeout(() => { hzStopAudio(); voiceListen(); }, Math.max(200, stopAt * 1000 + 120));
  };
  a.onended = () => { if (!stopAt) { hzStopAudio(); voiceListen(); } };
  a.onerror = () => { hzStopAudio(); VO.err = 'تعذّر تشغيل الصوت. تأكد من الإنترنت، والنص أمامك للقراءة.'; voiceRender(); };
  a.play().catch(() => { hzStopAudio(); VO.err = 'تعذّر تشغيل الصوت. تأكد من الإنترنت، والنص أمامك للقراءة.'; voiceRender(); });
}
async function voiceListen() {
  hzStopAudio();
  VO.err = '';
  let chunks = [], n = 0, maxLvl = 0, spoken = false, lastLoud = 0, stopped = false;
  let ctx = null, stream = null, proc = null, src = null;
  const finish = () => { if (stopped) return; stopped = true; voiceFinish(); };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ sampleRate: 16000 });
    if (ctx.state === 'suspended') await ctx.resume();
    src = ctx.createMediaStreamSource(stream);
    proc = ctx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d)); n += d.length;
      let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      const lvl = Math.round(Math.sqrt(s / d.length) * 32768);
      if (lvl > maxLvl) maxLvl = lvl;
      VO.maxLvl = maxLvl;
      if (lvl > 900) { spoken = true; lastLoud = Date.now(); }
      const elLvl = document.getElementById('vo-level');
      if (elLvl) elLvl.textContent = '🔈 مستوى الصوت: ' + AR(lvl) + (maxLvl < 400 ? '  (ضعيف، قرّب الجهاز)' : '');
      if ((spoken && Date.now() - lastLoud > 1800) || n > 448000) finish();
    };
    src.connect(proc); proc.connect(ctx.destination);
    MIC = { stop: () => { try { proc.disconnect(); src.disconnect(); } catch (e) { /* ignore */ } try { stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ } try { ctx.close(); } catch (e) { /* ignore */ } MIC = null; } };
    VO.listening = true;
    voiceRender();
  } catch (e) {
    VO.listening = false;
    VO.err = 'تعذّر تشغيل الميكروفون';
    voiceRender();
    return;
  }
  VO._collect = () => {
    const min = Math.min(n, 464000);
    const out = new Float32Array(min);
    let i = 0;
    for (const c of chunks) { const k = Math.min(c.length, min - i); if (k <= 0) break; out.set(c.subarray(0, k), i); i += k; }
    return out;
  };
  VO._stopped = () => stopped;
  VO._forceFinish = finish;
}
async function voiceFinish() {
  if (!VO || !VO.listening) return;
  VO.listening = false;
  const samples = VO._collect ? VO._collect() : new Float32Array(0);
  if (MIC) MIC.stop();
  VO.busy = true;
  voiceRender();
  const res = samples.length > 1600 ? await api.asrRecognize(samples) : { ok: true, text: '' };
  VO.busy = false;
  if (!res || !res.ok) {
    VO.err = res && res.error === 'mic' ? 'تعذّر تشغيل الميكروفون' : 'تعذّر تشغيل التعرف على الكلام على هذا الجهاز';
    voiceRender();
    return;
  }
  VO.raw = res.text || '';
  VO.matched = vmAlign(VO.expNorm, vmSpoken(VO.raw));
  VO.finished = true;
  voiceRender();
}
function hzMicStop(silent) {
  if (MIC) { try { MIC.stop(); } catch (e) { /* ignore */ } MIC = null; }
  if (VO && !silent) VO.listening = false;
}
