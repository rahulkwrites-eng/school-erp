/* screens.js - home, the list / detail / form screens that every master and record shares,
   and the delete-or-disable rules. */
(function (g) {
  'use strict';
  const { h, btn, ibtn, clear, beep, modal, tell, oops, celebrate, confirm, toast, saved, guide, form, title, show, fieldLabel, mask, avatar, icon } = g.UI;
  const { t, tv } = g.I18N;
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
    if (u.role === 'parent') students = DB.where('students', { guardian_id: u.guardian_id }).filter(s => s.active !== false);
    const sections = students.map(s => s.section_id);
    const classes = sections.map(id => (DB.get('sections', id) || {}).class_id);
    return { students, studentIds: students.map(s => s.id), sections, classes, staffId: u.staff_id, guardianId: u.guardian_id, userId: u.id };
  }
  const AUDIENCE = { parent: ['all', 'parents'], student: ['all', 'students'], teacher: ['all', 'teachers', 'staff'], staff: ['all', 'staff'], other: ['all', 'staff'] };
  function scoped(entity, rows) {
    const r = role(), def = S.E[entity];
    if (!can(entity, 'r')) return [];
    if (def.own === 'audience') return isBoss() || role() === 'staff' ? rows.slice() : rows.filter(x => AUDIENCE[r].includes(x.audience));
    if (!S.ownOnly(r, entity)) return rows.slice();
    const m = mine();
    const rule = {
      self_student: x => m.studentIds.includes(x.id),
      student_id: x => m.studentIds.includes(x.student_id),
      section_id: x => m.sections.includes(x.section_id),
      class_id: x => m.classes.includes(x.class_id),
      staff_id: x => !!m.staffId && x.staff_id === m.staffId,
      self_staff: x => x.id === m.staffId,
      guardian: x => x.id === m.guardianId,
      by_user: x => x.by_user === m.userId,
      leave: x => x.by_user === m.userId || m.studentIds.includes(x.student_id) || (!!m.staffId && x.staff_id === m.staffId)
    }[def.own];
    return rule ? rows.filter(rule) : [];
  }

  /* ---------- modules ---------- */
  const GROUPS = [['people', '👥'], ['study', '📖'], ['money', '💰'], ['office', '🏢'], ['services', '🚌'], ['masters', '🧱'], ['system', '⚙️']];
  const ent = (name, group) => ({ id: name, route: 'list-' + name, group: group || S.E[name].group, icon: S.E[name].icon, label: S.E[name].label, show: () => can(name, 'r') });
  const act = (id, group, ic, label, showIf) => ({ id, route: 'do-' + id, group, icon: ic, label, show: showIf });
  const MODULES = [
    ent('students'), ent('guardians'), ent('staff'), ent('users', 'people'),
    act('attendance', 'study', '🙋', 'studentAttendance', () => can('student_attendance', 'r')),
    act('staffatt', 'study', '🕘', 'staffAttendance', () => can('staff_attendance', 'r')),
    act('timetable', 'study', '🗓️', 'timetable', () => can('timetable', 'r')),
    ent('homework'),
    act('marks', 'study', '💯', 'marks', () => can('marks', 'r')),
    act('reportcard', 'study', '📄', 'reportCard', () => can('marks', 'r')),
    ent('exam_schedule'),
    act('promote', 'study', '🎓', 'promotion', () => isBoss() && !DB.pastYear()),
    act('fees', 'money', '💰', 'fees', () => can('payments', 'r')),
    ent('payments'), ent('concessions'), ent('expenses'),
    act('payroll', 'money', '💵', 'salaries', () => can('salaries', 'r')),
    ent('notices'),
    act('calendar', 'office', '📆', 'calendar', () => can('events', 'r')),
    ent('leaves'), ent('complaints'), ent('enquiries'), ent('visitors'), ent('certificates'),
    act('idcards', 'office', '🪪', 'idCard', () => isBoss() || role() === 'staff'),
    ent('documents'),
    ent('books'),
    act('library', 'services', '🔖', 'bookIssues', () => can('issues', 'r')),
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
      try { await g.Remote.reloadTable('student_attendance'); await g.Remote.reloadTable('staff_attendance'); }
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
      body.append(h('div', { class: 'tiles' }, visible().filter(x => !['students', 'guardians', 'settings', 'help', 'whatsapp'].includes(x.id)).map(x => tile(x))));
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
      if (isBoss() && !past) { const next = nextSteps(); if (next) body.append(next); }
      const quick = {
        super_admin: ['attendance', 'fees', 'students', 'notices', 'whatsapp', 'reports'],
        admin: ['attendance', 'fees', 'students', 'notices', 'whatsapp', 'reports'],
        teacher: ['attendance', 'marks', 'homework', 'timetable', 'students', 'leaves'],
        staff: ['fees', 'students', 'enquiries', 'visitors', 'certificates', 'notices'],
        other: ['notices', 'staffatt', 'payroll', 'leaves', 'complaints', 'calendar']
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
    const key = def.sort || null;
    if (!key) return rows.sort((a, b) => title(entity, a).localeCompare(title(entity, b), undefined, { numeric: true }));
    const down = key.startsWith('-'), k = key.replace('-', '');
    return rows.sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }) * (down ? -1 : 1));
  }
  const subLine = (entity, r) => (S.E[entity].sub || []).map(n => show(entity, n, r)).filter(Boolean).join(' · ');

  function rowCard(entity, r, onclick) {
    const def = S.E[entity];
    const chips = [];
    if (r.active === false) chips.push(h('span', { class: 'chip off' }, '🚫 ' + t('disabled')));
    if (r.cancelled) chips.push(h('span', { class: 'chip off' }, '❌ ' + t('cancelled')));
    if (r.status && def.fields.some(f => f.n === 'status' && f.type === 'select')) chips.push(h('span', { class: 'chip st-' + r.status }, show(entity, 'status', r)));
    return h('button', { type: 'button', class: 'row' + (r.active === false ? ' dim' : ''), 'data-id': r.id, onclick },
      r.photo ? avatar(r) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, def.icon),
      h('span', { class: 'grow' }, h('strong', null, title(entity, r)), h('small', null, subLine(entity, r))),
      chips.length ? h('span', { class: 'chips' }, chips) : null,
      h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
  }

  function list(root, entity) {
    const def = S.E[entity];
    if (!def || !can(entity, 'r')) return home(root);
    const state = listState[entity] || (listState[entity] = { q: '', off: false, section: '', limit: 30 });
    const box = h('div', { class: 'rows' });
    const counter = h('p', { class: 'count', 'aria-live': 'polite' });
    const hasSection = def.fields.some(f => f.n === 'section_id') && !['parent', 'student'].includes(role());
    /* date sheets are kept for every school year: show one year at a time */
    const hasYear = entity === 'exam_schedule' && !!DB.year();
    if (hasYear && !DB.get('sessions', state.year)) state.year = DB.year().id;

    /* everything that fits the class, year and search boxes, disabled records included */
    function fitting() {
      let rows = scoped(entity, DB.all(entity));
      const past = DB.pastYear();
      if (past) rows = rows.filter(r => inYear(entity, r, past));
      if (hasSection && state.section) rows = rows.filter(r => r.section_id === state.section);
      if (hasYear) rows = rows.filter(r => !r.session_id || r.session_id === state.year);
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
      counter.textContent = t('found', { n: rows.length });
      clear(box);
      if (!rows.length) box.append(empty(can(entity, 'c') ? t('emptyAdd') : t('empty')));
      rows.slice(0, state.limit).forEach(r => box.append(rowCard(entity, r, () => detail(entity, r, paint))));
      if (rows.length > state.limit) box.append(btn('⬇️', t('showMore'), () => { state.limit += 30; paint(); }, 'soft wide'));
    }

    const search = h('input', { id: 'listSearch', type: 'search', placeholder: t('search'), value: state.q, 'aria-label': t('search'), oninput: e => { state.q = e.target.value; state.limit = 30; paint(); } });
    const tools = h('div', { class: 'tools' }, h('label', { class: 'pick grow' }, icon('🔍'), search));
    if (hasSection) {
      const sel = h('select', { 'aria-label': t('section'), id: 'listSection', onchange: e => { state.section = e.target.value; paint(); } },
        h('option', { value: '' }, t('allClasses')), sortRows('sections', DB.live('sections').slice()).map(s => h('option', { value: s.id }, title('sections', s))));
      sel.value = state.section;
      tools.append(sel);
    }
    if (hasYear && DB.live('sessions').length > 1) tools.append(g.Modules.yearPicker('listYear', state.year, v => { state.year = v; state.limit = 30; paint(); }));
    const bar = h('div', { class: 'actions start' },
      can(entity, 'c') && entity !== 'payments' && !(entity === 'users' && DB.remote) ? btn('➕', t('addNew', { what: t(def.one) }), () => { beep('click'); edit(entity, null, paint); }, 'primary big', { id: 'addBtn' }) : null,
      entity === 'users' && DB.remote && isBoss() ? btn('🔑', t('newLogin'), () => { beep('click'); g.Access.newLogin(paint); }, 'primary big', { id: 'newLogin' }) : null,
      entity === 'users' && DB.remote && isBoss() ? btn('🧾', t('classSlips'), () => { beep('click'); g.Access.classSlips(paint); }, 'soft big', { id: 'classSlips' }) : null,
      entity === 'payments' && can(entity, 'c') ? btn('➕', t('collectFee'), () => g.App.go('do-fees'), 'primary big') : null,
      can(entity, 'c') && g.Bulk.can(entity) ? btn('📥', t('bulkUpload'), () => { beep('click'); g.Bulk.open(entity, paint); }, 'soft big', { id: 'bulkBtn' }) : null,
      can(entity, 'u') && (entity === 'students' || entity === 'staff') ? btn('📸', t('bulkPhotos'), () => { beep('click'); g.Bulk.photos(entity, paint); }, 'soft big', { id: 'photosBtn' }) : null);
    const extra = h('div', { class: 'actions start small' }, offBtn,
      btn('🖨️', t('printList'), () => printList(entity, data()), 'soft'),
      isBoss() ? btn('📤', t('exportCsv'), () => g.Print.csv(entity, data()), 'soft') : null);
    paint();
    /* online, logins are made with their own buttons, so the usual "press Add" hint would be wrong there */
    const hint = entity === 'users' && DB.remote ? t('usersLive') : t('hintList', { what: t(def.one) });
    shell(root, { title: t(def.label), icon: def.icon, hint, body: h('div', { class: 'stack' }, bar, tools, counter, box, extra) });
  }

  function printList(entity, rows) {
    const def = S.E[entity];
    const cols = def.fields.filter(f => !f.pii && !f.hidden && f.type !== 'image' && f.type !== 'area').slice(0, 6);
    g.Print.sheet(t(def.label), h('table', { class: 'sheet-table' },
      h('thead', null, h('tr', null, h('th', null, '#'), cols.map(f => h('th', null, fieldLabel(f))))),
      h('tbody', null, rows.map((r, i) => h('tr', null, h('td', null, i + 1), cols.map(f => h('td', null, show(entity, f.n, r))))))));
  }

  /* ---------- details ---------- */
  function mayReveal(entity, rec) {
    if (isBoss()) return true;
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
    return g.Photo.face(rec, fallback, { title: title(entity, rec), canChange: can(entity, 'u'), onChange: async v => { await DB.update(entity, id, { photo: v }); saved(); if (after) after(); } });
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
    const hasPrivate = def.fields.some(f => f.pii && rec[f.n]);
    function paint() {
      clear(box);
      for (const f of def.fields) {
        const v = rec[f.n];
        if (f.hidden || v === '' || v === undefined || v === null || (opt && opt.skip && opt.skip.includes(f.n))) continue;
        let out;
        if (f.type === 'image') out = f.pii && !open ? h('span', null, '🔒 ' + t('hidden')) : h('button', { type: 'button', class: 'imgbtn', 'aria-label': t('photo') + ': ' + fieldLabel(f), onclick: () => { beep('click'); tap(f); } }, h('img', { class: 'doc', src: v, alt: fieldLabel(f) }));
        else out = f.pii && !open ? h('span', { class: 'masked' }, mask(v)) : show(entity, f.n, rec);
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
    return h('div', null, box, eye ? h('div', { class: 'actions' }, eye) : null);
  }

  const EXTRA = {
    certificates: (rec) => [{ icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.certificate(rec); return false; } }],
    payments: (rec, done) => [
      { icon: '🖨️', label: t('print'), kind: 'soft', run: () => { g.Print.receipt(rec); return false; } },
      !rec.cancelled && isBoss() && !DB.pastYear() ? { icon: '❌', label: t('cancelReceipt'), kind: 'danger', run: async () => {
        if (!(await confirm(t('cancelReceipt'), t('cancelReceiptText'), { danger: true }))) return false;
        await DB.update('payments', rec.id, { cancelled: true }); beep('del'); toast(t('cancelled'), '❌'); done();
      } } : null],
    enquiries: (rec, done) => [can('students', 'c') && rec.status !== 'admitted' ? { icon: '🎒', label: t('admit'), kind: 'primary', run: () => { g.Modules.admit(rec, done); } } : null],
    leaves: (rec, done) => {
      const may = !DB.pastYear() && (isBoss() || (role() === 'teacher' && rec.person === 'student'));
      return may && rec.status === 'pending' ? [
        { icon: '👎', label: t('o_rejected'), kind: 'soft', run: async () => { await DB.update('leaves', rec.id, { status: 'rejected', decided_by: Auth.user.name }); saved(); done(); } },
        { icon: '👍', label: t('o_approved'), kind: 'primary', run: async () => { await DB.update('leaves', rec.id, { status: 'approved', decided_by: Auth.user.name }); await markLeave(rec); saved(); done(); } }
      ] : [];
    },
    users: (rec, done) => [!DB.remote && can('users', 'u') && (role() === 'super_admin' || rec.role !== 'super_admin') ? { icon: '🔑', label: t('newPassword'), kind: 'soft', run: () => { passwordFor(rec); return false; } } : null,
      DB.remote && isBoss() && rec.role !== 'super_admin' && rec.id !== Auth.user.id ? { icon: '🔑', label: t('newPassword'), kind: 'soft', id: 'newPwBtn', run: () => { g.Access.newPassword(rec); return false; } } : null,
      rec.status === 'pending' && can('users', 'u') ? { icon: '👍', label: t('approve'), kind: 'primary', run: () => { edit('users', Object.assign({}, rec, { status: 'active' }), done, { id: rec.id }); } } : null],
    students: (rec) => [{ icon: '👀', label: t('moreDetails'), kind: 'primary', run: () => { g.App.go('student-' + rec.id); } }]
  };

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
    const mayEdit = can(entity, 'u') && !locked && !rec.cancelled && entity !== 'payments';
    const self = entity === 'users' && rec.id === Auth.user.id;
    const actions = [
      ...((EXTRA[entity] && EXTRA[entity](rec, done)) || []).filter(Boolean),
      mayEdit ? { icon: '✏️', label: t('edit'), kind: 'soft', id: 'editBtn', run: () => { m.close(); edit(entity, rec, after); return false; } } : null,
      mayEdit && !self ? { icon: rec.active === false ? '✅' : '🚫', label: rec.active === false ? t('enable') : t('disable'), kind: 'soft', id: 'toggleBtn', run: () => { toggleActive(entity, rec, done); return false; } } : null,
      (can(entity, 'd') || (own && entity === 'leaves' && rec.status === 'pending' && !DB.pastYear())) && !def.keep && !locked && !self && !(entity === 'users' && DB.remote) ? { icon: '🗑️', label: t('delete'), kind: 'danger', id: 'deleteBtn', run: () => { removeFlow(entity, rec, done); return false; } } : null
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
    };
    paintBody();
    const m = modal({ icon: person && (rec.photo || mayEdit) ? null : def.icon, title: title(entity, rec), body, actions });
    return m;
  }

  /* ---------- delete or disable ---------- */
  const refList = refs => h('ul', { class: 'refs' }, refs.map(r => h('li', null, icon(S.E[r.entity].icon), ' ', r.n + ' × ' + t(S.E[r.entity].label))));

  async function removeFlow(entity, rec, done) {
    const name = title(entity, rec);
    const refs = DB.refs(entity, rec.id);
    if (refs.length) {
      beep('err');
      modal({ icon: '🛑', title: t('cannotDelete', { name }), fun: 'shake', body: h('div', null, h('p', null, t('inUseText')), refList(refs), h('p', null, t('disableInstead'))),
        actions: [
          { icon: '✖️', label: t('close') },
          rec.active !== false && can(entity, 'u') ? { icon: '🚫', label: t('disable'), kind: 'primary', id: 'disableBtn', run: () => { toggleActive(entity, rec, done, true); } } : null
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

  async function toggleActive(entity, rec, done, asked) {
    const on = rec.active === false;
    if (!on && !asked) {
      const refs = DB.refs(entity, rec.id);
      const ok = await confirm(t('disableAsk', { name: title(entity, rec) }),
        refs.length ? t('disableUsed') + ' ' + refs.map(r => r.n + ' × ' + t(S.E[r.entity].label)).join(', ') : t('disableText'),
        { icon: '⚠️', yes: t('disable'), yesIcon: '🚫' });
      if (!ok) return;
    }
    await DB.setActive(entity, rec.id, on);
    /* a person's login follows the person */
    const link = { students: 'student_id', staff: 'staff_id', guardians: 'guardian_id' }[entity];
    if (link) for (const u of DB.where('users', { [link]: rec.id })) if (u.id !== Auth.user.id) await DB.setActive('users', u.id, on);
    beep(on ? 'ok' : 'del');
    toast(on ? t('enabled') : t('disabledDone'), on ? '✅' : '🚫');
    done();
  }

  /* ---------- add and edit ---------- */
  const nextNo = (table, field, prefix, width) => {
    const top = DB.all(table).reduce((n, r) => { const m = String(r[field] || '').match(/(\d+)$/); return m ? Math.max(n, Number(m[1])) : n; }, 0);
    return prefix + String(top + 1).padStart(width, '0');
  };
  const HOOKS = {
    students: { auto: 'adm_no', defaults: () => ({ adm_no: String(Math.max(100, ...DB.all('students').map(s => Number(s.adm_no) || 0)) + 1), join_date: U.today() }) },
    staff: { auto: 'emp_code', defaults: () => ({ emp_code: nextNo('staff', 'emp_code', 'E', 3), join_date: U.today() }) },
    certificates: {
      auto: 'number',
      defaults: () => ({ number: nextNo('certificates', 'number', 'C-', 4) }),
      after: async (rec, isNew) => {
        if (!isNew || rec.kind !== 'tc') return;
        const s = DB.get('students', rec.student_id);
        if (s && s.active !== false && (await confirm(t('tcLeaveAsk'), s.name, { icon: '🎓' }))) await DB.setActive('students', s.id, false);
      }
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
      after: async (rec) => { if (rec.is_current) for (const s of DB.all('sessions')) if (s.id !== rec.id && s.is_current) await DB.update('sessions', s.id, { is_current: false }, { quiet: true }); }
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
      if (!isBoss() && r !== 'teacher') hide.push('status');
      if (r === 'parent' || r === 'student') { fixed.person = 'student'; hide.push('person', 'staff_id'); }
      if (r === 'other' || r === 'staff') { if (!rec) { fixed.person = 'staff'; fixed.staff_id = Auth.user.staff_id; hide.push('person', 'staff_id', 'student_id', 'status'); } }
    }
    if (entity === 'complaints' && !can('complaints', 'u')) hide.push('status', 'reply');
    if (entity === 'users') hide.push('school_id'); /* a login belongs to the school on screen */
    return { hide, fixed };
  }
  const optionFilter = entity => (f, v) => !(entity === 'users' && f.n === 'role' && v === 'super_admin' && role() !== 'super_admin');
  const scopeFor = () => (table, row) => !['parent', 'student'].includes(role()) || table !== 'students' || mine().studentIds.includes(row.id);

  function edit(entity, rec, after, opt) {
    const def = S.E[entity];
    opt = opt || {};
    const isNew = !rec;
    const hook = HOOKS[entity] || {};
    const rules = formRules(entity, rec);
    const start = rec ? Object.assign({}, rec) : Object.assign({}, hook.defaults ? hook.defaults() : {}, rules.fixed, opt.preset || {});
    if (isNew) for (const f of def.fields) if (start[f.n] === undefined && f.d !== undefined) start[f.n] = f.d === 'today' ? U.today() : f.d === 'now' ? U.nowTime() : f.d;
    const f = form(def.fields, start, { isNew, hide: rules.hide, optionFilter: optionFilter(entity), scope: scopeFor() });
    const submit = async () => {
      f.refresh();
      if (!f.ok) { beep('err'); return false; }
      const values = Object.assign({}, isNew ? rules.fixed : {}, f.values());
      /* a date sheet belongs to a school year */
      if (entity === 'exam_schedule') values.session_id = (rec && rec.session_id) || (DB.year() || {}).id || null;
      /* approving a sign-up that named no school takes the person into this one */
      if (entity === 'users' && !isNew && !rec.school_id && (values.role || rec.role) !== 'super_admin') values.school_id = DB.sid();
      const clash = DB.clash(entity, values, rec && rec.id);
      if (clash) { f.setError(clash, t('errUnique')); beep('err'); return false; }
      const problem = hook.check && hook.check(values, rec);
      if (problem) { await oops(t('oops'), problem); return false; }
      let out;
      if (isNew) {
        if (entity === 'complaints' || entity === 'leaves') values.by_user = Auth.user.id;
        if (entity === 'complaints' && !values.status) values.status = 'open';
        if (entity === 'leaves' && !values.status) values.status = 'pending';
        /* a number we filled in ourselves may be changed if it got taken meanwhile; a typed one may not */
        out = hook.auto && values[hook.auto] === start[hook.auto]
          ? await DB.insertNumbered(entity, hook.auto, () => hook.defaults()[hook.auto], values)
          : await DB.insert(entity, values);
      } else out = await DB.update(entity, opt.id || rec.id, values);
      m.close();
      if (isNew) { beep('win'); g.UI.confetti(); toast(t('added'), def.icon); } else saved();
      if (hook.after) await hook.after(out, isNew);
      if (after) after(out);
      return false;
    };
    const m = modal({ icon: def.icon, title: t(isNew ? 'addNew' : 'editThing', { what: t(def.one) }), body: f.el, actions: [
      { icon: '↩️', label: t('cancel') },
      { icon: '💾', label: t('save'), kind: 'primary', id: 'saveBtn', run: submit }] });
    const save = m.box.querySelector('#saveBtn');
    f.onchange = ok => { save.disabled = !ok; };
    f.onenter = submit;
    save.disabled = !f.ok;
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
      if (can('payments', 'r') && (isBoss() || r === 'staff')) add('fees', '💰', t('qfFees'), scoped('students', DB.live('students')).map(s => ({ s, due: g.Fees.ledger(s).balance })).filter(x => x.due > 0).sort((a, b) => b.due - a.due));
      if (can('student_attendance', 'r')) {
        const away = new Set(scoped('student_attendance', DB.where('student_attendance', { date: today })).filter(x => x.status === 'A').map(x => x.student_id));
        add('absent', '🙋', t('qfAbsent'), sortRows('students', scoped('students', DB.live('students')).filter(s => away.has(s.id))));
      }
      add('born', '🎂', t('birthdays'), g.Modules.birthdays(today));
    }
    if (can('issues', 'r')) add('books', '📚', t('qfBooks'), scoped('issues', DB.live('issues')).filter(x => !x.return_date).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))));
    if (can('leaves', 'r') && (isBoss() || r === 'teacher')) add('leaves', '🏖️', t('qfLeaves'), scoped('leaves', DB.live('leaves')).filter(x => x.status === 'pending'));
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
    const body = h('div', { class: 'stack' },
      h('section', { class: 'panel center' }, rec ? h('div', { class: 'facewrap' }, personFace(link[0], rec.id, '🐵', () => me(root))) : avatar(null, '🐵'), h('h2', null, u.name), h('p', null, h('span', { class: 'chip' }, t('o_' + u.role)), ' @' + (u.username || ''))),
      rec ? h('section', { class: 'panel' }, h('h3', null, icon(S.E[link[0]].icon), ' ', t('myRecord')), details(link[0], rec, { skip: ['photo'] })) : null,
      h('div', { class: 'actions' },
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

  g.Screens = { show: showScreen, shell, paged, list, edit, detail, details, personFace, rowCard, sortRows, scoped, mine, can, isBoss, role, empty, ticker, welcome, removeFlow, toggleActive, markLeave, openSchool, chooseSchool, openYear, chooseYear, inYear, HOOKS, MODULES, visible, tile, nextNo, mayReveal };
})(window);
