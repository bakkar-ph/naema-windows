/* Prayer times, Qibla, Hijri and country helpers. Port of the Naema Android code (PrayerTimes.java,
 * CountryData.java, QiblaActivity.bearingTo, Hijri.java). UMD: works in Node and in the browser. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Prayer = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FAJR = 0, SUNRISE = 1, DHUHR = 2, ASR = 3, MAGHRIB = 4, ISHA = 5;
  const NAMES_AR = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];

  const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
  const dsin = (d) => Math.sin(rad(d)), dcos = (d) => Math.cos(rad(d)), dtan = (d) => Math.tan(rad(d));
  const darcsin = (x) => deg(Math.asin(x)), darccos = (x) => deg(Math.acos(x)), darctan2 = (y, x) => deg(Math.atan2(y, x));
  const darccot = (x) => deg(Math.atan(1 / x));
  const fixAngle = (a) => { a %= 360; return a < 0 ? a + 360 : a; };
  const fixHour = (h) => { h %= 24; return h < 0 ? h + 24 : h; };

  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function sunPos(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
    const e = 23.439 - 0.00000036 * D;
    const ra = darctan2(dcos(e) * dsin(L), dcos(L)) / 15.0;
    return { eqt: fixHour(q / 15.0 - fixHour(ra)), decl: darcsin(dsin(e) * dsin(L)) };
  }
  const midDay = (jd) => fixHour(12 - sunPos(jd).eqt);
  function timeForAngle(angle, jd, lat, ccw) {
    const s = sunPos(jd);
    const t = (-dsin(angle) - dsin(s.decl) * dsin(lat)) / (dcos(s.decl) * dcos(lat));
    if (t < -1 || t > 1) return NaN;
    const h = darccos(t) / 15.0, m = midDay(jd);
    return ccw ? m - h : m + h;
  }
  function asrTime(factor, jd, lat) {
    const s = sunPos(jd);
    const angle = -darccot(factor + dtan(Math.abs(lat - s.decl)));
    const t = (-dsin(angle) - dsin(s.decl) * dsin(lat)) / (dcos(s.decl) * dcos(lat));
    if (t < -1 || t > 1) return NaN;
    return midDay(jd) + darccos(t) / 15.0;
  }

  class PrayerTimes {
    constructor() { this.asrFactor = 1; this.setMethod('EGYPT'); }
    setMethod(m) {
      this.ishaIsMinutes = false; this.ishaMinutes = 90; this.dhuhrAdd = 0; this.maghribAdd = 0;
      switch (m) {
        case 'MWL': this.fajrAngle = 18; this.ishaAngle = 17; break;
        case 'ISNA': this.fajrAngle = 15; this.ishaAngle = 15; break;
        case 'UMQ': this.fajrAngle = 18.5; this.ishaIsMinutes = true; this.ishaMinutes = 90; break;
        case 'KARACHI': this.fajrAngle = 18; this.ishaAngle = 18; break;
        case 'GULF': this.fajrAngle = 19.5; this.ishaIsMinutes = true; this.ishaMinutes = 90; break;
        case 'KUWAIT': this.fajrAngle = 18; this.ishaAngle = 17.5; break;
        case 'QATAR': this.fajrAngle = 18; this.ishaIsMinutes = true; this.ishaMinutes = 90; break;
        case 'SINGAPORE': this.fajrAngle = 20; this.ishaAngle = 18; break;
        case 'MOROCCO': this.fajrAngle = 19; this.ishaAngle = 17; this.dhuhrAdd = 5; this.maghribAdd = 5; break;
        case 'TUNISIA': this.fajrAngle = 18; this.ishaAngle = 18; break;
        default: this.fajrAngle = 19.5; this.ishaAngle = 17.5; break; // EGYPT
      }
    }
    raw(y, m, d, lat, lng) {
      const jd = julian(y, m, d) - lng / (15.0 * 24.0);
      const t = new Array(6);
      t[FAJR] = timeForAngle(this.fajrAngle, jd, lat, true);
      t[SUNRISE] = timeForAngle(0.833, jd, lat, true);
      t[DHUHR] = midDay(jd);
      t[ASR] = asrTime(this.asrFactor, jd, lat);
      t[MAGHRIB] = timeForAngle(0.833, jd, lat, false);
      t[ISHA] = this.ishaIsMinutes ? t[MAGHRIB] + this.ishaMinutes / 60.0 : timeForAngle(this.ishaAngle, jd, lat, false);
      t[DHUHR] += this.dhuhrAdd / 60.0; t[MAGHRIB] += this.maghribAdd / 60.0;
      return t;
    }
    /** Hours (local clock) for the six times. offsetHours = UTC offset of the local zone on that date.
     *  High latitudes follow the Muslim World League Fiqh Council decree (as in the Android app). */
    getTimes(y, m, d, lat, lng, offsetHours) {
      const a0 = Math.abs(lat), sgn = lat < 0 ? -1 : 1;
      let a = a0;
      if (a > 66) { lat = sgn * 45; a = 45; }
      const t = this.raw(y, m, d, lat, lng);
      if (a > 48 && (isNaN(t[FAJR]) || isNaN(t[ISHA]))) {
        const r = this.raw(y, m, d, sgn * 45, lng);
        const night45 = fixHour(r[SUNRISE] - r[MAGHRIB]);
        const night = fixHour(t[SUNRISE] - t[MAGHRIB]);
        if (isNaN(t[FAJR])) t[FAJR] = t[SUNRISE] - fixHour(r[SUNRISE] - r[FAJR]) / night45 * night;
        if (isNaN(t[ISHA])) t[ISHA] = t[MAGHRIB] + fixHour(r[ISHA] - r[MAGHRIB]) / night45 * night;
      }
      for (let i = 0; i < 6; i++) t[i] += offsetHours - lng / 15.0;
      return t;
    }
  }

  /** UTC offset in hours of an IANA zone (or the system zone when tz is undefined) at noon of the given date. */
  function tzOffsetHours(y, m, d, tz) {
    const probe = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    if (!tz) return -new Date(y, m - 1, d, 12, 0, 0).getTimezoneOffset() / 60;
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(probe);
    const g = (k) => +parts.find((p) => p.type === k).value;
    const asUTC = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
    return (asUTC - probe.getTime()) / 3600000;
  }

  /** Milliseconds (epoch) for the six times on the local calendar date y-m-d. System zone unless tz is given. */
  function timesMillis(pt, y, m, d, lat, lng, tz) {
    const off = tzOffsetHours(y, m, d, tz);
    const h = pt.getTimes(y, m, d, lat, lng, off);
    // local midnight of that date in the zone: UTC midnight minus the offset
    const midnight = Date.UTC(y, m - 1, d, 0, 0, 0) - off * 3600000;
    return h.map((x) => midnight + Math.round(x * 3600000));
  }

  function methodFor(countries, code) {
    const c = countries.countries.find((x) => x[0] === code);
    return c ? c[2] : 'MWL';
  }

  const KAABA_LAT = 21.4225, KAABA_LNG = 39.8262;
  function qiblaBearing(lat, lng) {
    const p1 = rad(lat), p2 = rad(KAABA_LAT), dl = rad(KAABA_LNG - lng);
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }
  function distanceKm(lat, lng) {
    const R = 6371.0088, p1 = rad(lat), p2 = rad(KAABA_LAT), dp = p2 - p1, dl = rad(KAABA_LNG - lng);
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  function hijriFromGregorian(y, m, d) {
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    const jd = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
    const days = jd - 1948440;
    const year = Math.floor((30 * days + 10646) / 10631);
    let doy = days - (354 * (year - 1) + Math.floor((3 + 11 * year) / 30)) + 1;
    const len = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29];
    if ((11 * year + 14) % 30 < 11) len[11] = 30;
    let mo = 0;
    while (mo < 12 && doy > len[mo]) { doy -= len[mo]; mo++; }
    return { year, month: mo + 1, day: doy };
  }
  const hijriText = (h) => `${h.day} ${HIJRI_MONTHS[h.month - 1]} ${h.year} هـ`;

  return { FAJR, SUNRISE, DHUHR, ASR, MAGHRIB, ISHA, NAMES_AR, PrayerTimes, tzOffsetHours, timesMillis, methodFor, qiblaBearing, distanceKm, hijriFromGregorian, hijriText, KAABA_LAT, KAABA_LNG };
});
