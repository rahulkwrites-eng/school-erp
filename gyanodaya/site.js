/* site.js - the school website: 13 languages, the dawn drawing, the school day,
   the classes, coming dates, and the school's contact details from the database. */
(function () {
  'use strict';
  const W = window.SITE_WORDS, D = window.Doodles;
  const CODES = W.langs.map(l => l[0]);
  const $ = s => document.querySelector(s), all = s => Array.from(document.querySelectorAll(s));

  /* the app keeps the chosen language under this name, so both stay in the same language */
  const KEY = 'erp1:m:lang';
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* storage blocked */ }
  let lang = CODES.includes(saved) ? saved : (navigator.languages || [navigator.language || 'en'])
    .map(l => String(l).slice(0, 2).toLowerCase()).find(l => CODES.includes(l)) || 'en';

  const at = row => row[CODES.indexOf(lang)] || row[0];
  const t = key => (W.t[key] ? at(W.t[key]) : key);
  const subject = name => { const row = W.subjects[name.toLowerCase()]; return row && lang !== 'en' ? at(row) : name; };

  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    el.append(...kids.filter(k => k !== null && k !== undefined));
    return el;
  };
  /* a drawing as its own little picture */
  const drawing = (name, box) => '<svg viewBox="' + (box || '0 0 100 100') + '" aria-hidden="true" focusable="false">' +
    '<g fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">' + D.raw(name) + '</g></svg>';

  /* ---------- the sun rising out of an open book, as in the app's icon ---------- */
  function dawn() {
    const place = (name, x, y, k, turn) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + (turn || 0) + ') scale(' + k + ')">' + D.raw(name) + '</g>';
    const rays = [-168, -146, -124, -102, -78, -56, -34, -12].map(a => {
      const r = a * Math.PI / 180, x = Math.cos(r), y = Math.sin(r);
      return 'M' + (600 + 128 * x).toFixed(1) + ' ' + (300 + 128 * y).toFixed(1) + 'L' + (600 + 166 * x).toFixed(1) + ' ' + (300 + 166 * y).toFixed(1);
    }).join('');
    const stars = [[90, 40], [210, 110], [390, 30], [760, 70], [980, 34], [1110, 120], [300, 150], [900, 160]]
      .map(([x, y]) => 'M' + (x - 5) + ' ' + y + 'h10M' + x + ' ' + (y - 5) + 'v10').join('');
    return '<svg viewBox="0 0 1200 440" preserveAspectRatio="xMidYMax slice" focusable="false">' +
      '<svg width="0" height="0"><defs>' + D.defs() + '<filter id="dd-hand" x="-5%" y="-5%" width="110%" height="110%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3"/></filter></defs></svg>' +
      '<path d="' + stars + '" stroke="#fff3c4" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>' +
      '<g class="sunrise"><path d="' + rays + '" stroke="#ffd45e" stroke-width="11" stroke-linecap="round" fill="none"/>' +
      '<circle cx="600" cy="300" r="106" fill="#ffb627"/><circle cx="600" cy="300" r="104" fill="url(#dd-orange)" opacity=".38"/>' +
      '<g stroke="#8a4a00" stroke-width="7" stroke-linecap="round" fill="none"><path d="M568 248v8M632 248v8M576 280q24 22 48 0"/></g></g>' +
      '<g fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" filter="url(#dd-hand)">' +
      place('kite', 318, 22, .9, -12) + place('birds', 806, 28, .95) + '</g>' +
      '<path d="M0 338C180 268 380 300 540 336S930 268 1200 318V440H0Z" fill="#4fa866"/>' +
      '<g fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">' + place('tree', 92, 232, 1.35) + place('house', 1010, 236, 1.3) + '</g>' +
      '<path d="M0 384C160 332 360 366 600 396S1010 344 1200 372V440H0Z" fill="#7bc47f"/>' +
      '<g filter="url(#dd-hand)" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M268 330Q444 286 600 338Q756 286 932 330V416Q756 380 600 432Q444 380 268 416Z" fill="#c8403d" stroke="#8f2a28" stroke-width="4"/>' +
      '<path d="M290 318Q452 270 600 330V414Q452 362 290 402Z" fill="#fffdf6" stroke="#7c76bd" stroke-width="4"/>' +
      '<path d="M910 318Q748 270 600 330V414Q748 362 910 402Z" fill="#fffdf6" stroke="#7c76bd" stroke-width="4"/>' +
      '<g fill="none" stroke="#b9b5e6" stroke-width="4"><path d="M322 338q120-34 244 14M322 358q120-34 244 14M322 378q90-28 170-6"/>' +
      '<path d="M878 338q-120-34-244 14M878 358q-120-34-244 14M878 378q-90-28-170-6"/></g>' +
      '<path d="M600 330V414" stroke="#7c76bd" stroke-width="3" fill="none"/></g>' +
      '<path class="ground" d="M0 424C300 404 900 446 1200 416V442H0Z"/></svg>';
  }

  /* ---------- the school day: one bar for every period, as wide as it is long ---------- */
  const PERIODS = [['1', 470, 40], ['2', 510, 40], ['3', 550, 40], ['4', 590, 40], ['🍱', 630, 30], ['5', 660, 40], ['6', 700, 40], ['7', 740, 40], ['8', 780, 40]];
  const clock = m => ((Math.floor(m / 60) + 11) % 12 + 1) + ':' + String(m % 60).padStart(2, '0');
  function bell() {
    $('#bell').replaceChildren(...PERIODS.map(([name, start, len], i) => h('li', { style: 'flex-grow:' + len, class: name === '🍱' ? 'lunch' : '', title: clock(start) + '–' + clock(start + len) },
      h('b', {}, name), h('small', i === 5 ? { class: 'mid' } : {}, [0, 4, 5].includes(i) ? clock(start) : ''), i === PERIODS.length - 1 ? h('small', { class: 'end' }, clock(start + len)) : null)));
  }

  /* ---------- classes as steps: one step higher, a few more subjects ---------- */
  const STAGES = [
    ['1–2', ['English', 'Hindi', 'Mathematics', 'Art', 'Sports']],
    ['3–5', ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer', 'Art', 'Sports']],
    ['6–8', ['English', 'Hindi', 'Sanskrit', 'Mathematics', 'Science', 'Social Science', 'Art', 'Sports']],
    ['9–10', ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Computer', 'Art', 'Sports']],
    ['11–12', null]
  ];
  const STREAMS = [['sci', ['Physics', 'Chemistry', 'Biology', 'Mathematics', 'English']], ['com', ['Accountancy', 'Business Studies', 'Economics', 'Mathematics', 'English']]];
  function stairs() {
    const list = names => h('ul', { class: 'subs' }, ...names.map(n => h('li', {}, subject(n))));
    $('#stairs').replaceChildren(...STAGES.map(([range, names], i) => h('li', { style: '--step:' + i },
      h('h3', {}, t('classes') + ' ' + range),
      ...(names ? [list(names)] : STREAMS.flatMap(([key, subs]) => [h('h4', {}, t(key)), list(subs)])))));
  }

  /* ---------- coming dates; the past ones leave by themselves ---------- */
  const DATES = [['2027-01-16', 'ptm'], ['2027-01-22', 'annual'], ['2027-01-26', 'republic'], ['2027-03-08', 'exam']];
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  function dates() {
    const now = today(), next = DATES.filter(d => d[0] >= now);
    const day = (iso, o) => { try { return new Intl.DateTimeFormat(lang + '-IN', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(iso + 'T00:00:00Z')); } catch (e) { return iso.slice(5); } };
    $('#comingBox').hidden = !next.length;
    $('#dates').replaceChildren(...next.map(([iso, key]) => h('li', {},
      h('time', { datetime: iso }, h('b', {}, day(iso, { day: 'numeric' })), h('span', {}, day(iso, { month: 'short' }))), h('span', {}, t(key)))));
  }

  /* ---------- the whole page in the chosen language ---------- */
  function paint() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    all('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    $('#lang').setAttribute('aria-label', t('language'));
    bell();
    stairs();
    dates();
  }

  /* the school's own details, as saved in the app */
  function live() {
    const C = window.CONFIG || {};
    if (!C.SUPABASE_URL || !C.SUPABASE_KEY) return;
    fetch(C.SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1/rpc/school_public', {
      method: 'POST', headers: { apikey: C.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: 'KV01' })
    }).then(r => (r.ok ? r.json() : null)).then(s => {
      if (!s || s.code !== 'KV01') return;
      for (const key of ['name', 'address', 'phone', 'email']) {
        const value = String(s[key] || '').trim();
        if (!value) continue;
        all('[data-school="' + key + '"]').forEach(el => {
          el.textContent = value;
          if (key === 'phone') el.href = 'tel:' + value.replace(/[^\d+]/g, '');
          if (key === 'email') el.href = 'mailto:' + value;
        });
      }
    }).catch(() => { /* the printed details stay */ });
  }

  const select = $('#lang');
  W.langs.forEach(([code, name]) => select.append(h('option', { value: code }, name)));
  select.value = lang;
  select.addEventListener('change', () => {
    lang = select.value;
    try { localStorage.setItem(KEY, JSON.stringify(lang)); } catch (e) { /* storage blocked */ }
    paint();
  });

  $('#dawn').innerHTML = dawn();
  all('[data-art]').forEach(el => { el.innerHTML = drawing(el.dataset.art, el.dataset.art === 'bus' ? '0 0 124 70' : null); });
  const tile = 'url("data:image/svg+xml,' + encodeURIComponent(D.tile()) + '")';
  document.documentElement.style.setProperty('--doodles', tile);
  paint();
  live();
})();
