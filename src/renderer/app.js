'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const el = (t, props, ...kids) => { const e = document.createElement(t); Object.assign(e, props || {}); kids.flat().forEach((k) => e.append(k)); return e; };
const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const fmt = (ms) => new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));
const DED = 'هذا التطبيق صدقه جارية، رحمةً ونورًا على المرحومة:\nنعمه محمد عبدالعاطي محمد';
const DED_ALL = 'وجميع أمواتنا وأمواتكم'; // user's own wording for the closing line
function dedEl(cls, style) {
  const d = el('div', { className: cls || 'ded' });
  if (style) d.setAttribute('style', style);
  d.append(document.createTextNode(DED + '\n'), el('span', { className: 'ded-all', textContent: DED_ALL }));
  return d;
}
const D = {}; let S = null, C = null, tab = 'home', audio = null, timer = null;
const load = (n) => api.readData(n);
const json = (n) => JSON.parse(load(n));
const TABS = [['home', 'الرئيسية'], ['quran', 'القرآن'], ['hifz', 'الحفظ والتسميع'], ['adhkar', 'الأذكار'], ['postprayer', 'بعد الصلاة'], ['madhahib', 'المذاهب'], ['tasbeeh', 'المسبحة'], ['qibla', 'القبلة'], ['settings', 'الإعدادات'], ['about', 'المصادر']];

function init() {
  D.credits = json('credits.json'); D.adhkar = json('adhkar.json'); D.hisn = json('hisn.json');
  D.adhkarMe = json('adhkar_me.json'); D.postprayer = json('postprayer.json'); D.postprayerSunnah = json('postprayer_sunnah.json'); D.madhahib = json('madhahib.json'); D.reciters = json('reciters.json');
  D.suras = load('suras.txt').trim().split('\n').map((l) => { const p = l.split('|'); return { n: +p[0], cnt: +p[1], name: p[2], type: p[3] }; });
  D.quran = {}; load('quran.txt').split('\n').forEach((l) => { const p = l.split('|'); if (p.length < 3) return; (D.quran[p[0]] = D.quran[p[0]] || [])[p[1] - 1] = p.slice(2).join('|'); });
  D.pages = load('pages.txt').trim().split('\n').map((l) => l.split('|').map(Number));
  D.juz = load('juz.txt').trim().split('\n').map((l) => l.split('|').map(Number));
  D.muy = {}; load('muyassar.txt').split('\n').forEach((l) => { const p = l.split('|'); if (p.length < 3) return; (D.muy[p[0]] = D.muy[p[0]] || [])[p[1] - 1] = p.slice(2).join('|'); });
  const nav = $('#nav');
  TABS.forEach(([k, t]) => nav.append(el('button', { textContent: t, id: 't-' + k, onclick: () => go(k) })));
  api.onNav((k) => go(k));
  api.state().then((s) => { S = s; return api.countries(); }).then((c) => { C = c; go(S.settings.setupDone ? 'home' : 'setup'); });
}
async function refresh() { S = await api.state(); }

// ---------------------------------------------------------------- where you were
// Every screen remembers its own scroll position, so coming back from any page returns
// to the same place instead of jumping to the top (his request, Dec 18 2026).
const SCROLL = {};
let viewKey = '';
function viewRestore() {
  const m = $('#main');
  const k = viewKey;
  const y = SCROLL[k] || 0;          // a screen you have not scrolled yet opens at the top
  m.scrollTop = y;
  if (!y) return;
  requestAnimationFrame(() => { if (viewKey === k) m.scrollTop = y; });
}
function viewSet(key) { viewKey = key; viewRestore(); }
(function () {
  const m = $('#main');
  if (m) m.addEventListener('scroll', () => { if (viewKey) SCROLL[viewKey] = m.scrollTop; }, { passive: true });
})();

function go(k) {
  tab = k; clearInterval(timer); stopAudio(); stopSurah(); if (typeof hzStopAll === 'function') hzStopAll();
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.id === 't-' + k));
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  ({ home, quran, hifz: hifzScreen, adhkar, postprayer: postprayerScreen, madhahib: madhahibScreen, dua: duaScreen, tasbeeh, qibla, settings, about, setup }[k])(m);
  viewSet('tab:' + k);
}
function stopAudio() { if (audio) { audio.pause(); audio = null; } document.querySelectorAll('.playing').forEach((b) => { b.classList.remove('playing'); b.textContent = '▶ استماع'; }); }
function playBtn(url) {
  const b = el('button', { textContent: '▶ استماع', className: 'alt' });
  b.onclick = () => {
    if (b.classList.contains('playing')) { stopAudio(); return; }
    stopAudio(); audio = new Audio(url);
    audio.playbackRate = +S.settings.playSpeed || 1.25;
    b.classList.add('playing'); b.textContent = '■ إيقاف';
    audio.onended = stopAudio; audio.onerror = () => { stopAudio(); b.textContent = 'الصوت يحتاج اتصالًا بالإنترنت'; };
    audio.play().catch(() => { stopAudio(); b.textContent = 'تعذّر تشغيل الصوت'; });
  };
  return b;
}
const NAMES = Prayer.NAMES_AR;

