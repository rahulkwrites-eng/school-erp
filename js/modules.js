/* modules.js - student page, attendance, timetable, marks, promotion, fees and salaries. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, oops, celebrate, confirm, toast, saved, guide, form, title, show, avatar, icon, confetti } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = g.Screens;
  const { can, isBoss, role, shell, mine, empty } = Sc;

  /* ---------- shared helpers ---------- */
  const currentSession = () => DB.live('sessions').find(s => s.is_current) || DB.live('sessions')[0] || null;
  const classOf = s => (DB.get('sections', s.section_id) || {}).class_id;
  const sectionName = id => title('sections', DB.get('sections', id));
  const sections = () => Sc.sortRows('sections', DB.live('sections').slice());
  const studentsIn = id => DB.live('students').filter(s => s.section_id === id).sort((a, b) => (a.roll_no || 999) - (b.roll_no || 999) || a.name.localeCompare(b.name));
  const isDemo = () => DB.demo || DB.school().udise === '00000000000';

  /* ---------- school years ---------- */
  const yearId = () => (DB.year() || {}).id;
  const years = () => DB.live('sessions').slice().sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
  const yearPicker = (id, value, onchange) => picker(id, t('session'), years().map(y => [y.id, y.name]), value, onchange);
  /* years that have marks (of one child, when asked), newest first */
  const markedYears = student => {
    const found = new Set();
    for (const m of DB.all('marks')) if (!student || m.student_id === student) found.add(m.session_id);
    return years().filter(y => found.has(y.id));
  };
  /* exams that have marks in this year */
  const markedExams = (year, student) => {
    const found = new Set();
    for (const m of DB.all('marks')) if (m.session_id === year && (!student || m.student_id === student)) found.add(m.exam_type_id);
    return Sc.sortRows('exam_types', DB.all('exam_types').filter(e => found.has(e.id)));
  };
  /* one year's marks of one exam, child by child (the mark book gets long over the years) */
  const markBook = (year, exam) => {
    const book = new Map();
    for (const m of DB.all('marks')) {
      if (m.session_id !== year || m.exam_type_id !== exam) continue;
      if (!book.has(m.student_id)) book.set(m.student_id, []);
      book.get(m.student_id).push(m);
    }
    return book;
  };
  /* who was in this class in that year: today's list for the running year, the mark book for older ones */
  const classList = (section, year, book) => year === yearId() ? studentsIn(section)
    : [...book].filter(([, list]) => list.some(m => m.section_id === section)).map(([id]) => DB.get('students', id)).filter(Boolean);

  const Fees = {
    ledger: s => C.ledger({ student: s, classId: classOf(s), session: currentSession(), heads: DB.all('fee_heads'), structure: DB.all('fee_structure'),
      payments: DB.all('payments'), concessions: DB.all('concessions'), certificates: DB.all('certificates'), route: DB.get('routes', s.route_id), today: U.today() }),
    attendance: (id, month) => {
      const y = DB.year() || {};
      /* without a month: the school year on screen */
      return C.attendance(DB.where('student_attendance', { student_id: id }).filter(r => month ? r.date.startsWith(month) : (!y.start_date || (r.date >= y.start_date && r.date <= y.end_date))));
    },
    /* one child's receipts of one school year, newest first */
    receiptsIn: (id, y) => DB.where('payments', { student_id: id }).filter(p => !p.cancelled && Sc.inYear('payments', p, y)).sort((a, b) => String(b.date).localeCompare(a.date)),
    paidIn: (id, y) => Fees.receiptsIn(id, y).reduce((n, p) => n + Number(p.amount), 0)
  };

  /* In the demo the numbers are made up, so WhatsApp opens without a number. */
  const waLink = (mobile, text) => 'https://wa.me/' + (mobile && !isDemo() ? '91' + mobile : '') + '?text=' + encodeURIComponent(text);
  const waButton = (mobile, text, label) => h('a', { class: 'btn wa', href: waLink(mobile, text), target: '_blank', rel: 'noopener noreferrer' }, icon('💬'), h('span', null, label || t('sendWhatsApp')));

  function picker(id, label, options, value, onchange) {
    const sel = h('select', { id, onchange: e => onchange(e.target.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
    sel.value = value;
    return h('label', { class: 'pick' }, h('span', null, label), sel);
  }
  const sectionPicker = (value, onchange, id) => picker(id || 'secPick', t('class'), sections().map(s => [s.id, title('sections', s)]), value, onchange);
  const defaultSection = () => {
    const own = Auth.user.staff_id && sections().find(s => s.teacher_id === Auth.user.staff_id);
    return (own || sections()[0] || {}).id || '';
  };

  /* Parents with more than one child choose the child first. */
  function childChooser(root, tab, label, ic) {
    const kids = mine().students;
    if (kids.length === 1) return student(root, kids[0].id, tab);
    shell(root, { title: label, icon: ic, body: kids.length ? h('div', { class: 'rows' }, kids.map(k => Sc.rowCard('students', k, () => student(root, k.id, tab)))) : empty(t('noChild')) });
  }

  /* ---------- one student, everything ---------- */
  const TABS = [['details', '📋', 'details'], ['attendance', '🙋', 'studentAttendance'], ['marks', '💯', 'marks'], ['fees', '💰', 'fees'], ['documents', '🗂️', 'documents']];
  function student(root, id, tab) {
    const s = DB.get('students', id);
    if (!s || (['parent', 'student'].includes(role()) && !mine().studentIds.includes(id))) return Sc.show(root, 'home');
    let current = tab || 'details';
    const panel = h('div', { class: 'panel' });
    const tabs = TABS.filter(([k]) => ({ details: true, attendance: can('student_attendance', 'r'), marks: can('marks', 'r'), fees: can('payments', 'r'), documents: can('documents', 'r') })[k]);
    const bar = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, i, label]) => h('button', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => { beep('click'); current = k; paint(); } }, icon(i), h('span', null, t(label)))));
    const chips = h('div', { class: 'chips' });
    const head = h('section', { class: 'panel who' }, Sc.personFace('students', id, '🧒', () => student(root, id, current)), h('div', { class: 'grow' }, h('h2', null, s.name),
      h('p', null, t('class') + ' ' + sectionName(s.section_id) + (s.roll_no ? ' · ' + t('rollNo') + ' ' + s.roll_no : '') + ' · ' + t('admNo') + ' ' + s.adm_no), chips));
    function paint() {
      bar.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === current)));
      clear(chips);
      if (s.active === false) chips.append(h('span', { class: 'chip off' }, '🚫 ' + t('disabled')));
      if (can('student_attendance', 'r') && Fees.attendance(id).total) chips.append(h('span', { class: 'chip ok' }, '🙋 ' + Fees.attendance(id).percent + '%'));
      if (can('payments', 'r')) {
        const past = DB.pastYear(), l = past ? null : Fees.ledger(s);
        chips.append(past ? h('span', { class: 'chip' }, '💰 ' + money(Fees.paidIn(id, past))) : h('span', { class: 'chip ' + (l.balance > 0 ? 'warn' : 'ok') }, l.balance > 0 ? '💰 ' + money(l.balance) : '✅ ' + t('paid')));
      }
      clear(panel).append(views[current]());
    }

    const views = {
      details() {
        const guardian = DB.get('guardians', s.guardian_id);
        const room = DB.all('allocations').find(a => a.student_id === id && !a.to_date);
        return h('div', { class: 'stack' }, Sc.details('students', s, { skip: ['photo'] }),
          guardian ? h('section', null, h('h3', null, icon('👨‍👩‍👧'), ' ', t('parent')),
            guardian.photo || can('guardians', 'u') ? h('div', { class: 'facewrap' }, Sc.personFace('guardians', guardian.id, '🧑', () => student(root, id, current))) : null,
            Sc.details('guardians', guardian, { skip: ['photo'] }),
            can('guardians', 'r') && role() !== 'parent' ? h('div', { class: 'actions' }, waButton(guardian.mobile, DB.school().name + ': ' + s.name)) : null) : null,
          room ? h('p', null, icon('🛏️'), ' ' + t('hostelStay') + ': ' + title('rooms', DB.get('rooms', room.room_id))) : null,
          h('div', { class: 'actions' },
            can('students', 'u') ? btn('✏️', t('edit'), () => Sc.edit('students', s, () => student(root, id, current)), 'soft') : null,
            btn('🖨️', t('studentDetails'), () => g.Print.studentSheet(s), 'soft'),
            btn('🪪', t('idCard'), () => g.Print.idCards([s]), 'soft')));
      },
      attendance() {
        const past = DB.pastYear();
        const all = DB.where('student_attendance', { student_id: id }).filter(r => !past || Sc.inYear('student_attendance', r, past));
        const months = [...new Set(all.map(r => r.date.slice(0, 7)).concat((past ? String(past.start_date) : U.today()).slice(0, 7)))].sort().reverse();
        const box = h('div');
        let month = months[0];
        const draw = () => {
          const stats = Fees.attendance(id, month);
          const by = {};
          all.forEach(r => { by[r.date] = r.status; });
          const [y, m] = month.split('-').map(Number);
          const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
          const cells = [0, 1, 2, 3, 4, 5, 6].map(d => h('b', { class: 'cal-head' }, g.I18N.weekdayShort(d)));
          for (let i = 0; i < first; i++) cells.push(h('span'));
          for (let d = 1; d <= days; d++) {
            const st = by[month + '-' + U.pad(d)];
            cells.push(h('span', { class: 'cal ' + (st ? 'att-' + st : ''), title: st ? t('o_' + st) : '' }, h('i', null, d), st ? h('em', null, t('short_' + st)) : null));
          }
          clear(box).append(h('div', { class: 'stats' }, [['🟢', stats.present, 'o_P'], ['🔴', stats.absent, 'o_A'], ['🟡', stats.leave, 'o_L'], ['📊', stats.percent + '%', 'percent']].map(([i, v, k]) => h('div', { class: 'stat' }, icon(i), h('strong', null, v), h('span', null, t(k))))),
            h('div', { class: 'calgrid' }, cells));
        };
        draw();
        return h('div', { class: 'stack' }, picker('monthPick', t('month'), months.map(m => [m, g.I18N.monthName(m)]), month, v => { month = v; draw(); }), box,
          btn('🖨️', t('print'), () => g.Print.attendance(s, month), 'soft'));
      },
      marks() {
        const had = markedYears(id);
        if (!had.length) return empty(t('noMarks'));
        const box = h('div'), examBox = h('div');
        let year = had.some(y => y.id === yearId()) ? yearId() : had[0].id, exam;
        const draw = () => clear(box).append(g.Print.resultTable(s, exam, year));
        const exams = () => {
          const list = markedExams(year, id);
          exam = list[list.length - 1].id;
          clear(examBox).append(picker('examPick', t('exam'), list.map(e => [e.id, tv(e.name)]), exam, v => { exam = v; draw(); }));
          draw();
        };
        exams();
        return h('div', { class: 'stack' }, h('div', { class: 'tools' }, had.length > 1 ? yearPicker('yearPick', year, v => { year = v; exams(); }) : null, examBox), box,
          btn('🖨️', t('reportCard'), () => g.Print.reportCards([s], exam, year), 'soft'));
      },
      fees() { return feeView(s, paint); },
      documents() {
        const list = () => DB.live('documents').filter(d => d.student_id === id);
        let open = false;
        const box = h('div', { class: 'docs' });
        /* one tap on a paper: see it, replace it, cut it or delete it (only look, without that right) */
        const tap = (d, name) => {
          if (!can('documents', 'u')) return g.Photo.view(d.image, name);
          g.Photo.menu({ title: name, value: d.image, keep: !can('documents', 'd'), onChange: async v => {
            if (v) await DB.update('documents', d.id, { image: v });
            else await DB.remove('documents', d.id);
            saved(); draw();
          } });
        };
        const draw = () => {
          clear(box);
          const docs = list();
          if (!docs.length) box.append(empty(t('noDocs')));
          docs.forEach(d => {
            const name = show('documents', 'kind', d) + (d.title ? ' · ' + d.title : '');
            box.append(h('figure', null, open ? h('button', { type: 'button', class: 'imgbtn', 'aria-label': t('photo') + ': ' + name, onclick: () => { beep('click'); tap(d, name); } }, h('img', { src: d.image, alt: name })) : h('div', { class: 'lockimg' }, '🔒'), h('figcaption', null, name)));
          });
        };
        draw();
        return h('div', { class: 'stack' }, h('p', { class: 'note' }, '🛡️ ' + t('noAadhaarCopy')), box,
          h('div', { class: 'actions' },
            list().length && Sc.mayReveal('students', s) ? btn('🙈', t('showPrivate'), e => { open = !open; e.currentTarget.firstChild.textContent = open ? '🐵' : '🙈'; draw(); }, 'soft') : null,
            can('documents', 'c') ? btn('📤', t('upload'), () => Sc.edit('documents', null, () => student(root, id, 'documents'), { preset: { student_id: id } }), 'primary') : null));
      }
    };
    paint();
    shell(root, { title: s.name, icon: '🧒', body: h('div', { class: 'stack' }, head, bar, panel) });
  }

  /* ---------- student attendance ---------- */
  const STATUS = [['P', '🟢'], ['A', '🔴'], ['L', '🟡'], ['H', '🌓']];
  function segmented(current, onpick) {
    const box = h('div', { class: 'seg', role: 'group' });
    STATUS.forEach(([v, i]) => box.append(h('button', { type: 'button', class: 'st-' + v + (current === v ? ' on' : ''), 'data-status': v, 'aria-pressed': String(current === v), 'aria-label': t('o_' + v), title: t('o_' + v), onclick: () => {
      beep('click');
      box.querySelectorAll('button').forEach(b => { const on = b.dataset.status === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      onpick(v);
    } }, icon(i), h('span', null, t('short_' + v)))));
    return box;
  }
  function holidayName(date) {
    if (new Date(date + 'T00:00').getDay() === 0) return g.I18N.weekday(0);
    const e = DB.live('events').find(x => x.kind === 'holiday' && date >= x.date && date <= (x.end_date || x.date));
    return e ? tv(e.title) : '';
  }

  function register(root, cfg) {
    let date = U.today(), group = cfg.group;
    const marks = {};
    const listBox = h('div', { class: 'rows' });
    const banner = h('p', { class: 'note warn', hidden: true });
    const sum = h('p', { class: 'count', 'aria-live': 'polite' });
    function load() {
      const holiday = holidayName(date);
      banner.hidden = !holiday;
      banner.textContent = holiday ? '🏖️ ' + t('holiday') + ': ' + holiday : '';
      clear(listBox);
      Object.keys(marks).forEach(k => delete marks[k]);
      const people = cfg.people(group);
      if (!people.length) listBox.append(empty(t('empty')));
      for (const p of people) {
        const old = DB.one(cfg.table, { [cfg.key]: p.id, date });
        if (old) marks[p.id] = old.status;
        listBox.append(h('div', { class: 'row static', 'data-id': p.id }, avatar(p, cfg.face), h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, cfg.sub(p))),
          segmented(marks[p.id], v => { marks[p.id] = v; count(); })));
      }
      count();
    }
    function count() {
      const c = C.attendance(Object.values(marks).map(status => ({ status })));
      sum.textContent = `🟢 ${c.present} · 🔴 ${c.absent} · 🟡 ${c.leave} · 🌓 ${c.half}`;
    }
    function allPresent() {
      beep('ok');
      for (const p of cfg.people(group)) {
        if (marks[p.id] === 'L') continue;
        marks[p.id] = 'P';
        const b = listBox.querySelector(`[data-id="${p.id}"] [data-status="P"]`);
        if (b) { b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); }
      }
      count();
    }
    async function save() {
      const people = cfg.people(group);
      if (!people.some(p => marks[p.id])) return oops(t('oops'), t('markSomeone'));
      if (DB.remote) await DB.remote.reloadTable(cfg.table); /* someone may have marked a few by WhatsApp */
      await DB.batch(async () => {
        for (const p of people) {
          if (!marks[p.id]) continue;
          const old = DB.one(cfg.table, { [cfg.key]: p.id, date });
          if (old) { if (old.status !== marks[p.id]) await DB.update(cfg.table, old.id, { status: marks[p.id] }, { quiet: true }); }
          else await DB.insert(cfg.table, { [cfg.key]: p.id, date, status: marks[p.id] }, { quiet: true });
        }
      });
      DB.log('attendance', cfg.table, date);
      const absent = people.filter(p => marks[p.id] === 'A');
      const marked = people.filter(p => marks[p.id]).length;
      beep('win');
      if (!absent.length) confetti();
      modal({ icon: absent.length ? '📝' : '🏆', title: t('attendanceSaved'), fun: 'bounce', focusAction: true,
        body: h('div', null, h('p', null, absent.length ? t('absentCount', { n: absent.length, total: marked }) : t('allHere')),
          absent.length && cfg.tell ? h('ul', { class: 'absent' }, absent.map(p => h('li', null, h('span', null, p.name), cfg.tell(p, date)))) : null),
        actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
    }
    const dateBox = h('input', { type: 'date', id: 'attDate', value: date, max: U.today(), onchange: e => { date = e.target.value || U.today(); load(); } });
    load();
    shell(root, { title: cfg.title, icon: cfg.icon, hint: t('hintAttendance'), body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, cfg.picker ? cfg.picker(v => { group = v; load(); }) : null, h('label', { class: 'pick' }, h('span', null, t('date')), dateBox)),
      banner, btn('✅', t('allPresent'), allPresent, 'soft big', { id: 'allPresent' }), sum, listBox,
      btn('💾', t('saveAttendance'), save, 'primary big sticky', { id: 'saveAttendance' })) });
  }

  function attendance(root) {
    if (!can('student_attendance', 'c')) {
      if (['parent', 'student'].includes(role())) return childChooser(root, 'attendance', t('studentAttendance'), '🙋');
      if (DB.pastYear()) return pastAttendance(root, DB.pastYear());
      return reportsView(root, 'attendance');
    }
    const group = defaultSection();
    register(root, {
      title: t('studentAttendance'), icon: '🙋', face: '🧒', table: 'student_attendance', key: 'student_id', group,
      people: studentsIn, sub: p => t('rollNo') + ' ' + (p.roll_no || '—'),
      picker: change => sectionPicker(group, change),
      tell: (p, date) => { const gd = DB.get('guardians', p.guardian_id); return waButton(gd && gd.mobile, t('msgAbsent', { name: p.name, date: g.I18N.date(date), school: DB.school().name }), t('tellParent')); }
    });
  }

  /* an earlier year: how often each child came, to look at only */
  function pastAttendance(root, past) {
    const days = new Map();
    for (const r of Sc.scoped('student_attendance', DB.all('student_attendance'))) {
      if (!Sc.inYear('student_attendance', r, past)) continue;
      if (!days.has(r.student_id)) days.set(r.student_id, []);
      days.get(r.student_id).push(r);
    }
    const came = DB.all('students').filter(p => days.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
    /* their class of that year is written on their marks; today's class is the fallback */
    const then = new Map(DB.where('marks', { session_id: past.id }).filter(m => m.section_id).map(m => [m.student_id, m.section_id]));
    const sectionOf = p => then.get(p.id) || p.section_id;
    let section = came.some(p => sectionOf(p) === defaultSection()) ? defaultSection() : '';
    const box = h('div', { class: 'rows' });
    function draw() {
      const people = came.filter(p => !section || sectionOf(p) === section);
      clear(box).append(...people.map(p => h('button', { type: 'button', class: 'row', onclick: () => { beep('click'); g.App.go('student-' + p.id + '-attendance'); } },
        avatar(p, '🧒'), h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, sectionName(sectionOf(p)))), h('span', { class: 'chip ok' }, C.attendance(days.get(p.id)).percent + '%'))));
      if (!people.length) box.append(empty(t('empty')));
    }
    draw();
    shell(root, { title: t('studentAttendance'), icon: '🙋', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, picker('pastSection', t('class'), [['', t('allClasses')]].concat(sections().map(s => [s.id, title('sections', s)])), section, v => { section = v; draw(); })), box) });
  }

  function staffatt(root) {
    if (!can('staff_attendance', 'c')) {
      const past = DB.pastYear();
      if (past && isBoss()) {
        /* an earlier year: each person's attendance */
        const days = new Map();
        for (const r of DB.all('staff_attendance')) if (Sc.inYear('staff_attendance', r, past)) { if (!days.has(r.staff_id)) days.set(r.staff_id, []); days.get(r.staff_id).push(r); }
        const people = DB.all('staff').filter(p => days.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
        return shell(root, { title: t('staffAttendance'), icon: '🕘', body: people.length ? h('div', { class: 'rows' }, people.map(p => h('div', { class: 'row static' }, avatar(p, '🧑‍🏫'),
          h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, show('staff', 'designation_id', p))), h('span', { class: 'chip ok' }, C.attendance(days.get(p.id)).percent + '%')))) : empty(t('empty')) });
      }
      const own = DB.where('staff_attendance', { staff_id: Auth.user.staff_id }).filter(r => !past || Sc.inYear('staff_attendance', r, past)).sort((a, b) => b.date.localeCompare(a.date));
      const stats = C.attendance(own);
      return shell(root, { title: t('staffAttendance'), icon: '🕘', body: h('div', { class: 'stack' },
        h('div', { class: 'stats' }, h('div', { class: 'stat' }, icon('📊'), h('strong', null, stats.percent + '%'), h('span', null, t('percent')))),
        own.length ? Sc.paged(own, r => h('div', { class: 'row static' }, h('span', { class: 'grow' }, g.I18N.date(r.date)), h('span', { class: 'chip att-' + r.status }, t('o_' + r.status))), 40) : empty(t('empty'))) });
    }
    register(root, { title: t('staffAttendance'), icon: '🕘', face: '🧑‍🏫', table: 'staff_attendance', key: 'staff_id',
      people: () => DB.live('staff').slice().sort((a, b) => a.name.localeCompare(b.name)), sub: p => show('staff', 'designation_id', p) });
  }

  /* ---------- timetable ---------- */
  function timetable(root) {
    const family = ['parent', 'student'].includes(role());
    const periods = DB.live('periods').slice().sort((a, b) => a.start_time.localeCompare(b.start_time));
    const ids = family ? [...new Set(mine().sections)] : sections().map(s => s.id);
    let section = family ? ids[0] : defaultSection();
    let own = role() === 'teacher';
    const box = h('div', { class: 'scroll' });
    const teacherShort = id => { const x = DB.get('staff', id); return x ? x.name.split(' ')[0] : ''; };
    function draw() {
      const rows = own ? DB.all('timetable').filter(x => x.teacher_id === Auth.user.staff_id) : DB.all('timetable').filter(x => x.section_id === section);
      const tbody = periods.map(p => {
        const head = h('th', { scope: 'row' }, tv(p.name), h('small', null, p.start_time));
        if (p.is_break) return h('tr', { class: 'brk' }, head, h('td', { colSpan: 6 }, '🍱 ' + tv(p.name)));
        return h('tr', null, head, [1, 2, 3, 4, 5, 6].map(d => {
          const slot = rows.find(x => x.day === String(d) && x.period_id === p.id);
          const content = slot ? [h('strong', null, tv((DB.get('subjects', slot.subject_id) || {}).name || '—')), h('small', null, own ? sectionName(slot.section_id) : teacherShort(slot.teacher_id))] : [h('span', { class: 'muted' }, can('timetable', 'c') && !own ? '➕' : '—')];
          return h('td', null, can('timetable', 'c') && !own ? h('button', { type: 'button', class: 'cell', 'data-day': d, 'data-period': p.id, onclick: () => editSlot(slot, String(d), p) }, content) : h('div', { class: 'cell' }, content));
        }));
      });
      const table = h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', null, t('period')), [1, 2, 3, 4, 5, 6].map(d => h('th', null, g.I18N.weekdayShort(d))))), h('tbody', null, tbody));
      clear(box).append(periods.length ? table : empty(t('addFirst', { what: t('periods') })));
    }
    function editSlot(slot, day, period) {
      const fields = S.E.timetable.fields.filter(f => f.n === 'subject_id' || f.n === 'teacher_id');
      const f = form(fields, slot || {}, { isNew: !slot });
      const m = modal({ icon: '🗓️', title: g.I18N.weekday(Number(day)) + ' · ' + tv(period.name), body: f.el, actions: [
        slot ? { icon: '🗑️', label: t('delete'), kind: 'danger', run: async () => { await DB.remove('timetable', slot.id); beep('del'); draw(); } } : { icon: '↩️', label: t('cancel') },
        { icon: '💾', label: t('save'), kind: 'primary', id: 'slotSave', run: async () => {
          if (!f.ok) { beep('err'); return false; }
          const v = f.values();
          const busy = v.teacher_id && DB.all('timetable').find(x => x.teacher_id === v.teacher_id && x.day === day && x.period_id === period.id && x.section_id !== section);
          if (busy && !(await confirm(t('teacherBusy'), t('teacherBusyText', { name: title('staff', DB.get('staff', v.teacher_id)), cls: sectionName(busy.section_id) }), { icon: '⚠️' }))) return false;
          if (slot) await DB.update('timetable', slot.id, v);
          else await DB.insert('timetable', Object.assign({ section_id: section, day, period_id: period.id }, v));
          saved(); draw();
        } }] });
      const ok = m.box.querySelector('#slotSave');
      f.onchange = v => { ok.disabled = !v; };
      ok.disabled = !f.ok;
    }
    draw();
    const tools = h('div', { class: 'tools' },
      ids.length > 1 || !family ? picker('ttSection', t('class'), ids.map(i => [i, sectionName(i)]), section, v => { section = v; own = false; draw(); }) : null,
      role() === 'teacher' ? btn('👩‍🏫', t('myTimetable'), () => { own = true; draw(); }, 'soft') : null,
      btn('🖨️', t('print'), () => g.Print.sheet(t('timetable') + ' · ' + (own ? Auth.user.name : sectionName(section)), box.firstChild.cloneNode(true)), 'soft'));
    shell(root, { title: t('timetable'), icon: '🗓️', body: h('div', { class: 'stack' }, tools, box) });
  }

  /* ---------- marks entry ---------- */
  function marks(root) {
    if (!can('marks', 'c')) {
      if (['parent', 'student'].includes(role())) return childChooser(root, 'marks', t('marks'), '💯');
      return reportcard(root);
    }
    const exams = Sc.sortRows('exam_types', DB.live('exam_types').slice());
    const year = yearId();
    let section = defaultSection(), exam, subject;
    const classId = () => (DB.get('sections', section) || {}).class_id;
    /* the subjects of this class (from its timetable and date sheet), or all of them when neither is filled */
    function subjectsHere() {
      const taught = DB.where('timetable', { section_id: section }).map(x => x.subject_id);
      const examined = DB.where('exam_schedule', { class_id: classId(), session_id: year }).map(x => x.subject_id);
      const both = taught.filter(id => examined.includes(id));
      const kids = new Set(studentsIn(section).map(s => s.id));
      const ids = new Set((both.length ? both : examined.length ? examined : taught).concat(DB.where('marks', { exam_type_id: exam, session_id: year }).filter(m => kids.has(m.student_id)).map(m => m.subject_id)));
      const all = DB.live('subjects');
      return ids.size ? all.filter(s => ids.has(s.id)) : all;
    }
    /* the newest exam that has been held or marked for this class */
    function latestExam() {
      const kids = new Set(studentsIn(section).map(s => s.id));
      const held = new Set(DB.where('exam_schedule', { class_id: classId(), session_id: year }).filter(x => x.date <= U.today()).map(x => x.exam_type_id)
        .concat(DB.where('marks', { session_id: year }).filter(m => kids.has(m.student_id)).map(m => m.exam_type_id)));
      return (exams.slice().reverse().find(e => held.has(e.id)) || exams[0] || {}).id;
    }
    exam = latestExam();
    const listBox = h('div', { class: 'rows' });
    const inputs = [];
    const maxOf = () => Number((DB.get('exam_types', exam) || {}).max_marks) || 100;
    function load() {
      clear(listBox);
      inputs.length = 0;
      if (!exam || !subject) return listBox.append(empty(t('addFirst', { what: t('examTypes') })));
      const max = maxOf();
      const here = new Map(DB.where('marks', { exam_type_id: exam, subject_id: subject, session_id: year }).map(m => [m.student_id, m]));
      for (const s of studentsIn(section)) {
        const old = here.get(s.id);
        const tag = h('span', { class: 'chip' });
        const input = h('input', { type: 'text', inputMode: 'decimal', class: 'num', maxLength: 6, value: old ? String(old.score) : '', 'aria-label': s.name, oninput: e => { e.target.value = g.UI.clean('num', e.target.value); grade(); } });
        const grade = () => {
          const v = input.value;
          const bad = v !== '' && (Number(v) > max || !/^\d{1,4}(\.\d{1,2})?$/.test(v));
          input.classList.toggle('bad', bad);
          tag.textContent = v === '' ? '—' : bad ? '⚠️' : C.result([{ score: v, max_marks: max }], DB.all('grades')).grade;
        };
        grade();
        inputs.push({ s, input, old });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { const i = inputs.findIndex(x => x.input === input); if (inputs[i + 1]) inputs[i + 1].input.focus(); } });
        listBox.append(h('div', { class: 'row static' }, avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('rollNo') + ' ' + (s.roll_no || '—'))), input, h('span', { class: 'of' }, '/ ' + max), tag));
      }
      if (!inputs.length) listBox.append(empty(t('empty')));
    }
    async function save() {
      const max = maxOf();
      if (inputs.some(x => x.input.classList.contains('bad'))) return oops(t('oops'), t('errRange', { min: 0, max }));
      if (DB.remote) await DB.remote.reloadTable('marks');
      let n = 0;
      await DB.batch(async () => {
        for (const x of inputs) {
          const v = x.input.value;
          const old = DB.one('marks', { student_id: x.s.id, exam_type_id: exam, subject_id: subject, session_id: year });
          if (v === '') { if (old && can('marks', 'd')) await DB.remove('marks', old.id, { quiet: true }); continue; }
          n++;
          if (old) await DB.update('marks', old.id, { score: Number(v), max_marks: max }, { quiet: true });
          else await DB.insert('marks', { student_id: x.s.id, exam_type_id: exam, subject_id: subject, score: Number(v), max_marks: max, session_id: year, section_id: x.s.section_id }, { quiet: true });
        }
      });
      if (!n) return toast(t('saved'), '💾');
      DB.log('marks', 'marks', exam);
      const best = inputs.filter(x => x.input.value !== '').sort((a, b) => Number(b.input.value) - Number(a.input.value))[0];
      celebrate(t('marksSaved', { n }), t('topper', { name: best.s.name, score: best.input.value }), '🏆');
    }
    const examPick = picker('mExam', t('exam'), exams.map(e => [e.id, tv(e.name)]), exam, v => { exam = v; fillSubjects(); load(); });
    const subjectPick = picker('mSubject', t('subject'), [], '', v => { subject = v; load(); });
    function fillSubjects() {
      const list = subjectsHere(), sel = subjectPick.querySelector('select');
      clear(sel).append(...list.map(s => h('option', { value: s.id }, tv(s.name))));
      if (!list.some(s => s.id === subject)) subject = (list[0] || {}).id;
      sel.value = subject || '';
    }
    const tools = h('div', { class: 'tools' }, sectionPicker(section, v => { section = v; fillSubjects(); load(); }), examPick, subjectPick);
    /* marks written in a sheet drop into the boxes below; they are saved with the Save button */
    const upload = () => {
      if (!exam || !subject || !inputs.length) return toast(t('empty'), 'ℹ️');
      beep('click');
      g.Bulk.marks({ name: [sectionName(section), tv((DB.get('subjects', subject) || {}).name), tv((DB.get('exam_types', exam) || {}).name)].join(' '), students: inputs.map(x => x.s), max: maxOf(), fill: (id, text) => {
        const x = inputs.find(y => y.s.id === id);
        if (x) { x.input.value = text; x.input.dispatchEvent(new Event('input')); }
      } });
    };
    fillSubjects();
    load();
    shell(root, { title: t('marks'), icon: '💯', hint: t('hintMarks'), body: h('div', { class: 'stack' }, tools, h('div', { class: 'actions start' }, btn('📥', t('marksUpload'), upload, 'soft', { id: 'marksBtn' })), listBox, btn('💾', t('saveMarks'), save, 'primary big sticky', { id: 'saveMarks' })) });
  }

  /* ---------- report cards ---------- */
  function reportcard(root) {
    if (['parent', 'student'].includes(role())) return childChooser(root, 'marks', t('reportCard'), '📄');
    const had = markedYears();
    let year = had.some(y => y.id === yearId()) ? yearId() : (had[0] || {}).id;
    let section = defaultSection(), exam, book = new Map();
    const box = h('div'), examBox = h('div');
    const ranked = () => classList(section, year, book).map(s => ({ s, r: C.result(book.get(s.id) || [], DB.all('grades')) })).sort((a, b) => b.r.percent - a.r.percent);
    function draw() {
      book = markBook(year, exam);
      clear(box);
      const rows = ranked().filter(x => x.r.max);
      if (!rows.length) return box.append(empty(t('noMarks')));
      box.append(h('div', { class: 'rows' }, rows.map((x, i) => h('button', { type: 'button', class: 'row', onclick: () => g.Print.reportCards([x.s], exam, year) },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, ['🥇', '🥈', '🥉'][i] || String(i + 1)), h('span', { class: 'grow' }, h('strong', null, x.s.name), h('small', null, x.r.got + ' / ' + x.r.max)),
        h('span', { class: 'chip ok' }, x.r.percent + '%'), h('span', { class: 'chip' }, x.r.grade)))));
    }
    function exams() {
      const list = markedExams(year);
      if (!list.some(e => e.id === exam)) exam = (list[list.length - 1] || {}).id;
      clear(examBox).append(picker('rcExam', t('exam'), list.map(e => [e.id, tv(e.name)]), exam, v => { exam = v; draw(); }));
      draw();
    }
    exams();
    shell(root, { title: t('reportCard'), icon: '📄', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, had.length > 1 ? yearPicker('rcYear', year, v => { year = v; exams(); }) : null, sectionPicker(section, v => { section = v; draw(); }, 'rcSection'), examBox),
      box, btn('🖨️', t('printAll'), () => g.Print.reportCards(ranked().filter(x => x.r.max).map(x => x.s), exam, year), 'soft big')) });
  }

  /* ---------- move a class up ---------- */
  function promote(root) {
    const classes = Sc.sortRows('classes', DB.live('classes').slice());
    let from = (sections()[0] || {}).id, to = '';
    const listBox = h('div', { class: 'rows' });
    const toWrap = h('div');
    const nextFor = id => {
      const s = DB.get('sections', id);
      if (!s) return '';
      const i = classes.findIndex(c => c.id === s.class_id);
      const next = classes[i + 1];
      if (!next) return 'out';
      const target = sections().filter(x => x.class_id === next.id);
      return (target.find(x => x.name === s.name) || target[0] || {}).id || '';
    };
    function draw() {
      to = nextFor(from);
      clear(toWrap).append(picker('promoteTo', t('moveTo'), sections().filter(s => s.id !== from).map(s => [s.id, title('sections', s)]).concat([['out', '🎓 ' + t('passedOut')]]), to, v => { to = v; }));
      clear(listBox);
      for (const s of studentsIn(from)) listBox.append(h('label', { class: 'row static check' }, h('input', { type: 'checkbox', checked: true, value: s.id }), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('admNo') + ' ' + s.adm_no))));
      if (!listBox.children.length) listBox.append(empty(t('empty')));
    }
    async function go() {
      const ids = [...listBox.querySelectorAll('input:checked')].map(i => i.value);
      if (!ids.length || !to) return oops(t('oops'), t('chooseStudents'));
      if (!(await confirm(t('promoteAsk', { n: ids.length }), t('promoteText'), { icon: '🎓' }))) return;
      await DB.batch(async () => {
        for (const id of ids) {
          if (to === 'out') await DB.setActive('students', id, false);
          else await DB.update('students', id, { section_id: to }, { quiet: true });
        }
      });
      DB.log('promote', 'students', from);
      celebrate(t('promoted', { n: ids.length }), '', '🎓');
      draw();
    }
    draw();
    shell(root, { title: t('promotion'), icon: '🎓', hint: t('hintPromote'), body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, sectionPicker(from, v => { from = v; draw(); }, 'promoteFrom'), toWrap), listBox, btn('🎓', t('promotion'), go, 'primary big', { id: 'promoteBtn' })) });
  }

  /* ---------- fees ---------- */
  function feeView(s, repaint) {
    const past = DB.pastYear();
    if (past) {
      /* an earlier year: what was received then */
      const list = Fees.receiptsIn(s.id, past);
      return h('div', { class: 'stack' },
        h('dl', { class: 'sum' }, h('div', { class: 'paid' }, h('dt', null, t('paid')), h('dd', null, money(Fees.paidIn(s.id, past))))),
        h('h3', null, '🧾 ' + t('receipts') + ' · ' + past.name),
        list.length ? h('div', { class: 'rows' }, list.map(p => Sc.rowCard('payments', p, () => Sc.detail('payments', p, repaint)))) : empty(t('noPayments')));
    }
    const l = Fees.ledger(s);
    const rows = l.lines.map(x => h('tr', null, h('td', null, tv(x.head)), h('td', null, money(x.amount) + ' × ' + x.times), h('td', null, money(x.total))));
    return h('div', { class: 'stack' },
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, h('th', null, t('feeHead')), h('th', null, t('amount')), h('th', null, t('total')))), h('tbody', null, rows.length ? rows : h('tr', null, h('td', { colSpan: 3 }, l.tc ? t('o_tc') + ' · ' + g.I18N.date(l.tc) : t('noFeeSet')))))),
      h('dl', { class: 'sum' }, [['totalDue', l.due], ['concession', l.concession], ['paid', l.paid], ['balance', l.balance]].map(([k, v]) => h('div', { class: k }, h('dt', null, t(k)), h('dd', null, money(v))))),
      h('div', { class: 'actions' },
        can('payments', 'c') ? btn('💰', t('collectFee'), () => collect(s, repaint), 'primary big', { id: 'collectBtn' }) : null,
        btn('🖨️', t('feeStatement'), () => g.Print.statement(s), 'soft'),
        l.balance > 0 && can('payments', 'c') ? (() => { const gd = DB.get('guardians', s.guardian_id); return waButton(gd && gd.mobile, t('msgFee', { name: s.name, amount: money(l.balance), school: DB.school().name }), t('remind')); })() : null),
      h('h3', null, '🧾 ' + t('receipts')),
      l.receipts.length ? h('div', { class: 'rows' }, l.receipts.map(p => Sc.rowCard('payments', p, () => Sc.detail('payments', p, repaint)))) : empty(t('noPayments')),
      earlierReceipts(s, repaint));
  }

  /* receipts of earlier school years, one closed box for each year */
  function earlierReceipts(s, repaint) {
    const start = (currentSession() || {}).start_date;
    const old = DB.where('payments', { student_id: s.id }).filter(p => !p.cancelled && p.date < start).sort((a, b) => b.date.localeCompare(a.date));
    return DB.all('sessions').slice().sort((a, b) => b.start_date.localeCompare(a.start_date)).map(y => {
      const list = old.filter(p => p.date >= y.start_date && p.date <= y.end_date);
      return list.length ? h('details', { class: 'year' }, h('summary', null, '📅 ' + y.name + ' · ' + money(list.reduce((n, p) => n + Number(p.amount), 0))),
        h('div', { class: 'rows' }, list.map(p => Sc.rowCard('payments', p, () => Sc.detail('payments', p, repaint))))) : null;
    }).filter(Boolean);
  }

  function collect(s, after) {
    const l = Fees.ledger(s);
    const fields = S.E.payments.fields.filter(f => ['amount', 'mode', 'fee_head_id', 'date', 'note'].includes(f.n));
    const f = form(fields, { amount: l.balance > 0 ? l.balance : '', mode: 'cash', date: U.today() }, { isNew: false });
    const m = modal({ icon: '💰', title: t('collectFee') + ' · ' + s.name, body: h('div', null, h('p', null, t('balance') + ': ' + money(l.balance)), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '✅', label: t('receive'), kind: 'primary', id: 'receiveBtn', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values();
        const rec = await DB.insertNumbered('payments', 'receipt_no', () => Sc.nextNo('payments', 'receipt_no', 'R-', 5), Object.assign({ student_id: s.id, cancelled: false }, v));
        m.close();
        const gd = DB.get('guardians', s.guardian_id);
        beep('win'); confetti();
        modal({ icon: '💰', title: t('received', { amount: money(rec.amount) }), fun: 'bounce', focusAction: true,
          body: h('div', null, h('p', null, s.name + ' · ' + rec.receipt_no), waButton(gd && gd.mobile, t('msgReceipt', { name: s.name, amount: money(rec.amount), no: rec.receipt_no, school: DB.school().name }))),
          actions: [{ icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.receipt(rec); return false; } }, { icon: '👍', label: t('ok'), kind: 'primary' }] });
        if (after) after();
        return false;
      } }] });
    const ok = m.box.querySelector('#receiveBtn');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  function fees(root) {
    if (['parent', 'student'].includes(role())) return childChooser(root, 'fees', t('fees'), '💰');
    let q = '', section = '', dues = false, limit = 30;
    const past = DB.pastYear();
    const box = h('div', { class: 'rows' });
    const totals = h('p', { class: 'count' });
    const sum = list => list.reduce((n, x) => n + Math.max(0, x.amount), 0);
    /* this year: what each child still owes; an earlier year: what was received from each */
    function rows() {
      const match = s => (!section || s.section_id === section) && (!q || (s.name + ' ' + s.adm_no).toLowerCase().includes(q));
      if (!past) return DB.live('students').filter(match).map(s => ({ s, amount: Fees.ledger(s).balance }));
      const paid = new Map();
      for (const p of DB.all('payments')) if (!p.cancelled && Sc.inYear('payments', p, past)) paid.set(p.student_id, (paid.get(p.student_id) || 0) + Number(p.amount));
      return DB.all('students').filter(s => paid.has(s.id) && match(s)).map(s => ({ s, amount: paid.get(s.id) }));
    }
    function draw() {
      let list = rows();
      if (dues) list = list.filter(x => x.amount > 0).sort((a, b) => b.amount - a.amount);
      else list.sort((a, b) => a.s.name.localeCompare(b.s.name));
      totals.textContent = t('found', { n: list.length }) + ' · ' + t(past ? 'paid' : 'balance') + ': ' + money(sum(list));
      clear(box);
      list.slice(0, limit).forEach(({ s, amount }) => box.append(h('button', { type: 'button', class: 'row', 'data-id': s.id, onclick: () => { beep('click'); g.App.go('student-' + s.id + '-fees'); } },
        avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, sectionName(s.section_id) + ' · ' + s.adm_no)),
        h('span', { class: 'chip ' + (!past && amount > 0 ? 'warn' : 'ok') }, past || amount > 0 ? money(amount) : '✅ ' + t('paid')), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'))));
      if (list.length > limit) box.append(btn('⬇️', t('showMore'), () => { limit += 30; draw(); }, 'soft wide'));
      if (!list.length) box.append(empty(t('empty')));
    }
    const search = h('input', { type: 'search', id: 'feeSearch', placeholder: t('search'), 'aria-label': t('search'), oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
    draw();
    shell(root, { title: t('fees'), icon: '💰', hint: past ? null : t('hintFees'), body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, h('label', { class: 'pick grow' }, icon('🔍'), search), picker('feeSection', t('class'), [['', t('allClasses')]].concat(sections().map(s => [s.id, title('sections', s)])), '', v => { section = v; draw(); })),
      h('div', { class: 'actions start' }, past ? null : btn('📋', t('dueList'), e => { dues = !dues; e.currentTarget.classList.toggle('on', dues); draw(); }, 'soft', { id: 'dueBtn' }),
        btn('🧾', t('receipts'), () => g.App.go('list-payments'), 'soft'), past ? null : btn('🖨️', t('printList'), () => g.Print.dues(), 'soft')),
      totals, box) });
  }

  /* ---------- salaries ---------- */
  function payroll(root) {
    if (!can('salaries', 'c')) {
      const past = DB.pastYear(), all = !!past && isBoss(); /* the office looks back at everyone's */
      const list = (all ? DB.all('salaries') : DB.where('salaries', { staff_id: Auth.user.staff_id })).filter(r => !past || Sc.inYear('salaries', r, past))
        .sort((a, b) => b.month.localeCompare(a.month));
      const who = r => (DB.get('staff', r.staff_id) || {}).name || '—';
      return shell(root, { title: t('salaries'), icon: '💵', body: list.length ? Sc.paged(list, r => h('button', { type: 'button', class: 'row', onclick: () => g.Print.salarySlip(r) },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, '💵'), h('span', { class: 'grow' }, h('strong', null, all ? who(r) : g.I18N.monthName(r.month)), h('small', null, all ? g.I18N.monthName(r.month) : g.I18N.date(r.paid_date))), h('span', { class: 'chip ok' }, money(r.net))), 60) : empty(t('empty')) });
    }
    const now = new Date();
    const list = [];
    for (let i = 0; i < 12; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); list.push(d.getFullYear() + '-' + U.pad(d.getMonth() + 1)); }
    let month = list[1];
    const box = h('div', { class: 'rows' });
    const suggest = s => {
      const absent = DB.where('staff_attendance', { staff_id: s.id }).filter(r => r.date.startsWith(month) && r.status === 'A').length;
      const basic = Number(s.salary) || 0;
      const deduction = Math.round(basic / 30 * absent);
      return { staff_id: s.id, month, basic, allowance: 0, deduction, net: basic - deduction, paid_date: U.today(), mode: 'bank', absent };
    };
    function draw() {
      clear(box);
      for (const s of DB.live('staff').slice().sort((a, b) => a.name.localeCompare(b.name))) {
        const done = DB.one('salaries', { staff_id: s.id, month });
        const x = done || suggest(s);
        box.append(h('button', { type: 'button', class: 'row', 'data-id': s.id, onclick: () => done ? g.Print.salarySlip(done) : pay(s) }, avatar(s, '🧑‍🏫'),
          h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, money(x.basic) + (x.absent ? ' · 🔴 ' + x.absent : ''))),
          h('span', { class: 'chip ' + (done ? 'ok' : 'warn') }, (done ? '✅ ' : '⏳ ') + money(x.net))));
      }
    }
    function pay(s) {
      const x = suggest(s);
      const fields = S.E.salaries.fields.filter(f => ['basic', 'allowance', 'deduction', 'net', 'paid_date', 'mode'].includes(f.n));
      const f = form(fields, x, { isNew: false });
      const net = f.el.querySelector('[data-field="net"]');
      f.el.addEventListener('input', e => {
        if (e.target === net) return;
        const v = f.values();
        net.value = String(Math.max(0, Number(v.basic || 0) + Number(v.allowance || 0) - Number(v.deduction || 0)));
        f.refresh();
      });
      const m = modal({ icon: '💵', title: s.name + ' · ' + g.I18N.monthName(month), body: f.el, actions: [
        { icon: '↩️', label: t('cancel') },
        { icon: '✅', label: t('payNow'), kind: 'primary', id: 'payBtn', run: async () => {
          if (!f.ok) { beep('err'); return false; }
          const rec = await DB.insert('salaries', Object.assign({ staff_id: s.id, month }, f.values()));
          beep('win'); toast(t('saved'), '💵'); draw();
          g.Print.salarySlip(rec);
        } }] });
      const ok = m.box.querySelector('#payBtn');
      f.onchange = v => { ok.disabled = !v; };
      ok.disabled = !f.ok;
    }
    async function payAll() {
      if (DB.remote) await DB.remote.reloadTable('salaries');
      const due = DB.live('staff').filter(s => Number(s.salary) && !DB.one('salaries', { staff_id: s.id, month }));
      if (!due.length) return tell('👍', t('allPaid'));
      const total = due.reduce((n, s) => n + suggest(s).net, 0);
      if (!(await confirm(t('payAllAsk', { n: due.length }), money(total), { icon: '💵' }))) return;
      await DB.batch(async () => { for (const s of due) { const x = suggest(s); delete x.absent; await DB.insert('salaries', x, { quiet: true }); } });
      DB.log('payroll', 'salaries', month);
      celebrate(t('saved'), money(total), '💵');
      draw();
    }
    draw();
    shell(root, { title: t('salaries'), icon: '💵', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, picker('payMonth', t('month'), list.map(m => [m, g.I18N.monthName(m)]), month, v => { month = v; draw(); }), btn('💵', t('payAll'), payAll, 'primary')),
      box) });
  }

  function reportsView(root) { return g.Modules.reports(root); }

  g.Fees = Fees;
  g.Modules = { student, attendance, staffatt, timetable, marks, reportcard, promote, fees, payroll, collect, waLink, waButton, currentSession, studentsIn, sections, sectionName, picker, sectionPicker, classOf, isDemo, holidayName,
    years, yearPicker, markedExams, markBook };
})(window);
