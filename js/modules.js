/* modules.js - student page, attendance, timetable, marks, promotion, fees and salaries. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, oops, celebrate, confirm, toast, saved, guide, form, title, show, avatar, icon, confetti } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = g.Screens;
  const { can, isBoss, role, shell, mine, empty } = Sc;

  /* ---------- shared helpers ---------- */
  const currentSession = () => DB.current();
  const classOf = s => (DB.get('sections', s.section_id) || {}).class_id;
  const sectionName = id => title('sections', DB.get('sections', id));
  /* A switched-off class or section takes nobody new. The children already in it go on being taught,
     so it stays on the work screens as long as someone is there. */
  const takesNew = s => !!s && s.active !== false && (DB.get('classes', s.class_id) || {}).active !== false;
  const peopled = () => new Set(DB.live('students').map(s => s.section_id));
  const inUse = s => takesNew(s) || peopled().has(s.id);
  const classInUse = c => c.active !== false || DB.all('sections').some(s => s.class_id === c.id && inUse(s));
  const openSections = () => Sc.sortRows('sections', DB.all('sections').filter(takesNew));
  const sections = () => { const busy = peopled(); return Sc.sortRows('sections', DB.all('sections').filter(s => takesNew(s) || busy.has(s.id))); };
  const studentsIn = id => DB.live('students').filter(s => s.section_id === id).sort((a, b) => (a.roll_no || 999) - (b.roll_no || 999) || a.name.localeCompare(b.name));
  const isDemo = () => DB.demo || DB.school().udise === '00000000000';

  /* ---------- school years ---------- */
  const yearId = () => (DB.year() || {}).id;
  const years = () => DB.live('sessions').slice().sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
  /* online, marks of earlier years arrive just after sign-in: a change of year waits for them */
  const yearPicker = (id, value, onchange) => picker(id, t('session'), years().map(y => [y.id, y.name]), value, v => (DB.cloud() ? g.Remote.history().then(() => onchange(v)) : onchange(v)));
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
      payments: DB.all('payments'), concessions: DB.all('concessions'), certificates: DB.all('certificates'), route: DB.get('routes', s.route_id), today: U.today(),
      sessions: DB.all('sessions'), enrolments: DB.all('enrolments'), sections: DB.all('sections'), school: DB.school() }),
    attendance: (id, month) => {
      const y = DB.year() || {};
      /* without a month: the school year on screen */
      return C.attendance(DB.where('student_attendance', { student_id: id }).filter(r => month ? r.date.startsWith(month) : (!y.start_date || (r.date >= y.start_date && r.date <= y.end_date))));
    },
    /* one child's receipts of one school year, newest first */
    receiptsIn: (id, y) => DB.where('payments', { student_id: id }).filter(p => !p.cancelled && Sc.inYear('payments', p, y)).sort((a, b) => String(b.date).localeCompare(a.date)),
    paidIn: (id, y) => Fees.receiptsIn(id, y).reduce((n, p) => n + Number(p.amount), 0)
  };

  /* who the office collects from: everyone on the rolls, and those who left but still owe */
  const billed = () => DB.all('students').filter(s => s.active !== false || Fees.ledger(s).balance > 0);
  const owingSections = rows => { const at = new Set(rows.map(x => x.s.section_id)); return Sc.sortRows('sections', DB.all('sections').filter(s => takesNew(s) || at.has(s.id))); };

  /* In the demo the numbers are made up, so WhatsApp opens without a number. */
  const waLink = (mobile, text) => 'https://wa.me/' + (mobile && !isDemo() ? '91' + mobile : '') + '?text=' + encodeURIComponent(text);
  const waButton = (mobile, text, label) => h('a', { class: 'btn wa', href: waLink(mobile, text), target: '_blank', rel: 'noopener noreferrer' }, icon('💬'), h('span', null, label || t('sendWhatsApp')));

  function picker(id, label, options, value, onchange) {
    const sel = h('select', { id, onchange: e => onchange(e.target.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
    sel.value = value;
    return h('label', { class: 'pick' }, h('span', null, label), sel);
  }
  const sectionPicker = (value, onchange, id, list) => picker(id || 'secPick', t('class'), (list || sections()).map(s => [s.id, title('sections', s) + (takesNew(s) ? '' : ' 🚫')]), value, onchange);
  /* A teacher writes only for their own classes (class teacher, or takes a period there); the office for every class. */
  const teaches = (sectionId, subjectId) => role() !== 'teacher' || C.teaches({ staffId: Auth.user.staff_id, sectionId, subjectId, sections: DB.all('sections'), timetable: DB.all('timetable') });
  const mySections = () => sections().filter(s => teaches(s.id));
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return U.ymd(d); };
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

  /* who to speak to about this child: the class teacher and the school office */
  function contacts(s) {
    const teacher = DB.get('staff', (DB.get('sections', s.section_id) || {}).teacher_id), school = DB.school();
    if (!teacher && !school.phone) return null;
    return h('section', { class: 'contacts' }, h('h3', null, icon('☎️'), ' ', t('contact')),
      teacher ? h('p', null, t('classTeacher') + ': ', h('b', null, teacher.name)) : null,
      school.phone ? h('p', null, t('schoolPhone') + ': ', h('a', { href: 'tel:+91' + school.phone }, school.phone)) : null);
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
            Sc.details('guardians', guardian, { skip: ['photo'], noNote: true }), /* the child's note above says it */
            can('guardians', 'r') && role() !== 'parent' ? h('div', { class: 'actions' }, waButton(guardian.mobile, DB.school().name + ': ' + s.name)) : null) : null,
          room ? h('p', null, icon('🛏️'), ' ' + t('hostelStay') + ': ' + title('rooms', DB.get('rooms', room.room_id))) : null,
          contacts(s),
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
          clear(box).append(h('div', { class: 'stats' }, [['🟢', stats.present, 'o_P'], ['🔴', stats.absent, 'o_A'], ['🟡', stats.leave, 'o_L']].concat(stats.half ? [['🌓', stats.half, 'o_H']] : [], [['📊', stats.percent + '%', 'percent']]).map(([i, v, k]) => h('div', { class: 'stat' }, icon(i), h('strong', null, v), h('span', null, t(k))))),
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
        const draw = () => {
          const remark = DB.where('remarks', { student_id: id, session_id: year })[0];
          clear(box).append(exam === 'year' ? g.Print.yearTable(s, year) : g.Print.resultTable(s, exam, year), remark && remark.note ? h('p', { class: 'note' }, '✍️ ' + remark.note) : '');
        };
        const exams = () => {
          const list = markedExams(year, id);
          exam = list[list.length - 1].id;
          clear(examBox).append(picker('examPick', t('exam'), list.map(e => [e.id, tv(e.name)]).concat(list.length > 1 ? [['year', t('fullYear')]] : []), exam, v => { exam = v; draw(); }));
          draw();
        };
        exams();
        return h('div', { class: 'stack' }, h('div', { class: 'tools' }, had.length > 1 ? yearPicker('yearPick', year, v => { year = v; exams(); }) : null, examBox), box,
          btn('🖨️', t('reportCard'), () => g.Print.reportCards([s], exam, year), 'soft'));
      },
      fees() { return feeView(s, paint); },
      documents() {
        const locked = S.withheld(Auth.user, 'documents'); /* then only what this person uploaded is here */
        const list = () => Sc.scoped('documents', DB.live('documents')).filter(d => d.student_id === id);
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
          if (!docs.length && !locked) box.append(empty(t('noDocs')));
          docs.forEach(d => {
            const name = show('documents', 'kind', d) + (d.title ? ' · ' + d.title : '');
            box.append(h('figure', null, open ? h('button', { type: 'button', class: 'imgbtn', 'aria-label': t('photo') + ': ' + name, onclick: () => { beep('click'); tap(d, name); } }, h('img', { src: d.image, alt: name })) : h('div', { class: 'lockimg' }, '🔒'), h('figcaption', null, name)));
          });
        };
        draw();
        return h('div', { class: 'stack' }, locked ? h('p', { class: 'note warn' }, '🔒 ' + t('needsPermission')) : null, h('p', { class: 'note' }, '🛡️ ' + t('noAadhaarCopy')), box,
          h('div', { class: 'actions' },
            list().length && (locked || Sc.mayReveal('students', s)) ? btn('🙈', t('showPrivate'), e => { open = !open; e.currentTarget.firstChild.textContent = open ? '🐵' : '🙈'; draw(); }, 'soft') : null,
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

  /* ---------- marks kept on this phone while the internet is away ---------- */
  const QUEUE = 'attendanceQueue';
  const queued = () => { try { return JSON.parse(U.read(QUEUE) || '[]'); } catch (e) { return []; } };
  const keepQueue = list => (list.length ? U.write(QUEUE, JSON.stringify(list)) : U.drop(QUEUE));
  const sameDay = (x, table, date) => x.table === table && x.date === date && x.school === DB.sid() && x.by === Auth.user.id;
  const heldMarks = (table, date) => new Map((DB.remote ? queued() : []).filter(x => sameDay(x, table, date)).flatMap(x => x.rows.map(r => [r.id, r.status])));
  function keepForLater(table, key, date, rows) {
    const list = queued();
    let item = list.find(x => sameDay(x, table, date));
    if (!item) list.push(item = { table, key, date, school: DB.sid(), by: Auth.user.id, rows: [] });
    item.rows = [...new Map(item.rows.concat(rows).map(r => [r.id, r])).values()];
    keepQueue(list);
  }
  /* writes one day's register; only new and changed marks travel */
  async function writeAttendance(table, key, date, rows) {
    if (DB.remote) await DB.remote.reloadTable(table); /* someone may have marked a few by WhatsApp */
    await DB.batch(async () => {
      for (const r of rows) {
        const old = DB.one(table, { [key]: r.id, date });
        if (old) { if (old.status !== r.status) await DB.update(table, old.id, { status: r.status }, { quiet: true }); }
        else await DB.insert(table, { [key]: r.id, date, status: r.status }, { quiet: true });
      }
    });
    DB.log('attendance', table, date);
  }
  let sending = false;
  /* called when the internet comes back, and after signing in */
  async function sendHeld() {
    if (sending || !DB.remote || !Auth.user) return;
    const mine = queued().filter(x => x.school === DB.sid() && x.by === Auth.user.id);
    if (!mine.length) return;
    sending = true;
    let sent = 0;
    try {
      for (const item of mine) {
        try { await writeAttendance(item.table, item.key, item.date, item.rows); sent += item.rows.length; }
        catch (e) {
          if (e.code !== '42501') break; /* still no internet, or signed out: try again later */
          await tell('🔒', t('offlineRefused'), t('offlineRefusedText', { date: g.I18N.date(item.date) }));
        }
        /* only what was sent leaves the box; marks added meanwhile stay */
        const gone = new Set(item.rows.map(r => r.id + '|' + r.status));
        const same = x => x.table === item.table && x.date === item.date && x.school === item.school && x.by === item.by;
        keepQueue(queued().map(x => (same(x) ? Object.assign({}, x, { rows: x.rows.filter(r => !gone.has(r.id + '|' + r.status)) }) : x)).filter(x => x.rows.length));
      }
    } finally { sending = false; }
    if (sent) toast(t('offlineSent', { n: sent }), '📶');
  }
  if (g.addEventListener) g.addEventListener('online', () => { sendHeld(); });

  /* some are not marked yet: ask what to do with them, never guess */
  const unmarked = n => new Promise(res => {
    let how = '';
    beep('pop');
    modal({ icon: '🤔', title: t('leftUnmarked', { n }), body: h('p', null, t('leftUnmarkedText')), fun: 'shake', focusAction: true, onClose: () => res(how), actions: [
      { icon: '↩️', label: t('cancel'), id: 'leftBack' },
      { icon: '💾', label: t('saveMarkedOnly'), id: 'leftOnly', run: () => { how = 'only'; } },
      { icon: '✅', label: t('restPresent'), kind: 'primary', id: 'leftPresent', run: () => { how = 'present'; } }
    ] });
  });

  function register(root, cfg) {
    let date = U.today(), group = cfg.group;
    const marks = {};
    const listBox = h('div', { class: 'rows' });
    const banner = h('p', { class: 'note warn', hidden: true });
    const waiting = h('p', { class: 'note', hidden: true });
    const sum = h('p', { class: 'count', 'aria-live': 'polite' });
    const setMark = (id, v) => {
      marks[id] = v;
      const b = listBox.querySelector(`[data-id="${id}"] [data-status="${v}"]`);
      if (b) b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    };
    function load() {
      const holiday = holidayName(date);
      banner.hidden = !holiday;
      banner.textContent = holiday ? '🏖️ ' + t('holiday') + ': ' + holiday : '';
      clear(listBox);
      Object.keys(marks).forEach(k => delete marks[k]);
      const people = cfg.people(group);
      if (!people.length) listBox.append(empty(t('empty')));
      const held = heldMarks(cfg.table, date);
      let unsent = 0;
      for (const p of people) {
        const old = DB.one(cfg.table, { [cfg.key]: p.id, date });
        if (held.has(p.id)) { marks[p.id] = held.get(p.id); unsent++; }
        else if (old) marks[p.id] = old.status;
        listBox.append(h('div', { class: 'row static', 'data-id': p.id }, avatar(p, cfg.face), h('span', { class: 'grow' }, h('strong', null, p.name), h('small', null, cfg.sub(p))),
          segmented(marks[p.id], v => { marks[p.id] = v; count(); })));
      }
      waiting.hidden = !unsent;
      waiting.textContent = unsent ? '📶 ' + t('waitingToSend', { n: unsent }) : '';
      count();
    }
    function count() {
      const c = C.attendance(Object.values(marks).map(status => ({ status })));
      const left = cfg.people(group).filter(p => !marks[p.id]).length;
      sum.textContent = [['🟢', 'o_P', c.present], ['🔴', 'o_A', c.absent], ['🟡', 'o_L', c.leave], ['🌓', 'o_H', c.half]].map(([i, k, n]) => `${i} ${t(k)}: ${n}`)
        .concat(left ? ['⬜ ' + t('leftCount', { n: left })] : []).join('  ·  ');
    }
    function allPresent() {
      beep('ok');
      for (const p of cfg.people(group)) if (marks[p.id] !== 'L') setMark(p.id, 'P');
      count();
    }
    async function save() {
      const people = cfg.people(group);
      if (!people.some(p => marks[p.id])) return oops(t('oops'), t('markSomeone'));
      const holiday = holidayName(date);
      if (holiday && !(await confirm(t('holidayAsk', { name: holiday }), t('holidayAskText', { date: g.I18N.date(date) }), { icon: '🏖️', yes: t('saveAnyway'), danger: true }))) return;
      const left = people.filter(p => !marks[p.id]);
      if (left.length) {
        const how = await unmarked(left.length);
        if (!how) return;
        if (how === 'present') left.forEach(p => setMark(p.id, 'P'));
        count();
      }
      const rows = people.filter(p => marks[p.id]).map(p => ({ id: p.id, status: marks[p.id] }));
      try { await writeAttendance(cfg.table, cfg.key, date, rows); }
      catch (e) {
        if (!DB.remote || e.code !== 'network') throw e;
        keepForLater(cfg.table, cfg.key, date, rows);
        load();
        await tell('📶', t('savedOffline'), t('savedOfflineText'));
        return;
      }
      const absent = people.filter(p => marks[p.id] === 'A');
      const marked = rows.length, everyone = marked === people.length;
      beep('win');
      if (everyone && !absent.length) confetti();
      modal({ icon: absent.length ? '📝' : everyone ? '🏆' : '💾', title: t('attendanceSaved'), fun: 'bounce', focusAction: true,
        body: h('div', null, absent.length ? h('p', null, t('absentCount', { n: absent.length, total: marked })) : everyone ? h('p', null, t('allHere')) : null,
          everyone ? null : h('p', null, t('markedCount', { n: marked, total: people.length })),
          absent.length && cfg.tell ? h('ul', { class: 'absent' }, absent.map(p => h('li', null, h('span', null, p.name), cfg.tell(p, date)))) : null),
        actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
    }
    const dateBox = h('input', { type: 'date', id: 'attDate', value: date, max: U.today(), min: cfg.min || null, onchange: e => {
      date = e.target.value || U.today();
      if (date > U.today() || (cfg.min && date < cfg.min)) { date = U.today(); e.target.value = date; beep('lock'); toast(t('dayLocked'), '🔒'); }
      load();
    } });
    load();
    shell(root, { title: cfg.title, icon: cfg.icon, hint: t('hintAttendance'), body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, cfg.picker ? cfg.picker(v => { group = v; load(); }) : null, h('label', { class: 'pick' }, h('span', null, t('date')), dateBox)),
      cfg.min ? h('p', { class: 'note' }, '🔒 ' + t('olderLocked')) : null,
      banner, waiting, btn('✅', t('allPresent'), allPresent, 'soft big', { id: 'allPresent' }), sum, listBox,
      btn('💾', t('saveAttendance'), save, 'primary big sticky', { id: 'saveAttendance' })) });
  }

  function attendance(root) {
    if (!can('student_attendance', 'c')) {
      if (['parent', 'student'].includes(role())) return childChooser(root, 'attendance', t('studentAttendance'), '🙋');
      if (DB.pastYear()) return pastAttendance(root, DB.pastYear());
      return reportsView(root, 'attendance');
    }
    const list = mySections();
    if (!list.length) return shell(root, { title: t('studentAttendance'), icon: '🙋', body: empty(t('noClassGiven')) });
    const group = (list.find(s => s.id === defaultSection()) || list[0]).id;
    register(root, {
      title: t('studentAttendance'), icon: '🙋', face: '🧒', table: 'student_attendance', key: 'student_id', group,
      people: studentsIn, sub: p => t('rollNo') + ' ' + (p.roll_no || '—'),
      picker: change => sectionPicker(group, change, null, list),
      min: role() === 'teacher' ? daysAgo(7) : '',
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
    /* their class of that year is written on their marks and in the move-up lists; today's class is the fallback */
    const then = new Map(DB.where('marks', { session_id: past.id }).concat(DB.where('enrolments', { session_id: past.id })).filter(m => m.section_id).map(m => [m.student_id, m.section_id]));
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
      h('div', { class: 'tools' }, picker('pastSection', t('class'), [['', t('allClasses')]].concat(Sc.sortRows('sections', DB.all('sections').filter(s => came.some(p => sectionOf(p) === s.id))).map(s => [s.id, title('sections', s)])), section, v => { section = v; draw(); })), box) });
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
    const periods = DB.all('periods').slice().sort((a, b) => a.start_time.localeCompare(b.start_time));
    const off = r => (r && r.active === false ? ' 🚫' : '');
    const ids = family ? [...new Set(mine().sections)] : sections().map(s => s.id);
    let section = family ? ids[0] : defaultSection();
    let own = role() === 'teacher';
    const box = h('div', { class: 'scroll' });
    const teacherShort = id => { const x = DB.get('staff', id); return x ? x.name.split(' ')[0] + (x.active === false ? ' 🚫' : '') : ''; };
    /* on the screen today's column comes first, so nothing has to be pushed sideways to see it */
    const week = [1, 2, 3, 4, 5, 6], day = new Date().getDay();
    const fromToday = day ? week.slice(day - 1).concat(week.slice(0, day - 1)) : week;
    function grid(days) {
      const rows = own ? DB.all('timetable').filter(x => x.teacher_id === Auth.user.staff_id) : DB.all('timetable').filter(x => x.section_id === section);
      const tbody = periods.filter(p => p.active !== false || rows.some(x => x.period_id === p.id)).map(p => {
        const head = h('th', { scope: 'row' }, tv(p.name) + off(p), h('small', null, p.start_time));
        if (p.is_break) return h('tr', { class: 'brk' }, head, h('td', { colSpan: 6 }, '🍱 ' + tv(p.name)));
        return h('tr', null, head, days.map(d => {
          const slot = rows.find(x => x.day === String(d) && x.period_id === p.id);
          const sub = slot && DB.get('subjects', slot.subject_id), open = can('timetable', 'c') && !own && (slot || p.active !== false);
          const content = slot ? [h('strong', null, tv((sub || {}).name || '—') + off(sub)), h('small', null, own ? sectionName(slot.section_id) : teacherShort(slot.teacher_id))] : [h('span', { class: 'muted' }, open ? '➕' : '—')];
          return h('td', { class: d === day ? 'today' : null }, open ? h('button', { type: 'button', class: 'cell', 'data-day': d, 'data-period': p.id, onclick: () => editSlot(slot, String(d), p) }, content) : h('div', { class: 'cell' }, content));
        }));
      });
      return h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', null, t('period')), days.map(d => h('th', { class: d === day ? 'today' : null }, g.I18N.weekdayShort(d))))), h('tbody', null, tbody));
    }
    function draw() {
      clear(box).append(periods.length ? grid(fromToday) : empty(t('addFirst', { what: t('periods') })));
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
      btn('🖨️', t('print'), () => g.Print.sheet(t('timetable') + ' · ' + (own ? Auth.user.name : sectionName(section)), periods.length ? grid(week) : empty(t('empty'))), 'soft'));
    shell(root, { title: t('timetable'), icon: '🗓️', body: h('div', { class: 'stack' }, tools, box) });
  }

  /* ---------- a member of staff's work, and who takes it over ---------- */
  const slotOf = x => x.day + '|' + x.period_id;
  const sectionUsed = id => { const s = DB.get('sections', id); return !!s && inUse(s); };
  const WORK = [['class', '🧑‍🏫', 'classTeacher'], ['periods', '🗓️', 'periods'], ['vehicle', '🚌', 'vehicle'], ['duty', '📌', 'otherDuties']];

  /* Everything a person looks after, one line for each thing that can go to somebody of its own. */
  function workOf(id) {
    const classes = Sc.sortRows('sections', DB.live('sections').filter(s => s.teacher_id === id && inUse(s))).map(s => ({ what: 'class', id: s.id }));
    const groups = {};
    for (const x of DB.live('timetable').filter(x => x.teacher_id === id && sectionUsed(x.section_id))) {
      const k = x.section_id + '|' + x.subject_id;
      (groups[k] = groups[k] || { what: 'periods', section_id: x.section_id, subject_id: x.subject_id, ids: [] }).ids.push(x.id);
    }
    const subject = w => (DB.get('subjects', w.subject_id) || {}).name || '';
    const periods = Object.values(groups).sort((a, b) => sectionName(a.section_id).localeCompare(sectionName(b.section_id), undefined, { numeric: true }) || subject(a).localeCompare(subject(b)));
    const buses = DB.live('vehicles').filter(v => v.staff_id === id).map(v => ({ what: 'vehicle', id: v.id }));
    const other = DB.live('duties').filter(d => d.staff_id === id).map(d => ({ what: 'duty', id: d.id }));
    return classes.concat(periods, buses, other);
  }
  function workName(w) {
    if (w.what === 'class') return sectionName(w.id);
    if (w.what === 'periods') return sectionName(w.section_id) + ' · ' + tv((DB.get('subjects', w.subject_id) || {}).name || '—');
    if (w.what === 'vehicle') return title('vehicles', DB.get('vehicles', w.id));
    return tv((DB.get('duties', w.id) || {}).name || '—');
  }
  const mayHandOver = () => isBoss() && can('sections', 'u') && can('timetable', 'u');

  /* Asks who takes over: one person for everything, or a different one for each line.
     Gives back the chosen lines, each with `to`, or null when the box is closed. */
  function askTakeOver(from, o) {
    o = o || {};
    const work = workOf(from.id);
    const people = Sc.sortRows('staff', DB.live('staff').filter(s => s.id !== from.id));
    const teachers = people.filter(s => s.kind === 'teacher');
    const job = s => tv((DB.get('designations', s.designation_id) || {}).name || '');
    const full = s => title('staff', s) + (job(s) ? ' · ' + job(s) : '');
    /* classes and periods only for teachers; a bus usually goes to a driver */
    const offer = { class: teachers, periods: teachers, vehicle: people.slice().sort((a, b) => (a.kind !== 'support') - (b.kind !== 'support')), duty: people };
    const choose = (list, label, id, name) => h('select', { id, 'aria-label': label }, h('option', { value: '' }, t('notNow')), list.map(s => h('option', { value: s.id }, name(s))));
    /* beside a teacher's name: nothing else of theirs falls in any of these periods */
    const sheets = {};
    const sheet = id => sheets[id] || (sheets[id] = new Set(DB.live('timetable').filter(x => x.teacher_id === id && sectionUsed(x.section_id)).map(slotOf)));
    const freeFor = (w, s) => w.ids.every(id => !sheet(s.id).has(slotOf(DB.get('timetable', id))));
    const named = w => w.what === 'periods' ? s => title('staff', s) + (freeFor(w, s) ? ' · ✅ ' + t('freeThen') : '') : w.what === 'class' ? s => title('staff', s) : full;
    const rows = work.map((w, i) => ({ w, sel: choose(offer[w.what], workName(w), 'give' + i, named(w)), hint: h('small', { class: 'hint' }) }));
    const all = choose(people, t('giveAll'), 'giveAll', full);
    let yes = null;
    function update() {
      const busy = {}, classes = {};
      const takenBy = to => busy[to] || (busy[to] = new Set(DB.live('timetable').filter(x => x.teacher_id === to && sectionUsed(x.section_id)).map(slotOf)));
      const classesOf = to => classes[to] || (classes[to] = DB.live('sections').filter(s => s.teacher_id === to && inUse(s)).map(s => s.id));
      for (const r of rows) {
        const to = r.sel.value;
        let text = '';
        if (to && r.w.what === 'periods') {
          const taken = takenBy(to);
          let n = 0;
          for (const id of r.w.ids) { const k = slotOf(DB.get('timetable', id)); if (taken.has(k)) n++; else taken.add(k); }
          if (n) text = '⚠️ ' + t('busyIn', { n });
        } else if (to && r.w.what === 'class') {
          const has = classesOf(to);
          if (has.length) text = 'ℹ️ ' + t('alsoClassOf', { cls: has.map(sectionName).join(', ') });
          has.push(r.w.id);
        }
        r.hint.textContent = text;
      }
      const any = rows.some(r => r.sel.value);
      if (!yes) return;
      if (o.off) yes.lastChild.textContent = any ? t('handAndDisable') : t('disable');
      else yes.disabled = !any;
    }
    const give = (r, to) => { if (offer[r.w.what].some(s => s.id === to)) r.sel.value = to; };
    all.onchange = () => { rows.forEach(r => { if (all.value) give(r, all.value); else r.sel.value = ''; }); update(); };
    rows.forEach(r => { r.sel.onchange = update; if (o.to) give(r, o.to); });
    if (o.to) all.value = o.to;
    const body = h('div', { class: 'takeover' },
      o.off ? h('p', null, t('disableText')) : null, o.note ? h('p', { class: 'note' }, o.note) : null,
      rows.length > 1 ? h('label', { class: 'give all' }, h('span', null, t('giveAll')), all) : null,
      WORK.map(([what, ic, label]) => {
        const list = rows.filter(r => r.w.what === what);
        return list.length ? h('section', null, h('h3', null, icon(ic), ' ', t(label)), list.map(r => h('div', { class: 'give' },
          h('label', null, h('span', null, workName(r.w), what === 'periods' ? h('small', null, t('nPeriods', { n: r.w.ids.length })) : null), r.sel), r.hint))) : null;
      }));
    return new Promise(res => {
      let answer = null;
      const m = modal({ icon: o.off ? '⚠️' : '🔁', title: t('takeOver', { name: title('staff', from) }), body, onClose: () => res(answer), actions: [
        { icon: '↩️', label: t('cancel'), id: 'confirmNo' },
        { icon: o.off ? '🚫' : '🔁', label: o.off ? t('disable') : t('handWork'), kind: 'primary', id: 'confirmYes', run: () => { answer = rows.filter(r => r.sel.value).map(r => Object.assign({ to: r.sel.value }, r.w)); } }
      ] });
      yes = m.box.querySelector('#confirmYes');
      update();
    });
  }

  /* A period in which the new teacher already has a class stays where it is. A bus takes its new
     driver's name and number. A duty the person already has is simply closed. */
  async function handOver(plan) {
    const busy = {};
    const takenBy = to => busy[to] || (busy[to] = new Set(DB.live('timetable').filter(x => x.teacher_id === to && sectionUsed(x.section_id)).map(slotOf)));
    const out = { classes: 0, periods: 0, other: 0, clash: 0 };
    await DB.batch(async () => {
      for (const p of plan) {
        if (p.what === 'class') { await DB.update('sections', p.id, { teacher_id: p.to }); out.classes++; }
        else if (p.what === 'periods') {
          for (const id of p.ids) {
            const k = slotOf(DB.get('timetable', id));
            if (takenBy(p.to).has(k)) { out.clash++; continue; }
            takenBy(p.to).add(k);
            await DB.update('timetable', id, { teacher_id: p.to });
            out.periods++;
          }
        } else if (p.what === 'vehicle') {
          const s = DB.get('staff', p.to);
          await DB.update('vehicles', p.id, { staff_id: p.to, driver: s.name, driver_mobile: s.mobile || '' });
          out.other++;
        } else {
          const d = DB.get('duties', p.id), same = x => x.id !== d.id && x.staff_id === p.to && x.name.toLowerCase() === d.name.toLowerCase();
          if (DB.live('duties').some(same)) await DB.setActive('duties', d.id, false);
          else await DB.update('duties', d.id, { staff_id: p.to });
          out.other++;
        }
      }
    });
    return out;
  }

  /* Hands over the chosen lines and says what moved. Periods that clashed can go to a second person. */
  async function giveWork(from, plan) {
    if (!plan.length) return;
    const n = await handOver(plan);
    toast(t('workMoved', n), '🔁');
    if (n.clash && (await confirm(t('workLeft', { n: n.clash, name: title('staff', from) }), t('workLeftText'), { icon: '🗓️' }))) {
      const more = await askTakeOver(from, {});
      if (more) await giveWork(from, more);
    }
  }

  /* A new member of staff may be stepping into somebody's place: ask whose, then show that work. */
  async function offerWork(rec) {
    if (!mayHandOver()) return;
    const fits = w => rec.kind === 'teacher' || w.what === 'vehicle' || w.what === 'duty';
    const others = DB.all('staff').filter(s => s.id !== rec.id && workOf(s.id).some(fits));
    if (!others.length) return;
    const off = Sc.sortRows('staff', others.filter(s => s.active === false)), here = Sc.sortRows('staff', others.filter(s => s.active !== false));
    const sel = h('select', { id: 'takeFrom' }, h('option', { value: '' }, t('notNow')), off.concat(here).map(s => h('option', { value: s.id }, title('staff', s) + (s.active === false ? ' 🚫' : ''))));
    if (off.length === 1) sel.value = off[0].id;
    let from = '';
    await new Promise(res => {
      const m = modal({ icon: '🤝', title: t('takeNew', { name: title('staff', rec) }), body: h('div', null, h('label', { class: 'give' }, h('span', null, t('takeFrom')), sel)), onClose: res, actions: [
        { icon: '↩️', label: t('notNow'), id: 'confirmNo' },
        { icon: '🔁', label: t('handWork'), kind: 'primary', id: 'confirmYes', run: () => { from = sel.value; } }
      ] });
      const ok = m.box.querySelector('#confirmYes');
      sel.onchange = () => { ok.disabled = !sel.value; };
      ok.disabled = !sel.value;
    });
    if (!from) return;
    const person = DB.get('staff', from);
    const plan = await askTakeOver(person, { to: rec.id });
    if (plan) await giveWork(person, plan);
  }

  /* On a person's page: what they look after, with buttons to add a duty or hand things over. */
  function workPanel(person, redraw) {
    const work = workOf(person.id);
    const adds = can('duties', 'c') && person.active !== false;
    if (!work.length && !adds) return null;
    const line = ([what, ic, label]) => {
      const list = work.filter(w => w.what === what);
      return list.length ? h('li', null, h('span', null, icon(ic), ' ', t(label)), h('div', { class: 'chips' }, list.map(w => h('span', { class: 'chip' }, workName(w) + (what === 'periods' ? ' × ' + w.ids.length : ''))))) : null;
    };
    return h('section', { class: 'balance work' }, h('h3', null, icon('📌'), ' ', t('duties')),
      work.length ? h('ul', null, WORK.map(line)) : h('p', { class: 'muted' }, t('none')),
      h('div', { class: 'actions small' },
        adds ? btn('➕', t('addNew', { what: t('duty') }), () => Sc.edit('duties', null, redraw, { preset: { staff_id: person.id } }), 'soft', { id: 'addDuty' }) : null,
        work.length && mayHandOver() ? btn('🔁', t('handWork'), async () => {
          const plan = await askTakeOver(person, {});
          if (plan && plan.length) { await giveWork(person, plan); redraw(); }
        }, 'soft', { id: 'handWork' }) : null));
  }

  /* ---------- marks entry ---------- */
  const ABSENT = /^(ab|abs|absent|a\/b)$/i;
  function marks(root) {
    if (!can('marks', 'c')) {
      if (['parent', 'student'].includes(role())) return childChooser(root, 'marks', t('marks'), '💯');
      return reportcard(root);
    }
    const year = yearId();
    const exams = Sc.sortRows('exam_types', DB.all('exam_types').filter(e => e.active !== false || DB.where('marks', { exam_type_id: e.id, session_id: year }).length));
    const off = r => (r.active === false ? ' 🚫' : '');
    const mine = mySections();
    if (!mine.length) return shell(root, { title: t('marks'), icon: '💯', body: empty(t('noClassGiven')) });
    let section = (mine.find(s => s.id === defaultSection()) || mine[0]).id, exam, subject;
    const classId = () => (DB.get('sections', section) || {}).class_id;
    /* the subjects of this class (from its timetable and date sheet), or all of them when neither is filled;
       a teacher who is not the class teacher gets only the subjects they take there */
    function subjectsHere() {
      const taught = DB.where('timetable', { section_id: section }).map(x => x.subject_id);
      const examined = DB.where('exam_schedule', { class_id: classId(), session_id: year }).map(x => x.subject_id);
      const both = taught.filter(id => examined.includes(id));
      const kids = new Set(studentsIn(section).map(s => s.id));
      const marked = new Set(DB.where('marks', { exam_type_id: exam, session_id: year }).filter(m => kids.has(m.student_id)).map(m => m.subject_id));
      const ids = new Set((both.length ? both : examined.length ? examined : taught).concat([...marked]));
      const all = DB.all('subjects').filter(s => s.active !== false || marked.has(s.id));
      return (ids.size ? all.filter(s => ids.has(s.id)) : all).filter(s => teaches(section, s.id));
    }
    /* the newest exam that has been held or marked for this class */
    function latestExam() {
      const kids = new Set(studentsIn(section).map(s => s.id));
      const held = new Set(DB.where('exam_schedule', { class_id: classId(), session_id: year }).filter(x => x.date <= U.today()).map(x => x.exam_type_id)
        .concat(DB.where('marks', { session_id: year }).filter(m => kids.has(m.student_id)).map(m => m.exam_type_id)));
      const open = exams.filter(e => e.active !== false);
      return (open.slice().reverse().find(e => held.has(e.id)) || open[0] || exams[0] || {}).id;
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
      /* a switched-off exam or subject takes no new marks; the ones already written can be corrected */
      const closed = [DB.get('exam_types', exam), DB.get('subjects', subject)].some(r => r && r.active === false);
      if (closed) listBox.append(h('p', { class: 'note warn', id: 'closedMarks' }, '🚫 ' + t('closedMarks')));
      for (const s of studentsIn(section)) {
        const old = here.get(s.id), locked = closed && !old;
        let away = !!(old && old.absent);
        const tag = h('span', { class: 'chip' });
        const input = h('input', { type: 'text', inputMode: 'decimal', class: 'num', maxLength: 6, value: old && !old.absent ? String(old.score ?? '') : '', disabled: away, 'aria-label': s.name, oninput: e => { e.target.value = g.UI.clean('num', e.target.value); grade(); } });
        const ab = h('button', { type: 'button', class: 'ab' + (away ? ' on' : ''), 'aria-pressed': String(away), title: t('wasAbsent'), 'aria-label': s.name + ': ' + t('wasAbsent'), onclick: () => { beep('click'); setAway(!away); } }, t('absentShort'));
        const setAway = v => { away = !!v; ab.classList.toggle('on', away); ab.setAttribute('aria-pressed', String(away)); input.disabled = away; if (away) input.value = ''; grade(); };
        const grade = () => {
          const v = input.value;
          const bad = v !== '' && (Number(v) > max || !/^\d{1,4}(\.\d{1,2})?$/.test(v));
          input.classList.toggle('bad', bad);
          tag.textContent = away ? t('absentShort') : v === '' ? '—' : bad ? '⚠️' : C.result([{ score: v, max_marks: max }], DB.all('grades')).grade;
        };
        grade();
        if (locked) input.disabled = ab.disabled = true;
        inputs.push({ s, input, locked, away: () => away, setAway });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { const i = inputs.findIndex(x => x.input === input); if (inputs[i + 1]) inputs[i + 1].input.focus(); } });
        listBox.append(h('div', { class: 'row static' }, avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('rollNo') + ' ' + (s.roll_no || '—'))), input, h('span', { class: 'of' }, '/ ' + max), ab, tag));
      }
      if (!inputs.length) listBox.append(empty(t('empty')));
    }
    async function save() {
      const max = maxOf();
      if (inputs.some(x => x.input.classList.contains('bad'))) return oops(t('oops'), t('errRange', { min: 0, max }));
      if (DB.remote) await DB.remote.reloadTable('marks');
      let n = 0, kept = 0;
      await DB.batch(async () => {
        for (const x of inputs) {
          const v = x.input.value, away = x.away();
          const old = DB.one('marks', { student_id: x.s.id, exam_type_id: exam, subject_id: subject, session_id: year });
          if (v === '' && !away) {
            /* an emptied box deletes the mark only for someone who may delete */
            if (old) { if (can('marks', 'd')) await DB.remove('marks', old.id, { quiet: true }); else kept++; }
            continue;
          }
          n++;
          const patch = { score: away ? null : Number(v), max_marks: max, absent: away };
          if (!old) await DB.insert('marks', Object.assign({ student_id: x.s.id, exam_type_id: exam, subject_id: subject, session_id: year, section_id: x.s.section_id }, patch), { quiet: true });
          else if (!!old.absent !== away || Number(old.max_marks) !== max || (!away && Number(old.score) !== Number(v))) await DB.update('marks', old.id, patch, { quiet: true });
        }
      });
      if (kept) { load(); await tell('🔒', t('marksKept', { n: kept }), t('marksKeptText')); }
      if (!n) return kept ? undefined : toast(t('saved'), '💾');
      DB.log('marks', 'marks', exam);
      const best = inputs.filter(x => x.input.value !== '').sort((a, b) => Number(b.input.value) - Number(a.input.value))[0];
      celebrate(t('marksSaved', { n }), best ? t('topper', { name: best.s.name, score: best.input.value }) : '', '🏆');
    }
    const examPick = picker('mExam', t('exam'), exams.map(e => [e.id, tv(e.name) + off(e)]), exam, v => { exam = v; fillSubjects(); load(); });
    const subjectPick = picker('mSubject', t('subject'), [], '', v => { subject = v; load(); });
    function fillSubjects() {
      const list = subjectsHere(), sel = subjectPick.querySelector('select');
      clear(sel).append(...list.map(s => h('option', { value: s.id }, tv(s.name) + off(s))));
      if (!list.some(s => s.id === subject)) subject = (list[0] || {}).id;
      sel.value = subject || '';
    }
    const tools = h('div', { class: 'tools' }, sectionPicker(section, v => { section = v; fillSubjects(); load(); }, null, mine), examPick, subjectPick);
    /* marks written in a sheet drop into the boxes below; they are saved with the Save button */
    const upload = () => {
      if (!exam || !subject || !inputs.length) return toast(t('empty'), 'ℹ️');
      beep('click');
      g.Bulk.marks({ name: [sectionName(section), tv((DB.get('subjects', subject) || {}).name), tv((DB.get('exam_types', exam) || {}).name)].join(' '), students: inputs.map(x => x.s), max: maxOf(), fill: (id, text) => {
        const x = inputs.find(y => y.s.id === id);
        if (!x || x.locked) return;
        x.setAway(ABSENT.test(text));
        if (!ABSENT.test(text)) { x.input.value = text; x.input.dispatchEvent(new Event('input')); }
      } });
    };
    fillSubjects();
    load();
    shell(root, { title: t('marks'), icon: '💯', hint: t('hintMarks'), body: h('div', { class: 'stack' }, tools,
      role() === 'teacher' ? h('p', { class: 'note' }, '🔒 ' + t('ownMarksOnly')) : null,
      h('div', { class: 'actions start' }, btn('📥', t('marksUpload'), upload, 'soft', { id: 'marksBtn' })), listBox, btn('💾', t('saveMarks'), save, 'primary big sticky', { id: 'saveMarks' })) });
  }

  /* ---------- report cards ---------- */
  /* the class a child was in that year: written when they were moved up, else on their marks */
  const sectionThen = (s, year) => {
    const e = DB.where('enrolments', { student_id: s.id, session_id: year })[0];
    if (e && e.section_id) return e.section_id;
    const m = DB.where('marks', { student_id: s.id, session_id: year }).find(x => x.section_id);
    return m ? m.section_id : s.section_id;
  };
  /* every subject of a class for one exam: its date sheet, else whatever this class has been marked in this year,
     else its timetable. So a subject that has no marks yet shows as missing instead of dropping off. */
  function examSubjects(section, year, exam) {
    const classId = (DB.get('sections', section) || {}).class_id;
    const marked = DB.where('marks', { session_id: year }).filter(m => m.section_id === section);
    const scheduled = DB.where('exam_schedule', { class_id: classId, session_id: year, exam_type_id: exam }).map(x => x.subject_id);
    const ids = new Set(scheduled.length ? scheduled.concat(marked.filter(m => m.exam_type_id === exam).map(m => m.subject_id)) : marked.map(m => m.subject_id));
    if (!ids.size) DB.where('timetable', { section_id: section }).forEach(x => ids.add(x.subject_id));
    return Sc.sortRows('subjects', DB.all('subjects').filter(x => ids.has(x.id)));
  }

  /* the class teacher and the office write one line about each child, printed on the report card */
  function remarkSheet(section, year) {
    const mayWrite = can('remarks', 'c') && teaches(section);
    const inputs = [];
    const list = h('div', { class: 'rows' }, studentsIn(section).map(s => {
      const old = DB.where('remarks', { student_id: s.id, session_id: year })[0];
      const input = h('input', { type: 'text', class: 'line', maxLength: 200, value: old ? old.note || '' : '', 'aria-label': s.name, disabled: !mayWrite, oninput: e => { e.target.value = g.UI.clean('text', e.target.value); } });
      inputs.push({ s, old, input });
      return h('label', { class: 'row static remarkrow' }, h('strong', null, s.name), input);
    }));
    modal({ icon: '✍️', title: t('remarks') + ' · ' + sectionName(section), wide: true, body: inputs.length ? list : empty(t('empty')), actions: [
      { icon: '↩️', label: t('close') },
      mayWrite && inputs.length ? { icon: '💾', label: t('save'), kind: 'primary', id: 'remarkSave', run: async () => {
        await DB.batch(async () => {
          for (const x of inputs) {
            const note = x.input.value.trim();
            if (!note && x.old) { if (can('remarks', 'd')) await DB.remove('remarks', x.old.id, { quiet: true }); }
            else if (note && !x.old) await DB.insert('remarks', { student_id: x.s.id, session_id: year, note }, { quiet: true });
            else if (note && note !== x.old.note) await DB.update('remarks', x.old.id, { note }, { quiet: true });
          }
        });
        DB.log('update', 'remarks', '');
        saved();
      } } : null
    ].filter(Boolean) });
  }

  function reportcard(root) {
    if (['parent', 'student'].includes(role())) return childChooser(root, 'marks', t('reportCard'), '📄');
    const everMarked = () => { const ids = new Set(sections().map(s => s.id).concat(DB.all('marks').map(x => x.section_id))); return Sc.sortRows('sections', DB.all('sections').filter(s => ids.has(s.id))); };
    const had = markedYears();
    let year = had.some(y => y.id === yearId()) ? yearId() : (had[0] || {}).id;
    let section = defaultSection(), exam, book = new Map();
    const box = h('div'), examBox = h('div'), extra = h('div', { class: 'actions start' });
    /* one exam, or the whole year together */
    const marksOf = s => (exam === 'year' ? DB.where('marks', { student_id: s.id, session_id: year }) : book.get(s.id) || []);
    const ranked = () => classList(section, year, exam === 'year' ? new Map(studentsIn(section).map(s => [s.id, DB.where('marks', { student_id: s.id, session_id: year })])) : book)
      .map(s => ({ s, r: C.result(marksOf(s), DB.all('grades')) })).sort((a, b) => b.r.percent - a.r.percent);
    /* subjects nobody has entered yet for some children */
    function missing(people) {
      const exams = exam === 'year' ? markedExams(year).map(e => e.id) : [exam];
      const count = new Map();
      for (const e of exams) for (const x of examSubjects(section, year, e)) {
        const n = people.filter(p => !DB.where('marks', { student_id: p.id, session_id: year, exam_type_id: e, subject_id: x.id }).length).length;
        if (n) count.set(x.id, (count.get(x.id) || 0) + n);
      }
      return [...count].map(([id, n]) => tv((DB.get('subjects', id) || {}).name) + ' (' + n + ')');
    }
    function draw() {
      book = exam === 'year' ? new Map() : markBook(year, exam);
      clear(box);
      clear(extra).append(can('remarks', 'r') && section ? btn('✍️', t('remarks'), () => remarkSheet(section, year), 'soft', { id: 'remarkBtn' }) : '');
      const rows = ranked().filter(x => x.r.max);
      if (!rows.length) return box.append(empty(t('noMarks')));
      const gaps = missing(rows.map(x => x.s));
      if (gaps.length) box.append(h('p', { class: 'note warn' }, '⚠️ ' + t('notEnteredYet') + ' ' + gaps.join(', ')));
      box.append(h('div', { class: 'rows' }, rows.map((x, i) => h('button', { type: 'button', class: 'row', onclick: () => g.Print.reportCards([x.s], exam, year) },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, ['🥇', '🥈', '🥉'][i] || String(i + 1)), h('span', { class: 'grow' }, h('strong', null, x.s.name), h('small', null, x.r.got + ' / ' + x.r.max)),
        h('span', { class: 'chip ok' }, x.r.percent + '%'), h('span', { class: 'chip' }, x.r.grade)))));
    }
    function exams() {
      const list = markedExams(year);
      if (exam !== 'year' && !list.some(e => e.id === exam)) exam = (list[list.length - 1] || {}).id;
      clear(examBox).append(picker('rcExam', t('exam'), list.map(e => [e.id, tv(e.name)]).concat(list.length ? [['year', t('fullYear')]] : []), exam, v => { exam = v; draw(); }));
      draw();
    }
    exams();
    shell(root, { title: t('reportCard'), icon: '📄', body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, had.length > 1 ? yearPicker('rcYear', year, v => { year = v; exams(); }) : null, sectionPicker(section, v => { section = v; draw(); }, 'rcSection', everMarked()), examBox),
      extra, box, btn('🖨️', t('printAll'), () => g.Print.reportCards(ranked().filter(x => x.r.max).map(x => x.s), exam, year), 'soft big')) });
  }

  /* ---------- a new school year ---------- */
  const sessionsByDate = () => DB.live('sessions').slice().sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
  const yearAfter = y => sessionsByDate().find(x => String(x.start_date) > String(y.start_date)) || null;
  const yearBefore = y => sessionsByDate().filter(x => String(x.start_date) < String(y.start_date)).pop() || null;
  const planOf = (student, session) => DB.where('enrolments', { student_id: student, session_id: session })[0] || null;
  const oneLater = d => (Number(String(d).slice(0, 4)) + 1) + String(d).slice(4);

  /* a new year starts with the fee rates of the year before, to be changed there without touching old bills */
  async function copyRates(session) {
    if (DB.where('fee_structure', { session_id: session.id }).length) return;
    const from = sessionsByDate().filter(y => y.start_date < session.start_date).reverse().find(y => DB.where('fee_structure', { session_id: y.id }).length);
    const rows = from ? DB.where('fee_structure', { session_id: from.id }) : DB.all('fee_structure').filter(r => !r.session_id);
    for (const r of rows) if (r.active !== false && (DB.get('fee_heads', r.fee_head_id) || {}).active !== false) await DB.insert('fee_structure', { class_id: r.class_id, fee_head_id: r.fee_head_id, amount: r.amount, session_id: session.id }, { quiet: true });
  }
  /* discounts go along too, for children who have none in the new year yet */
  async function copyConcessions(session, from) {
    const have = new Set(DB.where('concessions', { session_id: session.id }).map(c => c.student_id));
    for (const c of DB.where('concessions', { session_id: from.id })) {
      if (c.active !== false && !have.has(c.student_id)) await DB.insert('concessions', { student_id: c.student_id, amount: c.amount, reason: c.reason, session_id: session.id }, { quiet: true });
    }
  }
  async function makeNextSession(now) {
    const start = oneLater(now.start_date), y = Number(start.slice(0, 4));
    const rec = await DB.insert('sessions', { name: y + '-' + String(y + 1).slice(2), start_date: start, end_date: oneLater(now.end_date), is_current: false });
    await copyRates(rec);
    return rec;
  }
  /* Makes a year the running one. Where everyone is now is written down first; then everyone goes where
     the list of that year says (moved up, stays, or passed out). Making the earlier year current again
     brings everyone back. Returns how many children moved. */
  async function startSession(id) {
    const target = DB.get('sessions', id);
    if (!target) return 0;
    const prev = DB.live('sessions').find(y => y.is_current && y.id !== id) || null;
    if (DB.remote) for (const table of ['enrolments', 'students', 'fee_structure', 'concessions', 'certificates']) await DB.remote.reloadTable(table);
    let moved = 0;
    await DB.batch(async () => {
      if (prev) {
        const known = new Set(DB.where('enrolments', { session_id: prev.id }).map(e => e.student_id));
        const tc = new Set(DB.live('certificates').filter(c => c.kind === 'tc' && String(c.left_date || c.date) >= prev.start_date).map(c => c.student_id));
        const fresh = DB.all('students').filter(x => x.section_id && (x.active !== false || tc.has(x.id)) && !known.has(x.id)).map(x => ({ student_id: x.id, session_id: prev.id, section_id: x.section_id }));
        if (fresh.length) await DB.insertMany('enrolments', fresh);
      }
      await copyRates(target);
      if (prev && prev.start_date < target.start_date) await copyConcessions(target, prev);
      const there = new Map(DB.where('enrolments', { session_id: target.id }).map(e => [e.student_id, e.section_id]));
      const before = new Map(prev ? DB.where('enrolments', { session_id: prev.id }).map(e => [e.student_id, e.section_id]) : []);
      for (const x of DB.all('students')) {
        if (!there.has(x.id)) continue;
        const to = there.get(x.id);
        if (to) {
          const patch = {};
          if (x.section_id !== to) patch.section_id = to;
          /* someone who had passed out comes back when the earlier year is made current again */
          if (x.active === false && before.has(x.id) && !before.get(x.id)) patch.active = true;
          if (Object.keys(patch).length) { await DB.update('students', x.id, patch, { quiet: true }); moved++; }
        } else if (x.active !== false) { await DB.update('students', x.id, { active: false, disabled_on: target.start_date }, { quiet: true }); moved++; }
      }
      /* mark the new year first: a school is never left without a running year */
      if (!DB.get('sessions', id).is_current) await DB.update('sessions', id, { is_current: true }, { quiet: true });
      for (const y of DB.all('sessions')) if (y.id !== id && y.is_current) await DB.update('sessions', y.id, { is_current: false }, { quiet: true });
    });
    DB.setYear(id);
    return moved;
  }

  /* Next year's list is made class by class, the highest first. Nothing changes until that year is started,
     so this year's fees stay as they are, and the list can be taken back. */
  function promote(root) {
    const now = currentSession();
    if (!now) return shell(root, { title: t('promotion'), icon: '🎓', body: empty(t('addFirst', { what: t('sessions') })) });
    const classes = Sc.sortRows('classes', DB.all('classes').filter(classInUse));
    const rank = s => classes.findIndex(c => c.id === s.class_id);
    const order = sections().slice().sort((a, b) => rank(b) - rank(a) || String(a.name).localeCompare(String(b.name)));
    let next = yearAfter(now), from = (order.find(s => studentsIn(s.id).length) || order[0] || {}).id, to = '';
    const box = h('div', { class: 'stack' });
    const planned = id => !!next && studentsIn(id).some(s => planOf(s.id, next.id));
    const nextSection = id => {
      const s = DB.get('sections', id);
      if (!s) return '';
      const higher = classes[rank(s) + 1];
      if (!higher) return 'out';
      const there = openSections().filter(x => x.class_id === higher.id);
      return (there.find(x => x.name === s.name) || there[0] || {}).id || '';
    };
    const label = id => (!id || id === 'out' ? '🎓 ' + t('passedOut') : sectionName(id));
    function draw() {
      clear(box);
      const before = yearBefore(now);
      if (!next) {
        box.append(h('p', { class: 'note' }, t('noNextYear')), can('sessions', 'c') ? btn('➕', t('makeNextYear'), async () => { next = await makeNextSession(now); saved(); draw(); }, 'primary big', { id: 'makeYear' }) : '');
      } else {
        const kids = studentsIn(from), checks = [];
        const moving = kids.map(s => planOf(s.id, next.id)).filter(p => p && p.section_id !== from).map(p => p.section_id || 'out');
        to = moving[0] || nextSection(from);
        const summary = h('p', { class: 'count', 'aria-live': 'polite' });
        const sum = () => { const up = checks.filter(c => c.checked).length; summary.textContent = t('promoteSum', { up, cls: label(to), stay: checks.length - up }); };
        const rows = kids.map(s => {
          const plan = planOf(s.id, next.id);
          const tick = h('input', { type: 'checkbox', checked: plan ? plan.section_id !== from : true, value: s.id, onchange: sum });
          checks.push(tick);
          return h('label', { class: 'row static check' }, tick, h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('admNo') + ' ' + s.adm_no)),
            plan ? h('span', { class: 'chip ok' }, plan.section_id === from ? '✅ ' + t('staysBack') : '✅ → ' + label(plan.section_id)) : null);
        });
        sum();
        box.append(
          h('p', { class: 'note' }, '📅 ' + now.name + ' → ' + next.name + '. ' + t('untickStays')),
          h('div', { class: 'tools' }, picker('promoteFrom', t('class'), order.map(s => [s.id, (planned(s.id) ? '✅ ' : '') + title('sections', s)]), from, v => { from = v; draw(); }),
            picker('promoteTo', t('moveTo'), openSections().filter(s => s.id !== from).map(s => [s.id, title('sections', s)]).concat([['out', '🎓 ' + t('passedOut')]]), to, v => { to = v; sum(); })),
          h('div', { class: 'rows' }, rows.length ? rows : empty(t('empty'))), rows.length ? summary : '',
          rows.length ? btn('💾', t('savePlan'), () => keep(kids, checks), 'primary big', { id: 'promoteBtn' }) : '',
          planned(from) ? btn('↩️', t('undoPlan'), () => undo(kids), 'soft', { id: 'undoPlan' }) : '',
          btn('▶️', t('startYear', { name: next.name }), start, 'soft big', { id: 'startYear' }));
      }
      /* the last change of year can be taken back */
      if (before && DB.where('enrolments', { session_id: before.id }).length && can('sessions', 'u')) {
        box.append(btn('⏪', t('backToYear', { name: before.name }), () => goBack(before), 'soft', { id: 'backYear' }));
      }
    }
    async function keep(kids, checks) {
      const up = checks.filter(c => c.checked).map(c => c.value);
      if (up.length && !to) return oops(t('oops'), t('chooseStudents'));
      if (!(await confirm(t('promoteAsk', { n: up.length }), t('promoteText', { name: next.name }), { icon: '🎓' }))) return;
      await DB.batch(async () => {
        for (const s of kids) {
          if (!planOf(s.id, now.id)) await DB.insert('enrolments', { student_id: s.id, session_id: now.id, section_id: from }, { quiet: true });
          const section_id = up.includes(s.id) ? (to === 'out' ? '' : to) : from;
          const old = planOf(s.id, next.id);
          if (old) await DB.update('enrolments', old.id, { section_id }, { quiet: true });
          else await DB.insert('enrolments', { student_id: s.id, session_id: next.id, section_id }, { quiet: true });
        }
      });
      DB.log('promote', 'students', from);
      celebrate(t('planSaved', { n: kids.length }), t('planSavedText', { name: next.name }), '🎓');
      const rest = order.find(s => studentsIn(s.id).length && !planned(s.id));
      if (rest) from = rest.id;
      draw();
    }
    async function undo(kids) {
      if (!(await confirm(t('undoPlanAsk', { cls: sectionName(from) }), t('undoPlanText'), { icon: '↩️', danger: true }))) return;
      await DB.batch(async () => { for (const s of kids) { const p = planOf(s.id, next.id); if (p) await DB.remove('enrolments', p.id, { quiet: true }); } });
      DB.log('update', 'enrolments', from);
      saved(); draw();
    }
    async function start() {
      const waiting = DB.live('students').filter(s => !planOf(s.id, next.id)).length;
      const early = next.start_date > U.today() ? t('yearBeginsOn', { name: next.name, date: g.I18N.date(next.start_date) }) + ' ' : '';
      if (!(await confirm(t('startYearAsk', { name: next.name }), early + (waiting ? t('startYearLeft', { n: waiting }) + ' ' : '') + t('startYearText'), { icon: '▶️', danger: true }))) return;
      const n = await startSession(next.id);
      DB.log('promote', 'sessions', next.id);
      celebrate(t('yearStarted', { name: next.name }), t('promoted', { n }), '🎉');
      promote(root);
    }
    async function goBack(before) {
      if (!(await confirm(t('backYearAsk', { name: before.name }), t('backYearText'), { icon: '⏪', danger: true }))) return;
      await startSession(before.id);
      DB.log('promote', 'sessions', before.id);
      saved();
      promote(root);
    }
    draw();
    shell(root, { title: t('promotion'), icon: '🎓', hint: t('hintPromote'), body: box });
  }

  /* ---------- fees ---------- */
  /* the next day on which a fee falls due, when the school has set one */
  function payBy() {
    const day = Number(DB.school().fee_due_day);
    if (!day) return '';
    const now = new Date();
    return U.ymd(new Date(now.getFullYear(), now.getMonth() + (now.getDate() > day ? 1 : 0), day));
  }
  const upiLink = (s, amount) => 'upi://pay?cu=INR&pa=' + encodeURIComponent(DB.school().upi_id) + '&pn=' + encodeURIComponent(DB.school().name) + '&am=' + amount + '&tn=' + encodeURIComponent('Fees ' + s.adm_no + ' ' + s.name);
  function upiBox(s, amount, after) {
    const id = DB.school().upi_id;
    if (!id || amount <= 0) return null;
    return h('div', { class: 'note upi' }, h('p', null, '📲 ' + t('payByUpi') + ': ', h('b', { class: 'sel' }, id)),
      h('div', { class: 'actions start' }, h('a', { class: 'btn wa', href: upiLink(s, amount) }, icon('📲'), h('span', null, t('payNowUpi', { amount: money(amount) }))),
        btn('🔳', t('showQr'), () => showQr(s, amount), 'soft', { id: 'qrBtn' }),
        btn('📋', t('copy'), () => { if (navigator.clipboard) navigator.clipboard.writeText(id).then(() => toast(t('copied'), '📋'), () => {}); }, 'soft')),
      h('p', { class: 'small' }, t('upiAfter')),
      can('claims', 'c') ? h('div', { class: 'actions start' }, btn('✅', t('iHavePaid'), () => sendClaim(s, amount, after), 'primary', { id: 'paidBtn' })) : null);
  }
  /* for paying with another phone, or from a computer */
  function showQr(s, amount) {
    modal({ icon: '📲', title: money(amount), body: h('div', { class: 'qrbox' }, h('img', { class: 'qr', src: g.QR.src(upiLink(s, amount)), alt: t('showQr') }),
      h('p', null, t('scanQr')), h('p', null, h('b', { class: 'sel' }, DB.school().upi_id))), actions: [{ icon: '👍', label: t('ok'), kind: 'primary' }] });
  }

  /* ---------- "I have paid": the family sends the UPI number, the office looks in the bank ---------- */
  const claimField = n => S.E.claims.fields.find(f => f.n === n);
  const byDate = (a, b) => b.date.localeCompare(a.date) || String(b.created_at || '').localeCompare(String(a.created_at || ''));
  const waiting = () => DB.all('claims').filter(c => c.status === 'pending').sort((a, b) => byDate(b, a));
  const CLAIM = { pending: ['⏳', 'warn'], received: ['✅', 'ok'], rejected: ['❌', 'off'] };
  const claimChip = c => h('span', { class: 'chip ' + CLAIM[c.status][1] }, CLAIM[c.status][0] + ' ' + t('o_' + c.status));

  function sendClaim(s, amount, after) {
    const mine = () => DB.all('claims').filter(c => c.student_id === s.id);
    if (mine().filter(c => c.status === 'pending').length >= 3) return oops(t('oops'), t('claimTooMany'));
    const f = form(['amount', 'utr', 'date'].map(claimField), { amount, date: U.today() }, { isNew: false });
    const key = U.uid(); /* one form, one message: a second tap cannot send it twice */
    const m = modal({ icon: '✅', title: t('iHavePaid'), body: h('div', null, h('p', { class: 'note' }, t('utrHelp')), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '📨', label: t('sendToOffice'), kind: 'primary', id: 'claimSend', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values(), used = () => { f.setError('utr', t('utrUsed')); beep('err'); return false; };
        if (DB.all('claims').some(c => c.utr === v.utr && c.status !== 'rejected')) return used();
        try { await DB.insert('claims', Object.assign({ id: key, student_id: s.id, status: 'pending' }, v)); }
        catch (e) { if (e.code === '23505' && !/_pkey/.test(e.raw || '')) return used(); throw e; }
        m.close();
        celebrate(t('claimSent'));
        if (after) after();
        return false;
      } }] });
    const ok = m.box.querySelector('#claimSend');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  /* the family's own list: what was sent, and what the office found */
  function myClaims(s) {
    const list = DB.where('claims', { student_id: s.id }).slice().sort(byDate).slice(0, 5);
    if (!list.length) return null;
    return h('section', { class: 'stack' }, h('h3', null, '📲 ' + t('onlinePays')), h('div', { class: 'rows' }, list.map(c => {
      const pay = c.status === 'received' && DB.get('payments', c.payment_id);
      const sub = 'UTR ' + c.utr + ' · ' + g.I18N.date(c.date) + (pay ? ' · ' + pay.receipt_no : '') + (c.status === 'rejected' && c.reason ? ' · ' + c.reason : '');
      return h(pay ? 'button' : 'div', Object.assign({ class: 'row', 'data-claim': c.id }, pay ? { type: 'button', onclick: () => { beep('click'); g.Print.receipt(pay); } } : {}),
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, CLAIM[c.status][0]), h('span', { class: 'grow' }, h('strong', null, money(c.amount)), h('small', null, sub)), claimChip(c));
    })));
  }

  /* a receipt that may already answer this payment: the same child and money, a few days around */
  function sameReceipt(c) {
    const linked = new Set(DB.all('claims').map(x => x.payment_id).filter(Boolean));
    return DB.all('payments').find(p => p.student_id === c.student_id && !p.cancelled && Number(p.amount) === Number(c.amount) && p.id !== c.id && !linked.has(p.id) &&
      Math.abs(Date.parse(p.date) - Date.parse(c.date)) <= 7 * 864e5) || null;
  }
  /* the receipt takes the number of the message it answers, so it can never be made twice */
  async function receiptFor(c) {
    const had = DB.get('payments', c.id);
    if (had) return had;
    try {
      return await DB.insertNumbered('payments', 'receipt_no', () => Sc.nextNo('payments', 'receipt_no', 'R-', 5),
        { id: c.id, student_id: c.student_id, date: c.date, amount: Number(c.amount), mode: 'upi', note: 'UPI ' + c.utr, for_month: c.date.slice(0, 7), cancelled: false });
    } catch (e) {
      if (e.code === '23505' && DB.remote) { await DB.remote.reloadTable('payments'); const now = DB.get('payments', c.id); if (now) return now; }
      throw e;
    }
  }
  const settle = (c, pay) => DB.update('claims', c.id, { status: 'received', payment_id: pay.id, decided_by: Auth.user.name });
  /* online, another person may have answered it a minute ago */
  async function fresh(c) {
    if (DB.remote) await Promise.all(['claims', 'payments'].map(x => DB.remote.reloadTable(x)));
    const now = DB.get('claims', c.id);
    return now && now.status === 'pending' ? now : null;
  }

  /* the same money already has a receipt: join them, or make another */
  const askSame = p => new Promise(done => {
    let answer = null;
    modal({ icon: '⚠️', title: t('sameMoneyAsk'), body: h('p', null, t('maybeDone', { amount: money(p.amount), no: p.receipt_no, date: g.I18N.date(p.date) })), onClose: () => done(answer), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '🔗', label: t('sameMoney'), kind: 'primary', id: 'sameBtn', run: () => { answer = 'same'; } },
      { icon: '🧾', label: t('newReceipt'), id: 'newReceiptBtn', run: () => { answer = 'new'; } }] });
  });

  async function receiveClaim(claim, after) {
    const c = await fresh(claim);
    if (!c) { toast(t('claimGone'), 'ℹ️'); if (after) after(); return; }
    const same = !DB.get('payments', c.id) && sameReceipt(c);
    let answer = 'new';
    if (same) answer = await askSame(same);
    if (!answer) return;
    const pay = answer === 'same' ? same : await receiptFor(c);
    await settle(c, pay);
    const s = DB.get('students', c.student_id) || {}, gd = DB.get('guardians', s.guardian_id);
    beep('win'); confetti();
    modal({ icon: '💰', title: t('received', { amount: money(pay.amount) }), fun: 'bounce', focusAction: true,
      body: h('div', null, h('p', null, s.name + ' · ' + pay.receipt_no), gd && gd.mobile ? waButton(gd.mobile, t('msgReceipt', { name: s.name, amount: money(pay.amount), no: pay.receipt_no, school: DB.school().name })) : null),
      actions: [{ icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.receipt(pay); return false; } }, { icon: '👍', label: t('ok'), kind: 'primary', id: 'claimOk' }] });
    if (after) after();
  }

  function rejectClaim(claim, after) {
    const f = form([Object.assign({}, claimField('reason'), { r: 1 })], { reason: t('notInBank') }, { isNew: false });
    const m = modal({ icon: '❌', title: t('notFoundBtn') + ' · ' + money(claim.amount), body: h('div', null, h('p', null, t('whyNot')), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '❌', label: t('notFoundBtn'), kind: 'danger', id: 'rejectSave', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const c = await fresh(claim);
        if (c) await DB.update('claims', c.id, { status: 'rejected', reason: f.values().reason, decided_by: Auth.user.name });
        else toast(t('claimGone'), 'ℹ️');
        m.close();
        if (after) after();
        return false;
      } }] });
  }

  function claimCard(c, after) {
    const s = DB.get('students', c.student_id) || {}, same = sameReceipt(c);
    return h('article', { class: 'panel claim', 'data-claim': c.id },
      h('div', { class: 'claimhead' }, avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name || '—'), h('small', null, [sectionName(s.section_id), s.adm_no].filter(Boolean).join(' · '))), h('b', { class: 'sum-big' }, money(c.amount))),
      h('p', null, 'UTR ', h('b', { class: 'sel' }, c.utr), ' · ' + g.I18N.date(c.date)),
      same ? h('p', { class: 'note warn' }, '⚠️ ' + t('maybeDone', { amount: money(same.amount), no: same.receipt_no, date: g.I18N.date(same.date) })) : null,
      h('div', { class: 'actions start' }, btn('✅', t('o_received'), () => receiveClaim(c, after), 'primary', { 'data-receive': c.id }),
        btn('❌', t('notFoundBtn'), () => rejectClaim(c, after), 'soft', { 'data-reject': c.id })));
  }

  /* a line of the statement that carries the UPI number and the same amount */
  function inStatement(rows, list) {
    const amountOf = x => Number(String(x).replace(/inr|rs\.?|₹|,|\s|cr\.?$/gi, ''));
    return list.filter(c => {
      const utr = new RegExp('(^|\\D)' + c.utr + '(\\D|$)');
      return rows.some(row => row.some(cell => utr.test(cell)) && row.some(cell => cell !== '' && !utr.test(cell) && amountOf(cell) === Number(c.amount)));
    });
  }

  /* shown to the office wherever fees are looked after */
  function claimsNudge() {
    const n = waiting().length;
    if (!n || !can('claims', 'u') || DB.pastYear()) return null;
    return h('section', { class: 'panel nudge' }, h('p', null, icon('📲'), ' ', t('claimsWaiting', { n })), btn('👀', t('checkNow'), () => g.App.go('do-claims'), 'primary', { id: 'claimsNudge' }));
  }

  let claimsRead = 0;
  function claims(root) {
    const box = h('div', { class: 'stack' }), found = h('div', { class: 'stack', 'aria-live': 'polite' });
    const file = h('input', { id: 'bankFile', type: 'file', accept: '.csv,.xlsx,.txt,text/csv', class: 'hide', tabIndex: -1 });
    file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; if (f) check(f); });
    async function check(f) {
      let rows;
      try { rows = await g.Bulk.readTable(f); }
      catch (e) { clear(found).append(h('p', { class: 'note warn', role: 'alert' }, '⚠️ ' + (e.key ? t(e.key, e.vars) : t('errFile')))); return; }
      const list = waiting(), hits = inStatement(rows, list);
      clear(found).append(h('section', { class: 'panel' }, h('p', null, h('b', null, '📄 ' + t('foundInBank', { n: hits.length, total: list.length }))),
        hits.length ? h('ul', { class: 'plain' }, hits.map(c => h('li', null, ((DB.get('students', c.student_id) || {}).name || '—') + ' · ' + money(c.amount) + ' · UTR ' + c.utr))) : null,
        hits.length ? h('div', { class: 'actions start' }, btn('✅', t('receiveAll', { n: hits.length }), () => receiveAll(hits), 'primary', { id: 'receiveAll' })) : null));
    }
    /* one at a time; a payment that may already have a receipt is left for a person to look at */
    async function receiveAll(hits) {
      let done = 0;
      for (const hit of hits) {
        const c = await fresh(hit);
        if (!c || (!DB.get('payments', c.id) && sameReceipt(c))) continue;
        await settle(c, await receiptFor(c));
        done++;
      }
      clear(found);
      draw();
      beep('win'); confetti();
      celebrate(t('receiptsMade', { n: done }), done < hits.length ? t('lookAtRest', { n: hits.length - done }) : '');
    }
    function draw() {
      const list = waiting();
      const done = DB.all('claims').filter(c => c.status !== 'pending').sort(byDate);
      clear(box).append(...[
        list.length ? h('div', { class: 'actions' }, file, btn('📄', t('bankFile'), () => file.click(), 'soft', { id: 'bankBtn' })) : null,
        list.length ? h('p', { class: 'claimhelp' }, t('bankFileHelp')) : null,
        found,
        list.length ? h('div', { class: 'claims' }, list.map(c => claimCard(c, draw))) : empty(t('noClaims'), '👍'),
        done.length ? h('h3', null, '🗂️ ' + t('decided')) : null,
        done.length ? Sc.paged(done, c => h('button', { type: 'button', class: 'row', onclick: () => { beep('click'); g.App.go('student-' + c.student_id + '-fees'); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, CLAIM[c.status][0]),
          h('span', { class: 'grow' }, h('strong', null, ((DB.get('students', c.student_id) || {}).name || '—') + ' · ' + money(c.amount)), h('small', null, 'UTR ' + c.utr + ' · ' + g.I18N.date(c.date) + (c.decided_by ? ' · ' + c.decided_by : ''))),
          claimChip(c)), 20) : null].filter(Boolean));
    }
    draw();
    shell(root, { title: t('onlinePays'), icon: '📲', hint: t('claimsHint'), body: box });
    /* what families sent after this person signed in */
    if (DB.remote && Date.now() - claimsRead > 15000) {
      claimsRead = Date.now();
      Promise.all(['claims', 'payments'].map(x => DB.remote.reloadTable(x))).then(() => { if (box.isConnected) draw(); }, () => {});
    }
  }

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
    const l = Fees.ledger(s), due = payBy(), fine = Number(DB.school().late_fee);
    const rows = l.lines.map(x => h('tr', null, h('td', null, tv(x.head)), h('td', null, money(x.amount) + ' × ' + x.times), h('td', null, money(x.total))));
    const sums = (l.carried ? [['previousDue', l.carried]] : []).concat([['totalDue', l.due], ['concession', l.concession], ['paid', l.paid], ['balance', l.balance]]);
    const remind = t('msgFee', { name: s.name, amount: money(l.balance), school: DB.school().name }) + (DB.school().upi_id ? ' UPI: ' + DB.school().upi_id : '');
    return h('div', { class: 'stack' },
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, h('th', null, t('feeHead')), h('th', null, t('amount')), h('th', null, t('total')))), h('tbody', null, rows.length ? rows : h('tr', null, h('td', { colSpan: 3 }, l.tc ? t('o_tc') + ' · ' + g.I18N.date(l.tc) : (DB.year() || {}).start_date > U.today() ? t('feesStartOn', { date: g.I18N.date(DB.year().start_date) }) : t('noFeeSet')))))),
      h('dl', { class: 'sum' }, sums.map(([k, v]) => h('div', { class: k }, h('dt', null, t(k)), h('dd', null, money(v))))),
      l.previous > 0 ? h('p', { class: 'note warn' }, '⏳ ' + t('oldStillDue', { amount: money(l.previous) })) : null,
      l.balance > 0 && due ? h('p', { class: 'note' }, '📅 ' + t('payByDate', { date: g.I18N.date(due) }) + (fine ? ' ' + t('lateAfter', { amount: money(fine) }) : '')) : null,
      ['parent', 'student'].includes(role()) ? upiBox(s, l.balance, repaint) : null,
      ['parent', 'student'].includes(role()) ? myClaims(s) : null,
      can('claims', 'u') ? DB.where('claims', { student_id: s.id }).filter(c => c.status === 'pending').map(c => claimCard(c, repaint)) : null,
      h('div', { class: 'actions' },
        can('payments', 'c') ? btn('💰', t('collectFee'), () => collect(s, repaint), 'primary big', { id: 'collectBtn' }) : null,
        btn('🖨️', t('feeStatement'), () => g.Print.statement(s), 'soft'),
        l.balance > 0 && can('payments', 'c') ? (() => { const gd = DB.get('guardians', s.guardian_id); return waButton(gd && gd.mobile, remind, t('remind')); })() : null),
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
    const fields = ['amount', 'mode', 'for_month', 'fee_head_id', 'date', 'note'].map(n => S.E.payments.fields.find(f => f.n === n));
    const f = form(fields, { amount: l.balance > 0 ? l.balance : '', mode: 'cash', date: U.today(), for_month: U.today().slice(0, 7) }, { isNew: false });
    /* leaving the fee head empty means all fees together */
    const all = f.el.querySelector('[data-field="fee_head_id"] option[value=""]');
    if (all) all.textContent = t('allFees');
    const key = U.uid(); /* one form, one receipt: a second tap cannot make a second one */
    const m = modal({ icon: '💰', title: t('collectFee') + ' · ' + s.name, body: h('div', null, h('p', null, t('balance') + ': ' + money(l.balance)), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '✅', label: t('receive'), kind: 'primary', id: 'receiveBtn', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        const v = f.values();
        if (!v.for_month) { f.setError('for_month', t('errRequired')); beep('err'); return false; }
        const extra = Number(v.amount) - Math.max(0, l.balance);
        if (extra > 0 && !(await confirm(t('moreThanDue', { amount: money(extra) }), t('moreThanDueText'), { icon: '⚠️', yes: t('takeAdvance') }))) return false;
        const rec = await DB.insertNumbered('payments', 'receipt_no', () => Sc.nextNo('payments', 'receipt_no', 'R-', 5), Object.assign({ id: key, student_id: s.id, cancelled: false }, v));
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
      if (!past) return billed().filter(match).map(s => ({ s, amount: Fees.ledger(s).balance }));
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
        avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, sectionName(s.section_id) + ' · ' + s.adm_no + (!past && s.active === false ? ' · 🚫 ' + t('disabled') : ''))),
        h('span', { class: 'chip ' + (!past && amount > 0 ? 'warn' : 'ok') }, past || amount > 0 ? money(amount) : '✅ ' + t('paid')), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'))));
      if (list.length > limit) box.append(btn('⬇️', t('showMore'), () => { limit += 30; draw(); }, 'soft wide'));
      if (!list.length) box.append(empty(t('empty')));
    }
    const search = h('input', { type: 'search', id: 'feeSearch', placeholder: t('search'), 'aria-label': t('search'), oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
    draw();
    shell(root, { title: t('fees'), icon: '💰', hint: past ? null : t('hintFees'), body: h('div', { class: 'stack' },
      h('div', { class: 'tools' }, h('label', { class: 'pick grow' }, icon('🔍'), search), picker('feeSection', t('class'), [['', t('allClasses')]].concat(owingSections(rows()).map(s => [s.id, title('sections', s)])), '', v => { section = v; draw(); })),
      past ? null : claimsNudge(),
      !past && isBoss() && !DB.school().upi_id ? h('p', { class: 'note' }, '📲 ' + t('setUpi') + ' ', btn('🏫', t('school'), () => g.App.go('do-school'), 'soft', { id: 'setUpiBtn' })) : null,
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
      const days = DB.where('staff_attendance', { staff_id: s.id }).filter(r => r.date.startsWith(month));
      const absent = days.filter(r => r.status === 'A').length, half = days.filter(r => r.status === 'H').length;
      const basic = Number(s.salary) || 0;
      const deduction = Math.round(basic / 30 * (absent + half / 2)); /* a half day counts as half */
      return { staff_id: s.id, month, basic, allowance: 0, deduction, net: basic - deduction, paid_date: U.today(), mode: 'bank', absent, half };
    };
    function draw() {
      clear(box);
      for (const s of DB.live('staff').slice().sort((a, b) => a.name.localeCompare(b.name))) {
        const done = DB.one('salaries', { staff_id: s.id, month });
        const x = done || suggest(s);
        box.append(h('button', { type: 'button', class: 'row', 'data-id': s.id, onclick: () => done ? g.Print.salarySlip(done) : pay(s) }, avatar(s, '🧑‍🏫'),
          h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, [t('basic') + ' ' + money(x.basic), x.deduction ? t('deduction') + ' ' + money(x.deduction) : '',
            x.absent ? '🔴 ' + t('o_A') + ' ' + x.absent : '', x.half ? '🌓 ' + t('o_H') + ' ' + x.half : ''].filter(Boolean).join(' · '))),
          h('span', { class: 'chip ' + (done ? 'ok' : 'warn') }, (done ? '✅ ' : '⏳ ') + t('net') + ' ' + money(x.net))));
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
      await DB.batch(async () => { for (const s of due) { const x = suggest(s); delete x.absent; delete x.half; await DB.insert('salaries', x, { quiet: true }); } });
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
  g.Modules = { student, attendance, staffatt, timetable, workOf, askTakeOver, handOver, giveWork, offerWork, workPanel, marks, reportcard, promote, fees, billed, claims, claimsNudge, payroll, collect, waLink, waButton, currentSession, studentsIn, sections, openSections, takesNew, inUse, classInUse, sectionName, picker, sectionPicker, classOf, isDemo, holidayName,
    years, yearPicker, markedExams, markBook, teaches, mySections, sendHeld, sectionThen, examSubjects, startSession, copyRates };
})(window);