// ---------------------------------------------------------------- home
function home(m) {
  const cd = el('div', { className: 'cd' }), tm = el('div', { className: 'tm' }), nm = el('div', { className: 'nm' });
  const lockMsg = el('div', { className: 'pill' });
  m.append(el('div', { className: 'hero' }, el('div', { className: 'pill', textContent: S.hijri + '  •  ' + new Date().toLocaleDateString('ar-EG') }),
    el('div', { textContent: 'الصلاة القادمة' }), nm, tm, cd, lockMsg, el('div', { className: 'muted', style: 'color:#e6f6f4', textContent: 'الموقع: ' + S.settings.city })));
  if (S.tzMismatch) m.append(el('div', { className: 'card warn', textContent: 'تنبيه: توقيت جهازك (' + S.tz + ') لا يطابق الموقع المختار (' + S.settings.city + '). إن كنت في بلد آخر فغيّر الدولة والمدينة من الإعدادات حتى تكون المواقيت صحيحة.' }));
  const grid = el('div', { className: 'times' }); m.append(grid);
  [0, 1, 2, 3, 4, 5].forEach((i) => grid.append(el('div', { id: 'pt' + i }, el('b', { textContent: NAMES[i] }), el('span', { textContent: fmt(S.today[i]) }))));
  m.append(el('div', { className: 'card muted', textContent: 'طريقة الحساب: ' + (C.methods.find((x) => x[0] === S.effectiveMethod) || ['', S.effectiveMethod])[1] + (S.settings.hanafi ? ' • العصر حنفي' : '') }));
  // post-prayer card for 45 minutes after each prayer (like the Android POSTPRAYERBTN)
  const now0 = Date.now();
  let lastP = -1, lastPAt = 0;
  [0, 2, 3, 4, 5].forEach((i) => { if (S.today[i] <= now0) { lastP = i; lastPAt = S.today[i]; } });
  if (lastP >= 0 && now0 - lastPAt <= 45 * 60000) {
    m.append(el('div', { className: 'card', style: 'text-align:center' },
      el('button', { className: 'big', textContent: '🕌  أذكار بعد الصلاة', onclick: () => go('postprayer') }),
      el('div', { className: 'muted', textContent: 'بعد صلاة ' + NAMES[lastP] + ' — الاستغفار والتسبيح ٣٣ والدعاء' })));
  }
  // adhan self-download card: shows only while the recordings are not on the device yet
  const adh = el('div', { className: 'card', hidden: true });
  m.append(adh);
  const adhTick = async () => {
    try {
      const a = await api.adhanStatus();
      if (a.ready) { adh.hidden = !a.status && true; if (!a.status) adh.replaceChildren(); else adh.replaceChildren(el('b', { textContent: '✅ تم تنزيل صوت الأذان' }), el('div', { className: 'muted', textContent: 'الأذان يعمل الآن بدون إنترنت' })); return; }
      adh.hidden = false;
      adh.replaceChildren(el('b', { textContent: '⏳ تنزيل صوت الأذان' + (a.percent >= 0 ? ' ' + AR(a.percent) + '٪' : '') }),
        el('div', { className: 'muted', textContent: a.status || 'يبدأ تلقائيًا مرة واحدة، ويبقى على الجهاز بعدها ويعمل بدون إنترنت' }));
    } catch (e) {}
  };
  adhTick(); const adhTimer = setInterval(adhTick, 3000);
  setTimeout(() => clearInterval(adhTimer), 15 * 60000);
  m.append(el('div', { className: 'card' }, dedEl(), el('p', { className: 'dhikr', style: 'font-size:20px;text-align:center', textContent: D.adhkar.duaDeceased })));
  m.append(el('div', { className: 'row' },
    el('button', { textContent: '🎙️ دعاء جميل جدًا', onclick: () => go('dua') }),
    el('button', { className: 'alt', textContent: '⚖️ المذاهب الأربعة', onclick: () => go('madhahib') })));
  m.append(el('div', { className: 'row' }, el('button', { className: 'alt', textContent: 'تجربة شاشة الصلاة', onclick: () => api.testLock() }), el('button', { className: 'alt', textContent: 'تجربة تذكير الذكر', onclick: () => api.testPopup() })));
  const tick = () => {
    const now = Date.now(); let left = S.nextAt - now;
    if (left < -1000) { refresh().then(() => { if (tab === 'home') go('home'); }); return; }
    left = Math.max(0, Math.floor(left / 1000));
    const h = Math.floor(left / 3600), mi = Math.floor(left / 60) % 60, s = left % 60;
    cd.textContent = [h, mi, s].map((x) => String(x).padStart(2, '0')).join(':');
    nm.textContent = NAMES[S.next]; tm.textContent = fmt(S.nextAt);
    document.querySelectorAll('.times div').forEach((d, i) => d.classList.toggle('nx', i === S.next));
    lockMsg.textContent = !S.settings.masterOn ? 'شاشة التذكير متوقفة' : 'شاشة التذكير قبل الأذان بـ ' + AR(S.settings.leadMinutes) + ' د';
  };
  tick(); timer = setInterval(tick, 1000);
}

