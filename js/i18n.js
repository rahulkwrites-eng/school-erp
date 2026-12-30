/* i18n.js - every word on screen comes from here, in 13 languages.
   I18N_DATA and I18N_WORDS are generated from the i18n/*.tsv files. */
(function (g) {
  'use strict';

  const LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'], ['gu', 'ગુજરાતી'],
    ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['pa', 'ਪੰਜਾਬੀ'], ['or', 'ଓଡ଼ିଆ'], ['as', 'অসমীয়া'], ['ur', 'اردو']];
  const CODES = LANGS.map(l => l[0]);
  let lang = 'en';

  const pick = (row, code) => (row ? (row[CODES.indexOf(code || lang)] || row[0]) : null);

  /* translate into a chosen language (the WhatsApp replies use this) */
  const missing = new Set(); /* keys asked for but not in the tables; the tests read this */
  function tl(code, key, vars) {
    const row = (g.I18N_DATA || {})[key];
    if (!row) missing.add(key);
    let s = pick(row, code) ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k]));
    return s;
  }
  const t = (key, vars) => tl(lang, key, vars);

  /* Translates common school words kept as data (Maths, Tuition Fee, Teacher ...).
     Names of people and anything typed by users stay exactly as entered. */
  function tvl(code, value) {
    if (value === null || value === undefined) return '';
    const row = code === 'en' ? null : (g.I18N_WORDS || {})[String(value).toLowerCase()];
    return pick(row, code) || String(value);
  }
  const tv = value => tvl(lang, value);

  function setLang(code) { lang = CODES.includes(code) ? code : 'en'; }

  const month = n => t('mon' + n);
  const weekday = n => t('wd' + n);
  const weekdayShort = n => t('wds' + n);
  function date(s, short) {
    if (!s) return '';
    const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return String(s);
    return d + ' ' + month(m) + (short ? '' : ' ' + y);
  }
  function monthName(s) {
    if (!s) return '';
    const [y, m] = String(s).split('-').map(Number);
    return month(m) + ' ' + y;
  }
  const money = n => { const v = Math.round(Number(n || 0)); return (v < 0 ? '−₹' : '₹') + Math.abs(v).toLocaleString('en-IN'); };

  g.I18N = { missing, LANGS, CODES, t, tv, tl, tvl, setLang, month, weekday, weekdayShort, date, monthName, money, get lang() { return lang; }, get rtl() { return lang === 'ur'; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
