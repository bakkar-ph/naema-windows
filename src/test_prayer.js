const P = require('./src/prayer.js');
const cases = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
for (const c of cases) {
  const pt = new P.PrayerTimes(); pt.setMethod(c.k); pt.asrFactor = c.school ? 2 : 1;
  const ms = P.timesMillis(pt, c.y, c.m, c.d, c.lat, c.lng, c.tz);
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: c.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  console.log(c.n + '|' + ms.map((x) => f.format(new Date(x))).join(' '));
}
