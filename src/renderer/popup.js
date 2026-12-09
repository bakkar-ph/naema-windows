'use strict';
let a = null;
document.getElementById('x').onclick = () => { if (a) a.pause(); api.popupClose(); };
api.onPopup((d) => {
  document.getElementById('t').textContent = d.text;
  if (d.url) { a = new Audio(d.url); if (d.speed) a.playbackRate = d.speed; a.onended = () => api.popupClose(); a.play().catch(() => { /* offline: text only */ }); }
});