// ---------------------------------------------------------------- quran
let bm = null; try { bm = JSON.parse(localStorage.getItem('bm') || 'null'); } catch (e) { bm = null; }
function basmala() { return D.quran['1'][0].trim(); }
function ayahText(sura, i) {
  let v = D.quran[sura][i];
  if (i === 0 && sura !== 1 && sura !== 9) { const b = basmala(), end = b.substring(b.lastIndexOf(' ') + 1) + ' ', k = v.indexOf(end); if (k > 0) v = v.substring(k + end.length); }
  return v;
}
function chapterUrl(r, s) { return r.pattern.replace('{NNN}', String(s).padStart(3, '0')); }
function verseUrl(v, s, a) { return (v[1] === 'H' ? D.reciters.HOST : D.reciters.MIRROR) + v[2] + '/' + String(s).padStart(3, '0') + String(a).padStart(3, '0') + '.mp3'; }
let surahAudio = null;
function stopSurah() { if (surahAudio) { try { surahAudio.pause(); } catch (e) {} surahAudio = null; } document.querySelectorAll('.playing').forEach((b) => { b.classList.remove('playing'); b.textContent = '▶ استماع'; }); }
async function playSurah(btn, sura) {
  if (btn.classList.contains('playing')) { stopSurah(); return; }
  stopSurah(); stopAudio();
  sura = +sura;
  if (!Number.isInteger(sura) || sura < 1 || sura > 114) { btn.textContent = 'رقم سورة غير صالح: ' + AR(sura); return; }
  const r = D.reciters.chapterReciters.find((x) => x.id === (S.settings.reciter || 'alafasy')) || D.reciters.chapterReciters[0];
  let src = await api.audioFile(r.id, sura);
  const local = !!src;
  if (!src) src = chapterUrl(r, sura);
  const fail = (why) => { stopSurah(); btn.textContent = 'تعذّر تشغيل سورة ' + D.suras[sura - 1].name + ' (' + AR(sura) + '): ' + why; };
  surahAudio = new Audio(src);
  btn.classList.add('playing'); btn.textContent = '■ إيقاف';
  surahAudio.onended = stopSurah;
  surahAudio.onerror = () => {
    const c = surahAudio && surahAudio.error ? surahAudio.error.code : '؟';
    fail(local ? 'الملف المُنزّل ناقص أو تالف (رمز ' + AR(c) + '). أعد تنزيله من «إدارة التنزيلات»' : 'تعذّر تحميل التلاوة من الإنترنت (رمز ' + AR(c) + ')');
  };
  surahAudio.play().catch((e2) => fail('المشغّل رفض التشغيل' + (e2 && e2.message ? ' (' + e2.message + ')' : '')));
}
function quran(m) {
  m.append(el('h2', { textContent: 'القرآن الكريم' }));
  // reciter choice (chapter recitations, same catalogue as the Android app)
  const rs = el('select');
  D.reciters.chapterReciters.forEach((r) => rs.append(el('option', { value: r.id, textContent: r.name, selected: r.id === (S.settings.reciter || 'alafasy') })));
  rs.onchange = () => api.setSettings({ reciter: rs.value }).then((s) => { S = s; });
  m.append(el('div', { className: 'card' }, el('b', { textContent: 'القارئ في المصحف: ' }), rs,
    el('div', { className: 'row' }, el('button', { className: 'alt', textContent: '⬇ إدارة التنزيلات (استماع بدون إنترنت)', onclick: () => downloadsScreen($('#main')) })),
    el('div', { className: 'muted', textContent: D.reciters.AUDIO_CREDIT })));
  const row = el('div', { className: 'row' });
  const pg = el('input', { type: 'number', min: 1, max: 604, placeholder: 'رقم الصفحة', id: 'pgin' });
  row.append(pg, el('button', { textContent: 'اذهب', onclick: () => { const n = +pg.value; if (n >= 1 && n <= 604) page(n); } }));
  if (bm) row.append(el('button', { className: 'gold', textContent: 'متابعة من العلامة (صفحة ' + AR(bm) + ')', onclick: () => page(bm) }));
  m.append(row);
  const list = el('div', { className: 'list' });
  D.suras.forEach((s) => list.append(el('a', { textContent: AR(s.n) + '. سورة ' + s.name + ' (' + AR(s.cnt) + ' آية، ' + (s.type === 'Meccan' ? 'مكية' : 'مدنية') + ')', onclick: () => page(pageOf(s.n, 1)) })));
  m.append(list);
}
function pageOf(s, a) { let p = 1; for (let i = 0; i < D.pages.length; i++) { const [ps, pa] = D.pages[i]; if (ps < s || (ps === s && pa <= a)) p = i + 1; else break; } return p; }
function page(n) {
  tab = 'quran'; stopAudio(); stopSurah();
  const m = $('#main'); m.replaceChildren(); m.scrollTop = 0;
  const start = D.pages[n - 1], end = D.pages[n] || [115, 1];
  const box = el('div', { className: 'mushaf' }), taf = el('div', { className: 'tafsir', hidden: true });
  let s = start[0], a = start[1];
  const cur = el('p', { style: 'text-align:justify;margin:0' }); let cont = cur;
  box.append(cur);
  while (s < end[0] || (s === end[0] && a < end[1])) {
    const ayas = D.quran[s]; if (!ayas || a > ayas.length) { s++; a = 1; continue; }
    if (a === 1) {
      const shRow = el('div', { className: 'sh' }, 'سورة ' + D.suras[s - 1].name + ' ');
      const pbtn = el('button', { className: 'alt', style: 'font-size:12px;padding:2px 10px', textContent: '▶ استماع' });
      pbtn.dataset.sura = String(s); // bound to THIS heading's sura; `s` keeps advancing while the page is built
      pbtn.onclick = () => playSurah(pbtn, +pbtn.dataset.sura);
      shRow.append(pbtn);
      box.append(shRow);
      if (s !== 1 && s !== 9) box.append(el('div', { className: 'bs', textContent: basmala() }));
      cont = el('p', { style: 'margin:0' }); box.append(cont);
    }
    const ss = s, aa = a;
    const sp = el('span', { className: 'ay' }, ayahText(ss, aa - 1) + ' ', el('span', { className: 'no', textContent: '﴿' + AR(aa) + '﴾ ' }));
    sp.onclick = () => {
      document.querySelectorAll('.ay.sel').forEach((x) => x.classList.remove('sel')); sp.classList.add('sel');
      taf.hidden = false; taf.style.whiteSpace = 'pre-wrap';
      const vSel = el('select');
      D.reciters.verseReciters.forEach((v, vi) => vSel.append(el('option', { value: vi, textContent: v[0], selected: vi === (S.settings.reciterVerse || 0) })));
      vSel.onchange = () => api.setSettings({ reciterVerse: +vSel.value }).then((x) => { S = x; });
      const vBtn = el('button', { className: 'alt', textContent: '▶ استماع للآية' });
      vBtn.onclick = () => {
        if (vBtn.classList.contains('playing')) { stopAudio(); return; }
        stopAudio();
        const v = D.reciters.verseReciters[+vSel.value];
        audio = new Audio(verseUrl(v, ss, aa));
        vBtn.classList.add('playing'); vBtn.textContent = '■ إيقاف';
        audio.onended = stopAudio; audio.onerror = () => { stopAudio(); vBtn.textContent = 'الصوت يحتاج اتصالًا بالإنترنت'; };
        audio.play().catch((e2) => { stopAudio(); vBtn.textContent = 'تعذّر تشغيل الصوت' + (e2 && e2.message ? ': ' + e2.message : ''); });
      };
      taf.replaceChildren(document.createTextNode('التفسير الميسر، سورة ' + D.suras[ss - 1].name + ' آية ' + AR(aa) + ':\n' + ((D.muy[ss] || [])[aa - 1] || '') + '\n'), el('div', { className: 'row' }, vBtn, vSel));
    };
    cont.append(sp); a++;
  }
  const bar = el('div', { className: 'row' },
    el('button', { className: 'alt', textContent: '→ الصفحة السابقة', disabled: n <= 1, onclick: () => page(n - 1) }),
    el('b', { textContent: 'صفحة ' + AR(n) + ' / ' + AR(604) }),
    el('button', { className: 'alt', textContent: 'الصفحة التالية ←', disabled: n >= 604, onclick: () => page(n + 1) }),
    el('button', { className: 'gold', textContent: bm === n ? '✔ علامة هنا' : 'ضع علامة', onclick: (e) => { bm = n; localStorage.setItem('bm', JSON.stringify(n)); e.target.textContent = '✔ علامة هنا'; } }),
    el('button', { className: 'alt', textContent: 'الفهرس', onclick: () => go('quran') }));
  m.append(bar, el('div', { className: 'muted', textContent: 'اضغط على أي آية لعرض التفسير الميسر.' }), box, taf, bar.cloneNode(false));
  viewSet('page:' + n);
}

