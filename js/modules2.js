/* modules2.js - calendar, ID cards, library, school profile, reports, WhatsApp practice, settings, backup, help. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, speak, modal, tell, oops, celebrate, confirm, toast, saved, guide, form, title, show, avatar, icon } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = g.Screens, M = g.Modules;
  const { can, isBoss, role, shell, empty } = Sc;

  /* ---------- calendar ---------- */
  M.calendar = function (root) {
    const starts = M.years().map(s => s.start_date.slice(0, 7));
    if (!starts.length) starts.push((Number(U.today().slice(0, 4)) - (U.today().slice(5, 7) < '04' ? 1 : 0)) + '-04');
    const months = [...new Set(starts.flatMap(start => {
      let [y, m] = start.split('-').map(Number);
      return Array.from({ length: 12 }, () => { const x = y + '-' + U.pad(m); if (++m > 12) { m = 1; y++; } return x; });
    }))].sort();
    const past = DB.pastYear();
    let month = past ? String(past.start_date).slice(0, 7) : months.includes(U.today().slice(0, 7)) ? U.today().slice(0, 7) : months[months.length - 1];
    const box = h('div', { class: 'stack' });
    function draw() {
      const [yy, mm] = month.split('-').map(Number);
      const first = new Date(yy, mm - 1, 1).getDay(), days = new Date(yy, mm, 0).getDate();
      const events = DB.live('events');
      const on = d => events.filter(e => d >= e.date && d <= (e.end_date || e.date));
      const cells = [0, 1, 2, 3, 4, 5, 6].map(d => h('b', { class: 'cal-head' }, g.I18N.weekdayShort(d)));
      for (let i = 0; i < first; i++) cells.push(h('span'));
      for (let d = 1; d <= days; d++) {
        const date = month + '-' + U.pad(d), list = on(date);
        const holiday = list.some(e => e.kind === 'holiday') || new Date(date + 'T00:00').getDay() === 0;
        cells.push(h('button', { type: 'button', class: 'cal ' + (holiday ? 'hol ' : '') + (date === U.today() ? 'now' : ''), 'aria-label': g.I18N.date(date) + (list.length ? ' ' + list.map(e => tv(e.title)).join(', ') : ''), onclick: () => {
          if (list.length) tell('🎉', g.I18N.date(date), list.map(e => tv(e.title)).join(' · '));
          else if (can('events', 'c')) Sc.edit('events', null, draw, { preset: { date } });
        } }, h('i', null, d), list.length ? h('em', null, list[0].kind === 'holiday' ? '🏖️' : list[0].kind === 'exam' ? '📝' : '🎉') : null));
      }
      const inMonth = events.filter(e => e.date.slice(0, 7) <= month && (e.end_date || e.date).slice(0, 7) >= month).sort((a, b) => a.date.localeCompare(b.date));
      clear(box).append(h('div', { class: 'calgrid' }, cells), h('div', { class: 'rows' }, inMonth.map(e => Sc.rowCard('events', e, () => Sc.detail('events', e, draw)))));
      if (!inMonth.length) box.append(empty(t('empty')));
    }
    draw();
    shell(root, { title: t('calendar'), icon: '📆', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, M.picker('calMonth', t('month'), months.map(x => [x, g.I18N.monthName(x)]), month, v => { month = v; draw(); }),
        can('events', 'c') ? btn('➕', t('addNew', { what: t('event') }), () => Sc.edit('events', null, draw), 'primary') : null,
        can('events', 'c') && g.Bulk.can('events') ? btn('📥', t('bulkUpload'), () => { beep('click'); g.Bulk.open('events', draw); }, 'soft', { id: 'bulkBtn' }) : null), box) });
  };

  /* ---------- ID cards ---------- */
  M.idcards = function (root) {
    const options = M.sections().map(s => [s.id, title('sections', s)]).concat([['staff', t('staffAll')]]);
    let pick = (options[0] || [''])[0];
    const box = h('div', { class: 'rows' });
    const people = () => pick === 'staff' ? DB.live('staff') : M.studentsIn(pick);
    function draw() {
      clear(box);
      for (const p of people()) box.append(h('button', { type: 'button', class: 'row', onclick: () => g.Print.idCards([p], pick === 'staff') }, avatar(p, '🪪'), h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, pick === 'staff' ? p.emp_code : p.adm_no)), h('span', { class: 'go' }, '›')));
      if (!box.children.length) box.append(empty(t('empty')));
    }
    draw();
    shell(root, { title: t('idCard'), icon: '🪪', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, M.picker('idPick', t('class'), options, pick, v => { pick = v; draw(); })),
      btn('🖨️', t('printAllIds'), () => g.Print.idCards(people(), pick === 'staff'), 'primary big'), box) });
  };

  /* ---------- library ---------- */
  M.library = function (root) {
    const family = ['parent', 'student'].includes(role());
    const box = h('div', { class: 'stack' });
    function draw() {
      const open = Sc.scoped('issues', DB.all('issues')).filter(x => !x.return_date).sort((a, b) => a.due_date.localeCompare(b.due_date));
      const books = DB.live('books');
      clear(box).append(h('h3', null, '🔖 ' + t('givenBooks') + ' (' + open.length + ')'));
      if (!open.length) box.append(empty(t('empty')));
      box.append(h('div', { class: 'rows' }, open.map(x => {
        const late = x.due_date < U.today();
        const s = DB.get('students', x.student_id);
        return h('div', { class: 'row static', 'data-id': x.id }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '📖'),
          h('span', { class: 'grow wide' }, h('strong', null, title('books', DB.get('books', x.book_id))), h('small', null, (s ? s.name : '') + ' · ' + t('dueDate') + ' ' + g.I18N.date(x.due_date))),
          late ? h('span', { class: 'chip warn' }, '⏰ ' + t('late')) : null,
          can('issues', 'u') ? btn('↩️', t('returnBook'), () => giveBack(x), 'soft') : null);
      })));
      if (!family) box.append(h('h3', null, '📚 ' + t('books')), h('div', { class: 'rows' }, books.map(b => {
        const out = DB.all('issues').filter(x => x.book_id === b.id && !x.return_date).length;
        return h('button', { type: 'button', class: 'row', onclick: () => Sc.detail('books', b, draw) }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '📗'),
          h('span', { class: 'grow' }, h('strong', null, b.title), h('small', null, b.author || '')), h('span', { class: 'chip ' + (out < b.copies ? 'ok' : 'warn') }, t('left', { n: Math.max(0, b.copies - out) })));
      })));
    }
    async function giveBack(x) {
      const days = Math.max(0, Math.round((new Date(U.today()) - new Date(x.due_date)) / 864e5));
      const fine = days;
      if (!(await confirm(t('returnBook'), fine ? t('fineText', { amount: money(fine), n: days }) : '', { icon: '📚' }))) return;
      await DB.update('issues', x.id, { return_date: U.today(), fine });
      saved(); draw();
    }
    draw();
    const soon = new Date(); soon.setDate(soon.getDate() + 14);
    shell(root, { title: t('bookIssues'), icon: '🔖', body: h('div', { class: 'stack' },
      can('issues', 'c') ? btn('➕', t('giveBook'), () => Sc.edit('issues', null, draw, { preset: { due_date: U.ymd(soon) } }), 'primary big', { id: 'giveBook' }) : null, box) });
  };

  /* ---------- school profile ---------- */
  const LOGOS = ['🌅', '📚', '🦉', '⭐', '🌳', '🏫', '🪔', '🚀'];
  M.school = function (root) {
    const school = DB.school();
    let emoji = school.logo_emoji || '';
    const f = form(S.E.school.fields, school, { isNew: false });
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': t('logoEmoji') }, LOGOS.map(e => h('button', { type: 'button', class: 'pickchip' + (e === emoji ? ' on' : ''), onclick: ev => {
      emoji = emoji === e ? '' : e; beep('pop');
      chips.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === ev.currentTarget && !!emoji));
    } }, e)));
    const save = btn('💾', t('save'), async () => {
      if (!f.ok) return oops(t('oops'), t('errFix'));
      const v = Object.assign(f.values(), { logo_emoji: emoji });
      /* a late fee is charged from the month it is switched on (the next one if this month's day has passed), never backwards */
      const now = new Date(), from = new Date(now.getFullYear(), now.getMonth() + (now.getDate() > Number(v.fee_due_day || 0) ? 1 : 0), 1);
      v.late_fee_from = Number(v.late_fee) > 0 ? (Number(school.late_fee) > 0 && school.late_fee_from) || U.ymd(from).slice(0, 7) : '';
      await DB.saveSchool(v);
      celebrate(t('saved'), '', '🏫');
    }, 'primary big sticky', { id: 'saveSchool' });
    f.onchange = ok => { save.disabled = !ok; };
    save.disabled = !f.ok;
    shell(root, { title: t('school'), icon: '🏫', body: h('div', { class: 'stack' }, h('p', { class: 'center' }, t('logoEmoji')), chips, f.el, save) });
  };

  /* ---------- the schools of this installation (owner only) ---------- */
  async function copyText(box, text) {
    try { await navigator.clipboard.writeText(text); toast(t('copied'), '📋'); } catch (e) { box.focus(); box.select(); }
  }
  M.schools = function (root) {
    if (role() !== 'super_admin') return g.Screens.show(root, 'home');
    const here = DB.sid();
    /* the link that opens a school's own front page and sign-up */
    const linkOf = s => location.origin + location.pathname + '?' + (DB.demo ? 'mode=demo&' : '') + 'school=' + encodeURIComponent(s.code || '');
    function share(s) {
      const url = linkOf(s);
      const box = h('input', { type: 'text', readOnly: true, value: url, class: 'linkbox', 'aria-label': t('shareLink') });
      modal({ icon: '🔗', title: t('shareLink'), body: h('div', { class: 'stack' }, h('p', null, t('shareLinkText', { name: s.name })), box, M.waButton('', s.name + ': ' + url)), actions: [
        { icon: '📋', label: t('copy'), kind: 'soft', run: () => { copyText(box, url); return false; } },
        { icon: '👍', label: t('ok'), kind: 'primary' }] });
    }
    function add() {
      const f = form([{ n: 'name', type: 'text', l: 'schoolName', r: 1, max: 100 }, { n: 'code', type: 'code', l: 'schoolCode', max: 12 }], {}, { isNew: true });
      const m = modal({ icon: '🏫', title: t('addNew', { what: t('school') }), body: f.el, actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '💾', label: t('save'), kind: 'primary', id: 'newSchoolSave', run: async () => {
          if (!f.ok) { beep('err'); return false; }
          const v = f.values();
          const code = String(v.code || '').trim().toUpperCase();
          if (code && DB.clash('school', { code })) { f.setError('code', t('errUnique')); beep('err'); return false; }
          const row = { name: v.name };
          if (code) row.code = code; else if (!DB.cloud()) row.code = DB.newCode(v.name); /* online the database makes it */
          const made = await DB.insert('school', row);
          await Sc.openSchool(made.id, 'do-wizard'); /* classes, subjects and fees are set up next */
        } }] });
      const save = m.box.querySelector('#newSchoolSave');
      f.onchange = ok => { save.disabled = !ok; };
      save.disabled = !f.ok;
      setTimeout(() => f.first() && f.first().focus(), 60);
    }
    async function toggle(s) {
      const on = s.active === false;
      if (!on && !(await confirm(t('disableAsk', { name: s.name }), t('schoolOffText'), { icon: '⚠️', yes: t('disable'), yesIcon: '🚫' }))) return;
      await DB.setActive('school', s.id, on);
      beep(on ? 'ok' : 'del');
      toast(on ? t('enabled') : t('disabledDone'), on ? '✅' : '🚫');
      M.schools(root);
    }
    const rows = h('div', { class: 'rows' }, DB.rows('school').map(s => h('div', { class: 'row static school' + (s.active === false ? ' dim' : ''), 'data-school': s.id },
      g.App.logo(s, 'small'),
      h('span', { class: 'grow wide' }, h('strong', null, s.name), h('small', null, [s.code, s.id === here ? '✅ ' + t('onScreen') : '', s.active === false ? '🚫 ' + t('disabled') : ''].filter(Boolean).join(' · '))),
      h('span', { class: 'acts' },
        s.id === here ? btn('✏️', t('edit'), () => g.App.go('do-school'), 'soft') : btn('🔁', t('open'), () => Sc.openSchool(s.id), 'primary', { 'data-open': s.id }),
        ibtn('🔗', t('shareLink'), () => share(s)),
        ibtn(s.active === false ? '✅' : '🚫', s.active === false ? t('enable') : t('disable'), () => toggle(s))))));
    shell(root, { title: t('schools'), icon: '🏘️', body: h('div', { class: 'stack' },
      btn('➕', t('addNew', { what: t('school') }), add, 'primary big', { id: 'addSchool' }), rows,
      DB.cloud() ? g.Access.samplesPanel(() => M.schools(root)) : null) });
    if (g.App.wantNewSchool) { g.App.wantNewSchool = false; add(); }
  };

  /* ---------- the home screen: what is going on ---------- */
  /* rupees the way they are said here: ₹74.9K, ₹11.9L, ₹1.2Cr */
  function shortMoney(n) {
    const cut = (v, unit) => '₹' + (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + unit;
    return n >= 9950000 ? cut(n / 1e7, 'Cr') : n >= 99500 ? cut(n / 1e5, 'L') : n >= 1000 ? cut(n / 1e3, 'K') : money(n);
  }

  /* every month from one to the other, as '2026-04' */
  function monthsBetween(from, to) {
    const out = [];
    let [y, m] = from.split('-').map(Number);
    for (let i = 0; i < 60 && y + '-' + U.pad(m) <= to; i++) { out.push(y + '-' + U.pad(m)); if (++m > 12) { m = 1; y++; } }
    return out;
  }

  /* money month by month, as standing columns; a tap or a hover gives the full figure */
  function columns(items, thisMonth) {
    const max = Math.max(1, ...items.map(i => i.value));
    return h('div', { class: 'cols' + (items.length > 9 ? ' many' : '') }, items.map(i => {
      const say = g.I18N.monthName(i.month) + ': ' + money(i.value);
      const stem = h('i', null, h('b', null, h('span', { class: 'long' }, money(i.value)), h('span', { class: 'short' }, shortMoney(i.value))));
      stem.style.setProperty('--v', (i.value / max).toFixed(3));
      return h('button', { type: 'button', class: 'col' + (i.month === thisMonth ? ' now' : ''), title: say, 'aria-label': say, onclick: () => { beep('click'); toast(say, '💰'); } },
        h('span', { class: 'plot' }, stem), h('span', { class: 'when' }, t('mons' + Number(i.month.slice(5, 7))), h('small', null, i.month.slice(0, 4))));
    }));
  }

  /* rings in rows, never more columns than there are rings */
  function ringBox(cells) {
    const box = h('div', { class: 'rings' }, cells);
    for (const n of [4, 6, 8]) box.style.setProperty('--c' + n, Math.max(1, Math.min(n, cells.length)));
    return box;
  }

  /* attendance, one ring for each class; the colour says how full the class is */
  function rings(items) {
    const box = ringBox(items.map(i => {
      const none = i.percent === null;
      const level = none ? 'none' : i.percent >= 95 ? 'full' : i.percent >= 85 ? 'fair' : 'low';
      const text = none ? '—' : i.percent + '%';
      const dial = h('span', { class: 'dial' }, h('b', null, text));
      if (!none) dial.style.setProperty('--p', i.percent);
      return h('div', { class: 'ring ' + level, title: i.label + ': ' + text }, dial, h('small', { dir: 'auto' }, i.label)); /* "2-B" stays "2-B" in Urdu */
    }));
    const key = h('p', { class: 'ringkey', dir: 'ltr' }, [['full', '95%+'], ['fair', '85–94%'], ['low', '<85%']].map(([c, s]) => h('span', { class: c }, s)));
    return [box, key];
  }

  const dayAfter = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return U.ymd(new Date(y, m - 1, d + n)); };
  const EVENT_ICON = { holiday: '🏖️', exam: '📝' };

  /* events and exams from today on, the nearest first */
  function comingUp(today, family) {
    const list = [];
    if (can('events', 'r')) {
      for (const e of DB.live('events')) {
        if ((e.end_date || e.date) >= today) list.push({ date: e.date, end: e.end_date, icon: EVENT_ICON[e.kind] || '🎉', label: tv(e.title), route: 'do-calendar' });
      }
    }
    if (can('exam_schedule', 'r')) {
      const exams = new Map();
      const rows = Sc.scoped('exam_schedule', DB.live('exam_schedule')).filter(x => x.date >= today).sort((a, b) => a.date.localeCompare(b.date));
      for (const x of rows) {
        const type = DB.get('exam_types', x.exam_type_id) || {};
        /* a family sees each paper of its own child; the school sees when each exam starts */
        const key = family ? x.exam_type_id + '|' + x.subject_id + '|' + x.date : x.exam_type_id;
        if (!exams.has(key)) exams.set(key, { date: x.date, icon: '📝', label: tv(type.name || '') + (family ? ' · ' + tv((DB.get('subjects', x.subject_id) || {}).name || '') : ''), route: 'list-exam_schedule' });
      }
      list.push(...exams.values());
    }
    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }

  /* who has a birthday in the next seven days; only the day and month are shown */
  function birthdays(today) {
    const days = Array.from({ length: 7 }, (_, i) => dayAfter(today, i).slice(5));
    const list = [];
    const add = (entity, p, sub, open) => {
      const at = p.dob ? days.indexOf(String(p.dob).slice(5, 10)) : -1;
      if (at >= 0) list.push({ at, person: p, sub: sub + ' · ' + g.I18N.date(dayAfter(today, at), true), open });
    };
    for (const s of Sc.scoped('students', DB.live('students'))) add('students', s, t('class') + ' ' + M.sectionName(s.section_id), () => g.App.go('student-' + s.id));
    for (const s of Sc.scoped('staff', DB.live('staff'))) add('staff', s, title('designations', DB.get('designations', s.designation_id)), () => Sc.detail('staff', s, () => {}));
    return list.sort((a, b) => a.at - b.at || a.person.name.localeCompare(b.person.name));
  }

  M.birthdays = birthdays;
  M.widgets = function () {
    const r = role(), family = r === 'parent' || r === 'student';
    const today = U.today();
    /* a box with no chart gets the drawings in whatever room is left under its list */
    const card = (ic, key, body, chart) => h('section', { class: 'panel widget ' + key + (chart ? '' : ' art') }, h('h3', null, icon(ic), ' ', t(key)), body);
    const line = (face, label, sub, onclick, extra) => h('button', Object.assign({ type: 'button', class: 'row', onclick: () => { beep('click'); onclick(); } }, extra || {}),
      face, h('span', { class: 'grow' }, h('strong', null, label), h('small', null, sub)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
    const cards = [];
    const rowList = items => { const el = h('div', { class: 'rows' }, items); el.style.setProperty('--rows', items.length); return el; };

    if (isBoss() || r === 'staff') {
      const pays = DB.all('payments').filter(p => !p.cancelled && String(p.date) <= today);
      const first = pays.map(p => String(p.date).slice(0, 7)).sort()[0];
      const months = first ? monthsBetween(first, today.slice(0, 7)).slice(-6) : [];
      cards.push(card('💰', 'feesChart', months.length
        ? columns(months.map(m => ({ month: m, value: pays.filter(p => String(p.date).startsWith(m)).reduce((n, p) => n + Number(p.amount), 0) })), today.slice(0, 7))
        : empty(t('nothingYet')), months.length));
    }

    const sections = M.sections();
    if (!family && can('student_attendance', 'r') && sections.length) {
      const sectionOf = new Map(DB.live('students').map(s => [s.id, s.section_id]));
      const marked = Sc.scoped('student_attendance', DB.where('student_attendance', { date: today }));
      cards.push(card('🙋', 'attendanceToday', marked.length ? rings(sections.map(s => {
        const a = C.attendance(marked.filter(x => sectionOf.get(x.student_id) === s.id));
        return { label: title('sections', s), percent: a.total ? a.percent : null };
      })) : M.holidayName(today) ? empty(M.holidayName(today), '🏖️') : empty(t('nothingYet')), marked.length));
    }

    const soon = comingUp(today, family);
    if (soon.length || !family) {
      cards.push(card('📆', 'comingUp', soon.length ? rowList(soon.map(x => line(
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, x.icon), x.label,
        g.I18N.date(x.date, true) + (x.end && x.end !== x.date ? ' – ' + g.I18N.date(x.end, true) : ''),
        () => g.App.go(x.route)))) : empty(t('nothingYet'))));
    }

    if (isBoss() || r === 'staff' || r === 'teacher') {
      const born = birthdays(today);
      const person = x => line(avatar(x.person, x.at ? '🎂' : '🥳'), x.person.name, x.sub, x.open, { 'data-born': x.person.id });
      let list = null;
      if (born.length) {
        list = rowList(born.slice(0, 6).map(person));
        if (born.length > 6) {
          const more = btn('⬇️', t('showMore') + ' (' + (born.length - 6) + ')', () => { more.remove(); list.append(...born.slice(6).map(person)); list.style.setProperty('--rows', born.length); }, 'soft wide');
          list.append(more);
        }
      }
      cards.push(card('🎂', 'birthdays', list || empty(t('nothingYet'))));
    }

    /* side by side on a wide screen, in pairs; a box left without a partner takes the whole row */
    if (cards.length % 2) {
      const order = ['feesChart', 'comingUp', 'attendanceToday', 'birthdays'];
      const last = order.map(k => cards.find(c => c.classList.contains(k))).filter(Boolean).pop();
      last.classList.add('full');
    }
    return cards.length ? h('div', { class: 'widgets' }, cards) : null;
  };

  /* ---------- reports ---------- */
  const SVG = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  }
  const dot = colour => { const i = h('i', { class: 'dot', 'aria-hidden': 'true' }); i.style.setProperty('--c', colour); return i; };

  /* how big each class is: a ring for each one, split into girls, boys and others */
  function strength(groups) {
    const kinds = [['female', '👧', t('girls')], ['male', '👦', t('boys')], ['other', '🧒', t('o_other')]].map(([sex, face, name], k) => ({ sex, face, name, colour: 'var(--s' + (k + 1) + ')' }));
    const count = (list, sex) => list.filter(s => s.gender === sex).length;
    const box = ringBox(groups.map(gr => {
      const n = gr.students.length;
      const parts = kinds.map(k => Object.assign({ n: count(gr.students, k.sex) }, k)).filter(p => p.n);
      const say = gr.label + ': ' + n + (parts.length ? ' · ' + parts.map(p => p.face + ' ' + p.name + ' ' + p.n).join(' · ') : '');
      const dial = h('span', { class: 'dial' }, h('b', null, String(n)));
      if (n) {
        /* a thin gap between the colours; grey for anyone with no entry */
        const rest = n - parts.reduce((a, p) => a + p.n, 0);
        const all = rest ? parts.concat({ colour: 'var(--line)', n: rest }) : parts;
        const gap = all.length > 1 ? 1.5 : 0;
        let at = 0;
        dial.style.background = 'conic-gradient(' + all.map(p => { const from = at; at += p.n * 100 / n; return p.colour + ' ' + from + '% ' + (at - gap) + '%, var(--card) ' + (at - gap) + '% ' + at + '%'; }).join(', ') + ')';
      }
      return h('button', { type: 'button', class: 'ring' + (n ? '' : ' none'), title: say, 'aria-label': say, onclick: () => { beep('click'); toast(say, '🧒'); } }, dial, h('small', { dir: 'auto' }, gr.label));
    }));
    const everyone = groups.flatMap(gr => gr.students);
    const key = h('p', { class: 'key' }, kinds.map(k => { const n = count(everyone, k.sex); return n ? h('span', null, dot(k.colour), k.face + ' ' + k.name + ' ' + n) : null; }));
    return h('div', null, box, key);
  }

  /* where the money went: a ring cut into kinds of spending, each with its name and figure beside it */
  function donut(items) {
    const total = items.reduce((n, i) => n + i.value, 0), R = 40, around = 2 * Math.PI * R;
    /* whole percents that add up to 100: round them all down, then hand the spare ones to the biggest left-overs */
    const exact = items.map(i => i.value * 100 / total), whole = exact.map(Math.floor);
    exact.map((v, n) => [v - whole[n], n]).sort((a, b) => b[0] - a[0]).slice(0, 100 - whole.reduce((a, b) => a + b, 0)).forEach(([, n]) => whole[n]++);
    const share = i => whole[items.indexOf(i)] + '%';
    const say = i => i.label + ': ' + money(i.value) + ' (' + share(i) + ')';
    const show1 = i => { beep('click'); toast(say(i), '💸'); };
    let at = 0;
    const arcs = items.map(i => {
      const long = i.value / total * around, drawn = Math.max(.6, long - (items.length > 1 ? 1.4 : 0));
      const arc = svg('circle', { cx: 50, cy: 50, r: R, fill: 'none', 'stroke-width': 17, 'stroke-dasharray': drawn.toFixed(2) + ' ' + (around - drawn).toFixed(2), 'stroke-dashoffset': (-at).toFixed(2) }, svg('title', null, say(i)));
      arc.style.stroke = i.colour;
      arc.addEventListener('click', () => show1(i));
      at += long;
      return arc;
    });
    return h('div', { class: 'donutbox' },
      h('div', { class: 'donut' }, svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, ...arcs), h('div', { class: 'hole' }, h('span', { 'aria-hidden': 'true' }, '💸'), h('strong', null, shortMoney(total)))),
      h('ul', { class: 'legend' }, items.map(i => h('li', null, h('button', { type: 'button', onclick: () => show1(i) }, dot(i.colour), h('span', { class: 'grow' }, i.label), h('b', null, money(i.value)), h('small', null, share(i)))))));
  }

  /* who owes the most: the ring round the picture shows how much of the fee has come in */
  function dueCards(list) {
    return h('div', { class: 'rows' }, list.map(x => {
      const net = x.l.due - x.l.concession;
      const paid = net > 0 ? Math.min(100, Math.max(0, Math.round(x.l.paid * 100 / net))) : 0;
      const ring = h('span', { class: 'paidring' }, avatar(x.s, '🧒'));
      ring.style.setProperty('--p', paid);
      return h('button', { type: 'button', class: 'row', 'data-id': x.s.id, onclick: () => { beep('click'); g.App.go('student-' + x.s.id + '-fees'); } },
        ring, h('span', { class: 'grow' }, h('strong', null, x.s.name), h('small', null, M.sectionName(x.s.section_id) + ' · ' + t('paid') + ': ' + paid + '%')),
        h('span', { class: 'chip warn' }, money(x.l.balance)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
    }));
  }

  /* the best five: three on a stage (second, first, third), the other two below it */
  function podium(top) {
    const open = x => { beep('click'); g.App.go('student-' + x.s.id + '-marks'); };
    const stand = (x, place) => x && h('button', { type: 'button', class: 'stepup p' + place, 'data-id': x.s.id, onclick: () => open(x) },
      h('span', { class: 'medal', 'aria-hidden': 'true' }, ['🥇', '🥈', '🥉'][place - 1]), h('strong', null, x.s.name), h('small', { dir: 'auto' }, M.sectionName(x.s.section_id)), h('span', { class: 'block' }, x.r.percent + '%'));
    const rest = top.slice(3);
    return h('div', null,
      h('div', { class: 'podium' }, stand(top[1], 2), stand(top[0], 1), stand(top[2], 3)),
      rest.length ? h('div', { class: 'rows' }, rest.map((x, i) => h('button', { type: 'button', class: 'row', 'data-id': x.s.id, onclick: () => open(x) },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, String(i + 4)), h('span', { class: 'grow' }, h('strong', null, x.s.name), h('small', null, M.sectionName(x.s.section_id))),
        h('span', { class: 'chip ok' }, x.r.percent + '%'), h('span', { class: 'go', 'aria-hidden': 'true' }, '›')))) : null);
  }

  M.reports = function (root) {
    const years = M.years();
    const running = DB.current();
    let year = DB.year() || { id: undefined, start_date: '0000', end_date: '9999' };
    const box = h('div', { class: 'stack' });
    const card = (ic, label, ...body) => h('section', { class: 'panel report' }, h('h3', null, icon(ic), ' ', label), body);
    function draw() {
      clear(box);
      const now = !running || year.id === running.id;
      const within = d => d >= year.start_date && d <= year.end_date;
      const students = DB.live('students');
      const sections = M.sections();
      if (now && sections.length) box.append(card('🧒', t('classStrength') + ' · ' + students.length, strength(sections.map(s => ({ label: title('sections', s), students: students.filter(x => x.section_id === s.id) })))));
      const ids = new Map(DB.all('students').map(s => [s.id, s.section_id]));
      const att = DB.all('student_attendance').filter(r => within(r.date));
      const month = [...new Set(att.map(r => r.date.slice(0, 7)))].sort().pop();
      if (month) {
        const rows = att.filter(r => r.date.startsWith(month));
        box.append(card('🙋', t('attendanceByClass') + ' · ' + g.I18N.monthName(month), rings(sections.map(s => {
          const a = C.attendance(rows.filter(r => ids.get(r.student_id) === s.id));
          return { label: title('sections', s), percent: a.total ? a.percent : null };
        }))));
      }
      if (isBoss() || role() === 'staff') {
        const pays = DB.all('payments').filter(p => !p.cancelled && within(p.date));
        /* the school year so far, month by month */
        const from = year.id ? String(year.start_date).slice(0, 7) : pays.map(p => p.date.slice(0, 7)).sort()[0];
        const to = [String(year.end_date).slice(0, 7), U.today().slice(0, 7)].sort()[0];
        const months = pays.length && from ? monthsBetween(from, to).slice(-12) : [];
        const chart = months.length ? columns(months.map(m => ({ month: m, value: pays.filter(p => p.date.startsWith(m)).reduce((n, p) => n + Number(p.amount), 0) })), U.today().slice(0, 7)) : empty(t('empty'));
        if (months.length) chart.classList.add('year');
        box.append(card('💰', t('collection') + ' · ' + money(pays.reduce((n, p) => n + Number(p.amount), 0)), chart));
        if (now && !DB.pastYear()) {
          const due = M.billed().map(s => ({ s, l: M.ledgerOf(s) })).filter(x => x.l.balance > 0).sort((a, b) => b.l.balance - a.l.balance);
          box.append(card('📋', t('dueList') + ' (' + due.length + ')', due.length ? [dueCards(due.slice(0, 5)), h('div', { class: 'actions' }, btn('🖨️', t('printList'), () => g.Print.dues(), 'soft'))] : empty(t('empty'))));
        }
        /* a kind of spending keeps its own colour; past eight kinds, the smallest are added up */
        const spent = DB.all('expenses').filter(x => within(x.date));
        const all = Sc.sortRows('expense_heads', DB.all('expense_heads').slice());
        const hue = DB.all('expense_heads').slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(e => e.id);
        let heads = all.map(e => ({ at: hue.indexOf(e.id), label: tv(e.name), value: spent.filter(x => x.expense_head_id === e.id).reduce((n, x) => n + Number(x.amount), 0) })).filter(x => x.value > 0);
        if (heads.length > 8) {
          heads.sort((a, b) => b.value - a.value);
          const rest = heads.splice(7);
          heads.push({ label: t('o_other'), value: rest.reduce((n, x) => n + x.value, 0), colour: 'var(--mut)' });
        }
        heads.forEach((x, k) => { x.colour = x.colour || 'var(--s' + ((all.length > 8 ? k : x.at) + 1) + ')'; });
        if (heads.length) box.append(card('💸', t('expenses') + ' · ' + money(heads.reduce((n, x) => n + x.value, 0)), donut(heads)));
      }
      const exams = M.markedExams(year.id);
      if (exams.length) {
        const exam = exams[exams.length - 1];
        const grades = DB.all('grades');
        const top = [...M.markBook(year.id, exam.id)].map(([id, list]) => ({ s: DB.get('students', id), r: C.result(list, grades) })).filter(x => x.s && x.r.max).sort((a, b) => b.r.percent - a.r.percent).slice(0, 5);
        if (top.length) box.append(card('🏆', t('toppers') + ' · ' + tv(exam.name), podium(top)));
      }
    }
    draw();
    shell(root, { title: t('reports'), icon: '📊', body: h('div', { class: 'stack' },
      years.length > 1 ? h('div', { class: 'tools' }, M.yearPicker('repYear', year.id, v => { year = years.find(y => y.id === v); draw(); })) : null, box) });
  };

  /* ---------- WhatsApp practice chat (same command reader as the server) ---------- */
  /* It reads the school's records, but what it writes goes into a copy of its own, kept while this page is open. */
  function practiceData() {
    const made = {}, changed = {}, gone = {};
    const rows = table => DB.all(table).concat(made[table] || []).filter(r => !(gone[table] && gone[table].has(r.id)))
      .map(r => (changed[table] && changed[table][r.id] ? Object.assign({}, r, changed[table][r.id]) : r));
    return {
      list: async (table, query) => rows(table).filter(r => Object.keys(query || {}).every(k => r[k] === query[k])),
      get: async (table, id) => rows(table).find(r => r.id === id) || null,
      insert: async (table, row) => { const rec = DB.complete(table, Object.assign({ id: U.uid(), active: true, created_at: new Date().toISOString() }, row)); (made[table] = made[table] || []).push(rec); return rec; },
      update: async (table, id, patch) => { const t1 = (changed[table] = changed[table] || {}); t1[id] = Object.assign({}, t1[id], patch); return rows(table).find(r => r.id === id) || null; },
      remove: async (table, id) => {
        const refs = DB.refs(table, id);
        if (refs.length) return { ok: false, refs };
        (gone[table] = gone[table] || new Set()).add(id);
        return { ok: true };
      }
    };
  }
  const chats = {};
  M.whatsapp = function (root) {
    const u = Auth.user;
    const key = u.id + ':' + DB.sid();
    const chat = chats[key] || (chats[key] = { log: [], state: {}, data: practiceData() });
    const feed = h('div', { class: 'feed', 'aria-live': 'polite' });
    const input = h('input', { id: 'botInput', type: 'text', placeholder: t('typeMessage'), maxLength: 200, autocomplete: 'off', 'aria-label': t('typeMessage') });
    const bubble = (who, text) => h('div', { class: 'msg ' + who }, text.split('\n').map((line, i) => [i ? h('br') : null, line.replace(/\*(.+?)\*/g, '$1')]));
    const paint = () => {
      clear(feed).append(bubble('bot', g.SchoolBot.text(g.I18N.lang, 'hello', { school: DB.school().name })), ...chat.log.map(m => bubble(m.who, m.text)));
      feed.scrollTop = feed.scrollHeight;
    };
    let busy = false;
    async function send(text) {
      text = text.trim();
      if (!text || busy) return;
      busy = true;
      chat.log.push({ who: 'me', text });
      input.value = '';
      beep('click'); paint();
      try {
        const out = await g.SchoolBot.handle({ text, user: u, db: chat.data, state: chat.state, lang: g.I18N.lang, today: U.today() });
        chat.state = out.state || {};
        chat.log.push({ who: 'bot', text: out.reply });
        beep(out.ok === false ? 'err' : 'pop');
      } catch (e) {
        console.error(e);
        chat.log.push({ who: 'bot', text: t('errInvalid') });
      }
      if (chat.log.length > 60) chat.log.splice(0, chat.log.length - 60);
      busy = false;
      paint();
    }
    input.addEventListener('keydown', e => { if (e.key === 'Enter') send(input.value); });
    const samples = g.SchoolBot.samples(u.role, DB, chat.state.lang || g.I18N.lang, u);
    paint();
    shell(root, { title: t('whatsapp'), icon: '💬', body: h('div', { class: 'stack chat' },
      h('p', { class: 'note' }, '🧪 ' + t('practiceChat') + ' ' + t('practiceSafe')),
      feed,
      h('div', { class: 'chips scroller' }, samples.map(s => h('button', { type: 'button', class: 'pickchip', onclick: () => send(s) }, s))),
      h('div', { class: 'sendrow' }, input, ibtn('➤', t('send'), () => send(input.value), 'send'))) });
  };

  /* ---------- settings ---------- */
  M.settings = function (root) {
    const live = DB.cloud();
    const idle = M.picker('idleMin', t('autoSignOut'), [5, 10, 20, 30].map(n => [String(n), t('minutes', { n })]), String(DB.meta('idle', 10)), v => { DB.setMeta('idle', Number(v)); g.App.watchIdle(); saved(); });
    const body = h('div', { class: 'stack' },
      h('section', { class: 'panel center' }, h('h3', null, '🎨 ' + t('look')), g.App.controls()),
      h('section', { class: 'panel center' }, h('h3', null, '🔐 ' + t('security')), idle, h('p', null, t('securityText'))),
      g.Remote.configured() ? null : h('section', { class: 'panel center' }, h('h3', null, '🎭 ' + t('modeSwitch')),
        h('div', { class: 'actions start' }, DB.demo
          ? [btn('🏫', t('modeReal'), () => g.App.switchMode('real'), 'primary'), btn('♻️', t('resetDemo'), () => g.App.resetDemo(), 'soft')]
          : btn('🎭', t('seeDemo'), () => g.App.switchMode('demo'), 'soft'))),
      isBoss() ? h('section', { class: 'panel center' }, h('h3', null, '🗄️ ' + t('database')), h('p', null, live ? '✅ ' + t('dbLive') : DB.demo ? '🎭 ' + t('dbDemo') : '📱 ' + t('dbLocal')),
        h('div', { class: 'actions start' }, btn('💾', t('backup'), () => g.App.go('do-backup'), 'soft'),
          !live && !DB.demo && role() === 'super_admin' ? btn('🌱', t('startFresh'), () => g.App.startFresh(), 'danger') : null)) : null,
      g.App.canInstall() ? h('div', { class: 'actions' }, btn('📲', t('installApp'), () => g.App.install(), 'soft install')) : null);
    shell(root, { title: t('settings'), icon: '🛠️', body });
  };

  /* ---------- backup ---------- */
  const saveBackup = (name, full) => g.Print.download((name || 'school-backup') + '-' + String(DB.school().code || '').replace(/[^A-Za-z0-9]/g, '') + '-' + U.today() + '.json', JSON.stringify(DB.backup(full)));
  /* online, older attendance and marks are not on this device: ask for them before writing or comparing */
  const whole = async () => { if (!DB.cloud()) return null; try { return await g.Remote.everything(); } catch (e) { oops(t('oops'), t('errNetwork')); throw e; } };
  /* what the file would do, shown before anything is touched */
  function askRestore(c, live) {
    return new Promise(res => {
      let yes = false;
      const line = (ic, key, n) => (n ? h('li', null, icon(ic), ' ', t(key, { n })) : null);
      modal({ icon: '⚠️', title: t('restore'), onClose: () => res(yes), body: h('div', null, h('p', null, live ? t('restoreLive') : t('restoreText')),
        h('ul', { class: 'refs', id: 'restoreCounts' }, line('➕', 'restoreAdds', c.added), line('✏️', 'restoreChanges', c.changed), line('🗑️', 'restoreRemoves', c.removed), line('✔️', 'restoreSame', c.same)),
        h('p', { class: 'note' }, '💾 ' + t('restoreSavesFirst'))),
        actions: [{ icon: '↩️', label: t('cancel'), id: 'confirmNo' }, { icon: '⬆️', label: t('restore'), kind: 'danger', id: 'confirmYes', run: () => { yes = true; } }] });
    });
  }
  M.backup = function (root) {
    const live = DB.cloud();
    const file = h('input', { type: 'file', id: 'restoreFile', class: 'hide', accept: '.json,application/json' });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      let data = null;
      try { data = JSON.parse(await f.text()); } catch (e) { /* not a JSON file */ }
      if (!DB.check(data)) return oops(t('oops'), t('badFile'));
      const full = await whole();
      if (!(await askRestore(DB.compare(data, full), live))) return;
      saveBackup('before-restore', full);
      const wait = modal({ icon: '⏳', title: t('loading'), noX: true });
      try {
        const n = await DB.restore(data);
        wait.close();
        await celebrate(t('restored', { n }), '', '💾');
        if (live) await g.Remote.reload(); else { if (!DB.demo) DB.setMeta('mode', ''); await g.App.logout(true); }
      } catch (e) { wait.close(); oops(t('oops'), e.message === 'not_empty' ? t('restoreNotEmpty') : String(e.message || e)); }
    });
    const counts = Object.entries(DB.backup().tables).map(([k, v]) => h('li', null, icon(S.E[k].icon), ' ', t(S.E[k].label) + ': ' + v.length));
    const last = h('p', { class: 'center', id: 'lastBackup' });
    const showLast = () => { const at = DB.meta('backupAt:' + DB.sid(), 0); last.textContent = at ? t('lastBackupOn', { date: g.I18N.date(U.ymd(new Date(at))) }) : t('neverBackup'); };
    showLast();
    shell(root, { title: t('backup'), icon: '💾', hint: t('hintBackup'), body: h('div', { class: 'stack' },
      btn('⬇️', t('downloadBackup'), async () => { await saveBackup(null, await whole()); DB.setMeta('backupAt:' + DB.sid(), Date.now()); showLast(); }, 'primary big', { id: 'backupBtn' }), last,
      DB.pastYear() ? null : [h('label', { class: 'btn soft big up', for: 'restoreFile' }, icon('⬆️'), h('span', null, t('restore'))), file],
      h('p', { class: 'note warn' }, '🔒 ' + t('backupPrivate')),
      h('ul', { class: 'refs' }, counts)) });
  };

  /* ---------- activity log: who did what, when, and what was changed from what to what ---------- */
  const ACTION_ICON = { create: '➕', update: '✏️', delete: '🗑️', login: '🔑', logout: '🚪' };
  function changeText(entity, key, change) {
    const def = S.E[entity];
    const f = def && def.fields.find(x => x.n === key);
    if (key === 'active') return change[1] === false ? '🚫 ' + t('disabled') : '✅ ' + t('enabled');
    if (key === 'password') return '🔑 ' + t('passwordChanged');
    if (!f) return '';
    const value = v => (v === null || v === undefined || v === '' ? '—' : show(entity, key, { [key]: v }) || String(v));
    /* private details and pictures are only named */
    return g.UI.fieldLabel(f) + (Array.isArray(change) ? ': ' + value(change[0]) + ' → ' + value(change[1]) : ' ✏️');
  }
  M.audit = function (root) {
    const box = h('div', { class: 'stack' });
    const what = e => { const def = S.E[e.entity]; const rec = def && DB.get(e.entity, e.record_id); return (def ? t(def.label) : e.entity) + (rec ? ' · ' + Sc.rowTitle(e.entity, rec) : ''); };
    const row = e => {
      const d = new Date(e.at);
      const changes = Object.entries(e.changes || {}).map(([k, v]) => changeText(e.entity, k, v)).filter(Boolean);
      return h('div', { class: 'row static log' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, ACTION_ICON[e.action] || '📝'),
        h('span', { class: 'grow' }, h('strong', null, (e.by_user || '—') + ' · ' + t('log_' + e.action)), h('small', null, what(e)), changes.map(c => h('small', { class: 'change' }, c))),
        h('small', null, g.I18N.date(U.ymd(d), true) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes())));
    };
    const draw = () => { const list = DB.all('audit_log').slice().reverse(); clear(box).append(list.length ? Sc.paged(list, row, 50) : empty(t('empty'))); };
    shell(root, { title: t('auditLog'), icon: '🕵️', body: box });
    if (!DB.remote) return draw();
    /* online the database writes the diary: fetch what is in it now */
    box.append(h('p', { class: 'center' }, '⏳ ' + t('loading')));
    g.Remote.diary().then(draw, () => clear(box).append(h('p', { class: 'note warn' }, '📡 ' + t('errNetwork'))));
  };

  /* ---------- help ---------- */
  M.help = function (root) {
    const online = g.Remote.configured(); /* with a database there is nothing left to connect */
    const r = role(), family = r === 'parent' || r === 'student', office = isBoss() || r === 'staff';
    const items = [
      isBoss() && ['🌱', 'q_setup', online ? 'a_setupOnline' : 'a_setup'], office && ['➕', 'q_add', 'a_add'], isBoss() && ['🗑️', 'q_delete', 'a_delete'], office && ['💰', 'q_fee', 'a_fee'],
      r === 'teacher' && ['🙋', 'q_att', 'a_att'], r === 'teacher' && ['💯', 'q_marks', 'a_marks'],
      family && ['👀', 'q_see', 'a_see'], family && ['💰', 'q_payFee', 'a_payFee'], (family || r === 'teacher' || r === 'staff' || r === 'other') && ['🌴', 'q_leave', 'a_leave'],
      (r === 'teacher' || r === 'staff' || r === 'other') && ['💵', 'q_salary', 'a_salary'],
      r !== 'other' && ['💬', 'q_wa', family ? 'a_waFamily' : 'a_wa'], isBoss() && !online && ['💻', 'q_db', 'a_db'], ['🔑', 'q_pass', 'a_pass']
    ].filter(Boolean);
    shell(root, { title: t('help'), icon: '❓', body: h('div', { class: 'stack' }, items.map(([i, q, a]) => h('details', { class: 'panel' },
      h('summary', null, icon(i), ' ', t(q)), h('p', null, t(a)), ibtn('🔊', t('readAloud'), () => speak(t(q) + '. ' + t(a)))))) });
  };

  /* ---------- admission enquiry -> student ---------- */
  M.admit = function (enquiry, after) {
    const sections = M.openSections().filter(s => s.class_id === enquiry.class_id);
    if (!sections.length) return oops(t('oops'), t('addFirst', { what: t('sections') }));
    /* a number already on record brings that parent; a new one is only written on the form,
       and saved with the child */
    const known = DB.one('guardians', { mobile: enquiry.mobile });
    const who = known ? { guardian_id: known.id } : { newParent: { slot: 'guardian', name: enquiry.parent_name, mobile: enquiry.mobile } };
    Sc.edit('students', null, async () => { await DB.update('enquiries', enquiry.id, { status: 'admitted' }); celebrate(t('admitted'), enquiry.child_name, '🎒'); if (after) after(); },
      { preset: Object.assign({ name: enquiry.child_name, section_id: C.roomiest(sections, DB.all('students')).id }, who) });
  };

  /* ---------- day book: what came in and went out on one day ---------- */
  M.daybook = function (root) {
    const past = DB.pastYear();
    const last = past ? [String(past.end_date), U.today()].sort()[0] : U.today();
    let day = last;
    const box = h('div', { class: 'stack' });
    const sum = (list, key) => list.reduce((n, x) => n + Number(x[key || 'amount'] || 0), 0);
    const of = () => ({
      inn: DB.all('payments').filter(p => p.date === day && !p.cancelled),
      spent: DB.all('expenses').filter(x => x.date === day && x.active !== false),
      /* salaries are for the office head alone */
      pay: isBoss() ? DB.all('salaries').filter(x => x.paid_date === day) : []
    });
    /* cash, UPI, bank and cheque apart, because each is counted in a different place */
    const byMode = d => S.OPT.mode.map(m => {
      const inn = sum(d.inn.filter(x => (x.mode || 'cash') === m)), out = sum(d.spent.filter(x => (x.mode || 'cash') === m)) + sum(d.pay.filter(x => (x.mode || 'bank') === m), 'net');
      return { m, inn, out };
    }).filter(x => x.inn || x.out);
    const modeRows = d => byMode(d).map(x => [t('o_' + x.m), money(x.inn), money(x.out), money(x.inn - x.out)])
      .concat([[h('b', null, t('total')), h('b', null, money(sum(d.inn))), h('b', null, money(sum(d.spent) + sum(d.pay, 'net'))), h('b', null, money(sum(d.inn) - sum(d.spent) - sum(d.pay, 'net')))]]);
    const head = () => [t('mode'), t('moneyIn'), t('moneyOut'), t('moneyLeft')];
    const who = p => { const s = DB.get('students', p.student_id); return s ? s.name : '—'; };
    const staffName = x => (DB.get('staff', x.staff_id) || {}).name || '—';
    const spentOn = x => [title('expense_heads', DB.get('expense_heads', x.expense_head_id)), x.paid_to].filter(Boolean).join(' · ');
    const line = (ic, name, sub, amount, onclick) => h(onclick ? 'button' : 'div', { type: onclick ? 'button' : null, class: 'row' + (onclick ? '' : ' static'), onclick: onclick || null },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, ic), h('span', { class: 'grow' }, h('strong', null, name), h('small', null, sub)), h('b', { class: 'amt' }, money(amount)));
    function draw() {
      const d = of(), out = sum(d.spent) + sum(d.pay, 'net');
      clear(box);
      box.append(h('div', { class: 'stats' }, [['💰', sum(d.inn), 'moneyIn'], ['💸', out, 'moneyOut'], ['🧮', sum(d.inn) - out, 'moneyLeft']]
        .map(([ic, n, key]) => h('div', { class: 'stat' }, icon(ic), h('strong', null, money(n)), h('span', null, t(key))))));
      if (!d.inn.length && !d.spent.length && !d.pay.length) return box.append(empty(t('nothingThatDay')));
      box.append(h('div', { class: 'scroll' }, g.Print.table(head(), modeRows(d))));
      if (d.inn.length) box.append(h('h3', null, '🧾 ' + t('receipts') + ' (' + d.inn.length + ')'), Sc.paged(d.inn, p => line('🧾', who(p), [p.receipt_no, t('o_' + (p.mode || 'cash'))].join(' · '), p.amount, () => Sc.detail('payments', p, draw)), 30));
      if (d.spent.length) box.append(h('h3', null, '💸 ' + t('expenses') + ' (' + d.spent.length + ')'), Sc.paged(d.spent, x => line('💸', spentOn(x), [x.note, t('o_' + (x.mode || 'cash'))].filter(Boolean).join(' · '), x.amount, () => Sc.detail('expenses', x, draw)), 30));
      if (d.pay.length) box.append(h('h3', null, '💵 ' + t('salaries') + ' (' + d.pay.length + ')'), Sc.paged(d.pay, x => line('💵', staffName(x), g.I18N.monthName(x.month) + ' · ' + t('o_' + (x.mode || 'bank')), x.net), 30));
    }
    const pick = h('input', { type: 'date', id: 'bookDay', value: day, max: last, min: past ? String(past.start_date) : null, 'aria-label': t('date'), onchange: e => { day = e.target.value || last; pick.value = day; step.next.disabled = day >= last; draw(); } });
    const move = n => { const [y, m, dd] = day.split('-').map(Number); const to = U.ymd(new Date(y, m - 1, dd + n)); day = to > last ? last : to; pick.value = day; step.next.disabled = day >= last; draw(); };
    const step = { prev: ibtn('◀️', t('prevDay'), () => { beep('click'); move(-1); }, 'soft'), next: ibtn('▶️', t('nextDay'), () => { beep('click'); move(1); }, 'soft') };
    step.next.disabled = day >= last;
    const print = () => {
      const d = of();
      g.Print.sheet(t('dayBook') + ' · ' + g.I18N.date(day), [g.Print.table(head(), modeRows(d)),
        d.inn.length ? h('h3', null, t('receipts')) : null, d.inn.length ? g.Print.table([t('receiptNo'), t('name'), t('mode'), t('amount')], d.inn.map(p => [p.receipt_no, who(p), t('o_' + (p.mode || 'cash')), money(p.amount)])) : null,
        d.spent.length ? h('h3', null, t('expenses')) : null, d.spent.length ? g.Print.table([t('expenseHead'), t('mode'), t('amount')], d.spent.map(x => [spentOn(x), t('o_' + (x.mode || 'cash')), money(x.amount)])) : null,
        d.pay.length ? h('h3', null, t('salaries')) : null, d.pay.length ? g.Print.table([t('name'), t('mode'), t('amount')], d.pay.map(x => [staffName(x), t('o_' + (x.mode || 'bank')), money(x.net)])) : null].filter(Boolean),
        { date: day });
    };
    draw();
    shell(root, { title: t('dayBook'), icon: '📒', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, step.prev, h('label', { class: 'pick grow' }, icon('📅'), pick), step.next, btn('🖨️', t('print'), print, 'soft', { id: 'bookPrint' })), box) });
  };

  /* ---------- reminders: whom to write to today, one tap each ---------- */
  M.reminders = function (root) {
    const r = role(), today = U.today(), school = DB.school().name;
    const mayFees = (isBoss() || r === 'staff') && can('payments', 'r');
    const sent = DB.meta('reminded:' + DB.sid(), {});
    const done = sent.day === today ? sent.ids : [];
    const mark = id => { if (!done.includes(id)) done.push(id); DB.setMeta('reminded:' + DB.sid(), { day: today, ids: done }); };
    const own = r === 'teacher' ? new Set(M.mySections().map(x => x.id)) : null;
    const away = new Set(DB.where('student_attendance', { date: today }).filter(x => x.status === 'A').map(x => x.student_id));
    const students = Sc.sortRows('students', DB.live('students').filter(s => !own || own.has(s.section_id)));
    const lists = [['absent', '🙋', 'qfAbsent', students.filter(s => away.has(s.id)).map(s => ({ s, text: t('msgAbsent', { name: s.name, date: g.I18N.date(today), school }) }))]];
    if (mayFees) {
      const upi = DB.school().upi_id;
      lists.push(['fees', '💰', 'qfFees', Sc.sortRows('students', M.billed().filter(s => !own || own.has(s.section_id))).map(s => ({ s, due: g.Fees.ledger(s).balance })).filter(x => x.due > 0).sort((a, b) => b.due - a.due)
        .map(x => Object.assign(x, { text: t('msgFee', { name: x.s.name, amount: money(x.due), school }) + (upi ? ' UPI: ' + upi : '') }))]);
    }
    let pick = lists[0][3].length || lists.length < 2 ? 'absent' : 'fees';
    const box = h('div', { class: 'stack' });
    function draw() {
      const list = lists.find(x => x[0] === pick);
      clear(box).append(h('div', { class: 'chips quick filters' }, lists.map(([id, ic, label, rows]) =>
        h('button', { type: 'button', class: 'pickchip' + (pick === id ? ' on' : ''), 'data-list': id, 'aria-pressed': String(pick === id), onclick: () => { beep('pop'); pick = id; draw(); } }, ic + ' ' + t(label), h('b', null, String(rows.length))))));
      if (!list[3].length) return box.append(empty(t('nothingYet'), '🎉'));
      box.append(Sc.paged(list[3], x => {
        const gd = DB.get('guardians', x.s.guardian_id) || {}, mobile = gd.mobile || x.s.mobile, key = list[0] + ':' + x.s.id;
        const chip = h('span', { class: 'chip ok', hidden: !done.includes(key) }, '✔️ ' + t('sentToday'));
        const wa = M.waButton(mobile, x.text, t('sendWhatsApp'));
        wa.addEventListener('click', () => { mark(key); chip.hidden = false; });
        return h('div', { class: 'row static remind', 'data-id': x.s.id }, avatar(x.s, '🧒'),
          h('span', { class: 'grow' }, h('strong', null, x.s.name + (x.due ? ' · ' + money(x.due) : '')), h('small', null, [M.sectionName(x.s.section_id), gd.name, mobile].filter(Boolean).join(' · ')), chip),
          h('div', { class: 'acts' }, mobile ? h('a', { class: 'btn soft', href: 'tel:+91' + mobile }, icon('📞'), h('span', null, t('call'))) : null, wa));
      }, 40));
    }
    draw();
    shell(root, { title: t('reminders'), icon: '📨', hint: t('hintReminders'), body: box });
  };

  /* ---------- the driver's own bus: who rides it and whom to call ---------- */
  const busesHere = () => DB.live('vehicles').filter(v => v.staff_id && v.staff_id === Auth.user.staff_id).map(v => ({ id: v.id, number: v.number,
    routes: DB.live('routes').filter(x => x.vehicle_id === v.id).map(x => ({ id: x.id, name: x.name, stops: x.stops,
      children: Sc.sortRows('students', DB.live('students').filter(s => s.route_id === x.id)).map(s => { const gd = DB.get('guardians', s.guardian_id) || {}; return { name: s.name, class: M.sectionName(s.section_id), parent: gd.name, mobile: gd.mobile || s.mobile }; }) })) }));
  M.mybus = function (root) {
    const box = h('div', { class: 'stack' });
    const draw = buses => {
      clear(box);
      if (!buses.length) return box.append(empty(t('noBusYet'), '🚌'));
      for (const bus of buses) {
        box.append(h('h2', { class: 'center' }, '🚌 ' + bus.number));
        for (const route of bus.routes) {
          box.append(h('section', { class: 'panel' }, h('h3', null, '🗺️ ' + tv(route.name) + ' (' + route.children.length + ')'), route.stops ? h('p', { class: 'note' }, tv(route.stops)) : null,
            route.children.length ? h('div', { class: 'rows' }, route.children.map(c => h('div', { class: 'row static' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, '🧒'),
              h('span', { class: 'grow' }, h('strong', null, c.name), h('small', null, [t('class') + ' ' + c.class, c.parent].filter(Boolean).join(' · ')),
                c.mobile ? g.UI.phone(c.mobile) : null)))) : empty(t('empty'))));
        }
      }
    };
    shell(root, { title: t('myBus'), icon: '🚌', body: box });
    if (!DB.remote) return draw(busesHere());
    box.append(h('p', { class: 'center' }, '⏳ ' + t('loading')));
    g.Remote.myBus().then(x => draw(x || []), () => clear(box).append(h('p', { class: 'note warn' }, '📡 ' + t('errNetwork'))));
  };

  M.ledgerOf = s => g.Fees.ledger(s);
})(window);
