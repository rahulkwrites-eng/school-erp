/* screens.js - home, the list / detail / form screens that every master and record shares,
   and the delete-or-disable rules. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, oops, celebrate, confirm, toast, saved, guide, form, title, show, fieldLabel, mask, avatar, icon } = g.UI;
  const { t, tv, money } = g.I18N;
  const S = g.SCHEMA, DB = g.DB, U = g.U, Auth = g.Auth;

  const role = () => Auth.user.role;
  /* an earlier school year can only be read; logins, school years and the school profile can still be changed */
  const ALWAYS = ['users', 'school', 'sessions'];
  const can = (e, a) => (a === 'r' || ALWAYS.includes(e) || !DB.pastYear()) && S.can(role(), e, a);
  const isBoss = () => role() === 'admin' || role() === 'super_admin';

  /* the date that says which school year a record belongs to (records without one belong to every year) */
  const DATE_OF = { homework: 'assigned', payments: 'date', expenses: 'date', salaries: 'month', leaves: 'from_date', certificates: 'date', events: 'date', notices: 'date',
    enquiries: 'date', visitors: 'date', issues: 'issue_date', allocations: 'from_date', stock_moves: 'date', complaints: 'created_at', student_attendance: 'date', staff_attendance: 'date' };
  function inYear(entity, r, y) {
    const k = DATE_OF[entity];
    if (!k || !r[k]) return true;
    const n = k === 'month' ? 7 : 10, d = String(r[k]).slice(0, n);
    return d >= String(y.start_date).slice(0, n) && d <= String(y.end_date).slice(0, n);
  }

  /* ---------- whose records may this person see ---------- */
  function mine() {
    const u = Auth.user;
    let students = [];
    if (u.role === 'student') students = [DB.get('students', u.student_id)].filter(Boolean);
    if (u.role === 'parent') students = DB.all('students').filter(s => g.Calc.isParentOf(s, u.guardian_id) && s.active !== false);
    const sections = students.map(s => s.section_id);
    const classes = sections.map(id => (DB.get('sections', id) || {}).class_id);
    /* the buses of the routes these children ride */
    const vehicles = students.map(s => (DB.get('routes', s.route_id) || {}).vehicle_id).filter(Boolean);
    /* a class teacher also sees the leaves and change requests of the children of that class */
    let classStudents = [];
    if (u.role === 'teacher' && u.staff_id) {
      const own = new Set(DB.all('sections').filter(x => x.teacher_id === u.staff_id).map(x => x.id));
      classStudents = DB.all('students').filter(x => own.has(x.section_id)).map(x => x.id);
    }
    return { students, studentIds: students.map(s => s.id), sections, classes, vehicles, staffId: u.staff_id, guardianId: u.guardian_id, userId: u.id, classStudents };
  }
  const AUDIENCE = { parent: ['all', 'parents'], student: ['all', 'students'], teacher: ['all', 'teachers', 'staff'], staff: ['all', 'staff'], other: ['all', 'staff'] };
  function scoped(entity, rows) {
    const r = role(), def = S.E[entity];
    if (!can(entity, 'r')) return [];
    if (entity === 'documents') {
      /* scanned papers without permission: only what this person uploaded, and their own (online the database holds to this itself) */
      const u = Auth.user, ownPaper = x => x.by_user === u.id || (!!u.staff_id && x.staff_id === u.staff_id);
      if (S.withheld(u, entity)) return rows.filter(ownPaper);
      /* a teacher's permission is for the papers of children and parents, not of other staff */
      if (r === 'teacher') return rows.filter(x => !x.staff_id || ownPaper(x));
    }
    /* an admin sees every request; a class teacher those of the class (private ones only with permission); others their own */
    if (entity === 'requests') {
      if (isBoss()) return rows.slice();
      const u = Auth.user, m = mine();
      return rows.filter(x => x.by_user === u.id || (m.classStudents.includes(x.student_id) && (!x.private || !!u.see_private)));
    }
    if (def.own === 'audience') {
      if (isBoss() || r === 'staff') return rows.slice();
      /* a family sees a notice for one class only when a child of theirs is in it; everyone sees what they wrote */
      const classes = r === 'parent' || r === 'student' ? mine().classes : null;
      return rows.filter(x => x.by_user === Auth.user.id || (AUDIENCE[r].includes(x.audience) && (!classes || !x.class_id || classes.includes(x.class_id))));
    }
    if (!S.ownOnly(r, entity)) return rows.slice();
    const m = mine();
    const rule = {
      self_student: x => m.studentIds.includes(x.id),
      student_id: x => m.studentIds.includes(x.student_id),
      section_id: x => m.sections.includes(x.section_id),
      class_id: x => m.classes.includes(x.class_id),
      staff_id: x => !!m.staffId && x.staff_id === m.staffId,
      self_staff: x => x.id === m.staffId,
      /* a child sees their father, mother and guardian; a parent only their own details */
      guardian: x => x.id === m.guardianId || (r === 'student' && m.students.some(s => g.Calc.isParentOf(s, x.id))),
      route_vehicle: x => m.vehicles.includes(x.id),
      by_user: x => x.by_user === m.userId,
      leave: x => x.by_user === m.userId || m.studentIds.includes(x.student_id) || (!!m.staffId && x.staff_id === m.staffId) || m.classStudents.includes(x.student_id),
      /* a family's own papers (a child also sees their parents'), and each member of staff their own */
      paper: x => x.by_user === m.userId || m.studentIds.includes(x.student_id) || (!!m.staffId && x.staff_id === m.staffId) ||
        (!!x.guardian_id && (x.guardian_id === m.guardianId || (r === 'student' && m.students.some(s => g.Calc.isParentOf(s, x.guardian_id)))))
    }[def.own];
    return rule ? rows.filter(rule) : [];
  }

  /* ---------- modules ---------- */
  const GROUPS = [['people', '👥'], ['study', '📖'], ['money', '💰'], ['office', '🏢'], ['services', '🚌'], ['masters', '🧱'], ['system', '⚙️']];
  const ent = (name, group) => ({ id: name, route: 'list-' + name, group: group || S.E[name].group, icon: S.E[name].icon, label: S.E[name].label, show: () => can(name, 'r') });
  const act = (id, group, ic, label, showIf) => ({ id, route: 'do-' + id, group, icon: ic, label, show: showIf });
  const MODULES = [
    ent('students'), ent('guardians'), ent('staff'), ent('duties'), ent('users', 'people'),
    act('attendance', 'study', '🙋', 'studentAttendance', () => can('student_attendance', 'r')),
    act('staffatt', 'study', '🕘', 'staffAttendance', () => can('staff_attendance', 'r')),
    act('timetable', 'study', '🗓️', 'timetable', () => can('timetable', 'r')),
    ent('homework'),
    act('marks', 'study', '💯', 'marks', () => can('marks', 'r')),
    act('reportcard', 'study', '📄', 'reportCard', () => can('marks', 'r')),
    ent('exam_schedule'),
    act('promote', 'study', '🎓', 'promotion', () => isBoss() && !DB.pastYear()),
    act('fees', 'money', '💰', 'fees', () => can('payments', 'r')),
    act('claims', 'money', '📲', 'onlinePays', () => can('claims', 'u') && !DB.pastYear()),
    ent('payments'), ent('concessions'), ent('expenses'),
    act('daybook', 'money', '📒', 'dayBook', () => (isBoss() || role() === 'staff') && can('payments', 'r')),
    act('payroll', 'money', '💵', 'salaries', () => can('salaries', 'r')),
    ent('notices'),
    act('reminders', 'office', '📨', 'reminders', () => !DB.pastYear() && (isBoss() || role() === 'staff' || role() === 'teacher')),
    act('calendar', 'office', '📆', 'calendar', () => can('events', 'r')),
    act('approvals', 'office', '📝', 'approvals', () => (isBoss() || role() === 'teacher') && can('requests', 'r')),
    act('myrequests', 'office', '📨', 'myRequests', () => (role() === 'parent' || role() === 'student') && can('requests', 'r')),
    ent('leaves'), ent('complaints'), ent('enquiries'), ent('visitors'), ent('certificates'),
    act('idcards', 'office', '🪪', 'idCard', () => isBoss() || role() === 'staff'),
    ent('documents'),
    ent('books'),
    act('library', 'services', '🔖', 'bookIssues', () => can('issues', 'r')),
    act('mybus', 'services', '🚌', 'myBus', () => role() === 'other' && !!Auth.user.staff_id),
    ent('vehicles'), ent('routes'), ent('rooms'), ent('allocations'), ent('items'), ent('stock_moves'),
    act('wizard', 'masters', '🪄', 'setupWizard', () => isBoss() && !DB.pastYear() && !DB.live('classes').length),
    act('schools', 'masters', '🏘️', 'schools', () => role() === 'super_admin'),
    act('school', 'masters', '🏫', 'school', isBoss),
    ...['sessions', 'classes', 'sections', 'subjects', 'departments', 'designations', 'periods', 'exam_types', 'grades', 'fee_heads', 'fee_structure', 'expense_heads', 'leave_types']
      .map(n => Object.assign(ent(n, 'masters'), { show: () => isBoss() && can(n, 'r') })),
    act('reports', 'system', '📊', 'reports', () => isBoss() || role() === 'staff' || role() === 'teacher'),
    act('whatsapp', 'system', '💬', 'whatsapp', () => !DB.pastYear()),
    act('settings', 'system', '🛠️', 'settings', () => true),
    act('backup', 'system', '💾', 'backup', isBoss),
    act('audit', 'system', '🕵️', 'auditLog', isBoss),
    act('help', 'system', '❓', 'help', () => true)
  ];
  const visible = group => MODULES.filter(m => (!group || m.group === group) && m.show());
  const moduleById = id => MODULES.find(m => m.id === id);

  const tile = (m, big) => h('button', { type: 'button', class: 'tile' + (big ? ' big' : ''), 'data-go': m.route, onclick: () => { beep('click'); g.App.go(m.route); } },
    h('span', { class: 'tic', 'aria-hidden': 'true' }, m.icon), h('span', null, t(m.label)));

  /* ---------- which school is on screen (only the owner may change it) ---------- */
  const manySchools = () => role() === 'super_admin' && DB.rows('school').length > 1;
  function chooseSchool() {
    const now = DB.sid();
    const m = modal({ icon: '🏘️', title: t('changeSchool'), body: h('div', { class: 'rows' }, DB.rows('school').map(s =>
      h('button', { type: 'button', class: 'row' + (s.active === false ? ' dim' : ''), 'data-school': s.id, onclick: () => { m.close(); if (s.id !== now) openSchool(s.id); } },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, s.id === now ? '✅' : s.logo_emoji || '🏫'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, s.code || ''))))) });
  }
  /* put another school on screen; online its records are fetched now */
  async function openSchool(id, then) {
    DB.setSchool(id);
    if (DB.cloud()) {
      const ride = g.Doodles.bus(t('busGate'));
      try { await g.Remote.reload(); } finally { ride.close(); }
    }
    for (const k of Object.keys(listState)) delete listState[k]; /* search and class filters belong to the school left behind */
    g.App.stack = [];
    const to = then || 'home';
    if (location.hash.slice(1) === to) g.App.route(); else location.hash = to;
    toast(DB.school().name, DB.school().logo_emoji || '🏫');
  }

  /* ---------- which school year is on screen ---------- */
  const shortYear = name => String(name).replace(/^20(\d\d)(\s?[-–/]\s?)(\d\d)$/, '$1$2$3');
  /* show another school year (null = the running one); online, that year's attendance is fetched now */
  async function openYear(id) {
    DB.setYear(id);
    if (DB.cloud()) {
      const ride = g.Doodles.bus(t('busBooks'));
      try { await g.Remote.history(); await g.Remote.reloadTable('student_attendance'); await g.Remote.reloadTable('staff_attendance'); }
      catch (e) { toast(t('errNetwork'), '📡'); }
      ride.close();
    }
    for (const k of Object.keys(listState)) delete listState[k];
    g.App.route();
    if (DB.year()) toast(DB.year().name, '📅');
  }
  function chooseYear() {
    const shown = DB.year(), now = DB.current();
    const list = DB.live('sessions').slice().sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
    const m = modal({ icon: '📅', title: t('changeYear'), body: h('div', { class: 'stack' },
      h('div', { class: 'rows' }, list.map(y => h('button', { type: 'button', class: 'row', 'data-year': y.id, onclick: () => { m.close(); if (!shown || y.id !== shown.id) openYear(now && y.id === now.id ? null : y.id); } },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, shown && y.id === shown.id ? '✅' : '📅'), h('span', { class: 'grow' }, h('strong', null, y.name), h('small', null, now && y.id === now.id ? t('is_current') : ''))))),
      can('sessions', 'c') ? btn('➕', t('addNew', { what: t('session') }), () => { m.close(); g.App.go('list-sessions'); }, 'soft') : null) });
  }

  /* ---------- page frame ---------- */
  function shell(root, o) {
    const school = DB.school();
    const name = manySchools()
      ? h('button', { type: 'button', class: 'schoolpick', id: 'schoolPick', title: t('changeSchool'), onclick: () => { beep('click'); chooseSchool(); } }, h('strong', null, school.name), icon('🔽'))
      : h('strong', null, school.name);
    const past = DB.pastYear(), year = DB.year();
    const yearPill = o.home && year ? h('button', { type: 'button', class: 'yearpick' + (past ? ' past' : ''), id: 'yearPick', title: t('changeYear'), 'aria-label': t('changeYear') + ': ' + year.name,
      onclick: () => { beep('click'); chooseYear(); } }, icon('📅'), h('span', null, shortYear(year.name))) : null;
    const top = h('header', { class: 'top' },
      o.home ? g.App.logo(school, 'small') : ibtn('⬅️', t('back'), () => { beep('click'); g.App.back('home'); }, 'back'),
      h('div', { class: 'ttl' }, o.home ? name : h('h1', null, o.icon ? icon(o.icon) : null, ' ', o.title)),
      yearPill,
      ibtn('🎨', t('look'), () => modal({ icon: '🎨', title: t('look'), body: g.App.controls() }), 'look'),
      ibtn('🚪', t('signOut'), () => g.App.askLogout(), 'out'));
    const here = location.hash.slice(1) || 'home';
    const tab = (r, ic, k) => h('button', { type: 'button', class: here === r ? 'on' : '', 'data-nav': r, onclick: () => { beep('click'); g.App.go(r); } }, icon(ic), h('span', null, t(k)));
    const nav = h('nav', { class: 'bottom', 'aria-label': t('menu') }, tab('home', '🏠', 'home'), tab('search', '🔍', 'search'), past ? null : tab('do-whatsapp', '💬', 'whatsapp'), tab('me', '👤', 'me'),
      /* wide screens show the groups of work in the side bar too */
      GROUPS.filter(([id]) => visible(id).length).map(([id, ic]) =>
        h('button', { type: 'button', class: 'side' + (here === 'cat-' + id ? ' on' : ''), 'data-nav': 'cat-' + id, onclick: () => { beep('click'); g.App.go('cat-' + id); } }, icon(ic), h('span', null, t('g_' + id)))));
    const demo = DB.demo ? h('div', { class: 'demobar' }, h('span', null, icon('🎭'), ' ' + t('demoBar')), btn('🏫', t('modeReal'), () => g.App.switchMode('real'), 'link')) : null;
    const banner = past ? h('div', { class: 'pastbar' }, h('span', null, icon('🕰️'), ' ' + t('pastYear', { name: past.name })), btn('↩️', t('backToNow'), () => openYear(null), 'link', { id: 'backToNow' })) : null;
    const main = h('main', { class: 'page' }, demo, banner, o.hint ? guide(o.hint) : null, o.body);
    root.classList.add('inapp'); /* wide screens put the menu at the side */
    nav.classList.add('art'); /* and the empty part under it has the drawings too */
    clear(root).append(top, main, nav);
    return main;
  }

  /* ---------- home ---------- */
  let tickerOpen = false; /* the notice board stays as the person left it */
  let moreOpen = false; /* and so do the other things a family can open */
  function ticker() {
    const notes = scoped('notices', DB.live('notices')).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(a.date)).slice(0, 6);
    const coming = DB.live('events').filter(e => e.date >= U.today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    const day = d => g.I18N.date(d, true);
    const lines = notes.map(n => ({ icon: '📢', table: 'notices', rec: n, text: tv(n.title), when: day(n.date) }))
      .concat(coming.map(e => ({ icon: '🎉', table: 'events', rec: e, text: tv(e.title), when: day(e.date) + (e.end_date && e.end_date !== e.date ? ' – ' + day(e.end_date) : '') })));
    if (!lines.length) return null;
    const open = x => detail(x.table, x.rec, () => g.App.route());
    const live = () => h('button', { type: 'button', class: 'live', onclick: () => g.App.go('list-notices') }, icon('🔔'), h('span', null, t('noticeBoard')));
    /* two lines fit in the window: then all of them stand still, and there is nothing more to show */
    if (lines.length <= 2) {
      return h('section', { class: 'ticker few' }, live(),
        h('div', { class: 'window' }, h('ul', null, lines.map(x => h('li', null, h('button', { type: 'button', class: 'line', onclick: () => { beep('click'); open(x); } },
          icon(x.icon), h('span', null, x.table === 'events' ? x.text + ' · ' + day(x.rec.date) : x.text)))))));
    }
    const run = h('div', { class: 'run' }, [0, 1].map(k => h('ul', { 'aria-hidden': k ? 'true' : null }, lines.map(x => h('li', null, icon(x.icon), ' ', x.table === 'events' ? x.text + ' · ' + day(x.rec.date) : x.text)))));
    run.style.animationDuration = Math.max(12, lines.length * 4) + 's';
    /* opened: every line at once, standing still, and each one can be tapped to read it */
    const all = h('div', { class: 'all rows' }, lines.map(x => h('button', { type: 'button', class: 'row', onclick: () => open(x) },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, x.icon), h('span', { class: 'grow' }, h('strong', null, x.text), h('small', null, x.when)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'))));
    const more = h('button', { type: 'button', class: 'more', onclick: () => { beep('click'); tickerOpen = !tickerOpen; paint(); } });
    const box = h('section', { class: 'ticker' }, live(),
      h('div', { class: 'window' }, run),
      ibtn('⏸️', t('pause'), e => { const stop = box.classList.toggle('paused'); e.currentTarget.firstChild.textContent = stop ? '▶️' : '⏸️'; }, 'pause'),
      more, all); /* the close button stays where the thumb already is, above the long list */
    const paint = () => {
      box.classList.toggle('open', tickerOpen);
      more.setAttribute('aria-expanded', String(tickerOpen));
      clear(more).append(icon(tickerOpen ? '🔼' : '🔽'), ' ', tickerOpen ? t('close') : t('showMore') + ' (' + lines.length + ')');
    };
    paint();
    return box;
  }

  const stat = (ic, value, label, route) => h('button', { type: 'button', class: 'stat', onclick: () => route && g.App.go(route) }, icon(ic), h('strong', null, value), h('span', null, label));

  function greeting() {
    const year = DB.year();
    return h('section', { class: 'hello' }, h('div', null, h('h2', null, t('namaste') + ' ' + Auth.user.name.split(' ')[0] + ' 🙏'), h('p', null, t('o_' + role()) + ' · ' + g.I18N.date(U.today()) + (year ? ' · 📅 ' + year.name : ''))),
      h('span', { class: 'monkey wave', 'aria-hidden': 'true' }, '🐵'));
  }

  /* on a wide screen all in one line, on a narrow one in threes (or two by two);
     whatever is left over sits in the middle of its line */
  function tileRow(cls, tiles) {
    const n = tiles.length;
    const cols = n <= 4 ? (n === 4 ? 2 : Math.max(1, n)) : 3;
    const box = h('div', { class: 'tiles even' + (cls ? ' ' + cls : '') }, tiles);
    box.style.setProperty('--n', Math.max(1, n));
    box.style.setProperty('--cols', cols);
    return h('div', { class: 'tilebox' }, box);
  }

  /* a new school sees what to do next; the box goes away when all is done */
  function nextSteps() {
    const steps = !DB.live('classes').length ? [['🪄', 'setupWizard', 'do-wizard', false]] : [
      ['🧑‍🏫', 'stepTeachers', 'list-staff', DB.live('staff').length > 0],
      ['🧒', 'stepStudents', 'list-students', DB.live('students').length > 0],
      ['🧾', 'stepFees', 'list-fee_structure', DB.live('fee_structure').length > 0],
      ['🙋', 'stepAttendance', 'do-attendance', DB.all('student_attendance').length > 0]
    ];
    if (DB.remote && DB.remote.complete && !DB.remote.complete()) return null; /* not known yet: see App.whenFull */
    if (steps.every(s => s[3])) return null;
    return h('section', { class: 'panel next' }, h('h3', null, '🚀 ' + t('nextSteps')),
      steps.map(([i, key, route, ok]) => h('button', { type: 'button', class: 'row' + (ok ? ' dim' : ''), 'data-go': route, onclick: () => { beep('click'); g.App.go(route); } },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, ok ? '✅' : i), h('span', { class: 'grow' }, h('strong', null, t(key))), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'))));
  }

  function home(root) {
    const r = role();
    const past = DB.pastYear();
    const body = h('div', { class: 'stack' }, greeting(), past ? null : ticker());
    if (r === 'parent' || r === 'student') {
      const m = mine();
      body.append(h('div', { class: 'kids' }, m.students.map(s => {
        const a = g.Fees.attendance(s.id), f = past ? null : g.Fees.ledger(s);
        return h('button', { type: 'button', class: 'kid', 'data-student': s.id, onclick: () => { beep('click'); g.App.go('student-' + s.id); } },
          avatar(s, '🧒'), h('span', { class: 'grow' }, h('strong', null, s.name), h('small', null, t('class') + ' ' + title('sections', DB.get('sections', s.section_id)))),
          h('span', { class: 'chip ' + (a.percent >= 75 ? 'ok' : 'warn') }, '🙋 ' + a.percent + '%'),
          past ? h('span', { class: 'chip' }, '💰 ' + g.I18N.money(g.Fees.paidIn(s.id, past))) : h('span', { class: 'chip ' + (f.balance > 0 ? 'warn' : 'ok') }, f.balance > 0 ? '💰 ' + g.I18N.money(f.balance) : '✅ ' + t('paid')));
      })));
      if (!m.students.length) body.append(empty(t('noChild')));
      /* what is opened every day stands out; the rest waits under "More" */
      const all = visible().filter(x => !['students', 'guardians', 'settings', 'help', 'whatsapp'].includes(x.id));
      const first = ['attendance', 'homework', 'marks', 'fees', 'timetable', 'leaves'].map(id => all.find(x => x.id === id)).filter(Boolean);
      const rest = all.filter(x => !first.includes(x));
      body.append(tileRow('', first.map(x => tile(x, true))));
      if (rest.length) {
        const box = h('div', { class: 'tiles', hidden: !moreOpen }, rest.map(x => tile(x)));
        const more = h('button', { type: 'button', class: 'btn soft wide', id: 'moreWork', 'aria-expanded': String(moreOpen), onclick: () => {
          beep('click'); moreOpen = !moreOpen; box.hidden = !moreOpen; more.setAttribute('aria-expanded', String(moreOpen)); label(); } });
        const label = () => clear(more).append(icon(moreOpen ? '🔼' : '🔽'), h('span', null, moreOpen ? t('close') : t('more') + ' (' + rest.length + ')'));
        label();
        body.append(more, box);
      }
    } else {
      const stats = h('div', { class: 'stats' });
      const money = rows => g.I18N.money(rows.reduce((n, p) => n + Number(p.amount), 0));
      if (past) {
        /* how that year went */
        if (isBoss() || r === 'staff') stats.append(stat('💰', money(DB.all('payments').filter(p => !p.cancelled && inYear('payments', p, past))), t('collection'), 'list-payments'));
        const att = g.Calc.attendance(DB.all('student_attendance').filter(x => inYear('student_attendance', x, past)));
        if (can('student_attendance', 'r')) stats.append(stat('🙋', att.total ? att.percent + '%' : '—', t('studentAttendance'), 'do-attendance'));
        if (can('marks', 'r')) stats.append(stat('💯', g.Modules.markedExams(past.id).length, t('exams'), 'do-reportcard'));
      } else {
        const students = DB.live('students').length, staff = DB.live('staff').length;
        /* how many came today: each card says whether it is about students or about staff */
        const came = table => { const marked = DB.where(table, { date: U.today() }); return marked.length ? g.Calc.attendance(marked).percent + '%' : '—'; };
        if (can('students', 'r')) stats.append(stat('🧒', students, t('students'), 'list-students'));
        if (can('student_attendance', 'c') || isBoss()) stats.append(stat('🙋', came('student_attendance'), t('studentsPresent'), 'do-attendance'));
        if (isBoss()) stats.append(stat('🧑‍🏫', staff, t('staffAll'), 'list-staff'));
        if (can('staff_attendance', 'c') || isBoss()) stats.append(stat('🕘', came('staff_attendance'), t('staffPresent'), 'do-staffatt'));
        if (isBoss() || r === 'staff') {
          const month = U.today().slice(0, 7);
          stats.append(stat('💰', money(DB.all('payments').filter(p => !p.cancelled && String(p.date).startsWith(month))), t('thisMonth'), 'do-fees'));
        }
      }
      body.append(stats);
      if (r === 'super_admin' && !past && DB.cloud() && g.Access.missingSamples().length) body.append(g.Access.samplesPanel(() => g.App.route()));
      const paid = g.Modules.claimsNudge();
      if (paid) body.append(paid);
      const asked = !past && (isBoss() || r === 'teacher') ? g.Requests.waitingCount() : 0;
      if (asked) body.append(h('section', { class: 'panel nudge' }, h('p', null, icon('📝'), ' ', t('requestsWaiting', { n: asked })), btn('👀', t('checkNow'), () => g.App.go('do-approvals'), 'primary', { id: 'requestsNudge' })));
      if (isBoss() && !past) { const next = nextSteps(); if (next) body.append(next); }
      const save = backupNudge();
      if (save) body.append(save);
      const quick = {
        super_admin: ['attendance', 'fees', 'students', 'daybook', 'reminders', 'reports'],
        admin: ['attendance', 'fees', 'students', 'daybook', 'reminders', 'reports'],
        teacher: ['attendance', 'marks', 'homework', 'timetable', 'students', 'leaves'],
        staff: ['fees', 'students', 'enquiries', 'visitors', 'certificates', 'daybook'],
        other: ['mybus', 'staffatt', 'payroll', 'leaves', 'complaints', 'calendar']
      }[r] || [];
      body.append(h('h3', null, '⚡ ' + t('quickWork')), tileRow('', quick.map(moduleById).filter(x => x && x.show()).map(x => tile(x, true))));
      body.append(h('h3', null, '🗂️ ' + t('allWork')), tileRow('cats', GROUPS.filter(([id]) => visible(id).length).map(([id, ic]) =>
        h('button', { type: 'button', class: 'tile cat ' + id, 'data-go': 'cat-' + id, onclick: () => { beep('click'); g.App.go('cat-' + id); } },
          h('span', { class: 'tic', 'aria-hidden': 'true' }, ic), h('span', null, t('g_' + id)), h('small', null, String(visible(id).length))))));
    }
    /* what is going on, in a grid that fills a wide screen */
    const more = !past && g.Modules.widgets();
    if (more) body.append(more);
    shell(root, { home: true, body });
  }

  /* a school's records are only as safe as the last copy kept of them: remind the office once a week */
  function backupNudge() {
    if (!isBoss() || DB.pastYear() || DB.demo || !DB.live('students').length) return null;
    const at = DB.meta('backupAt:' + DB.sid(), 0);
    const days = at ? Math.floor((Date.now() - at) / 864e5) : null;
    if (days !== null && days < 7) return null;
    return h('section', { class: 'panel nudge' }, h('p', null, icon('💾'), ' ', days === null ? t('neverBackup') : t('lastBackupDays', { n: days })),
      btn('⬇️', t('downloadBackup'), () => g.App.go('do-backup'), 'soft', { id: 'nudgeBackup' }));
  }

  function category(root, id) {
    const group = GROUPS.find(x => x[0] === id);
    if (!group) return home(root);
    shell(root, { title: t('g_' + id), icon: group[1], hint: t('hint_' + id), body: h('div', { class: 'tiles menu' }, visible(id).map(x => tile(x))) });
  }

  const empty = (text, face) => h('div', { class: 'empty' }, h('span', { class: 'monkey', 'aria-hidden': 'true' }, face || '🙉'), h('p', null, text));

  /* a long list a few at a time; "show more" is there only while something is still hidden */
  function paged(items, draw, step) {
    const box = h('div', { class: 'rows' });
    let shown = 0;
    const more = btn('⬇️', t('showMore'), () => next(), 'soft wide');
    function next() {
      more.remove();
      items.slice(shown, shown + step).forEach((x, i) => box.append(draw(x, shown + i)));
      shown += step;
      if (shown < items.length) box.append(more);
    }
    next();
    return box;
  }

  /* ---------- generic list ---------- */
  const listState = {};
  function sortRows(entity, rows) {
    const def = S.E[entity];
    /* date sheets and fee rates go class 1, 2 … 12 (the class's own order, not its name) */
    const order = r => Number((DB.get('classes', r.class_id) || {}).order_no) || 0;
    const named = (e, id) => title(e, DB.get(e, id));
    if (entity === 'exam_schedule') return rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || order(a) - order(b) || String(a.time || '').localeCompare(String(b.time || '')) || named('subjects', a.subject_id).localeCompare(named('subjects', b.subject_id)));
    if (entity === 'fee_structure') return rows.sort((a, b) => order(a) - order(b) || named('fee_heads', a.fee_head_id).localeCompare(named('fee_heads', b.fee_head_id)));
    const key = def.sort || null;
    if (!key) return rows.sort((a, b) => title(entity, a).localeCompare(title(entity, b), undefined, { numeric: true }));
    const down = key.startsWith('-'), k = key.replace('-', '');
    return rows.sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }) * (down ? -1 : 1));
  }
  /* a bare "1" or "2-B" does not say what it is */
  const labelled = (entity, n, r) => {
    const v = show(entity, n, r), f = S.E[entity].fields.find(x => x.n === n);
    return v && v !== '—' && f && f.type === 'ref' && (f.ref === 'classes' || f.ref === 'sections') ? t('class') + ' ' + v : v;
  };
  const rowTitle = (entity, r) => {
    if (entity === 'classes' || entity === 'sections') return t('class') + ' ' + title(entity, r);
    const names = S.E[entity].title || ['name'];
    return names.includes('class_id') || names.includes('section_id') ? names.map(n => labelled(entity, n, r)).filter(Boolean).join(' · ') || '—' : title(entity, r);
  };
  const classOf = s => (s && s.section_id ? t('class') + ' ' + title('sections', DB.get('sections', s.section_id)) : '');
  const nameOfUser = id => (id === Auth.user.id ? Auth.user.name : (DB.get('users', id) || {}).name || '');
  const stretch = (from, to) => (from ? g.I18N.date(from, true) + (to && to !== from ? ' – ' + g.I18N.date(to, true) : '') : '');
  /* the second line of a row says who, what and when, so that two rows never look alike */
  const SUB = {
    sessions: r => [stretch(r.start_date, r.end_date)],
    guardians: r => [show('guardians', 'relation', r), DB.all('students').filter(x => x.active !== false && g.Calc.isParentOf(x, r.id))
      .map(x => x.name + (x.section_id ? ' (' + title('sections', DB.get('sections', x.section_id)) + ')' : '')).join(', '), r.mobile],
    leaves: r => [r.person === 'student' ? classOf(DB.get('students', r.student_id)) : title('designations', DB.get('designations', (DB.get('staff', r.staff_id) || {}).designation_id)), stretch(r.from_date, r.to_date), tv(r.reason || '')],
    complaints: r => [nameOfUser(r.by_user), r.student_id ? title('students', DB.get('students', r.student_id)) : '', r.created_at ? g.I18N.date(U.ymd(new Date(r.created_at)), true) : ''],
    notices: r => [show('notices', 'date', r), show('notices', 'audience', r), r.class_id ? labelled('notices', 'class_id', r) : '']
  };
  const subLine = (entity, r) => (SUB[entity] ? SUB[entity](r) : (S.E[entity].sub || []).map(n => labelled(entity, n, r))).filter(v => v && v !== '—').join(' · ');

  function rowCard(entity, r, onclick) {
    const def = S.E[entity];
    const chips = [];
    const low = entity === 'items' && r.active !== false && Number(r.qty) <= Number(r.min_qty || 0);
    if (r.active === false) chips.push(h('span', { class: 'chip off' }, '🚫 ' + t('disabled')));
    if (r.cancelled) chips.push(h('span', { class: 'chip off' }, '❌ ' + t('cancelled')));
    /* a fee that was stopped is marked wherever its rate is still listed */
    if (entity === 'fee_structure' && r.active !== false && (DB.get('fee_heads', r.fee_head_id) || {}).active === false) chips.push(h('span', { class: 'chip off' }, '🚫 ' + t('disabled')));
    if (entity === 'sessions' && r.is_current) chips.push(h('span', { class: 'chip ok' }, '✅ ' + t('is_current')));
    if (entity === 'users' && r.see_private && (r.role === 'teacher' || r.role === 'staff')) chips.push(h('span', { class: 'chip ok' }, '👁 ' + t('privateOn')));
    if (low) chips.push(h('span', { class: 'chip warn' }, '⚠️ ' + t('lowStock')));
    if (r.status && def.fields.some(f => f.n === 'status' && f.type === 'select')) chips.push(h('span', { class: 'chip st-' + r.status }, show(entity, 'status', r)));
    return h('button', { type: 'button', class: 'row' + (r.active === false ? ' dim' : '') + (low ? ' low' : ''), 'data-id': r.id, onclick },
      r.photo ? avatar(r) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, def.icon),
      h('span', { class: 'grow' }, h('strong', null, rowTitle(entity, r)), h('small', null, subLine(entity, r))),
      chips.length ? h('span', { class: 'chips' }, chips) : null,
      h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
  }

  function list(root, entity) {
    const def = S.E[entity];
    if (!def || !can(entity, 'r')) return home(root);
    const state = listState[entity] || (listState[entity] = { q: '', off: false, section: '', limit: 30, cls: '', month: '', head: '' });
    const box = h('div', { class: 'rows' });
    const counter = h('p', { class: 'count', 'aria-live': 'polite' });
    const hasSection = def.fields.some(f => f.n === 'section_id') && !['parent', 'student'].includes(role());
    /* date sheets, fee rates and discounts are kept for every school year: show one year at a time */
    const hasYear = ['exam_schedule', 'fee_structure', 'concessions'].includes(entity) && !!DB.year();
    if (hasYear && !DB.get('sessions', state.year)) state.year = DB.year().id;
    /* receipts and spending are looked up month by month, and by mode or by head, with the total */
    const money = entity === 'payments' || entity === 'expenses';
    const headKey = entity === 'expenses' ? 'expense_head_id' : entity === 'payments' ? 'mode' : '';
    const byClass = entity === 'exam_schedule' || entity === 'fee_structure';

    /* what may be seen at all, before the boxes on screen narrow it down */
    function base() {
      let rows = scoped(entity, DB.all(entity));
      const past = DB.pastYear();
      if (past) rows = rows.filter(r => inYear(entity, r, past));
      if (!hasYear) return rows;
      if (entity !== 'fee_structure') return rows.filter(r => !r.session_id || r.session_id === state.year);
      /* a class without rates of its own in that year pays the ones it is really billed with */
      const own = rows.filter(r => r.session_id === state.year), covered = new Set(own.map(r => r.class_id));
      const year = DB.get('sessions', state.year);
      return own.concat([...new Set(rows.map(r => r.class_id))].filter(id => !covered.has(id)).flatMap(id => g.Calc.ratesFor({ structure: rows, sessions: DB.all('sessions') }, id, year)));
    }
    if (entity === 'exam_schedule' && state.exam === undefined) {
      /* a date sheet of a whole year is long: start with the exam that comes next */
      const next = base().filter(r => r.date >= U.today()).sort((a, b) => a.date.localeCompare(b.date))[0];
      state.exam = next ? next.exam_type_id : '';
    }

    /* everything that fits the class, year and search boxes, disabled records included */
    function fitting() {
      let rows = base();
      if (hasSection && state.section) rows = rows.filter(r => r.section_id === state.section);
      if (entity === 'exam_schedule' && state.exam) rows = rows.filter(r => r.exam_type_id === state.exam);
      if (byClass && state.cls) rows = rows.filter(r => r.class_id === state.cls);
      if (money && state.month) rows = rows.filter(r => String(r.date).startsWith(state.month));
      if (money && state.head) rows = rows.filter(r => r[headKey] === state.head);
      const q = state.q.trim().toLowerCase();
      if (q) rows = rows.filter(r => (title(entity, r) + ' ' + subLine(entity, r) + ' ' + (r.mobile || '') + ' ' + (r.name || '') + ' ' + (r.adm_no || '') + ' ' + (r.receipt_no || '')).toLowerCase().includes(q));
      return rows;
    }
    const data = (all) => sortRows(entity, (all || fitting()).filter(r => state.off || r.active !== false));
    /* the button for disabled records is there only when there is one to show */
    const offBtn = can(entity, 'u') || can(entity, 'd') ? btn(state.off ? '🙈' : '👀', t('showDisabled'), e => { state.off = !state.off; e.currentTarget.firstChild.textContent = state.off ? '🙈' : '👀'; paint(); }, 'soft', { id: 'showOff' }) : null;
    function paint() {
      const all = fitting(), rows = data(all);
      if (offBtn) offBtn.hidden = !state.off && !all.some(r => r.active === false);
      counter.textContent = t('found', { n: rows.length }) + (money ? ' · ' + t('total') + ': ' + g.I18N.money(rows.filter(r => !r.cancelled).reduce((n, r) => n + Number(r.amount || 0), 0)) : '');
      clear(box);
      if (!rows.length) box.append(empty(can(entity, 'c') ? t('emptyAdd') : t('empty')));
      rows.slice(0, state.limit).forEach(r => box.append(rowCard(entity, r, () => detail(entity, r, paint))));
      if (rows.length > state.limit) box.append(btn('⬇️', t('showMore'), () => { state.limit += 30; paint(); }, 'soft wide'));
    }

    const search = h('input', { id: 'listSearch', type: 'search', placeholder: t('search'), value: state.q, 'aria-label': t('search'), oninput: e => { state.q = e.target.value; state.limit = 30; paint(); } });
    const tools = h('div', { class: 'tools' }, h('label', { class: 'pick grow' }, icon('🔍'), search));
    if (hasSection) {
      const sel = h('select', { 'aria-label': t('section'), id: 'listSection', onchange: e => { state.section = e.target.value; paint(); } },
        h('option', { value: '' }, t('allClasses')), g.Modules.sections().map(s => h('option', { value: s.id }, title('sections', s))));
      sel.value = state.section;
      tools.append(sel);
    }
    if (hasYear && DB.live('sessions').length > 1) tools.append(g.Modules.yearPicker('listYear', state.year, v => { state.year = v; state.limit = 30; paint(); }));
    /* one more box for each thing the list can be narrowed by, when there is more than one choice */
    const narrow = (id, key, label, options, all) => {
      if (options.length < 2 && !state[key]) return;
      if (state[key] && !options.some(([v]) => v === state[key])) state[key] = '';
      const sel = h('select', { id, 'aria-label': label, onchange: e => { state[key] = e.target.value; state.limit = 30; paint(); } }, h('option', { value: '' }, all), options.map(([v, l]) => h('option', { value: v }, l)));
      sel.value = state[key];
      tools.append(sel);
    };
    const used = (key, table) => { const ids = new Set(base().map(r => r[key])); return sortRows(table, DB.all(table).filter(x => ids.has(x.id))).map(x => [x.id, rowTitle(table, x)]); };
    if (entity === 'exam_schedule') narrow('listExam', 'exam', t('exam'), used('exam_type_id', 'exam_types'), t('allExams'));
    if (byClass) narrow('listClass', 'cls', t('class'), used('class_id', 'classes'), t('allClasses'));
    if (money) narrow('listMonth', 'month', t('month'), [...new Set(base().map(r => String(r.date).slice(0, 7)))].sort().reverse().map(m => [m, g.I18N.monthName(m)]), t('allMonths'));
    if (entity === 'expenses') narrow('listHead', 'head', t('expenseHead'), used('expense_head_id', 'expense_heads'), t('allHeads'));
    if (entity === 'payments') narrow('listHead', 'head', t('mode'), [...new Set(base().map(r => r.mode))].map(m => [m, show('payments', 'mode', { mode: m })]), t('allModes'));
    const bar = h('div', { class: 'actions start' },
      can(entity, 'c') && entity !== 'payments' && !(entity === 'users' && DB.remote) ? btn('➕', t('addNew', { what: t(def.one) }), () => { beep('click'); edit(entity, null, paint); }, 'primary big', { id: 'addBtn' }) : null,
      entity === 'users' && DB.remote && isBoss() ? btn('🔑', t('newLogin'), () => { beep('click'); g.Access.newLogin(paint); }, 'primary big', { id: 'newLogin' }) : null,
      entity === 'users' && DB.remote && isBoss() ? btn('🧾', t('classSlips'), () => { beep('click'); g.Access.classSlips(paint); }, 'soft big', { id: 'classSlips' }) : null,
      entity === 'payments' && can(entity, 'c') ? btn('➕', t('collectFee'), () => g.App.go('do-fees'), 'primary big') : null,
      can(entity, 'c') && g.Bulk.can(entity) ? btn('📥', t('bulkUpload'), () => { beep('click'); g.Bulk.open(entity, paint); }, 'soft big', { id: 'bulkBtn' }) : null,
      can(entity, 'u') && (entity === 'students' || entity === 'staff') ? btn('📸', t('bulkPhotos'), () => { beep('click'); g.Bulk.photos(entity, paint); }, 'soft big', { id: 'photosBtn' }) : null,
      /* roll and admission numbers of a whole class at once: an admin, or the class teacher */
      entity === 'students' && g.Numbers.mayOpen() ? btn('🔢', t('numbersBtn'), () => { beep('click'); g.Numbers.open(paint, state.section); }, 'soft big', { id: 'numbersBtn' }) : null);
    const extra = h('div', { class: 'actions start small' }, offBtn,
      btn('🖨️', t('printList'), () => printList(entity, data()), 'soft'),
      isBoss() ? btn('📤', t('exportCsv'), () => g.Print.csv(entity, data()), 'soft') : null);
    paint();
    /* a running or coming year without rates of its own gets them, so that changing one leaves the earlier years alone */
    const shownYear = entity === 'fee_structure' && hasYear && can(entity, 'c') && DB.get('sessions', state.year);
    if (shownYear && DB.current() && shownYear.start_date >= DB.current().start_date && !DB.where('fee_structure', { session_id: shownYear.id }).length) g.Modules.copyRates(shownYear).then(paint, () => {});
    /* online, logins are made with their own buttons, so the usual "press Add" hint would be wrong there;
       without an Add button on screen there is nothing to hint at */
    const hint = entity === 'documents' && S.withheld(Auth.user, entity) ? '🔒 ' + t('needsPermission')
      : entity === 'users' && DB.remote ? t('usersLive') : can(entity, 'c') && entity !== 'payments' ? t('hintList', { what: t(def.one) }) : null;
    shell(root, { title: t(def.label), icon: def.icon, hint, body: h('div', { class: 'stack' }, bar, tools, counter, box, extra) });
  }

  function printList(entity, rows) {
    const def = S.E[entity];
    const cols = def.fields.filter(f => !f.pii && !f.hidden && f.type !== 'image' && f.type !== 'area' && S.mayField(Auth.user, entity, f)).slice(0, 6);
    g.Print.sheet(t(def.label), h('table', { class: 'sheet-table' },
      h('thead', null, h('tr', null, h('th', null, '#'), cols.map(f => h('th', null, fieldLabel(f))))),
      h('tbody', null, rows.map((r, i) => h('tr', null, h('td', null, i + 1), cols.map(f => h('td', null, show(entity, f.n, r))))))));
  }

  /* ---------- details ---------- */
  /* a teacher or office login the admin has allowed to see private details */
  const allowed = () => (role() === 'teacher' || role() === 'staff') && !!Auth.user.see_private;
  function mayReveal(entity, rec) {
    if (isBoss() || allowed()) return true;
    const m = mine();
    if (rec.id === m.staffId || rec.staff_id === m.staffId && m.staffId) return true;
    if (entity === 'students') return m.studentIds.includes(rec.id);
    if (entity === 'guardians') return rec.id === m.guardianId;
    return m.studentIds.includes(rec.student_id);
  }

  /* a person's picture that can be tapped to see it, take a selfie, change or delete it */
  const PEOPLE = ['students', 'staff', 'guardians'];
  function personFace(entity, id, fallback, after) {
    const rec = DB.get(entity, id);
    /* a family sends a new photo to the school to be agreed to */
    const asks = !can(entity, 'u') && !!g.Requests && g.Requests.mayAskPhoto(entity, rec);
    return g.Photo.face(rec, fallback, { title: title(entity, rec), canChange: can(entity, 'u') || asks, onChange: async v => {
      if (asks) await g.Requests.askPhoto(entity, rec, v);
      else { await DB.update(entity, id, { photo: v }); saved(); }
      if (after) after();
    } });
  }

  function details(entity, rec, opt) {
    const def = S.E[entity];
    let open = false;
    /* a picture here can be changed by whoever may change the record */
    const tap = f => {
      if (!can(entity, 'u')) return g.Photo.view(rec[f.n], fieldLabel(f));
      g.Photo.menu({ title: fieldLabel(f), value: rec[f.n], keep: !!f.r, onChange: async v => {
        await DB.update(entity, rec.id, { [f.n]: v });
        rec = DB.get(entity, rec.id) || rec; saved(); paint(); if (opt && opt.after) opt.after();
      } });
    };
    const box = h('dl', { class: 'kv' });
    const hasPrivate = def.fields.some(f => f.pii && rec[f.n] && S.mayField(Auth.user, entity, f));
    /* say why address and the like are missing, to someone an admin could allow */
    const locked = def.ask && S.asks(role(), entity) && S.withheld(Auth.user, entity) && def.fields.some(f => f.pii);
    function paint() {
      clear(box);
      for (const f of def.fields) {
        const v = rec[f.n];
        if (f.hidden || v === '' || v === undefined || v === null || (opt && opt.skip && opt.skip.includes(f.n)) || !S.mayField(Auth.user, entity, f)) continue;
        if (f.showIf && !f.showIf[1].includes(rec[f.showIf[0]])) continue;
        /* a box that is only ever ticked says nothing when it is not */
        if (f.quiet && !v) continue;
        if (f.n === 'consent') { box.append(h('div', null, h('dt', null, t('consentDate')), h('dd', null, rec.consent_date ? g.I18N.date(rec.consent_date) : t('yes')))); continue; }
        /* a member of staff whose record this login does not have: the office's list of names, or nothing */
        let known = null;
        if (f.ref === 'staff' && !DB.get('staff', v)) {
          known = ((DB.remote && DB.remote.staffList) || []).find(x => x.id === v);
          if (!known) continue;
        }
        /* a parent this login may not see is left out, not shown as a dash */
        if (f.ref === 'guardians' && (!DB.get('guardians', v) || (role() === 'parent' && v !== Auth.user.guardian_id))) continue;
        let out;
        if (f.type === 'image') out = f.pii && !open ? h('span', null, '🔒 ' + t('hidden')) : h('button', { type: 'button', class: 'imgbtn', 'aria-label': t('photo') + ': ' + fieldLabel(f), onclick: () => { beep('click'); tap(f); } }, h('img', { class: 'doc', src: v, alt: fieldLabel(f) }));
        else if (f.type === 'mobile' && !(f.pii && !open)) out = g.UI.phone(v);
        /* a choice or a long note would give itself away by its last letters */
        else if (f.pii && !open) out = h('span', { class: 'masked' }, ['select', 'bool', 'area'].includes(f.type) ? '••••' : mask(v));
        else out = known ? known.name : labelled(entity, f.n, rec);
        box.append(h('div', null, h('dt', null, fieldLabel(f)), h('dd', null, out)));
      }
    }
    paint();
    const eye = hasPrivate && mayReveal(entity, rec) ? btn('🙈', t('showPrivate'), e => {
      open = !open; beep('pop');
      e.currentTarget.firstChild.textContent = open ? '🐵' : '🙈';
      e.currentTarget.lastChild.textContent = open ? t('hidePrivate') : t('showPrivate');
      paint();
    }, 'soft', { id: 'piiBtn' }) : null;
    return h('div', null, box, locked && !(opt && opt.noNote) ? h('p', { class: 'note' }, '🔒 ' + t('needsPermission')) : null, eye ? h('div', { class: 'actions' }, eye) : null);
  }

  /* a receipt is never deleted; cancelling it needs a reason, which stays with it */
  function cancelReceipt(rec, done) {
    const f = form([{ n: 'cancel_reason', type: 'text', l: 'cancelReason', r: 1, max: 80 }], {}, { isNew: true });
    const m = modal({ icon: '❌', title: t('cancelReceipt') + ' · ' + rec.receipt_no, body: h('div', null, h('p', null, t('cancelReceiptText')), f.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '❌', label: t('cancelReceipt'), kind: 'danger', id: 'cancelGo', run: async () => {
        f.refresh();
        if (!f.ok) { beep('err'); return false; }
        await DB.update('payments', rec.id, { cancelled: true, cancel_reason: f.values().cancel_reason });
        beep('del'); toast(t('cancelled'), '❌'); done();
      } }] });
    const ok = m.box.querySelector('#cancelGo');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
    setTimeout(() => f.first().focus(), 60);
  }

  const EXTRA = {
    certificates: (rec) => [{ icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.certificate(rec); return false; } }],
    payments: (rec, done) => [
      { icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.receipt(rec); return false; } },
      !rec.cancelled && isBoss() && !DB.pastYear() ? { icon: '❌', label: t('cancelReceipt'), kind: 'danger', id: 'cancelReceipt', run: () => { cancelReceipt(rec, done); return false; } } : null],
    enquiries: (rec, done) => [can('students', 'c') && rec.status !== 'admitted' ? { icon: '🎒', label: t('admit'), kind: 'primary', run: () => { g.Modules.admit(rec, done); } } : null],
    leaves: (rec, done) => {
      return mayDecideLeave(rec) && rec.status === 'pending' ? [
        { icon: '👎', label: t('o_rejected'), kind: 'soft', run: async () => { await DB.update('leaves', rec.id, { status: 'rejected', decided_by: Auth.user.name }); saved(); done(); } },
        { icon: '👍', label: t('o_approved'), kind: 'primary', run: async () => { await DB.update('leaves', rec.id, { status: 'approved', decided_by: Auth.user.name }); await markLeave(rec); saved(); done(); } }
      ] : [];
    },
    users: (rec, done) => [!DB.remote && can('users', 'u') && (role() === 'super_admin' || rec.role !== 'super_admin') ? { icon: '🔑', label: t('newPassword'), kind: 'soft', run: () => { passwordFor(rec); return false; } } : null,
      DB.remote && isBoss() && rec.role !== 'super_admin' && rec.id !== Auth.user.id ? { icon: '🔑', label: t('newPassword'), kind: 'soft', id: 'newPwBtn', run: () => { g.Access.newPassword(rec); return false; } } : null,
      rec.status === 'pending' && can('users', 'u') ? { icon: '👍', label: t('approve'), kind: 'primary', run: () => { edit('users', Object.assign({}, rec, { status: 'active' }), done, { id: rec.id }); } } : null],
    students: (rec) => [{ icon: '👀', label: t('moreDetails'), kind: 'primary', run: () => { g.App.go('student-' + rec.id); } }]
  };

  /* a child's leave: the class teacher or an admin; a leave of staff: an admin only */
  const mayDecideLeave = rec => !DB.pastYear() && (isBoss() || (role() === 'teacher' && rec.person === 'student' && mine().classStudents.includes(rec.student_id)));

  /* days of leave a member of staff has used and asked for in this school year (Sundays are not counted) */
  function leaveBalance(staffId) {
    const y = DB.current() || {};
    const days = (from, to) => { let n = 0; const d = new Date(from + 'T00:00'); for (let i = 0; i < 400 && U.ymd(d) <= to; i++, d.setDate(d.getDate() + 1)) if (d.getDay() !== 0) n++; return n; };
    const theirs = DB.all('leaves').filter(x => x.person === 'staff' && x.staff_id === staffId && x.active !== false && (!y.start_date || (x.from_date >= y.start_date && x.from_date <= y.end_date)));
    return DB.all('leave_types').filter(type => type.active !== false || theirs.some(x => x.leave_type_id === type.id)).map(type => {
      const of = status => theirs.filter(x => x.leave_type_id === type.id && x.status === status).reduce((n, x) => n + days(x.from_date, x.to_date), 0);
      return { type, used: of('approved'), asked: of('pending') };
    });
  }
  function balancePanel(staffId) {
    const list = leaveBalance(staffId);
    if (!list.length || !can('leaves', 'r')) return null;
    return h('section', { class: 'balance' }, h('h3', null, icon('🌴'), ' ', t('leaveBalance')), h('ul', null, list.map(b => h('li', null,
      h('span', null, tv(b.type.name) + (b.type.active === false ? ' 🚫' : '')),
      h('b', null, b.type.days ? t('leftOf', { left: Math.max(0, b.type.days - b.used), days: b.type.days }) : t('usedDays', { n: b.used })),
      b.asked ? h('small', null, t('o_pending') + ': ' + b.asked) : null))));
  }

  async function markLeave(leave) {
    if (leave.person !== 'student') return;
    const d = new Date(leave.from_date + 'T00:00');
    for (let i = 0; i < 31 && U.ymd(d) <= leave.to_date; i++, d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 0) continue;
      const date = U.ymd(d), old = DB.one('student_attendance', { student_id: leave.student_id, date });
      if (old) await DB.update('student_attendance', old.id, { status: 'L' }, { quiet: true });
      else await DB.insert('student_attendance', { student_id: leave.student_id, date, status: 'L' }, { quiet: true });
    }
  }

  function detail(entity, rec, after) {
    const def = S.E[entity];
    const done = () => { m.close(); if (after) after(); };
    const own = rec.by_user === Auth.user.id;
    const locked = entity === 'users' && rec.role === 'super_admin' && role() !== 'super_admin';
    /* teachers and office staff change only the notices they wrote themselves */
    const theirs = (def.mineToEdit || []).includes(role()) && !own;
    /* a leave is changed by an admin, or by whoever asked, while nobody has answered it */
    const answered = entity === 'leaves' && !isBoss() && !(own && rec.status === 'pending');
    const mayEdit = can(entity, 'u') && !locked && !theirs && !answered && !rec.cancelled && entity !== 'payments';
    const self = entity === 'users' && rec.id === Auth.user.id;
    const running = entity === 'sessions' && !!rec.is_current;
    const actions = [
      ...((EXTRA[entity] && EXTRA[entity](rec, done)) || []).filter(Boolean),
      mayEdit ? { icon: '✏️', label: t('edit'), kind: 'soft', id: 'editBtn', run: () => { m.close(); edit(entity, rec, after); return false; } } : null,
      mayEdit && !self && !(running && rec.active !== false) && !(entity === 'leaves' && !isBoss()) ? { icon: rec.active === false ? '✅' : '🚫', label: rec.active === false ? t('enable') : t('disable'), kind: 'soft', id: 'toggleBtn', run: () => { toggleActive(entity, rec, done); return false; } } : null,
      (can(entity, 'd') || (own && entity === 'leaves' && rec.status === 'pending' && !DB.pastYear())) && !def.keep && !locked && !theirs && !self && !running && !(entity === 'users' && DB.remote) ? { icon: '🗑️', label: t('delete'), kind: 'danger', id: 'deleteBtn', run: () => { removeFlow(entity, rec, done); return false; } } : null
    ].filter(Boolean);
    beep('click');
    /* for people the picture stands at the top and can be changed right there */
    const person = PEOPLE.includes(entity);
    const body = h('div');
    const paintBody = () => {
      const now = DB.get(entity, rec.id) || rec;
      clear(body);
      if (person && (now.photo || mayEdit)) body.append(h('div', { class: 'facewrap' }, personFace(entity, rec.id, def.icon, () => { paintBody(); if (after) after(); })));
      body.append(details(entity, now, { skip: person ? ['photo'] : [], after }));
      if (running && can(entity, 'u')) body.append(h('p', { class: 'note' }, '🔒 ' + t('runningYear')));
      if (entity === 'payments' && now.cancelled && now.cancel_reason) body.append(h('p', { class: 'note warn' }, '❌ ' + t('cancelReason') + ': ' + now.cancel_reason));
      if (entity === 'complaints') body.append(h('p', { class: 'note' }, '🗨️ ' + [nameOfUser(now.by_user), now.created_at ? g.I18N.date(U.ymd(new Date(now.created_at))) : ''].filter(Boolean).join(' · ')));
      if (entity === 'leaves' && now.person === 'student') body.append(h('p', { class: 'note' }, '🎒 ' + classOf(DB.get('students', now.student_id))));
      const panels = [];
      if (entity === 'leaves' && now.person === 'staff' && (isBoss() || now.staff_id === Auth.user.staff_id)) panels.push(balancePanel(now.staff_id));
      if (entity === 'staff' && (isBoss() || now.id === Auth.user.staff_id)) panels.push(g.Modules.workPanel(now, () => { paintBody(); if (after) after(); }), balancePanel(now.id));
      /* their scanned papers: ID proof, degree, experience letter */
      if ((entity === 'staff' || entity === 'guardians') && can('documents', 'r') && mayReveal(entity, now) && (!S.withheld(Auth.user, 'documents') || now.id === Auth.user.staff_id)) {
        const kind = entity === 'staff' ? 'staff' : 'guardian';
        panels.push(h('section', { class: 'papers' }, h('h4', null, icon('📎'), ' ', t('documents')), g.Family.docsBox({ owner: { [kind + '_id']: now.id }, kinds: g.Family.PAPERS[kind] })));
      }
      body.append(...panels.filter(Boolean));
    };
    paintBody();
    const m = modal({ icon: person && (rec.photo || mayEdit) ? null : def.icon, title: title(entity, rec), body, actions });
    return m;
  }

  /* ---------- delete or disable ---------- */
  const refList = refs => h('ul', { class: 'refs' }, refs.map(r => h('li', null, icon(S.E[r.entity].icon), ' ', r.n + ' × ' + t(S.E[r.entity].label))));

  /* "Class 3", not a bare 3, in a warning */
  const callIt = (entity, rec) => (entity === 'classes' || entity === 'sections' ? t('class') + ' ' : '') + title(entity, rec);

  async function removeFlow(entity, rec, done) {
    const name = callIt(entity, rec);
    const refs = DB.refs(entity, rec.id);
    if (refs.length) {
      beep('err');
      modal({ icon: '🛑', title: t('cannotDelete', { name }), fun: 'shake', body: h('div', null, h('p', null, t('inUseText')), refList(DB.people(entity, rec.id).concat(refs)), h('p', null, t('disableInstead'))),
        actions: [
          { icon: '✖️', label: t('close') },
          rec.active !== false && can(entity, 'u') ? { icon: '🚫', label: t('disable'), kind: 'primary', id: 'disableBtn', run: () => { toggleActive(entity, rec, done); } } : null
        ].filter(Boolean) });
      return;
    }
    if (!(await confirm(t('deleteAsk', { name }), t('deleteText'), { icon: '🙀', danger: true, yes: t('delete'), yesIcon: '🗑️' }))) return;
    try {
      await DB.remove(entity, rec.id);
    } catch (e) {
      if (e.code === 'in_use') return oops(t('cannotDelete', { name }), t('inUseText'));
      throw e;
    }
    beep('del'); toast(t('deleted'), '🗑️'); done();
  }

  async function toggleActive(entity, rec, done) {
    const on = rec.active === false;
    const fees = ['students', 'fee_heads', 'routes'].includes(entity) && can('payments', 'r');
    let plan = null; /* who takes over a leaving person's classes and duties */
    if (!on && entity === 'staff' && can('sections', 'u') && can('timetable', 'u') && DB.live('staff').some(x => x.id !== rec.id) && g.Modules.workOf(rec.id).length) {
      const login = DB.where('users', { staff_id: rec.id }).find(u => u.active !== false && u.id !== Auth.user.id);
      plan = await g.Modules.askTakeOver(rec, { off: true, note: login ? '🔐 ' + t('loginOff', { role: t('o_' + login.role) }) : '' });
      if (!plan) return;
    } else if (!on) {
      /* say first who and what is under it, what money is still owed, and what stops from now */
      const under = DB.people(entity, rec.id).concat(DB.refs(entity, rec.id));
      const due = fees && entity === 'students' ? g.Fees.ledger(rec).balance : 0;
      const ok = await confirm(t('disableAsk', { name: callIt(entity, rec) }),
        h('div', null, under.length ? h('p', null, t('disableUsed')) : null, under.length ? refList(under) : null, h('p', null, t('disableText')),
          due > 0 ? h('p', { class: 'note warn', id: 'offDue' }, '💰 ' + t('offDue', { amount: money(due) })) : null, fees ? h('p', null, t('offFees')) : null),
        { icon: '⚠️', yes: t('disable'), yesIcon: '🚫' });
      if (!ok) return;
    } else if (fees && entity === 'students') {
      /* switching a child back on counts the months in between again: say how much first */
      const more = g.Fees.ledger(Object.assign({}, rec, { active: true, disabled_on: null })).balance - g.Fees.ledger(rec).balance;
      if (more > 0 && !(await confirm(t('enableAsk', { name: title(entity, rec) }), t('onAdds', { amount: money(more) }), { icon: '💰', yes: t('enable'), yesIcon: '✅' }))) return;
    }
    await DB.setActive(entity, rec.id, on);
    /* a person's login follows the person */
    const link = { students: 'student_id', staff: 'staff_id', guardians: 'guardian_id' }[entity];
    if (link) for (const u of DB.where('users', { [link]: rec.id })) if (u.id !== Auth.user.id) await DB.setActive('users', u.id, on);
    beep(on ? 'ok' : 'del');
    toast(on ? t('enabled') : t('disabledDone'), on ? '✅' : '🚫');
    if (plan) await g.Modules.giveWork(rec, plan);
    done();
  }

  /* ---------- add and edit ---------- */
  const nextNo = (table, field, prefix, width) => {
    const top = DB.all(table).reduce((n, r) => { const m = String(r[field] || '').match(/(\d+)$/); return m ? Math.max(n, Number(m[1])) : n; }, 0);
    return prefix + String(top + 1).padStart(width, '0');
  };
  const OWNERS = ['student_id', 'guardian_id', 'staff_id']; /* whose paper it is: one of these */
  const HOOKS = {
    documents: { check: v => (OWNERS.filter(n => v[n]).length === 1 ? null : t('oneOwner')) },
    /* admission and roll numbers are the app's to give; if another device took one meanwhile, the next ones */
    students: { numbers: v => ({ adm_no: g.Calc.nextAdm(DB.all('students')), roll_no: g.Calc.nextRoll(DB.all('students'), v.section_id) }),
      defaults: () => ({ adm_no: g.Calc.nextAdm(DB.all('students')), join_date: U.today() }) },
    staff: { auto: 'emp_code', defaults: () => ({ emp_code: nextNo('staff', 'emp_code', 'E', 3), join_date: U.today() }),
      after: async (rec, isNew) => { if (isNew) await g.Modules.offerWork(rec); } },
    certificates: {
      auto: 'number',
      defaults: () => ({ number: nextNo('certificates', 'number', 'C-', 4) }),
      fill: v => { if (v.kind === 'tc' && !v.left_date) v.left_date = v.date; },
      /* a transfer certificate ends the child's time here: say first what is still to be paid */
      warn: async v => {
        const s = v.kind === 'tc' && DB.get('students', v.student_id);
        const due = s ? g.Fees.ledger(s).balance : 0;
        return !(due > 0) || confirm(t('tcDues', { amount: g.I18N.money(due) }), t('tcDuesText'), { icon: '💰', danger: true, yes: t('giveTc'), yesIcon: '📜' });
      },
      after: async (rec, isNew) => {
        if (!isNew || rec.kind !== 'tc') return;
        const s = DB.get('students', rec.student_id);
        if (s && s.active !== false && (await confirm(t('tcLeaveAsk'), s.name, { icon: '🎓' }))) await DB.setActive('students', s.id, false);
      }
    },
    vehicles: {
      /* the driver chosen from the staff gives the bus their name and number */
      fill: v => { const s = v.staff_id && DB.get('staff', v.staff_id); if (s) { if (!v.driver) v.driver = s.name; if (!v.driver_mobile) v.driver_mobile = s.mobile; } }
    },
    stock_moves: {
      check: (v) => { const i = DB.get('items', v.item_id); return i && Number(i.qty) + Number(v.qty) < 0 ? t('notEnoughStock') : null; },
      after: async (rec, isNew) => { const i = DB.get('items', rec.item_id); if (isNew && i) await DB.update('items', i.id, { qty: Number(i.qty || 0) + Number(rec.qty) }, { quiet: true }); }
    },
    issues: {
      check: (v, old) => {
        const b = DB.get('books', v.book_id);
        const out = DB.all('issues').filter(x => x.book_id === v.book_id && !x.return_date && (!old || x.id !== old.id)).length;
        return b && !v.return_date && out >= Number(b.copies) ? t('noCopy') : null;
      }
    },
    allocations: {
      check: (v, old) => {
        const room = DB.get('rooms', v.room_id);
        const inside = DB.all('allocations').filter(x => x.room_id === v.room_id && !x.to_date && (!old || x.id !== old.id)).length;
        return room && !v.to_date && inside >= Number(room.capacity) ? t('roomFull') : null;
      }
    },
    fee_structure: {}, sessions: {
      check: (v, old) => {
        if (v.is_current && old && old.active === false) return t('enableFirst');
        return old && old.is_current && !v.is_current && !DB.all('sessions').some(s => s.id !== old.id && s.is_current) ? t('keepCurrent') : null;
      },
      /* a new year gets the fee rates of the last one; making a year current moves everyone by its list */
      after: async (rec, isNew) => {
        if (rec.is_current && DB.live('sessions').some(s => s.is_current && s.id !== rec.id)) await g.Modules.startSession(rec.id);
        else if (isNew) await g.Modules.copyRates(rec);
      }
    },
    users: {
      after: async (rec, isNew) => { if (isNew && !DB.remote) passwordFor(rec); }
    }
  };

  function passwordFor(user) {
    const f = form([{ n: 'password', type: 'password', r: 1, strong: 1, suggest: 1 }], {}, { isNew: true });
    const m = modal({ icon: '🔑', title: t('passwordFor', { name: user.name }), body: f.el, actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'pwSave', run: async () => { if (!f.ok) { beep('err'); return false; } if (DB.remote) await g.Remote.changePassword(f.values().password); else await Auth.setPassword(user.id, f.values().password); saved(t('passwordChanged')); } }] });
    const ok = m.box.querySelector('#pwSave');
    f.onchange = v => { ok.disabled = !v; };
    ok.disabled = !f.ok;
  }

  /* what this person may not choose on a form */
  function formRules(entity, rec) {
    const hide = [], fixed = {};
    const r = role();
    if (entity === 'leaves') {
      /* the answer is given with the Approve and Reject buttons; only an admin sets it on the form */
      if (!isBoss()) hide.push('status');
      const classTeacher = r === 'teacher' && mine().classStudents.length > 0;
      if (r === 'parent' || r === 'student') { fixed.person = 'student'; hide.push('person', 'staff_id'); }
      else if (rec && !isBoss()) hide.push('person', 'staff_id', 'student_id');
      else if (!rec && !isBoss() && !classTeacher) { fixed.person = 'staff'; fixed.staff_id = Auth.user.staff_id; hide.push('person', 'staff_id', 'student_id'); }
    }
    if (entity === 'complaints' && !can('complaints', 'u')) hide.push('status', 'reply');
    if (entity === 'users') hide.push('school_id'); /* a login belongs to the school on screen */
    /* details this person may not see are not on the form for an existing record, so they stay as they are;
       while adding a new one they can be typed in */
    if (rec) for (const f of S.E[entity].fields) if (!S.mayField(Auth.user, entity, f)) hide.push(f.n);
    return { hide, fixed };
  }
  const optionFilter = entity => (f, v) => !(entity === 'users' && f.n === 'role' && v === 'super_admin' && role() !== 'super_admin');
  const scopeFor = entity => (table, row) => {
    if (['parent', 'student'].includes(role())) return table !== 'students' || mine().studentIds.includes(row.id);
    /* a class teacher asks leave for a child of that class, or for themselves */
    if (entity === 'leaves' && !isBoss()) {
      if (table === 'students') return mine().classStudents.includes(row.id);
      if (table === 'staff') return row.id === Auth.user.staff_id;
    }
    return true;
  };
  /* A switched-off class or section takes nobody new; the children still in it go on getting homework, exams and notices. */
  const openFor = entity => (f, r) => {
    if (f.ref === 'sections') return entity === 'students' ? g.Modules.takesNew(r) : g.Modules.inUse(r);
    if (f.ref === 'classes') return ['sections', 'enquiries'].includes(entity) ? r.active !== false : g.Modules.classInUse(r);
    return r.active !== false;
  };

  /* a number we filled in ourselves may be changed if it got taken meanwhile; a typed one may not */
  async function insertOne(entity, hook, values, start) {
    try {
      if (hook.numbers) return await DB.insertNumbered(entity, null, () => hook.numbers(values), values);
      return hook.auto && values[hook.auto] === start[hook.auto]
        ? await DB.insertNumbered(entity, hook.auto, () => hook.defaults()[hook.auto], values)
        : await DB.insert(entity, values);
    } catch (e) {
      /* the first press did reach the database, only its answer was lost */
      if (!DB.remote || e.code !== '23505' || !/_pkey/.test(e.raw || '')) throw e;
      await DB.remote.reloadTable(entity);
      const out = DB.get(entity, values.id);
      if (!out) throw e;
      return out;
    }
  }

  function edit(entity, rec, after, opt) {
    /* a child is admitted with father, mother and guardian on one form */
    if (entity === 'students') return g.Family.edit(rec, after, opt);
    const def = S.E[entity];
    opt = opt || {};
    const isNew = !rec;
    const hook = HOOKS[entity] || {};
    const rules = formRules(entity, rec);
    const start = rec ? Object.assign({}, rec) : Object.assign({}, hook.defaults ? hook.defaults() : {}, rules.fixed, opt.preset || {});
    if (isNew) for (const f of def.fields) if (start[f.n] === undefined && f.d !== undefined) start[f.n] = f.d === 'today' ? U.today() : f.d === 'now' ? U.nowTime() : f.d;
    /* a paper is of one child, parent or member of staff: choosing one puts the other two away */
    const fields = entity !== 'documents' ? def.fields : def.fields.map(x => (OWNERS.includes(x.n) ? Object.assign({}, x, { showIf: [x.n, (v, all) => OWNERS.every(n => n === x.n || !all[n])] }) : x));
    const f = form(fields, start, { isNew, hide: rules.hide, optionFilter: optionFilter(entity), scope: scopeFor(entity), open: openFor(entity) });
    /* this form makes one record: a second Save finds the first one under the same number */
    const newId = isNew ? U.uid() : '';
    let busy = false;
    const submit = async () => {
      if (busy) return false;
      busy = true;
      try { return await save1(); } finally { busy = false; }
    };
    const save1 = async () => {
      if (!todo.go()) return false;
      const values = Object.assign({}, isNew ? rules.fixed : {}, f.values());
      /* a date sheet belongs to a school year */
      if (['exam_schedule', 'fee_structure', 'concessions'].includes(entity)) values.session_id = rec ? rec.session_id || null : (listState[entity] && listState[entity].year) || (DB.year() || {}).id || null;
      /* approving a sign-up that named no school takes the person into this one */
      if (entity === 'users' && !isNew && !rec.school_id && (values.role || rec.role) !== 'super_admin') values.school_id = DB.sid();
      if (hook.fill) hook.fill(values, rec);
      /* a leave is of one person: the box for the other one is put away; who is not asked is the one asking */
      if (entity === 'leaves' && values.person) {
        if (values.person === 'staff') { values.student_id = ''; if (!values.staff_id && !isBoss()) values.staff_id = Auth.user.staff_id; }
        else values.staff_id = '';
      }
      const clash = DB.clash(entity, values, rec ? rec.id : newId);
      if (clash) { f.setError(clash, t('errUnique')); beep('err'); return false; }
      const problem = hook.check && hook.check(values, rec);
      if (problem) { await oops(t('oops'), problem); return false; }
      if (isNew && hook.warn && !(await hook.warn(values))) return false;
      let out;
      if (isNew) {
        values.id = newId;
        if (entity === 'complaints' || entity === 'leaves') values.by_user = Auth.user.id;
        if (entity === 'complaints' && !values.status) values.status = 'open';
        if (entity === 'leaves' && !values.status) values.status = 'pending';
        out = await insertOne(entity, hook, values, start);
      } else out = await DB.update(entity, opt.id || rec.id, values);
      m.close();
      if (isNew) { beep('win'); g.UI.confetti(); toast(t('added'), def.icon); } else saved();
      if (hook.after) await hook.after(out, isNew);
      if (after) after(out);
      return false;
    };
    /* Save can always be pressed: what is missing is named above it, and the first such box gets the cursor */
    const todo = g.UI.todo(() => [f]);
    const m = modal({ icon: def.icon, title: t(isNew ? 'addNew' : 'editThing', { what: t(def.one) }), body: h('div', null, f.el, todo.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'saveBtn', run: submit }] });
    const save = m.box.querySelector('#saveBtn');
    f.onchange = () => { save.classList.toggle('pending', !todo.update()); };
    f.onenter = submit;
    f.onchange();
    setTimeout(() => f.first() && f.first().focus(), 60);
    return m;
  }

  /* ---------- search ---------- */
  /* what can be searched, and the words that say what to type for each */
  const KINDS = [['students', () => t('sh_students')], ['guardians', () => t('sh_guardians')], ['staff', () => t('sh_staff')], ['books', () => t('sh_books')], ['enquiries', () => t('sh_enquiries')]];
  const findState = { user: '', q: '', pick: '', limit: 30 }; /* kept, so that coming back from a record shows the same search */
  const haystack = (entity, r) => [title(entity, r), subLine(entity, r), r.mobile, r.emp_code, r.adm_no, r.isbn, r.parent_name].filter(Boolean).join(' ').toLowerCase();

  /* one tap answers to what an office is asked every day; a list with nothing in it is not offered */
  function quickFinds() {
    const r = role(), family = r === 'parent' || r === 'student', today = U.today(), list = [];
    const add = (id, ic, label, rows) => { if (rows.length) list.push({ id, ic, label, rows }); };
    if (!DB.pastYear() && !family) {
      if (can('payments', 'r') && (isBoss() || r === 'staff')) add('fees', '💰', t('qfFees'), scoped('students', g.Modules.billed()).map(s => ({ s, due: g.Fees.ledger(s).balance })).filter(x => x.due > 0).sort((a, b) => b.due - a.due));
      if (can('student_attendance', 'r')) {
        const away = new Set(scoped('student_attendance', DB.where('student_attendance', { date: today })).filter(x => x.status === 'A').map(x => x.student_id));
        add('absent', '🙋', t('qfAbsent'), sortRows('students', scoped('students', DB.live('students')).filter(s => away.has(s.id))));
      }
      add('born', '🎂', t('birthdays'), g.Modules.birthdays(today));
    }
    if (can('issues', 'r')) add('books', '📚', t('qfBooks'), scoped('issues', DB.live('issues')).filter(x => !x.return_date).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))));
    if (can('leaves', 'r') && (isBoss() || r === 'teacher')) add('leaves', '🏖️', t('qfLeaves'), scoped('leaves', DB.live('leaves')).filter(x => x.status === 'pending' && mayDecideLeave(x)));
    return list;
  }

  function search(root) {
    if (findState.user !== Auth.user.id + DB.sid()) Object.assign(findState, { user: Auth.user.id + DB.sid(), q: '', pick: '', limit: 30 });
    const state = findState, wide = !!(g.matchMedia && g.matchMedia('(min-width: 760px)').matches);
    const kinds = KINDS.filter(([e]) => can(e, 'r')).map(([e, hint]) => {
      const rows = scoped(e, DB.all(e));
      return { e, hint: hint(), rows, live: rows.filter(r => r.active !== false) };
    }).filter(k => k.rows.length || isBoss());
    const finds = quickFinds();
    if (!kinds.some(k => k.e === state.pick) && !finds.some(q => 'q:' + q.id === state.pick)) state.pick = '';

    /* the last few records opened from here, on this device (only their numbers are kept) */
    const recentKey = 'recent:' + Auth.user.id;
    const remember = (entity, id) => { const key = entity + ':' + id; DB.setMeta(recentKey, [key].concat(DB.meta(recentKey, []).filter(x => x !== key)).slice(0, 6)); };
    const recent = () => DB.meta(recentKey, []).map(k => {
      const [entity, id] = k.split(':');
      const kind = kinds.find(x => x.e === entity), rec = kind && kind.rows.find(r => r.id === id);
      return rec ? [entity, rec] : null;
    }).filter(Boolean);

    const open = (entity, r) => { remember(entity, r.id); if (entity === 'students') g.App.go('student-' + r.id); else detail(entity, r, () => g.App.route(true)); };
    const card = (entity, r) => rowCard(entity, r, () => open(entity, r));
    /* how each quick list draws its lines */
    const LINE = {
      fees: x => { const el = rowCard('students', x.s, () => g.App.go('student-' + x.s.id + '-fees')); el.insertBefore(h('span', { class: 'chip warn' }, g.I18N.money(x.due)), el.lastChild); return el; },
      absent: s => card('students', s),
      born: x => h('button', { type: 'button', class: 'row', 'data-id': x.person.id, onclick: () => { beep('click'); x.open(); } }, avatar(x.person, x.at ? '🎂' : '🥳'),
        h('span', { class: 'grow' }, h('strong', null, x.person.name), h('small', null, x.sub)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›')),
      books: x => rowCard('issues', x, () => detail('issues', x, () => g.App.route(true))),
      leaves: x => rowCard('leaves', x, () => detail('leaves', x, () => g.App.route(true)))
    };
    const textOf = { fees: x => haystack('students', x.s), absent: s => haystack('students', s), born: x => (x.person.name + ' ' + x.sub).toLowerCase(), books: x => haystack('issues', x), leaves: x => haystack('leaves', x) };

    const input = h('input', { id: 'globalSearch', type: 'search', autocomplete: 'off', placeholder: t('searchAll'), 'aria-label': t('searchAll'), value: state.q,
      oninput: () => { state.q = input.value; state.limit = 30; paint(); } });
    const body = h('div', { class: 'stack' });
    function choose(pick) {
      beep('pop');
      state.pick = state.pick === pick ? '' : pick;
      if (!state.pick) { state.q = ''; input.value = ''; }
      state.limit = 30;
      paint();
      if (wide) input.focus();
    }

    /* before anything is typed: what there is to search */
    function welcome() {
      const out = [];
      if (kinds.length) {
        const box = h('div', { class: 'kinds' }, kinds.map(k => h('button', { type: 'button', class: 'kind ' + k.e, 'data-kind': k.e, onclick: () => choose(k.e) },
          h('span', { class: 'tic', 'aria-hidden': 'true' }, S.E[k.e].icon), h('span', { class: 'what' }, h('strong', null, t(S.E[k.e].label)), h('small', null, k.hint)),
          h('span', { class: 'tally' }, String(k.live.length)))));
        box.style.setProperty('--n', kinds.length);
        out.push(h('h3', null, t('whatSearch')), h('div', { class: 'kindbox' }, box));
      }
      const two = ['fees', 'studentAttendance', 'timetable', 'notices'].filter(k => visible().some(m => m.label === k)).slice(0, 2);
      if (two.length === 2) out.push(h('p', { class: 'tip' }, icon('💡'), ' ', t('pageTip', { a: t(two[0]), b: t(two[1]) })));
      if (finds.length) out.push(h('h3', null, icon('⚡'), ' ', t('quickFinds')), h('div', { class: 'chips quick' }, finds.map(q =>
        h('button', { type: 'button', class: 'pickchip', 'data-quick': q.id, onclick: () => choose('q:' + q.id) }, q.ic + ' ' + q.label, h('b', null, String(q.rows.length))))));
      const seen = recent();
      if (seen.length) out.push(h('h3', null, icon('🕘'), ' ', t('recentOpen')), h('div', { class: 'rows' }, seen.map(([e, r]) => card(e, r))));
      return out;
    }

    function group(heading, rows, draw, more) {
      const out = [h('h3', null, heading, ' ', h('span', { class: 'tally' }, String(rows.length))), h('div', { class: 'rows' }, rows.slice(0, more ? 8 : state.limit).map(draw))];
      if (rows.length > (more ? 8 : state.limit)) out.push(btn('⬇️', t('showMore'), more || (() => { state.limit += 30; paint(); }), 'soft wide'));
      return out;
    }

    function results(words) {
      const has = text => words.every(w => text.includes(w));
      const find = finds.find(q => 'q:' + q.id === state.pick), one = kinds.find(k => k.e === state.pick);
      const chip = (id, label, on) => h('button', { type: 'button', class: 'pickchip' + (on ? ' on' : ''), 'data-filter': id, 'aria-pressed': String(on), onclick: () => choose(id) }, label);
      const out = [h('div', { class: 'chips quick filters' },
        h('button', { type: 'button', class: 'pickchip', id: 'findBack', 'aria-label': t('close'), title: t('close'), onclick: () => { state.pick = ''; state.q = ''; input.value = ''; beep('pop'); paint(); } }, '✖️'),
        find ? chip('q:' + find.id, find.ic + ' ' + find.label, true) : kinds.map(k => chip(k.e, S.E[k.e].icon + ' ' + t(S.E[k.e].label), state.pick === k.e)))];
      let n = 0;
      if (find) {
        const rows = find.rows.filter(x => has(textOf[find.id](x)));
        n = rows.length;
        if (n) out.push(...group(find.ic + ' ' + find.label, rows, LINE[find.id]));
      } else {
        if (!one && words.length) {
          const pages = visible().filter(m => has((t(m.label) + ' ' + m.id).toLowerCase())).slice(0, 6);
          n += pages.length;
          if (pages.length) out.push(h('h3', null, icon('📄'), ' ', t('pages')), h('div', { class: 'rows' }, pages.map(m =>
            h('button', { type: 'button', class: 'row page-hit', 'data-go': m.route, onclick: () => { beep('click'); g.App.go(m.route); } },
              h('span', { class: 'avatar', 'aria-hidden': 'true' }, m.icon), h('span', { class: 'grow' }, h('strong', null, t(m.label))), h('span', { class: 'chip' }, t('open')), h('span', { class: 'go', 'aria-hidden': 'true' }, '›')))));
        }
        for (const k of one ? [one] : kinds) {
          const rows = words.length ? k.rows.filter(r => has(haystack(k.e, r))) : sortRows(k.e, k.live.slice());
          if (!rows.length) continue;
          n += rows.length;
          out.push(...group(S.E[k.e].icon + ' ' + t(S.E[k.e].label), rows, r => card(k.e, r), one ? null : () => choose(k.e)));
        }
      }
      if (!n) out.push(state.q.trim() ? empty(t('noneFor', { q: state.q.trim() })) : empty(t('empty')), state.q.trim() ? h('p', { class: 'tip center' }, t('noneTip')) : null);
      return out;
    }

    function paint() {
      const q = state.q.trim().toLowerCase();
      /* without a list picked, one letter matches nearly everything: wait for two */
      const searching = !!state.pick || q.length >= 2;
      input.placeholder = (kinds.find(k => k.e === state.pick) || {}).hint || t('searchAll');
      clear(body);
      body.append(...[q.length === 1 && !state.pick ? h('p', { class: 'tip' }, icon('⌨️'), ' ', t('typeTwo')) : null]
        .concat(searching ? results(q.split(/\s+/).filter(Boolean)) : welcome()).flat().filter(Boolean));
    }
    paint();
    shell(root, { title: t('search'), icon: '🔍', body: h('div', { class: 'stack' }, h('label', { class: 'findbox' }, icon('🔍'), input), body) });
    if (wide) input.focus(); /* on a phone the keyboard would cover what there is to see */
  }

  /* ---------- my page ---------- */
  function me(root) {
    const u = Auth.user;
    const link = u.staff_id ? ['staff', u.staff_id] : u.guardian_id ? ['guardians', u.guardian_id] : u.student_id ? ['students', u.student_id] : null;
    const rec = link && DB.get(link[0], link[1]);
    const kid = u.role === 'student' ? rec : u.role === 'parent' ? mine().students[0] : null;
    const ask = rec && kid && g.Requests.mayAsk(kid) ? () => (u.role === 'student' ? g.Requests.askStudent(rec, () => me(root)) : g.Requests.askParent(kid, rec, () => me(root))) : null;
    const body = h('div', { class: 'stack' },
      h('section', { class: 'panel center' }, rec ? h('div', { class: 'facewrap' }, personFace(link[0], rec.id, '🐵', () => me(root))) : avatar(null, '🐵'), h('h2', null, u.name), h('p', null, h('span', { class: 'chip' }, t('o_' + u.role)), ' @' + (u.username || ''))),
      rec ? h('section', { class: 'panel' }, h('h3', null, icon(S.E[link[0]].icon), ' ', t('myRecord')), details(link[0], rec, { skip: ['photo'] })) : null,
      link && link[0] === 'staff' && rec ? balancePanel(rec.id) : null,
      h('div', { class: 'actions' },
        /* a family asks the school to change what is written about them */
        ask ? btn('✏️', t('changeDetails'), ask, 'primary big', { id: 'askMine' }) : null,
        btn('🔑', t('changePassword'), () => passwordFor(u), 'soft big'),
        btn('🛠️', t('settings'), () => g.App.go('do-settings'), 'soft big'),
        g.App.canInstall() ? btn('📲', t('installApp'), () => g.App.install(), 'soft big install') : null,
        btn('🚪', t('signOut'), () => g.App.askLogout(), 'danger big', { id: 'logoutBtn' })));
    shell(root, { title: t('me'), icon: '👤', body });
  }

  function welcome() {
    if (!Auth.user) return;
    const md = U.today().slice(5);
    const born = list => list.filter(x => x.dob && x.dob.slice(5) === md);
    const u = Auth.user;
    if (u.role === 'student') { const s = DB.get('students', u.student_id); if (s && born([s]).length) celebrate(t('happyBirthday'), s.name, '🎂'); return; }
    if (u.role === 'parent') { const kids = born(mine().students); if (kids.length) celebrate(t('happyBirthday'), kids.map(k => k.name).join(', '), '🎂'); return; }
    const all = born(DB.live('students')).concat(born(DB.live('staff')));
    if (all.length) celebrate(t('birthdayToday'), all.slice(0, 6).map(x => x.name).join(', '), '🎂');
  }

  function showScreen(root, page, a, rest) {
    if (page === 'cat') return category(root, a);
    if (page === 'list') return list(root, a);
    if (page === 'search') return search(root);
    if (page === 'me') return me(root);
    if (page === 'student') {
      /* an ID may itself have dashes, so only a tab's name is taken off the end */
      const parts = (rest ? a + '-' + rest : a || '').split('-');
      const tab = parts.length > 1 && /^(details|attendance|marks|fees|documents)$/.test(parts[parts.length - 1]) ? parts.pop() : '';
      return g.Modules.student(root, parts.join('-'), tab || undefined);
    }
    if (page === 'do') { const m = moduleById(a); if (m && m.show() && g.Modules[a]) return g.Modules[a](root); }
    return home(root);
  }

  g.Screens = { show: showScreen, openFor, formRules, scopeFor, insertOne, shell, paged, list, edit, detail, details, personFace, rowCard, sortRows, scoped, mine, can, isBoss, role, empty, ticker, welcome, removeFlow, toggleActive, markLeave, mayDecideLeave, openSchool, chooseSchool, openYear, chooseYear, inYear, HOOKS, MODULES, visible, tile, tileRow, nextNo, mayReveal, leaveBalance, balancePanel, rowTitle, subLine };
})(window);