// ---------------------------------------------------------------- adhkar
function adhkar(m) {
  m.append(el('h2', { textContent: 'الأذكار' }));
  const row = el('div', { className: 'row' },
    el('button', { textContent: 'أذكار الصباح', onclick: () => showDhikrList('أذكار الصباح', D.adhkarMe.m) }),
    el('button', { textContent: 'أذكار المساء', onclick: () => showDhikrList('أذكار المساء', D.adhkarMe.e) }));
  m.append(row);
  m.append(el('div', { className: 'row' },
    el('button', { className: 'gold', textContent: '🕌 أذكار بعد الصلاة', onclick: () => go('postprayer') }),
    el('button', { textContent: '🎙️ دعاء جميل جدًا', onclick: () => go('dua') })));
  m.append(el('h2', { textContent: 'حصن المسلم (مع الصوت)' }));
  const list = el('div', { className: 'list' });
  Object.entries(D.credits.CHAPTER_TITLES).forEach(([k, t]) => list.append(el('a', { textContent: t, onclick: () => showList(t, D.hisn[k].map((x) => x.t), D.hisn[k].map((x) => x.u)) })));
  m.append(list, el('div', { className: 'muted', textContent: 'الصوت يحتاج اتصالًا بالإنترنت. الأذكار الصوتية من OpenDua بصوت الشيخ محمد جمعة (CC BY 4.0).' }));
}
function showDhikrList(title, items) {
  stopAudio(); const m = $('#main'); m.replaceChildren();
  m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => go('adhkar') }), el('h2', { textContent: title }));
  items.forEach((it) => {
    const cd = el('div', { className: 'card' });
    cd.append(el('div', { className: 'dhikr', textContent: it.t }));
    const meta = [];
    if (it.n && it.n > 1) meta.push('تُقال ' + AR(it.n) + ' مرات');
    if (it.ref) meta.push(it.ref);
    if (meta.length) cd.append(el('div', { className: 'muted', textContent: meta.join(' • ') }));
    if (it.note) cd.append(el('div', { className: 'muted', textContent: it.note }));
    if (it.u) cd.append(playBtn(it.u));
    m.append(cd);
  });
  viewSet('adhkar:' + title);
}
function showList(title, texts, urls) {
  stopAudio(); const m = $('#main'); m.replaceChildren();
  m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => go('adhkar') }), el('h2', { textContent: title }));
  texts.forEach((t, i) => m.append(el('div', { className: 'card' }, el('div', { className: 'dhikr', textContent: t }), urls && urls[i] ? playBtn(urls[i]) : '')));
  viewSet('hisn:' + title);
}


// ---------------------------------------------------------------- post-prayer adhkar (counter steps)
function postprayerScreen(m) {
  stopAudio();
  const sec = sessionStorage.getItem('pp_sec');
  if (sec !== 'sunnah' && sec !== 'masjid') {
    m.replaceChildren();
    m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => go('adhkar') }),
      el('h2', { textContent: 'أذكار بعد الصلاة' }));
    m.append(el('div', { className: 'card', style: 'text-align:center' },
      el('button', { className: 'big', textContent: 'أذكار السنة', onclick: () => { sessionStorage.setItem('pp_sec', 'sunnah'); postprayerScreen(m); } }),
      el('div', { className: 'muted', textContent: 'الأذكار الثابتة بعد الصلاة بالدليل' })));
    m.append(el('div', { className: 'card', style: 'text-align:center' },
      el('button', { className: 'big', textContent: 'أدعية مستحبة', onclick: () => { sessionStorage.setItem('pp_sec', 'masjid'); postprayerScreen(m); } }),
      el('div', { className: 'muted', textContent: 'أدعية مسجد أبو الحجاج بعد الصلاة' })));
    viewSet('pp:menu');
    return;
  }
  const isSunnah = sec === 'sunnah';
  const idxKey = isSunnah ? 'pp_idx_sunnah' : 'pp_idx_masjid';
  let idx = +(sessionStorage.getItem(idxKey) || 0);
  let cnt = 0;
  let lastP = -1;
  if (isSunnah) {
    const now0 = Date.now();
    [0, 2, 3, 4, 5].forEach((i) => { if (S.today[i] <= now0) lastP = i; });
    if (lastP === -1) lastP = 5;
  }
  const src = isSunnah ? D.postprayerSunnah : D.postprayer;
  const steps = isSunnah ? src.filter((it) => !it.fajrOnly || lastP === 0) : src;
  const draw = () => {
    m.replaceChildren();
    m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => { sessionStorage.removeItem('pp_sec'); postprayerScreen(m); } }),
      el('h2', { textContent: isSunnah ? 'أذكار السنة بعد الصلاة' : 'أدعية مستحبة' }));
    if (!isSunnah) m.append(el('div', { className: 'muted', style: 'font-size:12px', textContent: 'أدعية مسجد أبو الحجاج بعد الصلاة' }));
    m.append(el('div', { className: 'muted', textContent: 'خطوة ' + AR(idx + 1) + ' من ' + AR(steps.length) }));
    if (idx >= steps.length) {
      m.append(el('div', { className: 'card', style: 'text-align:center' }, el('div', { className: 'dhikr', textContent: 'تمّت الأذكار، تقبّل الله طاعتكم 🤲🤍' }),
        el('button', { textContent: 'ابدأ من جديد', onclick: () => { sessionStorage.setItem(idxKey, '0'); postprayerScreen(m); } })));
      viewSet('pp:' + sec + ':' + idx);
      return;
    }
    const it = steps[idx];
    const need = it.fm10 ? ((lastP === 0 || lastP === 4) ? 10 : 1) : (it.n || 1);
    const btn = el('button', { className: 'big', textContent: 'اضغط عند كل مرة' });
    const cnum = el('div', { className: 'n', textContent: AR(0) + ' / ' + AR(need) });
    btn.onclick = () => {
      cnt++;
      if (cnt >= need) { idx++; sessionStorage.setItem(idxKey, String(idx)); cnt = 0; draw(); return; }
      cnum.textContent = AR(cnt) + ' / ' + AR(need);
    };
    m.append(el('div', { className: 'card', style: 'text-align:center' },
      el('b', { textContent: it.t }),
      el('div', { className: 'dhikr', textContent: it.ar }),
      it.s ? el('div', { className: 'muted', textContent: it.s }) : '',
      cnum, btn));
    viewSet('pp:' + sec + ':' + idx);
  };
  draw();
}

