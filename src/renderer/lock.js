'use strict';
let adhanAudio = null;
function stopAdhan() { if (adhanAudio) { try { adhanAudio.pause(); } catch (e) {} adhanAudio = null; const b = document.querySelector('#st'); if (b) b.remove(); } }
api.onAdhan((d) => {
  stopAdhan();
  const src = d && d.src ? d.src : 'adhan_fallback.ogg';
  adhanAudio = new Audio(src);
  adhanAudio.play().catch(() => { adhanAudio = null; });
  const b = document.createElement('button');
  b.id = 'st'; b.className = 'alt'; b.textContent = 'إيقاف الأذان'; b.style.cssText = 'position:fixed;top:14px;right:14px;font-size:14px;padding:8px 14px';
  b.onclick = stopAdhan; document.body.appendChild(b);
});
api.onAudioStop(() => stopAdhan());
const $ = (s) => document.querySelector(s);
const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
let P = null;
api.lockPayload().then((p) => { P = p; if (!p) { api.lockClose(); return; } $('#h').textContent = 'قرب أذان ' + p.name; if (p.test) $('#t').textContent = 'هذه تجربة. اضغط أي زر للإغلاق.'; tick(); setInterval(tick, 500); });
function tick() {
  const left = Math.floor((P.adhanAt - Date.now()) / 1000);
  if (left > 0) { $('#c').textContent = 'متبقي على أذان ' + P.name; $('#cd').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
  else { $('#c').textContent = ''; $('#cd').textContent = 'حان الآن وقت صلاة ' + P.name; $('#cd').style.fontSize = '48px'; $('#cd').style.direction = 'rtl'; }
}
$('#done').onclick = () => { stopAdhan(); api.lockDone(); };
$('#sn').onclick = () => { stopAdhan(); api.lockSnooze(); };
$('#em').onclick = () => { stopAdhan(); api.lockClose(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { stopAdhan(); api.lockClose(); } });
