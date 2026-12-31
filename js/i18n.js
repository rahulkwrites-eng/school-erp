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
  /* a birth date written out in words, as transfer certificates want it: in Hindi, or else in English */
  const EN = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const ORDINAL = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth'];
  const HI = ('शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस ' +
    'इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर ' +
    'इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सतासी अठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे').split(' ');
  const enUnder100 = n => (n < 20 ? EN[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + EN[n % 10] : ''));
  const enDay = d => (d <= 20 ? ORDINAL[d] : d === 30 ? 'Thirtieth' : TENS[Math.floor(d / 10)] + ' ' + ORDINAL[d % 10]);
  const enYear = y => (y >= 2000 ? 'Two Thousand' : 'One Thousand Nine Hundred') + (y % 100 ? ' ' + enUnder100(y % 100) : '');
  const hiYear = y => (y >= 2000 ? 'दो हज़ार' : 'उन्नीस सौ') + (y % 100 ? ' ' + HI[y % 100] : '');
  function dateWords(s, code) {
    const [y, m, d] = String(s || '').slice(0, 10).split('-').map(Number);
    if (!(y >= 1900 && y < 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
    return (code || lang) === 'hi' ? HI[d] + ' ' + tl('hi', 'mon' + m) + ' ' + hiYear(y) : enDay(d) + ' ' + tl('en', 'mon' + m) + ' ' + enYear(y);
  }
  const money = n => { const v = Math.round(Number(n || 0)); return (v < 0 ? '−₹' : '₹') + Math.abs(v).toLocaleString('en-IN'); };

  g.I18N = { missing, LANGS, CODES, t, tv, tl, tvl, setLang, month, weekday, weekdayShort, date, dateWords, monthName, money, get lang() { return lang; }, get rtl() { return lang === 'ur'; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