// ---------------------------------------------------------------- madhahib
function madhahibScreen(m) {
  m.append(el('h2', { textContent: 'المذاهب الأربعة' }));
  const open = (mm) => {
    stopAudio(); m.replaceChildren();
    m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => go('madhahib') }),
      el('h2', { textContent: mm.school }),
      el('div', { className: 'card' }, el('b', { textContent: mm.imam }),
        el('div', { className: 'small', textContent: mm.fullName + '\n' + mm.life + '\n' + mm.standing })),
      el('div', { className: 'card' }, el('b', { textContent: 'المذهب' }),
        el('div', { className: 'small', textContent: mm.definition + '\n\nطريقة الاستدلال: ' + mm.method + '\n\nما يميزه: ' + mm.distinctive })),
      el('div', { className: 'muted', textContent: 'المصادر: ' + mm.sources }));
    viewSet('mh:' + mm.school);
  };
  const list = el('div', { className: 'list' });
  D.madhahib.forEach((mm) => list.append(el('a', { textContent: mm.school + ' — ' + mm.imam, onclick: () => open(mm) })));
  m.append(list);
}

// ---------------------------------------------------------------- dua (bundled recording, plays offline)
function duaScreen(m) {
  const au = el('audio', { controls: true, src: 'dua_jameel.m4a', style: 'width:100%;direction:ltr' });
  au.onloadedmetadata = () => { au.playbackRate = +S.settings.playSpeed || 1.25; };
  m.append(el('h2', { textContent: 'دعاء جميل جدًا' }),
    el('div', { className: 'card', style: 'text-align:center' },
      el('b', { style: 'font-size:20px', textContent: 'صوت الإمام: مبارك علي' }),
      el('div', { className: 'muted', textContent: '( بارك الله فيه🤲🤍 )' }),
      au,
      el('div', { className: 'muted', textContent: 'يعمل بدون إنترنت.' })));
  viewSet('dua');
}

// ---------------------------------------------------------------- downloads manager
function downloadsScreen(m) {
  stopAudio();
  m.append(el('button', { className: 'alt', textContent: '→ رجوع', onclick: () => go('quran') }),
    el('h2', { textContent: 'تنزيل التلاوات للاستماع بدون إنترنت' }),
    el('div', { className: 'muted', textContent: D.reciters.AUDIO_CREDIT }));
  const rs = el('select');
  D.reciters.chapterReciters.forEach((r) => rs.append(el('option', { value: r.id, textContent: r.name, selected: r.id === (S.settings.reciter || 'alafasy') })));
  rs.onchange = () => drawList();
  m.append(el('div', { className: 'card' }, rs));
  const box = el('div');
  m.append(box);
  const prog = {};
  api.onAudioProgress((d) => {
    if (d.kind !== 'dl') return;
    const p = d.payload;
    if (p.id !== rs.value || !p.sura) return;
    prog[p.sura] = p;
    const row = document.querySelector('#dlrow-' + p.sura);
    if (row) row.querySelector('.pct').textContent = p.state === 'done' ? '✔' : (p.state === 'error' ? 'تعذر، أعد المحاولة' : AR(p.pct) + '٪');
    if (p.state === 'done') drawList();
  });
  async function drawList() {
    const id = rs.value;
    const r = D.reciters.chapterReciters.find((x) => x.id === id);
    const info = await api.audioDownloaded(id);
    const have = new Set(info.surahs);
    box.replaceChildren();
    box.append(el('div', { className: 'card' },
      el('b', { textContent: 'المُنزَّل: ' + AR(info.surahs.length) + ' / ١١٤ سورة (' + (info.bytes / 1048576).toFixed(0) + ' ميجا)' + (r.bytes ? ' — المجموع الكامل ~' + (r.bytes / 1073741824).toFixed(1) + ' جيجا' : '') }),
      el('div', { className: 'row' },
        el('button', { textContent: '⬇ تنزيل الكل', onclick: () => { api.audioDlAll(id); drawList(); } }),
        el('button', { className: 'alt', textContent: 'إيقاف التنزيل', onclick: () => api.audioCancel(id) }),
        el('button', { className: 'gold', textContent: 'حذف كل التنزيلات', onclick: async () => { await api.audioRm(id, 0); drawList(); } }))));
    const list = el('div', { className: 'list' });
    D.suras.forEach((su) => {
      const has = have.has(su.n);
      const row = el('a', { id: 'dlrow-' + su.n });
      row.append(el('span', { textContent: AR(su.n) + '. ' + su.name }));
      row.append(el('span', { className: 'pct', textContent: has ? '✔' : '' }));
      row.onclick = async () => {
        if (have.has(su.n)) { await api.audioRm(id, su.n); } else { await api.audioDl(id, su.n); }
        drawList();
      };
      list.append(row);
    });
    box.append(list);
    viewRestore();
  }
  drawList();
  viewSet('dl');
}

