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
  const DATE_OF = { online_classes: 'date', homework: 'assigned', payments: 'date', expenses: 'date', salaries: 'month', leaves: 'from_date', certificates: 'date', events: 'date', notices: 'date',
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
    const routes = students.map(s => s.route_id).filter(Boolean);
    const vehicles = routes.map(id => (DB.get('routes', id) || {}).vehicle_id).filter(Boolean);
    /* a class teacher also sees the leaves and change requests of the children of that class */
    let classStudents = [];
    if (u.role === 'teacher' && u.staff_id) {
      const own = new Set(DB.all('sections').filter(x => x.teacher_id === u.staff_id).map(x => x.id));
      classStudents = DB.all('students').filter(x => own.has(x.section_id)).map(x => x.id);
    }
    return { students, studentIds: students.map(s => s.id), sections, classes, vehicles, routes, staffId: u.staff_id, guardianId: u.guardian_id, userId: u.id, classStudents };
  }
  const AUDIENCE = g.Calc.AUDIENCE;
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
      return rows.filter(x => x.by_user === Auth.user.id || g.Calc.meantFor(r, x, classes));
    }
    /* certificates: a family its children's, staff their own; the office writes the children's */
    if (entity === 'certificates') {
      if (isBoss()) return rows.slice();
      const u = Auth.user;
      if (r === 'staff') return rows.filter(x => !x.staff_id || x.staff_id === u.staff_id);
      if (r === 'parent' || r === 'student') { const kids = mine().studentIds; return rows.filter(x => x.student_id && kids.includes(x.student_id)); }
      return rows.filter(x => !!u.staff_id && x.staff_id === u.staff_id);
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
      own_route: x => m.routes.includes(x.id),
      by_user: x => x.by_user === m.userId,
      wish: x => m.studentIds.includes(x.student_id) || (!!m.staffId && x.staff_id === m.staffId),
      diary: x => (!x.student_id && m.sections.includes(x.section_id)) || m.studentIds.includes(x.student_id),
      early: x => x.by_user === m.userId || m.studentIds.includes(x.student_id),
      slip: x => !x.class_id || m.classes.includes(x.class_id),
      /* online the database has already kept a driver to the children of that bus */
      bus: x => (r === 'other' ? DB.remote || g.Modules.onMyBus(x.student_id) : m.studentIds.includes(x.student_id)),
      leave: x => x.by_user === m.userId || m.studentIds.includes(x.student_id) || (!!m.staffId && x.staff_id === m.staffId) || m.classStudents.includes(x.student_id),
      /* a family's own papers (a child also sees their parents'), and each member of staff their own */
      paper: x => x.by_user === m.userId || m.studentIds.includes(x.student_id) || (!!m.staffId && x.staff_id === m.staffId) ||
        (!!x.guardian_id && (x.guardian_id === m.guardianId || (r === 'student' && m.students.some(s => g.Calc.isParentOf(s, x.guardian_id))))),
      complaint: x => x.by_user === m.userId || (!!m.staffId && x.assigned_to === m.staffId) || !!Auth.user.complaint_incharge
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
    ent('online_classes'),
    act('quiz', 'study', '🧠', 'onlineTests', () => can('quizzes', 'r')),
    act('exams', 'study', '📝', 'examination', () => can('questions', 'r') || can('online_exams', 'r')),
    act('diary', 'study', '📔', 'diary', () => can('diary', 'r')),
    act('syllabus', 'study', '📑', 'syllabus', () => can('chapters', 'r')),
    act('stars', 'study', '⭐', 'stars', () => can('stars', 'r')),
    act('arrange', 'study', '🔁', 'arrangement', () => can('arrangements', 'c') && !DB.pastYear()),
    act('marks', 'study', '💯', 'marks', () => can('marks', 'r')),
    act('reportcard', 'study', '📄', 'reportCard', () => can('marks', 'r')),
    act('progress', 'study', '🌈', 'hpCard', () => can('hpc', 'r') && DB.all('classes').some(c => c.card_style === 'card_holistic')),
    ent('exam_schedule'),
    act('promote', 'study', '🎓', 'promotion', () => isBoss() && !DB.pastYear()),
    act('fees', 'money', '💰', 'fees', () => can('payments', 'r')),
    act('paywait', 'money', '⏳', 'moneyWaitingTitle', () => (g.Money.mayConfirm() || isBoss()) && !DB.pastYear()),
    act('classfees', 'money', '🧾', 'classFees', () => isBoss() && can('fee_structure', 'c')),
    act('claims', 'money', '📲', 'onlinePays', () => can('claims', 'u') && !DB.pastYear()),
    ent('payments'), ent('concessions'), ent('expenses'),
    act('daybook', 'money', '📒', 'dayBook', () => (isBoss() || role() === 'staff') && can('payments', 'r')),
    act('payroll', 'money', '💵', 'salaries', () => can('salaries', 'r')),
    ent('notices'),
    act('reminders', 'office', '📨', 'reminders', () => !DB.pastYear() && (isBoss() || role() === 'staff' || role() === 'teacher')),
    act('calendar', 'office', '📆', 'calendar', () => can('events', 'r')),
    act('gallery', 'office', '📸', 'gallery', () => can('events', 'r')),
    act('privacy', 'office', '🔒', 'privacyTitle', () => true),
    act('approvals', 'office', '📝', 'approvals', () => (isBoss() || role() === 'teacher') && can('requests', 'r')),
    act('myrequests', 'office', '📨', 'myRequests', () => (role() === 'parent' || role() === 'student' || (!isBoss() && !!Auth.user.staff_id)) && can('requests', 'r')),
    ent('leaves'), ent('early_pickups'), act('slips', 'office', '🎟️', 'permSlips', () => can('slips', 'r')), ent('complaints'), ent('enquiries'), ent('visitors'), ent('certificates'),
    act('idcards', 'office', '🪪', 'idCard', () => isBoss() || role() === 'staff'),
    act('gate', 'office', '🛂', 'gateCheck', () => ['super_admin', 'admin', 'staff', 'teacher', 'other'].includes(role()) && can('pickups', 'r')),
    ent('documents'),
    ent('books'),
    act('library', 'services', '🔖', 'libraryTitle', () => can('issues', 'r')),
    act('mybus', 'services', '🚌', 'myBus', () => role() === 'other' && !!Auth.user.staff_id),
    act('hostel', 'services', '🏠', 'hostelLife', () => g.Hostel.may()),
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
  /* WhatsApp is in the bottom bar and Reports in quick work, so neither has a card of its own in a menu */
  const cards = group => visible(group).filter(m => m.id !== 'reports' && m.id !== 'whatsapp');
  const moduleById = id => MODULES.find(m => m.id === id);

  /* stock at or under its smallest number */
  const isLow = i => i.active !== false && Number(i.qty) <= Number(i.min_qty || 0);
  const lowItems = () => DB.live('items').filter(isLow);
  const tile = (m, big, label) => {
    const n = m.id === 'items' ? lowItems().length : 0;
    return h('button', { type: 'button', class: 'tile' + (big ? ' big' : ''), 'data-go': m.route, onclick: () => { beep('click'); g.App.go(m.route); } },
      h('span', { class: 'tic', 'aria-hidden': 'true' }, m.icon), h('span', null, t(label || m.label)), n ? h('b', { class: 'count', 'aria-label': t('lowStock') + ': ' + n }, String(n)) : null);
  };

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
      GROUPS.filter(([id]) => cards(id).length).map(([id, ic]) =>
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
  function ticker() {
    const notes = scoped('notices', DB.live('notices')).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(a.date)).slice(0, 6);
    const coming = scoped('events', DB.live('events')).filter(e => e.date >= U.today() && e.kind !== 'working').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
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

  /* today's attendance in one figure */
  const cameToday = table => { const marked = DB.where(table, { date: U.today() }); return marked.length ? g.Calc.attendance(marked).percent + '%' : '—'; };

  function greeting() {
    const year = DB.year();
    /* the year stays on one line ("2026-27" must not break at its dash) */
    return h('section', { class: 'hello' }, h('div', null, h('h2', null, t('namaste') + ' ' + Auth.user.name.split(' ')[0] + ' 🙏'), h('p', null, t('o_' + role()) + ' · ' + g.I18N.date(U.today()), year ? [' · ', h('span', { class: 'nowrap' }, '📅 ' + year.name)] : null)),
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

  /* a driver's, conductor's or guard's home: a few big buttons, each saying what is there */
  function bigButtons() {
    const me = Auth.user.staff_id, today = U.today(), own = name => DB.live(name).filter(x => !!me && x.staff_id === me);
    const hint = {
      mybus: () => t('myBusHint'),
      gate: () => t('gateHint'),
      staffatt: () => { const a = own('staff_attendance').find(x => x.date === today); return a ? t('todayMarked', { status: t('o_' + a.status) }) : t('myNotMarked'); },
      payroll: () => { const last = own('salaries').filter(x => !x.cancelled).sort((a, b) => String(b.month).localeCompare(String(a.month)))[0]; return last ? t('lastPaid', { month: g.I18N.monthName(last.month) }) : ''; },
      leaves: () => { const n = own('leaves').filter(l => l.status === 'pending').length; return n ? t('waitingN', { n }) : t('askLeave'); },
      complaints: () => t('tellProblem'),
      calendar: () => { const next = DB.live('events').filter(e => e.kind === 'holiday' && String(e.date) >= today).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]; return next ? t('nextHolidayOn', { date: g.I18N.date(next.date, true) }) : ''; }
    };
    const list = ['mybus', 'gate', 'staffatt', 'payroll', 'leaves', 'complaints', 'calendar'].map(moduleById).filter(m => m && m.show()).slice(0, 6);
    return h('div', { class: 'famcards bigcards' }, list.map(m => h('button', { type: 'button', class: 'famcard', 'data-go': m.route, onclick: () => { beep('click'); g.App.go(m.route); } },
      h('span', { class: 'tic', 'aria-hidden': 'true' }, m.icon), h('span', { class: 'grow' }, h('strong', null, t(m.id === 'staffatt' ? 'myAttendance' : m.label)), h('small', null, hint[m.id]())), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'))));
  }

  function home(root) {
    const r = role();
    const past = DB.pastYear();
    const body = h('div', { class: 'stack' }, greeting(), past ? null : g.Modules.wishBanner(), past ? null : g.Phone.nudge(), past ? null : ticker(), past ? null : g.Modules.birthdayStrip());
    if (r === 'parent' || r === 'student') {
      /* an exam that is on now comes first */
      const exam = !past && g.Exams.nudge();
      if (exam) body.append(exam);
      /* today first, then each child with their buttons, then five big cards (today.js) */
      body.append(...g.Today.home().filter(Boolean));
    } else {
      const stats = h('div', { class: 'stats' });
      const money = rows => g.I18N.money(rows.reduce((n, p) => n + Number(p.amount), 0));
      if (past) {
        /* how that year went */
        if (isBoss() || r === 'staff') stats.append(stat('💰', money(DB.all('payments').filter(p => g.Calc.counted(p) && inYear('payments', p, past))), t('collection'), 'list-payments'));
        const att = g.Calc.attendance(DB.all('student_attendance').filter(x => inYear('student_attendance', x, past)));
        if (can('student_attendance', 'r')) stats.append(stat('🙋', att.total ? att.percent + '%' : '—', t('studentAttendance'), 'do-attendance'));
        if (can('marks', 'r')) stats.append(stat('💯', g.Modules.markedExams(past.id).length, t('exams'), 'do-reportcard'));
      } else {
        const students = DB.live('students').length, staff = DB.live('staff').length;
        /* how many came today: each card says whether it is about students or about staff */
        if (can('students', 'r')) stats.append(stat('🧒', students, t('students'), 'list-students'));
        if (can('student_attendance', 'c') || isBoss()) stats.append(stat('🙋', cameToday('student_attendance'), t('studentsPresent'), 'do-attendance'));
        if (isBoss()) stats.append(stat('🧑‍🏫', staff, t('staffAll'), 'list-staff'));
        if (can('staff_attendance', 'c') || isBoss()) stats.append(stat('🕘', cameToday('staff_attendance'), t('staffPresent'), 'do-staffatt'));
        if (isBoss() || r === 'staff') {
          const month = U.today().slice(0, 7);
          stats.append(stat('💰', money(DB.all('payments').filter(p => g.Calc.counted(p) && String(p.date).startsWith(month))), t('thisMonth'), 'do-fees'));
        }
      }
      body.append(stats);
      const periods = g.Today.mine();
      if (periods) body.append(periods);
      const work = (r === 'teacher' || r === 'staff') && g.Life.todo();
      if (work) body.append(work);
      if (r === 'super_admin' && !past && DB.cloud() && g.Access.missingSamples().length) body.append(g.Access.samplesPanel(() => g.App.route()));
      const paid = g.Modules.claimsNudge();
      if (paid) body.append(paid);
      /* the office finds these in today's list */
      const held = r !== 'staff' && g.Money.nudge();
      if (held) body.append(held);
      const asked = !past && (isBoss() || r === 'teacher') ? g.Requests.waitingCount() : 0;
      if (asked) body.append(h('section', { class: 'panel nudge' }, h('p', null, icon('📝'), ' ', t('requestsWaiting', { n: asked })), btn('👀', t('checkNow'), () => g.App.go('do-approvals'), 'primary', { id: 'requestsNudge' })));
      if (isBoss() && !past) { const next = nextSteps(); if (next) body.append(next); }
      const save = backupNudge();
      if (save) body.append(save);
      const alerts = !past && attention();
      if (alerts) body.append(alerts);
      const quick = {
        super_admin: ['attendance', 'fees', 'students', 'daybook', 'reminders', 'reports'],
        admin: ['attendance', 'fees', 'students', 'daybook', 'reminders', 'reports'],
        teacher: ['attendance', 'marks', 'homework', 'online_classes', 'exams', 'quiz', 'diary', 'stars', 'syllabus', 'timetable', 'students', 'leaves', 'reports'],
        staff: ['fees', 'students', 'enquiries', 'visitors', 'certificates', 'daybook', 'reports'],
        other: ['mybus', 'staffatt', 'payroll', 'leaves', 'complaints', 'calendar']
      }[r] || [];
      if (g.Modules.wardenOf().length) quick.unshift('hostel');
      if (r === 'other' && !past) body.append(bigButtons());
      else body.append(h('h3', null, '⚡ ' + t('quickWork')), tileRow('', quick.map(moduleById).filter(x => x && x.show()).map(x => tile(x, true))));
      body.append(h('h3', null, '🗂️ ' + t('allWork')), tileRow('cats', GROUPS.filter(([id]) => cards(id).length).map(([id, ic]) =>
        h('button', { type: 'button', class: 'tile cat ' + id, 'data-go': 'cat-' + id, onclick: () => { beep('click'); g.App.go('cat-' + id); } },
          h('span', { class: 'tic', 'aria-hidden': 'true' }, ic), h('span', null, t('g_' + id)), h('small', null, String(cards(id).length))))));
    }
    /* what is going on, in a grid that fills a wide screen */
    const board = g.Life.homeBoard();
    if (board) body.append(board);
    const more = !past && g.Modules.widgets();
    if (more) body.append(more);
    shell(root, { home: true, body });
  }

  /* what needs somebody today: each one sees only their own work */
  function attention() {
    if (DB.pastYear()) return null;
    const today = U.today(), list = [];
    const row = (ic, label, sub, go, id) => h('button', { type: 'button', class: 'row', 'data-alert': id, onclick: () => { beep('click'); go(); } },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, ic), h('span', { class: 'grow' }, h('strong', null, label), sub ? h('small', null, sub) : null), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
    const again = () => g.App.route();
    if (can('items', 'r')) for (const i of lowItems()) list.push(row('📦', i.name, Number(i.qty) > 0 ? t('leftQty', { n: i.qty + ' ' + (i.unit || '') }) : t('outOfStock'), () => detail('items', i, again), 'stock'));
    if (can('issues', 'u')) {
      const late = DB.live('issues').filter(x => !x.return_date && x.due_date < today);
      if (late.length) list.push(row('📚', t('lateBooks', { n: late.length }), late.slice(0, 3).map(x => (DB.get(x.student_id ? 'students' : 'staff', x.student_id || x.staff_id) || {}).name).filter(Boolean).join(', '), () => g.App.go('do-library'), 'books'));
    }
    if (isBoss() || role() === 'teacher') {
      const leaves = DB.live('leaves').filter(l => l.status === 'pending' && mayDecideLeave(l));
      if (leaves.length) list.push(row('🌴', t('leavesWaiting', { n: leaves.length }), '', () => g.App.go('list-leaves'), 'leaves'));
    }
    if (can('complaints', 'u')) {
      const fresh = scoped('complaints', DB.live('complaints')).filter(c => c.status === 'open' && answers(c));
      if (fresh.length) list.push(row('💬', t('complaintsNew', { n: fresh.length }), '', () => g.App.go('list-complaints'), 'complaints'));
    }
    if (isBoss()) {
      const asked = DB.live('certificates').filter(c => c.status === 'requested');
      if (asked.length) list.push(row('📜', t('certRequestsN', { n: asked.length }), '', () => g.App.go('list-certificates'), 'certs'));
    }
    const early = g.Life.earlyWaiting();
    if (early.length) list.push(row('🏃', t('earlyWaiting', { n: early.length }), early.slice(0, 3).map(r => (DB.get('students', r.student_id) || {}).name).filter(Boolean).join(', '), () => g.App.go('list-early_pickups'), 'early'));
    const gate = g.Hostel.waiting(), who = p => (DB.get('students', p.student_id) || {}).name;
    if (gate.late.length) list.push(row('⏰', t('lateFromHostel', { n: gate.late.length }), gate.late.slice(0, 3).map(who).filter(Boolean).join(', '), () => g.App.go('do-hostel'), 'late-pass'));
    if (gate.ask.length) list.push(row('🚶', t(role() === 'parent' ? 'passNeedsYou' : 'passesWaiting', { n: gate.ask.length }), gate.ask.slice(0, 3).map(who).filter(Boolean).join(', '), () => g.App.go('do-hostel'), 'passes'));
    if (isBoss() || role() === 'staff') {
      for (const v of DB.live('vehicles')) {
        const s = v.staff_id && DB.get('staff', v.staff_id), due = g.Modules.licenceDue(s);
        if (due) list.push(row('🪪', s.name + ' · ' + v.number, t(due.over ? 'licenceOverShort' : 'licenceTill', { date: g.I18N.date(due.date, true) }), () => detail('vehicles', v, again), 'licence'));
      }
    }
    if (!list.length) return null;
    const rows = h('div', { class: 'rows' }, list.slice(0, 5));
    if (list.length > 5) {
      const more = btn('⬇️', t('showMore') + ' (' + (list.length - 5) + ')', () => { more.remove(); rows.append(...list.slice(5)); }, 'soft wide');
      rows.append(more);
    }
    return h('section', { class: 'panel attention' }, h('h3', null, '👀 ' + t('attention')), rows);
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

  /* a few figures under the cards of a menu page, so that it says something at a glance */
  function glance(id) {
    if (DB.pastYear()) return null;
    const today = U.today(), month = today.slice(0, 7), out = [];
    const add = (entity, ic, value, label, route) => { if (!entity || can(entity, 'r')) out.push(stat(ic, value(), label, route)); };
    const count = (table, keep) => () => DB.live(table).filter(keep || (() => true)).length;
    const total = (table, keep) => () => money(DB.all(table).filter(keep).reduce((n, x) => n + Number(x.amount), 0));
    if (id === 'people' && (isBoss() || role() === 'staff')) {
      add('students', '🧒', count('students'), t('students'), 'list-students');
      add('staff', '🧑‍🏫', count('staff'), t('staffAll'), 'list-staff');
      add('guardians', '👪', count('guardians'), t('parents'), 'list-guardians');
    } else if (id === 'study' && (isBoss() || role() === 'teacher')) {
      add('student_attendance', '🙋', () => cameToday('student_attendance'), t('studentsPresent'), 'do-attendance');
      add('homework', '📝', count('homework', x => x.assigned === today), t('homeworkToday'), 'list-homework');
      add('exam_schedule', '🗓️', () => { const next = DB.live('exam_schedule').map(x => x.date).filter(d => d >= today).sort()[0]; return next ? g.I18N.date(next, true) : '—'; }, t('nextExam'), 'list-exam_schedule');
    } else if (id === 'money' && (isBoss() || role() === 'staff')) {
      add('payments', '💰', total('payments', p => g.Calc.counted(p) && String(p.date).startsWith(month)), t('thisMonth'), 'do-fees');
      if (g.Money.mayConfirm() || isBoss()) add('payments', '⏳', () => g.Money.waitingCount(), t('moneyWaitingTitle'), 'do-paywait');
      add('expenses', '💸', total('expenses', x => String(x.date).startsWith(month)), t('expenses'), 'list-expenses');
    } else if (id === 'office' && (isBoss() || role() === 'staff')) {
      add('complaints', '💬', () => scoped('complaints', DB.live('complaints')).filter(c => c.status !== 'closed').length, t('complaints'), 'list-complaints');
      add('enquiries', '📞', count('enquiries', x => x.status === 'new' || x.status === 'followup'), t('enquiries'), 'list-enquiries');
      add('visitors', '🚪', count('visitors', x => x.date === today), t('visitorsToday'), 'list-visitors');
    } else if (id === 'services' && (isBoss() || role() === 'staff')) {
      add('issues', '🔖', count('issues', x => !x.return_date), t('booksOut'), 'do-library');
      add('rooms', '🛏️', () => DB.live('rooms').reduce((n, r) => n + g.Modules.freeBeds(r), 0), t('freeBeds'), 'list-rooms');
      add('items', '📦', () => lowItems().length, t('lowStock'), 'list-items');
    } else if (id === 'masters' && isBoss()) {
      add('classes', '🏫', count('classes'), t('classes'), 'list-classes');
      add('sections', '🔤', count('sections'), t('sections'), 'list-sections');
      add('subjects', '📚', count('subjects'), t('subjects'), 'list-subjects');
    } else if (id === 'system' && isBoss()) {
      const at = DB.meta('backupAt:' + DB.sid(), 0);
      add(null, '💾', () => (at ? g.I18N.date(U.ymd(new Date(at)), true) : '—'), t('lastBackup'), 'do-backup');
      add(null, '🔑', count('users'), t('users'), 'list-users');
    }
    return out.length ? h('div', { class: 'stats glance' }, out) : null;
  }

  function category(root, id) {
    const group = GROUPS.find(x => x[0] === id);
    if (!group) return home(root);
    const list = cards(id);
    shell(root, { title: t('g_' + id), icon: group[1], hint: t('hint_' + id), body: h('div', { class: 'stack' }, h('div', { class: 'tiles menu' + (list.length <= 4 ? ' few' : '') }, list.map(x => tile(x))), glance(id)) });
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
    if (entity === 'items') return rows.sort((a, b) => isLow(b) - isLow(a) || String(a.name).localeCompare(String(b.name)));
    const key = def.sort || null;
    if (!key) return rows.sort((a, b) => title(entity, a).localeCompare(title(entity, b), undefined, { numeric: true }));
    const down = key.startsWith('-'), k = key.replace('-', '');
    return rows.sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }) * (down ? -1 : 1));
  }
  /* a bare "1" or "2-B" does not say what it is */
  const labelled = (entity, n, r) => {
    const f = S.E[entity].fields.find(x => x.n === n);
    /* on the screen a mobile number is shown hidden; printing and search use the whole of it */
    const v = f && f.type === 'mobile' ? g.UI.maskMobile(r[n]) : show(entity, n, r);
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
    exam_types: r => [t('max_marks') + ' ' + r.max_marks, Number(r.weight) ? t('finalShare') + ' ' + r.weight + '%' : ''],
    subjects: r => {
      const ids = g.Calc.subjectClasses(r);
      return [ids.length ? t('class') + ' ' + ids.map(id => DB.get('classes', id)).filter(Boolean).sort((a, b) => a.order_no - b.order_no).map(c => tv(c.name)).join(', ') : t('allClasses'), r.grade_only ? '🅰️ ' + t('gradeOnly') : ''];
    },
    sections: r => {
      const teacher = r.teacher_id && (DB.get('staff', r.teacher_id) || ((DB.remote && DB.remote.staffList) || []).find(x => x.id === r.teacher_id));
      return [teacher ? '🧑‍🏫 ' + teacher.name : '⚠️ ' + t('noClassTeacher'), '🧒 ' + t('kidsN', { n: g.Modules.studentsIn(r.id).length }), r.room ? '🚪 ' + r.room : ''];
    },
    guardians: r => [show('guardians', 'relation', r), DB.all('students').filter(x => x.active !== false && g.Calc.isParentOf(x, r.id))
      .map(x => x.name + (x.section_id ? ' (' + title('sections', DB.get('sections', x.section_id)) + ')' : '')).join(', '), g.UI.maskMobile(r.mobile)],
    leaves: r => [r.person === 'student' ? classOf(DB.get('students', r.student_id)) : title('designations', DB.get('designations', (DB.get('staff', r.staff_id) || {}).designation_id)), stretch(r.from_date, r.to_date), tv(r.reason || '')],
    complaints: r => [nameOfUser(r.by_user), r.student_id ? title('students', DB.get('students', r.student_id)) : '', r.created_at ? g.I18N.date(U.ymd(new Date(r.created_at)), true) : '', r.assigned_to ? '➡️ ' + ((DB.get('staff', r.assigned_to) || ((DB.remote && DB.remote.staffList) || []).find(x => x.id === r.assigned_to) || {}).name || '') : ''],
    notices: r => [show('notices', 'date', r), show('notices', 'audience', r), r.class_id ? labelled('notices', 'class_id', r) : '']
  };
  SUB.visitors = r => [r.pass_no, g.I18N.date(r.date, true) + ' ' + (r.in_time || '') + (r.out_time ? ' – ' + r.out_time : ''), r.purpose];
  SUB.certificates = r => [r.kind === 'other' ? r.title : t('o_' + r.kind), r.kind === 'merit' || r.kind === 'participation' ? r.title : '', r.status === 'requested' ? '⏳ ' + t('o_requested') : r.status === 'rejected' ? '❌ ' + t('o_rejected') : r.number, g.I18N.date(r.date, true)];
  SUB.periods = r => [r.start_time + ' – ' + r.end_time, t('nMinutes', { n: g.Calc.mins(r.end_time) - g.Calc.mins(r.start_time) }), r.is_break ? '🍱' : ''];
  SUB.duties = r => [show('duties', 'staff_id', r), r.day ? show('duties', 'day', r) : r.date ? g.I18N.date(r.date, true) : '', r.start_time ? r.start_time + ' – ' + r.end_time : '', r.note];
  const subLine = (entity, r) => (SUB[entity] ? SUB[entity](r) : (S.E[entity].sub || []).map(n => labelled(entity, n, r))).filter(v => v && v !== '—').join(' · ');

  function rowCard(entity, r, onclick) {
    const def = S.E[entity];
    const chips = [];
    const low = entity === 'items' && r.active !== false && Number(r.qty) <= Number(r.min_qty || 0);
    if (r.approval === 'pending') chips.push(h('span', { class: 'chip warn' }, '⏳ ' + t('waitingApproval')));
    else if (r.alumni) chips.push(h('span', { class: 'chip' }, '🎓 ' + t('alumni')));
    else if (r.leave_date) chips.push(h('span', { class: 'chip off' }, '🚪 ' + t('leftTab') + ' ' + g.I18N.date(r.leave_date, true)));
    else if (r.active === false) chips.push(h('span', { class: 'chip off' }, '🚫 ' + t('disabled')));
    if (r.cancelled) chips.push(h('span', { class: 'chip off' }, '❌ ' + t('cancelled')));
    else if ((entity === 'payments' || entity === 'refunds') && r.status === 'pending') chips.push(h('span', { class: 'chip warn' }, '⏳ ' + t('o_pending')));
    else if (entity === 'payments' && r.status === 'rejected') chips.push(h('span', { class: 'chip off' }, '↩️ ' + t('o_rejected')));
    /* a fee that was stopped is marked wherever its rate is still listed */
    if (entity === 'fee_structure' && r.active !== false && (DB.get('fee_heads', r.fee_head_id) || {}).active === false) chips.push(h('span', { class: 'chip off' }, '🚫 ' + t('disabled')));
    if (entity === 'sessions' && r.is_current) chips.push(h('span', { class: 'chip ok' }, '✅ ' + t('is_current')));
    if (entity === 'users' && r.see_private && (r.role === 'teacher' || r.role === 'staff')) chips.push(h('span', { class: 'chip ok' }, '👁 ' + t('privateOn')));
    if (low) chips.push(h('span', { class: 'chip ' + (Number(r.qty) > 0 ? 'warn' : 'off') }, '⚠️ ' + t(Number(r.qty) > 0 ? 'lowStock' : 'outOfStock')));
    if (entity === 'visitors') {
      if (r.date === U.today() && !r.out_time) chips.push(h('span', { class: 'chip ok' }, '🟢 ' + t('insideNow')));
      if (passOver(r)) chips.push(h('span', { class: 'chip off' }, t('expired')));
    }
    if (entity === 'rooms' && r.active !== false) {
      const free = g.Modules.freeBeds(r);
      chips.push(h('span', { class: 'chip ' + (free ? 'ok' : 'off') }, free ? '🛏️ ' + t('bedsFree', { n: free }) : t('roomFullShort')));
    }
    if (entity === 'allocations' && r.to_date && r.to_date <= U.today()) chips.push(h('span', { class: 'chip off' }, '🚪 ' + t('stayOver')));
    if (entity === 'vehicles' && r.active !== false) {
      const due = g.Modules.licenceDue(r.staff_id && DB.get('staff', r.staff_id));
      if (due) chips.push(h('span', { class: 'chip ' + (due.over ? 'off' : 'warn') }, '🪪 ' + t(due.over ? 'licenceOverShort' : 'licenceTill', { date: g.I18N.date(due.date, true) })));
      if (g.Modules.SEATS.some(([ref]) => (DB.get('staff', r[ref]) || {}).police_verify === 'pending')) chips.push(h('span', { class: 'chip warn' }, '👮 ' + t('policePending')));
    }
    if (r.status && !['payments', 'refunds'].includes(entity) && def.fields.some(f => f.n === 'status' && f.type === 'select')) chips.push(h('span', { class: 'chip st-' + r.status }, show(entity, 'status', r)));
    return h('button', { type: 'button', class: 'row' + (r.active === false ? ' dim' : '') + (low ? ' low' : ''), 'data-id': r.id, onclick },
      r.photo ? avatar(r) : r.cover && /^data:image\//.test(r.cover) ? h('img', { class: 'cover', src: r.cover, alt: '' }) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, def.face ? def.face(r) : def.icon),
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

    /* people: on the rolls, left, switched off and (children) alumni are kept apart */
    const ofPeople = entity === 'students' || entity === 'staff';
    const groupOf = r => (r.alumni ? 'alumni' : r.leave_date ? 'left' : r.approval === 'pending' ? '' : r.active === false ? 'off' : '');
    if (ofPeople && state.tab === undefined) state.tab = '';
    const classOfSection = id => (DB.get('sections', id) || {}).class_id;
    const inPicked = r => (state.section ? r.section_id === state.section : !state.klass || classOfSection(r.section_id) === state.klass);
    /* everything that fits the class, year and search boxes, disabled records included */
    function fitting() {
      let rows = base();
      if (hasSection && (state.section || state.klass)) rows = rows.filter(inPicked);
      if (ofPeople && state.tab) rows = rows.filter(r => groupOf(r) === state.tab);
      if (entity === 'documents' && state.who) rows = rows.filter(r => g.Papers.whoOf(r) === state.who);
      if (entity === 'students' && state.tab === 'alumni' && state.batch) rows = rows.filter(r => (r.batch || '') === state.batch);
      if (entity === 'exam_schedule' && state.exam) rows = rows.filter(r => r.exam_type_id === state.exam);
      if (byClass && state.cls) rows = rows.filter(r => r.class_id === state.cls);
      if (money && state.month) rows = rows.filter(r => String(r.date).startsWith(state.month));
      if (money && state.head) rows = rows.filter(r => r[headKey] === state.head);
      if (entity === 'items' && state.low) rows = rows.filter(isLow);
      const q = state.q.trim().toLowerCase();
      if (q) rows = rows.filter(r => (title(entity, r) + ' ' + subLine(entity, r) + ' ' + (r.mobile || '') + ' ' + (r.name || '') + ' ' + (r.adm_no || '') + ' ' + (r.receipt_no || '')).toLowerCase().includes(q));
      return rows;
    }
    const data = (all) => sortRows(entity, (all || fitting()).filter(r => (ofPeople && state.tab) || state.off || r.active !== false));
    /* the button for disabled records is there only when there is one to show */
    const offBtn = can(entity, 'u') || can(entity, 'd') ? btn(state.off ? '🙈' : '👀', t('showDisabled'), e => { state.off = !state.off; e.currentTarget.firstChild.textContent = state.off ? '🙈' : '👀'; paint(); }, 'soft', { id: 'showOff' }) : null;
    const tabsBox = h('div', { class: 'chips quick tabs-people' });
    function paintTabs() {
      if (entity === 'documents') {
        clear(tabsBox).append(...[['', '📎', 'all']].concat(g.Papers.WHO).map(([k, ic, label]) => h('button', { type: 'button', class: 'pickchip' + ((state.who || '') === k ? ' on' : ''), 'data-who': k || 'all', 'aria-pressed': String((state.who || '') === k),
          onclick: () => { beep('click'); state.who = k; state.limit = 30; paint(); } }, ic + ' ' + t(label))));
        return;
      }
      if (!ofPeople) return;
      const everyone = base().filter(r => !hasSection || inPicked(r));
      const count = k => everyone.filter(r => (k ? groupOf(r) === k : r.active !== false)).length;
      const tabs = [['', 'onRolls'], ['left', 'leftTab'], ['off', 'disabled']].concat(entity === 'students' ? [['alumni', 'alumni']] : []).filter(([k]) => !k || k === state.tab || count(k));
      clear(tabsBox).append(...(tabs.length > 1 ? tabs : []).map(([k, label]) => h('button', { type: 'button', class: 'pickchip' + (state.tab === k ? ' on' : ''), 'data-tab': k || 'rolls', 'aria-pressed': String(state.tab === k),
        onclick: () => { beep('click'); state.tab = k; state.batch = ''; state.limit = 30; paint(); } }, t(label), h('b', null, String(count(k))))));
    }
    /* who is inside right now, each one leaving with a tap */
    const gate = entity === 'visitors' && can('visitors', 'u') ? h('section', { class: 'panel', id: 'insideNow' }) : null;
    const paintGate = () => {
      if (!gate) return;
      const inside = DB.live('visitors').filter(v => v.date === U.today() && !v.out_time);
      gate.hidden = !inside.length;
      clear(gate).append(h('h3', null, '🟢 ' + t('insideCount', { n: inside.length })),
        h('ul', { class: 'refs' }, inside.map(v => h('li', null, h('span', { class: 'grow' }, h('b', null, v.name), ' ', h('small', null, v.in_time || '')),
          btn('🚶', t('leftNow'), async () => { await DB.update('visitors', v.id, { out_time: U.nowTime() }); saved(); paint(); }, 'soft small', { 'data-left': v.id })))));
    };
    function paint() {
      paintGate();
      paintTabs();
      const all = fitting(), rows = data(all);
      if (offBtn) offBtn.hidden = (ofPeople && !!state.tab) || (!state.off && !all.some(r => r.active === false));
      counter.textContent = t('found', { n: rows.length }) + (money ? ' · ' + t('total') + ': ' + g.I18N.money(rows.filter(r => entity === 'payments' ? g.Calc.counted(r) : !r.cancelled).reduce((n, r) => n + Number(r.amount || 0), 0)) : '');
      clear(box);
      if (!rows.length) box.append(empty(can(entity, 'c') && !state.tab ? t('emptyAdd') : t('empty')));
      /* alumni stand batch by batch, the latest first */
      const batched = entity === 'students' && state.tab === 'alumni';
      if (batched) rows.sort((a, b) => String(b.batch || '').localeCompare(String(a.batch || '')) || a.name.localeCompare(b.name));
      let batch = null;
      rows.slice(0, state.limit).forEach(r => {
        if (batched && (r.batch || '') !== batch) { batch = r.batch || ''; box.append(h('h3', { class: 'batch' }, '🎓 ' + (batch ? t('batchOf', { name: batch }) : t('alumni')))); }
        box.append(rowCard(entity, r, () => detail(entity, r, paint)));
      });
      if (rows.length > state.limit) box.append(btn('⬇️', t('showMore'), () => { state.limit += 30; paint(); }, 'soft wide'));
    }

    const search = h('input', { id: 'listSearch', type: 'search', placeholder: t('search'), value: state.q, 'aria-label': t('search'), oninput: e => { state.q = e.target.value; state.limit = 30; paint(); } });
    const tools = h('div', { class: 'tools' }, h('label', { class: 'pick grow' }, icon('🔍'), search));
    /* first the class, then one of its sections */
    if (hasSection) {
      const secs = g.Modules.sections();
      const classes = sortRows('classes', DB.all('classes').filter(c => secs.some(s => s.class_id === c.id)));
      if (state.section) state.klass = classOfSection(state.section) || '';
      const sel = h('select', { 'aria-label': t('section'), id: 'listSection', onchange: e => { state.section = e.target.value; state.limit = 30; g.UI.flash(e.target.selectedOptions[0].textContent); paint(); } });
      const fill = () => {
        clear(sel).append(h('option', { value: '' }, t('allSections')), ...secs.filter(s => s.class_id === state.klass).map(s => h('option', { value: s.id }, title('sections', s))));
        sel.value = state.section || '';
        sel.disabled = !state.klass;
      };
      const cls = h('select', { 'aria-label': t('class'), id: 'listClass', onchange: e => { state.klass = e.target.value; state.section = ''; state.limit = 30; fill(); g.UI.flash(e.target.selectedOptions[0].textContent); paint(); } },
        h('option', { value: '' }, t('allClasses')), classes.map(c => h('option', { value: c.id }, t('class') + ' ' + tv(c.name))));
      cls.value = state.klass || '';
      fill();
      tools.append(cls, sel);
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
    if (entity === 'items' && (state.low || lowItems().length)) {
      const chip = h('button', { type: 'button', class: 'pickchip' + (state.low ? ' on' : ''), id: 'listLow', 'aria-pressed': String(!!state.low),
        onclick: () => { beep('click'); state.low = !state.low; state.limit = 30; chip.classList.toggle('on', state.low); chip.setAttribute('aria-pressed', String(state.low)); paint(); } }, '⚠️ ' + t('lowStock') + ' (' + lowItems().length + ')');
      tools.append(chip);
    }
    const bar = h('div', { class: 'actions start' },
      can(entity, 'c') && entity !== 'payments' && !(entity === 'users' && DB.remote) ? btn('➕', entity === 'certificates' && !isBoss() && role() !== 'staff' ? t('requestCert') : t('addNew', { what: t(def.one) }), () => { beep('click'); edit(entity, null, paint, MANY_CLASSES.includes(entity) && state.cls ? { preset: { class_id: state.cls } } : undefined); }, 'primary big', { id: 'addBtn' }) : null,
      /* office staff ask for their own; a whole class is certified at once */
      entity === 'certificates' && role() === 'staff' && Auth.user.staff_id && !DB.pastYear() ? btn('📨', t('requestCert'), () => { beep('click'); g.Modules.askCertificate(paint); }, 'soft big', { id: 'askCertBtn' }) : null,
      entity === 'certificates' && (isBoss() || role() === 'staff') && !DB.pastYear() ? btn('👥', t('classWise'), () => { beep('click'); g.Modules.classCertificates(paint); }, 'soft big', { id: 'classCertBtn' }) : null,
      entity === 'users' && DB.remote && isBoss() ? btn('🔑', t('newLogin'), () => { beep('click'); g.Access.newLogin(paint); }, 'primary big', { id: 'newLogin' }) : null,
      entity === 'users' && DB.remote && isBoss() ? btn('🧾', t('classSlips'), () => { beep('click'); g.Access.classSlips(paint); }, 'soft big', { id: 'classSlips' }) : null,
      entity === 'payments' && can(entity, 'c') ? btn('➕', t('collectFee'), () => g.App.go('do-fees'), 'primary big') : null,
      can(entity, 'c') && g.Bulk.can(entity) ? btn('📥', t('bulkUpload'), () => { beep('click'); g.Bulk.open(entity, paint); }, 'soft big', { id: 'bulkBtn' }) : null,
      can(entity, 'u') && (entity === 'students' || entity === 'staff') ? btn('📸', t('bulkPhotos'), () => { beep('click'); g.Bulk.photos(entity, paint); }, 'soft big', { id: 'photosBtn' }) : null,
      entity === 'books' && can(entity, 'u') && (isBoss() || role() === 'staff') ? btn('📸', t('bulkCovers'), () => { beep('click'); g.Bulk.photos(entity, paint); }, 'soft big', { id: 'photosBtn' }) : null,
      /* roll and admission numbers of a whole class at once: an admin, or the class teacher */
      entity === 'students' && g.Numbers.mayOpen() ? btn('🔢', t('numbersBtn'), () => { beep('click'); g.Numbers.open(paint, state.section); }, 'soft big', { id: 'numbersBtn' }) : null,
      entity === 'periods' && can(entity, 'c') && can(entity, 'u') ? btn('⏱️', t('bellBtn'), () => { beep('click'); g.Modules.bellSetup(paint); }, 'soft big', { id: 'bellBtn' }) : null,
      entity === 'classes' && can('sections', 'c') && !DB.pastYear() ? btn('🔤', t('secAddTitle'), () => { beep('click'); g.Modules.addSections(null, paint); }, 'soft big', { id: 'addSectionsBtn' }) : null);
    /* what is running low, as a message for whoever buys it */
    const orderBtn = entity === 'items' && can(entity, 'u') && lowItems().length ? h('a', { class: 'btn soft', id: 'orderList', target: '_blank', rel: 'noopener noreferrer',
      href: g.Modules.waLink('', [DB.school().name, t('orderList') + ' · ' + g.I18N.date(U.today())].concat(lowItems().map(i => '• ' + tv(i.name) + ': ' + Number(i.qty) + ' ' + (i.unit || '') + ' (' + t('minStock') + ' ' + Number(i.min_qty || 0) + ')')).join('\n')) },
      h('span', { class: 'ic', 'aria-hidden': 'true' }, '💬'), h('span', null, t('orderList'))) : null;
    const extra = h('div', { class: 'actions start small' }, offBtn, orderBtn,
      btn('🖨️', t('printList'), () => printList(entity, data()), 'soft'),
      isBoss() ? btn('📤', t('exportCsv'), () => g.Print.csv(entity, data()), 'soft') : null);
    paint();
    if (entity === 'fee_structure' && g.Money && isBoss() && can(entity, 'c')) bar.prepend(btn('🧾', t('classFees'), () => g.App.go('do-classfees'), 'primary big', { id: 'openClassFees' }));
    /* a running or coming year without rates of its own gets them, so that changing one leaves the earlier years alone */
    const shownYear = entity === 'fee_structure' && hasYear && can(entity, 'c') && DB.get('sessions', state.year);
    if (shownYear && DB.current() && shownYear.start_date >= DB.current().start_date && !DB.where('fee_structure', { session_id: shownYear.id }).length) g.Modules.copyRates(shownYear).then(paint, () => {});
    /* online, logins are made with their own buttons, so the usual "press Add" hint would be wrong there;
       without an Add button on screen there is nothing to hint at */
    const hint = entity === 'documents' && S.withheld(Auth.user, entity) ? '🔒 ' + t('needsPermission')
      : entity === 'users' && DB.remote ? t('usersLive') : can(entity, 'c') && entity !== 'payments' ? t('hintList', { what: t(def.one) }) : null;
    const wardens = entity === 'rooms' && isBoss() && !DB.pastYear() ? g.Modules.wardenPanel() : null;
    const applyBox = entity === 'enquiries' && (isBoss() || role() === 'staff') ? g.Apply.panel() : null;
    shell(root, { title: t(def.label), icon: def.icon, hint, body: h('div', { class: 'stack' }, bar, gate, wardens, applyBox, tools, ofPeople || entity === 'documents' ? tabsBox : null, counter, box, extra) });
  }

  function printList(entity, rows) {
    const def = S.E[entity];
    const cols = def.fields.filter(f => !f.pii && !f.hidden && !f.crew && f.type !== 'image' && f.type !== 'area' && S.mayField(Auth.user, entity, f)).slice(0, 6);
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
    const asks = (!can(entity, 'u') || g.Requests.desk()) && !!g.Requests && g.Requests.mayAskPhoto(entity, rec);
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
        if (f.hidden || f.crew || v === '' || v === undefined || v === null || (opt && opt.skip && opt.skip.includes(f.n)) || !S.mayField(Auth.user, entity, f)) continue;
        if (f.showIf && !(typeof f.showIf[1] === 'function' ? f.showIf[1](rec[f.showIf[0]], rec) : [].concat(f.showIf[1]).includes(rec[f.showIf[0]]))) continue;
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
    books: (rec, done) => g.Modules.bookActions(rec, done),
    classes: (rec, done) => (!DB.pastYear() && rec.active !== false ? [
      can('sections', 'c') ? { icon: '🔤', label: t('secAddTitle'), kind: 'soft', id: 'classSections', run: () => { g.Modules.addSections(rec.id, done); return false; } } : null,
      can('class_subjects', 'c') && can('subjects', 'u') ? { icon: '📚', label: t('subjects'), kind: 'soft', id: 'classSubjects', run: () => { g.Modules.classSubjects(rec.id, done); return false; } } : null] : []),
    certificates: (rec, done) => g.Modules.certificateActions(rec, done),
    /* a book that is out can be taken back from here too; a fine opens its own box */
    issues: (rec, done) => {
      const x = DB.get('issues', rec.id) || rec;
      if (DB.pastYear()) return [];
      return [!x.return_date && can('issues', 'u') ? { icon: '↩️', label: t('returnBook'), kind: 'primary', id: 'backBtn', run: () => { g.Modules.giveBack(x, done); return false; } } : null,
        Number(x.fine) > 0 ? { icon: '💰', label: t('libraryFine'), kind: 'soft', id: 'fineBtn', run: () => { g.Modules.fineBox(x, done); return false; } } : null];
    },
    visitors: (rec, done) => [
      { icon: '🪪', label: t('idCard'), kind: 'soft', id: 'passBtn', run: () => { g.Print.visitorPass(DB.get('visitors', rec.id) || rec); return false; } },
      !rec.out_time && can('visitors', 'u') ? { icon: '🚶', label: t('leftNow'), kind: 'primary', id: 'leftBtn', run: async () => { await DB.update('visitors', rec.id, { out_time: U.nowTime() }); saved(); if (done) done(); } } : null
    ],
    vehicles: rec => {
      const people = g.Modules.SEATS.map(([ref]) => rec[ref] && DB.get('staff', rec[ref])).filter(Boolean);
      return people.length && ['super_admin', 'admin', 'staff'].includes(role()) ? [{ icon: '🪪', label: t('idCard'), kind: 'soft', id: 'crewCards', run: () => { g.Print.idCards(people, true); return false; } }] : [];
    },
    payments: (rec, done) => [
      { icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.receipt(rec); return false; } },
      g.Calc.waiting(rec) && g.Money.mayConfirm() && !DB.pastYear() ? { icon: '✅', label: t('o_confirmed'), kind: 'primary', id: 'confirmPay', run: () => { g.Money.confirmPay(rec, done); return false; } } : null,
      g.Calc.waiting(rec) && g.Money.mayConfirm() && !DB.pastYear() ? { icon: '↩️', label: t('rejectPayTitle'), kind: 'soft', id: 'rejectPay', run: () => { g.Money.rejectPay(rec, done); return false; } } : null,
      !rec.cancelled && isBoss() && !DB.pastYear() ? { icon: '❌', label: t('cancelReceipt'), kind: 'danger', id: 'cancelReceipt', run: () => { cancelReceipt(rec, done); return false; } } : null],
    concessions: (rec, done) => (rec.status === 'pending' && isBoss() && !DB.pastYear() ? [
      { icon: '👎', label: t('o_rejected'), kind: 'soft', run: async () => { await DB.update('concessions', rec.id, { status: 'rejected', decided_by: Auth.user.name }); saved(); done(); } },
      { icon: '👍', label: t('o_approved'), kind: 'primary', id: 'concOk', run: async () => { await DB.update('concessions', rec.id, { status: 'approved', decided_by: Auth.user.name }); saved(); done(); } }] : []),
    fee_heads: (rec, done) => [rec.active !== false && can('student_fees', 'c') ? { icon: '👥', label: t('addToMany'), kind: 'soft', id: 'addMany', run: () => { g.Money.addToMany(rec); return false; } } : null],
    enquiries: (rec, done) => [can('students', 'c') && rec.status !== 'admitted' ? { icon: '🎒', label: t('admit'), kind: 'primary', run: () => { g.Modules.admit(rec, done); } } : null],
    items: (rec, done) => (can('stock_moves', 'c') && rec.active !== false ? [
      { icon: '➕', label: t('addStock'), kind: isLow(rec) ? 'primary' : 'soft', id: 'addStock', run: () => { edit('stock_moves', null, done, { preset: { item_id: rec.id } }); return false; } }] : []),
    allocations: (rec, done) => (can('allocations', 'u') && (!rec.to_date || rec.to_date > U.today()) ? [
      { icon: '🔁', label: t('changeRoom'), kind: 'soft', id: 'moveRoom', run: () => { g.Modules.changeRoom(rec, done); return false; } },
      { icon: '🚪', label: t('leaveHostel'), kind: 'soft', id: 'leaveRoom', run: () => { g.Modules.leaveHostel(rec, done); return false; } }] : []),
    leaves: (rec, done) => {
      return mayDecideLeave(rec) && rec.status === 'pending' ? [
        { icon: '👎', label: t('o_rejected'), kind: 'soft', run: async () => { await DB.update('leaves', rec.id, { status: 'rejected', decided_by: Auth.user.name }); saved(); done(); } },
        { icon: '👍', label: t('o_approved'), kind: 'primary', run: async () => { await DB.update('leaves', rec.id, { status: 'approved', decided_by: Auth.user.name }); await markLeave(rec); saved(); done(); } }
      ] : [];
    },
    users: (rec, done) => [!DB.remote && can('users', 'u') && (role() === 'super_admin' || rec.role !== 'super_admin') ? { icon: '🔑', label: t('newPassword'), kind: 'soft', run: () => { passwordFor(rec); return false; } } : null,
      DB.remote && isBoss() && rec.role !== 'super_admin' && rec.id !== Auth.user.id ? { icon: '🔑', label: t('newPassword'), kind: 'soft', id: 'newPwBtn', run: () => { g.Access.newPassword(rec); return false; } } : null,
      rec.status === 'pending' && can('users', 'u') ? { icon: '👍', label: t('approve'), kind: 'primary', run: () => { edit('users', Object.assign({}, rec, { status: 'active' }), done, { id: rec.id }); } } : null],
    events: (rec, done) => g.Modules.seriesActions(rec, done),
    students: (rec, done) => [{ icon: '👀', label: t('moreDetails'), kind: 'primary', run: () => { g.App.go('student-' + rec.id); } },
      (rec.leave_date || rec.alumni) && isBoss() && !DB.pastYear() ? { icon: '↩️', label: t('comeBack'), kind: 'soft', id: 'comeBack', run: () => { bringBack('students', rec, done); return false; } } : null,
      isBoss() && !rec.alumni && rec.active === false && !DB.pastYear() ? { icon: '🎓', label: t('makeAlumni'), kind: 'soft', id: 'makeAlumni', run: async () => { await DB.update('students', rec.id, { alumni: true, batch: (DB.year() || {}).name || '' }); saved(); done(); } } : null,
      isBoss() && rec.alumni ? { icon: '🔑', label: t('alumniLogin'), kind: 'soft', id: 'alumniLogin', run: () => { alumniLogin(rec, done); return false; } } : null],
    staff: (rec, done) => [rec.leave_date && isBoss() && !DB.pastYear() ? { icon: '↩️', label: t('comeBack'), kind: 'soft', id: 'comeBack', run: () => { bringBack('staff', rec, done); return false; } } : null,
      isBoss() || role() === 'staff' || rec.id === Auth.user.staff_id ? { icon: '🪪', label: t('idCard'), kind: 'soft', id: 'staffIdBtn', run: () => { g.Print.idCards([rec], true); return false; } } : null,
      isBoss() ? { icon: '🖨️', label: t('joiningForm'), kind: 'soft', id: 'joiningBtn', run: () => { g.Cards.joiningForm(rec); return false; } } : null]
  };
  /* an alumnus gets a login only when they ask for one */
  async function alumniLogin(s, done) {
    const old = DB.where('users', { student_id: s.id })[0];
    if (old) {
      if (old.active !== false) return tell('🔑', t('alumniLogin'), t('alreadyLogin', { name: old.username }));
      await DB.setActive('users', old.id, true);
      saved(); done();
      return;
    }
    if (DB.remote) { await g.Access.makeFor([{ role: 'student', link: s.id }]); done(); return; }
    edit('users', null, done, { preset: { role: 'student', student_id: s.id, name: s.name, mobile: s.mobile || (DB.get('guardians', s.guardian_id) || {}).mobile || '' } });
  }

  /* a child's leave: the class teacher or an admin; a leave of staff: an admin only */
  const mayDecideLeave = rec => !DB.pastYear() && (isBoss() || (role() === 'teacher' && rec.person === 'student' && mine().classStudents.includes(rec.student_id)));

  /* days of leave a member of staff has used and asked for in this school year (days off are not counted) */
  function leaveBalance(staffId) {
    const y = DB.current() || {};
    const off = d => g.Calc.dayOff(d, { school: DB.school(), events: DB.live('events'), staff: true });
    const days = (from, to) => { let n = 0; const d = new Date(from + 'T00:00'); for (let i = 0; i < 400 && U.ymd(d) <= to; i++, d.setDate(d.getDate() + 1)) if (!off(U.ymd(d))) n++; return n; };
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
    const child = DB.get('students', leave.student_id), sec = child && DB.get('sections', child.section_id);
    for (let i = 0; i < 31 && U.ymd(d) <= leave.to_date; i++, d.setDate(d.getDate() + 1)) {
      if (g.Calc.dayOff(U.ymd(d), { school: DB.school(), events: DB.live('events'), classId: sec && sec.class_id })) continue;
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
    const mayEdit = can(entity, 'u') && !locked && !theirs && !answered && !rec.cancelled && entity !== 'payments' && !(entity === 'complaints' && !answers(rec));
    const self = entity === 'users' && rec.id === Auth.user.id;
    const running = entity === 'sessions' && !!rec.is_current;
    const actions = [
      ...((EXTRA[entity] && EXTRA[entity](rec, done)) || []).filter(Boolean),
      mayEdit ? { icon: '✏️', label: t('edit'), kind: 'soft', id: 'editBtn', run: () => { m.close(); edit(entity, rec, after); return false; } } : null,
      mayEdit && !self && !(running && rec.active !== false) && !(entity === 'leaves' && !isBoss()) && !(PEOPLE.includes(entity) && entity !== 'staff' && g.Requests.desk()) ? { icon: rec.active === false ? '✅' : '🚫', label: rec.active === false ? t('enable') : t('disable'), kind: 'soft', id: 'toggleBtn', run: () => { toggleActive(entity, rec, done); return false; } } : null,
      (can(entity, 'd') || (own && entity === 'leaves' && rec.status === 'pending' && !DB.pastYear())) && !def.keep && !((entity === 'students' || entity === 'guardians') && g.Requests.desk()) && !locked && !theirs && !self && !running && !(entity === 'users' && DB.remote) ? { icon: '🗑️', label: t('delete'), kind: 'danger', id: 'deleteBtn', run: () => { removeFlow(entity, rec, done); return false; } } : null
    ].filter(Boolean);
    beep('click');
    /* for people the picture stands at the top and can be changed right there */
    const person = PEOPLE.includes(entity);
    const body = h('div');
    const paintBody = () => {
      const now = DB.get(entity, rec.id) || rec;
      clear(body);
      if (person && (now.photo || mayEdit)) body.append(h('div', { class: 'facewrap' }, personFace(entity, rec.id, def.icon, () => { paintBody(); if (after) after(); })));
      body.append(details(entity, now, { skip: person ? ['photo'] : entity === 'payments' ? ['items'] : [], after }));
      if (entity === 'payments') body.append(g.Money.payDetail(now));
      if (entity === 'books') body.append(g.Modules.bookCounts(now));
      if (entity === 'concessions') body.append(h('p', { class: 'note' }, '🏷️ ' + t('concHeads') + ': ' + g.Money.headList(now)));
      if (running && can(entity, 'u')) body.append(h('p', { class: 'note' }, '🔒 ' + t('runningYear')));
      if (entity === 'payments' && now.cancelled && now.cancel_reason) body.append(h('p', { class: 'note warn' }, '❌ ' + t('cancelReason') + ': ' + now.cancel_reason));
      if (entity === 'complaints') body.append(h('p', { class: 'note' }, '🗨️ ' + [nameOfUser(now.by_user), now.created_at ? g.I18N.date(U.ymd(new Date(now.created_at))) : ''].filter(Boolean).join(' · ')));
      if (entity === 'leaves' && now.person === 'student') body.append(h('p', { class: 'note' }, '🎒 ' + classOf(DB.get('students', now.student_id))));
      const panels = [];
      /* files that go with it: a doctor's note with a leave, a picture with a complaint, pages with a notice */
      const live = !DB.pastYear();
      if (entity === 'homework') panels.push(...g.Modules.homeworkFiles(now));
      if (entity === 'online_classes') {
        if (now.link) panels.push(g.Today.join(now, 'primary big'));
        panels.push(...g.Online.panels(now));
      }
      if (entity === 'diary' && !['parent', 'student'].includes(role())) panels.push(g.Life.readers(now));
      if (entity === 'notices') panels.push(g.Files.panel({ area: 'notice', refId: now.id, title: t('files'), add: live && mayEdit && can('files', 'c'), remove: () => live && mayEdit }));
      if (entity === 'leaves') panels.push(g.Files.panel({ area: 'leave', refId: now.id, studentId: now.student_id || null, title: t('leaveProof'), add: live && (own || isBoss()) && can('files', 'c'), remove: f => live && (isBoss() || f.by_user === Auth.user.id) }));
      if (entity === 'complaints') panels.push(g.Files.panel({ area: 'complaint', refId: now.id, title: t('files'), add: live && (own || answers(now)) && can('files', 'c'), remove: f => live && (isBoss() || f.by_user === Auth.user.id) }));
      /* the bill or receipt of an expense: a photo or a PDF, for the office and the admins */
      if (entity === 'expenses') panels.push(g.Files.panel({ area: 'expense', refId: now.id, title: t('billFile'), add: live && (isBoss() || role() === 'staff') && can('files', 'c'), remove: f => live && (isBoss() || f.by_user === Auth.user.id) }));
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
      /* an e-book's pages go with its book: the files first, while the rows that allow it are still there */
      if (entity === 'books') for (const f of g.Files.of('ebook', rec.id)) await g.Files.remove(f);
      await DB.remove(entity, rec.id);
    } catch (e) {
      if (e.code === 'in_use') return oops(t('cannotDelete', { name }), t('inUseText'));
      throw e;
    }
    beep('del'); toast(t('deleted'), '🗑️'); done();
  }

  /* a date of leaving was just written (or taken away): the person goes to the ones who left (or comes back) */
  async function afterLeaving(entity, before, now, done) {
    if (!before.leave_date && now.leave_date && now.active !== false) await toggleActive(entity, now, done || (() => {}), { leaving: true });
    else if (before.leave_date && !now.leave_date && now.active === false) await toggleActive(entity, now, done || (() => {}));
  }
  async function bringBack(entity, rec, done) {
    if (!(await confirm(t('comeBackAsk', { name: rec.name }), '', { icon: '↩️', yes: t('comeBack') }))) return;
    await DB.update(entity, rec.id, entity === 'students' ? { leave_date: null, leave_reason: null, alumni: false, batch: null } : { leave_date: null, leave_reason: null });
    await toggleActive(entity, DB.get(entity, rec.id), done, { quiet: true });
  }

  async function toggleActive(entity, rec, done, how) {
    how = how || {};
    const on = rec.active === false;
    const fees = ['students', 'fee_heads', 'routes'].includes(entity) && can('payments', 'r');
    let plan = null; /* who takes over a leaving person's classes and duties */
    if (on && how.quiet) { /* coming back: asked already */ } else if (!on && entity === 'staff' && can('sections', 'u') && can('timetable', 'u') && DB.live('staff').some(x => x.id !== rec.id) && g.Modules.workOf(rec.id).length) {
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
    } else if (fees && entity === 'students' && !how.quiet) {
      /* switching a child back on counts the months in between again: say how much first */
      const more = g.Fees.ledger(Object.assign({}, rec, { active: true, disabled_on: null })).balance - g.Fees.ledger(rec).balance;
      if (more > 0 && !(await confirm(t('enableAsk', { name: title(entity, rec) }), t('onAdds', { amount: money(more) }), { icon: '💰', yes: t('enable'), yesIcon: '✅' }))) return;
    }
    await DB.setActive(entity, rec.id, on);
    if (!on && entity === 'students') setTimeout(() => g.Money.leaving(DB.get('students', rec.id)), 100);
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
  /* who is busy when: the days a duty falls on, what a person has then, and who has nothing */
  const onLeave = (staffId, date) => DB.live('leaves').some(l => l.staff_id === staffId && l.status === 'approved' && l.from_date <= date && l.to_date >= date);
  const dutyDays = v => (v.day === 'all' ? ['1', '2', '3', '4', '5', '6'] : v.day ? [String(v.day)] : v.date ? [String(g.Calc.weekdayOf(v.date))] : []);
  const usedLessons = () => DB.live('timetable').filter(x => { const sec = DB.get('sections', x.section_id); return sec && g.Modules.inUse(sec); });
  function dutyBusy(staffId, v, skip) {
    const lessons = usedLessons(), periods = DB.all('periods'), duties = DB.live('duties'), out = [], seen = new Set();
    for (const day of dutyDays(v)) {
      for (const b of g.Calc.busyAt({ staffId, day, start: v.start_time, end: v.end_time, date: v.date || '', timetable: lessons, periods, duties, skipDuty: skip })) {
        const key = b.kind + b.row.id;
        if (!seen.has(key)) { seen.add(key); out.push(Object.assign({ day }, b)); }
      }
    }
    return out;
  }
  const freeTeachers = (v, skip) => DB.live('staff').filter(s => s.kind === 'teacher' && s.id !== v.staff_id && !(v.date && onLeave(s.id, v.date)) && !dutyBusy(s.id, v, skip).length).sort((a, b) => a.name.localeCompare(b.name));
  let moving = null; /* the later periods to push on, between the asking and the saving */

  /* a gate pass is over after its last day */
  const passOver = v => (v.valid_till || v.date) < U.today();

  const HOOKS = {
    /* the mobile comes first: someone who has come before is filled in from last time */
    visitors: {
      auto: 'pass_no',
      defaults: () => ({ pass_no: nextNo('visitors', 'pass_no', 'V-', 4) }),
      live: (f, isNew) => {
        const mobile = String(f.get('mobile') || '');
        if (!isNew || !/^\d{10}$/.test(mobile) || f.seenMobile === mobile) return;
        f.seenMobile = mobile;
        const past = DB.live('visitors').filter(v => v.mobile === mobile).sort((a, b) => b.date.localeCompare(a.date))[0];
        if (!past) return;
        for (const n of ['name', 'purpose', 'meet']) if (past[n]) f.fill(n, past[n]);
        if (past.photo && !f.get('photo')) f.set('photo', past.photo);
        toast(t('cameBefore', { date: g.I18N.date(past.date, true) }), '👋');
      }
    },
    /* one teacher is class teacher of one class: taking another means leaving the first */
    sections: { before: async (v, old) => {
      if (!v.teacher_id) return true;
      const other = DB.live('sections').find(s => s.teacher_id === v.teacher_id && (!old || s.id !== old.id) && g.Modules.inUse(s));
      if (!other) return true;
      const name = (DB.get('staff', v.teacher_id) || {}).name || '';
      if (!(await confirm(t('ctMoveAsk', { name, cls: title('sections', other) }), t('ctMoveText'), { icon: '🔁', yes: t('ctMoveHere') }))) return false;
      await DB.update('sections', other.id, { teacher_id: null });
      return true;
    } },
    documents: { check: v => (OWNERS.filter(n => v[n]).length === 1 ? null : t('oneOwner')) },
    /* every class ticked means every class, and classes made later too */
    subjects: { fill: (v, old) => {
      const ids = DB.live('classes').map(c => c.id), list = String(v.classes || '').split(',').filter(Boolean);
      if (ids.length && ids.every(id => list.includes(id))) v.classes = '';
      if (!old) v.max_marks = v.max_marks || 100;
    } },
    /* marks already written out of the old number stay as they are: say so before changing it */
    exam_types: { before: async (v, old) => {
      if (!old || Number(old.max_marks) === Number(v.max_marks)) return true;
      const n = DB.where('marks', { exam_type_id: old.id }).length;
      return !n || confirm(t('examOutOfAsk'), t('examOutOfText', { n, old: old.max_marks, now: v.max_marks }), { icon: '⚠️', yes: t('save') });
    } },
    /* a holiday that falls on a repeated event can move it to the next working day */
    events: { after: async rec => {
      if (rec.kind !== 'holiday') return;
      const hit = DB.live('events').filter(e => e.series && e.kind !== 'holiday' && e.date >= rec.date && e.date <= (rec.end_date || rec.date));
      if (!hit.length || !(await confirm(t('moveSeriesAsk', { n: hit.length }), hit.map(e => tv(e.title) + ' · ' + g.I18N.date(e.date, true)).join(', '), { icon: '🔁', yes: t('shiftYes') }))) return;
      for (const e of hit) {
        const d = new Date(e.date + 'T00:00');
        for (let i = 0; i < 20 && g.Modules.dayOffHere(U.ymd(d)); i++) d.setDate(d.getDate() + 1);
        await DB.update('events', e.id, { date: U.ymd(d) });
      }
    } },
    /* two periods never share a minute: a longer one pushes the later ones on, with a yes */
    periods: {
      before: async (v, old) => {
        moving = null;
        if (!v.start_time || !v.end_time) return true;
        const C = g.Calc, others = DB.live('periods').filter(p => !old || p.id !== old.id).sort((a, b) => a.start_time.localeCompare(b.start_time));
        if (old && v.end_time !== old.end_time) {
          const later = others.filter(p => p.start_time >= old.end_time);
          const hits = later.some(p => C.overlaps(p, v)), touching = later.length && later[0].start_time === old.end_time;
          const delta = C.mins(v.end_time) - C.mins(old.end_time);
          if (later.length && (hits || touching) && (await confirm(t('shiftAsk'), t('shiftText', { count: later.length, n: (delta > 0 ? '+' : '−') + Math.abs(delta) }), { icon: '⏰', yes: t('shiftYes') }))) {
            moving = { delta, ids: later.map(p => p.id) };
          }
        }
        const hit = others.find(p => !(moving && moving.ids.includes(p.id)) && C.overlaps(p, v));
        if (hit) { await oops(t('oops'), t('periodClash', { name: tv(hit.name), from: hit.start_time, to: hit.end_time })); return false; }
        return true;
      },
      after: async () => {
        const plan = moving;
        moving = null;
        if (!plan) return;
        const C = g.Calc;
        await DB.batch(async () => {
          for (const id of plan.ids) { const p = DB.get('periods', id); await DB.update('periods', id, { start_time: C.clockOf(C.mins(p.start_time) + plan.delta), end_time: C.clockOf(C.mins(p.end_time) + plan.delta) }); }
        });
      }
    },
    /* a duty with a time cannot fall on a lesson, on another duty, or on a day of leave */
    duties: {
      before: async (v, old) => {
        if (!v.staff_id) return true;
        if (v.day) v.date = '';
        if (!!v.start_time !== !!v.end_time) { await oops(t('oops'), t('dutyBothTimes')); return false; }
        const who = DB.get('staff', v.staff_id), name = who ? who.name : '';
        if (v.date && onLeave(v.staff_id, v.date)) { await oops(t('oops'), t('onLeaveThen', { name })); return false; }
        if (!v.start_time) return true;
        if (!v.day && !v.date) { await oops(t('oops'), t('dutyNeedsDay')); return false; }
        const busy = dutyBusy(v.staff_id, v, old && old.id);
        if (!busy.length) return true;
        const what = busy.slice(0, 3).map(b => (b.kind === 'duty' ? '📌 ' + tv(b.row.name) + ' (' + b.row.start_time + '–' + b.row.end_time + ')' : g.I18N.weekdayShort(Number(b.day)) + ' ' + tv(b.period.name) + ' ' + title('sections', DB.get('sections', b.row.section_id)))).join(', ');
        const free = freeTeachers(v, old && old.id);
        await oops(t('oops'), t('dutyClash', { name, what }) + ' ' + t('freeAtThen', { names: free.length ? free.slice(0, 6).map(x => x.name).join(', ') + (free.length > 6 ? ' +' + (free.length - 6) : '') : t('nobodyFree') }));
        return false;
      }
    },
    /* admission and roll numbers are the app's to give; if another device took one meanwhile, the next ones */
    students: { numbers: v => ({ adm_no: g.Calc.nextAdm(DB.all('students')), roll_no: g.Calc.nextRoll(DB.all('students'), v.section_id) }),
      defaults: () => ({ adm_no: g.Calc.nextAdm(DB.all('students')), join_date: U.today() }) },
    staff: { auto: 'emp_code', defaults: () => ({ emp_code: nextNo('staff', 'emp_code', 'E', 3), join_date: U.today() }),
      after: async (rec, isNew) => { if (isNew) await g.Modules.offerWork(rec); } },
    certificates: {
      auto: 'number',
      defaults: () => ({ number: nextNo('certificates', 'number', 'C-', 4), status: 'issued' }),
      fill: (v, rec) => {
        if ((v.person || (rec && rec.person)) === 'staff') v.student_id = ''; else v.staff_id = '';
        if (v.kind === 'tc' && !v.left_date) v.left_date = v.date;
        /* what the office writes itself is issued there and then; one that was asked for waits */
        if (!rec && !v.status) v.status = 'issued';
      },
      /* a child's kinds for a child, a member of staff's for staff; the office writes only a child's */
      live: (f, isNew) => {
        const person = role() === 'staff' ? 'student' : f.get('person') || 'student';
        if (role() === 'staff' && f.get('person') !== 'student') f.set('person', 'student');
        /* only when the person changes: cutting the list down redraws the form, which asks again */
        if (!isNew || f.personNow === person) return;
        f.personNow = person;
        f.narrow('kind', k => g.Modules.certKindsFor(person).includes(k));
      },
      check: v => {
        if (v.kind !== 'nodues' || !v.student_id) return '';
        const due = g.Fees.ledger(DB.get('students', v.student_id) || {}).balance;
        const books = DB.live('issues').filter(x => x.student_id === v.student_id && !x.return_date).length;
        return [due > 0 ? t('duesPending', { amount: g.I18N.money(due) }) : '', books ? t('booksNotBack', { n: books }) : ''].filter(Boolean).join(' ');
      },
      /* a transfer certificate ends the child's time here: say first what is still to be paid */
      warn: async v => {
        const s = v.kind === 'tc' && DB.get('students', v.student_id);
        const due = s ? g.Fees.ledger(s).balance : 0;
        const books = s ? DB.live('issues').filter(x => x.student_id === s.id && !x.return_date).length : 0;
        if (books && !(await confirm(t('booksNotBack', { n: books }), t('booksNotBackText'), { icon: '📚', danger: true, yes: t('giveTc'), yesIcon: '📜' }))) return false;
        return !(due > 0) || confirm(t('tcDues', { amount: g.I18N.money(due) }), t('tcDuesText'), { icon: '💰', danger: true, yes: t('giveTc'), yesIcon: '📜' });
      },
      after: async (rec, isNew) => {
        if (!isNew || rec.kind !== 'tc') return;
        const s = DB.get('students', rec.student_id);
        if (s && !s.leave_date && can('students', 'u')) await DB.update('students', s.id, { leave_date: rec.left_date || rec.date, leave_reason: 'TC ' + rec.number });
        if (s && s.active !== false && (await confirm(t('tcLeaveAsk'), s.name, { icon: '🎓' }))) await DB.setActive('students', s.id, false);
        if (s) await g.Money.leaving(DB.get('students', s.id));
      }
    },
    vehicles: {
      /* the driver and conductor chosen from the staff give the bus their names and numbers */
      fill: (v, old) => {
        for (const [ref, name, mobile] of g.Modules.SEATS) {
          const s = v[ref] && DB.get('staff', v[ref]);
          if (s) { v[name] = s.name; v[mobile] = s.mobile || ''; }
          else if (old && old[ref] && !v[ref]) { v[name] = ''; v[mobile] = ''; }
        }
      },
      /* one person, one bus */
      check: (v, old) => {
        if (v.staff_id && v.staff_id === v.helper_id) return t('sameCrew');
        for (const [ref] of g.Modules.SEATS) {
          const id = v[ref];
          if (!id || (old && old[ref] === id)) continue;
          const other = DB.live('vehicles').find(x => (!old || x.id !== old.id) && (x.staff_id === id || x.helper_id === id));
          if (other) return t('onAnotherBus', { name: (DB.get('staff', id) || {}).name || '', bus: other.number });
        }
        return null;
      },
      before: async (v, old) => {
        const s = v.staff_id && (!old || old.staff_id !== v.staff_id) && DB.get('staff', v.staff_id), due = g.Modules.licenceDue(s);
        return !(due && due.over) || confirm(t('licenceOver', { date: g.I18N.date(due.date) }), s.name, { icon: '🪪', danger: true, yes: t('saveAnyway') });
      }
    },
    stock_moves: {
      check: (v) => { const i = DB.get('items', v.item_id); return i && Number(i.qty) + Number(v.qty) < 0 ? t('notEnoughStock') : null; },
      after: async (rec, isNew) => { const i = DB.get('items', rec.item_id); if (isNew && i) await DB.update('items', i.id, { qty: Number(i.qty || 0) + Number(rec.qty) }, { quiet: true }); }
    },
    issues: {
      check: (v, old) => {
        /* a book goes to one person: a child or a member of staff */
        if (!v.student_id === !v.staff_id) return t('studentOrStaff');
        const b = DB.get('books', v.book_id);
        const open = DB.all('issues').filter(x => !x.return_date && (!old || x.id !== old.id));
        if (b && !v.return_date && open.filter(x => x.book_id === v.book_id).length >= Number(b.copies)) return t('noCopy');
        /* the school's rules for a new loan: not too many at once, and no fine left unpaid */
        if (old || v.return_date) return null;
        const who = v.student_id ? DB.get('students', v.student_id) : DB.get('staff', v.staff_id), name = (who || {}).name || '';
        const mine = x => (v.student_id ? x.student_id === v.student_id : x.staff_id === v.staff_id);
        const max = Number(DB.school().lib_max_books) || 2, has = open.filter(mine).length;
        if (has >= max) return t('maxBooksText', { name, n: has });
        const due = DB.all('issues').filter(mine).reduce((n, x) => n + (g.Modules.fineLeft(x) || 0), 0);
        return due > 0 ? t('fineDueText', { name, amount: g.I18N.money(due) }) : null;
      }
    },
    allocations: {
      check: (v, old) => {
        if (v.to_date && v.to_date <= U.today()) return null; /* a stay that is over */
        const M = g.Modules, room = DB.get('rooms', v.room_id);
        if (!M.roomFits(room, DB.get('students', v.student_id))) return t('roomWrongKind');
        const other = M.stayOf(v.student_id);
        if (other && (!old || other.id !== old.id)) return t('hasRoom', { room: (DB.get('rooms', other.room_id) || {}).name || '' });
        const inside = M.inRoom(v.room_id).filter(x => !old || x.id !== old.id).length;
        return room && inside >= Number(room.capacity) ? t('roomFull') : null;
      },
      /* the hostel fees come with a room, and stop when the child leaves the hostel */
      after: async (rec, isNew) => {
        const over = rec.to_date && rec.to_date <= U.today();
        if (isNew && !over) await g.Modules.startHostelFees(rec.student_id, rec.from_date);
        else if (!isNew && over && !g.Modules.stayOf(rec.student_id)) await g.Modules.stopHostelFees(rec.student_id, rec.to_date);
      }
    },
    fee_heads: { fill: v => { if (v.for_hostel) v.applies = 'chosen'; } },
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
  /* a complaint is answered by the admin, by the person it is given to, or the complaint in-charge */
  const answers = rec => isBoss() || (!!Auth.user.staff_id && rec.assigned_to === Auth.user.staff_id) || !!Auth.user.complaint_incharge;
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
    if (entity === 'complaints' && !isBoss()) {
      hide.push('assigned_to');
      if (!rec) hide.push('status', 'reply'); else hide.push('title', 'body', 'student_id');
    }
    if (entity === 'users') hide.push('school_id'); /* a login belongs to the school on screen */
    /* details this person may not see are not on the form for an existing record, so they stay as they are;
       while adding a new one they can be typed in */
    if (rec) for (const f of S.E[entity].fields) if (!S.mayField(Auth.user, entity, f)) hide.push(f.n);
    return { hide, fixed };
  }
  const optionFilter = entity => (f, v) => !(entity === 'users' && f.n === 'role' && v === 'super_admin' && role() !== 'super_admin')
    && !(entity === 'certificates' && f.n === 'person' && v === 'staff' && role() === 'staff');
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
    /* a login may be given to an alumnus */
    if (entity === 'users' && f.ref === 'students') return r.active !== false || !!r.alumni;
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

  /* boxes that belong together are put under one heading that opens and shuts */
  function parted(fields) {
    if (!fields.some(x => x.part)) return fields;
    const plain = fields.filter(x => !x.part), parts = [...new Set(fields.filter(x => x.part).map(x => x.part))];
    return plain.concat(...parts.map(p => [{ type: 'head', label: t(p) }].concat(fields.filter(x => x.part === p), [{ type: 'head', end: true }])));
  }

  /* ---------- a parent and their children ---------- */
  const childrenNames = id => DB.all('students').filter(s => s.active !== false && g.Calc.isParentOf(s, id)).map(s => s.name).join(', ');
  const SLOT_COL = { father: 'father_id', mother: 'mother_id', guardian: 'local_guardian_id' };
  function childPicker() {
    const chosen = new Map();
    const chips = h('div', { class: 'chips' });
    const paint = () => clear(chips).append(...[...chosen.values()].map(s => h('button', { type: 'button', class: 'pickchip on', onclick: () => { chosen.delete(s.id); paint(); } }, s.name + ' ✖')));
    const look = g.UI.lookup({ label: t('linkChildren'), aria: t('linkChildren'), inputId: 'linkChild',
      items: () => DB.live('students').filter(s => !chosen.has(s.id)).map(s => ({ id: s.id, name: s.name, sub: [classOf(s), t('admNo') + ' ' + s.adm_no].filter(Boolean).join(' · '), more: s.adm_no })),
      onpick: id => { if (!id) return; chosen.set(id, DB.get('students', id)); look.set('', ''); paint(); } });
    return { el: h('div', { class: 'stack' }, look.el, chips), ids: () => [...chosen.keys()] };
  }
  /* each child gets this parent in their place; somebody there already is replaced only if said so */
  async function linkChildren(parent, ids) {
    const col = SLOT_COL[parent.relation] || 'local_guardian_id';
    for (const id of ids) {
      const s = DB.get('students', id);
      if (!s || s[col] === parent.id) continue;
      const old = s[col] && DB.get('guardians', s[col]);
      if (old && !(await confirm(t('replaceParentAsk', { child: s.name, who: t('o_' + parent.relation), name: old.name }), t('replaceParentText', { name: parent.name }), { icon: '🔁' }))) continue;
      const patch = { [col]: parent.id };
      if (!s.guardian_id || s.guardian_id === (old && old.id)) patch.guardian_id = parent.id;
      await DB.update('students', id, patch);
    }
    return true;
  }

  /* the fee of a head and the date of a paper are often the same in several classes: tick them all */
  const MANY_CLASSES = ['fee_structure', 'exam_schedule'];
  function manyClasses(preset, changed) {
    /* a closed class still has exams and fees while children are in it */
    const classes = sortRows('classes', DB.all('classes').filter(g.Modules.classInUse));
    const picked = new Set(preset ? [preset] : []);
    const err = h('small', { class: 'err', 'aria-live': 'polite' });
    const box = g.UI.ticks(classes.map(c => [c.id, t('class') + ' ' + tv(c.name)]), picked, { label: t('classes'), id: 'manyClasses', onchange: () => { err.textContent = ''; changed(); } });
    const ids = () => classes.map(c => c.id).filter(id => picked.has(id));
    const show = () => box.scrollIntoView({ block: 'center' });
    /* missing() and showAll() let the "still needed" line count the ticks with the boxes */
    return { el: h('div', { class: 'fld multi' }, h('span', { class: 'cap' }, t('classes'), h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')), box, err),
      ids, say: message => { err.textContent = message; show(); },
      missing: () => (ids().length ? [] : [{ label: t('classes'), go: show }]), showAll: () => { if (!ids().length) err.textContent = t('secPickClass'); } };
  }

  /* a new driver or conductor: only what the bus needs, saved as a member of staff */
  function newCrew(kind, done) {
    const names = ['name', 'mobile', 'gender', 'dob', 'address', 'emergency_name', 'emergency_mobile'].concat(kind === 'driver' ? ['licence_no', 'licence_expiry'] : [], 'photo');
    const fields = names.map(n => S.E.staff.fields.find(x => x.n === n)).filter(Boolean)
      .map(x => Object.assign({}, x, { part: null }, x.n === 'licence_no' || x.n === 'licence_expiry' ? { r: 1 } : {}));
    const f = form(fields, {}, { isNew: true });
    const todo = g.UI.todo(() => [f]);
    let busy = false;
    const m = modal({ icon: kind === 'driver' ? '🚌' : '🧑‍✈️', title: t(kind === 'driver' ? 'newDriver' : 'newConductor'), body: h('div', null, f.el, todo.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'crewSave', run: async () => {
        if (busy || !todo.go()) return false;
        busy = true;
        try {
          let job = DB.live('designations').find(d => g.Modules.crewKind({ designation_id: d.id }) === kind);
          if (!job) job = await DB.insert('designations', { name: kind === 'driver' ? 'Driver' : 'Conductor', department_id: null });
          const values = Object.assign(f.values(), { kind: 'support', designation_id: job.id, join_date: U.today() });
          const out = await DB.insertNumbered('staff', 'emp_code', () => nextNo('staff', 'emp_code', 'E', 3), values);
          m.close(); saved();
          done(out);
        } finally { busy = false; }
        return false;
      } }] });
    f.onchange = () => { todo.update(); };
  }

  function edit(entity, rec, after, opt) {
    /* a child is admitted with father, mother and guardian on one form */
    if (entity === 'students') return g.Family.edit(rec, after, opt);
    /* a parent's details from the office outside the admission cell go for approval, through one of the children */
    if (entity === 'guardians' && rec && g.Requests.desk()) {
      const kid = DB.all('students').find(s => g.Calc.isParentOf(s, rec.id));
      if (kid) return g.Requests.askParent(kid, rec, after);
    }
    /* a section is made once for all the classes that have it */
    if (entity === 'sections' && !rec) return g.Modules.addSections(opt && opt.preset && opt.preset.class_id, after);
    if (entity === 'concessions') return g.Money.concessionForm(rec, after, opt);
    if (entity === 'certificates' && !rec && !isBoss() && role() !== 'staff') return g.Modules.askCertificate(after);
    /* a new paper: first whose (four big buttons), then the person by name */
    if (entity === 'documents' && !rec && !(opt && opt.preset)) return g.Papers.addPaper(after);
    const def = S.E[entity];
    opt = opt || {};
    const isNew = !rec;
    const hook = HOOKS[entity] || {};
    const rules = formRules(entity, rec);
    const start = rec ? Object.assign({}, rec) : Object.assign({}, hook.defaults ? hook.defaults() : {}, rules.fixed, opt.preset || {});
    if (isNew) for (const f of def.fields) if (start[f.n] === undefined && f.d !== undefined) start[f.n] = f.d === 'today' ? U.today() : f.d === 'now' ? U.nowTime() : f.d;
    /* a paper is of one child, parent or member of staff: choosing one puts the other two away */
    let fields = entity !== 'documents' ? def.fields : def.fields.map(x => (OWNERS.includes(x.n) ? Object.assign({}, x, { showIf: [x.n, (v, all) => OWNERS.every(n => n === x.n || !all[n])] }) : x));
    /* pick the bigger thing first: the department, then only its designations */
    const within = fields.find(x => x.within === 'department');
    if (within && DB.live('departments').length) {
      const now = DB.get('designations', start[within.n]);
      start.department = now ? now.department_id || '' : '';
      fields = fields.flatMap(x => (x === within ? [{ n: 'department', type: 'ref', ref: 'departments', l: 'department' }, x] : [x]));
    }
    /* first the class, then its section (a child's admission form does this itself) */
    const secField = fields.find(x => x.n === 'section_id' && x.type === 'ref' && !x.hidden && !x.view);
    const classFirst = !!secField && !fields.some(x => x.n === 'class_id');
    if (classFirst) {
      start.class_id = (DB.get('sections', start.section_id) || {}).class_id || '';
      fields = fields.flatMap(x => (x === secField ? [{ n: 'class_id', type: 'ref', ref: 'classes', l: 'class', r: secField.r, part: secField.part, order: c => Number(c.order_no) || 0 }, x] : [x]));
    }
    fields = parted(fields);
    const many = isNew && MANY_CLASSES.includes(entity) ? manyClasses(start.class_id, () => f.onchange && f.onchange()) : null;
    if (many) fields = fields.filter(x => x.n !== 'class_id');
    const busOf = id => DB.live('vehicles').find(v => (!rec || v.id !== rec.id) && (v.staff_id === id || v.helper_id === id));
    const refText = entity === 'vehicles' ? (fd, r) => (fd.crew && busOf(r.id) ? r.name + ' · 🚌 ' + busOf(r.id).number : '')
      : entity === 'allocations' ? (fd, r) => (fd.n === 'room_id' ? r.name + ' · ' + t('o_' + r.kind) + ' · ' + t('bedsFree', { n: g.Modules.freeBeds(r) }) : '') : entity === 'sections' ? (fd, r) => {
      if (fd.n !== 'teacher_id') return '';
      const other = DB.live('sections').find(x => x.teacher_id === r.id && (!rec || x.id !== rec.id) && g.Modules.inUse(x));
      return r.name + (other ? ' · ' + t('ctOf', { cls: title('sections', other) }) : '');
    } : undefined;
    /* a room is given only to a child who has none, and only rooms with a bed free for them are offered */
    const refList = entity === 'vehicles' ? fd => (fd.crew ? g.Modules.crew(fd.crew, rec && rec[fd.n]) : null)
      : entity === 'allocations' ? fd => (fd.n === 'student_id' ? DB.all('students').filter(s => !g.Modules.stayOf(s.id) || (rec && rec.student_id === s.id)) : null)
        : classFirst ? fd => (fd.n === 'class_id' ? DB.all('classes').filter(c => DB.all('sections').some(s => s.class_id === c.id && openFor(entity)(secField, s))) : null) : undefined;
    /* whoever may make one adds it from the list itself */
    const adders = {};
    const has = n => fields.some(x => x.n === n);
    const addOne = (n, ref, preset, name) => {
      if (has(n) && can(ref, 'c') && !DB.pastYear()) adders[n] = () => edit(ref, null, out => { if (out) f.add(n, out.id, (name || (x => x.name))(out)); }, { preset: preset() });
    };
    if (within) { addOne('department', 'departments', () => ({})); addOne(within.n, 'designations', () => ({ department_id: f.get('department') || '' })); }
    addOne('subject_id', 'subjects', () => ({ classes: f.get('class_id') || (DB.get('sections', f.get('section_id')) || {}).class_id || '' }));
    if (classFirst && can('sections', 'c') && !DB.pastYear()) adders.section_id = () => {
      const cls = f.get('class_id');
      const had = new Set(DB.all('sections').map(s => s.id));
      g.Modules.addSections(cls, () => { DB.all('sections').filter(s => !had.has(s.id) && (!cls || s.class_id === cls)).reverse().forEach(s => f.add('section_id', s.id, title('sections', s))); });
    };
    const f = form(fields, start, { isNew, hide: rules.hide, optionFilter: optionFilter(entity), scope: scopeFor(entity), open: openFor(entity), refText, refList, adders });
    let deptNow = null;
    let kidNow = null;
    const followStay = () => {
      if (entity !== 'allocations') return;
      const kid = f.get('student_id') || '';
      if (kid === kidNow) return;
      kidNow = kid;
      const child = DB.get('students', kid);
      f.narrow('room_id', id => (rec && rec.room_id === id) || (g.Modules.roomFits(DB.get('rooms', id), child) && g.Modules.freeBeds(DB.get('rooms', id)) > 0));
    };
    const followDept = () => {
      if (!within || f.get('department') === undefined) return;
      const dept = f.get('department');
      if (dept !== deptNow) {
        const first = deptNow === null;
        deptNow = dept;
        /* a department that has none of its own offers those tied to no department */
        const own = DB.live('designations').some(d => d.department_id === dept);
        if (!dept && !first) f.set(within.n, '');
        f.narrow(within.n, id => !dept || (DB.get('designations', id) || {}).department_id === (own ? dept : '') || (!own && !(DB.get('designations', id) || {}).department_id));
      }
      /* the second choice waits for the first */
      f.hold(within.n, !dept && !f.get(within.n));
    };
    let pickedClass = null;
    const followClass = () => {
      if (!classFirst) return;
      const cls = f.get('class_id') || '';
      if (cls !== pickedClass) {
        pickedClass = cls;
        f.narrow('section_id', id => !cls || (DB.get('sections', id) || {}).class_id === cls);
      }
      f.hold('section_id', !cls);
    };
    /* the subjects offered are those of the class chosen (or ticked) */
    let subjectClassNow = null;
    const followSubject = () => {
      if (!fields.some(x => x.n === 'subject_id')) return;
      const cids = many ? many.ids() : [f.get('class_id') || (DB.get('sections', f.get('section_id')) || {}).class_id].filter(Boolean);
      if (!many && (has('class_id') || has('section_id'))) f.hold('subject_id', !cids.length && !f.get('subject_id'));
      if (cids.join() === subjectClassNow) return;
      subjectClassNow = cids.join();
      f.narrow('subject_id', id => !cids.length || cids.some(c => g.Calc.subjectFits(DB.get('subjects', id), c)) || (rec && rec.subject_id === id));
    };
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
      delete values.department;
      if (classFirst) delete values.class_id;
      /* a date sheet belongs to a school year */
      if (['exam_schedule', 'fee_structure', 'concessions'].includes(entity)) values.session_id = rec ? rec.session_id || null : (listState[entity] && listState[entity].year) || (DB.year() || {}).id || null;
      /* approving a sign-up that named no school takes the person into this one */
      if (entity === 'users' && !isNew && !rec.school_id && (values.role || rec.role) !== 'super_admin') values.school_id = DB.sid();
      if (hook.fill) hook.fill(values, rec);
      if (many) {
        const ids = many.ids();
        const rows = ids.map(class_id => Object.assign({}, values, { class_id, id: U.uid() }))
          .filter(v => !v.subject_id || g.Calc.subjectFits(DB.get('subjects', v.subject_id), v.class_id));
        const make = rows.filter(v => !DB.clash(entity, v, v.id));
        if (!make.length) { many.say(t('secAllThere')); beep('err'); return false; }
        let last = null;
        await DB.batch(async () => { for (const v of make) last = await DB.insert(entity, v); });
        m.close();
        beep('win'); g.UI.confetti();
        toast(t('added') + (ids.length > make.length ? ' · ' + t('secThere', { n: ids.length - make.length }) : ''), def.icon);
        if (after) after(last);
        return false;
      }
      /* a leave is of one person: the box for the other one is put away; who is not asked is the one asking */
      if (entity === 'leaves' && values.person) {
        if (values.person === 'staff') { values.student_id = ''; if (!values.staff_id && !isBoss()) values.staff_id = Auth.user.staff_id; }
        else values.staff_id = '';
      }
      if (kids) {
        const same = DB.all('guardians').find(x => x.relation === values.relation && ((values.mobile && x.mobile === values.mobile) || x.name.trim().toLowerCase() === String(values.name).trim().toLowerCase()));
        if (same && (await confirm(t('sameParentAsk'), t('samePersonText', { name: same.name + ' · ' + g.UI.maskMobile(same.mobile), kids: childrenNames(same.id) || '—' }), { icon: '👨‍👩‍👧', yes: t('yesSame'), no: t('differentPerson') }))) {
          if (!(await linkChildren(same, kids.ids()))) return false;
          m.close(); saved();
          if (after) after(same);
          return false;
        }
      }
      if (hook.before && !(await hook.before(values, rec))) return false;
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
      if (kids) await linkChildren(out, kids.ids());
      if (!isNew && entity === 'staff') await afterLeaving(entity, rec, DB.get(entity, out.id) || out);
      if (after) after(out);
      /* a new notice or homework opens at once, so a file can go with it (that is optional) */
      if (isNew && (entity === 'notices' || entity === 'homework') && out && !DB.pastYear()) setTimeout(() => detail(entity, DB.get(entity, out.id) || out, after), 150);
      return false;
    };
    /* Save can always be pressed: what is missing is named above it, and the first such box gets the cursor */
    const todo = g.UI.todo(() => (many ? [f, many] : [f]));
    /* a parent added here is tied to their children at once */
    const kids = entity === 'guardians' && isNew && can('students', 'u') ? childPicker() : null;
    /* a driver or conductor not yet on the staff list is added from here, with the basics only */
    const hire = entity === 'vehicles' && can('staff', 'c') ? h('div', { class: 'actions hire' }, g.Modules.SEATS.map(([ref, , , kind]) =>
      btn('➕', t(kind === 'driver' ? 'newDriver' : 'newConductor'), () => newCrew(kind, s => f.add(ref, s.id, s.name)), 'soft small', { id: 'new-' + kind }))) : null;
    const m = modal({ icon: def.icon, title: t(isNew ? 'addNew' : 'editThing', { what: t(def.one) }), body: h('div', null, f.el, many ? many.el : null, hire, kids ? kids.el : null, todo.el), actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'saveBtn', run: submit }] });
    const save = m.box.querySelector('#saveBtn');
    f.onchange = () => { followDept(); followStay(); followClass(); followSubject(); if (hook.live) hook.live(f, isNew); save.classList.toggle('pending', !todo.update()); };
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
        !ask && !isBoss() && link && link[0] === 'staff' && rec && !DB.pastYear() && can('requests', 'c') ? btn('✏️', t('changeDetails'), () => g.Requests.askSelf(() => me(root)), 'primary big', { id: 'askSelf' }) : null,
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
    if (page === 'group') return g.Today.group(root, a);
    if (page === 'search') return search(root);
    if (page === 'me') return me(root);
    if (page === 'student') {
      /* an ID may itself have dashes, so only a tab's name is taken off the end */
      const parts = (rest ? a + '-' + rest : a || '').split('-');
      const tab = parts.length > 1 && /^(details|attendance|marks|fees|documents)$/.test(parts[parts.length - 1]) ? parts.pop() : '';
      return g.Modules.student(root, parts.join('-'), tab || undefined);
    }
    if (page === 'do') { const m = moduleById(a); if (m && m.show() && g.Modules[a]) return g.Modules[a](root, rest || undefined); }
    return home(root);
  }

  g.Screens = { afterLeaving, bringBack, show: showScreen, openFor, formRules, scopeFor, insertOne, shell, paged, list, edit, detail, details, personFace, rowCard, sortRows, scoped, mine, can, isBoss, role, empty, ticker, welcome, removeFlow, toggleActive, markLeave, mayDecideLeave, openSchool, chooseSchool, openYear, chooseYear, inYear, HOOKS, EXTRA, MODULES, visible, tile, tileRow, nextNo, mayReveal, leaveBalance, balancePanel, rowTitle, subLine };
})(window);
