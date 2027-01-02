/* reports.js - every report is a card of its own: its filters, a picture where one helps, the list, Print and Excel. */
(function (g) {
  'use strict';
  const { h, btn, clear, beep, modal, title, show, avatar, icon } = g.UI;
  const { t, tv, money } = g.I18N;
  const DB = g.DB, U = g.U, Auth = g.Auth, C = g.Calc;
  const Sc = g.Screens, M = g.Modules;
  const { can, isBoss, role, shell, empty } = Sc;

  /* ---------- small helpers ---------- */
  const office = () => isBoss() || role() === 'staff';
  const moneyRole = () => office() && can('payments', 'r');
  const ownSections = () => M.sections().filter(s => s.teacher_id && s.teacher_id === Auth.user.staff_id);
  /* the office sees every class, a class teacher their own */
  const mySecs = () => (office() ? M.sections() : role() === 'teacher' ? ownSections() : []);
  const classTeacher = () => office() || (role() === 'teacher' && ownSections().length > 0);
  const secName = id => (id ? title('sections', DB.get('sections', id)) : '');
  const classOfSec = id => DB.get('classes', (DB.get('sections', id) || {}).class_id);
  const nameOf = (table, id) => (id && DB.get(table, id) ? title(table, DB.get(table, id)) : '');
  const day = d => (d ? g.I18N.date(d, true) : '');
  const num = v => Number(v) || 0;
  const pct = (part, whole) => (whole ? Math.round(part * 100 / whole) : 0);
  const byRoll = (a, b) => (num(a.roll_no) || 999) - (num(b.roll_no) || 999) || a.name.localeCompare(b.name);
  const inYear = (d, y) => !!d && d >= y.start_date && d <= y.end_date;
  const studentsOf = secId => M.studentsIn(secId).slice().sort(byRoll);
  const pickedStudents = f => (f.section ? studentsOf(f.section) : mySecs().flatMap(s => studentsOf(s.id)));
  /* a child's father (or mother or guardian) and the number to call */
  const parentOf = s => DB.get('guardians', s.father_id) || DB.get('guardians', s.guardian_id) || DB.get('guardians', s.mother_id) || {};
  const motherOf = s => DB.get('guardians', s.mother_id) || {};
  const callAt = s => parentOf(s).mobile || s.emergency_mobile || s.mobile || '';
  const monthsOfYear = y => {
    const first = String(y.start_date).slice(0, 7), last = [String(y.end_date).slice(0, 7), U.today().slice(0, 7)].sort()[0];
    const out = [];
    for (let m = first; m <= last && out.length < 24; ) {
      out.push(m);
      const [yy, mm] = m.split('-').map(Number);
      m = (mm === 12 ? yy + 1 : yy) + '-' + U.pad(mm === 12 ? 1 : mm + 1);
    }
    return out.reverse();
  };
  const daysIn = m => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();

  /* ---------- rings of one figure each, tappable ---------- */
  function ring(percent, label, sub, onclick) {
    const none = percent === null || percent === undefined;
    const level = none ? 'none' : percent >= 95 ? 'full' : percent >= 85 ? 'fair' : 'low';
    const dial = h('span', { class: 'dial' }, h('b', null, none ? '—' : percent + '%'));
    if (!none) dial.style.setProperty('--p', percent);
    return h(onclick ? 'button' : 'div', Object.assign({ class: 'ring ' + level, title: label + ': ' + (sub || '') }, onclick ? { type: 'button', onclick: () => { beep('click'); onclick(); } } : {}),
      dial, h('small', { dir: 'auto' }, label), sub ? h('small', { class: 'frac' }, sub) : null);
  }
  const ringGrid = cells => M.ringBox(cells);
  const nameList = (heading, list) => (list.length ? h('div', null, h('h3', null, heading), h('ul', { class: 'plainlist' }, list.map(x => h('li', null, x)))) : null);

  /* ---------- attendance ---------- */
  function attendanceRun(f) {
    const secs = mySecs();
    const byDay = f.mode !== 'month';
    const rows = DB.all('student_attendance').filter(r => (byDay ? r.date === f.day : r.date.startsWith(f.month)));
    const sectionOf = new Map(DB.all('students').map(s => [s.id, s.section_id]));
    const per = secs.map(s => {
      const list = rows.filter(r => sectionOf.get(r.student_id) === s.id);
      return { s, list, a: C.attendance(list), kids: studentsOf(s.id).length };
    }).filter(x => x.kids || x.a.total);
    const marked = per.filter(x => x.a.total), rest = per.filter(x => !x.a.total);
    const head = [t('class'), t('o_P'), t('o_A'), t('o_L'), t('o_H'), t('total'), '%'];
    const body = per.map(x => [secName(x.s.id), x.a.present, x.a.absent, x.a.leave, x.a.half, x.a.total ? x.a.total : t('notMarked'), x.a.total ? x.a.percent + '%' : '—']);
    const holiday = byDay && !rows.length ? M.holidayName(f.day) : '';
    if (holiday) return { top: h('p', { class: 'note center', id: 'holidayNote' }, '🏖️ ' + t('holidayToday') + ': ' + holiday), head, rows: [] };
    const present = marked.reduce((n, x) => n + x.a.present + x.a.half / 2, 0), total = marked.reduce((n, x) => n + x.a.total, 0);
    const line = h('p', { class: 'center repsum', id: 'attSum' }, h('b', null, t('markedClasses', { n: marked.length, of: per.length })),
      total ? ' · ' + (byDay ? t('presentOf', { n: Math.round(present * 10) / 10, of: total }) : pct(present, total) + '%') : '');
    const who = x => {
      const names = kind => x.list.filter(r => r.status === kind).map(r => (DB.get('students', r.student_id) || {}).name).filter(Boolean).sort();
      const perKid = () => studentsOf(x.s.id).map(s => { const a = C.attendance(x.list.filter(r => r.student_id === s.id)); return a.total ? s.name + ' · ' + a.percent + '% (' + (a.present + a.half / 2) + '/' + a.total + ')' : null; }).filter(Boolean);
      modal({ icon: '🙋', title: t('class') + ' ' + secName(x.s.id), body: h('div', { class: 'stack' },
        byDay ? [nameList('❌ ' + t('o_A'), names('A')), nameList('🌴 ' + t('o_L'), names('L')), nameList('🌓 ' + t('o_H'), names('H')), nameList('✅ ' + t('o_P'), names('P'))] : nameList('📅 ' + g.I18N.monthName(f.month), perKid())) });
    };
    const rings = ringGrid(marked.slice().sort((a, b) => a.a.percent - b.a.percent)
      .map(x => ring(x.a.percent, secName(x.s.id), byDay ? (x.a.present + x.a.half / 2) + '/' + x.a.total : null, () => who(x))));
    const chips = rest.length && byDay ? h('div', { class: 'stack' }, h('h3', null, '⏳ ' + t('notMarkedYet')), h('div', { class: 'chips' }, rest.map(x =>
      h('button', { type: 'button', class: 'pickchip', 'data-unmarked': x.s.id, onclick: () => { beep('click'); g.App.go('do-attendance'); } }, secName(x.s.id))))) : null;
    return { top: [line, marked.length ? rings : null, chips], head, rows: marked.length ? body : [] };
  }

  function registerRun(f) {
    const kids = f.section ? studentsOf(f.section) : [];
    const n = daysIn(f.month);
    const marks = new Map(DB.all('student_attendance').filter(r => r.date.startsWith(f.month)).map(r => [r.student_id + ' ' + Number(r.date.slice(8, 10)), r.status]));
    const days = Array.from({ length: n }, (x, i) => i + 1);
    const off = days.map(d => !!M.holidayName(f.month + '-' + U.pad(d)));
    const head = [t('rollNo'), t('name'), ...days.map(String), t('o_P'), t('o_A'), t('o_L'), t('o_H'), '%'];
    const rows = kids.map(s => {
      const line = days.map((d, i) => marks.get(s.id + ' ' + d) || (off[i] ? '–' : ''));
      const a = C.attendance(days.map(d => ({ status: marks.get(s.id + ' ' + d) })));
      return [s.roll_no || '', s.name, ...line, a.present, a.absent, a.leave, a.half, a.total ? a.percent : ''];
    });
    return { head, rows: rows.some(r => r.slice(2, 2 + n).some(v => v && v !== '–')) ? rows : [], small: true };
  }

  function lowRun(f) {
    const y = f.year;
    const by = new Map();
    for (const r of DB.all('student_attendance')) if (inYear(r.date, y)) { const list = by.get(r.student_id) || []; list.push(r); by.set(r.student_id, list); }
    const rows = pickedStudents(f).map(s => ({ s, a: C.attendance(by.get(s.id) || []) })).filter(x => x.a.total && x.a.percent < 75)
      .sort((a, b) => a.a.percent - b.a.percent)
      .map(x => [x.s.adm_no || '', x.s.name, secName(x.s.section_id), x.a.present + x.a.half / 2, x.a.total, x.a.percent + '%', parentOf(x.s).name || '', callAt(x.s)]);
    return { top: h('p', { class: 'note center' }, t('below75Note')), head: [t('admNo'), t('name'), t('class'), t('o_P'), t('total'), '%', t('parent'), t('mobile')], rows };
  }

  function staffAttRun(f) {
    const rows = DB.all('staff_attendance').filter(r => r.date.startsWith(f.month));
    const leaves = DB.live('leaves').filter(l => l.person === 'staff' && l.status === 'approved');
    const first = f.month + '-01', last = f.month + '-' + U.pad(daysIn(f.month));
    const leaveDays = id => leaves.filter(l => l.staff_id === id && l.from_date <= last && (l.to_date || l.from_date) >= first)
      .reduce((n, l) => { let d = l.from_date < first ? first : l.from_date; const end = (l.to_date || l.from_date) > last ? last : (l.to_date || l.from_date); while (d <= end) { n++; const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + 1); d = U.ymd(x); } return n; }, 0);
    const people = Sc.sortRows('staff', DB.live('staff').slice());
    return { head: [t('empCode'), t('name'), t('designation'), t('o_P'), t('o_A'), t('o_L'), t('o_H'), '%', t('leaveDays')], rows: people.map(p => {
      const a = C.attendance(rows.filter(r => r.staff_id === p.id));
      return [p.emp_code || '', p.name, nameOf('designations', p.designation_id), a.present, a.absent, a.leave, a.half, a.total ? a.percent + '%' : '—', leaveDays(p.id)];
    }).filter(r => r.slice(3, 7).some(Boolean) || r[8]) };
  }

  /* ---------- children ---------- */
  function strengthRun(f) {
    const secs = mySecs();
    const groups = secs.map(s => ({ label: secName(s.id), students: studentsOf(s.id) })).filter(x => x.students.length);
    const cats = g.SCHEMA.OPT ? g.SCHEMA.OPT.category : ['GEN', 'OBC', 'SC', 'ST', 'EWS'];
    const line = (label, list) => [label, list.filter(s => s.gender === 'female').length, list.filter(s => s.gender === 'male').length, list.filter(s => !['female', 'male'].includes(s.gender)).length, list.length,
      list.filter(s => s.rte === true || s.rte === 'yes').length, list.filter(s => s.cwsn).length, ...cats.map(c => list.filter(s => s.category === c).length)];
    const everyone = groups.flatMap(x => x.students);
    return { top: groups.length ? M.strength(groups) : null,
      head: [t('class'), t('girls'), t('boys'), t('o_other'), t('total'), 'RTE', 'CWSN', ...cats],
      rows: groups.length ? groups.map(x => line(x.label, x.students)).concat([line(t('total'), everyone)]) : [], small: true };
  }

  const everyStudent = f => DB.all('students').filter(s => s.approval !== 'pending' && (!f.section || s.section_id === f.section) && (s.active !== false || s.leave_date || s.alumni))
    .sort((a, b) => String(a.adm_no || '').localeCompare(String(b.adm_no || ''), undefined, { numeric: true }));

  function admissionsRun(f) {
    const y = f.year;
    const list = everyStudent(f).filter(s => !f.mode || f.mode === 'all' || (f.mode === 'new' ? inYear(s.join_date, y) : inYear(s.leave_date, y)));
    return { head: [t('admNo'), t('joinDate'), t('name'), t('class'), t('dob'), t('father'), t('mobile'), t('leaveDate'), t('reason')],
      rows: list.map(s => [s.adm_no || '', day(s.join_date), s.name, secName(s.section_id), day(s.dob), parentOf(s).name || '', callAt(s), day(s.leave_date), s.leave_reason ? tv(s.leave_reason) : '']), small: true };
  }

  function udiseRun(f) {
    const list = pickedStudents(f);
    const yes = v => (v === true || v === 'yes' ? '✔' : '');
    const opt = v => (v ? tv(t('o_' + v)) : '');
    return { head: ['PEN', 'APAAR', t('name'), t('class'), t('gender'), t('dob'), t('mother'), t('father'), t('category'), t('religion'), t('motherTongue'), t('aadhaarLast4'), t('mobile'), t('address'), 'RTE', 'BPL', 'CWSN'],
      rows: list.map(s => [s.pen || '', s.apaar || '', s.name, secName(s.section_id), opt(s.gender), day(s.dob), motherOf(s).name || '', (DB.get('guardians', s.father_id) || {}).name || '', s.category || '', opt(s.religion), s.mother_tongue || '', s.aadhaar4 || '', callAt(s), s.address || '', yes(s.rte), yes(s.bpl), opt(s.cwsn)]),
      note: t('udiseNote'), small: true };
  }

  const boardClasses = () => DB.all('classes').filter(c => /^(9|10|11|12|IX|X|XI|XII)\b/i.test(String(c.name).trim())).map(c => c.id);
  function boardRun(f) {
    const ids = new Set(boardClasses());
    const list = M.sections().filter(s => ids.has(s.class_id) && (!f.section || s.id === f.section)).flatMap(s => studentsOf(s.id));
    return { head: [g.UI.fieldLabel({ n: 'board_reg_no', l: 'boardRegNo' }), g.UI.fieldLabel({ n: 'board_roll_no', l: 'boardRollNo' }), t('name'), t('class'), t('father'), t('mother'), t('dob'), t('gender'), t('category')],
      rows: list.map(s => [s.board_reg_no || '', s.board_roll_no || '', s.name, secName(s.section_id), (DB.get('guardians', s.father_id) || {}).name || '', motherOf(s).name || '', day(s.dob), s.gender ? t('o_' + s.gender) : '', s.category || '']), small: true };
  }

  /* ---------- money ---------- */
  const paid = () => DB.all('payments').filter(C.counted);
  const MODES = ['cash', 'upi', 'bank', 'cheque'];
  function collectionRun(f) {
    const all = paid().filter(p => inYear(p.date, f.year));
    const months = monthsOfYear(f.year).slice().reverse().slice(-12);
    const chart = all.length ? M.columns(months.map(m => ({ month: m, value: all.filter(p => String(p.date).startsWith(m)).reduce((n, p) => n + num(p.amount), 0) })), U.today().slice(0, 7)) : null;
    if (chart) chart.classList.add('year');
    const list = all.filter(p => String(p.date).startsWith(f.month));
    const dates = [...new Set(list.map(p => p.date))].sort();
    const modes = MODES.filter(m => list.some(p => p.mode === m));
    const other = list.some(p => !MODES.includes(p.mode));
    const sum = xs => xs.reduce((n, p) => n + num(p.amount), 0);
    const line = (label, xs) => [label, xs.length, ...modes.map(m => money(sum(xs.filter(p => p.mode === m)))), ...(other ? [money(sum(xs.filter(p => !MODES.includes(p.mode))))] : []), money(sum(xs))];
    const total = h('p', { class: 'center repsum' }, h('b', null, g.I18N.monthName(f.month) + ': ' + money(sum(list))), ' · ' + t('receipts') + ' ' + list.length);
    return { top: [chart, total], head: [t('date'), t('receipts'), ...modes.map(m => t('o_' + m)), ...(other ? [t('o_other')] : []), t('total')],
      rows: dates.length ? dates.map(d => line(day(d), list.filter(p => p.date === d))).concat([line(t('total'), list)]) : [] };
  }

  function headsRun(f) {
    const list = paid().filter(p => inYear(p.date, f.year));
    const secs = new Map(DB.all('students').map(s => [s.id, s.section_id]));
    const parts = p => {
      const out = [];
      const it = p.items && typeof p.items === 'object' ? p.items : null;
      if (it) {
        for (const [k, v] of Object.entries(it.h || {})) out.push([k, num(v)]);
        for (const o of it.o || []) out.push(['other', num(o[1])]);
        if (it.t) out.push(['bus', num(it.t)]);
        if (it.l) out.push(['late', num(it.l)]);
        if (it.b) out.push(['lib', num(it.b)]);
        const known = out.reduce((n, x) => n + x[1], 0);
        if (num(p.amount) > known + 0.005) out.push(['advance', num(p.amount) - known]);
      } else out.push([p.fee_head_id || 'other', num(p.amount)]);
      return out;
    };
    const byClass = new Map(), heads = new Map();
    for (const p of list) {
      const cls = classOfSec(secs.get(p.student_id));
      const key = cls ? cls.id : '';
      const row = byClass.get(key) || new Map();
      for (const [k, v] of parts(p)) { row.set(k, (row.get(k) || 0) + v); heads.set(k, (heads.get(k) || 0) + v); }
      byClass.set(key, row);
    }
    const label = k => (k === 'bus' ? t('busFee') : k === 'late' ? t('lateFee') : k === 'lib' ? t('libraryFine') : k === 'advance' ? t('advanceMoney') : k === 'other' ? t('o_other') : tv((DB.get('fee_heads', k) || {}).name || t('o_other')));
    const keys = [...heads.keys()].sort((a, b) => heads.get(b) - heads.get(a));
    const classes = [...byClass.keys()].sort((a, b) => num((DB.get('classes', a) || {}).order_no) - num((DB.get('classes', b) || {}).order_no));
    const total = m => [...m.values()].reduce((n, v) => n + v, 0);
    const rows = classes.map(c => [(DB.get('classes', c) || {}).name || '—', ...keys.map(k => money(byClass.get(c).get(k) || 0)), money(total(byClass.get(c)))]);
    if (rows.length) rows.push([t('total'), ...keys.map(k => money(heads.get(k))), money(total(heads))]);
    return { head: [t('class'), ...keys.map(label), t('total')], rows, small: keys.length > 5 };
  }

  function duesRun(f) {
    const due = M.billed().filter(s => !f.section || s.section_id === f.section).map(s => ({ s, l: M.ledgerOf(s) })).filter(x => x.l.balance > 0).sort((a, b) => b.l.balance - a.l.balance);
    const total = due.reduce((n, x) => n + x.l.balance, 0);
    return { top: due.length ? [h('p', { class: 'center repsum', id: 'dueTotal' }, h('b', null, money(total)), ' · ' + due.length + ' ' + t('students')), M.dueCards(due.slice(0, 5)),
      h('div', { class: 'actions' }, btn('🖨️', t('printList'), () => g.Print.dues(), 'soft'))] : null,
      head: [t('admNo'), t('name'), t('class'), t('parent'), t('mobile'), t('totalFee'), t('paid'), t('balance')],
      rows: due.map(x => [x.s.adm_no || '', x.s.name, secName(x.s.section_id), parentOf(x.s).name || '', callAt(x.s), money(x.l.due), money(x.l.paid), money(x.l.balance)]), none: t('noDues') };
  }

  function concessionsRun(f) {
    const who = id => { const s = DB.get('students', id) || {}; return [s.name || '', secName(s.section_id)]; };
    const status = x => t('o_' + (x.status || 'approved'));
    if (f.mode === 'refunds') {
      const list = DB.live('refunds').filter(r => inYear(r.date, f.year)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return { head: [t('date'), t('receiptNo'), t('name'), t('class'), t('amount'), t('mode'), t('reason'), t('status')],
        rows: list.map(r => [day(r.date), r.receipt_no || '', ...who(r.student_id), money(r.amount), r.mode ? t('o_' + r.mode) : '', r.reason || '', status(r)]) };
    }
    const list = DB.live('concessions').filter(c => !c.session_id || c.session_id === f.year.id);
    return { head: [t('name'), t('class'), t('concCategory'), t('amount'), t('month'), t('reason'), t('status')],
      rows: list.map(c => [...who(c.student_id), c.category ? t('o_' + c.category) : '', c.pct ? c.pct + '%' : money(c.amount), c.from_month ? g.I18N.monthName(c.from_month) : '', c.reason || '', status(c)]) };
  }

  function chequesRun(f) {
    const list = DB.all('payments').filter(p => !p.cancelled && (p.status === 'pending' || p.status === 'rejected') && inYear(p.date, f.year))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return { head: [t('date'), t('receiptNo'), t('name'), t('class'), t('mode'), t('txnId'), t('bankName'), t('amount'), t('status'), t('reason')],
      rows: list.map(p => { const s = DB.get('students', p.student_id) || {}; return [day(p.date), p.receipt_no || '', s.name || '', secName(s.section_id), t('o_' + p.mode), p.txn_id || '', p.bank || '', money(p.amount), t('o_' + p.status), p.reject_reason || '']; }) };
  }

  function expensesRun(f) {
    const list = DB.all('expenses').filter(x => x.active !== false && String(x.date).startsWith(f.month)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const all = Sc.sortRows('expense_heads', DB.all('expense_heads').slice());
    const hue = DB.all('expense_heads').slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(e => e.id);
    let heads = all.map(e => ({ at: hue.indexOf(e.id), label: tv(e.name), value: list.filter(x => x.expense_head_id === e.id).reduce((n, x) => n + num(x.amount), 0) })).filter(x => x.value > 0);
    /* a kind of spending keeps its own colour; past eight kinds, the smallest are added up */
    if (heads.length > 8) {
      heads.sort((a, b) => b.value - a.value);
      const rest = heads.splice(7);
      heads.push({ label: t('o_other'), value: rest.reduce((n, x) => n + x.value, 0), colour: 'var(--mut)' });
    }
    heads.forEach((x, k) => { x.colour = x.colour || 'var(--s' + ((all.length > 8 ? k : x.at) + 1) + ')'; });
    const sum = list.reduce((n, x) => n + num(x.amount), 0);
    return { top: heads.length ? [h('p', { class: 'center repsum' }, h('b', null, g.I18N.monthName(f.month) + ': ' + money(sum))), M.donut(heads)] : null,
      head: [t('date'), t('type'), t('paidTo'), t('amount'), t('mode'), t('txnId'), t('note')],
      rows: list.map(x => [day(x.date), nameOf('expense_heads', x.expense_head_id), x.paid_to || '', money(x.amount), x.mode ? t('o_' + x.mode) : '', x.txn_id || '', x.note || '']) };
  }

  function salaryRun(f) {
    const list = DB.all('salaries').filter(x => !x.cancelled && String(x.month).startsWith(f.month));
    const heads = ['basic', 'da', 'hra', 'allowance', 'pf', 'esi', 'ptax', 'tds', 'advance', 'lop', 'net'];
    const sum = k => list.reduce((n, x) => n + num(x[k]), 0);
    const rows = list.map(x => { const p = DB.get('staff', x.staff_id) || {}; return [p.emp_code || '', p.name || '', nameOf('designations', p.designation_id), ...heads.map(k => money(x[k] || 0)), day(x.paid_date), x.mode ? t('o_' + x.mode) : '', x.txn_id || '']; })
      .sort((a, b) => a[1].localeCompare(b[1]));
    if (rows.length) rows.push(['', t('total'), '', ...heads.map(k => money(sum(k))), '', '', '']);
    const extra = rows.length ? h('p', { class: 'center repsum' }, t('schoolPays') + ': PF ' + money(sum('er_pf')) + ' · ESI ' + money(sum('er_esi'))) : null;
    return { top: extra, head: [t('empCode'), t('name'), t('designation'), t('basic'), t('da'), t('hra'), t('allowance'), 'PF', 'ESI', t('ptax'), 'TDS', t('advance'), t('lop'), t('net'), t('paidDate'), t('mode'), t('txnId')], rows, small: true };
  }

  function incomeRun(f) {
    const months = monthsOfYear(f.year).slice().reverse();
    const sumOf = (list, k) => list.reduce((n, x) => n + num(x[k]), 0);
    const pays = paid(), spent = DB.all('expenses').filter(x => x.active !== false), sal = DB.all('salaries').filter(x => !x.cancelled && x.paid_date);
    const refunds = DB.all('refunds').filter(r => r.active !== false && r.status === 'approved');
    const line = m => {
      const inn = sumOf(pays.filter(p => String(p.date).startsWith(m)), 'amount') - sumOf(refunds.filter(r => String(r.date).startsWith(m)), 'amount');
      const out = sumOf(spent.filter(x => String(x.date).startsWith(m)), 'amount'), pay = sumOf(sal.filter(x => String(x.paid_date).startsWith(m)), 'net');
      return [m, inn, out, pay, inn - out - pay];
    };
    const data = months.map(line).filter(r => r[1] || r[2] || r[3]);
    const rows = data.map(r => [g.I18N.monthName(r[0]), money(r[1]), money(r[2]), money(r[3]), money(r[4])]);
    if (rows.length) rows.push([t('total'), ...[1, 2, 3, 4].map(k => money(data.reduce((n, r) => n + r[k], 0)))]);
    return { head: [t('month'), t('feesReceived'), t('expenses'), t('salaries'), t('balance')], rows };
  }

  /* ---------- exams ---------- */
  const PASS = 33;
  const examPick = f => (f.exam === 'year' ? M.markedExams(f.year.id).map(e => e.id) : [f.exam]);
  function marksOfClass(f, secs) {
    const exams = new Set(examPick(f));
    const inSecs = new Set(secs.map(s => s.id));
    const sectionThen = s => M.sectionThen(s, f.year.id);
    const by = new Map();
    for (const m of DB.all('marks')) {
      if (m.session_id !== f.year.id || !exams.has(m.exam_type_id) || m.active === false) continue;
      const s = DB.get('students', m.student_id);
      if (!s || !inSecs.has(sectionThen(s))) continue;
      const list = by.get(s.id) || [];
      list.push(m);
      by.set(s.id, list);
    }
    return by;
  }
  /* equal percent, equal place */
  function ranked(list) {
    const out = list.sort((a, b) => b.r.percent - a.r.percent || a.s.name.localeCompare(b.s.name));
    out.forEach((x, i) => { x.rank = i && out[i - 1].r.percent === x.r.percent ? out[i - 1].rank : i + 1; });
    return out;
  }
  const resultsOf = (f, secs) => {
    const grades = DB.all('grades');
    const share = C.shares(DB.all('exam_types'));
    return ranked([...marksOfClass(f, secs)].map(([id, list]) => ({ s: DB.get('students', id), list, r: C.result(f.exam === 'year' ? C.yearMarks(list, share) : list, grades) })).filter(x => x.r.max));
  };

  function tabulationRun(f) {
    if (!f.section || !f.exam) return { head: [], rows: [], none: t('noMarksYet') };
    const secs = [DB.get('sections', f.section)];
    const list = resultsOf(f, secs);
    const subjects = M.examSubjects(f.section, f.year.id, f.exam === 'year' ? undefined : f.exam);
    const rank = new Map(list.map(x => [x.s.id, x]));
    const cell = (x, sub) => {
      const ms = x.list.filter(m => m.subject_id === sub.id);
      if (!ms.length) return '';
      if (ms.every(m => m.absent)) return t('absentShort');
      return ms.reduce((n, m) => n + num(m.score), 0);
    };
    const rows = [...rank.values()].sort((a, b) => byRoll(a.s, b.s)).map(x => [x.s.roll_no || '', x.s.name, ...subjects.map(s => cell(x, s)), x.r.got, x.r.max, x.r.percent + '%', x.r.grade, x.rank]);
    return { head: [t('rollNo'), t('name'), ...subjects.map(s => tv(s.name)), t('total'), t('maxMarks'), '%', t('grade'), t('rank')], rows, small: true, none: t('noMarksYet') };
  }

  /* what may be chosen for toppers: one section or the whole class */
  const topperPlaces = () => {
    const secs = mySecs();
    const classes = [...new Set(secs.map(s => s.class_id))].map(id => DB.get('classes', id)).filter(Boolean).sort((a, b) => num(a.order_no) - num(b.order_no));
    return [
      ...(office() ? [['', t('wholeSchool')]] : []),
      ...classes.filter(c => secs.filter(s => s.class_id === c.id).length > 1).map(c => ['c:' + c.id, t('class') + ' ' + c.name + ' · ' + t('allSections')]),
      ...secs.map(s => [s.id, t('class') + ' ' + secName(s.id)])
    ];
  };
  function toppersRun(f) {
    if (!f.exam) return { head: [], rows: [], none: t('noMarksYet') };
    const secs = mySecs().filter(s => !f.place || s.id === f.place || (f.place.startsWith('c:') && s.class_id === f.place.slice(2)));
    const list = resultsOf(f, secs);
    const top = list.slice(0, 5);
    return { top: top.length ? M.podium(top) : null, head: [t('rank'), t('name'), t('class'), t('total'), '%', t('grade')],
      rows: list.filter(x => x.rank <= 10).map(x => [x.rank, x.s.name, secName(M.sectionThen(x.s, f.year.id)), x.r.got + ' / ' + x.r.max, x.r.percent + '%', x.r.grade]), none: t('noMarksYet') };
  }

  function passRun(f) {
    if (!f.section || !f.exam) return { head: [], rows: [], none: t('noMarksYet') };
    const by = marksOfClass(f, [DB.get('sections', f.section)]);
    const all = [...by.values()].flat();
    const subjects = M.examSubjects(f.section, f.year.id, f.exam === 'year' ? undefined : f.exam);
    const passed = m => !m.absent && num(m.score) * 100 >= PASS * num(m.max_marks);
    const rows = subjects.map(sub => {
      const ms = all.filter(m => m.subject_id === sub.id && !m.absent);
      if (!ms.length) return null;
      const ok = ms.filter(passed).length;
      const avg = Math.round(ms.reduce((n, m) => n + num(m.score) * 100 / num(m.max_marks), 0) / ms.length);
      const best = Math.max(...ms.map(m => Math.round(num(m.score) * 100 / num(m.max_marks))));
      return [tv(sub.name), ms.length, ok, ms.length - ok, pct(ok, ms.length) + '%', avg + '%', best + '%'];
    }).filter(Boolean);
    const whole = [...by.values()].filter(list => list.every(m => passed(m))).length;
    const ringsOf = rows.length ? ringGrid(rows.map(r => ring(Number(String(r[4]).replace('%', '')), r[0], r[2] + '/' + r[1]))) : null;
    return { top: rows.length ? [h('p', { class: 'center repsum' }, h('b', null, t('passedAll', { n: whole, of: by.size }))), ringsOf] : null,
      head: [t('subject'), t('appeared'), t('passed'), t('failed'), t('passPercent'), t('average'), t('highest')], rows, note: t('passNote', { n: PASS }), none: t('noMarksYet') };
  }

  /* ---------- other records ---------- */
  function certificatesRun(f) {
    const list = DB.live('certificates').filter(c => inYear(c.date, f.year)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return { head: [t('date'), t('certNo'), t('type'), t('name'), t('class'), t('reason')],
      rows: list.map(c => { const s = DB.get('students', c.student_id) || {}; return [day(c.date), c.number || '', t('o_' + c.kind), s.name || '', secName(s.section_id), c.reason || '']; }) };
  }

  function busRun(f) {
    const routes = DB.live('routes').filter(r => !f.route || r.id === f.route).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const rows = [];
    for (const r of routes) {
      const v = DB.get('vehicles', r.vehicle_id) || {};
      for (const s of Sc.sortRows('students', DB.live('students').filter(x => x.route_id === r.id))) rows.push([r.name, v.number || '', v.driver || '', s.name, secName(s.section_id), parentOf(s).name || '', callAt(s), s.address || '']);
    }
    return { head: [t('route'), t('vehicleNo'), t('driver'), t('name'), t('class'), t('parent'), t('mobile'), t('address')], rows, small: true };
  }

  function libraryRun(f) {
    const today = U.today();
    const list = DB.live('issues').filter(x => (f.mode === 'late' ? !x.return_date && x.due_date < today : f.mode === 'out' || !f.mode ? !x.return_date : inYear(x.issue_date, f.year)))
      .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
    const lateDays = x => { const end = x.return_date || today; return x.due_date && end > x.due_date ? Math.round((new Date(end + 'T00:00') - new Date(x.due_date + 'T00:00')) / 864e5) : 0; };
    return { head: [t('book'), t('name'), t('class'), t('issueDate'), t('dueDate'), t('returnDate'), t('lateDays'), t('bookCondition'), t('fine'), t('waivedAmount')],
      rows: list.map(x => { const s = (x.student_id ? DB.get('students', x.student_id) : DB.get('staff', x.staff_id)) || {}; return [(DB.get('books', x.book_id) || {}).title || '', s.name || '', x.student_id ? secName(s.section_id) : t('staff'), day(x.issue_date), day(x.due_date), day(x.return_date), lateDays(x) || '', x.condition ? t('o_' + x.condition) : '', x.fine ? money(x.fine) : '', Number(x.waived) ? money(x.waived) : '']; }) };
  }

  function hostelRun() {
    const rooms = DB.live('rooms').slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const rows = [];
    for (const room of rooms) for (const a of M.inRoom(room.id)) { const s = DB.get('students', a.student_id); if (s) rows.push([room.name, t('o_' + room.kind), s.name, secName(s.section_id), day(a.from_date), parentOf(s).name || '', callAt(s)]); }
    const free = rooms.reduce((n, r) => n + M.freeBeds(r), 0);
    return { top: rooms.length ? h('p', { class: 'center repsum' }, t('freeBeds') + ': ' + free) : null, head: [t('room'), t('type'), t('name'), t('class'), t('from'), t('parent'), t('mobile')], rows };
  }

  function stockRun() {
    const list = Sc.sortRows('items', DB.live('items').slice());
    return { head: [t('name'), t('qty'), t('unit'), t('minQty'), t('status')],
      rows: list.map(i => [i.name, i.qty, i.unit || '', i.min_qty ?? '', num(i.qty) <= 0 ? t('outOfStock') : num(i.qty) <= num(i.min_qty) ? t('lowStock') : '✔']) };
  }

  function enquiryRun(f) {
    const list = DB.live('enquiries').filter(e => inYear(e.date, f.year));
    const classes = Sc.sortRows('classes', DB.all('classes').slice());
    const line = (label, xs) => [label, xs.length, xs.filter(e => e.status === 'followup').length, xs.filter(e => e.status === 'admitted').length, xs.filter(e => e.status === 'closed').length, pct(xs.filter(e => e.status === 'admitted').length, xs.length) + '%'];
    const rows = classes.map(c => [c, list.filter(e => e.class_id === c.id)]).filter(x => x[1].length).map(([c, xs]) => line(t('class') + ' ' + c.name, xs));
    if (rows.length) rows.push(line(t('total'), list));
    return { head: [t('class'), t('enquiries'), t('o_followup'), t('o_admitted'), t('o_closed'), '%'], rows };
  }

  /* ---------- every report, who may open it and what it can be narrowed by ---------- */
  const R = (key, ic, label, group, show, filters, run, opt) => Object.assign({ key, ic, label, group, show, filters, run }, opt);
  const LIST = [
    R('attendance', '🙋', 'repAttendance', 'g_study', () => can('student_attendance', 'r') && classTeacher(), ['attMode', 'dayOrMonth'], attendanceRun, { data: 'student_attendance' }),
    R('register', '🗒️', 'repRegister', 'g_study', () => can('student_attendance', 'r') && classTeacher(), ['section', 'month'], registerRun, { data: 'student_attendance' }),
    R('low75', '⚠️', 'repLow', 'g_study', () => can('student_attendance', 'r') && classTeacher(), ['year', 'anySection'], lowRun),
    R('staffatt', '🕘', 'repStaffAtt', 'g_study', () => isBoss() && can('staff_attendance', 'r'), ['month'], staffAttRun, { data: 'staff_attendance' }),
    R('toppers', '🏆', 'toppers', 'g_study', () => can('marks', 'r') && classTeacher(), ['year', 'place', 'exam'], toppersRun),
    R('tabulation', '📋', 'repTabulation', 'g_study', () => can('marks', 'r') && classTeacher(), ['year', 'section', 'exam'], tabulationRun),
    R('pass', '✅', 'repPass', 'g_study', () => can('marks', 'r') && classTeacher(), ['year', 'section', 'exam'], passRun),
    R('strength', '🧒', 'classStrength', 'g_people', () => office() || classTeacher(), [], strengthRun),
    R('admissions', '📚', 'repAdmissions', 'g_people', () => office(), ['year', 'joinMode', 'anySection'], admissionsRun),
    R('udise', '🏛️', 'repUdise', 'g_people', () => office(), ['anySection'], udiseRun),
    R('board', '🎓', 'repBoard', 'g_people', () => office() && boardClasses().length > 0, ['boardSection'], boardRun),
    R('collection', '💰', 'collection', 'g_money', () => moneyRole(), ['year', 'month'], collectionRun, { data: 'payments' }),
    R('feeheads', '🧾', 'repHeads', 'g_money', () => moneyRole(), ['year'], headsRun),
    R('dues', '📌', 'dueList', 'g_money', () => moneyRole() && !DB.pastYear(), ['anySection'], duesRun),
    R('concessions', '🎁', 'repConcessions', 'g_money', () => moneyRole() && can('concessions', 'r'), ['year', 'concMode'], concessionsRun),
    R('cheques', '🏦', 'repCheques', 'g_money', () => moneyRole(), ['year'], chequesRun),
    R('expenses', '💸', 'expenses', 'g_money', () => office() && can('expenses', 'r'), ['year', 'month'], expensesRun, { data: 'expenses' }),
    R('salary', '💵', 'repSalary', 'g_money', () => isBoss() && can('salaries', 'r'), ['year', 'month'], salaryRun, { data: 'salaries' }),
    R('income', '⚖️', 'repIncome', 'g_money', () => isBoss() && can('expenses', 'r'), ['year'], incomeRun),
    R('certificates', '📜', 'repCerts', 'g_office', () => office() && can('certificates', 'r'), ['year'], certificatesRun),
    R('enquiry', '📞', 'repEnquiry', 'g_office', () => office() && can('enquiries', 'r'), ['year'], enquiryRun),
    R('bus', '🚌', 'repBus', 'g_services', () => office() && can('routes', 'r') && DB.live('routes').length > 0, ['route'], busRun),
    R('library', '📖', 'repLibrary', 'g_services', () => office() && can('issues', 'r'), ['year', 'libMode'], libraryRun),
    R('hostel', '🛏️', 'repHostel', 'g_services', () => office() && can('allocations', 'r') && DB.live('rooms').length > 0, [], hostelRun),
    R('stock', '📦', 'repStock', 'g_services', () => office() && can('items', 'r') && DB.live('items').length > 0, [], stockRun)
  ];

  /* ---------- the filters ---------- */
  function filtersOf(rep, f, draw) {
    const out = [];
    const chips = (id, value, options, set) => h('div', { class: 'chips', id }, options.map(([v, label]) => h('button', { type: 'button', class: 'pickchip' + (value === v ? ' on' : ''), 'data-pick': v,
      'aria-pressed': String(value === v), onclick: () => { beep('click'); set(v); draw(); } }, label)));
    const pick = (id, label, options, value, set) => M.picker(id, label, options, value, v => { set(v); draw(); });
    const secs = mySecs();
    for (const kind of rep.filters) {
      if (kind === 'year' && M.years().length > 1) out.push(M.yearPicker('repYear', f.year.id, v => { f.year = M.years().find(y => y.id === v); f.month = null; f.exam = null; draw(); }));
      if (kind === 'attMode') out.push(chips('repMode', f.mode, [['day', '📅 ' + t('today')], ['month', '🗓️ ' + t('month')]], v => { f.mode = v; }));
      if (kind === 'dayOrMonth' && f.mode === 'day') {
        const input = h('input', { type: 'date', id: 'repDay', value: f.day, max: U.today(), onchange: e => { f.day = e.target.value || U.today(); draw(); } });
        out.push(h('label', { class: 'pick' }, h('span', null, t('date')), input));
      }
      if (kind === 'month' || (kind === 'dayOrMonth' && f.mode === 'month')) out.push(pick('repMonth', t('month'), monthsOfYear(f.year).map(m => [m, g.I18N.monthName(m)]), f.month, v => { f.month = v; }));
      if (kind === 'section') out.push(M.sectionPicker(f.section, v => { f.section = v; f.exam = null; draw(); }, 'repSec', secs));
      if (kind === 'anySection') out.push(pick('repSec', t('class'), [['', t('allClasses')], ...secs.map(s => [s.id, secName(s.id)])], f.section, v => { f.section = v; }));
      if (kind === 'boardSection') { const ids = new Set(boardClasses()); out.push(pick('repSec', t('class'), [['', t('allClasses')], ...M.sections().filter(s => ids.has(s.class_id)).map(s => [s.id, secName(s.id)])], f.section, v => { f.section = v; })); }
      if (kind === 'place') out.push(pick('repPlace', t('class'), topperPlaces(), f.place, v => { f.place = v; }));
      if (kind === 'exam') {
        const exams = M.markedExams(f.year.id);
        if (exams.length) out.push(pick('repExam', t('exam'), [...exams.map(e => [e.id, tv(e.name)]), ['year', t('wholeYear')]], f.exam, v => { f.exam = v; }));
      }
      if (kind === 'route') out.push(pick('repRoute', t('route'), [['', t('all')], ...DB.live('routes').map(r => [r.id, r.name])], f.route, v => { f.route = v; }));
      if (kind === 'joinMode') out.push(chips('repMode', f.mode, [['all', t('all')], ['new', '🆕 ' + t('newAdmissions')], ['left', '🚪 ' + t('leftTab')]], v => { f.mode = v; }));
      if (kind === 'concMode') out.push(chips('repMode', f.mode, [['concessions', '🎁 ' + t('concessions')], ['refunds', '↩️ ' + t('refunds')]], v => { f.mode = v; }));
      if (kind === 'libMode') out.push(chips('repMode', f.mode, [['out', t('booksOut')], ['late', '⏰ ' + t('late')], ['all', t('all')]], v => { f.mode = v; }));
    }
    return out;
  }

  function defaults(rep, f) {
    const secs = rep.filters.includes('boardSection') ? [] : mySecs();
    const months = monthsOfYear(f.year);
    if (f.month === undefined || f.month === null || !months.includes(f.month)) {
      /* a report opens on the latest month that has something in it */
      const found = rep.data && DB.all(rep.data).map(r => String(r[rep.data === 'salaries' ? 'month' : 'date'] || '').slice(0, 7)).filter(m => months.includes(m)).sort().pop();
      f.month = found || (months.includes(U.today().slice(0, 7)) ? U.today().slice(0, 7) : months[0] || U.today().slice(0, 7));
    }
    if (f.section === undefined) f.section = rep.filters.includes('section') ? ((ownSections()[0] || secs[0] || {}).id || '') : '';
    if (f.place === undefined) f.place = office() ? '' : (ownSections()[0] || {}).id || '';
    const exams = M.markedExams(f.year.id);
    if (!f.exam || (f.exam !== 'year' && !exams.some(e => e.id === f.exam))) f.exam = exams.length ? exams[exams.length - 1].id : null;
    if (f.day === undefined) f.day = U.today();
    if (f.mode === undefined) f.mode = rep.filters.includes('attMode') ? 'day' : rep.filters.includes('concMode') ? 'concessions' : rep.filters.includes('libMode') ? 'out' : 'all';
    if (f.route === undefined) f.route = '';
  }

  /* what the printed page and the file are called */
  function heading(rep, f) {
    const parts = [t(rep.label)];
    const has = k => rep.filters.includes(k);
    if ((has('section') || has('anySection') || has('boardSection')) && f.section) parts.push(t('class') + ' ' + secName(f.section));
    if (has('place') && f.place) parts.push(topperPlaces().find(x => x[0] === f.place)[1]);
    if (has('attMode')) parts.push(f.mode === 'day' ? day(f.day) : g.I18N.monthName(f.month));
    if (has('month')) parts.push(g.I18N.monthName(f.month));
    if (has('exam') && f.exam) parts.push(f.exam === 'year' ? t('wholeYear') : tv((DB.get('exam_types', f.exam) || {}).name));
    if (has('year') && !has('month') && f.year.name) parts.push(f.year.name);
    return parts.join(' · ');
  }

  function tableView(out) {
    const STEP = 60;
    const wrap = h('div', { class: 'tablewrap' + (out.small ? ' small' : ''), tabindex: '0' });
    /* phone numbers stay covered on the screen until asked for; the printed and saved copies carry them whole */
    const hidden = out.head.map((x, i) => (x === t('mobile') ? i : -1)).filter(i => i >= 0);
    let shown = STEP, open = false;
    const more = btn('⬇️', t('showMore'), () => { shown += STEP * 2; paint(); }, 'soft wide');
    const eye = hidden.length ? btn(null, '', () => { open = !open; paint(); }, 'soft', { id: 'repEye' }) : null;
    const paint = () => {
      const rows = out.rows.slice(0, shown);
      clear(wrap).append(g.Print.table(out.head, open || !hidden.length ? rows : rows.map(r => r.map((c, i) => (hidden.includes(i) && c ? g.UI.maskMobile(c) : c)))));
      more.hidden = shown >= out.rows.length;
      if (eye) { clear(eye).append(h('span', { class: 'ic', 'aria-hidden': 'true' }, open ? '🐵' : '🙈'), h('span', null, t(open ? 'hideNumbers' : 'showNumbers'))); eye.setAttribute('aria-pressed', String(open)); }
    };
    paint();
    return h('div', { class: 'stack' }, eye ? h('div', { class: 'actions start' }, eye) : null, wrap, more);
  }

  function reportPage(root, rep) {
    const f = { year: DB.year() || { id: undefined, start_date: '0000-01-01', end_date: '9999-12-31', name: '' } };
    const tools = h('div', { class: 'tools reptools' }), box = h('div', { class: 'stack' });
    const draw = () => {
      defaults(rep, f);
      clear(tools).append(...filtersOf(rep, f, draw));
      const out = rep.run(f);
      clear(box).append(...[out.top].flat().filter(Boolean));
      if (!out.rows.length) { if (!out.top || !rep.filters.includes('attMode')) box.append(empty(out.none || t('nothingYet'))); return; }
      if (out.note) box.append(h('p', { class: 'note center' }, out.note));
      box.append(tableView(out), h('div', { class: 'actions' },
        btn('🖨️', t('print'), () => g.Print.sheet(heading(rep, f), h('div', { class: out.small ? 'printsmall' : '' }, g.Print.table(out.head, out.rows)), { sign: false }), 'soft', { id: 'repPrint' }),
        btn('📤', t('exportCsv'), () => g.Print.csvRows(rep.key, out.head, out.rows), 'soft', { id: 'repExcel' })));
    };
    shell(root, { title: t(rep.label), icon: rep.ic, body: h('div', { class: 'stack' }, tools, box) });
    draw();
  }

  /* the front page: one card for each report, kept in groups */
  function hub(root) {
    const GROUPS = [['g_study', '📖'], ['g_people', '👥'], ['g_money', '💰'], ['g_office', '🏢'], ['g_services', '🚌']];
    const mine = LIST.filter(r => r.show());
    const body = h('div', { class: 'stack' }, GROUPS.map(([key, ic]) => {
      const list = mine.filter(r => r.group === key);
      if (!list.length) return null;
      return h('section', { class: 'stack' }, h('h3', null, ic + ' ' + t(key)), h('div', { class: 'tiles menu' + (list.length <= 4 ? ' few' : '') }, list.map(r =>
        h('button', { type: 'button', class: 'tile', 'data-go': 'do-reports-' + r.key, onclick: () => { beep('click'); g.App.go('do-reports-' + r.key); } },
          h('span', { class: 'tic', 'aria-hidden': 'true' }, r.ic), h('span', null, t(r.label))))));
    }));
    shell(root, { title: t('reports'), icon: '📊', body: mine.length ? body : empty(t('nothingYet')) });
  }

  M.reports = function (root, rest) {
    const rep = rest && LIST.find(r => r.key === rest && r.show());
    return rep ? reportPage(root, rep) : hub(root);
  };
  g.Reports = { LIST };
})(window);