// ---------------------------------------------------------------- tasbeeh
function tasbeeh(m) {
  let n = +(localStorage.getItem('tasbeeh') || 0);
  const num = el('div', { className: 'n' }), msg = el('div', { className: 'dhikr', style: 'font-size:20px' });
  const draw = (tap) => { num.textContent = AR(n); localStorage.setItem('tasbeeh', n); msg.textContent = tap && n > 0 && n % 100 === 0 ? 'كملت ' + AR(n) + ' تسبيحة\nاللهم الثبات لك ولنا حتى الممات 🤲🤍' : ''; };
  m.append(el('div', { className: 'tasbeeh' }, el('h2', { textContent: 'المسبحة الإلكترونية' }), num,
    el('button', { className: 'big', id: 'tsb', textContent: 'سبّح', onclick: () => { n++; draw(true); } }), el('p'),
    el('button', { className: 'alt', textContent: 'تصفير', onclick: () => { n = 0; draw(false); } }), msg));
  draw(false);
}

// ---------------------------------------------------------------- qibla
function qibla(m) {
  const b = Prayer.qiblaBearing(S.settings.lat, S.settings.lng), d = Prayer.distanceKm(S.settings.lat, S.settings.lng);
  const dial = el('div', { className: 'dial' }, el('i', { style: 'transform:rotate(' + b + 'deg)' }),
    el('u', { textContent: 'شمال', style: 'top:6px;left:50%;transform:translateX(-50%)' }), el('u', { textContent: 'شرق', style: 'right:10px;top:50%' }),
    el('u', { textContent: 'جنوب', style: 'bottom:6px;left:50%;transform:translateX(-50%)' }), el('u', { textContent: 'غرب', style: 'left:10px;top:50%' }));
  m.append(el('div', { className: 'tasbeeh' }, el('h2', { textContent: 'اتجاه القبلة' }),
    el('div', { className: 'card' }, 'من ' + S.settings.city + ': ' + AR(Math.round(b)) + '° من الشمال في اتجاه عقارب الساعة\nالمسافة إلى الكعبة: ' + AR(Math.round(d)) + ' كم'), dial,
    el('div', { className: 'muted', textContent: 'الإبرة تشير إلى القبلة بالنسبة للشمال الحقيقي. الحاسوب ليس فيه بوصلة، فاستعن ببوصلة هاتفك أو ببوصلة موثوقة وطابق الزاوية.' })));
}

