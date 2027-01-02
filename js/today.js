/* today.js - what a family sees first: how today looks for each child, buttons on the child's
   own card, and five big cards for everything else. A teacher sees today's own periods. */
(function (g) {
  'use strict';
  const { h, btn, beep, icon, avatar, phone } = g.UI;
  const { t, tv, money } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = () => g.Screens, M = () => g.Modules;

  const family = () => ['parent', 'student'].includes(Sc().role());
  const firstName = s => String(s.name || '').split(' ')[0];
  const dateShort = d => g.I18N.date(d, true);
  const ahead = d => Math.round((new Date(d + 'T00:00:00') - new Date(U.today() + 'T00:00:00')) / 864e5);
  const whenWord = d => { const n = ahead(d); return n <= 0 ? t('today') : n === 1 ? t('tomorrow') : t('inDays', { n }); };
  const name = (table, id) => { const r = id && DB.get(table, id); return r ? tv(r.name) : ''; };

  /* ---------- what today holds ---------- */
  const periodsOf = (match) => {
    const day = String(C.weekdayOf(U.today()));
    return DB.live('timetable').filter(x => String(x.day) === day && match(x))
      .map(x => ({ x, p: DB.get('periods', x.period_id) })).filter(o => o.p && !o.p.is_break)
      .sort((a, b) => String(a.p.start_time).localeCompare(b.p.start_time));
  };
  const homeworkOf = s => DB.live('homework').filter(x => x.section_id === s.section_id && String(x.due) >= U.today())
    .sort((a, b) => String(a.due).localeCompare(b.due));
  const examOf = s => {
    const sec = DB.get('sections', s.section_id);
    if (!sec) return null;
    return DB.live('exam_schedule').filter(x => x.class_id === sec.class_id && String(x.date) >= U.today() && M().takesSubject(s, sec.class_id, x.subject_id))
      .sort((a, b) => String(a.date).localeCompare(b.date) || String(a.time || '').localeCompare(b.time || ''))[0] || null;
  };
  const markedToday = s => DB.where('student_attendance', { date: U.today() }).find(a => a.student_id === s.id);
  const ATT = { P: ['🟢', 'ok'], A: ['🔴', 'warn'], L: ['🟡', ''], H: ['🌓', ''] };

  /* a line of the card that opens what it is about: a screen (its name) or a pop-up (a function) */
  const line = (ic, main, side, go, extra) => h('button', { type: 'button', class: 'tline' + (extra || ''), onclick: () => { beep('click'); if (typeof go === 'function') go(); else g.App.go(go); } },
    h('span', { class: 'tic', 'aria-hidden': 'true' }, ic), h('span', { class: 'grow' }, main), side ? h('small', null, side) : null);
  const periodChips = (list, what) => h('div', { class: 'periods' }, list.map(({ x, p }) => h('span', { class: 'period' }, h('b', null, String(p.start_time).slice(0, 5)), ' ', what(x))));

  const offFor = s => M().holidayName(U.today(), { classId: (DB.get('sections', s.section_id) || {}).class_id || '' });
  const offLine = name => h('p', { class: 'dayoff' }, '🎉 ' + t('closedToday', { name }));
  /* saidOnce: the holiday is the same for every child and already written at the top of the card */
  /* one homework: opens it, with the teacher's files and the place to hand the work in */
  function homeworkLine(s, w) {
    const done = g.Files.of('homework', w.id).some(f => f.student_id === s.id);
    return line(done ? '✅' : '✏️', [name('subjects', w.subject_id), tv(w.title)].filter(Boolean).join(': '), done ? t('handedInShort') : '⏳ ' + whenWord(w.due),
      () => Sc().detail('homework', w, () => g.App.route()), ' hw' + (done ? ' done' : ''));
  }
  /* the button that opens an online class; the link is always https, as the field allows nothing else */
  const join = (w, cls) => btn('🎥', t('joinClass'), () => { beep('click'); if (/^https:\/\//.test(w.link || '')) g.open(w.link, '_blank', 'noopener'); g.Online.joined(w); }, cls || 'primary', { 'data-join': w.id });
  const onlineOf = s => DB.live('online_classes').filter(x => x.section_id === s.section_id && x.date === U.today()).sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));
  function childDay(s, many, saidOnce) {
    const off = offFor(s);
    const att = markedToday(s), hw = homeworkOf(s), exam = examOf(s);
    const periods = off ? [] : periodsOf(x => x.section_id === s.section_id);
    const box = h('div', { class: 'day', 'data-day': s.id });
    if (many) box.append(h('h4', null, '🧒 ' + firstName(s), h('small', null, ' · ' + M().sectionName(s.section_id))));
    if (off) { if (!saidOnce) box.append(offLine(off)); }
    else if (att) box.append(h('p', { class: 'chipline' }, h('span', { class: 'chip ' + (ATT[att.status] || ATT.P)[1] }, (ATT[att.status] || ATT.P)[0] + ' ' + t('attToday', { what: t('o_' + att.status) }))));
    if (periods.length) box.append(periodChips(periods, x => name('subjects', x.subject_id)));
    for (const w of onlineOf(s)) box.append(h('div', { class: 'todayline online' }, h('span', { class: 'grow' }, '💻 ' + [String(w.start_time).slice(0, 5), name('subjects', w.subject_id)].filter(Boolean).join(' · ')), join(w, 'primary small')));
    for (const w of hw.slice(0, 3)) box.append(homeworkLine(s, w));
    if (hw.length > 3) box.append(line('➕', t('moreHomework', { n: hw.length - 3 }), '', 'list-homework'));
    /* the bus today: when the child got on, and when they got down */
    for (const b of DB.live('bus_ticks').filter(x => x.student_id === s.id && x.date === U.today()).sort((a, c) => String(a.on_at).localeCompare(String(c.on_at))))
      box.append(line('🚌', t('o_' + b.trip) + ': ' + [b.on_at ? t('boarded') + ' ' + String(b.on_at).slice(0, 5) : '', b.off_at ? t('gotDown') + ' ' + String(b.off_at).slice(0, 5) : ''].filter(Boolean).join(' · '), '', 'group-bus', ' busline'));
    const note = g.Life.unread(s).length;
    if (note) box.append(line('📬', t('diaryNew', { n: note }), '', () => g.Life.openDiary(s), ' diary'));
    const slip = g.Life.slipsWaiting(s)[0];
    if (slip) box.append(line('🎟️', t('slipAsk', { title: slip.title }), t('answerBy') + ' ' + dateShort(slip.last_date), 'do-slips', ' slipline'));
    const early = DB.live('early_pickups').find(x => x.student_id === s.id && x.date === U.today());
    if (early) box.append(line('🏃', t('earlyLine', { time: String(early.at_time).slice(0, 5), status: t('o_' + early.status) }), '', 'list-early_pickups', ' earlyline'));
    const week = U.ymd(new Date(Date.now() - 6 * 864e5));
    const stars = g.Life.starsOf(s.id).filter(x => String(x.date) >= week);
    if (stars.length) box.append(line('⭐', stars.slice(0, 2).map(x => x.reason).join(' · '), '⭐ ' + stars.length, 'do-stars', ' starline'));
    if (exam) box.append(line('🗒️', [t('nextExam'), name('exam_types', exam.exam_type_id), name('subjects', exam.subject_id)].filter(Boolean).join(' · '), dateShort(exam.date) + ' · ' + whenWord(exam.date), 'list-exam_schedule', ' exam'));
    if (box.children.length === (many ? 1 : 0) && !off) box.append(h('p', { class: 'muted' }, '😊 ' + t('nothingToday')));
    return box;
  }

  /* for a family: today for each child, on one card */
  function card() {
    if (DB.pastYear() || !family()) return null;
    const kids = Sc().mine().students.filter(s => s.active !== false);
    if (!kids.length) return null;
    const offs = [...new Set(kids.map(offFor))];
    const same = kids.length > 1 && offs.length === 1 && offs[0] ? offs[0] : '';
    return h('section', { class: 'panel today', id: 'todayCard' }, h('h3', null, '📅 ' + t('todayCard'), h('small', null, ' · ' + g.I18N.weekday(C.weekdayOf(U.today())) + ', ' + dateShort(U.today()))),
      same ? offLine(same) : null, kids.map(s => childDay(s, kids.length > 1, !!same)));
  }

  /* for a teacher (or anyone with periods): today's own periods */
  function mine() {
    const staff = Auth.user.staff_id;
    if (DB.pastYear() || family() || !staff) return null;
    const own = DB.live('timetable').some(x => x.teacher_id === staff);
    const extra = g.Life.takenBy(staff);
    if (!own && !extra.length) return null;
    const off = M().holidayName(U.today(), { staff: true });
    const list = off ? [] : periodsOf(x => x.teacher_id === staff);
    /* in place of somebody who is away */
    const taken = off ? [] : extra.map(a => ({ a, x: DB.live('timetable').find(t => t.section_id === a.section_id && t.period_id === a.period_id && String(t.day) === String(C.weekdayOf(U.today()))), p: DB.get('periods', a.period_id) })).filter(o => o.p)
      .sort((a, b) => String(a.p.start_time).localeCompare(b.p.start_time));
    return h('section', { class: 'panel today', id: 'myPeriods' }, h('h3', null, '📅 ' + t('myPeriodsToday'), h('small', null, ' · ' + g.I18N.weekday(C.weekdayOf(U.today())))),
      off ? h('p', { class: 'dayoff' }, '🎉 ' + t('closedToday', { name: off }))
        : list.length ? h('div', { class: 'periods' }, list.map(({ x, p }) => h('button', { type: 'button', class: 'period', onclick: () => { beep('click'); g.App.go('do-timetable'); } },
          h('b', null, String(p.start_time).slice(0, 5)), ' ', M().sectionName(x.section_id) + ' · ' + name('subjects', x.subject_id))))
          : h('p', { class: 'muted' }, '☕ ' + t('noPeriodsToday')),
      taken.length ? h('div', { class: 'periods taken' }, taken.map(({ a, x, p }) => h('span', { class: 'period extra' }, h('b', null, String(p.start_time).slice(0, 5)), ' 🔁 ', [M().sectionName(a.section_id), x ? name('subjects', x.subject_id) : '', a.absent_id ? t('arrangementFor', { name: (DB.get('staff', a.absent_id) || {}).name || '' }) : ''].filter(Boolean).join(' · ')))) : null);
  }

  /* ---------- the child's card, with the buttons used most ---------- */
  function kids() {
    const past = DB.pastYear();
    return Sc().mine().students.map(s => {
      const a = g.Fees.attendance(s.id), f = past ? null : g.Fees.ledger(s);
      const acts = [];
      if (!past && s.active !== false) {
        if (Sc().can('payments', 'r') && f.balance > 0) acts.push(btn('💰', t('payFees'), () => { beep('click'); g.App.go('student-' + s.id + '-fees'); }, 'primary', { 'data-pay': s.id }));
        if (Sc().can('leaves', 'c')) acts.push(btn('🌴', t('applyLeave'), () => { beep('click'); Sc().edit('leaves', null, () => g.App.route(), { preset: { student_id: s.id } }); }, 'soft', { 'data-leave': s.id }));
        const fresh = g.Life.unread(s).length;
        const diary = btn('📔', t('diary'), () => { beep('click'); g.Life.openDiary(s); }, 'soft', { 'data-diary': s.id });
        if (fresh) diary.append(h('b', { class: 'badge' }, String(fresh)));
        acts.push(diary);
      }
      return h('div', { class: 'kidbox' }, h('button', { type: 'button', class: 'kid', 'data-student': s.id, onclick: () => { beep('click'); g.App.go('student-' + s.id); } },
        avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('class') + ' ' + M().sectionName(s.section_id))),
        h('span', { class: 'chip ' + (a.percent >= 75 ? 'ok' : 'warn') }, '🙋 ' + a.percent + '%'),
        past ? h('span', { class: 'chip' }, '💰 ' + money(g.Fees.paidIn(s.id, past))) : h('span', { class: 'chip ' + (f.balance > 0 ? 'warn' : 'ok') }, f.balance > 0 ? '💰 ' + money(f.balance) : '✅ ' + t('paid'))),
        acts.length ? h('div', { class: 'kidacts' }, acts) : null);
    });
  }

  /* ---------- five big cards ---------- */
  const GROUPS = [
    ['study', '📚', 'famStudy', ['homework', 'online_classes', 'exams', 'quiz', 'diary', 'stars', 'syllabus', 'marks', 'reportcard', 'progress', 'timetable', 'exam_schedule']],
    ['fees', '💰', 'fees', ['fees', 'payments', 'concessions']],
    ['days', '🙋', 'famDays', ['attendance', 'leaves', 'early_pickups']],
    ['school', '🏫', 'famSchool', ['notices', 'slips', 'calendar', 'gallery', 'complaints', 'certificates', 'myrequests', 'documents', 'privacy']],
    ['bus', '🚌', 'famBus', ['library', 'books', 'hostel']]
  ];
  /* never a card of their own for a family: the children have their own cards, and the bus is shown whole */
  const AWAY = ['students', 'guardians', 'settings', 'help', 'whatsapp', 'vehicles', 'routes', 'allocations', 'mybus', 'reports'];
  function members(key) {
    const all = Sc().visible().filter(m => !AWAY.includes(m.id));
    const group = GROUPS.find(x => x[0] === key);
    const list = group[3].map(id => all.find(m => m.id === id)).filter(Boolean);
    /* whatever is not in any group goes with the school's, so that nothing gets lost */
    if (key === 'school') list.push(...all.filter(m => !GROUPS.some(x => x[3].includes(m.id))));
    return list;
  }
  const LABEL = m => (m.id === 'attendance' ? (Sc().role() === 'student' ? 'myAttendance' : 'childAttendance') : m.id === 'leaves' ? 'applyLeave' : '');

  /* a few words under each card saying what is waiting inside */
  function hint(key, list) {
    const students = Sc().mine().students.filter(s => s.active !== false);
    const past = DB.pastYear();
    if (key === 'study' && !past) {
      const hw = students.reduce((n, s) => n + homeworkOf(s).length, 0);
      const exam = students.map(examOf).filter(Boolean).sort((a, b) => String(a.date).localeCompare(b.date))[0];
      const words = [hw ? t('homeworkN', { n: hw }) : '', exam ? t('examOnDay', { date: dateShort(exam.date) }) : ''].filter(Boolean);
      if (words.length) return words.join(' · ');
    }
    if (key === 'fees' && !past) {
      const due = students.reduce((n, s) => n + Math.max(0, g.Fees.ledger(s).balance), 0);
      return due > 0 ? t('dueAmount', { amount: money(due) }) : '✅ ' + t('paid');
    }
    if (key === 'days') {
      return students.map(s => { const a = g.Fees.attendance(s.id); return (students.length > 1 ? firstName(s) + ' ' : '') + '🙋 ' + a.percent + '%'; }).join(' · ');
    }
    if (key === 'school' && !past) {
      const week = U.ymd(new Date(Date.now() - 7 * 864e5));
      const fresh = Sc().scoped('notices', DB.live('notices')).filter(n => String(n.date) >= week).length;
      if (fresh) return '📢 ' + t('newNotices', { n: fresh });
    }
    if (key === 'bus') {
      const words = [...new Set(students.map(busOf).filter(Boolean).map(b => b.vehicle ? '🚌 ' + b.vehicle.number : '🗺️ ' + tv(b.route.name)))];
      const out = DB.live('issues').filter(x => !x.return_date && students.some(s => s.id === x.student_id)).length;
      if (out) words.push('📚 ' + t('booksWithChild', { n: out }));
      if (words.length) return words.join(' · ');
    }
    return list.map(m => t(LABEL(m) || m.label)).join(', ');
  }

  const groups = () => GROUPS.map(([key, ic, label]) => {
    const list = members(key);
    const bus = key === 'bus' && Sc().mine().students.some(busOf);
    if (!list.length && !bus) return null;
    return h('button', { type: 'button', class: 'famcard ' + key, 'data-go': 'group-' + key, onclick: () => { beep('click'); g.App.go('group-' + key); } },
      h('span', { class: 'tic', 'aria-hidden': 'true' }, ic), h('span', { class: 'grow' }, h('strong', null, t(label)), h('small', null, hint(key, list))), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
  }).filter(Boolean);

  /* the whole home page of a parent or a student, below the greeting */
  function home() {
    const students = Sc().mine().students;
    /* a parent who has not yet said yes to the school keeping their child's details is asked to read the notice */
    const ask = Sc().role() === 'parent' && g.Life && students.some(s => s.active !== false && !g.Life.agreed(s))
      ? btn('🔒', t('privacyNudge'), () => g.App.go('do-privacy'), 'wide', { id: 'privacyNudge' }) : null;
    return [card(), students.length ? h('div', { class: 'kids' }, kids()) : Sc().empty(t('noChild')), h('div', { class: 'famcards' }, groups()), ask];
  }

  /* ---------- the child's own bus: where it goes and whom to call ---------- */
  function busOf(s) {
    const route = s && s.route_id && DB.get('routes', s.route_id);
    if (!route) return null;
    return { route, vehicle: route.vehicle_id ? DB.get('vehicles', route.vehicle_id) : null };
  }
  const person = (ic, label, who, mobile) => (who ? h('div', { class: 'row static' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, ic),
    h('span', { class: 'grow' }, h('strong', null, who), h('small', null, label), mobile ? phone(mobile) : null)) : null);
  function busPanels() {
    const students = Sc().mine().students.filter(s => s.active !== false);
    return students.map(s => {
      const b = busOf(s);
      if (!b) return null;
      const v = b.vehicle;
      return h('section', { class: 'panel bus', 'data-bus': s.id }, h('h3', null, '🚌 ' + (v ? v.number : tv(b.route.name)), students.length > 1 ? h('small', null, ' · ' + firstName(s)) : null),
        h('p', null, '🗺️ ' + tv(b.route.name)), b.route.stops ? h('p', { class: 'note' }, '📍 ' + tv(b.route.stops)) : null,
        v ? h('div', { class: 'rows' }, person('🧑‍✈️', t('driver'), v.driver, v.driver_mobile), person('🧑', t('conductor'), v.helper, v.helper_mobile)) : h('p', { class: 'muted' }, t('noBusForRoute')));
    }).filter(Boolean);
  }

  /* one of the five: its things as big buttons (the bus card also shows the bus itself) */
  function group(root, key) {
    const found = GROUPS.find(x => x[0] === key);
    if (!found || !family()) return Sc().show(root, 'home');
    const [, ic, label] = found;
    const list = members(key);
    const body = h('div', { class: 'stack' });
    if (key === 'bus') body.append(...busPanels());
    if (list.length) body.append(Sc().tileRow('', list.map(m => Sc().tile(m, true, LABEL(m)))));
    if (!body.children.length) body.append(Sc().empty(t('empty')));
    Sc().shell(root, { title: t(label), icon: ic, body });
  }

  g.Today = { card, mine, kids, home, group, busPanels, busOf, join };
})(window);