// ---------------------------------------------------------------- settings
const adhanTestMsg = el('div', { className: 'muted' });
function adhanTestBtn(label, kind) {
  const b = el('button', { className: 'alt', textContent: label });
  b.onclick = async () => {
    if (b.dataset.on === '1') { stopAudio(); b.dataset.on = ''; b.textContent = label; adhanTestMsg.textContent = ''; return; }
    stopAudio(); document.querySelectorAll('[data-on="1"]').forEach((x) => { x.dataset.on = ''; });
    const r = await api.adhanTestSrc(kind);
    if (!r || !r.src) { adhanTestMsg.textContent = 'الصوت لم يكتمل تنزيله بعد. يحتاج إنترنت مرة واحدة. جارٍ التنزيل، جرّب بعد قليل.'; return; }
    adhanTestMsg.textContent = r.label + ' (اضغط الزر مرة أخرى للإيقاف)';
    audio = new Audio(r.src); b.dataset.on = '1'; b.textContent = 'إيقاف';
    const done = () => { if (b.dataset.on === '1') { b.dataset.on = ''; b.textContent = label; adhanTestMsg.textContent = ''; } };
    audio.onended = done; audio.onpause = done;
    audio.play().catch((e2) => { done(); adhanTestMsg.textContent = 'تعذّر تشغيل الصوت' + (e2 && e2.message ? ': ' + e2.message : ''); });
  };
  return b;
}
function numField(key, min, max, fallback, props) {
  const i = el('input', Object.assign({ type: 'number', min, max }, props || {}));
  const shown = () => { const v = +S.settings[key]; return Number.isFinite(v) && v >= min && v <= max ? v : fallback; };
  i.value = shown();
  i.onchange = async () => { const raw = i.value === '' ? NaN : +i.value; S = await api.setSettings({ [key]: Number.isFinite(raw) ? raw : fallback }); i.value = shown(); };
  return i;
}
function settings(m) {
  const s = S.settings;
  const set = async (p) => { S = await api.setSettings(p); };
  m.append(el('h2', { textContent: 'الإعدادات' }));
  const sw = (label, key, extra) => { const c = el('input', { type: 'checkbox', checked: !!s[key], onchange: async () => { await set({ [key]: c.checked }); if (extra) extra(); } }); return el('label', { className: 'sw' }, c, label); };
  m.append(el('div', { className: 'card' }, sw('تفعيل شاشة التذكير قبل الأذان', 'masterOn'), sw('تشغيل مع بدء ويندوز (يعمل في الخلفية)', 'autostart')));
  // location
  const cs = el('select', { id: 'country' }), ct = el('select', { id: 'city' });
  C.countries.forEach((c) => cs.append(el('option', { value: c[0], textContent: c[1], selected: c[0] === s.country })));
  const fillCities = () => { ct.replaceChildren(); (C.cities[cs.value] || []).forEach((c, i) => ct.append(el('option', { value: i, textContent: c[0], selected: c[0] === s.city && cs.value === s.country }))); };
  fillCities();
  cs.onchange = () => { fillCities(); ct.onchange(); };
  ct.onchange = async () => { const c = (C.cities[cs.value] || [])[+ct.value]; if (c) { await set({ country: cs.value, city: c[0], lat: c[1], lng: c[2] }); } };
  const ms = el('select', { id: 'method' }); C.methods.forEach((x) => ms.append(el('option', { value: x[0], textContent: x[1], selected: x[0] === s.method })));
  ms.onchange = () => set({ method: ms.value }); ms.disabled = s.methodAuto;
  m.append(el('div', { className: 'card' }, el('b', { textContent: 'الموقع وطريقة الحساب' }), el('div', { className: 'row' }, cs, ct),
    el('label', { className: 'sw' }, el('input', { type: 'checkbox', checked: s.methodAuto, onchange: async (e) => { ms.disabled = e.target.checked; await set({ methodAuto: e.target.checked }); } }), 'اختيار الطريقة تلقائيًا حسب الدولة'), ms,
    sw('العصر بالمذهب الحنفي (ظل مثلين)', 'hanafi'),
    el('div', { className: 'row' }, 'التنبيه قبل الأذان بـ', numField('leadMinutes', 1, 60, 5, { id: 'lead' }), 'دقيقة')));
  const offCard = el('div', { className: 'card' }, el('b', { textContent: 'تعديل المواقيت يدويًا (بالدقائق)' }));
  [0, 1, 2, 3, 4, 5].forEach((i) => {
    const inp = el('input', { type: 'number', min: -240, max: 240, value: (s.offsets || [])[i] || 0, style: 'width:80px' });
    inp.onchange = async () => {
      const arr = (S.settings.offsets || [0, 0, 0, 0, 0, 0]).slice();
      const v = Math.round(+inp.value);
      arr[i] = Number.isFinite(v) ? Math.max(-240, Math.min(240, v)) : 0;
      await set({ offsets: arr });
      inp.value = S.settings.offsets[i];
    };
    offCard.append(el('div', { className: 'row' }, NAMES[i] + ': ', inp, ' دقيقة'));
  });
  offCard.append(el('div', { className: 'row' }, el('button', { className: 'alt', textContent: '↩ إعادة كل المواقيت للحساب التلقائي', onclick: async () => { await set({ offsets: [0, 0, 0, 0, 0, 0] }); go('settings'); } })),
    el('div', { className: 'muted', textContent: 'رقم موجب يؤخّر الوقت بالدقائق، ورقم سالب يقدّمه. يُحفظ فورًا ويُطبَّق على المواقيت المعروضة وشاشة التذكير والأذان.' }));
  m.append(offCard);
  const pr = el('div', { className: 'card' }, el('b', { textContent: 'الصلوات التي تظهر لها شاشة التذكير' }));
  [0, 2, 3, 4, 5].forEach((i) => pr.append(el('label', { className: 'sw' }, el('input', { type: 'checkbox', checked: !!s.prayers[i], onchange: (e) => { const p = S.settings.prayers.slice(); p[i] = e.target.checked; set({ prayers: p }); } }), NAMES[i])));
  m.append(pr);
  // adhan sound + Fajr voice (same recordings as the Android app, downloaded once)
  const fajrRow = el('div', { className: 'row' });
  [['0', 'مشاري راشد العفاسي'], ['1', 'الشيخ علي ملا (الحرم المكي)']].forEach(([v, t]) => {
    const r = el('input', { type: 'radio', name: 'fajrvoice', checked: String(s.adhanFajrVoice || 0) === v });
    r.onchange = async () => { await set({ adhanFajrVoice: +v }); };
    fajrRow.append(el('label', { className: 'sw' }, r, t));
  });
  m.append(el('div', { className: 'card' }, el('b', { textContent: 'الأذان' }),
    sw('تشغيل صوت الأذان وقت كل صلاة', 'adhanOn'),
    el('div', { textContent: 'صوت أذان الفجر:' }), fajrRow,
    el('div', { className: 'muted', textContent: 'باقي الصلوات بصوت عمر هشام العربي. الصوت المختار يُنزَّل مرة واحدة ويبقى على الجهاز بعدها فيعمل بدون إنترنت. التسجيلات وصلت من صاحب التطبيق، ويُحذف أي محتوى فورًا بطلب صاحب الحق.' }),
    el('div', { className: 'row' }, adhanTestBtn('تجربة أذان الفجر (الصوت المختار)', 'fajr'), adhanTestBtn('تجربة أذان باقي الصلوات', 'other')),
    adhanTestMsg));
  m.append(el('div', { className: 'card' },
    sw('تذكير السنن الراتبة قبل الصلاة', 'sunnahOn'),
    el('div', { className: 'row' }, 'قبل الأذان بـ', numField('sunnahMin', 1, 60, 10), 'دقيقة'),
    el('div', { className: 'muted', textContent: 'الفجر: ركعتان قبلها، الظهر: ٤ قبلها و٢ بعدها، المغرب: ٢ بعدها، العشاء: ٢ بعدها (رواه الترمذي، حديث ٤١٥).' })));
  const spdSel = el('select', { id: 'playspeed' });
  [[1, '1.0x'], [1.25, '1.25x'], [1.5, '1.5x'], [1.75, '1.75x']].forEach(([v, t]) => spdSel.append(el('option', { value: v, textContent: t, selected: +s.playSpeed === v })));
  spdSel.onchange = () => set({ playSpeed: +spdSel.value });
  const dhikrChoices = el('div');
  m.append(el('div', { className: 'card' }, el('b', { textContent: 'ذكر دوري (نافذة صغيرة بنص وصوت)' }), sw('تفعيل الذكر الدوري', 'intervalOn'), sw('تشغيل الصوت مع الذكر', 'intervalSound'),
    el('div', { className: 'row' }, 'كل', numField('intervalMin', 1, 1440, 5), 'دقيقة، من الساعة',
      numField('intervalFrom', 0, 23, 8), 'إلى', numField('intervalTo', 0, 24, 22)),
    sw('كل الأذكار بالتناوب', 'intervalRotate'),
    el('div', { className: 'muted', textContent: 'كل الأذكار بالتناوب: في كل موعد يظهر ذكر مختلف لوحده (وإلا يظهر الذكر المختار فقط).' }),
    el('div', { className: 'muted', textContent: 'وضع التناوب: كل موعد ذكر مختلف. اللي له تسجيل يتسمع بصوت الشيخ، والباقي نص فقط.' }),
    dhikrChoices,
    el('div', { className: 'row' }, el('button', { className: 'alt', textContent: 'جرّب ذكرًا الآن', onclick: () => api.dhikrPreview() })),
    sw('تذكير أذكار الصباح والمساء بعد الفجر والعصر', 'adhkarReminders'),
    el('div', { className: 'row' }, 'سرعة صوت الأذكار: ', spdSel),
    el('div', { className: 'muted', textContent: 'تغيير السرعة يتم في المشغل فقط، ولا يعدّل ملفات التسجيل. طبقة الصوت تبقى كما هي.' })));
  api.dhikrChoices().then((list) => {
    const sel = el('select', { id: 'dhikr-choice' });
    list.forEach((d) => sel.append(el('option', { value: d.i, textContent: d.text + (d.url ? '' : ' — نص فقط'), selected: d.i === (+S.settings.intervalChoice || 0) })));
    sel.onchange = async () => { await set({ intervalChoice: +sel.value }); };
    dhikrChoices.append(el('div', { className: 'row' }, el('span', { className: 'muted', textContent: 'اختيار الذكر (مع صوت الشيخ):' }), sel));
  }).catch(() => { /* ignore */ });
  m.append(el('div', { className: 'card' }, el('div', { className: 'row' }, el('button', { textContent: 'تجربة شاشة الصلاة', onclick: () => api.testLock() }), el('button', { className: 'alt', textContent: 'تجربة تذكير الذكر', onclick: () => api.testPopup() }), el('button', { className: 'gold', textContent: 'إغلاق التطبيق تمامًا', onclick: () => api.quit() })),
    el('div', { className: 'muted', textContent: 'زر الإغلاق (×) يخفي النافذة فقط ويبقى التطبيق في الخلفية. استخدم "إغلاق التطبيق تمامًا" أو أيقونة الساعة ثم "خروج". ويمكنك أيضًا إزالة التشغيل التلقائي من هنا أو من إعدادات ويندوز > التطبيقات > بدء التشغيل.' })));
}

// ---------------------------------------------------------------- first-run setup
function setup(m) {
  document.querySelectorAll('nav button').forEach((b) => b.classList.remove('on'));
  const auto = el('input', { type: 'checkbox', checked: true });
  m.append(el('div', { className: 'hero' }, el('div', { className: 'nm', textContent: 'نعمه' }), dedEl('ded', 'color:#fff')),
    el('div', { className: 'card' }, el('p', { textContent: 'أهلًا بك. نعمه تطبيق مجاني بلا إعلانات، صدقة جارية. يعرض شاشة تذكير بالصلاة قبل الأذان، وفيها دائمًا زر "تأجيل" وزر "إغلاق"، ولا يتحكم في لوحة المفاتيح.' }),
      el('p', { textContent: 'اختر موقعك من الإعدادات بعد البدء (الافتراضي: الأقصر، مصر).' }),
      el('label', { className: 'sw' }, auto, 'شغّل التطبيق مع بدء ويندوز ليعمل في الخلفية (يمكن تغييره لاحقًا)'),
      el('button', { textContent: 'ابدأ', id: 'start', onclick: async () => { S = await api.setSettings({ setupDone: true, autostart: auto.checked }); go('settings'); } })));
}

// ---------------------------------------------------------------- about
function about(m) {
  const c = D.credits;
  m.append(el('h2', { textContent: 'المصادر والشكر' }),
    el('div', { className: 'card', style: 'text-align:center' }, el('b', { textContent: 'الناشر: محمد سيد نورالدين' })),
    dedEl('card ded'),
    el('div', { className: 'card' }, el('div', { className: 'small', textContent: [c.NOTE, c.CREDIT, c.META_CREDIT, c.TAFSIR_CREDIT, c.ATTRIBUTION, c.WAQF_CREDIT].filter(Boolean).join('\n\n') })),
    el('div', { className: 'card' }, el('div', { className: 'small', textContent: D.reciters.AUDIO_CREDIT + '\n\nأذان الفجر: مشاري راشد العفاسي أو الشيخ علي ملا (الحرم المكي) حسب اختيارك، وباقي الصلوات بصوت عمر هشام العربي — التسجيلات وصلت من صاحب التطبيق، وتُنزَّل مرة واحدة وتعمل بدون إنترنت. البديل المضمّن: تسجيل «Beautiful adhan» لـ Adam-synagda على ويكيميديا كومنز (CC0). يُحذف أي محتوى فورًا بطلب صاحب الحق.\n\nشاشة «دعاء جميل جدًا»: بصوت الإمام مبارك علي، بارك الله فيه (تسجيل أرسله صاحب التطبيق).' })),
    el('div', { className: 'card' }, el('div', { className: 'small', textContent: 'خط القرآن: Amiri Quran (رخصة SIL OFL 1.1).\nمواقيت الصلاة تُحسب على الجهاز بدون إنترنت وتُراجع على مصادر رسمية، فاعتمد تقويم بلدك عند الشك.\nلا تُعطّل أي حماية في جهازك ولا تتجاوز أي تحذير أو حظر تثبيت.' })));
}
init();
